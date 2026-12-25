// Esteira das tarefas dos PCs (15/12/2026, plano aprovado pelo Leonardo).
// Partes que não mexem no carro e rodam sem IA (não gastam crédito):
//  1. classificar(): tipo da tarefa → limite de tempo e peso (arquivo 2 min leve, leitura de tela 8 min leve,
//     tela que mexe 15 min, vídeo 30 min, manutenção do PC 5 min e nunca o modelo mais caro).
//  2. conferirMapa(): a ficha é conferida antes de sair. Tarefa de tela cujo login fica em OUTRO PC volta com
//     erro, para a conversa confirmar com o Leonardo (o servidor nunca troca de PC sozinho: "lei marcial").
//  3. vigiar(): a cada 1 min (cron do Worker): pergunta parada 15 min e a cada 3 h (de noite espera as 7 h) → aviso; 24 h → encerra;
//     gasto do dia > 1,5x a média de 7 dias → aviso; PC caiu com tarefa esperando → aviso; resumo às 22 h.
//  4. painelHtml(): página só de leitura com cada PC (rodando, fila de tela, fila de arquivos, perguntas, gasto).
// Ideias tiradas de orquestradores de código aberto de vários agentes (filas por recurso, limite de tempo e de
// gasto por tarefa, "vigia" com sinal de vida, caixa única de perguntas para a pessoa). Nada foi copiado nem instalado.

import { taparTudo } from './tapar.js';
import { TIPO, ehDoPc, trabalhoDe, limitePesada } from './tipo.js';
import { AVISO_CERTO } from './aviso_certo.js';   // S5
import { motivoAcabou, fecharSemMotivo } from './perguntas.js';   // 24/12
import { salvarNaQueda } from './revisao_salva.js';
export const LIMITES_MIN = { arquivos: 2, leitura: 8, tela: 15, video: 30, manutencao: 5 };
export const LIMITE_MAX_MIN = 45;     // o limite de sempre do agente (e o da continuação automática)
// 22/12, 3 consertos liberados pelo Leonardo ("PCs, os 3 concertos. Conserta tudo aí"). Cada um desliga sozinho com
// ajustar_pc { interruptor: "CONSERTOS.X", valor: false } (número: valor 0 volta ao limite do tipo).
//  CAMINHO: o nome da pasta "Documents\Claude no PC\..." no pedido contava como manutenção do PC. Metade das tarefas
//    medidas em 21 e 22/12 (201 de 400) caía aí: 5 min de limite e fora das abas. Caminho não diz mais o tipo.
//    Peso, modelo e revisor dessas tarefas ficam como eram (não gasta mais crédito).
//  NAVEGADOR_MIN: tarefa de tela começa com pelo menos 20 min (eram 8 ou 15). ARQUIVOS_MIN: a de arquivo, 10 (eram 2).
//  FILA: caminho, nome de arquivo, "sem mouse" e "salve o resultado em arquivo" não tiram mais a tarefa das abas.
//  FALSA: "Continuo esperando?" de tarefa que já diz que terminou é entregue como pronta (o PC 1.13.3+ nem pergunta).
export const CONSERTOS = { CAMINHO: true, NAVEGADOR_MIN: 20, ARQUIVOS_MIN: 10, FILA: true, FALSA: true, FALSA_ANTIGA: true,
  // 23/12, medido no notebook (5 dias, 67 conferências "tente mais 2 caminhos"/"confira de outros 2 jeitos"): em 43 de 63 a
  // resposta nova perdeu mais da metade dos números da anterior, porque só falava do que foi conferir. NAO_PERDE guarda a
  // de antes embaixo quando isso acontece; UMA_CONFERIDA: conferiu uma vez, não manda tentar de novo.
  NAO_PERDE: true, UMA_CONFERIDA: true };
const numerosDe = x => [...new Set(String(x || '').split(/\n\s*(?:COMO FIZ|TEMPOS|ARQUIVOS):/i)[0].match(/\d[\d.,:/]*\d/g) || [])];
export const TITULO_ANTES = 'O QUE JÁ TINHA RESPONDIDO ANTES DE CONFERIR (se algo for diferente, vale o de cima):';
// Só o que veio agora: as decisões (volta, print, conferir) não olham a entrega de antes que ficou embaixo.
export const semAntes = x => String(x || '').split(TITULO_ANTES)[0];
// A resposta depois da conferência, com a de antes junto quando a nova perdeu conteúdo.
export function semPerder(antes, nova) {
  const a = String(antes || '').trim(), n = String(nova || '').trim();
  if (!CONSERTOS.NAO_PERDE || !a || !n || a === n || n.includes(a)) return nova;
  const na = numerosDe(a), sumiram = na.filter(x => !n.includes(x)).length;
  const perdeu = (a.length > 300 && n.length < a.length / 2) || (na.length >= 3 && sumiram > na.length / 2);
  return perdeu ? (n + '\n\n' + TITULO_ANTES + '\n' + a.split(TITULO_ANTES).map(x => x.trim()).join('\n\n')).slice(0, 20000) : nova;
}
// Tira caminhos do Windows, a pasta do conector e nomes de arquivo (texto já sem acento e minúsculo).
export function semCaminhos(t) {
  return String(t || '')
    .replace(/(["'`])(?:[a-z]:|%\w+%|~|\.{1,2})?[\\/][^"'`\n]*\1/g, ' ')                                    // "C:\pasta com espaço\x.md"
    .replace(/(["'`])[^"'`\n]*\bclaude no pc[\\/][^"'`\n]*\1/g, ' ')
    .replace(/\b(?:[a-z]:|documentos?|documents|users)[\\/](?:claude no pc|[^\s"'`,;()])*/g, ' ')              // Documents\Claude no PC\...
    .replace(/%\w+%(?:claude no pc|[^\s"'`,;()])*/g, ' ')
    .replace(/\bclaude no pc[\\/][^\s"'`,;()]*/g, ' ')
    .replace(/\bpastas? (do |")?claude no pc\b/g, ' ')
    .replace(/(?:[\w.-]{1,80}[\\/]){1,15}[\w.-]{0,80}\.(?:py|js|mjs|json|jsonl|md|txt|csv|xlsx?|pdf|png|jpe?g|html?|ps1|bat|cmd)\b/g, ' ')
    .replace(/\b[\w-]{1,80}(?:\.[\w-]{1,40}){0,4}\.(?:py|js|mjs|json|jsonl|md|txt|csv|xlsx?|ps1|bat|cmd)\b/g, ' ');
}

function semAcento(x) {
  return String(x || '').normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase();
}

// Manutenção do próprio PC (memória, disco, limpeza, drivers, inicialização, o agente). Nunca no Opus.
const MANUTENCAO = /\b(memoria ram|\bram\b|limpeza|limpar (a )?(memoria|ram|disco|pc|temporari)|espaco (em|no) disco|\bdisco\b|desempenho|lentid|pc (esta )?lento|reinicia(r)? o (pc|computador|agente|conector)|driver|inicializacao|inicializar com o windows|startup|gerenciador de tarefas|processos? (abertos|pesados)|temperatura|agente do pc|conector do pc|claude no pc|windows update|antivirus|desfragment)/;
// Tela que só lê (relatório, conferir, olhar) e não mexe em nada.
const LEITURA = /\b(ler|leia|relatorio|confer|conferir|olhar|olhe|ver quanto|veja|checar|cheque|consult|listar|liste|quanto (gastou|gasta|vendeu)|saldo|metricas?|resultados?|print|captura|tirar foto da tela)/;
const ACAO = /\b(publica|postar|poste|subir|suba|criar|crie|cria|alter|mudar|mude|muda|pausar|pause|ativar|ative|edit|configur|cadastr|envia|envie|enviar|responder|responda|preencher|preencha|trocar|troque|apagar|excluir|instalar|instale|comprar|pagar|agendar|agende|aprovar|aprove|cancelar|cancele|ligar|desligar)/;

// 15/12 (conserto): frases de cuidado como "não mexa nos processos do agente Claude no PC" ou "não publique"
// diziam o que NÃO fazer, mas contavam como o tipo da tarefa. A campanha da Herbomel virou "manutenção" (5 min)
// e parou no clique de Publicar. Agora o que vem depois de "não/nunca/nem/sem" (até a vírgula ou o ponto) sai
// antes de classificar.
export function semNegacoes(t) {
  return String(t || '').replace(/\b(nao|nunca|nem|jamais)\b[^.,;:!?\n]{0,120}/g, ' ');
}

// Devolve { tipo, limite_min, peso, sem_opus, ajuste } a partir do pedido e dos campos que a conversa mandou.
// Pedido que só lê (sem ação): vale também para tarefa sem tela.
// 31AP: o pedido manda mexer em algo (as mesmas palavras de ação do classificar; o que vem depois de "não" não conta).
export function pedeAcao(texto) { return ACAO.test(semNegacoes(semAcento(String(texto || '')))); }
export function soLeitura(texto) { const t = semNegacoes(semAcento(String(texto || ''))); return LEITURA.test(t) && !ACAO.test(t); }

export function classificar({ texto, pasta, tela, peso, pesoDado }) {
  const t = semNegacoes(semAcento(texto));
  let tipo;
  if (pasta === 'editor') tipo = 'video';
  // 24/12: manutenção só quando o objetivo é o próprio PC ("espaço livre no disco" no fim do pedido não conta; ver tipo.js)
  else if (MANUTENCAO.test(CONSERTOS.CAMINHO ? semCaminhos(t) : t) && (!TIPO.OBJETIVO || ehDoPc(texto))) tipo = 'manutencao';
  else if (!tela) tipo = 'arquivos';
  else if (LEITURA.test(t) && !ACAO.test(t)) tipo = 'leitura';
  else tipo = 'tela';
  let p = PESOS_OK.includes(peso) ? peso : 'normal';
  let ajuste = '';
  const soCaminho = tipo !== 'manutencao' && tipo !== 'video' && MANUTENCAO.test(t);   // era "manutenção" só pelo caminho (ou, 24/12, por palavra solta): mesmo peso e modelo de antes
  const soPalavra = soCaminho && MANUTENCAO.test(CONSERTOS.CAMINHO ? semCaminhos(t) : t);
  if (tipo === 'manutencao' || soCaminho) {
    if (p !== 'leve' && !pesoDado) { p = 'leve'; ajuste = soCaminho ? 'peso leve (mande peso = "normal" se precisar)' : 'manutenção do PC vai no peso leve'; }
    if (p === 'forte') { p = 'normal'; ajuste = soCaminho ? 'peso normal (sem o modelo mais caro)' : 'manutenção do PC nunca vai no modelo mais caro'; }
  } else if ((tipo === 'arquivos' || tipo === 'leitura') && !pesoDado) {
    p = 'leve';
    ajuste = (tipo === 'arquivos' ? 'tarefa de arquivo' : 'tarefa de tela que só lê') + ' vai no peso leve (mande peso = "normal" se precisar)';
  }
  let limite = LIMITES_MIN[tipo];
  // Arquivo pesado de propósito (normal/forte) não para em 2 min: ganha o limite de tela.
  if (tipo === 'arquivos' && p !== 'leve') limite = p === 'forte' ? LIMITES_MIN.video : LIMITES_MIN.tela;
  if (tipo === 'leitura' && p !== 'leve') limite = LIMITES_MIN.tela;
  if (p === 'forte' && tipo !== 'manutencao') limite = Math.max(limite, LIMITES_MIN.video);
  if (tipo === 'leitura' || tipo === 'tela') limite = Math.max(limite, CONSERTOS.NAVEGADOR_MIN || 0);
  if (tipo === 'arquivos') limite = Math.max(limite, CONSERTOS.ARQUIVOS_MIN || 0, limitePesada(trabalhoDe({ texto, tela, pasta, tipo })));
  return { tipo, limite_min: limite, peso: p, sem_opus: tipo === 'manutencao' || soCaminho, ajuste, ...(soCaminho ? { soCaminho: true } : {}), ...(soPalavra ? { soPalavra: true } : {}) };
}
const PESOS_OK = ['leve', 'normal', 'forte'];

// Mapa de logins (o que cada PC tem logado no navegador). Só regras certas; o resto passa.
// pc = parte do apelido do PC. Conferido nas anotações do Leonardo de 13 a 15/12/2026.
// 18/12 (reclamação 55: "travou a Mineirita e o Google Ads da Herbomel pedindo confirmação de PC"):
//  - Google Ads não entra mais no mapa: rodou nos dois PCs (Herbomel, Evo e Mineirita em 16 e 17/12).
//  - "anúncio"/"campanha" só conta como Meta quando o texto não fala de Google.
//  - Evo só conta para Meta/Instagram/Google Meu Negócio (o site da Evo é feito no PC do Leonardo).
//  - Meta da Mineirita/Labevic saiu: não se sabe ao certo em qual PC está o login (falta o Leonardo confirmar).
const META_FORTE = /\bmeta\b|facebook|instagram|business (suite|manager)|gerenciador de anuncios/;
const META_FRACO = /anunci|campanha|gerenciador|business/;
// Revisor AR: com o cliente no mapa (30AJ), "campanha" de um pedido da Loja Integrada/Merchant Center da Herbomel no PC
// do Leonardo era barrada como Meta. Palavra fraca não conta como Meta quando o texto fala de Google ou dessas lojas.
const NAO_META = /google|loja integrada|merchant center|mercado livre/;
export function falaDeMeta(t) { return META_FORTE.test(t) || (META_FRACO.test(t) && !NAO_META.test(t)); }
export const MAPA_LOGINS = [
  { assunto: 'Meta da Herbomel', pc: 'gabriela', se: t => /herbomel/.test(t) && falaDeMeta(t) },
  { assunto: 'Evo Garage (Meta, Instagram, Google Meu Negócio)', pc: 'gabriela', se: t => /\bevo\b|evo garage|evo garagem|funilaria/.test(t) && (falaDeMeta(t) || /meu negocio|perfil da empresa|google business/.test(t)) },
  { assunto: 'Meta do Contemporâneo', pc: 'gabriela', se: t => /(contemporaneo|salgadinho)/.test(t) && falaDeMeta(t) },
  { assunto: 'Shopee e TikTok Seller', pc: 'leonardo', se: t => /shopee|tiktok (seller|shop)|seller center/.test(t) },
  { assunto: 'anúncios da Atlas/Helix', pc: 'leonardo', se: t => /\b(atlas|helix)\b/.test(t) && /(meta|facebook|business|gerenciador|anunci|campanha|discord)/.test(t) },
  // 18/12 01:41: ele confirmou: Meta da Labevic e da Atlas no PC do Leonardo; Meta da Herbomel no PC Gabriela; Google nos dois.
  { assunto: 'Meta da Labevic', pc: 'leonardo', se: t => /labevic/.test(t) && falaDeMeta(t) },
  { assunto: 'Cloudflare, Clarity e Canva', pc: 'leonardo', se: t => /cloudflare|clarity|\bcanva\b/.test(t) }
];

// null = pode mandar; senão { assunto, pc_certo } do login que está em OUTRO PC.
export function conferirMapa(texto, pc, pcs) {
  const t = semAcento(texto);
  const achados = MAPA_LOGINS.filter(r => r.se(t));
  if (!achados.length) return null;
  const meu = semAcento(pc.apelido || pc.nome);
  if (achados.some(r => r.pc && meu.includes(r.pc))) return null;     // pelo menos um login é deste PC: passa
  const incerto = achados.find(r => !r.pc);
  if (incerto) return { assunto: incerto.assunto, pc_certo: null };
  const r = achados[0];
  const certo = pcs.find(p => semAcento(p.apelido || p.nome).includes(r.pc));
  if (!certo) return null;
  return { assunto: r.assunto, pc_certo: certo.apelido || certo.nome };
}

// 18/12 (reclamação 19: a pausa urgente da Herbomel esperou 32 min na fila da tela, gastando).
// Urgente = o Claude da conversa marcou urgente, ou o pedido é para parar gasto (pausar/desligar campanha ou anúncio).
// urgente = false desliga a detecção automática.
export function ehUrgente(a, texto) {
  if (a.urgente === true || a.urgente === 'true') return true;
  if (a.urgente === false || a.urgente === 'false') return false;
  const t = semAcento(texto);
  if (/\burgente\b|\burgencia\b/.test(t)) return true;
  if (/\bnao (paus|pare|desliga|desativ|suspend)/.test(t)) return false;
  return /\b(paus|pare\b|parar|desliga|desativ|suspend)\w*[^.\n]{0,60}(campanha|anuncio|conjunto|gasto|verba)/.test(t);
}

// Dia no fuso do Brasil (o mesmo de somarGasto).
export function diaBR(ms = Date.now()) { return new Date(ms - 3 * 3600e3).toISOString().slice(0, 10); }
export function horaBRnum(ms = Date.now()) { return new Date(ms - 3 * 3600e3).getUTCHours(); }

export function curto(x, n = 50) { x = String(x || '').replace(/\s+/g, ' ').trim(); return x.length > n ? x.slice(0, n - 1) + '…' : x; }
export function idade(ms) {
  const m = Math.round(ms / 60000);
  return m < 60 ? m + ' min' : m < 48 * 60 ? Math.round(m / 60) + ' h' : Math.round(m / 1440) + ' dias';
}

// 18/12: TRAVOU_MS = tarefa rodando sem nenhum passo novo há tanto tempo (vídeo/editor tem folga maior) → aviso na hora.
// 18/12 (melhoria contínua, reclamações 7, 28, 49, 53, 64 e 65 do doc de 128): regras curtas que vão junto de
// toda tarefa de tela (não é instalação nem configuração no PC: é só texto no pedido, que o servidor já monta).
// Desfazer: REGRAS_TELA = ''.
export const REGRAS_TELA = '\n\nREGRAS FIXAS DO LEONARDO (tarefa de tela):' +
  '\n- Use o navegador que já está aberto e logado no perfil certo, numa aba que ele consiga ver. Nunca abra um Chrome só seu. Nunca apague cookies, cache ou dados do navegador. Nunca feche o Claude no PC.' +
  '\n- Nunca peça para ele avisar que largou o PC: confira sozinho e volte.' +
  '\n- Antes de perguntar "continuo esperando?", confira você mesmo se o trabalho já terminou.' +
  '\n- Upload, análise ou página carregando por mais de 1 minuto: não fique parado. Faça outra parte ou termine com "aguardando <o quê>" e o que falta (o servidor volta a conferir sozinho).' +
  '\n- Não achou o que procurava (arquivo, vídeo, botão, login)? Tente 3 caminhos. Se ainda não achar, termine com uma pergunta curta, sem ficar parado.' +
  '\n- Se mudou algo na tela, salve 1 print do resultado na pasta desta tarefa e diga o caminho na resposta.' +
  '\n- No fim, escreva uma linha começando com \'COMO FIZ:\' com o caminho que deu certo (menus/botões, sem senha, sem dado de cliente).';

// 18/12 (receitas): o sistema aprende com o que deu certo (regra dele: deduzir do que já foi feito, tentar 3 jeitos,
// não começar do zero). Tarefa de tela que termina "feita" guarda a linha "COMO FIZ:" por PC + lugar (+ cliente);
// a próxima tarefa de tela do MESMO PC, MESMO lugar e MESMO cliente recebe as 2 últimas como dica.
// Desligar: RECEITAS.LIGADAS = false (tudo) ou sem_receita = true na tarefa.
export const RECEITAS = { LIGADAS: true, GUARDAR: 3, USAR: 2, MAX_LETRAS: 400, MAX_CHAVES: 300 };
export const LUGARES = [
  ['google-ads', t => /google ads|adwords/.test(t)],
  ['merchant-center', t => /merchant center/.test(t)],
  ['meu-negocio', t => /meu negocio|perfil da empresa|google business|perfil do google/.test(t)],
  ['google-analytics', t => /google analytics|\bga4\b/.test(t)],
  ['loja-integrada', t => /loja integrada/.test(t)],
  ['shopee', t => /shopee/.test(t)],
  ['tiktok-shop', t => /tiktok (seller|shop)|seller center/.test(t)],
  ['mercado-livre', t => /mercado livre/.test(t)],
  ['meta', t => falaDeMeta(t)],
  ['cloudflare', t => /cloudflare/.test(t)],
  ['clarity', t => /clarity/.test(t)],
  ['canva', t => /\bcanva\b/.test(t)],
  ['google-drive', t => /google drive|\bdrive\b/.test(t)]
];
// Chave do lugar onde a tarefa mexe: "meta:herbomel", "google-ads", "site:loja.com.br"… null = não deu para saber.
// A chave leva o cliente quando a tarefa tem cliente: receita de um cliente nunca vai para outro.
export function chaveReceita(texto, cliente) {
  const t = semNegacoes(semAcento(texto));
  let lugar = (LUGARES.find(([, se]) => se(t)) || [])[0];
  if (!lugar) {
    const sem = t.replace(/[^\s@]+@[^\s@]+/g, ' ');   // e-mail não é site
    const m = sem.match(/\b((?:[a-z0-9-]+\.)+(?:com\.br|net\.br|org\.br|com|net|org|app|io|br))\b/);
    if (m) lugar = 'site:' + m[1].replace(/^www\./, '');
  }
  if (!lugar) return null;
  const c = semAcento(cliente).replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');
  return c ? lugar + ':' + c : lugar;
}
// A linha "COMO FIZ:" da resposta (a última), ou null.
export function lerComoFiz(resposta) {
  const ms = [...String(resposta || '').matchAll(/^[\s>*_#-]*COMO FIZ\s*:\**\s*(.+)$/gim)];
  if (!ms.length) return null;
  const x = ms[ms.length - 1][1].replace(/\*+$/, '').trim();
  return x.length >= 5 ? curto(x, 300) : null;
}

// 28AA (fila por abas; reclamação "só uma tarefa por vez usa a tela de cada PC"): o agente do PC que sabe trabalhar em
// abas separadas (extensão Playwriter, sem mouse) diz abas: N (0 a 4) a cada busca de pedidos. Com N > 0, tarefa de
// tela que é só navegador pega uma vaga de aba em vez da trava da tela (até N juntas por PC); a do mesmo cliente + site
// não junta (mesmo login). Sem o campo, N = 0 ou ligado = false: tudo na trava única da tela, como antes.
// 33CA: VOLTA_TELA = resposta com a linha "SEM_ABA: <motivo>" (ou campo sem_aba) de tarefa que estava numa aba volta
// para a fila como tarefa de tela comum, e o PC fica CASTIGO_MS sem abas (chave pcSemAbas:<pc>). Desligar: false.
export const ABAS = { ligado: true, MAX: 4, VOLTA_TELA: true, CASTIGO_MS: 30 * 60e3 };
// 24/12: quando foi o próprio PC que conferiu (sem abrir a IA), ele pede um castigo curto (sem_aba_min): conferir de novo
// custa segundos. Em 24/12 a extensão voltou às 18h45 e o PC ficou sem abas até 19h12. Nunca passa do castigo normal.
export function castigoAba(min) { return Number.isFinite(min) && min >= 1 ? Math.min(ABAS.CASTIGO_MS, min * 60e3) : ABAS.CASTIGO_MS; }
// 33CA (pedido dele: "a não ser que eu falar que está liberado usar o PC"): ajustar_pc { pc, liberado: true, horas }
// (ou liberar_pc no tarefa_no_pc) guarda pcLiberado:<pc> = { ate }. Enquanto vale, tarefa de tela daquele PC vai com
// liberado: true (o agente usa a tela sem esperar o mouse parar) e a de navegador com as abas cheias usa a trava da
// tela em vez de esperar. Vence sozinho. Só PC dele. Desligar: LIBERADO.ligado = false.
export const LIBERADO = { ligado: true, HORAS: 3, MIN_H: 0.5, MAX_H: 12 };
// 22/12 (conserto 3, visto ao vivo às 23h21): uma tarefa cujo login estava no Edge respondeu SEM_ABA e o PC inteiro ficou
// 30 min sem abas, com 4 tarefas na fila. O castigo é para navegador em abas quebrado; motivo que é só daquela tarefa
// (login em outro navegador/perfil, precisa de mouse, deslogado) manda só ela para a tela. Volta: CONSERTOS.FILA = false.
export function semAbaSoDela(motivo) {
  const m = semAcento(motivo);
  if (/\b(extensao|playwriter|relay)\b[^.;]{0,40}\b(nao (conect|respond|abr|ach|esta (instalad|ligad|conectad))|caiu|desconect|travou|quebrou|reinici)/.test(m)) return false;
  return CONSERTOS.FILA && /\bedge\b|\blogin\b|\blogad|deslogad|\bsenha\b|\bcodigo\b(?! 76)|captcha|outro (navegador|perfil|chrome)|\bmouse\b|\bteclado\b|programa do windows/.test(m);
}
// Quantas abas o agente deste PC disse que sabe usar (0 = só a trava da tela).
export function abasN(info) {
  if (!ABAS.ligado || !info || !Number.isInteger(info.abas)) return 0;
  return Math.max(0, Math.min(ABAS.MAX, info.abas));
}
const ABA_SIM = /\b(sites?|navegador|chrome|meta|facebook|instagram|shopee|tiktok|google ads|merchant center|meu negocio|gerenciador|business|loja integrada|mercado livre|youtube|anuncios?|campanhas?)\b|https?:\/\/|www\./;
const ABA_NAO = /\b(editor|arquivos?|pastas?|area de trabalho|desktop|windows|explorador|programas?|mouse|teclado|videos?|render\w*|ffmpeg|mp4|instal\w*|baix(ar|e|a|ou)|download\w*|upload\w*|anex\w*|imprim\w*|impressora)\b/;
// Pedido só de navegador (fala de site/Meta/Shopee… e não de editor, arquivo local, programa, mouse, vídeo, instalar).
import { tirarProibidos, tirarFalsoArquivo, pedeEdge } from './fila_motivo.js';   // 24/12: fila à toa
export { FILA } from './fila_motivo.js';
export function soNavegador(t) { return !!t && !t.semAba && porqueTela(t) === null; }
// null = só navegador (vai para uma aba); senão, por que precisa da tela inteira, em palavras simples.
export function porqueTela(t) {
  if (!t || t.tela === false || t.pasta === 'editor' || ['video', 'manutencao', 'arquivos'].includes(t.tipo)) return 'não é tarefa só de navegador';
  let x = semNegacoes(tirarProibidos(semAcento(t.texto)));
  if (pedeEdge(x)) return 'é no Edge, e as abas são do Chrome';
  if (CONSERTOS.FILA) x = tirarFalsoArquivo(semCaminhos(x))
    .replace(/\bsem (usar |mexer (no |em )?|tocar (no |em )?|abrir |precisar d[eo] )?(o |a |os |as )?(mouse|teclado|programas?|arquivos?|baixar|download|instalar)( e (o )?teclado| nem (o )?teclado)?\b/g, ' ')
    .replace(/\b(salv|grav|guard|escrev|anot|registr)\w* [^.;!?\n]{0,80}?\b(arquivos?|pastas?)\b/g, m => /\b(baix|download|upload|anex|envi|sub(ir|a)|video|imag|foto)/.test(m) ? m : ' ');
  const nao = x.match(ABA_NAO);
  return nao ? 'o pedido fala em "' + nao[0] + '"' : ABA_SIM.test(x) ? null : 'o pedido não diz que é só site';
}
// Cliente + site da tarefa (mesma chave = mesmo login: não rodam juntas em abas). null = não deu para saber.
export function chaveAba(t) {
  if (!t || t.pasta === 'editor') return null;
  const k = chaveReceita(t.texto || '', t.cliente);
  if (k) return k;
  const m = semNegacoes(semAcento(t.texto)).match(/\b(tiktok|youtube|whatsapp|pinterest|kwai)\b/);
  if (!m) return null;
  const c = semAcento(t.cliente).replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');
  return c ? m[1] + ':' + c : m[1];
}
export function grupoAba(t) { return (t.cliente ? t.cliente + ' · ' : '') + t.id; }
export function textoAba(grupo) {
  return '\n\nGrupo de abas: ' + grupo + '\nUse só abas novas suas (deste grupo), não mexa nas abas dos outros.';
}
// Receita com senha, código, token, e-mail, telefone ou número comprido (CPF, CNPJ, cartão, conta) é descartada.
export function receitaSegura(x) {
  const s = String(x || '');
  const t = semAcento(s);
  if (/senha|password|passwd|\bpin\b|codigo|token|\b2fa\b|\botp\b|autenticador|cartao|\bcvv\b|\bcpf\b|\bcnpj\b|chave pix|api key/.test(t)) return false;
  if (/[^\s@]+@[^\s@]+\.[^\s@]+/.test(s)) return false;
  if (/(\d[\s().\/-]*){8,}/.test(s)) return false;
  if (/[?&](token|key|code|sig|auth|session|senha)=/i.test(s)) return false;
  return true;
}
// Revisor 24P (bug 2): clientes conhecidos (mesmo sem ficha). Receita que cita um deles e não é do cliente da tarefa
// não é guardada nem usada. Só nomes (os mesmos do mapa de logins), nada de dado de cliente.
export const CLIENTES_CONHECIDOS = ['Labevic', 'Atlas', 'Helix', 'Herbomel', 'Mineirita', 'Evo', 'Tulha', 'Contemporaneo', 'Ouro Mineiro'];
export function citaConhecido(texto, cliente, apelidos = []) {
  const t = ' ' + semAcento(texto).replace(/[^a-z0-9]+/g, ' ') + ' ';
  const meu = ' ' + semAcento([cliente].concat(apelidos).join(' ')).replace(/[^a-z0-9]+/g, ' ') + ' ';
  return CLIENTES_CONHECIDOS.filter(n => { const k = ' ' + semAcento(n).replace(/[^a-z0-9]+/g, ' ').trim() + ' '; return t.includes(k) && !meu.includes(k); });
}
// O texto que vai junto da tarefa nova (as mais novas primeiro, no máximo MAX_LETRAS).
export function textoReceitas(lista) {
  if (!lista || !lista.length) return '';
  const dia = ms => new Date(ms - 3 * 3600e3).toISOString().slice(5, 10).split('-').reverse().join('/');
  // Revisor 24P (bug 2): só o "como fiz" vai junto (o pedido guardado podia trazer nome de outro cliente).
  const corpo = lista.map(r => '(' + dia(r.quando) + ') ' + r.como_fiz).join(' | ');
  return '\n\nDa última vez neste PC deu certo assim: ' + curto(corpo, RECEITAS.MAX_LETRAS) +
    '\n(É só uma dica: confira a tela antes de seguir; se mudou, tente outros caminhos.)';
}

// ---------------------------------------------------------------- o que melhorar (18/12, "melhoria contínua que se auto-pede")
// O servidor anota sozinho o que deu errado com as tarefas (travou, erro, pergunta, login barrado…) com uma chave curta
// (o lugar, ex. "meta:Herbomel", ou o tipo da tarefa) e junta numa lista curta para quem cuida do sistema ler (gasto_pc,
// painel e uma linha no resumo das 22 h). Só o nome da ficha do cliente entra no texto. Desligar: PROBLEMAS = false.
export const PROBLEMAS = true;
export const PROBLEMAS_DIAS = 7, PROBLEMAS_MAX = 500;
const NOMES_LUGAR = { 'google-ads': 'Google Ads', 'merchant-center': 'Merchant Center', 'meu-negocio': 'Google Meu Negócio', 'google-analytics': 'Google Analytics',
  'loja-integrada': 'Loja Integrada', shopee: 'Shopee', 'tiktok-shop': 'TikTok Shop', 'mercado-livre': 'Mercado Livre', meta: 'Meta', cloudflare: 'Cloudflare',
  clarity: 'Clarity', canva: 'Canva', 'google-drive': 'Google Drive' };
const NOMES_TIPO = { tela: 'de tela', arquivos: 'de arquivos', leitura: 'de leitura de tela', video: 'de vídeo/editor', manutencao: 'de manutenção do PC' };
// Chave curta: lugar (mesmo jeito das receitas, sem o cliente) ou tipo da tarefa; + ":" + nome da ficha quando há cliente.
export function chaveProblema(t) {
  const lugar = t.pasta === 'editor' ? null : (chaveReceita(t.texto || '') || null);
  const base = lugar || (t.pasta === 'editor' ? 'video' : t.tipo || (t.tela === false ? 'arquivos' : 'tela'));
  return t.cliente ? base + ':' + String(t.cliente).slice(0, 40) : base;
}
// "meta:Herbomel" → "em Meta (Herbomel)"; "tela" → "de tela"; "site:loja.com.br" → "em site loja.com.br".
export function ondeProblema(chave) {
  const p = String(chave || '').split(':');
  let base, cli;
  if (p[0] === 'site') { base = 'em site ' + (p[1] || ''); cli = p.slice(2).join(':'); }
  else if (p[0] === 'pc') { const n = p.slice(1).join(':') || '?'; return 'no ' + (/^pc\b/i.test(n) ? n : 'PC ' + n); }   // 32AV: espera_uso
  else { base = NOMES_TIPO[p[0]] || 'em ' + (NOMES_LUGAR[p[0]] || p[0]); cli = p.slice(1).join(':'); }
  return base + (cli ? ' (' + cli + ')' : '');
}
// Uma sugestão fixa por tipo: [o que acontece, o que fazer].
export const SUGESTOES = {
  travou: ['travam sem passo novo', 'revisar receita/caminho'],
  empurrao: ['precisam de empurrão para mudar de caminho', 'revisar receita/caminho'],
  erro: ['terminam com erro', 'ver a causa do erro e ajustar o pedido ou a receita'],
  retentou: ['dão erro passageiro (rede ou site fora)', 'ver se o site ou a internet do PC está instável'],
  insistiu: ['dizem "não consegui" de primeira', 'deixar o pedido mais claro ou guardar a receita'],
  desistiu: ['não conseguem nem insistindo', 'ver o que falta para conseguir'],
  pergunta: ['param com pergunta', 'pôr na ficha ou no pedido a resposta que se repete'],
  login_outro_pc: ['são barradas pelo mapa de logins', 'conferir mapa de logins'],
  cliente_misturado: ['fazem o conferente apitar (mistura de clientes)', 'revisar a ficha e os pedidos desse cliente'],
  cedeu_vez: ['seguram a tela tempo demais', 'dividir em tarefas menores'],
  pausou_repeticao: ['giram em falso e pausam sozinhas', 'revisar receita/caminho'],
  muitas_voltas: ['batem o teto de voltas automáticas (tentar sozinho)', 'deixar o pedido mais claro ou dividir a tarefa'],
  voltou: ['terminam esperando algo de fora', 'pedir só depois que estiver pronto ou esperar menos'],
  lenta: ['passam da meta de tempo', 'achar o passo lento (login, caminho, receita) e encurtar'],
  espera_uso: ['ficam esperando o PC achar que ninguém está mexendo no mouse/teclado', 'consertar o detector de uso no programa do PC (thread de instalação)'],
  sem_perguntar: ['batem o limite de tempo e continuaram sozinhas (pedido sem perguntar)', 'dar mais tempo ou dividir a tarefa'],
  sem_tela: ['batem o limite de tempo e continuaram sozinhas (sem tela, com andamento novo)', 'dar mais tempo ou dividir a tarefa'],
  sem_valor_atual: ['mudam lance, verba ou campanha sem dizer quanto está hoje', 'ler o valor na hora e mandar valor_atual, lido_em e objetivo'],
  disco_cheio: ['pegaram o disco quase cheio', 'liberar espaço no disco C: (vídeos velhos e arquivos temporários)']
};

// 32AV (reclamação "larguei tem 30 minutos, tá zoando?"; 3 tarefas paradas no PC Gabriela): quem decide esperar o uso
// humano é o PROGRAMA DO PC (detector/trava local), não o servidor nem o Claude da tarefa: nada no /pc/pedidos ou no
// /pc/andamento diz isso e uma continuação não destrava o detector. Então o servidor só CONTA: linha de andamento (ou o
// campo livre "aviso" do /pc/pedidos, para a tarefa dona da tela) que fala em esperar alguém largar o mouse/teclado →
// "espera_uso" no o que melhorar, por PC (uma vez por tarefa). Nenhum botão, nada muda na tarefa.
// Desligar: ESPERA_USO.ligado = false.
export const ESPERA_USO = { ligado: true, VOLTA: true };
const USO_HUMANO = new RegExp([
  /\balguem (esta |estava |ainda )?(usando|mexendo|operando|no (pc|computador|mouse|teclado))/,
  /\b(uso|atividade|presenca) (humana?|do usuario|de usuario|de alguem)/,
  /\busuario (esta |ainda )?(ativo|usando|mexendo|presente)/,
  /\b(mouse|teclado)( e o (mouse|teclado))? (em uso|ativo|sendo usado|se mexendo|mexendo|mexeu)/,
  /\b(esper|aguard)\w* (o |a |ele |voce |alguem |o leonardo |o usuario |a pessoa )?(largar|soltar|parar de mexer|parar de usar|sair do (pc|computador|mouse))/,
  /\b(esper|aguard)\w* (o pc |o computador |a tela )?(ficar |estar )?(livre de uso|ocios|parad[oa] de uso|sem uso|sem ninguem)/,
  /\b(esper|aguard)\w* (a |de )?(inatividade|ociosidade)/,
  /\b(esper|aguard)\w*[^.\n]{0,30}\btrava (local|de uso|da tela|de tela)/,
  /\bdetect\w* (uso|movimento|atividade) (do |no |de )?(mouse|teclado|humano|usuario|pc)/,
  /\b(o leonardo|voce|a pessoa|o usuario|ele) (esta |ainda esta )?(usando|mexendo)( no| em)? (o )?(pc|computador|mouse|teclado)/,
  /\bidle\b/
].map(r => r.source).join('|'));
export function falaDeEsperaUso(linha) { return ESPERA_USO.ligado !== false && USO_HUMANO.test(semAcento(linha)); }

// 33BG (painel ao vivo: "disco C: com 0,00 GB livres", "O disco tem 6 GB livres", vídeo que não abre): o servidor lê o
// espaço livre que aparece nas linhas de andamento e nas respostas/perguntas (ou no campo disco_gb, se o agente mandar),
// guarda por PC, avisa UMA vez a cada 6 h quando fica abaixo de MIN_GB e, na tarefa nova de vídeo/editor para esse PC
// (visto há menos de 2 h), junta uma linha curta pedindo para liberar espaço com cuidado. Desligar: DISCO.ligado = false.
// 33BP (falso alarme: "o pendrive tem 1,6 GB livres", "sobram 2 GB livres no cartão" viravam disco C cheio): só conta o
// número quando o texto fala do disco do PC (disco C, C:, unidade C, disco local, SSD, HD, "no disco"); pendrive, cartão,
// Drive, nuvem, pasta, arquivo, vídeo, celular e outras unidades (D:, E:) não contam. O campo disco_gb sempre vale.
// "disco cheio"/"no space left" seguem contando (já falam do disco). Desligar: DISCO.SO_COM_CONTEXTO = false (volta ao antigo).
export const DISCO = { ligado: true, MIN_GB: 3, AVISO_MS: 6 * 3600e3, RECENTE_MS: 2 * 3600e3, SO_COM_CONTEXTO: true };
const DISCO_SIM = /\bdisco\b(?! (externo|virtual|de rede|\(?[abd-z]:))|\bc:|\(c:\)|\bunidade c\b|\bdrive c\b|\bssd\b(?! externo)|\bhd\b(?! externo)|\bdisk\b|\b(hard|local) drive\b|\barmazenamento do (pc|computador|notebook)\b/;
const DISCO_NAO = /pen ?drive|\bcart(ao|oes)\b|\b(micro)?sd\b|\bdrive\b|\bnuvem\b|\bpasta\b|\barquivos?\b|\bvideos?\b|\bcelular\b|\btelefone\b|\busb\b|\bexterno\b|\b[abd-z]:(?=[\s\\)]|$)|\bunidade [abd-z]\b/;
// Trecho da linha em volta do número (entre ";", ", ", ". " ou " - "): o contexto vale primeiro ali; sem nada ali, vale a linha.
function trechoDe(linha, i) {
  const ant = Math.max(linha.lastIndexOf(';', i), linha.lastIndexOf(', ', i), linha.lastIndexOf('. ', i), linha.lastIndexOf(' - ', i));
  const prox = [';', ', ', '. ', ' - '].map(s => linha.indexOf(s, i + 1)).filter(x => x >= 0);
  return linha.slice(ant + 1, prox.length ? Math.min(...prox) : linha.length);
}
function doDisco(linha, i) {
  if (DISCO.SO_COM_CONTEXTO === false) return true;
  const t = trechoDe(linha, i);
  if (DISCO_SIM.test(t)) return true;
  if (DISCO_NAO.test(t)) return false;
  return DISCO_SIM.test(linha) && !DISCO_NAO.test(linha.replace(DISCO_SIM, ' '));
}
const DISCO_NUM = /(?:^|[^\d.,])(\d{1,6}(?:[.,]\d{1,3})?)\s*(gb|gib|mb|mib|tb)\s*(?:de espaco\s*)?(?:livres?|free|disponive(?:l|is))\b|\b(?:espaco livre|livres?|free space|free)\s*(?:em disco|no disco|(?:no |em )?c:)?\s*[:=]?\s*(\d{1,6}(?:[.,]\d{1,3})?)\s*(gb|gib|mb|mib|tb)\b/g;
const DISCO_CHEIO = /\bdisco( c:?| \(c:\)| local)?( (esta|ficou|estava|ta))?( (totalmente|completamente))? cheio\b|\bsem espaco( livre)? (em|no|do) disco\b|\bespaco (em disco )?insuficiente (em|no) disco\b|\bno space left\b|\bnot enough (disk )?space\b|\bdisk (is )?full\b/g;
// Nuvem, memória e placa de vídeo não são o disco do PC.
const DISCO_FORA = /google drive|onedrive|one drive|dropbox|icloud|\bnuvem\b|\bcloud\b|\bram\b|memoria|\bvram\b|pendrive|placa de video|\bgpu\b/;
const DISCO_ECO = /o disco tinha [\d.,]+ gb livres; libere/;   // a nossa própria linha repetida pelo PC não é leitura nova
// Revisor BL: "Drive" sozinho é o Google Drive (nuvem), a não ser que a linha fale de uma unidade (C:, "hard drive").
const DISCO_DRIVE = /\bdrive\b/, DISCO_UNIDADE = /\b[a-z]:|\b(hard|local|disk) drive\b/;
// Revisor BL: quanto precisa ("precisa de 5 GB livres", "deixe 1 GB livre") não é o que o disco tem.
const DISCO_PRECISA = /\b(precis\w*|necessari\w*|requer\w*|exig\w*|pelo menos|ao menos|no minimo|minimo de|deix(e|ar)|liber(e|ar)|need\w*|requir\w*|at least)\s+(de\s+|ter\s+|uns\s+|cerca de\s+)?$/;
// Revisor BL: "2.048 MB" / "1.024 GB" é milhar (pt-BR), não decimal; "0,00", "4,31" e "1.6" seguem decimais.
function numLido(x) { const s = String(x); return Number(/^[1-9]\d{0,2}[.,]\d{3}$/.test(s) ? s.replace(/[.,]/, '') : s.replace(',', '.')); }
// O último valor dito (o estado mais novo); com "C:" logo antes, prefere esse. null = o texto não fala do espaço.
export function lerDisco(texto) {
  if (DISCO.ligado === false) return null;
  const achou = [];
  for (const linha of semAcento(texto).split(/\n+/)) {
    if (!linha.trim() || DISCO_FORA.test(linha) || DISCO_ECO.test(linha) || (DISCO_DRIVE.test(linha) && !DISCO_UNIDADE.test(linha))) continue;
    const daLinha = [];
    for (const m of linha.matchAll(DISCO_NUM)) {
      const n = numLido(m[1] || m[3]), u = m[2] || m[4];
      if (!isFinite(n)) continue;
      if (m[1] && DISCO_PRECISA.test(linha.slice(Math.max(0, m.index - 40), m.index + m[0].indexOf(m[1])))) continue;   // revisor BL
      const gb = /^t/.test(u) ? n * 1024 : /^m/.test(u) ? n / 1024 : n;
      if (!doDisco(linha, m.index + m[0].indexOf(m[1] || m[3]))) continue;   // 33BP
      daLinha.push({ gb, i: m.index, c: /\bc:\s*\)?[^\d]{0,25}$/.test(linha.slice(Math.max(0, m.index - 30), m.index + 1)) });
    }
    for (const m of linha.matchAll(DISCO_CHEIO)) daLinha.push({ gb: 0, c: true, i: m.index });
    achou.push(...daLinha.sort((a, b) => a.i - b.i));
  }
  if (!achou.length) return null;
  const c = achou.filter(x => x.c);
  const x = (c.length ? c : achou).at(-1);
  return Math.round(x.gb * 100) / 100;
}
export function numDisco(v) { return typeof v === 'number' && isFinite(v) && v >= 0 && v < 1e6 ? Math.round(v * 100) / 100 : null; }
export function gbTexto(gb) { return String(gb < 10 ? Math.round(gb * 10) / 10 : Math.round(gb)).replace('.', ','); }
// Linha curta que vai no pedido da tarefa nova de vídeo/editor (marcador fixo no começo para tirar ao mudar de PC).
export const DISCO_LINHA_INI = '\n\nAntes de começar: o disco tinha ';
export function linhaDisco(gb) { return DISCO_LINHA_INI + gbTexto(gb) + ' GB livres; libere espaço só movendo arquivos temporários seus para a Lixeira (nunca apague arquivos do Leonardo).'; }
export function tirarLinhaDisco(extra) { const i = String(extra || '').indexOf(DISCO_LINHA_INI); if (i < 0) return extra; const j = extra.indexOf('\n', i + 2); return extra.slice(0, i) + (j < 0 ? '' : extra.slice(j)); }
// Os 5 mais frequentes dos últimos 7 dias (tipo + chave), do mais frequente para o menos.
export function resumoProblemas(lista, agora = Date.now(), max = 5) {
  if (!PROBLEMAS) return [];
  const desde = agora - PROBLEMAS_DIAS * 86400e3;
  const g = new Map();
  for (const x of lista || []) {
    if (!x || !(x.quando >= desde) || x.quando > agora) continue;
    const k = x.tipo + '|' + x.chave;
    const y = g.get(k) || { tipo: x.tipo, chave: x.chave, ids: new Set(), ultimo: 0 };
    // 18/12 (revisor R1): conta TAREFAS diferentes, não vezes (3 perguntas da mesma tarefa = 1). Sem id: conta cada uma.
    y.ids.add(x.id ? 'id:' + x.id : 'ev:' + y.ids.size); y.vezes = y.ids.size; y.ultimo = Math.max(y.ultimo, x.quando);
    g.set(k, y);
  }
  return [...g.values()].sort((a, b) => b.vezes - a.vezes || b.ultimo - a.ultimo).slice(0, max).map(y => {
    const [oque, fazer] = SUGESTOES[y.tipo] || ['deram problema (' + y.tipo + ')', 'olhar com calma'];
    return { tipo: y.tipo, chave: y.chave, vezes: y.vezes, texto: 'Tarefas ' + ondeProblema(y.chave) + ' ' + oque + ' (' + y.vezes + 'x): ' + fazer };
  });
}
// ---------------------------------------------------------------- tarefas lentas (18/12, "demorar 1 hora numa campanha de 5 min")
// Tarefa de tela (ou do editor) que termina feita guarda a duração do TRABALHO (do primeiro passo ao fim, sem a fila da
// tela nem o tempo parado numa pergunta) por PC + lugar (a mesma chave das receitas: "meta:herbomel", "google-ads"…;
// sem lugar conhecido, o tipo). Passou da meta → anota "lenta" no "o que melhorar". gasto_pc e o painel mostram as 3
// mais lentas dos últimos 7 dias (mediana, pior e se melhorou ou piorou contra os 7 dias anteriores); tarefa nova no
// mesmo PC + lugar com 2 ou mais registros ganha costuma_levar ("≈ X min"). Desligar: LENTAS.ligado = false.
export const LENTAS = { ligado: true, META_MIN: 15, META_VIDEO_MIN: 30, DIAS: 7, MAX: 300, MIN_COSTUMA: 2, TOP: 3 };
// { chave, lugar } da tarefa: chave agrupa (com o cliente em minúsculas), lugar = true quando é um lugar de verdade
// (não só o tipo). null = não conta (tarefa só de arquivos).
export function chaveLenta(t, usaTela) {
  if (!t) return null;
  const editor = t.pasta === 'editor' || t.tipo === 'video';
  if (!editor && !usaTela) return null;
  const lugar = editor ? null : chaveReceita(t.texto || '', t.cliente);
  if (lugar) return { chave: lugar, lugar: true };
  const base = editor ? 'video' : (t.tipo || 'tela');
  const c = semAcento(t.cliente).replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');
  return { chave: c ? base + ':' + c : base, lugar: false };
}
// Nome curto para as listas: "Meta (Herbomel)", "tela", "vídeo/editor (Labevic)". Só o nome da ficha.
export function ondeLenta(t) {
  const base = t.pasta === 'editor' || t.tipo === 'video' ? 'video' : (chaveReceita(t.texto || '') || t.tipo || 'tela');
  return ondeProblema(t.cliente ? base + ':' + String(t.cliente).slice(0, 40) : base).replace(/^(em|de) /, '');
}
export function metaLenta(t) { return (t.pasta === 'editor' || t.tipo === 'video' ? LENTAS.META_VIDEO_MIN : LENTAS.META_MIN) * 60; }
const mediana = arr => { const a = arr.slice().sort((x, y) => x - y); const m = Math.floor(a.length / 2); return a.length % 2 ? a[m] : (a[m - 1] + a[m]) / 2; };
const minutos = seg => Math.round(seg / 6) / 10;
// Até TOP grupos (PC + lugar) com a maior mediana dos últimos DIAS; tendência contra os DIAS anteriores, se houver.
export function resumoLentas(lista, nomesPc = {}, agora = Date.now()) {
  if (!LENTAS.ligado) return [];
  const dia = LENTAS.DIAS * 86400e3;
  const g = new Map(), antes = new Map();
  for (const x of lista || []) {
    if (!x || !(x.quando <= agora)) continue;
    const k = x.pc + '|' + x.chave;
    if (x.quando >= agora - dia) { const y = g.get(k) || { pc: x.pc, onde: x.onde, seg: [] }; y.seg.push(x.seg); y.onde = x.onde; g.set(k, y); }
    else if (x.quando >= agora - 2 * dia) antes.set(k, (antes.get(k) || []).concat(x.seg));
  }
  return [...g.entries()].map(([k, y]) => ({ k, y, med: mediana(y.seg), pior: Math.max(...y.seg) }))
    .sort((a, b) => b.med - a.med || b.pior - a.pior).slice(0, LENTAS.TOP).map(({ k, y, med, pior }) => {
      const r = { onde: y.onde, pc: nomesPc[y.pc] || y.pc, tarefas: y.seg.length, mediana_min: minutos(med), pior_min: minutos(pior) };
      const ant = antes.get(k);
      if (ant && ant.length) {
        const m0 = mediana(ant);
        r.antes_min = minutos(m0);
        r.tendencia = med < m0 * 0.9 ? 'melhorou' : med > m0 * 1.1 ? 'piorou' : 'igual';
      }
      r.texto = r.onde + ' no ' + r.pc + ': mediana ' + r.mediana_min + ' min, pior ' + r.pior_min + ' min (' + r.tarefas + ' tarefa' + (r.tarefas > 1 ? 's' : '') + ')' +
        (r.tendencia ? ', ' + r.tendencia + ' (antes ' + r.antes_min + ' min)' : '');
      return r;
    });
}
// Mediana do mesmo PC + lugar nos últimos DIAS, "≈ X min", ou null (menos de MIN_COSTUMA registros).
export function costumaLevar(lista, pc, chave, agora = Date.now()) {
  if (!LENTAS.ligado || !chave) return null;
  const seg = (lista || []).filter(x => x && x.pc === pc && x.chave === chave && x.quando >= agora - LENTAS.DIAS * 86400e3 && x.quando <= agora).map(x => x.seg);
  if (seg.length < LENTAS.MIN_COSTUMA) return null;
  return '≈ ' + Math.max(1, Math.round(mediana(seg) / 60)) + ' min';
}

// 18/12 (31AO, ideia S1): limite pela duração real. O limite do tipo (15 min na tela…) cortava no meio tarefas que
// sempre levam mais (8 min dados a uma de ~18). Limite = maior entre o do tipo, (p75 das durações medidas do mesmo
// PC + lugar nos últimos LENTAS.DIAS × FATOR, com MIN_AMOSTRAS ou mais) e (N × FATOR, se o pedido diz "~N min" /
// "leva uns N minutos"), com teto min(LIMITE_MAX_MIN, TETO_MIN). Nunca abaixo do tipo. Manutenção do PC não muda.
// Desligar: LIMITE_REAL.ligado = false (volta a ser só o tipo).
// 32AY (painel: "vídeo/editor no PC do Leonardo: mediana 48 min" e tarefa nova do editor ainda com 30): o editor e o
// vídeo são medidos com a chave "video" (ou "video:cliente"), que não é "lugar", e o limite só olhava lugar. Agora
// VIDEO = true faz o limite do editor/vídeo usar as medições de vídeo do mesmo PC (de qualquer cliente). false = antes.
// 33BK (visto ao vivo: editor com "costuma levar ≈ 48 min" no limite e "tarefas assim levam ~37 min" na previsão; e
// limite_min 30 no estado_pc com a pergunta "Acabou o tempo da tarefa (45 min)"):
// PREVISAO = true: a previsão usa o mesmo número do limite (mediana do trabalho medido no mesmo PC + chave, guardada na
// tarefa ao criar); sem medição fica a antiga (do pedido à resposta) e diz de onde vem. false = antes.
// CONTINUACAO = true: a continuação sozinha (que manda 45 ao PC) vira o limite da tarefa, então estado_pc, ver_tarefa_pc,
// painel e a pergunta do PC mostram o mesmo N (e as próximas voltas seguem com ele). false = antes.
export const LIMITE_REAL = { ligado: true, FATOR: 1.3, MIN_AMOSTRAS: 3, TETO_MIN: 45, VIDEO: true, PREVISAO: true, CONTINUACAO: true };
// A chave que o limite consulta para a tarefa (null = só o tipo): lugar de verdade, ou vídeo/editor (32AY).
export function chaveLimite(kl) {
  if (!kl) return null;
  if (kl.lugar) return kl.chave;
  return LIMITE_REAL.VIDEO && /^video(:|$)/.test(kl.chave) ? kl.chave : null;
}
const grupoVideo = c => LIMITE_REAL.VIDEO && /^video(:|$)/.test(String(c || ''));
const PEDIDO_MIN = /(?:~\s*|\b(?:leva|levar|levam|demora|demorar|dura|durar)\s+(?:uns |umas |cerca de |mais ou menos |por volta de |quase |ate )?)(\d{1,3})\s*(?:min\b|minutos?\b)/;
export function minutosDoPedido(texto) {
  const m = semNegacoes(semAcento(texto)).match(PEDIDO_MIN);
  const n = m ? Number(m[1]) : 0;
  return n > 0 && n <= 600 ? n : 0;
}
const p75 = arr => { const a = arr.slice().sort((x, y) => x - y); return a[Math.max(0, Math.ceil(a.length * 0.75) - 1)]; };
// Durações (seg) medidas do mesmo PC + chave (vídeo: qualquer cliente, 32AY) nos últimos LENTAS.DIAS.
function amostrasReal(lista, pc, chave, agora) {
  if (!chave) return [];
  const mesma = x => x.chave === chave || (grupoVideo(chave) && grupoVideo(x.chave));
  return (lista || []).filter(x => x && x.pc === pc && mesma(x) && x.quando >= agora - LENTAS.DIAS * 86400e3 && x.quando <= agora && x.seg > 0).map(x => x.seg);
}
// 33BK: "costuma levar ≈ N min" (mediana, em min) — o mesmo número no motivo do limite e na previsão. null = poucas medições.
export function costumaReal({ lista, pc, chave, agora = Date.now() }) {
  const seg = amostrasReal(lista, pc, chave, agora);
  return seg.length >= LIMITE_REAL.MIN_AMOSTRAS ? Math.max(1, Math.round(mediana(seg) / 60)) : null;
}
// Devolve { limite_min, motivo } (motivo null = ficou o do tipo).
export function limiteReal({ tipo, limiteTipo, texto, lista, pc, chave, agora = Date.now() }) {
  const base = { limite_min: limiteTipo, motivo: null };
  if (!LIMITE_REAL.ligado || tipo === 'manutencao' || !limiteTipo) return base;
  const teto = Math.min(LIMITE_MAX_MIN, LIMITE_REAL.TETO_MIN);
  if (limiteTipo >= teto) return base;
  let hist = 0, med = null;
  if (chave) {
    const seg = amostrasReal(lista, pc, chave, agora);   // 32AY: vídeo de qualquer cliente
    if (seg.length >= LIMITE_REAL.MIN_AMOSTRAS) { hist = Math.ceil(p75(seg) / 60 * LIMITE_REAL.FATOR); med = costumaReal({ lista, pc, chave, agora }); }
  }
  const n = minutosDoPedido(texto);
  const ped = n ? Math.ceil(n * LIMITE_REAL.FATOR) : 0;
  const alvo = Math.min(teto, Math.max(hist, ped));
  if (alvo <= limiteTipo) return base;
  const motivo = ped >= hist ? 'pelo pedido (~' + n + ' min)' : 'pelo histórico (costuma levar ≈ ' + med + ' min)';
  return { limite_min: alvo, motivo: motivo + (alvo === teto && Math.max(hist, ped) > teto ? ', no teto de ' + teto + ' min' : '') };
}

// Linha do resumo das 22 h: só itens com 3 ou mais, no máximo 2. '' = nada a dizer.
// 18/12 (27X, saúde dos logins; irritação 2 da pesquisa Q: Shopee/TikTok/Meta sem login, ~15 vezes).
// Tarefa de tela que termina dizendo que o site pediu login fica anotada por PC + lugar (a mesma chave das receitas:
// "meta:herbomel", "google-ads", "site:loja.com.br"); feita sem esse sinal marca "ok". A próxima tarefa para o mesmo
// PC + lugar NÃO é barrada: só leva um aviso (na resposta e no pedido). Só a chave do lugar e o nome da ficha.
// Desligar: LOGINS = false.
export const LOGINS = true;
export const LOGINS_DESLOGADO_MS = 24 * 3600e3, LOGINS_OK_OUTRO_MS = 72 * 3600e3, LOGINS_MAX = 200;
const SINAL_DESLOGADO = /\bnao (esta|estava|estou|estavamos|ficou) (mais )?logad|\bdeslogad|\bsem login\b|pediu (o |um |para fazer )?(login|para (entrar|logar))|pedindo (o )?login|tela de (login|entrada|acesso)|pagina de login|sessao (expirou|expirada|encerrada)|(preciso|precisa|precisaria) (entrar|logar|fazer (o )?login|de login)|faca (o )?login|entrar na (sua )?conta|\bsign[ -]?in\b|\blog[ -]?in required|\bnot (signed|logged) in\b|\blogin necessario/;
// A resposta mostra que o site não estava logado? (a linha "COMO FIZ:" e o que vem depois de "não/nunca" não contam)
// Revisor AC: login que deu certo ("consegui entrar na conta", "loguei", "entrou direto") não conta; e tarefa FEITA só
// conta quando também diz que não conseguiu/parou (senão "conferi a página de login" ou "cliquei em Sign in" viravam
// deslogado e a próxima tarefa recebia "não insista").
const LOGIN_DEU_CERTO = /\b(consegui|conseguimos|conseguiu) (entrar|logar|acessar|fazer (o )?login)|\b(loguei|logou|logamos|entrei na (sua )?conta)\b|\bentrou direto\b|\bja estava logad|\bfiz (o )?login\b|\blogad[oa] com sucesso/;
const FEITA_SEM_LOGIN = /\bnao (consegui|deu|foi possivel|pude)|\bparei\b|\bprecis\w* (do|que o) leonardo/;
export function pareceDeslogado(resposta, estado) {
  const r = semAcento(String(resposta || '').replace(/^[\s>*_#-]*COMO FIZ\s*:.*$/gim, ' '));
  if (LOGIN_DEU_CERTO.test(semNegacoes(r))) return false;
  if (estado === 'feita' && !FEITA_SEM_LOGIN.test(r)) return false;
  if (/\bnao (esta|estava|estou|ficou) (mais )?logad|\bnao (consegui|deu para|da para) (logar|entrar na (sua )?conta|fazer (o )?login)/.test(r)) return true;
  return SINAL_DESLOGADO.test(semNegacoes(r));
}
// 23/12 (noite): o pedido falava do Drive (de onde vinha a foto) e quem estava sem login era a Loja Integrada: o Google
// Drive ficou marcado "deslogado" e a próxima tarefa dele recebia "não insista". Agora vale o lugar que a PRÓPRIA frase
// do login diz. Devolve a chave certa: a mesma (frase não diz lugar, ou diz o do pedido), a do outro lugar (só um), ou
// null (diz mais de um outro lugar: não marca nada). Desligar: LOGIN_LUGAR.ligado = false.
export const LOGIN_LUGAR = { ligado: true };
export function chaveDoDeslogado(resposta, chave, cliente) {
  if (!LOGIN_LUGAR.ligado || !chave) return chave;
  const base = String(chave).split(':')[0], host = base === 'site' ? String(chave).split(':')[1] || '' : '';
  const frases = String(resposta || '').replace(/^[\s>*_#-]*COMO FIZ\s*:.*$/gim, ' ').split(/\n+|(?<=[.!?;])\s+/);
  const outros = new Set();
  for (const f of frases) {
    if (!pareceDeslogado(f, 'erro')) continue;
    const t = semAcento(f);
    if (host && t.includes(host)) return chave;
    const l = LUGARES.filter(([, se]) => se(t)).map(([n]) => n);
    if (l.includes(base)) return chave;
    l.forEach(n => outros.add(n));
  }
  if (!outros.size) return chave;
  if (outros.size > 1) return null;
  const c = semAcento(cliente).replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');
  return [...outros][0] + (c ? ':' + c : '');
}
// Nome curto do lugar para as mensagens: "meta:herbomel" + ficha "Herbomel" → "Meta da Herbomel".
export function nomeLogin(chave, cliente) {
  const p = String(chave || '').split(':');
  const base = p[0] === 'site' ? 'site ' + (p[1] || '') : (NOMES_LUGAR[p[0]] || p[0]);
  return base + (cliente ? ' da ' + cliente : '');
}
export function horaMin(ms) { return new Date(ms - 3 * 3600e3).toISOString().slice(11, 16); }
export function dataHora(ms) { const d = new Date(ms - 3 * 3600e3).toISOString(); return d.slice(8, 10) + '/' + d.slice(5, 7) + ' ' + d.slice(11, 16); }
export const LINHA_DESLOGADO = '\n\nDa última vez este site estava deslogado: se pedir login, não insista; termine dizendo que precisa do Leonardo para entrar.';

export function linhaMelhorar(itens) {
  const fortes = (itens || []).filter(x => x.vezes >= 3).slice(0, 2);
  return fortes.length ? 'Para melhorar: ' + fortes.map(x => x.texto).join('; ') + '.' : '';
}

export const VIGIA = { TRAVOU_MS: 12 * 60e3, TRAVOU_TELA_MS: 8 * 60e3, TRAVOU_VIDEO_MS: 25 * 60e3, PERGUNTA_1_MS: 15 * 60e3, PERGUNTA_2_MS: 2 * 3600e3, DINHEIRO_MS: 30 * 60e3, DINHEIRO_MAX: 8, ENCERRAR_MS: 24 * 3600e3, OFFLINE_MS: 150e3, GASTO_X: 1.5, GASTO_MIN_USD: 5, RESUMO_HORA: 22,
  // 18/12 (conserto 4): pausa sozinha a tarefa que gira em falso: 40 passos seguidos repetidos (linha genérica do
  // navegador, só "Usando ferramenta", conta meio passo, porque o agente não diz qual clique foi).
  SEM_PASSO_NOVO: 40,
  // 18/12 (reclamação "não pode ficar parado esperando"): a tarefa que termina "aguardando" algo de fora é
  // conferida de novo sozinha, na mesma sessão. Uma volta por número da lista (minutos depois da entrega).
  VOLTAR_MIN: [10, 20, 30],
  // 18/12 (vez justa): tarefa comum que segura a tela do PC há mais de 25 min, com outra de tela esperando há mais de
  // 5 min, dá a vez UMA vez (mesmo caminho do urgente) e continua sozinha depois. VEZ_JUSTA_MS = 0 desliga tudo;
  // sem_ceder = true na tarefa desliga só para ela. Editor/vídeo, manutenção, urgente e revisão nunca cedem.
  VEZ_JUSTA_MS: 25 * 60e3, VEZ_ESPERA_MS: 5 * 60e3,
  // 18/12 (empurrão): antes do aviso de "sem passo novo", o servidor pede UMA vez à própria tarefa (mesma sessão) que
  // pare e mude de caminho. Só avisa o Leonardo se, depois de mais metade do limite, ainda não houver passo novo.
  // Sem sessão, editor e vídeo: só o aviso, como antes. Desligar: EMPURRAO = false (ou sem_empurrao = true na tarefa).
  EMPURRAO: true,
  // 18/12 (revisor R7, pergunta dormindo): lembrete de pergunta só com ele acordado (PERG_MANHA às PERG_NOITE, Brasília).
  // O que cairia de noite fica para as 7 h, num aviso único com todas as perguntas abertas (sem seq). Acordado: 15 min,
  // depois a cada PERG_CADA_MS, no máximo PERG_MAX por pergunta (fora o da manhã). Encerrar (24 h) só acordado e 1 h
  // depois do "último aviso". Pergunta com dinheiro segue os 30 min. PERG_ACORDADO = false volta ao de antes (15 min,
  // 2 h, encerra com 24 h a qualquer hora).
  PERG_ACORDADO: true, PERG_MANHA: 7, PERG_NOITE: 23, PERG_CADA_MS: 3 * 3600e3, PERG_MAX: 4, PERG_ULTIMO_MS: 3600e3,
  // 25T (fila sem vaga invisível): PC sem vaga (o agente diz livres = 0) com tarefa entregue esperando vaga há mais de
  // 15 min → UM aviso por PC (no máximo 1 a cada 60 min), as que ocupam vaga sem passo novo são empurradas com metade
  // do limite, e na entrega as continuações e urgentes vão na frente. Nunca muda tarefa de PC. Desligar: PC_CHEIO = false.
  PC_CHEIO: true, PC_CHEIO_MS: 15 * 60e3, PC_CHEIO_REPETE_MS: 60 * 60e3,
  // Revisor V (V3): de madrugada (fora de PERG_MANHA às PERG_NOITE) "PC voltou" e "Vez na tela" não saem (de manhã
  // perdem valor) e "Gasto dos PCs alto" fica guardado e sai às 7 h. Parou de responder, terminou, erro e travou saem
  // a qualquer hora. MADRUGADA_QUIETA = false volta ao de antes.
  MADRUGADA_QUIETA: true,
  // 32AY (pergunta de 25 h ainda aberta; outra de campanha que pode estar gastando): (1) pergunta com dinheiro, gasto,
  // campanha/anúncio ou publicação NUNCA encerra sozinha: depois das 24 h lembra no máximo 1 vez por dia, acordado
  // (o aviso das 7 h já conta). GUARDA = false volta ao de antes. (2) Pergunta que veio do regime antigo (ganhou o
  // lembrete das 2 h e nunca o "último aviso") e passou das 24 h encerra já, mesmo de madrugada (o aviso de encerrada
  // sai na primeira volta acordado). ENCERRA_ANTIGA = false volta ao de antes (esperava as 7 h e mais 1 h).
  GUARDA: true, GUARDA_DIA_MS: 24 * 3600e3, ENCERRA_ANTIGA: true, GUARDA_SO_PERGUNTA: true, SO_LEITURA_PERGUNTA: true,
  // 33BQ: pergunta que fala de anúncio (orçamento, verba, lance, público, conjunto, criativo, Meta/Google Ads, pixel,
  // catálogo...) junto de um verbo de mudança (subir, trocar, duplicar, ligar, publicar...) nunca encerra sozinha.
  // GUARDA_ANUNCIO = false volta ao de antes.
  GUARDA_ANUNCIO: true,
  // 23/12: pedido "só leitura" cuja pergunta é só "não consegui abrir/ler/achar" não segura dinheiro nem campanha (nada
  // foi nem seria mudado): pode encerrar nas 24 h, com o "último aviso" antes. Medido: "saldo", "campanha" e "ligar a
  // extensão" + "Business" prendiam essas perguntas para sempre (3 e 4 dias). Só vale para pergunta nova (LEITURA_DESDE).
  // LEITURA_FECHA = false volta ao de antes.
  LEITURA_FECHA: true, LEITURA_DESDE: Date.UTC(2026, 11, 23, 5, 0) };
// 32AY: pergunta que só ele fecha (ver VIGIA.GUARDA): dinheiro (temDinheiro) ou campanha/anúncio/publicação.
const SO_ELE_FECHA = /\bpublic|\bcampanha|\banunci|impulsion/;
// Rodada 13 (visto ao vivo: pergunta de 26 h sem dinheiro não fechava): no pedido, ignora o que vem depois de "não"
// até o fim da frase (lista de proibições: "não mudar, enviar, publicar"); "gastar crédito" (do Claude) não é
// dinheiro do cliente. GUARDA_SO_PERGUNTA = false volta a olhar pedido + pergunta.
const CREDITO = /\bgast\w*\s+(\w+\s+){0,2}(credito|token)/g;
// 33BQ: "Duplico o conjunto?", "Ligo o lance automático?", "Troco o criativo?" (mexe em gasto de cliente).
const ANUNCIO_TERMO = /\b(orcament|verba|lances?\b|publico|conjunto|ad ?sets?\b|criativ|meta ads|gerenciador|business|google ads|campanha|anunci|impulsion|boost|pixel|catalogo)/;
const MUDA_VERBO = /\b(sub(o|a|e|ir|imos)\b|aument|baix|diminu|reduz|troc|mud|alter|public|duplic|deslig|lig|paus|par(o|ar|e)\b|desativ|reativ|ativ|cri(o|a|e|ar|amos)\b|exclu|apag|remov|edit|ajust|coloc)/;
const anuncioMuda = q => VIGIA.GUARDA_ANUNCIO !== false && ANUNCIO_TERMO.test(q) && MUDA_VERBO.test(q);
// Começa dizendo que não conseguiu ver/abrir/achar e não oferece mexer em nada de anúncio, verba ou publicação.
const NAO_LEU = /^\W*(pergunta:\s*)?(eu |ainda )?nao (consegui|deu para|pude|achei|encontrei)( \w+){0,2}?\b/;
const OFERECE_MUDAR = /\b(posso|quer que eu|devo|autoriza\w*|libera\w*)\b[^.?!\n]{0,80}\b(public|posta|pag|gast|troc|mud|alter|paus|ativ|deslig|cri[ae]|sub[aei]|aument|baix|duplic|remov|apag|exclu)/;
const COMANDO_MUDAR = /\b(duplico|ligo|desligo|pauso|ativo|desativo|reativo|troco|mudo|altero|subo|aumento|baixo|publico (agora|ja|o|a|os|as)|crio|apago|removo|excluo|pago)\b/;
export function soNaoLeu(q) { return NAO_LEU.test(q) && !OFERECE_MUDAR.test(q) && !COMANDO_MUDAR.test(q); }
export function naoEncerra(t) {
  if (VIGIA.GUARDA === false || !t) return false;
  if (VIGIA.GUARDA_SO_PERGUNTA === false) {
    const x = (t.texto || '') + '\n' + (t.resposta || '');
    return temDinheiro(x) || SO_ELE_FECHA.test(semAcento(x));
  }
  const bruto = semAcento(t.texto || '').replace(CREDITO, ' ');
  // Rodada 14 (visto ao vivo): pedido "SÓ LEITURA" (relatório com colunas "total gasto", "R$") não mexe em dinheiro:
  // só a pergunta decide. SO_LEITURA_PERGUNTA = false volta ao de antes.
  if (VIGIA.SO_LEITURA_PERGUNTA !== false && /\b(so|somente|apenas)\s+(de\s+)?(leitura|ler)\b/.test(bruto)) {
    const q = semAcento(t.resposta || '').replace(CREDITO, ' ');
    if (VIGIA.LEITURA_FECHA !== false && (t.atualizado || t.criado || 0) >= VIGIA.LEITURA_DESDE && soNaoLeu(q)) return false;
    // Revisor BL: "Desativo o conjunto 2?", "Vi o boost ligado. Desligo?" (pausar/ativar/desligar algo de anúncio) segue guardada.
    return temDinheiro(q) || SO_ELE_FECHA.test(q) || anuncioMuda(q) || (/\b(paus|ativ|desativ|reativ|deslig|lig)\w*/.test(q) && /\b(conjunto|ad ?sets?|boost|impulsion|anunci|campanha)/.test(q));
  }
  // Revisor BH: R$ ou campanha/anúncio com ativ/gast em QUALQUER lugar do pedido (mesmo depois de "não") segue guardada.
  if (/r\$/.test(bruto) || (/\bcampanha|\banunci/.test(bruto) && /\bativ|\bgast/.test(bruto))) return true;
  const pedido = bruto.replace(/\bnao\b[^.\n]*/g, ' ');
  const q = semAcento(t.resposta || '').replace(CREDITO, ' ');
  const p = pedido + '\n' + q;
  return temDinheiro(p) || SO_ELE_FECHA.test(p) || anuncioMuda(q);
}

// 28Y (reclamação: tarefa 30-40 min na fila de um PC, ou o PC caiu, com o outro PC livre): o vigia oferece UM botão
// "Mandar p/ outro PC" no aviso do celular quando (a) o PC da tarefa está fora do ar há FORA_MS com ela na fila, ou
// (b) ela espera a vez na tela (ou vaga no PC cheio) há ESPERA_MS, e o outro PC está ligado e livre e o mapa de logins,
// a saúde dos logins e a ficha do cliente não prendem a tarefa ao PC atual. Só de 7 h às 23 h. Só o toque dele muda o
// PC (mesmo caminho de pc_confirmado); tarefa já começada e editor nunca. Desligar: OUTRO_PC.ligado = false.
// 29AE (reclamação "como está a execução das tarefas?" e muita notificação às 7 h): UM aviso "Bom dia: o que rolou
// de noite" na primeira volta das 7 h (7:00 a 7:59, uma vez por dia), com as tarefas prontas e com erro desde as 23 h
// por PC, o gasto alto guardado da madrugada e as perguntas esperando (P1, P2...). Junta nele o aviso das perguntas da
// manhã e o gasto guardado (não saem mais à parte). Noite vazia e sem pergunta: nada sai. Prioridade normal (3), sem
// botões (os botões seguem nos lembretes normais). Desligar: BOM_DIA.ligado = false (volta ao de antes).
export const BOM_DIA = { ligado: true, DESDE_HORA: 23, LINHAS: 5, ERROS: 3, PRIORIDADE: 3, TITULO: 'Bom dia: o que rolou de noite', MADRUGADA: true, MAX_LINHA: 160, PAINEL_ATE: 12, JUNTA_ENC: true };
// 33BM (o que o servidor fez sozinho de madrugada, sem ele perguntar e sem aviso novo): contadores simples por noite em
// pcMadrugada ({ noite, cont, enc, volta, calado }), somados das 23 h às 7 h onde a coisa já acontece (continuação sozinha
// pelo limite, pergunta velha encerrada, volta perdida fechada com a entrega de antes, aviso calado). O disco vem do
// pcDisco (visto baixo desde as 23 h, PC dele). O bom dia que já ia sair ganha UMA linha ("Sozinho de madrugada: ...",
// até MAX_LINHA caracteres, sem cliente nem texto de tarefa); o painel mostra a mesma linha ("Madrugada: ...") até o
// meio-dia. Os contadores zeram quando o bom dia roda. Desligar: BOM_DIA.MADRUGADA = false (nem conta).
const MADRUGADA_CHAVE = 'pcMadrugada';
export function noiteDe(ms = Date.now()) { return diaBR(ms + (24 - BOM_DIA.DESDE_HORA) * 3600e3); }
export async function contarMadrugada(s, tipo, n = 1, agora = Date.now()) {
  if (BOM_DIA.MADRUGADA === false || BOM_DIA.ligado === false || !s || !n) return false;
  const h = horaBRnum(agora);
  if (!(h >= BOM_DIA.DESDE_HORA || h <= VIGIA.PERG_MANHA)) return false;   // de dia não conta (nem grava)
  try {
    const noite = noiteDe(agora);
    let m = (await s.get(MADRUGADA_CHAVE)) || {};
    if (m.noite !== noite) m = { noite };
    m[tipo] = (m[tipo] || 0) + n;
    await s.put(MADRUGADA_CHAVE, m);
    return true;
  } catch (e) { return false; }
}
export function linhaMadrugada(m, discos = []) {
  const pl = (n, um, varios) => n + ' ' + (n === 1 ? um : varios);
  const partes = [];
  if (m && m.cont) partes.push(m.cont + ' continuei sem perguntar');
  if (m && m.enc) partes.push(pl(m.enc, 'pergunta velha encerrada', 'perguntas velhas encerradas'));
  if (m && m.volta) partes.push(pl(m.volta, 'volta perdida (mantive a entrega)', 'voltas perdidas (mantive as entregas)'));
  for (const d of discos) partes.push('disco quase cheio no ' + d.nome + ' (' + gbTexto(d.gb) + ' GB)');
  if (m && m.calado) partes.push(pl(m.calado, 'aviso calado', 'avisos calados'));
  let linha = '';
  for (const p of partes) {
    const t = (linha ? linha.slice(0, -1) + ', ' : 'Sozinho de madrugada: ') + p + '.';
    if (t.length <= (BOM_DIA.MAX_LINHA || 160)) linha = t;
  }
  return linha;
}
// 32AZ (18/12): madrugada em silêncio. Das SILENCIO.de às SILENCIO.ate (Brasília) o aviso comum (pronta, erro comum,
// pergunta sem dinheiro, sem passo novo, PC caiu) sai com prioridade 2 do ntfy: fica na lista do celular, não toca, e o
// bom dia das 7 h junta tudo. Tocam normal: pergunta ou erro com dinheiro, tarefa urgente (pausar/desligar campanha ou
// urgente = true), aviso com { urgente: true } e tarefa criada há menos de RECENTE_MIN (ele mandou e está esperando).
// Desligar: SILENCIO.ligado = false (volta ao de antes).
// Revisor BC: "criada há pouco" só conta se a tarefa parece vir dele (sem origem, ou origem celular/chat/voz/carro);
// origem de sessão automática (rotina, canal, Duet, gatilho, melhoria...) ou de outro PC não conta. RECENTE_SO_DELE = false
// volta ao de antes (qualquer origem).
export const SILENCIO = { ligado: true, de: 23, ate: 7, PRIORIDADE: 2, RECENTE_MIN: 30, RECENTE_SO_DELE: true };
const ORIGEM_AUTO = /rotina|autom|agend|gatilho|trigger|cron|vigia|melhoria|\bcanal|thread|duet|sessao/;
const ORIGEM_DELE = /celular|\bchat\b|conversa|\bvoz\b|carro|central|whats|leonardo/;
export function origemDele(t) {
  if (SILENCIO.RECENTE_SO_DELE === false) return true;
  const o = semAcento(t && t.origem);
  return !o || (!ORIGEM_AUTO.test(o) && ORIGEM_DELE.test(o));
}
export function deMadrugada(ms = Date.now()) {
  const h = horaBRnum(ms);
  return SILENCIO.de > SILENCIO.ate ? h >= SILENCIO.de || h < SILENCIO.ate : h >= SILENCIO.de && h < SILENCIO.ate;
}
// O aviso desta tarefa toca de madrugada? (urgente, criada há pouco, ou pergunta/erro com dinheiro)
export function tocaDeNoite(t, agora = Date.now()) {
  if (!t) return false;
  if (t.urgente === true || ehUrgente(t, t.texto || '')) return true;
  if (agora - (t.criado || 0) < SILENCIO.RECENTE_MIN * 60e3 && origemDele(t)) return true;
  return ['pergunta', 'erro'].includes(t.estado) && temDinheiro((t.texto || '') + '\n' + (t.resposta || ''));
}

// 32AU (teste de barulho de um dia real): 7 tarefas num PC com 2 vagas soltavam 5 avisos com botão no mesmo minuto.
// Agora no máximo MAX_POR_PC avisos com botão por PC de origem a cada JANELA_MS; as outras que esperam entram no aviso
// de "PC cheio" (que diz quantas esperam e sai quando nem todas têm botão). MAX_POR_PC = 0 volta ao de antes.
export const OUTRO_PC = { ligado: true, FORA_MS: 5 * 60e3, ESPERA_MS: 15 * 60e3, ROTULO: 'Mandar p/ outro PC', MAX_POR_PC: 2, JANELA_MS: 60 * 60e3 };

// 33BI (18/12, "PC do Marco" fora do ar desde ontem no painel): PC de outra pessoa ligado ao mesmo conector. Contam
// como dele o principal, o PC sem apelido e os de apelido em DELE; o campo dele (ajustar_pc) manda quando existe. PC que
// não é dele nunca toca o celular do Leonardo por cair, voltar, ficar cheio ou travar fora do ar, nunca entra no botão
// "Mandar p/ outro PC" (nem como origem), não aparece nas vagas do aviso de PC cheio; no painel, fora do ar há mais de
// FORA_LONGO_MS, vira uma linha só (sem cartão), e os problemas dele saem do "o que melhorar".
// Desligar: PC_DONO.ligado = false (todo PC conta como dele, como antes).
export const PC_DONO = { ligado: true, DELE: ['pc do leonardo', 'pc gabriela'], FORA_LONGO_MS: 6 * 3600e3 };
export function pcDele(pc) {
  if (PC_DONO.ligado === false || !pc) return true;
  if (typeof pc.dele === 'boolean') return pc.dele;
  return !!pc.principal || !String(pc.apelido || '').trim() || PC_DONO.DELE.includes(semAcento(pc.apelido).trim());
}

// 25T: entregue ao PC e ainda não começou (esperando vaga no agente). Fila da tela (aguardando) não entra.
export function esperandoVaga(t) { return t.estado === 'fila' && !!t.entregue && !t.comecou && !t.aguardando; }
// As que esperam vaga num PC, da mais velha para a mais nova.
export function filaVaga(lista, pcId) {
  return lista.filter(t => (t.pc || 'pc1') === pcId && esperandoVaga(t)).sort((a, b) => (a.criado || 0) - (b.criado || 0));
}
// O agente disse há pouco que não tem vaga (agente antigo, sem o campo livres: nunca).
export function pcCheio(info, agora = Date.now()) {
  return VIGIA.PC_CHEIO !== false && !!info && typeof info.livres === 'number' && info.livres <= 0 &&
    agora - (info.recebido || 0) < VIGIA.OFFLINE_MS;
}

export function textoEmpurrao(min) {
  return 'Você ficou ' + min + ' min sem passo novo. Pare o que está tentando, mude de caminho (outro botão, outra página, outro jeito) e siga. ' +
    'Se esperava algo carregar, faça outra parte da tarefa enquanto isso.';
}
// Empurrada e ainda sem passo novo desde o empurrão (rodando com o "pare" pendente, ou na fila com a continuação entregue).
// 29AH (17/12: parou pelo limite, continuou sozinha uma vez e o agente não pegou a continuação; ficou parada até
// alguém cobrar). Continuação entregue ao PC e que nunca começou (nenhum andamento): o agente pode seguir dizendo nos
// ids que "tem" a tarefa (a rodada velha) e aí o servidor não manda de novo. Conta como "sem passo novo" desde a
// entrega (o tempo esperando a vez na tela não conta) → aviso na hora + lista "esperando você". E o mesmo resultado
// que chega 2 vezes (com o mesmo gasto: é o mesmo envio repetido) é ignorado, em vez de matar a continuação.
// Para desligar: CONTINUACAO.ligado = false (objeto para os testes poderem trocar).
export const CONTINUACAO = { ligado: true };
export function continuacaoParada(t) {
  return CONTINUACAO.ligado !== false && t.estado === 'fila' && !!t.entregue && !!t.item && t.item.tipo === 'continuar' &&
    !t.aguardando && !semPassoDesdeEmpurrao(t);
}
// Desde quando a continuação está parada (a entrega, ou o último sinal da tarefa se for depois).
export function continuacaoDesde(t) { return Math.max(t.entregue || 0, t.atualizado || 0); }
export function semPassoDesdeEmpurrao(t) {
  return !!t.empurrouEm && (t.atualizado || 0) <= t.empurrouEm && ['rodando', 'fila'].includes(t.estado);
}

// 18/12: a resposta diz que ficou esperando algo de fora (análise, upload, processamento, render, código por e-mail)?
// "aguardando sua resposta" é pergunta ao Leonardo (estado pergunta), não espera de fora: sai antes de conferir.
// O que vem depois de "não/nunca" também sai ("não está mais em análise").
const ESPERA_FORA = /\b(aguardando|em analise|processando|renderizando|ainda (esta )?(carregando|enviando|subindo|em processamento)|carregando ainda|upload em andamento|volto a conferir|esperando (o |a |um |uma )?(codigo|e-?mail|analise|aprovacao|upload|processamento|render|envio))/;
// 22/12 (visto ao vivo às 23h34): "Pedido A, aguardando envio" é a situação do pedido do cliente, não o Claude esperando;
// a tarefa pronta ficava marcada para conferir de novo em 10 min, até 3 vezes. Volta: CONSERTOS.FALSA = false.
const SITUACAO = /\b(aguardando|em processamento|processando)( o| a)? (envio|pagamentos?|retirada|coleta|postagem|entrega|despacho|separacao|nota fiscal|faturamento|estoque|reposicao|clientes?)\b|\|\s*(aguardando|processando)\s*(?=\|)|\b(status|situacao|coluna|pedidos?)\b[^.;\n]{0,20}["'“*]+(aguardando|processando)\b/g;
function semEsperaDeVoce(t) {
  if (CONSERTOS.FALSA) t = t.replace(SITUACAO, ' ');
  return t.replace(/\b(aguardando|esperando) (a |o )?(sua|seu|voce|leonardo|resposta|confirmacao|decisao|ok\b|autorizacao)[^.\n]*/g, ' ');
}
const lerEspera = x => semEsperaDeVoce(semNegacoes(semAcento(x)));
// 22/12 (conserto 3): "O trabalho ainda estava rodando em segundo plano depois de 3 retomadas. Continuo esperando?" com o
// último texto dizendo que nada roda e que a tarefa acabou → devolve o texto da entrega. Na dúvida, null (segue pergunta).
export function perguntaFalsa(resposta) {
  const m = String(resposta || '').match(/^\s*O trabalho ainda estava rodando em segundo plano depois de \d+ retomadas\.[\s\S]*?ltimo texto:\s*([\s\S]+)$/);
  if (!m) return null;
  const t = semAcento(m[1]);
  const acabou = /\b(tarefa|trabalho|leitura|entrega|comandos?)\b[^.;!?\n]{0,30}\b(terminou|terminaram|terminada|concluid\w+|pront\w+|acabou|acabaram)\b/;
  const nada = /\b(nao|nada|nenhum\w*)\b[^.;!?\n]{0,60}\b(rodando|em segundo plano|para esperar)\b/;
  const segue = /\b(ainda (esta|estao) (rodando|carregando|enviando|processando|subindo)|continua rodando|vou (esperar|aguardar)|(quando|assim que) (\w+ ){0,4}(terminar|acabar)|nao (terminou|acabou|esta (pronta|concluida))|falta (terminar|fazer|subir|publicar))\b/;
  return (nada.test(t) || acabou.test(t)) && !segue.test(t) ? m[1].trim() : null;
}
// 24/12 ("larguei tem 30 minutos"): "aguardando o Leonardo largar o mouse" e "Parei: alguém está usando o PC. Falta..." saíam
// como tarefa pronta e nada mais voltava nelas. O conector novo continua sozinho em segundos; isto é a rede para o PC com
// conector antigo: conta como espera de fora (volta de 10 min). Pergunta para ele nunca entra. Desligar: ESPERA_USO.VOLTA = false.
const ELE_LARGAR = /\b(aguardando|esperando|aguardo|espero|vou (esperar|aguardar))\b[^.;!?\n]{0,40}\b(largar|soltar|parar de (mexer|usar)|sair do (pc|mouse|computador))\b/;
const USANDO_PC = /\b(alguem|ele|o leonardo|voce) (esta|estava|ainda esta) (usando|mexendo)( n?o| em)? (o )?(pc|mouse|teclado|computador)\b/;
const INACABADA = /\b(parei|parado|falta|faltam|faltou|pendente|nao (consegui|deu|pude|terminei|cliquei|fiz))\b/;
export function parouPeloMouse(texto) {
  if (ESPERA_USO.VOLTA === false) return false;
  const t = semAcento(texto).trim();
  if (/^\W*pergunta:/m.test(t)) return false;
  const fim = t.slice(-600).replace(/\b(nao|sem)\b (\w+ ){0,3}(esperando|aguardando|usando|mexendo)\b/g, ' ');
  if (/\?/.test(fim) || /^\W*pergunta\b/m.test(t) || temDinheiro(fim) || /\b(senha|codigo|login|captcha|ok dele|aprov\w*|autoriz\w*|confirm\w*|public\w*)\b/.test(fim)) return false;
  const f2 = fim.replace(/\bnao (falta|faltam|faltou)\b[^.;\n]*|\bnada pendente\b|\b(nenhuma?|sem) (coisa )?pendente\w*|\bnao (deu|fiz) (nenhum\w*|erro|problema|mudanca)\b[^.;\n]*/g, ' ');
  return (ELE_LARGAR.test(f2) && /\b(mouse|teclado|pc|computador|tela)\b/.test(f2)) || (USANDO_PC.test(f2) && INACABADA.test(f2));
}
export function pareceEsperando(texto) { texto = semAntes(texto); return ESPERA_FORA.test(lerEspera(texto)) || parouPeloMouse(texto); }
// A frase da resposta que diz o que estava esperando (vai na continuação: "confira se isto terminou").
export function oqueEsperava(texto) {
  const partes = semAntes(texto).split(/(?<=[.!?\n])\s+/);
  const achou = partes.find(x => ESPERA_FORA.test(lerEspera(x))) || (parouPeloMouse(texto) ? partes.slice(-2).join(' ') : null);
  return achou ? curto(achou, 200) : 'o que você estava esperando';
}
export function textoVoltar(oque) {
  return 'Você terminou esperando algo de fora. Confira agora se isto terminou: "' + oque + '". ' +
    'Se terminou, faça o que faltava e entregue. Se ainda não, termine de novo com "aguardando" e o que falta. Seja direto.';
}

// Roda a cada 1 min (15/12: antes 10 min; PC caído avisa em ~3 min). P = ParteDoPC. Devolve o que fez (para os testes e o registro).
// Quanto tempo sem passo novo conta como "travada" (vídeo, editor e manutenção rodam comandos longos calados).
// 18/12 (reclamações 7 e 9, "tá parado tem minutos"): tarefa de tela, leitura ou arquivo avisa em 8 min;
// manutenção (comandos longos calados) segue em 12; vídeo e editor em 25.
// Revisor V (V2): render de vídeo feito fora do editor (texto fala de vídeo/render/ffmpeg/mp4, ou limite de vídeo)
// também conta como vídeo: limite de 25 min e nunca é empurrado (o empurrão cortava o render no meio).
const VIDEO_TEXTO = /\bvideos?\b|\brender|\bffmpeg\b|\bexport\w* (o |os |um |uns )?videos?\b|\.?\bmp4\b/;
export function ehVideo(t) {
  return t.pasta === 'editor' || t.tipo === 'video' || (t.limiteTipo || t.limite_min || 0) >= LIMITES_MIN.video || VIDEO_TEXTO.test(semAcento(t.texto));   // 31AO: o do tipo (o limite real não vira "vídeo")
}
export function limiteTravou(t) {
  if (ehVideo(t)) return VIGIA.TRAVOU_VIDEO_MS;
  return t.tipo === 'manutencao' ? VIGIA.TRAVOU_MS : VIGIA.TRAVOU_TELA_MS;
}

// 18/12 (estudo 1: pergunta sobre campanha ligada ficou 5 h sem resposta): pergunta com dinheiro em jogo.
export function temDinheiro(texto) {
  const t = semAcento(texto);
  return /r\$|\bgast|orcament|verba|cobranc|pagament|\bativ\w*[^.\n]{0,30}(campanha|anuncio|conjunto)|(campanha|anuncio|conjunto)\w*[^.\n]{0,30}(ativ|ligad|rodando|no ar|gastando)/.test(t);
}

// 33AX (18/12, tarefa do editor com "o Leonardo está dormindo, não pergunte nada" bateu o limite pela 2ª vez, virou
// "Continuo? 1) Sim 2) Não" e ficou parada): pedido que diz para não perguntar (ou sem_perguntar = true na tarefa) →
// parada SÓ pelo limite de tempo cuja pergunta é só "continuo/paro" continua sozinha de novo, dentro do teto AUTO.MAX
// (pc.js). Pergunta com dinheiro, publicar, pagar, apagar, mandar mensagem ou outra escolha continua indo para ele.
// Desligar: SEM_PERGUNTAR.ligado = false (volta a continuar só uma vez).
// 33BA (18/12, tarefas do editor de madrugada SEM a frase ficavam horas em "Continuo?"): tarefa SEM tela (usa_tela false:
// editor, arquivos, manutenção) cuja pergunta é só "Continuo?" depois do limite também continua sozinha, no mesmo teto
// AUTO.MAX, se a última volta teve progresso (andamento novo ou resposta diferente). Tela fica como antes (atrapalha o mouse).
// Desligar: SEM_PERGUNTAR.SEM_TELA = false.
// 33BO (18/12, falso alarme: "o cliente está dormindo, mande amanhã" ligava o sem perguntar): "dormindo/vou dormir/fui
// dormir/estou dormindo/vou deitar" só conta quando o sujeito é ele (eu, vou, estou, tô, fui, o Leonardo, ele, "enquanto
// (eu) durmo"); depois de outra pessoa ou bicho (cliente, bebê, a Daniela...) não conta. "Não vou dormir" não conta.
// Os gatilhos explícitos ("não pergunte", "sem perguntar"...) seguem iguais. Desligar: SEM_PERGUNTAR.SO_DELE_DORMINDO = false.
export const SEM_PERGUNTAR = { ligado: true, SEM_TELA: true, ESPERA_NAO_CONTA: true, SO_DELE_DORMINDO: true };
// Revisor BH: linha que só espera ("Wait for battery", "Keep waiting", "Check progress", "Aguardando o render 45%") não é
// andamento novo no 33BA (números diferentes não são progresso). Desligar: SEM_PERGUNTAR.ESPERA_NAO_CONTA = false.
const SO_ESPERA = /\b(wait\w*|aguard\w*|esper(a|o|e|ar|ando|ei|amos)|watch\w*)\b|keep waiting|check(ing)? (the )?progress/;
export function soEspera(linha) { return SEM_PERGUNTAR.ESPERA_NAO_CONTA !== false && SO_ESPERA.test(semAcento(linha)); }
const NAO_PERGUNTE = /\bnao (me )?pergunte|\bsem (me )?perguntar|\bnao precisa (me )?perguntar/;
const DORMINDO_VELHO = /\besta dormindo\b/;
const DORMINDO_DELE = /(?<!\bnao )\b(?:(?:eu|ja) )?(?:vou|fui|estou|to|tou|estarei) (?:ja )?(?:dormir|dormindo|deitar)\b|\benquanto (?:eu )?(?:durmo|dormir|estou dormindo|to dormindo)\b|(?<!\bnao )\b(?:leonardo|leo|ele)(?: ja)? (?:esta|ta|vai|foi|estara)(?: ja)? (?:dormir|dormindo|deitar)\b/;
export function pedeSemPerguntar(texto) {
  if (SEM_PERGUNTAR.ligado === false) return false;
  const t = semAcento(texto);
  return NAO_PERGUNTE.test(t) || (SEM_PERGUNTAR.SO_DELE_DORMINDO !== false ? DORMINDO_DELE : DORMINDO_VELHO).test(t);
}
// Em qualquer lugar do texto: publicar, pagar/comprar, apagar/excluir, mandar mensagem → nunca pula.
const ACAO_PERGUNTA = /\b(publi[cq]\w*|post(ar|e|ei|agem|ado)\b|pag(ar|ue|uei|o|amento)\b|compr(ar|e|ei|a)\b|apag\w*|exclu\w*|delet\w*|(mand|envi)\w* (a |uma |as |um )?(mensage\w*|msg|e-?mail|whats\w*|zap|para o cliente|ao cliente|pro cliente))/;
// Só nas frases da pergunta e nas opções (no relato "removi o silêncio" é comum na edição).
const ACAO_SO_PERGUNTA = /\b(remov\w*|apag\w*|troc\w*|subst\w*|mud\w*|alter\w*|escolh\w*|qual|quais|onde)/;
const PALAVRAS_CONTINUAR = new Set(('sim nao continue continuar continuo continua continuando sigo siga seguir prossigo prosseguir de onde parei parou ' +
  'parar pare paro para aqui por pode posso encerrar encerro encerre termine terminar termino ate o a fim e ok isso').split(' '));
export function soContinuar(resposta) {
  const bruto = String(resposta || ''), r = semAcento(bruto);
  if (!r.trim() || temDinheiro(r) || ACAO_PERGUNTA.test(r)) return false;
  const { opcoes } = lerPergunta(bruto, 4000);
  const semOpc = semAcento(bruto.split('\n').filter(l => !/^\s*[-*•]?\s*\(?\d{1,2}[).]\s+\S/.test(l)).join('\n')).replace(/(?:^|\s)\d{1,2}\)\s+[^?\n]*$/, '');
  const frases = semOpc.match(/[^.?!\n]*\?/g) || [];
  if (!frases.length || !frases.every(f => /continu|\bsigo\b|seguir|prossig/.test(f) && !ACAO_SO_PERGUNTA.test(f.replace(/\bde onde (parei|parou)\b/g, ' ')))) return false;
  return opcoes.every(o => semAcento(o).replace(/^\d+\)\s*/, '').split(/[^a-z]+/).filter(Boolean).every(w => PALAVRAS_CONTINUAR.has(w)));
}

// 18/12 (reclamação "?" no celular): o aviso traz a PRÓPRIA pergunta, limpa (sem markdown), e as opções à parte.
// Opções em linhas ("1) ...", "1. ...") ou na mesma linha ("... 1) Sim 2) Não"); só vale sequência 1, 2, 3…
export function lerPergunta(texto, n = 200) {
  const limpo = x => String(x || '').replace(/[*_`#>]+/g, '').replace(/\s+/g, ' ').trim();
  const bruto = String(texto || '');
  const seq = l => l.length >= 2 && l.every((o, i) => o.n === i + 1);
  let opcoes = [], corpo = bruto;
  const linhas = bruto.split('\n');
  const emLinha = [];
  linhas.forEach((l, i) => { const m = l.match(/^\s*[-*•]?\s*\(?(\d{1,2})[).]\s+(\S.*)$/); if (m) emLinha.push({ n: +m[1], txt: m[2], i }); });
  if (seq(emLinha)) {
    opcoes = emLinha;
    corpo = linhas.filter((l, i) => !emLinha.some(o => o.i === i)).join('\n');
  } else {
    const plano = limpo(bruto);
    const achou = [...plano.matchAll(/(?:^|\s)(\d{1,2})\)\s+(.+?)(?=\s\d{1,2}\)\s|$)/g)].map(m => ({ n: +m[1], txt: m[2], at: m.index }));
    const ini = achou.findIndex(o => o.n === 1);
    const lista = ini >= 0 ? achou.slice(ini) : [];
    if (seq(lista)) { opcoes = lista; corpo = plano.slice(0, lista[0].at); }
  }
  return {
    pergunta: curto(limpo(corpo) || limpo(bruto), n),
    opcoes: opcoes.slice(0, 6).map(o => o.n + ') ' + curto(limpo(o.txt), 60))
  };
}

// Encerra a pergunta parada (24 h sem resposta, ou o botão "Deixar pra lá" dele, 31AQ): o que já foi feito fica,
// nada vai ao PC, os lembretes param (a tarefa sai do estado "pergunta").
export function encerrarPergunta(t, agora = Date.now(), porVoce = false) {
  t.estado = 'cancelada';
  t.resposta = (porVoce ? 'Encerrada por você ("Deixar pra lá" no aviso).' : 'Encerrada sozinha: ficou 24 h esperando resposta.') +
    ' O que já tinha sido feito continua feito. Para continuar, mande uma tarefa nova. A pergunta era: ' + String(t.resposta || '').slice(0, 1500);
  salvarNaQueda(t);   // 24/12: a pergunta era da correção: o relatório pronto vai junto
  t.atualizado = agora;
  delete t.aguardando; delete t.continuar; delete t.item;
  if (porVoce) t.deixou = true;
}

export async function vigiar(P, agora = Date.now()) {
  const s = P.s;
  const v = (await s.get('pcVigia')) || { perg: {}, offline: {} };
  v.perg = v.perg || {}; v.offline = v.offline || {};
  const pcs = await P.pcs();
  const nome = id => { const p = pcs.find(x => x.id === id); return p ? (p.apelido || p.nome) : id; };
  // 0) 18/12: tarefa entregue "aguardando" algo de fora → na hora marcada, confere de novo na mesma sessão.
  const lista = [], avisos = [];
  const umaSo = l => l.length === 1 ? { tarefa: l[0].id } : undefined;   // aviso de várias tarefas: sem seq
  const feito = { avisadas: [], encerradas: [], gasto: null, offline: [], resumo: false };
  // S5: cada passo é isolado (ver aviso_certo.js). Passo que quebra: as marcas de "já avisei" dele voltam atrás, os avisos
  // pela metade saem da lista e os passos seguintes rodam. Desligado (AVISO_CERTO.ligado = false): o erro derruba a volta, como antes.
  let foto = {}, nAvisos = 0;
  const abre = () => { foto = structuredClone(v); nAvisos = avisos.length; };
  const caiu = async (passo, e) => {
    if (AVISO_CERTO.ligado === false) throw e;
    for (const k of Object.keys(v)) delete v[k];
    Object.assign(v, foto); avisos.length = nAvisos;
    (feito.falhas = feito.falhas || []).push({ passo, erro: curto((e && e.message) || e, 100) });
    lista.splice(0, lista.length, ...(await P.tarefas()));
  };
  abre();
  try { const conferiu = P.voltarAgora ? await P.voltarAgora(agora) : []; if (conferiu.length) feito.conferiu = conferiu; } catch (e) { await caiu('conferir de novo', e); }
  lista.splice(0, lista.length, ...(await P.tarefas()));
  let mudouLista = false;

  // 1) Perguntas paradas esperando o Leonardo.
  const vivas = new Set();
  const novas15 = [], novas2h = [], dinheiro = [], ultimos = [], manha = [];
  const hAgora = horaBRnum(agora);
  const acordado = hAgora >= VIGIA.PERG_MANHA && hAgora < VIGIA.PERG_NOITE;
  const novo = VIGIA.PERG_ACORDADO !== false;
  const quieto = VIGIA.MADRUGADA_QUIETA !== false && !acordado;   // V3: só o que não é urgente fica quieto
  // Aviso da manhã: uma vez por dia, na primeira volta das 7 h (fora disso não sai, nem no dia em que liga).
  // S5: o relógio ficou parado a hora do bom dia inteira: ele sai na 1ª volta depois (até o meio-dia), só com o que mais ninguém
  // conta (PC sem sinal, prontas e erros da noite); pergunta e gasto guardado já saem sozinhos nessa volta, como antes.
  const hojeCedo = Date.parse(diaBR(agora) + 'T00:00:00Z') + (3 + VIGIA.PERG_MANHA) * 3600e3;
  const tardeManha = (AVISO_CERTO.ligado !== false && hAgora > VIGIA.PERG_MANHA && hAgora < 12 && v.rodou > hojeCedo - 12 * 3600e3 && v.rodou < hojeCedo);
  const fazManha = novo && hAgora === VIGIA.PERG_MANHA && v.manhaDia !== diaBR(agora);
  if (fazManha) v.manhaDia = diaBR(agora);
  // 29AE: bom dia (ver BOM_DIA): na mesma volta das 7 h, uma vez por dia.
  const bomDia = BOM_DIA.ligado !== false && (hAgora === VIGIA.PERG_MANHA || tardeManha) && v.bomDiaDia !== diaBR(agora);
  if (bomDia) v.bomDiaDia = diaBR(agora);
  const encerrar = t => {
    encerrarPergunta(t, agora);
    mudouLista = true;
    feito.encerradas.push(t.id);
    delete v.perg[t.id];
    P.avisarMudanca(t.id, t);
  };
  let linhasManha = '', encNoite = [];
  abre();
  try {   // passo: perguntas
  const logins = (await s.get('pcLogins')) || {};
  for (const t of lista) {
    if (t.estado !== 'pergunta') continue;
    // 23/12: "Continuo esperando?" que já estava parada quando o conserto 3b entrou, e a tarefa já tinha terminado: vira
    // entrega (o texto fica inteiro, nada vai ao PC, sem aviso no celular, com a data de antes).
    const pronta = CONSERTOS.FALSA && CONSERTOS.FALSA_ANTIGA ? perguntaFalsa(t.resposta) : null;
    if (pronta) {
      t.estado = 'feita'; t.resposta = pronta;
      delete t.aguardando; delete t.continuar; delete t.item;
      t.progresso = (t.progresso || []).concat('Era só o "Continuo esperando?" de tarefa que já tinha terminado: ficou como entregue.');
      mudouLista = true; (feito.entregues = feito.entregues || []).push(t.id); P.avisarMudanca(t.id, t);
      continue;
    }
    // 24/12: a causa da pergunta acabou (outra tarefa já leu, login voltou): sai da lista com a prova. Ver perguntas.js.
    let acabou = null;
    try { acabou = motivoAcabou(t, lista, logins, agora); } catch (e) { acabou = null; }
    if (acabou && acabou.fecha) {
      fecharSemMotivo(t, acabou, agora);
      mudouLista = true; (feito.semMotivo = feito.semMotivo || []).push(t.id); delete v.perg[t.id]; P.avisarMudanca(t.id, t);
      continue;
    }
    vivas.add(t.id);
    const desde = t.atualizado || t.criado || agora;
    const x = v.perg[t.id] = v.perg[t.id] || {};
    if (x.desde !== desde) { x.desde = desde; delete x.a1; delete x.a2; delete x.ult; delete x.nd; delete x.n; delete x.u1; }
    const parada = agora - desde;
    const comDinheiro = () => temDinheiro(t.texto + '\n' + (t.resposta || ''));
    const guarda = naoEncerra(t);   // 32AY: só ele fecha
    const diaria = () => { if (acordado && agora - (x.ult || 0) >= VIGIA.GUARDA_DIA_MS) { x.ult = agora; (comDinheiro() ? dinheiro : novas2h).push(t); } };
    if (!novo) {   // como era antes (PERG_ACORDADO = false)
      if (parada >= VIGIA.ENCERRAR_MS && guarda) diaria();
      else if (parada >= VIGIA.ENCERRAR_MS) encerrar(t);
      else if (parada >= VIGIA.PERGUNTA_2_MS && !x.a2) { x.a1 = x.a2 = x.ult = agora; novas2h.push(t); }
      else if (parada >= VIGIA.PERGUNTA_1_MS && !x.a1) { x.a1 = x.ult = agora; novas15.push(t); }
      else if (x.a1 && acordado && agora - (x.ult || x.a1) >= VIGIA.DINHEIRO_MS && (x.nd || 0) < VIGIA.DINHEIRO_MAX && comDinheiro()) {
        x.ult = agora; x.nd = (x.nd || 0) + 1; dinheiro.push(t);
      }
      continue;
    }
    // 32AY: veio do regime antigo (lembrete das 2 h, a2, e nunca o "último aviso") e já passou das 24 h → encerra já.
    if (VIGIA.ENCERRA_ANTIGA !== false && !guarda && x.a2 && !x.u1 && parada >= VIGIA.ENCERRAR_MS) { encerrar(t); continue; }
    if (!acordado) continue;   // dormindo: nada sai; o que cairia agora vai no aviso das 7 h
    const ultimoJa = !guarda && parada >= VIGIA.ENCERRAR_MS - VIGIA.PERG_ULTIMO_MS;
    if (!guarda && parada >= VIGIA.ENCERRAR_MS && x.u1 && agora - x.u1 >= VIGIA.PERG_ULTIMO_MS) { encerrar(t); continue; }
    if (fazManha && parada >= VIGIA.PERGUNTA_1_MS) {
      x.a1 = x.a1 || agora; x.ult = agora; x.n = x.n || 0;
      if (ultimoJa && !x.u1) x.u1 = agora;
      manha.push({ t, ultimo: x.u1 === agora });
      continue;
    }
    if (ultimoJa && !x.u1) { x.u1 = x.ult = agora; ultimos.push(t); continue; }
    if (parada >= VIGIA.PERGUNTA_1_MS && !x.a1) { x.a1 = x.ult = agora; x.n = 1; novas15.push(t); continue; }
    if (guarda && parada >= VIGIA.ENCERRAR_MS) { diaria(); continue; }   // 32AY: nunca encerra; 1 lembrete por dia
    if (!x.a1 || x.u1) continue;
    const desdeUlt = agora - (x.ult || x.a1);
    if (comDinheiro()) {
      if (desdeUlt >= VIGIA.DINHEIRO_MS && (x.nd || 0) < VIGIA.DINHEIRO_MAX) { x.ult = agora; x.nd = (x.nd || 0) + 1; dinheiro.push(t); }   // a cada 30 min, no máximo 8
    } else if (desdeUlt >= VIGIA.PERG_CADA_MS && (x.n || 0) < VIGIA.PERG_MAX) { x.ult = agora; x.n = (x.n || 0) + 1; novas2h.push(t); }
  }
  for (const id of Object.keys(v.perg)) if (!vivas.has(id)) delete v.perg[id];
  if (feito.encerradas.length && !acordado) await contarMadrugada(s, 'enc', feito.encerradas.length, agora);   // 33BM
  // 18/12: o lembrete mostra o número da pergunta (P2), o mesmo do primeiro aviso e do perguntas_pc.
  // Revisor R2: o lembrete troca no celular o aviso da pergunta (mesmo seq), então repete a pergunta e as opções.
  const perguntaDe = (t, n = 160) => {
    const p = lerPergunta(t.resposta, n);
    return (p.pergunta ? '\n  ' + p.pergunta : '') + (p.opcoes.length ? '\n  ' + p.opcoes.join(' · ') : '');
  };
  const linhaPerg = t => '• ' + (t.num ? 'P' + t.num + ' · ' : '') + curto(t.texto) + ' (' + nome(t.pc || 'pc1') + ', ' + idade(agora - (t.atualizado || t.criado)) + ', id ' + t.id + ')' + perguntaDe(t);
  if (novas15.length || novas2h.length) {
    const todas = novas2h.concat(novas15);
    avisos.push({ titulo: todas.length === 1 ? '1 tarefa esperando você' : todas.length + ' tarefas esperando você', opcoes: umaSo(todas), botoes: todas.length === 1,
      texto: todas.map(linhaPerg).join('\n') + '\nResponda pelo Claude (é só dizer o número, ex.: P1).' });
    feito.avisadas = todas.map(t => t.id);
  }
  if (dinheiro.length) {
    avisos.push({ titulo: 'Pergunta com dinheiro em jogo', opcoes: umaSo(dinheiro), botoes: dinheiro.length === 1,
      texto: dinheiro.map(linhaPerg).join('\n') + '\nPode ter campanha gastando enquanto espera. Responda pelo Claude (é só dizer o número, ex.: P1).' });
    feito.dinheiro = dinheiro.map(t => t.id);
  }
  if (ultimos.length) {
    avisos.push({ titulo: ultimos.length === 1 ? 'Último aviso: encerra em 1 h' : 'Último aviso: ' + ultimos.length + ' perguntas encerram em 1 h', opcoes: umaSo(ultimos), botoes: ultimos.length === 1,
      texto: ultimos.map(linhaPerg).join('\n') + '\nSem resposta, encerro em 1 h (o que já foi feito continua feito). Responda pelo Claude (é só dizer o número, ex.: P1).' });
    feito.ultimo = ultimos.map(t => t.id);
  }
  linhasManha = manha.map(({ t, ultimo }) => '• ' + (t.num ? 'P' + t.num + ' · ' : '') + nome(t.pc || 'pc1') + (ultimo ? ' (último aviso: encerra em 1 h)' : '') +
    (perguntaDe(t, 120) || '\n  ' + curto(t.texto))).join('\n');
  if (manha.length) {   // aviso único das 7 h: todas as perguntas abertas de todos os PCs, sem seq de tarefa
    if (!bomDia) avisos.push({ titulo: manha.length === 1 ? 'Bom dia: 1 pergunta aberta' : 'Bom dia: ' + manha.length + ' perguntas abertas',
      texto: linhasManha + '\nResponda pelo Claude (é só dizer o número, ex.: P1).' });   // 29AE: com o bom dia, vai dentro dele
    feito.manha = manha.map(m => m.t.id);
  }
  // 32AY: encerrada de madrugada (regime antigo) não toca o celular: o aviso fica guardado e sai acordado.
  const linhasEnc = lista.filter(t => feito.encerradas.includes(t.id)).map(t => '• ' + curto(t.texto) + ' (' + nome(t.pc || 'pc1') + ')');
  if (feito.encerradas.length && quieto && novo) v.encGuardadas = [].concat(v.encGuardadas || []).concat(linhasEnc).slice(-10);
  // Revisor BS: a que encerra NA volta das 7 h (último aviso às 22 h, encerra só acordado) também vai dentro do bom dia
  // (antes saíam 2 avisos às 7 h). Desligar: BOM_DIA.JUNTA_ENC = false.
  else if (bomDia && ((v.encGuardadas || []).length || (BOM_DIA.JUNTA_ENC !== false && feito.encerradas.length))) { encNoite = [].concat(v.encGuardadas || []).concat(linhasEnc); delete v.encGuardadas; }   // Revisor BC: vai dentro do bom dia
  else if (feito.encerradas.length || (v.encGuardadas && !quieto)) {
    const todas = [].concat(v.encGuardadas || []).concat(linhasEnc);
    avisos.push({ titulo: 'Tarefas encerradas (24 h sem resposta)', opcoes: !(v.encGuardadas || []).length ? umaSo(feito.encerradas.map(id => ({ id }))) : undefined,
      texto: todas.join('\n') + '\nO que já foi feito continua feito.' });
    delete v.encGuardadas;
  }
  if (mudouLista) await P.gravarTarefas(lista);
  } catch (e) { manha.length = 0; linhasManha = ''; encNoite = []; await caiu('perguntas', e); if (fazManha) delete v.manhaDia; }

  // 25T: PCs sem vaga com tarefa esperando vaga (e as vagas dos outros, só para informar).
  const cheios = {}, vagas = {};
  abre();
  if (VIGIA.PC_CHEIO !== false) try {
    for (const pc of pcs) {
      const info = await s.get('pcInfo:' + pc.id);
      if (info && typeof info.livres === 'number' && info.livres > 0 && agora - (info.recebido || 0) < VIGIA.OFFLINE_MS) vagas[pc.id] = info.livres;
      if (!pcCheio(info, agora)) continue;
      const fila = filaVaga(lista, pc.id);
      if (fila.length) cheios[pc.id] = { info, fila };
    }
  } catch (e) { await caiu('vagas', e); }

  // 1b) 18/12: tarefa rodando sem passo novo (travada ou num comando que não acaba) → aviso na hora, uma vez por parada.
  // 18/12 (empurrão): antes do aviso, se dá, pede UMA vez à própria tarefa que mude de caminho (P.empurrar); o aviso
  // só sai se, depois de mais metade do limite, ainda não houver passo novo.
  abre();
  try {   // passo: tarefa sem passo novo
  v.trav = v.trav || {};
  const travadas = [], empurradas = [];
  const rodandoIds = new Set();
  for (const t of lista) {
    const esperaEmp = semPassoDesdeEmpurrao(t);
    // 29AH: continuação entregue que não começou (PC fora do ar ou sem vaga têm aviso próprio).
    let naoComecou = continuacaoParada(t);
    if (naoComecou) {
      const info = await s.get('pcInfo:' + (t.pc || 'pc1'));
      if (agora - ((await s.get('pcVisto:' + (t.pc || 'pc1'))) || 0) >= VIGIA.OFFLINE_MS || pcCheio(info, agora)) naoComecou = false;
    }
    if ((t.estado !== 'rodando' && !esperaEmp && !naoComecou) || t.aguardando) continue;
    if (t.interna) continue;   // 22/12: tarefa interna do servidor nunca avisa
    if (!pcDele(pcs.find(p => p.id === (t.pc || 'pc1'))) && agora - ((await s.get('pcVisto:' + (t.pc || 'pc1'))) || 0) >= VIGIA.OFFLINE_MS) continue;   // 33BI
    rodandoIds.add(t.id);
    const ultimo = naoComecou ? continuacaoDesde(t) : (t.atualizado || t.criado || agora);
    const lim = limiteTravou(t);
    if (esperaEmp) {
      const marca = 'e' + t.empurrouEm;
      if (agora - t.empurrouEm < lim / 2 || v.trav[t.id] === marca) continue;
      v.trav[t.id] = marca;
      travadas.push(t);
      continue;
    }
    // 25T: com fila esperando vaga no PC, a que ocupa vaga sem passo novo é empurrada com metade do limite.
    const cedo = !!cheios[t.pc || 'pc1'] && t.tipo !== 'manutencao' && P.podeEmpurrar && P.podeEmpurrar(t);
    if (agora - ultimo < (cedo ? lim / 2 : lim) || v.trav[t.id] === ultimo) continue;
    v.trav[t.id] = ultimo;
    if (P.podeEmpurrar && P.podeEmpurrar(t)) { P.marcarEmpurrao(t, agora, ultimo); empurradas.push(t); continue; }
    travadas.push(t);
  }
  for (const id of Object.keys(v.trav)) if (!rodandoIds.has(id)) delete v.trav[id];
  if (empurradas.length) {
    feito.empurradas = empurradas.map(t => t.id);
    await P.gravarTarefas(lista);
    for (const t of empurradas) await P.entregar(t.pc || 'pc1', { tipo: 'cancelar', id: t.id, criado: Date.now(), empurrao: true });
    if (P.anotarProblema) for (const t of empurradas) await P.anotarProblema('empurrao', t);
  }
  if (travadas.length) {
    feito.travadas = travadas.map(t => t.id);
    if (P.anotarProblema) for (const t of travadas) await P.anotarProblema('travou', t);
    const desde = t => t.empurrouEm && semPassoDesdeEmpurrao(t) ? (t.empurrouDe || t.empurrouEm) : continuacaoParada(t) ? continuacaoDesde(t) : (t.atualizado || t.criado);
    const tentou = travadas.some(semPassoDesdeEmpurrao);
    avisos.push({ titulo: travadas.length === 1 ? 'Tarefa sem passo novo' : travadas.length + ' tarefas sem passo novo', opcoes: umaSo(travadas),
      texto: travadas.map(t => '• ' + curto(t.texto) + ' (' + nome(t.pc || 'pc1') + ', parada há ' + idade(agora - desde(t)) + ', id ' + t.id + ')' +
        (semPassoDesdeEmpurrao(t) ? ' — pedi para mudar de caminho e não adiantou' : continuacaoParada(t) ? ' — a continuação chegou ao PC e não começou' : '')).join('\n') +
        (tentou ? '\nJá tentei destravar sozinho uma vez.' : '') +
        (travadas.every(continuacaoParada) ? '\nO PC recebeu e não começou. Confira o PC ou mande de novo.'
          : '\nPode estar travada ou num comando longo. Se continuar assim, o tempo da tarefa acaba e ela para sozinha.') });
  }
  } catch (e) { await caiu('tarefa sem passo novo', e); }

  // 1c) 18/12: vez justa na tela (ver VIGIA.VEZ_JUSTA_MS).
  abre();
  if (VIGIA.VEZ_JUSTA_MS > 0 && P.telaDe) try {
    let mudouVez = false;
    for (const pc of pcs) {
      const dono = await P.telaDe(pc.id, lista);
      if (!dono || dono.estado !== 'rodando' || dono.urgente || dono.rev || dono.ceder || dono.pausada || dono.cedeu_vez || dono.sem_ceder ||
        dono.pasta === 'editor' || dono.tipo === 'video' || dono.tipo === 'manutencao') continue;
      const segura = agora - Math.max(dono.comecou || dono.criado || agora, dono.pegouTela || 0);
      if (segura < VIGIA.VEZ_JUSTA_MS) continue;
      // 28AA: com abas, a que é só navegador espera vaga de aba, não a tela (dar a vez não ajudaria).
      const nAbas = P.abasDoPc ? await P.abasDoPc(pc.id) : 0;
      const outra = lista.find(t => t.id !== dono.id && (t.pc || 'pc1') === pc.id && t.aguardando && t.estado === 'fila' && P.usaTela(t) &&
        !(nAbas > 0 && soNavegador(t)) && agora - (t.paradoDesde || t.criado || agora) >= VIGIA.VEZ_ESPERA_MS);
      if (!outra) continue;
      dono.ceder = agora; dono.cederVez = true; dono.cedeu_vez = true;
      dono.progresso = (dono.progresso || []).concat('Vai dar a vez na tela à tarefa ' + outra.id + ' (esperava há ' + idade(agora - (outra.paradoDesde || outra.criado)) + ') e continua sozinha depois.').slice(-40);
      mudouVez = true;
      feito.vez = (feito.vez || []).concat({ cedeu: dono.id, para: outra.id });
      if (P.anotarProblema) await P.anotarProblema('cedeu_vez', dono);
      if (!quieto) avisos.push({ titulo: 'Vez na tela', opcoes: { tarefa: dono.id }, texto: nome(pc.id) + ': "' + curto(dono.texto, 40) + '" usava a tela há ' + idade(segura) + '. Deu a vez para "' + curto(outra.texto, 40) + '", que esperava. Ela continua sozinha depois.' });
    }
    if (mudouVez) await P.gravarTarefas(lista);
  } catch (e) { await caiu('vez na tela', e); }

  // 1e) 28Y (antes do 1d, para o aviso de PC cheio saber quem já ganhou o botão): botão "Mandar p/ outro PC" (um por tarefa; nunca muda de PC sem o toque dele).
  v.outro = v.outro || {};
  const absorveu = new Set();   // Revisor AI: PCs cujo "parou de responder" já foi no aviso do botão nesta volta
  abre();
  if (OUTRO_PC.ligado !== false && P.podeMudarPc && P.botaoOutroPc) try {
    const naFila = new Set(lista.filter(t => t.estado === 'fila').map(t => t.id));
    const hO = horaBRnum(agora);
    if (hO >= VIGIA.PERG_MANHA && hO < VIGIA.PERG_NOITE) {
      v.outroJan = v.outroJan || {};   // 32AU: { pc: { desde, n } } botões que saíram na janela
      for (const [pc, j] of Object.entries(v.outroJan)) if (agora - j.desde >= OUTRO_PC.JANELA_MS) delete v.outroJan[pc];
      for (const t of lista) {
        if (!naFila.has(t.id) || v.outro[t.id]) continue;
        const jan = v.outroJan[t.pc || 'pc1'];
        if (OUTRO_PC.MAX_POR_PC > 0 && jan && jan.n >= OUTRO_PC.MAX_POR_PC) continue;
        let m = null;
        try { m = await P.podeMudarPc(t, lista, agora); } catch (e) { m = null; }
        if (!m) continue;
        // Revisor AD: PC fora do ar → o botão troca no celular o "parou de responder" (mesmo seq do PC), se nenhuma
        // outra tarefa desse PC já tem botão (senão apagaria o botão dela).
        const de = t.pc || 'pc1';
        if (m.motivo === 'fora' && !lista.some(x => x.id !== t.id && (x.pc || 'pc1') === de && v.outro[x.id])) m.absorver = true;
        let r = null;
        try { r = await P.botaoOutroPc(t, m, agora); } catch (e) { r = null; }
        if (!r) continue;
        v.outro[t.id] = agora;
        v.outroJan[de] = v.outroJan[de] ? { ...v.outroJan[de], n: v.outroJan[de].n + 1 } : { desde: agora, n: 1 };
        if (m.absorver) absorveu.add(de);
        feito.outroPc = (feito.outroPc || []).concat(t.id);
      }
    }
    for (const id of Object.keys(v.outro)) if (!naFila.has(id)) delete v.outro[id];
  } catch (e) { await caiu('mandar para outro PC', e); }

  // 1d) 25T: PC cheio com tarefa esperando vaga há mais de 15 min → um aviso por PC (no máximo 1 a cada 60 min).
  // Só com ele acordado (7 h às 23 h de Brasília): PC cheio de madrugada não acorda ninguém.
  abre();
  try {   // passo: PC cheio
  v.cheio = v.cheio || {};
  const hCheio = horaBRnum(agora);
  for (const [id, c] of Object.entries(hCheio >= VIGIA.PERG_MANHA && hCheio < VIGIA.PERG_NOITE ? cheios : {})) {
    if (!pcDele(pcs.find(p => p.id === id))) continue;   // 33BI
    const velha = Math.min(...c.fila.map(t => t.entregue));
    if (agora - velha < VIGIA.PC_CHEIO_MS || agora - (v.cheio[id] || 0) < VIGIA.PC_CHEIO_REPETE_MS) continue;
    v.cheio[id] = agora;
    // Revisor AD: todas as que esperam vaga já têm o aviso com o botão (que diz "sem vaga"): sem o aviso repetido de PC cheio.
    if (c.fila.every(t => v.outro[t.id])) { feito.cheioNoBotao = (feito.cheioNoBotao || []).concat(id); continue; }
    const rod = typeof c.info.rodando === 'number' ? c.info.rodando : lista.filter(t => (t.pc || 'pc1') === id && t.estado === 'rodando').length;
    const outros = pcs.filter(p => p.id !== id && vagas[p.id] && pcDele(p)).map(p => nome(p.id) + ' tem ' + vagas[p.id] + (vagas[p.id] === 1 ? ' vaga' : ' vagas'));
    feito.cheio = (feito.cheio || []).concat(id);
    avisos.push({ titulo: nome(id) + ' cheio', opcoes: { seq: 'cheio-' + id },
      texto: nome(id) + ' cheio: ' + rod + ' rodando, ' + c.fila.length + ' esperando (a mais velha há ' + idade(agora - velha) + ').' +
        (outros.length ? '\n' + outros.join(' · ') + ' (só para saber: nenhuma tarefa muda de PC sozinha).' : '') });
  }
  } catch (e) { await caiu('PC cheio', e); }

  // 2) PC que caiu com tarefa esperando por ele.
  const caidos = [];   // S5: caiu antes e continua caído (o aviso da madrugada sai calado): entra no bom dia, com som
  abre();
  try {   // passo: PC fora do ar
  for (const pc of pcs) {
    if (!pcDele(pc)) { delete v.offline[pc.id]; continue; }   // 33BI: PC de outra pessoa só aparece no painel
    const visto = (await s.get('pcVisto:' + pc.id)) || 0;
    const abertas = lista.filter(t => !t.interna && (t.pc || 'pc1') === pc.id && ['fila', 'rodando'].includes(t.estado)).length;
    if (agora - visto < VIGIA.OFFLINE_MS) {
      if (v.offline[pc.id] !== undefined) {        // 15/12: avisa também quando o PC volta (30AJ: também se nunca tinha dado sinal, visto 0)
        feito.voltou = (feito.voltou || []).concat(pc.id);
        // Revisor AC: de madrugada sai calado (prioridade 1): só troca o "parou de responder" (mesmo seq) no celular.
        avisos.push({ titulo: (pc.apelido || pc.nome) + ' voltou', opcoes: quieto ? { pc: pc.id, prioridade: 1 } : { pc: pc.id }, texto: 'O agente voltou a responder' + (abertas ? ' e vai pegar as ' + abertas + ' tarefa(s) da fila.' : '.') });
      }
      delete v.offline[pc.id]; continue;
    }
    if (abertas && v.offline[pc.id] === visto && AVISO_CERTO.ligado !== false) caidos.push('• ' + (pc.apelido || pc.nome) + (visto ? ': sem sinal há ' + idade(agora - visto) : ': ainda não deu sinal') + ', com ' + abertas + ' tarefa(s) esperando.');
    if (!abertas || v.offline[pc.id] === visto) continue;
    v.offline[pc.id] = visto;
    feito.offline.push(pc.id);
    // Revisor AI (vigia sem rodar uns minutos): o botão já saiu nesta volta com o seq do PC e diz "sem sinal"; o
    // "parou de responder" depois dele (mesmo seq) apagaria o botão no celular.
    if (absorveu.has(pc.id)) continue;
    avisos.push({ titulo: (pc.apelido || pc.nome) + ' parou de responder', opcoes: { pc: pc.id },
      texto: (visto ? 'Sem sinal há ' + idade(agora - visto) : 'Ainda não deu sinal') + ', com ' + abertas + ' tarefa(s) esperando. Confira se o PC está ligado e com internet. Se só o agente caiu, ele volta sozinho em 1 a 2 min.' });
  }
  } catch (e) { caidos.length = 0; await caiu('PC fora do ar', e); }

  // 3) Gasto do dia acima do normal.
  let gasto = null, custoHoje = 0;
  const hoje = diaBR(agora), gastoNoite = [];   // 29AE: com o bom dia, o gasto guardado vai dentro dele
  abre();
  try {   // passo: gasto do dia
  gasto = (await s.get('pcGasto')) || {};
  const antes = Object.keys(gasto).filter(d => d < hoje).sort().slice(-7);
  custoHoje = (gasto[hoje] && gasto[hoje].total && gasto[hoje].total.custo) || 0;
  if (antes.length >= 3) {
    const media = antes.reduce((a, d) => a + ((gasto[d].total && gasto[d].total.custo) || 0), 0) / antes.length;
    const nivel = custoHoje >= VIGIA.GASTO_MIN_USD && media > 0 ? (custoHoje > 3 * media ? 2 : custoHoje > VIGIA.GASTO_X * media ? 1 : 0) : 0;
    const ja = v.gastoDia === hoje ? (v.gastoNivel || 0) : 0;
    if (nivel > ja) {
      v.gastoDia = hoje; v.gastoNivel = nivel;
      const caras = lista.filter(t => t.gasto && diaBR(t.criado) === hoje).sort((a, b) => b.gasto.custo_usd - a.gasto.custo_usd).slice(0, 3);
      feito.gasto = { hoje: custoHoje, media: Math.round(media * 100) / 100, nivel };
      const aviso = { titulo: 'Gasto dos PCs alto hoje',
        texto: 'Hoje: US$ ' + custoHoje.toFixed(2) + ' (' + Math.round(custoHoje / media * 100) + '% da média de US$ ' + media.toFixed(2) + ' por dia).' +
          (caras.length ? '\nMais caras:\n' + caras.map(t => '• ' + curto(t.texto, 45) + ' — US$ ' + t.gasto.custo_usd.toFixed(2)).join('\n') : '') };
      // Revisor AC: guarda por dia (o de ontem às 23 h não some quando hoje também fica alto de madrugada).
      if (quieto) { v.gastoGuardado = [].concat(v.gastoGuardado || []).filter(g => g.dia !== hoje).concat({ dia: hoje, ...aviso }).slice(-2); feito.gastoGuardado = true; }   // V3: sai às 7 h
      else { v.gastoGuardado = [].concat(v.gastoGuardado || []).filter(g => g.dia !== hoje); avisos.push(aviso); }
    }
  }
  if (v.gastoGuardado && !quieto) {   // V3: o gasto alto que caiu de madrugada sai na primeira volta acordado
    for (const g of [].concat(v.gastoGuardado)) {
      const ontem = g.dia !== hoje;
      const a = { titulo: ontem ? 'Gasto dos PCs alto ontem' : g.titulo, texto: (ontem ? g.texto.replace(/^Hoje:/, 'Ontem:') : g.texto) };
      if (bomDia && !tardeManha) gastoNoite.push(a);
      else avisos.push({ titulo: a.titulo, texto: a.texto + '\n(Guardado da madrugada.)' });
    }
  }
  if (!quieto || ![].concat(v.gastoGuardado || []).length) delete v.gastoGuardado;
  } catch (e) { gasto = null; gastoNoite.length = 0; await caiu('gasto do dia', e); }

  // 29AE: o aviso do bom dia (tarefas da noite por PC, erros, gasto guardado e perguntas esperando).
  abre();
  if (bomDia) try {
    const ini = Date.parse(hoje + 'T00:00:00Z') + 3 * 3600e3 - (24 - BOM_DIA.DESDE_HORA) * 3600e3;
    const daNoite = e => lista.filter(t => !t.interna && t.estado === e && (t.atualizado || t.criado || 0) >= ini && (t.atualizado || t.criado || 0) <= agora)
      .sort((a, b) => (a.atualizado || a.criado || 0) - (b.atualizado || b.criado || 0));
    const prontas = daNoite('feita'), erros = daNoite('erro');
    const perg = novo ? manha.map(m => m.t) : lista.filter(t => t.estado === 'pergunta');
    const partes = [];
    if (caidos.length) partes.push('PC sem sinal (confira se está ligado e com internet):\n' + caidos.join('\n'));
    if (prontas.length) {
      const ids = [...new Set(prontas.map(t => t.pc || 'pc1'))];
      let usadas = 0;
      const blocos = ids.map(id => {
        const d = prontas.filter(t => (t.pc || 'pc1') === id);
        const mostra = d.slice(0, Math.max(0, BOM_DIA.LINHAS - usadas)); usadas += mostra.length;
        return nome(id) + ' (' + d.length + '):' + (mostra.length ? '\n' + mostra.map(t => '• ' + curto(t.texto, 45)).join('\n') : '');
      });
      partes.push('Prontas desde as ' + BOM_DIA.DESDE_HORA + ' h: ' + prontas.length + '\n' + blocos.join('\n') +
        (prontas.length > usadas ? '\n• e mais ' + (prontas.length - usadas) : ''));
    }
    if (erros.length) {
      partes.push('Com erro (' + erros.length + '):\n' + erros.slice(0, BOM_DIA.ERROS).map(t => '• ' + curto(t.texto, 45) + ' (' + nome(t.pc || 'pc1') + ', id ' + t.id + ')').join('\n') +
        (erros.length > BOM_DIA.ERROS ? '\n• e mais ' + (erros.length - BOM_DIA.ERROS) : ''));
    }
    for (const g of gastoNoite) partes.push(g.titulo + ':\n' + g.texto);
    if (encNoite.length) partes.push('Encerradas (24 h sem resposta):\n' + encNoite.join('\n') + '\nO que já foi feito continua feito.');
    if (perg.length) {
      partes.push((perg.length === 1 ? '1 pergunta esperando você' : perg.length + ' perguntas esperando você') + ':\n' +
        (novo ? linhasManha : perg.map(t => '• ' + (t.num ? 'P' + t.num + ' · ' : '') + nome(t.pc || 'pc1') + '\n  ' + curto(t.texto)).join('\n')) +
        '\nResponda pelo Claude (é só dizer o número, ex.: P1).');
    }
    // 33BM: a linha do que o servidor fez sozinho (só se o bom dia já ia sair; vai antes das perguntas).
    let madr = '';
    if (BOM_DIA.MADRUGADA !== false) {
      const m = (await s.get(MADRUGADA_CHAVE)) || {};
      const discos = [];
      for (const pc of pcs) {
        if (!pcDele(pc) || !P.discoDe) continue;
        const d = await P.discoDe(pc.id);
        const nm = String(pc.apelido || pc.nome || 'PC').slice(0, 40);
        if (d && typeof d.gb === 'number' && d.gb < DISCO.MIN_GB && (d.em || 0) >= ini) discos.push({ nome: /^pc\b/i.test(nm) ? nm : 'PC ' + nm, gb: d.gb });
      }
      madr = linhaMadrugada(m.noite === hoje ? m : {}, discos);
      await s.delete(MADRUGADA_CHAVE);
      if (madr && partes.length) {
        partes.splice(perg.length ? partes.length - 1 : partes.length, 0, madr);
        v.madrugada = { dia: hoje, linha: madr.replace(/^Sozinho de madrugada: /, 'Madrugada: ') };
      } else delete v.madrugada;
    }
    feito.bomDia = { prontas: prontas.length, erros: erros.length, gasto: gastoNoite.length, perguntas: perg.length, encerradas: encNoite.length, saiu: partes.length > 0, ...(madr && partes.length ? { madrugada: madr } : {}) };
    // Revisor AI: pergunta com dinheiro em jogo não perde o destaque (prioridade 4, como o aviso das 7 h de antes).
    // Revisor BC: a pergunta que só ele fecha (VIGIA.GUARDA: campanha, anúncio, publicação) também leva prioridade alta.
    const prio = caidos.length || perg.some(t => temDinheiro(t.texto + '\n' + (t.resposta || '')) || naoEncerra(t)) ? Math.max(4, BOM_DIA.PRIORIDADE) : BOM_DIA.PRIORIDADE;
    if (partes.length) avisos.push({ titulo: BOM_DIA.TITULO, opcoes: { prioridade: prio }, texto: partes.join('\n\n') });
  } catch (e) {   // tenta de novo no próximo minuto; o que já estava pronto sai agora, no aviso simples
    await caiu('bom dia', e); delete v.bomDiaDia;
    if (encNoite.length) v.encGuardadas = encNoite;
    avisos.push(...gastoNoite);
    if (manha.length) avisos.push({ titulo: 'Bom dia: ' + manha.length + (manha.length === 1 ? ' pergunta aberta' : ' perguntas abertas'), texto: linhasManha + '\nResponda pelo Claude (é só dizer o número, ex.: P1).' });
  }

  // 4) Resumo da noite (uma vez por dia, depois das 22 h).
  abre();
  if (gasto && horaBRnum(agora) >= VIGIA.RESUMO_HORA && v.resumoDia !== hoje) try {   // S5: sem ler o gasto, espera a volta seguinte (não inventa zero)
    v.resumoDia = hoje;
    const n = (gasto[hoje] && gasto[hoje].total && gasto[hoje].total.n) || 0;
    const porPc = pcs.map(p => { const g = gasto[hoje] && gasto[hoje]['pc:' + p.id]; return g ? (p.apelido || p.nome) + ' ' + g.n + ' (US$ ' + g.custo.toFixed(2) + ')' : null; }).filter(Boolean);
    const esperando = lista.filter(t => t.estado === 'pergunta').length;
    // 18/12 (reclamação 127, "fala o que foi feito hoje"): o que ficou pronto hoje, por PC (até 5 por PC).
    const prontas = lista.filter(t => !t.interna && t.estado === 'feita' && diaBR(t.atualizado || t.criado) === hoje);
    const erros = lista.filter(t => !t.interna && t.estado === 'erro' && diaBR(t.atualizado || t.criado) === hoje).length;
    const porPcFeito = pcs.map(p => {
      const d = prontas.filter(t => (t.pc || 'pc1') === p.id);
      if (!d.length) return null;
      return (p.apelido || p.nome) + ', pronto hoje (' + d.length + '):\n' + d.slice(-5).map(t => '• ' + curto(t.texto, 50)).join('\n') +
        (d.length > 5 ? '\n• e mais ' + (d.length - 5) : '');
    }).filter(Boolean);
    feito.resumo = true;
    feito.prontas_hoje = prontas.length;
    // 18/12 (o que melhorar): só quando algo se repetiu 3 vezes ou mais na semana (no máximo 2 itens).
    const melhorar = P.problemas ? linhaMelhorar(resumoProblemas(await P.problemas(), agora)) : '';
    if (melhorar) feito.melhorar = melhorar;
    avisos.push({ titulo: 'Resumo dos PCs hoje',
      texto: n + ' tarefas, US$ ' + custoHoje.toFixed(2) + ' (equivalente).' + (porPc.length ? '\n' + porPc.join(' · ') : '') +
        (porPcFeito.length ? '\n\n' + porPcFeito.join('\n\n') : '') + (erros ? '\n\n' + erros + ' com erro hoje.' : '') +
        (esperando ? '\n' + esperando + ' esperando resposta sua.' : '\nNada esperando você.') + (melhorar ? '\n\n' + melhorar : '') });
  } catch (e) { await caiu('resumo da noite', e); }

  v.rodou = agora;
  // S5: os avisos vão junto da marca; se o servidor reiniciar antes de mandar todos, a volta seguinte manda (o anti-duplicado barra os que saíram).
  if (AVISO_CERTO.ligado !== false) { avisos.unshift(...[].concat(v.saindo || [])); if (avisos.length) v.saindo = avisos; else delete v.saindo; }
  await s.put('pcVigia', v);
  // 18/12: passa pelo anti-duplicado do ParteDoPC (mesmo título + texto não sai 2 vezes em 10 min).
  // 18/12: aviso de UMA tarefa leva opcoes.tarefa (o celular troca o aviso anterior dela); resumo e gerais vão sem.
  // Revisor 24P (bug 8): lembrete de UMA pergunta usa o mesmo seq do aviso dela → leva botões novos (os velhos saem).
  for (const a of avisos) { try { await (a.botoes && a.opcoes ? P.avisarLembrete(a.texto, a.titulo, a.opcoes) : a.opcoes ? P.avisar(a.texto, a.titulo, a.opcoes) : P.avisar(a.texto, a.titulo)); } catch (e) { /* segue */ } }
  if (v.saindo) { const g = await s.get('pcVigia'); if (g && g.rodou === agora) { delete g.saindo; await s.put('pcVigia', g); } }
  feito.avisos = avisos.length;
  return feito;
}

// ---------------------------------------------------------------- painel (só leitura)

// 30AN (18/12, "eu sou visual"): o topo do painel diz em 5 segundos como está cada PC (ligado/fora do ar, rodando ·
// fila · livres, o que está na tela agora), depois "Esperando você", "Prontas hoje", "Mais lentas", "Logins com
// problema" e "O que melhorar"; os detalhes de antes ficam embaixo. Seção vazia some. Desligar: PAINEL.ligado = false
// (volta às seções de antes, sem o topo, as prontas e os logins com problema).
export const PAINEL = { ligado: true, PRONTAS_MAX: 5 };

function esc(x) { return String(x ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c])); }

// 33BK: o painel mostra o mesmo limite da tarefa que estado_pc/ver_tarefa_pc (o que o PC recebeu).
const limP = t => LIMITE_REAL.CONTINUACAO && t.limite_min ? { limite_min: t.limite_min } : {};
// 24/12: a mesma frase de previsão do ver_tarefa_pc.
const prevP = (P, t, agora) => { const f = P.frasePrevisao ? P.frasePrevisao(t, agora) : null; return f ? { previsao: f } : {}; };
export async function dadosPainel(P, agora = Date.now()) {
  const pcs = await P.pcs();
  const lista = taparTudo(await P.tarefas());   // 24/12: antes de cortar o texto
  const gasto = (await P.s.get('pcGasto')) || {};
  const hoje = diaBR(agora);
  const antes = Object.keys(gasto).filter(d => d < hoje).sort().slice(-7);
  const media = antes.length ? antes.reduce((a, d) => a + ((gasto[d].total && gasto[d].total.custo) || 0), 0) / antes.length : 0;
  const out = [];
  for (const pc of pcs) {
    const visto = (await P.s.get('pcVisto:' + pc.id)) || 0;
    const info = (await P.s.get('pcInfo:' + pc.id)) || {};
    const minhas = lista.filter(t => (t.pc || 'pc1') === pc.id);
    const rodando = minhas.filter(t => t.estado === 'rodando' || (t.estado === 'fila' && !t.aguardando));
    const g = gasto[hoje] && gasto[hoje]['pc:' + pc.id];
    const nAbas = P.abasDoPc ? await P.abasDoPc(pc.id) : abasN(info);   // 28AA (33CA: com o castigo do SEM_ABA)
    const libAte = LIBERADO.ligado && P.liberadoAte ? await P.liberadoAte(pc.id) : 0;   // 33CA
    // 30AN: prontas e com erro hoje (a que ainda vai voltar para conferir algo de fora não conta como pronta).
    const deHoje = t => diaBR(t.atualizado || t.criado || 0) === hoje;
    const prontas = minhas.filter(t => !t.interna && t.estado === 'feita' && !t.rev && !(t.voltar && t.voltar.em) && deHoje(t))
      .sort((a, b) => (b.atualizado || 0) - (a.atualizado || 0));
    const naTela = rodando.find(t => t.estado === 'rodando' && P.usaTela(t) && !(nAbas > 0 && t.aba));
    const dsc = DISCO.ligado && P.discoDe ? await P.discoDe(pc.id) : null;   // 33BG
    const alheio = !pcDele(pc), online = agora - visto < 75e3;
    out.push({
      nome: pc.apelido || pc.nome, online, visto, versao: info.versao || '',
      // Revisor BL: com tarefa ativa (rodando, fila, pergunta) o cartão continua, para não esconder a tarefa dele.
      alheio, longe: alheio && !online && agora - visto >= PC_DONO.FORA_LONGO_MS && !minhas.some(t => ['rodando', 'fila', 'pergunta'].includes(t.estado)),   // 33BI: uma linha só no painel
      abas_n: nAbas, abas: rodando.filter(t => P.usaTela(t) && t.aba).map(t => ({ id: t.id, pedido: curto(t.texto, 70), desde: t.criado, ...prevP(P, t, agora) })),
      tela: rodando.filter(t => P.usaTela(t) && !(nAbas > 0 && t.aba)).map(t => ({ id: t.id, pedido: curto(t.texto, 70), desde: t.criado, ...limP(t), ...prevP(P, t, agora) })),
      arquivos: rodando.filter(t => !P.usaTela(t)).map(t => ({ id: t.id, pedido: curto(t.texto, 70), desde: t.criado, ...limP(t), ...prevP(P, t, agora) })),
      fila_tela: minhas.filter(t => t.estado === 'fila' && t.aguardando).map(t => ({ id: t.id, pedido: curto(t.texto, 70), desde: t.criado })),
      perguntas: minhas.filter(t => t.estado === 'pergunta').map(t => ({ id: t.id, pedido: curto(t.texto, 70), desde: t.atualizado || t.criado })),
      gasto_hoje: g ? g.custo : 0, tarefas_hoje: g ? g.n : 0,
      // 30AN (campos novos, só acrescentados): vagas livres que o agente contou, o que está na tela e as prontas de hoje.
      livres: typeof info.livres === 'number' && agora - (info.recebido || 0) < VIGIA.OFFLINE_MS ? info.livres : null,
      na_tela: naTela ? { id: naTela.id, pedido: curto(naTela.texto, 45), desde: naTela.comecou || naTela.criado } : null,
      prontas_n: prontas.length, erros_n: minhas.filter(t => t.estado === 'erro' && deHoje(t)).length,
      prontas: prontas.slice(0, PAINEL.PRONTAS_MAX).map(t => ({ id: t.id, pedido: curto(t.texto, 60), quando: t.atualizado || t.criado })),
      disco: dsc ? { gb: dsc.gb, em: dsc.em, baixo: dsc.gb < DISCO.MIN_GB } : null,
      liberado_ate: libAte || null   // 33CA
    });
  }
  const total = (gasto[hoje] && gasto[hoje].total) || { n: 0, custo: 0 };
  // 18/12 (conserto 4): gasto e minutos por cliente hoje.
  const clientes = Object.entries(gasto[hoje] || {}).filter(([k]) => k.startsWith('cli:'))
    .map(([k, v]) => ({ cliente: k.slice(4), tarefas: v.n, custo: v.custo, minutos: Math.round((v.seg || 0) / 60) }))
    .sort((a, b) => b.custo - a.custo);
  const esperando = await P.esperandoVoce(lista, agora);
  const tempos = P.resumoTempos ? await P.resumoTempos(7, agora) : null;
  const melhorar = P.problemas ? resumoProblemas(await P.problemas(), agora) : [];
  // 18/12 (27X): saúde dos logins (deslogado primeiro).
  const logins = LOGINS && P.listaLogins ? await P.listaLogins(agora) : [];
  const lentas = LENTAS.ligado && P.maisLentas ? await P.maisLentas(agora) : [];
  // 33BM: a linha "Madrugada: ..." do bom dia de hoje, até o meio-dia.
  const vg = BOM_DIA.MADRUGADA !== false ? (await P.s.get('pcVigia')) || {} : {};
  const madrugada = vg.madrugada && vg.madrugada.dia === hoje && horaBRnum(agora) < BOM_DIA.PAINEL_ATE ? vg.madrugada.linha : '';
  const mudados = typeof P.interruptores === 'function' ? await P.interruptores() : [];   // 33BN
  return { pcs: out, esperando, clientes, tempos, melhorar, logins, lentas, mudados, hoje: { tarefas: total.n, custo: total.custo }, media7: Math.round(media * 100) / 100, agora, ...(madrugada ? { madrugada } : {}), ideias: P.placarIdeias ? await P.placarIdeias() : [] };
}

export function painelHtml(d) {
  const quando = ms => esc(idade(d.agora - ms));
  const novo = PAINEL.ligado;
  const itens = (arr, vazio, sufixo = '') => arr.length
    ? '<ul>' + arr.map(x => '<li><span class="id">' + esc(x.id) + '</span> ' + esc(x.pedido) + ' <span class="q">há ' + quando(x.desde) + (x.limite_min ? ' · limite ' + Number(x.limite_min) + ' min' : '') + (x.previsao ? ' · ' + esc(x.previsao) : '') + sufixo + '</span></li>').join('') + '</ul>'
    : '<p class="vazio">' + vazio + '</p>';
  const pcs = d.pcs || [];
  // 33BG: espaço livre do disco (em laranja quando está baixo).
  const discoP = p => p.disco ? ' · disco <b' + (p.disco.baixo ? ' class="al"' : '') + '>' + esc(gbTexto(p.disco.gb)) + ' GB livres</b> <span class="q">há ' + quando(p.disco.em) + '</span>' : '';
  // 30AN: uma linha grande por PC no topo.
  const n = p => (p.tela || []).length + (p.abas || []).length + (p.arquivos || []).length;
  const topo = novo && pcs.length ? `
  <section class="pc topo">${pcs.map(p => p.longe ? `
    <div class="linha off"><div class="l1"><span class="bola off"></span><b>${esc(p.nome)}</b> <span class="st">fora do ar há ${quando(p.visto)}</span></div></div>` : `
    <div class="linha ${p.online ? 'on' : 'off'}">
      <div class="l1"><span class="bola ${p.online ? 'on' : 'off'}"></span><b>${esc(p.nome)}</b> <span class="st">${p.online ? 'ligado' : 'fora do ar' + (p.visto ? ' há ' + quando(p.visto) : '')}</span></div>
      <div class="l2">rodando <b>${n(p)}</b> · fila <b>${(p.fila_tela || []).length}</b>${typeof p.livres === 'number' ? ' · livres <b>' + p.livres + '</b>' : ''}${discoP(p)}</div>
      ${p.na_tela ? '<div class="l3">Na tela: <b>' + esc(p.na_tela.pedido) + '</b> <span class="q">há ' + quando(p.na_tela.desde) + '</span></div>' : p.online ? '<div class="l3 mu">Tela livre</div>' : ''}
    </div>`).join('')}
  </section>` : '';
  const cartoes = pcs.filter(p => !p.longe).map(p => `
  <section class="pc">
    <h2><span class="bola ${p.online ? 'on' : 'off'}"></span>${esc(p.nome)}</h2>
    <p class="sub">${p.online ? 'ligado' : p.visto ? 'sem sinal há ' + quando(p.visto) : 'ainda não deu sinal'} · ${p.tarefas_hoje} tarefas hoje · US$ ${Number(p.gasto_hoje || 0).toFixed(2)}${discoP(p)}</p>
    ${p.liberado_ate ? '<p class="sub">Liberado para usar a tela até ' + horaMin(p.liberado_ate) + '</p>' : ''}
    <h3>Tela (uma por vez)</h3>${itens(p.tela, 'livre')}
    ${p.abas_n > 0 ? '<h3>Abas: ' + p.abas.length + ' de ' + p.abas_n + '</h3>' + itens(p.abas, 'nenhuma aba em uso') : ''}
    ${p.fila_tela.length ? '<h3>Esperando a tela</h3>' + itens(p.fila_tela, '') : ''}
    <h3>Arquivos (rodam juntos)</h3>${itens(p.arquivos, 'nada rodando')}
    ${!novo && p.perguntas.length ? '<h3 class="alerta">Esperando você</h3>' + itens(p.perguntas, '') : ''}
  </section>`).join('');
  // 18/12: lista única no topo: tudo que espera o Leonardo, de todos os PCs (30AN: com dinheiro em jogo marcado e primeiro).
  const e = d.esperando || { perguntas: [], travadas: [] };
  const perguntas = e.perguntas || [], travadas = e.travadas || [];
  const caixa = (perguntas.length || travadas.length) ? `
  <section class="pc caixa">
    <h2>Esperando você (${perguntas.length + travadas.length})</h2>
    ${perguntas.length ? '<ul>' + perguntas.map(x => '<li>' + (x.dinheiro_em_jogo ? '<span class="tag">R$</span> ' : '') + (x.numero ? '<b>' + esc(x.numero) + '</b> ' : '') + '<span class="id">' + esc(x.id) + '</span> ' + esc(x.pc) + ' · ' + esc(x.pedido) + ' <span class="q">há ' + esc(x.esperando_ha) + '</span><br><span class="perg">' + esc(String(x.pergunta).slice(0, 220)) + '</span></li>').join('') + '</ul>' : ''}
    ${travadas.length ? '<h3 class="alerta">Sem passo novo</h3><ul>' + travadas.map(x => '<li><span class="id">' + esc(x.id) + '</span> ' + esc(x.pc) + ' · ' + esc(x.pedido) + ' <span class="q">há ' + esc(x.sem_passo_novo_ha) + '</span></li>').join('') + '</ul>' : ''}
  </section>` : '';
  // 30AN: prontas hoje por PC (tabela simples, com a % que deu certo) e as últimas prontas.
  const comHoje = pcs.filter(p => (p.prontas_n || 0) + (p.erros_n || 0) > 0);
  const ultimas = pcs.flatMap(p => (p.prontas || []).map(x => ({ ...x, pc: p.nome }))).sort((a, b) => b.quando - a.quando).slice(0, PAINEL.PRONTAS_MAX);
  const prontas = novo && comHoje.length ? `
  <section class="pc">
    <h2>Prontas hoje</h2>
    <table><thead><tr><th>PC</th><th>Prontas</th><th>Erro</th><th>Deu certo</th></tr></thead><tbody>${comHoje.map(p =>
      '<tr><td>' + esc(p.nome) + '</td><td><b>' + p.prontas_n + '</b></td><td>' + p.erros_n + '</td><td>' + Math.round(100 * p.prontas_n / (p.prontas_n + p.erros_n)) + '%</td></tr>').join('')}</tbody></table>
    ${ultimas.length ? '<h3>Últimas prontas</h3><ul>' + ultimas.map(x => '<li>' + esc(x.pedido) + ' <span class="q">' + esc(x.pc) + ' · há ' + quando(x.quando) + '</span></li>').join('') + '</ul>' : ''}
  </section>` : '';
  const cli = (d.clientes || []).length ? `
  <section class="pc">
    <h2>Por cliente hoje</h2>
    <ul>${d.clientes.map(c => '<li>' + esc(c.cliente) + ' <span class="q">' + c.tarefas + ' tarefas · ' + c.minutos + ' min · US$ ' + Number(c.custo || 0).toFixed(2) + '</span></li>').join('')}</ul>
  </section>` : '';
  // 18/12: cronômetro dos últimos 7 dias (meta dele: 5 a 10 min por tarefa).
  const tm = d.tempos ? `
  <section class="pc">
    <h2>Tempo (últimos 7 dias)</h2>
    <p class="sub">Mediana: ${d.tempos.geral.trabalho_min} min trabalhando · ${d.tempos.geral.espera_min} min esperando a tela · ${esc(d.tempos.geral.ate_10_min)} em até 10 min</p>
    <ul>${d.tempos.por_tipo.map(x => '<li>' + esc(x.tipo) + ' <span class="q">' + x.tarefas + ' tarefas · ' + x.trabalho_min + ' min · espera ' + x.espera_min + ' min · ' + esc(x.ate_10_min) + ' até 10 min</span></li>').join('')}</ul>
  </section>` : '';
  // 18/12: o que mais deu errado nos últimos 7 dias, com a sugestão fixa de cada tipo (top 5).
  const mel = (d.melhorar || []).length ? `
  <section class="pc">
    <h2>O que melhorar (7 dias)</h2>
    <ul>${d.melhorar.slice(0, 5).map(x => '<li>' + esc(x.texto) + '</li>').join('')}</ul>
  </section>` : '';
  // 18/12 (lentas): os 3 lugares mais lentos dos últimos 7 dias.
  const lt = (d.lentas || []).length ? `
  <section class="pc">
    <h2>Mais lentas (7 dias)</h2>
    <ul>${d.lentas.map(x => '<li>' + (x.tendencia === 'piorou' ? '<span class="al">' + esc(x.texto) + '</span>' : esc(x.texto)) + '</li>').join('')}</ul>
  </section>` : '';
  const deslogado = x => /: deslogado/.test(x);
  const ruins = (d.logins || []).filter(deslogado);
  const lp = novo && ruins.length ? `
  <section class="pc">
    <h2>Logins com problema</h2>
    <ul>${ruins.map(x => '<li class="al">' + esc(x) + '</li>').join('')}</ul>
  </section>` : '';
  const lg = (d.logins || []).length ? `
  <section class="pc">
    <h2>Logins (últimas vezes)</h2>
    <ul>${d.logins.map(x => '<li>' + (deslogado(x) ? '<span class="al">' + esc(x) + '</span>' : esc(x)) + '</li>').join('')}</ul>
  </section>` : '';
  // 22/12: quantas vezes cada ideia da noite agiu sozinha.
  const ide = (d.ideias || []).length ? `
  <section class="pc">
    <h2>Ideias trabalhando</h2>
    <ul>${d.ideias.map(x => '<li>' + esc(x) + '</li>').join('')}</ul>
  </section>` : '';
  const hoje = d.hoje || { tarefas: 0, custo: 0 };
  // 33BN: interruptor mudado pelo ajustar_pc (sem publicar de novo).
  const mud = (d.mudados || []).length ? '<p class="al">Mudado sem publicar: ' + d.mudados.map(x => esc(x.nome + ' = ' + x.valor + ' (padrão ' + x.padrao + ')')).join(', ') + '</p>' : '';
  const pct = d.media7 > 0 ? ' (' + Math.round(hoje.custo / d.media7 * 100) + '% da média)' : '';
  const vazio = '<section class="pc"><p class="vazio">Nenhum PC ligado.</p></section>';
  const corpo = novo
    ? `${topo || vazio}${caixa}${prontas}${ide}${lt}${lp}${mel}${pcs.length || cli || tm || lg ? '<h2 class="det">Detalhes</h2>' : ''}${cartoes}${cli}${tm}${lg}`
    : `${caixa}${cli}${cartoes || vazio}${tm}${lt}${lg}${mel}`;
  return `<!DOCTYPE html><html lang="pt-BR"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<meta name="robots" content="noindex"><meta name="color-scheme" content="light dark"><meta http-equiv="refresh" content="30"><title>PCs — esteira</title>
<style>
:root{--bg:#f6f5f2;--card:#fff;--tx:#1d1d1b;--mu:#6b6a66;--li:#e4e2dc;--on:#1f9d55;--off:#c0392b;--al:#c2410c}
@media(prefers-color-scheme:dark){:root{--bg:#141413;--card:#1f1f1d;--tx:#f0efe9;--mu:#a3a19a;--li:#33322f;--on:#3fb96f;--off:#e0675a;--al:#f0935a}}
*{box-sizing:border-box}html{background:var(--bg)}body{margin:0;background:var(--bg);color:var(--tx);font:17px/1.45 system-ui,-apple-system,Segoe UI,Roboto,sans-serif;padding:14px}
header{max-width:720px;margin:0 auto 12px}h1{font-size:22px;margin:0}header p{margin:4px 0 0;color:var(--mu);font-size:15px}
.pc{max-width:720px;margin:0 auto 12px;background:var(--card);border:1px solid var(--li);border-radius:14px;padding:14px 16px}
h2{font-size:19px;margin:0 0 4px;display:flex;align-items:center;gap:8px}.sub{color:var(--mu);margin:2px 0 6px;font-size:15px}
h2.det{max-width:720px;margin:22px auto 8px;color:var(--mu);font-size:15px;text-transform:uppercase;letter-spacing:.05em}
h3{font-size:14px;text-transform:uppercase;letter-spacing:.04em;color:var(--mu);margin:12px 0 4px}h3.alerta,.al{color:var(--al)}
ul{margin:0;padding-left:0;list-style:none}li{padding:7px 0;border-top:1px solid var(--li);font-size:16px}li:first-child{border-top:0}
.id{font-family:ui-monospace,monospace;font-size:13px;color:var(--mu)}.q{color:var(--mu);font-size:14px;white-space:nowrap}.mu{color:var(--mu)}
.caixa{border:2px solid var(--al)}.perg{color:var(--mu);font-size:15px}.vazio{margin:0;color:var(--mu);font-size:16px}
.bola{width:12px;height:12px;border-radius:50%;display:inline-block;flex:none}.bola.on{background:var(--on)}.bola.off{background:var(--off)}
.topo{padding:6px 16px}.linha{padding:10px 0 10px 12px;border-top:1px solid var(--li);border-left:4px solid var(--on);margin-left:-4px}.linha:first-child{border-top:0}
.linha.off{border-left-color:var(--off)}.l1{font-size:20px;display:flex;align-items:center;gap:8px;flex-wrap:wrap}.l1 .st{font-size:16px;color:var(--mu)}.linha.off .st{color:var(--off)}
.l2{font-size:17px;margin-top:2px}.l3{font-size:16px;margin-top:2px}
.tag{display:inline-block;font-size:13px;font-weight:700;padding:1px 6px;border-radius:6px;border:1px solid var(--al);color:var(--al)}
table{width:100%;border-collapse:collapse;font-size:16px}th{text-align:left;font-size:13px;color:var(--mu);font-weight:600;text-transform:uppercase;letter-spacing:.03em;padding:4px 6px 4px 0}
td{padding:7px 6px 7px 0;border-top:1px solid var(--li)}td+td,th+th{text-align:right}
</style></head><body>
<header><h1>PCs agora</h1><p>Hoje: ${hoje.tarefas} tarefas · US$ ${Number(hoje.custo || 0).toFixed(2)}${pct} · atualiza a cada 30 s</p>${d.madrugada ? '<p class="madr">' + esc(d.madrugada) + '</p>' : ''}${mud}</header>
${corpo}
</body></html>`;
}

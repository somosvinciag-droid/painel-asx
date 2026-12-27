// Conector do PC — o Claude (também por voz) manda tarefas para os computadores do Leonardo.
//
// Mesmo Worker e mesmo Durable Object do carro, mas tudo do PC fica em chaves "pc*".
// Vários PCs: cada um tem id, nome do Windows (hostname), apelido ("PC do Leonardo") e um deles é o PRINCIPAL
// (vai para ele quando o pedido não diz qual PC).
//  - /pc/registrar   o agente do PC pede um código de 6 dígitos (primeira vez ou chave nova).
//  - /pc/pedidos     o agente busca tarefas (espera até 20 s) e manda o estado do PC.
//  - /pc/andamento   o agente manda o que está fazendo (uma linha por vez).
//  - /pc/resultado   o agente manda o fim da tarefa (resposta, pergunta ou erro).
//  - ferramentas MCP (no mesmo link do conector do Claude): ligar_pc, estado_pc, ajustar_pc, tarefa_no_pc,
//    ver_tarefa_pc, responder_tarefa_pc, cancelar_tarefa_pc, listar_tarefas_pc, perguntas_pc, gasto_pc.
//
// Segurança:
//  - O PC só passa a valer depois que o código de 6 dígitos é conferido pelo próprio conector (ligar_pc).
//    Quem não tem o link do conector não consegue ligar um PC.
//  - Aqui fica só o sha256 da chave de cada PC. O PC fala só por HTTPS, de dentro para fora (sem porta aberta).
//  - As regras do que o Claude do PC pode fazer ficam no agente (não apagar, não instalar, perguntar antes).

const PC_ONLINE_MS = 75 * 1000;
const PC_ESPERA_MS = 20 * 1000;
const PC_ESPERA_FERRAMENTA_MS = 22 * 1000;
const PC_CODIGO_MS = 15 * 60 * 1000;
const PC_MAX_TAREFAS = 60;
const LISTA_MAX = 1.6e6;   // 24/12: bytes da lista de tarefas (o teto de uma chave é 2 MB)
// Texto com emoji, travessão ou aspas curvas ocupa 2 bytes por letra na gravação.
const pesoGuardado = t => { const s = JSON.stringify(t) || ''; return s.length * (/[^\x00-\xff]/.test(s) ? 2 : 1); };
const PC_MAX_LINHAS = 40;
const PC_MAX_PCS = 6;
// Trava de tela: num mesmo PC só UMA tarefa que usa tela/mouse/teclado/navegador roda por vez; as outras esperam.
// Tarefa de tela sem NENHUM sinal há este tempo = considerada morta e solta a tela. Maior que o limite de 45 min
// de cada tarefa no agente: tarefa viva e calada (render longo) não perde a tela. O agente 1.7.0+ manda os ids
// das tarefas que tem a cada busca (sinal de vida); tarefa que ele diz que não tem mais é resolvida em minutos.
const PC_TELA_MORTA_MS = 50 * 60 * 1000;
const PC_REENTREGAR_MS = 90 * 1000;        // entregue há mais que isso e o PC diz que não tem: manda de novo
const PC_REENTREGAS = 3, PC_REENTREGAS_NET = 12;   // 27/12: internet ruim perdia 3 entregas seguidas em 6 min e a tarefa morria; vale no pedido de só leitura e no de arquivos sem cliente, dinheiro nem publicação; o resto, e o que já tem entrega pronta esperando, continua em 3
const PC_PERDIDA_MS = 3 * 60 * 1000;       // rodando e o PC diz que não tem há mais que isso: erro (não segura a tela)
const PC_GUARDADA_MS = 6 * 60 * 60 * 1000; // tarefa guardada com o PC desligado vale 6 h
const ABERTAS = ['fila', 'rodando', 'pergunta'];
const PC_ESPERA_VER_MS = 45 * 1000;        // ver_tarefa_pc segura até 45 s esperando o fim (menos conferidas)
const PC_REAPROVEITAR_MS = 12 * 60 * 60 * 1000;
const PESOS = ['leve', 'normal', 'forte'];
// 18/12 (27X): "novidades" nas respostas de tarefa_no_pc, ver_tarefa_pc, perguntas_pc e estado_pc (o que terminou
// desde a última chamada; no máximo 5; olha no máximo 12 h para trás).
export const NOVIDADES = { ligado: true, MAX: 5, JANELA_MS: 12 * 3600e3, FERRAMENTAS: ['tarefa_no_pc', 'ver_tarefa_pc', 'perguntas_pc', 'estado_pc'] };
const PC_AVISO_REPETIDO_MS = 10 * 60 * 1000;   // 18/12: mesmo aviso (título + texto) não sai 2 vezes em 10 min
// 18/12 (muita notificação): os avisos de UMA tarefa saem com o mesmo sequence_id do ntfy ('pc-' + id), e o celular
// mostra só o último estado de cada tarefa. false = cada aviso sai separado, como antes.
// Para desligar: NTFY_SEQ.ligado = false (objeto para os testes poderem trocar).
export const NTFY_SEQ = { ligado: true };
// 23/12 (noite): tarefa na fila porque a RAM do PC passou do teto (o agente segura acima de 85%).
// 23/12 (noite): o que as ferramentas devolvem é relido pela conversa inteira a cada resposta dela. estado_pc trazia o
// texto todo das perguntas de dias atrás, gasto_pc umas 190 linhas de "de onde", listar 1500 letras por tarefa pronta.
// Curto: só o que se usa. O resto vem com completo = true (listar), tudo = true (gasto_pc), ver_tarefa_pc ou perguntas_pc.
export const CURTAS = { ligado: true, PERG_H: 24, GRUPOS: 15, RESPOSTA: 500, PEDIDO: 1000 };
// 23/12 (noite): a lista guarda só as últimas 60 tarefas (umas 8 h de serviço). O resultado que saía dela sumia, e a conversa
// que voltava pelo id recebia "Não achei essa tarefa" e mandava fazer tudo de novo. Agora fica guardado 7 dias.
export const ARQUIVO = { ligado: true, DIAS: 7, MAX: 1500, CHAVE: 'pcArq' };
// 23/12: a que passou do tempo normal dizia "falta ~1 min" até o fim (8 min seguidos numa delas). Agora diz que passou.
export const PASSOU = { ligado: true, FOLGA_MIN: 1.5 };
export const MEMORIA = { ligado: true, PCT: 85, DEPOIS_MS: 45e3 };
// Só letras, números, - e _ (até 64, regra do ntfy).
export function seqNtfy(chave) {
  const s = String(chave == null ? '' : chave).replace(/[^A-Za-z0-9_-]/g, '').slice(0, 61);
  return s ? 'pc-' + s : '';
}
// 18/12: responder pergunta com 1 toque no aviso do celular (botões do ntfy). false = desliga (o aviso volta a ser
// só texto e a rota /pc/toque não faz nada).
const TOQUE = true;
const TOQUE_MS = 2 * 60 * 60 * 1000;            // cada botão vale 2 h e uma vez só
const TOQUE_MAX_OPCAO = 40;                     // opção mais longa que isso não vira botão
const TOQUE_USADO = 'Essa resposta já foi usada ou venceu. Responda pelo Claude.';
// 31AQ: botão "Deixar pra lá" na pergunta que já ganha botões (só com 2 opções: o ntfy aceita no máximo 3 botões e
// trocar a 3ª opção tiraria uma resposta). Encerra como o encerramento das 24 h (o feito fica, lembretes param).
// Pergunta com dinheiro não ganha (nem os outros botões). Desligar: DEIXAR.ligado = false.
export const DEIXAR = { ligado: true, ROTULO: 'Deixar pra lá' };
// Pergunta (ou opção) que fala disto nunca ganha botão: a resposta é do Leonardo, pensando, pelo Claude.
const TOQUE_PERIGO = /\bpag(ar|o|a|as|ue\w*|ou|amos|amento\w*|ando)\b|\bcompr\w*|\bpublic\w*|\bpost(ar|e|o|a|ad\w*)\b|\bapag\w*|\bexclu\w*|\bdelet\w*|\bremov\w*|(envi|mand)\w* (a |uma |as |essa |esta )?(mensage|msg|whats|e-?mail|resposta)|(mensage\w*|whats\w*|e-?mail|respond\w*|direct)[^.\n]{0,40}\bclientes?\b|aceit\w* (os |as )?(termo|condic|polit)|\btermos\b|\bsenha|\bcodigo|\bcartao|\bassin\w*/;

import { PORTA, endereco, filaDeCodigos } from './porta.js';
import { fichas, acharFicha, citados, deOutros, textoFicha, ferramentaFicha, semAcento as semAcentoF } from './fichas.js';
import { MISTURA, mudaCoisaDeCliente, clientesCitados, erroMistura, erroVarios, LINHA_SEM_CLIENTE, AVISO_SEM_CLIENTE } from './mistura.js';   // 25/12
export { MISTURA };
import { REVISOR, maxRevisoes, precisaRevisar, textoRevisao, textoCorrecao, lerRevisao } from './revisor.js';
import { salvarCorrecao, salvarNaQueda } from './revisao_salva.js';   // 24/12: a correção não apaga o relatório
import { juntarVolta, semAntes } from './volta_junta.js';   // 24/12: a volta "terminou?" não apaga a entrega
import { CONSERTOS, semPerder, TITULO_ANTES, perguntaFalsa, semAbaSoDela, classificar, conferirMapa, ehVideo, ehUrgente, vigiar, dadosPainel, painelHtml, limiteTravou, curto, idade, diaBR, LIMITE_MAX_MIN, soLeitura, VIGIA, esperandoVaga, filaVaga, pcCheio, REGRAS_TELA, temDinheiro, lerPergunta, pareceEsperando, oqueEsperava, textoVoltar, textoEmpurrao, semPassoDesdeEmpurrao, RECEITAS, chaveReceita, lerComoFiz, receitaSegura, textoReceitas, citaConhecido, PROBLEMAS, PROBLEMAS_DIAS, PROBLEMAS_MAX, chaveProblema, resumoProblemas, LOGINS, LOGINS_DESLOGADO_MS, LOGINS_OK_OUTRO_MS, LOGINS_MAX, pareceDeslogado, chaveDoDeslogado, LOGIN_LUGAR, nomeLogin, horaMin, dataHora, LINHA_DESLOGADO, LENTAS, chaveLenta, ondeLenta, metaLenta, resumoLentas, costumaLevar, LIMITE_REAL, limiteReal, chaveLimite, ABAS, castigoAba, LIBERADO, abasN, soNavegador, chaveAba, grupoAba, textoAba, OUTRO_PC, pcDele, CONTINUACAO, continuacaoParada, continuacaoDesde, pedeAcao, encerrarPergunta, ESPERA_USO, falaDeEsperaUso, SEM_PERGUNTAR, pedeSemPerguntar, soContinuar, soEspera, SILENCIO, deMadrugada, tocaDeNoite, DISCO, lerDisco, numDisco, gbTexto, linhaDisco, tirarLinhaDisco, DISCO_LINHA_INI, costumaReal, contarMadrugada, BOM_DIA, PC_DONO, PAINEL } from './esteira.js';
// 22/12: as ideias que o Leonardo escolheu (cada uma com interruptor próprio). Ver ideias.js.
import { ParteIdeias, IDEIAS, PASSO, CEDO, PALPITE, SEMPRE, APOSTA, PROVA, SONHO, COLEGA, TREINO, CONTRA, MUDOU, METODOS, comDinheiroOuPublica, podeRepetir, textoPasso, textoProva, foiRuim, sinaisDe, VERSAO_IDEIAS } from './ideias.js';
// 23/12: trava do valor atual nos pedidos que mudam lance, verba ou campanha. Ver trava.js.
import { TRAVA, conferirTrava } from './trava.js';
// 24/12 (S5): senha, código, chave, cartão e link com chave não saem no celular, no painel, nas listas nem no arquivo.
import { TAPAR, tapar, taparTudo } from './tapar.js';
// 24/12: comandos diretos (sem IA) e as figuras que voltam deles. Ver comando.js.
import { COMANDO, ParteComando, ehComando, lerComando } from './comando.js';
import { ParteComandoGuia, entender as entenderComando } from './comando_guia.js';   // 24/12 (S1): comando mal escrito ou que o PC não sabe responde já, sem tarefa
import { TIPO, SOLTO, textoSolto, BASE, trabalhoDe, continuaDe, limitePesada, anotacao, prever, textoPrevisao } from './tipo.js';
import { LIMITE_CERTO, limiteCerto } from './limite.js';
export { LIMITE_CERTO };
// 24/12: volta extra só quando pode mudar a resposta; pergunta sem motivo fecha com a prova; resposta de fato não se pergunta 2 vezes.
import { VOLTAS, porQueNaoInsistir, soOlhou, separarItens, lerParecer, corrigidaServe, custoDaRodada, abrirVolta, anotarVolta, textoVoltas, TEXTO_MARCAS, TEXTO_UMA_VOLTA, linhaHora, somarNaTarefa, contaTarefa } from './voltas.js';
// 24/12: bloqueio de verdade não se insiste, diz quem resolve e avisa o próximo pedido. Ver bloqueio.js.
import { BLOQUEIO, parouNoBloqueio, textoInsistir, marcarParada, anotarBloqueio, avisoBloqueio, tirarAviso } from './bloqueio.js';
// 24/12: PC que cai, volta ou manda o fim duas vezes: nada preso nem feito duas vezes. Ver sem_dono.js.
import { SEM_DONO, faltaSinal, orfa, itemDeNovo, soAbertas, cancelarDeNovo, fimRepetido, comecaAgora } from './sem_dono.js';
export { SEM_DONO };
import { MAGRO, enxugar, magraDaLista, listaMagra, listaCurta } from './magro.js';
export { MAGRO };
import { PERG_VELHA, JA_DISSE, motivoAcabou, fatoRespondido, guardarFato, linhaJaDisse } from './perguntas.js';
import { LOGIN_PC, METODOS_LOGIN_PC } from './login_pc.js';   // 26/12: login do Claude em cada PC
import { AVISO_CERTO, mandarCerto, passada, relogioParado, saudeVigia } from './aviso_certo.js';   // S5: aviso não se perde; vigia do vigia
export { AVISO_CERTO, LOGIN_PC };
import { FILA_MEMORIA, motivoMemoria, vigiarMemoria } from './fila_memoria.js';   // 25/12: fila parada com a memória cheia
export { FILA_MEMORIA };   // a conferência dos interruptores acha o objeto por aqui

function hora(ms) {
  if (!ms) return 'nunca';
  return new Date(ms).toLocaleString('pt-BR', { timeZone: 'America/Sao_Paulo' });
}

function semAcento(x) {
  return String(x || '').normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().trim();
}

// 18/12 (reclamação: "não dá" fácil demais): regra dele = nenhum "não dá" sem tentar 3 caminhos.
// DESISTIU: resposta que entrega os pontos. DO_LEONARDO: parada legítima que é dele (não adianta insistir).
const DESISTIU = /\bnao (consegui\w*|encontr(ei|amos|ou|ado|ada|ados|adas)\b|achei|localizei|foi possivel|e possivel|da\b|deu\b|tenho acesso|tem acesso|existe)|\bimpossivel\b|\bsem acesso\b/;
const DO_LEONARDO = /senha|\bsms\b|\b2fa\b|dois fatores|duas etapas|captcha|nao sou um robo|pagamento|\bcartao|\bpagar\b|aceit\w* (os |as )?termos|termos de (uso|servico)|criar (uma )?conta|criacao de conta|\bcodigo (de )?(verificacao|seguranca|confirmacao|autenticacao|acesso|login|enviado|que (chegou|foi enviado))|\bcodigo (por|via|no|do|pelo) (sms|e-?mail|celular|whatsapp|app|aplicativo)/;
import { esperaDeFora, oqueEspera } from './situacao.js';   // 24/12: "em análise" em relatório é resposta, não espera
export function desistiu(resposta) { const r = semAcento(resposta); return DESISTIU.test(r) && !DO_LEONARDO.test(r); }
const TEXTO_INTEIRA = 'A sua próxima resposta SUBSTITUI a anterior: entregue de novo a resposta inteira, com todos os itens e números do pedido, já corrigida. Seja direto.';
const TEXTO_INSISTIR = 'Antes de dizer que não dá: tente mais 2 caminhos DIFERENTES dos que já tentou (ex.: outro menu, a busca, outra pasta, ' +
  'outro perfil do navegador já logado, outro jeito de chegar no mesmo lugar). Não faça nada que precise de senha, código, pagamento ou aceitar ' +
  'termos: isso é do Leonardo. Se ainda assim não der, termine listando os 3 caminhos que tentou e o que precisa do Leonardo. ' + TEXTO_INTEIRA;
// Revisor R (R9): "não achei, onde está?" vinha como pergunta direto para ele. Agora procura sozinho antes (1 vez).
const TEXTO_INSISTIR_PERGUNTA = 'Antes de perguntar ao Leonardo, procure sozinho: ficha do cliente, pastas do cliente, histórico de tarefas e os 3 ' +
  'caminhos diferentes. Só pergunte se os 3 falharem, dizendo o que tentou. Não publique, apague, pague, envie nem troque nada sem o Leonardo.';
// 28Z (18/12, ~14 reclamações): "conta restrita", "não existe", "não encontrei" afirmados errado. Feita com conclusão
// negativa (ou alerta grave) sem prova de que conferiu de mais de um jeito → UMA continuação pedindo para conferir.
// CONFERIR_NEGATIVO.ligado = false desliga; sem_conferir = true na tarefa também.
export const CONFERIR_NEGATIVO = { ligado: true, CABECA: 400 };
const NEGATIVO = /\bnao (encontr\w*|achei|achou|achamos|localiz\w*|exist\w*|tem\b|ha\b|aparec\w*|consta\w*|esta (aparecendo|disponivel|la))|\bnenhum\w*|\binexistente|\b(restrit|bloquead|desativad|suspens|reprovad|banid|desabilitad)[ao]s?\b|\bsem (acesso|permiss)/;
// "nenhum erro", "não encontrei nenhum problema", "sem falhas", "não há pendências" = negativo BOM (não confere).
const NEGATIVO_BOM = /\b(nenhum|nenhuma|sem|nao (ha|tem|encontrei|achei|houve|teve|deu|apareceu|aparece|vi|existe|existem)( (nenhum|nenhuma|qualquer))?) (\w+ )?(erros?|problemas?|falhas?|pendencias?|bugs?|alertas?|avisos?|reclamac\w+|restric\w+|bloqueios?|divergenc\w+|inconsistenc\w+|conflitos?|duplicad\w+|duplicidades?|mistura)\b/g;
// Revisor AD: resultado de rotina também é negativo BOM: "não tem pedidos novos", "nenhuma mensagem nova", "nada pendente",
// "nenhum anúncio reprovado" (o alerta negado). "Não tem acesso", "não encontrei a campanha", "não existe" continuam conferindo.
const NEGATIVO_ROTINA = /\b(nenhum\w*|nao (tem|ha|houve|teve|chegou|chegaram|apareceu|apareceram|entrou|entraram)( (nenhum\w*|mais))?) ((?!acesso\b|permiss)\w+ ){0,2}(nov[oa]s?|pendentes?|(reprovad|restrit|bloquead|suspens|desativad|banid|desabilitad)[ao]s?)\b|\b(nao (tem|ha|houve|ficou|existe) (mais )?)?nada (de |a |para )?(novo|pendente|errado|fazer|faltando)\b/g;
const PROVA_CONFERIU = /\bprint|captura de tela|screenshot|\b(conferi|procurei|busquei|pesquisei|olhei|verifiquei|chequei|tentei) (tambem|de novo|novamente|em|no|na|nos|nas|pel[oa]s?|por|outr)|recarreguei|\bde (2|3|dois|tres|outros? \w+) (jeitos|caminhos|formas|maneiras)|\bem (2|3|dois|tres) (lugares|telas|abas)|\b1\)[^\n]{0,200}\b2\)/;
export function negativoSemProva(resposta) {
  const r = semAcento(String(resposta || '').split(/\n\s*COMO FIZ:/i)[0]);
  const cabeca = r.slice(0, CONFERIR_NEGATIVO.CABECA).replace(NEGATIVO_BOM, ' ').replace(NEGATIVO_ROTINA, ' ');
  return NEGATIVO.test(cabeca) && !PROVA_CONFERIU.test(r);
}
const TEXTO_CONFERIR = 'Antes de concluir, confira de outros 2 jeitos (outra busca, outra tela, recarregar) e diga onde olhou; se confirmar, ' +
  'mande print como prova. Não publique, apague, pague, envie nem troque nada. ' + TEXTO_INTEIRA;
// 31AP (18/12, "confirme pra mim com print"): tarefa de tela que mexeu em algo e voltou feita sem citar print/captura
// nem .png/.jpg → UMA continuação leve pedindo o print (sem mudar nada). Desligar: PRINT_PROVA.ligado = false;
// sem_print = true na tarefa também.
export const PRINT_PROVA = { ligado: true, LIMITE_MIN: 8, ABA: true };
// 19/12 (modo abas): tarefa que roda numa aba não pode tirar print da tela (o conector 1.13.0 recusa as ferramentas de
// tela): o pedido de print vira foto da PRÓPRIA aba pelo Playwriter. Desligar: PRINT_PROVA.ABA = false (texto antigo).
const TEXTO_PRINT_ABA = 'Tire uma foto só da SUA aba pelo Playwriter (state.page.screenshot, sem mouse e sem print da tela) que mostra o ' +
  'resultado, sem mudar nada, e diga onde salvou. Não publique, pague, apague, envie nem troque nada. Seja direto.';
export function textoPrint(t) { return PRINT_PROVA.ABA !== false && t && t.aba ? TEXTO_PRINT_ABA : TEXTO_PRINT; }
const TEXTO_PRINT = 'Tire um print da tela que mostra o resultado (sem mudar nada) e diga onde salvou. Não publique, pague, apague, envie nem troque nada. Seja direto.';
const TEM_PRINT = /\bprints?\b|\bprintei\b|captura|screenshot|\.(png|jpe?g)\b/;
const MEXEU = /\b(mudei|alterei|configurei|criei|subi|publiquei|pausei|ativei|desativei|editei|salvei|troquei|cadastrei|agendei|preenchi|apaguei|exclui|instalei|atualizei|ajustei|renomeei|removi|adicionei)\b/;
const NAO_MUDOU = /\bnao (mudei|alterei|mexi|troquei|editei|salvei|publiquei|fiz|precisei mudar|foi preciso mudar)( em)? nada|\bnada (foi |precisou ser )?(mudado|alterado|mexido|editado)|\bsem (mudar|alterar|mexer)( em)? nada|\bnenhuma (mudanca|alteracao)|\bja esta(va)? (assim|certo|configurad|ativ|pausad|publicad)/;
export function semPrintDoQueMexeu(resposta, arquivos) {
  const r = semAcento(resposta);
  return !TEM_PRINT.test(r + '\n' + semAcento((arquivos || []).join('\n'))) && !NAO_MUDOU.test(r);
}
// 32AS (18/12, economia de crédito): teto de voltas automáticas por tarefa (as continuações que o servidor manda sem o
// Leonardo pedir). Cada mecanismo é "uma vez", mas somados davam 6+. Contam: retentar, empurrão, insistir (e o "não
// achei" da pergunta), conferir negativo, print cobrado, continuação pelo limite e cada volta sozinha. NÃO contam a
// revisão (limite próprio), dar a vez na tela (só devolve a tela) e o que o Leonardo pede (responder, pc_confirmado).
// Ordem quando o teto está perto: 1) conferir negativo e insistir (não afirmar errado) e 2) retentar, limite, empurrão
// e volta sozinha (terminar o trabalho) vão até a última volta; 3) print cobrado (só prova de algo já feito) não usa
// a última (RESERVA). Passou do teto: entrega como está com a nota "parei de tentar sozinho depois de N voltas".
// Desligar: AUTO.ligado = false (igual a antes, nem conta).
// 32AY (painel: "tela: 1 tarefa, trabalho 20 min, espera 454,9 min"): tarefa que virava pergunta sem passo antes (sem
// "comecou") só ganhava o começo depois da resposta, e o tempo parado na pergunta entrava na ESPERA da tela (contado 2
// vezes, junto do "esperando você"). Agora, ao virar pergunta (ou na resposta, para as de antes sem pergDesde), o
// começo fica na entrega ao PC (ou na hora da pergunta). Espera = só fila da tela/vez. Desligar: CRONO.PERGUNTA_FORA = false.
export const CRONO = { PERGUNTA_FORA: true, USO_FORA: true };
const comecoAte = (t, ate) => (t.entregue && t.entregue >= (t.criado || 0) && t.entregue <= ate ? t.entregue : ate);
export const AUTO = { ligado: true, MAX: 3, RESERVA: 1, PRIORIDADE: { conferir: 1, insistir: 1, retentar: 2, limite: 2, empurrao: 2, voltar: 2, print: 3, passo: 1, prova: 2 } };
export function autoPode(t, tipo) {
  if (!AUTO.ligado) return true;
  const teto = AUTO.MAX - ((AUTO.PRIORIDADE[tipo] || 2) >= 3 ? AUTO.RESERVA : 0);
  return (t.voltasAuto || 0) < teto;
}
function contarAuto(t) { if (AUTO.ligado) t.voltasAuto = (t.voltasAuto || 0) + 1; }
// Revisor AW: a volta do print (31AP) acabou sem a entrega de antes ir para a resposta (cancelada por ele, PC caiu,
// venceu): a entrega de verdade volta para a resposta (com a nota) e antesPrint sai do armazenamento.
function soltarPrint(t, nota = 'Não veio o print: ') {
  if (t.antesPrint === undefined) return;
  t.resposta = (t.antesPrint + '\n\n' + nota + curto(t.resposta, 500)).slice(0, 20000);
  delete t.antesPrint;
}
// 33BB (revisor de 32AW): volta automática (conferir, insistir, volta "aguardando", print) que NÃO chega ao PC (3
// tentativas ou venceu guardada) com uma entrega feita antes: fecha feita com essa entrega e a LINHA, em vez do erro
// "Mande de novo" (que fazia repetir a ação: publicar/mandar duas vezes). Sem entrega antes: erro como sempre. PC caiu no
// meio da volta: segue erro, com a entrega de antes junto. antesVolta = a entrega guardada ao mandar a volta (sai em
// qualquer resultado). Desligar: VOLTA_PERDIDA.ligado = false.
// Revisor BS (noite inteira): a volta que bate o limite do tipo, dá erro passageiro, é empurrada, dá a vez ou pergunta
// "onde está" e segue sozinha de novo levava embora a entrega de antes (só a primeira volta a guardava): se essa nova
// continuação não chegasse ao PC, voltava o erro "Mande de novo" (risco de subir o anúncio 2 vezes). Agora a nova volta
// herda a entrega guardada. Desligar: VOLTA_PERDIDA.HERDA = false.
export const VOLTA_PERDIDA = { ligado: true, LINHA: 'A conferência automática não chegou ao PC; a entrega acima é a de antes.', HERDA: true };
// 33BT ("?" e "o que aconteceu?"): o aviso de pronta/erro no celular mostrava os primeiros 160 caracteres crus da
// resposta: "## Relatório | Campanha | Gasto |", "**Pronto!**", palavra cortada ao meio. Ele não entendia e ia cobrar
// o chat. Agora o aviso (e as novidades do chat) mostram a conclusão limpa: sem marcas de markdown, sem linha de
// tabela/separador, sem "Pronto!"/"Resumo:" sozinhos na frente, sem o COMO FIZ, cortada no fim de uma palavra.
// Não muda a resposta guardada nem o que vai ao chat em ver_tarefa_pc. Desligar: AVISO_LIMPO.ligado = false.
export const AVISO_LIMPO = { ligado: true, MAX: 160, PEDIDO: 80 };
const ENCHIMENTO = /^(pronto|feito|ok|certo|tudo certo|tudo pronto|concluid[oa]|finalizad[oa]|perfeito|beleza|tarefa (concluida|feita|finalizada|pronta)|resumo|resultado|o que (eu )?fiz|segue( o resumo)?|aqui esta( o resumo)?)[\s.!:,;-]*$/;
export function cortarPalavra(x, n) {
  const s = String(x || '').replace(/\s+/g, ' ').trim();
  if (s.length <= n) return s;
  let c = s.slice(0, n - 1);
  const esp = c.lastIndexOf(' ');
  if (esp >= n * 0.6) c = c.slice(0, esp);
  return (c.replace(/[\s·,;:—–-]+$/, '') || c) + '…';   // Revisor BV: palavra só de "-" não vira só "…"
}
export function limparAviso(resposta, n = AVISO_LIMPO.MAX) {
  const linhas = [];
  // Revisor BV: as 3 regex daqui eram lentas com resposta grande (linha de 20 mil "-": minutos; 20 mil "[" ou quebras de
  // linha: ~0,4 s). Agora todas andam uma vez só pelo texto.
  const todo = String(resposta || ''), cf = todo.search(/^[ \t]*COMO FIZ:/im);
  for (let l of (cf > 0 ? todo.slice(0, cf) : todo).split('\n')) {
    l = l.trim();
    if (!l || /^```/.test(l) || (/^[\s:|-]+$/.test(l) && l.includes('---')) || /^[-=*_]{3,}$/.test(l)) continue;   // tabela/separador
    if (/^\|.*\|$/.test(l)) l = l.slice(1, -1).split('|').map(c => c.trim()).filter(Boolean).join(' · ');   // linha de tabela
    l = l.replace(/^#{1,6}\s+/, '').replace(/^>\s*/, '').replace(/^[-*•+]\s+/, '').replace(/\[([^\][]+)\]\([^()]*\)/g, '$1')
      .replace(/\*\*|__|`/g, '').replace(/(^|\s)\*(\S[^*]*\S|\S)\*(?=\s|[.,;:!?]|$)/g, '$1$2').trim();
    if (l) linhas.push(l);
  }
  const uteis = linhas.filter(l => !ENCHIMENTO.test(semAcento(l)));
  const usar = uteis.length ? uteis : linhas;
  let s = '';
  for (const l of usar) s += (s ? (/[.!?:;…]$/.test(s) ? ' ' : ' · ') : '') + l;
  // Revisor BV: só separador/cerca/COMO FIZ (nada sobrou) não vira aviso vazio: mostra o texto como veio.
  if (!s.replace(/[\s·•*_|:=-]+/g, '')) s = todo.replace(/\s+/g, ' ').trim();
  return cortarPalavra(s, n);
}
// 33BN (desligar um conserto exigia mudar o código e publicar de novo): ajustar_pc { interruptor: "NOME.campo", valor }
// muda na hora um item da LISTA BRANCA abaixo (só liga/desliga e limites numéricos desta noite, com faixa segura; nada de
// chave, URL, token ou texto). Fica numa chave só ('pcInterruptores') e é aplicado por cima das constantes no começo de
// cada rota, ferramenta, painel e vigiar(); antes de aplicar, volta ao que era o que foi mudado da vez anterior (não vaza
// entre DOs/testes). valor null ou voltar = true = volta ao padrão do código. Desligar tudo: INTERRUPTORES.ligado = false.
export const INTERRUPTORES = { ligado: true, CHAVE: 'pcInterruptores' };
const INTERR_OBJ = { SILENCIO, SEM_PERGUNTAR, AUTO, DISCO, PC_DONO, VIGIA, VOLTA_PERDIDA, CRONO, LIMITE_REAL, PRINT_PROVA, DEIXAR, OUTRO_PC,
  CONSERTOS, REVISOR, MEMORIA, PASSOU, CURTAS, ARQUIVO, LOGIN_LUGAR, ESPERA_USO, BOM_DIA, NOVIDADES, NTFY_SEQ, CONFERIR_NEGATIVO, CONTINUACAO, LENTAS, ABAS, PAINEL, RECEITAS, AVISO_LIMPO, LIBERADO,
  IDEIAS, PASSO, CEDO, PALPITE, SEMPRE, APOSTA, PROVA, SONHO, COLEGA, TREINO, CONTRA, MUDOU, METODOS, TRAVA, COMANDO, TIPO, SOLTO, VOLTAS, PERG_VELHA, JA_DISSE, PORTA, TAPAR, LIMITE_CERTO, BLOQUEIO, SEM_DONO, MISTURA, MAGRO, AVISO_CERTO, LOGIN_PC, FILA_MEMORIA };
export const INTERR_SIM = ['LOGIN_PC.ligado', 'AVISO_CERTO.ligado', 'SOLTO.ligado', 'SILENCIO.ligado', 'SILENCIO.RECENTE_SO_DELE', 'SEM_PERGUNTAR.ligado', 'SEM_PERGUNTAR.SEM_TELA', 'SEM_PERGUNTAR.ESPERA_NAO_CONTA', 'SEM_PERGUNTAR.SO_DELE_DORMINDO',
  'AUTO.ligado', 'DISCO.ligado', 'DISCO.SO_COM_CONTEXTO', 'VIGIA.ENCERRA_ANTIGA', 'VIGIA.GUARDA_SO_PERGUNTA', 'VIGIA.SO_LEITURA_PERGUNTA',
  'VIGIA.EMPURRAO', 'VIGIA.PERG_ACORDADO', 'VIGIA.PC_CHEIO', 'VIGIA.MADRUGADA_QUIETA', 'VOLTA_PERDIDA.ligado', 'CRONO.PERGUNTA_FORA', 'CRONO.USO_FORA',
  'LIMITE_REAL.ligado', 'LIMITE_REAL.VIDEO', 'LIMITE_REAL.PREVISAO', 'LIMITE_REAL.CONTINUACAO', 'PRINT_PROVA.ligado', 'PRINT_PROVA.ABA', 'DEIXAR.ligado', 'OUTRO_PC.ligado', 'REVISOR.NAO_APAGA', 'REVISOR.LIMPA_PAUSA',
  'ESPERA_USO.ligado', 'ESPERA_USO.VOLTA', 'BOM_DIA.ligado', 'NOVIDADES.ligado', 'NTFY_SEQ.ligado', 'CONFERIR_NEGATIVO.ligado', 'CONTINUACAO.ligado', 'LENTAS.ligado',
  'MEMORIA.ligado', 'PASSOU.ligado', 'CURTAS.ligado', 'ARQUIVO.ligado', 'LOGIN_LUGAR.ligado', 'CONSERTOS.CAMINHO', 'CONSERTOS.FILA', 'CONSERTOS.FALSA', 'CONSERTOS.FALSA_ANTIGA', 'CONSERTOS.NAO_PERDE', 'CONSERTOS.UMA_CONFERIDA', 'VIGIA.LEITURA_FECHA', 'REVISOR.UMA_VEZ', 'REVISOR.PRIMEIRA_PALAVRA', 'ABAS.ligado', 'PAINEL.ligado', 'RECEITAS.LIGADAS', 'AVISO_LIMPO.ligado', 'ABAS.VOLTA_TELA', 'LIBERADO.ligado',
  'IDEIAS.ligado', 'PASSO.ligado', 'CEDO.ligado', 'CEDO.AGIR', 'PALPITE.ligado', 'SEMPRE.ligado', 'APOSTA.ligado', 'PROVA.ligado', 'SONHO.ligado', 'COLEGA.ligado', 'TREINO.ligado', 'CONTRA.ligado', 'MUDOU.ligado', 'METODOS.ligado', 'TRAVA.ligado', 'TRAVA.BARRA', 'COMANDO.ligado', 'COMANDO.FIGURAS', 'COMANDO.GUIA', 'TIPO.OBJETIVO', 'TIPO.PESADA', 'TIPO.FAIXA',
  'VOLTAS.ligado', 'VOLTAS.LACUNA', 'VOLTAS.TENTOU', 'VOLTAS.PRINT', 'VOLTAS.FORMA', 'VOLTAS.UMA_VOLTA', 'VOLTAS.CONTAR', 'VOLTAS.CUSTO_SESSAO', 'VOLTAS.GASTO_CERTO', 'PERG_VELHA.ligado', 'JA_DISSE.ligado', 'PORTA.ligado', 'TAPAR.ligado', 'LIMITE_CERTO.ligado',
  'BLOQUEIO.ligado', 'BLOQUEIO.INSISTIR', 'BLOQUEIO.ITEM', 'BLOQUEIO.LINHA', 'BLOQUEIO.AVISO', 'SEM_DONO.ligado', 'MISTURA.ligado', 'MAGRO.ligado', 'MAGRO.FORMA', 'MAGRO.SENSIVEL', 'FILA_MEMORIA.ligado'];
// [mínimo, máximo, aceita fração]
// Revisor BR: fora da lista VIGIA.GUARDA (desligada, pergunta de dinheiro/campanha encerraria sozinha em 24 h) e
// PC_DONO.ligado (desligado, o PC de outra pessoa vira "dele" e ganha o botão de mandar tarefa de cliente para lá).
// DINHEIRO_MAX nunca 0 (lembrete de dinheiro some); manhã 5-10 h, noite e bom dia 18-23 h (com manhã >= noite ele
// nunca fica "acordado" e o lembrete de dinheiro não sai; o bom dia e a noite da madrugada contam com noite > manhã).
export const INTERR_NUM = { 'AUTO.MAX': [0, 10], 'AUTO.RESERVA': [0, 5], 'OUTRO_PC.MAX_POR_PC': [0, 10], 'DISCO.MIN_GB': [0, 50], 'SILENCIO.de': [0, 23],
  'SILENCIO.ate': [0, 23], 'SILENCIO.PRIORIDADE': [1, 5], 'SILENCIO.RECENTE_MIN': [0, 240], 'VIGIA.SEM_PASSO_NOVO': [10, 200], 'VIGIA.DINHEIRO_MAX': [1, 20],
  'VIGIA.PERG_MANHA': [5, 10], 'VIGIA.PERG_NOITE': [18, 23], 'VIGIA.PERG_MAX': [0, 20], 'VIGIA.RESUMO_HORA': [0, 23], 'BOM_DIA.DESDE_HORA': [18, 23],
  'BOM_DIA.LINHAS': [1, 20], 'LIMITE_REAL.FATOR': [1, 3, true], 'LIMITE_REAL.TETO_MIN': [10, 60], 'PRINT_PROVA.LIMITE_MIN': [1, 30], 'ABAS.MAX': [1, 8], 'CONSERTOS.NAVEGADOR_MIN': [0, 45], 'CONSERTOS.ARQUIVOS_MIN': [0, 45],
  'LENTAS.META_MIN': [1, 120], 'LENTAS.META_VIDEO_MIN': [1, 240], 'PAINEL.PRONTAS_MAX': [1, 20], 'NOVIDADES.MAX': [0, 20],
  'CEDO.NOTA': [0, 10, true], 'PALPITE.MIN': [2, 120], 'TREINO.MAX': [0, 4], 'TREINO.TETO_USD': [0, 5, true], 'CONTRA.MAX_DIA': [0, 60], 'CONTRA.LETRAS': [500, 8000], 'TRAVA.LEITURA_MIN': [10, 240], 'COMANDO.LIMITE_MIN': [1, 30], 'COMANDO.LIMITE_PESADO_MIN': [1, 45], 'TIPO.MIDIA_MIN': [10, 45], 'TIPO.GRANDE_MIN': [10, 45], 'BLOQUEIO.HORAS': [1, 48] };
const interrAlvo = n => { const [o, c] = n.split('.'); return [INTERR_OBJ[o], c]; };
import { FILA, textoEspera, anotarEspera, textoEsperou } from './fila_motivo.js';   // 24/12: a fila diz por quem espera
import { porqueTela } from './esteira.js';
INTERR_OBJ.FILA = FILA; INTERR_SIM.push('FILA.DIZ', 'FILA.NAVEGADOR', 'FILA.URGENTE');
INTERR_SIM.push('VOLTAS.SITUACAO');   // situacao.js
// Padrão do código (lido ao carregar o módulo, antes de qualquer mudança).
INTERR_OBJ.VENCE = VENCE; INTERR_SIM.push('VENCE.ligado');   // 25/12
export const INTERR_PADRAO = Object.fromEntries([...INTERR_SIM, ...Object.keys(INTERR_NUM)].map(n => { const [o, c] = interrAlvo(n); return [n, o[c]]; }));
const INTERR_APLICADO = new Map();   // nome -> { antes, valor } (o que este módulo mudou por último)
export function nomeInterruptor(x) { const q = String(x || '').trim().toLowerCase(); return Object.keys(INTERR_PADRAO).find(n => n.toLowerCase() === q) || null; }
const naLista = n => Object.prototype.hasOwnProperty.call(INTERR_PADRAO, n);   // Revisor BR: 'toString' guardado não passa
export function valorInterruptorOk(nome, v) {
  if (!naLista(nome)) return 'Esse nome não está na lista de interruptores.';
  if (typeof INTERR_PADRAO[nome] === 'boolean') return typeof v === 'boolean' ? null : nome + ' só aceita true ou false.';
  const f = INTERR_NUM[nome];
  if (typeof v !== 'number' || !Number.isFinite(v)) return nome + ' só aceita número.';
  if (v < f[0] || v > f[1] || (!f[2] && !Number.isInteger(v))) return nome + ' aceita ' + (f[2] ? '' : 'número inteiro ') + 'de ' + f[0] + ' a ' + f[1] + '.';
  return null;
}
export function aplicarInterruptores(salvos) {
  for (const [n, x] of INTERR_APLICADO) { const [o, c] = interrAlvo(n); if (o[c] === x.valor) o[c] = x.antes; }
  INTERR_APLICADO.clear();
  if (!INTERRUPTORES.ligado || !salvos || typeof salvos !== 'object') return [];
  const mudados = [];
  for (const [n, v] of Object.entries(salvos)) {
    if (!naLista(n) || valorInterruptorOk(n, v)) continue;   // item que saiu da lista ou valor inválido: ignora
    const [o, c] = interrAlvo(n);
    INTERR_APLICADO.set(n, { antes: o[c], valor: v });
    o[c] = v;
    mudados.push({ nome: n, valor: v, padrao: INTERR_PADRAO[n] });
  }
  return mudados;
}
function guardarAntes(t, herda) {
  if (VOLTA_PERDIDA.ligado && t.estado === 'feita') t.antesVolta = String(t.resposta || '').slice(0, 19000);
  else if (VOLTA_PERDIDA.ligado && VOLTA_PERDIDA.HERDA !== false && herda !== undefined) t.antesVolta = herda;   // Revisor BS
}
function fecharComAntes(t) {
  const antes = t.antesPrint !== undefined ? t.antesPrint : t.antesVolta;
  if (!VOLTA_PERDIDA.ligado || antes === undefined) return false;
  t.estado = 'feita'; delete t.voltar;
  t.resposta = (antes + '\n\n' + VOLTA_PERDIDA.LINHA).slice(0, 20000);
  t.progresso = (t.progresso || []).concat(VOLTA_PERDIDA.LINHA).slice(-PC_MAX_LINHAS);
  delete t.antesPrint; delete t.antesVolta;
  return true;
}
function soltarAntes(t) {
  soltarPrint(t);
  if (t.antesVolta === undefined) return;
  if (VOLTA_PERDIDA.ligado) t.resposta = (t.antesVolta + '\n\nA conferência automática parou: ' + curto(t.resposta, 500)).slice(0, 20000);
  delete t.antesVolta;
}
// 33BB: a espera por ele largar o mouse (32AV) vai para a espera do cronômetro (pcTempos), não para o trabalho. Conta
// do aviso/linha de espera até a próxima linha de andamento (ou o resultado); só a parte depois do começo (antes do
// começo já é espera). Desligar: CRONO.USO_FORA = false.
function fecharUso(t, agora) {
  if (!t.usoDesde) return;
  t.usoMs = (t.usoMs || 0) + Math.max(0, agora - Math.max(t.usoDesde, t.comecou || agora));
  delete t.usoDesde;
}
const linhaT = (t, x) => { t.progresso = (t.progresso || []).concat(x).slice(-PC_MAX_LINHAS); };
const notaTeto = n => 'Parei de tentar sozinho depois de ' + n + ' voltas.';
// Revisor V (V1): em pergunta, insistir SÓ quando é "onde está / qual pasta / qual arquivo / qual link / em que lugar";
// nunca em pergunta que pede licença para mexer, com opções Sim/Não, nem em tarefa urgente.
const PERG_ONDE = /\bonde (esta|estao|fica|ficam|ele|ela|eles|elas|encontro|acho|salv|guard)|\b(qual|quais|em qual|em que|que) (a |o )?(pasta|pastas|arquivo|arquivos|link|links|lugar|caminho|diretorio)\b|\bem que lugar\b/;
const PERG_LICENCA = /\bposso\b|quer que eu|\bdevo\b|\btroc|substitu|sobrescrev|cancel|\bpaus|desativ|\bativ|\bpix\b|\bpost|\bsub[io]|lixeira|exclu|apag|\benvi|\bmand/;
const PERG_SIM_NAO = /\d\s*[).:-]\s*sim\b|\bsim\s*(\/|ou)\s*nao\b/;
// Pergunta que é escolha dele (aprovar, gosto, qual prefere) não insiste, mesmo com "não achei".
const ESCOLHA_DELE = /aprov|autoriz|\bprefer|\bgost|escolh|\bdecid|qual (voce|o leonardo) quer|\bpermiss|\blibera/;
// 18/12: erro passageiro (rede, timeout, 429, 5xx, sobrecarga) → o servidor tenta de novo UMA vez sozinho, sem avisar.
// NAO_RETENTAR: erro que é dele ou não passa sozinho (login, senha, permissão, saldo, pagamento, cartão, bloqueio).
const PASSAGEIRO = /\btime ?out\b|timed out|\betimedout\b|tempo (esgotado|limite excedido)|\b429\b|too many requests|rate.?limit|limite de (taxa|requisic)|\b(http|status|erro|error|code|codigo)\s*:?\s*5\d\d\b|\b5\d\d\s+(internal|bad gateway|service unavailable|gateway timeout|overloaded)|internal server error|bad gateway|service unavailable|gateway timeout|overloaded|sobrecarregad|econnreset|econnrefused|econnaborted|enotfound|eai_again|socket hang up|connection (reset|refused|closed|aborted)|conexao (caiu|perdida|interrompida|recusada)|temporari\w* (unavailable|indisponivel)|queda de (rede|internet|conexao)|sem internet|network error|erro de rede|fetch failed|tente (novamente|de novo)|try again/;
const NAO_RETENTAR = /login|logad|\bsenha|password|permiss|unauthori[sz]ed|nao autorizad|forbidden|\b40[13]\b|credencia|credential|\bsaldo|credit balance|creditos?\b|billing|\bquota\b|\bcota\b|pagamento|payment|\bcartao|\bcard\b|bloquead|blocked|banid|suspens/;
export function passageiro(resposta) { const r = semAcento(resposta); return PASSAGEIRO.test(r) && !NAO_RETENTAR.test(r); }
function textoRetentar(resposta) {
  const r = String(resposta || '').replace(/\s+/g, ' ').trim();
  return 'Deu um erro passageiro (' + (r.length > 120 ? r.slice(0, 120) + '…' : r || 'sem detalhe') + '). Tente de novo de onde parou. Seja direto.';
}
// 18/12: chave curta do anti-duplicado (dois hashes de 32 bits; não precisa ser criptográfico).
function resumoCurto(x) {
  let a = 0x811c9dc5, b = 0x9747b28c;
  for (let i = 0; i < x.length; i++) { const c = x.charCodeAt(i); a = Math.imul(a ^ c, 16777619); b = Math.imul(b ^ c, 2246822507) + (b >>> 13); }
  return (a >>> 0).toString(36) + (b >>> 0).toString(36);
}
async function hashToque(token) {
  const d = await crypto.subtle.digest('SHA-256', new TextEncoder().encode('pc-toque:' + token));
  return Array.from(new Uint8Array(d), x => x.toString(16).padStart(2, '0')).join('');
}

// 28Y: a ficha prende o cliente a um PC quando tem o campo pc ou o texto cita um PC ("PC Gabriela", "PC do Leonardo",
// ou o nome do Windows com número). Na dúvida, prende (sem botão de mudar de PC).
function fichaPrendePc(f, pcs) {
  if (!f) return true;
  if (f.pc) return true;
  const txt = semAcento(f.texto || '');
  const esc = w => w.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  return pcs.some(p => {
    const nome = semAcento(p.nome);
    if (/\d/.test(nome) && nome.length >= 4 && txt.includes(nome)) return true;
    const ws = (semAcento(p.apelido) + ' ' + nome).split(/\s+/).filter(w => w.length >= 4 && !['computador', 'notebook'].includes(w));
    return ws.some(w => new RegExp('\\bpc (do |da |de )?' + esc(w) + '\\b').test(txt));
  });
}

export class ParteDoPC {
  constructor(central) {
    this.c = central;              // o Durable Object (storage, sha256, json…)
    this.esperandoPedido = {};     // id do PC -> pedidos do agente parados esperando tarefa
    this.esperandoFim = {};        // id da tarefa -> funções que querem saber quando mudar
  }

  get s() { return this.c.ctx.storage; }

  // 33BN: aplica os interruptores guardados por cima das constantes (e desfaz os de antes). Devolve os mudados.
  async interruptores() {
    let salvos = {};
    try { salvos = (await this.s.get(INTERRUPTORES.CHAVE)) || {}; } catch (e) { salvos = {}; }
    const mudados = aplicarInterruptores(salvos);
    await this.lerLiberados();   // 33CA: extras() (itemNova/itemContinuar) lê daqui, sem await
    return mudados;
  }

  // 33CA: PC liberado para usar a tela (pcLiberado:<pc> = { ate }). Guarda em memória até quando vale cada um.
  async lerLiberados() {
    this.libAte = {};
    if (!LIBERADO.ligado) return;
    try {
      for (const p of (await this.s.get('pcs')) || []) { const v = await this.s.get('pcLiberado:' + p.id); if (v && v.ate > Date.now()) this.libAte[p.id] = v.ate; }
    } catch (e) { this.libAte = {}; }
  }
  async liberadoAte(id) {
    if (!LIBERADO.ligado) return 0;
    const v = await this.s.get('pcLiberado:' + id);
    return v && v.ate > Date.now() ? v.ate : 0;
  }
  async liberarPc(id, horas) {
    let h = Number(horas === undefined || horas === null ? LIBERADO.HORAS : horas);
    if (!Number.isFinite(h)) h = LIBERADO.HORAS;
    h = Math.min(LIBERADO.MAX_H, Math.max(LIBERADO.MIN_H, h));
    const ate = Date.now() + Math.round(h * 3600e3);
    await this.s.put('pcLiberado:' + id, { ate });
    await this.lerLiberados();
    return ate;
  }

  // ---------------------------------------------------------------- PCs ligados

  async pcs() {
    let lista = await this.s.get('pcs');
    if (lista) return lista;
    // Migração do formato antigo (um PC só).
    const h = await this.s.get('pcHash');
    lista = [];
    if (h) {
      lista.push({ id: 'pc1', hash: h, nome: (await this.s.get('pcNome')) || 'PC', apelido: '', principal: true, ligado: (await this.s.get('pcLigado')) || Date.now() });
      await this.s.delete(['pcHash', 'pcNome', 'pcLigado']);
    }
    await this.s.put('pcs', lista);
    return lista;
  }

  rotulo(pc) { return pc.apelido ? pc.apelido + ' (' + pc.nome + ')' : pc.nome; }

  // Escolhe o PC pelo que o Claude/Leonardo disse ("meu PC", "o da Gabriela", nome do Windows). Vazio = principal.
  // exigir = true: com mais de um PC ligado, vazio NÃO vai calado para o principal (regra do Leonardo de 26/11:
  // cada conversa pergunta no começo em qual PC roda e manda tudo só para ele).
  async escolher(qual, exigir = false) {
    const lista = await this.pcs();
    if (!lista.length) return { erro: 'Nenhum PC ligado ainda. No computador, abra "Ligar conector do PC" e o código de 6 dígitos que aparecer vai no ligar_pc.' };
    const q = semAcento(qual);
    if (!q && exigir && lista.length > 1) {
      return { erro: 'Falta dizer em qual PC (campo pc). Regra do Leonardo: no começo de cada conversa PERGUNTE a ele em qual PC ela roda e mande todas as tarefas da conversa só para esse PC (a não ser que ele peça outro). Não escolha sozinho. PCs ligados: ' + lista.map(p => this.rotulo(p) + (p.principal ? ' [principal]' : '')).join('; ') };
    }
    if (!q || q === 'principal' || q === 'padrao' || q === 'meu' || q === 'meu pc') {
      return { pc: lista.find(p => p.principal) || lista[0] };
    }
    const exato = lista.filter(p => semAcento(p.id) === q || semAcento(p.nome) === q || semAcento(p.apelido) === q);
    if (exato.length === 1) return { pc: exato[0] };
    const parte = lista.filter(p => semAcento(p.apelido).includes(q) || semAcento(p.nome).includes(q) || (q.length >= 3 && semAcento(p.apelido).split(/\s+/).some(w => w.length >= 3 && q.includes(w))));
    if (parte.length === 1) return { pc: parte[0] };
    return { erro: 'Não sei qual PC é "' + qual + '". PCs ligados: ' + lista.map(p => this.rotulo(p) + (p.principal ? ' [principal]' : '')).join('; ') };
  }

  // ---------------------------------------------------------------- lado do agente (PC)

  async rota(request, p, util) {
    const { json, sha256, iguais } = util;
    await this.interruptores();   // 33BN
    if (p === '/pc/registrar') {
      const c = await request.json().catch(() => ({}));
      const chave = String(c.chave || '');
      if (chave.length < 32 || chave.length > 200) return json({ erro: 'chave curta' }, 400);
      const h = await sha256(chave);
      const lista = await this.pcs();
      const ja = lista.find(x => iguais(x.hash, h));
      if (ja) { await this.notarDisco(ja, numDisco(c.disco_gb)); return json({ ok: true, ligado: true }); }   // 33BG
      // Código de 6 dígitos para o ligar_pc. Até 4 PCs esperando ao mesmo tempo por endereço (o mais velho sai; porta.js).
      const agora = Date.now();
      const pend = ((await this.s.get('pcPendentes')) || []).filter(x => agora - x.criado < PC_CODIGO_MS && !iguais(x.chaveHash, h));
      let codigo, codigoHash;   // 25/12: nunca igual ao de outro que espera (o ligar_pc pegaria o primeiro)
      do {
        codigo = String(crypto.getRandomValues(new Uint32Array(1))[0] % 1000000).padStart(6, '0');
        codigoHash = await sha256('pc-codigo:' + codigo);
      } while (pend.some(x => iguais(x.codigoHash, codigoHash)));
      const nome = String(c.nome || 'PC').replace(/[^\p{L}\p{N} ._-]/gu, '').trim().slice(0, 60) || 'PC';
      pend.push({ codigoHash, chaveHash: h, nome, criado: agora, tentativas: 0, de: (await sha256('de:' + endereco(request))).slice(0, 16) });
      await this.s.put('pcPendentes', filaDeCodigos(pend));   // 25/12: 4 por endereço
      return json({ ok: true, ligado: false, codigo, vale_minutos: PC_CODIGO_MS / 60000 });
    }
    if (p === '/pc/toque') return this.toque(request);   // botão do aviso: o token é a chave
    // daqui para baixo: só PC ligado
    const a = request.headers.get('Authorization') || '';
    const chave = a.startsWith('Bearer ') ? a.slice(7) : '';
    if (chave.length < 32) return json({ erro: 'PC não ligado' }, 403);
    const h = await sha256(chave);
    const pc = (await this.pcs()).find(x => iguais(x.hash, h));
    if (!pc) return json({ erro: 'PC não ligado' }, 403);
    await this.guardarOrigem(request);
    if (this.c.ctx.waitUntil) this.c.ctx.waitUntil(relogioParado(this).catch(() => false));   // S5: se o relógio parou, a volta sai daqui, sem segurar o PC

    if (p === '/pc/pedidos') return this.pedidos(request, json, pc);
    if (p === '/pc/andamento') return this.andamento(request, json, pc);
    if (p === '/pc/resultado') return this.resultado(request, json, pc);
    return json({ erro: 'rota desconhecida' }, 404);
  }

  // 18/12 (botões do aviso): a URL pública do Worker não está no código (workers.dev depende da conta). Guarda a
  // origem que o PC ligado usa para falar com o servidor (requisição autenticada, só https): é a mesma que o celular
  // alcança. Só grava quando muda.
  async guardarOrigem(request) {
    let o = '';
    try { o = new URL(request.url).origin; } catch (e) { return; }
    if (!/^https:\/\/[a-z0-9.-]+$/i.test(o) || o === this.origemVista) return;
    if ((await this.s.get('pcOrigem')) !== o) await this.s.put('pcOrigem', o);
    this.origemVista = o;
  }

  async tarefas() { return (await this.s.get('pcTarefas')) || []; }

  // Guarda as últimas tarefas; as que ainda estão abertas nunca saem da lista (mesmo com mais de 60).
  async gravarTarefas(lista) {
    this.numerar(lista);
    if (lista.length > PC_MAX_TAREFAS) {
      const corte = lista.length - PC_MAX_TAREFAS;
      const fica = (t, i) => i >= corte || ABERTAS.includes(t.estado) || t.voltar;   // 18/12: com volta marcada também fica
      const saem = lista.filter((t, i) => !fica(t, i));
      lista = lista.filter(fica);
      if (ARQUIVO.ligado && saem.length) try { await this.arquivar(saem); } catch (e) { /* guardar é um extra: nunca segura a lista */ }
    }
    // 24/12: a lista mora numa chave só, que aceita até 2 MB. Com a resposta inteira dos comandos (até 20 mil letras cada)
    // ela podia passar disso e aí nada mais gravava. Perto do teto, as acabadas mais velhas vão antes para o arquivo.
    const pesos = lista.map(pesoGuardado);
    let peso = pesos.reduce((x, y) => x + y, 0);
    if (peso > LISTA_MAX) {
      const saem = [];
      lista = lista.filter((t, i) => { if (peso <= LISTA_MAX || ABERTAS.includes(t.estado) || t.voltar) return true; peso -= pesos[i]; saem.push(t); return false; });
      if (ARQUIVO.ligado && saem.length) try { await this.arquivar(saem); } catch (e) { /* idem */ }
    }
    await this.s.put('pcTarefas', lista);
  }

  async arquivar(saem, agora = Date.now()) {
    const idx = ((await this.s.get(ARQUIVO.CHAVE)) || []).filter(x => !saem.some(t => t.id === x.id));
    for (const t of saem) {
      const { extra, continuar, antesVolta, antesPrint, imagens, ...resto } = t;   // só o que alguém vai ler
      await this.s.put(ARQUIVO.CHAVE + ':' + t.id, taparTudo({ ...resto, resposta: String(t.resposta || '').slice(0, 20000) }));   // ninguém manda isto de volta ao PC
      idx.push({ id: t.id, em: agora });
    }
    const corte = Math.max(0, idx.length - ARQUIVO.MAX), velho = (x, i) => i < corte || agora - x.em > ARQUIVO.DIAS * 864e5;
    const fora = idx.filter(velho).slice(0, 100);
    if (fora.length) await this.s.delete(fora.map(x => ARQUIVO.CHAVE + ':' + x.id));
    await this.s.put(ARQUIVO.CHAVE, idx.filter(x => !fora.includes(x)));
  }

  // 18/12 (o "pode mandar" dele foi para a pergunta errada): cada pergunta aberta tem um número curto e estável
  // (P1, P2…). Quem deixa de ser pergunta devolve o número; a nova pega o menor livre.
  numerar(lista) {
    for (const t of lista) if (t.estado !== 'pergunta' && t.num) delete t.num;
    const usados = new Set(lista.filter(t => t.num).map(t => t.num));
    for (const t of lista) {
      if (t.estado !== 'pergunta' || t.num) continue;
      let n = 1; while (usados.has(n)) n++;
      t.num = n; usados.add(n);
    }
  }

  // 18/12 (mensagens duplicadas): todo aviso do PC ao celular passa por aqui. O mesmo título + texto em menos de
  // 10 min não sai de novo. Guarda só um resumo curto (hash) com a hora; os velhos saem.
  // opcoes (opcional): { tarefa: id } → seq da tarefa; { pc: id } → seq do agente daquele PC (caiu/voltou);
  // { prioridade } 1 a 5; { actions } botões do ntfy; { chave } entra no anti-duplicado (não vai ao celular). Sem opcoes, chama avisarCelular com 2 argumentos (como antes).
  async avisar(texto, titulo, opcoes) {
    const agora = Date.now();
    const k = 'pcAvisados';
    const vistos = Object.fromEntries(Object.entries((await this.s.get(k)) || {}).filter(([, ts]) => agora - ts < PC_AVISO_REPETIDO_MS));
    const o = opcoes || {}, extra = {};
    // Revisor 24P (bug 5): { chave } entra no resumo (pergunta: a hora em que ela começou), então a MESMA pergunta
    // feita de novo depois de respondida sai de novo; o mesmo aviso repetido da mesma pergunta continua barrado.
    const h = resumoCurto(String(titulo) + '\n' + String(texto) + (o.chave ? '\n' + o.chave : '') + (AVISO_CERTO.ligado !== false && o.tarefa && (o.prioridade || 4) >= 4 ? '\nt:' + o.tarefa : ''));
    if (o.repique) { /* S5: nova tentativa do mesmo aviso (aviso_certo.js) */ } else if (vistos[h]) { await this.s.put(k, vistos); return { ok: true, repetido: true }; }
    else { vistos[h] = agora; await this.s.put(k, vistos); }   // marca antes de mandar: dois avisos iguais ao mesmo tempo não saem os dois
    if (NTFY_SEQ.ligado !== false) {
      const seq = o.tarefa ? seqNtfy(o.tarefa) : o.pc ? seqNtfy('agente-' + o.pc) : o.seq ? seqNtfy(o.seq) : '';   // 25T: { seq } livre
      if (seq) extra.seq = seq;
    }
    if (o.prioridade) extra.prioridade = o.prioridade;
    // 32AZ: de madrugada o aviso comum vai calado (prioridade 2); urgente, dinheiro e tarefa recém-mandada tocam (ver SILENCIO).
    if (SILENCIO.ligado !== false && !o.urgente && (o.prioridade || 4) > SILENCIO.PRIORIDADE && deMadrugada(agora) &&
      !(await this.tocaDeNoite(o, titulo, texto, agora))) { extra.prioridade = SILENCIO.PRIORIDADE; await contarMadrugada(this.s, 'calado', 1, agora); }   // 33BM
    if (Array.isArray(o.actions) && o.actions.length) extra.actions = o.actions;
    const manda = async () => Object.keys(extra).length ? this.c.avisarCelular(texto, titulo, extra) : this.c.avisarCelular(texto, titulo);
    if (AVISO_CERTO.ligado === false || o.repique) return manda();
    // S5: não saiu (429, 500, tempo esgotado) → fica guardado e é tentado de novo; recusado de vez → a marca sai.
    const tudo = String(titulo) + '\n' + String(texto);
    return mandarCerto(this, manda, { h, texto: String(texto), titulo: String(titulo), o: { ...o }, grana: temDinheiro(tudo) || o.urgente === true },
      async () => { const l = (await this.s.get(k)) || {}; delete l[h]; await this.s.put(k, l); });
  }

  // 32AZ: aviso de tarefa → olha a tarefa; do PC (caiu) → alguma tarefa aberta dele; sem tarefa → o texto (dinheiro/urgente).
  async tocaDeNoite(o, titulo, texto, agora) {
    const lista = await this.tarefas();
    const t = o.tarefa ? lista.find(x => x.id === o.tarefa) : null;
    if (t) return tocaDeNoite(t, agora);
    if (o.pc) return lista.some(x => (x.pc || 'pc1') === o.pc && ['fila', 'rodando', 'pergunta'].includes(x.estado) && tocaDeNoite(x, agora));
    const tudo = String(titulo) + '\n' + String(texto);
    return temDinheiro(tudo) || ehUrgente({}, tudo);
  }

  // Revisor 24P (bug 8): o lembrete da pergunta (15 min, 2 h) usa o mesmo seq do aviso dela e o substitui no celular.
  // Se a pergunta tem botões, o lembrete leva botões novos (tokens novos; os velhos param de valer). Se não der para
  // fazer botões mas ainda há botões vivos, o lembrete sai SEM seq (não apaga o aviso com botões).
  async avisarLembrete(texto, titulo, opcoes) {
    const t = opcoes && opcoes.tarefa ? (await this.tarefas()).find(x => x.id === opcoes.tarefa) : null;
    if (!t || t.estado !== 'pergunta') return this.avisar(texto, titulo, opcoes);
    let toques = null;
    try { toques = await this.criarToques(t, lerPergunta(t.resposta), titulo); } catch (e) { toques = null; }
    if (!toques) {
      const vivos = Object.values(await this.toques()).some(x => x.id === t.id);
      return this.avisar(texto, titulo, vivos ? (opcoes.prioridade ? { prioridade: opcoes.prioridade } : undefined) : opcoes);
    }
    const r = await this.avisar(texto, titulo, { ...opcoes, actions: toques.actions });
    if (r && r.repetido) { const l = await this.toques(); toques.novos.forEach(h => delete l[h]); await this.s.put('pcToques', l); }
    else await this.apagarToques(t.id, toques.novos);
    return r;
  }

  // ---------------------------------------------------------------- resposta (Claude ou toque no aviso)

  // O mesmo que responder_tarefa_pc faz com a resposta (sem esperar o fim). Devolve a tarefa dona da tela, se a
  // resposta ficou guardada esperando a vez. Os botões do aviso desta pergunta param de valer aqui.
  // 22/12: opcoes.linha = foi o servidor que respondeu (palpite, vale sempre): a linha diz isso e o teto de voltas segue.
  async tarefaOuArquivo(id) { return (await this.tarefas()).find(x => x.id === id) || (ARQUIVO.ligado ? await this.s.get(ARQUIVO.CHAVE + ':' + id) : null) || null; }

  // 25/12: resposta que usa a tarefa de outro cliente, ou que junta dois clientes numa tarefa que saiu sem cliente.
  // Um cliente só: a tarefa passa a ser dele (a próxima resposta já é conferida). null = pode ir.
  async respostaMistura(t, texto) {
    const todas = await fichas(this.s), ids = await clientesCitados(texto, id => this.tarefaOuArquivo(id), t.id);
    if (!t.cliente) {
      const n = [...new Set(citados(todas, t.texto + '\n' + (t.pedidos || []).join('\n') + '\n' + texto).map(f => f.nome).concat(ids.map(x => x.cliente)))];
      if (n.length > 1 && t.tipo !== 'leitura') return erroVarios(n);
      if (n.length === 1 && t.tipo !== 'leitura') t.cliente = n[0];
      return null;
    }
    const x = ids.find(y => y.cliente !== t.cliente);
    return x && t.tipo !== 'leitura' ? erroMistura(t.cliente, x) : null;
  }

  async continuarComResposta(t, lista, texto, opcoes) {
    const sozinho = opcoes && opcoes.linha;
    if (!sozinho) { await this.conferirAposta(t, texto); t.pedidos = (t.pedidos || []).concat(texto.slice(0, 600)).slice(-6); }   // o que ele pede depois também conta para o risco
    delete t.palpite;
    await this.apagarToques(t.id);
    // 32AY: pergunta de antes (sem pergDesde) conta desde a última atualização, e o começo nunca fica depois dela.
    const pd = t.pergDesde || (CRONO.PERGUNTA_FORA && t.estado === 'pergunta' ? t.atualizado : 0);
    if (CRONO.PERGUNTA_FORA && pd && !t.comecou) t.comecou = comecoAte(t, pd);
    t.estado = 'fila';
    if (pd) { t.pergMs = (t.pergMs || 0) + Math.max(0, Date.now() - pd); delete t.pergDesde; }
    t.progresso = (t.progresso || []).concat(sozinho || 'Leonardo respondeu: ' + texto.slice(0, 200)).slice(-PC_MAX_LINHAS);
    delete t.pausada; delete t.semNovo; delete t.vistos;
    delete t.voltar;   // 18/12: a conversa assumiu; a volta sozinha marcada não vale mais
    // Revisor AW: resposta/pedido dele é trabalho novo pedido por ele → o teto de voltas automáticas (32AS) recomeça.
    if (t.voltasAuto && !sozinho) t.voltasAuto = 0;
    delete t.tetoAuto; delete t.tetoPend;
    t.atualizado = Date.now();
    const dono = this.marcarLugar(t, await this.lugarDe(t, t.pc || 'pc1', lista.filter(x => x !== t)));
    if (dono) {
      t.aguardando = true; t.paradoDesde = Date.now();
      t.continuar = texto.slice(0, 4000);
      await this.gravarTarefas(lista);
      return dono;
    }
    await this.gravarTarefas(lista);
    await this.entregar(t.pc || 'pc1', this.itemContinuar(t, texto.slice(0, 4000)));
    return null;
  }

  // Toques guardados por sha256 do token (o token em si só existe no aviso). Os vencidos saem a cada gravação.
  async toques() {
    const agora = Date.now();
    return Object.fromEntries(Object.entries((await this.s.get('pcToques')) || {}).filter(([, x]) => agora - x.criado < TOQUE_MS));
  }

  async apagarToques(id, manter = []) {
    const tudo = (await this.s.get('pcToques')) || {};
    const fica = Object.fromEntries(Object.entries(await this.toques()).filter(([h, x]) => x.id !== id || manter.includes(h)));
    if (Object.keys(tudo).length !== Object.keys(fica).length) await this.s.put('pcToques', fica);
  }

  // Botões para a pergunta, se ela pode ter: 2 ou 3 opções curtas, sem dinheiro e sem nada que seja dele decidir
  // com calma (pagar, publicar, apagar, mensagem a cliente, termos, senha…). Sem a URL pública conhecida, sem botão.
  async criarToques(t, p, titulo) {
    if (!TOQUE || p.opcoes.length < 2 || p.opcoes.length > 3) return null;
    const origem = await this.s.get('pcOrigem');
    if (!origem) return null;
    const tudo = t.texto + '\n' + (t.resposta || '');
    // Revisor 24P (bug 1): o PEDIDO também conta ("Apague os 3 anúncios" + "Posso seguir? 1) Sim" não ganha botão).
    if (temDinheiro(tudo) || TOQUE_PERIGO.test(semAcento(t.texto)) || TOQUE_PERIGO.test(semAcento(t.resposta)) || TOQUE_PERIGO.test(semAcento(p.opcoes.join('\n')))) return null;
    const rotulos = p.opcoes.map(o => o.replace(/^\d{1,2}\)\s*/, ''));
    if (rotulos.some(r => !r || r.length > TOQUE_MAX_OPCAO || r.endsWith('…'))) return null;
    const lista = await this.toques();
    const novos = [], actions = [];
    for (let i = 0; i < p.opcoes.length; i++) {
      const b = crypto.getRandomValues(new Uint8Array(16));
      const token = Array.from(b, x => x.toString(16).padStart(2, '0')).join('');
      const h = await hashToque(token);
      lista[h] = { id: t.id, opcao: p.opcoes[i], criado: Date.now(), q: resumoCurto(String(t.resposta || '')), titulo: String(titulo).slice(0, 120) };
      novos.push(h);
      actions.push({ action: 'http', label: rotulos[i], url: origem + '/pc/toque?t=' + token, method: 'POST', body: '', clear: true });
    }
    if (DEIXAR.ligado && p.opcoes.length === 2) {   // 31AQ: 3º botão (com 3 opções não cabe: sem ele, nada se perde)
      const token = Array.from(crypto.getRandomValues(new Uint8Array(16)), x => x.toString(16).padStart(2, '0')).join('');
      const h = await hashToque(token);
      lista[h] = { id: t.id, tipo: 'deixar', criado: Date.now(), q: resumoCurto(String(t.resposta || '')), titulo: String(titulo).slice(0, 120) };
      novos.push(h);
      actions.push({ action: 'http', label: DEIXAR.ROTULO, url: origem + '/pc/toque?t=' + token, method: 'POST', body: '', clear: true });
    }
    await this.s.put('pcToques', lista);
    return { actions, novos };
  }

  // POST /pc/toque?t=<token> (botão do aviso). Sem outra autenticação: o token aleatório de 128 bits é a chave,
  // vale 2 h e uma vez só. Sempre 200 com texto simples (o ntfy só mostra se deu certo).
  async toque(request) {
    const texto = (x, st = 200) => new Response(x, { status: st, headers: { 'Content-Type': 'text/plain; charset=utf-8', 'Cache-Control': 'no-store' } });
    if (request.method !== 'POST') return texto('Use o botão do aviso.', 405);   // GET (prévia de link) não gasta o token
    let token = '';
    try { token = new URL(request.url).searchParams.get('t') || ''; } catch (e) { /* sem token */ }
    if (!TOQUE || !/^[0-9a-f]{32}$/.test(token)) return texto(TOQUE_USADO);
    const h = await hashToque(token);
    const x = (await this.toques())[h];
    if (!x) return texto(TOQUE_USADO);
    await this.apagarToques(x.id);   // uma vez só: some este e os outros botões da mesma pergunta antes de responder
    if (x.tipo === 'mover') return texto(await this.toqueMover(x));   // 28Y: botão "Mandar p/ outro PC"
    if (x.tipo === 'deixar') return texto(await this.toqueDeixar(x));   // 31AQ: botão "Deixar pra lá"
    if (x.tipo === 'sempre') return texto(await this.toqueSempre(x));   // 22/12 (20): botão "Vale para sempre"
    const lista = await this.tarefas();
    const t = lista.find(y => y.id === x.id);
    // A pergunta tem que ser a mesma do aviso (outra pergunta mais nova na mesma tarefa não aceita o botão velho).
    if (!t || t.estado !== 'pergunta' || resumoCurto(String(t.resposta || '')) !== x.q) return texto(TOQUE_USADO);
    if (!(await this.pcs()).some(p => p.id === (t.pc || 'pc1'))) return texto('O PC dessa tarefa não está mais ligado. Responda pelo Claude.');
    let regra = null;
    try { regra = (await this.pcDaIdeia(t.pc)) ? this.regraSempre(t, x.opcao) : null; } catch (e) { regra = null; }
    await this.continuarComResposta(t, lista, x.opcao);
    let actions = null;
    try { actions = regra && await this.botaoSempre(t, regra, x.titulo); } catch (e) { actions = null; }
    try { await this.avisar('Respondido: ' + x.opcao + (actions ? '\nSe for sempre assim, toque em "Vale para sempre" e eu não pergunto mais isso.' : ''), x.titulo, { tarefa: t.id, ...(actions ? { actions } : {}) }); } catch (e) { /* sem aviso */ }
    return texto('Respondido: ' + x.opcao);
  }

  // 22/12 (20): depois de responder, o aviso "Respondido" ganha o botão "Vale para sempre" (só pergunta sem risco).
  async botaoSempre(t, regra, titulo) {
    const origem = await this.s.get('pcOrigem');
    if (!TOQUE || !origem) return null;
    const token = Array.from(crypto.getRandomValues(new Uint8Array(16)), x => x.toString(16).padStart(2, '0')).join('');
    const l = await this.toques();
    l[await hashToque(token)] = { id: t.id, tipo: 'sempre', regra, criado: Date.now(), titulo: String(titulo).slice(0, 120) };
    await this.s.put('pcToques', l);
    return [{ action: 'http', label: 'Vale para sempre', url: origem + '/pc/toque?t=' + token, method: 'POST', body: '', clear: true }];
  }
  async toqueSempre(x) {
    if (!SEMPRE.ligado || !x.regra) return TOQUE_USADO;
    const r = await this.guardarSempre(x.regra);
    try { await this.avisar('Combinado (' + r.id + '): "' + r.pergunta + '" → ' + r.resposta + '. Para voltar atrás, diga ao Claude: esquece a ' + r.id + '.', 'Vale para sempre', { prioridade: 2 }); } catch (e) { /* sem aviso */ }
    return 'Combinado: não pergunto mais isso.';
  }

  // 31AQ: "Deixar pra lá": a mesma pergunta ainda aberta → encerra como as 24 h (nada vai ao PC, nada é publicado,
  // pago ou apagado). Aparece nas novidades como "encerrada por você".
  async toqueDeixar(x) {
    if (!DEIXAR.ligado) return TOQUE_USADO;
    const lista = await this.tarefas();
    const t = lista.find(y => y.id === x.id);
    if (!t || t.estado !== 'pergunta' || resumoCurto(String(t.resposta || '')) !== x.q) return TOQUE_USADO;
    encerrarPergunta(t, Date.now(), true);
    await this.gravarTarefas(lista);
    this.avisarMudanca(t.id, t);
    try { await this.avisar('Encerrada por você: "' + curto(t.texto, 70) + '". O que já foi feito continua feito.', x.titulo, { tarefa: t.id, prioridade: 2 }); } catch (e) { /* sem aviso */ }
    return 'Encerrada. Sem mais lembretes; o que já foi feito continua feito.';
  }

  // ---------------------------------------------------------------- 28Y: mandar para o outro PC (só com o toque dele)

  // Para onde a tarefa poderia ir agora, ou null. Só tarefa na fila que nunca começou (sem sessão), fora do editor,
  // que nunca mudou de PC, parada por PC fora do ar (FORA_MS) ou esperando a tela/vaga (ESPERA_MS). O outro PC tem que
  // estar ligado, com vaga e (tarefa de tela) com a tela livre; o mapa de logins não pode prender a tarefa ao PC atual,
  // o login não pode estar deslogado lá e a ficha do cliente não pode citar um PC.
  async podeMudarPc(t, lista, agora = Date.now()) {
    if (t.interna || ehComando(t)) return null;   // comando: o arquivo é daquele PC, e o outro pode nem conhecer COMANDO
    if (OUTRO_PC.ligado === false || !TOQUE || !t || t.estado !== 'fila' || t.comecou || t.sessao || t.continuar || t.movidaDe ||
      t.pasta === 'editor' || t.pausada || t.cancelou || t.ceder) return null;
    const de = t.pc || 'pc1';
    const pcs = await this.pcs();
    if (pcs.length < 2 || !pcDele(pcs.find(p => p.id === de))) return null;   // 33BI: tarefa de PC de outra pessoa: sem botão
    const visto = (await this.s.get('pcVisto:' + de)) || 0;
    let motivo = null;
    if (agora - visto >= OUTRO_PC.FORA_MS && agora - Math.max(visto, t.criado || 0) >= OUTRO_PC.FORA_MS) motivo = 'fora';
    else if (t.aguardando && agora - (t.paradoDesde || t.criado || agora) >= OUTRO_PC.ESPERA_MS) motivo = 'tela';
    else if (esperandoVaga(t) && pcCheio(await this.s.get('pcInfo:' + de), agora) && agora - t.entregue >= OUTRO_PC.ESPERA_MS) motivo = 'vaga';
    if (!motivo) return null;
    if (t.cliente && fichaPrendePc(acharFicha(await fichas(this.s), t.cliente), pcs)) return null;
    const chave = this.chaveLogin(t);
    const logins = chave ? await this.logins() : {};
    for (const p of pcs) {
      if (p.id === de || !pcDele(p)) continue;   // 33BI: nunca para o PC de outra pessoa
      if (agora - ((await this.s.get('pcVisto:' + p.id)) || 0) >= VIGIA.OFFLINE_MS) continue;
      const info = await this.s.get('pcInfo:' + p.id);
      if (info && typeof info.livres === 'number' && info.livres <= 0) continue;
      if (this.usaTela(t) && ((await this.telaDe(p.id, lista)) || lista.some(x => (x.pc || 'pc1') === p.id && x.aguardando && x.estado === 'fila'))) continue;
      // Revisor AD: o cliente entra na conferência (cliente Herbomel + "Gerenciador de Anúncios" sem o nome no texto).
      if (conferirMapa(t.texto + '\n' + (t.cliente || ''), p, pcs)) continue;   // o login fica no PC atual (ou o mapa não sabe)
      const l = chave && logins[p.id + '|' + chave];
      if (l && l.estado === 'deslogado' && agora - l.quando < LOGINS_DESLOGADO_MS) continue;
      return { pc: p, motivo };
    }
    return null;
  }

  // O aviso com o botão (seq da tarefa: troca o aviso anterior dela). Sem a URL pública conhecida, sem aviso.
  async botaoOutroPc(t, m, agora = Date.now()) {
    const origem = await this.s.get('pcOrigem');
    if (!origem) return null;
    const token = Array.from(crypto.getRandomValues(new Uint8Array(16)), x => x.toString(16).padStart(2, '0')).join('');
    const h = await hashToque(token);
    const titulo = 'Mandar para o outro PC?';
    const lista = await this.toques();
    lista[h] = { id: t.id, tipo: 'mover', de: t.pc || 'pc1', para: m.pc.id, criado: Date.now(), titulo };
    await this.s.put('pcToques', lista);
    const pcs = await this.pcs();
    const nomeDe = (p => p ? p.apelido || p.nome : t.pc)(pcs.find(p => p.id === (t.pc || 'pc1')));
    const nomePara = m.pc.apelido || m.pc.nome;
    // Revisor AD: o aviso com o botão leva o que o "parou de responder" e o "PC cheio" diziam (ele substitui os dois).
    const de = t.pc || 'pc1';
    const visto = (await this.s.get('pcVisto:' + de)) || 0;
    const info = m.motivo === 'vaga' ? await this.s.get('pcInfo:' + de) : null;
    const porque = m.motivo === 'fora' ? 'o ' + nomeDe + ' está fora do ar (' + (visto ? 'sem sinal há ' + idade(agora - visto) + '; ' : '') + 'confira se está ligado e com internet)' :
      m.motivo === 'tela' ? 'esperando a vez na tela do ' + nomeDe : 'o ' + nomeDe + ' está sem vaga' + (info && typeof info.rodando === 'number' ? ' (' + info.rodando + ' rodando)' : '');
    const texto = '"' + curto(t.texto, 60) + '" está na fila há ' + idade(agora - (t.criado || agora)) + ': ' + porque + '. O ' + nomePara + ' está livre.' +
      '\nToque em "' + OUTRO_PC.ROTULO + '" para rodar lá. Sem o toque, nada muda de PC.';
    let r = null;
    try {
      r = await this.avisar(texto, titulo, { ...(m.absorver ? { pc: de } : { tarefa: t.id }), actions: [{ action: 'http', label: OUTRO_PC.ROTULO, url: origem + '/pc/toque?t=' + token, method: 'POST', body: '', clear: true }] });
    } catch (e) { r = null; }
    if (!r || r.repetido) { const l = await this.toques(); delete l[h]; await this.s.put('pcToques', l); return null; }
    return r;
  }

  // O toque: confere de novo e muda a tarefa de PC (uma vez). Devolve o texto que o ntfy mostra.
  async toqueMover(x) {
    if (OUTRO_PC.ligado === false) return TOQUE_USADO;
    const lista = await this.tarefas();
    const t = lista.find(y => y.id === x.id);
    if (!t || (t.pc || 'pc1') !== x.de || t.estado !== 'fila' || t.comecou || t.sessao || t.continuar || t.movidaDe || t.pasta === 'editor') {
      return 'Não mudei: a tarefa já começou, acabou ou mudou. Veja pelo Claude.';
    }
    const para = (await this.pcs()).find(p => p.id === x.para);
    if (!para || !pcDele(para)) return 'Não mudei: o outro PC não está mais ligado. Veja pelo Claude.';
    const esperando = await this.moverTarefa(t, lista, para);
    const nome = para.apelido || para.nome;
    try { await this.avisar('Mudou para o ' + nome + ': "' + curto(t.texto, 60) + '". ' + (esperando ? 'Começa quando a tela de lá ficar livre.' : 'Começa lá agora.'), 'Tarefa mudou de PC', { tarefa: t.id }); } catch (e) { /* sem aviso */ }
    return 'Mandada para o ' + nome + '.';
  }

  // Muda de PC como se ele tivesse mandado de novo com pc_confirmado: mesmo id, cliente, peso, tipo, ficha. O PC
  // antigo perde a tarefa (sai da fila de entrega; se já tinha recebido, leva "cancelar"; o andamento dele é recusado).
  // Devolve true se ela ficou esperando a tela do PC novo.
  async moverTarefa(t, lista, para) {
    const agora = Date.now();
    const velho = t.pc || 'pc1';
    const k = 'pcFila:' + velho;
    const fila = ((await this.s.get(k)) || []).filter(y => y.id !== t.id);
    if (t.entregue) fila.push({ tipo: 'cancelar', id: t.id, criado: agora });
    await this.s.put(k, fila.slice(-20));
    if (t.paradoDesde) { t.paradoMs = (t.paradoMs || 0) + agora - t.paradoDesde; delete t.paradoDesde; }
    delete t.entregue; delete t.reentregas; delete t.aguardando; delete t.item; delete t.vivo; delete t.ideias;   // 22/12: as linhas das ideias são do PC antigo
    t.pc = para.id; t.movidaDe = velho; t.pc_confirmado = true;
    if (t.extra) t.extra = tirarLinhaDisco(tirarAviso(t.extra.replace(LINHA_DESLOGADO, '')));   // a linha falava do login (33BG: e do disco) do PC antigo
    if (t.chaveReceita) {   // receitas são por PC
      delete t.receita; delete t.receitaUsada;
      const usar = await this.receitasPara(para.id, t.chaveReceita, t.cliente);
      if (usar.length) { t.receita = textoReceitas(usar); t.receitaUsada = { chave: t.chaveReceita, n: usar.length, de: usar.map(y => y.quando) }; }
    }
    t.progresso = (t.progresso || []).concat('O Leonardo mandou para o ' + (para.apelido || para.nome) + ' pelo botão do aviso.').slice(-PC_MAX_LINHAS);
    t.atualizado = agora;
    // Revisor AD: a vaga de aba era do PC antigo; no novo vale a trava da tela (ou uma aba de lá, se ele tiver).
    const dono = this.marcarLugar(t, await this.lugarDe(t, para.id, lista.filter(y => y !== t)));
    if (dono) { t.aguardando = true; t.paradoDesde = agora; }
    await this.gravarTarefas(lista);
    if (!dono) await this.entregar(para.id, this.itemNova(t));
    try { await this.liberarTela(velho); } catch (e) { /* segue */ }
    return !!dono;
  }

  // Vigia (cron a cada 10 min) e painel só de leitura: ver esteira.js.
  async vigiar(agora, origem) { return passada(this, () => this.vigiarVolta(agora), origem); }   // S5: anota a saúde e solta os avisos presos
  async vigiarVolta(agora) { await this.interruptores(); const r = await vigiar(this, agora); try { await this.limparFiguras(agora); } catch (e) { /* tenta no próximo minuto */ } try { r.ideias = await this.vigiarIdeias(agora); } catch (e) { r.ideias = 'erro: ' + String(e && e.message).slice(0, 120); } try { r.fila_memoria = await vigiarMemoria(this, MEMORIA.PCT, agora); } catch (e) { /* tenta no próximo minuto */ } return r; }   // 33BN: interruptores antes
  async painel() { await this.interruptores(); return painelHtml(await dadosPainel(this)); }   // Revisor BR: antes de montar os dados

  // Último sinal de que a tarefa existe no PC: andamento, sinal de vida (ids) ou entrega.
  sinal(t) { return Math.max(t.atualizado || 0, t.vivo || 0, t.entregue || 0, t.criado || 0); }

  usaTela(t) { return t.tela !== false; }

  // 18/12 (empurrão): o vigiar() pede UMA vez à tarefa parada que mude de caminho, na mesma sessão (como o "ceder" do
  // urgente: o PC para e o resultado "cancelada" vira continuação). Precisa da sessão; editor, vídeo, revisão, pausa,
  // ceder, sem_empurrao e VIGIA.EMPURRAO = false ficam de fora (só o aviso, como antes).
  podeEmpurrar(t) {
    return VIGIA.EMPURRAO !== false && !t.sem_empurrao && !!t.sessao && !t.empurrou && t.estado === 'rodando' && !t.aguardando && !t.solto && autoPode(t, 'empurrao') &&
      !ehVideo(t) && !t.rev && !t.ceder && !t.pausada && !t.cancelou;
  }

  // Só marca (o vigiar grava a lista e manda o "cancelar" ao PC).
  marcarEmpurrao(t, agora, ultimo) {
    const min = Math.max(1, Math.round((agora - ultimo) / 60e3));
    t.empurrou = true; t.empurrouEm = agora; t.empurrouDe = ultimo;
    t.empurrar = textoEmpurrao(min);
    t.progresso = (t.progresso || []).concat('Ficou ' + min + ' min sem passo novo: pedi para parar e mudar de caminho (uma vez, na mesma sessão).').slice(-PC_MAX_LINHAS);
  }

  // 18/12 (receitas): por PC + chave (lugar + cliente), as últimas RECEITAS.GUARDAR entradas { quando, pedido, como_fiz }.
  // 18/12 (melhoria contínua que se auto-pede): anota o que deu errado { quando, pc, tipo, chave, id } (7 dias, no
  // máximo 500; os velhos saem). É só anotação: nunca lança erro. Desligar: PROBLEMAS = false em esteira.js.
  async anotarProblema(tipo, t, chave) {
    try {
      if (!PROBLEMAS || !t) return;
      const agora = Date.now();
      const l = ((await this.s.get('pcProblemas')) || []).filter(x => x && agora - x.quando < PROBLEMAS_DIAS * 86400e3);
      l.push({ quando: agora, pc: t.pc || 'pc1', tipo: String(tipo), chave: chave || chaveProblema(t), id: String(t.id || '') });
      await this.s.put('pcProblemas', l.slice(-PROBLEMAS_MAX));
    } catch (e) { /* só anotação */ }
  }
  // 32AV: a tarefa de tela que o PC segurou esperando o uso humano (detector do programa do PC) conta uma vez, por PC.
  // O servidor não decide nem destrava essa espera: só anota para a thread de instalação consertar o detector.
  async anotarEsperaUso(t, pcId) {
    if (!ESPERA_USO.ligado || !t || t.esperouUso || !this.usaTela(t)) return false;
    t.esperouUso = Date.now();
    const pc = (await this.pcs()).find(p => p.id === (pcId || t.pc || 'pc1'));
    await this.anotarProblema('espera_uso', t, 'pc:' + String(pc ? pc.apelido || pc.nome : pcId || t.pc || 'pc1').slice(0, 40));
    return true;
  }
  marcarUso(t) {   // 33BB: começo da espera por uso (para o cronômetro)
    if (!CRONO.USO_FORA || !ESPERA_USO.ligado || t.usoDesde || !this.usaTela(t)) return false;
    t.usoDesde = Date.now(); return true;
  }
  // 33BG: espaço livre do disco por PC ({ gb, em, avisado }). Abaixo de DISCO.MIN_GB: um aviso a cada 6 h + "o que melhorar".
  async discoDe(pcId) { if (!DISCO.ligado) return null; try { return (await this.s.get('pcDisco:' + pcId)) || null; } catch (e) { return null; } }
  async notarDisco(pc, gb, daRota) {
    if (!DISCO.ligado || typeof gb !== 'number' || !pc) return null;
    try {
      const k = 'pcDisco:' + pc.id, agora = Date.now();
      const ant = (await this.s.get(k)) || {};
      const avisar = gb < DISCO.MIN_GB && pcDele(pc) && !(agora - (ant.avisado || 0) < DISCO.AVISO_MS);
      const d = { gb, em: agora, ...(avisar ? { avisado: agora } : ant.avisado ? { avisado: ant.avisado } : {}) };
      await this.s.put(k, d);
      // Revisor BL: o disco voltou a ter espaço → a linha "o disco tinha X GB livres" sai das tarefas deste PC que ainda vão
      // (re)começar (também na lista que a rota já leu, para ela não gravar a linha de volta).
      if (gb >= DISCO.MIN_GB) {
        const tirar = l => { let mudou = false; for (const t of l || []) {
          if ((t.pc || 'pc1') !== pc.id) continue;
          if (t.extra && t.extra.includes(DISCO_LINHA_INI)) { t.extra = tirarLinhaDisco(t.extra); mudou = true; }
          if (t.item && typeof t.item.texto === 'string' && t.item.texto.includes(DISCO_LINHA_INI)) { t.item = { ...t.item, texto: tirarLinhaDisco(t.item.texto) }; mudou = true; }
        } return mudou; };
        tirar(daRota);
        const lista = await this.tarefas();
        if (tirar(lista)) await this.gravarTarefas(lista);
      }
      if (avisar) {
        const nome = String(pc.apelido || pc.nome || 'PC').slice(0, 40), rot = /^pc\b/i.test(nome) ? nome : 'PC ' + nome;
        await this.anotarProblema('disco_cheio', { pc: pc.id, id: 'disco:' + pc.id + ':' + agora }, 'pc:' + nome);
        try { await this.avisar(rot + ' com o disco quase cheio (' + gbTexto(gb) + ' GB livres). Tarefas de vídeo podem falhar.', 'Disco quase cheio', { seq: 'disco-' + pc.id, prioridade: 3 }); } catch (e) { /* sem aviso */ }
      }
      return d;
    } catch (e) { return null; }
  }
  // 33BI: os do PC de outra pessoa não entram (o "o que melhorar" é dos PCs dele).
  async problemas() {
    try {
      const l = (await this.s.get('pcProblemas')) || [];
      const fora = new Set((await this.pcs()).filter(p => !pcDele(p)).map(p => p.id));
      return fora.size ? l.filter(x => !(x && fora.has(x.pc))) : l;
    } catch (e) { return []; }
  }

  async receitas() { return (await this.s.get('pcReceitas')) || {}; }
  // Revisor 24P (bug 2): receita só com cliente real (ficha) e chave com o cliente; a que cita outro cliente (ficha ou
  // nome conhecido) não é usada nem guardada.
  async receitasPara(pcId, chave, cliente) {
    if (!RECEITAS.LIGADAS || !chave || !cliente) return [];
    const todas = await fichas(this.s);
    return ((await this.receitas())[pcId + '|' + chave] || []).filter(r => !this.receitaDeOutro(todas, r.como_fiz, cliente)).slice(-RECEITAS.USAR).reverse();
  }
  receitaDeOutro(todas, como, cliente) {
    const f = acharFicha(todas, cliente);
    return deOutros(todas, como, cliente).length > 0 || citaConhecido(como, cliente, (f && f.apelidos) || []).length > 0;
  }
  async guardarReceita(pcId, t) {
    if (!RECEITAS.LIGADAS || !t.chaveReceita || !t.cliente || t.sem_receita || !t.comoFiz || t.pasta === 'editor' || !this.usaTela(t)) return false;
    const como = t.comoFiz;
    delete t.comoFiz;
    // Nada de senha, código, e-mail, telefone; nem nome ou dado de outro cliente (com ficha ou conhecido).
    const todas = await fichas(this.s);
    if (!receitaSegura(como) || this.receitaDeOutro(todas, como, t.cliente)) { t.receitaDescartada = true; await this.salvarTarefa(t); return false; }
    const r = await this.receitas();
    const k = pcId + '|' + t.chaveReceita;
    r[k] = (r[k] || []).concat({ quando: Date.now(), pedido: curto(t.texto, 120), como_fiz: como }).slice(-RECEITAS.GUARDAR);
    const ks = Object.keys(r);
    if (ks.length > RECEITAS.MAX_CHAVES) {
      ks.sort((a, b) => r[a][r[a].length - 1].quando - r[b][r[b].length - 1].quando).slice(0, ks.length - RECEITAS.MAX_CHAVES).forEach(x => delete r[x]);
    }
    await this.s.put('pcReceitas', r);
    t.receitaGuardada = Date.now();
    await this.salvarTarefa(t);
    return true;
  }
  // 18/12 (27X, saúde dos logins): { 'pc1|meta:herbomel': { estado: 'deslogado'|'ok', quando, id, cliente } }.
  // Só tarefa de tela (não editor) com lugar conhecido. Nunca lança erro.
  chaveLogin(t) {
    if (!LOGINS || !t || !this.usaTela(t) || t.pasta === 'editor') return null;
    return chaveReceita(t.texto || '', t.cliente) || null;
  }
  async logins() { try { return (await this.s.get('pcLogins')) || {}; } catch (e) { return {}; } }
  async anotarLogin(pcId, t) {
    try {
      let chave = this.chaveLogin(t);
      if (!chave || !['feita', 'erro', 'pergunta'].includes(t.estado)) return null;
      const final = String(t.resposta || '').split(TITULO_ANTES)[0];   // o que valia antes de conferir não conta
      const deslogado = pareceDeslogado(final, t.estado);
      if (deslogado) chave = chaveDoDeslogado(final, chave, t.cliente);
      if (!chave) return null;
      if (!deslogado && t.estado !== 'feita') return null;   // erro/pergunta sem sinal de login: não diz nada do login
      const l = await this.logins();
      const k = pcId + '|' + chave;
      l[k] = deslogado ? { estado: 'deslogado', quando: Date.now(), id: String(t.id || '') } : { estado: 'ok', quando: Date.now() };
      if (t.cliente) l[k].cliente = String(t.cliente).slice(0, 40);
      const ks = Object.keys(l);
      if (ks.length > LOGINS_MAX) ks.sort((a, b) => l[a].quando - l[b].quando).slice(0, ks.length - LOGINS_MAX).forEach(x => delete l[x]);
      await this.s.put('pcLogins', l);
      return l[k].estado;
    } catch (e) { return null; }
  }
  // Na hora de criar: o aviso curto (ou null) se este PC + lugar ficou deslogado nas últimas 24 h.
  async avisoLogin(pc, t, agora = Date.now()) {
    const chave = this.chaveLogin(t);
    if (!chave) return null;
    const l = await this.logins();
    const x = l[pc.id + '|' + chave];
    if (!x || x.estado !== 'deslogado' || agora - x.quando >= LOGINS_DESLOGADO_MS) return null;
    const nome = nomeLogin(chave, t.cliente);
    let aviso = 'Atenção: na última vez (' + horaMin(x.quando) + ') o ' + nome + ' estava deslogado no ' + (pc.apelido || pc.nome) + '.';
    // Só informação: nunca troca de PC sozinho.
    const pcs = await this.pcs();
    const outro = Object.entries(l).filter(([k, v]) => k.endsWith('|' + chave) && !k.startsWith(pc.id + '|') && v.estado === 'ok' && agora - v.quando < LOGINS_OK_OUTRO_MS)
      .map(([k, v]) => ({ p: pcs.find(p => p.id === k.split('|')[0]), v })).filter(o => o.p).sort((a, b) => b.v.quando - a.v.quando)[0];
    if (outro) aviso += ' No ' + (outro.p.apelido || outro.p.nome) + ' funcionou em ' + dataHora(outro.v.quando) + '.';
    return aviso;
  }
  async listaLogins(agora = Date.now(), max = 8) {
    const l = await this.logins();
    const pcs = await this.pcs();
    return Object.entries(l).filter(([, v]) => agora - v.quando < (v.estado === 'deslogado' ? LOGINS_DESLOGADO_MS : LOGINS_OK_OUTRO_MS))
      .map(([k, v]) => { const [pcId, chave] = [k.slice(0, k.indexOf('|')), k.slice(k.indexOf('|') + 1)]; const p = pcs.find(x => x.id === pcId); return p ? { v, texto: nomeLogin(chave, v.cliente) + ' no ' + (p.apelido || p.nome) + ': ' + (v.estado === 'deslogado' ? 'deslogado' : 'ok') + ' (' + dataHora(v.quando) + ')' } : null; })
      .filter(Boolean).sort((a, b) => ((b.v.estado === 'deslogado') - (a.v.estado === 'deslogado')) || (b.v.quando - a.v.quando)).slice(0, max).map(x => x.texto);
  }
  async salvarTarefa(t) {
    const lista = await this.tarefas();
    const i = lista.findIndex(x => x.id === t.id);
    if (i >= 0) { lista[i] = t; await this.gravarTarefas(lista); }
  }

  // O que o PC recebe para começar a tarefa (1.8.0+: tela e peso, para o PC ligar o navegador e o modelo certos).
  itemNova(t) { return { tipo: 'nova', id: t.id, texto: t.texto + (t.extra || '') + (t.ideias || '') + (this.usaTela(t) && t.pasta !== 'editor' ? (t.receita || '') + REGRAS_TELA : '') + (t.aba ? textoAba(t.aba) : ''), pasta: t.pasta, criado: t.criado, tela: this.usaTela(t), peso: t.peso || 'normal', ...this.extras(t) }; }

  // Esteira (agente 1.10.0+): limite de tempo do tipo da tarefa e "nunca o modelo mais caro". Agente velho ignora.
  extras(t, limite) {
    const x = {};
    const m = limite || t.limite_min;
    if (m) x.limite_min = m;
    if (t.sem_opus) x.sem_opus = true;
    // 24/12: pode deixar o comando demorado rodando sem a IA. Fora: tela sem aba (seguraria a vez), editor, revisão, print e tarefa interna.
    if (SOLTO.ligado && t.pasta !== 'editor' && (t.aba || !this.usaTela(t)) && !t.rev && !t.interna && t.antesPrint === undefined && !ehComando(t)) x.solto = true;
    if (t.aba) x.aba = t.aba;   // 28AA: vaga de aba (só existe quando o agente disse abas > 0)
    // 33CA: PC liberado → a tarefa de tela (fora de aba) pode usar a tela sem esperar o mouse ficar parado.
    else if (LIBERADO.ligado && this.usaTela(t) && ((this.libAte || {})[t.pc || 'pc1'] || 0) > Date.now()) x.liberado = true;
    return x;
  }

  itemContinuar(t, texto, limite) {
    return { tipo: 'continuar', id: t.id, texto, pasta: t.pasta, sessao: t.sessao || null, criado: Date.now(), tela: this.usaTela(t), peso: t.peso || 'normal', ...this.extras(t, limite) };
  }

  // Tarefa de tela viva neste PC (com a trava da tela ou com uma vaga de aba).
  // Tarefa ainda não entregue (PC desligado) continua dona da vez: senão duas chegariam juntas quando ele ligar.
  vivaNaTela(t, id, agora) {
    return (t.pc || 'pc1') === id && this.usaTela(t) && !t.aguardando && ['fila', 'rodando'].includes(t.estado) &&
      ((t.estado === 'fila' && !t.entregue) || agora - this.sinal(t) < PC_TELA_MORTA_MS);
  }

  // A tarefa que está com a tela deste PC agora (ou null). 28AA: quem está numa vaga de aba não segura a tela.
  async telaDe(id, lista) {
    lista = lista || await this.tarefas();
    const agora = Date.now();
    // Revisor AD: o agente parou de dizer abas → quem ainda roda numa aba volta a segurar a tela (uma por vez, como antes).
    const comAbas = await this.abasDoPc(id) > 0;
    return lista.find(t => (!comAbas || !t.aba) && !(t.aba && t.solto) && this.vivaNaTela(t, id, agora)) || null;
  }

  // 28AA: quantas abas o agente deste PC disse que sabe usar (0 = só a trava da tela, como antes).
  // 33CA: depois de um SEM_ABA, 0 até pcSemAbas:<pc> vencer (as próximas não tentam aba de novo).
  async abasDoPc(id) {
    if (!ABAS.ligado) return 0;
    if (ABAS.VOLTA_TELA && await this.semAbasAte(id)) return 0;
    return abasN(await this.s.get('pcInfo:' + id));
  }
  async semAbasAte(id) { const v = await this.s.get('pcSemAbas:' + id); return v && v > Date.now() ? v : 0; }

  // 28AA: onde a tarefa t pode rodar agora (lista SEM t). { dono } = espera por essa; { aba } = vaga de aba;
  // {} = tela livre (ou não usa tela). Sem abas é o telaDe de antes. Com abas: o mesmo cliente + site não junta;
  // só navegador vai para aba (cheias → espera; urgente cai na trava da tela, como hoje); o resto usa a trava.
  async lugarDe(t, id, lista) {
    if (!this.usaTela(t)) return {};
    const n = await this.abasDoPc(id);
    if (n <= 0) { const dono = await this.telaDe(id, lista); return dono ? { dono } : {}; }
    const agora = Date.now();
    const vivas = lista.filter(x => x !== t && this.vivaNaTela(x, id, agora));
    const chave = chaveAba(t);
    const briga = chave && vivas.find(x => chaveAba(x) === chave);
    if (briga) return { dono: briga, motivo: 'mesmo' };
    if (soNavegador(t)) {
      const abas = vivas.filter(x => x.aba);
      if (abas.length < n) return { aba: t.aba || grupoAba(t) };
      if (!t.urgente && !(await this.liberadoAte(id))) return { dono: abas[0], motivo: 'abas', n };   // 33CA: liberado → usa a trava da tela
    }
    const dono = vivas.find(x => !x.aba) || null;
    return dono ? { dono } : {};
  }

  // Grava na tarefa a vaga de aba (ou tira) e devolve quem ela espera (ou null).
  marcarLugar(t, l) {
    if (l.aba && !l.dono) t.aba = l.aba; else delete t.aba;
    return l.dono || null;
  }

  // 24/12: por quem a tarefa espera, por quê e quanto falta (null = não espera a vez). Só lê; nunca lança erro.
  async motivoEspera(t, agora = Date.now()) {
    try {
      if (!FILA.DIZ || !t.aguardando || t.estado !== 'fila') return null;
      const id = t.pc || 'pc1', todas = await this.tarefas(), meu = todas.findIndex(x => x.id === t.id), lista = todas.filter(x => x.id !== t.id), n = await this.abasDoPc(id);
      const l = await this.lugarDe(t, id, lista), off = ABAS.ligado && ABAS.VOLTA_TELA ? await this.semAbasAte(id) : 0;
      const antes = x => !!x.urgente !== !!t.urgente ? !!x.urgente : todas.indexOf(x) < meu;   // a mesma ordem do liberarTela
      const frente = l.dono && !l.motivo ? lista.filter(x => (x.pc || 'pc1') === id && x.aguardando && x.estado === 'fila' && !x.contra && !(n > 0 && soNavegador(x)) && antes(x)) : [];
      const pc = (await this.pcs()).find(p => p.id === id);
      return textoEspera(t, { ...l, ha: l.dono ? this.trabalhou(l.dono, agora) : 0, frente, pc: pc ? (pc.apelido || pc.nome) : 'PC', ligado: (await this.online(id)).online,
        semAbasAte: off ? horaMin(off) : null, porque: n > 0 ? (t.semAba ? 'na aba não deu' : porqueTela(t)) : null });
    } catch (e) { return null; }
  }

  // 28AA: "abas: x de N" (só com o agente dizendo abas > 0).
  async textoAbas(id, lista) {
    const n = await this.abasDoPc(id);
    if (n <= 0) return null;
    const agora = Date.now();
    return 'abas: ' + (lista || []).filter(t => t.aba && this.vivaNaTela(t, id, agora)).length + ' de ' + n;
  }

  // Se a tela do PC ficou livre, começa a próxima tarefa de tela que estava esperando (a mais antiga primeiro).
  async liberarTela(id) {
    const lista = await this.tarefas();
    for (const t of lista) if ((t.pc || 'pc1') === id && t.aguardando && t.estado === 'fila' && velhaDeRisco(t)) {   // 25/12: "sim" ou "publique" velho não sai horas depois
      t.estado = 'erro'; if (!fecharComAntes(t)) { t.resposta = await textoVenceu(this, t); soltarPrint(t); salvarNaQueda(t); }
      for (const k of ['aguardando', 'continuar', 'continuarLimite', 'voltar', 'paradoDesde']) delete t[k];
      t.atualizado = Date.now(); await this.gravarTarefas(lista); this.avisarMudanca(t.id, t);
    }
    const sumiuEm = await this.s.get('pcSumiu:' + id);
    const comecar = (prox, linha) => {
      delete prox.aguardando;
      const esperou = textoEsperou(prox, Date.now());   // 24/12: por quem esperou fica no andamento
      prox.pegouTela = Date.now();   // 18/12: vez justa conta o tempo com a tela desde aqui
      if (prox.paradoDesde) { prox.paradoMs = (prox.paradoMs || 0) + Date.now() - prox.paradoDesde; delete prox.paradoDesde; }
      prox.atualizado = Date.now();
      prox.progresso = (prox.progresso || []).concat(linha + esperou).slice(-PC_MAX_LINHAS);
      const cont = prox.continuar;
      delete prox.continuar;
      const contLimite = prox.continuarLimite;
      delete prox.continuarLimite;
      return cont ? this.itemContinuar(prox, cont, contLimite) : comecaAgora(this.itemNova(prox), prox, sumiuEm);
    };
    const espera = lista.filter(t => (t.pc || 'pc1') === id && t.aguardando && t.estado === 'fila' && !t.contra);   // 22/12 (47): esperando o agente do contra
    if (await this.abasDoPc(id) <= 0) {
      const dono = await this.telaDe(id, lista);
      if (dono) { if (espera.filter(t => anotarEspera(t, dono)).length) await this.gravarTarefas(lista); return; }
      const prox = espera.find(t => t.urgente) || espera[0];   // 18/12: urgente passa na frente
      if (!prox) return;
      delete prox.aba;
      const item = comecar(prox, 'A tela do PC ficou livre: começou agora.');
      await this.gravarTarefas(lista);
      await this.entregar(id, item);
      return;
    }
    // 28AA: com abas, começa (urgente primeiro, depois a mais antiga) cada uma que esperava e agora tem lugar.
    const itens = [];
    let anotou = false;
    for (const t of espera.filter(x => x.urgente).concat(espera.filter(x => !x.urgente))) {
      const l = await this.lugarDe(t, id, lista);
      if (l.dono) { anotou = anotarEspera(t, l.dono) || anotou; continue; }
      this.marcarLugar(t, l);
      itens.push(comecar(t, t.aba ? 'Ganhou uma vaga de aba no navegador: começou agora.' : 'A tela do PC ficou livre: começou agora.'));
    }
    if (!itens.length && !anotou) return;
    await this.gravarTarefas(lista);
    for (const item of itens) await this.entregar(id, item);
  }

  async pedidos(request, json, pc) {
    const c = await request.json().catch(() => ({}));
    const info = {};
    for (const k of ['nome', 'versao', 'claude', 'rodando', 'livres', 'aviso']) {
      if (c[k] !== undefined && ['string', 'number', 'boolean'].includes(typeof c[k])) info[k] = typeof c[k] === 'string' ? c[k].slice(0, 300) : c[k];
    }
    // 28AA: o agente que sabe trabalhar em abas separadas diz quantas (0 a 4). Sem o campo: só a trava da tela.
    if (Number.isInteger(c.ram_pct) && c.ram_pct >= 0 && c.ram_pct <= 100) info.ram_pct = c.ram_pct;   // 23/12: para dizer por que a tarefa espera
    if (Number.isInteger(c.abas) && c.abas >= 0) info.abas = Math.min(ABAS.MAX, c.abas);
    if (c.login && typeof c.login === 'object') info.temLogin = true;   // 26/12: este agente confere o próprio login
    const vistoAntes = await this.s.get('pcVisto:' + pc.id);   // 24/12: ficou 6 h fora → o que esperava vence pela hora do pedido
    if (SEM_DONO.ligado && vistoAntes && Date.now() - vistoAntes >= PC_GUARDADA_MS) await this.s.put('pcSumiu:' + pc.id, Date.now());
    await this.s.put({ ['pcVisto:' + pc.id]: Date.now(), ['pcInfo:' + pc.id]: { ...info, recebido: Date.now() } });
    if (info.temLogin) try { await this.notarLogin(pc, c.login); } catch (e) { /* o login nunca segura a entrega */ }
    // 32AV: o agente pode dizer no "aviso" que está esperando o uso humano; conta para a tarefa dona da tela.
    if (typeof info.aviso === 'string' && falaDeEsperaUso(info.aviso)) {
      const lista = await this.tarefas();
      const dono = await this.telaDe(pc.id, lista);
      const t = dono && lista.find(x => x.id === dono.id);
      if (t && (t.estado === 'rodando' || (t.estado === 'fila' && t.entregue))) { const m = this.marcarUso(t); if ((await this.anotarEsperaUso(t, pc.id)) || m) await this.gravarTarefas(lista); }
    }
    if (Array.isArray(c.ids)) await this.conferirIds(pc.id, c.ids.slice(0, 200).map(String), c.rodando === 0);
    await this.liberarTela(pc.id);  // solta a tela de tarefa morta e começa a próxima que esperava
    const prontos = await this.tirarDaFila(pc.id);
    const paraEle = l => c.solto === true ? l : l.map(({ solto, ...x }) => x);   // 24/12: só o agente que sabe soltar recebe o campo
    if (prontos.length) return json({ tarefas: paraEle(prontos) });
    const lista = await new Promise(resolve => {
      const w = l => { clearTimeout(t); resolve(l); };
      const t = setTimeout(() => {
        this.esperandoPedido[pc.id] = (this.esperandoPedido[pc.id] || []).filter(x => x !== w);
        resolve([]);
      }, PC_ESPERA_MS);
      (this.esperandoPedido[pc.id] = this.esperandoPedido[pc.id] || []).push(w);
    });
    // 25/12: a chave pode ter sido trocada (ou o PC esquecido) durante a espera: não leva nada da fila.
    if (!lista.length && !(await this.pcs()).some(x => x.id === pc.id && x.hash === pc.hash)) return json({ erro: 'PC não ligado' }, 403);
    return json({ tarefas: paraEle(lista.length ? lista : await this.tirarDaFila(pc.id)) });
  }

  // 25/12: chave trocada ou PC esquecido: fecha na hora a espera aberta com a chave velha (senão a próxima tarefa ia para ela).
  soltarEspera(id) { const ws = this.esperandoPedido[id] || []; this.esperandoPedido[id] = []; ws.forEach(w => w([])); }

  // Agente 1.7.0+: a cada busca ele diz quais tarefas tem (rodando, esperando vaga ou com o fim guardado).
  //  - tem: sinal de vida (tarefa calada num comando longo não é dada por morta);
  //  - entregue e ele não tem: a entrega se perdeu (internet caiu na resposta) → manda de novo, até 3 vezes (12 no de só leitura e no de arquivos sem cliente);
  //  - rodando e ele não tem mais: o conector reiniciou no meio → erro, para não segurar a tela nem ficar "rodando" para sempre.
  async conferirIds(id, ids, parado = false) {
    const lista = await this.tarefas();
    const agora = Date.now();
    const tem = new Set(ids);
    const sumiuEm = await this.s.get('pcSumiu:' + id);
    const fila = (await this.s.get('pcFila:' + id)) || [];
    let mudou = false;
    const perdidas = [], empurrar = [];
    for (const t of lista) {
      const cancelar = (t.pc || 'pc1') === id && tem.has(t.id) && !fila.some(x => x.id === t.id) ? cancelarDeNovo(t, agora) : null;   // 24/12
      if (cancelar) { fila.push(cancelar); await this.s.put('pcFila:' + id, fila.slice(-20)); mudou = true; }
      if ((t.pc || 'pc1') !== id || !['fila', 'rodando'].includes(t.estado) || t.aguardando) continue;
      // 27/12: o PC diz que "tem" só porque ainda guarda o fim ANTIGO (o recibo se perdeu na internet); a continuação também se
      // perdeu e a tarefa ficava "na fila" por horas, segurando a tela. Nada rodando lá + fim velho repetido = manda de novo.
      const velho = t.fimVelho || (/mesmo fim de antes/.test((t.progresso || []).filter(x => !/mandando de novo\.$/.test(x)).at(-1) || '') ? t.atualizado || 1 : 0);
      const presa = parado && t.estado === 'fila' && velho && t.entregue && agora - Math.max(t.entregue, velho) > PC_REENTREGAR_MS;
      if (presa) t.fimVelho = velho;   // perdeu de novo no caminho: continua valendo até a nova rodada dar sinal
      if (tem.has(t.id) && !presa) {
        if (agora - (t.vivo || 0) > 60 * 1000 || faltaSinal(t)) { t.vivo = agora; mudou = true; }
        continue;
      }
      // 18/12 (empurrão): o PC parou a tarefa mas o resultado não chegou → continua direto na mesma sessão.
      if (t.estado === 'rodando' && t.empurrar && t.sessao && agora - (t.empurrouEm || 0) > PC_REENTREGAR_MS) {
        empurrar.push([t, t.empurrar]);
        delete t.empurrar; t.estado = 'fila'; contarAuto(t);   // 32AS
        t.empurrouContinuou = true;   // Revisor 24P (bug 7): o "cancelada" que chegar atrasado é ignorado
        t.progresso = (t.progresso || []).concat('Parou o caminho travado: continua na mesma sessão por outro jeito.').slice(-PC_MAX_LINHAS);
        mudou = true;
        continue;
      }
      if (fila.some(x => x.id === t.id && x.tipo !== 'cancelar')) continue;   // ainda vai ser entregue
      if (orfa(t, agora) && fila.length < 20) {   // 24/12: caiu fora da entrega guardada (mais de 20) ou o servidor reiniciou no meio
        fila.push(t.item || this.itemNova(t));
        await this.s.put('pcFila:' + id, fila);
        linhaT(t, 'Estava na fila sem entrega marcada: coloquei de novo na entrega.');
        mudou = true;
      }
      if (!t.entregue || t.contra) continue;
      if (t.estado === 'fila' && agora - t.entregue > PC_REENTREGAR_MS) {
        const maxEntregas = !t.urgente && !(t.rev && t.rev.entrega) && t.antesPrint === undefined && t.antesVolta === undefined && (podeRepetir(t) || !t.cliente && !this.usaTela(t) && !comDinheiroOuPublica(t) && !mudaCoisaDeCliente(t.texto)) ? PC_REENTREGAS_NET : PC_REENTREGAS;
        if ((t.reentregas || 0) < maxEntregas) {
          t.reentregas = (t.reentregas || 0) + 1;
          const denovo = itemDeNovo(t, t.item || comecaAgora(this.itemNova(t), t, sumiuEm, agora));
          t.entregue = 0;
          t.progresso = (t.progresso || []).concat('O PC não recebeu a tarefa: mandando de novo.').slice(-PC_MAX_LINHAS);
          fila.push(denovo);
          await this.s.put('pcFila:' + id, fila.slice(-20));
        } else {
          t.estado = 'erro'; delete t.voltar;
          if (!fecharComAntes(t)) { t.resposta = `O PC não recebeu a tarefa depois de ${maxEntregas} tentativas. Mande de novo.`; soltarPrint(t); salvarNaQueda(t); }
          else await contarMadrugada(this.s, 'volta', 1, agora);   // 33BM
          t.atualizado = agora;
          perdidas.push(t);
        }
        mudou = true;
      } else if (t.estado === 'rodando' && agora - this.sinal(t) > PC_PERDIDA_MS && this.podePasso(t) && autoPode(t, 'passo') && await this.pcDaIdeia(id)) {
        // 22/12 (111): o conector reiniciou no meio → continua a mesma sessão de onde parou (uma vez), em vez de "mande de novo".
        t.passoVoltou = agora; contarAuto(t); t.estado = 'fila'; delete t.empurrar; delete t.ceder; delete t.pausada;
        linhaT(t, 'O conector do PC reiniciou no meio: continuando de onde parou (uma vez só).');
        empurrar.push([t, textoPasso(t, 'reiniciou')]);
        await this.contarIdeia('111 voltou ao passo', t.id + ' (conector reiniciou)');
        mudou = true;
      } else if (t.estado === 'rodando' && agora - this.sinal(t) > PC_PERDIDA_MS) {
        t.estado = 'erro'; delete t.voltar;
        t.resposta = 'O conector do PC reiniciou (ou o PC desligou) no meio desta tarefa e ela parou. O que já tinha sido feito continua feito; confira e mande de novo o que faltar.'; soltarAntes(t); salvarNaQueda(t);
        t.atualizado = agora;
        perdidas.push(t);
        mudou = true;
      }
    }
    if (mudou) await this.gravarTarefas(lista);
    for (const [t, texto] of empurrar) await this.entregar(id, this.itemContinuar(t, texto));
    perdidas.forEach(t => this.avisarMudanca(t.id, t));
  }

  // O que o agente precisa fazer agora: tarefas novas, continuações e cancelamentos ainda não entregues.
  async tirarDaFila(id) {
    const k = 'pcFila:' + id;
    let fila = (await this.s.get(k)) || [];
    if (!fila.length) return [];
    await this.s.put(k, []);
    fila = soAbertas(fila, await this.tarefas(), id);   // 24/12: lida depois de esvaziar, para não perder o que chegar no meio
    const agora = Date.now();
    let bons = fila.filter(x => agora - x.criado < PC_GUARDADA_MS);
    await this.marcarEntregues(bons, fila.filter(x => !bons.includes(x)));
    if (VIGIA.PC_CHEIO !== false && bons.length > 1) bons = await this.ordenarEntrega(bons);
    return bons;
  }

  // 25T: na mesma entrega, continuações (resposta dele, tarefa já começada) e urgentes vão na frente das novas.
  // Item cujo id aparece mais de uma vez (ex.: cancelar + continuar da mesma tarefa) fica onde está.
  async ordenarEntrega(itens) {
    const lista = await this.tarefas();
    const n = {};
    for (const x of itens) n[x.id] = (n[x.id] || 0) + 1;
    const frente = x => n[x.id] === 1 && x.tipo !== 'cancelar' &&
      (x.tipo === 'continuar' || !!(lista.find(t => t.id === x.id) || {}).urgente);
    return itens.filter(frente).concat(itens.filter(x => !frente(x)));
  }

  // Anota a hora da entrega (para reentregar se o PC disser que não recebeu) e fecha as que venceram guardadas.
  async marcarEntregues(itens, vencidos = [], peloRelogio = false) {
    if (!itens.length && !vencidos.length) return;
    const lista = await this.tarefas();
    const agora = Date.now();
    let mudou = false;
    for (const x of itens) {
      if (x.tipo === 'cancelar') continue;
      const t = lista.find(y => y.id === x.id);
      if (t && ['fila', 'rodando'].includes(t.estado)) { t.entregue = agora; mudou = true; }
    }
    for (const x of vencidos) {
      const t = lista.find(y => y.id === x.id);
      if (t && t.estado === 'fila' && x.tipo !== 'cancelar') {
        if (!peloRelogio && await aindaVale(this, t, x, agora)) continue;   // 25/12: o PC estava ligado: não venceu
        t.estado = 'erro'; delete t.voltar;
        if (!fecharComAntes(t)) { t.resposta = await textoVenceu(this, t, agora); soltarPrint(t); salvarNaQueda(t); }
        else await contarMadrugada(this.s, 'volta', 1, agora);   // 33BM
        if (peloRelogio) delete t.aguardando;
        t.atualizado = agora;
        mudou = true;
      }
    }
    if (mudou) await this.gravarTarefas(lista);
  }

  async entregar(id, item) {
    if (item.tipo === 'continuar') {   // guarda para poder mandar de novo se a entrega se perder
      const lista = await this.tarefas();
      const t = lista.find(y => y.id === item.id);
      if (t) { t.item = item; t.entregue = 0; delete t.reentregas; await this.gravarTarefas(lista); }
    }
    const ws = this.esperandoPedido[id] || [];
    if (ws.length) {
      this.esperandoPedido[id] = [];
      await this.marcarEntregues([item]);
      ws.pop()([item]);
      ws.forEach(w => w([]));
      return;
    }
    const k = 'pcFila:' + id;
    const fila = (await this.s.get(k)) || [];
    fila.push(item);
    await this.s.put(k, fila.slice(-20));
  }

  async andamento(request, json, pc) {
    const c = await request.json().catch(() => ({}));
    const id = String(c.id || '');
    const lista = await this.tarefas();
    const t = lista.find(x => x.id === id && (x.pc || 'pc1') === pc.id);
    // 28Y: tarefa que mudou para outro PC pelo botão: o PC antigo, se começou mesmo assim, para.
    if (!t && lista.some(x => x.id === id && x.movidaDe === pc.id)) return json({ ok: true, cancelar: true });
    await this.notarDisco(pc, numDisco(c.disco_gb) ?? lerDisco(String(c.linha || '').slice(0, 300)), lista);   // 33BG
    if (!t) return json({ erro: 'tarefa desconhecida' }, 404);
    if (typeof c.sessao === 'string' && /^[A-Za-z0-9-]{8,80}$/.test(c.sessao)) t.sessao = c.sessao;   // 18/12: se o agente mandar
    if (t.estado === 'cancelada' || ((t.pausada || t.ceder || t.empurrar) && t.estado === 'rodando')) {
      if (c.sessao) await this.gravarTarefas(lista);
      return json({ ok: true, cancelar: true });
    }
    const linha = String(c.linha || '').slice(0, 300);
    delete t.fimRep;   // 24/12: a rodada nova deu sinal: o próximo fim é dela
    if (t.interna && await this.barraInterna(t, lista, pc, linha)) return json({ ok: true, cancelar: true });   // 22/12 (47): só leitor não age
    // 24/12: trabalhando sozinha (sem IA): só sinal de vida. Uma linha que se atualiza; não conta como giro em falso nem é empurrada.
    if (c.solto && typeof c.solto === 'object') {
      const num = (x, max) => Math.max(0, Math.min(max, Math.round(Number(x) || 0)));
      const p = t.progresso || [];
      t.progresso = (t.solto ? p.slice(0, -1) : p).concat(linha).slice(-PC_MAX_LINHAS);
      t.solto = { desde: num(c.solto.desde, Date.now()) || Date.now(), n: num(c.solto.n, 9) || 1, previsto: num(c.solto.previsto, 600) };
      if (!t.comecou) t.comecou = Date.now();
      if (t.estado === 'fila') t.estado = 'rodando';
      t.atualizado = Date.now();
      await this.gravarTarefas(lista);
      return json({ ok: true });
    }
    delete t.solto;
    t.progresso = (t.progresso || []).concat(linha).slice(-PC_MAX_LINHAS);
    { const k = linha.trim().toLowerCase();   // 33BA: conta andamento novo (para saber se a volta teve progresso)
      if (k && !soEspera(k) && (t.sem_pausa ? k !== String(t.progresso.at(-2) || '').trim().toLowerCase() : !(t.vistos || []).includes(k))) t.novos = (t.novos || 0) + 1; }
    if (falaDeEsperaUso(linha)) { this.marcarUso(t); await this.anotarEsperaUso(t, pc.id); }   // 32AV: só conta (grava junto, abaixo)
    else fecharUso(t, Date.now());   // 33BB
    if (!t.comecou) t.comecou = Date.now();   // 18/12: cronômetro (espera x trabalho)
    // 18/12 (conserto 4): passo repetido conta; 40 seguidos sem nada novo → pausa sozinha (vira pergunta, nada se perde).
    if (!t.sem_pausa) {
      const chave = linha.trim().toLowerCase();
      t.vistos = t.vistos || [];
      if (!t.vistos.includes(chave)) { t.vistos.push(chave); if (t.vistos.length > 200) t.vistos.shift(); t.semNovo = 0; }
      else t.semNovo = (t.semNovo || 0) + (/^usando \S+$/.test(chave) ? 0.5 : 1);
      if (t.semNovo >= VIGIA.SEM_PASSO_NOVO && t.estado !== 'cancelada') {
        t.pausada = Date.now();
        t.progresso = t.progresso.concat('Pausei sozinha: ' + VIGIA.SEM_PASSO_NOVO + ' passos seguidos sem nada novo (parecia girando em falso).').slice(-PC_MAX_LINHAS);
        if (t.estado === 'fila') t.estado = 'rodando';
        t.atualizado = Date.now();
        await this.gravarTarefas(lista);
        await this.anotarProblema('pausou_repeticao', t);
        return json({ ok: true, cancelar: true });
      }
    }
    if (t.estado === 'fila') t.estado = 'rodando';
    delete t.fimVelho;
    t.atualizado = Date.now();
    let trocou = false;
    try { trocou = await this.olharCedo(t, linha); } catch (e) { trocou = false; }   // 22/12 (112)
    await this.gravarTarefas(lista);
    return json(trocou ? { ok: true, cancelar: true } : { ok: true });
  }

  async resultado(request, json, pc) {
    const c = await request.json().catch(() => ({}));
    const id = String(c.id || '');
    const lista = await this.tarefas();
    const t = lista.find(x => x.id === id && (x.pc || 'pc1') === pc.id);
    if (!t) return json({ erro: 'tarefa desconhecida' }, 404);
    await this.notarDisco(pc, numDisco(c.disco_gb) ?? lerDisco(String(c.resposta ?? '').slice(0, 20000)), lista);   // 33BG
    delete t.solto;
    let estado = ['feita', 'erro', 'pergunta', 'cancelada'].includes(c.estado) ? c.estado : 'feita';
    // 29AH: o mesmo resultado chegando de novo (a resposta do 1º envio se perdeu e o agente mandou o fim guardado outra
    // vez) não mata a continuação nem soma o gasto 2 vezes. Só com gasto de verdade (tokens): rodada nova nunca tem o
    // mesmo gasto. Desligar: CONTINUACAO.ligado = false.
    const gFim = this.limparGasto(c.gasto);
    try { await this.notarLoginDoFim(pc, estado, c.resposta, gFim); } catch (e) { /* idem */ }
    const chaveFim = CONTINUACAO.ligado !== false && gFim && gFim.tokens > 0
      ? JSON.stringify([estado, String(c.resposta ?? '').slice(0, 2000), c.sessao || '', !!c.limite_tipo, gFim]) : null;
    if ((chaveFim && t.fimVisto === chaveFim) || (CONTINUACAO.ligado !== false && fimRepetido(t, c, estado))) {
      if (t.estado === 'fila') t.fimVelho = Date.now();
      t.progresso = (t.progresso || []).concat('O PC mandou de novo o mesmo fim de antes: ignorei (a tarefa segue como estava).').slice(-PC_MAX_LINHAS);
      await this.gravarTarefas(lista);
      return json({ ok: true, ignorado: true });
    }
    if (chaveFim) t.fimVisto = chaveFim; else delete t.fimVisto;
    delete t.fimVelho;
    // 22/12: tarefa interna do servidor (agente do contra, madrugada): fecha calada, sem aviso, pergunta nem revisor.
    if (t.interna) {
      if (gFim) { t.gasto = gFim; await this.somarGasto(pc.id, t, gFim); }
      if (typeof c.sessao === 'string' && /^[A-Za-z0-9-]{8,80}$/.test(c.sessao)) t.sessao = c.sessao;
      await this.fimInterna(t, lista, pc, t.cancelou ? 'cancelada' : estado, String(c.resposta ?? ''));
      this.avisarMudanca(id, t);
      await this.liberarTela(pc.id);
      return json({ ok: true, interna: true });
    }
    // 33CA: a tarefa estava numa aba e o Playwriter não deu (linha "SEM_ABA: <motivo>" ou campo sem_aba) → não é
    // entrega: volta para a fila como tarefa de tela comum (sem aba), com o que já fez junto, e o PC fica sem abas por
    // ABAS.CASTIGO_MS. Conta 1 volta automática, sem aviso no celular.
    const linhaSemAba = String(c.resposta ?? '').match(/^[\s>*_#-]*SEM_ABA\s*:\**\s*(.*)$/im);
    if (ABAS.ligado && ABAS.VOLTA_TELA && t.aba && !t.rev && t.antesPrint === undefined && estado !== 'cancelada' && !t.cancelou &&
      ['fila', 'rodando'].includes(t.estado) && (linhaSemAba || c.sem_aba)) {
      const motivo = curto(String((linhaSemAba && linhaSemAba[1]) || (typeof c.sem_aba === 'string' ? c.sem_aba : '') || 'o navegador em abas não funcionou').trim(), 200);
      const parcial = String(c.resposta ?? '').replace(/^[\s>*_#-]*SEM_ABA\s*:.*$/gim, '').trim();
      if (typeof c.sessao === 'string' && /^[A-Za-z0-9-]{8,80}$/.test(c.sessao)) t.sessao = c.sessao;
      await this.gastoDaRodada(pc.id, t, c.gasto);
      delete t.aba; delete t.item; delete t.ceder; delete t.cederVez; delete t.pausada; delete t.empurrar;
      t.semAba = motivo;
      contarAuto(t);
      t.estado = 'fila'; t.aguardando = true; t.paradoDesde = Date.now(); t.atualizado = Date.now();
      const feito = parcial ? '\nO que você já tinha feito (não refaça o que já está pronto):\n' + parcial.slice(0, 3000) : '';
      if (t.sessao) t.continuar = ('O navegador em abas (Playwriter) não funcionou: ' + motivo + '. Continue agora pela tela normal (mouse, teclado e navegador), de onde parou, até terminar. Seja direto.' + feito).slice(0, 4000);
      else if (feito) t.extra = (t.extra || '') + '\n\nUma tentativa anterior em aba parou (' + motivo + ').' + feito;
      t.progresso = (t.progresso || []).concat('A aba do navegador não funcionou (' + motivo + '): voltou para a fila e roda pela tela normal.').slice(-PC_MAX_LINHAS);
      const naTela = FILA.URGENTE && t.urgente ? await this.telaDe(pc.id, lista) : null;   // 24/12: urgente que voltou da aba pede a vez, como a que nasce na tela
      if (naTela && !naTela.urgente && !naTela.rev && !naTela.ceder && naTela.estado === 'rodando') { naTela.ceder = Date.now(); linhaT(naTela, 'Vai dar a vez a uma tarefa urgente (' + t.id + ') e continua sozinha depois.'); }
      if (!semAbaSoDela(motivo)) await this.s.put('pcSemAbas:' + pc.id, Date.now() + castigoAba(c.sem_aba_min));   // 22/12: motivo só dela não tira as abas das outras
      await this.gravarTarefas(lista);
      await this.liberarTela(pc.id);
      return json({ ok: true, sem_aba: true });
    }
    // 22/12 (conserto 3): agente antigo pergunta "Continuo esperando?" de tarefa que já diz que terminou → é entrega.
    let falsa = false;
    if (CONSERTOS.FALSA && estado === 'pergunta' && !c.limite_tipo) {
      const pronta = perguntaFalsa(c.resposta);
      if (pronta) { falsa = true; estado = 'feita'; c.resposta = pronta; linhaT(t, 'O PC perguntou "Continuo esperando?", mas a tarefa já tinha terminado: entreguei.'); }
    }
    const antes = t.atualizado;   // 18/12 (empurrão): a parada do empurrão não conta como passo novo
    // Revisor 24P (bug 7): o "cancelada" do empurrão que chega DEPOIS do plano B (que já mandou a continuação) não
    // mata a continuação. Só vale uma vez e nunca para cancelamento do Leonardo, pausa ou ceder.
    if (estado === 'cancelada' && t.empurrouContinuou && !t.cancelou && !t.pausada && !t.ceder && t.estado !== 'cancelada') {
      delete t.empurrouContinuou;
      t.progresso = (t.progresso || []).concat('Chegou atrasado o fim do caminho travado; a continuação segue.').slice(-PC_MAX_LINHAS);
      // Revisor R6: o gasto da rodada velha entra no gasto do dia (a entrega final traz só o da continuação).
      await this.gastoDaRodada(pc.id, t, c.gasto);
      await this.gravarTarefas(lista);
      return json({ ok: true, ignorado: true });
    }
    // Revisor 24P (bug 6): terminou (feita/pergunta/erro) antes de receber o "pare": as marcas de pausa e de dar a
    // vez não valem mais (senão a continuação, depois da resposta dele, era interrompida à toa).
    if (estado !== 'cancelada') { delete t.ceder; delete t.cederVez; delete t.pausada; }
    if (t.estado !== 'cancelada') t.estado = estado;
    t.resposta = String(c.resposta ?? '').slice(0, 20000);
    if (ehComando(t) && t.estado === 'pergunta') { estado = 'erro'; t.estado = 'erro'; }   // comando não tem conversa: pergunta dele não teria como ser respondida
    if (ehComando(t)) {   // 24/12: sem andamento, o trabalho conta da entrega; as figuras vão para a chave delas
      if (!t.comecou) t.comecou = Math.max(t.entregue || 0, t.criado || 0);
      try { await this.guardarFiguras(t, c.figuras); } catch (e) { /* o texto do resultado vale sem a figura */ }
    }
    // Revisor BH: pausa sozinha (girando em falso) no meio de uma volta de conferir/insistir/aguardando fecha feita com a
    // entrega de antes (como o print no AW); cancelada por ele segue cancelada, com a entrega de antes junto.
    const pausaVolta = VOLTA_PERDIDA.ligado && t.antesVolta !== undefined && t.antesPrint === undefined && estado === 'cancelada' && !!t.pausada && !t.cancelou && !t.ceder && !t.empurrar && !t.rev;
    if (pausaVolta) { soltarAntes(t); t.estado = 'feita'; delete t.pausada; await contarMadrugada(this.s, 'volta'); }   // 33BM
    else if (t.cancelou && t.estado === 'cancelada' && t.antesPrint === undefined) soltarAntes(t);
    const antesV = t.antesVolta; delete t.antesVolta; fecharUso(t, Date.now());   // 33BB: a volta chegou e voltou; a espera por uso acabou
    // 23/12: a conferência não apaga mais o que a primeira resposta trazia.
    if (antesV !== undefined && estado === 'feita' && t.estado === 'feita' && !t.rev && t.antesPrint === undefined && (t.insistiu || t.conferiuNegativo)) t.resposta = semPerder(antesV, t.resposta);
    // Revisor AT: a volta do print cobrado (31AP) só traz "print salvo em…": a entrega de verdade é a de antes (vai junto
    // ao aviso, ao ver_tarefa_pc e à revisão). Sem print (erro/pergunta da volta) a tarefa fica feita, com a nota.
    // Revisor AW: a pausa automática no meio da volta do print também fecha como feita (não vira "Continuo?" que, com
    // "Não" ou 24 h, deixava a entrega escondida em antesPrint). Cancelada por ele: segue cancelada, com a entrega.
    // 24/12: a volta "terminou?" (esperava algo de fora) só traz a novidade: ela em cima, a entrega de antes embaixo.
    const daVolta = antesV !== undefined && t.antesPrint === undefined && !t.rev && !!(t.voltar && t.voltar.conferindo) && !(t.provou > t.voltar.conferindo);
    if (daVolta && estado === 'feita' && t.estado === 'feita') t.resposta = juntarVolta(antesV, t.resposta);
    const pausaPrint = t.antesPrint !== undefined && estado === 'cancelada' && !!t.pausada && !t.cancelou && !t.ceder && !t.empurrar && !t.rev;
    const voltouPrint = t.antesPrint !== undefined && ((estado !== 'cancelada' && t.estado !== 'cancelada') || pausaPrint);
    if (voltouPrint) {
      t.resposta = (t.antesPrint + '\n\n' + (estado === 'feita' ? 'Prova: ' : 'Não veio o print: ') + curto(t.resposta, 500)).slice(0, 20000);
      t.estado = 'feita';
      delete t.antesPrint;
      if (pausaPrint) delete t.pausada;
    } else if (t.cancelou && t.estado === 'cancelada') soltarPrint(t);
    // 18/12 (conserto 4): a "cancelada" que veio da pausa automática (não foi o Leonardo) vira pergunta.
    const pausou = !!(t.pausada && t.estado === 'cancelada' && estado === 'cancelada' && !t.cancelou);
    let girou = false;
    // 26/12: a marca da pausa ficava na tarefa e derrubava cada revisão seguinte no 1º passo (7 seguidas numa leitura); o fim
    // repetido era ignorado e, 3 min depois, a tarefa virava "o conector reiniciou". Agora a revisão recomeça limpa, uma vez.
    if (pausou && t.rev && REVISOR.LIMPA_PAUSA !== false) { delete t.pausada; delete t.semNovo; delete t.vistos; t.revGirou = (t.revGirou || 0) + 1; }
    if (pausou) {
      const ultimo = t.resposta ? '\nÚltimo texto do PC: ' + t.resposta.slice(0, 300) : '';
      // a correção girou em falso: a versão reprovada não sai como veio; vai a pendência, sem o que o revisor mandou tirar
      if (t.rev && t.rev.fase === 'corrigir' && REVISOR.NAO_APAGA !== false) { t.estado = 'feita'; t.resposta = 'A correção parou sozinha, girando em falso.'; salvarNaQueda(t); delete t.rev; }
      else if (t.rev) { t.estado = 'feita'; t.resposta = t.rev.entrega + '\n\n(A revisão parou sozinha, girando em falso; entreguei como veio)'; delete t.rev; }
      else if (this.podePasso(t) && autoPode(t, 'passo') && t.antesVolta === undefined && antesV === undefined && await this.pcDaIdeia(pc.id)) girou = true;   // 22/12 (111): volta um passo antes de perguntar
      else { t.estado = 'pergunta'; t.resposta = 'Pausei sozinha: ' + VIGIA.SEM_PASSO_NOVO + ' passos seguidos sem nada novo (parecia girando em falso). O que já fiz continua feito. Continuo de onde parei? 1) Sim 2) Não' + ultimo; }
    }
    if (typeof c.sessao === 'string' && /^[A-Za-z0-9-]{8,80}$/.test(c.sessao)) t.sessao = c.sessao;
    // 18/12 (receitas): guarda a linha "COMO FIZ:" de cada entrega feita (a revisão pode tirar a linha da final).
    if (t.chaveReceita && estado === 'feita') { const cf = lerComoFiz(t.resposta); if (cf) t.comoFiz = cf; }
    // 18/12 (reclamação 19): parou para dar a vez a uma urgente → volta para a fila e continua sozinha depois.
    const cedeu = !!(t.ceder && !pausou && estado === 'cancelada' && !t.cancelou);
    if (cedeu) {
      const porVez = !!t.cederVez;   // 18/12: vez justa (segurou a tela muito tempo com outra esperando)
      const motivo = porVez ? 'a outra tarefa que esperava a tela havia muito tempo' : 'uma tarefa urgente na tela';
      delete t.ceder; delete t.cederVez;
      if (t.sessao) {
        t.estado = 'fila'; t.aguardando = true; t.paradoDesde = Date.now();
        if (porVez) { lista.splice(lista.indexOf(t), 1); lista.push(t); }   // vez justa: vai para o fim da fila
        t.continuar = 'Você foi interrompido para dar a vez a ' + motivo + '. Confira como a tela está e continue de onde parou até terminar. Seja direto.';
        t.progresso = (t.progresso || []).concat('Deu a vez a ' + motivo + ': continua sozinha quando a tela ficar livre.').slice(-PC_MAX_LINHAS);
      } else {
        t.estado = 'pergunta';
        t.resposta = 'Parei para dar a vez a ' + motivo + ' e o PC não mandou como continuar de onde parei. O que já fiz continua feito. Recomeço do início? 1) Sim 2) Não';
      }
    }
    // 18/12 (empurrão): parou porque o servidor pediu para mudar de caminho → continua na mesma sessão com o empurrão.
    const textoEmp = t.empurrar;
    delete t.empurrar;
    const empurrado = !!(textoEmp && !pausou && !cedeu && estado === 'cancelada' && !t.cancelou && t.sessao);
    if (empurrado) {
      t.estado = 'fila';
      t.progresso = (t.progresso || []).concat('Parou o caminho travado: continua na mesma sessão por outro jeito.').slice(-PC_MAX_LINHAS);
    } else if (textoEmp && !pausou && !cedeu && estado === 'cancelada' && !t.cancelou) {
      t.estado = 'pergunta';   // o PC não mandou a sessão: não dá para continuar de onde parou
      t.resposta = 'Fiquei sem passo novo, parei para mudar de caminho e o PC não mandou como continuar de onde parei. O que já fiz continua feito. Recomeço do início? 1) Sim 2) Não';
    }
    if (Array.isArray(c.arquivos)) t.arquivos = [...new Set((voltouPrint || (daVolta && CONSERTOS.NAO_PERDE) ? (t.arquivos || []) : []).concat(c.arquivos.map(x => String(x).slice(0, 300))))].slice(0, 20);   // AT: o print soma
    delete t.item;
    t.atualizado = Date.now();
    // 18/12: erro passageiro (rede, timeout, 429, 5xx) → tenta de novo UMA vez sozinho, sem avisar.
    // 32AS: teto de voltas automáticas. Cada mecanismo que ia voltar sozinho pergunta antes; barrado = anota em teto.
    const teto = [];
    const pode = tipo => { if (autoPode(t, tipo)) return true; teto.push(tipo); return false; };
    const travado = parouNoBloqueio(t);   // 24/12: bloqueio não é erro passageiro
    const retentar = !travado && this.deveRetentar(t, estado, pausou || cedeu || voltouPrint) && pode('retentar');
    // 18/12: voltou "não consegui/não encontrei" → insiste UMA vez na mesma sessão antes de entregar.
    // (a pergunta de limite do tipo segue o caminho dela: continua sozinha ou vai para ele)
    const insistir = !retentar && this.deveInsistir(t, estado, pausou || cedeu || voltouPrint || (estado === 'pergunta' && c.limite_tipo === true)) && pode('insistir');
    // 18/12 (conserto 2): conferente no fim: a resposta traz nome ou dado de outro cliente?
    let conferente = null;
    if (t.cliente && t.estado !== 'cancelada' && !insistir && !retentar && !empurrado) {
      const outros = deOutros(await fichas(this.s), t.resposta + '\n' + (t.arquivos || []).join('\n'), t.cliente);
      if (outros.length) { conferente = 'A resposta desta tarefa da ' + t.cliente + ' cita dado de outro cliente: ' + outros.map(o => o.cliente + ' (' + o.achou + ')').join('; ') + '. Confira se não misturou.'; t.conferente = conferente; }
    }
    // Revisor 24P (bug 4): a retentativa sem sessão vai como nova e precisa da ficha (t.extra) de novo.
    if (!retentar && ['feita', 'erro', 'cancelada'].includes(t.estado)) delete t.extra;
    const { g, custo } = await this.gastoDaRodada(pc.id, t, c.gasto);
    anotarVolta(t, g, custo);
    if (cedeu && t.estado === 'fila') { guardarAntes(t, antesV); await this.gravarTarefas(lista); await this.liberarTela(pc.id); return json({ ok: true, cedeu: true }); }
    // 22/12 (111): erro no meio (que não é login, senha, saldo…) ou girou em falso → volta ao último passo bom e segue por
    // outro caminho dali, na mesma sessão, uma vez. Desligar: PASSO.ligado = false (ou sem_retentar na tarefa).
    if (girou || (!retentar && !insistir && !empurrado && estado === 'erro' && t.estado === 'erro' && !pausou && !cedeu && !voltouPrint && antesV === undefined && !travado && this.podePasso(t) &&
      !NAO_RETENTAR.test(semAcento(t.resposta)) && !DO_LEONARDO.test(semAcento(t.resposta)) && await this.pcDaIdeia(pc.id) && pode('passo'))) {
      t.passoVoltou = Date.now(); contarAuto(t); guardarAntes(t, antesV);
      const texto = textoPasso(t, girou ? 'girou' : 'erro');
      t.estado = 'fila'; delete t.pausada; delete t.semNovo; delete t.vistos;
      linhaT(t, girou ? 'Pausei sozinha: girava em falso. Voltei ao último passo bom e segui por outro caminho (uma vez só).' : 'Deu erro: voltei ao último passo bom e segui por outro caminho dali (uma vez só).');
      await this.gravarTarefas(lista);
      await this.contarIdeia('111 voltou ao passo', t.id + (girou ? ' (girava em falso)' : ' (erro)'));
      await this.entregar(pc.id, this.itemContinuar(t, texto));
      return json({ ok: true, passo: true });
    }
    // Retentativa: como o insistir, fica "fila" e segura a vez da tela (não libera nem avisa). Com sessão continua
    // de onde parou; sem sessão manda de novo como nova.
    if (retentar) {
      t.retentou = Date.now(); contarAuto(t); guardarAntes(t, antesV);
      t.erroPassageiro = String(t.resposta || '').slice(0, 300);
      t.estado = 'fila';
      t.progresso = (t.progresso || []).concat('Deu um erro passageiro: tentei de novo sozinho (uma vez só).').slice(-PC_MAX_LINHAS);
      await this.gravarTarefas(lista);
      await this.anotarProblema('retentou', t);
      await this.entregar(pc.id, t.sessao ? this.itemContinuar(t, textoRetentar(t.resposta)) : this.itemNova(t));
      return json({ ok: true, retentou: true });
    }
    if (empurrado) {
      contarAuto(t);   // 32AS: o empurrão já foi liberado pelo teto no vigiar (podeEmpurrar); aqui só conta
      guardarAntes(t, antesV);   // Revisor BS
      t.atualizado = antes;   // o vigiar só considera "passo novo" o andamento que vier depois do empurrão
      await this.gravarTarefas(lista);
      await this.entregar(pc.id, this.itemContinuar(t, textoEmp));
      return json({ ok: true, empurrou: true });
    }
    // Como a continuação por limite: fica "fila" e entregue = 0, então segura a vez da tela (não libera nem avisa).
    if (insistir) {
      const perg = estado === 'pergunta';
      t.insistiu = Date.now(); contarAuto(t); guardarAntes(t, antesV); abrirVolta(t, 'tente de novo');
      t.estado = 'fila';
      t.progresso = (t.progresso || []).concat(perg ? 'Perguntou onde está algo: pedi para procurar sozinho antes de perguntar (uma vez só).'
        : 'Disse que não conseguiu: pedi para tentar mais 2 caminhos antes de entregar (uma vez só).').slice(-PC_MAX_LINHAS);
      if (perg) await this.apagarToques(t.id);   // botões de uma pergunta anterior desta tarefa não valem mais
      await this.gravarTarefas(lista);
      await this.anotarProblema('insistiu', t);
      await this.entregar(pc.id, this.itemContinuar(t, perg ? TEXTO_INSISTIR_PERGUNTA : textoInsistir(t, TEXTO_INSISTIR, TEXTO_INTEIRA)));
      return json({ ok: true, insistiu: true });
    }
    // 28Z: feita com conclusão negativa/alerta grave sem prova → confere de outros 2 jeitos (uma vez), antes da revisão.
    if (this.deveConferir(t, estado, pausou || cedeu || empurrado || voltouPrint || falsa) && pode('conferir')) {
      t.conferiuNegativo = Date.now(); contarAuto(t); guardarAntes(t, antesV); abrirVolta(t, 'confira de 2 jeitos');
      t.estado = 'fila';
      t.progresso = (t.progresso || []).concat('Concluiu algo negativo sem prova: pedi para conferir de outros 2 jeitos (uma vez só).').slice(-PC_MAX_LINHAS);
      await this.gravarTarefas(lista);
      await this.anotarProblema('conferir_negativo', t);
      await this.entregar(pc.id, this.itemContinuar(t, TEXTO_CONFERIR));
      return json({ ok: true, conferindo: true });
    }
    // 31AP: mexeu na tela e não mandou print → pede o print UMA vez (peso leve, sem mudar nada), antes da revisão.
    if (this.devePrint(t, estado, pausou || cedeu || empurrado, daVolta ? c.arquivos : t.arquivos) && pode('print')) {
      t.pediuPrint = Date.now(); contarAuto(t); abrirVolta(t, 'print');
      t.antesPrint = String(t.resposta || '').slice(0, 19000);   // Revisor AT: a entrega de verdade (a volta só traz o print)
      t.estado = 'fila';
      t.progresso = (t.progresso || []).concat('Mexeu na tela e não mandou print: pedi o print do resultado (uma vez só).').slice(-PC_MAX_LINHAS);
      await this.gravarTarefas(lista);
      await this.entregar(pc.id, { ...this.itemContinuar(t, textoPrint(t), PRINT_PROVA.LIMITE_MIN), peso: 'leve' });
      return json({ ok: true, pedindo_print: true });
    }
    // 22/12 (35): bronca que virou prova (só dinheiro, publicação e tarefa grande) → reprovou: corrige UMA vez.
    if (estado === 'feita' && t.estado === 'feita' && !t.rev && !voltouPrint && !t.cancelou && !ehComando(t)) {
      const falhou = await this.conferirProvas(t);
      if (falhou.length && !t.provou && t.sessao && pode('prova')) {
        t.provou = Date.now(); contarAuto(t); guardarAntes(t, antesV); abrirVolta(t, 'prova');
        t.estado = 'fila';
        linhaT(t, 'Não passou na prova (' + falhou.map(x => x.id).join(', ') + '): pedi para corrigir só isso (uma vez só).');
        await this.gravarTarefas(lista);
        await this.entregar(pc.id, { ...this.itemContinuar(t, textoProva(falhou)), peso: 'leve' });
        return json({ ok: true, prova: true });
      }
      if (falhou.length) t.resposta = (t.resposta + '\n\n(Prova que ainda não passou: ' + falhou.map(x => x.regra).join('; ') + ')').slice(0, 20000);
    }
    // 18/12: entregou "aguardando" algo de fora (e ainda há volta): a revisão fica para a entrega final.
    const espera = t.estado === 'feita' && !t.rev && this.podeVoltar(t) && esperaDeFora(t);
    const aindaVolta = espera && (!t.voltar || t.voltar.vezes < VIGIA.VOLTAR_MIN.length) && autoPode(t, 'voltar');
    // 18/12 (conserto 3): revisor. Enquanto revisa, a tarefa segue "rodando" e nada é avisado.
    if (teto.length) t.tetoPend = [...new Set([...(t.tetoPend || []), ...teto])];   // 32AS: a nota sai depois da revisão
    const rev = aindaVolta ? null : await this.revisar(t, pc, g && { ...g, custo_usd: custo });
    if (rev) { await this.gravarTarefas(lista); await this.entregar(pc.id, rev); return json({ ok: true, revisando: true }); }
    // Esteira: parou só porque bateu o limite curto do tipo (agente 1.10.0+ manda limite_tipo) → continua UMA vez
    // sozinha, com o limite de sempre (45 min), sem perguntar ao Leonardo. Na segunda vez fica a pergunta.
    let continuou = false, semPerg = false;
    // 33AX: pedido "não pergunte / está dormindo" (ou sem_perguntar) → depois da 1ª, continua de novo se a pergunta é só
    // "Continuo? Sim/Não" (sem dinheiro, publicar, pagar, apagar, mensagem nem outra escolha), dentro do teto AUTO.MAX.
    const primeira = !t.continuou && (t.limite_min || LIMITE_MAX_MIN) < LIMITE_MAX_MIN;
    // 33BA: sem tela (editor, arquivos, manutenção) e sem a frase → também continua, se a última volta teve progresso.
    const marcaResp = x => String(x || '').replace(/\s+/g, ' ').trim().slice(0, 2000);
    const progrediu = (t.novos || 0) > (t.novosMarca || 0) || (t.respMarca !== undefined && marcaResp(t.resposta) !== t.respMarca);
    const semTela = !primeira && SEM_PERGUNTAR.ligado !== false && SEM_PERGUNTAR.SEM_TELA !== false && !t.sem_perguntar && !this.usaTela(t) && progrediu && soContinuar(t.resposta);
    const deNovo = semTela || (!primeira && SEM_PERGUNTAR.ligado !== false && !!t.sem_perguntar && soContinuar(t.resposta));
    if (c.limite_tipo === true && t.estado === 'pergunta' && t.sessao && (primeira || deNovo) && pode('limite')) {
      t.continuou = Date.now(); contarAuto(t); guardarAntes(t, antesV);
      t.estado = 'fila';
      t.novosMarca = t.novos || 0; t.respMarca = marcaResp(t.resposta);   // 33BA: a próxima volta compara com esta
      if (semTela) {
        semPerg = 'sem_tela'; t.semTelaSozinha = (t.semTelaSozinha || 0) + 1;
        t.progresso = (t.progresso || []).concat('Bateu o limite de novo; tarefa sem tela e com andamento novo: continuou sozinha (volta ' + t.voltasAuto + ' de ' + AUTO.MAX + ').').slice(-PC_MAX_LINHAS);
      } else if (deNovo) {
        semPerg = true; t.semPerguntar = (t.semPerguntar || 0) + 1;
        t.progresso = (t.progresso || []).concat('Bateu o limite de novo e o pedido diz para não perguntar: continuou sozinha (volta ' + t.voltasAuto + ' de ' + AUTO.MAX + ').').slice(-PC_MAX_LINHAS);
      } else t.progresso = (t.progresso || []).concat('Bateu o limite de ' + t.limite_min + ' min' + (t.limiteMotivo ? '' : ' do tipo') + ': continuou sozinha (uma vez, até ' + LIMITE_MAX_MIN + ' min).').slice(-PC_MAX_LINHAS);
      continuou = true;
      await contarMadrugada(this.s, 'cont');   // 33BM: conta para a linha do bom dia
      // 33BK: o PC recebe LIMITE_MAX_MIN nesta continuação; a tarefa passa a mostrar esse mesmo número (a pergunta
      // "Acabou o tempo da tarefa (45 min)" e o estado_pc diziam números diferentes). limiteTipo guarda o do tipo.
      if (LIMITE_REAL.CONTINUACAO && t.limite_min && t.limite_min !== LIMITE_MAX_MIN) {
        const antes = t.limite_min;
        if (!t.limiteTipo) t.limiteTipo = antes;
        t.limite_min = LIMITE_MAX_MIN;
        t.limiteMotivo = (t.limiteMotivo ? t.limiteMotivo + '; ' : '') + 'bateu ' + antes + ' min e continuou sozinha até ' + LIMITE_MAX_MIN + ' min';
      }
    }
    // Confere de novo depois da revisão também (a entrega final revisada pode seguir "aguardando").
    const volta = continuou ? null : this.marcarVolta(t, t.estado === 'feita' && !t.rev && this.podeVoltar(t) && esperaDeFora(t));
    if (volta && volta.teto) teto.push('voltar');
    // 32AS: bateu o teto → entrega como está (feita/erro/pergunta), com a nota, e anota "muitas voltas" no o que melhorar.
    const barrou = [...new Set([...(t.tetoPend || []), ...teto])];
    if (!continuou) delete t.tetoPend;
    const notaT = barrou.length && !continuou && t.estado !== 'cancelada' ? notaTeto(t.voltasAuto || 0) : '';
    if (notaT) {
      t.tetoAuto = { n: t.voltasAuto || 0, barrou };
      // (na pergunta a nota não entra na resposta: estragaria as opções "1) … 2) …"; vai no aviso e no ver_tarefa_pc)
      if (!(volta && volta.teto) && t.estado !== 'pergunta') t.resposta = (t.resposta + '\n\n(' + notaT + ')').slice(0, 20000);
      t.progresso = (t.progresso || []).concat(notaT.replace(/\.$/, '') + ' (teto: ' + t.tetoAuto.barrou.join(', ') + ').').slice(-PC_MAX_LINHAS);
    }
    if (!continuou && !(volta && volta.min) && !ehComando(t)) marcarParada(t, pc);   // 24/12: "Parou em: ..." na 1ª linha
    if (daVolta && t.estado === 'erro') t.resposta = juntarVolta(antesV, t.resposta);   // a volta deu erro: o que já estava feito aparece junto
    if (t.estado === 'pergunta' && !t.pergDesde) t.pergDesde = Date.now();
    if (CRONO.PERGUNTA_FORA && t.estado === 'pergunta' && !t.comecou) t.comecou = comecoAte(t, t.pergDesde);   // 32AY
    // Com volta marcada o cronômetro só fecha na entrega final (a espera entre as voltas conta como espera).
    if ((t.estado === 'feita' && !(volta && volta.min)) || t.estado === 'erro') await this.anotarTempo(pc.id, t);
    await this.gravarTarefas(lista);
    if (continuou) {
      await this.entregar(pc.id, this.itemContinuar(t, 'Continue de onde parou e termine a tarefa. Seja direto.', LIMITE_MAX_MIN));
      if (semPerg) await this.anotarProblema(semPerg === 'sem_tela' ? 'sem_tela' : 'sem_perguntar', t);   // 33AX/33BA: conta no o que melhorar
      return json({ ok: true, continuou: true, ...(semPerg === 'sem_tela' ? { sem_tela: true } : semPerg ? { sem_perguntar: true } : {}) });
    }
    // 22/12 (18, 20, 21): pergunta sem risco: a resposta que vale sempre responde sozinha; senão, palpite com relógio.
    if (t.estado === 'pergunta') {
      let sozinho = false;
      try { sozinho = await this.perguntaNasceu(t, lista); if (!sozinho) await this.gravarTarefas(lista); }   // sozinho: o continuarComResposta já gravou (gravar de novo apagaria a entrega)
      catch (e) { sozinho = false; }
      if (sozinho) { await this.liberarTela(pc.id); return json({ ok: true, respondi: true }); }
    } else { delete t.palpite; delete t.aposta; delete t.ideias; }
    if (['feita', 'erro'].includes(t.estado) && !(volta && volta.min) && !ehComando(t)) {   // 22/12 (112, 125, 34): aprende com o fim da tarefa
      await this.aprenderCedo(t, foiRuim(t)); await this.anotarMetodos(t, foiRuim(t)); await this.gravarTarefas(lista); await this.anotarDiario(t);
    }
    const assistida = !!(this.esperandoFim[id] || []).length;   // 24/12: a conversa está esperando a resposta agora
    this.avisarMudanca(id, t);
    await this.liberarTela(pc.id);
    if (ehComando(t) && assistida && !conferente) return json({ ok: true });   // já chegou na conversa: não apita no celular dele
    if (!ehComando(t)) { await this.anotarLogin(pc.id, t); await anotarBloqueio(this.s, pc.id, t, this.usaTela(t)); }   // 18/12 (27X): saúde dos logins
    // 18/12 (o que melhorar): erro, pergunta e "não consegui" mesmo depois de insistir.
    if (t.estado === 'erro' || t.estado === 'pergunta') await this.anotarProblema(t.estado, t);
    if (t.insistiu && ['feita', 'erro'].includes(t.estado) && desistiu(t.resposta)) await this.anotarProblema('desistiu', t);
    if (notaT) await this.anotarProblema('muitas_voltas', t);
    // 18/12 (receitas): feita de verdade (sem "aguardando" pendente, sem conferente apitando) → guarda como fez.
    if (t.estado === 'feita' && !(volta && volta.min) && !conferente) { try { await this.guardarReceita(pc.id, t); } catch (e) { /* sem receita */ } }
    if (conferente) await this.anotarProblema('cliente_misturado', t);
    if (conferente) { try { await this.avisar(conferente + '\n' + tapar(t.texto).slice(0, 80) + ' (id ' + t.id + ')', 'Conferente: possível mistura de clientes'); } catch (e) { /* sem aviso */ } }
    // Aviso no celular (o mesmo canal ntfy do carro), se ele estiver configurado.
    if (t.estado === 'feita' || t.estado === 'pergunta' || t.estado === 'erro') {
      const quem = pc.apelido || pc.nome;
      // 18/12: o aviso já diz quantas outras esperam por ele (a lista única fica em perguntas_pc e no painel).
      const outras = lista.filter(x => x.estado === 'pergunta' && x.id !== t.id).length;
      const rodape = outras ? '\n(' + (outras + (t.estado === 'pergunta' ? 1 : 0)) + ' tarefa(s) esperando você no total)' : '';
      let titulo, texto;
      if (t.estado === 'pergunta') {
        // 18/12 (ele manda "?" do celular): o aviso traz a própria pergunta, as opções, o PC e o número (P2).
        const p = lerPergunta(tapar(t.resposta));   // tapa antes de cortar
        const num = t.num ? 'P' + t.num : '';
        titulo = (temDinheiro(t.texto + '\n' + (t.resposta || '')) ? 'Dinheiro em jogo: p' : 'P') + 'ergunta do ' + quem + (num ? ' (' + num + ')' : '') + (pausou ? ' — pausada' : '');
        let toques = null;
        try { toques = await this.criarToques(t, lerPergunta(t.resposta), titulo); } catch (e) { toques = null; }   // o botão manda a opção inteira ao PC
        texto = (num ? num + ' · ' : '') + p.pergunta + (p.opcoes.length ? '\n' + p.opcoes.join('\n') : '') + (notaT ? '\n' + notaT : '') + this.textoPalpite(t) +
          '\nPedido: ' + curto(tapar(t.texto), 70) + ' (id ' + t.id + ')\nResponda pelo Claude: "' + (num || t.id) + ': sua resposta"' + (toques ? ' ou toque numa opção.' : '.') + rodape;
        let r = null;
        try { r = await this.avisar(texto, titulo, { tarefa: t.id, prioridade: 4, chave: 'pergunta ' + (t.pergDesde || ''), ...(toques ? { actions: toques.actions } : {}) }); } catch (e) { /* sem aviso */ }
        // Aviso repetido (não saiu): os botões novos não existem no celular; os do aviso que saiu continuam valendo.
        // Saiu: só os botões novos valem (os de um aviso anterior desta tarefa saem).
        if (toques) { try { if (r && r.repetido) { const l = await this.toques(); toques.novos.forEach(h => delete l[h]); await this.s.put('pcToques', l); } else await this.apagarToques(t.id, toques.novos); } catch (e) { /* nada */ } }
        return json({ ok: true });
      } else {
        titulo = (volta && volta.min ? 'esperando algo de fora (confiro de novo em ' + volta.min + ' min)' : t.estado === 'feita' ? 'tarefa pronta' : 'tarefa com erro') + ' — ' + quem;
        // 18/12: entregue "aguardando": o aviso diz que o servidor confere de novo sozinho (ele não precisa cobrar).
        const nota = !volta ? '' : volta.min ? '\nConfiro de novo sozinho às ' + hora(t.voltar.em) + ' (em ' + volta.min + ' min; volta ' + volta.vezes + ' de ' + VIGIA.VOLTAR_MIN.length + ').'
          : '\n' + (volta.teto ? notaT.replace(/\.$/, '') : 'Parei de conferir sozinho depois de ' + volta.vezes + ' voltas') + ' e ainda estava esperando. Confira você ou mande de novo.';
        const jaTentou = t.estado === 'erro' && t.retentou ? '\nJá tentei de novo sozinho uma vez (parecia erro passageiro) e falhou de novo.' : '';
        // 32AS: a nota do teto vai numa linha própria (no fim da resposta podia ser cortada).
        const resp = tapar(notaT && !volta ? String(t.resposta || '').replace('\n\n(' + notaT + ')', '') : String(t.resposta || '')), ped = tapar(t.texto);
        texto = (AVISO_LIMPO.ligado ? cortarPalavra(ped, AVISO_LIMPO.PEDIDO) + ' — ' + limparAviso(resp) : ped.slice(0, 80) + ' — ' + resp.slice(0, 160)) + nota + jaTentou + (notaT && !volta ? '\n' + notaT : '') + rodape;
      }
      // 18/12: pergunta e erro com prioridade 4 (como antes); pronta com 3 (menos barulho).
      try { await this.avisar(texto, titulo, { tarefa: t.id, prioridade: t.estado === 'feita' ? 3 : 4 }); } catch (e) { /* sem aviso */ }
    }
    return json({ ok: true });
  }

  // 18/12: insistir só em feita/erro que desistiu, com sessão, 1 vez; nunca em pausa/cedeu/revisor/cancelada,
  // editor, manutenção ou com sem_insistir (pedido do Leonardo para aceitar o "não dá" de primeira).
  // Revisor R (R9): também pergunta "não achei, onde está?", se não tem dinheiro, nada perigoso nem escolha dele.
  deveInsistir(t, estado, parouSozinha) {
    const ok = ['feita', 'erro', 'pergunta'];
    if (!ok.includes(estado) || !ok.includes(t.estado)) return false;
    if (parouSozinha || t.rev || t.cancelou || t.insistiu || !t.sessao || t.sem_insistir) return false;
    if (CONSERTOS.UMA_CONFERIDA && t.conferiuNegativo && t.estado === 'feita') return false;   // 23/12: já conferiu de 2 jeitos
    if (t.estado === 'pergunta') {
      const r = semAcento(t.resposta);
      if (temDinheiro(t.texto + '\n' + (t.resposta || '')) || TOQUE_PERIGO.test(semAcento(t.texto)) || TOQUE_PERIGO.test(r)) return false;
      if (ESCOLHA_DELE.test(r) || esperaDeFora(t)) return false;
      if (t.urgente || !PERG_ONDE.test(r) || PERG_LICENCA.test(r) || PERG_SIM_NAO.test(r)) return false;
    }
    // Revisor 24P (bug 3): "não foi possível ainda: aguardando análise" é espera de fora → a volta sozinha cuida
    // (insistir aqui podia subir o anúncio de novo, duplicado).
    if (t.estado === 'feita' && esperaDeFora(t) && this.podeVoltar(t)) return false;   // (erro não volta: insiste)
    if (t.pasta === 'editor' || t.tipo === 'manutencao' || t.soCaminho || t.tipo === 'video') return false;
    if (!desistiu(semAntes(t.resposta))) return false;
    const porque = porQueNaoInsistir({ ...t, resposta: semAntes(t.resposta) }) || parouNoBloqueio(t);   // 24/12
    if (porque) linhaT(t, 'Não mandei tentar de novo: ' + porque + '.');
    return !porque;
  }

  // 28Z: conferir o negativo só em feita, com sessão, 1 vez; nunca depois do insistir, na revisão, editor, vídeo,
  // manutenção, arquivo que só lista, parada do Leonardo (senha etc.), espera de fora, sem_conferir/sem_insistir/sem_ceder/sem_pausa.
  deveConferir(t, estado, parouSozinha) {
    t = { ...t, resposta: semAntes(t.resposta) };
    if (!CONFERIR_NEGATIVO.ligado || estado !== 'feita' || t.estado !== 'feita') return false;
    if (parouSozinha || t.rev || t.cancelou || t.insistiu || t.conferiuNegativo || !t.sessao) return false;
    if (t.sem_conferir || t.sem_insistir || t.sem_ceder || t.sem_pausa) return false;
    if (t.pasta === 'editor' || t.tipo === 'manutencao' || t.soCaminho || t.tipo === 'video') return false;
    if (t.tipo === 'arquivos' && /\blist(a|e|ar|em|agem)\b/.test(semAcento(t.texto))) return false;
    if (DO_LEONARDO.test(semAcento(t.resposta)) || (esperaDeFora(t) && this.podeVoltar(t))) return false;
    return negativoSemProva(t.resposta) && !parouNoBloqueio(t);
  }

  // 31AP: print cobrado só em feita de tela (tipo "tela", não editor/vídeo/manutenção/arquivo/só leitura) que mexeu em
  // algo, com sessão, 1 vez; nunca depois do insistir/conferir negativo, na revisão, espera de fora, parada do Leonardo,
  // com sem_print, ou quando a resposta diz que não mudou nada.
  devePrint(t, estado, parouSozinha, arquivos = t.arquivos) {
    t = { ...t, resposta: semAntes(t.resposta) };
    if (!PRINT_PROVA.ligado || estado !== 'feita' || t.estado !== 'feita') return false;
    if (parouSozinha || t.rev || t.cancelou || t.insistiu || t.conferiuNegativo || t.pediuPrint || !t.sessao || t.sem_print) return false;
    if (!this.usaTela(t) || t.soCaminho || t.tipo !== 'tela' || t.pasta === 'editor' || soLeitura(t.texto) || soOlhou(t)) return false;
    if (!pedeAcao(t.texto) && !MEXEU.test(semAcento(t.resposta))) return false;
    if (parouNoBloqueio(t) && !MEXEU.test(semAcento(t.resposta))) return false;   // 24/12: parou no bloqueio e não mexeu em nada
    if (DO_LEONARDO.test(semAcento(t.resposta)) || (esperaDeFora(t) && this.podeVoltar(t))) return false;
    return semPrintDoQueMexeu(t.resposta, arquivos);
  }

  // 18/12: retentar só erro que parece passageiro, 1 vez; nunca em pausa/cedeu/revisor/cancelada, urgente que já
  // passou do limite de tempo, nem com sem_retentar (desliga). Login, senha, saldo, pagamento etc. não retentam.
  deveRetentar(t, estado, parouSozinha, agora = Date.now()) {
    if (estado !== 'erro' || t.estado !== 'erro') return false;
    if (parouSozinha || t.rev || t.cancelou || t.retentou || t.sem_retentar) return false;
    if (t.urgente && t.limite_min && agora - (t.comecou || t.criado || agora) > t.limite_min * 60e3) return false;
    return passageiro(t.resposta);
  }

  // ---------------------------------------------------------------- volta sozinha (18/12)
  // Reclamação do Leonardo: o agente larga a tela e termina "aguardando X" (análise, upload, render, código),
  // mas ninguém voltava depois e ele tinha que cobrar. Agora o servidor marca a volta e o vigiar() confere de novo
  // na MESMA sessão (10, 20 e 30 min depois de cada entrega; no máximo 3 voltas). Precisa da sessão para continuar
  // de onde parou; editor e sem_voltar ficam de fora.
  podeVoltar(t) { return !!t.sessao && t.pasta !== 'editor' && !t.sem_voltar; }

  // Chamada no fim de resultado(). Devolve null (nada a ver com volta), { min, vezes } (marcou) ou { parou, vezes }.
  marcarVolta(t, espera) {
    const linha = x => { t.progresso = (t.progresso || []).concat(x).slice(-PC_MAX_LINHAS); };
    if (!espera) {                                   // terminou de verdade, perguntou, deu erro ou foi cancelada
      if (t.voltar) { t.voltas = t.voltar.vezes; delete t.voltar; }
      return null;
    }
    const feitas = t.voltar ? t.voltar.vezes : 0;    // voltas já mandadas
    const noTeto = feitas < VIGIA.VOLTAR_MIN.length && !autoPode(t, 'voltar');   // 32AS: teto de voltas automáticas
    if (feitas >= VIGIA.VOLTAR_MIN.length || noTeto) {
      delete t.voltar; t.voltas = feitas; t.voltarParou = true;
      linha('Parei de conferir sozinho depois de ' + feitas + ' voltas (ainda esperando).');
      return noTeto ? { parou: true, vezes: feitas, teto: true } : { parou: true, vezes: feitas };
    }
    const min = VIGIA.VOLTAR_MIN[feitas];
    const agora = Date.now();
    t.voltar = { em: agora + min * 60e3, vezes: feitas + 1, oque: oqueEspera(t), desde: agora };
    linha('Esperando algo de fora: confiro de novo sozinho em ' + min + ' min (volta ' + (feitas + 1) + ' de ' + VIGIA.VOLTAR_MIN.length + ').');
    return { min, vezes: feitas + 1 };
  }

  // Chamada pelo vigiar(): as voltas que chegaram na hora reabrem na mesma sessão, como responder_tarefa_pc reabre
  // uma pergunta. Tarefa de tela respeita a vez: tela ocupada (ou outras já esperando) → entra no fim da fila.
  async voltarAgora(agora = Date.now()) {
    const lista = await this.tarefas();
    const prontas = lista.filter(t => t.estado === 'feita' && t.voltar && t.voltar.em && agora >= t.voltar.em);
    if (!prontas.length) return [];
    const pcs = await this.pcs();
    const mandar = [], filas = new Set(), ids = [];
    for (const t of prontas) {
      const id = t.pc || 'pc1';
      if (!pcs.some(p => p.id === id) || !this.podeVoltar(t)) { delete t.voltar; continue; }
      const v = t.voltar;
      const texto = textoVoltar(v.oque);
      guardarAntes(t);   // 33BB
      t.estado = 'fila';
      t.paradoMs = (t.paradoMs || 0) + Math.max(0, agora - (v.desde || agora));   // cronômetro: entre voltas é espera
      t.voltar = { vezes: v.vezes, oque: v.oque, conferindo: agora };
      contarAuto(t);   // 32AS
      delete t.pausada; delete t.semNovo; delete t.vistos;
      t.atualizado = agora;
      t.progresso = (t.progresso || []).concat('Volta ' + v.vezes + ' de ' + VIGIA.VOLTAR_MIN.length + ': conferindo se terminou o que estava esperando.').slice(-PC_MAX_LINHAS);
      ids.push(t.id);
      await this.anotarProblema('voltou', t);
      const outros = lista.filter(x => x !== t);
      const lugar = await this.lugarDe(t, id, outros);
      const dono = lugar.dono || null;
      const esperam = this.usaTela(t) && !lugar.aba && outros.some(x => (x.pc || 'pc1') === id && x.aguardando && x.estado === 'fila');
      if (dono || esperam) {                         // não fura a fila: vai para o fim
        delete t.aba;
        t.aguardando = true; t.paradoDesde = agora; t.continuar = texto;
        lista.splice(lista.indexOf(t), 1); lista.push(t);
        if (!dono) filas.add(id);
      } else { this.marcarLugar(t, lugar); mandar.push([id, t, texto]); }
    }
    await this.gravarTarefas(lista);
    for (const [id, t, texto] of mandar) await this.entregar(id, this.itemContinuar(t, texto));
    for (const id of filas) await this.liberarTela(id);
    return ids;
  }

  // ---------------------------------------------------------------- revisor (conserto 3)
  // Devolve o item a mandar ao PC (revisão ou correção) ou null quando a tarefa segue o caminho normal.
  // 24/12: voltou só o remendo, ou caiu no meio: a entrega pronta vai junto, com a pendência (revisao_salva.js).
  async revisar(t, pc, g) {
    const antes = t.rev && { ...t.rev, veio: t.resposta }, item = await this.revisarPasso(t, pc, g);
    return salvarCorrecao(t, antes) ? null : item;
  }
  async revisarPasso(t, pc, g) {
    if (!t.revisar || t.estado === 'cancelada') return null;
    const r = t.rev;
    if (r && g) r.gasto = Math.round(((r.gasto || 0) + g.custo_usd) * 10000) / 10000;
    const linha = x => { t.progresso = (t.progresso || []).concat(x).slice(-PC_MAX_LINHAS); };
    // 24/12: itens marcados e, fora do Opus (a revisão roda no modelo menor), o conserto sai na mesma volta.
    const novo = VOLTAS.ligado !== false && REVISOR.UMA_VEZ, umaVolta = novo && VOLTAS.UMA_VOLTA !== false && !/opus|fable/.test((t.gasto && t.gasto.modelo) || '') && t.peso !== 'forte';
    const revisao = volta => { abrirVolta(t, 'revisão'); return { ...this.itemContinuar(t, (umaVolta ? textoRevisao(volta).replace(/ Nada mais\.$/, '') : textoRevisao(volta)) + (novo && VOLTAS.FORMA !== false ? TEXTO_MARCAS : '') + (umaVolta ? TEXTO_UMA_VOLTA : ''), REVISOR.LIMITE_REVISAO_MIN), peso: 'leve' }; };
    const fechar = nota => {
      t.estado = 'feita';
      t.resposta = (r.entrega + (r.hora ? '\n' + r.hora : '') + '\n\n(' + nota + ')').slice(0, 20000);
      t.revisao = nota;
      delete t.rev;
      linha(nota);
    };
    if (!r) {                                   // primeira entrega: guarda e manda revisar
      if (t.estado !== 'feita' || !t.sessao) return null;
      if (REVISOR.LIMPA_PAUSA !== false && t.revGirou > 1) { linha('A revisão parou 2 vezes: não reviso de novo.'); return null; }
      t.rev = { entrega: t.resposta, revisoes: 1, fase: 'revisar' };
      t.estado = 'rodando';
      linha('Entrega pronta: revisando antes de entregar (revisão 1 de ' + maxRevisoes() + ', modelo menor).');
      return revisao(1);
    }
    if (r.fase === 'corrigir') {                // voltou a correção
      if (t.estado !== 'feita') return null;    // pergunta/erro na correção: vai para o Leonardo como sempre
      r.entrega = t.resposta;
      if (r.revisoes >= maxRevisoes()) { fechar('Revisão: conferi uma vez e corrigi: ' + String(r.itens || '').replace(/\s+/g, ' ').trim().slice(0, 300)); return null; }   // 22/12: uma vez só
      r.revisoes++;
      r.fase = 'revisar';
      t.estado = 'rodando';
      linha('Correção feita: revisão ' + r.revisoes + ' de ' + maxRevisoes() + '.');
      return revisao(r.revisoes);
    }
    // fase revisar: voltou o parecer do revisor
    const p = t.estado === 'feita' ? (lerParecer(t.resposta) || lerRevisao(t.resposta)) : null;
    if (!p) {   // 24/12: parecer que não diz claro "APROVADO" nunca vira aprovada; a nota conta qual dos dois foi
      fechar(t.estado === 'feita' && String(t.resposta || '').trim() && REVISOR.PRIMEIRA_PALAVRA !== false ? 'Revisão: o parecer não ficou claro; entreguei como veio, SEM aprovação. Confira antes de usar' : 'Revisão não rodou direito; entreguei como veio');
      return null;
    }
    if (p.aprovado) { fechar('Revisão: aprovada' + (r.revisoes > 1 ? ' depois de 1 correção' : '')); return null; }
    if (!REVISOR.UMA_VEZ && r.revisoes >= REVISOR.MAX_REVISOES) { fechar('Revisão: depois de ' + r.revisoes + ' voltas ainda falta conferir: ' + p.itens.slice(0, 600)); return null; }
    if (p.corrigida && corrigidaServe(r.entrega, p.corrigida)) {   // 24/12: já veio corrigida, inteira
      r.entrega = p.corrigida; t.revisaoItens = p.itens;
      fechar('Revisão: conferi uma vez e corrigi: ' + p.itens.replace(/\s+/g, ' ').slice(0, 300));
      return null;
    }
    if (VOLTAS.ligado !== false && VOLTAS.FORMA !== false && REVISOR.UMA_VEZ) {
      const s = separarItens(p.itens);
      r.hora = linhaHora(t, s.forma);
      if (!s.vale.length && s.forma.length) { t.revisaoItens = p.itens; fechar('Revisão: nenhum erro; só detalhe de forma: ' + s.forma.join(' ').replace(/\s+/g, ' ').slice(0, 300)); return null; }
      if (s.forma.length) p.itens = s.vale.join('\n');
    }
    r.fase = 'corrigir'; r.itens = p.itens.slice(0, 400); t.revisaoItens = p.itens; abrirVolta(t, 'correção');
    t.estado = 'rodando';
    linha('Revisor pediu correção: ' + p.itens.slice(0, 200));
    return this.itemContinuar(t, textoCorrecao(p.itens));
  }

  // ---------------------------------------------------------------- gasto (agente 1.8.0+)
  limparGasto(g) {
    if (!g || typeof g !== 'object') return null;
    const n = x => (Number.isFinite(+x) && +x >= 0 ? +x : 0);
    return {
      custo_usd: Math.round(n(g.custo_usd) * 10000) / 10000, rodadas: Math.round(n(g.rodadas)), segundos: Math.round(n(g.segundos)),
      tokens: Math.round(n(g.entrada) + n(g.saida) + n(g.cache_novo) + n(g.cache_lido)),
      tokens_novos: Math.round(n(g.entrada) + n(g.saida) + n(g.cache_novo)), modelo: String(g.modelo || '').slice(0, 80)
    };
  }

  // 24/12: o gasto de uma rodada entra no dia só com o que é novo (o PC manda o acumulado da conversa: ver voltas.js).
  async gastoDaRodada(pcId, t, gasto) {
    const g = this.limparGasto(gasto);
    if (!g) return { g: null, custo: 0 };
    if (!t.contada && VOLTAS.GASTO_CERTO !== false && (t.gasto || t.custoAcum !== undefined)) t.contada = ['*'];   // aberta antes de 25/12: já contou
    const custo = custoDaRodada(t, g, gasto.estimado === true, gasto);
    t.gasto = somarNaTarefa(t, g, custo);
    await this.somarGasto(pcId, t, { ...g, custo_usd: custo });
    return { g, custo };
  }

  // Soma por dia (fuso do Brasil), por PC, por "de onde" e por tipo. Guarda 31 dias.
  async somarGasto(pcId, t, g) {
    const dia = new Date(Date.now() - 3 * 3600e3).toISOString().slice(0, 10);
    const todos = (await this.s.get('pcGasto')) || {};
    const d = todos[dia] = todos[dia] || { total: { n: 0, custo: 0, tokens: 0 } };
    const tipo = (t.pasta === 'editor' ? 'editor' : (this.usaTela(t) ? 'tela' : 'arquivos')) + (t.peso && t.peso !== 'normal' ? '/' + t.peso : '');
    // 18/12 (conserto 4): também por cliente (o da tarefa, ou o único cliente citado no pedido) e minutos.
    let cli = t.cliente;
    if (!cli) { const cit = citados(await fichas(this.s), t.texto); cli = cit.length === 1 ? cit[0].nome : cit.length > 1 ? 'vários clientes' : 'sem cliente'; }
    for (const chave of ['total', 'pc:' + pcId, 'de:' + (t.origem || '?'), 'tipo:' + tipo, 'cli:' + cli]) {
      const x = d[chave] = d[chave] || { n: 0, custo: 0, tokens: 0 };
      if (contaTarefa(t, chave)) x.n++;   // 25/12: n = tarefas; r = voltas (antes n contava cada volta como outra tarefa)
      x.r = (x.r || 0) + 1; x.custo = Math.round((x.custo + g.custo_usd) * 10000) / 10000; x.tokens += g.tokens; x.seg = (x.seg || 0) + (g.segundos || 0);
    }
    const dias = Object.keys(todos).sort();
    while (dias.length > 31) delete todos[dias.shift()];
    await this.s.put('pcGasto', todos);
  }

  // 18/12 (reclamações 10 a 12: "nada foi medido"): cronômetro de cada tarefa que acabou.
  // espera = até começar + tempo parado esperando a tela; voce = tempo parado numa pergunta; trabalho = o resto.
  async anotarTempo(pcId, t) {
    const fim = Date.now();
    fecharUso(t, fim);
    const comecou = t.comecou || fim;
    const uso = CRONO.USO_FORA ? (t.usoMs || 0) : 0;   // 33BB: esperando ele largar o mouse = espera
    const espera = Math.max(0, comecou - t.criado) + (t.paradoMs || 0) + uso;
    const voce = t.pergMs || 0;
    const trabalho = Math.max(0, fim - t.criado - espera - voce);
    const tipo = t.tipo || (this.usaTela(t) ? 'tela' : 'arquivos');
    const r = { dia: diaBR(fim), pc: pcId, tipo, espera: Math.round(espera / 1000), trabalho: Math.round(trabalho / 1000), voce: Math.round(voce / 1000), estado: t.estado };
    if (uso) r.uso = Math.round(uso / 1000);
    t.tempo = { espera_min: Math.round(r.espera / 6) / 10, trabalho_min: Math.round(r.trabalho / 6) / 10, esperando_voce_min: Math.round(r.voce / 6) / 10 };
    if (r.uso) t.tempo.esperando_uso_min = Math.round(r.uso / 6) / 10;
    const todos = (await this.s.get('pcTempos')) || [];
    todos.push(r);
    await this.s.put('pcTempos', todos.slice(-400));
    if (t.estado === 'feita') { await this.anotarDuracao(pcId, t, trabalho, fim); await this.anotarBase(t, trabalho, fim); }
  }

  // 24/12 (previsão por parecidas, tipo.js): que serviço foi, pedaços das palavras do objetivo e quanto levou.
  trabalhoDaTarefa(t, porId = {}) {
    const de = continuaDe(t.texto), tela = this.usaTela(t);
    return (de && porId[de]) || trabalhoDe({ texto: t.texto, tela, pasta: t.pasta, tipo: t.tipo, lugar: tela ? chaveReceita(t.texto || '', '') : null, le: soLeitura(t.texto) });
  }
  async anotarBase(t, trabalhoMs, agora = Date.now()) {
    try {
      if (t.interna || ehComando(t) || !t.comecou) return;   // comando não abre a IA: segundos dele não são base de ninguém
      const b = (await this.basePrevisao()).filter(x => x.id !== t.id);
      b.push(anotacao(t, t.trab || this.trabalhoDaTarefa(t), trabalhoMs / 60e3, agora));
      await this.s.put(BASE.CHAVE, b.slice(-BASE.MAX));
    } catch (e) { /* só anotação */ }
  }
  // Na 1ª vez, enche com as prontas que já estão guardadas (lista + arquivo de 7 dias), para já nascer sabendo.
  async basePrevisao(agora = Date.now()) {
    const l = await this.s.get(BASE.CHAVE);
    if (l) return l.filter(x => x && agora - x.q < BASE.DIAS * 86400e3);
    const ids = ((await this.s.get(ARQUIVO.CHAVE)) || []).slice(-BASE.SEMENTE).map(x => x.id);
    const velhas = await Promise.all(ids.map(id => this.s.get(ARQUIVO.CHAVE + ':' + id)));
    const porId = {}, b = [];
    for (const t of velhas.concat(await this.tarefas())) {
      if (!t || t.estado !== 'feita' || t.interna || ehComando(t) || !t.comecou || !t.tempo || !(t.tempo.trabalho_min > 0)) continue;
      // o tipo guardado pode ser o de antes ("manutenção" por palavra solta): olha o objetivo de novo
      porId[t.id] = this.trabalhoDaTarefa({ ...t, tipo: classificar({ texto: t.texto, pasta: t.pasta, tela: this.usaTela(t) }).tipo }, porId);
      b.push(anotacao(t, porId[t.id], t.tempo.trabalho_min, t.atualizado || t.criado));
    }
    const nova = b.sort((x, y) => x.q - y.q).slice(-BASE.MAX);
    await this.s.put(BASE.CHAVE, nova);
    return nova;
  }
  // Minutos de trabalho até agora (fila, tela ocupada e pergunta não contam: a mesma conta do cronômetro).
  trabalhou(t, agora = Date.now()) {
    if (!t.comecou) return 0;
    const parado = (t.paradoMs || 0) + (t.pergMs || 0) + (CRONO.USO_FORA ? t.usoMs || 0 : 0) + (t.paradoDesde ? Math.max(0, agora - Math.max(t.paradoDesde, t.comecou)) : 0);
    return Math.max(0, agora - t.comecou - parado) / 60e3;
  }
  // A frase da previsão, a mesma no ver_tarefa_pc, no estado_pc e no painel. null = vale a de antes.
  frasePrevisao(t, agora = Date.now()) {
    if (t.solto && t.estado === 'rodando') return textoSolto(t.solto, agora);
    if (!TIPO.FAIXA || t.prev === undefined || (!t.prev && t.costumaMin)) return null;
    return textoPrevisao(t.prev, this.trabalhou(t, agora)) + (t.prev && !t.comecou ? ' depois de começar' : '');
  }

  // 18/12 (lentas): duração do trabalho por PC + lugar (14 dias, no máximo LENTAS.MAX); passou da meta → "lenta".
  // Sem primeiro passo (comecou) não dá para saber quando começou: não conta. Nunca lança erro.
  async anotarDuracao(pcId, t, trabalhoMs, agora = Date.now()) {
    try {
      // Revisor AW: o PC segurou a tarefa esperando ele largar o mouse (32AV): esse tempo não é trabalho, então não
      // entra nas durações (nem "lenta", nem o LIMITE_REAL do lugar).
      if (!LENTAS.ligado || !t.comecou || t.duracaoAnotada || t.esperouUso) return;
      const k = chaveLenta(t, this.usaTela(t));
      if (!k) return;
      const seg = Math.round(trabalhoMs / 1000);
      const l = ((await this.s.get('pcDuracoes')) || []).filter(x => x && agora - x.quando < 2 * LENTAS.DIAS * 86400e3);
      l.push({ quando: agora, pc: pcId, chave: k.chave, onde: ondeLenta(t), seg, tipo: t.tipo || 'tela' });
      await this.s.put('pcDuracoes', l.slice(-LENTAS.MAX));
      t.duracaoAnotada = true;
      if (seg > metaLenta(t)) await this.anotarProblema('lenta', t);
    } catch (e) { /* só anotação */ }
  }
  async duracoes() { try { return (await this.s.get('pcDuracoes')) || []; } catch (e) { return []; } }
  async maisLentas(agora = Date.now()) {
    if (!LENTAS.ligado) return [];
    const nomes = Object.fromEntries((await this.pcs()).map(p => [p.id, p.apelido || p.nome]));
    return resumoLentas(await this.duracoes(), nomes, agora);
  }

  // Mediana por tipo nos últimos n dias + quantas ficaram em até 10 min de trabalho (meta dele: 5 a 10 min).
  async resumoTempos(n = 7, agora = Date.now()) {
    const desde = diaBR(agora - (n - 1) * 86400e3);
    const lista = ((await this.s.get('pcTempos')) || []).filter(x => x.dia >= desde);
    if (!lista.length) return null;
    const med = arr => { const a = arr.slice().sort((x, y) => x - y); return Math.round(a[Math.floor(a.length / 2)] / 6) / 10; };
    const grupo = arr => ({ tarefas: arr.length, trabalho_min: med(arr.map(x => x.trabalho)), espera_min: med(arr.map(x => x.espera)), ate_10_min: Math.round(100 * arr.filter(x => x.trabalho <= 600).length / arr.length) + '%' });
    const tipos = [...new Set(lista.map(x => x.tipo))];
    return { geral: grupo(lista), por_tipo: tipos.map(tp => ({ tipo: tp, ...grupo(lista.filter(x => x.tipo === tp)) })).sort((a, b) => b.tarefas - a.tarefas) };
  }

  // Quanto costuma levar uma tarefa parecida (mesmo PC, pasta e tela), pela mediana das últimas 10 que acabaram.
  previsao(t, lista) {
    // 33BK: mesma base do limite (mediana do trabalho medido neste PC, guardada ao criar): o mesmo número do motivo.
    if (LIMITE_REAL.PREVISAO && t.costumaMin) {
      const falta = Math.max(1, Math.round(t.costumaMin - (Date.now() - (t.comecou || t.criado)) / 60000));
      return { costuma_levar_min: t.costumaMin, falta_min: falta, desde: t.comecou || t.criado, base: 'mediana do trabalho medido neste PC' };
    }
    const parecidas = lista.filter(x => x !== t && ehComando(x) === ehComando(t) && (x.pc || 'pc1') === (t.pc || 'pc1') && x.pasta === t.pasta &&
      this.usaTela(x) === this.usaTela(t) && ['feita', 'pergunta'].includes(x.estado) && x.atualizado > x.criado)
      .slice(-10).map(x => x.atualizado - x.criado).sort((a, b) => a - b);
    if (parecidas.length < 3) return null;
    const med = parecidas[Math.floor(parecidas.length / 2)];
    const falta = Math.max(1, Math.round((med - (Date.now() - t.criado)) / 60000));
    return { costuma_levar_min: Math.max(1, Math.round(med / 60000)), falta_min: falta, desde: t.criado, ...(LIMITE_REAL.PREVISAO ? { base: 'do pedido à resposta, últimas parecidas' } : {}) };
  }

  avisarMudanca(id, t) {
    const fs = this.esperandoFim[id];
    if (fs) {
      delete this.esperandoFim[id];
      fs.forEach(f => f(t));
    }
  }

  esperarFim(id, ms) {
    return new Promise(resolve => {
      const f = t => { clearTimeout(timer); resolve(t); };
      const timer = setTimeout(() => {
        this.esperandoFim[id] = (this.esperandoFim[id] || []).filter(x => x !== f);
        resolve(null);
      }, ms);
      (this.esperandoFim[id] = this.esperandoFim[id] || []).push(f);
    });
  }

  // ---------------------------------------------------------------- ferramentas do Claude

  async online(id) {
    const v = (await this.s.get('pcVisto:' + id)) || 0;
    return { online: Date.now() - v < PC_ONLINE_MS, visto: v };
  }

  async situacaoTela(id, tarefas) {
    const dono = await this.telaDe(id, tarefas);
    const minhas = (tarefas || []).filter(t => (t.pc || 'pc1') === id);
    const fila = minhas.filter(t => t.aguardando && t.estado === 'fila').length;
    const abas = await this.textoAbas(id, tarefas);   // 28AA
    const off = ABAS.ligado && ABAS.VOLTA_TELA ? await this.semAbasAte(id) : 0, lib = await this.liberadoAte(id);   // 33CA
    return {
      ...(abas ? { abas } : {}),
      ...(off ? { abas_off_ate: hora(off) } : {}),
      ...(lib ? { liberado_ate: hora(lib) } : {}),
      tela_ocupada: !!dono,
      tela_ocupada_por: dono ? { id: dono.id, pedido: tapar(dono.texto).slice(0, 80), de_onde: dono.origem || null, desde: hora(dono.criado) } : null,
      esperando_tela: fila,
      // Duas filas por PC: tela (uma por vez) e arquivos (rodam juntas, sem esperar a tela).
      filas: {
        tela: minhas.filter(t => this.usaTela(t) && ['fila', 'rodando'].includes(t.estado)).length,
        arquivos: minhas.filter(t => !this.usaTela(t) && ['fila', 'rodando'].includes(t.estado)).length,
        esperando_voce: minhas.filter(t => t.estado === 'pergunta').length
      }
    };
  }

  async resumoTarefa(t, completo = false) {
    const lista = await this.pcs();
    const pc = lista.find(p => p.id === (t.pc || 'pc1'));
    // Tarefa ainda rodando: resposta magra (cada conferida é relida pela conversa inteira) + previsão.
    if (!completo && ['fila', 'rodando'].includes(t.estado)) {
      const frase = this.frasePrevisao(t);   // 24/12
      const prev = frase ? null : this.previsao(t, await this.tarefas());
      const m = { id: t.id, pc: pc ? (pc.apelido || pc.nome) : (t.pc || 'pc1'), pedido: t.texto.slice(0, 60) + (t.texto.length > 60 ? '…' : ''),
        estado: t.estado, desde: hora(t.criado), usa_tela: this.usaTela(t), andamento: (t.progresso || []).slice(-2) };
      const prazo = await textoPrazo(this, t); if (prazo) m.prazo = prazo;   // 25/12: até quando ela espera
      if (t.origem) m.de_onde = t.origem;
      if (t.cliente) m.cliente = t.cliente;
      if (t.limiteMotivo) { m.limite_min = t.limite_min; m.limite_motivo = t.limiteMotivo; }   // 31AO: só quando passou do tipo
      if (t.receitaUsada) m.receita = 'Usou ' + t.receitaUsada.n + ' receita(s) de "' + t.receitaUsada.chave + '" (como deu certo antes neste PC).';
      if (t.rev) m.revisando = 'Revisão ' + t.rev.revisoes + ' de ' + maxRevisoes() + (t.rev.fase === 'corrigir' ? ' (corrigindo)' : '');
      if (AUTO.ligado && t.voltasAuto > 0) m.voltas_auto = t.voltasAuto;   // 32AS
      if (t.aguardando) { m.esperando_tela = true; const porque = await this.motivoEspera(t); if (porque) m.esperando = porque; }
      else if (t.aba) m.aba = t.aba;   // 28AA: rodando numa vaga de aba
      // 25T: PC sem vaga e esta esperando vaga → posição na fila (a mais velha é a 1).
      if (esperandoVaga(t) && pcCheio(await this.s.get('pcInfo:' + (t.pc || 'pc1')))) {
        const f = filaVaga(await this.tarefas(), t.pc || 'pc1');
        const i = f.findIndex(x => x.id === t.id);
        if (i >= 0) m.fila = 'posição na fila: ' + (i + 1) + ' de ' + f.length + ' (PC sem vaga)';
      }
      if (t.retentou) m.retentou = 'Deu um erro passageiro e está tentando de novo sozinho (uma vez).';
      if (t.voltar) m.conferindo = 'Volta ' + t.voltar.vezes + ' de ' + VIGIA.VOLTAR_MIN.length + ': conferindo se terminou: ' + curto(t.voltar.oque, 100);
      // 23/12: parada pela memória do PC dizia "falta ~1 min" por 16 min. Agora diz o que ela espera.
      const memo = MEMORIA.ligado && t.estado === 'fila' && !t.aguardando && !t.comecou && Date.now() - t.criado > MEMORIA.DEPOIS_MS ? await this.s.get('pcInfo:' + (t.pc || 'pc1')) : null;
      const ha = prev ? (Date.now() - prev.desde) / 60000 : 0;
      const espMem = memo ? motivoMemoria(t, memo, MEMORIA.PCT, m.pc) : null;
      if (espMem) m.esperando = espMem;
      else if (frase) m.previsao = frase;
      else if (prev) m.previsao = 'tarefas assim levam ~' + prev.costuma_levar_min + ' min' + (prev.base ? ' (' + prev.base + ')' : '') + (PASSOU.ligado && ha > prev.costuma_levar_min + PASSOU.FOLGA_MIN
        ? '; esta já tem ' + Math.round(ha) + ' min, então não dá para prever o fim' + (t.limite_min ? ' (o limite é ' + t.limite_min + ' min)' : '') : '; falta ~' + prev.falta_min + ' min');
      return m;
    }
    const r = {
      id: t.id,
      pc: pc ? this.rotulo(pc) : (t.pc || 'pc1'),
      pedido: t.texto.length > 160 && !completo ? t.texto.slice(0, 160) + '…' : t.texto,
      estado: t.estado,
      criada: hora(t.criado),
      atualizada: hora(t.atualizado),
      onde: t.pasta,
      usa_tela: this.usaTela(t)
    };
    if (t.tempo) r.tempo = t.tempo;
    if (t.origem) r.de_onde = t.origem;
    if (t.cliente) r.cliente = t.cliente;
    if (t.conferente) r.conferente = t.conferente;
    // 18/12 (receitas): se usou como deu certo antes, e se guardou como fez desta vez.
    if (t.receitaUsada) r.receita = 'Usou ' + t.receitaUsada.n + ' receita(s) de "' + t.receitaUsada.chave + '" (de ' + t.receitaUsada.de.map(hora).join(', ') + '): o PC recebeu "Da última vez neste PC deu certo assim".';
    if (t.receitaGuardada) r.receita_guardada = 'Guardei como fez ("' + t.chaveReceita + '") para a próxima vez neste PC.';
    else if (t.receitaDescartada) r.receita_guardada = 'A linha "COMO FIZ" trazia dado sensível ou de cliente: não guardei.';
    if (t.revisao) r.revisao = t.revisao;
    if (completo && t.revisaoItens) r.revisao_itens = t.revisaoItens;
    if (t.voltasFeitas && t.voltasFeitas.length) r.voltas_extras = textoVoltas(t);   // 24/12: minutos e custo de cada volta
    if (t.ideiasUsadas && t.ideiasUsadas.length) r.ideias = t.ideiasUsadas;   // 22/12
    if (t.palpite) r.palpite = 'Sem resposta até ' + horaMin(t.palpite.em) + ', sigo com: ' + t.palpite.texto;
    if (completo && t.ideias) r.foi_junto = String(t.ideias).trim();
    if (t.passoVoltou) r.voltou_um_passo = hora(t.passoVoltou);
    if (t.contraDisse) r.agente_do_contra = t.contraDisse + ' cuidado(s) antes de começar';
    if (t.interna) r.interna = t.interna;
    if (t.rev) r.revisando = 'Revisão ' + t.rev.revisoes + ' de ' + maxRevisoes() + (t.rev.fase === 'corrigir' ? ' (corrigindo)' : '');
    if (t.limite_min) r.limite_min = t.limite_min;
    if (t.limiteMotivo) r.limite_motivo = t.limiteMotivo;   // 31AO
    if (t.aguardando) r.esperando_tela = (await this.motivoEspera(t)) || 'Esperando a tela deste PC ficar livre (outra tarefa está usando a tela). Começa sozinha.';
    if (t.conferiuNegativo && t.estado === 'feita' && !t.rev) r.conferido = true;   // 28Z: passou pela segunda volta (conferiu o negativo)
    if (AUTO.ligado && t.voltasAuto > 0) r.voltas_auto = t.voltasAuto;   // 32AS
    if (t.semPerguntar) r.sem_perguntar = t.semPerguntar;   // 33AX: quantas vezes continuou sozinha sem perguntar
    if (t.semTelaSozinha) r.sem_tela_sozinha = t.semTelaSozinha;   // 33BA
    if (t.tetoAuto) r.teto_voltas = notaTeto(t.tetoAuto.n) + ' Não fez: ' + t.tetoAuto.barrou.join(', ') + '.';
    if (t.retentou) r.retentou = 'Deu um erro passageiro às ' + hora(t.retentou) + ' (' + curto(t.erroPassageiro, 120) + ') e tentou de novo sozinho uma vez.';
    // 18/12: entregue "aguardando" algo de fora: quando o servidor confere de novo sozinho.
    if (t.voltar && t.voltar.em) { r.volta_em = hora(t.voltar.em); r.volta = 'Confere sozinho de novo na mesma sessão (volta ' + t.voltar.vezes + ' de ' + VIGIA.VOLTAR_MIN.length + '): ' + t.voltar.oque; }
    if (t.voltarParou && !(t.tetoAuto && t.tetoAuto.barrou.includes('voltar'))) r.parou_de_conferir = 'Conferiu sozinho ' + t.voltas + ' vezes e ainda estava esperando; parou de conferir.';
    else if (t.voltas && !t.voltar) r.voltas = t.voltas;
    if (t.estado === 'pergunta') { r.pergunta = t.resposta; if (t.parouEm) r.parou_em = t.parouEm; }
    if (['feita', 'erro', 'cancelada'].includes(t.estado)) r.resposta = completo || ehComando(t) ? t.resposta : String(t.resposta || '').slice(0, 1500);
    if (t.figuras && t.figuras.length) r.figuras = t.figuras;
    if (t.progresso && t.progresso.length) r.andamento = completo ? t.progresso : t.progresso.slice(-6);
    if (t.arquivos && t.arquivos.length) r.arquivos = t.arquivos;
    if (t.gasto) r.gasto = t.gasto;
    return r;
  }

  // 23/12: a pergunta parada no estado_pc, só o que diz qual é (o texto inteiro: ver_tarefa_pc ou perguntas_pc).
  async resumoPergunta(t) {
    const r = await this.resumoTarefa(t);
    const m = { id: r.id, pc: r.pc, pedido: curto(t.texto, 90), estado: r.estado, atualizada: r.atualizada, usa_tela: r.usa_tela, pergunta: curto(t.resposta, 160) };
    for (const k of ['de_onde', 'cliente', 'conferente', 'palpite', 'revisando', 'limite_min', 'limite_motivo']) if (r[k]) m[k] = r[k];
    return m;
  }

  // Sem id não se escolhe "a última": devolve as tarefas abertas (e algumas recentes) para o Claude achar a da SUA conversa.
  async pedirId(lista, frase, recentes) {
    const abertas = lista.filter(t => ABERTAS.includes(t.estado));
    const outras = recentes ? lista.filter(t => !ABERTAS.includes(t.estado)).slice(-recentes) : [];
    const out = [];
    const pcs = await this.pcs();
    for (const t of abertas.concat(outras).reverse()) {
      const pc = pcs.find(p => p.id === (t.pc || 'pc1'));
      out.push({ id: t.id, pc: pc ? (pc.apelido || pc.nome) : (t.pc || 'pc1'), estado: t.estado, pedido: tapar(t.texto).slice(0, 100), de_onde: t.origem || null, criada: hora(t.criado) });
    }
    return { erro: frase, tarefas: out };
  }

  // 18/12: lista única do que espera o Leonardo, de todos os PCs e de todas as conversas: perguntas paradas e
  // tarefas rodando sem passo novo (parecem travadas).
  async esperandoVoce(lista, agora = Date.now()) {
    lista = taparTudo(lista || await this.tarefas());   // cópia: a lista guardada fica inteira
    const pcs = await this.pcs();
    const nomePc = t => { const p = pcs.find(x => x.id === (t.pc || 'pc1')); return p ? (p.apelido || p.nome) : (t.pc || 'pc1'); };
    // 18/12: cada pergunta com o número curto (P1, P2…); as com dinheiro em jogo primeiro, depois as mais antigas.
    const desde = t => t.pergDesde || t.atualizado || t.criado || 0;
    const perguntas = lista.filter(t => t.estado === 'pergunta')
      .map(t => ({ t, dinheiro: temDinheiro(t.texto + '\n' + (t.resposta || '')) }))
      .sort((x, y) => (y.dinheiro - x.dinheiro) || (desde(x.t) - desde(y.t)))
      .map(({ t, dinheiro }) => ({
        numero: t.num ? 'P' + t.num : null, id: t.id, pc: nomePc(t), de_onde: t.origem || null, ...(t.cliente ? { cliente: t.cliente } : {}),
        ...(dinheiro ? { dinheiro_em_jogo: true } : {}),
        pedido: curto(t.texto, 90), desde: desde(t), esperando_ha: idade(agora - (t.atualizado || t.criado)), pergunta: String(t.resposta || '').slice(0, 600),
        ...(t.palpite ? { palpite: 'Sem resposta até ' + horaMin(t.palpite.em) + ', sigo com: ' + t.palpite.texto } : {})
      }));
    for (const p of perguntas) {   // 24/12: a que ele ainda tem de fechar, mas outra tarefa já resolveu
      const m = motivoAcabou(lista.find(t => t.id === p.id), lista, {}, agora);
      if (m) p.parece_resolvida = 'Parece resolvida: ' + m.prova + '. Ele confirma antes de fechar.';
    }
    // 18/12 (empurrão): empurrada e ainda sem passo novo só entra depois de mais metade do limite.
    // 29AH: continuação entregue que não começou conta desde a entrega.
    const travadas = lista.filter(t => !t.aguardando && !t.interna && (semPassoDesdeEmpurrao(t) ? agora - t.empurrouEm >= limiteTravou(t) / 2
      : continuacaoParada(t) ? agora - continuacaoDesde(t) >= limiteTravou(t)
      : t.estado === 'rodando' && agora - (t.atualizado || t.criado) >= limiteTravou(t))).map(t => ({
      id: t.id, pc: nomePc(t), de_onde: t.origem || null, pedido: curto(t.texto, 90), sem_passo_novo_ha: idade(agora - (continuacaoParada(t) ? continuacaoDesde(t) : (t.atualizado || t.criado))),
      ...(continuacaoParada(t) ? { continuacao_nao_comecou: true } : {}),
      ultimo_passo: (t.progresso || []).slice(-1)[0] || null
    }));
    return { perguntas, travadas };
  }

  async ferramenta(nome, a, util) {
    await this.interruptores();   // 33BN
    const inicio = Date.now();
    let visto = 0;
    try { visto = (await this.s.get('pcVistoEm')) || 0; } catch (e) { visto = 0; }
    const r = await this._ferramenta(nome, a, util);
    // 24/12: as figuras do comando vão junto da resposta, como imagem (o index.js tira daqui e põe no conteúdo do MCP).
    if (r && r.id && r.figuras && ['tarefa_no_pc', 'ver_tarefa_pc'].includes(nome)) {
      try { const f = await this.lerFiguras(r.id); if (f.length) r.imagens_mcp = f; else r.figuras = 'já saíram (ficam 24 h); mande o COMANDO de novo'; } catch (e) { /* só o texto */ }
    }
    // 18/12 (27X): o que terminou (feita/erro) desde a última chamada de qualquer ferramenta do PC, para o chat contar
    // ao Leonardo sem ele cobrar. Desligar: NOVIDADES.ligado = false.
    try {
      if (NOVIDADES.ligado && r && typeof r === 'object' && NOVIDADES.FERRAMENTAS.includes(nome)) {
        const nov = await this.novidades(visto, r.id);
        if (nov.length) r.novidades = nov;
      }
      // Revisor AC: só conta como "visto" a ferramenta que mostra as tarefas (gasto_pc, ficha_cliente, responder… não).
      if (NOVIDADES.FERRAMENTAS.includes(nome) || nome === 'listar_tarefas_pc') await this.s.put('pcVistoEm', Math.max(inicio, Date.now()));
    } catch (e) { /* só aviso */ }
    // 18/12: toda resposta das ferramentas do PC lembra, numa linha, o que está esperando o Leonardo (lista única).
    if (r && typeof r === 'object' && !['ligar_pc', 'perguntas_pc'].includes(nome)) {
      const e = await this.esperandoVoce();
      if (e.perguntas.length || e.travadas.length) {
        const curtas = CURTAS.ligado ? e.perguntas.filter(x => Date.now() - x.desde < CURTAS.PERG_H * 3600e3) : e.perguntas, velhas = e.perguntas.length - curtas.length;
        r.esperando_voce = (e.perguntas.length ? e.perguntas.length + ' pergunta(s)' + (curtas.length ? ': ' : '') + curtas.map(x => (x.numero ? x.numero + ' = ' : '') + x.id + ' (' + x.pc + ', há ' + x.esperando_ha + ')').join(', ') + (velhas ? (curtas.length ? ' e mais ' + velhas : '') + ' de mais de ' + CURTAS.PERG_H + ' h' : '') : '') +
          (e.travadas.length ? (e.perguntas.length ? '; ' : '') + e.travadas.length + ' sem passo novo: ' + e.travadas.map(x => x.id).join(', ') : '') +
          '. Detalhes: perguntas_pc.';
      }
    }
    return enxugar(nome, a, r, CURTAS.ligado);
  }

  async novidades(desde, menos, agora = Date.now()) {
    const de = Math.max(desde || 0, agora - NOVIDADES.JANELA_MS);
    const pcs = await this.pcs();
    // 31AQ: a pergunta que ele deixou pra lá entra como "encerrada por você".
    return (await this.tarefas()).filter(t => !t.interna && (['feita', 'erro'].includes(t.estado) || (t.estado === 'cancelada' && t.deixou)) && t.id !== menos && (t.atualizado || 0) > de)
      .sort((x, y) => y.atualizado - x.atualizado).slice(0, NOVIDADES.MAX)
      .map(t => { const p = pcs.find(x => x.id === (t.pc || 'pc1')); return t.id + ' ' + (p ? (p.apelido || p.nome) : (t.pc || 'pc1')) + ': ' +
        (t.deixou ? 'encerrada por você — ' + curto(tapar(t.texto), 60) : t.estado + ' — ' + (AVISO_LIMPO.ligado ? limparAviso : curto)(tapar(t.resposta || t.texto), 60)); });
  }

  async _ferramenta(nome, a, util) {
    const { sha256, iguais } = util;
    if (nome === 'ficha_cliente') return ferramentaFicha(this.s, a);
    if (nome === 'perguntas_pc') {
      const e = await this.esperandoVoce();
      const fechei = (await this.tarefas()).filter(t => t.semMotivo && Date.now() - t.semMotivo.em < 48 * 3600e3).slice(-5).map(t => ({ id: t.id, pedido: curto(tapar(t.texto), 80), ...(t.cliente ? { cliente: t.cliente } : {}), nao_precisa_mais: tapar(t.semMotivo.prova) }));
      const sempre = taparTudo((await this.s.get('pcSempre')) || []).map(x => x.id + (x.cliente ? ' (' + x.cliente + ')' : '') + ': "' + curto(x.pergunta, 80) + '" → ' + x.resposta), apostas = await this.resumoApostas();
      return {
        ...(sempre.length ? { valem_sempre: sempre } : {}), ...(apostas.length ? { apostas } : {}),
        ...e,
        ...(fechei.length ? { fechei_sozinho: fechei } : {}),
        total: e.perguntas.length + e.travadas.length,
        dica: e.perguntas.length || e.travadas.length
          ? 'Lista única de todos os PCs e conversas (dinheiro em jogo primeiro). Responda (responder_tarefa_pc, com o id ou o número P1, P2…) só a pergunta da SUA conversa ou a que o Leonardo mandou responder; as outras, leia para ele pelo número. Não cancele tarefa de outra conversa.'
          : 'Nada esperando o Leonardo agora.'
      };
    }
    if (nome === 'ligar_pc') {
      const codigo = String(a.codigo || '').replace(/\D/g, '');
      const agora = Date.now();
      let pend = ((await this.s.get('pcPendentes')) || []).filter(x => agora - x.criado < PC_CODIGO_MS && x.tentativas < 5);
      if (!pend.length) {
        await this.s.put('pcPendentes', []);
        return { erro: 'Nenhum PC esperando (ou o código venceu: vale 15 minutos). No computador, abra "Ligar conector do PC" para aparecer um código novo.' };
      }
      const h = codigo.length === 6 ? await sha256('pc-codigo:' + codigo) : '';
      const achou = h ? pend.find(x => iguais(x.codigoHash, h)) : null;
      if (!achou) {
        pend.forEach(x => x.tentativas++);
        await this.s.put('pcPendentes', pend);
        return { erro: 'Código não confere. Confira o número de 6 dígitos na tela do computador.' };
      }
      await this.s.put('pcPendentes', pend.filter(x => x !== achou));
      let lista = await this.pcs();
      // Mesmo computador (mesmo nome do Windows) com chave nova: troca a chave e mantém apelido e principal.
      let pc = a.novo === true ? null : lista.find(x => semAcento(x.nome) === semAcento(achou.nome));
      // Mesmo nome do Windows de um PC que está ONLINE agora com outra chave: pode ser OUTRO computador com o mesmo
      // nome. Trocar a chave calado mandaria as tarefas do PC antigo para o novo: pergunta antes.
      if (pc && a.trocar !== true && (await this.online(pc.id)).online) {
        await this.s.put('pcPendentes', pend);   // devolve o código (ele continua valendo)
        return { erro: 'Já existe um PC ligado e ONLINE agora com o nome "' + achou.nome + '" (' + this.rotulo(pc) + '). Pergunte ao Leonardo: é OUTRO computador com o mesmo nome (chame de novo com novo = true e um apelido) ou é o MESMO com chave nova (trocar = true)? O código continua valendo.' };
      }
      if (pc) {
        pc.hash = achou.chaveHash;
        pc.ligado = agora;
      } else {
        if (lista.length >= PC_MAX_PCS) return { erro: 'Já há ' + PC_MAX_PCS + ' PCs ligados. Tire um com ajustar_pc (esquecer = true) antes.' };
        // O id nunca se repete (um PC novo não herda as tarefas de um PC esquecido).
        let n = Math.max((await this.s.get('pcProximo')) || 0, lista.length + 1);
        const usados = new Set((await this.tarefas()).map(t => t.pc || 'pc1'));
        while (lista.some(x => x.id === 'pc' + n) || usados.has('pc' + n)) n++;
        await this.s.put('pcProximo', n + 1);
        const nome = a.novo === true && lista.some(x => semAcento(x.nome) === semAcento(achou.nome)) ? (achou.nome + ' (' + n + ')').slice(0, 60) : achou.nome;
        pc = { id: 'pc' + n, hash: achou.chaveHash, nome, apelido: '', principal: lista.length === 0, ligado: agora };
        lista.push(pc);
      }
      if (typeof a.apelido === 'string' && a.apelido.trim()) pc.apelido = a.apelido.trim().slice(0, 40);
      if (a.principal === true) lista.forEach(x => { x.principal = x === pc; });
      await this.s.put('pcs', lista);
      this.soltarEspera(pc.id);
      return {
        ok: true, pc: this.rotulo(pc), principal: !!pc.principal,
        mensagem: 'PC "' + this.rotulo(pc) + '" ligado' + (pc.principal ? ' (é o principal: os pedidos vão para ele quando não disser qual PC)' : '') + '.'
      };
    }

    if (nome === 'ajustar_pc') {
      // 33BN: interruptor sem publicar de novo (não precisa de pc: vale para o servidor todo).
      if (a.interruptor !== undefined) {
        if (!INTERRUPTORES.ligado) return { erro: 'Interruptor desligado no código (INTERRUPTORES.ligado = false).' };
        const n = nomeInterruptor(a.interruptor);
        if (!n) return { erro: 'Esse nome não está na lista de interruptores. Use NOME.campo, ex.: SILENCIO.ligado, AUTO.MAX.' };
        const salvos = (await this.s.get(INTERRUPTORES.CHAVE)) || {};
        const voltar = a.voltar === true || a.valor === null;
        if (!voltar) {
          if (a.valor === undefined) return { erro: 'Falta valor (ou valor null para voltar ao padrão).' };
          const err = valorInterruptorOk(n, a.valor);
          if (err) return { erro: err };
        }
        if (voltar || a.valor === INTERR_PADRAO[n]) delete salvos[n]; else salvos[n] = a.valor;
        if (Object.keys(salvos).length) await this.s.put(INTERRUPTORES.CHAVE, salvos); else await this.s.delete(INTERRUPTORES.CHAVE);
        await this.interruptores();
        const v = n in salvos ? salvos[n] : INTERR_PADRAO[n];
        return { ok: true, interruptor: n, valor: v, padrao: INTERR_PADRAO[n], mensagem: n in salvos ? n + ' = ' + v + ' (padrão ' + INTERR_PADRAO[n] + '), já valendo.' : n + ' voltou ao padrão (' + INTERR_PADRAO[n] + ').', versao: VERSAO_IDEIAS };
      }
      const aj = await this.ajustarIdeias(a);   // 22/12: esquecer_sempre, autonomia, bronca (não precisam de pc)
      if (aj) return aj;
      const e = await this.escolher(a.pc, true);
      if (e.erro) return e;
      const lista = await this.pcs();
      const pc = lista.find(x => x.id === e.pc.id);
      if (a.esquecer === true) {
        const resto = lista.filter(x => x !== pc);
        if (pc.principal && resto.length) resto[0].principal = true;
        await this.s.put('pcs', resto);
        this.soltarEspera(pc.id);
        await this.s.delete(['pcVisto:' + pc.id, 'pcInfo:' + pc.id, 'pcFila:' + pc.id, 'pcLiberado:' + pc.id, 'pcSemAbas:' + pc.id, 'pcSumiu:' + pc.id]);   // 33CA: liberado e castigo vão junto
        // As tarefas abertas daquele PC acabam aqui (não ficam para um PC novo, nem "fila" para sempre).
        const tarefas = await this.tarefas();
        let fechadas = 0, semVolta = false;
        for (const t of tarefas) {
          if ((t.pc || 'pc1') === pc.id && t.voltar) { delete t.voltar; semVolta = true; }   // Revisor 24P: PC esquecido não volta mais
          if ((t.pc || 'pc1') === pc.id && ABERTAS.includes(t.estado)) {
            t.estado = 'cancelada'; t.resposta = t.resposta || 'O PC foi esquecido (ajustar_pc).'; t.atualizado = Date.now();
            delete t.aguardando; delete t.continuar; delete t.item;
            fechadas++;
            this.avisarMudanca(t.id, t);
          }
        }
        if (fechadas || semVolta) await this.gravarTarefas(tarefas);
        return { ok: true, mensagem: 'Esqueci o PC "' + this.rotulo(pc) + '"' + (fechadas ? ' e fechei ' + fechadas + ' tarefa(s) aberta(s) dele' : '') + '. Para ligar de novo, abra "Ligar conector do PC" nele.' };
      }
      // 33CA: liberado = true → pode usar a tela sem esperar o mouse parar (horas, padrão 3, de 0,5 a 12); false desliga.
      let lib = {};
      if (a.liberado !== undefined) {
        if (!LIBERADO.ligado) return { erro: 'PC liberado está desligado no código (LIBERADO.ligado = false).' };
        if (!pcDele(pc)) return { erro: 'Não liberei: o PC "' + this.rotulo(pc) + '" é de outra pessoa.' };
        if (a.liberado === false || a.liberado === 'false') {
          await this.s.delete('pcLiberado:' + pc.id); await this.lerLiberados();
          lib = { liberado: false, mensagem: 'PC "' + this.rotulo(pc) + '" não está mais liberado: as tarefas voltam a esperar ele largar o mouse.' };
        } else {
          const ate = await this.liberarPc(pc.id, a.horas);
          lib = { liberado_ate: hora(ate), mensagem: 'PC "' + this.rotulo(pc) + '" liberado para usar a tela até ' + hora(ate) + ' (vence sozinho).' };
          await this.liberarTela(pc.id);   // navegador que esperava aba cheia pode pegar a tela agora
        }
      }
      if (typeof a.apelido === 'string') pc.apelido = a.apelido.trim().slice(0, 40);
      if (a.principal === true) lista.forEach(x => { x.principal = x === pc; });
      if (typeof a.dele === 'boolean') pc.dele = a.dele;   // 33BI
      await this.s.put('pcs', lista);
      return { ok: true, pc: this.rotulo(pc), principal: !!pc.principal, ...(pcDele(pc) ? {} : { de_outra_pessoa: true }), ...lib };
    }

    if (nome === 'estado_pc') {
      const lista = await this.pcs();
      const tarefas = await this.tarefas();
      const pcs = [];
      for (const pc of lista) {
        const { online, visto } = await this.online(pc.id);
        pcs.push({
          id: pc.id, nome_windows: pc.nome, apelido: pc.apelido || null, principal: !!pc.principal,
          ...(pcDele(pc) ? {} : { de_outra_pessoa: true }),   // 33BI
          online, ultimo_contato: hora(visto), info: (await this.loginDoPc(pc, taparTudo(await this.s.get('pcInfo:' + pc.id)))) || null,
          ...(DISCO.ligado ? { disco: await (async () => { const d = await this.discoDe(pc.id); return d ? { gb_livres: d.gb, visto: hora(d.em), baixo: d.gb < DISCO.MIN_GB } : null; })() } : {}),   // 33BG
          ...(await this.situacaoTela(pc.id, tarefas))
        });
      }
      const andando = [];
      for (const t of taparTudo(tarefas.filter(t => ['fila', 'rodando', 'pergunta'].includes(t.estado)))) andando.push(CURTAS.ligado && t.estado === 'pergunta' ? await this.resumoPergunta(t) : await this.resumoTarefa(t));
      const pend = ((await this.s.get('pcPendentes')) || []).filter(x => Date.now() - x.criado < PC_CODIGO_MS);
      const mudados = await this.interruptores();   // 33BN: só aparece quando há algum mudado
      return {
        pcs,
        ...(mudados.length ? { interruptores: Object.fromEntries(mudados.map(x => [x.nome, x.valor + ' (padrão ' + x.padrao + ')'])) } : {}),
        ...(util && util.painel ? { painel: util.painel } : {}),
        ...(await saudeVigia(this, hora).catch(() => ({}))),   // S5
        esperando_codigo: pend.map(x => x.nome),
        tarefas_em_andamento: andando,
        ...(LOGINS ? await (async () => { const l = await this.listaLogins(); return l.length ? { logins: l } : {}; })() : {}),
        dica: (lista.length > 1 ? 'Há mais de um PC: toda tarefa precisa do campo pc. Regra do Leonardo: no começo de cada conversa pergunte em qual PC ela roda e mande tudo só para ele. ' : '') + 'tela_ocupada = um Claude está usando a tela/navegador desse PC: outra tarefa de tela para ele espera a vez (não interrompe).'
      };
    }

    if (nome === 'tarefa_no_pc') {
      const texto = String(a.texto || '').trim();
      if (!texto) return { erro: 'Falta o texto da tarefa.' };
      const e = await this.escolher(a.pc, true);
      if (e.erro) return e;
      const pc = e.pc;
      const guia = await this.guiaComando(texto, pc);   // 24/12 (S1): confere o comando antes de criar a tarefa
      if (guia.resposta) return guia.resposta;
      if (lerComando(guia.texto)) return this.comandoNoPc(a, guia.texto, pc, PC_ESPERA_FERRAMENTA_MS);   // 24/12: sem IA (e sem nada das linhas abaixo colado nele)
      // 33CA: liberar_pc = true → libera este PC por LIBERADO.HORAS antes de enfileirar (só PC dele).
      if (a.liberar_pc === true || a.liberar_pc === 'true') {
        if (!LIBERADO.ligado) return { erro: 'PC liberado está desligado no código (LIBERADO.ligado = false). Mande sem liberar_pc.' };
        if (!pcDele(pc)) return { erro: 'Não mandei: o PC "' + this.rotulo(pc) + '" é de outra pessoa e não pode ser liberado. Mande sem liberar_pc.' };
        await this.liberarPc(pc.id);
      }
      const pasta = a.onde === 'editor' ? 'editor' : 'geral';
      // tela é obrigatório (o padrão "sim" segurava a tela com tarefa só de arquivos, e o contrário deixava passar
      // tarefa de tela sem esperar a vez). Tarefa do editor (vídeo) não usa a tela, salvo se disser tela = true.
      const temTela = a.tela === true || a.tela === 'true' || a.tela === false || a.tela === 'false';
      if (!temTela && pasta !== 'editor') {
        return { erro: 'Falta o campo tela: true = a tarefa usa tela, mouse, teclado ou navegador do PC (espera a vez se outra estiver usando); false = só arquivos, terminal e internet sem navegador (roda junto com as outras). Mande de novo com tela preenchido.' };
      }
      if (a.reaproveitar === true || a.reaproveitar === 'true') {
        // O mesmo pedido já feito neste PC nas últimas 12 h: devolve o resultado guardado (sem gastar de novo).
        const igual = [...(await this.tarefas())].reverse().find(x => (x.pc || 'pc1') === pc.id && x.estado === 'feita' &&
          x.texto.trim() === texto.slice(0, 8000).trim() && Date.now() - x.atualizado < PC_REAPROVEITAR_MS);
        if (igual) return { ...(await this.resumoTarefa(igual)), aviso: 'Reaproveitada: o mesmo pedido já tinha sido feito neste PC às ' + hora(igual.atualizado) + ' (nada novo foi rodado). Para fazer de novo, mande sem reaproveitar.' };
      }
      const t = { id: crypto.randomUUID().slice(0, 8), pc: pc.id, texto: texto.slice(0, 8000), pasta, estado: 'fila', criado: Date.now(), atualizado: Date.now(), progresso: [] };
      if (a.tela === false || a.tela === 'false' || (!temTela && pasta === 'editor')) t.tela = false;
      // Ficha conferida antes de sair: login de tela que fica em OUTRO PC volta para a conversa confirmar com ele.
      if (this.usaTela(t) && a.pc_confirmado !== true && a.pc_confirmado !== 'true') {
        // 30AJ: o cliente entra no mapa (cliente Herbomel + "gerenciador de anúncios" sem o nome no texto passava no PC errado).
        const fora = conferirMapa(texto + '\n' + (a.cliente ? String(a.cliente) : ''), pc, await this.pcs());
        if (fora) await this.anotarProblema('login_outro_pc', t);
        if (fora && !fora.pc_certo) return { erro: 'Não mandei: o mapa de logins ainda não sabe em qual PC fica o login de ' + fora.assunto + '. Pergunte ao Leonardo em qual PC rodar. Se ele confirmar este PC, mande de novo com pc_confirmado = true.' };
        if (fora) return { erro: 'Não mandei: pelo mapa de logins, ' + fora.assunto + ' fica no "' + fora.pc_certo + '", não no "' + this.rotulo(pc) + '". Pergunte ao Leonardo em qual PC rodar. Se ele confirmar este PC, mande de novo com pc_confirmado = true. Não troque de PC sozinho.' };
      }
      // Esteira: tipo da tarefa → limite de tempo e peso (sem IA, por palavras do pedido).
      const tipo = classificar({ texto, pasta, tela: this.usaTela(t), peso: a.peso, pesoDado: PESOS.includes(a.peso) });
      if (tipo.peso !== 'normal') t.peso = tipo.peso;
      t.tipo = tipo.tipo;
      t.limite_min = tipo.limite_min;
      if (tipo.sem_opus) t.sem_opus = true;
      // 24/12 (tipo.js): que serviço é; continuação de tarefa pesada também é pesada (limite só sobe).
      try {
        const de = continuaDe(texto), mae = de ? (await this.tarefas()).find(x => x.id === de) || await this.s.get(ARQUIVO.CHAVE + ':' + de) : null;
        t.trab = this.trabalhoDaTarefa(t, mae ? { [de]: mae.trab || this.trabalhoDaTarefa(mae) } : {});
        if (t.tipo === 'arquivos') t.limite_min = Math.max(t.limite_min, limitePesada(t.trab));
      } catch (e) { delete t.trab; }
      if (tipo.soCaminho) t.soCaminho = true;   // 22/12: era "manutenção" só pelo caminho: sem voltas automáticas a mais do que tinha
      // 18/12 (conserto 2): ficha do cliente + conferente antes de mandar.
      const todas = await fichas(this.s);
      let semCliente = false;
      if (Object.keys(todas).length) {
        // 24/12: era "manutenção" por palavra solta e só de arquivos: o conferente fica como era; na tela passa a valer.
        const mexe = !['leitura', 'manutencao'].includes(tipo.tipo) && !(tipo.soPalavra && !this.usaTela(t)) && !soLeitura(texto) || mudaCoisaDeCliente(texto);   // 25/12: "veja o preço e atualize o do site" também mexe
        const pedido = a.cliente ? String(a.cliente).trim() : '';
        const nenhum = ['nenhum', 'varios', 'nenhum cliente', 'interno'].includes(semAcentoF(pedido));
        const cit = citados(todas, texto), confirmou = a.cliente_confirmado === true || a.cliente_confirmado === 'true';
        const deIds = await clientesCitados(texto, id => this.tarefaOuArquivo(id));   // 25/12: tarefa de outro cliente citada pelo id
        let ficha = null;
        if (pedido && !nenhum) {
          ficha = acharFicha(todas, pedido);
          if (!ficha) return { erro: 'Não há ficha do cliente "' + pedido + '". Fichas: ' + Object.values(todas).map(f => f.nome).join(', ') + '. Mande cliente com um desses nomes, "nenhum" (tarefa interna) ou crie a ficha com ficha_cliente.' };
        } else if (!pedido && cit.length === 1) ficha = cit[0];
        else if (!pedido && cit.length > 1 && mexe) {
          return { erro: 'Não mandei: o pedido mexe em algo e cita mais de um cliente (' + cit.map(f => f.nome).join(', ') + '). Regra do Leonardo: cada cliente é separado. Mande de novo com o campo cliente (o cliente em que a tarefa mexe) ou divida em uma tarefa por cliente.' };
        }
        if (!ficha && mexe && !confirmou && mudaCoisaDeCliente(texto) && cit.length > 1) { await this.anotarProblema('cliente_misturado', t); return { erro: erroVarios(cit.map(f => f.nome)) }; }
        if (!ficha && nenhum && cit.length === 1 && mudaCoisaDeCliente(texto)) ficha = cit[0];
        if (!ficha && !pedido && deIds.length) ficha = acharFicha(todas, deIds[0].cliente);
        const alheia = ficha && mexe && !confirmou && deIds.find(x => x.cliente !== ficha.nome);
        if (alheia) { await this.anotarProblema('cliente_misturado', { ...t, cliente: ficha.nome }); return { erro: erroMistura(ficha.nome, alheia) }; }
        semCliente = !ficha && !pedido && this.usaTela(t) && mudaCoisaDeCliente(texto);
        if (semCliente) t.extra = LINHA_SEM_CLIENTE;
        if (ficha && mexe && a.cliente_confirmado !== true && a.cliente_confirmado !== 'true') {
          const outros = deOutros(todas, texto, ficha.nome);
          if (outros.length) await this.anotarProblema('cliente_misturado', { ...t, cliente: ficha.nome });
          if (outros.length) return { erro: 'Não mandei (conferente): a tarefa é da ' + ficha.nome + ' mas traz dado de outro cliente: ' + outros.map(o => o.cliente + ' (' + o.achou + ')').join('; ') + '. Confira com o Leonardo. Se estiver certo, mande de novo com cliente_confirmado = true.' };
        }
        if (ficha) { t.cliente = ficha.nome; if (mexe) t.extra = textoFicha(ficha); }
      }
      // 18/12 (receitas): tarefa de tela (não editor) → chave do lugar (+ cliente) e, se houver, como deu certo antes.
      if (a.sem_receita === true || a.sem_receita === 'true') t.sem_receita = true;
      // Revisor 24P (bug 2): só com cliente real (sem cliente ou "nenhum" a receita de uma marca ia para outra).
      if (RECEITAS.LIGADAS && !t.sem_receita && t.cliente && this.usaTela(t) && pasta !== 'editor') {
        const chave = chaveReceita(texto, t.cliente);
        if (chave) {
          t.chaveReceita = chave;
          const usar = await this.receitasPara(pc.id, chave, t.cliente);
          if (usar.length) { t.receita = textoReceitas(usar); t.receitaUsada = { chave, n: usar.length, de: usar.map(x => x.quando) }; }
        }
      }
      // 18/12 (27X, saúde dos logins): da última vez deslogado aqui → não barra; avisa e junta uma linha ao pedido.
      let avLogin = null;
      try { avLogin = await this.avisoLogin(pc, t); } catch (e) { avLogin = null; }
      if (avLogin) t.extra = (t.extra || '') + LINHA_DESLOGADO;
      const avBloq = await avisoBloqueio(this.s, pc, t, this.usaTela(t), !!avLogin);   // 24/12: só aviso, nunca impede
      if (avBloq) t.extra = (t.extra || '') + avBloq.linha;
      try { const l = await linhaJaDisse(this.s, t); if (l) t.extra = (t.extra || '') + l; } catch (e) { /* 24/12: é só ajuda */ }
      // 33BG: vídeo/editor para PC com o disco baixo visto há pouco → uma linha curta no pedido.
      if (DISCO.ligado && ehVideo(t)) { const d = await this.discoDe(pc.id); if (d && d.gb < DISCO.MIN_GB && Date.now() - d.em < DISCO.RECENTE_MS) t.extra = (t.extra || '') + linhaDisco(d.gb); }
      // 18/12 (conserto 3): revisor antes da entrega (entrega para cliente ou dinheiro).
      if (precisaRevisar(a, texto, tipo.soCaminho ? 'manutencao' : tipo.tipo)) t.revisar = true;   // 22/12: caminho no texto não muda quem é revisado
      if (a.sem_pausa === true || a.sem_pausa === 'true') t.sem_pausa = true;
      if (SEM_PERGUNTAR.ligado !== false && (a.sem_perguntar === true || a.sem_perguntar === 'true' || pedeSemPerguntar(texto))) t.sem_perguntar = true;   // 33AX
      if (a.sem_ceder === true || a.sem_ceder === 'true') t.sem_ceder = true;   // 18/12: nunca dá a vez por tempo (vez justa)
      if (a.sem_insistir === true || a.sem_insistir === 'true' || /sem_insistir/i.test(texto)) t.sem_insistir = true;   // 18/12
      if (a.sem_retentar === true || a.sem_retentar === 'true' || /sem_retentar/i.test(texto)) t.sem_retentar = true;   // 18/12
      if (a.sem_conferir === true || a.sem_conferir === 'true' || /sem_conferir/i.test(texto)) t.sem_conferir = true;   // 28Z
      if (a.sem_print === true || a.sem_print === 'true' || /sem_print/i.test(texto)) t.sem_print = true;   // 31AP
      if (a.sem_voltar === true || a.sem_voltar === 'true') t.sem_voltar = true;   // 18/12: não conferir sozinho depois
      if (a.sem_empurrao === true || a.sem_empurrao === 'true') t.sem_empurrao = true;   // 18/12: parada só avisa (sem empurrão)
      if (this.usaTela(t) && ehUrgente(a, texto)) t.urgente = true;
      // 23/12 (trava do valor): muda lance/verba ou cria/liga campanha → diz quanto está hoje, a hora e o objetivo.
      let trava = null;
      if (pasta !== 'editor' && t.tipo !== 'manutencao') { try { trava = conferirTrava(a, texto, { urgente: ehUrgente(a, texto) }); } catch (e) { trava = null; } }
      if (trava) {
        if (trava.faltou.length) await this.anotarProblema('sem_valor_atual', t);
        if (trava.barra) return { erro: trava.aviso };
        t.extra = (t.extra || '') + trava.linha;
      }
      // 18/12 (lentas): mesmo PC + lugar com histórico → quanto costuma levar (mediana do trabalho, 7 dias).
      let costuma = null;
      try { const kl = LENTAS.ligado ? chaveLenta(t, this.usaTela(t)) : null; if (kl && kl.lugar) costuma = costumaLevar(await this.duracoes(), pc.id, kl.chave); } catch (e) { costuma = null; }
      // 31AO (S1): limite pela duração real (histórico do PC + lugar ou "~N min" no pedido); nunca abaixo do tipo.
      if (LIMITE_REAL.ligado) {
        try {
          const ck = chaveLimite(chaveLenta(t, this.usaTela(t)));   // 32AY: vídeo/editor também (chave "video")
          const durs = ck ? await this.duracoes() : [];
          const lr = limiteReal({ tipo: tipo.tipo, limiteTipo: t.limite_min, texto, lista: durs, pc: pc.id, chave: ck });
          if (lr.motivo && lr.limite_min > t.limite_min) { t.limiteTipo = t.limite_min; t.limite_min = lr.limite_min; t.limiteMotivo = lr.motivo; }
          if (LIMITE_REAL.PREVISAO && ck) { const cm = costumaReal({ lista: durs, pc: pc.id, chave: ck }); if (cm) t.costumaMin = cm; }   // 33BK: base da previsão
        } catch (e) { /* fica o do tipo */ }
      }
      // 24/12 (limite.js): etapas pesadas, quantidade e espera escritas no pedido → tempo certo na primeira. Só sobe.
      try {
        const lc = limiteCerto({ texto, tipo: t.tipo, tela: this.usaTela(t), pasta, limite: t.limite_min });
        if (lc) { t.limiteTipo = t.limiteTipo || t.limite_min; t.limite_min = lc.limite_min; t.limiteMotivo = lc.motivo; }
      } catch (e) { /* fica o de antes */ }
      if (a.origem) t.origem = String(a.origem).slice(0, 60);
      // 24/12: a faixa pelas parecidas fica guardada na tarefa; o motivo do limite e o costuma_levar não dizem outro número.
      if (TIPO.FAIXA && t.trab) {
        try {
          const p = prever(anotacao(t, t.trab, 0, Date.now()), await this.basePrevisao());
          t.prev = p ? { ...p, cauda: p.cauda.filter(m => m > p.ate - 1).slice(-120) } : null;
          if (p) { delete t.costumaMin; if (t.limiteMotivo) t.limiteMotivo = t.limiteMotivo.replace(/ \(costuma levar ≈ \d+ min\)/, ''); if (costuma) costuma = textoPrevisao(p).replace(/^costuma levar /, ''); }
        } catch (e) { delete t.prev; }
      }
      const nota = tipo.ajuste ? 'Esteira: ' + tipo.ajuste + '; limite ' + t.limite_min + ' min.' : null;
      const ext = { ...(nota ? { esteira: nota } : {}), ...(avLogin ? { aviso_login: avLogin } : {}), ...(avBloq ? { aviso_bloqueio: avBloq.aviso } : {}), ...(trava ? { trava: trava.aviso } : {}), ...(semCliente ? { aviso_cliente: AVISO_SEM_CLIENTE } : {}), ...(costuma ? { costuma_levar: costuma } : {}) };
      // 22/12: linhas das ideias (lições, quem já fez, caminhos, provas) e o agente do contra na tarefa grande.
      try { t.ideias = await this.linhasIdeias(t, pc); if (!t.ideias) delete t.ideias; } catch (e) { delete t.ideias; try { await this.contarIdeia('falhou linhas', curto(e && e.message, 90)); } catch (e2) { /* segue */ } }
      let contra = false;
      try { contra = await this.querContra(t, a, pc); } catch (e) { contra = false; }
      if (this.usaTela(t)) { try { await this.darVezAoDono(pc.id); } catch (e) { /* segue */ } }   // 22/12 (43)
      const lista = await this.tarefas();
      if (contra) {
        t.contra = { ate: Date.now() + CONTRA.ESPERA_MS }; t.aguardando = true; t.paradoDesde = Date.now();
        linhaT(t, 'Tarefa grande: um agente do contra está lendo só o plano antes de começar (até 3 min).');
        lista.push(t);
        await this.gravarTarefas(lista);
        await this.mandarContra(t, pc);
        return { ...(await this.resumoTarefa(t)), ...ext, aviso: 'Tarefa grande: antes de começar, um agente do contra lê só o plano (até 3 min) e ela começa sozinha. Não mande de novo.' };
      }
      const lugar = await this.lugarDe(t, pc.id, lista);
      const dono = this.marcarLugar(t, lugar);
      if (dono) t.aguardando = true;
      // 18/12: urgente com a tela ocupada por tarefa comum → pede para ela dar a vez no próximo passo (ela continua depois).
      let cedendo = false;
      if (dono && t.urgente && !dono.urgente && !dono.rev && dono.estado === 'rodando') {
        dono.ceder = Date.now(); cedendo = true;
        dono.progresso = (dono.progresso || []).concat('Vai dar a vez a uma tarefa urgente (' + t.id + ') e continua sozinha depois.').slice(-PC_MAX_LINHAS);
      }
      lista.push(t);
      await this.gravarTarefas(lista);
      if (dono && t.urgente) {
        return { ...(await this.resumoTarefa(t)), ...ext, aviso: 'Urgente: passou na frente da fila da tela do PC "' + this.rotulo(pc) + '".' + (cedendo ? ' Pedi para a tarefa ' + dono.id + ' dar a vez no próximo passo; ela continua sozinha depois.' : ' Começa assim que a tela ficar livre.') };
      }
      if (dono && lugar.motivo) {   // 28AA
        return { ...(await this.resumoTarefa(t)), ...ext, aviso: (lugar.motivo === 'abas' ? 'As ' + lugar.n + ' abas do PC "' + this.rotulo(pc) + '" estão ocupadas' : 'Outra tarefa do mesmo cliente e site está rodando no PC "' + this.rotulo(pc) + '" (' + dono.id + ')') + '. Esta espera na fila e começa sozinha. Não mande para outro PC por conta própria.' };
      }
      if (dono) {
        return { ...(await this.resumoTarefa(t)), ...ext, aviso: 'A tela do PC "' + this.rotulo(pc) + '" está sendo usada por outra tarefa (' + dono.id + ': ' + tapar(dono.texto).slice(0, 60) + '…). Esta NÃO interrompe a outra: espera na fila e começa sozinha quando a tela ficar livre. Não mande para outro PC por conta própria (cada conversa roda no PC que o Leonardo escolheu).' };
      }
      await this.entregar(pc.id, this.itemNova(t));
      const { online, visto } = await this.online(pc.id);
      if (!online) {
        return { ...(await this.resumoTarefa(t)), ...ext, aviso: 'O PC "' + this.rotulo(pc) + '" está desligado ou sem internet (último contato: ' + hora(visto) + '). A tarefa fica guardada e começa quando ele ligar.' + await textoPrazo(this, t, true) };
      }
      const fim = await this.esperarFim(t.id, PC_ESPERA_FERRAMENTA_MS);
      const atual = (await this.tarefas()).find(x => x.id === t.id) || t;
      if (fim) return { ...(await this.resumoTarefa(atual)), ...ext };
      return { ...(await this.resumoTarefa(atual)), ...ext, aviso: 'Ainda rodando no PC (id ' + t.id + '). Não fique conferindo: quando acabar chega aviso no celular. Se precisar conferir, ver_tarefa_pc com o id espera até 45 s pelo fim; confira no máximo depois da previsão.' };
    }

    if (nome === 'ver_tarefa_pc') {
      const lista = await this.tarefas();
      if (!a.id) return this.pedirId(lista, 'Diga o id da tarefa (campo id): sem ele eu poderia mostrar a tarefa de outra conversa.', 4);
      const t = lista.find(x => x.id === String(a.id));
      if (!t) {
        const g = ARQUIVO.ligado && /^[\w-]{4,40}$/.test(String(a.id)) ? await this.s.get(ARQUIVO.CHAVE + ':' + a.id) : null;
        return g ? { ...(await this.resumoTarefa(g, !!a.completo)), guardada: 'já saiu da lista; fica guardada ' + ARQUIVO.DIAS + ' dias' } : { erro: 'Não achei essa tarefa.' };
      }
      if (['fila', 'rodando'].includes(t.estado) && a.esperar !== false) {
        await this.esperarFim(t.id, PC_ESPERA_VER_MS);
      }
      const atual = (await this.tarefas()).find(x => x.id === t.id) || t;
      const r = await this.resumoTarefa(atual, !!a.completo);
      if (CURTAS.ligado) {   // 23/12: o pedido é de quem mandou; ver de novo inteiro só com pedido = true. Pronta: 2 últimos passos bastam.
        if (a.completo && r.pedido && r.pedido.length > CURTAS.PEDIDO + 200 && a.pedido !== true && a.pedido !== 'true') r.pedido = r.pedido.slice(0, CURTAS.PEDIDO) + '… (inteiro: pedido = true)';
        if (!a.completo && atual.estado === 'feita' && r.andamento) r.andamento = r.andamento.slice(-2);
      }
      return r;
    }

    if (nome === 'responder_tarefa_pc') {
      const lista = await this.tarefas();
      // 18/12: aceita o id OU o número da pergunta ("P2" ou 2, no campo numero ou no id). Sem nenhum dos dois
      // continua recusando e lista as perguntas numeradas, para o "pode mandar" não cair na pergunta errada.
      const pedido = a.numero ?? a.id;
      const mNum = String(pedido ?? '').trim().match(/^p?\s*(\d{1,3})$/i);
      if (pedido === undefined || pedido === null || String(pedido).trim() === '') {
        const r = await this.pedirId(lista, 'Diga o id ou o número da pergunta (P1, P2…) que vai receber a resposta: sem ele a resposta poderia ir para a pergunta de outra conversa. Nada foi enviado.', 2);
        const e = await this.esperandoVoce(lista);
        if (e.perguntas.length) r.perguntas = e.perguntas.map(x => ({ numero: x.numero, id: x.id, pc: x.pc, pergunta: curto(x.pergunta, 160) }));
        return r;
      }
      const t = mNum ? lista.find(x => x.estado === 'pergunta' && x.num === +mNum[1]) : lista.find(x => x.id === String(pedido));
      const texto = String(a.texto || '').trim();
      if (!t) return { erro: mNum ? 'Nenhuma pergunta aberta com o número P' + mNum[1] + '. Veja perguntas_pc.' : 'Não achei essa tarefa.' };
      if (!texto) return { erro: 'Falta a resposta.' };
      if (['fila', 'rodando'].includes(t.estado)) return { erro: 'Essa tarefa ainda está rodando. Espere acabar ou cancele.' };
      if (ehComando(t) || lerComando(texto) || (COMANDO.GUIA && (entenderComando(texto) || {}).comando)) return { erro: 'COMANDO não tem conversa para continuar: mande outro com tarefa_no_pc.' };
      if (t.estado === 'cancelada') return { erro: 'Essa tarefa foi cancelada e não volta a rodar. Se o Leonardo quiser, mande uma tarefa nova.' };
      if (!(await this.pcs()).some(p => p.id === (t.pc || 'pc1'))) return { erro: 'O PC dessa tarefa não está mais ligado ao conector.' };
      if (MISTURA.ligado && !(a.cliente_confirmado === true || a.cliente_confirmado === 'true')) {   // 25/12: a resposta também pode misturar
        const e = await this.respostaMistura(t, texto);
        if (e) { await this.anotarProblema('cliente_misturado', t); return { erro: e }; }
      }
      // Revisor R (R8): o conferente da tarefa nova vale também para a resposta / pedido a mais.
      if (t.cliente && a.cliente_confirmado !== true && a.cliente_confirmado !== 'true') {
        const outros = deOutros(await fichas(this.s), texto, t.cliente);
        if (outros.length) {
          await this.anotarProblema('cliente_misturado', t);
          return { erro: 'Não mandei (conferente): a tarefa é da ' + t.cliente + ' mas traz dado de outro cliente: ' + outros.map(o => o.cliente + ' (' + o.achou + ')').join('; ') + '. Confira com o Leonardo. Se estiver certo, mande de novo com cliente_confirmado = true.' };
        }
      }
      // 22/12 (20): sempre = true → esta resposta vale para as próximas perguntas iguais (só sem risco).
      let sempreMsg = {};
      if (a.sempre === true || a.sempre === 'true') {
        const regra = t.estado === 'pergunta' && (await this.pcDaIdeia(t.pc)) ? this.regraSempre(t, texto) : null;
        if (regra) { const r = await this.guardarSempre(regra); sempreMsg = { vale_sempre: r.id + ': "' + r.pergunta + '" → ' + r.resposta + ' (voltar atrás: ajustar_pc { esquecer_sempre: "' + r.id + '" })' }; }
        else sempreMsg = { vale_sempre: 'Não: respondi só desta vez. Pergunta com dinheiro, publicação, mensagem, apagar, login, código ou campanha nunca vale para sempre.' };
      }
      try {   // 24/12: resposta de fato (qual conta, qual Chrome, qual pasta) fica guardada para o próximo pedido igual
        const f = fatoRespondido(t, texto);
        if (f && !deOutros(await fichas(this.s), texto, t.cliente).length) await guardarFato(this.s, f);
      } catch (e) { /* é só ajuda */ }
      const dono = await this.continuarComResposta(t, lista, texto);
      if (Object.keys(sempreMsg).length) return { ...(await this.resumoTarefa(t)), ...sempreMsg };
      if (dono) return { ...(await this.resumoTarefa(t)), aviso: 'Resposta guardada. A tela desse PC está com outra tarefa (' + dono.id + '); esta continua sozinha quando a tela ficar livre.' };
      const fim = await this.esperarFim(t.id, PC_ESPERA_FERRAMENTA_MS);
      const atual = (await this.tarefas()).find(x => x.id === t.id) || t;
      return fim ? this.resumoTarefa(atual) : { ...(await this.resumoTarefa(atual)), aviso: 'Continuando no PC. Pergunte depois com ver_tarefa_pc.' };
    }

    if (nome === 'cancelar_tarefa_pc') {
      const lista = await this.tarefas();
      if (!a.id) return this.pedirId(lista, 'Diga o id da tarefa a cancelar (campo id): sem ele eu poderia parar a tarefa de outra conversa ou de outro PC. Nada foi cancelado. Só cancele tarefa que o Leonardo pediu para cancelar.', 0);
      const t = lista.find(x => x.id === String(a.id));
      if (!t) return { erro: 'Não achei tarefa para cancelar.' };
      // 18/12: feita com volta marcada: cancelar só desliga a volta (nada está rodando no PC).
      if (t.estado === 'feita' && t.voltar) { delete t.voltar; t.atualizado = Date.now(); await this.gravarTarefas(lista); return { ok: true, id: t.id, mensagem: 'A tarefa já tinha sido entregue; não vou mais conferir sozinho.' }; }
      if (['feita', 'erro', 'cancelada'].includes(t.estado)) return { aviso: 'Essa tarefa já tinha acabado (' + t.estado + ').' };
      const esperava = !!t.aguardando;
      delete t.voltar;
      t.estado = 'cancelada'; t.cancelou = true;
      await this.apagarToques(t.id);   // 18/12: os botões do aviso desta tarefa param de valer
      delete t.aguardando;
      delete t.continuar;
      delete t.item;
      t.atualizado = Date.now();
      await this.gravarTarefas(lista);
      if (!esperava) await this.entregar(t.pc || 'pc1', { tipo: 'cancelar', id: t.id, criado: Date.now(), dele: true });   // dele: para também o que ela deixou rodando
      this.avisarMudanca(t.id, t);
      await this.liberarTela(t.pc || 'pc1');
      return { ok: true, id: t.id, mensagem: 'Pedi para o PC parar essa tarefa.' };
    }

    if (nome === 'gasto_pc') {
      const todos = (await this.s.get('pcGasto')) || {};
      const n = Math.max(1, Math.min(Number(a.dias) || 7, 31));
      const dias = Object.keys(todos).sort().slice(-n);
      const nomes = Object.fromEntries((await this.pcs()).map(p => ['pc:' + p.id, 'PC: ' + (p.apelido || p.nome)]));
      const somado = {};
      for (const d of dias) for (const [k, v] of Object.entries(todos[d])) {
        const x = somado[k] = somado[k] || { n: 0, custo: 0, tokens: 0, seg: 0 };
        x.n += v.n; x.voltas = (x.voltas || 0) + Math.max(v.r || 0, v.n); x.custo += v.custo; x.tokens += v.tokens; x.seg += v.seg || 0;
      }
      for (const x of Object.values(somado)) x.custo = Math.round(x.custo * 100) / 100;   // 25/12: arredonda só no fim (centavo pequeno sumia)
      const velhos = dias.filter(d => !(todos[d].total.r >= todos[d].total.n));
      const porCliente = Object.entries(somado).filter(([k]) => k.startsWith('cli:')).sort((x, y) => y[1].custo - x[1].custo)
        .map(([k, v]) => ({ cliente: k.slice(4), tarefas: v.n, custo_usd: v.custo, minutos: Math.round(v.seg / 60) }));
      const grupos = Object.entries(somado).filter(([k]) => k !== 'total' && !k.startsWith('cli:')).sort((x, y) => y[1].custo - x[1].custo)
        .map(([k, v]) => ({ grupo: nomes[k] || k.replace(/^de:/, 'de onde: ').replace(/^tipo:/, 'tipo: '), tarefas: v.n, custo_usd: v.custo, tokens: v.tokens }));
      const poucos = CURTAS.ligado && a.tudo !== true && a.tudo !== 'true' && grupos.length > CURTAS.GRUPOS + 5, resto = poucos ? grupos.slice(CURTAS.GRUPOS) : [];
      const grupinhos = poucos ? grupos.slice(0, CURTAS.GRUPOS).concat({ grupo: 'outros ' + resto.length + ' (todos: tudo = true)', custo_usd: Math.round(resto.reduce((n, x) => n + x.custo_usd, 0) * 100) / 100 }) : grupos;
      const caras = (await this.tarefas()).filter(t => t.gasto).sort((x, y) => y.gasto.custo_usd - x.gasto.custo_usd).slice(0, 10)
        .map(t => ({ id: t.id, quando: hora(t.criado), pedido: tapar(t.texto).slice(0, 70), custo_usd: t.gasto.custo_usd, tokens: t.gasto.tokens, rodadas: t.gasto.rodadas, ...(t.gasto.voltas ? { voltas: t.gasto.voltas } : {}), minutos: Math.round((t.gasto.segundos || 0) / 6) / 10, modelo: t.gasto.modelo }));
      return {
        dias: dias.map(d => ({ dia: d, tarefas: todos[d].total.n, voltas: todos[d].total.r, custo_usd: todos[d].total.custo, tokens: todos[d].total.tokens })),
        ideias: await this.placarIdeias(), aprendi: await this.oQueAprendi(), trocar_cedo: await (async () => { const m = await this.modeloCedo(); return { aprendeu_com: m.n[0] + m.n[1], placar_em_segredo: m.placar }; })(),
        melhorar: !PROBLEMAS ? 'desligado' : (m => m.length ? m : 'nada anotado nos últimos 7 dias')(resumoProblemas(await this.problemas())),
        mais_lentas: !LENTAS.ligado ? 'desligado' : (m => m.length ? m.map(x => x.texto) : 'nada medido nos últimos 7 dias')(await this.maisLentas()),
        tempos: (await this.resumoTempos(n)) || 'conta a partir de 18/12/2026 (mediana em minutos; espera = fila da tela; ate_10_min = tarefas com até 10 min de trabalho)',
        total: somado.total || { n: 0, custo: 0, tokens: 0 }, por_cliente: porCliente.length ? porCliente : 'conta a partir de 18/12/2026', por_grupo: grupinhos, mais_caras: caras,
        nota: 'Só as tarefas mandadas aos PCs (agente 1.8.0+). custo_usd = equivalente em dólar da API que o Claude Code informa; na assinatura Max não é cobrado assim, mas mostra o que pesa mais. Conversas do app e agentes extras não entram aqui. É estimativa, não cobrança.' +
          (velhos.length ? ' Até ' + velhos[velhos.length - 1] + ' "tarefas" contava cada uma das voltas, e o custo até 24/12 pode ter somado a mesma conversa mais de uma vez.' : '')
      };
    }

    if (nome === 'listar_tarefas_pc') {
      const n = Math.max(1, Math.min(Number(a.quantas) || 10, PC_MAX_TAREFAS));
      let lista = (await this.tarefas()).filter(t => !t.interna || a.internas === true || a.internas === 'true');   // 22/12: as internas do servidor só com internas = true
      if (a.pc) {
        const e = await this.escolher(a.pc);
        if (e.erro) return e;
        lista = lista.filter(t => (t.pc || 'pc1') === e.pc.id);
      }
      const out = [];
      const curta = CURTAS.ligado && a.completo !== true && a.completo !== 'true';
      if (curta && listaCurta()) {   // magro.js
        const pcs = await this.pcs(), quais = taparTudo(lista.slice(-n)).reverse();
        for (const t of quais) { const pc = pcs.find(p => p.id === (t.pc || 'pc1')); out.push(magraDaLista(t, await this.resumoTarefa(t), quais.length, pc && (pc.apelido || pc.nome))); }
        return listaMagra(lista.length, out);
      }
      for (const t of taparTudo(lista.slice(-n)).reverse()) {   // inteiro: ver_tarefa_pc com o id
        const r = await this.resumoTarefa(t);
        if (curta && !['fila', 'rodando'].includes(t.estado)) {   // 23/12
          for (const k of ['resposta', 'pergunta']) if (r[k] && r[k].length > CURTAS.RESPOSTA) r[k] = r[k].slice(0, CURTAS.RESPOSTA) + '… (inteira: ver_tarefa_pc)';
          for (const k of ['andamento', 'arquivos', 'receita', 'receita_guardada', 'ideias', 'onde']) delete r[k];
        }
        out.push(r);
      }
      return { total: lista.length, tarefas: out };
    }

    return null; // não é ferramenta do PC
  }
}

// 25/12: o vigia de minuto em minuto também cuida do que vence (ver vence.js). Tudo junto aqui para não brigar com as outras peças.
import { VENCE, velhaDeRisco, textoPrazo, aindaVale, textoVenceu, vigiarVence } from './vence.js';
export { VENCE };
const vigiarSemVence = ParteDoPC.prototype.vigiar;
ParteDoPC.prototype.vigiar = async function (agora, ...resto) {
  const r = await vigiarSemVence.call(this, agora, ...resto);
  if (r) try { r.vence = await vigiarVence(this, agora); } catch (e) { r.vence = 'erro: ' + String(e && e.message).slice(0, 120); }
  return r;
};

Object.assign(ParteDoPC.prototype, ParteComando, ParteComandoGuia);   // 24/12: comando.js
Object.assign(ParteDoPC.prototype, METODOS_LOGIN_PC);   // 26/12: login_pc.js
Object.assign(ParteDoPC.prototype, ParteIdeias);   // 22/12: ideias.js

export const PC_INSTRUCOES =
  ' PCs DO LEONARDO (tarefa_no_pc): manda um pedido a um Claude num PC dele (Windows, Editor Toledo, arquivos, placa de ' +
  'vídeo). Só quando ele pedir; escreva a tarefa completa (o PC não vê esta conversa) e junte pedidos pequenos do mesmo PC. ' +
  'QUAL PC: no começo de cada conversa PERGUNTE em qual PC ela roda ("meu PC" = PC do Leonardo) e mande tudo só para ele; ' +
  'nunca escolha nem troque sozinho. tela: true = tela/mouse/teclado/navegador (espera a vez); false = só arquivos/terminal. ' +
  'peso: "leve" (ler, listar, copiar, baixar, conferir; gasta bem menos), "normal" (padrão), "forte" (difícil); o servidor ' +
  'já põe leve no que só lê ou mexe em arquivo (mande peso para mudar). Guarde o id (ver/responder/cancelar); nunca mexa em ' +
  'tarefa de outra conversa. NÃO fique conferindo: o aviso chega no celular quando acaba, dá erro, pergunta ou para ' +
  '(ver_tarefa_pc espera até 45 s). PERGUNTA: leia para ele e mande a resposta com responder_tarefa_pc (id ou número P1, ' +
  'P2…, o mesmo do aviso); se ele respondeu no botão do aviso e a tarefa saiu de "pergunta", não pergunte de novo. ' +
  'perguntas_pc = tudo que espera por ele (todos os PCs); esperando_voce vem nas respostas. Login de outro PC: a tarefa ' +
  'volta com erro; pergunte e, se ele confirmar, mande pc_confirmado. CLIENTES separados: mande cliente na tarefa que mexe ' +
  'em algo (a ficha_cliente vai junto e o conferente barra dado de outro cliente); cliente_confirmado só depois que ele ' +
  'confirmar. Entrega para cliente ou com dinheiro passa pelo revisor (a resposta traz a nota). URGENTE: pausar/desligar ' +
  'campanha ou anúncio (ou urgente = true) fura a fila da tela. O servidor sozinho: tenta de novo erro passageiro, ' +
  'continua a que parou só pelo limite de tempo, insiste antes do "não dá" (senha, código, captcha e pagamento ficam com ' +
  'ele), volta para conferir o que ficou aguardando, dá a vez na tela, empurra tarefa parada, pausa a que gira em falso ' +
  'perguntando "Continuo?", lembra pergunta parada (encerra com 24 h) e guarda receitas; você só acompanha. Campos sem_* ' +
  'desligam um automático só naquela tarefa; use só se ele pedir. gasto_pc = gasto e o que melhorar; estado_pc traz o link do painel. ' +
  'EDITOR TOLEDO: mudança no editor = tarefa (onde = "editor") só no ramo previa de %USERPROFILE%\\Editor Toledo\\repo ' +
  '(VERSAO, NOVIDADES.md, testes, push previa); com 100% dos testes a mesma tarefa libera (push previa:principal, ' +
  'py.bat --atualizar, seguranca.py integridade criar + conferir); falhou = não libera e conta. "volta" = py.bat --voltar. ' +
  'PC novo: "Ligar conector do PC" mostra um código de 6 dígitos para o ligar_pc.';

const sem = { type: 'object', properties: {}, additionalProperties: true };
const campoPc = { type: 'string', description: 'apelido ("PC do Leonardo", "PC Gabriela"), nome ou id; obrigatório com 2+ PCs (o desta conversa)' };
export const PC_FERRAMENTAS = [
  { name: 'ligar_pc', description: 'Liga um PC do Leonardo ao conector com o código de 6 dígitos da janela "Ligar conector do PC".', inputSchema: { type: 'object', properties: { codigo: { type: 'string' }, apelido: { type: 'string', description: 'ex.: "PC do Leonardo"' }, principal: { type: 'boolean' }, novo: { type: 'boolean', description: 'outro PC com o mesmo nome do Windows (com o OK dele)' }, trocar: { type: 'boolean', description: 'mesmo PC, chave nova (com o OK dele)' } }, required: ['codigo'], additionalProperties: true }, annotations: { readOnlyHint: false, destructiveHint: false } },
  { name: 'estado_pc', description: 'PCs ligados (online, versão, tela ocupada) e tarefas em andamento.', inputSchema: sem, annotations: { readOnlyHint: true } },
  { name: 'ajustar_pc', description: 'Muda apelido, escolhe o principal ou esquece um PC. interruptor + valor: liga/desliga um conserto sem publicar (lista fixa; valor null volta ao padrão). liberado = true quando ele diz que o PC está liberado (usa a tela sem esperar o mouse parar; horas, padrão 3); false desliga.', inputSchema: { type: 'object', properties: { pc: campoPc, apelido: { type: 'string' }, principal: { type: 'boolean' }, dele: { type: 'boolean', description: 'false = PC de outra pessoa (não avisa o celular dele)' }, esquecer: { type: 'boolean' }, liberado: { type: 'boolean', description: 'true = ele liberou usar a tela; false desliga' }, horas: { type: 'number', description: 'quanto tempo liberado (0,5 a 12; padrão 3)' }, interruptor: { type: 'string', description: 'NOME.campo, ex.: SILENCIO.ligado' }, valor: { type: ['boolean', 'number', 'null'] }, bronca: { type: 'string', description: 'reclamação dele que se repete vira prova (com vale_para, proibido, exige, cliente)' }, esquecer_sempre: { type: 'string', description: 'ex.: S1' }, autonomia: { type: 'string', description: 'assunto de perguntas_pc.apostas; só com o sim dele' } }, additionalProperties: true }, annotations: { readOnlyHint: false, destructiveHint: false } },
  { name: 'tarefa_no_pc', description: 'Manda uma tarefa ao Claude de um PC do Leonardo (só quando ele pedir). Espera ~20 s; se não acabar, volta o id. 1ª linha "COMANDO: programa subcomando --chave valor" = só leitura, sem IA, em segundos, e a figura volta junto (pc estado|arquivos|ler, acervo buscar|prontos|usados, preparo quadros|folha|transcrever, leituras google-ads; "COMANDO: ajuda" mostra todos). Mexe em lance, verba ou campanha: leia o valor de agora antes e mande valor_atual, lido_em e objetivo. liberar_pc = true (campo extra) só se ele disser que o PC está liberado (3 h).', inputSchema: { type: 'object', properties: { texto: { type: 'string', description: 'o pedido completo' }, onde: { type: 'string', enum: ['geral', 'editor'], description: '"editor" = dentro do Editor Toledo (vídeos)' }, pc: campoPc, tela: { type: 'boolean', description: 'OBRIGATÓRIO: true = tela/mouse/navegador; false = arquivos/terminal (editor: false)' }, peso: { type: 'string', enum: ['leve', 'normal', 'forte'], description: 'leve = gasta bem menos; padrão normal' }, reaproveitar: { type: 'boolean', description: 'true = devolve o resultado do MESMO pedido neste PC nas últimas 12 h' }, pc_confirmado: { type: 'boolean', description: 'true só depois que ele confirmou este PC para login de outro' }, cliente: { type: 'string', description: 'cliente da ficha ou "nenhum"' }, valor_atual: { type: 'string', description: 'anúncio: quanto está HOJE, lido agora (ex.: "R$ 5,00")' }, lido_em: { type: 'string', description: 'hora dessa leitura, ex.: "14h10" (vale 60 min)' }, objetivo: { type: 'string', description: 'anúncio: o que se quer e onde a pessoa cai (site, Perfil do Google, WhatsApp)' }, cliente_confirmado: { type: 'boolean', description: 'true só depois que ele confirmou dado de outro cliente' }, urgente: { type: 'boolean', description: 'true = fura a fila da tela (automático para pausar/desligar campanha); false desliga' }, sem_pausa: { type: 'boolean', description: 'não pausar quando gira em falso' }, sem_ceder: { type: 'boolean', description: 'não dar a vez na tela' }, sem_insistir: { type: 'boolean', description: 'aceita "não consegui" de primeira' }, sem_retentar: { type: 'boolean', description: 'erro passageiro não tenta de novo' }, sem_empurrao: { type: 'boolean', description: 'parada só avisa, sem empurrão' }, sem_voltar: { type: 'boolean', description: 'não volta para conferir o que ficou aguardando' }, sem_receita: { type: 'boolean', description: 'não usa nem guarda receita' }, sem_contra: { type: 'boolean', description: 'tarefa grande sem o agente do contra' }, revisar: { type: 'boolean', description: 'revisor antes da entrega (automático para cliente/dinheiro); false desliga' }, origem: { type: 'string', description: 'ex.: "celular", "PC Gabriela"' } }, required: ['texto', 'tela'], additionalProperties: true }, annotations: { readOnlyHint: false, destructiveHint: false, openWorldHint: true } },
  { name: 'ver_tarefa_pc', description: 'Estado de uma tarefa (pelo id). Rodando: espera até 45 s pelo fim e responde curto com a previsão.', inputSchema: { type: 'object', properties: { id: { type: 'string' }, completo: { type: 'boolean', description: 'resposta e andamento inteiros' }, esperar: { type: 'boolean', description: 'false = não espera' } }, additionalProperties: true }, annotations: { readOnlyHint: true } },
  { name: 'responder_tarefa_pc', description: 'Manda a resposta do Leonardo a uma tarefa parada com pergunta (ou um pedido a mais nela). Diga o id OU o número da pergunta (P1, P2…).', inputSchema: { type: 'object', properties: { id: { type: 'string', description: 'id da tarefa desta conversa' }, numero: { type: 'string', description: 'número da pergunta, ex.: "P2" (o do aviso no celular e do perguntas_pc)' }, texto: { type: 'string' }, sempre: { type: 'boolean', description: 'true só se ELE disser que essa resposta vale sempre (a mesma pergunta não chega mais)' }, cliente_confirmado: { type: 'boolean', description: 'true só depois que ele confirmou dado de outro cliente' } }, required: ['texto'], additionalProperties: true }, annotations: { readOnlyHint: false, destructiveHint: false } },
  { name: 'cancelar_tarefa_pc', description: 'Para a tarefa do id dado (só a que o Leonardo pediu para parar).', inputSchema: { type: 'object', properties: { id: { type: 'string' } }, required: ['id'], additionalProperties: true }, annotations: { readOnlyHint: false, destructiveHint: false } },
  { name: 'listar_tarefas_pc', description: 'Últimas tarefas dos PCs (ou de um), com estado.', inputSchema: { type: 'object', properties: { quantas: { type: 'number' }, pc: campoPc }, additionalProperties: true }, annotations: { readOnlyHint: true } },
  { name: 'ficha_cliente', description: 'Ficha por cliente (objetivo, contas, PC/navegador, endereço, regras) guardada só no servidor. Sem cliente: lista. Com cliente: lê. Com texto/apelidos/sinais: salva. Os sinais (endereço, CEP, telefone, Perfil do Google, id de conta, site) são o que o conferente procura nas tarefas de OUTRO cliente.', inputSchema: { type: 'object', properties: { cliente: { type: 'string' }, texto: { type: 'string', description: 'até 2500 letras' }, apelidos: { type: 'array', items: { type: 'string' } }, sinais: { type: 'array', items: { type: 'string' } }, apagar: { type: 'boolean' } }, additionalProperties: true }, annotations: { readOnlyHint: false, destructiveHint: false } },
  { name: 'perguntas_pc', description: 'Lista única do que espera o Leonardo em todos os PCs: perguntas paradas (com o texto) e tarefas sem passo novo.', inputSchema: sem, annotations: { readOnlyHint: true } },
  { name: 'gasto_pc', description: 'Quanto as tarefas dos PCs gastaram e quanto tempo levaram: por dia, por cliente (com minutos), por PC, por tipo, cronômetro (trabalho x espera da tela) e as mais caras.', inputSchema: { type: 'object', properties: { dias: { type: 'number', description: 'padrão 7, máx. 31' } }, additionalProperties: true }, annotations: { readOnlyHint: true } }
];

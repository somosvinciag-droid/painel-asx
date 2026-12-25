// Tipo, limite e previsão das tarefas dos PCs (24/12/2026). Sem IA, não gasta crédito.
// Medido em 3 dias: 104 de 400 tarefas viraram "manutenção do PC" (5 min) por palavra solta ("espaço livre no disco" no
// fim do pedido, "não feche o agente"), e transcrever, tirar quadros ou listar pasta grande tinha 10 min e recomeçava.
// 1. objetivoDe(): o que se PEDE, sem cuidados ("só leitura", "sem tela", "não apague"), lugar e lista do que voltar.
// 2. trabalhoDe(): que serviço é (mídia, nuvem, pasta grande, teste, conector, leitura; na tela, o lugar + só lê/mexe).
// 3. prever()/textoPrevisao(): faixa pelas parecidas de verdade; quando passa dela, a cauda real; sem base, "não sei prever".
// Desligar sem publicar: ajustar_pc { interruptor: "TIPO.OBJETIVO" | "TIPO.PESADA" | "TIPO.FAIXA", valor: false }.
//  OBJETIVO: manutenção só quando o objetivo é o próprio PC (as outras ficam com o peso, o modelo e o conferente de antes).
//  PESADA: MIDIA_MIN e GRANDE_MIN são o mínimo de tempo da tarefa de arquivo pesada (nunca encurta o de hoje).
//  FAIXA: previsão em faixa (false = "tarefas assim levam ~N min", como era).
export const TIPO = { OBJETIVO: true, PESADA: true, MIDIA_MIN: 30, GRANDE_MIN: 25, FAIXA: true };
// 24/12 (trabalho solto): comando demorado roda no PC sem a IA acordada esperando; a mesma conversa volta quando ele acaba
// (agente 1.16.0+, conector/solto.py). false = nenhuma tarefa nova sai com isso; a que já está sozinha termina normal.
export const SOLTO = { ligado: true };
export const BASE = { CHAVE: 'pcBase', MAX: 300, DIAS: 14, PERTO: 12, MINIMO: 5, CAUDA: 3, TETO: [0.35, 1.6], SEMENTE: 400 };

const limpo = x => String(x || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();
const semCuidados = t => t.replace(/\b(so|somente|quase tudo e so) (leitura|leitur\w*|olhar|ler)\b/g, ' ').replace(/\b(nao|nunca|nem|jamais|sem|nada de|nada|exceto)\b[^.,;:!?\n]{0,120}/g, ' ');
const semLugares = t => t
  .replace(/(["'`])(?:[a-z]:|%\w+%|\$\w+|~|\.{1,2})?[\\/][^"'`\n]*\1/g, ' ')
  .replace(/(?:\b[a-z]:|%\w+%|~|\$env:\w+)[\\/][^\n"'`,;()]{0,160}/g, ' ')
  .replace(/\b(?:documentos?|documents)[\\/]claude no pc\b[^\s"'`,;()]*|\bclaude no pc[\\/][^\s"'`,;()]*|\bpastas? (?:do |")?claude no pc\b/g, ' ');
// Título de parte do pedido ("ONDE:", "2) ITENS:", "VOLTE COM:") e frase que é só cuidado ou cabeçalho.
const PARTE = /^\s*(onde|itens|entradas?|saidas?|pasta de saida|clientes|pegue|contexto|se der erro|se nao|volte com|responda|resposta|regras?|cuidados?|importante|etapa \d|ordem)\b[^:\n]{0,40}:/;
const ITEM = /^\s*(\d{1,2}|[a-z])\s*[).]\s+/;
const CUIDADO = /^\W*(so (leitura|ler|olhar|arquivos?|consulta|powershell)|somente leitura|sem |nao |nunca |nada |originais |use |curta|tarefa (curta|leve)|ate \d|pare (em|as|aos)|em primeiro plano|looping de|rodada|etapa|pc d[oa] |mesmo esquema|cada cliente|chrome |quase tudo e so|o leonardo (viu|aprovou|pediu|confirmou|autorizou|respondeu))/;

const NO_FIM = /(^|,|\be )\s*((me )?(diga|responda|conte|informe) (no fim|no final|ao (final|terminar|acabar))|no fim|no final|ao (final|terminar|acabar)|depois,? (me )?(diga|responda|conte))\b.*/;   // o que contar no fim não é o objetivo
const DIGA = /^(e )?(me )?(diga|responda|conte|avise|informe)\b/;
// As frases que dizem o que se quer (até 2), já sem acento, cuidados, parênteses e caminhos. Pedido que só tem cuidados
// antes da lista numerada: valem os primeiros itens.
export function objetivoDe(texto) {
  let t = limpo(texto).replace(/\b(para|na|nesta) (a )?pasta (desta|da) tarefa\b/g, ' ');
  const m = t.match(/\bobjetivo\b[^:\n]{0,40}:/);
  if (m) t = t.slice(m.index + m[0].length);
  t = semLugares(t).replace(/\([^()\n]{0,200}\)/g, ' ');
  const frases = [], itens = [];
  let naLista = false;
  for (const linha of t.split('\n')) {
    if (PARTE.test(linha)) { if (frases.length) break; continue; }
    if (ITEM.test(linha)) naLista = true;
    for (const f of linha.split(/[.!?;](?=\s|$)/)) {
      const s = f.replace(ITEM, '').replace(/^\W*tarefa curta\s*:/, ' ').trim();
      if (s.replace(/\W/g, '').length < 6 || (CUIDADO.test(s) && !/:\s*\w{4}/.test(s))) continue;
      if (frases.length && DIGA.test(s)) continue;
      const u = semCuidados(s.replace(NO_FIM, ' ')).replace(/\s+/g, ' ').trim();
      if (u.replace(/\W/g, '').length >= 6) (naLista ? itens : frases).push(u);
    }
    if (frases.length >= 2) break;
  }
  return (frases.length ? frases.slice(0, 2) : itens.slice(0, 3)).join('. ').slice(0, 600);
}

// O próprio PC é o assunto do objetivo. "Espaço livre no disco" ou "agente" só citados não contam.
const DO_PC = /\b(memoria( ram)?\b(?! do (projeto|canal|claude))|ram\b|disco( c)?\b|limpeza|limpar|limpe|espaco (em|no) disco|desempenho|lentid|(pc|computador|notebook) (esta |ta |anda )?(muito )?(lento|travando)|reinici|driver|inicializa|startup|gerenciador de tarefas|processos?\b|temperatura|(agente|conector) (do|no) pc|claude no pc|windows|antivirus|desfragment|medi(r|cao) d[oe] (sistema|pc|computador))/;
// Anúncio, verba ou publicação no objetivo nunca é "manutenção": essa tarefa passa pela trava do valor e pelo conferente.
const NEGOCIO = /\b(campanhas?|anuncios?|verbas?|lances?|orcamento|google ads|meta ads|public(ar|a|ue)|post(ar|a|e))\b/;
export function ehDoPc(texto) { const o = objetivoDe(texto); return DO_PC.test(o) && !NEGOCIO.test(o); }

const MIDIA = /\b((folhas?|paineis|mosaicos?) (de|com|das?|dos?) .{0,25}(miniaturas?|contatos?|fotos|quadros?)|(tir|extra|faca|faz|mont)\w* .{0,40}\bminiaturas|transcrev\w*|(fa[cz]\w+|rod\w+) (a |as )?transcri\w+|whisper|ffmpeg|render(iz\w*)?|upscale|(tir|extra|peg|separ|mand)\w* .{0,60}\bquadros|folhas? (com|de) .{0,20}quadros?|(extra|separ|limp|tir)\w* .{0,30}\b(audio|som|voz)\b|(cort|recort|convert|comprim|mont|export)\w* .{0,50}\b(videos?|trechos?|previas?|takes?|reels?)|takes? repetid\w*)/;
const NUVEM = /\b((sub(ir|a|a-o|indo)|envi(ar|e)|mand(ar|e)|copi(ar|e|em)|pass(ar|e)|post(ar|e))\b.{0,120}\b(drive|nuvem)|(baix(ar|e|em)|download)\b.{0,80}\b(arquivos?|videos?|fotos?|gravac\w+|pastas?|drive|anexos?|mp4|lrf|musicas?)\b|conector do google drive)/;
const GRANDE = /\b(list(ar|e|agem)|junt(ar|e)|procur(ar|e)|ach(ar|e)|varr(er|a)|copi(ar|e)|compact(ar|e)|organiz(ar|e)|separ(ar|e)|invent)\w*\b.{0,160}\b(pastas?|subpastas?|videos?|gravac\w+|fotos?|projetos?|transcric\w+|zip|tar)\b/;
const TESTE = /\b(rod(ar|e)|medi(r|cao)|cronometr\w+|prov(ar|e)|test(ar|e))\b.{0,80}\b(testes?|scripts?|bateria|editor|programa|uma vez)\b/;
const CONECTOR = /\b(bling|loja integrada|meta-toledo|meta\.py|conector (do|da|de)|\bapi\b)/;
export const PESADAS = ['midia', 'nuvem', 'grande'];
const NO_DRIVE = /\bg:[\\/](meu drive|shared drives|drives)/;   // pasta do Drive montada no PC: ler e listar é lento
// "Continuação da tarefa 1a2b3c4d": o serviço é o da tarefa citada (null = não é continuação).
export function continuaDe(texto) { const m = limpo(texto).slice(0, 400).match(/\b(?:continu(?:acao|ar|ando|a|e)|complement\w+|complet\w+)\b[^.\n]{0,40}\b([0-9a-f]{8})\b/); return m ? m[1] : null; }
// O que se quer de volta e o plano B não dizem que serviço é ("volte com: quantos ffmpeg estão rodando").
const semVolta = t => t.split(/\n\s*(?:volte com|respond\w+|resposta|se der erro)\b[^:\n]{0,40}:/)[0];
// "Até 7 min", "pare em 7 min", "se levar mais de 7 min": o teto que o próprio pedido dá (0 = não dá). "Espere até 3 min" não é.
export function tetoDoPedido(texto) {
  // 24/12: o tempo de UM item da lista ("1) procurar, até 3 min") não é o da tarefa inteira
  for (const f of limpo(texto).split('\n').filter(l => !ITEM.test(l)).join('\n').split(/[.!?;\n]/)) {
    if (/\b(espere|esperar|aguard\w+|a cada|continua\w*)\b/.test(f)) continue;
    const m = f.match(/\b(?:ate|pare (?:em|aos)|no maximo|maximo de|levar mais de|passar de)\s+(?:uns |cerca de )?(\d{1,2})\s*min(?:utos?)?\b/);
    if (m && +m[1]) return +m[1];
  }
  return 0;
}
// O pedido sem cuidados, caminhos e "volte com" (limite.js lê as etapas daqui).
export const servicoEm = texto => semCuidados(semLugares(semVolta(limpo(texto))));
// Que serviço é. lugar = chave do lugar da tarefa de tela (chaveReceita), le = só lê.
export function trabalhoDe({ texto, tela, pasta, tipo, lugar, le }) {
  if (pasta === 'editor' || tipo === 'video') return 'editor';
  if (tipo === 'manutencao') return 'pc';
  if (tela) return 'tela:' + (lugar || 'geral') + (le ? ':le' : ':mexe');
  const t = semCuidados(semLugares(semVolta(limpo(texto)))).replace(/\b(para|na|nesta) (a )?pasta (desta|da) tarefa\b/g, ' ').replace(/[ \t]+/g, ' ');
  if (MIDIA.test(t)) return 'midia';
  if (NUVEM.test(t)) return 'nuvem';
  if (GRANDE.test(objetivoDe(texto)) || (t.match(new RegExp(GRANDE.source, 'g')) || []).length >= 2) return 'grande';
  if (NO_DRIVE.test(limpo(texto))) return 'grande';
  if (TESTE.test(t)) return 'teste';
  if (CONECTOR.test(t)) return 'conector';
  return 'leitura';
}
export function limitePesada(trab) { return !TIPO.PESADA || !PESADAS.includes(trab) ? 0 : trab === 'midia' ? TIPO.MIDIA_MIN : TIPO.GRANDE_MIN; }

// ---------------------------------------------------------------- previsão
const VAZIAS = new Set('para pela pelo pelos pelas como cada este esta esse essa isso deste desta dele dela neste nesta aqui hoje agora ontem todos todas tudo mais menos muito onde quando qual quais meus minha seus foram esta estao entre sobre ainda depois antes tarefa pedido leonardo claude pasta arquivo arquivos texto textos cliente'.split(' '));
export function palavrasDe(texto) {
  return [...new Set(objetivoDe(texto).split(/[^a-z]+/).filter(p => p.length > 3 && !VAZIAS.has(p)).map(p => p.slice(0, 6)))].slice(0, 14);
}
const serie = o => limpo(o).replace(/\([^)]*\)?/g, ' ').replace(/[^a-z ]+/g, ' ').replace(/\s+/g, ' ').trim();
const junta = (a, b) => { if (!a.length || !b.length) return 0; const n = a.filter(x => b.includes(x)).length; return n / Math.min(a.length, b.length); };
const classe = trab => PESADAS.includes(trab) ? 'pesada' : trab.startsWith('tela:') ? trab.replace(/^tela:.*:/, 'tela:') : trab;

// O que se guarda de cada tarefa pronta (nada do pedido além de até 14 pedaços de palavra).
export function anotacao(t, trab, min, quando) {
  return { id: t.id, q: quando, pc: t.pc || 'pc1', tr: trab, or: serie(t.origem).slice(0, 40), pa: palavrasDe(t.texto), te: tetoDoPedido(t.texto), m: Math.round(min * 10) / 10 };
}
// As parecidas (até PERTO), da mais para a menos parecida: vale o mesmo serviço, as mesmas palavras do objetivo, a mesma
// origem, o mesmo cliente de fila (PC) e, no empate, a mais nova. Só do mesmo porte. null = não há base.
export function parecidasDe(alvo, base) {
  const nota = x => (x.tr === alvo.tr ? 1 : 0) + 1.5 * junta(alvo.pa, x.pa) + (alvo.or && x.or === alvo.or ? 1 : 0) + (x.pc === alvo.pc ? 0.2 : 0);
  const b = (base || []).filter(x => x && x.id !== alvo.id && x.m > 0 && classe(x.tr) === classe(alvo.tr))
    .map(x => ({ x, n: nota(x) })).sort((a, c) => c.n - a.n || c.x.q - a.x.q).slice(0, BASE.PERTO).map(y => y.x);
  return b.length >= BASE.MINIMO ? b : null;
}
// Faixa em que caem umas 7 de cada 10 (do 1º sexto ao 5º sexto) e o meio.
const corte = (a, p) => { const i = p * (a.length - 1), k = Math.floor(i); return a[k] + (a[Math.min(k + 1, a.length - 1)] - a[k]) * (i - k); };
export function faixaDe(mins) {
  const a = mins.slice().sort((x, y) => x - y);
  return { de: corte(a, 1 / 6), meio: corte(a, 0.5), ate: corte(a, 5 / 6), n: a.length };
}
// O pedido deu o teto ("até 7 min"): vale quanto as outras com teto levaram do teto delas (com menos de 8 medidas, BASE.TETO).
export function prever(alvo, base) {
  const comTeto = alvo.te ? (base || []).filter(x => x && x.id !== alvo.id && x.te).sort((a, b) => b.q - a.q).slice(0, 30) : [];
  const p = alvo.te ? comTeto : parecidasDe(alvo, base);
  if (!p) return null;
  const f = !alvo.te ? faixaDe(p.map(x => x.m)) : comTeto.length >= 8 ? faixaDe(p.map(x => x.m / x.te * alvo.te)) : { de: BASE.TETO[0] * alvo.te, meio: alvo.te, ate: BASE.TETO[1] * alvo.te, n: p.length };
  // cauda: as do mesmo porte também contam (o que passou do normal é raro).
  const cauda = (base || []).filter(x => x && x.id !== alvo.id && classe(x.tr) === classe(alvo.tr)).map(x => x.m).sort((a, b) => a - b);
  return { de: Math.max(1, Math.floor(f.de)), meio: Math.max(1, Math.round(f.meio)), ate: Math.max(1, Math.ceil(f.ate)), n: f.n, ...(alvo.te ? { te: alvo.te } : {}), cauda };
}
// Quanto falta para quem já tem "ha" minutos: das que passaram disso, em quanto acabou a metade. null = poucas.
export function caudaDe(cauda, ha) {
  const a = (cauda || []).filter(m => m > ha);
  return a.length >= BASE.CAUDA ? { n: a.length, metade: Math.ceil(a[Math.ceil(a.length / 2) - 1]), maior: Math.ceil(a[a.length - 1]) } : null;
}
// Enquanto trabalha sozinha: há quanto tempo e a conta que a IA deu para o comando (s = { desde, n, previsto }).
export function textoSolto(s, agora = Date.now()) {
  const ha = Math.max(0, Math.floor((agora - s.desde) / 60e3));
  return 'trabalhando sozinha no PC há ' + ha + ' min, sem IA e sem gastar: ' + (s.n > 1 ? s.n + ' comandos longos rodando' : 'um comando longo rodando') +
    (s.previsto ? (ha > s.previsto ? ' (a conta era de uns ' + s.previsto + ' min; passou)' : ' (a conta é de uns ' + s.previsto + ' min)') : '') + '. Volta sozinha à conversa quando acabar';
}
// A frase única da previsão (ver_tarefa_pc, estado_pc e painel).
export function textoPrevisao(p, ha = 0) {
  if (!p) return 'não sei prever: ainda há poucas tarefas parecidas medidas';
  const h = Math.floor(ha), faixa = p.de === p.ate ? 'uns ' + p.ate + ' min' : 'de ' + p.de + ' a ' + p.ate + ' min';
  if (ha <= p.ate) return 'costuma levar ' + faixa + (p.te ? ' (o pedido dá até ' + p.te + ')' : p.ate >= 3 * p.de && p.ate > 5 ? ', a metade em até ' + p.meio : '') + (h >= 1 ? '; já tem ' + h : '');
  const c = caudaDe(p.cauda, ha);
  return 'já tem ' + h + ' min, mais que o normal (' + faixa + '). ' + (c
    ? 'Das ' + c.n + ' parecidas que passaram disso, a metade acabou em até ' + c.metade + ' min' + (c.maior > c.metade ? ' e a mais longa em ' + c.maior : '')
    : 'Quase nenhuma parecida passou disso: não sei prever o fim');
}

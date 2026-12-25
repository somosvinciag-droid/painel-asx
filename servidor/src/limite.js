// Limite certo na primeira (24/12/2026). Sem IA, não gasta crédito.
// Medido: tarefa pesada batia no limite, caía, salvava o estado e recomeçava ("bateu 10/20/30 min e continuou até 45").
// O tipo.js já dá 25/30 min a mídia, nuvem e pasta grande; faltavam 4 casos, que este arquivo soma pelo texto do pedido:
//  1. muito item (16 cortes, "de cada vídeo") com mais de uma etapa: 30 não chega;
//  2. tarefa de NAVEGADOR que também converte ou transcreve vídeo: tinha só os 20 min do navegador;
//  3. montar versão ou rodar a bateria de testes esperando o fim: tinha 10 min;
//  4. o próprio pedido manda esperar N min e o limite acabava antes.
// Só SOBE, nunca encurta. Não muda: manutenção, editor, pedido com teto próprio ("até 8 min"), comando solto
// ("não espere", "escondido") e só leitura. O tipo, o peso, o modelo e o vigia da tarefa parada seguem os mesmos.
// Desligar sem publicar: ajustar_pc { interruptor: "LIMITE_CERTO.ligado", valor: false }.
import { servicoEm, tetoDoPedido, objetivoDe } from './tipo.js';

// Minutos de cada etapa, no PC ocupado (medidas de 24/12: 1 corte convertido ≈ 130 s; 25 vídeos em folha + envio ≈ 29 min).
export const LIMITE_CERTO = { ligado: true, COMECO: 5, NAVEGADOR: 20, CORTE: 2, VIDEO: 1.5, NUVEM: 5, ESCOLHA: 5, MONTAR: 25, FOLGA: 3, MUITOS: 15, TETO: 44 };
// TETO 44, e não 45: quem nasce com 45 perde a continuação automática de quem bate no limite (pc.js: só continua sozinha
// na 1ª vez se o limite for menor que o máximo) e viraria pergunta para o Leonardo.

const limpo = x => String(x || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();
const VIDEOS = '(?:videos?|gravac(?:ao|oes)|clipes?|takes?|reels?|trechos?|cortes|pedac(?:os?|inhos?))';
const CORTAR = new RegExp('\\b(?:cort(?:ar|e|es)|recort(?:ar|e)|convert(?:er|a)|comprim(?:ir|a)|reduz(?:ir|a)|renderiz(?:ar|e)|cortes)\\b[^\\n]{0,60}\\b(?:' + VIDEOS + '|mp4)\\b|\\bcopia de \\d{3,4} de largura');
const TRANSCREVER = /\b(?:transcrev(?:er|a|endo)|faca a transcricao|whisper)\b/;
const QUADROS = /\bfolhas? (?:de contato|pequenas)|\b(?:tir(?:e|ar)|extra(?:ia|ir)|ger(?:e|ar)|\d)\b[^\n]{0,60}\bquadros?\b/;
const FFMPEG = /\b(?:ffmpeg|whisper)\b/;
const NUVEM = /\b(?:sub(?:ir|a|a-[ao]s?)|envi(?:ar|e)|mand(?:ar|e))\b[^\n]{0,140}\b(?:drive|nuvem)\b/;
const ESCOLHER = /\b(?:escolha|escolher|olhe as folhas|selecione)\b/;
const CADA = new RegExp('\\b(?:de|para|por) cada (?:um dos )?' + VIDEOS + '\\b|\\btodos os ' + VIDEOS + '\\b|\\btodas as gravacoes\\b');
const QUANTOS = new RegExp('\\b(\\d{1,3}) (?:[a-z]+ ){0,2}?' + VIDEOS + '\\b(?! (?:por|de cada) (?:vez|linha|folha))', 'g');
const NOMES = /[\w.-]{1,60}\.(?:mp4|mov|mkv|avi)\b|\/(?:reel|shorts|watch)\/?[\w?=-]{5,40}/g;
// Montar versão ou rodar os testes: o verbo no objetivo ("que já está montado" não conta).
const MONTAR = /\b(?:montar|monte|compilar|compile|gerar o instalador|gere o instalador)\b.{0,60}\b(?:versao|programa|editor|instalador|sistema)\b|\b(?:rodar|rode|passar|passe)\b.{0,40}\b(?:testes|bateria)\b/;
const SOLTO_TXT = /\b(?:roda|rode|rodar) (?:\w+ ){0,3}solto\b|\bsolto\b|\bescondid[oa]\b|\bnao (?:espere|fique esperando)\b|\btestes seguem sozinhos\b|\btermine ai\b/;
const LE = /^\W*(?:objetivo\W*)?(?:so|somente) leitura\b/;
// "por até 12 minutos", "espere até 15 min": o maior tempo que o pedido manda esperar.
const ESPERE = /\b(?:por|espere|esperar|aguarde|aguardar) ate (\d{1,2}) ?min(?:utos?)?\b/g;

export function quantosVideos(texto, t = servicoEm(texto)) {
  let n = new Set(limpo(texto).match(NOMES) || []).size;
  for (const m of t.matchAll(QUANTOS)) n = Math.max(n, Math.min(60, +m[1]));
  return n || (CADA.test(t) ? LIMITE_CERTO.MUITOS : 0);
}
export function esperaDoPedido(texto) {
  let n = 0;
  for (const m of limpo(texto).matchAll(ESPERE)) n = Math.max(n, +m[1]);
  return n;
}
// Devolve { limite_min, motivo } ou null (fica o limite que já tinha).
export function limiteCerto({ texto, tipo, tela, pasta, limite }) {
  const C = LIMITE_CERTO;
  if (!C.ligado || !limite || limite >= C.TETO || !['arquivos', 'leitura', 'tela'].includes(tipo) || pasta === 'editor') return null;
  const s = String(texto || '').slice(0, 12000), t = servicoEm(s);
  const sobe = (min, motivo) => { const m = Math.min(C.TETO, Math.ceil(min / 5) * 5); return m > limite ? { limite_min: m, motivo } : null; };
  // 4. a espera escrita no pedido, mais o começo e a folga de salvar
  const esp = esperaDoPedido(s);
  const espera = esp && esp + C.FOLGA > limite ? sobe(esp + C.COMECO + C.FOLGA, 'o pedido manda esperar até ' + esp + ' min') : null;
  if (tetoDoPedido(s) || LE.test(limpo(s))) return espera;
  // 3. montar versão ou rodar os testes, com a conversa esperando
  if (!tela && MONTAR.test(objetivoDe(s)) && !SOLTO_TXT.test(limpo(s))) { const m = sobe(C.MONTAR, 'monta versão ou roda testes'); if (m) return m; }
  // 1 e 2. etapas de vídeo x quantidade
  const corta = CORTAR.test(t), le = TRANSCREVER.test(t), quadros = QUADROS.test(t);
  if (!(corta || le || quadros) || (tela && !((corta || le) && FFMPEG.test(t)))) return espera;
  const n = quantosVideos(s, t) || 3, etapas = [];
  let min = (tela ? C.NAVEGADOR : C.COMECO) + C.FOLGA;
  if (corta || le) { min += n * C.CORTE; etapas.push(n + (corta ? ' vídeos ou cortes para converter' : ' para transcrever')); }
  if (quadros) { min += Math.min(n, 30) * C.VIDEO; etapas.push('quadros de vídeo'); }
  if (NUVEM.test(t)) { min += C.NUVEM; etapas.push('envio ao Drive'); }
  if (quadros && ESCOLHER.test(t)) { min += C.ESCOLHA; etapas.push('escolher olhando'); }
  return (tela || etapas.length > 1 || n >= 10 ? sobe(min, (tela ? 'navegador mais ' : '') + etapas.join(' + ')) : null) || espera;
}

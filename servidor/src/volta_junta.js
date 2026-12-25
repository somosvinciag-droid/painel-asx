// 24/12: a volta "terminou?" não apaga a entrega. A tarefa entrega ("criei X, id Y, R$ Z... agora está em análise"), o
// servidor volta sozinho para conferir e a resposta da volta ("a análise terminou") tomava o lugar da entrega inteira.
// Agora a novidade fica em cima e a entrega de antes embaixo do TITULO_ANTES (um título só, mesmo na 2ª e 3ª voltas).
//  - A volta repetiu a entrega: não duplica (fica só a linha que sumiu, se sumiu alguma).
//  - "Ainda em análise" das voltas do meio, sem nada além da espera, não acumula.
//  - Nunca corta a novidade; o que não couber sai do meio primeiro e, por último, do fim da entrega de antes, avisando.
// Desligar: CONSERTOS.NAO_PERDE = false (o mesmo do semPerder).
import { CONSERTOS, TITULO_ANTES, semAntes, pareceEsperando } from './esteira.js';
export { semAntes };
export const JUNTA = { MAX: 19000, REPETIU: 0.6, PALAVRAS: 0.8 };   // 19000 = o que guardarAntes guarda
const NAO_COUBE = '\n(cortado aqui: o resto da entrega de antes não coube)';
const sa = x => String(x || '').normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase();
const VAZIAS = new Set('para como esta este isso essa esse pela pelo mais mas agora ainda pelos pelas ficou estao quando aguardando esperando analise processando enviando carregando subindo renderizando andamento'.split(' '));
const FEZ = /\b(mudei|alterei|configurei|criei|subi|publiquei|pausei|ativei|desativei|editei|salvei|troquei|cadastrei|agendei|preenchi|apaguei|exclui|instalei|atualizei|ajustei|renomeei|removi|adicionei|enviei|mandei|gerei|fiz|montei)\b/;
const pedacos = x => sa(x).match(/[a-z0-9_@#]+(?:[.,:/-]+[a-z0-9_]+)*/g) || [];
const dados = p => p.filter(x => /\d/.test(x));
const palavras = p => p.filter(x => !/\d/.test(x) && x.length > 3 && !VAZIAS.has(x));
const linhas = x => x.split('\n').filter(l => /[a-z0-9]/i.test(l));
const frases = l => l.split(/(?<=[.!?;])\s+/).filter(f => /[a-z0-9]/i.test(f));
// Só diz que está esperando: nada feito, nenhum dado além de porcentagem ou hora.
function soEspera(f) {
  if (!pareceEsperando(f) || FEZ.test(sa(f))) return false;
  const p = pedacos(sa(f).replace(/\b\d{1,3} ?%|\b\d{1,2}(h|:)\d{0,2}\b|\b\d{1,3} ?(min(utos)?|segundos?|s)\b/g, ' '));
  return !dados(p).length && palavras(p).length <= 3;
}
// Janelas de 3 linhas da nova: "Cliques: 14" só está lá se o 14 e os cliques estão no mesmo lugar, não um em cada ponta.
const janelas = x => { const l = linhas(x).map(pedacos); return l.map((_, i) => new Set(l.slice(i, i + 3).flat())); };
function contem(tem, f) {
  const p = pedacos(f), d = dados(p), w = palavras(p);
  return tem.some(j => d.every(x => j.has(x)) && w.filter(x => j.has(x)).length >= w.length * JUNTA.PALAVRAS);
}
// O que da entrega de antes ainda faz falta debaixo da nova ('' = nada).
function oQueFalta(antes, tem, temComoFiz) {
  const ls = linhas(antes).filter(l => !(temComoFiz && /^[\s>*_#-]*(COMO FIZ|TEMPOS)\s*:/i.test(l)));
  const falta = ls.filter(l => frases(l).some(f => !soEspera(f) && !contem(tem, f)));
  if (!falta.length) return '';
  // Repetiu quase tudo: só a linha que sumiu. Senão, a entrega de antes inteira, do jeito que estava.
  if (falta.length <= ls.length * (1 - JUNTA.REPETIU)) return falta.join('\n');
  return temComoFiz ? antes.split('\n').filter(l => !/^[\s>*_#-]*(COMO FIZ|TEMPOS)\s*:/i.test(l)).join('\n').trim() : antes;
}
export function juntarVolta(antes, nova) {
  const n = String(nova || '').trim(), tudo = String(antes || '').trim();
  if (!CONSERTOS.NAO_PERDE || !tudo || n.includes(TITULO_ANTES)) return nova;
  if (!n) return antes;
  const tem = janelas(n), fiz = /^[\s>*_#-]*COMO FIZ\s*:/im.test(n), fica = [];
  for (const b of tudo.split(TITULO_ANTES).map(x => x.trim()).filter(Boolean)) {   // do mais novo para o mais velho
    const f = oQueFalta(b, tem, fiz);
    if (!f) continue;
    fica.push(f);
    tem.push(...janelas(f));
  }
  if (!fica.length) return nova;
  const cabeca = n + '\n\n' + TITULO_ANTES + '\n', cabe = JUNTA.MAX - cabeca.length;
  while (fica.length > 1 && fica.join('\n\n').length > cabe) fica.splice(fica.length - 2, 1);   // a primeira entrega é a última a sair
  const velho = fica.join('\n\n');
  if (velho.length <= cabe) return cabeca + velho;
  return cabe > 200 ? cabeca + velho.slice(0, cabe - NAO_COUBE.length) + NAO_COUBE : nova;
}

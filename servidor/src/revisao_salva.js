// 24/12: a correção do revisor não apaga mais o relatório. Dois furos medidos em 24/12:
//  1) voltava só "Corrigi a soma do site" e isso TROCAVA o relatório inteiro, com a nota "conferi uma vez e corrigi";
//  2) a internet ou o PC caía no meio da revisão ou da correção e a resposta virava só "Timeout…".
// Agora a entrega guardada vai junto e a pendência vem na 1ª linha. Nunca sai como aprovada nem como corrigida, e o
// estado não muda: erro segue erro, cancelada segue cancelada.
// Encolheu porque o revisor mandou TIRAR algo: vale a corrigida (o que saiu não volta). Entrega com dado de outro
// cliente não é mostrada: só a pendência. Desligar: ajustar_pc { interruptor: "REVISOR.NAO_APAGA", valor: false }.
import { REVISOR } from './revisor.js';
import { TITULO_ANTES } from './esteira.js';
import { semOQueTirou } from './mandou_tirar.js';   // o que o revisor mandou tirar nunca volta

const sa = x => String(x || '').normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase();
const corpo = r => String(r || '').split(/\n\s*(?:COMO FIZ|TEMPOS|ARQUIVOS)\s*:/i)[0].trim();
const numeros = x => [...new Set(corpo(x).match(/\d[\d.,:/]*\d/g) || [])];
const palavras = x => [...new Set(sa(corpo(x)).match(/[a-z]{4,}|\d[\d.,:/]*\d/g) || [])];
const umaLinha = (x, n) => { const s = String(x || '').replace(/\s+/g, ' ').trim(); return s.length > n ? s.slice(0, n - 1) + '…' : s; };
const TIRAR = /\b(tir(e|ar|ou|em)|remov\w*|retir\w*|apag\w*|exclu\w*|cort(e|ar|ou)|encurt\w*|resum(a|ir)|hashtags?|invent\w*|repetid\w*|duplicad\w*|sobr(a|ando|ou)|longa|(so|somente) a versao|versao curta|nao (pode|deve|devia|era para) (ter|citar|aparecer|constar|estar))\b|outro cliente/;
const MISTURA = /outr[oa]s? (cliente|empresa|loja|marca)|client\w* (trocad|errad)|mistur/;

// A correção voltou sem a entrega inteira? Encolher porque o revisor mandou tirar algo, sobrando pedaço da própria entrega, não conta.
export function correcaoEncolheu(antes, nova, itens = '') {
  const a = corpo(antes), n = corpo(nova), na = numeros(a), nn = numeros(n);
  if (!a || n.includes(a) || (a.length < 120 && na.length < 4)) return false;                      // entrega curta: não dá para dizer
  if (na.length >= 3 && na.filter(x => nn.includes(x)).length >= na.length * 0.7) return false;    // os números estão lá: só ficou enxuta
  if (n.length >= a.length * 0.5 && !(na.length >= 6 && nn.length < na.length * 0.5)) return false;
  if (!TIRAR.test(sa(itens))) return true;
  const da = new Set(palavras(a)), pn = palavras(n);
  return !pn.length || pn.filter(x => da.has(x)).length < pn.length * 0.6;                         // "Tirei a hashtag." não é a entrega
}

function montar(t, r, diz, motivo) {
  if (r.fase === 'corrigir') {   // revisaoItens = a lista sem o corte de 400 letras
    const itens = t.revisaoItens || r.itens, entrega = semOQueTirou(r.entrega, itens, diz);
    r = { ...r, entrega };
    if (entrega === null && !t.conferente && !MISTURA.test(sa(r.itens))) {
      t.revisao = 'Revisão: NÃO aprovada; falta corrigir: ' + umaLinha(r.itens, 300);
      return ('FALTA CORRIGIR ANTES DE USAR: ' + umaLinha(r.itens, 400) + '\n' + motivo + (diz ? ' O que veio: "' + umaLinha(diz, 1500) + '"' : '') +
        '\n\nNão mostro a entrega de antes porque o revisor pode ter mandado tirar algo dela. Para receber a certa, peça nesta mesma tarefa: "corrija e entregue inteira".\n\n(' + t.revisao + ')').slice(0, 20000);
    }
  }
  const mistura = !!t.conferente || MISTURA.test(sa(r.itens)), corrigir = r.fase === 'corrigir';
  t.revisao = corrigir ? 'Revisão: NÃO aprovada; falta corrigir: ' + umaLinha(r.itens, 300) : 'Revisão: não terminou; a entrega não foi conferida';
  return ((corrigir ? 'FALTA CORRIGIR ANTES DE USAR: ' + umaLinha(r.itens, 400) : 'AINDA NÃO FOI CONFERIDA: a revisão não terminou.') + '\n' +
    motivo + (diz ? ' O que veio: "' + umaLinha(diz, 1500) + '"' : '') + '\n\n' +
    (mistura ? 'Não mostro a entrega porque ela pode ter dado de outro cliente. Para receber a certa, peça nesta mesma tarefa: "corrija e entregue inteira".'
      : TITULO_ANTES + '\n' + r.entrega + (r.hora ? '\n' + r.hora : '')) + '\n\n(' + t.revisao + ')').slice(0, 20000);
}

// Parou no meio (erro, PC caiu, venceu, cancelada, pergunta encerrada): a entrega guardada vai junto. t.rev fica: se o PC
// voltar com o fim atrasado, a revisão termina como sempre.
export function salvarNaQueda(t) {
  const r = t && t.rev;
  if (REVISOR.NAO_APAGA === false || !r || !r.entrega || String(t.resposta || '').includes(r.entrega)) return false;
  t.resposta = montar(t, r, String(t.resposta || '').replace(/ Mande de novo\.$/, ''), (r.fase === 'corrigir' ? 'A correção' : 'A revisão') + ' parou no meio. Não precisa refazer: nesta mesma tarefa, peça só ' + (r.fase === 'corrigir' ? 'a correção.' : 'a revisão.'));
  return true;
}

// Depois do revisar(). r = a revisão como estava antes dele, com o que o PC mandou agora (veio). true = fechou aqui (não manda mais nada ao PC).
export function salvarCorrecao(t, r) {
  if (REVISOR.NAO_APAGA === false || !r) return false;
  if (['erro', 'cancelada'].includes(t.estado)) { t.resposta = r.veio; salvarNaQueda(t); return false; }
  if (r.fase !== 'corrigir' || !['feita', 'rodando'].includes(t.estado) || !correcaoEncolheu(r.entrega, r.veio, r.itens)) return false;   // rodando: ia para a 2ª conferida
  t.estado = 'feita';
  t.resposta = montar(t, r, r.veio, 'A correção não voltou com a entrega inteira.');
  delete t.rev;
  return true;
}

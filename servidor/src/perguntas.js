// 24/12 (perguntas que perderam o motivo e perguntas que se repetem). Tudo no servidor.
// 1) VELHA: pergunta de leitura cuja causa acabou vira "não precisa mais", com a prova escrita, e sai da lista (a tarefa
//    fica guardada como sempre). Só fecha quando TUDO vale: pedido "só leitura"; a pergunta é só "não consegui ler/abrir"
//    (naoEncerra() continua mandando: dinheiro, campanha, publicação nunca fecham); não fala de código, senha nem licença
//    para mexer; e há uma destas provas:
//      a) outra tarefa que começou depois leu a mesma coisa (mesmo cliente e lugar, mesmo assunto) e trouxe os números;
//      b) o site que estava deslogado voltou a "ok" depois da pergunta, naquele PC, e a leitura era de um dia que já passou.
//    O dia passar, sozinho, não fecha nada. As outras só ganham a linha "parece resolvida por X", e só com a prova (a).
// 2) JÁ RESPONDIDA: o que foi respondido numa pergunta de fato (qual conta, qual Chrome, qual pasta, onde está) fica
//    guardado por cliente + lugar e vai junto do próximo pedido igual, no começo. Nunca guarda autorização ("pode",
//    "sim", "publica"), valor, código, senha, nem resposta que cite outro cliente. É informação, não sim.
// Desligar: ajustar_pc { interruptor: "PERG_VELHA.ligado" ou "JA_DISSE.ligado", valor: false }.
import { naoEncerra, soNaoLeu, chaveReceita, pareceDeslogado, curto, dataHora, diaBR, lerPergunta, temDinheiro } from './esteira.js';
import { dizSoLe, parteQueFalta, linhasDe } from './voltas.js';
import { salvarNaQueda } from './revisao_salva.js';
export const PERG_VELHA = { ligado: true, PARECIDA: 0.25, IGUAIS: 5, FALTA_MAX: 0.34 };
export const JA_DISSE = { ligado: true, CHAVE: 'pcJaDisse', DIAS: 45, MAX: 120, USAR: 3 };
const sa = x => String(x || '').normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase();
const VAZIAS = new Set('que para por com sem uma uns dos das nos nas isto esta este esse essa voce leonardo quer qual quais como mais ainda aqui agora depois antes sim nao ser foi tem use nunca nada mude mudar ligue ligar pause pausar crie criar pague leitura olhar ler hora diga escreva chrome aba nova aberto logado conector tela mouse navegador rapido minutos min'.split(' '));
const palavras = x => [...new Set(sa(x).replace(/\d+/g, ' ').split(/[^a-z]+/).filter(w => w.length > 2 && !VAZIAS.has(w)))].slice(0, 120);
const iguais = (a, b) => { const s = new Set(b); return a.filter(w => s.has(w)).length; };
const cobre = (a, b) => { const s = new Set(b), n = a.filter(w => s.has(w)).length; return a.length && b.length ? n / Math.min(a.length, b.length) : 0; };
const SENSIVEL = /\bsenha|\bcodigo|2 ?fatores|dois fatores|duas etapas|\bsms\b|captcha|\btoken\b|\bpublic|\bpost(ar|o|e)\b|\bposso (?!ler|abrir|olhar)|\bpag(ar|o|ue)\b/;
const lugar = t => t.chaveReceita || chaveReceita(t.texto || '', t.cliente) || null;
const dias = x => [...sa(x).matchAll(/\b(\d{1,2})\/(\d{1,2})\b/g)].map(m => m[1].padStart(2, '0') + '/' + m[2].padStart(2, '0'));

// Outra tarefa, criada depois da pergunta, que leu a mesma coisa e trouxe a resposta?
export function quemResolveu(t, lista) {
  const l = lugar(t), desde = t.pergDesde || t.atualizado || t.criado || 0;
  if (!l || !t.cliente) return null;
  const p = palavras(t.texto);
  return (lista || []).filter(x => x.id !== t.id && x.estado === 'feita' && !x.interna && x.cliente === t.cliente && (x.criado || 0) > desde && lugar(x) === l)
    .filter(x => !naLer(x) && numeros(x.resposta) >= 5 && parteQueFalta(x.resposta) <= PERG_VELHA.FALTA_MAX && contasBatem(t, x) && dizSoLe(x.texto) && iguais(p, palavras(x.texto)) >= PERG_VELHA.IGUAIS && cobre(p, palavras(x.texto)) >= PERG_VELHA.PARECIDA)
    .sort((a, b) => cobre(p, palavras(b.texto)) - cobre(p, palavras(a.texto)))[0] || null;
}
const numeros = r => new Set(String(r || '').match(/\d[\d.,:/]*\d/g) || []).size;
const naLer = x => /^\W*(eu )?nao (consegui|li|deu|foi possivel)\b/.test(sa(linhasDe(x.resposta)[0]));
// "001 varejo" e "002 atacado" são contas diferentes do mesmo cliente: as marcas da pergunta têm de estar na outra.
function contasBatem(t, x) {
  const m = r => new Set(sa(r).match(/\b00\d\b|\b\d{3}-\d{3}-\d{4}\b|\b\d{9,18}\b/g) || []);
  const semNao = sa(t.texto).replace(/\bnao e a?\b[^.\n]*/g, ' ');
  const a = m(semNao), b = m(x.texto + '\n' + x.resposta);
  return [...a].every(c => b.has(c));
}
export function podeFecharSozinha(t) {
  if (!t || t.estado !== 'pergunta' || t.urgente || t.pasta === 'editor' || t.interna) return false;
  const q = sa(t.resposta), p = sa(t.texto);
  const pedeMudar = /\bas unicas mudancas\b|\bmudancas? \(so estas/.test(p);
  return dizSoLe(t.texto) && !pedeMudar && soNaoLeu(q) && !naoEncerra(t) && !SENSIVEL.test(q) && soPedeReler(q);
}
// Só fecha se TODA frase com "?" é "tento/leio de novo?" (ou "qual prefere?") e nada no texto é decisão ou notícia de dinheiro, publicação, conta ou acesso.
const RELER = /\b(tent\w+|le(io|r|ia)|abr(o|ir)|olh(o|ar)) (\w+ ){0,3}(de novo|outra vez|novamente|depois|mais tarde)\b|\bo que (eu )?faco\b|\bqual (voce |delas |deles )?prefere\b/;
const DECIDE = /\b(paus|desativ|ativ(o|a|ar|e)\b|deslig|lig(o|a|ar|ue)\b|deix(o|a|ar)\b|aument|baix(o|a|ar)\b|coloc|recarreg|recarga\b.*\?|assin|compr|reenvi|solt(o|a|ar)\b|no ar\b|aceit|negativ|permito|vincul|avis(o|a|ar)\b|mand(o|a|ar)\b|envi(o|a|ar)\b|entro\b|administrador|continuo\b|sigo\b)/;
const NOTICIA = /\b(sem saldo|recusad|reprovad|suspens|bloquead|dobrou|disparou|cartao|cobranca)\b/;
// Lista do que PODE (24/12, 2a conferencia): qualquer palavra fora daqui = pode ser decisao, espera por ele.
const NEUTRAS = new Set(('nao eu ainda consegui deu pude achei ler abrir ver olhar encontrar carregar o a os as um uma de do da dos das no na nos nas em e que se por porque pois para mais so ja tudo nada ' +
  'pagina site tela painel relatorio relatorios lista tabela numero numeros gasto gastos clique cliques impressoes cidade cidades dado dados resultado resultados google ads meta internet rede navegador chrome aba ' +
  'carregou carregava carregando abriu respondeu respondia caiu travou ficou fica estava esta demorou demorando lenta lento branco fora ar erro tempo limite passou vezes duas tres depois ' +
  'pediu pede login logado deslogado deslogada tento tente tentar leio leia olho abro quer posso novo outra vez novamente tarde agora hoje ontem amanha').split(' '));
function soPedeReler(q) {
  const f = q.match(/[^.?!\n]*\?/g) || [];
  return q.length <= 400 && (q.replace(/\bo que (eu )?faco\b/g, ' ').match(/[a-z]+/g) || []).every(w => NEUTRAS.has(w)) && !NOTICIA.test(q) && f.every(x => RELER.test(x) && !DECIDE.test(x)) && (f.length > 0 || !/\b(libera|autoriza|aprova|decid|escolh)\w*/.test(q));
}
// { fecha, prova } ou null. logins = pcLogins do servidor.
export function motivoAcabou(t, lista, logins = {}, agora = Date.now()) {
  if (PERG_VELHA.ligado === false || !t || t.estado !== 'pergunta') return null;
  const fecha = podeFecharSozinha(t);
  const x = quemResolveu(t, lista);
  if (x) return { fecha, por: x.id, prova: 'a tarefa ' + x.id + ' leu isso em ' + dataHora(x.atualizado || x.criado) + ': "' + curto(linhasDe(x.resposta)[0], 140) + '"' };
  if (!fecha) return null;
  const l = lugar(t), g = l && logins[(t.pc || 'pc1') + '|' + l], desde = t.pergDesde || t.atualizado || 0;
  const hoje = diaBR(agora), feito = diaBR(t.criado || desde), dd = dias(t.texto), hj = hoje.slice(8) + '/' + hoje.slice(5, 7);
  const passou = feito < hoje && !dd.includes(hj) && (dd.length > 0 || /\bhoje\b/.test(sa(t.texto)));
  if (passou && g && g.estado === 'ok' && g.quando > desde && pareceDeslogado(t.resposta, 'pergunta'))
    return { fecha, prova: 'o site voltou a abrir logado neste PC em ' + dataHora(g.quando) + ' e a leitura era de ' + feito.slice(8) + '/' + feito.slice(5, 7) + ', que já passou' };
  return null;
}
export const NAO_PRECISA = 'Não precisa mais: ';
export function fecharSemMotivo(t, m, agora = Date.now()) {
  t.estado = 'cancelada';
  t.semMotivo = { em: agora, prova: m.prova, ...(m.por ? { por: m.por } : {}) };
  t.resposta = (NAO_PRECISA + m.prova + '.\nFechei sozinho; nada foi mudado e nada foi para o PC. Se ainda quiser, mande uma tarefa nova. A pergunta era: ' + String(t.resposta || '')).slice(0, 20000);
  salvarNaQueda(t);   // 24/12: a pergunta era da correção: o relatório pronto vai junto
  t.progresso = (t.progresso || []).concat(NAO_PRECISA + curto(m.prova, 200)).slice(-40);
  t.atualizado = agora;
  delete t.aguardando; delete t.continuar; delete t.item; delete t.palpite; delete t.aposta;
}

// ---------------------------------------------------------------- já respondida
const DE_FATO = /\b(qual|quais|em qual|em que|que)\b[^?\n]{0,40}\b(conta|contas|chrome|navegador|perfil|pasta|arquivo|planilha|portfolio|pc|computador|loja|pagina)\b|\bonde (esta|estao|fica|ficam|acho|encontro|e que)\b/;
const LICENCA = /\bposso\b|\bquer que eu\b|\bdevo\b|\bautoriza|\bconfirma\b|\baprova|\bcontinuo\b|\bsigo\b/;
const SIM = /^\W*(sim|nao|pode|podem|ok|beleza|manda|vai|isso|claro|autoriz\w*|aprov\w*|faz|faca|segue|siga|continue|continua|esquece|deixa|cancela)\b/;
const ORDEM = /\b(public|post(a|e|ar)\b|pag(a|ue|ar)\b|compr|apag|exclu|delet|remov|envi|mand(a|e|ar)\b|paus|ativ(a|e|ar)\b|lig(a|ue|ar)\b|desliga|troc|mud(a|e|ar)\b|aument|baix(a|e|ar) (o|a|para)|autoriz|aprov|libera|pode\b)/;
const SEGREDO = /senha|codigo|token|\bpix\b|\bcpf\b|\bcartao|\bpin\b|r\$|\b\d{6}\b|@/;
// Monta o que vale guardar (sem gravar), ou null.
export function fatoRespondido(t, texto) {
  if (JA_DISSE.ligado === false || !t || t.estado !== 'pergunta' || !t.cliente || t.urgente) return null;
  const l = lugar(t), p = lerPergunta(t.resposta, 4000);
  const frase = (String(p.pergunta).match(/[^.?!\n]*\?/g) || []).map(x => x.trim()).filter(x => DE_FATO.test(sa(x)) && !LICENCA.test(sa(x)))[0];
  let r = String(texto || '').replace(/\s+/g, ' ').trim();
  const n = r.match(/^\s*(?:op[cç][aã]o\s*)?(\d{1,2})\s*$/i);
  if (n && p.opcoes[+n[1] - 1]) r = p.opcoes[+n[1] - 1].replace(/^\d+\)\s*/, '');
  const s = sa(r);
  if (!l || !frase || r.length < 3 || r.length > 200 || r.includes('?') || SIM.test(s) || ORDEM.test(s) || SEGREDO.test(s) || SEGREDO.test(sa(frase)) || temDinheiro(s)) return null;
  return { cliente: t.cliente, lugar: l, v: palavras(frase), pergunta: curto(frase, 140), resposta: r };
}
export async function guardarFato(s, f, agora = Date.now()) {
  const l = ((await s.get(JA_DISSE.CHAVE)) || []).filter(x => agora - x.em < JA_DISSE.DIAS * 864e5 && !(x.cliente === f.cliente && x.lugar === f.lugar && cobre(x.v, f.v) >= 0.6));
  l.push({ ...f, em: agora });
  await s.put(JA_DISSE.CHAVE, l.slice(-JA_DISSE.MAX));
}
// A linha que vai no começo do pedido novo, ou ''.
export async function linhaJaDisse(s, t, agora = Date.now()) {
  if (JA_DISSE.ligado === false || !t.cliente) return '';
  const l = lugar(t);
  if (!l) return '';
  const u = ((await s.get(JA_DISSE.CHAVE)) || []).filter(x => x.cliente === t.cliente && x.lugar === l && agora - x.em < JA_DISSE.DIAS * 864e5).slice(-JA_DISSE.USAR).reverse();
  return u.length ? '\n\nJÁ FOI RESPONDIDO ANTES para este cliente e lugar (não pergunte de novo; é só informação, não autoriza mudar, publicar, pagar nem enviar nada; se a tela mostrar outra coisa, vale a tela): ' +
    u.map(x => '"' + x.pergunta + '" → ' + x.resposta + ' (' + dataHora(x.em).slice(0, 5) + ')').join(' | ') : '';
}

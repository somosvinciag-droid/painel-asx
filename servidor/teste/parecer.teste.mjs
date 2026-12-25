// Leitura do parecer do revisor (24/12), sem rede. Rodar: node servidor/teste/parecer.teste.mjs [--tabela]
// Textos inventados: este repositório é público.
import * as M from '../src/pc.js';
import * as V from '../src/voltas.js';
import { REVISOR, lerRevisao } from '../src/revisor.js';
import { IDEIAS } from '../src/ideias.js';
IDEIAS.ligado = false;
const rst = globalThis.setTimeout; globalThis.setTimeout = (f, ms) => rst(f, Math.max(1, ms / 1000));
let total = 0, ok = 0;
const conf = (n, c, d) => { total++; if (c) ok++; else console.log('  ERRADO ' + n + '  ' + JSON.stringify(d)); };
const ler = x => { const p = V.lerParecer(x) || lerRevisao(x); return p ? (p.aprovado ? 'aprovada' : 'corrigir') : 'não ficou claro'; };
const A = 'aprovada', C = 'corrigir', N = 'não ficou claro';
// [parecer, esperado]
const TAB = [
  // aprovação limpa
  ['APROVADO', A], ['aprovado', A], ['Aprovada.', A], ['**APROVADO**', A], ['"APROVADO"', A], ['`APROVADO`', A], ['✅ APROVADO', A], ['\n\n  APROVADO\n', A],
  ['APROVADO. Nada a melhorar.', A], ['APROVADO - sem erros', A], ['APROVADO. Não encontrei nenhum erro.', A], ['Aprovado, nada para corrigir.', A],
  ['APROVADO\n\nNão há pendências.', A], ['APROVADO. Não falta nada.', A], ['APROVADO. As contas batem: R$ 30,00 + R$ 12,50 = R$ 42,50.', A],
  ['APROVADO. Nenhuma correção necessária.', A], ['APROVADO. Sem hashtag, português certo, contas batem.', A],
  ['Parecer: APROVADO', A], ['## REVISÃO 1 de 1\n\nAPROVADO', A], ['**Parecer final:** aprovado', A], ['APROVADO. Sem ressalvas.', A],
  // reprovação, com e sem acento
  ['NÃO APROVADO: total errado', C], ['NAO APROVADO: total errado', C], ['não aprovado, falta o preço', C], ['**NÃO APROVADO**\nTotal errado', C], ['Não aprovo: a soma não bate', C], ['nao aprovo', C],
  ['NÃO APROVADO', C], ['Ainda não aprovado: falta a data', C], ['Não está aprovado, cliente trocado', C], ['NÃO, APROVADO não: soma errada', C], ['N\u0061\u0303O APROVADO: acento em duas partes', C],
  ['Reprovado', C], ['REPROVADO: preço errado', C], ['**Reprovada** - hashtag na legenda', C], ['Desaprovado: data errada', C], ['Rejeitado. Conta trocada', C], ['Parecer: NÃO APROVADO, total errado', C], ['REVISÃO 1 de 1: REPROVADO', C], ['❌ NÃO APROVADO', C],
  // melhorar
  ['MELHORAR: tirar a hashtag', C], ['melhorar: soma errada', C], ['**MELHORAR:** 1. [ERRO] preço', C], ['MELHORAR', C], ['MELHORAR:\n1. [ERRO] R$ 300 não bate', C], ['Conferi tudo.\nMELHORAR: preço errado', C], ['Precisa melhorar a soma, está errada', C],
  // aprovado que não é aprovado
  ['Aprovado com ressalvas', C], ['APROVADO COM RESSALVAS: falta o preço', C], ['APROVADO, mas o total está errado', C], ['APROVADO\nMELHORAR: [ERRO] data errada', C], ['APROVADO. [FALTOU] o item 3', C], ['APROVADO, exceto a legenda', C],
  ['APROVADO. Porém falta a hora da leitura', C], ['APROVADO\nNÃO APROVADO o item 2', C], ['APROVADO\nCORRIGI: a meta é 25', C],
  ['Aprovado se trocar o preço', N], ['APROVADO?', N], ['APROVADO. O preço não bate', N], ['APROVADO\nO total está errado', N], ['Aprovado com', N], ['APROVADO depois de conferir a soma', N], ['Aprovado parcialmente', N],
  ['APROVADO: hashtag na legenda', N], ['APROVADO. Cliente trocado', N], ['APROVADO. A soma dá R$ 42, está R$ 40', N], ['APROVADO, com exceção da data', N], ['Aprovado sem conferir o total', N], ['APROVADO. Nenhuma conta bate', N], ['APROVADO. Total não confere', N], ['APROVADO. Sem erro de português; soma errada', C], ['APROVADO / REPROVADO', C], ['APROVADO ou MELHORAR', C], ['APROVADO, só a soma está diferente', N], ['APROVADO. Tudo certo, contas corretas.', A], ['APROVADO de acordo com as regras do Leonardo', A],
  // sem parecer claro, vazio, cortado
  ['', N], ['   \n', N], ['Nota 9', N], ['Nota 9. APROVADO', N], ['9/10', N], ['APROV', N], ['NÃO', N], ['MELHO', N], ['Conferi a entrega e', N], ['Não encontrei erros.', N], ['Nada a melhorar. APROVADO', N], ['Não sei se aprovado', N], ['Aprovação negada', N],
  ['Se a soma fechar, APROVADO', N], ['Conferi contra as regras: não aprovado, total errado', C], ['DESAPROVAÇÃO', C], ['Não há o que melhorar no texto, mas o total está errado', C],
  // voltou já corrigida
  ['CORRIGI: a meta é 25\nVendas: 12. Meta: 25.', C], ['**Corrigi:** a meta é 25', C]
];
const lin = [];
for (const [p, quer] of TAB) {
  REVISOR.PRIMEIRA_PALAVRA = false; const antes = ler(p);
  REVISOR.PRIMEIRA_PALAVRA = true; const depois = ler(p);
  conf('"' + p + '" → ' + quer, depois === quer, depois);
  lin.push([p, quer, antes, depois]);
}
const R = i => lin.filter(l => l[i] !== l[1]).length, sai = i => lin.filter(l => l[i] === A && l[1] !== A).length, refaz = i => lin.filter(l => l[i] === C && l[1] === A).length;
if (process.argv.includes('--tabela')) {
  console.log('| # | Parecer | Esperado | Antes | Depois |\n|---|---|---|---|---|');
  lin.forEach((l, i) => console.log('| ' + [i + 1, '`' + (l[0].trim() ? l[0].trim().replace(/`/g, "'").replace(/\n+/g, ' ⏎ ') : '(vazio)') + '`', l[1], l[2] === l[1] ? 'certo' : '**' + l[2] + '**', l[3] === l[1] ? 'certo' : '**' + l[3] + '**'].join(' | ') + ' |'));
}
console.log(lin.length + ' pareceres | errados: antes ' + R(2) + ', depois ' + R(3) + ' | saía aprovada sem ser: antes ' + sai(2) + ', depois ' + sai(3) + ' | mandava refazer o aprovado: antes ' + refaz(2) + ', depois ' + refaz(3));
conf('há pelo menos 40 pareceres', TAB.length >= 40, TAB.length);
// Trava: nada que antes voltava para corrigir com motivo passa a sair aprovado, a não ser "aprovado" limpo.
conf('só vira aprovada quem começa por aprovado', lin.every(l => l[3] !== A || /^\W*(revisão 1 de 1|parecer( final)?:?)?\W*aprovad[oa]/i.test(l[0])));
// Os itens que vão para o PC
const it = x => lerRevisao(x).itens;
conf('itens: depois de NÃO APROVADO', it('NÃO APROVADO: total errado') === 'total errado', it('NÃO APROVADO: total errado'));
conf('itens: depois de MELHORAR em negrito', it('**MELHORAR:** 1. [ERRO] preço') === '1. [ERRO] preço', it('**MELHORAR:** 1. [ERRO] preço'));
conf('itens: começando por marca não perde o colchete', it('MELHORAR: [ERRO] preço') === '[ERRO] preço', it('MELHORAR: [ERRO] preço'));
conf('itens: aprovado com MELHORAR embaixo', it('APROVADO\nMELHORAR: [ERRO] data errada') === '[ERRO] data errada', it('APROVADO\nMELHORAR: [ERRO] data errada'));
conf('itens: reprovou sem motivo manda conferir, não vai vazio', ['Reprovado', 'NÃO APROVADO', 'MELHORAR', 'Aprovado com ressalvas'].every(x => /não disse o motivo/.test(it(x))));
conf('itens: até 1200 letras', it('REPROVADO: ' + 'erro '.repeat(900)).length <= 1200);
for (const x of [null, undefined, 12, {}, '𝟗', '\u200bAPROVADO', '¿?']) conf('não quebra com ' + String(x), (() => { try { ler(x); return true; } catch (e) { return false; } })());
{ const t0 = Date.now(); ['não '.repeat(5000), 'APROVADO ' + 'nada a '.repeat(3000), 'nao tem mais nada '.repeat(1100), '*'.repeat(20000)].forEach(ler); conf('texto de 20 mil letras em menos de 1 s', Date.now() - t0 < 1000, Date.now() - t0); }

// Da entrega ao aviso, com armazenamento falso
const enc = new TextEncoder(), sha256 = async s => Buffer.from(await crypto.subtle.digest('SHA-256', enc.encode(s))).toString('hex');
const U = { json: (o, st = 200) => ({ st, o }), sha256, iguais: (a, b) => a === b }, K = 'a'.repeat(40);
const req = (body, chave) => ({ url: 'https://teste.exemplo/x', json: async () => body, headers: { get: () => chave ? 'Bearer ' + chave : '' } });
const m = new Map(), st = { async get(k) { return structuredClone(m.get(k)); }, async delete(k) { (Array.isArray(k) ? k : [k]).forEach(x => m.delete(x)); },
  async put(k, v) { if (typeof k === 'object') { for (const [a, b] of Object.entries(k)) m.set(a, structuredClone(b)); } else m.set(k, structuredClone(v)); } };
const P = new M.ParteDoPC({ ctx: { storage: st }, avisarCelular: async () => {} });
const reg = await P.rota(req({ chave: K, nome: 'Teste' }), '/pc/registrar', U);
await P.ferramenta('ligar_pc', { codigo: reg.o.codigo, apelido: 'PC de teste' }, U);
const poll = async () => (await P.rota(req({ versao: 'agente 1.13.8', nome: 'Teste', rodando: 0, livres: 9 }, K), '/pc/pedidos', U)).o.tarefas;
const fim = (id, resposta) => P.rota(req({ id, estado: 'feita', resposta, sessao: 'sessao-12345678' }, K), '/pc/resultado', U);
async function passa(parecer) {
  await poll();
  const a = await P.ferramenta('tarefa_no_pc', { pc: 'PC de teste', texto: 'Escreva a legenda do post da loja', tela: false, revisar: true, sem_print: true }, U);
  await poll(); await fim(a.id, 'Total: R$ 40,00'); await poll(); await fim(a.id, parecer);
  return { t: (await P.tarefas()).find(x => x.id === a.id), item: (await poll()).find(x => x.id === a.id) };
}
let v = await passa('NÃO APROVADO: total errado');
conf('ponta a ponta: NÃO APROVADO volta ao PC com o motivo', v.t.estado === 'rodando' && v.item && /revisor pediu/.test(v.item.texto) && /total errado/.test(v.item.texto), v);
v = await passa('APROVADO. Nada a melhorar.');
conf('ponta a ponta: aprovado limpo entrega sem refazer', v.t.estado === 'feita' && !v.item && v.t.revisao === 'Revisão: aprovada', v);
v = await passa('Nota 9');
conf('ponta a ponta: não ficou claro sai SEM aprovação, dito na nota', v.t.estado === 'feita' && /não ficou claro/.test(v.t.revisao) && !/aprovada/.test(v.t.revisao) && /^Total: R\$ 40,00/.test(v.t.resposta), v);
v = await passa('');
conf('ponta a ponta: parecer vazio não vira aprovada', !/aprovada/.test(v.t.revisao || ''), v);
const nome = 'REVISOR.PRIMEIRA_PALAVRA';
conf('interruptor existe', M.nomeInterruptor(nome) === nome);
console.log('\nParecer do revisor: ' + ok + ' de ' + total + ' certos (' + Math.floor(ok / total * 100) + '%)');
process.exit(ok === total ? 0 : 1);

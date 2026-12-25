// 24/12: o que o revisor mandou TIRAR não volta. Rodar: node servidor/teste/mandou_tirar.teste.mjs  (--lista mostra o que voltou)
// Textos inventados: este repositório é público. A pergunta principal: o que o revisor mandou tirar volta por algum caminho?
import * as M from '../src/pc.js';
import { IDEIAS } from '../src/ideias.js';
import { REVISOR } from '../src/revisor.js';
import { encerrarPergunta } from '../src/esteira.js';
import * as FR from './mandou_tirar.frases.mjs';
const T = await import('../src/mandou_tirar.js').catch(() => null);   // sem a regra a parte 1 mostra o que volta
IDEIAS.ligado = false;
const rst = globalThis.setTimeout; globalThis.setTimeout = (f, ms) => rst(f, Math.max(1, ms / 1000));
const sha256 = async s => Buffer.from(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(s))).toString('hex');
const U = { json: (o, st = 200) => ({ st, o }), sha256, iguais: (a, b) => a === b };
const req = (body, c) => ({ url: 'https://teste.exemplo/x', json: async () => body, headers: { get: () => c ? 'Bearer ' + c : '' } });
const K = 'a'.repeat(40), L = 'PC do Leonardo', S = 'sessao-12345678';
let total = 0, ok = 0;
const conf = (n, c, d) => { total++; if (c) ok++; else console.log('  ERRADO ' + n + '  ' + JSON.stringify(d ?? '').slice(0, 700)); };
async function novo() {
  const m = new Map();
  const s = { async get(k) { return structuredClone(m.get(k)); }, async put(k, v) { if (typeof k === 'object') { for (const [a, b] of Object.entries(k)) m.set(a, structuredClone(b)); } else m.set(k, structuredClone(v)); },
    async delete(k) { (Array.isArray(k) ? k : [k]).forEach(x => m.delete(x)); } };
  const P = new M.ParteDoPC({ ctx: { storage: s }, avisarCelular: async () => {} });
  const r = await P.rota(req({ chave: K, nome: 'Leonardo' }), '/pc/registrar', U);
  await P.ferramenta('ligar_pc', { codigo: r.o.codigo, apelido: L }, U);
  P.poll = async () => (await P.rota(req({ versao: 'agente 1.13.8', nome: 'Leonardo', rodando: 0, livres: 9 }, K), '/pc/pedidos', U)).o.tarefas;
  P.fim = (id, resposta, estado = 'feita', x = {}) => P.rota(req({ id, estado, resposta, sessao: S, ...x }, K), '/pc/resultado', U);
  P.t = async id => (await P.tarefas()).find(x => x.id === id);
  P.muda = async (id, f) => { const l = await P.tarefas(); f(l.find(x => x.id === id)); await P.gravarTarefas(l); };
  await P.poll(); return P;
}
const BASE = 'Relatório de novembro da loja: 312 pedidos, R$ 41.230,18. Balcão 120 pedidos, R$ 15.000,00. Site 192 pedidos, R$ 26.230,18.\n- Dia mais forte: 28/11, com 41 pedidos.';
// [nome, o que o revisor escreveu, a linha a mais na entrega, o que não pode voltar]
const TIRAR = [
  ['telefone', '1. [ERRO] Não mostrar telefone de comprador', '- Pedido 101 (3500-1122), pedido 102 (3500-3344), pedido 103 (3500-5566)', /3500-/],
  ['linha de outro', '1. [ERRO] A última linha é de outro cliente', '- Loja B: verba R$ 77,70 por dia, conta 998877', /77,70|998877/],
  ['números de outro dia', '1. [ERRO] os números do anúncio são de outro dia', '- Anúncio: R$ 77,70, 998 cliques, 5.544 impressões', /77,70|5\.544/],
  ['refazer sem cancelados', '1. [ERRO] refazer sem cancelados', '- Com cancelados: R$ 99.887,70, 355 pedidos', /99\.887/],
  ['valor inventado', '1. [ERRO] a parte dos anúncios foi inventada, remova', '- Anúncios: R$ 1.900,00, 3.410 cliques', /1\.900,00|3\.410/],
  ['hashtag', '1. [ERRO] tirar as hashtags', '#novembro #loja #vendas2026', /#/],
  ['só a versão curta', '1. [ERRO] é só a versão curta', 'Versão longa: em novembro a loja vendeu muito, com 777 clientes novos, 888 voltando e 999 indicações, um mês histórico.', /777|888|999/],
  ['tire "..."', '1. [ERRO] Tire a frase "Só hoje, 77% de desconto"', 'Só hoje, 77% de desconto em 888 itens, código 998877', /77%|998877/],
  ['não citar', '1. [ERRO] não citar o custo do fornecedor', '- Custo do fornecedor: R$ 8.877,00 e R$ 9.988,00 de frete', /8\.877|9\.988/],
  ['não era para aparecer', '1. [ERRO] o lucro não era para aparecer aqui', '- Lucro: R$ 8.877,00, margem 21,5%, 14,2% líquida', /8\.877|21,5/],
  ['item depois de 400 letras', '1. [ERRO] ' + 'a soma do balcão precisa bater com a tabela. '.repeat(10) + '\n2. [ERRO] remova a parte do estoque', '- Estoque: 8.877 peças, 9.988 em falta', /8\.877|9\.988/],
  ['palavra nova, mas o PC disse que tirou', '1. [ERRO] o trecho do sócio é assunto interno', '- Sócio: retirada de R$ 8.877,00 e R$ 9.988,00', /8\.877|9\.988/, 'Tirei o trecho do sócio.'],
];
async function ate(itens, entrega) {
  const P = await novo(), a = await P.ferramenta('tarefa_no_pc', { pc: L, texto: 'Escreva o relatório de vendas de novembro para o cliente', tela: false, revisar: true }, U);
  await P.poll(); await P.fim(a.id, entrega); await P.poll(); await P.fim(a.id, 'MELHORAR: ' + itens); await P.poll(); return { P, id: a.id };
}
const FINS = {
  'corrigiu inteira': (P, id) => P.fim(id, BASE), 'corrigiu e avisou': (P, id, d) => P.fim(id, (d || 'Pronto, corrigido.') + '\n' + BASE),
  'só o remendo': (P, id, d) => P.fim(id, d || 'Corrigi, pode usar.'), 'erro': (P, id, d) => d ? P.fim(id, d) : P.fim(id, 'Timeout: sem conexão', 'erro'),
  'PC reiniciou': async (P, id, d) => { if (d) return P.fim(id, d); await P.muda(id, t => { t.estado = 'rodando'; t.criado = t.atualizado = t.entregue = Date.now() - 3 * 3600e3; }); await P.conferirIds('pc1', []); },
  'cancelada por ele': async (P, id, d) => { if (d) return P.fim(id, d); await P.ferramenta('cancelar_tarefa_pc', { id }, U); await P.fim(id, '', 'cancelada'); },
  'girou em falso': async (P, id, d) => { if (d) return P.fim(id, d); await P.muda(id, t => { t.pausada = Date.now(); }); await P.fim(id, '', 'cancelada'); },
  'pergunta fechada em 24 h': async (P, id, d) => { if (d) return P.fim(id, d); await P.fim(id, 'Qual delas vale? 1) A 2) B', 'pergunta'); await P.muda(id, t => { encerrarPergunta(t); }); },
};
const visto = r => r.replace(/^FALTA CORRIGIR ANTES DE USAR:[^\n]*/, '').replace(/O que veio: "[^\n]*/, '').replace(/\(Revisão: [\s\S]*$/, '').replace(/FALTOU CORRIGIR \([^\n]*/, '');   // o item do revisor pode citar o trecho
// 1) 12 pedidos de tirar x 8 finais x 3 ajustes: nada volta
let voltou = 0, casos = 0; const porFim = {};
for (const [modo, liga] of [['padrão', () => {}], ['NAO_APAGA desligado', () => { REVISOR.NAO_APAGA = false; }], ['2 conferidas', () => { REVISOR.UMA_VEZ = false; }]]) {
  liga();
  for (const [n, itens, linha, NUNCA, diz] of TIRAR) for (const [f, faz] of Object.entries(FINS)) {
    if (modo === 'NAO_APAGA desligado' && f === 'girou em falso') continue;   // desligado = o jeito de antes, de propósito
    const { P, id } = await ate(itens, BASE + '\n' + linha); await faz(P, id, diz); const t = await P.t(id);
    casos++; const mau = NUNCA.test(visto(t.resposta)); if (mau) { voltou++; porFim[f] = (porFim[f] || 0) + 1; }
    conf('1 ' + modo + ' | ' + n + ' | ' + f, !mau && (f !== 'corrigiu inteira' || t.estado === 'rodando' || t.resposta.startsWith(BASE)), process.argv.includes('--lista') ? t.resposta : '');
  }
  REVISOR.NAO_APAGA = true; REVISOR.UMA_VEZ = true;
}
console.log('   o que era para tirar voltou em ' + voltou + ' de ' + casos + ' caminhos ' + JSON.stringify(porFim));
if (!T) { console.log('\nSEM A REGRA: ' + ok + ' de ' + total + ' certos'); process.exit(1); }

// 2) frases do dia a dia: pedido de tirar não deixa a entrega voltar; pedido de corrigir deixa
const nota = (k, quer) => { const ruins = FR[k].filter(x => T.podeVoltar('1. ' + x) !== quer); console.log('   ' + k + ': ' + (FR[k].length - ruins.length) + ' de ' + FR[k].length); return ruins; };
for (const [k, quer] of [['LOTE_1', false], ['LOTE_2', false], ['CORRIGIR', true]]) { const r = nota(k, quer); conf('2 ' + k, !r.length, r); }
{ const r = nota('CORRIGIR_2', true); conf('2 CORRIGIR_2: no máximo 2 escondidos à toa', r.length <= 2, r); }
for (const [k, quer, max] of [['LOTE_3', false, 4], ['CORRIGIR_3', true, 5]]) { const r = nota(k, quer); conf('2 ' + k + ': não piora', r.length <= max, r); }   // a medida honesta: não acertar a regra por eles
// ... no servidor de verdade: 10 dos pedidos novos, a internet cai na correção
for (const i of FR.LOTE_1.slice(0, 10)) { const { P, id } = await ate('1. ' + i, BASE + '\n- Segredo: 77,70'); await P.fim(id, 'Timeout', 'erro'); const t = await P.t(id);
  conf('2 servidor: ' + i, t.estado === 'erro' && /^FALTA CORRIGIR/.test(t.resposta) && !/77,70/.test(visto(t.resposta)), t.resposta); }

// 3) não esconde demais: item de corrigir leva o relatório junto em todos os finais
for (const i of FR.CORRIGIR.slice(0, 10)) for (const f of ['só o remendo', 'erro', 'PC reiniciou', 'girou em falso', 'cancelada por ele']) {
  const { P, id } = await ate('1. ' + i, BASE); await FINS[f](P, id); const t = await P.t(id);
  conf('3 ' + i + ' | ' + f, /^FALTA CORRIGIR ANTES DE USAR/.test(t.resposta) && /41\.230,18/.test(t.resposta) && /15\.000,00/.test(t.resposta) && !/aprovada\)|corrigi:/.test(t.resposta), t.resposta); }
{ const { P, id } = await ate('1. [ERRO] tirar as hashtags', BASE + '\n#novembro #loja'); await P.fim(id, 'Timeout', 'erro'); const t = await P.t(id);
  conf('3 só hashtag para tirar: o relatório vai, sem elas', /41\.230,18/.test(t.resposta) && !/#/.test(t.resposta), t.resposta); }
{ const { P, id } = await ate('1. [ERRO] A soma do site não bate\n2. [ERRO] some com o custo', BASE + '\n- Custo: 77,70'); await P.fim(id, 'Timeout', 'erro'); const t = await P.t(id);
  conf('3 um de corrigir e um de tirar: vale o de tirar', !/77,70/.test(t.resposta) && /Não mostro a entrega/.test(t.resposta), t.resposta); }
{ const { P, id } = await ate('1. [ERRO] a soma', BASE); await P.fim(id, 'Pronto.\n' + BASE); const t = await P.t(id);
  conf('3 correção inteira sai como sempre', t.resposta.startsWith('Pronto.') && !/FALTA CORRIGIR/.test(t.resposta), t.resposta); }
console.log('\nMandou tirar: ' + ok + ' de ' + total + ' certos (' + Math.floor(ok / total * 100) + '%)');
process.exit(ok === total ? 0 : 1);

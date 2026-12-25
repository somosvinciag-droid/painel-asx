// O gasto do começo ao fim (25/12): certo x o que o sistema soma. Rodar: node servidor/teste/gasto_certo.teste.mjs
// Um Claude Code de mentira gasta de verdade (tokens × preço) e devolve o que o de verdade devolve: a partir da 2.1.277 o
// total ACUMULADO da conversa (guardado só quando fecha direito); antes dela, só o da rodada. Textos inventados: repositório público.
import * as M from '../src/pc.js';
import * as V from '../src/voltas.js';
import { IDEIAS } from '../src/ideias.js';
IDEIAS.ligado = false;
const rst = globalThis.setTimeout; globalThis.setTimeout = (f, ms) => rst(f, Math.max(1, ms / 1000));
const DN = Date.now.bind(Date); let off = 0; Date.now = () => DN() + off;
const as = iso => { off = Date.parse(iso + '-03:00') - DN(); };   // hora do Brasil
const enc = new TextEncoder();
const sha256 = async s => Buffer.from(await crypto.subtle.digest('SHA-256', enc.encode(s))).toString('hex');
const U = { json: (o, st = 200) => ({ st, o }), sha256, iguais: (a, b) => a === b };
const req = (body, chave) => ({ url: 'https://teste.exemplo/x', json: async () => body, headers: { get: () => chave ? 'Bearer ' + chave : '' } });
const K = 'a'.repeat(40), L = 'PC da Ana', r4 = x => Math.round(x * 1e4) / 1e4;
let total = 0, ok = 0;
const conf = (n, c, d) => { total++; if (c) ok++; console.log((c ? '  certo  ' : '  ERRADO ') + n + (c ? '' : '  ' + JSON.stringify(d))); };
const perto = (a, b, m = 0.0006) => Math.abs(a - b) <= m;
async function novo() {
  const m = new Map();
  const s = { async get(k) { return structuredClone(m.get(k)); },
    async put(k, v) { if (typeof k === 'object') { for (const [a, b] of Object.entries(k)) m.set(a, structuredClone(b)); } else m.set(k, structuredClone(v)); },
    async delete(k) { (Array.isArray(k) ? k : [k]).forEach(x => m.delete(x)); } };
  const P = new M.ParteDoPC({ ctx: { storage: s }, avisarCelular: async () => {} });
  P.m = m; P.f = (n, a = {}) => P.ferramenta(n, a, U);
  const r = await P.rota(req({ chave: K, nome: 'Ana' }), '/pc/registrar', U);
  await P.f('ligar_pc', { codigo: r.o.codigo, apelido: L });
  await P.f('ficha_cliente', { cliente: 'Padaria Azul', texto: 'site padariaazul.exemplo' });
  P.poll = async () => (await P.rota(req({ versao: 'agente 1.16.0', nome: 'Ana', rodando: 0, livres: 9 }, K), '/pc/pedidos', U)).o.tarefas;
  P.T = async (x = {}) => (await P.f('tarefa_no_pc', { pc: L, texto: 'Leia o arquivo de notas', cliente: 'Padaria Azul', tela: false, sem_conferir: true, ...x })).id;
  P.fim = (id, resposta, estado, sessao, gasto) => P.rota(req({ id, estado, resposta, sessao, gasto }, K), '/pc/resultado', U);
  P.dia = d => { const g = m.get('pcGasto') || {}; return d ? g[d] || { total: { n: 0, custo: 0 } } : g; };
  P.soma = () => r4(Object.values(P.dia()).reduce((a, d) => a + d.total.custo, 0));
  P.n = () => Object.values(P.dia()).reduce((a, d) => a + d.total.n, 0);
  P.t = async id => (await P.tarefas()).find(x => x.id === id);
  await P.poll();
  return P;
}
// ---- o Claude Code de mentira
const SONNET = { e: 2, s: 10, l: 0.1 };
let nT = 0;
function tokensDe(usd, cn = 1.25, visto = 1) {   // cn: cache novo de 5 min (1,25) ou de 1 h (2); visto: parte que não foi de ajudante (os tokens deles não vêm)
  usd *= visto;   // 30% saída, 40% cache novo, 30% cache lido (o que as tarefas de verdade costumam ter)
  nT++; return { entrada: nT % 7, saida: Math.round(usd * 0.3 / SONNET.s * 1e6), cache_novo: Math.round(usd * 0.4 / (SONNET.e * cn) * 1e6), cache_lido: Math.round(usd * 0.3 / SONNET.l * 1e6) };
}
class Claude {
  constructor(antiga = false) { this.antiga = antiga; this.salvo = {}; this.verdade = 0; }
  // Uma rodada que custou `usd`. salvou = false: mandou o fim e foi fechado antes de guardar o total.
  roda(sessao, usd, { salvou = true, morto = false, cn, visto } = {}) {
    this.verdade += usd;
    const tk = tokensDe(usd, cn, visto), base = { rodadas: 2, segundos: 10, modelo: 'claude-sonnet-5-5', ...tk };
    if (morto) return { ...base, custo_usd: r4(usd), estimado: true };   // parado à força: o agente estima só esta rodada
    const tot = (this.antiga ? 0 : this.salvo[sessao] || 0) + usd;
    if (salvou) this.salvo[sessao] = tot;
    return { ...base, custo_usd: r4(tot) };
  }
}
const S = 'sessao-aaaa1111', S2 = 'sessao-bbbb2222';
const tabela = [];
const caso = (nome, P, certo, n = 1, folga = 0.0006) => {
  const soma = P.soma(), t = P.n();
  tabela.push([nome, certo.toFixed(2), soma.toFixed(2), n, t, perto(soma, certo, folga) && t === n ? 'ok' : 'ERRADO']);
  conf(nome + ': US$ ' + certo.toFixed(2) + ' e ' + n + ' tarefa(s)', perto(soma, certo, folga) && t === n, { soma, tarefas: t });
};
const N = 'Notas: 3 itens';

{ as('2026-12-10T10:00'); const P = await novo(), C = new Claude(), id = await P.T(); await P.poll();
  await P.fim(id, N, 'feita', S, C.roda(S, 0.3)); caso('1 rodada', P, C.verdade); }

{ const P = await novo(), C = new Claude(), id = await P.T(); await P.poll();
  for (const u of [0.96, 0.05, 0.05]) await P.fim(id, N + ' ' + u + ' ' + Math.random(), 'feita', S, C.roda(S, u));
  caso('3 rodadas na mesma conversa', P, C.verdade);
  const t = (await P.f('ver_tarefa_pc', { id, esperar: false })).gasto || {};
  conf('3 rodadas: a tarefa mostra o total dela (US$ 1,06, 6 passos, 30 s), não só a última volta', perto(t.custo_usd, 1.06) && t.rodadas === 6 && t.segundos === 30, t);
  const g = await P.f('gasto_pc'), d = P.dia('2026-12-10');
  conf('3 rodadas: por PC, por cliente, por tipo e por origem dão o mesmo que o total', ['pc:', 'cli:', 'tipo:', 'de:'].every(k => perto(Object.entries(d).filter(([x]) => x.startsWith(k)).reduce((a, [, v]) => a + v.custo, 0), 1.06) && Object.entries(d).filter(([x]) => x.startsWith(k)).reduce((a, [, v]) => a + v.n, 0) === 1), d);
  conf('gasto_pc: 1 tarefa em 3 voltas', g.total.n === 1 && g.dias[0].tarefas === 1 && g.dias[0].voltas === 3 && g.por_cliente[0].tarefas === 1, [g.total, g.dias, g.por_cliente]); }

{ const P = await novo(), C = new Claude(), id = await P.T(); await P.poll();
  await P.fim(id, 'HTTP 503 service unavailable', 'erro', '', C.roda(S, 0.2)); await P.poll();
  await P.fim(id, N, 'feita', S2, C.roda(S2, 0.35)); caso('continuou em conversa nova', P, C.verdade);
  conf('conversa nova: a tarefa mostra as duas', perto((await P.t(id)).gasto.custo_usd, 0.55), (await P.t(id)).gasto); }

{ const P = await novo(), C = new Claude(), id = await P.T(); await P.poll();
  const a = C.roda(S, 0.3); await P.fim(id, N, 'feita', S, a); await P.fim(id, N, 'feita', S, a);
  caso('mesma entrega 2 vezes pela rede', P, C.verdade); conf('entrega repetida: a tarefa também não dobra', perto((await P.t(id)).gasto.custo_usd, 0.3), (await P.t(id)).gasto); }

{ const P = await novo(), C = new Claude(), id = await P.T(); await P.poll();
  await P.fim(id, 'parcial', 'feita', S, C.roda(S, 0.3)); await P.fim(id, 'parou', 'feita', S, C.roda(S, 0.2, { morto: true })); await P.fim(id, N, 'feita', S, C.roda(S, 0.1));
  caso('real, estimado (parou à força), real', P, C.verdade); }
{ const P = await novo(), C = new Claude(), id = await P.T(); await P.poll();
  await P.fim(id, 'parou', 'feita', S, C.roda(S, 0.2, { morto: true })); await P.fim(id, N, 'feita', S, C.roda(S, 0.25));
  caso('estimado primeiro, depois real', P, C.verdade); }

{ const P = await novo(), C = new Claude(), id = await P.T({ texto: 'Escreva a legenda do post da padaria', revisar: true }); await P.poll();
  await P.fim(id, 'Pão quentinho todo dia.', 'feita', S, C.roda(S, 0.3)); await P.poll();
  await P.fim(id, 'MELHORAR: [ERRO] falta o endereço', 'feita', S, C.roda(S, 0.06));
  const rev = (await P.t(id)).rev;
  conf('revisor: a conta da revisão é só a dela (US$ 0,06)', rev && perto(rev.gasto, 0.06), rev);
  await P.poll(); await P.fim(id, 'Pão quentinho todo dia, na rua do Sol.', 'feita', S, C.roda(S, 0.05));
  caso('entrega + revisão + correção', P, C.verdade); }

{ as('2026-12-10T23:50'); const P = await novo(), C = new Claude(), id = await P.T(); await P.poll(); as('2026-12-11T00:20');
  await P.fim(id, N, 'feita', S, C.roda(S, 0.4)); caso('começou 23h50, acabou 0h20 (1 rodada)', P, C.verdade);
  conf('0h20: entra inteira no dia em que ACABOU (fuso do Brasil)', perto(P.dia('2026-12-11').total.custo, 0.4) && P.dia('2026-12-10').total.custo === 0, P.dia()); }
{ as('2026-12-10T23:30'); const P = await novo(), C = new Claude(), id = await P.T(); await P.poll(); as('2026-12-10T23:50');
  await P.fim(id, N, 'feita', S, C.roda(S, 0.4)); as('2026-12-11T00:20'); await P.fim(id, N + '.', 'feita', S, C.roda(S, 0.1));
  caso('1 volta 23h50 e outra 0h20', P, C.verdade);
  conf('cada volta no dia dela: 0,40 e 0,10; a tarefa conta 1 vez, no primeiro dia', perto(P.dia('2026-12-10').total.custo, 0.4) && perto(P.dia('2026-12-11').total.custo, 0.1) && P.dia('2026-12-10').total.n === 1 && P.dia('2026-12-11').total.n === 0, P.dia());
  as('2026-12-10T10:00'); }

{ const P = await novo(), C = new Claude(), id = await P.T(); await P.poll(); await P.f('cancelar_tarefa_pc', { id });
  await P.fim(id, 'parei', 'cancelada', S, C.roda(S, 0.15, { morto: true })); caso('cancelada no meio', P, C.verdade);
  conf('cancelada: a tarefa mostra o que gastou', perto((await P.t(id)).gasto.custo_usd, 0.15), await P.t(id)); }
{ const P = await novo(), id = await P.T(); await P.f('cancelar_tarefa_pc', { id }); caso('cancelada antes de começar', P, 0, 0); }

{ const P = await novo(), C = new Claude(), id = await P.T(); await P.poll();
  await P.fim(id, 'Não consegui abrir o arquivo: senha', 'erro', S, C.roda(S, 0.12)); caso('acabou em erro', P, C.verdade); }
{ const P = await novo(), C = new Claude(), id = await P.T(); await P.poll();
  await P.fim(id, N, 'feita', S, C.roda(S, 0.3)); await P.fim(id, 'caiu', 'feita', S, { custo_usd: 0, rodadas: 0, segundos: 1, modelo: 'claude-sonnet-5-5' }); await P.fim(id, N + '!', 'feita', S, C.roda(S, 0.1));
  caso('o Claude caiu no meio e mandou custo 0', P, C.verdade); }

{ const P = await novo(), C = new Claude(true), id = await P.T(); await P.poll();
  await P.fim(id, 'a', 'feita', S, C.roda(S, 0.3)); await P.fim(id, N, 'feita', S, C.roda(S, 0.5));
  caso('Claude Code antigo (não acumula), 2ª volta mais cara', P, C.verdade); }
{ const P = await novo(), C = new Claude(), id = await P.T(); await P.poll();
  await P.fim(id, 'a', 'feita', S, C.roda(S, 0.3)); await P.fim(id, 'b', 'feita', S, C.roda(S, 0.25, { salvou: false })); await P.fim(id, N, 'feita', S, C.roda(S, 0.08));
  caso('fechado antes de guardar o total', P, C.verdade); }
{ // O agente juntou 2 partes na dúvida (0,10 + 0,40 acumulado = 0,50; o certo é 0,40) e depois veio mais uma volta de 0,05.
  const P = await novo(), C = new Claude(), id = await P.T(); await P.poll(); const a = C.roda(S, 0.1), b = C.roda(S, 0.3), j = { ...b, partes: 2 };
  for (const k of ['custo_usd', 'entrada', 'saida', 'cache_novo', 'cache_lido', 'rodadas', 'segundos']) j[k] = a[k] + b[k];
  await P.fim(id, 'a', 'feita', S, j); await P.fim(id, N, 'feita', S, C.roda(S, 0.05));
  const soma = P.soma(); conf('agente juntou partes na dúvida: o erro dele (0,10) não cresce na volta seguinte', soma >= C.verdade && soma <= C.verdade + 0.1 + 0.05, { soma, certo: C.verdade }); }

{ // Tarefa aberta quando isto subiu (gravada pela versão de antes)
  const P = await novo(), id = await P.T(); await P.poll(); const l = await P.tarefas(), t = l.find(x => x.id === id);
  Object.assign(t, { sessao: S, custoAcum: 0.4, custoSessao: S, gasto: { custo_usd: 0.4, rodadas: 3, segundos: 9, tokens: 5, tokens_novos: 5, modelo: 'claude-sonnet-5-5' } }); await P.gravarTarefas(l);
  await P.fim(id, N, 'feita', S, { ...tokensDe(0.05), custo_usd: 0.45, rodadas: 1, segundos: 2, modelo: 'claude-sonnet-5-5' });
  caso('já estava aberta na troca de versão: só o novo, sem contar a tarefa outra vez', P, 0.05, 0);
  conf('troca de versão: a tarefa mostra 0,45', perto((await P.t(id)).gasto.custo_usd, 0.45), (await P.t(id)).gasto); }

{ // Histórico: dia gravado antes, com volta contada como tarefa
  const P = await novo(); P.m.set('pcGasto', { '2026-12-09': { total: { n: 4, custo: 3.48, tokens: 10 } } });
  const g = await P.f('gasto_pc'); conf('dia antigo: não reescreve, e a nota avisa que conta voltas', g.dias[0].custo_usd === 3.48 && g.dias[0].voltas === undefined && /2026-12-09/.test(g.nota) && /voltas/.test(g.nota), g.nota); }
{ // Centavos pequenos não somem no arredondamento
  const P = await novo(), o = {}; for (let i = 1; i <= 9; i++) o['2026-12-0' + i] = { total: { n: 1, r: 1, custo: 0.004, tokens: 1 }, 'cli:Padaria Azul': { n: 1, r: 1, custo: 0.004, tokens: 1 } };
  P.m.set('pcGasto', o); const g = await P.f('gasto_pc', { dias: 31 }); conf('9 dias de US$ 0,004 = 0,04, não 0', g.total.custo === 0.04 && g.por_cliente[0].custo_usd === 0.04, [g.total, g.por_cliente]); }

// ---- 400 tarefas sorteadas (semente fixa): erro da soma. O antigo (antes da 2.1.277) tem caso que ninguém desempata: folga de 5%.
{ let x = 7; const rnd = () => (x = x * 16807 % 2147483647) / 2147483647;
  for (const [nome, antiga, lim] of [['Claude Code novo (acumula)', false, 2], ['Claude Code antigo (só a rodada)', true, 5]]) {
    const P = await novo(); let certo = 0, torto = 0;
    for (let i = 0; i < 400; i++) {
      const C = new Claude(antiga), antes = P.soma(), t = { id: 'x' + i, texto: 'Leia', sessao: 's' + i };
      for (let v = 1 + Math.floor(rnd() * 4); v > 0; v--) {
        const k = rnd(); if (k < 0.08) t.sessao += 'n';
        await P.gastoDaRodada('pc1', t, C.roda(t.sessao, 0.01 + rnd() * rnd() * 0.8, { morto: k > 0.95, salvou: !(k > 0.88 && k <= 0.95), cn: i % 2 ? 2 : 1.25, visto: i % 7 === 3 ? 0.5 : 1 }));
      }
      certo += C.verdade; torto += Math.abs(P.soma() - antes - C.verdade);
    }
    const e = (P.soma() / certo - 1) * 100;
    tabela.push(['400 sorteadas, ' + nome, certo.toFixed(2), P.soma().toFixed(2), 400, P.n(), (e >= 0 ? '+' : '') + e.toFixed(1) + '% (somando os erros de cada tarefa: ' + (torto / certo * 100).toFixed(1) + '%)']);
    conf('400 tarefas sorteadas, ' + nome + ': erro até ' + lim + '% e 400 tarefas', Math.abs(e) <= lim && P.n() === 400, { erro_pct: e, erros_somados_pct: torto / certo * 100, tarefas: P.n() });
  } }

if (V.VOLTAS.GASTO_CERTO !== undefined) {   // desligar volta ao de antes
  V.VOLTAS.GASTO_CERTO = false; const P = await novo(), C = new Claude(), id = await P.T(); await P.poll();
  for (const u of [0.3, 0.05]) await P.fim(id, N + u, 'feita', S, C.roda(S, u));
  conf('desligado (VOLTAS.GASTO_CERTO): conta as voltas como antes', P.n() === 2 && perto(P.soma(), 0.35), [P.n(), P.soma()]);
  V.VOLTAS.GASTO_CERTO = true;
} else conf('existe jeito de desligar', false);

console.log('\ncaso | US$ certo | US$ somado | tarefas certo | tarefas somado |');
for (const l of tabela) console.log(l.join(' | '));
console.log('\nGasto certo: ' + ok + ' de ' + total + ' certos (' + Math.floor(ok / total * 100) + '%)');
process.exit(ok === total ? 0 : 1);

// Fila com a memória cheia: anotação estragada ou que não grava não vira aviso repetido.
// Casos da conferência (25/12). Só dado inventado: este repositório é público.
const M = await import('../src/pc.js'); const E = await import('../src/esteira.js'); const I = await import('../src/ideias.js');
const D = { off: 0 }; const real = Date.now; const base = Date.parse('2026-12-24T13:00:00Z') - real(); Date.now = () => real() + base + D.off;
const rst = globalThis.setTimeout; globalThis.setTimeout = (f, ms) => rst(f, Math.max(1, ms / 5000));
const sha256 = async s => Buffer.from(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(s))).toString('hex');
const U = { json: (o, st = 200) => ({ st, o }), sha256, iguais: (a, b) => a === b };
const K = 'a'.repeat(40), L = 'PC do Leonardo', S = 'sessao-12345678', MIN = 60e3, H = 60 * MIN;
const req = body => ({ url: 'https://teste.exemplo/x', json: async () => body, headers: { get: () => 'Bearer ' + K } });
async function novo() {
  D.off = 0;
  const m = new Map(), av = [], g = { n: 0, corta: 0 };
  const w = (k, v) => { if (g.corta && ++g.n >= g.corta) { g.morto = true; } if (g.morto) throw new Error('CORTE'); m.set(k, structuredClone(v)); };
  const s = { async get(k) { if (g.morto) throw new Error('CORTE'); return structuredClone(m.get(k)); }, async delete(k) { [].concat(k).forEach(x => m.delete(x)); },
    async put(k, v) { for (const [a, b] of typeof k === 'object' ? Object.entries(k) : [[k, v]]) w(a, b); } };
  const nasce = () => new M.ParteDoPC({ ctx: { storage: s }, avisarCelular: async (x, t) => { av.push(t + ': ' + x); return { ok: true }; } });
  const X = { P: nasce(), m, av, g, renasce() { g.morto = false; g.corta = 0; X.P = nasce(); } };
  const r = await X.P.rota(req({ chave: K, nome: 'Leonardo' }), '/pc/registrar', U); await X.P.ferramenta('ligar_pc', { codigo: r.o.codigo, apelido: L }, U);
  X.poll = async (ids, x = {}) => (await X.P.rota(req({ versao: 'agente 1.16.0 · editor 2.31.0', rodando: 0, livres: 9, ids, ...x }), '/pc/pedidos', U)).o.tarefas;
  X.passo = (id, linha = 'O PC começou a tarefa.') => X.P.rota(req({ id, linha, sessao: S }), '/pc/andamento', U);
  X.fim = (id, resposta = 'Pronto.', estado = 'feita', x = {}) => X.P.rota(req({ id, estado, resposta, sessao: S, ...x }), '/pc/resultado', U);
  X.t = async id => (await X.P.tarefas()).find(x => x.id === id);
  X.manda = (texto, x = {}) => X.P.ferramenta('tarefa_no_pc', { pc: L, texto, tela: false, revisar: false, ...x }, U);
  X.cancela = id => X.P.ferramenta('cancelar_tarefa_pc', { id }, U); X.responde = (id, texto) => X.P.ferramenta('responder_tarefa_pc', { id, texto }, U);
  return X;
}
let n = 0, ok = 0; const conf = (nome, c, d) => { n++; if (c) ok++; console.log((c ? 'ok     ' : 'CAIU   ') + nome + '  ' + (d === undefined ? '' : String(JSON.stringify(d)).slice(0, 420))); };
const fimT = () => console.log(ok + '/' + n);
const LEVE = { texto: 'Liste os arquivos da pasta Notas', peso: 'leve', tela: false }, NAV = { texto: 'Abra o site da Loja A no navegador e leia o título', tela: true };
const mem = X => X.av.filter(a => /memória|fila parada/i.test(a));
const prep = async (n = 1) => { const X = await novo(); const a = await X.manda(NAV.texto, { tela: true, sem_insistir: true }); await X.poll([], { ram_pct: 97 }); await X.passo(a.id); const bs = []; for (let i = 0; i < n; i++) bs.push((await X.manda(LEVE.texto + i, { peso: 'leve', sem_insistir: true, sem_agrupar: true })).id); await X.poll([a.id], { ram_pct: 97, rodando: 1 }); return { X, a: a.id, bs }; };
const anda = async (X, min, x, cada) => { for (let i = 0; i < min; i++) { D.off += MIN; const y = typeof x === 'function' ? x(i) : x; await X.passo(y.ids[0], 'passo ' + i); await X.poll(y.ids, y); await X.P.vigiar(Date.now()); } };
{ // C4 pcFilaMemoria estragado
  for (const v of [null, 'x', [], { pc1: null }, { pc1: 5 }, { pc1: {} }]) { const { X, a, bs } = await prep(1); X.m.set('pcFilaMemoria', v); let e = ''; try { await anda(X, 40, { ram_pct: 97, rodando: 1, ids: [a, ...bs] }); } catch (x) { e = x.message; } conf('C4 anotação estragada ' + JSON.stringify(v) + ': no máximo 1 aviso e o vigia segue', !e && mem(X).length <= 1, { n: mem(X).length, e }); } }
{ // a anotação não grava (disco): o aviso não se repete a cada minuto
  const { X, a, bs } = await prep(1); const st = X.P.c.ctx.storage, p0 = st.put; st.put = async (k, v) => { if (k === 'pcFilaMemoria') throw new Error('disk is full'); return p0(k, v); };
  await anda(X, 60, { ram_pct: 97, rodando: 1, ids: [a, ...bs] }); conf('C10 anotação não grava: no máximo 1 aviso em 60 min', mem(X).length <= 1, mem(X).length); }
console.log((ok === n ? 'ok ' : 'FALHOU ') + ok + '/' + n); process.exit(ok === n ? 0 : 1);

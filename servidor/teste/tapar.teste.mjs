// 24/12 (S5): segredo que escapa. Segue um segredo INVENTADO por todas as saídas (celular/ntfy, painel web, registro,
// lista, resumo do dia, diário, arquivo de 7 dias, erro) e confere que o PC recebe o texto inteiro.
// Rodar: node servidor/teste/tapar.teste.mjs        (só o que escapa, sem parar: --mapa)
import { serialize } from 'node:v8';
import { Central } from '../src/index.js';
let off = 0; const real = Date.now; Date.now = () => real() + off;
const rst = globalThis.setTimeout; globalThis.setTimeout = (f, ms) => rst(f, Math.max(1, ms / 100));
let total = 0, ok = 0; const errados = [];
const conf = (n, c, d) => { total++; if (c) ok++; else { errados.push(n); console.log('  ERRADO ' + n + (d === undefined ? '' : '  ' + String(typeof d === 'string' ? d : JSON.stringify(d)).slice(0, 260))); } };

// Tudo inventado. 4111 1111 1111 1111 é o número de teste das bandeiras.
const TOKEN = 'FALSOFALSO0123456789abcdefFALSO0123', PAINEL = '0123456789abcdef0123456789abcdef';
const SEG = {
  senha: ['senha: FALSA-123', 'FALSA-123'],
  codigo: ['código 445566', '445566'],
  bearer: ['Authorization: Bearer FALSOabc123def456ghi', 'FALSOabc123def456ghi'],
  chave: ['sk-FALSO1234567890abcdef', 'sk-FALSO1234567890abcdef'],
  cartao: ['4111 1111 1111 1111', '4111 1111 1111 1111'],
  link: ['https://teste.exemplo/mcp/' + TOKEN, TOKEN],
  painel: ['https://teste.exemplo/painel/' + PAINEL, PAINEL]
};
const escapou = x => { const s = typeof x === 'string' ? x : JSON.stringify(x); return Object.entries(SEG).filter(([, [, v]]) => s.includes(v)).map(([k]) => k); };

const K = 'a'.repeat(48), MCP = 'm'.repeat(40), APP = 'c'.repeat(40);
async function novo() {
  off = 0;
  const m = new Map(), ntfy = [];
  const s = {
    async get(k) { return Array.isArray(k) ? new Map(k.filter(x => m.has(x)).map(x => [x, structuredClone(m.get(x))])) : structuredClone(m.get(k)); },
    async put(k, v) { for (const [a, b] of typeof k === 'object' ? Object.entries(k) : [[k, v]]) { if (serialize(b).length > 2 * 1024 * 1024) throw new Error('2 MB'); m.set(a, structuredClone(b)); } },
    async delete(k) { (Array.isArray(k) ? k : [k]).forEach(x => m.delete(x)); }, async setAlarm() {}, async deleteAlarm() {}
  };
  globalThis.fetch = async (u, o) => { if (String(u).startsWith('https://ntfy.sh')) { ntfy.push(JSON.parse(o.body)); return new Response('{}'); } return globalThis.outroFetch ? globalThis.outroFetch(u, o) : new Response('{}'); };
  const C = new Central({ storage: s, waitUntil() {} }, {});
  const http = async (p, body, chave, metodo = 'POST') => {
    const r = await C.fetch(new Request('https://teste.exemplo' + p, { method: metodo, headers: chave ? { Authorization: 'Bearer ' + chave } : {}, ...(metodo === 'POST' ? { body: typeof body === 'string' ? body : JSON.stringify(body || {}) } : {}) }));
    const t = await r.text(); let o = null; try { o = JSON.parse(t); } catch (e) { /* html */ } return { st: r.status, t, o };
  };
  await http('/app/registrar', { chave: APP, mcp: MCP });
  await http('/app/relatorio', { estado: { ntfy: 'canal-falso-123' } }, APP);
  const f = async (name, a = {}) => { const r = await http('/mcp/' + MCP, { jsonrpc: '2.0', id: 1, method: 'tools/call', params: { name, arguments: a } }); return JSON.parse(r.o.result.content[0].text); };
  const cod = (await http('/pc/registrar', { chave: K, nome: 'Teste' })).o.codigo;
  await f('ligar_pc', { codigo: cod, apelido: 'PC do Leonardo' });
  await f('ficha_cliente', { cliente: 'Loja A', texto: 'site lojaa.exemplo' });
  const poll = async () => (await http('/pc/pedidos', { versao: 'agente 1.15.0 · editor 2.31.0', nome: 'x', rodando: 0, livres: 9, abas: 0 }, K)).o.tarefas;
  return { C, m, ntfy, http, f, poll, T: a => f('tarefa_no_pc', { pc: 'PC do Leonardo', tela: false, sem_conferir: true, sem_insistir: true, cliente: 'Loja A', ...a }),
    fim: (id, resposta, estado = 'feita') => http('/pc/resultado', { id, estado, resposta, sessao: 'sessao-12345678' }, K) };
}
const TODOS = Object.values(SEG).map(x => x[0]);

console.log('1) segredo no PEDIDO e na RESPOSTA (tarefa pronta), um de cada vez');
for (const [nome, [frase, valor]] of Object.entries(SEG)) {
  const P = await novo();
  const a = await P.T({ texto: 'Leia o arquivo. ' + frase + ' e me diga' });
  const it = (await P.poll())[0];
  conf(nome + ': o PC recebe o pedido inteiro', it && it.texto.includes(valor), it);
  await P.http('/pc/andamento', { id: a.id, linha: 'li ' + frase }, K);
  await P.fim(a.id, 'Achei: ' + frase);
  const vaza = x => (typeof x === 'string' ? x : JSON.stringify(x)).includes(valor);
  conf(nome + ': aviso no celular', P.ntfy.length > 0 && !P.ntfy.some(vaza), P.ntfy.map(x => x.message));
  const link = (await P.f('estado_pc')).painel, html = (await P.http(new URL(link).pathname, null, null, 'GET'));
  conf(nome + ': painel abre e não mostra', html.st === 200 && html.t.includes('Últimas prontas') && !vaza(html.t), html.t.match(/Últimas prontas.{0,200}/s)?.[0]);
  conf(nome + ': listar_tarefas_pc', !vaza(await P.f('listar_tarefas_pc', { completo: true })));
  conf(nome + ': gasto_pc e estado_pc', !vaza(await P.f('gasto_pc')) && !vaza(await P.f('estado_pc')));
  const dia = [...P.m].filter(([k]) => k.startsWith('pcDiario:'));
  conf(nome + ': diário (vai no pedido de outra tarefa)', dia.length > 0 && !vaza(dia), dia[0] && dia[0][1]);
  conf(nome + ': ver_tarefa_pc por id continua inteiro (a conversa que pediu)', vaza(await P.f('ver_tarefa_pc', { id: a.id, esperar: false, completo: true, pedido: true })));
  // arquivo de 7 dias
  const l = await P.C.pc.tarefas(); await P.C.pc.arquivar([{ ...l[0], arquivos: ['C:\\x ' + frase + '.txt'] }]);
  conf(nome + ': arquivo de 7 dias', !vaza([...P.m].filter(([k]) => k.startsWith('pcArq') || k.includes(':' + a.id))));
}

console.log('2) PERGUNTA: aviso, botões, perguntas_pc, painel e resumo do dia');
for (const [nome, [frase, valor]] of Object.entries(SEG)) {
  const P = await novo();
  const vaza = x => (typeof x === 'string' ? x : JSON.stringify(x)).includes(valor);
  const a = await P.T({ texto: 'Abra a planilha da Loja A' });
  await P.poll(); await P.fim(a.id, 'Apareceu ' + frase + '. Qual aba eu uso?\n1) Aba um\n2) Aba dois ' + (frase.length < 30 ? frase : ''), 'pergunta');
  conf(nome + ': aviso da pergunta', P.ntfy.length > 0 && !P.ntfy.some(vaza), P.ntfy);
  conf(nome + ': os botões do aviso continuam com o link', !P.ntfy[0]?.actions || P.ntfy[0].actions.every(x => /\/pc\/toque\?t=[0-9a-f]{32}$/.test(x.url)));
  const q = await P.f('perguntas_pc');
  conf(nome + ': perguntas_pc', q.perguntas.length === 1 && !vaza(q), q);
  conf(nome + ': estado_pc com pergunta', !vaza(await P.f('estado_pc')));
  const html = (await P.http(new URL((await P.f('estado_pc')).painel).pathname, null, null, 'GET')).t;
  conf(nome + ': painel com pergunta', html.includes('Esperando você') && !vaza(html));
  P.ntfy.length = 0;
  // as voltas do vigia durante 1 dia (lembrete, bom dia, resumo)
  for (let i = 0; i < 26; i++) { off += 3600e3; await P.C.pc.vigiar(Date.now()); }
  conf(nome + ': lembretes e resumo do dia', P.ntfy.length > 0 && !P.ntfy.some(vaza), P.ntfy.filter(vaza).map(x => x.message));
  const Q = await novo(), b = await Q.T({ texto: 'Abra a planilha da Loja A' });
  await Q.poll(); await Q.fim(b.id, 'Qual aba eu uso?', 'pergunta');
  await Q.f('responder_tarefa_pc', { id: b.id, texto: 'use ' + frase });
  const c = await Q.poll();
  conf(nome + ': a resposta dele chega inteira no PC', c.length === 1 && vaza(c), c);
}

console.log('3) avisar_no_celular, lembrete, registro, erros');
{
  const P = await novo();
  for (const t of TODOS) await P.f('avisar_no_celular', { texto: 'olha: ' + t });
  conf('avisar_no_celular', P.ntfy.length === TODOS.length && !escapou(P.ntfy).length, escapou(P.ntfy));
  const r = await P.f('avisar_no_celular', { texto: 'a senha: FALSA-123' });
  conf('avisar_no_celular conta que tapou', r.ok && /escond/i.test(r.nota || ''), r);
  await P.http('/app/relatorio', { linhas: TODOS.map(t => '12:00 ERRO ' + t) }, APP);
  conf('registro_central', !escapou(await P.f('registro_central')).length, escapou(await P.f('registro_central')));
  conf('registro guardado', !escapou(P.m.get('registro')).length);
  // erro que cita o corpo recebido
  const e = await P.http('/app/relatorio', 'senha: FALSA-123', APP);
  conf('erro 500 não devolve o corpo', e.st === 500 && !/FALSA|senha: F/.test(e.t), e.t);
  P.C.pc.rota = async () => { throw new Error('falhou em https://teste.exemplo/mcp/' + TOKEN + ' com Bearer ' + K); };
  const e2 = await P.http('/pc/pedidos', {}, K);
  conf('erro 500 não devolve link nem chave do PC', !e2.t.includes(TOKEN) && !e2.t.includes(K), e2.t);
  P.C.pc.ferramenta = async () => { throw new Error('falhou em https://teste.exemplo/mcp/' + TOKEN); };
  const e3 = await P.f('estado_pc');
  conf('erro de ferramenta não devolve link', /falhou/.test(e3.erro) && !e3.erro.includes(TOKEN), e3);
  // vigia das campanhas: o erro do fetch cita o link com a chave
  const { vigiaCampanhas, ferramentaVigia } = await import('../src/vigia.js');
  globalThis.outroFetch = async u => { throw new Error('Invalid URL ' + u); };
  await ferramentaVigia(P.C, { fonte: 'Loja A', url: 'https://loja.workers.dev/avisos?chave=FALSO1234567890abc' });
  P.ntfy.length = 0;
  for (let i = 0; i < 3; i++) await vigiaCampanhas(P.C, Date.now(), true);
  const v = JSON.stringify(await ferramentaVigia(P.C, {})) + JSON.stringify(P.ntfy);
  conf('vigia: erro com o link da fonte', P.ntfy.length === 1 && !v.includes('FALSO1234567890abc'), v);
  globalThis.outroFetch = null;
}
console.log('4) chave errada, link errado: nada do que foi mandado volta');
{
  const P = await novo();
  for (const [p, k] of [['/pc/pedidos', 'z'.repeat(40)], ['/pc/xis', K], ['/mcp/' + TOKEN, null], ['/app/relatorio', 'z'.repeat(40)]]) {
    const r = await P.http(p, {}, k); conf('recusa de ' + p.slice(0, 14), r.st >= 400 && !r.t.includes('zzzz') && !r.t.includes(TOKEN) && !r.t.includes(K), r.t);
  }
}
if (process.argv.includes('--mapa')) { console.log('\n' + ok + ' de ' + total + ' (só o mapa do que escapa)'); process.exit(errados.length ? 1 : 0); }
await (await import('./tapar.frases.mjs')).rodar(conf);
console.log('\n' + ok + ' de ' + total + ' certos'); process.exit(ok === total ? 0 : 1);

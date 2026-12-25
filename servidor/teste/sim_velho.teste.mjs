// Pedido ou "sim" velho não publica, paga nem apaga horas depois (25/12). Rodar: node servidor/teste/sim_velho.teste.mjs   Textos inventados: repositório público.
import * as M from '../src/pc.js';
import { IDEIAS } from '../src/ideias.js';
IDEIAS.ligado = false;
let V = {}; try { V = await import('../src/vence.js'); } catch (e) { /* código de antes: prova o defeito */ }
let off = 0; const real = Date.now, base = Date.parse('2026-12-24T13:00:00Z') - real();   // 10 h de Brasília
Date.now = () => real() + base + off;
const rst = globalThis.setTimeout; globalThis.setTimeout = (f, ms) => rst(f, Math.max(1, ms / 1000));
const sha256 = async s => Buffer.from(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(s))).toString('hex');
const U = { json: (o, st = 200) => ({ st, o }), sha256, iguais: (a, b) => a === b }, MIN = 60e3, H = 60 * MIN;
const req = (body, chave) => ({ url: 'https://teste.exemplo/x', json: async () => body, headers: { get: () => chave ? 'Bearer ' + chave : '' } });
const K = 'a'.repeat(40), K2 = 'b'.repeat(40), L = 'PC do Leonardo', G = 'PC Gabriela';
let total = 0, ok = 0;
const conf = (n, c, d) => { total++; if (c) { ok++; console.log('  certo  ' + n); } else console.log('  ERRADO ' + n + '  ' + String(JSON.stringify(d)).slice(0, 600)); };
async function novo(horas = 0) {
  off = horas * H;
  const m = new Map(), av = [];
  const s = { async get(k) { return structuredClone(m.get(k)); }, async put(k, v) { for (const [a, b] of typeof k === 'object' ? Object.entries(k) : [[k, v]]) m.set(a, structuredClone(b)); },
    async delete(k) { (Array.isArray(k) ? k : [k]).forEach(x => m.delete(x)); } };
  const P = new M.ParteDoPC({ ctx: { storage: s }, avisarCelular: async (texto, titulo, x) => { if (P.cai) return { erro: 'fora' }; av.push({ texto, titulo, h: new Date(Date.now() - 3 * H).getUTCHours(), x }); return { ok: true }; } });
  P.av = av; P.m = m;
  P.poll = async (ids = [], k = K, x = {}) => (await P.rota(req({ versao: 'agente 1.16.0', nome: 'X', rodando: 0, livres: 4, ids, ...x }, k), '/pc/pedidos', U)).o.tarefas;
  P.T = (texto, x = {}) => P.ferramenta('tarefa_no_pc', { texto, pc: L, tela: false, ...x }, U);
  P.t = async id => (await P.tarefas()).find(t => t.id === id);
  P.ver = (id, completo) => P.ferramenta('ver_tarefa_pc', { id, esperar: false, completo }, U);
  P.and = (id, k = K) => P.rota(req({ id, linha: 'passo ' + off }, k), '/pc/andamento', U);
  P.fim = (id, k = K) => P.rota(req({ id, estado: 'feita', resposta: 'ok' }, k), '/pc/resultado', U);
  P.anda = async (min, passo = 5, fazer) => { for (let i = 0; i < min; i += passo) { off += passo * MIN; if (fazer) await fazer(i); await P.vigiar(Date.now()); } };
  P.vence = () => av.filter(a => /venc|esperando há horas/i.test(a.titulo));
  for (const [k, nome] of [[K, L], [K2, G]]) { const r = await P.rota(req({ chave: k, nome }), '/pc/registrar', U); await P.ferramenta('ligar_pc', { codigo: r.o.codigo, apelido: nome }, U); await P.poll([], k); await P.poll([], k); }
  off += 10 * MIN; await P.vigiar(Date.now());
  return P;
}

// A dona da tela segura a fila; a outra espera "horas" e então a dona acaba. Devolve o que o PC recebeu e a tarefa.
async function espera(texto, horas, { sim } = {}) {
  const P = await novo();
  const dona = await P.T('Conferir as fotos na tela inteira da Loja Z', { tela: true });
  await P.poll(); await P.and(dona.id);
  const a = await P.T(texto, { tela: true }); let id = a.id;
  await P.anda(horas * 60, 10, async () => { await P.poll([dona.id]); await P.and(dona.id); });
  const antes = (await P.t(id)) || {}; await P.fim(dona.id); await P.vigiar(Date.now());
  const rec = [...await P.poll(), ...await P.poll()].filter(x => x.id === id);
  return { P, antes, foi: rec.length > 0, t: await P.t(id) };
}
for (const [n, texto, h, vai] of [
  ['publicar, 7 h na fila', 'Publicar agora o anúncio da Loja A', 7, false], ['publicar, 5 h na fila', 'Publicar agora o anúncio da Loja A', 5, true],
  ['pagar o boleto, 7 h', 'Pagar o boleto da Loja A no site', 7, false], ['subir a verba, 7 h', 'Subir a verba da campanha da Loja A de 30 para 50 (lido agora 30)', 7, false],
  ['excluir, 9 h', 'Excluir o post repetido da Loja A', 9, false], ['conferir cores, 10 h', 'Conferir as cores do logo da Loja A na tela', 10, true],
  ['pausar campanha, 8 h', 'Pausar a campanha da Loja A', 8, true]]) {
  const r = await espera(texto, h);
  conf(n + (vai ? ': ainda sai' : ': não sai e diz por quê'), r.antes.aguardando === undefined && r.antes.estado !== 'fila' ? !vai || r.foi || /rodando|feita/.test(r.antes.estado) : vai ? r.foi : !r.foi && r.t.estado === 'erro' && /[Vv]enceu/.test(r.t.resposta), { foi: r.foi, antes: r.antes.estado, ag: r.antes.aguardando, t: r.t && [r.t.estado, (r.t.resposta || '').slice(0, 200)] });
}
console.log('\n' + ok + ' de ' + total + ' certos'); process.exit(ok === total ? 0 : 1);

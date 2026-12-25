// Tarefa que vence (25/12), com PC simulado. Rodar: node servidor/teste/vence.teste.mjs   Textos inventados: repositório público.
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
const DES = M.VENCE ? v => { M.VENCE.ligado = v; } : () => {};

console.log('1. PC desligado: prazo ao mandar, aviso perto, aviso ao vencer');
{
  const P = await novo();
  const a = await P.T('Cortar o vídeo novo da Loja A');            // 10h10
  conf('ao mandar diz até que hora espera (16h10)', /até 16h10/.test(a.aviso || ''), a.aviso);
  await P.anda(290);                                               // 15h00
  conf('faltando mais de 1 h: nenhum aviso de vencer', P.vence().length === 0, P.vence());
  await P.anda(30);
  const p = P.vence();
  conf('perto de vencer: 1 aviso, com a hora e o motivo (sem sinal desde 10h00)', p.length === 1 && /vence 16h10/.test(p[0].texto) && /sem sinal desde 10h00/.test(p[0].texto), p);
  await P.anda(60);                                                // 16h30
  const t = await P.t(a.id), q = P.vence();
  conf('venceu na hora, com o PC ainda desligado (antes: "na fila" para sempre)', t.estado === 'erro' && /^Venceu sem ser feita às 16h1/.test(t.resposta), t);
  conf('a resposta diz como mandar de novo e o motivo', /tarefa NOVA com o mesmo pedido/.test(t.resposta) && /sem sinal \(desligado ou sem internet\) desde 10h00/.test(t.resposta), t.resposta);
  conf('ao vencer: 1 aviso, com "manda de novo a <id>"', q.length === 2 && q[1].texto.includes('manda de novo a ' + a.id), q);
  await P.anda(300);
  conf('depois disso, silêncio', P.vence().length === 2, P.vence());
  conf('o PC liga e não recebe a vencida', (await P.poll()).length === 0 && (await P.poll()).length === 0);
  conf('ver_tarefa completo devolve o pedido inteiro', (await P.ver(a.id, true)).pedido === 'Cortar o vídeo novo da Loja A');
}
console.log('2. PC volta antes: segue normal');
{
  const P = await novo(); const a = await P.T('Renomear os arquivos da Loja A');
  await P.anda(330);
  const x = await P.poll(); await P.and(a.id); await P.anda(120, 5, () => P.and(a.id));
  conf('ligou a 30 min do prazo: recebeu e segue rodando', x.length === 1 && (await P.t(a.id)).estado === 'rodando', x);
  conf('só o aviso de perto, nenhum de vencida', P.vence().length === 1, P.vence());
}
console.log('3. Esperou a tela mais de 6 h com o PC LIGADO');
{
  const P = await novo(); await P.poll();
  const a = await P.T('Editar a planilha A no programa', { tela: true }); await P.poll(); await P.and(a.id);
  const b = await P.T('Conferir o programa B', { tela: true });
  conf('ao mandar: diz que com o PC ligado não vence', /Com o PC ligado não vence/.test(b.prazo || ''), b);
  await P.anda(400, 2, async () => { await P.and(a.id); await P.poll([a.id]); });
  const e = P.vence();
  conf('5 h na fila: 1 aviso, motivo "a tela está com outra tarefa"', e.length === 1 && /a tela está com outra tarefa \("Editar a planilha A/.test(e[0].texto) && !/deslig|sem sinal/.test(e[0].texto), e);
  await P.fim(a.id); const x = (await P.poll()).concat(await P.poll()); const t = await P.t(b.id);
  conf('a tela livrou: B vai para o PC (antes: erro "PC desligado")', x.some(y => y.id === b.id) && t.estado === 'fila', { x: x.length, t });
}
console.log('4. Recebida, esperou a memória, conector reiniciou depois de 6 h');
{
  const P = await novo(); await P.poll();
  const a = await P.T('Transcrever a gravação da Loja A'); await P.poll();
  await P.anda(380, 2, () => P.poll([a.id], K, { ram_pct: 96, rodando: 1, livres: 1 }));
  const m = P.av.filter(z => /memória/.test(z.texto));   // com a peça da fila da memória, quem avisa é ela
  conf('horas parada: 1 aviso, com o motivo certo (memória em 96%)', m.length === 1 && /96%/.test(m[0].texto) && !/deslig|sem sinal/.test(m[0].texto), P.av);
  let x = []; for (let i = 0; i < 4; i++) { off += 2 * MIN; await P.vigiar(Date.now()); x = x.concat(await P.poll(x.length ? [a.id] : [])); }
  conf('volta para a entrega, uma vez, em vez de vencer', x.filter(y => y.id === a.id).length === 1 && (await P.t(a.id)).estado === 'fila', { x, t: await P.t(a.id) });
}
console.log('5. Dez vencendo juntas (de tela e de arquivo, em 2 PCs, mandadas em 40 min)');
{
  const P = await novo(); const ids = [];
  for (let i = 0; i < 10; i++) { ids.push((await P.T('Organizar a pasta ' + i, { pc: i % 2 ? G : L, tela: i % 3 === 0 })).id); await P.anda(4, 4); }
  await P.anda(460);
  const v = P.vence(), l = await P.tarefas();
  conf('as 10 venceram', ids.every(id => l.find(t => t.id === id).estado === 'erro'), l.map(t => t.estado));
  conf('1 aviso perto e 1 ao vencer, não 10', v.length === 2 && /^10 tarefas vão vencer/.test(v[0].titulo) && /^10 tarefas venceram/.test(v[1].titulo), v.map(a => a.titulo));
  conf('cabe no celular (5 linhas e "mais 5")', v.every(a => /e mais 5/.test(a.texto) && a.texto.length < 900), v.map(a => a.texto.length));
}
console.log('6. De noite');
{
  const P = await novo(9); const a = await P.T('Exportar o catálogo da Loja A');   // 19h10, venceria 1h10
  await P.anda(225); const d = P.vence();                          // 22h55
  conf('vence 1h10: avisa às 22 h, com ele acordado', d.length === 1 && d[0].h === 22 && /vence 01h10 de 25\/12/.test(d[0].texto), d);
  await P.anda(480); conf('de 23 às 7 h: nenhum aviso, mas já venceu', P.vence().length === 1 && (await P.t(a.id)).estado === 'erro', P.vence());   // 6h55
  await P.anda(30); conf('às 7 h sai o de vencida', P.vence().length === 2 && P.vence()[1].h === 7, P.vence());
  const Q = await novo(11.9); const u = await Q.T('Pausar a campanha da Loja A', { urgente: true, cliente: 'nenhum', valor_atual: 'R$ 5,00', lido_em: '22h00', objetivo: 'site' });   // 22 h
  await Q.anda(420); conf('urgente avisa mesmo de noite', u.id && Q.vence().length === 2 && Q.vence().every(z => z.h >= 22 || z.h < 7), Q.vence());
}
console.log('7. Hora marcada, resposta dele e outros cuidados');
{
  const P = await novo(); await P.poll(); const a = await P.T('Subir o arquivo e esperar processar'); await P.poll(); await P.and(a.id); await P.fim(a.id);
  const l = await P.tarefas(), t = l.find(x => x.id === a.id); t.voltar = { vezes: 1, oque: 'processamento', em: Date.now() + 9 * H, desde: Date.now() }; t.sessao = 'sessao-12345678'; await P.gravarTarefas(l);
  await P.anda(535); conf('volta marcada para daqui a 9 h (PC desligado) não vence antes da hora', (await P.t(a.id)).estado === 'feita' && P.vence().length === 0, await P.t(a.id));
  await P.anda(20); const n = await P.t(a.id); await P.anda(300);
  conf('na hora sai, e as 6 h contam da hora marcada', n.estado === 'fila' && (await P.t(a.id)).estado === 'fila', n);
  await P.anda(90); conf('vencida com entrega de antes: volta a "feita", sem aviso de vencida', (await P.t(a.id)).estado === 'feita' && !P.vence().some(z => /venceu/.test(z.titulo)), await P.t(a.id));
}
{
  const P = await novo(); await P.poll(); const a = await P.T('Montar a prévia da Loja A'); await P.poll();
  await P.rota(req({ id: a.id, estado: 'pergunta', resposta: 'Qual verba uso? 1) A 2) B', sessao: 'sessao-12345678' }, K), '/pc/resultado', U);
  await P.anda(600); conf('pergunta nunca vence por aqui', (await P.t(a.id)).estado === 'pergunta' && P.vence().length === 0, await P.t(a.id));
}
{
  const P = await novo(); const a = await P.T('Separar as fotos da Loja A'); await P.anda(320); P.av.length = 0; P.cai = true; await P.anda(60); P.cai = false; await P.anda(15);
  conf('celular fora do ar na hora: o aviso de vencida sai depois', P.vence().length === 1 && /venceu/.test(P.vence()[0].titulo) && !!a.id, P.vence());
}
{
  const P = await novo(); await P.ferramenta('ajustar_pc', { pc: G, dele: false }, U); const a = await P.T('Listar a pasta', { pc: G }); await P.anda(480);
  conf('PC de outra pessoa: vence, sem tocar o celular dele', (await P.t(a.id)).estado === 'erro' && P.vence().length === 0, P.vence());
}
{
  const P = await novo(); const a = await P.T('Listar a pasta'); await P.ferramenta('cancelar_tarefa_pc', { id: a.id }, U); await P.anda(480);
  conf('cancelada não vence nem avisa', (await P.t(a.id)).estado === 'cancelada' && P.vence().length === 0, P.vence());
}
{
  const P = await novo(); const a = await P.T('Publicar o rascunho da Loja A'); off += 7 * H; const x = (await P.poll()).concat(await P.poll()); const t = await P.t(a.id);
  conf('vigia parado e PC 7 h fora: vence ao ligar, não sai fora de hora', x.length === 0 && t.estado === 'erro' && /sem sinal/.test(t.resposta), { x, t });
  await P.anda(10); conf('e o aviso sai quando o vigia volta', P.vence().length === 1, P.vence());
}
{
  const P = await novo(); await P.poll(); const a = await P.T('Editar a planilha A no programa', { tela: true }); await P.poll(); await P.and(a.id);
  const b = await P.T('Conferir o programa B', { tela: true });
  for (let i = 0; i < 190; i++) { off += 2 * MIN; await P.and(a.id); await P.poll([a.id]); }
  await P.fim(a.id); await P.poll(); const t = await P.t(b.id);
  conf('vigia parado, PC ligado, esperou a tela: nunca culpa o PC desligado', !/deslig|sem sinal/.test(t.resposta || '') && (t.estado !== 'erro' || /esperou a vez na tela por 6 h/.test(t.resposta)), t);
}
{
  const P = await novo(); await P.poll(); let n = 0;                 // dia normal: 12 h com 12 tarefas curtas
  for (let i = 0; i < 12; i++) { const a = await P.T('Listar a pasta ' + i); await P.poll(); await P.and(a.id); await P.fim(a.id); await P.anda(60, 5, () => P.poll()); if ((await P.t(a.id)).estado === 'feita') n++; }
  conf('dia normal: nenhum aviso novo', n === 12 && P.vence().length === 0, P.vence());
}
{
  DES(false); const P = await novo(); const a = await P.T('Listar a pasta'); await P.anda(480); const t = await P.t(a.id); await P.poll(); DES(true);
  conf('desligado: volta ao de antes', t.estado === 'fila' && P.vence().length === 0 && /mais de 6 horas/.test((await P.t(a.id)).resposta) && M.INTERR_SIM.includes('VENCE.ligado'), await P.t(a.id));
}
console.log('\n' + ok + ' de ' + total + ' certos');
process.exit(ok === total ? 0 : 1);

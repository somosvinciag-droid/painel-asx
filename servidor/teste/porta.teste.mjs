// Porta de entrada: quem pode chamar o quê, e o que acontece com pedido torto. Tudo com armazenamento falso e dado
// inventado, sem rede (este repositório é público). Rodar: node servidor/teste/porta.teste.mjs
import worker, { Central } from '../src/index.js';
import { gzipSync } from 'node:zlib';
import v8 from 'node:v8';
const PORTA = (await import('../src/porta.js').catch(() => ({}))).PORTA || {};   // na base o arquivo não existe
const rst = globalThis.setTimeout; globalThis.setTimeout = (f, ms) => rst(f, Math.max(1, ms / 40));   // espera de 20 s = 0,5 s
const dorme = ms => new Promise(r => rst(r, ms));
let ok = 0, ruim = 0;
const conf = (n, c, d) => { c ? ok++ : ruim++; console.log((c ? '  OK   ' : '  FALHOU ') + n + (c ? '' : '  ' + String(JSON.stringify(d)).slice(0, 260))); };
let fora = [];
globalThis.fetch = async (u, o) => { fora.push([String(u), String((o && o.body) || '')]); return new Response(JSON.stringify({ content: [{ type: 'text', text: 'oi' }] })); };

function novo() {
  const cofres = new Map();
  const arm = () => {
    const m = new Map();
    return { m, async get(k) { return Array.isArray(k) ? new Map(k.filter(x => m.has(x)).map(x => [x, structuredClone(m.get(x))])) : structuredClone(m.get(k)); },
      async put(k, v) { for (const [a, b] of Object.entries(typeof k === 'object' ? k : { [k]: v })) { if (v8.serialize(b).length > 2097152) throw new Error('grande demais para guardar: ' + a); m.set(a, structuredClone(b)); } },
      async delete(k) { (Array.isArray(k) ? k : [k]).forEach(x => m.delete(x)); }, async setAlarm() {}, async deleteAlarm() {} };
  };
  const env = { ANTHROPIC_API_KEY: 'FALSA-123', ATLAS_MCP_URL: 'https://falso.exemplo/mcp' };
  env.CENTRAL = { idFromName: n => n, get: n => { if (!cofres.has(n)) cofres.set(n, new Central({ storage: arm(), waitUntil() {} }, env)); return cofres.get(n); } };
  const post = async (p, b, h = {}) => {
    const r = await worker.fetch(new Request('https://teste.exemplo' + p, { method: 'POST', headers: h, body: typeof b === 'string' || ArrayBuffer.isView(b) || b instanceof ReadableStream ? b : JSON.stringify(b), duplex: 'half' }), env);
    const t = await r.text(); let o = null; try { o = JSON.parse(t); } catch (e) { /* texto */ }
    return { st: r.status, o, t };
  };
  const S = { cofres, env, post, m: n => env.CENTRAL.get(n).ctx.storage.m };
  S.pc = (r, b, k, h) => post('/pc/' + r, b, { ...(k === undefined ? {} : { Authorization: 'Bearer ' + k }), ...h });
  S.reg = async (chave, nome, ip) => (await post('/pc/registrar', { chave, nome }, ip ? { 'CF-Connecting-IP': ip } : {})).o;
  S.F = async (name, args) => JSON.parse((await post('/mcp/' + TK, { jsonrpc: '2.0', id: 1, method: 'tools/call', params: { name, arguments: args } })).o.result.content[0].text);
  S.ligar = async (k, nome, apelido) => S.F('ligar_pc', { codigo: (await S.reg(k, nome)).codigo, apelido });
  S.html = async l => (await worker.fetch(new Request('https://teste.exemplo' + l), env)).text();
  return S;
}
const TK = 't'.repeat(32), APP = 'a'.repeat(40), K1 = 'k'.repeat(40), K2 = 'z'.repeat(40), K3 = 'n'.repeat(40), E = 'e'.repeat(40);
const dono = async S => { await S.post('/app/registrar', { chave: APP, mcp: TK }); await S.ligar(K1, 'NOTE-A', 'PC A'); await S.ligar(K2, 'MESA-B', 'PC B'); return S; };
// Manda "mb" megabytes aos poucos e conta quanto o servidor chegou a puxar.
function torneira(mb) {
  const c = { lido: 0 }, bloco = new Uint8Array(65536).fill(120);
  c.fluxo = new ReadableStream({ pull(x) { if (c.lido >= mb * 1e6) return x.close(); c.lido += bloco.length; x.enqueue(bloco); } }, { highWaterMark: 0 });
  return c;
}

{ // 1 estranho nas vagas /d/<nome>
  const S = novo(), H = { Authorization: 'Bearer ' + E };
  let r = await S.post('/d/qualquer1/app/registrar', { chave: E, mcp: 'm'.repeat(30) });
  conf('estranho não abre cofre novo em /d/<qualquer nome>', r.st === 404 && !S.m('qualquer1').size, r);
  fora = []; r = await S.post('/d/qualquer1/app/jarvis', { pergunta: 'quantos leads?' }, H);
  conf('estranho não conversa com a chave paga do Claude', !fora.length && r.st !== 200, [r, fora]);
  r = await S.post('/d/qualquer1/app/backup', 'x'.repeat(1e6), H);
  conf('estranho não guarda arquivo no servidor dele', r.st !== 200 && !S.m('qualquer1').size, r.st);
  r = await S.post('/d/redmi/app/registrar', { chave: E, mcp: 'm'.repeat(30) });
  const r2 = await S.post('/d/redmi/app/relatorio', { estado: { bateria: 50 } }, H);
  conf('a vaga do celular robô (redmi) continua funcionando', r.st === 200 && r2.st === 200, [r, r2]);
  fora = []; r = await S.post('/d/redmi/app/jarvis', { pergunta: 'oi' }, H);
  conf('o Jarvis pago só atende a central do carro', !fora.length && r.st !== 200, r);
  S.m('outra').set('appHash', S.m('redmi').get('appHash'));
  r = await S.post('/d/outra/app/relatorio', { estado: {} }, H);
  conf('vaga de outro nome que já estava ligada continua valendo (nada para ligar de novo)', r.st === 200, r);
  await S.post('/app/registrar', { chave: APP, mcp: TK });
  fora = []; r = await S.post('/app/jarvis', { pergunta: 'oi' }, { Authorization: 'Bearer ' + APP });
  conf('o Jarvis do carro continua respondendo', r.st === 200 && fora.length === 1, r);
}
{ // 2 tamanho antes da chave
  const S = await dono(novo());
  for (const p of ['/pc/registrar', '/app/registrar', '/app/recuperar', '/d/redmi/app/registrar']) {
    const c = torneira(10), r = await S.post(p, c.fluxo);
    conf('10 MB sem chave em ' + p + ': recusa sem ler tudo (413)', r.st === 413 && c.lido < 5e5, { st: r.st, lido: c.lido });
  }
  let c = torneira(10), r = await S.pc('resultado', c.fluxo, E);
  conf('10 MB com chave errada: 403 sem ler o corpo', r.st === 403 && c.lido < 2e5, { st: r.st, lido: c.lido });
  c = torneira(40); r = await S.pc('resultado', c.fluxo, K1);
  conf('40 MB com chave certa: 413, parou no teto', r.st === 413 && c.lido < 26e6, { st: r.st, lido: c.lido });
  c = torneira(40); r = await S.post('/mcp/' + TK, c.fluxo);
  conf('40 MB no link do conector: 413', r.st === 413 && c.lido < 26e6, { st: r.st, lido: c.lido });
}
{ // 3 gzip que incha
  const S = await dono(novo()), H = { Authorization: 'Bearer ' + APP, 'Content-Encoding': 'gzip' }, z = gzipSync(Buffer.alloc(200e6, 32));
  const antes = process.memoryUsage().rss, r = await S.post('/app/relatorio', z, H), subiu = Math.round((process.memoryUsage().rss - antes) / 1e6);
  conf('gzip de ' + Math.round(z.length / 1024) + ' KB que vira 200 MB: para no teto (413)', r.st === 413, { r, subiu });
  console.log('         memória a mais no pedido: ' + subiu + ' MB');
  const n = await S.post('/app/relatorio', gzipSync(JSON.stringify({ estado: { versao: 23 }, linhas: ['oi'] })), H);
  const b = await S.post('/app/backup', gzipSync(JSON.stringify({ viagens: 'ã'.repeat(5.9e6) })), H);
  conf('relatório e backup de 6 milhões de letras comprimidos continuam entrando', n.st === 200 && b.st === 200 && S.m('asx').get('estado').versao === 23, [n, b]);
}
{ // 4 código de 6 dígitos
  const S = await dono(novo());
  let c = await S.reg(K3, 'NOVO-C', '198.51.100.7');
  for (let i = 0; i < 30; i++) await S.reg(('x' + i).padEnd(40, 'y'), 'estranho' + i, '203.0.113.9');
  let r = await S.F('ligar_pc', { codigo: c.codigo, apelido: 'PC C' });
  conf('30 pedidos de um estranho não tiram o código que está na tela dele', r.ok, r);
  const S2 = await dono(novo()); c = await S2.reg(K3, 'NOVO-C', '198.51.100.7');
  for (let i = 0; i < 30; i++) await S2.reg(('x' + i).padEnd(40, 'y'), 'estranho', '2001:db8:1:' + i.toString(16) + '::5');
  r = await S2.F('ligar_pc', { codigo: c.codigo, apelido: 'PC C' });
  conf('o mesmo com 30 endereços IPv6 da mesma ligação', r.ok, r);
  for (let i = 0; i < 90; i++) await S2.reg(('w' + i).padEnd(40, 'y'), 'estranho', '192.0.2.' + i);
  conf('a fila de códigos não cresce sem fim (até 40)', S2.m('asx').get('pcPendentes').length <= 40);
  conf('o endereço não fica guardado, só o resumo dele', !JSON.stringify(S2.m('asx').get('pcPendentes')).includes('192.0.2.'));
  const S3 = await dono(novo()); c = await S3.reg(K3, 'NOVO-C');
  const errado = c.codigo === '000000' ? '000001' : '000000';
  for (let i = 0; i < 5; i++) await S3.F('ligar_pc', { codigo: errado });
  r = await S3.F('ligar_pc', { codigo: c.codigo });
  conf('5 códigos errados: o código certo já não vale (limite de tentativas)', !!r.erro, r);
  const S4 = await dono(novo()); c = await S4.reg(K3, 'NOVO-C');
  const reg = S4.m('asx').get('pcPendentes'); reg[0].criado -= 16 * 60e3;
  r = await S4.F('ligar_pc', { codigo: c.codigo });
  conf('código de 16 minutos atrás não vale (validade)', !!r.erro, r);
}
{ // 5 chave velha no meio da espera
  const T = (S, x) => S.F('tarefa_no_pc', { texto: 'Liste a pasta ' + x, tela: false, pc: 'PC A', sem_contra: true, sem_insistir: true });
  const S = await dono(novo());
  const velha = S.pc('pedidos', { nome: 'NOTE-A' }, K1); await dorme(60);
  const c = await S.reg(K3, 'NOTE-A');
  let r = await S.F('ligar_pc', { codigo: c.codigo, trocar: true });
  const manda = T(S, 'um');
  const v = await velha;
  conf('chave trocada: a espera aberta com a chave velha não recebe tarefa nova', r.ok && v.st === 403 && !(v.o.tarefas || []).length, v);
  const n = await S.pc('pedidos', { nome: 'NOTE-A' }, K3);
  conf('a tarefa chega em quem tem a chave nova', (n.o.tarefas || []).length === 1, n);
  await manda;
  const S2 = await dono(novo()), espera = S2.pc('pedidos', {}, K1); await dorme(60);
  await S2.F('ajustar_pc', { pc: 'PC A', esquecer: true });
  const e = await espera, d = await S2.pc('pedidos', {}, K1);
  conf('PC esquecido: a espera fecha com 403 e a chave dele não vale mais', e.st === 403 && d.st === 403, [e, d]);
  const S3 = await dono(novo()), p = S3.pc('pedidos', { nome: 'NOTE-A' }, K1); await dorme(60);
  const m = T(S3, 'dois'), q = await p; await m;
  conf('PC normal na espera continua recebendo na hora', q.st === 200 && q.o.tarefas.length === 1, q);
}
{ // 6 o que já estava certo e tem de continuar
  const S = await dono(novo());
  conf('sem chave, chave vazia e chave errada: 403', (await S.pc('pedidos', {})).st === 403 && (await S.pc('pedidos', {}, '')).st === 403 && (await S.pc('pedidos', {}, E)).st === 403);
  const mau = '<img src=x onerror=alert(1)>', p = S.pc('pedidos', {}, K1);
  const t = await S.F('tarefa_no_pc', { texto: 'Liste ' + mau, tela: false, pc: 'PC A', sem_contra: true }); await p;
  const a = await S.pc('andamento', { id: t.id, linha: 'x' }, K2), b = await S.pc('resultado', { id: t.id, resposta: 'x' }, K2);
  conf('id de tarefa de outro PC: 404 e nada muda', a.st === 404 && b.st === 404 && S.m('asx').get('pcTarefas')[0].estado === 'fila', [a, b]);
  const e = await S.F('estado_pc', {}), l = JSON.stringify(e).match(/\/painel\/[0-9a-f]{32}/)[0];
  await S.pc('pedidos', { nome: mau, versao: mau, rodando: mau, livres: mau, ids: [t.id] }, K1);
  await S.pc('andamento', { id: t.id, linha: mau, disco_gb: mau }, K1);
  const h1 = await S.html(l);
  await S.pc('resultado', { id: t.id, estado: 'pergunta', resposta: mau + ' Posso? 1) Sim 2) ' + mau, gasto: { custo: mau, tokens: mau } }, K1);
  const h2 = await S.html(l);
  conf('HTML no pedido, no andamento e na pergunta: o painel mostra como texto', h1.includes('&lt;img') && !h1.includes('<img') && !h2.includes('<img') && h2.includes('&lt;img'));
  conf('link do painel errado: 404', (await S.html('/painel/' + '0'.repeat(32))) === 'Não encontrado');
  const x = await S.pc('resultado', { id: t.id, estado: 7, resposta: Array(100000).fill('x'), gasto: [1], figuras: Array(100000).fill({ dados: 1 }) }, K1);
  conf('lista de 100 mil itens e tipo errado: aceita cortado', x.st === 200 && S.m('asx').get('pcTarefas')[0].resposta.length <= 20000, x);
  const y = await S.pc('resultado', { id: t.id, resposta: 'x'.repeat(10e6) }, K1);
  conf('resultado de 10 MB do PC certo continua entrando (cortado), sem ficar reenviando', y.st === 200, y);
  const q = await S.pc('resultado', '{ruim', K1);
  conf('JSON quebrado não derruba nem mexe em tarefa', q.st === 404, q);
}
if (PORTA.ligado) { // 7 desligar
  const S = await dono(novo());
  await S.F('ajustar_pc', { interruptor: 'PORTA.ligado', valor: false });
  let r = await S.post('/pc/registrar', { chave: K1, nome: 'x'.repeat(1e6) });
  conf('PORTA.ligado = false: tamanho volta a ser como antes', r.st === 200, r);
  r = await S.post('/d/qualquer9/app/registrar', { chave: E, mcp: 'm'.repeat(30) });
  conf('mesmo desligado, vaga de estranho continua fechada', r.st === 404, r);
  await S.F('ajustar_pc', { interruptor: 'PORTA.ligado', voltar: true });
  conf('voltou ao padrão', PORTA.ligado === true);
}
console.log(`${ok} de ${ok + ruim} certos (${Math.round(100 * ok / (ok + ruim))}%)`);
process.exit(ruim ? 1 : 0);

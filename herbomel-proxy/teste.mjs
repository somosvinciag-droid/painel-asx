// Testes do repasse (sem internet): node herbomel-proxy/teste.mjs
import { tratar } from './src/index.js';
let ok = 0, total = 0, ultimo = null;
const conf = (n, c, d) => { total++; if (c) ok++; console.log((c ? '  CERTO  ' : '  ERRADO ') + n + (c ? '' : '  ' + JSON.stringify(d))); };
const falso = async (u, op) => { ultimo = { u, op }; const h = new Headers({ 'Content-Type': 'application/json' });
  if (u.endsWith('/app/api/entrar')) h.append('Set-Cookie', 'atlas_sessao=abc; Path=/; HttpOnly; Secure; SameSite=Strict; Max-Age=100');
  return new Response('{"ok":true}', { status: 200, headers: h }); };
const B = 'https://painel-herbomel.exemplo.workers.dev';
const pede = (p, op) => tratar(new Request(B + p, op), falso);
let r = await pede('/'); conf('raiz abre o app com a marca Herbomel', r.status === 200 && ultimo.u === 'https://atlas-recupera.pages.dev/app?marca=herbomel', ultimo.u);
r = await pede('/app'); conf('/app também com a marca Herbomel', ultimo.u.endsWith('/app?marca=herbomel'));
r = await pede('/app/api/entrar', { method: 'POST', headers: { 'Content-Type': 'application/json', 'X-Atlas': '1' }, body: '{"usuario":"marco"}' });
conf('login passa (POST, X-Atlas e corpo)', ultimo.op.method === 'POST' && ultimo.op.headers.get('x-atlas') === '1' && new TextDecoder().decode(ultimo.op.body) === '{"usuario":"marco"}');
conf('cookie da sessão volta para o navegador (deste endereço)', /atlas_sessao=abc/.test(r.headers.get('set-cookie') || '') && !/domain=/i.test(r.headers.get('set-cookie')));
r = await pede('/app/api/eu', { headers: { Cookie: 'atlas_sessao=abc' } }); conf('cookie vai junto para o app', ultimo.op.headers.get('cookie') === 'atlas_sessao=abc');
for (const p of ['/app/api/perguntar', '/app/api/conversas', '/app/api/conversa', '/app/api/senha', '/app/api/sair', '/app/manifest-herbomel.webmanifest', '/app/icone-herbomel-192.png', '/app/sw.js']) {
  ultimo = null; r = await pede(p); conf('liberado: ' + p, r.status === 200 && ultimo);
}
for (const p of ['/monitor', '/monitor/dados', '/mcp/abcdefabcdefabcdefabcdefabcdef', '/painel', '/sync', '/tentativas', '/meta-teste', '/enviar', '/consultor', '/parcial',
  '/app/api/resumo', '/app/api/atividade', '/app/api/usuarios', '/app/api/modelos', '/app/api/conector', '/app/api/mudanca', '/app/api/criativo', '/app/instalar', '/app/manifest.webmanifest', '/health', '/publico/x.jpg', '/app/../monitor', '/APP/API/RESUMO']) {
  ultimo = null; r = await pede(p); conf('bloqueado aqui (404, nem chega ao app): ' + p, r.status === 404 && ultimo === null, { st: r.status, u: ultimo && ultimo.u });
}
r = await pede('/app/api/eu', { method: 'PUT' }); conf('método estranho recusado', r.status === 405);
console.log('\nRepasse Herbomel: ' + ok + ' de ' + total + ' certos'); process.exit(ok === total ? 0 : 1);

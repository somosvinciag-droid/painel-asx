// Painel Herbomel — endereço próprio (sem "Atlas") para os convidados da Herbomel (marco, eduardo).
// É só um repasse (proxy) para o app que já existe; o endereço na barra continua o deste Worker.
// Só passam as rotas do chat do convidado; o resto (painel, monitor, conector, formulário, admin) dá 404 aqui.
// Quem decide o que cada usuário pode ver continua sendo o servidor do app (o convidado recebe 403 nos dados).

const ORIGEM = 'https://atlas-recupera.pages.dev';

const API_LIBERADA = ['eu', 'entrar', 'sair', 'ver', 'conversas', 'conversa', 'perguntar', 'senha'];
const ARQUIVOS = ['/app/manifest-herbomel.webmanifest', '/app/icone-herbomel.svg', '/app/icone-herbomel-180.png',
  '/app/icone-herbomel-192.png', '/app/icone-herbomel-512.png', '/app/sw.js'];

function rotaLiberada(caminho) {
  if (caminho === '/' || caminho === '/app') return 'pagina';
  if (ARQUIVOS.includes(caminho)) return 'arquivo';
  const m = caminho.match(/^\/app\/api\/([a-z]+)$/);
  if (m && API_LIBERADA.includes(m[1])) return 'api';
  return null;
}

export async function tratar(request, buscar = fetch) {
  const url = new URL(request.url);
  const caminho = url.pathname.replace(/\/+$/, '') || '/';
  const tipo = rotaLiberada(caminho);
  if (!tipo) return new Response('Não encontrado', { status: 404, headers: { 'Content-Type': 'text/plain; charset=utf-8', 'X-Robots-Tag': 'noindex' } });
  if (!['GET', 'HEAD', 'POST'].includes(request.method)) return new Response('Método não permitido', { status: 405 });

  // A página sempre com a marca Herbomel (a raiz também abre o app).
  let destino;
  if (tipo === 'pagina') destino = ORIGEM + '/app?marca=herbomel';
  else destino = ORIGEM + caminho + url.search;

  const h = new Headers();
  for (const k of ['cookie', 'content-type', 'x-atlas', 'user-agent', 'accept', 'accept-language']) {
    const v = request.headers.get(k);
    if (v) h.set(k, v);
  }
  const corpo = request.method === 'POST' ? await request.arrayBuffer() : undefined;
  const r = await buscar(destino, { method: request.method, headers: h, body: corpo, redirect: 'manual' });

  const out = new Headers();
  for (const [k, v] of r.headers) {
    const kl = k.toLowerCase();
    if (['set-cookie', 'content-length', 'content-encoding', 'transfer-encoding', 'location'].includes(kl)) continue;
    out.append(k, v);
  }
  // O cookie da sessão fica preso a ESTE endereço (sem Domain), como já vem do app.
  const cookies = typeof r.headers.getSetCookie === 'function' ? r.headers.getSetCookie() : (r.headers.get('set-cookie') ? [r.headers.get('set-cookie')] : []);
  for (const c of cookies) out.append('Set-Cookie', c.replace(/;\s*Domain=[^;]*/i, ''));
  out.set('X-Robots-Tag', 'noindex');
  if (r.status >= 300 && r.status < 400) return new Response('Não encontrado', { status: 404 });
  return new Response(request.method === 'HEAD' ? null : r.body, { status: r.status, headers: out });
}

export default { fetch: (request) => tratar(request) };

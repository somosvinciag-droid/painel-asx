// A volta "terminou?" não apaga a entrega (24/12), com armazenamento falso. Rodar: node servidor/teste/volta_junta.teste.mjs
// Textos inventados: este repositório é público.
import * as M from '../src/pc.js';
import * as E from '../src/esteira.js';
import { IDEIAS } from '../src/ideias.js';
import { TRAVA as TRAVA_VALOR } from '../src/trava.js'; TRAVA_VALOR.BARRA = false;   // 27/12: a trava do valor (vale desde 26/12 15h) tem teste próprio (trava.teste.mjs); aqui ela só avisa
const { juntarVolta } = await import('../src/volta_junta.js').catch(() => ({ juntarVolta: (a, n) => n }));   // na base não existe: os casos falham
IDEIAS.ligado = false;
const rst = globalThis.setTimeout; globalThis.setTimeout = (f, ms) => rst(f, Math.max(1, ms / 1000));
const enc = new TextEncoder();
const sha256 = async s => Buffer.from(await crypto.subtle.digest('SHA-256', enc.encode(s))).toString('hex');
const U = { json: (o, st = 200) => ({ st, o }), sha256, iguais: (a, b) => a === b };
const req = (body, chave) => ({ url: 'https://teste.exemplo/x', json: async () => body, headers: { get: () => chave ? 'Bearer ' + chave : '' } });
const K = 'a'.repeat(40), L = 'PC do Leonardo', S = 'sessao-12345678';
let total = 0, ok = 0;
const conf = (n, c, d) => { total++; if (c) ok++; else console.log('  ERRADO ' + n + '  ' + JSON.stringify(d)); };
async function novo() {
  const m = new Map(), av = [];
  const s = { async get(k) { return structuredClone(m.get(k)); },
    async put(k, v) { if (typeof k === 'object') { for (const [a, b] of Object.entries(k)) m.set(a, structuredClone(b)); } else m.set(k, structuredClone(v)); },
    async delete(k) { (Array.isArray(k) ? k : [k]).forEach(x => m.delete(x)); } };
  const P = new M.ParteDoPC({ ctx: { storage: s }, avisarCelular: async (texto, titulo) => { av.push(titulo); } });
  P.av = av; P.st = s;
  const r = await P.rota(req({ chave: K, nome: 'Leonardo' }), '/pc/registrar', U);
  await P.ferramenta('ligar_pc', { codigo: r.o.codigo, apelido: L }, U);
  await P.ferramenta('ficha_cliente', { cliente: 'Padaria Azul', campos: { site: 'padariaazul.exemplo' } }, U).catch(() => {});
  P.poll = async () => (await P.rota(req({ versao: 'agente 1.13.8', nome: 'Leonardo', rodando: 0, livres: 9 }, K), '/pc/pedidos', U)).o.tarefas;
  P.T = a => P.ferramenta('tarefa_no_pc', { pc: L, ...a }, U);
  P.ver = (id, completo) => P.ferramenta('ver_tarefa_pc', { id, esperar: false, completo }, U);
  P.fim = (id, resposta, estado = 'feita', x = {}) => P.rota(req({ id, estado, resposta, sessao: S, ...x }, K), '/pc/resultado', U);
  P.t = async id => (await P.tarefas()).find(x => x.id === id);
  await P.poll();
  return P;
}

const TIT = E.TITULO_ANTES, vezes = (x, y) => String(x).split(y).length - 1;
// Entrega "aguardando" e depois as voltas, uma por uma. Print cobrado é respondido.
async function caso(texto, tela, entrega, voltas, x = {}, xv = {}) {
  const P = await novo(), a = await P.T({ texto, tela, revisar: false });
  await P.poll(); await P.fim(a.id, entrega, 'feita', x);
  const rs = [];
  for (const [i, v] of voltas.entries()) {
    const [resp, est] = Array.isArray(v) ? v : [v, 'feita'];
    await P.voltarAgora(Date.now() + (i + 1) * 65 * 60e3); await P.poll();
    let r = (await P.fim(a.id, resp, est, xv)).o; rs.push(r);
    if (r.pedindo_print) { await P.poll(); r = (await P.fim(a.id, 'Print salvo em ativo.png')).o; }
  }
  return { P, id: a.id, t: await P.t(a.id), rs };
}
const ANUNCIO = 'Criei o anúncio. Conjunto Minas 25 a 55 anos, R$ 30,00 por dia, texto "Queijo da serra", id 1203344556. Print em anuncio.png. Agora está em análise.';
const VIDEO = 'Vídeo final: queijo_v3.mp4, 32 s, 1080x1920, 48 MB, pasta Loja > Prontos. O upload está em 40%, ainda enviando.';
const PV = 'Suba o vídeo final na pasta do Drive e me mande o resumo', PA = 'Crie o anúncio novo da loja no Meta com o vídeo da pasta';

{ const { t, rs } = await caso(PA, true, ANUNCIO, ['A análise terminou: o anúncio está ativo.'], { arquivos: ['anuncio.png'] }, { arquivos: [] });
  conf('1 anúncio: novidade em cima, entrega embaixo', t.estado === 'feita' && t.resposta.startsWith('A análise terminou') && t.resposta.includes(TIT + '\nCriei o anúncio.') && t.resposta.includes('1203344556') && t.resposta.includes('R$ 30,00'), t.resposta);
  conf('1 o texto velho "em análise" não marca outra volta', !t.voltar && !rs[0].voltar, t.voltar);
  conf('1 o print do resultado final segue cobrado (o de antes não serve de prova)', rs[0].pedindo_print === true, rs);
  conf('1 o arquivo da 1ª entrega continua na lista', (t.arquivos || []).includes('anuncio.png'), t.arquivos); }
{ const { t, P, id } = await caso(PV, false, VIDEO, ['O upload terminou.']);
  const v = await P.ver(id);
  conf('2 vídeo: entrega guardada e à vista sem pedir "completo"', t.resposta.startsWith('O upload terminou.') && v.resposta.includes('queijo_v3.mp4') && v.resposta.includes('1080x1920'), v.resposta); }
{ const { t } = await caso(PV, false, VIDEO, [VIDEO.replace('O upload está em 40%, ainda enviando.', 'O upload terminou.')]);
  conf('3 a volta repetiu tudo: não duplica', !t.resposta.includes(TIT) && vezes(t.resposta, 'queijo_v3.mp4') === 1, t.resposta); }
{ const { t, rs } = await caso(PV, false, VIDEO, ['Ainda aguardando o upload, está em 70%.', 'Continua: aguardando o upload, 95%.', 'O upload terminou.']);
  conf('4 três voltas: um título, uma entrega, sem as esperas do meio', t.estado === 'feita' && t.resposta.startsWith('O upload terminou.') && vezes(t.resposta, TIT) === 1 && vezes(t.resposta, 'queijo_v3.mp4') === 1 && !/70%|95%/.test(t.resposta), { r: t.resposta, rs }); }
{ const { t } = await caso(PV, false, VIDEO, ['Já subi também a capa_v3.png (900x1600). Aguardando o upload do vídeo.', 'O upload terminou.']);
  conf('5 novidade da 2ª volta não some na 3ª', t.resposta.includes('capa_v3.png') && t.resposta.includes('queijo_v3.mp4') && vezes(t.resposta, TIT) === 1 && t.resposta.indexOf('capa_v3') < t.resposta.indexOf('queijo_v3'), t.resposta); }
{ const { t } = await caso(PV, false, VIDEO, [['O navegador fechou no meio da conferência.', 'erro']]);
  conf('6 a volta deu erro: segue erro, com a entrega embaixo', t.estado === 'erro' && t.resposta.startsWith('O navegador fechou') && t.resposta.includes('queijo_v3.mp4'), { e: t.estado, r: t.resposta }); }
{ const { t, rs } = await caso(PA, true, ANUNCIO, ['Não encontrei o anúncio na lista.']);
  conf('7 negativa nova na volta: segue mandando tentar de novo ou conferir', rs[0].insistiu || rs[0].conferindo, rs); }
{ const { P, id, t: t0 } = await caso(PV, false, 'Vídeo final: queijo_v3.mp4, 32 s, 1080x1920, 48 MB, 25 fps. Para entrar pediram a senha do Drive; já estava salva. O upload está enviando, aguardando.', ['Não encontrei o arquivo na pasta.']);
  conf('8 palavra "senha" na entrega velha não segura a insistência de hoje', t0.estado === 'fila' || t0.estado === 'rodando', t0.estado);
  await P.poll(); await P.fim(id, 'Achei: estava em outra pasta, tudo certo.');
  const t = await P.t(id);
  conf('8 volta + tente de novo: um título só, entrega guardada', t.estado === 'feita' && vezes(t.resposta, TIT) === 1 && t.resposta.includes('queijo_v3.mp4'), t.resposta); }
{ const P = await novo(), a = await P.T({ texto: PV, tela: false, revisar: false }); await P.poll();
  await P.fim(a.id, 'Resumo pronto: resumo.txt com 14 linhas.');
  conf('9 sem volta: resposta igual à do PC', (await P.t(a.id)).resposta === 'Resumo pronto: resumo.txt com 14 linhas.'); }
// ---- a função sozinha
const j = juntarVolta;
conf('10 texto grande: novidade inteira, até 19000, avisando o corte', (r => r.length <= 19000 && r.startsWith('Terminou.') && r.includes('id 111222333') && /não coube/.test(r))(j('Criei a campanha id 111222333.\n' + 'linha de detalhe da campanha numero 7 \n'.repeat(700), 'Terminou.')));
conf('11 novidade que já enche tudo nunca é cortada', (n => j('Entrega id 999888777', n) === n)('nova palavra '.repeat(1500)));
conf('12 repetiu quase tudo e esqueceu uma linha: volta só ela', (r => vezes(r, 'Campanha Azul') === 1 && r.includes('Link: exemplo.com/abc123'))(
  j('Campanha Azul: 14 cliques\nCampanha Verde: 22 cliques\nCampanha Roxa: 31 cliques\nLink: exemplo.com/abc123', 'Aprovada.\nCampanha Azul: 14 cliques\nCampanha Verde: 22 cliques\nCampanha Roxa: 31 cliques')));
conf('13 mesmo número noutro lugar não conta como repetido', j('Cliques: 14', 'Aprovado às 14:10.\n\n\nTabela\nLinha a\nLinha b\nLinha c\nItem 14').includes('Cliques: 14'));
conf('14 feito + espera na mesma frase não é só espera', j('Criei o anúncio Festa Junina, em análise.', 'A análise terminou.').includes('Festa Junina'));
conf('15 só espera, sem nada feito: fica só a novidade', j('Aguardando a análise do Meta, 40%.', 'A análise terminou.') === 'A análise terminou.');
conf('16 COMO FIZ novo não é trocado pelo velho', E.lerComoFiz(j('Subi o arquivo_a1.mp4.\nCOMO FIZ: menu velho', 'Terminou.\nCOMO FIZ: menu novo')) === 'menu novo');
{ const i = Date.now(); j('x'.repeat(19000), 'y'.repeat(19000)); j('a.'.repeat(9500), 'b-'.repeat(9500)); j('1,'.repeat(9500), '1.'.repeat(9500)); j('aguardando \n'.repeat(1700), 'nada. '.repeat(3000)); j(Array.from({ length: 1700 }, (_, k) => 'item ' + k).join('\n'), Array.from({ length: 1700 }, (_, k) => 'item ' + (k + 1700)).join('\n'));
  conf('17 texto feio de 19 mil letras em menos de 2 s', Date.now() - i < 2000, Date.now() - i); }
{ E.CONSERTOS.NAO_PERDE = false; const { t } = await caso(PV, false, VIDEO, ['O upload terminou.']); E.CONSERTOS.NAO_PERDE = true;
  conf('18 desligado: igual a antes', t.resposta === 'O upload terminou.', t.resposta); }
console.log(ok + ' de ' + total + ' certas'); process.exit(ok === total ? 0 : 1);

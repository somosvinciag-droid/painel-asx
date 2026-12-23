// Testes da trava do valor atual (23/12), com armazenamento falso. Rodar: node servidor/teste/trava.teste.mjs
// Textos inventados: este repositório é público.
import * as M from '../src/pc.js';
import { TRAVA, oQueMuda, lerHora, conferirTrava } from '../src/trava.js';
import { IDEIAS } from '../src/ideias.js';
IDEIAS.ligado = false;
const rst = globalThis.setTimeout; globalThis.setTimeout = (f, ms) => rst(f, Math.max(1, ms / 1000));
const sha256 = async s => Buffer.from(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(s))).toString('hex');
const U = { json: (o, st = 200) => ({ st, o }), sha256, iguais: (a, b) => a === b };
const req = (body, chave) => ({ url: 'https://teste.exemplo/x', json: async () => body, headers: { get: () => chave ? 'Bearer ' + chave : '' } });
const K = 'a'.repeat(40), L = 'PC do Leonardo';
let total = 0, ok = 0;
const conf = (n, c, d) => { total++; if (c) ok++; console.log((c ? '  CERTO  ' : '  ERRADO ') + n + (c ? '' : '  ' + JSON.stringify(d))); };
async function novo() {
  const m = new Map();
  const s = {
    async get(k) { return structuredClone(m.get(k)); },
    async put(k, v) { if (typeof k === 'object') { for (const [a, b] of Object.entries(k)) m.set(a, structuredClone(b)); } else m.set(k, structuredClone(v)); },
    async delete(k) { (Array.isArray(k) ? k : [k]).forEach(x => m.delete(x)); }
  };
  const P = new M.ParteDoPC({ ctx: { storage: s }, avisarCelular: async () => {} });
  const r = await P.rota(req({ chave: K, nome: 'Leonardo' }), '/pc/registrar', U);
  await P.ferramenta('ligar_pc', { codigo: r.o.codigo, apelido: L }, U);
  P.poll = async () => (await P.rota(req({ abas: 0, versao: 'agente 1.13.2', nome: 'Leonardo', rodando: 0, livres: 9 }, K), '/pc/pedidos', U)).o.tarefas;
  P.T = a => P.ferramenta('tarefa_no_pc', { pc: L, tela: true, ...a }, U);
  await P.poll();
  return P;
}
// 1) o que é com a trava
const casos = [
  ['valor', 'No Google Ads, suba o lance máximo da campanha Pão Quente para R$ 2,00.'],
  ['valor', 'Mude só o orçamento diário para R$ 30,00 e salve. Nada mais muda.'],
  ['valor', 'Na campanha de rotas, orçamento diário de R$ 10,00 para R$ 30,00.'],
  ['valor', 'Aumentar a verba do conjunto Sul para 50 por dia'],
  ['valor', 'Troque o teto de CPC por R$ 3. Não mexa no texto.'],
  ['valor', 'Atualize a meta de custo por resultado para 25'],
  ['campanha', 'Crie uma campanha nova de tráfego para a Padaria Modelo'],
  ['campanha', 'Ligue o anúncio do bolo de fubá'],
  ['campanha', 'Subir a campanha nova no gerenciador com o orçamento combinado'],
  ['valor', 'Suba a verba da campanha Pão Quente para R$ 40'],
  ['campanha', 'Crie um anúncio responsivo de pesquisa novo. NÃO mude lance (fica o teto R$ 5), orçamento nem palavras-chave.'],
  [null, 'SÓ LEITURA. Liste as campanhas, o orçamento por dia e o custo de hoje. Não mude nada.'],
  [null, 'Leia o orçamento, o lance e o teto de CPC de cada campanha e diga a hora.'],
  [null, 'Leia os números.\nPROIBIDO: aumentar ou baixar orçamento, teto ou lance; ligar campanha pausada.'],
  [null, 'Outra tarefa está mexendo na verba da campanha (de R$ 10 para R$ 30). Só diga como está.'],
  [null, 'Copie as fotos da pasta Bolo para a pasta Natal'],
  [null, 'Mude o preço do kit para R$ 90 na loja'],
  [null, 'Escreva a legenda do post de Natal'],
  [null, 'Pause a campanha Pão Quente agora'],
  [null, 'Responda as avaliações sem mudar o orçamento de nada']
];
for (const [q, t] of casos) conf('1 ' + (q || 'livre') + ': ' + t.slice(0, 60).replace(/\n/g, ' '), oQueMuda(t) === q, oQueMuda(t));
// 2) hora
const A = Date.UTC(2026, 11, 23, 17, 30);   // 14h30 de Brasília
const min = x => { const v = lerHora(x, A); return v == null ? null : Math.round((A - v) / 60000); };
for (const [x, q] of [['14h10', 20], ['14:10', 20], ['23/12 14:10', 20], ['23/12/2026, 14:10', 20], ['2026-12-23T14:10', 20], ['2026-12-23T17:10:00Z', 20], ['22/12 14h30', 1440], ['14h', 30], ['agora há pouco', null], ['', null], ['99h99', null]])
  conf('2 hora "' + x + '"', min(x) === q, min(x));
// 3) campos
const PED = 'Suba o lance da campanha Pão Quente para R$ 2,00.', CERTO = { valor_atual: 'R$ 1,20', lido_em: '14h10', objetivo: 'mais rotas; cai no Perfil do Google' };
const antes = Date.UTC(2026, 11, 26, 17, 59), depois = Date.UTC(2026, 11, 26, 18, 1);
let r = conferirTrava({}, PED, { agora: A });
conf('3 sem nada: 3 faltas, só avisa', r.faltou.length === 3 && !r.barra && /Só aviso/.test(r.aviso), r);
r = conferirTrava(CERTO, PED, { agora: A });
conf('3 completo: conferida, e o PC lê antes de clicar', !r.faltou.length && /Conferida/.test(r.aviso) && /R\$ 1,20/.test(r.linha) && /ANTES e DEPOIS/.test(r.linha), r);
r = conferirTrava({ ...CERTO, lido_em: '12h' }, PED, { agora: A });
conf('3 leitura velha (150 min) é falta', r.faltou.length === 1 && /leitura nova/.test(r.faltou[0]), r);
r = conferirTrava({ ...CERTO, lido_em: '15h30' }, PED, { agora: A });
conf('3 hora no futuro é falta', r.faltou.length === 1 && /lido_em/.test(r.faltou[0]), r);
r = conferirTrava({}, PED + ' Hoje está R$ 1,20, lido às 14h10.\nObjetivo: mais rotas, cai no Perfil', { agora: A });
conf('3 escrito no próprio pedido também vale', !r.faltou.length, r);
conf('3 um minuto antes de 26/12 15h ainda só avisa', !conferirTrava({}, PED, { agora: antes }).barra);
r = conferirTrava({}, PED, { agora: depois });
conf('3 depois de 26/12 15h segura', r.barra && /Não mandei/.test(r.aviso), r);
conf('3 depois, completo: passa e manda parar se o valor for outro', (x => !x.barra && /NÃO mude: pare/.test(x.linha))(conferirTrava({ ...CERTO, lido_em: '26/12 14h50' }, PED, { agora: depois })));
conf('3 urgente nunca é segurado', !conferirTrava({}, PED, { agora: depois, urgente: true }).barra);
TRAVA.BARRA = false; conf('3 BARRA desligada: só avisa para sempre', !conferirTrava({}, PED, { agora: depois }).barra); TRAVA.BARRA = true;
TRAVA.ligado = false; conf('3 desligada: não faz nada', conferirTrava({}, PED, { agora: A }) === null); TRAVA.ligado = true;
// 4) no conector
const guarda = TRAVA.BARRA_DESDE;
{
  TRAVA.BARRA_DESDE = Date.now() + 3600e3;
  const P = await novo();
  let a = await P.T({ texto: PED }), it = (await P.poll()).find(x => x.id === a.id);
  conf('4 só avisando: a tarefa vai, a resposta avisa e o PC recebe a linha', a.id && /Só aviso/.test(a.trava) && it && /TRAVA DO VALOR/.test(it.texto), [a, it]);
  const g = await P.ferramenta('gasto_pc', {}, U);
  conf('4 fica contado no "o que melhorar"', /quanto está hoje/.test(JSON.stringify(g)) || (await P.s.get('pcProblemas')).some(x => x.tipo === 'sem_valor_atual'), g);
  a = await P.T({ texto: 'Leia o orçamento da campanha e diga a hora.' });
  conf('4 leitura não ganha nada', a.id && !a.trava, a);
}
{
  TRAVA.BARRA_DESDE = 0;
  const P = await novo();
  let a = await P.T({ texto: PED });
  conf('4 segurando: não manda, diz o que falta e nada entra na fila', /Não mandei \(trava/.test(a.erro) && !(await P.tarefas()).length, a);
  const h = new Date(Date.now() - 3 * 3600e3 - 5 * 60000).toISOString();
  a = await P.T({ texto: PED, ...CERTO, lido_em: h.slice(0, 16) });
  conf('4 com os 3 campos: vai', a.id && /Conferida/.test(a.trava), a);
  a = await P.T({ texto: 'Pause a campanha Pão Quente, está gastando à toa' });
  conf('4 pausar vai sem campo nenhum', a.id && !a.erro, a);
  await P.ferramenta('ajustar_pc', { interruptor: 'TRAVA.ligado', valor: false }, U);
  a = await P.T({ texto: PED });
  conf('4 desliga na hora pelo ajustar_pc', a.id && !a.trava, a);
  await P.ferramenta('ajustar_pc', { interruptor: 'TRAVA.ligado', valor: null }, U);
  a = await P.T({ texto: PED });
  conf('4 e volta a ligar', /Não mandei/.test(a.erro || ''), a);
}
TRAVA.BARRA_DESDE = guarda;
console.log('\n' + ok + '/' + total + ' certos');
process.exit(ok === total ? 0 : 1);

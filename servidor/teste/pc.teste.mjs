// Testes do conector do PC (servidor/src/pc.js) com um armazenamento falso. Rodar: node servidor/teste/pc.teste.mjs
import { ParteDoPC } from '../src/pc.js';
// 22/12: estes testes medem o que já existia; as ideias da noite têm o seu arquivo (ideias.teste.mjs). COM_IDEIAS=1 roda os dois juntos.
import { IDEIAS } from '../src/ideias.js';
import { TRAVA } from '../src/trava.js';
TRAVA.BARRA_DESDE = Infinity;   // o relógio destes testes anda dias para a frente; a data em que a trava segura é testada em trava.teste.mjs
if (!process.env.COM_IDEIAS) IDEIAS.ligado = false;
// 22/12: idem para os 3 consertos (consertos.teste.mjs). COM_CONSERTOS=1 roda com eles ligados.
import { CONSERTOS as C22 } from '../src/esteira.js';
import { REVISOR as R22 } from '../src/revisor.js';
const PADRAO22 = { ...C22 };
const consertos22 = liga => { Object.assign(C22, liga ? PADRAO22 : { CAMINHO: false, NAVEGADOR_MIN: 0, ARQUIVOS_MIN: 0, FILA: false, FALSA: false }); R22.UMA_VEZ = liga; };
if (!process.env.COM_CONSERTOS) consertos22(false);
import { TIPO as T24 } from '../src/tipo.js';
if (!process.env.COM_TIPO) Object.assign(T24, { OBJETIVO: false, PESADA: false, FAIXA: false });   // 24/12: tem o arquivo dele (tipo.teste.mjs)
let off = 0; const realNow = Date.now;
// 18/12 (25S): o relógio dos testes começa sempre às 10 h de Brasília de hoje (lembrete de pergunta depende da hora).
const BASE = (() => { const d = new Date(realNow()); d.setUTCHours(13, 0, 0, 0); return d.getTime() - realNow(); })();
Date.now = () => realNow() + BASE + off;
const rst = globalThis.setTimeout; globalThis.setTimeout = (f, ms) => rst(f, Math.max(1, ms / 1000));
const enc = new TextEncoder();
const sha256 = async s => Buffer.from(await crypto.subtle.digest('SHA-256', enc.encode(s))).toString('hex');
const iguais = (a, b) => a === b;
const json = (o, st = 200) => ({ st, o });
function novo() {
  const m = new Map();
  const s = {
    async get(k) { if (Array.isArray(k)) return new Map(k.map(x => [x, m.get(x)])); return structuredClone(m.get(k)); },
    async put(k, v) { if (typeof k === 'object') { for (const [a, b] of Object.entries(k)) m.set(a, structuredClone(b)); } else m.set(k, structuredClone(v)); },
    async delete(k) { (Array.isArray(k) ? k : [k]).forEach(x => m.delete(x)); }
  };
  return new ParteDoPC({ ctx: { storage: s }, avisarCelular: async () => {} });
}
const U = { json, sha256, iguais };
const req = (body, chave) => ({ json: async () => body, headers: { get: () => chave ? 'Bearer ' + chave : '' } });
const K1 = 'a'.repeat(40), K2 = 'b'.repeat(40), K3 = 'c'.repeat(40);
async function ligar(P, chave, nome, apelido, extra = {}) {
  const r = await P.rota(req({ chave, nome }), '/pc/registrar', U);
  return P.ferramenta('ligar_pc', { codigo: r.o.codigo, apelido, ...extra }, U);
}
const poll = (P, k, corpo = {}) => P.rota(req(corpo, k), '/pc/pedidos', U);
const F = (P, n, a) => P.ferramenta(n, a, U);
const T = (P, a) => F(P, 'tarefa_no_pc', a);
const res = (P, k, id, estado = 'feita') => P.rota(req({ id, estado, resposta: 'ok' }, k), '/pc/resultado', U);
const and = (P, k, id) => P.rota(req({ id, linha: 'x' }, k), '/pc/andamento', U);
const ids = r => r.o.tarefas.map(x => x.tipo + ':' + x.id);
const ver = async (P, id) => F(P, 'ver_tarefa_pc', { id, esperar: false });
let ok = 0, total = 0;
const conf = (nome, c, det) => { total++; if (c) ok++; console.log((c ? '  CERTO  ' : '  ERRADO ') + nome + (c ? '' : '  ' + JSON.stringify(det))); };
async function setup() { const P = novo(); await ligar(P, K1, 'Leonardo', 'PC do Leonardo'); await ligar(P, K2, 'DESKTOP-UU83OER', 'PC Gabriela'); return P; }
const L = 'PC do Leonardo', G = 'PC Gabriela';

{ // 1 qual PC
  const P = await setup();
  let r = await T(P, { texto: 'x', tela: false });
  conf('2 PCs e sem pc: recusa e manda perguntar ao Leonardo', r.erro && /PERGUNTE/.test(r.erro) && (await P.tarefas()).length === 0, r);
  r = await T(P, { texto: 'x', tela: false, pc: 'meu PC' });
  conf('"meu PC" vai para o notebook', r.pc && r.pc.startsWith(L), r);
  r = await T(P, { texto: 'x', tela: false, pc: G });
  conf('"PC Gabriela" vai para o PC Gabriela', r.pc && r.pc.startsWith(G), r);
  r = await T(P, { texto: 'x', tela: false, pc: 'Gabi' });
  conf('nome desconhecido: erro, sem chutar', !!r.erro, r);
  const P1 = novo(); await ligar(P1, K1, 'Leonardo', L);
  r = await T(P1, { texto: 'x', tela: false });
  conf('um PC só: sem pc continua funcionando', !r.erro && r.id, r);
  r = await F(P, 'ajustar_pc', { esquecer: true });
  conf('ajustar_pc (esquecer) sem pc com 2 PCs: recusa', !!r.erro && (await P.pcs()).length === 2, r);
}
{ // 2 tela obrigatório
  const P = await setup();
  let r = await T(P, { texto: 'x', pc: L });
  conf('sem o campo tela: recusa e explica', r.erro && /tela/.test(r.erro), r);
  r = await T(P, { texto: 'edita', pc: L, onde: 'editor' });
  conf('editor sem tela: vale tela=false', r.usa_tela === false, r);
  r = await T(P, { texto: 'x', pc: L, tela: true });
  conf('tela=true aceito', r.usa_tela === true, r);
}
{ // 3 sem id não pega tarefa de outra conversa
  const P = await setup();
  const a = await T(P, { texto: 'A', pc: L, tela: true, origem: 'celular' });
  const g = await T(P, { texto: 'G', pc: G, tela: false, origem: 'PC Gabriela' });
  let r = await F(P, 'cancelar_tarefa_pc', {});
  conf('cancelar sem id: nada cancelado, devolve a lista', r.erro && r.tarefas.length === 2 && (await ver(P, g.id)).estado === 'fila' && (await ver(P, a.id)).estado === 'fila', r);
  await poll(P, K2); await res(P, K2, g.id, 'pergunta');
  r = await F(P, 'responder_tarefa_pc', { texto: 'opção 2' });
  conf('responder sem id: nada enviado', r.erro && (await ver(P, g.id)).estado === 'pergunta', r);
  r = await F(P, 'ver_tarefa_pc', {});
  conf('ver sem id: lista em vez de "a última"', r.erro && Array.isArray(r.tarefas), r);
  r = await F(P, 'cancelar_tarefa_pc', { id: a.id });
  conf('cancelar com id: cancela só aquela', r.ok && (await ver(P, a.id)).estado === 'cancelada' && (await ver(P, g.id)).estado === 'pergunta', r);
  r = await F(P, 'responder_tarefa_pc', { id: a.id, texto: 'oi' });
  conf('responder em tarefa cancelada: recusa (não volta a rodar)', r.erro && (await ver(P, a.id)).estado === 'cancelada', r);
  r = await F(P, 'responder_tarefa_pc', { id: g.id, texto: 'opção 2' });
  conf('responder com id: vai para o PC da tarefa', ids(await poll(P, K2)).includes('continuar:' + g.id) && ids(await poll(P, K1)).every(x => !x.includes(g.id)), r);
}
{ // 4 trava de tela continua valendo
  const P = await setup();
  const a = await T(P, { texto: 'A', pc: L, tela: true }); const b = await T(P, { texto: 'B', pc: L, tela: true });
  const c = await T(P, { texto: 'C', pc: L, tela: false }); const g = await T(P, { texto: 'G', pc: G, tela: true });
  conf('2ª de tela espera; arquivos e outro PC não esperam', !!b.esperando_tela && !c.esperando_tela && !g.esperando_tela && !/PC livre/.test(b.aviso || ''), b);
  const p = ids(await poll(P, K1));
  conf('PC recebe A e C, não B', p.includes('nova:' + a.id) && p.includes('nova:' + c.id) && !p.includes('nova:' + b.id), p);
  await res(P, K1, a.id);
  conf('A acabou: B sai sozinha', ids(await poll(P, K1)).includes('nova:' + b.id));
}
{ // 5 tarefa viva e calada não perde a tela (sinal de vida pelos ids)
  const P = await setup();
  const a = await T(P, { texto: 'A', pc: L, tela: true }); await poll(P, K1, { ids: [] }); await and(P, K1, a.id);
  const b = await T(P, { texto: 'B', pc: L, tela: true });
  for (let i = 0; i < 5; i++) { off += 10 * 60e3; await poll(P, K1, { ids: [a.id] }); }
  conf('A calada 50 min mas viva (ids): B continua esperando', (await ver(P, b.id)).esperando_tela && (await ver(P, a.id)).estado === 'rodando');
  off = 0;
  const P2 = await setup();   // agente antigo (sem ids): 21 min calada não solta mais (antes soltava aos 20)
  const a2 = await T(P2, { texto: 'A', pc: L, tela: true }); await poll(P2, K1); await and(P2, K1, a2.id);
  const b2 = await T(P2, { texto: 'B', pc: L, tela: true }); off += 21 * 60e3;
  conf('agente antigo: 21 min calada ainda segura a tela', ids(await poll(P2, K1)).length === 0);
  off += 30 * 60e3;
  conf('agente antigo: 51 min sem nenhum sinal solta (tarefa morta)', ids(await poll(P2, K1)).includes('nova:' + b2.id));
  off = 0;
}
{ // 6 PC desligado: a dona da vez não vence
  const P = await setup();
  const a = await T(P, { texto: 'A', pc: L, tela: true }); off += 61 * 60e3;
  const b = await T(P, { texto: 'B', pc: L, tela: true });
  const p = ids(await poll(P, K1));
  conf('PC desligado 61 min: B espera e o PC recebe só A ao ligar', !!b.esperando_tela && p.length === 1 && p[0] === 'nova:' + a.id, p);
  off += 6 * 60 * 60e3;
  const c = await T(P, { texto: 'C', pc: G, tela: false }); off += 6.1 * 60 * 60e3;
  await poll(P, K2);
  conf('guardada mais de 6 h: vira erro com explicação (não fica "fila" para sempre)', (await ver(P, c.id)).estado === 'erro');
  off = 0;
}
{ // 7 entrega perdida e conector reiniciado
  const P = await setup();
  const a = await T(P, { texto: 'A', pc: L, tela: true });
  await poll(P, K1, { ids: [] });                  // entregue... mas a resposta se perdeu no caminho
  off += 60e3; let p = ids(await poll(P, K1, { ids: [] }));
  conf('1 min depois: ainda não reentrega (pode estar chegando)', p.length === 0, p);
  off += 40e3; await poll(P, K1, { ids: [] }); p = ids(await poll(P, K1, { ids: [] }));
  const v = await ver(P, a.id);
  conf('PC diz que não tem a tarefa: o servidor manda de novo', (v.andamento || []).some(x => /de novo/.test(x)), v);
  await and(P, K1, a.id);                          // agora começou
  off += 4 * 60e3; await poll(P, K1, { ids: [] }); // conector reiniciou: não tem mais a tarefa
  const b = await T(P, { texto: 'B', pc: L, tela: true });
  conf('rodando e o PC não tem mais: vira erro e solta a tela', (await ver(P, a.id)).estado === 'erro' && !b.esperando_tela, await ver(P, a.id));
  off = 0;
  const P2 = await setup();
  const g = await T(P2, { texto: 'G', pc: G, tela: false }); await poll(P2, K2, { ids: [] }); await res(P2, K2, g.id, 'pergunta');
  await F(P2, 'responder_tarefa_pc', { id: g.id, texto: 'sim' }); await poll(P2, K2, { ids: [] });
  off += 100e3; await poll(P2, K2, { ids: [] });
  p = ids(await poll(P2, K2, { ids: [] }));
  conf('continuação perdida: também é mandada de novo', (await ver(P2, g.id)).andamento.some(x => /de novo/.test(x)));
  off = 0;
}
{ // 7b (27/12) internet ruim: o pedido de só leitura insiste 12 vezes; o resto continua parando na 3ª
  const vezes = async (texto, extra = {}) => {
    const P = await setup(); const t = await T(P, { texto, pc: G, tela: false, ...extra }); let n = 0;
    for (let i = 0; i < 40 && (await ver(P, t.id)).estado === 'fila'; i++) { if (ids(await poll(P, K2, { ids: [] })).some(x => x.includes(t.id))) n++; off += 100e3; }
    const v = await ver(P, t.id); off = 0; return { n, v };
  };
  let r = await vezes('Só leitura, não apague nada. Mostre as últimas linhas do resumo.');
  conf('7b só leitura: 1 entrega + 12 de novo, e só então desiste', r.n === 13 && r.v.estado === 'erro' && /12 tentativas/.test(r.v.resposta), r);
  r = await vezes('Baixe os arquivos da pasta de testes.');
  conf('7b só arquivos, sem cliente nem dinheiro: 12', r.n === 13 && /12 tentativas/.test(r.v.resposta), r);
  r = await vezes('Suba o orçamento da campanha para R$ 40.', { valor_atual: 'R$ 30,00', lido_em: '14h10', objetivo: 'visitas no site' });
  conf('7b dinheiro, mesmo sem tela: não insiste além de 3', r.n <= 4, r);
  r = await vezes('Abra a página de testes e clique em salvar.', { tela: true });
  conf('7b pedido de tela: continua em 3', r.n === 4 && r.v.estado === 'erro' && /3 tentativas/.test(r.v.resposta), r);
  r = await vezes('Só leitura do painel e depois pause a campanha.');
  conf('7b diz só leitura mas manda pausar: continua em 3', r.n === 4 && /3 tentativas/.test(r.v.resposta || ''), r);
}
{ // 7c (27/12) o PC ainda guarda o fim antigo (o recibo se perdeu) e a continuação também se perdeu: antes ficava "na fila" por horas
  const cena = async (repete, rodando, comecou, antiga) => {
    const P = await setup(); const g = await T(P, { texto: 'G', pc: G, tela: false }); await poll(P, K2, { ids: [], rodando: 0 });
    const fim = () => P.rota(req({ id: g.id, estado: 'pergunta', resposta: 'Continuo?', sessao: 's'.repeat(12), gasto: { custo_usd: 0.1, rodadas: 2, entrada: 100, saida: 50 } }, K2), '/pc/resultado', U);
    await fim(); await F(P, 'responder_tarefa_pc', { id: g.id, texto: 'sim' });
    let n = ids(await poll(P, K2, { ids: [g.id], rodando })).length;           // saiu, e a resposta se perdeu no caminho
    off += 5e3; if (repete) { await fim(); await fim(); } if (comecou) await and(P, K2, g.id);
    if (antiga) { const l = await P.tarefas(); const y = l.find(x => x.id === g.id); delete y.fimVelho; y.progresso.push('O PC não recebeu a tarefa: mandando de novo.'); await P.gravarTarefas(l); }   // presa antes desta versão
    for (let i = 0; i < 8; i++) { off += 50e3; n += ids(await poll(P, K2, { ids: [g.id], rodando })).length; }
    const v = await ver(P, g.id); off = 0; return { n, v };
  };
  let r = await cena(true, 0);
  conf('7c fim velho repetido e nada rodando no PC: a continuação sai de novo', r.n > 1 && r.v.andamento.some(x => /mandando de novo/.test(x)), r);
  r = await cena(true, 0, false, true); conf('7c a que já estava presa antes: sai, e sai de novo se perder outra vez', r.n > 2, r);
  r = await cena(true, 1); conf('7c com outra rodando no PC: espera, não manda', r.n === 1, r);
  r = await cena(false, 0); conf('7c sem fim repetido: acredita no PC, como antes', r.n === 1, r);
  r = await cena(true, 0, true); conf('7c a continuação já começou: não manda de novo', r.n === 1 && r.v.estado === 'rodando', r);
}
{ // 8 esquecer um PC
  const P = await setup();
  const g = await T(P, { texto: 'G velha', pc: G, tela: false });
  let r = await F(P, 'ajustar_pc', { pc: G, esquecer: true });
  conf('esquecer: fecha as tarefas abertas daquele PC', (await ver(P, g.id)).estado === 'cancelada', r);
  r = await ligar(P, K3, 'PC-NOVO', 'PC do escritório');
  const novoPc = (await P.pcs()).find(p => p.apelido === 'PC do escritório');
  conf('PC novo ganha id novo e não recebe tarefa do esquecido', novoPc.id !== 'pc2' && ids(await poll(P, K3)).length === 0, novoPc);
}
{ // 9 mesmo nome do Windows
  const P = await setup();
  await poll(P, K1);                                // notebook online
  let r0 = await P.rota(req({ chave: K3, nome: 'Leonardo' }), '/pc/registrar', U);
  let r = await F(P, 'ligar_pc', { codigo: r0.o.codigo, apelido: 'PC 3' });
  conf('mesmo nome de um PC online: não troca a chave calado', r.erro && (await P.pcs()).length === 2 && ids(await poll(P, K1)).length === 0, r);
  r = await F(P, 'ligar_pc', { codigo: r0.o.codigo, apelido: 'PC 3', novo: true });
  conf('novo = true: entra como outro PC e o notebook continua valendo', r.ok && (await P.pcs()).length === 3 && (await poll(P, K1)).st === 200, r);
  const P2 = await setup();                         // notebook offline, chave nova = mesmo PC
  r = await ligar(P2, K3, 'Leonardo');
  conf('mesmo nome com o PC offline: troca a chave e mantém o apelido', r.ok && (await P2.pcs()).length === 2 && r.pc.startsWith(L), r);
}
{ // 10 isolamento entre PCs e lista grande
  const P = await setup();
  const a = await T(P, { texto: 'A', pc: L, tela: false });
  conf('PC Gabriela não mexe em tarefa do notebook', (await and(P, K2, a.id)).st === 404 && (await res(P, K2, a.id)).st === 404 && ids(await poll(P, K2)).length === 0);
  await poll(P, K1); await and(P, K1, a.id);
  for (let i = 0; i < 70; i++) { const t = await T(P, { texto: 't' + i, pc: G, tela: false }); await poll(P, K2); await res(P, K2, t.id); }
  conf('mais de 60 tarefas: a que ainda roda não some da lista', (await ver(P, a.id)).estado === 'rodando' && (await P.tarefas()).length <= 61);
}
{ // 11 crédito (agente 1.8.0): tela e peso vão ao PC, gasto, previsão, reaproveitar, conferida magra
  const P = await setup();
  const a = await T(P, { texto: 'lista os arquivos', pc: L, tela: false, peso: 'leve', origem: 'celular' });
  let r = await poll(P, K1);
  const it = r.o.tarefas.find(x => x.id === a.id);
  conf('o PC recebe tela=false e peso=leve', it && it.tela === false && it.peso === 'leve', it);
  const b = await T(P, { texto: 'sobe o produto', pc: L, tela: true });
  r = await poll(P, K1);
  const itb = r.o.tarefas.find(x => x.id === b.id);
  conf('tarefa sem peso vai como normal e com tela=true', itb && itb.tela === true && itb.peso === 'normal', itb);
  await P.rota(req({ id: a.id, estado: 'feita', resposta: 'ok', gasto: { custo_usd: 0.25, rodadas: 4, entrada: 100, saida: 50, cache_novo: 1000, cache_lido: 5000, modelo: 'sonnet' } }, K1), '/pc/resultado', U);
  await P.rota(req({ id: b.id, estado: 'feita', resposta: 'ok', gasto: { custo_usd: 1.5, rodadas: 30, entrada: 10, saida: 10, cache_novo: 10, cache_lido: 10, modelo: 'opus' } }, K1), '/pc/resultado', U);
  const v = await ver(P, a.id);
  conf('a tarefa feita mostra o gasto', v.gasto && v.gasto.custo_usd === 0.25 && v.gasto.tokens === 6150, v.gasto);
  const gst = await F(P, 'gasto_pc', {});
  conf('gasto_pc soma por dia, por tipo e mostra a mais cara primeiro',
    gst.total && gst.total.n === 2 && Math.abs(gst.total.custo - 1.75) < 1e-9 && gst.mais_caras[0].id === b.id &&
    gst.por_grupo.some(g => /tipo: tela/.test(g.grupo)) && gst.por_grupo.some(g => /arquivos\/leve/.test(g.grupo)), gst);
  r = await T(P, { texto: 'lista os arquivos', pc: L, tela: false, reaproveitar: true });
  conf('reaproveitar: mesmo pedido feito há pouco volta sem rodar de novo', r.id === a.id && /Reaproveitada/.test(r.aviso || ''), r);
  r = await T(P, { texto: 'lista os arquivos', pc: G, tela: false, reaproveitar: true });
  conf('reaproveitar não pega tarefa de OUTRO PC', r.id !== a.id && !/Reaproveitada/.test(r.aviso || ''), r);
  r = await T(P, { texto: 'lista os arquivos', pc: L, tela: false });
  conf('sem reaproveitar: roda de novo', r.id !== a.id, r);
  // previsão: 3 tarefas parecidas de ~10 min
  const P2 = await setup();
  for (let i = 0; i < 3; i++) { const t = await T(P2, { texto: 'x' + i, pc: L, tela: false }); await poll(P2, K1); off += 10 * 60e3; await res(P2, K1, t.id); }
  const c = await T(P2, { texto: 'nova', pc: L, tela: false }); await poll(P2, K1); await and(P2, K1, c.id); off += 4 * 60e3;
  const vc = await ver(P2, c.id);
  conf('rodando: resposta magra (sem o pedido inteiro) e com previsão', /falta ~6 min/.test(vc.previsao || '') && !('criada' in vc), vc);
  off = 0;
}

{ // 10 esteira: tipo → limite e peso
  const P = await setup();
  let r = await T(P, { texto: 'lista os arquivos da pasta Downloads', pc: L, tela: false });
  let q = (await poll(P, K1)).o.tarefas.find(x => x.id === r.id);
  conf('arquivo sem peso: vai leve com limite 2 min', q && q.peso === 'leve' && q.limite_min === 2 && /peso leve/.test(r.esteira || ''), { q, r });
  r = await T(P, { texto: 'limpa a memória RAM do PC', pc: L, tela: false, peso: 'forte' });
  q = (await poll(P, K1)).o.tarefas.find(x => x.id === r.id);
  conf('manutenção pedida forte: cai para normal, sem Opus, limite 5 min', q && q.peso === 'normal' && q.sem_opus === true && q.limite_min === 5, q);
  r = await T(P, { texto: 'confere o relatório de vendas na Loja Integrada', pc: L, tela: true });
  q = (await poll(P, K1)).o.tarefas.find(x => x.id === r.id);
  conf('tela que só lê: leve, 8 min', q && q.peso === 'leve' && q.limite_min === 8, q);
  await res(P, K1, r.id);
  r = await T(P, { texto: 'muda o frete da loja para 9,90', pc: L, tela: true });
  q = (await poll(P, K1)).o.tarefas.find(x => x.id === r.id);
  conf('tela que mexe: normal, 15 min', q && q.peso === 'normal' && q.limite_min === 15 && !q.sem_opus, q);
  await res(P, K1, r.id);
  r = await T(P, { texto: 'edita o vídeo do cliente', pc: L, onde: 'editor' });
  q = (await poll(P, K1)).o.tarefas.find(x => x.id === r.id);
  conf('vídeo: 30 min', q && q.limite_min === 30, q);
  r = await T(P, { texto: 'organiza os arquivos do projeto', pc: L, tela: false, peso: 'normal' });
  q = (await poll(P, K1)).o.tarefas.find(x => x.id === r.id);
  conf('arquivo com peso normal escolhido: fica normal e não para em 2 min', q && q.peso === 'normal' && q.limite_min === 15, q);
}
{ // 11 continua sozinha uma vez quando bateu só o limite do tipo
  const P = await setup();
  const r = await T(P, { texto: 'copia as fotos para a pasta nova', pc: L, tela: false });
  await poll(P, K1);
  let x = await P.rota(req({ id: r.id, estado: 'pergunta', resposta: 'parei no limite', sessao: 'sessao-abc-123', limite_tipo: true }, K1), '/pc/resultado', U);
  let q = (await poll(P, K1)).o.tarefas.find(y => y.id === r.id);
  conf('1ª vez no limite: continua sozinha com 45 min, mesma sessão', x.o.continuou && q && q.tipo === 'continuar' && q.limite_min === 45 && q.sessao === 'sessao-abc-123' && (await ver(P, r.id)).estado !== 'pergunta', { x, q });
  x = await P.rota(req({ id: r.id, estado: 'pergunta', resposta: 'parei de novo', limite_tipo: true }, K1), '/pc/resultado', U);
  conf('2ª vez: fica a pergunta para o Leonardo', !x.o.continuou && (await ver(P, r.id)).estado === 'pergunta', x);
  const r2 = await T(P, { texto: 'copia outra pasta', pc: L, tela: false });
  await poll(P, K1);
  x = await P.rota(req({ id: r2.id, estado: 'pergunta', resposta: 'dúvida de verdade', sessao: 'sessao-xyz-999' }, K1), '/pc/resultado', U);
  conf('pergunta de verdade (sem limite_tipo): não continua sozinha', !x.o.continuou && (await ver(P, r2.id)).estado === 'pergunta', x);
}
{ // 12 ficha: mapa de logins
  const P = await setup();
  let r = await T(P, { texto: 'abre o Meta Business da Herbomel e confere a campanha', pc: L, tela: true });
  conf('login de outro PC: não manda e pede confirmação', r.erro && /PC Gabriela/.test(r.erro) && (await P.tarefas()).length === 0, r);
  r = await T(P, { texto: 'abre o Meta Business da Herbomel e confere a campanha', pc: L, tela: true, pc_confirmado: true });
  conf('com pc_confirmado: manda para o PC escolhido (não troca)', r.id && r.pc.startsWith(L), r);
  r = await T(P, { texto: 'abre o Meta Business da Herbomel e confere a campanha', pc: G, tela: true });
  conf('no PC certo: passa direto', r.id && r.pc.startsWith(G), r);
  r = await T(P, { texto: 'baixa o relatório da Herbomel para a pasta', pc: L, tela: false });
  conf('tarefa sem tela não é barrada pelo mapa', !!r.id, r);
  r = await T(P, { texto: 'muda o frete na Loja Integrada', pc: L, tela: true });
  conf('login sem regra: passa', !!r.id, r);
  // 18/12, reclamação 55: o mapa travava o Google Ads da Herbomel e a Mineirita.
  r = await T(P, { texto: 'abre o Google Ads da Herbomel e confere a campanha de pesquisa', pc: L, tela: true });
  conf('Google Ads da Herbomel no PC do Leonardo: passa (não é Meta)', !!r.id, r);
  r = await T(P, { texto: 'confere os anúncios da Mineirita no gerenciador', pc: L, tela: true });
  conf('Mineirita no PC do Leonardo: passa (regra incerta saiu)', !!r.id, r);
  r = await T(P, { texto: 'pausa a campanha da Herbomel no Facebook', pc: L, tela: true });
  conf('Meta da Herbomel no PC do Leonardo: ainda pede confirmação', r.erro && /PC Gabriela/.test(r.erro), r);
  r = await T(P, { texto: 'troca a foto da home no site da Evo', pc: L, tela: true });
  conf('site da Evo no PC do Leonardo: passa', !!r.id, r);
  r = await T(P, { texto: 'posta no Instagram da Evo', pc: L, tela: true });
  conf('Instagram da Evo no PC do Leonardo: pede confirmação', r.erro && /PC Gabriela/.test(r.erro), r);
  r = await T(P, { texto: 'confere a campanha da Labevic no Facebook', pc: G, tela: true });
  conf('Meta da Labevic no PC Gabriela: pede confirmação (fica no PC do Leonardo)', r.erro && /PC do Leonardo/.test(r.erro), r);
  r = await T(P, { texto: 'confere a campanha da Labevic no Facebook', pc: L, tela: true });
  conf('Meta da Labevic no PC do Leonardo: passa', !!r.id, r);
}
{ // 13 vigia (lembretes como eram antes: VIGIA.PERG_ACORDADO = false; o jeito novo é o bloco 25S)
  const { VIGIA: VG13 } = await import('../src/esteira.js'); VG13.PERG_ACORDADO = false;
  const P = novo(); const avisos = [];
  // 15/12: o resumo das 22 h não entra aqui (o teste falhava quando rodava perto das 20 h).
  P.c.avisarCelular = async (texto, titulo) => { if (!/^Resumo/.test(titulo)) avisos.push(titulo + ': ' + texto); };
  await ligar(P, K1, 'Leonardo', L); await ligar(P, K2, 'DESKTOP-UU83OER', G);
  const r = await T(P, { texto: 'organiza o post', pc: L, tela: true });   // 32AY: "publica" nunca encerra sozinha (VIGIA.GUARDA)
  await poll(P, K1); await res(P, K1, r.id, 'pergunta');
  avisos.length = 0;
  let v = await P.vigiar();
  conf('pergunta nova: sem aviso ainda', avisos.length === 0 && !v.avisadas.length, v);
  off += 16 * 60e3; await poll(P, K1); await poll(P, K2);
  v = await P.vigiar();
  conf('15 min: um aviso no celular', avisos.length === 1 && /esperando você/.test(avisos[0]) && v.avisadas.includes(r.id), avisos);
  v = await P.vigiar();
  conf('não repete o aviso dos 15 min', avisos.length === 1, avisos);
  off += 110 * 60e3; await poll(P, K1); await poll(P, K2);
  v = await P.vigiar();
  conf('2 h: segundo aviso', avisos.length === 2, avisos);
  off += 23 * 3600e3; await poll(P, K1); await poll(P, K2);
  v = await P.vigiar();
  conf('24 h: encerra a pergunta e avisa', v.encerradas.includes(r.id) && (await ver(P, r.id)).estado === 'cancelada' && avisos.some(a => /encerradas/.test(a)), { v, avisos });
  VG13.PERG_ACORDADO = true;
  // PC caiu com tarefa esperando
  avisos.length = 0;
  const t2 = await T(P, { texto: 'lista arquivos', pc: G, tela: false });
  off += 15 * 60e3; await poll(P, K1);
  v = await P.vigiar();
  conf('PC caiu com tarefa: avisa uma vez', v.offline.length === 1 && avisos.some(a => /PC Gabriela parou/.test(a)), { v, avisos });
  v = await P.vigiar();
  conf('não repete o aviso do PC caído', !v.offline.length, v);
  await poll(P, K2);
  v = await P.vigiar();
  conf('PC voltou: avisa uma vez', (v.voltou || []).length === 1 && avisos.some(a => /PC Gabriela voltou/.test(a)), { v, avisos });
  v = await P.vigiar();
  conf('não repete o aviso de volta', !(v.voltou || []).length, v);
  // 15/12: PC caído avisa em ~3 min (antes só depois de 10 min + 10 min do vigia)
  avisos.length = 0;
  off += 3 * 60e3; await poll(P, K1);
  v = await P.vigiar();
  conf('PC sem sinal há 3 min com fila: já avisa', v.offline.length === 1 && avisos.some(a => /PC Gabriela parou/.test(a) && /1 a 2 min/.test(a)), { v, avisos });
  off = 0;
}
{ // 13b classificar: frases de cuidado não mudam o tipo (campanha Herbomel 15/12 virou "manutenção" de 5 min)
  const { classificar } = await import('../src/esteira.js');
  const pedido = 'Aprovação do Leonardo: "Pode publicar a campanha da Herbomel." No Chrome "Leonardo Amaral", abra o rascunho e clique em Publicar. ' +
    'Não use o Edge nem o Windsor, e não mexa nos processos do agente "Claude no PC".';
  let c = classificar({ texto: pedido, tela: true });
  conf('publicar com "não mexa no agente Claude no PC": tela 15 min, não manutenção', c.tipo === 'tela' && c.limite_min === 15 && !c.sem_opus, c);
  c = classificar({ texto: 'Relatório de HOJE das campanhas da Herbomel. SÓ LEITURA: não publique, não edite, não mude orçamento.', tela: true });
  conf('relatório com "não publique": leitura leve 8 min', c.tipo === 'leitura' && c.limite_min === 8 && c.peso === 'leve', c);
  c = classificar({ texto: 'reinicia o agente do PC', tela: false });
  conf('manutenção de verdade continua manutenção', c.tipo === 'manutencao' && c.sem_opus, c);
  c = classificar({ texto: 'Não use o Edge, publique a campanha', tela: true });
  conf('negação para na vírgula: ação depois dela conta', c.tipo === 'tela', c);
}
{ // 14 vigia: gasto alto e resumo da noite
  const P = novo(); const avisos = [];
  P.c.avisarCelular = async (texto, titulo) => { avisos.push(titulo); };
  await ligar(P, K1, 'Leonardo', L);
  const g = {}; const dia = d => new Date(Date.now() - 3 * 3600e3 - d * 86400e3).toISOString().slice(0, 10);
  for (let d = 1; d <= 5; d++) g[dia(d)] = { total: { n: 5, custo: 4, tokens: 1 } };
  g[dia(0)] = { total: { n: 9, custo: 7, tokens: 1 } };
  await P.s.put('pcGasto', g);
  let v = await P.vigiar();
  conf('gasto 1,75x a média: avisa', v.gasto && v.gasto.nivel === 1 && avisos.includes('Gasto dos PCs alto hoje'), v);
  v = await P.vigiar();
  conf('mesmo nível no mesmo dia: não repete', !v.gasto, v);
  g[dia(0)].total.custo = 13; await P.s.put('pcGasto', g);
  v = await P.vigiar();
  conf('passou de 3x: avisa de novo', v.gasto && v.gasto.nivel === 2, v);
  g[dia(0)].total.custo = 3; for (let d = 1; d <= 5; d++) g[dia(d)].total.custo = 1; await P.s.put('pcGasto', g);
  await P.s.put('pcVigia', {});
  v = await P.vigiar();
  conf('gasto pequeno (< US$5): não avisa mesmo acima da média', !v.gasto, v);
  const { vigiar: vg, horaBRnum } = await import('../src/esteira.js');
  let noite = Date.now(); while (horaBRnum(noite) !== 22) noite += 3600e3;
  await P.s.put('pcVigia', {}); v = await vg(P, noite);   // zera: às 22 h o vigiar de cima já mandou o resumo
  conf('22 h: resumo da noite', v.resumo && avisos.includes('Resumo dos PCs hoje'), v);
  v = await vg(P, noite + 600e3);
  conf('resumo só uma vez por dia', !v.resumo, v);
}
{ // 15 duas filas e painel
  const P = await setup();
  await T(P, { texto: 'publica o post', pc: L, tela: true });
  await T(P, { texto: 'muda o frete', pc: L, tela: true });
  await T(P, { texto: 'lista arquivos', pc: L, tela: false });
  await poll(P, K1); await poll(P, K2);
  const e = await F(P, 'estado_pc', {});
  const meu = e.pcs.find(p => p.apelido === L);
  conf('estado_pc mostra as duas filas', meu.filas.tela === 2 && meu.filas.arquivos === 1 && meu.esperando_tela === 1, meu);
  const html = await P.painel();
  conf('painel mostra os PCs, a fila e não tem script', /PC do Leonardo/.test(html) && /Esperando a tela/.test(html) && !/<script/i.test(html), html.length);
  await T(P, { texto: '<img src=x onerror=alert(1)>', pc: L, tela: false });
  const html2 = await P.painel();
  conf('painel escapa o texto das tarefas', !html2.includes('<img src=x') && html2.includes('&lt;img'), '');
}
{ // 16 (18/12) aviso na hora + lista única do que espera o Leonardo
  const P = novo(); const avisos = [];
  P.c.avisarCelular = async (texto, titulo) => { if (!/^Resumo/.test(titulo)) avisos.push(titulo + ': ' + texto); };
  await ligar(P, K1, 'Leonardo', L); await ligar(P, K2, 'DESKTOP-UU83OER', G);
  const a = await T(P, { texto: 'confere o frete', pc: L, tela: true, origem: 'celular' });
  const b = await T(P, { texto: 'lista pedidos', pc: G, tela: false });
  await poll(P, K1); await poll(P, K2);
  await res(P, K1, a.id, 'pergunta');
  conf('pergunta: aviso na hora', avisos.some(x => /pergunta/i.test(x)), avisos);   // 18/12: título agora é "Pergunta do PC…"
  await res(P, K2, b.id, 'pergunta');
  conf('segunda pergunta: aviso diz o total esperando', /2 tarefa\(s\) esperando você no total/.test(avisos[avisos.length - 1]), avisos);
  let r = await F(P, 'perguntas_pc', {});
  conf('perguntas_pc: lista única dos dois PCs, com a pergunta', r.perguntas.length === 2 && r.perguntas.every(x => x.pergunta === 'ok') && new Set(r.perguntas.map(x => x.pc)).size === 2, r);
  r = await F(P, 'estado_pc', {});
  conf('outras ferramentas trazem esperando_voce', /2 pergunta/.test(r.esperando_voce || '') && r.esperando_voce.includes(a.id), r.esperando_voce);
  // tarefa rodando sem passo novo
  avisos.length = 0;
  const c = await T(P, { texto: 'sobe as fotos no site', pc: L, tela: false });
  await poll(P, K1); await and(P, K1, c.id);
  let v = await P.vigiar();
  conf('rodando com passo recente: sem aviso', !(v.travadas || []).length, v);
  off += 13 * 60e3; await poll(P, K1); await poll(P, K2);
  v = await P.vigiar();
  conf('13 min sem passo novo: aviso na hora', (v.travadas || []).includes(c.id) && avisos.some(x => /sem passo novo/.test(x)), { v, avisos });
  v = await P.vigiar();
  conf('não repete o aviso de sem passo novo', !(v.travadas || []).length, v);
  r = await F(P, 'perguntas_pc', {});
  conf('perguntas_pc mostra a travada', r.travadas.some(x => x.id === c.id), r);
  const html = await P.painel();
  conf('painel: caixa "Esperando você" no topo', /Esperando você \(3\)/.test(html) && /Sem passo novo/.test(html), '');
  await and(P, K1, c.id);
  r = await F(P, 'perguntas_pc', {});
  conf('passo novo: sai da lista de travadas', !r.travadas.length, r);
  const e = novo(); await ligar(e, K1, 'Leonardo', L);
  r = await F(e, 'estado_pc', {});
  conf('nada esperando: sem campo esperando_voce', !('esperando_voce' in r), r);
  off = 0;
}
{ // 17 (18/12) ficha por cliente + conferente
  const P = await setup(); const avisos = [];
  P.c.avisarCelular = async (texto, titulo) => { avisos.push(titulo + ': ' + texto); };
  let r = await F(P, 'ficha_cliente', { cliente: 'Herbomel', apelidos: ['HerboMel Natural'], sinais: ['Rua das Abelhas, 10', '37000-111', '(35) 3333-1111'], texto: 'Mel de teste.' });
  conf('salva a ficha da Herbomel', r.ok && r.sinais === 3, r);
  await F(P, 'ficha_cliente', { cliente: 'Mineirita', apelidos: 'Queijaria Mineirita', sinais: 'Rua do Queijo, 5; 123-456-7890', texto: 'Queijo de teste.' });
  r = await F(P, 'ficha_cliente', {});
  conf('lista as fichas', r.fichas.length === 2, r);
  r = await F(P, 'ficha_cliente', { cliente: 'Teste', apelidos: '["Um", "Dois"]', sinais: 'Rua A, 1; Rua B, 2' });
  const lida = await F(P, 'ficha_cliente', { cliente: 'Teste' });
  conf('lista em texto JSON e endereço com vírgula ficam certos', lida.apelidos.join('|') === 'Um|Dois' && lida.sinais.join('|') === 'Rua A, 1|Rua B, 2', lida);
  await F(P, 'ficha_cliente', { cliente: 'Teste', apagar: true });
  r = await F(P, 'ficha_cliente', { cliente: 'herbomel natural' });
  conf('lê pela apelido', r.cliente === 'Herbomel' && r.sinais.length === 3, r);
  r = await T(P, { texto: 'No Google Ads da Mineirita, ponha o local Rua das Abelhas, 10 na campanha', pc: L, tela: true });
  conf('endereço de outro cliente é barrado', r.erro && /conferente/.test(r.erro) && /Herbomel/.test(r.erro) && (await P.tarefas()).length === 0, r);
  r = await T(P, { texto: 'Na campanha da Mineirita troque o telefone para 3533331111', pc: L, tela: true });
  conf('telefone da Herbomel (só dígitos) também é barrado', r.erro && /Herbomel/.test(r.erro), r);
  r = await T(P, { texto: 'Publique o post da Mineirita e o da Herbomel', pc: L, tela: true });
  conf('tarefa que mexe em 2 clientes sem dizer qual: recusa', r.erro && /mais de um cliente/.test(r.erro), r);
  r = await T(P, { texto: 'Relatório de vendas da Mineirita e da Herbomel, só leitura', pc: L, tela: true });
  conf('só leitura com 2 clientes: passa', !r.erro, r);
  r = await T(P, { texto: 'Na campanha da Mineirita ponha o local Rua das Abelhas, 10', pc: L, tela: true, cliente_confirmado: true });
  conf('com cliente_confirmado (ele confirmou): passa', !r.erro && r.cliente === 'Mineirita', r);
  const ok1 = await T(P, { texto: 'Suba o vídeo novo no Instagram', pc: G, tela: true, cliente: 'Herbomel' });
  conf('com cliente: guarda o cliente', ok1.cliente === 'Herbomel', ok1);
  const pg = await poll(P, K2);
  const item = pg.o.tarefas.find(x => x.id === ok1.id);
  conf('a ficha e a regra do conferente vão junto para o PC, sem citar outro cliente', /CLIENTE DESTA TAREFA: Herbomel/.test(item.texto) && /CONFERENTE/.test(item.texto) && !/Mineirita/.test(item.texto), item.texto);
  r = await T(P, { texto: 'x', pc: L, tela: false, cliente: 'Padaria' });
  conf('cliente sem ficha: erro com a lista', r.erro && /Fichas/.test(r.erro), r);
  avisos.length = 0;
  await P.rota(req({ id: ok1.id, estado: 'feita', resposta: 'Postei com o endereço Rua do Queijo, 5' }, K2), '/pc/resultado', U);
  const v = await ver(P, ok1.id);
  conf('resposta com dado de outro cliente: conferente avisa no celular', /Mineirita/.test(v.conferente || '') && avisos.some(x => /^Conferente/.test(x)), { v, avisos });
  r = await T(P, { texto: 'organiza a pasta de downloads', pc: L, tela: false, cliente: 'nenhum' });
  conf('cliente "nenhum": tarefa interna passa', !r.erro && !r.cliente, r);
  r = await F(P, 'ficha_cliente', { cliente: 'Mineirita', apagar: true });
  conf('apaga a ficha', r.ok && (await F(P, 'ficha_cliente', {})).fichas.length === 1, r);
}
{ // 18 (18/12) revisor antes da entrega, no máximo 2 revisões
  const P = await setup(); const avisos = [];
  P.c.avisarCelular = async (texto, titulo) => { avisos.push(titulo); };
  const S = 'sessao-12345678';
  const volta = (id, resposta, estado = 'feita') => P.rota(req({ id, estado, resposta, sessao: S }, K1), '/pc/resultado', U);
  const item = async id => (await poll(P, K1)).o.tarefas.find(x => x.id === id);
  const a = await T(P, { texto: 'Escreva a legenda do post de Natal e salve em legenda.txt', pc: L, tela: false });
  await item(a.id);
  let r = await volta(a.id, 'Legenda: Feliz Natal #natal');
  let it = await item(a.id);
  let v = await ver(P, a.id);
  conf('entrega para cliente: não entrega ainda, manda revisar no modelo menor', r.o.revisando && v.estado === 'rodando' && it && it.tipo === 'continuar' && it.peso === 'leve' && /REVISÃO 1 de 2/.test(it.texto) && it.sessao === S && !avisos.length, { r: r.o, v, it });
  await volta(a.id, 'MELHORAR: tirar a hashtag #natal');
  it = await item(a.id);
  conf('MELHORAR: manda corrigir só aquilo', it && /revisor pediu/.test(it.texto) && /hashtag/.test(it.texto) && (await ver(P, a.id)).estado === 'rodando', it);
  await volta(a.id, 'Legenda: Feliz Natal.');
  it = await item(a.id);
  conf('depois da correção: revisão 2', it && /REVISÃO 2 de 2/.test(it.texto) && it.peso === 'leve', it);
  await volta(a.id, 'APROVADO');
  v = await ver(P, a.id);
  conf('aprovada: entrega o texto corrigido com a nota e só agora avisa', v.estado === 'feita' && /Feliz Natal\./.test(v.resposta) && /aprovada depois de 1 correção/.test(v.resposta) && !/APROVADO/.test(v.resposta) && avisos.some(x => /tarefa pronta/.test(x)), { v, avisos });
  const b = await T(P, { texto: 'Monte o orçamento da proposta em proposta.txt', pc: L, tela: false });
  await item(b.id); await volta(b.id, 'Total R$ 100'); await item(b.id);
  await volta(b.id, 'MELHORAR: soma errada'); await item(b.id);
  await volta(b.id, 'Total R$ 110'); await item(b.id);
  await volta(b.id, 'MELHORAR: ainda errada');
  v = await ver(P, b.id);
  const sobra = await item(b.id);
  conf('máximo 2 revisões: entrega com o que falta anotado, sem 3ª volta', v.estado === 'feita' && /R\$ 110/.test(v.resposta) && /ainda falta conferir: ainda errada/.test(v.resposta) && !sobra, { v, sobra });
  const c = await T(P, { texto: 'Escreva a legenda do post em legenda2.txt', pc: L, tela: false });
  await item(c.id); await volta(c.id, 'Legenda pronta'); await item(c.id);
  await volta(c.id, 'Não consegui abrir', 'pergunta');
  v = await ver(P, c.id);
  conf('revisão não rodou: entrega como veio (não trava)', v.estado === 'feita' && /Legenda pronta/.test(v.resposta) && /não rodou/.test(v.resposta), v);
  const d = await T(P, { texto: 'Escreva a legenda do post em legenda3.txt', pc: L, tela: false, revisar: false });
  await item(d.id); await volta(d.id, 'Legenda X');
  conf('revisar = false: entrega direto', (await ver(P, d.id)).estado === 'feita', 0);
  const e = await T(P, { texto: 'Leia o relatório de vendas e me diga o total, só leitura', pc: L, tela: false });
  await item(e.id); await volta(e.id, 'Total 5');
  conf('só leitura: sem revisão', (await ver(P, e.id)).estado === 'feita', 0);
  const f = await T(P, { texto: 'organize a pasta downloads', pc: L, tela: false, revisar: true });
  await item(f.id); await volta(f.id, 'feito'); await item(f.id);
  conf('revisar = true força a revisão', (await ver(P, f.id)).revisando === 'Revisão 1 de 2', await ver(P, f.id));
}
{ // 19 (18/12) gasto e minutos por cliente + pausa da tarefa que gira em falso
  const P = await setup(); const avisos = [];
  P.c.avisarCelular = async (texto, titulo) => { avisos.push(titulo); };
  await F(P, 'ficha_cliente', { cliente: 'Herbomel', sinais: ['Rua das Abelhas, 10'] });
  await F(P, 'ficha_cliente', { cliente: 'Mineirita', sinais: ['Rua do Queijo, 5'] });
  const gasto = { custo_usd: 1.5, segundos: 180, rodadas: 10, entrada: 100, saida: 10 };
  const a = await T(P, { texto: 'organize a pasta de vídeos da Herbomel', pc: L, tela: false });
  await poll(P, K1);
  await P.rota(req({ id: a.id, estado: 'feita', resposta: 'ok', gasto }, K1), '/pc/resultado', U);
  const b = await T(P, { texto: 'organize a pasta de downloads', pc: L, tela: false });
  await poll(P, K1);
  await P.rota(req({ id: b.id, estado: 'feita', resposta: 'ok', gasto }, K1), '/pc/resultado', U);
  const g = await F(P, 'gasto_pc', {});
  const h = Array.isArray(g.por_cliente) && g.por_cliente.find(x => x.cliente === 'Herbomel');
  conf('gasto_pc: por cliente, com minutos', h && h.tarefas === 1 && h.custo_usd === 1.5 && h.minutos === 3 && g.por_cliente.some(x => x.cliente === 'sem cliente'), g.por_cliente);
  conf('por cliente não repete em por_grupo', !g.por_grupo.some(x => /cli:/.test(x.grupo)), g.por_grupo);
  const html = await P.painel();
  conf('painel: "Por cliente hoje" com minutos', /Por cliente hoje/.test(html) && /Herbomel/.test(html) && /3 min/.test(html), '');
  // pausa
  const c = await T(P, { texto: 'baixe os relatórios do mês para a pasta', pc: L, tela: false });
  await poll(P, K1);
  const passo = linha => P.rota(req({ id: c.id, linha }, K1), '/pc/andamento', U);
  for (let i = 0; i < 10; i++) await passo('Rodando: passo ' + i);
  let r; for (let i = 0; i < 39; i++) r = await passo('Rodando: passo 3');
  conf('39 passos repetidos: ainda não pausa', !r.o.cancelar, r.o);
  r = await passo('Rodando: passo 3');
  conf('40 seguidos sem nada novo: pede ao PC para parar', r.o.cancelar === true && /Pausei sozinha/.test((await F(P, 'ver_tarefa_pc', { id: c.id, esperar: false, completo: true })).andamento.join(' ')), r.o);
  avisos.length = 0;
  await P.rota(req({ id: c.id, estado: 'cancelada', resposta: 'parado', sessao: 'sessao-87654321' }, K1), '/pc/resultado', U);
  let v = await ver(P, c.id);
  conf('a pausa vira pergunta (nada se perde) e avisa', v.estado === 'pergunta' && /Continuo de onde parei/.test(v.pergunta) && avisos.some(x => /pausada/.test(x)), { v, avisos });
  const resp = await F(P, 'responder_tarefa_pc', { id: c.id, texto: 'sim', esperar: false });
  const it = (await poll(P, K1)).o.tarefas.find(x => x.id === c.id);
  r = await passo('Rodando: passo 3');
  conf('respondeu sim: continua na mesma sessão e o contador zera', it && it.tipo === 'continuar' && it.sessao === 'sessao-87654321' && !r.o.cancelar, { it, r: r.o, resp });
  const d = await T(P, { texto: 'use o navegador para conferir a campanha', pc: L, tela: true });
  await poll(P, K1);
  const nav = () => P.rota(req({ id: d.id, linha: 'Usando mcp__claude-in-chrome__computer' }, K1), '/pc/andamento', U);
  for (let i = 0; i < 60; i++) r = await nav();
  conf('clique genérico do navegador conta meio passo (60 não pausam)', !r.o.cancelar, r.o);
  for (let i = 0; i < 25; i++) r = await nav();
  conf('80 cliques iguais seguidos: pausa', r.o.cancelar === true, r.o);
  const e = await T(P, { texto: 'renderize o vídeo longo', pc: G, tela: false, sem_pausa: true });
  await poll(P, K2);
  for (let i = 0; i < 50; i++) r = await P.rota(req({ id: e.id, linha: 'Rodando: render' }, K2), '/pc/andamento', U);
  conf('sem_pausa = true: não pausa', !r.o.cancelar, r.o);
  const f = await T(P, { texto: 'copie a pasta x', pc: G, tela: false });
  await poll(P, K2);
  await F(P, 'cancelar_tarefa_pc', { id: f.id });
  await P.rota(req({ id: f.id, estado: 'cancelada', resposta: '' }, K2), '/pc/resultado', U);
  conf('cancelada pelo Leonardo continua cancelada', (await ver(P, f.id)).estado === 'cancelada', 0);
}
{ // 15 urgente (reclamação 19)
  const P = await setup();
  const a = await T(P, { texto: 'edita a planilha de preços no navegador', pc: L, tela: true, revisar: false, sem_print: true });
  await poll(P, K1); await and(P, K1, a.id);
  const b = await T(P, { texto: 'confere o post do Instagram', pc: L, tela: true });
  conf('comum com tela ocupada: espera', b.esperando_tela || /espera na fila/.test(b.aviso || ''), b);
  const u = await T(P, { texto: 'pausa a campanha de vendas da Herbomel no gerenciador', pc: L, tela: true, pc_confirmado: true });
  conf('pausar campanha = urgente: passa na frente e pede a vez', /Urgente/.test(u.aviso || '') && /dar a vez/.test(u.aviso || ''), u);
  let r = await and(P, K1, a.id);
  conf('a tarefa da tela recebe o pedido de parar no próximo passo', r.o.cancelar === true, r.o);
  r = await P.rota(req({ id: a.id, estado: 'cancelada', resposta: '', sessao: 'sessao-aaaa-1111' }, K1), '/pc/resultado', U);
  const itens = (await poll(P, K1)).o.tarefas;
  conf('a urgente começa antes da comum que esperava', itens.length === 1 && itens[0].id === u.id, itens);
  const va = await ver(P, a.id);
  conf('a que deu a vez volta para a fila (não vira pergunta)', va.estado === 'fila' && va.esperando_tela, va);
  await res(P, K1, u.id);
  const it2 = (await poll(P, K1)).o.tarefas;
  conf('depois da urgente, a que deu a vez continua na mesma sessão', it2.length === 1 && it2[0].id === a.id && it2[0].tipo === 'continuar' && it2[0].sessao === 'sessao-aaaa-1111', it2);
  await res(P, K1, a.id);
  const it3 = (await poll(P, K1)).o.tarefas;
  conf('e por último a comum que esperava', it3.length === 1 && it3[0].id === b.id, it3);
  const n = await T(P, { texto: 'confere se a campanha está pausada, não pause nada', pc: G, tela: true });
  conf('"não pause": não é urgente', !(await P.tarefas()).find(x => x.id === n.id).urgente, n);
}
{ // 16 cronômetro (reclamações 10 a 12)
  const P = await setup();
  const a = await T(P, { texto: 'copie a pasta x para y', pc: G, tela: false });
  await poll(P, K2);
  off += 60e3; await and(P, K2, a.id);          // 1 min até começar
  off += 4 * 60e3; await res(P, K2, a.id);       // 4 min trabalhando
  const v = await F(P, 'ver_tarefa_pc', { id: a.id, esperar: false });
  conf('tarefa pronta mostra o tempo (espera x trabalho)', v.tempo && v.tempo.espera_min === 1 && v.tempo.trabalho_min === 4, v.tempo);
  const b = await T(P, { texto: 'publica o post no site', pc: G, tela: true, revisar: false });
  await poll(P, K2); await and(P, K2, b.id);
  off += 2 * 60e3; await res(P, K2, b.id, 'pergunta');
  off += 30 * 60e3; await F(P, 'responder_tarefa_pc', { id: b.id, texto: 'sim', esperar: false });
  await poll(P, K2); off += 3 * 60e3; await res(P, K2, b.id);
  const vb = await F(P, 'ver_tarefa_pc', { id: b.id, esperar: false });
  conf('tempo parado na pergunta não conta como trabalho', vb.tempo && vb.tempo.esperando_voce_min === 30 && vb.tempo.trabalho_min === 5, vb.tempo);
  const g = await F(P, 'gasto_pc', {});
  conf('gasto_pc traz o cronômetro por tipo', g.tempos && g.tempos.geral.tarefas === 2 && g.tempos.por_tipo.length >= 1, g.tempos);
  const html = await P.painel();
  conf('painel mostra o tempo dos últimos 7 dias', /Tempo \(últimos 7 dias\)/.test(html), 0);
}
{ // 17 pergunta com dinheiro em jogo (estudo 1)
  const P = novo(); const avisos = [];
  P.c.avisarCelular = async (texto, titulo) => { if (!/^Resumo/.test(titulo)) avisos.push(titulo + ': ' + texto); };
  await ligar(P, K1, 'Leonardo', L); await ligar(P, K2, 'DESKTOP-UU83OER', G);
  const br = new Date(Date.now() - 3 * 3600e3); off += ((36 - br.getUTCHours()) % 24) * 3600e3 - br.getUTCMinutes() * 60e3; // 12:00 no Brasil
  const a = await T(P, { texto: 'confere a campanha nova da Mineirita no gerenciador', pc: L, tela: true, revisar: false });
  await poll(P, K1);
  await P.rota(req({ id: a.id, estado: 'pergunta', resposta: 'A campanha ficou ativa gastando R$ 5 por dia. Deixo ligada? 1) Sim 2) Não' }, K1), '/pc/resultado', U);
  const b = await T(P, { texto: 'lista os arquivos da pasta x', pc: G, tela: false });
  await poll(P, K2); await res(P, K2, b.id, 'pergunta');
  const passo = async min => { off += min * 60e3; await poll(P, K1); await poll(P, K2); return P.vigiar(); };
  await passo(16); avisos.length = 0;
  let v = await passo(31);
  conf('dinheiro em jogo: lembra de novo em 30 min', avisos.length === 1 && /dinheiro em jogo/.test(avisos[0]) && v.dinheiro.includes(a.id) && !v.dinheiro.includes(b.id), avisos);
  v = await passo(5);
  conf('não repete antes de 30 min', avisos.length === 1, avisos);
  v = await passo(26);
  conf('30 min depois, lembra de novo', avisos.length === 2, avisos);
}
{ // 18 regras fixas junto da tarefa de tela, aviso de parada em 8 min, resumo com o que ficou pronto (melhoria contínua 18/12)
  const P = novo(); const avisos = [];
  P.c.avisarCelular = async (texto, titulo) => { avisos.push(titulo + ': ' + texto); };
  await ligar(P, K1, 'Leonardo', L); await ligar(P, K2, 'DESKTOP-UU83OER', G);
  const a = await T(P, { texto: 'confere o frete na loja', pc: L, tela: true, revisar: false });
  const b = await T(P, { texto: 'lista os arquivos da pasta x', pc: G, tela: false });
  const ia = (await poll(P, K1)).o.tarefas[0], ib = (await poll(P, K2)).o.tarefas[0];
  conf('tarefa de tela leva as regras fixas', /REGRAS FIXAS DO LEONARDO/.test(ia.texto) && /continuo esperando/.test(ia.texto) && /print/.test(ia.texto), ia.texto);
  conf('tarefa de arquivo não leva (não gasta à toa)', !/REGRAS FIXAS/.test(ib.texto), ib.texto);
  const e = await T(P, { texto: 'edita o video', pc: G, onde: 'editor' });
  const te = (await P.tarefas()).find(x => x.id === e.id);
  conf('editor não leva as regras de tela', te && !/REGRAS FIXAS/.test(P.itemNova(te).texto), te && P.itemNova(te).texto);
  await and(P, K1, a.id);
  off += 9 * 60e3; await poll(P, K1); await poll(P, K2);
  let v = await P.vigiar();
  conf('tela: 9 min sem passo novo já avisa (era 12)', (v.travadas || []).includes(a.id), v);
  await res(P, K1, a.id); await res(P, K2, b.id);
  const { vigiar: vg, horaBRnum } = await import('../src/esteira.js');
  let noite = Date.now(); while (horaBRnum(noite) !== 22) noite += 3600e3;
  await P.s.put('pcVigia', {}); avisos.length = 0;
  v = await vg(P, noite);
  const r = avisos.find(x => /^Resumo/.test(x)) || '';
  conf('resumo das 22 h diz o que ficou pronto, por PC', v.prontas_hoje === 2 && /PC do Leonardo, pronto hoje \(1\)/.test(r) && /confere o frete/.test(r) && /PC Gabriela, pronto hoje/.test(r), r);
}
{ // 19 insistir antes do "não dá" (reclamação do Leonardo, 18/12): 3 caminhos antes de desistir
  const P = await setup();
  const fim = (k, id, resposta, estado = 'feita', sessao = 'sessao-ins-0001') => P.rota(req({ id, estado, resposta, sessao }, k), '/pc/resultado', U);
  const a = await T(P, { texto: 'acha o relatório de vendas no painel da loja', pc: L, tela: true, revisar: false });
  await poll(P, K1);
  let x = await fim(K1, a.id, 'Não consegui encontrar o relatório no menu.');
  const q = (await poll(P, K1)).o.tarefas[0];
  const ta = (await P.tarefas()).find(t => t.id === a.id);
  conf('"não consegui" com sessão: insiste 1 vez na mesma sessão (não entrega)', x.o.insistiu && q && q.tipo === 'continuar' && q.sessao === 'sessao-ins-0001' && /2 caminhos/.test(q.texto) && ta.estado !== 'feita' && ta.insistiu && /mais 2 caminhos/.test(ta.progresso.join(' ')), { x: x.o, q, ta });
  const b = await T(P, { texto: 'lista os arquivos da pasta y', pc: L, tela: true, revisar: false });
  conf('enquanto insiste, segura a vez da tela', (await P.tarefas()).find(t => t.id === b.id).aguardando === true, b);
  x = await fim(K1, a.id, 'Não encontrei. Tentei: 1) menu 2) busca 3) outro perfil. Preciso do Leonardo: o link do relatório.');
  conf('2ª vez: entrega (não insiste de novo) e libera a tela', !x.o.insistiu && (await ver(P, a.id)).estado === 'feita' && (await poll(P, K1)).o.tarefas[0]?.id === b.id, x.o);
  const casos = [['senha', 'Não consegui entrar: a página pede a senha.'], ['código', 'Não consegui: pediu um código por SMS.'], ['captcha', 'Não foi possível passar do captcha.'], ['pagamento', 'Não dá para seguir: precisa do cartão para o pagamento.']];
  for (const [nome, resp] of casos) {
    const c = await T(P, { texto: 'entra no site e confere ' + nome, pc: G, tela: true, revisar: false, pc_confirmado: true });
    await poll(P, K2);
    x = await fim(K2, c.id, resp);
    conf('parada do Leonardo (' + nome + '): não insiste', !x.o.insistiu && (await ver(P, c.id)).estado === 'feita', x.o);
  }
  const d = await T(P, { texto: 'procura o arquivo z na pasta', pc: G, tela: false });
  await poll(P, K2);
  x = await P.rota(req({ id: d.id, estado: 'erro', resposta: 'Não encontrei o arquivo.' }, K2), '/pc/resultado', U);
  conf('sem sessão: não insiste (entrega)', !x.o.insistiu && (await ver(P, d.id)).estado === 'erro', x.o);
  const e = await T(P, { texto: 'corta o video', pc: G, onde: 'editor' });
  await poll(P, K2);
  x = await fim(K2, e.id, 'Não consegui achar o bruto.');
  conf('editor: não insiste', !x.o.insistiu && (await ver(P, e.id)).estado === 'feita', x.o);
  const f = await T(P, { texto: 'procura o arquivo w', pc: G, tela: false, sem_insistir: true });
  await poll(P, K2);
  x = await fim(K2, f.id, 'Não encontrei o arquivo.');
  conf('sem_insistir = true desliga', !x.o.insistiu && (await ver(P, f.id)).estado === 'feita', x.o);
  const g = await T(P, { texto: 'procura o arquivo v (sem_insistir)', pc: G, tela: false });
  await poll(P, K2);
  x = await fim(K2, g.id, 'Não encontrei o arquivo.');
  conf('"sem_insistir" no texto do pedido também desliga', !x.o.insistiu && (await ver(P, g.id)).estado === 'feita', x.o);
  const h = await T(P, { texto: 'copia a pasta k para m', pc: G, tela: false });
  await poll(P, K2);
  x = await fim(K2, h.id, 'Pronto, copiei 12 arquivos.');
  conf('resposta sem desistência: entrega normal', !x.o.insistiu && (await ver(P, h.id)).estado === 'feita', x.o);
}
{ // 19b aviso com a própria pergunta, número curto (P1, P2…) e anti-duplicado (18/12)
  const P = novo(); const avisos = [];
  P.c.avisarCelular = async (texto, titulo) => { avisos.push({ titulo, texto }); };
  await ligar(P, K1, 'Leonardo', L); await ligar(P, K2, 'DESKTOP-UU83OER', G);
  const a = await T(P, { texto: 'lista os arquivos da pasta x', pc: G, tela: false });
  const b = await T(P, { texto: 'confere a campanha nova da Mineirita', pc: L, tela: true, revisar: false });
  await poll(P, K1); await poll(P, K2);
  await P.rota(req({ id: a.id, estado: 'pergunta', resposta: '**Qual pasta?**\n1) Downloads\n2) Documentos' }, K2), '/pc/resultado', U);
  let av = avisos.at(-1);
  conf('aviso traz a própria pergunta, as opções, o PC e o número', av.titulo === 'Pergunta do PC Gabriela (P1)' && /^P1 · Qual pasta\?/.test(av.texto) && /\n1\) Downloads\n2\) Documentos/.test(av.texto) && av.texto.includes(a.id) && !/\*\*/.test(av.texto), av);
  off += 60e3;
  await P.rota(req({ id: b.id, estado: 'pergunta', resposta: 'A campanha ficou ativa gastando R$ 5 por dia. Deixo ligada? 1) Sim 2) Não' }, K1), '/pc/resultado', U);
  av = avisos.at(-1);
  conf('dinheiro em jogo no título e número P2', /^Dinheiro em jogo: pergunta do PC do Leonardo \(P2\)/.test(av.titulo) && /^P2 · A campanha ficou ativa/.test(av.texto) && /\n1\) Sim\n2\) Não/.test(av.texto), av);
  let r = await F(P, 'perguntas_pc', {});
  conf('perguntas_pc: dinheiro primeiro (mesmo sendo a mais nova), com o número', r.perguntas.map(x => x.numero).join() === 'P2,P1' && r.perguntas[0].dinheiro_em_jogo === true, r.perguntas);
  r = await F(P, 'responder_tarefa_pc', { texto: 'pode mandar' });
  conf('sem id nem número: nada enviado e lista as perguntas numeradas', r.erro && r.perguntas.length === 2 && r.perguntas.every(x => /^P\d$/.test(x.numero)) && (await ver(P, a.id)).estado === 'pergunta' && (await ver(P, b.id)).estado === 'pergunta', r);
  r = await F(P, 'responder_tarefa_pc', { numero: 'P2', texto: 'pode desligar' });
  const pb = ids(await poll(P, K1)), pa = ids(await poll(P, K2));
  conf('responder com "P2" vai para a tarefa certa', pb.includes('continuar:' + b.id) && !pa.some(x => x.includes(a.id)) && (await ver(P, a.id)).estado === 'pergunta', { r, pb, pa });
  conf('número da respondida fica livre; a outra mantém o seu', !(await P.tarefas()).find(x => x.id === b.id).num && (await P.tarefas()).find(x => x.id === a.id).num === 1);
  const c = await T(P, { texto: 'baixa o relatório', pc: G, tela: false });
  await poll(P, K2);
  await P.rota(req({ id: c.id, estado: 'pergunta', resposta: 'De qual mês?' }, K2), '/pc/resultado', U);
  conf('pergunta nova reaproveita o número livre (P2)', (await P.tarefas()).find(x => x.id === c.id).num === 2 && /\(P2\)/.test(avisos.at(-1).titulo), avisos.at(-1));
  r = await F(P, 'responder_tarefa_pc', { id: '1', texto: 'Downloads' });
  conf('número também vale no campo id (1 = P1)', ids(await poll(P, K2)).includes('continuar:' + a.id), r);
  avisos.length = 0;
  await P.avisar('mesmo texto', 'mesmo título'); await P.avisar('mesmo texto', 'mesmo título');
  conf('mesmo aviso 2 vezes em 10 min: sai 1 vez', avisos.length === 1, avisos);
  await P.avisar('outro texto', 'mesmo título');
  conf('texto diferente sai normal', avisos.length === 2, avisos);
  off += 11 * 60e3;
  await P.avisar('mesmo texto', 'mesmo título');
  conf('depois de 10 min sai de novo (e as chaves velhas saem)', avisos.length === 3 && Object.keys((await P.s.get('pcAvisados')) || {}).length === 1, avisos);
  // vigia: o resumo das 22 h gerado 2 vezes igual (vigia zerado entre as rodadas) sai 1 vez só.
  const { vigiar: vg, horaBRnum } = await import('../src/esteira.js');
  let noite = Date.now(); while (horaBRnum(noite) !== 22) noite += 3600e3;
  avisos.length = 0;
  await P.s.put('pcVigia', {}); await vg(P, noite);
  await P.s.put('pcVigia', {}); await vg(P, noite);
  conf('vigia também passa pelo anti-duplicado', avisos.filter(x => /^Resumo/.test(x.titulo)).length === 1, avisos.map(x => x.titulo));
}
{ // 20 (18/12) volta sozinha: entregue "aguardando" algo de fora → confere de novo na mesma sessão (10, 20, 30 min)
  const P = novo(); const avisos = [];
  P.c.avisarCelular = async (texto, titulo) => { avisos.push(titulo + ': ' + texto); };
  await ligar(P, K1, 'Leonardo', L); await ligar(P, K2, 'DESKTOP-UU83OER', G);
  const S = 'sessao-volta-0001';
  const fim = (k, id, resposta, extra = {}) => P.rota(req({ id, estado: 'feita', resposta, sessao: S, ...extra }, k), '/pc/resultado', U);
  const cont = (r, id) => r.o.tarefas.find(x => x.id === id && x.tipo === 'continuar');
  const a = await T(P, { texto: 'sobe o video novo na campanha de vendas', pc: L, tela: true, revisar: false });
  await poll(P, K1); await and(P, K1, a.id);
  await fim(K1, a.id, 'Vídeo enviado e anúncio publicado. Aguardando a análise do anúncio (costuma levar alguns minutos).');
  let v = await ver(P, a.id);
  conf('entregou "aguardando": fica feita e marca a volta (volta_em)', v.estado === 'feita' && !!v.volta_em && /volta 1 de 3/.test(v.volta || ''), v);
  conf('o aviso diz que confere de novo sozinho em 10 min', avisos.some(x => /esperando algo de fora/.test(x) && /Confiro de novo sozinho/.test(x) && /em 10 min/.test(x)), avisos);
  off += 9 * 60e3;
  let g = await P.vigiar(); let p = await poll(P, K1);
  conf('antes de 10 min: nada é mandado', !(g.conferiu || []).length && !cont(p, a.id) && (await ver(P, a.id)).estado === 'feita', { g, p: ids(p) });
  off += 2 * 60e3;
  g = await P.vigiar(); p = await poll(P, K1);
  let it = cont(p, a.id);
  conf('depois de 10 min: continua na MESMA sessão perguntando se terminou', (g.conferiu || []).includes(a.id) && it && it.sessao === S && /Confira agora/.test(it.texto) && /Aguardando a análise do anúncio/.test(it.texto) && (await ver(P, a.id)).estado === 'fila', { g, it });
  const m = await F(P, 'ver_tarefa_pc', { id: a.id, esperar: false });
  conf('ver_tarefa_pc mostra que está conferindo (volta 1 de 3)', /Volta 1 de 3/.test(m.conferindo || ''), m);
  // volta 2 (20 min) e volta 3 (30 min)
  await and(P, K1, a.id); await fim(K1, a.id, 'Ainda em análise. Aguardando aprovação do anúncio.');
  off += 19 * 60e3; g = await P.vigiar();
  const antes20 = (g.conferiu || []).length;
  off += 2 * 60e3; g = await P.vigiar(); p = await poll(P, K1);
  conf('2ª volta: espera 20 min (dobra o intervalo)', antes20 === 0 && (g.conferiu || []).includes(a.id) && !!cont(p, a.id), { antes20, g });
  await and(P, K1, a.id); await fim(K1, a.id, 'Processando ainda. Aguardando aprovação.');
  off += 29 * 60e3; g = await P.vigiar(); const antes30 = (g.conferiu || []).length;
  off += 2 * 60e3; g = await P.vigiar(); p = await poll(P, K1);
  conf('3ª volta: espera 30 min', antes30 === 0 && (g.conferiu || []).includes(a.id) && !!cont(p, a.id), { antes30, g });
  avisos.length = 0;
  await and(P, K1, a.id); await fim(K1, a.id, 'Aguardando aprovação ainda.');
  v = await ver(P, a.id);
  off += 60 * 60e3; g = await P.vigiar(); p = await poll(P, K1);
  conf('depois de 3 voltas: entrega, avisa que parou de conferir e não volta mais', v.estado === 'feita' && !v.volta_em && /parou de conferir/.test(v.parou_de_conferir || '') &&
    avisos.some(x => /Parei de conferir sozinho depois de 3 voltas/.test(x)) && !(g.conferiu || []).length && !cont(p, a.id), { v, avisos, g });
  off = 0;
}
{ // 20b volta sozinha respeita a tela: tela ocupada → espera a vez, sem furar a fila
  const P = novo(); await ligar(P, K1, 'Leonardo', L); await ligar(P, K2, 'DESKTOP-UU83OER', G);
  const S = 'sessao-volta-0002';
  const a = await T(P, { texto: 'publica o post no perfil', pc: L, tela: true, revisar: false });
  await poll(P, K1); await and(P, K1, a.id);
  await P.rota(req({ id: a.id, estado: 'feita', resposta: 'Upload em andamento, falta publicar quando terminar.', sessao: S }, K1), '/pc/resultado', U);
  const b = await T(P, { texto: 'confere o frete na loja', pc: L, tela: true, revisar: false });
  await poll(P, K1); await and(P, K1, b.id);
  const c = await T(P, { texto: 'confere o estoque na loja', pc: L, tela: true, revisar: false });   // já esperava a tela
  off += 11 * 60e3; await and(P, K1, b.id);
  const g = await P.vigiar(); let p = await poll(P, K1);
  const va = await ver(P, a.id);
  conf('tela ocupada: a volta entra na fila (esperando a tela), nada é mandado', (g.conferiu || []).includes(a.id) && va.esperando_tela && !p.o.tarefas.some(x => x.id === a.id), { g, va, p: ids(p) });
  await res(P, K1, b.id); p = await poll(P, K1);
  conf('tela livre: começa a que já esperava antes (não fura a fila)', p.o.tarefas.length === 1 && p.o.tarefas[0].id === c.id, ids(p));
  await res(P, K1, c.id); p = await poll(P, K1);
  const it = p.o.tarefas.find(x => x.id === a.id);
  conf('depois: a volta continua na mesma sessão', it && it.tipo === 'continuar' && it.sessao === S && /Upload em andamento/.test(it.texto), it);
  off = 0;
}
{ // 20c quando NÃO volta: sem sessão, sem_voltar, pergunta ao Leonardo, editor; cancelar desliga; entrega final limpa
  const P = novo(); await ligar(P, K1, 'Leonardo', L); await ligar(P, K2, 'DESKTOP-UU83OER', G);
  const fim = (id, resposta, sessao) => P.rota(req({ id, estado: 'feita', resposta, ...(sessao ? { sessao } : {}) }, K2), '/pc/resultado', U);
  const a = await T(P, { texto: 'baixa o relatorio', pc: G, tela: false }); await poll(P, K2);
  await fim(a.id, 'Aguardando o e-mail com o código chegar.');
  conf('sem sessão: não marca volta (não tem como continuar de onde parou)', !(await ver(P, a.id)).volta_em);
  const b = await T(P, { texto: 'baixa o relatorio 2', pc: G, tela: false, sem_voltar: true }); await poll(P, K2);
  await fim(b.id, 'Aguardando o e-mail com o código chegar.', 'sessao-volta-0003');
  conf('sem_voltar = true desliga', !(await ver(P, b.id)).volta_em);
  const c = await T(P, { texto: 'baixa o relatorio 3', pc: G, tela: false }); await poll(P, K2);
  await fim(c.id, 'Pronto, mas fico aguardando sua resposta sobre qual pasta usar.', 'sessao-volta-0004');
  conf('"aguardando sua resposta" não é espera de fora', !(await ver(P, c.id)).volta_em);
  const d = await T(P, { texto: 'edita o video', pc: G, onde: 'editor' }); await poll(P, K2);
  await fim(d.id, 'Renderizando ainda, aguardando o render.', 'sessao-volta-0005');
  conf('editor não volta', !(await ver(P, d.id)).volta_em);
  const e = await T(P, { texto: 'baixa o relatorio 5', pc: G, tela: false }); await poll(P, K2);
  await fim(e.id, 'Processando a exportação no site.', 'sessao-volta-0006');
  const r = await F(P, 'cancelar_tarefa_pc', { id: e.id });
  off += 11 * 60e3; const g = await P.vigiar();
  conf('cancelar numa feita com volta: só desliga a volta', r.ok && !(await ver(P, e.id)).volta_em && !(g.conferiu || []).includes(e.id), { r, g });
  off = 0;
  const f = await T(P, { texto: 'baixa o relatorio 6', pc: G, tela: false }); await poll(P, K2);
  await fim(f.id, 'Aguardando o processamento do arquivo.', 'sessao-volta-0007');
  off += 11 * 60e3; await P.vigiar(); await poll(P, K2);
  await fim(f.id, 'Terminou: relatório salvo em C:\\relatorios\\x.pdf.', 'sessao-volta-0007');
  const vf = await ver(P, f.id);
  conf('voltou e terminou: entrega final sem volta marcada', vf.estado === 'feita' && !vf.volta_em && vf.voltas === 1, vf);
  off = 0;
}
{ // 21E (18/12) erro passageiro (rede, timeout, 429, 5xx): tenta de novo UMA vez sozinho, sem avisar
  const P = novo(); const avisos = [];
  P.c.avisarCelular = async (texto, titulo) => { avisos.push(titulo + ': ' + texto); };
  await ligar(P, K1, 'Leonardo', L); await ligar(P, K2, 'DESKTOP-UU83OER', G);
  const erro = (k, id, resposta, sessao) => P.rota(req({ id, estado: 'erro', resposta, ...(sessao ? { sessao } : {}) }, k), '/pc/resultado', U);
  const S = 'sessao-ret-0001';
  const a = await T(P, { texto: 'confere o frete na loja', pc: L, tela: true, revisar: false });
  await poll(P, K1); await and(P, K1, a.id);
  let x = await erro(K1, a.id, 'API Error: 529 Overloaded. Tente novamente.', S);
  let q = (await poll(P, K1)).o.tarefas.find(i => i.id === a.id);
  let v = await ver(P, a.id);
  conf('erro passageiro com sessão: volta à fila e continua na mesma sessão, sem aviso', x.o.retentou && q && q.tipo === 'continuar' && q.sessao === S &&
    /^Deu um erro passageiro \(API Error: 529/.test(q.texto) && /Tente de novo de onde parou/.test(q.texto) && v.estado !== 'erro' && avisos.length === 0, { x: x.o, q, v, avisos });
  const b = await T(P, { texto: 'confere o estoque na loja', pc: L, tela: true, revisar: false });
  conf('enquanto retenta, segura a vez da tela', (await P.tarefas()).find(t => t.id === b.id).aguardando === true, b);
  conf('ver_tarefa_pc mostra a retentativa', /erro passageiro/.test(v.retentou || '') && /tentei de novo sozinho/.test((v.andamento || []).join(' ')), v);
  x = await erro(K1, a.id, 'Timeout de novo ao abrir a loja.', S);
  v = await ver(P, a.id);
  conf('2ª falha: vira erro e avisa normal (dizendo que já tentou de novo)', !x.o.retentou && v.estado === 'erro' && /erro passageiro/.test(v.retentou || '') &&
    avisos.some(m => /tarefa com erro/.test(m) && /Já tentei de novo sozinho/.test(m)) && (await poll(P, K1)).o.tarefas[0]?.id === b.id, { x: x.o, v, avisos });
  const c = await T(P, { texto: 'baixa a planilha z', pc: G, tela: false }); await poll(P, K2);
  x = await erro(K2, c.id, 'fetch failed: ECONNRESET');
  q = (await poll(P, K2)).o.tarefas.find(i => i.id === c.id);
  conf('sem sessão: reenvia como nova', x.o.retentou && q && q.tipo === 'nova' && q.texto.startsWith('baixa a planilha z'), { x: x.o, q });
  const casos = [['login', 'Erro 503 ao abrir; depois pediu login de novo.'], ['saldo', 'Rate limit: saldo insuficiente na conta.'], ['cartão', 'Timeout no pagamento: cartão recusado.'], ['permissão', '403: sem permissão. Tente novamente.']];
  for (const [nome, resp] of casos) {
    avisos.length = 0;
    const d = await T(P, { texto: 'baixa o relatorio ' + nome, pc: G, tela: false }); await poll(P, K2);
    x = await erro(K2, d.id, resp, 'sessao-ret-0002');
    conf('erro de ' + nome + ': erro direto e avisa', !x.o.retentou && (await ver(P, d.id)).estado === 'erro' && avisos.some(m => /tarefa com erro/.test(m)), { x: x.o, avisos });
  }
  const e = await T(P, { texto: 'baixa a planilha w', pc: G, tela: false, sem_retentar: true }); await poll(P, K2);
  x = await erro(K2, e.id, 'Connection reset by peer.', 'sessao-ret-0003');
  conf('sem_retentar = true: erro direto', !x.o.retentou && (await ver(P, e.id)).estado === 'erro', x.o);
  const f = await T(P, { texto: 'baixa a planilha v (sem_retentar)', pc: G, tela: false }); await poll(P, K2);
  x = await erro(K2, f.id, 'Connection reset by peer.', 'sessao-ret-0004');
  conf('"sem_retentar" no texto do pedido também desliga', !x.o.retentou && (await ver(P, f.id)).estado === 'erro', x.o);
  const g = await T(P, { texto: 'baixa a planilha u', pc: G, tela: false }); await poll(P, K2);
  x = await erro(K2, g.id, 'Não foi possível conectar: timeout.', 'sessao-ret-0005');
  conf('erro passageiro que também parece desistência: retenta (não insiste)', x.o.retentou && !x.o.insistiu, x.o);
  const h = await T(P, { texto: 'baixa a planilha t', pc: G, tela: false }); await poll(P, K2);
  x = await erro(K2, h.id, 'Não encontrei a planilha na pasta.', 'sessao-ret-0006');
  conf('erro comum (não passageiro): não retenta', !x.o.retentou, x.o);
  const u = await T(P, { texto: 'pausa a campanha da loja agora', pc: L, tela: true, revisar: false, urgente: true });
  await poll(P, K1); await and(P, K1, u.id);
  off += ((await P.tarefas()).find(t => t.id === u.id).limite_min + 1) * 60e3;
  x = await erro(K1, u.id, 'Gateway timeout ao salvar.', 'sessao-ret-0007');
  conf('urgente que já passou do limite: erro direto', !x.o.retentou && (await ver(P, u.id)).estado === 'erro', x.o);
  off = 0;
  const w = await T(P, { texto: 'baixa a planilha s', pc: G, tela: false }); await poll(P, K2);
  await F(P, 'cancelar_tarefa_pc', { id: w.id });
  x = await erro(K2, w.id, 'Network error.', 'sessao-ret-0008');
  conf('cancelada: não retenta', !x.o.retentou && (await ver(P, w.id)).estado === 'cancelada', x.o);
}
{ // 21F (18/12) vez justa na tela: comum com a tela há 25 min e outra esperando há 5 min dá a vez UMA vez e continua depois
  const { VIGIA } = await import('../src/esteira.js');
  const P = novo(); const avisos = [];
  P.c.avisarCelular = async (texto, titulo) => { avisos.push(titulo + ': ' + texto); };
  await ligar(P, K1, 'Leonardo', L); await ligar(P, K2, 'DESKTOP-UU83OER', G);
  const S = 'sessao-vez-0001';
  const a = await T(P, { texto: 'edita a planilha de preços no navegador', pc: L, tela: true, revisar: false, sem_print: true });
  await poll(P, K1); await and(P, K1, a.id);
  off += 20 * 60e3; await and(P, K1, a.id);
  const b = await T(P, { texto: 'confere o post do Instagram no perfil', pc: L, tela: true, revisar: false });
  off += 3 * 60e3; await and(P, K1, a.id);
  let g = await P.vigiar();
  conf('A com a tela há 23 min e B esperando 3 min: ainda não cede', !(g.vez || []).length && !(await P.tarefas()).find(x => x.id === a.id).ceder, g);
  off += 3 * 60e3; await and(P, K1, a.id);
  g = await P.vigiar();
  conf('A há 26 min e B esperando 6 min: A vai dar a vez a B (uma vez) e avisa "Vez na tela"', (g.vez || []).some(x => x.cedeu === a.id && x.para === b.id) && avisos.some(x => /^Vez na tela:/.test(x)), { g, avisos });
  let r = await and(P, K1, a.id);
  conf('A recebe o pedido de parar no próximo passo', r.o.cancelar === true, r.o);
  await P.rota(req({ id: a.id, estado: 'cancelada', resposta: '', sessao: S }, K1), '/pc/resultado', U);
  let p = await poll(P, K1);
  conf('B pega a tela', p.o.tarefas.length === 1 && p.o.tarefas[0].id === b.id && p.o.tarefas[0].tipo === 'nova', ids(p));
  const va = await ver(P, a.id);
  conf('A volta para a fila (não vira pergunta)', va.estado === 'fila' && va.esperando_tela, va);
  await and(P, K1, b.id); await res(P, K1, b.id);
  p = await poll(P, K1);
  const it = p.o.tarefas.find(x => x.id === a.id);
  conf('depois de B, A continua na mesma sessão', p.o.tarefas.length === 1 && it && it.tipo === 'continuar' && it.sessao === S && /dar a vez/.test(it.texto), ids(p));
  // segunda vez: não cede de novo
  await and(P, K1, a.id);
  const c = await T(P, { texto: 'confere o estoque na loja', pc: L, tela: true, revisar: false });
  off += 15 * 60e3; await and(P, K1, a.id); off += 15 * 60e3; await and(P, K1, a.id);
  g = await P.vigiar();
  conf('segunda vez com fila: A não cede de novo', !(g.vez || []).length && !(await P.tarefas()).find(x => x.id === a.id).ceder, g);
  await res(P, K1, a.id); p = await poll(P, K1);
  conf('e C começa quando A termina', p.o.tarefas.length === 1 && p.o.tarefas[0].id === c.id, ids(p));
  await res(P, K1, c.id); await poll(P, K1);
  // sem fila não cede
  const d = await T(P, { texto: 'arruma o layout do site no navegador', pc: G, tela: true, revisar: false, pc_confirmado: true });
  await poll(P, K2); await and(P, K2, d.id);
  off += 30 * 60e3; await and(P, K2, d.id);
  g = await P.vigiar();
  conf('sem ninguém esperando: não cede', !(g.vez || []).length, g);
  // editor/vídeo não cede (tipo video com tela, gravado direto)
  const lista = await P.tarefas(); lista.find(x => x.id === d.id).tipo = 'video'; await P.gravarTarefas(lista);
  const e = await T(P, { texto: 'confere a agenda no navegador', pc: G, tela: true, revisar: false, pc_confirmado: true });
  off += 6 * 60e3; await and(P, K2, d.id);
  g = await P.vigiar();
  conf('vídeo/editor segurando a tela: não cede', !(g.vez || []).length, g);
  await res(P, K2, d.id); await poll(P, K2); await and(P, K2, e.id); await res(P, K2, e.id);
  // sem_ceder e VEZ_JUSTA_MS = 0 desligam
  const f = await T(P, { texto: 'arruma o banner do site no navegador', pc: G, tela: true, revisar: false, pc_confirmado: true, sem_ceder: true });
  await poll(P, K2); await and(P, K2, f.id);
  const h = await T(P, { texto: 'confere o carrinho da loja', pc: G, tela: true, revisar: false, pc_confirmado: true });
  off += 30 * 60e3; await and(P, K2, f.id);
  g = await P.vigiar();
  conf('sem_ceder = true: não cede', !(g.vez || []).length, g);
  const l2 = await P.tarefas(); delete l2.find(x => x.id === f.id).sem_ceder; await P.gravarTarefas(l2);
  const antes = VIGIA.VEZ_JUSTA_MS; VIGIA.VEZ_JUSTA_MS = 0;
  g = await P.vigiar();
  conf('VEZ_JUSTA_MS = 0: desligado', !(g.vez || []).length, g);
  VIGIA.VEZ_JUSTA_MS = antes;
  g = await P.vigiar();
  conf('religado: aí cede', (g.vez || []).some(x => x.cedeu === f.id && x.para === h.id), g);
  off = 0;
}
{ // 21G (18/12) empurrão: antes do aviso de "sem passo novo", pede UMA vez à tarefa (mesma sessão) que mude de caminho
  const { VIGIA } = await import('../src/esteira.js');
  const novoP = async () => { const P = novo(); const av = []; P.c.avisarCelular = async (texto, titulo) => { av.push(titulo + ': ' + texto); }; await ligar(P, K1, 'Leonardo', L); await ligar(P, K2, 'DESKTOP-UU83OER', G); return [P, av]; };
  const passo = (P, k, id, linha, sessao) => P.rota(req({ id, linha, ...(sessao ? { sessao } : {}) }, k), '/pc/andamento', U);
  const parou = (P, k, id, sessao) => P.rota(req({ id, estado: 'cancelada', resposta: '', ...(sessao ? { sessao } : {}) }, k), '/pc/resultado', U);
  const semPasso = av => av.filter(x => /sem passo novo/.test(x));
  // A) com sessão: 9 min parada → empurrão, sem aviso; mais 4 min sem passo → aviso
  { const [P, av] = await novoP(); const S = 'sessao-empurra-0001';
    const a = await T(P, { texto: 'confere o frete na loja', pc: L, tela: true, revisar: false });
    await poll(P, K1); await passo(P, K1, a.id, 'abrindo a loja', S);
    off += 9 * 60e3; await poll(P, K1, { ids: [a.id] });
    let g = await P.vigiar();
    conf('com sessão, 9 min parada: empurrão em vez de aviso', (g.empurradas || []).includes(a.id) && !(g.travadas || []).includes(a.id) && !semPasso(av).length, { g, av });
    const e = await F(P, 'perguntas_pc', {});
    conf('logo depois do empurrão não aparece como travada no "esperando você"', !(e.travadas || []).some(x => x.id === a.id), e);
    let p = await poll(P, K1, { ids: [a.id] });
    conf('o PC recebe o pedido de parar a tarefa', p.o.tarefas.some(x => x.tipo === 'cancelar' && x.id === a.id), ids(p));
    const r1 = await passo(P, K1, a.id, 'ainda tentando');
    conf('andamento depois do empurrão responde cancelar', r1.o.cancelar === true, r1.o);
    const r = await parou(P, K1, a.id, S);
    p = await poll(P, K1, { ids: [] });
    const it = p.o.tarefas.find(x => x.id === a.id);
    conf('parou: continua na MESMA sessão com o texto do empurrão', r.o.empurrou && it && it.tipo === 'continuar' && it.sessao === S && /Você ficou 9 min sem passo novo/.test(it.texto) && /mude de caminho/.test(it.texto) && /outra parte da tarefa/.test(it.texto), { r: r.o, it });
    const t = (await P.tarefas()).find(x => x.id === a.id);
    conf('marca empurrou = true e a hora', t.empurrou === true && t.empurrouEm > 0 && !t.empurrar && t.estado === 'fila', t);
    off += 3 * 60e3; g = await P.vigiar();
    conf('3 min depois (menos da metade de 8): ainda sem aviso', !(g.travadas || []).includes(a.id) && !semPasso(av).length, { g, av });
    off += 2 * 60e3; g = await P.vigiar();
    conf('mais da metade do limite sem passo novo: aí sim avisa o Leonardo', (g.travadas || []).includes(a.id) && semPasso(av).some(x => /não adiantou/.test(x) && /tentei destravar/i.test(x)), { g, av });
    const e2 = await F(P, 'perguntas_pc', {});
    conf('depois disso aparece como travada no "esperando você"', (e2.travadas || []).some(x => x.id === a.id), e2);
    g = await P.vigiar();
    conf('o aviso não se repete', !(g.travadas || []).includes(a.id) && semPasso(av).length === 1, { g, av });
    off = 0; }
  // B) passo novo depois do empurrão → nada; parada nova mais tarde → só aviso (empurrão é uma vez só)
  { const [P, av] = await novoP(); const S = 'sessao-empurra-0002';
    const b = await T(P, { texto: 'confere o estoque na loja', pc: L, tela: true, revisar: false });
    await poll(P, K1); await passo(P, K1, b.id, 'abrindo', S);
    off += 9 * 60e3; let g = await P.vigiar();
    await poll(P, K1, { ids: [b.id] }); await parou(P, K1, b.id, S); await poll(P, K1, { ids: [] });
    off += 1000;   // 29AF: o passo novo vem DEPOIS do empurrão (no mesmo milissegundo contava como "sem passo")
    await passo(P, K1, b.id, 'outro caminho: pelo menu de estoque');
    off += 5 * 60e3; g = await P.vigiar();
    conf('passo novo depois do empurrão: nada (sem aviso)', !(g.travadas || []).includes(b.id) && !(g.empurradas || []).length && !semPasso(av).length && (await ver(P, b.id)).estado === 'rodando', { g, av });
    off += 4 * 60e3; g = await P.vigiar();
    conf('parou de novo: só aviso (o empurrão é uma vez só)', (g.travadas || []).includes(b.id) && !(g.empurradas || []).length && semPasso(av).length === 1 && !/não adiantou/.test(semPasso(av)[0]), { g, av });
    off = 0; }
  // C) sem sessão → aviso direto; D) editor → aviso direto como hoje; E) sem_empurrao e VIGIA.EMPURRAO = false
  { const [P, av] = await novoP();
    const c = await T(P, { texto: 'confere o post no perfil', pc: L, tela: true, revisar: false });
    await poll(P, K1); await passo(P, K1, c.id, 'abrindo');
    const d = await T(P, { texto: 'edita o video da loja', pc: G, onde: 'editor' });
    await poll(P, K2); await passo(P, K2, d.id, 'cortando', 'sessao-empurra-0003');
    off += 9 * 60e3; let g = await P.vigiar(); let p = await poll(P, K1, { ids: [c.id] });
    conf('sem sessão: aviso direto, sem empurrão', (g.travadas || []).includes(c.id) && !(g.empurradas || []).length && !p.o.tarefas.some(x => x.tipo === 'cancelar'), { g, p: ids(p) });
    off += 17 * 60e3; g = await P.vigiar(); p = await poll(P, K2, { ids: [d.id] });
    conf('editor: aviso direto em 25 min como hoje', (g.travadas || []).includes(d.id) && !(g.empurradas || []).length && !p.o.tarefas.some(x => x.tipo === 'cancelar'), { g, p: ids(p) });
    off = 0; }
  { const [P] = await novoP();
    const e = await T(P, { texto: 'confere o frete 2', pc: L, tela: true, revisar: false, sem_empurrao: true });
    await poll(P, K1); await passo(P, K1, e.id, 'abrindo', 'sessao-empurra-0004');
    off += 9 * 60e3; let g = await P.vigiar();
    conf('sem_empurrao = true: só aviso', (g.travadas || []).includes(e.id) && !(g.empurradas || []).length, g);
    off = 0;
    const f = await T(P, { texto: 'confere o frete 3', pc: G, tela: true, revisar: false });
    await poll(P, K2); await passo(P, K2, f.id, 'abrindo', 'sessao-empurra-0005');
    VIGIA.EMPURRAO = false; off += 9 * 60e3; g = await P.vigiar(); VIGIA.EMPURRAO = true;
    conf('VIGIA.EMPURRAO = false: só aviso', (g.travadas || []).includes(f.id) && !(g.empurradas || []).length, g);
    off = 0; }
  // F) plano B: o PC parou a tarefa mas o resultado se perdeu → continua direto na mesma sessão
  { const [P] = await novoP(); const S = 'sessao-empurra-0006';
    const h = await T(P, { texto: 'confere o frete 4', pc: L, tela: true, revisar: false });
    await poll(P, K1); await passo(P, K1, h.id, 'abrindo', S);
    off += 9 * 60e3; await P.vigiar(); await poll(P, K1, { ids: [h.id] });
    off += 2 * 60e3; const p = await poll(P, K1, { ids: [] });
    const it = p.o.tarefas.find(x => x.id === h.id);
    conf('resultado perdido depois do empurrão: continua na mesma sessão (não vira erro)', it && it.tipo === 'continuar' && it.sessao === S && /mude de caminho/.test(it.texto) && (await ver(P, h.id)).estado !== 'erro', ids(p));
    off = 0; }
}
{ // 21H (18/12) um aviso por tarefa no celular: os avisos da mesma tarefa saem com o mesmo sequence_id (o novo troca o velho)
  const { NTFY_SEQ, seqNtfy } = await import('../src/pc.js');
  const { vigiar: vg, horaBRnum } = await import('../src/esteira.js');
  const P = novo(); const av = [];
  P.c.avisarCelular = async function (texto, titulo, op) { av.push({ titulo, texto, op, n: arguments.length }); };
  await ligar(P, K1, 'Leonardo', L); await ligar(P, K2, 'DESKTOP-UU83OER', G);
  const a = await T(P, { texto: 'confere o frete da loja', pc: L, tela: false, revisar: false });
  const b = await T(P, { texto: 'lista os pedidos', pc: G, tela: false, revisar: false });
  const c = await T(P, { texto: 'renomeia as fotos', pc: L, tela: false, revisar: false });
  await poll(P, K1); await poll(P, K2);
  await res(P, K1, a.id, 'pergunta');
  const a1 = av.find(x => /ergunta do/.test(x.titulo));
  conf('pergunta: aviso com seq "pc-" + id e prioridade 4', a1 && a1.op && a1.op.seq === 'pc-' + a.id && a1.op.prioridade === 4, av);
  off += 16 * 60e3; await poll(P, K1); await poll(P, K2); av.length = 0;
  await P.vigiar();
  const a2 = av.find(x => /esperando você/.test(x.titulo));
  conf('lembrete de 15 min da mesma tarefa: mesmo seq (troca o aviso de antes no celular)', a2 && a2.op && a2.op.seq === a1.op.seq, av);
  av.length = 0;
  await res(P, K2, b.id, 'pergunta');
  const b1 = av.find(x => /ergunta do/.test(x.titulo));
  conf('outra tarefa: seq diferente', b1 && b1.op && b1.op.seq === 'pc-' + b.id && b1.op.seq !== a1.op.seq, av);
  await res(P, K1, c.id, 'feita');
  const c1 = av.find(x => /tarefa pronta/.test(x.titulo));
  conf('tarefa pronta: seq da própria tarefa e prioridade 3', c1 && c1.op && c1.op.seq === 'pc-' + c.id && c1.op.prioridade === 3, av);
  av.length = 0;
  let noite = Date.now(); while (horaBRnum(noite) !== 22) noite += 3600e3;
  await P.s.put('pcVigia', {}); await vg(P, noite);
  const r1 = av.find(x => /^Resumo/.test(x.titulo));
  conf('resumo das 22 h: sem seq (chama com 2 argumentos)', r1 && r1.n === 2 && !r1.op, av);
  conf('seq limpo: só letras, números, - e _, até 64', seqNtfy('ab/c d!é_-1') === 'pc-abcd_-1' && seqNtfy('x'.repeat(200)).length === 64 && seqNtfy('') === '', seqNtfy('ab/c d!é_-1'));
  NTFY_SEQ.ligado = false; av.length = 0;
  const d = await T(P, { texto: 'copia a planilha', pc: L, tela: false, revisar: false });
  await poll(P, K1); await res(P, K1, d.id, 'erro');
  const d1 = av.find(x => /erro/.test(x.titulo));
  NTFY_SEQ.ligado = true;
  conf('NTFY_SEQ.ligado = false: sem seq (a prioridade continua)', d1 && d1.op && !('seq' in d1.op) && d1.op.prioridade === 4, av);
}
{ // 22I (18/12) receitas: tarefa de tela feita guarda "COMO FIZ" por PC + lugar + cliente; a próxima igual recebe
  const { RECEITAS, chaveReceita } = await import('../src/esteira.js');
  const P = await setup();
  await F(P, 'ficha_cliente', { cliente: 'Herbomel', texto: 'Mel de teste.' });
  await F(P, 'ficha_cliente', { cliente: 'Mineirita', texto: 'Queijo de teste.' });
  const idDe = async ap => (await P.pcs()).find(p => (p.apelido || p.nome) === ap).id;
  const g = await idDe(G), l = await idDe(L);
  const fim = (k, id, resposta) => P.rota(req({ id, estado: 'feita', resposta }, k), '/pc/resultado', U);
  const item = async (k, id) => (await poll(P, k)).o.tarefas.find(x => x.id === id);
  const rec = async () => (await P.s.get('pcReceitas')) || {};
  conf('chave: lugar + cliente; site citado; nada → null', chaveReceita('abre o gerenciador de anuncios', 'Herbomel') === 'meta:herbomel' && chaveReceita('confere a loja.exemplo.com.br', '') === 'site:loja.exemplo.com.br' && chaveReceita('arruma a planilha', '') === null && chaveReceita('sobe o produto na Shopee', null) === 'shopee', null);
  const a = await T(P, { texto: 'confere o orçamento da campanha da Herbomel no gerenciador de anuncios', pc: G, tela: true, cliente: 'Herbomel', revisar: false });
  let it = await item(K2, a.id);
  conf('tarefa de tela pede a linha "COMO FIZ:" no fim', it && /COMO FIZ:/.test(it.texto) && !/Da última vez/.test(it.texto), it && it.texto.slice(-400));
  await fim(K2, a.id, 'Orçamento conferido.\nCOMO FIZ: Gerenciador > Campanhas > coluna Orçamento');
  let r = await rec();
  conf('feita com "COMO FIZ:" grava em pcReceitas por PC + chave', r[g + '|meta:herbomel'] && r[g + '|meta:herbomel'].length === 1 && /coluna Orçamento/.test(r[g + '|meta:herbomel'][0].como_fiz) && r[g + '|meta:herbomel'][0].pedido.length <= 120, r);
  let v = await ver(P, a.id);
  conf('ver_tarefa_pc diz que guardou a receita', /Guardei/.test(v.receita_guardada || ''), v);
  const b = await T(P, { texto: 'muda o orçamento da campanha da Herbomel no gerenciador de anuncios para o valor que ja esta la', pc: G, tela: true, cliente: 'Herbomel', revisar: false });
  it = await item(K2, b.id);
  conf('nova tarefa mesma chave e mesmo PC recebe "Da última vez neste PC deu certo assim"', it && /Da última vez neste PC deu certo assim: .*coluna Orçamento/.test(it.texto), it && it.texto);
  v = await ver(P, b.id);
  conf('ver_tarefa_pc mostra que a receita foi usada', /receita/.test(v.receita || '') && /meta:herbomel/.test(v.receita), v);
  await fim(K2, b.id, 'feito');   // sem "COMO FIZ:" → não grava
  conf('sem a linha "COMO FIZ:" não guarda nada', (await rec())[g + '|meta:herbomel'].length === 1, await rec());
  const c = await T(P, { texto: 'confere o orçamento da campanha da Mineirita no gerenciador de anuncios', pc: G, tela: true, cliente: 'Mineirita', revisar: false });
  it = await item(K2, c.id);
  conf('outro cliente (mesmo PC, mesmo lugar) NÃO recebe a receita', it && !/Da última vez/.test(it.texto) && !(await ver(P, c.id)).receita, it && it.texto);
  await fim(K2, c.id, 'ok\nCOMO FIZ: Gerenciador > Campanhas > coluna Orçamento');
  const d = await T(P, { texto: 'confere o orçamento da campanha da Herbomel no gerenciador de anuncios', pc: L, tela: true, cliente: 'Herbomel', revisar: false, pc_confirmado: true });
  it = await item(K1, d.id);
  conf('outro PC (mesmo cliente e lugar) NÃO recebe a receita', it && !/Da última vez/.test(it.texto), it && it.texto);
  await fim(K1, d.id, 'ok');
  const e = await T(P, { texto: 'confere a campanha da Herbomel no gerenciador de anuncios', pc: G, tela: true, cliente: 'Herbomel', revisar: false });
  await item(K2, e.id);
  await fim(K2, e.id, 'ok\nCOMO FIZ: entrei com a senha e o código do celular, depois Campanhas');
  const e2 = await T(P, { texto: 'confere a campanha da Herbomel no gerenciador de anuncios de novo', pc: G, tela: true, cliente: 'Herbomel', revisar: false });
  await item(K2, e2.id);
  await fim(K2, e2.id, 'ok\nCOMO FIZ: mandei o print para teste@exemplo.com e liguei para (35) 90000-0000');
  r = await rec();
  conf('linha com senha/código ou e-mail/telefone é descartada', r[g + '|meta:herbomel'].length === 1 && /não guardei/.test((await ver(P, e.id)).receita_guardada || '') && /não guardei/.test((await ver(P, e2.id)).receita_guardada || ''), r);
  const f = await T(P, { texto: 'confere a campanha da Herbomel no gerenciador de anuncios outra vez', pc: G, tela: true, cliente: 'Herbomel', revisar: false, sem_receita: true });
  it = await item(K2, f.id);
  await fim(K2, f.id, 'ok\nCOMO FIZ: Gerenciador > Conjuntos > Editar');
  conf('sem_receita = true: não recebe nem guarda', it && !/Da última vez/.test(it.texto) && (await rec())[g + '|meta:herbomel'].length === 1, it && it.texto);
  RECEITAS.LIGADAS = false;
  const h = await T(P, { texto: 'confere a campanha da Herbomel no gerenciador de anuncios mais uma', pc: G, tela: true, cliente: 'Herbomel', revisar: false });
  it = await item(K2, h.id);
  await fim(K2, h.id, 'ok\nCOMO FIZ: Gerenciador > Anúncios');
  RECEITAS.LIGADAS = true;
  conf('RECEITAS.LIGADAS = false: desligado', it && !/Da última vez/.test(it.texto) && (await rec())[g + '|meta:herbomel'].length === 1, it && it.texto);
  for (const n of [1, 2, 3]) {
    const x = await T(P, { texto: 'confere o anuncio ' + n + ' da Herbomel no gerenciador de anuncios', pc: G, tela: true, cliente: 'Herbomel', revisar: false });
    await item(K2, x.id); off += 60e3; await fim(K2, x.id, 'ok\nCOMO FIZ: caminho ' + n + ' pelo menu Anúncios');
  }
  r = await rec();
  const k = await T(P, { texto: 'confere o anuncio 4 da Herbomel no gerenciador de anuncios', pc: G, tela: true, cliente: 'Herbomel', revisar: false });
  it = await item(K2, k.id);
  const parte = it ? (it.texto.match(/Da última vez neste PC deu certo assim: ([^\n]*)/) || [])[1] || '' : '';
  conf('guarda só as 3 últimas e usa no máximo 2 (as mais novas, até 400 letras)', r[g + '|meta:herbomel'].length === 3 && /caminho 3/.test(parte) && /caminho 2/.test(parte) && !/caminho 1/.test(parte) && parte.length <= 400, { r, parte });
  await fim(K2, k.id, 'ok');
  const ed = await T(P, { texto: 'edita o video da Herbomel para o gerenciador de anuncios', pc: G, onde: 'editor', cliente: 'Herbomel', revisar: false });
  it = await item(K2, ed.id);
  await fim(K2, ed.id, 'ok\nCOMO FIZ: Editor > Cortes');
  conf('editor: não recebe nem guarda receita', it && !/Da última vez/.test(it.texto) && !/caminho|Cortes/.test(JSON.stringify(Object.keys(await rec()).filter(x => !x.includes('meta:'))) ) && !(await rec())[g + '|meta:herbomel'].some(x => /Cortes/.test(x.como_fiz)), it && it.texto);
  off = 0;
}
{ // 22J (18/12) responder pergunta com 1 toque no aviso do celular (botões http do ntfy, token de 128 bits, 2 h, 1 vez)
  const ORIG = 'https://painel-teste.exemplo.workers.dev';
  const rq = (body, k, path = '/pc/pedidos') => ({ ...req(body, k), url: ORIG + path, method: 'POST' });
  const toque = (P, url, method = 'POST') => P.rota({ url, method, headers: { get: () => '' }, json: async () => ({}) }, '/pc/toque', U);
  const novoT = async (comOrigem = true) => {
    const P = novo(); const av = [];
    P.c.avisarCelular = async (texto, titulo, opcoes) => { av.push({ texto, titulo, opcoes }); return { ok: true }; };
    await ligar(P, K1, 'Leonardo', L); await ligar(P, K2, 'DESKTOP-UU83OER', G);
    if (comOrigem) await P.rota(rq({}, K1), '/pc/pedidos', U);
    return [P, av];
  };
  const perguntar = async (P, k, pc, resposta, texto = 'organiza os arquivos da pasta') => {
    const t = await T(P, { texto, pc, tela: false, revisar: false });
    await P.rota(rq({}, k), '/pc/pedidos', U);
    await P.rota(rq({ id: t.id, estado: 'pergunta', resposta }, k, '/pc/resultado'), '/pc/resultado', U);
    return t;
  };
  const nToques = async P => Object.keys((await P.s.get('pcToques')) || {}).length;
  // A) 2 opções sem dinheiro → 2 botões e 2 tokens
  { const [P, av] = await novoT();
    conf('origem pública guardada da requisição autenticada do PC', (await P.s.get('pcOrigem')) === ORIG);
    const a = await perguntar(P, K1, L, 'Qual pasta?\n1) Downloads\n2) Documentos');
    const q = av.at(-1), acts = (q.opcoes || {}).actions || [];
    conf('pergunta com 2 opções sem dinheiro: 2 botões http POST com token aleatório (+ "Deixar pra lá", 31AQ)', acts.length === 3 && acts.map(x => x.label).join() === 'Downloads,Documentos,Deixar pra lá' &&
      acts.every(x => x.action === 'http' && x.method === 'POST' && x.clear === true && new RegExp('^' + ORIG + '/pc/toque\\?t=[0-9a-f]{32}$').test(x.url)) && acts[0].url !== acts[1].url && (await nToques(P)) === 3 && /toque numa opção/.test(q.texto), q);
    conf('o token não fica guardado em claro', !JSON.stringify(await P.s.get('pcToques')).includes(acts[0].url.split('=')[1]));
    let r = await toque(P, acts[0].url, 'GET');
    conf('GET (prévia de link) não gasta o token', r.status === 405 && (await nToques(P)) === 3 && (await ver(P, a.id)).estado === 'pergunta');
    r = await toque(P, acts[0].url);
    const it = (await poll(P, K1)).o.tarefas.find(x => x.id === a.id);
    conf('tocar: 200, responde a tarefa com a opção (mesmo caminho do responder_tarefa_pc)', r.status === 200 && (await r.text()) === 'Respondido: 1) Downloads' && it && it.tipo === 'continuar' && /1\) Downloads/.test(it.texto) && (await ver(P, a.id)).estado !== 'pergunta', { it });
    conf('avisa "Respondido" com o mesmo título da pergunta e apaga o outro token', av.at(-1).texto === 'Respondido: 1) Downloads' && av.at(-1).titulo === q.titulo && (await nToques(P)) === 0, av.at(-1));
    r = await toque(P, acts[0].url); const r2 = await toque(P, acts[1].url);
    conf('tocar de novo (ou a outra opção): não faz nada', r.status === 200 && (await r.text()) === 'Essa resposta já foi usada ou venceu. Responda pelo Claude.' && /já foi usada/.test(await r2.text()) && ids(await poll(P, K1)).every(x => !x.includes(a.id)));
    r = await toque(P, ORIG + '/pc/toque?t=zz');
    conf('token inválido: 200 com o texto e nada feito', r.status === 200 && /já foi usada ou venceu/.test(await r.text()));
  }
  // B) dinheiro em jogo, "publicar", 4 opções, opção longa, sem origem conhecida → sem botão
  { const [P, av] = await novoT();
    await perguntar(P, K1, L, 'A campanha ficou ativa gastando R$ 5 por dia. Deixo ligada? 1) Sim 2) Não', 'confere a campanha');
    conf('pergunta com dinheiro: sem botão e sem token', !(av.at(-1).opcoes || {}).actions && (await nToques(P)) === 0, av.at(-1));
    await perguntar(P, K2, G, 'O vídeo ficou pronto.\n1) Publicar agora\n2) Esperar');
    conf('opção "publicar": sem botão', !(av.at(-1).opcoes || {}).actions && (await nToques(P)) === 0, av.at(-1));
    await perguntar(P, K1, L, 'Mando a mensagem para o cliente? 1) Sim 2) Não');
    conf('pergunta de mensagem a cliente (opções Sim/Não): sem botão', !(av.at(-1).opcoes || {}).actions && (await nToques(P)) === 0, av.at(-1));
    await perguntar(P, K2, G, 'Qual?\n1) A\n2) B\n3) C\n4) D');
    conf('4 opções: sem botão', !(av.at(-1).opcoes || {}).actions, av.at(-1));
    await perguntar(P, K1, L, 'Qual nome?\n1) Relatório completo de dezembro com todas as abas\n2) Resumo');
    conf('opção longa: sem botão', !(av.at(-1).opcoes || {}).actions, av.at(-1));
    const [P2, av2] = await novoT(false);
    const x = await T(P2, { texto: 'organiza', pc: L, tela: false, revisar: false }); await poll(P2, K1);
    await P2.rota(req({ id: x.id, estado: 'pergunta', resposta: 'Qual pasta?\n1) Downloads\n2) Documentos' }, K1), '/pc/resultado', U);
    conf('sem a URL pública conhecida: sem botão (aviso de sempre)', !(av2.at(-1).opcoes || {}).actions && /Responda pelo Claude/.test(av2.at(-1).texto), av2.at(-1));
  }
  // C) vencido (2 h) e resposta pelo Claude invalidam
  { const [P, av] = await novoT();
    const a = await perguntar(P, K1, L, 'Qual pasta?\n1) Downloads\n2) Documentos');
    const acts = av.at(-1).opcoes.actions;
    off += 2 * 3600e3 + 60e3;
    let r = await toque(P, acts[0].url);
    conf('token vencido (2 h): não faz nada', /já foi usada ou venceu/.test(await r.text()) && (await ver(P, a.id)).estado === 'pergunta');
    off = 0;
    const b = await perguntar(P, K2, G, 'Qual mês?\n1) Novembro\n2) Dezembro');
    const bt = av.at(-1).opcoes.actions;
    await F(P, 'responder_tarefa_pc', { id: b.id, texto: 'Dezembro' });
    conf('resposta pelo Claude apaga os tokens daquela pergunta', !Object.values((await P.s.get('pcToques')) || {}).some(x => x.id === b.id));
    await poll(P, K2);
    r = await toque(P, bt[0].url);
    conf('tocar depois da resposta pelo Claude: não faz nada', /já foi usada/.test(await r.text()) && ids(await poll(P, K2)).every(x => !x.includes(b.id)));
    const c = await perguntar(P, K1, L, 'Qual cor?\n1) Azul\n2) Verde');
    const ct = av.at(-1).opcoes.actions;
    await F(P, 'cancelar_tarefa_pc', { id: c.id });
    r = await toque(P, ct[1].url);
    conf('tarefa cancelada: botão não faz nada', /já foi usada/.test(await r.text()) && (await ver(P, c.id)).estado === 'cancelada');
  }
  // D) avisarCelular: 2 argumentos como antes; com actions manda os botões ao ntfy
  { const { Central } = await import('../src/index.js'); const enviados = []; const fOrig = globalThis.fetch;
    globalThis.fetch = async (u, o) => { enviados.push(JSON.parse(o.body)); return { ok: true }; };
    const fake = { ctx: { storage: { get: async () => 'topicoteste123' } } };
    await Central.prototype.avisarCelular.call(fake, 'oi', 'título');
    await Central.prototype.avisarCelular.call(fake, 'oi', 'título', { actions: [1, 2, 3, 4].map(i => ({ action: 'http', label: 'o' + i, url: ORIG + '/pc/toque?t=x' })) });
    globalThis.fetch = fOrig;
    conf('avisarCelular com 2 argumentos: sem actions; com actions: no máximo 3', !('actions' in enviados[0]) && enviados[0].title === 'título' && enviados[1].actions.length === 3, enviados);
  }
}
{ // 23M (18/12) instruções do chat mais curtas (gastam menos crédito) sem perder regra
  const { PC_INSTRUCOES: I, PC_FERRAMENTAS: FS } = await import('../src/pc.js');
  const ANTIGO = 4285; // tamanho de PC_INSTRUCOES antes de encurtar (18/12)
  conf('PC_INSTRUCOES caiu para no máximo 60% do tamanho antigo', I.length <= ANTIGO * 0.6, { antes: ANTIGO, agora: I.length });
  const chaves = ['tarefa_no_pc', 'PERGUNTE', '"meu PC" = PC do Leonardo', 'nunca escolha nem troque sozinho', 'tela: true', 'false = só arquivos',
    'peso', '"leve"', 'Guarde o id', 'outra conversa', 'NÃO fique conferindo', 'celular', 'responder_tarefa_pc', 'P1', 'perguntas_pc',
    'esperando_voce', 'pc_confirmado', 'CLIENTES separados', 'cliente_confirmado', 'ficha_cliente', 'revisor', 'URGENTE', 'urgente = true',
    'Campos sem_* desligam um automático só naquela tarefa; use só se ele pedir', 'O servidor sozinho', 'Continuo?', 'senha, código, captcha e pagamento',
    'gasto_pc', 'estado_pc', 'EDITOR TOLEDO', 'onde = "editor"', 'ramo previa', '%USERPROFILE%\\Editor Toledo\\repo', 'NOVIDADES.md',
    'push previa:principal', 'py.bat --atualizar', 'seguranca.py integridade criar + conferir', 'falhou = não libera', 'py.bat --voltar', 'ligar_pc'];
  const faltam = chaves.filter(c => !I.includes(c));
  conf('PC_INSTRUCOES ainda tem todas as regras obrigatórias', faltam.length === 0, faltam);
  const t = FS.find(f => f.name === 'tarefa_no_pc').inputSchema;
  const tipos = Object.fromEntries(Object.entries(t.properties).map(([k, v]) => [k, v.type + (v.enum ? ':' + v.enum.join('|') : '')]));
  const esperado = { texto: 'string', onde: 'string:geral|editor', pc: 'string', tela: 'boolean', peso: 'string:leve|normal|forte', reaproveitar: 'boolean',
    pc_confirmado: 'boolean', cliente: 'string', valor_atual: 'string', lido_em: 'string', objetivo: 'string', cliente_confirmado: 'boolean', urgente: 'boolean', sem_pausa: 'boolean', sem_ceder: 'boolean',
    sem_insistir: 'boolean', sem_retentar: 'boolean', sem_empurrao: 'boolean', sem_voltar: 'boolean', sem_receita: 'boolean', sem_contra: 'boolean', revisar: 'boolean', origem: 'string' };
  conf('tarefa_no_pc: mesmos campos, tipos, enum e required', JSON.stringify(tipos) === JSON.stringify(esperado) && JSON.stringify(t.required) === '["texto","tela"]', { tipos, req: t.required });
  conf('tarefa_no_pc: nenhuma descrição de campo passa de 100 letras', Object.values(t.properties).every(v => !v.description || v.description.length <= 100));
}
{ // 22K (18/12) o que melhorar: o servidor anota sozinho o que deu errado e faz uma lista curta (7 dias)
  const E = await import('../src/esteira.js');
  const P = novo(); const avisos = [];
  P.c.avisarCelular = async (texto, titulo) => { avisos.push(titulo + ': ' + texto); };
  await ligar(P, K1, 'Leonardo', L); await ligar(P, K2, 'DESKTOP-UU83OER', G);
  const tem = async (tipo, id) => (await P.problemas()).find(x => x.tipo === tipo && (!id || x.id === id));
  const fim = (k, id, estado, resposta, sessao) => P.rota(req({ id, estado, resposta, ...(sessao ? { sessao } : {}) }, k), '/pc/resultado', U);
  // login_outro_pc
  let r = await T(P, { texto: 'pausa a campanha da Herbomel no Facebook', pc: L, tela: true });
  let x = await tem('login_outro_pc');
  conf('mapa barrou: anota login_outro_pc com o lugar', r.erro && x && x.chave === 'meta' && x.pc === 'pc1' && typeof x.quando === 'number', x);
  // travou (sem sessão: só aviso) e empurrão (com sessão)
  const a = await T(P, { texto: 'confere o frete na loja integrada', pc: L, tela: true, revisar: false });
  await poll(P, K1); await and(P, K1, a.id);
  const b = await T(P, { texto: 'confere o estoque no google drive', pc: G, tela: true, revisar: false });
  await poll(P, K2); await P.rota(req({ id: b.id, linha: 'abrindo', sessao: 'sessao-melhora-0001' }, K2), '/pc/andamento', U);
  off += 9 * 60e3; await poll(P, K1, { ids: [a.id] }); await poll(P, K2, { ids: [b.id] });
  let g = await P.vigiar();
  conf('travou: anota com a chave do lugar', (g.travadas || []).includes(a.id) && (await tem('travou', a.id))?.chave === 'loja-integrada', { g, l: await P.problemas() });
  conf('empurrão: anota', (g.empurradas || []).includes(b.id) && (await tem('empurrao', b.id))?.chave === 'google-drive', g);
  off = 0;
  // erro, retentou, insistiu + desistiu, pergunta
  const c = await T(P, { texto: 'baixa a planilha x', pc: G, tela: false }); await poll(P, K2);
  await fim(K2, c.id, 'erro', 'O arquivo não existe na pasta indicada.');
  conf('erro: anota (chave = tipo arquivos)', (await tem('erro', c.id))?.chave === 'arquivos', await P.problemas());
  const d = await T(P, { texto: 'baixa a planilha y', pc: G, tela: false }); await poll(P, K2);
  r = await fim(K2, d.id, 'erro', 'API Error: 529 Overloaded.', 'sessao-melhora-0002');
  conf('erro passageiro: anota retentou (e não erro ainda)', r.o.retentou && !!(await tem('retentou', d.id)) && !(await tem('erro', d.id)), r.o);
  const e = await T(P, { texto: 'acha o relatório no painel da shopee', pc: L, tela: true, revisar: false }); await poll(P, K1, { ids: [] });
  r = await fim(K1, e.id, 'feita', 'Não consegui encontrar o relatório.', 'sessao-melhora-0003');
  conf('"não consegui": anota insistiu', r.o.insistiu && (await tem('insistiu', e.id))?.chave === 'shopee', r.o);
  r = await fim(K1, e.id, 'feita', 'Não encontrei. Tentei menu, busca e outro perfil.', 'sessao-melhora-0003');
  conf('insistiu e voltou "não consegui": anota desistiu', !!(await tem('desistiu', e.id)), await P.problemas());
  const f = await T(P, { texto: 'confere a pasta z', pc: G, tela: false }); await poll(P, K2);
  await fim(K2, f.id, 'pergunta', 'Qual pasta? 1) A 2) B');
  conf('pergunta: anota', !!(await tem('pergunta', f.id)), await P.problemas());
  // pausou_repeticao
  const h = await T(P, { texto: 'baixe os relatórios do mês', pc: G, tela: false }); await poll(P, K2);
  for (let i = 0; i < 41; i++) await P.rota(req({ id: h.id, linha: 'Rodando: passo igual' }, K2), '/pc/andamento', U);
  conf('pausa por repetição: anota pausou_repeticao', !!(await tem('pausou_repeticao', h.id)), await P.problemas());
  // cliente_misturado (antes de mandar): a chave leva só o nome da ficha
  await F(P, 'ficha_cliente', { cliente: 'Herbomel', sinais: ['Rua das Abelhas, 10'] });
  await F(P, 'ficha_cliente', { cliente: 'Mineirita', sinais: ['Rua do Queijo, 5'] });
  r = await T(P, { texto: 'No Google Ads da Mineirita, ponha o local Rua das Abelhas, 10 na campanha', pc: L, tela: true });
  x = await tem('cliente_misturado');
  conf('conferente barrou: anota cliente_misturado com o nome da ficha', r.erro && x && x.chave === 'google-ads:Mineirita' && !/Abelhas/.test(JSON.stringify(await P.problemas())), x);
  // anotarProblema nunca lança erro
  const P2 = novo(); P2.s.get = async () => { throw new Error('quebrou'); };
  let lancou = false; try { await P2.anotarProblema('erro', { id: 'x' }); await P2.anotarProblema('erro', null); } catch (z) { lancou = true; }
  conf('anotarProblema nunca lança erro', !lancou);
  // resumo: ordena por frequência, sugestão fixa, no máximo 5
  const agora = Date.now(), m = 60e3;
  const lista = [];
  for (let i = 0; i < 4; i++) lista.push({ quando: agora - i * m, pc: 'pc2', tipo: 'travou', chave: 'meta:Herbomel', id: 't' + i });
  for (let i = 0; i < 2; i++) lista.push({ quando: agora - i * m, pc: 'pc1', tipo: 'login_outro_pc', chave: 'meta', id: 'l' + i });
  for (let i = 0; i < 3; i++) lista.push({ quando: agora - i * m, pc: 'pc1', tipo: 'desistiu', chave: 'shopee', id: 'd' + i });
  for (const tp of ['erro', 'pergunta', 'voltou', 'cedeu_vez']) lista.push({ quando: agora, pc: 'pc1', tipo: tp, chave: 'tela', id: tp });
  lista.push({ quando: agora - 8 * 86400e3, pc: 'pc1', tipo: 'erro', chave: 'velha', id: 'v1' });
  lista.push({ quando: agora - 8 * 86400e3, pc: 'pc1', tipo: 'erro', chave: 'velha', id: 'v2' });
  const rs = E.resumoProblemas(lista, agora);
  conf('resumo: os 5 mais frequentes, do mais para o menos', rs.length === 5 && rs[0].vezes === 4 && rs[1].vezes === 3 && rs[2].vezes === 2 && rs.every((y, i) => !i || rs[i - 1].vezes >= y.vezes), rs);
  conf('sugestão fixa: travou na Meta da Herbomel → revisar receita/caminho', /Meta \(Herbomel\)/.test(rs[0].texto) && /travam/.test(rs[0].texto) && /4x/.test(rs[0].texto) && /revisar receita\/caminho/.test(rs[0].texto), rs[0]);
  conf('login_outro_pc → conferir mapa de logins; desistiu → ver o que falta', /conferir mapa de logins/.test(rs[2].texto) && /ver o que falta para conseguir/.test(rs[1].texto), rs);
  conf('mais de 7 dias não entra no resumo', !rs.some(y => y.chave === 'velha'), rs);
  conf('linha das 22 h: só itens com 3+, no máximo 2', /^Para melhorar: /.test(E.linhaMelhorar(rs)) && /Herbomel/.test(E.linhaMelhorar(rs)) && /Shopee/.test(E.linhaMelhorar(rs)) && !/mapa de logins/.test(E.linhaMelhorar(rs)) && E.linhaMelhorar(rs.slice(2)) === '', E.linhaMelhorar(rs));
  // registro: velhos saem e no máximo 500
  await P.s.put('pcProblemas', lista.concat(Array.from({ length: 520 }, (_, i) => ({ quando: agora - 60e3, pc: 'pc1', tipo: 'erro', chave: 'tela', id: 'n' + i }))));
  await P.anotarProblema('erro', { id: 'novo', pc: 'pc1', texto: 'x', tela: false });
  let l = await P.problemas();
  conf('registro: itens com mais de 7 dias saem e fica no máximo 500', l.length === 500 && !l.some(y => y.chave === 'velha') && l[l.length - 1].id === 'novo', l.length);
  // gasto_pc e painel
  await P.s.put('pcProblemas', lista);
  const gp = await F(P, 'gasto_pc', {});
  conf('gasto_pc traz o campo melhorar', Array.isArray(gp.melhorar) && gp.melhorar[0].vezes === 4, gp.melhorar);
  const html = await P.painel();
  conf('painel: seção "O que melhorar (7 dias)"', /O que melhorar \(7 dias\)/.test(html) && /revisar receita\/caminho/.test(html), '');
  // resumo das 22 h: com 3+ mostra; sem 3+ não mostra
  let noite = Date.now(); while (E.horaBRnum(noite) !== 22) noite += 3600e3;
  await P.s.put('pcVigia', {}); avisos.length = 0;
  g = await E.vigiar(P, noite);
  let rz = avisos.find(y => /^Resumo/.test(y)) || '';
  conf('22 h com item 3+: linha "Para melhorar" (no máximo 2)', /Para melhorar: /.test(rz) && (rz.match(/\dx\)/g) || []).length === 2, rz);
  await P.s.put('pcProblemas', lista.filter(y => y.tipo !== 'travou' && y.tipo !== 'desistiu'));
  await P.s.put('pcVigia', {}); avisos.length = 0;
  g = await E.vigiar(P, noite);
  rz = avisos.find(y => /^Resumo/.test(y)) || '';
  conf('22 h sem nada com 3+: sem a linha', rz && !/Para melhorar/.test(rz) && !g.melhorar, rz);
  // ver também: depois de 8 dias o resumo esvazia
  off += 8 * 86400e3;
  conf('depois de 8 dias: gasto_pc diz que não há nada', (await F(P, 'gasto_pc', {})).melhorar === 'nada anotado nos últimos 7 dias');
  off = 0;
}
{ // 24P (18/12) consertos do revisor N: botão de 1 toque olha o pedido, receitas sem mistura de cliente, espera não
  // insiste, retentativa leva a ficha, pergunta repetida avisa de novo, marcas de ceder/pausa saem, "cancelada" atrasado
  // do empurrão é ignorado, lembrete mantém os botões, volta marcada some em erro/PC esquecido.
  const ORIG = 'https://painel-teste.exemplo.workers.dev';
  const rq = (body, k, path = '/pc/pedidos') => ({ ...req(body, k), url: ORIG + path, method: 'POST' });
  const pollO = (P, k, corpo = {}) => P.rota(rq(corpo, k), '/pc/pedidos', U);
  const fimR = (P, k, id, estado, resposta, extra = {}) => P.rota(rq({ id, estado, resposta, ...extra }, k, '/pc/resultado'), '/pc/resultado', U);
  const passo = (P, k, id, linha, extra = {}) => P.rota(rq({ id, linha, ...extra }, k, '/pc/andamento'), '/pc/andamento', U);
  const toque = (P, url) => P.rota({ url, method: 'POST', headers: { get: () => '' }, json: async () => ({}) }, '/pc/toque', U);
  const tarefa = async (P, id) => (await P.tarefas()).find(x => x.id === id);
  const nToques = async P => Object.keys((await P.s.get('pcToques')) || {}).length;
  async function setupR() {
    const P = novo(); const av = [];
    P.c.avisarCelular = async (texto, titulo, opcoes) => { av.push({ texto, titulo, opcoes }); return { ok: true }; };
    await ligar(P, K1, 'Leonardo', L); await ligar(P, K2, 'DESKTOP-UU83OER', G);
    await pollO(P, K1);   // guarda a origem pública (botões)
    return [P, av];
  }
  { // bug 3: "não foi possível ainda: aguardando análise" → volta sozinha, não insiste
    const [P] = await setupR(); const S = 'sessao-r1-00001';
    const a = await T(P, { texto: 'sobe o anúncio novo no gerenciador', pc: L, tela: true, revisar: false, pc_confirmado: true });
    await pollO(P, K1); await passo(P, K1, a.id, 'abrindo', { sessao: S });
    const r = await fimR(P, K1, a.id, 'feita', 'Não foi possível publicar ainda: o anúncio está em análise na Meta, aguardando aprovação.', { sessao: S });
    const t = await tarefa(P, a.id);
    conf('24P resposta "aguardando análise" marca a volta sozinha (não insiste: risco de duplicar)', !r.o.insistiu && !!t.voltar, { r: r.o, voltar: t.voltar });
    off = 0;
  }
  { // bug 5: a mesma pergunta feita de novo depois de respondida sai de novo (com botões novos)
    const [P, av] = await setupR(); const S = 'sessao-r2-00001';
    const a = await T(P, { texto: 'organiza os arquivos da pasta', pc: L, tela: false, revisar: false });
    await pollO(P, K1);
    await fimR(P, K1, a.id, 'pergunta', 'Qual pasta?\n1) Downloads\n2) Documentos', { sessao: S });
    const n1 = av.length;
    await fimR(P, K1, a.id, 'pergunta', 'Qual pasta?\n1) Downloads\n2) Documentos', { sessao: S });   // o mesmo resultado de novo
    conf('24P o MESMO aviso da mesma pergunta continua barrado (anti-duplicado)', av.length === n1, av.length);
    await F(P, 'responder_tarefa_pc', { id: a.id, texto: 'Downloads' });
    await pollO(P, K1); await passo(P, K1, a.id, 'procurando');
    off += 3 * 60e3;
    await fimR(P, K1, a.id, 'pergunta', 'Qual pasta?\n1) Downloads\n2) Documentos', { sessao: S });
    conf('24P pergunta repetida 3 min depois da resposta: aviso novo no celular, com botões', av.length > n1 && (await nToques(P)) === 3 && (av.at(-1).opcoes.actions || []).length === 3, { avisos: av.length, n1, toques: await nToques(P) });
    off = 0;
  }
  { // bug 6: marca de ceder (vez justa) sobra quando a tarefa termina com pergunta antes do próximo passo
    const [P] = await setupR(); const S = 'sessao-r3-00001';
    const a = await T(P, { texto: 'edita a planilha de preços no navegador', pc: L, tela: true, revisar: false });
    await pollO(P, K1); await passo(P, K1, a.id, 'p1', { sessao: S });
    off += 20 * 60e3; await passo(P, K1, a.id, 'p2');
    const b = await T(P, { texto: 'confere o post do Instagram no perfil', pc: L, tela: true, revisar: false });
    off += 6 * 60e3; await passo(P, K1, a.id, 'p3');
    const g = await P.vigiar();
    await fimR(P, K1, a.id, 'pergunta', 'Uso a aba Dezembro?\n1) Sim\n2) Não', { sessao: S });
    const ta = await tarefa(P, a.id);
    conf('24P terminou com pergunta: ceder/cederVez/pausada saem', (g.vez || []).length === 1 && !ta.ceder && !ta.cederVez && !ta.pausada, { vez: g.vez, ceder: ta.ceder });
    await pollO(P, K1); await passo(P, K1, b.id, 'b1'); await fimR(P, K1, b.id, 'feita', 'ok');
    await F(P, 'responder_tarefa_pc', { id: a.id, texto: 'Sim' });
    await pollO(P, K1);
    const r1 = await passo(P, K1, a.id, 'q1'); const r2 = await passo(P, K1, a.id, 'q2');
    conf('24P depois de B terminar e ele responder, A não é interrompida à toa', !r1.o.cancelar && !r2.o.cancelar, { r1: r1.o, r2: r2.o });
    off = 0;
  }
  { // bug 2: receitas só com cliente real; não levam o pedido; nada de nome de outro cliente
    const [P] = await setupR();
    await F(P, 'ficha_cliente', { cliente: 'Herbomel', texto: 'Mel e própolis' });
    const a = await T(P, { texto: 'No Meta, pause a campanha da Labevic Lingerie', pc: L, tela: true, revisar: false, pc_confirmado: true, sem_print: true });
    await pollO(P, K1); await passo(P, K1, a.id, 'abrindo');
    await fimR(P, K1, a.id, 'feita', 'Pausei.\nCOMO FIZ: Gerenciador > conta Labevic Lingerie > Campanhas > Vendas Labevic > pausar', { sessao: 'sessao-r4-00001' });
    const b = await T(P, { texto: 'No Meta, crie a campanha de leads da Atlas', pc: L, tela: true, revisar: false, pc_confirmado: true });
    const it = (await pollO(P, K1)).o.tarefas.find(x => x.id === b.id);
    conf('24P tarefa sem ficha (Atlas) não recebe receita de outra sem ficha (Labevic); nada guardado sem cliente', it && !/Labevic|Da última vez/i.test(it.texto) && !(await tarefa(P, a.id)).chaveReceita && !Object.keys(await P.receitas()).length, { chave: (await tarefa(P, b.id)).chaveReceita, r: await P.receitas() });
    const [P2] = await setupR();
    await F(P2, 'ficha_cliente', { cliente: 'Herbomel', texto: 'Mel e própolis' });
    const c = await T(P2, { texto: 'No Meta, confira o alerta da conta da Herbomel', pc: L, tela: true, revisar: false, cliente: 'nenhum', pc_confirmado: true });
    await pollO(P2, K1); await passo(P2, K1, c.id, 'abrindo');
    await fimR(P2, K1, c.id, 'feita', 'Sem alerta.\nCOMO FIZ: Gerenciador > Qualidade da conta > Alertas', { sessao: 'sessao-r4-00002' });
    const d = await T(P2, { texto: 'No Meta, veja se há alerta na conta de anúncios', pc: L, tela: true, revisar: false, cliente: 'nenhum', pc_confirmado: true });
    const it2 = (await pollO(P2, K1)).o.tarefas.find(x => x.id === d.id);
    conf('24P cliente "nenhum": sem receita (nem o nome de cliente do pedido guardado)', it2 && !/Herbomel|Da última vez/i.test(it2.texto), it2 && it2.texto.slice(0, 200));
    // com ficha: guarda e usa só o "como fiz" (sem o pedido); "como fiz" com nome conhecido de outro cliente é descartado
    const e = await T(P2, { texto: 'No Meta, confira o orçamento da campanha da Herbomel', pc: G, tela: true, revisar: false, cliente: 'Herbomel' });
    await pollO(P2, K2); await passo(P2, K2, e.id, 'abrindo');
    await fimR(P2, K2, e.id, 'feita', 'ok\nCOMO FIZ: Gerenciador > Campanhas > coluna Orçamento', { sessao: 'sessao-r4-00003' });
    const f = await T(P2, { texto: 'No Meta, confira o público da campanha da Herbomel', pc: G, tela: true, revisar: false, cliente: 'Herbomel' });
    await pollO(P2, K2); await passo(P2, K2, f.id, 'abrindo');
    await fimR(P2, K2, f.id, 'feita', 'ok\nCOMO FIZ: Gerenciador > conta Tulha > Públicos', { sessao: 'sessao-r4-00004' });
    const h = await T(P2, { texto: 'No Meta, ajuste a campanha da Herbomel', pc: G, tela: true, revisar: false, cliente: 'Herbomel' });
    const it3 = (await pollO(P2, K2)).o.tarefas.find(x => x.id === h.id);
    const parte = it3 ? (it3.texto.match(/Da última vez neste PC deu certo assim: ([^\n]*)/) || [])[1] || '' : '';
    conf('24P receita com ficha: só o "como fiz", sem o pedido; "como fiz" que cita outro cliente conhecido (Tulha) não é guardado',
      /coluna Orçamento/.test(parte) && !/pedido|Tulha/i.test(parte) && (await tarefa(P2, f.id)).receitaDescartada === true, { parte, desc: (await tarefa(P2, f.id)).receitaDescartada });
    off = 0;
  }
  { // bug 1: pedido perigoso (apagar) não ganha botão de 1 toque, mesmo com pergunta inocente
    const [P, av] = await setupR();
    const a = await T(P, { texto: 'Apague os 3 anúncios antigos da conta', pc: L, tela: false, revisar: false });
    await pollO(P, K1);
    await fimR(P, K1, a.id, 'pergunta', 'Achei os 3. Posso seguir?\n1) Sim\n2) Não', { sessao: 'sessao-r5-00001' });
    const acts = ((av.at(-1) || {}).opcoes || {}).actions || [];
    conf('24P "Posso seguir?" de um pedido de APAGAR: sem botão e sem token guardado', acts.length === 0 && (await nToques(P)) === 0, acts.map(x => x.label));
    const b = await T(P, { texto: 'organiza os arquivos da pasta', pc: L, tela: false, revisar: false });
    await pollO(P, K1);
    await fimR(P, K1, b.id, 'pergunta', 'Qual pasta?\n1) Downloads\n2) Documentos', { sessao: 'sessao-r5-00002' });
    conf('24P pedido comum continua com botões', ((av.at(-1).opcoes || {}).actions || []).length === 3, av.at(-1).opcoes);
    off = 0;
  }
  { // bug 7: "cancelada" atrasado do empurrão (depois do plano B) é ignorado; o cancelar dele continua valendo
    const [P, av] = await setupR(); const S = 'sessao-r6-00001';
    const h = await T(P, { texto: 'confere o frete na loja', pc: L, tela: true, revisar: false });
    await pollO(P, K1); await passo(P, K1, h.id, 'abrindo', { sessao: S });
    off += 9 * 60e3; await P.vigiar(); await pollO(P, K1, { ids: [h.id] });
    off += 2 * 60e3; await pollO(P, K1, { ids: [] });          // plano B: servidor já mandou a continuação
    const n = av.length;
    const r0 = await fimR(P, K1, h.id, 'cancelada', '', { sessao: S });   // o "cancelada" do empurrão chega atrasado
    const t = await tarefa(P, h.id);
    const r = await passo(P, K1, h.id, 'outro caminho');
    conf('24P resultado atrasado do empurrão não mata a continuação', r0.o.ignorado && t.estado !== 'cancelada' && !r.o.cancelar && av.length === n, { estado: t.estado, r: r.o });
    await F(P, 'cancelar_tarefa_pc', { id: h.id });
    await fimR(P, K1, h.id, 'cancelada', '', { sessao: S });
    conf('24P cancelar do Leonardo depois disso continua cancelando', (await tarefa(P, h.id)).estado === 'cancelada', (await tarefa(P, h.id)).estado);
    off = 0;
  }
  { // bug 8: lembrete de 15 min substitui o aviso (mesmo seq) e leva botões novos; os velhos param de valer
    const [P, av] = await setupR();
    const a = await T(P, { texto: 'organiza os arquivos da pasta', pc: L, tela: false, revisar: false });
    await pollO(P, K1);
    await fimR(P, K1, a.id, 'pergunta', 'Qual pasta?\n1) Downloads\n2) Documentos', { sessao: 'sessao-r7-00001' });
    const q = av.at(-1);
    off += 16 * 60e3; await P.vigiar();
    const l = av.filter(x => /esperando você/.test(x.titulo)).at(-1) || {};
    const acts = (l.opcoes || {}).actions || [];
    conf('24P lembrete com o mesmo seq leva botões novos (2 tokens vivos + "Deixar pra lá")', l.opcoes && l.opcoes.seq === q.opcoes.seq && acts.length === 3 && acts[0].url !== q.opcoes.actions[0].url && (await nToques(P)) === 3, { lembrete: l.opcoes });
    const velho = await toque(P, q.opcoes.actions[0].url);
    conf('24P botão do aviso velho não vale mais', !/^Respondido/.test(await velho.text()) && (await tarefa(P, a.id)).estado === 'pergunta', '');
    const novoT = acts[0] ? await (await toque(P, acts[0].url)).text() : '';
    conf('24P botão do lembrete responde', /^Respondido: 1\) Downloads/.test(novoT) && (await tarefa(P, a.id)).estado === 'fila', novoT);
    off = 0;
  }
  { // bug 4: erro passageiro sem sessão: a retentativa leva a mesma ficha do cliente
    const [P] = await setupR();
    await F(P, 'ficha_cliente', { cliente: 'Herbomel', texto: 'Endereço: Rua do Mel 10. Perfil do Google: HerboMel Natural.' });
    const a = await T(P, { texto: 'Atualize a planilha de preços da Herbomel', pc: G, tela: false, revisar: false, cliente: 'Herbomel' });
    const it1 = (await pollO(P, K2)).o.tarefas.find(x => x.id === a.id);
    const r = await fimR(P, K2, a.id, 'erro', 'Erro: 503 Service Unavailable ao salvar.');
    const it2 = (await pollO(P, K2)).o.tarefas.find(x => x.id === a.id);
    conf('24P retentativa sem sessão leva a mesma ficha do cliente', r.o.retentou && it1 && it2 && /Rua do Mel/.test(it1.texto) && /Rua do Mel/.test(it2.texto), { r: r.o, segunda: it2 && it2.texto });
    await fimR(P, K2, a.id, 'feita', 'ok');
    conf('24P depois da entrega final a ficha sai da tarefa', !(await tarefa(P, a.id)).extra, '');
    off = 0;
  }
  { // extra: volta marcada some quando a tarefa vira erro (perdida) e quando o PC é esquecido
    const [P] = await setupR(); const S = 'sessao-rx-00001';
    const a = await T(P, { texto: 'confere se o vídeo subiu no site', pc: L, tela: false, revisar: false });
    await pollO(P, K1); await passo(P, K1, a.id, 'abrindo', { sessao: S });
    await fimR(P, K1, a.id, 'feita', 'Enviei o vídeo; está processando, aguardando terminar o upload.', { sessao: S });
    conf('24P (extra) entrega "aguardando" marca a volta', !!(await tarefa(P, a.id)).voltar, (await tarefa(P, a.id)).voltar);
    await F(P, 'ajustar_pc', { pc: L, esquecer: true });
    conf('24P (extra) PC esquecido: a volta marcada sai', !(await tarefa(P, a.id)).voltar, (await tarefa(P, a.id)).voltar);
    const [P2] = await setupR();
    const b = await T(P2, { texto: 'confere se o vídeo subiu no site', pc: L, tela: false, revisar: false });
    await pollO(P2, K1); await passo(P2, K1, b.id, 'abrindo', { sessao: S });
    await fimR(P2, K1, b.id, 'feita', 'Enviei o vídeo; está processando, aguardando terminar o upload.', { sessao: S });
    off += 11 * 60e3; await P2.vigiar();   // a volta reabre a tarefa (fila → rodando)
    await pollO(P2, K1); await passo(P2, K1, b.id, 'conferindo');
    off += 60 * 60e3; await pollO(P2, K1, { ids: [] });   // conector reiniciou: a tarefa some do PC
    const tb = await tarefa(P2, b.id);
    conf('24P (extra) tarefa que vira erro (conector reiniciou) não fica com volta marcada', tb.estado === 'erro' && !tb.voltar, { estado: tb.estado, voltar: tb.voltar });
    off = 0;
  }
}
{ // 25S (18/12) perguntas que dormem (revisor R7), lembrete repete a pergunta (R2), "o que melhorar" conta tarefas (R1),
  // gasto do "cancelada" atrasado do empurrão (R6).
  const E = await import('../src/esteira.js');
  const fimS = (P, k, id, estado, resposta, extra = {}) => P.rota(req({ id, estado, resposta, ...extra }, k), '/pc/resultado', U);
  const ir = ms => { off += ms - Date.now(); };
  const hora = h => { const n = Date.now(); let d = n - n % 3600e3; while (E.horaBRnum(d) !== h) d += 3600e3; return d; };
  const LEMB = /esperando você|Bom dia|Último aviso|encerradas|dinheiro/;
  async function cena(hIni, pergunta, horas, pedido = 'Organizar as fotos') {
    const P = novo(); const av = [];
    P.c.avisarCelular = async function (texto, titulo, extra) { av.push({ texto, titulo, extra, n: arguments.length, h: E.horaBRnum(Date.now()) }); };
    await ligar(P, K1, 'Leonardo', L); await ligar(P, K2, 'DESKTOP-UU83OER', G);
    ir(hora(hIni));
    const a = await T(P, { texto: pedido, pc: L, tela: false, revisar: false });
    await poll(P, K1);
    await fimS(P, K1, a.id, 'pergunta', pergunta, { sessao: 'sessao-25s-0001' });
    const t0 = Date.now(); const q = av.find(x => /ergunta do/.test(x.titulo)); av.length = 0;
    for (let m = 1; m <= horas * 4; m++) { const ag = t0 + m * 15 * 60e3 + 1000; ir(ag); await E.vigiar(P, ag); }
    return { P, a, q, lem: av.filter(x => LEMB.test(x.titulo)) };
  }
  { // A) pergunta à 1 h da manhã: nada de noite; 7 h aviso único; acordado a cada 3 h (máx. 4); último aviso e encerra de manhã
    const { a, lem } = await cena(1, 'Qual pasta uso? 1) Fotos 2) Imagens', 32);
    const fora = lem.filter(x => x.h < 7 || x.h >= 23);
    conf('25S nenhum lembrete fora das 7 h às 23 h', !fora.length, fora.map(x => x.h + 'h ' + x.titulo));
    const manha = lem.filter(x => /^Bom dia/.test(x.titulo));
    conf('25S às 7 h: aviso único da manhã, sem seq, com P1, o PC, a pergunta e as opções', manha.length === 2 && manha[0].h === 7 && !(manha[0].extra && manha[0].extra.seq) &&
      /P1 · PC do Leonardo/.test(manha[0].texto) && /Qual pasta uso\?/.test(manha[0].texto) && /1\) Fotos · 2\) Imagens/.test(manha[0].texto), manha);
    const tres = lem.filter(x => /esperando você/.test(x.titulo)).map(x => x.h);
    conf('25S acordado: lembrete a cada 3 h, no máximo 4 (10, 13, 16, 19 h)', JSON.stringify(tres) === '[10,13,16,19]', tres);
    conf('25S manhã seguinte (30 h): o aviso das 7 h já diz "último aviso"', /último aviso: encerra em 1 h/.test(manha[1].texto) && manha[1].h === 7, manha[1]);
    const enc = lem.find(x => /encerradas/.test(x.titulo));
    conf('25S encerra só 1 h depois do último aviso, de dia (8 h)', enc && enc.h === 8, lem.map(x => x.h + 'h ' + x.titulo));
  }
  { // B) pergunta às 10 h: 15 min (mesmo seq, com a pergunta e as opções: R2), 3 em 3 h; último aviso 23 h depois; encerra às 10 h
    const { q, lem } = await cena(10, 'Posso juntar as fotos de outubro e novembro numa pasta só? 1) Sim 2) Não', 25);
    const l1 = lem[0] || {};
    conf('25S (R2) lembrete de 15 min: mesmo seq do aviso da pergunta e repete a pergunta e as opções', q && l1.extra && l1.extra.seq === q.extra.seq && /esperando você/.test(l1.titulo) &&
      /juntar as fotos/.test(l1.texto) && /1\) Sim · 2\) Não/.test(l1.texto), l1);
    conf('25S horas dos avisos: 10, 13, 16, 19, manhã 7, último 9, encerra 10', JSON.stringify(lem.map(x => x.h)) === '[10,13,16,19,7,9,10]', lem.map(x => x.h + 'h ' + x.titulo));
    const ult = lem.find(x => /^Último aviso/.test(x.titulo)) || {};
    conf('25S último aviso: mesmo seq e com a pergunta', ult.extra && ult.extra.seq === q.extra.seq && /juntar as fotos/.test(ult.texto), ult);
  }
  { // C) pergunta às 23h30: último aviso às 22h30; às 23h30 dorme → encerra só às 7 h
    const P = novo(); const av = [];
    P.c.avisarCelular = async function (texto, titulo) { av.push({ titulo, texto, h: E.horaBRnum(Date.now()) }); };
    await ligar(P, K1, 'Leonardo', L);
    ir(hora(23) + 30 * 60e3);
    const a = await T(P, { texto: 'Organizar as fotos', pc: L, tela: false, revisar: false });
    await poll(P, K1); await fimS(P, K1, a.id, 'pergunta', 'Qual pasta? 1) A 2) B', { sessao: 'sessao-25s-0002' });
    const t0 = Date.now(); av.length = 0;
    for (let m = 1; m <= 32 * 4; m++) { const ag = t0 + m * 15 * 60e3 + 1000; ir(ag); await E.vigiar(P, ag); }
    // Revisor BS: a que encerra na volta das 7 h vai dentro do bom dia (um aviso só às 7 h).
    const ult = av.find(x => /^Último aviso/.test(x.titulo)), enc = av.find(x => /encerradas/.test(x.titulo) || (x.h === 7 && /^Bom dia/.test(x.titulo) && /Encerradas \(24 h/.test(x.texto)));
    conf('25S pergunta das 23h30: último aviso às 22 h e encerra às 7 h (não de madrugada)', ult && ult.h === 22 && enc && enc.h === 7, av.map(x => x.h + 'h ' + x.titulo));
  }
  { // D) pergunta com dinheiro à 1 h: os 30 min só de 7 h às 23 h
    const { lem } = await cena(1, 'A campanha está ativa gastando R$ 30 por dia. Pauso? 1) Sim 2) Não', 20, 'Conferir a campanha da loja');
    const din = lem.filter(x => /dinheiro/.test(x.titulo)).map(x => x.h);
    conf('25S dinheiro: lembretes de 30 min só acordado (8 vezes, das 7h30 em diante)', din.length === 8 && din.every(h => h >= 7 && h < 23), din);
  }
  { // R1: 3 perguntas da MESMA tarefa contam 1; 3 tarefas diferentes contam 3
    const P = novo(); await ligar(P, K1, 'Leonardo', L);
    const a = await T(P, { texto: 'Confira os arquivos da pasta X', pc: L, tela: false, sem_insistir: true });
    await poll(P, K1, { ids: [] });
    for (let i = 0; i < 3; i++) {
      await fimS(P, K1, a.id, 'pergunta', 'Qual pasta? 1) A 2) B', { sessao: 'sessao-25s-0003' });
      await F(P, 'responder_tarefa_pc', { id: a.id, texto: 'A' });
      await poll(P, K1, { ids: [a.id] });
    }
    const um = E.resumoProblemas(await P.problemas()).find(x => x.tipo === 'pergunta') || {};
    conf('25S (R1) 1 tarefa com 3 perguntas conta 1 e não entra no "para melhorar"', um.vezes === 1 && !/\(\dx\)/.test(E.linhaMelhorar(E.resumoProblemas(await P.problemas()))), um);
    for (let i = 0; i < 2; i++) {
      const b = await T(P, { texto: 'Confira os arquivos da pasta X', pc: L, tela: false, sem_insistir: true });
      await poll(P, K1, { ids: [] }); await fimS(P, K1, b.id, 'pergunta', 'Qual pasta? 1) A 2) B', { sessao: 'sessao-25s-0004' });
    }
    const tres = E.resumoProblemas(await P.problemas()).find(x => x.tipo === 'pergunta') || {};
    conf('25S (R1) 3 tarefas diferentes contam 3', tres.vezes === 3 && /\(3x\)/.test(E.linhaMelhorar(E.resumoProblemas(await P.problemas()))), tres);
    conf('25S (R1) evento sem id conta cada um', E.resumoProblemas([{ quando: Date.now(), tipo: 'erro', chave: 'x' }, { quando: Date.now(), tipo: 'erro', chave: 'x' }])[0].vezes === 2);
  }
  { // R6: o "cancelada" atrasado do empurrão é ignorado, mas o gasto dele entra no gasto_pc
    const P = novo(); await ligar(P, K1, 'Leonardo', L); const S = 'sessao-25s-0005';
    const passo = (id, linha, extra = {}) => P.rota(req({ id, linha, ...extra }, K1), '/pc/andamento', U);
    ir(hora(10));
    const h = await T(P, { texto: 'confere o frete na loja', pc: L, tela: true, revisar: false });
    await poll(P, K1); await passo(h.id, 'abrindo', { sessao: S });
    off += 9 * 60e3; await P.vigiar(); await poll(P, K1, { ids: [h.id] });
    off += 2 * 60e3; await poll(P, K1, { ids: [] });
    const r0 = await fimS(P, K1, h.id, 'cancelada', '', { sessao: S, gasto: { custo_usd: 1.5, rodadas: 10, entrada: 1000 } });
    const g = await F(P, 'gasto_pc', {});
    conf('25S (R6) resultado atrasado ignorado e o US$ 1,50 entra no gasto', r0.o.ignorado && ((g.total || {}).custo || 0) === 1.5 && (await ver(P, h.id)).estado !== 'cancelada', { r0: r0.o, total: g.total });
  }
  off = 0;
}

{ // 25T: fila sem vaga invisível (prova R10 do revisor R). PC cheio (livres = 0) com tarefa esperando vaga.
  const { VIGIA } = await import('../src/esteira.js');
  const tarefa = async (P, id) => (await P.tarefas()).find(x => x.id === id);
  async function setupT() {
    const P = novo(); const av = [];
    P.c.avisarCelular = async (texto, titulo, opcoes) => { if (!/^Resumo/.test(titulo)) av.push({ texto, titulo, opcoes }); return { ok: true }; };
    await ligar(P, K1, 'Leonardo', L); await ligar(P, K2, 'DESKTOP-UU83OER', G);
    return [P, av];
  }
  const cheio = { rodando: 10, livres: 0 };
  { // R10: 3 h na fila do PC cheio → avisos (1 por hora), a tarefa nunca muda de PC
    const [P, av] = await setupT();
    const pc1 = (await P.pcs()).find(p => p.apelido === L).id;
    const a = await T(P, { texto: 'Renomeie os arquivos da pasta X', pc: L, tela: false });
    await poll(P, K1, { ids: [], ...cheio });
    let primeiro = null;
    for (let m = 0; m < 180; m += 5) {
      off += 5 * 60e3;
      await poll(P, K1, { ids: [a.id], ...cheio }); await poll(P, K2, { ids: [], rodando: 0, livres: 10 });
      await P.vigiar();
      if (!primeiro && av.length) primeiro = m + 5;
    }
    const t = await tarefa(P, a.id);
    const c = av.filter(x => /cheio/.test(x.titulo));
    conf('25T R10: PC cheio com tarefa esperando vaga avisa (1 por hora, não mais)', c.length === 3 && c.length === av.length && primeiro >= 15 && primeiro <= 20, { n: av.length, primeiro, t: av.map(x => x.titulo) });
    conf('25T aviso diz rodando, esperando, a mais velha e as vagas do outro PC', /^PC do Leonardo cheio: 10 rodando, 1 esperando \(a mais velha há \d+ min\)\./.test(c[0].texto) && /PC Gabriela tem 10 vagas/.test(c[0].texto), c[0].texto);
    conf('25T aviso sai com seq pc-cheio-<id do PC>', c[0].opcoes && c[0].opcoes.seq === 'pc-cheio-' + pc1, c[0].opcoes);
    conf('25T tarefa nunca muda de PC (continua na fila do PC do Leonardo)', t.estado === 'fila' && (t.pc || 'pc1') === pc1, { estado: t.estado, pc: t.pc });
    const r = await ver(P, a.id);
    conf('25T ver_tarefa_pc mostra a posição na fila', r.fila === 'posição na fila: 1 de 1 (PC sem vaga)', r);
    off = 0;
  }
  { // agente antigo (sem livres) e VIGIA.PC_CHEIO = false: nada muda
    for (const caso of ['antigo', 'desligado']) {
      const [P, av] = await setupT();
      if (caso === 'desligado') VIGIA.PC_CHEIO = false;
      const a = await T(P, { texto: 'Renomeie os arquivos da pasta Y', pc: L, tela: false });
      const corpo = caso === 'antigo' ? { rodando: 10 } : cheio;
      await poll(P, K1, { ids: [], ...corpo });
      for (let m = 0; m < 60; m += 5) { off += 5 * 60e3; await poll(P, K1, { ids: [a.id], ...corpo }); await P.vigiar(); }
      const r = await ver(P, a.id);
      conf('25T ' + (caso === 'antigo' ? 'agente antigo sem livres' : 'PC_CHEIO = false') + ': sem aviso e sem posição', av.length === 0 && !r.fila, { av, fila: r.fila });
      VIGIA.PC_CHEIO = true; off = 0;
    }
  }
  { // posição N de M (a mais velha é a 1) e tarefa_no_pc também mostra
    const [P] = await setupT();
    const a = await T(P, { texto: 'Copie a pasta A', pc: L, tela: false });
    await poll(P, K1, { ids: [], ...cheio });
    const b = await T(P, { texto: 'Copie a pasta B', pc: L, tela: false });
    await poll(P, K1, { ids: [a.id], ...cheio });
    const ra = await ver(P, a.id), rb = await ver(P, b.id);
    conf('25T posição na fila: 1 de 2 e 2 de 2', /^posição na fila: 1 de 2/.test(ra.fila) && /^posição na fila: 2 de 2/.test(rb.fila), [ra.fila, rb.fila]);
    // nova tarefa com o PC esperando (long poll): a resposta do tarefa_no_pc já diz a posição
    const espera = poll(P, K1, { ids: [a.id, b.id], ...cheio });
    await new Promise(r => setTimeout(r, 5));
    const c = await T(P, { texto: 'Copie a pasta C', pc: L, tela: false });
    await espera;
    conf('25T tarefa_no_pc mostra a posição quando o PC está sem vaga', /^posição na fila: 3 de 3/.test(c.fila || ''), c);
    await and(P, K1, a.id);   // a começou (pegou vaga): sai da fila
    const rb2 = await ver(P, b.id);
    conf('25T a que começou sai da fila (a outra sobe)', /^posição na fila: 1 de 2/.test(rb2.fila) && !(await ver(P, a.id)).fila, rb2.fila);
  }
  { // empurrão mais cedo (metade do limite) só com fila esperando vaga; manutenção fica fora
    const S = 'sessao-cheio-00001';
    const passoS = (P, id) => P.rota(req({ id, linha: 'abrindo a pasta', sessao: S }, K1), '/pc/andamento', U);
    for (const comFila of [true, false]) {
      const [P] = await setupT();
      const a = await T(P, { texto: 'Organize os arquivos da pasta Z', pc: L, tela: false, revisar: false });
      await poll(P, K1, { ids: [], rodando: 10, livres: comFila ? 0 : 3 });
      await passoS(P, a.id);
      const b = await T(P, { texto: 'Liste os arquivos da pasta W', pc: L, tela: false });
      await poll(P, K1, { ids: [a.id], rodando: 10, livres: comFila ? 0 : 3 });
      const lim = (await import('../src/esteira.js')).limiteTravou(await tarefa(P, a.id));
      off += lim / 2 + 60e3;
      await poll(P, K1, { ids: [a.id, b.id], rodando: 10, livres: comFila ? 0 : 3 });
      const v = await P.vigiar();
      const emp = (v.empurradas || []).includes(a.id);
      conf('25T ' + (comFila ? 'com fila: empurra na metade do limite' : 'sem fila: na metade do limite ainda não empurra'), emp === comFila, v);
      off = 0;
    }
  }
  { // na entrega, a continuação (resposta dele) vai na frente da tarefa nova de arquivos
    const [P] = await setupT();
    const a = await T(P, { texto: 'Organize as fotos da pasta K', pc: L, tela: false, revisar: false });
    await poll(P, K1, { ids: [], ...cheio });
    await P.rota(req({ id: a.id, estado: 'pergunta', resposta: 'Qual pasta? 1) K1 2) K2', sessao: 'sessao-ordem-0001' }, K1), '/pc/resultado', U);
    const b = await T(P, { texto: 'Liste os arquivos da pasta N', pc: L, tela: false });
    await F(P, 'responder_tarefa_pc', { id: a.id, texto: 'K1' });
    const r = await poll(P, K1, { ids: [], ...cheio });
    conf('25T entrega: continuação da resposta vai na frente da nova', ids(r).join(',') === 'continuar:' + a.id + ',nova:' + b.id, ids(r));
    VIGIA.PC_CHEIO = false;
    const a2 = await T(P, { texto: 'Organize as fotos da pasta Q', pc: L, tela: false, revisar: false });
    await poll(P, K1, { ids: [], ...cheio });
    await P.rota(req({ id: a2.id, estado: 'pergunta', resposta: 'Qual? 1) Q1 2) Q2', sessao: 'sessao-ordem-0002' }, K1), '/pc/resultado', U);
    const b2 = await T(P, { texto: 'Liste os arquivos da pasta M', pc: L, tela: false });
    await F(P, 'responder_tarefa_pc', { id: a2.id, texto: 'Q1' });
    const r2 = await poll(P, K1, { ids: [], ...cheio });
    conf('25T PC_CHEIO = false: ordem de chegada (como antes)', ids(r2).join(',') === 'nova:' + b2.id + ',continuar:' + a2.id, ids(r2));
    VIGIA.PC_CHEIO = true;
  }
}
{ // 25U (18/12) revisor R: R9 pergunta "não achei, onde está?" procura sozinha antes (1 vez); R8 conferente no responder_tarefa_pc
  const ORIG = 'https://painel-teste.exemplo.workers.dev';
  const rq = (body, k, path = '/pc/pedidos') => ({ ...req(body, k), url: ORIG + path, method: 'POST' });
  const pollO = (P, k, corpo = {}) => P.rota(rq(corpo, k), '/pc/pedidos', U);
  const fimU = (P, k, id, estado, resposta, extra = {}) => P.rota(rq({ id, estado, resposta, ...extra }, k, '/pc/resultado'), '/pc/resultado', U);
  const tarefa = async (P, id) => (await P.tarefas()).find(x => x.id === id);
  const nToques = async P => Object.keys((await P.s.get('pcToques')) || {}).length;
  const S = 'sessao-u-000001';
  async function setupU() {
    const P = novo(); const av = [];
    P.c.avisarCelular = async (texto, titulo, opcoes) => { av.push({ texto, titulo, opcoes }); return { ok: true }; };
    await ligar(P, K1, 'Leonardo', L); await ligar(P, K2, 'DESKTOP-UU83OER', G);
    await pollO(P, K1);
    return [P, av];
  }
  // roda uma tarefa até a pergunta e devolve a resposta do servidor + a tarefa + o que foi ao PC
  async function perguntou(pedido, resposta, extraT = {}, extraR = { sessao: S }) {
    const [P, av] = await setupU();
    const a = await T(P, { texto: pedido, pc: L, tela: false, revisar: false, ...extraT });
    await pollO(P, K1);
    const r = await fimU(P, K1, a.id, 'pergunta', resposta, extraR);
    const itens = (await pollO(P, K1, { ids: [] })).o.tarefas || [];
    return { P, av, a, r: r.o, t: await tarefa(P, a.id), itens };
  }
  { // R9: insiste uma vez
    const x = await perguntou('Ache o vídeo bruto do mel na pasta do cliente', 'Não encontrei o vídeo na pasta. Onde ele está? 1) Pasta A 2) Pasta B');
    const it = x.itens.find(i => i.id === x.a.id);
    conf('25U pergunta "não encontrei, onde está?" com sessão: insiste (fica na fila, sem aviso nem botão)',
      x.r.insistiu && x.t.estado === 'fila' && x.av.filter(v => /ergunta/.test(v.titulo)).length === 0 && (await nToques(x.P)) === 0, { r: x.r, estado: x.t.estado, av: x.av.map(v => v.titulo) });
    conf('25U a continuação manda procurar sozinho (ficha, pastas, histórico, 3 caminhos) na mesma sessão',
      it && it.tipo === 'continuar' && it.sessao === S && /Antes de perguntar ao Leonardo, procure sozinho/.test(it.texto) && /3 caminhos/.test(it.texto), it);
    conf('25U anota "insistiu" no que melhorar', (await x.P.problemas()).some(p => p.tipo === 'insistiu' && p.id === x.a.id), await x.P.problemas());
    const r2 = await fimU(x.P, K1, x.a.id, 'pergunta', 'Não encontrei mesmo. Tentei a ficha, a pasta do cliente e o histórico. Onde ele está? 1) Pasta A 2) Pasta B', { sessao: S });
    const t2 = await tarefa(x.P, x.a.id);
    conf('25U segunda vez (já insistiu): vai para ele com aviso de pergunta e botões', !r2.o.insistiu && t2.estado === 'pergunta' && x.av.some(v => /ergunta/.test(v.titulo)) && (await nToques(x.P)) === 3, { r: r2.o, av: x.av.map(v => v.titulo) });
  }
  const casos = [
    ['dinheiro', 'Ache a campanha do mel no gerenciador', 'Não encontrei a campanha. Qual verba diária uso?'],
    ['código (DO_LEONARDO)', 'Ache a planilha de pedidos no Drive', 'Não consegui entrar: o Google pediu o código de verificação enviado por SMS. Qual é?'],
    ['escolha de gosto', 'Ache a foto de capa do cliente', 'Não achei a foto marcada como capa. Qual você prefere? 1) A do pote 2) A da colmeia'],
    ['aprovação', 'Ache o texto do anúncio novo', 'Não encontrei a versão final do texto. Você aprova o rascunho? 1) Sim 2) Não'],
    ['pedido perigoso (apagar)', 'Apague os arquivos velhos da pasta do cliente', 'Não encontrei a pasta dos arquivos velhos. Onde ela está?'],
    ['espera de fora', 'Ache o relatório do upload', 'Não foi possível ainda: o upload está processando, aguardando terminar. Espero?'],
  ];
  for (const [nome, pedido, resposta] of casos) {
    const x = await perguntou(pedido, resposta);
    conf('25U pergunta com ' + nome + ': não insiste, vai direto para ele', !x.r.insistiu && x.t.estado === 'pergunta' && x.av.some(v => /ergunta/.test(v.titulo)), { r: x.r, estado: x.t.estado });
  }
  { const x = await perguntou('Ache o vídeo bruto do mel na pasta do cliente', 'Não encontrei o vídeo. Onde ele está?', {}, {});
    conf('25U pergunta sem sessão: não insiste', !x.r.insistiu && x.t.estado === 'pergunta', x.r); }
  { const x = await perguntou('Ache o vídeo bruto do mel na pasta do cliente', 'Não encontrei o vídeo. Onde ele está?', { sem_insistir: true });
    conf('25U sem_insistir desliga também na pergunta', !x.r.insistiu && x.t.estado === 'pergunta', x.r); }
  { const x = await perguntou('Ache o vídeo bruto do mel na pasta do cliente', 'Não encontrei o vídeo no tempo. Onde ele está?', {}, { sessao: S, limite_tipo: true });
    conf('25U pergunta por limite do tipo: continua sozinha pelo caminho dela (não insiste)', !x.r.insistiu && x.r.continuou, x.r); }
  { // R8: conferente no responder_tarefa_pc
    const [P] = await setupU();
    await F(P, 'ficha_cliente', { cliente: 'Herbomel', sinais: ['Rua das Abelhas, 10'], texto: 'Mel de teste.' });
    await F(P, 'ficha_cliente', { cliente: 'Mineirita', sinais: ['Rua do Queijo, 5'], texto: 'Queijo de teste.' });
    const a = await T(P, { texto: 'Atualize o endereço do anúncio', pc: L, tela: false, cliente: 'Mineirita', revisar: false });
    await pollO(P, K1);
    await fimU(P, K1, a.id, 'pergunta', 'Qual endereço uso?', { sessao: S });
    const antes = (await P.problemas()).filter(p => p.tipo === 'cliente_misturado').length;
    const r = await F(P, 'responder_tarefa_pc', { id: a.id, texto: 'Use Rua das Abelhas, 10' });
    let itens = (await pollO(P, K1, { ids: [] })).o.tarefas || [];
    conf('25U responder com dado de outro cliente: recusa (conferente), nada vai ao PC e a pergunta continua',
      /conferente/.test(r.erro || '') && /Herbomel/.test(r.erro) && !itens.some(i => /Abelhas/.test(i.texto || '')) && (await tarefa(P, a.id)).estado === 'pergunta', { r, itens });
    conf('25U anota cliente_misturado', (await P.problemas()).filter(p => p.tipo === 'cliente_misturado').length === antes + 1, await P.problemas());
    const r2 = await F(P, 'responder_tarefa_pc', { id: a.id, texto: 'Use Rua das Abelhas, 10', cliente_confirmado: true });
    itens = (await pollO(P, K1, { ids: [] })).o.tarefas || [];
    conf('25U com cliente_confirmado = true passa', !r2.erro && itens.some(i => /Abelhas/.test(i.texto || '')), { r2, itens });
    const b = await T(P, { texto: 'Atualize o endereço do anúncio', pc: L, tela: false, cliente: 'Mineirita', revisar: false });
    await pollO(P, K1, { ids: [a.id] });
    await fimU(P, K1, b.id, 'pergunta', 'Qual endereço uso?', { sessao: S });
    const r3 = await F(P, 'responder_tarefa_pc', { id: b.id, texto: 'Use Rua do Queijo, 5' });
    conf('25U dado do próprio cliente passa', !r3.erro, r3);
    const c = await T(P, { texto: 'Renomeie os arquivos da pasta X', pc: L, tela: false, cliente: 'nenhum' });
    await pollO(P, K1, { ids: [a.id, b.id] });
    await fimU(P, K1, c.id, 'pergunta', 'Qual nome uso?', { sessao: S });
    const r4 = await F(P, 'responder_tarefa_pc', { id: c.id, texto: 'Ponha Rua das Abelhas no nome' });
    conf('25U tarefa sem cliente: não confere', !r4.erro, r4);
    const sch = (await import('../src/pc.js')).PC_FERRAMENTAS.find(f => f.name === 'responder_tarefa_pc');
    conf('25U schema do responder_tarefa_pc tem cliente_confirmado', !!sch.inputSchema.properties.cliente_confirmado, sch.inputSchema.properties);
  }
  off = 0;
}
{ // 26 (18/12) PC cheio de madrugada não avisa (só 7 h às 23 h)
  const { horaBRnum } = await import('../src/esteira.js');
  const P = novo(); const av = [];
  P.c.avisarCelular = async (texto, titulo, opcoes) => { if (!/^Resumo/.test(titulo)) av.push({ texto, titulo, opcoes }); return { ok: true }; };
  await ligar(P, K1, 'Leonardo', L); await ligar(P, K2, 'DESKTOP-UU83OER', G);
  const base = off; while (horaBRnum(Date.now()) !== 1) off += 3600e3;
  const a = await T(P, { texto: 'Renomeie os arquivos da pasta Y', pc: L, tela: false });
  await poll(P, K1, { ids: [], rodando: 10, livres: 0 });
  for (let m = 0; m < 60; m += 5) { off += 5 * 60e3; await poll(P, K1, { ids: [a.id], rodando: 10, livres: 0 }); await P.vigiar(); }
  conf('PC cheio à 1 h da manhã: nenhum aviso', !av.some(x => /cheio/.test(x.titulo)), av.map(x => x.titulo));
  off = base;
}
{ // 27W (18/12) revisor V: V1 pergunta que pede licença não insiste; V2 render de vídeo fora do editor não é empurrado; V3 madrugada quieta
  const E = await import('../src/esteira.js');
  const ORIG = 'https://painel-teste.exemplo.workers.dev';
  const rq = (body, k, path = '/pc/pedidos') => ({ ...req(body, k), url: ORIG + path, method: 'POST' });
  const pollO = (P, k, corpo = {}) => P.rota(rq(corpo, k), '/pc/pedidos', U);
  const fimW = (P, k, id, estado, resposta, extra = {}) => P.rota(rq({ id, estado, resposta, ...extra }, k, '/pc/resultado'), '/pc/resultado', U);
  const andW = (P, k, id, linha, sessao) => P.rota(rq({ id, linha, sessao }, k, '/pc/andamento'), '/pc/andamento', U);
  const tarefa = async (P, id) => (await P.tarefas()).find(x => x.id === id);
  const base = off;
  const ir = ms => { off += ms - Date.now(); };
  const hora = h => { const n = Date.now(); let d = n - n % 3600e3; while (E.horaBRnum(d) !== h) d += 3600e3; return d; };
  async function setupW() {
    const P = novo(); const av = [];
    P.c.avisarCelular = async (texto, titulo, extra) => { av.push({ texto, titulo, extra, h: E.horaBRnum(Date.now()) }); return { ok: true }; };
    await ligar(P, K1, 'Leonardo', L); await ligar(P, K2, 'DESKTOP-UU83OER', G);
    await pollO(P, K1); await pollO(P, K2);
    return [P, av];
  }
  // V1: pergunta "não achei" que pede licença para mexer vai direto a ele
  const casos = [
    ['urgente: pausar campanha', 'Pause agora a campanha Mel 800g da Herbomel no gerenciador', 'Não encontrei a campanha "Mel 800g". Qual delas eu pauso? 1) Mel SP 2) Mel MG', true],
    ['trocar endereço', 'Confira o Perfil do Google da Evo Garage', 'Não encontrei o endereço da ficha no Perfil: lá está outro endereço. Troco pelo da ficha? 1) Sim 2) Não', true],
    ['postagem', 'Prepare o reel da Labevic no Instagram', 'Não achei a capa do reel. Faço a postagem sem capa? 1) Sim 2) Não', true],
    ['cancelar', 'Confira os pedidos da Loja Integrada', 'Não encontrei o pedido 123 no sistema. Cancelo o pedido na loja? 1) Sim 2) Não', false],
    ['sobrescrever', 'Organize os vídeos da Herbomel no Drive', 'Não encontrei a versão final nova. Sobrescrevo o arquivo antigo com o rascunho? 1) Sim 2) Não', true],
    ['pix', 'Confira as faturas da Atlas', 'Não encontrei o boleto. Faço o pix pelo QR code? 1) Sim 2) Não', true],
    ['onde + licença', 'Ache a planilha de pedidos', 'Não encontrei a planilha. Onde ela está? Ou posso criar uma nova?', false],
    ['onde + urgente', 'Pause a campanha do mel no gerenciador', 'Não encontrei a campanha do mel. Onde ela está?', true]
  ];
  for (const [nome, pedido, pergunta, tela] of casos) {
    const [P, av] = await setupW();
    const a = await T(P, { texto: pedido, pc: L, tela, revisar: false, pc_confirmado: true, cliente: 'nenhum' });
    await pollO(P, K1);
    const r = await fimW(P, K1, a.id, 'pergunta', pergunta, { sessao: 'sessao-27w-v1-0001' });
    const t = await tarefa(P, a.id);
    conf('27W V1 ' + nome + ': pergunta que pede licença vai direto ao Leonardo (sem insistir)',
      !r.o.insistiu && t.estado === 'pergunta' && av.some(x => /ergunta/.test(x.titulo)), { r: r.o, estado: t.estado, urgente: t.urgente });
  }
  { // controle: "onde está / qual pasta" continua insistindo, e a continuação proíbe mexer sem ele
    const [P] = await setupW();
    const a = await T(P, { texto: 'Ache o relatório de pedidos na pasta do cliente', pc: L, tela: false, revisar: false, cliente: 'nenhum' });
    await pollO(P, K1);
    const r = await fimW(P, K1, a.id, 'pergunta', 'Não encontrei o relatório. Em qual pasta ele está? 1) Pasta A 2) Pasta B', { sessao: 'sessao-27w-v1-0002' });
    const it = ((await pollO(P, K1, { ids: [] })).o.tarefas || []).find(i => i.id === a.id);
    conf('27W V1 "em qual pasta está?" continua insistindo uma vez', r.o.insistiu && (await tarefa(P, a.id)).estado === 'fila', r.o);
    conf('27W V1 a continuação diz para não publicar, apagar, pagar, enviar nem trocar nada sem ele',
      it && /Não publique, apague, pague, envie nem troque nada sem o Leonardo/.test(it.texto), it);
  }
  // V2: render de vídeo fora do editor (peso forte, 30 min) com PC cheio não é empurrado
  {
    const [P] = await setupW();
    const S = 'sessao-27w-v2-0001';
    const a = await T(P, { texto: 'Renderize o vídeo final da Herbomel em 4K com ffmpeg e salve na pasta', pc: L, tela: false, peso: 'forte', revisar: false, cliente: 'nenhum' });
    await pollO(P, K1, { ids: [], rodando: 10, livres: 0 });
    await andW(P, K1, a.id, 'ffmpeg -i bruto.mp4 ... (render)', S);
    const b = await T(P, { texto: 'Liste os arquivos da pasta W', pc: L, tela: false, cliente: 'nenhum' });
    await pollO(P, K1, { ids: [a.id], rodando: 10, livres: 0 });
    const ta = await tarefa(P, a.id);
    off += 5 * 60e3;
    await pollO(P, K1, { ids: [a.id, b.id], rodando: 10, livres: 0 });
    const v = await P.vigiar();
    conf('27W V2 render (limite ' + ta.limite_min + ' min) com PC cheio: sem empurrão aos 5 min', !(v.empurradas || []).includes(a.id), v.empurradas);
    conf('27W V2 limiteTravou do render = limite de vídeo (25 min)', E.limiteTravou(ta) === E.VIGIA.TRAVOU_VIDEO_MS, E.limiteTravou(ta));
    off += 22 * 60e3;
    await pollO(P, K1, { ids: [a.id, b.id], rodando: 10, livres: 0 });
    const v2 = await P.vigiar();
    conf('27W V2 aos 27 min calado: só o aviso (nunca empurra vídeo)', !(v2.empurradas || []).includes(a.id) && (v2.travadas || []).includes(a.id), v2);
    off = base;
  }
  {
    const [P] = await setupW();
    const a = await T(P, { texto: 'Exporte o vídeo em mp4 para a pasta do cliente', pc: L, tela: false, revisar: false, cliente: 'nenhum' });
    await pollO(P, K1, { ids: [] });
    await andW(P, K1, a.id, 'exportando', 'sessao-27w-v2-0002');
    off += 9 * 60e3; await pollO(P, K1, { ids: [a.id] });
    const v = await P.vigiar();
    conf('27W V2 (sem PC cheio) exportar vídeo mp4: não é empurrado com 9 min calado', !(v.empurradas || []).includes(a.id) && !(v.travadas || []).includes(a.id), v);
    off = base;
    const [P2] = await setupW();
    const c = await T(P2, { texto: 'Liste os arquivos da pasta Q', pc: L, tela: false, revisar: false, cliente: 'nenhum' });
    await pollO(P2, K1, { ids: [] });
    await andW(P2, K1, c.id, 'listando', 'sessao-27w-v2-0003');
    off += 9 * 60e3; await pollO(P2, K1, { ids: [c.id] });
    const v2 = await P2.vigiar();
    conf('27W V2 controle: tarefa comum de arquivos continua sendo empurrada', (v2.empurradas || []).includes(c.id), v2);
    off = base;
  }
  // V3: de madrugada "PC voltou" não sai; "parou de responder" sai; gasto alto fica para as 7 h
  {
    const [P, av] = await setupW();
    ir(hora(3));
    const a = await T(P, { texto: 'Liste os arquivos da pasta Z', pc: L, tela: false, cliente: 'nenhum' });
    off += 10 * 60e3;
    await P.vigiar();
    conf('27W V3 às 3 h: "parou de responder" sai (é urgente)', av.some(x => /parou de responder/.test(x.titulo) && x.h === 3), av.map(x => x.h + 'h ' + x.titulo));
    await pollO(P, K1);
    av.length = 0;
    await P.vigiar();
    conf('27W V3 às 3 h: "PC voltou" não acorda ninguém (revisor AC: sai calado, prioridade 1)', av.filter(x => /voltou/.test(x.titulo)).every(x => x.extra && x.extra.prioridade === 1), av.map(x => x.h + 'h ' + x.titulo));
    const g = {}; const dia = d => new Date(Date.now() - 3 * 3600e3 - d * 86400e3).toISOString().slice(0, 10);
    for (let d = 1; d <= 5; d++) g[dia(d)] = { total: { n: 5, custo: 4, tokens: 1 } };
    g[dia(0)] = { total: { n: 9, custo: 9, tokens: 1 } };
    await P.s.put('pcGasto', g);
    av.length = 0;
    const v = await P.vigiar();
    conf('27W V3 às 3 h: gasto alto não sai, fica guardado', v.gastoGuardado && !av.some(x => /Gasto/.test(x.titulo)), { v, av: av.map(x => x.titulo) });
    E.BOM_DIA.ligado = false;   // 29AE: aqui confere o caminho antigo (com o bom dia o gasto vai dentro dele; ver 29AE)
    ir(hora(7));
    await pollO(P, K1); await pollO(P, K2);
    const v7 = await P.vigiar();
    conf('27W V3 às 7 h: o gasto alto guardado sai uma vez', av.filter(x => /Gasto dos PCs alto/.test(x.titulo) && x.h === 7).length === 1 && !v7.gasto, av.map(x => x.h + 'h ' + x.titulo));
    await P.vigiar();
    conf('27W V3 não repete o gasto guardado', av.filter(x => /Gasto dos PCs alto/.test(x.titulo)).length === 1, av.map(x => x.h + 'h ' + x.titulo));
    E.BOM_DIA.ligado = true;
    off = base;
  }
  {
    const [P, av] = await setupW();
    E.VIGIA.MADRUGADA_QUIETA = false;
    ir(hora(3));
    await T(P, { texto: 'Liste os arquivos da pasta Z', pc: L, tela: false, cliente: 'nenhum' });
    off += 10 * 60e3; await P.vigiar(); await pollO(P, K1); av.length = 0; await P.vigiar();
    conf('27W V3 MADRUGADA_QUIETA = false: "PC voltou" sai como antes', av.some(x => /voltou/.test(x.titulo)), av.map(x => x.titulo));
    E.VIGIA.MADRUGADA_QUIETA = true;
    off = base;
  }
}
{ // 27X (18/12) saúde dos logins + novidades na resposta
  const E = await import('../src/esteira.js');
  const { NOVIDADES } = await import('../src/pc.js');
  const P = await setup();
  const pcL = (await P.pcs()).find(p => p.apelido === L).id, pcG = (await P.pcs()).find(p => p.apelido === G).id;
  const fim = (k, id, estado, resposta) => P.rota(req({ id, estado, resposta }, k), '/pc/resultado', U);
  const passo = () => { off += 2000; };
  // pareceDeslogado
  conf('27X sinal: "pediu login" / "sessão expirou" / "não está logado" / "sign in" = deslogado',
    ['A Shopee pediu login, preciso do Leonardo.', 'A sessão expirou no Seller Center.', 'O Meta não está logado neste perfil.', 'Parei na página Sign in do Google.'].every(E.pareceDeslogado));
  conf('27X sinal: "não precisei fazer login", "já estava logado" e a linha COMO FIZ não contam',
    !['Pronto. Não precisei fazer login, já estava logado.', 'Pronto, conferi os pedidos.\nCOMO FIZ: tela de login → conta salva → Pedidos', 'Não consegui abrir a pasta do vídeo.'].some(E.pareceDeslogado));
  conf('27X ligado por constante (LOGINS = true) e NOVIDADES.ligado', E.LOGINS === true && NOVIDADES.ligado === true);
  // 1) termina pergunta dizendo que pediu login → anota deslogado (sem barrar nada)
  const a = await T(P, { texto: 'Abra a Shopee e confira os pedidos novos', pc: L, tela: true });
  await poll(P, K1);
  passo(); await fim(K1, a.id, 'pergunta', 'A Shopee pediu login (tela de login). Preciso do Leonardo para entrar. Continuo depois? 1) Sim 2) Não');
  let lg = (await P.s.get('pcLogins')) || {};
  conf('27X pergunta com "pediu login" → pcLogins deslogado (PC + lugar, com id)', lg[pcL + '|shopee'] && lg[pcL + '|shopee'].estado === 'deslogado' && lg[pcL + '|shopee'].id === a.id, lg);
  await F(P, 'cancelar_tarefa_pc', { id: a.id });
  // 2) nova tarefa no mesmo PC + lugar: passa, com aviso e linha no pedido
  passo();
  const b = await T(P, { texto: 'Na Shopee, responda as perguntas dos clientes', pc: L, tela: true });
  conf('27X tarefa nova no lugar deslogado: não barra e devolve aviso curto com hh:mm e o PC',
    !b.erro && /^Atenção: na última vez \(\d\d:\d\d\) o Shopee estava deslogado no PC do Leonardo\.$/.test(b.aviso_login || ''), b);
  let itens = (await poll(P, K1, { ids: [] })).o.tarefas || [];
  const itB = itens.find(i => i.id === b.id);
  conf('27X o pedido que vai ao PC leva a linha "Da última vez este site estava deslogado…"', itB && itB.texto.includes('Da última vez este site estava deslogado: se pedir login, não insista; termine dizendo que precisa do Leonardo para entrar.'), itB);
  // 3) feita sem sinal no OUTRO PC → ok; aviso do PC 1 traz "No PC Gabriela funcionou em dd/mm hh:mm" (só informação)
  passo(); await fim(K1, b.id, 'erro', 'Parei: a sessão expirou de novo.');
  const c = await T(P, { texto: 'Abra a Shopee e confira os pedidos novos', pc: G, tela: true, pc_confirmado: true });
  await poll(P, K2);
  conf('27X o outro PC (sem histórico) não recebe aviso', !c.aviso_login, c);
  passo(); await fim(K2, c.id, 'feita', 'Pronto: 4 pedidos novos.');
  lg = (await P.s.get('pcLogins')) || {};
  conf('27X feita sem sinal → ok', lg[pcG + '|shopee'] && lg[pcG + '|shopee'].estado === 'ok' && !lg[pcG + '|shopee'].id, lg);
  passo();
  const d = await T(P, { texto: 'Shopee: confira o estoque', pc: L, tela: true });
  conf('27X aviso cita o outro PC que funcionou (sem trocar de PC)', /No PC Gabriela funcionou em \d\d\/\d\d \d\d:\d\d\.$/.test(d.aviso_login || '') && /PC do Leonardo/.test(d.pc), d);
  // 4) estado_pc e painel mostram a lista curta (deslogado primeiro)
  const ep = await F(P, 'estado_pc', {});
  conf('27X estado_pc.logins: deslogado primeiro, depois ok', Array.isArray(ep.logins) && /^Shopee no PC do Leonardo: deslogado/.test(ep.logins[0]) && ep.logins.some(x => /^Shopee no PC Gabriela: ok/.test(x)), ep.logins);
  const html = await P.painel();
  conf('27X painel tem a seção Logins', /Logins \(últimas vezes\)/.test(html) && /Shopee no PC do Leonardo: deslogado/.test(html));
  // 5) feita sem sinal no PC 1 → ok, e a próxima não leva aviso
  await poll(P, K1, { ids: [] });
  passo(); await fim(K1, d.id, 'feita', 'Pronto, estoque conferido.');
  passo();
  const e = await T(P, { texto: 'Shopee: confira o estoque de novo', pc: L, tela: true });
  conf('27X depois de dar certo, sem aviso', !e.aviso_login && (await P.s.get('pcLogins'))[pcL + '|shopee'].estado === 'ok', e);
  await poll(P, K1, { ids: [] }); passo(); await fim(K1, e.id, 'feita', 'ok');
  // 6) 24 h depois o deslogado vence
  passo();
  const f = await T(P, { texto: 'Abra a Shopee e veja as avaliações', pc: L, tela: true });
  await poll(P, K1, { ids: [] }); passo(); await fim(K1, f.id, 'erro', 'Faça login para continuar: a Shopee mostrou a tela de login.');
  off += 25 * 3600e3;
  const g = await T(P, { texto: 'Abra a Shopee e veja as avaliações', pc: L, tela: true });
  conf('27X deslogado de mais de 24 h: sem aviso', !g.aviso_login, g);
  await poll(P, K1, { ids: [] }); passo(); await fim(K1, g.id, 'feita', 'ok');
  // 7) tarefa só de arquivos e do editor não entram; erro sem sinal não muda nada
  passo();
  const h = await T(P, { texto: 'Copie o relatório da Shopee para a pasta Downloads', pc: L, tela: false });
  await poll(P, K1, { ids: [] }); passo(); await fim(K1, h.id, 'erro', 'A Shopee pediu login.');
  conf('27X tarefa sem tela não anota login', (await P.s.get('pcLogins'))[pcL + '|shopee'].estado === 'ok', await P.s.get('pcLogins'));
  // 8) com ficha: chave "meta:herbomel", nome "Meta da Herbomel"; nada de dado de cliente além do nome da ficha
  await F(P, 'ficha_cliente', { cliente: 'Herbomel', sinais: ['Rua das Abelhas, 10'], texto: 'Mel de teste.' });
  passo();
  const m = await T(P, { texto: 'Confira o relatório da campanha no Meta da Herbomel', pc: G, tela: true });
  await poll(P, K2, { ids: [] }); passo(); await fim(K2, m.id, 'pergunta', 'O Business Suite está deslogado neste perfil. Preciso do Leonardo para entrar.');
  lg = await P.s.get('pcLogins');
  conf('27X chave com cliente (meta:herbomel) e só o nome da ficha guardado', lg[pcG + '|meta:herbomel'] && lg[pcG + '|meta:herbomel'].cliente === 'Herbomel' && !/Abelhas/.test(JSON.stringify(lg)), lg);
  await F(P, 'cancelar_tarefa_pc', { id: m.id });
  passo();
  const m2 = await T(P, { texto: 'Confira o relatório da campanha no Meta da Herbomel', pc: G, tela: true });
  conf('27X aviso com o nome do lugar e da ficha', /o Meta da Herbomel estava deslogado no PC Gabriela\./.test(m2.aviso_login || ''), m2);
  await poll(P, K2, { ids: [] }); passo(); await fim(K2, m2.id, 'feita', 'ok');
  // NOVIDADES
  passo(); await F(P, 'estado_pc', {});
  passo();
  const n1 = await T(P, { texto: 'Renomeie os arquivos da pasta X', pc: L, tela: false });
  await poll(P, K1, { ids: [] }); passo(); await fim(K1, n1.id, 'feita', 'Renomeei 3 arquivos da pasta X sem problema nenhum, tudo certo e conferido um por um.');
  passo();
  let r = await F(P, 'perguntas_pc', {});
  conf('27X perguntas_pc traz novidades: "<id> <PC>: feita — <resumo de 60>"', Array.isArray(r.novidades) && r.novidades.length === 1 && r.novidades[0].startsWith(n1.id + ' PC do Leonardo: feita — Renomeei') && r.novidades[0].split(' — ')[1].length <= 60, r.novidades);
  passo(); r = await F(P, 'perguntas_pc', {});
  conf('27X a mesma novidade não volta na chamada seguinte', !r.novidades, r.novidades);
  // ver_tarefa_pc da própria tarefa: não repete ela como novidade
  const n2 = await T(P, { texto: 'Liste os arquivos da pasta Y', pc: L, tela: false });
  await poll(P, K1, { ids: [] }); passo(); await fim(K1, n2.id, 'erro', 'A pasta Y não existe.');
  passo(); r = await ver(P, n2.id);
  conf('27X ver_tarefa_pc não repete a própria tarefa como novidade', !r.novidades || !r.novidades.some(x => x.startsWith(n2.id)), r.novidades);
  // erro aparece; máximo 5, as mais novas primeiro; outras ferramentas não trazem o campo (mas contam como "visto")
  const ids7 = [];
  for (let i = 0; i < 7; i++) ids7.push((await T(P, { texto: 'Copie o arquivo ' + i + ' para a pasta Z', pc: G, tela: false })).id);
  await poll(P, K2, { ids: [] });
  for (let i = 0; i < 7; i++) { passo(); await fim(K2, ids7[i], i === 6 ? 'erro' : 'feita', 'resultado ' + i); }
  passo(); r = await F(P, 'estado_pc', {});
  conf('27X estado_pc: no máximo 5, a mais nova primeiro, erro marcado', r.novidades && r.novidades.length === 5 && r.novidades[0] === ids7[6] + ' PC Gabriela: erro — resultado 6', r.novidades);
  const n3 = await T(P, { texto: 'Copie o arquivo W para a pasta Z', pc: G, tela: false });
  await poll(P, K2, { ids: [] }); passo(); await fim(K2, n3.id, 'feita', 'copiado');
  passo(); r = await F(P, 'listar_tarefas_pc', {});
  conf('27X listar_tarefas_pc não traz novidades', !('novidades' in r), Object.keys(r));
  passo(); r = await F(P, 'perguntas_pc', {});
  conf('27X o que outra ferramenta já mostrou conta como visto', !r.novidades, r.novidades);
  const n4 = await T(P, { texto: 'Copie o arquivo V para a pasta Z', pc: G, tela: false });
  await poll(P, K2, { ids: [] }); passo(); await fim(K2, n4.id, 'feita', 'copiado V');
  passo(); r = await T(P, { texto: 'Copie o arquivo U para a pasta Z', pc: L, tela: false });
  conf('27X tarefa_no_pc traz a novidade de outra tarefa (e não a própria)', r.novidades && r.novidades.length === 1 && r.novidades[0].startsWith(n4.id + ' PC Gabriela: feita') && r.novidades.every(x => !x.startsWith(r.id)), r.novidades);
  NOVIDADES.ligado = false;
  const n5 = await T(P, { texto: 'Copie o arquivo T para a pasta Z', pc: G, tela: false });
  await poll(P, K2, { ids: [] }); passo(); await fim(K2, n5.id, 'feita', 'copiado T');
  passo(); r = await F(P, 'perguntas_pc', {});
  conf('27X NOVIDADES.ligado = false desliga', !r.novidades, r.novidades);
  NOVIDADES.ligado = true;
  const { PC_INSTRUCOES } = await import('../src/pc.js');
  conf('27X PC_INSTRUCOES não cresceu', PC_INSTRUCOES.length === 2554, PC_INSTRUCOES.length);
}
{ // 28AC (18/12) revisor AC dos commits 6fa983e (madrugada quieta) e 9b87807 (logins + novidades)
  const E = await import('../src/esteira.js');
  const hora = h => { const n = Date.now(); let d = n - n % 3600e3; while (E.horaBRnum(d) !== h) d += 3600e3; return d; };
  const ir = ms => { off += ms - Date.now(); };
  const base = off;
  // AC1: login que deu certo não conta como "deslogado"
  conf('28AC AC1 "consegui entrar na conta" / "passei pela tela de login" / "Sign in … entrou direto" não é deslogado',
    !['Pronto. Consegui entrar na conta da loja e pausei a campanha.', 'Pronto. Entrei na sua conta da Shopee e conferi.',
      'Não estava logado, então loguei com a conta salva e conferi os pedidos.'].some(E.pareceDeslogado));
  conf('28AC AC1 controle: "não consegui entrar na conta" e "pediu login" continuam deslogado',
    ['Não consegui entrar na conta: pediu o código.', 'A Shopee pediu login, preciso do Leonardo.'].every(E.pareceDeslogado));
  {
    const P = await setup();
    const pcL = (await P.pcs()).find(p => p.apelido === L).id;
    const casos = [
      ['Abra a Shopee e confira os pedidos novos', 'Pronto. Passei pela tela de login com a conta salva e conferi 4 pedidos.'],
      ['Abra a Shopee e confira a página de login da loja', 'Pronto, conferi a página de login: o formulário está funcionando.'],
      ['Abra a Shopee e veja se o botão Sign in aparece', 'Pronto, cliquei em Sign in com a conta salva e entrou direto.']
    ];
    for (const [pedido, resposta] of casos) {
      const a = await T(P, { texto: pedido, pc: L, tela: true });
      await poll(P, K1, { ids: [] }); off += 2000;
      await P.rota(req({ id: a.id, estado: 'feita', resposta }, K1), '/pc/resultado', U);
      const lg = (await P.s.get('pcLogins')) || {};
      conf('28AC AC1 feita "' + resposta.slice(0, 40) + '…" → ok (não deslogado)', lg[pcL + '|shopee'] && lg[pcL + '|shopee'].estado === 'ok', lg);
    }
    const b = await T(P, { texto: 'Shopee: confira o estoque', pc: L, tela: true });
    conf('28AC AC1 a próxima tarefa não leva aviso de deslogado à toa', !b.aviso_login, b);
    await poll(P, K1, { ids: [] }); off += 2000;
    await P.rota(req({ id: b.id, estado: 'feita', resposta: 'A Shopee pediu login e parei: não consegui conferir. Preciso do Leonardo.' }, K1), '/pc/resultado', U);
    conf('28AC AC1 controle: feita que diz "pediu login … não consegui" → deslogado', ((await P.s.get('pcLogins')) || {})[pcL + '|shopee'].estado === 'deslogado');
  }
  // AC2: ferramenta que não mostra novidades não pode "gastar" as novidades
  {
    const P = await setup();
    await F(P, 'estado_pc', {}); off += 2000;
    const a = await T(P, { texto: 'Renomeie os arquivos da pasta K', pc: L, tela: false });
    await poll(P, K1, { ids: [] }); off += 2000;
    await P.rota(req({ id: a.id, estado: 'feita', resposta: 'Renomeei 3 arquivos.' }, K1), '/pc/resultado', U);
    off += 2000; await F(P, 'gasto_pc', {});
    off += 2000; await F(P, 'ficha_cliente', { cliente: 'Teste AC', texto: 'só teste' });
    off += 2000; const r = await F(P, 'perguntas_pc', {});
    conf('28AC AC2 gasto_pc / ficha_cliente não somem com a novidade (perguntas_pc ainda mostra)',
      Array.isArray(r.novidades) && r.novidades.some(x => x.startsWith(a.id + ' ')), r.novidades);
  }
  // AC3: de madrugada o "voltou" sai calado (prioridade 1) e troca o "parou de responder" no celular
  {
    const P = novo(); const av = [];
    P.c.avisarCelular = async (texto, titulo, extra) => { av.push({ texto, titulo, extra }); return { ok: true }; };
    await ligar(P, K1, 'Leonardo', L); await ligar(P, K2, 'DESKTOP-UU83OER', G);
    await poll(P, K1); await poll(P, K2);
    ir(hora(3));
    await T(P, { texto: 'Liste os arquivos da pasta Z', pc: L, tela: false });
    off += 10 * 60e3; await P.vigiar();
    const parou = av.find(x => /parou de responder/.test(x.titulo));
    await poll(P, K1); av.length = 0; await P.vigiar();
    const volta = av.find(x => /voltou/.test(x.titulo));
    conf('28AC AC3 às 3 h o "voltou" sai calado (prioridade 1) com o mesmo seq do "parou"',
      parou && volta && volta.extra && volta.extra.prioridade === 1 && volta.extra.seq === parou.extra.seq, { parou, volta });
    off = base;
  }
  // AC4: gasto alto guardado às 23 h de um dia não some quando o dia seguinte também fica alto de madrugada
  {
    const P = novo(); const av = [];
    P.c.avisarCelular = async (texto, titulo, extra) => { av.push({ texto, titulo }); return { ok: true }; };
    await ligar(P, K1, 'Leonardo', L);
    const dia = (ms, d) => new Date(ms - 3 * 3600e3 - d * 86400e3).toISOString().slice(0, 10);
    ir(hora(23) + 30 * 60e3);
    const g = {};
    for (let d = 1; d <= 5; d++) g[dia(Date.now(), d)] = { total: { n: 5, custo: 4, tokens: 1 } };
    g[dia(Date.now(), 0)] = { total: { n: 9, custo: 9, tokens: 1 } };
    await P.s.put('pcGasto', g);
    await P.vigiar();
    ir(hora(2));
    g[dia(Date.now(), 0)] = { total: { n: 9, custo: 8, tokens: 1 } };
    await P.s.put('pcGasto', g);
    await P.vigiar();
    conf('28AC AC4 de madrugada nada de gasto sai', !av.some(x => /Gasto/.test(x.titulo)), av.map(x => x.titulo));
    E.BOM_DIA.ligado = false;   // 29AE: caminho antigo (com o bom dia, ver 29AE)
    ir(hora(7)); await poll(P, K1);
    await P.vigiar(); await P.vigiar();
    E.BOM_DIA.ligado = true;
    const gs = av.filter(x => /Gasto dos PCs alto/.test(x.titulo));
    conf('28AC AC4 às 7 h saem os dois (ontem e hoje), uma vez cada',
      gs.length === 2 && gs.some(x => /ontem/.test(x.titulo) && /^Ontem: US\$ 9\.00/.test(x.texto)) && gs.some(x => /hoje/.test(x.titulo) && /^Hoje: US\$ 8\.00/.test(x.texto)), gs);
    off = base;
  }
}
{ // 28Z (18/12) conferir antes de afirmar: feita negativa ("conta restrita", "não encontrei") sem prova confere 1 vez
  const { CONFERIR_NEGATIVO, negativoSemProva, PC_INSTRUCOES } = await import('../src/pc.js');
  const S = 'sessao-z-000001';
  const fimZ = (P, k, id, resposta, extra = { sessao: S }) => P.rota(req({ id, estado: 'feita', resposta, ...extra }, k), '/pc/resultado', U);
  async function rodar(pedido, resposta, extraT = {}, extraR) {
    const P = await setup();
    const a = await T(P, { texto: pedido, pc: L, tela: true, revisar: false, ...extraT });
    await poll(P, a.pc === G ? K2 : K1);
    const r = await fimZ(P, K1, a.id, resposta, extraR);
    const itens = (await poll(P, K1, { ids: [] })).o.tarefas || [];
    return { P, a, r: r.o, t: (await P.tarefas()).find(x => x.id === a.id), it: itens.find(i => i.id === a.id) };
  }
  conf('28Z sinal: restrita / não encontrei / não existe / sem permissão = negativo sem prova',
    ['A conta de anúncios está restrita.', 'Não encontrei a campanha do mel.', 'Esse catálogo não existe no Gerenciador.', 'Fiquei sem permissão na página.'].every(negativoSemProva));
  conf('28Z sinal: "nenhum erro encontrado", "não encontrei nenhum problema", "sem falhas" não contam',
    !['Pronto. Nenhum erro encontrado no site.', 'Conferi o checkout: não encontrei nenhum problema.', 'Rodei os testes, sem falhas.', 'Pronto, renomeei 12 arquivos.'].some(negativoSemProva));
  conf('28Z sinal: "conferi também em", "procurei em", print = tem prova',
    !['A conta está restrita. Conferi também em Configurações da conta e no Suporte.', 'Não encontrei a campanha. Procurei na busca e no filtro de arquivadas.', 'A conta está restrita, mandei print.'].some(negativoSemProva));
  conf('28Z ligado por constante', CONFERIR_NEGATIVO.ligado === true);
  { const x = await rodar('Abra o Meta da loja e veja se a conta de anúncios está ok', 'A conta de anúncios está restrita.');
    conf('28Z "conta restrita" sem prova: volta UMA vez na mesma sessão (não entrega)',
      x.r.conferindo && x.t.estado === 'fila' && x.t.conferiuNegativo && x.it && x.it.tipo === 'continuar' && x.it.sessao === S && /confira de outros 2 jeitos/.test(x.it.texto) && /print como prova/.test(x.it.texto), { r: x.r, t: x.t.estado, it: x.it });
    conf('28Z a continuação não manda publicar/apagar/pagar', /Não publique, apague, pague, envie nem troque nada/.test(x.it.texto), x.it.texto);
    const r2 = await fimZ(x.P, K1, x.a.id, 'Continua restrita: o aviso aparece de novo.');
    const v = await ver(x.P, x.a.id);
    conf('28Z segunda resposta negativa: vira feita (não volta de novo) e leva conferido: true', !r2.o.conferindo && v.estado === 'feita' && v.conferido === true, { r: r2.o, v }); }
  { const x = await rodar('Abra o Meta da loja e veja se a conta de anúncios está ok', 'A conta está restrita. Conferi também em Qualidade da conta e recarreguei a página.');
    conf('28Z com "conferi também em": não volta', !x.r.conferindo && x.t.estado === 'feita' && !(await ver(x.P, x.a.id)).conferido, x.r); }
  { const x = await rodar('Confira o site da loja', 'Pronto. Nenhum erro encontrado no checkout.');
    conf('28Z "nenhum erro encontrado": não volta', !x.r.conferindo && x.t.estado === 'feita', x.r); }
  { const P = await setup();
    const e = await T(P, { texto: 'corta o video', pc: L, onde: 'editor' });
    await poll(P, K1);
    const r = await fimZ(P, K1, e.id, 'O bruto não existe na pasta.');
    conf('28Z editor: não volta', !r.o.conferindo && (await ver(P, e.id)).estado === 'feita', r.o); }
  { const x = await rodar('liste os arquivos da pasta x', 'Não tem nenhum vídeo na pasta.', { tela: false });
    conf('28Z arquivo que só lista: não volta', !x.r.conferindo && x.t.estado === 'feita', x.r); }
  { const x = await rodar('Abra o Meta e veja a conta', 'A conta está bloqueada.', { sem_conferir: true });
    conf('28Z sem_conferir = true desliga', !x.r.conferindo && x.t.estado === 'feita', x.r); }
  { const x = await rodar('Abra o Meta e veja a conta', 'A conta está bloqueada.', {}, {});
    conf('28Z sem sessão: não volta (entrega)', !x.r.conferindo && x.t.estado === 'feita', x.r); }
  { const x = await rodar('Abra o Meta e veja a conta', 'Não encontrei a campanha: a página pede a senha.');
    conf('28Z parada do Leonardo (senha): não volta', !x.r.conferindo && x.t.estado === 'feita', x.r); }
  { CONFERIR_NEGATIVO.ligado = false;
    const x = await rodar('Abra o Meta e veja a conta', 'A conta está suspensa.');
    CONFERIR_NEGATIVO.ligado = true;
    conf('28Z CONFERIR_NEGATIVO.ligado = false desliga', !x.r.conferindo && x.t.estado === 'feita', x.r); }
  conf('28Z PC_INSTRUCOES não cresceu', PC_INSTRUCOES.length === 2554, PC_INSTRUCOES.length);
}
{ // 28AB (18/12) tarefas lentas: duração do trabalho por PC + lugar, "lenta" no o que melhorar, mais lentas, costuma_levar
  const E = await import('../src/esteira.js');
  const { PC_INSTRUCOES } = await import('../src/pc.js');
  const P = await setup();
  const base = off;
  const pcL = (await P.pcs()).find(p => p.apelido === L).id, pcG = (await P.pcs()).find(p => p.apelido === G).id;
  const fim = (k, id, estado = 'feita', resposta = 'Pronto.') => P.rota(req({ id, estado, resposta }, k), '/pc/resultado', U);
  const ads = x => ({ texto: 'No Google Ads, ' + x, pc: L, tela: true, revisar: false });
  const lentas = async () => ((await P.s.get('pcProblemas')) || []).filter(x => x.tipo === 'lenta');
  conf('28AB ligado por constante (LENTAS.ligado) e metas 15/30 min', E.LENTAS.ligado === true && E.LENTAS.META_MIN === 15 && E.LENTAS.META_VIDEO_MIN === 30);
  // 1) A usa a tela 20 min; B espera na fila esse tempo todo e depois trabalha 4 min
  const a = await T(P, ads('troque as palavras-chave negativas'));
  const b = await T(P, ads('confira os termos de pesquisa'));
  conf('28AB B esperando a tela', !!b.esperando_tela || /fila/.test(b.aviso || ''), b);
  await poll(P, K1, { ids: [] }); await and(P, K1, a.id);
  off += 20 * 60e3; await fim(K1, a.id);
  let d = (await P.s.get('pcDuracoes')) || [];
  conf('28AB A feita: 1 registro (PC + lugar google-ads, ~20 min)', d.length === 1 && d[0].pc === pcL && d[0].chave === 'google-ads' && Math.abs(d[0].seg - 1200) <= 5, d);
  conf('28AB A passou de 15 min: "lenta" anotada no o que melhorar', (await lentas()).length === 1 && (await lentas())[0].id === a.id && (await lentas())[0].chave === 'google-ads', await lentas());
  const x1 = await T(P, ads('veja os anúncios reprovados'));
  conf('28AB com 1 registro no lugar: sem costuma_levar', !('costuma_levar' in x1), x1);
  await poll(P, K1, { ids: [] }); off += 60e3; await and(P, K1, b.id);
  off += 4 * 60e3; await fim(K1, b.id);
  d = (await P.s.get('pcDuracoes')) || [];
  const rb = d.find(x => x.seg < 1000);
  conf('28AB duração ignora a fila: B conta só os ~4 min de trabalho (não os ~25 min desde que foi pedida)', d.length === 2 && rb && Math.abs(rb.seg - 240) <= 5, d);
  conf('28AB B abaixo da meta: nenhuma "lenta" nova', (await lentas()).length === 1, await lentas());
  // 2) costuma_levar só com 2+ registros no mesmo PC + lugar
  await F(P, 'cancelar_tarefa_pc', { id: x1.id });
  const y = await T(P, ads('pause a palavra-chave "mel barato"'));
  conf('28AB com 2 registros no lugar: costuma_levar "≈ 12 min" (mediana)', y.costuma_levar === '≈ 12 min', y);
  const yg = await T(P, { ...ads('veja os termos'), pc: G });
  const ya = await T(P, { texto: 'Copie a planilha do Google Ads para a pasta Z', pc: L, tela: false });
  conf('28AB outro PC e tarefa sem tela: sem costuma_levar', !('costuma_levar' in yg) && !('costuma_levar' in ya), [yg, ya]);
  for (const id of [y.id, yg.id]) await F(P, 'cancelar_tarefa_pc', { id });
  await poll(P, K1, { ids: [] }); await and(P, K1, ya.id); off += 30 * 60e3; await fim(K1, ya.id);
  conf('28AB tarefa só de arquivos não conta (nem vira "lenta")', ((await P.s.get('pcDuracoes')) || []).length === 2 && (await lentas()).length === 1);
  // 3) editor: meta de 30 min (20 min não é lenta)
  const v = await T(P, { texto: 'Corte o vídeo de teste em 3 partes', pc: L, onde: 'editor', revisar: false });
  await poll(P, K1, { ids: [] }); await and(P, K1, v.id); off += 20 * 60e3; await fim(K1, v.id);
  d = (await P.s.get('pcDuracoes')) || [];
  conf('28AB editor: conta (vídeo/editor) e 20 min fica abaixo da meta de 30', d.length === 3 && d[2].chave === 'video' && (await lentas()).length === 1, d);
  // 4) mais lentas em gasto_pc e no painel: top 3 por mediana, com pior e tendência contra a semana anterior
  const agora = Date.now(), dia = 86400e3;
  const reg = (q, pc, chave, onde, min) => ({ quando: q, pc, chave, onde, seg: min * 60, tipo: 'tela' });
  await P.s.put('pcDuracoes', d.concat([
    reg(agora - dia, pcG, 'meta:herbomel', 'Meta (Herbomel)', 26), reg(agora - 2 * dia, pcG, 'meta:herbomel', 'Meta (Herbomel)', 34), reg(agora - 3 * dia, pcG, 'meta:herbomel', 'Meta (Herbomel)', 41),
    reg(agora - 9 * dia, pcG, 'meta:herbomel', 'Meta (Herbomel)', 20),
    reg(agora - dia, pcL, 'shopee', 'Shopee', 25), reg(agora - 10 * dia, pcL, 'shopee', 'Shopee', 40),
    reg(agora - dia, pcL, 'canva', 'Canva', 3), reg(agora - 20 * dia, pcL, 'clarity', 'Clarity', 90)
  ]));
  const gp = await F(P, 'gasto_pc', {});
  const ml = gp.mais_lentas;
  conf('28AB gasto_pc: mais_lentas com 3 itens, o mais lento primeiro (mediana e pior)', Array.isArray(ml) && ml.length === 3 && ml[0].startsWith('Meta (Herbomel) no PC Gabriela: mediana 34 min, pior 41 min (3 tarefas)'), ml);
  conf('28AB tendência: piorou contra os 7 dias anteriores; melhorou quando caiu', /piorou \(antes 20 min\)$/.test(ml[0]) && ml[1].startsWith('Shopee no PC do Leonardo: mediana 25 min') && /melhorou \(antes 40 min\)$/.test(ml[1]), ml);
  conf('28AB sem dado anterior: sem tendência; de mais de 14 dias não entra', ml[2].startsWith('vídeo/editor no PC do Leonardo: mediana 20 min') && !/antes/.test(ml[2]) && !ml.some(x => /Clarity/.test(x)), ml);
  const html = await P.painel();
  conf('28AB painel tem a seção Mais lentas (7 dias)', /Mais lentas \(7 dias\)/.test(html) && /Meta \(Herbomel\) no PC Gabriela: mediana 34 min/.test(html));
  conf('28AB "lenta" aparece no o que melhorar de gasto_pc', Array.isArray(gp.melhorar) && gp.melhorar.some(x => x.tipo === 'lenta' && /passam da meta de tempo/.test(x.texto)), gp.melhorar);
  // 5) desligado não mexe
  E.LENTAS.ligado = false;
  const antes = JSON.stringify(await P.s.get('pcDuracoes'));
  const z = await T(P, ads('troque as palavras-chave negativas de novo'));
  await poll(P, K1, { ids: [] }); await and(P, K1, z.id); off += 40 * 60e3; await fim(K1, z.id);
  const gz = await F(P, 'gasto_pc', {});
  conf('28AB desligado: sem registro, sem "lenta", sem costuma_levar e gasto_pc diz desligado',
    JSON.stringify(await P.s.get('pcDuracoes')) === antes && (await lentas()).length === 1 && !('costuma_levar' in z) && gz.mais_lentas === 'desligado' && !/Mais lentas/.test(await P.painel()), [z, gz.mais_lentas]);
  E.LENTAS.ligado = true;
  conf('28AB PC_INSTRUCOES não cresceu', PC_INSTRUCOES.length === 2554, PC_INSTRUCOES.length);
  off = base;
}
{ // 28AA fila por abas: só liga quando o agente do PC diz abas: N (0 a 4)
  const { ABAS, soNavegador, dadosPainel, painelHtml } = await import('../src/esteira.js');
  const nav1 = 'Abra a Shopee no navegador e confira os pedidos de hoje';
  const nav2 = 'Abra o site exemplo.com.br no Chrome e confira o preço do kit';
  const nav3 = 'Abra o TikTok no navegador e confira os comentários novos';
  const mouse = 'Abra o programa no Windows e organize os arquivos da área de trabalho com o mouse';
  // sem o campo abas: tudo igual (tela única)
  let P = await setup();
  await poll(P, K1, {});
  let a = await T(P, { texto: nav1, pc: L, tela: true }); let b = await T(P, { texto: nav2, pc: L, tela: true });
  let e = await F(P, 'estado_pc', {});
  conf('28AA sem abas: 2ª de navegador espera a tela (como antes) e estado_pc não fala de abas', !a.esperando_tela && !!b.esperando_tela && !e.pcs.some(x => 'abas' in x), b);
  let p = (await poll(P, K1, {})).o.tarefas;
  conf('28AA sem abas: o PC recebe só a 1ª, sem grupo de abas', p.length === 1 && p[0].id === a.id && !p[0].aba && !/Grupo de abas/.test(p[0].texto), p.map(x => x.id));
  await res(P, K1, a.id);
  conf('28AA sem abas: acabou a 1ª, a 2ª sai sozinha', ids(await poll(P, K1, {})).includes('nova:' + b.id));
  // com abas = 2
  P = await setup();
  const A2 = { abas: 2 };
  await poll(P, K1, A2);
  const b1 = await T(P, { texto: nav1, pc: L, tela: true });
  const b2 = await T(P, { texto: nav2, pc: L, tela: true });
  const b3 = await T(P, { texto: nav3, pc: L, tela: true });
  conf('28AA abas=2: duas de navegador rodam juntas e a terceira espera vaga de aba', !b1.esperando_tela && !b2.esperando_tela && !!b3.esperando_tela && /abas/.test(b3.aviso || ''), [b1.esperando_tela, b2.esperando_tela, b3.aviso]);
  p = (await poll(P, K1, A2)).o.tarefas;
  const i1 = p.find(x => x.id === b1.id), i2 = p.find(x => x.id === b2.id);
  conf('28AA o PC recebe as duas com "Grupo de abas" e "não mexa nas abas dos outros"', p.length === 2 && i1 && i2 && i1.aba && i2.aba && i1.aba !== i2.aba &&
    /Grupo de abas: /.test(i1.texto) && /não mexa nas abas dos outros/.test(i2.texto), p);
  const m = await T(P, { texto: mouse, pc: L, tela: true });
  const m2 = await T(P, { texto: 'Use o mouse e o teclado para ajustar a impressora', pc: L, tela: true });
  conf('28AA tarefa de arquivo/mouse usa a trava da tela (a 1ª roda com as abas cheias, a 2ª espera a tela)', !m.esperando_tela && !!m2.esperando_tela && /tela do PC/.test(m2.aviso || ''), [m.esperando_tela, m2.aviso]);
  p = (await poll(P, K1, A2)).o.tarefas;
  conf('28AA a de mouse vai sem aba', p.length === 1 && p[0].id === m.id && !p[0].aba && !/Grupo de abas/.test(p[0].texto), p.map(x => x.id));
  e = await F(P, 'estado_pc', {});
  const pcL = e.pcs.find(x => x.apelido === L);
  conf('28AA estado_pc mostra "abas: 2 de 2" e a tela com a de mouse', pcL.abas === 'abas: 2 de 2' && pcL.tela_ocupada_por && pcL.tela_ocupada_por.id === m.id, pcL);
  const d = await dadosPainel(P);
  const dl = d.pcs.find(x => x.nome === L);
  conf('28AA painel: "Abas: 2 de 2" e a tela só com a de mouse', dl.abas_n === 2 && dl.abas.length === 2 && dl.tela.length === 1 && dl.tela[0].id === m.id && /Abas: 2 de 2/.test(painelHtml(d)), dl);
  await res(P, K1, b1.id);
  p = (await poll(P, K1, A2)).o.tarefas;
  conf('28AA resultado libera a vaga: a terceira começa numa aba (a de mouse segue com a tela)', p.length === 1 && p[0].id === b3.id && !!p[0].aba && (await ver(P, m2.id)).esperando_tela, p.map(x => x.id));
  await res(P, K1, m.id);
  conf('28AA a tela liberou: a 2ª de mouse sai', ids(await poll(P, K1, A2)).includes('nova:' + m2.id));
  // mesmo cliente + site não junta (mesmo login), mesmo com vaga
  await res(P, K1, b2.id); await res(P, K1, b3.id);
  const s1 = await T(P, { texto: nav1, pc: L, tela: true });
  const s2 = await T(P, { texto: 'Entre na Shopee pelo navegador e veja o estoque', pc: L, tela: true });
  conf('28AA mesmo cliente+site não roda junto em abas (espera, mesmo com aba livre)', !s1.esperando_tela && !!s2.esperando_tela && /mesmo cliente e site/.test(s2.aviso || ''), s2);
  await poll(P, K1, A2);
  await res(P, K1, s1.id);
  conf('28AA acabou a da mesma loja: a outra começa', ids(await poll(P, K1, A2)).includes('nova:' + s2.id));
  // cancelamento e erro também liberam a vaga
  const c1 = await T(P, { texto: nav2, pc: L, tela: true });
  const c2 = await T(P, { texto: nav3, pc: L, tela: true });
  await poll(P, K1, A2);
  conf('28AA com 2 abas ocupadas a próxima espera', !!c2.esperando_tela && !c1.esperando_tela, [c1.esperando_tela, c2.esperando_tela]);
  await F(P, 'cancelar_tarefa_pc', { id: s2.id });
  p = ids(await poll(P, K1, A2));
  conf('28AA cancelar libera a vaga de aba', p.includes('nova:' + c2.id), p);
  // urgente continua furando: abas cheias e tela livre → vai para a trava da tela
  await res(P, K1, m2.id);
  const u = await T(P, { texto: 'Abra o Instagram no navegador e confira o perfil', pc: L, tela: true, urgente: true });
  conf('28AA urgente de navegador com abas cheias não espera (usa a tela livre)', !u.esperando_tela, u);
  // o agente parou de dizer abas → nova tarefa volta para a trava única
  await res(P, K1, c1.id); await res(P, K1, c2.id);
  await poll(P, K1, {});
  const z = await T(P, { texto: nav1, pc: L, tela: true });
  conf('28AA agente sem o campo abas: volta a esperar a tela única', !!z.esperando_tela, z);
  // ABAS.ligado = false desliga mesmo com o agente dizendo abas
  await res(P, K1, u.id); await poll(P, K1, A2); await res(P, K1, z.id);
  ABAS.ligado = false;
  await poll(P, K1, A2);
  const x1 = await T(P, { texto: nav2, pc: L, tela: true }); const x2 = await T(P, { texto: nav3, pc: L, tela: true });
  e = await F(P, 'estado_pc', {});
  conf('28AA ABAS.ligado = false: tela única e estado_pc sem abas', !x1.esperando_tela && !!x2.esperando_tela && !e.pcs.some(y => 'abas' in y), [x1.esperando_tela, x2.esperando_tela]);
  ABAS.ligado = true;
  conf('28AA só navegador: editor, vídeo, arquivo e instalar ficam de fora', soNavegador({ texto: nav1, tela: true }) && !soNavegador({ texto: 'Edite o vídeo da Herbomel', tela: true }) &&
    !soNavegador({ texto: 'Abra o site e baixe o arquivo do relatório', tela: true }) && !soNavegador({ texto: 'Instale a extensão no Chrome', tela: true }) &&
    !soNavegador({ texto: nav1, tela: false }) && !soNavegador({ texto: 'Abra o editor', pasta: 'editor', tela: true }), null);
  const P3 = await setup(); await poll(P3, K1, { abas: 9 });
  const q0 = await P3.abasDoPc((await P3.pcs())[0].id);
  conf('28AA abas acima de 4 vale 4', q0 === 4, q0);
  await poll(P3, K1, { abas: -1 }); const q1 = await P3.abasDoPc((await P3.pcs())[0].id);
  await poll(P3, K1, { abas: '3' }); const q2 = await P3.abasDoPc((await P3.pcs())[0].id);
  conf('28AA abas negativo/texto: 0 (trava única)', q1 === 0 && q2 === 0, [q1, q2]);
  const { PC_INSTRUCOES } = await import('../src/pc.js');
  conf('28AA PC_INSTRUCOES não cresceu', PC_INSTRUCOES.length === 2554, PC_INSTRUCOES.length);
}
{ // 28Y (18/12) botão "Mandar p/ outro PC" no aviso: tarefa parada na fila (PC fora do ar 5 min, ou esperando a tela/vaga 15 min)
  // com o outro PC livre ganha UM botão; só o toque muda de PC (mesmo caminho de pc_confirmado).
  const E = await import('../src/esteira.js');
  const ORIG = 'https://painel-teste.exemplo.workers.dev';
  const pl = (P, k, body = {}) => P.rota({ ...req(body, k), url: ORIG + '/pc/pedidos', method: 'POST' }, '/pc/pedidos', U);
  const toque = (P, url) => P.rota({ url, method: 'POST', headers: { get: () => '' }, json: async () => ({}) }, '/pc/toque', U);
  const tarefa = async (P, id) => (await P.tarefas()).find(x => x.id === id);
  // Revisor AD: PC fora do ar → o botão sai com o seq do PC (troca o "parou de responder"); cada cenário aqui tem uma tarefa só.
  const botoes = (av, id) => av.filter(x => x.titulo === 'Mandar para o outro PC?' && x.opcoes && (x.opcoes.seq === 'pc-' + id || /^pc-agente-/.test(x.opcoes.seq)));
  async function novoY() {
    const P = novo(); const av = [];
    P.c.avisarCelular = async (texto, titulo, opcoes) => { av.push({ texto, titulo, opcoes }); return { ok: true }; };
    await ligar(P, K1, 'Leonardo', L); await ligar(P, K2, 'DESKTOP-UU83OER', G);
    const pcL = (await P.pcs()).find(p => p.apelido === L).id, pcG = (await P.pcs()).find(p => p.apelido === G).id;
    return { P, av, pcL, pcG };
  }
  const base = off;
  // 1) espera a vez na tela 15 min com o outro PC livre → 1 botão; toque move; PC antigo não pega; token 2x não move de novo
  { const { P, av, pcL, pcG } = await novoY();
    await F(P, 'ficha_cliente', { cliente: 'Herbomel', texto: 'Mel de teste.' });
    const a = await T(P, { texto: 'Abra o painel e confira os números do dia', pc: L, tela: true, cliente: 'nenhum' });
    await pl(P, K1, { ids: [], livres: 3 }); await and(P, K1, a.id);
    const b = await T(P, { texto: 'Abra o site loja-teste.com.br da Herbomel e confira o carrinho', pc: L, tela: true, peso: 'forte', cliente: 'Herbomel' });
    conf('28Y B espera a tela do PC do Leonardo', !!b.esperando_tela && !b.erro, b);
    for (let m = 0; m < 14; m++) { off += 60e3; await pl(P, K1, { ids: [a.id], livres: 3 }); await and(P, K1, a.id); await pl(P, K2, { ids: [], livres: 5 }); await P.vigiar(); }
    conf('28Y antes de 15 min: sem botão', botoes(av, b.id).length === 0, av.map(x => x.titulo));
    for (let m = 0; m < 3; m++) { off += 60e3; await pl(P, K1, { ids: [a.id], livres: 3 }); await and(P, K1, a.id); await pl(P, K2, { ids: [], livres: 5 }); await P.vigiar(); }
    const bt = botoes(av, b.id);
    const acts = bt.length ? bt[0].opcoes.actions : [];
    conf('28Y 15 min na fila da tela + outro PC livre: UM aviso com o botão http "Mandar p/ outro PC"', bt.length === 1 && acts.length === 1 && acts[0].label === 'Mandar p/ outro PC' && acts[0].method === 'POST' &&
      new RegExp('^' + ORIG + '/pc/toque\\?t=[0-9a-f]{32}$').test(acts[0].url) && /esperando a vez na tela do PC do Leonardo/.test(bt[0].texto) && /O PC Gabriela está livre/.test(bt[0].texto) && /nada muda de PC/.test(bt[0].texto), bt);
    for (let m = 0; m < 5; m++) { off += 60e3; await P.vigiar(); }
    conf('28Y não repete o aviso nem o botão', botoes(av, b.id).length === 1, botoes(av, b.id).length);
    conf('28Y sem o toque: nada muda de PC', (await tarefa(P, b.id)).pc === pcL && (await tarefa(P, b.id)).aguardando);
    let r = await toque(P, acts[0].url);
    const tb = await tarefa(P, b.id);
    conf('28Y toque: muda para o PC Gabriela, mantém cliente e peso', r.status === 200 && (await r.text()) === 'Mandada para o PC Gabriela.' && tb.pc === pcG && tb.movidaDe === pcL && tb.cliente === 'Herbomel' && tb.peso === 'forte' && !tb.aguardando, tb);
    const itG = ((await pl(P, K2, { ids: [], livres: 5 })).o.tarefas || []).find(x => x.id === b.id);
    conf('28Y o PC Gabriela recebe a tarefa nova (mesmo id, peso, ficha)', itG && itG.tipo === 'nova' && itG.peso === 'forte' && /Mel de teste/.test(itG.texto), itG);
    conf('28Y avisa curto que mudou', av.some(x => x.titulo === 'Tarefa mudou de PC' && /^Mudou para o PC Gabriela: /.test(x.texto) && x.opcoes && x.opcoes.seq === 'pc-' + b.id), av.at(-1));
    await res(P, K1, a.id);
    const p1 = ids(await pl(P, K1, { ids: [], livres: 3 }));
    conf('28Y o PC antigo não pega mais (nem quando a tela dele fica livre)', p1.every(x => !x.includes(b.id)), p1);
    const an = await and(P, K1, b.id);
    conf('28Y andamento do PC antigo para essa tarefa: manda parar', an.o && an.o.cancelar === true, an);
    r = await toque(P, acts[0].url);
    const p2 = ids(await pl(P, K2, { ids: [b.id], livres: 5 }));
    conf('28Y token usado 2 vezes: não move de novo', /já foi usada ou venceu/.test(await r.text()) && (await tarefa(P, b.id)).pc === pcG && p2.every(x => !x.includes(b.id)), p2);
    for (let m = 0; m < 20; m++) { off += 60e3; await P.vigiar(); }
    conf('28Y tarefa que já mudou uma vez não ganha botão de novo', botoes(av, b.id).length === 1);
    off = base;
  }
  // 2) PC fora do ar 5 min com a tarefa na fila → botão; toque move; o PC volta e não recebe
  { const { P, av, pcL, pcG } = await novoY();
    await pl(P, K2, { ids: [], livres: 5 });
    const a = await T(P, { texto: 'Renomeie os arquivos da pasta X', pc: L, tela: false });
    for (let m = 0; m < 4; m++) { off += 60e3; await pl(P, K2, { ids: [], livres: 5 }); await P.vigiar(); }
    conf('28Y PC fora do ar há 4 min: ainda sem botão', botoes(av, a.id).length === 0);
    for (let m = 0; m < 2; m++) { off += 60e3; await pl(P, K2, { ids: [], livres: 5 }); await P.vigiar(); }
    const bt = botoes(av, a.id);
    conf('28Y PC fora do ar há 5 min + outro PC livre: botão', bt.length === 1 && /o PC do Leonardo está fora do ar/.test(bt[0].texto), av.map(x => x.titulo));
    const r = await toque(P, bt[0].opcoes.actions[0].url);
    const itG = ((await pl(P, K2, { ids: [], livres: 5 })).o.tarefas || []).find(x => x.id === a.id);
    conf('28Y toque: o PC Gabriela recebe', (await r.text()) === 'Mandada para o PC Gabriela.' && itG && itG.tipo === 'nova', itG);
    const p1 = ids(await pl(P, K1, { ids: [], livres: 3 }));
    conf('28Y o PC do Leonardo volta e não recebe a tarefa (nem cancelar: nunca tinha recebido)', p1.every(x => !x.includes(a.id)), p1);
    off = base;
  }
  // 3) esperando vaga no PC cheio 15 min → botão; toque: o PC antigo recebe "cancelar"
  { const { P, av, pcL, pcG } = await novoY();
    const a = await T(P, { texto: 'Renomeie os arquivos da pasta Y', pc: L, tela: false });
    await pl(P, K1, { ids: [], rodando: 10, livres: 0 });
    for (let m = 0; m < 16; m++) { off += 60e3; await pl(P, K1, { ids: [a.id], rodando: 10, livres: 0 }); await pl(P, K2, { ids: [], livres: 5 }); await P.vigiar(); }
    const bt = botoes(av, a.id);
    conf('28Y PC cheio 15 min com a tarefa esperando vaga: botão', bt.length === 1 && /está sem vaga/.test(bt[0].texto), av.map(x => x.titulo));
    await toque(P, bt[0].opcoes.actions[0].url);
    const p1 = ids(await pl(P, K1, { ids: [a.id], rodando: 10, livres: 0 }));
    const p2 = ids(await pl(P, K2, { ids: [], livres: 5 }));
    conf('28Y toque: PC antigo recebe cancelar, o novo recebe a tarefa', p1.includes('cancelar:' + a.id) && p2.includes('nova:' + a.id) && (await tarefa(P, a.id)).estado === 'fila', { p1, p2 });
    off = base;
  }
  // 4) quando NÃO aparece: madrugada, editor, login preso ao PC atual, ficha que prende, deslogado no outro, sem outro PC livre, desligado
  const parado = async (P, av, a, k2 = { ids: [], livres: 5 }) => {
    for (let m = 0; m < 20; m++) { off += 60e3; if (k2) await pl(P, K2, k2); await P.vigiar(); }
    return botoes(av, a.id).length;
  };
  { const { P, av } = await novoY();
    while (E.horaBRnum(Date.now()) !== 1) off += 3600e3;
    const a = await T(P, { texto: 'Renomeie os arquivos da pasta X', pc: L, tela: false });
    conf('28Y de madrugada (1 h): sem botão', (await parado(P, av, a)) === 0);
    off = base;
  }
  { const { P, av } = await novoY();
    const a = await T(P, { texto: 'Edite o vídeo do mel', pc: L, onde: 'editor' });
    conf('28Y tarefa do editor: sem botão', (await parado(P, av, a)) === 0);
    off = base;
  }
  { const { P, av } = await novoY();
    const a = await T(P, { texto: 'Confira a campanha no Meta da Labevic', pc: L, tela: true });
    conf('28Y login que fica só no PC atual (mapa): sem botão', !a.erro && (await parado(P, av, a)) === 0, a);
    off = base;
  }
  { const { P, av } = await novoY();
    await F(P, 'ficha_cliente', { cliente: 'Cliente Teste', texto: 'Contas: navegador K no PC do Leonardo.' });
    const a = await T(P, { texto: 'Organize as fotos da pasta do Cliente Teste', pc: L, tela: false, cliente: 'Cliente Teste' });
    conf('28Y cliente cuja ficha prende a um PC: sem botão', !a.erro && (await parado(P, av, a)) === 0, a);
    off = base;
  }
  { const { P, av, pcG } = await novoY();
    await P.s.put('pcLogins', { [pcG + '|site:loja-teste.com.br']: { estado: 'deslogado', quando: Date.now(), id: 'x' } });
    const a = await T(P, { texto: 'Abra o site loja-teste.com.br e confira os pedidos', pc: L, tela: true });
    conf('28Y login deslogado no outro PC: sem botão', !a.erro && (await parado(P, av, a)) === 0, a);
    off = base;
  }
  { const { P, av } = await novoY();
    const a = await T(P, { texto: 'Renomeie os arquivos da pasta X', pc: L, tela: false });
    const n1 = await parado(P, av, a, { ids: [], rodando: 10, livres: 0 });
    off = base;
    const y2 = await novoY();
    await pl(y2.P, K2, { ids: [], livres: 5 });   // o outro PC deu sinal uma vez e depois caiu
    const b = await T(y2.P, { texto: 'Renomeie os arquivos da pasta X', pc: L, tela: false });
    const n2 = await parado(y2.P, y2.av, b, null);
    conf('28Y sem outro PC livre (cheio ou fora do ar): sem botão', n1 === 0 && n2 === 0, { n1, n2 });
    off = base;
  }
  { const { P, av } = await novoY();
    E.OUTRO_PC.ligado = false;
    const a = await T(P, { texto: 'Renomeie os arquivos da pasta X', pc: L, tela: false });
    conf('28Y OUTRO_PC.ligado = false: sem botão', (await parado(P, av, a)) === 0);
    E.OUTRO_PC.ligado = true;
    off = base;
  }
  // 5) toque depois que a tarefa começou: não move
  { const { P, av, pcL } = await novoY();
    const a = await T(P, { texto: 'Renomeie os arquivos da pasta Z', pc: L, tela: false });
    for (let m = 0; m < 6; m++) { off += 60e3; await pl(P, K2, { ids: [], livres: 5 }); await P.vigiar(); }
    const bt = botoes(av, a.id);
    await pl(P, K1, { ids: [] }); await and(P, K1, a.id);
    const r = await toque(P, bt[0].opcoes.actions[0].url);
    conf('28Y tarefa já rodando: o toque não move', /Não mudei/.test(await r.text()) && (await tarefa(P, a.id)).pc === pcL && (await tarefa(P, a.id)).estado === 'rodando');
    off = base;
  }
  const { PC_INSTRUCOES } = await import('../src/pc.js');
  conf('28Y PC_INSTRUCOES não cresceu', PC_INSTRUCOES.length === 2554, PC_INSTRUCOES.length);
}
{ // 29AD (18/12) revisor AD dos commits 1ec76e4 (conferir negativo), 67e56c9 (abas) e eb6dfdf (outro PC)
  const { negativoSemProva } = await import('../src/pc.js');
  const E = await import('../src/esteira.js');
  const base = off;
  // 1) resultado de rotina ("não tem pedidos novos", "nada pendente", "nenhum anúncio reprovado") não é negação a conferir
  conf('29AD rotina não confere: pedidos novos, nada pendente, mensagem nova, anúncio reprovado negado',
    !['Pronto. Não tem pedidos novos hoje.', 'Não tem nada pendente.', 'Não há pedidos novos.', 'Nenhuma mensagem nova no direct.', 'Não apareceu nenhum comentário novo.',
      'Pronto, nenhum anúncio reprovado.', 'Não tem mais nada a fazer.', 'Não existe duplicidade.'].some(negativoSemProva));
  conf('29AD negação de verdade continua conferindo (acesso, não encontrei, não existe, restrita)',
    ['Não tem acesso aos novos anúncios.', 'Não encontrei a campanha do mel.', 'Não existe a campanha nova.', 'Não tem a campanha do mel no gerenciador.',
      'Não tem pedidos novos, mas a conta está restrita.', 'Nenhuma campanha encontrada.'].every(negativoSemProva));
  { const P = await setup();
    const a = await T(P, { texto: 'Abra a Shopee no navegador e veja se há pedidos novos', pc: L, tela: true, revisar: false });
    await poll(P, K1);
    const r = await P.rota(req({ id: a.id, estado: 'feita', resposta: 'Pronto. Não tem pedidos novos hoje.', sessao: 'sessao-ad-00001' }, K1), '/pc/resultado', U);
    conf('29AD "não tem pedidos novos" entrega direto (sem segunda volta)', !r.o.conferindo && (await ver(P, a.id)).estado === 'feita', r.o); }
  // helpers do botão
  const ORIG = 'https://painel-teste.exemplo.workers.dev';
  const pl = (P, k, body = {}) => P.rota({ ...req(body, k), url: ORIG + '/pc/pedidos', method: 'POST' }, '/pc/pedidos', U);
  const toque = (P, url) => P.rota({ url, method: 'POST', headers: { get: () => '' }, json: async () => ({}) }, '/pc/toque', U);
  const tarefa = async (P, id) => (await P.tarefas()).find(x => x.id === id);
  const BT = 'Mandar para o outro PC?';
  async function novoAD() {
    const P = novo(); const av = [];
    P.c.avisarCelular = async (texto, titulo, opcoes) => { av.push({ texto, titulo, opcoes }); return { ok: true }; };
    await ligar(P, K1, 'Leonardo', L); await ligar(P, K2, 'DESKTOP-UU83OER', G);
    const pcL = (await P.pcs()).find(p => p.apelido === L).id, pcG = (await P.pcs()).find(p => p.apelido === G).id;
    return { P, av, pcL, pcG };
  }
  // 2a) PC cheio: o botão substitui o aviso de "PC cheio" (sem dois avisos na mesma hora) e leva quantas rodam
  { const { P, av } = await novoAD();
    const a = await T(P, { texto: 'Renomeie os arquivos da pasta Y', pc: L, tela: false });
    await pl(P, K1, { ids: [], rodando: 10, livres: 0 });
    for (let m = 0; m < 16; m++) { off += 60e3; await pl(P, K1, { ids: [a.id], rodando: 10, livres: 0 }); await pl(P, K2, { ids: [], livres: 5 }); await P.vigiar(); }
    const bt = av.filter(x => x.titulo === BT);
    conf('29AD PC cheio com botão: só o aviso com o botão (sem "PC do Leonardo cheio" junto)', bt.length === 1 && !av.some(x => /cheio$/.test(x.titulo)), av.map(x => x.titulo));
    conf('29AD o aviso com o botão diz quantas rodam (informação do aviso de PC cheio)', bt.length === 1 && /sem vaga \(10 rodando\)/.test(bt[0].texto), bt.map(x => x.texto));
    off = base; }
  { const { P, av } = await novoAD();   // editor não ganha botão → o aviso de PC cheio continua saindo
    const e = await T(P, { texto: 'Corte o vídeo de teste', pc: L, onde: 'editor' });
    await pl(P, K1, { ids: [], rodando: 10, livres: 0 });
    for (let m = 0; m < 16; m++) { off += 60e3; await pl(P, K1, { ids: [e.id], rodando: 10, livres: 0 }); await pl(P, K2, { ids: [], livres: 5 }); await P.vigiar(); }
    conf('29AD PC cheio sem botão possível (editor): o aviso de PC cheio sai como antes', av.some(x => x.titulo === 'PC do Leonardo cheio') && !av.some(x => x.titulo === BT), av.map(x => x.titulo));
    off = base; }
  // 2b) PC fora do ar: o botão troca o "parou de responder" no celular (mesmo seq do PC) e leva o que ele dizia
  { const { P, av, pcL } = await novoAD();
    await pl(P, K1, { ids: [], livres: 5 }); await pl(P, K2, { ids: [], livres: 5 });
    const a = await T(P, { texto: 'Renomeie os arquivos da pasta X', pc: L, tela: false });
    for (let m = 0; m < 6; m++) { off += 60e3; await pl(P, K2, { ids: [], livres: 5 }); await P.vigiar(); }
    const parou = av.find(x => /parou de responder/.test(x.titulo)), bt = av.filter(x => x.titulo === BT);
    conf('29AD fora do ar: o botão sai com o mesmo seq do "parou de responder" (troca, não soma)', parou && bt.length === 1 && bt[0].opcoes.seq === parou.opcoes.seq && parou.opcoes.seq === 'pc-agente-' + pcL, av.map(x => [x.titulo, x.opcoes && x.opcoes.seq]));
    conf('29AD o botão leva "sem sinal" e "confira se está ligado e com internet"', bt.length === 1 && /sem sinal há \d+ min; confira se está ligado e com internet/.test(bt[0].texto), bt.map(x => x.texto));
    const b = await T(P, { texto: 'Renomeie os arquivos da pasta W', pc: L, tela: false });
    for (let m = 0; m < 6; m++) { off += 60e3; await pl(P, K2, { ids: [], livres: 5 }); await P.vigiar(); }
    const bt2 = av.filter(x => x.titulo === BT);
    conf('29AD segunda tarefa do mesmo PC fora do ar: botão com o seq dela (não apaga o botão da primeira)', bt2.length === 2 && bt2[1].opcoes.seq === 'pc-' + b.id, bt2.map(x => x.opcoes.seq));
    await pl(P, K1, { ids: [] }); await P.vigiar();
    const volt = av.find(x => /voltou$/.test(x.titulo));
    conf('29AD o PC voltou: o "voltou" troca o aviso do botão (mesmo seq)', volt && volt.opcoes.seq === 'pc-agente-' + pcL, av.map(x => x.titulo));
    off = base; }
  // 3) login de um PC só pelo cliente (sem o nome no texto): sem botão para o outro PC; Google (nos dois) continua com botão
  async function esperaTela(cliente, texto, pcDe, kDe, kOutro) {
    const { P, av } = await novoAD();
    await F(P, 'ficha_cliente', { cliente, texto: 'Ficha de teste.' });
    const a = await T(P, { texto: 'Abra o painel e confira os números do dia', pc: pcDe, tela: true, cliente: 'nenhum' });
    await pl(P, kDe, { ids: [], livres: 3 }); await and(P, kDe, a.id);
    const b = await T(P, { texto, pc: pcDe, tela: true, cliente });
    for (let m = 0; m < 17; m++) { off += 60e3; await pl(P, kDe, { ids: [a.id], livres: 3 }); await and(P, kDe, a.id); await pl(P, kOutro, { ids: [], livres: 5 }); await P.vigiar(); }
    off = base;
    return { b, n: av.filter(x => x.titulo === BT).length };
  }
  { const h = await esperaTela('Herbomel', 'No Gerenciador de Anúncios, veja o resultado da campanha do mel de ontem', G, K2, K1);
    conf('29AD Meta da Herbomel (cliente só no campo) esperando no PC Gabriela: sem botão para o PC do Leonardo', !h.b.erro && h.b.esperando_tela && h.n === 0, h);
    const l = await esperaTela('Labevic', 'No Gerenciador de Anúncios, veja o resultado da campanha de ontem', L, K1, K2);
    conf('29AD Meta da Labevic (cliente só no campo) esperando no PC do Leonardo: sem botão para o PC Gabriela', !l.b.erro && l.b.esperando_tela && l.n === 0, l);
    const g = await esperaTela('Herbomel', 'No Google Ads, veja o resultado da campanha do mel de ontem', G, K2, K1);
    conf('29AD Google Ads da Herbomel (login nos dois PCs): botão continua', !g.b.erro && g.n === 1, g); }
  // 4) tarefa com vaga de aba mudada para um PC sem abas: perde a aba e segura a trava da tela de lá
  { const { P, av, pcG } = await novoAD();
    await pl(P, K1, { ids: [], abas: 2, livres: 5 }); await pl(P, K2, { ids: [], livres: 5 });
    const a = await T(P, { texto: 'Abra o site exemplo.com.br no Chrome e confira o preço do kit', pc: L, tela: true });
    for (let m = 0; m < 7; m++) { off += 60e3; await pl(P, K2, { ids: [], livres: 5 }); await P.vigiar(); }
    const bt = av.filter(x => x.titulo === BT);
    const temAba = !!(await tarefa(P, a.id)).aba;
    if (bt.length) await toque(P, bt[0].opcoes.actions[0].url);
    const t = await tarefa(P, a.id);
    const it = ((await pl(P, K2, { ids: [], livres: 5 })).o.tarefas || []).find(x => x.id === a.id);
    const c = await T(P, { texto: 'Use o mouse e organize a área de trabalho', pc: G, tela: true });
    conf('29AD movida de PC com abas para PC sem abas: sai sem aba e sem "Grupo de abas"', temAba && bt.length === 1 && t.pc === pcG && !t.aba && it && !it.aba && !/Grupo de abas/.test(it.texto), { t, it });
    conf('29AD e segura a tela do PC novo (a próxima de tela espera a vez)', !!c.esperando_tela, c);
    off = base; }
  // 4b) o agente parou de dizer abas com tarefas rodando em abas: elas voltam a segurar a tela (uma por vez)
  { const P = await setup();
    await poll(P, K1, { abas: 2 });
    const a = await T(P, { texto: 'Abra a Shopee no navegador e confira os pedidos de hoje', pc: L, tela: true });
    const b = await T(P, { texto: 'Abra o site exemplo.com.br no Chrome e confira o preço do kit', pc: L, tela: true });
    await poll(P, K1, { abas: 2 }); await and(P, K1, a.id); await and(P, K1, b.id);
    await poll(P, K1, { ids: [a.id, b.id] });   // sem o campo abas
    const e = await F(P, 'estado_pc', {});
    const c = await T(P, { texto: 'Abra o TikTok no navegador e confira os comentários', pc: L, tela: true });
    conf('29AD agente sem abas com 2 rodando em abas: estado_pc diz tela ocupada e a nova espera', e.pcs.find(x => x.apelido === L).tela_ocupada === true && !!c.esperando_tela, [e.pcs, c]);
    await res(P, K1, a.id); await res(P, K1, b.id);
    conf('29AD acabaram as duas: a nova sai sozinha', ids(await poll(P, K1, { ids: [] })).includes('nova:' + c.id)); }
  const { PC_INSTRUCOES } = await import('../src/pc.js');
  conf('29AD PC_INSTRUCOES não cresceu', PC_INSTRUCOES.length === 2554, PC_INSTRUCOES.length);
}
{ // 29AE (18/12) bom dia único às 7 h: o que rolou de noite (prontas e erros por PC, gasto guardado, perguntas)
  const E = await import('../src/esteira.js');
  const hora = h => { let d = Date.now() - Date.now() % 3600e3; while (E.horaBRnum(d) !== h) d += 3600e3; return d; };
  const ir = ms => { off += ms - Date.now(); };
  const base = off;
  const BD = /^Bom dia: o que rolou de noite$/;
  async function cenaAE() {
    const P = novo(); const av = [];
    P.c.avisarCelular = async function (texto, titulo, extra) { av.push({ texto, titulo, extra, h: E.horaBRnum(Date.now()) }); return { ok: true }; };
    await ligar(P, K1, 'Leonardo', L); await ligar(P, K2, 'DESKTOP-UU83OER', G);
    return { P, av };
  }
  async function fazer(P, k, pc, textos, estado = 'feita') {
    const ts = [];
    for (const texto of textos) ts.push(await T(P, { texto, pc, tela: false, revisar: false }));
    await poll(P, k);
    for (const t of ts) await P.rota(req({ id: t.id, estado, resposta: estado === 'erro' ? 'Erro: deu ruim.' : 'Pronto.' }, k), '/pc/resultado', U);
    return ts;
  }
  { // 1) tarefas prontas de madrugada: às 7 h sai UM aviso com a contagem por PC (5 nomes + "e mais N"), erro, prioridade 3
    const { P, av } = await cenaAE();
    ir(hora(1));
    await fazer(P, K1, L, ['Renomear fotos da pasta A', 'Renomear fotos da pasta B', 'Listar arquivos da pasta C', 'Copiar planilha D']);
    await fazer(P, K2, G, ['Baixar notas da pasta E', 'Conferir pasta F', 'Organizar pasta G']);
    await fazer(P, K2, G, ['Mover vídeos da pasta H'], 'erro');
    ir(hora(7) + 5 * 60e3); av.length = 0;
    await poll(P, K1); await poll(P, K2);
    const r = await P.vigiar();
    const bd = av.filter(x => BD.test(x.titulo));
    const b = bd[0] || {};
    conf('29AE às 7 h: UM aviso "Bom dia: o que rolou de noite", prioridade 3, sem seq', bd.length === 1 && b.extra && b.extra.prioridade === 3 && !b.extra.seq && av.length === 1, av);
    conf('29AE contagem por PC desde as 23 h (4 + 3) e o erro', /Prontas desde as 23 h: 7/.test(b.texto) && /PC do Leonardo \(4\):/.test(b.texto) && /PC Gabriela \(3\):/.test(b.texto) &&
      /Com erro \(1\):\n• Mover vídeos da pasta H \(PC Gabriela/.test(b.texto), b.texto);
    conf('29AE no máximo 5 nomes + "e mais 2"', (b.texto.match(/^• (Renomear|Listar|Copiar|Baixar|Conferir|Organizar)/gm) || []).length === 5 && /• e mais 2/.test(b.texto), b.texto);
    conf('29AE o vigia conta o que saiu', r.bomDia && r.bomDia.prontas === 7 && r.bomDia.erros === 1 && r.bomDia.saiu, r.bomDia);
    await P.vigiar(); ir(hora(7) + 50 * 60e3); await poll(P, K1); await poll(P, K2); await P.vigiar();
    conf('29AE não repete no mesmo dia', av.filter(x => BD.test(x.titulo)).length === 1, av.map(x => x.h + 'h ' + x.titulo));
    off = base;
  }
  { // 2) com pergunta e gasto guardado: junta tudo num aviso só (sem o "Bom dia: 1 pergunta aberta" nem o gasto à parte)
    const { P, av } = await cenaAE();
    ir(hora(2));
    await fazer(P, K1, L, ['Renomear fotos da pasta A']);
    const q = await T(P, { texto: 'Organizar as fotos de outubro', pc: L, tela: false, revisar: false });
    await poll(P, K1);
    await P.rota(req({ id: q.id, estado: 'pergunta', resposta: 'Qual pasta uso? 1) Fotos 2) Imagens' }, K1), '/pc/resultado', U);
    ir(hora(3));
    const g = {}; const dia = d => new Date(Date.now() - 3 * 3600e3 - d * 86400e3).toISOString().slice(0, 10);
    for (let d = 1; d <= 5; d++) g[dia(d)] = { total: { n: 5, custo: 4, tokens: 1 } };
    g[dia(0)] = { total: { n: 9, custo: 9, tokens: 1 } };
    await P.s.put('pcGasto', g);
    await poll(P, K1); await poll(P, K2);
    const v3 = await P.vigiar();
    conf('29AE às 3 h: gasto alto guardado, nada sai', v3.gastoGuardado && !av.some(x => /Gasto/.test(x.titulo) && x.h === 3), av.map(x => x.h + 'h ' + x.titulo));
    ir(hora(7)); av.length = 0;
    await poll(P, K1); await poll(P, K2);
    await P.vigiar();
    const b = av.find(x => BD.test(x.titulo)) || {};
    conf('29AE com pergunta e gasto: só UM aviso às 7 h', av.length === 1 && !av.some(x => /pergunta aberta|perguntas abertas/.test(x.titulo) || /^Gasto/.test(x.titulo)), av.map(x => x.titulo));
    conf('29AE o bom dia traz a pergunta (P1, PC, pergunta e opções)', /1 pergunta esperando você/.test(b.texto) && /P1 · PC do Leonardo/.test(b.texto) && /Qual pasta uso\?/.test(b.texto) &&
      /1\) Fotos · 2\) Imagens/.test(b.texto) && /ex\.: P1/.test(b.texto), b.texto);
    conf('29AE o bom dia traz o gasto guardado (sem perder o texto)', /Gasto dos PCs alto hoje:\nHoje: US\$ 9\.00/.test(b.texto) && /PC do Leonardo \(1\)/.test(b.texto), b.texto);
    ir(hora(7) + 30 * 60e3); await poll(P, K1); await poll(P, K2); await P.vigiar();
    conf('29AE gasto guardado não sai de novo depois', !av.some(x => /^Gasto/.test(x.titulo)) && av.filter(x => BD.test(x.titulo)).length === 1, av.map(x => x.titulo));
    off = base;
  }
  { // 3) noite vazia (só coisa feita antes das 23 h) e sem pergunta: nada sai
    const { P, av } = await cenaAE();
    ir(hora(22));
    await fazer(P, K1, L, ['Renomear fotos da pasta A']);
    ir(hora(7)); av.length = 0;
    await poll(P, K1); await poll(P, K2);
    const r = await P.vigiar();
    conf('29AE noite vazia: nada sai', !av.length && r.bomDia && !r.bomDia.saiu, { av, b: r.bomDia });
    off = base;
  }
  { // 4) BOM_DIA.ligado = false: como era (aviso das perguntas à parte e sem o bom dia novo)
    const { P, av } = await cenaAE();
    E.BOM_DIA.ligado = false;
    ir(hora(2));
    await fazer(P, K1, L, ['Renomear fotos da pasta A']);
    const q = await T(P, { texto: 'Organizar as fotos de outubro', pc: L, tela: false, revisar: false });
    await poll(P, K1);
    await P.rota(req({ id: q.id, estado: 'pergunta', resposta: 'Qual pasta uso? 1) Fotos 2) Imagens' }, K1), '/pc/resultado', U);
    ir(hora(7)); av.length = 0;
    await poll(P, K1); await poll(P, K2);
    const r = await P.vigiar();
    conf('29AE desligado: sai o "Bom dia: 1 pergunta aberta" de antes (sem extra) e não o novo', !r.bomDia && av.length === 1 && av[0].titulo === 'Bom dia: 1 pergunta aberta' && !av[0].extra, av);
    E.BOM_DIA.ligado = true;
    off = base;
  }
  const { PC_INSTRUCOES } = await import('../src/pc.js');
  conf('29AE PC_INSTRUCOES não cresceu', PC_INSTRUCOES.length === 2554, PC_INSTRUCOES.length);
}
{ // 29AH (18/12) continuação que não chega: caso real de 17/12 (parou pelo limite, continuou sozinha uma vez e o agente
  // não pegou; ficou parada até alguém cobrar). Caminho 1: o agente segue dizendo nos ids que "tem" a tarefa (o fim da
  // rodada velha guardado) e nunca começa a continuação: hoje ninguém avisa e a tela fica presa. Caminho 2: o mesmo
  // resultado chega 2 vezes (resposta do 1º POST perdida) e transforma a continuação em pergunta (e soma o gasto 2 vezes).
  const E = await import('../src/esteira.js');
  const base = off;
  const novoAH = async () => {
    const P = novo(); const av = [];
    P.c.avisarCelular = async (texto, titulo) => { av.push({ titulo, texto }); return { ok: true }; };
    await ligar(P, K1, 'Leonardo', L); await ligar(P, K2, 'DESKTOP-UU83OER', G);
    return { P, av };
  };
  const S = 'sessao-cont-29ah-0001';
  const GASTO = { custo_usd: 0.8, rodadas: 12, entrada: 900, saida: 300, modelo: 'sonnet' };
  const limite = (P, id, extra = {}) => P.rota(req({ id, estado: 'pergunta', resposta: 'Parei pelo limite de 8 min do tipo.', sessao: S, limite_tipo: true, gasto: GASTO, ...extra }, K1), '/pc/resultado', U);
  const naoComecou = av => av.filter(x => /não começou/.test(x.texto));
  const tarefa = async (P, id) => (await P.tarefas()).find(x => x.id === id);
  // 1) caminho 1: continuação entregue, o agente diz que "tem" e nunca começa
  { const { P, av } = await novoAH();
    const a = await T(P, { texto: 'Abra o painel do site e confira os pedidos do dia', pc: L, tela: true, revisar: false, cliente: 'nenhum' });
    await poll(P, K1, { ids: [], livres: 3 }); await and(P, K1, a.id);
    const x = await limite(P, a.id);
    const b = await T(P, { texto: 'Abra a agenda no navegador e confira amanhã', pc: L, tela: true, revisar: false, cliente: 'nenhum' });
    const p = await poll(P, K1, { ids: [a.id], livres: 3 });   // continuação chega; o agente ainda lista a rodada velha
    conf('29AH continuou sozinha e a continuação foi entregue', x.o.continuou && ids(p).includes('continuar:' + a.id) && !!b.esperando_tela, { x: x.o, p: ids(p) });
    for (let m = 0; m < 7; m++) { off += 60e3; await poll(P, K1, { ids: [a.id], livres: 3 }); await P.vigiar(); }
    conf('29AH 7 min sem começar: ainda não avisa (dentro do limite de sem passo novo)', naoComecou(av).length === 0, av.map(y => y.titulo));
    for (let m = 0; m < 2; m++) { off += 60e3; await poll(P, K1, { ids: [a.id], livres: 3 }); await P.vigiar(); }
    const n = naoComecou(av);
    conf('29AH 9 min entregue e sem nenhum andamento: avisa na hora que a continuação não começou', n.length === 1 && n[0].texto.includes(a.id) && /Tarefa sem passo novo/.test(n[0].titulo), av);
    const e = await F(P, 'perguntas_pc', {});
    conf('29AH e entra na lista "esperando você" (sem passo novo)', e.travadas.some(y => y.id === a.id), e);
    for (let m = 0; m < 5; m++) { off += 60e3; await poll(P, K1, { ids: [a.id], livres: 3 }); await P.vigiar(); }
    conf('29AH não repete o aviso', naoComecou(av).length === 1, naoComecou(av).length);
    await and(P, K1, a.id);
    const e2 = await F(P, 'perguntas_pc', {});
    conf('29AH começou (andamento): sai da lista', !e2.travadas.some(y => y.id === a.id) && (await ver(P, a.id)).estado === 'rodando', e2);
    off = base;
  }
  // 2) controle: continuação que começa logo não avisa; PC fora do ar ou sem vaga não avisa por aqui (tem aviso próprio)
  { const { P, av } = await novoAH();
    const a = await T(P, { texto: 'Abra o painel do site e confira os pedidos do dia', pc: L, tela: true, revisar: false, cliente: 'nenhum' });
    await poll(P, K1, { ids: [], livres: 3 }); await and(P, K1, a.id); await limite(P, a.id);
    await poll(P, K1, { ids: [a.id], livres: 3 });
    off += 60e3; await and(P, K1, a.id);
    for (let m = 0; m < 5; m++) { off += 60e3; await poll(P, K1, { ids: [a.id], livres: 3 }); await and(P, K1, a.id); await P.vigiar(); }
    conf('29AH continuação que começou: nenhum aviso de "não começou"', naoComecou(av).length === 0, av.map(y => y.titulo));
    const c = await T(P, { texto: 'Copie as fotos da pasta A para a pasta B', pc: G, tela: false, cliente: 'nenhum' });
    await poll(P, K2, { ids: [], livres: 3 }); await and(P, K2, c.id);
    await P.rota(req({ id: c.id, estado: 'pergunta', resposta: 'Parei pelo limite de 2 min do tipo.', sessao: 'sessao-cont-29ah-0002', limite_tipo: true }, K2), '/pc/resultado', U);
    await poll(P, K2, { ids: [c.id], livres: 3 });           // entregue e o PC caiu
    for (let m = 0; m < 15; m++) { off += 60e3; await poll(P, K1, { ids: [a.id], livres: 3 }); await and(P, K1, a.id); await P.vigiar(); }
    conf('29AH PC fora do ar depois da entrega: só o aviso de "parou de responder", não o de "não começou"', naoComecou(av).length === 0 && av.some(y => /parou de responder/.test(y.titulo)), av.map(y => y.titulo));
    off = base;
  }
  // 3) caminho 1 depois de esperar a vez: o tempo esperando a tela não conta; conta da entrega
  { const { P, av } = await novoAH();
    const a = await T(P, { texto: 'Abra o painel do site e confira os pedidos do dia', pc: L, tela: true, revisar: false, cliente: 'nenhum' });
    await poll(P, K1, { ids: [], livres: 3 }); await and(P, K1, a.id);
    const u = await T(P, { texto: 'Pause a campanha de teste no gerenciador', pc: L, tela: true, revisar: false, cliente: 'nenhum' });
    const r = await and(P, K1, a.id);
    await P.rota(req({ id: a.id, estado: 'cancelada', resposta: '', sessao: S }, K1), '/pc/resultado', U);
    await poll(P, K1, { ids: [], livres: 3 }); await and(P, K1, u.id);
    for (let m = 0; m < 20; m++) { off += 60e3; await poll(P, K1, { ids: [u.id], livres: 3 }); await and(P, K1, u.id); await P.vigiar(); }
    conf('29AH A deu a vez à urgente e esperou 20 min na fila: nenhum aviso de "não começou"', r.o.cancelar === true && naoComecou(av).length === 0 && (await ver(P, a.id)).esperando_tela, av.map(y => y.titulo));
    await res(P, K1, u.id);
    const p = await poll(P, K1, { ids: [], livres: 3 });
    conf('29AH a urgente acabou: a continuação de A é entregue', ids(p).includes('continuar:' + a.id), ids(p));
    for (let m = 0; m < 6; m++) { off += 60e3; await poll(P, K1, { ids: [a.id], livres: 3 }); await P.vigiar(); }
    conf('29AH 6 min depois da entrega: ainda não avisa', naoComecou(av).length === 0, av.map(y => y.titulo));
    for (let m = 0; m < 3; m++) { off += 60e3; await poll(P, K1, { ids: [a.id], livres: 3 }); await P.vigiar(); }
    conf('29AH 9 min depois da entrega sem começar: avisa', naoComecou(av).length === 1, av.map(y => y.titulo));
    off = base;
  }
  // 4) caminho 2: o mesmo resultado chega 2 vezes
  { const { P, av } = await novoAH();
    const a = await T(P, { texto: 'Abra o painel do site e confira os pedidos do dia', pc: L, tela: true, revisar: false, cliente: 'nenhum' });
    await poll(P, K1, { ids: [], livres: 3 }); await and(P, K1, a.id);
    const x1 = await limite(P, a.id);
    await poll(P, K1, { ids: [a.id], livres: 3 });           // entregue enquanto o agente ainda guardava o fim
    const x2 = await limite(P, a.id);                       // o agente manda o fim guardado de novo
    const t2 = await tarefa(P, a.id);
    conf('29AH resultado repetido é ignorado: a continuação segue (não vira pergunta, sem aviso de pergunta)', x1.o.continuou && x2.o.ignorado === true && t2.estado === 'fila' && t2.item && t2.item.tipo === 'continuar' && !av.some(y => /^Pergunta|^Dinheiro/.test(y.titulo)), { x2: x2.o, estado: t2.estado, av: av.map(y => y.titulo) });
    const g = await F(P, 'gasto_pc', {});
    conf('29AH e o gasto da rodada não conta 2 vezes', g.total && Math.abs(g.total.custo - 0.8) < 1e-6 && g.total.n === 1, g.total);
    off += 100e3;
    const p = await poll(P, K1, { ids: [], livres: 3 });
    const it = p.o.tarefas.find(y => y.id === a.id);
    conf('29AH agora o agente não lista mais: o servidor manda a continuação de novo, na mesma sessão', it && it.tipo === 'continuar' && it.sessao === S && it.limite_min === 45, ids(p));
    await and(P, K1, a.id);
    const x3 = await P.rota(req({ id: a.id, estado: 'feita', resposta: 'Conferi: 12 pedidos hoje.', sessao: S, gasto: { ...GASTO, custo_usd: 0.5 } }, K1), '/pc/resultado', U);
    conf('29AH o fim de verdade da continuação entra normal', !x3.o.ignorado && (await ver(P, a.id)).estado === 'feita', x3.o);
    // resultado igual SEM gasto (não dá para ter certeza que é repetido): segue como antes
    const b = await T(P, { texto: 'Copie as fotos da pasta A para a pasta B', pc: L, tela: false, cliente: 'nenhum' });
    await poll(P, K1, { ids: [], livres: 3 }); await and(P, K1, b.id);
    const sem = () => P.rota(req({ id: b.id, estado: 'pergunta', resposta: 'Parei pelo limite de 2 min do tipo.', sessao: 'sessao-cont-29ah-0003', limite_tipo: true }, K1), '/pc/resultado', U);
    await sem(); const y2 = await sem();
    conf('29AH igual sem gasto: não ignora (comportamento de antes)', !y2.o.ignorado && (await ver(P, b.id)).estado === 'pergunta', y2.o);
    off = base;
  }
  // 5) desligar: CONTINUACAO.ligado = false volta ao comportamento de antes
  { E.CONTINUACAO.ligado = false;
    const { P, av } = await novoAH();
    const a = await T(P, { texto: 'Abra o painel do site e confira os pedidos do dia', pc: L, tela: true, revisar: false, cliente: 'nenhum' });
    await poll(P, K1, { ids: [], livres: 3 }); await and(P, K1, a.id);
    await limite(P, a.id); await poll(P, K1, { ids: [a.id], livres: 3 });
    const x2 = await limite(P, a.id);
    conf('29AH desligado: resultado repetido vira pergunta como antes', !x2.o.ignorado && (await ver(P, a.id)).estado === 'pergunta', x2.o);
    const b = await T(P, { texto: 'Abra a agenda no navegador e confira amanhã', pc: L, tela: true, revisar: false, cliente: 'nenhum' });
    await poll(P, K1, { ids: [], livres: 3 }); await and(P, K1, b.id);
    await P.rota(req({ id: b.id, estado: 'pergunta', resposta: 'Parei pelo limite.', sessao: 'sessao-cont-29ah-0004', limite_tipo: true, gasto: GASTO }, K1), '/pc/resultado', U);
    await poll(P, K1, { ids: [b.id], livres: 3 });
    for (let m = 0; m < 12; m++) { off += 60e3; await poll(P, K1, { ids: [b.id], livres: 3 }); await P.vigiar(); }
    conf('29AH desligado: sem aviso de "não começou"', naoComecou(av).length === 0, av.map(y => y.titulo));
    E.CONTINUACAO.ligado = true;
    off = base;
  }
}
{ // 30AI (18/12) revisor AI dos commits 681ddff (botão substitui avisos), a6a040a (bom dia) e 4dcab35 (continuação)
  const E = await import('../src/esteira.js');
  const hora = h => { let d = Date.now() - Date.now() % 3600e3; while (E.horaBRnum(d) !== h) d += 3600e3; return d; };
  const ir = ms => { off += ms - Date.now(); };
  const base = off;
  const BD = /^Bom dia: o que rolou de noite$/;
  async function cenaAI() {
    const P = novo(); const av = [];
    P.c.avisarCelular = async function (texto, titulo, extra) { av.push({ texto, titulo, extra, h: E.horaBRnum(Date.now()) }); return { ok: true }; };
    await ligar(P, K1, 'Leonardo', L); await ligar(P, K2, 'DESKTOP-UU83OER', G);
    return { P, av };
  }
  async function pergunta(P, texto, resposta) {
    const q = await T(P, { texto, pc: L, tela: false, revisar: false, cliente: 'nenhum' });
    await poll(P, K1);
    await P.rota(req({ id: q.id, estado: 'pergunta', resposta }, K1), '/pc/resultado', U);
    return q;
  }
  const gastoAlto = async P => {
    const g = {}; const dia = d => new Date(Date.now() - 3 * 3600e3 - d * 86400e3).toISOString().slice(0, 10);
    for (let d = 1; d <= 5; d++) g[dia(d)] = { total: { n: 5, custo: 4, tokens: 1 } };
    g[dia(0)] = { total: { n: 9, custo: 9, tokens: 1 } };
    await P.s.put('pcGasto', g);
  };
  { // 1) pergunta com dinheiro de madrugada: o bom dia não pode sair mais baixo que o aviso de antes (prioridade 4)
    const { P, av } = await cenaAI();
    ir(hora(2));
    await pergunta(P, 'Suba a campanha nova do mel no Gerenciador de Anúncios', 'Aumento o orçamento para R$ 50 por dia? 1) Sim 2) Não');
    ir(hora(7)); av.length = 0;
    await poll(P, K1); await poll(P, K2);
    await P.vigiar();
    const b = av.find(x => BD.test(x.titulo)) || {};
    conf('30AI pergunta com dinheiro no bom dia: sai com prioridade 4 (não perde o destaque)', /R\$ 50/.test(b.texto || '') && b.extra && (b.extra.prioridade || 4) >= 4, av);
    ir(hora(7) + 31 * 60e3); await poll(P, K1); await poll(P, K2); await P.vigiar();
    conf('30AI e o reaviso de dinheiro continua (30 min depois)', av.some(x => x.titulo === 'Pergunta com dinheiro em jogo'), av.map(x => x.titulo));
    off = base;
  }
  { // 1b) sem dinheiro: continua prioridade 3
    const { P, av } = await cenaAI();
    ir(hora(2));
    await pergunta(P, 'Organizar as fotos de outubro', 'Qual pasta uso? 1) Fotos 2) Imagens');
    ir(hora(7)); av.length = 0;
    await poll(P, K1); await poll(P, K2);
    await P.vigiar();
    const b = av.find(x => BD.test(x.titulo)) || {};
    conf('30AI 3) nada de noite e pergunta aberta: sai o bom dia com a pergunta (prioridade 3)', av.length === 1 && /1 pergunta esperando você/.test(b.texto || '') && b.extra && b.extra.prioridade === 3, av);
    off = base;
  }
  { // 2) o vigia não rodou entre 7:00 e 7:59: perguntas e gasto guardado saem depois (não somem)
    const { P, av } = await cenaAI();
    ir(hora(2));
    await pergunta(P, 'Organizar as fotos de outubro', 'Qual pasta uso? 1) Fotos 2) Imagens');
    ir(hora(3)); await gastoAlto(P);
    await poll(P, K1); await poll(P, K2);
    const v3 = await P.vigiar();
    ir(hora(8) + 5 * 60e3); av.length = 0;
    await poll(P, K1); await poll(P, K2);
    await P.vigiar();
    conf('30AI sem a volta das 7 h: às 8 h sai o gasto guardado', v3.gastoGuardado && av.some(x => /^Gasto dos PCs alto/.test(x.titulo) && /Guardado da madrugada/.test(x.texto)), av.map(x => x.titulo));
    conf('30AI sem a volta das 7 h: às 8 h sai a pergunta', av.some(x => /esperando você/.test(x.titulo) && /Qual pasta uso/.test(x.texto)), av.map(x => x.titulo));
    off = base;
  }
  { // 5) o seq do PC no botão não apaga o aviso de pergunta/terminou de outra tarefa
    const ORIG = 'https://painel-teste.exemplo.workers.dev';
    const pl = (P, k, body = {}) => P.rota({ ...req(body, k), url: ORIG + '/pc/pedidos', method: 'POST' }, '/pc/pedidos', U);
    const P = novo(); const av = [];
    P.c.avisarCelular = async (texto, titulo, opcoes) => { av.push({ texto, titulo, opcoes }); return { ok: true }; };
    await ligar(P, K1, 'Leonardo', L); await ligar(P, K2, 'DESKTOP-UU83OER', G);
    const pcL = (await P.pcs()).find(p => p.apelido === L).id;
    await pl(P, K1, { ids: [], livres: 5 }); await pl(P, K2, { ids: [], livres: 5 });
    const q = await T(P, { texto: 'Organizar as fotos de outubro', pc: L, tela: false, revisar: false, cliente: 'nenhum' });
    const f = await T(P, { texto: 'Copie a planilha de novembro', pc: L, tela: false, revisar: false, cliente: 'nenhum' });
    await pl(P, K1, { ids: [], livres: 5 });
    await P.rota(req({ id: q.id, estado: 'pergunta', resposta: 'Qual pasta uso? 1) Fotos 2) Imagens' }, K1), '/pc/resultado', U);
    await P.rota(req({ id: f.id, estado: 'feita', resposta: 'Pronto.' }, K1), '/pc/resultado', U);
    const a = await T(P, { texto: 'Renomeie os arquivos da pasta X', pc: L, tela: false, cliente: 'nenhum' });
    for (let m = 0; m < 6; m++) { off += 60e3; await pl(P, K2, { ids: [], livres: 5 }); await P.vigiar(); }
    const bt = av.filter(x => x.titulo === 'Mandar para o outro PC?');
    const seqs = av.filter(x => x.opcoes && (x.opcoes.seq === 'pc-' + q.id || x.opcoes.seq === 'pc-' + f.id));
    conf('30AI botão com seq do PC: não usa o seq da pergunta nem do "terminou" de outra tarefa', bt.length === 1 && bt[0].opcoes.seq === 'pc-agente-' + pcL &&
      seqs.length >= 2 && !seqs.some(x => x.titulo === 'Mandar para o outro PC?'), av.map(x => [x.titulo, x.opcoes && x.opcoes.seq]));
    off = base;
  }
  { // 5b) vigia sem rodar uns minutos (cron falhou): o "parou de responder" não pode apagar o botão no celular (mesmo seq)
    const ORIG = 'https://painel-teste.exemplo.workers.dev';
    const pl = (P, k, body = {}) => P.rota({ ...req(body, k), url: ORIG + '/pc/pedidos', method: 'POST' }, '/pc/pedidos', U);
    const P = novo(); const av = [];
    P.c.avisarCelular = async (texto, titulo, opcoes) => { av.push({ texto, titulo, opcoes }); return { ok: true }; };
    await ligar(P, K1, 'Leonardo', L); await ligar(P, K2, 'DESKTOP-UU83OER', G);
    const pcL = (await P.pcs()).find(p => p.apelido === L).id;
    await pl(P, K1, { ids: [], livres: 5 }); await pl(P, K2, { ids: [], livres: 5 });
    const a = await T(P, { texto: 'Renomeie os arquivos da pasta X', pc: L, tela: false, cliente: 'nenhum' });
    for (let m = 0; m < 6; m++) { off += 60e3; await pl(P, K2, { ids: [], livres: 5 }); }
    await P.vigiar();
    const doPc = av.filter(x => x.opcoes && x.opcoes.seq === 'pc-agente-' + pcL);
    const ult = doPc.at(-1) || {};
    conf('30AI cron falhou: no celular fica o aviso com o botão (o "parou de responder" não o apaga)', ult.titulo === 'Mandar para o outro PC?' && ult.opcoes.actions && /sem sinal/.test(ult.texto), doPc.map(x => x.titulo));
    off = base;
  }
  { // 4) fim repetido ignorado não engole um fim legítimo diferente
    const P = await setup();
    const S = 'sessao-ai-30-0001';
    const G1 = { custo_usd: 0.5, rodadas: 8, entrada: 700, saida: 200, modelo: 'sonnet' };
    const a = await T(P, { texto: 'Confira os arquivos da pasta Z', pc: L, tela: false, revisar: false, cliente: 'nenhum' });
    await poll(P, K1); await and(P, K1, a.id);
    const r1 = await P.rota(req({ id: a.id, estado: 'pergunta', resposta: 'Qual pasta? 1) A 2) B', sessao: S, gasto: G1 }, K1), '/pc/resultado', U);
    await F(P, 'responder_tarefa_pc', { id: a.id, resposta: '1' });
    await poll(P, K1); await and(P, K1, a.id);
    const r2 = await P.rota(req({ id: a.id, estado: 'feita', resposta: 'Pronto: pasta A conferida.', sessao: S, gasto: G1 }, K1), '/pc/resultado', U);
    conf('30AI mesmo gasto por coincidência, resultado diferente: não é ignorado', !r1.o.ignorado && !r2.o.ignorado && (await ver(P, a.id)).estado === 'feita', [r1.o, r2.o]);
    const b = await T(P, { texto: 'Confira os arquivos da pasta Y', pc: L, tela: false, revisar: false, cliente: 'nenhum' });
    await poll(P, K1); await and(P, K1, b.id);
    await P.rota(req({ id: b.id, estado: 'pergunta', resposta: 'Qual pasta? 1) A 2) B', sessao: S, gasto: G1 }, K1), '/pc/resultado', U);
    await F(P, 'responder_tarefa_pc', { id: b.id, resposta: '1' });
    await poll(P, K1); await and(P, K1, b.id);
    const r3 = await P.rota(req({ id: b.id, estado: 'pergunta', resposta: 'Qual pasta? 1) A 2) B', sessao: S, gasto: { ...G1, saida: 201 } }, K1), '/pc/resultado', U);
    conf('30AI mesma pergunta com gasto diferente (rodada nova): não é ignorada', !r3.o.ignorado && (await ver(P, b.id)).estado === 'pergunta', r3.o);
  }
}
{ // 30AJ (18/12) login no PC errado pelo cliente: o mapa de logins confere também o campo cliente em tarefa_no_pc
  // (Meta da Herbomel só no PC Gabriela). E o "voltou" do PC que nunca tinha dado sinal (pcVisto = 0).
  const P = await setup();
  await F(P, 'ficha_cliente', { cliente: 'Herbomel', texto: 'Ficha de teste.' });
  await F(P, 'ficha_cliente', { cliente: 'Labevic', texto: 'Ficha de teste.' });
  const antes = (await P.tarefas()).length;
  let r = await T(P, { texto: 'Suba a campanha no gerenciador de anúncios', pc: L, tela: true, cliente: 'Herbomel' });
  conf('30AJ Meta da Herbomel só no campo cliente, mandada ao PC do Leonardo: volta com erro pedindo confirmação', r.erro && /PC Gabriela/.test(r.erro) && /pc_confirmado/.test(r.erro) && (await P.tarefas()).length === antes, r);
  r = await T(P, { texto: 'Suba a campanha no gerenciador de anúncios', pc: L, tela: true, cliente: 'Herbomel', pc_confirmado: true });
  conf('30AJ com pc_confirmado: vai para o PC escolhido', !!r.id && r.pc.startsWith(L), r);
  r = await T(P, { texto: 'Suba a campanha no gerenciador de anúncios', pc: G, tela: true, cliente: 'Herbomel' });
  conf('30AJ no PC Gabriela: passa direto', !!r.id && r.pc.startsWith(G), r);
  r = await T(P, { texto: 'No Google Ads, confira a campanha de pesquisa', pc: L, tela: true, cliente: 'Herbomel' });
  conf('30AJ Google Ads da Herbomel (login nos dois PCs): passa', !!r.id, r);
  r = await T(P, { texto: 'Confira a campanha no gerenciador de anúncios', pc: G, tela: true, cliente: 'Labevic' });
  conf('30AJ Meta da Labevic só no campo cliente, no PC Gabriela: pede confirmação (fica no PC do Leonardo)', r.erro && /PC do Leonardo/.test(r.erro), r);
  r = await T(P, { texto: 'Confira a campanha no gerenciador de anúncios', pc: L, tela: true, cliente: 'nenhum' });
  conf('30AJ cliente "nenhum": o mapa não acha login e passa como antes', !!r.id, r);
  r = await T(P, { texto: 'Baixe o relatório de anúncios para a pasta', pc: L, tela: false, cliente: 'Herbomel' });
  conf('30AJ tarefa sem tela com cliente Herbomel: não é barrada pelo mapa', !!r.id, r);
}
{ // 30AJ PC que nunca deu sinal (pcVisto = 0): o "parou de responder" não diz "há N dias" e, quando ele chega, sai o "voltou"
  const P = novo(); const av = [];
  P.c.avisarCelular = async (texto, titulo) => { av.push({ titulo, texto }); return { ok: true }; };
  await ligar(P, K1, 'Leonardo', L); await ligar(P, K2, 'DESKTOP-UU83OER', G);
  const base = off;
  await poll(P, K2, { ids: [] });
  await T(P, { texto: 'Renomeie os arquivos da pasta X', pc: L, tela: false });
  off += 60e3; await poll(P, K2, { ids: [] }); await P.vigiar();
  const parou = av.filter(x => x.titulo === L + ' parou de responder');
  conf('30AJ nunca deu sinal: avisa "Ainda não deu sinal" (sem "há N dias")', parou.length === 1 && /^Ainda não deu sinal/.test(parou[0].texto) && !/dias/.test(parou[0].texto), av);
  off += 60e3; await poll(P, K2, { ids: [] }); await P.vigiar();
  conf('30AJ não repete o aviso', av.filter(x => x.titulo === L + ' parou de responder').length === 1, av.map(x => x.titulo));
  await poll(P, K1, { ids: [] }); await P.vigiar();
  conf('30AJ deu sinal pela primeira vez: sai o "voltou"', av.some(x => x.titulo === L + ' voltou'), av.map(x => x.titulo));
  await P.vigiar();
  conf('30AJ "voltou" uma vez só', av.filter(x => x.titulo === L + ' voltou').length === 1, av.map(x => x.titulo));
}
{ // 30AN painel visual: topo por PC, "Esperando você" (dinheiro primeiro), prontas hoje, logins com problema, vazias somem
  const E = await import('../src/esteira.js');
  const { PC_INSTRUCOES } = await import('../src/pc.js');
  const { dadosPainel, painelHtml, PAINEL } = E;
  const base = off;
  const P = await setup();
  const A = { ids: [], livres: 2 };
  await poll(P, K1, A); await poll(P, K2, { ids: [], livres: 3 });
  // sem nada rodando: topo aparece, seções vazias somem
  let html = painelHtml(await dadosPainel(P));
  conf('30AN sem dados: topo com os 2 PCs, ligado e livres; seções vazias somem',
    /class="pc topo"/.test(html) && /PC do Leonardo/.test(html) && /PC Gabriela/.test(html) && /livres <b>2<\/b>/.test(html) && /Tela livre/.test(html) &&
    !/Esperando você/.test(html) && !/Prontas hoje/.test(html) && !/Mais lentas/.test(html) && !/Logins com problema/.test(html) && !/O que melhorar/.test(html) && !/<script/i.test(html), html.length);
  // com dados
  const tela = await T(P, { texto: '<script>alert(1)</script> Conferir campanha no navegador', pc: L, tela: true, cliente: 'nenhum' });
  const pronta = await T(P, { texto: 'Copie os arquivos da pasta A para a B', pc: L, tela: false, cliente: 'nenhum' });
  const errada = await T(P, { texto: 'Renomeie as fotos da pasta C', pc: L, tela: false, cliente: 'nenhum' });
  const sem = await T(P, { texto: 'Organize a pasta de downloads', pc: G, tela: false, cliente: 'nenhum' });
  const din = await T(P, { texto: 'Veja a verba da campanha e diga se aumento o orçamento', pc: G, tela: false, cliente: 'nenhum' });
  await poll(P, K1, A); await poll(P, K2, { ids: [], livres: 3 });
  off += 60e3;
  await and(P, K1, tela.id);
  await res(P, K1, pronta.id); await res(P, K1, errada.id, 'erro');
  await P.rota(req({ id: sem.id, estado: 'pergunta', resposta: 'Posso apagar os arquivos velhos?' }, K2), '/pc/resultado', U);
  off += 60e3;
  await P.rota(req({ id: din.id, estado: 'pergunta', resposta: 'Aumento para R$ 50 por dia?' }, K2), '/pc/resultado', U);
  off += 5 * 60e3;
  await poll(P, K1, { ids: [tela.id], livres: 1 }); await poll(P, K2, { ids: [], livres: 3 });
  const d = await dadosPainel(P);
  const dl = d.pcs.find(x => x.nome === L);
  conf('30AN dadosPainel ganha campos novos sem tirar os antigos', dl.livres === 1 && dl.na_tela && dl.na_tela.id === tela.id && dl.prontas_n === 1 && dl.erros_n === 1 &&
    dl.prontas[0].id === pronta.id && Array.isArray(dl.tela) && Array.isArray(dl.arquivos) && 'gasto_hoje' in dl && Array.isArray(d.melhorar), dl);
  d.logins = ['Shopee no PC do Leonardo: deslogado (18/12 09:00)', 'Meta no PC Gabriela: ok (18/12 09:10)'];
  d.lentas = [{ texto: 'Meta no PC Gabriela: mediana 30 min', tendencia: 'piorou' }];
  d.melhorar = [1, 2, 3, 4, 5, 6].map(i => ({ texto: 'Item de melhoria ' + i }));
  html = painelHtml(d);
  const pos = s => html.indexOf(s);
  conf('30AN com dados: todas as seções, na ordem (topo, esperando, prontas, lentas, logins, melhorar, detalhes)',
    pos('class="pc topo"') > 0 && pos('class="pc topo"') < pos('Esperando você (2)') && pos('Esperando você (2)') < pos('Prontas hoje') && pos('Prontas hoje') < pos('Mais lentas (7 dias)') &&
    pos('Mais lentas (7 dias)') < pos('Logins com problema') && pos('Logins com problema') < pos('O que melhorar') && pos('O que melhorar') < pos('Detalhes'), '');
  conf('30AN topo: rodando · fila · livres e o que está na tela (escapado)', /rodando <b>1<\/b> · fila <b>0<\/b> · livres <b>1<\/b>/.test(html) && /Na tela: <b>&lt;script&gt;alert\(1\)/.test(html) && /há 6 min/.test(html), '');
  conf('30AN escapa o nome da tarefa (sem <script> no HTML)', !/<script/i.test(html) && html.includes('&lt;script&gt;'), '');
  conf('30AN pergunta com dinheiro vem primeiro e marcada R$', pos('<span class="tag">R$</span>') > 0 && pos(din.id) < pos(sem.id), [pos(din.id), pos(sem.id)]);
  conf('30AN prontas hoje: tabela com 1 pronta, 1 erro, 50%', /<td>PC do Leonardo<\/td><td><b>1<\/b><\/td><td>1<\/td><td>50%<\/td>/.test(html) && /Copie os arquivos da pasta A/.test(html) && !/<td>PC Gabriela<\/td>/.test(html), '');
  const lp = html.slice(pos('Logins com problema'), pos('O que melhorar'));
  conf('30AN logins com problema: só o deslogado (a lista completa fica nos detalhes)', /Shopee no PC do Leonardo: deslogado/.test(lp) && !/Meta no PC Gabriela: ok/.test(lp) && /Logins \(últimas vezes\)/.test(html), lp);
  conf('30AN o que melhorar: no máximo 5', /Item de melhoria 5/.test(html) && !/Item de melhoria 6/.test(html), '');
  conf('30AN atualiza sozinho a cada 30 s, modo escuro automático, sem script', /http-equiv="refresh" content="30"/.test(html) && /prefers-color-scheme:dark/.test(html) && /name="color-scheme"/.test(html), '');
  // fora do ar
  off += 10 * 60e3;
  html = painelHtml(await dadosPainel(P));
  conf('30AN PC sem sinal: "fora do ar há X", sem livres e sem "Tela livre"', /fora do ar há 1[01] min/.test(html) && !/livres <b>/.test(html) && !/Tela livre/.test(html), '');
  // sem PCs: não quebra
  let ok0 = true, h0 = '';
  try { h0 = painelHtml(await dadosPainel(novo())); painelHtml({ agora: Date.now() }); } catch (e) { ok0 = false; h0 = String(e); }
  conf('30AN sem PCs: não quebra e diz "Nenhum PC ligado."', ok0 && /Nenhum PC ligado\./.test(h0) && !/Detalhes/.test(h0) && !/Esperando você/.test(h0), h0.slice(0, 200));
  // desligar: volta ao de antes
  PAINEL.ligado = false;
  html = painelHtml(d);
  conf('30AN desligado: sem topo, prontas e logins com problema; seções de antes seguem', !/class="pc topo"/.test(html) && !/Prontas hoje/.test(html) && !/Logins com problema/.test(html) &&
    /Esperando você \(2\)/.test(html) && /Logins \(últimas vezes\)/.test(html) && /Arquivos \(rodam juntos\)/.test(html), '');
  PAINEL.ligado = true;
  conf('30AN PC_INSTRUCOES não cresceu', PC_INSTRUCOES.length === 2554, PC_INSTRUCOES.length);
  off = base;
}
{ // 31AR (18/12) revisor AR dos commits e91fdb6 (bom dia/botão), 6f71c5d (mapa com cliente) e 6387c7f (painel visual)
  const E = await import('../src/esteira.js');
  const P = await setup();
  await F(P, 'ficha_cliente', { cliente: 'Herbomel', texto: 'Ficha de teste.' });
  await F(P, 'ficha_cliente', { cliente: 'Mineirita', texto: 'Ficha de teste.' });
  // Bug 1: com o cliente no mapa, "campanha" de um pedido da Loja Integrada/Merchant Center (logins no PC do Leonardo) virava "Meta da Herbomel".
  let r = await T(P, { texto: 'Na Loja Integrada, crie o cupom NATAL10 para a campanha de Natal', pc: L, tela: true, cliente: 'Herbomel' });
  conf('31AR Loja Integrada da Herbomel ("campanha" no texto) no PC do Leonardo: passa', !!r.id && r.pc.startsWith(L), r);
  r = await T(P, { texto: 'No Merchant Center, confira os produtos da campanha de shopping', pc: L, tela: true, cliente: 'Herbomel' });
  conf('31AR Merchant Center da Herbomel no PC do Leonardo: passa', !!r.id, r);
  r = await T(P, { texto: 'Suba a campanha nova com os 3 vídeos', pc: L, tela: true, cliente: 'Herbomel' });
  conf('31AR campanha da Herbomel sem outra loja no texto, no PC do Leonardo: segue pedindo confirmação (Meta fica no PC Gabriela)', r.erro && /PC Gabriela/.test(r.erro) && /pc_confirmado/.test(r.erro), r);
  r = await T(P, { texto: 'Suba a campanha nova com os 3 vídeos', pc: L, tela: true, cliente: 'Herbomel', pc_confirmado: 'true' });
  conf('31AR pc_confirmado ("true") libera e não troca de PC', !!r.id && r.pc.startsWith(L), r);
  r = await T(P, { texto: 'No Google Ads, suba a campanha nova', pc: L, tela: true, cliente: 'Mineirita' });
  conf('31AR Mineirita com Google Ads no PC do Leonardo: passa', !!r.id, r);
  r = await T(P, { texto: 'Suba a campanha no gerenciador de anúncios', pc: G, tela: true, cliente: 'Mineirita' });
  conf('31AR Mineirita (sem regra de PC no mapa): passa', !!r.id, r);
  conf('31AR Instagram da Herbomel segue sendo Meta', E.falaDeMeta('poste no instagram da herbomel') && E.falaDeMeta('suba a campanha'), '');
  // Bug 2: PC que nunca deu sinal aparecia "sem sinal há 20 mil dias" nos detalhes do painel.
  const P3 = novo(); await ligar(P3, K1, 'Leonardo', L); await T(P3, { texto: 'Renomeie a pasta Y', tela: false });
  const h3 = E.painelHtml(await E.dadosPainel(P3));
  conf('31AR painel: PC que nunca deu sinal diz "ainda não deu sinal" (sem "dias")', !/dias/.test(h3) && /ainda não deu sinal/.test(h3), (h3.match(/sem sinal[^<]*/) || [])[0]);
  // Conferido sem bug: todo texto que vem de tarefa, pergunta, PC, cliente e login sai escapado.
  const x = '<img src=x onerror=alert(1)>';
  const P2 = novo(); await ligar(P2, K1, 'Leonardo', x);
  const a = await T(P2, { texto: x + ' arquivo', tela: false, cliente: 'nenhum' });
  const b = await T(P2, { texto: x + ' tela', tela: true, cliente: 'nenhum' });
  await poll(P2, K1, { ids: [] }); await res(P2, K1, a.id);
  await P2.rota(req({ id: b.id, estado: 'pergunta', resposta: x + ' pergunta' }, K1), '/pc/resultado', U);
  const d = await E.dadosPainel(P2);
  d.logins = [x + ': deslogado']; d.lentas = [{ texto: x, tendencia: 'piorou' }]; d.melhorar = [{ texto: x }]; d.clientes = [{ cliente: x, tarefas: 1, minutos: 1, custo: 1 }];
  const h = E.painelHtml(d);
  conf('31AR painel escapa tarefa, pergunta, nome do PC, cliente e login', !/<img/i.test(h) && h.includes('&lt;img'), (h.match(/<img[^>]*>/gi) || []));
  const longo = 'Ligue para o cliente no 35 90000-0000 e mande o endereço Rua Tal, 100, Centro, para o motoboy levar o pedido';
  const c = await T(P2, { texto: longo, tela: false, cliente: 'nenhum' });
  await poll(P2, K1, { ids: [] }); await res(P2, K1, c.id);
  const hc = E.painelHtml(await E.dadosPainel(P2));
  conf('31AR prontas hoje mostram só o começo do pedido (como as outras listas)', !hc.includes('Centro, para o motoboy') && hc.includes('Ligue para o cliente'), '');
  // Conferido sem bug: "Prontas hoje" usa o dia de Brasília (23 h de Brasília = dia seguinte em UTC).
  const dia = Date.now() - ((Date.now() - 3 * 3600e3) % 86400e3);   // 0 h de Brasília de hoje, em ms (UTC 3 h)
  const n = async ag => (await E.dadosPainel(P2, ag)).pcs[0].prontas_n;
  conf('31AR prontas hoje pelo dia de Brasília', await n(dia + 23 * 3600e3) === 2 && await n(dia + 24 * 3600e3 + 30 * 60e3) === 0, [await n(dia + 23 * 3600e3), await n(dia + 24.5 * 3600e3)]);
}
{ // 31AO (18/12) limite pela duração real (S1): p75 do PC + lugar × 1,3 ou "~N min" no pedido; nunca abaixo do tipo
  const E = await import('../src/esteira.js');
  const { PC_INSTRUCOES } = await import('../src/pc.js');
  const base = off;
  const ads = (x, pc = L) => ({ texto: 'No Google Ads, ' + x, pc, tela: true, revisar: false });
  const reg = (pc, min, chave = 'google-ads', dias = 1) => ({ quando: Date.now() - dias * 86400e3, pc, chave, onde: 'Google Ads', seg: min * 60, tipo: 'tela' });
  const guardada = async (P, id) => (await P.tarefas()).find(x => x.id === id);
  const lim = async (P, r) => r.id ? (await guardada(P, r.id)).limite_min : r;
  conf('31AO ligado por constante (LIMITE_REAL.ligado), fator 1,3, 3 medições, teto 45', E.LIMITE_REAL.ligado === true && E.LIMITE_REAL.FATOR === 1.3 && E.LIMITE_REAL.MIN_AMOSTRAS === 3 && E.LIMITE_REAL.TETO_MIN === 45);
  // 1) sem histórico = limite do tipo
  let P = await setup();
  let r = await T(P, ads('troque as palavras-chave negativas'));
  conf('31AO sem histórico: limite do tipo (15) e sem motivo (resposta como hoje)', (await guardada(P, r.id)).limite_min === 15 && !('limite_motivo' in r) && !('limite_min' in r), r);
  // 2) 3 medições de ~18 min no mesmo PC + lugar → ~24 (p75 18 × 1,3 = 23,4 → 24); vai ao PC e o aviso por passo não muda
  P = await setup();
  const pcL = (await P.pcs()).find(p => p.apelido === L).id, pcG = (await P.pcs()).find(p => p.apelido === G).id;
  await P.s.put('pcDuracoes', [reg(pcL, 17), reg(pcL, 18), reg(pcL, 18, 'google-ads', 2)]);
  r = await T(P, ads('troque as palavras-chave negativas'));
  conf('31AO 3 medições de ~18 min: limite sobe para 24, motivo "pelo histórico"', r.limite_min === 24 && /pelo histórico \(costuma levar ≈ 18 min\)/.test(r.limite_motivo), r);
  const pd = await poll(P, K1, { ids: [] });
  const it = pd.o.tarefas.find(x => x.id === r.id);
  conf('31AO o PC recebe limite_min 24', it && it.limite_min === 24, it);
  const g1 = await guardada(P, r.id);
  conf('31AO aviso "sem passo novo" e empurrão iguais (não vira vídeo: 8 min de tela)', !E.ehVideo(g1) && E.limiteTravou(g1) === E.VIGIA.TRAVOU_TELA_MS, g1);
  let r2 = await T(P, ads('confira os termos', G));
  conf('31AO outro PC sem medição: fica 15', (await lim(P, r2)) === 15 && !r2.limite_motivo, r2);
  await P.s.put('pcDuracoes', [reg(pcG, 18), reg(pcG, 18)]);
  r2 = await T(P, ads('confira os termos de novo', G));
  conf('31AO só 2 medições: fica o do tipo', (await lim(P, r2)) === 15, r2);
  await P.s.put('pcDuracoes', [reg(pcG, 18), reg(pcG, 18), reg(pcG, 18, 'google-ads', 9)]);
  r2 = await T(P, ads('confira os termos mais uma vez', G));
  conf('31AO medição de mais de 7 dias não conta', (await lim(P, r2)) === 15, r2);
  await P.s.put('pcDuracoes', [reg(pcG, 5), reg(pcG, 6), reg(pcG, 7)]);
  r2 = await T(P, ads('troque o lance', G));
  conf('31AO histórico curto (~6 min) nunca diminui o do tipo', (await lim(P, r2)) === 15 && !r2.limite_motivo, r2);
  // 3) teto: 40 min medidos × 1,3 = 52 → 45; não vira vídeo
  P = await setup();
  const pcL3 = (await P.pcs()).find(p => p.apelido === L).id;
  await P.s.put('pcDuracoes', [reg(pcL3, 40), reg(pcL3, 40), reg(pcL3, 40)]);
  r = await T(P, ads('troque as palavras-chave'));
  const g3 = await guardada(P, r.id);
  conf('31AO teto respeitado: 45 (não 52), motivo diz o teto', r.limite_min === 45 && /teto de 45 min/.test(r.limite_motivo) && !E.ehVideo(g3), [r, g3]);
  // 4) "~20 min" no pedido
  P = await setup();
  r = await T(P, { texto: 'No Canva, crie o post do carrossel (leva ~20 min)', pc: L, tela: true, revisar: false });
  conf('31AO "~20 min" no pedido: 26 (20 × 1,3), motivo "pelo pedido"', r.limite_min === 26 && /pelo pedido \(~20 min\)/.test(r.limite_motivo), r);
  r = await T(P, { texto: 'Copie a pasta de fotos para o Drive, leva uns 10 minutos', pc: L, tela: false, peso: 'normal' });
  conf('31AO "leva uns 10 minutos" (13) não baixa o do tipo (15)', (await lim(P, r)) === 15 && !r.limite_motivo, r);
  r = await T(P, { texto: 'Leia o relatório de vendas da planilha aberta, demora uns 30 minutos', pc: G, tela: true, revisar: false });
  conf('31AO "demora uns 30 minutos" numa leitura de 8: 39', r.limite_min === 39 && /pelo pedido/.test(r.limite_motivo), r);
  conf('31AO minutosDoPedido: "~ 20 min", "leva cerca de 12 minutos"; sem número = 0', E.minutosDoPedido('faça isso ~ 20 min') === 20 && E.minutosDoPedido('Leva cerca de 12 minutos') === 12 && E.minutosDoPedido('troque o lance agora') === 0);
  // 5) manutenção não muda (limite e regra própria: nunca o modelo caro)
  r = await T(P, { texto: 'Limpe a memória RAM do PC, leva uns 20 minutos', pc: L, tela: false });
  const g5 = await guardada(P, r.id);
  conf('31AO manutenção: fica 5 min e sem_opus', g5.limite_min === 5 && !r.limite_motivo && g5.sem_opus === true && g5.tipo === 'manutencao', [r, g5]);
  // 6) desligado = antigo
  E.LIMITE_REAL.ligado = false;
  P = await setup();
  const pcL6 = (await P.pcs()).find(p => p.apelido === L).id;
  await P.s.put('pcDuracoes', [reg(pcL6, 18), reg(pcL6, 18), reg(pcL6, 18)]);
  r = await T(P, ads('troque as palavras-chave negativas'));
  r2 = await T(P, { texto: 'Crie a pasta de fotos do post (leva ~20 min)', pc: G, tela: true, revisar: false });
  conf('31AO desligado: limite do tipo com histórico e com "~20 min"', (await lim(P, r)) === 15 && !r.limite_motivo && (await lim(P, r2)) === 15 && !r2.limite_motivo, [r, r2]);
  E.LIMITE_REAL.ligado = true;
  conf('31AO PC_INSTRUCOES não cresceu', PC_INSTRUCOES.length === 2554, PC_INSTRUCOES.length);
  off = base;
}
{ // 31AP (18/12) print cobrado: tarefa de tela que mexeu e voltou feita sem print → UMA continuação leve pedindo o print
  const { PRINT_PROVA, semPrintDoQueMexeu, PC_INSTRUCOES } = await import('../src/pc.js');
  const S = 'sessao-ap-000001';
  const fimP = (P, id, resposta, extra = { sessao: S }) => P.rota(req({ id, estado: 'feita', resposta, ...extra }, K1), '/pc/resultado', U);
  async function rodar(pedido, resposta, extraT = {}, extraR) {
    const P = await setup();
    const a = await T(P, { texto: pedido, pc: L, tela: true, revisar: false, ...extraT });
    await poll(P, K1);
    const r = await fimP(P, a.id, resposta, extraR);
    const itens = (await poll(P, K1, { ids: [] })).o.tarefas || [];
    return { P, a, r: r.o, t: (await P.tarefas()).find(x => x.id === a.id), it: itens.find(i => i.id === a.id) };
  }
  conf('31AP ligado por constante', PRINT_PROVA.ligado === true);
  conf('31AP sinal: sem print = cobra; "print salvo em", .png, "não mudei nada" = não cobra',
    semPrintDoQueMexeu('Pronto, pausei a campanha.') && !semPrintDoQueMexeu('Pausei. Print salvo em C:\\tarefas\\x\\resultado.png') &&
    !semPrintDoQueMexeu('Pausei.', ['C:\\tarefas\\x\\tela.jpg']) && !semPrintDoQueMexeu('Já estava pausada, não mudei nada.'));
  { const x = await rodar('No Meta, pause a campanha de teste', 'Pronto, pausei a campanha.');
    conf('31AP mexeu sem print: volta UMA vez na mesma sessão, peso leve, sem mudar nada',
      x.r.pedindo_print && x.t.estado === 'fila' && x.t.pediuPrint && x.it && x.it.tipo === 'continuar' && x.it.sessao === S && x.it.peso === 'leve' &&
      /^Tire um print da tela que mostra o resultado \(sem mudar nada\) e diga onde salvou\./.test(x.it.texto), { r: x.r, t: x.t.estado, it: x.it });
    const r2 = await fimP(x.P, x.a.id, 'Feito.');
    const v = await ver(x.P, x.a.id);
    conf('31AP segunda resposta sem print: vira feita (não cobra de novo)', !r2.o.pedindo_print && v.estado === 'feita', { r: r2.o, v: v.estado }); }
  { const x = await rodar('No Meta, pause a campanha de teste', 'Pausei. Print salvo em C:\\tarefas\\ap\\pausada.png');
    conf('31AP com "print salvo em ...": entrega direto', !x.r.pedindo_print && x.t.estado === 'feita', x.r); }
  { const x = await rodar('No Meta, pause a campanha de teste', 'Pausei.', {}, { sessao: S, arquivos: ['C:\\tarefas\\ap\\tela.jpg'] });
    conf('31AP com .jpg nos arquivos: entrega direto', !x.r.pedindo_print && x.t.estado === 'feita', x.r); }
  { const x = await rodar('Veja quanto a campanha gastou hoje no Meta', 'Gastou R$ 20,00.');
    conf('31AP só leitura: entrega direto', !x.r.pedindo_print && x.t.estado === 'feita', x.r); }
  { const x = await rodar('No Meta, pause a campanha de teste', 'A campanha já estava pausada, não mudei nada.');
    conf('31AP "não mudei nada": entrega direto', !x.r.pedindo_print && x.t.estado === 'feita', x.r); }
  { const x = await rodar('No Meta, pause a campanha de teste', 'Pausei.', { sem_print: true });
    conf('31AP sem_print = true desliga', !x.r.pedindo_print && x.t.estado === 'feita', x.r); }
  { const x = await rodar('No Meta, pause a campanha de teste', 'Pausei.', {}, {});
    conf('31AP sem sessão: entrega direto', !x.r.pedindo_print && x.t.estado === 'feita', x.r); }
  { const x = await rodar('Mude o nome da pasta x', 'Mudei o nome.', { tela: false });
    conf('31AP tarefa de arquivo: entrega direto', !x.r.pedindo_print && x.t.estado === 'feita', x.r); }
  { const P = await setup();
    const e = await T(P, { texto: 'corta o video e salva', pc: L, onde: 'editor' });
    await poll(P, K1);
    const r = await fimP(P, e.id, 'Cortei e salvei.');
    conf('31AP editor: entrega direto', !r.o.pedindo_print && (await ver(P, e.id)).estado === 'feita', r.o); }
  { const x = await rodar('No Meta, ative a campanha de teste', 'Não encontrei a campanha.');
    const r2 = await fimP(x.P, x.a.id, 'Achei pela busca e ativei a campanha.');
    conf('31AP depois do insistir: não cobra print (uma volta só)', x.r.insistiu && !r2.o.pedindo_print && (await ver(x.P, x.a.id)).estado === 'feita', { r: x.r, r2: r2.o }); }
  { const x = await rodar('No Meta, ative a campanha de teste', 'A conta de anúncios está restrita.');
    const r2 = await fimP(x.P, x.a.id, 'Recarreguei: a conta está ok e ativei a campanha.');
    conf('31AP depois do conferir negativo: não cobra print (uma volta só)', x.r.conferindo && !r2.o.pedindo_print && (await ver(x.P, x.a.id)).estado === 'feita', { r: x.r, r2: r2.o }); }
  { PRINT_PROVA.ligado = false;
    const x = await rodar('No Meta, pause a campanha de teste', 'Pronto, pausei a campanha.');
    PRINT_PROVA.ligado = true;
    conf('31AP PRINT_PROVA.ligado = false: igual a antes', !x.r.pedindo_print && x.t.estado === 'feita' && !x.t.pediuPrint, x.r); }
  conf('31AP PC_INSTRUCOES não cresceu', PC_INSTRUCOES.length === 2554, PC_INSTRUCOES.length);
}
{ // 31AQ (18/12) botão "Deixar pra lá" na pergunta com botões: encerra como as 24 h (o feito fica), para os lembretes,
  // entra nas novidades como "encerrada por você"; token vale uma vez; pergunta com dinheiro não ganha; DEIXAR.ligado = false = antigo
  const { DEIXAR } = await import('../src/pc.js');
  const ORIG = 'https://painel-teste.exemplo.workers.dev';
  const base = off;
  const rq = (body, k, path = '/pc/pedidos') => ({ ...req(body, k), url: ORIG + path, method: 'POST' });
  const toque = (P, url) => P.rota({ url, method: 'POST', headers: { get: () => '' }, json: async () => ({}) }, '/pc/toque', U);
  const novoQ = async () => {
    const P = novo(); const av = [];
    P.c.avisarCelular = async (texto, titulo, opcoes) => { if (!/^Resumo/.test(titulo)) av.push({ texto, titulo, opcoes }); return { ok: true }; };
    await ligar(P, K1, 'Leonardo', L); await ligar(P, K2, 'DESKTOP-UU83OER', G);
    await P.rota(rq({}, K1), '/pc/pedidos', U); await P.rota(rq({}, K2), '/pc/pedidos', U);
    return [P, av];
  };
  const perguntar = async (P, k, pc, resposta, texto = 'organiza os arquivos da pasta') => {
    const t = await T(P, { texto, pc, tela: false, revisar: false, cliente: 'nenhum' });
    await P.rota(rq({}, k), '/pc/pedidos', U);
    await P.rota(rq({ id: t.id, estado: 'pergunta', resposta }, k, '/pc/resultado'), '/pc/resultado', U);
    return t;
  };
  const tarefaDe = async (P, id) => (await P.tarefas()).find(x => x.id === id);
  const USADO = 'Essa resposta já foi usada ou venceu. Responda pelo Claude.';
  // 1) botão aparece (2 opções → 3º botão); com 3 opções não cabe e não entra (nenhuma opção some)
  const [P, av] = await novoQ();
  const a = await perguntar(P, K1, L, 'Qual pasta?\n1) Downloads\n2) Documentos');
  const qa = av.at(-1), acts = (qa.opcoes || {}).actions || [];
  conf('31AQ 2 opções: 3º botão "Deixar pra lá" (POST /pc/toque com token próprio)', acts.length === 3 && acts[2].label === 'Deixar pra lá' && acts[2].method === 'POST' &&
    new RegExp('^' + ORIG + '/pc/toque\\?t=[0-9a-f]{32}$').test(acts[2].url) && new Set(acts.map(x => x.url)).size === 3, acts.map(x => x.label));
  const c3 = await perguntar(P, K2, G, 'Qual cor?\n1) Azul\n2) Verde\n3) Vermelho', 'escolhe a cor da pasta');
  const a3 = (av.at(-1).opcoes || {}).actions || [];
  conf('31AQ 3 opções: os 3 botões continuam sendo as opções (sem "Deixar pra lá")', a3.length === 3 && a3.map(x => x.label).join() === 'Azul,Verde,Vermelho', a3.map(x => x.label));
  // 2) toque: encerra como as 24 h, nada vai ao PC, some de perguntas_pc, entra nas novidades, lembretes param
  await F(P, 'perguntas_pc', {});   // marca "visto"
  off += 1000;
  let r = await toque(P, acts[2].url);
  const ta = await tarefaDe(P, a.id);
  conf('31AQ toque: 200 e encerra (cancelada, "encerrada por você", o feito fica, a pergunta guardada)', r.status === 200 && /^Encerrada\./.test(await r.text()) &&
    ta.estado === 'cancelada' && ta.deixou === true && /^Encerrada por você/.test(ta.resposta) && /continua feito/.test(ta.resposta) && /Qual pasta\?/.test(ta.resposta) && !ta.continuar && !ta.aguardando, ta);
  const itens = (await P.rota(rq({ ids: [] }, K1), '/pc/pedidos', U)).o.tarefas || [];
  conf('31AQ toque: nada é mandado ao PC', !itens.some(x => x.id === a.id), itens);
  conf('31AQ toque: os botões da pergunta param de valer (opções e o próprio)', !Object.values((await P.s.get('pcToques')) || {}).some(x => x.id === a.id));
  conf('31AQ aviso "Encerrada por você" no mesmo seq (troca o aviso da pergunta), sem barulho', /^Encerrada por você/.test(av.at(-1).texto) && av.at(-1).opcoes.seq === qa.opcoes.seq && av.at(-1).opcoes.prioridade === 2 && !av.at(-1).opcoes.actions, av.at(-1));
  const pp = await F(P, 'perguntas_pc', {});
  conf('31AQ perguntas_pc: sai da lista e aparece nas novidades como "encerrada por você"', !pp.perguntas.some(x => x.id === a.id) && pp.perguntas.some(x => x.id === c3.id) &&
    (pp.novidades || []).some(x => x.startsWith(a.id) && /encerrada por você — organiza os arquivos/.test(x)), pp);
  // 3) token reutilizado (e o botão de uma opção da mesma pergunta) não fazem nada
  const n = av.length, antes = JSON.stringify(await tarefaDe(P, a.id));
  r = await toque(P, acts[2].url); const r2 = await toque(P, acts[0].url);
  conf('31AQ token reutilizado / outra opção depois: não faz nada', (await r.text()) === USADO && (await r2.text()) === USADO && JSON.stringify(await tarefaDe(P, a.id)) === antes && av.length === n);
  // lembretes: 16 min e 3 h depois só a outra pergunta lembra; 24 h depois ela não "encerra" de novo
  av.length = 0; off += 16 * 60e3; await poll(P, K1); await poll(P, K2);
  let v = await P.vigiar();
  conf('31AQ 15 min: lembra só a pergunta não deixada', v.avisadas.includes(c3.id) && !v.avisadas.includes(a.id) && !av.some(x => x.texto.includes(a.id)), { v, av: av.map(x => x.titulo) });
  off += 25 * 3600e3; await poll(P, K1); await poll(P, K2);
  for (let i = 0; i < 3; i++) { v = await P.vigiar(); off += 70 * 60e3; await poll(P, K1); await poll(P, K2); }
  conf('31AQ depois: nenhum lembrete nem encerramento da deixada; estado igual', !av.some(x => x.texto.includes(a.id)) && JSON.stringify(await tarefaDe(P, a.id)) === antes, av.map(x => x.titulo));
  const t3 = await tarefaDe(P, c3.id);
  conf('31AQ a outra pergunta (24 h) segue o encerramento de sempre, sem "deixou" e fora das novidades', t3.estado === 'cancelada' && !t3.deixou && /^Encerrada sozinha: ficou 24 h/.test(t3.resposta) &&
    !((await F(P, 'perguntas_pc', {})).novidades || []).some(x => x.startsWith(c3.id)), t3);
  off = base;
  // 4) resposta pelo Claude antes do toque: o "Deixar pra lá" velho não encerra
  { const [P2, av2] = await novoQ();
    const b = await perguntar(P2, K1, L, 'Qual mês?\n1) Novembro\n2) Dezembro');
    const bt = av2.at(-1).opcoes.actions;
    await F(P2, 'responder_tarefa_pc', { id: b.id, texto: 'Dezembro' });
    const r3 = await toque(P2, bt[2].url);
    conf('31AQ respondida pelo Claude: "Deixar pra lá" velho não faz nada', (await r3.text()) === USADO && (await tarefaDe(P2, b.id)).estado !== 'cancelada' && !(await tarefaDe(P2, b.id)).deixou);
  }
  // 5) pergunta com dinheiro: sem "Deixar pra lá" (nem no aviso, nem no lembrete de 30 min)
  { const [P3, av3] = await novoQ();
    const d = await perguntar(P3, K1, L, 'A campanha ficou ativa gastando R$ 5 por dia. Deixo ligada?\n1) Sim\n2) Não', 'confere a campanha');
    const sem = x => !((x.opcoes || {}).actions || []).some(y => y.label === 'Deixar pra lá');
    conf('31AQ pergunta com dinheiro: sem "Deixar pra lá" no aviso', sem(av3.at(-1)) && !Object.values((await P3.s.get('pcToques')) || {}).some(x => x.tipo === 'deixar'), av3.at(-1));
    off += 16 * 60e3; await poll(P3, K1); await P3.vigiar();
    off += 31 * 60e3; await poll(P3, K1); const v3 = await P3.vigiar();
    conf('31AQ lembrete de dinheiro (30 min): sem "Deixar pra lá"', (v3.dinheiro || []).includes(d.id) && av3.every(sem) && (await tarefaDe(P3, d.id)).estado === 'pergunta', { v3, av: av3.map(x => x.titulo) });
    off = base;
  }
  // 6) desligado = antigo: 2 botões; um "Deixar pra lá" que já saiu para de valer
  { const [P4, av4] = await novoQ();
    const e = await perguntar(P4, K1, L, 'Qual pasta?\n1) Downloads\n2) Documentos');
    const et = av4.at(-1).opcoes.actions;
    DEIXAR.ligado = false;
    const r4 = await toque(P4, et[2].url);
    const f = await perguntar(P4, K2, G, 'Qual arquivo?\n1) Planilha\n2) Texto');
    const ft = av4.at(-1).opcoes.actions || [];
    DEIXAR.ligado = true;
    conf('31AQ DEIXAR.ligado = false: 2 botões como antes e o "Deixar pra lá" que já saiu não encerra', ft.length === 2 && ft.map(x => x.label).join() === 'Planilha,Texto' &&
      (await r4.text()) === USADO && (await tarefaDe(P4, e.id)).estado === 'pergunta', { ft, e: (await tarefaDe(P4, e.id)).estado });
  }
}
{ // 32AT (18/12) revisor AT de d125e2d (limite real), d00bbd6 (print cobrado), f55badb ("Deixar pra lá") e da89373 (NAO_META)
  // Bug: a volta do print cobrado só traz "print salvo em…" e trocava a entrega de verdade (o aviso, o ver_tarefa_pc e a
  // revisão ficavam sem o resultado); "não consegui o print" ainda puxava o insistir (3ª volta) e o erro da volta virava erro.
  const E = await import('../src/esteira.js');
  const S = 'sessao-at-000001';
  const fim = (P, id, resposta, extra = {}) => P.rota(req({ id, sessao: S, estado: 'feita', resposta, ...extra }, K1), '/pc/resultado', U);
  const pedir = async (P, extraT = {}) => {
    const a = await T(P, { texto: 'No Meta, pause a campanha de teste', pc: L, tela: true, revisar: false, ...extraT });
    await poll(P, K1);
    const r = await fim(P, a.id, 'Pausei a campanha de teste e o conjunto B.', { arquivos: ['C:\\tarefas\\at\\relatorio.txt'] });
    const it = ((await poll(P, K1, { ids: [] })).o.tarefas || []).find(i => i.id === a.id);
    return { a, r: r.o, it };
  };
  const tar = async (P, id) => (await P.tarefas()).find(x => x.id === id);
  { const P = await setup(); const x = await pedir(P);
    conf('32AT texto do print proíbe publicar, pagar, apagar, enviar e trocar', x.r.pedindo_print && /sem mudar nada/.test(x.it.texto) &&
      /Não publique, pague, apague, envie nem troque nada\./.test(x.it.texto), x.it);
    await fim(P, x.a.id, 'Print salvo em C:\\tarefas\\at\\tela.png', { arquivos: ['C:\\tarefas\\at\\tela.png'] });
    const v = await ver(P, x.a.id), t = await tar(P, x.a.id);
    conf('32AT volta do print: a entrega de verdade fica (e o print vai junto)', v.estado === 'feita' && /^Pausei a campanha de teste e o conjunto B\./.test(t.resposta) &&
      /Prova: Print salvo em/.test(t.resposta) && /Pausei a campanha/.test(JSON.stringify(v)) && t.antesPrint === undefined, { v: v.estado, r: t.resposta });
    conf('32AT volta do print: os arquivos de antes ficam e o print soma', JSON.stringify(t.arquivos) === JSON.stringify(['C:\\tarefas\\at\\relatorio.txt', 'C:\\tarefas\\at\\tela.png']), t.arquivos); }
  { const P = await setup(); const x = await pedir(P);
    const r2 = await fim(P, x.a.id, 'Não consegui tirar o print, a captura não abriu.');
    const t = await tar(P, x.a.id);
    conf('32AT "não consegui o print": não insiste nem confere (sem 3ª volta); feita com a entrega e a nota', !r2.o.insistiu && !r2.o.conferindo && t.estado === 'feita' && !t.insistiu &&
      /^Pausei a campanha/.test(t.resposta) && /Prova: Não consegui tirar o print/.test(t.resposta), { r: r2.o, t: [t.estado, t.resposta] }); }
  { const P = await setup(); const x = await pedir(P);
    const r2 = await fim(P, x.a.id, 'Erro: timeout de rede.', { estado: 'erro' });
    const t = await tar(P, x.a.id);
    conf('32AT erro na volta do print: não vira erro nem retenta (a pausa já foi feita)', !r2.o.retentou && t.estado === 'feita' && /^Pausei a campanha/.test(t.resposta) &&
      /Não veio o print: Erro: timeout/.test(t.resposta), { r: r2.o, t: [t.estado, t.resposta] }); }
  { const P = await setup(); const x = await pedir(P);
    const r2 = await fim(P, x.a.id, 'Bati o limite de tempo. Continuo?', { estado: 'pergunta', limite_tipo: true });
    const t = await tar(P, x.a.id);
    conf('32AT volta do print que bate o limite (8 min): não continua até 45, fica feita', !r2.o.continuou && t.estado === 'feita' && !t.continuou && /^Pausei a campanha/.test(t.resposta), { r: r2.o, t: t.estado }); }
  { const P = await setup(); const x = await pedir(P);
    await F(P, 'cancelar_tarefa_pc', { id: x.a.id });
    await fim(P, x.a.id, 'Parei.', { estado: 'cancelada' });
    conf('32AT cancelada por ele durante o print: segue cancelada', (await tar(P, x.a.id)).estado === 'cancelada'); }
  // Conferido sem bug: Meta forte passa por cima de Google/Loja Integrada/Merchant/Mercado Livre (Herbomel no PC do Leonardo segue barrada).
  for (const s of ['No Gerenciador de Anúncios, pause a campanha da Herbomel com o vídeo do Google Drive', 'Suba no Instagram da Herbomel o vídeo do Google Drive',
    'No Facebook, crie a campanha da Herbomel com o catálogo da Loja Integrada', 'Na Meta, suba o anúncio da Herbomel com o link do Mercado Livre']) {
    const P = await setup();
    const r = await T(P, { texto: s, pc: L, tela: true, cliente: 'Herbomel' });
    conf('32AT Meta da Herbomel no PC do Leonardo segue pedindo confirmação: ' + s.slice(0, 40), r.erro && /PC Gabriela/.test(r.erro) && !r.id, r);
  }
  // Conferido sem bug: manutenção não sobe pelo "~N min"; o limite real não vira vídeo (aviso por passo igual).
  conf('32AT manutenção com "~40 min": fica no tipo', E.limiteReal({ tipo: 'manutencao', limiteTipo: 5, texto: 'limpe o disco, leva ~40 min', lista: [], pc: 'x', chave: null }).limite_min === 5);
  conf('32AT limite real 45 numa de tela: aviso de travou continua o de tela', E.limiteTravou({ tipo: 'tela', limiteTipo: 15, limite_min: 45, texto: 'troque o lance' }) === E.VIGIA.TRAVOU_TELA_MS);
}
{ // 32AV (18/12) "larguei tem 30 minutos": a espera pelo uso humano é do PROGRAMA DO PC (detector local), não do servidor
  // nem do Claude da tarefa. O servidor não tem como destravar: só conta "espera_uso" por PC no o que melhorar
  // (linha de andamento ou "aviso" do /pc/pedidos), uma vez por tarefa, sem botão e sem mexer na tarefa.
  const E = await import('../src/esteira.js');
  const sim = ['Esperando o PC ficar ocioso: alguém usando o mouse', 'Aguardando o Leonardo largar o mouse', 'Mouse em uso, esperando liberar',
    'Uso humano detectado: aguardando inatividade', 'esperando a trava de tela local liberar', 'Você está mexendo no PC agora'];
  const nao = ['Usando mcp__claude-in-chrome__computer', 'Rodando: render', 'cliquei com o mouse no botão Salvar', 'abrindo a pasta', 'Aguardando o upload do vídeo'];
  conf('32AV falaDeEsperaUso: frases de espera por uso humano sim; passos comuns (mouse do agente, upload) não',
    sim.every(E.falaDeEsperaUso) && !nao.some(E.falaDeEsperaUso), { sim: sim.map(E.falaDeEsperaUso), nao: nao.map(E.falaDeEsperaUso) });
  const P = await setup(); const av = [];
  P.c.avisarCelular = async (texto, titulo, opcoes) => { av.push({ texto, titulo, opcoes }); return { ok: true }; };
  const andL = (k, id, linha) => P.rota(req({ id, linha }, k), '/pc/andamento', U);
  const probs = async tipo => (await P.problemas()).filter(x => x.tipo === tipo);
  const a = await T(P, { texto: 'Abra o painel e confira os números do dia', pc: G, tela: true, cliente: 'nenhum' });
  await poll(P, K2); await andL(K2, a.id, 'Abrindo o navegador');
  await andL(K2, a.id, 'Esperando o PC ficar ocioso: alguém usando o mouse');
  const r2 = await andL(K2, a.id, 'Mouse em uso, esperando liberar');
  let pr = await probs('espera_uso');
  const ta = (await P.tarefas()).find(x => x.id === a.id);
  conf('32AV linha de espera por uso: anota UMA vez (por tarefa) com a chave do PC', pr.length === 1 && pr[0].chave === 'pc:PC Gabriela' && pr[0].id === a.id && !!ta.esperouUso, pr);
  const fila = (await P.s.get('pcFila:' + ta.pc)) || [];
  conf('32AV só conta: tarefa segue rodando, sem continuação, sem aviso e sem botão "Ninguém está usando"',
    ta.estado === 'rodando' && r2.o.ok && !r2.o.cancelar && !fila.length && !ta.pcLivreConfirmado && av.length === 0, { estado: ta.estado, fila, av });
  // outra tarefa no mesmo PC (pelo "aviso" do /pc/pedidos, para a dona da tela) e uma no PC do Leonardo
  await res(P, K2, a.id);
  const b = await T(P, { texto: 'Abra o site loja-teste.com.br e confira o carrinho', pc: G, tela: true, cliente: 'nenhum' });
  await poll(P, K2); await andL(K2, b.id, 'Abrindo o site');
  await poll(P, K2, { ids: [b.id], aviso: 'Aguardando inatividade do teclado e do mouse para usar a tela' });
  await poll(P, K2, { ids: [b.id], aviso: 'Aguardando inatividade do teclado e do mouse para usar a tela' });
  const c = await T(P, { texto: 'Abra o Canva e confira o post', pc: L, tela: true, cliente: 'nenhum' });
  await poll(P, K1); await andL(K1, c.id, 'Aguardando o Leonardo largar o mouse');
  pr = await probs('espera_uso');
  conf('32AV "aviso" do /pc/pedidos conta para a tarefa dona da tela (uma vez); cada PC na sua chave',
    pr.length === 3 && pr.filter(x => x.chave === 'pc:PC Gabriela').length === 2 && pr.some(x => x.id === b.id) && pr.some(x => x.id === c.id && x.chave === 'pc:PC do Leonardo'), pr);
  const gp = await F(P, 'gasto_pc', {});
  const mg = (gp.melhorar || []).find(x => x.tipo === 'espera_uso' && x.chave === 'pc:PC Gabriela');
  conf('32AV o que melhorar: "no PC Gabriela ... (2x)" pede consertar o detector no programa do PC',
    mg && mg.vezes === 2 && /^Tarefas no PC Gabriela /.test(mg.texto) && /\(2x\)/.test(mg.texto) && /detector de uso no programa do PC/.test(mg.texto), gp.melhorar);
  // tarefa só de arquivos não conta; desligado não conta
  const d = await T(P, { texto: 'organiza os arquivos da pasta Downloads', pc: L, tela: false, cliente: 'nenhum' });
  await poll(P, K1, { ids: [c.id] }); await andL(K1, d.id, 'Alguém está usando o PC, esperando');
  E.ESPERA_USO.ligado = false;
  await res(P, K1, c.id);
  const e = await T(P, { texto: 'Abra o painel do site loja-teste.com.br', pc: L, tela: true, cliente: 'nenhum' });
  await poll(P, K1); await andL(K1, e.id, 'Alguém está usando o PC, esperando');
  E.ESPERA_USO.ligado = true;
  pr = await probs('espera_uso');
  conf('32AV tarefa sem tela e ESPERA_USO.ligado = false: não contam', pr.length === 3 && !pr.some(x => [d.id, e.id].includes(x.id)), pr);
  const { PC_INSTRUCOES } = await import('../src/pc.js');
  conf('32AV PC_INSTRUCOES não cresceu', PC_INSTRUCOES.length === 2554, PC_INSTRUCOES.length);
}
{ // 32AU (18/12) teste de barulho de ponta a ponta: um dia real (17 h às 8 h do dia seguinte), 2 PCs, 13 tarefas, vigia a
  // cada minuto. Conta os avisos ao celular (avisarCelular) e os VISÍVEIS (o mesmo seq troca o anterior) e afirma o
  // orçamento: (a) toda tarefa que acabou ou deu erro avisou na hora; (b) de madrugada (23 h às 7 h) só saem terminou,
  // erro, pergunta nova, parada sem passo novo e PC que caiu/voltou (este calado, prioridade 1) — nada de lembrete, PC
  // cheio, vez na tela, botão de outro PC ou resumo; (c) às 7 h sai 1 bom dia, sem rajada; (d) nenhuma tarefa passa de 4
  // avisos; (e) nenhum aviso igual (título + texto) repetido em menos de 5 min. Achou 1 rajada (fila de 7 num PC de 2 vagas:
  // 5 botões "Mandar p/ outro PC" no mesmo minuto) → OUTRO_PC.MAX_POR_PC. AVISOS=1 no ambiente lista cada aviso.
  const E = await import('../src/esteira.js');
  const base = off;
  const sto = globalThis.setTimeout;
  globalThis.setTimeout = (f, ms) => rst(f, 0);   // a espera longa do /pc/pedidos volta na hora (900 minutos simulados)
  const hora = h => { let d = Date.now() - Date.now() % 3600e3; while (E.horaBRnum(d) !== h) d += 3600e3; return d; };
  const hm = ms => E.horaMin(ms);
  async function dia(lotes, ate = Infinity) {
    const P = novo(); const av = [];
    const ORIG = 'https://painel-teste.exemplo.workers.dev';
    P.c.avisarCelular = async function (texto, titulo, extra) { av.push({ em: Date.now(), texto: String(texto), titulo: String(titulo), extra: extra || null }); return { ok: true }; };
    await ligar(P, K1, 'Leonardo', L); await ligar(P, K2, 'DESKTOP-UU83OER', G);
    await F(P, 'ficha_cliente', { cliente: 'Cliente Um', sinais: ['Rua Um, 1'], texto: 'Cliente de teste.' });
    await F(P, 'ficha_cliente', { cliente: 'Cliente Dois', sinais: ['Rua Dois, 2'], texto: 'Cliente de teste.' });
    const ini = hora(17), MIN = 60e3, FIM = 15 * 60;   // 17:00 → 08:00 do dia seguinte
    const ir = ms => { off += ms - Date.now(); };
    // Agente falso de cada PC: vagas, fila local, passos (andamento), fim (resultado), "pare" (empurrão), queda de internet.
    const PCS = { [K1]: { cap: 2, ativos: [], espera: [], fora: false }, [K2]: { cap: 3, ativos: [], espera: [], fora: false } };
    const roteiro = {};   // id → rodadas [{ min, passo, fim: { estado, resposta, limite_tipo } }]
    const sess = id => 'sess-' + String(id).replace(/[^A-Za-z0-9-]/g, '').padEnd(8, '0');
    const tarefas = [];   // { id, nome, k }
    async function mandar(nome, k, a, rodadas) {
      const r = await T(P, { pc: k === K1 ? L : G, ...a });
      if (!r.id) throw new Error('tarefa não criada: ' + nome + ' ' + JSON.stringify(r));
      roteiro[r.id] = rodadas; tarefas.push({ id: r.id, nome, k });
      return r.id;
    }
    const PADRAO = { min: 2, passo: 1, fim: { estado: 'feita', resposta: 'Pronto. Print salvo em C:\\prints\\ok.png.' } };
    function rodadaPara(item) {
      if (item.tipo === 'continuar' && /^REVIS/.test(item.texto || '')) return { min: 1, passo: 0, fim: { estado: 'feita', resposta: 'APROVADO' } };
      const l = roteiro[item.id] || [];
      return l.length ? l.shift() : PADRAO;
    }
    async function agente(k, m) {
      const A = PCS[k];
      if (A.fora) return;
      const ids = A.ativos.map(x => x.id).concat(A.espera.map(x => x.id));
      const corpo = { ids, livres: Math.max(0, A.cap - A.ativos.length), rodando: A.ativos.length };
      const r = await P.rota({ ...req(corpo, k), url: ORIG + '/pc/pedidos', method: 'POST' }, '/pc/pedidos', U);   // com a origem: botões no aviso valem
      for (const it of (r.o && r.o.tarefas) || []) {
        if (it.tipo === 'cancelar') {
          const j = A.ativos.find(x => x.id === it.id);
          if (j) { j.fimEm = m; j.fim = { estado: 'cancelada', resposta: 'Parei.' }; j.parar = true; }
          A.espera = A.espera.filter(x => x.id !== it.id);
          continue;
        }
        A.ativos = A.ativos.filter(x => x.id !== it.id); A.espera = A.espera.filter(x => x.id !== it.id);
        A.espera.push({ id: it.id, item: it });
      }
      while (A.ativos.length < A.cap && A.espera.length) {
        const j = A.espera.shift(); const rd = rodadaPara(j.item);
        A.ativos.push({ id: j.id, ini: m, fimEm: m + rd.min, passo: rd.passo, fim: rd.fim, n: 0 });
      }
      for (const j of [...A.ativos]) {
        if (m >= j.fimEm) {
          A.ativos = A.ativos.filter(x => x !== j);
          await P.rota(req({ id: j.id, sessao: sess(j.id), ...j.fim }, k), '/pc/resultado', U);
        } else if (j.passo && (m - j.ini) % j.passo === 0) {
          const a = await P.rota(req({ id: j.id, linha: 'passo ' + (++j.n) + ' da rodada ' + j.ini, sessao: sess(j.id) }, k), '/pc/andamento', U);
          if (a.o && a.o.cancelar && !j.parar) { j.parar = true; j.fimEm = m + 1; j.fim = { estado: 'cancelada', resposta: 'Parei.' }; }
        }
      }
    }
    const agenda = {   // minuto desde as 17:00 → o que acontece
      5: () => mandar('capa do cliente (tela, cliente)', K1, { texto: 'Trocar a foto de capa da página do Cliente Um pela foto nova da pasta Capas', tela: true, cliente: 'Cliente Um' },
        [{ min: 6, passo: 1, fim: { estado: 'feita', resposta: 'Troquei a foto de capa. Print salvo em C:\\prints\\capa.png.' } }]),
      10: () => mandar('renomear fotos (arquivo)', K2, { texto: 'Renomear as fotos da pasta Eventos pela data', tela: false },
        [{ min: 1, passo: 1, fim: { estado: 'feita', resposta: 'Pronto: 40 fotos renomeadas pela data.' } }]),
      30: () => mandar('ler mensagens (tela, leitura, cliente)', K2, { texto: 'Ver quantas mensagens novas tem no Instagram do Cliente Dois', tela: true, cliente: 'Cliente Dois' },
        [{ min: 3, passo: 1, fim: { estado: 'feita', resposta: 'Tem 5 mensagens novas no Instagram do Cliente Dois.' } }]),
      60: async () => { for (let n = 1; n <= lotes; n++) await mandar('comprimir fotos ' + n + ' (PC cheio)', K1, { texto: 'Comprimir as fotos da pasta Lote ' + n + ' sem perder qualidade', tela: false, peso: 'forte' },
        [{ min: 25, passo: 2, fim: { estado: 'feita', resposta: 'Pronto: fotos do Lote ' + n + ' comprimidas.' } }]); },
      120: () => mandar('pergunta simples', K2, { texto: 'Organizar as fotos de outubro em pastas', tela: false },
        [{ min: 2, passo: 1, fim: { estado: 'pergunta', resposta: 'Como nomeio as pastas? 1) Por data 2) Por evento' } },
         { min: 3, passo: 1, fim: { estado: 'feita', resposta: 'Pronto: fotos de outubro em pastas por data.' } }]),
      150: async () => {
        const t = tarefas.find(x => x.nome === 'pergunta simples');
        await F(P, 'responder_tarefa_pc', { id: t.id, texto: '1) Por data' });
        await mandar('erro de rede passageiro', K2, { texto: 'Baixar o relatório de vendas da semana no site da loja e salvar na pasta Relatórios', tela: true },
          [{ min: 3, passo: 1, fim: { estado: 'erro', resposta: 'Erro: network error (ECONNRESET) ao baixar o relatório.' } },
           { min: 3, passo: 1, fim: { estado: 'feita', resposta: 'Baixei o relatório e salvei em Relatórios. Print salvo em C:\\prints\\relatorio.png.' } }]);
      },
      180: () => mandar('não encontrei', K1, { texto: 'Achar a nota fiscal de novembro na pasta Financeiro', tela: false },
        [{ min: 1, passo: 1, fim: { estado: 'feita', resposta: 'Não encontrei a nota fiscal de novembro.' } },
         { min: 2, passo: 1, fim: { estado: 'feita', resposta: 'Achei: a nota estava na subpasta Financeiro/2026/Notas, com o nome nf-nov.pdf.' } }]),
      240: () => mandar('trava sem passo (tela, cliente)', K2, { texto: 'Atualizar o horário de funcionamento no perfil do Cliente Um', tela: true, cliente: 'Cliente Um' },
        [{ min: 15, passo: 0, fim: { estado: 'pergunta', resposta: 'Bati o limite do tipo.', limite_tipo: true } },   // 1 passo e trava (o empurrão para antes)
         { min: 16, passo: 0, fim: { estado: 'erro', resposta: 'Não consegui: a página do perfil não abriu.' } },
         { min: 3, passo: 1, fim: { estado: 'erro', resposta: 'Não consegui de novo: a página do perfil segue sem abrir (testei outro navegador e o link direto). Print salvo em C:\\prints\\erro.png.' } }]),
      330: () => mandar('pergunta com dinheiro (tela, cliente)', K1, { texto: 'Subir a campanha nova do Cliente Dois no gerenciador com o orçamento combinado', tela: true, cliente: 'Cliente Dois' },
        [{ min: 4, passo: 1, fim: { estado: 'pergunta', resposta: 'A campanha vai gastar R$ 30 por dia. Posso publicar? 1) Sim 2) Não, deixa em rascunho' } },
         { min: 3, passo: 1, fim: { estado: 'feita', resposta: 'Deixei em rascunho, não publiquei nada. Print salvo em C:\\prints\\rascunho.png.' } }]),
      510: () => mandar('vídeo longo (editor)', K2, { texto: 'Renderizar o vídeo longo do evento no Editor Toledo', onde: 'editor' },
        [{ min: 30, passo: 5, fim: { estado: 'pergunta', resposta: 'Bati o limite do tipo; o render segue.', limite_tipo: true } },
         { min: 40, passo: 5, fim: { estado: 'feita', resposta: 'Vídeo renderizado e salvo em Videos/evento-final.mp4.' } }]),
      550: () => { PCS[K2].fora = true; },    // 02:10: a internet do PC Gabriela cai (o render segue no PC)
      570: () => { PCS[K2].fora = false; },   // 02:30: volta
      865: async () => { const t = tarefas.find(x => x.nome === 'pergunta com dinheiro (tela, cliente)'); await F(P, 'responder_tarefa_pc', { id: t.id, texto: '2) Não, deixa em rascunho' }); }   // 07:25
    };
    // A tarefa travada manda 1 passo e fica calada: o agente falso só manda passo quando a rodada tem passo, então o 1º
    // passo vai à mão no minuto seguinte à entrega.
    for (let m = 0; m <= Math.min(FIM, ate); m++) {
      ir(ini + m * MIN);
      if (agenda[m]) await agenda[m]();
      for (const k of [K1, K2]) await agente(k, m);
      const trav = tarefas.find(x => x.nome === 'trava sem passo (tela, cliente)');
      if (trav) { const j = PCS[K2].ativos.find(x => x.id === trav.id && x.passo === 0 && x.fimEm - x.ini === 15); if (j && m === j.ini + 1) await P.rota(req({ id: trav.id, linha: 'abrindo o perfil', sessao: sess(trav.id) }, K2), '/pc/andamento', U); }
      await P.vigiar();
    }
    off = base;
    return { P, av, tarefas, ini, MIN, FIM };
  }
  const { P, av, tarefas, ini, MIN } = await dia(4);
  // ---------------------------------------------------------------- medidas
  const hBR = ms => E.horaBRnum(ms);
  const faixa = a => { const h = hBR(a.em); return h >= 23 || h < 7 ? 'madrugada' : h < 17 ? 'manha' : 'tarde'; };
  const seqDe = a => (a.extra && a.extra.seq) || null;
  const porFaixa = { tarde: 0, madrugada: 0, manha: 0 };
  av.forEach(a => porFaixa[faixa(a)]++);
  const seqs = new Set(av.map(seqDe).filter(Boolean));
  const visiveis = seqs.size + av.filter(a => !seqDe(a)).length;
  const lista = await P.tarefas();
  const est = Object.fromEntries(lista.map(t => [t.id, t]));
  const daTarefa = t => av.filter(a => seqDe(a) === 'pc-' + t.id || (!seqDe(a) && a.texto.includes('id ' + t.id)));
  const porTarefa = tarefas.map(t => ({ nome: t.nome, estado: est[t.id].estado, avisos: daTarefa(t).length, titulos: daTarefa(t).map(a => hm(a.em) + ' ' + a.titulo) }));
  console.log('  32AU medido: ' + av.length + ' avisos ao celular, ' + visiveis + ' visíveis no fim (seq distintos + sem seq); por faixa: 17-23 h ' + porFaixa.tarde +
    ', 23-7 h ' + porFaixa.madrugada + ', 7-8 h ' + porFaixa.manha);
  if (process.env.AVISOS) for (const a of av) console.log('    ' + hm(a.em) + ' [' + (seqDe(a) || 'sem seq') + (a.extra && a.extra.prioridade ? ', p' + a.extra.prioridade : '') + '] ' + a.titulo);
  console.log('  32AU por tarefa: ' + porTarefa.map(x => x.nome + ' = ' + x.avisos + ' (' + x.estado + ')').join('; '));
  // (a) acabou/erro → aviso na hora, com o seq da tarefa
  const acabaram = tarefas.filter(t => ['feita', 'erro'].includes(est[t.id].estado));
  const semAviso = acabaram.filter(t => !av.some(a => seqDe(a) === 'pc-' + t.id && /tarefa pronta|tarefa com erro/.test(a.titulo) && a.em >= est[t.id].atualizado && a.em - est[t.id].atualizado < MIN));
  conf('32AU todas as 13 tarefas terminaram (feita ou erro) até as 8 h', acabaram.length === 13, porTarefa.filter(x => !['feita', 'erro'].includes(x.estado)));
  conf('32AU (a) toda tarefa que acabou ou deu erro avisou na hora (mesmo minuto, seq da tarefa)', !semAviso.length, semAviso.map(t => t.nome));
  // (b) madrugada: só o que não espera
  const noite = av.filter(a => faixa(a) === 'madrugada');
  const PODE_NOITE = /^(tarefa pronta|tarefa com erro|esperando algo de fora)|^Pergunta do|^Dinheiro em jogo|^Tarefa sem passo novo|\d+ tarefas sem passo novo|parou de responder$|voltou$/;
  conf('32AU (b) de madrugada só sai terminou/erro/pergunta nova/sem passo novo/PC caiu ou voltou', noite.every(a => PODE_NOITE.test(a.titulo)), noite.map(a => hm(a.em) + ' ' + a.titulo));
  conf('32AU (b) de madrugada nada de lembrete, PC cheio, vez na tela, outro PC, gasto ou resumo',
    !noite.some(a => /esperando você|Último aviso|cheio|Vez na tela|Mudou|Gasto|Resumo|Bom dia/.test(a.titulo) || (a.extra && (a.extra.actions || []).some(x => x.label === E.OUTRO_PC.ROTULO))), noite.map(a => a.titulo));
  // 32AZ: de madrugada só toca (prioridade ≥ 3; sem prioridade = 4) urgente/dinheiro/tarefa recém-mandada. Neste dia não
  // há nenhum desses de madrugada: antes tocavam 2 (PC caiu e vídeo pronto), agora 0 (os dois ficam na lista, calados).
  const toca = a => ((a.extra && a.extra.prioridade) || 4) >= 3;
  E.SILENCIO.ligado = false;
  const antesNoite = (await dia(4)).av.filter(a => faixa(a) === 'madrugada');
  E.SILENCIO.ligado = true;
  console.log('  32AZ de madrugada tocam: ' + noite.filter(toca).length + ' de ' + noite.length + ' (sem o silêncio: ' + antesNoite.filter(toca).length + ' de ' + antesNoite.length + ')');
  conf('32AZ (no 32AU) de madrugada nada toca neste dia (antes: 2 — PC caiu e vídeo pronto); os mesmos avisos saem calados (prioridade ≤ 2)',
    !noite.some(toca) && antesNoite.filter(toca).length === 2 && noite.length === antesNoite.length &&
    noite.filter(a => /parou de responder$|^tarefa pronta/.test(a.titulo)).every(a => a.extra.prioridade === 2), noite.map(a => hm(a.em) + ' ' + a.titulo + ' ' + JSON.stringify(a.extra)));
  const voltou = noite.filter(a => /voltou$/.test(a.titulo)), caiu = noite.filter(a => /parou de responder$/.test(a.titulo));
  conf('32AU (b) PC caiu 20 min de madrugada: 1 "parou de responder" e o "voltou" calado (prioridade 1) troca o mesmo aviso',
    caiu.length === 1 && voltou.length === 1 && voltou[0].extra.prioridade === 1 && seqDe(voltou[0]) === seqDe(caiu[0]), noite.map(a => a.titulo + ' ' + JSON.stringify(a.extra)));
  // (c) 7 h: um bom dia, sem rajada
  const sete = av.filter(a => hBR(a.em) === 7 && E.horaMin(a.em) < '07:05');
  conf('32AU (c) às 7 h sai 1 bom dia e nada mais junto (sem rajada)', sete.length === 1 && /^Bom dia: o que rolou de noite$/.test(sete[0].titulo), sete.map(a => hm(a.em) + ' ' + a.titulo));
  const bd = sete[0] || { texto: '' };
  conf('32AU (c) o bom dia traz o vídeo da madrugada e a pergunta com dinheiro (prioridade 4)', /Prontas desde as 23 h: 1/.test(bd.texto) && /vídeo longo/.test(bd.texto) &&
    /1 pergunta esperando você/.test(bd.texto) && bd.extra && bd.extra.prioridade === 4, bd);
  // (d) por tarefa
  const muitos = porTarefa.filter(x => x.avisos > 4);
  conf('32AU (d) nenhuma tarefa passa de 4 avisos', !muitos.length, muitos);
  // (e) duplicado
  const dup = av.filter((a, i) => av.some((b, j) => j < i && b.titulo === a.titulo && b.texto === a.texto && a.em - b.em < 5 * MIN));
  conf('32AU (e) nenhum aviso igual (título + texto) em menos de 5 min', !dup.length, dup.map(a => hm(a.em) + ' ' + a.titulo));
  // orçamento do dia todo
  conf('32AU orçamento: até 40 avisos no dia (13 tarefas), até 6 de madrugada, até 4 das 7 às 8 h', av.length <= 40 && porFaixa.madrugada <= 6 && porFaixa.manha <= 4, porFaixa);
  const porMin = l => Math.max(...Object.values(l.reduce((o, a) => (o[Math.floor(a.em / MIN)] = (o[Math.floor(a.em / MIN)] || 0) + 1, o), {})));
  conf('32AU sem rajada: no máximo 3 avisos no mesmo minuto o dia todo', porMin(av) <= 3, porMin(av));
  // Rajada achada por este teste: 7 tarefas num PC com 2 vagas soltavam 5 "Mandar para o outro PC?" no mesmo minuto.
  // Agora no máximo OUTRO_PC.MAX_POR_PC (2) por PC por hora; as outras vão no aviso de "PC cheio" (que diz quantas esperam).
  const botoes = l => l.filter(a => a.titulo === 'Mandar para o outro PC?');
  const r7 = await dia(7, 140);   // até 19:20
  const b7 = botoes(r7.av), m7 = r7.av.filter(a => E.horaMin(a.em) === E.horaMin(b7[0] ? b7[0].em : 0));
  const cheio7 = r7.av.find(a => /cheio$/.test(a.titulo));
  console.log('  32AU fila de 7 num PC de 2 vagas: ' + m7.length + ' avisos no minuto do botão (' + m7.map(a => a.titulo).join(' | ') + '); botões até 19:20: ' + b7.length);
  conf('32AU fila de 7: no minuto do botão saem 2 botões + 1 "PC cheio" (antes 5 botões)', m7.length === 3 && botoes(m7).length === 2 && cheio7 && hm(cheio7.em) === hm(b7[0].em) && /5 esperando/.test(cheio7.texto), m7.map(a => a.titulo));
  // Revisor AW: a hora fecha no relógio do vigiar; o "em" do aviso leva uns ms de relógio de verdade (folga de 5 s).
  conf('32AU fila de 7: no máximo 2 botões por hora do mesmo PC', b7.every(a => b7.filter(b => Math.abs(b.em - a.em) < 60 * MIN - 5000).length <= 2), b7.map(a => E.horaMin(a.em)));
  E.OUTRO_PC.MAX_POR_PC = 0;
  const r0 = await dia(7, 140);
  E.OUTRO_PC.MAX_POR_PC = 2;
  const b0 = botoes(r0.av);
  console.log('  32AU desligado (MAX_POR_PC = 0): ' + b0.filter(a => hm(a.em) === hm(b0[0].em)).length + ' botões no mesmo minuto, ' + r0.av.length + ' avisos até 19:20 (com o limite: ' + r7.av.length + ')');
  conf('32AU OUTRO_PC.MAX_POR_PC = 0 volta ao de antes (5 botões juntos, sem o "PC cheio")', b0.filter(a => hm(a.em) === hm(b0[0].em)).length === 5 && !r0.av.some(a => /cheio$/.test(a.titulo)), b0.map(a => E.horaMin(a.em)));
  conf('32AU com o limite não sai mais aviso que antes até 19:20', r7.av.length <= r0.av.length, [r7.av.length, r0.av.length]);
  const { PC_INSTRUCOES } = await import('../src/pc.js');
  conf('32AU PC_INSTRUCOES não cresceu', PC_INSTRUCOES.length === 2554, PC_INSTRUCOES.length);
  globalThis.setTimeout = sto;

  off = base;
}
{ // 32AS (18/12) teto de voltas automáticas por tarefa (economia de crédito): no máximo AUTO.MAX continuações sozinhas
  const { AUTO, autoPode, PC_INSTRUCOES } = await import('../src/pc.js');
  const { resumoProblemas } = await import('../src/esteira.js');
  const S = 'sessao-as-000001';
  const fim = (P, id, estado, resposta, extra = {}) => P.rota(req({ id, estado, resposta, sessao: S, ...extra }, K1), '/pc/resultado', U);
  const tarefa = async (P, id) => (await P.tarefas()).find(x => x.id === id);
  const pôr = async (P, id, n) => { const l = await P.tarefas(); l.find(x => x.id === id).voltasAuto = n; await P.gravarTarefas(l); };
  async function nova(extraT = {}) {
    const P = await setup(); const av = [];
    P.c.avisarCelular = async (texto, titulo) => { av.push(titulo + ': ' + texto); };
    const a = await T(P, { texto: 'No Meta, ative a campanha de teste', pc: L, tela: true, revisar: false, ...extraT });
    await poll(P, K1);
    return { P, a, av };
  }
  conf('32AS ligado por constante, teto 3, print reserva a última', AUTO.ligado === true && AUTO.MAX === 3 && AUTO.RESERVA === 1 &&
    autoPode({ voltasAuto: 2 }, 'conferir') && autoPode({ voltasAuto: 2 }, 'insistir') && autoPode({ voltasAuto: 2 }, 'retentar') &&
    !autoPode({ voltasAuto: 2 }, 'print') && autoPode({ voltasAuto: 1 }, 'print') && !autoPode({ voltasAuto: 3 }, 'insistir'));
  // Cadeia: 1 volta anterior (simulada; depois do 32AT a volta do print não puxa outras) → conferir negativo (2) →
  // erro passageiro/retentar (3) → "não consegui" (insistir) barrado no teto.
  async function cadeia() {
    const x = await nova();
    if (AUTO.ligado) await pôr(x.P, x.a.id, 1); const r1 = { pedindo_print: true };
    const v1 = await ver(x.P, x.a.id);
    const r2 = (await fim(x.P, x.a.id, 'feita', 'A conta de anúncios está restrita.')).o;
    const r3 = (await fim(x.P, x.a.id, 'erro', 'API Error: 529 Overloaded. Tente novamente.')).o;
    const v3 = await ver(x.P, x.a.id);
    await poll(x.P, K1);
    const n = x.av.length;
    const r4 = (await fim(x.P, x.a.id, 'erro', 'Não consegui ativar a campanha.')).o;
    const itens = (await poll(x.P, K1, { ids: [] })).o.tarefas || [];
    return { ...x, r1, r2, r3, r4, v1, v3, n, itens, t: await tarefa(x.P, x.a.id), v: await ver(x.P, x.a.id) };
  }
  const c = await cadeia();
  conf('32AS print, conferir e retentar: as 3 voltas saem e contam', c.r1.pedindo_print && c.r2.conferindo && c.r3.retentou && c.t.voltasAuto === 3, { r1: c.r1, r2: c.r2, r3: c.r3, n: c.t.voltasAuto });
  conf('32AS ver_tarefa_pc mostra voltas_auto (1 depois do print, 3 depois do retentar)', c.v1.voltas_auto === 1 && c.v3.voltas_auto === 3, { v1: c.v1.voltas_auto, v3: c.v3.voltas_auto });
  conf('32AS 4ª (insistir) para no teto: entrega o erro como veio, sem continuação ao PC', !c.r4.insistiu && c.t.estado === 'erro' && !c.t.insistiu &&
    !c.itens.some(i => i.id === c.a.id), { r4: c.r4, t: c.t.estado, itens: c.itens });
  conf('32AS nota curta na resposta, no andamento e no ver_tarefa_pc', /Não consegui ativar a campanha\.\n\n\(Parei de tentar sozinho depois de 3 voltas\.\)$/.test(c.t.resposta) &&
    /Parei de tentar sozinho depois de 3 voltas/.test(c.v.teto_voltas || '') && /insistir/.test(c.v.teto_voltas) && c.v.voltas_auto === 3 &&
    c.t.progresso.some(l => /^Parei de tentar sozinho depois de 3 voltas \(teto: insistir\)/.test(l)), { r: c.t.resposta, v: c.v.teto_voltas });
  conf('32AS aviso no celular (erro) com a nota numa linha própria', c.av.length === c.n + 1 && /tarefa com erro/.test(c.av.at(-1)) && /\nParei de tentar sozinho depois de 3 voltas\./.test(c.av.at(-1)), c.av.slice(c.n));
  const probs = (await c.P.s.get('pcProblemas')) || [];
  const res = resumoProblemas(probs);
  conf('32AS o que melhorar anota "muitas voltas"', probs.some(y => y.tipo === 'muitas_voltas' && y.id === c.a.id) &&
    res.some(y => y.tipo === 'muitas_voltas' && /teto de voltas automáticas/.test(y.texto)), res);
  // Prioridade: com 2 voltas feitas, conferir negativo ainda vai; print cobrado não (a última fica para o que é mais importante).
  { const x = await nova(); await pôr(x.P, x.a.id, 2);
    const r = (await fim(x.P, x.a.id, 'feita', 'Pronto, ativei a campanha.')).o; const t = await tarefa(x.P, x.a.id);
    conf('32AS teto perto: print cobrado não usa a última volta (entrega feita com a nota)', !r.pedindo_print && t.estado === 'feita' && !t.pediuPrint &&
      /\(Parei de tentar sozinho depois de 2 voltas\.\)$/.test(t.resposta) && t.voltasAuto === 2, { r, t: t.estado, resp: t.resposta }); }
  { const x = await nova(); await pôr(x.P, x.a.id, 2);
    const r = (await fim(x.P, x.a.id, 'feita', 'A conta de anúncios está restrita.')).o; const t = await tarefa(x.P, x.a.id);
    conf('32AS teto perto: conferir negativo usa a última volta', r.conferindo && t.voltasAuto === 3 && !t.tetoAuto, r); }
  { const x = await nova({ revisar: true }); await pôr(x.P, x.a.id, 2);
    const r = (await fim(x.P, x.a.id, 'feita', 'Pronto, ativei a campanha.')).o;
    const r2 = (await fim(x.P, x.a.id, 'feita', 'APROVADO')).o; const t = await tarefa(x.P, x.a.id);
    conf('32AS teto com revisão: a revisão roda (não conta) e a nota sai na entrega final', r.revisando && !r2.revisando && t.estado === 'feita' && t.voltasAuto === 2 &&
      /aprovada/.test(t.resposta) && /\(Parei de tentar sozinho depois de 2 voltas\.\)$/.test(t.resposta) && !t.tetoPend, { r, r2, resp: t.resposta }); }
  // Continuação pelo limite no teto: fica a pergunta (com as opções intactas) e o aviso traz a nota.
  { const x = await nova({ texto: 'copia as fotos para a pasta nova', tela: false }); await pôr(x.P, x.a.id, 3);
    const perg = 'Bati o limite de tempo. Continuo? 1) Sim 2) Não';
    const r = (await fim(x.P, x.a.id, 'pergunta', perg, { limite_tipo: true })).o; const t = await tarefa(x.P, x.a.id);
    conf('32AS limite no teto: não continua sozinha; pergunta sem a nota dentro, aviso com a nota', !r.continuou && t.estado === 'pergunta' && t.resposta === perg &&
      /\nParei de tentar sozinho depois de 3 voltas\./.test(x.av.at(-1) || '') && /2\) Não/.test(x.av.at(-1) || ''), { r, t: t.estado, av: x.av });
    // Ação pedida pelo Leonardo não tem teto: a resposta dele continua na mesma sessão.
    const rr = await F(x.P, 'responder_tarefa_pc', { id: x.a.id, texto: '1', esperar: false });
    const q = ((await poll(x.P, K1)).o.tarefas || []).find(i => i.id === x.a.id);
    conf('32AS teto não bloqueia responder_tarefa_pc', !rr.erro && q && q.tipo === 'continuar' && q.sessao === S && q.texto.includes('1'), { rr, q }); }
  { const x = await nova(); await pôr(x.P, x.a.id, 3);
    const r = await T(x.P, { texto: 'No Meta, ative a campanha de teste de novo', pc: L, tela: true, revisar: false, pc_confirmado: true });
    const t = await tarefa(x.P, r.id);
    conf('32AS teto não bloqueia pc_confirmado (tarefa nova começa do zero)', !r.erro && t && !t.voltasAuto && !(await ver(x.P, r.id)).voltas_auto, { r, t }); }
  // Volta sozinha ("aguardando") no teto: não marca a volta; o aviso diz que parou de tentar.
  { const x = await nova({ texto: 'No Meta, suba o anúncio de teste' }); await pôr(x.P, x.a.id, 3);
    await fim(x.P, x.a.id, 'feita', 'Subi o anúncio com print salvo em C:\\tarefas\\as\\anuncio.png; aguardando análise do Meta.');
    const t = await tarefa(x.P, x.a.id);
    conf('32AS volta sozinha no teto: não marca a volta, aviso com a nota', t.estado === 'feita' && !t.voltar && t.voltarParou &&
      /Parei de tentar sozinho depois de 3 voltas e ainda estava esperando/.test(x.av.at(-1) || '') && t.tetoAuto && t.tetoAuto.barrou.includes('voltar'), { t: t.estado, voltar: t.voltar, av: x.av }); }
  // Empurrão no teto: o vigiar só avisa (não pede para mudar de caminho).
  { const base = { sessao: S, estado: 'rodando', texto: 'x' };
    conf('32AS empurrão no teto: não empurra (só o aviso, como sem_empurrao)', (new ParteDoPC({ ctx: { storage: {} } })).podeEmpurrar({ ...base, voltasAuto: 2 }) &&
      !(new ParteDoPC({ ctx: { storage: {} } })).podeEmpurrar({ ...base, voltasAuto: 3 })); }
  // Tarefa comum (sem voltas): nada muda, sem voltas_auto.
  { const x = await nova();
    await fim(x.P, x.a.id, 'feita', 'Ativei a campanha. Print salvo em C:\\tarefas\\as\\ok.png');
    const v = await ver(x.P, x.a.id);
    conf('32AS tarefa sem voltas: sem voltas_auto nem nota', v.estado === 'feita' && v.voltas_auto === undefined && !v.teto_voltas && !/Parei de tentar/.test(v.resposta), v); }
  // Desligado = antigo: a 4ª volta (insistir) sai, nada é contado.
  { AUTO.ligado = false;
    const d = await cadeia();
    AUTO.ligado = true;
    conf('32AS AUTO.ligado = false: igual a antes (insiste na 4ª, sem contador, sem nota)', d.r4.insistiu && !d.t.voltasAuto && !d.v.voltas_auto && !d.t.tetoAuto &&
      d.itens.some(i => i.id === d.a.id && i.tipo === 'continuar'), { r4: d.r4, n: d.t.voltasAuto }); }
  conf('32AS PC_INSTRUCOES não cresceu', PC_INSTRUCOES.length === 2554, PC_INSTRUCOES.length);
}
{ // 32AW (18/12) revisor AW de aef2fdd (print sem apagar), 88cb62d (espera por uso), 356c44f (botões por hora) e 3b64757 (teto de voltas)
  const { AUTO } = await import('../src/pc.js');
  const E = await import('../src/esteira.js');
  const S = 'sessao-aw-000001';
  const fim = (P, id, estado, resposta, extra = {}) => P.rota(req({ id, estado, resposta, sessao: S, ...extra }, K1), '/pc/resultado', U);
  const tar = async (P, id) => (await P.tarefas()).find(x => x.id === id);
  const mexer = async (P, id, f) => { const l = await P.tarefas(); f(l.find(x => x.id === id)); await P.gravarTarefas(l); };
  async function nova(extraT = {}) {
    const P = await setup(); const av = [];
    P.c.avisarCelular = async (texto, titulo) => { av.push(titulo + ': ' + texto); return { ok: true }; };
    const a = await T(P, { texto: 'No Meta, ative a campanha de teste', pc: L, tela: true, revisar: false, ...extraT });
    await poll(P, K1);
    return { P, a, av };
  }
  // 1) Bug: t.voltasAuto nunca zerava. A resposta dele é trabalho novo pedido por ele: o teto recomeça (e só aí).
  { const x = await nova({ texto: 'No Canva, troque a capa do post de teste' }); await mexer(x.P, x.a.id, t => { t.voltasAuto = 3; });
    await fim(x.P, x.a.id, 'erro', 'Não consegui achar as fotos da capa.');
    const t0 = await tar(x.P, x.a.id);
    conf('32AW teto: "não consegui" no teto não insiste (como antes)', t0.estado === 'erro' && !t0.insistiu && t0.voltasAuto === 3 && !!t0.tetoAuto, { e: t0.estado, n: t0.voltasAuto });
    const rr = await F(x.P, 'responder_tarefa_pc', { id: x.a.id, texto: 'As fotos estão na pasta Capas; continue', esperar: false });
    const t1 = await tar(x.P, x.a.id), v1 = await ver(x.P, x.a.id);
    conf('32AW resposta dele zera o teto (voltasAuto 0, sem teto_voltas velho no ver_tarefa_pc)', !rr.erro && t1.voltasAuto === 0 && !t1.tetoAuto && !v1.voltas_auto && !v1.teto_voltas, { n: t1.voltasAuto, v: v1.teto_voltas });
    await poll(x.P, K1);
    const r = (await fim(x.P, x.a.id, 'erro', 'API Error: 529 Overloaded. Tente novamente.')).o;
    const t2 = await tar(x.P, x.a.id);
    conf('32AW depois da resposta dele a volta automática acontece de novo (retentar)', r.retentou && t2.voltasAuto === 1 && t2.estado === 'fila', { r, n: t2.voltasAuto, e: t2.estado }); }
  { const x = await nova(); await mexer(x.P, x.a.id, t => { t.voltasAuto = 3; });
    await fim(x.P, x.a.id, 'erro', 'API Error: 529 Overloaded. Tente novamente.');
    const t = await tar(x.P, x.a.id);
    conf('32AW só a resposta dele zera: entrega no teto não zera sozinha', t.estado === 'erro' && t.voltasAuto === 3 && !t.retentou, { e: t.estado, n: t.voltasAuto }); }
  // 2) A nota do teto: uma vez só, nenhum aviso a mais além do aviso de fim, estado final coerente (não fica rodando).
  { const x = await nova(); await mexer(x.P, x.a.id, t => { t.voltasAuto = 3; });
    await fim(x.P, x.a.id, 'erro', 'Não consegui ativar a campanha.');
    const t = await tar(x.P, x.a.id), v = await ver(x.P, x.a.id);
    const vezes = s => (String(s).match(/Parei de tentar sozinho/g) || []).length;
    conf('32AW nota do teto: 1 aviso só (o de fim), a nota 1 vez nele e 1 vez na resposta; estado erro, nada na fila',
      x.av.length === 1 && vezes(x.av[0]) === 1 && vezes(t.resposta) === 1 && t.estado === 'erro' && !((await x.P.s.get('pcFila:' + t.pc)) || []).length &&
      t.progresso.filter(l => /Parei de tentar sozinho/.test(l)).length === 1 && /insistir/.test(v.teto_voltas), { av: x.av, r: t.resposta, e: t.estado }); }
  // 3) AT: a volta do print que acaba fora do caminho normal não pode esconder a entrega nem deixar antesPrint guardado.
  const pedir = async () => {
    const x = await nova({ texto: 'No Meta, pause a campanha de teste' });
    const r = (await fim(x.P, x.a.id, 'feita', 'Pausei a campanha de teste e o conjunto B.')).o;
    await poll(x.P, K1);
    return { ...x, r };
  };
  { const x = await pedir();
    await fim(x.P, x.a.id, 'feita', '');
    const t = await tar(x.P, x.a.id);
    conf('32AW volta do print vazia: a entrega fica e antesPrint sai', x.r.pedindo_print && t.estado === 'feita' && /^Pausei a campanha de teste/.test(t.resposta) && t.antesPrint === undefined, { e: t.estado, r: t.resposta }); }
  { const x = await pedir();
    await F(x.P, 'cancelar_tarefa_pc', { id: x.a.id });
    await fim(x.P, x.a.id, 'cancelada', 'Parei.');
    const t = await tar(x.P, x.a.id), v = await ver(x.P, x.a.id);
    conf('32AW cancelada por ele no print: segue cancelada, a entrega aparece e antesPrint sai', t.estado === 'cancelada' && /^Pausei a campanha de teste/.test(t.resposta) &&
      /Pausei a campanha/.test(v.resposta || '') && t.antesPrint === undefined, { r: t.resposta, a: t.antesPrint !== undefined }); }
  { const x = await pedir();
    await mexer(x.P, x.a.id, t => { t.pausada = Date.now(); });
    await fim(x.P, x.a.id, 'cancelada', 'Tirando o print…');
    const t = await tar(x.P, x.a.id);
    conf('32AW pausa sozinha no print: fecha feita com a entrega (não vira "Continuo?") e antesPrint sai', t.estado === 'feita' && /^Pausei a campanha de teste/.test(t.resposta) &&
      /Não veio o print/.test(t.resposta) && t.antesPrint === undefined && !t.pausada && /tarefa pronta/.test(x.av.at(-1) || ''), { e: t.estado, r: t.resposta, av: x.av }); }
  { const x = await pedir();
    await x.P.rota(req({ id: x.a.id, linha: 'Tirando o print' }, K1), '/pc/andamento', U);
    off += 30 * 60e3;   // PC caiu no meio do print (o agente voltou sem ela) → a tarefa é dada por perdida
    await poll(x.P, K1, { ids: [] });
    off -= 30 * 60e3;
    const t = await tar(x.P, x.a.id);
    conf('32AW PC caiu no print: a entrega fica na resposta e antesPrint sai', /^Pausei a campanha de teste/.test(t.resposta || '') && /reiniciou/.test(t.resposta || '') && t.antesPrint === undefined, { e: t.estado, r: t.resposta }); }
  // 4) AU: no máximo 2 botões por PC por hora; zera depois de 1 h; botão que não saiu não conta.
  { const P = await setup();
    for (let i = 1; i <= 6; i++) await T(P, { texto: 'copia as fotos ' + i + ' para a pasta nova', pc: L, tela: false });
    const outro = (await P.pcs()).find(p => p.apelido === G);
    let falha = new Set(), chamadas = 0; const saiu = [];
    P.podeMudarPc = async t => (t.estado === 'fila' ? { pc: outro, motivo: 'vaga' } : null);
    P.botaoOutroPc = async t => { chamadas++; if (falha.has(t.texto)) return null; saiu.push(t.texto); return { ok: true }; };
    const t0 = Date.now();
    falha = new Set(['copia as fotos 1 para a pasta nova']);
    await E.vigiar(P, t0);
    conf('32AW botão que não saiu não conta: saem 2 outros no mesmo minuto', saiu.length === 2 && !saiu.includes('copia as fotos 1 para a pasta nova') && chamadas === 3, { saiu, chamadas });
    await E.vigiar(P, t0 + 30 * 60e3);
    const n30 = saiu.length;
    await E.vigiar(P, t0 + 59 * 60e3);
    const n59 = saiu.length;
    await E.vigiar(P, t0 + 60 * 60e3 + 1000);
    conf('32AW 2 por hora: nada novo em 30 e 59 min; com 1 h a contagem zera e saem mais 2', n30 === 2 && n59 === 2 && saiu.length === 4, { n30, n59, saiu }); }
  // 5) AV: o tempo que o PC esperou ele largar o mouse não é trabalho: nem "lenta", nem LIMITE_REAL.
  { const x = await nova({ texto: 'No Canva, troque a capa do post de teste' });
    await x.P.rota(req({ id: x.a.id, linha: 'Aguardando o Leonardo largar o mouse' }, K1), '/pc/andamento', U);
    off += 40 * 60e3;
    await fim(x.P, x.a.id, 'feita', 'Troquei a capa. Print salvo em C:\\tarefas\\aw\\capa.png');
    off -= 40 * 60e3;
    const t = await tar(x.P, x.a.id);
    const dur = await x.P.duracoes();
    const lentas = (await x.P.problemas()).filter(p => p.tipo === 'lenta');
    const ev = (await x.P.problemas()).filter(p => p.tipo === 'espera_uso');
    conf('32AW espera por uso: não anota duração (LIMITE_REAL) nem "lenta"; o espera_uso segue anotado', t.estado === 'feita' && !!t.esperouUso && dur.length === 0 && lentas.length === 0 && ev.length === 1, { dur, lentas, ev: ev.length }); }
  { const x = await nova({ texto: 'No Canva, troque a capa do post de teste' });
    await x.P.rota(req({ id: x.a.id, linha: 'Abrindo o Canva' }, K1), '/pc/andamento', U);
    off += 40 * 60e3;
    await fim(x.P, x.a.id, 'feita', 'Troquei a capa. Print salvo em C:\\tarefas\\aw\\capa.png');
    off -= 40 * 60e3;
    conf('32AW sem espera por uso: a demorada segue anotada (duração e "lenta")', (await x.P.duracoes()).length === 1 && (await x.P.problemas()).some(p => p.tipo === 'lenta')); }
  conf('32AW AUTO segue ligado e PC_INSTRUCOES igual', AUTO.ligado === true && (await import('../src/pc.js')).PC_INSTRUCOES.length === 2554);
}
{ // 32AY (18/12) 3 estranhezas do painel: (A) pergunta de 25 h aberta e pergunta com dinheiro que encerrava;
  // (B) cronômetro somava o tempo na pergunta como espera da tela; (C) limite do editor ignorava as medições de vídeo
  const E = await import('../src/esteira.js');
  const { CRONO } = await import('../src/pc.js');
  const fimS = (P, k, id, estado, resposta, extra = {}) => P.rota(req({ id, estado, resposta, ...extra }, k), '/pc/resultado', U);
  const ir = ms => { off += ms - Date.now(); };
  const hora = h => { const n = Date.now(); let d = n - n % 3600e3; while (E.horaBRnum(d) !== h) d += 3600e3; return d; };
  const estadoDe = async (P, id) => (await P.tarefas()).find(x => x.id === id);
  // A1) a do painel: criada 23h50, pergunta 23h57, lembretes do regime antigo (15 min e 2 h), regime novo chega às 23h36
  // do dia seguinte (21 min antes das 24 h). Antes: às 24 h é madrugada → espera as 7 h e mais 1 h (aberta com 28 h).
  async function antiga(liga) {
    const P = novo(); const av = [];
    P.c.avisarCelular = async (texto, titulo) => { av.push({ titulo, texto, h: E.horaBRnum(Date.now()) }); };
    await ligar(P, K1, 'Leonardo', L);
    ir(hora(23) + 50 * 60e3);
    const a = await T(P, { texto: 'Ver como exportar os dados da loja', pc: L, tela: false, revisar: false });
    await poll(P, K1);
    ir(Date.now() + 7 * 60e3);
    await fimS(P, K1, a.id, 'pergunta', 'Como exporto? 1) CSV 2) Excel 3) Planilha', { sessao: 'sessao-32ay-0001' });
    const t0 = Date.now();
    E.VIGIA.PERG_ACORDADO = false;   // regime antigo
    for (const m of [16, 121]) { ir(t0 + m * 60e3); await E.vigiar(P, Date.now()); }
    E.VIGIA.PERG_ACORDADO = true; E.VIGIA.ENCERRA_ANTIGA = liga;
    av.length = 0;
    let em28 = null, fechou = null;
    for (let m = 23 * 60 + 40; m <= 33 * 60; m += 5) {
      ir(t0 + m * 60e3); await E.vigiar(P, Date.now());
      const t = await estadoDe(P, a.id);
      if (m >= 28 * 60 && !em28) em28 = t.estado;
      if (!fechou && t.estado === 'cancelada') fechou = { h: E.horaBRnum(Date.now()), horas: Math.round((Date.now() - t0) / 360e3) / 10 };
    }
    E.VIGIA.ENCERRA_ANTIGA = true;
    return { em28, fechou, enc: av.filter(x => /encerradas/i.test(x.titulo + '\n' + x.texto)) };   // Revisor BC: às 7 h vai dentro do bom dia
  }
  let x = await antiga(false);
  conf('32AY A (prova, ENCERRA_ANTIGA = false): a pergunta antiga segue aberta com 28 h e só fecha às 8 h', x.em28 === 'pergunta' && x.fechou && x.fechou.h === 8, x);
  x = await antiga(true);
  conf('32AY A antiga: encerra na primeira volta depois das 24 h (madrugada), sem esperar a manhã', x.em28 === 'cancelada' && x.fechou && x.fechou.horas <= 24.1, x);
  conf('32AY A antiga: o aviso de encerrada não toca de madrugada; sai uma vez às 7 h com a tarefa', x.enc.length === 1 && x.enc[0].h === 7 && /exportar os dados/.test(x.enc[0].texto), x.enc);
  // A2) pergunta com dinheiro (ou campanha/publicação): nunca encerra; depois das 24 h, no máximo 1 lembrete por dia, acordado
  async function guardada(pergunta, pedido, dias, guarda = true) {
    const P = novo(); const av = [];
    P.c.avisarCelular = async (texto, titulo) => { av.push({ titulo, texto, t: Date.now(), h: E.horaBRnum(Date.now()), dia: E.diaBR(Date.now()) }); };
    await ligar(P, K1, 'Leonardo', L);
    ir(hora(10));
    const a = await T(P, { texto: pedido, pc: L, tela: false, revisar: false });
    await poll(P, K1);
    await fimS(P, K1, a.id, 'pergunta', pergunta, { sessao: 'sessao-32ay-0002' });
    const t0 = Date.now(); av.length = 0;
    E.VIGIA.GUARDA = guarda;
    for (let m = 1; m <= dias * 24 * 4; m++) { ir(t0 + m * 15 * 60e3 + 1000); await E.vigiar(P, Date.now()); }
    E.VIGIA.GUARDA = true;
    const lem = av.filter(y => /esperando você|Bom dia|Último aviso|encerradas|dinheiro/.test(y.titulo) && y.t >= t0 + 24 * 3600e3 && y.texto.includes(pedido.slice(0, 20)) || (/^Bom dia/.test(y.titulo) && y.t >= t0 + 24 * 3600e3 && /P1/.test(y.texto)));
    const porDia = {}; lem.forEach(y => { porDia[y.dia] = (porDia[y.dia] || 0) + 1; });
    return { estado: (await estadoDe(P, a.id)).estado, porDia, horas: lem.map(y => y.h), ultimo: av.some(y => /Último aviso|encerradas/.test(y.titulo) || /último aviso/.test(y.texto)) };
  }
  x = await guardada('A campanha está ativa gastando R$ 30 por dia. Pauso? 1) Sim 2) Não', 'Conferir a campanha da Herbomel', 2, false);
  conf('32AY A (prova, GUARDA = false): a pergunta com dinheiro era encerrada sozinha', x.estado === 'cancelada', x);
  x = await guardada('A campanha está ativa gastando R$ 30 por dia. Pauso? 1) Sim 2) Não', 'Conferir a campanha da Herbomel', 4);
  conf('32AY A dinheiro: 4 dias depois segue aberta, sem "último aviso" nem "encerrada"', x.estado === 'pergunta' && !x.ultimo, x);
  conf('32AY A dinheiro: depois das 24 h no máximo 1 lembrete por dia, só de 7 h às 23 h', Object.keys(x.porDia).length >= 3 && Object.values(x.porDia).every(n => n === 1) && x.horas.every(h => h >= 7 && h < 23), x);
  x = await guardada('Posso publicar o post agora? 1) Sim 2) Não', 'Preparar o post do Instagram', 2);
  conf('32AY A publicação: também não encerra sozinha', x.estado === 'pergunta' && !x.ultimo, x);
  conf('32AY naoEncerra: loja/exportar não é guardada; anúncio ativo e gasto são', !E.naoEncerra({ texto: 'Ver como exportar os dados da loja', resposta: 'Como exporto? 1) CSV 2) Excel' }) &&
    E.naoEncerra({ texto: 'confere o anúncio', resposta: 'Está ativo. Pauso?' }) && E.naoEncerra({ texto: 'relatório', resposta: 'O gasto passou do limite. Sigo?' }), 0);
  // B) cronômetro: pergunta sem passo antes (e a de antes, sem pergDesde nem comecou) não entra na espera da tela
  async function crono(liga, antigaSemCampos = false) {
    CRONO.PERGUNTA_FORA = liga;
    const P = novo(); await ligar(P, K1, 'Leonardo', L);
    const a = await T(P, { texto: 'abre a loja e exporta os dados', pc: L, tela: true, revisar: false });
    await poll(P, K1);
    off += 2 * 60e3;
    await fimS(P, K1, a.id, 'pergunta', 'Como exporto? 1) CSV 2) Excel 3) PDF', { sessao: 'sessao-32ay-0003' });
    if (antigaSemCampos) { const l = await P.tarefas(); const t = l.find(y => y.id === a.id); delete t.pergDesde; delete t.comecou; await P.s.put('pcTarefas', l); }
    off += 7 * 3600e3;
    await F(P, 'responder_tarefa_pc', { id: a.id, texto: '1', esperar: false });
    await poll(P, K1);
    await P.rota(req({ id: a.id, linha: 'exportando' }, K1), '/pc/andamento', U);
    off += 20 * 60e3;
    await fimS(P, K1, a.id, 'feita', 'ok');
    CRONO.PERGUNTA_FORA = true;
    return { tempo: (await ver(P, a.id)).tempo, tela: ((await F(P, 'gasto_pc', {})).tempos.por_tipo.find(y => y.tipo === 'tela') || {}) };
  }
  x = await crono(false);
  conf('32AY B (prova, PERGUNTA_FORA = false): as 7 h na pergunta entram na espera da tela (e contam 2 vezes)', x.tempo.espera_min >= 420 && x.tempo.esperando_voce_min === 420 && x.tempo.trabalho_min === 0, x);
  x = await crono(true);
  conf('32AY B: espera da tela 0, trabalho 22 min, 7 h à parte em "esperando você"', x.tempo.espera_min === 0 && x.tempo.trabalho_min === 22 && x.tempo.esperando_voce_min === 420 && x.tela.espera_min === 0, x);
  x = await crono(true, true);
  conf('32AY B tarefa de antes (sem pergDesde nem comecou): a pergunta conta da última atualização e fica fora da espera', x.tempo.espera_min === 0 && x.tempo.esperando_voce_min === 420 && x.tempo.trabalho_min === 22, x);
  // C) limite real do editor: 6 medições de vídeo de ~48 min no PC do Leonardo → editor novo sai acima de 30 (teto 45)
  const P = await setup();
  const pcL = (await P.pcs()).find(p => p.apelido === L).id;
  const agora = Date.now();
  const med = (min, i, chave = 'video') => ({ quando: agora - (i + 1) * 3600e3, pc: pcL, chave, onde: 'vídeo/editor', seg: min * 60, tipo: 'video' });
  await P.s.put('pcDuracoes', [46, 47, 48, 48, 49, 50].map((m, i) => med(m, i)).concat([40, 40, 40].map((m, i) => med(m, i, 'tela'))));
  const lim = async r => (await estadoDe(P, r.id)).limite_min;
  E.LIMITE_REAL.VIDEO = false;
  let r = await T(P, { texto: 'edita o vídeo das abelhas', pc: L, onde: 'editor' });
  conf('32AY C (prova, VIDEO = false): editor com mediana 48 min medida ainda sai com 30', (await lim(r)) === 30, r);
  E.LIMITE_REAL.VIDEO = true;
  r = await T(P, { texto: 'edita o vídeo do própolis', pc: L, onde: 'editor' });
  conf('32AY C: editor novo sai com limite > 30 (p75 × 1,3 no teto de 45), motivo pelo histórico', (await lim(r)) === 45 && /pelo histórico/.test(r.limite_motivo || ''), r);
  r = await T(P, { texto: 'edita o vídeo do mel', pc: L, onde: 'editor', cliente: 'Herbomel' });
  conf('32AY C: com cliente (chave video:cliente) usa as medições de vídeo do mesmo PC', (await lim(r)) === 45, r);
  r = await T(P, { texto: 'edita o vídeo do mel', pc: G, onde: 'editor' });
  conf('32AY C: outro PC sem medição fica 30', (await lim(r)) === 30, r);
  r = await T(P, { texto: 'organiza as janelas abertas', pc: L, tela: true });
  conf('32AY C: tela sem lugar não usa o grupo "tela" (fica o do tipo)', (await lim(r)) === 15, r);
  conf('32AY C chaveLimite: lugar vale, vídeo vale, tela solta não', E.chaveLimite({ chave: 'meta:x', lugar: true }) === 'meta:x' && E.chaveLimite({ chave: 'video:x', lugar: false }) === 'video:x' && E.chaveLimite({ chave: 'tela', lugar: false }) === null, 0);
  off = 0;
}
{ // 33AX (18/12) tarefa do editor "o Leonardo está dormindo, não pergunte nada" bateu o limite 2x e ficou parada em "Continuo?"
  const { SEM_PERGUNTAR, pedeSemPerguntar, soContinuar, resumoProblemas } = await import('../src/esteira.js');
  const { AUTO, PC_INSTRUCOES } = await import('../src/pc.js');
  const S = 'sessao-ax-000001';
  const PERG = 'Acabou o tempo da tarefa (30 min). O que já fiz continua feito. Estava removendo o silêncio do vídeo. Continuo de onde parei? 1) Sim 2) Não';
  const fim = (P, id, resposta = PERG, extra = {}) => P.rota(req({ id, estado: 'pergunta', resposta, sessao: S, limite_tipo: true, ...extra }, K1), '/pc/resultado', U);
  const tarefa = async (P, id) => (await P.tarefas()).find(x => x.id === id);
  const itemDe = async (P, id) => ((await poll(P, K1, { ids: [] })).o.tarefas || []).find(i => i.id === id);
  async function nova(a) {
    const P = await setup(); const av = [];
    P.c.avisarCelular = async (texto, titulo) => { av.push(titulo + ': ' + texto); };
    const x = await T(P, { pc: L, tela: false, ...a });
    await poll(P, K1);
    return { P, a: x, av };
  }
  conf('33AX ligado por constante; frases com e sem acento', SEM_PERGUNTAR.ligado === true && pedeSemPerguntar('o Leonardo está dormindo, não pergunte nada') &&
    pedeSemPerguntar('nao pergunte') && pedeSemPerguntar('faça sem perguntar') && pedeSemPerguntar('Não me pergunte nada') && pedeSemPerguntar('ele esta dormindo') &&
    !pedeSemPerguntar('Edite o vídeo do mel e me pergunte se tiver dúvida'));
  conf('33AX só "Continuo? Sim/Não" passa; dinheiro, publicar, mensagem, outra escolha e outra pergunta não', soContinuar(PERG) &&
    soContinuar('Bati o limite. Continuo?\n1) Sim, continuo\n2) Não, paro aqui') && !soContinuar('Bati o limite. A campanha está gastando R$ 30 por dia. Continuo? 1) Sim 2) Não') &&
    !soContinuar('Bati o limite. Falta publicar o vídeo. Continuo? 1) Sim 2) Não') && !soContinuar('Bati o limite. Continuo e mando a mensagem ao cliente? 1) Sim 2) Não') &&
    !soContinuar('Bati o limite. Continuo? 1) Sim 2) Recomeçar do zero') && !soContinuar('Bati o limite. Onde salvo o vídeo? Continuo? 1) Sim 2) Não') &&
    !soContinuar('Bati o limite. Continuo e apago os brutos? 1) Sim 2) Não'));
  // O caso real: editor, "não pergunte", limite 4 vezes.
  { const x = await nova({ texto: 'TERMINAR 2 MELHORIAS no editor (o Leonardo está dormindo, não pergunte nada; teste tudo)', onde: 'editor' });
    const t0 = await tarefa(x.P, x.a.id);
    const r1 = (await fim(x.P, x.a.id)).o; const q1 = await itemDe(x.P, x.a.id);
    const r2 = (await fim(x.P, x.a.id)).o; const q2 = await itemDe(x.P, x.a.id); const t2 = await tarefa(x.P, x.a.id);
    const r3 = (await fim(x.P, x.a.id)).o; const q3 = await itemDe(x.P, x.a.id); const t3 = await tarefa(x.P, x.a.id);
    const n = x.av.length;
    const r4 = (await fim(x.P, x.a.id)).o; const q4 = await itemDe(x.P, x.a.id); const t4 = await tarefa(x.P, x.a.id);
    const v = await ver(x.P, x.a.id);
    conf('33AX pedido com "não pergunte" marca a tarefa (editor, 30 min)', t0.sem_perguntar === true && t0.pasta === 'editor' && t0.limite_min < 45, { s: t0.sem_perguntar, l: t0.limite_min });
    conf('33AX 1º limite: continua como sempre (uma vez)', r1.continuou && !r1.sem_perguntar && q1 && q1.tipo === 'continuar' && q1.sessao === S, { r1, q1 });
    conf('33AX 2º e 3º limite: continuam sozinhos sem virar pergunta, mesma sessão, contando no teto', r2.continuou && r2.sem_perguntar && r3.continuou && r3.sem_perguntar &&
      q2 && q2.tipo === 'continuar' && q3 && q3.tipo === 'continuar' && q3.sessao === S && t2.estado === 'fila' && t3.estado === 'fila' && t3.voltasAuto === 3 && t3.semPerguntar === 2 &&
      t3.progresso.some(l => /pedido diz para não perguntar: continuou sozinha \(volta 3 de 3\)/.test(l)), { r2, r3, e: t3.estado, n: t3.voltasAuto });
    conf('33AX nenhum aviso de pergunta enquanto continua sozinha', !x.av.slice(0, n).some(a => /pergunta/i.test(a)), x.av);
    conf('33AX 4º limite (teto AUTO.MAX): vira a pergunta normal com a nota do teto', AUTO.MAX === 3 && !r4.continuou && !q4 && t4.estado === 'pergunta' && t4.resposta === PERG &&
      t4.tetoAuto && t4.tetoAuto.barrou.includes('limite') && /Parei de tentar sozinho depois de 3 voltas/.test(x.av.at(-1) || ''), { r4, e: t4.estado, av: x.av.slice(n) });
    conf('33AX ver_tarefa_pc mostra quantas vezes continuou sem perguntar', v.sem_perguntar === 2 && v.voltas_auto === 3, { s: v.sem_perguntar, va: v.voltas_auto });
    const res = resumoProblemas((await x.P.s.get('pcProblemas')) || []);
    conf('33AX o que melhorar conta "continuaram sozinhas (pedido sem perguntar)"', res.some(y => y.tipo === 'sem_perguntar' && /continuaram sozinhas/.test(y.texto)), res); }
  // Pedido sem a frase: igual a hoje (1ª continua, 2ª pergunta).
  { const x = await nova({ texto: 'TERMINAR 2 MELHORIAS no editor e teste tudo', onde: 'editor' });
    const r1 = (await fim(x.P, x.a.id)).o; await itemDe(x.P, x.a.id);
    const r2 = (await fim(x.P, x.a.id)).o; const t = await tarefa(x.P, x.a.id);
    conf('33AX sem a frase: 1ª continua, 2ª vira pergunta (igual a antes)', !t.sem_perguntar && r1.continuou && !r2.continuou && t.estado === 'pergunta' && !t.semPerguntar, { r1, r2, e: t.estado }); }
  // Pergunta com dinheiro nunca é pulada, mesmo com "não pergunte".
  { const x = await nova({ texto: 'Termine o relatório do Meta (estou dormindo, não pergunte nada)' });
    await fim(x.P, x.a.id); await itemDe(x.P, x.a.id);
    const perg = 'Bati o limite. A campanha está ativa e gastando R$ 40 por dia. Continuo? 1) Sim 2) Não';
    const r2 = (await fim(x.P, x.a.id, perg)).o; const t = await tarefa(x.P, x.a.id);
    conf('33AX pergunta com dinheiro vai para ele mesmo com "não pergunte"', t.sem_perguntar && !r2.continuou && t.estado === 'pergunta' && t.resposta === perg && /pergunta/i.test(x.av.at(-1) || ''), { r2, e: t.estado });
    const y = await nova({ texto: 'Termine o vídeo do mel (não pergunte nada)', onde: 'editor' });
    await fim(y.P, y.a.id); await itemDe(y.P, y.a.id);
    const r3 = (await fim(y.P, y.a.id, 'Bati o limite. Continuo? 1) Sim 2) Recomeçar do zero')).o;
    conf('33AX escolha que não é só continuar/parar também vai para ele', !r3.continuou && (await tarefa(y.P, y.a.id)).estado === 'pergunta', r3); }
  // Campo sem_perguntar = true liga sem a frase; constante desligada volta ao de antes.
  { const x = await nova({ texto: 'Termine o vídeo do mel', onde: 'editor', sem_perguntar: true });
    await fim(x.P, x.a.id); await itemDe(x.P, x.a.id);
    const r2 = (await fim(x.P, x.a.id)).o;
    conf('33AX campo sem_perguntar = true: continua de novo sem a frase no pedido', r2.continuou && r2.sem_perguntar, r2); }
  { SEM_PERGUNTAR.ligado = false;
    const x = await nova({ texto: 'Termine o vídeo do mel (não pergunte nada)', onde: 'editor' });
    await fim(x.P, x.a.id); await itemDe(x.P, x.a.id);
    const r2 = (await fim(x.P, x.a.id)).o; const t = await tarefa(x.P, x.a.id);
    SEM_PERGUNTAR.ligado = true;
    conf('33AX desligado (SEM_PERGUNTAR.ligado = false): 2ª vira pergunta como antes', !r2.continuou && t.estado === 'pergunta' && !t.sem_perguntar, { r2, e: t.estado }); }
  conf('33AX PC_INSTRUCOES não cresceu', PC_INSTRUCOES.length === 2554, PC_INSTRUCOES.length);
}
{ // 32AZ (18/12) madrugada em silêncio: das 23 h às 7 h o aviso comum sai com prioridade 2 (fica na lista, não toca).
  // Tocam normal: pergunta/erro com dinheiro, tarefa urgente (pausar campanha), { urgente: true } e tarefa criada há menos
  // de 30 min (critério: t.criado; ele mandou e está acordado esperando). Desligar: SILENCIO.ligado = false.
  const E = await import('../src/esteira.js');
  const { PC_INSTRUCOES } = await import('../src/pc.js');
  const base = off;
  const irPara = hm => { let d = Date.now() - Date.now() % 60e3 + 60e3; while (E.horaMin(d) !== hm) d += 60e3; off += d - Date.now(); };
  const toca = a => ((a.extra && a.extra.prioridade) || 4) >= 3;
  const S = 'sessao-az-000001';
  const fim = (P, k, id, estado, resposta) => P.rota(req({ id, estado, resposta, sessao: S }, k), '/pc/resultado', U);
  async function noite(silencio = true) {
    E.SILENCIO.ligado = silencio;
    const P = await setup(); const av = [];
    P.c.avisarCelular = async (texto, titulo, extra) => { av.push({ texto: String(texto), titulo: String(titulo), extra: extra || null, em: Date.now() }); return { ok: true }; };
    irPara('00:30');
    const nv = (texto, pc = G, extra = {}) => T(P, { texto, pc, tela: false, revisar: false, sem_insistir: true, sem_retentar: true, ...extra });
    const pronta = await nv('Renomear as fotos da pasta Eventos pela data');
    const perg = await nv('Organizar as fotos de outubro em pastas');
    const din = await nv('Subir a campanha nova no gerenciador com o orçamento combinado', L);
    const urg = await nv('Pausar a campanha de teste no gerenciador', L);
    const erro = await nv('Baixar o relatório da semana e salvar na pasta Relatórios');
    await poll(P, K1); await poll(P, K2);
    irPara('01:50');
    const recente = await nv('Converter o vídeo da pasta Brutos para mp4', G, { origem: 'celular' });
    await poll(P, K2);
    irPara('02:00');
    const r = {};
    const um = async (nome, k, id, estado, resposta) => { const n = av.length; await fim(P, k, id, estado, resposta); r[nome] = av.slice(n).find(a => a.extra && a.extra.seq === 'pc-' + id) || null; };
    await um('pronta', K2, pronta.id, 'feita', 'Pronto: 40 fotos renomeadas pela data.');
    await um('perg', K2, perg.id, 'pergunta', 'Como nomeio as pastas? 1) Por data 2) Por evento');
    await um('din', K1, din.id, 'pergunta', 'A campanha vai gastar R$ 30 por dia. Posso publicar? 1) Sim 2) Não, deixa em rascunho');
    await um('urg', K1, urg.id, 'erro', 'Erro: o gerenciador não carregou a campanha.');
    await um('erro', K2, erro.id, 'erro', 'Erro: o site da loja não carregou o relatório.');
    await um('recente', K2, recente.id, 'feita', 'Pronto: vídeo convertido e salvo em Brutos/final.mp4.');
    const n = av.length; await P.avisar('Teste de aviso marcado urgente', 'Aviso urgente', { urgente: true }); r.marcado = av[n] || null;
    const noiteAv = av.slice();
    irPara('07:00');
    await P.vigiar();
    const bd = av.find(a => a.titulo === E.BOM_DIA.TITULO) || null;
    E.SILENCIO.ligado = true;
    return { P, av, r, noiteAv, bd, perg };
  }
  const x = await noite();
  const p = a => a ? ((a.extra && a.extra.prioridade) || 4) : null;
  console.log('  32AZ às 02:00: ' + Object.entries(x.r).map(([k, a]) => k + ' = p' + p(a)).join(', ') + '; tocam ' + x.noiteAv.filter(toca).length + ' de ' + x.noiteAv.length);
  conf('32AZ constante: ligado, das 23 às 7 h, prioridade 2, recente 30 min', E.SILENCIO.ligado === true && E.SILENCIO.de === 23 && E.SILENCIO.ate === 7 &&
    E.SILENCIO.PRIORIDADE === 2 && E.SILENCIO.RECENTE_MIN === 30 && E.deMadrugada(Date.parse('2026-12-18T05:00:00Z')) && E.deMadrugada(Date.parse('2026-12-18T02:00:00Z')) &&
    !E.deMadrugada(Date.parse('2026-12-18T10:00:00Z')) && !E.deMadrugada(Date.parse('2026-12-18T01:59:00Z')));
  conf('32AZ tarefa pronta comum de madrugada: sai calada (prioridade 2), com o seq da tarefa', x.r.pronta && x.r.pronta.extra.prioridade === 2 && /tarefa pronta/.test(x.r.pronta.titulo), x.r.pronta);
  conf('32AZ pergunta comum (sem dinheiro) de madrugada: calada', x.r.perg && x.r.perg.extra.prioridade === 2 && /^Pergunta do/.test(x.r.perg.titulo), x.r.perg);
  conf('32AZ erro comum de madrugada: calado', x.r.erro && x.r.erro.extra.prioridade === 2 && /tarefa com erro/.test(x.r.erro.titulo), x.r.erro);
  conf('32AZ pergunta com dinheiro de madrugada: toca (prioridade 4)', x.r.din && x.r.din.extra.prioridade === 4 && /^Dinheiro em jogo/.test(x.r.din.titulo), x.r.din);
  conf('32AZ erro de tarefa urgente (pausar campanha) de madrugada: toca (prioridade 4)', x.r.urg && x.r.urg.extra.prioridade === 4 && /tarefa com erro/.test(x.r.urg.titulo), x.r.urg);
  conf('32AZ tarefa mandada há 10 min (do celular) que acaba de madrugada: toca normal (prioridade 3)', x.r.recente && x.r.recente.extra.prioridade === 3, x.r.recente);
  conf('32AZ aviso marcado { urgente: true } de madrugada: toca (sem baixar a prioridade)', x.r.marcado && toca(x.r.marcado), x.r.marcado);
  conf('32AZ de madrugada tocam só os 4 (dinheiro, urgente, recente, marcado); os 3 comuns ficam na lista calados',
    x.noiteAv.filter(toca).length === 4 && x.noiteAv.filter(a => !toca(a)).length === 3, x.noiteAv.map(a => a.titulo + ' p' + p(a)));
  const pv = x.bd ? x.bd.texto : '';
  conf('32AZ o bom dia das 7 h toca e traz a pronta, o erro e a pergunta calada (o lembrete dela não se perde)', x.bd && toca(x.bd) &&
    /Prontas desde as 23 h: 2/.test(pv) && /Renomear as fotos/.test(pv) && /Com erro \(2\)/.test(pv) && /2 perguntas esperando você/.test(pv) && /Como nomeio as pastas\?/.test(pv), x.bd);
  const v = await ver(x.P, x.perg.id);
  conf('32AZ a pergunta calada segue aberta e na lista de perguntas_pc', v.estado === 'pergunta' && JSON.stringify(await F(x.P, 'perguntas_pc', {})).includes(x.perg.id), v.estado);
  // Durante o dia nada muda.
  { const P = await setup(); const av = [];
    P.c.avisarCelular = async (texto, titulo, extra) => { av.push({ titulo, extra }); return { ok: true }; };
    irPara('10:00');
    const a = await T(P, { texto: 'Renomear as fotos da pasta Eventos pela data', pc: G, tela: false, revisar: false });
    await poll(P, K2); irPara('11:00');
    await fim(P, K2, a.id, 'feita', 'Pronto: 40 fotos renomeadas pela data.');
    conf('32AZ de dia a tarefa pronta toca como antes (prioridade 3)', av.length === 1 && av[0].extra.prioridade === 3, av); }
  // PC que cai de madrugada: calado se nada urgente espera por ele; toca se tem tarefa urgente aberta.
  async function caiu(texto) {
    const P = await setup(); const av = [];
    P.c.avisarCelular = async (texto, titulo, extra) => { av.push({ titulo: String(titulo), extra: extra || null }); return { ok: true }; };
    irPara('00:30');
    await T(P, { texto, pc: G, tela: false, revisar: false }); await poll(P, K2);
    irPara('02:00'); await P.vigiar();
    return av.find(a => /parou de responder$/.test(a.titulo)) || null;
  }
  const c1 = await caiu('Comprimir as fotos da pasta Lote 1'), c2 = await caiu('Pausar a campanha de teste no gerenciador');
  conf('32AZ PC caiu de madrugada: calado sem tarefa urgente; toca com tarefa urgente na fila dele', c1 && c1.extra.prioridade === 2 && c2 && toca(c2), { c1, c2 });
  // Desligado = antes: tudo toca como era.
  const d = await noite(false);
  console.log('  32AZ desligado (SILENCIO.ligado = false): tocam ' + d.noiteAv.filter(toca).length + ' de ' + d.noiteAv.length);
  conf('32AZ SILENCIO.ligado = false: volta ao de antes (os 7 avisos tocam; pronta 3, pergunta 4, erro 4)', d.noiteAv.length === 7 && d.noiteAv.every(toca) &&
    p(d.r.pronta) === 3 && p(d.r.perg) === 4 && p(d.r.erro) === 4, d.noiteAv.map(a => a.titulo + ' p' + p(a)));
  conf('32AZ PC_INSTRUCOES não cresceu', PC_INSTRUCOES.length === 2554, PC_INSTRUCOES.length);
  off = base;
}
{ // 33BC (18/12) revisor BC de de2a71c (GUARDA/ENCERRA_ANTIGA), bf097c8 (SEM_PERGUNTAR) e 8907a48 (SILENCIO)
  const E = await import('../src/esteira.js');
  const { PC_INSTRUCOES } = await import('../src/pc.js');
  const base = off;
  const irPara = hm => { let d = Date.now() - Date.now() % 60e3 + 60e3; while (E.horaMin(d) !== hm) d += 60e3; off += d - Date.now(); };
  const pr = a => (a.extra && a.extra.prioridade) || 4;
  const fimB = (P, k, id, estado, resposta, sessao = 'sessao-bc-000001') => P.rota(req({ id, estado, resposta, sessao }, k), '/pc/resultado', U);
  const pega = P => { const av = []; P.c.avisarCelular = async (texto, titulo, extra) => { av.push({ texto: String(texto), titulo: String(titulo), extra: extra || null, h: E.horaMin(Date.now()), dia: E.diaBR(Date.now()), em: Date.now() }); return { ok: true }; }; return av; };
  // BC1/BC2: pergunta com dinheiro (texto real) e pergunta só de publicação; mandadas 00:30, pergunta às 02:00, vigia 3 dias.
  const REAL = 'A campanha não está pausada (status Ativa no gerenciador). Ela pode começar a gastar R$ 5 por dia. Quer que eu: 1) pause a campanha agora ou 2) deixe como está?';
  async function guardada(pedido, pergunta, dias = 3) {
    const P = await setup(); const av = pega(P);
    irPara('00:30');
    const a = await T(P, { texto: pedido, pc: L, tela: false, revisar: false });
    await poll(P, K1); irPara('02:00');
    await fimB(P, K1, a.id, 'pergunta', pergunta);
    const t0 = Date.now();
    for (let m = 1; m <= dias * 96; m++) { off += 15 * 60e3; await E.vigiar(P, Date.now()); }
    const bd = av.filter(x => x.titulo === E.BOM_DIA.TITULO).map(x => x.em);
    const de7 = av.filter(x => bd.includes(x.em));   // tudo o que saiu na mesma volta do bom dia
    const porDia = {}; de7.forEach(x => { porDia[x.dia] = (porDia[x.dia] || []).concat(x.titulo + ' p' + pr(x)); });
    const depois24 = av.filter(x => x.em >= t0 + 24 * 3600e3 && !/^Resumo dos PCs/.test(x.titulo));
    return { P, a, av, primeiro: av.find(x => x.extra && x.extra.seq === 'pc-' + a.id) || null, porDia, depois24, estado: (await P.tarefas()).find(x => x.id === a.id).estado };
  }
  conf('33BC detecção: texto real é GUARDA e dinheiro; R$, gastar, campanha, anúncio, orçamento e publicar entram', E.naoEncerra({ texto: 'Conferir a campanha da Herbomel', resposta: REAL }) && E.temDinheiro(REAL) &&
    ['custa R$ 10, sigo?', 'Posso gastar mais?', 'A campanha caiu. Refaço?', 'O anúncio foi reprovado. Subo de novo?', 'O orçamento acabou. Sigo?', 'Posso publicar agora?'].every(q => E.naoEncerra({ texto: 'x', resposta: q })));
  console.log('  33BC anotado: "pausar" sozinho, sem campanha/anúncio/gasto no texto ("Quer que eu pause?"), não é GUARDA: ' + !E.naoEncerra({ texto: 'x', resposta: 'Quer que eu pause?' }));
  let x = await guardada('Conferir a campanha da Herbomel', REAL);
  conf('33BC real de madrugada: o aviso da pergunta toca como dinheiro (prioridade 4, "Dinheiro em jogo")', x.primeiro && pr(x.primeiro) === 4 && /^Dinheiro em jogo/.test(x.primeiro.titulo), x.primeiro);
  conf('33BC real: 3 dias depois segue aberta (nunca encerra sozinha)', x.estado === 'pergunta' && !x.av.some(y => /encerrad|Último aviso/.test(y.titulo)), x.estado);
  conf('33BC real: na volta das 7 h de cada dia sai UM aviso só (o bom dia, prioridade 4), nada de lembrete separado', Object.keys(x.porDia).length === 3 &&
    Object.values(x.porDia).every(l => l.length === 1 && l[0] === E.BOM_DIA.TITULO + ' p4'), x.porDia);
  conf('33BC real: depois das 24 h só o bom dia lembra (1 por dia, nenhum calado)', x.depois24.length === 2 && x.depois24.every(y => y.titulo === E.BOM_DIA.TITULO && pr(y) === 4 && /P1/.test(y.texto)), x.depois24.map(y => y.dia + ' ' + y.h + ' ' + y.titulo));
  // BC2: pergunta só de publicação (GUARDA sem R$): o bom dia, que é o lembrete diário dela, vai com prioridade alta.
  E.VIGIA.GUARDA = false;
  x = await guardada('Preparar o post do Instagram', 'Posso publicar o post agora? 1) Sim 2) Não', 1);
  E.VIGIA.GUARDA = true;
  conf('33BC (prova, GUARDA = false): pergunta de publicação no bom dia das 7 h ia com prioridade 3', JSON.stringify(Object.values(x.porDia)) === JSON.stringify([[E.BOM_DIA.TITULO + ' p3']]), x.porDia);
  x = await guardada('Preparar o post do Instagram', 'Posso publicar o post agora? 1) Sim 2) Não');
  conf('33BC publicação: na volta das 7 h um aviso só por dia, o bom dia com prioridade 4', Object.keys(x.porDia).length === 3 && Object.values(x.porDia).every(l => l.length === 1 && l[0] === E.BOM_DIA.TITULO + ' p4') && x.estado === 'pergunta', x.porDia);
  // BC3: pergunta do regime antigo encerrada de madrugada + uma tarefa pronta de noite → às 7 h UM aviso (bom dia) com as duas.
  async function antiga(bomDia = true) {
    const P = await setup(); const av = pega(P);
    irPara('23:50');
    const a = await T(P, { texto: 'Ver como exportar os dados da loja', pc: L, tela: false, revisar: false });
    await poll(P, K1); off += 7 * 60e3;
    await fimB(P, K1, a.id, 'pergunta', 'Como exporto? 1) CSV 2) Excel', 'sessao-bc-000002');
    const t0 = Date.now();
    E.VIGIA.PERG_ACORDADO = false;
    for (const m of [16, 121]) { off += t0 + m * 60e3 - Date.now(); await E.vigiar(P, Date.now()); }
    E.VIGIA.PERG_ACORDADO = true; E.BOM_DIA.ligado = bomDia;
    off += t0 + 24 * 3600e3 + 60e3 - Date.now();
    const b = await T(P, { texto: 'Renomear as fotos da pasta Eventos', pc: G, tela: false, revisar: false });
    av.length = 0;
    for (let i = 0; i < 4 * 30; i++) { off += 15 * 60e3; await poll(P, K1); await poll(P, K2); if (i === 4) await fimB(P, K2, b.id, 'feita', 'Pronto: fotos renomeadas.', 'sessao-bc-000003'); await E.vigiar(P, Date.now()); }
    E.BOM_DIA.ligado = true;
    const t = (await P.tarefas()).find(y => y.id === a.id);
    return { av, de7: av.filter(y => y.h.startsWith('07:')), enc: av.filter(y => /encerradas/i.test(y.titulo + '\n' + y.texto)), t };
  }
  x = await antiga(false);
  conf('33BC (prova, BOM_DIA desligado): a encerrada de madrugada sai à parte às 7 h, uma vez', x.enc.length === 1 && x.enc[0].h.startsWith('07:') && /^Tarefas encerradas/.test(x.enc[0].titulo), x.enc.map(y => y.h + ' ' + y.titulo));
  x = await antiga(true);
  console.log('  33BC às 7 h: ' + x.de7.map(y => y.titulo + ' p' + pr(y)).join(', '));
  conf('33BC encerrada de madrugada: às 7 h sai UM aviso só, o bom dia, com a pronta e a encerrada (nada solto)', x.de7.length === 1 && x.de7[0].titulo === E.BOM_DIA.TITULO &&
    /Renomear as fotos/.test(x.de7[0].texto) && /Encerradas \(24 h sem resposta\):\n• Ver como exportar os dados da loja/.test(x.de7[0].texto) && /O que já foi feito continua feito/.test(x.de7[0].texto), x.de7);
  conf('33BC encerrada: aparece uma vez só (nem de madrugada, nem repetida depois)', x.enc.length === 1 && x.enc[0].h.startsWith('07:'), x.enc.map(y => y.h + ' ' + y.titulo));
  conf('33BC encerrada: a tarefa fica cancelada com o feito e a pergunta guardados', x.t.estado === 'cancelada' && /O que já tinha sido feito continua feito/.test(x.t.resposta) && /Como exporto\?/.test(x.t.resposta), x.t.resposta);
  // BC4: "mandou há pouco" de madrugada só conta se parece vir dele. Critério: sem origem, ou origem com celular/chat/
  // conversa/voz/carro/central/whats/leonardo; origem com rotina/automático/agendada/gatilho/canal/Duet/thread/melhoria
  // (sessão automática) ou de outro PC NÃO conta. urgente continua tocando sempre.
  async function recente(origem, extra = {}) {
    const P = await setup(); const av = pega(P);
    irPara('01:50');
    const a = await T(P, { texto: 'Converter o vídeo da pasta Brutos para mp4', pc: G, tela: false, revisar: false, ...(origem ? { origem } : {}), ...extra });
    await poll(P, K2); irPara('02:00');
    await fimB(P, K2, a.id, 'feita', 'Pronto: vídeo convertido.', 'sessao-bc-000004');
    const y = av.find(z => z.extra && z.extra.seq === 'pc-' + a.id);
    return y ? pr(y) : null;
  }
  const casos = { sem: await recente(null), celular: await recente('celular'), chat: await recente('chat principal'), rotina: await recente('canal estudos (rotina automática)'),
    duet: await recente('Duet - canal melhoria contínua'), outroPc: await recente('PC Gabriela'), urgAuto: await recente('rotina da madrugada', { urgente: true, tela: true }) };
  E.SILENCIO.RECENTE_SO_DELE = false;
  const antes = await recente('canal estudos (rotina automática)');
  E.SILENCIO.RECENTE_SO_DELE = true;
  conf('33BC (prova, RECENTE_SO_DELE = false): tarefa de rotina automática mandada há 10 min tocava de madrugada', antes === 3, antes);
  conf('33BC recente de madrugada: sem origem, celular e chat tocam (3); rotina, Duet/canal e outro PC ficam calados (2)', casos.sem === 3 && casos.celular === 3 && casos.chat === 3 &&
    casos.rotina === 2 && casos.duet === 2 && casos.outroPc === 2, casos);
  conf('33BC urgente de sessão automática continua tocando de madrugada', casos.urgAuto >= 3, casos.urgAuto);
  conf('33BC origemDele: critério escrito', E.origemDele({}) && E.origemDele({ origem: 'Celular' }) && E.origemDele({ origem: 'voz no carro' }) && !E.origemDele({ origem: 'gatilho agendado' }) &&
    !E.origemDele({ origem: 'thread do canal' }) && !E.origemDele({ origem: 'PC Gabriela' }));
  // BC5 (só anotado, sem mudança): a frase "está dormindo" sobre outra pessoa também liga o "não pergunte".
  console.log('  33BC anotado: "o cliente está dormindo, manda amanhã" liga SEM_PERGUNTAR: ' + E.pedeSemPerguntar('Prepare a resposta ao cliente (o cliente está dormindo, manda amanhã)'));
  conf('33BC PC_INSTRUCOES não cresceu', PC_INSTRUCOES.length === 2554, PC_INSTRUCOES.length);
  off = base;
}
{ // 33BB (18/12) revisor de 32AW: (1) volta automática que não chega ao PC não pode virar "Mande de novo" quando já havia
  // entrega feita (risco de repetir a ação); (2) a espera por ele largar o mouse (32AV) não é trabalho no cronômetro.
  const M = await import('../src/pc.js');
  const S = 'sessao-bb-000001';
  const LINHA = 'A conferência automática não chegou ao PC; a entrega acima é a de antes.';
  const fim = (P, id, estado, resposta, extra = {}) => P.rota(req({ id, estado, resposta, sessao: S, ...extra }, K1), '/pc/resultado', U);
  const tar = async (P, id) => (await P.tarefas()).find(x => x.id === id);
  async function nova(texto = 'No Meta, ative a campanha de teste', extraT = {}) {
    const P = await setup(); const av = [];
    P.c.avisarCelular = async (tx, titulo) => { av.push(titulo + ': ' + tx); return { ok: true }; };
    const a = await T(P, { texto, pc: L, tela: true, revisar: false, ...extraT });
    await poll(P, K1);
    return { P, a, av };
  }
  // O PC pega a volta e depois diz que não tem: o servidor reentrega 3 vezes e na 4ª desiste.
  const perder = async P => { await poll(P, K1, { ids: [] }); for (let i = 0; i < 4; i++) { off += 91e3; await poll(P, K1, { ids: [] }); } off -= 4 * 91e3; };
  const vencer = async P => { off += 6.1 * 3600e3; await poll(P, K1); off -= 6.1 * 3600e3; };
  const caiu = async (P, id) => { await poll(P, K1, { ids: [id] }); await P.rota(req({ id, linha: 'Conferindo de novo' }, K1), '/pc/andamento', U); off += 30 * 60e3; await poll(P, K1, { ids: [] }); off -= 30 * 60e3; };
  // 1a) conferir negativo que não chega ao PC
  { const x = await nova();
    const r = (await fim(x.P, x.a.id, 'feita', 'A conta de anúncios está restrita.')).o;
    await perder(x.P);
    const t = await tar(x.P, x.a.id), v = await ver(x.P, x.a.id);
    conf('33BB conferir não chegou ao PC (3 tentativas): fecha feita com a entrega de antes e a linha, sem "Mande de novo"', r.conferindo && t.estado === 'feita' &&
      t.resposta === 'A conta de anúncios está restrita.\n\n' + LINHA && !/Mande de novo/.test(v.resposta || '') && t.antesVolta === undefined, { r, e: t.estado, res: t.resposta }); }
  // 1b) insistir depois de uma "feita" que desistiu
  { const x = await nova();
    const r = (await fim(x.P, x.a.id, 'feita', 'Não consegui ativar a campanha de teste.')).o;
    await perder(x.P);
    const t = await tar(x.P, x.a.id);
    conf('33BB insistir não chegou ao PC: fecha feita com a entrega de antes', r.insistiu && t.estado === 'feita' && t.resposta.startsWith('Não consegui ativar a campanha de teste.') && t.resposta.endsWith(LINHA), { r, e: t.estado, res: t.resposta }); }
  // 1c) volta do print que não chega ao PC
  { const x = await nova('No Meta, pause a campanha de teste');
    const r = (await fim(x.P, x.a.id, 'feita', 'Pausei a campanha de teste e o conjunto B.')).o;
    await perder(x.P);
    const t = await tar(x.P, x.a.id);
    conf('33BB print não chegou ao PC: fecha feita com a entrega (antes ficava erro "Mande de novo")', r.pedindo_print && t.estado === 'feita' &&
      t.resposta === 'Pausei a campanha de teste e o conjunto B.\n\n' + LINHA && t.antesPrint === undefined, { r, e: t.estado, res: t.resposta }); }
  // 1d) volta sozinha ("aguardando") que não chega ao PC
  { const x = await nova('No Meta, suba o anúncio de teste');
    await fim(x.P, x.a.id, 'feita', 'Subi o anúncio com print salvo em C:\\tarefas\\bb\\anuncio.png; aguardando análise do Meta.');
    off += 11 * 60e3; const ids1 = await x.P.voltarAgora(); off -= 11 * 60e3;
    await perder(x.P);
    const t = await tar(x.P, x.a.id);
    conf('33BB volta "aguardando" não chegou ao PC: fecha feita com a entrega de antes, sem volta pendente', ids1.includes(x.a.id) && t.estado === 'feita' &&
      /^Subi o anúncio/.test(t.resposta) && t.resposta.endsWith(LINHA) && !t.voltar, { ids1, e: t.estado, res: t.resposta, v: t.voltar }); }
  // 1e) venceu guardada (PC desligado 6 h) no meio do conferir
  { const x = await nova();
    await fim(x.P, x.a.id, 'feita', 'A conta de anúncios está restrita.');
    await vencer(x.P);
    const t = await tar(x.P, x.a.id);
    conf('33BB conferir venceu guardado: fecha feita com a entrega de antes', t.estado === 'feita' && t.resposta === 'A conta de anúncios está restrita.\n\n' + LINHA, { e: t.estado, res: t.resposta }); }
  // 1f) PC caiu no meio do conferir: segue erro, mas a entrega de antes aparece
  { const x = await nova();
    await fim(x.P, x.a.id, 'feita', 'A conta de anúncios está restrita.');
    await caiu(x.P, x.a.id);
    const t = await tar(x.P, x.a.id);
    conf('33BB PC caiu no conferir: erro, com a entrega de antes na resposta', t.estado === 'erro' && /^A conta de anúncios está restrita\./.test(t.resposta) && /reiniciou/.test(t.resposta) && t.antesVolta === undefined, { e: t.estado, res: t.resposta }); }
  // 1g) sem entrega anterior (retentar depois de erro passageiro): continua erro como hoje
  { const x = await nova();
    const r = (await fim(x.P, x.a.id, 'erro', 'API Error: 529 Overloaded. Tente novamente.')).o;
    await perder(x.P);
    const t = await tar(x.P, x.a.id);
    conf('33BB retentar sem entrega anterior não chegou: segue erro "Mande de novo"', r.retentou && t.estado === 'erro' && /Mande de novo/.test(t.resposta) && !t.resposta.includes(LINHA), { r, e: t.estado, res: t.resposta }); }
  // 1h) a volta chegou e voltou normal: nada da linha nova; antesVolta sai
  { const x = await nova();
    await fim(x.P, x.a.id, 'feita', 'A conta de anúncios está restrita.');
    await poll(x.P, K1);
    await fim(x.P, x.a.id, 'feita', 'Conferi em 2 lugares: a conta está restrita (print salvo em C:\\tarefas\\bb\\conta.png).');
    const t = await tar(x.P, x.a.id);
    conf('33BB volta que chega: caminho normal, sem a linha e sem antesVolta guardado', t.estado === 'feita' && /^Conferi em 2 lugares/.test(t.resposta) && !t.resposta.includes(LINHA) && t.antesVolta === undefined, { e: t.estado, res: t.resposta }); }
  // 1i) desligado = antigo
  { M.VOLTA_PERDIDA.ligado = false;
    const x = await nova();
    await fim(x.P, x.a.id, 'feita', 'A conta de anúncios está restrita.');
    await perder(x.P);
    M.VOLTA_PERDIDA.ligado = true;
    const t = await tar(x.P, x.a.id);
    conf('33BB VOLTA_PERDIDA.ligado = false: igual a antes (erro "Mande de novo")', t.estado === 'erro' && /Mande de novo/.test(t.resposta), { e: t.estado, res: t.resposta }); }
  // 2) cronômetro: a espera por ele largar o mouse vai para a espera, não para o trabalho
  const tempo = async (fechar, uso = true) => {
    M.CRONO.USO_FORA = uso;
    const x = await nova('No Canva, troque a capa do post de teste');
    off += 60e3; await x.P.rota(req({ id: x.a.id, linha: 'Aguardando o Leonardo largar o mouse' }, K1), '/pc/andamento', U);
    off += 40 * 60e3;
    if (fechar) { await x.P.rota(req({ id: x.a.id, linha: 'Abrindo o Canva' }, K1), '/pc/andamento', U); off += 3 * 60e3; }
    await fim(x.P, x.a.id, 'feita', 'Troquei a capa. Print salvo em C:\\tarefas\\bb\\capa.png');
    off -= 41 * 60e3 + (fechar ? 3 * 60e3 : 0);
    M.CRONO.USO_FORA = true;
    const tempos = (await x.P.s.get('pcTempos')) || [];
    return { t: await tar(x.P, x.a.id), r: tempos.at(-1) };
  };
  { const { t, r } = await tempo(true);
    conf('33BB 40 min esperando ele largar o mouse: entram na espera (não no trabalho) do pcTempos', r && r.trabalho === 180 && r.espera === 60 + 2400 && r.uso === 2400 &&
      t.tempo.trabalho_min === 3 && t.tempo.esperando_uso_min === 40 && t.usoDesde === undefined, { r, tempo: t.tempo }); }
  { const { r } = await tempo(false);
    conf('33BB espera por uso até a entrega (sem linha depois): também fica fora do trabalho', r && r.trabalho === 0 && r.uso === 2400 && r.espera === 60 + 2400, r); }
  { const { r } = await tempo(true, false);
    conf('33BB CRONO.USO_FORA = false: igual a antes (os 40 min contam como trabalho)', r && r.trabalho === 2400 + 180 && !r.uso, r); }
  conf('33BB constantes ligadas e PC_INSTRUCOES igual', M.VOLTA_PERDIDA && M.VOLTA_PERDIDA.ligado === true && M.CRONO.USO_FORA === true && M.PC_INSTRUCOES.length === 2554, M.PC_INSTRUCOES.length);
}
{ // 33BA (18/12) tarefas do editor de madrugada SEM "não pergunte" paravam em "Continuo?" na 2ª vez no limite e ficavam horas
  const { SEM_PERGUNTAR, resumoProblemas } = await import('../src/esteira.js');
  const { AUTO, PC_INSTRUCOES } = await import('../src/pc.js');
  const S = 'sessao-ba-000001';
  const PERG = 'Acabou o tempo da tarefa (30 min). O que já fiz continua feito. Continuo de onde parei? 1) Sim 2) Não';
  const fim = (P, id, resposta = PERG) => P.rota(req({ id, estado: 'pergunta', resposta, sessao: S, limite_tipo: true }, K1), '/pc/resultado', U);
  const andar = (P, id, linha) => P.rota(req({ id, linha }, K1), '/pc/andamento', U);
  const tarefa = async (P, id) => (await P.tarefas()).find(x => x.id === id);
  const itemDe = async (P, id) => ((await poll(P, K1, { ids: [] })).o.tarefas || []).find(i => i.id === id);
  async function nova(a) {
    const P = await setup(); const av = [];
    P.c.avisarCelular = async (texto, titulo) => { av.push(titulo + ': ' + texto); };
    const x = await T(P, { pc: L, ...a });
    await poll(P, K1);
    return { P, a: x, av };
  }
  conf('33BA ligado por constante', SEM_PERGUNTAR.SEM_TELA === true && SEM_PERGUNTAR.ligado === true);
  // Editor sem a frase, com andamento novo a cada volta: continua sozinho até o teto.
  { const x = await nova({ texto: 'TERMINAR 2 MELHORIAS no editor e teste tudo', onde: 'editor' });
    const t0 = await tarefa(x.P, x.a.id);
    await andar(x.P, x.a.id, 'Lendo o código do corte');
    const r1 = (await fim(x.P, x.a.id)).o; await itemDe(x.P, x.a.id);
    await andar(x.P, x.a.id, 'Ajustei o corte de silêncio');
    const r2 = (await fim(x.P, x.a.id)).o; const q2 = await itemDe(x.P, x.a.id);
    await andar(x.P, x.a.id, 'Rodando os testes do editor');
    const r3 = (await fim(x.P, x.a.id)).o; const q3 = await itemDe(x.P, x.a.id); const t3 = await tarefa(x.P, x.a.id);
    const n = x.av.length;
    await andar(x.P, x.a.id, 'Testes 40 de 42');
    const r4 = (await fim(x.P, x.a.id)).o; const t4 = await tarefa(x.P, x.a.id);
    const v = await ver(x.P, x.a.id);
    conf('33BA editor sem a frase: tarefa sem tela e sem marca de "não pergunte"', t0.tela === false && !t0.sem_perguntar, { tela: t0.tela, s: t0.sem_perguntar });
    conf('33BA editor com progresso: 2º e 3º limite continuam sozinhos (mesma sessão, contando no teto)', r1.continuou && !r1.sem_tela && r2.continuou && r2.sem_tela && r3.continuou && r3.sem_tela &&
      q2 && q2.tipo === 'continuar' && q3 && q3.sessao === S && t3.voltasAuto === 3 && t3.semTelaSozinha === 2 &&
      t3.progresso.some(l => /sem tela e com andamento novo: continuou sozinha \(volta 3 de 3\)/.test(l)), { r1, r2, r3, n: t3.voltasAuto });
    conf('33BA nenhum aviso de pergunta enquanto continua sozinha', !x.av.slice(0, n).some(a => /pergunta/i.test(a)), x.av);
    conf('33BA 4º limite (teto AUTO.MAX): vira a pergunta normal com a nota do teto', AUTO.MAX === 3 && !r4.continuou && t4.estado === 'pergunta' && t4.resposta === PERG &&
      t4.tetoAuto && t4.tetoAuto.barrou.includes('limite'), { r4, e: t4.estado });
    conf('33BA ver_tarefa_pc mostra quantas vezes continuou sozinha sem tela', v.sem_tela_sozinha === 2 && v.voltas_auto === 3, v);
    const res = resumoProblemas((await x.P.s.get('pcProblemas')) || []);
    conf('33BA o que melhorar conta "continuaram sozinhas (sem tela...)"', res.some(y => y.tipo === 'sem_tela' && /continuaram sozinhas \(sem tela/.test(y.texto)), res); }
  // Editor sem progresso (nenhum andamento, ou só repetiu o mesmo, e a mesma resposta): vira pergunta como hoje.
  { const x = await nova({ texto: 'TERMINAR 2 MELHORIAS no editor e teste tudo', onde: 'editor' });
    const r1 = (await fim(x.P, x.a.id)).o; await itemDe(x.P, x.a.id);
    const r2 = (await fim(x.P, x.a.id)).o; const t = await tarefa(x.P, x.a.id);
    conf('33BA editor sem andamento: 2ª vira pergunta', r1.continuou && !r2.continuou && t.estado === 'pergunta' && !t.semTelaSozinha && /pergunta/i.test(x.av.at(-1) || ''), { r1, r2, e: t.estado }); }
  { const x = await nova({ texto: 'TERMINAR 2 MELHORIAS no editor e teste tudo', onde: 'editor' });
    await andar(x.P, x.a.id, 'Rodando os testes');
    const r1 = (await fim(x.P, x.a.id)).o; await itemDe(x.P, x.a.id);
    await andar(x.P, x.a.id, 'Rodando os testes'); await andar(x.P, x.a.id, 'rodando os testes ');
    const r2 = (await fim(x.P, x.a.id)).o; const t = await tarefa(x.P, x.a.id);
    conf('33BA editor que só repetiu o mesmo andamento: 2ª vira pergunta', r1.continuou && !r2.continuou && t.estado === 'pergunta', { r1, r2, e: t.estado }); }
  { const x = await nova({ texto: 'organiza os arquivos da pasta de brutos', tela: false });
    await fim(x.P, x.a.id); await itemDe(x.P, x.a.id);
    const r2 = (await fim(x.P, x.a.id, 'Acabou o tempo. Já organizei 120 de 300 arquivos. Continuo? 1) Sim 2) Não')).o;
    conf('33BA arquivos sem tela: resposta diferente da volta anterior conta como progresso', r2.continuou && r2.sem_tela, r2); }
  // Tarefa de tela sem a frase, mesmo com progresso: igual a hoje.
  { const x = await nova({ texto: 'organiza as janelas abertas no navegador', tela: true });
    await andar(x.P, x.a.id, 'Abrindo o navegador');
    const r1 = (await fim(x.P, x.a.id)).o; await itemDe(x.P, x.a.id);
    await andar(x.P, x.a.id, 'Fechei 3 abas repetidas');
    const r2 = (await fim(x.P, x.a.id)).o; const t = await tarefa(x.P, x.a.id);
    conf('33BA tarefa de tela sem a frase: 2ª vira pergunta como hoje', t.tela !== false && r1.continuou && !r2.continuou && t.estado === 'pergunta', { r1, r2, e: t.estado, tela: t.tela }); }
  // Pergunta com dinheiro (ou publicar) nunca é pulada, mesmo sem tela e com progresso.
  { const x = await nova({ texto: 'TERMINAR 2 MELHORIAS no editor e teste tudo', onde: 'editor' });
    await fim(x.P, x.a.id); await itemDe(x.P, x.a.id);
    await andar(x.P, x.a.id, 'Exportei o vídeo');
    const perg = 'Bati o limite. A campanha está ativa e gastando R$ 40 por dia. Continuo? 1) Sim 2) Não';
    const r2 = (await fim(x.P, x.a.id, perg)).o; const t = await tarefa(x.P, x.a.id);
    const x2 = await nova({ texto: 'TERMINAR 2 MELHORIAS no editor e teste tudo', onde: 'editor' });
    await fim(x2.P, x2.a.id); await itemDe(x2.P, x2.a.id); await andar(x2.P, x2.a.id, 'Exportei o vídeo');
    const r3 = (await fim(x2.P, x2.a.id, 'Bati o limite. Falta publicar o vídeo. Continuo? 1) Sim 2) Não')).o;
    conf('33BA pergunta com dinheiro ou publicar nunca pula (sem tela, com progresso)', !r2.continuou && t.estado === 'pergunta' && t.resposta === perg && !r3.continuou, { r2, r3, e: t.estado }); }
  // Desligado: volta ao de antes.
  { SEM_PERGUNTAR.SEM_TELA = false;
    const x = await nova({ texto: 'TERMINAR 2 MELHORIAS no editor e teste tudo', onde: 'editor' });
    await andar(x.P, x.a.id, 'Lendo o código');
    const r1 = (await fim(x.P, x.a.id)).o; await itemDe(x.P, x.a.id);
    await andar(x.P, x.a.id, 'Ajustei o corte');
    const r2 = (await fim(x.P, x.a.id, 'Acabou o tempo de novo. Continuo? 1) Sim 2) Não')).o; const t = await tarefa(x.P, x.a.id);
    SEM_PERGUNTAR.SEM_TELA = true;
    conf('33BA desligado (SEM_TELA = false): 2ª vira pergunta como antes', r1.continuou && !r2.continuou && t.estado === 'pergunta', { r1, r2, e: t.estado }); }
  conf('33BA PC_INSTRUCOES não cresceu', PC_INSTRUCOES.length === 2554, PC_INSTRUCOES.length);
  off = 0;
}
{ // 33BD (18/12, visto ao vivo) pergunta de 26 h sem dinheiro não fechava: o pedido dizia "não mudar, enviar, publicar" e
  // a pergunta falava em "gastaria crédito demais". Proibição e crédito do Claude não guardam a pergunta.
  const E = await import('../src/esteira.js');
  const viva = { texto: 'Loja da cliente, Chrome já logado (não abrir Edge, não apagar cookies). SÓ LEITURA: não mudar, enviar, publicar nada.',
    resposta: 'Não consegui exportar, e ler as 468 páginas gastaria crédito demais. Como prefere seguir? 1. Você exporta 2. Leio 20 páginas 3. Outra ideia' };
  conf('33BD pedido com "não publicar" + "gastaria crédito": fecha nas 24 h', !E.naoEncerra(viva), 0);
  conf('33BD campanha gastando R$ continua guardada', E.naoEncerra({ texto: 'Pôr o botão de ligar na campanha', resposta: 'A campanha não está pausada e pode gastar R$ 5 por dia. Pauso?' }), 0);
  conf('33BD pedido "publicar o post" (sem "não") continua guardado', E.naoEncerra({ texto: 'Preparar e publicar o post', resposta: 'Sigo? 1) Sim 2) Não' }), 0);
  conf('33BD "não gaste mais de R$ 50" ainda é guardada pela pergunta com anúncio', E.naoEncerra({ texto: 'Ajuste o anúncio, não gaste mais de R$ 50', resposta: 'O anúncio está ativo. Pauso?' }), 0);
  E.VIGIA.GUARDA_SO_PERGUNTA = false;
  conf('33BD desligado (GUARDA_SO_PERGUNTA = false): volta a guardar como antes', E.naoEncerra(viva), 0);
  E.VIGIA.GUARDA_SO_PERGUNTA = true;
}
{ // 33BH (18/12) revisor BH de 983341c (33BA sem tela), 5b6bafa (33BB volta perdida/cronômetro) e 4e2e898 (33BD pergunta guardada)
  const M = await import('../src/pc.js');
  const E = await import('../src/esteira.js');
  const S = 'sessao-bh-000001';
  const PERG = 'Acabou o tempo da tarefa (30 min). O que já fiz continua feito. Continuo de onde parei? 1) Sim 2) Não';
  const fim = (P, id, estado, resposta, extra = {}) => P.rota(req({ id, estado, resposta, sessao: S, ...extra }, K1), '/pc/resultado', U);
  const limite = (P, id) => fim(P, id, 'pergunta', PERG, { limite_tipo: true });
  const andar = (P, id, linha) => P.rota(req({ id, linha }, K1), '/pc/andamento', U);
  const tar = async (P, id) => (await P.tarefas()).find(x => x.id === id);
  const mexer = async (P, id, f) => { const l = await P.tarefas(); f(l.find(x => x.id === id)); await P.gravarTarefas(l); };
  async function nova(a) {
    const P = await setup(); const av = [];
    P.c.avisarCelular = async (texto, titulo) => { av.push(titulo + ': ' + texto); return { ok: true }; };
    const x = await T(P, { pc: L, revisar: false, ...a });
    await poll(P, K1);
    return { P, a: x, av };
  }
  // 1) 33BA: linhas que só esperam (números/palavras diferentes) não são andamento novo.
  { const x = await nova({ texto: 'TERMINAR 2 MELHORIAS no editor e teste tudo', onde: 'editor' });
    await andar(x.P, x.a.id, 'Lendo o código do corte');
    const r1 = (await limite(x.P, x.a.id)).o; await poll(x.P, K1, { ids: [] });
    for (const l of ['Rodando no computador: Wait for battery', 'Rodando no computador: Wait more for battery result', 'Keep waiting', 'Check progress', 'Aguardando o render (45%)', 'Esperando o teste 3'])
      await andar(x.P, x.a.id, l);
    const r2 = (await limite(x.P, x.a.id)).o; const t = await tar(x.P, x.a.id);
    conf('33BH sem tela que só esperou (wait/keep waiting/aguardando): não é progresso, vira pergunta', r1.continuou && !r2.continuou && t.estado === 'pergunta' && !t.semTelaSozinha, { r2, e: t.estado, novos: t.novos }); }
  { const x = await nova({ texto: 'TERMINAR 2 MELHORIAS no editor e teste tudo', onde: 'editor' });
    await andar(x.P, x.a.id, 'Lendo o código do corte');
    await limite(x.P, x.a.id); await poll(x.P, K1, { ids: [] });
    await andar(x.P, x.a.id, 'Keep waiting'); await andar(x.P, x.a.id, 'Ajustei o corte de silêncio');
    const r2 = (await limite(x.P, x.a.id)).o; const t = await tar(x.P, x.a.id);
    conf('33BH sem tela com um passo de verdade entre as esperas: continua sozinha', r2.continuou && r2.sem_tela && (t.vistos || []).length <= 200, r2); }
  // 2) 33BB: várias linhas de espera seguidas contam o intervalo uma vez só.
  { const x = await nova({ texto: 'No Canva, troque a capa do post de teste', tela: true });
    off += 60e3; await andar(x.P, x.a.id, 'Aguardando o Leonardo largar o mouse');
    off += 10 * 60e3; await andar(x.P, x.a.id, 'Aguardando o Leonardo largar o mouse (2)');
    off += 10 * 60e3; await andar(x.P, x.a.id, 'Aguardando o Leonardo largar o mouse (3)');
    off += 10 * 60e3; await andar(x.P, x.a.id, 'Abrindo o Canva');
    off += 2 * 60e3; await fim(x.P, x.a.id, 'feita', 'Troquei a capa. Print salvo em C:\\tarefas\\bh\\capa.png');
    off -= 33 * 60e3;
    const r = ((await x.P.s.get('pcTempos')) || []).at(-1);
    conf('33BH 3 linhas de espera seguidas: 30 min de espera por uso, contados uma vez', r && r.uso === 1800 && r.trabalho === 120, r); }
  // 3) 33BB: pausa sozinha ou cancelamento DELE no meio de uma volta de conferir/insistir: a entrega de antes volta.
  const conferindo = async (texto = 'A conta de anúncios está restrita.') => {
    const x = await nova({ texto: 'No Meta, ative a campanha de teste', tela: true });
    const r = (await fim(x.P, x.a.id, 'feita', texto)).o;
    await poll(x.P, K1);
    return { ...x, r };
  };
  { const x = await conferindo();
    await mexer(x.P, x.a.id, t => { t.pausada = Date.now(); });
    await fim(x.P, x.a.id, 'cancelada', 'Conferindo de novo…');
    const t = await tar(x.P, x.a.id), v = await ver(x.P, x.a.id);
    conf('33BH pausa sozinha no conferir: fecha feita com a entrega de antes (não vira "Continuo?") e antesVolta sai', x.r.conferindo && t.estado === 'feita' &&
      /^A conta de anúncios está restrita\./.test(t.resposta) && /conferência automática parou/.test(t.resposta) && !t.pausada && t.antesVolta === undefined &&
      /^A conta/.test(v.resposta || ''), { e: t.estado, r: t.resposta }); }
  { const x = await conferindo('Não consegui ativar a campanha de teste.');
    await F(x.P, 'cancelar_tarefa_pc', { id: x.a.id });
    await fim(x.P, x.a.id, 'cancelada', 'Parei.');
    const t = await tar(x.P, x.a.id);
    conf('33BH cancelada por ele no insistir: segue cancelada, a entrega de antes aparece e antesVolta sai', x.r.insistiu && t.estado === 'cancelada' &&
      /^Não consegui ativar a campanha de teste\./.test(t.resposta) && t.antesVolta === undefined, { r: t.resposta }); }
  { M.VOLTA_PERDIDA.ligado = false;
    const x = await conferindo();
    await mexer(x.P, x.a.id, t => { t.pausada = Date.now(); });
    await fim(x.P, x.a.id, 'cancelada', 'Conferindo de novo…');
    M.VOLTA_PERDIDA.ligado = true;
    const t = await tar(x.P, x.a.id);
    conf('33BH VOLTA_PERDIDA.ligado = false: pausa no conferir vira "Continuo?" como antes', t.estado === 'pergunta' && /Pausei sozinha/.test(t.resposta), { e: t.estado }); }
  // 4) 33BD: "não ..." no pedido não apaga dinheiro nem campanha ativa/gastando.
  conf('33BH "Não esqueça de pausar a campanha que está gastando R$ 30": continua guardada', E.naoEncerra({ texto: 'Não esqueça de pausar a campanha que está gastando R$ 30', resposta: 'Sigo? 1) Sim 2) Não' }), 0);
  conf('33BH "não deixe o anúncio ativo": continua guardada', E.naoEncerra({ texto: 'Ajuste o texto e não deixe o anúncio ativo', resposta: 'Sigo? 1) Sim 2) Não' }), 0);
  conf('33BH proibição de publicar/enviar ainda some (caso ao vivo fecha)', !E.naoEncerra({ texto: 'Leia a loja. SÓ LEITURA: não mudar, enviar, publicar nada.', resposta: 'Leio 20 páginas? 1) Sim 2) Não' }), 0);
  { const lig = E.soEspera('Keep waiting') && E.soEspera('Rodando no computador: Wait for battery') && !E.soEspera('Testes passaram como esperado') && !E.soEspera('Ajustei o corte');
    E.SEM_PERGUNTAR.ESPERA_NAO_CONTA = false; const desl = !E.soEspera('Keep waiting'); E.SEM_PERGUNTAR.ESPERA_NAO_CONTA = true;
    conf('33BH soEspera: só linha de espera; desligar = ESPERA_NAO_CONTA false', lig && desl, { lig, desl }); }
  conf('33BH PC_INSTRUCOES igual', M.PC_INSTRUCOES.length === 2554, M.PC_INSTRUCOES.length);
  off = 0;
}
{ // 33BG (painel ao vivo: "disco C: com 0,00 GB livres", vídeo que não abre): o servidor lê o espaço livre do disco nas
  // linhas de andamento e nas respostas, guarda por PC, avisa 1 vez a cada 6 h abaixo de 3 GB e põe uma linha na tarefa de vídeo.
  const E = await import('../src/esteira.js');
  const { DISCO, lerDisco } = E;
  const casos = [['disco C: com 0,00 GB livres', 0], ['O disco tem 6 GB livres', 6], ['1,6 GB livres', 1.6], ['Check free space on C:', null], ['disco cheio', 0],
    ['disco C: cheio', 0], ['sem espaço em disco', 0], ['Error: no space left on device', 0], ['There is not enough space on the disk.', 0],
    ['O Google Drive tem 2 GB livres', null], ['o disco não está cheio', null], ['C: 0,5 GB livres, D: 200 GB livres', 0.5],
    ['O disco tinha 1 GB livres, agora tem 20 GB livres', 20], ['Free: 512 MB', 0.5], ['Rodando 3 de 10 vídeos', null], ['Memória RAM: 2 GB livres', null]];
  DISCO.SO_COM_CONTEXTO = false;   // 33BP: esta lista é a do leitor antigo (número solto contava)
  const errados = casos.filter(([t, v]) => lerDisco(t) !== v).map(([t, v]) => [t, v, lerDisco(t)]);
  DISCO.SO_COM_CONTEXTO = true;
  conf('33BG lê as frases de disco (e ignora nuvem, RAM, "não está cheio" e "Check free space")', !errados.length, errados);
  conf('33BG a própria linha repetida pelo PC não conta como leitura nova', lerDisco(E.linhaDisco(1).trim()) === null, 0);
  const P = await setup(); const av = [];
  P.c.avisarCelular = async (t, ti, ex) => { av.push({ t, ti, ex }); };
  const tar = async id => (await P.tarefas()).find(x => x.id === id);
  const a = await T(P, { texto: 'organiza a pasta de brutos', tela: false, pc: L });
  await poll(P, K1);
  await P.rota(req({ id: a.id, linha: 'Verificando: disco C: com 0,00 GB livres' }, K1), '/pc/andamento', U);
  const d1 = await P.discoDe('pc1');
  conf('33BG andamento "0,00 GB livres": guarda por PC (gb e hora)', d1 && d1.gb === 0 && Date.now() - d1.em < 5000, d1);
  conf('33BG um aviso ao celular com o texto certo', av.length === 1 && av[0].t === 'PC do Leonardo com o disco quase cheio (0 GB livres). Tarefas de vídeo podem falhar.' && av[0].ex && av[0].ex.prioridade === 3, av);
  await P.rota(req({ id: a.id, linha: 'Agora o disco C: tem 1,6 GB livres' }, K1), '/pc/andamento', U);
  conf('33BG segundo valor baixo em menos de 6 h: guarda, sem novo aviso', (await P.discoDe('pc1')).gb === 1.6 && av.length === 1, av.length);
  const es = await F(P, 'estado_pc', {});
  const eL = es.pcs.find(x => x.apelido === L), eG = es.pcs.find(x => x.apelido === G);
  conf('33BG estado_pc traz disco do PC (baixo) e null no outro', eL.disco && eL.disco.gb_livres === 1.6 && eL.disco.baixo === true && eG.disco === null, { eL: eL.disco, eG: eG.disco });
  const mel = E.resumoProblemas(await P.problemas());
  conf('33BG "o que melhorar" mostra o disco do PC do Leonardo', mel.some(y => y.tipo === 'disco_cheio' && /no PC do Leonardo pegaram o disco quase cheio/.test(y.texto)), mel);
  const html = E.painelHtml(await E.dadosPainel(P));
  conf('33BG painel mostra o disco na linha do PC (laranja quando baixo)', /disco <b class="al">1,6 GB livres<\/b>/.test(html), 0);
  // Tarefa nova de vídeo/editor para o PC com disco baixo: uma linha curta no pedido.
  const v = await T(P, { texto: 'Editar o vídeo novo da cliente no editor', onde: 'editor', pc: L });
  const tv = await tar(v.id);
  const linha = '\n\nAntes de começar: o disco tinha 1,6 GB livres; libere espaço só movendo arquivos temporários seus para a Lixeira (nunca apague arquivos do Leonardo).';
  conf('33BG tarefa de vídeo nova: a linha do disco vai no extra e no pedido', tv.extra && tv.extra.endsWith(linha) && (tv.extra.match(/Antes de começar/g) || []).length === 1 && P.itemNova(tv).texto.includes(linha), tv.extra);
  const n = await T(P, { texto: 'organiza a pasta de notas fiscais', tela: false, pc: L });
  conf('33BG tarefa que não é de vídeo: sem a linha', !/Antes de começar: o disco/.test((await tar(n.id)).extra || ''), (await tar(n.id)).extra);
  const g = await T(P, { texto: 'Editar o vídeo novo no editor', onde: 'editor', pc: G });
  conf('33BG outro PC (sem leitura de disco): sem a linha', !/o disco tinha/.test((await tar(g.id)).extra || ''), 0);
  // Outro PC: resposta com espaço bom → guarda, sem aviso.
  await poll(P, K2);
  await P.rota(req({ id: g.id, estado: 'feita', resposta: 'Feito. O disco tem 6 GB livres.' }, K2), '/pc/resultado', U);
  conf('33BG resposta "6 GB livres" no PC Gabriela: guarda 6, sem aviso', (await P.discoDe('pc2')).gb === 6 && av.filter(x => /disco quase cheio/.test(x.t)).length === 1, { d: await P.discoDe('pc2'), av });
  // Pergunta com disco cheio: lida também.
  await poll(P, K1);
  await P.rota(req({ id: n.id, estado: 'pergunta', resposta: 'There is not enough space on the disk. Movo os temporários? 1) Sim 2) Não' }, K1), '/pc/resultado', U);
  conf('33BG pergunta com "not enough space" conta como 0 GB', (await P.discoDe('pc1')).gb === 0 && av.filter(x => /disco quase cheio/.test(x.t)).length === 1, await P.discoDe('pc1'));
  // Mais de 2 h depois: a leitura é velha, a tarefa de vídeo vai sem a linha.
  off += 2 * 3600e3 + 60e3;
  const v2 = await T(P, { texto: 'Editar outro vídeo no editor', onde: 'editor', pc: L });
  conf('33BG leitura com mais de 2 h: tarefa de vídeo sem a linha', !/o disco tinha/.test((await tar(v2.id)).extra || ''), (await tar(v2.id)).extra);
  // Campo disco_gb (futuro) em /pc/registrar e /pc/andamento; texto no campo é ignorado.
  await P.rota(req({ chave: K1, nome: 'Leonardo', disco_gb: 50 }), '/pc/registrar', U);
  const d50 = await P.discoDe('pc1');
  await P.rota(req({ id: a.id, linha: 'passo x', disco_gb: 'muito' }, K1), '/pc/andamento', U);
  const dx = await P.discoDe('pc1');
  await P.rota(req({ id: a.id, linha: 'passo y', disco_gb: 2.5 }, K1), '/pc/andamento', U);
  conf('33BG disco_gb número em registrar e andamento; texto ignorado', d50.gb === 50 && dx.gb === 50 && (await P.discoDe('pc1')).gb === 2.5, { d50, dx });
  conf('33BG ainda dentro das 6 h: sem segundo aviso', av.filter(x => /disco quase cheio/.test(x.t)).length === 1, av.length);
  off += 4 * 3600e3;
  await P.rota(req({ id: a.id, linha: 'Disco C: 0,8 GB livres' }, K1), '/pc/andamento', U);
  conf('33BG passou 6 h: avisa de novo', av.filter(x => /disco quase cheio/.test(x.t)).length === 2 && /\(0,8 GB livres\)/.test(av.at(-1).t), av.at(-1));
  // Mudou de PC: a linha do disco do PC antigo sai.
  const tm = { extra: 'X' + linha };
  conf('33BG tirarLinhaDisco tira só a linha do disco', E.tirarLinhaDisco(tm.extra) === 'X', E.tirarLinhaDisco(tm.extra));
  off = 0;
  // Madrugada: o aviso vai calado (prioridade 2).
  { const Q = await setup(); const av2 = [];
    Q.c.avisarCelular = async (t, ti, ex) => { av2.push({ t, ti, ex }); };
    off = 17 * 3600e3;   // 03 h de Brasília
    const b = await T(Q, { texto: 'organiza a pasta', tela: false, pc: G });
    await poll(Q, K2);
    await Q.rota(req({ id: b.id, linha: 'sem espaço em disco' }, K2), '/pc/andamento', U);
    const x = av2.find(y => /disco quase cheio/.test(y.t));
    conf('33BG de madrugada o aviso do disco vai calado', x && x.ex && x.ex.prioridade === 2 && /^PC Gabriela com o disco/.test(x.t), av2);
    off = 0; }
  // Desligado: não lê, não guarda, não avisa, não põe linha.
  { DISCO.ligado = false;
    const Q = await setup(); const av2 = [];
    Q.c.avisarCelular = async (t, ti, ex) => { av2.push({ t, ti, ex }); };
    const b = await T(Q, { texto: 'organiza a pasta', tela: false, pc: L });
    await poll(Q, K1);
    await Q.rota(req({ id: b.id, linha: 'disco C: com 0,00 GB livres', disco_gb: 0 }, K1), '/pc/andamento', U);
    const vv = await T(Q, { texto: 'Editar o vídeo no editor', onde: 'editor', pc: L });
    const es2 = await F(Q, 'estado_pc', {});
    DISCO.ligado = true;
    conf('33BG desligado (DISCO.ligado = false): nada guardado, sem aviso, sem linha', (await Q.s.get('pcDisco:pc1')) === undefined && !av2.some(y => /disco/.test(y.t)) &&
      !/o disco tinha/.test(((await Q.tarefas()).find(x => x.id === vv.id).extra) || '') && es2.pcs.every(p => !('disco' in p)), av2); }
  const { PC_INSTRUCOES: PI } = await import('../src/pc.js');
  conf('33BG PC_INSTRUCOES não cresceu', PI.length === 2554, PI.length);
}
{ // 33BI (18/12, visto ao vivo) "PC do Marco" (de outra pessoa, não principal) fora do ar desde ontem no painel: PC que não é
  // dele nunca toca o celular do Leonardo por cair/voltar, nunca entra no botão "Mandar p/ outro PC" e no painel vira uma linha só.
  const E = await import('../src/esteira.js');
  const { PC_INSTRUCOES } = await import('../src/pc.js');
  const M = 'PC do Marco', K4 = 'd'.repeat(40);
  const ORIG = 'https://painel-teste.exemplo.workers.dev';
  const pl = (P, k, body = {}) => P.rota({ ...req(body, k), url: ORIG + '/pc/pedidos', method: 'POST' }, '/pc/pedidos', U);
  async function tres() {
    const P = novo(); const av = [];
    P.c.avisarCelular = async (texto, titulo, opcoes) => { av.push({ texto, titulo, opcoes, em: Date.now() }); return { ok: true }; };
    await ligar(P, K1, 'Leonardo', L); await ligar(P, K2, 'DESKTOP-UU83OER', G); await ligar(P, K4, 'DESKTOP-MARCO', M);
    const id = ap => ((async () => (await P.pcs()).find(p => p.apelido === ap).id))();
    return { P, av, pcL: await id(L), pcG: await id(G), pcM: await id(M) };
  }
  const doMarco = av => av.filter(a => /Marco/.test(a.titulo + '\n' + a.texto));
  const base = off;
  conf('33BI ligado por constante; só PC do Leonardo e PC Gabriela (e o principal) contam como dele', E.PC_DONO.ligado === true &&
    E.pcDele({ apelido: L }) && E.pcDele({ apelido: G }) && E.pcDele({ apelido: 'Outro', principal: true }) && !E.pcDele({ apelido: M }) &&
    !E.pcDele({ apelido: L, dele: false }) && E.pcDele({ apelido: M, dele: true }), 0);
  // 1) PC do Marco com tarefa na fila, fora do ar 26 h (passa pelas 22 h e pelo bom dia das 7 h), e depois pisca (volta e cai).
  { const { P, av, pcM } = await tres();
    await pl(P, K4, { ids: [], livres: 3 });
    await T(P, { texto: 'Organize a pasta de fotos', pc: M, tela: false });
    await T(P, { texto: 'Liste os arquivos da pasta Downloads', pc: L, tela: false });
    for (let m = 0; m < 26 * 12; m++) { off += 5 * 60e3; await pl(P, K1, { ids: [], livres: 3 }); await pl(P, K2, { ids: [], livres: 3 }); await P.vigiar(); }
    conf('33BI PC do Marco fora do ar 26 h com tarefa na fila: nenhum aviso no celular do Leonardo', doMarco(av).length === 0, doMarco(av).map(a => a.titulo));
    conf('33BI o resumo das 22 h e o bom dia saíram e não citam o PC do Marco', av.some(a => a.titulo === 'Resumo dos PCs hoje') && av.filter(a => /^Bom dia|^Resumo/.test(a.titulo)).every(a => !/Marco/.test(a.texto)), av.map(a => a.titulo));
    const antes = av.length;
    off += 60e3; await pl(P, K4, { ids: [], livres: 3 }); await P.vigiar();
    off += 10 * 60e3; await P.vigiar();
    conf('33BI o PC do Marco pisca (volta e cai de novo): nada toca', doMarco(av.slice(antes)).length === 0, av.slice(antes).map(a => a.titulo));
    const d = await E.dadosPainel(P);
    const pm = d.pcs.find(p => p.nome === M);
    conf('33BI painel: o PC do Marco continua aparecendo', !!pm && pm.online === false, pm);
    off = base;
  }
  // 1b) o PC do Leonardo (dele) fora do ar 26 h com tarefa: 1 aviso só (igual a antes).
  { const { P, av } = await tres();
    await T(P, { texto: 'Liste os arquivos da pasta Downloads', pc: L, tela: false });
    for (let m = 0; m < 26 * 12; m++) { off += 5 * 60e3; await pl(P, K2, { ids: [], livres: 3 }); await P.vigiar(); }
    const caiu = av.filter(a => a.titulo === L + ' parou de responder' || (a.titulo === 'Mandar para o outro PC?' && /fora do ar/.test(a.texto)));
    conf('33BI PC do Leonardo fora do ar 26 h: no máximo 1 aviso de que caiu (sem repetir)', caiu.length === 1, av.map(a => a.titulo));
    conf('33BI o botão do PC do Leonardo fora do ar oferece o PC Gabriela, nunca o do Marco', caiu.every(a => !/Marco/.test(a.texto)), caiu.map(a => a.texto));
    off = base;
  }
  // 2) PC do Leonardo fora do ar, PC Gabriela fora do ar, PC do Marco ligado e livre: sem botão (nunca vai para o PC de outra pessoa).
  { const { P, av, pcL } = await tres();
    const a = await T(P, { texto: 'Renomeie os arquivos da pasta X', pc: L, tela: false });
    for (let m = 0; m < 10; m++) { off += 60e3; await pl(P, K4, { ids: [], livres: 5 }); await P.vigiar(); }
    const bt = av.filter(x => x.titulo === 'Mandar para o outro PC?');
    const t = (await P.tarefas()).find(x => x.id === a.id);
    conf('33BI só o PC do Marco livre: nenhum botão "Mandar p/ outro PC" e a tarefa fica no PC do Leonardo', bt.length === 0 && t.pc === pcL && !(await P.podeMudarPc(t, await P.tarefas())), bt.map(x => x.texto));
    conf('33BI o "parou de responder" do PC do Leonardo sai (ele é dele)', av.filter(x => x.titulo === L + ' parou de responder').length === 1, av.map(x => x.titulo));
    off = base;
  }
  // 2b) tarefa no PC do Marco fora do ar: sem botão para trazer ao PC do Leonardo/Gabriela (não toca o celular dele).
  { const { P, av } = await tres();
    await pl(P, K4, { ids: [], livres: 3 });
    const a = await T(P, { texto: 'Renomeie os arquivos da pasta Y', pc: M, tela: false });
    for (let m = 0; m < 10; m++) { off += 60e3; await pl(P, K1, { ids: [], livres: 5 }); await pl(P, K2, { ids: [], livres: 5 }); await P.vigiar(); }
    conf('33BI tarefa no PC do Marco fora do ar: sem botão e sem aviso', av.length === 0 && !(await P.podeMudarPc((await P.tarefas()).find(x => x.id === a.id), await P.tarefas())), av.map(x => x.titulo));
    off = base;
  }
  // 2b2) tarefa rodando no PC do Marco e ele cai: sem "Tarefa sem passo novo" no celular nem "travou" no o que melhorar.
  { const { P, av } = await tres();
    const a = await T(P, { texto: 'Organize a pasta de fotos', pc: M, tela: false });
    await pl(P, K4, { ids: [], livres: 3 }); await and(P, K4, a.id);
    for (let m = 0; m < 40; m++) { off += 60e3; await pl(P, K1, { ids: [], livres: 3 }); await P.vigiar(); }
    conf('33BI tarefa rodando no PC do Marco que caiu: nenhum aviso e nada no o que melhorar', av.length === 0 && (await P.problemas()).length === 0, av.map(x => x.titulo));
    off = base;
  }
  { const P = await tres().then(x => x.P);
    conf('33BI escolha sem pc (um PC só pedido vazio, sem exigir) vai ao principal, nunca ao PC do Marco', (await P.escolher('')).pc.apelido === L && !!(await T(P, { texto: 'x', tela: false })).erro, 0);
  }
  // 2c) PC cheio: o aviso não lista as vagas do PC do Marco.
  { const { P, av } = await tres();
    const a = await T(P, { texto: 'Renomeie os arquivos da pasta Z', pc: L, tela: false });
    await pl(P, K1, { ids: [], rodando: 10, livres: 0 });
    for (let m = 0; m < 16; m++) { off += 60e3; await pl(P, K1, { ids: [a.id], rodando: 10, livres: 0 }); await pl(P, K4, { ids: [], livres: 5 }); await P.vigiar(); }
    const c = av.filter(x => / cheio$/.test(x.titulo));
    conf('33BI PC cheio: aviso sai e não cita as vagas do PC do Marco', c.length === 1 && !/Marco/.test(c[0].texto) && av.every(x => x.titulo !== 'Mandar para o outro PC?'), av.map(x => x.titulo + ': ' + x.texto));
    off = base;
  }
  // 3) painel e "o que melhorar": PC do Marco fora do ar há 1 dia vira uma linha só (sem cartão); problemas dele não entram.
  { const { P, pcM } = await tres();
    await pl(P, K4, { ids: [], livres: 3 });
    off += 26 * 3600e3;
    await pl(P, K1, { ids: [], livres: 3 });
    const ag = Date.now();
    await P.s.put('pcProblemas', [0, 1, 2].map(i => ({ quando: ag - 60e3, pc: pcM, tipo: 'travou', chave: 'tela', id: 'm' + i })));
    const d = await E.dadosPainel(P);
    const pm = d.pcs.find(p => p.nome === M);
    const html = E.painelHtml(d);
    conf('33BI painel: PC do Marco fora do ar há 26 h marcado como de outra pessoa e longe', pm && pm.alheio === true && pm.longe === true && d.pcs.find(p => p.nome === L).alheio === false, pm);
    conf('33BI painel: uma linha só para ele (sem rodando/fila e sem cartão de detalhes)', (html.match(/PC do Marco/g) || []).length === 1 && /PC do Marco<\/b> <span class="st">fora do ar há 26 h/.test(html), (html.match(/.{80}PC do Marco.{80}/g) || []));
    conf('33BI o que melhorar: problemas do PC do Marco não entram (painel e gasto_pc)', d.melhorar.length === 0 && !/travam/.test(html), d.melhorar);
    const est = await F(P, 'estado_pc', {});
    conf('33BI estado_pc marca o PC do Marco como de outra pessoa', est.pcs.find(p => p.apelido === M).de_outra_pessoa === true && !('de_outra_pessoa' in est.pcs.find(p => p.apelido === L)), est.pcs.map(p => [p.apelido, p.de_outra_pessoa]));
    const aj = await F(P, 'ajustar_pc', { pc: M, dele: true });
    conf('33BI ajustar_pc dele = true: passa a contar como dele', aj.ok && E.pcDele((await P.pcs()).find(p => p.apelido === M)), aj);
    off = base;
  }
  // Desligado: volta ao de antes (o PC do Marco avisa ao cair e entra no botão).
  { E.PC_DONO.ligado = false;
    const { P, av } = await tres();
    await T(P, { texto: 'Renomeie os arquivos da pasta X', pc: L, tela: false });
    for (let m = 0; m < 10; m++) { off += 60e3; await pl(P, K4, { ids: [], livres: 5 }); await P.vigiar(); }
    E.PC_DONO.ligado = true;
    conf('33BI PC_DONO.ligado = false: como antes (botão oferece o PC do Marco)', av.some(x => x.titulo === 'Mandar para o outro PC?' && /O PC do Marco está livre/.test(x.texto)), av.map(x => x.titulo));
    off = base;
  }
  conf('33BI PC_INSTRUCOES não cresceu', PC_INSTRUCOES.length === 2554, PC_INSTRUCOES.length);
}
{ // 33BJ (18/12, visto ao vivo) pedido "SÓ LEITURA" de relatório com colunas "Total gasto" e "total R$" segurava a pergunta
  const E = await import('../src/esteira.js');
  const rel = { texto: 'Loja da cliente. SÓ LEITURA/EXPORTAÇÃO: não mudar nada. Planilha: Nome | Total gasto | Grupo. Resumo por grupo (quantos e total R$).',
    resposta: 'Não consegui exportar, e ler 468 páginas gastaria crédito demais. Como prefere seguir? 1. Você exporta 2. Leio 20 páginas 3. Outra ideia' };
  conf('33BJ relatório só leitura: a pergunta sem dinheiro fecha nas 24 h', !E.naoEncerra(rel), 0);
  conf('33BJ só leitura mas a pergunta fala de campanha gastando R$: segue guardada', E.naoEncerra({ texto: rel.texto, resposta: 'Vi que a campanha está ativa gastando R$ 30 por dia. Pauso?' }), 0);
  conf('33BJ sem "só leitura": R$ no pedido segue guardando como antes', E.naoEncerra({ texto: 'Ajustar orçamento para R$ 40', resposta: 'Sigo? 1) Sim 2) Não' }), 0);
  E.VIGIA.SO_LEITURA_PERGUNTA = false;
  conf('33BJ desligado (SO_LEITURA_PERGUNTA = false): volta a guardar', E.naoEncerra(rel), 0);
  E.VIGIA.SO_LEITURA_PERGUNTA = true;
}
{ // 33BL (revisor BL da rodada 14): disco (frases que davam aviso falso, milhar, linha velha), PC de outra pessoa
  // (as tarefas dele seguem, cartão com tarefa ativa) e pergunta só leitura que pede para pausar/ativar.
  const E = await import('../src/esteira.js');
  const { PC_INSTRUCOES } = await import('../src/pc.js');
  const falsos = ['a planilha tem 2 GB', 'baixei 1,5 GB', 'o vídeo final ficou com 2,3 GB', 'RAM 8 GB', 'o Drive tem 1 GB livre', 'a placa tem 6 GB',
    'Preciso de 2 GB livres para exportar', 'o export precisa de 5 GB disponíveis', 'o vídeo tem 2 GB; deixe 1 GB livre', 'libere 3 GB livres'];
  const ruins = falsos.filter(f => E.lerDisco(f) !== null).map(f => [f, E.lerDisco(f)]);
  conf('33BL frases sem espaço livre do disco (tamanho, RAM, Drive, placa, quanto precisa) não contam', !ruins.length, ruins);
  const certos = [['disco C: com 0,00 GB livres', 0], ['O disco tem 4,31 GB livres', 4.31], ['C: 1.6 GB free', 1.6], ['disco cheio', 0], ['Error: no space left on device', 0],
    ['There is not enough space on the disk.', 0], ['2.048 MB livres no disco', 2], ['disco C: 1.024 GB livres', 1024], ['C: drive has 1,2 GB free', 1.2],
    ['Deixei 30 GB livres no disco', 30], ['liberei 20 GB, agora o disco C: tem 50 GB livres', 50]];
  const errs = certos.filter(([f, v]) => E.lerDisco(f) !== v).map(([f, v]) => [f, v, E.lerDisco(f)]);
  conf('33BL disco: vírgula, ponto e milhar lidos certo; "deixei"/"liberei" contam', !errs.length, errs);
  // Linha do disco: vai 1 vez na tarefa de vídeo; continuação não repete; disco voltou a ter espaço → sai antes de entregar.
  { const P = await setup();
    const a = await T(P, { texto: 'Abra o navegador e confira a página da loja', tela: true, pc: L });
    await poll(P, K1); await and(P, K1, a.id);
    await P.rota(req({ id: a.id, linha: 'disco C: com 1,0 GB livres' }, K1), '/pc/andamento', U);
    const v = await T(P, { texto: 'Editar o vídeo novo da cliente no CapCut', tela: true, pc: L });
    const tv = (await P.tarefas()).find(x => x.id === v.id);
    conf('33BL vídeo esperando a tela: a linha do disco entra 1 vez', tv.aguardando && (tv.extra.match(/o disco tinha/g) || []).length === 1, tv.extra);
    conf('33BL continuação não leva a linha do disco', !/o disco tinha/.test(P.itemContinuar(tv, 'Continue.').texto), 0);
    await P.rota(req({ id: a.id, linha: 'Limpei: disco C: com 80 GB livres' }, K1), '/pc/andamento', U);
    await P.rota(req({ id: a.id, estado: 'feita', resposta: 'ok' }, K1), '/pc/resultado', U);
    const it = (await poll(P, K1, { ids: [] })).o.tarefas.find(x => x.id === v.id);
    conf('33BL disco voltou a ter espaço: a tarefa sai sem a linha velha', it && it.texto.includes('CapCut') && !/o disco tinha/.test(it.texto), it && it.texto.slice(-200));
  }
  // PC de outra pessoa: as tarefas dele seguem normais; com tarefa ativa o cartão aparece mesmo fora do ar há muito.
  { const P = await setup(); const M = 'PC do Marco', K4 = 'd'.repeat(40);
    await ligar(P, K4, 'DESKTOP-MARCO', M);
    const a = await T(P, { texto: 'Organize a pasta de fotos', pc: M, tela: false });
    const r1 = await poll(P, K4, { ids: [], livres: 3 });
    await and(P, K4, a.id);
    await P.rota(req({ id: a.id, estado: 'pergunta', resposta: 'Apago os duplicados? 1) Sim 2) Não' }, K4), '/pc/resultado', U);
    const pg = await F(P, 'perguntas_pc', {});
    const rr = await F(P, 'responder_tarefa_pc', { id: a.id, texto: '1' });
    const r2 = await poll(P, K4, { ids: [], livres: 3 });
    await and(P, K4, a.id);
    await P.rota(req({ id: a.id, estado: 'feita', resposta: 'Feito.' }, K4), '/pc/resultado', U);
    conf('33BI/33BL PC do Marco: recebe a tarefa, pergunta entra no perguntas_pc, resposta volta e fecha feita',
      ids(r1).includes('nova:' + a.id) && pg.perguntas.some(x => x.id === a.id) && !rr.erro && r2.o.tarefas.some(x => x.id === a.id) && (await ver(P, a.id)).estado === 'feita', { r1: ids(r1), rr, r2: ids(r2) });
    const b = await T(P, { texto: 'Renomeie fotos da viagem', pc: M, tela: false });
    await poll(P, K4, { ids: [], livres: 3 }); await and(P, K4, b.id);
    const base = off; off += 7 * 3600e3; await poll(P, K1, {});
    let d = await E.dadosPainel(P), pm = d.pcs.find(p => p.nome === M), html = E.painelHtml(d);
    conf('33BL PC do Marco fora do ar 7 h com tarefa rodando: cartão com a tarefa (não vira linha só)', pm.alheio && !pm.longe && pm.arquivos.some(x => x.id === b.id) && /<h2><span class="bola off"><\/span>PC do Marco/.test(html), pm);
    await P.rota(req({ id: b.id, estado: 'feita', resposta: 'ok' }, K4), '/pc/resultado', U);
    off += 60e3; await poll(P, K1, {});
    d = await E.dadosPainel(P); pm = d.pcs.find(p => p.nome === M);
    conf('33BL sem tarefa ativa: volta a ser linha só', pm.longe === true, pm);
    off = base;
  }
  // Fumaça do painel: disco baixo, PC alheio longe e PC alheio com tarefa; nada de "undefined"/"NaN" e nome escapado.
  { const P = await setup(); const M = 'PC <Marco>&', K4 = 'd'.repeat(40), K5 = 'e'.repeat(40);
    await ligar(P, K4, 'DESKTOP-MARCO', M); await ligar(P, K5, 'DESKTOP-ANA', 'PC da Ana');
    const a = await T(P, { texto: 'Organize <fotos> & "vídeos"', pc: 'PC da Ana', tela: false });
    await poll(P, K5, { ids: [], livres: 3 }); await and(P, K5, a.id);
    await poll(P, K4, { ids: [], livres: 3 });
    const b = await T(P, { texto: 'Liste a pasta', pc: L, tela: false });
    await poll(P, K1); await P.rota(req({ id: b.id, linha: 'disco C: com 0,4 GB livres' }, K1), '/pc/andamento', U);
    const base = off; off += 8 * 3600e3; await poll(P, K1, {}); await P.rota(req({ id: b.id, linha: 'disco C: com 0,4 GB livres' }, K1), '/pc/andamento', U);
    const d = await E.dadosPainel(P), html = E.painelHtml(d);
    const pM = d.pcs.find(p => /Marco/.test(p.nome)), pA = d.pcs.find(p => p.nome === 'PC da Ana');
    conf('33BL fumaça do painel: sem "undefined"/"NaN", nome escapado, disco baixo, alheio longe e alheio com tarefa',
      !/undefined|NaN/.test(html) && !/<Marco>/.test(html) && /PC &lt;Marco&gt;&amp;/.test(html) && /disco <b class="al">0,4 GB livres/.test(html) &&
      pM.longe === true && pA.alheio && !pA.longe && /Organize &lt;fotos&gt;/.test(html), { und: (html.match(/.{60}(undefined|NaN).{20}/g) || []), pM, pA });
    off = base;
  }
  // Pergunta de pedido só leitura que pede para pausar/ativar/desligar algo do anúncio: segue guardada (só ele fecha).
  const tx = 'Conta da cliente no Meta. SÓ LEITURA: não mudar nada. Relatório de gasto.';
  const guard = ['Achei o anúncio ativo. Pauso?', 'Quer que eu desative o conjunto 2?', 'Ativo o adset parado?', 'Vi o boost ligado. Desligo?'];
  const sol = guard.filter(r => !E.naoEncerra({ texto: tx, resposta: r }));
  conf('33BL só leitura: pergunta de pausar/ativar/desligar conjunto, adset, boost ou anúncio segue guardada', !sol.length, sol);
  conf('33BL só leitura: pergunta sem ação de anúncio ainda fecha', !E.naoEncerra({ texto: tx, resposta: 'Como prefere seguir? 1) Você exporta 2) Leio 20 páginas' }) &&
    !E.naoEncerra({ texto: tx, resposta: 'A planilha ficou ativa no Drive. Ligo para você?' }), 0);
  E.VIGIA.SO_LEITURA_PERGUNTA = false;
  conf('33BL desligado (SO_LEITURA_PERGUNTA = false): guarda como antes', E.naoEncerra({ texto: tx, resposta: 'Desativo o conjunto 2?' }), 0);
  E.VIGIA.SO_LEITURA_PERGUNTA = true;
  conf('33BL PC_INSTRUCOES não cresceu', PC_INSTRUCOES.length === 2554, PC_INSTRUCOES.length);
}
{ // 33BK (18/12, visto ao vivo) editor: limite "costuma levar ≈ 48 min" x previsão "levam ~37 min"; estado_pc 30 x pergunta "(45 min)"
  const E = await import('../src/esteira.js');
  const { PC_INSTRUCOES } = await import('../src/pc.js');
  const base = off;
  const estadoDe = async (P, id) => (await P.tarefas()).find(x => x.id === id);
  const numMotivo = m => Number((/costuma levar ≈ (\d+) min/.exec(m || '') || [])[1]);
  const numPrev = m => Number((/levam ~(\d+) min/.exec(m || '') || [])[1]);
  // A) 6 medições de vídeo (mediana 48) e 3 tarefas do editor que levaram 37 min do pedido à resposta
  async function prevEditor() {
    const P = await setup();
    const pcL = (await P.pcs()).find(p => p.apelido === L).id;
    const agora = Date.now();
    await P.s.put('pcDuracoes', [46, 47, 48, 48, 49, 50].map((m, i) => ({ quando: agora - (i + 1) * 3600e3, pc: pcL, chave: 'video', onde: 'vídeo/editor', seg: m * 60, tipo: 'video' })));
    const l = await P.tarefas();
    for (let i = 0; i < 3; i++) l.push({ id: 'bk0' + i, pc: pcL, texto: 'edita vídeo ' + i, pasta: 'editor', tela: false, estado: 'feita', criado: agora - (5 - i) * 3600e3, atualizado: agora - (5 - i) * 3600e3 + 37 * 60e3, progresso: [] });
    await P.gravarTarefas(l);
    const r = await T(P, { texto: 'edita o vídeo das abelhas', pc: L, onde: 'editor' });
    await poll(P, K1, { ids: [] });
    const v = await ver(P, r.id);
    const est = (await F(P, 'estado_pc', {})).tarefas_em_andamento.find(x => x.id === r.id);
    return { r, v, est };
  }
  E.LIMITE_REAL.PREVISAO = false;
  let x = await prevEditor();
  conf('33BK A (prova, PREVISAO = false): motivo diz 48 e a previsão diz 37 (dois números)', numMotivo(x.v.limite_motivo) === 48 && numPrev(x.v.previsao) === 37, x.v);
  E.LIMITE_REAL.PREVISAO = true;
  x = await prevEditor();
  conf('33BK A: previsão usa o mesmo número do limite (48) e diz de onde vem', numMotivo(x.v.limite_motivo) === 48 && numPrev(x.v.previsao) === 48 && /medido neste PC/.test(x.v.previsao), x.v);
  conf('33BK A: estado_pc mostra o mesmo (limite 45, 48 no motivo e na previsão)', x.est && x.est.limite_min === 45 && numMotivo(x.est.limite_motivo) === 48 && numPrev(x.est.previsao) === 48, x.est);
  conf('33BK A: costumaReal = o número do motivo do limiteReal', E.costumaReal({ lista: [{ quando: Date.now() - 1, pc: 'p', chave: 'video:x', seg: 600 }, { quando: Date.now() - 1, pc: 'p', chave: 'video', seg: 1200 }, { quando: Date.now() - 1, pc: 'p', chave: 'video', seg: 1800 }], pc: 'p', chave: 'video' }) === 20, 0);
  // sem medição: previsão antiga, dizendo de onde vem
  { const P = await setup();
    const pcG = (await P.pcs()).find(p => p.apelido === G).id; const agora = Date.now();
    const l = await P.tarefas();
    for (let i = 0; i < 3; i++) l.push({ id: 'bkg' + i, pc: pcG, texto: 'v' + i, pasta: 'editor', tela: false, estado: 'feita', criado: agora - (5 - i) * 3600e3, atualizado: agora - (5 - i) * 3600e3 + 37 * 60e3, progresso: [] });
    await P.gravarTarefas(l);
    const r = await T(P, { texto: 'edita o vídeo do mel', pc: G, onde: 'editor' });
    await poll(P, K2, { ids: [] });
    const v = await ver(P, r.id);
    conf('33BK A sem medição: previsão antiga (37), dizendo que é do pedido à resposta', numPrev(v.previsao) === 37 && /do pedido à resposta/.test(v.previsao), v);
  }
  // B) continuação sozinha manda 45 ao PC: estado_pc, ver_tarefa_pc, painel e a pergunta do PC com o mesmo N
  const S = 'sessao-bk-000001';
  async function contEditor() {
    const P = await setup();
    const r = await T(P, { texto: 'edita o vídeo da própolis', pc: L, onde: 'editor' });
    const it0 = ((await poll(P, K1, { ids: [] })).o.tarefas || []).find(i => i.id === r.id);
    await P.rota(req({ id: r.id, estado: 'pergunta', resposta: 'Acabou o tempo da tarefa (' + it0.limite_min + ' min). O que já fiz continua feito. Continuo de onde parei? 1) Sim 2) Não', sessao: S, limite_tipo: true }, K1), '/pc/resultado', U);
    const it1 = ((await poll(P, K1, { ids: [] })).o.tarefas || []).find(i => i.id === r.id);
    const vRod = await ver(P, r.id);
    const pnl = (await E.dadosPainel(P)).pcs.find(p => p.nome === L);
    const naPainel = (pnl.arquivos || []).find(y => y.id === r.id);
    const html = E.painelHtml(await E.dadosPainel(P));
    // o PC para de novo com a pergunta que usa o limite que recebeu
    const perg = 'Acabou o tempo da tarefa (' + it1.limite_min + ' min). Qual corte uso? 1) Curto 2) Longo';
    await P.rota(req({ id: r.id, estado: 'pergunta', resposta: perg, sessao: S }, K1), '/pc/resultado', U);
    const est = (await F(P, 'estado_pc', {})).tarefas_em_andamento.find(y => y.id === r.id);
    const vp = await ver(P, r.id);
    await F(P, 'responder_tarefa_pc', { id: r.id, texto: '1' });
    const it2 = ((await poll(P, K1, { ids: [] })).o.tarefas || []).find(i => i.id === r.id);
    return { r, it0, it1, it2, vRod, naPainel, html, est, vp, t: await estadoDe(P, r.id) };
  }
  E.LIMITE_REAL.CONTINUACAO = false;
  x = await contEditor();
  conf('33BK B (prova, CONTINUACAO = false): o PC recebeu 45 mas o estado_pc mostra 30', x.it0.limite_min === 30 && x.it1.limite_min === 45 && x.est.limite_min === 30 && /\(45 min\)/.test(x.est.pergunta), { it1: x.it1 && x.it1.limite_min, est: x.est });
  E.LIMITE_REAL.CONTINUACAO = true;
  x = await contEditor();
  const N = x.it1 && x.it1.limite_min;
  conf('33BK B: o PC recebe 45 na continuação sozinha', x.it0.limite_min === 30 && N === 45, [x.it0, x.it1]);
  conf('33BK B: ver_tarefa_pc (rodando) mostra 45 com o motivo', x.vRod.limite_min === 45 && /bateu 30 min e continuou sozinha até 45 min/.test(x.vRod.limite_motivo), x.vRod);
  conf('33BK B: painel mostra 45', x.naPainel && x.naPainel.limite_min === 45 && /limite 45 min/.test(x.html), x.naPainel);
  conf('33BK B: estado_pc e ver_tarefa_pc mostram o mesmo N da pergunta "Acabou o tempo da tarefa (45 min)"', x.est.limite_min === 45 && x.vp.limite_min === 45 && /\(45 min\)/.test(x.est.pergunta), { est: x.est, vp: x.vp });
  conf('33BK B: a resposta dele continua com o mesmo 45 (não volta a 30)', x.it2 && x.it2.tipo === 'continuar' && x.it2.limite_min === 45, x.it2);
  conf('33BK B: o do tipo fica guardado (segue vídeo, aviso de travou igual)', x.t.limiteTipo === 30 && E.ehVideo(x.t) && E.limiteTravou(x.t) === E.VIGIA.TRAVOU_VIDEO_MS, x.t.limiteTipo);
  conf('33BK constantes ligadas (LIMITE_REAL.PREVISAO e CONTINUACAO) e PC_INSTRUCOES não cresceu', E.LIMITE_REAL.PREVISAO === true && E.LIMITE_REAL.CONTINUACAO === true && PC_INSTRUCOES.length === 2554, PC_INSTRUCOES.length);
  off = base;
}
{ // 33BM (18/12) o bom dia das 7 h ganha UMA linha com o que o servidor fez sozinho de madrugada (sem aviso novo)
  const E = await import('../src/esteira.js');
  const { PC_INSTRUCOES } = await import('../src/pc.js');
  const base = off;
  const hora = h => { let d = Date.now() - Date.now() % 3600e3; while (E.horaBRnum(d) !== h) d += 3600e3; return d; };
  const ir = ms => { off += ms - Date.now(); };
  const MADR = /^Sozinho de madrugada: .*\.$/m;
  async function cena() {
    const P = novo(); const av = [];
    P.c.avisarCelular = async (texto, titulo, extra) => { av.push({ texto: String(texto), titulo: String(titulo), extra: extra || null, h: E.horaBRnum(Date.now()) }); return { ok: true }; };
    await ligar(P, K1, 'Leonardo', L); await ligar(P, K2, 'DESKTOP-UU83OER', G);
    return { P, av };
  }
  // Noite real: pergunta velha (regime antigo) encerrada às 23:58, 2 continuações sozinhas pelo limite à 1 h, disco do
  // PC do Leonardo com 1,6 GB; às 7 h o bom dia (que já sai pelas prontas e pela encerrada) traz a linha.
  async function noite(ligado = true) {
    E.BOM_DIA.MADRUGADA = ligado;
    const { P, av } = await cena();
    ir(hora(23) + 50 * 60e3);
    const a = await T(P, { texto: 'Ver como exportar os dados da Loja Teste', pc: L, tela: false, revisar: false });
    await poll(P, K1); off += 7 * 60e3;
    await P.rota(req({ id: a.id, estado: 'pergunta', resposta: 'Como exporto? 1) CSV 2) Excel', sessao: 'sessao-bm-000001' }, K1), '/pc/resultado', U);
    const t0 = Date.now();
    E.VIGIA.PERG_ACORDADO = false;
    for (const m of [16, 121]) { off += t0 + m * 60e3 - Date.now(); await E.vigiar(P, Date.now()); }
    E.VIGIA.PERG_ACORDADO = true;
    off += t0 + 24 * 3600e3 + 60e3 - Date.now();   // 23:58 do dia seguinte: encerra de madrugada
    await E.vigiar(P, Date.now());
    ir(hora(1));
    const ts = [];
    for (const [i, texto] of ['Renomear os vídeos da Loja Teste', 'Comprimir as fotos da Loja Teste'].entries()) {
      const t = await T(P, { texto, pc: L, tela: false, revisar: false }); ts.push(t);
      await poll(P, K1);
      await P.rota(req({ id: t.id, linha: 'passo 1', disco_gb: 1.6 }, K1), '/pc/andamento', U);
      await P.rota(req({ id: t.id, estado: 'pergunta', resposta: 'Parei pelo limite de 2 min do tipo.', sessao: 'sessao-bm-00001' + i, limite_tipo: true }, K1), '/pc/resultado', U);
      await poll(P, K1);
      await P.rota(req({ id: t.id, estado: 'feita', resposta: 'Pronto.', sessao: 'sessao-bm-00001' + i }, K1), '/pc/resultado', U);
    }
    const guardado = await P.s.get('pcMadrugada');
    ir(hora(7) + 5 * 60e3); av.length = 0;
    await poll(P, K1); await poll(P, K2);
    const r = await P.vigiar();
    const de7 = av.slice();
    const depois = await P.s.get('pcMadrugada');
    ir(hora(9)); await poll(P, K1); await poll(P, K2);
    const d9 = await E.dadosPainel(P, Date.now()), html9 = E.painelHtml(d9);
    ir(hora(13)); await poll(P, K1); await poll(P, K2);
    const d13 = await E.dadosPainel(P, Date.now());
    E.BOM_DIA.MADRUGADA = true;
    return { P, de7, r, guardado, depois, d9, html9, d13, ts, a: (await P.tarefas()).find(y => y.id === a.id) };
  }
  let x = await noite(true);
  const bd = x.de7.filter(y => y.titulo === E.BOM_DIA.TITULO), b = bd[0] || { texto: '' };
  const linha = (b.texto.match(MADR) || [''])[0];
  console.log('  33BM linha: ' + linha);
  conf('33BM noite com 2 continuações + 1 encerrada + disco baixo: às 7 h sai UM aviso só, o bom dia', x.de7.length === 1 && bd.length === 1 && x.a.estado === 'cancelada' &&
    x.ts.length === 2 && x.guardado && x.guardado.cont === 2 && x.guardado.enc === 1, { av: x.de7.map(y => y.titulo), g: x.guardado });
  conf('33BM a linha certa: continuações, encerrada e disco do PC do Leonardo', /^Sozinho de madrugada: 2 continuei sem perguntar, 1 pergunta velha encerrada, disco quase cheio no PC do Leonardo \(1,6 GB\)/.test(linha) &&
    (b.texto.match(/Sozinho de madrugada/g) || []).length === 1, b.texto);
  conf('33BM a linha tem até 160 caracteres, sem cliente nem texto de tarefa', linha.length > 0 && linha.length <= 160 && !/Loja Teste|Renomear|Comprimir|exportar/.test(linha), linha);
  conf('33BM o bom dia segue com o resto (prontas, encerrada) e a mesma prioridade (3)', /Prontas desde as 23 h: 2/.test(b.texto) && /Encerradas \(24 h sem resposta\)/.test(b.texto) && b.extra && b.extra.prioridade === 3, b);
  conf('33BM o vigia conta a linha', x.r.bomDia && x.r.bomDia.madrugada === linha, x.r.bomDia);
  conf('33BM contadores zeram depois do bom dia', x.depois === undefined, x.depois);
  conf('33BM painel mostra "Madrugada: ..." às 9 h e some ao meio-dia', x.d9.madrugada === linha.replace('Sozinho de madrugada: ', 'Madrugada: ') && x.html9.includes('Madrugada: 2 continuei sem perguntar') && !x.d13.madrugada, { d9: x.d9.madrugada, d13: x.d13.madrugada });
  // Desligado: nem conta, nem linha (o bom dia sai como antes).
  x = await noite(false);
  const bo = x.de7.find(y => y.titulo === E.BOM_DIA.TITULO) || { texto: '' };
  conf('33BM desligado (BOM_DIA.MADRUGADA = false): bom dia sem a linha, nada guardado, painel sem a linha', x.de7.length === 1 && !MADR.test(bo.texto) && /Prontas desde as 23 h: 2/.test(bo.texto) &&
    x.guardado === undefined && !x.d9.madrugada && !(x.r.bomDia || {}).madrugada, { t: bo.texto, g: x.guardado });
  { // Noite sem nada feito sozinho (pergunta aberta desde as 20 h; contador velho de outra noite): bom dia sem a linha
    const { P, av } = await cena();
    ir(hora(20));
    const q = await T(P, { texto: 'Organizar as fotos de outubro', pc: L, tela: false, revisar: false });
    await poll(P, K1);
    await P.rota(req({ id: q.id, estado: 'pergunta', resposta: 'Qual pasta uso? 1) Fotos 2) Imagens' }, K1), '/pc/resultado', U);
    await P.s.put('pcMadrugada', { noite: '2000-01-01', cont: 5, enc: 2 });
    ir(hora(3)); await poll(P, K1); await poll(P, K2); await P.vigiar();
    ir(hora(7) + 5 * 60e3); av.length = 0;
    await poll(P, K1); await poll(P, K2);
    const r = await P.vigiar();
    const bv = av.find(y => y.titulo === E.BOM_DIA.TITULO) || { texto: '' };
    conf('33BM noite sem nada: o bom dia (pergunta) sai sem a linha, e o contador velho some', av.length === 1 && /1 pergunta esperando você/.test(bv.texto) && !/madrugada/i.test(bv.texto) &&
      !(r.bomDia || {}).madrugada && (await P.s.get('pcMadrugada')) === undefined && !(await E.dadosPainel(P, Date.now())).madrugada, { t: bv.texto, r: r.bomDia });
  }
  { // De dia não conta; linha longa corta nas partes (nunca passa de 160)
    const P = novo();
    ir(hora(15));
    const contou = await E.contarMadrugada(P.s, 'cont');
    const longa = E.linhaMadrugada({ cont: 123, enc: 45, volta: 67, calado: 89 }, [{ nome: 'PC do Leonardo', gb: 1.6 }, { nome: 'PC Gabriela', gb: 0.4 }, { nome: 'PC Escritório', gb: 2.2 }]);
    conf('33BM de dia não conta; linha longa ≤ 160, inteira (termina com ponto); vazia sem nada', !contou && (await P.s.get('pcMadrugada')) === undefined &&
      longa.length <= 160 && /^Sozinho de madrugada: 123 continuei sem perguntar, 45 perguntas velhas encerradas, 67 voltas perdidas/.test(longa) && /\.$/.test(longa) && !/, \./.test(longa) &&
      E.linhaMadrugada({}, []) === '' && E.linhaMadrugada({ calado: 1 }) === 'Sozinho de madrugada: 1 aviso calado.', { longa, n: longa.length });
  }
  conf('33BM constante ligada e PC_INSTRUCOES não cresceu', E.BOM_DIA.MADRUGADA === true && PC_INSTRUCOES.length === 2554, PC_INSTRUCOES.length);
}
{ // 33BN (18/12) interruptor sem publicar de novo: ajustar_pc { interruptor: "NOME.campo", valor } muda um item da lista
  // branca na hora (guardado em 'pcInterruptores', aplicado no começo de rota/ferramenta/vigiar/painel); valor null volta.
  const E = await import('../src/esteira.js');
  const M = await import('../src/pc.js');
  const base = off;
  const irPara = hm => { let d = Date.now() - Date.now() % 60e3 + 60e3; while (E.horaMin(d) !== hm) d += 60e3; off += d - Date.now(); };
  const prio = a => a ? ((a.extra && a.extra.prioridade) || 4) : null;
  // Tarefa comum mandada às 00:30 que fica pronta às 02:00: com o silêncio sai calada (p2); sem ele toca (p3).
  async function prontaDeNoite(P) {
    const av = [];
    P.c.avisarCelular = async (texto, titulo, extra) => { av.push({ titulo: String(titulo), extra: extra || null }); return { ok: true }; };
    irPara('00:30');
    const t = await T(P, { texto: 'Renomear as fotos da pasta Eventos pela data', pc: G, tela: false, revisar: false, sem_insistir: true, sem_retentar: true });
    await poll(P, K2); irPara('02:00');
    await P.rota(req({ id: t.id, estado: 'feita', resposta: 'Pronto: 40 fotos renomeadas pela data.' }, K2), '/pc/resultado', U);
    return av.find(a => a.extra && a.extra.seq === 'pc-' + t.id) || null;
  }
  const P = await setup();
  conf('33BN padrão: pronta de madrugada sai calada (p2)', prio(await prontaDeNoite(P)) === 2);
  let r = await F(P, 'ajustar_pc', { interruptor: 'SILENCIO.ligado', valor: false });
  conf('33BN ajustar_pc desliga SILENCIO.ligado sem pc e sem publicar', r.ok && r.interruptor === 'SILENCIO.ligado' && r.valor === false && r.padrao === true && E.SILENCIO.ligado === false, r);
  conf('33BN desligado pelo interruptor: o aviso de madrugada volta a tocar (p3)', prio(await prontaDeNoite(P)) === 3);
  let est = await F(P, 'estado_pc', {});
  conf('33BN estado_pc mostra o interruptor mudado (valor e padrão)', est.interruptores && est.interruptores['SILENCIO.ligado'] === 'false (padrão true)' && Object.keys(est.interruptores).length === 1, est.interruptores);
  const html = await P.painel();
  conf('33BN painel mostra "Mudado sem publicar"', /Mudado sem publicar: SILENCIO\.ligado = false \(padrão true\)/.test(html));
  // Não vaza: outro DO (outro teste) sem nada guardado volta ao padrão na primeira chamada.
  const P2 = await setup();
  conf('33BN não vaza para outro DO: SILENCIO.ligado volta a true', E.SILENCIO.ligado === true);
  est = await F(P2, 'estado_pc', {});
  conf('33BN estado_pc sem nada mudado: sem o campo interruptores; painel sem a linha', !('interruptores' in est) && !/Mudado sem publicar/.test(await P2.painel()), est.interruptores);
  conf('33BN no outro DO a pronta de madrugada segue calada (p2)', prio(await prontaDeNoite(P2)) === 2);
  await P.vigiar();
  conf('33BN o vigiar() (cron) aplica o guardado de novo', E.SILENCIO.ligado === false);
  // Volta ao padrão.
  r = await F(P, 'ajustar_pc', { interruptor: 'SILENCIO.ligado', valor: null });
  est = await F(P, 'estado_pc', {});
  conf('33BN valor null volta ao padrão (constante, estado_pc e armazenamento)', r.ok && r.valor === true && E.SILENCIO.ligado === true && !('interruptores' in est) && (await P.s.get('pcInterruptores')) === undefined, r);
  r = await F(P, 'ajustar_pc', { interruptor: 'auto.max', valor: 5 });
  conf('33BN número dentro da faixa aceito (nome sem diferença de maiúscula)', r.ok && r.interruptor === 'AUTO.MAX' && M.AUTO.MAX === 5, r);
  r = await F(P, 'ajustar_pc', { interruptor: 'AUTO.MAX', voltar: true });
  conf('33BN voltar = true volta ao padrão (3)', r.ok && M.AUTO.MAX === 3 && r.valor === 3, r);
  // Recusas.
  const recusa = async (a, re) => { const x = await F(P, 'ajustar_pc', a); return !!x.erro && !x.ok && (!re || re.test(x.erro)); };
  conf('33BN nome fora da lista recusado (texto, chave, inexistente)', await recusa({ interruptor: 'VOLTA_PERDIDA.LINHA', valor: 'x' }, /lista/) &&
    await recusa({ interruptor: 'PC_INSTRUCOES', valor: true }, /lista/) && await recusa({ interruptor: 'CHAVE_BASE64.ligado', valor: false }, /lista/) &&
    await recusa({ interruptor: 'SILENCIO.__proto__', valor: true }, /lista/) && await recusa({ interruptor: 'VIGIA.TRAVOU_MS', valor: 1 }, /lista/));
  conf('33BN tipo errado recusado', await recusa({ interruptor: 'SILENCIO.ligado', valor: 'false' }, /true ou false/) && await recusa({ interruptor: 'SILENCIO.ligado', valor: 0 }) &&
    await recusa({ interruptor: 'AUTO.MAX', valor: true }, /número/) && await recusa({ interruptor: 'AUTO.MAX', valor: '5' }) && await recusa({ interruptor: 'AUTO.MAX' }, /Falta valor/));
  conf('33BN número fora da faixa recusado', await recusa({ interruptor: 'AUTO.MAX', valor: 11 }, /de 0 a 10/) && await recusa({ interruptor: 'AUTO.MAX', valor: -1 }) &&
    await recusa({ interruptor: 'AUTO.MAX', valor: 2.5 }) && await recusa({ interruptor: 'SILENCIO.de', valor: 24 }) && await recusa({ interruptor: 'DISCO.MIN_GB', valor: 51 }) &&
    await recusa({ interruptor: 'OUTRO_PC.MAX_POR_PC', valor: 99 }) && await recusa({ interruptor: 'AUTO.MAX', valor: Infinity }));
  conf('33BN nada recusado mudou constante nem armazenamento', M.AUTO.MAX === 3 && E.SILENCIO.ligado === true && E.SILENCIO.de === 23 && E.DISCO.MIN_GB === 3 && (await P.s.get('pcInterruptores')) === undefined);
  // Guardado inválido (item que saiu da lista, valor fora da faixa) é ignorado; mudança feita pelo próprio teste não é desfeita.
  await P.s.put('pcInterruptores', { 'X.y': 1, 'AUTO.MAX': 99, 'DISCO.ligado': 'nao' });
  await F(P, 'estado_pc', {});
  conf('33BN guardado inválido é ignorado', M.AUTO.MAX === 3 && E.DISCO.ligado === true);
  await P.s.delete('pcInterruptores');
  E.SILENCIO.ligado = false; await F(P2, 'estado_pc', {});
  conf('33BN constante mudada direto no código/teste não é desfeita sem interruptor guardado', E.SILENCIO.ligado === false);
  E.SILENCIO.ligado = true;
  conf('33BN lista branca: todo item existe, booleano = boolean, número = número', Object.entries(M.INTERR_PADRAO).every(([n, v]) => typeof v === 'boolean' || typeof v === 'number') &&
    Object.keys(M.INTERR_PADRAO).length >= 50 && M.INTERR_PADRAO['SILENCIO.ligado'] === true && M.INTERR_PADRAO['AUTO.MAX'] === 3);
  conf('33BN PC_INSTRUCOES não cresceu', M.PC_INSTRUCOES.length === 2554, M.PC_INSTRUCOES.length);
  off = base;
}
{ // 33BR (18/12) revisor de 33BM/33BN: a guarda de pergunta com dinheiro e o PC de outra pessoa não se desligam pelo
  // interruptor; horas e lembrete de dinheiro em faixa segura; guardado estranho não quebra; painel aplica antes de montar.
  const E = await import('../src/esteira.js');
  const M = await import('../src/pc.js');
  const base = off;
  const P = await setup();
  const recusa = async (a, re) => { const x = await F(P, 'ajustar_pc', a); return !!x.erro && !x.ok && (!re || re.test(x.erro)); };
  conf('33BR VIGIA.GUARDA fora da lista (pergunta de dinheiro nunca encerra sozinha)', await recusa({ interruptor: 'VIGIA.GUARDA', valor: false }, /lista/) && E.VIGIA.GUARDA === true);
  conf('33BR PC_DONO.ligado fora da lista (PC de outra pessoa nunca vira dele)', await recusa({ interruptor: 'PC_DONO.ligado', valor: false }, /lista/) && E.PC_DONO.ligado === true);
  // Guardado de antes do conserto (a versão anterior da lista deixava) é ignorado e não quebra nada.
  await P.s.put('pcInterruptores', { 'VIGIA.GUARDA': false, 'PC_DONO.ligado': false, 'VIGIA.DINHEIRO_MAX': 0, 'BOM_DIA.DESDE_HORA': 0, 'VIGIA.PERG_MANHA': 23 });
  let est = await F(P, 'estado_pc', {});
  conf('33BR guardado antigo perigoso ignorado (guarda, dono, dinheiro 0, horas fora da faixa)', !est.erro && !('interruptores' in est) && E.VIGIA.GUARDA === true && E.PC_DONO.ligado === true &&
    E.VIGIA.DINHEIRO_MAX === 8 && E.BOM_DIA.DESDE_HORA === 23 && E.VIGIA.PERG_MANHA === 7, est.interruptores);
  await P.vigiar();
  conf('33BR o vigiar() também ignora o guardado antigo', E.VIGIA.GUARDA === true && E.PC_DONO.ligado === true && E.VIGIA.DINHEIRO_MAX === 8);
  // Lixo no armazenamento (texto, lista, nome de função do objeto) não quebra a requisição.
  let quebrou = false;
  for (const lixo of ['lixo', [1, 2], 42, { toString: 1, constructor: true, hasOwnProperty: 3, 'AUTO.MAX': 4 }]) {
    await P.s.put('pcInterruptores', lixo);
    const r = await F(P, 'estado_pc', {});
    if (r.erro) quebrou = true;
  }
  conf('33BR lixo guardado não quebra; só o item válido vale', !quebrou && M.AUTO.MAX === 4 && M.valorInterruptorOk('toString', 1) !== null && M.valorInterruptorOk('constructor', true) !== null);
  await P.s.delete('pcInterruptores'); await F(P, 'estado_pc', {});
  conf('33BR sem guardado: tudo de volta ao padrão', M.AUTO.MAX === 3);
  // Faixas novas.
  conf('33BR lembrete de dinheiro nunca 0; 1 aceito', await recusa({ interruptor: 'VIGIA.DINHEIRO_MAX', valor: 0 }, /de 1 a 20/) &&
    (await F(P, 'ajustar_pc', { interruptor: 'VIGIA.DINHEIRO_MAX', valor: 1 })).ok && E.VIGIA.DINHEIRO_MAX === 1 &&
    (await F(P, 'ajustar_pc', { interruptor: 'VIGIA.DINHEIRO_MAX', valor: null })).ok && E.VIGIA.DINHEIRO_MAX === 8);
  conf('33BR horas absurdas recusadas (manhã 23, noite 7, bom dia desde 0 h)', await recusa({ interruptor: 'VIGIA.PERG_MANHA', valor: 23 }) &&
    await recusa({ interruptor: 'VIGIA.PERG_NOITE', valor: 7 }) && await recusa({ interruptor: 'BOM_DIA.DESDE_HORA', valor: 0 }) && await recusa({ interruptor: 'BOM_DIA.DESDE_HORA', valor: 7 }));
  // Bom dia desde as 22 h: a noite das 22:30 é a do dia seguinte (fuso de Brasília), e conta.
  const r22 = await F(P, 'ajustar_pc', { interruptor: 'BOM_DIA.DESDE_HORA', valor: 22 });
  const hora = (h, m = 0) => { let d = Date.now() - Date.now() % 3600e3; while (E.horaBRnum(d) !== h) d += 3600e3; return d + m * 60e3; };
  const t2230 = hora(22, 30), t0300 = t2230 + 4.5 * 3600e3, t0800 = t2230 + 9.5 * 3600e3;
  conf('33BR desde as 22 h: 22:30 e 3 h são a mesma noite (dia seguinte em BRT)', r22.ok && E.noiteDe(t2230) === E.diaBR(t0300) && E.noiteDe(t0300) === E.diaBR(t0300) &&
    E.diaBR(t2230) !== E.diaBR(t0300), { a: E.noiteDe(t2230), b: E.diaBR(t0300) });
  const P3 = novo();
  const c22 = await E.contarMadrugada(P3.s, 'cont', 1, t2230), c3 = await E.contarMadrugada(P3.s, 'cont', 2, t0300), c8 = await E.contarMadrugada(P3.s, 'cont', 5, t0800);
  const m3 = await P3.s.get('pcMadrugada');
  conf('33BR conta às 22:30 e às 3 h na mesma noite; às 8 h não conta', c22 && c3 && !c8 && m3 && m3.cont === 3 && m3.noite === E.diaBR(t0300), m3);
  await F(P, 'ajustar_pc', { interruptor: 'BOM_DIA.DESDE_HORA', voltar: true });
  conf('33BR com o padrão (23 h) as 22:30 não contam', E.BOM_DIA.DESDE_HORA === 23 && !(await E.contarMadrugada(novo().s, 'cont', 1, t2230)));
  // Painel: o interruptor vale ANTES de montar os dados (isolado novo começa com o padrão do código).
  await P.s.put('pcInterruptores', { 'LENTAS.ligado': false });
  E.LENTAS.ligado = true;   // como num isolado recém-ligado (constante no padrão)
  let visto = null; const pcsOrig = P.pcs.bind(P);
  P.pcs = async () => { if (visto === null) visto = E.LENTAS.ligado; return pcsOrig(); };
  const html = await P.painel();
  P.pcs = pcsOrig;
  conf('33BR painel aplica o interruptor antes de montar os dados', visto === false && /Mudado sem publicar: LENTAS\.ligado = false/.test(html), visto);
  await P.s.delete('pcInterruptores'); await F(P, 'estado_pc', {});
  conf('33BR depois de apagar, LENTAS volta ao padrão', E.LENTAS.ligado === true);
  // Linha da madrugada: nunca passa de 160, mesmo com apelido de PC enorme e números grandes.
  const longa = E.linhaMadrugada({ cont: 99999, enc: 99999, volta: 99999, calado: 99999 }, [{ nome: 'PC ' + 'x'.repeat(40), gb: 0.1 }, { nome: 'PC ' + 'y'.repeat(40), gb: 0.2 }]);
  const soDisco = E.linhaMadrugada({}, [{ nome: 'PC ' + 'z'.repeat(200), gb: 1 }]);
  conf('33BR linha da madrugada nunca passa de 160 (nem com nome gigante)', longa.length <= 160 && /\.$/.test(longa) && soDisco.length <= 160, { n: longa.length, d: soDisco.length });
  conf('33BR lista branca sem perigo e PC_INSTRUCOES igual', !('VIGIA.GUARDA' in M.INTERR_PADRAO) && !('PC_DONO.ligado' in M.INTERR_PADRAO) && M.PC_INSTRUCOES.length === 2554, M.PC_INSTRUCOES.length);
  off = base;
}
{ // 33BO (18/12) falso alarme: "o cliente está dormindo, mande amanhã" ligava o "não pergunte, siga sozinho".
  const { SEM_PERGUNTAR, pedeSemPerguntar } = await import('../src/esteira.js');
  const { PC_INSTRUCOES, INTERR_PADRAO } = await import('../src/pc.js');
  const DELE = ['Edite o vídeo do mel, vou dormir', 'Estou dormindo, termine o editor', 'tô dormindo agora, siga', 'Fui dormir, organize a pasta',
    'Termine enquanto eu durmo', 'Leonardo está dormindo; renderize os 3 vídeos'];
  const OUTRO = ['Prepare a resposta ao cliente (o cliente está dormindo, mande a mensagem amanhã)', 'Use a foto com o bebê da cliente dormindo na foto',
    'O cachorro está dormindo no vídeo, corte essa parte', 'A Daniela vai dormir cedo, deixe o resumo pronto', 'o Felipe foi dormir, monte o pedido',
    'A criança tá dormindo na cena 2, troque o take'];
  conf('33BO ligado por constante', SEM_PERGUNTAR.SO_DELE_DORMINDO === true && INTERR_PADRAO['SEM_PERGUNTAR.SO_DELE_DORMINDO'] === true);
  conf('33BO 6 frases dele ligam', DELE.every(f => pedeSemPerguntar(f)), DELE.filter(f => !pedeSemPerguntar(f)));
  conf('33BO 6 frases de outra pessoa/coisa não ligam', OUTRO.every(f => !pedeSemPerguntar(f)), OUTRO.filter(f => pedeSemPerguntar(f)));
  conf('33BO gatilhos explícitos iguais (até junto de outra pessoa dormindo); "não vou dormir" não liga', pedeSemPerguntar('o cliente está dormindo, não me pergunte nada') &&
    pedeSemPerguntar('faça sem perguntar') && pedeSemPerguntar('o Leonardo está dormindo, não pergunte nada') && pedeSemPerguntar('ele esta dormindo') &&
    !pedeSemPerguntar('não vou dormir, me pergunte se tiver dúvida') && !pedeSemPerguntar('Edite o vídeo do mel e me pergunte se tiver dúvida'));
  { const P = await setup();
    const a = await T(P, { pc: L, tela: false, texto: 'Organize a pasta do cliente (o cliente está dormindo, mande a mensagem amanhã)' });
    const b = await T(P, { pc: L, tela: false, texto: 'Organize a pasta de brutos, vou dormir' });
    const ts = await P.tarefas(); const ta = ts.find(x => x.id === a.id), tb = ts.find(x => x.id === b.id);
    conf('33BO tarefa_no_pc: cliente dormindo não marca; ele dormindo marca', !ta.sem_perguntar && tb.sem_perguntar === true, { a: ta.sem_perguntar, b: tb.sem_perguntar }); }
  SEM_PERGUNTAR.SO_DELE_DORMINDO = false;
  conf('33BO desligado volta ao jeito antigo ("está dormindo" em qualquer lugar)', pedeSemPerguntar(OUTRO[0]) && pedeSemPerguntar('o Leonardo está dormindo') &&
    !pedeSemPerguntar('vou dormir') && pedeSemPerguntar('não pergunte'));
  SEM_PERGUNTAR.SO_DELE_DORMINDO = true;
  conf('33BO PC_INSTRUCOES não cresceu', PC_INSTRUCOES.length === 2554, PC_INSTRUCOES.length);
}
{ // 33BP (falso alarme do disco): "o pendrive tem 1,6 GB livres", "sobram 2 GB livres no cartão" viravam disco C cheio no
  // celular. Agora só conta quando o texto fala do disco do PC; o campo disco_gb sempre vale. Desligar: DISCO.SO_COM_CONTEXTO = false.
  const E = await import('../src/esteira.js');
  const M = await import('../src/pc.js');
  const contam = [['disco C: com 0,8 GB livres', 0.8], ['C: 2 GB livres', 2], ['a unidade C tem 1,5 GB livres', 1.5], ['disco local: 2,5 GB livres', 2.5],
    ['SSD com 1 GB livre', 1], ['O HD do PC tem 2 GB livres', 2], ['sobraram 900 MB livres no disco', 0.88], ['o vídeo ocupa 1,5 GB, sobram 2 GB livres no disco C:', 2],
    ['Exportei o vídeo; o disco C: tem 2,2 GB livres', 2.2], ['O disco tem 6 GB livres', 6], ['disco cheio', 0], ['Error: no space left on device', 0]];
  const errC = contam.filter(([t, v]) => E.lerDisco(t) !== v).map(([t, v]) => [t, v, E.lerDisco(t)]);
  conf('33BP contam: disco C, C:, unidade C, disco local, SSD, HD do PC, "no disco"', !errC.length, errC);
  const naoContam = ['o pendrive tem 1,6 GB livres', 'a pasta do Drive tem 2 GB livres', 'o vídeo ocupa 1,5 GB, sobram 2 GB livres no cartão', 'o celular tem 2 GB livres',
    'D: 1 GB livres', 'disco D: 1 GB livres', 'unidade E: com 2 GB livres', 'a pasta de brutos tem 2 GB livres', '1,6 GB livres', 'Free: 512 MB', 'o HD externo tem 1 GB livre',
    'Na nuvem sobram 2 GB livres', 'o vídeo tem 2 GB livres no cartão SD'];
  const errN = naoContam.filter(t => E.lerDisco(t) !== null).map(t => [t, E.lerDisco(t)]);
  conf('33BP não contam: pendrive, cartão, Drive, nuvem, pasta, vídeo, celular, D:/E:, HD externo, número solto', !errN.length, errN);
  conf('33BP linha com C: e D: pega o C:', E.lerDisco('D: 200 GB livres, C: 0,5 GB livres') === 0.5 && E.lerDisco('C: 0,5 GB livres e D: 1 GB livres') === 0.5,
    [E.lerDisco('D: 200 GB livres, C: 0,5 GB livres'), E.lerDisco('C: 0,5 GB livres e D: 1 GB livres')]);
  // Rota: frase do pendrive não guarda nada nem avisa; disco_gb sempre vale; resposta com cartão não muda o guardado.
  { const P = await setup(); const av = [];
    P.c.avisarCelular = async (t, ti, ex) => { av.push({ t, ti, ex }); };
    const a = await T(P, { texto: 'copia os vídeos para o pendrive', tela: false, pc: L });
    await poll(P, K1);
    await P.rota(req({ id: a.id, linha: 'Copiando: o pendrive tem 1,6 GB livres' }, K1), '/pc/andamento', U);
    const d0 = await P.discoDe('pc1');
    conf('33BP andamento do pendrive: nada guardado, sem aviso de disco', d0 === null && !av.some(x => /disco/.test(x.t)), { d0, av });
    await P.rota(req({ id: a.id, linha: 'o pendrive tem 1,6 GB livres', disco_gb: 40 }, K1), '/pc/andamento', U);
    const d1 = await P.discoDe('pc1');
    await P.rota(req({ id: a.id, linha: 'passo', disco_gb: 1.2 }, K1), '/pc/andamento', U);
    const d2 = await P.discoDe('pc1');
    conf('33BP disco_gb sempre conta (40, depois 1,2 com aviso)', d1 && d1.gb === 40 && d2 && d2.gb === 1.2 && av.filter(x => /disco quase cheio/.test(x.t)).length === 1, { d1, d2, av });
    await P.rota(req({ id: a.id, estado: 'feita', resposta: 'Copiei. O vídeo ocupa 1,5 GB, sobram 2 GB livres no cartão.' }, K1), '/pc/resultado', U);
    conf('33BP resposta com cartão não muda o disco guardado', (await P.discoDe('pc1')).gb === 1.2, await P.discoDe('pc1')); }
  // Desligado: volta ao leitor antigo (número solto conta).
  E.DISCO.SO_COM_CONTEXTO = false;
  const antigo = [E.lerDisco('1,6 GB livres'), E.lerDisco('o vídeo ocupa 1,5 GB, sobram 2 GB livres no cartão'), E.lerDisco('D: 1 GB livres')];
  E.DISCO.SO_COM_CONTEXTO = true;
  conf('33BP desligado (SO_COM_CONTEXTO = false): volta ao antigo', antigo[0] === 1.6 && antigo[1] === 2 && antigo[2] === 1, antigo);
  conf('33BP interruptor na lista branca (padrão true)', M.INTERR_PADRAO['DISCO.SO_COM_CONTEXTO'] === true, M.INTERR_PADRAO['DISCO.SO_COM_CONTEXTO']);
  conf('33BP PC_INSTRUCOES não cresceu', M.PC_INSTRUCOES.length === 2554, M.PC_INSTRUCOES.length);
}
{ // 33BQ (risco: pergunta de anúncio sem R$/campanha/ativ encerrava sozinha com 24 h e mexe em gasto de cliente)
  const E = await import('../src/esteira.js');
  const { PC_INSTRUCOES } = await import('../src/pc.js');
  const ped = 'Olhar a conta da Meta da cliente e me dizer o que acha.';
  const muda = ['Subo o orçamento do conjunto para 20?', 'Troco o público da Meta para SP e MG?', 'Publico o criativo novo no Google Ads?',
    'Aumento a verba diária?', 'Duplico o conjunto vencedor?', 'Ligo o lance automático?'];
  const solta = muda.filter(r => !E.naoEncerra({ texto: ped, resposta: r }));
  conf('33BQ pergunta de mudança em anúncio segue guardada (6 exemplos)', !solta.length, solta);
  const soltaL = muda.filter(r => !E.naoEncerra({ texto: 'Conta da cliente. SÓ LEITURA: não mudar nada.', resposta: r }));
  conf('33BQ pedido só leitura: pergunta de mudança em anúncio segue guardada', !soltaL.length, soltaL);
  const le = ['Exporto o relatório do conjunto em CSV ou PDF?', 'Leio os números do Gerenciador de ontem ou de hoje?',
    'Mando o print dos resultados do pixel?', 'Comparo o CTR do criativo desta semana com a passada?'];
  const presa = le.filter(r => E.naoEncerra({ texto: ped, resposta: r }));
  conf('33BQ pergunta só de leitura sobre anúncio ainda fecha nas 24 h', !presa.length, presa);
  conf('33BQ "não trocar o criativo" no pedido + pergunta neutra: fecha', !E.naoEncerra({ texto: 'Ver o relatório, não trocar o criativo.', resposta: 'Sigo? 1) Sim 2) Não' }), 0);
  E.VIGIA.GUARDA_ANUNCIO = false;
  const antes = ['Duplico o conjunto vencedor?', 'Ligo o lance automático?'].filter(r => E.naoEncerra({ texto: ped, resposta: r }));
  conf('33BQ desligado (GUARDA_ANUNCIO = false): volta ao de antes (fecha)', !antes.length, antes);
  E.VIGIA.GUARDA_ANUNCIO = true;
  conf('33BQ PC_INSTRUCOES não cresceu', PC_INSTRUCOES.length === 2554, PC_INSTRUCOES.length);
}
{ // 33BS (18/12) revisor geral da noite: uma noite inteira (22 h às 7h40) com várias mudanças juntas (SILENCIO, reaviso de
  // dinheiro, GUARDA/GUARDA_ANUNCIO, ENCERRA/último aviso, SEM_PERGUNTAR + AUTO.MAX + LIMITE_REAL.CONTINUACAO, volta
  // "aguardando" + VOLTA_PERDIDA, DISCO + PC_DONO, bom dia com a linha da madrugada). Dois bugs das combinações:
  // (1) pergunta com último aviso às 22 h encerrava NA volta das 7 h e saía um aviso à parte, além do bom dia (2 toques);
  // (2) a volta "aguardando" que batia o limite (ou dava erro passageiro) e seguia sozinha perdia a entrega de antes: se a
  // continuação não chegasse ao PC, voltava "Mande de novo" (risco de subir o anúncio 2 vezes).
  const E = await import('../src/esteira.js');
  const M = await import('../src/pc.js');
  const base = off;
  const hora = h => { let d = Date.now() - Date.now() % 3600e3 + 3600e3; while (E.horaBRnum(d) !== h) d += 3600e3; return d; };
  const ir = ms => { off += ms - Date.now(); };
  const hm = ms => E.horaMin(ms);
  const prio = a => (a.extra && a.extra.prioridade) || 4;
  const noite = ms => { const h = E.horaBRnum(ms); return h >= 23 || h < 7; };
  const LINHA = M.VOLTA_PERDIDA.LINHA;
  const K4 = 'd'.repeat(40);
  const fimR = (P, k, id, estado, resposta, extra = {}) => P.rota(req({ id, estado, resposta, ...extra }, k), '/pc/resultado', U);
  const tar = async (P, id) => (await P.tarefas()).find(x => x.id === id);
  async function cena() {
    const P = novo(); const av = [];
    P.c.avisarCelular = async (texto, titulo, extra) => { av.push({ texto: String(texto), titulo: String(titulo), extra: extra || null, em: Date.now() }); return { ok: true }; };
    await ligar(P, K1, 'Leonardo', L); await ligar(P, K2, 'DESKTOP-UU83OER', G); await ligar(P, K4, 'DESKTOP-MARCO', 'PC do Marco');
    return { P, av };
  }
  // O PC pega a continuação e depois diz que não tem: o servidor reentrega 3 vezes e na 4ª desiste (como no 33BB).
  const perder = async (P, k) => { await poll(P, k, { ids: [] }); for (let i = 0; i < 4; i++) { off += 91e3; await poll(P, k, { ids: [] }); } };
  // Pergunta velha: criada às 23:25 da noite anterior; o dia passa (lembretes) até as 22 h (último aviso às 22:25).
  async function perguntaVelha(P) {
    ir(hora(23) + 25 * 60e3);
    const q = await T(P, { texto: 'Organizar as fotos de outubro da pasta Eventos', pc: L, tela: false, revisar: false, origem: 'rotina' });
    await poll(P, K1);
    await fimR(P, K1, q.id, 'pergunta', 'Qual nome dou à pasta nova? 1) Fotos 2) Imagens');
    const fim = hora(22);
    while (Date.now() + 30 * 60e3 < fim) { off += 30 * 60e3; await poll(P, K1); await poll(P, K2); await P.vigiar(); }
    ir(fim);
    return q;
  }

  // ---------- A noite inteira ----------
  const { P, av } = await cena();
  const q0 = await perguntaVelha(P);
  av.length = 0;
  const ids = {};
  const S = { va: 'sessao-bs-va0001', ed: 'sessao-bs-ed0001' };
  let rodadaEd = 0;
  const fimNoite = hora(7) + 40 * 60e3;
  while (Date.now() < fimNoite) {
    off += 5 * 60e3;
    const agora = hm(Date.now());
    await poll(P, K1); await poll(P, K2); await poll(P, K4);
    if (agora === '23:30') {   // pergunta com dinheiro (rotina): o primeiro aviso toca mesmo de madrugada
      ids.qd = (await T(P, { texto: 'Conferir a campanha da Loja Teste no Meta', pc: L, tela: true, revisar: false, origem: 'rotina' })).id;
      await poll(P, K1);
      await fimR(P, K1, ids.qd, 'pergunta', 'A campanha está ativa gastando R$ 30 por dia. Pauso? 1) Sim 2) Não', { sessao: 'sessao-bs-qd0001' });
    }
    if (agora === '23:40') {   // pergunta de anúncio sem R$ (canal): fica calada e nunca encerra sozinha
      ids.qg = (await T(P, { texto: 'Subir o criativo novo da Loja Teste', pc: G, tela: true, revisar: false, origem: 'canal estudos' })).id;
      await poll(P, K2);
      await fimR(P, K2, ids.qg, 'pergunta', 'Troco o criativo do conjunto 2 pelo novo? 1) Sim 2) Não', { sessao: 'sessao-bs-qg0001' });
    }
    if (agora === '00:30') ids.ed = (await T(P, { texto: 'Editar o vídeo da Loja Teste (não pergunte nada, siga sozinho)', pc: L, onde: 'editor', revisar: false, origem: 'rotina' })).id;
    if (ids.ed && rodadaEd < 4 && ['00:35', '00:45', '00:55', '01:05'].includes(agora)) {   // bate o limite 4 vezes
      rodadaEd++;
      const it = await poll(P, K1, { ids: [] });
      await P.rota(req({ id: ids.ed, linha: 'cortando o trecho ' + rodadaEd, ...(rodadaEd === 1 ? { disco_gb: 1.6 } : {}) }, K1), '/pc/andamento', U);
      await fimR(P, K1, ids.ed, 'pergunta', 'Acabou o tempo da tarefa (30 min). Estava cortando o trecho ' + rodadaEd + '. Continuo de onde parei? 1) Sim 2) Não', { sessao: S.ed, limite_tipo: true });
      if (rodadaEd === 1) ids.edItem = (it.o.tarefas || []).length;
    }
    if (agora === '01:00') {   // volta "aguardando" no PC Gabriela
      ids.va = (await T(P, { texto: 'No Meta, suba o anúncio de teste da Loja Teste', pc: G, tela: true, revisar: false, origem: 'rotina' })).id;
      await poll(P, K2);
      await fimR(P, K2, ids.va, 'feita', 'Subi o anúncio de teste com print salvo em C:\\tarefas\\bs\\anuncio.png; aguardando análise do Meta.', { sessao: S.va });
    }
    await P.vigiar();   // 01:10: a volta sai daqui
    if (agora === '01:15' && ids.va) {   // a volta bate o limite do tipo, continua sozinha e a continuação se perde
      await poll(P, K2, { ids: [ids.va] });
      await P.rota(req({ id: ids.va, linha: 'conferindo a análise' }, K2), '/pc/andamento', U);
      ids.vaCont = (await fimR(P, K2, ids.va, 'pergunta', 'Acabou o tempo da tarefa (15 min). Continuo? 1) Sim 2) Não', { sessao: S.va, limite_tipo: true })).o;
      await perder(P, K2);
    }
    if (agora === '03:00') await P.rota(req({ chave: K4, nome: 'DESKTOP-MARCO', disco_gb: 0.5 }), '/pc/registrar', U);   // disco do PC de outra pessoa
  }
  const noturnos = av.filter(a => noite(a.em));
  const tocaram = noturnos.filter(a => prio(a) > E.SILENCIO.PRIORIDADE);
  const de7 = av.filter(a => E.horaBRnum(a.em) === 7 && hm(a.em) < '07:05');
  const bd = de7.find(a => a.titulo === E.BOM_DIA.TITULO) || { texto: '', extra: null };
  const t0 = await tar(P, q0.id), td = await tar(P, ids.qd), tg = await tar(P, ids.qg), te = await tar(P, ids.ed), tv = await tar(P, ids.va);
  console.log('  33BS às 7 h: ' + de7.map(a => hm(a.em) + ' ' + a.titulo + ' p' + prio(a)).join(' | '));
  console.log('  33BS ' + ((bd.texto.match(/^Sozinho de madrugada: .*$/m) || [''])[0]));
  conf('33BS de madrugada só tocou a pergunta com dinheiro (o resto saiu calado, p2)', tocaram.length === 1 && /Dinheiro em jogo/.test(tocaram[0].titulo) && hm(tocaram[0].em) === '23:30' &&
    noturnos.length > 1, tocaram.map(a => hm(a.em) + ' ' + a.titulo));
  conf('33BS nada de lembrete de pergunta entre 23 h e 7 h (nem o de dinheiro)', !noturnos.some(a => /esperando você|Pergunta com dinheiro|Último aviso/.test(a.titulo)), noturnos.map(a => a.titulo));
  conf('33BS às 7 h sai UM aviso só: o bom dia, com prioridade alta (dinheiro/anúncio esperando)', de7.length === 1 && bd.extra && bd.extra.prioridade === 4, de7.map(a => a.titulo));
  conf('33BS (bug 1) a pergunta do último aviso das 22 h encerra às 7 h DENTRO do bom dia', t0.estado === 'cancelada' && /Encerradas \(24 h sem resposta\):\n• Organizar as fotos de outubro/.test(bd.texto), { e: t0.estado, t: bd.texto });
  conf('33BS o bom dia lista as 3 perguntas abertas (dinheiro, anúncio, editor parado no teto)', /3 perguntas esperando você/.test(bd.texto) && /gastando R\$ 30/.test(bd.texto) && /Troco o criativo/.test(bd.texto) && /cortando o trecho 4/.test(bd.texto), bd.texto);
  conf('33BS pergunta de anúncio (sem R$) e de dinheiro seguem abertas; nada guardado fechou', td.estado === 'pergunta' && tg.estado === 'pergunta' && E.naoEncerra(tg) && E.naoEncerra(td), [td.estado, tg.estado]);
  conf('33BS editor "não pergunte": continuou sozinho até o teto (3) e parou na pergunta, com limite 45 min e a nota do teto', te.estado === 'pergunta' && te.voltasAuto === M.AUTO.MAX &&
    te.limite_min === E.LIMITE_MAX_MIN && te.tetoAuto && te.tetoAuto.n === M.AUTO.MAX && rodadaEd === 4, { e: te.estado, v: te.voltasAuto, l: te.limite_min, teto: te.tetoAuto });
  conf('33BS (bug 2) volta que bateu o limite e não chegou ao PC: fecha feita com a entrega de antes, sem "Mande de novo"', ids.vaCont && ids.vaCont.continuou && tv.estado === 'feita' &&
    /^Subi o anúncio de teste/.test(tv.resposta) && tv.resposta.endsWith(LINHA) && !/Mande de novo/.test(tv.resposta) && tv.antesVolta === undefined, { c: ids.vaCont, e: tv.estado, r: tv.resposta });
  const madr = (bd.texto.match(/^Sozinho de madrugada: .*$/m) || [''])[0];
  conf('33BS linha da madrugada: 4 continuações, 1 volta perdida, disco do PC do Leonardo (não o do Marco), avisos calados', /^Sozinho de madrugada: 4 continuei sem perguntar, 1 volta perdida \(mantive a entrega\), disco quase cheio no PC do Leonardo \(1,6 GB\), \d+ avisos calados\.$/.test(madr) &&
    !/Marco/.test(bd.texto) && madr.length <= E.BOM_DIA.MAX_LINHA, madr);
  conf('33BS PC do Marco (de outra pessoa) com disco baixo: nenhum aviso no celular', !av.some(a => /Marco/.test(a.titulo + a.texto)), av.filter(a => /Marco/.test(a.titulo + a.texto)).map(a => a.titulo));
  const meia = av.filter(a => E.horaBRnum(a.em) === 7 && hm(a.em) >= '07:05');
  conf('33BS às 7h30 volta o lembrete de dinheiro (só ele): o bom dia não engoliu o reaviso', meia.length === 1 && meia[0].titulo === 'Pergunta com dinheiro em jogo' && hm(meia[0].em) >= '07:30' && hm(meia[0].em) < '07:36', meia.map(a => hm(a.em) + ' ' + a.titulo));

  // ---------- Os interruptores dos dois consertos ----------
  { // BOM_DIA.JUNTA_ENC = false: volta ao de antes (encerrada à parte + bom dia, 2 avisos às 7 h)
    const rodar = async junta => {
      E.BOM_DIA.JUNTA_ENC = junta;
      const { P, av } = await cena();
      const q = await perguntaVelha(P);
      av.length = 0;
      const fim = hora(7) + 4 * 60e3; let b = null;
      while (Date.now() < fim) {
        off += 5 * 60e3; await poll(P, K1); await poll(P, K2);
        if (!b && E.horaBRnum(Date.now()) === 2) { b = await T(P, { texto: 'Listar os arquivos da pasta Downloads', pc: L, tela: false, revisar: false, origem: 'rotina' }); await poll(P, K1); await fimR(P, K1, b.id, 'feita', 'Pronto: 12 arquivos.'); }
        await P.vigiar();
      }
      E.BOM_DIA.JUNTA_ENC = true;
      return { de7: av.filter(a => E.horaBRnum(a.em) === 7).map(a => a.titulo), q: await tar(P, q.id) };
    };
    const sim = await rodar(true), nao = await rodar(false);
    conf('33BS JUNTA_ENC ligado: encerrada + pronta da noite = 1 aviso às 7 h; desligado: 2 (como antes)', JSON.stringify(sim.de7) === JSON.stringify([E.BOM_DIA.TITULO]) &&
      nao.de7.length === 2 && nao.de7.includes('Tarefas encerradas (24 h sem resposta)') && sim.q.estado === 'cancelada' && nao.q.estado === 'cancelada', { sim: sim.de7, nao: nao.de7 });
  }
  { // VOLTA_PERDIDA.HERDA: volta com erro passageiro (retentativa) que se perde também mantém a entrega; desligado: "Mande de novo"
    const caso = async (herda, estado, resposta, extra) => {
      M.VOLTA_PERDIDA.HERDA = herda;
      const { P } = await cena();
      ir(hora(14));
      const a = await T(P, { texto: 'No Meta, suba o anúncio de teste da Loja Teste', pc: G, tela: true, revisar: false });
      await poll(P, K2);
      await fimR(P, K2, a.id, 'feita', 'Subi o anúncio de teste com print salvo em C:\\tarefas\\bs\\a.png; aguardando análise do Meta.', { sessao: S.va });
      off += 11 * 60e3; await P.voltarAgora();
      await poll(P, K2, { ids: [a.id] });
      const r = (await fimR(P, K2, a.id, estado, resposta, { sessao: S.va, ...extra })).o;
      await perder(P, K2);
      M.VOLTA_PERDIDA.HERDA = true;
      return { r, t: await tar(P, a.id) };
    };
    const ret = await caso(true, 'erro', 'Erro de rede: timeout ao abrir o Gerenciador de Anúncios.', {});
    conf('33BS volta com erro passageiro: tenta de novo e, se não chega ao PC, fecha feita com a entrega de antes', ret.r.retentou && ret.t.estado === 'feita' &&
      /^Subi o anúncio de teste/.test(ret.t.resposta) && ret.t.resposta.endsWith(LINHA), { r: ret.r, e: ret.t.estado, res: ret.t.resposta });
    const des = await caso(false, 'pergunta', 'Acabou o tempo da tarefa (15 min). Continuo? 1) Sim 2) Não', { limite_tipo: true });
    conf('33BS VOLTA_PERDIDA.HERDA = false volta ao de antes (erro "Mande de novo")', des.r.continuou && des.t.estado === 'erro' && /Mande de novo/.test(des.t.resposta), { r: des.r, e: des.t.estado });
  }
  { // Interruptor AUTO.MAX (ajustar_pc, sem publicar) vale na rota de madrugada: editor "não pergunte" continua só 1 vez
    const { P } = await cena();
    const r = await F(P, 'ajustar_pc', { interruptor: 'AUTO.MAX', valor: 1 });
    ir(hora(2));
    const a = await T(P, { texto: 'Editar o vídeo da Loja Teste (não pergunte nada)', pc: L, onde: 'editor', revisar: false, origem: 'rotina' });
    await poll(P, K1);
    M.AUTO.MAX = 3;   // outro "DO" mexeu na constante: o interruptor guardado manda de novo na rota
    const PERG = 'Acabou o tempo da tarefa (30 min). Continuo de onde parei? 1) Sim 2) Não';
    const r1 = (await fimR(P, K1, a.id, 'pergunta', PERG, { sessao: S.ed, limite_tipo: true })).o;
    await poll(P, K1, { ids: [] });
    const r2 = (await fimR(P, K1, a.id, 'pergunta', PERG.replace('Continuo', 'Cortei mais um trecho. Continuo'), { sessao: S.ed, limite_tipo: true })).o;
    const t = await tar(P, a.id);
    await F(P, 'ajustar_pc', { interruptor: 'AUTO.MAX', valor: null });
    conf('33BS interruptor AUTO.MAX = 1 vale na rota (mesmo com a constante mexida): 1 continuação, depois a pergunta com a nota do teto', r.ok && r1.continuou && !r2.continuou &&
      t.estado === 'pergunta' && t.voltasAuto === 1 && t.tetoAuto && t.tetoAuto.n === 1 && M.AUTO.MAX === 3, { r, r1, r2, e: t.estado, v: t.voltasAuto });
  }
  M.aplicarInterruptores({});
  conf('33BS constantes ligadas e PC_INSTRUCOES não cresceu', E.BOM_DIA.JUNTA_ENC === true && M.VOLTA_PERDIDA.HERDA === true && M.PC_INSTRUCOES.length === 2554, M.PC_INSTRUCOES.length);
  off = base;
}
{ // 33BT ("?" e "o que aconteceu?": aviso de pronta mostrava markdown cru e palavra cortada) — AVISO_LIMPO
  const M = await import('../src/pc.js');
  const md = '## Resumo\n\n**Pronto!**\n\n| Campanha | Gasto |\n|---|---|\n| Mel 800 g | 12,40 |\n\n- Pausei a campanha **Mel 800 g** no `Gerenciador`.\n\nCOMO FIZ: abri o Gerenciador e cliquei em pausar';
  const l = M.limparAviso(md);
  conf('33BT sem marcas de markdown, separador de tabela, "Resumo"/"Pronto!" e COMO FIZ', !/[#*`|]|---|Resumo|Pronto|COMO FIZ/.test(l) && /^Campanha · Gasto/.test(l) && /Pausei a campanha Mel 800 g no Gerenciador\./.test(l), l);
  const longo = 'Exportei os pedidos da semana para a planilha da cliente e conferi linha por linha os valores, o frete de cada pedido, a forma de pagamento e o status de entrega de todos eles';
  const c = M.limparAviso(longo);
  const palavra = c.replace(/…$/, '').split(' ').pop();
  conf('33BT cortado no fim de uma palavra (até 160, com "…")', c.length <= 160 && c.endsWith('…') && longo.split(' ').includes(palavra), c);
  conf('33BT linhas sem ponto viram "a · b"; só "Pronto!" fica como está', M.limparAviso('Feito:\n- 3 vídeos renomeados\n- 2 pastas novas') === '3 vídeos renomeados · 2 pastas novas' &&
    M.limparAviso('**Pronto!**') === 'Pronto!' && M.limparAviso('') === '', [M.limparAviso('Feito:\n- 3 vídeos renomeados\n- 2 pastas novas'), M.limparAviso('**Pronto!**')]);
  conf('33BT link e *ênfase* viram texto; "Resultado: X" com conteúdo fica', M.limparAviso('Resultado: subi o [vídeo](https://exemplo.com/v) *novo*.') === 'Resultado: subi o vídeo novo.', M.limparAviso('Resultado: subi o [vídeo](https://exemplo.com/v) *novo*.'));
  // Rota: o aviso de pronta e a novidade no chat saem limpos; a resposta guardada não muda.
  { const P = await setup(); const av = [];
    P.c.avisarCelular = async (t, ti, ex) => { av.push({ t, ti, ex }); return { ok: true }; };
    const pedido = 'Renomear todos os arquivos de vídeo da pasta de brutos do cliente seguindo o padrão data-cliente-assunto e conferir';
    const a = await T(P, { texto: pedido, tela: false, pc: L, revisar: false });
    await poll(P, K1);
    await P.rota(req({ id: a.id, estado: 'feita', resposta: '# Tarefa concluída\n\n**Renomeei 14 vídeos** no padrão pedido.\n\n| Antes | Depois |\n|---|---|\n| IMG_1.mp4 | 2026-12-18-x.mp4 |' }, K1), '/pc/resultado', U);
    const x = av.find(v => /tarefa pronta/.test(v.ti));
    const ped = x ? x.t.split(' — ')[0] : '';
    conf('33BT aviso de pronta: "Renomeei 14 vídeos no padrão pedido." sem # nem ** e pedido sem palavra cortada', x && /— Renomeei 14 vídeos no padrão pedido\. Antes · Depois/.test(x.t) && !/[#*|]/.test(x.t) &&
      ped.endsWith('…') && pedido.split(' ').includes(ped.replace(/…$/, '').split(' ').pop()), x);
    const v = await F(P, 'ver_tarefa_pc', { id: a.id });
    conf('33BT a resposta guardada (ver_tarefa_pc) continua inteira', /\*\*Renomeei 14 vídeos\*\*/.test(v.resposta || ''), v.resposta);
    const b = await T(P, { texto: 'listar as fotos novas', tela: false, pc: L, revisar: false });
    await poll(P, K1);
    off += 2000;   // a novidade precisa ser mais nova que o "visto" da última ferramenta
    await P.rota(req({ id: b.id, estado: 'feita', resposta: '## Resumo\n- **12 fotos** novas na pasta' }, K1), '/pc/resultado', U);
    const r = await F(P, 'perguntas_pc', {});
    conf('33BT novidade no chat também limpa', (r.novidades || []).some(n => n === b.id + ' PC do Leonardo: feita — 12 fotos novas na pasta'), r.novidades);
    // Desligado: volta ao de antes (cru, cortado no caractere).
    M.AVISO_LIMPO.ligado = false; av.length = 0;
    const d = await T(P, { texto: 'listar as pastas', tela: false, pc: L, revisar: false });
    await poll(P, K1);
    await P.rota(req({ id: d.id, estado: 'feita', resposta: '## Resumo\n**3 pastas**' }, K1), '/pc/resultado', U);
    const y = av.find(v => /tarefa pronta/.test(v.ti));
    M.AVISO_LIMPO.ligado = true;
    conf('33BT desligado (AVISO_LIMPO.ligado = false): aviso cru como antes', y && y.t.startsWith('listar as pastas — ## Resumo\n**3 pastas**'), y); }
  conf('33BT interruptor na lista branca (padrão true)', M.INTERR_PADRAO['AVISO_LIMPO.ligado'] === true && M.valorInterruptorOk('AVISO_LIMPO.ligado', false) === null, M.INTERR_PADRAO['AVISO_LIMPO.ligado']);
  conf('33BT PC_INSTRUCOES não cresceu', M.PC_INSTRUCOES.length === 2554, M.PC_INSTRUCOES.length);
}
{ // 33BU (18/12) conferência da lista branca do interruptor e dos nomes da documentação da noite: todo "OBJ.campo" de
  // INTERR_SIM / INTERR_NUM existe de verdade (objeto exportado e campo próprio), com o tipo esperado (boolean; número
  // dentro da faixa), e o interruptor mexe no MESMO objeto que o código usa. Os nomes citados nos itens 41+ do CLAUDE.md
  // e em servidor/DESFAZER-NOITE-18-12.md também existem no código.
  const E = await import('../src/esteira.js');
  const M = await import('../src/pc.js');
  const { readFileSync } = await import('node:fs');
  const ler = r => readFileSync(new URL(r, import.meta.url), 'utf8');
  const I22 = await import('../src/ideias.js');   // 22/12: ideias
  const T24b = await import('../src/tipo.js'); if (!process.env.COM_TIPO) Object.assign(T24b.TIPO, { OBJETIVO: true, PESADA: true, FAIXA: true });   // 24/12
  const T23 = await import('../src/trava.js');   // 23/12: trava do valor atual
  const C24 = await import('../src/comando.js');   // 24/12: comandos diretos
  const V24 = { ...(await import('../src/voltas.js')), ...(await import('../src/perguntas.js')), ...(await import('../src/porta.js')), ...(await import('../src/tapar.js')), ...(await import('../src/bloqueio.js')) };   // 24/12: voltas extras, perguntas e perguntas; 25/12: portatapar segredo
  const R23 = await import('../src/revisor.js'); consertos22(true);   // 22/12: 3 consertos (a conferência é do padrão do código)
  const objDe = o => (Object.prototype.hasOwnProperty.call(M, o) ? M[o] : Object.prototype.hasOwnProperty.call(E, o) ? E[o] : Object.prototype.hasOwnProperty.call(I22, o) ? I22[o] : Object.prototype.hasOwnProperty.call(R23, o) ? R23[o] : Object.prototype.hasOwnProperty.call(T23, o) ? T23[o] : Object.prototype.hasOwnProperty.call(C24, o) ? C24[o] : Object.prototype.hasOwnProperty.call(V24, o) ? V24[o] : T24b[o]);
  const PADRAO_NAO = ['CEDO.AGIR'];   // nasce desligado (só mede)
  const existe = n => { const [o, c] = n.split('.'); const x = objDe(o); return !!x && typeof x === 'object' && Object.prototype.hasOwnProperty.call(x, c); };
  const sim = M.INTERR_SIM, num = Object.keys(M.INTERR_NUM);
  const simRuins = sim.filter(n => !existe(n) || typeof objDe(n.split('.')[0])[n.split('.')[1]] !== 'boolean' || M.INTERR_PADRAO[n] !== !PADRAO_NAO.includes(n));
  conf('33BU todo nome de INTERR_SIM existe e é boolean (padrão true)', sim.length >= 30 && simRuins.length === 0, simRuins);
  const numRuins = num.filter(n => { if (!existe(n)) return true; const [o, c] = n.split('.'); const v = objDe(o)[c]; const f = M.INTERR_NUM[n];
    return typeof v !== 'number' || !Array.isArray(f) || f[0] > f[1] || M.valorInterruptorOk(n, v) !== null || M.valorInterruptorOk(n, f[0]) !== null || M.valorInterruptorOk(n, f[1]) !== null ||
      M.valorInterruptorOk(n, f[1] + 1) === null || M.valorInterruptorOk(n, true) === null; });
  conf('33BU todo nome de INTERR_NUM existe, é número e o padrão está dentro da faixa', num.length >= 20 && numRuins.length === 0, numRuins);
  conf('33BU lista branca = INTERR_SIM + INTERR_NUM, sem repetido', Object.keys(M.INTERR_PADRAO).length === sim.length + num.length && new Set(sim).size === sim.length && !sim.some(n => n in M.INTERR_NUM));
  // O interruptor mexe no objeto exportado (o mesmo que o código lê): vira cada boolean, confere, volta.
  const salvo = Object.fromEntries(sim.map(n => [n, false]));
  IDEIAS.ligado = true;
  M.aplicarInterruptores(salvo);
  const naoMudou = sim.filter(n => { const [o, c] = n.split('.'); return objDe(o)[c] !== false; });
  M.aplicarInterruptores({});
  const naoVoltou = sim.filter(n => { const [o, c] = n.split('.'); return objDe(o)[c] !== !PADRAO_NAO.includes(n); });
  if (!process.env.COM_IDEIAS) IDEIAS.ligado = false;
  if (!process.env.COM_CONSERTOS) consertos22(false);
  conf('33BU cada interruptor mexe no objeto que o código usa e volta ao padrão', naoMudou.length === 0 && naoVoltou.length === 0, { naoMudou, naoVoltou });
  const guardas = ['VIGIA.GUARDA', 'VIGIA.GUARDA_ANUNCIO', 'PC_DONO.ligado', 'INTERRUPTORES.ligado'];
  conf('33BU guardas fora da lista branca (e existem no código)', guardas.every(n => existe(n) && !(n in M.INTERR_PADRAO) && M.valorInterruptorOk(n, false) !== null), guardas.filter(n => !existe(n) || n in M.INTERR_PADRAO));
  // Nomes citados na documentação: OBJ.campo existe no objeto; identificador solto existe no código.
  const fonte = ler('../src/ideias.js') + ler('../src/esteira.js') + '\n' + ler('../src/pc.js');
  const nomesDoc = txt => { const out = new Set(); for (const m of txt.matchAll(/`([^`]+)`/g)) { const q = m[1];
    for (const x of q.matchAll(/\b([A-Z][A-Z_]{2,})\.([A-Za-z_]+)\b/g)) out.add(x[1] + '.' + x[2]);
    const id = q.match(/^(?:t\.)?([A-Za-z_][A-Za-z0-9_]*)(?:\(\))?$/); if (id) out.add(id[1]); } return [...out]; };
  const ruimDoc = nomes => nomes.filter(n => (n.includes('.') ? !existe(n) : !(/^[A-Z][A-Z_]+$/.test(n) ? objDe(n) !== undefined : new RegExp('\\b' + n + '\\b').test(fonte))));
  const claude = ler('../../CLAUDE.md');
  const ini = claude.indexOf('\n  41. '), fim = claude.indexOf('\n\n', ini);
  const secao = ini > 0 ? claude.slice(ini, fim > ini ? fim : undefined) : '';
  const nC = nomesDoc(secao).filter(n => n !== 'NOME.campo'), rC = ruimDoc(nC);
  conf('33BU nomes dos itens 41+ do CLAUDE.md existem no código', nC.length >= 30 && rC.length === 0, { n: nC.length, rC });
  const doc = ler('../DESFAZER-NOITE-18-12.md');
  const nD = nomesDoc(doc).filter(n => !['NOME.campo', 'pcInterruptores', 'ajustar_pc', 'interruptor'].includes(n)), rD = ruimDoc(nD);
  conf('33BU nomes do DESFAZER-NOITE-18-12.md existem no código', nD.length >= 30 && rD.length === 0, { n: nD.length, rD });
  conf('33BU todo nome de INTERR_SIM está na tabela do DESFAZER', sim.every(n => doc.includes('`' + n + '`')), sim.filter(n => !doc.includes('`' + n + '`')));
  conf('33BU PC_INSTRUCOES não cresceu', M.PC_INSTRUCOES.length === 2554, M.PC_INSTRUCOES.length);
}
{ // 33BV (revisor de 33BT): limparAviso rápido com resposta grande, nunca aviso vazio/"…", "erro"/"não consegui" ficam
  const M = await import('../src/pc.js');
  const t0 = Date.now();
  const grandes = ['-'.repeat(20000) + 'x', '|' + ' -'.repeat(10000) + 'x', '['.repeat(20000), '[a]('.repeat(5000), '\n'.repeat(20000), ('| a | b |\n|---|---|\n').repeat(1000)];
  const rs = grandes.map(g => M.limparAviso(g));
  conf('33BV resposta de 20 mil caracteres (só "-", "[", quebras, tabela) limpa em menos de 300 ms', Date.now() - t0 < 300, Date.now() - t0);
  conf('33BV linha só de "-" não vira só "…"', rs[0].length > 1 && rs[0] !== '…', rs[0]);
  conf('33BV só separador/cerca/COMO FIZ não vira aviso vazio', ['---', '```\n```', '\nCOMO FIZ: abri o site', '| :--- | ---: |'].every(x => M.limparAviso(x).replace(/[\s·…]/g, '')), ['---', '```\n```', '\nCOMO FIZ: abri o site'].map(x => M.limparAviso(x)));
  conf('33BV "Pronto!" + "Não consegui ... erro" mantém o erro', M.limparAviso('## Resumo\n**Pronto!**\nNão consegui subir o vídeo: erro 500') === 'Não consegui subir o vídeo: erro 500', M.limparAviso('## Resumo\n**Pronto!**\nNão consegui subir o vídeo: erro 500'));
  conf('33BV emoji fica; COMO FIZ no fim sai; separador com ":" sai', M.limparAviso('✅\n❌ Erro ao publicar') === '✅ · ❌ Erro ao publicar' &&
    M.limparAviso('Subi 3 vídeos.\n  COMO FIZ: abri o site') === 'Subi 3 vídeos.' && M.limparAviso('| A | B |\n| :--- | ---: |\n| 1 | 2 |') === 'A · B · 1 · 2', M.limparAviso('Subi 3 vídeos.\n  COMO FIZ: abri o site'));
  conf('33BV texto com "---" no meio da frase fica', M.limparAviso('subi a versão --- nova') === 'subi a versão --- nova', M.limparAviso('subi a versão --- nova'));
  conf('33BV PC_INSTRUCOES não cresceu', M.PC_INSTRUCOES.length === 2554, M.PC_INSTRUCOES.length);
}
{ // 33CA (pedido dele: "rode no Chrome em algumas abas enquanto eu mexo no PC... a não ser que eu fale que está liberado"):
  // SEM_ABA volta para a tela (e o PC fica 30 min sem abas); PC liberado manda liberado: true; liberar_pc no tarefa_no_pc.
  const E = await import('../src/esteira.js');
  const M = await import('../src/pc.js');
  const base0 = off;
  const nav1 = 'Abra a Shopee no navegador e confira os pedidos de hoje';
  const nav2 = 'Abra o site exemplo.com.br no Chrome e confira o preço do kit';
  const nav3 = 'Abra o TikTok no navegador e confira os comentários novos';
  const mouse = 'Abra o programa no Windows e organize os arquivos da área de trabalho com o mouse';
  const A2 = { abas: 2 };
  const fimR = (P, k, corpo) => P.rota(req(corpo, k), '/pc/resultado', U);
  const idDe = async (P, ap) => (await P.pcs()).find(p => p.apelido === ap).id;
  let P = await setup();
  let avisos = 0; P.c.avisarCelular = async () => { avisos++; };
  const idL = await idDe(P, L);
  await poll(P, K1, A2);
  const b1 = await T(P, { texto: nav1, pc: L, tela: true });
  const b2 = await T(P, { texto: nav2, pc: L, tela: true });
  const m = await T(P, { texto: mouse, pc: L, tela: true });
  let p = (await poll(P, K1, A2)).o.tarefas;
  const i1 = p.find(x => x.id === b1.id), i2 = p.find(x => x.id === b2.id), im = p.find(x => x.id === m.id);
  conf('33CA abas 2: as 2 de navegador rodam juntas em abas e a de arquivo/mouse usa a trava da tela', p.length === 3 && i1 && i1.aba && i2 && i2.aba && im && !im.aba && !im.liberado && !i1.liberado, p);
  // SEM_ABA: a 1ª (com sessão) volta para a fila como tarefa de tela comum
  avisos = 0;
  const r1 = await fimR(P, K1, { id: b1.id, estado: 'feita', sessao: 'sessao-aba-0001', resposta: 'Abri a Shopee e vi 3 pedidos.\nSEM_ABA: a extensão não conectou' });
  const v1 = await ver(P, b1.id);
  const t1 = (await P.tarefas()).find(x => x.id === b1.id);
  conf('33CA SEM_ABA não vira entrega: volta para a fila esperando a tela, sem aba, 1 volta automática', r1.o.sem_aba === true && v1.estado === 'fila' && !!v1.esperando_tela &&
    !t1.aba && !!t1.semAba && t1.voltasAuto === 1 && /extensão não conectou/.test(t1.semAba) && !E.soNavegador(t1), [r1.o, v1.estado, t1.voltasAuto]);
  conf('33CA SEM_ABA: PC sem abas por 30 min e nada no celular', (await P.abasDoPc(idL)) === 0 && avisos === 0, avisos);
  let e = await F(P, 'estado_pc', {});
  let pcL = e.pcs.find(x => x.apelido === L);
  conf('33CA estado_pc mostra abas_off_ate (e não "abas: x de N") no castigo', !!pcL.abas_off_ate && !('abas' in pcL), pcL);
  // a 2ª manda só o campo sem_aba, sem sessão → vai de novo como nova, com o que já fez no texto
  const r2 = await fimR(P, K1, { id: b2.id, estado: 'erro', resposta: 'Abri o site, preço R$ 10.', sem_aba: 'Playwriter fora do ar' });
  conf('33CA campo sem_aba também volta para a fila', r2.o.sem_aba === true && (await ver(P, b2.id)).estado === 'fila', r2.o);
  // tarefa sem aba que escreve SEM_ABA é entrega comum
  const rm = await fimR(P, K1, { id: m.id, estado: 'feita', resposta: 'Organizei.\nSEM_ABA: nada' });
  conf('33CA tarefa sem aba com SEM_ABA: entrega comum', !rm.o.sem_aba && (await ver(P, m.id)).estado === 'feita', rm.o);
  p = (await poll(P, K1, A2)).o.tarefas;
  const c1 = p.find(x => x.id === b1.id);
  conf('33CA tela livre: a do SEM_ABA continua na mesma sessão pela tela normal, com o que já fez e sem aba', p.length === 1 && c1 && c1.tipo === 'continuar' && !c1.aba &&
    /tela normal/.test(c1.texto) && /3 pedidos/.test(c1.texto) && !/SEM_ABA/.test(c1.texto) && c1.sessao === 'sessao-aba-0001', p);
  const nb = await T(P, { texto: nav3, pc: L, tela: true });
  conf('33CA no castigo, a próxima de navegador espera a tela (não tenta aba)', !!nb.esperando_tela && /tela do PC/.test(nb.aviso || ''), nb);
  await res(P, K1, b1.id);
  p = (await poll(P, K1, A2)).o.tarefas;
  const n2 = p.find(x => x.id === b2.id);
  conf('33CA sem sessão: volta como nova, sem aba, com a tentativa anterior no texto', p.length === 1 && n2 && n2.tipo === 'nova' && !n2.aba && /tentativa anterior em aba/.test(n2.texto) && /R\$ 10/.test(n2.texto), p);
  const tb1 = (await P.tarefas()).find(x => x.id === b1.id);
  conf('33CA a continuação pela tela entrega normal (feita, 1 volta só)', tb1.estado === 'feita' && tb1.voltasAuto === 1, [tb1.estado, tb1.voltasAuto]);
  off += 31 * 60e3;
  e = await F(P, 'estado_pc', {}); pcL = e.pcs.find(x => x.apelido === L);
  conf('33CA depois de 30 min o PC volta a ter abas', (await P.abasDoPc(idL)) === 2 && !pcL.abas_off_ate, pcL);
  // 24/12: o próprio PC conferiu (sem_aba_min): castigo curto; valor torto ou maior fica no normal
  P = await setup(); const idC = await idDe(P, L); await poll(P, K1, A2);
  const cx = await T(P, { texto: nav1, pc: L, tela: true }); await poll(P, K1, A2);
  const rc = await fimR(P, K1, { id: cx.id, estado: 'feita', resposta: 'SEM_ABA: a janela do Chrome está fechada neste PC', sem_aba_min: 5 });
  const dentro = await P.abasDoPc(idC); off += 6 * 60e3;
  conf('33CA conferido pelo PC: volta para a fila e fica sem abas só 5 min', rc.o.sem_aba === true && dentro === 0 && (await P.abasDoPc(idC)) === 2, [rc.o, dentro]);
  conf('33CA castigoAba: 5 → 5 min; 999, 0, texto ou nada → 30 min', E.castigoAba(5) === 300e3 && [999, 0, '5', undefined, NaN].every(x => E.castigoAba(x) === E.ABAS.CASTIGO_MS));
  conf('33CA motivos do PC contam como navegador quebrado, não como coisa só da tarefa', ['a janela do Chrome está fechada neste PC', 'a extensão não conectou em 12 s, com o Chrome aberto (deve ser a janela de outra conta)', 'a porta 19988 do Playwriter está com outro programa'].every(x => !E.semAbaSoDela(x)));
  off = base0;
  // PC liberado
  P = await setup();
  await poll(P, K1, {});
  const idL2 = await idDe(P, L);
  const lb = await F(P, 'ajustar_pc', { pc: L, liberado: true });
  const ate = await P.liberadoAte(idL2);
  conf('33CA ajustar_pc liberado: 3 h por padrão', lb.ok && !!lb.liberado_ate && Math.abs(ate - Date.now() - 3 * 3600e3) < 5000, lb);
  const lt = await T(P, { texto: mouse, pc: L, tela: true });
  const la = await T(P, { texto: 'Renomeie os arquivos da pasta Fotos', pc: L, tela: false });
  p = (await poll(P, K1, {})).o.tarefas;
  conf('33CA liberado: tarefa de tela vai com liberado: true; a de arquivo não', p.find(x => x.id === lt.id).liberado === true && !p.find(x => x.id === la.id).liberado, p);
  conf('33CA liberado: itemContinuar também manda', P.itemContinuar({ id: 'x', pc: idL2 }, 'continue').liberado === true && !P.itemContinuar({ id: 'y', pc: await idDe(P, G) }, 'continue').liberado);
  e = await F(P, 'estado_pc', {}); pcL = e.pcs.find(x => x.apelido === L);
  const d = await E.dadosPainel(P);
  conf('33CA estado_pc mostra liberado_ate e o painel "Liberado para usar a tela até"', !!pcL.liberado_ate && /Liberado para usar a tela até \d\d:\d\d/.test(E.painelHtml(d)) && !e.pcs.find(x => x.apelido === G).liberado_ate, pcL);
  // abas cheias + liberado: a de navegador usa a trava da tela em vez de esperar
  await res(P, K1, lt.id); await res(P, K1, la.id);
  await poll(P, K1, A2);
  const x1 = await T(P, { texto: nav1, pc: L, tela: true }), x2 = await T(P, { texto: nav2, pc: L, tela: true }), x3 = await T(P, { texto: nav3, pc: L, tela: true });
  p = (await poll(P, K1, A2)).o.tarefas;
  const ix3 = p.find(x => x.id === x3.id);
  conf('33CA liberado com as abas cheias: a 3ª de navegador não espera, usa a tela (com liberado)', !x1.esperando_tela && !x2.esperando_tela && !x3.esperando_tela && ix3 && !ix3.aba && ix3.liberado === true, [x3, p]);
  await res(P, K1, x1.id); await res(P, K1, x2.id); await res(P, K1, x3.id);
  off += 3 * 3600e3 + 60e3;
  const vt = await T(P, { texto: mouse, pc: L, tela: true });
  p = (await poll(P, K1, {})).o.tarefas;
  conf('33CA liberado vence sozinho em 3 h', (await P.liberadoAte(idL2)) === 0 && !p.find(x => x.id === vt.id).liberado, p);
  await res(P, K1, vt.id);
  off = base0;
  await F(P, 'ajustar_pc', { pc: L, liberado: true, horas: 20 });
  const ate12 = await P.liberadoAte(idL2);
  const desl = await F(P, 'ajustar_pc', { pc: L, liberado: false });
  const ft = await T(P, { texto: mouse, pc: L, tela: true });
  p = (await poll(P, K1, {})).o.tarefas;
  conf('33CA horas acima de 12 vale 12; liberado: false desliga na hora', Math.abs(ate12 - Date.now() - 12 * 3600e3) < 5000 && desl.ok && desl.liberado === false && (await P.liberadoAte(idL2)) === 0 && !p.find(x => x.id === ft.id).liberado, [desl, p]);
  await res(P, K1, ft.id);
  // PC de outra pessoa: recusado
  await ligar(P, K3, 'DESKTOP-OUTRO', 'PC Visita');
  await F(P, 'ajustar_pc', { pc: 'PC Visita', dele: false });
  const fora = await F(P, 'ajustar_pc', { pc: 'PC Visita', liberado: true });
  const fora2 = await T(P, { texto: mouse, pc: 'PC Visita', tela: true, liberar_pc: true });
  conf('33CA PC de outra pessoa: liberado e liberar_pc recusados', !!fora.erro && !!fora2.erro && !fora2.id && (await P.liberadoAte(await idDe(P, 'PC Visita'))) === 0, [fora, fora2]);
  // liberar_pc no tarefa_no_pc
  const lp = await T(P, { texto: mouse, pc: L, tela: true, liberar_pc: true });
  p = (await poll(P, K1, {})).o.tarefas;
  conf('33CA tarefa_no_pc com liberar_pc: libera o PC por 3 h e a tarefa já vai com liberado', !!lp.id && p.find(x => x.id === lp.id).liberado === true && Math.abs((await P.liberadoAte(idL2)) - Date.now() - 3 * 3600e3) < 5000, p);
  await res(P, K1, lp.id);
  // tudo desligado: igual a antes
  E.LIBERADO.ligado = false; E.ABAS.VOLTA_TELA = false;
  const ds = await F(P, 'ajustar_pc', { pc: L, liberado: true });
  const dt = await T(P, { texto: mouse, pc: L, tela: true });
  p = (await poll(P, K1, A2)).o.tarefas;
  e = await F(P, 'estado_pc', {}); pcL = e.pcs.find(x => x.apelido === L);
  conf('33CA LIBERADO.ligado = false: ajustar recusa, nada de liberado (mesmo guardado) nem liberado_ate', !!ds.erro && !p.find(x => x.id === dt.id).liberado && !pcL.liberado_ate, [ds, pcL]);
  await res(P, K1, dt.id);
  const db = await T(P, { texto: nav1, pc: L, tela: true });
  p = (await poll(P, K1, A2)).o.tarefas;
  const dr = await fimR(P, K1, { id: db.id, estado: 'feita', resposta: 'Pronto.\nSEM_ABA: x' });
  conf('33CA ABAS.VOLTA_TELA = false: SEM_ABA vira entrega comum e o PC segue com abas', !!p.find(x => x.id === db.id).aba && !dr.o.sem_aba && (await ver(P, db.id)).estado === 'feita' && (await P.abasDoPc(idL2)) === 2, [dr.o]);
  E.LIBERADO.ligado = true; E.ABAS.VOLTA_TELA = true;
  conf('33CA interruptores na lista branca e na tabela do DESFAZER', M.INTERR_SIM.includes('ABAS.VOLTA_TELA') && M.INTERR_SIM.includes('LIBERADO.ligado'));
  conf('33CA PC_INSTRUCOES não cresceu', M.PC_INSTRUCOES.length === 2554, M.PC_INSTRUCOES.length);
  off = base0;
}
{ const M = await import('../src/pc.js'); // 33CB (19/12, modo abas): o pedido de print de tarefa em aba é foto da própria aba pelo Playwriter, não print da tela
  const naAba = M.textoPrint({ aba: 'Herbomel · x' }), naTela = M.textoPrint({});
  conf('33CB tarefa em aba: print vira foto da própria aba (Playwriter), sem print da tela', /SUA aba/.test(naAba) && /Playwriter/.test(naAba) && /sem print da tela/.test(naAba));
  conf('33CB tarefa de tela: texto antigo', /^Tire um print da tela/.test(naTela));
  M.PRINT_PROVA.ABA = false;
  conf('33CB PRINT_PROVA.ABA = false volta ao texto antigo', /^Tire um print da tela/.test(M.textoPrint({ aba: 'x' })));
  M.PRINT_PROVA.ABA = true;
  conf('33CB interruptor na lista branca', M.INTERR_SIM.includes('PRINT_PROVA.ABA'));
}
console.log(`\nServidor do conector do PC: ${ok} de ${total} certos (${Math.floor(100 * ok / total)}%)`);
process.exit(ok === total ? 0 : 1);

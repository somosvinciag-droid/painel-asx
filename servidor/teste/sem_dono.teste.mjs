// Tarefa sem dono (24/12): o PC cai, volta, reinicia, manda o fim atrasado ou duas vezes. Nenhuma tarefa pode ficar
// presa, segurar a vaga da tela, perder o resultado ou ser feita duas vezes. Rodar: node servidor/teste/sem_dono.teste.mjs
// Textos inventados: este repositório é público. O "PC" daqui executa de mentira e conta quantas vezes fez cada tarefa.
import { ParteDoPC } from '../src/pc.js';
import { IDEIAS } from '../src/ideias.js';
import { vigiar } from '../src/esteira.js';
let off = 0; const real = Date.now; Date.now = () => real() + off;
const rst = globalThis.setTimeout; globalThis.setTimeout = (f, ms) => rst(f, Math.max(1, ms / 1000));
const sha256 = async s => Buffer.from(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(s))).toString('hex');
const U = { json: (o, st = 200) => ({ st, o }), sha256, iguais: (a, b) => a === b };
const K = 'a'.repeat(40), L = 'PC do Leonardo', S = 'sessao-12345678', MIN = 60e3, H = 60 * MIN;
const req = body => ({ url: 'https://teste.exemplo/x', json: async () => body, headers: { get: () => 'Bearer ' + K } });
let total = 0, ok = 0;
const conf = (n, c, d) => { total++; if (c) ok++; console.log((c ? '  CERTO  ' : '  ERRADO ') + n + (c ? '' : '  ' + String(JSON.stringify(d)).slice(0, 500))); };
async function novo() {
  off = 0;
  const m = new Map(), av = [];
  const s = { async get(k) { return structuredClone(m.get(k)); }, async delete(k) { [].concat(k).forEach(x => m.delete(x)); },
    async put(k, v) { for (const [a, b] of typeof k === 'object' ? Object.entries(k) : [[k, v]]) m.set(a, structuredClone(b)); } };
  const P = new ParteDoPC({ ctx: { storage: s }, avisarCelular: async (x, t) => { av.push(t + ': ' + x); return { ok: true }; } });
  const r = await P.rota(req({ chave: K, nome: 'Leonardo' }), '/pc/registrar', U); await P.ferramenta('ligar_pc', { codigo: r.o.codigo, apelido: L }, U);
  const poll = async ids => (await P.rota(req({ versao: 'agente 1.16.0 · editor 2.31.0', rodando: 0, livres: 9, ids }), '/pc/pedidos', U)).o.tarefas;
  return { P, m, av, poll,
    passo: (id, linha = 'O PC começou a tarefa.') => P.rota(req({ id, linha, sessao: S }), '/pc/andamento', U),
    fim: (id, resposta = 'Pronto.', estado = 'feita', x = {}) => P.rota(req({ id, estado, resposta, sessao: S, ...x }), '/pc/resultado', U),
    t: async id => (await P.tarefas()).find(x => x.id === id),
    manda: (texto, x = {}) => P.ferramenta('tarefa_no_pc', { pc: L, texto, tela: false, revisar: false, ...x }, U),
    cancela: id => P.ferramenta('cancelar_tarefa_pc', { id }, U), responde: (id, texto) => P.ferramenta('responder_tarefa_pc', { id, texto }, U) };
}
// várias buscas seguidas, sem a tarefa (o conector reiniciou e não sabe dela): devolve o que ele receberia
async function buscas(X, ids, n = 6, passo = MIN) { const l = [], tem = new Set(ids);   // o que chega de novo ele passa a ter
  for (let i = 0; i < n; i++) { off += passo; const p = await X.poll([...tem]); l.push(...p); p.forEach(x => tem.add(x.id)); await vigiar(X.P, Date.now()); } return l; }
const LER = 'SÓ LEITURA. Leia a planilha de teste da Loja A e diga o total', FAZ = 'Publique o texto de teste no painel da Loja A';
const telaLivre = async X => !(await X.P.telaDe('pc1'));
IDEIAS.ligado = true;

{ console.log('1. Pegou e caiu antes de avisar que começou');
  const X = await novo(), a = await X.manda(FAZ, { tela: true }); await X.poll([]); await X.poll([a.id]);   // o PC disse que tem: recebeu
  off += 5 * MIN; const l = await buscas(X, []);
  const it = l.find(x => x.id === a.id), t = await X.t(a.id);
  conf('tarefa que muda algo: se volta a sair, avisa que pode já ter sido feita', t.estado === 'erro' || (it && /pode j[áa] ter/i.test(it.texto)), { estado: t.estado, texto: it && it.texto.slice(-200) });
  conf('não fica presa', !!it || t.estado === 'erro', t.estado);
  const Y = await novo(), b = await Y.manda(FAZ, { tela: true }); await Y.poll([]); off += 100e3;   // a resposta se perdeu no caminho: nunca chegou
  const l2 = await buscas(Y, []), i2 = l2.find(x => x.id === b.id);
  conf('a que nunca chegou ao PC sai de novo igual, sem susto', i2 && !/pode j[áa] ter/i.test(i2.texto), i2);
}
for (const [quanto, ms] of [['3 min', 3.2 * MIN], ['3 horas', 3 * H]]) {
  console.log('2. Caiu no meio e voltou depois de ' + quanto);
  const X = await novo(), a = await X.manda(FAZ, { tela: true }); await X.poll([]); await X.passo(a.id); await X.passo(a.id, 'Abri o painel');
  const b = await X.manda('Leia o painel de teste da Loja A', { tela: true });
  off += ms; const l = await buscas(X, [], 5), t = await X.t(a.id);
  conf('publicar: não é refeita sozinha e fecha com explicação', !l.some(x => x.id === a.id) && t.estado === 'erro' && /confira/.test(t.resposta), { t, l });
  conf('a próxima da tela começa', l.some(x => x.id === b.id), l);
  const Y = await novo(), c = await Y.manda(LER); await Y.poll([]); await Y.passo(c.id); off += ms; const l2 = await buscas(Y, [], 5);
  conf('só leitura: continua de onde parou, uma vez', l2.filter(x => x.id === c.id && x.tipo === 'continuar').length === 1, l2);
}
{ console.log('3. Fim atrasado de tarefa já dada como perdida');
  const X = await novo(), a = await X.manda(FAZ); await X.poll([]); await X.passo(a.id); off += 4 * MIN; await buscas(X, [], 3);
  const antes = (await X.t(a.id)).estado; await X.fim(a.id, 'Publicado na Loja A.');
  conf('o resultado entra no lugar do erro', antes === 'erro' && (await X.t(a.id)).estado === 'feita' && /Publicado/.test((await X.t(a.id)).resposta), await X.t(a.id));
  const Y = await novo(), c = await Y.manda(LER); await Y.poll([]); await Y.passo(c.id); off += 4 * MIN;
  await Y.P.conferirIds('pc1', []);                              // dada como perdida: a continuação está guardada para sair
  await Y.fim(c.id, 'O total da planilha é 5.', 'feita', { gasto: { entrada: 10, custo_usd: 0.1 } });
  const l = await buscas(Y, [], 3), t = await Y.t(c.id);
  conf('chegou o fim: a continuação guardada não roda de novo', !l.some(x => x.id === c.id) && t.estado === 'feita', { l, e: t.estado });
}
{ console.log('4. Resultado entregue duas vezes');
  for (const [nome, extra] of [['com gasto', { gasto: { entrada: 10, custo_usd: 0.1 } }], ['sem gasto', {}]]) {
    const X = await novo(), a = await X.manda(FAZ); await X.poll([]); await X.passo(a.id);
    const Q = 'Em qual painel publico? 1) Azul 2) Verde';
    await X.fim(a.id, Q, 'pergunta', extra); await X.responde(a.id, '1'); const l = await buscas(X, [], 1, 1000); await X.poll([a.id]);
    await X.fim(a.id, Q, 'pergunta', extra);                     // o mesmo fim, reenviado
    const t = await X.t(a.id);
    conf('pergunta já respondida não volta a perguntar (' + nome + ')', l.length === 1 && t.estado !== 'pergunta', t.estado);
    const Y = await novo(), b = await Y.manda(FAZ, { tela: true }); await Y.poll([]); await Y.passo(b.id);
    const E = 'Erro 503: service unavailable'; await Y.fim(b.id, E, 'erro', extra); await Y.poll([]); await Y.poll([b.id]); await Y.fim(b.id, E, 'erro', extra);
    const u = await Y.t(b.id);
    conf('erro passageiro repetido não fecha a que já está tentando de novo (' + nome + ')', u.estado === 'fila' && !(await telaLivre(Y)), u.estado);
  }
  // repetido enquanto a resposta dele ainda não saiu para o PC: a resposta não se perde
  const W = await novo(), w = await W.manda(FAZ); await W.poll([]); await W.passo(w.id); await W.fim(w.id, 'Publico? 1) Sim 2) Não', 'pergunta'); await W.responde(w.id, '1');
  await W.fim(w.id, 'Publico? 1) Sim 2) Não', 'pergunta'); const lw = await W.poll([]);
  conf('a resposta dele que estava guardada sai uma vez e a pergunta não reabre', (await W.t(w.id)).estado === 'fila' && lw.filter(x => x.id === w.id && x.tipo === 'continuar').length === 1, lw);
  const X = await novo(), a = await X.manda(FAZ); await X.poll([]); await X.passo(a.id); await X.fim(a.id, 'Publicado.'); const n = X.av.length; await X.fim(a.id, 'Publicado.');
  conf('feita repetida: segue feita e sem aviso novo no celular', (await X.t(a.id)).estado === 'feita' && X.av.length === n, X.av);
  // a mesma resposta em outra rodada (de verdade) continua valendo
  const Z = await novo(), z = await Z.manda(FAZ); await Z.poll([]); await Z.passo(z.id); await Z.fim(z.id, 'Continuo? 1) Sim 2) Não', 'pergunta'); await Z.responde(z.id, '1');
  await buscas(Z, [], 1, 1000); await Z.passo(z.id); await Z.fim(z.id, 'Continuo? 1) Sim 2) Não', 'pergunta');
  conf('a mesma pergunta numa rodada nova chega a ele', (await Z.t(z.id)).estado === 'pergunta', (await Z.t(z.id)).estado);
}
{ console.log('5. Cancelada');
  const X = await novo(), a = await X.manda(FAZ, { tela: true }); await X.cancela(a.id); const l = await buscas(X, [], 2);   // o PC estava fora: nada tinha saído
  conf('cancelada antes de sair: não é entregue ao PC', !l.some(x => x.id === a.id && x.tipo !== 'cancelar'), l);
  const Y = await novo(), b = await Y.manda(FAZ, { tela: true }); await Y.poll([]); await Y.passo(b.id); await Y.cancela(b.id); await Y.poll([b.id]);
  await Y.fim(b.id, 'Publicado mesmo assim.', 'feita'); const t = await Y.t(b.id);
  conf('fim que chega depois: segue cancelada, com o texto guardado, e a tela fica livre', t.estado === 'cancelada' && /mesmo assim/.test(t.resposta) && await telaLivre(Y), t);
  const l2 = await buscas(Y, [], 3); conf('e nada dela volta a sair', !l2.some(x => x.id === b.id), l2);
}
{ console.log('6. PC fora com muita tarefa guardada');
  const X = await novo(), ids = []; for (let i = 0; i < 30; i++) ids.push((await X.manda('Leia o arquivo de teste número ' + i)).id);
  off += 10 * MIN; const l = await buscas(X, [], 8), foi = new Set(l.map(x => x.id));
  conf('as 30 chegam ao PC quando ele volta', ids.every(i => foi.has(i)), { faltam: ids.filter(i => !foi.has(i)).length });
  const vezes = {}; l.forEach(x => vezes[x.id] = (vezes[x.id] || 0) + 1);
  conf('a que não estava guardada não fica "na fila" para sempre', !(await X.P.tarefas()).some(t => t.estado === 'fila' && !t.entregue), (await X.P.tarefas()).filter(t => t.estado === 'fila' && !t.entregue).length);
  // o servidor reiniciou entre gravar a tarefa e pôr na entrega
  const Y = await novo(), a = await Y.manda(FAZ, { tela: true }); Y.m.set('pcFila:pc1', []); const l2 = await buscas(Y, [], 4);
  conf('tarefa de tela que sumiu da entrega volta a sair (não trava a tela)', l2.some(x => x.id === a.id), l2);
}
{ console.log('7. Tarefa que esperou a vez da tela por 7 h com o PC ligado');
  const X = await novo(), a = await X.manda(FAZ, { tela: true }); await X.poll([]); await X.passo(a.id); const b = await X.manda('Leia o painel de teste da Loja A', { tela: true });
  for (let i = 0; i < 14; i++) { off += 30 * MIN; await X.P.conferirIds('pc1', [a.id]); await X.P.s.put('pcVisto:pc1', Date.now()); }
  await X.fim(a.id, 'Publicado.'); const l = await buscas(X, [], 1, 1000);
  conf('começa quando a tela libera (não vence como "PC desligado")', l.some(x => x.id === b.id) && (await X.t(b.id)).estado === 'fila', await X.t(b.id));
  const Y = await novo(), c = await Y.manda(FAZ, { tela: true }), d = await Y.manda('Publique outro texto de teste na Loja A', { tela: true }); await Y.poll([]); await Y.passo(c.id);
  off += 7 * H; const l2 = await buscas(Y, [], 4);
  conf('com o PC 7 h fora, pedido velho continua vencendo (não publica fora de hora)', !l2.some(x => x.id === d.id) && (await Y.t(d.id)).estado === 'erro', await Y.t(d.id));
}
{ console.log('8. O "cancelar" se perdeu no caminho');
  const X = await novo(), a = await X.manda(FAZ, { tela: true }); await X.poll([]); await X.passo(a.id); await X.cancela(a.id); X.m.set('pcFila:pc1', []);
  let l = []; for (let i = 0; i < 12; i++) { off += MIN; l.push(...await X.poll([a.id])); }
  conf('repete o cancelar enquanto o PC diz que tem a tarefa, no máximo 3 vezes', l.length >= 1 && l.length <= 3 && l.every(x => x.tipo === 'cancelar' && x.id === a.id), l);
}
{ console.log('9. O conserto não pode atrapalhar');
  const X = await novo(), a = await X.manda(FAZ); await X.poll([]); await X.passo(a.id); const E = 'O Claude não está instalado neste PC.';
  await X.fim(a.id, E, 'erro'); await X.responde(a.id, 'tente agora'); let n = 0;   // rodada nova com o MESMO erro e sem andamento
  for (let i = 0; i < 12 && (await X.t(a.id)).estado === 'fila'; i++) { off += MIN; if ((await X.poll([])).length) { n++; await X.fim(a.id, E, 'erro'); } }
  conf('erro igual numa rodada nova sem andamento: acaba chegando a ele, não some', (await X.t(a.id)).estado === 'erro' && n <= 3, { n, t: await X.t(a.id) });
  const Y = await novo(), ids = []; for (let i = 0; i < 3; i++) ids.push((await Y.manda('Leia o arquivo de teste ' + i)).id);
  const l = await buscas(Y, [], 6); conf('uso normal: cada tarefa sai uma vez só', l.length === 3, l.length);
  await Y.P.ferramenta('ajustar_pc', { interruptor: 'SEM_DONO.ligado', valor: false }, U);
  const Z = await Y.manda(FAZ, { tela: true }); await Y.cancela(Z.id); const l2 = await Y.poll([]);
  conf('interruptor desligado: volta ao jeito de antes', l2.some(x => x.id === Z.id && x.tipo === 'nova'), l2);
}
console.log('\nTarefa sem dono: ' + ok + ' de ' + total + ' certos');
process.exit(ok === total ? 0 : 1);

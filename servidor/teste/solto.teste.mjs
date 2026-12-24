// Trabalho solto (24/12): a tarefa fica sem IA enquanto o comando demorado roda e volta à mesma conversa. Lado do servidor.
// Rodar: node servidor/teste/solto.teste.mjs. Textos inventados: este repositório é público.
import { Central } from '../src/index.js';
import { SOLTO, textoSolto, trabalhoDe, limitePesada, tetoDoPedido } from '../src/tipo.js';
import { IDEIAS } from '../src/ideias.js';
import { vigiar } from '../src/esteira.js';
IDEIAS.ligado = false;
let off = 0; const real = Date.now; Date.now = () => real() + off;
const rst = globalThis.setTimeout; globalThis.setTimeout = (f, ms) => rst(f, Math.max(1, ms / 1000));
const sha256 = async s => Buffer.from(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(s))).toString('hex');
const U = { json: (o, st = 200) => ({ st, o }), sha256, iguais: (a, b) => a === b };
const K = 'a'.repeat(40), L = 'PC do Leonardo', S = 'sessao-12345678', MIN = 60e3;
const req = (body, chave) => ({ url: 'https://teste.exemplo/x', json: async () => body, headers: { get: () => chave ? 'Bearer ' + chave : '' } });
let total = 0, ok = 0;
const conf = (n, c, d) => { total++; if (c) ok++; else console.log('  ERRADO ' + n + '  ' + String(JSON.stringify(d)).slice(0, 700)); };
const m = new Map(), av = [];
const C = new Central({ storage: { async get(k) { return structuredClone(m.get(k)); }, async put(k, v) { for (const [a, b] of typeof k === 'object' ? Object.entries(k) : [[k, v]]) m.set(a, structuredClone(b)); },
  async delete(k) { [].concat(k).forEach(x => m.delete(x)); } }, waitUntil() {} }, {});
C.avisarCelular = async (texto, titulo) => { av.push(titulo + ': ' + texto); };
const P = C.pc;
{ const r = await P.rota(req({ chave: K, nome: 'Leonardo' }), '/pc/registrar', U); await P.ferramenta('ligar_pc', { codigo: r.o.codigo, apelido: L }, U); }
const poll = async (ids, x = {}) => (await P.rota(req({ abas: 0, versao: 'agente 1.16.0 · editor 2.30.0', nome: 'x', rodando: 0, livres: 9, solto: true, ids, ...x }, K), '/pc/pedidos', U)).o.tarefas;
const passo = (id, linha, x = {}) => P.rota(req({ id, linha, sessao: S, ...x }, K), '/pc/andamento', U);
const fim = (id, resposta, estado = 'feita', x = {}) => P.rota(req({ id, estado, resposta, sessao: S, ...x }, K), '/pc/resultado', U);
const t = async id => (await P.tarefas()).find(x => x.id === id);
const manda = async a => { const p = P.ferramenta('tarefa_no_pc', { pc: L, ...a }, U); let l = []; for (let i = 0; i < 40 && !l.length; i++) l = await poll([]); return [l[0], p]; };

const [item, p1] = await manda({ texto: 'Converta os 40 vídeos da pasta de testes em cópias leves', tela: false });
conf('1 a tarefa de arquivos sai podendo soltar', item && item.solto === true, item);
const id = item.id;
await passo(id, 'O PC começou a tarefa.'); await passo(id, 'Rodando no computador: script');
const nAntes = (await t(id)).progresso.length, comecou = Date.now();
// 70 min sozinha, com sinal de vida a cada 2 min
let cancelou = false, avisosAntes = av.length;
for (let i = 1; i <= 35; i++) {
  off += 2 * MIN;
  const r = await passo(id, 'Trabalhando sozinha no PC, sem IA, há ' + 2 * i + ' min: leve.py | ' + i + ' de 40', { solto: { desde: comecou, n: 1, previsto: 75 } });
  cancelou = cancelou || !!r.o.cancelar;
  await poll([id]); await vigiar(P, Date.now());
}
let x = await t(id);
conf('2 70 min sozinha: não pausa, não empurra, não avisa que travou', !cancelou && x.estado === 'rodando' && !x.pausada && !x.empurrou && !av.slice(avisosAntes).some(a => /trav|parad/i.test(a)), { x, av });
conf('2 o andamento é uma linha que se atualiza', x.progresso.length === nAntes + 1 && /35 de 40/.test(x.progresso.at(-1)), x.progresso);
let v = await P.ferramenta('ver_tarefa_pc', { id, esperar: false }, U);
conf('3 a previsão conta o trabalho solto', /sozinha no PC há 70 min, sem IA/.test(v.previsao) && /uns 75 min/.test(v.previsao), v);
conf('3 texto: passou da conta, sem conta, e 2 comandos', /passou/.test(textoSolto({ desde: Date.now() - 9 * MIN, n: 1, previsto: 5 })) && !/conta/.test(textoSolto({ desde: Date.now(), n: 1, previsto: 0 })) && /2 comandos/.test(textoSolto({ desde: Date.now(), n: 2, previsto: 0 })));
await passo(id, 'O PC começou a tarefa.');
x = await t(id);
conf('4 a conversa voltou: deixa de estar sozinha', !x.solto && !/sozinha/.test((await P.ferramenta('ver_tarefa_pc', { id, esperar: false }, U)).previsao || ''), x);
await fim(id, 'Pronto: 40 cópias leves na pasta.');
x = await t(id); await p1;
conf('4 entrega uma vez, e o tempo solto conta como trabalho', x.estado === 'feita' && x.tempo && x.tempo.trabalho_min >= 70, x.tempo);
conf('4 a medida alimenta a previsão das próximas', ((await m.get('pcBase')) || []).some(b => b.id === id && b.m >= 70), m.get('pcBase'));

// quem não pode
const [tela, p2] = await manda({ texto: 'Abra o painel da loja de teste e anote o total', tela: true });
conf('5 tarefa de tela não leva', tela && !tela.solto, tela); await fim(tela.id, 'Total: 5.'); await p2;
P.usaTelaAntes = P.usaTela;
conf('5 editor, revisão, interna, print e comando não levam; aba leva', !['editor'].some(pasta => P.extras({ pasta, tela: false, texto: 'x' }).solto) && !P.extras({ tela: false, texto: 'x', rev: {} }).solto &&
  !P.extras({ tela: false, texto: 'x', interna: 'contra' }).solto && !P.extras({ tela: false, texto: 'x', antesPrint: 'a' }).solto && !P.extras({ tela: false, tipo: 'comando', texto: 'COMANDO: pc estado' }).solto && P.extras({ aba: 'a1', texto: 'x' }).solto === true);

{ const p = P.ferramenta('tarefa_no_pc', { pc: L, texto: 'Converta um vídeo de teste', tela: false }, U); let l = []; for (let i = 0; i < 40 && !l.length; i++) l = await poll([], { solto: undefined });
  conf('5 agente antigo (não diz que sabe): recebe o pedido como era', l[0] && !('solto' in l[0]), l); await fim(l[0].id, 'ok, 1.'); await p; }

// cancelar de verdade para também o que ficou rodando
const [c, p3] = await manda({ texto: 'Converta mais 3 vídeos de teste em cópias leves', tela: false });
await passo(c.id, 'O PC começou a tarefa.'); await passo(c.id, 'sozinha', { solto: { desde: Date.now(), n: 1, previsto: 0 } });
await P.ferramenta('cancelar_tarefa_pc', { id: c.id }, U);
const fila = await poll([c.id]);
conf('6 cancelar chega marcado como dele', fila.length === 1 && fila[0].tipo === 'cancelar' && fila[0].dele === true, fila);
conf('6 e o sinal de vida de uma cancelada responde "cancelar"', (await passo(c.id, 'sozinha', { solto: { desde: 1 } })).o.cancelar === true); await p3;
for (const lixo of [{ desde: 'x', n: -3, previsto: 1e9 }, {}, { desde: 1e30 }]) {
  const [l, p] = await manda({ texto: 'Converta o vídeo ' + JSON.stringify(lixo) + ' de teste', tela: false });
  const r = await passo(l.id, 'x', { solto: lixo }); const y = await t(l.id);
  conf('7 sinal com número estranho não quebra', r.st === 200 && y.solto.n >= 1 && y.solto.previsto <= 600 && y.solto.desde <= Date.now() && !!textoSolto(y.solto), y.solto);
  await fim(l.id, 'ok, 1 vídeo.'); await p;
}
await P.ferramenta('ajustar_pc', { interruptor: 'SOLTO.ligado', valor: false }, U);
const [d, p4] = await manda({ texto: 'Converta outros vídeos da pasta de testes', tela: false });
conf('8 interruptor SOLTO.ligado = false: ninguém mais sai com isso', d && !d.solto && SOLTO.ligado === false, d); await fim(d.id, 'ok.'); await p4;

const tr = texto => trabalhoDe({ texto, tela: false, pasta: 'geral', tipo: 'arquivos' });
for (const s of ['OBJETIVO: me mostrar, numa folha de miniaturas, as gravações que ainda não vi', 'OBJETIVO: saber o que há na câmera. ITENS: faça folhas de fotos leves para reconhecer cada vídeo', 'OBJETIVO: folhas de contato de 6 gravações'])
  conf('9 folha de miniaturas de vídeo é trabalho pesado: ' + s.slice(0, 40), tr(s) === 'midia' && limitePesada(tr(s)) === 30, tr(s));
for (const s of ['Leia a folha de pagamento de teste', 'Conte as fotos do cardápio no texto'])
  conf('9 não vira mídia: ' + s, tr(s) !== 'midia', tr(s));
conf('10 o teto de um item não é o da tarefa', tetoDoPedido('OBJETIVO: achar vídeos.\n1) Procurar (só por nome, até 3 min)\n2) Subir') === 0 && tetoDoPedido('OBJETIVO: achar vídeos, até 7 min.\n1) Procurar, até 3 min') === 7);
console.log('\nTrabalho solto (servidor): ' + ok + ' de ' + total + ' certos (' + Math.floor(100 * ok / total) + '%)');
process.exit(ok === total ? 0 : 1);

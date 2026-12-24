// Testes do tipo, limite e previsão (src/tipo.js, 24/12), com armazenamento falso.
// Rodar: node servidor/teste/tipo.teste.mjs. Textos inventados: este repositório é público.
import * as M from '../src/pc.js';
import * as E from '../src/esteira.js';
import * as T from '../src/tipo.js';
import { IDEIAS } from '../src/ideias.js';
IDEIAS.ligado = false;
const { TIPO, BASE } = T;
const rst = globalThis.setTimeout; globalThis.setTimeout = (f, ms) => rst(f, Math.max(1, ms / 1000));
const enc = new TextEncoder();
const sha256 = async s => Buffer.from(await crypto.subtle.digest('SHA-256', enc.encode(s))).toString('hex');
const U = { json: (o, st = 200) => ({ st, o }), sha256, iguais: (a, b) => a === b };
const req = (body, chave) => ({ url: 'https://teste.exemplo/x', json: async () => body, headers: { get: () => chave ? 'Bearer ' + chave : '' } });
const K = 'a'.repeat(40), L = 'PC do Leonardo';
let total = 0, ok = 0;
const conf = (n, c, d) => { total++; if (c) ok++; console.log((c ? '  CERTO  ' : '  ERRADO ') + n + (c ? '' : '  ' + JSON.stringify(d))); };
async function novo(ini = {}) {
  const m = new Map(Object.entries(ini));
  const s = {
    async get(k) { if (P.quebra && k === BASE.CHAVE) throw new Error('disco'); return structuredClone(m.get(k)); },
    async put(k, v) { if (typeof k === 'object') { for (const [a, b] of Object.entries(k)) m.set(a, structuredClone(b)); } else m.set(k, structuredClone(v)); },
    async delete(k) { (Array.isArray(k) ? k : [k]).forEach(x => m.delete(x)); }
  };
  const P = new M.ParteDoPC({ ctx: { storage: s }, avisarCelular: async () => {} });
  P.m = m;
  const r = await P.rota(req({ chave: K, nome: 'Leonardo' }), '/pc/registrar', U);
  await P.ferramenta('ligar_pc', { codigo: r.o.codigo, apelido: L }, U);
  P.poll = async () => (await P.rota(req({ abas: 0, versao: 'agente 1.13.8', nome: 'Leonardo', rodando: 0, livres: 9 }, K), '/pc/pedidos', U)).o.tarefas;
  P.fim = (id, resposta) => P.rota(req({ id, estado: 'feita', resposta, sessao: 'sessao-12345678' }, K), '/pc/resultado', U);
  P.T = a => P.ferramenta('tarefa_no_pc', { pc: L, ...a }, U);
  P.ver = id => P.ferramenta('ver_tarefa_pc', { id, esperar: false }, U);
  P.una = async id => (await P.tarefas()).find(x => x.id === id);
  P.mexe = async (id, f) => { const l = await P.tarefas(); f(l.find(x => x.id === id)); await P.gravarTarefas(l); };
  return P;
}
const cl = (texto, o = {}) => E.classificar({ texto, pasta: 'geral', tela: false, peso: 'normal', ...o });
const LISTAR = 'OBJETIVO: listar as gravações e os vídeos prontos de cada loja. SÓ LEITURA, só arquivos; não rode ffmpeg.\nONDE: G:\\Meu Drive\\LOJAS\nITENS:\n1) Faça um script que grava uma linha por vídeo.\nVOLTE COM: quantos vídeos por loja; espaço livre no disco C; quantos processos ffmpeg estão rodando agora.';
const DOC = 'OBJETIVO: juntar os textos dos projetos de vídeo da loja. Só arquivos, sem tela, sem ffmpeg. Nunca fechar o "Claude no PC". Até 7 min.\nITENS:\n1) Ache as pastas da loja.\n2) Junte tudo num .zip.\nVOLTE COM: tamanho no disco = no Drive.';

console.log('\n1. O tipo olha o que se pede, não palavra solta');
for (const t of [LISTAR, DOC,
  'OBJETIVO: dizer se 4 testes podem rodar sozinhos. SÓ LEITURA: não encerre processo.\nLEIA o código.\nD. encerrar processo que o teste não criou. O "Claude no PC" também é Python nesta máquina;\nVOLTE COM: a memória em uso e o espaço no disco.',
  'Copie as fotos da loja para a pasta nova. No fim diga quanto espaço no disco sobrou.\nObjetivo final: catálogo.',
  'Mude o lance da campanha e reinicie o conector do PC se travar.', 'Junte as notas num arquivo só, e no fim diga quanto de memória RAM está em uso',
  'Transcreva o áudio da entrevista e salve em texto. Se o PC ficar lento, espere: outro processo pesado pode estar rodando.'])
  conf('não é manutenção: ' + t.slice(0, 60).replace(/\n/g, ' '), cl(t).tipo === 'arquivos' && cl(t).limite_min >= 10, cl(t));
for (const t of ['Limpe a memória RAM do PC', 'Atualize o Claude no PC', 'O PC está lento, veja o que está pesando', 'Veja quanto espaço livre há no disco C',
  'OBJETIVO: liberar espaço no disco. Não apague vídeo.\nONDE: C:\\Users\\x\\Videos', 'Reinicie o conector do PC', 'SÓ LEITURA. Não feche nada.\n1) Memória RAM total e em uso\n2) Os processos mais pesados',
  'MEDIÇÃO DO SISTEMA, SÓ LEITURA. Não mude nada.\n1) MEMÓRIA: RAM total.\n2) DISCO: GB livres.'])
  conf('manutenção de verdade continua (5 min, sem o modelo caro): ' + t.slice(0, 50).replace(/\n/g, ' '), cl(t).tipo === 'manutencao' && cl(t).limite_min === 5 && cl(t).sem_opus, cl(t));
{ // peso e modelo iguais aos de antes nas que mudaram de tipo
  for (const o of [{}, { peso: 'normal', pesoDado: true }, { peso: 'forte', pesoDado: true }, { tela: true }]) {
    const d = cl(LISTAR, o); TIPO.OBJETIVO = false; const a = cl(LISTAR, o); TIPO.OBJETIVO = true;
    conf('crédito: mesmo peso e mesmo teto de modelo ' + JSON.stringify(o), a.tipo === 'manutencao' && d.tipo !== 'manutencao' && a.peso === d.peso && a.sem_opus === d.sem_opus && d.soPalavra, [a, d]);
  }
}
conf('vazio e só cuidado não quebram', cl('').tipo === 'arquivos' && cl('Só leitura. Não apague nada.').tipo === 'arquivos' && T.objetivoDe(null) === '');

console.log('\n2. Limite próprio da tarefa pesada (só sobe)');
for (const [t, trab] of [['Transcreva os 5 áudios da pasta', 'midia'], ['Tire quadros parados do vídeo da loja, 1 ffmpeg por vez', 'midia'], ['Corte os 7 trechos do vídeo num script', 'midia'],
  ['Baixe os vídeos da pasta do Drive', 'nuvem'], ['Copie para a nuvem o projeto da loja', 'nuvem'], [LISTAR, 'grande'], [DOC, 'grande'], ['Leia o arquivo de notas', 'leitura'], ['Me passe o texto do roteiro; não rode ffmpeg nem transcrição', 'leitura'],
  ['Rode a bateria de testes do programa', 'teste'], ['Leia os pedidos de hoje pelo conector do Bling', 'conector']])
  conf(trab + ': ' + t.slice(0, 55).replace(/\n/g, ' '), T.trabalhoDe({ texto: t, tela: false }) === trab, T.trabalhoDe({ texto: t, tela: false }));
conf('mídia 30, pasta grande e nuvem 25, leitura 10', cl('Transcreva os áudios').limite_min === 30 && cl(LISTAR).limite_min === 25 && cl('Leia o arquivo de notas').limite_min === E.CONSERTOS.ARQUIVOS_MIN, [cl(LISTAR)]);
{ let menor = 0; for (const t of [LISTAR, DOC, 'Transcreva o áudio', 'Leia as notas', 'Limpe o disco do PC', 'Baixe os vídeos do Drive']) for (const peso of ['leve', 'normal', 'forte']) for (const tela of [false, true]) {
  const o = { tela, peso, pesoDado: true }, d = cl(t, o); TIPO.OBJETIVO = TIPO.PESADA = false; const a = cl(t, o); TIPO.OBJETIVO = TIPO.PESADA = true; if (d.limite_min < a.limite_min) menor++; }
  conf('36 combinações: nenhuma ficou com menos tempo que antes', menor === 0, menor); }
conf('PESADA desligada: volta aos 10 min', (() => { TIPO.PESADA = false; const v = cl('Transcreva os áudios').limite_min; TIPO.PESADA = true; return v === E.CONSERTOS.ARQUIVOS_MIN; })());

console.log('\n3. Teto dito no pedido e continuação');
for (const [t, n] of [['Curta, até 5 min.', 5], ['Pare em 7 min', 7], ['Se levar mais de 7 min, suba o que tiver', 7], ['espere até 3 min pela sincronia', 0], ['Leia até 5 arquivos', 0], ['', 0]]) conf('teto de "' + t + '" = ' + n, T.tetoDoPedido(t) === n, T.tetoDoPedido(t));
conf('continuação aponta a tarefa citada', T.continuaDe('Continuação da tarefa 1a2b3c4d (loja).') === '1a2b3c4d' && T.continuaDe('Do mesmo jeito que a tarefa 1a2b3c4d') === null);

console.log('\n4. Previsão em faixa, com a cauda real');
const b = (m, o = {}) => ({ id: 'x' + Math.random(), q: Date.now() - 1e6, pc: 'pc1', tr: 'midia', or: '', pa: ['quadro', 'videos'], m, ...o });
const base = [3, 4, 5, 6, 7, 8, 9, 14, 18, 22].map(m => b(m)), alvo = { id: 'novo', pc: 'pc1', tr: 'midia', or: '', pa: ['quadro', 'videos'], te: 0 };
{ const p = T.prever(alvo, base);
  conf('faixa: de 4 a 16, metade em até 8', /^costuma levar de 4 a 16 min, a metade em até 8$/.test(T.textoPrevisao(p)), T.textoPrevisao(p));
  conf('dentro da faixa: diz quanto já tem', /; já tem 5$/.test(T.textoPrevisao(p, 5.4)));
  const c = T.caudaDe(p.cauda, 5); conf('cauda: das 7 que passaram de 5, a metade acabou em até 9', c.n === 7 && c.metade === 9, c);
  const p2 = { ...p, ate: 6 }; conf('passou: já tem 7, das 5 que passaram disso a metade acabou em até 14', /^já tem 7 min, mais que o normal.*Das 5 parecidas que passaram disso, a metade acabou em até 14 min e a mais longa em 22$/.test(T.textoPrevisao(p2, 7.5)), T.textoPrevisao(p2, 7.5));
  conf('passou de quase todas: não sei prever o fim', /não sei prever o fim$/.test(T.textoPrevisao(p, 19)), T.textoPrevisao(p, 19)); }
conf('poucas parecidas: não sei prever', T.prever(alvo, base.slice(0, 4)) === null && /^não sei prever/.test(T.textoPrevisao(null)));
conf('serviço de outro porte não serve de base', T.prever({ ...alvo, tr: 'conector' }, base) === null);
conf('prefere as de mesma origem e palavras', (() => { const m = base.concat([1, 1, 2, 2, 2, 1, 2, 1, 2, 1, 1, 2].map(v => b(v, { or: 'rotina', pa: ['relato'] }))); return T.prever({ ...alvo, or: 'rotina', pa: ['relato'] }, m).ate === 2; })());
conf('pedido com teto de 7 min: 2 a 12', /de 2 a 12 min \(o pedido dá até 7\)/.test(T.textoPrevisao(T.prever({ ...alvo, te: 7 }, []))));
conf('com 8 medidas com teto, aprende a proporção', T.prever({ ...alvo, te: 10 }, Array.from({ length: 8 }, () => b(5, { te: 5 }))).ate === 10);
conf('base vazia, nula e com lixo', T.prever(alvo, null) === null && T.prever(alvo, [null, undefined, b(0)]) === null);

console.log('\n5. No servidor, ponta a ponta');
{ // arquivo de 7 dias enche a base na 1ª vez; painel e ver_tarefa_pc dizem o mesmo
  const ini = { pcArq: [] };
  [4, 6, 7, 8, 9, 12, 15].forEach((m, i) => { const id = 'aaaa000' + i; ini.pcArq.push({ id, em: Date.now() });
    ini['pcArq:' + id] = { id, pc: 'pc1', texto: 'Tire quadros parados dos vídeos da loja', tela: false, pasta: 'geral', estado: 'feita', tipo: 'manutencao', criado: 1, comecou: 2, atualizado: Date.now() - 1e6, tempo: { trabalho_min: m } }; });
  const P = await novo(ini);
  const a = await P.T({ texto: 'Tire quadros parados dos vídeos novos da loja', tela: false, origem: 'teste' }); await P.poll();
  const t = await P.una(a.id);
  conf('limite 30, serviço mídia, base semeada com 7', t.limite_min === 30 && t.trab === 'midia' && P.m.get('pcBase').length === 7, t);
  await P.mexe(a.id, x => { x.criado = x.comecou = Date.now() - 6 * 60e3; });
  const v = await P.ver(a.id), html = await P.painel(), est = await P.ferramenta('estado_pc', {}, U);
  conf('ver_tarefa_pc: faixa e tempo já gasto', /^costuma levar de 6 a 12 min; já tem 6$/.test(v.previsao), v);
  conf('painel e estado_pc com a mesma frase', html.includes(v.previsao) && JSON.stringify(est).includes(v.previsao), est);
  await P.mexe(a.id, x => { x.paradoMs = 5 * 60e3; });
  conf('tempo parado esperando a tela não conta', /já tem 1$/.test((await P.ver(a.id)).previsao), await P.ver(a.id));
  await P.mexe(a.id, x => { x.paradoMs = 0; });
  await P.fim(a.id, 'Prontos: 40 quadros na pasta nova.');
  const g = P.m.get('pcBase').find(x => x.id === a.id);
  conf('acabou: entra na base com 6 min e sem o texto do pedido', g && g.m === 6 && g.tr === 'midia' && !JSON.stringify(g).includes('Tire'), P.m.get('pcBase'));
  const c = await P.T({ texto: 'Continuação da tarefa ' + a.id + ': faltou a parte 2.', tela: false });
  conf('continuação de tarefa pesada também tem 30 min', (await P.una(c.id)).limite_min === 30, await P.una(c.id));
}
{ const P = await novo(); const a = await P.T({ texto: LISTAR, tela: false }); const t = await P.una(a.id);
  conf('"listar gravações" com "disco" no fim: arquivos, 25 min, leve e sem o modelo caro', t.tipo === 'arquivos' && t.limite_min === 25 && t.peso === 'leve' && t.sem_opus, t);
  conf('sem base: "não sei prever", sem número inventado', /^não sei prever/.test((await P.ver(a.id)).previsao), await P.ver(a.id));
  P.quebra = true; const q = await P.T({ texto: 'Transcreva o áudio', tela: false }); conf('base quebrada não segura a tarefa', !!q.id && (await P.una(q.id)).limite_min === 30, q); P.quebra = false;
  const r = await P.T({ texto: 'Reinicie o conector do PC', tela: false }); conf('manutenção de verdade: 5 min', (await P.una(r.id)).limite_min === 5); }
{ const P = await novo(); for (const n of ['TIPO.OBJETIVO', 'TIPO.PESADA', 'TIPO.FAIXA']) await P.ferramenta('ajustar_pc', { interruptor: n, valor: false }, U);
  const a = await P.T({ texto: LISTAR, tela: false }); const t = await P.una(a.id);
  conf('os 3 desligados pelo ajustar_pc: tudo como antes', t.tipo === 'manutencao' && t.limite_min === 5 && !/não sei/.test((await P.ver(a.id)).previsao || ''), t);
  for (const n of ['TIPO.OBJETIVO', 'TIPO.PESADA', 'TIPO.FAIXA']) await P.ferramenta('ajustar_pc', { interruptor: n, voltar: true }, U);
  await P.ferramenta('estado_pc', {}, U); conf('e voltam', TIPO.OBJETIVO && TIPO.PESADA && TIPO.FAIXA, TIPO); }
{ // trava do dinheiro: pedido que muda verba e cita "disco" escapava dela por ser "manutenção"
  const P = await novo(); const a = await P.T({ texto: 'Mude a verba da campanha da loja para R$ 50 por dia. No fim diga o espaço no disco.', tela: true });
  const t = a.id ? await P.una(a.id) : null; conf('mudar verba citando "disco": agora passa pela trava do valor', !!(a.erro || a.trava || (t && t.extra)) && (!t || t.tipo !== 'manutencao'), a); }
{ const longo = 'a '.repeat(50000) + '"'.repeat(3000) + '\\'.repeat(3000); const t0 = Date.now(); cl(longo); T.trabalhoDe({ texto: longo, tela: false }); conf('pedido gigante em menos de 1 s', Date.now() - t0 < 1000, Date.now() - t0); }
console.log('\n' + ok + ' de ' + total + ' certos (' + Math.round(100 * ok / total) + '%)');
process.exit(ok === total ? 0 : 1);

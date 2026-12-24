// Testes dos comandos diretos (comando.js): tarefa que roda no PC sem IA, com figuras de volta. Rodar:
// node servidor/teste/comando.teste.mjs. Textos inventados: este repositório é público.
import { ParteDoPC, PC_FERRAMENTAS, INTERR_PADRAO } from '../src/pc.js';
import { Central } from '../src/index.js';
import { COMANDO, FIGURA, lerComando, conheceComando, figuraOk } from '../src/comando.js';
// O relógio de espera anda 50 vezes mais rápido (22 s viram 0,44 s): folga para a máquina cheia não estourar a espera.
let off = 0; const real = Date.now; Date.now = () => real() + off;
const rst = globalThis.setTimeout; globalThis.setTimeout = (f, ms) => rst(f, Math.max(1, ms / 50));
const sha256 = async s => Buffer.from(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(s))).toString('hex');
const U = { json: (o, st = 200) => ({ st, o }), sha256, iguais: (a, b) => a === b };
const req = (body, chave) => ({ url: 'https://teste.exemplo/x', json: async () => body, headers: { get: () => chave ? 'Bearer ' + chave : '' } });
const K = 'a'.repeat(40), L = 'PC do Leonardo', TOK = 't'.repeat(32);
let total = 0, ok = 0;
const conf = (n, c, d) => { total++; if (c) ok++; console.log((c ? '  CERTO  ' : '  ERRADO ') + n + (c ? '' : '  ' + String(JSON.stringify(d)).slice(0, 600))); };
const JPG = n => '/9j/' + 'A'.repeat(n * 4);
async function novo(versao = 'agente 1.15.0 · editor 2.30.0') {
  const m = new Map(), av = [];
  const s = {
    async get(k) { return structuredClone(m.get(k)); },
    async put(k, v) {
      for (const [a, b] of typeof k === 'object' ? Object.entries(k) : [[k, v]]) {
        if (JSON.stringify(b).length > 2 * 1024 * 1024) throw new Error('valor passa de 2 MB');   // limite do SQLite do Durable Object
        m.set(a, structuredClone(b));
      }
    },
    async delete(k) { (Array.isArray(k) ? k : [k]).forEach(x => m.delete(x)); }
  };
  const C = new Central({ storage: s, waitUntil() {} }, {});
  C.avisarCelular = async (texto, titulo) => { av.push(titulo); };
  const P = C.pc;
  Object.assign(P, { av, m, C });
  const r = await P.rota(req({ chave: K, nome: 'Leonardo' }), '/pc/registrar', U);
  await P.ferramenta('ligar_pc', { codigo: r.o.codigo, apelido: L }, U);
  await s.put('mcpHash', await sha256(TOK));
  P.poll = async (c = {}) => (await P.rota(req({ abas: 0, versao, nome: 'Leonardo', rodando: 0, livres: 9, ...c }, K), '/pc/pedidos', U)).o.tarefas;
  P.T = a => P.ferramenta('tarefa_no_pc', { pc: L, tela: false, ...a }, U);
  P.ver = (id, x = {}) => P.ferramenta('ver_tarefa_pc', { id, esperar: false, ...x }, U);
  P.fim = (id, resposta, estado = 'feita', x = {}) => P.rota(req({ id, estado, resposta, sessao: '', gasto: { custo_usd: 0, segundos: 1 }, ...x }, K), '/pc/resultado', U);
  P.t = async id => (await P.tarefas()).find(x => x.id === id);
  P.mcp = async (name, args) => (await (await C.mcp(new Request('https://x/mcp', { method: 'POST', body: JSON.stringify({ jsonrpc: '2.0', id: 1, method: 'tools/call', params: { name, arguments: args } }) }), TOK)).json()).result;
  // PC de mentira que busca e responde na hora
  P.responde = async (resposta, estado, x) => { let l = []; for (let i = 0; i < 20 && !l.length; i++) l = await P.poll(); await P.fim(l[0].id, resposta, estado, x); return l[0]; };
  await P.poll();
  return P;
}

{ // entender
  conf('só a 1ª linha conta', lerComando('COMANDO: pc estado\nx').programa === 'pc' && lerComando(' comando :  Acervo Buscar --t "a"').sub === 'buscar' && !lerComando('rode\nCOMANDO: pc estado') && !lerComando('o COMANDO: x'));
  const v = x => conheceComando({ versao: 'agente ' + x + ' · editor 2' });
  conf('versão: 1.13.8 e 1.14.1 (ramo previa) não conhecem; 1.15.0, 1.20.1 e 2.0.0 sim; sem info não', !v('1.13.8') && !v('1.14.1') && v('1.15.0') && v('1.20.1') && v('2.0.0') && !conheceComando(null));
  conf('figura: só JPG em base64 e até 400 KB', figuraOk(JPG(10)) && !figuraOk('iVBOR' + 'A'.repeat(40)) && !figuraOk('/9j/<script>') && !figuraOk(JPG(140000)) && !figuraOk(5));
}
{ // caminho feliz
  const P = await novo();
  const p = P.T({ texto: 'COMANDO: pc estado', tela: undefined });
  const item = await P.responde('tudo certo');
  const r = await p;
  conf('volta na mesma chamada, inteiro', r.estado === 'feita' && r.resposta === 'tudo certo', r);
  conf('o texto chega ao PC sem nada colado, sem tela e com limite curto', item.texto === 'COMANDO: pc estado' && item.tela === false && item.limite_min === 5 && item.pasta === 'geral', item);
  const t = await P.t(r.id);
  conf('tipo próprio, sem revisor, sem lição, sem peso', t.tipo === 'comando' && !t.revisar && !t.ideias && !t.extra && !t.peso && !t.receita, t);
  conf('resposta já chegou na conversa: não apita no celular', P.av.length === 0, P.av);
  const longa = 'x'.repeat(18000), p2 = P.T({ texto: 'COMANDO: pc ler --arquivo a' });
  await P.responde(longa);
  conf('resposta de 18.000 letras vem inteira', (await p2).resposta.length === 18000);
  const p3 = P.T({ texto: 'COMANDO: preparo transcrever --video x' });
  conf('programa pesado ganha limite maior', (await P.responde('ok')).limite_min === 20); await p3;
}
{ // nada automático volta para o PC
  const P = await novo();
  for (const [txt, est, nome] of [['Não encontrei nenhum vídeo; não consegui', 'feita', 'negativa'], ['HTTP 503 service unavailable, timeout', 'erro', 'erro passageiro'], ['Publiquei e aguardando análise do Google', 'feita', 'parece esperando'], ['NÃO RODEI: não existe', 'erro', 'recusado']]) {
    const p = P.T({ texto: 'COMANDO: leituras google --cliente x', revisar: true }); await P.responde(txt, est, { sessao: 'sessao-12345678' });
    const r = await p;
    conf(nome + ': entrega como veio, nada volta sozinho ao PC', r.estado === est && r.resposta === txt && !(await P.poll()).length, r);
  }
  off += 60 * 60e3; await P.vigiar(Date.now());
  conf('uma hora depois o vigia também não manda nada', !(await P.poll()).length); off = 0;
}
{ // PC antigo, desligado, desligado no interruptor
  let P = await novo('agente 1.13.8 · editor 2.29.4');
  let r = await P.T({ texto: 'COMANDO: pc estado' });
  conf('PC antigo: não manda (a IA adivinharia) e diz por quê', /1\.13\.8/.test(r.erro) && /1\.15\.0/.test(r.erro) && !(await P.tarefas()).length, r);
  r = await P.T({ texto: 'liste os arquivos' });
  conf('PC antigo: pedido normal segue como sempre', r.id && !r.erro, r);
  P = await novo();
  off += 5 * 60e3; r = await P.T({ texto: 'COMANDO: pc estado' });
  conf('PC desligado: fica guardado e avisa', r.estado === 'fila' && /desligado/.test(r.aviso), r);
  const l = await P.poll(); await P.fim(l[0].id, 'agora foi');
  conf('ligou: roda, e aí sim avisa no celular (ninguém estava esperando)', (await P.ver(r.id)).resposta === 'agora foi' && P.av.some(x => /tarefa pronta/.test(x)), P.av); off = 0;
  await P.ferramenta('ajustar_pc', { interruptor: 'COMANDO.ligado', valor: false }, U);
  r = await P.T({ texto: 'COMANDO: pc estado' });
  conf('desligado no interruptor: diz e não manda', /desligados/.test(r.erro), r);
  await P.ferramenta('ajustar_pc', { interruptor: 'COMANDO.ligado', valor: null }, U);
  conf('interruptor volta ao padrão', COMANDO.ligado && INTERR_PADRAO['COMANDO.FIGURAS'] === true);
  const p = P.T({ texto: 'COMANDO: pc estado' }); const it = await P.responde('ok'); await p;
  r = await P.ferramenta('responder_tarefa_pc', { id: it.id, texto: 'e agora?' }, U);
  conf('responder a um COMANDO: recusa (iria para a IA)', !!r.erro && !(await P.poll()).length, r);
}
{ // duas conversas ao mesmo tempo: cada uma recebe a sua
  const P = await novo();
  // (um de cada vez até entrar na lista: o armazenamento falso não tem a trava de leitura e escrita do Durable Object)
  const a = P.T({ texto: 'COMANDO: pc ler --arquivo a' }), l = [];
  for (let i = 0; i < 20 && l.length < 1; i++) l.push(...await P.poll());
  const b = P.T({ texto: 'COMANDO: pc ler --arquivo b' });
  for (let i = 0; i < 20 && l.length < 2; i++) l.push(...await P.poll());
  for (const x of l.reverse()) await P.fim(x.id, 'sou ' + x.texto.slice(-1));
  conf('2 comandos juntos não trocam a resposta', (await a).resposta === 'sou a' && (await b).resposta === 'sou b', [await a, await b]);
}
{ // cliente: conferente continua olhando a resposta
  const P = await novo();
  await P.ferramenta('ficha_cliente', { cliente: 'Loja Azul', texto: 'x', sinais: ['Rua das Flores 10'] }, U);
  await P.ferramenta('ficha_cliente', { cliente: 'Loja Verde', texto: 'x', sinais: ['Avenida Central 99'] }, U);
  const p = P.T({ texto: 'COMANDO: acervo buscar --cliente "Loja Azul"' });
  const item = await P.responde('achei: Avenida Central 99'); const r = await p;
  conf('dado de outro cliente na resposta: o conferente avisa', r.cliente === 'Loja Azul' && /Loja Verde/.test(r.conferente || '') && P.av.some(x => /mistura/.test(x)) && item.texto === 'COMANDO: acervo buscar --cliente "Loja Azul"', [r, P.av]);
  conf('cliente sem ficha: recusa', !!(await P.T({ texto: 'COMANDO: pc estado', cliente: 'Loja Roxa' })).erro);
}
{ // figuras
  const P = await novo();
  const p = P.mcp('tarefa_no_pc', { pc: L, tela: false, texto: 'COMANDO: pc quadros --video a --em 1,2,3' });
  const g = JPG(133000);   // ~390 KB
  const it = await P.responde('3 quadros', 'feita', { figuras: [{ nome: 'a.jpg', dados: g }, { nome: 'b.jpg', dados: 'lixo' }, { nome: 'c<>.jpg', dados: JPG(20) }, { nome: 'd.jpg', dados: JPG(30) }, { nome: 'e.jpg', dados: JPG(40) }] });
  let r = await p;
  const img = r.content.filter(x => x.type === 'image');
  conf('tarefa_no_pc: a figura já vem na resposta, como imagem do MCP (máx. 3, sem a estragada)', r.content[0].type === 'text' && img.length === 3 && img[0].data === g && img.every(x => x.mimeType === 'image/jpeg') && !r.isError, r.content.map(x => [x.type, String(x.data || x.text).slice(0, 200)]));
  const txt = JSON.parse(r.content[0].text);
  conf('o texto não carrega o base64, só o nome e o tamanho', r.content[0].text.length < 1500 && txt.figuras[0] === 'a.jpg (390 KB)' && txt.figuras[1] === 'c.jpg (0 KB)' && !txt.imagens_mcp, txt);
  conf('a figura fica fora da lista de tarefas', JSON.stringify(await P.tarefas()).length < 3000);
  r = await P.mcp('ver_tarefa_pc', { id: it.id });
  conf('ver_tarefa_pc mostra de novo', r.content.filter(x => x.type === 'image').length === 3);
  r = await P.mcp('listar_tarefas_pc', { quantas: 5 });
  conf('listar não traz imagem', r.content.length === 1);
  off += 23 * 3600e3; await P.limparFiguras(); conf('23 h depois ainda está lá', (await P.lerFiguras(it.id)).length === 3);
  off += 2 * 3600e3; await P.vigiar(Date.now());
  conf('25 h depois o vigia tirou tudo', ![...P.m.keys()].some(k => k.startsWith('pcFig:')) && !(await P.lerFiguras(it.id)).length);
  r = await P.mcp('ver_tarefa_pc', { id: it.id });
  conf('e o ver diz que já saíram, sem erro', r.content.length === 1 && /24 h/.test(JSON.parse(r.content[0].text).figuras), r); off = 0;
  for (let i = 0; i < 25; i++) await P.guardarFiguras({ id: 'z' + i, tipo: 'comando' }, [1, 2, 3].map(() => ({ nome: 'x.jpg', dados: JPG(9) })));
  conf('nunca passa de ' + FIGURA.GUARDADAS + ' figuras guardadas (saem as mais velhas)', [...P.m.keys()].filter(k => k.startsWith('pcFig:')).length === FIGURA.GUARDADAS && (await P.lerFiguras('z24')).length === 3 && !(await P.lerFiguras('z0')).length);
  const n = await P.T({ texto: 'escreva algo' }); await P.poll(); await P.fim(n.id, 'ok', 'feita', { figuras: [{ nome: 'a.jpg', dados: JPG(9) }] });
  conf('tarefa da IA não guarda figura', !(await P.t(n.id)).figuras);
}
{ // previsão das tarefas normais e descrição
  const P = await novo();
  for (let i = 0; i < 6; i++) { const p = P.T({ texto: 'COMANDO: preparo listar --pasta gravacoes' }); let l = []; for (let k = 0; k < 20 && !l.length; k++) l = await P.poll(); off += 4 * 60e3; await P.fim(l[0].id, 'ok'); await p; }
  const n = await P.T({ texto: 'escreva algo' });
  conf('comando de segundos não estraga a previsão das tarefas com IA (nem entra na base das parecidas)', n.id && /^não sei prever/.test(n.previsao) && !(P.m.get('pcBase') || []).length, n);
  const g = await P.ferramenta('gasto_pc', {}, U);
  conf('gasto_pc mostra os comandos à parte no cronômetro', g.tempos.por_tipo.some(x => x.tipo === 'comando' && x.tarefas === 6), g.tempos);
  const d = PC_FERRAMENTAS.find(f => f.name === 'tarefa_no_pc').description;
  conf('a descrição da ferramenta ensina o COMANDO', /COMANDO: programa/.test(d) && d.length < 900, d.length);
}
console.log('Comandos diretos: ' + ok + ' de ' + total + ' certos');
if (ok !== total) process.exit(1);

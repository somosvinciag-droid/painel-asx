// Comando honesto (comando_guia.js): 30 comandos escritos como as pessoas escrevem e 15 pedidos normais. Rodar:
// node servidor/teste/s1_comando_honesto.teste.mjs   (só medir, serve também na base: MEDIR=1). Nomes inventados: repositório público.
import { Central } from '../src/index.js';
import { COMANDO, lerComando } from '../src/comando.js';
const rst = globalThis.setTimeout; globalThis.setTimeout = (f, ms) => rst(f, Math.max(1, ms / 5000));   // a espera pelo fim passa voando
const sha256 = async s => Buffer.from(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(s))).toString('hex');
const U = { json: (o, st = 200) => ({ st, o }), sha256, iguais: (a, b) => a === b };
const req = (body, chave) => ({ url: 'https://teste.exemplo/x', json: async () => body, headers: { get: () => 'Bearer ' + chave } });
const K = 'a'.repeat(40), K2 = 'b'.repeat(40), NOVO = 'agente 1.16.0 · editor 2.31.3', VELHO = 'agente 1.13.8 · editor 2.29.4';
let total = 0, ok = 0;
const conf = (n, c, d) => { total++; if (c) ok++; console.log((c ? '  CERTO  ' : '  ERRADO ') + n + (c ? '' : '  ' + String(JSON.stringify(d)).slice(0, 700))); };
async function novo(v1 = NOVO, v2) {
  const m = new Map();
  const s = { async get(k) { return structuredClone(m.get(k)); }, async delete(k) { (Array.isArray(k) ? k : [k]).forEach(x => m.delete(x)); },
    async put(k, v) { for (const [a, b] of typeof k === 'object' ? Object.entries(k) : [[k, v]]) m.set(a, structuredClone(b)); } };
  const C = new Central({ storage: s, waitUntil() {} }, {}), P = C.pc; C.avisarCelular = async () => {};
  for (const [k, nome, ap] of [[K, 'WIN-1', 'PC Um'], ...(v2 ? [[K2, 'WIN-2', 'PC Dois']] : [])]) {
    const r = await P.rota(req({ chave: k, nome }), '/pc/registrar', U); await P.ferramenta('ligar_pc', { codigo: r.o.codigo, apelido: ap }, U);
  }
  P.poll = async (k, versao) => (await P.rota(req({ abas: 0, versao, rodando: 0, livres: 9, ram_pct: 93 }, k), '/pc/pedidos', U)).o.tarefas;
  await P.poll(K, v1); if (v2) await P.poll(K2, v2);
  P.T = (texto, x = {}) => P.ferramenta('tarefa_no_pc', { pc: 'PC Um', tela: false, texto, ...x }, U);
  return P;
}
// O que aconteceu com o pedido: 'IA' (abriu o Claude no PC), 'comando' (rodou direto), 'à toa' (tarefa que só volta com "não existe"), 'já' (respondido sem tarefa).
const REAIS = new Set(['pc estado', 'pc arquivos', 'pc ler', 'acervo buscar', 'acervo prontos', 'acervo resumo', 'preparo quadros', 'preparo transcrever', 'pedido estado', 'leituras google-ads', 'letreiro clientes']);
async function destino(texto, versao) {
  const P = await novo(versao), r = await P.T(texto), t = (await P.tarefas())[0];
  if (!t) return { onde: 'já', r };
  if (t.tipo !== 'comando') return { onde: 'IA', r };
  const c = lerComando(t.texto), nome = (c.programa + ' ' + c.sub).replace(/`/g, ''); return { onde: REAIS.has(nome) ? 'comando' : 'à toa', r, texto: t.texto };
}
// [pedido, o que tem de acontecer: texto que chega ao PC, ou "?" + comando sugerido, versão do PC]
export const COMANDOS = [
  ['COMANDO: pc estado', 'COMANDO: pc estado'],
  ['comando: pc estado', 'COMANDO: pc estado'],
  ['Comando : PC Estado', 'COMANDO: pc estado'],
  ['\n\nCOMANDO: pc estado', 'COMANDO: pc estado'],
  ['`COMANDO: pc estado`', 'COMANDO: pc estado'],
  ['```\nCOMANDO: pc estado\n```', 'COMANDO: pc estado'],
  ['**COMANDO: pc estado**', 'COMANDO: pc estado'],
  ['**COMANDO:** acervo resumo', 'COMANDO: acervo resumo'],
  ['COMANDO: `pc estado`', 'COMANDO: pc estado'],
  ['COMANDO: "pc estado"', 'COMANDO: pc estado'],
  ['"COMANDO: pc estado"', 'COMANDO: pc estado'],
  ['COMANDO pc estado', 'COMANDO: pc estado'],
  ['COMANDO - pc estado', 'COMANDO: pc estado'],
  ['COMANDO\uff1a pc estado', 'COMANDO: pc estado'],
  ['Comandos: acervo buscar --cliente "Cliente A" --texto queijo', 'COMANDO: acervo buscar --cliente "Cliente A" --texto queijo'],
  ['COMANDO: acervo buscar —cliente "Cliente — A"', 'COMANDO: acervo buscar --cliente "Cliente — A"'],
  ['CMD: pc arquivos --pasta videos', 'COMANDO: pc arquivos --pasta videos'],
  ['- COMANDO: pc ler --arquivo "D:\\Vídeos\\Nota.txt"', 'COMANDO: pc ler --arquivo "D:\\Vídeos\\Nota.txt"'],
  ['COMANDO:\npc estado', 'COMANDO: pc estado'],
  ['COMANDO: pc-estado.', 'COMANDO: pc estado'],
  ['COMANDO: Leituras Google-Ads --conta x', 'COMANDO: leituras google-ads --conta x'],
  ['COMANDO: pc estados', '?COMANDO: pc estado'],
  ['COMANDO: estado', '?COMANDO: pc estado'],
  ['COMANDO: acervo procurar --texto mel', '?COMANDO: acervo buscar --texto mel'],
  ['COMANDO: preparo transcreve --arquivo "D:\\a.mp4"', '?COMANDO: preparo transcrever --arquivo "D:\\a.mp4"'],
  ['`COMANDO: pc estaod`', '?COMANDO: pc estado'],
  ['Rode o COMANDO: pc estado', '?COMANDO: pc estado'],
  ['pc estado', '?COMANDO: pc estado'],
  ['`COMANDO: pc estado`', '!', VELHO],
  ['COMANDO pc estado', '!', VELHO]
];
export const NORMAIS = [
  'liste os arquivos da pasta Vídeos',
  'Rode o comando ipconfig e me diga o IP',
  'Qual o estado do PC? Diga a memória e o disco',
  'pc estado ruim: a loja reclamou da nota do computador, leia o e-mail e resuma',
  'Comando pc não liga mais: descubra por quê',
  'comando trocar o letreiro do vídeo 3 por "Queijo da serra"',
  'Pedido lista de compras: junte os itens da planilha',
  '**Comando:** verifique a pasta do Cliente A e conte os vídeos',
  'COMANDOS que o Leonardo usa: junte num arquivo de texto',
  'Prepare os quadros do vídeo novo, um a cada 2 segundos',
  'Transcreva D:\\Vídeos\\a.mp4 e salve ao lado',
  'OBJETIVO: saber por que o editor travou.\nLeia o log de ontem.\nSe der, rode COMANDO: pc estado e compare com a memória de agora.\nDiga a causa em 3 linhas.',
  'acervo buscar melhorias: leia o código do acervo e sugira 3',
  'Comandante: resuma o roteiro do filme',
  'Letreiro clientes novos: monte uma lista dos que faltam'
];
const conta = async lista => { const r = []; for (const [t, , v] of lista) r.push(await destino(t, v || NOVO)); return r; };
const placar = (nome, r) => console.log(nome + ': ' + ['IA', 'à toa', 'comando', 'já'].map(k => r.filter(x => x.onde === k).length + ' ' + k).join(', ') + ' (de ' + r.length + ')');

const guia = 'GUIA' in COMANDO;
if (guia) COMANDO.GUIA = false;
const antes = await conta(COMANDOS); placar('ANTES  30 comandos', antes);
placar('ANTES  15 pedidos normais', await conta(NORMAIS.map(x => [x])));
if (process.env.MEDIR) process.exit(0);
COMANDO.GUIA = true;
const depois = await conta(COMANDOS); placar('DEPOIS 30 comandos', depois);
const normais = await conta(NORMAIS.map(x => [x])); placar('DEPOIS 15 pedidos normais', normais);

COMANDOS.forEach(([txt, quer], i) => {
  const d = depois[i], certo = quer === '!' ? d.onde === 'já' && /1\.13\.8/.test(d.r.erro) && /1\.15\.0/.test(d.r.erro) && !!d.r.ja_sei_do_pc
    : quer[0] === '?' ? d.onde === 'já' && d.r.comando_certo === quer.slice(1) : d.onde === 'comando' && d.texto === quer;
  conf(JSON.stringify(txt).slice(0, 70), certo, d);
});
NORMAIS.forEach((t, i) => conf('normal segue normal: ' + t.slice(0, 50), normais[i].onde === 'IA', normais[i]));
{ // PC que não sabe: diz quem sabe, a versão que falta e o que o servidor já guarda dele
  const P = await novo(VELHO, NOVO); let r = await P.T('COMANDO: pc estado');
  conf('PC velho: diz a versão, quem sabe e o estado guardado, sem tarefa', /PC Um/.test(r.erro) && /PC Dois/.test(r.quem_sabe) && /ligado/.test(r.quem_sabe) && /não troque de PC/.test(r.quem_sabe) && r.ja_sei_do_pc.memoria_em_uso === '93%' && r.ja_sei_do_pc.ligado === true && !(await P.tarefas()).length, r);
  r = await P.T('COMANDO: acervo resumo'); conf('outro comando não ganha estado do PC à toa', r.erro && !r.ja_sei_do_pc, r);
  r = await P.T('COMANDO: pc estados'); conf('PC velho e nome errado: os dois avisos juntos', /1\.15\.0/.test(r.erro) && r.comando_certo === 'COMANDO: pc estado', r);
  r = await P.T('pc estado'); conf('"pc estado" solto num PC velho segue pedido normal', !!r.id, r);
  r = await P.T('COMANDO: pc estado', { pc: 'PC Dois' }); conf('no PC que sabe roda direto', (await P.tarefas()).find(t => t.id === r.id).tipo === 'comando', r);
}
{ // nunca roda nome adivinhado; lista desatualizada não prende comando novo
  let P = await novo(), r = await P.T('COMANDO: trocar faser "D:\\a.mp4" --final +2.0');
  conf('nome errado do que grava vídeo: só sugere, não roda', r.comando_certo === 'COMANDO: trocar fazer "D:\\a.mp4" --final +2.0' && !(await P.tarefas()).length, r);
  r = await P.T('COMANDO: formatar tudo'); conf('nada parecido: mostra a lista', !r.comando_certo && /acervo/.test(r.existem) && !(await P.tarefas()).length, r);
  r = await P.T('1) COMANDO: pc estado\n2) COMANDO: acervo resumo'); conf('dois comandos juntos: pede um por tarefa', r.comando_certo === 'COMANDO: pc estado | COMANDO: acervo resumo', r);
  r = await P.T('COMANDO: ajuda'); conf('ajuda continua indo ao PC', r.id && !r.erro, r);
  P = await novo('agente 1.17.0 · editor 2.40.0'); r = await P.T('COMANDO: novidade teste');
  conf('agente mais novo que a lista: nome desconhecido passa e o PC responde', !!r.id, r);
}
{ // comando citado dentro de um pedido de verdade não segura o pedido
  for (const x of ['Escreva no arquivo de notas:\nCOMANDO: pc estado', 'Apague do texto o COMANDO: pc estado', 'Explique o que faz COMANDO: acervo buscar', 'Copie:\n`COMANDO: pc estado`']) { const P = await novo(), r = await P.T(x); conf('citado: ' + JSON.stringify(x).slice(0, 50), !!r.id && (await P.tarefas())[0].tipo !== 'comando', r); }
  for (const x of ['Oi, rode aí por favor:\nCOMANDO: pc estado', 'Execute este COMANDO: pc estado']) { const r = await (await novo()).T(x); conf('só mandou rodar: ' + JSON.stringify(x), r.comando_certo === 'COMANDO: pc estado', r); }
}
{ // responder: enfeite não fura a recusa; desligar volta ao que era
  const P = await novo(); const t = await P.T('leia o arquivo'); const l = await P.tarefas(); l[0].estado = 'pergunta'; await P.gravarTarefas(l);
  const r = await P.ferramenta('responder_tarefa_pc', { id: t.id, texto: '`COMANDO: pc estado`' }, U); conf('comando com crase na resposta também é recusado', /COMANDO não tem conversa/.test(r.erro), r);
  await P.ferramenta('ajustar_pc', { interruptor: 'COMANDO.GUIA', valor: false }, U);
  const x = await P.T('COMANDO: pc estados'); conf('interruptor COMANDO.GUIA desligado: como antes', !!x.id, x);
  await P.ferramenta('ajustar_pc', { interruptor: 'COMANDO.GUIA', valor: null }, U); conf('e volta', COMANDO.GUIA === true);
}
console.log('Comando honesto: ' + ok + ' de ' + total + ' certos');
process.exit(ok === total ? 0 : 1);

// Comando honesto (24/12/2026, S1): antes de criar a tarefa, o servidor confere se o COMANDO foi bem escrito, se existe e
// se o PC sabe. Não deu: responde JÁ, sem tarefa e sem IA, com o comando certo mais parecido e o que já se sabe do PC.
//
// O que era: "`COMANDO: pc estado`", "COMANDO pc estado", "COMANDOS: pc estado" não casavam e iam para a IA, que inventava
// um formato (casos 76fb455d e 8d07a602: 2 voltas); "COMANDO: pc estados" criava tarefa só para ouvir "não existe".
//
//  - ESCRITA diferente (minúscula, espaço, crase, negrito, acento, travessão no lugar de --) é arrumada: o comando é o MESMO.
//  - NOME errado nunca é adivinhado: só sugere. Quem decide se roda, e o que é proibido, continua sendo o PC (comandos.py).
//  - Agente mais novo que LISTA_DE pode ter comando que esta lista não conhece: aí o nome desconhecido passa, e o PC responde.
//
// Desligar: ajustar_pc { interruptor: "COMANDO.GUIA", valor: false } (volta a ser como antes).
import { COMANDO, conheceComando, versaoAgente, lerComando } from './comando.js';

export const LISTA_DE = [1, 16, 0];   // versão do agente de onde esta lista foi copiada (conector/comandos.py, PROGRAMAS)
export const LISTA = {
  pc: { estado: '', arquivos: '--pasta videos|toledo|tarefas|caminho [--texto palavras] [--dias N]', ler: '--arquivo caminho', entrar: '' },
  acervo: { resumo: '[--cliente X]', buscar: '[--cliente X] [--texto palavras] [--nunca-usada]', usados: '--cliente X', prontos: '--cliente X', falas: '--cliente X --texto palavra', atualizar: '' },
  preparo: { info: '--arquivo caminho', folha: '--arquivo caminho', quadros: '--arquivo caminho --em 1,5', texto: '--arquivo caminho', som: '--arquivo caminho', corte: '--arquivo caminho --trecho 4,8-8,2', leve: '--arquivo caminho', transcrever: '--arquivo caminho', placa: '' },
  pedido: { preparar: '--cliente X --frase "..."', responder: '<id> --respostas "..."', estado: '<id>', material: '<id>', lista: '' },
  letreiro: { aplicar: '"<vídeo>" "<roteiro.json>" --cliente X', olhar: '"<vídeo>" "<roteiro.json>" --cliente X', conferir: '"<roteiro.json>" --cliente X', amostra: '--cliente X', clientes: '' },
  trocar: { listar: '"<vídeo>"', fazer: '"<vídeo>" --palavra "errada=certa"' },
  leituras: { 'google-ads': '--conta X [--periodo hoje|ontem|7dias]', 'tiktok-pedidos': '', contas: '' }
};
const tem = (o, k) => Object.prototype.hasOwnProperty.call(o, k);
const existe = (p, s) => tem(LISTA, p) && tem(LISTA[p], s);
const TODOS = Object.entries(LISTA).flatMap(([p, ss]) => Object.keys(ss).map(s => [p, s]));
// O que se escreve pensando noutro nome. Só para sugerir.
const APELIDOS = { memoria: 'pc estado', ram: 'pc estado', disco: 'pc estado', espaco: 'pc estado', status: 'pc estado', info: 'pc estado', situacao: 'pc estado', versao: 'pc estado', saude: 'pc estado',
  pasta: 'pc arquivos', pastas: 'pc arquivos', listar: 'pc arquivos', abrir: 'pc ler', transcricao: 'preparo transcrever', frames: 'preparo quadros', procurar: 'acervo buscar', achar: 'acervo buscar', anuncios: 'leituras google-ads', 'google ads': 'leituras google-ads' };
const MANDAR = /\b(rod[ae]r?|execut[ae]r?|mand[ae]r?|manda|faca|use|usa|quero|pode|por favor|agora|ai|aqui|o|os|a|este|esse|isso|seguintes?|no|pc|so|e|depois|primeiro|oi|ola|claude|passo|\d+)\b|[^a-z0-9]/g;
const AJUDA = ['', 'ajuda', '--help', '-h'];

const simples = s => String(s || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();
const LIXO = '[\\s\\u200b-\\u200f\\u2060\\ufeff`*_>#"\'\u201c\u201d\u2022-]*';
const PALAVRA = new RegExp('^(' + LIXO + ')(comandos?|comand|comado|command|cmd)(?![a-z0-9])(.*)$', 'i');
const GRUDA = '[`*_\\s]*';
const SINAL = new RegExp('^' + GRUDA + '(?:[:\uff1a]+|=>?|->|[\u2013\u2014-](?!-))' + GRUDA + '(.*)$');

// Distância de letras (troca de vizinhas conta 1): "estaod" → "estado" = 1.
export function distancia(a, b) {
  const d = Array.from({ length: a.length + 1 }, (_, i) => [i, ...Array(b.length).fill(0)]);
  for (let j = 0; j <= b.length; j++) d[0][j] = j;
  for (let i = 1; i <= a.length; i++) for (let j = 1; j <= b.length; j++) {
    d[i][j] = Math.min(d[i - 1][j] + 1, d[i][j - 1] + 1, d[i - 1][j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1));
    if (i > 1 && j > 1 && a[i - 1] === b[j - 2] && a[i - 2] === b[j - 1]) d[i][j] = Math.min(d[i][j], d[i - 2][j - 2] + 1);
  }
  return d[a.length][b.length];
}
const folga = s => s.length <= 3 ? 1 : s.length <= 7 ? 2 : 3;

// O comando certo mais parecido ("pc estado"), ou null. Nunca é rodado sozinho.
export function parecido(programa, sub) {
  const a = simples(programa), b = simples(sub);
  let melhor = null, nota = 99;
  const ver = (n, p, s) => { if (n < nota) { nota = n; melhor = p + ' ' + s; } };
  for (const [p, s] of TODOS) {
    const dp = distancia(a, p), ds = distancia(b, s);
    if (dp <= folga(p) && ds <= folga(s) && dp < p.length && ds < s.length) ver(dp + ds, p, s);
    if (b && distancia(a, s) <= 1 && distancia(b, p) <= (p.length > 3 ? 1 : 0)) ver(1.5, p, s);          // trocados: "estado pc"
    if (distancia(a + b, p + s) <= 1) ver(1, p, s);                                                      // grudados: "pcestado"
    if (!tem(LISTA, a) && distancia(a, s) <= 1 && s.length > 3) ver(2.5 + distancia(a, s), p, s);         // faltou o programa: "estado"
  }
  if (melhor) return melhor;
  const ap = APELIDOS[a + ' ' + b] || (tem(LISTA, a) ? APELIDOS[b] : APELIDOS[a] || (a === 'pc' && APELIDOS[b])) || null;
  return ap && (!tem(LISTA, a) || a === 'pc' || ap.startsWith(a + ' ')) ? ap : null;
}

// Fora de aspas, travessão de celular no começo da palavra volta a ser "--" ("—cliente").
const travessao = s => s.split(/("[^"]*"|\u201c[^\u201d]*\u201d)/).map((x, i) => i % 2 ? x : x.replace(/(^|\s)[\u2013\u2014](?=[a-z])/gi, '$1--')).join('');

// "PC.Estado." → { programa: 'pc', sub: 'estado', args: '' }. Os argumentos ficam como vieram (caminho é com maiúscula mesmo).
function partir(resto, enfeitado) {
  let r = String(resto || '').replace(/[\u200b-\u200f\u2060\ufeff]/g, '').trim();
  if (enfeitado || /^`[^`]*`$/.test(r)) r = r.replace(/^[`*_]+|[`*_]+$/g, '').trim();
  const dentro = r.match(/^["\u201c']([^"\u201c\u201d']+)["\u201d']$/); if (dentro) r = dentro[1].trim();
  const m = r.match(/^(\S+)(?:\s+(\S+))?\s*([\s\S]*)$/);
  if (!m) return { programa: '', sub: '', args: '' };
  let p = simples(m[1]), s = simples(m[2]), args = m[3];
  const limpo = x => x.replace(/[.,;!?]+$/, '');
  if (!args) { if (s) s = limpo(s); else p = limpo(p); }
  const junto = p.match(/^([a-z]+)[._/:-]([a-z-]+)$/);        // "pc.estado", "pc-estado"
  if (junto && existe(junto[1], junto[2])) { args = (m[2] ? m[2] + ' ' : '') + args; p = junto[1]; s = junto[2]; }
  return { programa: p, sub: s, args: travessao(args.trim()) };
}
const escrever = c => 'COMANDO: ' + [c.programa, c.sub, c.args].filter(Boolean).join(' ');
const soArgumentos = a => !a || /^(--[a-z]|["\u201c]|[a-z]:\\)/i.test(a) || /^(?=\S*\d)[\w-]+$/.test(a);

// Que pedido é este?  null = pedido normal | { comando, texto } = comando (texto já no jeito que o PC entende)
//                     { sugestao } = parece comando, mas não dá para ter certeza: pergunta a quem mandou, sem gastar.
export function entender(texto) {
  const todas = String(texto || '').replace(/^[\s\u200b\ufeff]+/, '').split(/\r?\n/);
  const cerca = /^\s*```\w*\s*$/;
  let i = 0, fim = todas.length;
  if (cerca.test(todas[0])) { i = 1; while (i < fim && !todas[i].trim()) i++; for (let k = fim - 1; k > i; k--) if (cerca.test(todas[k])) { fim = k; break; } }
  const uma = todas.slice(i, fim), l = (uma[0] || '').normalize('NFC');
  const estrito = !!lerComando(texto);                       // o que já era comando antes continua sendo, sempre
  const m = simples(l).length === l.length ? simples(l).match(PALAVRA) : null;
  const sobra = uma.slice(1);
  const pronto = c => {
    const depois = sobra.join('\n').trim();
    return { comando: c, texto: escrever(c) + (depois ? '\n' + depois : '') };
  };
  if (m) {
    const original = l.slice(m[1].length + m[2].length), sinal = original.match(SINAL);
    const enfeitado = /[`*_]/.test(m[1]) || /[*_`]/.test(sinal ? original.slice(0, original.length - sinal[1].length) : original.slice(0, 2));
    let dito = sinal ? sinal[1] : original;
    if (/["'\u201c]/.test(m[1])) dito = dito.replace(/["'\u201d]\s*$/, '');   // a aspa que abriu antes do COMANDO
    const c = partir(dito, enfeitado);
    if (sinal && !c.programa) {                                       // "COMANDO:" sozinho e o comando na linha de baixo
      const k = sobra.findIndex(x => x.trim()), c2 = k >= 0 ? partir(sobra[k], enfeitado) : null;
      if (c2 && existe(c2.programa, c2.sub)) { sobra.splice(0, k + 1); return pronto(c2); }
    }
    if (estrito) return c.programa && c.sub && existe(c.programa, c.sub) ? pronto(c) : { comando: c, texto: uma.join('\n').trim() };
    if (sobra.some(x => /[a-z]{3}/i.test(x))) return null;   // tem mais pedido embaixo: quem lê é a IA (o PC só roda a 1ª linha)
    if (existe(c.programa, c.sub) && soArgumentos(c.args)) return pronto(c);
    if (tem(LISTA, c.programa) && soArgumentos(c.args) && sobra.join('').trim().length < 60) { const p = parecido(c.programa, c.sub); if (p && c.sub) return { sugestao: p, args: c.args }; }
    if (sinal && c.programa === 'ajuda' && !c.sub) return pronto(c);
    return null;
  }
  if (estrito) return { comando: lerComando(texto), texto: uma.join('\n').trim() };
  // Comando certinho no meio de quase nada: "Rode o COMANDO: pc estado", "1) COMANDO: pc estado", ou só "pc estado".
  // Em volta só pode haver palavra de mandar rodar: "Escreva no arquivo de notas:\nCOMANDO: pc estado" é pedido normal.
  const achados = []; let fora = '';
  for (const x of todas) {
    const k = simples(x).length === x.length ? simples(x).match(/^(.*?)\bcomandos?\b(.*)$/) : null;
    const s = k && x.slice(k[1].length).match(/^\S*?comandos?(.*)$/i), z = s && s[1].match(SINAL), c = z && partir(z[1], /[`*]/.test(x));
    if (c && existe(c.programa, c.sub) && soArgumentos(c.args)) { achados.push(c); fora += ' ' + simples(k[1]); } else fora += ' ' + simples(x);
  }
  if (achados.length && !fora.replace(MANDAR, '').trim()) return { sugestao: achados.map(c => [c.programa, c.sub].join(' ')).join(' / '), args: achados.length === 1 ? achados[0].args : '', varios: achados.length > 1 };
  const nu = partir(todas.join('\n').trim());
  if (!/\n/.test(String(texto).trim()) && existe(nu.programa, nu.sub) && (!nu.args || /^--[a-z]/i.test(nu.args))) return { sugestao: nu.programa + ' ' + nu.sub, args: nu.args };
  return null;
}

const novoDemais = info => { const v = versaoAgente(info); if (!v) return false; for (let i = 0; i < 3; i++) if (v[i] !== LISTA_DE[i]) return v[i] > LISTA_DE[i]; return false; };
const jeito = (nome, args = '') => { const [p, s] = nome.split(' '); return ('COMANDO: ' + nome + ' ' + (args || LISTA[p][s])).trim(); };

export const ParteComandoGuia = {
  // → { texto } para seguir o caminho de sempre, ou { resposta } para devolver já (nenhuma tarefa criada).
  async guiaComando(texto, pc) {
    if (!COMANDO.GUIA || !COMANDO.ligado) return { texto };
    const e = entender(texto);
    if (!e) return { texto };
    const info = await this.s.get('pcInfo:' + pc.id), sabe = conheceComando(info);
    const { programa = '', sub = '' } = e.comando || {}, nome = (programa + ' ' + sub).trim();
    const certo = e.comando && (existe(programa, sub) || AJUDA.includes(programa) || (tem(LISTA, programa) && AJUDA.includes(sub)));
    if (e.comando && sabe && (certo || novoDemais(info))) return { texto: e.texto };
    if (e.sugestao && !sabe && !e.comando && !/comando/i.test(simples(texto))) return { texto };   // "pc estado" solto num PC que não sabe comando: é pedido normal
    const sug = e.sugestao || (certo ? null : parecido(programa, sub));
    const r = { erro: '' };
    if (!sabe) {
      const outros = [];
      for (const p of await this.pcs()) if (p.id !== pc.id && conheceComando(await this.s.get('pcInfo:' + p.id))) outros.push(this.rotulo(p) + ((await this.online(p.id)).online ? ' (ligado)' : ' (desligado)'));
      r.erro = 'Não mandei e não gastei nada: o "' + this.rotulo(pc) + '" está com ' + ((info && info.versao) || 'uma versão que ainda não sei') + ' e COMANDO só existe do agente ' + COMANDO.VERSAO_MIN + ' em diante. ' +
        'Para ele saber, atualize o editor nesse PC. Sem atualizar, escreva o pedido normal, sem "COMANDO:" (abre a IA e demora mais).';
      r.quem_sabe = outros.length ? outros.join('; ') + '. Cada PC responde por ele mesmo; não troque de PC sozinho.' : 'nenhum outro PC ligado ao conector sabe';
      if (sug) r.comando_certo = jeito(sug.split(' / ')[0], e.args);
    } else if (e.sugestao) {
      r.erro = 'Não mandei e não gastei nada: parece um COMANDO, mas ' + (e.varios ? 'são vários juntos e vai um por tarefa' : 'a escrita não está certa') + '. Mande de novo com o comando na 1ª linha, sozinho. Se era pedido para a IA, escreva com outras palavras.';
      r.comando_certo = e.varios ? e.sugestao.split(' / ').map(x => 'COMANDO: ' + x).join(' | ') : jeito(e.sugestao, e.args);
    } else {
      r.erro = 'Não mandei e não gastei nada: o comando "' + nome.slice(0, 60) + '" não existe.' + (sug ? '' : ' Se era um pedido para a IA, tire o "COMANDO:" do começo.');
      if (sug) r.comando_certo = jeito(sug, e.comando.args);
      else r.existem = tem(LISTA, programa) ? programa + ': ' + Object.keys(LISTA[programa]).join(', ') : Object.entries(LISTA).map(([p, s]) => p + ' (' + Object.keys(s).join(', ') + ')').join('; ');
    }
    if (nome === 'pc estado' || sug === 'pc estado') r.ja_sei_do_pc = await this.oQueSeiDoPc(pc, info);
    return { resposta: r };
  },

  // O mesmo que o estado_pc já guarda, só deste PC. Nada é medido agora: por isso leva a hora.
  async oQueSeiDoPc(pc, info) {
    const { online, visto } = await this.online(pc.id), d = await this.discoDe(pc.id), i = info || {};
    const abertas = (await this.tarefas()).filter(t => (t.pc || 'pc1') === pc.id && ['fila', 'rodando', 'pergunta'].includes(t.estado));
    const n = x => abertas.filter(t => t.estado === x).length;
    const h = x => x ? new Date(x).toLocaleString('pt-BR', { timeZone: 'America/Sao_Paulo', day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit' }) : 'nunca';
    return { pc: this.rotulo(pc), ligado: online, ultimo_contato: h(visto), versao: i.versao || 'não sei',
      ...(Number.isInteger(i.ram_pct) ? { memoria_em_uso: i.ram_pct + '%' } : {}), ...(d ? { disco_livre: d.gb + ' GB (visto ' + h(d.em) + ')' } : {}),
      tarefas: n('rodando') + ' rodando, ' + n('fila') + ' na fila, ' + n('pergunta') + ' com pergunta', ...(i.aviso ? { aviso: String(i.aviso).slice(0, 160) } : {}), mais: 'estado_pc (todos os PCs, sem gastar)' };
  }
};

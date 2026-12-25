// Fila com a memória do PC cheia (25/12), com um PC simulado. Rodar: node servidor/teste/fila_memoria.teste.mjs
// Fato de 24/12: PC com 91% e 97%, tarefas paradas por horas e nenhum aviso. Textos inventados: repositório público.
import { Central } from '../src/index.js';
import * as M from '../src/pc.js';
let F = {}; try { F = await import('../src/fila_memoria.js'); } catch (e) { /* código de antes: prova o defeito */ }
let off = 0; const real = Date.now, base = Date.parse('2026-12-24T11:00:00Z') - real();   // 8 h de Brasília
Date.now = () => real() + base + off;
const rst = globalThis.setTimeout; globalThis.setTimeout = (f, ms) => rst(f, Math.max(1, ms / 1000));
const sha256 = async s => Buffer.from(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(s))).toString('hex');
const U = { json: (o, st = 200) => ({ st, o }), sha256, iguais: (a, b) => a === b }, MIN = 60e3, H = 60 * MIN;
const req = (body, chave) => ({ url: 'https://teste.exemplo/x', json: async () => body, headers: { get: () => chave ? 'Bearer ' + chave : '' } });
const K = 'a'.repeat(40), K2 = 'b'.repeat(40), L = 'PC do Leonardo', G = 'PC Gabriela';
let total = 0, ok = 0;
const conf = (n, c, d) => { total++; if (c) { ok++; console.log('  certo  ' + n); } else console.log('  ERRADO ' + n + '  ' + String(JSON.stringify(d)).slice(0, 500)); };
async function novo(dois) {
  off = 0;
  const m = new Map(), av = [];
  const s = { async get(k) { return structuredClone(m.get(k)); }, async put(k, v) { for (const [a, b] of typeof k === 'object' ? Object.entries(k) : [[k, v]]) m.set(a, structuredClone(b)); },
    async delete(k) { (Array.isArray(k) ? k : [k]).forEach(x => m.delete(x)); } };
  const C = new Central({ storage: s, waitUntil() {} }, {});
  const P = C.pc; P.av = av; P.m = m; P.falha = false;
  C.avisarCelular = async (texto, titulo) => { if (P.falha) throw new Error('sem rede'); av.push(titulo + ' | ' + texto); return { ok: true }; };
  const liga = async (chave, nome, apelido) => { const r = await P.rota(req({ chave, nome }), '/pc/registrar', U); await P.ferramenta('ligar_pc', { codigo: r.o.codigo, apelido }, U); };
  await liga(K, 'Leonardo', L); if (dois) await liga(K2, 'Gabi', G);
  // o PC diz o que tem (ids), quantas rodam e a memória, como o conector de verdade
  P.poll = async (x, k = K) => (await P.rota(req({ abas: 2, versao: 'agente 1.16.0 · editor 2.31.3', nome: 'x', rodando: 0, livres: 10, ids: [], ...x }, k), '/pc/pedidos', U)).o.tarefas;
  P.T = async a => (await P.ferramenta('tarefa_no_pc', { pc: L, sem_insistir: true, ...a }, U)).id;
  P.ver = id => P.ferramenta('ver_tarefa_pc', { id, esperar: false }, U);
  P.passo = id => P.rota(req({ id, linha: 'O PC começou a tarefa.' }, K), '/pc/andamento', U);
  P.fim = (id, k = K) => P.rota(req({ id, estado: 'feita', resposta: 'ok, tudo listado', sessao: '' }, k), '/pc/resultado', U);
  // passa o tempo de verdade: a cada minuto o PC dá sinal e o vigia roda
  P.andar = async (min, x, k = K) => { for (let i = 0; i < min; i++) { off += MIN; const y = typeof x === 'function' ? x(i) : x; if (y.rodando) await P.rota(req({ id: y.ids[0], linha: 'passo ' + i }, k), '/pc/andamento', U); await P.poll(y, k); await P.vigiar(Date.now()); } };
  P.mem = () => av.filter(a => /memória/i.test(a));
  await P.poll({}); if (dois) await P.poll({}, K2);
  return P;
}
const LEVE = { texto: 'Liste os arquivos da pasta Notas', peso: 'leve', tela: false }, NAV = { texto: 'Abra o site da Loja A no navegador e leia o título', tela: true };

{ // 1. servidor não segura entrega por memória
  const P = await novo(), a = await P.T(LEVE), b = await P.T(NAV);
  const l = (await P.poll({ ram_pct: 97 })).map(x => x.id);
  conf('1 memória 97%, nada rodando: o servidor entrega a leve e a de navegador', l.includes(a) && l.includes(b), l);
}
{ // 2. uma pesada roda e outra espera pela memória: ele fica sabendo, uma vez
  const P = await novo(), a = await P.T(NAV); await P.poll({ ram_pct: 97 }); await P.passo(a);
  const b = await P.T(LEVE); await P.poll({ ram_pct: 97, rodando: 1, livres: 9, ids: [a] });
  const x = { ram_pct: 97, rodando: 1, livres: 9, ids: [a, b] };
  await P.andar(10, x); conf('2a espera curta (10 min): nenhum aviso de memória', !P.mem().length, P.av);
  await P.andar(170, i => ({ ...x, ram_pct: i % 7 ? 97 : 80 }));   // a memória oscila no limite
  conf('2b 3 h parada pela memória: UM aviso, com o PC, a memória e a tarefa', P.mem().length === 1 && /PC do Leonardo/.test(P.mem()[0]) && /9[0-9]%/.test(P.mem()[0]) && P.mem()[0].includes(b), P.av);
  conf('2c nada foi cancelado', (await P.tarefas()).find(t => t.id === b).estado === 'fila');
  conf('2d ver_tarefa diz que espera a memória', /memória/.test((await P.ver(b)).esperando || ''), await P.ver(b));
}
{ // 3. nada rodando e a entregue não começa: memória NÃO é o motivo (com nada rodando o conector começa mesmo cheio)
  const P = await novo(), a = await P.T(NAV); await P.poll({ ram_pct: 91 });
  const x = { ram_pct: 91, ids: [a] };
  await P.andar(10, x); const v = await P.ver(a);
  conf('3a não promete "começa sozinha quando a memória liberar" com nada rodando', !/quando liberar/.test(v.esperando || ''), v);
  await P.andar(170, x);
  conf('3b 3 h com nada rodando e a tarefa parada: UM aviso', P.av.filter(t => t.includes(a)).length === 1, P.av);
}
{ // 4. de madrugada fica calado e sai às 7 h
  const P = await novo(); off = 17 * H;   // 1 h da manhã
  await P.poll({}); const a = await P.T(NAV); await P.poll({ ram_pct: 97 }); await P.passo(a);
  const b = await P.T(LEVE); const x = { ram_pct: 97, rodando: 1, livres: 9, ids: [a, b] }; await P.poll(x);
  await P.andar(300, x); const noite = P.mem().length; await P.andar(80, x);
  conf('4 madrugada: calado; depois das 7 h: um aviso', noite === 0 && P.mem().length === 1, [noite, P.av]);
}
{ // 5. não atrapalha: memória boa, PC sem vaga (tem aviso próprio), PC fora do ar, começou logo
  let P = await novo(), a = await P.T(NAV); await P.poll({ ram_pct: 60 }); await P.passo(a);
  let b = await P.T(LEVE); await P.poll({ ram_pct: 60, rodando: 1, livres: 9, ids: [a] });
  await P.andar(60, { ram_pct: 60, rodando: 1, livres: 9, ids: [a, b] }); conf('5a memória em 60%: nenhum aviso de memória', !P.mem().length, P.av);
  P = await novo(); a = await P.T(NAV); await P.poll({ ram_pct: 97 }); await P.passo(a); b = await P.T(LEVE);
  await P.poll({ ram_pct: 97, rodando: 1, livres: 0, ids: [a] }); await P.andar(60, { ram_pct: 97, rodando: 1, livres: 0, ids: [a, b] });
  conf('5b PC sem vaga: não dobra o aviso de PC cheio', !P.mem().length && P.av.some(t => /cheio/.test(t)), P.av);
  P = await novo(); a = await P.T(NAV); await P.poll({ ram_pct: 97 }); await P.passo(a); b = await P.T(LEVE); await P.poll({ ram_pct: 97, rodando: 1, livres: 9, ids: [a] });
  for (let i = 0; i < 60; i++) { off += MIN; await P.vigiar(Date.now()); }
  conf('5c PC fora do ar: só o aviso de sempre', !P.mem().length, P.av);
}
{ // 6. várias esperando = um aviso só; esvaziou e parou de novo muito depois = outro
  const P = await novo(), a = await P.T(NAV); await P.poll({ ram_pct: 97 }); await P.passo(a);
  const f = []; for (let i = 0; i < 4; i++) f.push(await P.T({ ...LEVE, texto: 'Liste os arquivos da pasta ' + 'ABCD'[i], sem_agrupar: true }));
  const x = { ram_pct: 97, rodando: 1, livres: 9, ids: [a, ...f] }; await P.poll(x);
  await P.andar(60, x); conf('6a 4 esperando: um aviso só', P.mem().length === 1 && /4 tarefas/.test(P.mem()[0]), P.av);
  for (const id of f) await P.fim(id); await P.andar(240, { ram_pct: 97, rodando: 1, livres: 9, ids: [a] });
  const n = P.mem().length, c = await P.T({ ...LEVE, texto: 'Liste os arquivos da pasta E' }), y = { ...x, ids: [a, c] }; await P.poll(y); await P.andar(60, y);
  conf('6b fila esvaziou; parou de novo horas depois: avisa de novo', n === 1 && P.mem().length === 2, P.av);
}
{ // 6c. dia cheio: a fila anda devagar, sempre com outra esperando 40 min → nunca vira chuva de aviso
  const P = await novo(), a = await P.T(NAV); await P.poll({ ram_pct: 97 }); await P.passo(a);
  for (let i = 0; i < 12; i++) { const b = await P.T({ ...LEVE, texto: 'Liste os arquivos da pasta ' + i }), x = { ram_pct: 97, rodando: 1, livres: 9, ids: [a, b] }; await P.poll(x); await P.andar(40, x); await P.fim(b); }
  conf('6c 8 h de fila lenta, 12 esperas de 40 min: no máximo 2 avisos', P.mem().length >= 1 && P.mem().length <= 2, P.mem());
}
{ // 7. o celular não recebeu: tenta outra vez; e o interruptor desliga
  const P = await novo(), a = await P.T(NAV); await P.poll({ ram_pct: 97 }); await P.passo(a);
  const b = await P.T(LEVE), x = { ram_pct: 97, rodando: 1, livres: 9, ids: [a, b] }; await P.poll(x);
  P.falha = true; await P.andar(40, x); P.falha = false; await P.andar(70, x);
  conf('7a o aviso falhou no envio: sai depois, uma vez', P.mem().length === 1, P.av);
  if (F.FILA_MEMORIA) {
    F.FILA_MEMORIA.ligado = false;
    const Q = await novo(), c = await Q.T(NAV); await Q.poll({ ram_pct: 97 }); await Q.passo(c); const d = await Q.T(LEVE), y = { ram_pct: 97, rodando: 1, livres: 9, ids: [c, d] };
    await Q.poll(y); await Q.andar(60, y); conf('7b desligado: como antes', !Q.mem().length, Q.av); F.FILA_MEMORIA.ligado = true;
    conf('7c está na lista de interruptores', 'FILA_MEMORIA.ligado' in M.INTERR_PADRAO);
  }
}
{ // 8. só o PC cheio entra no aviso
  const P = await novo(true), a = await P.T({ ...NAV, pc: G }); await P.poll({ ram_pct: 91 }, K2); await P.rota(req({ id: a, linha: 'começou' }, K2), '/pc/andamento', U);
  const b = await P.T({ ...LEVE, pc: G }), x = { ram_pct: 91, rodando: 1, livres: 1, ids: [a, b] }; await P.poll(x, K2);
  for (let i = 0; i < 60; i++) { await P.poll({ ram_pct: 97 }); await P.andar(1, x, K2); }
  conf('8 PC Gabriela parado, o outro sem fila: um aviso, só dela', P.mem().length === 1 && /PC Gabriela/.test(P.mem()[0]) && !/Leonardo/.test(P.mem()[0]), P.av);
}
console.log((ok === total ? 'fila_memoria: ok ' : 'fila_memoria: FALHOU ') + ok + '/' + total);
process.exit(ok === total ? 0 : 1);

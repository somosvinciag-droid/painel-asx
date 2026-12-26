// Login do Claude em cada PC (26/12), com PCs simulados. Rodar: node servidor/teste/login_pc.teste.mjs
// Fato de 26/12: o login comum de um PC venceu, 2 tarefas falharam e estado_pc seguia "claude: pronto". Textos inventados: repositório público.
import { Central } from '../src/index.js';
import * as M from '../src/pc.js';
import { avisoLogin, limparLogin, LOGIN_PC } from '../src/login_pc.js';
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

const D = 24 * H, dia = n => new Date(Date.now() - 3 * H + n * D).toISOString().slice(0, 10), LOG = P => P.av.filter(a => /login/i.test(a));
const est = async (P, nome = L) => (await P.ferramenta('estado_pc', {}, U)).pcs.find(x => x.apelido === nome);
const bom = { comum: 'vale', vence: null, ano: false, ano_vence: null, ano_recusado: false };
const FALTA = "Falta entrar na conta do Claude neste PC. Para não precisar mais: abra 'Entrar no Claude para sempre.bat' (uma vez, vale 1 ano).";
{
  const P = await novo();
  await P.poll({ claude: 'pronto', login: { ...bom, vence: dia(20) } }); let e = await est(P);
  conf('1a valendo por 20 dias: pronto, com a data, sem aviso', e.info.claude === 'pronto' && /vale até \d\d\/\d\d\/20\d\d/.test(e.info.login.comum) && !e.info.atencao_login && !LOG(P).length, [e.info, P.av]);
  await P.poll({ login: { ...bom, vence: dia(4) } }); e = await est(P);
  conf('1b faltam 4 dias e não tem o de 1 ano: 1 aviso cedo, com o que fazer', LOG(P).length === 1 && /vence/.test(LOG(P)[0]) && /Entrar no Claude para sempre/.test(LOG(P)[0]) && e.info.atencao_login, [e.info, P.av]);
  for (let i = 0; i < 50; i++) { off += 10 * MIN; await P.poll({ login: { ...bom, vence: dia(4) } }); }
  conf('1c 8 h de sinais depois: nenhum aviso repetido por causa do mesmo prazo', LOG(P).filter(a => a.includes(dia(4).split('-').reverse().join('/'))).length <= 1, P.av);
}
{
  const P = await novo();
  for (let i = 0; i < 5; i++) await P.poll({ claude: 'pronto', login: { ...bom, comum: 'caiu' } });
  const e = await est(P);
  conf('2a caiu sem o de 1 ano: SEM LOGIN no estado e 1 aviso, sem nenhuma tarefa falhar', e.info.claude === 'SEM LOGIN' && LOG(P).length === 1 && /ficou sem login/.test(LOG(P)[0]), [e.info, P.av]);
  await P.poll({ claude: 'pronto', login: bom });
  conf('2b ele entrou: volta a pronto', (await est(P)).info.claude === 'pronto' && !(await est(P)).info.atencao_login);
  await P.poll({ login: { ...bom, comum: 'caiu' } });
  conf('2c caiu de novo outro dia: avisa de novo', LOG(P).length === 2, P.av);
}
{
  const P = await novo();
  await P.poll({ claude: 'pronto', login: { ...bom, comum: 'caiu', ano: true, ano_vence: dia(300) } }); const e = await est(P);
  conf('3a caiu e tem o de 1 ano: segue pronto, dizendo com qual, sem incomodar', e.info.claude === 'pronto (com o login de 1 ano)' && !LOG(P).length && /guardado, vale até/.test(e.info.login.de_1_ano), [e.info, P.av]);
  await P.poll({ login: { ...bom, ano: true, ano_vence: dia(29) } });
  conf('3b o de 1 ano a 29 dias do fim: 1 aviso', LOG(P).length === 1 && /1 ano está acabando/.test(LOG(P)[0]), P.av);
  await P.poll({ login: { ...bom, comum: 'caiu', ano: true, ano_recusado: true, ano_vence: dia(200) } });
  conf('3c o de 1 ano recusado e o comum caído: SEM LOGIN e aviso', (await est(P)).info.claude === 'SEM LOGIN' && LOG(P).length === 2, P.av);
}
{ // agente antigo: não manda login
  const P = await novo(), a = await P.T({ texto: 'Liste os arquivos da pasta Notas', tela: false, sem_retentar: true }); await P.poll({ claude: 'pronto' });
  await P.rota(req({ id: a, estado: 'erro', resposta: FALTA, sessao: '', gasto: { entrada: 0, saida: 0, custo_usd: 0 } }, K), '/pc/resultado', U);
  await P.poll({ claude: 'pronto' }); let e = await est(P);
  conf('4a agente antigo: a tarefa que falhou por login muda o estado para SEM LOGIN', e.info.claude === 'SEM LOGIN', e.info);
  const b = await P.T({ texto: 'Conte os arquivos da pasta Contas', tela: false }); await P.poll({ claude: 'pronto' });
  await P.rota(req({ id: b, estado: 'feita', resposta: 'São 12 arquivos.', sessao: '', gasto: { entrada: 500, saida: 400, custo_usd: 0.01 } }, K), '/pc/resultado', U);
  e = await est(P);
  conf('4b outra trabalhou: volta a pronto', e.info.claude === 'pronto' && !e.info.atencao_login, e.info);
  const c = await P.T({ texto: 'Abra o site da Loja A e leia o título', tela: true }); await P.poll({ claude: 'pronto' });
  await P.rota(req({ id: c, estado: 'erro', resposta: 'O site da Loja A pediu login.', sessao: '', gasto: { entrada: 500, saida: 400, custo_usd: 0.01 } }, K), '/pc/resultado', U);
  conf('4c site pedindo login não é o login do Claude', (await est(P)).info.claude === 'pronto');
}
{ // o que chega do PC não é de confiança
  const mau = { comum: 'caiu', vence: '<b>x', ano: 'sim', ano_vence: '2027-1-1', token: 'segredo', email: 'a@b.c' }, l = limparLogin(mau);
  conf('5a só estado e datas passam', JSON.stringify(l) === JSON.stringify({ comum: 'caiu', vence: null, ano: false, ano_vence: null, ano_recusado: false }), l);
  conf('5b login que não é objeto, ou estado inventado: ignorado', !limparLogin('x') && !limparLogin(null) && !limparLogin({ comum: 'talvez' }));
  const P = await novo(); await P.poll({ login: { ...mau, comum: 'vale' } });
  conf('5c nada estranho fica guardado', !JSON.stringify([...P.m]).includes('segredo') && !JSON.stringify([...P.m]).includes('a@b.c'));
  P.s.put = (put => async (k, v) => { if (String(k).startsWith('pcLogin')) throw new Error('x'); return put(k, v); })(P.s.put);
  const a = await P.T({ texto: 'Liste os arquivos da pasta Notas', tela: false });
  conf('5d erro ao anotar o login não segura a tarefa', (await P.poll({ login: { ...bom, comum: 'caiu' } })).some(x => x.id === a));
}
{
  const P = await novo(); await P.ferramenta('ajustar_pc', { interruptor: 'LOGIN_PC.ligado', valor: false }, U);
  await P.poll({ claude: 'pronto', login: { ...bom, comum: 'caiu' } });
  conf('6 desligado: tudo como antes', (await est(P)).info.claude === 'pronto' && !LOG(P).length, [(await est(P)).info, P.av]);
  await P.ferramenta('ajustar_pc', { interruptor: 'LOGIN_PC.ligado', valor: null }, U);
}
conf('7 o aviso diz o PC, e nunca pede código nem senha', (v => v.titulo.includes('PC X') && !/senha|c[oó]digo/i.test(v.texto))(avisoLogin({ ...bom, comum: 'caiu' }, 'PC X', Date.now())));
console.log(`\nLogin em cada PC: ${ok} de ${total} certos`); process.exit(ok === total ? 0 : 1);

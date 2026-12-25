// Vigia calado (S5, 24/12): qual aviso se perde quando algo falha no meio? Usa o servidor inteiro (Central) com relógio,
// armazenamento e ntfy de mentira. Rodar: node teste/vigia_calado.teste.mjs. Tudo inventado: este repositório é público.
import * as I from '../src/index.js';
import * as M from '../src/pc.js';
import { IDEIAS } from '../src/ideias.js';
IDEIAS.ligado = false;
const A = await import('../src/aviso_certo.js').then(x => x.AVISO_CERTO, () => null);   // null = código de antes (para provar o defeito)
const MIN = 60e3, H = 60 * MIN;
const real = Date.now.bind(Date);
let relogio = real(); Date.now = () => relogio;
let total = 0, ok = 0;
const conf = (n, c, d) => { total++; if (c) ok++; console.log((c ? '  CERTO  ' : '  ERRADO ') + n + (c ? '' : '  -> ' + JSON.stringify(d === undefined ? null : d).slice(0, 400))); };
const as = (h, m = 0, dia = 22) => Date.UTC(2026, 11, dia, h + 3, m);   // hora de Brasília

// Mundo: modo do ntfy ('ok', 429, 500, 'tempo' = só cai quando o servidor desiste, 'chegou' = entregou mas a resposta se perdeu)
function mundo(quando) {
  relogio = quando;
  const m = new Map(), cel = [], espera = []; const w = { m, cel, modo: 'ok', pedidos: 0, semLimite: 0, estraga: null };
  globalThis.fetch = async (u, o = {}) => {
    if (!String(u).startsWith('https://ntfy.sh')) throw new Error('rede fechada no teste');
    w.pedidos++;
    const b = JSON.parse(o.body), modo = typeof w.modo === 'function' ? w.modo(b) : w.modo;
    if (!o.signal) w.semLimite++;
    if (modo === 'tempo' || modo === 'chegou') { if (modo === 'chegou') cel.push({ em: relogio, ...b }); throw new DOMException('The operation timed out.', 'TimeoutError'); }
    if (modo !== 'ok') return new Response(w.corpo || 'x', { status: modo, headers: w.retry ? { 'retry-after': w.retry } : {} });
    cel.push({ em: relogio, ...b }); return new Response('{}');
  };
  const storage = {
    async get(k) { if (w.estraga && w.estraga(k)) throw new Error('armazenamento falhou'); return structuredClone(m.get(k)); },
    async put(k, v) { if (typeof k === 'object') { for (const [a, b] of Object.entries(k)) m.set(a, structuredClone(b)); } else m.set(k, structuredClone(v)); },
    async delete(k) { (Array.isArray(k) ? k : [k]).forEach(x => m.delete(x)); },
    async setAlarm(t) { w.alarme = t; }, async deleteAlarm() { w.alarme = 0; }
  };
  m.set('ntfy', 'canal-falso-123');
  m.set('pcs', [{ id: 'pc1', hash: 'x', nome: 'NOTE', apelido: 'PC do Leonardo', principal: true, ligado: quando }]);
  w.C = new I.Central({ storage, waitUntil: p => espera.push(p) }, {});
  w.vivo = id => m.set('pcVisto:' + (id || 'pc1'), relogio);
  w.espera = () => Promise.all(espera.splice(0));
  w.volta = async () => { const r = await w.C.fetch(new Request('https://interno/pc/vigiar', { method: 'POST', headers: { 'X-Painel-Interno': '1' } })); await Promise.all(espera.splice(0)); return { st: r.status, o: await r.json() }; };
  // anda n minutos, uma volta por minuto (vivo = o PC dá sinal; cron = false: o relógio do servidor parou)
  w.anda = async (n, { vivo = true, cron = true } = {}) => { let r; for (let i = 0; i < n; i++) { relogio += MIN; if (vivo) w.vivo(); if (cron) r = await w.volta(); } return r; };
  w.tarefa = (id, x) => { const l = m.get('pcTarefas') || []; l.push({ id, pc: 'pc1', texto: 'Tarefa ' + id, pasta: 'geral', estado: 'fila', criado: relogio, atualizado: relogio, progresso: [], tela: false, ...x }); m.set('pcTarefas', l); };
  w.muda = (id, x) => { const l = m.get('pcTarefas'); Object.assign(l.find(t => t.id === id), x); };
  w.tem = re => cel.filter(a => re.test(a.title + '\n' + a.message));
  // o que o celular mostra: aviso com o mesmo sequence_id troca o anterior
  w.tela = () => { const v = new Map(); cel.forEach((a, i) => v.set(a.sequence_id || 'solto' + i, a)); return [...v.values()]; };
  w.estado = () => w.C.pc.ferramenta('estado_pc', {}, {});
  w.avisa = (...a) => w.C.pc.avisar(...a).catch(e => ({ erro: String(e) }));   // quem chama no servidor também engole o erro
  w.vivo(); return w;
}
const pergunta = (r = 'Qual cor uso no fundo? 1) Azul 2) Verde') => ({ estado: 'pergunta', resposta: r, num: 1 });

console.log('A) o envio falha');
for (const modo of [429, 500, 'tempo']) {
  const w = mundo(as(14)); w.tarefa('aaaa1111', pergunta()); w.modo = modo;
  await w.anda(18);   // 15 min: "1 tarefa esperando você"
  const durante = w.cel.length; w.modo = 'ok'; await w.anda(25);
  conf('ntfy ' + modo + ' por 18 min: o lembrete da pergunta chega depois, uma vez só', durante === 0 && w.tem(/esperando você/).length === 1, w.cel.map(a => a.title));
}
{ const w = mundo(as(14)); w.tarefa('aaaa1111', { estado: 'fila' }); await w.volta(); w.modo = 429;
  await w.anda(5, { vivo: false }); w.modo = 'ok'; await w.anda(25, { vivo: false });
  conf('ntfy 429: "PC parou de responder" chega depois, uma vez só', w.tem(/parou de responder/).length === 1, w.cel.map(a => a.title)); }
{ const w = mundo(as(14)); w.modo = 500; const r = await w.avisa('Terminei X', 'tarefa pronta', { tarefa: 'zz' });
  w.modo = 'ok'; relogio += MIN; const r2 = await w.avisa('Terminei X', 'tarefa pronta', { tarefa: 'zz' }); await w.anda(3);
  conf('aviso que falhou e é mandado de novo não vira "já avisado" sem ter chegado', !r.ok && w.tem(/Terminei X/).length === 1, { r, r2, n: w.cel.length }); }
{ const w = mundo(as(14)); w.modo = 'chegou'; await w.avisa('Conta fechada', 'Geral'); w.modo = 'ok'; await w.anda(30);
  conf('chegou mas a resposta se perdeu: a nova tentativa troca o aviso no celular, não vira 2', w.tela().filter(a => /Conta fechada/.test(a.message)).length === 1, w.cel); }
{ const w = mundo(as(14)); await w.avisa('Oi', 'Geral'); conf('o envio tem tempo máximo (não segura o vigia para sempre)', w.semLimite === 0, w.semLimite); }
{ const w = mundo(as(14)); w.m.set('lembretes', [{ em: as(14, 1), texto: 'Buscar a peça', criado: relogio }]); w.modo = 500;
  relogio = as(14, 1); await w.C.alarm(); w.modo = 'ok'; for (let i = 0; i < 5 && w.alarme; i++) { relogio = w.alarme; await w.C.alarm(); }
  conf('lembrete do carro que falhou é tentado de novo e chega uma vez', w.tem(/Buscar a peça/).length === 1, w.cel.length); }

console.log('B) um passo do vigia dá erro no meio');
{ const w = mundo(as(14)); w.m.set('pcs', [...w.m.get('pcs'), { id: 'pc2', hash: 'y', nome: 'DESK', apelido: 'PC Gabriela', ligado: relogio }]);
  w.vivo('pc2'); w.tarefa('bbbb2222', { pc: 'pc2' }); w.tarefa('aaaa1111', pergunta());
  w.estraga = k => k === 'pcGasto';   // o passo do gasto quebra em toda volta
  const r = await w.anda(20);
  conf('gasto quebrado: o lembrete da pergunta sai mesmo assim', w.tem(/esperando você/).length === 1, { r, t: w.cel.map(a => a.title) });
  conf('gasto quebrado: "PC parou de responder" sai mesmo assim', w.tem(/Gabriela parou de responder/).length === 1, w.cel.map(a => a.title));
  conf('alguém fica sabendo: 1 aviso dizendo o que quebrou', w.tem(/vigia/i).length === 1 && /gasto/i.test(w.tem(/vigia/i)[0].message), w.cel.map(a => a.title));
  await w.anda(120); conf('2 h quebrado: continua 1 aviso só', w.tem(/vigia/i).length === 1, w.tem(/vigia/i).length); }
{ const w = mundo(as(14)); w.tarefa('cccc3333', { estado: 'rodando', resposta: undefined }); w.tarefa('aaaa1111', pergunta());
  w.muda('cccc3333', { estado: 'pergunta', texto: { estranho: 1 }, resposta: { tambem: 1 } });   // tarefa estragada na lista
  await w.anda(20); const e = await w.estado().catch(x => ({ erro: String(x) }));
  conf('uma tarefa estragada não cala o vigia: PC que cai é avisado', (await w.anda(6, { vivo: false }), w.tarefa('dddd4444', {}), await w.anda(2, { vivo: false }), w.tem(/parou de responder/).length === 1), { t: w.cel.map(a => a.title), e: e.erro }); }
{ const w = mundo(as(14)); w.tarefa('aaaa1111', pergunta()); let n = 0; const P = w.C.pc, volta = P.voltarAgora; P.voltarAgora = async () => { n++; throw new Error('quebrou'); };
  await w.anda(18); conf('erro logo no 1º passo: os seguintes rodam', n === 18 && w.tem(/esperando você/).length === 1, w.cel.map(a => a.title)); P.voltarAgora = volta; }
{ // erro passageiro no meio do passo das perguntas: nada fica marcado como avisado sem aviso
  const w = mundo(as(14)); w.tarefa('aaaa1111', pergunta()); await w.anda(14); let n = 0; w.estraga = k => k === 'pcGasto' && n++ < 3;
  await w.anda(6); conf('erro passageiro bem na hora do lembrete: sai 1 vez, não some nem repete', w.tem(/esperando você/).length === 1, w.cel.map(a => a.title)); }

console.log('C) o relógio para');
{ const w = mundo(as(14)); w.tarefa('aaaa1111', pergunta()); await w.anda(5); await w.anda(40, { cron: false }); await w.anda(2);
  conf('40 min parado: o lembrete atrasado sai na 1ª volta, uma vez', w.tem(/esperando você/).length === 1, w.cel.map(a => a.title)); }
{ const w = mundo(as(6, 40)); w.tarefa('eeee5555', { estado: 'feita', resposta: 'pronto', atualizado: as(3) }); await w.anda(10); relogio = as(8, 5); await w.anda(10);
  await w.anda(60);
  conf('parado das 6h50 às 8h05: o bom dia sai atrasado, uma vez', w.tem(/Bom dia/).length === 1, w.cel.map(a => a.title)); }
{ const w = mundo(as(9)); w.tarefa('eeee5555', { estado: 'feita', resposta: 'pronto', atualizado: as(3) }); await w.anda(60);
  conf('ligado pela 1ª vez às 9h: não inventa bom dia', w.tem(/Bom dia/).length === 0, w.cel.map(a => a.title)); }
{ const w = mundo(as(14)); await w.anda(3); const K = 'k'.repeat(40);
  w.m.get('pcs')[0].hash = Buffer.from(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(K))).toString('hex');
  const bate = async () => { await w.C.fetch(new Request('https://x.exemplo/pc/andamento', { method: 'POST', headers: { Authorization: 'Bearer ' + K }, body: '{}' })); await w.espera(); };
  w.tarefa('aaaa1111', pergunta());
  for (let i = 0; i < 240; i++) { relogio += 15e3; await bate(); }   // 60 min sem cron, o PC falando a cada 15 s
  const e = await w.estado();
  conf('relógio parado e PC falando: o servidor percebe e avisa 1 vez', w.tem(/vigia/i).length === 1, w.cel.map(a => a.title));
  conf('relógio parado: o PC falando faz a volta no lugar dele, e o lembrete sai', w.tem(/esperando você/).length === 1, w.cel.map(a => a.title));
  conf('estado_pc diz que o relógio parou', e.vigia && /relógio/.test(e.vigia.atencao || ''), e.vigia); }
{ const w = mundo(as(14)); await w.anda(3); const e = await w.estado();
  conf('estado_pc mostra a última passada boa, sem alarme', e.vigia && /14:03/.test(e.vigia.ultima_passada_boa) && !e.vigia.atencao, e.vigia);
  await w.anda(11, { cron: false }); const e2 = await w.estado(); conf('estado_pc: mais de 10 min sem passada boa = atenção', e2.vigia && !!e2.vigia.atencao, e2.vigia);
  w.modo = 429; await w.avisa('A', 'B'); const e3 = await w.estado(); conf('estado_pc conta o aviso preso', e3.vigia && e3.vigia.avisos_presos === 1, e3.vigia); }
{ // 25/12: 16 avisos presos e ninguém sabia por quê: o motivo que o ntfy manda aparece no estado_pc
  const w = mundo(as(14)); await w.anda(3); w.modo = 429; w.retry = '3600';
  w.corpo = JSON.stringify({ code: 42908, http: 429, error: 'limit reached: daily message quota reached; see https://ntfy.sh/docs/x', link: 'https://ntfy.sh' });
  await w.avisa('A', 'B'); await w.anda(4); const v = (await w.estado()).vigia;
  conf('estado_pc diz o motivo do ntfy e há quanto tempo', /429 \(42908: limit reached: daily message quota reached see\), tentar em 60 min, há [34] min/.test(v.atencao) && !/https/.test(v.atencao), v);
  w.modo = 'ok'; await w.anda(40); const e = await w.estado(); conf('voltou: os presos saem e o aviso de defeito some', !e.vigia.atencao && !e.vigia.avisos_presos, e.vigia);
  w.modo = 500; w.corpo = '<html>'; await w.avisa('C', 'D'); conf('resposta que não é do formato: só o número', /ntfy respondeu 500(,|$)/.test(((await w.estado()).vigia.atencao || '').replace(/^.*falhando: /, '').replace(/, tentar.*$|\.$/, '')), (await w.estado()).vigia); }

console.log('D) PC cai de madrugada');
{ const w = mundo(as(3)); w.tarefa('ffff6666', { criado: as(1), atualizado: as(1) }); await w.anda(5); const caiu = relogio;
  await w.anda(300, { vivo: false }); // até 8h05
  const noite = w.tem(/parou de responder/); conf('caiu 3h05: aviso da madrugada sai calado', noite.length === 1 && noite[0].priority === 2, noite);
  // 25/12: "vai vencer" (vence.js) é outro assunto, a tarefa e a hora em que ela vence, mesmo citando o PC sem sinal; conta à parte.
  const vai = a => /vai vencer|vão vencer/.test(a.title);
  const dia = w.cel.filter(a => a.em >= as(7) && a.em <= as(8, 5) && a.priority >= 3 && /sem sinal/i.test(a.message));
  conf('continua caído às 8h: ele fica sabendo de dia, 1 vez, com som', dia.filter(a => !vai(a)).length === 1, w.cel.map(a => [a.title, a.priority]));
  conf('e a tarefa que vence por isso avisa 1 vez só, com a hora e o id', dia.filter(vai).length === 1 && /vence 09h0\d, id ffff6666/.test(dia.filter(vai)[0].message), dia.map(a => a.message)); }
{ const w = mundo(as(3)); w.tarefa('ffff6666', { criado: as(1), atualizado: as(1) }); await w.anda(5); await w.anda(20, { vivo: false }); w.muda('ffff6666', { estado: 'feita' }); await w.anda(280);
  conf('caiu e voltou antes das 7h: sem alarme de dia', !w.cel.some(a => a.em >= as(7) && /sem sinal/i.test(a.message)), w.cel.map(a => a.title)); }

console.log('D2) o servidor reinicia no meio');
{ const w = mundo(as(14)); w.tarefa('aaaa1111', pergunta()); await w.anda(14);
  const antes = globalThis.fetch; globalThis.fetch = () => new Promise(() => {});   // o envio nunca volta: o servidor morreu ali
  relogio += MIN; w.vivo(); w.C.fetch(new Request('https://interno/pc/vigiar', { method: 'POST', headers: { 'X-Painel-Interno': '1' } })); await new Promise(r => setTimeout(r, 50));
  globalThis.fetch = antes; w.C = new I.Central(w.C.ctx, {}); await w.anda(6);
  conf('reiniciou na hora de mandar o lembrete: ele sai depois, 1 vez', w.tem(/esperando você/).length === 1, w.cel.map(a => a.title)); }

console.log('E) pergunta que muda de tarefa e chave repetida');
{ const w = mundo(as(14)); w.tarefa('aaaa1111', pergunta()); await w.anda(18); w.muda('aaaa1111', { estado: 'feita' }); w.tarefa('bbbb2222', pergunta()); await w.anda(18);
  conf('a mesma pergunta (P1) passa para outra tarefa: a nova também é lembrada', w.tem(/aaaa1111/).length === 1 && w.tem(/bbbb2222/).length === 1, w.cel.map(a => a.message)); }
{ const w = mundo(as(14)); w.modo = 500; w.tarefa('aaaa1111', pergunta()); await w.anda(18); w.muda('aaaa1111', { estado: 'feita' }); w.modo = 'ok'; await w.anda(40);
  conf('pergunta já respondida enquanto o aviso estava preso: não chega atrasada', w.tem(/aaaa1111/).length === 0, w.cel.map(a => a.title)); }
{ const w = mundo(as(14)); await w.avisa('Leia o arquivo — pronto', 'tarefa pronta — PC', { tarefa: 'aaaa1111' }); await w.avisa('Leia o arquivo — pronto', 'tarefa pronta — PC', { tarefa: 'bbbb2222' }); await w.avisa('Leia o arquivo — pronto', 'tarefa pronta — PC', { tarefa: 'bbbb2222' });
  conf('2 tarefas com o mesmo texto: 1 aviso de cada; a repetida da mesma tarefa não sai', w.cel.length === 2, w.cel.length); }

console.log('F) não vira chuva');
{ const w = mundo(as(14)); w.modo = 429; for (let i = 0; i < 25; i++) { await w.avisa('Coisa ' + i, 'Aviso ' + i, { tarefa: 't' + i }); relogio += 20e3; }
  const ini = w.pedidos; await w.anda(60); conf('ntfy fora 1 h com 25 avisos presos: poucas tentativas', w.pedidos - ini <= 8, w.pedidos - ini);
  w.modo = 'ok'; const de = w.cel.length; await w.anda(60); const saiu = w.cel.slice(de);
  conf('voltou: tudo chega em até 6 toques, não 25', saiu.length <= 6 && [...Array(25).keys()].every(i => saiu.some(a => new RegExp('Coisa ' + i + '(\\D|$)').test(a.message) || /mais \d+/.test(a.message))), saiu.map(a => a.message.slice(0, 80))); }
{ const w = mundo(as(14)); w.modo = 429; for (let i = 0; i < 6; i++) await w.avisa('Comum ' + i, 'x', { tarefa: 't' + i }); await w.avisa('Anúncio gastando R$ 80', 'Dinheiro em jogo: pergunta', { tarefa: 'grana', prioridade: 4 }); w.modo = 'ok'; await w.anda(10);
  conf('no monte atrasado, o de dinheiro sai sozinho e primeiro', w.cel.length >= 2 && w.cel[0].sequence_id === 'pc-grana' && /R\$ 80/.test(w.cel[0].message), w.cel.map(a => a.message)); }
{ // 25/12: cota do dia acabou à noite, 17 presos por horas, volta às 8h20
  const w = mundo(as(0)); w.modo = 429; for (let i = 0; i < 17; i++) { await w.avisa(i % 5 === 2 ? 'Verba de R$ ' + i + ',00 na campanha ' + i : 'Coisa ' + i, 'Aviso ' + i, { tarefa: 'v' + i, prioridade: 4 }); await w.anda(10); }
  while (relogio < as(8, 20)) await w.anda(1); await w.avisa('Verba nova de R$ 70', 'Agora', { tarefa: 'novo', prioridade: 4 });
  const de = w.cel.length; w.modo = 'ok'; await w.anda(60); const s = w.cel.slice(de), r = s.filter(a => /atrasaram \(17\)/.test(a.title));
  conf('17 presos a noite toda: 1 resumo só, e o de agora sozinho', s.length === 2 && r.length === 1 && s.some(a => /R\$ 70/.test(a.message)), s.map(a => a.title));
  conf('no resumo, dinheiro vem em cima e o aviso toca', r[0] && /^• Aviso 2: Verba/.test(r[0].message) && r[0].priority === 4 && r[0].message.length < 3500, r.map(a => a.message.slice(0, 200)));
  await w.anda(120); conf('o resumo não repete', w.cel.slice(de).filter(a => /atrasaram/.test(a.title)).length === 1); }
{ const w = mundo(as(14)); w.modo = 500; await w.anda(5); await w.avisa('Campanha gastando R$ 90', 'Dinheiro em jogo'); await w.anda(60); const n = w.pedidos; w.modo = 'ok'; await w.anda(5);
  conf('dinheiro preso há 1 h: chega em até 5 min depois que o ntfy volta, com no máximo 15 tentativas', w.tem(/R\$ 90/).length === 1 && n <= 15, { n, c: w.cel.length }); }
{ const w = mundo(as(14)); w.modo = b => /ruim/.test(b.message) ? 400 : 'ok'; await w.avisa('ruim', 'x'); await w.avisa('bom', 'y'); await w.anda(30);
  conf('aviso que o ntfy recusa de vez não tranca os outros nem fica tentando', w.tem(/bom/).length === 1 && w.pedidos <= 4, w.pedidos); }
{ const w = mundo(as(23, 30)); w.modo = 500; await w.avisa('Terminei o Y', 'tarefa pronta', { prioridade: 4 }); w.modo = 'ok'; await w.anda(5);
  conf('preso de dia e entregue de madrugada: vai calado', w.tem(/Terminei o Y/).length === 1 && w.tem(/Terminei o Y/)[0].priority === 2, w.cel); }
{ // dia inteiro com o ntfy ruim em 1 de cada 3 envios: compara com o dia sem falha
  const dia = async falha => { const w = mundo(as(7, 30)); let n = 0; w.modo = () => falha && ++n % 3 === 0 ? 429 : 'ok'; const hs = {};
    for (let i = 0; i < 14 * 60; i++) { if (i % 97 === 5) w.tarefa('t' + i, pergunta('Qual versão uso na peça ' + i + '? 1) A 2) B')); if (i % 97 === 80) w.muda('t' + (i - 75), { estado: 'feita' }); if (i === 300) w.tarefa('fila', {}); if (i === 420) w.muda('fila', { estado: 'feita' }); await w.anda(1, { vivo: !(i > 310 && i < 400) }); }
    w.cel.forEach(a => { const h = Math.floor(a.em / H); hs[h] = (hs[h] || 0) + 1; }); return { n: w.cel.length, max: Math.max(...Object.values(hs)) }; };
  const bom = await dia(false), ruim = await dia(true);
  console.log('    dia sem falha: ' + bom.n + ' avisos (máx ' + bom.max + '/h); com 1 em 3 falhando: ' + ruim.n + ' (máx ' + ruim.max + '/h)');
  conf('dia com 1 em 3 envios falhando: nenhum aviso perdido e nenhum a mais', bom.n === ruim.n && ruim.max <= bom.max + 1, { bom, ruim }); }
console.log('F2) a proteção nova não pode calar nem gritar à toa (conferente 19)');
{ const w = mundo(as(14)); w.estraga = k => k === 'pcAvisoFila'; await w.avisa('Campanha gastando R$ 90', 'Dinheiro em jogo'); conf('a fila nova não abre: o aviso sai mesmo assim', w.cel.length === 1, w.cel.length); }
if (A) { const K = 'k'.repeat(40), hash = Buffer.from(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(K))).toString('hex');
  const bate = async w => { w.m.get('pcs')[0].hash = hash; await w.C.fetch(new Request('https://x.exemplo/pc/andamento', { method: 'POST', headers: { Authorization: 'Bearer ' + K }, body: '{}' })); await w.espera(); };
  const w = mundo(as(14)); await w.anda(5); A.ligado = false; await w.anda(180); A.ligado = true; relogio += 5e3; await bate(w); await w.anda(3);
  conf('desligado 3 h e religado: não diz que o relógio parou', !w.cel.length, w.cel.map(a => a.message));
  const z = mundo(as(14)); await z.anda(5); relogio += 12 * MIN; await bate(z); await z.anda(3); conf('servidor fora 12 min e de volta: não diz que o relógio parou', !z.cel.length, z.cel.map(a => a.message)); }
console.log('G) desligado = como antes');
if (A) { A.ligado = false; const w = mundo(as(14)); w.modo = 500; await w.avisa('Terminei X', 'pronta'); w.modo = 'ok'; await w.anda(5); const e = await w.estado();
  conf('AVISO_CERTO.ligado = false: sem fila, sem saúde, sem campo novo', !w.cel.length && !w.m.get('pcAvisoFila') && !w.m.get('pcVigiaSaude') && !e.vigia, [...w.m.keys()]); A.ligado = true;
  conf('o interruptor está na lista do ajustar_pc', M.INTERR_SIM.includes('AVISO_CERTO.ligado')); }
console.log('\n' + ok + ' de ' + total + ' certos'); process.exit(ok === total ? 0 : 1);

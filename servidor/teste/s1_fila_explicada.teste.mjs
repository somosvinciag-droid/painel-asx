// Fila que se explica (24/12). Relógio falso + PC de mentira repetindo a noite de 24/12 (19h07 a 20h30, horários e
// durações medidos no painel; textos e clientes inventados: este repositório é público).
// Rodar: node servidor/teste/s1_fila_explicada.teste.mjs   |  contra outra versão: S1_SRC=/pasta/src node ...
const SRC = process.env.S1_SRC ? 'file://' + process.env.S1_SRC : '../src';
const M = await import(SRC + '/pc.js'), E = await import(SRC + '/esteira.js'), { IDEIAS } = await import(SRC + '/ideias.js');
const F = await import(SRC + '/fila_motivo.js').catch(() => null);   // versão sem a peça: só a linha do tempo e os casos
IDEIAS.ligado = false; E.ABAS.MAX = 6;   // como está em produção (ajustar_pc)
const real = Date.now, MIN = 60e3; let agora = real(); Date.now = () => agora;
const rst = globalThis.setTimeout; globalThis.setTimeout = (f, ms) => rst(f, Math.max(1, ms / 20000));
const sha256 = async s => Buffer.from(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(s))).toString('hex');
const U = { json: (o, st = 200) => ({ st, o }), sha256, iguais: (a, b) => a === b };
const req = (body, chave) => ({ url: 'https://teste.exemplo/x', json: async () => body, headers: { get: () => chave ? 'Bearer ' + chave : '' } });
const K = 'a'.repeat(40), L = 'PC do Leonardo', S = 'sessao-12345678';
let total = 0, ok = 0;
const conf = (n, c, d) => { total++; if (c) ok++; console.log((c ? '  CERTO  ' : '  ERRADO ') + n + (c ? '' : '  ' + String(JSON.stringify(d)).slice(0, 900))); };
async function novo(abas = 6) {
  const m = new Map();
  const s = { async get(k) { return structuredClone(m.get(k)); }, async put(k, v) { for (const [a, b] of typeof k === 'object' ? Object.entries(k) : [[k, v]]) m.set(a, structuredClone(b)); }, async delete(k) { [].concat(k).forEach(x => m.delete(x)); } };
  const P = new M.ParteDoPC({ ctx: { storage: s }, avisarCelular: async () => {} });
  const r = await P.rota(req({ chave: K, nome: 'x' }), '/pc/registrar', U);
  await P.ferramenta('ligar_pc', { codigo: r.o.codigo, apelido: L }, U);
  P.poll = async (c = {}) => (await P.rota(req({ abas, versao: 'agente 1.16.0', nome: 'x', rodando: 0, livres: 9, ...c }, K), '/pc/pedidos', U)).o.tarefas;
  P.T = a => P.ferramenta('tarefa_no_pc', { pc: L, tela: true, sem_revisao: true, ...a }, U);
  P.ver = (id, x = {}) => P.ferramenta('ver_tarefa_pc', { id, esperar: false, ...x }, U);
  P.passo = (id, linha) => P.rota(req({ id, linha, sessao: S }, K), '/pc/andamento', U);
  P.fim = (id, resposta, estado = 'feita') => P.rota(req({ id, estado, resposta, sessao: S }, K), '/pc/resultado', U);
  P.t = async id => (await P.tarefas()).find(x => x.id === id);
  for (const c of ['A', 'B', 'C', 'D', '0', '1', '2', '3', '4', '5', '6']) await P.ferramenta('ficha_cliente', { cliente: 'Cliente ' + c, texto: 'Ficha de teste' }, U);
  await P.poll(); return P;
}
const T = {
  video: 'Use o Chrome já aberto, em aba. Pegue 3 posts públicos em https://www.instagram.com/perfilx/ e guarde o vídeo de cada um como ref.mp4; faça com ffmpeg uma cópia menor e suba no Google Drive.',
  menu: 'No painel do cliente, ligar o frete econômico.\nONDE: www.painelx.com.br, em ABA nova do Chrome já aberto. Não use Edge.\n2) OLHAR ANTES: Central de Extensões > Minhas instalações > Frete X. NÃO mude.\n3) Cadastre o ID do frete.',
  edge: 'Tire o código de recarga da conta de anúncios na Meta.\nONDE: Microsoft Edge JÁ ABERTO neste PC, logado na Meta. É a exceção à regra do Chrome.\nCopie com o botão Copiar e salve em Documents\\Claude no PC\\respostas\\codigo.txt.',
  foto: 'Melhore 2 fotos no chatgpt.com, no Chrome já aberto, em aba nova. Baixe do Drive os arquivos, anexe uma por vez e baixe o resultado.',
  ads: c => 'Ler o Google Ads de HOJE do ' + c + '. Quase tudo é SÓ LEITURA.\nONDE: aba NOVA do Chrome já aberto.\n1) custo, cliques, verba.\nMUDANÇAS permitidas: termo que não é de comprador vira palavra negativa.\nNÃO: aumentar ou baixar verba ou teto, ligar campanha pausada, aceitar termos.\nVOLTE COM tudo na resposta.'
};
const nav = (texto, x = {}) => E.soNavegador({ texto, tela: true, tipo: E.classificar({ texto, tela: true, pasta: 'geral' }).tipo, ...x });

// ---------- A noite de 24/12: [quem, chegou, minutos de trabalho, minutos perdidos na aba antes do SEM_ABA]
const NOITE = [['video', 0, 28.8, 0, 'Cliente C'], ['menu', 6, 9.8, 0, 'Cliente A'], ['edge', 17.1, 12.3, 3.6, '', true], ['foto', 64.1, 11.2, 0, 'Cliente B'], ['ads1', 66.6, 4.1, 0, 'Cliente C'], ['ads2', 66.6, 2.8, 0, 'Cliente D']];
const REAL = { video: 23.4, menu: 33.8, edge: 5.8, foto: 0, ads1: 8.7, ads2: 12.8 };
async function noite(diz = () => {}) {
  const P = await novo(6), t0 = agora, ids = {}, roda = new Map(), espera = {}, fim = {}; let maxTela = 0, passo = 0;
  const chega = NOITE.map(([n, t, w, aba, cliente, urgente]) => ({ n, t, w, aba, cliente, urgente }));
  while (agora - t0 < 130 * MIN && Object.keys(fim).length < chega.length) {
    const min = (agora - t0) / MIN;
    for (const c of chega) if (!ids[c.n] && min >= c.t) {
      const r = await P.T({ texto: c.n.startsWith('ads') ? T.ads(c.cliente) : T[c.n], ...(c.cliente ? { cliente: c.cliente } : {}), ...(c.urgente ? { urgente: true } : {}) });
      if (r.erro) throw new Error(JSON.stringify(r)); ids[c.n] = r.id; c.falta = c.w; c.naAba = c.aba || 0;
    }
    const nome = id => chega.find(c => ids[c.n] === id);
    for (const it of await P.poll({ ids: [...roda.keys()] })) { const c = nome(it.id); roda.set(it.id, { c, aba: !!it.aba }); await P.passo(it.id, 'O PC começou a tarefa.'); }
    if (E.vigiar && passo % 3 === 0) await E.vigiar(P, agora);
    maxTela = Math.max(maxTela, [...roda.values()].filter(x => !x.aba).length);
    agora += 20e3; passo++;
    for (const [id, x] of [...roda]) {
      const c = x.c, r = await P.passo(id, 'Rodando no computador: passo ' + passo + ' de ' + c.n);
      if (r.o.cancelar) { roda.delete(id); await P.fim(id, 'parei', 'cancelada'); continue; }
      if (x.aba && c.naAba) { c.naAba -= 1 / 3; if (c.naAba <= 0) { c.naAba = 0; roda.delete(id); await P.fim(id, 'SEM_ABA: a conta só está logada no Edge'); } continue; }
      c.falta -= 1 / 3; if (c.falta <= 0) { roda.delete(id); await P.fim(id, 'Tudo lido e conferido às 20h, com print em x.png.'); }
    }
    for (const c of chega) if (ids[c.n] && !fim[c.n]) {
      const t = await P.t(ids[c.n]); if (t.estado === 'feita') { fim[c.n] = t; continue; }
      if (t.aguardando || t.estado === 'fila') espera[c.n] = (espera[c.n] || 0) + 1 / 3;
      if (t.aguardando) await diz(P, t, c, min);
    }
  }
  const lib = Object.fromEntries(chega.map(c => [c.n, { espera: Math.round((espera[c.n] || 0) * 10) / 10, total: fim[c.n] ? Math.round((fim[c.n].atualizado - fim[c.n].criado) / 6e3) / 10 : null }]));
  return { lib, maxTela, fim, soma: Math.round(Object.values(lib).reduce((a, x) => a + x.espera, 0) * 10) / 10 };
}
const falas = [], diz = async (P, t, c, min) => { const v = await P.ver(t.id); falas.push({ n: c.n, min: Math.round(min * 10) / 10, fala: v.esperando || null }); };
const liga = v => { if (F) Object.assign(F.FILA, { NAVEGADOR: v, URGENTE: v }); };
liga(false); const antes = await noite(diz), falasAntes = falas.splice(0);
console.log('  tarefa   espera medida | simulador antes'); for (const n in REAL) console.log('  ' + n.padEnd(9) + String(REAL[n]).padStart(8) + ' min | ' + String(antes.lib[n].espera).padStart(6) + ' min');
conf('0 o simulador repete a noite (cada espera a até 3 min da medida; menu e as duas do Ads esperam)', Object.keys(REAL).every(n => Math.abs(REAL[n] - antes.lib[n].espera) <= 3), antes.lib);
if (F) {
  liga(true); const dep = await noite(diz);
  console.log('  tarefa   antes: espera/total | depois: espera/total'); for (const n in REAL) console.log('  ' + n.padEnd(9) + (antes.lib[n].espera + ' / ' + antes.lib[n].total).padStart(14) + ' min | ' + (dep.lib[n].espera + ' / ' + dep.lib[n].total).padStart(12) + ' min');
  console.log('  soma da espera: ' + antes.soma + ' -> ' + dep.soma + ' min');
  conf('1 as três que só usam o navegador não esperam mais', ['menu', 'ads1', 'ads2'].every(n => dep.lib[n].espera < 1), dep.lib);
  conf('1 a soma da espera cai pelo menos 70%', dep.soma < antes.soma * 0.3, [antes.soma, dep.soma]);
  conf('1 nenhuma ficou pronta depois do que ficava', Object.keys(REAL).every(n => dep.lib[n].total <= antes.lib[n].total + 0.4), [antes.lib, dep.lib]);
  conf('1 trava da tela inteira: nunca 2 ao mesmo tempo, antes e depois', antes.maxTela === 1 && dep.maxTela === 1, [antes.maxTela, dep.maxTela]);
  conf('2 a fila fala em toda conferida: por quem e que começa sozinha', falasAntes.length > 50 && falasAntes.every(x => /a tarefa [\w-]+ \("/.test(x.fala || '') && /soltar a tela do PC do Leonardo/.test(x.fala) && /Começa sozinha/.test(x.fala)), falasAntes.find(x => !/soltar a tela/.test(x.fala || '')));
  console.log('  exemplo: ' + falasAntes.find(x => x.n === 'ads2').fala);
  conf('2 diz por que precisa da tela e quem vai na frente', falasAntes.some(x => x.n === 'ads2' && /antes desta vai mais 1/.test(x.fala) && /o pedido fala em "baixar"/.test(x.fala)), falasAntes.filter(x => x.n === 'ads2')[0]);
  conf('2 a tarefa pronta guarda por quem esperou', /Esperou \d+ min por [\w-]+, [\w-]+\./.test((antes.fim.menu.progresso || []).join(' ')), antes.fim.menu.progresso);
}
// ---------- 3) o que é navegador e o que não é
const SIM = ['menu', 'ads'].map(n => [n, n === 'ads' ? T.ads('Cliente C') : T[n]]).concat([['baixar o lance', 'No Google Ads confira se dá para baixar o lance da campanha'], ['verba baixa', 'No Gerenciador de Anúncios veja se a verba está baixa'],
  ['proibido', 'No Google Ads leia os termos.\nPROIBIDO: baixar relatório, instalar extensão ou usar o mouse.'], ['Edge só citado', 'No site lojax.com.br, em aba do Chrome, confira o frete; o login antigo ficava no Edge']]);
for (const [n, t] of SIM) conf('3 vai para a aba: ' + n, nav(t), t);
const NAO = [['vídeo com ffmpeg', T.video], ['foto com anexo', T.foto], ['no Edge', T.edge], ['baixar relatório', 'No Google Ads, baixe o relatório de custo'], ['baixar planilha de lances', 'No Google Ads, baixar a planilha de lances'],
  ['proibição e depois download', 'No Google Ads.\nNÃO: mudar verba. Depois baixe o relatório'], ['proibição noutra linha', 'NÃO: mudar verba\nBaixe a fatura no site'], ['NÃO DEU não é proibição', 'No site x.com.br\nNÃO DEU pelo menu: baixe o arquivo'],
  ['instalar extensão', 'Instale a extensão no Chrome'], ['programa', 'Abra o programa do banco e o site'], ['mouse', 'No site da loja, use o mouse para arrastar as fotos']];
for (const [n, t] of NAO) conf('3 continua na tela inteira: ' + n, !nav(t), t);
// ---------- 4) travas que não mudam
{
  const P = await novo(6), a = await P.T({ texto: T.ads('Cliente C'), cliente: 'Cliente C' }), b = await P.T({ texto: T.ads('Cliente C') + ' (2)', cliente: 'Cliente C' });
  const p = await P.poll(), v = await P.ver(b.id);
  conf('4 mesmo cliente no mesmo site: uma por vez, e diz isso', p.length === 1 && (!F || /mesmo cliente no mesmo site/.test(v.esperando || '')) && v.esperando_tela === true, v);
}
for (const [pc, n] of [['notebook', 6], ['o outro PC', 2]]) {
  const P = await novo(n); let u; for (let i = 0; i <= n; i++) u = await P.T({ texto: T.ads('Cliente ' + i), cliente: 'Cliente ' + i });
  const p = await P.poll(), v = await P.ver(u.id);
  conf('4 limite de abas (' + pc + '): só ' + n + ' juntas, e a próxima diz', p.length === n && p.every(x => x.aba) && (!F || v.esperando.includes('as ' + n + ' abas')), [p.length, v]);
}
for (const urgente of [true, false]) {   // a urgente que volta da aba pede a vez; a comum espera
  const P = await novo(6), a = await P.T({ texto: T.foto }); await P.poll(); await P.passo(a.id, 'O PC começou a tarefa.');
  const b = await P.T({ texto: 'No Google Ads, confira o gasto de hoje', urgente }); await P.poll(); await P.passo(b.id, 'O PC começou a tarefa.');
  await P.fim(b.id, 'SEM_ABA: esta página precisa do mouse');
  const r = await P.passo(a.id, 'Rodando no computador: mais um passo');
  conf('4 voltou da aba para a tela, ' + (urgente ? 'urgente: pede a vez na hora' : 'comum: não interrompe ninguém'), !!r.o.cancelar === urgente, r.o);
}
if (F) {
  const poe = async (P, id, x) => { const l = await P.tarefas(); Object.assign(l.find(t => t.id === id), x); await P.gravarTarefas(l); };
  const P = await novo(0), a = await P.T({ texto: T.foto }), b = await P.T({ texto: T.foto + ' b' }); await P.poll(); await P.passo(a.id, 'O PC começou a tarefa.');
  await poe(P, a.id, { prev: { de: 5, meio: 10, ate: 14, n: 9, cauda: [] }, limite_min: 20 });
  const fala = async min => { const g = agora; agora += min * MIN; await P.poll({ ids: [a.id] }); const v = await P.ver(b.id); agora = g; return v.esperando || ''; };
  conf('5 previsão: falta o normal da outra', /; ~6 min/.test(await fala(4)), await fala(4));
  conf('5 passou do normal: não inventa, dá o limite', /já passou do tempo normal, mas o limite dela é daqui a 4 min/.test(await fala(16)), await fala(16));
  await poe(P, a.id, { usoDesde: agora }); conf('5 a outra espera ele largar o mouse: diz', /largar o mouse: sem previsão/.test(await fala(1)), await fala(1));
  await poe(P, a.id, { usoDesde: undefined });
  const g = agora; agora += 6 * MIN; const v = await P.ver(b.id); agora = g; conf('5 PC sem internet: diz isso, não culpa a outra', /desligado ou sem internet/.test(v.esperando || ''), v);
  F.FILA.DIZ = false; const w = await P.ver(b.id); conf('6 desligado (FILA.DIZ = false): como antes', !w.esperando && w.esperando_tela === true, w); F.FILA.DIZ = true;
  F.FILA.NAVEGADOR = false; conf('6 desligado (FILA.NAVEGADOR = false): como antes', !nav(T.menu) && !nav(T.ads('x')) && nav(T.edge)); F.FILA.NAVEGADOR = true;
  conf('6 os 3 interruptores estão na lista do ajustar_pc', ['FILA.DIZ', 'FILA.NAVEGADOR', 'FILA.URGENTE'].every(n => M.INTERR_SIM.includes(n)));
}
console.log(`Fila que se explica: ${ok} de ${total} certos (${Math.round(100 * ok / total)}%)`);
process.exit(ok === total ? 0 : 1);

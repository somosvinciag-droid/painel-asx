// Junção de 24/12 (comandos diretos + tipo e previsão + voltas e perguntas), de ponta a ponta, com armazenamento falso que
// recusa valor acima de 2 MB, como o de verdade. Rodar: node servidor/teste/juncao.teste.mjs
// Textos inventados: este repositório é público.
import { serialize } from 'node:v8';
import * as M from '../src/pc.js';
import { Central } from '../src/index.js';
import { COMANDO, FIGURA } from '../src/comando.js';
import { TIPO } from '../src/tipo.js';
import { VOLTAS, custoDaRodada } from '../src/voltas.js';
import { PERG_VELHA, JA_DISSE } from '../src/perguntas.js';
import { classificar } from '../src/esteira.js';
let off = 0; const real = Date.now; Date.now = () => real() + off;
const rst = globalThis.setTimeout; globalThis.setTimeout = (f, ms) => rst(f, Math.max(1, ms / 100));
const sha256 = async s => Buffer.from(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(s))).toString('hex');
const U = { json: (o, st = 200) => ({ st, o }), sha256, iguais: (a, b) => a === b };
const req = (body, chave) => ({ url: 'https://teste.exemplo/x', json: async () => body, headers: { get: () => chave ? 'Bearer ' + chave : '' } });
const K = 'a'.repeat(40), L = 'PC do Leonardo', K2 = 'b'.repeat(40), G = 'PC Gabriela', S = 'sessao-12345678', MIN = 60e3, H = 3600e3;
let total = 0, ok = 0;
const conf = (n, c, d) => { total++; if (c) ok++; else console.log('  ERRADO ' + n + '  ' + String(JSON.stringify(d)).slice(0, 700)); };
const naoQuebra = async (n, f) => { try { const r = await f(); conf(n, !(r && r.st >= 500), r); return r; } catch (e) { conf(n, false, String(e && e.stack).slice(0, 400)); } };
const JPG = n => '/9j/' + 'A'.repeat(n * 4);
async function novo({ versao = 'agente 1.13.8 · editor 2.29.4', dados = {}, dois = false } = {}) {
  const m = new Map(), av = [];
  const s = {
    async get(k) { return structuredClone(m.get(k)); },
    async put(k, v) {
      for (const [a, b] of typeof k === 'object' ? Object.entries(k) : [[k, v]]) {
        if (serialize(b).length > 2 * 1024 * 1024) throw new Error('valor de ' + a + ' passa de 2 MB');
        m.set(a, structuredClone(b));
      }
    },
    async delete(k) { const l = Array.isArray(k) ? k : [k]; if (l.length > 128) throw new Error('mais de 128 chaves'); l.forEach(x => m.delete(x)); }
  };
  const C = new Central({ storage: s, waitUntil() {} }, {});
  C.avisarCelular = async (texto, titulo) => { av.push(titulo); };
  const P = C.pc;
  Object.assign(P, { av, m });
  const liga = async (chave, nome, apelido) => { const r = await P.rota(req({ chave, nome }), '/pc/registrar', U); await P.ferramenta('ligar_pc', { codigo: r.o.codigo, apelido }, U); };
  await liga(K, 'Leonardo', L); if (dois) await liga(K2, 'Gabi', G);
  await P.ferramenta('ficha_cliente', { cliente: 'Padaria Azul', texto: 'site padariaazul.exemplo' }, U);
  for (const [k, v] of Object.entries(dados)) m.set(k, structuredClone(v));
  P.poll = async (k = K, x = {}) => (await P.rota(req({ abas: 0, versao, nome: 'x', rodando: 0, livres: 9, ...x }, k), '/pc/pedidos', U)).o.tarefas;
  P.f = (nome, a = {}) => P.ferramenta(nome, a, U);
  P.T = a => P.f('tarefa_no_pc', { pc: L, tela: false, ...a });
  P.ver = (id, x = {}) => P.f('ver_tarefa_pc', { id, esperar: false, ...x });
  P.passo = (id, linha) => P.rota(req({ id, linha }, K), '/pc/progresso', U);
  P.fim = (id, resposta, estado = 'feita', x = {}) => P.rota(req({ id, estado, resposta, sessao: S, ...x }, K), '/pc/resultado', U);
  P.t = async id => (await P.tarefas()).find(x => x.id === id);
  P.gastoDia = () => { const g = m.get('pcGasto') || {}; return Math.round(Object.values(g).reduce((a, d) => a + d.total.custo, 0) * 1e4) / 1e4; };
  P.comando = async (texto, resposta, estado = 'feita', x = {}) => { const p = P.T({ texto }); let l = []; for (let i = 0; i < 30 && !l.length; i++) l = await P.poll(); await P.fim(l[0].id, resposta, estado, { sessao: '', ...x }); return p; };
  await P.poll();
  return P;
}
let nG = 0;
const g = (custo, x = {}) => ({ gasto: { custo_usd: custo, rodadas: 1, segundos: 5, entrada: 1000 + ++nG, modelo: 'claude-sonnet-5-5', ...x } });
const agora = Date.now();

// ---------- A. dados já guardados pela versão de antes (sem nenhum campo novo)
{
  const v = (id, estado, x = {}) => ({ id, pc: 'pc1', texto: 'Liste as fotos da pasta', pasta: 'geral', estado, criado: agora - 2 * H, atualizado: agora - H, progresso: [], ...x });
  const velhas = [
    v('velha001', 'feita', { resposta: 'ok', tempo: { trabalho_min: 6 }, comecou: agora - 2 * H, tela: false }),
    { id: 'velha002', texto: 'oi', estado: 'feita', criado: agora - 30 * H },                                    // de quando nem havia pc, pasta e progresso
    v('velha003', 'erro', { resposta: 'deu erro', gasto: { custo_usd: 0.2 } }),
    v('velha004', 'rodando', { sessao: S, comecou: agora - H, entregue: agora - H, tela: false, tipo: 'manutencao', limite_min: 5, gasto: { custo_usd: 0.4 } }),
    v('velha005', 'pergunta', { resposta: 'Posso publicar o post? 1) Sim 2) Não', sessao: S, num: 1, cliente: 'Padaria Azul' }),
    v('velha006', 'pergunta', { resposta: 'Qual conta uso, a 001 ou a 002?', sessao: S }),
    v('velha007', 'cancelada', {}),
    v('velha008', 'fila', { tela: false })
  ];
  const P = await novo({ dados: { pcTarefas: velhas, pcTempos: [{ dia: '2026-12-23', pc: 'pc1', tipo: 'tela', espera: 5, trabalho: 50, voce: 0, estado: 'feita' }], pcArq: [{ id: 'arq00001', em: agora - 24 * H }, { id: 'sumiu001', em: agora }],
    'pcArq:arq00001': v('arq00001', 'feita', { tempo: { trabalho_min: 9 }, comecou: agora - 25 * H, resposta: 'x' }), pcInterruptores: { 'VIGIA.EMPURRAO': false, 'NAO.EXISTE': true } } });
  for (const f of ['estado_pc', 'listar_tarefas_pc', 'perguntas_pc', 'gasto_pc']) await naoQuebra('A1 ' + f + ' com tarefas antigas', () => P.f(f));
  for (const t of velhas) { const r = await naoQuebra('A2 ver ' + t.id, () => P.ver(t.id, { completo: true })); conf('A2 ' + t.id + ' continua ' + t.estado, r.estado === t.estado && !r.erro, r); }
  await naoQuebra('A3 painel', () => P.painel());
  await naoQuebra('A4 vigia', () => P.vigiar(Date.now()));
  const ab = (await P.tarefas()).filter(t => ['velha005', 'velha006'].includes(t.id));
  conf('A5 o vigia não fecha pergunta antiga de publicar nem de conta', ab.length === 2 && ab.every(t => t.estado === 'pergunta'), ab.map(t => t.estado));
  const n = await P.T({ texto: 'Liste as fotos da pasta nova' });
  conf('A6 a previsão nasce das antigas (lista + arquivo, sem quebrar com a que sumiu)', n.id && (P.m.get('pcBase') || []).map(x => x.id).sort().join() === 'arq00001,velha001', P.m.get('pcBase'));
  await P.fim('velha004', 'Pronto, listei tudo.', 'feita', g(0.55));
  conf('A7 tarefa que já estava aberta: conta só o que é novo (0,40 → 0,55 = 0,15)', P.gastoDia() === 0.15 && (await P.t('velha004')).estado === 'feita', [P.gastoDia(), await P.t('velha004')]);
  const r = await P.f('responder_tarefa_pc', { id: 'velha006', texto: 'a 001' });
  conf('A8 responder pergunta antiga funciona', !r.erro && (await P.t('velha006')).estado !== 'pergunta', r);
  conf('A9 arquivada antiga abre', (await P.ver('arq00001')).estado === 'feita');
  P.m.set('pcBase', [null, { id: 'z' }, { id: 'y', q: Date.now(), tr: 'leitura', pa: [], m: 3 }]);
  conf('A10 base com lixo não segura tarefa nova', !!(await P.T({ texto: 'Leia o arquivo de notas' })).id);
}
// ---------- B. figuras
{
  const P = await novo({ versao: 'agente 1.15.0 · editor 2.30.0' }), grande = JPG(136000);
  const r = await P.comando('COMANDO: preparo quadros --arquivo a', '3 quadros', 'feita', { figuras: [1, 2, 3].map(i => ({ nome: i + '.jpg', dados: grande })) });
  conf('B1 três figuras de 400 KB: cada uma na chave dela, nenhuma passa do teto', (await P.lerFiguras(r.id)).length === 3 && (await P.lerFiguras(r.id)).every(x => x === grande), r);
  await P.fim(r.id, '3 quadros', 'feita', { sessao: '', figuras: [{ nome: '1.jpg', dados: JPG(9) }] });
  conf('B2 o PC mandou o mesmo fim outra vez: o índice não dobra', P.m.get(FIGURA.INDICE).filter(x => x.id === r.id).length <= 3, P.m.get(FIGURA.INDICE));
  off += 24 * H + MIN; await P.vigiar(Date.now());
  conf('B3 passou de 24 h: nenhuma figura sobra guardada', ![...P.m.keys()].some(k => k.startsWith('pcFig:')) && !P.m.get(FIGURA.INDICE).length, [...P.m.keys()].filter(k => k.startsWith('pcFig')));
  conf('B4 e a tarefa continua abrindo', (await P.ver(r.id)).estado === 'feita'); off = 0;
  const q = await P.comando('COMANDO: preparo quadros --arquivo b', 'cortada', 'feita', { figuras: [{ nome: 'x.jpg', dados: grande + grande }, { nome: 'y.jpg', dados: grande.slice(0, 100) + '\n' }, { nome: 'z.jpg' }, null, 7] });
  conf('B5 figura grande demais, quebrada ou vazia: fica o texto, sem erro', q.estado === 'feita' && q.resposta === 'cortada' && !q.figuras, q);
}
// ---------- C. perguntas: as que não podem fechar sozinhas e a que pode
const LER = 'SÓ LEITURA no Google Ads da padaria: gasto, cliques, impressões e cidade de ontem. Não mude nada.';
const NUMS = 'Li às 12h10.\n- Gasto: R$ 19,62\n- Cliques: 14\n- Impressões: 285\n- CPC: R$ 1,40\n- Cidades: 12, 13, 14';
async function comPergunta(resposta, texto = LER, outra = LER) {
  const P = await novo(), a = await P.T({ texto, tela: true, cliente: 'Padaria Azul', sem_insistir: true, sem_conferir: true });
  await P.poll(); await P.fim(a.id, resposta, 'pergunta');
  const l = await P.tarefas(), t = l.find(x => x.id === a.id); t.estado = 'pergunta'; t.resposta = resposta; t.pergDesde = t.atualizado = Date.now() - 2 * MIN; await P.gravarTarefas(l);
  const b = await P.T({ texto: outra, tela: true, cliente: 'Padaria Azul', sem_print: true, sem_conferir: true });
  await P.poll(); await P.fim(b.id, NUMS);
  const l2 = await P.tarefas(), u = l2.find(x => x.id === b.id); u.estado = 'feita'; u.resposta = NUMS; delete u.aguardando; await P.gravarTarefas(l2);
  await P.vigiar(Date.now());
  return [P, await P.t(a.id)];
}
for (const [n, q, tx] of [
  ['dinheiro', 'Não consegui ler o gasto. Posso aumentar a verba para R$ 50? 1) Sim 2) Não'],
  ['pagamento', 'Não consegui abrir: a conta pede pagamento de R$ 120. Pago?'],
  ['publicar', 'Não consegui ler tudo. Posso publicar o anúncio assim mesmo?'],
  ['código', 'Não consegui abrir: o Google pediu o código de 6 dígitos enviado por SMS. Qual é o código?'],
  ['senha', 'Não consegui ler: pediu a senha. Pode entrar?'],
  ['qual conta', 'Há duas contas, 001 varejo e 002 atacado. Qual conta devo usar?'],
  ['licença para mexer', 'Não consegui ler. Posso pausar a campanha?'],
  ['pedido que não é só leitura', 'Não consegui ler o gasto. Tento de novo?', 'Troque o título do anúncio no Google Ads da padaria e leia gasto, cliques e cidade de ontem.'],
  ['leitura com mudança permitida', 'Não consegui ler o gasto. Tento de novo?', LER + ' As únicas mudanças permitidas: pausar a palavra bolo.']
]) {
  const [P, t] = await comPergunta(q, tx);
  conf('C1 não fecha sozinha: ' + n, t.estado === 'pergunta' && t.resposta === q, [t.estado, t.resposta]);
  conf('C1 e continua na lista dele: ' + n, (await P.f('perguntas_pc')).perguntas.some(x => x.id === t.id));
}
{
  const [P, t] = await comPergunta('Não consegui ler o gasto: a página não carregou. Tento de novo?');
  conf('C2 leitura que outra tarefa já fez: fecha com a prova e sai da lista', t.estado === 'cancelada' && /Não precisa mais: a tarefa \w+ leu isso/.test(t.resposta) && !(await P.f('perguntas_pc')).perguntas.length, t);
  conf('C2 e aparece em fechei_sozinho', ((await P.f('perguntas_pc')).fechei_sozinho || []).length === 1);
  conf('C2 nada foi para o PC por causa disso', !(await P.poll()).some(x => x.id === t.id));
}
{
  PERG_VELHA.ligado = false; const [, t] = await comPergunta('Não consegui ler o gasto: a página não carregou. Tento de novo?'); PERG_VELHA.ligado = true;
  conf('C3 desligado no interruptor: não fecha', t.estado === 'pergunta', t.estado);
}
{ // resposta de fato vai no próximo pedido; licença não
  const P = await novo();
  const pergunta = async (q, r) => { const a = await P.T({ texto: 'Leia o gasto no Google Ads da padaria', tela: true, cliente: 'Padaria Azul', sem_insistir: true }); await P.poll(); await P.fim(a.id, q, 'pergunta'); await P.f('responder_tarefa_pc', { id: a.id, texto: r }); await P.poll(); await P.fim(a.id, 'Pronto: 10 cliques', 'feita'); return a; };
  await pergunta('Posso publicar o anúncio na conta 001?', 'pode publicar');
  conf('C4 autorização não fica guardada', !(P.m.get(JA_DISSE.CHAVE) || []).length, P.m.get(JA_DISSE.CHAVE));
  await pergunta('Há duas contas. Em qual conta está a campanha?', 'a do varejo');
  conf('C5 resposta de fato fica guardada', (P.m.get(JA_DISSE.CHAVE) || []).length === 1, P.m.get(JA_DISSE.CHAVE));
}
// ---------- D. tipo: frases genéricas que iam para o lugar errado
for (const [tx, quer] of [
  ['Transcreva o vídeo da entrevista e diga no fim o espaço livre no disco', 'arquivos'],
  ['Leia a planilha de contatos e responda quantas linhas tem. Não feche o agente do PC', 'arquivos'],
  ['Copie as fotos do evento para a pasta nova. Cuidado: sem mexer no Windows', 'arquivos'],
  ['Limpe os arquivos temporários e diga quanta memória RAM sobrou', 'manutencao'],
  ['Veja quanta memória RAM o computador está usando', 'manutencao']
]) { const c = classificar({ texto: tx, tela: false, pasta: 'geral' }); conf('D1 "' + tx.slice(0, 40) + '…" = ' + quer, c.tipo === quer, c); }
{
  const P = await novo(), lim = async (texto, x = {}) => (await P.t((await P.T({ texto, ...x })).id));
  const tr = await lim('Transcreva os 3 vídeos da entrevista e salve o texto. No fim diga o espaço livre no disco');
  conf('D2 transcrever ganha 30 min, não 5', tr.limite_min >= TIPO.MIDIA_MIN && tr.tipo !== 'manutencao', tr);
  const cont = await lim('Continue a tarefa ' + tr.id + ' de onde parou');
  conf('D3 continuação de pesada também é pesada', cont.limite_min >= TIPO.MIDIA_MIN, cont);
  const an = await lim('Aumente a verba da campanha da padaria e limpe o disco', { cliente: 'Padaria Azul' });
  conf('D4 verba com "limpe o disco" no pedido não vira manutenção (a trava do valor continua valendo)', !an || an.tipo !== 'manutencao', an);
  await P.f('ajustar_pc', { interruptor: 'TIPO.PESADA', valor: false });
  conf('D5 TIPO.PESADA desligado: volta ao limite de antes', (await lim('Transcreva o vídeo da festa')).limite_min < TIPO.MIDIA_MIN);
  await P.f('ajustar_pc', { interruptor: 'TIPO.PESADA', valor: null });
  conf('D6 sem interruptor: vale o padrão', TIPO.PESADA === true);
}
// ---------- E. custo contado uma vez só
{
  const P = await novo(), a = await P.T({ texto: 'Escreva a legenda do post da padaria', cliente: 'Padaria Azul' });
  await P.poll(); await P.fim(a.id, 'Pão quentinho todo dia.', 'feita', g(0.30));
  await P.poll(); await P.fim(a.id, 'MELHORAR: [ERRO] falta o endereço', 'feita', g(0.36));
  await P.poll(); await P.fim(a.id, 'Pão quentinho todo dia, na rua do Sol.', 'feita', g(0.41));
  conf('E1 entrega + revisão + correção na mesma conversa: 0,41, não 1,07', P.gastoDia() === 0.41, P.gastoDia());
  conf('E2 a tarefa mostra o total', (await P.ver(a.id)).gasto.custo_usd === 0.41);
}
{
  const P = await novo(), a = await P.T({ texto: 'Leia o arquivo de notas', sem_conferir: true });
  await P.poll(); await P.fim(a.id, 'HTTP 503 service unavailable', 'erro', { sessao: '', ...g(0.20) });
  const it = (await P.poll())[0];
  conf('E3 erro sem sessão: tenta de novo do zero', it && it.tipo === 'nova', it);
  await P.fim(a.id, 'Notas: 3 itens', 'feita', { sessao: 'sessao-nova-99', ...g(0.25) });
  conf('E3 conversa nova começa do zero: 0,20 + 0,25 = 0,45', P.gastoDia() === 0.45, P.gastoDia());
}
{
  const P = await novo(), a = await P.T({ texto: 'Leia o arquivo de contas da festa', sem_conferir: true });
  await P.poll(); await P.fim(a.id, 'Timeout da rede', 'erro', g(0.50, { estimado: true }));
  await P.poll(); await P.fim(a.id, 'Contas: 3 itens', 'feita', g(0.60));
  conf('E4 rodada parada à força (valor estimado) entra inteira e não vira base', P.gastoDia() === 1.1, P.gastoDia());
}
{
  const P = await novo(), a = await P.T({ texto: 'Leia o preço no site da padaria', tela: true, sem_conferir: true, sem_print: true });
  const l = await P.tarefas(); l[l.length - 1].aba = 1; await P.gravarTarefas(l);
  await P.poll(); await P.fim(a.id, 'SEM_ABA: fora do ar\nJá abri o site.', 'erro', g(0.10));
  await P.poll(); await P.fim(a.id, 'Preço: R$ 10,00', 'feita', g(0.18));
  conf('E5 voltou da aba para a tela na mesma conversa: 0,18, não 0,28', P.gastoDia() === 0.18, [P.gastoDia(), await P.t(a.id)]);
}
{
  const t = { custoAcum: 0.5, custoSessao: S, sessao: S }; VOLTAS.CUSTO_SESSAO = false; const v = custoDaRodada(t, { custo_usd: 0.7 }); VOLTAS.CUSTO_SESSAO = true;
  conf('E6 desligado: soma como antes', v === 0.7 && custoDaRodada({ custoAcum: 0.5, custoSessao: 'outra-1234', sessao: S }, { custo_usd: 0.7 }) === 0.7);
  const P = await novo(), a = await P.T({ texto: 'Leia o arquivo de compras', sem_conferir: true }); await P.poll();
  const x = g(0.3); await P.fim(a.id, 'Compras: 5 itens', 'feita', x); await P.fim(a.id, 'Compras: 5 itens', 'feita', x);
  conf('E7 o mesmo fim chegando 2 vezes: conta uma', P.gastoDia() === 0.3, P.gastoDia());
}
// ---------- F. COMANDO não passa por tipo, voltas, revisor, provas nem perguntas
{
  const P = await novo({ versao: 'agente 1.15.0 · editor 2.30.0', dois: true });
  let r = await P.comando('COMANDO: acervo buscar --cliente "Padaria Azul" --texto "legenda do post, anúncio, publicar"', '1) legenda: Pão #padaria #pão\n2) anúncio de R$ 50', 'feita');
  conf('F1 resposta com #, R$ e "publicar" volta sem nada colado', r.resposta === '1) legenda: Pão #padaria #pão\n2) anúncio de R$ 50' && !(await P.poll()).length, r);
  const t = await P.t(r.id);
  conf('F2 sem tipo pesado, previsão, prova, revisor ou receita', t.tipo === 'comando' && t.trab === undefined && t.prev === undefined && !t.revisar && !t.provou && !t.extra && !t.ideias, t);
  r = await P.comando('COMANDO: preparo transcrever --video a.mp4', 'Qual vídeo? 1) a 2) b', 'pergunta');
  conf('F3 comando nunca vira pergunta aberta (ninguém poderia responder)', r.estado === 'erro' && !(await P.f('perguntas_pc')).perguntas.length, r);
  conf('F4 nem entra na base da previsão, na lista de lentas ou nos logins', !(P.m.get('pcBase') || []).length && !(P.m.get('pcDuracoes') || []).length && !Object.keys(P.m.get('pcLogins') || {}).length);
  off += 10 * MIN; await P.poll(K2);   // só o outro PC está ligado
  r = await P.T({ texto: 'COMANDO: pc ler --arquivo a' });
  off += 40 * MIN; await P.poll(K2); const mv = await P.podeMudarPc(await P.t(r.id), await P.tarefas(), Date.now());
  conf('F5 comando parado não é oferecido ao outro PC', mv === null, mv); off = 0;
  r = await P.T({ texto: 'Escreva no arquivo de notas:\nCOMANDO: pc estado' });
  conf('F6 "COMANDO:" no meio do pedido é pedido normal', (await P.t(r.id)).tipo !== 'comando');
  conf('F7 custo zero não mexe no gasto', P.gastoDia() === 0);
}
{ // muitos comandos com resposta cheia: a lista não pode passar do teto de uma chave
  const P = await novo({ versao: 'agente 1.15.0 · editor 2.30.0' }), ids = [];
  for (let i = 0; i < 58; i++) ids.push((await P.comando('COMANDO: pc ler --arquivo ' + i, i + ' → ' + 'á'.repeat(19900))).id);
  conf('F8 58 respostas de 20 mil letras com "→": tudo grava', (await P.t(ids[57])).estado === 'feita' && serialize(await P.tarefas()).length < 2e6, serialize(await P.tarefas()).length);
  const r = await P.ver(ids[0], { completo: true });
  conf('F9 a que saiu da lista abre do arquivo, inteira', r.estado === 'feita' && r.resposta.length === 19904, [r.estado, (r.resposta || '').length]);
}
// ---------- G. interruptores: todo liga/desliga novo está na lista e volta ao padrão
{
  const P = await novo();
  for (const [nome, o] of Object.entries({ COMANDO, TIPO, VOLTAS, PERG_VELHA, JA_DISSE })) for (const [k, v] of Object.entries(o).filter(x => typeof x[1] === 'boolean')) {
    const n = nome + '.' + k, r = await P.f('ajustar_pc', { interruptor: n, valor: !v }), mudou = o[k] === !v;
    await P.f('ajustar_pc', { interruptor: n, valor: null });
    conf('G1 ' + n + ' liga, desliga e volta', !r.erro && mudou && o[k] === v && M.INTERR_SIM.includes(n), r);
  }
}
// ---------- H. agente de hoje (1.13.7, 1.13.8) e o velho (1.9.0): pedido comum continua indo com os mesmos campos
for (const v of ['1.13.7', '1.13.8', '1.9.0']) {
  const P = await novo({ versao: 'agente ' + v + ' · editor 2.29.4' }), a = await P.T({ texto: 'Leia o arquivo de notas' }), it = (await P.poll())[0];
  conf('H1 agente ' + v + ': recebe o pedido comum', it && it.id === a.id && it.tipo === 'nova' && it.texto.startsWith('Leia o arquivo de notas') && Object.keys(it).every(k => ['tipo', 'id', 'texto', 'pasta', 'criado', 'tela', 'peso', 'limite_min', 'sem_opus', 'aba', 'liberado'].includes(k)), it);
  await P.fim(a.id, 'Notas: 4 itens'); conf('H2 agente ' + v + ': entrega', (await P.t(a.id)).estado === 'feita');
  conf('H3 agente ' + v + ': COMANDO não sai do servidor', !!(await P.T({ texto: 'COMANDO: pc estado' })).erro && !(await P.poll()).length);
}

console.log('Junção de 24/12: ' + ok + ' de ' + total + ' certos (' + Math.round(100 * ok / total) + '%)');
if (ok !== total) process.exit(1);

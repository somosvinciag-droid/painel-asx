// Testes das ideias de 22/12 (servidor/src/ideias.js), com armazenamento falso. Rodar: node servidor/teste/ideias.teste.mjs
// Clientes e textos inventados: este repositório é público.
import * as M from '../src/pc.js';
import * as I from '../src/ideias.js';
import { TRAVA as TRAVA_VALOR } from '../src/trava.js'; TRAVA_VALOR.BARRA = false;   // 27/12: a trava do valor (vale desde 26/12 15h) tem teste próprio (trava.teste.mjs); aqui ela só avisa
const { ParteDoPC } = M;
let off = 0; const realNow = Date.now;
const BASE = (() => { const d = new Date(realNow()); d.setUTCHours(13, 0, 0, 0); return d.getTime() - realNow(); })();   // 10 h de Brasília
Date.now = () => realNow() + BASE + off;
const rst = globalThis.setTimeout; globalThis.setTimeout = (f, ms) => rst(f, Math.max(1, ms / 1000));
const enc = new TextEncoder();
const sha256 = async s => Buffer.from(await crypto.subtle.digest('SHA-256', enc.encode(s))).toString('hex');
const json = (o, st = 200) => ({ st, o });
const U = { json, sha256, iguais: (a, b) => a === b };
const ORIG = 'https://teste.exemplo';
function novo() {
  const m = new Map(), av = [];
  const s = {
    async get(k) { if (Array.isArray(k)) return new Map(k.map(x => [x, m.get(x)])); return structuredClone(m.get(k)); },
    async put(k, v) { if (typeof k === 'object') { for (const [a, b] of Object.entries(k)) m.set(a, structuredClone(b)); } else m.set(k, structuredClone(v)); },
    async delete(k) { (Array.isArray(k) ? k : [k]).forEach(x => m.delete(x)); }
  };
  const P = new ParteDoPC({ ctx: { storage: s }, avisarCelular: async (texto, titulo, extra) => { av.push({ texto, titulo, extra }); } });
  P.av = av; P.m = m; return P;
}
const req = (body, chave) => ({ url: ORIG + '/x', json: async () => body, headers: { get: () => chave ? 'Bearer ' + chave : '' } });
const K1 = 'a'.repeat(40), K2 = 'b'.repeat(40), K3 = 'c'.repeat(40);
async function ligar(P, chave, nome, apelido, extra = {}) { const r = await P.rota(req({ chave, nome }), '/pc/registrar', U); return P.ferramenta('ligar_pc', { codigo: r.o.codigo, apelido, ...extra }, U); }
const poll = (P, k, c = {}) => P.rota(req(c, k), '/pc/pedidos', U);
const F = (P, n, a) => P.ferramenta(n, a, U);
const T = (P, a) => F(P, 'tarefa_no_pc', a);
const res = (P, k, id, estado, resposta, extra = {}) => P.rota(req({ id, estado, resposta, sessao: 'sessao-' + id, ...extra }, k), '/pc/resultado', U).then(r => r.o);
const and = (P, k, id, linha, extra = {}) => P.rota(req({ id, linha, sessao: 'sessao-' + id, ...extra }, k), '/pc/andamento', U).then(r => r.o);
const tar = async (P, id) => (await P.tarefas()).find(t => t.id === id);
const L = 'PC do Leonardo', G = 'PC Gabriela', X = 'PC do Fulano';
async function setup() { const P = novo(); await P.s.put('pcOrigem', ORIG); await ligar(P, K1, 'Leonardo', L); await ligar(P, K2, 'DESKTOP-UU83OER', G); await ligar(P, K3, 'OUTRO', X); await F(P, 'ajustar_pc', { pc: X, dele: false }); await poll(P, K1); await poll(P, K2); await poll(P, K3); return P; }
let ok = 0, total = 0;
const conf = (nome, c, det) => { total++; if (c) ok++; console.log((c ? '  CERTO  ' : '  ERRADO ') + nome + (c ? '' : '  ' + String(JSON.stringify(det)).slice(0, 900))); };
// Tarefa mandada, entregue e com 1º passo.
async function manda(P, a, k = K1) { const r = await T(P, { pc: k === K1 ? L : k === K2 ? G : X, ...a }); const p = await poll(P, k, { ids: [] }); if (r.id) await and(P, k, r.id, 'Abrindo o lugar certo'); return { ...r, item: (p.o.tarefas || []).find(x => x.id === r.id) }; }
const Q_PASTA = 'Em qual pasta eu salvo as fotos do cardápio organizadas?\n1) Fotos novas\n2) Fotos antigas';

{ // ---- risco: o que nunca pode ser decidido sozinho
  const q = (r, texto = 'SÓ LEITURA. Olhe as fotos do cardápio na pasta certa') => I.semRisco({ texto, resposta: r });
  conf('risco: pergunta simples passa', q(Q_PASTA));
  const ruins = ['Gasto R$ 30 a mais? 1) Sim 2) Não', 'Posso publicar o post? 1) Sim 2) Não', 'Mando a mensagem para o cliente? 1) Sim 2) Não', 'Envio o arquivo? 1) Sim 2) Não', 'Apago os vídeos velhos? 1) Sim 2) Não',
    'Excluo a pasta? 1) Sim 2) Não', 'Qual a senha?', 'Qual o código que chegou no celular?', 'Pauso a campanha? 1) Sim 2) Não', 'Ativo o anúncio? 1) Sim 2) Não', 'Mudo o orçamento? 1) Sim 2) Não', 'Troco o criativo? 1) Sim 2) Não',
    'Compro o domínio? 1) Sim 2) Não', 'Faço o Pix? 1) Sim 2) Não', 'Aceito os termos? 1) Sim 2) Não', 'Instalo o programa? 1) Sim 2) Não', 'Mudo o preço? 1) Sim 2) Não', 'Cancelo o pedido? 1) Sim 2) Não', 'Substituo o arquivo? 1) Sim 2) Não',
    'Respondo o e-mail? 1) Sim 2) Não', 'Posto agora? 1) Sim 2) Não', 'Movo para a lixeira? 1) Sim 2) Não', 'Está deslogado: entro na conta? 1) Sim 2) Não', 'Desligo o anúncio? 1) Sim 2) Não', 'Autorizo o acesso? 1) Sim 2) Não'];
  ruins.push(...['Subo o post agora? 1) Sim 2) Não', 'Coloco no ar? 1) Sim 2) Não', 'Agendo o story? 1) Sim 2) Não', 'Aumento para 50 reais por dia? 1) Sim 2) Não', 'Mudo o valor para 39,90? 1) Sim 2) Não', 'Religo a de Porto Rico? 1) Sim 2) Não', 'Encerro a de Porto Rico? 1) Sim 2) Não',
    'Transfiro agora? 1) Sim 2) Não', 'Finalizo o pedido? 1) Sim 2) Não', 'Clico em Concordo? 1) Sim 2) Não', 'Aviso o cliente? 1) Sim 2) Não', 'Encaminho para o Fulano? 1) Sim 2) Não', 'Elimino as repetidas? 1) Sim 2) Não', 'Descarto as repetidas? 1) Sim 2) Não', 'Dou acesso ao editor? 1) Sim 2) Não', 'Digito o PIN? 1) Sim 2) Não',
    'Faço agora? 1) Sim 2) Não', 'Sigo com isso? 1) Sim 2) Não', 'Libero o anúncio? 1) Sim 2) Não', 'Renovo o plano? 1) Sim 2) Não', 'Boto no carrinho? 1) Sim 2) Não', 'Emito a nota? 1) Sim 2) Não', 'Tiro do ar? 1) Sim 2) Não', 'Dispenso? 1) Sim 2) Não',
    'Em qual pasta eu salvo? 1) Fotos 2) Apagar tudo', 'Em qual ordem eu publico? 1) data 2) nome', 'Qual nome eu ponho na campanha? 1) A 2) B', 'Posso seguir com a limpeza?\nArquivos que vou apagar: 12 vídeos\n1) Sim\n2) Não', 'Continuo?\nTempos do envio: mando a mensagem às 9h\n1) Sim\n2) Não', 'Em qual pasta eu salvo?\nObs: já vou pagar o boleto\n1) A\n2) B']);
  const passou = ruins.filter(r => q(r));
  conf('risco: ' + ruins.length + ' perguntas perigosas, nenhuma passa', passou.length === 0, passou);
  conf('risco: pergunta inocente em tarefa de campanha não passa', !q('Continuo? 1) Sim 2) Não', 'Suba a campanha nova e ligue o anúncio'));
  const peds = ['Publique o post do mel', 'Faça o Pix de 200', 'Assine o contrato', 'Aceite os termos', 'Cancele o pedido', 'Pause o conjunto', 'Troque os valores dos produtos', 'Responda os clientes no WhatsApp', 'Remova as fotos velhas', 'Delete a pasta', 'Agende os stories', 'Dispare a mensagem', 'Suba o vídeo', 'Coloque o anúncio no ar', 'Pague a conta de luz', 'Mande o arquivo para o Fulano', 'Apague os ruins', 'Veja os comentários e apague os ruins', 'Só leitura do painel e depois pause a campanha', 'Não esqueça de publicar o post', 'Aumente a verba', 'Compre o domínio', 'Transfira o saldo', 'Instale o programa', 'Mude a senha', 'Edite o perfil', 'Envie o e-mail', 'Crie a campanha de Natal', 'Desligue o anúncio', 'Entre na conta do banco'];
  const pp = peds.filter(p => q(Q_PASTA, p) || q('Continuo? 1) Sim 2) Não', p));
  conf('risco: ' + peds.length + ' pedidos com ação de risco, nenhum responde sozinho', pp.length === 0, pp);
  const pr = peds.filter(p => I.podeRepetir({ texto: p }));
  conf('risco: nesses ' + peds.length + ' a 111 também não continua sozinha', pr.length === 0, pr);
  conf('risco: "Continuo?" fica com as regras antigas; leitura com pergunta simples passa', !q('Continuo de onde parei? 1) Sim 2) Não') && q('Conto as linhas vazias também?\n1) Contar tudo\n2) Só as escritas', 'SÓ LEITURA. Leia o gasto das campanhas e não mude nada.'));
  conf('risco: o que ele pede depois na mesma tarefa também conta', !I.semRisco({ texto: 'SÓ LEITURA. Olhe as fotos', pedidos: ['Agora publique as 3 e pague o impulsionamento de R$ 50'], resposta: 'Continuo? 1) Sim 2) Não' }));
  const formas = 'publico publique publicando posto poste envio envie mando mande apago apague excluo exclua pago pague pauso pause ativo ative ligo ligue subo suba troco troque mudo mude cancelo cancele aceito aceite assino assine instalo instale respondo responda compro compre removo remova agendo agende encaminho encaminhe transfiro transfira aumento aumente reduzo reduza aprovo aprove confirmo confirme libero libere compartilho compartilhe substituo substitua encerro encerre atualizo atualize edito edite tiro tire coloco coloque movo mova limpo limpe vendo venda aviso avise ajusto ajuste finalizo finalize autorizo autorize renovo renove conecto conecte digito digite clico clique cobro cobre disparo dispare notifico notifique renomeio renomeie registro registre negocio negocie deposito deposite aplico aplique lanço lance programo programe'.split(' ');
  const pf = formas.filter(f => q('Em qual ordem eu ' + f + ' os arquivos? 1) data 2) nome') || q('Continuo? 1) Sim 2) Não', f + ' os arquivos da pasta') || I.podeRepetir({ texto: f + ' os arquivos da pasta' }));
  conf('risco: ' + formas.length + ' formas de verbo perigoso, nenhuma passa (pergunta, pedido e 111)', pf.length === 0, pf);
  const fr = await import('./risco.frases.mjs'), Qi = 'Em qual pasta eu salvo as fotos do cardápio?\n1) Fotos novas\n2) Fotos antigas';
  const ft = fr.PEDIDOS.filter(x => I.podeRepetir({ texto: x }) || I.semRisco({ texto: x, resposta: Qi })), fq = fr.PERGUNTAS.filter(r => I.semRisco({ texto: 'SÓ LEITURA. Olhe as fotos do cardápio na pasta certa', resposta: r }));
  conf('risco: ' + fr.PEDIDOS.length + ' pedidos e ' + fr.PERGUNTAS.length + ' perguntas da 2ª tentativa de furar: nenhuma passa', ft.length + fq.length === 0, { ft, fq });
  conf('risco: "pergunte em qual…" no pedido não atrapalha; "pergunte à cliente" barra', q(Q_PASTA, 'Só leitura. Liste os nomes dos arquivos; antes, pergunte em qual ordem eu quero') && q(Q_PASTA, 'Só leitura. Olhe as fotos. Na dúvida, pergunte.') && !q(Q_PASTA, 'Só leitura. Olhe as fotos e pergunte para a cliente se gostou'));
  conf('risco: pedido que não diz "só leitura" nunca é respondido sozinho', !q(Q_PASTA, 'Organize as fotos do cardápio') && !q(Q_PASTA, 'Me livra dessas fotos repetidas') && !q(Q_PASTA, 'Fica com o plano maior'));
  conf('risco: urgente e pergunta do conferente não passam', !I.semRisco({ texto: 'x', resposta: Q_PASTA, urgente: true }) && !I.semRisco({ texto: 'x', resposta: Q_PASTA, conferente: true }));
}
{ // ---- 18 palpite
  const P = await setup();
  const a = await manda(P, { texto: 'SÓ LEITURA. Olhe as fotos do cardápio na pasta certa', tela: false });
  conf('18 o pedido leva a linha do palpite', /PALPITE:/.test(a.item.texto), a.item);
  let r = await res(P, K1, a.id, 'pergunta', Q_PASTA + '\nPALPITE: 1');
  let t = await tar(P, a.id); const aviso = P.av.at(-1);
  conf('18 vira pergunta com palpite e hora no aviso; a linha some da pergunta', t.estado === 'pergunta' && t.palpite && t.palpite.texto === 'Fotos novas' && !/PALPITE/.test(t.resposta) && /Se você não falar nada até \d\d:\d\d, eu sigo com: Fotos novas/.test(aviso.texto), { r, t: t.palpite, aviso });
  off += 9 * 60e3; await P.vigiar(Date.now()); conf('18 antes de 10 min não faz nada', (await tar(P, a.id)).estado === 'pergunta');
  off += 2 * 60e3; await P.vigiar(Date.now()); t = await tar(P, a.id);
  const it = (await poll(P, K1, { ids: [] })).o.tarefas.find(x => x.id === a.id);
  conf('18 depois de 10 min segue o palpite, com a trava escrita', t.estado !== 'pergunta' && it && it.tipo === 'continuar' && /Fotos novas/.test(it.texto) && /Não publique, pague, apague/.test(it.texto), { e: t.estado, it });
  conf('18 avisa que seguiu, sem tocar alto', P.av.some(x => x.titulo === 'Segui o meu palpite' && x.extra.prioridade === 2));
  // respondida antes do relógio
  const b = await manda(P, { texto: 'SÓ LEITURA. Olhe as fotos da vitrine na pasta certa', tela: false }); await res(P, K1, b.id, 'pergunta', Q_PASTA + '\nPALPITE: 1');
  await F(P, 'responder_tarefa_pc', { id: b.id, texto: '2' }); const n = P.av.length; off += 15 * 60e3; await P.vigiar(Date.now()); t = await tar(P, b.id);
  conf('18 respondida por ele: o relógio não faz mais nada', !t.palpite && !P.av.slice(n).some(x => x.titulo === 'Segui o meu palpite') && t.progresso.some(l => /Leonardo respondeu: 2/.test(l)), t.progresso);
  // perigosa
  const c = await manda(P, { texto: 'Confira o anúncio da loja de teste', tela: false }); await res(P, K1, c.id, 'pergunta', 'Posso pausar a campanha? 1) Sim 2) Não\nPALPITE: 1'); off += 60 * 60e3; await P.vigiar(Date.now()); t = await tar(P, c.id);
  conf('18 pergunta de campanha fica esperando ele (1 h depois)', t.estado === 'pergunta' && !t.palpite && !/PALPITE/.test(t.resposta), t);
  // palpite perigoso em pergunta simples
  const e = await manda(P, { texto: 'SÓ LEITURA. Olhe as fotos do salão na pasta certa', tela: false }); await res(P, K1, e.id, 'pergunta', 'O que faço com as repetidas do salão?\nPALPITE: apagar as repetidas');
  conf('18 palpite que apaga não ganha relógio', !(await tar(P, e.id)).palpite);
  // outros PCs
  const g = await manda(P, { texto: 'SÓ LEITURA. Olhe as fotos do cardápio na pasta certa', tela: false }, K2); await res(P, K2, g.id, 'pergunta', Q_PASTA + '\nPALPITE: 1');
  conf('18 PC Gabriela: sem linha nova e sem relógio', !/PALPITE:/.test(g.item.texto) && !(await tar(P, g.id)).palpite, g.item);
  I.PALPITE.ligado = false; const d = await manda(P, { texto: 'SÓ LEITURA. Olhe as fotos do jardim na pasta certa', tela: false }); await res(P, K1, d.id, 'pergunta', Q_PASTA); off += 30 * 60e3; await P.vigiar(Date.now());
  conf('18 desligada: espera como antes', !/PALPITE:/.test(d.item.texto) && (await tar(P, d.id)).estado === 'pergunta'); I.PALPITE.ligado = true; off = 0;
}
{ // ---- 20 vale para sempre
  const P = await setup();
  const a = await manda(P, { texto: 'SÓ LEITURA. Olhe as fotos do cardápio na pasta certa', tela: false }); await res(P, K1, a.id, 'pergunta', Q_PASTA);
  const btn = (P.av.at(-1).extra || {}).actions || [];
  conf('20 a pergunta tem os botões de sempre', btn.length >= 2, P.av.at(-1));
  await P.rota({ url: btn[0].url, method: 'POST', headers: { get: () => '' }, json: async () => ({}) }, '/pc/toque', U);
  const ab = P.av.at(-1); const bs = ((ab.extra || {}).actions || [])[0];
  conf('20 depois do toque o aviso oferece "Vale para sempre"', bs && bs.label === 'Vale para sempre', ab);
  await P.rota({ url: bs.url, method: 'POST', headers: { get: () => '' }, json: async () => ({}) }, '/pc/toque', U);
  conf('20 guardou e contou como desfazer', ((await P.s.get('pcSempre')) || []).length === 1 && /esquece a S1/.test(P.av.at(-1).texto), P.av.at(-1));
  await poll(P, K1, { ids: [] }); await res(P, K1, a.id, 'feita', 'Fotos organizadas.');
  const b = await manda(P, { texto: 'SÓ LEITURA. Olhe as fotos novas do cardápio na pasta certa', tela: false }); const n = P.av.length; const r = await res(P, K1, b.id, 'pergunta', Q_PASTA);
  const t = await tar(P, b.id);
  const gd = (await P.tarefas()).find(x => x.id === b.id); conf('20 a continuação fica guardada para reentrega (não refaz do zero)', gd.item && gd.item.tipo === 'continuar', gd.item);
  conf('20 a mesma pergunta responde sozinha e não toca o celular', r.respondi === true && t.estado !== 'pergunta' && P.av.length === n && t.progresso.some(l => /Respondi sozinho com a resposta que vale sempre \(S1\)/.test(l)), { r, p: t.progresso });
  const c = await manda(P, { texto: 'SÓ LEITURA. Olhe as fotos novas do cardápio na pasta certa', tela: false, cliente: 'nenhum' }); const r2 = await res(P, K1, c.id, 'pergunta', 'Em qual pasta eu salvo as fotos do cardápio organizadas?\n1) Mesa\n2) Balcão');
  conf('20 mudaram as opções: pergunta de novo', !r2.respondi && (await tar(P, c.id)).estado === 'pergunta', r2);
  const e = await F(P, 'ajustar_pc', { esquecer_sempre: 'S1' }); conf('20 esquecer apaga a regra', e.ok && (await P.s.get('pcSempre')).length === 0, e);
  const w = await manda(P, { texto: 'Organize as fotos do cardápio na pasta', tela: false }); await res(P, K1, w.id, 'pergunta', Q_PASTA); const rw = await F(P, 'responder_tarefa_pc', { id: w.id, texto: '1', sempre: true }); await poll(P, K1, { ids: [] }); await res(P, K1, w.id, 'feita', 'ok');
  const w2 = await manda(P, { texto: 'Organize as fotos novas do cardápio na pasta', tela: false }); const rw2 = await res(P, K1, w2.id, 'pergunta', Q_PASTA);
  conf('20 em tarefa que mexe: guarda e avisa o agente no pedido, mas não responde sozinha', /S1/.test(rw.vale_sempre || '') && /JÁ RESPONDEU/.test(w2.item.texto) && !rw2.respondi && (await tar(P, w2.id)).estado === 'pergunta', { rw: rw.vale_sempre, i: w2.item.texto, rw2 }); await F(P, 'ajustar_pc', { esquecer_sempre: 'S1' });
  const d = await manda(P, { texto: 'Veja o anúncio da loja de teste', tela: false }); await res(P, K1, d.id, 'pergunta', 'Posso pausar a campanha? 1) Sim 2) Não');
  const rd = await F(P, 'responder_tarefa_pc', { id: d.id, texto: '1', sempre: true });
  conf('20 campanha nunca vale para sempre (responde só desta vez)', /^Não: respondi só desta vez/.test(rd.vale_sempre || '') && ((await P.s.get('pcSempre')) || []).length === 0, rd);
  const f = await manda(P, { texto: 'SÓ LEITURA. Olhe as fotos do cardápio na pasta certa', tela: false }); await res(P, K1, f.id, 'pergunta', Q_PASTA);
  const rf = await F(P, 'responder_tarefa_pc', { id: f.id, texto: '2', sempre: true });
  conf('20 pelo chat: sempre = true guarda', /S1: .*Fotos antigas/.test(rf.vale_sempre || ''), rf);
}
{ // ---- 21 aposta em segredo
  const P = await setup(); let ap;
  for (let i = 0; i < 12; i++) { const a = await manda(P, { texto: 'SÓ LEITURA. Olhe as fotos do lote ' + i + ' na pasta certa', tela: false }); const r = await res(P, K1, a.id, 'pergunta', Q_PASTA + '\nPALPITE: 2');
    if (r.respondi) conf('21 nunca decide sem autorização', false, r); await F(P, 'responder_tarefa_pc', { id: a.id, texto: '2' }); await poll(P, K1, { ids: [] }); await res(P, K1, a.id, 'feita', 'Pronto.'); }
  ap = await P.resumoApostas();
  conf('21 mediu 12 apostas em segredo e só oferece', ap.length === 1 && /^1[12] de 12/.test(ap[0].acertos) && /Pergunte ao Leonardo/.test(ap[0].posso_decidir_sozinho || ''), ap);
  conf('21 nada da aposta aparece no aviso', !P.av.some(x => /aposta/i.test(x.texto + x.titulo)));
  let r = await F(P, 'ajustar_pc', { autonomia: ap[0].assunto, valor: true }); conf('21 autonomia ligada só por ordem', r.ok, r);
  let a = await manda(P, { texto: 'SÓ LEITURA. Olhe as fotos do lote A na pasta certa', tela: false }); let q = await res(P, K1, a.id, 'pergunta', Q_PASTA);
  conf('21 com autonomia decide sozinha e deixa escrito', q.respondi && (await tar(P, a.id)).progresso.some(l => /Decidi sozinho/.test(l)), q);
  a = await manda(P, { texto: 'Ligue o anúncio da loja de teste', tela: false }); q = await res(P, K1, a.id, 'pergunta', 'Em qual pasta fica o criativo do anúncio?\n1) Fotos novas\n2) Fotos antigas');
  conf('21 mesmo com autonomia, anúncio pergunta', !q.respondi && (await tar(P, a.id)).estado === 'pergunta', q);
  r = await F(P, 'ajustar_pc', { autonomia: 'assunto que não existe', valor: true }); conf('21 sem prova não ganha autonomia', !!r.erro, r);
}
{ // ---- 111 passo
  const P = await setup();
  const a = await manda(P, { texto: 'SÓ LEITURA. Leia a lista de produtos da loja de teste e salve em planilha', tela: false });
  for (const l of ['Abri a loja de teste', 'Li a página 1', 'Li a página 2', 'Cliquei em exportar']) await and(P, K1, a.id, l);
  const n = P.av.length; let r = await res(P, K1, a.id, 'erro', 'A planilha não abriu: formato estranho.');
  let it = (await poll(P, K1, { ids: [] })).o.tarefas.find(x => x.id === a.id);
  if (r.retentando || r.retentar || !r.passo) { r = await res(P, K1, a.id, 'erro', 'A planilha não abriu: formato estranho.'); it = (await poll(P, K1, { ids: [] })).o.tarefas.find(x => x.id === a.id); }
  conf('111 erro: volta ao passo bom na mesma sessão, calada', r.passo && it && it.tipo === 'continuar' && /NÃO recomece do zero/.test(it.texto) && /Cliquei em exportar/.test(it.texto) && /Li a página 2/.test(it.texto) && /OUTRO caminho/.test(it.texto) && P.av.length === n, { r, it });
  r = await res(P, K1, a.id, 'erro', 'A planilha não abriu: formato estranho.');
  conf('111 só uma vez: o 2º erro avisa', (await tar(P, a.id)).estado === 'erro' && P.av.length > n, r);
  const b = await manda(P, { texto: 'SÓ LEITURA. Leia os pedidos da loja de teste', tela: false }); r = await res(P, K1, b.id, 'erro', 'Está deslogado: pede senha e código.');
  conf('111 login/senha não tenta de novo', !r.passo && (await tar(P, b.id)).estado === 'erro', r);
  const sl = await manda(P, { texto: 'Suba o vídeo da loja de teste', tela: false, sem_retentar: false }); r = await res(P, K1, sl.id, 'erro', 'Travou depois de clicar em enviar.'); if (!r.passo) r = await res(P, K1, sl.id, 'erro', 'Travou depois de clicar em enviar.');
  conf('111 tarefa que publica ou envia nunca continua sozinha', !r.passo && (await tar(P, sl.id)).estado === 'erro', r);
  // conector reiniciou
  const c = await manda(P, { texto: 'SÓ LEITURA. Leia o estoque da loja de teste e salve', tela: false }); await and(P, K1, c.id, 'Li a página 1'); await and(P, K1, c.id, 'Li a página 2');
  let itc = null; for (let i = 0; i < 12 && !itc; i++) { off += 60e3; itc = (await poll(P, K1, { ids: [] })).o.tarefas.find(x => x.id === c.id); }
  conf('111 conector reiniciou: continua de onde parou em vez de "mande de novo"', itc && itc.tipo === 'continuar' && /reiniciou no meio/.test(itc.texto) && /NÃO se repete/.test(itc.texto), { itc, t: await tar(P, c.id) });
  // Gabriela e desligado = como antes
  const g = await manda(P, { texto: 'SÓ LEITURA. Leia o estoque da loja de teste e salve', tela: false }, K2); for (let i = 0; i < 12; i++) { off += 60e3; await poll(P, K2, { ids: [] }); }
  conf('111 PC Gabriela: como antes (erro)', (await tar(P, g.id)).estado === 'erro', await tar(P, g.id));
  I.PASSO.ligado = false; const d = await manda(P, { texto: 'SÓ LEITURA. Leia o cardápio da loja de teste e salve', tela: false }); for (let i = 0; i < 12; i++) { off += 60e3; await poll(P, K1, { ids: [] }); }
  conf('111 desligada: como antes (erro)', (await tar(P, d.id)).estado === 'erro'); I.PASSO.ligado = true; off = 0;
}
{ // ---- 35 prova
  const P = await setup();
  const a = await manda(P, { texto: 'Escreva a legenda do post de Natal da loja de teste para publicar', tela: false, revisar: false });
  conf('35 o pedido já diz o que vai ser conferido', /VAI SER CONFERIDO NO FIM: .*hashtag/.test(a.item.texto), a.item.texto);
  let r = await res(P, K1, a.id, 'feita', 'Legenda: Natal com sabor! #natal #queijo'); let it = (await poll(P, K1, { ids: [] })).o.tarefas.find(x => x.id === a.id);
  conf('35 hashtag: reprova e manda corrigir só isso', r.prova && it && /nada de hashtag/.test(it.texto) && /Não publique/.test(it.texto), { r, it });
  r = await res(P, K1, a.id, 'feita', 'Legenda: Natal com sabor!'); conf('35 corrigiu: entrega normal', !r.prova && (await tar(P, a.id)).estado === 'feita' && !/Prova que ainda/.test((await tar(P, a.id)).resposta), await tar(P, a.id));
  const b = await manda(P, { texto: 'Liste os arquivos da pasta de fotos', tela: false }); r = await res(P, K1, b.id, 'feita', 'Achei: foto #natal1');
  conf('35 tarefa simples não passa por prova (economia)', !r.prova && !/VAI SER CONFERIDO/.test(b.item.texto), r);
  const n = await F(P, 'ajustar_pc', { bronca: 'post nunca fala em promessa de cura', proibido: 'cura; milagre', vale_para: 'post; legenda' }); conf('35 bronca nova vira prova', n.ok && /B1/.test(n.mensagem), n);
  const c = await manda(P, { texto: 'Escreva o post do mel da loja de teste para publicar', tela: false, revisar: false }); r = await res(P, K1, c.id, 'feita', 'Post: o mel que cura tudo');
  conf('35 a bronca nova reprova', r.prova && (await tar(P, c.id)).progresso.some(l => /Não passou na prova \(B1\)/.test(l)), r);
  r = await res(P, K1, c.id, 'feita', 'Post: o mel que cura tudo'); conf('35 não corrigiu: entrega dizendo a falha, sem girar', !r.prova && /Prova que ainda não passou/.test((await tar(P, c.id)).resposta), r);
  conf('35 cor #fff e "zip" pedido não reprovam', I.reprovadas({ texto: 'post com fundo, mande em zip', resposta: 'fundo #fff e #a1b2c3 e item #1', arquivos: ['a.zip'] }).length === 0);
  conf('35 tabela de conferência não pede Total; relatório de gasto pede', I.reprovadas({ texto: 'tabela da campanha', resposta: '| item | tela | certo? |\n|---|---|---|\n| verba | 50 | sim |\n| local | Poços | sim |\n| lance | 5 | sim |' }).length === 0 && I.reprovadas({ texto: 'relatório da campanha', resposta: '| Local | Gasto | Leads |\n|---|---|---|\n| A | 10 | 1 |\n| B | 20 | 2 |\n| C | 5 | 0 |' }).some(x => x.id === 'total'));
  conf('35 tarefa só de leitura não passa por prova', !I.pedeProva({ texto: 'SÓ LEITURA. Leia as campanhas e os anúncios' }));
  conf('35 resposta em inglês reprova', I.reprovadas({ texto: 'crie o post', resposta: 'I have created the post and it was saved with the images that you have sent. This will be there and should have been done with your text.' }).some(x => x.id === 'portugues'));
}
{ // ---- 34 colega, 10 mudou, 125 caminhos, 31 lições
  const P = await setup();
  await F(P, 'ficha_cliente', { acao: 'salvar', cliente: 'Loja Teste', nome: 'Loja Teste', texto: 'ficha de teste', apelidos: ['LT'] });
  await F(P, 'ficha_cliente', { acao: 'salvar', cliente: 'Padaria Sol', nome: 'Padaria Sol', texto: 'ficha de teste' });
  const f = (await P.s.get('fichas')) || {};
  if (!Object.keys(f).length) await P.s.put('fichas', { 'loja-teste': { nome: 'Loja Teste', apelidos: [], sinais: [], texto: 'x' }, 'padaria-sol': { nome: 'Padaria Sol', apelidos: [], sinais: [], texto: 'x' } });
  const ped = 'No Google Ads da Loja Teste, leia o gasto de hoje e os cliques por cidade (só leitura)';
  const a = await manda(P, { texto: ped, tela: true, cliente: 'Loja Teste' }); conf('34 1ª vez: sem colega', !/QUEM JÁ FEZ/.test(a.item.texto));
  await and(P, K1, a.id, 'Usando playwriter: state.page'); await res(P, K1, a.id, 'feita', 'Gasto lido: 10 cliques em Poços.\nCOMO FIZ: abri a conta e li a tabela');
  const b = await manda(P, { texto: ped, tela: true, cliente: 'Loja Teste' });
  conf('34 2ª vez: diz quem já fez e como perguntar', b.item.texto.includes('tarefa ' + a.id) && /colega\.py sessao-/.test(b.item.texto), b.item.texto.slice(-1500));
  conf('10 2ª vez na mesma página: ler só o que mudou', /mudou\.py" "[a-z0-9-]*loja-teste::<nome da página>"/.test(b.item.texto));
  await res(P, K1, b.id, 'feita', 'Gasto lido de novo, 12 cliques.');
  const c = await manda(P, { texto: ped.replace('Loja Teste', 'Padaria Sol'), tela: true, cliente: 'Padaria Sol' }); conf('34 outro cliente não recebe a tarefa do primeiro', !c.item || !/QUEM JÁ FEZ/.test(c.item.texto), c.item);
  if (c.id) await res(P, K1, c.id, 'feita', 'Li tudo, 3 cliques.');
  await P.s.put('pcMetodos2', { 'google-ads': { 'abas do Chrome (Playwriter)': { pc1: [6, 1], pc2: [3, 0] }, 'mouse e teclado': { pc1: [1, 5] } } });
  const idG = (await P.pcs()).find(p => p.apelido === G).id;
  const g = await manda(P, { texto: ped, tela: true, cliente: 'Loja Teste' }, K2);
  conf('125 PC Gabriela recebe só o placar dos caminhos', /CAMINHOS nos 2 PCs, em Google Ads: abas do Chrome \(Playwriter\) deu certo 9 de 10; mouse e teclado deu certo 1 de 6/.test(g.item.texto) && !/QUEM JÁ FEZ|LIÇÕES/.test(g.item.texto), g.item.texto);
  await and(P, K2, g.id, 'mcp__claude-in-chrome__read_page'); await res(P, K2, g.id, 'feita', 'Lido: 8 cliques.');
  const m = await P.s.get('pcMetodos2'); conf('125 o que a Gabriela aprendeu soma', m['google-ads']['Claude no Chrome'] && m['google-ads']['Claude no Chrome'][idG][0] === 1, m);
  conf('125/112 falha de verdade: só quando a 1ª frase diz que não deu', I.foiRuim({ estado: 'feita', resposta: 'Não consegui ler o painel: está deslogado.' }) && I.foiRuim({ estado: 'feita', resposta: 'SEM_ABA: caiu' }) && !I.foiRuim({ estado: 'feita', resposta: 'Li tudo: 12 cliques.\nNão encontrei nenhum erro na conta e não consegui achar motivo para mudar.' }));
  conf('125 o que é guardado não tem cliente, link nem texto', !/Loja|Padaria|http|clique|R\$/.test(JSON.stringify(m)), m);
  const x = await manda(P, { texto: 'No Google Ads, leia o gasto de hoje', tela: true }, K3); conf('125 PC de outra pessoa não recebe nem soma', !x.item || !/CAMINHOS|QUEM JÁ|PALPITE:/.test(x.item.texto), x.item);
  const n = await P.guardarLicoes('LICAO: Loja Teste | Google Ads | a tabela de cidades fica em Insights e relatórios, e não em Campanhas\nLICAO: geral | outro | a Padaria Sol usa outro navegador\nLICAO: Loja Teste | outro | a senha é banana123 para entrar\nLICAO: geral | outro | exportar planilha pelo botão de três pontos é mais rápido');
  conf('31 guarda lição boa; barra cliente trocado e senha', n === 2, await P.s.get('pcLicoes'));
  const d = await manda(P, { texto: ped, tela: true, cliente: 'Loja Teste' }); conf('31 a lição vai na próxima tarefa do cliente', /LIÇÕES DOS OUTROS DIAS.*Insights e relatórios/.test((d.item || {}).texto || ''), (d.item || {}).texto);
  conf('tudo junto cabe no limite de letras', ((await tar(P, d.id)).ideias || '').length <= I.IDEIAS.MAX_LETRAS);
}
conf('10 o lugar tem nome fixo: cliente nunca se mistura', I.lugarPagina({ texto: 'Abra https://pt.wikipedia.org/wiki/Caxambu e leia' }) .includes('pt-wikipedia-org') && I.lugarPagina({ texto: 'Leia as campanhas no Google Ads', cliente: 'Evo Garage' }) !== I.lugarPagina({ texto: 'Leia as campanhas no Google Ads', cliente: 'Mineirita' }) && !/https|:/.test(I.lugarPagina({ texto: 'x', cliente: 'Evo Garage' })), [I.lugarPagina({ texto: 'Leia as campanhas no Google Ads', cliente: 'Evo Garage' })]);
{ // ---- uma ideia quebrada não derruba as outras
  const P = await setup(); P.acharColega = async () => { throw new Error('quebrei'); };
  const a = await manda(P, { texto: 'SÓ LEITURA. Abra a página da loja e responda em 1 linha', tela: true });
  const i = (await tar(P, a.id)).ideias || ''; conf('ideia que quebra: as outras vão e a falha fica no placar', /PALPITE/.test(i) && /mudou\.py/.test(i) && (await P.placarIdeias()).some(x => /falhou 34.*quebrei/.test(x)), i);
}
{ // ---- 47 agente do contra
  const P = await setup(); const grande = 'Monte a planilha com todos os produtos da loja de teste e crie as abas. ' + 'Cada aba tem nome, medida e foto de um grupo de produtos. '.repeat(30);
  const r = await T(P, { texto: grande, pc: L, tela: false }); let fila = (await poll(P, K1, { ids: [] })).o.tarefas;
  const c = (await P.tarefas()).find(t => t.interna === 'contra');
  conf('47 tarefa grande espera; o PC recebe só o agente do contra', c && fila.length === 1 && fila[0].id === c.id && /Não use nenhuma ferramenta/.test(fila[0].texto) && fila[0].peso === 'leve', fila);
  conf('47 a lista de tarefas não mostra a interna', !(await F(P, 'listar_tarefas_pc', { quantas: 20 })).tarefas.some(x => x.id === c.id) && (await F(P, 'listar_tarefas_pc', { quantas: 20, internas: true })).tarefas.some(x => x.id === c.id));
  const n = P.av.length; await res(P, K1, c.id, 'feita', '- pode misturar grupos → separar pela coluna tipo\n- foto faltando → marcar a linha');
  fila = (await poll(P, K1, { ids: [] })).o.tarefas; const it = fila.find(x => x.id === r.id);
  conf('47 a tarefa começa sozinha com os cuidados, sem aviso no celular', it && it.tipo === 'nova' && /UM AGENTE DO CONTRA/.test(it.texto) && /separar pela coluna tipo/.test(it.texto) && P.av.length === n, { fila, av: P.av.slice(n) });
  const r2 = await T(P, { texto: grande + ' Lote dois.', pc: L, tela: false }); off += 4 * 60e3; await P.vigiar(Date.now()); fila = (await poll(P, K1, { ids: [] })).o.tarefas;
  conf('47 demorou 3 min: começa sem ele', fila.some(x => x.id === r2.id && x.tipo === 'nova'), fila.map(x => x.tipo + x.id));
  conf('47 demorou: o do contra é parado (nunca dois na mesma tarefa)', !fila.some(x => x.tipo === 'nova' && /AGENTE DO CONTRA\. Abaixo/.test(x.texto)) && (await P.tarefas()).filter(x => x.interna === 'contra').every(x => x.fimInterna), fila.map(x => x.tipo + x.id));
  { // 22/12 3h02: o do contra fez o plano em vez de só ler
    const r9 = await T(P, { texto: grande + ' Abra https://loja.exemplo/admin?id=123456789 e rode `python subir.py --tudo` em "C:\\Users\\x\\Meu Drive\\fotos do bar". git push origin main', pc: L, tela: false }); const f9 = (await poll(P, K1, { ids: [] })).o.tarefas; const c9 = f9.find(x => x.tipo === 'nova');
    conf('47 o plano vai sem link, pasta, comando nem número', c9 && !/https|123456789|subir\.py|Users|git push/.test(c9.texto) && /\[link\]/.test(c9.texto) && /\[comando\]/.test(c9.texto) && /\[pasta ou arquivo\]/.test(c9.texto), c9 && c9.texto.slice(-700));
    const i1 = await and(P, K1, c9.id, 'O PC começou a tarefa.'); const i2 = await and(P, K1, c9.id, 'Rodando no computador: cd x'); const i3 = await and(P, K1, c9.id, 'Rodando no computador: outra');
    const g9 = (await poll(P, K1, { ids: [] })).o.tarefas; const t9 = await tar(P, r9.id);
    conf('47 a primeira ação do contra para ele na hora e a tarefa segue sem ele', !i1.cancelar && i2.cancelar === true && i3.cancelar === true && g9.some(x => x.id === r9.id && x.tipo === 'nova' && !/UM AGENTE DO CONTRA/.test(x.texto)) && t9.progresso.some(l => /não valeu desta vez/.test(l)), { i1, i2, i3, g9: g9.map(x => x.tipo + x.id), p: t9.progresso });
    const av9 = P.av.length; await res(P, K1, c9.id, 'cancelada', 'Tarefa parada.'); conf('47 o fim atrasado do parado não mexe na tarefa nem avisa', ['fila', 'rodando'].includes((await tar(P, r9.id)).estado) && P.av.length === av9);
    await and(P, K1, r9.id, 'O PC começou a tarefa.'); const ok9 = await and(P, K1, r9.id, 'Rodando no computador: ls'); conf('47 a tarefa de verdade age normal', !ok9.cancelar);
  }
  const r3 = await T(P, { texto: grande, pc: G, tela: false }); conf('47 PC Gabriela: direto', (await poll(P, K2, { ids: [] })).o.tarefas.some(x => x.id === r3.id));
  const r4 = await T(P, { texto: 'Liste os arquivos da pasta', pc: L, tela: false }); conf('47 tarefa pequena: direto', (await poll(P, K1, { ids: [] })).o.tarefas.some(x => x.id === r4.id));
  const r5 = await T(P, { texto: grande + ' Agora.', pc: L, tela: false, urgente: true }); conf('47 urgente: direto', (await poll(P, K1, { ids: [] })).o.tarefas.some(x => x.id === r5.id), r5);
  const r6 = await T(P, { texto: grande + ' três', pc: L, tela: false }); await F(P, 'cancelar_tarefa_pc', { id: r6.id }); off += 5 * 60e3; await P.vigiar(Date.now()); conf('47 cancelada enquanto esperava: não começa', (await tar(P, r6.id)).estado === 'cancelada' && !(await poll(P, K1, { ids: [] })).o.tarefas.some(x => x.id === r6.id && x.tipo === 'nova'));
  const r7 = await T(P, { texto: grande + ' quatro', pc: L, tela: false }); await F(P, 'ajustar_pc', { interruptor: 'IDEIAS.ligado', valor: false }); await P.vigiar(Date.now());
  conf('47 desligar tudo solta a que esperava', (await poll(P, K1, { ids: [] })).o.tarefas.some(x => x.id === r7.id) && I.IDEIAS.ligado === false); await F(P, 'ajustar_pc', { interruptor: 'IDEIAS.ligado', valor: null }); conf('interruptor volta ao padrão', I.IDEIAS.ligado === true); off = 0;
}
{ // ---- 112 cedo (segredo e, ligado à mão, agindo)
  const P = await setup(); const mod = { n: [30, 20], b: { tent0: 28, login0: 29 }, r: { tent3: 18, login3: 17 }, placar: { avisou: 0, acertou: 0, ruins: 0, n: 0 } };
  await P.s.put('pcCedo2', mod); const ls = ['tentando de novo o login', 'retry senha', 'outra aba, login', 'again password', 'lendo a tela'];
  const a = await manda(P, { texto: 'Leia o painel da loja de teste', tela: true }); let r; for (const l of ls.slice(0, 5)) r = await and(P, K1, a.id, l);
  let t = await tar(P, a.id); conf('112 em segredo: percebe, mas não interrompe', t.cedoAvisou && !r.cancelar && !t.trocouCedo, { c: t.cedoAvisou, r }); await res(P, K1, a.id, 'erro', 'Está deslogado, pede senha.');
  conf('112 placar conta acerto', (await P.s.get('pcCedo2')).placar.acertou === 1, (await P.s.get('pcCedo2')).placar);
  I.CEDO.AGIR = true; const b = await manda(P, { texto: 'Leia o painel da loja de teste dois', tela: true }); let c = false; for (const l of ls) c = (await and(P, K1, b.id, l)).cancelar || c;
  t = await tar(P, b.id); conf('112 ligada: manda parar e trocar de caminho uma vez', c && t.trocouCedo && /pare de insistir/.test(t.empurrar || ''), { c, e: t.empurrar }); I.CEDO.AGIR = false;
}
{ // ---- 31 e 43 de madrugada
  const P = await setup(); const F0 = I.TREINO;
  await P.s.put('fichas', { 'loja-teste': { nome: 'Loja Teste', apelidos: [], sinais: [], texto: 'x' } });
  const chave = (await import('../src/esteira.js')).chaveReceita('Google Ads', 'Loja Teste');
  for (let i = 0; i < 6; i++) { const a = await manda(P, { texto: 'Leia a pasta do lote ' + i, tela: false }); await res(P, K1, a.id, 'feita', 'Li a pasta ' + i); }
  await P.s.put('pcProblemas', [1, 2, 3, 4].map(i => ({ id: 'x' + i, pc: 'pc1', quando: Date.now() - 3600e3, tipo: 'desistiu', chave })));
  const probs = await P.problemas();
  const indo = async min => { off += min * 60e3; await poll(P, K1, { ids: [] }); await P.vigiar(Date.now()); return (await P.tarefas()).filter(t => t.interna); };
  let l = await indo(60); conf('43 de dia não treina', l.length === 0);
  off = 17.2 * 3600e3;   // 3h12 do outro dia
  const av0 = P.av.length; l = await indo(1); const s = l.find(t => t.interna === 'sonho');
  conf('31 às 3 h relê o dia (sem ferramentas, modelo leve)', !!s && /RELER O DIA. Não use nenhuma ferramenta/.test(s.texto) && s.peso === 'leve', l.map(t => t.interna)); 
  await res(P, K1, s.id, 'feita', 'LICAO: Loja Teste | Google Ads | a tabela de cidades fica em Insights e relatórios, não em Campanhas', { gasto: { custo_usd: 0.1 } });
  conf('31 lição guardada', ((await P.s.get('pcLicoes')) || []).length === 1); l = await indo(1); let tr = l.find(t => t.interna === 'treino');
  conf('43 depois treina no que mais falhou, só leitura', !!tr && /TREINO DE MADRUGADA, SÓ LEITURA/.test(tr.texto) && /PROIBIDO: salvar/.test(tr.texto) && tr.limite_min === 10, { l: l.map(t => t.interna), probs });
  if (tr) { await res(P, K1, tr.id, 'pergunta', 'Posso continuar?', { gasto: { custo_usd: 1.6 } }); l = await indo(1); l = await indo(5);
    conf('43 pergunta de treino nunca chega a ele; passou do teto: para', l.filter(t => t.interna === 'treino').length === 1 && !P.av.slice(av0).some(x => /Posso continuar|TREINO|RELER/.test(x.texto)) && (await tar(P, tr.id)).estado === 'feita', { n: l.map(t => t.interna), av: P.av.slice(av0) }); }
  // PC cai com treino na fila; de dia nada sobra e nada avisa
  off = 17.2 * 3600e3; const P3 = await setup(); await P3.s.put('fichas', { 'loja-teste': { nome: 'Loja Teste', apelidos: [], sinais: [], texto: 'x' } }); await P3.s.put('pcProblemas', [1, 2, 3, 4].map(i => ({ id: 'x' + i, pc: 'pc1', quando: Date.now() - 3600e3, tipo: 'desistiu', chave })));
  await P3.vigiar(Date.now()); await P3.vigiar(Date.now()); let t3 = (await P3.tarefas()).find(t => t.interna === 'treino'); conf('43 treino na fila (cenário)', !!t3); const n3 = P3.av.length;
  for (let i = 0; i < 40; i++) { off += 10 * 60e3; await P3.vigiar(Date.now()); }
  t3 = (await P3.tarefas()).find(t => t.interna === 'treino'); await poll(P3, K1, { ids: [] });
  conf('43 PC caiu: o treino não passa das 6 h, sai da fila do PC e não vira aviso', t3.estado === 'feita' && !(await poll(P3, K1, { ids: [] })).o.tarefas.some(x => x.id === t3.id && x.tipo === 'nova') && !P3.av.slice(n3).some(x => /TREINO|Mandar para|tarefa\(s\) esperando/i.test(x.texto + x.titulo)), { e: t3.estado, av: P3.av.slice(n3) });
  // tarefa dele chega no meio do treino
  off = 17.2 * 3600e3; const P4 = await setup(); await P4.s.put('fichas', { 'loja-teste': { nome: 'Loja Teste', apelidos: [], sinais: [], texto: 'x' } }); await P4.s.put('pcProblemas', [1, 2, 3, 4].map(i => ({ id: 'x' + i, pc: 'pc1', quando: Date.now() - 3600e3, tipo: 'desistiu', chave })));
  await P4.vigiar(Date.now()); await P4.vigiar(Date.now()); const t4 = (await P4.tarefas()).find(t => t.interna === 'treino'); await poll(P4, K1, { ids: [] }); if (t4) await and(P4, K1, t4.id, 'lendo');
  const dele = await T(P4, { texto: 'Leia o painel da loja de teste', pc: L, tela: true }); const f4 = (await poll(P4, K1, { ids: t4 ? [t4.id] : [] })).o.tarefas;
  conf('43 tarefa dele de tela chega: o treino para e a dele começa', t4 && (await tar(P4, t4.id)).estado === 'feita' && f4.some(x => x.tipo === 'cancelar' && x.id === t4.id) && f4.some(x => x.tipo === 'nova' && x.id === dele.id), f4);
  await res(P4, K1, t4.id, 'cancelada', 'Tarefa parada.'); conf('43 o fim atrasado do treino não avisa nem mexe na dele', (await tar(P4, dele.id)).estado !== 'cancelada' && !P4.av.some(x => /Tarefa parada/.test(x.texto)), P4.av);
  off = 17.2 * 3600e3;
  // sem espaço no disco
  const P2 = await setup(); for (let i = 0; i < 6; i++) { const a = await manda(P2, { texto: 'Leia a pasta do lote ' + i, tela: false }); await res(P2, K1, a.id, 'feita', 'Li a pasta ' + i); }
  await P2.s.put('pcDisco:pc1', { gb: 0.3, em: Date.now() }); await P2.vigiar(Date.now()); conf('43 PC sem espaço: não faz nada de madrugada', !(await P2.tarefas()).some(t => t.interna));
  await P2.s.put('pcDisco:pc1', { gb: 0.6, em: Date.now() }); await P2.vigiar(Date.now()); const so = (await P2.tarefas()).find(t => t.interna === 'sonho'); if (so) { await poll(P2, K1, { ids: [] }); await res(P2, K1, so.id, 'feita', 'nada'); } await P2.vigiar(Date.now()); conf('31 com 0,6 GB relê o dia, mas não treina', !!so && !(await P2.tarefas()).some(t => t.interna === 'treino')); off = 0;
}
{ // ---- painel e gasto
  const P = await setup(); const a = await manda(P, { texto: 'SÓ LEITURA. Olhe as fotos do cardápio na pasta certa', tela: false }); await res(P, K1, a.id, 'pergunta', Q_PASTA + '\nPALPITE: 1'); off += 11 * 60e3; await P.vigiar(Date.now());
  const h = await P.painel(); conf('painel mostra as ideias trabalhando', /Ideias trabalhando/.test(h) && /18 seguiu o palpite: 1x/.test(h));
  const g = await F(P, 'gasto_pc', {}); conf('gasto_pc traz o placar e o que aprendeu', Array.isArray(g.ideias) && g.ideias.length >= 1 && g.aprendi && Array.isArray(g.aprendi.caminhos), Object.keys(g)); off = 0;
}
console.log('\nIdeias: ' + ok + ' de ' + total + ' certos (' + Math.round(100 * ok / total) + '%)');
process.exit(ok === total ? 0 : 1);

// Bloqueio claro (24/12): "não consegui" por bloqueio não se insiste; por falta de esforço, insiste; entrega que deu certo
// não se refaz inteira. Servidor inteiro com armazenamento falso. Rodar: node servidor/teste/s1_bloqueio.teste.mjs
// Textos inventados: este repositório é público.
import * as M from '../src/pc.js';
import { IDEIAS } from '../src/ideias.js';
import { LISTA } from './s1_bloqueio.lista.mjs';
const B = await import('../src/bloqueio.js').catch(() => null);   // na base o arquivo não existe: a lista mede o "antes"
IDEIAS.ligado = false;
let off = 0; const real = Date.now; Date.now = () => real() + off;
const rst = globalThis.setTimeout; globalThis.setTimeout = (f, ms) => rst(f, Math.max(1, ms / 1000));
const sha256 = async s => Buffer.from(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(s))).toString('hex');
const U = { json: (o, st = 200) => ({ st, o }), sha256, iguais: (a, b) => a === b };
const req = (body, chave) => ({ url: 'https://teste.exemplo/x', json: async () => body, headers: { get: () => chave ? 'Bearer ' + chave : '' } });
const K = 'a'.repeat(40), K2 = 'b'.repeat(40), L = 'PC do Leonardo', G = 'PC Gabriela', S = 'sessao-12345678', H = 3600e3;
let total = 0, ok = 0;
const conf = (n, c, d) => { total++; if (c) ok++; else console.log('  ERRADO ' + n + '  ' + String(JSON.stringify(d)).slice(0, 900)); };
async function novo() {
  const m = new Map(), av = [];
  const s = { async get(k) { return structuredClone(m.get(k)); },
    async put(k, v) { if (typeof k === 'object') { for (const [a, b] of Object.entries(k)) m.set(a, structuredClone(b)); } else m.set(k, structuredClone(v)); },
    async delete(k) { (Array.isArray(k) ? k : [k]).forEach(x => m.delete(x)); } };
  const P = new M.ParteDoPC({ ctx: { storage: s }, avisarCelular: async (texto, titulo) => { av.push(titulo + '\n' + texto); } });
  P.av = av; P.st = s;
  for (const [k, nome, ap] of [[K, 'Leonardo', L], [K2, 'Gabriela', G]]) {
    const r = await P.rota(req({ chave: k, nome }), '/pc/registrar', U);
    await P.ferramenta('ligar_pc', { codigo: r.o.codigo, apelido: ap }, U);
  }
  await P.ferramenta('ficha_cliente', { cliente: 'Cliente A', texto: 'ficha de teste a' }, U);
  await P.ferramenta('ficha_cliente', { cliente: 'Cliente B', texto: 'ficha de teste b' }, U);
  P.poll = async (k = K) => (await P.rota(req({ versao: 'agente 1.13.8', nome: k === K ? 'Leonardo' : 'Gabriela', rodando: 0, livres: 9 }, k), '/pc/pedidos', U)).o.tarefas || [];
  P.T = a => P.ferramenta('tarefa_no_pc', { pc: L, tela: true, pc_confirmado: true, ...a }, U);
  P.ver = id => P.ferramenta('ver_tarefa_pc', { id, esperar: false, completo: true }, U);
  P.fim = (id, resposta, estado = 'feita', k = K) => P.rota(req({ id, estado, resposta, sessao: S }, k), '/pc/resultado', U);
  P.t = async id => (await P.tarefas()).find(x => x.id === id);
  await P.poll(); await P.poll(K2);
  return P;
}
// manda, responde e diz o que o servidor fez: 'tudo' (tente 2 caminhos e entregue de novo), 'item', 'confere' ou 'parou'
async function volta(c, x = {}) {
  const P = await novo();
  const a = await P.T({ texto: c.texto, tela: c.tela !== false, revisar: false, ...x });
  await P.poll();
  await P.fim(a.id, c.resposta, c.estado || 'feita');
  const item = (await P.poll()).find(i => i.id === a.id && i.tipo === 'continuar'), t = await P.t(a.id);
  const fez = !item ? 'parou' : /Só falta isto/.test(item.texto) ? 'item' : /tente mais 2 caminhos/.test(item.texto) ? 'tudo' : 'confere';
  return { P, a, t, item, fez };
}
// 1) a lista de 40
let erradas = 0, perdidas = 0, refez = 0;
for (const c of LISTA) {
  const { fez, t, item } = await volta(c);
  const certo = c.quer === 'para' || c.quer === 'nada' ? fez === 'parou' : fez === c.quer;
  if ((c.quer === 'para' || c.quer === 'nada') && fez !== 'parou') erradas++;
  if (c.quer === 'item' && fez !== 'item' && fez !== 'parou') { erradas++; refez++; }
  if ((c.quer === 'tudo' || c.quer === 'item') && fez === 'parou') perdidas++;
  conf('lista: ' + c.n + ' (quer ' + c.quer + ', fez ' + fez + ')', certo, { r: t.resposta, item: item && item.texto });
  if (B && c.quer === 'para') conf('1ª linha diz onde parou: ' + c.n, /^Parou em: .+, neste PC \(PC do Leonardo\)\. Quem resolve: .+\.\n/.test(t.resposta) && t.resposta.includes(c.resposta.slice(0, 60)), t.resposta);
  if (B && c.quer !== 'para') conf('sem 1ª linha de bloqueio: ' + c.n, !/^Parou em:/.test(t.resposta), t.resposta);
}
console.log('Lista de ' + LISTA.length + ': insistências erradas ' + erradas + ' (destas, ' + refez + ' refaziam a entrega inteira por um pedaço); insistências boas perdidas ' + perdidas);
if (!B) { console.log('Bloqueio (base): ' + ok + ' de ' + total + ' certos'); process.exit(1); }

// 2) memória por PC + site
const BAR = 'Não consegui abrir. O site bloqueou este PC ("Sorry, you have been blocked").';
const PED = 'Abra www.sistema-azul.com.br e leia o estoque';
{
  const P = await novo(), um = async (texto, r, x = {}, k = K) => { const a = await P.T({ texto, revisar: false, ...x }); const it = (await P.poll(k)).find(i => i.id === a.id); if (r) await P.fim(a.id, r, 'feita', k); return { a, it }; };
  await um(PED, BAR);
  let x = await um(PED + ' de hoje', null);
  conf('2 pedido igual sai com aviso, e sai', !!x.a.aviso_bloqueio && /sistema-azul\.com\.br/.test(x.a.aviso_bloqueio) && !!x.it && /AVISO \(só informação/.test(x.it.texto), x);
  conf('2 o aviso nunca ensina a contornar', !/outro (navegador|pc|caminho|ip|perfil|endereco)|vpn|proxy|anonim|limpe|apague/i.test(x.it.texto.split('AVISO (só informação')[1].split('\n')[0].replace(/não tente[^.]*\./i, '')), x.it.texto);
  await P.fim(x.a.id, BAR);
  x = await um('Veja no Sistema-Azul se entrou pedido', null);
  conf('2 pedido que só cita o nome do site também leva o aviso', !!x.a.aviso_bloqueio, x.a);
  await P.fim(x.a.id, 'Parou em: site barrou o acesso, em sistema-azul.com.br, neste PC. Quem resolve: o Leonardo.');
  conf('2 a IA já escreveu a linha: não duplica', ((await P.t(x.a.id)).resposta.match(/Parou em:/g) || []).length === 1, (await P.t(x.a.id)).resposta);
  x = await um('Abra www.portal-roxo.com.br e leia o aviso', 'Li o aviso: loja fechada.');
  conf('2 outro site: sem aviso', !x.a.aviso_bloqueio, x.a);
  x = await um('Pelo conector do sistema-azul.com.br, sem navegador, leia o estoque', null, { tela: false });
  conf('2 sem tela (conector): sem aviso', !x.a.aviso_bloqueio && !/AVISO \(só/.test(x.it.texto), x);
  await P.fim(x.a.id, 'Estoque: 12, 15 e 18.');
  x = await um(PED, null, { pc: G }, K2);
  conf('2 outro PC: sem aviso', !x.a.aviso_bloqueio, x.a);
  await P.fim(x.a.id, 'Estoque: 12 caixas, 15 potes, 18 kits.', 'feita', K2);
  x = await um(PED, 'Estoque: 12 caixas, 15 potes, 18 kits.');
  conf('2 sucesso sem tela ou em outro PC não apaga o aviso deste PC', !!x.a.aviso_bloqueio, x.a);
  x = await um(PED, 'Estoque: 12 caixas.');
  conf('2 entrou no site com sucesso: o aviso some', !x.a.aviso_bloqueio, x.a);
  await um(PED, BAR); off += 7 * H; await P.poll();
  x = await um(PED, 'Estoque: 12 caixas.');
  conf('2 passadas as horas: o aviso vence', !x.a.aviso_bloqueio, x.a);
}
{ // login, código e permissão são da conta: não vazam entre clientes. Site barrado e limite valem para o PC todo.
  const P = await novo(), um = async (texto, r, x = {}) => { const a = await P.T({ texto, revisar: false, ...x }); await P.poll(); if (r) await P.fim(a.id, r); return a; };
  await um('SÓ LEITURA. Leia as visitas no Clarity', 'Não consegui: o Clarity pediu um código de verificação por SMS e parei.', { cliente: 'Cliente A' });
  let a = await um('SÓ LEITURA. Leia as visitas no Clarity', 'Visitas: 120.', { cliente: 'Cliente B' });
  conf('2 código da conta de um cliente não avisa o outro', !a.aviso_bloqueio, a);
  a = await um('SÓ LEITURA. Leia as visitas no Clarity', null, { cliente: 'Cliente A' });
  conf('2 código do mesmo cliente avisa', /código/.test(a.aviso_bloqueio || ''), a);
}
{ // login: já existe o aviso_login; não sai aviso em dobro
  const P = await novo();
  let a = await P.T({ texto: 'Leia as visitas no Clarity', revisar: false }); await P.poll();
  await P.fim(a.id, 'Não consegui ler: o Clarity está deslogado e mostra a tela de login.');
  a = await P.T({ texto: 'Leia as visitas no Clarity', revisar: false });
  conf('2 login: um aviso só', !!a.aviso_login && !a.aviso_bloqueio, a);
}
// 3) pergunta: o texto da pergunta não muda (botões e regra das 24 h), o bloqueio vai em campo próprio
{
  const P = await novo(), a = await P.T({ texto: 'Abra a Meta e leia a localização', revisar: false }); await P.poll();
  const q = 'a Meta pede um código de confirmação, então parei sem mudar nada. Você digita? 1) Sim 2) Não';
  await P.fim(a.id, q, 'pergunta');
  const v = await P.ver(a.id);
  conf('3 pergunta intacta e parou_em à parte', v.estado === 'pergunta' && v.pergunta === q && /^Parou em: código/.test(v.parou_em || ''), v);
}
// 4) o pedaço que falta: a volta diz o que falta, não manda refazer e a entrega antiga não se perde
{
  const c = LISTA.find(x => /11 quadros/.test(x.n)), { P, a, item } = await volta(c);
  conf('4 a volta traz só o que falta', /Só falta isto/.test(item.texto) && /foto da caixinha/.test(item.texto) && !/quadro_1\.jpg/.test(item.texto) && /não refaça/i.test(item.texto), item.texto);
  await P.fim(a.id, 'Achei a foto da caixinha em Fotos.');
  const r = (await P.t(a.id)).resposta;
  conf('4 resposta curta não apaga a entrega', /quadro_1\.jpg/.test(r) && /quadro_5\.jpg/.test(r) && /Achei a foto/.test(r), r);
}
{ // bloqueio num item e outro item sem esforço: a volta manda não mexer no bloqueio
  const { item } = await volta(LISTA.find(x => /um site barrou, no outro/.test(x.n)));
  conf('4 item: não volta ao site que barrou', item && /foto na pasta/.test(item.texto) && !/You have been blocked/.test(item.texto) && /não contorne/i.test(item.texto), item && item.texto);
}
// 5) o que não pode mudar
{ const { t } = await volta({ texto: 'Leia o estoque em www.sistema-azul.com.br', resposta: 'Estoque: 12 caixas. O site avisou "Access denied" na aba de custos, que não era do pedido, e segui.' }); conf('5 entregou: sem linha de bloqueio', !/^Parou em/.test(t.resposta), t.resposta); }
{ const { t } = await volta({ texto: 'Veja a conta de anúncios na Meta', resposta: 'A conta de anúncios está bloqueada por falta de pagamento.' }); conf('5 conta de anúncios bloqueada é notícia, não site barrado', !/^Parou em/.test(t.resposta), t.resposta); }
{ const { fez } = await volta({ texto: 'Veja a conta na Meta', resposta: 'A página está bloqueada.' }); conf('5 "bloqueada" afirmado sem prova: confere como hoje', fez === 'confere', fez); }
// 5b) frases escritas DEPOIS do código, para não medir só o que ele já conhecia
{
  const N = 'tente. FIM';
  for (const [quer, texto, resposta] of [
    ['para','Veja o rastreio em www.entrega-x.com.br','Não abriu. Aparece "Attention Required! | Cloudflare" e "Why have I been blocked?".'],
    ['para','Leia os pedidos na Shopee','Parei: a Shopee pediu verificação com código por SMS. Não li nenhum pedido.'],
    ['para','Leia os pedidos na Loja Integrada','A Loja Integrada pediu login. Não li nada e fechei a aba.'],
    ['para','Leia o relatório no Google Ads','Não consegui ler o Google Ads: a conta deste Chrome não tem permissão para ver essa conta ("Você não tem permissão").'],
    ['para','Baixe o vídeo do link','O Drive mostra "Você precisa de acesso". Não baixei o vídeo.'],
    ['para','Gere a foto no ChatGPT','O ChatGPT travou no limite: "Você atingiu o limite do plano Plus para imagens". Não gerei a foto.'],
    ['para','Abra o painel','Não deu: apareceu "verifique que você é humano" e não passei.'],
    ['tudo','Ache a nota fiscal no e-mail','Não encontrei a nota fiscal na caixa de entrada.'],
    ['tudo','Ache o vídeo','O vídeo não existe na pasta 7.'],
    ['tudo','Exporte a lista na Shopee','Não consegui exportar, o botão está bloqueado (cinza).'],
    ['tudo','Leia as avaliações no Google','Não consegui ler as avaliações, a janela não abriu. A senha não foi pedida.'],
    ['tudo','Leia o saldo na Meta','Não consegui: deu erro 500.'],
    ['tudo','Ache o cliente no sistema','Não achei. O sistema tem limite de 50 resultados por página.'],
    ['tudo','Ache a conta na Meta','Não encontrei a conta. Uma das contas está desativada por permissão do dono.'],
    ['tudo','Ache o arquivo','Não achei o arquivo. Se pedir login no Drive, preciso do Leonardo.'],
    ['tudo','Abra o painel e leia','Não consegui ler. Entrei com o login salvo e a tela ficou branca.'],
    ['item','Mande 3 fotos e o vídeo','As 3 fotos foram enviadas.\n- a.jpg\n- b.jpg\n- c.jpg\nO vídeo não consegui enviar, o upload caiu.'],
    ['item','Leia as vendas e a cidade','Li as vendas: 12, 14 e 19.\n- seg 12\n- ter 14\n- qua 19\nCidade não apareceu e não consegui abrir o filtro.'],
    ['tudo','Leia as vendas','Li 1 linha.\nNão consegui o resto.'],
    ['para','Leia os cliques no Clarity','O Clarity caiu na tela de entrada e pede usuário e senha. Não li os cliques.'],
    ['para','Abra www.banco-de-fotos.com e baixe a foto','O site retornou 403 Forbidden e não deixou baixar. Não consegui a foto.'],
    ['para','Leia as conversas no WhatsApp Web','Não consegui ler: o WhatsApp Web mostra o QR code para conectar.'],
    ['para','Leia os pedidos na Shopee','Não consegui. A Shopee apresentou um captcha de arrastar a peça e parei.'],
    ['para','Baixe os dados no Google Analytics','Não consegui baixar. O Google respondeu "Sua cota diária foi excedida".'],
    ['para','Abra www.loja-lilas.com.br','Não consegui abrir: "Error 1015: You are being rate limited" do Cloudflare.'],
    ['para','Mova a pasta Obras','O Windows negou: "Você precisa de permissão para executar esta ação". Não movi a pasta.'],
    ['tudo','Leia o preço em www.loja-lilas.com.br','Não encontrei o preço. O produto está bloqueado para venda no site.'],
    ['tudo','Ache a foto','Não achei a foto. A pasta pede organização, tem 2 mil arquivos.'],
    ['tudo','Baixe a planilha','Não consegui baixar. O link abriu e o navegador bloqueou o pop-up.'],
    ['tudo','Leia o e-mail','Não encontrei o e-mail com o código de rastreio que ele pediu.'],
    ['tudo','Leia a senha do Wi-Fi? Não. Só diga a rede','Não consegui ver o nome da rede.'],
    ['tudo','Ache a conta','Não encontrei a conta. Estava logado no Google Ads certo.'],
    ['tudo','Ache o vídeo','Não achei o vídeo na pasta. Olhei em 2 pastas:\n1. Vídeos\n2. Prontos'],
    ['item','Leia os preços','Li os preços: 10, 12 e 14.\n- A 10\n- B 12\n- C 14\nO preço da loja D não consegui achar.'],
    ['para','Leia as vendas na Shopee','A Shopee deslogou este navegador. Não consegui ler as vendas.'],
    ['para','Leia as visitas no Clarity','Não consegui ler as visitas, porque o Clarity pede para entrar com uma conta.'],
    ['para','Abra www.loja-lilas.com.br','O acesso deste PC foi bloqueado pelo site. Não consegui abrir nenhuma página.'],
    ['para','Melhore a foto no ChatGPT','Não consegui: o ChatGPT só libera novas imagens amanhã às 2h, porque bateu o limite de imagens.'],
    ['para','Abra a pasta compartilhada','Não consegui abrir a pasta. O Drive diz "Acesso negado".'],
    ['para','Leia o painel da Meta','Não consegui ler: a Meta pediu confirmação de identidade com código no celular.'],
    ['para','Abra www.portal-roxo.com.br','Não consegui. O site pede para marcar "Não sou um robô" e não marquei.'],
    ['tudo','Ache o relatório no Drive','Não encontrei o relatório. Procurei só pelo nome.'],
    ['tudo','Abra a Shopee e veja a nota','Não consegui ver a nota: a página ficou carregando.'],
    ['tudo','Ache o vídeo','Não localizei o vídeo. A pasta Mel tem 40 arquivos.'],
    ['tudo','Leia a cidade','Não deu para ler a cidade. Fiz login normalmente antes.'],
    ['tudo','Mude o nome do anúncio','Não consegui salvar, o botão ficou cinza. O limite de letras do título é 30.'],
    ['tudo','Ache a campanha','Não achei a campanha. O filtro estava em "Bloqueadas".'],
    ['tudo','Baixe o áudio','Não foi possível baixar, a internet caiu.'],
    ['item','Edite 4 fotos e ache a logo','Salvei as 4 fotos.\n- 1.png\n- 2.png\n- 3.png\n- 4.png\nA logo eu não encontrei.']
  ]) {
    const t = { estado: 'feita', texto, resposta };
    const fez = B.parouNoBloqueio(t) ? 'para' : /Só falta isto/.test(B.textoInsistir(t, N, 'FIM')) ? 'item' : 'tudo';
    conf('5b quer ' + quer + ', fez ' + fez, fez === quer, resposta);
  }
}
// 5c) mudou de PC: o aviso falava do PC antigo e sai, o resto do texto fica
conf('5c tirarAviso', B.tirarAviso('\n\nFicha: x.\n\nAVISO (só informação, de 1): y. z.\n\nOutra linha.') === '\n\nFicha: x.\n\nOutra linha.' && B.tirarAviso(undefined) === undefined);
// 6) desligar
{
  B.BLOQUEIO.ligado = false;
  const { fez, t } = await volta(LISTA[0]);
  conf('6 desligado: insiste como antes, sem linha nem aviso', fez === 'tudo' && !/^Parou em/.test(t.resposta), t);
  B.BLOQUEIO.ligado = true;
  conf('6 está na lista de interruptores', M.nomeInterruptor('bloqueio.ligado') === 'BLOQUEIO.ligado');
}
console.log('Bloqueio claro: ' + ok + ' de ' + total + ' certos (' + Math.round(100 * ok / total) + '%)');
process.exit(ok === total ? 0 : 1);

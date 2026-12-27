// Testes dos 3 consertos de 22/12 (revisor uma vez, mais tempo, fim da fila à toa e da pergunta falsa), com
// armazenamento falso. Rodar: node servidor/teste/consertos.teste.mjs. Textos inventados: este repositório é público.
import * as M from '../src/pc.js';
import * as E from '../src/esteira.js';
import { REVISOR } from '../src/revisor.js';
import { IDEIAS } from '../src/ideias.js';
IDEIAS.ligado = false;
import { TIPO as T24 } from '../src/tipo.js';
import { TRAVA as TRAVA_VALOR } from '../src/trava.js'; TRAVA_VALOR.BARRA = false;   // 27/12: a trava do valor (vale desde 26/12 15h) tem teste próprio (trava.teste.mjs); aqui ela só avisa
if (!process.env.COM_TIPO) Object.assign(T24, { OBJETIVO: false, PESADA: false, FAIXA: false });   // 24/12: tem o arquivo dele (tipo.teste.mjs)
const { ParteDoPC } = M, C = E.CONSERTOS;
const rst = globalThis.setTimeout; globalThis.setTimeout = (f, ms) => rst(f, Math.max(1, ms / 1000));
const enc = new TextEncoder();
const sha256 = async s => Buffer.from(await crypto.subtle.digest('SHA-256', enc.encode(s))).toString('hex');
const U = { json: (o, st = 200) => ({ st, o }), sha256, iguais: (a, b) => a === b };
const req = (body, chave) => ({ url: 'https://teste.exemplo/x', json: async () => body, headers: { get: () => chave ? 'Bearer ' + chave : '' } });
const K = 'a'.repeat(40), L = 'PC do Leonardo', S = 'sessao-12345678';
let total = 0, ok = 0;
const conf = (n, c, d) => { total++; if (c) ok++; console.log((c ? '  CERTO  ' : '  ERRADO ') + n + (c ? '' : '  ' + JSON.stringify(d))); };
async function novo(abas = 0) {
  const m = new Map(), av = [];
  const s = {
    async get(k) { return structuredClone(m.get(k)); },
    async put(k, v) { if (typeof k === 'object') { for (const [a, b] of Object.entries(k)) m.set(a, structuredClone(b)); } else m.set(k, structuredClone(v)); },
    async delete(k) { (Array.isArray(k) ? k : [k]).forEach(x => m.delete(x)); }
  };
  const P = new ParteDoPC({ ctx: { storage: s }, avisarCelular: async (texto, titulo) => { av.push(titulo); } });
  P.av = av;
  const r = await P.rota(req({ chave: K, nome: 'Leonardo' }), '/pc/registrar', U);
  await P.ferramenta('ligar_pc', { codigo: r.o.codigo, apelido: L }, U);
  P.poll = async (c = {}) => (await P.rota(req({ abas, versao: 'agente 1.13.2', nome: 'Leonardo', rodando: 0, livres: 9, ...c }, K), '/pc/pedidos', U)).o.tarefas;
  P.T = a => P.ferramenta('tarefa_no_pc', { pc: L, ...a }, U);
  P.ver = id => P.ferramenta('ver_tarefa_pc', { id, esperar: false }, U);
  P.fim = (id, resposta, estado = 'feita', x = {}) => P.rota(req({ id, estado, resposta, sessao: S, ...x }, K), '/pc/resultado', U);
  P.t = async id => (await P.tarefas()).find(x => x.id === id);
  await P.poll();
  return P;
}
const cl = (texto, tela, x = {}) => E.classificar({ texto, tela, pasta: 'geral', ...x });

// 1) revisor uma vez
{
  const P = await novo();
  let a = await P.T({ texto: 'Escreva a legenda do post de Natal', tela: false });
  await P.poll(); await P.fim(a.id, 'Legenda: Feliz Natal #natal');
  let it = (await P.poll()).find(x => x.id === a.id);
  conf('1 manda revisar uma vez ("REVISÃO 1 de 1"), só erro de verdade', it && /REVISÃO 1 de 1/.test(it.texto) && /Aponte só erro de verdade/.test(it.texto) && /hashtag/.test(it.texto) && it.peso === 'leve', it);
  await P.fim(a.id, 'MELHORAR: tirar a hashtag');
  it = (await P.poll()).find(x => x.id === a.id);
  conf('1 achou erro: manda corrigir', it && /revisor pediu/.test(it.texto) && /hashtag/.test(it.texto), it);
  await P.fim(a.id, 'Legenda: Feliz Natal.');
  let v = await P.ver(a.id);
  conf('1 corrigiu: entrega na hora o texto corrigido, dizendo o que foi corrigido, sem 2ª conferida', v.estado === 'feita' && /^Legenda: Feliz Natal\./.test(v.resposta) && /conferi uma vez e corrigi: tirar a hashtag/.test(v.resposta) &&
    !(await P.poll()).some(x => x.id === a.id) && P.av.some(x => /tarefa pronta/.test(x)), v);
  a = await P.T({ texto: 'Escreva a legenda do post de Páscoa', tela: false });
  await P.poll(); await P.fim(a.id, 'Legenda boa'); await P.poll(); await P.fim(a.id, 'APROVADO');
  v = await P.ver(a.id);
  conf('1 aprovada de primeira: entrega', v.estado === 'feita' && /Revisão: aprovada\)/.test(v.resposta), v);
  a = await P.T({ texto: 'Escreva a legenda do post de Ano Novo', tela: false });
  await P.poll(); await P.fim(a.id, 'Legenda X'); await P.poll(); await P.fim(a.id, 'MELHORAR: preço errado'); await P.poll();
  await P.fim(a.id, 'Qual é o preço certo? 1) R$ 10 2) R$ 12', 'pergunta');
  v = await P.ver(a.id);
  conf('1 correção que precisa dele: a pergunta chega a ele', v.estado === 'pergunta' && /preço certo/.test(v.pergunta || v.resposta || ''), v);
  REVISOR.UMA_VEZ = false;
  a = await P.T({ texto: 'Escreva a legenda do post de Carnaval', tela: false });
  await P.poll(); await P.fim(a.id, 'Y'); await P.poll(); await P.fim(a.id, 'MELHORAR: x'); await P.poll(); await P.fim(a.id, 'Y2');
  it = (await P.poll()).find(x => x.id === a.id);
  conf('1 desligado: volta às 2 conferidas', it && /REVISÃO 2 de 2/.test(it.texto), it);
  REVISOR.UMA_VEZ = true;
}
// 2) tempo e tipo
const PASTA = 'C:\\Users\\fulano\\Documents\\Claude no PC\\';
const casos = [
  ['SÓ LEITURA no Google Ads: confira o gasto de hoje. Rode python ' + PASTA + 'roteiros\\ler.py', true, 'leitura', 20],
  ['No Google Ads, troque o lance. Salve o print em Documents\\Claude no PC\\respostas\\lance_22-12.png', true, 'tela', 20],
  ['Só leitura. Na pasta Documents\\Claude no PC\\respostas, leia o resumo_22-12.md e me diga o total', false, 'arquivos', 10],
  ['Leia "C:\\Users\\fulano\\Documents\\Claude no PC\\tarefas\\ab12\\dados.json" e conte as linhas', false, 'arquivos', 10],
  ['Rode %USERPROFILE%\\Documents\\Claude no PC\\ferramentas\\mudou.py e me mande a saída', false, 'arquivos', 10],
  ['Abra o site da loja e olhe o frete', true, 'leitura', 20],
  ['Copie as fotos para a pasta nova', false, 'arquivos', 10]
];
for (const [t, tela, tipo, lim] of casos) { const c = cl(t, tela); conf('2 ' + tipo + ' ' + lim + ' min: ' + t.slice(0, 60), c.tipo === tipo && c.limite_min === lim, c); }
for (const t of ['Limpe a memória RAM do PC', 'Reinicie o conector do PC', 'Atualize o Claude no PC', 'Libere espaço no disco e guarde a lista em Documents\\Claude no PC\\disco.md', 'Reinicie o agente do PC que fica em C:\\Users\\fulano\\Documents\\Claude no PC']) {
  const c = cl(t, false); conf('2 manutenção de verdade continua (5 min, sem o modelo caro): ' + t.slice(0, 50), c.tipo === 'manutencao' && c.limite_min === 5 && c.sem_opus, c);
}
{ // nas que eram "manutenção" só pelo caminho, nenhuma volta automática nova (insistir, conferir, print)
  const P = await novo(6);
  for (const [t, tela, resp] of [['Na pasta Documents\\Claude no PC\\respostas, veja se existe a planilha de clientes', false, 'Não consegui encontrar a planilha. Ela não existe.'],
    ['No site loja.com.br, troque o frete. Anote em Documents\\Claude no PC\\respostas\\f.md', true, 'Troquei o frete para R$ 9,90.']]) {
    const a = await P.T({ texto: t, tela }); await P.poll(); await P.fim(a.id, resp); const x = await P.t(a.id);
    conf('2 entrega de primeira, sem volta a mais: ' + t.slice(0, 40), x.estado === 'feita' && !x.voltasAuto && x.soCaminho === true, x);
  }
}
{ // crédito igual ao de antes nas que eram "manutenção" só pelo caminho
  let iguais = true; const dif = [];
  for (const [t, tela] of casos) for (const x of [{}, { peso: 'normal', pesoDado: true }, { peso: 'forte', pesoDado: true }]) {
    const n = cl(t, tela, x); C.CAMINHO = false; const a = cl(t, tela, x); C.CAMINHO = true;
    if (n.peso !== a.peso || n.sem_opus !== a.sem_opus) { iguais = false; dif.push([t.slice(0, 40), x, n, a]); }
  }
  conf('2 peso e modelo iguais aos de antes em todos os casos (não gasta mais crédito)', iguais, dif);
  const c = cl(casos[0][0], true, { peso: 'forte', pesoDado: true }); conf('2 forte continua podendo passar de 20 min só quando já podia', c.limite_min >= 20, c);
  C.NAVEGADOR_MIN = 0; C.ARQUIVOS_MIN = 0; conf('2 desligado (0): volta a 8, 15 e 2', cl('Abra o site e olhe o frete', true).limite_min === 8 && cl('Abra o site e troque o frete', true).limite_min === 15 && cl('Copie as fotos', false).limite_min === 2); C.NAVEGADOR_MIN = 20; C.ARQUIVOS_MIN = 10;
  const P = await novo(); const r = await P.T({ texto: 'No Google Ads, publique o anúncio. Print em Documents\\Claude no PC\\respostas\\x.png', tela: true, cliente: undefined });
  conf('2 o PC recebe 20 min e a revisão dessas segue como era (não liga sozinha)', (await P.t(r.id)).limite_min === 20 && !(await P.t(r.id)).revisar, await P.t(r.id));
}
// 3) fila à toa
const sn = t => E.soNavegador({ texto: t, tela: true, tipo: cl(t, true).tipo });
for (const t of ['Em aba nova do Chrome já aberto, sem mouse, leia os pedidos da Shopee', 'No Google Ads leia o gasto e salve o resultado no arquivo respostas\\gasto.md',
  'Abra o site da loja, sem usar o mouse nem teclado, e confira o frete', 'Leia os pedidos do TikTok com "C:\\Users\\fulano\\Documents\\Claude no PC\\roteiros\\ler.py"',
  'No Gerenciador de Anúncios confira o gasto; anote em Documents\\Claude no PC\\respostas\\meta_22-12.md']) conf('3 vai para as abas: ' + t.slice(0, 60), sn(t), cl(t, true));
for (const t of ['Abra o site e baixe o relatório', 'No site da loja, use o mouse para arrastar as fotos', 'Abra o site e anexe o arquivo da pasta Fotos', 'Edite o vídeo do site', 'Instale a extensão no Chrome',
  'Suba na loja a foto que está em C:\\Fotos\\a.png fazendo upload', 'Abra o programa do banco e o site', 'Salve no site o vídeo do arquivo novo']) conf('3 continua na tela: ' + t.slice(0, 60), !sn(t), t);
{
  const texto = n => 'SÓ LEITURA no site loja' + n + '.com.br: confira o frete. Salve em Documents\\Claude no PC\\respostas\\f' + n + '.md, sem mouse';
  E.ABAS.MAX = 6;   // como está em produção (ajustar_pc)
  const juntas = async () => { const P = await novo(6); for (let i = 1; i <= 5; i++) await P.T({ texto: texto(i), tela: true }); return (await P.poll()).length; };
  const depois = await juntas(); C.CAMINHO = C.FILA = false; const antes = await juntas(); C.CAMINHO = C.FILA = true;
  conf('3 cinco leituras em sites diferentes: antes 1 começava e 4 esperavam; agora as 5 começam juntas', antes === 1 && depois === 5, { antes, depois });
  const P = await novo(6); await P.T({ texto: 'No Google Ads, confira o gasto', tela: true }); await P.T({ texto: 'No Google Ads, confira os termos', tela: true });
  conf('3 mesmo site e cliente continua um de cada vez', (await P.poll()).length === 1);
}
{ // SEM_ABA por motivo só daquela tarefa não tira as abas do PC inteiro
  const caso = async motivo => {
    const P = await novo(6); const a = await P.T({ texto: 'No site lojaum.com.br, confira o frete', tela: true });
    await P.poll(); await P.fim(a.id, 'SEM_ABA: ' + motivo);
    const b = await P.T({ texto: 'No site lojadois.com.br, confira o frete', tela: true }); await P.poll();
    const c = await P.T({ texto: 'No site lojatres.com.br, confira o frete', tela: true }); await P.poll();
    return { a: !!(await P.t(a.id)).semAba && !(await P.t(a.id)).aba, outras: [(await P.t(b.id)).aba, (await P.t(c.id)).aba].filter(Boolean).length };
  };
  let r = await caso('o WhatsApp Web logado está no Edge. No modo abas só o Playwriter funciona, e ele só controla o Chrome');
  conf('3 login no Edge: só ela vai para a tela, as outras 2 seguem em abas', r.a && r.outras === 2, r);
  r = await caso('a extensão não conectou'); conf('3 extensão quebrada: o PC fica sem abas, como antes', r.a && r.outras === 0, r);
  C.FILA = false; r = await caso('o login está no Edge'); C.FILA = true; conf('3 desligado: 30 min sem abas para todas, como antes', r.a && r.outras === 0, r);
}
// 3b) pergunta falsa
const Q = 'O trabalho ainda estava rodando em segundo plano depois de 3 retomadas. Continuo esperando? 1) Sim 2) Não\nÚltimo texto: ';
for (const t of ['Não há nada rodando em segundo plano, e a tarefa já terminou.\nHoje a loja teve 2 pedidos, aguardando envio.', 'Não há comando em segundo plano para esperar, e a tarefa está concluída.', 'Não há nada rodando. Repito o relatório completo aqui, porque o painel guarda só a última mensagem.'])
  conf('3b pronta: ' + t.slice(0, 50), E.perguntaFalsa(Q + t) === t, E.perguntaFalsa(Q + t));
for (const t of ['A coleta ainda está rodando em segundo plano.', 'Vou aguardar o render terminar.', 'A tarefa não terminou: falta subir 3 fotos.', 'Nada pronto ainda.', '']) conf('3b na dúvida segue pergunta: ' + (t || '(vazio)'), E.perguntaFalsa(Q + t) === null, E.perguntaFalsa(Q + t));
conf('3b outra pergunta nunca é tocada', E.perguntaFalsa('Posso publicar? A tarefa está pronta. 1) Sim 2) Não') === null);
{
  const P = await novo(); const a = await P.T({ texto: 'Leia a planilha e me diga o total', tela: false }); await P.poll();
  await P.fim(a.id, Q + 'Não há nada rodando em segundo plano, e a tarefa já terminou. Total 5.', 'pergunta');
  const v = await P.ver(a.id);
  conf('3b agente antigo: chega como pronta, sem pergunta no celular', v.estado === 'feita' && /Total 5/.test(v.resposta) && !/Continuo esperando/.test(v.resposta) && !P.av.some(x => /ergunta/.test(x)), [v, P.av]);
  C.FALSA = false; const b = await P.T({ texto: 'Leia a planilha e me diga a média', tela: false }); await P.poll();
  await P.fim(b.id, Q + 'Não há nada rodando em segundo plano, e a tarefa já terminou.', 'pergunta');
  conf('3b desligado: pergunta como antes', (await P.ver(b.id)).estado === 'pergunta'); C.FALSA = true;
}
for (const t of ['1. Pedido A, R$ 10, aguardando envio\n2. Pedido B, aguardando pagamento', '| Total | Pagos | Aguardando |\n|---|---|---|\n| 5 | 4 | 1 |', '2 pedidos aguardando retirada na loja'])
  conf('3b situação do pedido não é espera: ' + t.slice(0, 40).replace(/\n/g, ' '), !E.pareceEsperando(t), t);
for (const t of ['O anúncio está em análise pelo Google.', 'Aguardando a análise da Meta terminar.', 'O vídeo ainda está processando no YouTube.', 'Aguardando o código por e-mail.'])
  conf('3b espera de fora de verdade continua valendo: ' + t, E.pareceEsperando(t), t);
// 23/12: tarefa parada pela memória do PC diz o motivo (não "falta ~1 min")
{
  const P = await novo(); const a = await P.T({ texto: 'Leia o arquivo de notas', tela: false }); await P.poll({ ram_pct: 91, rodando: 1 });
  let v = await P.ver(a.id); conf('memória: nos primeiros 45 s não fala nada', !v.esperando, v);
  const l = await P.tarefas(); l.find(x => x.id === a.id).criado -= 6 * 60e3; await P.gravarTarefas(l);
  v = await P.ver(a.id); conf('memória: diz que espera a memória, quanto e há quanto tempo', /memória do PC do Leonardo \(91% em uso, esperando há 6 min\)/.test(v.esperando || '') && !v.previsao, v);
  await P.poll({ ram_pct: 60 }); v = await P.ver(a.id); conf('memória: baixou, não fala mais', !v.esperando, v);
}
// 23/12: a que passou do tempo normal não diz mais "falta ~1 min"
{
  const P = await novo(); const a = await P.T({ texto: 'Leia o arquivo de notas', tela: false }); await P.poll();
  const poe = async (min, medio) => { const l = await P.tarefas(); const x = l.find(x => x.id === a.id); x.criado = x.comecou = Date.now() - min * 60e3; x.costumaMin = medio; await P.gravarTarefas(l); return (await P.ver(a.id)).previsao || ''; };
  let v = await poe(4, 9); conf('previsão: dentro do normal, diz quanto falta', /falta ~5 min/.test(v), v);
  v = await poe(10, 9); conf('previsão: 1 min depois do normal ainda diz falta ~1', /falta ~1 min/.test(v), v);
  v = await poe(14, 9); conf('previsão: passou do normal, diz há quanto tempo e que não dá para prever', /já tem 14 min, então não dá para prever/.test(v) && !/falta/.test(v), v);
  M.PASSOU.ligado = false; v = await poe(14, 9); conf('previsão desligado: como antes', /falta ~1 min/.test(v), v); M.PASSOU.ligado = true;
}
// 23/12: respostas curtas das ferramentas (o chat relê tudo a cada resposta)
{
  const P = await novo(); const longo = 'Preciso saber uma coisa. '.repeat(80);
  const ids = [];
  for (let i = 0; i < 4; i++) { const a = await P.T({ texto: 'Leia a nota ' + i + ' ' + 'detalhe '.repeat(40), tela: false }); ids.push(a.id); await P.poll(); await P.fim(a.id, longo + 'Qual? 1) A 2) B', 'pergunta'); }
  const f = await P.T({ texto: 'Leia a nota final', tela: false }); await P.poll(); await P.fim(f.id, 'Linha pronta. '.repeat(120));
  const l = await P.tarefas(); for (const x of l.filter(x => x.id === ids[0] || x.id === ids[1])) { x.atualizado -= 48 * 3600e3; if (x.pergDesde) x.pergDesde -= 48 * 3600e3; } await P.gravarTarefas(l);
  const F = (n, a = {}) => P.ferramenta(n, a, U), tam = o => JSON.stringify(o).length;
  const est = await F('estado_pc'), lis = await F('listar_tarefas_pc'), ver = await F('ver_tarefa_pc', { id: ids[3], esperar: false }), tudo = await F('listar_tarefas_pc', { completo: true });
  M.CURTAS.ligado = false; const est0 = await F('estado_pc'), lis0 = await F('listar_tarefas_pc'); M.CURTAS.ligado = true;
  conf('curtas: estado_pc e listar bem menores (' + tam(est0) + ' -> ' + tam(est) + ', ' + tam(lis0) + ' -> ' + tam(lis) + ' letras)', tam(est) < tam(est0) * 0.6 && tam(lis) < tam(lis0) * 0.6);
  conf('curtas: todas as perguntas continuam no estado_pc, com id e começo do texto', ids.every(i => est.tarefas_em_andamento.some(x => x.id === i && /Preciso saber/.test(x.pergunta))), est);
  conf('curtas: a pergunta inteira vem no ver_tarefa_pc e em perguntas_pc', /1\) A 2\) B/.test(ver.pergunta) && (await F('perguntas_pc')).perguntas.length === 4, ver);
  conf('curtas: a linha "esperando você" conta as 4 e nomeia as 2 de hoje', /^4 pergunta\(s\): /.test(lis.esperando_voce) && lis.esperando_voce.includes(ids[2]) && !lis.esperando_voce.includes(ids[0]) && /e mais 2 de mais de 24 h/.test(lis.esperando_voce), lis.esperando_voce);
  const g = await P.T({ texto: 'Leia a nota gigante. ' + 'passo '.repeat(500), tela: false }); await P.poll(); await P.fim(g.id, 'Pronto.');
  const v1 = await F('ver_tarefa_pc', { id: g.id, completo: true }), v2 = await F('ver_tarefa_pc', { id: g.id, completo: true, pedido: true });
  conf('curtas: ver completo não repete o pedido gigante, e pedido = true traz inteiro', v1.pedido.length < 1100 && v1.resposta === 'Pronto.' && v2.pedido.length > 2900, [v1.pedido.length, v2.pedido.length]);
  conf('curtas: listar com completo = true volta como antes', tudo.tarefas.find(x => x.id === f.id).resposta.length === 1500, tudo.tarefas[0]);
}
// 23/12: perguntas de dias atrás que não encerravam
{
  const velha = async (P, texto, pergunta, h, quando = Date.now()) => {
    const a = await P.T({ texto, tela: false }); await P.poll(); C.FALSA = false; await P.fim(a.id, pergunta, 'pergunta'); C.FALSA = true;
    const l = await P.tarefas(); const x = l.find(y => y.id === a.id); x.atualizado = quando - h * 3600e3; await P.gravarTarefas(l); return a.id;
  };
  const FIM = 'Não há nada rodando em segundo plano, e a tarefa já terminou.\nVendeu R$ 55,90 na campanha.';
  const P = await novo(); const a = await velha(P, 'Só leitura. Veja os pedidos da campanha', Q + FIM, 30);
  const b = await velha(P, 'Só leitura. Veja os pedidos', Q + 'A coleta ainda está rodando em segundo plano.', 5), c = await velha(P, 'Suba a campanha de R$ 50', 'Posso publicar? 1) Sim 2) Não', 40);
  const antes = (await P.t(a)).atualizado; P.av.length = 0;
  C.FALSA_ANTIGA = false; await E.vigiar(P); conf('3c desligado: a falsa antiga segue pergunta', (await P.t(a)).estado === 'pergunta'); C.FALSA_ANTIGA = true;
  P.av.length = 0; const f = await E.vigiar(P), v = await P.t(a);
  conf('3c a falsa antiga vira entrega, com o texto inteiro e a data de antes', v.estado === 'feita' && v.resposta === FIM && v.atualizado === antes && f.entregues.join() === a && !P.av.some(x => /55,90/.test(JSON.stringify(x))), [v, P.av]);
  conf('3c as de verdade continuam pergunta', (await P.t(b)).estado === 'pergunta' && (await P.t(c)).estado === 'pergunta');
  const T = Date.UTC(2026, 11, 24, 12), nl = (resposta, texto = 'SÓ LEITURA. Veja o saldo da campanha', q = T) => E.naoEncerra({ texto, resposta, atualizado: q });
  for (const r of ['Não consegui ler o saldo da campanha. O Chrome não está com a porta ligada. Quer abrir o Chrome ou criar o token?', 'não achei a conta da campanha "X". Para continuar, me diga o número da conta.', 'Não consegui chegar ao Business. 1. Ligar a extensão no perfil K 2. Usar outro navegador'])
    conf('3d só leitura que não conseguiu abrir pode encerrar: ' + r.slice(0, 40), nl(r) === false && nl(r, undefined, Date.UTC(2026, 11, 22)) === true);
  for (const r of ['Não consegui ler o saldo. Posso trocar o orçamento da campanha para R$ 50?', 'Vi a campanha ligada gastando R$ 80. Pauso?', 'Não consegui ver o público. Desativo o conjunto da campanha?', 'O gasto de R$ 300 está certo?', 'Não achei o criativo. Devo publicar outro anúncio?'])
    conf('3d oferece mexer: continua guardada: ' + r.slice(0, 40), nl(r) === true);
  conf('3d pedido que mexe continua guardado', nl('Não consegui trocar o pixel da campanha.', 'Troque o pixel da campanha, R$ 50') === true);
  E.VIGIA.LEITURA_FECHA = false; conf('3d desligado: guardada como antes', nl('Não consegui ler o saldo da campanha.') === true); E.VIGIA.LEITURA_FECHA = true;
}
// 23/12: resultado que saía da lista das 60 sumia
{
  const P = await novo(); const ids = [];
  const l = []; for (let i = 0; i < 70; i++) l.push({ id: 'velha' + i, pc: 'pc1', texto: 'Leia a nota ' + i, estado: i === 3 ? 'pergunta' : 'feita', resposta: 'Resultado ' + i + '. ' + 'x'.repeat(900), criado: Date.now() - 9e6, atualizado: Date.now() - 8e6, tela: false, extra: 'y'.repeat(500) });
  M.ARQUIVO.ligado = false; await P.gravarTarefas(structuredClone(l)); conf('arquivo desligado: some como antes', !!(await P.ver('velha0')).erro);
  M.ARQUIVO.ligado = true; await P.gravarTarefas(structuredClone(l));
  const v = await P.ferramenta('ver_tarefa_pc', { id: 'velha0', completo: true }, U);
  conf('arquivo: o que saiu da lista é achado pelo id, com o resultado inteiro', /^Resultado 0\./.test(v.resposta) && v.resposta.length > 900 && v.estado === 'feita' && /7 dias/.test(v.guardada), v);
  conf('arquivo: a lista segue com 60 e a pergunta aberta não sai', (await P.tarefas()).length === 61 && (await P.tarefas()).some(x => x.id === 'velha3') && !(await P.s.get('pcArq:velha3')));
  conf('arquivo: id inventado continua não achado', !!(await P.ver('naoexiste')).erro);
  await P.arquivar([{ id: 'nova', estado: 'feita', resposta: 'ok', texto: 'a' }], Date.now() + 8 * 864e5);
  conf('arquivo: passou de 7 dias, sai', !(await P.s.get('pcArq:velha0')) && !!(await P.s.get('pcArq:nova')) && (await P.s.get('pcArq')).length === 1);
  const put = P.s.put; P.s.put = async (k, x) => { if (String(k).startsWith('pcArq')) throw new Error('cheio'); return put(k, x); };
  await P.gravarTarefas(structuredClone(l)); conf('arquivo: se guardar falhar, a lista continua funcionando', (await P.tarefas()).length === 61); P.s.put = put;
}
// 23/12: o "deslogado" caía no lugar que o pedido citava, e não no que pediu login
{
  const ch = E.chaveDoDeslogado, P = await novo();
  conf('login: a frase fala de outro lugar: marca o outro', ch('Parei. A Loja Integrada pediu login. A foto do Drive está pronta.', 'google-drive', '') === 'loja-integrada');
  conf('login: com cliente, a chave leva o cliente', ch('Não consegui: a Loja Integrada está deslogada.', 'google-drive:cliente-x', 'Cliente X') === 'loja-integrada:cliente-x');
  conf('login: a frase fala do lugar do pedido: marca ele', ch('Não consegui, o Google Drive pediu login.', 'google-drive', '') === 'google-drive');
  conf('login: a frase não diz lugar: fica como antes', ch('Não consegui abrir, pediu login.', 'google-drive', '') === 'google-drive');
  conf('login: fala dos dois: fica no do pedido', ch('Google Ads e Shopee pediram login: pediu login no Google Ads e na Shopee.', 'shopee', '') === 'shopee');
  conf('login: dois outros lugares: não marca nada', ch('A Shopee está deslogada. O Canva está deslogado.', 'google-drive', '') === null);
  conf('login: site pelo endereço', ch('O loja.com.br pediu login, igual à Shopee.', 'site:loja.com.br', '') === 'site:loja.com.br');
  const t = { id: 'a1', pc: 'pc1', tela: true, texto: 'Pegue a foto no Google Drive e ponha no site', estado: 'pergunta', resposta: 'Parei: a Loja Integrada está deslogada e precisa do Leonardo para entrar.' };
  await P.anotarLogin('pc1', t); const l = await P.logins();
  conf('login: guardado no lugar certo e o Drive fica limpo', l['pc1|loja-integrada']?.estado === 'deslogado' && !l['pc1|google-drive'], l);
  E.LOGIN_LUGAR.ligado = false; conf('login desligado: como antes', ch('A Loja Integrada pediu login.', 'google-drive', '') === 'google-drive'); E.LOGIN_LUGAR.ligado = true;
}
// 23/12: a conferência automática não apaga a primeira resposta, e só confere uma vez
{
  const A = 'Li o registro.\n1) O programa abriu às 03:38 e teve 0 erros.\n2) Memória em 92%, com 1,9 GB livres; Chrome 8,73 GB.\n3) Não encontrei o arquivo confirmado.txt.';
  const f = E.semPerder;
  conf('não perde: resposta nova sem os números leva a de antes embaixo', f(A, 'Conferi de 2 jeitos: o arquivo não existe.').includes(E.TITULO_ANTES + '\n' + A));
  conf('não perde: a nova vem primeiro', f(A, 'Conferi de 2 jeitos: o arquivo não existe.').startsWith('Conferi de 2 jeitos'));
  conf('não perde: a nova trouxe tudo: vai só ela', f(A, A.replace('Não encontrei', 'Conferi de 2 jeitos: não existe')) === A.replace('Não encontrei', 'Conferi de 2 jeitos: não existe'));
  conf('não perde: resposta curta sem número não repete', f('Não achei o arquivo.', 'Achei em outra pasta.') === 'Achei em outra pasta.');
  conf('não perde: TEMPOS e COMO FIZ não contam como número da resposta', f('Não achei.\nTEMPOS: 10 s; 20 s; 35 s; 40 s', 'Achei em outra pasta.') === 'Achei em outra pasta.');
  const vai = async P => { const a = await P.T({ texto: 'Leia o registro do programa e a memória', tela: false }); await P.poll(); await P.fim(a.id, A); await P.poll(); await P.fim(a.id, 'Conferi também em outra pasta: não encontrei o confirmado.txt, ele não existe.'); return a.id; };
  let P = await novo(); let id = await vai(P); let t = (await P.tarefas()).find(x => x.id === id);
  conf('uma conferida: entrega depois da primeira, com a resposta inteira', t.estado === 'feita' && t.voltasAuto === 1 && t.resposta.includes('Chrome 8,73 GB') && t.resposta.startsWith('Conferi também'), t);
  C.UMA_CONFERIDA = false; C.NAO_PERDE = false;
  P = await novo(); id = await vai(P); t = (await P.tarefas()).find(x => x.id === id);
  conf('desligado: como antes (manda tentar de novo e perde a resposta)', t.estado !== 'feita' || !t.resposta.includes('Chrome'), t);
  C.UMA_CONFERIDA = true; C.NAO_PERDE = true;
}
console.log('\n3 consertos: ' + ok + ' de ' + total + ' certos (' + Math.round(ok / total * 100) + '%)');
process.exit(ok === total ? 0 : 1);

// "Em análise" dentro de relatório é a resposta, não espera (situacao.js). Rodar: node servidor/teste/situacao.teste.mjs
// Caminho inteiro (tarefa, resultado, volta, aviso) com armazenamento falso. Textos inventados: este repositório é público.
import * as M from '../src/pc.js';
import { VOLTAS } from '../src/voltas.js';
import { esperaDeFora, oqueEspera, pedidoSoDeLeitura } from '../src/situacao.js';
import { pareceEsperando } from '../src/esteira.js';
import { IDEIAS } from '../src/ideias.js';
import { TRAVA as TRAVA_VALOR } from '../src/trava.js'; TRAVA_VALOR.BARRA = false;   // 27/12: a trava do valor (vale desde 26/12 15h) tem teste próprio (trava.teste.mjs); aqui ela só avisa
IDEIAS.ligado = false;
const rst = globalThis.setTimeout; globalThis.setTimeout = (f, ms) => rst(f, Math.max(1, ms / 1000));
const enc = new TextEncoder();
const sha256 = async s => Buffer.from(await crypto.subtle.digest('SHA-256', enc.encode(s))).toString('hex');
const U = { json: (o, st = 200) => ({ st, o }), sha256, iguais: (a, b) => a === b };
const req = (body, chave) => ({ url: 'https://teste.exemplo/x', json: async () => body, headers: { get: () => chave ? 'Bearer ' + chave : '' } });
const K = 'a'.repeat(40), L = 'PC do Leonardo', S = 'sessao-12345678';
let total = 0, ok = 0;
const conf = (n, c, d) => { total++; if (c) ok++; else console.log('  ERRADO ' + n + (d === undefined ? '' : '  ' + JSON.stringify(d).slice(0, 300))); };
async function novo() {
  const m = new Map(), av = [];
  const s = { async get(k) { return structuredClone(m.get(k)); },
    async put(k, v) { if (typeof k === 'object') { for (const [a, b] of Object.entries(k)) m.set(a, structuredClone(b)); } else m.set(k, structuredClone(v)); },
    async delete(k) { (Array.isArray(k) ? k : [k]).forEach(x => m.delete(x)); } };
  const P = new M.ParteDoPC({ ctx: { storage: s }, avisarCelular: async (texto, titulo) => { av.push(titulo); } });
  P.av = av;
  const r = await P.rota(req({ chave: K, nome: 'Leonardo' }), '/pc/registrar', U);
  await P.ferramenta('ligar_pc', { codigo: r.o.codigo, apelido: L }, U);
  P.poll = async () => (await P.rota(req({ versao: 'agente 1.16.0', nome: 'Leonardo', rodando: 0, livres: 9 }, K), '/pc/pedidos', U)).o.tarefas;
  P.fim = (id, resposta) => P.rota(req({ id, estado: 'feita', resposta, sessao: S }, K), '/pc/resultado', U);
  P.t = async id => (await P.tarefas()).find(x => x.id === id);
  await P.poll();
  return P;
}
// Manda o pedido, o PC responde sempre igual; conta as idas a mais por "esperando" e os avisos.
async function rodar(texto, resposta) {
  const P = await novo();
  const a = await P.ferramenta('tarefa_no_pc', { pc: L, texto, tela: true, revisar: false, sem_insistir: true, sem_conferir: true, sem_print: true }, U);
  if (!a.id) return { erro: a };
  await P.poll(); await P.fim(a.id, resposta);
  let voltas = 0, agora = Date.now();
  while (((await P.t(a.id)).voltar || {}).em && voltas < 6) { agora += 31 * 60e3; if (!(await P.voltarAgora(agora)).length) break; await P.poll(); await P.fim(a.id, resposta); voltas++; }
  return { voltas, avisos: P.av.filter(x => / — /.test(x)).length };
}

// A situação É a resposta: não volta (na base, cada um destes voltava).
const LIDO = [
  ['Só leitura: veja no Meta como estão os anúncios da loja hoje', '5 anúncios: 4 ativos e 1 em análise. Gasto de hoje: R$ 32,10, 41 cliques, 2 vendas.'],
  ['SÓ LEITURA no Google Ads da loja: gasto, cliques e situação de cada anúncio. Uma tentativa cada, senão "não li".', 'Li às 12h10.\n- Kit azul: ativo, R$ 19,50\n- Kit verde: em análise, R$ 0,00\n- Cidade: não li (a aba não abriu)'],
  ['Só leitura. Liste os pedidos de hoje da loja com a situação de cada um', '| Pedido | Situação | Valor |\n| 1001 | pago | R$ 50,00 |\n| 1002 | aguardando Pix | R$ 81,75 |'],
  ['Confira os pedidos do site de hoje', '7 pedidos do site: 5 pagos, 1 aguardando Pix de R$ 81,75, 1 cancelado.'],
  ['Só leitura: quantos vídeos do canal estão no ar?', 'São 12 vídeos no ar e 1 vídeo ainda processando no YouTube.'],
  ['Veja quanto gastou cada campanha ontem', 'Campanha Rotas R$ 30,00. Campanha Pesquisa R$ 48,10. A campanha Natal está em análise e não gastou.'],
  ['Só leitura, não mexa em nada: situação dos produtos na loja virtual', '4 produtos ativos, 2 produtos em análise, 1 recusado (foto).'],
  ['SOMENTE LEITURA: relatório dos anúncios de ontem, por estado', 'SP R$ 12,00, MG R$ 9,00. Anúncio "Cesta" segue aguardando aprovação da Meta.'],
  ['Só leitura: palavras da campanha de Pesquisa e o estado de cada uma', '14 palavras ativas e 3 em análise.'],
  ['Relatório de vendas de hoje, só leitura', 'Vendas: R$ 700,00 em 5 pedidos. 1 pedido com pagamento em análise (R$ 110,00), fora do total.'],
  ['Só leitura: saldo e repasses da conta da loja', 'Saldo R$ 310,00. 2 repasses processando, R$ 95,00.'],
  ['Consulte a situação da verificação da conta de anúncios, só olhar', 'A conta está ativa; a verificação da empresa está em análise desde 20/12.'],
  ['Leia o Perfil da empresa no Google: horário, telefone e fotos', 'Horário 8h às 18h. Telefone certo. 6 fotos no ar e 2 fotos em análise.'],
  ['Só leitura: devoluções abertas na loja', '- Devolução 77: em análise\n- Devolução 78: aprovada'],
  ['SÓ LEITURA. Não altere, publique nem pause nada. Anúncios de hoje: gasto e situação.', '3 anúncios: 2 ativos, 1 em análise. Gasto R$ 21,00.'],
  ['Só leitura: pedidos do marketplace. Responda em uma tabela e salve em respostas\\pedidos.md', '| Pedido | Estado |\n| 55 | em análise |\n| 56 | enviado |'],
  ['Checar criativos no ar da campanha de Natal (só leitura)', 'Criativo 1: no ar. Criativo 2: em análise. Criativo 3: no ar.'],
  ['Só ler: quantas avaliações novas a loja tem', '3 avaliações novas: 2 publicadas, 1 em análise.'],
  ['Só leitura: resultado do anúncio do Kit 3', 'Gasto R$ 25,00, 15 cliques, 2 compras. O outro anúncio do conjunto está em análise.\n\nCOMO FIZ: abri o Gerenciador e filtrei hoje.'],
  ['Listar os pedidos em aberto, só leitura', '4 pedidos: 3 em separação e 1 aguardando.'],
  ['Só leitura: como está o saque da loja', 'Saque de R$ 200,00: ainda em processamento, previsão 27/12.'],
  ['Só leitura: campanhas da loja em 23/12, com gasto e situação', 'Rotas: ativa, R$ 9,50.\nPesquisa: ativa, R$ 41,00.\nVarejo Natal: em análise, R$ 0,00.\nTotal: R$ 50,50.'],
];
// Espera de verdade: continua voltando para conferir, igual à base.
const ESPERA = [
  ['Crie o anúncio novo da loja no Meta com o vídeo da pasta', 'Criei o anúncio, R$ 30,00 por dia. Falta só a análise do Meta: em análise.'],
  ['Publique o post e confira se entrou no perfil', 'Post enviado. O vídeo ainda está processando.'],
  ['Suba o vídeo novo na campanha de vendas', 'Vídeo enviado e anúncio publicado. Aguardando a análise do anúncio.'],
  ['Troque a descrição do Perfil no Google', 'Descrição nova enviada (em análise).'],
  ['Envie as 6 fotos para o Perfil da loja', '4 fotos no ar e 2 em análise.'],
  ['Ligue a campanha de Natal', 'Campanha ligada. O anúncio está em análise.'],
  ['Originais SÓ LEITURA; publique o vídeo da pasta no canal', 'O vídeo está processando no YouTube.'],
  ['Só leitura: me avise quando o anúncio for aprovado', 'O anúncio está em análise.'],
  ['Só leitura: veja se o anúncio já foi aprovado', 'O anúncio continua em análise pela Meta.'],
  ['Só leitura: confira se a análise do anúncio terminou', '1 anúncio em análise.'],
  ['Só leitura: acompanhe o anúncio até ficar no ar', 'O anúncio está em análise.'],
  ['Só leitura: baixe o relatório de pedidos', 'A exportação do relatório está processando.'],
  ['Só leitura: gasto dos anúncios de hoje', 'A página dos anúncios ainda está carregando.'],
  ['Só leitura: gasto dos anúncios de hoje', '4 ativos e 1 em análise. A página de cidades ainda está carregando.'],
  ['Só leitura: views do vídeo novo', 'O vídeo ainda está processando, os números não apareceram.'],
  ['Só leitura: views do vídeo novo', 'O vídeo ainda está processando no YouTube. Por isso ainda não deu para ver as views.'],
  ['Só leitura: pedidos de hoje', 'Entrei na loja. Aguardando o código por e-mail.'],
  ['Relatório de vendas do mês', 'Os dados dos pedidos ainda estão processando.'],
  ['Só leitura: anúncios da loja', '1 anúncio em análise. Volto a conferir depois.'],
  ['Só leitura: anúncios da loja', 'Pausei o antigo e enviei o novo: 1 anúncio em análise.'],
  ['Só leitura: resultado do teste do site', 'Relatório: processando.'],
  ['Só leitura no Meta. Mudanças permitidas (só estas): trocar o texto do anúncio 1', 'Anúncio 1: em análise.'],
  ['Veja os anúncios e reenvie o que foi recusado', '3 anúncios ativos e 1 em análise.'],
  ['Confira o Perfil da loja e coloque a foto nova', 'Perfil certo. 1 foto em análise.'],
  ['Só leitura: veja a planilha de pedidos', 'Upload em andamento, a planilha abre quando terminar.'],
];
// Ataque escrito depois do código (1ª rodada: 15 de 26 esperas passavam; o código mudou por causa delas).
LIDO.push(
  ['Só leitura: anúncios de hoje por conta. Conta 1 e conta 2 separadas.','Conta 1: 3 ativos. Conta 2: 1 em análise.'],
  ['Só leitura. Leia o Meta da loja: gasto, resultado e estado de cada um','Conjunto Minas (em análise), R$ 0,00. Conjunto SP, R$ 12,00.'],
  ['Só leitura no TikTok: quais produtos estão à venda, em rascunho, em análise ou recusados (só a contagem)?','À venda 12, rascunho 3, em análise 2, recusados 1.'],
  ['SÓ LEITURA. Abra o Gerenciador, veja anúncios de ontem e volte com uma tabela.','Kit 3 | ativo | R$ 10\nKit 4 | em análise | R$ 0'],
  ['Só leitura: campanhas ativas e pausadas da conta','5 campanhas ativas, 2 pausadas, 1 em análise.'],
  ['Só leitura: vendas de hoje do balcão, sem abrir outra conta','R$ 300,00 em 4 vendas, 1 com pagamento em análise.'],
);
ESPERA.push(
  ['Só leitura: teste do carrinho da loja','Fiz um pedido de teste. Pagamento em análise.'],
  ['Confira o site e conserte o que estiver errado','2 produtos em análise.'],
  ['Só leitura no painel; resubmeta o produto recusado','Produto reenviado: em análise.'],
  ['Só leitura: anúncio novo','Anúncio reenviado para revisão, em análise.'],
  ['Recarregue os produtos e confira','3 produtos processando.'],
  ['Confira os vídeos da pasta e gere as transcrições','1 vídeo processando.'],
  ['Veja o vídeo e tire os quadros','O vídeo ainda está processando.'],
  ['Só leitura: transcreva o vídeo da pasta','O vídeo está processando.'],
  ['Só leitura: resuma o vídeo novo','O vídeo está processando no programa.'],
  ['Só leitura: conte os produtos da planilha','1 produto processando, os outros contados.'],
  ['Só leitura: conferir os pedidos no sistema','Pedidos ainda processando.'],
  ['Só leitura: qual o custo do anúncio?','O anúncio está em análise. Os números dele não apareceram.'],
  ['Só leitura: qual o custo do anúncio?','O anúncio está em análise; leio de novo mais tarde.'],
  ['Confirme a entrega do anúncio que mandei ontem','O anúncio está em análise.'],
  ['Finalize a campanha e confira','1 anúncio em análise.'],
  ['Conclua o cadastro do produto e confira','1 produto em análise.'],
  ['Verifique a conta e valide o domínio','Conta em análise.'],
  ['Só leitura: relatório da campanha','Campanha processando o relatório.'],
  ['Continue a tarefa 1a2b3c4d e confira o anúncio','Anúncio em análise.'],
  ['Confira o anúncio e recorra da reprovação','Anúncio em análise.'],
  ['Confira o anúncio, copie para a conta 2','Anúncio em análise.'],
  ['Confira o Perfil e tire a foto velha','1 foto em análise.'],
  ['Verifique o anúncio e tente de novo se foi recusado','1 anúncio em análise.'],
  ['Confira e deixe o anúncio no ar','1 anúncio em análise.'],
  ['Confira e resolva o anúncio recusado','1 anúncio em análise.'],
  ['Confira os produtos e preencha o que faltar','1 produto em análise.'],
);
// 2ª rodada (5 de 22 passavam).
LIDO.push(
  ['Só leitura: gasto de hoje do Google Ads, cliques e cidade de onde vieram. Não mude nada.','Gasto R$ 19,50, 14 cliques, Serra Alta 9, Serra Baixa 5. 1 anúncio em análise.'],
  ['Só leitura. Uma tentativa cada, senão "não li". Meta conta 1: gasto, compras, regiões','Gasto R$ 25,00; compras 2; regiões: não li. Kit 5: em análise.'],
  ['Confira os anúncios da loja: gasto, cliques e situação de cada um','Kit 1: ativo, R$ 5,00, 3 cliques. Kit 2: em análise.'],
  ['Só leitura: pedidos de hoje da loja, número, valor e situação','1001 R$ 50,00 pago; 1002 R$ 90,00 aguardando Pix; 1003 R$ 20,00 cancelado.'],
  ['Só leitura no Perfil do Google: publicações e fotos','5 publicações no ar, 1 publicação em análise, 30 fotos.'],
  ['Quantos anúncios estão ativos hoje?','São 4 anúncios ativos e 1 em análise.'],
  ['Só leitura: contagem de produtos por situação','Ativos: 40. Em análise: 3. Pausados: 2.'],
  ['Só leitura: status das campanhas em tabela','| Campanha | Status |\n|---|---|\n| Rotas | Ativa |\n| Pesquisa | Em análise |'],
);
ESPERA.push(
  ['Só leitura: anúncios da loja. Se algum foi recusado, corrija e mande de novo','1 anúncio em análise.'],
  ['Só leitura no começo; quando eu disser, ligue a campanha','Campanha em análise.'],
  ['Só leitura: veja o pedido 1001 e me diga assim que cair','Pedido 1001: aguardando Pix.'],
  ['Só leitura: o pagamento do pedido 1001 caiu?','Pedido 1001: aguardando Pix, tento de novo depois.'],
  ['Aumente o texto do anúncio e verifique','1 anúncio em análise.'],
  ['Verifique o anúncio e desligue o antigo','1 anúncio em análise.'],
  ['Confira a loja, encerre a promoção vencida','2 produtos em análise.'],
  ['Confira os anúncios. Encerre o vencido.','1 anúncio em análise.'],
  ['Só leitura fora da pasta; suba as fotos do perfil','3 fotos em análise.'],
  ['Relatório de anúncios e boost no post','1 post em análise.'],
  ['Só leitura: anúncios','Tive de recriar o anúncio: em análise.'],
  ['Só leitura: anúncios','Reiniciei a campanha. 1 anúncio em análise.'],
  ['Só leitura: anúncios','1 anúncio em análise. Resto ainda sem ler, a aba travou.'],
  ['Só leitura: anúncios','Anúncio 1 ativo. O carregamento dos demais está processando.'],
  ['Só leitura: anúncios','Li metade. 1 anúncio em análise, os outros abrem em alguns minutos.'],
  ['Só leitura: anúncios da conta','A conta pediu verificação e está em análise, não consigo entrar.'],
  ['Só leitura: anúncios da conta','Não entrei: a conta está em análise de segurança.'],
  ['Coloque no ar o anúncio do kit','Kit no ar, em análise.'],
  ['Cadastre o produto novo e liste os que estão no ar','Produto cadastrado. 1 produto em análise.'],
  ['Faça a verificação da conta','Documento enviado; verificação em análise.'],
  ['Peça o repasse da loja e mostre o saldo','Repasse em análise.'],
  ['Só leitura: peça a revisão do anúncio recusado','Anúncio em análise.'],
);
// 3ª rodada (6 de 14 passavam: daí a lista do que se conhece, em vez da lista do que se proíbe).
LIDO.push(
  ['Só leitura: veja os 3 anúncios do Kit e o gasto de cada um','Kit A R$ 4,00 ativo; Kit B R$ 0,00 em análise; Kit C R$ 9,10 ativo.'],
  ['Só leitura. Loja do marketplace: pedidos de hoje e situação','Hoje: 2 pedidos (R$ 50,00 cada). Um pago, outro pedido em análise.'],
  ['Olhe o gerenciador e diga quantos anúncios estão no ar','3 anúncios no ar, 1 anúncio em análise.'],
);
ESPERA.push(
  ['Só leitura no estoque; anuncie o produto 5','Produto 5 em análise.'],
  ['Verifique o produto e reabasteça o estoque','1 produto em análise.'],
  ['Confira o anúncio. Tá recusado? Conserta','1 anúncio em análise.'],
  ['Quantos anúncios faltam? Suba os que faltam','2 anúncios em análise.'],
  ['Só leitura: anúncios','Kit 1 ativo, Kit 2 em análise. Os outros 3 ainda vou abrir.'],
  ['Só leitura: anúncios','Anúncio em análise e o gasto dele aparece depois.'],
  ['Só leitura: vídeos do canal','2 vídeos em análise. Aguardando o restante da lista.'],
  ['Só leitura: anúncios da loja','Cliquei sem querer em Publicar: anúncio em análise.'],
  ['Só leitura: anúncios da loja','O anúncio foi publicado por engano e está em análise.'],
  ['Confira a conta e registre o domínio','Conta em análise.'],
  ['Olhe o Perfil e insira a foto','1 foto em análise.'],
  ['Só leitura: insira a foto do Perfil','1 foto em análise.'],
  ['Leia a planilha e lance os pedidos no sistema','3 pedidos em análise.'],
  ['Só leitura: o que falta para a conta ser liberada; quando liberarem, me fala','Conta em análise.'],
);
// 4ª rodada (6 de 13 passavam: a resposta também passou a valer só pelo que se conhece).
LIDO.push(
  ['SÓ LEITURA, no Chrome já aberto. Meta conta 1: gasto, cliques, compras e situação de cada anúncio de hoje. Não clique em Publicar nem mude nada. Volte com uma tabela e a hora.','Li às 16h01. Kit 3: R$ 25,00, 15 cliques, 2 compras, ativo. Kit 4: R$ 0,00, em análise.'],
  ['Só leitura. Google Ads: gasto de hoje por campanha, cidades dos cliques. Uma tentativa cada, senão "não li". Pare em 7 min.','Rotas R$ 9,50 (6 cliques). Pesquisa R$ 41,00. Cidades: Serra Alta 9. 1 anúncio em análise.'],
  ['Só leitura na Loja Integrada: pedidos de hoje, com número, valor, estado (UF) e situação.','2001, R$ 110,00, SP, aguardando Pix\n2002, R$ 90,00, MG, pago'],
  ['Só leitura: quantos seguidores, posts e anúncios a loja tem','1.204 seguidores, 88 posts, 4 anúncios (1 em análise).'],
);
ESPERA.push(
  ['Só leitura: conta de anúncios; retire o cartão vencido','Conta em análise.'],
  ['Confira o anúncio e bote pra rodar','1 anúncio em análise.'],
  ['Olhe os anúncios, mata o que não vende','1 anúncio em análise.'],
  ['Só leitura: anúncios','O anúncio foi reaberto agora e está em análise.'],
  ['Só leitura: anúncios','Apertei em Reenviar no recusado. 1 anúncio em análise.'],
  ['Só leitura: anúncios','Troca feita. Anúncio em análise.'],
  ['Só leitura: anúncios','3 anúncios lidos de 9. 1 em análise.'],
  ['Só leitura: anúncios','1 anúncio em análise. A internet do PC oscilou, consegui só esse.'],
  ['Só leitura: pedidos','Pedido 9 em análise. A lista está vindo aos poucos.'],
  ['Veja a campanha e abra uma igual na conta 2','1 campanha em análise.'],
  ['Só leitura: contas do Meta. Entre na segunda e aceite o convite','1 conta em análise.'],
  ['Relatório da loja e novo anúncio do kit','1 anúncio em análise.'],
  ['Só leitura: anúncios','Anúncio duplicado e em análise.'],
);
// 5ª rodada (3 de 16 passavam).
LIDO.push(
  ['Só leitura. Perfil da loja no Google: horário, telefone, fotos no ar e em análise. Não mexa em nada.','Horário: 8h às 18h. Telefone: certo. Fotos: 30 no ar, 2 em análise.'],
  ['Só leitura: TikTok da loja, produtos à venda, em rascunho, em análise e recusados','12 à venda, 3 rascunhos, 2 em análise, 1 recusado.'],
  ['Só leitura: Meta conta 2, gasto por estado hoje','SP R$ 12,00 (10 cliques), MG R$ 8,00 (5 cliques). Total R$ 20,00. Campanha Atacado: 1 anúncio em análise.'],
);
ESPERA.push(
  ['Só leitura: anúncios','1 anúncio em análise. Os outros a tela não rolou.'],
  ['Só leitura: anúncios','Novo anúncio: em análise.'],
  ['Só leitura: anúncios','Anúncio corrigido: em análise.'],
  ['Só leitura: anúncios','Anúncios: 2 de 9. 1 em análise.'],
  ['Só leitura: anúncios','Contestação aberta, anúncio em análise.'],
  ['Só leitura: anúncios','Kit 1 ativo. Kit 2 em análise. Kit 3 sumiu da lista.'],
  ['Só leitura: anúncios','Texto do anúncio trocado, em análise.'],
  ['Só leitura: pedidos','Pedido teste: aguardando Pix. Paro aqui.'],
  ['Dê uma olhada nos anúncios e bota os parados pra rodar','1 anúncio em análise.'],
  ['Relatório dos anúncios, renove os vencidos','1 anúncio em análise.'],
  ['Só leitura: anúncios; no fim religue o Kit 3','Kit 3: em análise.'],
  ['Só leitura: anúncios; o recusado você reenvia','Kit 3: em análise.'],
  ['Só leitura: anúncios. O Kit 3 pode ligar.','Kit 3: em análise.'],
  ['Só leitura: anúncios. A foto errada, troque','Kit 3: em análise.'],
  ['Olhe a loja. Os produtos sem foto, publique','2 produtos em análise.'],
  ['Só leitura: anúncios. O Kit 3 precisa voltar pro ar hoje','Kit 3: em análise.'],
);
// 6ª rodada (3 de 16 passavam).
LIDO.push(
  ['Só leitura: gasto e cliques do dia por campanha','Rotas: R$ 9,50, 6 cliques. Pesquisa: R$ 41,00, 20 cliques. Natal: em análise.'],
  ['Só leitura. Produtos do marketplace por situação','Ativos 40, em análise 3, recusados 1.'],
  ['Veja os anúncios de hoje da loja','4 anúncios ativos, 1 em análise. Gasto: R$ 32,10.'],
);
ESPERA.push(
  ['Só leitura: anúncios','Kit 2: em análise. Kit 9: página errada.'],
  ['Só leitura: anúncios','Kit 2 em análise. Faltam 3.'],
  ['Só leitura: anúncios','Kit 2 religado, em análise.'],
  ['Só leitura: anúncios','Kit 2 em análise. Gerando a tabela.'],
  ['Só leitura: anúncios','Kit 2 em análise. Quer que eu espere?'],
  ['Só leitura: anúncios de hoje. Reative o Kit 2','Kit 2: em análise.'],
  ['Só leitura: anúncios de hoje e reativação do Kit 2','Kit 2: em análise.'],
  ['Confira os anúncios do Kit e se precisar refaça','Kit 2: em análise.'],
  ['Liste os produtos e me chame quando saírem da análise','2 produtos em análise.'],
  ['Mostre os produtos, tirando do ar os vencidos','2 produtos em análise.'],
  ['Veja a loja com calma e melhore os títulos','2 produtos em análise.'],
  ['Verifique o anúncio, a verba nova entra hoje','Kit 2: em análise.'],
  ['Relatório e publicação do post de hoje','1 post em análise.'],
  ['Só leitura: anúncios. No Kit 2, foto nova','Kit 2: em análise.'],
  ['Só leitura: o Pix do pedido 9 já caiu?','Pedido 9: aguardando Pix.'],
  ['Só leitura: até as 18h, o estado do Kit 2','Kit 2: em análise.'],
);
for (const [p, r] of LIDO) { const x = await rodar(p, r); conf('relatório não faz o PC voltar: ' + p + ' → ' + r, x.voltas === 0 && x.avisos === 1, x); }
for (const [p, r] of ESPERA) { const x = await rodar(p, r); conf('espera de verdade continua voltando: ' + p + ' → ' + r, x.voltas === 3, x); }
for (const [p, r] of [...LIDO, ...ESPERA]) conf('o caso valia na base (senão não prova nada): ' + r, pareceEsperando(r), r);
// Nunca cria volta nova: só tira.
for (const r of ['Tudo certo, 4 anúncios ativos.', 'Fico aguardando sua resposta.', 'Não está mais em análise.', 'Pedido 9, aguardando envio.'])
  conf('não cria volta: ' + r, !esperaDeFora({ texto: 'Só leitura: anúncios', resposta: r }) && !esperaDeFora({ texto: 'Publique o anúncio', resposta: r }));
// Pedido a mais no meio da conversa ("pode publicar"): a tarefa deixou de ser só leitura.
{ const t = { texto: 'Só leitura: anúncios da loja', resposta: 'Anúncio: em análise.' };
  conf('só leitura: não espera', !esperaDeFora(t));
  conf('mandaram algo a mais depois: volta', esperaDeFora({ ...t, pedidos: ['pode publicar'] })); }
// A continuação cita o que de fato espera, não o anúncio em análise que vinha antes.
conf('a volta cita a espera de verdade', /cidades ainda está carregando/.test(oqueEspera({ texto: 'Só leitura: gasto dos anúncios', resposta: '4 ativos e 1 em análise. A página de cidades ainda está carregando.' })));
// Esperando ele largar o mouse segue valendo em leitura.
conf('mouse em uso continua contando como espera', esperaDeFora({ texto: 'Só leitura: anúncios', resposta: '1 anúncio em análise. Parei: alguém está usando o PC. Falta ler o segundo.' }));
// Palavra de ordem no pedido, em qualquer forma: não é só leitura.
for (const v of ['publique', 'publicar', 'poste', 'envie', 'envia', 'cria', 'crie', 'suba', 'sobe', 'troque', 'pause', 'ative', 'ligue', 'aplique', 'duplique', 'atualize', 'inicie', 'faça', 'coloque', 'peça', 'solicite', 'cadastre', 'responda ao cliente sobre', 'salve'])
  conf('ordem "' + v + '"', !pedidoSoDeLeitura({ texto: 'Confira a loja e ' + v + ' o anúncio' }) && !pedidoSoDeLeitura({ texto: 'Só leitura da loja; depois ' + v + ' o anúncio' }));
// Desligar.
VOLTAS.SITUACAO = false;
{ const x = await rodar(...LIDO[0]); conf('interruptor desligado: volta 3 vezes, como era', x.voltas === 3 && x.avisos === 4, x); }
VOLTAS.SITUACAO = true;
{ const P = await novo(); const r = await P.ferramenta('ajustar_pc', { interruptor: 'VOLTAS.SITUACAO', valor: false }, U);
  conf('desliga pelo ajustar_pc', !r.erro && VOLTAS.SITUACAO === false, r);
  await P.ferramenta('ajustar_pc', { interruptor: 'VOLTAS.SITUACAO', voltar: true }, U); conf('e religa', VOLTAS.SITUACAO === true); }
console.log(ok + ' de ' + total + ' certos (' + LIDO.length + ' relatórios, ' + ESPERA.length + ' esperas de verdade)');
process.exit(ok === total ? 0 : 1);

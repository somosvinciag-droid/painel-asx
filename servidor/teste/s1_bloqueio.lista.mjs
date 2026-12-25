// 40 respostas inventadas (nenhum dado real: o repositório é público), no formato das que o PC manda.
// quer: 'para' = bloqueio de verdade, não insiste | 'tudo' = faltou esforço, insiste como sempre
//       'item' = deu certo e faltou um pedaço: só o pedaço | 'nada' = deu certo e o pedaço que faltou não tem o que tentar
const L = (n, quer, texto, resposta, x = {}) => ({ n, quer, texto, resposta, ...x });
export const LISTA = [
  // ---- bloqueio de verdade (14)
  L('Cloudflare barrou', 'para', 'SÓ LEITURA. Veja se www.sistema-azul.com.br está logado neste PC. Diga o perfil e a empresa.',
    'Não consegui saber se está logado. O Cloudflare bloqueia o site neste PC ("Sorry, you have been blocked").\n1. **Perfil:** não consegui ver o nome do perfil.\n2. **Empresa:** não li. Só apareceu a página de bloqueio, sem tela de login.'),
  L('acesso negado do site', 'para', 'Abra www.fornecedor-verde.com.br e me diga o preço da caixa', 'Não consegui ver o preço: o site negou o acesso a este PC (erro 1020, Access denied).'),
  L('site barrou o IP', 'para', 'Abra www.portal-roxo.com.br e baixe a tabela', 'Não deu para baixar a tabela. O site bloqueou o IP deste PC por "atividade incomum".'),
  L('login pedido', 'para', 'Abra a Loja Integrada do Cliente A e leia os pedidos de hoje', 'Não consegui ler os pedidos: a Loja Integrada está deslogada neste PC e mostra a tela de login.'),
  L('sessão expirou', 'para', 'No painel www.sistema-azul.com.br, leia o saldo de estoque', 'Não consegui ler o estoque. A sessão expirou e o site pede login de novo.'),
  L('pede login em inglês', 'para', 'Leia as visitas no Clarity', 'Não foi possível ler as visitas. O Clarity abriu em "Sign in" e parei ali.'),
  L('limite de uso', 'para', 'No ChatGPT, melhore a foto do pote e salve', 'Não consegui melhorar a foto: o ChatGPT avisou que atingi o limite de uso de imagens até 2h11.'),
  L('limite do plano', 'para', 'No Canva, tire o fundo da foto', 'Não consegui tirar o fundo. O Canva diz que os créditos do plano acabaram.'),
  L('permissão negada na pasta', 'para', 'Copie o arquivo contrato.docx para a pasta D:\\Backup', 'Não consegui copiar: o Windows respondeu "Acesso negado" na pasta D:\\Backup.', { tela: false }),
  L('pede para solicitar acesso', 'para', 'Abra a planilha do link e leia a aba Custos', 'Não consegui abrir a planilha: o Google mostra "Você precisa de acesso" e o botão para solicitar acesso.'),
  L('conta sem acesso', 'para', 'Troque o medidor do conjunto na Meta', 'Não consegui trocar. A Meta recusou: a conta não tem acesso ao medidor da loja (permissão negada).'),
  L('arquivo que não existe, provado', 'para', 'Ache o vídeo CLIPE_77.mp4 e diga a duração', 'O arquivo CLIPE_77.mp4 não existe neste PC, conferi de 2 jeitos:\n1. Busca pelo nome em C: e G:: 0 resultados.\n2. Lista da pasta de gravações: não está lá.', { tela: false }),
  L('erro com bloqueio', 'para', 'Abra www.portal-roxo.com.br e baixe a tabela', 'Não foi possível abrir: a página diz "You have been blocked".', { estado: 'erro' }),
  L('limite de uso com "tente novamente"', 'para', 'No ChatGPT, melhore a foto do pote', 'Não consegui: "Você atingiu o limite de mensagens. Tente novamente mais tarde."', { estado: 'erro' }),
  // ---- faltou esforço (14): tem de insistir como hoje
  L('uma busca só', 'tudo', 'Ache a foto do cardápio e me diga onde está', 'Não encontrei a foto do cardápio na pasta Downloads.', { tela: false }),
  L('não achou o botão', 'tudo', 'No Canva, exporte a arte em PNG', 'Não encontrei o botão de exportar na tela.'),
  L('não carregou', 'tudo', 'Leia os cliques de ontem no Google Ads', 'Não consegui ler os cliques: a página não carregou.'),
  L('sem acesso dito sem prova', 'tudo', 'Leia a planilha de custos no Drive', 'Não tenho acesso ao Drive por aqui.'),
  L('palpite de permissão', 'tudo', 'Renomeie a pasta Fotos', 'Não consegui renomear a pasta. Talvez falte permissão.', { tela: false }),
  L('palpite de bloqueio', 'tudo', 'Abra www.portal-roxo.com.br e leia o aviso', 'Não consegui abrir. Pode ser que o site tenha bloqueado o PC, não olhei a mensagem.'),
  L('menu não existe', 'tudo', 'Mude o fuso no Google Analytics', 'Não existe essa opção no menu de configurações.'),
  L('fala de bloqueio de anúncio', 'tudo', 'Ache a campanha de Natal na Meta', 'Não encontrei a campanha de Natal. Vi uma campanha antiga com aviso de anúncio bloqueado.'),
  L('limite de tempo não é limite de uso', 'tudo', 'Monte a folha de fotos', 'Não consegui montar a folha dentro do limite de 10 min.', { tela: false }),
  L('já estava logado', 'tudo', 'Abra a Loja Integrada e ache o pedido do Fulano', 'Não encontrei o pedido do Fulano. A loja estava logada e abriu direto.'),
  L('sem tela de login', 'tudo', 'Abra www.sistema-azul.com.br e leia o estoque', 'Não achei o estoque. Não apareceu tela de login nem bloqueio.'),
  L('bloqueio que passou', 'tudo', 'Abra www.portal-roxo.com.br e baixe a tabela', 'No começo o site pediu login, mas entrou sozinho. Não encontrei a tabela na página inicial.'),
  L('um site barrou, no outro faltou esforço', 'item', 'Leia o preço em www.portal-roxo.com.br e ache a foto do pote na pasta do cliente', 'O site bloqueou este PC ("You have been blocked").\nNão achei a foto na pasta do cliente.'),
  L('parar porque é grande', 'tudo', 'Compare os 40 vídeos e diga quais repetem', 'Não foi possível comparar todos, são muitos vídeos.', { tela: false }),
  // ---- deu certo e faltou um pedaço (12)
  L('11 quadros enviados, faltou 1 foto', 'item', 'Tire 11 quadros dos vídeos, mande ao Drive e ache a foto da caixinha', 'Enviei os 11 quadros ao Drive.\n- quadro_1.jpg, 0,0 s\n- quadro_2.jpg, 1,0 s\n- quadro_3.jpg, 2,0 s\n- quadro_4.jpg, 3,1 s\n- quadro_5.jpg, 3,6 s\nNão achei a foto da caixinha sem texto.', { tela: false }),
  L('3 folhas prontas, data não lida', 'item', 'Monte as folhas e diga a data de cada foto', 'Montei as 3 folhas e salvei na pasta da tarefa.\n- folha_1.jpg, 162 KB\n- folha_2.jpg, 755 KB\n- folha_3.jpg, 717 KB\nNão consegui ler a data de criação de 2 fotos.', { tela: false }),
  L('leitura inteira, falta a cidade', 'item', 'Leia gasto, cliques, impressões e cidade no Google Ads', 'Li o Google Ads às 12h10.\n- Gasto: R$ 19,62\n- Cliques: 14\n- Impressões: 285\n- CPC: R$ 1,40\nCidade: não consegui ler, a tabela não abriu.'),
  L('post agendado, falta o texto alternativo', 'item', 'Prepare o rascunho do post e ponha o texto alternativo', 'Salvei o rascunho do post com as 4 fotos.\n- Legenda: pronta\n- Horário: 18h\n- Local: marcado\nNão encontrei o campo de texto alternativo.'),
  L('renomeou tudo menos 1', 'item', 'Renomeie os 6 arquivos', 'Renomeei 5 dos 6 arquivos.\n- a.jpg\n- b.jpg\n- c.jpg\n- d.jpg\n- e.jpg\nO f.jpg não foi possível renomear, está em uso.', { tela: false }),
  L('leitura feita, 1 site pediu login', 'nada', 'Leia as vendas na Shopee e as visitas no Clarity', 'Li as vendas da Shopee: 8 pedidos, R$ 1.204,10.\n- Hoje: 3 pedidos\n- Ontem: 5 pedidos\n- Cancelados: 0\nNo Clarity não consegui: está deslogado e pede login.'),
  L('fotos prontas, limite no resto', 'nada', 'Melhore as 4 fotos no ChatGPT', 'Salvei 3 das 4 fotos já melhoradas.\n- pote.png\n- caixa.png\n- geleia.png\nA quarta não consegui: o ChatGPT avisou que atingi o limite de uso de imagens.'),
  L('relatório pronto, original não existe provado', 'nada', 'Monte o relatório e ache o original', 'Montei o relatório em PDF, 4 páginas.\n- Capa\n- Vendas\n- Gastos\nO original não existe no PC, conferi de 2 jeitos:\n1. Busca pelo nome: 0 resultados.\n2. Lista da pasta: não está lá.', { tela: false }),
  L('entregou 9 de 10, um site barrou', 'nada', 'Leia o preço em 4 lojas: A, B, C e www.portal-roxo.com.br', 'Li 3 dos 4 preços.\n- Loja A: R$ 10,00\n- Loja B: R$ 11,50\n- Loja C: R$ 12,90\nNo portal-roxo.com.br não consegui: "Access denied", o site bloqueou o acesso.'),
  L('copiou, pasta com acesso negado', 'nada', 'Copie as 3 pastas para o backup', 'Copiei 2 das 3 pastas.\n- Fotos: 120 arquivos\n- Vídeos: 14 arquivos\n- Conferi o tamanho das duas\nA pasta Sistema não consegui: "Acesso negado" do Windows.', { tela: false }),
  L('abre dizendo que fez, mas o principal faltou', 'tudo', 'Publique nada; só ache o arquivo da logo e me mande o caminho', 'Olhei a pasta do cliente.\nNão achei o arquivo da logo.', { tela: false }),
  L('fez uma parte pequena, faltou quase tudo', 'tudo', 'Leia gasto, cliques, impressões e cidade', 'Li o gasto: R$ 19,62.\nCliques: não consegui ler.\nImpressões: não consegui ler.\nCidade: não consegui ler.')
];

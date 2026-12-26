# Desfazer os consertos da noite de 18/12 (servidor do conector do PC)

Itens 41 em diante de "Melhoria contínua, noite 18/12" no CLAUDE.md, do commit aef2fdd até 481d904 (o teto de voltas
3b64757 em diante e os três itens logo antes dele). Constantes em `servidor/src/esteira.js` e `servidor/src/pc.js`.

## Como voltar tudo

- **Um conserto, sem publicar:** pelo chat, `ajustar_pc { interruptor: "NOME.campo", valor: false }` (vale na hora,
  fica na chave `pcInterruptores`). Voltar ao padrão do código: `valor: null` ou `voltar: true`. Números aceitam só a
  faixa de `INTERR_NUM` em pc.js (ex.: `AUTO.MAX` de 0 a 10).
- **Todos os interruptores de uma vez:** `INTERRUPTORES.ligado = false` em pc.js e publicar (os valores guardados
  passam a ser ignorados e tudo fica como está no código; o próprio `ajustar_pc { interruptor }` passa a dar erro).
- **O código da noite:** `git revert --no-commit aef2fdd^..481d904` (ou um commit só, da tabela), rodar
  `node servidor/teste/pc.teste.mjs` e publicar pelo workflow `conector.yml` (push no main em `servidor/**`).

## Guardas que o interruptor NÃO desliga (fora da lista branca `INTERR_SIM`)

| Guarda | Por quê |
|---|---|
| `VIGIA.GUARDA` | Desligada, pergunta com dinheiro, campanha ou publicação encerraria sozinha em 24 h. |
| `VIGIA.GUARDA_ANUNCIO` | Desligada, pergunta de mudança em anúncio (orçamento, lance, criativo...) encerraria sozinha. |
| `PC_DONO.ligado` | Desligado, o PC de outra pessoa vira "dele": toca o celular e entra no botão de mandar tarefa de cliente para lá. |
| `INTERRUPTORES.ligado` | É a chave do próprio interruptor; só no código. |
| `VIGIA.DINHEIRO_MAX` | Está na lista, mas nunca aceita 0 (faixa 1 a 20): o lembrete de dinheiro não some. |

Essas só mudam no código, com revisão e publicação.

## Consertos

"Sim" = desliga sem publicar (`ajustar_pc { interruptor: "NOME.campo", valor: false }`). "Código" = mudar o código e publicar.

| # | O que faz (1 linha) | Commit | Desliga com | Sem publicar? |
|---|---|---|---|---|
| 41 | A volta que cobra o print não apaga a entrega de verdade | aef2fdd | `PRINT_PROVA.ligado` | Sim |
| 33CB | Tarefa em aba: o pedido de print é foto da própria aba pelo Playwriter | 19/12 | `PRINT_PROVA.ABA` | Sim |
| 42 | Conta quando o PC espera alguém largar o mouse e põe no "o que melhorar" | 88cb62d | `ESPERA_USO.ligado` | Sim |
| 43 | No máximo 2 avisos com botão "Mandar p/ outro PC" por PC por hora | 356c44f | `OUTRO_PC.MAX_POR_PC` = 0 | Sim (número) |
| 44 | No máximo 3 voltas sozinhas por tarefa, depois entrega como está | 3b64757 | `AUTO.ligado` (`AUTO.MAX`, `AUTO.RESERVA`) | Sim |
| 45 | Resposta dele zera o teto; print volta se a volta cai; espera pelo mouse fora das durações | 3ca125f | sem constante própria (vai com `AUTO` e `PRINT_PROVA`) | Código |
| 46a | Pergunta antiga (regime velho) com mais de 24 h encerra já | de2a71c | `VIGIA.ENCERRA_ANTIGA` | Sim |
| 46b | Pergunta com dinheiro, campanha ou publicação nunca encerra sozinha | de2a71c | `VIGIA.GUARDA` | Código (guarda) |
| 46c | Tempo parado em pergunta não entra na espera da tela | de2a71c | `CRONO.PERGUNTA_FORA` | Sim |
| 46d | Limite do editor/vídeo usa as medições de vídeo do PC | de2a71c | `LIMITE_REAL.VIDEO` | Sim |
| 47 | "Não pergunte" continua sozinha no limite de tempo (dentro do teto) | bf097c8 | `SEM_PERGUNTAR.ligado` | Sim |
| 48a | Das 23 h às 7 h o aviso comum não toca (fica na lista) | 8907a48 | `SILENCIO.ligado` (`SILENCIO.de`, `SILENCIO.ate`) | Sim |
| 48b | "Mandou há pouco" só toca de noite se a tarefa veio dele | 0307d08 | `SILENCIO.RECENTE_SO_DELE` | Sim |
| 49a | Tarefa sem tela com andamento novo continua sozinha | 983341c | `SEM_PERGUNTAR.SEM_TELA` | Sim |
| 49b | Linha de "esperando" não conta como andamento novo | 87b24d8 | `SEM_PERGUNTAR.ESPERA_NAO_CONTA` | Sim |
| 50a | Volta que não chega ao PC fecha com a entrega de antes | 5b6bafa | `VOLTA_PERDIDA.ligado` | Sim |
| 50b | Espera pelo mouse não entra no tempo de trabalho | 5b6bafa | `CRONO.USO_FORA` | Sim |
| 51 | "Não publicar" no pedido não segura a pergunta; só a pergunta decide | 4e2e898 | `VIGIA.GUARDA_SO_PERGUNTA` | Sim |
| 52 | Lê o espaço livre do disco, avisa e põe linha na tarefa de vídeo | 7768d29 | `DISCO.ligado` (`DISCO.MIN_GB`) | Sim |
| 53 | PC de outra pessoa não toca o celular nem entra no botão | dd93f63 | `PC_DONO.ligado` | Código (guarda) |
| 54 | Pedido "só leitura": só a pergunta decide se segura | f8baaaa | `VIGIA.SO_LEITURA_PERGUNTA` | Sim |
| 55 | Revisor BL: disco sem aviso falso, pausar/ativar segue guardada, cartão do PC com tarefa | 93a0109 | sem constante própria (vai com `DISCO`, `PC_DONO`, `VIGIA.GUARDA`) | Código |
| 56 | Previsão e continuação usam o mesmo limite medido | b450f34 | `LIMITE_REAL.PREVISAO`, `LIMITE_REAL.CONTINUACAO` | Sim |
| 57 | Linha "Sozinho de madrugada" no bom dia | 5d4c7fc | `BOM_DIA.MADRUGADA` | Código (`BOM_DIA.ligado` desliga o bom dia todo: Sim) |
| 58 | Interruptor sem publicar (`ajustar_pc { interruptor }`) | deda4c6 | `INTERRUPTORES.ligado` | Código |
| 58b | Revisor BR: guardas fora da lista, horas e lembrete em faixa segura | a934e02 | sem constante própria | Código |
| 33BO | "Dormindo" só liga o seguir sem perguntar quando é ele | 681fc9d | `SEM_PERGUNTAR.SO_DELE_DORMINDO` | Sim |
| 33BP | Número de GB só conta quando fala do disco do PC | ac7a3e9 | `DISCO.SO_COM_CONTEXTO` | Sim |
| 33BQ | Pergunta de mudança em anúncio nunca encerra sozinha | 481d904 | `VIGIA.GUARDA_ANUNCIO` | Código (guarda) |
| 33BS | Revisor da noite inteira: pergunta encerrada às 7 h vai dentro do bom dia | 004e549 | `BOM_DIA.JUNTA_ENC` | Código |
| 33BS | Revisor da noite inteira: continuação herda a entrega de antes | 004e549 | `VOLTA_PERDIDA.HERDA` | Código |
| 33BT | Aviso de pronta/erro no celular mostra só a conclusão, sem markdown | 6d70ca5 | `AVISO_LIMPO.ligado` | Sim |
| 33BV | Revisor: aviso limpo não trava com resposta enorme nem fica vazio | ad418ed | `AVISO_LIMPO.ligado` | Sim |
| 33CA | Tarefa em aba que responde `SEM_ABA:` volta para a tela e o PC fica 30 min sem abas | (este) | `ABAS.VOLTA_TELA` | Sim |
| 33CA | PC liberado (`ajustar_pc { liberado }` / `liberar_pc`): manda `liberado: true` e navegador usa a tela com abas cheias | (este) | `LIBERADO.ligado` | Sim |

Também estão na lista branca (desligam sem publicar) os consertos de antes do item 41, da mesma noite:
`VIGIA.EMPURRAO` (15), `NTFY_SEQ.ligado` (16), `RECEITAS.LIGADAS` (17), `VIGIA.PERG_ACORDADO` e `VIGIA.PC_CHEIO` (22),
`VIGIA.MADRUGADA_QUIETA` (23), `NOVIDADES.ligado` (24), `CONFERIR_NEGATIVO.ligado` (26), `LENTAS.ligado` (27),
`ABAS.ligado` (28), `OUTRO_PC.ligado` (29), `CONTINUACAO.ligado` (32), `PAINEL.ligado` (36), `LIMITE_REAL.ligado` (38),
`DEIXAR.ligado` (40). Números de cada item no CLAUDE.md.

O teste 33BU (pc.teste.mjs) confere que todo nome da lista branca e todo `NOME.campo` desta tabela e dos itens 41+
do CLAUDE.md existem no código com o tipo certo.

## Ideias da noite de 22/12 (servidor/src/ideias.js)

Só no PC do Leonardo (a 125 também soma o PC Gabriela). Tudo de uma vez: `IDEIAS.ligado` = false.

| Ideia | O que faz | Interruptor | Sem publicar? |
|---|---|---|---|
| todas | liga/desliga o arquivo inteiro | `IDEIAS.ligado` | Sim |
| 111 | erro, conector reiniciado ou girando em falso: volta ao último passo bom, uma vez | `PASSO.ligado` | Sim |
| 112 | mede em segredo a cara da tarefa que falha; `CEDO.AGIR` = true faz trocar de caminho cedo | `CEDO.ligado`, `CEDO.AGIR` (nasce false) | Sim |
| 18 | pergunta sem risco sai com palpite e relógio (`PALPITE.MIN` minutos) | `PALPITE.ligado` | Sim |
| 20 | resposta que vale para sempre (esquecer uma: ajustar_pc com esquecer_sempre) | `SEMPRE.ligado` | Sim |
| 21 | aposta em segredo na resposta dele; decidir sozinho só com autonomia dada por ele | `APOSTA.ligado` | Sim |
| 35 | bronca vira prova (só dinheiro, publicação e tarefa grande) | `PROVA.ligado` | Sim |
| 31 | de madrugada relê o dia e guarda lições | `SONHO.ligado` | Sim |
| 34 | diz qual tarefa já fez parecido (ferramentas/colega.py no PC) | `COLEGA.ligado` | Sim |
| 43 | treino de madrugada só leitura (`TREINO.MAX`, `TREINO.TETO_USD`) | `TREINO.ligado` | Sim |
| 47 | agente do contra lê o plano da tarefa grande (`CONTRA.LETRAS`, `CONTRA.MAX_DIA`) | `CONTRA.ligado` | Sim |
| 10 | página repetida: ler só o que mudou (ferramentas/mudou.py no PC) | `MUDOU.ligado` | Sim |
| 125 | os 2 PCs somam só "tal caminho acertou N de M" por lugar | `METODOS.ligado` | Sim |

## 3 consertos de 22/12 (liberados pelo Leonardo; servidor/src/esteira.js e revisor.js)

Sem publicar: `ajustar_pc { interruptor, valor: false }` (nos números, `valor: 0`). Voltar ao padrão: `valor: null`.
Tudo de uma vez: `git revert` do commit dos 3 consertos e publicar. No PC (agente 1.13.3): `py.bat --voltar <versão de antes>`.

| Conserto | O que faz | Interruptor | Sem publicar? |
|---|---|---|---|
| 1 | O revisor confere uma vez: achou erro, corrige e entrega (antes, até 2 conferidas) | `REVISOR.UMA_VEZ` | Sim |
| 1 | 24/12: o parecer do revisor vale pela 1ª palavra da 1ª linha; na dúvida, não aprova | `REVISOR.PRIMEIRA_PALAVRA` | Sim |
| 2a | Tarefa de tela começa com pelo menos 20 min | `CONSERTOS.NAVEGADOR_MIN` | Sim (número) |
| 2b | Tarefa de arquivo começa com pelo menos 10 min | `CONSERTOS.ARQUIVOS_MIN` | Sim (número) |
| 2c | O nome da pasta "Claude no PC" no pedido não vira manutenção (5 min, fora das abas) | `CONSERTOS.CAMINHO` | Sim |
| 3a | Caminho, nome de arquivo e "sem mouse" não tiram a tarefa das abas; login em outro navegador não tira as abas das outras tarefas | `CONSERTOS.FILA` | Sim |
| 3b | "Continuo esperando?" de tarefa que já terminou é entregue como pronta | `CONSERTOS.FALSA` | Sim |
| 3c | A mesma pergunta falsa que já estava parada de antes vira entrega, sem aviso | `CONSERTOS.FALSA_ANTIGA` | Sim |
| 3d | "Só leitura" que não conseguiu abrir a página pode encerrar nas 24 h (só perguntas de 23/12 em diante) | `VIGIA.LEITURA_FECHA` | Sim |

## Noite de 23/12 (pedido do Leonardo: melhorar o sistema interno dos PCs)

| O que faz | Interruptor | Sem publicar? |
|---|---|---|
| Tarefa parada porque a memória do PC está cheia diz isso, em vez de "falta ~1 min" | `MEMORIA.ligado` | Sim |
| estado_pc, listar_tarefas_pc, gasto_pc e a linha "esperando você" voltam curtos (o inteiro: `completo`/`tudo` = true, ver_tarefa_pc, perguntas_pc) | `CURTAS.ligado` | Sim |
| — | 23/12: resultado que saiu da lista das últimas 60 fica guardado 7 dias (ver_tarefa_pc acha pelo id) | `ARQUIVO.ligado` | Sim |
| — | 23/12: "deslogado" é marcado no lugar que a frase do login diz, e não no que o pedido só citava | `LOGIN_LUGAR.ligado` | Sim |
| — | 23/12: tarefa que passou do tempo normal diz há quanto tempo está rodando, em vez de "falta ~1 min" até o fim | `PASSOU.ligado` | Sim |
| — | 23/12: a conferência automática não apaga mais a primeira resposta (a de antes vai embaixo se a nova perdeu números ou metade do texto) | `CONSERTOS.NAO_PERDE` | Sim |
| — | 23/12: quem já conferiu de 2 jeitos não é mandado tentar mais 2 caminhos | `CONSERTOS.UMA_CONFERIDA` | Sim |
| — | 23/12: pedido que muda lance, verba ou campanha diz quanto está hoje, a hora da leitura e o objetivo (até 26/12 15h só avisa) | `TRAVA.ligado` | Sim |
| — | 23/12: a mesma trava, só avisando para sempre (nunca segura o pedido) | `TRAVA.BARRA` | Sim |
| — | 23/12: quantos minutos a leitura do valor vale | `TRAVA.LEITURA_MIN` | Sim |
| — | 24/12: "COMANDO: programa subcomando" roda no PC sem abrir a IA (agente 1.15.0+) | `COMANDO.ligado` | Sim |
| — | 24/12: as figuras (JPG) do comando voltam para a conversa; ficam guardadas 24 h | `COMANDO.FIGURAS` | Sim |
| — | 24/12: comando mal escrito, que não existe ou que o PC não sabe volta na hora, sem criar tarefa | `COMANDO.GUIA` | Sim |
| — | 24/12: limite em minutos do comando comum | `COMANDO.LIMITE_MIN` | Sim |
| — | 24/12: limite em minutos do comando pesado (preparo) | `COMANDO.LIMITE_PESADO_MIN` | Sim |
| — | 24/12: "manutenção do PC" (5 min) só quando o objetivo é o próprio PC, não por palavra solta como "disco" no fim do pedido | `TIPO.OBJETIVO` | Sim |
| — | 24/12: tarefa de arquivo pesada (transcrever, cortar vídeo, baixar, subir, pasta grande) começa com mais tempo | `TIPO.PESADA` | Sim |
| — | 24/12: quantos minutos: mídia 30, nuvem e pasta grande 25 | `TIPO.MIDIA_MIN`, `TIPO.GRANDE_MIN` | Sim |
| — | 24/12: previsão em faixa pelas tarefas parecidas, ou "não sei prever" | `TIPO.FAIXA` | Sim |
| — | 24/12: comando demorado roda no PC sem a IA acordada; a mesma conversa volta quando ele acaba | `SOLTO.ligado` | Sim |
| — | 24/12: a tarefa que terminou esperando ele largar o mouse volta sozinha em 10 min (PC com conector antigo) | `ESPERA_USO.VOLTA` | Sim |
| — | 24/12: quem espera na fila diz por quem, por quê e quanto falta (ver_tarefa_pc e estado_pc) | `FILA.DIZ` | Sim |
| — | 24/12: "baixar verba", "NÃO: ..." e "Minhas instalações" não tiram a tarefa das abas; pedido no Edge já nasce na tela | `FILA.NAVEGADOR` | Sim |
| — | 24/12: urgente que volta da aba para a tela pede a vez na hora | `FILA.URGENTE` | Sim |
| — | 24/12: volta extra só quando pode mudar a resposta (desliga tudo daqui para baixo, menos perguntas) | `VOLTAS.ligado` | Sim |
| — | 24/12: não insiste em leitura que veio quase inteira quando o pedido já diz "senão escreva não li" | `VOLTAS.LACUNA` | Sim |
| — | 24/12: não insiste quando já contou 3 caminhos ou parou num QR code | `VOLTAS.TENTOU` | Sim |
| — | 24/12: "1 anúncio em análise" em tarefa só de leitura é a resposta, não faz o PC voltar | `VOLTAS.SITUACAO` | Sim |
| — | 24/12: não pede print de tarefa que só olhou | `VOLTAS.PRINT` | Sim |
| — | 24/12: revisor marca [ERRO]/[FALTOU]; detalhe de forma não volta ao PC | `VOLTAS.FORMA` | Sim |
| — | 24/12: erro que se conserta com o que já foi lido sai corrigido na própria revisão | `VOLTAS.UMA_VOLTA` | Sim |
| — | 24/12: minutos e custo de cada volta em ver_tarefa_pc (voltas_extras) | `VOLTAS.CONTAR` | Sim |
| — | 24/12: custo acumulado da conversa não é somado de novo a cada volta | `VOLTAS.CUSTO_SESSAO` | Sim |
| — | 25/12: a tarefa conta 1 vez (voltas à parte), mostra o total dela, e os tokens desempatam a conta da conversa | `VOLTAS.GASTO_CERTO` | Sim |
| — | 24/12: pergunta de leitura sem motivo sai da lista com a prova | `PERG_VELHA.ligado` | Sim |
| — | 24/12: resposta de fato (qual conta, Chrome, pasta) vai junto do próximo pedido igual | `JA_DISSE.ligado` | Sim |
| — | 25/12: teto no tamanho do pedido (16 KB sem chave, 24 MB com chave) e 4 códigos de ligar PC por endereço de internet | `PORTA.ligado` | Sim |
| — | 24/12: senha, código, chave, cartão e link com chave não saem no celular, no painel, nas listas nem no arquivo (o PC e o ver_tarefa_pc com id recebem inteiro) | `TAPAR.ligado` | Sim |
| — | 24/12: limite certo na primeira para tarefa pesada (muitos vídeos, navegador + vídeo, montar versão, espera escrita no pedido) | `LIMITE_CERTO.ligado` | Sim |
| — | 24/12: "não consegui" por bloqueio (site barrou, login, código, limite, permissão): diz onde parou e quem resolve, e avisa o próximo pedido | `BLOQUEIO.ligado` | Sim |
| — | 24/12: só a parte de não insistir no bloqueio | `BLOQUEIO.INSISTIR` | Sim |
| — | 24/12: deu certo e faltou um pedaço: a volta pede só o pedaço | `BLOQUEIO.ITEM` | Sim |
| — | 24/12: a linha "Parou em: ..." no começo da entrega | `BLOQUEIO.LINHA` | Sim |
| — | 24/12: o aviso no próximo pedido para o mesmo site neste PC (dura `BLOQUEIO.HORAS`, 6) | `BLOQUEIO.AVISO` | Sim |
| — | 24/12: PC que cai, volta ou manda o fim duas vezes: tarefa não fica presa nem é feita duas vezes | `SEM_DONO.ligado` | Sim |
| — | 25/12: mistura de clientes: nome junto, plural, site, arquivo, endereço e telefone escritos de outro jeito; tarefa de outro cliente citada pelo id | `MISTURA.ligado` | Sim |
| — | 24/12: correção do revisor que volta só o remendo, ou cai no meio, não apaga o relatório pronto | `REVISOR.NAO_APAGA` | Sim |
| — | 26/12: revisão pausada por girar em falso recomeça limpa, uma vez (antes caía em série e a tarefa virava "o conector reiniciou") | `REVISOR.LIMPA_PAUSA` | Sim |
| — | 24/12: respostas magras, gasto da tarefa inteira e dado sensível fora das listas (tudo) | `MAGRO.ligado` | Sim |
| — | 25/12: tarefa guardada vence na hora certa, com o motivo e 1 aviso | `VENCE.ligado` | Sim |
| — | 24/12: listar, estado, gasto e ver sem campo vazio, zero, normal ou repetido | `MAGRO.FORMA` | Sim |
| — | 24/12: Pix, boleto, cartão, CPF e senha não aparecem em lista, só em ver_tarefa_pc | `MAGRO.SENSIVEL` | Sim |
| — | 24/12: aviso que o ntfy recusou é tentado de novo; passo quebrado do vigia não cala os outros; relógio parado vira aviso; PC caído da madrugada entra no bom dia | `AVISO_CERTO.ligado` | Sim |
| — | 26/12: estado_pc diz se o login do Claude de cada PC vale, até quando ou se caiu, e 1 aviso sai antes de ele vencer | `LOGIN_PC.ligado` | Sim |
| — | 25/12: fila parada com a memória do PC cheia: um aviso com o motivo certo | `FILA_MEMORIA.ligado` | Sim |

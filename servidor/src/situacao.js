// Situação do item x espera do Claude (24/12, noite). Sem IA, não gasta crédito.
// Visto na prova: pedido "só leitura: como estão os anúncios de hoje", resposta "4 ativos e 1 em análise" → a tarefa pronta
// virava "esperando algo de fora": 3 voltas ao PC (10, 20 e 30 min) e 3 avisos no celular para trazer o mesmo relatório.
// Regra: em tarefa que SÓ LÊ, "anúncio em análise", "pedido aguardando Pix" e "vídeo processando" são a resposta, não espera.
// Tarefa que publicou, enviou ou mexeu em algo continua voltando para conferir. NA DÚVIDA, VOLTA (como era): só deixa de
// voltar com as 5 coisas juntas:
//  1. o pedido é de leitura, sem verbo de ação e sem pedido a mais depois ("pode publicar" no meio da conversa);
//  2. o pedido não quer saber QUANDO algo acaba ("me avise quando aprovar", "veja se já foi aprovado", "acompanhe");
//  3. a resposta não conta que mexeu em algo ("publiquei", "enviei", "cliquei em Publicar") nem promete voltar ("vou conferir");
//  4. a frase fala de um item (anúncio, pedido, vídeo do canal; "processando" só de dinheiro, pedido ou site conhecido), não do trabalho dele (página, relatório, arquivo, código);
//  5. nada deixou de ser lido por causa disso ("ainda processando, os números não apareceram" continua voltando).
// Desligar: ajustar_pc { interruptor: "VOLTAS.SITUACAO", valor: false }.
import { pareceEsperando, oqueEsperava, soLeitura, pedeAcao } from './esteira.js';
import { VOLTAS, dizSoLe, pedidoAceitaLacuna } from './voltas.js';

if (VOLTAS.SITUACAO === undefined) VOLTAS.SITUACAO = true;   // o interruptor mora aqui para não mexer na lista de voltas.js

const sa = x => String(x || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();
const PODE_MUDAR = /\b(unicas )?mudancas? permitid|\bmudancas? \(so estas/;
const ATO = 'public|publiq|post|reenvi|envi|mand|compartilh|impulsion|cri|cadastr|configur|edit|alter|ajust|atualiz|renomei|remov|apag|exclu|delet|adicion|coloqu|colo[cq]|troc|troq|paus|ativ|desativ|lig|deslig|religu|agend|cancel|aprov|aceit|solicit|duplic|dupliq|aplic|apliq|arquiv|baix|import|instal|preench|respond|responde|pag|compr|salv|grav|mont|corrij|corrig|consert|arrum|mud|convert|renderiz|ger|refa[cz]|fa[cz]|inici|comec|dispar|submet|transcrev|finaliz|conclu|valid|recorr|copi|tir|deix|resolv|continu|recarreg|recarregu|limp|marqu|renov|conect|vincul|autoriz|confirm|lanc|relanc|contest|denunci|bloque|inscrev|convid|test|simul|revis|recuper|restaur|clon|migr|transfer|transfir|junt|separ|organiz|mescl|programe|program';
// Só formas de ordem ("publique", "publicar", "publica"); "publicação", "criativos", "pausadas", "anúncios ativos" não são ordem.
const ORDEM = new RegExp('\\b(?:re|des)?(' + ATO + ')(a|e|ar|er|ir|em|am|ue|uem|uar|ea|eie|a-[ao]s?|e-[ao]s?|ar-[ao]s?|ie)?\\b|\\b(sub(a|ir|a-o|a-a)|sobe|rode|rodar|pec(a|am)|pedir|(re)?abra (o |a |um |uma )?(pedido|chamado|disputa|recurso|contestac\\w+)|clique em (publicar|enviar|salvar|confirmar|criar)|suba|tire do ar|ponha|por no ar)\\b', 'g');
// Palavras que casam com as formas de cima e não são ordem num pedido de leitura.
const NAO_E_ORDEM = /^(ativa|paga|baixa|agenda|gera|importa|(pag|cri|post|ger|lig|mand|edit|mont|grav|salv|arquiv|envi|baix|mud|paus|fac|faz|cancel|agend|import|aprov|public|aplic|duplic|apag|delet|adicion|remov|troc|troq|coloqu|coloc|compr|alter|ajust|inici|comec|solicit|aceit|cadastr|configur|test|tir|copi|program|separ|valid|revis|marqu|lanc))$/;
// "Responda em tópicos" e "salve em respostas\\x.md" são o jeito de entregar, não mexem em conta nem loja.
const ENTREGAR = /\brespond(a|er)\b(?! (a |o |ao |as |os |aos )?(client|comentari|mensage|avaliac|pergunt|direct|e-?mail|whats|pedido))|\b(salve|salvar|grave|gravar)\b(?=[^.;\n]{0,50}(\barquivo|\bpasta|\brespostas|\.(md|txt|json|csv|xlsx)\b))/g;
// "não altere, publique nem pause nada": a negação vale até o "nem", mesmo com vírgula no meio.
const semCuidados = t => t
  .replace(/\btir(e|ar) (um |o |uma |a )?(print|foto da tela|captura)/g, ' ').replace(/\b(o|do|de|no|em|e|,) lance\b(?! (a|o|as|os|uma?) )/g, ' ')
  .replace(/\b(nao|nunca)\b[^.;:!?\n]{0,120}?\bnem\b[^.,;:!?\n]{0,60}/g, ' ')
  .replace(/\b(nao|nunca|nem|jamais|sem|nada de)\b[^.,;:!?\n]{0,120}/g, ' ');
// Cada parte do pedido tem de começar por palavra conhecida de leitura ou por nome do que se lê.
// "Só leitura; <verbo que não conheço> a foto" e "confira e <outro verbo>" ficam como eram (voltam).
const COMECO = /^\W*((na|no|da|do|das|dos|de|a|o|as|os|um|uma|em|com|por|para|cada|todos?|todas?|que|qual|quais|quantos?|quantas?|como|onde|so|apenas|somente|ontem|hoje|\d\S*|r)\b|(veja|ver|leia|ler|confira|conferir|confer\w*|cheque|checar|consult\w+|list(e|ar)|olh(e|ar)|mostre|verifi(que|car)|relatorio|resultados?|metricas?|saldo|gastos?|cliques?|vendas?|pedidos?|anuncios?|campanhas?|criativos?|produtos?|palavras?|situac\w+|estado|valor(es)?|horarios?|telefone|fotos?|nome|cidades?|regiao|regioes|total|impressoes|cpc|ctr|custo|compras|diga|responda|volte com|anote|some|compare|(abra|abrir)(?! (uma?|outr[oa]|nov[oa])\b)|entre|use|filtre|traga|meta|google|nao|se nao|senao|li|sao|esta|estao|ou|sem|ela|ele|dela|dele|leitura|leia|separad\w+|status|contagem|publicac\w+|contas?|conjuntos?|perfil|videos?|loja|uma tentativa|saque|repasses?|devoluc\w+|avaliac\w+|numero|compra|ativos?|ativas?|pausad\w+|recusad\w+|rascunhos?|a venda|minutos?|pare em|seguidores|posts?|reels?|stories|hora|chrome|gerenciador|tiktok|shopee|youtube|instagram|facebook|mercado livre|bling|tabela|data|dia|mes|semana|sp|mg)\b|\W*$)/;
const MANDA = /\b(nov[oa]|entra|entram|vira|viram|precis\w+|(tem|tenho|temos) (que|de)|dev(e|em|eria)|pode|podem|poderia|quero|queria|gostaria|voce|bot(a|e|ar)|volt(a|ar)|preciso)\b/;
const partesDoPedido = x => x.split(/[.,;:!?\n]+(?=\s|$)|\be\b|\bdepois\b|\bentao\b/).map(p => p.trim()).filter(p => p.replace(/\W/g, '').length > 1);
const LER = /\b(confira|verifique|verificar|mostre|quais|quantos|quantas)\b/;
// Quer saber quando algo acaba: a volta é justamente o que foi pedido.
const QUER_O_FIM = /\bavis\w+[^.\n]{0,40}\b(quando|assim que|se|depois)\b|\bquando (\w+ ){0,5}(terminar|acabar|aprovar\w*|sair|ficar|liberar\w*|passar|entrar|subir|for|forem|estiver)\b|\bassim que\b|\bate (que|(\w+ ){0,5}(terminar|acabar|aprovar\w*|sair|ficar|ser|passar|liberar\w*|entrar))\b|\b(espere|esperar|aguarde|aguardar|acompanhe|acompanhar|monitore|monitorar|vigie|vigiar|insista|volte (a|para) (ver|olhar|conferir))\b|\bfi(que|car) de olho\b|\bde novo (em|daqui|depois)\b|\bse\b[^.;\n]{0,70}\b(terminou|terminaram|acabou|acabaram|saiu|sairam|passou|passaram|foi|foram|aprovou|aprovad\w*|liberad\w*|entrou|entraram|subiu|subiram|pront[oa]s?|no ar|processou|publicou|caiu|cairam|compensou|compensad\w*)\b|\bja (?!abert|logad)\w+(ou|iu|aram|iram)\b|\bja (foi|foram|saiu|sairam|terminou|acabou|passou|aprovou|aprovaram|entrou|entraram|subiu|esta|estao)\b/;

export function pedidoSoDeLeitura(t) {
  if ((t.pedidos || []).length) return false;                      // mandaram algo a mais depois: pode ser "pode publicar"
  const bruto = String(t.texto || ''), diz = dizSoLe(bruto), x = sa(bruto);
  if ((!diz && !soLeitura(bruto) && !(LER.test(x) && !pedeAcao(bruto))) || PODE_MUDAR.test(x)) return false;
  if (QUER_O_FIM.test(x.replace(/\bnao (fique|espere|aguarde|insista)\b/g, ' '))) return false;
  const pede = semCuidados(x).replace(ENTREGAR, ' ').replace(/\b(e )?me (diz|diga|fala|fale|conta|conte|passa|passe|mostra|mostre|traz|traga)\b/g, ' ');
  return partesDoPedido(pede).every(p => COMECO.test(p)) && !MANDA.test(pede) && !(pede.match(ORDEM) || []).some(p => !NAO_E_ORDEM.test(p));
}

const semNeg = t => t.replace(/\b(nao|nem|nunca|sem)\b[^.,;:\n]{0,80}/g, ' ');
// Verbo "eu fiz" que só lê. Qualquer outro terminado em -ei ("recriei", "reiniciei") conta como ter mexido.
const SO_LEU = /^(olhei|verifiquei|listei|somei|contei|achei|encontrei|entrei|usei|filtrei|anotei|comparei|consultei|peguei|cliquei|naveguei|localizei|busquei|procurei|chequei|terminei|passei|esperei|rolei|tentei|calculei|confirmei|separei|voltei|fechei|sei|rei|lei)$/;
const MEXEU = /\b(tive (de|que)|inseri|reabri|transferi|resolvi|removi|subi|preenchi|exclui|removi|pedi|corrigi|submeti|respondi|terminei de|transcrevi|conclui|recorri|fiz (o|a|um|uma|os|as) (?!leitura)|(?:re)?(?:enviad|submetid|lancad|abert)[oa]s? para (revisao|analise)|reenviad\w+|resubmetid\w+|cliquei [^.;\n]{0,40}(publicar|enviar|salvar|confirmar|criar|ativar|solicitar|concluir))\b|\b(enviad|publicad|criad|subid|solicitad|reenviad|alterad|trocad|salv|atualizad|cadastrad)[oa]s? (agora|com sucesso|por mim|ha pouco)\b|\bnov[oa]s? (enviad|publicad|criad|cadastrad)[oa]s?\b/;
// O Claude diz que o trabalho DELE não acabou.
const PROMETE = /\b(\d+ de \d+|vou|depois|resto|restante|engano|sem querer|acidente|ainda (?!(esta |segue |continua )?(em (analise|processamento)|processando|aguardando|carregando))\w+|sem ler|metade|trav(ou|ando|ad[oa])|em (alguns|uns|poucos|\d+) min\w*|nao (entrei|consigo|consegui entrar|da|deu)|(?<!ainda (esta )?)carregando|deslogad[oa]|lentidao|volto a|volto (depois|em|mais)|vou (voltar|conferir|olhar|ler|terminar|esperar|aguardar|checar|ver|tentar|continuar)|confiro (de novo|depois|quando|assim|mais|em)|(leio|olho|vejo|termino|tento|verifico|entrego|completo|mando) (de novo|depois|quando|assim|mais tarde|o resto)|mais tarde|assim que|quando (\w+ ){0,5}(terminar|acabar|sair|carregar|ficar pront\w+)|(estou|fico|sigo|continuo) (aguardando|esperando)|continuo\b|leitura (parcial|incompleta)|(resposta|relatorio|entrega) (parcial|incomplet\w+)|falta (so )?(eu )?(conferir|ler|ver|terminar|fazer|abrir)|ainda nao (li|consegui|terminei|acabei|carreg\w+|apareceu|apareceram|abriu|abriram|deu|da)|esperando)\b/;
const FALTOU = /\bnao (li\b|consegui|deu\b|da (para|pra)\b|foi possivel|mostra|carreg\w+|apareceu|apareceram|aparece\b|aparecem|abriu|abriram|saiu|sairam|tem (os )?(numeros|dados))|\bsem (leitura|numeros|dados)\b|\bincomplet\w+|\bparcia(l|is)\b|\bfalt(a|am|ou|aram)\b|\bpor isso\b|\bate terminar\b/;
// Na resposta vale o mesmo princípio: só passa a que é toda de palavras de relatório. Palavra comum que não está aqui
// ("feita", "duplicado", "oscilou", "aos poucos") = pode ter mais coisa ali: volta como era. Nome próprio e número passam.
const CONHECE = new RegExp('^(' + 'a|o|as|os|e|ou|um|uma|uns|umas|de|da|do|das|dos|em|na|no|nas|nos|com|por|para|pela|pelo|ao|aos|ate|desde|entre|que|so|mais|menos|cada|todos?|todas?|tudo|nenhum|nenhuma|outr[oa]s?|mesm[oa]s?|total|parcial(?!.)|foi|foram|esta|estao|sao|segue|seguem|continua|continuam|tem|ainda|hoje|ontem|agora|dia|dias|hora|horas|h|min|uf|as|' +
  'nao|nem|li|gastou|gastaram|gasto|gastos|vendeu|vendas?|cliques?|impressoes|alcance|views|visualizacoes|compras?|conversoes|leads?|resultados?|custo|cpc|ctr|cpm|roas|retorno|media|valor|valores|saldo|ticket|unidades?|estoque|preco|frete|numeros?|' +
  'anuncios?|campanhas?|conjuntos?|criativos?|pedidos?|videos?|reels?|stories|posts?|publicac\\w+|produtos?|contas?|perfil|perfis|cadastros?|pagamentos?|saques?|repasses?|devoluc\\w+|reembolsos?|avaliac\\w+|palavras?|frases?|solicitac\\w+|documentos?|verificac\\w+|empresa|lojas?|balcao|site|entregas?|envio|separacao|pix|boletos?|cartao|assinaturas?|fotos?|seguidores|horarios?|telefone|cidades?|estados?|regiao|regioes|aba|abriu|canal|' +
  'situac\\w+|status|ativ[oa]s?|pausad[oa]s?|recusad[oa]s?|reprovad[oa]s?|aprovad[oa]s?|cancelad[oa]s?|pag[oa]s?|entregues?|enviad[oa]s?|publicad[oa]s?|rascunhos?|venda|abertos?|aberto|encerrad[oa]s?|nov[oa]s|antig[oa]s?|cert[oa]s?|errad[oa]s?|fora|ar|ligad[oa]s?|limitad[oa]s?|elegivel|previsao|' +
  'analise|aprovacao|revisao|liberacao|aguardando|esperando|processando|processamento|relatorio|leitura|fonte|lido|r|sp|mg|rj|pr|sc|rs|ba|pb' + ')$');
export function soRelatorio(resposta) {
  const r = String(resposta || '').normalize('NFC');
  for (const linha of r.split(/\n/)) for (const f of linha.split(/(?<=[.!?;:|])\s+/)) {
    const ps = f.match(/[A-Za-zÀ-ÿ]+/g) || [];
    const rotulo = ((f.match(/^[^:]{2,40}(?=:)/) || [''])[0].match(/[A-Za-zÀ-ÿ]+/g) || []).length;   // "Kit azul:"
    for (let i = 0; i < ps.length; i++) {
      const w = sa(ps[i]);
      if (CONHECE.test(w)) continue;
      // nome próprio (Kit, Rotas, Centro): maiúscula no meio da frase, ou no começo de um rótulo ("Rotas R$ 9", "Kit 3:", "| Kit |")
      if (/^[A-ZÀ-Ý]/.test(ps[i]) && (i > 0 || /^\W*[A-ZÀ-Ý][\wÀ-ÿ]*( [A-ZÀ-Ý][\wÀ-ÿ]*)*(?=\s*([:|=(]|\d|R\$|$)| (est[áa]|segue|n[ãa]o)\b)/.test(f))) continue;
      if ((i > 0 || /^[A-ZÀ-Ý]/.test(ps[0])) && i < rotulo && rotulo <= 5 && !/([ai]d[oa]s?|feit[oa]s?|abert[oa]|nov[oa]|ei|ou|iu|ando|endo|indo)$/.test(w)) continue;
      return false;
    }
  }
  return true;
}
const ITEM = /\b(anuncios?|campanhas?|conjuntos?|criativos?|pedidos?|videos?|reels?|stories|posts?|publicac\w+|produtos?|contas?|perfil|perfis|cadastros?|pagamentos?|saques?|repasses?|devoluc\w+|reembolsos?|avaliac\w+|palavras?|frases?|extens(ao|oes)|solicitac\w+|documentos?|verificac\w+|lojas?|entregas?|vendas?|pix|boletos?|assinaturas?|fotos?)\b/;
// Coisa do trabalho dele, não item da loja nem da conta.
const DELE = /\b(relatorios?|paginas?|telas?|exportac\w+|arquivos?|planilhas?|downloads?|uploads?|transcric\w+|listas?|graficos?|dados|numeros|metricas|consultas?|leituras?|importac\w+|sistema|navegador|chrome|chatgpt|codigos?|e-?mails?|renders?|print|prints|imagem|imagens|resultados?|carregamento|painel|comando|script|google drive|drive|(?<!\b(do|no|da|na|dos|pelo) )site)\b/;
// O que marca a situação (no texto original, com ou sem acento).
const GATILHO = /\b(ainda )?(est(á|a|ão|ao) )?(aguardando|esperando) (a |o |pela |pelo )?(aprova[çc][ãa]o|an[áa]lise|revis[ãa]o|libera[çc][ãa]o|pix|boleto|cart[ãa]o)\b(?! (terminar|acabar|sair|chegar|carregar))|\b(ainda )?em an[áa]lise\b|\b(ainda )?em processamento\b|\bprocessando\b|(?<=\d (pedidos? |vendas? )?)\baguardando\b(?=\s*([,.;)|\n]|$|e \d|r\$))/gi;
const temGatilho = x => { GATILHO.lastIndex = 0; return GATILHO.test(x); };
const partes = r => String(r || '').normalize('NFC').split(/(?<=[!?;\n])|(?<=\.)(?=\s)/);

// A resposta sem as frases que só dizem a situação de um item. Sem certeza, volta igual.
export function semSituacao(t) {
  const r = String((t && t.resposta) || '');
  if (VOLTAS.ligado === false || VOLTAS.SITUACAO === false || !t || !temGatilho(r) || !pedidoSoDeLeitura(t)) return r;
  const x = sa(r.split(/\n\s*(?:COMO FIZ|TEMPOS|ARQUIVOS)\s*:/i)[0]), tudo = semNeg(sa(r));   // "COMO FIZ: publiquei" também conta
  if (MEXEU.test(tudo) || (tudo.match(/\b[a-z]*ei\b/g) || []).some(v => !SO_LEU.test(v)) || PROMETE.test(x)) return r;
  if (!soRelatorio(r.split(/\n\s*(?:COMO FIZ|TEMPOS|ARQUIVOS)\s*:/i)[0].replace(GATILHO, ' '))) return r;
  const fala = ITEM.test(sa(t.texto)) || ITEM.test(x), lacuna = pedidoAceitaLacuna(t.texto), p = partes(r);
  return p.map((frase, i) => {
    if (!temGatilho(frase)) return frase;
    const f = sa(frase), prox = sa(p[i + 1]);
    if (FALTOU.test(f)) return frase;
    if (FALTOU.test(prox) && !(lacuna && /\bnao li\b/.test(prox) && !/\b(por isso|ainda|entao|ate)\b/.test(prox))) return frase;
    return frase.replace(GATILHO, (g, ...a) => {
      const ini = a[a.length - 2], antes = sa(frase.slice(0, ini)), depois = sa(frase.slice(ini + g.length));
      const oracao = antes.split(/,(?!\d)|[;(]| e (?=\D)/).pop() + ' ' + depois.split(/[,;)|]/)[0];
      if (DELE.test(oracao)) return g;
      // "processando" é mais vezes o computador trabalhando: só conta como situação de dinheiro/pedido, ou de vídeo num site conhecido
      if (/process/i.test(g) && !(/\b(pedidos?|pagamentos?|repasses?|saques?|vendas?|reembolsos?|devoluc\w+)\b/.test(oracao + ' ' + (/\|/.test(frase) ? sa(t.texto) : '')) && /\d/.test(antes)) &&
        !/^\s*(no|na|pelo|pela) (youtube|meta|facebook|instagram|tiktok|shopee|mercado livre)\b/.test(depois)) return g;
      const forma = (/,\s*$/.test(antes) && /r\$|\d/.test(antes)) || /\d\s*(\w+ ){0,2}$/.test(antes) || /[:|(]\s*$/.test(antes) || /\|/.test(frase) || /^\s*[:=]?\s*\d+\b(?! ?(min|h|seg|dias?)\b)/.test(depois);   // "1 em análise", "Kit 3: em análise", tabela
      return ITEM.test(oracao) || (fala && forma) || (forma && ITEM.test(antes)) ? ' ' : g;
    });
  }).join('');
}
// O que o servidor usa: a tarefa terminou esperando algo de fora?
export function esperaDeFora(t) { return pareceEsperando(semSituacao(t)); }
export function oqueEspera(t) {   // "4 ativos e 1 em análise. A página ainda está carregando": o que se espera é a página
  const r = semSituacao(t);
  if (VOLTAS.ligado !== false && VOLTAS.SITUACAO !== false && temGatilho(r) && pedidoSoDeLeitura(t)) {
    const f = partes(r).find(x => pareceEsperando(x.replace(GATILHO, ' ')));
    if (f) return oqueEsperava(f);
  }
  return oqueEsperava(r);
}

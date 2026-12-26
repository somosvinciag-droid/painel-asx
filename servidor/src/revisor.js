// Revisor antes da entrega (18/12/2026, conserto 3 do upgrade). Tudo no servidor: nada muda no PC.
//
// Quando uma tarefa marcada para revisão volta "feita", o servidor NÃO entrega ainda: manda à MESMA sessão do PC
// (continuação, peso "leve" = modelo menor) um pedido de revisão com as regras do Leonardo. A resposta começa com
// APROVADO ou MELHORAR. MELHORAR → uma volta de correção (no peso da tarefa) e uma segunda revisão. No máximo 2
// revisões; depois entrega com o que ainda faltar anotado. Se a revisão não rodar, entrega o trabalho como veio.
// Só em tarefa que mexe em algo E é entrega para cliente ou mexe com dinheiro (palavras abaixo), ou com revisar = true.
// O agente atual não deixa o servidor pedir o Haiku: "leve" usa o modelo menor que o PC tiver configurado.

// 22/12 (liberado pelo Leonardo: "PCs, os 3 concertos"): confere UMA vez. Achou erro → corrige e entrega, sem a segunda
// conferida (de 7 revisadas em 21/12, 5 gastaram as 2 voltas e saíram com pendência igual). Aponta só erro que importa.
// Voltar às 2: ajustar_pc { interruptor: "REVISOR.UMA_VEZ", valor: false }.
export const REVISOR = { MAX_REVISOES: 2, LIMITE_REVISAO_MIN: 8, UMA_VEZ: true, PRIMEIRA_PALAVRA: true };
export const maxRevisoes = () => (REVISOR.UMA_VEZ ? 1 : REVISOR.MAX_REVISOES);

const ENTREGA = /legenda|\bpost(ar|agem|s)?\b|publica|an[uú]ncio|campanha|or[cç]amento|proposta|cobran[cç]a|relat[oó]rio|cat[aá]logo|v[ií]deo final|roteiro|pre[cç]o|r\$|verba|pagamento|fatura|boleto|mensagem (para|ao|à|a) (o |a )?cliente|e-?mail para/i;

import { soLeitura } from './esteira.js';
REVISOR.NAO_APAGA = true;   // 24/12: a correção não apaga o relatório (revisao_salva.js)
REVISOR.LIMPA_PAUSA = true;   // 26/12: pausa no meio da revisão: recomeça limpa uma vez (antes caía no 1º passo, em série)

// revisar: true/false manda; senão, automático pela palavra do pedido (só em tarefa que mexe em algo).
export function precisaRevisar(a, texto, tipo) {
  if (a.revisar === true || a.revisar === 'true') return true;
  if (a.revisar === false || a.revisar === 'false') return false;
  if (['leitura', 'manutencao'].includes(tipo) || soLeitura(texto)) return false;
  return ENTREGA.test(String(texto || ''));
}

export const REGRAS = [
  'sem hashtag nenhuma',
  'português certo: ortografia, acentos, maiúscula só no começo da frase',
  'legenda/letreiro de vídeo nunca aparece antes da pessoa falar a palavra; texto não cobre rosto nem produto',
  'letra não pequena nem clara demais',
  'nada de outro cliente (nome, endereço, telefone, Perfil do Google, conta de anúncio)',
  'contas que batem: somas, porcentagens, R$, datas',
  'nada inventado sobre o cliente ou o produto (o que não se sabe fica marcado "a confirmar"); sem promessa de cura',
  'legenda: só a versão curta'
];

export function textoRevisao(volta) {
  return 'REVISÃO ' + volta + ' de ' + maxRevisoes() + ' (só revisar; não mexa em nada, não publique, não envie, não abra ' +
    'programa nem navegador). Confira a entrega que você acabou de fazer contra as regras do Leonardo:\n- ' +
    REGRAS.join('\n- ') + '\nConfira também se fez tudo o que o pedido pediu. ' + (REVISOR.UMA_VEZ ? 'Aponte só erro de verdade: ' +
    'dinheiro, número, data, conta, cliente trocado, regra acima quebrada ou parte do pedido que faltou. Não aponte gosto, ' +
    'jeito de escrever, detalhe que já está dito na entrega nem centavo de arredondamento. ' : '') + 'Responda na PRIMEIRA linha só "APROVADO" ou ' +
    '"MELHORAR:" seguido de no máximo 5 itens curtos (o que está errado e onde). Nada mais.';
}

export function textoCorrecao(itens) {
  return 'O revisor pediu estas correções:\n' + itens + '\nCorrija só isso (sem refazer o resto, sem publicar nem enviar nada ' +
    'que o pedido não mandou) e entregue de novo a resposta final completa.';
}

// Lê o parecer do revisor: { aprovado, itens } ou null se não ficou claro (aí a entrega sai SEM o selo "aprovada").
// 24/12: antes valia o pedaço da palavra em qualquer lugar: "NÃO APROVADO: total errado" saía "aprovada" e "APROVADO. Nada
// a melhorar" mandava refazer. Agora decide a 1ª palavra da 1ª linha, e na dúvida NÃO aprova:
//  - "não aprov…", reprovado, desaprovado, recusado, rejeitado, melhorar → volta para corrigir;
//  - "aprovado" só vale limpo: com ressalva, "mas", [ERRO], [FALTOU] ou outro parecer embaixo → volta para corrigir; com
//    qualquer outra coisa depois que não seja elogio ("contas batem", "nada a melhorar") → não ficou claro;
//  - outra 1ª palavra nunca aprova; se o texto aponta erro (MELHORAR, [ERRO], REPROVADO), volta para corrigir como antes.
// Voltar à leitura antiga: ajustar_pc { interruptor: "REVISOR.PRIMEIRA_PALAVRA", valor: false }.
const sa = x => String(x || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();
const TITULO = /^(revisao \d+ de \d+|(o )?(parecer|resultado|veredito|conclusao|revisao)( final| do revisor| da revisao)?( e)?)[^\p{L}\p{N}\n]*[:\n—–-][^\p{L}\p{N}]*/u;
const NAO_APROVA = /^((ainda )?nao[^\p{L}\p{N}]+((esta|foi|fica|pode ser|posso|da para|vou) )?aprov|(reprov|desaprov|recus|rejeit)\w*)/u;
const OUTRO_NAO = /\bnao[^\p{L}\p{N}]+((esta|foi|fica|pode ser|posso|da para|vou) )?aprov|\b(reprov|desaprov)(o|ad[oa]s?)\b/u;
const MARCA = /\[\s*(erro|faltou|jeito|forma)\s*\]|(^|\n)[\s>*_#-]*corrigi\W*:|\bmelhorar\b/;
// Elogio com palavra de erro dentro: "nada a melhorar", "sem erros", "não encontrei nenhum problema", "não falta nada".
const LIMPO = /\b(nao )?((ha|tem|existe|vi|achei|encontrei|falta|faltou|precisa|houve) )?((mais )?(nada|nenhum\w*|sem)|nao (ha|tem|existe|vi|achei|encontrei|precisa|houve)|sem)( (mais|nada|nenhum\w*|qualquer|outr[oa]s?|o que|que|item|itens|ponto|pontos|ser|de|a|para)){0,4} (melhorar|corrigir|ajustar|mudar|refazer|apontar|\[?erros?\]?|errad[oa]s?|faltando|faltas?|faltou|pendente|pendencias?|ressalvas?|problemas?|falhas?|correc(ao|oes)|ajustes?|divergencias?)\b( necessari[oa]s?\b)?|\bsem (nenhuma )?hashtags?\b|\bnada mais(?=[^\p{L}\p{N}]*$)|\bnao (falta|faltou) (mais )?nada\b|\bnada (falta|faltou)\b/gu;
const PESA = /\b(mas|porem|contudo|entretanto|todavia|exceto|ressalvas?|falt\w+|err(o|os|ad[oa]s?|ei)|incorret\w*|corrig\w+|corrija|refa(z|ca|zer)|troque|ajust\w+|inventad\w+)\b/;
// Lista do que PODE vir depois de "aprovado" e continuar aprovado: qualquer outra palavra = não ficou claro.
const NEUTRAS = new Set(('a o as os e de da do das dos em no na nos nas foi foram esta estao tudo todo toda todos todas certo certa certos certas correto correta corretos corretas ok confere conferem conferi conferido ' +
  'conferida conferidos conferidas bate batem fecha fecham conta contas soma somas numero numeros data datas porcentagem porcentagens total totais valor valores preco precos cliente regra regras leonardo entrega pedido ' +
  'item itens legenda texto portugues completo completa inteiro inteira feito feita atende atendido atendida atendidos atendidas cumpre cumprido cumprida cumpridas pediu que seguida seguidas respeitada respeitadas r fonte pode mandar enviar usar').split(' '));
const soElogio = x => { const y = x.replace(/\bde acordo com\b| com (o|a|os|as)\b/g, ' '); return !y.includes('?') && (y.match(/\p{L}+/gu) || []).every(w => NEUTRAS.has(w)) && (!/\d/.test(y) || /\b(bate|batem|confere|conferem|fecha|fecham|cert[oa]s?|corret[oa]s?)\b/.test(y)); };
const SEM_MOTIVO = '(o revisor não aprovou e não disse o motivo: confira de novo os números, as contas, as datas, o cliente e se fez tudo o que o pedido pediu)';
const limpa = x => x.replace(/^[^\p{L}\p{N}([]+/u, '').trim();

export function lerRevisao(resposta) {
  let r = String(resposta || '').normalize('NFC').trim();
  if (REVISOR.PRIMEIRA_PALAVRA === false) return lerRevisaoAntiga(r);
  r = r.replace(/^[^\p{L}\p{N}([]+/u, '');
  const tit = sa(r).match(TITULO);
  if (tit) r = r.slice(tit[0].length);
  const s = sa(r);   // mesmo tamanho de r (NFC de um lado, sem acento do outro)
  if (!s) return null;
  const naoAprova = s.match(NAO_APROVA), aprova = !naoAprova && s.match(/^aprovad[oa]s?(?![\p{L}\p{N}])/u);
  const resto = s.slice(aprova ? aprova[0].length : 0).replace(LIMPO, ' ');
  // O que mandar corrigir: depois de "MELHORAR:"; senão o que vem depois do parecer; senão a resposta inteira.
  const nao = (ini) => {
    const m = r.match(/(?:^|[^\p{L}])MELHORAR[*_ ]*:([\s\S]*)/u) || r.match(/(?:^|\n)[^\p{L}\n]*melhorar(?!\p{L})[*_ ]*:?([\s\S]*)/iu);
    const itens = limpa(m && limpa(m[1]) ? m[1] : r.slice(ini)).slice(0, 1200);
    return { aprovado: false, itens: itens.replace(/^com ressalvas?\W*$/i, '').length > 2 ? itens : SEM_MOTIVO };
  };
  if (naoAprova) return nao((s.slice(naoAprova[0].length).match(/^[\p{L}\p{N}]*/u)[0].length) + naoAprova[0].length);
  if (/^melhorar(?![\p{L}\p{N}])/u.test(s)) return nao(8);
  if (aprova) {
    const fim = (resto + '\n').indexOf('\n');
    if (MARCA.test(resto) || OUTRO_NAO.test(resto) || PESA.test(resto.slice(0, fim))) return nao(aprova[0].length);
    return soElogio(resto) ? { aprovado: true, itens: '' } : null;
  }
  if (MARCA.test(resto) || OUTRO_NAO.test(resto) || (/\bmelhorar\b/.test(s) && PESA.test(resto))) return nao(0);
  return null;
}
function lerRevisaoAntiga(r) {
  const m = r.match(/MELHORAR\s*:?\s*([\s\S]*)/i);
  if (m) return { aprovado: false, itens: m[1].trim().slice(0, 1200) || '(sem itens)' };
  if (/\bAPROVAD[OA]\b/i.test(r.slice(0, 200))) return { aprovado: true, itens: '' };
  return null;
}

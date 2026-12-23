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
export const REVISOR = { MAX_REVISOES: 2, LIMITE_REVISAO_MIN: 8, UMA_VEZ: true };
export const maxRevisoes = () => (REVISOR.UMA_VEZ ? 1 : REVISOR.MAX_REVISOES);

const ENTREGA = /legenda|\bpost(ar|agem|s)?\b|publica|an[uú]ncio|campanha|or[cç]amento|proposta|cobran[cç]a|relat[oó]rio|cat[aá]logo|v[ií]deo final|roteiro|pre[cç]o|r\$|verba|pagamento|fatura|boleto|mensagem (para|ao|à|a) (o |a )?cliente|e-?mail para/i;

import { soLeitura } from './esteira.js';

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

// Lê a resposta do revisor: { aprovado, itens } ou null se não ficou claro.
export function lerRevisao(resposta) {
  const r = String(resposta || '').trim();
  const m = r.match(/MELHORAR\s*:?\s*([\s\S]*)/i);
  if (m) return { aprovado: false, itens: m[1].trim().slice(0, 1200) || '(sem itens)' };
  if (/\bAPROVAD[OA]\b/i.test(r.slice(0, 200))) return { aprovado: true, itens: '' };
  return null;
}

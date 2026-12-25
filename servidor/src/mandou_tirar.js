// 24/12: o que o revisor mandou TIRAR não volta na entrega de antes (revisao_salva.js). Sem IA. NA DÚVIDA, NÃO VOLTA.
//  mandouTirar(itens, nova): CERTEZA de que era para tirar (pelo item, ou porque a própria correção diz que tirou).
//  semOQueTirou(entrega, itens, nova): a entrega já sem aquilo, ou null = não mostrar. Só volta inteira quando TODO item é
//  claramente de corrigir ou acrescentar ("a soma não bate", "[FALTOU] ..."); pedido que a regra não entende não volta.
// Só sai sozinho o que dá para achar com certeza: hashtag, e o trecho entre aspas logo depois do verbo (tire "...").
const sa = x => String(x || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();
const VERBO = 'tirr?(?:a|e|em|ar|ou)|tria|remo?v\\w*|retirr?\\w*|apag\\w*|exclu\\w*|delet\\w*|suprim\\w*|elimin\\w*|omit\\w*|ocult\\w*|escond\\w*';
const TIRAR = new RegExp('\\b(' + VERBO + '|cort(a|e|ar|ou)|arran(ca|que|car)|descart\\w*|dispens\\w*|risc(a|ar|que)|desnecessari\\w*|sum(a|am|ir)|some com|sumico|limp(a|e|ar)|jog(a|ue|ar) fora|encurt\\w*|resum(a|ir)|hashtags?|invent\\w*|repetid\\w*|duplicad\\w*|sobr(a|ando|ou)|longa|(so|somente|apenas) a (versao|curta)|versao curta|indevid\\w*|sigil\\w*|confidencia\\w*|privad\\w*|vaz(a|ou|ando|amento))\\b' +
  '|\\bnao (pode|podem|deve|devem|devia|deviam|era|eram|e|precisa|cabe)( para| pra)? (mais )?(ter|citar|mostrar|aparecer|constar|estar|ir|sair|entrar|incluir|dizer)\\b|\\bnao (mostr|cit|inclu|coloqu|coloc|ponha|por\\b|escrev|us[ae]|expo|divulg|repit|mencion|diga|dizer|fal[ae])' +
  '|\\brefa\\w+ sem\\b|\\bdeix\\w+ (de fora|sem)\\b|\\bsem (os |as |o |a )?(cancelad|repetid)|\\bfora d[oa] (pedido|periodo|resposta|entrega)\\b');
const DE_OUTRO = /\boutr[oa]s? (cliente|empresa|loja|marca|dia|periodo|mes|conta|campanha|pessoa|pedido)|\b(e|sao|era|eram|vem|veio) d[eoa]s? outr|\bclient\w* (trocad|errad)|\bmistur/;
const PRIVADO = /\b(telefones?|celular(es)?|whats\w*|e-?mails?|enderecos?|cep|cpf|cnpj|rg|senhas?|chaves?|tokens?|codigo de (acesso|verificacao)|dados? (pessoa\w+|bancari\w+|d[eo]s? (comprador|cliente|pessoa)\w*)|nomes? d[eoa]s? (comprador|cliente|pessoa)\w*)\b/;
const DIZ_QUE_TIROU = /\b(tirei|removi|retirei|apaguei|exclui|cortei|deletei|eliminei|omiti|ocultei|deixei de fora)\b|\b(foi|foram) (tirad|removid|retirad|apagad|excluid|cortad)/;
// Claramente de corrigir: conta, valor, data, escrita, ordem. Aqui, e no [FALTOU], a entrega de antes pode voltar.
const CORRIGE = /\b(soma\w*|total|totais|contas?|medias?|percentua\w*|porcentagens?|centavos?|virgulas?|acentos?|ortograf\w*|arredond\w*|confir[ae]\w*|recalcul\w*|troque|troca[r]?|trocad[oa]s?|mude|corrij\w*|corrig\w*|substitu\w*|escrev\w*|escrit\w*|ordem|falt(a|am|ou|aram)|(ficou|esta|veio) sem|acrescent\w*|inclu(a|ir)|coloque|ponha|maiuscul\w*|minuscul\w*|errad[oa]s?|cert[oa]|afirmad\w*|sem conferir|nao (bate|batem|fecha|fecham|confere|conferem))\b|\d[^\n]*\bnao (e )?\d/;
// ... a não ser que o item também fale de algo que não é para ser visto.
const ESCONDE = /\bnao\b[^.;\n]{0,40}\b(ver|ler|saber|interessa\w*|mandar|servem?|quero|precisa\w*|entra|devia)\b|\b(so (o|a|os|as)|da conta d\w+)\b|\b(expo\w*|expost\w*|mostra|segred\w*|intern[oa]s?|particular\w*|salari\w*|divida\w*|so nossa)\b|(?<!\b(ficou|esta|veio) )\bsem (o|a|os|as|ess[ea]s?) /;
const itemVolta = i => { const s = semNaoTire(sa(i)); return !itemTira(i) && (/\[faltou\]/.test(s) || (CORRIGE.test(s) && !ESCONDE.test(s))); };
// Um item por linha, ou "1. ... 2. ..." na mesma linha.
const separar = x => String(x || '').split(/\n+|\s+(?=\d{1,2}[.)]\s+\S)/).filter(y => y.trim());
const semNaoTire = s => s.replace(/\bnao (tire|remova|retire|apague|exclua|corte)\b/g, 'mantenha');   // "não tirou" continua sendo de tirar
const itemTira = i => { const s = semNaoTire(sa(i)); return TIRAR.test(s) || DE_OUTRO.test(s) || (!/\[faltou\]|\bfalt(a|am|ou)\b|\b(ficou|esta|veio) sem\b/.test(s) && PRIVADO.test(s)); };   // "[FALTOU] o telefone da loja" é para pôr
export function mandouTirar(itens, nova = '') { return separar(itens).some(itemTira) || DIZ_QUE_TIROU.test(sa(nova)); }

const TAG = /(^|[\s(])#[\p{L}_][\p{L}\p{N}_]*/gu;
const SO_TAG = new RegExp('^\\W*(\\d{1,2}[.)]\\W*)?(\\[\\w+\\]\\W*)?((favor|por|' + VERBO + '|tem|ha|esta|com|sem|nao|pode|ter|usar?|as?|os?|uma?s?|das?|na|no|em|da|legendas?|post|texto|todas?|proibid\\w+|sao|e)\\W+)*hashtags?\\W*((na|no|da|do|em|e|legendas?|post|texto|proibid\\w+|todas?|pode|nao)\\W*)*$');
const CITA = new RegExp('^\\W*(?:\\d{1,2}[.)]\\W*)?(?:\\[\\p{L}+\\]\\W*)?(?:' + VERBO + ')\\s+(?:(?:a|o|as|os|frase|linha|trecho|palavra|parte|texto)\\s+)*["“]([^"”\\n]{3,})["”]\\W*$', 'iu');
export const podeVoltar = itens => { const l = separar(itens); return l.length > 0 && l.every(itemVolta); };
export function semOQueTirou(entrega, itens, nova = '') {
  let r = String(entrega || '');
  const lista = separar(itens), tiram = lista.filter(i => !itemVolta(i));
  if (!lista.length || (DIZ_QUE_TIROU.test(sa(nova)) && !tiram.length)) return null;
  for (const i of tiram) {
    const c = String(i).match(CITA);
    if (SO_TAG.test(sa(i))) r = r.replace(TAG, '$1').replace(TAG, '$1');
    else if (c && sa(r).includes(sa(c[1]))) r = r.split('\n').filter(l => !sa(l).includes(sa(c[1]))).join('\n');   // a linha inteira sai
    else return null;
    if (c && sa(r).includes(sa(c[1]))) return null;
  }
  r = r.replace(/[ \t]+$/gm, '').trim();
  return /[\p{L}\p{N}]/u.test(r) ? r : null;
}

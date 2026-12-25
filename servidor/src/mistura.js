// Mistura de clientes: os jeitos de escrever que a ficha (fichas.js) não via (25/12/2026).
//
// Regra do Leonardo: "nunca misturar endereço, Perfil do Google ou dados de um cliente nos anúncios/contas de outro".
// Em 25/12, com clientes inventados, quase 8 em cada 10 tentativas de misturar passavam: a comparação só achava o nome escrito igual
// à ficha. Aqui só se SOMA: o que fichas.js já barrava continua barrado.
//  - nome junto ("PadariaVerde"), com traço, _, emoji, no plural, "Padarias Azul e Verde", no site, @perfil e nome de arquivo;
//  - endereço sem vírgula, "R."/"Av."/"nº"; telefone sem DDD; site com ou sem https/www; @perfil dentro de link;
//  - pedido sem cliente que só traz o dado; "nenhum"/"vários" mudando dado de cliente; "veja X e coloque em Y";
//  - tarefa de um cliente citada pelo id no pedido de outro; COMANDO que monta vídeo.
// Quem confirmou com ele segue passando com cliente_confirmado = true.
// Desligar: ajustar_pc { interruptor: "MISTURA.ligado", valor: false } (volta ao que era).
export const MISTURA = { ligado: true };

// O mesmo pedido é comparado com todas as fichas: o texto já preparado fica guardado (só o último).
let ULTIMO = { de: null };
function lido(texto) { const de = String(texto || ''); if (ULTIMO.de !== de) ULTIMO = { de, t: limpo(de) }; return ULTIMO; }

// Letras de emoji (🅰 🅱 🇧) e de enfeite (𝐏𝐚𝐝) viram letra comum; some o invisível e o acento. Mantém a maiúscula.
const limpo = x => String(x || '')
  .replace(/[\u{1F1E6}-\u{1F1FF}]/gu, c => String.fromCharCode(65 + c.codePointAt(0) - 0x1F1E6))
  .replace(/[\u{1F150}-\u{1F169}]/gu, c => String.fromCharCode(65 + c.codePointAt(0) - 0x1F150))
  .replace(/[\u{1F170}-\u{1F189}]/gu, c => String.fromCharCode(65 + c.codePointAt(0) - 0x1F170))
  .replace(/%20/g, ' ').normalize('NFKD').replace(/[\u0300-\u036f\u00ad\u200b-\u200f\u2060\ufe00-\ufe0f\ufeff]/g, '');
const baixo = x => limpo(x).toLowerCase();
const partes = x => baixo(x).split(/[^a-z0-9]+/).filter(Boolean);
const junto = x => partes(x).join('');
const termos = f => [f.nome].concat(f.apelidos || []).filter(Boolean);
const VOGAL = /^[aeo]$/;   // "Loja A": a letra solta também é palavra comum, então o jeito novo só vale em maiúscula

const SEP = '(?:[^\\p{L}\\p{N}.!?;:,\\n]|[.](?=[\\p{L}\\p{N}])){1,6}';
const plural = p => p + (p.length > 2 ? '(?:s|es)?' : '');
// Site, @perfil, arquivo ou nome com número/_ (e não uma palavra comum da frase).
const ETIQUETA = /[@#_\\]|:\/\/|\d|\.(com|br|net|org|app|io|shop|store|jpe?g|png|webp|gif|mp4|mov|mp3|wav|pdf|psd|docx?|xlsx?|html?|txt|srt|json)\b/i;

const REGEX = new Map();   // as mesmas fichas são conferidas várias vezes por pedido
const re = (fonte, sinais) => { const k = sinais + fonte; let r = REGEX.get(k); if (!r) { if (REGEX.size > 600) REGEX.clear(); REGEX.set(k, r = new RegExp(fonte, sinais)); } r.lastIndex = 0; return r; };

const fimSem = p => p[p.length - 1];
// O nome aparece escrito de outro jeito? irmas = última palavra dos nomes que começam igual ("Padaria Azul", "Padaria Verde").
function temNome(texto, termo, irmas = []) {
  const p = partes(termo), tudo = p.join('');
  if (tudo.length < 3 || !(texto.junto || (texto.junto = junto(texto.t))).includes(fimSem(p))) return false;   // atalho: sem a última palavra não há nome
  texto = texto.t;
  const fim = p[p.length - 1], maiuscula = m => !VOGAL.test(fim) || /[A-Z]$/.test(m);
  if (p.length > 1) {
    for (const m of texto.matchAll(re('(?<![\\p{L}\\p{N}])' + p.map(plural).join(SEP) + '(?![\\p{L}\\p{N}])', 'giu'))) if (maiuscula(m[0])) return true;
    if (irmas.length) {
      const r = '(?<![\\p{L}\\p{N}])' + p.slice(0, -1).map(plural).join(SEP) + SEP + '(?:(?:' + irmas.map(plural).join('|') + ')\\s*(?:[,/&+]|\\be\\b|\\bou\\b)\\s*(?:e\\s+)?(?:d?[ao]s?\\s+(?=\\S{2}))?)+' + plural(fim) + '(?![\\p{L}\\p{N}])';
      for (const m of texto.matchAll(re(r, 'giu'))) if (maiuscula(m[0])) return true;
    }
  }
  // Escrito junto. Nome curto ("lojab") precisa acabar ali ou trocar de caixa ("LojaBVideo"); "lojabonita" não é a Loja B.
  for (const m of texto.matchAll(re(tudo, 'gi'))) {
    const antes = texto[m.index - 1] || '', depois = texto[m.index + tudo.length] || '';
    const caixa = /[a-z]/.test(m[0]);
    const abre = !/[a-z0-9]/i.test(antes) || (/^[A-Z]/.test(m[0]) && /[a-z0-9]/.test(antes)) || /\d/.test(antes);
    const fecha = !/[a-z]/i.test(depois) || (caixa && /[A-Z]/.test(depois));
    if (p.length > 1) { if (tudo.length >= 9 || (abre && fecha)) return true; continue; }
    // Nome de uma palavra só: dentro de outra palavra comum não conta ("estrelado"); em site, @perfil ou arquivo, sim.
    const ini = texto.slice(0, m.index).search(/[^\s"'`()<>]*$/), pedaco = texto.slice(ini).match(/^[^\s"'`()<>]*/)[0];
    const resto = texto.slice(m.index + tudo.length).match(/^[a-z]*/)[0];
    if (/^(s|es|d[aeo]s?|inh[ao]s?)$/.test(resto) || !ETIQUETA.test(pedaco)) continue;
    if ((abre && fecha) || (tudo.length >= 6 && abre)) return true;
  }
  return false;
}

const RUA = { r: 'rua', av: 'avenida', aven: 'avenida', pc: 'praca', pca: 'praca', rod: 'rodovia', al: 'alameda', trav: 'travessa', tv: 'travessa', est: 'estrada' };
const FORA = new Set(['n', 'no', 'num', 'numero', 'de', 'da', 'do', 'das', 'dos']);
const endereco = x => partes(x).map(w => RUA[w] || w).filter(w => !FORA.has(w));
const SITE = /^(?:https?:\/\/)?(?:www\.)?((?:[a-z0-9-]+\.)+[a-z]{2,}(?:\/[^\s?#]*)?)(?:[?#]\S*)?$/;
const GERAL = /^(instagram|facebook|tiktok|youtube|linktr|wa|api\.whatsapp|google|maps\.google|g|goo|business\.facebook|shopee|mercadolivre)\.[a-z.]+$/;

function temDado(texto, enderecos, numeros, sinal) {
  const s = baixo(sinal).trim(), t = texto.toLowerCase();
  let d = s.replace(/\D/g, '');
  if (d.length >= 8 && d.length >= s.replace(/[^a-z0-9]/g, '').length - 2) {
    if ((d.length === 12 || d.length === 13) && d.startsWith('55')) d = d.slice(2);
    if (numeros.some(n => n === d || (d.length === 10 && n === d.slice(0, 2) + '9' + d.slice(2)) || (n.length <= 13 && n.startsWith('55') && n.slice(2) === d))) return true;
    // Telefone sem o DDD (só quando a ficha escreve como telefone: id de conta "123-456-7890" não entra).
    return (d.length === 10 || d.length === 11) && /\(\d\d\)|^\+?55|^\d\d\s/.test(s) && numeros.includes(d.slice(2));
  }
  const site = s.match(SITE);
  const alvo = site ? site[1].replace(/\/+$/, '') : /^@[\w.]{5,}$/.test(s) ? s.slice(1) : '';
  if (alvo) return !GERAL.test(alvo) && re('(?<![a-z0-9-])' + alvo.replace(/[.*+?^${}()|[\]\\]/g, '\\$&') + '(?![a-z0-9-]|\\.[a-z0-9])', '').test(t);
  const e = endereco(sinal);
  return e.length >= 3 && /\d/.test(s) && enderecos.includes(' ' + e.join(' ') + ' ');
}

// Nomes que contêm este ("Padaria Azul Centro" contém "Padaria Azul"): o nome maior sai do texto antes de procurar o menor.
function semMaiores(texto, termo, todas, dona) {
  const eu = junto(termo); let t = texto.t;
  if (!(texto.junto || (texto.junto = junto(texto.t))).includes(eu)) return texto;
  for (const f of Object.values(todas)) if (f !== dona) for (const x of termos(f).concat((f.sinais || []).filter(y => /[a-z]/i.test(y)))) {
    const j = junto(x.replace(/^\s*https?:\/\/(www\.)?/i, ''));
    if (j.length > eu.length && j.includes(eu)) t = t.replace(re(partes(x.replace(/^\s*https?:\/\/(www\.)?/i, '')).join('[^\\p{L}\\p{N}\\n]{0,6}'), 'giu'), ' ');
  }
  return t === texto.t ? texto : { t };
}

const irmasDe = (todas, f) => { const p = partes(f.nome), cab = p.slice(0, -1).join(' '); return cab ? Object.values(todas).filter(o => o !== f).map(o => partes(o.nome)).filter(q => q.length === p.length && q.slice(0, -1).join(' ') === cab).map(q => q[q.length - 1]) : []; };

// Nome ou apelido desta ficha escrito de outro jeito (null = não achei). minha = ficha do cliente da tarefa.
export function nomeDeOutroJeito(todas, f, texto, minha) {
  if (!MISTURA.ligado) return null;
  const t = lido(texto), meus = minha ? termos(minha).map(junto) : [], irmas = irmasDe(todas, f);
  return termos(f).find(a => !meus.includes(junto(a)) && temNome(semMaiores(t, a, todas, f), a, junto(a) === junto(f.nome) ? irmas : [])) || null;
}
// Endereço, telefone, site ou @perfil desta ficha escrito de outro jeito.
export function dadoDeOutroJeito(f, texto, minha) {
  if (!MISTURA.ligado || !(f.sinais || []).length) return null;
  const l = lido(texto), t = l.t;
  const e = l.e || (l.e = ' ' + endereco(texto).join(' ') + ' '), n = l.n || (l.n = (t.match(/\d(?:[ ().\/+-]{0,3}\d)*/g) || []).map(x => x.replace(/\D/g, '')));
  const meus = ((minha && minha.sinais) || []).map(junto);
  return f.sinais.find(x => !meus.includes(junto(x)) && temDado(t, e, n, x)) || null;
}
// Fichas cujo dado (não o nome) está no texto; dado repetido em duas fichas não diz de quem é.
export function donasDoDado(todas, texto, tem) {
  if (!MISTURA.ligado) return [];
  const l = Object.values(todas), vezes = {};
  for (const f of l) for (const k of new Set((f.sinais || []).map(junto))) vezes[k] = (vezes[k] || 0) + 1;
  return l.filter(f => { const so = (f.sinais || []).filter(x => vezes[junto(x)] === 1); return so.length && (so.some(x => tem(x)) || dadoDeOutroJeito({ sinais: so }, texto)); });
}
// Ficha pedida pelo campo cliente: nome escrito junto acha; apelido que está em duas fichas não escolhe nenhuma.
export function fichaUnica(todas, nome, achada) {
  if (!MISTURA.ligado) return achada;
  const k = junto(nome), l = Object.values(todas);
  if (!k || l.some(f => junto(f.nome) === k)) return l.find(f => junto(f.nome) === k) || achada;
  const c = l.filter(f => termos(f).some(a => junto(a) === k));
  return c.length > 1 ? null : c[0] || achada;
}

// ---------------------------------------------------------------- o pedido muda algo de cliente?
const sa = x => baixo(x).replace(/\b(nao|nunca|nem|jamais|sem)\b[^.,;:!?\n]{0,120}/g, ' ');
const MUDA = /\b(publi(que|car)|post(e|ar)|coloque|colocar|ponha|insira|inserir|adicion(e|ar)|acrescent(e|ar)|substitu(a|ir)|troque|trocar|mude|mudar|alter(e|ar)|atualiz(e|ar)|corrija|corrigir|remov(a|er)|sub(a|ir)|envi(e|ar)|agend(e|ar)|cadastr(e|ar)|cri(e|ar)|edit(e|ar)|apague|apagar|exclu(a|ir)|ativ(e|ar)|ligu(e|ar)|paus(e|ar))\b/;
const ONDE = /\b(perfil|perfis|instagram|facebook|google|meta|site|pagina|loja|anuncios?|campanhas?|conjuntos?|post|posts|stor(y|ies)|reels?|feed|bio|enderecos?|telefones?|whatsapp|link|horarios?|precos?|cardapio|catalogo|conta|capa|avaliac(ao|oes))\b/;
const NA_RESPOSTA = /\b(tabela|planilha|resposta|relatorio|resumo|lista|folha|arquivo|documento|pdf|grafico|comparativo)s?\b/;
// recarregar a tela, trocar de conta no menu e arrumar planilha, agenda ou pasta dele não é mexer em coisa de cliente
const NAVEGA = /\b(atualiz|recarreg)\w* (a |esta |essa )?(pagina|tela|aba)\b(?! (com|para|n[ao]|d(?!o google|a meta|o gerenciador)))|\b(troc|mud)\w* (de|para a) conta\b/g;
const INTERNO = /\b(drive|agenda|planilhas?|pastas?|lembretes?)\b/;
const PUBLICO = /\b(perfil|perfis|instagram|facebook|meta|site|feed|bio|anuncios?|campanhas?|reels?|stor(y|ies)|capa|poste|postar|publi\w+|loja|cardapio|whatsapp)\b/;
const SO_FALA = /\b(precis\w+|falta|dev\w+|pod\w+|posso|vale a pena|como|se|o que|qual|quais|onde|quando|quanto) $/;   // "diga o que mudar" não manda mudar
const SO_LER = /\b(so|somente|apenas) (de )?(leitura|leia|ler|olhar|consulta)\b/;
// Frase que manda mudar algo que é de cliente ("veja o preço e atualize o do site"), mesmo num pedido que parece só leitura.
export function mudaCoisaDeCliente(texto) {
  if (!MISTURA.ligado) return false;
  if (SO_LER.test(baixo(texto).slice(0, 300))) return false;
  return sa(texto).replace(NAVEGA, ' ').split(/\n|[.;!?](?=\s|$)/).some(f => {
    if (!ONDE.test(f) || (INTERNO.test(f) && !PUBLICO.test(f))) return false;
    const ms = [...f.matchAll(new RegExp(MUDA, 'g'))];
    return ms.some((m, i) => !SO_FALA.test(f.slice(0, m.index)) && !NA_RESPOSTA.test(f.slice(m.index, i + 1 < ms.length ? ms[i + 1].index : undefined).slice(0, 60)));
  });
}

// ---------------------------------------------------------------- tarefa citada pelo id ("continue a 1a2b3c4d")
const SO_ESPERA = /\b(esper\w+|aguard\w+|depois (d[ae]|que)|quando|enquanto|assim que)\b[^.;\n]{0,60}$/;
// Clientes das tarefas citadas no texto: [{ id, cliente }]. ler(id) devolve a tarefa ou null.
export async function clientesCitados(texto, ler, dela) {
  if (!MISTURA.ligado) return [];
  const t = sa(texto), out = [];
  for (const m of [...t.matchAll(/\b[0-9a-f]{8}\b/g)].slice(0, 6)) {
    if (m[0] === dela || SO_ESPERA.test(t.slice(0, m.index)) || out.some(x => x.id === m[0])) continue;
    const x = await ler(m[0]);
    if (x && x.cliente) out.push({ id: m[0], cliente: x.cliente });
  }
  return out;
}

export const LINHA_SEM_CLIENTE = '\n\nCLIENTE NÃO INFORMADO: antes de mudar, publicar ou salvar, veja na tela de qual cliente é a conta, a página ou o perfil. ' +
  'Se o pedido não deixa claro de quem é, não mude: responda "PERGUNTA:" dizendo qual conta está aberta.';
export const AVISO_SEM_CLIENTE = 'O pedido muda algo e não diz de qual cliente é. Foi, com a ordem de conferir a conta antes de mudar; da próxima vez mande o campo cliente.';
export const erroMistura = (dona, x) => 'Não mandei (conferente): a tarefa é da ' + dona + ' mas usa a tarefa ' + x.id + ', que é de outro cliente (' + x.cliente + '). Confira com o Leonardo. Se estiver certo, mande de novo com cliente_confirmado = true.';
export const erroVarios = nomes => 'Não mandei (conferente): o pedido muda algo de cliente e envolve mais de um (' + nomes.join(', ') + '). Regra do Leonardo: cada cliente é separado. Mande uma tarefa por cliente, com o campo cliente. Se ele confirmou que é isso mesmo, mande de novo com cliente_confirmado = true.';

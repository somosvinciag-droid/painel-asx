// 24/12 (S5): segredo que escapa. Senha, código de acesso, chave, token, cartão e link com chave não saem inteiros no
// celular (ntfy.sh é um serviço de fora), no painel web, no registro de erros, nas listas, no diário nem no arquivo de 7 dias.
// Só nas SAÍDAS: o que vai para o PC trabalhar e o ver_tarefa_pc com o id (a conversa que pediu) ficam inteiros.
// O nome da coisa fica ("senha: [escondido]"), só o valor some. Valor em reais, data, telefone, CNPJ, número de pedido,
// nota, referência e ID de campanha não são segredo: na dúvida entre "código 445566" solto e código de produto, a palavra
// ao lado (produto, pedido, ref, nota...) decide.
// Desligar: ajustar_pc { interruptor: "TAPAR.ligado", valor: false }.
export const TAPAR = { ligado: true, NO: '[escondido]' };
const NO = '[escondido]';
// Passa rápido pelo texto que não tem nada parecido (quase todos).
const TALVEZ = /senha|pass|pwd|c[oó]digo|code|\bpin\b|otp|2fa|token|bearer|basic|chave|key|secret|segredo|cookie|recupera|cvv|cvc|autentica|\/(?:mcp|painel)\/|[?&][\w-]+=|:\/\/[^\s/]*@|\d{4}[ .-]?\d{4,6}[ .-]?\d{4,5}|[\w-]{16}|\beyJ|\b(?:digite|insira|informe|use|enter)\s+\d|\b[sp]k[-_]/i;
const SEP = '["\'*_`\\s]{0,6}(?:[:=]|->|→|(?<=\\s)\\|(?=\\s))["\'*_`\\s|]{0,6}';      // "senha: x", "**Senha:** x", "| senha | x |", "senha":"x"
const VAL = '(?:(?:[a-z]{4} ){3}[a-z]{4}\\b|(?<=")[^"\\n]{3,80}(?=")|(?<=`)[^`\\n]{3,80}(?=`)|[^\\s"\'`<>|]{3,200})';
const FIM = /[.,;:!?)\]}*_…]+$/;

const temNum = v => /\d/.test(v);
const hora = v => /^(?:\d{1,2}[h:/]\d{0,2}|r\$)/i.test(v) || /^\d{1,2}(?:h|min|x|%|º|ª)/i.test(v);
// Palavra comum depois de "senha:" que não é a senha ("senha: pendente", "senha: não mexi").
const COMUM = /^(?:n[aã]o|sim|ok|ele|ela|eles|dele|dela|com|sem|s[oó]|o|a|os|as|um|uma|de|do|da|em|no|na|para|por|que|se|j[aá]|foi|est[aá]|fica|ficou|precisa|falta\w*|pendente|errada|preenchid[ao]|bloquead[ao]|resetad[ao]|aparece|perguntar|correta|incorreta|inv[aá]lida|v[aá]lida|trocada|mudada|alterada|expirad[ao]|vencid[ao]|salva|guardada|esquecid[ao]|recusad[ao]|necess[aá]ri[ao]|obrigat[oó]ri[ao]|desconhecid[ao]|nenhum[ao]?|nada|vazi[ao]|igual|mesm[ao]|pedid[ao]|pede|pediu|pedir|leonardo|esperando|aguardando|confirmar|confirme|digit\w+|deixei|parei|you?r?|the|is|required|undefined|null|true|false|none)$/i;
function pareceSenha(v, forte) {
  v = v.replace(FIM, '');
  if (v.length < 3 || v.startsWith('[escond') || /^[*•.xX_-]+$/.test(v) || hora(v) || COMUM.test(v)) return false;
  return forte || (temNum(v) ? /[A-Za-z@#$%&!]/.test(v) || /^\d{4,}$/.test(v) : /[@#$%&!]/.test(v) && v.length >= 6);
}
// Troca só o valor; a pontuação do fim fica.
const some = v => NO + (v.match(FIM) || [''])[0];

const LUHN = d => { let s = 0; for (let i = 0; i < d.length; i++) { let n = +d[d.length - 1 - i]; if (i % 2) { n *= 2; if (n > 9) n -= 9; } s += n; } return s % 10 === 0; };
const BANDEIRA = d => (d.length === 16 && /^(?:4|5[1-5]|2(?:2[2-9]|[3-6]|7[01])|6011|65|64[4-9]|606282|3841|50(?:41|67|9)|6277|6363|636297)/.test(d)) || (d.length === 15 && /^3[47]/.test(d)) || (d.length === 14 && /^3[068]/.test(d));
// Número corrido depois destas palavras é outra coisa, mesmo que a conta do cartão feche por acaso (1 em 10 fecha).
const OUTRO_NUM = /(?:\bids?|\bpixel|campanhas?|conjuntos?|an[uú]ncios?|contas? de an[uú]ncios?|pedidos?|notas?|nf-?e?|rastre\w*|protocolos?|boletos?|act)\b[^\d\n]{0,25}$/i;

const LADO_COMUM = /\b(?:produtos?|pedidos?|pe[cç]as?|itens|item|sku|refs?|refer[eê]ncias?|notas?|nf-?e?|rastreio|rastreamento|campanhas?|clientes?|barras|cupom|postal|modelos?|cores|cor|cat[aá]logo|pre[cç]o|estoque|reservas?|lotes?|protocolo|ibge|ncm|cnae|fiscal)\b|r\$|\b\d+ ?(?:g|kg|ml|cm|un)\b/i;
const LADO_ACESSO = /\b(?:sms|verifica[cç][aã]o|confirma[cç][aã]o|log(?:in|ar)|entrar|autentic\w+|duas etapas|dois fatores|2 fatores|2fa|de acesso|de seguran[cç]a|uso [uú]nico|expira|n[aã]o compartilhe)\b/i;

const CHAVES = [
  /-----BEGIN [A-Z ]*PRIVATE KEY-----[\s\S]{0,8000}?(?:-----END [A-Z ]*PRIVATE KEY-----|$)/g,
  /(?<![A-Za-z0-9])(?:sk|pk|rk)[-_][A-Za-z0-9_-]{8,}/g,                                       // Anthropic, OpenAI, Stripe
  /(?<![A-Za-z0-9])(?:gh[pousr]_[A-Za-z0-9]{16,}|github_pat_\w{16,}|glpat-[\w-]{16,}|xox[abeprs]-[\w-]{10,}|AIza[\w-]{30,}|ya29\.[\w.-]{16,}|1\/\/0[\w-]{20,}|GOCSPX-[\w-]{16,}|EAA[A-Za-z0-9]{24,}|AKIA[A-Z0-9]{16}|shp(?:at|ca|pa|ss)_[A-Za-z0-9]{16,}|whsec_\w{16,}|npm_\w{20,}|hf_\w{20,}|APP_USR-[\w-]{16,}|TEST-\d{8,}[\w-]{20,})/g,
  /(?<![\w.-])eyJ[\w-]{8,}\.[\w-]{8,}(?:\.[\w-]{4,})?/g                                        // JWT
];

const REGRAS = [
  // links: /mcp/<token>, /painel/<token>, usuario:senha@, ?token=...
  t => t.replace(/(\/(?:mcp|painel)\/)[\w-]{16,}/gi, '$1' + NO)
    .replace(/(:\/\/)[^\s\/@:]{1,80}:[^\s\/@]{1,120}@/g, '$1' + NO + '@')
    .replace(/([?&#](?:access_?token|refresh_?token|id_?token|token|api_?key|apikey|key|chave|senha|password|passwd|pwd|secret|client_secret|sig|signature|auth|session|sessionid|code|t|k)=)([^\s&#"'<>]+)/gi,
      (m, a, v) => (/^.(?:senha|password|passwd|pwd|secret|client_secret)=/i.test(a) ? v.length >= 3 : v.length >= 12) && !v.startsWith('[escond') ? a + NO : m),
  t => CHAVES.reduce((x, r) => x.replace(r, NO), t),
  t => t.replace(/\b(Bearer|Basic)(\s+)([A-Za-z0-9._~+\/=-]{8,})/gi, (m, a, b, v) => /\d|[a-z][A-Z]|[A-Z]{3}/.test(v) || v.length >= 24 ? a + b + some(v) : m)
    .replace(/\b((?:set-)?cookie\s*:\s*)(\S[^\n]{5,})/gi, (m, a, v) => /=/.test(v) ? a + NO : m),
  // cartão (e a validade e o código dele, se vierem colados)
  t => t.replace(/(?<![\d.,\/-])(?<!\d{4} )(\d{4}([ .-]?)(?:\d{4}\2\d{4}\2\d{4}|\d{6}\2\d{4,5}))(?![\d]|[ .-]\d{4}(?![\/\d]))((?:[\s,;|·-]{1,3}(?:val(?:idade|\.)?:?\s*)?\d{2}\/\d{2,4})?(?:[\s,;|·-]{1,3}(?:cvv|cvc)?:?\s*\d{3,4}\b(?!,\d))?)/gi,
    (m, n, sep, resto, i, todo) => {
      const d = n.replace(/\D/g, '');
      if (!BANDEIRA(d) || !LUHN(d)) return m;
      if (!sep && OUTRO_NUM.test(todo.slice(Math.max(0, i - 60), i))) return m;
      return NO + (/\d{2}\/\d{2}/.test(resto) || /cv/i.test(resto) ? '' : resto);
    })
    .replace(/\b(cvv2?|cvc2?|c[oó]digo de seguran[cç]a(?: do cart[aã]o)?)(["'*_`\s:=|é]{0,6})(\d{3,4})\b/gi, '$1$2' + NO),
  // senha
  t => t.replace(new RegExp('((?:senhas?|passwords?|passwd|pwd|passcode)\\b(?:[ ](?:d[aeo]s?|de|para|pro|provis[oó]ria|nova|atual|antiga|padr[aã]o|admin|wi-?fi|(?!foi|n[aã]o)[\\wÀ-ú-]{2,20})){0,4}' + SEP + ')(' + VAL + ')', 'gi'),
    (m, a, v) => pareceSenha(v, true) ? a + some(v) : m)
    .replace(/((?:senhas?|password|passwd)\b(?:[ ](?:d[aeo]s?|nova|atual|provis[oó]ria|wi-?fi|(?!foi|n[aã]o|[eé][ ])[\wÀ-ú-]{2,20})){0,3}[ ](?:(?:[eé]|eh|era|ser[aá]|is|virou|para|foi)[ ]["'*`]{0,3})?["'*`]{0,3})([^\s"'`<>|]{4,120})/gi,
      (m, a, v) => pareceSenha(v, false) ? a + some(v) : m),
  // chave, token, segredo com nome
  t => t.replace(new RegExp('((?:api[ _-]?key|access[ _-]?token|refresh[ _-]?token|client[ _-]?secret|secret|segredo|\\btoken|\\bkey|\\bchaves?|sess(?:ion|[aã]o)[ _-]?(?:id|key|token)|authorization)\\b(?:[ ][\\wÀ-ú-]{2,20}){0,4}' + SEP + ')(' + VAL + ')', 'gi'),
    (m, a, v) => !/\bpix\b/i.test(a) && !/^\d[\d .\/-]*$/.test(v) && !/^https?:|^[A-Za-z]:\\|^[A-Z0-9]+_[A-Z0-9_]+$/.test(v) && v.replace(FIM, '').length >= 6 && temNum(v) && pareceSenha(v, true) ? a + some(v) : m)
    .replace(/(\b(?:token|api[ _-]?key|chave)\b(?:[ ](?:d[aeo]s?|de|[eé]|nova?|[a-zà-ú]{2,12})){0,3}[ ]["'*`]{0,3})([\w.~+\/=-]{8,200})/gi,
      (m, a, v) => !/\bpix\b/i.test(a) && /\d/.test(v) && /[A-Za-z]/.test(v) && !hora(v) && !/^\d{1,2}\/|\.[a-z]{2,5}$/i.test(v) ? a + some(v) : m),
  // frase de recuperação
  t => t.replace(/((?:frase|palavras|c[oó]digos?|chave) de recupera[cç][aã]o["'*_`\s]{0,4}[:=]\s{0,3})([^\n]{6,400})/gi, (m, a, v) => v.startsWith('[escond') ? m : a + NO),
  // código de acesso: "código 445566", "código que chegou por SMS: 4455", "445566 é o seu código", "PIN 4455"
  t => t.replace(/(\b(?:c[oó]digos?|code|otp|token)\b)((?:[^\d\n.!?;]|2 ?fa|2 fatores){0,45}?)((?:\bG-)?\d{3}[ -]?\d{3}|\d{4,8})(?![\d\/]|[.,]\d|[hH%]|[ .-]\d)/gi,
    (m, a, meio, v, i, todo) => {
      const perto = todo.slice(Math.max(0, i - 40), i) + m + todo.slice(i + m.length, i + m.length + 30).split(/[\n.;]/)[0];
      const meu = perto.slice(Math.max(0, perto.lastIndexOf('\n', Math.min(i, 40) - 1) + 1));
      if (LADO_COMUM.test(meio) || /\berro\b/i.test(meio)) return m;
      const seis = v.replace(/\D/g, '').length === 6;
      if (LADO_ACESSO.test(meio) || (LADO_ACESSO.test(meu) && (seis || !LADO_COMUM.test(meu)))) return a + meio + NO;
      return seis && meio.length <= 25 && !LADO_COMUM.test(meu) ? a + meio + NO : m;
    })
    .replace(/(?<![\d.,\/-]|\bG-)(\bG-\d{6}|\d{3}[ -]?\d{3}|\d{4,8})(\s+(?:[eé]|eh|is)\s+(?:o\s+)?(?:seu\s+|teu\s+|your\s+)?(?:c[oó]digo|(?:[\w-]+\s+){0,2}code|senha)\b(?!\s+d[eo]\s+(?:produto|pedido|cliente|item|barras)))/gi, NO + '$2')
    .replace(/(\b(?:digite|insira|informe|use|enter)\s+)(\d{3}[ -]?\d{3}|\d{4,8})(?=\s+(?:para|pra|to)\s+(?:\w+\s+){0,2}(?:entrar|log\w+|verific\w*|autentic\w*|sign|verify|acess\w+))/gi, '$1' + NO)
    .replace(/(\bpin\b(?:[ ](?:d[aeo]|de|[eé]|[a-zà-ú]{2,12})){0,3}["'*_`\s:=|]{1,6})(\d{4,8})(?![\d\/]|[.,]\d)/gi, '$1' + NO),
  // sequência longa sorteada sem nome nenhum (a chave do PC tem 48 letras): só com minúscula, maiúscula e número misturados
  t => t.replace(/(?<![\w\/=.\\-])[A-Za-z0-9_-]{40,200}(?![\w\/\\-]|\.[a-z0-9]{2,4}\b)/g,
    v => !/^(?:1[\w-]{43}|(?:cmsg|chan|cse|session|file|trig)_[\w-]+)$/.test(v) && /[a-z]/.test(v) && /[A-Z]/.test(v) && (v.match(/\d/g) || []).length >= 3 && !/[a-zà-ú]{7}|[A-Z]{7}|\d{7}/.test(v) && (v.match(/[_-]/g) || []).length <= v.length / 8 ? NO : v)
];

export function tapar(x) {
  if (!TAPAR.ligado || typeof x !== 'string' || x.length < 6 || !TALVEZ.test(x)) return x;
  let t = x;
  for (const r of REGRAS) { try { t = r(t); } catch (e) { /* uma regra nunca derruba o aviso */ } }
  return t;
}
// O mesmo em objeto e lista, sem mexer no original (devolve cópia). Campo que é endereço de trabalho fica.
export function taparTudo(o, n = 0) {
  if (!TAPAR.ligado) return o;
  if (typeof o === 'string') return tapar(o);
  if (!o || typeof o !== 'object' || n > 8) return o;
  if (Array.isArray(o)) return o.map(x => taparTudo(x, n + 1));
  const r = {};
  for (const [k, v] of Object.entries(o)) r[k] = v && (typeof v === 'string' || typeof v === 'object') && !FICA.has(k) ? taparTudo(v, n + 1) : v;
  return r;
}
const FICA = new Set(['id', 'pc', 'sessao', 'url', 'painel', 'imagens_mcp']);

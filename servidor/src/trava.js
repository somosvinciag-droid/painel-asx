// 23/12 (aprovada pelo Leonardo às 14h14: "pode fazer essas 3"): trava do valor atual.
// Pedido que muda lance, verba, orçamento, teto ou meta de custo de anúncio diz ANTES quanto está hoje e a que horas foi
// lido (nasceu do "subir o lance" para um valor MENOR do que já estava). Criar ou ligar campanha/anúncio diz o objetivo
// e onde a pessoa cai (site, Perfil do Google, WhatsApp).
// Até BARRA_DESDE só avisa (a tarefa vai do mesmo jeito); depois não manda sem os campos.
// Nos dois casos o PC recebe uma linha: ler o valor na tela logo antes de clicar e contar ANTES e DEPOIS.
// Pausar/desligar (urgente) nunca é barrado. Só leitura, manutenção e editor não passam por aqui.
// Desligar: ajustar_pc interruptor "TRAVA.ligado" valor false. Só avisar para sempre: "TRAVA.BARRA" valor false.
export const TRAVA = { ligado: true, BARRA: true, BARRA_DESDE: Date.UTC(2026, 11, 26, 18, 0), LEITURA_MIN: 60 };   // 26/12/2026 15h de Brasília

const sa = x => String(x || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();
const MUDA = '(?:aumente|aumentar|suba|subir|baixe|baixar|abaixe|abaixar|reduza|reduzir|diminua|diminuir|mude|mudar|altere|alterar|troque|trocar|coloque|colocar|ajuste|ajustar|passe|passar|defina|definir|bote|botar|ponha|dobre|dobrar|edite|editar|atualize|atualizar)';
const VALOR = '(?:lances?|verbas?|orcamentos?|cpc|cpa|roas|tetos?|valor (?:diario|por dia)|custo por (?:resultado|clique|lead|conversao)|meta de custo)';
const CRIA = '(?:crie|criar|monte|montar|ligue|ligar|religue|religar|ative|ativar|reative|reativar|publique|publicar|duplique|duplicar)';
const PECA = '(?:campanhas?|conjuntos?|anuncios?)';
const RE_VALOR = new RegExp('\\b' + MUDA + '\\b[^\\n]{0,80}\\b' + VALOR + '\\b|\\b' + VALOR + '\\b[^\\n]{0,40}\\b' + MUDA + '\\b');
const RE_DEPARA = new RegExp('\\b' + VALOR + '\\b[^\\n]{0,60}\\bde r\\$ ?\\d[\\d.,]* (?:para|por|pra) r\\$ ?\\d');
const RE_CRIA = new RegExp('\\b' + CRIA + '\\b[^\\n]{0,50}\\b' + PECA + '\\b');
const SO_LER = /\bso (de )?(leitura|leia|ler|olhar|consulta)\b|\bsomente leitura\b|\bapenas (leitura|leia|ler)\b/;

// Frases que pedem algo: sai o que vem depois de "não/nunca/nem/sem", as linhas "Proibido: ..." e o que é de outra tarefa.
function frases(texto) {
  return sa(texto).replace(/\b(proibido|nunca faca)\b\s*:[^\n]*/g, ' ').split(/\n|[.;!?](?=\s|$)/)
    .filter(f => !/\boutra tarefa\b/.test(f))
    .map(f => f.replace(/\b(subir|suba) (?=(as? |os? |uma? )?(campanha|conjunto|anuncio))/g, 'publicar ').replace(/\([^)]*\)/g, ' ').replace(/\b(nao|nunca|nem|jamais|sem)\b[^,:]*/g, ' '));
}
// null = não é com a trava; 'valor' = muda dinheiro do anúncio; 'campanha' = cria ou liga campanha/anúncio.
export function oQueMuda(texto) {
  if (SO_LER.test(sa(texto).slice(0, 300))) return null;
  const f = frases(texto);
  if (f.some(x => RE_VALOR.test(x) || RE_DEPARA.test(x))) return 'valor';
  return f.some(x => RE_CRIA.test(x)) ? 'campanha' : null;
}

// "14h10", "14:10", "23/12 14:10", "23/12/2026, 14:10", "2026-12-23T14:10" (sem fuso = Brasília) → ms; senão null.
export function lerHora(x, agora = Date.now()) {
  const s = String(x || '').trim();
  if (/^\d{4}-\d\d-\d\dT.*(Z|[+-]\d\d:?\d\d)$/.test(s)) { const v = Date.parse(s); return Number.isNaN(v) ? null : v; }
  const h = /(\d{1,2})\s*[h:]\s*(\d{2})?(?!\d)/.exec(s.replace(/^\d{4}-\d\d-\d\dT?/, ''));
  if (!h || +h[1] > 23 || +(h[2] || 0) > 59) return null;
  const br = new Date(agora - 3 * 3600e3);
  let [a, m, d] = [br.getUTCFullYear(), br.getUTCMonth(), br.getUTCDate()];
  const iso = /^(\d{4})-(\d\d)-(\d\d)/.exec(s), dm = /(\d{1,2})\/(\d{1,2})(?:\/(\d{4}))?/.exec(s);
  if (iso) [a, m, d] = [+iso[1], +iso[2] - 1, +iso[3]];
  else if (dm) { d = +dm[1]; m = +dm[2] - 1; if (dm[3]) a = +dm[3]; }
  return Date.UTC(a, m, d, +h[1] + 3, +(h[2] || 0));
}

// Campos da tarefa; se não vierem, vale o que estiver escrito no pedido ("hoje está R$ 5,00, lido às 14h10").
function campos(a, texto) {
  const t = sa(texto);
  const v = /\b(?:hoje|atual|atualmente|agora)\b[^\n]{0,60}?(r\$ ?\d[\d.,]*)/.exec(t);
  const h = /\blid[oa]s?\b[^\n]{0,12}?((?:\d{1,2}\/\d{1,2}(?:\/\d{4})?,? ?(?:as )?)?\d{1,2}[h:]\d{0,2})/.exec(t);
  const o = /\bobjetivo\s*[:=]\s*([^\n]{4,160})/.exec(t);
  const c = n => String(a[n] == null ? '' : a[n]).trim().slice(0, 200);
  return { valor: c('valor_atual') || (v ? v[1] : ''), lido: c('lido_em') || (h ? h[1] : ''), objetivo: c('objetivo') || (o ? o[1].trim() : '') };
}

// null = a trava não se aplica. Senão { tipo, faltou: [...], barra, aviso, linha }.
export function conferirTrava(a, texto, { urgente = false, agora = Date.now() } = {}) {
  if (!TRAVA.ligado) return null;
  const tipo = oQueMuda(texto);
  if (!tipo || (urgente && tipo !== 'valor')) return null;
  const { valor, lido, objetivo } = campos(a || {}, texto);
  const faltou = [];
  if (tipo === 'valor') {
    const em = lido ? lerHora(lido, agora) : null, min = em == null ? null : Math.round((agora - em) / 60000);
    if (!/\d/.test(valor)) faltou.push('valor_atual (quanto está hoje, lido na tela ou no conector)');
    if (em == null || min < -5) faltou.push('lido_em (a hora da leitura, ex.: "14h10")');
    else if (min > TRAVA.LEITURA_MIN) faltou.push('leitura nova (a de ' + lido + ' tem mais de ' + TRAVA.LEITURA_MIN + ' min)');
  }
  if (objetivo.length < 4) faltou.push('objetivo (o que se quer e onde a pessoa cai: site, Perfil do Google, WhatsApp)');
  const barrando = TRAVA.BARRA && agora >= TRAVA.BARRA_DESDE && !urgente;
  const dito = valor ? 'O pedido diz que hoje está ' + valor + (lido ? ' (lido ' + lido + ')' : '') + '. ' : '';
  const linha = '\n\nTRAVA DO VALOR: ' + (tipo === 'valor'
    ? 'logo antes de clicar, leia na tela o valor que está valendo. ' + dito + (barrando
      ? 'Se a tela mostrar outro valor, ou se a mudança for para o lado contrário do pedido (ex.: "subir" para um número menor), NÃO mude: pare e conte.'
      : 'Se a tela mostrar outro valor, ou se a mudança for para o lado contrário do pedido (ex.: "subir" para um número menor), diga isso na 1ª linha da resposta.') + ' Na resposta escreva ANTES e DEPOIS com a hora.'
    : 'antes de salvar, confira para onde a pessoa vai ao tocar no anúncio (site, Perfil do Google, WhatsApp) e escreva isso na resposta, com o orçamento por dia e a hora.');
  const aviso = !faltou.length ? 'Conferida: valor de hoje, hora e objetivo vieram no pedido.'
    : barrando ? 'Não mandei (trava do valor): faltou ' + faltou.join('; ') + '. Leia agora, preencha e mande de novo.'
      : 'Só aviso, a tarefa foi: faltou ' + faltou.join('; ') + '. A partir de 26/12 às 15h sem isso ela não vai.';
  return { tipo, faltou, barra: barrando && faltou.length > 0, aviso, linha };
}

// 24/12 (voltas extras): cada "tente mais 2 caminhos", "tire um print" e "corrija" só vale quando pode mudar a resposta.
// Medido em 24/12 nas tarefas reais de 23 e 24/12 (ver o relatório do dia): das voltas que reabriram o site, as que não
// mudaram nada vieram de quatro causas, e cada uma sai aqui com interruptor próprio:
//  LACUNA: o pedido já diz o que fazer com o que não der ('uma tentativa cada, senão "não li"') e a resposta trouxe quase
//          tudo. Insistir contrariava o próprio pedido. Só em pedido "só leitura"; nada lido continua insistindo.
//  TENTOU: a resposta já conta 3 caminhos (a regra dele) ou para num QR code / site deslogado, que é passo dele.
//  PRINT:  pedido "só leitura / só olhar" que não mexeu em nada não precisa de print (a palavra "salvei" de "nem salvei
//          nada" contava como mudança).
//  FORMA:  o revisor manda itens marcados; só volta para corrigir com pelo menos um [ERRO] ou [FALTOU]. Item de jeito
//          (linha TEMPOS, hora que o servidor tem, print não aberto) fica anotado, sem volta. Na dúvida, é erro.
//  UMA_VOLTA: erro que se conserta com o que já foi lido sai corrigido na própria revisão ("CORRIGI:"), sem outra ida ao PC.
//  CONTAR: guarda minutos e custo de cada volta (antes não ficava em lugar nenhum).
//  GASTO_CERTO (25/12): a tarefa conta 1 vez (as voltas vão à parte), mostra o total dela, e os tokens desempatam a conta da conversa.
//  CUSTO_SESSAO: o PC manda o custo ACUMULADO da conversa; somar inteiro a cada volta contava a mesma tarefa 2 ou 3 vezes.
// NÃO muda: revisão de dinheiro/entrega, conferente de cliente, provas, "confira de outros 2 jeitos" de quem afirma algo.
// Desligar: ajustar_pc { interruptor: "VOLTAS.<nome>", valor: false }; tudo: VOLTAS.ligado = false.
export const VOLTAS = { ligado: true, LACUNA: true, TENTOU: true, PRINT: true, FORMA: true, UMA_VOLTA: true, CONTAR: true, CUSTO_SESSAO: true, GASTO_CERTO: true, MIN_NUMEROS: 8, MAX_FALTA: 0.34 };
const on = k => VOLTAS.ligado !== false && VOLTAS[k] !== false;
const sa = x => String(x || '').normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase();

// ---- pedido e resposta
const DIZ_SO_LE = /\b(so|somente|apenas) (de )?(leitura|ler|olhar)\b/;
// O pedido INTEIRO é de leitura: está no começo ou em maiúsculas ("Originais só leitura; publique o vídeo" não conta).
export function dizSoLe(texto) { return DIZ_SO_LE.test(sa(texto).slice(0, 120)) || /\bS[ÓO](MENTE)? (DE )?(LEITURA|LER|OLHAR)\b/.test(String(texto || '')); }
const PODE_MUDAR = /\b(unicas )?mudancas? permitid|\bmudancas? \(so estas/;
// O pedido já diz o que escrever quando algo não der?
const ACEITA_LACUNA = /(["“'](eu )?nao (li|consegui ler|consegui|apareceu|deu)\b)|\b(diga|escreva|responda|anote)[^.\n]{0,40}\bnao (li|consegui|apareceu)\b|\bo que nao (der|conseguir|aparecer|abrir|ler)\b/;
export function pedidoAceitaLacuna(texto) { return ACEITA_LACUNA.test(sa(texto)); }
const FALTA = /\bnao (li\b|consegui|encontrei|achei|localizei|foi possivel|deu\b|carregou|abriu|apareceu|aparece\b)|\bsem leitura\b/;
const corpo = r => String(r || '').replace(/```[\s\S]*?```/g, ' ').split(/\n\s*(?:COMO FIZ|TEMPOS|ARQUIVOS)\s*:/i)[0];
export function linhasDe(r) { return corpo(r).split('\n').map(l => l.replace(/^[\s>*•_#|-]+/, '').trim()).filter(l => l.length > 2); }
// Quanto da resposta é "não li": 0 = nada, 1 = tudo.
export function parteQueFalta(resposta) { const l = linhasDe(resposta); return l.length ? l.filter(x => FALTA.test(sa(x))).length / l.length : 1; }
const quantosNumeros = r => new Set(corpo(r).match(/\d[\d.,:/%]*\d|\d%/g) || []).size;
export function leituraQuaseInteira(t) {
  return dizSoLe(t.texto) && !PODE_MUDAR.test(sa(t.texto)) && pedidoAceitaLacuna(t.texto) && quantosNumeros(t.resposta) >= VOLTAS.MIN_NUMEROS && parteQueFalta(t.resposta) <= VOLTAS.MAX_FALTA;
}
// O pedido mandou dizer uma frase própria se algo não existisse ('diga "a API não mostra a origem"') e ela veio.
export function respostaPrevista(t) {
  const r = sa(t.resposta);
  return [...sa(t.texto).matchAll(/\b(?:diga|escreva|responda)\s*:?\s*["“']([^"”'\n]{12,80})["”']/g)].some(m => !/^nao (li|consegui)( ler)?$/.test(m[1].trim()) && r.includes(m[1].trim())) &&
    quantosNumeros(t.resposta) >= VOLTAS.MIN_NUMEROS && parteQueFalta(t.resposta) <= VOLTAS.MAX_FALTA;
}
const JA_TENTOU = /\b([3-9]|tres|quatro|cinco) (caminhos|jeitos|tentativas|formas|maneiras)\b/;
const QR = /\bqr ?-?code\b|\bcodigo qr\b/;
// Motivo para NÃO insistir numa entrega ("feita"), ou null. Pergunta e erro seguem como eram.
export function porQueNaoInsistir(t) {
  if (!t || t.estado !== 'feita') return null;
  if (on('TENTOU') && soParaNoQr(t.resposta)) return 'para num QR code, que é passo do Leonardo';
  if (on('TENTOU') && JA_TENTOU.test(sa(corpo(t.resposta))) && listaCaminhos(t.resposta) >= 3) return 'já contou os 3 caminhos que tentou';
  if (on('LACUNA') && leituraQuaseInteira(t)) return 'só leitura, trouxe quase tudo e o pedido já dizia para escrever "não li" no resto';
  if (on('LACUNA') && dizSoLe(t.texto) && respostaPrevista(t)) return 'o que faltou é a resposta que o próprio pedido previa';
  return null;
}
// Parou num QR code / site deslogado e, tirando as linhas que falam disso, nada mais faltou.
function soParaNoQr(r) {
  const l = linhasDe(r).map(sa);
  return l.some(x => QR.test(x)) && !l.some(x => FALTA.test(x) && !QR.test(x) && !/deslogad/.test(x));
}
function listaCaminhos(r) {   // os caminhos têm de estar escritos (1. 2. 3.), não só prometidos
  const x = corpo(r), i = sa(x).search(JA_TENTOU);
  return i < 0 ? 0 : (x.slice(i).match(/^\s*[-*•]?\s*\(?[1-9][).]\s+\S/gm) || []).length;
}
// ---- print
const MEXEU = /\b(mudei|alterei|configurei|criei|subi|publiquei|pausei|ativei|desativei|editei|salvei|troquei|cadastrei|agendei|preenchi|apaguei|exclui|instalei|atualizei|ajustei|renomeei|removi|adicionei)\b/;
export function soOlhou(t) { return on('PRINT') && dizSoLe(t.texto) && !PODE_MUDAR.test(sa(t.texto)) && !MEXEU.test(sa(t.resposta).replace(/\b(nao|nem|nunca|sem)\b[^.,;:\n]{0,60}/g, ' ')); }

// ---- revisor
export const TEXTO_MARCAS = ' Comece cada item com [ERRO] (número, conta, cliente, data, regra quebrada, ou coisa afirmada sem ter visto) ou [FALTOU] ' +
  '(parte do pedido que faltou e que ainda dá para fazer). Não são erro: a linha TEMPOS, a hora de cada leitura quando a do relatório já está lá, print que ' +
  'você não abriu, e o que a entrega já diz que não conseguiu ler depois de tentar.';
export const TEXTO_UMA_VOLTA = ' Se todos os erros se consertam só com o que você já leu, conserte agora: na PRIMEIRA linha "CORRIGI:" e os itens (numa linha só), e embaixo a ' +
  'entrega inteira já corrigida, com todos os itens e números. Se precisa ler ou fazer algo de novo, só "MELHORAR:" e os itens.';
const FORMA = /\btempos\b|\b(faltou|nao trazem?|falta)\b[^.]{0,30}\b(hora|relogio)\b|\bhora (da|de cada) leitura\b|\bnao (olhei|abri)[^.]{0,40}\b(imagem|imagens|print|foto)|\b(imagem|imagens|print|prints)\b[^.]{0,60}\bnao (olhei|abri)|\bnao ha erro\b|\bso o leonardo resolve\b|\[jeito\]|\[forma\]/;
const ERRO = /\[erro\]|\[faltou\]|\berr(ei|ad[oa]s?)\b|\btrocad|\bincorret|\bnao (bate|batem|fecha|fecham)\b|\bdiferen|\bdiverg|\binvent|\bpalpite|\bestim|\bconta minha|\be o custo\b|\bconfus|outro cliente|\bnao li\b|\bnao entreg|\bnao foi entregue|\bmetade\b|\bafirm|r\$|\d\s?%/;
export function separarItens(itens) {
  const x = String(itens || '').trim();
  const l = x.split(/\n+|\s+(?=\d{1,2}[.)]\s+\S)/).map(s => s.trim()).filter(Boolean);
  const vale = [], forma = [];
  if (!/\[(erro|faltou|jeito|forma)\]/.test(sa(x))) return { vale: l, forma };   // sem marca nenhuma o revisor não separou: tudo é erro
  for (const i of l) (FORMA.test(sa(i)) && !ERRO.test(sa(i).replace(/\bnao ha erro( de \w+)?/g, ' ')) ? forma : vale).push(i);
  return { vale, forma };
}
// O revisor cobrou a hora: quem sabe é o servidor (começo e fim da tarefa), sem mandar o PC refazer nada.
export function linhaHora(t, forma) {
  const ini = t.comecou || t.entregue || t.criado;
  if (!ini || !(forma || []).some(x => /\bhora\b|\brelogio\b/.test(sa(x)))) return '';
  const h = ms => new Date(ms - 3 * 3600e3).toISOString();
  return '\nHora: feito das ' + h(ini).slice(11, 16) + ' às ' + h(t.atualizado || Date.now()).slice(11, 16) + ' de ' + h(ini).slice(8, 10) + '/' + h(ini).slice(5, 7) + ' (relógio do servidor).';
}
// Parecer do revisor já separado: { aprovado, itens, forma, corrigida } ou null.
export function lerParecer(resposta) {
  const r = String(resposta || '').trim();
  const c = r.match(/^[\s>*_#]*CORRIGI\s*:\**\s*([^\n]*)\n+([\s\S]+)$/);
  if (c && on('UMA_VOLTA')) return { aprovado: false, itens: c[1].trim().slice(0, 1200) || '(sem itens)', forma: [], corrigida: c[2].trim() };
  const s = r.match(/^[\s>*_#]*CORRIGI\s*:\**\s*([\s\S]+)$/);   // disse que corrigiu e não mandou a entrega: volta pelo caminho de sempre
  return s ? { aprovado: false, itens: s[1].trim().slice(0, 1200), forma: [] } : null;
}
// A corrigida na mesma volta só serve se é a entrega inteira: não pode ter encolhido nem perdido os números de antes.
export function corrigidaServe(antes, nova) {
  const na = [...new Set(corpo(antes).match(/\d[\d.,:/]*\d/g) || [])], n = String(nova || '');
  return n.length >= Math.min(200, String(antes || '').length * 0.6) && n.length >= String(antes || '').length * 0.5 && na.filter(x => !n.includes(x)).length <= Math.max(1, na.length * 0.3);
}

// ---- medida
// Custo desta rodada. Desde a 2.1.277 o `claude -p --resume` devolve o total ACUMULADO da conversa (antes, só o da rodada);
// o total só fica guardado quando ele fecha direito (documentação oficial: agent-sdk/cost-tracking).
// Só desconta na MESMA conversa: outra sessão (tentou de novo do zero) começa do zero. "estimado" (o PC parou à força e
// calculou só aquela rodada) entra inteiro e não vira a base da próxima. Tarefa que já estava aberta quando isto subiu
// não tem custoAcum: vale o último gasto guardado nela.
// 25/12 (GASTO_CERTO): `bruto` = o que o PC mandou. Os tokens são só da rodada, então dizem quando descontar é impossível.
export function custoDaRodada(t, g, estimado = false, bruto = null) {
  const migrada = t.custoAcum === undefined, acum = migrada ? (t.gasto && t.gasto.custo_usd) || 0 : t.custoAcum;
  const mesma = migrada || t.custoSessao === (t.sessao || ''), continua = !estimado && acum > 0 && mesma && g.custo_usd >= acum;
  if (estimado) { if (migrada) { t.custoAcum = acum; t.custoSessao = t.sessao || ''; } return g.custo_usd; }
  if (on('GASTO_CERTO') && on('CUSTO_SESSAO') && !g.custo_usd) return 0;   // caiu no meio e mandou custo 0: a base continua a de antes
  const antigas = mesma ? t.custoAntes || [] : [], juntou = mesma && t.custoJuntou === true;
  t.custoAcum = g.custo_usd; t.custoSessao = t.sessao || '';
  if (on('GASTO_CERTO')) { t.custoAntes = (acum > 0 && mesma ? antigas.concat(acum) : []).slice(-6); t.custoJuntou = !!(bruto && bruto.partes > 1); }
  if (!on('CUSTO_SESSAO')) return g.custo_usd;
  const r4 = x => Math.round(x * 10000) / 10000, padrao = continua ? r4(g.custo_usd - acum) : g.custo_usd;
  const fx = on('GASTO_CERTO') ? faixaPelosTokens(bruto) : null;
  if (fx && !(acum > 0 && mesma) && !(bruto.partes > 1)) t.tabelaFora = g.custo_usd < fx.min * 0.9;   // a 1ª volta não cabe: a tabela de preço está velha
  const f = acum > 0 && mesma && !t.tabelaFora ? fx : null;
  if (!f) return padrao;
  const cabe = x => x >= f.min * 0.9 && x <= f.max * 1.2;
  if (continua ? padrao >= f.min * 0.9 : cabe(padrao)) return padrao;
  const outra = [...antigas].reverse().concat(0).filter(b => b <= g.custo_usd).map(b => r4(g.custo_usd - b)).find(cabe);   // voltou a um total mais velho, ou do zero
  if (outra !== undefined) return outra;
  return !continua && juntou ? r4(Math.min(g.custo_usd, f.max)) : padrao;   // o agente somou partes na dúvida e a base ficou alta: vale o máximo dos tokens
}
// O mínimo e o máximo que os tokens desta rodada custam, em US$ (entrada, saída, cache lido por milhão; cache novo = 1,25 a 2 x a
// entrada). Tabela pública de 25/12/2026, a mesma do agente; Haiku acima de 100 mil custa 5 x. Só desempata: nunca vira o gasto sozinha.
const PRECO = { fable: [8, 40, 0.2], opus: [4, 20, 0.2], sonnet: [2, 10, 0.1], haiku: [0.1, 0.5, 0.01] };
export function faixaPelosTokens(b) {
  const n = k => (b && Number.isFinite(+b[k]) && +b[k] > 0 ? +b[k] : 0), e = n('entrada'), s = n('saida'), cn = n('cache_novo'), cl = n('cache_lido');
  if (!(e + s + cn + cl)) return null;
  const nomes = Object.keys(PRECO).filter(k => String(b.modelo || '').toLowerCase().includes(k));
  if (!nomes.length) return null;   // modelo que não conheço: não desempato
  const conta = (p, x, c) => (e * p[0] + s * p[1] + cn * p[0] * c + cl * p[2]) * x / 1e6;
  return { min: Math.min(...nomes.map(k => conta(PRECO[k], 1, 1.25))), max: Math.max(...nomes.map(k => conta(PRECO[k], k === 'haiku' ? 5 : 1, 2))) };
}
// O total da tarefa: soma das voltas (o custo é só o novo de cada uma). O modelo é o da última.
export function somarNaTarefa(t, g, custo) {
  const a = t.gasto;
  if (!on('GASTO_CERTO') || !a) return { ...g, custo_usd: on('GASTO_CERTO') ? custo : g.custo_usd };
  const s = k => (a[k] || 0) + (g[k] || 0);
  return { custo_usd: Math.round((a.custo_usd + custo) * 10000) / 10000, rodadas: s('rodadas'), segundos: s('segundos'), tokens: s('tokens'), tokens_novos: s('tokens_novos'), modelo: g.modelo || a.modelo };
}
// A tarefa entra 1 vez em cada soma (total, PC, cliente, tipo); as voltas seguintes só somam o custo. true = primeira vez.
export function contaTarefa(t, chave) {
  if (!on('GASTO_CERTO')) return true;
  t.contada = Array.isArray(t.contada) ? t.contada : t.contada ? ['*'] : [];
  if (t.contada.includes('*') || t.contada.includes(chave)) return false;
  t.contada.push(chave);
  return true;
}
export function anotarVolta(t, g, custo, agora = Date.now()) {
  if (!on('CONTAR')) return;
  const v = t.voltaAberta;
  if (v) (t.voltasFeitas = (t.voltasFeitas || []).slice(-9)).push({ tipo: v.tipo, seg: Math.round((agora - v.em) / 1000), ...(g ? { custo } : {}) });
  delete t.voltaAberta;
}
export function abrirVolta(t, tipo, agora = Date.now()) { if (on('CONTAR')) t.voltaAberta = { tipo, em: agora }; }
export function textoVoltas(t) { return (t.voltasFeitas || []).map(v => v.tipo + ': ' + (Math.round(v.seg / 6) / 10).toString().replace('.', ',') + ' min' + (v.custo !== undefined ? ', US$ ' + v.custo.toFixed(2).replace('.', ',') : '')); }

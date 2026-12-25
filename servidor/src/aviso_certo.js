// Aviso certo e vigia do vigia (S5, 24/12). Antes: o aviso ficava marcado como "já avisado" ANTES de sair; se o ntfy
// recusava (429, 500, tempo esgotado) ele sumia calado. E um erro num passo do vigia derrubava todos os avisos da volta.
// Agora: (1) o que não saiu fica guardado (pcAvisoFila) e é tentado de novo com esperas cada vez maiores, no máximo uma
// rodada por vez para todos; quando o ntfy volta, dinheiro e perguntas recentes saem primeiro e o resto (e tudo com mais de 1 h) vai junto num aviso só;
// (2) cada passo do vigia é isolado (esteira.js) e passo quebrado há 10 min vira 1 aviso (no máximo 1 a cada 6 h);
// (3) se o relógio de 1 em 1 minuto parar, a fala dos PCs faz a volta no lugar dele e avisa; estado_pc mostra a saúde.
// Desligar tudo: ajustar_pc interruptor "AVISO_CERTO.ligado" valor false (volta a ser como antes).
import { deMadrugada } from './esteira.js';
export const AVISO_CERTO = { ligado: true, TEMPO_MS: 10e3, ESPERAS_MIN: [1, 2, 5, 10, 20, 30], GRANA_MIN: 5, VALE_MS: 12 * 3600e3, BOTAO_MS: 90 * 60e3, VELHO_MS: 60 * 60e3,
  MAX: 60, SOLTOS: 4, LINHAS: 15, PARADO_MS: 10 * 60e3, NO_LUGAR_MS: 2 * 60e3, CERTEZA: 3, REPETE_MS: 6 * 3600e3 };
const FILA = 'pcAvisoFila', SAUDE = 'pcVigiaSaude', MIN = 60e3;
const liga = () => AVISO_CERTO.ligado !== false;
const curtoE = e => String((e && e.message) || e || 'erro').replace(/\s+/g, ' ').slice(0, 100);
const lerFila = async s => { const f = (await s.get(FILA)) || {}; f.itens = f.itens || []; return f; };
const quem = i => i.o.tarefa ? 't' + i.o.tarefa : i.o.pc ? 'p' + i.o.pc : i.o.seq ? 's' + i.o.seq : 'h' + i.h;
// Falha que passa (vale tentar de novo): caiu a rede, tempo esgotado, 408, 429, 5xx. Os outros 4xx são recusa de vez.
// 25/12: o ntfy diz por que recusou ({ code, error }). 42908 = acabou a cota do dia; 42901 = pedidos demais; a cota é por endereço de
// internet, e o deste servidor é dividido com muita gente. O texto é do próprio ntfy, curto, sem o canal nem o aviso.
export async function motivoNtfy(r) {
  try {
    const x = JSON.parse((await r.text()).slice(0, 2000)), t = String(x.error || '').replace(/https?:\S+/g, '').replace(/[^\w ,.:()-]/g, '').trim().slice(0, 90);
    const volta = Number(r.headers && r.headers.get && r.headers.get('retry-after')) || 0;
    return (Number(x.code) ? ' (' + Number(x.code) + (t ? ': ' + t : '') + ')' : '') + (volta ? ', tentar em ' + Math.ceil(volta / 60) + ' min' : '');
  } catch (e) { return ''; }
}
const passa = r => r.caiu || r.status === 408 || r.status === 429 || r.status >= 500;
async function tenta(manda) { try { return (await manda()) || { ok: true }; } catch (e) { return { erro: curtoE(e), caiu: true }; } }

function guarda(f, item, agora) {
  f.itens = f.itens.filter(i => quem(i) !== quem(item)).concat(item);   // o novo da mesma tarefa/PC troca o preso
  while (f.itens.length > AVISO_CERTO.MAX) { const n = f.itens.findIndex(i => !i.grana); f.itens.splice(n < 0 ? 0 : n, 1); f.perdidos = (f.perdidos || 0) + 1; f.perdeuEm = agora; }
}
function espera(f, agora) { const e = AVISO_CERTO.ESPERAS_MIN; f.tent = (f.tent || 0) + 1; f.falhou = agora; let m = e[Math.min(f.tent, e.length) - 1]; if (f.itens.some(i => i.grana)) m = Math.min(m, AVISO_CERTO.GRANA_MIN); f.proxima = agora + m * MIN; }

// Todo aviso dos PCs passa por aqui (ParteDoPC.avisar). item = { h, texto, titulo, o, grana }. esquece() tira a marca de "já avisado".
export async function mandarCerto(P, manda, item, esquece) {
  const s = P.s, agora = Date.now();
  let f;
  try {   // a fila não abre ou não grava: manda direto, como antes (a proteção nova nunca cala um aviso)
  f = await lerFila(s);
  const t = item.o.tarefa ? (await P.tarefas()).find(x => x.id === item.o.tarefa) : null;
  item = { ...item, em: agora, ...(t ? { estado: t.estado } : {}), indo: agora };
  guarda(f, item, agora); await s.put(FILA, f);   // escreve antes de mandar: se o servidor reiniciar no meio, não se perde
  } catch (e) { return manda(); }
  const segura = !item.grana && f.falhou && agora - f.falhou < MIN;   // acabou de falhar: não insiste, entra na fila (dinheiro tenta sempre)
  const r = segura ? { erro: 'o ntfy acabou de falhar', caiu: true } : await tenta(manda);
  try { f = await lerFila(s); } catch (e) { return r; }
  const meu = f.itens.find(i => i.h === item.h && i.em === agora);
  const tira = () => { f.itens = f.itens.filter(i => i !== meu); };
  if (!r.erro) { tira(); delete f.falhou; delete f.desde; f.tent = 0; f.proxima = 0; }   // voltou: os presos saem na próxima volta
  else if (passa(r)) { if (meu) delete meu.indo; if (!segura) { espera(f, agora); f.motivo = curtoE(r.erro); f.desde = f.desde || agora; } }
  else if (r.status && meu && item.o.actions) { delete meu.indo; meu.o = { ...meu.o }; delete meu.o.actions; if (!(f.proxima > agora)) f.proxima = agora; }   // recusou: 1 vez sem os botões
  else { tira(); if (r.status) { f.perdidos = (f.perdidos || 0) + 1; f.perdeuEm = agora; } if (esquece) await esquece(); }
  await s.put(FILA, f);
  return r.erro && f.itens.includes(meu) ? { ...r, guardado: true } : r;
}

// Uma vez por volta do vigia: tenta os presos, se já deu a hora.
export async function soltarPresos(P, agora = Date.now()) {
  if (!liga()) return 0;
  const s = P.s, f = await lerFila(s), antes = f.itens.length;
  if (!antes || agora < (f.proxima || 0)) return 0;
  const lista = await P.tarefas();
  f.itens = f.itens.filter(i => {
    if (i.estado === 'pergunta') { const t = lista.find(x => x.id === i.o.tarefa); if (!t || t.estado !== 'pergunta') return false; }   // já respondida
    if (agora - i.em <= AVISO_CERTO.VALE_MS) return true;
    f.perdidos = (f.perdidos || 0) + 1; f.perdeuEm = agora; return false;
  });
  const prontos = f.itens.filter(i => !i.indo || agora - i.indo > MIN);   // indo há mais de 1 min = o servidor reiniciou no meio
  const nota = i => i.grana ? 2 : i.estado === 'pergunta' ? 1 : 0;
  prontos.sort((a, b) => nota(b) - nota(a) || a.em - b.em);
  // 25/12: a cota do dia acabou e 17 ficaram presos por horas. O que atrasou mais de 1 h não toca um por um: vai num resumo só, com
  // dinheiro e pergunta em cima. Só o recente (e, se forem muitos, só dinheiro e pergunta) ainda sai sozinho.
  const velho = i => prontos.length > 1 && agora - i.em > AVISO_CERTO.VELHO_MS, novo = prontos.filter(i => !velho(i));
  const sos = prontos.length <= AVISO_CERTO.SOLTOS ? novo : novo.filter(nota).slice(0, AVISO_CERTO.SOLTOS), resto = prontos.filter(i => !sos.includes(i));
  const rodada = sos.map(i => { const o = { ...i.o, repique: true }; if (agora - i.em > AVISO_CERTO.BOTAO_MS) delete o.actions; return { i: [i], texto: i.texto, titulo: i.titulo, o }; });
  if (resto.length) rodada.push({ i: resto, titulo: 'Avisos que atrasaram (' + resto.length + ')', o: { repique: true, prioridade: resto.some(nota) ? 4 : 3, seq: 'atrasados-' + Math.min(...resto.map(i => i.em)) },
    texto: resto.slice(0, AVISO_CERTO.LINHAS).map(i => '• ' + i.titulo.slice(0, 50) + ': ' + i.texto.replace(/\s+/g, ' ').slice(0, 110)).join('\n') +
      (resto.length > AVISO_CERTO.LINHAS ? '\n• e mais ' + (resto.length - AVISO_CERTO.LINHAS) + ' (peça ao Claude: o que terminou nos PCs)' : '') });
  const fora = new Set(); let caiu = false, saiu = 0;
  for (const x of rodada) {
    const r = await tenta(() => P.avisar(x.texto, x.titulo, x.o));
    if (!r.erro) { x.i.forEach(i => fora.add(i.h + i.em)); saiu++; continue; }
    if (passa(r)) { caiu = true; f.motivo = curtoE(r.erro); f.desde = f.desde || agora; break; }
    x.i.forEach(i => { if (x.o.actions) delete i.o.actions; else { fora.add(i.h + i.em); f.perdidos = (f.perdidos || 0) + 1; f.perdeuEm = agora; } });
  }
  const novos = (await lerFila(s)).itens.filter(n => !f.itens.some(i => i.h === n.h && i.em === n.em) && n.em >= agora);   // entrou enquanto mandava
  f.itens = f.itens.filter(i => !fora.has(i.h + i.em)).concat(novos);
  if (caiu) espera(f, agora); else { f.tent = 0; f.proxima = 0; delete f.falhou; delete f.desde; }
  await s.put(FILA, f);
  return saiu;
}

// ---------------------------------------------------------------- vigia do vigia
// Roda a volta, solta os presos e anota a saúde. origem 'pc' = o relógio parou e a fala de um PC fez a volta no lugar dele.
export async function passada(P, roda, origem) {
  if (!liga()) { if (!P.semSaude) { P.semSaude = true; try { await P.s.delete(SAUDE); } catch (e) { P.semSaude = false; } } return roda(); }   // religado depois, não conta as horas desligado como relógio parado
  P.semSaude = false;
  const agora = Date.now(); let r = null, erro = null;
  try { r = await roda(); } catch (e) { erro = e; }
  const caiu = erro ? [{ passo: 'começo da volta', erro: curtoE(erro) }] : [...(r.falhas || [])];
  if (!erro && typeof r.ideias === 'string') caiu.push({ passo: 'ideias', erro: r.ideias.slice(0, 100) });
  try {
    const v = (await P.s.get(SAUDE)) || { cron: agora, boa: agora };
    const semCron = agora - v.cron;
    if (origem !== 'pc') { v.cron = agora; delete v.semCron; } else v.semCron = (v.semCron || 0) + 1;
    v.passada = agora; const velhos = v.passos || {}; v.passos = {};
    for (const c of caiu) v.passos[c.passo] = { desde: (velhos[c.passo] || {}).desde || agora, erro: c.erro };
    if (!caiu.length) v.boa = agora;
    const ruins = Object.entries(v.passos).filter(([, p]) => agora - p.desde >= AVISO_CERTO.PARADO_MS);
    let a = null;
    if (origem === 'pc' && v.semCron >= AVISO_CERTO.CERTEZA) a = { k: 'avisouCron', t: 'Vigia dos PCs: o relógio parou', x: 'O relógio do servidor não roda há ' + Math.round(semCron / MIN) + ' min. Enquanto isso, confiro quando os PCs falam comigo. Avise o Claude: "veja o vigia dos PCs".' };
    else if (ruins.length) a = { k: 'avisouPasso', t: 'Vigia dos PCs com defeito', x: 'Não consigo fazer há ' + Math.round((agora - Math.min(...ruins.map(([, p]) => p.desde))) / MIN) + ' min: ' + ruins.map(([n, p]) => n + ' (' + p.erro + ')').join(', ').slice(0, 300) + '. ' + (erro ? 'Nenhum aviso do vigia sai até consertar.' : 'O resto segue normal.') + ' Avise o Claude: "veja o vigia dos PCs".' };
    const avisa = a && agora - (v[a.k] || 0) >= AVISO_CERTO.REPETE_MS;
    if (avisa) v[a.k] = agora;
    await P.s.put(SAUDE, v);
    if (avisa) await P.avisar(a.x, a.t, { seq: 'vigia', prioridade: deMadrugada(agora) ? 2 : 3 });
  } catch (e) { /* sem saúde anotada: estado_pc mostra a última que valeu */ }
  try { await soltarPresos(P, agora); } catch (e) { /* tenta na próxima volta */ }
  if (erro) throw erro;
  return r;
}

// A cada fala de um PC (olha no máximo 1 vez por minuto): relógio parado há mais de 10 min → faz a volta aqui.
export async function relogioParado(P) {
  const agora = Date.now();
  if (!liga() || agora - (P.olhouVigia || 0) < MIN) return false;
  P.olhouVigia = agora;
  const v = await P.s.get(SAUDE);
  if (!v || agora - v.cron < AVISO_CERTO.PARADO_MS || agora - v.passada < AVISO_CERTO.NO_LUGAR_MS) return false;
  await P.vigiar(undefined, 'pc');
  return true;
}

export async function saudeVigia(P, hora) {
  if (!liga()) return {};
  const agora = Date.now(), v = await P.s.get(SAUDE), f = await lerFila(P.s);
  if (!v) return { vigia: { ultima_passada_boa: 'ainda não rodou' } };
  const passos = Object.entries(v.passos || {}), n = ms => Math.round((agora - ms) / MIN), perdidos = agora - (f.perdeuEm || 0) < 24 * 3600e3 ? f.perdidos : 0;
  const presos = f.itens.filter(i => !i.indo || agora - i.indo > MIN).length;
  const at = [agora - v.cron > AVISO_CERTO.PARADO_MS ? 'O relógio do servidor não roda há ' + n(v.cron) + ' min.' : agora - v.boa > AVISO_CERTO.PARADO_MS ? 'Sem passada boa há ' + n(v.boa) + ' min.' : '',
    f.falhou ? 'O aviso ao celular está falhando' + (f.motivo ? ': ' + f.motivo : '') + (f.desde ? ', há ' + n(f.desde) + ' min' : '') + '.' : ''].filter(Boolean).join(' ');
  return { vigia: { ultima_passada_boa: hora(v.boa), ...(at ? { atencao: at } : {}), ...(passos.length ? { passos_com_erro: Object.fromEntries(passos.map(([k, p]) => [k, p.erro + ' (há ' + n(p.desde) + ' min)'])) } : {}),
    ...(presos ? { avisos_presos: presos } : {}), ...(perdidos ? { avisos_que_nao_chegaram: perdidos } : {}) } };
}

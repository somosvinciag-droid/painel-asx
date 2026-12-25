// Tarefa que vence (25/12/2026). Pedido guardado com o PC desligado vale 6 h. Provado no teste/vence.teste.mjs contra o código de antes:
//  1. ao mandar, ninguém dizia até que hora ela espera; vencida, seguia "na fila" até o PC ligar, e o celular nunca avisava.
//  2. a que esperou a tela (ou a memória) mais de 6 h com o PC LIGADO morria dizendo "com o PC desligado".
// Agora: só vence com o PC 6 h fora do ar; fecha na hora certa, com o motivo; 1 aviso perto de vencer e 1 ao vencer, sempre juntando
// as que caem perto; de noite (SILENCIO, 23 às 7 h) espera a manhã, menos a urgente. Nada é mandado de novo sozinho.
// Desligar: ajustar_pc { interruptor: "VENCE.ligado", valor: false } (volta ao de antes).
import { VIGIA, SILENCIO, deMadrugada, horaBRnum, diaBR, curto, idade, pcDele, falaDeEsperaUso, ehUrgente } from './esteira.js';
import { comDinheiroOuPublica, semAcento } from './ideias.js';
const SEM_VOLTA = /\b(public|pag(ar|o|a|ue|amento)\b|compr|apag|exclu|delet|remov|envi|impulsion|post(ar|o|e|a)\b)/;

const MIN = 60e3, H = 60 * MIN;
// ANTES_MS: aviso antes de vencer. JUNTA_MS: ao avisar, leva junto as que vencem até aqui. ESPERA_MS: PC ligado e ela sem começar há
// tanto tempo = 1 aviso com o motivo. JUNTA_FIM_MS: a vencida espera a vizinha que vence até aqui (no máximo o dobro). RELOGIO_MS: o vigia passou há pouco.
export const VENCE = { ligado: true, VALE_MS: 6 * H, ANTES_MS: H, JUNTA_MS: 3 * H, ESPERA_MS: 5 * H, JUNTA_FIM_MS: 30 * MIN, RELOGIO_MS: 5 * MIN, MOSTRA: 5, CHAVE: 'pcVence' };

const urge = t => t.urgente === true || (typeof t.urgente !== 'boolean' && ehUrgente(t, t.texto || ''));
const pcDe = t => t.pc || 'pc1';
const nomePc = pc => pc ? pc.apelido || pc.nome : 'PC';
export function horario(ms, agora = Date.now()) {
  const d = new Date(ms - 3 * H).toISOString();
  return d.slice(11, 13) + 'h' + d.slice(14, 16) + (diaBR(ms) === diaBR(agora) ? '' : ' de ' + d.slice(8, 10) + '/' + d.slice(5, 7));
}
// A que hora ela vence se o PC não voltar: 6 h do pedido (ou da continuação guardada) ou da última fala do PC, o que for depois.
export function prazoDe(t, item, visto) { return Math.max((item || t.item || t).criado || t.criado || 0, visto || 0) + VENCE.VALE_MS; }
// Pode vencer pelo relógio: na fila, e não é a do agente do contra nem resposta dele guardada esperando a tela (essa sai com hora nova).
const vencivel = t => t.estado === 'fila' && !t.contra && !(t.aguardando && t.continuar);

// Juiz 25/12: pedido ou "sim" que publica, paga, apaga ou mexe em campanha não sai horas depois, nem com o PC ligado (esperou a tela).
// Pausar/desligar continua saindo: atrasado ainda é o que ele quer.
export function velhaDeRisco(t, agora = Date.now()) {
  if (!VENCE.ligado || agora - Math.max(t.criado || 0, t.paradoDesde || 0, (t.recomeco || {}).em || 0) < VENCE.VALE_MS) return false;
  const x = (t.texto || '') + '\n' + (t.continuar || t.recomeco ? t.resposta || '' : '') + '\n' + (t.continuar || '');
  return !/^\W*(paus|deslig|desativ|suspend|par[ae]r?\b)/i.test(t.texto || '') && (comDinheiroOuPublica({ texto: x }) || SEM_VOLTA.test(semAcento(x)));
}

// Ao mandar (e no ver_tarefa_pc): até quando ela espera. '' = nada a dizer.
export async function textoPrazo(P, t, curta = false, agora = Date.now()) {
  if (!VENCE.ligado || !vencivel(t)) return '';
  const visto = (await P.s.get('pcVisto:' + pcDe(t))) || 0;
  if (agora - visto < VIGIA.OFFLINE_MS) return t.aguardando ? velhaDeRisco(t, Infinity) ? 'Mexe em publicação, dinheiro ou campanha: se esperar a tela mais de 6 h, não sai sozinha.' : 'Com o PC ligado não vence. Se ele desligar, vale mais 6 h.' : '';
  const item = ((await P.s.get('pcFila:' + pcDe(t))) || []).find(x => x.id === t.id && x.tipo !== 'cancelar');
  if (curta) return ' Vale até ' + horario(prazoDe(t, item, visto), agora) + '; depois vence sem ser feita.';
  return 'O PC está sem sinal' + (visto ? ' desde ' + horario(visto, agora) : '') + '. Ela espera até ' + horario(prazoDe(t, item, visto), agora) + '; se ele não ligar até lá, vence sem ser feita' + (t.interna ? '.' : ' e aviso no celular.');
}

// O PC voltou e o pedido tem mais de 6 h, mas o relógio não o venceu: o PC estava ligado (esperou a tela, a memória ou uma vaga). Vai
// de novo para a entrega, com a hora de agora. Sem o relógio passando, na dúvida vence como antes.
export async function aindaVale(P, t, item, agora = Date.now()) {
  if (!VENCE.ligado || velhaDeRisco(t, agora)) return false;
  const v = (await P.s.get(VENCE.CHAVE)) || {};
  if (agora - (v.rodou || 0) > VENCE.RELOGIO_MS) return false;
  const k = 'pcFila:' + pcDe(t), fila = (await P.s.get(k)) || [];
  await P.s.put(k, [{ ...item, criado: agora }].concat(fila.filter(x => x.id !== t.id || x.tipo === 'cancelar')));
  return true;
}

// O texto da tarefa vencida; guarda o aviso para o vigia mandar (interna não avisa).
export async function textoVenceu(P, t, agora = Date.now()) {
  if (!VENCE.ligado) return 'A tarefa ficou guardada mais de 6 horas com o PC desligado e venceu. Mande de novo.';
  const v = (await P.s.get(VENCE.CHAVE)) || {}, pc = (await P.pcs()).find(p => p.id === pcDe(t)), visto = (await P.s.get('pcVisto:' + pcDe(t))) || 0;
  const fora = agora - visto >= VIGIA.OFFLINE_MS;   // PC que acabou de voltar já trocou o "visto"
  const espTela = t.aguardando && !fora ? idade(agora - (t.paradoDesde || t.criado)) : t.pegouTela && t.pegouTela - t.criado > H ? idade(t.pegouTela - t.criado) : '', recebeu = t.entregue || t.reentregas;
  // Sem o relógio e com o PC já de volta não dá para saber se ele ficou fora: diz só o que é certo.
  const motivo = fora || (!espTela && !recebeu) ? 'o ' + nomePc(pc) + ' ficou sem sinal (desligado ou sem internet)' + (fora && visto ? ' desde ' + horario(visto, agora) : '')
    : espTela ? 'esperou a vez na tela por ' + espTela : 'o ' + nomePc(pc) + ' recebeu e não começou';
  if (!t.interna && pcDele(pc)) {
    v.fim = (v.fim || []).filter(x => x.id !== t.id).concat({ id: t.id, texto: curto(t.texto), motivo, em: agora, urgente: urge(t) }).slice(-40);
    await P.s.put(VENCE.CHAVE, v);
  }
  return 'Venceu sem ser feita às ' + horario(agora, agora) + ': ' + motivo + ' e o pedido guardado vale 6 h.' + (fora && espTela ? ' Antes esperou a tela por ' + espTela + '.' : '') +
    (recebeu ? ' O PC chegou a receber e não disse que começou: confira antes se algo foi feito.' : '') +
    ' Para fazer agora: mande uma tarefa NOVA com o mesmo pedido (ver_tarefa_pc com este id e completo = true mostra ele inteiro), não responda nesta.';
}

// Por que a tarefa ainda não começou, com o PC ligado.
function motivoEspera(t, info, lista) {
  if (t.aguardando && t.esperaConta) return 'outra tarefa está usando a mesma conta';
  if (t.aguardando) {
    const dono = lista.find(x => x.id !== t.id && pcDe(x) === pcDe(t) && x.usa && !x.t.aguardando && ['fila', 'rodando'].includes(x.t.estado));
    return 'a tela está com outra tarefa' + (dono ? ' ("' + curto(dono.t.texto, 40) + '")' : '');
  }
  if (falaDeEsperaUso(info.aviso || '')) return 'o PC está em uso, em pausa até o mouse parar';
  if (typeof info.livres === 'number' && info.livres <= 0) return 'o PC está sem vaga' + (info.rodando ? ' (' + info.rodando + ' rodando)' : '');
  if (info.ram_pct > 85) return 'a memória do PC está em ' + info.ram_pct + '%';
  return 'o PC recebeu e ainda não começou';
}

const rol = (l, linha) => l.slice(0, VENCE.MOSTRA).map(linha).join('\n') + (l.length > VENCE.MOSTRA ? '\n• e mais ' + (l.length - VENCE.MOSTRA) : '');

// De minuto em minuto, depois do vigiar(): vence na hora certa e manda os avisos, juntos.
export async function vigiarVence(P, agora = Date.now()) {
  if (!VENCE.ligado) return null;
  const feito = { venceu: [], perto: [], espera: [], avisou: [] };
  const pcs = await P.pcs(), info = {};
  for (const pc of pcs) info[pc.id] = { pc, visto: (await P.s.get('pcVisto:' + pc.id)) || 0, i: (await P.s.get('pcInfo:' + pc.id)) || {}, fila: (await P.s.get('pcFila:' + pc.id)) || [] };
  let lista = await P.tarefas();
  const itemDe = t => info[pcDe(t)].fila.find(x => x.id === t.id && x.tipo !== 'cancelar');
  const fora = t => agora - info[pcDe(t)].visto >= VIGIA.OFFLINE_MS;
  const prazo = t => prazoDe(t, itemDe(t), info[pcDe(t)].visto);
  const naFila = lista.filter(t => info[pcDe(t)] && vencivel(t));
  const venceu = naFila.filter(t => fora(t) && agora >= prazo(t));
  if (venceu.length) {
    const ids = new Set(venceu.map(t => t.id));
    for (const [id, x] of Object.entries(info)) if (x.fila.some(y => ids.has(y.id) && y.tipo !== 'cancelar')) await P.s.put('pcFila:' + id, x.fila.filter(y => !ids.has(y.id) || y.tipo === 'cancelar'));
    await P.marcarEntregues([], venceu.map(t => ({ tipo: 'nova', id: t.id })), true);
    lista = await P.tarefas();
    for (const t of lista) if (ids.has(t.id)) P.avisarMudanca(t.id, t);
    feito.venceu = [...ids];
  }
  const v = (await P.s.get(VENCE.CHAVE)) || {}, antes = v.rodou || 0;
  v.rodou = agora; v.ja = v.ja || {}; v.fim = v.fim || [];
  const abertas = new Set(lista.filter(t => t.estado === 'fila').map(t => t.id));
  for (const id of Object.keys(v.ja)) if (!abertas.has(id)) delete v.ja[id];
  const dele = naFila.filter(t => abertas.has(t.id) && !t.interna && pcDele(info[pcDe(t)].pc));
  const quieto = deMadrugada(agora), pode = x => !quieto || (x.texto && x.estado ? urge(x) : !!x.urgente);
  // Última hora acordado: o que vence de noite (até 1 h depois de ele acordar) avisa já.
  const limite = horaBRnum(agora) === (SILENCIO.de + 23) % 24 ? Math.max(VENCE.ANTES_MS, (24 - SILENCIO.de + SILENCIO.ate + 1) * H) : VENCE.ANTES_MS;
  const mandar = async (texto, titulo, l) => {
    try { const r = await P.avisar(texto, titulo, l.some(x => x.estado ? urge(x) : x.urgente) ? { urgente: true } : { prioridade: 3 }); if (r && !r.guardado && (r.erro || r.repetido)) return false; } catch (e) { return false; }   // não saiu: tenta no próximo minuto
    feito.avisou.push(titulo);
    return true;
  };
  // Perto de vencer (só com o PC fora do ar: com ele ligado não vence).
  const perto = dele.filter(t => !v.ja[t.id] && fora(t) && pode(t)).sort((a, b) => prazo(a) - prazo(b));
  if (perto.some(t => prazo(t) - agora <= limite && agora - t.criado >= H)) {
    const l = perto.filter(t => prazo(t) - agora <= Math.max(limite, VENCE.JUNTA_MS)), nomes = [...new Set(l.map(t => pcDe(t)))];
    if (await mandar(rol(l, t => '• ' + curto(t.texto) + ' (' + nomePc(info[pcDe(t)].pc) + ', vence ' + horario(prazo(t), agora) + ', id ' + t.id + ')') +
      '\nMotivo: ' + nomes.map(id => nomePc(info[id].pc) + ' sem sinal' + (info[id].visto ? ' desde ' + horario(info[id].visto, agora) : '')).join('; ') + '. Se ligar antes, começam sozinhas.',
    l.length === 1 ? '1 tarefa vai vencer' : l.length + ' tarefas vão vencer', l)) for (const t of l) { v.ja[t.id] = agora; feito.perto.push(t.id); }
  }
  // PC ligado e ela sem começar há horas: não vence, mas ele fica sabendo por quê (uma vez).
  const desde = t => Math.max(t.criado || 0, (t.item || {}).criado || 0, t.paradoDesde || 0);
  // PC cheio e fila da memória já têm aviso próprio: a que está no PC só entra se nenhum dos dois saiu.
  const cheio = ((await P.s.get('pcVigia')) || {}).cheio || {}, mem = (await P.s.get('pcFilaMemoria')) || {};
  const contada = t => !t.aguardando && (agora - (cheio[pcDe(t)] || 0) < 12 * H || agora - ((mem[pcDe(t)] || {}).em || 0) < 12 * H);
  const lentas = dele.filter(t => !v.ja[t.id] && !fora(t) && (t.aguardando || t.entregue) && !quieto && !contada(t));
  if (lentas.some(t => agora - desde(t) >= VENCE.ESPERA_MS)) {
    const l = lentas.filter(t => agora - desde(t) >= VENCE.ESPERA_MS - VENCE.JUNTA_MS), uso = lista.map(t => ({ id: t.id, pc: t.pc, usa: P.usaTela(t), t }));
    if (await mandar(rol(l, t => '• ' + curto(t.texto) + ' (' + nomePc(info[pcDe(t)].pc) + ', há ' + idade(agora - desde(t)) + ', id ' + t.id + '): ' + motivoEspera(t, info[pcDe(t)].i, uso)) +
      '\nCom o PC ligado não vencem: começam sozinhas na vez delas.', l.length === 1 ? '1 tarefa esperando há horas' : l.length + ' tarefas esperando há horas', l)) for (const t of l) { v.ja[t.id] = agora; feito.espera.push(t.id); }
  }
  // Vencidas: um aviso só, com as que vencem logo em seguida.
  const fim = v.fim.filter(pode);
  if (fim.length && (quieto || agora - Math.min(...fim.map(x => x.em)) >= 2 * VENCE.JUNTA_FIM_MS || !dele.some(t => fora(t) && prazo(t) - agora <= VENCE.JUNTA_FIM_MS))) {
    if (await mandar(rol(fim, x => '• ' + x.texto + ' (' + x.motivo + ', id ' + x.id + ')') +
      '\nNão foram feitas (o pedido guardado vale 6 h). Quer mesmo assim? Diga ao Claude: "manda de novo a ' + fim[0].id + '"' + (fim.length > 1 ? ' (ou "manda de novo todas as que venceram")' : '') + '.',
    fim.length === 1 ? '1 tarefa venceu' : fim.length + ' tarefas venceram', fim)) v.fim = v.fim.filter(x => !fim.includes(x));
  }
  await P.s.put(VENCE.CHAVE, v);
  if (!antes) feito.primeira = true;
  return feito;
}

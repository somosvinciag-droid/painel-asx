// Fila parada com a memória do PC cheia (25/12). Fato de 24/12: PCs com 91% e 97%, tarefas paradas por horas, nenhum aviso.
// Quem segura é o conector (motivo_espera): com ALGO rodando e a memória acima de 85%, a próxima espera. Com NADA rodando
// ele começa uma mesmo cheio, uma de cada vez. O servidor não solta nem cancela nada aqui: só diz o motivo certo
// (motivoMemoria) e avisa o Leonardo UMA vez por parada (vigiarMemoria, chamado pelo vigiar() de minuto em minuto).
// Desligar: FILA_MEMORIA.ligado = false (volta ao de antes).
import { VIGIA, esperandoVaga, filaVaga, pcCheio, pcDele, horaBRnum, curto, idade } from './esteira.js';

// DEPOIS_MIN: espera que vira aviso. A mesma tarefa parada nunca avisa de novo; DE_NOVO_MIN: outra tarefa parada
// nesse PC avisa, mas não antes disto.
// SEM_COMECAR_MS: com nada rodando o conector começa em segundos; passou disto, a memória não é o motivo.
export const FILA_MEMORIA = { ligado: true, DEPOIS_MIN: 20, DE_NOVO_MIN: 240, SEM_COMECAR_MS: 2 * 60e3, CHAVE: 'pcFilaMemoria' };

const cheia = (info, pct, agora) => !!info && info.ram_pct > pct && agora - (info.recebido || 0) < VIGIA.OFFLINE_MS;
// O PC falou DEPOIS de receber a tarefa e disse que não tem nada rodando (o número de antes da entrega não vale).
const nadaRodando = (t, info) => info.rodando === 0 && (info.recebido || 0) > (t.entregue || 0);

// Texto do "esperando" de uma tarefa na fila, ou null (não é a memória, ou ainda é cedo).
export function motivoMemoria(t, info, pct, nomePc, agora = Date.now()) {
  if (!cheia(info, pct, agora)) return null;
  const ha = Math.round((agora - t.criado) / 60000);
  if (FILA_MEMORIA.ligado === false || info.rodando !== 0) return 'a memória do ' + nomePc + ' (' + info.ram_pct + '% em uso, esperando há ' + ha + ' min): começa sozinha quando liberar' +
    (FILA_MEMORIA.ligado !== false && info.rodando > 0 ? ' ou quando acabar o que roda lá (' + info.rodando + ')' : '');
  if (!esperandoVaga(t) || !nadaRodando(t, info) || agora - t.entregue < FILA_MEMORIA.SEM_COMECAR_MS) return null;
  return 'o ' + nomePc + ' recebeu há ' + Math.round((agora - t.entregue) / 60000) + ' min e não começou, com nada rodando lá. Não é a memória (' + info.ram_pct + '%): com nada rodando ele começa mesmo cheio. Confira o conector desse PC';
}

export async function vigiarMemoria(P, pct, agora = Date.now()) {
  if (FILA_MEMORIA.ligado === false) return null;
  const lido = await P.s.get(FILA_MEMORIA.CHAVE), antes = lido && typeof lido === 'object' && !Array.isArray(lido) ? lido : {}, v = structuredClone(antes), saiu = [];
  const lista = await P.tarefas(), h = horaBRnum(agora);
  for (const pc of await P.pcs()) {
    const x = v[pc.id], fila = filaVaga(lista, pc.id).filter(t => !t.interna);
    if (x && (agora - x.em < FILA_MEMORIA.DE_NOVO_MIN * 60e3 || fila.some(t => t.id === x.id))) continue;   // já avisou desta parada
    if (x) delete v[pc.id];
    if (!fila.length) continue;
    const info = await P.s.get('pcInfo:' + pc.id);
    if (!pcDele(pc) || !cheia(info, pct, agora) || pcCheio(info, agora)) continue;                    // sem vaga e fora do ar têm aviso próprio
    const velha = fila.reduce((a, b) => (b.entregue < a.entregue ? b : a)), ha = agora - velha.entregue;
    if (ha < FILA_MEMORIA.DEPOIS_MIN * 60e3 || h < VIGIA.PERG_MANHA || h >= VIGIA.PERG_NOITE) continue;  // dormindo: sai às 7 h
    const nome = pc.apelido || pc.nome, parado = nadaRodando(velha, info);
    const quais = (fila.length > 1 ? fila.length + ' tarefas esperam, a mais velha' : 'Uma tarefa espera') + ' há ' + idade(ha) + ': "' + curto(velha.texto) + '" (id ' + velha.id + ').';
    const texto = quais + '\n' + (parado
      ? 'Não tem nada rodando lá e mesmo assim ela não começou (memória em ' + info.ram_pct + '%). Peça ao Claude para conferir esse PC.'
      : 'Motivo: memória em ' + info.ram_pct + '%' + (info.rodando > 0 ? ' com ' + info.rodando + ' rodando' : '') + '. Começa sozinha quando essa acabar ou a memória baixar. Para andar antes, feche abas do Chrome que não usa (nunca o "Claude no PC").');
    // Marca ANTES de mandar: se a anotação não grava, nada sai (depois de mandar, o aviso se repetiria a cada minuto).
    v[pc.id] = { em: agora, id: velha.id }; await P.s.put(FILA_MEMORIA.CHAVE, v);
    let r; try { r = await P.avisar(texto, nome + (parado ? ': fila parada' : ': fila esperando a memória'), { seq: 'memoria-' + pc.id, prioridade: 3 }); } catch (e) { r = { erro: 1 }; }
    if (r && (r.erro || r.repetido)) { delete v[pc.id]; await P.s.put(FILA_MEMORIA.CHAVE, v); continue; }   // não saiu: tenta no próximo minuto
    saiu.push(pc.id);
  }
  if (JSON.stringify(v) !== JSON.stringify(antes)) await P.s.put(FILA_MEMORIA.CHAVE, v);
  return saiu;
}

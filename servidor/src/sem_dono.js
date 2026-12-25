// Tarefa sem dono (24/12/2026): o PC cai, volta, reinicia, ou o fim chega duas vezes ou atrasado. Sem IA.
// Provado no teste/sem_dono.teste.mjs contra o código de antes:
//  1. mais de 20 tarefas guardadas com o PC fora: as mais velhas saíam da entrega e ficavam "na fila" para sempre (e a de
//     tela segurava a vez da tela). Agora voltam para a entrega na busca seguinte.
//  2. o mesmo fim reenviado, sem gasto junto: reabria pergunta já respondida ou fechava como erro a que já estava tentando
//     de novo. Agora o repetido é ignorado enquanto a rodada nova não deu sinal.
//  3. tarefa cancelada, já feita ou mudada de PC ainda saía da entrega guardada e o PC fazia. Agora não sai.
//  4. o PC recebeu, reiniciou e o pedido saía de novo igual. Agora vai com o aviso de conferir antes o que já foi feito.
//  5. a que esperou a vez da tela mais de 6 h com o PC LIGADO vencia como "PC desligado".
//  6. o "cancelar" que se perdia no caminho nunca era repetido: o PC seguia trabalhando numa tarefa cancelada.
// Desligar: ajustar_pc { interruptor: "SEM_DONO.ligado", valor: false }.
import { podeRepetir } from './ideias.js';
import { ehComando } from './comando.js';

export const SEM_DONO = { ligado: true, ESPERA_MS: 90e3, NOVO_FIM_MS: 3 * 60e3, CANCELAR_MAX: 3 };
export const AVISO_JA_RECEBIDA = '\n\nATENÇÃO: este PC já tinha recebido este pedido e reiniciou; ele pode já ter começado. Antes de agir, confira como ' +
  'está (tela, arquivo ou painel). O que já foi publicado, enviado, pago ou salvo NÃO se repete: siga só com o que falta e diga o que já estava feito.';

const abertas = ['fila', 'rodando'];
const noPc = (t, id) => (t.pc || 'pc1') === id;

// O sinal de vida desta entrega ainda não foi anotado (o de antes não prova que ESTA chegou).
export const faltaSinal = t => SEM_DONO.ligado && (t.vivo || 0) < (t.entregue || 0);

// Estava "na fila" sem entrega guardada nem feita: ninguém ia entregar.
export function orfa(t, agora = Date.now()) {
  return SEM_DONO.ligado && t.estado === 'fila' && !t.entregue && !t.aguardando && !t.contra && agora - Math.max(t.atualizado || 0, t.criado || 0) > SEM_DONO.ESPERA_MS;
}

// O item de reentrega. Só leva o aviso se o PC chegou a dizer que tinha a tarefa e ela não é só leitura.
export function itemDeNovo(t, item) {
  if (!SEM_DONO.ligado || !t.entregue || (t.vivo || 0) < t.entregue || ehComando(t) || podeRepetir(t) || String(item.texto).includes(AVISO_JA_RECEBIDA)) return item;
  return { ...item, texto: item.texto + AVISO_JA_RECEBIDA };
}

// O que ainda pode sair para o PC: pedido de tarefa já entregue, cancelada, sumida ou que foi para outro PC não sai. Cancelar
// sempre sai. (erro e pergunta seguem como antes: a continuação guardada ainda pode ser a que resolve)
export function soAbertas(itens, lista, id) {
  if (!SEM_DONO.ligado) return itens;
  return itens.filter(x => x.tipo === 'cancelar' || lista.some(t => t.id === x.id && noPc(t, id) && !['feita', 'cancelada'].includes(t.estado)));
}

// Ele cancelou e o PC, minutos depois, ainda diz que tem: o "cancelar" se perdeu → repete (até 3 vezes). Devolve o item ou null.
export function cancelarDeNovo(t, agora = Date.now()) {
  if (!SEM_DONO.ligado || t.estado !== 'cancelada' || !t.cancelou || (t.recancelou || 0) >= SEM_DONO.CANCELAR_MAX ||
    agora - Math.max(t.atualizado || 0, t.recancelouEm || 0) < SEM_DONO.ESPERA_MS) return null;
  t.recancelou = (t.recancelou || 0) + 1; t.recancelouEm = agora;
  return { tipo: 'cancelar', id: t.id, criado: agora, dele: true };
}

// O mesmo fim outra vez, sem a rodada nova ter dado sinal (o andamento apaga t.fimRep). Só com prova: a resposta
// dele a uma pergunta ainda nem saiu daqui, ou o PC já disse nas buscas que está com a continuação e ela não começou.
// Passados 3 min só ignora uma vez:
// se era uma rodada nova com o mesmo erro, o servidor manda de novo sozinho e o próximo fim vale.
export function fimRepetido(t, c, estado, agora = Date.now()) {
  if (!SEM_DONO.ligado) return false;
  const k = JSON.stringify([estado, String(c.resposta ?? '').slice(0, 2000), c.sessao || '', !!c.limite_tipo]);
  const f = t.fimRep;
  const naoComecou = t.entregue ? (t.vivo || 0) >= t.entregue : estado === 'pergunta' && !c.limite_tipo;
  if (f && f.k === k && naoComecou && abertas.includes(t.estado) && (!f.n || agora - f.em < SEM_DONO.NOVO_FIM_MS)) { f.n = (f.n || 0) + 1; return true; }
  t.fimRep = { k, em: agora, n: 0 };
  return false;
}

// Hora que conta para vencer em 6 h guardada: a que esperou a vez com o PC ligado conta de agora; se o PC sumiu
// por 6 h depois de ela ser pedida, vale a hora do pedido, como antes.
export function comecaAgora(item, t, sumiuEm, agora = Date.now()) {
  return SEM_DONO.ligado && !(sumiuEm && sumiuEm >= (t.criado || 0)) ? { ...item, criado: agora } : item;
}

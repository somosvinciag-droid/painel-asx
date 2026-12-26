// Pausa por "girando em falso" no meio da revisão (26/12). Rodar: node servidor/teste/revisao_pausada.teste.mjs
// Visto numa leitura de verdade: 7 revisões seguidas caíam no 1º passo e a tarefa pronta acabava como "o conector reiniciou".
// Textos inventados: este repositório é público.
import * as M from '../src/pc.js';
import { IDEIAS } from '../src/ideias.js';
import { REVISOR } from '../src/revisor.js';
IDEIAS.ligado = false;
const rst = globalThis.setTimeout; globalThis.setTimeout = (f, ms) => rst(f, Math.max(1, ms / 1000));
const sha256 = async s => Buffer.from(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(s))).toString('hex');
const U = { json: (o, st = 200) => ({ st, o }), sha256, iguais: (a, b) => a === b };
const req = (body, c) => ({ url: 'https://teste.exemplo/x', json: async () => body, headers: { get: () => c ? 'Bearer ' + c : '' } });
const K = 'a'.repeat(40), S = 'sessao-12345678';
let total = 0, ok = 0;
const conf = (n, c, d) => { total++; if (c) ok++; else console.log('  ERRADO ' + n + '  ' + JSON.stringify(d ?? '').slice(0, 900)); };
const REL = 'Relatório de novembro da loja: 312 pedidos, R$ 41.230,18. Balcão 120 pedidos, R$ 15.000,00. Site 192 pedidos, R$ 26.230,18.';
async function novo() {
  const m = new Map();
  const s = { async get(k) { return structuredClone(m.get(k)); },
    async put(k, v) { if (typeof k === 'object') { for (const [a, b] of Object.entries(k)) m.set(a, structuredClone(b)); } else m.set(k, structuredClone(v)); },
    async delete(k) { (Array.isArray(k) ? k : [k]).forEach(x => m.delete(x)); } };
  const P = new M.ParteDoPC({ ctx: { storage: s }, avisarCelular: async () => {} });
  const r = await P.rota(req({ chave: K, nome: 'Leonardo' }), '/pc/registrar', U);
  await P.ferramenta('ligar_pc', { codigo: r.o.codigo, apelido: 'PC do Leonardo' }, U);
  P.poll = async () => (await P.rota(req({ versao: 'agente 1.13.8', nome: 'Leonardo', rodando: 0, livres: 9 }, K), '/pc/pedidos', U)).o.tarefas;
  P.fim = (id, resposta, estado = 'feita') => P.rota(req({ id, estado, resposta, sessao: S }, K), '/pc/resultado', U);
  P.passo = (id, linha) => P.rota(req({ id, linha, sessao: S }, K), '/pc/andamento', U);
  P.girar = async id => { let r2; for (let i = 0; i < 60; i++) { r2 = await P.passo(id, 'Rodando no computador: o mesmo comando'); if (r2.o.cancelar) return true; } return false; };
  P.t = async id => (await P.tarefas()).find(x => x.id === id);
  await P.poll();
  const a = await P.ferramenta('tarefa_no_pc', { pc: 'PC do Leonardo', texto: 'Escreva o relatório de vendas de novembro para o cliente', tela: false, revisar: true }, U);
  await P.poll(); await P.fim(a.id, REL); await P.poll();
  return { P, id: a.id };
}
for (const fase of ['revisar', 'corrigir']) {
  const { P, id } = await novo();
  if (fase === 'corrigir') { await P.fim(id, 'MELHORAR: 1. [ERRO] A soma do site não bate'); await P.poll(); }
  conf(fase + ': repetir o mesmo passo ainda pausa', await P.girar(id));
  await P.fim(id, '', 'cancelada');
  const t = await P.t(id);
  conf(fase + ': a revisão recomeça, sem a marca da pausa', t.rev && !t.pausada && !t.semNovo, t);
  await P.poll();
  const r = await P.passo(id, 'O PC começou a tarefa.');
  conf(fase + ': o 1º passo da revisão nova não é derrubado', !r.o.cancelar, r.o);
  await P.fim(id, 'APROVADO');
  const u = await P.t(id);
  conf(fase + ': termina feita, com o relatório inteiro', u.estado === 'feita' && u.resposta.includes(REL), u);
}
{
  const { P, id } = await novo();
  for (let k = 0; k < 2; k++) { await P.girar(id); await P.fim(id, '', 'cancelada'); await P.poll(); }
  const t = await P.t(id);
  conf('girou 2 vezes: para de revisar e entrega o relatório', t.estado === 'feita' && !t.rev && t.resposta.includes(REL), t);
  conf('e diz que não terminou de revisar', /revisão parou/.test(t.resposta + (t.progresso || []).join()) && !/aprovada\)/.test(t.resposta), t);
}
{
  REVISOR.LIMPA_PAUSA = false;
  const { P, id } = await novo();
  await P.girar(id); await P.fim(id, '', 'cancelada'); await P.poll();
  const r = await P.passo(id, 'O PC começou a tarefa.');
  conf('desligado: volta ao jeito de antes (o defeito aparece)', !!r.o.cancelar, r.o);
  REVISOR.LIMPA_PAUSA = true;
}
console.log(`${ok} de ${total} certos`); process.exit(ok === total ? 0 : 1);

// A correção do revisor não apaga o relatório (24/12). Rodar: node servidor/teste/s3_revisor.teste.mjs
// Textos inventados: este repositório é público.
import * as M from '../src/pc.js';
import { IDEIAS } from '../src/ideias.js';
import { REVISOR } from '../src/revisor.js';
import { encerrarPergunta } from '../src/esteira.js';
import { fecharSemMotivo } from '../src/perguntas.js';
const N = await import('../src/revisao_salva.js').catch(() => null);   // na base não existe: a parte 1 mostra o defeito
IDEIAS.ligado = false;
const rst = globalThis.setTimeout; globalThis.setTimeout = (f, ms) => rst(f, Math.max(1, ms / 1000));
const sha256 = async s => Buffer.from(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(s))).toString('hex');
const U = { json: (o, st = 200) => ({ st, o }), sha256, iguais: (a, b) => a === b };
const req = (body, c) => ({ url: 'https://teste.exemplo/x', json: async () => body, headers: { get: () => c ? 'Bearer ' + c : '' } });
const K = 'a'.repeat(40), L = 'PC do Leonardo', S = 'sessao-12345678';
let total = 0, ok = 0;
const conf = (n, c, d) => { total++; if (c) ok++; else console.log('  ERRADO ' + n + '  ' + JSON.stringify(d ?? '').slice(0, 900)); };
async function novo() {
  const m = new Map(), av = [];
  const s = { async get(k) { return structuredClone(m.get(k)); },
    async put(k, v) { if (typeof k === 'object') { for (const [a, b] of Object.entries(k)) m.set(a, structuredClone(b)); } else m.set(k, structuredClone(v)); },
    async delete(k) { (Array.isArray(k) ? k : [k]).forEach(x => m.delete(x)); } };
  const P = new M.ParteDoPC({ ctx: { storage: s }, avisarCelular: async (texto, titulo) => { av.push(titulo + ' | ' + texto); } });
  P.av = av;
  const r = await P.rota(req({ chave: K, nome: 'Leonardo' }), '/pc/registrar', U);
  await P.ferramenta('ligar_pc', { codigo: r.o.codigo, apelido: L }, U);
  P.poll = async () => (await P.rota(req({ versao: 'agente 1.13.8', nome: 'Leonardo', rodando: 0, livres: 9 }, K), '/pc/pedidos', U)).o.tarefas;
  P.fim = (id, resposta, estado = 'feita', x = {}) => P.rota(req({ id, estado, resposta, sessao: S, ...x }, K), '/pc/resultado', U);
  P.t = async id => (await P.tarefas()).find(x => x.id === id);
  P.muda = async (id, f) => { const l = await P.tarefas(); f(l.find(x => x.id === id)); await P.gravarTarefas(l); };
  await P.poll();
  return P;
}
const REL = 'Relatório de novembro da loja: 312 pedidos, R$ 41.230,18. Balcão 120 pedidos, R$ 15.000,00. Site 192 pedidos, R$ 26.230,18. Anúncios: R$ 1.900,00, 3.410 cliques. Melhor dia: 28/11, R$ 4.120,00.';
const ITENS = '1. [ERRO] A soma do site não bate';
// Leva a tarefa até a correção (ou só até a revisão) e devolve { P, id }.
async function ate(fase, itens = ITENS, entrega = REL) {
  const P = await novo();
  const a = await P.ferramenta('tarefa_no_pc', { pc: L, texto: 'Escreva o relatório de vendas de novembro para o cliente', tela: false, revisar: true }, U);
  await P.poll(); await P.fim(a.id, entrega); await P.poll();
  if (fase === 'corrigir') { await P.fim(a.id, 'MELHORAR: ' + itens); await P.poll(); }
  return { P, id: a.id };
}
const inteiro = x => x.includes(REL), naoAprova = x => !/aprovada\)|conferi uma vez e corrigi/.test(x) && /NÃO aprovada|não terminou/.test(x);

// 1) o defeito, pela porta de verdade (na base estes falham)
{
  const { P, id } = await ate('corrigir'); const r = await P.fim(id, 'Corrigi a soma do site para R$ 26.330,18.'); const t = await P.t(id);
  conf('1 voltou só o remendo: o relatório chega inteiro', t.estado === 'feita' && inteiro(t.resposta) && /26\.330,18/.test(t.resposta), t.resposta);
  conf('1 a pendência vem na 1ª linha e nunca como aprovada', /^FALTA CORRIGIR ANTES DE USAR: .*soma do site/.test(t.resposta) && naoAprova(t.resposta) && /NÃO aprovada/.test(t.revisao), t);
  conf('1 o aviso no celular já diz o que falta', P.av.some(x => /FALTA CORRIGIR/.test(x)), P.av);
  conf('1 fecha: nada mais vai ao PC', !r.o.revisando && !t.rev && !(await P.poll()).some(x => x.id === id), t);
}
{
  const { P, id } = await ate('corrigir'); await P.fim(id, 'Timeout: o PC perdeu a conexão com a internet.', 'erro'); const t = await P.t(id);
  conf('1 internet caiu na correção: segue erro, com o relatório, a pendência e o motivo', t.estado === 'erro' && inteiro(t.resposta) && /^FALTA CORRIGIR/.test(t.resposta) && /Timeout/.test(t.resposta) && naoAprova(t.resposta), t);
  await P.fim(id, REL.replaceAll('26.230,18', '26.330,18')); const u = await P.t(id);
  conf('1 o fim atrasado chega depois: vale o corrigido', u.estado === 'feita' && /^Relatório/.test(u.resposta) && /26\.330,18/.test(u.resposta) && !/FALTA CORRIGIR/.test(u.resposta), u);
}
for (const fase of ['corrigir', 'revisar']) {
  const { P, id } = await ate(fase);
  await P.muda(id, t => { t.estado = 'rodando'; t.criado = t.atualizado = t.entregue = Date.now() - 3 * 3600e3; });
  await P.conferirIds('pc1', []); const t = await P.t(id);
  conf('1 PC caiu no meio (' + fase + '): o relatório não some', t.estado === 'erro' && inteiro(t.resposta) && naoAprova(t.resposta) && /reiniciou/.test(t.resposta), t);
  if (fase === 'revisar') { await P.fim(id, 'APROVADO'); const u = await P.t(id); conf('1 a revisão termina atrasada: entrega aprovada, sem a nota da queda', u.estado === 'feita' && u.resposta.startsWith(REL) && /aprovada\)/.test(u.resposta), u); }
}
{   // a resposta dele à pergunta da correção não chegou ao PC (3 tentativas) ou venceu guardada
  const a = await ate('corrigir'); await a.P.muda(a.id, t => { t.estado = 'fila'; t.reentregas = 3; t.atualizado = t.entregue = Date.now() - 3 * 3600e3; });
  await a.P.conferirIds('pc1', []); const t = await a.P.t(a.id);
  conf('1 a correção não chegou ao PC: o relatório vai junto, sem mandar refazer', t.estado === 'erro' && inteiro(t.resposta) && !/Mande de novo/.test(t.resposta), t);
  const b = await ate('corrigir'); await b.P.muda(b.id, t => { t.estado = 'fila'; }); await b.P.marcarEntregues([], [{ id: b.id, tipo: 'continuar' }]); const u = await b.P.t(b.id);
  conf('1 venceu guardada com o PC desligado: o relatório vai junto', u.estado === 'erro' && inteiro(u.resposta), u);
}
{
  const { P, id } = await ate('corrigir'); await P.ferramenta('cancelar_tarefa_pc', { id }, U); await P.fim(id, '', 'cancelada'); const t = await P.t(id);
  conf('1 cancelada por ele no meio: segue cancelada, com o relatório', t.estado === 'cancelada' && inteiro(t.resposta), t);
}
for (const [n, f] of [['24 h sem resposta', t => encerrarPergunta(t)], ['sem motivo', t => fecharSemMotivo(t, { prova: 'outra tarefa já leu' })]]) {
  const { P, id } = await ate('corrigir'); await P.fim(id, 'Qual soma vale? 1) A 2) B', 'pergunta'); let t = await P.t(id);
  conf('1 pergunta da correção chega limpa a ele', t.estado === 'pergunta' && /^Qual soma vale/.test(t.resposta) && !inteiro(t.resposta), t);
  f(t); conf('1 pergunta fechada (' + n + '): o relatório vai junto', t.estado === 'cancelada' && inteiro(t.resposta), t);
}
if (!N) { console.log('\nBASE: ' + ok + ' de ' + total + ' certos'); process.exit(1); }

// 2) o que NÃO pode mudar: correção boa e encolhida de propósito
{
  const { P, id } = await ate('corrigir'); const boa = REL.replaceAll('26.230,18', '26.330,18').replace('41.230,18', '41.330,18'); await P.fim(id, boa); const t = await P.t(id);
  conf('2 correção inteira: entrega só a corrigida, como antes', t.resposta === boa + '\n\n(Revisão: conferi uma vez e corrigi: ' + ITENS + ')', t.resposta);
}
const LEG = 'Legenda curta: Queijo da serra na sua mesa. #queijo #serra #minas\n\nLegenda longa: O queijo da serra nasce cedo, com leite do dia, cura lenta e muito cuidado. Venha provar na loja, de segunda a sábado, das 8h às 18h. #queijo #artesanal #serra #minas #bom';
for (const [n, itens, nova] of [['tirar a hashtag e a longa', '1. [ERRO] tirar as hashtags 2. [ERRO] legenda: só a versão curta', 'Legenda curta: Queijo da serra na sua mesa.'],
  ['tirar valor inventado', '1. [ERRO] a parte dos anúncios e a do melhor dia foram inventadas, remova', 'Relatório de novembro da loja: 312 pedidos, R$ 41.230,18.']]) {
  const { P, id } = await ate('corrigir', itens, n.includes('valor') ? REL : LEG); await P.fim(id, nova); const t = await P.t(id);
  conf('2 encolheu porque o revisor pediu (' + n + '): vale a corrigida, o que saiu não volta', t.resposta.startsWith(nova + '\n\n(Revisão: conferi uma vez e corrigi') && !/#serra|4\.120|FALTA/.test(t.resposta), t.resposta);
}
{
  const { P, id } = await ate('corrigir', '1. [ERRO] tirar as hashtags', LEG); await P.fim(id, 'Pronto, removi tudo.'); const t = await P.t(id);
  conf('2 pediu para tirar, mas voltou só "removi": a entrega vai junto, com a pendência na frente', /^FALTA CORRIGIR ANTES DE USAR: .*hashtags/.test(t.resposta) && t.resposta.includes('cura lenta') && /NÃO aprovada/.test(t.revisao), t);
}
// 3) trava: dado de outro cliente não volta a aparecer
for (const [resp, est] of [['Tirei o que era do outro.', 'feita'], ['Timeout', 'erro']]) {
  const { P, id } = await ate('corrigir', '1. [ERRO] o endereço é de outro cliente, tirar'); await P.fim(id, resp, est); const t = await P.t(id);
  conf('3 mistura de cliente (' + est + '): não mostra a entrega, só a pendência', t.estado === est && !inteiro(t.resposta) && !/41\.230/.test(t.resposta) && /^FALTA CORRIGIR/.test(t.resposta) && /outro cliente/.test(t.resposta), t);
}
{
  const { P, id } = await ate('corrigir'); await P.muda(id, t => { t.conferente = 'cita dado de outro cliente'; }); await P.fim(id, 'Corrigi.'); const t = await P.t(id);
  conf('3 o conferente já tinha apitado: não mostra a entrega', !/41\.230/.test(t.resposta) && !!t.conferente, t);
}
// 4) regra, segunda conferida e desligar
const E = N.correcaoEncolheu;
conf('4 entrega curta não conta como encolhida', !E('Legenda: Feliz Natal #natal', 'Legenda: Feliz Natal.', 'x'));
conf('4 mais enxuta com os mesmos números não é encolhida', !E(REL + ' '.repeat(5) + 'Texto de explicação bem comprido. '.repeat(12), REL, 'x'));
conf('4 conta refeita, todos os números novos: não junta a velha', !E(REL, REL.replace(/\d/g, d => (+d + 1) % 10), 'x'));
conf('4 texto comprido sem nenhum número é remendo', E(REL, 'Refiz a conta com calma e agora está tudo batendo certinho, pode usar o relatório sem medo, conferi linha por linha e não achei mais nada fora do lugar.', 'x'));
conf('4 o que veio depois de COMO FIZ não conta como entrega', E(REL, 'Corrigi a soma.\nCOMO FIZ: ' + REL, 'x'));
{
  REVISOR.UMA_VEZ = false; const { P, id } = await ate('corrigir'); const r = await P.fim(id, 'Corrigi a soma do site.'); const t = await P.t(id); REVISOR.UMA_VEZ = true;
  conf('4 com 2 conferidas: o remendo não vai para a 2ª (sairia "aprovada" sem o relatório)', !r.o.revisando && t.estado === 'feita' && inteiro(t.resposta) && naoAprova(t.resposta) && !(await P.poll()).some(x => x.id === id), t);
}
{
  REVISOR.NAO_APAGA = false; const { P, id } = await ate('corrigir'); await P.fim(id, 'Corrigi a soma.'); const t = await P.t(id); REVISOR.NAO_APAGA = true;
  conf('4 desligado: como antes', t.resposta.startsWith('Corrigi a soma.\n\n(Revisão: conferi uma vez'), t.resposta);
  const r = await P.ferramenta('ajustar_pc', { interruptor: 'REVISOR.NAO_APAGA', valor: false }, U); conf('4 o interruptor existe', REVISOR.NAO_APAGA === false && !r.erro, r); REVISOR.NAO_APAGA = true;
}
console.log('\nrevisor não apaga: ' + ok + ' de ' + total + ' certos'); process.exit(ok === total ? 0 : 1);

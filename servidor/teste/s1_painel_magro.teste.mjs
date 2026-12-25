// Casos K e L (24/12): respostas magras das 4 ferramentas de leitura e gasto da tarefa inteira. Tudo inventado (repositório público).
// Rodar: node servidor/teste/s1_painel_magro.teste.mjs   (roda também na versão de antes, para ver o defeito)
import * as M from '../src/pc.js';
import { Central } from '../src/index.js';
import { dadosPainel, painelHtml } from '../src/esteira.js';
const MG = await import('../src/magro.js').catch(() => ({ MAGRO: {}, semSensivel: x => x }));
const rst = globalThis.setTimeout; globalThis.setTimeout = (f, ms) => rst(f, Math.max(1, ms / 100));
const sha256 = async s => Buffer.from(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(s))).toString('hex');
const U = { json: (o, st = 200) => ({ st, o }), sha256, iguais: (a, b) => a === b, painel: 'https://teste.exemplo/painel?token=abc123def456' };
const req = (body, chave) => ({ url: 'https://teste.exemplo/x', json: async () => body, headers: { get: () => chave ? 'Bearer ' + chave : '' } });
const K = 'a'.repeat(40), K2 = 'b'.repeat(40), L = 'PC do Leonardo', G = 'PC Gabriela', S = 'sessao-12345678';
let total = 0, ok = 0;
const conf = (n, c, d) => { total++; if (c) { ok++; console.log('  CERTO  ' + n); } else console.log('  ERRADO ' + n + '  ' + String(JSON.stringify(d)).slice(0, 600)); };
async function novo() {
  const m = new Map(), s = { async get(k) { return structuredClone(m.get(k)); }, async delete(k) { (Array.isArray(k) ? k : [k]).forEach(x => m.delete(x)); },
    async put(k, v) { for (const [a, b] of typeof k === 'object' ? Object.entries(k) : [[k, v]]) m.set(a, structuredClone(b)); } };
  const C = new Central({ storage: s, waitUntil() {} }, {}); C.avisarCelular = async () => {};
  const P = C.pc; P.m = m;
  for (const [ch, nome, apelido] of [[K, 'NOTE-A', L], [K2, 'MESA-B', G]]) { const r = await P.rota(req({ chave: ch, nome }), '/pc/registrar', U); await P.ferramenta('ligar_pc', { codigo: r.o.codigo, apelido }, U); }
  await P.ferramenta('ficha_cliente', { cliente: 'Cliente A', texto: 'site a.exemplo' }, U);
  P.poll = async (ch = K, x = {}) => (await P.rota(req({ abas: 0, versao: 'agente 1.16.0 · editor 2.31.3', nome: ch === K ? 'NOTE-A' : 'MESA-B', claude: '2.0.0', rodando: 1, livres: 9, ram_pct: 60, ...x }, ch), '/pc/pedidos', U)).o.tarefas;
  P.f = (nome, a = {}) => P.ferramenta(nome, a, U);
  P.T = a => P.f('tarefa_no_pc', { pc: L, tela: false, ...a });
  P.fim = (id, resposta, estado = 'feita', x = {}) => P.rota(req({ id, estado, resposta, sessao: S, ...x }, K), '/pc/resultado', U);
  await P.poll(); await P.poll(K2);
  return P;
}
const tam = o => JSON.stringify(o).length;
const PIX = '00020126580014br.gov.bcb.pix0136123e4567-e89b-12d3-a456-4266141740005204000053039865406100.005802BR5913LOJA DE TESTE6008BRASILIA62070503***6304A1B2';
const frase = (n, s) => { let x = ''; const v = ['li a planilha do mês', 'conferi os números da pasta', 'copiei os arquivos novos', 'a lista tem os itens pedidos', 'nada mudou no site', 'o relatório ficou pronto']; for (let i = s; x.length < n; i++) x += (i % 4 ? '. ' : '.\n- **Item ' + i + ':** ') + v[i % 6] + ' ' + (i * 37 % 900); return x.slice(0, n); };
const agora = Date.now(), MIN = 60e3;

// ---------- 40 tarefas parecidas com as de verdade (tamanhos medidos no painel; textos inventados)
function quarenta() {
  const l = [];
  for (let i = 0; i < 40; i++) {
    const estado = i === 5 || i === 20 ? 'pergunta' : i === 8 || i === 30 ? 'erro' : i > 35 ? 'rodando' : i === 12 ? 'cancelada' : 'feita';
    const t = { id: 'tar' + String(i).padStart(5, '0'), pc: i % 5 ? 'pc1' : [...'2'].map(() => 'pc2')[0], texto: 'OBJETIVO: ' + frase(900, i), pasta: 'geral', estado, tela: i % 2 === 0, tipo: i % 2 ? 'arquivos' : 'tela', peso: 'leve',
      criado: agora - (42 - i) * 15 * MIN, comecou: agora - (42 - i) * 15 * MIN + 5000, atualizado: agora - (42 - i) * 15 * MIN + 6 * MIN, progresso: Array.from({ length: 12 }, (_, k) => 'Rodando no computador: ' + frase(110, k + i)),
      origem: 'rotina de leitura dos números, de 2 em 2 horas', cliente: i % 3 ? 'Cliente A' : 'Cliente B', limite_min: 20 + i % 7, limiteMotivo: 'pelo histórico',
      receitaUsada: { n: 2, chave: 'site:cliente a', de: [agora - 864e5, agora - 1728e5] }, chaveReceita: 'site:cliente a' };
    if (estado !== 'rodando') Object.assign(t, { resposta: frase(1900, i * 3), tempo: { espera_min: 0, trabalho_min: 3 + i % 9, esperando_voce_min: 0 }, receitaGuardada: true, arquivos: ['C:\\pasta\\' + i + '\\folha.jpg', 'C:\\pasta\\' + i + '\\lista.json'],
      ideiasUsadas: ['31 lições', '10 só o que mudou'], voltasFeitas: [{ tipo: 'revisão', seg: 14, custo: 0.02 }], revisao: 'Revisão: aprovada', gasto: { custo_usd: 0.2431, rodadas: 12, segundos: 99, tokens: 395817, tokens_novos: 31801, modelo: 'claude-sonnet-5-5' } });
    if (estado === 'pergunta') { t.resposta = 'Preciso saber qual pasta uso. ' + frase(900, i) + '\nQual delas? 1) A de cima 2) A de baixo'; t.num = i; t.sessao = S; }
    if (estado === 'erro') t.resposta = 'ERRO: o programa parou no passo 3 (arquivo em uso). ' + frase(700, i);
    if (i === 15) t.revisao = 'Revisão: conferi uma vez e corrigi: [ERRO] a contagem era 131 e eu escrevi 117.';
    if (i === 17) t.conferente = 'A resposta desta tarefa da Cliente A cita dado de outro cliente: Cliente B (b.exemplo). Confira se não misturou.';
    if (i === 25) t.resposta = 'Código gerado:\n```\n' + PIX + '\n```\nVale até amanhã. CPF 123.456.789-09, senha: Abc12345';
    l.push(t);
  }
  return l;
}
{
  const P = await novo(), ids = await P.pcs();
  const l = quarenta(); l.forEach(t => { t.pc = t.pc === 'pc2' ? ids[1].id : ids[0].id; });
  await P.gravarTarefas(l);
  const dias = {}; for (let d = 0; d < 7; d++) { const x = dias[new Date(agora - 3 * 3600e3 - d * 864e5).toISOString().slice(0, 10)] = {}; for (const k of ['total', 'pc:' + ids[0].id, 'pc:' + ids[1].id, 'cli:Cliente A', 'cli:Cliente B', 'tipo:tela', 'tipo:arquivos/leve', ...Array.from({ length: 40 }, (_, i) => 'de:conversa de teste número ' + i)]) x[k] = { n: 10 + d, custo: 3.1234 + d, tokens: 1234567, seg: 900 }; }
  P.m.set('pcGasto', dias);
  P.m.set('pcIdeias', Object.fromEntries(Array.from({ length: 14 }, (_, i) => [i + ' ideia de teste', { n: i, quando: agora - i * MIN, ultimo: 'tar00001 fez uma coisa qualquer' }])));
  P.m.set('pcLicoes', Array.from({ length: 12 }, (_, i) => ({ c: 'geral', t: frase(150, i) })));
  const pede = { listar: ['listar_tarefas_pc', { quantas: 40 }], 'listar (padrão, 10)': ['listar_tarefas_pc', {}], estado: ['estado_pc', {}], gasto: ['gasto_pc', {}], ver: ['ver_tarefa_pc', { id: 'tar00015', esperar: false }] };
  const r = {}, medida = {};
  for (const [k, [n, a]] of Object.entries(pede)) { r[k] = await P.f(n, a); medida[k] = tam(r[k]); }
  MG.MAGRO.ligado = false; const antes = {}; for (const [k, [n, a]] of Object.entries(pede)) antes[k] = tam(await P.f(n, a)); MG.MAGRO.ligado = true;
  for (const k of Object.keys(pede)) console.log('  MEDIDA ' + k + ': ' + antes[k] + ' -> ' + medida[k] + ' letras (' + Math.round(100 - 100 * medida[k] / antes[k]) + '% menos)');
  conf('K listar com 40 em até 25 mil letras e menos da metade de antes', medida.listar < 25000 && medida.listar < antes.listar / 2, medida);
  conf('K estado e gasto pelo menos 30% menores; ver menor', medida.estado < antes.estado * 0.7 && medida.gasto < antes.gasto * 0.7 && medida.ver < antes.ver, [antes, medida]);
  const li = r.listar.tarefas, de = i => li.find(x => x.id === 'tar' + String(i).padStart(5, '0'));
  conf('K as 40 vêm, todas com id, estado, pc, cliente e horas', li.length === 40 && li.every(x => x.id && x.estado && x.pc && x.cliente && (x.desde || (x.criada && x.atualizada))), li[0]);
  conf('K a pergunta mostra o começo e as opções', /^Preciso saber qual pasta/.test(de(5).pergunta) && /1\) A de cima 2\) A de baixo$/.test(de(5).pergunta), de(5));
  conf('K o erro aparece com o motivo', de(8).estado === 'erro' && /ERRO: o programa parou no passo 3/.test(de(8).resposta) && de(8).resposta.length >= 250, de(8));
  conf('K revisão com erro e conferente ficam; revisão aprovada sai', /\[ERRO\] a contagem era 131/.test(de(15).revisao) && /outro cliente: Cliente B/.test(de(17).conferente) && (!MG.MAGRO.ligado || !de(16).revisao), [de(15), de(17), de(16)]);
  conf('K esperando_voce continua com as 2 perguntas', /^2 pergunta\(s\)/.test(r.listar.esperando_voce) && r.listar.esperando_voce.includes('tar00005'), r.listar.esperando_voce);
  conf('K nada vazio, zero ou "não" na lista', !li.some(x => Object.values(x).some(v => v === null || v === '' || v === 0 || v === false)), li[0]);
  conf('K campo novo de outra peça não some da lista', 'zzz' in (MG.magraDaLista ? MG.magraDaLista(l[0], { id: 'a', estado: 'feita', zzz: 7 }, 40) : {}), 0);
  conf('K estado: todas as abertas, com pergunta e previsão ou passo', r.estado.tarefas_em_andamento.length === 6 && r.estado.tarefas_em_andamento.every(x => x.id && x.estado && (x.pergunta || x.previsao || x.andamento)), r.estado.tarefas_em_andamento);
  conf('K estado: cada PC com online, versão, memória, vagas e fila; o link do painel intacto', r.estado.pcs.every(p => p.online === true && p.info.versao && p.info.ram_pct === 60 && p.info.livres === 9 && p.filas) && r.estado.painel === U.painel, r.estado.pcs);
  conf('K gasto: total, por dia, por cliente, mais caras e o que melhorar continuam', r.gasto.total.n === 91 && r.gasto.dias.length === 7 && r.gasto.por_cliente.length === 2 && r.gasto.mais_caras.length === 5 && 'melhorar' in r.gasto && 'tempos' in r.gasto && 'mais_lentas' in r.gasto, r.gasto);
  const gt = await P.f('gasto_pc', { tudo: true }), soma = g => Math.round(g.por_grupo.reduce((n, x) => n + x.custo_usd, 0) * 10) / 10;
  conf('K gasto: "outros" fecha a conta com o tudo = true, que traz os grupos todos', soma(gt) === soma(r.gasto) && gt.por_grupo.length === 44 && gt.por_grupo[0].tokens > 0, [soma(gt), soma(r.gasto), gt.por_grupo.length]);
  // sensível
  conf('K ver: diz quando a resposta foi cortada, e completo = true traz inteira', /cortada: completo = true/.test(r.ver.resposta) && (await P.f('ver_tarefa_pc', { id: 'tar00015', esperar: false, completo: true })).resposta.length === 1900, r.ver);
  const s = MG.semSensivel, junta = o => JSON.stringify(o), vaza = x => /00020126|BR5913|A1B2|123\.456\.789|Abc12345|4266141740/.test(x);
  const cheia = await P.f('listar_tarefas_pc', { quantas: 40, completo: true });
  conf('K código Pix, CPF e senha não aparecem na lista (nem com completo)', !vaza(junta(r.listar)) && !vaza(junta(cheia)) && /código Pix: só em ver_tarefa_pc/.test(de(25).resposta), [de(25), cheia.tarefas.find(x => x.id === 'tar00025')]);
  const v25 = await P.f('ver_tarefa_pc', { id: 'tar00025', esperar: false });
  conf('K em ver_tarefa_pc o código vem inteiro', v25.resposta.includes(PIX), v25.resposta);
  const pinta = async () => { const real = Date.now; Date.now = () => agora; try { return painelHtml(await dadosPainel(P)); } finally { Date.now = real; } };
  const p1 = await pinta(); MG.MAGRO.ligado = false; const p0 = await pinta(); MG.MAGRO.ligado = true;
  conf('K o guardado não muda e o painel sai igual, letra por letra, ligado ou desligado', (await P.tarefas()).find(x => x.id === 'tar00025').resposta.includes(PIX) && p1.length > 2000 && p1 === p0, [p1.length, p0.length]);
  const NAO_MUDA = ['Campanha 1111222233334445 com 23 cliques', 'Pedido 10001, R$ 1.234,56', 'conta 111-222-3333', 'o código: 10001 do produto', 'a senha é passo dele', 'Preciso do código por e-mail', 'CNPJ 12.345.678/0001-90', 'sessão 123e4567-e89b-12d3-a456-426614174000', 'versão 2.31.3 às 22h08 de 24/12/2026', 'chave de busca: queijo'];
  conf('K não esconde o que não é sensível', NAO_MUDA.every(x => s(x) === x), NAO_MUDA.filter(x => s(x) !== x));
  const MUDA = [PIX, PIX.slice(0, 70), 'Boleto 23793.38128 60007.827136 95000.063305 9 84660000012345', 'cartão 4111 1111 1111 1111', 'cartão 4111111111111111', 'Chave Pix: loja@a.exemplo', 'Pix aleatória 123e4567-e89b-12d3-a456-426614174000', 'código de verificação: 918273', 'token=ab12cd34ef56'];
  conf('K esconde Pix (inteiro ou cortado), boleto, cartão, chave, código e token', MUDA.every(x => /só em ver_tarefa_pc/.test(s(x))), MUDA.filter(x => !/só em ver_tarefa_pc/.test(s(x))));
  // conferente independente (25/12)
  const MUDA2 = ['CPF 123.456.789-09', 'CPF 12345678909', 'senha do wifi: abc12345', 'senha nova: Zz11xx', 'código do SMS: 482913', 'código de verificação 482913', 'sk-teste-AbCd1234567890', 'cartão 4111.1111.1111.1111'];
  conf('K esconde CPF sozinho na frase, senha com palavra no meio, código do SMS e chave', MUDA2.every(x => /só em ver_tarefa_pc/.test(s(x))), MUDA2.filter(x => !/só em ver_tarefa_pc/.test(s(x))));
  let pedaco = 0;
  for (const seg of ['23793381286000782713695000063305984660000012345', '4111 1111 1111 1111', '123.456.789-09']) for (let i = 0; i < 160; i += 2) {
    const tx = 'x'.repeat(i) + ' ' + seg + ' fim'.repeat(200); await P.gravarTarefas([{ ...l[5], texto: 'Leia ' + tx, resposta: tx + ' Qual?' }]);
    for (const n of ['listar_tarefas_pc', 'estado_pc', 'gasto_pc', 'perguntas_pc']) if (/2379338128|4111 1111|123\.456\.789/.test(junta(await P.f(n, {})))) pedaco++;
  }
  conf('K número partido pelo corte da lista também não aparece', pedaco === 0, pedaco); await P.gravarTarefas(l);
  const outra = await P.f('responder_tarefa_pc', {}); conf('K lista de carona (sem id) também esconde', !vaza(junta(outra)) && outra.tarefas.length > 0, outra);
  const t0 = performance.now(); s('0'.repeat(20000) + ' 000201 ' + '1 '.repeat(9000) + 'pix senha '.repeat(2000)); conf('K texto gigante em menos de 1 s', performance.now() - t0 < 1000, performance.now() - t0);
  const u = l.filter(t => t.pc === ids[0].id); await P.gravarTarefas(u); const so = await P.f('listar_tarefas_pc', { quantas: 40, pc: L });
  conf('K tudo do mesmo PC: o nome vem uma vez só, no topo', so.pc === L && so.tarefas.every(x => !x.pc) && so.tarefas.length === u.length, so.pc);
}
// ---------- L: gasto da tarefa inteira
{
  const P = await novo(), g = (custo, rodadas, segundos, entrada) => ({ gasto: { custo_usd: custo, rodadas, segundos, entrada, modelo: 'claude-sonnet-5-5' } });
  const a = await P.T({ texto: 'Escreva a legenda do post da festa', cliente: 'Cliente A' });
  await P.poll(); await P.fim(a.id, 'Festa boa todo dia.', 'feita', g(0.55, 40, 850, 900000));
  await P.poll(); await P.fim(a.id, 'MELHORAR: [ERRO] falta o endereço', 'feita', g(0.58, 1, 10, 50000));
  await P.poll(); await P.fim(a.id, 'Festa boa todo dia, na rua do Sol.', 'feita', g(0.60, 1, 15, 98000));
  const v = await P.f('ver_tarefa_pc', { id: a.id, esperar: false }), d = await P.f('gasto_pc');
  console.log('  MEDIDA gasto da tarefa de 3 voltas: ' + JSON.stringify(v.gasto) + '; no dia: ' + JSON.stringify(d.total));
  conf('L a tarefa mostra a soma das 3 voltas (42 rodadas, 875 s), não só a última (1 rodada, 15 s)', v.estado === 'feita' && v.gasto.rodadas === 42 && v.gasto.segundos === 875 && v.gasto.tokens === 1048000, v);
  conf('L o custo não conta 2 vezes: 0,60', v.gasto.custo_usd === 0.6 && Math.abs(d.total.custo - 0.6) < 1e-9, [v.gasto, d.total]);
  conf('L o total do dia sempre somou o tempo e os tokens de todas as voltas', d.total.seg === 875 && d.total.tokens === 1048000, d.total);
  conf('L no dia é 1 tarefa com 3 voltas (antes contava 3 tarefas)', d.total.n === 1 && d.total.voltas === 3 && d.por_cliente[0].tarefas === 1, d.total);
  conf('L mais caras mostra as rodadas da tarefa inteira', d.mais_caras[0].rodadas === 42, d.mais_caras);
  // conversa nova (erro sem sessão, tentou de novo do zero): o que a 1ª gastou não some
  const b = await P.T({ texto: 'Leia o arquivo de notas', sem_conferir: true });
  await P.poll(); await P.fim(b.id, 'HTTP 503 service unavailable', 'erro', { sessao: '', ...g(0.20, 5, 60, 1000) });
  await P.poll(); await P.fim(b.id, 'Notas: 3 itens', 'feita', { sessao: 'sessao-nova-99', ...g(0.25, 6, 70, 1000) });
  const w = await P.f('ver_tarefa_pc', { id: b.id, esperar: false });
  conf('L recomeçou do zero: 0,20 + 0,25 = 0,45 na tarefa', w.gasto.custo_usd === 0.45 && w.gasto.segundos === 130, w.gasto);
  // tarefa de uma volta só: igual a antes; tarefa que já estava aberta quando isto subiu (gasto sem custoAcum)
  const c = await P.T({ texto: 'Leia o arquivo de compras', sem_conferir: true }); await P.poll(); await P.fim(c.id, 'Compras: 5 itens', 'feita', g(0.3, 7, 50, 1000));
  const vc = (await P.tarefas()).find(x => x.id === c.id).gasto;
  conf('L uma volta só: nada muda', vc.custo_usd === 0.3 && vc.rodadas === 7 && vc.segundos === 50 && !('voltas' in vc), vc);
  const e = await P.T({ texto: 'Leia o arquivo de vendas', sem_conferir: true }); await P.poll();
  const l = await P.tarefas(); Object.assign(l.find(x => x.id === e.id), { gasto: { custo_usd: 0.4, rodadas: 9, segundos: 100, tokens: 5, tokens_novos: 5, modelo: 'm' } }); await P.gravarTarefas(l);
  await P.fim(e.id, 'Vendas: 5 itens', 'feita', g(0.5, 2, 20, 1000));
  const ve = (await P.tarefas()).find(x => x.id === e.id).gasto;
  conf('L tarefa aberta antes da troca de versão: 0,50 (não 0,90) e 11 rodadas', ve.custo_usd === 0.5 && ve.rodadas === 11, ve);
  await P.f('ajustar_pc', { interruptor: 'VOLTAS.GASTO_CERTO', valor: false });
  const f = await P.T({ texto: 'Escreva a legenda do post do bolo', cliente: 'Cliente A' });
  await P.poll(); await P.fim(f.id, 'Bolo bom.', 'feita', g(0.3, 9, 90, 10)); await P.poll(); await P.fim(f.id, 'APROVADO', 'feita', g(0.35, 1, 5, 11));
  conf('L desliga na hora pelo ajustar_pc (volta a mostrar só a última)', (await P.tarefas()).find(x => x.id === f.id).gasto.rodadas === 1, (await P.tarefas()).find(x => x.id === f.id).gasto);
  await P.f('ajustar_pc', { interruptor: 'VOLTAS.GASTO_CERTO', valor: null }); conf('L e volta a ligar', (await P.f('ajustar_pc', { interruptor: 'VOLTAS.GASTO_CERTO', valor: null })).valor === true);
}
console.log('\nPainel magro: ' + ok + ' de ' + total + ' certos');
if (ok !== total) process.exit(1);

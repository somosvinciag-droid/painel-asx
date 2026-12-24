// Voltas extras e perguntas (24/12), com armazenamento falso. Rodar: node servidor/teste/voltas.teste.mjs
// Textos inventados: este repositório é público.
import * as M from '../src/pc.js';
import * as V from '../src/voltas.js';
import * as Q from '../src/perguntas.js';
import { vigiar } from '../src/esteira.js';
import { reprovadas, IDEIAS } from '../src/ideias.js';
IDEIAS.ligado = false;
const rst = globalThis.setTimeout; globalThis.setTimeout = (f, ms) => rst(f, Math.max(1, ms / 1000));
const enc = new TextEncoder();
const sha256 = async s => Buffer.from(await crypto.subtle.digest('SHA-256', enc.encode(s))).toString('hex');
const U = { json: (o, st = 200) => ({ st, o }), sha256, iguais: (a, b) => a === b };
const req = (body, chave) => ({ url: 'https://teste.exemplo/x', json: async () => body, headers: { get: () => chave ? 'Bearer ' + chave : '' } });
const K = 'a'.repeat(40), L = 'PC do Leonardo', S = 'sessao-12345678';
let total = 0, ok = 0;
const conf = (n, c, d) => { total++; if (c) ok++; else console.log('  ERRADO ' + n + '  ' + JSON.stringify(d)); };
async function novo() {
  const m = new Map(), av = [];
  const s = { async get(k) { return structuredClone(m.get(k)); },
    async put(k, v) { if (typeof k === 'object') { for (const [a, b] of Object.entries(k)) m.set(a, structuredClone(b)); } else m.set(k, structuredClone(v)); },
    async delete(k) { (Array.isArray(k) ? k : [k]).forEach(x => m.delete(x)); } };
  const P = new M.ParteDoPC({ ctx: { storage: s }, avisarCelular: async (texto, titulo) => { av.push(titulo); } });
  P.av = av; P.st = s;
  const r = await P.rota(req({ chave: K, nome: 'Leonardo' }), '/pc/registrar', U);
  await P.ferramenta('ligar_pc', { codigo: r.o.codigo, apelido: L }, U);
  await P.ferramenta('ficha_cliente', { cliente: 'Padaria Azul', campos: { site: 'padariaazul.exemplo' } }, U).catch(() => {});
  P.poll = async () => (await P.rota(req({ versao: 'agente 1.13.8', nome: 'Leonardo', rodando: 0, livres: 9 }, K), '/pc/pedidos', U)).o.tarefas;
  P.T = a => P.ferramenta('tarefa_no_pc', { pc: L, ...a }, U);
  P.ver = (id, completo) => P.ferramenta('ver_tarefa_pc', { id, esperar: false, completo }, U);
  P.fim = (id, resposta, estado = 'feita', x = {}) => P.rota(req({ id, estado, resposta, sessao: S, ...x }, K), '/pc/resultado', U);
  P.t = async id => (await P.tarefas()).find(x => x.id === id);
  await P.poll();
  return P;
}
const g = (custo, modelo = 'claude-sonnet-5-5', tok = 1000) => ({ gasto: { custo_usd: custo, rodadas: 1, segundos: 5, entrada: tok + Math.round(custo * 1e4), modelo } });
const LER = 'SÓ LEITURA no Google Ads da loja: gasto, cliques e cidade de hoje. Uma tentativa cada, senão "não li".';
const NUM = 'Li às 12h10.\n- Gasto: R$ 19,62\n- Cliques: 14\n- Impressões: 285\n- CPC: R$ 1,40\n- Ontem: R$ 9,22, 329 impressões, 15 cliques\n- Semana: R$ 37,36, 728 impressões';

// 1) insistir
{
  const P = await novo();
  let a = await P.T({ texto: LER, tela: true });
  await P.poll(); await P.fim(a.id, NUM + '\n- Cidade: não consegui ler, a página não carregou.');
  let t = await P.t(a.id);
  conf('1 leitura quase inteira com "senão não li": entrega sem insistir e diz por quê', t.estado !== 'fila' && !t.insistiu && (t.progresso || []).some(x => /Não mandei tentar de novo/.test(x)), t);
  a = await P.T({ texto: LER, tela: true });
  await P.poll(); await P.fim(a.id, 'Não consegui ler o gasto nem os cliques: a página não abriu.');
  conf('1 não leu nada: insiste como sempre', !!(await P.t(a.id)).insistiu, await P.t(a.id));
  a = await P.T({ texto: 'Ache a foto do cardápio e me diga onde está', tela: true });
  await P.poll(); await P.fim(a.id, 'Não encontrei a foto em nenhuma pasta. Olhei 12 pastas, 345 arquivos, 1.200 fotos, 18/12, 19/12, 20/12, 21/12, 22/12 e 23/12.');
  conf('1 pedido que não é leitura com lacuna: insiste como sempre', !!(await P.t(a.id)).insistiu, await P.t(a.id));
  V.VOLTAS.ligado = false;
  a = await P.T({ texto: LER, tela: true });
  await P.poll(); await P.fim(a.id, NUM + '\n- Cidade: não consegui ler, a página não carregou.');
  conf('1 desligado: volta a insistir', !!(await P.t(a.id)).insistiu, await P.t(a.id));
  V.VOLTAS.ligado = true;
}
const T = (texto, resposta, x = {}) => ({ estado: 'feita', texto, resposta, ...x });
conf('1 parou no QR code e nada mais faltou', /QR code/.test(V.porQueNaoInsistir(T('Poste nos 2 grupos', 'Postei no primeiro.\nNo segundo não achei o grupo: o site está deslogado e pede QR code.')) || ''));
conf('1 QR code num item e outro item falhou por outro motivo: insiste', V.porQueNaoInsistir(T('Poste nos 2 grupos e ache a foto', 'O site pede QR code.\nNão achei a foto na pasta.')) === null);
conf('1 disse "3 caminhos" mas não escreveu quais: insiste', V.porQueNaoInsistir(T('Ache o vídeo', 'Não achei o vídeo depois de 3 caminhos.')) === null);
conf('1 escreveu os 3 caminhos: não insiste', V.porQueNaoInsistir(T('Ache o vídeo', 'Não achei o vídeo. Tentei 3 caminhos:\n1. A pasta Vídeos.\n2. A busca do Windows.\n3. O Drive.')) !== null);
conf('1 "Originais só leitura; publique" não é pedido de leitura', !V.dizSoLe('Copie os vídeos para a pasta nova e depois confira tudo com calma antes de responder qualquer coisa. Os originais são só leitura; publique o final'));
conf('1 pergunta e erro não mudam', V.porQueNaoInsistir(T(LER, NUM, { estado: 'pergunta' })) === null && V.porQueNaoInsistir(T(LER, NUM, { estado: 'erro' })) === null);
conf('1 vazio não quebra', V.porQueNaoInsistir(T('', '')) === null && V.porQueNaoInsistir(null) === null && V.parteQueFalta('') === 1);
// 2) print
conf('2 só olhou: sem print', V.soOlhou(T('SÓ LEITURA, não salve: veja o orçamento', 'Está R$ 30. Não cliquei em nada nem salvei nada.')));
conf('2 só leitura mas MEXEU: cobra o print', !V.soOlhou(T('SÓ LEITURA: veja o orçamento', 'Está R$ 30. Alterei o período e salvei.')));
conf('2 leitura com mudanças permitidas: cobra o print', !V.soOlhou(T('Quase tudo é SÓ LEITURA; as únicas mudanças permitidas são pausar', 'Está tudo igual.')));
conf('2 publicação: cobra o print', !V.soOlhou(T('Poste o story', 'O story está no ar.')));
// 3) revisor
const casosErro = ['1. Preço errado: R$ 10 é R$ 12', '1. A soma não fecha: faltam 4', '1. Faltou o item 3 do pedido', '1. Nome de outro cliente', '1. Palpite sem marcar', 'conta trocada', '[ERRO] hora errada', '1. Faltou a data', '[FALTOU] TEMPOS e o gasto R$ 5', '1. Não li a cidade e escrevi zero'];
conf('3 erro de número, conta, cliente, pedido e palpite sempre volta', casosErro.every(x => V.separarItens(x).vale.length), casosErro.filter(x => !V.separarItens(x).vale.length));
const casosForma = ['1. [JEITO] Faltou a linha TEMPOS', '1. [JEITO] Faltou a hora da leitura', '1. [JEITO] Não abri a imagem do print para conferir', '1. [JEITO] O print foi feito antes. Não há erro de número'];
conf('3 sem marca nenhuma, tudo é erro (nada se perde)', V.separarItens('1. Falta a hora: os números são das 14h, não de agora').vale.length === 1);
conf('3 detalhe de forma não volta', casosForma.every(x => !V.separarItens(x).vale.length), casosForma.filter(x => V.separarItens(x).vale.length));
conf('3 misturado: sai só o de forma', (s => s.vale.length === 1 && s.forma.length === 1 && /somas/.test(s.vale[0]))(V.separarItens('1. [JEITO] Faltou a linha TEMPOS 2. [ERRO] As somas não batem')));
{
  const P = await novo();
  const pede = async (x = {}) => { const a = await P.T({ texto: 'Escreva o resumo de vendas do mês para o cliente', tela: false, revisar: true }); await P.poll(); await P.fim(a.id, 'Vendas: 12 pedidos, R$ 300,00. Meta: 20 pedidos.', 'feita', x); return a.id; };
  let id = await pede(g(0.2)), it = (await P.poll()).find(x => x.id === id);
  conf('3 pedido da revisão traz as marcas e a volta única', it && /\[ERRO\]/.test(it.texto) && /CORRIGI:/.test(it.texto) && it.peso === 'leve', it);
  await P.fim(id, 'MELHORAR: 1. [JEITO] Faltou a linha TEMPOS', 'feita', g(0.25));
  let v = await P.ver(id, true);
  conf('3 só forma: entrega como estava, com o detalhe anotado', v.estado === 'feita' && /^Vendas: 12 pedidos/.test(v.resposta) && /só detalhe de forma/.test(v.revisao) && !(await P.poll()).some(x => x.id === id), v);
  conf('3 minutos e custo de cada volta guardados', (v.voltas_extras || []).length === 1 && /revisão: .*US\$ 0,05/.test(v.voltas_extras[0]), v.voltas_extras);
  id = await pede(); await P.poll();
  await P.fim(id, 'MELHORAR: 1. [JEITO] Faltou a hora da leitura');
  v = await P.ver(id, true);
  conf('3 cobrou a hora: o servidor põe a dele', /Hora: feito das \d\d:\d\d às \d\d:\d\d/.test(v.resposta), v.resposta);
  id = await pede(); await P.poll();
  await P.fim(id, 'CORRIGI: a meta é 25, não 20\nVendas: 12 pedidos, R$ 300,00. Meta: 25 pedidos.');
  v = await P.ver(id, true);
  conf('3 CORRIGI: sai corrigida na mesma volta', v.estado === 'feita' && /^Vendas: 12 pedidos, R\$ 300,00\. Meta: 25/.test(v.resposta) && /corrigi: a meta é 25/.test(v.revisao) && !(await P.poll()).some(x => x.id === id), v);
  for (const [n, r] of [['sem a entrega', 'CORRIGI: a meta é 25'], ['com a entrega encolhida', 'CORRIGI: a meta é 25\nMeta: 25.']]) {
    id = await pede(); await P.poll(); await P.fim(id, r);
    it = (await P.poll()).find(x => x.id === id);
    conf('3 CORRIGI ' + n + ': volta para corrigir, nada se perde', it && /revisor pediu/.test(it.texto) && /meta é 25/.test(it.texto) && /12 pedidos/.test((await P.t(id)).rev.entrega), it);
  }
  id = await pede(g(1, 'claude-opus-5-5')); it = (await P.poll()).find(x => x.id === id);
  conf('3 entrega feita no modelo forte: a correção não sai do modelo menor', it && !/CORRIGI:/.test(it.texto) && /\[ERRO\]/.test(it.texto), it && it.texto);
  id = await pede(); await P.poll(); await P.fim(id, 'MELHORAR: 1. [ERRO] R$ 300,00 não bate com a soma');
  conf('3 erro de verdade: manda corrigir', (await P.poll()).some(x => x.id === id && /não bate/.test(x.texto)));
}
// 4) custo da conversa não conta 2 vezes
{
  const P = await novo();
  const a = await P.T({ texto: 'Escreva a legenda do pão', tela: false });
  await P.poll(); await P.fim(a.id, 'Legenda: pão quente.', 'feita', g(0.3)); await P.poll(); await P.fim(a.id, 'APROVADO', 'feita', g(0.36));
  const d = Object.values(await P.st.get('pcGasto'))[0].total;
  conf('4 0,30 e depois 0,36 acumulado = 0,36, não 0,66', Math.abs(d.custo - 0.36) < 1e-6, d);
  conf('4 rodada parada à força (custo menor que o de antes) soma inteira', V.custoDaRodada({ custoAcum: 0.5 }, { custo_usd: 0.1 }) === 0.1);
}
// 5) hashtag que é nome de canal
conf('5 #nome-do-canal do pedido não é hashtag; hashtag nova é', !reprovadas({ texto: 'Poste no canal #avisos-gerais', resposta: 'Postei no #avisos-gerais.' }).some(x => x.id === 'hashtag') && reprovadas({ texto: 'Escreva a legenda do post', resposta: 'Pão quente #padaria' }).some(x => x.id === 'hashtag'));

// 6) pergunta velha
const agora = Date.now(), h = 3600e3, BR = ms => { const d = new Date(ms - 3 * h).toISOString(); return d.slice(8, 10) + '/' + d.slice(5, 7); };
const perg = (x = {}) => ({ id: 'p1', pc: 'pc1', estado: 'pergunta', cliente: 'Padaria Azul', criado: agora - 30 * h, atualizado: agora - 30 * h,
  texto: 'SÓ LEITURA no Google Ads da conta 111-222-3333: gasto, cliques, impressões e verba das campanhas ativas de ' + BR(agora - 30 * h), resposta: 'Não consegui abrir o Google Ads: pediu login. O que faço?', ...x });
const outra = (x = {}) => ({ id: 'o1', pc: 'pc1', estado: 'feita', cliente: 'Padaria Azul', criado: agora - 5 * h, atualizado: agora - 5 * h,
  texto: 'SÓ LEITURA no Google Ads da conta 111-222-3333: gasto, cliques, impressões e verba das campanhas ativas', resposta: 'Conta 111-222-3333. Gasto R$ 12,30, 45 cliques, 1.200 impressões, verba R$ 30,00, CPC 0,27.', ...x });
const m = (p, o, l) => Q.motivoAcabou(p, o, l, agora);
conf('6 outra tarefa leu o mesmo depois: fecha com a prova', (r => r && r.fecha && /o1/.test(r.prova))(m(perg(), [outra()])), m(perg(), [outra()]));
const naoFecha = {
  'a outra é de antes da pergunta': [perg(), [outra({ criado: agora - 40 * h })]],
  'a outra é de outro cliente': [perg(), [outra({ cliente: 'Loja Verde' })]],
  'a outra é de outra conta do mesmo cliente': [perg(), [outra({ texto: outra().texto.replace('111-222', '999-888'), resposta: outra().resposta.replace('111-222', '999-888') })]],
  'a outra também não leu': [perg(), [outra({ resposta: 'Não consegui ler o gasto de 111-222-3333 às 12:30, 12:31, 12:32, 12:33.' })]],
  'a outra é de outro site': [perg(), [outra({ texto: 'SÓ LEITURA na Shopee: gasto e cliques 111-222-3333' })]],
  'a outra é de outro assunto': [perg(), [outra({ texto: 'Google Ads 111-222-3333: trocar o telefone do anúncio' })]],
  'a outra deu erro': [perg(), [outra({ estado: 'erro' })]],
  'só passou o dia': [perg(), []]
};
for (const [n, [p, o]] of Object.entries(naoFecha)) conf('6 não fecha: ' + n, !(m(p, o) || {}).fecha, m(p, o));
const soLinha = {
  'pede licença para publicar': 'Não consegui abrir. Posso publicar mesmo assim?', 'código': 'Não consegui abrir: pediu o código enviado por SMS.',
  'dinheiro': 'A verba é R$ 30. Aumento para R$ 50?', 'campanha': 'Pauso a campanha?', 'senha': 'Não consegui entrar: pede senha.', 'escolha': 'Prefere a tabela por dia ou por semana?'
};
for (const [n, r] of Object.entries(soLinha)) conf('6 só ganha a linha, nunca fecha: ' + n, (x => !x || !x.fecha)(m(perg({ resposta: r }), [outra()])) && !Q.podeFecharSozinha(perg({ resposta: r })), m(perg({ resposta: r }), [outra()]));
for (const [n, tx] of Object.entries({ 'pedido que mexe': 'Pause a campanha da conta 111-222-3333 no Google Ads', 'leitura com mudanças permitidas': 'Quase tudo é SÓ LEITURA no Google Ads 111-222-3333, gasto, cliques, verba, campanhas; as únicas mudanças permitidas são pausar' }))
  conf('6 não fecha: ' + n, !Q.podeFecharSozinha(perg({ texto: tx })));
const lg = (estado, quando) => ({ 'pc1|google-ads:padaria-azul': { estado, quando } });
conf('6 login voltou e a leitura era de outro dia: fecha', (r => r && r.fecha && /logado/.test(r.prova))(m(perg(), [], lg('ok', agora - h))), m(perg(), [], lg('ok', agora - h)));
conf('6 login "ok" de antes da pergunta: não fecha', !m(perg(), [], lg('ok', agora - 40 * h)));
conf('6 login ainda deslogado: não fecha', !m(perg(), [], lg('deslogado', agora - h)));
conf('6 login voltou mas a leitura é de hoje: não fecha', !m(perg({ texto: 'SÓ LEITURA no Google Ads: gasto de ' + BR(agora), criado: agora - h, atualizado: agora - h }), [], lg('ok', agora)));
Q.PERG_VELHA.ligado = false; conf('6 desligado: nada', m(perg(), [outra()]) === null); Q.PERG_VELHA.ligado = true;
{
  const P = await novo();
  await P.st.put('pcTarefas', [perg({ num: 1 }), perg({ id: 'p2', num: 2, texto: 'Aumente a verba da conta 111-222-3333 no Google Ads: gasto, cliques, impressões, campanhas ativas', resposta: 'Aumento de R$ 30 para R$ 50?' }), outra()]);
  let e = await P.ferramenta('perguntas_pc', {}, U);
  conf('6 a de dinheiro fica na lista com a linha "parece resolvida"', e.perguntas.length === 2 && /Parece resolvida/.test(e.perguntas.find(x => x.id === 'p2').parece_resolvida || ''), e.perguntas);
  await vigiar(P, agora);
  e = await P.ferramenta('perguntas_pc', {}, U);
  const t = await P.t('p1');
  conf('6 no vigia: a de leitura sai da lista, guardada com a prova e a pergunta', e.perguntas.length === 1 && e.perguntas[0].id === 'p2' && t.estado === 'cancelada' && /^Não precisa mais: .*o1/.test(t.resposta) && /pediu login/.test(t.resposta) && (e.fechei_sozinho || [])[0].id === 'p1', { e, t });
  conf('6 nada foi mandado ao PC', !(await P.poll()).length);
}
// 7) já respondida
const pq = (resposta, x = {}) => ({ id: 'q', estado: 'pergunta', cliente: 'Padaria Azul', texto: 'Veja os pedidos na Shopee', resposta, ...x });
conf('7 resposta de fato é guardada', !!Q.fatoRespondido(pq('Não achei. Em qual Chrome está a conta da loja?'), 'No perfil Azul do Chrome'));
conf('7 número vira o texto da opção', (f => f && f.resposta === 'Perfil Azul')(Q.fatoRespondido(pq('Qual perfil do Chrome eu uso?\n1) Perfil Verde\n2) Perfil Azul'), '2')));
for (const r of ['sim', 'pode', 'Pode publicar no perfil Azul', 'a senha é azul123', 'o código é 123456', 'gaste R$ 50', 'ok', 'apague a pasta velha', 'manda pelo perfil Azul', 'qual você acha?', ''])
  conf('7 nunca guarda: "' + r + '"', !Q.fatoRespondido(pq('Em qual Chrome está a conta da loja?'), r));
conf('7 pergunta de licença não é guardada', !Q.fatoRespondido(pq('Posso usar a conta do outro Chrome?'), 'No perfil Azul do Chrome'));
{
  const P = await novo();
  await P.st.put('pcTarefas', [{ ...pq('Em qual Chrome está a conta da loja?'), pc: 'pc1', sessao: S, pasta: 'geral', tela: true, criado: agora, atualizado: agora }]);
  await P.ferramenta('responder_tarefa_pc', { id: 'q', texto: 'No perfil Azul do Chrome' }, U);
  const guardou = await P.st.get(Q.JA_DISSE.CHAVE);
  const l = await Q.linhaJaDisse(P.st, { cliente: 'Padaria Azul', texto: 'Conte os pedidos na Shopee' });
  conf('7 o próximo pedido do mesmo cliente e lugar leva a resposta, dizendo que não autoriza nada', guardou.length === 1 && /perfil Azul/.test(l) && /não autoriza/.test(l), { guardou, l });
  conf('7 outro cliente ou outro lugar não recebe', !(await Q.linhaJaDisse(P.st, { cliente: 'Loja Verde', texto: 'Conte os pedidos na Shopee' })) && !(await Q.linhaJaDisse(P.st, { cliente: 'Padaria Azul', texto: 'Veja o Google Ads' })));
  await Q.guardarFato(P.st, Q.fatoRespondido(pq('Em qual Chrome está a conta da loja?'), 'No perfil Novo do Chrome'));
  conf('7 resposta nova troca a velha', (await P.st.get(Q.JA_DISSE.CHAVE)).length === 1 && /Novo/.test(await Q.linhaJaDisse(P.st, { cliente: 'Padaria Azul', texto: 'Shopee' })));
  Q.JA_DISSE.ligado = false; conf('7 desligado: nada', !(await Q.linhaJaDisse(P.st, { cliente: 'Padaria Azul', texto: 'Shopee' }))); Q.JA_DISSE.ligado = true;
}
console.log('\nVoltas e perguntas: ' + ok + ' de ' + total + ' certos (' + Math.floor(100 * ok / total) + '%)');
process.exit(ok === total ? 0 : 1);

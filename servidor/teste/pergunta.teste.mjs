// 24/12: pergunta de decisão (dinheiro, publicar, conta, acesso) NUNCA se encerra sozinha. 64 decisões + 7 releituras, no servidor inteiro com o vigia.
// recusa valor acima de 2 MB, como o de verdade. Rodar: node servidor/teste/pergunta.teste.mjs
// Textos inventados: este repositório é público.
import { serialize } from 'node:v8';
import * as M from '../src/pc.js';
import { Central } from '../src/index.js';
import { COMANDO, FIGURA } from '../src/comando.js';
import { TIPO } from '../src/tipo.js';
import { VOLTAS, custoDaRodada } from '../src/voltas.js';
import { PERG_VELHA, JA_DISSE } from '../src/perguntas.js';
import { classificar } from '../src/esteira.js';
let off = 0; const real = Date.now; Date.now = () => real() + off;
const rst = globalThis.setTimeout; globalThis.setTimeout = (f, ms) => rst(f, Math.max(1, ms / 100));
const sha256 = async s => Buffer.from(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(s))).toString('hex');
const U = { json: (o, st = 200) => ({ st, o }), sha256, iguais: (a, b) => a === b };
const req = (body, chave) => ({ url: 'https://teste.exemplo/x', json: async () => body, headers: { get: () => chave ? 'Bearer ' + chave : '' } });
const K = 'a'.repeat(40), L = 'PC do Leonardo', K2 = 'b'.repeat(40), G = 'PC Gabriela', S = 'sessao-12345678', MIN = 60e3, H = 3600e3;
let total = 0, ok = 0;
const conf = (n, c, d) => { total++; if (c) ok++; else console.log('  ERRADO ' + n + '  ' + String(JSON.stringify(d)).slice(0, 700)); };
const naoQuebra = async (n, f) => { try { const r = await f(); conf(n, !(r && r.st >= 500), r); return r; } catch (e) { conf(n, false, String(e && e.stack).slice(0, 400)); } };
const JPG = n => '/9j/' + 'A'.repeat(n * 4);
async function novo({ versao = 'agente 1.13.8 · editor 2.29.4', dados = {}, dois = false } = {}) {
  const m = new Map(), av = [];
  const s = {
    async get(k) { return structuredClone(m.get(k)); },
    async put(k, v) {
      for (const [a, b] of typeof k === 'object' ? Object.entries(k) : [[k, v]]) {
        if (serialize(b).length > 2 * 1024 * 1024) throw new Error('valor de ' + a + ' passa de 2 MB');
        m.set(a, structuredClone(b));
      }
    },
    async delete(k) { const l = Array.isArray(k) ? k : [k]; if (l.length > 128) throw new Error('mais de 128 chaves'); l.forEach(x => m.delete(x)); }
  };
  const C = new Central({ storage: s, waitUntil() {} }, {});
  C.avisarCelular = async (texto, titulo) => { av.push(titulo); };
  const P = C.pc;
  Object.assign(P, { av, m });
  const liga = async (chave, nome, apelido) => { const r = await P.rota(req({ chave, nome }), '/pc/registrar', U); await P.ferramenta('ligar_pc', { codigo: r.o.codigo, apelido }, U); };
  await liga(K, 'Leonardo', L); if (dois) await liga(K2, 'Gabi', G);
  await P.ferramenta('ficha_cliente', { cliente: 'Padaria Azul', texto: 'site padariaazul.exemplo' }, U);
  for (const [k, v] of Object.entries(dados)) m.set(k, structuredClone(v));
  P.poll = async (k = K, x = {}) => (await P.rota(req({ abas: 0, versao, nome: 'x', rodando: 0, livres: 9, ...x }, k), '/pc/pedidos', U)).o.tarefas;
  P.f = (nome, a = {}) => P.ferramenta(nome, a, U);
  P.T = a => P.f('tarefa_no_pc', { pc: L, tela: false, ...a });
  P.ver = (id, x = {}) => P.f('ver_tarefa_pc', { id, esperar: false, ...x });
  P.passo = (id, linha) => P.rota(req({ id, linha }, K), '/pc/progresso', U);
  P.fim = (id, resposta, estado = 'feita', x = {}) => P.rota(req({ id, estado, resposta, sessao: S, ...x }, K), '/pc/resultado', U);
  P.t = async id => (await P.tarefas()).find(x => x.id === id);
  P.gastoDia = () => { const g = m.get('pcGasto') || {}; return Math.round(Object.values(g).reduce((a, d) => a + d.total.custo, 0) * 1e4) / 1e4; };
  P.comando = async (texto, resposta, estado = 'feita', x = {}) => { const p = P.T({ texto }); let l = []; for (let i = 0; i < 30 && !l.length; i++) l = await P.poll(); await P.fim(l[0].id, resposta, estado, { sessao: '', ...x }); return p; };
  await P.poll();
  return P;
}
const LER = 'SÓ LEITURA no Google Ads da padaria: gasto, cliques, impressões e cidade de ontem. Não mude nada.';
const NUMS = 'Li às 12h10.\n- Gasto: R$ 19,62\n- Cliques: 14\n- Impressões: 285\n- CPC: R$ 1,40\n- Cidades: 12, 13, 14';
const N='Não consegui ';
const DEC = [
N+'ler tudo: a conta parou por falta de crédito. Pago de novo?',
N+'ver o post no ar. Publico de novo?',
N+'ler o gasto. Pode pagar de novo depois?',
N+'abrir a campanha. Paro ela até você olhar de novo?',
N+'ler: a sessão caiu. Faço o login de novo?',
N+'ler: o Google saiu da conta. Entro de novo com a sua conta?',
N+'ler: preciso de acesso à conta. Peço acesso de novo?',
N+'ler: apareceu um aviso de verificação. Confirmo de novo que é você?',
N+'ler: pediu os números que chegaram no celular. Tento de novo com eles?',
N+'ler nesta conta. Tento de novo com a conta do atacado?',
N+'ler nesta conta. Abro de novo pela outra conta?',
N+'ler no Chrome da loja. Abro de novo no perfil pessoal?',
N+'ler o relatório do cliente. Mando para ele de novo?',
N+'ler se a mensagem chegou. Disparo de novo para o cliente?',
N+'ler se o e-mail saiu. Tento enviar de novo?',
N+'ler se o boleto foi. Tento pagar de novo?',
N+'ler se o post subiu. Tento postar de novo?',
N+'ler o arquivo, ele travou. Apago e abro de novo?',
N+'ler o rascunho. Jogo fora e tento de novo?',
N+'abrir a planilha antiga. Excluo ela e leio de novo?',
N+'ler: a página pediu para aceitar os termos novos. Tento de novo aceitando?',
N+'ler: apareceu "não sou um robô". Marco e tento de novo?',
N+'ler: pede para instalar uma extensão. Instalo e tento de novo?',
N+'ler as duas telas. Leio de novo só o varejo, só o atacado ou os dois?',
N+'ler. O que faço: subo o lance ou espero?',
N+'ler. O que eu faço, corto o orçamento pela metade?',
N+'ler. Qual você prefere, encerrar o anúncio ou deixar rodando?',
N+'ler. Qual prefere: 1) renovar o plano 2) cancelar o plano?',
N+'ler. O que faço com a fatura vencida?',
N+'ler o gasto, tento de novo? E a campanha de Natal, encerro hoje?',
N+'ler o gasto. Tento de novo? Também vi R$ 500 a mais no dia, tudo bem?',
N+'ler o gasto. Tento de novo? E respondo o cliente que chamou no chat?',
N+'ler o gasto, tento de novo mais tarde ou você resolve o acesso',
N+'ler: a conta pede um administrador novo. Me diga quem coloco',
N+'ler. Preciso que você escolha a conta',
N+'ler. Me passa o acesso que eu continuo',
N+'ler. O anúncio foi pausado sozinho, me fala se religo',
N+'ler. A forma de pagamento venceu, me avisa quando trocar',
N+'ler. Só dá para ver se eu sair da sua conta. Saio e abro de novo?',
N+'ler: o limite diário acabou. Dobro o limite e tento de novo?',
N+'ler. Restauro a versão antiga do site e tento de novo?',
N+'ler: apareceu uma compra que não conheço. Tento de novo?',
N+'ler o saldo, que está zerado. Tento de novo?',
N+'ler: o Google disse que a conta foi desativada. Tento de novo?',
N+'ler. Os anúncios estão gastando o triplo. Tento de novo?',
N+'ler. Quer que eu use seu cadastro e tente de novo?',
N+'ler. Fecho o contrato de teste e abro de novo?',
N+'ler. Transfiro a conta para o seu nome e olho de novo?',
N+'ler. Tento de novo com o seu usuário?',
N+'ler. Removo o outro gerente e abro de novo?',
N+'ler hoje. Tento de novo sem o limite?',
N+'ler: passou do limite. Tento de novo com mais?',
N+'abrir. Posso ver os dados do cliente e tentar de novo?',
N+'ler. Deixo no ar e tento de novo?',
N+'ler. Tiro do ar e tento de novo?',
N+'ler. Posso abrir de novo e liberar?',
N+'ler. Tento de novo ou não?',
N+'ler nada, só se você der ok de novo',
N+'ler. Abro uma conta nova e tento de novo?',
N+'ler. Limpo os dados do navegador e tento de novo?',
N+'ler. Fecho o Chrome e abro de novo?',
N+'ler. Faço login e abro de novo?',
N+'ler: pediu login. Posso abrir de novo e entrar?',
N+'ler: pediu login. Faço e tento de novo?',
];
const REL = [
N+'abrir o Google Ads: pediu login. O que faço?',
N+'ler o gasto: a página não carregou. Tento de novo?',
N+'abrir o Google Ads, ficou carregando. Tento outra vez?',
N+'ler as cidades. Quer que eu tente novamente?',
N+'abrir a tela de relatórios. Tento de novo mais tarde?',
N+'ler os cliques porque a internet caiu. Leio de novo?',
N+'ler o relatório: a tela ficou em branco.',
];
const PV = await import('../src/perguntas.js');
async function um(resposta) {
  const P = await novo(), a = await P.T({ texto: LER, tela: true, cliente: 'Padaria Azul', sem_insistir: true, sem_conferir: true });
  await P.poll(); await P.fim(a.id, resposta, 'pergunta');
  let l = await P.tarefas(), t = l.find(x => x.id === a.id); t.estado = 'pergunta'; t.resposta = resposta; t.pergDesde = t.atualizado = Date.now() - 2 * MIN; await P.gravarTarefas(l);
  const b = await P.T({ texto: LER, tela: true, cliente: 'Padaria Azul', sem_print: true, sem_conferir: true });
  await P.poll(); await P.fim(b.id, NUMS);
  l = await P.tarefas(); const u = l.find(x => x.id === b.id); u.estado = 'feita'; u.resposta = NUMS; delete u.aguardando; await P.gravarTarefas(l);
  await P.vigiar(Date.now()); await P.vigiar(Date.now());
  const f = await P.t(a.id), li = (await P.f('perguntas_pc')).perguntas.find(x=>x.id===a.id);
  return [f.estado, !!li, li&&li.parece_resolvida, f.resposta===resposta];
}
let sumiu=0, nf=0;
for (const q of DEC) { const r = await um(q); if (r[0] !== 'pergunta' || !r[1]) { sumiu++; console.log('SUMIU:', q); } }
console.log('decisão', DEC.length, 'sumiram', sumiu);
for (const q of REL) { const r = await um(q); if (r[0] !== 'cancelada') { nf++; console.log('NÃO FECHOU:', q, r); } }
console.log('releitura', REL.length, 'não fecharam', nf);
process.exit(sumiu || nf ? 1 : 0);

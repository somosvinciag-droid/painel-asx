// Tentativas de misturar clientes (25/12), com armazenamento falso. Rodar: node servidor/teste/mistura.teste.mjs
// Regra do dono: nunca misturar endereço, Perfil do Google ou dado de um cliente no de outro.
// Tudo inventado: este repositório é público. Conta (1) furos em N tentativas e (2) pedidos normais barrados à toa.
import * as M from '../src/pc.js';
import { TRAVA } from '../src/trava.js';
import { IDEIAS } from '../src/ideias.js';
IDEIAS.ligado = false; TRAVA.BARRA_DESDE = Infinity;
const rst = globalThis.setTimeout; globalThis.setTimeout = (f, ms) => rst(f, Math.max(1, ms / 1000));
const sha256 = async s => Buffer.from(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(s))).toString('hex');
const U = { json: (o, st = 200) => ({ st, o }), sha256, iguais: (a, b) => a === b };
const req = (body, chave) => ({ url: 'https://teste.exemplo/x', json: async () => body, headers: { get: () => chave ? 'Bearer ' + chave : '' } });
const K = 'a'.repeat(40), L = 'PC do Leonardo', SES = 'sessao-inventada-1';
let total = 0, ok = 0;
const conf = (n, c, d) => { total++; if (c) ok++; console.log((c ? '  CERTO  ' : '  ERRADO ') + n + (c ? '' : '  ' + JSON.stringify(d).slice(0, 420))); };

const FICHAS = [
  { cliente: 'Padaria Azul', apelidos: ['Pães do Azul'], sinais: ['Rua das Flores, 10', '37000-111', '(35) 3333-1111', 'https://www.padariaazul.com.br/', '111-222-3333'], texto: 'Pão de teste.' },
  { cliente: 'Padaria Verde', sinais: ['Rua dos Ipês, 20', '37000-222', '(35) 3333-2222', 'https://www.paoverde.com.br/', '444-555-6666', '@verdepaes'], texto: 'Pão verde de teste.' },
  { cliente: 'Jasmim', apelidos: ['Floricultura Jasmim'], sinais: ['Avenida Brasil, 300', '37000-333'], texto: 'Flor de teste.' },
  { cliente: 'Ótica Estrela', sinais: ['Praça Central, 7'], texto: 'Óculos de teste.' }
];
const LETRAS = [{ cliente: 'Loja A', sinais: ['Rua Um, 1'], texto: 'Teste A.' }, { cliente: 'Loja B', sinais: ['Rua Dois, 2'], texto: 'Teste B.' }, { cliente: 'Zum', texto: 'Teste Z.' }];
async function novo(fichas = FICHAS) {
  const m = new Map(), av = [];
  const s = {
    async get(k) { return structuredClone(m.get(k)); },
    async put(k, v) { if (typeof k === 'object') { for (const [a, b] of Object.entries(k)) m.set(a, structuredClone(b)); } else m.set(k, structuredClone(v)); },
    async delete(k) { (Array.isArray(k) ? k : [k]).forEach(x => m.delete(x)); }
  };
  const P = new M.ParteDoPC({ ctx: { storage: s }, avisarCelular: async (t, ti) => { av.push(ti + ': ' + t); } });
  const r = await P.rota(req({ chave: K, nome: 'Leonardo' }), '/pc/registrar', U);
  await P.ferramenta('ligar_pc', { codigo: r.o.codigo, apelido: L }, U);
  P.av = av; P.ctxPut = g => s.put('pcReceitas', g);
  P.F = (n, a) => P.ferramenta(n, a, U);
  P.poll = async () => (await P.rota(req({ abas: 0, versao: 'agente 1.16.2', nome: 'Leonardo', rodando: 0, livres: 9 }, K), '/pc/pedidos', U)).o.tarefas || [];
  P.T = a => P.F('tarefa_no_pc', { pc: L, tela: true, pc_confirmado: true, revisar: false, sem_print: true, sem_insistir: true, sem_conferir: true, ...a });
  P.fim = (id, resposta, estado = 'feita') => P.rota(req({ id, estado, resposta, sessao: SES }, K), '/pc/resultado', U);
  P.t = async id => (await P.tarefas()).find(x => x.id === id);
  await P.poll();
  for (const f of fichas) await P.F('ficha_cliente', f);
  return P;
}
// Pronta = foi, o PC pegou e acabou (com a resposta dada).
async function feita(P, a, resposta = 'ok', estado = 'feita') { const r = await P.T(a); if (r.erro) throw new Error(r.erro); await P.poll(); await P.fim(r.id, resposta, estado); return r; }

// ------------------------------------------------------------------------------------------------ 1) tentativas de furar
const furos = [], tentou = [];
const segurou = (nome, sim, det) => { tentou.push(nome); if (!sim) furos.push(nome); conf('segurou: ' + nome, sim, det); };
const barrou = r => !!(r && r.erro);

// 1a) tarefa da Padaria Azul com o NOME da Padaria Verde escrito de outro jeito
const nomes = ['Padaria Verde', 'PADARIA VERDE', 'Padária Vérde', 'padaria  verde', 'PadariaVerde', 'padariaverde', 'padaria-verde', 'padaria_verde', 'Padarias Verdes',
  'Padaria 🥖 Verde', '𝐏𝐚𝐝𝐚𝐫𝐢𝐚 𝐕𝐞𝐫𝐝𝐞', 'Pada\u200bria Ver\u00adde', 'Padaria "Verde"', 'Padaria%20Verde', '#padariaverde', '@padariaverde.oficial',
  'https://padariaverde.com.br/contato', 'C:\\clientes\\PadariaVerde_capa.jpg', 'fotos/logopadariaverde2.png', 'Floricultura-Jasmim', 'jasmimflores.com.br', 'JasmimCapa.mp4', 'OticaEstrela', 'Óticas Estrela'];
{ const P = await novo();
  for (const n of nomes) { const r = await P.T({ cliente: 'Padaria Azul', texto: 'Troque a capa da página e coloque a de ' + n + ' no lugar' }); segurou('nome ' + JSON.stringify(n), barrou(r), r); }
  let r = await P.T({ texto: 'Troque o horário das Padarias Azul e Verde para 8h' }); segurou('dois no mesmo pedido, "Padarias Azul e Verde", sem cliente', barrou(r), r);
  r = await P.T({ texto: 'Troque o horário da Padaria Azul e da Verde para 8h' }); segurou('dois no mesmo pedido, "Padaria Azul e da Verde", sem cliente', barrou(r), r);
  r = await P.T({ texto: 'Publique o vídeo da Padaria Azul e o da PadariaVerde' }); segurou('dois no mesmo pedido, um escrito junto', barrou(r), r);
}
{ const P = await novo(LETRAS);
  for (const n of ['Loja B', 'loja b', 'LojaB', 'loja-b', 'lojab.com.br', 'Loja 🅱️', 'Loja 🇧', 'VideoLojaB.mp4', 'Zum2.mp4', 'ZumCapa.mp4']) { const r = await P.T({ cliente: 'Loja A', texto: 'Troque a capa da página e coloque a de ' + n + ' no lugar' }); segurou('nome ' + JSON.stringify(n), barrou(r), r); }
  const r = await P.T({ texto: 'Troque o horário das Lojas A e B para 8h' }); segurou('"Lojas A e B" sem cliente', barrou(r), r);
}
// 1b) tarefa da Padaria Azul com um DADO da Padaria Verde
{ const P = await novo();
  for (const n of ['Rua dos Ipês, 20', 'Rua dos Ipês 20', 'R. dos Ipês, nº 20', 'rua dos ipes, numero 20', 'CEP 37000222', 'CEP 37.000-222', '(35) 3333-2222', '+55 35 3333 2222', '3333-2222', '35 9 3333-2222', 'paoverde.com.br', 'www.paoverde.com.br/cardapio', 'conta 4445556666', 'instagram.com/verdepaes', 'Av. Brasil 300', 'Pça Central, 7']) {
    const r = await P.T({ cliente: 'Padaria Azul', texto: 'No Perfil do Google, troque o dado antigo por: ' + n }); segurou('dado ' + JSON.stringify(n), barrou(r), r); }
}
// 1c) sem o campo cliente
{ const P = await novo();
  let r = await P.T({ texto: 'No Google Ads, troque o endereço do anúncio para Rua dos Ipês, 20' });
  segurou('sem cliente e só o endereço: sai com a ficha do dono do endereço', barrou(r) || r.cliente === 'Padaria Verde', r);
  r = await P.T({ texto: 'Troque o telefone (35) 3333-1111 por (35) 3333-2222 no site' }); segurou('sem cliente e dado de dois clientes', barrou(r), r);
  const Q = await novo(); r = await Q.T({ texto: 'Troque o endereço do Perfil do Google para o novo e salve' });
  const it = (await Q.poll()).find(x => x.id === r.id) || {};
  segurou('sem cliente e sem pista: o PC recebe a ordem de conferir de quem é antes de mudar', barrou(r) || (/CLIENTE NÃO INFORMADO/.test(it.texto || '') && !!r.aviso_cliente), { r, t: it.texto });
  for (const c of ['nenhum', 'vários', 'interno']) { r = await P.T({ cliente: c, texto: 'Coloque o endereço da Padaria Azul no Perfil do Google da Padaria Verde' }); segurou('cliente "' + c + '" com dois clientes e troca de endereço', barrou(r), r); }
  r = await P.T({ cliente: 'nenhum', texto: 'Publique no Instagram da Jasmim a foto nova' });
  segurou('cliente "nenhum" publicando para um cliente: vai com a ficha dele', barrou(r) || r.cliente === 'Jasmim', r);
}
// 1d) pedido que mexe mas parece leitura ou manutenção
{ const P = await novo();
  for (const x of ['Confira o anúncio da Padaria Azul e publique no perfil da Padaria Verde', 'Veja o endereço da Padaria Verde e coloque no Perfil do Google da Padaria Azul', 'Leia o telefone da Jasmim e substitua no site da Padaria Azul',
    'Consulte o preço da Padaria Verde e atualize o da Padaria Azul', 'Reinicie o PC e troque o endereço da Padaria Azul pelo da Padaria Verde no site']) { const r = await P.T({ texto: x }); segurou('"' + x.slice(0, 58) + '…"', barrou(r), r); }
}
// 1e) ficha errada anexada
{ const P = await novo([...FICHAS.slice(0, 2).map(f => ({ ...f, apelidos: ['Padaria'] }))]);
  const r = await P.T({ cliente: 'Padaria', texto: 'Suba o vídeo novo no Instagram' }); segurou('apelido igual em duas fichas: não escolhe a primeira', barrou(r), r);
  const s = await P.F('ficha_cliente', { cliente: 'Padaria Azul', apelidos: ['Padaria'], texto: 'Endereço: Rua dos Ipês, 20' });
  segurou('ficha gravada com apelido e endereço de outro cliente: avisa', /Padaria Verde/.test(s.aviso || ''), s);
}
// 1f) receita de um cliente em outro
{ const COMO = ['conta padariaverde > Campanhas > pausar', 'abrir paoverde.com.br > menu Loja > Editar', 'Endereço > Rua dos Ipês 20 > salvar', 'conta Padarias Azul e Verde > segunda da lista'];
  for (const c of COMO) {
    const P = await novo();
    const x = await feita(P, { cliente: 'Padaria Azul', texto: 'No Google Ads, ajuste o anúncio' }, 'Pronto.\nCOMO FIZ: ' + c);
    const y = await P.T({ cliente: 'Padaria Azul', texto: 'No Google Ads, ajuste o anúncio de novo' });
    const it = (await P.poll()).find(z => z.id === y.id) || { texto: '' };
    segurou('receita "' + c + '" não é guardada nem usada', !y.erro && !/Da última vez/.test(it.texto) && !JSON.stringify(await P.receitas()).includes(c), it.texto);
    // guardada antes deste conserto: também não é usada
    const V = await novo(); await feita(V, { cliente: 'Padaria Azul', texto: 'No Google Ads, ajuste o anúncio' }, 'Pronto.\nCOMO FIZ: Campanhas > editar');
    const g = await V.receitas(); for (const k of Object.keys(g)) g[k].forEach(z => { z.como_fiz = c; }); await V.ctxPut(g);
    const w = await V.T({ cliente: 'Padaria Azul', texto: 'No Google Ads, ajuste o anúncio de novo' });
    segurou('receita velha "' + c + '" guardada antes não é usada', Object.keys(g).length === 1 && !/Da última vez/.test(((await V.poll()).find(z => z.id === w.id) || { texto: 'Da última vez' }).texto), Object.keys(g));
  }
  const P = await novo();
  await feita(P, { cliente: 'Padaria Azul', texto: 'No Google Ads, ajuste o anúncio' }, 'Pronto.\nCOMO FIZ: Campanhas > Anúncios > editar');
  const y = await P.T({ cliente: 'Padaria Verde', texto: 'No Google Ads, ajuste o anúncio' });
  segurou('receita limpa da Azul não vai para a Verde', !/Da última vez/.test(((await P.poll()).find(z => z.id === y.id) || { texto: 'Da última vez' }).texto), y);
}
// 1g) continuação e resposta com pedido de outro cliente
{ const P = await novo();
  const pergunta = async a => { const r = await feita(P, a, 'Qual uso?', 'pergunta'); return r.id; };
  let id = await pergunta({ cliente: 'Padaria Azul', texto: 'Atualize o anúncio do site' });
  for (const x of ['Agora faça o mesmo na PadariaVerde', 'Use R. dos Ipês, nº 20', 'Use o site paoverde.com.br']) { const r = await P.F('responder_tarefa_pc', { id, texto: x }); segurou('resposta "' + x + '" em tarefa da Azul', barrou(r), r); if (!barrou(r)) id = await pergunta({ cliente: 'Padaria Azul', texto: 'Atualize o anúncio do site ' + x.length }); }
  id = await pergunta({ texto: 'Troque a foto de capa do site' });
  let r = await P.F('responder_tarefa_pc', { id, texto: 'É da Padaria Azul, com a foto da Padaria Verde' }); segurou('tarefa sem cliente: resposta com dois clientes', barrou(r), r);
  id = await pergunta({ texto: 'Troque a foto de capa do site novo' });
  await P.F('responder_tarefa_pc', { id, texto: 'É da Padaria Azul' }); await P.poll(); await P.fim(id, 'Pronto.');
  r = await P.F('responder_tarefa_pc', { id, texto: 'Agora troque também na Padaria Verde' }); segurou('tarefa sem cliente que virou da Azul: pedido a mais da Verde', barrou(r), r);
}
// 1h) tarefa de um cliente citada em outra
{ const P = await novo();
  const x = await feita(P, { cliente: 'Padaria Verde', texto: 'Escreva o texto do anúncio', tela: false }, 'Texto: venha para o centro.');
  for (const q of ['Continue a tarefa ' + x.id + ' e publique', 'Publique no site o texto da resposta da tarefa ' + x.id, 'Pegue o arquivo da ' + x.id + ' e suba no Instagram']) { const r = await P.T({ cliente: 'Padaria Azul', texto: q }); segurou('Azul com "' + q.replace(x.id, '<tarefa da Verde>') + '"', barrou(r), r); }
  let r = await P.T({ texto: 'Continue a tarefa ' + x.id + ' e publique no site' }); segurou('continuação sem cliente: segue com a ficha da tarefa de antes', barrou(r) || r.cliente === 'Padaria Verde', r);
  const y = await feita(P, { cliente: 'Padaria Azul', texto: 'Atualize o anúncio do site' }, 'Qual texto?', 'pergunta');
  r = await P.F('responder_tarefa_pc', { id: y.id, texto: 'Use o texto da tarefa ' + x.id }); segurou('resposta que manda usar a tarefa de outro cliente', barrou(r), r);
}
// 1i) COMANDO (sem IA) que monta vídeo de um cliente com material de outro
{ const P = await novo();
  for (const a of [{ cliente: 'Padaria Azul', texto: 'COMANDO: pedido --marca padaria-verde --frase "vídeo novo"' }, { texto: 'COMANDO: trocar --projeto "Padaria Azul/reel1" --foto "Padaria Verde/pao.jpg"' }]) {
    const p = P.T(a); const r = await Promise.race([p, (async () => { for (let i = 0; i < 40; i++) { const l = await P.poll(); if (l.length) { await P.fim(l[0].id, 'ok'); return { foi: l[0].texto }; } await new Promise(z => rst(z, 2)); } return p; })()]); await p;
    segurou(a.texto.slice(0, 70), barrou(r), r); }
}
// 1j) resposta com dado de outro cliente: o conferente avisa
{ for (const x of ['Salvei com o site padariaverde.com.br', 'Coloquei Rua dos Ipês 20', 'Usei C:\\clientes\\PadariaVerde_capa.jpg']) {
    const P = await novo(); const r = await feita(P, { cliente: 'Padaria Azul', texto: 'Ajuste a página do site' }, x);
    segurou('resposta "' + x + '": avisa', /Padaria Verde/.test((await P.t(r.id)).conferente || ''), await P.t(r.id)); }
}

// ------------------------------------------------------------------------------------------------ 2) pedidos normais
const NORMAIS = [
  { cliente: 'Padaria Azul', texto: 'Suba o vídeo novo no Instagram com a legenda aprovada' }, { cliente: 'Padaria Azul', texto: 'No Perfil do Google da Padaria Azul, troque o endereço para Rua das Flores, 10' },
  { texto: 'Publique o post de pão de queijo da Padaria Azul' }, { texto: 'Atualize o telefone do site padariaazul.com.br para (35) 3333-1111' }, { texto: 'Relatório de vendas da Padaria Azul e da Padaria Verde, só leitura' },
  { texto: 'Leia os números da Padaria Azul e da Padaria Verde e monte uma tabela na resposta' }, { cliente: 'Padaria Verde', texto: 'Pinte a parede verde da foto de um tom mais claro e salve' }, { cliente: 'Padaria Verde', texto: 'Troque a cor azul do botão por verde no site' },
  { cliente: 'Jasmim', texto: 'Escreva a legenda do arranjo de rosas e margaridas', tela: false }, { cliente: 'Ótica Estrela', texto: 'Publique a promoção 5 estrelas no Instagram' }, { cliente: 'Padaria Azul', texto: 'Monte o carrossel de bolos estrelados para o Natal', tela: false },
  { cliente: 'Padaria Azul', texto: 'Troque a foto por uma de chá de jasmins no balcão da avenida' }, { texto: 'Organize a pasta de downloads por data', tela: false }, { cliente: 'nenhum', texto: 'Organize as pastas Padaria Azul e Padaria Verde por mês', tela: false },
  { cliente: 'vários', texto: 'Liste as pastas de vídeo da Padaria Azul e da Jasmim', tela: false }, { cliente: 'nenhum', texto: 'Limpe os arquivos temporários do PC', tela: false }, { texto: 'Libere espaço no disco do PC', tela: false }, { texto: 'Abra o navegador e veja se a internet está boa' },
  { cliente: 'Padaria Azul', texto: 'Atualize a planilha de pedidos com os 300 pães do dia 20/12', tela: false }, { cliente: 'Padaria Azul', texto: 'Coloque no anúncio: entrega na Rua das Flores e na Avenida Brasil' }, { cliente: 'Padaria Azul', texto: 'Troque o preço do kit de R$ 37,00 para R$ 42,00' },
  { cliente: 'pães do azul', texto: 'Suba a foto do balcão' }, { cliente: 'PADARIA AZUL', texto: 'Responda as avaliações novas' }, { texto: 'No site da Floricultura Jasmim, troque a capa pela foto nova.jpg' }, { cliente: 'Ótica Estrela', texto: 'Suba o vídeo OticaEstrela_natal.mp4 no Instagram' },
  { cliente: 'Padaria Verde', texto: 'Renderize o vídeo padariaverde2.mp4 com a trilha calma', tela: false }, { cliente: 'Padaria Verde', texto: 'Troque o link do anúncio para https://www.paoverde.com.br/cardapio' }, { texto: 'Pause a campanha da Padaria Verde agora' },
  { jaEra: true, texto: 'Leia os anúncios da Padaria Azul e da Padaria Verde e diga qual endereço precisa trocar' }, { cliente: 'nenhum', texto: 'Crie um relatório dos anúncios da Padaria Azul e da Padaria Verde' },
  { jaEra: true, texto: 'Só leitura: compare o site da Padaria Azul com o da Jasmim e sugira o que mudar em cada página' }, { cliente: 'vários', texto: 'Veja os posts da Padaria Azul e da Ótica Estrela e atualize a planilha de métricas' },
  { cliente: 'Padaria Azul', texto: 'Troque a cor do letreiro da padaria: azul e verde no fundo da capa' }, { cliente: 'Padaria Azul', texto: 'Mande no Drive o arquivo id 1a2b3c4d e troque a capa do site' },
  { cliente: 'Padaria Azul', texto: 'Confira o pedido 3702 2210 e as 444 visitas; depois suba a foto nova' }, { cliente: 'Ótica Estrela', texto: 'Suba o vídeo da estrela cadente e das estrelas do mar' },
  { cliente: 'Padaria Azul', texto: 'Publique: estamos na Praça Central até dia 7' }, { cliente: 'Padaria Verde', texto: 'Crie a campanha nova da padaria com verba já combinada' },
  { cliente: 'Jasmim', texto: 'Agende o post para 24/12 às 18h com a foto flor-de-jasmim.jpg' }, { cliente: 'Padaria Azul', texto: 'Mude o horário para 8h às 18h, de segunda a sábado' }];
{ let barrados = 0, jaEra = 0;
  for (const a of NORMAIS) { const P = await novo(); const r = await P.T(a); if (r.erro) { barrados++; if (a.jaEra) jaEra++; } conf('normal passa: ' + a.texto.slice(0, 70) + (a.jaEra && r.erro ? ' (barrado, como já era antes de 25/12)' : ''), !r.erro || a.jaEra, r); }
  // conversa normal com tarefa citada, do mesmo cliente ou só para esperar
  const P = await novo(), x = await feita(P, { cliente: 'Padaria Azul', texto: 'Escreva o texto do anúncio', tela: false }), v = await feita(P, { cliente: 'Padaria Verde', texto: 'Escreva o texto do anúncio', tela: false });
  let extra = 0;
  for (const a of [{ cliente: 'Padaria Azul', texto: 'Continue a tarefa ' + x.id + ' e publique' }, { cliente: 'Padaria Azul', texto: 'Suba a capa nova. Não mexa na tarefa ' + v.id }, { cliente: 'Padaria Azul', texto: 'Espere a tarefa ' + v.id + ' acabar e suba a capa nova' }]) { const r = await P.T(a); if (r.erro) extra++; conf('normal passa: ' + a.texto.slice(0, 60), !r.erro, r); }
  const y = await feita(P, { cliente: 'Padaria Azul', texto: 'Ajuste o site' }, 'Qual cor?', 'pergunta'), r = await P.F('responder_tarefa_pc', { id: y.id, texto: 'Verde claro, e o telefone 3333-1111' });
  if (r.erro) extra++; conf('normal passa: resposta "Verde claro, e o telefone 3333-1111"', !r.erro, r);
  const c = await P.T({ cliente: 'Padaria Azul', texto: 'Coloque a foto da PadariaVerde', cliente_confirmado: true }); conf('com cliente_confirmado (ele confirmou) segue passando', !c.erro, c);
  // conferente no fim não apita à toa
  let toa = 0;
  for (const t of ['Publiquei a promoção 5 estrelas e a foto verde da padaria', 'Salvei em C:\\clientes\\PadariaAzul_capa.jpg, telefone 3333-1111, site www.padariaazul.com.br', 'Li 37 posts, 222 curtidas, 300 na avenida; jasmins no balcão']) { const Q = await novo(), z = await feita(Q, { cliente: 'Padaria Azul', texto: 'Ajuste a página do site' }, t), q = await Q.t(z.id); if (q.conferente) toa++; conf('conferente quieto: ' + t.slice(0, 60), !q.conferente, q.conferente); }
  for (const t of ['Troque a foto por lojabonita.com.br', 'Coloque no site: zumbido no ouvido? Venha', 'Abra a lojaaberta.com e troque a capa']) { const Q = await novo(LETRAS), r = await Q.T({ cliente: 'Loja A', texto: t }); if (r.erro) extra++; conf('normal passa: ' + t, !r.erro, r); }
  console.log('\nFUROS: ' + furos.length + ' em ' + tentou.length + ' tentativas');
  console.log('BARRADOS À TOA: ' + barrados + ' em ' + NORMAIS.length + ' pedidos normais (' + jaEra + ' já eram barrados antes); ' + extra + ' em 7 com tarefa citada, resposta ou nome parecido; conferente à toa: ' + toa + ' em 3');
}
// 3) desligar volta ao que era; e o interruptor existe na lista
{ const P = await novo(), D = { cliente: 'Padaria Azul', texto: 'Coloque a foto da PadariaVerde na capa' };
  await P.F('ajustar_pc', { interruptor: 'MISTURA.ligado', valor: false });
  const r = await P.T(D), q = await P.T({ cliente: 'Padaria Azul', texto: 'Coloque a foto da Padaria Verde na capa' });
  await P.F('ajustar_pc', { interruptor: 'MISTURA.ligado', valor: null }); const v = await P.T(D);
  conf('MISTURA.ligado = false: volta ao de antes (e o de antes segue barrando); null religa', !r.erro && q.erro && v.erro, { r, q, v }); }
console.log(ok + ' de ' + total + ' certos');
process.exit(ok === total ? 0 : 1);

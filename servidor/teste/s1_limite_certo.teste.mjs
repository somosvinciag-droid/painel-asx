// Limite certo na primeira (src/limite.js, 24/12). Rodar: node servidor/teste/s1_limite_certo.teste.mjs
// Casos com a forma dos pedidos reais, com nomes, pastas e códigos de mentira (este repositório é público).
import * as M from '../src/pc.js';
import * as T from '../src/tipo.js';
import { IDEIAS } from '../src/ideias.js';
IDEIAS.ligado = false;
let L = null; try { L = await import('../src/limite.js'); } catch (e) { /* na base não existe: os casos falham */ }
const rst = globalThis.setTimeout; globalThis.setTimeout = (f, ms) => rst(f, Math.max(1, ms / 1000));
const enc = new TextEncoder();
const sha256 = async s => Buffer.from(await crypto.subtle.digest('SHA-256', enc.encode(s))).toString('hex');
const U = { json: (o, st = 200) => ({ st, o }), sha256, iguais: (a, b) => a === b };
const req = (body, chave) => ({ url: 'https://teste.exemplo/x', json: async () => body, headers: { get: () => chave ? 'Bearer ' + chave : '' } });
const K = 'a'.repeat(40), PC = 'PC do Leonardo';
let total = 0, ok = 0;
const conf = (n, c, d) => { total++; if (c) ok++; console.log((c ? '  CERTO  ' : '  ERRADO ') + n + (c ? '' : '  ' + JSON.stringify(d))); };
async function novo() {
  const m = new Map();
  const s = { async get(k) { return structuredClone(m.get(k)); }, async delete(k) { (Array.isArray(k) ? k : [k]).forEach(x => m.delete(x)); },
    async put(k, v) { if (typeof k === 'object') { for (const [a, b] of Object.entries(k)) m.set(a, structuredClone(b)); } else m.set(k, structuredClone(v)); } };
  const P = new M.ParteDoPC({ ctx: { storage: s }, avisarCelular: async () => {} });
  const r = await P.rota(req({ chave: K, nome: 'Leonardo' }), '/pc/registrar', U);
  await P.ferramenta('ligar_pc', { codigo: r.o.codigo, apelido: PC }, U);
  P.poll = async () => (await P.rota(req({ abas: 0, versao: 'agente 1.13.8', nome: 'Leonardo', rodando: 0, livres: 9 }, K), '/pc/pedidos', U)).o.tarefas;
  P.cria = async (texto, o = {}) => { const a = await P.ferramenta('tarefa_no_pc', { pc: PC, texto, tela: false, ...o }, U); const t = (await P.tarefas()).find(x => x.id === a.id); return t || { erro: a }; };
  return P;
}
const CUID = ' Só terminal, sem navegador, sem tela.\nCUIDADOS: não feche o "Claude no PC"; não apague nada; não instale programa; não ligue a versão nova.\n';
const SOLEITURA = ' Só arquivos e terminal: sem tela, sem navegador, sem login. Originais SÓ LEITURA; nada apagado, movido nem instalado.\n';

// [nome, minutos de trabalho medidos, limite que tinha na hora, texto, campos]. O agente para 3 min antes do limite para salvar.
const PESADAS = [
  ['montar versão esperando', 7.7, 10, 'OBJETIVO: montar AO LADO a versão nova do Editor, sem ligar nada (a versão em uso continua a mesma).' + CUID + 'PASSOS:\n1) mostre o atual.txt\n2) pegue o instalador do ramo e extraia o zip na pasta desta tarefa.\n3) .\\py.bat instalador\\trocar.py montar --ramo novo\n4) .\\py.bat instalador\\trocar.py estado\nVOLTE COM: a saída inteira e quantos segundos o passo 3 levou.'],
  ['16 cortes e envio', 40.7, 10, 'OBJETIVO: cortar 16 pedacinhos curtos de gravações do Cliente A e subir ao Google Drive, para a montagem na nuvem.' + SOLEITURA + 'Se já houver ffmpeg rodando no PC, espere até 4 min. 1 ffmpeg por vez, num script só. Mire 7 min.\nCOMANDO: ffmpeg -n -ss INICIO -i ORIGINAL -t DUR -c:v libx265 SAIDA.mp4\nk01 | 0001 | 7.6 | 1.4\nk02 | 0002 | 11.4 | 1.6\nSUBIR: junte os 16 num curtos.tar, parta em pedaços e suba cada pedaço pelo conector Google Drive.\nVOLTE COM: duração e tamanho.'],
  ['25 vídeos em folha, escolha e envio', 31.6, 30, 'OBJETIVO: achar fotos boas e NOVAS do CLIENTE B para um post. Só ler e copiar; não apague, mova nem altere nada do original.\n1) No Google Drive montado neste PC, abra as pastas "B 5" e "Vídeos B". São vídeos grandes.\n2) De cada vídeo, com o ffmpeg do Editor, tire 1 quadro a cada 2 s em miniatura e monte uma folha de contato numerada. Rode um por vez.\n3) Olhe as folhas e escolha até 8 quadros NÍTIDOS, sem rosto cortado.\nENTREGA: envie pelo conector do Google Drive as folhas e os quadros. Nada é publicado.\nRESPOSTA: o id de cada um.'],
  ['navegador que baixa e converte', 28.8, 20, 'OBJETIVO: pegar as 3 referências de formato que faltam (posts públicos). SÓ LEITURA: nada de curtir, comentar nem publicar. Use o Chrome JÁ aberto, em aba; feche só a sua.\nITENS: 1) https://www.exemplo.com/x/reel/AAAAAAAAAA1/  2) https://www.exemplo.com/x/reel/AAAAAAAAAA2/  3) https://www.exemplo.com/x/reel/AAAAAAAAAA3/\nPara cada: guarde o vídeo e suba pelo conector Google Drive (acima de 6 MB: antes faça com ffmpeg uma cópia de 540 de largura, e suba essa). Não compartilhe.\nVOLTE COM: nome, duração e id.', { tela: true }],
  ['cortes, folhas e envio', 14.6, 5, 'OBJETIVO: folhas de contato e cortes curtos de 6 gravações do CLIENTE A que já estão na pasta orig, e subir para o Drive.' + SOLEITURA + '1) FOLHAS: 1 quadro a cada 1 s.\n2) CORTES dos .MP4: ffmpeg -ss <inicio> -t <duração>.\na_1.1.mp4 (1.1 a 3.3) | a_4.8.mp4 (4.8 a 5.5) | b_0.0.mp4 (0 a 0.7)\n3) SUBIR tudo pelo conector Google Drive.\nVOLTE COM: id de cada arquivo.'],
  ['recorte sem converter e envio', 12.1, 10, 'Continuação, versão mínima, SEM converter vídeo.' + SOLEITURA + '1) Pare só o script antigo.\n2) Recorte SEM converter (copia só os bytes do trecho), com o recorte.py: x_0840.MP4, trechos 2.8 3.7; x_0027.MP4, trecho 0.0 0.6\n3) Junte os 3 .bin num mini.tar, parta em pedaços e suba pelo conector Google Drive.\nVOLTE COM: tamanho.'],
  ['folha de fotos e quadros de 4 vídeos', 21.1, 10, 'OBJETIVO: achar as FOTOS NOVAS do Cliente B e mandar uma folha de miniaturas. SEM tela, SEM navegador, só arquivos. Só leitura nos originais.\n1) Liste TODAS as fotos da pasta e subpastas. Se houver vídeos novos, tire com ffmpeg 1 quadro a cada 3 s dos 4 vídeos brutos mais novos.\n2) Monte folhas JPG com miniaturas de 320 px.\n3) Envie as folhas com o conector do Google Drive.\nRESPOSTA: ids.'],
  ['folhas com teto no pedido', 14.8, 30, 'OBJETIVO: folhas pequenas das gravações do Cliente A para achar closes.' + SOLEITURA + 'Faça e volte em até 8 min.\n1) Copie os .LRF desses vídeos para a pasta lrf. Gere as folhas: por vídeo 3 quadros, 6 vídeos por linha. Use ffmpeg. Grave cada folha assim que os 48 vídeos dela terminarem e suba na hora para o Drive.\nVOLTE COM: ids.'],
];
const LEVES = [
  ['esperar os testes, só leitura', 7, 'OBJETIVO: SÓ LEITURA. Esperar o fim dos testes da versão desligada e mostrar o resultado.' + CUID + '1) A cada 25 s, por até 7 minutos, veja se já existe o fim.log. Depois mostre inteiros o diag.log e o testar.log.\n2) Se algum teste deu RUIM, mostre as linhas com ERRADO.'],
  ['testes soltos, olhar 6 min', 6.9, 'OBJETIVO: rodar os testes da versão nova do Editor, que já está montada ao lado e DESLIGADA.' + CUID + 'PASSOS:\n1) Com um rodar.cmd escondido, rode solto o trocar.py testar.\n2) Olhe o testar.log por até 6 minutos (a cada 20 s). Não acabou: mostre o que há e termine.\nVOLTE COM: o testar.log inteiro.'],
  ['montar solto, não espere', 1, 'OBJETIVO: montar AO LADO a versão nova do Editor, sem ligar nada. Continuação da que caiu no meio porque o comando demora; agora ele roda SOLTO.' + CUID + '1) Extraia o zip.\n2) Rode solto, com registro, e NÃO espere.\n3) Espere 20 s, mostre o montar.log. Termine aí.'],
  ['montar solto, olhar 3 min', 5.1, 'OBJETIVO: montar AO LADO a versão nova do Editor, sem ligar nada.' + CUID + '3) Rode solto, do mesmo jeito da outra: cmd.exe escondido.\n4) Olhe o montar.log por até 3 minutos (a cada 15 s).'],
  ['montar e testar solto', 2.8, 'OBJETIVO: montar AO LADO o Editor e rodar os testes dele, tudo DESLIGADO.' + CUID + '2) Um só rodar.cmd escondido, em sequência.\n3) Olhe o tudo.log a cada 25 s por até 2 minutos (os testes seguem sozinhos; não mate o processo).'],
  ['ligar o que já está montado', 2.6, 'OBJETIVO: ligar neste notebook o Editor, que já está montado, SÓ se os 19 testes passaram, com a volta ensaiada antes.' + CUID + '1) Espere até 2 min o fim.log.\n2) .\\py.bat trocar.py ensaiar\n3) .\\py.bat trocar.py trocar'],
  ['confirmar a troca', 0.2, 'OBJETIVO: confirmar a troca do Editor neste notebook.' + CUID + '1) .\\py.bat trocar.py confirmar\n2) .\\py.bat trocar.py estado'],
  ['mostrar o fim do teste', 1.7, 'OBJETIVO: SÓ LEITURA. Mostrar o fim do teste da versão desligada.' + CUID + '1) Mostre inteiro o testar.log. Sem a linha "FIM", espere até 90 s e mostre de novo.'],
  ['copiar originais da câmera', 3.6, 'OBJETIVO: achar neste PC ou na câmera os originais de 10 gravações do CLIENTE A e deixar uma cópia na pasta orig. Só arquivos e terminal: sem tela, sem navegador e SEM ffmpeg. Originais SÓ LEITURA.\nPROCURE pelo nome: E:\\DCIM; C:\\Videos (recursivo).\nSE ACHAR: copie cada um e confira tamanho igual.\nVOLTE COM uma tabela.'],
  ['pedidos do dia no conector', 0.7, 'Só leitura, com o conector Bling (Cliente C), sem navegador. Não altere nada. Rode direto "python bling.py pedidos 20". Quero TODOS os pedidos de venda de hoje: número, valor, canal. Diga: hora da leitura, total por canal.'],
  ['teste rápido do caminho', 0.1, 'OBJETIVO: teste rápido do caminho das tarefas, até 1 min. SÓ LEITURA, sem navegador. Com o PowerShell, diga: 1) a hora deste PC; 2) os 5 programas que mais usam memória.'],
  ['2 fotos no site de IA', 11.2, 'OBJETIVO: melhorar 2 fotos do CLIENTE B no ChatGPT. Use o Chrome JÁ ABERTO, numa ABA nova.\nFOTOS: baixe do Drive pelo conector do Google Drive os dois arquivos.\nAnexe e peça: "Melhore só a qualidade desta foto, tirando o ruído de vídeo. Mantenha a mesma cena."\nENTREGA: envie as aprovadas pelo conector do Google Drive. Nada é publicado.', { tela: true }],
];
// Escritos depois da regra pronta: o que tem de subir e o que não pode mudar.
const SOBE = [['Rode a bateria de testes do programa e diga o que falhou', {}, 25], ['Compile o instalador do sistema e mostre a saída', {}, 25],
  ['Converta os 20 vídeos da pasta para 1080 e suba para o Drive', {}, 44], ['Transcreva todos os vídeos da pasta e envie os textos para o Drive', {}, 44],
  ['Olhe o log da cópia a cada 30 s, por até 15 minutos, e diga quando acabar', {}, 25], ['Abra o site, baixe os 4 vídeos e transcreva cada um com o whisper', { tela: true }, 35]];
const FICA = ['Leia o arquivo de notas', 'Diga quantos vídeos há na pasta pronta', 'Me passe o roteiro; não rode ffmpeg nem transcrição', 'Mostre o resultado dos testes de ontem', 'Limpe o disco do PC',
  'Transcreva o áudio da entrevista', 'Corte 1 trecho do vídeo da loja', 'Reduza o texto do post para 3 linhas', 'Liste os 40 vídeos da pasta', 'Monte a lista de preços do Cliente A', 'Tire 3 quadros do vídeo da loja, até 5 min',
  'Rode o script de backup e diga o tamanho', 'Leia o preço do requeijão de corte na planilha', 'Rode os testes da versão nova solto e não espere'];
const FICA_TELA = ['Leia o Google Ads de hoje, campanha de vídeo, só leitura', 'Publique o vídeo pronto no Instagram do Cliente A', 'Corte o orçamento do anúncio de vídeo pela metade: leia antes quanto está', 'Abra o ChatGPT e peça 10 ideias de cortes para os vídeos',
  'Veja quantas conversões cada vídeo trouxe', 'Suba os 12 vídeos na pasta do Drive pelo navegador', 'Pesquise como transcrever vídeos de graça'];

const P = await novo();
const bate = (min, lim) => min > lim - 3;   // o agente avisa e salva 3 min antes
const lim = async (tx, o) => { const t = await P.cria(tx, o); return t; };
const semNovo = async (tx, o) => { if (!L) return P.cria(tx, o); L.LIMITE_CERTO.ligado = false; const t = await P.cria(tx, o); L.LIMITE_CERTO.ligado = true; return t; };

console.log('\n1. Pesadas de verdade (tempo medido no PC): não batem mais no limite');
let naHora = 0, antes = 0, depois = 0;
for (const [n, min, hora, tx, o] of PESADAS) {
  const a = await semNovo(tx, o), d = await lim(tx, o);
  naHora += !bate(min, hora); antes += !bate(min, a.limite_min); depois += !bate(min, d.limite_min);
  conf(n + ': levou ' + min + ' min; limite na hora ' + hora + ', na base ' + a.limite_min + ', agora ' + d.limite_min + (d.limiteMotivo ? ' (' + d.limiteMotivo + ')' : ''), !bate(min, d.limite_min) && d.limite_min >= a.limite_min && d.tipo === a.tipo && d.peso === a.peso, [a, d]);
}
console.log('  PLACAR pesadas sem bater: na hora ' + naHora + ' de 8, base ' + antes + ' de 8, agora ' + depois + ' de 8');
console.log('\n2. Leves de verdade: o limite não muda e nenhuma bate');
let mudou = 0;
for (const [n, min, tx, o] of LEVES) { const a = await semNovo(tx, o), d = await lim(tx, o); if (a.limite_min !== d.limite_min) mudou++;
  conf(n + ': levou ' + min + ' min, limite ' + a.limite_min + ' -> ' + d.limite_min, a.limite_min === d.limite_min && !d.limiteMotivo && !bate(min, d.limite_min), [a, d]); }
console.log('  PLACAR leves que mudaram: ' + mudou + ' de ' + LEVES.length);

console.log('\n3. Frases novas');
for (const [tx, o, q] of SOBE) { const d = await lim(tx, o); conf(tx.slice(0, 60) + ' = ' + q, d.limite_min === q && !!d.limiteMotivo, [d.limite_min, d.limiteMotivo, d.erro]); }
for (const [l, o] of [[FICA, {}], [FICA_TELA, { tela: true, valor_atual: 'R$ 30 às 20h', objetivo: 'teste' }]]) for (const tx of l) { const a = await semNovo(tx, o), d = await lim(tx, o); conf('fica ' + a.limite_min + ': ' + tx.slice(0, 60), a.limite_min === d.limite_min, [a.limite_min, d.limite_min, d.limiteMotivo, d.erro]); }

console.log('\n4. Trava, vigia e desligar');
if (L) {
  const { limiteCerto, LIMITE_CERTO } = L, tx = PESADAS[1][3], tela = PESADAS[3][3];
  const d = await lim(tela, { tela: true });
  conf('o vigia da tarefa parada segue o do tipo (limiteTipo 20) e a de navegador não vira "vídeo" por isso', d.limiteTipo === 20 && d.tipo === 'tela', d);
  { const Q = await novo(), q = await Q.cria(tela, { tela: true }), r = await Q.poll(); conf('o PC recebe o limite novo', r.some(x => x.id === q.id && x.limite_min === 35), r); }
  conf('ver_tarefa_pc mostra o porquê', /navegador mais 3 vídeos/.test((await P.ferramenta('ver_tarefa_pc', { id: d.id, esperar: false }, U)).limite_motivo));
  conf('nunca passa de 44', limiteCerto({ texto: 'Corte os 99 trechos dos vídeos e suba para o Drive', tipo: 'arquivos', limite: 30 }).limite_min === 44);
  conf('nunca encurta e não mexe em manutenção, editor nem em quem já tem 45', [{ tipo: 'manutencao', limite: 5 }, { tipo: 'video', pasta: 'editor', limite: 30 }, { tipo: 'arquivos', limite: 45 }, { tipo: 'arquivos', limite: null }].every(x => limiteCerto({ texto: tx, ...x }) === null));
  conf('pedido sem espera não ganha "espera de 0 min", nem com limite de 2', limiteCerto({ texto: 'lista os arquivos da pasta Downloads', tipo: 'arquivos', limite: 2 }) === null);
  conf('pedido com teto próprio não sobe', limiteCerto({ texto: tx + '\nFaça tudo e volte em até 12 min.', tipo: 'arquivos', limite: 30 }) === null);
  { // quem já nasce com 44 e mesmo assim bate: continua sozinha, como antes; não vira pergunta para ele
    const Q = await novo(), q = await Q.cria(tx); await Q.poll();
    await Q.rota(req({ id: q.id, estado: 'pergunta', limite_tipo: true, sessao: 'sessao-12345678', resposta: 'Acabou o tempo da tarefa (44 min).\nCortei 5 de 16.\nPERGUNTA: Continuo de onde parei? 1) Sim 2) Não' }, K), '/pc/resultado', U);
    const z = (await Q.tarefas()).find(x => x.id === q.id); conf('nasceu com 44 e bateu: continua sozinha, sem perguntar', q.limite_min === 44 && z.estado === 'fila' && !!z.continuou, z); }
  await P.ferramenta('ajustar_pc', { interruptor: 'LIMITE_CERTO.ligado', valor: false }, U);
  const f = await lim(tx); conf('desligado pelo ajustar_pc: volta aos 30 da base', f.limite_min === 30 && !f.limiteMotivo, f);
  await P.ferramenta('ajustar_pc', { interruptor: 'LIMITE_CERTO.ligado', voltar: true }, U); await P.ferramenta('estado_pc', {}, U);
  conf('e volta', LIMITE_CERTO.ligado && (await lim(tx)).limite_min === 44);
  const g = ('corte 9 '.repeat(20000) + 'x.mp4 '.repeat(9000) + 'a'.repeat(50000)), t0 = Date.now(); limiteCerto({ texto: g, tipo: 'arquivos', limite: 10 }); T.servicoEm(g);
  conf('pedido gigante em menos de 1 s; vazio e nulo não quebram', Date.now() - t0 < 1000 && limiteCerto({ texto: null, tipo: 'arquivos', limite: 10 }) === null, Date.now() - t0);
} else conf('src/limite.js existe', false);
console.log('\nLimite certo: ' + ok + ' de ' + total + ' certos (' + Math.round(100 * ok / total) + '%)');
process.exit(ok === total ? 0 : 1);

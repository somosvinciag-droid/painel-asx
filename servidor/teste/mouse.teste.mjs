// 24/12: tarefa que parou porque ele usava o PC conta como espera (o servidor volta nela). node teste/mouse.teste.mjs
import * as E from '../src/esteira.js';
let ok = 0, ruim = 0;
const conf = (n, c) => { c ? ok++ : ruim++; console.log((c ? '  OK   ' : '  FALHOU ') + n); };
const sim = ['Aguardando o Leonardo largar o mouse. Falta clicar em Salvar.', 'Parei: alguém está usando o PC agora. Falta o resto.',
  'A tela está ocupada; aguardando ele largar o mouse/teclado para continuar.', 'Aguardando a tela ficar livre.\nESPERANDO_MOUSE: falta salvar'];
const nao = ['Pronto, banner trocado.', '', 'Fiz tudo em aba, porque o Leonardo estava usando o PC. Banner no ar.',
  'Esperei ele largar o mouse e terminei: 3 de 3.', 'Não estou esperando ele largar o mouse; terminei.',
  'PERGUNTA: ele está usando o PC. Falta gastar R$ 50, posso?', 'Aguardando sua resposta sobre o preço.'];
for (const x of sim) conf('volta: ' + x.slice(0, 60), E.pareceEsperando(x) && E.oqueEsperava(x).length > 5);
for (const x of nao) conf('não volta: ' + x.slice(0, 60), !E.pareceEsperando(x));
E.ESPERA_USO.VOLTA = false;
conf('ESPERA_USO.VOLTA = false: como antes', !E.pareceEsperando(sim[0]) && !E.pareceEsperando(sim[1]) && E.pareceEsperando(sim[2]));
console.log(`${ok} de ${ok + ruim} certos (${Math.round(100 * ok / (ok + ruim))}%)`);
process.exit(ruim ? 1 : 0);

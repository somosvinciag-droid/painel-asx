// Casos que o juiz da noite de 24/12 achou depois das peças prontas (comando com mais pedido embaixo, download que fala de verba, "não achei" que não é bloqueio).
import { tirarProibidos, tirarFalsoArquivo } from '../src/fila_motivo.js';
import { analisar } from '../src/bloqueio.js';
import { entender } from '../src/comando_guia.js';
const sa = t => t.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();
let certos = 0, total = 0;
const conf = (n, ok, d = '') => { total++; certos += !!ok; if (!ok) console.log('ERRO', n, JSON.stringify(d)); };
for (const t of ['baixe o orçamento em PDF da campanha', 'baixe a verba de cada campanha em planilha', 'baixe os lances por palavra em CSV', 'baixe os orçamentos dos 3 fornecedores'])
  conf('download continua download: ' + t, /baixe/.test(tirarFalsoArquivo(sa(t))), tirarFalsoArquivo(sa(t)));
for (const t of ['baixe a verba da campanha para R$ 10', 'baixar o lance da palavra']) conf('diminuir não é download: ' + t, !/baix/.test(tirarFalsoArquivo(sa(t))));
conf('"publicar sem anexar" não é proibição de tudo', /anexar/.test(tirarProibidos(sa('Nunca: publicar sem anexar a foto. Anúncio do Meta'))));
for (const t of ['Não encontrei onde o cliente pediu o código de barras.', 'Não achei a opção \'Solicitar acesso\' no gerenciador.', 'Não consegui achar o limite de uso da campanha no Meta.', 'Não consegui ler o campo \'limite de uso da conta\' no Meta, o menu não abriu.'])
  { const r = analisar({ texto: 'abrir o Meta', resposta: t }, t); conf('só não achou: ' + t, r.bloqueio === null, r); }
for (const t of ['- COMANDO: preparo leve --arquivo a.mp4\n- COMANDO: preparo leve --arquivo b.mp4', '> COMANDO: pc estado\nisso aí que ele mandou falhou, descobre o motivo'])
  { const r = entender(t); conf('com mais pedido embaixo, quem lê é a IA', !r, r); }
conf('sozinho e enfeitado continua comando', !!entender('> COMANDO: pc estado'));
console.log(`Casos do juiz: ${certos} de ${total} certos`);
if (certos !== total) process.exit(1);

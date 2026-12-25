// Frases do tapar.js. Tudo inventado (repositório público). SIM = [frase, valor que não pode aparecer]; NAO = fica igual.
import { tapar, taparTudo, TAPAR } from '../src/tapar.js';
export const SIM = [
  ['senha: FALSA-123', 'FALSA-123'], ['Senha:FALSA-123.', 'FALSA-123'], ['**Senha:** FALSA-123', 'FALSA-123'], ['| senha | FALSA-123 |', 'FALSA-123'],
  ['{"password":"FALSA 123 x"}', 'FALSA 123 x'], ['a senha do wifi é falsa2026', 'falsa2026'], ['a senha é "FALSA-123"', 'FALSA-123'], ['Senha:\nFALSA-123', 'FALSA-123'],
  ['senha provisória da loja: abacaxi', 'abacaxi'], ['usuario loja, senha FALSA-123, pode entrar', 'FALSA-123'], ['pwd=falsa123', 'falsa123'], ['troquei a senha para Falsa@Loja', 'Falsa@Loja'],
  ['código 445566', '445566'], ['Código: 445 566', '445 566'], ['o código que chegou por SMS foi 445566.', '445566'], ['Seu código de verificação é 4455', '4455'], ['445566 é o seu código', '445566'],
  ['G-445566 is your Google verification code', '445566'], ['código de acesso: 44556677', '44556677'], ['o cliente mandou o código de verificação 445566', '445566'], ['PIN 4455', '4455'], ['token 445566', '445566'],
  ['Authorization: Bearer FALSOabc123def456', 'FALSOabc123def456'], ['bearer falso-token-123456', 'falso-token-123456'], ['sk-FALSO1234567890', 'sk-FALSO1234567890'], ['sk-ant-api03-FALSO_abc-123', 'FALSO_abc-123'],
  ['chave da API: FALSO1234567890', 'FALSO1234567890'], ['api_key=FALSO1234567890', 'FALSO1234567890'], ['chave do PC aB3dE6gH9jK2mN5pQ8sT1vW4yZ7bC0eF3hJ6kM9nP2rS5tU8', 'aB3dE6gH9jK2mN5pQ8sT1vW4yZ7bC0eF3hJ6kM9nP2rS5tU8'],
  ['erro com aB3dE6gH9jK2mN5pQ8sT1vW4yZ7bC0eF3hJ6kM9nP2rS5tU8 no log', 'aB3dE6gH9jK2mN5pQ8sT1vW4yZ7bC0eF3hJ6kM9nP2rS5tU8'], ['ghp_FALSOFALSO1234567890', 'ghp_FALSOFALSO1234567890'], ['eyJhbGciFALSO.eyJzdWIiFALSO.abcFALSO', 'eyJzdWIiFALSO'],
  ['4111 1111 1111 1111', '1111 1111 1111'], ['cartão 4111111111111111 val 12/29 cvv 123', '4111111111111111'], ['4111 1111 1111 1111 12/29 123', '12/29'], ['4111-1111-1111-1111', '4111-1111'], ['amex 3782 822463 10005', '822463'], ['cvv: 123', '123'],
  ['https://x.exemplo/mcp/FALSO0123456789abcdefFALSO', 'FALSO0123456789'], ['https://x.exemplo/painel/0123456789abcdef0123456789abcdef', '0123456789abcdef'], ['https://loja:falsa123@x.exemplo/a', 'falsa123'],
  ['https://x.exemplo/a?b=1&token=FALSO1234567890', 'FALSO1234567890'], ['https://x.exemplo/pc/toque?t=0123456789abcdef0123456789abcdef', '0123456789abcdef'], ['Cookie: sid=FALSO123; b=2', 'FALSO123'],
  ['frase de recuperação: gato casa sol lua mar rio', 'gato casa'],
  // segunda leva, escrita depois do código pronto
  ['minha senha: Gato#2026 (não conta)', 'Gato#2026'], ['user=loja&senha=falsa99', 'falsa99'], ['senha de app: abcd efgh ijkl mnop', 'efgh'], ['O código do WhatsApp é 445-566', '445-566'], ['Digite 445566 para confirmar o login', '445566'],
  ['código 2FA 445566 chegou', '445566'], ['x-api-key: FALSO-12345678', 'FALSO-12345678'], ['cartão 5555 5555 5555 4444', '4444'], ['password is Falsa2026', 'Falsa2026']
];
export const NAO = [
  // 40 frases normais: preço, data, CNPJ, nota, pedido, referência, telefone de loja
  'Pedido 445566 enviado, total R$ 1.234,56', 'Total do pedido 104512: R$ 389,90 em 3x de R$ 129,97', 'ref 1184 no preto, tamanho M', 'Ref. 1184 e ref. 2051 por R$ 59,90', 'Código do produto 445566: 12 peças',
  'O produto de código 445566 está sem foto', 'código 1184 do catálogo', 'Código de rastreio BR123456789BR', 'Nota fiscal 000123456, CNPJ 12.345.678/0001-95', 'CNPJ 12345678000195 na nota 4455',
  'WhatsApp da loja: (35) 3333-4444', 'Telefone 35 99999-8888, atende das 8h às 18h', 'Ligue +55 35 3333-4444', 'Entrega em 26/12/2026 às 14h30', 'Vence em 05/01/2027, valor R$ 1.500,00',
  'Campanha 120212345678901234 gastou R$ 30,00', 'pixel 4111111111111111 instalado na página inicial', 'ID da campanha: 120245678901234567', 'conta de anúncio 123-456-7890, CPC R$ 0,59', 'Número do pedido 2000004111111111',
  'Boleto 34191.79001 01043.510047 91020.150008 5 84410026000', 'Chave de acesso da nota: 3526 1212 3456 7800 0195 5500 1000 0012 3412 3456 7890', 'Código de barras 7891234567895', 'cupom NATAL10 dá 10% até 31/12', 'CEP 37440-000, Rua das Flores, 359',
  'O site pediu a senha e parei: a senha é do Leonardo', 'Senha: pendente, ele digita depois', 'A senha é obrigatória para entrar', 'pediu a senha 3 vezes', 'Chegou um código por SMS às 14h30, não digitei',
  'Vendeu 1.184 potes, 445.566 visualizações', 'Gastou 61234 tokens e US$ 0,78', 'Código postal 37440-000', 'erro 404 na página, código do erro 500', 'Cartão final 1111, compra de R$ 250,00',
  'Vídeo "HERBO_Reel-mel-laranjeira_v3_2026-12-24_FINAL.mp4" salvo', 'C:\\Users\\Loja\\Videos\\Reel 2026-12-24 14-30-22.mp4', 'https://loja.exemplo/produto/pote-de-mel-500g?ref=1184&cor=2', 'palavras-chave: queijo, mel, doce de leite', 'Palavra-chave: queijo minas 500g, lance R$ 2,00',
  // e mais algumas armadilhas
  'https://docs.google.com/document/d/1aB2cD3eF4gH5iJ6kL7mN8oP9qR0sT1uV2wX3yZ4a5B6/edit', 'commit 0123456789abcdef0123456789abcdef01234567 no ramo previa', 'a sessão passou de 10 min; passo 4 de 7', 'desk-organizer-1234567 no site', 'chave pix da loja: 12.345.678/0001-95',
  'Trocar a senha em 24/12', 'senha: não mexi', 'Orçamento 4000 5000 6000 7000 por mês', 'chave de busca: mel 500g', 'cliente pediu no WhatsApp o produto código 445566', 'Tarefa e873cdad: 12 min, limite 25', 'O arquivo tem 1920x1080, 30 fps, 12345678 bytes',
  'Código 1: azul. Código 2: verde', 'codigo do cliente 104512', 'A chave do carro está na loja', 'token: não achei', 'Escolha: 1) Sim 2) Não',
  // segunda leva, escrita depois do código pronto
  '| código | 445566 | mel 500g |', 'código 104512 - pote de mel 500g R$ 32,00', 'Entrar no site e ver o produto código 1184', 'Kit 3 potes ref 998877 custa R$ 89,90', 'NF 123456 série 1 emitida em 24/12/2026', 'Protocolo 31260000123456 da prefeitura',
  'Senha do cliente não confere, ele vai trocar', 'campo Senha vazio, site deslogado', 'token inválido, faça login de novo', 'O código novo tem 445 linhas', 'Gastei 150000 tokens hoje', 'conjunto 238512345678901234 pausado', 'Banner 1080 1350 1920 1080 px', 'Horário 0800 1800, tel 0800 123 4567', 'Inscrição estadual 062.307.904.0081'
];
export async function rodar(conf) {
  console.log('5) frases: ' + SIM.length + ' com segredo, ' + NAO.length + ' normais');
  for (const [f, v] of SIM) { const r = tapar(f); conf('tapa: ' + f, !r.includes(v) && r.includes('[escondido]'), r); conf('duas vezes dá igual: ' + f, tapar(r) === r, tapar(r)); }
  let falso = 0;
  NAO.forEach((f, i) => { const r = tapar(f); if (r !== f) falso++; conf('fica igual: ' + f, r === f, r); });
  console.log('   falso alarme nas 40 primeiras: ' + NAO.slice(0, 40).filter(f => tapar(f) !== f).length + ' de 40; em todas: ' + falso + ' de ' + NAO.length);
  conf('cartão no meio da frase: o resto fica', tapar('paguei com 4111 1111 1111 1111 R$ 250,00 em 24/12') === 'paguei com [escondido] R$ 250,00 em 24/12', tapar('paguei com 4111 1111 1111 1111 R$ 250,00 em 24/12'));
  const o = { id: 'x', a: ['senha: FALSA-123'], b: { url: 'https://x/pc/toque?t=0123456789abcdef0123456789abcdef' }, n: 5, z: null }, c = taparTudo(o);
  conf('taparTudo não mexe no original', o.a[0] === 'senha: FALSA-123' && c.a[0] === 'senha: [escondido]' && c.b.url === o.b.url && c.n === 5 && c.z === null, c);
  // tempo: resposta de 20 mil letras, 60 tarefas no painel; e textos feitos para travar regex
  const ruim = { 'texto normal': 'Vendeu 12 potes por R$ 30,00 em 24/12. '.repeat(520), senha: 'senha '.repeat(3300), 'código': 'código '.repeat(2800), digitos: '4111 '.repeat(4000), aspas: 'senha: "'.repeat(2500), base: 'aB3'.repeat(6600), barras: 'token | '.repeat(2500), 'nomes': 'chave da loja de mel '.repeat(950) };
  for (const [n, t] of Object.entries(ruim)) { const i = performance.now(); tapar(t.slice(0, 20000)); const ms = performance.now() - i; conf('rápido com 20 mil letras (' + n + ')', ms < 60, ms.toFixed(1) + ' ms'); }
  const l = Array.from({ length: 60 }, (_, i) => ({ id: 'a' + i, texto: ruim['texto normal'].slice(0, 3000), resposta: ruim['texto normal'].slice(0, 20000 - i) })), i = performance.now(); taparTudo(l);
  const ms = performance.now() - i; console.log('   60 tarefas cheias (1,4 milhão de letras): ' + ms.toFixed(0) + ' ms'); conf('lista inteira em menos de 400 ms', ms < 400, ms);
  TAPAR.ligado = false; conf('desligado: volta ao de antes', tapar('senha: FALSA-123') === 'senha: FALSA-123' && taparTudo(o) === o); TAPAR.ligado = true;
}

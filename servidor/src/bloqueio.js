// 24/12 (bloqueio claro): "não consegui" por BLOQUEIO não é falta de esforço. O servidor mandava "tente mais 2 caminhos"
// até quando o site tinha barrado o PC ("Sorry, you have been blocked"): perde tempo e pode piorar o bloqueio.
//  INSISTIR: bloqueio provado (site barrou, login, código, senha, captcha, limite de uso, permissão negada, arquivo que não
//            existe conferido de 2 jeitos) → não insiste, não "confere de 2 jeitos" e não repete como erro passageiro.
//            Palpite ("talvez falte permissão") e "não tenho acesso" sem a mensagem do sistema seguem insistindo.
//  ITEM:     deu certo e faltou um pedaço → a volta pede só o pedaço, sem refazer nem reenviar o resto.
//  LINHA:    entrega que parou num bloqueio começa por "Parou em: ... Quem resolve: ...".
//  AVISO:    guarda por PC + site por HORAS; o próximo pedido de tela para o mesmo site sai com um aviso. Nunca impede, nunca
//            troca de PC e nunca sugere jeito de contornar. Some quando uma tarefa de tela posterior entra no site.
// Login, código, senha e permissão são da conta (guardam o cliente); site que barrou, captcha e limite valem para o PC.
// Desligar: ajustar_pc { interruptor: "BLOQUEIO.<nome>", valor: false }; tudo: BLOQUEIO.ligado = false.
import { LUGARES, semNegacoes, nomeLogin, dataHora, pareceDeslogado, TITULO_ANTES } from './esteira.js';
export const BLOQUEIO = { ligado: true, INSISTIR: true, ITEM: true, LINHA: true, AVISO: true, HORAS: 6, MAX: 100, CHAVE: 'pcBloqueios' };
const on = k => BLOQUEIO.ligado !== false && BLOQUEIO[k] !== false;
const sa = x => String(x || '').normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase();
const slug = x => sa(x).replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');

// tipo: [o que apareceu, quem resolve, é da conta do cliente?]
export const TIPOS = {
  barrou: ['site barrou o acesso', 'o suporte do site ou o Leonardo'], captcha: ['teste "não sou um robô"', 'o Leonardo, na tela'],
  codigo: ['código de confirmação pedido', 'o Leonardo, digitando o código', true], senha: ['senha pedida', 'o Leonardo, digitando a senha', true],
  login: ['login pedido', 'o Leonardo, entrando na conta', true], limite: ['limite de uso atingido', 'o tempo (o limite volta sozinho) ou o Leonardo'],
  permissao: ['permissão negada', 'o dono do arquivo ou da conta, liberando o acesso', true], arquivo: ['arquivo que não existe, conferido de 2 jeitos', 'quem pediu, dizendo onde está']
};
const PADROES = [
  ['barrou', /\b(you have|have i) been blocked\b|\battention required\b[^.;]{0,6}cloudflare|\baccess denied\b|\b403 forbidden\b|\berro(r)? 10(06|07|08|09|10|12|15|20)\b|\bunusual traffic\b|\b(cloudflare|site|pagina|servidor|portal|firewall|sistema) (\w+ ){0,3}(bloqueou|bloqueia|bloqueando|barrou|barra|negou|recusou) (\w+ ){0,2}(acesso|este pc|deste pc|o pc|ip|navegador)\b|\bcloudflare (bloqueou|bloqueia|barrou|barra)\b|\b(ip|pc) (deste pc |esta |foi ){0,2}(bloquead|barrad)o (pelo|no|por) (site|cloudflare|portal)/],
  ['captcha', /captcha|nao sou um robo|\bverify (that )?you are human|(verificar|confirmar|provar|verifique|confirme|prove) (que|se) (voce |eu )?(e|sou) humano/],
  ['codigo', /\b(ped\w*|exig\w*|solicit\w*|quer|mandou|enviou)\b[^.;]{0,40}\b(codigo (de|por|via|enviado|que|no|em)\b|2fa|dois fatores|duas etapas)|\bcodigo de (verificacao|confirmacao|seguranca|2 fatores)[^.;]{0,30}\bped/],
  ['senha', /\b(ped\w*|exig\w*|solicit\w*)\b[^.;]{0,25}\bsenha\b/],
  ['limite', /\b(limite|cota) (\w+ )?(de|do) (uso|mensage\w+|upload\w*|gera\w+|imagens?|plano|requisic\w+)|\busage limit\b|\blimit reached\b|\bquota exceeded\b|\b(cota|quota)\b[^.;]{0,25}\b(excedid|esgot|estour|acab)|\bcreditos? (\w+ ){0,3}(acab|esgot|termin)/],
  ['permissao', /\bpermission denied\b|\baccess is denied\b|\bpermissao (foi )?negada\b|\bacesso (foi )?negado\b|\b(voce )?precisa de (acesso|permissao)\b|\bvoce nao tem (permissao|acesso)\b|\byou need (access|permission)\b|\bsolicitar acesso\b|\brecusou\b[^.;]{0,60}\bfalta de (acesso|permissao)\b/]
];
const HIPOTESE = /\b(talvez|pode ser|poderia ser|provavel\w*|acho que|imagino|deve ser|devem ser)\b/;
const PASSOU = /\b(mas|depois|ai|e) (\w+ ){0,2}(entrou|entrei|abriu|passou|consegui|liberou|funcionou|deu certo|segui)\b|\bja estava logad|\bresolvid[oa]\b/;
const COND = /\b(se|caso|quando) (ele |ela |o site |a pagina )?(pedir|peca|aparecer|apareca|der|pede)\b[^.;:]*/g;
const SEM_ISSO = /\b(nao|nem|sem)\b (mais )?(pediu|pede|apareceu|aparece|houve|ha|teve|vi|mostrou|exigiu|digit\w+|mexi|tela|bloque\w*|captcha|codigo|senha|login)\b[^.,;:(]{0,60}/g;
export const FALTA = /\bnao (li\b|consegui\w*|encontr(ei|amos|ou|ad[oa]s?)\b|achei|localizei|foi possivel|e possivel|da\b|deu\b|tenho acesso|tem acesso|existe\w*|carregou|abriu)|\bimpossivel\b|\bsem (acesso|leitura)\b/;
const PAREI = /\bpar(ei|ou)\b|\bprecis\w* (do|que o) leonardo/;
// "Não baixei o vídeo" também liga o bloqueio à falta; "não mudei nada", "não insisti" não é falta.
const NAO_FEZ = /\bnao (?!(mud|mex|alter|cliqu|digit|insist|troqu|public|apagu|tent)|(foi|sei|aqui|ali)\b|\w+ nada\b)\w{0,12}i\b/;
const FEZ = /^\W*(ja )?(pronto\b|li\b|enviei|mandei|montei|salvei|criei|copiei|renomeei|baixei|gerei|subi|preparei|exportei|tirei|fiz|troquei|atualizei|corrigi|preenchi|cadastrei|agendei|publiquei)|\b(foram|foi|estao|esta) (enviad|salv|criad|montad|feit|pront|renomead|copiad|atualizad|corrigid|gerad)/;
const PROVA_2 = /\bde (2|3|dois|tres) (jeitos|formas|maneiras|caminhos)\b|\b(2|3|dois|tres) caminhos\b/;
const COISA = /\b(pastas?|arquivos?|fotos?|videos?|planilhas?|documentos?|logos?|downloads|drive)\b/;

function frases(r) {
  const corpo = String(r || '').split(TITULO_ANTES)[0].replace(/```[\s\S]*?```/g, ' ').split(/\n\s*[*_]*(?:COMO FIZ|TEMPOS|ARQUIVOS)\s*:/i)[0];
  const l = corpo.split('\n').map(x => x.replace(/^[\s>*_#•-]+/, '').trim()).filter(x => x.length > 2 && !/^\(?revis[aã]o:/i.test(x));
  return l.flatMap((x, linha) => x.replace(/^(\d+[.)])\s+/, '$1').split(/(?<=[.!?;])\s+/).map(f => ({ f, s: sa(f), linha })));
}
function tipoDa(f, todas, i) {
  if (HIPOTESE.test(f.s) || PASSOU.test(f.s)) return null;
  const s = f.s.replace(COND, ' ').replace(SEM_ISSO, ' ');
  if (/windows|\bpasta\b|[a-z]:\\/.test(s) && /\b(acesso|permissao) (foi )?negad|access (is )?denied/.test(s)) return 'permissao';
  if (/\bnao (?:consegui )?(?:(?:ach|encontr|localiz)\w* (?:o |a |os |as )?(?:opcao|botao|campo|mensagem|menu|limite|onde)|ler o (?:campo|limite))\b/.test(s)) return null;   // só não achou: não é bloqueio
  const p = PADROES.find(([, re]) => re.test(s));
  if (p) return p[0];
  if (/\bqr ?-?code\b|\blogin pedido\b|\bdeslogou\b|\bpede (para|pra) (entrar|fazer login|logar)\b/.test(s) || pareceDeslogado(s, 'erro')) return 'login';
  // "não existe" só é bloqueio com a prova escrita: "de 2 jeitos" e os dois listados embaixo.
  if (/\bnao (existe|esta)\b|\bnao (achei|encontrei)\b/.test(s) && COISA.test(s + ' ' + sa(todas[0].f)) | /\boriginal nao existe/.test(s) && PROVA_2.test(s) && todas.filter((x, j) => j > i && /^\d[.)]/.test(x.f)).length >= 2) return 'arquivo';
  return null;
}
// Lugares que um texto cita: as chaves que o servidor já usa ("meta", "google-ads") e "site:dominio.com.br".
const EXTRA = [['chatgpt', t => /\bchat ?gpt\b/.test(t)], ['whatsapp-web', t => /\bwhatsapp web\b/.test(t)]];
const DE_LUGAR = /^(facebook|instagram|google|shopee|canva|lojaintegrada|tiktok|mercadolivre|microsoft|chatgpt|openai|cloudflare)\./;
export function lugaresDe(texto) {
  const t = sa(texto).replace(/[^\s@]+@[^\s@]+/g, ' ');
  const l = [...LUGARES, ...EXTRA].filter(([, se]) => se(t)).map(([n]) => n);
  for (const m of t.matchAll(/\b((?:[a-z0-9-]+\.)+(?:com\.br|net\.br|org\.br|com|net|org|app|io|br))\b/g)) {
    const p = m[1].split('.'), d = p.slice(/\.(com|net|org)\.br$/.test(m[1]) ? -3 : -2).join('.');
    if (!DE_LUGAR.test(d)) l.push('site:' + d);
  }
  return [...new Set(l)];
}
function cita(t, chave) {
  const x = semNegacoes(sa(t.texto));
  if (lugaresDe(x).includes(chave)) return true;
  const marca = chave.startsWith('site:') ? chave.slice(5).split('.')[0].replace(/-/g, ' ') : '';
  if (marca.length < 5 || sa(t.cliente).replace(/\W+/g, '').includes(marca.replace(/\W+/g, ''))) return false;   // a marca do cliente não é "o site dele"
  return (' ' + x.replace(/[^a-z0-9]+/g, ' ') + ' ').includes(' ' + marca + ' ');
}
const nome = c => (c.startsWith('site:') ? c.slice(5) : c === 'chatgpt' ? 'ChatGPT' : c === 'whatsapp-web' ? 'WhatsApp Web' : nomeLogin(c, ''));

// O que a resposta conta: { bloqueio: {tipo, site}|null, livres: [o que faltou sem bloqueio], fez, principal }
export function analisar(t) {
  const fs = frases(t && t.resposta), nada = { bloqueio: null, livres: [], fez: false, principal: false };
  if (!fs.length) return nada;
  const pedido = lugaresDe(t.texto);
  fs.forEach((f, i) => { f.tipo = tipoDa(f, fs, i); f.falta = FALTA.test(f.s); });
  const faltou = f => f.falta || PAREI.test(f.s) || NAO_FEZ.test(f.s);
  const liga = i => { const f = fs[i]; return t.estado === 'erro' || faltou(f) || [i - 1, i + 1, i - 2].some(j => fs[j] && !fs[j].tipo && faltou(fs[j]) && (fs[j].linha === f.linha || j < i)); };
  const bl = fs.map((f, i) => i).filter(i => fs[i].tipo && (liga(i) || (i === 0 && fs[1] && faltou(fs[1]))));
  let bloqueio = null;
  if (bl.length) {
    const i = bl[0], tipo = fs[i].tipo;
    const tira = l => (tipo === 'barrou' && !(pedido.length === 1 && pedido[0] === 'cloudflare') ? l.filter(x => x !== 'cloudflare') : l);
    const perto = [fs[i], fs[i - 1], fs[i + 1]].filter(f => f && f.linha === fs[i].linha).map(f => tira(lugaresDe(f.f))).find(l => l.length) || [];
    const ped = tira(pedido);
    bloqueio = { tipo, site: tipo === 'arquivo' ? null : perto.length === 1 ? perto[0] : perto.find(x => ped.includes(x)) || (ped.length === 1 && !perto.length ? ped[0] : null) };
  }
  // Faltou, e o bloqueio não explica: outro lugar, outra coisa, ou pedido de mais de um lugar.
  const livres = fs.filter((f, i) => {
    if (!f.falta || f.tipo) return false;
    if (!bl.length) return true;
    if (fs[i + 1] && fs[i + 1].linha === f.linha && bl.includes(i + 1)) return false;   // "Não consegui X. O site bloqueou…"
    if (fs[i - 1] && fs[i - 1].linha === f.linha && bl.includes(i - 1) && !/\b(achei|encontr|localiz)/.test(f.s)) return false;   // "O site bloqueou. Não consegui X."
    if (bloqueio.tipo === 'arquivo' && /^\d[.)]/.test(f.f)) return false;               // as duas buscas da prova
    const outros = lugaresDe(f.f).filter(x => x !== bloqueio.site);
    return outros.length > 0 || COISA.test(f.s) || pedido.length > 1 || !bloqueio.site;
  });
  const linhas = [...new Set(fs.map(f => f.linha))], ruins = new Set(fs.filter(f => f.falta || f.tipo).map(f => f.linha));
  const fez = FEZ.test(fs[0].s) && !fs[0].falta && linhas.length - ruins.size >= 3 && ruins.size / linhas.length <= 0.34;
  return { bloqueio, livres, fez, principal: !!bloqueio && !fez && !livres.length && fs[bl[0]].linha <= 1 };
}
// Só bloqueio, sem nada mais a tentar: não insiste, não confere de 2 jeitos, não repete como erro passageiro.
export function parouNoBloqueio(t) {
  if (!on('INSISTIR') || !t || !['feita', 'erro', 'pergunta'].includes(t.estado)) return null;
  const a = analisar(t);
  return a.bloqueio && !a.livres.length ? 'parou em bloqueio (' + TIPOS[a.bloqueio.tipo][0] + '), que não se resolve tentando' : null;
}
export const SEM_CONTORNO = 'Se o site barrar este PC, pedir captcha, der limite de uso ou acesso negado, não contorne: pare e diga o que apareceu. ';
// O texto da volta: só o pedaço que faltou, quando o resto deu certo ou parou em bloqueio; senão, o de sempre.
export function textoInsistir(t, normal, inteira) {
  if (BLOQUEIO.ligado === false) return normal;
  const a = on('ITEM') ? analisar(t) : null;
  if (!a || !a.livres.length || !(a.fez || a.bloqueio)) return normal.replace(inteira, SEM_CONTORNO + inteira);
  return 'Não refaça, não reenvie e não reabra o que já deu certo. Só falta isto: "' + a.livres.map(f => f.f.replace(/\s+/g, ' ')).join(' ').slice(0, 500) + '" Tente mais 2 caminhos DIFERENTES só para isso (outra pasta, a busca, ' +
    'outro menu). ' + (a.bloqueio ? 'O que parou em bloqueio fica como está: não volte lá. ' : '') + SEM_CONTORNO + 'Senha, código, pagamento e termos são do Leonardo. Se não der, diga onde procurou. ' + inteira;
}
const linhaDe = (b, pc) => 'Parou em: ' + TIPOS[b.tipo][0] + (b.site ? ', em ' + nome(b.site) : '') + ', neste PC (' + (pc.apelido || pc.nome) + '). Quem resolve: ' + TIPOS[b.tipo][1] + '.';
// Na entrega: a 1ª linha (feita/erro) ou o campo parou_em (pergunta: o texto dela não muda, por causa dos botões e das 24 h).
export function marcarParada(t, pc) {
  delete t.parouEm;
  if (!on('LINHA') || t.pasta === 'editor' || !['feita', 'erro', 'pergunta'].includes(t.estado)) return;
  const a = analisar(t);
  if (!a.principal) return;
  const l = linhaDe(a.bloqueio, pc);
  if (t.estado === 'pergunta') t.parouEm = l;
  else if (!/^\W*parou em:/i.test(t.resposta)) t.resposta = (l + '\n' + t.resposta).slice(0, 20000);
}

// ---- memória por PC + site
const vale = (x, agora) => x && agora - x.quando < BLOQUEIO.HORAS * 3600e3;
const daConta = (x, t) => !TIPOS[x.tipo][2] || x.conta === slug(t.cliente);
export async function anotarBloqueio(s, pcId, t, usaTela, agora = Date.now()) {
  try {
    if (!on('AVISO') || !usaTela || t.pasta === 'editor' || !['feita', 'erro', 'pergunta'].includes(t.estado)) return;
    const a = analisar(t), l = (await s.get(BLOQUEIO.CHAVE)) || {}, antes = JSON.stringify(l);
    for (const k of Object.keys(l)) if (!vale(l[k], agora) || !TIPOS[l[k].tipo]) delete l[k];
    const b = a.bloqueio;
    if (b && b.site && b.tipo !== 'arquivo') {
      const conta = TIPOS[b.tipo][2] ? slug(t.cliente) : '';
      l[[pcId, b.site, conta].join('|')] = { tipo: b.tipo, site: b.site, conta, pc: pcId, quando: agora, id: String(t.id || '') };
    } else if (!b && t.estado === 'feita' && !(FALTA.test(sa((frases(t.resposta)[0] || {}).f)) && !a.fez)) {   // entrou no site com sucesso
      const varios = lugaresDe(t.texto).length > 1;
      for (const [k, x] of Object.entries(l)) {
        if (x.pc !== pcId || !daConta(x, t) || (t.criado || 0) < x.quando || !cita(t, x.site)) continue;
        const citou = cita({ texto: t.resposta }, x.site), falhou = a.livres.some(f => cita({ texto: f.f.replace(/\bn[aã]o\b/gi, '') }, x.site));
        if (!falhou && (!varios || citou)) delete l[k];
      }
    }
    const ks = Object.keys(l);
    if (ks.length > BLOQUEIO.MAX) ks.sort((p, q) => l[p].quando - l[q].quando).slice(0, ks.length - BLOQUEIO.MAX).forEach(k => delete l[k]);
    if (JSON.stringify(l) !== antes) await s.put(BLOQUEIO.CHAVE, l);
  } catch (e) { /* é só aviso */ }
}
// Na hora de criar: { aviso (para a conversa), linha (para o PC) } ou null.
const INI = '\n\nAVISO (só informação';
export async function avisoBloqueio(s, pc, t, usaTela, temLogin, agora = Date.now()) {
  try {
    if (!on('AVISO') || !usaTela || t.pasta === 'editor') return null;
    const l = Object.values((await s.get(BLOQUEIO.CHAVE)) || {}).filter(x => x.pc === pc.id && vale(x, agora) && TIPOS[x.tipo] && daConta(x, t) && !(temLogin && x.tipo === 'login') && cita(t, x.site));
    const x = l.sort((a, b) => b.quando - a.quando)[0];
    if (!x) return null;
    const onde = nome(x.site) + ' parou neste PC em: ' + TIPOS[x.tipo][0];
    return { aviso: 'Em ' + dataHora(x.quando) + ', ' + onde + ' (tarefa ' + x.id + '). Quem resolve: ' + TIPOS[x.tipo][1] + '. Mandei assim mesmo.',
      linha: INI + ', de ' + dataHora(x.quando) + '): ' + onde + '. Tente normalmente, uma vez. Se aparecer de novo, não insista e não contorne: pare e diga o que apareceu. Se abrir, siga o pedido.' };
  } catch (e) { return null; }
}
export function tirarAviso(extra) { const i = String(extra || '').indexOf(INI); if (i < 0) return extra; const f = extra.indexOf('\n', i + INI.length); return extra.slice(0, i) + (f < 0 ? '' : extra.slice(f)); }

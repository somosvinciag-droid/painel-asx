// 24/12 (casos K e L): resposta das ferramentas do tamanho do que se usa, e o gasto da tarefa inteira.
// Quem lê listar_tarefas_pc, estado_pc, gasto_pc e ver_tarefa_pc é uma IA, que relê tudo a cada resposta dela. Aqui:
//  FORMA:    tira o que é vazio, zero, repetido ou normal (revisão aprovada, espera 0, tela "não"). Lista grande = pedido e
//            resposta mais curtos. Nunca sai: id, estado, pergunta, erro, revisão com erro, conferente, esperando_voce,
//            cliente e horas. Campo novo que este arquivo não conhece também fica (só sai o que está escrito em FORA_*).
//            O detalhe continua em ver_tarefa_pc, listar com completo = true e gasto_pc com tudo = true.
//  SENSIVEL: código Pix, boleto, cartão, CPF, senha e código de acesso nunca saem em LISTA (nem com completo/tudo): só em
//            ver_tarefa_pc, pelo id. O que está guardado não muda.
// Desligar: ajustar_pc { interruptor: "MAGRO.<nome>", valor: false }; tudo: MAGRO.ligado.
export const MAGRO = { ligado: true, FORMA: true, SENSIVEL: true };
const on = k => MAGRO.ligado !== false && MAGRO[k] !== false;
const cortar = (x, n) => { const s = String(x || '').replace(/\*\*|`/g, '').replace(/\s+/g, ' ').trim(); return s.length > n ? s.slice(0, n - 1).trimEnd() + '…' : s; };
// Pergunta comprida: o começo diz o que é e o fim traz as opções ("1) Sim 2) Não").
const pontas = (x, a, b) => { const s = cortar(x, 1e6); return s.length > a + b + 3 ? s.slice(0, a).trimEnd() + ' … ' + s.slice(-b).trimStart() : s; };

// ---- dado sensível
const SO_VER = ': só em ver_tarefa_pc]';
const CARTAO = /(?<![\d.-])\d{4}([ .-]?)\d{4}\1\d{4}\1\d{4}(?![\d-])/g;
function luhn(x) { let s = 0; [...x.replace(/\D/g, '')].reverse().forEach((c, i) => { let n = +c; if (i % 2) { n *= 2; if (n > 9) n -= 9; } s += n; }); return s % 10 === 0; }
export function semSensivel(x) {
  let s = String(x);
  if (!/\d{4}|\d{3}\.\d{3}\.\d{3}-\d{2}|senh|passw|token|chave|cvv|bearer|c[oó]digo/i.test(s)) return s;
  // Pix copia e cola: do 000201 até a conferência (6304 + 4). Cortado no meio: até o fim da linha.
  if (s.includes('000201')) s = s.replace(/000201[\s\S]{10,700}?6304[0-9A-Fa-f]{4}(?![0-9A-Za-z])|000201[^\n]*/g, '[código Pix' + SO_VER);
  s = s.replace(/(?<!\d)(?:\d{5}\.?\d{5} ?\d{5}\.?\d{6} ?\d{5}\.?\d{6} ?\d ?\d{14}|(?:\d{11}[- ]?\d ?){3}\d{11}[- ]?\d|\d{44})(?!\d)/g, '[boleto' + SO_VER);
  s = s.replace(CARTAO, (m, sep, i) => luhn(m) && (sep || /cart[aã]o|cvv|validade/i.test(s.slice(Math.max(0, i - 40), i))) ? '[cartão' + SO_VER : m);   // número de campanha não é cartão
  s = s.replace(/(?<!\d)\d{3}\.\d{3}\.\d{3}-\d{2}(?!\d)/g, '[CPF' + SO_VER).replace(/\b(cpf\D{0,12})\d{11}(?!\d)/gi, '$1[CPF' + SO_VER);
  // credencial que se reconhece pela cara, e "senha nova: x", "senha do wifi é x", "código do SMS: 123456"
  s = s.replace(/\b(?:sk-[\w-]{12,}|gh[pousr]_\w{20,}|EAA[A-Za-z0-9]{12,}|eyJ[\w-]{10,}(?:\.[\w-]+)*)/g, '[chave' + SO_VER);
  s = s.replace(/\b((?:senha|password)(?: (?!e |é |eh )[^\s:=;.,]{1,12}){1,3}(?: (?:é|eh)|\s*[:=])\s*["'“*]*)(?=\S*[\d@#$%&!])[^\s"'”*,;)]{4,}/gi, '$1[escondido' + SO_VER);
  s = s.replace(/\b(c[oó]digo (?:do sms|do e-?mail|do whats\w*|que chegou|de (?:verifica[cç][aã]o|acesso|confirma[cç][aã]o|seguran[cç]a))\s*(?:é|foi|:|=)?\s*)\d{4,8}(?!\d)/gi, '$1[escondido' + SO_VER);
  if (/pix/i.test(s)) s = s.replace(/\b[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}\b/gi, '[chave Pix' + SO_VER);
  return s.replace(/\b(senha|password|cvv|token|chave (?:pix|secreta|(?:da|de) api)|c[oó]digo de (?:verifica[cç][aã]o|acesso|confirma[cç][aã]o|seguran[cç]a|\d d[ií]gitos))(\s*(?:é|eh|:|=)\s*["'“*]*)([^\s"'”*,;)]{3,})/gi,
    (m, nome, meio, valor) => /\d|[@#$%&!]/.test(valor) ? nome + meio + '[' + 'escondido' + SO_VER : m);
}
// Número partido pelo corte da lista ("4111 1111 11…"): já não tem cara de cartão, boleto ou CPF, mas ainda é um pedaço dele.
const pontaCortada = s => s.length >= 40 && (s.endsWith('…') || s.length % 10 === 0) ? s.replace(/\d(?:[ .-]?\d){6,}[ .-]?(?=…?$)/, '[número cortado' + SO_VER) : s;
function limpar(o, chave) {
  if (typeof o === 'string') return chave === 'painel' ? o : pontaCortada(semSensivel(o));   // painel = o link do painel
  if (Array.isArray(o)) return o.map(x => limpar(x, chave));
  return o && typeof o === 'object' ? Object.fromEntries(Object.entries(o).map(([k, v]) => [k, limpar(v, k)])) : o;
}

// ---- forma
const HORA = /^(\d\d\/\d\d)\/(\d{4}), (\d\d:\d\d):\d\d$/;
const horaCurta = x => { const m = String(x || '').match(HORA); return m ? m[1] + (+m[2] === new Date(Date.now() - 3 * 3600e3).getUTCFullYear() ? '' : '/' + m[2]) + ' ' + m[3] : x; };
const HORAS = ['criada', 'atualizada', 'desde', 'volta_em', 'ultimo_contato', 'quando'];
const horas = o => { for (const k of HORAS) if (typeof o[k] === 'string') o[k] = horaCurta(o[k]); return o; };
const vazio = v => v === null || v === undefined || v === '' || v === 0 || v === false || (Array.isArray(v) && !v.length);
const semVazio = o => Object.fromEntries(Object.entries(o).filter(([, v]) => !vazio(v)));
const semVazioMenos = (o, ficam) => Object.fromEntries(Object.entries(o).filter(([k, v]) => ficam.includes(k) || !vazio(v)));
const NORMAL = /^Revisão: (aprovada|nenhum erro)/;
const FORA_LISTA = ['arquivos', 'figuras', 'receita', 'receita_guardada', 'ideias', 'onde', 'voltas_extras', 'voltas_auto', 'voltas', 'sem_perguntar', 'sem_tela_sozinha',
  'conferido', 'agente_do_contra', 'voltou_um_passo', 'retentou', 'limite_min', 'limite_motivo', 'aba', 'teto_voltas'];
const tamanho = n => n <= 10 ? [110, 300] : n <= 25 ? [80, 160] : [60, 100];

// Uma tarefa na lista. t = a tarefa guardada, r = o resumo de sempre, n = quantas vão na lista.
export function magraDaLista(t, r, n, pc) {
  const [ped, resp] = tamanho(n), m = horas({ ...r }), rodando = ['fila', 'rodando'].includes(t.estado);
  for (const k of FORA_LISTA) delete m[k];
  m.pc = pc || m.pc;
  m.pedido = cortar(semSensivel(t.texto), ped);
  if (m.pergunta) m.pergunta = pontas(semSensivel(t.resposta), 260, 160);
  if (m.resposta) m.resposta = cortar(semSensivel(t.resposta), t.estado === 'erro' ? Math.max(300, resp) : resp);
  if (rodando && m.andamento && m.andamento.length) m.andamento = cortar(semSensivel(m.andamento[m.andamento.length - 1]), 90); else delete m.andamento;
  if (NORMAL.test(m.revisao || '')) delete m.revisao; else if (m.revisao) m.revisao = cortar(semSensivel(m.revisao), 260);
  if (m.tempo) { m.tempo = semVazio(m.tempo); if (!Object.keys(m.tempo).length) delete m.tempo; }
  if (m.de_onde) m.de_onde = cortar(m.de_onde, 40);
  if (m.gasto) { m.custo_usd = Math.round(m.gasto.custo_usd * 100) / 100; delete m.gasto; }
  if (m.volta) m.volta = cortar(m.volta, 140);
  return semVazio(m);
}
export function listaMagra(total, tarefas) {
  const pcs = [...new Set(tarefas.map(x => x.pc))], um = tarefas.length > 1 && pcs.length === 1;
  if (um) tarefas.forEach(x => { delete x.pc; });
  return { total, ...(um ? { pc: pcs[0] } : {}), tarefas, nota: 'Só o que foge do normal. Inteira: ver_tarefa_pc (id) ou completo = true.' };
}

function estado(r) {
  for (const p of r.pcs || []) {
    horas(p);
    if (p.info) { p.info = { ...p.info }; delete p.info.recebido; delete p.info.nome; }   // já saem em ultimo_contato e nome_windows
    if (p.tela_ocupada_por) horas(p.tela_ocupada_por); else delete p.tela_ocupada_por;
    if (!p.apelido) delete p.apelido;
    if (!p.principal) delete p.principal;
  }
  r.tarefas_em_andamento = (r.tarefas_em_andamento || []).map(x => {
    const m = horas({ ...x });
    for (const k of ['receita', 'aba']) delete m[k];
    if (Array.isArray(m.andamento)) m.andamento = m.andamento.slice(-1).map(l => cortar(l, 90));
    if (m.de_onde) m.de_onde = cortar(m.de_onde, 40);
    if (m.limite_motivo === 'pelo histórico') delete m.limite_motivo;
    if (m.pedido) m.pedido = cortar(m.pedido, 60);
    return semVazio(m);
  });
  if (r.pcs && r.pcs.length > 1) r.dica = 'Mais de um PC: mande sempre o campo pc. tela_ocupada = outra tarefa de tela espera a vez.';
  return r;
}

function gasto(r, a) {
  if (a.tudo === true || a.tudo === 'true') return r;
  const mais = (l, n, corta) => l.length > n ? l.slice(0, n).map(corta).concat('mais ' + (l.length - n) + ': tudo = true') : l.map(corta);
  if (Array.isArray(r.ideias)) r.ideias = mais(r.ideias, 4, x => cortar(x, 60));
  if (r.aprendi) r.aprendi = semVazio({ ...r.aprendi, caminhos: mais(r.aprendi.caminhos || [], 4, x => cortar(x, 90)), licoes: mais(r.aprendi.licoes || [], 2, x => cortar(x, 90)) });
  if (r.aprendi && !r.aprendi.caminhos) r.aprendi.caminhos = [];
  delete r.trocar_cedo;
  r.dias = r.dias.map(d => ({ ...d, custo_usd: Math.round(d.custo_usd * 100) / 100, tokens: undefined }));
  if (r.por_grupo.length > 9) {   // os maiores; o resto some junto, com a soma
    const l = r.por_grupo.filter(x => !/^outros \d/.test(x.grupo)), velho = r.por_grupo.find(x => /^outros \d/.test(x.grupo)), resto = l.slice(8);
    const n = resto.length + (velho ? +velho.grupo.match(/\d+/)[0] : 0), usd = resto.reduce((s, x) => s + x.custo_usd, velho ? velho.custo_usd : 0);
    r.por_grupo = l.slice(0, 8).concat({ grupo: 'outros ' + n + ' (todos: tudo = true)', custo_usd: Math.round(usd * 100) / 100 });
  }
  r.por_grupo = r.por_grupo.map(x => ({ ...x, grupo: cortar(x.grupo, 50), tokens: undefined }));
  r.mais_caras = r.mais_caras.slice(0, 5).map(x => { const m = { ...horas({ ...x }), pedido: cortar(x.pedido, 50), custo_usd: Math.round(x.custo_usd * 100) / 100 }; delete m.tokens; delete m.modelo; return m; });
  return r;
}

function uma(r) {   // ver_tarefa_pc sem completo
  if (!r.id) return r;
  if (r.onde === 'geral') delete r.onde;
  if (r.gasto) { r.gasto = semVazio(r.gasto); delete r.gasto.tokens_novos; if (!r.gasto.custo_usd && !r.gasto.tokens) delete r.gasto; }   // comando: sem IA
  if (r.receita) r.receita = r.receita.split(' (de ')[0] + '.';   // quando foi e o texto que o PC recebeu: não se usa
  if (r.criada) r.pedido = cortar(r.pedido, 110);
  if (typeof r.resposta === 'string' && r.resposta.length === 1500) r.resposta += '… (cortada: completo = true)';   // o corte de antes era calado
  if (Array.isArray(r.andamento)) r.andamento = r.andamento.filter(l => l !== r.revisao).map(l => cortar(l, 110));
  // a frase da revisão já fecha a resposta: aqui só o começo, quando ela está inteira lá
  if (r.revisao && r.revisao.length > 130 && String(r.resposta || '').includes(r.revisao)) r.revisao = r.revisao.slice(0, 80).trimEnd() + '… (inteira no fim da resposta)';
  return semVazioMenos(r, ['usa_tela']);
}

// Fim de toda ferramenta do PC. forma = false (CURTAS.ligado = false): só esconde o sensível.
export function enxugar(nome, a, r, forma = true) {
  if (!r || typeof r !== 'object') return r;
  if (on('FORMA') && forma) {
    if (nome === 'estado_pc' && r.pcs) r = estado(r);
    if (nome === 'gasto_pc' && r.dias) r = gasto(r, a || {});
    if (nome === 'ver_tarefa_pc' && !(a && a.completo)) r = uma(r);
  }
  if (on('SENSIVEL')) {
    if (['listar_tarefas_pc', 'estado_pc', 'gasto_pc', 'perguntas_pc'].includes(nome)) r = limpar(r);
    else for (const k of ['novidades', 'tarefas', 'perguntas']) if (Array.isArray(r[k])) r[k] = limpar(r[k]);   // as outras tarefas citadas de carona
  }
  return r;
}
export const listaCurta = () => on('FORMA');


// Login do Claude em cada PC (26/12). O login comum do Claude tem prazo e, vencido, não se renova sozinho: o PC só descobria quando a
// tarefa falhava, e estado_pc seguia dizendo "claude: pronto". Agora:
//  - o agente 1.18.0+ manda login = { comum: vale|caiu|nao_sei, vence, ano, ano_vence, ano_recusado } (só estado e datas, nunca o login);
//  - PC com agente antigo: vale a última tarefa (falhou por falta de login = sem login; outra trabalhou = voltou);
//  - 1 aviso por motivo, cedo: caiu sem o login de 1 ano, vai vencer em DIAS_COMUM sem ele, o de 1 ano recusado ou a DIAS_ANO do fim.
// Desligar: ajustar_pc { interruptor: "LOGIN_PC.ligado", valor: false }.
export const LOGIN_PC = { ligado: true, DIAS_COMUM: 5, DIAS_ANO: 30, REPETE_MS: 7 * 24 * 3600e3 };
const DATA = /^20\d\d-\d\d-\d\d$/, DIA = 24 * 3600e3;
const nome = pc => pc.apelido || pc.nome || 'PC';
const br = d => d.split('-').reverse().join('/');
const faltam = (d, agora) => Math.floor((Date.parse(d + 'T03:00:00Z') - agora) / DIA) + 1;   // meia-noite de Brasília
const FALTA = /falta entrar na conta do claude neste pc|o login do claude caiu e o token de 1 ano também foi recusado/i;

export function limparLogin(l) {
  if (!l || typeof l !== 'object' || !['vale', 'caiu', 'nao_sei'].includes(l.comum)) return null;
  const d = x => (typeof x === 'string' && DATA.test(x) ? x : null);
  return { comum: l.comum, vence: d(l.vence), ano: l.ano === true, ano_vence: d(l.ano_vence), ano_recusado: l.ano_recusado === true };
}
// null = nada a avisar; senão { chave, titulo, texto }.
export function avisoLogin(l, pc, agora) {
  if (!l) return null;
  const temAno = l.ano && !l.ano_recusado, como = 'No ' + pc + ', abra "Entrar no Claude para sempre" e clique em Autorizar (uma vez, vale 1 ano).';
  if (l.comum === 'caiu' && !temAno) return { chave: 'caiu', titulo: pc + ' ficou sem login do Claude', texto: 'As tarefas com IA nele param até você entrar. ' + como };
  if (l.ano_recusado) return { chave: 'recusado', titulo: 'Login de 1 ano recusado no ' + pc, texto: 'Ele ainda funciona pelo login comum' + (l.vence ? ', que vence em ' + br(l.vence) : '') + '. ' + como };
  if (!temAno && l.vence && faltam(l.vence, agora) <= LOGIN_PC.DIAS_COMUM) return { chave: 'vence:' + l.vence, titulo: 'O login do Claude vence no ' + pc, texto: 'Vence em ' + br(l.vence) + ', e aí as tarefas com IA nele param. ' + como };
  if (temAno && l.ano_vence && faltam(l.ano_vence, agora) <= LOGIN_PC.DIAS_ANO) return { chave: 'ano:' + l.ano_vence, titulo: 'O login de 1 ano está acabando no ' + pc, texto: 'Vale até ' + br(l.ano_vence) + '. ' + como };
  return null;
}
const sem = l => l.comum === 'caiu' && !(l.ano && !l.ano_recusado);

export const METODOS_LOGIN_PC = {
  // a cada busca do PC. Só grava quando muda; nunca segura nem quebra a entrega de tarefas.
  async notarLogin(pc, login) {
    if (LOGIN_PC.ligado === false) return;
    const l = limparLogin(login);
    if (!l) return;
    const k = 'pcLogin:' + pc.id, antes = (await this.s.get(k)) || {}, agora = Date.now(), v = avisoLogin(l, nome(pc), agora);
    const avisos = Object.fromEntries(Object.entries(antes.avisos || {}).filter(([, em]) => agora - em < LOGIN_PC.REPETE_MS));
    const novo = v && !avisos[v.chave];
    if (novo) avisos[v.chave] = agora;
    if (l.comum === 'vale') delete avisos.caiu;                       // voltou: se cair de novo, avisa de novo
    if (novo || JSON.stringify(antes.login) !== JSON.stringify(l) || (antes.avisos && antes.avisos.caiu && !avisos.caiu)) await this.s.put(k, { login: l, avisos, em: agora });
    if (novo) await this.avisar(v.texto, v.titulo, { prioridade: 4, seq: 'login-' + pc.id, chave: String(agora) });
  },
  // agente antigo (não manda login): o fim da tarefa conta.
  async notarLoginDoFim(pc, estado, resposta, gasto) {
    if (LOGIN_PC.ligado === false) return;
    const info = (await this.s.get('pcInfo:' + pc.id)) || {};
    if (info.temLogin) return;
    const faltou = estado === 'erro' && FALTA.test(String(resposta || '')), k = 'pcLogin:' + pc.id, antes = await this.s.get(k);
    if (faltou) await this.notarLogin(pc, { comum: 'caiu', ano: false });
    else if (antes && antes.login && antes.login.comum === 'caiu' && gasto && gasto.tokens > 0) await this.notarLogin(pc, { comum: 'nao_sei', ano: false });
  },
  // estado_pc: { claude, login } certos, por cima do que o PC disse.
  async loginDoPc(pc, info) {
    if (LOGIN_PC.ligado === false || !info) return info;
    const g = await this.s.get('pcLogin:' + pc.id), { temLogin, ...resto } = info;
    if (!g || !g.login) return resto;
    const l = g.login, v = avisoLogin(l, nome(pc), Date.now());
    const dia = d => (d ? br(d) : null);
    return { ...resto, claude: sem(l) ? 'SEM LOGIN' : l.comum === 'caiu' ? 'pronto (com o login de 1 ano)' : resto.claude,
      login: { comum: { vale: 'vale' + (l.vence ? ' até ' + dia(l.vence) : ''), caiu: 'caiu', nao_sei: 'não sei' }[l.comum], de_1_ano: !l.ano ? 'não foi feito neste PC' : l.ano_recusado ? 'recusado' : 'guardado' + (l.ano_vence ? ', vale até ' + dia(l.ano_vence) : '') },
      ...(v ? { atencao_login: v.titulo + '. ' + v.texto } : {}) };
  }
};

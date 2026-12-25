// 24/12 (fila que se explica): entre 19h07 e 20h30 cinco pedidos de navegador esperaram até 34 min no notebook, com vaga
// de aba sobrando, e a resposta só dizia "esperando_tela: true". Duas partes, sem mexer em trava, limite ou login:
//  1. NAVEGADOR: palavra que não é arquivo nem programa mandava a tarefa para a tela inteira ("NÃO: aumentar ou baixar
//     verba", "Minhas instalações" do menu de um site). E o contrário: pedido que é no Edge ia para uma aba do Chrome,
//     onde nunca dá certo, e perdia minutos antes de voltar para a tela.
//  2. DIZ: quem espera diz por quem, por quê e quanto falta (ver_tarefa_pc e estado_pc), e guarda isso no andamento.
//  URGENTE: a urgente que volta da aba para a tela pede a vez na hora, como a que já nasce na tela (regra de 18/12).
// Desligar: ajustar_pc { interruptor: "FILA.DIZ" | "FILA.NAVEGADOR" | "FILA.URGENTE", valor: false }.
// Texto sempre já sem acento e em minúsculas. Teste: node servidor/teste/s1_fila_explicada.teste.mjs
export const FILA = { DIZ: true, NAVEGADOR: true, URGENTE: true };

// Linha "NÃO: ...", "NÃO FAZER: ...", "PROIBIDO: ..." até o ponto: é o que NÃO é para fazer (o "não" comum para nos dois-pontos).
const PROIBIDOS = /^([ \t]*(?:[-*•]|\d{1,2}[.)])?[ \t]*)(?:nao|nunca|proibid[oa]s?|(?:nao|nunca) (?:fazer|faca|pode|mexer|mudar))[ \t]*:(?![^.\n]*\bsem\b)[^.\n]*/gm;
const VERBA = '(?:verbas?|orcamentos?(?= (?:diari|d[aeo]s? (?:campanha|conjunto|anuncio)|para |pra |de r?\\$? ?\\d))|lances?|tetos?|cpc)';
// "baixar" de diminuir (verba, lance, teto), nunca o de download.
const DIMINUIR = new RegExp('\\bbaix(?:ar|e|a|ou)\\b(?= (?:(?:ou|e|nem) (?:aumentar|subir|mudar|mexer n[ao]) )?(?:(?:o|a|os|as|de|do|da|mais|muito) ){0,2}' + VERBA + '\\b(?![^.\\n]*\\b(?:csv|pdf|planilhas?|excel|relatorios?)\\b))|\\b' + VERBA + ' (?:(?:esta|ficou|muito|mais) ){0,2}baix[ao]\\b', 'g');
export function tirarProibidos(t) { return FILA.NAVEGADOR ? String(t || '').replace(PROIBIDOS, '$1') : t; }
export function tirarFalsoArquivo(t) { return FILA.NAVEGADOR ? String(t || '').replace(DIMINUIR, ' ').replace(/\bminhas instalacoes\b/g, ' ') : t; }
// O pedido é para ser feito no Edge (o modo abas só controla o Chrome). Citar o Edge de passagem, ou dar o Chrome como lugar, não conta.
export function pedeEdge(t) {
  if (!FILA.NAVEGADOR) return false;
  return /(?:^|[^\w])(?:(?<!\bou |\bsenao |\bseja )(?:no|pelo|use o|abra o)|onde:) (?:navegador )?(?:microsoft )?edge\b/.test(t) && !/\b(?:no|pelo|use o|abra o|em aba (?:nova )?do) (?:google )?chrome\b/.test(t) && !/\baba (?:nova )?do chrome\b/.test(t);
}

const curto = (x, n) => { x = String(x || '').replace(/\s+/g, ' ').replace(/^objetivo:\s*/i, '').trim(); return x.length > n ? x.slice(0, n - 1) + '…' : x; };
// Quanto falta para uma tarefa que trabalhou "ha" min: o normal dela; passou do normal, só o limite. null = não sei.
export function faltaDe(t, ha) {
  const p = t.prev, meio = (p && p.meio) || t.costumaMin || 0, ate = (p && p.ate) || t.costumaMin || 0;
  if (meio && ha < meio) return { min: Math.max(1, Math.round(meio - ha)) };
  if (ate && ha < ate) return { min: Math.max(1, Math.round(ate - ha)) };
  return t.limite_min && t.limite_min > ha ? { teto: Math.max(1, Math.ceil(t.limite_min - ha)), passou: !!ate } : null;
}
// e = { dono, motivo: 'abas'|'mesmo'|undefined, n, ha, frente: [tarefas de tela antes desta], pc, porque, ligado, semAbasAte }
export function textoEspera(t, e) {
  if (t.contra) return 'um agente do contra está lendo o plano (até 3 min); depois começa sozinha';
  if (e.ligado === false) return 'o ' + e.pc + ' está desligado ou sem internet; começa sozinha quando ele voltar' + (e.dono ? ' e a tarefa ' + e.dono.id + ' acabar' : '');
  if (!e.dono) return 'já tem lugar no ' + e.pc + ': começa em segundos';
  const quem = 'a tarefa ' + e.dono.id + ' ("' + curto(e.dono.texto, 45) + '")';
  const f = faltaDe(e.dono, e.ha || 0), frente = e.frente || [];
  let txt = e.motivo === 'mesmo' ? quem + ' acabar: é do mesmo cliente no mesmo site, e aí vai uma por vez'
    : e.motivo === 'abas' ? 'uma vaga: as ' + e.n + ' abas do ' + e.pc + ' estão ocupadas; a mais antiga é ' + quem
    : quem + ' soltar a tela do ' + e.pc;
  const depois = frente.map(x => (x.prev && x.prev.meio) || x.costumaMin || 0);
  if (frente.length) txt += '; antes desta ' + (frente.length === 1 ? 'vai mais 1 (' + frente[0].id + ')' : 'vão mais ' + frente.length);
  if (e.dono.usoDesde) txt += '. Ela está parada até ele largar o mouse: sem previsão';
  else if (f && f.min && depois.every(Boolean)) txt += '; ~' + (f.min + depois.reduce((a, b) => a + b, 0)) + ' min';
  else if (f && f.min) txt += '; ela ainda leva ~' + f.min + ' min';
  else if (f) txt += '; ' + (f.passou ? 'já passou do tempo normal' : 'não sei prever') + ', mas o limite dela é daqui a ' + f.teto + ' min';
  else txt += '; sem previsão';
  if (!e.motivo && e.semAbasAte) txt += '. O navegador em abas está desligado até ' + e.semAbasAte + ', por isso vai uma por vez';
  else if (!e.motivo && e.porque) txt += '. Esta precisa da tela inteira porque ' + e.porque;
  return txt + '. Começa sozinha';
}
// Guarda por quem esperou (até 4). Devolve true quando mudou.
export function anotarEspera(t, dono) {
  const l = t.esperouPor || [];
  if (!FILA.DIZ || !dono || l.includes(dono.id)) return false;
  t.esperouPor = l.concat(dono.id).slice(-4);
  return true;
}
// Fim da linha "começou agora" (fica no andamento da tarefa pronta).
export function textoEsperou(t, agora) {
  const l = t.esperouPor || [], min = Math.round((agora - (t.paradoDesde || t.criado || agora)) / 60e3);
  delete t.esperouPor;
  return FILA.DIZ && l.length && min >= 1 ? ' Esperou ' + min + ' min por ' + l.join(', ') + '.' : '';
}

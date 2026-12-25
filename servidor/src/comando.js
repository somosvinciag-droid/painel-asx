// Comandos diretos (24/12/2026): pedido repetido e só de leitura roda no PC SEM abrir a IA, em segundos.
//
// Medido em 24/12: listar gravações levou 9,6 min, ler 2 arquivos 2,2 min (US$ 0,78), tirar quadros 5 min; tudo porque
// cada pedido abria um Claude inteiro no PC. A tarefa cuja 1ª linha é "COMANDO: <programa> <subcomando> --chave valor"
// vai para o agente do PC, que só aceita o que está na lista fechada DELE (conector/comandos.py) e nunca chama a IA.
//
//  - tipo próprio ("comando"): nada é colado no texto (lição, receita, ficha) e nenhuma volta automática vale (revisor,
//    insistir, conferir, print, tentar de novo, agente do contra); limite curto; não entra na previsão das outras tarefas.
//  - PC com agente antigo não conhece COMANDO e entregaria o texto à IA: o servidor não manda e diz isso.
//  - figuras: até 3 JPG de até 400 KB por tarefa, guardadas 24 h numa chave cada ("pcFig:<id>:<n>"). Este Durable
//    Object é SQLite (new_sqlite_classes): cada valor pode ter até 2 MB, então 400 KB (534 mil letras em base64) cabe
//    inteiro numa chave só, sem partir. Voltam para a conversa como imagem do MCP.
//
// Desligar: ajustar_pc { interruptor: "COMANDO.ligado", valor: false } (ou "COMANDO.FIGURAS" só para as figuras).
import { acharFicha, citados, deOutros, fichas } from './fichas.js';
import { MISTURA, erroVarios } from './mistura.js';

export const COMANDO = { ligado: true, FIGURAS: true, GUIA: true, LIMITE_MIN: 5, LIMITE_PESADO_MIN: 20, VERSAO_MIN: '1.15.0' };
export const FIGURA = { MAX: 3, KB: 400, HORAS: 24, GUARDADAS: 60, INDICE: 'pcFigs' };
const PESADOS = ['preparo', 'letreiro', 'trocar', 'pedido'];   // transcreve, corta ou monta: precisa de mais tempo

const PRIMEIRA = /^\s*COMANDO\s*:\s*(.*)$/i;
// Só a 1ª linha conta: "COMANDO:" no meio de um pedido normal não vira comando.
export function lerComando(texto) {
  const m = String(texto || '').trim().split(/\r?\n/)[0].match(PRIMEIRA);
  if (!m) return null;
  const partes = m[1].trim().split(/\s+/);
  return { linha: m[1].trim(), programa: (partes[0] || '').toLowerCase(), sub: (partes[1] || '').toLowerCase() };
}
export const ehComando = t => !!t && t.tipo === 'comando';

// "agente 1.13.8 · editor 2.29.4" → [1, 13, 8]; null se o PC nunca disse.
export function versaoAgente(info) {
  const m = String((info && info.versao) || '').match(/agente\s+(\d+)\.(\d+)\.(\d+)/);
  return m ? [+m[1], +m[2], +m[3]] : null;
}
export function conheceComando(info) {
  const v = versaoAgente(info), min = COMANDO.VERSAO_MIN.split('.').map(Number);
  if (!v) return false;
  for (let i = 0; i < 3; i++) if (v[i] !== min[i]) return v[i] > min[i];
  return true;
}
// base64 de JPEG (começa com ff d8 ff), dentro do tamanho.
export function figuraOk(dados) {
  return typeof dados === 'string' && dados.startsWith('/9j/') && dados.length <= Math.ceil(FIGURA.KB * 1024 / 3) * 4 && /^[A-Za-z0-9+/]+={0,2}$/.test(dados);
}

export const ParteComando = {
  async comandoNoPc(a, texto, pc, esperaMs) {
    if (!COMANDO.ligado) return { erro: 'Os comandos diretos estão desligados (COMANDO.ligado = false). Escreva o pedido normal, sem "COMANDO:".' };
    const info = await this.s.get('pcInfo:' + pc.id), cmd = lerComando(texto);
    if (!conheceComando(info)) {
      return { erro: 'Não mandei: o "' + this.rotulo(pc) + '" está com ' + ((info && info.versao) || 'uma versão que ainda não sei') + ' e COMANDO só existe do agente ' + COMANDO.VERSAO_MIN +
        ' em diante. Atualize o editor nesse PC ou escreva o pedido normal, sem "COMANDO:" (aí ele abre a IA e demora mais).' };
    }
    const t = { id: crypto.randomUUID().slice(0, 8), pc: pc.id, texto: texto.slice(0, 8000), pasta: 'geral', tela: false, tipo: 'comando', estado: 'fila', criado: Date.now(), atualizado: Date.now(), progresso: [],
      limite_min: PESADOS.includes(cmd.programa) ? COMANDO.LIMITE_PESADO_MIN : COMANDO.LIMITE_MIN,
      sem_insistir: true, sem_conferir: true, sem_print: true, sem_retentar: true, sem_voltar: true, sem_empurrao: true, sem_pausa: true };
    // O cliente só serve para a conta do gasto e para o conferente olhar a resposta; nada é colado no comando.
    const todas = await fichas(this.s), pedido = String(a.cliente || '').trim();
    if (pedido && !/^(nenhum|nenhum cliente|varios|vários|interno)$/i.test(pedido)) {
      const f = acharFicha(todas, pedido);
      if (!f && Object.keys(todas).length) return { erro: 'Não há ficha do cliente "' + pedido + '". Fichas: ' + Object.values(todas).map(x => x.nome).join(', ') + '.' };
      if (f) t.cliente = f.nome;
    } else if (!pedido) { const c = citados(todas, texto); if (c.length === 1) t.cliente = c[0].nome; }
    // 25/12: comando que monta vídeo não junta material de dois clientes (listar e procurar continuam livres).
    if (MISTURA.ligado && PESADOS.includes(cmd.programa) && a.cliente_confirmado !== true && a.cliente_confirmado !== 'true') {
      const n = t.cliente ? [t.cliente].concat(deOutros(todas, texto, t.cliente).map(o => o.cliente)) : citados(todas, texto).map(f => f.nome);
      if (n.length > 1) { await this.anotarProblema('cliente_misturado', t); return { erro: erroVarios(n) }; }
    }
    if (a.origem) t.origem = String(a.origem).slice(0, 60);
    const lista = await this.tarefas();
    lista.push(t);
    await this.gravarTarefas(lista);
    const { online } = await this.online(pc.id);
    const fim = online ? this.esperarFim(t.id, esperaMs) : null;   // antes de entregar: o comando pode voltar em menos de 1 s
    await this.entregar(pc.id, this.itemNova(t));
    if (!online) return { ...(await this.resumoTarefa(t)), aviso: 'O PC "' + this.rotulo(pc) + '" está desligado ou sem internet. O comando fica guardado e roda quando ele ligar.' };
    const acabou = await fim;
    const atual = (await this.tarefas()).find(x => x.id === t.id) || t;
    return { ...(await this.resumoTarefa(atual)), ...(acabou ? {} : { aviso: 'Ainda rodando no PC, sem IA (id ' + t.id + '). ver_tarefa_pc com o id espera até 45 s pelo fim.' }) };
  },

  // Guarda as figuras do resultado. Uma que não serve não derruba as outras nem o resultado.
  async guardarFiguras(t, figuras, agora = Date.now()) {
    if (!COMANDO.FIGURAS || !ehComando(t) || !Array.isArray(figuras)) return;
    const boas = figuras.filter(f => f && figuraOk(f.dados)).slice(0, FIGURA.MAX);
    if (!boas.length) return;
    const antes = (await this.s.get(FIGURA.INDICE)) || [], idx = antes.filter(x => x.id !== t.id);
    const velhas = antes.filter(x => x.id === t.id && x.n >= boas.length);   // o mesmo fim chegou de novo com menos figuras: as de antes não ficam perdidas
    if (velhas.length) await this.s.delete(velhas.map(x => 'pcFig:' + x.id + ':' + x.n));
    t.figuras = [];
    for (let n = 0; n < boas.length; n++) {
      const nome = String(boas[n].nome || 'figura.jpg').replace(/[^\p{L}\p{N} ._()-]/gu, '').slice(0, 80) || 'figura.jpg';
      await this.s.put('pcFig:' + t.id + ':' + n, { em: agora, nome, dados: boas[n].dados });
      t.figuras.push(nome + ' (' + Math.round(boas[n].dados.length * 3 / 4 / 1024) + ' KB)');
      idx.push({ id: t.id, n, em: agora });
    }
    await this.s.put(FIGURA.INDICE, idx);
    await this.limparFiguras(agora);
  },

  // Fora as que passaram de 24 h e as mais velhas quando há figuras demais. Roda ao guardar e no vigia de 1 em 1 min.
  async limparFiguras(agora = Date.now()) {
    const idx = (await this.s.get(FIGURA.INDICE)) || [];
    if (!idx.length) return 0;
    const sobra = Math.max(0, idx.length - FIGURA.GUARDADAS);
    const fora = idx.filter((x, i) => i < sobra || agora - x.em > FIGURA.HORAS * 3600e3);
    if (!fora.length) return 0;
    for (let i = 0; i < fora.length; i += 100) await this.s.delete(fora.slice(i, i + 100).map(x => 'pcFig:' + x.id + ':' + x.n));
    await this.s.put(FIGURA.INDICE, idx.filter(x => !fora.includes(x)));
    return fora.length;
  },

  async lerFiguras(id, agora = Date.now()) {
    const out = [];
    if (!COMANDO.FIGURAS) return out;
    for (let n = 0; n < FIGURA.MAX; n++) {
      const f = await this.s.get('pcFig:' + id + ':' + n);
      if (f && agora - f.em <= FIGURA.HORAS * 3600e3) out.push(f.dados);
    }
    return out;
  }
};

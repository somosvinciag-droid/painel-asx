// Ficha por cliente + conferente (18/12/2026, conserto 2 do upgrade).
//
// Regra do Leonardo: cada cliente é separado (nunca misturar endereço, Perfil do Google ou conta de um cliente em outro).
//
// - As fichas ficam SÓ no armazenamento do servidor (chave "fichas"), nunca neste repositório (ele é público).
//   Cada ficha: { nome, apelidos[], sinais[], texto, atualizado }. "sinais" = o que é só daquele cliente e não pode
//   aparecer no de outro: endereço, CEP, telefone, nome do Perfil do Google, id da conta de anúncio, domínio do site.
// - Ferramenta ficha_cliente: lista, lê, salva ou apaga uma ficha.
// - Antes de mandar (tarefa_no_pc): a tarefa que MEXE em algo e cita mais de um cliente precisa dizer qual é o
//   cliente; a tarefa de um cliente que traz nome ou sinal de outro volta para a conversa confirmar com ele.
// - A ficha do cliente vai junto com a tarefa para o PC, com a regra do conferente (antes de publicar/salvar/enviar,
//   conferir que todo dado é deste cliente; se não for, parar com PERGUNTA:). Sem citar os outros clientes (o agente
//   do PC anexa a ficha de todo cliente citado no texto, e isso misturaria de novo).
// - No fim (resultado): se a resposta traz nome ou sinal de outro cliente, aviso no celular e campo "conferente".

import { nomeDeOutroJeito, dadoDeOutroJeito, donasDoDado, fichaUnica } from './mistura.js';   // 25/12: nome junto, plural, site, arquivo; endereço e telefone escritos de outro jeito

export function semAcento(x) {
  return String(x || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();
}

export function slug(x) {
  return semAcento(x).replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '').slice(0, 40);
}

function lista(x) {
  if (Array.isArray(x)) return x.map(s => String(s).trim()).filter(Boolean);
  if (typeof x === 'string') {
    const t = x.trim();
    // Algumas conversas mandam a lista como texto JSON ("[\"a\", \"b\"]").
    if (t.startsWith('[')) { try { const j = JSON.parse(t); if (Array.isArray(j)) return lista(j); } catch (e) { /* segue como texto */ } }
    return t.split(/[;\n]/).map(s => s.trim()).filter(Boolean);   // vírgula não separa: endereço tem vírgula
  }
  return [];
}

// Só os dígitos de telefone/CEP/id contam como "sinal" numérico (assim "123-456-7890" acha "1234567890").
function digitos(x) { return String(x || '').replace(/\D/g, ''); }

function temPalavra(textoSA, termo) {
  const t = semAcento(termo).trim();
  if (t.length < 3) return false;
  const esc = t.replace(/[.*+?^${}()|[\]\\]/g, '\\$&').replace(/\s+/g, '\\s+');
  return new RegExp('(^|[^a-z0-9])' + esc + '($|[^a-z0-9])').test(textoSA);
}

function temSinal(textoSA, textoDig, sinal) {
  const d = digitos(sinal);
  // Sinal que é quase só número (telefone, CEP, id de conta): compara os dígitos (8 ou mais).
  if (d.length >= 8 && d.length >= semAcento(sinal).replace(/[^a-z0-9]/g, '').length - 2) return textoDig.includes(d);
  return temPalavra(textoSA, sinal);
}

export async function fichas(s) { return (await s.get('fichas')) || {}; }

// Acha a ficha pelo nome, slug ou apelido.
export function acharFicha(todas, nome) {
  const k = slug(nome);
  if (!k) return null;
  if (todas[k]) return todas[k];
  return fichaUnica(todas, nome, Object.values(todas).find(f => [f.nome].concat(f.apelidos || []).some(a => slug(a) === k)) || null);
}

// Clientes citados no texto (por nome ou apelido; sem nenhum nome, pelo dado que é só daquele cliente).
export function citados(todas, texto) {
  const t = semAcento(texto);
  const nomes = Object.values(todas).filter(f => [f.nome].concat(f.apelidos || []).some(a => temPalavra(t, a)) || nomeDeOutroJeito(todas, f, texto));
  return nomes.length ? nomes : donasDoDado(todas, texto, x => temSinal(t, digitos(texto), x));
}

// O que de OUTROS clientes aparece no texto: [{ cliente, achou }].
export function deOutros(todas, texto, cliente) {
  const t = semAcento(texto);
  const dig = digitos(texto);
  const meu = cliente ? slug(cliente) : '';
  const minha = Object.values(todas).find(f => slug(f.nome) === meu);
  const out = [];
  for (const f of Object.values(todas)) {
    if (slug(f.nome) === meu) continue;
    const nome = [f.nome].concat(f.apelidos || []).find(a => temPalavra(t, a)) || nomeDeOutroJeito(todas, f, texto, minha);
    const sinal = (f.sinais || []).find(x => temSinal(t, dig, x)) || dadoDeOutroJeito(f, texto, minha);
    if (nome || sinal) out.push({ cliente: f.nome, achou: sinal || nome });
  }
  return out;
}

// O texto que vai junto com a tarefa para o PC (só deste cliente).
export function textoFicha(f) {
  if (!f) return '';
  return '\n\n---\nCLIENTE DESTA TAREFA: ' + f.nome + ' (ficha do servidor, ' + new Date(f.atualizado || Date.now()).toISOString().slice(0, 10) + ')\n' +
    String(f.texto || '').slice(0, 2500) +
    (f.sinais && f.sinais.length ? '\nDados que são deste cliente: ' + f.sinais.join(' · ') : '') +
    '\nCONFERENTE (regra do Leonardo: cada cliente é separado): antes de publicar, salvar, enviar ou trocar endereço, ' +
    'local, Perfil do Google, conta, telefone, link, site ou nome, confira que TUDO é deste cliente. Se aparecer dado de ' +
    'outro cliente, não salve: responda "PERGUNTA:" dizendo o que achou e onde.';
}

// Ferramenta ficha_cliente.
export async function ferramentaFicha(s, a) {
  const todas = await fichas(s);
  const nome = String(a.cliente || a.nome || '').trim();
  if (!nome) {
    return {
      fichas: Object.values(todas).map(f => ({ cliente: f.nome, apelidos: f.apelidos || [], sinais: (f.sinais || []).length, tamanho: String(f.texto || '').length, atualizada: new Date(f.atualizado || 0).toISOString().slice(0, 10) })),
      dica: 'Para ler: cliente. Para salvar: cliente + texto (objetivo, contas, qual PC/navegador, endereço, regras), apelidos e sinais (endereço, CEP, telefone, Perfil do Google, id da conta, site). Ficha fica só no servidor.'
    };
  }
  let f = acharFicha(todas, nome);
  if (a.apagar === true || a.apagar === 'true') {
    if (!f) return { erro: 'Não achei essa ficha.' };
    delete todas[slug(f.nome)];
    await s.put('fichas', todas);
    return { ok: true, mensagem: 'Ficha de ' + f.nome + ' apagada.' };
  }
  const muda = ['texto', 'apelidos', 'sinais'].some(k => a[k] !== undefined);
  if (!muda) return f ? { cliente: f.nome, apelidos: f.apelidos || [], sinais: f.sinais || [], texto: f.texto || '', atualizada: new Date(f.atualizado || 0).toISOString() } : { erro: 'Não achei ficha de "' + nome + '". Fichas: ' + Object.values(todas).map(x => x.nome).join(', ') };
  if (!f) {
    if (Object.values(todas).some(x => (x.apelidos || []).some(y => slug(y) === slug(nome)))) return { erro: 'O apelido "' + nome + '" está em mais de uma ficha. Diga o nome do cliente: ' + Object.values(todas).map(x => x.nome).join(', ') + '.' };
    if (Object.keys(todas).length >= 40) return { erro: 'Já há 40 fichas.' };
    f = { nome: nome.slice(0, 40), apelidos: [], sinais: [], texto: '' };
  }
  if (a.texto !== undefined) f.texto = String(a.texto).slice(0, 2500);
  if (a.apelidos !== undefined) f.apelidos = lista(a.apelidos).slice(0, 12).map(x => x.slice(0, 40));
  if (a.sinais !== undefined) f.sinais = lista(a.sinais).slice(0, 30).map(x => x.slice(0, 120));
  f.atualizado = Date.now();
  // Um sinal que também está em outra ficha não serve para separar: avisa.
  const repetidos = (f.sinais || []).filter(x => Object.values(todas).some(o => slug(o.nome) !== slug(f.nome) && (o.sinais || []).some(y => semAcento(y) === semAcento(x))));
  const alheio = deOutros(todas, f.apelidos.join('\n') + '\n' + f.texto, f.nome);   // 25/12: ficha com nome ou dado de outro cliente iria junto em toda tarefa
  todas[slug(f.nome)] = f;
  await s.put('fichas', todas);
  return { ok: true, cliente: f.nome, apelidos: f.apelidos, sinais: f.sinais.length, ...(repetidos.length || alheio.length ? { aviso: [repetidos.length ? 'Estes dados estão também na ficha de outro cliente (confira com o Leonardo): ' + repetidos.join(' · ') : '',
    alheio.length ? 'Esta ficha cita outro cliente (confira se não misturou): ' + alheio.map(o => o.cliente + ' (' + o.achou + ')').join('; ') : ''].filter(Boolean).join('. ') } : {}) };
}

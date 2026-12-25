// Vigia das campanhas (ideia 116, 22/12/2026): de hora em hora, das 10h às 21h de Brasília, SEM IA, busca os avisos
// já prontos em cada fonte (um sistema dele) e manda pelo ntfy. Só lê: nunca mexe em campanha.
// A fonte responde GET { fonte, ligado, novos: [{ chave, tipo, texto }] } e recebe POST { entregues: [chaves] }.
// Uma fonte nova (outro cliente) entra só com o link, sem mudar este arquivo. Cada cliente sai no SEU aviso.
// Desligar: ferramenta vigia_fontes com ligar = false (ou tirar a fonte com remover).
import { tapar } from './tapar.js';
const VG = { INI: 10, FIM: 22, MINUTO: 5, MAX_FONTES: 10, ESPERA_MS: 25000 };
const HOSTS = /(^|\.)(pages\.dev|workers\.dev)$/;

export const VIGIA_FERRAMENTAS = [{
  name: 'vigia_fontes',
  description: 'Vigia das campanhas (sem IA, de hora em hora): mostra as fontes ligadas, a última volta e os últimos avisos. ligar = true/false liga ou desliga; fonte + url inclui; remover = nome tira; rodar = true faz uma volta agora.',
  inputSchema: { type: 'object', properties: { ligar: { type: 'boolean' }, fonte: { type: 'string' }, url: { type: 'string' }, remover: { type: 'string' }, rodar: { type: 'boolean' } } }
}];

function relogio(ms) {
  const t = new Date(ms).toLocaleString('sv-SE', { timeZone: 'America/Sao_Paulo' });
  return { dia: t.slice(0, 10), hora: Number(t.slice(11, 13)), min: Number(t.slice(14, 16)), texto: t.slice(8, 10) + '/' + t.slice(5, 7) + ' ' + t.slice(11, 16) };
}
const limpo = (v, n) => String(v == null ? '' : v).replace(/[\u0000-\u001f\u007f]+/g, ' ').trim().slice(0, n);

// Chamado a cada minuto pelo cron: na maioria das vezes só olha o relógio e sai. Nunca estoura erro para fora.
export async function vigiaCampanhas(central, agora = Date.now(), forcar = false) {
  try {
    const t = relogio(agora), s = central.ctx.storage;
    if (!forcar && (t.hora < VG.INI || t.hora >= VG.FIM || t.min < VG.MINUTO)) return null;
    const v = (await s.get('vigiaCampanhas')) || {};
    const hora = t.dia + 'T' + t.hora;
    if (v.ligado === false || !(v.fontes || []).length || (!forcar && v.hora === hora)) return null;
    v.hora = hora; await s.put('vigiaCampanhas', v);      // marca antes: uma volta por hora, mesmo se algo falhar
    const saiu = [];
    for (const f of v.fontes) {
      try {
        const r = await fetch(f.url, { signal: AbortSignal.timeout(VG.ESPERA_MS), redirect: 'manual' });
        if (!r.ok) throw new Error('respondeu ' + r.status);   // 3xx também cai aqui: o link leva a chave e nunca é seguido (o Cloudflare não aceita redirect 'error')
        const j = await r.json();
        f.falhas = 0; f.ultima = agora;
        const novos = (Array.isArray(j.novos) ? j.novos : []).filter(a => a && a.chave && a.texto).slice(0, 8);
        if (!novos.length) continue;
        const env = await central.avisarCelular(novos.map(a => (novos.length > 1 ? '• ' : '') + limpo(a.texto, 260)).join('\n'), 'Vigia: ' + f.nome, { prioridade: 4 });
        if (!env || !env.ok) throw new Error('o aviso não saiu no celular');   // não marca: tenta de novo na próxima hora
        novos.forEach(a => saiu.push({ em: agora, fonte: f.nome, texto: limpo(a.texto, 260) }));
        await fetch(f.url, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ entregues: novos.map(a => String(a.chave)) }), signal: AbortSignal.timeout(VG.ESPERA_MS), redirect: 'manual' });
      } catch (e) {
        f.falhas = (f.falhas || 0) + 1; f.erro = limpo(tapar(String((e && e.message) || e)), 100);
        if (f.falhas >= 3 && f.avisouFalha !== t.dia) {
          f.avisouFalha = t.dia;
          await central.avisarCelular('Há ' + f.falhas + ' horas não consigo ler as campanhas (' + f.erro + ').', 'Vigia: ' + f.nome, { prioridade: 3 }).catch(() => {});
        }
      }
    }
    v.avisos = saiu.concat(v.avisos || []).slice(0, 30);
    // Não apaga o que mudou enquanto a volta rodava (ligar/desligar, fonte nova).
    const atual = (await s.get('vigiaCampanhas')) || {};
    const porNome = Object.fromEntries(v.fontes.map(f => [f.nome, f]));
    await s.put('vigiaCampanhas', { ...atual, avisos: v.avisos, fontes: (atual.fontes || []).map(f => porNome[f.nome] && porNome[f.nome].url === f.url ? porNome[f.nome] : f) });
    return { avisos: saiu.length };
  } catch (e) { return { erro: limpo(tapar(String((e && e.message) || e)), 100) }; }
}

export async function ferramentaVigia(central, a) {
  // Pedido feito por "acao" chega com texto no lugar de sim/não.
  a = { ...a }; for (const k of ['ligar', 'rodar']) if (a[k] === 'true') a[k] = true; else if (a[k] === 'false') a[k] = false;
  const s = central.ctx.storage, v = (await s.get('vigiaCampanhas')) || {};
  v.fontes = v.fontes || [];
  if (typeof a.ligar === 'boolean') v.ligado = a.ligar;
  if (a.remover) v.fontes = v.fontes.filter(f => f.nome !== limpo(a.remover, 40));
  if (a.fonte || a.url) {
    const nome = limpo(a.fonte, 40); let u = null; try { u = new URL(String(a.url || '')); } catch (e) {}
    if (!nome || !u || u.protocol !== 'https:' || !HOSTS.test(u.hostname) || u.username || u.port) return { erro: 'Mande fonte (nome) e url https de um sistema dele (pages.dev ou workers.dev).' };
    v.fontes = v.fontes.filter(f => f.nome !== nome);
    if (v.fontes.length >= VG.MAX_FONTES) return { erro: 'Já são ' + VG.MAX_FONTES + ' fontes.' };
    v.fontes.push({ nome, url: u.toString() });
  }
  await s.put('vigiaCampanhas', v);
  const volta = a.rodar === true ? (await vigiaCampanhas(central, Date.now(), true)) || 'nada a fazer' : undefined;
  const d = (await s.get('vigiaCampanhas')) || {};
  // O link leva a chave: aqui só aparece o endereço do sistema.
  return { ligado: d.ligado !== false, volta, fontes: (d.fontes || []).map(f => ({ nome: f.nome, sistema: new URL(f.url).hostname, ultima: f.ultima ? relogio(f.ultima).texto : 'ainda não rodou', falhas: f.falhas || 0, erro: f.falhas ? f.erro : undefined })),
    ultimos_avisos: (d.avisos || []).slice(0, 10).map(x => ({ quando: relogio(x.em).texto, fonte: x.fonte, texto: x.texto })) };
}

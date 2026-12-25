// Porta de entrada (25/12/2026): o que o servidor aceita ANTES de saber quem é.
//
//  - tamanho: rota sem chave (registrar, recuperar) lê até 16 KB; com chave, até 24 MB. O corpo é lido aos poucos e para
//    no teto (antes vinha inteiro para a memória, de qualquer um). O gzip do app do carro também para no teto: 194 KB
//    que inchavam para 200 MB derrubavam o servidor (o limite de memória dele é 128 MB). Passou do teto: 413.
//  - vagas /d/<aparelho>: só as da lista e as que já tinham aparelho ligado. Antes qualquer nome abria um cofre novo, e
//    o /app/jarvis dele conversava com a chave paga do Claude. O Jarvis agora é só da central do carro.
//  - código de ligar PC: até 4 esperando por endereço de internet (antes 4 no total: 4 pedidos de fora tiravam o dele).
//  - PC esquecido ou com a chave trocada: a espera aberta com a chave velha não recebe mais nada (soltarEspera em pc.js).
//
// Desligar tamanho e fila por endereço: ajustar_pc { interruptor: "PORTA.ligado", valor: false }. O resto só se desliga
// aqui no código (VAGAS_FECHADAS), porque abre a chave paga para quem não é ele.
export const PORTA = { ligado: true, VAGAS_FECHADAS: true };
export const VAGAS = ['redmi'];
export const TETO = { PUBLICA: 16 * 1024, COM_CHAVE: 24 * 1024 * 1024, POR_ENDERECO: 4, ESPERANDO: 40 };
const PUBLICAS = ['/app/registrar', '/app/recuperar', '/pc/registrar', '/pc/toque'];
export const tetoDaRota = p => PUBLICAS.includes(p) ? TETO.PUBLICA : TETO.COM_CHAVE;

export class CorpoGrande extends Error { constructor() { super('Pedido grande demais.'); this.name = 'CorpoGrande'; } }

// Lê o fluxo aos poucos e para assim que passa do teto.
export async function lerComTeto(fluxo, max) {
  const leitor = fluxo.getReader(), partes = [];
  let n = 0;
  for (;;) {
    const { done, value } = await leitor.read();
    if (done) break;
    n += value.byteLength;
    if (n > max) { leitor.cancel().catch(() => {}); throw new CorpoGrande(); }
    partes.push(value);
  }
  const tudo = new Uint8Array(n);
  let i = 0;
  for (const x of partes) { tudo.set(x, i); i += x.byteLength; }
  return tudo;
}

// O mesmo pedido, mas o corpo só é lido quando alguém pede (depois da chave) e nunca passa do teto. `estourou` conta
// para quem chamou, porque as rotas tratam corpo ruim como vazio.
export function comTeto(request, max) {
  const r = {
    url: request.url, method: request.method, headers: request.headers, estourou: false,
    async bytes() {
      if (!request.body || typeof request.body.getReader !== 'function') return new Uint8Array(await request.arrayBuffer());
      try {
        if (Number(request.headers.get('Content-Length')) > max) throw new CorpoGrande();
        return await lerComTeto(request.body, max);
      } catch (e) { if (e instanceof CorpoGrande) r.estourou = true; throw e; }
    },
    async arrayBuffer() { const b = await r.bytes(); return b.buffer.slice(b.byteOffset, b.byteOffset + b.byteLength); },
    async text() { return new TextDecoder().decode(await r.bytes()); },
    async json() { return JSON.parse(await r.text()); }
  };
  return r;
}

// De onde veio o pedido, em resumo: o IPv4, ou o começo do IPv6 (/48, que é de uma pessoa ou empresa só).
export function endereco(request) {
  const ip = String(request.headers.get('CF-Connecting-IP') || '').toLowerCase();
  if (!ip.includes(':')) return ip;
  const [a, b] = ip.split('::'), ini = a ? a.split(':') : [];
  while (b !== undefined && ini.length < 3) ini.push('0');
  return ini.slice(0, 3).map(x => x.replace(/^0+(?=.)/, '')).join(':');
}

// Quem fica esperando o código: os 4 mais novos de cada endereço, até 40 no total.
export function filaDeCodigos(pend) {
  if (!PORTA.ligado) return pend.slice(-4);
  const n = {};
  return pend.slice().reverse().filter(x => { const k = 'de ' + (x.de || ''); n[k] = (n[k] || 0) + 1; return n[k] <= TETO.POR_ENDERECO; }).slice(0, TETO.ESPERANDO).reverse();
}

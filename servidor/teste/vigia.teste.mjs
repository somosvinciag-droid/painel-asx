// node vigia.teste.mjs  (na pasta servidor/teste, com o módulo em ../src/vigia.js; ou os dois na mesma pasta)
import assert from 'node:assert/strict';
import fs from 'node:fs';
const aqui = p => new URL(p, import.meta.url);
const { vigiaCampanhas, ferramentaVigia } = await import(fs.existsSync(aqui('../src/vigia.js')) ? '../src/vigia.js' : './vigia.js');
const m = new Map(), saiu = []; let ntfy = true;
const C = { ctx: { storage: { get: async k => structuredClone(m.get(k)), put: async (k, v) => { m.set(k, structuredClone(v)); } } }, avisarCelular: async (t, ti) => { if (!ntfy) return { erro: 'x' }; saiu.push(ti + ' | ' + t); return { ok: true }; } };
let novos = [{ chave: 'a', texto: 'Porto Rico: R$ 80 gastos.' }], cai = false; const pedidos = [];
let desvia = false;
// Igual ao Cloudflare: redirect só aceita 'follow' ou 'manual' (22/12: 'error' derrubou a 1ª volta).
globalThis.fetch = async (u, o = {}) => { pedidos.push(o.method || 'GET'); if (o.redirect !== undefined && !['follow', 'manual'].includes(o.redirect)) throw new TypeError('Invalid redirect value'); assert.equal(o.redirect, 'manual'); if (desvia) return new Response(null, { status: 302, headers: { Location: 'https://outro.exemplo/' } }); if (cai) return new Response('x', { status: 500 }); if (o.method === 'POST') { const e = JSON.parse(o.body).entregues; novos = novos.filter(x => !e.includes(x.chave)); return new Response('{}'); } return new Response(JSON.stringify({ novos })); };
const H = (h, min = 5) => Date.parse('2026-12-22T00:00:00Z') + ((h + 3) * 60 + min) * 60000;
assert.equal(await vigiaCampanhas(C, H(12)), null);                                   // sem fonte: nada
assert.ok((await ferramentaVigia(C, { fonte: 'X', url: 'https://exemplo.com/vigia/abc' })).erro);
const e = await ferramentaVigia(C, { fonte: 'Atlas', url: 'https://sistema.pages.dev/vigia/SEGREDO' }); assert.ok(!JSON.stringify(e).includes('SEGREDO'));
assert.equal(await vigiaCampanhas(C, H(9)), null); assert.equal(await vigiaCampanhas(C, H(22)), null); assert.equal(await vigiaCampanhas(C, H(12, 4)), null); assert.equal(pedidos.length, 0);
await vigiaCampanhas(C, H(12)); assert.deepEqual(saiu, ['Vigia: Atlas | Porto Rico: R$ 80 gastos.']);
const n = pedidos.length; await vigiaCampanhas(C, H(12, 30)); assert.equal(pedidos.length, n);   // uma volta por hora
await vigiaCampanhas(C, H(13)); assert.equal(saiu.length, 1);                          // não repete
novos = [{ chave: 'b', texto: 'B' }]; ntfy = false; await vigiaCampanhas(C, H(14)); assert.equal(novos.length, 1); ntfy = true; await vigiaCampanhas(C, H(15)); assert.equal(saiu.length, 2);   // ntfy falhou: tenta de novo
cai = true; for (const h of [16, 17, 18, 19]) await vigiaCampanhas(C, H(h)); assert.equal(saiu.length, 3); assert.match(saiu[2], /Há 3 horas/); cai = false;
await ferramentaVigia(C, { ligar: false }); const k = pedidos.length; await vigiaCampanhas(C, H(20)); assert.equal(pedidos.length, k);
assert.equal((await ferramentaVigia(C, { ligar: true })).ultimos_avisos.length, 2);
assert.equal((await ferramentaVigia(C, { rodar: true })).fontes[0].falhas, 0);   // voltou: zera
desvia = true; const d0 = pedidos.length; const dv = await ferramentaVigia(C, { rodar: 'true' }); assert.equal(pedidos.length, d0 + 1); assert.equal(dv.fontes[0].falhas, 1); assert.match(dv.fontes[0].erro, /302/); desvia = false;   // desvio: não segue (o link tem chave) e conta como falha
console.log('vigia (servidor dos PCs): ok');

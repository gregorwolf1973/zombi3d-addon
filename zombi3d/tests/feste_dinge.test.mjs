// 0.99.287 Gregor 17.12.: „wir können durch z.B. gartenhäuser laufen, das sollte nicht sein. gleiches beim savehaus mit den säulen usw.“
import test from 'node:test'; import assert from 'node:assert/strict'; import fs from 'node:fs'; import path from 'node:path'; import { registerHooks } from 'node:module';
const DREI = new URL('../client/lib/three.module.js', import.meta.url).href; registerHooks({ resolve: (s, c, n) => (s === 'three' ? { url: DREI, shortCircuit: true } : n(s, c)) });
const { ladeWelt } = await import('../server/welt.mjs'), { WELT_ORDNER } = await import('./hilfe.mjs'), { kirchenHindernisse, kirchenSeiten } = await import('../gemeinsam/kirchenfassade.mjs');
const welt = ladeWelt(WELT_ORDNER), kol = welt.kollision, kirche = welt.innen.haeuser.find(h => h.plan.halle === true).plan;
const fest = kol.hind.liste.filter(a => a.gid !== null);
const eingaenge = p => [...p.tueren.filter(t => t.haus), ...(p.zugaenge ?? [])];
// Wegsuche im 0,25-m-Raster von 0,8 m vor dem Eingang: 9 m weit kommen (Körper 0,35 m); neu = nur die neuen Hindernisse zählen nicht
function kommtWeg(t, ohne = null) {
  const alt = ohne?.map(a => a.weg); ohne?.forEach(a => { a.weg = true; });
  const x0 = t.x + t.nx * 0.8, z0 = t.z + t.nz * 0.8, G = 0.25, frei = (i, j) => !kol.blockiert(x0 + i * G, z0 + j * G, 0.35, 0), ges = new Set(['0,0']), off = [[0, 0]]; let ok = false;
  if (frei(0, 0)) while (off.length) { const [i, j] = off.pop(); if (Math.hypot(i, j) * G > 9) { ok = true; break; } for (const [a, b] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) { const k = (i + a) + ',' + (j + b); if (!ges.has(k) && frei(i + a, j + b)) { ges.add(k); off.push([i + a, j + b]); } } }
  ohne?.forEach((a, k) => { a.weg = alt[k]; }); return ok;
}
test('Kein Hauseingang wird von Gartendingen zugestellt', () => {
  const schlecht = []; let n = 0;
  for (const h of welt.innen.haeuser) for (const t of eingaenge(h.plan)) { n++; if (kommtWeg(t)) continue; const nah = fest.filter(a => Math.hypot(a.x - t.x, a.z - t.z) < 12); if (nah.length && kommtWeg(t, nah)) for (const g of new Set(nah.map(a => a.gid))) if (kommtWeg(t, nah.filter(a => a.gid === g))) { const l = kol.gartenLagen[g]; schlecht.push(`'${l.art} ${Math.round(l.x)} ${Math.round(l.z)}'`); } }
  console.log('Eingänge', n, 'zugestellt', schlecht.length, schlecht.join(', ')); assert.equal(schlecht.length, 0);
});
test('Gartenhaus, Komposter, Holzstapel, Carport und Auto darunter sperren; Panzer walzt das Gartenhaus platt', () => {
  const l = kol.gartenLagen, je = {}; for (const g of l) je[g.art] = (je[g.art] ?? 0) + 1; console.log(je, 'Hindernisse', fest.length);
  for (const [i, g] of l.entries()) if (['gartenhaus', 'komposter', 'holzstapel', 'trampolin', 'terrasse', 'sichtschutz'].includes(g.art)) assert.ok(kol.blockiert(g.x, g.z, 0.4), g.art + i);
  const hi = l.findIndex(g => g.art === 'gartenhaus'), h = l[hi], a = fest.find(q => q.gid === hi); assert.ok(a && !a.weg);
  kol.gartenBruch.fallen(hi); assert.ok(a.weg && !kol.hind.trifft(h.x, h.z, 0.4, null), 'platt: kein Hindernis'); kol.setzeAutos(kol.autosRoh); assert.ok(kol.hind.liste.find(q => q.gid === hi).weg, 'bleibt platt, wenn die Fahrzeuge neu gesetzt werden');
  kol.gartenBruch.stellen(); assert.ok(kol.hind.trifft(h.x, h.z, 0.4, null), 'Welt neu: steht wieder');
});
test('Kirche: Säulen, Kübel, Glocke, Kreuz sperren, Tür und Einstiege bleiben frei', () => {
  const l = kirchenHindernisse(kirche), je = {}; for (const h of l) je[h.kirche] = (je[h.kirche] ?? 0) + 1; console.log(je); assert.ok(je.saeule >= 4 && je.kuebel === 5 && je.glocke === 1 && je.kreuz === 1 && je.wange === 2 && je.pfeiler > 6);
  for (const h of l) assert.ok(kol.blockiert(h.x, h.z, 0.35), h.kirche);
  for (const t of eingaenge(kirche)) assert.ok(kommtWeg(t), 'Kirche, Eingang ' + t.id);
  const L = welt.gelaende.dach?.L?.leiter; if (L) assert.ok(kommtWeg({ ...L, x: L.x - L.nx * 0.2, z: L.z - L.nz * 0.2 }), 'Gerüst zum Dach erreichbar');
  for (const s of welt.start ?? []) assert.ok(!kol.blockiert(s.x ?? s[0], s.z ?? s[1], 0.4), 'Startplatz frei');
});
test('Fahrzeuge stehen nicht in den neuen Hindernissen', () => {
  const schlecht = []; for (const a of kol.hind.liste) if (a.art) for (let l = -a.hl; l <= a.hl; l += 0.6) for (const q of [-a.hb, 0, a.hb]) { const x = a.x + l * a.ux + q * a.uz, z = a.z + l * a.uz - q * a.ux, t = kol.hind.liste.find(h => (h.gid !== null || kirchenListe.has(h)) && Math.abs((x - h.x) * h.ux + (z - h.z) * h.uz) < h.hl && Math.abs((x - h.x) * h.uz - (z - h.z) * h.ux) < h.hb); if (t) schlecht.push([a.art, Math.round(a.x), Math.round(a.z)]); }
  assert.deepEqual([...new Set(schlecht.map(String))], []);
});
const kl = kirchenHindernisse(kirche), kirchenListe = new Set(kol.hind.liste.filter(h => kl.some(q => Math.hypot(q.x - h.x, q.z - h.z) < 0.01)));
test('Client rechnet dieselben Hindernisse wie der Server', async () => {
  const wurzel = path.join(WELT_ORDNER, '..'); globalThis.fetch = async u => { const p = path.join(wurzel, String(u).split('?')[0]); if (!fs.existsSync(p)) return { ok: false, status: 404 }; const b = fs.readFileSync(p); return { ok: true, json: async () => JSON.parse(b), arrayBuffer: async () => b.buffer.slice(b.byteOffset, b.byteOffset + b.byteLength) }; };
  const leer = new Proxy(function () {}, { get: (t, k) => (k === Symbol.toPrimitive ? () => 1 : leer), set: () => true, apply: () => leer }); globalThis.document = { createElement: () => ({ getContext: () => leer, width: 0, height: 0 }) };
  const { ladeWeltdaten } = await import('../client/welt.mjs'), d = await ladeWeltdaten(), form = h => [h.x, h.z, h.hl, h.hb, h.h, h.gid].map(v => v === null ? '-' : Math.round(v * 1000) / 1000).join(' ');
  const s = kol.hind.liste.map(form), c = d.kollision.hind.liste.map(form), S = new Set(s), C = new Set(c); console.log('Server', s.length, 'Client', c.length);
  assert.deepEqual({ nurServer: s.filter(q => !C.has(q)).slice(0, 6), nurClient: c.filter(q => !S.has(q)).slice(0, 6) }, { nurServer: [], nurClient: [] });
  // Litfaßsäulen und Großflächen: die Zeichnung steht dort, wo die feste Liste sperrt
  const { Werbung } = await import('../client/werbung.mjs'), { LITFASS, GROSSFLAECHEN } = await import('../gemeinsam/kulissen.mjs'), w = new Werbung({ scene: { add() {} }, daten: d }), da = a => [...w.je.values()].flat().filter(o => o.art === a).map(o => [o.x, o.z].map(v => v.toFixed(1)).join(' ')).sort();
  assert.deepEqual(LITFASS.map(o => o.slice(0, 2).map(v => v.toFixed(1)).join(' ')).sort(), da('litfass')); assert.equal(da('gross').length, GROSSFLAECHEN.length);
  for (const o of [...w.je.values()].flat()) if (o.art === 'gross' || o.art === 'litfass') assert.ok(kol.blockiert(o.x, o.z, 0.3), o.art);
});

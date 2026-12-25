// 25.12.2026 Alltag der Zivilisten (server/menschalltag.mjs): sitzen, reden, telefonieren, tragen, gärtnern, humpeln – und beim Knall ist sofort Schluss
import { test } from 'node:test';
import assert from 'node:assert/strict';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { ladeWelt } from '../server/welt.mjs';
import { MenschenSystem, TEMPO_GEHEN_M } from '../server/menschen.mjs';
import { sitzplaetze, ALLTAG, gangArt, humpelnVielleicht } from '../server/menschalltag.mjs';
import { MA, MENSCH_ANIM } from '../gemeinsam/menschen.mjs';

const welt = await ladeWelt(process.env.WELT ?? path.join(path.dirname(fileURLToPath(import.meta.url)), '../client/welt_kertsch'));
let saat = 7; const rnd = () => (saat = (saat * 16807) % 2147483647) / 2147483647;
const system = (n = 14) => { const raum = { welt, einst: { menschen: { anzahl: n, autos: 0, verwandlung: 0 }, level: 'kertsch', spielart: 'gefecht', leicheS: 30 }, lauf: new Map(), clients: [], zombies: { liste: new Map() }, state: { menschen: new Map() } }; const s = new MenschenSystem(raum, rnd); s.neuStart(); return s; };

test('ruhiger Tag: sie sitzen, reden, telefonieren, tragen und gärtnern', () => {
  assert.ok(sitzplaetze(welt).length >= 20, 'Bänke vor den Häusern: ' + sitzplaetze(welt).length / 2); const s = system(), zahl = {}, start = performance.now(); let paare = 0, beide = 0, takte = 0;
  for (let i = 0; i < 20 * 600; i++) {
    s.schritt(0.05); takte++;
    if (i % 20) continue;
    for (const m of s.liste.values()) {
      zahl[MENSCH_ANIM[m.netzAnim]] = (zahl[MENSCH_ANIM[m.netzAnim]] ?? 0) + 1;
      if (m.tut?.art === 'reden' && m.tut.da && m.tut.mit.tut?.da) { const o = m.tut.mit, d = Math.hypot(m.x - o.x, m.z - o.z); paare++; assert.ok(d < 1.7 && (d > 0.5 || m.tut.t < 4), 'Abstand beim Reden ' + d.toFixed(2)); assert.ok(Math.cos(m.blick - Math.atan2(o.x - m.x, o.z - m.z)) > 0.99, 'sehen sich an'); if (m.netzAnim === MA.reden && o.netzAnim === MA.reden) beide++; }
      if (m.tut?.sitzt) assert.ok(sitzplaetze(welt).some(p => p.x === m.x && p.z === m.z), 'sitzt auf dem Platz');
      assert.ok(Number.isFinite(m.x) && Number.isFinite(m.z));
    }
  }
  console.log('Sekunden je Haltung', JSON.stringify(zahl), 'Rechenzeit je Takt', ((performance.now() - start) / takte).toFixed(3), 'ms, Bänke', sitzplaetze(welt).length / 2);
  for (const n of ['reden', 'zuhoeren', 'telefonieren', 'tragen']) assert.ok(zahl[n] > 5, n); assert.ok((zahl.ernten ?? 0) + (zahl.giessen ?? 0) > 5, 'Garten'); assert.ok(zahl.gehen > 300, 'gehen weiter umher'); assert.ok(paare > 10); assert.ok(beide < paare * 0.05, 'nicht beide zugleich: ' + beide + ' von ' + paare);
});

test('Bank: hingehen, setzen, zu zweit reden, aufstehen; kein Platz doppelt', () => {
  const P = sitzplaetze(welt); assert.ok(P.length >= 2, 'Bänke ' + P.length); const p = P.find(q => P.some(r => r !== q && r.bank === q.bank)), s = system(0);
  const a = s.neu(p.vx, p.vz, { typ: 0, farbe: 0 }); a.fern = true; a.tut = { art: 'bank', t: 0, platz: p, dauer: 30 }; const q = P.find(r => r !== p && r.bank === p.bank), b = s.neu(q.vx, q.vz, { typ: 6, farbe: 0 }); b.fern = true; b.tut = { art: 'bank', t: 0, platz: q, dauer: 30 };
  for (let i = 0; i < 100; i++) s.schritt(0.05); assert.ok(a.tut?.sitzt && b.tut?.sitzt); assert.ok(Math.hypot(a.x - b.x, a.z - b.z) > 0.9);
  const l = new Set(); for (let i = 0; i < 400; i++) { s.schritt(0.05); if (a.tut?.sitzt) l.add(a.netzAnim); } assert.ok(l.has(MA.sitzen) && l.has(MA.sitzreden), 'mal reden, mal zuhören');
  for (let i = 0; i < 400; i++) s.schritt(0.05); assert.ok(!a.tut?.sitzt); assert.ok(!welt.kollision.blockiert(a.x, a.z, 0.2), 'steht wieder frei');
});

test('Knall: Schluss mit Reden und Sitzen, der Karton fällt; wer nah lag, humpelt manchmal und kommt langsamer voran', () => {
  const s = system(0), p = sitzplaetze(welt)[0], a = s.neu(p.vx, p.vz, { typ: 1, farbe: 0 }); a.fern = true; a.tut = { art: 'bank', t: 0, platz: p, dauer: 60 }; for (let i = 0; i < 40; i++) s.schritt(0.05); assert.ok(a.tut.sitzt);
  s.knall(a.x + 8, a.z, 60, true); assert.equal(a.tut, null); assert.ok(a.liegt, 'wirft sich hin'); assert.ok(Math.hypot(a.x - p.vx, a.z - p.vz) < 0.01, 'liegt vor der Bank, nicht in ihr');
  let humpelt = 0; for (let k = 0; k < 60; k++) { const m = { x: 0, z: 0 }; humpelnVielleicht(m, { x: 5, z: 0 }, rnd); if (m.humpelT > 0) humpelt++; } assert.ok(humpelt > 8 && humpelt < 40, 'mancher ' + humpelt);
  const G = gangArt({ humpelT: 5 }, true); assert.equal(G.anim, MA.humpeln); assert.ok(G.f < 0.6); assert.equal(gangArt({ traegt: true }, false).anim, MA.tragen); assert.equal(gangArt({ traegt: true }, true).anim, MA.rennen); assert.equal(gangArt({}, false).f, 1); assert.ok(TEMPO_GEHEN_M * ALLTAG.humpelTempo < 0.9);
});

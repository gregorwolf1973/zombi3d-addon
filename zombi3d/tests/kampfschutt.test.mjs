// 26.12. Umkämpfte Plätze (gemeinsam/kampfplatz.mjs, client/kampfschutt.mjs): nur Optik, nur am Platz, nie höher als HOCH, Türen frei, bei allen gleich
import test from 'node:test'; import assert from 'node:assert/strict'; import fs from 'node:fs'; import { registerHooks } from 'node:module';
import { kampfplaetzeSetzen, kampfplatzSchaden } from '../gemeinsam/kampfplatz.mjs';
import { schaden } from '../gemeinsam/front.mjs';
const DREI = new URL('../client/lib/three.module.js', import.meta.url).href; registerHooks({ resolve: (s, c, n) => (s === 'three' ? { url: DREI, shortCircuit: true } : n(s, c)) });
const { HOCH, TUER_FREI, SACK_LAGE, wandfuss, kampfschuttPlanen } = await import('../client/kampfschutt.mjs');

const lies = p => fs.readFileSync(new URL(p, import.meta.url), 'utf8'), f = { x: 182.9, z: 41.7, d: 120, saat: 1973 }, M = { x: 105, z: 50 };
const haus = [[M.x - 8, M.z - 6], [M.x + 8, M.z - 6], [M.x + 8, M.z + 6], [M.x - 8, M.z + 6]], fern = haus.map(([x, z]) => [x + 400, z]);
const imHaus = (x, z) => Math.abs(x - M.x) < 8 && Math.abs(z - M.z) < 6, tueren = [{ x: M.x, z: M.z + 6, yaw: 0 }];
const fenster = Array.from({ length: 12 }, (_, i) => ({ x: M.x - 7 + i * 1.2, z: M.z + 6, y: 1.0, boden: 0.1, yaw: 0, sx: 1.1, sy: 1.2, st: 1 }));
const planen = (o = {}) => { const fuss = wandfuss({ grund: [haus, fern], tueren, grundAn: (x, z) => (imHaus(x, z) ? 0 : -1) }); return { fuss, plan: kampfschuttPlanen({ fuss, fenster, saat: 1973, frei: (x, z) => !imHaus(x, z), rahmen: { x0: 0, x1: 250, z0: -80, z1: 180 }, ...o }) }; };

test('Schaden: nur am umkämpften Platz, sonst wie bisher', () => {
  const orte = [[105, 50], [140, 60], [182.9, 41.7], [-300, 200], [600, -400]]; kampfplaetzeSetzen(null); const vorher = orte.map(o => schaden(f, ...o));
  kampfplaetzeSetzen('geretsried'); const nachher = orte.map(o => schaden(f, ...o));
  assert.ok(nachher[0] >= 0.44 && nachher[0] > vorher[0]); for (const i of [2, 3, 4]) assert.equal(nachher[i], vorher[i]);
  assert.equal(kampfplatzSchaden(182.9, 41.7), 0, 'Safehouse bleibt heil'); kampfplaetzeSetzen('koenigsdorf'); assert.equal(kampfplatzSchaden(105, 50), 0);
});
test('Nur Optik: der Server setzt keine umkämpften Plätze (keine Wandlöcher, Wracks oder Deckung)', () => {
  for (const d of fs.readdirSync(new URL('../server/', import.meta.url)).filter(d => d.endsWith('.mjs'))) assert.ok(!lies('../server/' + d).includes('kampfplaetzeSetzen'), d);
});
test('Schutt: niedrig, Türen frei, nicht im Haus, nicht am fernen Haus', () => {
  kampfplaetzeSetzen('geretsried'); const { fuss, plan } = planen(); assert.ok(fuss.length > 30 && plan.haufen.length > 8);
  for (const p of fuss) { assert.ok(p.x < 200); assert.ok(Math.hypot(p.x - tueren[0].x, p.z - tueren[0].z) >= TUER_FREI); assert.ok(!imHaus(p.x + p.nx * 0.5, p.z + p.nz * 0.5), 'Normale zeigt nach außen'); }
  for (const h of plan.haufen) assert.ok(h.h <= HOCH && h.h > 0);
  for (const l of Object.values(plan.teile)) for (const p of l) assert.ok(!imHaus(p.x, p.z) && Number.isFinite(p.g + p.w + p.kx + p.kz));
  for (const e of plan.erde) assert.ok(kampfplatzSchaden(e.x, e.z) >= 0.3);
});
test('Sandsäcke: gestapelt nur an der Wand und höchstens bis zur Fensterbank, einzelne liegen am Boden', () => {
  kampfplaetzeSetzen('geretsried'); const { plan } = planen(); assert.ok(plan.saecke.some(q => q.lage > 2));
  for (const q of plan.saecke) if (q.lage) { assert.ok(q.z - (M.z + 6) < 0.3); assert.ok((q.lage + 1) * SACK_LAGE <= 0.95); }
});
test('Bei allen gleich; Sparmodus lässt nur Kleinteile weg', () => {
  kampfplaetzeSetzen('geretsried'); const a = planen().plan, b = planen().plan, c = planen({ sparen: true }).plan, zahl = p => Object.values(p.teile).reduce((s, l) => s + l.length, 0);
  assert.deepEqual(a, b); assert.deepEqual(a.haufen, c.haufen); assert.deepEqual(a.saecke, c.saecke); assert.deepEqual(a.erde, c.erde); assert.ok(zahl(c) < zahl(a) * 0.6);
  kampfplaetzeSetzen(null); assert.equal(planen().plan.haufen.length, 0);
});

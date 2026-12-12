// 0.99.152 Paket L1: Straßenmöbel aus eigener Geometrie – Maße, Dreiecksbudget, gültige Indizes und Normalen
import test from 'node:test';
import assert from 'node:assert/strict';
import { Form } from '../client/moebelformen.mjs';
import { moebelBauen, ZELLEN, HAEUSCHEN_TONNEN } from '../client/moebelbau.mjs';
import { MOEBEL } from '../gemeinsam/strassenmoebel.mjs';

const BUDGET = { altglas: 600, briefkasten: 350, muellhaus: 500, streugut: 450, telefonzelle: 700, parkautomat: 350, kotbeutel: 300 };

for (const art of Object.keys(BUDGET)) test(`${art}: Maße passen zu MOEBEL, Dreiecke sparsam, Daten gültig`, () => {
  const F = new Form(), G = new Form(); F.stell(0, 0, 0, 0); G.stell(0, 0, 0, 0);
  const r = moebelBauen(art, F, G, 1, 3); assert.ok(r, 'gebaut');
  assert.ok(F.dreiecke > 50 && F.dreiecke <= BUDGET[art], `Dreiecke ${F.dreiecke}`);
  const m = MOEBEL[art], g = F.grenzen();
  assert.ok(g.min[1] >= -0.01 && g.max[1] <= m.h + 0.15, `Höhe ${g.max[1]}`);
  assert.ok(g.max[0] - g.min[0] <= m.l + 0.15 && g.max[2] - g.min[2] <= m.b + 0.5, `Grundfläche ${g.max[0] - g.min[0]} x ${g.max[2] - g.min[2]}`);
  for (const f of [F, G]) {
    assert.ok(f.i.every(i => i >= 0 && i < f.p.length / 3), 'Indizes');
    assert.equal(f.p.length, f.n.length); assert.equal(f.p.length / 3 * 2, f.uv.length); assert.equal(f.p.length, f.c.length);
    for (let i = 0; i < f.n.length; i += 3) assert.ok(Math.abs(Math.hypot(f.n[i], f.n[i + 1], f.n[i + 2]) - 1) < 1e-6, 'Normale');
    assert.ok(f.p.every(Number.isFinite) && f.c.every(Number.isFinite));
  }
});

test('Telefonzelle hat Glas, Häuschen drei Tonnen, andere kein Glas', () => {
  const F = new Form(), G = new Form(); F.stell(0, 0, 0, 0); G.stell(0, 0, 0, 0); moebelBauen('telefonzelle', F, G, 0, 0); assert.ok(G.dreiecke >= 8);
  const H = new Form(), G2 = new Form(); H.stell(0, 0, 0, 0); G2.stell(0, 0, 0, 0); assert.equal(moebelBauen('muellhaus', H, G2, 0, 0).tonnen.length, 3); assert.equal(HAEUSCHEN_TONNEN.length, 3); assert.equal(G2.dreiecke, 0);
});

test('Drehung und Ort: Möbel liegt um (x, z), Vorderseite nach (sin w, cos w)', () => {
  const F = new Form(); F.stell(100, 5, -40, Math.PI / 2); moebelBauen('briefkasten', F, new Form(), 0, 0);
  const g = F.grenzen(); assert.ok(g.min[0] > 99 && g.max[0] < 101 && g.min[2] > -41 && g.max[2] < -39 && g.min[1] >= 4.99);
  assert.ok(g.max[0] - 100 > 0.25, 'Haube vorn (+z lokal) zeigt nach +x');
});

test('Atlaszellen liegen im Bild und überlappen nicht', () => {
  const z = Object.entries(ZELLEN);
  for (const [n, [x, y, w, h]] of z) assert.ok(x >= 0 && y >= 0 && x + w <= 1024 && y + h <= 1024, n);
  for (let i = 0; i < z.length; i++) for (let j = i + 1; j < z.length; j++) { const [a, b] = [z[i][1], z[j][1]]; assert.ok(a[0] + a[2] <= b[0] || b[0] + b[2] <= a[0] || a[1] + a[3] <= b[1] || b[1] + b[3] <= a[1], z[i][0] + ' / ' + z[j][0]); }
});

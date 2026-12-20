// 20.12. Schritte im Nassen (gemeinsam/nassboden.mjs): in Königsdorf nasser Schlamm → 'schlamm', Trichter mit Wasser → 'wasser', trockene Wiese bleibt Gras, leichter Schlamm = Gras + leises Schmatzen;
// Häuser nie nass; alle Tondateien der neuen Untergründe sind mitgeliefert und im Katalog.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { registerHooks } from 'node:module';
const DREI = new URL('../client/lib/three.module.js', import.meta.url).href; registerHooks({ resolve: (s, c, n) => (s === 'three' ? { url: DREI, shortCircuit: true } : n(s, c)) });
import { ladeWelt } from '../server/welt.mjs';
import { nassUntergrund, imTrichterwasser, NASS } from '../gemeinsam/nassboden.mjs';
import { untergrund } from '../gemeinsam/boden.mjs';
import { TON_VORGABE, MITGELIEFERT } from '../gemeinsam/toene.mjs';
import { SCHRITT_ID, SCHRITT_KLANG } from '../client/tonlogik.mjs';
const CLIENT = path.join(path.dirname(fileURLToPath(import.meta.url)), '..', 'client');
const w = ladeWelt(path.join(CLIENT, 'welt_koenigsdorf')), sm = w.kollision.schlammKarte, g = w.gelaende;
const daten = { gelaende: g, schlamm: sm, boden: w.boden, innen: w.innen };
const art = (x, z) => nassUntergrund(daten, x, z, untergrund(w.boden, w.innen, x, z, 0), (w.innen?.hausAn(x, z) ?? -1) >= 0);
const raster = (f) => { const o = []; for (let i = 0; i < sm.N; i += 1) for (let j = 0; j < sm.N; j += 1) { const x = sm.ox + i * sm.R, z = sm.oz + j * sm.R, r = f(x, z, sm.m[i * sm.N + j] * sm.w[i * sm.N + j]); if (r) o.push([x, z]); } return o; };

test('nasser Schlamm → Schlamm', () => {
  const p = raster((x, z, n) => n > 0.7 && !imTrichterwasser(g, x, z) && untergrund(w.boden, w.innen, x, z, 0) !== 'asphalt' && (w.innen?.hausAn(x, z) ?? -1) < 0);
  assert.ok(p.length > 20, 'nasser Schlamm vorhanden: ' + p.length);
  for (const [x, z] of p.slice(0, 200)) assert.equal(art(x, z).boden, 'schlamm');
});

test('Trichter mit Wasser → Wasser (Mitte), Rand trocken', () => {
  const ks = g.erdwerke.T.krater.filter(k => k.wasser); assert.ok(ks.length > 5, 'Wassertrichter ' + ks.length);
  let wasser = 0;
  for (const k of ks) { if (art(k.x, k.z).boden === 'wasser') wasser++; if (!ks.some(o => o !== k && Math.hypot(o.x - k.x, o.z - k.z) < (o.r + k.r) * 1.6)) assert.notEqual(art(k.x + k.r * 1.3, k.z).boden, 'wasser', 'außerhalb des Trichters kein Wasser'); }
  assert.ok(wasser >= ks.length * 0.9, `Wasser in der Mitte: ${wasser}/${ks.length}`);
});

test('trockene Wiese bleibt Gras, kein dauerndes Schmatzen', () => {
  const trocken = raster((x, z, n) => n === 0 && untergrund(w.boden, w.innen, x, z, 0) === 'gras' && (w.innen?.hausAn(x, z) ?? -1) < 0 && !imTrichterwasser(g, x, z));
  assert.ok(trocken.length > 1000);
  for (const [x, z] of trocken.slice(0, 500)) assert.deepEqual(art(x, z), { boden: 'gras', zusatz: null });
  const alle = raster((x, z) => (w.innen?.hausAn(x, z) ?? -1) < 0), nasse = raster((x, z, n) => n >= NASS.leicht && (w.innen?.hausAn(x, z) ?? -1) < 0);
  assert.ok(nasse.length < alle.length * 0.5, `nasse Fläche ${nasse.length}/${alle.length}`);
});

test('leichter Schlamm → trockener Untergrund + leises Schmatzen; Pfütze im Schlamm → Schlamm + Platschen', () => {
  const leicht = raster((x, z, n) => n >= NASS.leicht + 0.02 && n < NASS.schlamm - 0.02 && untergrund(w.boden, w.innen, x, z, 0) === 'gras' && !imTrichterwasser(g, x, z) && (w.innen?.hausAn(x, z) ?? -1) < 0);
  assert.ok(leicht.length > 10, 'leichter Schlamm ' + leicht.length);
  assert.deepEqual(art(...leicht[0]), { boden: 'gras', zusatz: 'schlamm' });
  const pf = raster((x, z, n) => n >= NASS.pfuetze + 0.05 && !imTrichterwasser(g, x, z) && untergrund(w.boden, w.innen, x, z, 0) !== 'asphalt' && (w.innen?.hausAn(x, z) ?? -1) < 0);
  if (pf.length) assert.deepEqual(art(...pf[0]), { boden: 'schlamm', zusatz: 'wasser' });
});

test('Häuser, Asphalt und Obergeschoss bleiben trocken', () => {
  assert.deepEqual(nassUntergrund(daten, ...[w.kollision.schlammKarte.ox + 100, w.kollision.schlammKarte.oz + 100], 'holz', true), { boden: 'holz', zusatz: null });
  const p = raster((x, z, n) => n > 0.7)[0];
  assert.deepEqual(nassUntergrund(daten, p[0], p[1], 'asphalt', false), { boden: 'asphalt', zusatz: null });
  assert.equal(nassUntergrund(daten, p[0], p[1], 'gras', true).boden, 'gras');
});

test('Tondateien: je 10 Schlamm, 8 Wasser mitgeliefert, Ton-Ids und Klang eingetragen', () => {
  for (const [n, k] of [['schlamm', 10], ['wasser', 8]]) {
    const id = SCHRITT_ID[n]; assert.ok(id && SCHRITT_KLANG[id]); assert.equal(TON_VORGABE[id].dateien.length, k);
    for (const d of TON_VORGABE[id].dateien) { assert.ok(MITGELIEFERT.includes(d), d); assert.ok(fs.statSync(path.join(CLIENT, 'toene', d)).size > 1000, d); }
  }
});

// Versorgungskisten (0.65.0) – 13.12.2026 entfernt (Gregor: standen an unmöglichen Orten); dafür Streugutbehälter und Hundebeutelspender durchsuchbar
import { autosMitPosten } from '../gemeinsam/postenpanzer.mjs';
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { ladeWelt } from '../server/welt.mjs';
import { BEHAELTER_ARTEN } from '../gemeinsam/gegenstaende.mjs';
import { KISTE, PALETTE, kistenHindernisse, kisteDreh } from '../gemeinsam/kisten.mjs';
import { KOERPER_RADIUS, ZOMBIE_RADIUS } from '../gemeinsam/regeln.mjs';

const ordner = path.join(path.dirname(fileURLToPath(import.meta.url)), '..', 'client', 'welt');
const daten = JSON.parse(fs.readFileSync(path.join(ordner, 'behaelter.json'), 'utf8'));
const welt = ladeWelt(ordner), kol = welt.kollision;
const strasse = welt.behaelter.filter(b => b.art === 'streugut' || b.art === 'kotbeutel');

test('Keine Gewerbekisten und Paletten mehr; Fahrzeug-Indizes bleiben', () => {
  assert.equal(daten.behaelter.filter(b => b.art === 'kiste').length, 0); assert.equal(daten.paletten.length, 0);
  // Stand 23.12.: die Fahrzeugliste stellt server/welt.mjs zusammen (Park-, Zusatz-, Lochpanzer-Plätze …) und hinten kommen viele feste Dinge dazu (Gärten, Kulisse,
  // Sperren, Stümpfe …) – statt die Gesamtzahl nachzurechnen: vorn genau die Fahrzeuge in ihrer Reihenfolge, dahinter nur Festes, keine Kisten/Paletten
  const autos = autosMitPosten(welt.autos, welt.grenze), n = autos.length;
  assert.ok(welt.autos.length > daten.autos.length && kol.hind.liste.length > n);
  kol.hind.liste.slice(0, n).forEach((h, i) => { assert.equal(h.k, i); assert.equal(h.art, autos[i].art ?? null, 'Fahrzeug ' + i); assert.ok(!h.kiste && Math.hypot(h.x - autos[i].x, h.z - autos[i].z) <= Math.abs(h.kv) + 1e-6, 'Platz ' + i); });
  assert.equal(kistenHindernisse(daten.behaelter, daten.paletten).length, 0); assert.equal(welt.behaelter.filter(b => b.art === 'kiste').length, 0);
  assert.ok(kol.hind.liste.slice(n).every(a => a.kiste && !a.weich));
});

test('Streugutbehälter und Hundebeutelspender: durchsuchbar und erreichbar', () => {
  assert.ok(strasse.filter(b => b.art === 'streugut').length >= 8 && strasse.filter(b => b.art === 'kotbeutel').length >= 5, String(strasse.length));
  assert.equal(new Set(welt.behaelter.map(b => b.id)).size, welt.behaelter.length, 'Ids eindeutig');
  for (const k of strasse) {
    const r = BEHAELTER_ARTEN[k.art].reichweite; let ok = false;
    for (let a = 0; a < 32 && !ok; a++) for (const d of [0.6, 0.9, 1.2, 1.5, 1.8]) { if (d > r) continue; const x = k.x + Math.sin(a / 32 * 2 * Math.PI) * d, z = k.z + Math.cos(a / 32 * 2 * Math.PI) * d; if (!kol.blockiert(x, z, KOERPER_RADIUS)) { ok = true; break; } }
    assert.ok(ok, 'erreichbar ' + k.id + ' ' + k.art);
  }
});

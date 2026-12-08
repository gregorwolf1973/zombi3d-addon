// 0.97 Schliff: glatte Straßenlinien, Polizisten neben dem Wagen, Garagen im Kampfgebiet
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { glatteLinie, wegeKarte, abstandBei, K_ASPHALT } from '../gemeinsam/bodenkarte.mjs';
import { FIGUR_POLIZEI } from '../server/hinterland.mjs';

test('glatteLinie: Stützpunkte bleiben, Kurven werden unterteilt, Gerade und Ecken bleiben', () => {
  const p = [0, 0, 10, 0, 20, 5, 30, 20, 30, 40], g = glatteLinie(p);
  assert.ok(g.length > p.length * 2, 'unterteilt');
  for (let i = 0; i < p.length; i += 2) assert.ok(g.some((v, k) => k % 2 === 0 && Math.abs(v - p[i]) < 1e-9 && Math.abs(g[k + 1] - p[i + 1]) < 1e-9), 'Stützpunkt ' + i);
  assert.equal(glatteLinie([0, 0, 10, 0, 20, 0]).length, 6, 'Gerade unverändert');
  const ecke = glatteLinie([0, 0, 10, 0, 10, 10]); assert.ok(ecke.every((v, k) => k % 2 ? v >= -1e-9 : v <= 10 + 1e-9), 'rechter Winkel bleibt eckig, kein Überschwingen');
  const k = wegeKarte({ strassen: [{ t: 'residential', b: 6, p }] }, 50, 256);
  assert.ok(abstandBei(k, 50, 10, 0, K_ASPHALT, 256) < -2.5, 'Fahrbahn liegt auf der Linie');
});

test('Polizisten: deutsche Figur (Einsatzkleidung mit POLIZEI)', () => { assert.ok(FIGUR_POLIZEI.every(f => f === 'rb_polizistin')); });

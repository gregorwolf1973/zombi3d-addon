// Begehbare Garagen: offene Garagen ohne Auto haben in der Kollision eine Bucht hinter dem Tor – hineinlaufen, hinausschießen, Wände bleiben.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { fileURLToPath } from 'node:url';
import { ladeWelt } from '../server/welt.mjs';
import { imPolygon } from '../gemeinsam/kollision.mjs';
import { garagenBuchten, BUCHT } from '../gemeinsam/garagen.mjs';

test('Rechnung: Bucht hinter dem Tor, Ring wird zum U', () => {
  const grund = [[[0, 0], [4, 0], [4, 6], [0, 6]]], info = [{ kl: 'garage' }];
  let n = 0;
  for (let i = 0; i < 60; i++) {   // Tor-Nummer bestimmt, ob es offen steht: einige müssen offen sein
    const tore = { st: 9, n: i + 1, a: new Float32Array((i + 1) * 9) }; tore.a.set([2, 0, 0, Math.PI, 2.4, 2.1, 0, 0, 0], i * 9);   // Tor in der Wand z = 0, schaut nach −z
    for (let k = 0; k < i; k++) tore.a.set([500, 0, 500, 0, 2.4, 2.1], k * 9);
    const b = garagenBuchten(grund, info, tore); if (!b.size) continue; n++;
    const ring = b.get(0); assert.equal(ring.length, 8);
    assert.equal(imPolygon(ring, 2, 2), false, 'innen frei'); assert.equal(imPolygon(ring, 0.3, 3), true, 'Seitenwand bleibt'); assert.equal(imPolygon(ring, 2, 5.9), true, 'Rückwand bleibt');
  }
  assert.ok(n >= 3, 'offene Tore: ' + n);
});

test('Welt: Buchten sind begehbar, Wände dicht, Schuss geht durchs Tor hinaus', () => {
  const welt = ladeWelt(fileURLToPath(new URL('../client/welt/', import.meta.url))), k = welt.kollision, b = k.garagen;
  assert.ok(b?.size >= 20, 'offene Garagen: ' + b?.size);
  let frei = 0, raus = 0, n = 0, jenseits = 0;
  for (const [nr, ring] of b) {
    assert.ok(ring.length >= 8);
    for (const { p1, q1, q2, p2 } of ring.buchten) {
      const t = Math.hypot(q1[0] - p1[0], q1[1] - p1[1]); n++;
      const mx = (p1[0] + p2[0] + q1[0] + q2[0]) / 4, mz = (p1[1] + p2[1] + q1[1] + q2[1]) / 4, ax = (p1[0] - q1[0]) / t, az = (p1[1] - q1[1]) / t;   // a: nach außen
      // Stand 23.12.: einige offene Garagen liegen hinter der Spielfeldgrenze (gemeinsam/grenze.mjs) – dorthin kommt niemand, sie zählen nicht zu „Mitte frei“
      const draussen = !!k.grenze?.zu(mx, mz, 0.3);
      if (draussen) jenseits++; else if (!k.blockiert(mx, mz, 0.3)) frei++;
      assert.equal(k.blockiert((q1[0] + q2[0]) / 2 - ax * 0.15, (q1[1] + q2[1]) / 2 - az * 0.15, 0.05), true, 'Rückwand dicht (Haus ' + nr + ')');
      if (k.strahl(mx, mz, mx + ax * (t / 2 + 1), mz + az * (t / 2 + 1)) === 1) raus++;
    }
  }
  assert.ok(jenseits <= n * 0.12, `hinter der Grenze: ${jenseits}/${n}`); assert.ok(frei >= (n - jenseits) * 0.95, `Mitte frei: ${frei}/${n - jenseits}`); assert.ok(raus >= n * 0.7, `Sicht durchs Tor: ${raus}/${n}`); console.log(`Garagen ${b.size}, Buchten ${n}, frei ${frei}, Sicht ${raus}`);
});

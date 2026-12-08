// 0.64.0 Wegraster im Haus: die schnelle Berechnung liefert Zelle für Zelle dasselbe wie die Einzelprüfung
import test from 'node:test';
import assert from 'node:assert/strict';
import { welt } from './hilfe.mjs';
import { imPolygon } from '../gemeinsam/kollision.mjs';

test('Wegraster: gleich wie imPolygon und blockiert je Zelle (Stichprobe über die Häuser, beide Geschosse)', () => {
  const innen = welt.innen; let haeuser = 0, zellen = 0;
  for (let k = 0; k < innen.haeuser.length; k += Math.max(1, Math.floor(innen.haeuser.length / 60))) {
    const h = innen.haeuser[k]; haeuser++;
    for (const eb of h.plan.og ? [0, 1] : [0]) {
      const G = innen.gitterBauen(h, eb); let falsch = 0;
      for (let i = 0; i < G.nx; i++) for (let j = 0; j < G.nz; j++) { const x = G.x0 + i * G.ST, z = G.z0 + j * G.ST, soll = imPolygon(h.ring, x, z) && !innen.blockiert(x, z, 0.36, eb) ? 0 : 1; if (G.blk[i * G.nz + j] !== soll) falsch++; zellen++; }
      assert.equal(falsch, 0, `Haus ${k} Geschoss ${eb}`);
    }
  }
  assert.ok(haeuser > 40 && zellen > 100000, haeuser + ' / ' + zellen);
});

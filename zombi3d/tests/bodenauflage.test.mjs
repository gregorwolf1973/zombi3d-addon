import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { Gelaende } from '../gemeinsam/gelaende.mjs';

const W = new URL('../client/welt/', import.meta.url), b = readFileSync(new URL('hoehe.bin', W)), meta = JSON.parse(readFileSync(new URL('meta.json', W))), g = new Gelaende(new Float32Array(b.buffer.slice(b.byteOffset, b.byteOffset + b.byteLength)), meta);
let s = 5; const r = () => (s = (s * 16807) % 2147483647) / 2147483647;

test('17.12. Brandflecken liegen überall genau 4,5 cm über dem gezeichneten Boden (nichts sticht durch)', () => {
  let flaeche = 0;
  for (let i = 0; i < 400; i++) {
    const x = -850 + r() * 1300, z = -750 + r() * 1300, h = 1.7 * [1.1, 2.1, 4][i % 3], pos = [], uv = [], idx = []; g.auflage(x, z, h, r() * 6.283, 0.045, pos, uv, idx); assert.ok(idx.length >= 3 && idx.length < 700, String(idx.length));
    for (let t = 0; t < idx.length; t += 3) {
      const [a, c, d] = [0, 1, 2].map(k => idx[t + k] * 3), u = 0.05 + r() * 0.4, v = 0.05 + r() * 0.4, q = k => pos[a + k] * (1 - u - v) + pos[c + k] * u + pos[d + k] * v; assert.ok(Math.abs(q(1) - g.netzAn(q(0), q(2)) - 0.045) < 1e-3);
      assert.ok((pos[c + 2] - pos[a + 2]) * (pos[d] - pos[a]) - (pos[c] - pos[a]) * (pos[d + 2] - pos[a + 2]) > 0, 'Oberseite nach oben');
      flaeche += 2;
    }
    for (let k = 0; k < 40; k++) {   // jeder Punkt des Bildes liegt in einem Dreieck: Bildmitte und Ränder
      const n = pos.length / 3; assert.ok(n > 3); const e = Math.floor(r() * n), dx = pos[e * 3] - x, dz = pos[e * 3 + 2] - z; assert.ok(Math.abs(Math.hypot(uv[e * 2] - 0.5, uv[e * 2 + 1] - 0.5) * 2 * h - Math.hypot(dx, dz)) < 1e-6);
    }
  }
  assert.ok(flaeche > 5000);
});
test('17.12. Höhe des gezeichneten Bodens stimmt an den Rasterpunkten mit dem Gelände überein', () => { for (let i = 0; i < 500; i++) { const x = -900 + 2 * Math.floor(r() * 650), z = -800 + 2 * Math.floor(r() * 650); assert.ok(Math.abs(g.netzAn(x, z) - g.terrainAn(x, z)) < 0.02); } });

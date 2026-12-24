// 22.12. Gregor (Pkt 0506): „da schwebt ein Balken“ – Bretter, Bleche und Balken liegen auf dem Boden (client/schrott.mjs auflegen)
import test from 'node:test';
import assert from 'node:assert/strict';
import { auflegen, AUFLAGE } from '../client/auflage.mjs';

const endeHoehe = (P, w, l, x, z, H) => { const sx = Math.sin(w) * l / 2, sz = Math.cos(w) * l / 2; return [P.y - Math.sin(P.a) * l / 2 - H(x + sx, z + sz), P.y + Math.sin(P.a) * l / 2 - H(x - sx, z - sz)]; };

test('Am Hang: Neigung folgt dem Boden, beide Enden liegen auf', () => {
  const H = (x, z) => 0.3 * x + 0.1 * z;
  for (const w of [0, 0.7, 1.6, 2.9, 4.4]) {
    const P = auflegen(H, 5, 3, w, 3, 0.2); assert.ok(P, 'liegt');
    for (const d of endeHoehe(P, w, P.l, 5, 3, H)) assert.ok(Math.abs(d) < 0.04, `Ende ${d.toFixed(3)} m über dem Boden (w ${w})`);
  }
});

test('Trichterrand: Balken über dem Wall wird kürzer oder weggelassen, nie mit schwebenden Enden', () => {
  const H = (x, z) => { const r = Math.hypot(x, z); return r < 2 ? -1.2 * (1 - (r / 2) ** 2) : r < 3.5 ? 0.5 * Math.sin((r - 2) / 1.5 * Math.PI) : 0; };   // Mulde, Wall, Wiese
  let n = 0, weg = 0;
  for (let i = 0; i < 200; i++) {
    const a = i * 2.4, d = 1.5 + (i % 9) * 0.35, x = Math.cos(a) * d, z = Math.sin(a) * d, w = i * 0.77, P = auflegen(H, x, z, w, 3.5, 0.17);
    if (!P) { weg++; continue; }
    n++;
    for (const e of endeHoehe(P, w, P.l, x, z, H)) assert.ok(e < 0.09, `Ende schwebt ${e.toFixed(2)} m (i ${i})`);
  }
  assert.ok(n > 40 && weg > 10, `gelegt ${n}, weggelassen ${weg}`);
});

test('Flacher Boden: volle Länge, kein Kürzen', () => {
  const P = auflegen(() => 2, 0, 0, 1, 4, 0.9);
  assert.equal(P.l, 4); assert.equal(P.y, 2); assert.equal(P.a, 0); assert.equal(AUFLAGE.kuerzer[0], 1);
});

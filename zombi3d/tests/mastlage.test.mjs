// 23.12. umgestürzte Strommasten liegen auf dem Boden (gemeinsam/mastlage.mjs)
import test from 'node:test';
import assert from 'node:assert/strict';
import { mastLiegt, mastGeknickt, mastPlatz } from '../gemeinsam/mastlage.mjs';
const L = 8.5, punkt = (o, x, z, w, t) => ({ x: x + Math.sin(o.kipp) * Math.sin(w) * t, y: o.y + Math.cos(o.kipp) * t, z: z + Math.sin(o.kipp) * Math.cos(w) * t });
const BOEDEN = { eben: () => 3, hang: (x, z) => 0.15 * x - 0.08 * z, kuppe: (x, z) => 1.2 * Math.exp(-((x - 4) ** 2 + z * z) / 12), mulde: (x, z) => -0.6 * Math.exp(-((x - 4) ** 2 + z * z) / 6), wellen: (x, z) => 0.2 * Math.sin(x * 0.9) + 0.15 * Math.cos(z * 0.7) };
test('liegender Mast berührt den Boden und sticht nirgends hindurch', () => {
  for (const [name, b] of Object.entries(BOEDEN)) for (let w = 0; w < 6.2; w += 0.7) {
    const o = mastLiegt(b, 0.5, -0.3, w, L), ab = []; for (let t = 0; t <= L; t += 0.1) { const p = punkt(o, 0.5, -0.3, w, t); ab.push(p.y - b(p.x, p.z)); }
    assert.ok(Math.min(...ab) > 0 && Math.min(...ab) < 0.13, `${name} ${w}: kleinster Abstand ${Math.min(...ab)}`);
    if (name === 'eben' || name === 'hang') assert.ok(Math.max(...ab) < 0.12, `${name} ${w}: Ende schwebt ${Math.max(...ab)}`);
  }
});
test('abgeknickter Mast: Spitze liegt auf dem Boden', () => {
  for (const [name, b] of Object.entries(BOEDEN)) for (let w = 0; w < 6.2; w += 0.7) {
    const o = mastGeknickt(b, 0.5, -0.3, w, 6, b(0.5, -0.3) + 2.5), p = punkt(o, 0.5, -0.3, w, 6), ab = p.y - b(p.x, p.z); assert.ok(ab > 0.03 && ab < 0.16, `${name} ${w}: ${ab}`);
  }
});
test('Fallrichtung weicht Hindernissen aus', () => {
  assert.equal(mastPlatz(() => false, 0, 0, 1, L), 1);
  const w = mastPlatz((x, z) => z > 2, 0, 0, 0, L); assert.ok(Math.cos(w) < 0.3);
  assert.equal(mastPlatz(() => true, 0, 0, 1, L), null);
});

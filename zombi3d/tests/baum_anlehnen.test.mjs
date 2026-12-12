// 11.12. Gregor: Bäume liegen auf der Garage bzw. lehnen an der Hauswand, statt hindurchzufallen (gemeinsam/baumanlehnen.mjs)
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { baumAnlehnen } from '../gemeinsam/baumanlehnen.mjs';

const haus = (x0, z0, x1, z1, top) => ({ x0, z0, x1, z1, top, ring: [[x0, z0], [x1, z0], [x1, z1], [x0, z1]] });
const kol = (polys, h = 12) => ({ baeume: [[0, 0, h, 0.3]], polys, boden: () => 600 });

test('freie Fläche: der Baum fällt flach', () => {
  const l = baumAnlehnen(kol([haus(20, -3, 26, 3, 603)]), 0, Math.PI / 2);
  assert.equal(l.d, Infinity); assert.ok(Math.abs(l.kipp - Math.PI / 2) < 1e-9);
});
test('Garage 4 m vor dem Baum (2,8 m hoch): liegt auf der Dachkante', () => {
  const l = baumAnlehnen(kol([haus(4, -3, 10, 3, 602.8)]), 0, Math.PI / 2);
  assert.ok(Math.abs(l.d - 4) < 1e-6, 'd ' + l.d);
  assert.ok(Math.abs(l.kipp - Math.atan2(4, 2.8)) < 1e-6, 'kipp ' + l.kipp);
});
test('hohes Haus 5 m vor dem Baum: die Spitze lehnt an der Wand', () => {
  const l = baumAnlehnen(kol([haus(5, -3, 15, 3, 615)], 10), 0, Math.PI / 2);
  assert.ok(Math.abs(l.kipp - Math.asin(0.5)) < 1e-6, 'kipp ' + l.kipp);
});
test('Gebäude in der Gegenrichtung zählt nicht', () => {
  const l = baumAnlehnen(kol([haus(-10, -3, -4, 3, 602.8)]), 0, Math.PI / 2);
  assert.equal(l.d, Infinity);
});

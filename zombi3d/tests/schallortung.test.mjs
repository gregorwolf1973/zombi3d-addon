// 14.12. Schall orten: Laufzeit, Fernklang, Geschossknall, Trefferpfeil (client/tonlogik.mjs, client/trefferpfeil.mjs)
import test from 'node:test';
import assert from 'node:assert/strict';
import { schallVerzug, fernHz, vorbeiflug, crackLuecke, schussDaempfung, SCHUSS_WEITE, FERN_KLANG, CRACK } from '../client/tonlogik.mjs';
import { pfeilWinkel } from '../client/trefferpfeil.mjs';
import { ERSATZ } from '../client/ersatztoene.mjs';

test('A: Mündungsknall mit Schallgeschwindigkeit, nah ohne Verzug', () => {
  assert.equal(schallVerzug(10), 0);
  assert.ok(Math.abs(schallVerzug(300) - 0.875) < 0.01);
  assert.ok(Math.abs(schallVerzug(100) - 0.29) < 0.01);
});

test('C: je weiter weg, desto dumpfer; Schüsse bis 600 m hörbar, fern leise', () => {
  assert.equal(fernHz(20), FERN_KLANG.hoch);
  assert.ok(fernHz(100) < fernHz(50) && fernHz(300) < fernHz(100) && fernHz(300) < 4000);
  assert.ok(fernHz(5000) >= FERN_KLANG.tief);
  assert.equal(SCHUSS_WEITE, 600);
  assert.ok(schussDaempfung(400) > 0.01 && schussDaempfung(400) < 0.05);
  assert.equal(schussDaempfung(601), 0);
});

test('B: Geschossknall nur bei nahem Vorbeiflug, vor dem Mündungsknall, Lücke wächst mit der Entfernung', () => {
  const o = { x: 0, y: 1.5, z: 0 }, ziel = { x: 0, y: 1.2, z: 300 };
  const nah = vorbeiflug(o, ziel, { x: 3, y: 1.5, z: 300 });
  assert.ok(nah && nah.r < 4 && nah.t < nah.knall, 'Zack vor Knall');
  assert.ok(Math.abs(nah.knall - nah.t - crackLuecke(300)) < 0.02);
  assert.equal(vorbeiflug(o, ziel, { x: 40, y: 1.5, z: 300 }), null, 'zu weit seitlich');
  assert.equal(vorbeiflug(o, ziel, { x: 3, y: 1.5, z: -50 }), null, 'hinter dem Schützen');
  assert.equal(vorbeiflug(o, { x: 0, y: 1, z: 15 }, { x: 1, y: 1.5, z: 15 }), null, 'Schütze zu nah: Zack und Knall fallen zusammen');
  assert.equal(vorbeiflug(o, { x: 0, y: 1, z: 100 }, { x: 2, y: 1.5, z: 300 }), null, 'Kugel schlägt vorher ein');
  assert.ok(crackLuecke(300) > crackLuecke(100) && Math.abs(crackLuecke(CRACK.kugel > 0 ? 63 : 0) - 0.1) < 0.01, 'je Zehntelsekunde rund 60 m');
  assert.ok(ERSATZ.geschossknall(16000).some(v => Math.abs(v) > 0.5));
});

test('F: Trefferpfeil zeigt zum Schützen (0° vorn, 90° rechts, ±180° hinten)', () => {
  // Blick nach −z (three.js vorn); rechts = +x
  assert.ok(Math.abs(pfeilWinkel(0, 0, 0, -1, 0, -100)) < 0.01);
  assert.ok(Math.abs(pfeilWinkel(0, 0, 0, -1, 100, 0) - 90) < 0.01);
  assert.ok(Math.abs(pfeilWinkel(0, 0, 0, -1, -100, 0) + 90) < 0.01);
  assert.ok(Math.abs(Math.abs(pfeilWinkel(0, 0, 0, -1, 0, 100)) - 180) < 0.01);
});

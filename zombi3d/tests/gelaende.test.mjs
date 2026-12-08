import { test } from 'node:test';
import assert from 'node:assert/strict';
import { Gelaende } from '../gemeinsam/gelaende.mjs';
import { welt } from './hilfe.mjs';

test('Höhe an Stützstellen = Rasterwert, dazwischen bilinear', () => {
  const g = new Gelaende(Float32Array.from([0, 2, 4, 6]), { nh: 2, raster: 10, groesse: 10, zref: 0 });
  assert.equal(g.hoeheAn(-5, -5), 0);
  assert.ok(Math.abs(g.hoeheAn(0, 0) - 3) < 0.01, 'Mitte = Mittelwert');
  assert.ok(Math.abs(g.hoeheAn(-5, 0) - 2) < 0.01);
});
test('außerhalb wird begrenzt, nie NaN', () => {
  const g = welt.gelaende;
  for (const [x, z] of [[-9999, 0], [0, 9999], [250, 250], [-250, -250]]) assert.ok(Number.isFinite(g.hoeheAn(x, z)));
});
test('echte Weltdaten: Höhen im Rahmen, Startpunkt vorhanden', () => {
  const { meta, gelaende, start } = welt;
  assert.ok(Math.abs(gelaende.hoeheAn(0, 0)) < 3);
  for (let i = 0; i < 20; i++) { const h = gelaende.hoeheAn(i * 20 - 200, i * 15 - 150); assert.ok(h >= meta.hmin - 0.1 && h <= meta.hmax + 0.1); }
  assert.ok(start.length >= 10, 'mindestens 10 Startplätze');
});

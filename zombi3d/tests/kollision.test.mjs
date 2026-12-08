import { test } from 'node:test';
import assert from 'node:assert/strict';
import { Kollision } from '../gemeinsam/kollision.mjs';
import { welt } from './hilfe.mjs';

const haus = [[[10, 10], [20, 10], [20, 20], [10, 20]]];
const k = new Kollision(haus, 250);
test('Haus und Rand blockieren, Freifläche nicht', () => {
  assert.ok(k.blockiert(15, 15));
  assert.ok(k.blockiert(9.8, 15), 'Körperradius vor der Wand');
  assert.ok(!k.blockiert(5, 5));
  assert.ok(k.blockiert(249, 0), 'Kartenrand');
});
test('Wandgleiten: schräg gegen die Wand läuft an ihr entlang', () => {
  const [x, z] = k.bewege(8.5, 15, 9.9, 15.5);   // x blockiert, z frei
  assert.equal(x, 8.5); assert.equal(z, 15.5);
  assert.deepEqual(k.bewege(8.5, 15, 9.9, 15), [8.5, 15], 'weiter Sprung frontal in die Wand: stehen bleiben');
  const f = k.bewege(9.65, 15, 9.85, 15); assert.ok(f[0] < 9.75 && Math.abs(f[1] - 15) < 0.08, 'frontal gegen die Wand: kein seitliches Davonschlittern ' + f);
  // schräge Wand (Raute): an der Kante entlanggleiten statt hängenbleiben
  const raute = new Kollision([[[0, -10], [10, 0], [0, 10], [-10, 0]]], 250), [gx, gz] = raute.bewege(12, 0, 11, -1.5, 0.3);
  assert.ok(gx !== 12 || gz !== 0, 'schräg an der Rautenkante: bewegt sich');
});
test('alle Startplätze sind frei', () => {
  for (const s of welt.start) assert.ok(!welt.kollision.blockiert(s.x, s.z));
});
test('echte Häuser: kein Punkt eines Grundrisses ist frei', () => {
  for (const p of welt.kollision.polys.filter(q => !q.tot).slice(0, 50)) {
    const cx = (p.x0 + p.x1) / 2, cz = (p.z0 + p.z1) / 2;
    if (p.ring.length === 4) assert.ok(welt.kollision.blockiert(cx, cz));
  }
});

test('0.84.1 Firsthöhe: Strahl mit Höhe fliegt über ein niedriges Haus, darunter prallt er ab', async () => {
  const { Kollision: K, hausOberkanten } = await import('../gemeinsam/kollision.mjs');
  const k = new K([[[-3, -3], [3, -3], [3, 3], [-3, 3]]], 50);
  assert.ok(k.strahl(-10, 0, 10, 0, 0, null, [5, 5]) < 1, 'ohne Höhenangabe: Block wie bisher');
  k.setzeHoehen(hausOberkanten([{ zg: 0, hf: 3 }]));
  assert.equal(k.strahl(-10, 0, 10, 0, 0, null, [5, 5]), 1, 'über dem First');
  assert.ok(k.strahl(-10, 0, 10, 0, 0, null, [2, 2]) < 1, 'unter dem First');
  assert.ok(k.strahl(-10, 0, 10, 0) < 1, 'ohne Höhe (Laufen, Wegsuche): weiter massiv');
});

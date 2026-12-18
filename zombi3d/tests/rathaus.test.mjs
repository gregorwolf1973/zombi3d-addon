import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { binLesen, instanzenVon } from '../gemeinsam/binaer.mjs';
import { imRing } from '../gemeinsam/orte.mjs';
import { amUmriss } from '../gemeinsam/sonderhaeuser.mjs';
import { RATHAUS, rathausFenster } from '../gemeinsam/rathaus.mjs';

const datei = n => readFileSync(new URL('../client/welt/' + n, import.meta.url)), bin = n => binLesen(new Uint8Array(datei(n)).buffer), json = n => JSON.parse(datei(n));
const nr = json('haeuser_info.json').haeuser.findIndex(h => h.id === RATHAUS), ring = json('haeuser_grund.json')[nr], plan = rathausFenster(ring), nahe = (x, z) => amUmriss(ring, x, z, 0.6) || imRing(ring, x, z);   // imRing: die Giebelmitte steht über dem Vorbau, innerhalb des Grundrisses

// Läuft tools/haeuser.py neu, ohne danach tools/rathaus_bauen.mjs, schweben Rahmen und Läden vor den falschen Öffnungen.
test('16.12. Rathaus: zu jedem Fenster des Plans genau ein Fenster und eine Öffnung in der Wand, kein Rolltor', () => {
  const inst = bin('haeuser_inst.bin'), f = instanzenVon(inst, 'fenster'), t = instanzenVon(inst, 'tor'), hier = [];
  for (let i = 0; i < f.n; i++) { const [x, y, z, , b, h] = f.a.subarray(i * f.st, i * f.st + 6); if (nahe(x, z)) hier.push({ x, y, z, b, h }); }
  assert.equal(hier.length, plan.length);
  for (const w of plan) assert.equal(hier.filter(q => Math.hypot(q.x - w.x, q.z - w.z) < 0.02 && Math.abs(q.y - w.y) < 0.01 && Math.abs(q.b - w.b) < 0.01 && Math.abs(q.h - w.h) < 0.01).length, 1, `Kante ${w.k} s ${w.s} y ${w.y}`);
  for (let i = 0; i < t.n; i++) assert.ok(!amUmriss(ring, t.a[i * t.st], t.a[i * t.st + 2], 0.6), 'Rolltor');
  const W = bin('kacheln/h_2_0.bin'), p = W.feld('wand_pos'), e = W.feld('wand_ex'), ecken = [];
  for (let i = 0; i < p.length / 3; i++) if (e[i * 4 + 3] === 10 && nahe(p[i * 3], p[i * 3 + 2])) ecken.push([p[i * 3], p[i * 3 + 1], p[i * 3 + 2]]);
  for (const w of plan) for (const s of [-1, 1]) for (const y of [w.y, w.y + w.h]) { const x = w.x - w.nz * s * w.b / 2, z = w.z + w.nx * s * w.b / 2; assert.ok(ecken.some(q => Math.hypot(q[0] - x, q[2] - z) < 0.08 && Math.abs(q[1] - y) < 0.01), `Öffnung Kante ${w.k} s ${w.s} y ${y}`); }
});

// Lockere Hand ohne Waffe (tools/echt/figur_bauen.mjs, client/figur.mjs): realistische Helden und die Berufshelden bringen die Fingerhaltung in scene.extras.zombi3d.locker mit, alle anderen nicht.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { HELDEN_VROID, HELDEN_HELDINNEN, HELDEN_SOLDATINNEN } from '../gemeinsam/regeln.mjs';

const glb = h => { const b = fs.readFileSync(new URL(`../client/modelle/figuren/${h}.glb`, import.meta.url)); return JSON.parse(b.subarray(20, 20 + b.readUInt32LE(12)).toString()); };

test('Lockere Hand: je Fingerknochen eine Drehung in der GLB', () => {
  for (const h of ['soldat', 'lena', 'mara', 'rb_polizist', 'rb_feuerwehr', 'rb_bau', 'rb_monteur', 'rb_sanitaeter', 'rb_lieferant', 'rb_polizistin']) {
    const j = glb(h), locker = j.scenes[0].extras.zombi3d.locker, finger = j.nodes.map(n => n.name).filter(n => /^(Left|Right)Hand(Thumb|Index|Middle|Ring|Pinky)[1-3]$/.test(n));
    assert.ok(finger.length >= 12 && finger.includes('RightHandIndex1'), `${h}: ${finger.length} Fingerknochen`);
    assert.deepEqual(Object.keys(locker).sort(), finger.sort(), h);
    for (const [n, q] of Object.entries(locker)) assert.ok(q.length === 4 && Math.abs(Math.hypot(...q) - 1) < 1e-3, `${h}/${n}`);
  }
  for (const h of [...HELDEN_VROID, ...HELDEN_HELDINNEN, ...HELDEN_SOLDATINNEN]) assert.equal(glb(h).scenes[0].extras.zombi3d.locker, undefined, h);
});

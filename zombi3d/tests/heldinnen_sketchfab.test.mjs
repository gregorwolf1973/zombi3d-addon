// Jana, Kim, Vera (0.19.0): Sketchfab-Heldinnen mit Mixamo-Skelett – Auswahl, GLB, Clips, Handpunkte, Lauftempo, Credits, Mixamo-Clips (falls vorhanden)
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { HELDEN_NAMEN, HELDEN, HELDEN_HELDINNEN, HELDEN_STANDARD, heldenAuswahl } from '../gemeinsam/regeln.mjs';

const hier = path.dirname(fileURLToPath(import.meta.url)), CLIENT = path.join(hier, '..', 'client');
const glb = d => { const b = fs.readFileSync(d); return { j: JSON.parse(b.subarray(20, 20 + b.readUInt32LE(12)).toString()), bytes: b.length }; };
const json = n => JSON.parse(fs.readFileSync(path.join(CLIENT, 'daten', n), 'utf8'));

test('Heldinnen: in der Standardauswahl, gültig für den Server, mit Anzeigenamen', () => {
  assert.deepEqual(HELDEN_HELDINNEN, ['jana', 'kim']);
  for (const h of HELDEN_HELDINNEN) { assert.ok(HELDEN.includes(h) && HELDEN_STANDARD.includes(h) && heldenAuswahl('').includes(h), h); }
  for (const h of HELDEN_HELDINNEN) assert.equal(HELDEN_NAMEN[h], h[0].toUpperCase() + h.slice(1), h + ' hat einen Anzeigenamen');
});

test('Heldinnen: GLB mit Mixamo-Gelenken, Clips, Handlage, Dreiecke und Größe in Grenzen', () => {
  for (const h of HELDEN_HELDINNEN) {
    const { j, bytes } = glb(path.join(CLIENT, 'modelle', 'figuren', h + '.glb')), namen = new Set(j.nodes.map(n => n.name));
    for (const n of ['Hips', 'Spine', 'Spine2', 'Neck', 'Head', 'LeftShoulder', 'LeftArm', 'LeftForeArm', 'LeftHand', 'RightShoulder', 'RightArm', 'RightForeArm', 'RightHand', 'LeftUpLeg', 'LeftLeg', 'LeftFoot', 'RightUpLeg', 'RightLeg', 'RightFoot', 'LeftHandIndex1', 'RightHandIndex1', 'LeftHandThumb1', 'RightHandThumb1']) assert.ok(namen.has(n), `${h}: Knochen ${n}`);
    const clips = new Set(j.animations.map(a => a.name)); for (const c of ['Idle', 'Idle_Gun', 'Walk', 'Run', 'Walk_Gun', 'Run_Gun', 'Punch', 'HitReact', 'Death', 'Duck']) assert.ok(clips.has(c), `${h}: Clip ${c}`);
    const tris = j.meshes.flatMap(m => m.primitives).reduce((s, p) => s + j.accessors[p.indices].count / 3, 0);
    assert.ok(tris <= 20000, `${h}: ${tris} Dreiecke`); assert.ok(bytes < 1024 * 1024, `${h}: ${bytes} Bytes`);
    assert.ok(j.scenes[0].extras?.zombi3d?.hand, h + ': Handlage im GLB');
  }
});

test('Heldinnen: Hand-Haltepunkte, Waffengröße ≈ 1, Lauftempo, Credits mit Urheber und Lizenz', () => {
  const sockets = json('handsockets.json'), lage = json('waffenlage.json'), tempo = json('clip_tempo.json'), credits = fs.readFileSync(path.join(hier, '..', 'CREDITS.md'), 'utf8');
  for (const h of HELDEN_HELDINNEN) {
    for (const S of ['R', 'L']) { const e = sockets.helden[h]?.[S]; assert.ok(e && e.pos.length === 3 && e.quat.length === 4, `${h}: Haltepunkt ${S}`); }
    for (const w of ['pistole', 'gewehr', 'schrot']) { const s = lage.groesse?.[h]?.[w] ?? 1; assert.ok(s >= 0.7 && s < 1.3, `${h}/${w}: Waffengröße ${s}`); }
    assert.ok(tempo[h]?.Walk > 0.7 && tempo[h].Walk < 1.3 && tempo[h].Run > 4 && tempo[h].Run < 6.5, `${h}: Lauftempo gemessen`);
    assert.ok(credits.includes('`' + h + '`'), h + ' in CREDITS.md');
  }
  for (const u of ['Loves_Art', 'ukrwebprom']) assert.ok(credits.includes(u), 'Urheber ' + u);
});

test('Heldinnen: Mixamo-Clips assets/anim/<held>.glb (nur lokal vorhanden, nicht im Repo)', { skip: !fs.existsSync(path.join(hier, '..', '..', 'assets', 'anim', 'jana.glb')) }, () => {
  for (const h of HELDEN_HELDINNEN) { const { j } = glb(path.join(hier, '..', '..', 'assets', 'anim', h + '.glb')); const clips = new Set(j.animations.map(a => a.name)); for (const c of ['P_Idle', 'P_Run', 'G_Aim', 'G_Run_F']) assert.ok(clips.has(c), `${h}: ${c}`); }
});

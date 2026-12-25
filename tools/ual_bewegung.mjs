// Vier Gesten aus der Universal Animation Library 1 und 2 (Quaternius, CC0) für client/geste.mjs: je Bild die Weltdrehung jedes Knochens gegenüber der Ruhepose
// und die Hüfte in Hüfthöhen (gleiches Prinzip wie tools/cmu_bewegung.mjs). Aufruf: node tools/ual_bewegung.mjs [Ordner mit den quaternius-Bibliotheken]
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

import * as THREE from '../zombi3d/client/lib/three.module.js';
import { ZUORDNUNG } from './echt/retarget.mjs';

const { NodeIO } = await import('@gltf-transform/core'), { ALL_EXTENSIONS } = await import('@gltf-transform/extensions');
const WURZEL = path.join(path.dirname(fileURLToPath(import.meta.url)), '..');
const ORDNER = process.argv[2] ?? path.join(WURZEL, '../zombi3d-quellen/quaternius');
const UAL = n => path.join(ORDNER, n === 1 ? 'Universal_Animation_Library/Universal Animation Library[Standard]/Unreal-Godot/UAL1_Standard.glb' : 'Universal_Animation_Library_2/Universal Animation Library 2[Standard]/Unreal-Godot/UAL2_Standard.glb');
const CLIPS = { werfen: [2, 'OverhandThrow'], umgeworfen: [2, 'Hit_Knockback'], knien: [1, 'Fixing_Kneeling'], klettern: [2, 'ClimbUp_1m'] }, FPS = 30;
// 25.12. Alltag der Zivilisten (client/alltag.mjs): eigene Datei, 15 Bilder je s reichen (der Client blendet dazwischen)
const ALLTAG = { sitzen: [1, 'Sitting_Idle_Loop'], sitzreden: [1, 'Sitting_Talking_Loop'], reden: [1, 'Idle_Talking_Loop'], zuhoeren: [2, 'Idle_FoldArms_Loop'], nein: [2, 'Idle_No_Loop'], ja: [2, 'Yes'],
  telefonieren: [2, 'Idle_TalkingPhone_Loop'], tragen: [2, 'Walk_Carry_Loop'], ernten: [2, 'Farm_Harvest'], giessen: [2, 'Farm_Watering'] }, FPS_ALLTAG = 15;
// nur diese Knochen werden auf die Richtung der Quelle gedreht (wie HELDEN_OHNE_ANGLEICHUNG in figur_bauen: Rumpf, Schultern, Kopf, Füße bekommen nur die Drehbewegung)
const KIND = { Neck: 'Head', LeftArm: 'LeftForeArm', LeftForeArm: 'LeftHand', RightArm: 'RightForeArm', RightForeArm: 'RightHand', LeftUpLeg: 'LeftLeg', LeftLeg: 'LeftFoot', RightUpLeg: 'RightLeg', RightLeg: 'RightFoot', LeftHand: 'middle_01_l', RightHand: 'middle_01_r' };

const lese = async n => (await new NodeIO().registerExtensions(ALL_EXTENSIONS).read(UAL(n))).getRoot();
let root, knoten, eltern, q0, H;
const namen = Object.keys(ZUORDNUNG), richtung = {};
function oeffnen(r) {
  root = r;
  knoten = new Map(root.listNodes().map(n => [n.getName(), n]));
  eltern = new Map(); for (const n of root.listNodes()) for (const c of n.listChildren()) eltern.set(c, n);
  q0 = new Map(namen.map(n => [n, welt(knoten.get(ZUORDNUNG[n]), ruhe)])); H = q0.get('Hips').p.y;
}
function welt(n, lage) {   // Weltlage eines Knotens; lage(n) → { t, r } (animiert oder Ruhe)
  const kette = []; for (let k = n; k; k = eltern.get(k)) kette.unshift(k);
  const p = new THREE.Vector3(), q = new THREE.Quaternion(); let s = 1;
  for (const k of kette) { const l = lage(k); p.add(l.t.clone().multiplyScalar(s).applyQuaternion(q)); q.multiply(l.r); s *= k.getScale()[0]; }
  return { p, q };
}
const ruhe = n => ({ t: new THREE.Vector3(...n.getTranslation()), r: new THREE.Quaternion(...n.getRotation()) });
const biblio = { 1: await lese(1), 2: await lese(2) };
oeffnen(biblio[2]);
for (const [n, kind] of Object.entries(KIND)) richtung[n] = welt(knoten.get(ZUORDNUNG[kind] ?? kind), ruhe).p.sub(q0.get(n).p).normalize().toArray().map(v => +v.toFixed(5));
function uebertrage(liste, FPS) {
  const clips = {};
  for (const [name, [lib, qn]] of Object.entries(liste)) {
  oeffnen(biblio[lib]);
  const a = root.listAnimations().find(c => c.getName() === qn), spuren = new Map(); let dauer = 0;
  for (const ch of a.listChannels()) { const s = ch.getSampler(), z = s.getInput().getArray(); dauer = Math.max(dauer, z[z.length - 1]); const k = ch.getTargetNode(); (spuren.get(k) ?? spuren.set(k, {}).get(k))[ch.getTargetPath()] = { z, w: s.getOutput() }; }
  const wert = (spur, t) => { const { z, w } = spur; let i = 0; while (i < z.length - 2 && z[i + 1] <= t) i++; const u = z.length > 1 ? Math.min(1, Math.max(0, (t - z[i]) / (z[i + 1] - z[i] || 1))) : 0; return [w.getElement(i, []), w.getElement(Math.min(i + 1, z.length - 1), []), u]; };
  const lage = t => n => { const l = ruhe(n), s = spuren.get(n); if (s?.rotation) { const [x, y, u] = wert(s.rotation, t); l.r.fromArray(x).slerp(new THREE.Quaternion().fromArray(y), u); } if (s?.translation) { const [x, y, u] = wert(s.translation, t); l.t.fromArray(x).lerp(new THREE.Vector3().fromArray(y), u); } return l; };
  const bilder = Math.round(dauer * FPS) + 1, q = [], h = [], hand = [];
  for (let f = 0; f < bilder; f++) {
    const t = Math.min(dauer, f / FPS), L = lage(t);
    for (const n of namen) { const d = welt(knoten.get(ZUORDNUNG[n]), L).q.multiply(q0.get(n).q.clone().invert()); q.push(...d.toArray().map(v => Math.round(v * 1e4))); }
    const p = welt(knoten.get('pelvis'), L).p; h.push(Math.round((p.x - q0.get('Hips').p.x) / H * 1e4), Math.round(p.y / H * 1e4), Math.round((p.z - q0.get('Hips').p.z) / H * 1e4));
    hand.push(welt(knoten.get('hand_r'), L).p);
  }
  clips[name] = { bilder, fps: FPS, dauer: +dauer.toFixed(3), q, h };
  if (name === 'werfen') {   // Abwurf = schnellste Vorwärtsbewegung der rechten Hand
    let bi = 1; for (let i = 1; i < hand.length; i++) if (hand[i].z - hand[i - 1].z > hand[bi].z - hand[bi - 1].z) bi = i;
    clips[name].abwurf = +((bi + 0.5) / FPS).toFixed(3);
  }
  console.log(name, qn, dauer.toFixed(2) + ' s', clips[name].abwurf ?? '');
}
  return clips;
}
const schreiben = (datei, daten) => { const aus = path.join(WURZEL, 'zombi3d/client/daten', datei); fs.writeFileSync(aus, JSON.stringify({ quelle: 'Universal Animation Library 1 und 2, Quaternius, CC0', knochen: namen, richtung, clips: daten })); console.log(aus, (fs.statSync(aus).size / 1024).toFixed(0) + ' kB'); };
schreiben('bewegung_ual.json', uebertrage(CLIPS, FPS));
schreiben('bewegung_alltag.json', uebertrage(ALLTAG, FPS_ALLTAG));

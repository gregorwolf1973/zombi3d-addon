// 0.97 Hinlegen und Aufstehen aus echten Bewegungsaufnahmen (CMU Graphics Lab Motion Capture Database, mocap.cs.cmu.edu, „free for all uses“).
// Liest ASF/AMC (tools/cmu_lesen.mjs) und schreibt skelettunabhängige Bewegungsdaten nach zombi3d/client/daten/bewegung_lage.json; das Spiel überträgt sie beim
// ersten Gebrauch auf das Skelett jeder Figur (client/lagewechsel.mjs: Welt-Delta mit Ruhepose-Angleichung wie tools/echt/retarget.mjs, Hüfte über die Hüfthöhe skaliert, Boden halten).
//   aufstehen: CMU 139_17 (Aufstehen aus der Bauchlage über Vierfuß und Hocke, 6,0 s): ruhige Bauchlage am Anfang abgeschnitten, auf AUF.dauer s beschleunigt.
//   hinlegen:  CMU 77_16 (= 139_16, „laying down, getting up“; die Aufnahme enthält nur das Aufstehen aus der Bauchlage) rückwärts abgespielt: Stand → Hocke → Vierfuß → Bauchlage.
// Je Bild und Knochen (Mixamo-Namen) steht die Weltdrehung gegenüber der Ruhepose (T-Pose, Blick +Z) als Quaternion ×10⁴, dazu die Hüfte in Hüfthöhen und (hand, 0–100) wie sehr die linke Hand aufliegt.
// Wurzel: Die Figur bleibt an Ort und Stelle – in der Bauchlage liegt die Hüfte am Spielerort (wie client/lagepose.mjs), im Stand ebenso; die Blickrichtung im Stand
// ist die Richtung Hüfte → Brust in der Bauchlage (beides +Z). Die Verschiebung dazwischen wird über die Bewegung verteilt.
// 0.99.150 Paket E (Gregor 11.12.: „Hüfte gleitet beim Aufstehen ~0,5 m“): Beim Aufstehen steht man rund 0,55 Hüfthöhen hinter der Stelle, an der die Hüfte lag (über den
// Füßen); verteilt glitt der ganze Körper samt Füßen um diese Strecke. Jetzt (wurzel: 'ende') bezieht sich die Hüfte auf den Standort am Ende – Füße und Knie bleiben, wo
// sie aufgesetzt werden; die Verteilung steht getrennt in g (je Bild x, z in Hüfthöhen ×10⁴). Wer den Standort beim Aufstehen nicht verschiebt (Spielfiguren), zählt g dazu
// (wie bisher), Soldaten rückt der Server um aufstehRueck zurück (gemeinsam/lagezeiten.mjs, server/gegner_ki.mjs), client/lagewechsel.mjs gleicht den Rest aus.
// 0.99.150 Gregor 11.12. (Spielfiguren, Aufstehen und Hinlegen): auch das Hinlegen mit fester Wurzel (Standort am Anfang = Ende der rückwärts gespielten Aufnahme) und g.
// Die Spielfiguren zeichnen weiter h + g, verschieben aber ihren Standort um g(Anfang) − g (gemeinsam/bewegung.mjs, LAGE_GLEIT in gemeinsam/lagezeiten.mjs) –
// beides hebt sich auf, die Füße bleiben am Platz.
// Aufruf: node tools/cmu_bewegung.mjs [quellordner]   (Standard ~/code/zombi3d-quellen/bewegungen/cmu)
import fs from 'node:fs';
import path from 'node:path';
import os from 'node:os';
import { fileURLToPath } from 'node:url';
import * as THREE from '../zombi3d/client/lib/three.module.js';
import { asfLesen, amcLesen, vorwaerts } from './cmu_lesen.mjs';

const hier = path.dirname(fileURLToPath(import.meta.url));
const QUELLE = process.argv[2] || path.join(os.homedir(), 'code/zombi3d-quellen/bewegungen/cmu');
const ZIEL = path.join(hier, '..', 'zombi3d', 'client', 'daten', 'bewegung_lage.json');
const FPS_QUELLE = 120, FPS = 30;
// Mixamo-Knochen ← CMU-Segment (Weltdrehung); Unterarm aus dem Handgelenk-Segment (trägt die Drehung um die Armachse, Richtung wie der Unterarm)
export const KNOCHEN = ['Hips', 'Spine', 'Spine1', 'Spine2', 'Neck', 'Head', 'LeftShoulder', 'LeftArm', 'LeftForeArm', 'LeftHand', 'RightShoulder', 'RightArm', 'RightForeArm', 'RightHand',
  'LeftUpLeg', 'LeftLeg', 'LeftFoot', 'LeftToeBase', 'RightUpLeg', 'RightLeg', 'RightFoot', 'RightToeBase'];
const QUELLE_VON = { Hips: 'root', Spine: 'lowerback', Spine1: 'upperback', Spine2: 'thorax', Neck: 'lowerneck', Head: 'head',
  LeftShoulder: 'lclavicle', LeftArm: 'lhumerus', LeftForeArm: 'lwrist', LeftHand: 'lhand', RightShoulder: 'rclavicle', RightArm: 'rhumerus', RightForeArm: 'rwrist', RightHand: 'rhand',
  LeftUpLeg: 'lfemur', LeftLeg: 'ltibia', LeftFoot: 'lfoot', LeftToeBase: 'ltoes', RightUpLeg: 'rfemur', RightLeg: 'rtibia', RightFoot: 'rfoot', RightToeBase: 'rtoes' };
// Richtung Knochen → Kind in der Ruhepose der Quelle (für die Angleichung); Kopf, Füße und Zehen ohne Angleichung (wie retarget.mjs FLACHE_FUESSE)
const RICHTUNG_AUS = { Hips: ['lowerback'], Spine: ['lowerback'], Spine1: ['upperback'], Spine2: ['thorax'], Neck: ['lowerneck', 'upperneck'],
  LeftShoulder: ['lclavicle'], LeftArm: ['lhumerus'], LeftForeArm: ['lradius'], LeftHand: ['lhand'], RightShoulder: ['rclavicle'], RightArm: ['rhumerus'], RightForeArm: ['rradius'], RightHand: ['rhand'],
  LeftUpLeg: ['lfemur'], LeftLeg: ['ltibia'], RightUpLeg: ['rfemur'], RightLeg: ['rtibia'] };
// Zuschnitt (s in der Aufnahme) und Dauer im Spiel
const AUF = { datei: '139_17', von: 0.85, bis: 5.6, dauer: 2.7, wurzel: 'ende' }, AB = { datei: '139_16', von: 0.85, bis: 4.15, dauer: 1.8, rueckwaerts: true, wurzel: 'ende' };   // 77_16.amc ist bytegleich mit 139_16.amc

const gier = v => Math.atan2(v.x, v.z);
const winkel = a => Math.atan2(Math.sin(a), Math.cos(a));
const glatt = u => u * u * (3 - 2 * u);

function take(asf, p) {
  const amc = amcLesen(path.join(QUELLE, p.datei + '.amc'));
  const a = Math.round(p.von * FPS_QUELLE), b = Math.min(amc.length - 1, Math.round(p.bis * FPS_QUELLE));
  const fk = i => vorwaerts(asf, amc[Math.max(a, Math.min(b, i))]);
  const anfang = fk(a), ende = fk(b);
  // Blickrichtung im Stand (Hüfte nach vorn), Richtung Hüfte → Brust in der Bauchlage (auf den Boden gelegt)
  const vorn = q => new THREE.Vector3(0, 0, 1).applyQuaternion(q);
  const gierEnde = gier(vorn(ende.get('root').q)), gierAnfang = gier(anfang.get('thorax').e.clone().sub(anfang.get('root').a));
  const hEnde = ende.get('root').a.y, boden = 0;   // Boden der Aufnahme: y = 0 (Knöchel im Stand 8 cm darüber)
  const hA = anfang.get('root').a, hE = ende.get('root').a;
  const n = Math.round(p.dauer * FPS) + 1, q = [], h = [], hand = [], g = [];
  for (let i = 0; i < n; i++) {
    const u = i / (n - 1), t = a + (b - a) * u, i0 = Math.floor(t), f = t - i0;
    const A = fk(i0), B = fk(i0 + 1), s = glatt(u);
    const dreh = winkel(gierAnfang + winkel(gierEnde - gierAnfang) * s), qy = new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), -dreh);
    for (const k of KNOCHEN) {
      const n2 = QUELLE_VON[k], w = A.get(n2).q.clone().slerp(B.get(n2).q, f);
      w.premultiply(qy).normalize();
      q.push(...w.toArray().map(x => Math.round(x * 1e4)));
    }
    // Hüfte: von der Lage zwischen Anfangs- und Endort (gleitend) aus, um die Gier gedreht, in Hüfthöhen
    const r = A.get('root').a.clone().lerp(B.get('root').a, f), gleit = hA.clone().lerp(hE, s), bezug = p.wurzel === 'ende' ? hE : gleit;
    const d = new THREE.Vector3(r.x - bezug.x, 0, r.z - bezug.z).applyQuaternion(qy);
    h.push(Math.round(d.x / hEnde * 1e4), Math.round((r.y - boden) / hEnde * 1e4), Math.round(d.z / hEnde * 1e4));
    if (p.wurzel === 'ende') { const v = new THREE.Vector3(bezug.x - gleit.x, 0, bezug.z - gleit.z).applyQuaternion(qy); g.push(Math.round(v.x / hEnde * 1e4), Math.round(v.z / hEnde * 1e4)); }   // so viel hätte der gleitende Bezug ausgemacht
    // linke Hand am Boden (0…1): Handgelenk unter 6 cm voll, über 14 cm nicht – das Spiel setzt die Hand dann per IK auf den Boden der Figur
    const hy = A.get('lwrist').e.y * (1 - f) + B.get('lwrist').e.y * f;
    hand.push(Math.round(Math.min(1, Math.max(0, (0.14 - (hy - boden)) / 0.08)) * 100));
  }
  if (p.rueckwaerts) { const umk = (arr, m) => { const aus = []; for (let i = arr.length / m - 1; i >= 0; i--) aus.push(...arr.slice(i * m, i * m + m)); return aus; }; return { q: umk(q, KNOCHEN.length * 4), h: umk(h, 3), hand: umk(hand, 1), n, quelle: p, ...(g.length ? { g: umk(g, 2) } : {}) }; }
  return { q, h, hand, n, quelle: p, ...(g.length ? { g } : {}) };
}

export function bauen() {
  const asf = asfLesen(path.join(QUELLE, '139.asf'));
  const richtung = {};
  for (const [k, teile] of Object.entries(RICHTUNG_AUS)) {
    const v = new THREE.Vector3(); for (const t of teile) { const b = asf.knochen.get(t); v.addScaledVector(b.richtung, b.laenge); }
    richtung[k] = v.normalize().toArray().map(x => +x.toFixed(4));
  }
  const clip = (name, p) => { const r = take(asf, p); return { fps: FPS, dauer: p.dauer, bilder: r.n, quelle: `CMU ${p.datei} ${p.von}–${p.bis} s${p.rueckwaerts ? ', rückwärts' : ''}`, q: r.q, h: r.h, hand: r.hand, ...(r.g ? { wurzel: 'ende', g: r.g } : {}) }; };
  return {
    quelle: 'CMU Graphics Lab Motion Capture Database, mocap.cs.cmu.edu (free for all uses; database created with funding from NSF EIA-0196217). Aufstehen: 139_17, Hinlegen: 77_16 (= 139_16) rückwärts.',
    knochen: KNOCHEN, richtung,
    clips: { aufstehen: clip('aufstehen', AUF), hinlegen: clip('hinlegen', AB) },
  };
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const d = bauen(), text = JSON.stringify(d);
  fs.writeFileSync(ZIEL, text);
  console.log(ZIEL, (text.length / 1024).toFixed(1) + ' KB', Object.entries(d.clips).map(([k, c]) => `${k} ${c.dauer} s ${c.bilder} Bilder`).join(', '));
}

// Menschen der Stadt (0.34.0): Microsoft Rocketbox Avatar Library (MIT, https://github.com/microsoft/Microsoft-Rocketbox) → je Figur eine kompakte GLB:
// EIN Material mit Sammeltextur (1024²: Kopf, Körper, Haare; im Alpha des Körperfelds steckt die Maske des Oberteils), zwei Netze „nah“ (rund 7 000–10 000 Dreiecke)
// und „fern“ (rund 2 500) am selben 22-Knochen-Skelett (Mixamo-Namen), Bewegungen aus der Quaternius Universal Animation Library (CC0) per Retargeting.
// Quellen (nur lokal, nie ins Repo): ~/code/zombi3d-quellen/zivilisten/<Ordner>/{<Ordner>.fbx, *_body_color.tga, *_head_color.tga, *_opacity_color.tga}
// Braucht three samt examples/jsm (FBXLoader): Link tools/echt/node_modules/three (siehe tools/echt/LIESMICH.txt).
// Aufruf: node tools/menschen_bauen.mjs [name,name,…|alle] [ausgabeordner] [--maske <bilderordner>]
import fs from 'node:fs';
import path from 'node:path';
import os from 'node:os';
import { fileURLToPath, pathToFileURL } from 'node:url';
import sharp from 'sharp';
import { Document, NodeIO } from '@gltf-transform/core';
import { ALL_EXTENSIONS, EXTTextureWebP } from '@gltf-transform/extensions';
import { prune, dedup, resample, meshopt } from '@gltf-transform/functions';
import { MeshoptEncoder, MeshoptDecoder, MeshoptSimplifier } from 'meshoptimizer';
import * as THREE from './echt/node_modules/three/build/three.module.js';
import { skelett, umsetzen, fk, ruhe, FLACHE_FUESSE } from './echt/retarget.mjs';
import { lockereHand } from './echt/lockere_hand.mjs';
import { tgaLesen } from './echt/tga.mjs';

const HIER = path.dirname(fileURLToPath(import.meta.url)), QUELLEN = path.join(os.homedir(), 'code/zombi3d-quellen');
const AVATARE = path.join(QUELLEN, 'zivilisten'), FBXLIB = path.join(QUELLEN, 'fbxlib/node_modules/three/examples/jsm/loaders/FBXLoader.js');
const UAL = n => path.join(QUELLEN, `quaternius/Universal_Animation_Library${n === 2 ? '_2' : ''}/Universal Animation Library${n === 2 ? ' 2' : ''}[Standard]/Unreal-Godot/UAL${n}_Standard.glb`);

// ---- Figuren: ordner = Avatar im Rocketbox-Repo. Die Maske des Oberteils (für die Farbvarianten) steht je Figur in menschen_masken.json, alles in Bildpunkten des Körperfelds (512²):
// felder = Flächen des Kleidungsstücks in der Texturlage (Rechteck x0,y0,x1,y1 oder Vieleck x,y,…), darin nur Dreiecke an Rumpf und Armen (tief: auch Hüfte/Oberschenkel, für Säume; hand: auch Dreiecke an der Hand, für Bündchen);
// farben = nur Stellen, die diesen Beispielstellen ähneln (tol); aus = nie, was diesen Beispielstellen ähnelt (Haut, Hemd darunter, Zierstreifen; ausTol); hell = Gewicht der Helligkeit im Farbabstand
export const FIGUREN = [
  { name: 'mann_polo', ordner: 'Male_Adult_01' },
  { name: 'mann_sakko', ordner: 'Male_Adult_03' },
  { name: 'mann_weste', ordner: 'Male_Adult_05' },
  { name: 'mann_shirt', ordner: 'Male_Adult_06' },
  { name: 'mann_jeansjacke', ordner: 'Male_Adult_12' },
  { name: 'mann_pullunder', ordner: 'Male_Adult_13' },
  { name: 'frau_bluse', ordner: 'Female_Adult_01' },
  { name: 'frau_pulli', ordner: 'Female_Adult_02' },
  { name: 'frau_lederjacke', ordner: 'Female_Adult_04' },
  { name: 'frau_strickjacke', ordner: 'Female_Adult_09' },
  { name: 'frau_kapuze', ordner: 'Female_Adult_12' },
  { name: 'frau_cardigan', ordner: 'Female_Adult_14' },
  // 0.48.0: Bundeswehr in Flecktarn (Rocketbox Military_*, Texturen *_flecktarn.png aus tools/soldaten_flecktarn.mjs) – nur als Zombies (gemeinsam/menschen.mjs `soldat`), ohne Farbvarianten
  { name: 'soldat_m5', ordner: 'Military_Male_05', quelle: 'berufe' },
  { name: 'soldat_m6', ordner: 'Military_Male_06', quelle: 'berufe' },
  // 25.12. Gregor: Nr. 34 und 48 der Auswahl, nur in Kertsch (gemeinsam/menschen.mjs `nur`)
  { name: 'mann_jackett', ordner: 'Male_Adult_07' },
  { name: 'frau_strickkleid', ordner: 'Female_Adult_11' },
];
const MASKEN = JSON.parse(fs.readFileSync(path.join(HIER, 'menschen_masken.json'), 'utf8'));

// ---- Skelett: Biped „Bip01“ → kanonische Mixamo-Namen; Reihenfolge = Gelenke der GLB, [Name, Elternknochen]. Becken trägt die Oberschenkel (im Biped hängen sie am ersten
// Wirbel), die Schlüsselbeine hängen an der Brust (im Biped am Hals) – sonst zöge die Wirbel- bzw. Halsdrehung der Bewegungen Hüften und Schultern mit.
const KNOCHEN = [['Hips', null], ['Spine', 'Hips'], ['Spine1', 'Spine'], ['Spine2', 'Spine1'], ['Neck', 'Spine2'], ['Head', 'Neck'],
  ...['Left', 'Right'].flatMap(S => [[S + 'Shoulder', 'Spine2'], [S + 'Arm', S + 'Shoulder'], [S + 'ForeArm', S + 'Arm'], [S + 'Hand', S + 'ForeArm']]),
  ...['Left', 'Right'].flatMap(S => [[S + 'UpLeg', 'Hips'], [S + 'Leg', S + 'UpLeg'], [S + 'Foot', S + 'Leg'], [S + 'ToeBase', S + 'Foot']])];
const NR = new Map(KNOCHEN.map(([n], i) => [n, i]));
const FINGER = ['Thumb', 'Index', 'Middle', 'Ring', 'Pinky'];
const BIP = { Pelvis: 'Hips', Spine: 'Spine', Spine1: 'Spine1', Spine2: 'Spine2', Neck: 'Neck', Head: 'Head',
  ...Object.fromEntries(['L', 'R'].flatMap(s => { const S = s === 'L' ? 'Left' : 'Right'; return [
    [`${s}_Clavicle`, S + 'Shoulder'], [`${s}_UpperArm`, S + 'Arm'], [`${s}_Forearm`, S + 'ForeArm'], [`${s}_Hand`, S + 'Hand'],
    [`${s}_Thigh`, S + 'UpLeg'], [`${s}_Calf`, S + 'Leg'], [`${s}_Foot`, S + 'Foot'], [`${s}_Toe0`, S + 'ToeBase'],
    ...FINGER.flatMap((f, i) => ['', '1', '2'].map((g, j) => [`${s}_Finger${i}${g}`, `${S}Hand${f}${j + 1}`]))]; })) };

// Bewegungen: [Name in der GLB, Bibliothek, UAL-Clip, Bodenkontakt ('fuss': Sohlen über die Dauer auf den Boden, fester Versatz | 'koerper': tiefster Punkt je Bild), aufrichten]
// stehen … liegen: Menschen; Idle, Walk, Idle_Attack: dazu für verwandelte Menschen (Rennen, Treffer und Tod nutzen rennen, getroffen und liegen).
const CLIPS = [
  ['stehen', 1, 'Idle_Loop', 'fuss', true], ['gehen', 1, 'Walk_Loop', 'fuss', true], ['rennen', 1, 'Jog_Fwd_Loop', 'fuss'],
  ['getroffen', 1, 'Hit_Chest', 'fuss'], ['liegen', 1, 'Death01', 'koerper'],
  ['Idle', 2, 'Zombie_Idle_Loop', 'fuss'], ['Walk', 2, 'Zombie_Walk_Fwd_Loop', 'fuss'], ['Idle_Attack', 2, 'Zombie_Scratch', 'fuss'],
];
const OHNE_ANGLEICHUNG = ['LeftShoulder', 'RightShoulder', 'Hips', 'Spine', 'Spine1', 'Spine2', ...FLACHE_FUESSE];   // wie bei den Helden (figur_bauen.mjs)
const AUFRECHT = { Spine1: 3, Spine2: 8, Neck: 8, Head: 12 };
// Stehen: Der UAL-Steh-Clip steht breitbeinig mit abgespreizten Armen (Kampfhaltung). Für Menschen auf der Straße werden Beine und Arme in der Frontalebene näher an den Körper geholt
// (Winkel Hüfte → Knöchel bzw. Schulter → Hand gegen die Senkrechte, in Grad).
const ENG = { bein: 3.5, arm: 10 };
const FELD = 512, ALPHA_SCHNITT = 0.45, MASKE_HUB = 89;   // Oberteil-Maske: Alpha 255 − Maske · 89 (bleibt deutlich über dem Alpha-Schnitt)
const FERN_KOPF = 1100, FERN_KOERPER = 1600, FERN_HAAR = 600;   // Zieldreiecke der Fernstufe
const FLUG_WEG = 0.55;
const WIPPEN = { rennen: 0.55, gehen: 0.85, Walk: 0.85 };   // senkrechtes Hüft-Wippen der UAL-Clips dämpfen (wie bei den Helden, client/figur.mjs)

let FBXLoader;
async function fbxLesen(datei) {
  if (!FBXLoader) { globalThis.window ??= { URL: { createObjectURL: () => '', revokeObjectURL() {} } }; globalThis.self ??= globalThis.window;
    globalThis.document ??= { createElementNS: () => ({ addEventListener() {}, removeEventListener() {}, set src(v) {}, style: {} }) };
    FBXLoader = (await import(pathToFileURL(FBXLIB))).FBXLoader; }
  const b = fs.readFileSync(datei), warn = console.warn; console.warn = (...a) => { if (!String(a[0]).includes('TGA loader')) warn(...a); };
  try { return new FBXLoader().parse(b.buffer.slice(b.byteOffset, b.byteOffset + b.byteLength), ''); } finally { console.warn = warn; }
}

// ---- Netz und Skelett aus der FBX (Meter, Y oben, Blick +Z, Füße bei 0, Becken bei x = z = 0), Hände gelockert, Finger- und Gesichtsknochen eingerechnet
export function netzLesen(obj) {
  obj.updateMatrixWorld(true);
  let netz = null; obj.traverse(o => { if (o.isSkinnedMesh) { if (netz) throw new Error('mehrere Netze'); netz = o; } });
  const knochen = netz.skeleton.bones, kurz = n => n.replace(/^Bip01_?/, ''), kanon = b => BIP[kurz(b.name)] ?? 'x_' + kurz(b.name);
  // alle Knochen (für die Handhaltung), Weltlagen in Metern
  const alle = []; obj.traverse(o => { if (o.isBone) alle.push(o); });
  const nach = new Map(alle.map((b, i) => [kanon(b), i]));
  const welt = alle.map(b => { const t = new THREE.Vector3(), r = new THREE.Quaternion(); b.matrixWorld.decompose(t, r, new THREE.Vector3()); return { t: t.multiplyScalar(0.01), r }; });
  const sk = { nach, liste: alle.map((b, i) => { const p = b.parent?.isBone ? alle.indexOf(b.parent) : -1, pi = p >= 0 ? welt[p].r.clone().invert() : null;
    return { name: kanon(b), eltern: p, r: p >= 0 ? pi.clone().multiply(welt[i].r) : welt[i].r.clone(), t: p >= 0 ? welt[i].t.clone().sub(welt[p].t).applyQuaternion(pi) : welt[i].t.clone() }; }) };
  if (sk.liste.some((b, i) => b.eltern > i)) throw new Error('Knochenreihenfolge');
  for (const [n] of KNOCHEN) if (!nach.has(n)) throw new Error('Knochen fehlt: ' + n);
  // Handhaltung: neue Fingerdrehungen → Differenzmatrix je Knochen
  const krumm = lockereHand(sk, 0.7), lok = ruhe(sk); for (const [n, q] of krumm) lok[nach.get(n)].r = q.clone();
  const w0 = fk(sk, ruhe(sk)), w1 = fk(sk, lok), eins = new THREE.Vector3(1, 1, 1);
  const diff = alle.map((_, i) => new THREE.Matrix4().compose(w1[i].t, w1[i].r, eins).multiply(new THREE.Matrix4().compose(w0[i].t, w0[i].r, eins).invert()));
  // Zielgelenk je Quellknochen: selbst, Finger → Hand, sonst der nächste bekannte Elternknochen (Gesicht → Kopf)
  const ziel = alle.map(b => { for (let o = b; o?.isBone; o = o.parent) { const n = kanon(o); if (NR.has(n)) return NR.get(n); } return NR.get('Hips'); });
  const g = netz.geometry, P = g.attributes.position, U = g.attributes.uv, SI = g.attributes.skinIndex, SW = g.attributes.skinWeight, N = g.attributes.normal;
  const quelle = knochen.map(b => alle.indexOf(b));
  const anzahl = P.count, pos = new Float32Array(anzahl * 3), nor = new Float32Array(anzahl * 3), uv = new Float32Array(anzahl * 2), gelenke = new Uint8Array(anzahl * 4), gew = new Float32Array(anzahl * 4);
  const v = new THREE.Vector3(), a = new THREE.Vector3(), b = new THREE.Vector3(), summe = new THREE.Vector3(), nsumme = new THREE.Vector3(), nm = new THREE.Matrix3();
  for (let i = 0; i < anzahl; i++) {
    a.fromBufferAttribute(P, i); b.fromBufferAttribute(N, i).add(a);
    netz.applyBoneTransform(i, a); netz.applyBoneTransform(i, b); a.applyMatrix4(netz.matrixWorld).multiplyScalar(0.01); b.applyMatrix4(netz.matrixWorld).multiplyScalar(0.01);
    const n = b.sub(a).normalize(), je = new Map(); summe.set(0, 0, 0); nsumme.set(0, 0, 0); let ges = 0;
    for (let k = 0; k < 4; k++) { const wk = SW.getComponent(i, k); if (!(wk > 0)) continue; const q = quelle[SI.getComponent(i, k)];
      summe.addScaledVector(v.copy(a).applyMatrix4(diff[q]), wk); nsumme.addScaledVector(v.copy(n).applyMatrix3(nm.setFromMatrix4(diff[q])), wk); ges += wk; je.set(ziel[q], (je.get(ziel[q]) ?? 0) + wk); }
    summe.divideScalar(ges); nsumme.normalize(); pos.set([summe.x, summe.y, summe.z], i * 3); nor.set([nsumme.x, nsumme.y, nsumme.z], i * 3);
    uv.set([Math.min(1, Math.max(0, U.getX(i))), Math.min(1, Math.max(0, 1 - U.getY(i)))], i * 2);
    const vier = [...je].sort((x, y) => y[1] - x[1]).slice(0, 4), s = vier.reduce((x, e) => x + e[1], 0);
    vier.forEach(([j, wk], k) => { gelenke[i * 4 + k] = j; gew[i * 4 + k] = wk / s; });
  }
  // Boden und Mitte
  let ymin = Infinity, ymax = -Infinity; for (let i = 1; i < pos.length; i += 3) { ymin = Math.min(ymin, pos[i]); ymax = Math.max(ymax, pos[i]); }
  const mitte = welt[nach.get('Hips')].t, versatz = new THREE.Vector3(-mitte.x, -ymin, -mitte.z);
  for (let i = 0; i < anzahl; i++) { pos[i * 3] += versatz.x; pos[i * 3 + 1] += versatz.y; pos[i * 3 + 2] += versatz.z; }
  const lage = n => ({ t: w1[nach.get(n)].t.clone().add(versatz), r: w1[nach.get(n)].r.clone() });
  const knochenWelt = KNOCHEN.map(([n]) => lage(n));
  // Hilfsknochen nur fürs Retargeting (Richtung der Hand)
  const hilfe = ['Left', 'Right'].map(S => ({ name: S + 'HandMiddle1', eltern: S + 'Hand', ...lage(S + 'HandMiddle1') }));
  // Dreiecke je Material
  const mats = [].concat(netz.material).map(m => /body/i.test(m.name) ? 'body' : /head/i.test(m.name) ? 'head' : /opacity/i.test(m.name) ? 'opacity' : null);
  if (mats.includes(null)) throw new Error('unbekanntes Material');
  const tris = { body: [], head: [], opacity: [] }, gruppen = g.groups.length ? g.groups : [{ start: 0, count: anzahl, materialIndex: 0 }];
  for (const q of gruppen) for (let i = q.start; i < q.start + q.count; i++) tris[mats[q.materialIndex]].push(g.index ? g.index.getX(i) : i);
  return { pos, nor, uv, gelenke, gew, tris, knochenWelt, hilfe, hoehe: ymax - ymin };
}

// ---- Texturen
// Für jedes Bildpunktfeld: Dreiecke im UV-Raum rastern; ruf(x, y, tri, a, b, c) mit Baryzentren
function rastern(uv, idx, n, ruf, rand = 0.6) {
  for (let t = 0; t < idx.length; t += 3) {
    const [i, j, k] = [idx[t], idx[t + 1], idx[t + 2]], x0 = uv[i * 2] * n, y0 = uv[i * 2 + 1] * n, x1 = uv[j * 2] * n, y1 = uv[j * 2 + 1] * n, x2 = uv[k * 2] * n, y2 = uv[k * 2 + 1] * n;
    const d = (y1 - y2) * (x0 - x2) + (x2 - x1) * (y0 - y2); if (Math.abs(d) < 1e-9) continue;
    const tol = [Math.hypot(x2 - x1, y2 - y1), Math.hypot(x0 - x2, y0 - y2), Math.hypot(x1 - x0, y1 - y0)].map(l => -rand * l / Math.abs(d));
    for (let y = Math.max(0, Math.floor(Math.min(y0, y1, y2) - rand)); y <= Math.min(n - 1, Math.ceil(Math.max(y0, y1, y2) + rand)); y++)
      for (let x = Math.max(0, Math.floor(Math.min(x0, x1, x2) - rand)); x <= Math.min(n - 1, Math.ceil(Math.max(x0, x1, x2) + rand)); x++) {
        const px = x + 0.5, py = y + 0.5, a = ((y1 - y2) * (px - x2) + (x2 - x1) * (py - y2)) / d, b = ((y2 - y0) * (px - x2) + (x0 - x2) * (py - y2)) / d, c = 1 - a - b;
        if (a >= tol[0] && b >= tol[1] && c >= tol[2]) ruf(x, y, t / 3, a, b, c);
      }
  }
}
// Farben in unbenutzte Bildpunkte auslaufen lassen (sonst dunkle Nähte in den verkleinerten Stufen)
function auslaufen(rgba, n, belegt, schritte = 24) {
  let rand = belegt.slice();
  for (let s = 0; s < schritte; s++) {
    const neu = rand.slice(); let etwas = false;
    for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) { const p = y * n + x; if (rand[p]) continue; let r = 0, g = 0, b = 0, z = 0;
      for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1], [1, 1], [-1, -1], [1, -1], [-1, 1]]) { const X = x + dx, Y = y + dy; if (X < 0 || Y < 0 || X >= n || Y >= n) continue; const q = Y * n + X; if (!rand[q]) continue; r += rgba[q * 4]; g += rgba[q * 4 + 1]; b += rgba[q * 4 + 2]; z++; }
      if (z) { rgba[p * 4] = r / z; rgba[p * 4 + 1] = g / z; rgba[p * 4 + 2] = b / z; neu[p] = 1; etwas = true; } }
    rand = neu; if (!etwas) break;
  }
}
async function feld(datei) {
  if (datei.endsWith('.png')) return (await sharp(datei).resize(FELD, FELD, { fit: 'fill', kernel: 'lanczos3' }).ensureAlpha().raw().toBuffer({ resolveWithObject: true })).data;
  const t = tgaLesen(datei);
  const { data } = await sharp(t.data, { raw: { width: t.width, height: t.height, channels: t.channels } }).resize(FELD, FELD, { fit: 'fill', kernel: 'lanczos3' }).ensureAlpha().raw().toBuffer({ resolveWithObject: true });
  return data;
}
// sRGB → CIELAB (für den Farbabstand der Maske) und lineare Helligkeit
const linear = v => { v /= 255; return v <= 0.04045 ? v / 12.92 : Math.pow((v + 0.055) / 1.055, 2.4); };
function lab(r, g, b) {
  const R = linear(r), G = linear(g), B = linear(b), f = v => v > 0.008856 ? Math.cbrt(v) : 7.787 * v + 16 / 116;
  const x = f((0.4124 * R + 0.3576 * G + 0.1805 * B) / 0.9505), y = f(0.2126 * R + 0.7152 * G + 0.0722 * B), z = f((0.0193 * R + 0.1192 * G + 0.9505 * B) / 1.089);
  return [116 * y - 16, 500 * (x - y), 200 * (y - z)];
}
const OBEN_KNOCHEN = new Set(['Spine', 'Spine1', 'Spine2', 'Neck', 'LeftShoulder', 'RightShoulder', 'LeftArm', 'RightArm', 'LeftForeArm', 'RightForeArm'].map(n => NR.get(n)));
const HAND_KNOCHEN = new Set(['LeftHand', 'RightHand'].map(n => NR.get(n)));
const TIEF_KNOCHEN = new Set(['Hips', 'LeftUpLeg', 'RightUpLeg'].map(n => NR.get(n)));
// Liegt der Bildpunkt im Feld? (Rechteck x0,y0,x1,y1 oder Vieleck x,y,x,y,…)
function imFeld(f, x, y) {
  if (f.length === 4) return x >= f[0] && x < f[2] && y >= f[1] && y < f[3];
  let drin = false; for (let i = 0, j = f.length - 2; i < f.length; j = i, i += 2) if ((f[i + 1] > y) !== (f[j + 1] > y) && x < (f[j] - f[i]) * (y - f[i + 1]) / (f[j + 1] - f[i + 1]) + f[i]) drin = !drin;
  return drin;
}
// Maske des Oberteils im Körperfeld (0…1)
function oberteilMaske(netz, bild, cfg) {
  const n = FELD, idx = netz.tris.body, anteil = new Float32Array(n * n), ziel = new Uint8Array(n * n);
  const gewicht = (i, menge) => { let s = 0; for (let k = 0; k < 4; k++) if (menge.has(netz.gelenke[i * 4 + k])) s += netz.gew[i * 4 + k]; return s; };
  rastern(netz.uv, idx, n, (x, y, t, a, b, c) => {
    const e = [idx[t * 3], idx[t * 3 + 1], idx[t * 3 + 2]], bary = [a, b, c], p = y * n + x;
    let o = 0; for (let k = 0; k < 3; k++) { const w = Math.max(0, Math.min(1, bary[k])); o += w * (gewicht(e[k], OBEN_KNOCHEN) + (cfg.tief ? gewicht(e[k], TIEF_KNOCHEN) : 0) + (cfg.hand ? gewicht(e[k], HAND_KNOCHEN) : 0)); }
    anteil[p] = Math.max(anteil[p], o); ziel[p] = 1;
  });
  const probe = ([px, py]) => { let r = 0, g = 0, b = 0, z = 0; for (let y = py - 2; y <= py + 2; y++) for (let x = px - 2; x <= px + 2; x++) { const p = (y * n + x) * 4; r += bild[p]; g += bild[p + 1]; b += bild[p + 2]; z++; } return lab(r / z, g / z, b / z); };
  const ja = (cfg.farben ?? []).map(probe), nein = (cfg.aus ?? []).map(probe), hell = cfg.hell ?? 0.35;
  const abstand = (f, l) => l.reduce((m, q) => Math.min(m, Math.hypot(hell * (f[0] - q[0]), f[1] - q[1], f[2] - q[2])), Infinity);
  let m = new Uint8Array(n * n);
  for (let p = 0; p < n * n; p++) {
    if (!ziel[p] || anteil[p] < 0.5 || !cfg.felder.some(f => imFeld(f, p % n + 0.5, ((p / n) | 0) + 0.5))) continue;
    const f = lab(bild[p * 4], bild[p * 4 + 1], bild[p * 4 + 2]), dj = ja.length ? abstand(f, ja) : 0, dn = abstand(f, nein);
    if (ja.length && dj >= (cfg.tol ?? 14)) continue;
    if (dn < (cfg.ausTol ?? 10) && (!ja.length || dn < dj)) continue;
    m[p] = 1;
  }
  // glätten: Mehrheit 3×3, dann kleine Inseln und kleine Löcher entfernen
  for (let lauf = 0; lauf < 2; lauf++) { const neu = m.slice(); for (let y = 1; y < n - 1; y++) for (let x = 1; x < n - 1; x++) { let z = 0; for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) z += m[(y + dy) * n + x + dx]; neu[y * n + x] = z >= 5 ? 1 : 0; } m = neu; }
  const flecken = (wert, min) => { const gesehen = new Uint8Array(n * n); for (let s = 0; s < n * n; s++) { if (gesehen[s] || m[s] !== wert) continue; const l = [s]; gesehen[s] = 1; for (let i = 0; i < l.length; i++) { const p = l[i], x = p % n; for (const q of [p - n, p + n, x > 0 ? p - 1 : -1, x < n - 1 ? p + 1 : -1]) if (q >= 0 && q < n * n && !gesehen[q] && m[q] === wert) { gesehen[q] = 1; l.push(q); } }
    if (l.length < min) for (const p of l) m[p] = wert ? 0 : 1; } };
  flecken(1, cfg.insel ?? 60); flecken(0, cfg.loch ?? 40);
  // weicher Rand; außerhalb der Dreiecke läuft die Maske mit aus (verkleinerte Stufen)
  const weich = new Float32Array(n * n);
  for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) { let s = 0, z = 0; for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) { const X = x + dx, Y = y + dy; if (X < 0 || Y < 0 || X >= n || Y >= n) continue; const w = (dx ? 1 : 2) * (dy ? 1 : 2); s += m[Y * n + X] * w; z += w; } weich[y * n + x] = s / z; }
  let rand = ziel.slice();
  for (let s = 0; s < 12; s++) { const neu = rand.slice(); for (let y = 1; y < n - 1; y++) for (let x = 1; x < n - 1; x++) { const p = y * n + x; if (rand[p]) continue; let w = 0, z = 0; for (const q of [p - 1, p + 1, p - n, p + n]) if (rand[q]) { w += weich[q]; z++; } if (z) { weich[p] = w / z; neu[p] = 1; } } rand = neu; }
  // mittlere lineare Helligkeit des Oberteils (Bezug für das Umfärben im Client)
  let hs = 0, hz = 0; for (let p = 0; p < n * n; p++) if (ziel[p] && weich[p] > 0.5) { hs += 0.2126 * linear(bild[p * 4]) + 0.7152 * linear(bild[p * 4 + 1]) + 0.0722 * linear(bild[p * 4 + 2]); hz++; }
  return { maske: weich, mittel: hz ? hs / hz : 0, anteil: hz / ziel.reduce((a, b) => a + b, 0) };
}

async function atlas(netz, ordner, name, maskenBilder) {
  const dateien = fs.readdirSync(ordner), datei = art => { const f = [`_${art}_color_flecktarn.png`, `_${art}_color.tga`, `_${art}_color_acu.tga`].map(e => dateien.find(q => q.endsWith(e))).find(Boolean); return f ? path.join(ordner, f) : null; };
  const mitHaar = netz.tris.opacity.length > 0, breit = FELD * 2, hoch = mitHaar ? FELD * 2 : FELD;
  const lage = { head: [0, 0], body: [FELD, 0], opacity: [0, FELD] }, aus = Buffer.alloc(breit * hoch * 4);
  let mittel = 0, anteil = 0;
  for (const art of ['head', 'body', 'opacity']) {
    if (art === 'opacity' && !mitHaar) continue;
    const bild = await feld(datei(art));
    if (art === 'opacity') {
      const belegt = new Uint8Array(FELD * FELD); for (let p = 0; p < FELD * FELD; p++) { belegt[p] = bild[p * 4 + 3] > 24 ? 1 : 0; bild[p * 4 + 3] = Math.min(255, bild[p * 4 + 3] * 1.15); }
      auslaufen(bild, FELD, belegt);
    } else {
      const belegt = new Uint8Array(FELD * FELD); rastern(netz.uv, netz.tris[art], FELD, (x, y) => { belegt[y * FELD + x] = 1; }, 0.1);
      for (let p = 0; p < FELD * FELD; p++) bild[p * 4 + 3] = 255;
      auslaufen(bild, FELD, belegt, 12);
      if (art === 'body') {
        const m = MASKEN[name] ? oberteilMaske(netz, bild, MASKEN[name]) : { maske: new Float32Array(FELD * FELD), mittel: 0, anteil: 0 }; mittel = m.mittel; anteil = m.anteil;
        if (maskenBilder) await maskeZeigen(bild, m, path.join(maskenBilder, `maske_${name}.png`));
        for (let p = 0; p < FELD * FELD; p++) bild[p * 4 + 3] = 255 - Math.round(Math.min(1, m.maske[p]) * MASKE_HUB);
      }
    }
    for (let y = 0; y < FELD; y++) bild.copy(aus, ((lage[art][1] + y) * breit + lage[art][0]) * 4, y * FELD * 4, (y + 1) * FELD * 4);
  }
  const webp = await sharp(aus, { raw: { width: breit, height: hoch, channels: 4 } }).webp({ quality: 82, alphaQuality: 90, effort: 6, smartSubsample: true }).toBuffer();
  const uv = new Float32Array(netz.uv.length), fertig = new Uint8Array(netz.uv.length / 2);
  for (const art of ['head', 'body', 'opacity']) for (const i of netz.tris[art]) { if (fertig[i]) continue; fertig[i] = 1; uv[i * 2] = (netz.uv[i * 2] * FELD + lage[art][0]) / breit; uv[i * 2 + 1] = (netz.uv[i * 2 + 1] * FELD + lage[art][1]) / hoch; }
  return { webp, uv, mittel, anteil };
}
// Prüfbild: Körpertextur | Maske magenta | zwei Umfärbungen
async function maskeZeigen(bild, m, ziel) {
  const n = FELD, aus = Buffer.alloc(n * 4 * n * 3), farben = [null, 'maske', [53, 80, 122], [160, 135, 60]];
  farben.forEach((f, s) => { for (let p = 0; p < n * n; p++) { const w = f ? Math.min(1, m.maske[p]) : 0, x = p % n, y = (p / n) | 0, q = (y * n * 4 + s * n + x) * 3;
    const l = 0.2126 * linear(bild[p * 4]) + 0.7152 * linear(bild[p * 4 + 1]) + 0.0722 * linear(bild[p * 4 + 2]), v = Math.min(3, l / (m.mittel || 1));
    for (let k = 0; k < 3; k++) { const alt = bild[p * 4 + k], neu = f === 'maske' ? [255, 0, 255][k] : f ? 255 * Math.pow(Math.min(1, linear(f[k]) * v), 1 / 2.2) : alt; aus[q + k] = alt + (neu - alt) * w * (f === 'maske' ? 0.65 : 1); } } });
  await sharp(aus, { raw: { width: n * 4, height: n, channels: 3 } }).png().toFile(ziel);
}

// Haltung enger (siehe ENG): feste Drehung um die Blickachse des Beckens an Oberschenkel bzw. Oberarm (aus Bild 0), die Füße behalten ihre Lage (Sohlen flach)
export function engerStellen(sk, r, eng) {
  const lokal = f => { const l = sk.liste.map(k => ({ t: k.t.clone(), r: k.r.clone() })); for (const [n, d] of r.rot) l[sk.nach.get(n)].r.fromArray(d, f * 4); l[sk.nach.get('Hips')].t.fromArray(r.hueft, f * 3); return l; };
  const w0 = fk(sk, lokal(0)), ort = n => w0[sk.nach.get(n)].t;
  const quer = ort('LeftUpLeg').clone().sub(ort('RightUpLeg')).setY(0).normalize(), vor = new THREE.Vector3().crossVectors(quer, new THREE.Vector3(0, 1, 0)).normalize();   // quer = nach links
  const dreh = new Map();
  for (const [S, sinn] of [['Left', 1], ['Right', -1]]) for (const [oben, unten, ziel] of [[S + 'UpLeg', S + 'Foot', eng.bein], [S + 'Arm', S + 'Hand', eng.arm]]) {
    const d = ort(unten).clone().sub(ort(oben)), ist = Math.atan2(d.dot(quer) * sinn, -d.y) * 180 / Math.PI; if (ist <= ziel) continue;
    // Probedrehung: die Richtung, die den Winkel verkleinert
    let q = new THREE.Quaternion().setFromAxisAngle(vor, (ist - ziel) * Math.PI / 180);
    if (d.clone().applyQuaternion(q).dot(quer) * sinn > d.dot(quer) * sinn) q.invert();
    dreh.set(oben, q);
  }
  for (let f = 0; f < r.zeiten.length; f++) {
    const l = lokal(f), w = fk(sk, l);
    for (const [n, q] of dreh) {
      const i = sk.nach.get(n), p = w[sk.liste[i].eltern].r, neu = p.clone().invert().multiply(q.clone().multiply(w[i].r)); r.rot.get(n).set(neu.toArray(), f * 4);
      if (n.endsWith('UpLeg')) { const S = n.replace('UpLeg', ''), fi = sk.nach.get(S + 'Foot'), li = sk.liste[fi].eltern; r.rot.get(S + 'Foot').set(q.clone().multiply(w[li].r).invert().multiply(w[fi].r).toArray(), f * 4); }
    }
  }
}

// ---- Skinning auf der CPU (Bodenhöhe, Schrittgeschwindigkeit)
function pose(netz, knochen, lokal) {
  const sk = { liste: knochen }, w = fk(sk, lokal), eins = new THREE.Vector3(1, 1, 1);
  return netz.knochenWelt.map((k, j) => new THREE.Matrix4().compose(w[j].t, w[j].r, eins).multiply(new THREE.Matrix4().compose(k.t, k.r, eins).invert()));
}
function tiefster(netz, matrizen, ecken) {
  let min = Infinity; const v = new THREE.Vector3();
  for (const i of ecken) { let y = 0; for (let k = 0; k < 4; k++) { const w = netz.gew[i * 4 + k]; if (w) y += w * v.set(netz.pos[i * 3], netz.pos[i * 3 + 1], netz.pos[i * 3 + 2]).applyMatrix4(matrizen[netz.gelenke[i * 4 + k]]).y; } if (y < min) min = y; }
  return min;
}

async function bauen(F, ual, ausDir, io, maskenBilder) {
  const ordner = F.quelle ? path.join(QUELLEN, F.quelle, F.ordner) : path.join(AVATARE, F.ordner), netz = netzLesen(await fbxLesen(path.join(ordner, F.ordner + '.fbx')));
  const tex = await atlas(netz, ordner, F.name, maskenBilder);
  const doc = new Document(), buffer = doc.createBuffer(), szene = doc.createScene(F.name);
  const acc = (t, a) => doc.createAccessor().setType(t).setArray(a).setBuffer(buffer);
  // Gelenke (mit Hilfsknochen für das Retargeting, die danach wieder verschwinden)
  const lokalVon = (k, p) => { if (!p) return { t: k.t.clone(), r: k.r.clone() }; const pi = p.r.clone().invert(); return { t: k.t.clone().sub(p.t).applyQuaternion(pi), r: pi.multiply(k.r) }; };
  const liste = [...KNOCHEN.map(([n, e], i) => ({ name: n, eltern: e === null ? -1 : NR.get(e), welt: netz.knochenWelt[i] })), ...netz.hilfe.map(h => ({ name: h.name, eltern: NR.get(h.eltern), welt: h }))];
  const knoten = liste.map(k => { const l = lokalVon(k.welt, k.eltern >= 0 ? liste[k.eltern].welt : null); k.t = l.t; k.r = l.r; return doc.createNode(k.name).setTranslation(l.t.toArray()).setRotation(l.r.toArray()); });
  liste.forEach((k, i) => (k.eltern >= 0 ? knoten[k.eltern] : szene).addChild(knoten[i]));
  const zielSk = { liste, nach: new Map(liste.map((k, i) => [k.name, i])) };
  // Netze: nah = alles, Haare zusätzlich von hinten (so reicht ein Material ohne beidseitiges Zeichnen); fern = vereinfacht
  const haar = netz.tris.opacity, n0 = netz.pos.length / 3, ruecken = new Map();
  const hinten = i => { let j = ruecken.get(i); if (j === undefined) ruecken.set(i, j = n0 + ruecken.size); return j; };
  const haarZurueck = []; for (let t = 0; t < haar.length; t += 3) haarZurueck.push(hinten(haar[t]), hinten(haar[t + 2]), hinten(haar[t + 1]));
  const n = n0 + ruecken.size, mehr = (a, s) => { const b = new a.constructor(n * s); b.set(a); for (const [i, j] of ruecken) for (let k = 0; k < s; k++) b[j * s + k] = a[i * s + k]; return b; };
  // Normalen der Haare vom Kopf weg richten (in der Quelle zeigen manche Strähnen nach innen und wurden schwarz); Vorder- und Rückseite leuchten gleich
  const kopf = netz.knochenWelt[NR.get('Head')].t.clone().add(new THREE.Vector3(0, 0.07, 0)), h = new THREE.Vector3(), hn = new THREE.Vector3();
  for (const i of new Set(haar)) { h.fromArray(netz.pos, i * 3).sub(kopf).normalize(); hn.fromArray(netz.nor, i * 3); if (hn.dot(h) < 0) hn.negate(); hn.addScaledVector(h, 0.6).normalize(); netz.nor.set([hn.x, hn.y, hn.z], i * 3); }
  let pos = mehr(netz.pos, 3), nor = mehr(netz.nor, 3), uv = mehr(tex.uv, 2), gelenke = mehr(netz.gelenke, 4), gew = mehr(netz.gew, 4);
  let nah = [...netz.tris.body, ...netz.tris.head, ...haar, ...haarZurueck];
  // verschweißen (die FBX liefert jede Ecke einzeln)
  const schluessel = new Map(), neuNr = new Int32Array(n), quellen = [];
  for (let i = 0; i < n; i++) { const s = [pos[i * 3], pos[i * 3 + 1], pos[i * 3 + 2], uv[i * 2], uv[i * 2 + 1], nor[i * 3], nor[i * 3 + 1], nor[i * 3 + 2], gelenke[i * 4], gelenke[i * 4 + 1]].map(v => Math.round(v * 2e4)).join(',');
    let j = schluessel.get(s); if (j === undefined) { schluessel.set(s, j = quellen.length); quellen.push(i); } neuNr[i] = j; }
  const waehle = (a, s) => { const b = new a.constructor(quellen.length * s); quellen.forEach((i, j) => b.set(a.subarray(i * s, i * s + s), j * s)); return b; };
  pos = waehle(pos, 3); nor = waehle(nor, 3); uv = waehle(uv, 2); gelenke = waehle(gelenke, 4); gew = waehle(gew, 4);
  nah = Uint32Array.from(nah, i => neuNr[i]);
  const dichtAb = netz.tris.body.length + netz.tris.head.length;
  // Fernstufe: Körper und Kopf getrennt vereinfachen (das Gesicht verträgt weniger; offene Ränder bleiben, Texturlage und Normalen zählen mit), Haare nur, wenn es viele sind
  const merkmale = new Float32Array(pos.length / 3 * 5); for (let i = 0; i < pos.length / 3; i++) merkmale.set([uv[i * 2], uv[i * 2 + 1], nor[i * 3], nor[i * 3 + 1], nor[i * 3 + 2]], i * 5);
  const vereinfachen = (idx, ziel, fehler, rand) => idx.length / 3 <= ziel ? idx : MeshoptSimplifier.simplifyWithAttributes(idx, pos, 3, merkmale, 5, [1, 1, 0.2, 0.2, 0.2], null, ziel * 3, fehler, rand)[0];
  const koerperAb = netz.tris.body.length;
  const fern = Uint32Array.from([...vereinfachen(nah.slice(0, koerperAb), FERN_KOERPER, 0.04, ['LockBorder']), ...vereinfachen(nah.slice(koerperAb, dichtAb), FERN_KOPF, 0.03, ['LockBorder']), ...vereinfachen(nah.slice(dichtAb), FERN_HAAR, 0.06, [])]);
  const bild = doc.createTexture(F.name).setImage(tex.webp).setMimeType('image/webp'); doc.createExtension(EXTTextureWebP).setRequired(true);
  const material = doc.createMaterial('mensch').setBaseColorTexture(bild).setMetallicFactor(0).setRoughnessFactor(0.85).setAlphaMode('MASK').setAlphaCutoff(ALPHA_SCHNITT);
  const haut = doc.createSkin(F.name);
  for (let j = 0; j < KNOCHEN.length; j++) haut.addJoint(knoten[j]);
  const ibm = new Float32Array(KNOCHEN.length * 16);
  netz.knochenWelt.forEach((k, j) => new THREE.Matrix4().compose(k.t, k.r, new THREE.Vector3(1, 1, 1)).invert().toArray(ibm, j * 16)); haut.setInverseBindMatrices(acc('MAT4', ibm));
  // jedes Netz mit nur den eigenen Ecken
  for (const [nm, idx] of [['nah', nah], ['fern', fern]]) {
    const ecken = new Map(); const neu = Uint32Array.from(idx, i => { let j = ecken.get(i); if (j === undefined) ecken.set(i, j = ecken.size); return j; });
    const q = [...ecken.keys()], w = (a, s) => { const b = new a.constructor(q.length * s); q.forEach((i, j) => b.set(a.subarray(i * s, i * s + s), j * s)); return b; };
    const prim = doc.createPrimitive().setMaterial(material).setIndices(acc('SCALAR', Uint16Array.from(neu))).setAttribute('POSITION', acc('VEC3', w(pos, 3))).setAttribute('NORMAL', acc('VEC3', w(nor, 3)))
      .setAttribute('TEXCOORD_0', acc('VEC2', w(uv, 2))).setAttribute('JOINTS_0', acc('VEC4', w(gelenke, 4))).setAttribute('WEIGHTS_0', acc('VEC4', w(gew, 4)));
    szene.addChild(doc.createNode(nm).setMesh(doc.createMesh(nm).addPrimitive(prim)).setSkin(haut));
  }
  // ---- Bewegungen
  const fussEcken = [], alleEcken = [];
  const FUSS = new Set(['LeftFoot', 'RightFoot', 'LeftToeBase', 'RightToeBase'].map(x => NR.get(x)));
  for (let i = 0; i < netz.pos.length / 3; i++) { let w = 0; for (let k = 0; k < 4; k++) if (FUSS.has(netz.gelenke[i * 4 + k])) w += netz.gew[i * 4 + k]; if (w > 0.5 && netz.pos[i * 3 + 1] < 0.12) fussEcken.push(i); if (i % 3 === 0 || netz.gew[i * 4] > 0.9) alleEcken.push(i); }
  const tempo = {}, info = [], hi = NR.get('Hips');
  for (const [name, lib, qn, boden, aufrecht] of CLIPS) {
    const q = ual[lib].doc.getRoot().listAnimations().find(a => a.getName() === qn); if (!q) throw new Error('UAL-Clip fehlt ' + qn);
    const r = umsetzen(zielSk, ual[lib].sk, q, { handMitUnterarm: false, ohneAngleichung: OHNE_ANGLEICHUNG, aufrichten: aufrecht ? AUFRECHT : {} });
    if (name === 'stehen') engerStellen(zielSk, r, ENG);
    const nb = r.zeiten.length, hueft = Float32Array.from(r.hueft), tief = [], zehen = [];
    if (WIPPEN[name]) { let m = 0; for (let f = 0; f < nb; f++) m += hueft[f * 3 + 1] / nb; for (let f = 0; f < nb; f++) hueft[f * 3 + 1] = m + (hueft[f * 3 + 1] - m) * WIPPEN[name]; }
    for (let f = 0; f < nb; f++) {
      const lok = zielSk.liste.map(k => ({ t: k.t.clone(), r: k.r.clone() }));
      for (const [bn, d] of r.rot) lok[zielSk.nach.get(bn)].r.fromArray(d, f * 4);
      lok[hi].t.fromArray(hueft, f * 3);
      const m = pose(netz, zielSk.liste, lok);
      tief.push(tiefster(netz, m, boden === 'koerper' ? alleEcken : fussEcken));
      const w = fk(zielSk, lok); zehen.push(['LeftToeBase', 'RightToeBase'].map(z => w[zielSk.nach.get(z)].t.clone()));
    }
    if (boden === 'koerper') { for (let f = 0; f < nb; f++) { let s = 0, z = 0; for (let d = -2; d <= 2; d++) if (tief[f + d] !== undefined) { s += tief[f + d]; z++; } hueft[f * 3 + 1] -= s / z - 0.005; } }
    else {
      const sortiert = [...tief].sort((a, b) => a - b), v = sortiert[Math.floor(sortiert.length * (name === 'rennen' ? 0.08 : 0.3))], schweb = tief.map(t => name === 'rennen' ? Math.max(0, t - v) * FLUG_WEG : 0);
      for (let f = 0; f < nb; f++) hueft[f * 3 + 1] -= v + (schweb[(f + nb - 1) % nb] + 2 * schweb[f] + schweb[(f + 1) % nb]) / 4;   // beim Rennen die hohe Flugphase des Clips stauchen
    }
    if (name === 'gehen' || name === 'rennen' || name === 'Walk') {   // Bodengeschwindigkeit: Rückwärtsbewegung des Zehs in der Standphase (der jeweils tiefere Fuß)
      const vs = []; for (let f = 1; f < nb; f++) { const s = zehen[f][0].y + zehen[f - 1][0].y < zehen[f][1].y + zehen[f - 1][1].y ? 0 : 1, v = -(zehen[f][s].z - zehen[f - 1][s].z) / (r.zeiten[f] - r.zeiten[f - 1]); if (v > 0) vs.push(v); }
      vs.sort((a, b) => a - b); tempo[name] = +vs[Math.floor(vs.length / 2)].toFixed(2);
    }
    const an = doc.createAnimation(name), zeit = acc('SCALAR', Float32Array.from(r.zeiten));
    const kanal = (bn, daten, pfad, el) => { const s = doc.createAnimationSampler().setInterpolation('LINEAR').setInput(zeit).setOutput(acc(el === 4 ? 'VEC4' : 'VEC3', daten)); an.addSampler(s).addChannel(doc.createAnimationChannel().setTargetNode(knoten[zielSk.nach.get(bn)]).setTargetPath(pfad).setSampler(s)); };
    for (const [bn, d] of r.rot) if (NR.has(bn)) kanal(bn, d, 'rotation', 4);
    kanal('Hips', hueft, 'translation', 3);
    info.push(`${name} ${r.dauer.toFixed(1)}s`);
  }
  for (const h of knoten.slice(KNOCHEN.length)) h.dispose();
  szene.setExtras({ mensch: { hoehe: +netz.hoehe.toFixed(3), tempo, mittel: +tex.mittel.toFixed(4) } });
  await doc.transform(resample({ tolerance: 5e-4 }), dedup(), prune({ keepAttributes: true }), meshopt({ encoder: MeshoptEncoder, level: 'high' }));
  fs.mkdirSync(ausDir, { recursive: true });
  const ziel = path.join(ausDir, F.name + '.glb'); await io.write(ziel, doc);
  console.log(`${F.name} (${F.ordner}): ${(fs.statSync(ziel).size / 1024).toFixed(0)} KB (Textur ${(tex.webp.length / 1024).toFixed(0)} KB), Dreiecke ${nah.length / 3}/${fern.length / 3}, Höhe ${netz.hoehe.toFixed(3)}, Tempo ${JSON.stringify(tempo)}, Oberteil ${(tex.anteil * 100).toFixed(0)} % (Helligkeit ${tex.mittel.toFixed(3)}); ${info.join(', ')}`);
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const arg = process.argv.slice(2), mi = arg.indexOf('--maske'), maskenBilder = mi >= 0 ? path.resolve(arg.splice(mi, 2)[1]) : null;
  const welche = !arg[0] || arg[0] === 'alle' ? FIGUREN : arg[0].split(',').map(n => { const f = FIGUREN.find(q => q.name === n); if (!f) throw new Error('unbekannt ' + n); return f; });
  const ausDir = path.resolve(arg[1] ?? path.join(HIER, '../zombi3d/client/modelle/menschen'));
  await Promise.all([MeshoptEncoder.ready, MeshoptDecoder.ready, MeshoptSimplifier.ready]); MeshoptSimplifier.useExperimentalFeatures = true;
  const io = new NodeIO().registerExtensions(ALL_EXTENSIONS).registerDependencies({ 'meshopt.encoder': MeshoptEncoder, 'meshopt.decoder': MeshoptDecoder });
  const ual = {}; for (const i of [1, 2]) { const d = await io.read(UAL(i)); ual[i] = { doc: d, sk: skelett(d) }; }
  if (maskenBilder) fs.mkdirSync(maskenBilder, { recursive: true });
  for (const F of welche) await bauen(F, ual, ausDir, io, maskenBilder);
}

// Männliche Helden auf Reallusion-Grundkörpern: Zwischen-GLB für figur_bauen.mjs.
// Aufruf: node cc_vorab.mjs nr10|nr13|nr16|alle [ausgabeordner]
//   Quellen: ~/code/zombi3d-quellen/helden-maenner/dl/held_nrXX.glb (Sketchfab, CC BY 4.0), Ausgabe …/helden-maenner/bau/nrXX_vorab.glb
//   nr10 Jonas („Injured Super Human“, Mixamo-Skelett mit nur einer Fingerkette), nr13 Rick („Realistic Man“, CC_Base), nr16 Bruno („The Bouncer“, CC_Base, mit Morph-Zielen und Clip).
// Alle drei haben denselben CC_Base-Grundkörper (Kopf-, Arm- und Rumpfnetz mit gleicher Eckenfolge). Ablauf:
//   (1) Morph-Ziele und Clips weg, alle Netze in einen gemeinsamen Raum vorhäuten (1,8 m, Füße auf 0, Blick +Z, links = +X). Nr. 10: Körpernetze liegen punktgespiegelt und tausendfach vergrößert vor.
//   (2) Skelett auf die 52 Standardknochen: Verdreh- und Hilfsknochen in die Hauptknochen eingerechnet. Nr. 10: Finger (5 × 3) samt Hautgewichten von Nr. 16 übernommen (gleiche Eckenfolge).
//   (3) verdeckte Haut unter der Kleidung entfernt, Mund-Innenleben, Tränenfilm und Augenschatten weg.
//   (4) Bindehaltung auf T-Haltung (Arme waagrecht, Handflächen nach unten) – darauf bauen Fingerkrümmung (figur_bauen, sockets.mjs) und Clips auf.
//   (5) Dreiecke je Teil verringern (Gesicht und Wimpern bleiben), Haarkarten ausdünnen. (6) Texturen in höchstens vier Atlanten (Kopf, Körper, Kleidung, Haare).
//   Nr. 10: die weiß leuchtenden Augen bekommen ein selbst gemaltes braunes Auge; statt Boxershorts und nackter Füße trägt er Jeans und Stiefel von Nr. 13.
import fs from 'node:fs';
import path from 'node:path';
import os from 'node:os';
import * as THREE from 'three';
import sharp from 'sharp';
import { NodeIO, Document } from '@gltf-transform/core';
import { ALL_EXTENSIONS } from '@gltf-transform/extensions';
import { MeshoptSimplifier } from 'meshoptimizer';
import { TABELLEN } from './basis.mjs';
import { transferWeights, paintUV, buildAdjacency, closestPointOnTriangle } from './gewichte.mjs';
import { TriGrid } from './atlas.mjs';

const Q = path.join(os.homedir(), 'code/zombi3d-quellen/helden-maenner');
await MeshoptSimplifier.ready; MeshoptSimplifier.useExperimentalFeatures = true;
const io = new NodeIO().registerExtensions(ALL_EXTENSIONS);
const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z);

// ---------- Standardskelett
const SEITEN = ['Left', 'Right'], FINGER = ['Thumb', 'Index', 'Middle', 'Ring', 'Pinky'];
export const KNOCHEN = ['Hips', 'Spine', 'Spine1', 'Spine2', 'Neck', 'Head', ...SEITEN.flatMap(s => [s + 'Shoulder', s + 'Arm', s + 'ForeArm', s + 'Hand', ...FINGER.flatMap(f => [1, 2, 3].map(g => `${s}Hand${f}${g}`)), s + 'UpLeg', s + 'Leg', s + 'Foot', s + 'ToeBase'])];
const KI = new Map(KNOCHEN.map((n, i) => [n, i]));
const eltern = n => { const m = /^(Left|Right)(.*)$/.exec(n); if (!m) return { Spine: 'Hips', Spine1: 'Spine', Spine2: 'Spine1', Neck: 'Spine2', Head: 'Neck' }[n] ?? null;
  const [, s, t] = m, f = /^Hand([A-Za-z]+)(\d)$/.exec(t); if (f) return f[2] === '1' ? s + 'Hand' : `${s}Hand${f[1]}${+f[2] - 1}`;
  return { Shoulder: 'Spine2', Arm: s + 'Shoulder', ForeArm: s + 'Arm', Hand: s + 'ForeArm', UpLeg: 'Hips', Leg: s + 'UpLeg', Foot: s + 'Leg', ToeBase: s + 'Foot' }[t]; };
const unter = (n, wurzel) => { for (let k = n; k; k = eltern(k)) if (k === wurzel) return true; return false; };
const CC = TABELLEN.ccbaseHeld, CC_ZURUECK = Object.fromEntries(Object.entries(CC).map(([k, v]) => [v, k]));
// Quellknochen → [[Standardknochen, Anteil] …]. Hilfsknochen der CC-Figuren: Verdrehknochen folgen ihrem Hauptknochen, Ellbogen/Knie halb und halb, unteres Verdrehstück am Unterarm etwas zur Hand.
export function umlegen(name) {
  if (KI.has(name)) return [[name, 1]];
  if (CC[name]) return [[CC[name], 1]];
  if (/^(CC_Base_(BoneRoot|Pelvis)|_?rootJoint|HeadTop_End)$/.test(name)) return [[name === 'HeadTop_End' ? 'Head' : 'Hips', 1]];
  if (/_(RibsTwist|Breast)$/.test(name)) return [['Spine2', 1]];
  if (name === 'CC_Base_NeckTwist02') return [['Neck', 0.6], ['Head', 0.4]];
  if (/^CC_Base_(FacialBone|JawRoot|UpperJaw|Tongue\d+|Teeth\d+|[LR]_Eye)$/.test(name)) return [['Head', 1]];
  const m = /^CC_Base_([LR])_(\w+)$/.exec(name);
  if (m) { const s = m[1] === 'L' ? 'Left' : 'Right', t = m[2];
    if (/^UpperarmTwist/.test(t)) return [[s + 'Arm', 1]];
    if (t === 'ForearmTwist01') return [[s + 'ForeArm', 1]];
    if (t === 'ForearmTwist02') return [[s + 'ForeArm', 0.85], [s + 'Hand', 0.15]];
    if (t === 'ElbowShareBone') return [[s + 'Arm', 0.5], [s + 'ForeArm', 0.5]];
    if (t === 'KneeShareBone') return [[s + 'UpLeg', 0.5], [s + 'Leg', 0.5]];
    if (/^ThighTwist/.test(t)) return [[s + 'UpLeg', 1]];
    if (/^CalfTwist/.test(t)) return [[s + 'Leg', 1]];
    if (t === 'ToeBaseShareBone') return [[s + 'Foot', 0.5], [s + 'ToeBase', 0.5]];
    if (/Toe1$/.test(t)) return [[s + 'ToeBase', 1]];
  }
  if (/(HandIndex4|Toe_End)$/.test(name)) return [[name.replace(/Index4$/, 'Index3').replace(/Toe_End$/, 'ToeBase'), 1]];
  throw new Error('unbekannter Knochen ' + name);
}

// ---------- Quelle lesen: Teile { mat, P, N, U, W (n × 52), I, material } im gemeinsamen Raum, gelenk = Map Standardknochen → Weltlage
async function lesen(nr) {
  const doc = await io.read(path.join(Q, 'dl', `held_${nr}.glb`)), root = doc.getRoot();
  for (const a of root.listAnimations()) a.dispose();
  const haut = root.listSkins()[0], gl = haut.listJoints(), ibm = haut.getInverseBindMatrices().getArray();
  const namen = gl.map(j => j.getName().replace(/_\d+$/, '').replace(/^mixamorig:/, ''));
  const skm = gl.map((j, i) => new THREE.Matrix4().fromArray(j.getWorldMatrix()).multiply(new THREE.Matrix4().fromArray(ibm, i * 16))), nm = skm.map(m => new THREE.Matrix3().getNormalMatrix(m));
  const um = namen.map(umlegen), teile = [], tmp = V(), a = V(), na = V();
  for (const knoten of root.listNodes()) { const mesh = knoten.getMesh(); if (!mesh || !knoten.getSkin()) continue;
    for (const p of mesh.listPrimitives()) {
      const pos = p.getAttribute('POSITION'), nor = p.getAttribute('NORMAL'), uv = p.getAttribute('TEXCOORD_0'), J = p.getAttribute('JOINTS_0'), W = p.getAttribute('WEIGHTS_0'), n = pos.getCount();
      const P = new Float32Array(n * 3), N = new Float32Array(n * 3), U = new Float32Array(n * 2), G = new Float32Array(n * KNOCHEN.length);
      let mx = 0; for (let i = 0; i < n; i++) mx += pos.getElement(i, [])[0]; mx /= n;
      const gespiegelt = nr === 'nr10' && mx < -10;   // punktgespiegelt und ×1000 (Körpernetze von Nr. 10)
      for (let i = 0; i < n; i++) {
        const e = pos.getElement(i, []), f = nor.getElement(i, []), j4 = J.getElement(i, []), w4 = W.getElement(i, []); if (gespiegelt) for (let k = 0; k < 3; k++) { e[k] /= -1000; f[k] = -f[k]; }
        a.set(0, 0, 0); na.set(0, 0, 0); let s = 0;
        for (let k = 0; k < 4; k++) if (w4[k] > 0) { a.addScaledVector(tmp.fromArray(e).applyMatrix4(skm[j4[k]]), w4[k]); na.addScaledVector(tmp.fromArray(f).applyMatrix3(nm[j4[k]]).normalize(), w4[k]); s += w4[k]; for (const [ziel, t] of um[j4[k]]) G[i * KNOCHEN.length + KI.get(ziel)] += w4[k] * t; }
        a.multiplyScalar(1 / s); na.normalize(); P.set([a.x, a.y, a.z], i * 3); N.set([na.x, na.y, na.z], i * 3); for (let k = 0; k < KNOCHEN.length; k++) G[i * KNOCHEN.length + k] /= s;
        if (uv) U.set(uv.getElement(i, []), i * 2);
      }
      teile.push({ mat: p.getMaterial().getName(), material: p.getMaterial(), P, N, U, W: G, I: Uint32Array.from(p.getIndices().getArray()) });
    } }
  const gelenk = new Map(); gl.forEach((j, i) => { const n = namen[i], z = KI.has(n) ? n : CC[n]; if (z) gelenk.set(z, V().setFromMatrixPosition(new THREE.Matrix4().fromArray(j.getWorldMatrix()))); });
  // Raum angleichen: links = +X (aus den Hüftgelenken), 1,8 m, Füße auf 0, Hüfte mittig
  const links = gelenk.get('LeftUpLeg').clone().sub(gelenk.get('RightUpLeg')).setY(0).normalize(), vor = V().crossVectors(links, V(0, 1, 0)).normalize();
  const R = new THREE.Matrix4().makeBasis(links, V(0, 1, 0), vor).transpose();
  let y0 = 1e9, y1 = -1e9; for (const t of teile) for (let i = 1; i < t.P.length; i += 3) { y0 = Math.min(y0, t.P[i]); y1 = Math.max(y1, t.P[i]); }
  const sc = 1.8 / (y1 - y0), h = gelenk.get('Hips').clone().applyMatrix4(R), ziel = v => v.applyMatrix4(R).sub(V(h.x, y0, h.z)).multiplyScalar(sc);
  for (const t of teile) for (let i = 0; i < t.P.length; i += 3) { ziel(tmp.fromArray(t.P, i)).toArray(t.P, i); tmp.fromArray(t.N, i).applyMatrix4(R).toArray(t.N, i); }
  for (const v of gelenk.values()) ziel(v);
  return { teile, gelenk };
}
const teil = (m, re) => { const t = m.teile.find(x => re.test(x.mat)); if (!t) throw new Error('Teil fehlt ' + re); return t; };

// ---------- Nr. 10: Finger von der Spenderfigur (gleiche Eckenfolge)
// kleinste Quadrate: affine Abbildung A (3 × 4) mit ziel ≈ A·[quelle;1]
function affin(quelle, ziel) {
  const M = Array.from({ length: 4 }, () => new Float64Array(7));
  quelle.forEach((q, i) => { const x = [q[0], q[1], q[2], 1]; for (let r = 0; r < 4; r++) { for (let c = 0; c < 4; c++) M[r][c] += x[r] * x[c]; for (let c = 0; c < 3; c++) M[r][4 + c] += x[r] * ziel[i][c]; } });
  for (let r = 0; r < 3; r++) M[r][r] += 1e-9;
  for (let s = 0; s < 4; s++) { let p = s; for (let r = s + 1; r < 4; r++) if (Math.abs(M[r][s]) > Math.abs(M[p][s])) p = r; [M[s], M[p]] = [M[p], M[s]]; for (let r = 0; r < 4; r++) if (r !== s) { const f = M[r][s] / M[s][s]; for (let c = s; c < 7; c++) M[r][c] -= f * M[s][c]; } }
  return q => V(...[0, 1, 2].map(c => [q.x, q.y, q.z, 1].reduce((a, x, r) => a + x * M[r][4 + c] / M[r][r], 0)));
}
async function fingerUebernehmen(m) {
  const sp = await lesen('nr16'), K = KNOCHEN.length;
  const paare = [[teil(m, /Material_231$/), teil(sp, /^Std_Skin_Arm$/)], [teil(m, /Material_233$/), teil(sp, /^Std_Nails$/)]];
  for (const [z, q] of paare) if (z.P.length !== q.P.length) throw new Error('Eckenfolge passt nicht');
  const [arm, armQ] = paare[0];
  for (const s of SEITEN) for (const f of FINGER) {
    const kette = [1, 2, 3].map(g => `${s}Hand${f}${g}`), a = [], b = [];
    for (let i = 0; i < armQ.P.length / 3; i++) if (kette.reduce((x, n) => x + armQ.W[i * K + KI.get(n)], 0) > 0.5) { a.push(Array.from(armQ.P.subarray(i * 3, i * 3 + 3))); b.push(Array.from(arm.P.subarray(i * 3, i * 3 + 3))); }
    const A = affin(a, b); let rest = 0; a.forEach((q, i) => rest += A(V(...q)).distanceTo(V(...b[i])));
    for (const n of kette) m.gelenk.set(n, A(sp.gelenk.get(n)));
    if (rest / a.length > 0.006) console.warn(`  Fingerpassung ${s} ${f}: mittlere Abweichung ${(rest / a.length * 1000).toFixed(1)} mm (${a.length} Ecken)`);
  }
  for (const [z, q] of paare) for (let i = 0; i < z.P.length / 3; i++) for (const s of SEITEN) {
    const handIdx = [s + 'Hand', ...FINGER.flatMap(f => [1, 2, 3].map(g => `${s}Hand${f}${g}`))].map(n => KI.get(n));
    const eigen = handIdx.reduce((x, k) => x + z.W[i * K + k], 0), fremd = handIdx.reduce((x, k) => x + q.W[i * K + k], 0);
    if (eigen <= 0) continue;
    for (const k of handIdx) z.W[i * K + k] = 0;
    if (fremd > 0.02) for (const k of handIdx) z.W[i * K + k] = eigen * q.W[i * K + k] / fremd; else z.W[i * K + KI.get(s + 'Hand')] = eigen;
  }
  // Nägel von Nr. 10 haben keine Texturlage: von der Spenderfigur übernehmen
  const [n, nq] = paare[1]; n.U.set(nq.U);
  m.nagelSpender = sp;
}

// ---------- verdeckte Haut: je Ecke fünf Strahlen (Normale und vier gekippte); treffen alle die Kleidung, gilt die Ecke als verdeckt. Entfernt werden Dreiecke, deren Ecken samt Nachbarn verdeckt sind.
function verdecktesEntfernen(haut, kleider, { innen = 0.025, aussen = 0.07, zelle = 0.04 } = {}) {
  const gitter = new Map(), tris = [], sl = (x, y, z) => `${x},${y},${z}`;
  for (const k of kleider) for (let t = 0; t < k.I.length; t += 3) { const [a, b, c] = [0, 1, 2].map(e => V().fromArray(k.P, k.I[t + e] * 3)); const id = tris.push(new THREE.Triangle(a, b, c)) - 1;
    const bx = new THREE.Box3().setFromPoints([a, b, c]); for (let x = Math.floor(bx.min.x / zelle); x <= Math.floor(bx.max.x / zelle); x++) for (let y = Math.floor(bx.min.y / zelle); y <= Math.floor(bx.max.y / zelle); y++) for (let z = Math.floor(bx.min.z / zelle); z <= Math.floor(bx.max.z / zelle); z++) { const s = sl(x, y, z); (gitter.get(s) ?? gitter.set(s, []).get(s)).push(id); } }
  const strahl = new THREE.Ray(), p = V(), n = V(), hit = V(), u = V(), w = V();
  const trifft = (o, d) => { const a = o.clone().addScaledVector(d, -innen), b = o.clone().addScaledVector(d, aussen), bx = new THREE.Box3().setFromPoints([a, b]); strahl.set(a, d);
    for (let x = Math.floor(bx.min.x / zelle); x <= Math.floor(bx.max.x / zelle); x++) for (let y = Math.floor(bx.min.y / zelle); y <= Math.floor(bx.max.y / zelle); y++) for (let z = Math.floor(bx.min.z / zelle); z <= Math.floor(bx.max.z / zelle); z++)
      for (const id of gitter.get(sl(x, y, z)) ?? []) { const t = tris[id]; if (strahl.intersectTriangle(t.a, t.b, t.c, false, hit) && hit.distanceTo(a) <= innen + aussen) return true; }
    return false; };
  const nv = haut.P.length / 3, verdeckt = new Uint8Array(nv), meist = haut.meist = new Uint8Array(nv);
  for (let i = 0; i < nv; i++) { p.fromArray(haut.P, i * 3); n.fromArray(haut.N, i * 3).normalize(); u.set(Math.abs(n.y) < 0.9 ? 0 : 1, Math.abs(n.y) < 0.9 ? 1 : 0, 0).cross(n).normalize(); w.crossVectors(n, u);
    const treffer = [n.clone(), ...[u, w].flatMap(q => [1, -1].map(s => n.clone().addScaledVector(q, 0.6 * s).normalize()))].filter(d => trifft(p, d)).length; verdeckt[i] = treffer === 5 ? 1 : 0; meist[i] = treffer >= 3 ? 1 : 0; }
  // Nachbarn über gleiche Lage (Nähte) bestimmen
  const gl = new Map(), grp = new Uint32Array(nv); for (let i = 0; i < nv; i++) { const s = `${haut.P[i * 3].toFixed(5)},${haut.P[i * 3 + 1].toFixed(5)},${haut.P[i * 3 + 2].toFixed(5)}`; if (!gl.has(s)) gl.set(s, gl.size); grp[i] = gl.get(s); }
  const tief = new Uint8Array(gl.size).fill(1); for (let i = 0; i < nv; i++) if (!verdeckt[i]) tief[grp[i]] = 0;
  const frei = Uint8Array.from(tief); for (let t = 0; t < haut.I.length; t += 3) { const g = [0, 1, 2].map(e => grp[haut.I[t + e]]); if (g.some(x => !frei[x])) for (const x of g) tief[x] = 0; }
  const neu = []; for (let t = 0; t < haut.I.length; t += 3) if (![0, 1, 2].every(e => tief[grp[haut.I[t + e]]])) neu.push(haut.I[t], haut.I[t + 1], haut.I[t + 2]);
  const vor = haut.I.length / 3; haut.I = Uint32Array.from(neu); return vor - neu.length / 3;
}
const dreieckeFiltern = (t, f) => { const neu = []; for (let k = 0; k < t.I.length; k += 3) { const m = V(); for (let e = 0; e < 3; e++) m.add(V().fromArray(t.P, t.I[k + e] * 3)); if (f(m.divideScalar(3))) neu.push(t.I[k], t.I[k + 1], t.I[k + 2]); } t.I = Uint32Array.from(neu); };

// ein Netz als Spender für transferWeights (vier größte Gewichte je Ecke)
function alsSpender(teile) {
  const K = KNOCHEN.length, P = [], I = [], J = [], W = []; let off = 0;
  for (const h of teile) { const n = h.P.length / 3; for (const v of h.P) P.push(v);
    for (let i = 0; i < n; i++) { const z = []; for (let k = 0; k < K; k++) if (h.W[i * K + k] > 0) z.push([k, h.W[i * K + k]]); z.sort((a, b) => b[1] - a[1]); for (let k = 0; k < 4; k++) { J.push(z[k]?.[0] ?? 0); W.push(z[k]?.[1] ?? 0); } }
    for (const i of h.I) I.push(i + off); off += n; }
  return { dPos: Float32Array.from(P), dIdx: Uint32Array.from(I), dJoints: Uint16Array.from(J), dWeights: Float32Array.from(W), boneCount: K };
}

// ---------- Nr. 10: Jeans und Stiefel von Nr. 13 auf das Skelett von Nr. 10 setzen. (1) je Knochen verschieben, Ober- und Unterschenkel zusätzlich ausrichten und in der Länge anpassen
// (Fuß und Zehen gemeinsam starr, damit der Stiefel seine Form behält); (2) den Bund an den Rumpf anpassen, darunter die Hose dort nach außen schieben, wo die Haut von Nr. 10 näher
// als `luft` unter dem Stoff läge oder durchstäche (Verschiebung geglättet); (3) am Bund die Gewichte der Haut übernehmen, damit Rumpf und Bund sich gleich bewegen.
async function hoseUndStiefel(m, haut, luft = 0.007) {
  const sp = await lesen('nr13'), K = KNOCHEN.length, hose = teil(sp, /^Biker_Jeans$/), stiefel = teil(sp, /^Boots$/), spRumpf = teil(sp, /^Std_Skin_Body$/);
  const M = KNOCHEN.map(n => {
    const seite = /^(Left|Right)/.exec(n)?.[1], teilName = seite ? n.slice(seite.length) : n;
    const anker = teilName === 'ToeBase' ? seite + 'Foot' : /^(Hips|Spine)/.test(n) ? 'Hips' : n, von = sp.gelenk.get(anker), nach = m.gelenk.get(anker);
    const R = new THREE.Matrix4();
    if (teilName === 'UpLeg' || teilName === 'Leg') { const kind = seite + (teilName === 'UpLeg' ? 'Leg' : 'Foot'), a = sp.gelenk.get(kind).clone().sub(von), b = m.gelenk.get(kind).clone().sub(nach);
      const x = a.clone().normalize(), f = b.length() / a.length() - 1;   // Streckung nur längs des Knochens: I + f · x xᵀ
      const S = new THREE.Matrix4().set(1 + f * x.x * x.x, f * x.x * x.y, f * x.x * x.z, 0, f * x.y * x.x, 1 + f * x.y * x.y, f * x.y * x.z, 0, f * x.z * x.x, f * x.z * x.y, 1 + f * x.z * x.z, 0, 0, 0, 0, 1);
      R.makeRotationFromQuaternion(new THREE.Quaternion().setFromUnitVectors(x, b.clone().normalize())).multiply(S); }
    return new THREE.Matrix4().makeTranslation(nach.x, nach.y, nach.z).multiply(R).multiply(new THREE.Matrix4().makeTranslation(-von.x, -von.y, -von.z));
  });
  const p = V(), a = V();
  for (const t of [hose, stiefel, spRumpf]) for (let i = 0; i < t.P.length / 3; i++) { a.set(0, 0, 0); let s = 0; for (let k = 0; k < K; k++) { const w = t.W[i * K + k]; if (w > 0) { a.addScaledVector(p.fromArray(t.P, i * 3).applyMatrix4(M[k]), w); s += w; } } a.divideScalar(s).toArray(t.P, i * 3); }
  // (2a) Bund: je Richtung um die Körperachse um den Unterschied zwischen beiden Rümpfen (Nr. 10 gegen Nr. 13) enger oder weiter – Gürtel, Schlaufen und Stoff sitzen dann wie im Original
  let oben = -1e9; for (const i of hose.I) oben = Math.max(oben, hose.P[i * 3 + 1]);
  let z0 = 1e9, z1 = -1e9; for (const i of hose.I) if (hose.P[i * 3 + 1] > oben - 0.07) { z0 = Math.min(z0, hose.P[i * 3 + 2]); z1 = Math.max(z1, hose.P[i * 3 + 2]); }
  const BINS = 20, mz = (z0 + z1) / 2, band = t => { const r = Array.from({ length: BINS }, () => []); for (const i of new Set(t.I)) { const x = t.P[i * 3], y = t.P[i * 3 + 1], z = t.P[i * 3 + 2] - mz; if (y > oben - 0.08 && y < oben + 0.03) r[Math.floor((Math.atan2(x, z) / (2 * Math.PI) + 0.5) * BINS) % BINS].push(Math.hypot(x, z)); }
    return r.map(a => a.length ? a.sort((x, y) => x - y)[Math.floor(a.length * 0.8)] : null); };
  const rJ = band(haut[0]), rR = band(spRumpf);
  let weite = rJ.map((v, k) => v !== null && rR[k] !== null ? v - rR[k] : null);
  weite = weite.map((v, k) => v ?? weite[(k + 1) % BINS] ?? weite[(k + BINS - 1) % BINS] ?? 0);
  for (let runde = 0; runde < 3; runde++) weite = weite.map((v, k) => (weite[(k + BINS - 1) % BINS] + 2 * v + weite[(k + 1) % BINS]) / 4);
  for (let i = 0; i < hose.P.length / 3; i++) { const x = hose.P[i * 3], y = hose.P[i * 3 + 1], z = hose.P[i * 3 + 2] - mz, f = Math.min(1, Math.max(0, (y - (oben - 0.2)) / 0.12)); if (f <= 0) continue;
    const w = (Math.atan2(x, z) / (2 * Math.PI) + 0.5) * BINS - 0.5, a = Math.floor(w), t = w - a, d = weite[(a + BINS) % BINS] * (1 - t) + weite[(a + 1 + BINS) % BINS] * t, r = Math.hypot(x, z) || 1;
    hose.P[i * 3] += x / r * d * f; hose.P[i * 3 + 2] += z / r * d * f; }
  console.log(`  Bundweite je Richtung ${(Math.min(...weite) * 1000).toFixed(0)} bis ${(Math.max(...weite) * 1000).toFixed(0)} mm`);
  // (2b) darunter: Abstand zur Haut, nur Hautdreiecke, die in dieselbe Richtung zeigen (sonst zöge die Innenseite des anderen Beins)
  const tris = []; for (const h of haut) for (let k = 0; k < h.I.length; k += 3) { const e = [0, 1, 2].map(j => h.I[k + j]), [x, y, z] = e.map(i => Array.from(h.P.subarray(i * 3, i * 3 + 3))), n = V(); for (const i of e) n.add(V().fromArray(h.N, i * 3)); tris.push({ x, y, z, n: n.normalize(), m: V(...x).add(V(...y)).add(V(...z)).divideScalar(3) }); }
  const n = hose.P.length / 3, schub = new Float32Array(n); let geschoben = 0, weit = 0;
  for (let i = 0; i < n; i++) { p.fromArray(hose.P, i * 3); if (p.y > oben - 0.11) continue; const nv = V().fromArray(hose.N, i * 3), pa = p.toArray();
    for (const t of tris) { if (t.m.distanceToSquared(p) > 0.0064 || t.n.dot(nv) < 0.4) continue; const r = closestPointOnTriangle(pa, t.x, t.y, t.z); if (r.dist2 > 0.0025) continue;
      const aussen = V(...r.point).sub(p).dot(nv), seitlich = Math.sqrt(Math.max(0, r.dist2 - aussen * aussen)); if (seitlich < 0.012) schub[i] = Math.max(schub[i], aussen + luft); }
    if (schub[i] > 0) { geschoben++; weit = Math.max(weit, schub[i]); } }
  const adj = buildAdjacency(hose.P, hose.I), knoten = new Float32Array(adj.nodeCount); for (let i = 0; i < n; i++) knoten[adj.group[i]] = Math.max(knoten[adj.group[i]], schub[i]);
  for (let runde = 0; runde < 6; runde++) { const alt = Float32Array.from(knoten); for (let k = 0; k < adj.nodeCount; k++) { const nb = adj.neighbors[k]; if (!nb.length) continue; let s = 0; for (const x of nb) s += alt[x]; knoten[k] = Math.max(alt[k], s / nb.length); } }
  for (let i = 0; i < n; i++) for (let c = 0; c < 3; c++) hose.P[i * 3 + c] += hose.N[i * 3 + c] * knoten[adj.group[i]];
  // (3) Gewichte am Bund
  let bund = -1e9; for (const i of hose.I) bund = Math.max(bund, hose.P[i * 3 + 1]);
  const r = transferWeights({ tPos: hose.P, tNor: hose.N, ...alsSpender(haut), normalMinDot: 0.3 });
  for (let i = 0; i < n; i++) { const f = Math.min(1, Math.max(0, (hose.P[i * 3 + 1] - (bund - 0.16)) / 0.1)); if (f > 0) for (let k = 0; k < K; k++) hose.W[i * K + k] = hose.W[i * K + k] * (1 - f) + r.weights[i * K + k] * f; }
  console.log(`  Hose und Stiefel von Nr. 13: ${geschoben} Ecken nach außen (höchstens ${(weit * 1000).toFixed(0)} mm), Bund bei ${bund.toFixed(3)} m`);
  m.teile = m.teile.filter(t => !/^Boxers$/.test(t.mat)).concat(hose, stiefel);
  return { hose, stiefel, bund };
}

// Nr. 16: Gürtel und Schnalle der Hose sowie Haut an Schulter und Rücken stechen durch das Hemd → was nicht mindestens `tiefe` unter dem Stoff liegt, darunterschieben
// (Hose: alles oberhalb des Hemdsaums; Haut: die mit `nimm` gewählten, überwiegend verdeckten Ecken); diese Ecken bewegen sich danach mit dem Hemd (gleiche Gewichte)
function unterschieben(innen, aussen, tiefe, nimm = null) {
  const K = KNOCHEN.length, g = new TriGrid(aussen.P, aussen.I, 0.03); let saum = 1e9; for (const i of aussen.I) saum = Math.min(saum, aussen.P[i * 3 + 1]);
  const J = [], W = []; for (let i = 0; i < aussen.P.length / 3; i++) { const z = []; for (let k = 0; k < K; k++) if (aussen.W[i * K + k] > 0) z.push([k, aussen.W[i * K + k]]); z.sort((a, b) => b[1] - a[1]); for (let k = 0; k < 4; k++) { J.push(z[k]?.[0] ?? 0); W.push(z[k]?.[1] ?? 0); } }
  const wahl = []; const n = V(), q = V(), p = V(); let geschoben = 0;
  for (let i = 0; i < innen.P.length / 3; i++) { p.fromArray(innen.P, i * 3); if (nimm ? !nimm(i) : p.y < saum + 0.012) continue; const r = g.closest(p.toArray(), 0.05); if (!r) continue;
    const e = [0, 1, 2].map(j => aussen.I[r.tri * 3 + j]); q.set(0, 0, 0); n.set(0, 0, 0); e.forEach((v, j) => { q.addScaledVector(V().fromArray(aussen.P, v * 3), r.bary[j]); n.addScaledVector(V().fromArray(aussen.N, v * 3), r.bary[j]); }); n.normalize();
    if (p.clone().sub(q).dot(n) <= -tiefe) continue;
    q.addScaledVector(n, -tiefe).toArray(innen.P, i * 3); wahl.push(i); geschoben++; }
  const r = transferWeights({ tPos: Float32Array.from(wahl.flatMap(i => [...innen.P.subarray(i * 3, i * 3 + 3)])), tNor: null, dPos: aussen.P, dIdx: aussen.I, dJoints: Uint16Array.from(J), dWeights: Float32Array.from(W), boneCount: K });
  wahl.forEach((i, j) => innen.W.set(r.weights.subarray(j * K, (j + 1) * K), i * K));
  console.log(`  unter das Hemd geschoben: ${geschoben} Ecken${nimm ? ' Haut' : ` (Saum bei ${saum.toFixed(3)} m)`}`);
}

const abheben = (t, d) => { for (let i = 0; i < t.P.length; i++) t.P[i] += t.N[i] * d; };

// ---------- T-Haltung: Oberarm und Unterarm waagrecht zur Seite, Hand flach (Finger zur Seite, Daumen nach vorn)
function tHaltung(m) {
  const K = KNOCHEN.length, M = KNOCHEN.map(() => new THREE.Matrix4()), G = new Map([...m.gelenk].map(([n, v]) => [n, v.clone()]));
  const drehen = (wurzel, um, q) => { const D = new THREE.Matrix4().makeTranslation(um.x, um.y, um.z).multiply(new THREE.Matrix4().makeRotationFromQuaternion(q)).multiply(new THREE.Matrix4().makeTranslation(-um.x, -um.y, -um.z));
    for (const n of KNOCHEN) if (unter(n, wurzel)) { M[KI.get(n)].premultiply(D); G.get(n)?.applyMatrix4(D); } };
  for (const s of SEITEN) {
    const x = V(s === 'Left' ? 1 : -1, 0, 0);
    for (const [von, bis] of [['Arm', 'ForeArm'], ['ForeArm', 'Hand']]) drehen(s + von, G.get(s + von).clone(), new THREE.Quaternion().setFromUnitVectors(G.get(s + bis).clone().sub(G.get(s + von)).normalize(), x));
    const rahmen = (d, t) => { const X = d.clone().normalize(), Z = t.clone().addScaledVector(X, -t.dot(X)).normalize(), Y = V().crossVectors(Z, X); return new THREE.Matrix4().makeBasis(X, Y, Z); };
    const h = G.get(s + 'Hand'), ist = rahmen(G.get(s + 'HandMiddle1').clone().sub(h), G.get(s + 'HandIndex1').clone().sub(G.get(s + 'HandPinky1'))), soll = rahmen(x, V(0, 0, 1));
    const q = new THREE.Quaternion().setFromRotationMatrix(soll.multiply(ist.transpose()));
    // Verdrehung um die Armachse zur Hälfte schon im Unterarm (sonst schnürt das Handgelenk ein)
    const roll = new THREE.Quaternion(q.x, 0, 0, q.w).normalize(), halb = new THREE.Quaternion().slerp(roll, 0.5);
    console.log(`  ${s}: Hand verdreht ${(2 * Math.acos(Math.min(1, Math.abs(q.w))) * 180 / Math.PI).toFixed(0)}°, davon um den Arm ${(2 * Math.acos(Math.min(1, Math.abs(roll.w))) * 180 / Math.PI).toFixed(0)}°`);
    drehen(s + 'ForeArm', G.get(s + 'ForeArm').clone(), halb);
    drehen(s + 'Hand', G.get(s + 'Hand').clone(), q.clone().multiply(halb.clone().invert()));
  }
  const nm = M.map(x => new THREE.Matrix3().getNormalMatrix(x)), p = V(), a = V(), na = V();
  for (const t of m.teile) for (let i = 0; i < t.P.length / 3; i++) { a.set(0, 0, 0); na.set(0, 0, 0);
    for (let k = 0; k < K; k++) { const w = t.W[i * K + k]; if (w <= 0) continue; a.addScaledVector(p.fromArray(t.P, i * 3).applyMatrix4(M[k]), w); na.addScaledVector(p.fromArray(t.N, i * 3).applyMatrix3(nm[k]), w); }
    a.toArray(t.P, i * 3); na.normalize().toArray(t.N, i * 3); }
  m.gelenk = G;
}

// ---------- vereinfachen. fest(x, y, z) → Ecke bleibt unverändert (Gesicht)
function vereinfachen(t, ziel, fest = null) {
  if (t.I.length / 3 <= ziel) return;
  const n = t.P.length / 3, attr = new Float32Array(n * 5); for (let i = 0; i < n; i++) attr.set([t.U[i * 2], t.U[i * 2 + 1], t.N[i * 3], t.N[i * 3 + 1], t.N[i * 3 + 2]], i * 5);
  const sperre = fest ? Uint8Array.from({ length: n }, (_, i) => fest(t.P[i * 3], t.P[i * 3 + 1], t.P[i * 3 + 2]) ? 1 : 0) : null;
  const [neu] = MeshoptSimplifier.simplifyWithAttributes(t.I, t.P, 3, attr, 5, [0.6, 0.6, 0.15, 0.15, 0.15], sperre, Math.floor(ziel) * 3, 0.2, []);
  t.I = neu;
}
// zusammenhängende Teile eines Netzes (Ecken gleicher Lage gelten als verbunden): Listen von Index-Stellen in t.I
function zusammenhang(t) {
  const n = t.P.length / 3, par = Int32Array.from({ length: n }, (_, i) => i), f = x => { while (par[x] !== x) x = par[x] = par[par[x]]; return x; };
  const lage = new Map(); for (let i = 0; i < n; i++) { const s = `${t.P[i * 3].toFixed(6)},${t.P[i * 3 + 1].toFixed(6)},${t.P[i * 3 + 2].toFixed(6)}`; if (lage.has(s)) par[f(i)] = f(lage.get(s)); else lage.set(s, i); }
  for (let k = 0; k < t.I.length; k += 3) { par[f(t.I[k])] = f(t.I[k + 1]); par[f(t.I[k + 1])] = f(t.I[k + 2]); }
  const teile = new Map(); for (let k = 0; k < t.I.length; k++) { const w = f(t.I[k]); (teile.get(w) ?? teile.set(w, []).get(w)).push(k); }
  return [...teile.values()];
}
// Haarkarten: zusammenhängende Teile; nur den Anteil `anteil` behalten (große bevorzugt, gleichmäßig verteilt), die übrigen Karten quer etwas breiter
function karten(t, anteil, groesser = 1) {
  const teile = zusammenhang(t).map((stellen, nr) => { const tris = stellen.filter(x => x % 3 === 0); return { tris, nr, flaeche: tris.reduce((s, k) => s + new THREE.Triangle(...[0, 1, 2].map(j => V().fromArray(t.P, t.I[k + j] * 3))).getArea(), 0) }; });
  const alle = teile, max = Math.max(...alle.map(e => e.flaeche));
  alle.forEach(e => { e.rang = 0.5 * e.flaeche / max + ((e.nr * 0.6180339887) % 1); });
  const bleibt = alle.sort((a, b) => b.rang - a.rang).slice(0, Math.max(1, Math.round(alle.length * anteil)));
  if (groesser !== 1) for (const e of bleibt) { const ecken = new Set(e.tris.flatMap(k => [t.I[k], t.I[k + 1], t.I[k + 2]])), c = V(); for (const i of ecken) c.add(V().fromArray(t.P, i * 3)); c.divideScalar(ecken.size);
    for (const i of ecken) V().fromArray(t.P, i * 3).sub(c).multiplyScalar(groesser).add(c).toArray(t.P, i * 3); }
  t.I = Uint32Array.from(bleibt.flatMap(e => e.tris.flatMap(k => [t.I[k], t.I[k + 1], t.I[k + 2]])));
}

// ---------- Texturen
const bildVon = t => Buffer.from(t.material.getBaseColorTexture().getImage());
async function roh(quelle, b, h) { return sharp(quelle).resize(b, h, { fit: 'fill', kernel: 'lanczos3' }).ensureAlpha().raw().toBuffer(); }
// Farbe in durchsichtige Texel auslaufen lassen (keine hellen Säume beim Verkleinern)
function auslaufen(px, b, h, runden = 12) {
  const voll = Uint8Array.from({ length: b * h }, (_, i) => px[i * 4 + 3] > 40 ? 1 : 0); let s = [0, 0, 0], z = 0;
  for (let i = 0; i < b * h; i++) if (voll[i]) { for (let k = 0; k < 3; k++) s[k] += px[i * 4 + k]; z++; }
  for (let r = 0; r < runden; r++) { const neu = [];
    for (let y = 0; y < h; y++) for (let x = 0; x < b; x++) { const i = y * b + x; if (voll[i]) continue; const f = [0, 0, 0]; let n = 0;
      for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) { const X = x + dx, Y = y + dy; if (X < 0 || Y < 0 || X >= b || Y >= h || !voll[Y * b + X]) continue; for (let k = 0; k < 3; k++) f[k] += px[(Y * b + X) * 4 + k]; n++; }
      if (n) neu.push([i, f.map(v => v / n)]); }
    for (const [i, f] of neu) { px.set(f.map(Math.round), i * 4); voll[i] = 1; } }
  for (let i = 0; i < b * h; i++) if (!voll[i]) px.set(s.map(v => Math.round(v / (z || 1))), i * 4);
}
const saat = s => () => (s = (s * 1664525 + 1013904223) >>> 0) / 2 ** 32;
// selbst gemaltes Auge (Nr. 10): Lederhaut, braune Iris mit Fasern, Pupille, kleiner Glanzpunkt
function augeMalen(g = 256) {
  const px = Buffer.alloc(g * g * 4), z = saat(7), fasern = Array.from({ length: 90 }, () => z());
  const stufe = (a, b, x) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); }, misch = (a, b, t) => a.map((v, i) => v + (b[i] - v) * t);
  for (let y = 0; y < g; y++) for (let x = 0; x < g; x++) {
    const u = (x + 0.5) / g - 0.5, v = (y + 0.5) / g - 0.5, r = Math.hypot(u, v), w = (Math.atan2(v, u) / (2 * Math.PI) + 0.5) * 90, f = fasern[Math.floor(w) % 90] * (1 - (w % 1)) + fasern[(Math.floor(w) + 1) % 90] * (w % 1);
    let c = misch([206, 196, 188], [168, 112, 104], stufe(0.24, 0.46, r)); c = c.map(q => q + (z() - 0.5) * 6);
    const iris = misch(misch([128, 84, 44], [72, 46, 26], stufe(0.09, 0.17, r)), [150, 110, 66], Math.max(0, f - 0.45) * 1.2 * (1 - stufe(0.13, 0.18, r)));
    const ring = misch(iris, [34, 22, 16], stufe(0.15, 0.185, r)); c = misch(ring, c, stufe(0.178, 0.2, r)); c = misch([8, 6, 5], c, stufe(0.062, 0.078, r));
    c = misch(c, [250, 250, 250], (1 - stufe(0.012, 0.026, Math.hypot(u + 0.055, v + 0.06))) * 0.85);
    px.set([...c.map(q => Math.max(0, Math.min(255, Math.round(q)))), 255], (y * g + x) * 4);
  }
  return px;
}
// Schatten des Oberlids (ersetzt die entfernten Schattennetze)
function lidschatten(px, g) { for (let y = 0; y < g; y++) { const v = (y + 0.5) / g, f = 1 - 0.42 * Math.max(0, Math.min(1, (0.52 - v) / 0.2)); for (let x = 0; x < g; x++) for (let k = 0; k < 3; k++) px[(y * g + x) * 4 + k] *= f; } return px; }

// Atlas: kacheln { x, y, b, h, bild (Buffer PNG/JPEG) | px (RGBA roh), faktor: [r,g,b] }, durchsichtig → Ausschnittmaske
async function atlas(breite, hoehe, kacheln, durchsichtig) {
  const gesamt = Buffer.alloc(breite * hoehe * 4);
  for (const k of kacheln) {
    const px = k.px ?? await roh(k.bild, k.b, k.h);
    if (k.faktor) for (let i = 0; i < px.length; i += 4) for (let c = 0; c < 3; c++) px[i + c] = Math.min(255, px[i + c] * k.faktor[c]);
    if (durchsichtig) auslaufen(px, k.b, k.h);
    for (let y = 0; y < k.h; y++) px.copy(gesamt, ((k.y + y) * breite + k.x) * 4, y * k.b * 4, (y + 1) * k.b * 4);
  }
  let s = sharp(gesamt, { raw: { width: breite, height: hoehe, channels: 4 } }); if (!durchsichtig) s = s.removeAlpha();
  return s.png({ compressionLevel: 9 }).toBuffer();
}
// Texturlage eines Teils in die Kachel verschieben (CC-Figuren: je Material eine eigene UDIM-Kachel, darum ganze Zahl abziehen)
function inKachel(t, k, B, H) {
  let mu = 0, mv = 0; const ecken = [...new Set(t.I)]; for (const i of ecken) { mu += t.U[i * 2]; mv += t.U[i * 2 + 1]; } const du = Math.floor(mu / ecken.length), dv = Math.floor(mv / ecken.length), rand = 0.5;
  for (let i = 0; i < t.U.length / 2; i++) { const u = Math.min(1, Math.max(0, t.U[i * 2] - du)), v = Math.min(1, Math.max(0, t.U[i * 2 + 1] - dv));
    t.U[i * 2] = (k.x + rand + u * (k.b - 2 * rand)) / B; t.U[i * 2 + 1] = (k.y + rand + v * (k.h - 2 * rand)) / H; }
}
// Augenbrauen-Karten (Nr. 10) in die Kopftextur malen: je Texel der Haut die nächste Karte (höchstens 6 mm), deren Farbe nach Deckung darüber – kostet keine Dreiecke und bleibt scharf
async function brauenMalen(px, brauen, kopf, g = 1024) {
  const { data: b, info } = await sharp(bildVon(brauen)).ensureAlpha().raw().toBuffer({ resolveWithObject: true });
  const gitter = new TriGrid(brauen.P, brauen.I, 0.008), kasten = new THREE.Box3(); for (const i of brauen.I) kasten.expandByPoint(V().fromArray(brauen.P, i * 3)); kasten.expandByScalar(0.006);
  const p = V();
  paintUV({ pixels: px, width: g, height: g, pos: kopf.P, uv: kopf.U, idx: kopf.I, shade: (x, y, z, r, gr, bl, out) => {
    if (!kasten.containsPoint(p.set(x, y, z))) return false; const t = gitter.closest([x, y, z], 0.006); if (!t) return false;
    const e = [0, 1, 2].map(j => brauen.I[t.tri * 3 + j]), u = e.reduce((s, i, j) => s + t.bary[j] * brauen.U[i * 2], 0), v = e.reduce((s, i, j) => s + t.bary[j] * brauen.U[i * 2 + 1], 0);
    const o = (Math.min(info.height - 1, Math.floor((v - Math.floor(v)) * info.height)) * info.width + Math.min(info.width - 1, Math.floor((u - Math.floor(u)) * info.width))) * 4, a = Math.min(0.9, b[o + 3] / 255 * 1.1);
    if (a <= 0.02) return false; out[0] = r + (b[o] - r) * a; out[1] = gr + (b[o + 1] - gr) * a; out[2] = bl + (b[o + 2] - bl) * a; return true; } });
  return px;
}
// Haut rund ums Auge leicht abdunkeln (ersetzt die Verschattungsnetze: sonst leuchtet der Lidrand weiß)
function lidrand(px, g, kopf, augenT) {
  const augen = augenT.flatMap(t => { const kaesten = [-1, 1].map(s => { const b = new THREE.Box3(); for (const i of t.I) if (Math.sign(t.P[i * 3]) === s) b.expandByPoint(V().fromArray(t.P, i * 3)); return b; }); return kaesten.filter(b => !b.isEmpty()).map(b => ({ c: b.getCenter(V()), r: b.getSize(V()).x / 2 })); });
  const p = V();
  paintUV({ pixels: px, width: g, height: g, pos: kopf.P, uv: kopf.U, idx: kopf.I, shade: (x, y, z, r, gr, bl, out) => {
    let d = 1e9; for (const a of augen) d = Math.min(d, p.set(x, y, z).distanceTo(a.c) - a.r); if (d > 0.005) return false;
    const t = Math.min(1, Math.max(0, d / 0.005)), f = 0.7 + 0.3 * t * t * (3 - 2 * t); out[0] = r * f; out[1] = gr * f * 0.98; out[2] = bl * f * 0.98; return true; } });
  return px;
}

// ---------- schreiben: Knochen ohne Drehung (wie die VRoid-Helden), je Atlas ein Netz
async function schreiben(m, atlanten, nrName, aus) {
  const doc = new Document(), buf = doc.createBuffer(), szene = doc.createScene('s'), knoten = new Map(), K = KNOCHEN.length;
  const acc = (typ, arr) => doc.createAccessor().setType(typ).setArray(arr).setBuffer(buf);
  const name = n => nrName === 'cc' ? CC_ZURUECK[n] : n;
  for (const n of KNOCHEN) { const e = eltern(n), p = m.gelenk.get(n); if (!p) throw new Error('Gelenk fehlt ' + n); const t = e ? p.clone().sub(m.gelenk.get(e)) : p; const kn = doc.createNode(name(n)).setTranslation(t.toArray()); knoten.set(n, kn); (e ? knoten.get(e) : szene).addChild(kn); }
  const haut = doc.createSkin('haut'), ibm = new Float32Array(K * 16);
  KNOCHEN.forEach((n, i) => { haut.addJoint(knoten.get(n)); const p = m.gelenk.get(n); new THREE.Matrix4().makeTranslation(-p.x, -p.y, -p.z).toArray(ibm, i * 16); }); haut.setInverseBindMatrices(acc('MAT4', ibm));
  for (const a of atlanten) {
    const P = [], N = [], U = [], J = [], W = [], I = []; let off = 0;
    for (const t of a.teile) { const neu = new Map();
      for (const i of t.I) { let j = neu.get(i); if (j === undefined) { j = off++; neu.set(i, j); P.push(...t.P.subarray(i * 3, i * 3 + 3)); N.push(...t.N.subarray(i * 3, i * 3 + 3)); U.push(...t.U.subarray(i * 2, i * 2 + 2));
        const z = []; for (let k = 0; k < K; k++) if (t.W[i * K + k] > 0.004) z.push([k, t.W[i * K + k]]); z.sort((x, y) => y[1] - x[1]); z.length = Math.min(4, z.length); const s = z.reduce((x, y) => x + y[1], 0);
        for (let k = 0; k < 4; k++) { J.push(z[k]?.[0] ?? 0); W.push(z[k] ? z[k][1] / s : 0); } }
        I.push(j); } }
    const tex = doc.createTexture(a.name).setImage(a.bild).setMimeType('image/png');
    const mat = doc.createMaterial(a.name).setBaseColorTexture(tex).setMetallicFactor(0).setRoughnessFactor(0.85).setDoubleSided(true); if (a.maske) mat.setAlphaMode('MASK').setAlphaCutoff(a.maske);
    const prim = doc.createPrimitive().setMaterial(mat).setIndices(acc('SCALAR', Uint32Array.from(I))).setAttribute('POSITION', acc('VEC3', Float32Array.from(P))).setAttribute('NORMAL', acc('VEC3', Float32Array.from(N)))
      .setAttribute('TEXCOORD_0', acc('VEC2', Float32Array.from(U))).setAttribute('JOINTS_0', acc('VEC4', Uint8Array.from(J))).setAttribute('WEIGHTS_0', acc('VEC4', Float32Array.from(W)));
    szene.addChild(doc.createNode(a.name).setMesh(doc.createMesh(a.name).addPrimitive(prim)).setSkin(haut));
  }
  await io.write(aus, doc);
}

// ---------- je Figur
// Zieldreiecke je Teil (Augen je 320 und Wimpern 1200 bleiben unverändert); zusammen höchstens 25 000
const ZIELE = {
  nr10: { kopf: 6000, rumpf: 1400, arm: 3700, bein: 250, naegel: 300, kleider: [2900, 1600], haar: 4300 },
  nr13: { kopf: 7500, rumpf: 1700, arm: 4600, bein: 300, naegel: 450, kleider: [3500, 3300, 1850] },
  nr16: { kopf: 7500, rumpf: 1200, arm: 4500, naegel: 400, kleider: [3700, 3900, 2200] },
};
const gesichtFest = m => { const auge = m.gelenk.get('Head'); let zmax = -1e9; const kopf = m.teile.find(t => /Skin_Head|Material_229$/.test(t.mat)); for (const i of kopf.I) zmax = Math.max(zmax, kopf.P[i * 3 + 2]);
  return (x, y, z) => z > zmax - 0.065 && Math.abs(x) < 0.062 && y > auge.y - 0.055 && y < auge.y + 0.1; };   // Augen, Nase, Mund
// Augen: je Seite das gewölbtere Netz (Hornhaut) behalten
function augen(m) {
  if (m.teile.some(t => /^Std_Cornea_R$/.test(t.mat))) return [teil(m, /^Std_Cornea_R$/), teil(m, /^Std_Cornea_L$/)];
  // Nr. 10: ein Netz mit vier Schalen → je Seite die am weitesten vorn reichende, Texturlage durch Blick von vorn
  const t = teil(m, /Material_152$/), schalen = zusammenhang(t).map(stellen => stellen.map(k => t.I[k]));
  const info = schalen.map(I => { const b = new THREE.Box3(); for (const i of I) b.expandByPoint(V().fromArray(t.P, i * 3)); return { I, b }; });
  const wahl = [-1, 1].map(s => info.filter(e => Math.sign(e.b.getCenter(V()).x) === s).sort((a, b) => b.b.max.z - a.b.max.z)[0]);
  for (const e of wahl) { const c = e.b.getCenter(V()), g = e.b.getSize(V()), R = Math.max(g.x, g.y) / 2; for (const i of new Set(e.I)) { t.U[i * 2] = 0.5 + (t.P[i * 3] - c.x) / (2 * R); t.U[i * 2 + 1] = 0.5 - (t.P[i * 3 + 1] - c.y) / (2 * R); } }
  t.I = Uint32Array.from(wahl.flatMap(e => e.I));
  return [t];
}

async function bauen(nr, ausDir) {
  console.log(nr);
  const m = await lesen(nr), cc = nr !== 'nr10';
  if (!cc) await fingerUebernehmen(m);
  const T = re => teil(m, re);
  const kopf = T(cc ? /^Std_Skin_Head$/ : /Material_229$/), rumpf = T(cc ? /^Std_Skin_Body$/ : /Material_230$/), arm = T(cc ? /^Std_Skin_Arm$/ : /Material_231$/), bein = T(cc ? /^Std_Skin_Leg$/ : /Material_232$/);
  const naegel = T(cc ? /^Std_Nails$/ : /Material_233$/), wimpern = T(cc ? /^Std_Eyelash$/ : /Material_235$/), augenT = augen(m);
  const neu = cc ? null : await hoseUndStiefel(m, [rumpf, bein]);
  const kleider = neu ? [neu.hose, neu.stiefel] : (nr === 'nr13' ? [/^Biker_Vest$/, /^Biker_Jeans$/, /^Boots$/] : [/^Open_collar/, /^Pants$/, /^Boots$/]).map(T);
  dreieckeFiltern(naegel, c => c.y > 0.4);   // Zehennägel stecken in den Stiefeln
  if (neu) {   // Nr. 10: Rumpfhaut unter dem Bund weg; vom Bein bleibt nur ein nach innen gezogener Ring zwischen Hosensaum und Stiefelschaft (sonst sähe man beim Abknicken hindurch)
    let saum = 1e9, schaft = -1e9; for (const i of neu.hose.I) saum = Math.min(saum, neu.hose.P[i * 3 + 1]); for (const i of neu.stiefel.I) schaft = Math.max(schaft, neu.stiefel.P[i * 3 + 1]);
    dreieckeFiltern(rumpf, c => c.y > neu.bund - 0.09); dreieckeFiltern(bein, c => c.y > saum - 0.05 && c.y < schaft + 0.04); abheben(bein, -0.012);
    console.log(`  Hosensaum ${saum.toFixed(3)} m, Stiefelschaft ${schaft.toFixed(3)} m`);
  }
  // Nr. 16: die Beine stecken ganz in Hose und Stiefeln (das Hautnetz stach in der Quelle durch) → weg; sonst nur wirklich verdeckte Haut
  const haut = !cc ? [] : nr === 'nr16' ? [rumpf, arm] : [rumpf, arm, bein];
  if (cc) console.log('  verdeckte Haut entfernt (Rumpf, Arme, Beine):', haut.map(h => verdecktesEntfernen(h, kleider)).join(', '));
  if (nr === 'nr16') { unterschieben(kleider[1], kleider[0], 0.012); unterschieben(rumpf, kleider[0], 0.012, i => rumpf.meist[i] === 1); abheben(kleider[0], 0.004); }
  if (cc) {   // Rumpfhaut unterhalb des Hosenbunds liegt ganz in der Hose (stach sonst beim Gehen durch); Nr. 16: der untere Hemdknopf stand schräg vom Stoff ab
    let bund = -1e9; for (const i of kleider[1].I) bund = Math.max(bund, kleider[1].P[i * 3 + 1]); dreieckeFiltern(rumpf, c => c.y > bund - 0.05);
    if (nr === 'nr16') { const h = kleider[0], weg = new Set(zusammenhang(h).filter(t => t.length < 600 && t.every(x => h.P[h.I[x] * 3 + 1] < 1.14)).flat()); h.I = h.I.filter((_, x) => !weg.has(x)); console.log('  unterster Hemdknopf entfernt:', weg.size / 3, 'Dreiecke'); }
  }
  tHaltung(m);
  const kopfBild = { px: lidrand(await roh(bildVon(kopf), 1024, 1024), 1024, kopf, augenT) };
  if (!cc) await brauenMalen(kopfBild.px, T(/^eyebrows$/), kopf);
  const fest = gesichtFest(m), D = ZIELE[nr];
  vereinfachen(kopf, D.kopf, fest); vereinfachen(rumpf, D.rumpf); vereinfachen(arm, D.arm); if (D.bein) vereinfachen(bein, D.bein); vereinfachen(naegel, D.naegel); kleider.forEach((t, i) => vereinfachen(t, D.kleider[i]));
  // ---- Atlanten
  const atlanten = [];
  const mach = async (name, B, H, liste, maske = 0) => { const kacheln = [], teile = [];
    for (const [x, y, b, h, quelle, ts] of liste) { const kachel = { x, y, b, h, ...quelle }; kacheln.push(kachel); for (const t of ts) { inKachel(t, kachel, B, H); teile.push(t); } }
    atlanten.push({ name, teile, maske, bild: await atlas(B, H, kacheln, !!maske) }); };
  const augePx = cc ? await roh(bildVon(T(/^Std_Eye_R$/)), 256, 256) : augeMalen(256);
  let nagel = cc ? { bild: bildVon(naegel) } : null;
  if (!cc) { const q = bildVon(teil(m.nagelSpender, /^Std_Nails$/)), a = await sharp(bildVon(arm)).stats(), b = await sharp(q).stats(); nagel = { bild: q, faktor: [0, 1, 2].map(i => a.channels[i].mean / b.channels[i].mean) }; }   // Nagelbild der Spenderfigur auf den Hautton von Nr. 10 abgestimmt
  await mach('kopf', 1280, 1024, [[0, 0, 1024, 1024, kopfBild, [kopf]], [1024, 0, 256, 256, { px: lidschatten(augePx, 256) }, augenT], [1024, 256, 256, 256, nagel, [naegel]]]);
  if (nr === 'nr10') {
    await mach('koerper', 1792, 768, [[0, 0, 768, 768, { bild: bildVon(arm) }, [arm]], [768, 0, 768, 768, { bild: bildVon(rumpf) }, [rumpf]], [1536, 0, 256, 256, { bild: bildVon(bein) }, [bein]]]);
    await mach('kleid', 1280, 768, [[0, 0, 768, 768, { bild: bildVon(kleider[0]) }, [kleider[0]]], [768, 0, 512, 512, { bild: bildVon(kleider[1]) }, [kleider[1]]]]);
    const h = T(/^Hair$/), b = T(/^Beard$/), d = T(/^Thin_Hair$/);
    karten(h, 0.55, 1.08); vereinfachen(h, D.haar); karten(b, 0.35, 1.38); vereinfachen(d, 160);
    console.log('  Haare', [h, b, d, wimpern].map(t => t.I.length / 3).join(', '));
    await mach('haar', 1280, 1024, [[0, 0, 768, 768, { bild: bildVon(h) }, [h]], [768, 0, 512, 512, { bild: bildVon(b) }, [b]], [768, 512, 256, 256, { bild: bildVon(d) }, [d]], [768, 768, 256, 256, { bild: bildVon(wimpern) }, [wimpern]]], 0.35);
  } else {
    const nr13 = nr === 'nr13';
    await mach('koerper', nr13 ? 1280 : 1024, 768, [[0, 0, 768, 768, { bild: bildVon(arm) }, [arm]], ...(nr13 ? [[768, 0, 512, 512, { bild: bildVon(rumpf) }, [rumpf]], [768, 512, 256, 256, { bild: bildVon(bein) }, [bein]]] : [[768, 0, 256, 256, { bild: bildVon(rumpf) }, [rumpf]]])]);
    await mach('kleid', 2048, 768, [[0, 0, 768, 768, { bild: bildVon(kleider[0]) }, [kleider[0]]], [768, 0, 768, 768, { bild: bildVon(kleider[1]) }, [kleider[1]]], [1536, 0, 512, 512, { bild: bildVon(kleider[2]) }, [kleider[2]]]], nr13 ? 0.5 : 0);
    await mach('haar', 512, 512, [[0, 0, 512, 512, { bild: bildVon(wimpern) }, [wimpern]]], 0.25);
  }
  fs.mkdirSync(ausDir, { recursive: true }); const aus = path.join(ausDir, nr + '_vorab.glb');
  await schreiben(m, atlanten, cc ? 'cc' : 'mixamo', aus);
  console.log(`  Dreiecke ${atlanten.flatMap(a => a.teile).reduce((s, t) => s + t.I.length / 3, 0)} (${atlanten.map(a => a.name + ' ' + a.teile.reduce((s, t) => s + t.I.length / 3, 0)).join(', ')}) → ${aus}`);
}

if (process.argv[1] && path.resolve(process.argv[1]) === new URL(import.meta.url).pathname) {
  const [wer = 'alle', aus = path.join(Q, 'bau')] = process.argv.slice(2);
  for (const nr of wer === 'alle' ? Object.keys(ZIELE) : wer.split(',')) await bauen(nr, aus);
}

// Soldatinnen (0.23.0): Zwischen-GLB für figur_bauen.mjs (Typ „mixamo“).
// Aufruf: node soldatin_vorab.mjs nr12|nr05 [aus.glb]      Quellen: ~/code/zombi3d-quellen/soldatin/dl/, Ausgabe …/soldatin/bau/<nr>_vorab.glb
//   nr12 („Modern Tactical Female Character“ von ItsKrish7, CC BY 4.0): 282 000 Dreiecke OHNE Skelett. Ablauf: drei Teilnetze verbinden, 1,75 m, Füße auf 0 → vereinfachen
//        (Kopf und Hände geschont, UV-Lage zählt mit) → Skelett der Spenderin Susi (eigene VRoid-Figur, kanonische Mixamo-Namen) auf die ausgemessenen Gelenke von Nr. 12 setzen (A-Haltung)
//        → Spendernetz in dieselbe Haltung bringen → Hautgewichte vom nächsten Spenderdreieck übernehmen (gewichte.mjs; Arme, Beine und Rumpf getrennt, damit die Hand neben der Hüfte
//        keine Hüftgewichte bekommt) → glätten → Kopf fest am Kopfknochen → Gefechtshelm (eigenes einfaches Netz) → Gesichtsbemalung (gesicht.mjs).
//   nr05 („Game Ready Low Poly Tactical Character“ von DanlyVostok, CC BY 4.0): Mixamo-Skelett vorhanden; die beiden Augen hängen ohne Haut an Augenknochen → bekommen eine Haut
//        (basis.mjs verwirft Netze ohne Haut), Texturen 4096 → 2048, Gesichtsbemalung.
import fs from 'node:fs';
import path from 'node:path';
import os from 'node:os';
import * as THREE from 'three';
import sharp from 'sharp';
import { NodeIO, Document } from '@gltf-transform/core';
import { ALL_EXTENSIONS } from '@gltf-transform/extensions';
import { prune } from '@gltf-transform/functions';
import { MeshoptDecoder, MeshoptSimplifier } from 'meshoptimizer';
import { transferWeights, buildAdjacency, smoothWeights, topFour } from './gewichte.mjs';
import { unwrapByProjection, backen } from './atlas.mjs';
import { gesichtMalen, GESICHT } from './gesicht.mjs';

const Q = path.join(os.homedir(), 'code/zombi3d-quellen/soldatin'), HIER = path.dirname(new URL(import.meta.url).pathname);
const SPENDER = path.join(HIER, '../../zombi3d/client/modelle/figuren/susi.glb');
await Promise.all([MeshoptDecoder.ready, MeshoptSimplifier.ready]); MeshoptSimplifier.useExperimentalFeatures = true;
const io = new NodeIO().registerExtensions(ALL_EXTENSIONS).registerDependencies({ 'meshopt.decoder': MeshoptDecoder });
const V = (x, y, z) => new THREE.Vector3(x, y, z), sp = v => V(-v.x, v.y, v.z);

// ---------- Nr. 12: Maße (Meter, Figur 1,75 m, Blick +Z, links = +X), an Querschnitten und Bildern ausgemessen; rechts = gespiegelt
const HOEHE12 = 1.75;
const G12 = {
  Hips: V(0, 0.955, -0.015), Spine: V(0, 1.03, -0.008), Spine1: V(0, 1.15, 0), Spine2: V(0, 1.27, -0.015), Neck: V(0, 1.465, -0.03), Head: V(0, 1.545, -0.015),
  Shoulder: V(0.03, 1.42, -0.035), Arm: V(0.165, 1.39, -0.05), ForeArm: V(0.222, 1.19, -0.068), Hand: V(0.33, 0.985, -0.014),
  UpLeg: V(0.095, 0.90, -0.02), Leg: V(0.118, 0.53, -0.04), Foot: V(0.153, 0.10, -0.075), ToeBase: V(0.168, 0.025, 0.045),
};
const SPITZE12 = V(0.392, 0.80, 0.027), DAUMENSEITE12 = V(0, 0, 1);   // Spitze des Mittelfingers; Daumen zeigt nach vorn (Handfläche zum Oberschenkel)
const KINN = [1.49, 1.53];        // darüber gehört alles (Gesicht, Haare) fest zum Kopf
const ACHSEL = 1.235, SCHRITT = 0.845;
// Trennlinie Arm/Rumpf unterhalb der Achsel: x-Wert je Höhe (zwischen Rumpf mit Gürteltaschen und Arm gemessen)
const TRENN = [[0.70, 0.30], [0.84, 0.30], [0.87, 0.29], [0.90, 0.28], [0.93, 0.27], [0.96, 0.26], [0.99, 0.25], [1.02, 0.238], [1.05, 0.225], [1.08, 0.209], [1.11, 0.166], [1.14, 0.153], [1.17, 0.152], [1.20, 0.15], [1.235, 0.145]];
const trenn = y => { if (y <= TRENN[0][0]) return TRENN[0][1]; for (let i = 1; i < TRENN.length; i++) if (y <= TRENN[i][0]) { const [a, b] = [TRENN[i - 1], TRENN[i]]; return a[1] + (b[1] - a[1]) * (y - a[0]) / (b[0] - a[0]); } return TRENN.at(-1)[1]; };
const ZIEL12 = { gesicht: 4600, kopf: 2200, hand: 1700, rest: 13600 };   // Dreiecke je Bereich (zusammen < 25 000)
const GLATT12 = 6, SCHULTER12 = 14, SCHLUESSEL12 = +(process.env.SCHLUESSEL ?? 0.5), BILD12 = 2048;   // SCHLUESSEL12 = Anteil des Schlüsselbein-Gewichts, der bleibt   // Glättungsschritte der Gewichte; Kantenlänge des neu gebackenen Bildes (figur_bauen verkleinert auf 1024)

// E13: Schulterkappe (siehe nr12): Wirkradius innen/außen um das Schultergelenk, Oberarm-Anteil von t0 bis t1 m entlang des Arms, Schlüsselbein-Anteil darüber, Glättung
const SK = { innen: 0.10, aussen: 0.17, t0: -0.04, t1: 0.08, schl: 0.45, glatt: 14 };
const SEITEN = ['Left', 'Right'], FINGER = ['Thumb', 'Index', 'Middle', 'Ring', 'Pinky'];
const KNOCHEN = ['Hips', 'Spine', 'Spine1', 'Spine2', 'Neck', 'Head', ...SEITEN.flatMap(s => [s + 'Shoulder', s + 'Arm', s + 'ForeArm', s + 'Hand', ...FINGER.flatMap(f => [1, 2, 3].map(g => `${s}Hand${f}${g}`)), s + 'UpLeg', s + 'Leg', s + 'Foot', s + 'ToeBase'])];
const ELTERN = n => { const m = /^(Left|Right)(.*)$/.exec(n); if (!m) return { Spine: 'Hips', Spine1: 'Spine', Spine2: 'Spine1', Neck: 'Spine2', Head: 'Neck' }[n] ?? null;
  const [, s, t] = m, f = /^Hand(\w+?)(\d)$/.exec(t); if (f) return f[2] === '1' ? s + 'Hand' : `${s}Hand${f[1]}${+f[2] - 1}`;
  return { Shoulder: 'Spine2', Arm: s + 'Shoulder', ForeArm: s + 'Arm', Hand: s + 'ForeArm', UpLeg: 'Hips', Leg: s + 'UpLeg', Foot: s + 'Leg', ToeBase: s + 'Foot' }[t]; };
const KIND = { Hips: 'Spine', Spine: 'Spine1', Spine1: 'Spine2', Spine2: 'Neck', Neck: 'Head', Shoulder: 'Arm', Arm: 'ForeArm', ForeArm: 'Hand', UpLeg: 'Leg', Leg: 'Foot', Foot: 'ToeBase' };

// ---------- Netz lesen: alle Teilnetze in Weltlage zu einem (Lage, Normale, UV, Indizes)
function netzLesen(doc) {
  const P = [], N = [], U = [], I = []; let off = 0;
  for (const n of doc.getRoot().listNodes()) { const m = n.getMesh(); if (!m) continue; const W = n.getWorldMatrix();
    for (const p of m.listPrimitives()) { const pos = p.getAttribute('POSITION'), nor = p.getAttribute('NORMAL'), uv = p.getAttribute('TEXCOORD_0'), e = [0, 0, 0], u = [0, 0];
      for (let i = 0; i < pos.getCount(); i++) { pos.getElement(i, e); P.push(W[0] * e[0] + W[4] * e[1] + W[8] * e[2] + W[12], W[1] * e[0] + W[5] * e[1] + W[9] * e[2] + W[13], W[2] * e[0] + W[6] * e[1] + W[10] * e[2] + W[14]);
        nor.getElement(i, e); N.push(W[0] * e[0] + W[4] * e[1] + W[8] * e[2], W[1] * e[0] + W[5] * e[1] + W[9] * e[2], W[2] * e[0] + W[6] * e[1] + W[10] * e[2]); uv.getElement(i, u); U.push(u[0], u[1]); }
      for (const i of p.getIndices().getArray()) I.push(i + off); off += pos.getCount(); } }
  return { P: Float32Array.from(P), N: Float32Array.from(N), U: Float32Array.from(U), I: Uint32Array.from(I) };
}
// Gleiche Ecken (Lage + UV) zusammenlegen, unbenutzte entfernen
function verschweissen({ P, N, U, I }) {
  const karte = new Map(), neu = new Uint32Array(P.length / 3), p = [], n = [], u = []; let z = 0;
  const benutzt = new Uint8Array(P.length / 3); for (const i of I) benutzt[i] = 1;
  for (let i = 0; i < P.length / 3; i++) { if (!benutzt[i]) continue; const k = `${Math.round(P[i * 3] * 1e5)},${Math.round(P[i * 3 + 1] * 1e5)},${Math.round(P[i * 3 + 2] * 1e5)},${Math.round(U[i * 2] * 1e5)},${Math.round(U[i * 2 + 1] * 1e5)}`;
    let j = karte.get(k); if (j === undefined) { j = z++; karte.set(k, j); p.push(P[i * 3], P[i * 3 + 1], P[i * 3 + 2]); n.push(0, 0, 0); u.push(U[i * 2], U[i * 2 + 1]); } neu[i] = j; n[j * 3] += N[i * 3]; n[j * 3 + 1] += N[i * 3 + 1]; n[j * 3 + 2] += N[i * 3 + 2]; }
  for (let i = 0; i < n.length; i += 3) { const l = Math.hypot(n[i], n[i + 1], n[i + 2]) || 1; n[i] /= l; n[i + 1] /= l; n[i + 2] /= l; }
  const idx = []; for (let t = 0; t < I.length; t += 3) { const a = neu[I[t]], b = neu[I[t + 1]], c = neu[I[t + 2]]; if (a !== b && b !== c && a !== c) idx.push(a, b, c); }
  return { P: Float32Array.from(p), N: Float32Array.from(n), U: Float32Array.from(u), I: Uint32Array.from(idx) };
}
// ---------- Spenderin: Ruhelage des Netzes (Körper, Kleid, Schuhe, Gesichtshaut – ohne Haare), Gewichte auf die 52 Standardknochen umgelegt
async function spenderLesen() {
  const doc = await io.read(SPENDER), root = doc.getRoot(), idxK = new Map(KNOCHEN.map((n, i) => [n, i]));
  const P = [], J = [], W = [], I = []; let off = 0, gel = null;
  for (const n of root.listNodes()) { const m = n.getMesh(), haut = n.getSkin(); if (!m || !haut) continue;
    const gelenke = haut.listJoints(), ibm = haut.getInverseBindMatrices().getArray();
    const skm = gelenke.map((j, i) => new THREE.Matrix4().fromArray(j.getWorldMatrix()).multiply(new THREE.Matrix4().fromArray(ibm, i * 16)));
    const ziel = gelenke.map(j => { let k = j; while (k && !idxK.has(k.getName())) k = k.getParentNode(); return k && idxK.has(k.getName?.()) ? idxK.get(k.getName()) : 0; });   // Haar-, Brust-, Augenknochen → nächster Standardknochen darüber
    gel ??= new Map(gelenke.filter(j => idxK.has(j.getName())).map(j => [j.getName(), new THREE.Vector3().setFromMatrixPosition(new THREE.Matrix4().fromArray(j.getWorldMatrix()))]));
    for (const p of m.listPrimitives()) { if (!/Body_00_SKIN|Face_00_SKIN|Onepiece|Shoes/.test(p.getMaterial().getName())) continue;
      const pos = p.getAttribute('POSITION'), jj = p.getAttribute('JOINTS_0'), ww = p.getAttribute('WEIGHTS_0'), e = [0, 0, 0], j4 = [0, 0, 0, 0], w4 = [0, 0, 0, 0], v = new THREE.Vector3(), a = new THREE.Vector3();
      for (let i = 0; i < pos.getCount(); i++) { pos.getElement(i, e); jj.getElement(i, j4); ww.getElement(i, w4); a.set(0, 0, 0); let s = 0;
        for (let k = 0; k < 4; k++) if (w4[k] > 0) { a.addScaledVector(v.set(e[0], e[1], e[2]).applyMatrix4(skm[j4[k]]), w4[k]); s += w4[k]; }
        a.multiplyScalar(1 / (s || 1)); P.push(a.x, a.y, a.z);
        const zeile = new Map(); for (let k = 0; k < 4; k++) if (w4[k] > 0) zeile.set(ziel[j4[k]], (zeile.get(ziel[j4[k]]) ?? 0) + w4[k] / s);
        const z4 = [...zeile].sort((x, y) => y[1] - x[1]).slice(0, 4); for (let k = 0; k < 4; k++) { J.push(z4[k]?.[0] ?? 0); W.push(z4[k]?.[1] ?? 0); } }
      for (const i of p.getIndices().getArray()) I.push(i + off); off += pos.getCount(); } }
  return { P: Float32Array.from(P), J: Uint16Array.from(J), W: Float32Array.from(W), I: Uint32Array.from(I), gel };
}

// ---------- Nr. 12
// Ecken gleicher Lage zu einer (ohne UV): { P, I, gruppe }
function lageNetz(P, I) {
  const adj = buildAdjacency(P, I, 1e-5), p = new Float32Array(adj.nodeCount * 3); for (let i = 0; i < P.length / 3; i++) p.set(P.subarray(i * 3, i * 3 + 3), adj.group[i] * 3);
  const idx = []; for (let t = 0; t < I.length; t += 3) { const a = adj.group[I[t]], b = adj.group[I[t + 1]], c = adj.group[I[t + 2]]; if (a !== b && b !== c && a !== c) idx.push(a, b, c); }
  return { P: p, I: Uint32Array.from(idx) };
}
function kompakt({ P, I }) { const neu = new Int32Array(P.length / 3).fill(-1), p = []; let z = 0; const idx = I.map(i => { if (neu[i] < 0) { neu[i] = z++; p.push(P[i * 3], P[i * 3 + 1], P[i * 3 + 2]); } return neu[i]; }); return { P: Float32Array.from(p), I: idx }; }
function normalen(P, I) { const N = new Float32Array(P.length);
  for (let t = 0; t < I.length; t += 3) { const a = I[t] * 3, b = I[t + 1] * 3, c = I[t + 2] * 3, ux = P[b] - P[a], uy = P[b + 1] - P[a + 1], uz = P[b + 2] - P[a + 2], vx = P[c] - P[a], vy = P[c + 1] - P[a + 1], vz = P[c + 2] - P[a + 2], n = [uy * vz - uz * vy, uz * vx - ux * vz, ux * vy - uy * vx];
    for (const e of [a, b, c]) { N[e] += n[0]; N[e + 1] += n[1]; N[e + 2] += n[2]; } }
  for (let i = 0; i < N.length; i += 3) { const l = Math.hypot(N[i], N[i + 1], N[i + 2]) || 1; N[i] /= l; N[i + 1] /= l; N[i + 2] /= l; } return N; }
const einfach = (netz, idx, ziel, sperre = null, fehler = 0.05) => MeshoptSimplifier.simplifyWithAttributes(idx, netz.P, 3, new Float32Array(netz.P.length / 3), 1, [0], sperre, Math.max(3, Math.floor(ziel) * 3), fehler, [])[0];

async function nr12(aus) {
  const quelle = await io.read(path.join(Q, 'dl/soldatin_nr12.glb')), hoch = netzLesen(quelle);
  { let ymin = 1e9, ymax = -1e9; for (let i = 1; i < hoch.P.length; i += 3) { ymin = Math.min(ymin, hoch.P[i]); ymax = Math.max(ymax, hoch.P[i]); }
    const sc = HOEHE12 / (ymax - ymin); for (let i = 0; i < hoch.P.length; i += 3) { hoch.P[i] *= sc; hoch.P[i + 1] = (hoch.P[i + 1] - ymin) * sc; hoch.P[i + 2] *= sc; } }
  // -- vereinfachen (Ecken nur nach Lage verbunden, die alte UV-Lage zählt nicht mehr): erst alles auf 70 000, dann je Bereich (Kopf, Hände, Rest); Ecken an den Bereichsgrenzen bleiben stehen
  let netz = lageNetz(hoch.P, hoch.I); const roh = hoch.I.length / 3;
  const hand = G12.Hand, handAchse = SPITZE12.clone().sub(hand).normalize();
  { const fest = new Uint8Array(netz.P.length / 3); for (let i = 0; i < fest.length; i++) { const x = netz.P[i * 3], y = netz.P[i * 3 + 1], z = netz.P[i * 3 + 2]; fest[i] = y > KINN[0] && z > 0.015 && y < 1.68 && Math.abs(x) < 0.085 ? 1 : 0; }   // Gesicht bleibt im ersten Durchgang unberührt
    netz.I = einfach(netz, netz.I, 90000, fest); netz = kompakt(netz); }
  const bereich = (x, y, z) => y > KINN[0] ? (z > 0.015 && y < 1.68 && Math.abs(x) < 0.085 ? 4 : 0) : (V(Math.abs(x), y, z).sub(hand).dot(handAchse) > 0.005 && Math.abs(x) > trenn(y)) ? (x > 0 ? 1 : 2) : 3;   // 0 Kopf/Haare, 1/2 Hand, 3 Rest, 4 Gesicht
  if (HELM.an) { const inHelm = i => unterHelm(netz.P[i * 3], netz.P[i * 3 + 1], netz.P[i * 3 + 2]); netz.I = netz.I.filter((_, k) => { const t = k - k % 3; return !(inHelm(netz.I[t]) && inHelm(netz.I[t + 1]) && inHelm(netz.I[t + 2])); }); netz = kompakt(netz); }   // was der Helm verdeckt, fällt weg
  const teile = [[], [], [], [], []], maske = new Uint8Array(netz.P.length / 3), mitte = (t, k) => (netz.P[netz.I[t] * 3 + k] + netz.P[netz.I[t + 1] * 3 + k] + netz.P[netz.I[t + 2] * 3 + k]) / 3;
  for (let t = 0; t < netz.I.length; t += 3) { const r = bereich(mitte(t, 0), mitte(t, 1), mitte(t, 2)); for (let e = 0; e < 3; e++) { teile[r].push(netz.I[t + e]); maske[netz.I[t + e]] |= 1 << r; } }
  const sperre = maske.map(m => (m & (m - 1)) ? 1 : 0), zielT = [ZIEL12.kopf, ZIEL12.hand, ZIEL12.hand, ZIEL12.rest, ZIEL12.gesicht], vor = teile.map(t => t.length / 3);
  const neu = teile.map((t, r) => t.length / 3 > zielT[r] ? einfach(netz, Uint32Array.from(t), zielT[r], sperre) : Uint32Array.from(t));
  netz.I = Uint32Array.from(neu.flatMap(a => [...a])); netz = kompakt(netz); netz.N = normalen(netz.P, netz.I);
  console.log(`nr12: Dreiecke ${roh} → ${netz.I.length / 3} (Gesicht ${vor[4]} → ${neu[4].length / 3}, Kopf ${vor[0]} → ${neu[0].length / 3}, Hände ${vor[1]}/${vor[2]} → ${neu[1].length / 3}/${neu[2].length / 3}, Rest ${vor[3]} → ${neu[3].length / 3}), Ecken ${netz.P.length / 3}`);

  // -- Skelett: Spendergelenke → Gelenke von Nr. 12; je Knochen eine Abbildung M (Ruhelage Spenderin → Haltung von Nr. 12)
  const S = await spenderLesen(), d = n => S.gel.get(n), T = new Map(), M = new Map();
  const ziel = (n) => { const m = /^(Left|Right)(.*)$/.exec(n); if (!m) return G12[n].clone(); const g = G12[m[2]]; return g ? (m[1] === 'Left' ? g.clone() : sp(g)) : null; };
  const rahmen = (x, y) => { const X = x.clone().normalize(), Y = y.clone().addScaledVector(X, -y.dot(X)).normalize(), Z = new THREE.Vector3().crossVectors(X, Y); return new THREE.Matrix4().makeBasis(X, Y, Z); };
  for (const n of KNOCHEN) {
    const m = /^(Left|Right)(.*)$/.exec(n), seite = m?.[1], teil = m ? m[2] : n;
    if (/^Hand/.test(teil)) {   // Hand samt Fingern: starrer Block, Spender-Handrahmen (Finger längs, Daumenseite +Z) auf den gemessenen Handrahmen, Größe nach Handlänge
      const dh = d(seite + 'Hand'), dm = d(seite + 'HandMiddle3'), dLang = dm.clone().sub(dh).length() + 0.024, th = ziel(seite + 'Hand'), tSp = seite === 'Left' ? SPITZE12 : sp(SPITZE12);
      const Rd = rahmen(dm.clone().sub(dh), V(0, 0, 1)), Rt = rahmen(tSp.clone().sub(th), DAUMENSEITE12), R = Rt.clone().multiply(Rd.clone().transpose()), s = tSp.clone().sub(th).length() / dLang;
      const Mh = new THREE.Matrix4().makeTranslation(th.x, th.y, th.z).multiply(R).multiply(new THREE.Matrix4().makeScale(s, s, s)).multiply(new THREE.Matrix4().makeTranslation(-dh.x, -dh.y, -dh.z));
      M.set(n, Mh); T.set(n, d(n).clone().applyMatrix4(Mh)); continue;
    }
    const t = ziel(n); T.set(n, t);
    if (teil === 'ToeBase') { M.set(n, M.get(seite + 'Foot')); continue; }
    const R = new THREE.Quaternion(), kind = KIND[teil] ? (seite ?? '') + KIND[teil] : null; let s = 1;
    if (kind && teil !== 'Hips') { const dd = d(kind).clone().sub(d(n)), td = ziel(kind).sub(t); R.setFromUnitVectors(dd.clone().normalize(), td.clone().normalize()); s = td.length() / dd.length(); }
    if (teil === 'Hips') s = G12.UpLeg.x / d('LeftUpLeg').x; if (teil === 'Head') s = 1.08;
    M.set(n, new THREE.Matrix4().makeTranslation(t.x, t.y, t.z).multiply(new THREE.Matrix4().makeRotationFromQuaternion(R)).multiply(new THREE.Matrix4().makeScale(s, s, s)).multiply(new THREE.Matrix4().makeTranslation(-d(n).x, -d(n).y, -d(n).z)));
  }
  // -- Spendernetz in die Haltung von Nr. 12 bringen
  const Md = KNOCHEN.map(n => M.get(n)), dP = new Float32Array(S.P.length), v = new THREE.Vector3(), a = new THREE.Vector3();
  for (let i = 0; i < S.P.length / 3; i++) { a.set(0, 0, 0); for (let k = 0; k < 4; k++) { const w = S.W[i * 4 + k]; if (w > 0) a.addScaledVector(v.set(S.P[i * 3], S.P[i * 3 + 1], S.P[i * 3 + 2]).applyMatrix4(Md[S.J[i * 4 + k]]), w); } dP.set([a.x, a.y, a.z], i * 3); }
  // -- Klassen: Spenderdreiecke nach dem stärksten Knochen, Ziel-Ecken nach der Lage. 0 Rumpf, 1/2 Oberarm L/R, 3/4 Unterarm+Hand L/R, 5/6 Bein L/R
  const klasseK = KNOCHEN.map(n => { const m = /^(Left|Right)(.*)$/.exec(n); if (!m) return 0; const r = m[1] === 'Right' ? 1 : 0; return /^(UpLeg|Leg|Foot|ToeBase)$/.test(m[2]) ? 5 + r : m[2] === 'Arm' ? 1 + r : /^(ForeArm|Hand)/.test(m[2]) ? 3 + r : 0; });
  const dKl = new Uint8Array(S.I.length / 3);
  for (let t = 0; t < dKl.length; t++) { const sum = new Float32Array(7); for (let e = 0; e < 3; e++) { const i = S.I[t * 3 + e]; for (let k = 0; k < 4; k++) sum[klasseK[S.J[i * 4 + k]]] += S.W[i * 4 + k]; } dKl[t] = sum.indexOf(Math.max(...sum)); }
  const nV = netz.P.length / 3, tKl = new Uint8Array(nV);   // Ziel: 0 frei (Schulter/Brust über der Achsel), 1/2 Arm L/R (unter der Achsel), 5/6 Bein L/R, 7 Rumpf unter der Achsel
  for (let i = 0; i < nV; i++) { const x = netz.P[i * 3], y = netz.P[i * 3 + 1]; tKl[i] = y < ACHSEL && Math.abs(x) > trenn(y) ? (x > 0 ? 1 : 2) : y < SCHRITT ? (x > 0 ? 5 : 6) : y < ACHSEL ? 7 : 0; }
  const erlaubt = (vi, t) => { const k = tKl[vi], q = dKl[t]; return k === 0 ? true : k === 1 ? q === 1 || q === 3 : k === 2 ? q === 2 || q === 4 : k === 5 ? q === 5 || q === 0 : k === 6 ? q === 6 || q === 0 : q === 0 || q >= 5; };
  const B = KNOCHEN.length, tr = transferWeights({ tPos: netz.P, tNor: netz.N, dPos: dP, dIdx: S.I, dJoints: S.J, dWeights: S.W, boneCount: B, normalMinDot: 0.2, maxDist: 0.08, filter: erlaubt });
  let fern = 0, dmax = 0; for (const x of tr.dist) { if (x > 0.05) fern++; dmax = Math.max(dmax, x); }
  // -- glätten, dann feste Regeln: Kopf, Seitentrennung der Arme und Beine
  const adj = buildAdjacency(netz.P, netz.I, 1e-5);
  let W = smoothWeights({ weights: tr.weights, boneCount: B, adjacency: adj, iterations: GLATT12, lambda: 0.5 });
  { // Schultern zusätzlich glätten (sonst steht bei hoch gehobenem Arm eine Spitze): Maske = Nähe zum Schultergelenk
    const maske = new Float32Array(adj.nodeCount), sch = G12.Arm; for (let i = 0; i < netz.P.length / 3; i++) { const dAbst = Math.hypot(Math.abs(netz.P[i * 3]) - sch.x, netz.P[i * 3 + 1] - sch.y, netz.P[i * 3 + 2] - sch.z); maske[adj.group[i]] = 1 - Math.min(1, Math.max(0, (dAbst - 0.09) / 0.07)); }
    W = smoothWeights({ weights: W, boneCount: B, adjacency: adj, iterations: SCHULTER12, lambda: 0.5, mask: maske }); }
  const iK = n => KNOCHEN.indexOf(n), kopf = iK('Head'), stufe = (a0, b0, x) => { const t = Math.min(1, Math.max(0, (x - a0) / (b0 - a0))); return t * t * (3 - 2 * t); };
  for (let i = 0; i < nV; i++) { const y = netz.P[i * 3 + 1], o = i * B;
    const h = stufe(KINN[0], KINN[1], y); if (h > 0) { for (let b = 0; b < B; b++) W[o + b] *= 1 - h; W[o + kopf] += h; }
    if (tKl[i] === 5 || tKl[i] === 6 || tKl[i] === 1 || tKl[i] === 2) { const falsch = tKl[i] === 5 || tKl[i] === 1 ? 'Right' : 'Left'; let s = 0; for (let b = 0; b < B; b++) { if (KNOCHEN[b].startsWith(falsch)) W[o + b] = 0; s += W[o + b]; } if (s > 1e-6) for (let b = 0; b < B; b++) W[o + b] /= s; else W[o + iK('Hips')] = 1; } }
  // Schlüsselbein: ein Teil seines Gewichts geht an die Brust (die Schultern von Nr. 12 sind breiter als die der Spenderin – bei gehobenem Arm stand sonst die Schulterecke als Spitze hoch)
  // Schulterkappe (über dem Schultergelenk): hängt bei der schmalen Spenderin ganz am Oberarm und stellte sich beim Armheben als Spitze auf → dort bis zu 65 % des Oberarm-Gewichts ans Schlüsselbein
  for (const seite of SEITEN) { const ar = iK(seite + 'Arm'), sb = iK(seite + 'Shoulder'); for (let i = 0; i < nV; i++) { const w = W[i * B + ar] * 0.65 * stufe(G12.Arm.y - 0.035, G12.Arm.y + 0.03, netz.P[i * 3 + 1]); W[i * B + ar] -= w; W[i * B + sb] += w; } }
  for (const seite of SEITEN) { const sb = iK(seite + 'Shoulder'), br = iK('Spine2'); for (let i = 0; i < nV; i++) { const w = W[i * B + sb] * (1 - SCHLUESSEL12); W[i * B + sb] -= w; W[i * B + br] += w; } }
  // E13: Schulterkappe neu und glatt rechnen. Die übertragenen Gewichte ließen bei gehobenem Arm (Faustschlag) die Ecke über dem Gelenk mit dem Arm hochklappen – eine Spitze.
  // Jetzt nach der Lage: Oberarm-Anteil wächst erst unterhalb des Gelenks entlang der Armachse (t), darüber trägt das Schlüsselbein nur wenig, den Rest die Brust.
  { const roh = Float32Array.from(W);
    for (const seite of SEITEN) {
      const vz = seite === 'Left' ? 1 : -1, J = G12.Arm.clone(), E = G12.ForeArm.clone(); J.x *= vz; E.x *= vz; const achse = E.sub(J).normalize(), ar = iK(seite + 'Arm'), sb = iK(seite + 'Shoulder'), br = iK('Spine2');
      for (let i = 0; i < nV; i++) {
        const x = netz.P[i * 3], y = netz.P[i * 3 + 1], z = netz.P[i * 3 + 2]; if (x * vz <= 0 || y >= KINN[0]) continue;
        const d = Math.hypot(x - J.x, y - J.y, (z - J.z) * 0.8), m = 1 - stufe(SK.innen, SK.aussen, d); if (m <= 0) continue;
        const t = (x - J.x) * achse.x + (y - J.y) * achse.y + (z - J.z) * achse.z, o = i * B;
        const arm = stufe(SK.t0, SK.t1, t), schl = (1 - arm) * SK.schl * stufe(0.04, 0.16, x * vz);
        // nur die Anteile der drei beteiligten Knochen umverteilen (Kopf/Hals/Unterarm bleiben)
        const s = roh[o + ar] + roh[o + sb] + roh[o + br] + roh[o + iK('Spine1')];
        for (const [k, ziel] of [[ar, arm * s], [sb, schl * s], [br, (1 - arm - schl) * s], [iK('Spine1'), 0]]) W[o + k] = roh[o + k] * (1 - m) + ziel * m;
      }
    }
    const maske = new Float32Array(adj.nodeCount); for (let i = 0; i < nV; i++) maske[adj.group[i]] = netz.P[i * 3 + 1] < KINN[0] && Math.hypot(Math.abs(netz.P[i * 3]) - G12.Arm.x, netz.P[i * 3 + 1] - G12.Arm.y, netz.P[i * 3 + 2] - G12.Arm.z) < SK.aussen + 0.02 ? 1 : 0;
    W = smoothWeights({ weights: W, boneCount: B, adjacency: adj, iterations: SK.glatt, lambda: 0.5, mask: maske }); }
  const t4 = topFour(W, B, 0.02);
  console.log(`nr12: Gewichte übertragen, Abstand zum Spendernetz größer 5 cm bei ${fern} von ${nV} Ecken (größter ${(dmax * 100).toFixed(1)} cm)`);

  // -- neue Texturlage (Gesicht und Hände dichter) und Textur vom Ausgangsnetz umbacken
  const nT = netz.I.length / 3, dichte = new Float32Array(nT);
  for (let t = 0; t < nT; t++) { const r = bereich(mitte(t * 3, 0), mitte(t * 3, 1), mitte(t * 3, 2)), vorn = mitte(t * 3, 2) > 0.02 && mitte(t * 3, 1) < 1.70; dichte[t] = r === 4 ? 16 : r === 0 ? (vorn ? 3 : 1.2) : r === 3 ? 1 : 2; }
  const uw = unwrapByProjection({ pos: netz.P, idx: netz.I, weight: dichte, texSize: BILD12, padding: 5 });
  const qb = await sharp(Buffer.from(quelle.getRoot().listTextures()[0].getImage())).raw().toBuffer({ resolveWithObject: true });
  const t0 = Date.now(), gb = backen({ lo: uw, hi: { pos: hoch.P, uv: hoch.U, idx: hoch.I, pixels: qb.data, width: qb.info.width, height: qb.info.height, kanaele: qb.info.channels }, size: BILD12 });
  console.log(`nr12: ${uw.chartCount} Texturinseln, ${uw.texelsPerUnit.toFixed(0)} Texel/m, Ecken ${uw.pos.length / 3}, gebacken in ${((Date.now() - t0) / 1000).toFixed(0)} s, ohne Treffer ${gb.fehlt}`);
  const fertig = { P: uw.pos, U: uw.uv, I: uw.idx, N: new Float32Array(uw.pos.length), J: new Uint16Array(uw.src.length * 4), W: new Float32Array(uw.src.length * 4) };
  uw.src.forEach((s, i) => { fertig.N.set(netz.N.subarray(s * 3, s * 3 + 3), i * 3); fertig.J.set(t4.joints.subarray(s * 4, s * 4 + 4), i * 4); fertig.W.set(t4.weights.subarray(s * 4, s * 4 + 4), i * 4); });
  gesichtMalen(gb.pixels, BILD12, fertig, GESICHT.nr12);
  if (HELM.an) { let n = 0; for (let i = 0; i < fertig.P.length; i += 3) n += haarUnterHelm(fertig.P, i); console.log(`nr12: ${n} Haar-Ecken unter den Helm gedrückt`); }   // nach Backen und Bemalen (die rechnen mit der ursprünglichen Lage)
  const bild = new Uint8Array(await sharp(Buffer.from(gb.pixels), { raw: { width: BILD12, height: BILD12, channels: 4 } }).removeAlpha().png().toBuffer());

  // -- Dokument
  const doc = new Document(), buf = doc.createBuffer(), acc = (typ, arr) => doc.createAccessor().setType(typ).setArray(arr).setBuffer(buf), szene = doc.createScene('Soldatin');
  const mat = doc.createMaterial('haut').setBaseColorTexture(doc.createTexture('haut').setImage(bild).setMimeType('image/png')).setMetallicFactor(0).setRoughnessFactor(0.85);
  const knoten = new Map(); for (const n of KNOCHEN) { const e = ELTERN(n), t = T.get(n).clone(); if (e) t.sub(T.get(e)); const k = doc.createNode(n).setTranslation(t.toArray()); knoten.set(n, k); (e ? knoten.get(e) : szene).addChild(k); }
  const ibm = new Float32Array(B * 16); KNOCHEN.forEach((n, i) => new THREE.Matrix4().makeTranslation(-T.get(n).x, -T.get(n).y, -T.get(n).z).toArray(ibm, i * 16));
  const haut = doc.createSkin('haut').setInverseBindMatrices(acc('MAT4', ibm)); for (const n of KNOCHEN) haut.addJoint(knoten.get(n));
  const prim = doc.createPrimitive().setAttribute('POSITION', acc('VEC3', fertig.P)).setAttribute('NORMAL', acc('VEC3', fertig.N)).setAttribute('TEXCOORD_0', acc('VEC2', fertig.U))
    .setAttribute('JOINTS_0', acc('VEC4', fertig.J)).setAttribute('WEIGHTS_0', acc('VEC4', fertig.W)).setIndices(acc('SCALAR', fertig.I)).setMaterial(mat);
  const mesh = doc.createMesh('koerper').addPrimitive(prim);
  szene.addChild(doc.createNode('koerper').setMesh(mesh).setSkin(haut));
  let helmD = 0;
  if (HELM.an) {   // Gefechtshelm: eigenes Netz, fest am Kopf
    const helm = helmBauen(), hj = new Uint16Array(helm.P.length / 3 * 4), hw = new Float32Array(helm.P.length / 3 * 4); for (let i = 0; i < helm.P.length / 3; i++) { hj[i * 4] = kopf; hw[i * 4] = 1; } helmD = helm.I.length / 3;
    const hmat = doc.createMaterial('helm').setDoubleSided(true).setBaseColorTexture(doc.createTexture('helm').setImage(await helmTextur()).setMimeType('image/png')).setMetallicFactor(0).setRoughnessFactor(0.9);
    szene.addChild(doc.createNode('helm').setMesh(doc.createMesh('helm').addPrimitive(doc.createPrimitive().setAttribute('POSITION', acc('VEC3', helm.P)).setAttribute('NORMAL', acc('VEC3', helm.N)).setAttribute('TEXCOORD_0', acc('VEC2', helm.U))
      .setAttribute('JOINTS_0', acc('VEC4', hj)).setAttribute('WEIGHTS_0', acc('VEC4', hw)).setIndices(acc('SCALAR', helm.I)).setMaterial(hmat))).setSkin(haut));
  }
  await io.write(aus, doc); console.log('→', aus, (fs.statSync(aus).size / 1e6).toFixed(1), 'MB; Helm', helmD, 'Dreiecke');
  if (process.env.SPENDER_AUS) {   // Prüfhilfe: Spendernetz in der Haltung von Nr. 12 als eigene GLB (zum Übereinanderlegen)
    const d2 = new Document(), b2 = d2.createBuffer(); d2.createScene('s').addChild(d2.createNode('spender').setMesh(d2.createMesh('spender').addPrimitive(d2.createPrimitive().setAttribute('POSITION', d2.createAccessor().setType('VEC3').setArray(dP).setBuffer(b2)).setAttribute('NORMAL', d2.createAccessor().setType('VEC3').setArray(normalen(dP, S.I)).setBuffer(b2)).setIndices(d2.createAccessor().setType('SCALAR').setArray(S.I).setBuffer(b2)).setMaterial(d2.createMaterial('s').setBaseColorFactor([0.2, 0.6, 1, 1])))));
    await io.write(process.env.SPENDER_AUS, d2);
  }
}

// ---------- Gefechtshelm (eigenes Modell): Ellipsoid-Schale über dem Kopf von Nr. 12, vorn bis über die Brauen, seitlich bis zum Ohr, hinten tiefer; Rand leicht ausgestellt
const HELM = { an: process.env.HELM !== '0', mitte: V(0, 1.622, -0.008), rx: 0.127, ry: 0.128, rz: 0.146 };
// Höhe der Unterkante über der Helmmitte je Richtung (φ um die Hochachse, 0 = vorn): vorn über den Brauen, seitlich am Ohr, hinten tief
const helmKante = phi => { const c = Math.cos(phi); return c > 0 ? -0.035 + 0.07 * c * c : -0.035 - 0.035 * (-c) ** 0.8; };
// Liegt der Punkt oberhalb der Kante im Helm oder knapp darüber (Haarkuppe)? Dann verdeckt ihn der Helm bzw. er würde durchstechen
const unterHelm = (x, y, z) => { const { mitte, rx, ry, rz } = HELM, dx = x - mitte.x, dy = y - mitte.y, dz = z - mitte.z; return dy > helmKante(Math.atan2(dx, dz)) + 0.03 && (dx / rx) ** 2 + (dy / ry) ** 2 + (dz / rz) ** 2 < 1.3; };
// E13: Haare, die durch Schale oder Rand stechen würden, nach innen drücken: über der Kante ins Innere der Schale (Anteil HAAR_INNEN), darunter auf die Breite am Rand,
// die über HAAR_AUS Meter wieder in die ursprüngliche Weite übergeht. Gesicht und Ohren liegen ohnehin innerhalb und bleiben unberührt. Liefert 1, wenn verschoben.
const HAAR_INNEN = 0.92, HAAR_AUS = 0.06;
function haarUnterHelm(P, i) {
  const { mitte, rx, ry, rz } = HELM, x = P[i], y = P[i + 1], z = P[i + 2]; if (y < KINN[1]) return 0;
  const dx = x - mitte.x, dy = y - mitte.y, dz = z - mitte.z, k = helmKante(Math.atan2(dx, dz));
  if (dy >= k) {
    const r = Math.sqrt((dx / rx) ** 2 + (dy / ry) ** 2 + (dz / rz) ** 2); if (r <= HAAR_INNEN) return 0;
    const f = HAAR_INNEN / r; P[i] = mitte.x + dx * f; P[i + 1] = mitte.y + dy * f; P[i + 2] = mitte.z + dz * f; return 1;
  }
  const d = k - dy; if (d > HAAR_AUS) return 0;
  const q = Math.hypot(dx / rx, dz / rz), rand = Math.sqrt(Math.max(0, HAAR_INNEN ** 2 - (k / ry) ** 2)), erlaubt = rand + (d / HAAR_AUS) ** 1.5 * 0.5; if (q <= erlaubt) return 0;
  const f = erlaubt / q; P[i] = mitte.x + dx * f; P[i + 2] = mitte.z + dz * f; return 1;
}
function helmBauen() {
  const P = [], N = [], U = [], I = [], SEG = 28, RINGE = 9, { mitte, rx, ry, rz } = HELM;
  for (let r = 0; r <= RINGE; r++) for (let s = 0; s <= SEG; s++) {
    const phi = s / SEG * Math.PI * 2, yK = helmKante(phi) / ry, th0 = Math.acos(Math.max(-1, Math.min(1, yK))), th = th0 * r / RINGE;   // θ vom Scheitel (0) bis zur Kante
    const aus = r === RINGE ? 1.04 : 1, sx = Math.sin(th) * Math.sin(phi), sy = Math.cos(th), sz = Math.sin(th) * Math.cos(phi);
    P.push(mitte.x + rx * sx * aus, mitte.y + ry * sy, mitte.z + rz * sz * aus);
    const n = V(sx / rx, sy / ry, sz / rz).normalize(); N.push(n.x, n.y, n.z); U.push(s / SEG * 2, r / RINGE);
  }
  for (let r = 0; r < RINGE; r++) for (let s = 0; s < SEG; s++) { const a = r * (SEG + 1) + s, b = a + 1, c = a + SEG + 1, d = c + 1; if (r > 0) I.push(a, c, b); I.push(b, c, d); }
  // Innenseite der Kante (ein Ring nach innen bis an den Kopf), damit man nicht in eine hohle Schale sieht
  const o = P.length / 3;
  for (let s = 0; s <= SEG; s++) { const i = (RINGE * (SEG + 1) + s) * 3; P.push(mitte.x + (P[i] - mitte.x) * 0.8, P[i + 1] + 0.006, mitte.z + (P[i + 2] - mitte.z) * 0.8); N.push(0, -1, 0); U.push(s / SEG * 2, 1); }
  for (let s = 0; s < SEG; s++) { const a = RINGE * (SEG + 1) + s, b = a + 1, c = o + s, d = c + 1; I.push(a, c, b, b, c, d); }
  return { P: Float32Array.from(P), N: Float32Array.from(N), U: Float32Array.from(U), I: Uint32Array.from(I) };
}
// Helmbezug: selbst erzeugtes Flecktarn-Muster (Rauschen in vier Grüntönen), 128 × 128
async function helmTextur() {
  const G = 128, px = Buffer.alloc(G * G * 3), farben = [[62, 72, 48], [84, 92, 62], [48, 54, 40], [104, 100, 72]];
  let saat = 4711; const zufall = () => (saat = (saat * 1664525 + 1013904223) >>> 0) / 2 ** 32;
  const gitter = (n) => Array.from({ length: n * n }, zufall), g1 = gitter(8), g2 = gitter(16), g3 = gitter(32);
  const lies = (g, n, u, w) => { const x = u * n, y = w * n, x0 = Math.floor(x) % n, y0 = Math.floor(y) % n, x1 = (x0 + 1) % n, y1 = (y0 + 1) % n, fx = x - Math.floor(x), fy = y - Math.floor(y), s = t => t * t * (3 - 2 * t);
    return (g[y0 * n + x0] * (1 - s(fx)) + g[y0 * n + x1] * s(fx)) * (1 - s(fy)) + (g[y1 * n + x0] * (1 - s(fx)) + g[y1 * n + x1] * s(fx)) * s(fy); };
  for (let y = 0; y < G; y++) for (let x = 0; x < G; x++) { const u = x / G, w = y / G, n = lies(g1, 8, u, w) * 0.55 + lies(g2, 16, u, w) * 0.3 + lies(g3, 32, u, w) * 0.15, f = farben[n < 0.42 ? 2 : n < 0.52 ? 0 : n < 0.62 ? 1 : 3], k = (0.92 + 0.16 * lies(g3, 32, w, u)) * (y > G * 0.93 ? 0.55 : 1);   // unterste Zeilen = dunkler Randwulst
    px.set(f.map(c => Math.min(255, c * k)), (y * G + x) * 3); }
  return new Uint8Array(await sharp(px, { raw: { width: G, height: G, channels: 3 } }).png().toBuffer());
}

// ---------- Nr. 05: Augen häuten, Texturen verkleinern, Gesicht bemalen
async function nr05(aus) {
  const doc = await io.read(path.join(Q, 'dl/soldatin_nr05.glb')), root = doc.getRoot(), haut = root.listSkins()[0], gelenke = haut.listJoints(), buf = root.listBuffers()[0];
  const ibm = haut.getInverseBindMatrices().getArray();
  const hautKnoten = root.listNodes().find(n => n.getMesh() && n.getSkin()), eltern = hautKnoten.getParentNode();
  for (const n of root.listNodes()) { const m = n.getMesh(); if (!m || n.getSkin()) continue;
    let k = n; while (k && !(gelenke.includes(k) && /Head$|Head_\d+$/.test(k.getName()))) k = k.getParentNode(); if (!k) continue; const j = gelenke.indexOf(k);   // an den Kopf: die Augenknochen der Quelle haben keine Bindematrix (Einheitsmatrix)
    // Lage im Raum des Hautnetzes: p' = IBM⁻¹ … einfacher: Weltlage des Auges in den „Bindungsraum“ des Gelenks legen → p_bind = (Gelenkwelt · IBM)⁻¹ · Welt · p
    const zu = new THREE.Matrix4().fromArray(k.getWorldMatrix()).multiply(new THREE.Matrix4().fromArray(ibm, j * 16)).invert().multiply(new THREE.Matrix4().fromArray(n.getWorldMatrix())), nm = new THREE.Matrix3().getNormalMatrix(zu);
    for (const p of m.listPrimitives()) { const pos = p.getAttribute('POSITION'), nor = p.getAttribute('NORMAL'), P = Float32Array.from(pos.getArray()), N = nor ? Float32Array.from(nor.getArray()) : null, v = new THREE.Vector3(), z = pos.getCount();
      for (let i = 0; i < z; i++) { v.fromArray(P, i * 3).applyMatrix4(zu).toArray(P, i * 3); if (N) v.fromArray(N, i * 3).applyMatrix3(nm).normalize().toArray(N, i * 3); }
      pos.setArray(P); if (N) nor.setArray(N);
      const J = new Uint16Array(z * 4), W = new Float32Array(z * 4); for (let i = 0; i < z; i++) { J[i * 4] = j; W[i * 4] = 1; }
      p.setAttribute('JOINTS_0', doc.createAccessor().setType('VEC4').setArray(J).setBuffer(buf)).setAttribute('WEIGHTS_0', doc.createAccessor().setType('VEC4').setArray(W).setBuffer(buf)); }
    n.getParentNode()?.removeChild(n); n.setTranslation([0, 0, 0]).setRotation([0, 0, 0, 1]).setScale([1, 1, 1]).setSkin(haut); eltern.addChild(n);
  }
  for (const a of root.listAnimations()) a.dispose();
  // Die Knoten stehen in der ersten Haltung des mitgelieferten Clips (Hand vor der Brust): Gelenke in die Bindehaltung zurücksetzen (Welt = G · IBM⁻¹, G = Hüftwelt · Hüft-IBM: Lage und Maßstab des Netzes in der Welt)
  { const hi = gelenke.findIndex(j => /Hips/.test(j.getName())), G = new THREE.Matrix4().fromArray(gelenke[hi].getWorldMatrix()).multiply(new THREE.Matrix4().fromArray(ibm, hi * 16)), D = gelenke.map((j, i) => G.clone().multiply(new THREE.Matrix4().fromArray(ibm, i * 16).invert()));
    const tiefe = j => { let d = 0, k = j; while ((k = k.getParentNode()) && k.getParentNode) d++; return d; }, folge = gelenke.map((j, i) => [tiefe(j), i]).sort((x, y) => x[0] - y[0]);
    const elternWelt = new Map(gelenke.map(j => { const e = j.getParentNode(); return [j, gelenke.includes(e) ? null : new THREE.Matrix4().fromArray(e?.getWorldMatrix?.() ?? new THREE.Matrix4().toArray())]; }));
    const eins = i => { let a = 0; const E = [1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1]; for (let k = 0; k < 16; k++) a += Math.abs(ibm[i * 16 + k] - E[k]); return a < 1e-4; };   // Gelenk ohne Bindematrix (Augen, Endglieder): bleibt, wie es am Elternknochen hängt
    for (const [, i] of folge) { const j = gelenke[i], e = j.getParentNode(), ei = gelenke.indexOf(e), ew = elternWelt.get(j) ?? D[ei]; if (eins(i)) { D[i] = (ei >= 0 ? D[ei] : ew).clone().multiply(new THREE.Matrix4().fromArray(j.getMatrix())); continue; } j.setMatrix(ew.clone().invert().multiply(D[i]).toArray()); } }
  // Texturen auf 2048; Gesicht im Körperbild bemalen (Netze in der Bindehaltung, Meter wie später im Spiel sind hier nicht nötig: gesicht.mjs rechnet in Kopfmaßen)
  const netze = bindeNetz(doc), augen = [];
  for (const n of root.listNodes()) if (/EyeDan/.test(n.getName()) && n.getMesh()) { const e = bindeNetz(doc, n); let x = 0, y = 0, z = 0; const P = [...e.values()][0].P, c = P.length / 3; for (let i = 0; i < P.length; i += 3) { x += P[i]; y += P[i + 1]; z += P[i + 2]; } augen.push([x / c, y / c, z / c]); }
  augen.sort((a, b) => a[0] - b[0]); console.log('nr05: Augen', augen.map(a => a.map(v => v.toFixed(3)).join(' ')).join(' | '));
  for (const t of root.listTextures()) { const m = root.listMaterials().find(x => x.getBaseColorTexture() === t), G = 2048;
    const roh = await sharp(Buffer.from(t.getImage())).resize(G, G, { fit: 'fill' }).ensureAlpha().raw().toBuffer();
    if (m?.getName() === 'BodyDan1') gesichtMalen(roh, G, netze.get(m), { ...GESICHT.nr05, augen });
    t.setImage(new Uint8Array(await sharp(roh, { raw: { width: G, height: G, channels: 4 } }).removeAlpha().png().toBuffer())).setMimeType('image/png'); }
  await doc.transform(prune());
  await io.write(aus, doc); console.log('→', aus, (fs.statSync(aus).size / 1e6).toFixed(1), 'MB');
}
// Alle Netze eines Materials in der Bindehaltung (Welt der Quelle, auf 1,75 m und Füße 0 gebracht, Blick +Z): { P, U, I }
function bindeNetz(doc, nur = null) {
  const root = doc.getRoot(), haut = root.listSkins()[0], gelenke = haut.listJoints(), ibm = haut.getInverseBindMatrices().getArray();
  const skm = gelenke.map((j, i) => new THREE.Matrix4().fromArray(j.getWorldMatrix()).multiply(new THREE.Matrix4().fromArray(ibm, i * 16))), je = new Map(), v = new THREE.Vector3(), a = new THREE.Vector3();
  const mass = nur ? bindeNetz(doc).mass : null;
  for (const n of root.listNodes()) { const m = n.getMesh(); if (!m || !n.getSkin() || (nur && n !== nur)) continue;
    for (const p of m.listPrimitives()) { const e = je.get(p.getMaterial()) ?? je.set(p.getMaterial(), { P: [], U: [], I: [] }).get(p.getMaterial()), off = e.P.length / 3;
      const pos = p.getAttribute('POSITION'), uv = p.getAttribute('TEXCOORD_0'), jj = p.getAttribute('JOINTS_0'), ww = p.getAttribute('WEIGHTS_0'), q = [0, 0, 0], u = [0, 0], j4 = [0, 0, 0, 0], w4 = [0, 0, 0, 0];
      for (let i = 0; i < pos.getCount(); i++) { pos.getElement(i, q); jj.getElement(i, j4); ww.getElement(i, w4); a.set(0, 0, 0); for (let k = 0; k < 4; k++) if (w4[k] > 0) a.addScaledVector(v.set(q[0], q[1], q[2]).applyMatrix4(skm[j4[k]]), w4[k]); e.P.push(a.x, a.y, a.z); uv.getElement(i, u); e.U.push(u[0], u[1]); }
      for (const i of p.getIndices().getArray()) e.I.push(i + off); } }
  let ymin = 1e9, ymax = -1e9; for (const e of je.values()) for (let i = 1; i < e.P.length; i += 3) { ymin = Math.min(ymin, e.P[i]); ymax = Math.max(ymax, e.P[i]); }
  if (mass) { ymin = mass.ymin; ymax = mass.ymax; }
  const sc = 1.75 / (ymax - ymin);
  for (const [m, e] of je) { for (let i = 0; i < e.P.length; i += 3) { e.P[i] *= sc; e.P[i + 1] = (e.P[i + 1] - ymin) * sc; e.P[i + 2] *= sc; } je.set(m, { P: Float32Array.from(e.P), U: Float32Array.from(e.U), I: Uint32Array.from(e.I) }); }
  je.mass = { ymin, ymax };
  return je;
}

if (process.argv[1] && path.resolve(process.argv[1]) === new URL(import.meta.url).pathname) {
  const [welche = 'nr12', aus] = process.argv.slice(2); fs.mkdirSync(path.join(Q, 'bau'), { recursive: true });
  if (welche === 'nr12') await nr12(aus ?? path.join(Q, 'bau/nr12_vorab.glb')); else if (welche === 'nr05') await nr05(aus ?? path.join(Q, 'bau/nr05_vorab.glb')); else throw new Error('nr12 oder nr05');
}

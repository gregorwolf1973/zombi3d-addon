// 1.0.x Gefecht-Soldat g_s5 („Russian Soldier“ von doctortex, CC BY 4.0): Vorbehandlung vor dem Backen (vorab(doc) in figur_bauen.mjs).
// 1. Rechte Hand: In der Quelle beginnt die Mittelfinger-Kette erst in Fingermitte, und Ring-/kleiner Finger hängen halb an ihr – beim Krümmen knickten
//    zwei Finger mitten im Glied ab (Gregor 7.12.: „zwei verkrüppelte Finger“). Ihre Gewichte gehen auf die Zeigefinger-Kette (Glied nach Lage der Ecke),
//    so wie bei bw_a2 (gleicher Modellbauer, alle Finger an einer Kette). Die linke Hand ist sauber und bleibt.
// 2. Abzeichen: weißes „N“ auf dunklem Feld oben auf beide Oberarmärmel (wie g_s1–g_s4). Gemalt im Texturraum der Jacke (Tops), je Texel aus der
//    3D-Lage berechnet – so steht das N unabhängig von der UV-Lage aufrecht und ungespiegelt, wenn der Arm hängt.
import sharp from 'sharp';
import * as THREE from 'three';
import { nFeld } from '../soldaten_flecktarn.mjs';

const ABZ = { abstand: 9, breite: 7, hoehe: 8, rand: 0.7 };   // cm: Mitte ab Schultergelenk entlang des Arms, Feldgröße, dunkler Rand

function gelenke(doc) {
  const skin = doc.getRoot().listSkins()[0], joints = skin.listJoints(), ibm = skin.getInverseBindMatrices();
  const index = nm => joints.findIndex(j => j.getName().replace(/^mixamorig:/, '').replace(/_\d+$/, '') === nm);
  const lage = nm => { const i = index(nm); return i < 0 ? null : new THREE.Vector3().setFromMatrixPosition(new THREE.Matrix4().fromArray(ibm.getElement(i, [])).invert()); };
  return { index, lage };
}

function rechteHand(doc, g) {
  const idx = [1, 2, 3].map(k => g.index('RightHandIndex' + k)), mitte = new Set([1, 2, 3, 4].map(k => g.index('RightHandMiddle' + k)).filter(i => i >= 0));
  if (idx.some(i => i < 0) || !mitte.size) return 0;
  const hand = g.lage('RightHand'), spitze = g.lage('RightHandIndex4') ?? g.lage('RightHandIndex3'), achse = spitze.clone().sub(hand).normalize();
  const t = [1, 2, 3].map(k => g.lage('RightHandIndex' + k).sub(hand).dot(achse));   // Lage der Fingergelenke entlang der Hand
  let n = 0;
  for (const mesh of doc.getRoot().listMeshes()) for (const p of mesh.listPrimitives()) {
    const J = p.getAttribute('JOINTS_0'), W = p.getAttribute('WEIGHTS_0'), P = p.getAttribute('POSITION'); if (!J || !W) continue;
    for (let i = 0; i < J.getCount(); i++) {
      const j = J.getElement(i, []), w = W.getElement(i, []); if (!j.some((x, k) => w[k] > 0 && mitte.has(x))) continue;
      const d = new THREE.Vector3(...P.getElement(i, [])).sub(hand).dot(achse), ziel = idx[d >= t[2] ? 2 : d >= t[1] ? 1 : 0];
      const summe = new Map(); for (let k = 0; k < 4; k++) if (w[k] > 0) { const x = mitte.has(j[k]) ? ziel : j[k]; summe.set(x, (summe.get(x) ?? 0) + w[k]); }
      const neu = [...summe].sort((a, b) => b[1] - a[1]).slice(0, 4); while (neu.length < 4) neu.push([0, 0]);
      J.setElement(i, neu.map(e => e[0])); W.setElement(i, neu.map(e => e[1])); n++;
    }
  }
  return n;
}

async function abzeichen(doc, g) {
  const prim = doc.getRoot().listMeshes().find(m => /^Tops/.test(m.getName()))?.listPrimitives()[0]; if (!prim) return 0;
  const mat = prim.getMaterial(), tex = mat.getExtension('KHR_materials_pbrSpecularGlossiness')?.getDiffuseTexture?.() ?? mat.getBaseColorTexture(); if (!tex) return 0;
  const { data, info } = await sharp(tex.getImage()).ensureAlpha().raw().toBuffer({ resolveWithObject: true }), w = info.width, h = info.height;
  const P = prim.getAttribute('POSITION'), UV = prim.getAttribute('TEXCOORD_0'), I = prim.getIndices(), ecke = i => new THREE.Vector3(...P.getElement(i, []));
  let gemalt = 0;
  for (const s of [1, -1]) {   // 1 = linker Arm (+x), -1 = rechter Arm
    const schulter = g.lage(s > 0 ? 'LeftArm' : 'RightArm'), xc = s * schulter.x + ABZ.abstand;
    // Dreiecke der Ärmel-Oberseite (T-Pose: die Außenseite des hängenden Arms zeigt nach oben); Mitte quer = mittlere z-Lage dieser Dreiecke
    const dreiecke = []; let zs = 0;
    for (let k = 0; k < I.getCount(); k += 3) {
      const e = [I.getScalar(k), I.getScalar(k + 1), I.getScalar(k + 2)], [A, B, C] = e.map(ecke), m = A.clone().add(B).add(C).divideScalar(3);
      const nv = B.clone().sub(A).cross(C.clone().sub(A)).normalize();
      if (nv.y < 0.3 || Math.abs(s * m.x - xc) > ABZ.hoehe) continue;
      dreiecke.push({ e, A, B, C }); if (Math.abs(s * m.x - xc) < 2) zs = zs ? (zs + m.z) / 2 : m.z;
    }
    const zc = zs || schulter.z;
    for (const { e, A, B, C } of dreiecke) {
      const uv = e.map(i => { const q = UV.getElement(i, []); return [q[0] * w, q[1] * h]; });
      const x0 = Math.max(0, Math.floor(Math.min(...uv.map(q => q[0])) - 1)), x1 = Math.min(w - 1, Math.ceil(Math.max(...uv.map(q => q[0])) + 1));
      const y0 = Math.max(0, Math.floor(Math.min(...uv.map(q => q[1])) - 1)), y1 = Math.min(h - 1, Math.ceil(Math.max(...uv.map(q => q[1])) + 1));
      const [[ax, ay], [bx, by], [cx, cy]] = uv, det = (by - cy) * (ax - cx) + (cx - bx) * (ay - cy); if (Math.abs(det) < 1e-9) continue;
      for (let py = y0; py <= y1; py++) for (let px = x0; px <= x1; px++) {
        const X = px + 0.5, Y = py + 0.5, l1 = ((by - cy) * (X - cx) + (cx - bx) * (Y - cy)) / det, l2 = ((cy - ay) * (X - cx) + (ax - cx) * (Y - cy)) / det, l3 = 1 - l1 - l2;
        if (l1 < -0.03 || l2 < -0.03 || l3 < -0.03) continue;
        const q = A.clone().multiplyScalar(l1).add(B.clone().multiplyScalar(l2)).add(C.clone().multiplyScalar(l3));
        // Blick von außen auf den hängenden Arm: oben = Schulter, rechts = hinten (linker Arm) bzw. vorn (rechter Arm)
        const u = (s > 0 ? zc - q.z : q.z - zc) / ABZ.breite + 0.5, v = (s * q.x - xc) / ABZ.hoehe + 0.5;
        const r = ABZ.rand / ABZ.breite, rv = ABZ.rand / ABZ.hoehe;
        if (u < -r || u > 1 + r || v < -rv || v > 1 + rv) continue;
        const p = (py * w + px) * 4, hell = (data[p] + data[p + 1] + data[p + 2]) / 3, sh = Math.max(0.8, Math.min(1.1, hell / 110));   // Falten bleiben schwach sichtbar
        const f = u >= 0 && u <= 1 && v >= 0 && v <= 1 && nFeld(u, v) ? [232, 230, 220] : [40, 44, 32];
        for (let c = 0; c < 3; c++) data[p + c] = Math.min(255, Math.round(f[c] * sh)); gemalt++;
      }
    }
  }
  tex.setImage(await sharp(data, { raw: { width: w, height: h, channels: 4 } }).png().toBuffer()).setMimeType('image/png');
  return gemalt;
}

export const vorabG5 = () => async doc => {
  const g = gelenke(doc);
  console.log(`  rechte Hand: ${rechteHand(doc, g)} Ecken von der Mittelfinger- auf die Zeigefinger-Kette`);
  console.log(`  Abzeichen „N“: ${await abzeichen(doc, g)} Texel auf beiden Ärmeln`);
};

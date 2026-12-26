// 24.12. Stilliegende Wracks bestehen aus bis zu 30 Einzelteilen, nach einem langen Gefecht liegen rund 300 davon in der Stadt: tausende Zeichenaufrufe je Bild. Hier werden die sichtbaren Teile
// mit gleichem Werkstoff zu einem Netz zusammengelegt (Lage eingerechnet); das Bild bleibt dasselbe. Turm und Rohr bleiben eigene Rahmen. Kettenglieder, Morphs und Mehrfachwerkstoffe bleiben, wie sie sind.
// zusammenlegen(klon, rahmen) → { netze, zurueck() } oder null, wenn es nichts zu gewinnen gibt. Gleiche Teile in gleicher Lage (dieselbe Fahrzeugart) teilen sich ein Netz.
import * as THREE from 'three';

const HOLEN = ['getX', 'getY', 'getZ', 'getW'], LAGER = new Map();   // Schlüssel → { geo, n (Benutzer) }
const NUR = { brandwrack: ['position', 'normal'], brandauto: ['position', 'normal', 'uv', 'color'] };   // client/wrackschaden.mjs brandStoff braucht nur Ort und Normale
const gebraucht = (geo, mat) => (NUR[mat.name] ?? Object.keys(geo.attributes).filter(k => k !== 'normal' || !mat.flatShading)).filter(k => geo.attributes[k]).sort();
const teilbar = m => m.isMesh && !m.isInstancedMesh && !m.isSkinnedMesh && !Array.isArray(m.material) && m.geometry.attributes.position && !Object.keys(m.geometry.morphAttributes).length && m.geometry.drawRange.start === 0 && m.geometry.drawRange.count === Infinity;

function bauen(teile, namen) {
  let n = 0, ni = 0; const mitIndex = teile.some(t => t.geo.index), geo = new THREE.BufferGeometry(), N = new THREE.Matrix3();
  for (const t of teile) { n += t.geo.attributes.position.count; ni += t.geo.index ? t.geo.index.count : t.geo.attributes.position.count; }
  for (const k of namen) {
    const s = teile[0].geo.attributes[k].itemSize, A = new Float32Array(n * s); let o = 0;
    for (const { geo: g, M } of teile) {
      const a = g.attributes[k], c = a.count, roh = !a.isInterleavedBufferAttribute && !a.normalized && a.array instanceof Float32Array ? a.array : null;
      if (roh) A.set(roh.length === c * s ? roh : roh.subarray(0, c * s), o); else for (let j = 0; j < s; j++) { const holen = HOLEN[j]; for (let i = 0; i < c; i++) A[o + i * s + j] = a[holen](i); }   // verschränkte und ganzzahlige Puffer
      const e = k === 'position' || k === 'tangent' ? M.elements : k === 'normal' ? N.getNormalMatrix(M).elements : null;
      if (k === 'position') for (let i = o; i < o + c * 3; i += 3) { const x = A[i], y = A[i + 1], z = A[i + 2]; A[i] = e[0] * x + e[4] * y + e[8] * z + e[12]; A[i + 1] = e[1] * x + e[5] * y + e[9] * z + e[13]; A[i + 2] = e[2] * x + e[6] * y + e[10] * z + e[14]; }
      else if (e) { const q = k === 'normal' ? 3 : 4; for (let i = o; i < o + c * s; i += s) { const x = A[i], y = A[i + 1], z = A[i + 2], a0 = e[0] * x + e[q] * y + e[2 * q] * z, a1 = e[1] * x + e[q + 1] * y + e[2 * q + 1] * z, a2 = e[2] * x + e[q + 2] * y + e[2 * q + 2] * z, l = Math.hypot(a0, a1, a2) || 1; A[i] = a0 / l; A[i + 1] = a1 / l; A[i + 2] = a2 / l; } }
      o += c * s;
    }
    geo.setAttribute(k, new THREE.BufferAttribute(A, s));
  }
  if (mitIndex || teile.some(t => t.M.determinant() < 0)) {
    const I = new Uint32Array(ni); let o = 0, ab = 0;
    for (const { geo: g, M } of teile) { const c = g.attributes.position.count, ix = g.index, z = ix ? ix.count : c; for (let i = 0; i < z; i++) I[o + i] = ab + (ix ? ix.getX(i) : i); if (M.determinant() < 0) for (let i = o; i + 2 < o + z; i += 3) { const h = I[i + 1]; I[i + 1] = I[i + 2]; I[i + 2] = h; } o += z; ab += c; }   // gespiegelte Teile: Umlaufsinn umdrehen
    geo.setIndex(new THREE.BufferAttribute(I, 1));
  }
  geo.computeBoundingBox(); geo.computeBoundingSphere(); return geo;
}

export const lager = () => LAGER;
export function zusammenlegen(klon, rahmen = []) {
  klon.updateWorldMatrix(true, true); const frei = new Set(rahmen.filter(Boolean)), koerbe = new Map(), inv = new Map();
  const lauf = (o, R) => {
    if (!o.visible && o !== klon) return; if (frei.has(o)) R = o;
    if (teilbar(o)) {
      if (!inv.has(R)) inv.set(R, R.matrixWorld.clone().invert());
      const namen = gebraucht(o.geometry, o.material), k = [R.uuid, o.material.uuid, namen.map(q => q + o.geometry.attributes[q].itemSize), +o.castShadow, +o.receiveShadow, o.renderOrder, o.layers.mask, +o.frustumCulled].join('|');
      let b = koerbe.get(k); if (!b) koerbe.set(k, b = { R, mat: o.material, namen, vorbild: o, teile: [] }); b.teile.push({ netz: o, geo: o.geometry, M: new THREE.Matrix4().multiplyMatrices(inv.get(R), o.matrixWorld) });
    }
    for (const c of o.children) lauf(c, R);
  };
  lauf(klon, klon);
  const netze = [], weg = [];
  for (const b of koerbe.values()) {
    if (b.teile.length < 2) continue;
    const key = b.namen + '|' + b.teile.map(t => t.geo.uuid + ':' + t.M.elements.map(v => Math.round(v * 1e3)).join()).join('|'); let l = LAGER.get(key); if (!l) LAGER.set(key, l = { geo: bauen(b.teile, b.namen), n: 0 }); l.n++;
    const m = new THREE.Mesh(l.geo, b.mat), v = b.vorbild; m.name = 'zusammengelegt'; m.castShadow = v.castShadow; m.receiveShadow = v.receiveShadow; m.renderOrder = v.renderOrder; m.layers.mask = v.layers.mask; m.frustumCulled = v.frustumCulled; m.userData.lager = key;
    b.R.add(m); netze.push(m); for (const t of b.teile) if (t.netz.children.length) weg.push([t.netz, t.netz.material, true]); else { t.netz.visible = false; weg.push([t.netz, null, false]); }
  }
  // ein Teil mit Kindern kann nicht ausgeblendet werden (die Kinder verschwänden mit): es zeichnet stattdessen nichts
  for (const w of weg) if (w[2]) { w[1] = w[0].layers.mask; w[0].layers.mask = 0; }
  if (!netze.length) return null;
  return { netze, zurueck() {
    for (const [n, maske, kinder] of weg) if (kinder) n.layers.mask = maske; else n.visible = true;
    for (const m of netze) { m.removeFromParent(); const l = LAGER.get(m.userData.lager); if (l && !--l.n) { l.geo.dispose(); LAGER.delete(m.userData.lager); } }
    netze.length = weg.length = 0;
  } };
}

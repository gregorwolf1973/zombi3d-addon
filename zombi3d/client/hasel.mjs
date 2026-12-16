// 12.12. Gregor: Haselstrauch statt großer Bäume in der Stadt (gemeinsam/baeume.mjs haselMarkieren) – „viel dünnerer Stamm, mehrere kleine Stämme, dicht gewachsen,
// nur ca. 3–4 m hoch; kann als Gerippe stehen bleiben, wenn eine Granate trifft“. Das Modell entsteht hier im Code (kein Download): ein Stock aus elf fingerdicken
// Ruten, die nach außen auseinandergehen und oben Seitenzweige tragen, darüber Laubballen aus dem Laub des großen Buschs (Bush_Common, Quaternius CC0) mit der
// Rinde der Laubbäume (CommonTree_1). Zwei Modelle: voll (Ruten + Laub) und kahl (nur Ruten, HASEL_KAHL). Beide gehen wie die Baummodelle in
// client/pflanzen.mjs ein (auf Höhe 1 normiert, Fernbild im Atlas, Fällen/Plattwalzen wie Bäume).
import * as THREE from 'three';
import { mergeGeometries } from './lib/jsm/utils/BufferGeometryUtils.js';

const zufall = n => { const s = Math.sin(n * 12.9898 + 78.233) * 43758.5453; return s - Math.floor(s); };
const H = 3.5, RUTEN = 13, AST = 4, BALLEN = 8, STAEMME = 4, LAUB_AB = 1.55;   // LAUB_AB: Mitte des untersten Laubballens (m) – darunter sieht man die Stämme
const OBEN = new THREE.Vector3(0, 1, 0);

// Stab von a nach b, unten Radius ra, oben rb (offener Zylinder, 5 Seiten)
function stab(a, b, ra, rb) {
  const d = new THREE.Vector3().subVectors(b, a), L = d.length(), g = new THREE.CylinderGeometry(rb, ra, L, 5, 1, true);
  g.translate(0, L / 2, 0); g.applyMatrix4(new THREE.Matrix4().compose(a, new THREE.Quaternion().setFromUnitVectors(OBEN, d.normalize()), new THREE.Vector3(1, 1, 1)));
  return g;
}
// Ruten und Zweige als eine Geometrie (Meter, Fuß im Ursprung) – auch für die Stufe „Ultra“ (tools/baeume_ultra_bauen.mjs): gleiche Stämmchen, gleicher Durchblick
let rindeUV = null;   // [u0, u1, v0, v1]: Rindenfeld im Texturatlas des Baummodells (haselModelle)
export function rutenGeometrie() {
  const teile = [];
  for (let i = 0; i < RUTEN; i++) {
    const a = i / RUTEN * Math.PI * 2 + zufall(i) * 0.5, neig = 0.12 + 0.3 * zufall(i + 20), L = H * (0.7 + 0.3 * zufall(i + 40)), r0 = i < STAEMME ? 0.05 + 0.02 * zufall(i + 60) : 0.024 + 0.016 * zufall(i + 60);   // 13.12. Gregor: „brauchen einen oder mehrere Stämme“ – vier kräftige Stämmchen
    const fx = Math.sin(a), fz = Math.cos(a), w = 0.09 * zufall(i + 80);
    const p0 = new THREE.Vector3(fx * w, -0.05, fz * w);
    const p1 = p0.clone().add(new THREE.Vector3(fx * Math.sin(neig), Math.cos(neig), fz * Math.sin(neig)).multiplyScalar(L * 0.5));
    const n2 = neig * 1.6, p2 = p1.clone().add(new THREE.Vector3(fx * Math.sin(n2), Math.cos(n2), fz * Math.sin(n2)).multiplyScalar(L * 0.5));
    teile.push(stab(p0, p1, r0, r0 * 0.7), stab(p1, p2, r0 * 0.7, r0 * 0.22));
    for (let j = 0; j < AST; j++) {   // Seitenzweige am oberen Glied, schräg nach außen und oben
      const t = 0.25 + 0.25 * j + 0.1 * zufall(i * 7 + j), s = p1.clone().lerp(p2, t), wa = a + (zufall(i * 13 + j) - 0.5) * 2.2, len = 0.35 + 0.45 * zufall(i * 17 + j);
      const e = s.clone().add(new THREE.Vector3(Math.sin(wa) * 0.75, 0.65, Math.cos(wa) * 0.75).normalize().multiplyScalar(len));
      teile.push(stab(s, e, r0 * 0.32, r0 * 0.1));
    }
  }
  const g = mergeGeometries(teile), uv = g.attributes.uv;
  if (rindeUV && uv) { const [u0, u1, v0, v1] = rindeUV; for (let i = 0; i < uv.count; i++) uv.setXY(i, u0 + (u1 - u0) * (0.1 + 0.8 * uv.getX(i)), v0 + (v1 - v0) * (0.1 + 0.8 * uv.getY(i))); }   // Zylinder-UVs ins Rindenfeld des Baumatlas
  return g;
}
// Laubballen: Kopien des Busch-Laubs (auf 1 m Würfel normiert), verteilt von gut 1 m bis zum Wipfel, außen breiter (13.12.: vorher ab 0,5 m – ein Busch ohne Stamm)
function laubGeometrie(quelle) {
  const g0 = quelle.clone(); g0.computeBoundingBox(); const bb = g0.boundingBox, gr = bb.getSize(new THREE.Vector3()), c = bb.getCenter(new THREE.Vector3());
  g0.translate(-c.x, -c.y, -c.z); g0.scale(1 / gr.x, 1 / gr.y, 1 / gr.z);
  const teile = [];
  for (let i = 0; i < BALLEN; i++) {
    const u = i / (BALLEN - 1), y = LAUB_AB + u * (H - 0.6 - LAUB_AB), aus = 0.15 + 0.55 * Math.sin(Math.PI * Math.min(1, u * 1.15)) * (0.6 + 0.4 * zufall(i + 5)), a = i * 2.39996 + zufall(i) * 0.6;
    const b = 1.15 + 0.6 * Math.sin(Math.PI * u) + 0.25 * zufall(i + 9), h = 0.95 + 0.3 * zufall(i + 11);
    const g = g0.clone(); g.applyMatrix4(new THREE.Matrix4().compose(new THREE.Vector3(Math.sin(a) * aus, y, Math.cos(a) * aus), new THREE.Quaternion().setFromAxisAngle(OBEN, zufall(i + 3) * 6.283), new THREE.Vector3(b, h, b)));
    teile.push(g);
  }
  const g = mergeGeometries(teile); g0.dispose(); return g;
}
// Geometrie eines Mesh in seiner Weltlage (das Busch-/Baummodell trägt Skalen und Drehungen im Knoten). Die GLB-Puffer sind verschachtelt und quantisiert
// (Int16, normiert auf ±1): erst in einzelne Float32-Puffer umschreiben, sonst schneidet applyMatrix4 alles bei ±1 m ab und mergeGeometries scheitert
function weltGeometrie(netz) {
  netz.updateWorldMatrix(true, false); const q = netz.geometry, g = new THREE.BufferGeometry();
  for (const [name, a] of Object.entries(q.attributes)) {
    const n = a.itemSize, f = new Float32Array(a.count * n), lies = [a.getX, a.getY, a.getZ, a.getW];
    for (let i = 0; i < a.count; i++) for (let c = 0; c < n; c++) f[i * n + c] = lies[c].call(a, i);
    g.setAttribute(name, new THREE.BufferAttribute(f, n));
  }
  if (q.index) g.setIndex(q.index.clone());
  g.applyMatrix4(netz.matrixWorld); return g;
}
// baum: Szene CommonTree_1 (Rinde), busch: Szene Bush_Common (Laub; fehlt sie, dient das Laub des Baums). → [voll, kahl] als THREE.Group (Meter) oder [null, null]
export function haselModelle(baum, busch) {
  let rinde = null, laub = null;
  baum?.traverse(o => { if (o.isMesh && /bark/i.test(o.material?.name ?? '')) rinde = o; if (!busch && o.isMesh && /leaves/i.test(o.material?.name ?? '')) laub = o; });
  busch?.traverse(o => { if (o.isMesh && !laub) laub = o; });
  if (!rinde || !laub) return [null, null];
  const rindeMat = rinde.material.clone(); rindeMat.vertexColors = false; rindeMat.alphaTest = 0; rindeMat.transparent = false;   // 13.12. ohne Alpha-Test: die Rindenkarte ist ein Atlas, außerhalb des Rindenfelds durchsichtig (die Ruten waren unsichtbar)
  const uvR = rinde.geometry.attributes.uv; if (uvR) { let u0 = 1e9, u1 = -1e9, v0 = 1e9, v1 = -1e9; for (let i = 0; i < uvR.count; i++) { const u = uvR.getX(i), v = uvR.getY(i); u0 = Math.min(u0, u); u1 = Math.max(u1, u); v0 = Math.min(v0, v); v1 = Math.max(v1, v); } rindeUV = [u0, u1, v0, v1]; } rindeMat.color.setRGB(0.42, 0.36, 0.3);   // Haselrinde: grau-braun (die Ruten haben keine Eckfarben wie das Baummodell)
  const laubMat = laub.material.clone(); laubMat.color = (laubMat.color ?? new THREE.Color(1, 1, 1)).clone().multiply(new THREE.Color(1.02, 1.08, 0.9));   // frisches Haselgrün
  const ruten = rutenGeometrie(), voll = new THREE.Group(), kahl = new THREE.Group();
  voll.add(new THREE.Mesh(ruten, rindeMat), new THREE.Mesh(laubGeometrie(weltGeometrie(laub)), laubMat));
  kahl.add(new THREE.Mesh(ruten.clone(), rindeMat));   // 13.12. eigene Kopie: jeder Pool hängt sein Fußpunkt-Attribut an die Geometrie (client/pflanzen.mjs fussAttribut) – geteilt überschrieb der leere Kahl-Pool die Fußpunkte der Vollen, die Ruten waren unsichtbar
  voll.name = 'hasel'; kahl.name = 'hasel_kahl';
  const hoehe = new THREE.Box3().setFromObject(voll, true).getSize(new THREE.Vector3()).y; voll.userData.hoehe = kahl.userData.hoehe = hoehe;   // beide gleich normieren (client/pflanzen.mjs teile)
  return [voll, kahl];
}

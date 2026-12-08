// 0.76.1 Alltagsgegenstände auf Straßen und Gehwegen im Krieg (client/kriegsschaden.mjs ruft legen()): Fahrräder, Motorräder, Roller, Einkaufswagen, Koffer,
// Fernseher, Bürostühle, Kisten. Diesseits stehen sie (abgestellt, verlassen), jenseits der Linie liegen sie meist umgekippt. Reine Kulisse.
// Jedes Modell wird beim Laden auf seine echte Größe gebracht und zu EINER Geometrie je Material zusammengefasst (aufrecht und auf der Seite liegend).
import * as THREE from 'three';
import { GLTFLoader } from './lib/jsm/loaders/GLTFLoader.js';
import { MeshoptDecoder } from './lib/jsm/libs/meshopt_decoder.module.js';
import { mergeGeometries } from './lib/jsm/utils/BufferGeometryUtils.js';

// datei, Zielmaß (m) der längsten waagerechten Seite bzw. Höhe (h), Gewicht der Häufigkeit, nur jenseits (feind)
export const DINGE = [
  { name: 'fahrrad', datei: 'strasse/fahrrad.glb', lang: 1.75, w: 3 },
  { name: 'motorrad', datei: 'strasse/motorrad.glb', lang: 2.1, w: 1.5 },
  { name: 'roller', datei: 'strasse/roller.glb', lang: 1.8, w: 1 },
  { name: 'einkaufswagen', datei: 'strasse/einkaufswagen.glb', h: 1.0, w: 1 },
  { name: 'koffer', datei: 'strasse/koffer.glb', h: 0.72, w: 2 },
  { name: 'fernseher', datei: 'innen/televisionVintage.glb', h: 0.5, w: 1, feind: true },
  { name: 'buerostuhl', datei: 'innen/chairDesk.glb', h: 1.0, w: 1 },
  { name: 'kiste', datei: 'innen/lagerkiste_klein.glb', h: 0.4, w: 1.5 },
];

let laden = null;
export function dingeLaden(basis = 'modelle/') {
  if (laden) return laden;
  const lader = new GLTFLoader(); lader.setMeshoptDecoder(MeshoptDecoder);
  laden = Promise.all(DINGE.map(d => lader.loadAsync(basis + d.datei).then(g => vorbereiten(g.scene, d)).catch(e => { console.warn('Straßending fehlt:', d.datei, e.message); return null; })));
  return laden;
}

// Szene → { auf: { geo, mats }, liegt: { geo, mats } } in Metern, Boden bei y = 0, Mitte über (0, 0)
function vorbereiten(szene, d) {
  szene.updateMatrixWorld(true);
  const teile = []; szene.traverse(o => { if (o.isMesh && o.geometry?.attributes.position) teile.push(o); });
  const bb = new THREE.Box3(); for (const o of teile) bb.expandByObject(o, true);
  const gr = bb.getSize(new THREE.Vector3()), f = d.lang ? d.lang / Math.max(gr.x, gr.z) : d.h / gr.y, c = bb.getCenter(new THREE.Vector3());
  const korr = new THREE.Matrix4().makeScale(f, f, f).multiply(new THREE.Matrix4().makeTranslation(-c.x, -bb.min.y, -c.z));
  const mitUv = teile.every(o => o.geometry.attributes.uv);
  const geos = [], mats = [];
  for (const o of teile) {
    for (const [k, m] of [].concat(o.material).entries()) {
      let g = o.geometry.index ? o.geometry.toNonIndexed() : o.geometry.clone();
      if (Array.isArray(o.material)) { const gr2 = o.geometry.groups[k]; if (!gr2) continue; g = sub(g, gr2.start, gr2.count, !!o.geometry.index ? o.geometry : null); }
      for (const n of Object.keys(g.attributes)) if (!['position', 'normal', 'uv'].includes(n) || (n === 'uv' && !mitUv)) g.deleteAttribute(n);
      if (!g.attributes.normal) g.computeVertexNormals();
      g.applyMatrix4(new THREE.Matrix4().multiplyMatrices(korr, o.matrixWorld));
      const mm = m.clone(); if (!mitUv) mm.map = null; mm.side = THREE.DoubleSide;
      geos.push(g); mats.push(mm);
    }
  }
  if (!geos.length) return null;
  const auf = mergeGeometries(geos, true); if (!auf) return null;
  // auf der Seite: um die Längsachse gekippt, wieder auf den Boden gestellt
  const b2 = new THREE.Box3().setFromBufferAttribute(auf.attributes.position), s2 = b2.getSize(new THREE.Vector3());
  const liegt = auf.clone().applyMatrix4(s2.x >= s2.z ? new THREE.Matrix4().makeRotationX(Math.PI / 2) : new THREE.Matrix4().makeRotationZ(Math.PI / 2));
  liegt.computeBoundingBox(); liegt.translate(0, -liegt.boundingBox.min.y, 0);
  return { d, auf: { geo: auf, mats }, liegt: { geo: liegt, mats } };
}
// Teil (Gruppe) einer nicht indizierten Kopie; war die Vorlage indiziert, zählen start/count im Index – nach toNonIndexed stimmen sie genauso
function sub(g, start, count) {
  const aus = new THREE.BufferGeometry();
  for (const [n, a] of Object.entries(g.attributes)) aus.setAttribute(n, new THREE.BufferAttribute(a.array.slice(start * a.itemSize, (start + count) * a.itemSize), a.itemSize, a.normalized));
  return aus;
}

// orte: [{ x, y, z, w (Drehung), liegt, art (Index in DINGE) }] → InstancedMeshes (je Modell und Lage eins)
export function dingeBauen(modelle, orte, dazu, schatten = true) {
  const je = new Map(); for (const o of orte) { const m = modelle[o.art]; if (!m) continue; const k = o.art * 2 + (o.liegt ? 1 : 0); if (!je.has(k)) je.set(k, []); je.get(k).push(o); }
  const M = new THREE.Matrix4(), Q = new THREE.Quaternion(), Y = new THREE.Vector3(0, 1, 0), V = new THREE.Vector3(), S = new THREE.Vector3(1, 1, 1);
  let n = 0;
  for (const [k, liste] of je) {
    const m = modelle[k >> 1], form = k & 1 ? m.liegt : m.auf;
    const im = new THREE.InstancedMesh(form.geo, form.mats, liste.length);
    liste.forEach((o, i) => { Q.setFromAxisAngle(Y, o.w); M.compose(V.set(o.x, o.y, o.z), Q, S); im.setMatrixAt(i, M); });
    im.castShadow = schatten; im.receiveShadow = true; im.computeBoundingSphere(); im.frustumCulled = false; dazu(im); n += liste.length;
  }
  return n;
}

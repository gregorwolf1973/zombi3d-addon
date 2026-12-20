// 0.76.1 Alltagsgegenstände auf Straßen und Gehwegen im Krieg (client/kriegsschaden.mjs ruft legen()): Fahrräder, Motorräder, Roller, Koffer,
// Fernseher, Bürostühle, Kisten. Diesseits stehen sie (abgestellt, verlassen), jenseits der Linie liegen sie meist umgekippt. Reine Kulisse.
// Jedes Modell wird beim Laden auf seine echte Größe gebracht und zu EINER Geometrie je Material zusammengefasst (aufrecht und auf der Seite liegend).
import * as THREE from 'three';
import { GLTFLoader } from './lib/jsm/loaders/GLTFLoader.js';
import { MeshoptDecoder } from './lib/jsm/libs/meshopt_decoder.module.js';
import { mergeGeometries } from './lib/jsm/utils/BufferGeometryUtils.js';
import { moebelFormen, formName } from './wohnmoebel.mjs';
import { fahrrad, motorrad, roller } from './zweirad.mjs';
import { einfarbig } from './wohnmoebelbau.mjs';
import { SPAREN } from './sparen.mjs';
import { texturieren, FELD as SP } from './sperrbild.mjs';   // 20.12. P5: Textur statt Einheitsfarbe (CC0, client/sperrbild.mjs)

// datei, Zielmaß (m) der längsten waagerechten Seite bzw. Höhe (h), Gewicht der Häufigkeit, nur jenseits (feind)
export const DINGE = [
  { name: 'fahrrad', bau: () => fahrrad(0x2b5f8c), datei: 'strasse/fahrrad.glb', lang: 1.75, w: 3 },
  { name: 'motorrad', bau: motorrad, datei: 'strasse/motorrad.glb', lang: 2.1, w: 1.5 },
  { name: 'roller', bau: roller, datei: 'strasse/roller.glb', lang: 1.8, w: 1 },
  { name: 'koffer', datei: 'strasse/koffer.glb', h: 0.72, w: 2 },
  { name: 'fernseher', form: ['fernseher', 'televisionModern'], h: 0.5, w: 1, feind: true },
  { name: 'buerostuhl', form: ['buerostuhl', 'chairDesk'], datei: 'innen/chairDesk.glb', farbe: 0x4d3829, h: 1.0, w: 1 },
  { name: 'kiste', form: ['lagerkiste_klein', 'lagerkiste_klein'], h: 0.4, w: 1.5 },
];

const NAH_WEIT = 45;
let laden = null;
export function dingeLaden(basis = 'modelle/') {
  if (laden) return laden;
  const lader = new GLTFLoader(); lader.setMeshoptDecoder(MeshoptDecoder);
  const datei = d => lader.loadAsync(basis + d.datei).then(g => { const m = vorbereiten(g.scene, d); if (m && d.farbe) for (const q of m.auf.mats) q.color.setHex(d.farbe); return m; });
  // gebaute Form aus der Nähe, einfache Datei ab NAH_WEIT (und am Tablet); ohne Datei gilt die Form überall
  laden = Promise.all(DINGE.map(async d => { try { const einfach = d.datei ? await datei(d) : ausForm(d); if (einfach && d.datei && (d.bau || d.form) && !SPAREN) einfach.nah = ausForm(d); return einfach; } catch (e) { console.warn('Straßending fehlt:', d.name, e.message); return null; } }));
  return laden;
}

function kommazahlen(a) {
  const w = new Float32Array(a.count * a.itemSize), lesen = [a.getX, a.getY, a.getZ, a.getW];
  for (let i = 0; i < a.count; i++) for (let k = 0; k < a.itemSize; k++) w[i * a.itemSize + k] = lesen[k].call(a, i);
  return new THREE.BufferAttribute(w, a.itemSize);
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
      // 11.12. Gregor (Bild: Pfosten im Fahrrad, kein Sattel): quantisierte Modelle speichern Orte als Ganzzahlen −1…1; beim Vergrößern lief alles darüber um. Erst in Kommazahlen wandeln
      for (const [n, at] of Object.entries(g.attributes)) g.setAttribute(n, kommazahlen(at));
      g.applyMatrix4(new THREE.Matrix4().multiplyMatrices(korr, o.matrixWorld));
      const mm = m.clone(); if (!mitUv) mm.map = null; mm.side = THREE.DoubleSide;
      geos.push(g); mats.push(mm);
    }
  }
  if (!geos.length) return null;
  const { geos: g2, mats: m2 } = zusammenfassen(geos, mats); geos.length = mats.length = 0; geos.push(...g2); mats.push(...m2);
  const auf = mergeGeometries(geos, true); if (!auf) return null;
  // auf der Seite: um die Längsachse gekippt, wieder auf den Boden gestellt
  const b2 = new THREE.Box3().setFromBufferAttribute(auf.attributes.position), s2 = b2.getSize(new THREE.Vector3());
  const liegt = auf.clone().applyMatrix4(s2.x >= s2.z ? new THREE.Matrix4().makeRotationX(Math.PI / 2) : new THREE.Matrix4().makeRotationZ(Math.PI / 2));
  liegt.computeBoundingBox(); liegt.translate(0, -liegt.boundingBox.min.y, 0);
  return { d, auf: { geo: auf, mats }, liegt: { geo: liegt, mats } };
}
// 18.12. gebaute Möbelformen (client/wohnmoebel.mjs): die alten Dateien verloren hier ihre Farben und standen weiß auf der Straße
export function ausForm(d) {
  const g = einfarbig(d.bau ? d.bau().geometrie() : moebelFormen([d.form[0]]).get(formName(...d.form))), m = texturieren(new THREE.MeshStandardMaterial({ name: 'ding_' + d.name, vertexColors: true, roughness: 0.75, metalness: 0, side: THREE.DoubleSide }), SP.auto, 0.6, 0.6);
  g.computeBoundingBox(); const s = g.boundingBox.getSize(new THREE.Vector3()), f = d.lang ? d.lang / Math.max(s.x, s.z) : d.h / s.y; return lagen(d, g.scale(f, f, f), [m]);
}
function lagen(d, g, mats) { const auf = mergeGeometries([g], true); auf.computeBoundingBox(); const s = auf.boundingBox.getSize(new THREE.Vector3()), liegt = auf.clone().applyMatrix4(s.x >= s.z ? new THREE.Matrix4().makeRotationX(Math.PI / 2) : new THREE.Matrix4().makeRotationZ(Math.PI / 2)); liegt.computeBoundingBox(); liegt.translate(0, -liegt.boundingBox.min.y, 0); return { d, auf: { geo: auf, mats }, liegt: { geo: liegt, mats } }; }
// 11.12. Tablet (Gregor: „Bild hängt dauernd“): jedes Teilmaterial ist ein eigener Zeichenaufruf (Fahrrad bis 16). Gleiche Materialien zusammenlegen;
// ohne Texturen und Durchsichtiges alles in EIN Material mit der Farbe je Ecke (vertexColors)
const matSchluessel = m => [m.type, m.map?.uuid ?? '', m.color?.getHexString() ?? '', m.emissive?.getHexString() ?? '', m.transparent ? m.opacity : 1, m.roughness ?? '', m.metalness ?? '', m.vertexColors].join('|');
function zusammenfassen(geos, mats) {
  const ohneBild = mats.every(m => !m.map && !m.transparent && !m.alphaMap && !m.vertexColors);
  if (ohneBild) {
    const C = new THREE.Color();
    geos.forEach((g, i) => { C.copy(mats[i].color ?? C.setRGB(1, 1, 1)); const n = g.attributes.position.count, a = new Float32Array(n * 3); for (let k = 0; k < n; k++) a.set([C.r, C.g, C.b], k * 3); g.setAttribute('color', new THREE.BufferAttribute(a, 3)); });
    const m = mats[0].clone(); m.color.setRGB(1, 1, 1); m.vertexColors = true; m.emissive?.setRGB(0, 0, 0);
    const g = mergeGeometries(geos, false); return g ? { geos: [g], mats: [m] } : { geos, mats };
  }
  const je = new Map(); geos.forEach((g, i) => { const k = matSchluessel(mats[i]); if (!je.has(k)) je.set(k, { geos: [], mat: mats[i] }); je.get(k).geos.push(g); });
  const aus = { geos: [], mats: [] };
  for (const { geos: gl, mat } of je.values()) { const g = gl.length > 1 ? mergeGeometries(gl, false) : gl[0]; if (!g) return { geos, mats }; aus.geos.push(g); aus.mats.push(mat); }
  return aus;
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
    const m = modelle[k >> 1];
    for (const [q, vonBis] of m.nah ? [[m.nah, [0, NAH_WEIT]], [m, [NAH_WEIT, 1e6]]] : [[m, null]]) {
      const form = k & 1 ? q.liegt : q.auf, im = new THREE.InstancedMesh(form.geo, form.mats, liste.length); if (vonBis) im.userData.vonBis = vonBis;
      liste.forEach((o, i) => { Q.setFromAxisAngle(Y, o.w); M.compose(V.set(o.x, o.y, o.z), Q, S); im.setMatrixAt(i, M); });
      im.castShadow = schatten; im.receiveShadow = true; im.computeBoundingSphere(); im.frustumCulled = false; dazu(im);
    }
    n += liste.length;
  }
  return n;
}

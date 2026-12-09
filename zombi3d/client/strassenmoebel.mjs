// 0.99.43 Straßenmöbel zeichnen (Standorte und Maße: gemeinsam/strassenmoebel.mjs). Modelle aus client/modelle/strasse/ (Poly Haven CC0, Sketchfab CC BY –
// siehe CREDITS; aufbereitet mit tools/strassenmoebel_bauen.mjs) als InstancedMesh je Art; was es nicht als Modell gibt (Poller, Fahrradbügel, Briefkasten,
// Streugutbehälter, Telefonzelle, Mülltonnenhäuschen, Kotbeutelspender, Parkautomat), wird hier aus einfachen Formen gebaut – ein Netz für alle.
import * as THREE from 'three';
import { GLTFLoader } from './lib/jsm/loaders/GLTFLoader.js';
import { MeshoptDecoder } from './lib/jsm/libs/meshopt_decoder.module.js';
import { mergeGeometries } from './lib/jsm/utils/BufferGeometryUtils.js';
import { MOEBEL } from '../gemeinsam/strassenmoebel.mjs';
import { Bau, AMPEL } from './strassenausstattung.mjs';
import { tonnenMaterial, TONNEN_FARBEN } from './muelltonne.mjs';

export const MODELLE = {
  haltestelle: 'haltestelle.glb', litfass: 'litfass.glb', verteilerkasten: 'verteilerkasten.glb', strommast: 'strommast.glb', hydrant: 'hydrant.glb',
  bank: 'bank.glb', muelleimer: 'muelleimer.glb', schaukel: 'schaukel.glb', wippe: 'wippe.glb', klettergeruest: 'klettergeruest.glb', pflanzkuebel: 'pflanzkuebel.glb',
};
const ALTGLAS_FARBE = [[0.82, 0.83, 0.8], [0.32, 0.17, 0.07], [0.1, 0.32, 0.12]];   // Weißglas, Braunglas, Grünglas (Container selbst gebaut: der Foto-Scan war hinten offen und voller Müll)

// Modell → { geo (Gruppen je Material), mats } in Metern: Boden y = 0, Mitte über (0, 0), Höhe wie in MOEBEL
function vorbereiten(szene, h, lang = 0) {
  szene.updateMatrixWorld(true);
  szene.updateMatrixWorld(true);   // gepackte Koordinaten (Meshopt): Maßstab sitzt in den Elternknoten
  const teile = []; szene.traverse(o => { if (o.isMesh && o.geometry?.attributes.position) teile.push(o); });
  const bb = new THREE.Box3(); for (const o of teile) bb.expandByObject(o, true);
  const gr = bb.getSize(new THREE.Vector3()), c = bb.getCenter(new THREE.Vector3()), f = lang ? lang / Math.max(gr.x, gr.z, 1e-3) : h / Math.max(gr.y, 1e-3);
  const korr = new THREE.Matrix4().makeScale(f, f, f).multiply(new THREE.Matrix4().makeTranslation(-c.x, -bb.min.y, -c.z));
  const mitUv = teile.every(o => o.geometry.attributes.uv), geos = [], mats = [];
  for (const o of teile) {
    const g = o.geometry.clone(); for (const n of Object.keys(g.attributes)) if (!['position', 'normal', 'uv'].includes(n) || (n === 'uv' && !mitUv)) g.deleteAttribute(n);
    for (const n of Object.keys(g.attributes)) g.setAttribute(n, alsFloat(g.attributes[n]));   // gepackt (Int16 normiert): sonst kappt applyMatrix4 auf ±1
    if (!g.attributes.normal) g.computeVertexNormals();
    g.applyMatrix4(new THREE.Matrix4().multiplyMatrices(korr, o.matrixWorld)); geos.push(g.index ? g.toNonIndexed() : g);
    const m = (Array.isArray(o.material) ? o.material[0] : o.material).clone(); if (!mitUv) m.map = null; mats.push(m);
  }
  const geo = mergeGeometries(geos, true); return geo ? { geo, mats } : null;
}

function alsFloat(a) {
  if (a.array instanceof Float32Array && !a.isInterleavedBufferAttribute && !a.normalized) return a;
  const n = a.itemSize, o = new Float32Array(a.count * n), hol = [a.getX, a.getY, a.getZ, a.getW];
  for (let i = 0; i < a.count; i++) for (let k = 0; k < n; k++) o[i * n + k] = hol[k].call(a, i);
  return new THREE.BufferAttribute(o, n);
}

// einfache Formen (lokal: +z vorn, y hoch, Boden 0); f = Farbe [r, g, b] linear
function selbstBauen(b, art, M, farbe) {
  const at = (x, y, z) => { const v = new THREE.Vector3(x, y, z).applyMatrix4(M); return v; };
  const q = (x, y, z, bb, hh, tt, f) => { const p = at(x, y, z), w = Math.atan2(M.elements[8], M.elements[10]); b.quader(p.x, p.y, p.z, w, bb, hh, tt, f); };
  const zyl = (x, y, z, r, h, f) => { const p = at(x, y, z); b.zylinder(p.x, p.y, p.z, r, h, f, 8); };
  const GRAU = [0.42, 0.44, 0.45], DUNKEL = [0.12, 0.13, 0.14], GELB = [0.92, 0.66, 0.02], HOLZ = [0.36, 0.22, 0.12], WEISS = [0.85, 0.85, 0.82];
  switch (art) {
    case 'poller': zyl(0, 0, 0, 0.08, 0.95, DUNKEL); zyl(0, 0.72, 0, 0.083, 0.08, WEISS); zyl(0, 0.84, 0, 0.083, 0.05, WEISS); break;
    case 'fahrradstaender': for (const x of [-0.8, 0, 0.8]) { zyl(x, 0, -0.3, 0.025, 0.82, GRAU); zyl(x, 0, 0.3, 0.025, 0.82, GRAU); q(x, 0.82, 0, 0.05, 0.05, 0.65, GRAU); } break;
    case 'briefkasten': zyl(0, 0, -0.05, 0.04, 0.75, GRAU); q(0, 1.0, 0, 0.5, 0.6, 0.36, GELB); q(0, 1.32, 0, 0.54, 0.05, 0.4, GELB); q(0, 1.18, 0.185, 0.3, 0.025, 0.01, DUNKEL); break;   // Einwurfschlitz
    case 'streugut': q(0, 0.33, 0, 1.1, 0.66, 0.62, [0.75, 0.42, 0.06]); q(0, 0.69, 0, 1.14, 0.07, 0.66, [0.62, 0.33, 0.04]); break;
    case 'telefonzelle': {
      for (const [x, z] of [[-0.48, -0.48], [0.48, -0.48], [-0.48, 0.48], [0.48, 0.48]]) q(x, 1.1, z, 0.06, 2.2, 0.06, GRAU);
      q(0, 1.15, -0.5, 0.92, 1.9, 0.02, [0.18, 0.24, 0.27]); q(-0.5, 1.15, 0, 0.02, 1.9, 0.92, [0.18, 0.24, 0.27]); q(0.5, 1.15, 0, 0.02, 1.9, 0.92, [0.18, 0.24, 0.27]); q(0.2, 1.15, 0.5, 0.52, 1.9, 0.02, [0.18, 0.24, 0.27]);
      q(0, 2.25, 0, 1.06, 0.12, 1.06, [0.75, 0.76, 0.76]); q(0, 1.25, -0.42, 0.28, 0.45, 0.14, DUNKEL); break; }
    case 'muellhaus': {
      for (const x of [-1.25, 1.25]) q(x, 0.68, 0, 0.08, 1.36, 1.36, HOLZ); q(0, 0.68, -0.66, 2.5, 1.36, 0.06, HOLZ);
      for (let i = 0; i < 9; i++) q(-1.1 + i * 0.275, 0.62, 0.66, 0.2, 1.24, 0.04, [0.4 + (i % 2) * 0.04, 0.25, 0.14]);
      q(0, 1.39, 0, 2.66, 0.06, 1.46, [0.3, 0.31, 0.3]); break; }
    case 'altglas': {   // Altglascontainer: Kasten mit abgeschrägtem Dach, zwei Einwurföffnungen, Kranbügel oben
      const f = ALTGLAS_FARBE[farbe ?? 0]; q(0, 0.06, 0, 1.4, 0.12, 1.3, DUNKEL); q(0, 0.78, 0, 1.46, 1.32, 1.36, f); q(0, 1.5, 0, 1.3, 0.12, 1.2, f);
      for (const x of [-0.38, 0.38]) { const p = at(x, 1.22, 0.69), w = Math.atan2(M.elements[8], M.elements[10]); b.scheibe(p.x, p.y, p.z, w, 0.13, [0.03, 0.03, 0.03], 14); }
      q(0, 1.64, 0, 0.08, 0.16, 0.5, GRAU); q(0, 1.7, 0, 0.3, 0.05, 0.08, GRAU); break; }
    case 'kotbeutel': zyl(0, 0, 0, 0.035, 1.0, GRAU); q(0, 1.15, 0.03, 0.26, 0.36, 0.18, [0.12, 0.45, 0.2]); break;
    case 'parkautomat': q(0, 0.8, 0, 0.42, 1.6, 0.3, GRAU); q(0, 1.15, 0.155, 0.3, 0.38, 0.01, DUNKEL); q(0, 1.62, 0, 0.46, 0.05, 0.34, [0.25, 0.26, 0.27]); break;
    default: return false;
  }
  return true;
}

export class StrassenMoebel {
  // daten: Weltdaten (gelaende, moebel), basis: Pfad zu den Modellen
  // deckel: Schachtdeckel [[x, z, w]] (gemeinsam/strassenausstattung.mjs) – als Modell, flach im Asphalt; ampeln: [{ x, z, w, fuss }] – Signalgeber am Mast
  constructor({ scene, daten, basis = 'modelle/strasse/', deckel = [], ampeln = [], moebelBruch = null, ampelId0 = 0 }) {
    this.scene = scene; this.netze = []; this.fehlt = []; const liste = daten.moebel ?? []; if (!liste.length && !deckel.length && !ampeln.length) return;
    const hoehe = (x, z) => daten.gelaende.hoeheAn(x, z, 0);
    this.liste = liste;
    // 9.12. umgefahrene Möbel (gemeinsam/moebelbruch.mjs, Id = Index in liste) ausblenden: Instanz auf Skala 0, bei den selbst gebauten die Dreiecke des Stücks entwerten
    this.sitz = new Map(); this.bereich = new Map(); this.wegIds = new Set(); this.einfach = null; this.einfachIndex = null;
    if (moebelBruch) { moebelBruch.hoerer.push(id => (id >= 0 ? this.ausblenden(id) : this.alleZeigen())); for (const id of moebelBruch.wegListe()) this.wegIds.add(id); }
    // selbst gebaute Stücke: sofort
    const b = new Bau(true), M = new THREE.Matrix4(), Q = new THREE.Quaternion(), Y = new THREE.Vector3(0, 1, 0);
    liste.forEach((m, id) => { if (!MODELLE[m.art]) { M.compose(new THREE.Vector3(m.x, hoehe(m.x, m.z) - 0.03, m.z), Q.setFromAxisAngle(Y, m.w), new THREE.Vector3(1, 1, 1)); const a0 = b.i.length; selbstBauen(b, m.art, M, m.farbe); this.bereich.set(id, [a0, b.i.length]); } });
    if (b.i.length) { const n = new THREE.Mesh(b.geometrie(), new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.7, metalness: 0.2 })); n.name = 'moebelEinfach'; n.castShadow = n.receiveShadow = true; scene.add(n); this.netze.push(n); this.einfach = n; this.einfachIndex = n.geometry.index.array.slice(); for (const id of this.wegIds) this.ausblenden(id); }
    // Modelle: nachladen, dann je Art ein InstancedMesh
    const lader = new GLTFLoader(); lader.setMeshoptDecoder(MeshoptDecoder);
    const deckelLaden = deckel.length ? lader.loadAsync(basis + 'schachtdeckel.glb').then(g => {
      const v = vorbereiten(g.scene, 0, 0.65); if (!v) return;
      const netz = new THREE.InstancedMesh(v.geo, v.mats, deckel.length); netz.name = 'moebel_schachtdeckel'; netz.receiveShadow = true;
      deckel.forEach(([x, z, w], i) => { M.compose(new THREE.Vector3(x, hoehe(x, z) + 0.004, z), Q.setFromAxisAngle(Y, w), new THREE.Vector3(1, 1, 1)); netz.setMatrixAt(i, M); });
      netz.computeBoundingSphere(); this.scene.add(netz); this.netze.push(netz);
    }).catch(e => { this.fehlt.push('schachtdeckel'); console.warn('Straßenmöbel fehlt:', 'schachtdeckel.glb', e.message); }) : null;
    const ampelnLaden = ['kfz', 'fuss'].map(art => {
      const ids = []; ampeln.forEach((a, j) => { if (!!a.fuss === (art === 'fuss')) ids.push(ampelId0 + j); }); const orte = ids.map(id => ampeln[id - ampelId0]); if (!orte.length) return null;
      return lader.loadAsync(basis + 'ampel_' + art + '.glb').then(g => {
        const v = vorbereiten(g.scene, AMPEL[art].h); if (!v) return;
        const netz = new THREE.InstancedMesh(v.geo, v.mats, orte.length); netz.name = 'moebel_ampel_' + art; netz.castShadow = netz.receiveShadow = true;
        orte.forEach((a, i) => { const sx = Math.sin(a.w), sz = Math.cos(a.w); M.compose(new THREE.Vector3(a.x + sx * AMPEL.vor, hoehe(a.x, a.z) + AMPEL[art].unten, a.z + sz * AMPEL.vor), Q.setFromAxisAngle(Y, a.w), new THREE.Vector3(1, 1, 1)); netz.setMatrixAt(i, M); this.sitz.set(ids[i], { netz, i, M: M.clone() }); if (this.wegIds.has(ids[i])) this.ausblenden(ids[i]); });
        netz.computeBoundingSphere(); this.scene.add(netz); this.netze.push(netz);
      }).catch(e => { this.fehlt.push('ampel_' + art); console.warn('Straßenmöbel fehlt:', 'ampel_' + art + '.glb', e.message); });
    });
    this.fertig = Promise.all([deckelLaden, ...ampelnLaden, ...Object.entries(MODELLE).map(async ([art, datei]) => {
      const ids = []; liste.forEach((m, id) => { if (m.art === art) ids.push(id); }); const orte = ids.map(id => liste[id]); if (!orte.length) return;
      let v = null; try { v = vorbereiten((await lader.loadAsync(basis + datei)).scene, MOEBEL[art].h); } catch (e) { this.fehlt.push(art); console.warn('Straßenmöbel fehlt:', datei, e.message); return; }
      if (!v) return;
      if (art === 'muelleimer') v.mats = v.mats.map(tonnenMaterial);   // 9.12. vier Farben wie die Tonnen an den Häusern
      const netz = new THREE.InstancedMesh(v.geo, v.mats, orte.length); netz.name = 'moebel_' + art; netz.castShadow = art !== 'strommast' || true; netz.receiveShadow = true;
      const P = new THREE.Vector3(), S = new THREE.Vector3(1, 1, 1);
      orte.forEach((m, i) => {
        const c = Math.cos(m.w), s = Math.sin(m.w), l = MOEBEL[art].l / 2, t = MOEBEL[art].b / 2;   // breite Stücke: auf die tiefste Ecke stellen (am Hang nicht schwebend)
        const y = Math.min(...[[0, 0], [l, t], [-l, t], [l, -t], [-l, -t]].map(([u, w2]) => hoehe(m.x + u * c + w2 * s, m.z - u * s + w2 * c)));
        M.compose(P.set(m.x, y - 0.02, m.z), Q.setFromAxisAngle(Y, m.w), S); netz.setMatrixAt(i, M); this.sitz.set(ids[i], { netz, i, M: M.clone() }); if (this.wegIds.has(ids[i])) this.ausblenden(ids[i]);
        if (art === 'muelleimer') netz.setColorAt(i, new THREE.Color(TONNEN_FARBEN[Math.abs(Math.round(m.x * 7 + m.z * 13)) % TONNEN_FARBEN.length]));
      });
      netz.computeBoundingSphere(); this.scene.add(netz); this.netze.push(netz);
    })]);
  }
  // Möbel id (Index in der Möbelliste) ist umgefahren: unsichtbar machen (kommt das Modell erst später, merkt sich wegIds es)
  ausblenden(id) {
    this.wegIds.add(id);
    const s = this.sitz.get(id); if (s) { const Z = new THREE.Matrix4().makeScale(0, 0, 0); Z.setPosition(s.M.elements[12], s.M.elements[13], s.M.elements[14]); s.netz.setMatrixAt(s.i, Z); s.netz.instanceMatrix.needsUpdate = true; }
    const r = this.bereich.get(id); if (r && this.einfach) { this.einfach.geometry.index.array.fill(0, r[0], r[1]); this.einfach.geometry.index.needsUpdate = true; }
  }
  // neue Runde: alles wieder da
  alleZeigen() {
    for (const s of this.sitz.values()) { s.netz.setMatrixAt(s.i, s.M); s.netz.instanceMatrix.needsUpdate = true; }
    if (this.einfach) { this.einfach.geometry.index.array.set(this.einfachIndex); this.einfach.geometry.index.needsUpdate = true; }
    this.wegIds.clear();
  }
}

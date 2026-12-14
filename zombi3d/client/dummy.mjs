// Schuss- und Sprengdummys im Schießstand (gemeinsam/dummy.mjs, server/dummies.mjs): Zivilfigur in Ruhehaltung, Kopf glatt und fleischfarben (ohne Gesicht,
// Haare, Augen), steht frei. Die Haltung ist fest: Einmal gestellt, wird die Figur als starres Netz für die Löcher „gebacken“ (backen), die Löcher sitzen
// dort, wo der Strahl des Treffers die Figur trifft (schießt er zwischen Arm und Rumpf hindurch, gibt es kein Loch). Umfallen: um die Füße in Richtung
// weg von der Sprengung kippen, nach DUMMY.liegen s wieder aufrichten (der Server sagt, wann).
import * as THREE from 'three';
import * as SkeletonUtils from './lib/jsm/utils/SkeletonUtils.js';
import { figurLaden } from './figur.mjs';
import { GLTFLoader } from './lib/jsm/loaders/GLTFLoader.js';
import { MeshoptDecoder } from './lib/jsm/libs/meshopt_decoder.module.js';
import { DUMMY } from '../gemeinsam/dummy.mjs';
import { FAHRZEUGE } from '../gemeinsam/fahrzeuge.mjs';

const HAUT = new THREE.MeshStandardMaterial({ color: 0xd9a77f, roughness: 0.55 });   // Gelatine-/Silikonhaut
const LOCH = new THREE.MeshBasicMaterial({ color: 0x170b08, polygonOffset: true, polygonOffsetFactor: -4, polygonOffsetUnits: -4 });
const LOCH_G = new THREE.CircleGeometry(1, 10);
const LOCH_R = [0.012, 0.008];   // m: Kugel, Splitter
const KIPP_TEMPO = [5, 1.2];     // rad/s: fallen, aufstehen

// Figur in Ruhehaltung (Idle, erster Augenblick) als Kopie; Haare/Augen weg, alles glatt und fleischfarben
function dummyFigur(daten) {
  const k = SkeletonUtils.clone(daten.szene); k.scale.multiplyScalar(daten.skala);
  const mixer = new THREE.AnimationMixer(k), idle = daten.clips?.Idle; if (idle) { mixer.clipAction(idle).play(); mixer.update(0.2); }
  k.traverse(o => {
    if (!o.isMesh) return; o.castShadow = o.receiveShadow = true;
    const mn = o.material?.name ?? '';
    if (/opacity|hair|eyelash|eye/i.test(mn)) o.visible = false;
    else o.material = HAUT;   // 13.12. Gregor „Dummys ausziehen und kpl. fleischfarben“: ganz in Haut (Kleidung und Körper sind ein Netz)
  });
  return k;
}
// Blechschild auf zwei Pfosten (Sprengplatz): Vorderseite +z, Unterkante 0,95 m
let schildTex = null;
function schildModell() {
  if (!schildTex) {
    const c = document.createElement('canvas'); c.width = 256; c.height = 180; const x = c.getContext('2d');
    x.fillStyle = '#e9e6dc'; x.fillRect(0, 0, 256, 180); x.strokeStyle = '#b0201a'; x.lineWidth = 14; x.strokeRect(7, 7, 242, 166);
    x.fillStyle = '#1b1b1b'; x.font = 'bold 34px sans-serif'; x.textAlign = 'center'; x.fillText('SPLITTER-', 128, 82); x.fillText('PROBE', 128, 126);
    schildTex = new THREE.CanvasTexture(c); schildTex.colorSpace = THREE.SRGBColorSpace;
  }
  const g = new THREE.Group(), blech = new THREE.Mesh(new THREE.BoxGeometry(1, 0.7, 0.02), [0, 1, 2, 3].map(() => new THREE.MeshStandardMaterial({ color: 0x9a9da0, metalness: 0.5, roughness: 0.6 })).concat([new THREE.MeshStandardMaterial({ map: schildTex, roughness: 0.7 }), new THREE.MeshStandardMaterial({ color: 0x9a9da0, metalness: 0.5, roughness: 0.6 })]));
  blech.position.y = 1.3; g.add(blech);
  const pf = new THREE.MeshStandardMaterial({ color: 0x6d7175, metalness: 0.6, roughness: 0.5 });
  for (const q of [-0.4, 0.4]) { const p = new THREE.Mesh(new THREE.CylinderGeometry(0.03, 0.03, 1.7, 8), pf); p.position.set(q, 0.85, -0.03); g.add(p); }
  g.traverse(o => { if (o.isMesh) o.castShadow = o.receiveShadow = true; });
  return g;
}
// Paket 4: Pappkamerad des Übungshauses auf einem Holzfuß (Vorderseite +z): Feind (oliv, Helm, Gewehr im Anschlag) oder Zivilist (blau, Hände erhoben)
const scheibenTex = new Map();
function scheibeModell(bild = 'feind') {
  if (!scheibenTex.has(bild)) {
    const c = document.createElement('canvas'); c.width = 128; c.height = 400; const x = c.getContext('2d'), feind = bild !== 'zivil';
    x.fillStyle = '#cdb48a'; x.fillRect(0, 0, 128, 400);   // Pappe
    x.fillStyle = feind ? '#3d4a2c' : '#2f5d8c';
    x.beginPath(); x.arc(64, 52, 22, 0, Math.PI * 2); x.fill();   // Kopf
    if (feind) { x.beginPath(); x.ellipse(64, 40, 30, 18, 0, Math.PI, 0); x.fill(); }   // Helm
    x.beginPath(); x.moveTo(30, 82); x.lineTo(98, 82); x.lineTo(104, 230); x.lineTo(24, 230); x.closePath(); x.fill();   // Rumpf
    x.fillRect(32, 228, 26, 168); x.fillRect(70, 228, 26, 168);   // Beine
    if (feind) { x.fillStyle = '#1d1d1d'; x.fillRect(14, 120, 112, 12); x.fillRect(30, 130, 12, 34); x.fillStyle = '#3d4a2c'; x.fillRect(22, 100, 20, 40); x.fillRect(86, 100, 20, 40); }   // Gewehr quer, Arme
    else { x.fillRect(8, 20, 18, 80); x.fillRect(102, 20, 18, 80); x.fillStyle = '#e0c4a0'; x.beginPath(); x.arc(17, 16, 11, 0, Math.PI * 2); x.arc(111, 16, 11, 0, Math.PI * 2); x.fill(); }   // Hände hoch
    const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; scheibenTex.set(bild, t);
  }
  const g = new THREE.Group(), pappe = new THREE.MeshStandardMaterial({ color: 0xcdb48a, roughness: 0.95 });
  const brett = new THREE.Mesh(new THREE.BoxGeometry(0.52, 1.62, 0.02), [pappe, pappe, pappe, pappe, new THREE.MeshStandardMaterial({ map: scheibenTex.get(bild), roughness: 0.9 }), pappe]);
  brett.position.y = 0.25 + 0.81; g.add(brett);
  const holz = new THREE.MeshStandardMaterial({ color: 0x7a5530, roughness: 0.9 });
  const fuss = new THREE.Mesh(new THREE.BoxGeometry(0.5, 0.06, 0.35), holz); fuss.position.y = 0.03; g.add(fuss);
  const latte = new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.6, 0.04), holz); latte.position.set(0, 0.3, -0.03); g.add(latte);
  g.traverse(o => { if (o.isMesh) o.castShadow = o.receiveShadow = true; });
  return g;
}
// ausgebranntes Auto (Golf-Modell, dunkel und rostig, Scheiben weg) bzw. Paket 3 ein Zielfahrzeug der Drohnenausbildung (unversehrt); Längsachse z wie in client/weltobjekte.mjs
const modelle = new Map();
function fahrzeugModell(name = 'golf', rostig = true) {
  const key = name + (rostig ? ':rost' : '');
  if (!modelle.has(key)) modelle.set(key, (async () => {
    const l = new GLTFLoader(); l.setMeshoptDecoder(MeshoptDecoder);
    const s = (await l.loadAsync(`modelle/fahrzeuge/${name}.glb`)).scene, box = new THREE.Box3().setFromObject(s), gr = box.getSize(new THREE.Vector3());
    const k = (FAHRZEUGE[name]?.l ?? gr.z) / Math.max(0.1, gr.z); s.scale.setScalar(k); s.position.set(-(box.min.x + gr.x / 2) * k, -box.min.y * k + 0.02, -(box.min.z + gr.z / 2) * k);
    const rost = new THREE.Color(0x3a2a20);
    s.traverse(o => {
      if (!o.isMesh) return; o.castShadow = o.receiveShadow = true;
      if (!rostig) return;
      const ms = Array.isArray(o.material) ? o.material : [o.material];
      if (ms.some(m => m.transparent || /glas|glass|window|scheibe/i.test(m.name ?? ''))) { o.visible = false; return; }
      o.material = ms.map(m => { const n = m.clone(); n.color?.lerp(rost, 0.8).multiplyScalar(0.55); n.map = null; n.metalness = 0.2; n.roughness = 0.95; n.needsUpdate = true; return n; });
      if (o.material.length === 1) o.material = o.material[0];
    });
    const g = new THREE.Group(); g.add(s); return g;
  })().catch(() => null));
  return modelle.get(key).then(g => g?.clone(true) ?? null);
}
// Haltung als starres Netz (Koordinaten der Figur) für die Strahlprobe der Löcher
function backen(k) {
  k.updateMatrixWorld(true);
  const pos = [], idx = [], v = new THREE.Vector3(), inv = new THREE.Matrix4().copy(k.parent?.matrixWorld ?? new THREE.Matrix4()).invert();
  k.traverse(o => {
    if (!o.isMesh || !o.visible) return;
    const g = o.geometry, p = g.attributes.position, basis = pos.length / 3; if (!p) return;
    for (let i = 0; i < p.count; i++) {
      v.fromBufferAttribute(p, i); if (o.isSkinnedMesh) o.applyBoneTransform(i, v);
      v.applyMatrix4(o.matrixWorld).applyMatrix4(inv); pos.push(v.x, v.y, v.z);
    }
    if (g.index) for (let i = 0; i < g.index.count; i++) idx.push(basis + g.index.getX(i)); else for (let i = 0; i < p.count; i++) idx.push(basis + i);
  });
  const geo = new THREE.BufferGeometry(); geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); geo.setIndex(idx); geo.computeBoundingSphere();
  const m = new THREE.Mesh(geo, new THREE.MeshBasicMaterial({ side: THREE.DoubleSide })); m.updateMatrixWorld(true); return m;
}

export class DummyAnzeige {
  constructor({ scene, gelaende }) { this.scene = scene; this.gelaende = gelaende; this.liste = []; this.daten = new Map(); this.strahl = new THREE.Raycaster(); }
  async figur(name) { if (!this.daten.has(name)) this.daten.set(name, figurLaden(name).catch(() => null)); return this.daten.get(name); }
  // ganze Aufstellung (Beitritt): alte Dummys weg, neue aufstellen
  setzen(liste) {
    for (const d of this.liste) this.scene.remove(d.aussen);
    this.liste = [];
    for (const a of liste ?? []) this.aendern(a);
  }
  aendern(a) {
    let d = this.liste[a.i];
    if (!d) {
      const aussen = new THREE.Group(), kipp = new THREE.Group(), innen = new THREE.Group();
      kipp.rotation.order = 'YXZ'; aussen.add(kipp); kipp.add(innen); aussen.name = 'dummy';
      const loecher = new THREE.InstancedMesh(LOCH_G, LOCH, DUMMY.max); loecher.count = 0; loecher.frustumCulled = false; innen.add(loecher);
      d = this.liste[a.i] = { aussen, kipp, innen, loecher, netz: null, cache: new Map(), kippW: 0, ziel: 0, a };
      this.scene.add(aussen);
      const fertig = k => { if (!k || this.liste[a.i] !== d) return; const probe = new THREE.Group(); probe.add(k); d.netz = backen(k); probe.remove(k); innen.add(k); this.loecherSetzen(d); };
      if (a.art === 'schild') fertig(schildModell());
      else if (a.art === 'scheibe') fertig(scheibeModell(a.bild));
      else if (a.art === 'wrack') fahrzeugModell('golf').then(fertig);
      else if (a.art === 'fz') fahrzeugModell(a.fz ?? 'btr82', false).then(fertig);
      else this.figur(a.fig).then(daten => fertig(daten && dummyFigur(daten)));
    }
    d.a = a;
    const y = a.y ?? (this.gelaende.terrainAn ? this.gelaende.terrainAn(a.x, a.z) : this.gelaende.hoeheAn(a.x, a.z, 0));   // 12.12. a.y: Pappkameraden im Übungsgraben
    d.aussen.position.set(a.x, y, a.z); d.aussen.visible = !a.weg;
    if (a.l != null) d.richtung = a.l;
    const f = d.richtung ?? a.w; d.kipp.rotation.y = f; d.innen.rotation.y = a.w - f;
    d.ziel = a.l != null ? Math.PI / 2 : 0;
    this.loecherSetzen(d);
  }
  // Löcher auf die gebackene Figur setzen (je Loch einmal gerechnet, dann aus dem Zwischenspeicher)
  loecherSetzen(d) {
    if (!d.netz) return;
    const M = new THREE.Matrix4(), Q = new THREE.Quaternion(), S = new THREE.Vector3(), Z = new THREE.Vector3(0, 0, 1), o = new THREE.Vector3(), r = new THREE.Vector3();
    let n = 0;
    for (const h of d.a.h ?? []) {
      const key = h.join(',');
      let m = d.cache.get(key);
      if (m === undefined) {
        m = null;
        const y = h[0] / 100, a = h[1] / 100, da = h[2] / 100, R = (d.a.art === 'wrack' ? 2.4 : d.a.art === 'fz' ? 2.8 : d.a.art === 'scheibe' ? 0.35 : d.a.art === 'schild' ? 0.6 : DUMMY.r) + 0.05;
        r.set(Math.sin(da), 0, Math.cos(da)); o.set(Math.sin(a) * R, y, Math.cos(a) * R).addScaledVector(r, -1.2);
        this.strahl.set(o, r); this.strahl.far = 2.5 + 2 * R;
        const hit = this.strahl.intersectObject(d.netz, false)[0];
        if (hit?.face) {
          const nrm = hit.face.normal.clone(); if (nrm.dot(r) > 0) nrm.negate();
          const s = LOCH_R[h[3] ? 1 : 0] * (0.8 + ((h[0] * 7 + h[1] * 13) % 10) / 25);
          m = new THREE.Matrix4().compose(hit.point.clone().addScaledVector(nrm, 0.003), Q.setFromUnitVectors(Z, nrm).clone(), S.set(s, s, s).clone());
        }
        d.cache.set(key, m);
      }
      if (m && n < DUMMY.max) d.loecher.setMatrixAt(n++, m);
    }
    d.loecher.count = n; d.loecher.instanceMatrix.needsUpdate = true;
    if (d.cache.size > DUMMY.max * 3) d.cache.clear();
  }
  aktualisieren(dt) {
    for (const d of this.liste) {
      if (!d || d.kippW === d.ziel) continue;
      const v = KIPP_TEMPO[d.ziel > d.kippW ? 0 : 1] * dt;
      d.kippW = d.ziel > d.kippW ? Math.min(d.ziel, d.kippW + v) : Math.max(d.ziel, d.kippW - v);
      d.kipp.rotation.x = d.kippW; d.kipp.position.y = Math.sin(d.kippW) * 0.12;
      if (d.kippW === 0 && d.ziel === 0) { d.kipp.rotation.y = d.a.w; d.innen.rotation.y = 0; d.richtung = null; }
    }
  }
  entsorgen() { this.setzen([]); }
}

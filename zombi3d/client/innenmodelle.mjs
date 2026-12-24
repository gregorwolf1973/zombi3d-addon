// Möbelmodelle der Innenräume (M4a): Kenney Furniture/Survival Kit (CC0, client/modelle/innen/*.glb). Jede Möbelart wird auf ihr Katalogmaß (Breite × Tiefe × Höhe) gestreckt und
// bekommt den Ursprung Mitte/Boden; die Vorderseite zeigt nach +z (Kenney). Gezeichnet wird per InstancedMesh je Modellteil – nur Häuser nahe am Spieler.
// Oberflächen (0.26.1): alle Modelle teilen EIN beleuchtetes Material (moebelmaterial.mjs); Farbe und Abnutzung je Stück im Instanz-Attribut aStil.
import * as THREE from 'three';
import { GLTFLoader } from './lib/jsm/loaders/GLTFLoader.js';
import { MeshoptDecoder } from './lib/jsm/libs/meshopt_decoder.module.js';
import { MOEBEL, MODELLE } from '../gemeinsam/moebelkatalog.mjs';
import { schnittAnwenden } from './innenschnitt.mjs';
import { ZUSTAND_LOOK } from '../gemeinsam/innendeko.mjs';
import { moebelMaterial } from './moebelmaterial.mjs';
import { moebelStil } from '../gemeinsam/moebelstoffe.mjs';
import { moebelFormen, formName } from './wohnmoebel.mjs';
import { SPAREN } from './sparen.mjs';
import { GESCHOSS_H } from '../gemeinsam/innenplan.mjs';

const lader = new GLTFLoader(); lader.setMeshoptDecoder(MeshoptDecoder);
const DREHUNG = {};   // Korrektur der Vorderseite je Modell (rad), falls ein Modell nicht nach +z blickt

export async function moebelLaden() {
  const modelle = new Map();
  await Promise.all(MODELLE.map(async n => {
    try { const g = await lader.loadAsync('modelle/innen/' + n + '.glb'); g.scene.updateMatrixWorld(true); modelle.set(n, g.scene); } catch (e) { console.warn('Möbelmodell ' + n + ' fehlt:', e.message); }
  }));
  return modelle;
}

// 17.12. weicher Schatten unter den Möbeln (ohne ihn wirken sie wie aufgesetzt): eine Fläche je Stück, zwei Stärken – geschlossene Möbel kräftig, solche auf Beinen schwach
const LUFTIG = new Set(['esstisch', 'stuhl', 'couchtisch', 'bank', 'hocker', 'buerostuhl', 'werkbank', 'werkbank_stahl', 'stehlampe', 'waschbecken', 'absperrung', 'barrikade_bretter', 'barrikade_klein', 'arbeitsbuehne', 'turmbock', 'waffengestell', 'feldbett']), SCHATTEN_RAND = 0.16;
function schattenBild(n = 64) {   // Rechteck mit weichem Rand: innen dicht, außen aus
  const d = new Uint8Array(n * n * 4), k = v => { const t = Math.min(1, (n / 2 - Math.abs(v - n / 2 + 0.5)) / (n * 0.24)); return t * t * (3 - 2 * t); };
  for (let i = 0; i < n * n; i++) { const a = Math.round(255 * k(i % n) * k(Math.floor(i / n))); d.set([a, a, a, 255], i * 4); } const t = new THREE.DataTexture(d, n, n); t.magFilter = t.minFilter = THREE.LinearFilter; t.needsUpdate = true; return t;
}

const BRUESTUNG = 0.8;   // m: Fenster beginnen 0,85 m über dem Boden (gemeinsam/innenplan.mjs FENSTER_Z)
export class MoebelZeichner {
  constructor(scene, modelle, liste, yf, zustaende = [], kapazitaet = 360, formen = !SPAREN) {   // zustaende[k] = Zustand des Hauses k (P7: Farbstich, Abnutzung)
    this.scene = scene; this.liste = liste; this.yf = yf; this.zustaende = zustaende; this.teile = new Map();   // yf[k] = Hausboden des Hauses k; teile: Modellname → { teile: [{ mesh, m (Teilmatrix), stil }], bb }
    const material = this.material = schnittAnwenden(moebelMaterial(), false, null, true);   // alle umgerechneten Modelle (tools/innen_modelle.mjs) teilen ein Material
    for (const [name, wurzel] of modelle) {
      const bb = new THREE.Box3().setFromObject(wurzel), teile = [];
      wurzel.traverse(o => {
        if (!o.isMesh) return;
        let mat = material, stil = null;
        if (o.geometry.attributes._stoff) o.geometry.setAttribute('aStil', stil = new THREE.InstancedBufferAttribute(new Float32Array(kapazitaet * 4), 4));
        else mat = schnittAnwenden(o.material.clone(), false, null, true);
        const mesh = new THREE.InstancedMesh(o.geometry, mat, kapazitaet); mesh.setColorAt(0, new THREE.Color(1, 1, 1)); mesh.count = 0; mesh.visible = false; mesh.frustumCulled = false; mesh.castShadow = false; mesh.receiveShadow = true; scene.add(mesh);
        teile.push({ mesh, m: o.matrixWorld.clone(), stil });
      });
      this.teile.set(name, { teile, bb });
    }
    if (formen) for (const [name, geo] of moebelFormen()) {   // 18.12.: Wohnmöbel als gebaute Formen (eine Form je Möbelart und Variante), Maße schon richtig
      const stil = new THREE.InstancedBufferAttribute(new Float32Array(kapazitaet * 4), 4); geo.setAttribute('aStil', stil);
      const mesh = new THREE.InstancedMesh(geo, material, kapazitaet); mesh.setColorAt(0, new THREE.Color(1, 1, 1)); mesh.count = 0; mesh.visible = false; mesh.castShadow = false; mesh.receiveShadow = true; scene.add(mesh); this.teile.set(name, { teile: [{ mesh, m: new THREE.Matrix4(), stil }], form: true });
    }
    if (formen) { const bild = schattenBild(), flaeche = new THREE.PlaneGeometry(1, 1).rotateX(-Math.PI / 2); this.schatten = [0.62, 0.34].map(opacity => {
      const m = new THREE.InstancedMesh(flaeche, schnittAnwenden(new THREE.MeshBasicMaterial({ color: 0x000000, alphaMap: bild, transparent: true, opacity, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -2 }), false, null, true), 700); m.name = 'moebelschatten'; m.count = 0; m.visible = false; m.renderOrder = 1; scene.add(m); return m;
    }); }
    this.norm = new Map();   // Möbelart|Modell → Normalisierungsmatrix
  }
  // Modell auf das Katalogmaß der Möbelart strecken, Ursprung Mitte/Boden
  normMatrix(art, modell) {
    const key = art + '|' + modell; let n = this.norm.get(key); if (n !== undefined) return n;
    const t = this.teile.get(modell), k = MOEBEL[art];
    if (!t) n = null; else if (t.form) n = new THREE.Matrix4();
    else { const sz = t.bb.getSize(new THREE.Vector3()), c = t.bb.getCenter(new THREE.Vector3()); n = new THREE.Matrix4().makeScale(k.b / sz.x, k.h / sz.y, k.t / sz.z).multiply(new THREE.Matrix4().makeTranslation(-c.x, -t.bb.min.y, -c.z)).premultiply(new THREE.Matrix4().makeRotationY(DREHUNG[modell] ?? 0)); }
    this.norm.set(key, n); return n;
  }
  // Möbel der Häuser `nahe` (Menge von Hausindizes) in die Instanzpuffer schreiben; hoch: Häuser, deren Obergeschoss nur von unten zu sehen ist – dort nur, was über die Fensterbrüstung reicht
  setzen(nahe, hoch = null) {
    const T = new THREE.Matrix4(), R = new THREE.Matrix4(), M = new THREE.Matrix4(), K = new THREE.Matrix4(), C = new THREE.Color(), je = new Map();
    // je Haus nachschlagen statt die Möbel der ganzen Karte durchzugehen (Reihenfolge wie in der Liste: nach Haus)
    if (this.jeHausVon !== this.liste) { this.jeHausVon = this.liste; this.jeHaus = new Map(); this.jeHausBis = 0; }
    for (; this.jeHausBis < this.liste.length; this.jeHausBis++) { const m = this.liste[this.jeHausBis]; let l = this.jeHaus.get(m.haus); if (!l) this.jeHaus.set(m.haus, l = []); l.push(m); }   // nachgeladene Häuser hängen hinten an dieselbe Liste an
    for (const nr of [...nahe].sort((a, b) => a - b)) for (const m of this.jeHaus.get(nr) ?? []) {
      const k = MOEBEL[m.art]; if (!k || (m.haus !== this.drin && this.ragt?.(m)) || (hoch?.has(nr) && (m.y ?? 0) >= GESCHOSS_H - 0.3 && (m.y ?? 0) - GESCHOSS_H + (m.u ? k.t : k.h) < BRUESTUNG)) continue;   // 23.12. ragt über das niedrige Dach: nur von drinnen zu sehen
      const form = formName(m.art, m.v ?? k.modell), modell = this.teile.has(form) ? form : this.teile.has(formName(m.art, k.modell)) ? formName(m.art, k.modell) : this.teile.has(m.v) ? m.v : k.modell;
      if (!je.has(modell)) je.set(modell, []); je.get(modell).push(m);
    }
    if (this.schatten) {
      const z = [0, 0]; for (const l of je.values()) for (const m of l) { const k = MOEBEL[m.art]; if (k.deko || k.flach || (m.y ?? 0) > 0.02) continue; const a = LUFTIG.has(m.art) ? 1 : 0, s = this.schatten[a]; if (z[a] >= s.instanceMatrix.count) continue;
        s.setMatrixAt(z[a]++, M.copy(T.makeTranslation(m.x, this.yf[m.haus] + (m.y ?? 0) + 0.012, m.z)).multiply(R.makeRotationY(m.w)).multiply(K.makeScale(k.b + SCHATTEN_RAND * 2, 1, (m.u ? k.h : k.t) + SCHATTEN_RAND * 2))); }
      this.schatten.forEach((s, a) => { s.count = z[a]; s.visible = z[a] > 0; s.instanceMatrix.needsUpdate = true; if (z[a]) s.computeBoundingSphere(); });
    }
    for (const [name, t] of this.teile) {
      const l = je.get(name) ?? [];
      for (const tl of t.teile) {
        const n = Math.min(l.length, tl.mesh.instanceMatrix.count);
        for (let i = 0; i < n; i++) {
          const m = l[i], k = MOEBEL[m.art], yf = this.yf[m.haus];
          T.makeTranslation(m.x, yf + (m.y ?? 0) + 0.003, m.z); R.makeRotationY(m.w);
          M.copy(T).multiply(R);
          if (m.u) M.multiply(K.makeTranslation(0, k.t / 2, -m.u * k.h / 2)).multiply(K.makeRotationX(m.u * Math.PI / 2));   // umgekippt: liegt auf der Vorder- bzw. Rückseite, Mitte bleibt
          else if (m.k) M.multiply(K.makeRotationZ(((i % 2) * 2 - 1) * (k.flach ? 0 : 0.07)));   // kaputt: steht schief
          tl.mesh.setMatrixAt(i, M.multiply(this.normMatrix(m.art, name)).multiply(tl.m));
          const zustand = this.zustaende[m.haus], f = (ZUSTAND_LOOK[zustand] ?? ZUSTAND_LOOK.bewohnt).moebel, d = m.k ? 0.8 : 1;
          tl.mesh.setColorAt(i, C.setRGB(f[0] * d, f[1] * d, f[2] * d));
          if (tl.stil) tl.stil.array.set(moebelStil(m.haus, m.art, zustand, !!m.k, m.x + ',' + m.z), i * 4);
        }
        tl.mesh.count = n; tl.mesh.visible = n > 0; tl.mesh.instanceMatrix.needsUpdate = true;
        if (tl.mesh.instanceColor) tl.mesh.instanceColor.needsUpdate = true; if (tl.stil) tl.stil.needsUpdate = true;   // 13.12.: stand seit 11.12. hinter dem Kommentar unten – Farbe und Stil neuer Möbel kamen nicht an (schwarze Stücke)
        if (n > 0) { tl.mesh.computeBoundingSphere(); tl.mesh.frustumCulled = true; }   // 11.12. Tablet: Möbelarten außerhalb des Bildes nicht zeichnen (vorher immer gezeichnet)
      }
    }
  }
}

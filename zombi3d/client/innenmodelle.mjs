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

const lader = new GLTFLoader(); lader.setMeshoptDecoder(MeshoptDecoder);
const DREHUNG = {};   // Korrektur der Vorderseite je Modell (rad), falls ein Modell nicht nach +z blickt

export async function moebelLaden() {
  const modelle = new Map();
  await Promise.all(MODELLE.map(async n => {
    try { const g = await lader.loadAsync('modelle/innen/' + n + '.glb'); g.scene.updateMatrixWorld(true); modelle.set(n, g.scene); } catch (e) { console.warn('Möbelmodell ' + n + ' fehlt:', e.message); }
  }));
  return modelle;
}

export class MoebelZeichner {
  constructor(scene, modelle, liste, yf, zustaende = [], kapazitaet = 360) {   // zustaende[k] = Zustand des Hauses k (P7: Farbstich, Abnutzung)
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
    this.norm = new Map();   // Möbelart|Modell → Normalisierungsmatrix
  }
  // Modell auf das Katalogmaß der Möbelart strecken, Ursprung Mitte/Boden
  normMatrix(art, modell) {
    const key = art + '|' + modell; let n = this.norm.get(key); if (n !== undefined) return n;
    const t = this.teile.get(modell), k = MOEBEL[art];
    if (!t) n = null;
    else { const sz = t.bb.getSize(new THREE.Vector3()), c = t.bb.getCenter(new THREE.Vector3()); n = new THREE.Matrix4().makeScale(k.b / sz.x, k.h / sz.y, k.t / sz.z).multiply(new THREE.Matrix4().makeTranslation(-c.x, -t.bb.min.y, -c.z)).premultiply(new THREE.Matrix4().makeRotationY(DREHUNG[modell] ?? 0)); }
    this.norm.set(key, n); return n;
  }
  // Möbel der Häuser `nahe` (Menge von Hausindizes) in die Instanzpuffer schreiben
  setzen(nahe) {
    const T = new THREE.Matrix4(), R = new THREE.Matrix4(), M = new THREE.Matrix4(), K = new THREE.Matrix4(), C = new THREE.Color(), je = new Map();
    // je Haus nachschlagen statt die Möbel der ganzen Karte durchzugehen (Reihenfolge wie in der Liste: nach Haus)
    if (this.jeHausVon !== this.liste) { this.jeHausVon = this.liste; this.jeHaus = new Map(); this.jeHausBis = 0; }
    for (; this.jeHausBis < this.liste.length; this.jeHausBis++) { const m = this.liste[this.jeHausBis]; let l = this.jeHaus.get(m.haus); if (!l) this.jeHaus.set(m.haus, l = []); l.push(m); }   // nachgeladene Häuser hängen hinten an dieselbe Liste an
    for (const nr of [...nahe].sort((a, b) => a - b)) for (const m of this.jeHaus.get(nr) ?? []) {
      const k = MOEBEL[m.art]; if (!k) continue;
      const modell = this.teile.has(m.v) ? m.v : k.modell;
      if (!je.has(modell)) je.set(modell, []); je.get(modell).push(m);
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

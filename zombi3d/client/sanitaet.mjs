// Sanitätsstelle (gemeinsam/sanitaet.mjs, Nachricht 'san'): Unimog im Flecktarn mit Rotem Kreuz auf weißem Feld (beide Seiten, Dach) und eine Reihe Feldbetten.
import * as THREE from 'three';
import { FAHRZEUGE } from '../gemeinsam/fahrzeuge.mjs';
import { SAN, sanTeile, sanHindernisse } from '../gemeinsam/sanitaet.mjs';
import { modellLage } from './weltobjekte.mjs';
import { flecktarnAnlegen } from './flecktarn.mjs';
import { feldbettGeometrie, feldbettStoff } from './feldbett.mjs';
import { mergeGeometries } from './lib/jsm/utils/BufferGeometryUtils.js';
import { SPAREN } from './sparen.mjs';

function kreuzBild() {
  const c = document.createElement('canvas'); c.width = c.height = 128; const g = c.getContext('2d');
  g.fillStyle = '#f4f4f0'; g.fillRect(0, 0, 128, 128); g.fillStyle = '#c8141c'; g.fillRect(50, 16, 28, 96); g.fillRect(16, 50, 96, 28);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return t;
}

export class SanitaetKlient {
  // k: { netz, scene, gelaende, kollision, modelle: () => Map der Fahrzeugmodelle }
  constructor(k) { Object.assign(this, k); this.gruppe = null; this.platz = null; this.netz.ereignis.san = m => this.setzen(m); }
  setzen(m) {
    if (this.gruppe) { this.scene.remove(this.gruppe); this.gruppe.traverse(o => { o.geometry?.dispose?.(); }); this.gruppe = null; }
    this.platz = m?.length ? { x: m[0] / 100, z: m[1] / 100, w: m[2] / 1000, eb: m[3] ?? 0 } : null;   // eb: Geschoss (Tiefgarage)
    this.kollision?.setzeSan?.(sanHindernisse(this.platz), this.platz?.eb ?? 0);
    if (this.platz) this.bauen();
  }
  bauen() {
    const p = this.platz, t = sanTeile(p.x, p.z, p.w), hoch = (x, z) => this.gelaende.hoeheAn(x, z, p.eb ?? 0), g = this.gruppe = new THREE.Group(), U = FAHRZEUGE.unimog;
    const wagen = new THREE.Group(); wagen.position.set(p.x, hoch(p.x, p.z), p.z); wagen.rotation.y = p.w; g.add(wagen);
    const mod = this.modelle?.()?.get('unimog');
    if (!mod && this.laden && !this.wartet) { this.wartet = true; Promise.resolve(this.laden('unimog')).then(() => { this.wartet = false; if (this.platz === p && this.modelle?.()?.get('unimog')) this.setzen([p.x * 100, p.z * 100, p.w * 1000, p.eb ?? 0]); }).catch(() => { this.wartet = false; }); }   // Modell erst nachladen (Schießstand in der Spielart Zombies)
    if (mod) { const lage = modellLage(mod, U.l), klon = mod.clone(true), innen = new THREE.Group(); klon.traverse(o => { if (o.isMesh) { o.castShadow = true; o.receiveShadow = true; } }); flecktarnAnlegen(klon); innen.scale.setScalar(lage.f); innen.position.set(lage.x, lage.y, lage.z); innen.add(klon); wagen.add(innen); }
    const kreuz = new THREE.MeshLambertMaterial({ map: kreuzBild(), side: THREE.DoubleSide }), feld = new THREE.PlaneGeometry(1.1, 1.1);
    for (const s of [1, -1]) { const m = new THREE.Mesh(feld, kreuz); m.position.set(s * (U.b / 2 + 0.03), U.h * 0.62, -U.l * 0.18); m.rotation.y = s * Math.PI / 2; wagen.add(m); }
    const dach = new THREE.Mesh(feld, kreuz); dach.position.set(0, U.h + 0.03, -U.l * 0.18); dach.rotation.x = -Math.PI / 2; wagen.add(dach);
    // Feldbetten (client/feldbett.mjs): abwechselnd belegt, jedes zweite mit Infusionsständer – alles ein Netz
    const teile = t.betten.map((b, i) => feldbettGeometrie({ l: SAN.bettL, b: SAN.bettB, h: SAN.bettH, art: [3, 2, 3, 0, 3, 1][i % 6], saat: i + 2, tropf: i % 2 === 0, fein: !SPAREN }).applyMatrix4(new THREE.Matrix4().makeRotationY(b.w).setPosition(b.x - p.x, hoch(b.x, b.z), b.z - p.z)));
    const netz = new THREE.Mesh(teile.length ? mergeGeometries(teile) : new THREE.BufferGeometry(), feldbettStoff()); netz.position.set(p.x, 0, p.z); netz.castShadow = netz.receiveShadow = true; netz.name = 'feldbetten'; g.add(netz);
    this.scene.add(g);
  }
}

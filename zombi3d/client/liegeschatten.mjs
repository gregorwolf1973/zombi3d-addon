// 20.12. Gregor („Liegende schweben“): gemessen lagen sie nur ~3 cm zu hoch, den Eindruck machte der fehlende Schatten unter dem Körper (Stufe Mittel: Sonne steil, Schattenkarte grob).
// Ein weicher dunkler Fleck unter jedem liegenden oder gefallenen Soldaten, alle in einem InstancedMesh (ein Zeichenaufruf).
import * as THREE from 'three';

export const LIEGESCHATTEN = Object.freeze({ max: 160, breit: 1.05, lang: 2.1, hoch: 0.025, deckung: 0.62 });
function verlauf() {
  if (typeof document === 'undefined') return null;
  const c = document.createElement('canvas'); c.width = c.height = 64; const x = c.getContext('2d'); if (!x) return null;
  const g = x.createRadialGradient(32, 32, 4, 32, 32, 32); g.addColorStop(0, 'rgba(0,0,0,1)'); g.addColorStop(0.5, 'rgba(0,0,0,0.85)'); g.addColorStop(1, 'rgba(0,0,0,0)');
  x.fillStyle = g; x.fillRect(0, 0, 64, 64); const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return t;
}
export class LiegeSchatten {
  constructor(scene, max = LIEGESCHATTEN.max) {
    const geo = new THREE.PlaneGeometry(1, 1); geo.rotateX(-Math.PI / 2);
    const mat = new THREE.MeshBasicMaterial({ color: 0x000000, map: verlauf(), transparent: true, opacity: LIEGESCHATTEN.deckung, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 });
    this.netz = new THREE.InstancedMesh(geo, mat, max); this.netz.count = 0; this.netz.frustumCulled = false; this.netz.renderOrder = 1; this.netz.name = 'liegeschatten';
    this.frei = []; this.n = 0; this.max = max; this.m = new THREE.Matrix4(); this.q = new THREE.Quaternion(); this.p = new THREE.Vector3(); this.s = new THREE.Vector3(); this.Y = new THREE.Vector3(0, 1, 0);
    scene?.add(this.netz);
  }
  platz() { if (this.frei.length) return this.frei.pop(); if (this.n >= this.max) return -1; const i = this.n++; this.netz.count = this.n; return i; }
  // w = 0…1 (Anteil Liegen); richtung = Körperachse (Gier)
  setzen(i, x, y, z, richtung, w) {
    if (i < 0) return;
    if (w < 0.02) this.s.set(0, 0, 0); else this.s.set(LIEGESCHATTEN.breit * (0.5 + 0.5 * w), 1, LIEGESCHATTEN.lang * w);
    this.m.compose(this.p.set(x, y + LIEGESCHATTEN.hoch, z), this.q.setFromAxisAngle(this.Y, richtung), this.s);
    this.netz.setMatrixAt(i, this.m); this.netz.instanceMatrix.needsUpdate = true;
  }
  aus(i) { this.setzen(i, 0, 0, 0, 0, 0); }
  freigeben(i) { if (i < 0) return; this.aus(i); this.frei.push(i); }
}

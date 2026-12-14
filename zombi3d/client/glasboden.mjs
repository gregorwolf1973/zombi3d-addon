// 0.99.40 Gregor: „Bei den gebrochenen Fenstern Glas auf dem Boden.“ Unter jedem kaputten Fenster liegen draußen Scherben (Kriegsschaden und zerschossene
// Scheiben, haus.kaputt: 1 Einschüsse, 2 eingestürzt, ≥ 3 ganz heraus). Ein einziges InstancedMesh für die ganze Karte; neue Fenster werden angehängt,
// erst wenn kaputt zurückgesetzt wird (neue Front), wird alles neu gelegt. Die Lage hängt nur von der Fensternummer ab (auf allen Clients gleich).
import * as THREE from 'three';
import { hash01 } from '../gemeinsam/front.mjs';

export const GLAS = { max: 24000, wenig: 2, viel: 30, ganz: 24, weit: [0.15, 1.1], fallWeit: 0.22, gross: [0.025, 0.09] };   // Scherben; m vor der Wand (+ je m Fallhöhe); m Kantenlänge

// eine unregelmäßige, flache Scherbe (Dreieck, leicht gekippt liegt sie über das Instanz-Drehen)
function scherbenForm() {
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute([-0.5, 0, -0.35, 0.55, 0, -0.15, -0.1, 0, 0.6], 3));
  g.setAttribute('normal', new THREE.Float32BufferAttribute([0, 1, 0, 0, 1, 0, 0, 1, 0], 3));
  return g;
}
// wie viele Scherben zum kaputt-Wert
export const scherbenZahl = (k, klein) => { const n = k >= 3 ? GLAS.ganz : k >= 1.75 ? GLAS.viel : k >= 1 ? GLAS.wenig : 0; return klein ? Math.ceil(n / 2) : n; };   // 0.99.251 eingestürzt: am meisten liegt unten

export class GlasBoden {
  // k: { scene, haus (fenster, kaputt, envMap), gelaende }
  constructor(k) {
    Object.assign(this, k); const f = this.haus?.fenster ?? [];
    this.stufe = new Uint8Array(f.length); this.n = 0; this.neu = true;
    if (!f.length) return;
    this.mat = new THREE.MeshStandardMaterial({ color: 0x8da1a5, roughness: 0.08, metalness: 0.2, transparent: true, opacity: 0.42, side: THREE.DoubleSide, envMap: this.haus.envMap ?? null, envMapIntensity: 0.9, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 });
    this.netz = new THREE.InstancedMesh(scherbenForm(), this.mat, GLAS.max); this.netz.count = 0; this.netz.frustumCulled = false; this.netz.receiveShadow = true; this.netz.name = 'glasBoden';
    this.scene.add(this.netz);
    const alt = this.haus.lichtGeaendert; this.haus.lichtGeaendert = () => { alt?.(); this.neu = true; };   // jede Änderung an kaputt geht über lichtGeaendert
    this.M = new THREE.Matrix4(); this.Q = new THREE.Quaternion(); this.E = new THREE.Euler(); this.P = new THREE.Vector3(); this.S = new THREE.Vector3();
  }
  // je Bild: nur nach einer Änderung prüfen
  aktualisieren() {
    if (!this.neu || !this.netz) return; this.neu = false;
    const k = this.haus.kaputt, f = this.haus.fenster;
    let zurueck = false; for (let i = 0; i < f.length && !zurueck; i++) if (this.stufe[i] && scherbenZahl(k[i], f[i].klein) < this.stufe[i]) zurueck = true;
    if (zurueck) { this.stufe.fill(0); this.n = 0; }
    for (let i = 0; i < f.length; i++) {
      const soll = scherbenZahl(k[i], f[i].klein); if (soll <= this.stufe[i]) continue;
      this.legen(i, this.stufe[i], soll); this.stufe[i] = soll;
    }
    this.netz.count = this.n; this.netz.instanceMatrix.needsUpdate = true;
  }
  // Scherben von bis (Nummer innerhalb des Fensters) unter Fenster i legen
  legen(i, von, bis) {
    const w = this.haus.fenster[i], nx = Math.sin(w.yaw), nz = Math.cos(w.yaw), tx = nz, tz = -nx;   // Normale zeigt hinaus, Tangente längs der Wand
    const boden = this.gelaende?.hoeheAn?.(w.x + nx, w.z + nz, 0) ?? 0, fall = Math.max(0, w.y - boden);   // w.y = Unterkante
    for (let j = von; j < bis && this.n < GLAS.max; j++) {
      const h = (a) => hash01(i, j * 7 + a, 131);
      const raus = GLAS.weit[0] + (GLAS.weit[1] - GLAS.weit[0]) * h(1) ** 1.6 + fall * GLAS.fallWeit * h(2), quer = (h(3) - 0.5) * (w.sx * 1.15 + raus * 0.5);
      const x = w.x + nx * raus + tx * quer, z = w.z + nz * raus + tz * quer, y = (this.gelaende?.hoeheAn?.(x, z, 0) ?? boden) + 0.012 + h(4) * 0.006;
      const s = GLAS.gross[0] + (GLAS.gross[1] - GLAS.gross[0]) * h(5) ** 2;
      this.E.set((h(6) - 0.5) * 0.35, h(7) * 6.283, (h(8) - 0.5) * 0.35); this.Q.setFromEuler(this.E);
      this.M.compose(this.P.set(x, y, z), this.Q, this.S.set(s, 1, s * (0.6 + h(9) * 0.8)));
      this.netz.setMatrixAt(this.n++, this.M);
    }
  }
}

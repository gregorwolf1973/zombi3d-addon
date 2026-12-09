// Hintergärten zeichnen (Lage: gemeinsam/gartendinge.mjs): Gartenhaus, Wäschespinne, Terrassentisch mit Stühlen, Trampolin, Sandkasten, Komposter, Holzstapel – selbst aus
// einfachen Körpern gebaut (Farben je Eckpunkt), je Art EIN InstancedMesh; gezeichnet werden nur die Stücke in Sichtweite (alle paar Meter neu ausgewählt). Reine Kulisse.
import * as THREE from 'three';
import { mergeGeometries } from './lib/jsm/utils/BufferGeometryUtils.js';
import { gartenRechnen, ARTEN } from '../gemeinsam/gartendinge.mjs';

const zufall = k => { const s = Math.sin(k * 12.9898) * 43758.5453; return s - Math.floor(s); };
// Körper → Geometrie mit Farbe: geo (Box, Zylinder …), Lage x y z (Mitte), Drehung um y/x/z
function teil(geo, farbe, x, y, z, ry = 0, rx = 0, rz = 0, var_ = 0) {
  const g = geo.index ? geo.toNonIndexed() : geo; g.deleteAttribute('uv');
  g.applyMatrix4(new THREE.Matrix4().compose(new THREE.Vector3(x, y, z), new THREE.Quaternion().setFromEuler(new THREE.Euler(rx, ry, rz, 'YXZ')), new THREE.Vector3(1, 1, 1)));
  const c = new THREE.Color(farbe), n = g.attributes.position.count, f = new Float32Array(n * 3), v = 1 + var_;
  for (let i = 0; i < n; i++) { f[i * 3] = c.r * v; f[i * 3 + 1] = c.g * v; f[i * 3 + 2] = c.b * v; }
  g.setAttribute('color', new THREE.BufferAttribute(f, 3)); return g;
}
const Q = (w, h, d) => new THREE.BoxGeometry(w, h, d), Z = (r, h, s = 10) => new THREE.CylinderGeometry(r, r, h, s);
function satteldach(hx, hz, y0, y1) {   // Prisma: Traufe y0 an x = ±hx, First y1 bei x = 0, Länge entlang z
  const p = [[-hx, y0, -hz], [-hx, y0, hz], [0, y1, hz], [0, y1, -hz], [hx, y0, -hz], [hx, y0, hz]], t = [[0, 1, 2], [0, 2, 3], [5, 4, 3], [5, 3, 2], [1, 5, 2], [0, 3, 4]];
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(t.flatMap(f => f.flatMap(i => p[i])), 3)); g.computeVertexNormals(); return g;
}
const stuhl = (x, z, ry, farbe) => [teil(Q(0.42, 0.05, 0.42), farbe, x, 0.45, z, ry), teil(Q(0.42, 0.5, 0.05), farbe, x - Math.sin(ry) * 0.2, 0.72, z - Math.cos(ry) * 0.2, ry),
  ...[[-1, -1], [1, -1], [-1, 1], [1, 1]].map(([a, b]) => teil(Q(0.04, 0.45, 0.04), farbe, x + (a * Math.cos(ry) + b * Math.sin(ry)) * 0.18, 0.22, z + (b * Math.cos(ry) - a * Math.sin(ry)) * 0.18, 0))];
function terrasse(n) {
  const t = [teil(Q(1.2, 0.05, 0.8), 0xd8d4c8, 0, 0.74, 0), ...[[-1, -1], [1, -1], [-1, 1], [1, 1]].map(([a, b]) => teil(Q(0.05, 0.72, 0.05), 0x4a4d52, a * 0.55, 0.36, b * 0.34)),
    teil(Z(0.03, 2.0, 6), 0x3b3b3b, 0, 1.0, 0), teil(new THREE.ConeGeometry(1.25, 0.32, 8), 0xb83b32, 0, 2.05, 0)];
  const plaetze = [[0, 0.78, Math.PI], [0, -0.78, 0], [0.95, 0, -Math.PI / 2], [-0.95, 0, Math.PI / 2]].slice(0, n);
  for (const [x, z, ry] of plaetze) t.push(...stuhl(x, z, ry, 0x2f5d3a)); return t;
}
const BAU = {
  gartenhaus: () => [teil(Q(2.0, 2.3, 3.0), 0x9a6b3d, 0, 0.85, 0), teil(satteldach(1.2, 1.7, 2.0, 2.75), 0x4c3d34, 0, 0, 0), teil(Q(0.75, 1.75, 0.06), 0x5a3c22, 0, 0.88, 1.5), teil(Q(0.5, 0.5, 0.05), 0x9fb4bd, 1.0, 1.3, 0.3, Math.PI / 2),
    teil(Q(2.1, 0.12, 3.1), 0x6f6a62, 0, -0.05, 0), teil(Q(0.04, 0.04, 0.04), 0x222222, 0.3, 0.9, 1.55)],
  waeschespinne: () => { const t = [teil(Z(0.03, 1.8, 6), 0x8f949a, 0, 0.9, 0), teil(Z(0.06, 0.1, 6), 0x6e7378, 0, 1.8, 0)];
    for (let i = 0; i < 4; i++) { const a = i * Math.PI / 2; t.push(teil(Q(1.7, 0.02, 0.025), 0x8f949a, Math.cos(a) * 0.85, 1.76, -Math.sin(a) * 0.85, a)); }
    for (const r of [0.55, 1.1, 1.6]) for (let i = 0; i < 4; i++) { const a = i * Math.PI / 2 + Math.PI / 4, l = r * 2 * Math.SQRT1_2 * 1.0; t.push(teil(Q(r * 1.414, 0.008, 0.008), 0xe6e6e6, Math.cos(a) * r * 0.707, 1.74, -Math.sin(a) * r * 0.707, a + Math.PI / 2)); void l; }
    t.push(teil(Q(0.5, 0.012, 0.35), 0x4f7fbf, 0.9, 1.69, 0.1)); return t; },
  terrasse: () => terrasse(4), terrasse2: () => terrasse(2),
  trampolin: () => { const t = [teil(new THREE.TorusGeometry(1.75, 0.03, 6, 20).rotateX(Math.PI / 2), 0x3b4048, 0, 0.62, 0), teil(Z(1.72, 0.03, 20), 0x16191f, 0, 0.62, 0), teil(new THREE.TorusGeometry(1.6, 0.1, 6, 20).rotateX(Math.PI / 2), 0x2e6b3a, 0, 0.63, 0)];
    for (let i = 0; i < 6; i++) { const a = i * Math.PI / 3; t.push(teil(Z(0.025, 0.62, 5), 0x3b4048, Math.cos(a) * 1.7, 0.31, Math.sin(a) * 1.7)); } return t; },
  sandkasten: () => [teil(Q(1.5, 0.22, 0.05), 0x9a6b3d, 0, 0.11, 0.725), teil(Q(1.5, 0.22, 0.05), 0x9a6b3d, 0, 0.11, -0.725), teil(Q(0.05, 0.22, 1.4), 0x9a6b3d, 0.725, 0.11, 0), teil(Q(0.05, 0.22, 1.4), 0x9a6b3d, -0.725, 0.11, 0), teil(Q(1.4, 0.04, 1.4), 0xd9c48f, 0, 0.17, 0),
    teil(Z(0.09, 0.14, 8), 0xd2362b, 0.3, 0.26, 0.2)],
  komposter: () => [teil(Q(1.0, 0.9, 1.0), 0x3d4a3e, 0, 0.45, 0), teil(Q(1.04, 0.05, 1.04), 0x566657, 0, 0.93, 0, 0.3), teil(Q(0.5, 0.06, 0.5), 0x4a3320, 0.55, 0.03, 0.55)],
  holzstapel: () => { const t = [], reihen = [6, 5, 4, 3];
    reihen.forEach((n, j) => { for (let i = 0; i < n; i++) { const ton = 0.85 + zufall(j * 17 + i) * 0.35; t.push(teil(Z(0.085, 1.0, 7).rotateZ(Math.PI / 2), 0x8c5a2e, 0, 0.09 + j * 0.15, (i - (n - 1) / 2) * 0.17, 0, 0, 0, ton - 1)); } });
    for (const z of [-0.5, 0.5]) t.push(teil(Q(0.05, 0.7, 0.05), 0x5a4a38, 0.55, 0.35, z), teil(Q(0.05, 0.7, 0.05), 0x5a4a38, -0.55, 0.35, z)); return t; },
};

export class GartenDarstellung {
  constructor({ scene, daten, sparsam = false }) {
    this.sicht = sparsam ? 70 : 140; this.ort = null; this.scene = scene;
    const g = daten.gelaende, lagen = gartenRechnen({ ringe: daten.grund, haeuser: Array.isArray(daten.hausInfo) ? daten.hausInfo : daten.hausInfo?.haeuser ?? [], strassen: daten.strassen, zaeune: daten.kollision?.zaeune ?? null, grenze: daten.grenze, halb: daten.meta, kollision: daten.kollision, hoehe: (x, z) => g.terrainAn(x, z) });
    this.lagen = lagen.filter(l => !daten.kollision?.torFrei?.imStreifen(l.x, l.z, 0.5)).map(l => ({ ...l, y: g.terrainAn(l.x, l.z) - 0.04 }));
    this.mat = new THREE.MeshLambertMaterial({ vertexColors: true, side: THREE.DoubleSide }); this.meshes = new Map();
    for (const art of ARTEN) {
      const liste = this.lagen.filter(l => l.art === art); if (!liste.length) continue;
      const geo = mergeGeometries(BAU[art]()), im = new THREE.InstancedMesh(geo, this.mat, liste.length);
      im.count = 0; im.frustumCulled = false; im.castShadow = art === 'gartenhaus'; im.receiveShadow = true; scene.add(im); this.meshes.set(art, { im, liste });
    }
  }
  get instanzen() { let n = 0; for (const { im } of this.meshes.values()) n += im.count; return n; }
  aktualisieren(x, z, erzwingen = false) {
    if (!erzwingen && this.ort && Math.hypot(x - this.ort.x, z - this.ort.z) < 12) return;
    this.ort = { x, z }; const M = new THREE.Matrix4(), q = new THREE.Quaternion(), Y = new THREE.Vector3(0, 1, 0), P = new THREE.Vector3(), S = new THREE.Vector3(1, 1, 1), s2 = this.sicht * this.sicht;
    for (const { im, liste } of this.meshes.values()) {
      let n = 0; for (const l of liste) { const dx = l.x - x, dz = l.z - z; if (dx * dx + dz * dz > s2) continue; q.setFromAxisAngle(Y, l.w); im.setMatrixAt(n++, M.compose(P.set(l.x, l.y, l.z), q, S)); }
      im.count = n; im.instanceMatrix.needsUpdate = true;
    }
  }
}

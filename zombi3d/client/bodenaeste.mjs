// 26.12. Abgerissene Äste unter beschädigten Bäumen (gemeinsam/kriegsbaum.mjs): je Baum 1–4 Stück, die Farbe nach dem Zustand (grau und trocken oder verkohlt).
// Ein Zeichenaufruf je Form, nur in Sichtweite (client/instanzsicht.mjs); neu gebaut, wenn während des Spiels Bäume getroffen werden.
import * as THREE from 'three';
import { mergeGeometries } from './lib/jsm/utils/BufferGeometryUtils.js';
import { InstanzSicht } from './instanzsicht.mjs';
import { ortZufall, istHaselArt } from '../gemeinsam/baeume.mjs';

export const ASTE_WEIT = 65, ASTE_MAX = 2600;   // m; höchstens so viele auf der ganzen Karte
export const astZahl = (stufe, liegt) => (liegt ? 4 : [0, 0, 1, 2, 3, 2][stufe] ?? 0);

// ein Ast: gebogener Hauptzweig (Länge 1, liegt in x) mit drei bis vier Seitenzweigen, am dicken Ende abgerissen
function astGeometrie(saat) {
  const z = i => ortZufall(saat * 7.31 + i, i * 3.7), teile = [];
  const zweig = (p, q, r0, r1, seiten) => {
    const a = new THREE.Vector3(...p), b = new THREE.Vector3(...q), L = a.distanceTo(b), g = new THREE.CylinderGeometry(r1, r0, L, seiten, 1, false);
    g.applyQuaternion(new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), b.clone().sub(a).normalize())); g.translate((a.x + b.x) / 2, (a.y + b.y) / 2, (a.z + b.z) / 2); g.deleteAttribute('uv'); teile.push(g);
  };
  const P = Array.from({ length: 5 }, (_, i) => [i / 4 - 0.5, 0.024 + 0.05 * Math.sin(i / 4 * Math.PI) * z(1), 0.16 * (z(i + 2) - 0.5) * (i / 4)]), dick = i => 0.026 * (1 - i / 4.6);
  for (let i = 0; i < 4; i++) zweig(P[i], P[i + 1], dick(i), dick(i + 1), 5);
  for (let i = 0; i < 4; i++) { const u = 1 + Math.floor(z(i + 20) * 3), l = 0.16 + 0.22 * z(i + 30), s = i % 2 ? 1 : -1, von = P[u]; zweig(von, [von[0] + l * 0.75, Math.max(0.01, von[1] - 0.02 + 0.12 * z(i + 40)), von[2] + s * l * 0.7], dick(u) * 0.6, 0.003, 3); }
  const g = mergeGeometries(teile); g.computeBoundingSphere(); return g;
}

export class BodenAeste {
  // hoehe(x, z): sichtbare Bodenhöhe; frei(x, z): kein Haus, keine Mauer
  constructor(scene, hoehe, frei) { Object.assign(this, { scene, hoehe, frei }); this.netze = []; this.sicht = new InstanzSicht(); this.neu = true; this.uhr = 0; }
  bauen(baeume) {
    for (const n of this.netze) { this.scene.remove(n); n.dispose(); } this.netze.length = 0; this.sicht.leeren(); this.neu = false;
    this.geo ??= [astGeometrie(3), astGeometrie(11)]; this.mat ??= new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.95, metalness: 0 });
    const L = [[], []]; let zahl = 0;
    for (const b of baeume) {
      const n = astZahl(b.laubStufe ?? 0, b.gefallen); if (!n || istHaselArt(b.art)) continue;
      for (let k = 0; k < n && zahl < ASTE_MAX; k++) {
        const u = ortZufall(b.x + k * 1.3, b.z), v = ortZufall(b.z, b.x + k * 2.1), w = u * 6.283, d = 0.7 + v * Math.min(3.4, b.h * 0.35), x = b.x + Math.sin(w) * d, z = b.z + Math.cos(w) * d; if (!this.frei(x, z)) continue;
        L[(k + b.i) % 2].push({ x, z, w: v * 6.283, l: 0.7 + 1.5 * ortZufall(x, z), kohle: b.laubStufe >= 5, t: u }); zahl++;
      }
    }
    const M = new THREE.Matrix4(), P = new THREE.Vector3(), Q = new THREE.Quaternion(), S = new THREE.Vector3(), E = new THREE.Euler(), C = new THREE.Color();
    L.forEach((l, i) => {
      if (!l.length) return; const im = new THREE.InstancedMesh(this.geo[i], this.mat, l.length); im.name = 'bodenaeste'; im.receiveShadow = true; im.castShadow = false; im.frustumCulled = false;
      l.forEach((a, n) => {   // dem Hang folgen: Höhe an beiden Enden
        const c = Math.cos(a.w) * a.l / 2, s = -Math.sin(a.w) * a.l / 2, y0 = this.hoehe(a.x - c, a.z - s), y1 = this.hoehe(a.x + c, a.z + s);
        P.set(a.x, (y0 + y1) / 2, a.z); Q.setFromEuler(E.set((a.t - 0.5) * 0.4, a.w, Math.atan2(y1 - y0, a.l), 'YXZ')); S.set(a.l, a.l, a.l); im.setMatrixAt(n, M.compose(P, Q, S));
        im.setColorAt(n, a.kohle ? C.setRGB(0.018, 0.016, 0.014) : C.setRGB(0.16 + 0.07 * a.t, 0.13 + 0.055 * a.t, 0.095 + 0.045 * a.t));
      });
      this.scene.add(im); this.netze.push(im); this.sicht.merken(im);
    });
    this.zahl = zahl;
  }
  aktualisieren(x, z, dt, baeume) { this.uhr -= dt; if (this.neu && this.uhr <= 0) { this.uhr = 4; this.bauen(baeume()); } this.sicht.aktualisieren(x, z, ASTE_WEIT); }
}

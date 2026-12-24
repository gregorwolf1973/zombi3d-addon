// 24.12.2026 Gregor: „Fenster mit Zeitungen kann ich durchklettern, aber nicht runterschießen“ – was vor bzw. an den Scheiben hängt (client/kriegsschaden.mjs bretter: Zeitungen, Bretter),
// geht jetzt durch Schüsse und Durchklettern ab. Hier: Löcher im Papier (Shader) und die Stücke, die sichtbar zu Boden fallen und dort liegen bleiben.
// Wann etwas abgeht, entscheidet client/scheibenbruch.mjs (gleich für alle Spieler, der Server merkt es sich).
import * as THREE from 'three';
import { schnittAnwenden } from './innenschnitt.mjs';

export const STUECKE_MAX = 36, LIEGT_S = 180;   // so viele gefallene Stücke höchstens, so lange bleiben sie liegen (s)
const BODEN = 0.012;   // m über dem Boden

// Papier an der Scheibe: Motiv je Fenster (aVar) und bis zu zwei Einschusslöcher (aLoch: u, v, u, v auf dem Blatt; −1 = keins) mit ausgefranstem, dunklem Rand
export function papierMaterial(map) {
  const mat = new THREE.MeshLambertMaterial({ map });
  mat.onBeforeCompile = sh => {
    sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nattribute float aVar; attribute vec4 aLoch; varying vec4 vPLoch; varying vec2 vPUv; varying vec2 vPM;')
      .replace('#include <uv_vertex>', '#include <uv_vertex>\nvPUv = uv; vPLoch = aLoch; vPM = vec2(length(instanceMatrix[0].xyz), length(instanceMatrix[1].xyz));\n#ifdef USE_MAP\nvMapUv.x = (vMapUv.x + aVar) * 0.25;\n#endif');
    sh.fragmentShader = sh.fragmentShader.replace('#include <common>', `#include <common>
varying vec4 vPLoch; varying vec2 vPUv; varying vec2 vPM;
float papierLoch(vec2 p) {   // Abstand zum Lochrand in m (negativ: im Loch)
  if (p.x < 0.0) return 9.0;
  vec2 d = (vPUv - p) * vPM; float a = atan(d.y, d.x);
  return length(d) - (0.034 + 0.011 * sin(a * 3.0 + p.x * 40.0) + 0.008 * sin(a * 7.0 + p.y * 70.0) + 0.02 * pow(max(0.0, sin(a * 2.5 + p.x * 90.0)), 14.0));
}`).replace('#include <map_fragment>', `#include <map_fragment>
{ float l = min(papierLoch(vPLoch.xy), papierLoch(vPLoch.zw)); if (l < 0.0) discard; diffuseColor.rgb *= mix(0.45, 1.0, smoothstep(0.0, 0.014, l)); }`);
  };
  mat.customProgramCacheKey0 = () => 'zeitung2'; return schnittAnwenden(mat, true, 0.25);
}

export class FallStuecke {
  // hoehe(x, z, eb): Boden im Geschoss eb (drinnen Fußboden, draußen Gelände); drinnen(x, z): begehbares Haus?
  constructor({ scene, hoehe, drinnen = () => false }) { this.scene = scene; this.hoehe = hoehe; this.drinnen = drinnen; this.liste = []; }
  leeren() { for (const s of this.liste) this.weg(s); this.liste = []; }
  weg(s) { this.scene.remove(s.m); s.m.geometry.dispose(); }
  // Zeitung eines Fensters o fällt: map = Bild mit vier Motiven; nach [nx, nz]: Schussrichtung (drinnen nur in begehbaren Häusern, sonst nach draußen)
  papier(map, o, nach) {
    this.papierMat ??= schnittAnwenden(new THREE.MeshLambertMaterial({ map, side: THREE.DoubleSide }), false, null, true);
    const g = new THREE.PlaneGeometry(o.b, o.hoch, 5, 6), p = g.attributes.position, u = g.attributes.uv;
    for (let i = 0; i < p.count; i++) { p.setZ(i, 0.012 * Math.sin(p.getX(i) * 9 + o.x) * Math.cos(p.getY(i) * 7 + o.z) + 0.012); u.setX(i, (u.getX(i) + (o.v ?? 0)) * 0.25); }
    g.computeVertexNormals(); this.dazu(new THREE.Mesh(g, this.papierMat), o, nach, { y: o.y + 0.05 + o.hoch / 2, weit: 0.35 + o.hoch * 0.5, dauer: 1.5, schwung: 1 });
  }
  // Bretter: drei bis fünf Latten, die einzeln abfallen
  bretter(mat, o, nach) {
    const n = Math.max(3, Math.min(5, Math.round(o.hoch / 0.32)));
    for (let k = 0; k < n; k++) {
      const h = Math.min(0.2, o.hoch / n * 0.8), g = new THREE.BoxGeometry(o.b * (0.72 + 0.28 * Math.random()), h, 0.026), u = g.attributes.uv, t = 0.02 + 0.8 * Math.random(), c = new Float32Array(g.attributes.position.count * 3), hell = 0.65 + 0.3 * Math.random();
      for (let i = 0; i < u.count; i++) { const x = g.attributes.position.getX(i) / o.b + 0.5, y = g.attributes.position.getY(i) / h + 0.5; u.setXY(i, 0.5 + (t + 0.1 * y) * 0.5, 0.03 + 0.94 * x); c.set([hell, hell * 0.95, hell * 0.88], i * 3); }
      g.setAttribute('color', new THREE.BufferAttribute(c, 3)); this.dazu(new THREE.Mesh(g, mat), o, nach, { y: o.y + (k + 0.5) / n * o.hoch, weit: 0.3 + 0.7 * Math.random(), dauer: 0.62 + 0.08 * k, schwung: 0, dick: 0.013 });
    }
  }
  dazu(m, o, nach, { y, weit, dauer, schwung, dick = 0 }) {
    const nx = Math.sin(o.yaw), nz = Math.cos(o.yaw); let r = nach && nach[0] * nx + nach[1] * nz < 0 ? -1 : 1;
    if (r < 0 && !this.drinnen(o.x - nx * 0.6, o.z - nz * 0.6)) r = 1;   // hinter der Scheibe ist kein Raum: nach draußen
    const quer = (Math.random() - 0.5) * 0.4, x1 = o.x + nx * r * (weit + 0.15) + nz * quer, z1 = o.z + nz * r * (weit + 0.15) - nx * quer;
    let y1 = -Infinity; for (const eb of r < 0 ? [0, 1] : [0]) { const h = this.hoehe(x1, z1, eb); if (h <= o.y + 0.1) y1 = Math.max(y1, h); } if (y1 === -Infinity) y1 = this.hoehe(x1, z1, 0);
    const start = new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), o.yaw), ziel = new THREE.Quaternion().setFromEuler(new THREE.Euler(-Math.PI / 2, 0, o.yaw + (Math.random() - 0.5) * 1.2, 'YXZ'));
    ziel.premultiply(new THREE.Quaternion()); m.castShadow = false; m.receiveShadow = true; m.position.set(o.x + nx * 0.03 * r, y, o.z + nz * 0.03 * r); m.quaternion.copy(start); this.scene.add(m);
    this.liste.push({ m, t: 0, dauer: dauer * Math.sqrt(Math.max(0.3, (y - y1) / 1.6)), a: m.position.clone(), b: new THREE.Vector3(x1, y1 + BODEN + dick, z1), start, ziel, schwung, tx: nz, tz: -nx });
    while (this.liste.length > STUECKE_MAX) this.weg(this.liste.shift());
  }
  aktualisieren(dt) {
    for (const s of this.liste) {
      if (s.t >= s.dauer) { s.t += dt; continue; } s.t += dt;
      const k = Math.min(1, s.t / s.dauer), fall = s.schwung ? k * k * (3 - 2 * k) * 0.55 + k * 0.45 : k * k, w = s.schwung * Math.sin(k * 11) * 0.14 * (1 - k) * Math.min(1, k * 4);
      s.m.position.set(s.a.x + (s.b.x - s.a.x) * k + s.tx * w, s.a.y + (s.b.y - s.a.y) * fall, s.a.z + (s.b.z - s.a.z) * k + s.tz * w);
      s.m.quaternion.slerpQuaternions(s.start, s.ziel, Math.min(1, k * k * (3 - 2 * k)));
    }
    while (this.liste.length && this.liste[0].t > LIEGT_S) this.weg(this.liste.shift());
  }
}

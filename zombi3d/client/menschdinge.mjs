// 25.12.2026 Was die Zivilisten in den Händen haben: Handy am Ohr, Karton vor dem Bauch (einer von mehreren Formen), Gießkanne. Nur einfache Formen mit Punktfarben, ein Material für alle.
// Wer mit dem Karton erschrickt und losrennt, lässt ihn fallen – er bleibt eine Weile liegen.
import * as THREE from 'three';
import { mergeGeometries } from './lib/jsm/utils/BufferGeometryUtils.js';
import { MA } from '../gemeinsam/menschen.mjs';

export const DING_BEI = { [MA.telefonieren]: 'handy', [MA.tragen]: 'karton', [MA.giessen]: 'kanne' };
export const LIEGT_S = 60, LIEGT_MAX = 8, KARTON = { b: 0.4, h: 0.28, t: 0.3 };   // s, Stück, m
let teile = null;
function bauen() {
  if (teile) return teile;
  const farbig = (g, hex) => { g = g.index ? g.toNonIndexed() : g; g.deleteAttribute('uv'); const c = new THREE.Color(hex), n = g.attributes.position.count, a = new Float32Array(n * 3); for (let i = 0; i < n; i++) c.toArray(a, i * 3); g.setAttribute('color', new THREE.BufferAttribute(a, 3)); return g; };
  const kasten = (b, h, t, x, y, z, hex) => farbig(new THREE.BoxGeometry(b, h, t).translate(x, y, z), hex), rohr = (r0, r1, l, hex, dreh, x, y, z) => { const g = new THREE.CylinderGeometry(r0, r1, l, 12, 1); g.rotateX(dreh).translate(x, y, z); return farbig(g, hex); };
  const K = KARTON, kante = 0x8a6a42, griff = new THREE.TorusGeometry(0.075, 0.009, 6, 14, Math.PI).rotateY(Math.PI / 2).translate(0, 0.02, -0.02);
  teile = {
    mat: new THREE.MeshLambertMaterial({ vertexColors: true }),
    handy: mergeGeometries([kasten(0.072, 0.15, 0.009, 0, 0, 0, 0x17181b), kasten(0.064, 0.138, 0.002, 0, 0, 0.005, 0x2a3644)]),
    karton: mergeGeometries([kasten(K.b, K.h, K.t, 0, 0, 0, 0xb08a58), kasten(K.b + 0.002, 0.004, 0.05, 0, K.h / 2, 0, 0xd8c8a0), kasten(0.004, 0.09, 0.05, K.b / 2, K.h / 2 - 0.045, 0, 0xd8c8a0), kasten(0.004, 0.09, 0.05, -K.b / 2, K.h / 2 - 0.045, 0, 0xd8c8a0), kasten(0.12, 0.07, 0.003, 0.09, 0.02, K.t / 2, 0xe9e6dc), kasten(K.b + 0.003, 0.003, 0.003, 0, -K.h / 2, K.t / 2, kante)]),
    // Ursprung = Griff: Kanne hängt darunter, Tülle nach vorn oben
    kanne: mergeGeometries([farbig(griff, 0x2f6b3f), rohr(0.085, 0.1, 0.2, 0x3b7f4c, 0, 0, -0.1, -0.02), rohr(0.014, 0.022, 0.3, 0x3b7f4c, 0.95, 0, -0.07, 0.17), rohr(0.04, 0.016, 0.035, 0x2f6b3f, 0.95, 0, 0.025, 0.305)]),
  };
  return teile;
}
const _a = new THREE.Vector3(), _b = new THREE.Vector3();
export class MenschDinge {
  constructor(scene) { this.scene = scene; this.liegt = []; }
  // die Bewegung der Figur o wechselt auf `anim`; y = Boden unter ihr
  wechsel(o, anim, y, neu) {
    const was = DING_BEI[anim] ?? null, hat = o.dingArt ?? null; if (was === hat) return;
    if (hat === 'karton' && !neu && (anim === MA.rennen || anim === MA.deckung || anim === MA.ducken || anim === MA.getroffen)) this.fallen(o, y);
    if (o.ding) { o.ding.removeFromParent(); o.ding = null; }
    o.dingArt = was; if (!was) return;
    const T = bauen(); o.ding = new THREE.Mesh(T[was], T.mat); o.ding.castShadow = was === 'karton'; o.g.add(o.ding);
    o.haende ??= ['LeftHand', 'RightHand', 'RightHandMiddle1', 'Head'].map(n => o.g.getObjectByName(n)); this.halten(o);
  }
  // nach dem Mixer: Lage in den Händen (im Rahmen der Figur, sie blickt nach +z)
  halten(o) {
    const [l, r, finger, kopf] = o.haende ?? [], d = o.ding; if (!l || !r) return;
    o.g.updateMatrixWorld(true); o.g.worldToLocal(r.getWorldPosition(_b));
    if (o.dingArt === 'karton') { o.g.worldToLocal(l.getWorldPosition(_a)); d.position.copy(_a).add(_b).multiplyScalar(0.5); d.position.z += KARTON.t * 0.28; d.position.y += 0.02; d.rotation.set(-0.12, 0, Math.atan2(_a.y - _b.y, _a.x - _b.x) * Math.sign(_a.x - _b.x || 1)); return; }
    if (o.dingArt === 'kanne') { d.position.copy(_b); d.position.y -= 0.06; d.position.z += 0.05; d.rotation.set(0.55, 0, 0); return; }
    // Handy: zwischen Handfläche und Ohr, lange Seite vom Ohr zum Mund
    if (finger) d.position.copy(o.g.worldToLocal(finger.getWorldPosition(_a))); else d.position.copy(_b);
    if (kopf) { o.g.worldToLocal(kopf.getWorldPosition(_a)); const s = Math.sign(d.position.x - _a.x) || -1; d.position.x = _a.x + s * 0.092; d.position.y = _a.y + 0.045; d.position.z = _a.z + 0.045; d.rotation.set(-0.7, s * Math.PI / 2, 0, 'YXZ'); }
  }
  fallen(o, y) {
    const m = o.ding; if (!m) return; const k = new THREE.Mesh(m.geometry, m.material), p = m.getWorldPosition(new THREE.Vector3());
    k.position.copy(p); k.rotation.y = o.g.rotation.y + 0.3; k.castShadow = true; this.scene.add(k); this.liegt.push({ k, v: 0, y: y + KARTON.h / 2, t: 0 }); if (this.liegt.length > LIEGT_MAX) this.scene.remove(this.liegt.shift().k);
  }
  schritt(dt) {
    for (const e of this.liegt) { e.t += dt; if (e.k.position.y > e.y) { e.v += 9.81 * dt; e.k.position.y = Math.max(e.y, e.k.position.y - e.v * dt); } }
    while (this.liegt.length && this.liegt[0].t > LIEGT_S) this.scene.remove(this.liegt.shift().k);
  }
}

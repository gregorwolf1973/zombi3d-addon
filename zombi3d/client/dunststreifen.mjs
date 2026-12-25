// 25.12.2026 Gregor: „Die Panzerfaustgeschosse soll man sehen, von wo geschossen wurde (Rauchwolke) und einen dünnen Dunststreifen, der schnell verzieht.“
// Ein schmales Band entlang der Flugbahn, zur Kamera gedreht: hinter dem Geschoss dünn und dicht, dann breiter und blasser, der Wind schiebt es weg, nach DUNST.dauer s ist es weg.
// Ein Netz mit festem Vorrat je Geschoss (keine einzelnen Rauchballen, die bei 165 m/s mit Lücken lagen). Lambert mit Normalen nach oben: bei Tag hell, nachts dunkel.
import * as THREE from 'three';
import { wind as WIND } from './wind.mjs';

export const DUNST = { dauer: 1.3, punkte: 72, abstand: 3, breit0: 0.05, breit1: 0.34, dicht: 0.5 };   // s; Stützpunkte; m dazwischen; halbe Breite am Anfang und Ende; Deckkraft am Anfang
const _t = new THREE.Vector3(), _v = new THREE.Vector3();
let stoff = null;
const werkstoff = () => stoff ??= new THREE.MeshLambertMaterial({ color: 0xe6e4de, vertexColors: true, transparent: true, depthWrite: false, side: THREE.DoubleSide });

export class DunstStreifen {
  constructor(scene) {
    const n = DUNST.punkte, g = new THREE.BufferGeometry(), i = []; this.pos = new Float32Array(n * 6); this.farbe = new Float32Array(n * 8).fill(1); const N = new Float32Array(n * 6); for (let k = 1; k < N.length; k += 3) N[k] = 1;
    for (let k = 0; k < n - 1; k++) { const a = k * 2; i.push(a, a + 1, a + 3, a, a + 3, a + 2); }
    g.setAttribute('position', new THREE.BufferAttribute(this.pos, 3).setUsage(THREE.DynamicDrawUsage)); g.setAttribute('color', new THREE.BufferAttribute(this.farbe, 4).setUsage(THREE.DynamicDrawUsage)); g.setAttribute('normal', new THREE.BufferAttribute(N, 3)); g.setIndex(i); g.setDrawRange(0, 0);
    this.netz = new THREE.Mesh(g, werkstoff()); this.netz.frustumCulled = false; this.netz.matrixAutoUpdate = false; this.netz.renderOrder = 2; this.punkte = []; this.ende = false; scene.add(this.netz);
  }
  // Geschoss ist jetzt bei p (Vector3): neue Stützpunkte im festen Abstand; der letzte Punkt klebt am Geschoss
  weiter(p) {
    const l = this.punkte, z = l[l.length - 1]; if (!z) { l.push({ x: p.x, y: p.y, z: p.z, t: 0, fest: true }, { x: p.x, y: p.y, z: p.z, t: 0 }); return; }
    const v = l[l.length - 2], L = Math.hypot(p.x - v.x, p.y - v.y, p.z - v.z), n = Math.min(DUNST.punkte - 2, Math.floor(L / DUNST.abstand)); l.pop();
    for (let k = 1; k <= n; k++) { const u = k * DUNST.abstand / L; l.push({ x: v.x + (p.x - v.x) * u, y: v.y + (p.y - v.y) * u, z: v.z + (p.z - v.z) * u, t: 0 }); }
    l.push({ x: p.x, y: p.y, z: p.z, t: 0 }); while (l.length > DUNST.punkte) l.shift();
  }
  // → false: verweht, kann weg. k: Kameraort
  schritt(dt, k) {
    const l = this.punkte; for (const [i, p] of l.entries()) { if (!this.ende && i === l.length - 1) continue; p.t += dt; p.x += WIND.x * dt; p.z += WIND.z * dt; p.y += 0.15 * dt; } while (l.length && l[0].t >= DUNST.dauer) l.shift();
    const n = l.length; this.netz.geometry.setDrawRange(0, Math.max(0, n - 1) * 6); if (n < 2) return !this.ende;
    for (let i = 0; i < n; i++) {
      const p = l[i], a = l[Math.max(0, i - 1)], b = l[Math.min(n - 1, i + 1)], u = p.t / DUNST.dauer; _t.set(b.x - a.x, b.y - a.y, b.z - a.z); _v.set(k.x - p.x, k.y - p.y, k.z - p.z); const weit = _v.length(); _t.cross(_v).normalize();
      const w = (DUNST.breit0 + (DUNST.breit1 - DUNST.breit0) * Math.sqrt(u)) * (0.85 + 0.3 * Math.sin(p.x * 1.7 + p.z * 2.3)) + weit * 0.0005 * (1 - u), d = DUNST.dicht * (1 - u) ** 1.4 * Math.min(1, weit / 4);   // in der Ferne nie dünner als ein Bildpunkt; direkt vor dem Auge durchsichtig
      this.pos.set([p.x - _t.x * w, p.y - _t.y * w, p.z - _t.z * w, p.x + _t.x * w, p.y + _t.y * w, p.z + _t.z * w], i * 6); this.farbe[i * 8 + 3] = this.farbe[i * 8 + 7] = d;
    }
    const g = this.netz.geometry; g.attributes.position.needsUpdate = g.attributes.color.needsUpdate = true; return true;
  }
  weg() { this.netz.removeFromParent(); this.netz.geometry.dispose(); }
}

// Rauchwolke am Abschuss (Panzerfaust, RPG-7): nach hinten der Rückstrahl, nach vorn ein kleiner Stoß, Staub vom Boden; steht 4–6 s und zieht mit dem Wind ab.
// pool: client/rauchpool.mjs, a: Mündung, d: Flugrichtung, nah: der Schütze selbst (vorn fast nichts, sonst sieht er sein Ziel nicht mehr)
export function abschussWolke(pool, ART, a, d, boden, nah = false) {
  const z = pool.zufall, alt = pool.boden, um = q => (z() - 0.5) * 2 * q; pool.boden = boden;
  for (let i = 0; i < pool.zahl(9); i++) { const s = 1.2 + i * 0.55, v = 7 - i * 0.55; pool.neu(ART.RAUCH, a.x - d.x * s + um(0.2), a.y - d.y * s + um(0.15), a.z - d.z * s + um(0.2), -d.x * v + um(0.8), -d.y * v + 0.3 + um(0.4), -d.z * v + um(0.8), 0.3 + i * 0.05, 1.3 + z() * 0.9, 0.62, 3.8 + z() * 2.2, 1.7, 0.18); }
  for (let i = 0; i < pool.zahl(nah ? 1 : 5); i++) { const v = 4 + i * 1.4; pool.neu(ART.RAUCH, a.x + d.x * 0.6 + um(0.12), a.y + d.y * 0.6 + um(0.1), a.z + d.z * 0.6 + um(0.12), d.x * v + um(0.6), d.y * v + um(0.3), d.z * v + um(0.6), 0.2, nah ? 0.6 : 1 + z() * 0.6, nah ? 0.2 : 0.55, nah ? 0.9 : 3 + z() * 1.6, 2, 0.2); }
  for (let i = 0; i < pool.zahl(4); i++) pool.neu(ART.STAUB, a.x - d.x * (1.5 + i) + um(0.7), boden + 0.15, a.z - d.z * (1.5 + i) + um(0.7), -d.x * 2.5 + um(1.4), 0.5 + z() * 0.5, -d.z * 2.5 + um(1.4), 0.35, 1.4 + z() * 0.7, 0.4, 2.2 + z() * 1.2, 1.4, 0.05);
  pool.boden = alt;
}

// 22.12. Gregor: „Aus dem Inneren des abgesprengten Turms sollen Kabel und Schrottteile herausstehen.“ Ein Netz je Turm (ein Zeichenaufruf, Farben je Ecke), im Rahmen des
// Turms gebaut: liegt er aufrecht, quellen Kabel und Bleche unter dem Rand hervor und liegen auf dem Boden; liegt er kopfüber, ragen sie aus dem offenen Turmring nach oben
// und hängen über den Rand. Fest aus der Fahrzeugnummer (alle Spieler sehen dasselbe).
import * as THREE from 'three';
import { mergeGeometries } from './lib/jsm/utils/BufferGeometryUtils.js';
import { hash01 } from '../gemeinsam/front.mjs';

const KABEL = [0x17140f, 0x1d1a16, 0x241c14, 0x3a1f14, 0x4a2c18], BLECH = [0x2a231c, 0x3b2c20, 0x4a3323, 0x221e1a, 0x55392a];
let stoff = null;
const material = () => stoff ??= new THREE.MeshStandardMaterial({ name: 'turminnen', vertexColors: true, roughness: 0.9, metalness: 0.25, side: THREE.DoubleSide });
function faerben(g, hex, h) {
  const c = new THREE.Color(hex), n = g.attributes.position.count, a = new Float32Array(n * 3);
  for (let i = 0; i < n; i++) { const k = 0.7 + 0.6 * h(i * 7 + 3); a[i * 3] = c.r * k; a[i * 3 + 1] = c.g * k; a[i * 3 + 2] = c.b * k; }
  g.setAttribute('color', new THREE.BufferAttribute(a, 3)); g.deleteAttribute('uv'); return g.index ? g.toNonIndexed() : g;
}
// rand(w): Abstand des Turmrands von der Mitte (m) in Richtung w, y0: Höhe der Unterseite im Rahmen des Turms, ring: Halbmesser des Turmrings, kopf: liegt kopfüber, boden(x, z): Höhe des
// Bodens im Rahmen des Turms (nur aufrecht)
export function turmInnen(k, { rand, y0, ring, kopf, boden, mitte = [0, 0] }) {
  const h = i => hash01(k, i, 1213), V = (r, w, y) => new THREE.Vector3(mitte[0] + Math.sin(w) * r, y, mitte[1] + Math.cos(w) * r), teile = [], runter = kopf ? -1 : 1;   // kopf: „oben“ ist im Rahmen −y
  const kabel = (pkt, r, i) => { const n = 14, g = new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pkt), n, r, 5); teile.push(faerben(g, KABEL[Math.floor(h(i) * KABEL.length)], j => h(i * 31 + j % 97))); };
  const blech = (p, richtung, l, b, i) => {   // zerrissenes, gebogenes Blech: am Fuß breit, Spitze ausgefranst
    const g = new THREE.PlaneGeometry(b, l, 4, 6), a = g.attributes.position; g.translate(0, l / 2, 0); const bieg = (h(i + 1) - 0.3) * 1.4;
    for (let j = 0; j < a.count; j++) { const x = a.getX(j), y = a.getY(j), u = y / l; a.setXYZ(j, x * (1 - 0.45 * u) + (h(i * 13 + j) - 0.5) * 0.05, y - (u > 0.95 ? h(i * 17 + j) * l * 0.3 : 0), Math.sin(u * bieg) * l * 0.45 * u + (h(i * 19 + j) - 0.5) * 0.04 + Math.cos(x / b * 5) * 0.025); }
    g.computeVertexNormals(); g.applyQuaternion(new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), richtung).multiply(new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), h(i + 5) * 6.28))); g.translate(p.x, p.y, p.z);
    teile.push(faerben(g, BLECH[Math.floor(h(i + 2) * BLECH.length)], j => h(i * 37 + j % 89)));
  };
  const rohr = (a, b, r, i) => { const d = b.clone().sub(a), l = d.length(), g = new THREE.CylinderGeometry(r, r * 0.9, l, 7, 1, true); g.translate(0, l / 2, 0); g.applyQuaternion(new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), d.normalize())); g.translate(a.x, a.y, a.z); teile.push(faerben(g, BLECH[Math.floor(h(i) * BLECH.length)], j => h(i * 41 + j % 83))); };
  if (kopf) {
    for (let i = 0; i < 15; i++) {   // Kabel: aus dem Ring hoch, im Bogen nach außen, Ende hängt herab
      const w = i / 15 * 6.283 + h(i) * 0.5, r0 = ring * (0.25 + 0.6 * h(20 + i)), hoch = 0.18 + 0.5 * h(40 + i), aus = ring * (0.25 + 0.7 * h(60 + i)), dw = (h(80 + i) - 0.5) * 0.9;
      kabel([V(r0, w, y0 + 0.15), V(r0 + aus * 0.15, w + dw * 0.3, y0 - hoch * 0.8), V(r0 + aus * 0.55, w + dw * 0.7, y0 - hoch), V(r0 + aus, w + dw, y0 - hoch * (0.15 + 0.5 * h(100 + i)))], 0.008 + 0.012 * h(120 + i), 140 + i);
    }
    for (let i = 0; i < 9; i++) { const w = h(160 + i) * 6.283, r = ring * (0.5 + 0.5 * h(170 + i)); blech(V(r, w, y0 + 0.08), V(0.5 * (0.3 + h(180 + i)), w, -1).sub(V(0, 0, 0)).normalize(), 0.25 + 0.4 * h(190 + i), 0.12 + 0.22 * h(200 + i), 210 + i * 10); }
    for (let i = 0; i < 4; i++) { const w = h(310 + i) * 6.283, r = ring * 0.6 * h(320 + i); rohr(V(r, w, y0 + 0.15), V(r + 0.35 * h(330 + i), w + 0.6, y0 - 0.3 - 0.45 * h(340 + i)), 0.02 + 0.025 * h(350 + i), 360 + i); }
  } else {
    const auf = (r, w, ueber) => { const p = V(r, w, 0); p.y = boden(p.x, p.z) + ueber; return p; };
    for (let i = 0; i < 11; i++) {   // Kabel: unter dem Rand hervor, liegen auf dem Boden, manche Enden stehen hoch
      const w = i / 11 * 6.283 + h(i) * 1.1, R = rand(w), aus = 0.35 + 0.75 * h(20 + i), dw = (h(40 + i) - 0.5) * 0.9, r = 0.008 + 0.012 * h(60 + i), end = h(80 + i) < 0.4 ? 0.15 + 0.3 * h(90 + i) : r;
      kabel([auf(R * 0.75, w, 0.04), auf(R + aus * 0.12, w + dw * 0.15, 0.1 + 0.14 * h(100 + i)), auf(R + aus * 0.5, w + dw * 0.5, r + 0.05 * h(110 + i)), auf(R + aus * 0.8, w + dw * 0.9, r), auf(R + aus, w + dw * 1.2, end)], r, 140 + i);
    }
    for (let i = 0; i < 9; i++) { const w = h(160 + i) * 6.283, R = rand(w); blech(auf(R - 0.12, w, -0.03), V(1, w, 0.25 + 0.8 * h(180 + i)).sub(V(0, 0, 0)).normalize(), 0.25 + 0.4 * h(190 + i), 0.12 + 0.24 * h(200 + i), 210 + i * 10); }
    for (let i = 0; i < 4; i++) { const w = h(310 + i) * 6.283, R = rand(w); rohr(auf(R - 0.2, w, 0.02), auf(R + 0.3 + 0.35 * h(330 + i), w + 0.2, 0.05 + 0.3 * h(340 + i)), 0.02 + 0.025 * h(350 + i), 360 + i); }
  }
  const n = new THREE.Mesh(mergeGeometries(teile), material()); n.name = 'turminnen'; n.castShadow = n.receiveShadow = true; return n;
}

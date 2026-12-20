// 20.12. Gregor (Bild Holzverbau): Grabenwände teils mit Holz befestigt – waagerechte Bohlen hinter schräg angelehnten Pfosten, verwittert (grau-braun,
// Maserung, Risse, Rostflecken an Nägeln). Echte Geometrie statt aufgemalter Streifen.
import * as THREE from 'three';
import { mergeGeometries } from './lib/jsm/utils/BufferGeometryUtils.js';
import { zufall } from './sandsack.mjs';

export function holzTextur(px = 512) {
  if (typeof document === 'undefined') return null;   // Tests ohne Browser
  const c = document.createElement('canvas'); c.width = c.height = px; const g = c.getContext('2d'), r = zufall(5), im = g.createImageData(px, px);
  const knoten = Array.from({ length: 5 }, () => [r() * px, r() * px, 6 + r() * 10]);
  for (let y = 0; y < px; y++) for (let x = 0; x < px; x++) {
    let ver = 0; for (const [kx, ky, kr] of knoten) { const d = Math.hypot((x - kx) * 0.35, y - ky); ver += kr * 3 / (d + kr) * Math.sign(y - ky + 0.01) * 0.6; }
    const m = Math.sin((y + ver + 4 * Math.sin(x * 0.013) + 2 * Math.sin(x * 0.041)) * 0.55) * 0.5 + 0.5, fein = Math.sin((y + ver) * 2.9 + x * 0.02) * 0.5 + 0.5;
    let h = 0.62 + 0.22 * m * m + 0.06 * fein + 0.08 * (r() - 0.5);
    for (const [kx, ky, kr] of knoten) { const d = Math.hypot((x - kx) * 0.8, y - ky); if (d < kr) h *= 0.55 + 0.45 * d / kr; }
    const o = (y * px + x) * 4; im.data[o] = 168 * h; im.data[o + 1] = 146 * h; im.data[o + 2] = 116 * h; im.data[o + 3] = 255;
  }
  g.putImageData(im, 0, 0);
  g.globalAlpha = 0.5; g.strokeStyle = '#2a241c'; for (let i = 0; i < 9; i++) { const y = r() * px, x = r() * px; g.lineWidth = 0.6 + r(); g.beginPath(); g.moveTo(x, y); g.lineTo(x + 40 + r() * 140, y + (r() - 0.5) * 4); g.stroke(); }   // Risse
  g.globalAlpha = 0.35; for (let i = 0; i < 6; i++) { const x = r() * px, y = r() * px, gr = g.createRadialGradient(x, y, 0, x, y, 6 + r() * 14); gr.addColorStop(0, '#7a3a12'); gr.addColorStop(1, 'rgba(122,58,18,0)'); g.fillStyle = gr; g.fillRect(x - 30, y - 30, 60, 60); }   // Rost
  const t = new THREE.CanvasTexture(c); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8; return t;
}

// Wand von a nach b (Bodenkante, y = Grabensohle), hoehe bis zur Oberkante; Bohlen liegen an der Erdwand, Pfosten lehnen mit neigung (rad) dagegen
export function holzwand({ x, z, richtung, laenge, sohle, hoehe, rnd = zufall(3), nach = 1, neigung = null }) {
  const ux = Math.cos(richtung), uz = Math.sin(richtung), nx = -uz * nach, nz = ux * nach, teile = [];
  const box = (l, h, d, px, py, pz, ry, rx = 0, uvs = 1) => { const g = new THREE.BoxGeometry(l, h, d); const uv = g.attributes.uv; for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i) * l * uvs + rnd() * 0, uv.getY(i) * h * uvs + rnd()); g.rotateX(rx); g.rotateY(ry); g.translate(px, py, pz); return g; };
  const ry = -richtung, neig = neigung ?? 0.1 + rnd() * 0.06, bh = 0.2;
  // Bohlen: oben etwas weiter zur Erde hin (Wand steht schräg wie die Pfosten), Stöße versetzt, einzelne verzogen
  for (let y = sohle + bh / 2, i = 0; y < sohle + hoehe; y += bh + 0.004, i++) {
    const zur = (y - sohle) * Math.tan(neig) - 0.02; let a = i % 2 ? -0.6 : 0;
    while (a < laenge) { const l = Math.min(laenge - Math.max(a, 0), 1.2 + rnd() * 1.2), m = Math.max(a, 0) + l / 2;
      teile.push(box(l - 0.01, bh * (0.92 + rnd() * 0.08), 0.03, x + ux * m + nx * zur, y, z + uz * m + nz * zur, ry, neig * nach + (rnd() - 0.5) * 0.03)); a = Math.max(a, 0) + l; }
  }
  // Pfosten 10 × 10 cm alle ~1,25 m, unten im Boden, oben an die Bohlen gelehnt
  for (let a = 0.15; a < laenge; a += 1.15 + rnd() * 0.2) {
    const L = hoehe / Math.cos(neig) + 0.15, m = (hoehe / 2 - 0.05) * Math.tan(neig) - 0.08;
    const g = new THREE.BoxGeometry(0.1, L, 0.1), puv = g.attributes.uv; for (let i = 0; i < puv.count; i++) puv.setXY(i, puv.getY(i) * L, puv.getX(i) * 0.1 + rnd()); const q = new THREE.Matrix4().makeRotationAxis(new THREE.Vector3(ux, 0, uz), neig * nach);
    g.applyMatrix4(q); g.translate(x + ux * a + nx * m, sohle + hoehe / 2 - 0.05, z + uz * a + nz * m); teile.push(g);
  }
  return mergeGeometries(teile.map(g => g.toNonIndexed()));
}

// 0.99.138 Gregor: „Safehouse Kirche sollte im Innenraum viel höher sein, die Decke mit Reliefs“ – nur Darstellung: Wände bis 8,5 m, Pfeiler, hohe Bleiglasfenster,
// Stuckkassetten mit Rosetten und in der Mitte Andrea Pozzos Deckenfresko „Triumph des hl. Ignatius“ (CC0, CREDITS.md). Außen und im Spielbetrieb ändert sich nichts.
import * as THREE from 'three';
import { quaderGeometrie, plattenGeometrie } from './innengeometrie.mjs';

export const KIRCHE_H = 8.5;
const STUCK = [0.93, 0.89, 0.8], GOLD = [0.78, 0.6, 0.24], BILD = 5304 / 8256;

export function kircheVorbereiten(plan) {
  if (plan?.halle !== true || plan.kirche || plan.hangar) return;   // LVL2: Hangar (Königsdorf) ist eine schlichte Halle, keine Kirche
  plan.kirche = true; plan.raumH = plan.huelleH = KIRCHE_H;
  for (const w of plan.waende) if (w.aus) w.h = KIRCHE_H;
}

const drin = (r, x, z) => { let d = false; for (let i = 0, j = r.length - 1; i < r.length; j = i++) { const [ax, az] = r[i], [bx, bz] = r[j]; if ((az > z) !== (bz > z) && x < (bx - ax) * (z - az) / (bz - az) + ax) d = !d; } return d; };

// größtes Rechteck im Umriss, in Richtung der Hausachse: { w (Weltmitte), breit (längs u), tief, u: [x, z], v: [x, z] }
export function groesstesRechteck(ring, theta, rand = 1, raster = 0.5) {
  const u = [Math.cos(theta), Math.sin(theta)], v = [-u[1], u[0]], lok = ring.map(([x, z]) => [x * u[0] + z * u[1], x * v[0] + z * v[1]]);
  const u0 = Math.min(...lok.map(p => p[0])), u1 = Math.max(...lok.map(p => p[0])), v0 = Math.min(...lok.map(p => p[1])), v1 = Math.max(...lok.map(p => p[1]));
  const n = Math.ceil((u1 - u0) / raster), m = Math.ceil((v1 - v0) / raster), h = new Int32Array(n); let best = null, wert = 0;
  const frei = (i, k) => [[-rand, -rand], [rand, -rand], [-rand, rand], [rand, rand]].every(([a, b]) => drin(lok, u0 + (i + 0.5) * raster + a, v0 + (k + 0.5) * raster + b));
  for (let k = 0; k < m; k++) {
    for (let i = 0; i < n; i++) h[i] = frei(i, k) ? h[i] + 1 : 0;
    for (let i = 0; i < n; i++) for (let j = i, mh = h[i]; j < n && mh > 0; j++) {
      mh = Math.min(mh, h[j]); const b = (j - i + 1) * raster, t = mh * raster, fl = Math.min(Math.max(b, t), Math.min(b, t) / BILD) ** 2 * BILD;   // Fläche des Bildes, das hineinpasst
      if (fl > wert) { wert = fl; best = { cu: u0 + (i + j + 1) / 2 * raster, cv: v0 + (k + 1 - mh / 2) * raster, breit: b, tief: t }; }
    }
  }
  if (!best) return null;
  return { x: best.cu * u[0] + best.cv * v[0], z: best.cu * u[1] + best.cv * v[1], breit: best.breit, tief: best.tief, u, v };
}

function glasTextur() {   // Rundbogenfenster mit buntem Glas in Blei
  const W = 128, H = 384, c = document.createElement('canvas'); c.width = W; c.height = H; const g = c.getContext('2d');
  const bogen = r => { g.beginPath(); g.moveTo(W / 2 - r, H - (W / 2 - r)); g.lineTo(W / 2 - r, W / 2); g.arc(W / 2, W / 2, r, Math.PI, 0); g.lineTo(W / 2 + r, H - (W / 2 - r)); g.closePath(); };
  g.fillStyle = '#c9b994'; bogen(W / 2); g.fill(); g.save(); bogen(W / 2 - 9); g.clip();
  const farben = ['#2c5aa0', '#3f7fc4', '#a8322a', '#d8a22c', '#e9cf7a', '#3f7a4a', '#7a4a8c', '#5f9fc8']; let s = 5; const z = () => (s = (s * 16807) % 2147483647) / 2147483647;
  g.strokeStyle = '#26221d'; g.lineWidth = 3;
  for (let y = 0; y < H; y += 24) for (let x = (y / 24 % 2) * -14; x < W; x += 28) { g.fillStyle = farben[Math.floor(z() * farben.length)]; g.beginPath(); g.moveTo(x + 14, y); g.lineTo(x + 28, y + 12); g.lineTo(x + 14, y + 24); g.lineTo(x, y + 12); g.closePath(); g.fill(); g.stroke(); }
  g.fillStyle = '#e9cf7a'; g.fillRect(W / 2 - 6, 60, 12, 190); g.fillRect(W / 2 - 34, 108, 68, 12); g.strokeRect(W / 2 - 6, 60, 12, 190); g.strokeRect(W / 2 - 34, 108, 68, 12);
  g.restore();
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4; return t;
}

// Fläche aus vier Ecken (a b c d gegen den Uhrzeigersinn von der sichtbaren Seite), Textur 0…1
function flaechen(liste) {
  const pos = [], uv = [];
  for (const [a, b, c, d] of liste) for (const [p, t] of [[a, [0, 0]], [b, [1, 0]], [c, [1, 1]], [a, [0, 0]], [c, [1, 1]], [d, [0, 1]]]) { pos.push(...p); uv.push(...t); }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); g.computeVertexNormals(); return g;
}

export function kircheBauen(haeuser, plan, add, basis = '') {
  const M = haeuser.mat, yf = plan.yf, yd = yf + KIRCHE_H;
  if (!M.fresko) {
    const bild = new THREE.TextureLoader().load(basis + 'grafik/kirche/pozzo.webp'); bild.colorSpace = THREE.SRGBColorSpace; bild.anisotropy = 8;
    M.fresko = haeuser.matNeu({ map: bild, emissive: 0xffffff, emissiveMap: bild, emissiveIntensity: 0.5, color: 0x808080 });
    const glas = glasTextur();
    M.glasfenster = haeuser.matNeu({ map: glas, emissive: 0xffffff, emissiveMap: glas, emissiveIntensity: 0.65, alphaTest: 0.5, color: 0x606060, side: THREE.DoubleSide });
    M.stuck = haeuser.matNeu({ vertexColors: true, color: 0xffffff, emissive: 0x453a28, roughness: 0.8 });
  }
  add('decke', plattenGeometrie(plan.ring, yd, null, null, 'unten', [1.05, 0.98, 0.85]), M.stuck);
  const stuck = [], gold = [];
  const R = groesstesRechteck(plan.ring, plan.theta ?? 0);
  let imBild = () => false;
  if (R) {
    // Bild: lange Seite längs der längeren Seite des Rechtecks
    let { u, v, breit, tief } = R; if (tief > breit) { [u, v] = [v, [-u[0], -u[1]]]; [breit, tief] = [tief, breit]; }
    const b = Math.min(breit - 0.6, (tief - 0.6) / BILD), t = b * BILD, P = (a, c, y = yd - 0.07) => [R.x + u[0] * a + v[0] * c, y, R.z + u[1] * a + v[1] * c];
    add('fresko', flaechen([[P(-b / 2, -t / 2), P(b / 2, -t / 2), P(b / 2, t / 2), P(-b / 2, t / 2)]]), M.fresko);
    const E = (a, c) => { const p = P(a, c); return [p[0], p[2]]; };
    for (const [aus, br, tiefe, liste] of [[0.12, 0.12, 0.2, gold], [0.42, 0.18, 0.14, stuck], [0.68, 0.05, 0.24, gold]]) {   // Rahmen: Goldleiste, Stuckband, Goldleiste
      const x = b / 2 + aus, y = t / 2 + aus;
      for (const [p, q] of [[E(-x, -y), E(x, -y)], [E(x, -y), E(x, y)], [E(x, y), E(-x, y)], [E(-x, y), E(-x, -y)]]) liste.push({ a: p, b: q, y0: yd - tiefe, y1: yd, b2: br });
    }
    imBild = (x, z) => { const dx = x - R.x, dz = z - R.z; return Math.abs(dx * u[0] + dz * u[1]) < b / 2 + 0.85 && Math.abs(dx * v[0] + dz * v[1]) < t / 2 + 0.85; };
  }
  // Kassetten über den Rest: Balken längs der Hausachse, in jeder Kassette eine Rosette
  const th = plan.theta ?? 0, a = [Math.cos(th), Math.sin(th)], c = [-a[1], a[0]], F = 2.4;
  const lu = plan.ring.map(([x, z]) => x * a[0] + z * a[1]), lv = plan.ring.map(([x, z]) => x * c[0] + z * c[1]), u0 = Math.min(...lu), u1 = Math.max(...lu), v0 = Math.min(...lv), v1 = Math.max(...lv);
  const W = (p, q) => [p * a[0] + q * c[0], p * a[1] + q * c[1]], frei = p => drin(plan.ring, ...p) && !imBild(...p);
  const balken = (laenge, von, bis) => {
    for (let q = von + F / 2; q < bis; q += F) {
      let start = null, ende = null; const [s0, s1] = laenge;
      for (let p = s0; p <= s1 + 0.3; p += 0.3) {
        const pkt = balkenPunkt(p, q);
        if (p <= s1 && frei(pkt)) { start ??= pkt; ende = pkt; } else if (start) { if (Math.hypot(ende[0] - start[0], ende[1] - start[1]) > 0.4) stuck.push({ a: start, b: ende, y0: yd - 0.16, y1: yd, b2: 0.09 }); start = null; }
      }
    }
  };
  let balkenPunkt = (p, q) => W(p, q); balken([u0, u1], v0, v1);
  balkenPunkt = (p, q) => W(q, p); balken([v0, v1], u0, u1);
  for (let p = u0 + F / 2 + F / 2; p < u1; p += F) for (let q = v0 + F; q < v1; q += F) {   // Rosetten in der Mitte der Felder
    if (![[0, 0], [0.5, 0.5], [-0.5, -0.5], [0.5, -0.5], [-0.5, 0.5]].every(([i, k]) => frei(W(p + i, q + k)))) continue;
    for (let w = 0; w < 4; w++) { const d = th + w * Math.PI / 4, ex = Math.cos(d) * 0.42, ez = Math.sin(d) * 0.42, [x, z] = W(p, q); stuck.push({ a: [x - ex, z - ez], b: [x + ex, z + ez], y0: yd - 0.07 - w * 0.004, y1: yd, b2: 0.07 }); }
    const [x, z] = W(p, q); gold.push({ a: [x - a[0] * 0.14, z - a[1] * 0.14], b: [x + a[0] * 0.14, z + a[1] * 0.14], y0: yd - 0.14, y1: yd, b2: 0.14 });
  }
  // Außenwände innen: Pfeiler, Gesims und Bleiglasfenster über den vorhandenen Fenstern
  const glas = [];
  for (const w of plan.waende) {
    if (!w.aus) continue;
    const dx = w.b[0] - w.a[0], dz = w.b[1] - w.a[1], L = Math.hypot(dx, dz); if (L < 0.6) continue;
    const ux = dx / L, uz = dz / L; let nx = -uz, nz = ux;
    if (!drin(plan.ring, w.a[0] + ux * L / 2 + nx * 0.8, w.a[1] + uz * L / 2 + nz * 0.8)) { nx = -nx; nz = -nz; }
    const innen = (s, ab) => [w.a[0] + ux * s + nx * (w.d / 2 + ab), w.a[1] + uz * s + nz * (w.d / 2 + ab)];
    for (const [y0, y1, ab, liste] of [[KIRCHE_H - 0.55, KIRCHE_H - 0.25, 0.12, stuck], [KIRCHE_H - 0.25, KIRCHE_H - 0.15, 0.18, gold], [3.1, 3.28, 0.08, stuck]]) liste.push({ a: innen(0, ab / 2), b: innen(L, ab / 2), y0: yf + y0, y1: yf + y1, b2: ab / 2 });
    if (L < 2.6) continue;
    const n = Math.max(1, Math.round(L / 3.8)), feld = L / n;
    for (let i = 0; i <= n; i++) {
      const s = Math.max(0.25, Math.min(L - 0.25, i * feld));
      if ((w.oe ?? []).some(o => s > o[0] - 0.3 && s < o[1] + 0.3)) continue;   // nie vor Tür oder Fenster
      stuck.push({ a: innen(s - 0.22, 0.09), b: innen(s + 0.22, 0.09), y0: yf, y1: yd - 0.5, b2: 0.09 }, { a: innen(s - 0.3, 0.12), b: innen(s + 0.3, 0.12), y0: yd - 0.85, y1: yd - 0.55, b2: 0.12 }, { a: innen(s - 0.3, 0.12), b: innen(s + 0.3, 0.12), y0: yf, y1: yf + 0.35, b2: 0.12 });
    }
    for (let i = 0; i < n; i++) {
      const s = (i + 0.5) * feld, hb = Math.min(0.65, feld / 2 - 0.4); if (hb < 0.35) continue;
      let p = innen(s - hb, 0.02), q = innen(s + hb, 0.02);
      if (ux * nz - uz * nx > 0) [p, q] = [q, p];   // Vorderseite zum Raum
      glas.push([[p[0], yf + 3.7, p[1]], [q[0], yf + 3.7, q[1]], [q[0], yf + 7.3, q[1]], [p[0], yf + 7.3, p[1]]]);
    }
  }
  if (glas.length) add('glasfenster', flaechen(glas), M.glasfenster);
  if (stuck.length) add('stuck', quaderGeometrie(stuck, STUCK), M.stuck);
  if (gold.length) add('gold', quaderGeometrie(gold, GOLD), M.stuck);
}

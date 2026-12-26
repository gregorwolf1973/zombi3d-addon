// 25.12.2026 LVL3 Kertsch: markante Bauten – Lukaskirche (umgebauter Offiziersklub: gelb, weißes Gesims, Säulenvorbau mit Giebel, Walmdächer, eine Goldkuppel), Schrift auf dem Dach des Hotels, Schilder an
// Schulen und Kindergärten, Spielplätze und Bolzplätze aus gestrichenem Rohr, am Horizont Obelisk auf dem Mithridates und die Krimbrücke (Straßenbogen eingestürzt). Lagen: <Welt>/krim.json und haeuser_info.json.
import * as THREE from 'three';
import { fernKlar } from './kulisse.mjs';
import { Bau } from './hafen.mjs';
import { texturieren, FELD as SP } from './sperrbild.mjs';

const C = h => { const c = new THREE.Color(h); return [c.r, c.g, c.b]; }, WEISS = C(0xeae6da), GELB = C(0xe2bc58), GOLD = C(0xd9a62c), BLECH = C(0x4f6b58), STEIN = C(0xb0aa9c), DUNKEL = C(0x3a3d3e);
const BUNT = [0xb8392f, 0x2f63a0, 0xd9a92c, 0x3d8a52].map(C);
export const KIRCHE = 'KRT_105939292', HOTEL = 'KRT_107107291', SCHILDER = [['KRT_121758726', 'ШКОЛА № 7'], ['KRT_M', 'ШКОЛА № 12', -677, 305]];   // Kindergärten beschildert schon client/schilder.mjs

function textBild(t, { schrift = '#fff', grund = '#1f4f86', rand = '#fff', durch = false } = {}) {
  const c = document.createElement('canvas'); c.width = 1024; c.height = 128; const g = c.getContext('2d'); if (!durch) { g.fillStyle = grund; g.fillRect(0, 0, 1024, 128); g.strokeStyle = rand; g.lineWidth = 5; g.strokeRect(9, 9, 1006, 110); }
  let p = 84; do g.font = `800 ${p}px Arial, "DejaVu Sans", sans-serif`; while (g.measureText(t).width > 960 && --p > 20); g.textAlign = 'center'; g.textBaseline = 'middle'; if (durch) { g.lineWidth = 10; g.strokeStyle = 'rgba(60,20,16,0.9)'; g.strokeText(t, 512, 68); } g.fillStyle = schrift; g.fillText(t, 512, 68);
  const x = new THREE.CanvasTexture(c); x.colorSpace = THREE.SRGBColorSpace; x.anisotropy = 8; return x;
}
// Tafel mit Mitte (x, y, z), Breite b, Höhe h, Blickrichtung (nx, nz)
const tafel = (map, x, y, z, b, h, nx, nz, durch = false) => { const m = new THREE.Mesh(new THREE.PlaneGeometry(b, h), new THREE.MeshLambertMaterial({ map, transparent: false, alphaTest: durch ? 0.5 : 0, side: durch ? THREE.DoubleSide : THREE.FrontSide })); m.position.set(x, y, z); m.rotation.y = Math.atan2(nx, nz); m.receiveShadow = true; return m; };

// Drehkörper: Kontur [[r, y] …] um (x, z)
function dreh(bau, x, z, kontur, f, n = 24) { bau.lage(x, z, 0); for (let k = 0; k + 1 < kontur.length; k++) { const [r0, y0] = kontur[k], [r1, y1] = kontur[k + 1]; for (let i = 0; i < n; i++) { const a = i / n * 2 * Math.PI, b = (i + 1) / n * 2 * Math.PI, P = (w, r, y) => [Math.sin(w) * r, y, Math.cos(w) * r]; if (r0 > 0.01) bau.dreieck(P(a, r0, y0), P(b, r0, y0), P(b, r1, y1), f); if (r1 > 0.01) bau.dreieck(P(a, r0, y0), P(b, r1, y1), P(a, r1, y1), f); } } }
function walm(bau, x0, x1, z0, z1, y, f, steil = 0.4, ueber = 0.55) {   // Walmdach über einem Rechteck, mit Untersicht und Traufbrett
  x0 -= ueber; x1 += ueber; z0 -= ueber; z1 += ueber; const quer = x1 - x0 < z1 - z0, b = (quer ? x1 - x0 : z1 - z0) / 2, h = b * steil, A = [x0, y, z0], B = [x1, y, z0], D = [x1, y, z1], E = [x0, y, z1], mx = (x0 + x1) / 2, mz = (z0 + z1) / 2, F = quer ? [mx, y + h, z0 + b] : [x0 + b, y + h, mz], G = quer ? [mx, y + h, z1 - b] : [x1 - b, y + h, mz];
  bau.frei(); if (quer) { bau.dreieck(B, A, F, f); bau.dreieck(E, D, G, f); bau.vier(A, E, G, F, f); bau.vier(D, B, F, G, f); } else { bau.dreieck(A, E, F, f); bau.dreieck(D, B, G, f); bau.vier(B, A, F, G, f); bau.vier(E, D, G, F, f); }
  const t = 0.3; bau.vier(A, B, [x1, y - t, z0], [x0, y - t, z0], WEISS); bau.vier(B, D, [x1, y - t, z1], [x1, y - t, z0], WEISS); bau.vier(D, E, [x0, y - t, z1], [x1, y - t, z1], WEISS); bau.vier(E, A, [x0, y - t, z0], [x0, y - t, z1], WEISS); bau.vier([x0, y - t, z0], [x1, y - t, z0], [x1, y - t, z1], [x0, y - t, z1], WEISS.map(v => v * 0.8)); return y + h;
}
function kirche(info, ring, boden) {
  const bau = new Bau(), dach = new Bau(), gold = new Bau(), y = info.zg + info.hf + 0.05, X = [...new Set(ring.map(p => p[0]))], osten = Math.max(...X), z = ring.filter(p => p[0] > osten - 1).map(p => p[1]), z0 = Math.min(...z), z1 = Math.max(...z), xw = Math.min(...X), W = ring.filter(p => p[0] < xw + 1).map(p => p[1]), xi = ring.map(p => p[0]).sort((a, b) => a - b), ost0 = xi.find(x => x > osten - 20), west1 = Math.max(...ring.filter(p => p[0] < xw + 12).map(p => p[0])), M = ring.filter(p => Math.abs(p[0] - west1) < 0.6 || Math.abs(p[0] - ost0) < 0.6).map(p => p[1]), mz = M.filter(q => q > Math.min(...W) + 0.5 && q < Math.max(...W) - 0.5);
  const firstO = walm(dach, ost0, osten, z0, z1, y + 0.3, BLECH); walm(dach, west1 - 0.5, ost0 + 0.5, Math.min(...mz), Math.max(...mz), y + 0.1, BLECH, 0.36); walm(dach, xw, west1, Math.min(...W), Math.max(...W), y + 0.3, BLECH);
  // Gesims und Sockel rundum
  const n = ring.length, dreht = ring.reduce((s, p, i) => { const q = ring[(i + 1) % n]; return s + p[0] * q[1] - q[0] * p[1]; }, 0) > 0 ? 1 : -1;
  for (let i = 0; i < n; i++) { const a = ring[i], b = ring[(i + 1) % n], l = Math.hypot(b[0] - a[0], b[1] - a[1]), ux = (b[0] - a[0]) / l, uz = (b[1] - a[1]) / l, nx = uz * dreht, nz = -ux * dreht, w = Math.atan2(ux, uz), m = d => [(a[0] + b[0]) / 2 + nx * d, (a[1] + b[1]) / 2 + nz * d]; for (const [h, dy, d] of [[0.28, -0.75, 0.12], [0.2, -0.47, 0.24], [0.18, -4.35, 0.07]]) { const [cx, cz] = m(d / 2); bau.lage(cx, cz, w).kasten(0, y + dy, 0, l + d * 2, h, d, WEISS); } }
  // Säulenvorbau nach Osten zur Straße: vier Säulen, Gebälk, Giebel mit Rundfenster
  const cz = (z0 + z1) / 2, vor = 2.8, sx = osten + vor - 0.6, B = 13, ys = Math.min(boden(osten + 1, cz), boden(sx, cz)), fuss = info.zg - 0.02, oben = y - 1.35;
  bau.lage(osten + vor / 2, cz, Math.PI / 2).kasten(0, ys - 0.5, 0, vor, fuss - ys + 0.5, B + 0.6, STEIN); for (let i = 0; i < 4; i++) { const h = (fuss - ys) * (3 - i) / 4; if (h > 0.03) bau.kasten(vor / 2 + 0.17 + i * 0.32, ys - 0.5, 0, 0.34, h + 0.5, B + 0.6, STEIN); }
  for (const s of [-5.6, -1.95, 1.95, 5.6]) { bau.lage(sx, cz + s, 0); bau.kasten(0, fuss, 0, 1.0, 0.25, 1.0, WEISS); bau.zylinder(0, fuss + 0.25, 0, 0.4, oben - fuss - 0.65, WEISS, 18, 0.34); bau.zylinder(0, oben - 0.4, 0, 0.36, 0.2, WEISS, 18, 0.5); bau.kasten(0, oben - 0.2, 0, 1.0, 0.2, 1.0, WEISS); }
  bau.lage(osten + vor / 2, cz, Math.PI / 2).kasten(0.05, oben, 0, vor + 0.1, 1.35, B, GELB); bau.kasten(0.15, oben + 1.2, 0, vor + 0.5, 0.25, B + 0.5, WEISS); const yg = oben + 1.45, hg = 2.5, xg = osten + vor + 0.2;
  bau.frei(); bau.dreieck([xg, yg, cz + B / 2], [xg, yg, cz - B / 2], [xg, yg + hg, cz], GELB); for (const s of [-1, 1]) { bau.balken([xg + 0.05, yg + 0.1, cz + s * (B / 2 + 0.2)], [xg + 0.05, yg + hg + 0.15, cz], 0.3, WEISS); dach.frei(); const P = [[xg + 0.3, yg, cz + s * (B / 2 + 0.35)], [osten - 3.4, yg, cz + s * (B / 2 + 0.35)], [osten - 3.4, yg + hg + 0.2, cz], [xg + 0.3, yg + hg + 0.2, cz]]; if (s > 0) dach.vier(P[0], P[3], P[2], P[1], BLECH); else dach.vier(P[1], P[2], P[3], P[0], BLECH); }
  { const m = []; for (let i = 0; i < 20; i++) { const a = i / 20 * 6.2832, b = (i + 1) / 20 * 6.2832; m.push([[xg + 0.03, yg + 0.95, cz], [xg + 0.03, yg + 0.95 + Math.cos(b) * 0.55, cz + Math.sin(b) * 0.55], [xg + 0.03, yg + 0.95 + Math.cos(a) * 0.55, cz + Math.sin(a) * 0.55]]); } for (const [a, b, c] of m) { bau.dreieck(a, b, c, C(0x5b7f98)); bau.dreieck(a, c, b, C(0x5b7f98)); } }
  // Tambour mit Lisenen, Goldkuppel, Laterne und Kreuz
  const kx = (ost0 + osten) / 2, k0 = firstO - 1.4; dreh(bau, kx, cz, [[3.3, k0], [3.3, k0 + 1.5], [3.0, k0 + 1.7]], WEISS); dreh(bau, kx, cz, [[2.75, k0 + 1.5], [2.75, k0 + 5.0]], GELB); dreh(bau, kx, cz, [[2.8, k0 + 4.7], [3.15, k0 + 4.95], [3.15, k0 + 5.2], [2.6, k0 + 5.3]], WEISS);
  for (let i = 0; i < 8; i++) { const a = i / 8 * 6.2832, b = a + 0.3927; bau.lage(kx, cz, a).kasten(2.78, k0 + 1.7, 0, 0.16, 3.0, 0.36, WEISS); bau.lage(kx, cz, b).kasten(2.77, k0 + 2.1, 0, 0.08, 2.1, 0.75, DUNKEL); }
  const g0 = k0 + 5.25; dreh(gold, kx, cz, [[2.7, g0], [3.1, g0 + 0.7], [3.25, g0 + 1.5], [3.05, g0 + 2.4], [2.45, g0 + 3.3], [1.55, g0 + 4.05], [0.75, g0 + 4.7], [0.36, g0 + 5.4], [0.2, g0 + 6.1], [0.0, g0 + 6.3]], GOLD, 32); dreh(gold, kx, cz, [[0.0, g0 + 6.1], [0.24, g0 + 6.35], [0.0, g0 + 6.6]], GOLD, 12);
  const ky = g0 + 6.55; gold.frei(); gold.balken([kx, ky, cz], [kx, ky + 2.4, cz], 0.13, GOLD); gold.balken([kx, ky + 1.55, cz - 0.62], [kx, ky + 1.55, cz + 0.62], 0.12, GOLD); gold.balken([kx, ky + 2.0, cz - 0.3], [kx, ky + 2.0, cz + 0.3], 0.1, GOLD); gold.balken([kx, ky + 0.95, cz - 0.38], [kx, ky + 0.65, cz + 0.38], 0.1, GOLD);
  const tex = new THREE.CanvasTexture(textBild('ХРАМ СВЯТИТЕЛЯ ЛУКИ', { schrift: '#5a3c12', durch: true }).image); tex.colorSpace = THREE.SRGBColorSpace; const t = tafel(tex, osten + vor + 0.12, oben + 0.62, cz, 8.6, 1.0, 1, 0, true);
  return [bau.netz(texturieren(new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.92 }), SP.beton, 1.6, 0.45), 'kirche'), dach.netz(texturieren(new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.6, metalness: 0.25, side: THREE.DoubleSide }), SP.lack, 1.6, 0.8), 'kirchdach'), gold.netz(new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.24, metalness: 0.92, side: THREE.DoubleSide }), 'kuppel'), t];
}
function hotel(info, ring) {   // Leuchtschrift auf einem Gerüst am Dachrand der breiten Seite
  const bau = new Bau(), y = info.zg + info.hf, kante = ring.map((p, i) => [p, ring[(i + 1) % ring.length]]).sort((a, b) => Math.hypot(b[1][0] - b[0][0], b[1][1] - b[0][1]) - Math.hypot(a[1][0] - a[0][0], a[1][1] - a[0][1])), M = [ring.reduce((s, p) => s + p[0], 0) / ring.length, ring.reduce((s, p) => s + p[1], 0) / ring.length], aus = [];
  for (const [a, b] of kante.slice(0, 2)) { const l = Math.hypot(b[0] - a[0], b[1] - a[1]), ux = (b[0] - a[0]) / l, uz = (b[1] - a[1]) / l, cx = (a[0] + b[0]) / 2, cz = (a[1] + b[1]) / 2; let nx = uz, nz = -ux; if (nx * (cx - M[0]) + nz * (cz - M[1]) < 0) { nx = -nx; nz = -nz; } const x = cx - nx * 0.9, z = cz - nz * 0.9, L = 17;
    for (let i = 0; i <= 6; i++) { const t = (i / 6 - 0.5) * L, P = (d, h) => [x + ux * t - nx * d, y + h, z + uz * t - nz * d]; bau.balken(P(0.1, 0), P(0.1, 2.9), 0.09, DUNKEL); bau.balken(P(0.1, 2.2), P(1.5, 0), 0.07, DUNKEL); } for (const h of [0.9, 2.7]) bau.balken([x - ux * L / 2 - nx * 0.1, y + h, z - uz * L / 2 - nz * 0.1], [x + ux * L / 2 - nx * 0.1, y + h, z + uz * L / 2 - nz * 0.1], 0.08, DUNKEL);
    aus.push(tafel(textBild('ГОСТИНИЦА  МЕРИДИАН', { schrift: '#d8503c', durch: true }), x, y + 1.85, z, L, 2.1, nx, nz, true)); }
  return [bau.netz(new THREE.MeshLambertMaterial({ vertexColors: true }), 'hotelgeruest'), ...aus];
}

// ---- Spielplätze: Regenbogenleiter, Schaukel, Rakete, Sandkasten mit Pilz, bunte Reifen, Reck; Bolzplätze: Rohrtore, Basketballkörbe. Rohr 5 cm, mehrfach überstrichen
function geraet(b, x, z, w, art, y) {
  b.lage(x, z, w); const r = 0.045, f = i => BUNT[(Math.round(x + z) + i & 1023) % 4];
  if (art === 0) { for (const s of [-0.45, 0.45]) { let v = null; for (let i = 0; i <= 10; i++) { const a = i / 10 * Math.PI, q = [-Math.cos(a) * 1.7, y - 0.1 + Math.sin(a) * 2.0, s]; if (v) b.balken(v, q, r, f(Math.floor(i / 4))); v = q; } } for (let i = 1; i < 10; i++) { const a = i / 10 * Math.PI; b.balken([-Math.cos(a) * 1.7, y - 0.1 + Math.sin(a) * 2.0, -0.45], [-Math.cos(a) * 1.7, y - 0.1 + Math.sin(a) * 2.0, 0.45], r * 0.8, f(i)); } }
  else if (art === 1) { for (const s of [-1.6, 1.6]) for (const u of [-0.8, 0.8]) b.balken([u, y - 0.2, s], [0, y + 2.3, s], r * 1.2, f(0)); b.balken([0, y + 2.3, -1.6], [0, y + 2.3, 1.6], r * 1.3, f(0)); for (const s of [-0.75, 0.75]) { const kipp = s > 0 ? 0.25 : 0; for (const q of [-0.2, 0.2]) b.balken([kipp * 0, y + 2.28, s + q], [kipp, y + 0.5 + kipp * 0.3, s + q], 0.02, DUNKEL); b.kasten(kipp, y + 0.46 + kipp * 0.3, s, 0.2, 0.04, 0.46, C(0x7b5634)); } }
  else if (art === 2) { const R = [[0.75, 0], [0.75, 1.5], [0.7, 2.3], [0.45, 3.0], [0.06, 3.7]]; for (let i = 0; i < 8; i++) { const a = i / 8 * 6.2832; for (let k = 0; k + 1 < R.length; k++) b.balken([Math.sin(a) * R[k][0], y + R[k][1], Math.cos(a) * R[k][0]], [Math.sin(a) * R[k + 1][0], y + R[k + 1][1], Math.cos(a) * R[k + 1][0]], r * 0.8, f(k)); for (const [q, h] of [[0.75, 0.5], [0.75, 1.0], [0.75, 1.5], [0.72, 2.0], [0.62, 2.55]]) { const c = a + 0.7854; b.balken([Math.sin(a) * q, y + h, Math.cos(a) * q], [Math.sin(c) * q, y + h, Math.cos(c) * q], r * 0.7, f(1)); } } for (let i = 0; i < 4; i++) { const a = i / 4 * 6.2832 + 0.4; b.balken([Math.sin(a) * 0.75, y + 1.2, Math.cos(a) * 0.75], [Math.sin(a) * 1.35, y - 0.1, Math.cos(a) * 1.35], r, f(2)); } }
  else if (art === 3) { for (const [u, v, a, c] of [[0, -1.3, 2.7, 0.14], [0, 1.3, 2.7, 0.14], [-1.3, 0, 0.14, 2.7], [1.3, 0, 0.14, 2.7]]) b.kasten(u, y - 0.1, v, a, 0.34, c, f(3)); b.kasten(0, y - 0.1, 0, 2.5, 0.16, 2.5, C(0xc8ab74)); b.zylinder(0, y, 0, 0.09, 2.0, WEISS, 8); b.zylinder(0, y + 1.95, 0, 1.35, 0.55, BUNT[0], 18, 0.15, null); for (let i = 0; i < 7; i++) { const a = i * 0.9, q = 0.85 - (i % 2) * 0.35, h = 1.95 + 0.55 * (1.35 - q) / 1.2; b.zylinder(Math.sin(a) * q, y + h - 0.02, Math.cos(a) * q, 0.12, 0.05, WEISS, 7); } }
  else if (art === 4) { for (let i = 0; i < 6; i++) { const v = (i - 2.5) * 0.62; let p = null; for (let k = 0; k <= 8; k++) { const a = k / 8 * Math.PI, q = [-Math.cos(a) * 0.3, y - 0.04 + Math.sin(a) * 0.34, v]; if (p) b.balken(p, q, 0.15, f(i)); p = q; } } }
  else if (art === 5) { for (const [s, h] of [[-1.7, 2.3], [0, 1.9], [1.5, 1.5]]) b.balken([0, y - 0.2, s], [0, y + h, s], r * 1.2, f(1)); b.balken([0, y + 1.9, -1.7], [0, y + 1.9, 0], r * 0.8, DUNKEL); b.balken([0, y + 1.5, 0], [0, y + 1.5, 1.5], r * 0.8, DUNKEL); for (const u of [1.1, 1.6]) { for (const s of [-0.8, 0.8]) b.balken([u, y - 0.2, s], [u, y + 1.25, s], r, f(2)); b.balken([u, y + 1.25, -1], [u, y + 1.25, 1], r, f(2)); } }
}
const TOR = { gross: [5.5, 2.2], klein: [3.2, 2.0] };
function bolzplatz(b, [x, z, w, l, br, art], boden) {
  const s = Math.sin(w), c = Math.cos(w); for (const e of [-1, 1]) { const px = x + s * e * (l / 2 - 1.2), pz = z + c * e * (l / 2 - 1.2), y = boden(px, pz); b.lage(px, pz, w + (e > 0 ? Math.PI : 0));   // u: ins Feld
    if (art === 1) { b.balken([-0.9, y - 0.3, 0], [-0.9, y + 2.9, 0], 0.13, BUNT[1]); b.balken([-0.9, y + 2.9, 0], [0.15, y + 3.4, 0], 0.1, BUNT[1]); b.kasten(0.2, y + 2.75, 0, 0.05, 1.05, 1.8, C(0xcfc9b8)); let v = null; for (let i = 0; i <= 10; i++) { const a = i / 10 * 6.2832, q = [0.48 + Math.sin(a) * 0.23, y + 3.0, Math.cos(a) * 0.23]; if (v) b.balken(v, q, 0.025, BUNT[0]); v = q; } }
    else { const [B, H] = l > 32 ? TOR.gross : TOR.klein, schief = e * 0.05; for (const v of [-B / 2, B / 2]) { b.balken([0, y - 0.3, v], [schief, y + H, v], 0.1, WEISS); b.balken([schief, y + H, v], [-1.0, y - 0.1, v], 0.06, WEISS); } b.balken([schief, y + H, -B / 2], [schief, y + H - 0.04, B / 2], 0.1, WEISS); } }
}

// ---- Horizont: weit entfernte Wahrzeichen stehen verkleinert an der Sichtgrenze (gleicher Blickwinkel), im Dunst aufgehellt
function bruecke() {
  const b = new Bau(), GRAU = C(0x6d767c), W = Math.atan2(3286, 3611), SP2 = 113.5; b.lage(0, 0, W);   // u längs vom Ufer (−) nach Tusla (+)
  const deck = u => 40 - 30 * Math.min(1, Math.max(0, (Math.abs(u) - 250) / 1500)) ** 1.4;
  for (const [v, heil] of [[-25, true], [25, false]]) {
    for (let u = -1900; u < 3900; u += 110) { const m = u + 55; if (Math.abs(m) < SP2 + (heil ? 0 : 60)) continue; b.balken([u, deck(u), v], [u + 110, deck(u + 110), v], 9, GRAU); b.balken([u, -5, v], [u, deck(u) - 3, v], 7, GRAU); }
    if (heil) { b.balken([-SP2, 40, v], [SP2, 40, v], 9, GRAU); for (const s of [-7, 7]) { let p = null; for (let i = 0; i <= 18; i++) { const t = i / 18, q = [(t - 0.5) * 2 * SP2, 40 + 45 * 4 * t * (1 - t), v + s]; if (p) b.balken(p, q, 5, C(0xd8dcdc)); if (i % 2 === 0 && i > 1 && i < 17) b.balken(q, [q[0], 40, v + s], 1.4, GRAU); p = q; } } }
    else { let p = null; for (let i = 0; i <= 5; i++) { const t = i / 18, q = [(t - 0.5) * 2 * SP2, 34 + 45 * 4 * t * (1 - t) - i * i * 0.9, v]; if (p) b.balken(p, q, 6, C(0xc4c8c8)); p = q; } b.balken([-SP2 - 60, 40, v], [-SP2 + 20, 12, v], 8, GRAU); b.balken([SP2 + 60, 40, v], [SP2 - 40, -6, v], 8, GRAU); for (const u of [-SP2, SP2]) b.balken([u, -5, v], [u, 38, v], 9, GRAU); }
  }
  return b;
}
// Mithridates-Hügel als Silhouette (die Kulisse verblasst davor im Dunst), darauf der Obelisk
function obelisk() { const b = new Bau(), F = C(0xb9b2a2), H = 68; dreh(b, 0, 0, [[620, -H - 30], [500, -H + 4], [360, -H + 24], [230, -26], [120, -9], [45, -1.5], [0, 0]], C(0x6f7a50), 28); for (let i = 0; i < 60; i++) { const a = i * 2.4, r = 130 + (i * 37) % 330, h = r < 230 ? -9 - (r - 120) * 0.155 : r < 360 ? -26 - (r - 230) * 0.14 : -44 - (r - 360) * 0.143; b.lage(Math.sin(a) * r, Math.cos(a) * r, a); b.kasten(0, h - 4, 0, 13, 9 + i % 4, 9, C([0xb8b0a0, 0xa89078, 0xc8c0b0][i % 3])); } b.lage(0, 0, 0.4); b.kasten(0, -1, 0, 9, 2.5, 9, F); b.kasten(0, 1.5, 0, 5, 3, 5, F); b.zylinder(0, 4.5, 0, 1.9, 18, F, 4, 1.15); b.zylinder(0, 22.5, 0, 1.15, 1.8, F, 4, 0.05); return b; }
class Horizont {
  constructor(hoehe) {
    this.liste = [[obelisk(), 1064, -1278, Math.max(66, hoehe(1064, -1278)), 0.42, 1.35], [bruecke(), 3865, 3400, 0, 0.4, 2]].map(([b, x, z, y, dunst, gross = 1]) => { const mat = new THREE.MeshLambertMaterial({ vertexColors: true, fog: false }), u = { uDunst: { value: new THREE.Color() }, uAnteil: { value: dunst } }; mat.onBeforeCompile = sh => { Object.assign(sh.uniforms, u); sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\nuniform vec3 uDunst; uniform float uAnteil;').replace('#include <opaque_fragment>', '#include <opaque_fragment>\n gl_FragColor.rgb = mix(gl_FragColor.rgb, uDunst, uAnteil);'); }; mat.customProgramCacheKey = () => 'krimhorizont'; const m = b.netz(mat, 'horizont'); m.frustumCulled = false; m.userData.nurFern = true; return { m, x, z, y: Math.max(0, y), u, gross, dunst }; });   // gross: die Brücke doppelt so groß wie in Wirklichkeit, sonst wären es nur ein paar Bildpunkte
  }
  // 26.12. Bei schlechtem Wetter gehen Brücke und Hügel im Dunst unter (vorher blieben sie mit festem Anteil dunkel davor stehen)
  aktualisieren(kamera, nebel, szene = null) { const r = kamera.far * 0.9, K = kamera.position, klar = fernKlar(szene, 0.68, 0.3); for (const o of this.liste) { o.m.visible = klar > 0.01; if (!o.m.visible) continue; o.u.uAnteil.value = 1 - (1 - o.dunst) * klar; const dx = o.x - K.x, dz = o.z - K.z, D = Math.hypot(dx, dz), s = Math.min(1, r / D); o.m.position.set(K.x + dx * s, K.y + (o.y - K.y) * s, K.z + dz * s); o.m.scale.setScalar(s * o.gross); o.m.updateMatrix(); o.m.matrixWorldNeedsUpdate = true; if (nebel) o.u.uDunst.value.copy(nebel.color); } }
}

export function krimBauten(gruppe, daten) {
  const K = daten.krim, info = daten.hausInfo ?? [], grund = daten.grund ?? [], boden = (x, z) => daten.gelaende.terrainAn(x, z), nr = new Map(info.map((h, i) => [h.id, i])), aus = [];
  if (nr.has(KIRCHE)) aus.push(...kirche(info[nr.get(KIRCHE)], grund[nr.get(KIRCHE)], boden)); if (nr.has(HOTEL)) aus.push(...hotel(info[nr.get(HOTEL)], grund[nr.get(HOTEL)]));
  for (const [id, text, x, z] of SCHILDER) { const i = x === undefined ? nr.get(id) : info.reduce((b, h, k) => (h.tuer && h.area > 500 && Math.hypot(h.x - x, h.z - z) < Math.min(70, b < 0 ? 70 : Math.hypot(info[b].x - x, info[b].z - z)) ? k : b), -1), h = info[i]; if (!h?.tuer) continue; const [tx, ty, tz, nx, nz] = h.tuer; aus.push(tafel(textBild(text), tx + nx * 0.09, ty + 2.95, tz + nz * 0.09, 5.2, 0.65, nx, nz)); }
  const felder = new Map(), F = (x, z) => { const k = Math.floor(x / 250) + ':' + Math.floor(z / 250); return felder.get(k) ?? felder.set(k, new Bau()).get(k); };
  for (const [x, z, w, art] of K.spiel ?? []) geraet(F(x, z), x, z, w, art, boden(x, z)); for (const p of K.sport ?? []) bolzplatz(F(p[0], p[1]), p, boden);
  const lack = texturieren(new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.6, side: THREE.DoubleSide }), SP.lack, 0.7, 0.9); for (const b of felder.values()) aus.push(b.netz(lack, 'spielplatz'));
  for (const m of aus) if (m) { if (m.name) m.castShadow = true; m.receiveShadow = true; gruppe.add(m); }
}
export const krimHorizont = (scene, hoehe) => { const h = new Horizont(hoehe); for (const o of h.liste) { o.m.matrixAutoUpdate = false; scene.add(o.m); } return h; };

// 25.12.2026 LVL3 Kertsch: Zäune nach Gregors Fotos – Wellasbest- und Blechzaun, Blechtore, Betonplattenzaun ПО-2 (mit Graffiti und Stacheldraht), weißer Wellenzaun, niedriger Stabzaun.
// Unterarten ZK (gemeinsam/zaeune.mjs), gestellt von tools/krim_ausstattung.mjs; stueckKrim wird von client/zaeune.mjs je Stück aufgerufen. Ein Bildblatt für alle, Farbe je Ecke.
import * as THREE from 'three';
import { SCHNEE as WINTER } from './winterfarbe.mjs';
import { ZK } from '../gemeinsam/zaeune.mjs';
import { saum, spalten, trumm, rute, streuen, zz } from './zaunloch.mjs';

const zufall = k => { const s = Math.sin(k * 12.9898) * 43758.5453; return s - Math.floor(s); };
// Bildblatt 1024 × 1024: [x, y, b, h]
const Z = { asbest: [0, 0, 256, 192], blech: [256, 0, 256, 192], tor: [512, 0, 256, 256], beton: [0, 256, 512, 384], graf0: [0, 640, 512, 384], graf1: [512, 640, 512, 384], welle: [512, 256, 512, 192], stab: [512, 448, 512, 192], fuss: [768, 0, 64, 64], draht: [768, 128, 256, 64] };
const TON = [[150, 148, 141], [92, 128, 104], [96, 118, 146], [132, 74, 58], [176, 158, 122], [120, 112, 104], [74, 92, 84]].map(c => c.map(v => v / 255));   // 0 Wellasbest; 1–6 Blech: grün, blau, rotbraun, sandgelb, graubraun, dunkelgrün
const WELLENTON = [[1, 1, 0.97], [0.45, 0.62, 0.78], [0.5, 0.7, 0.52]], STABTON = [[0.42, 0.27, 0.18], [0.3, 0.42, 0.34], [0.3, 0.36, 0.44]];

function blattMalen() {
  const c = document.createElement('canvas'); c.width = c.height = 1024; const g = c.getContext('2d'); let s = 7; const r = () => (s = (s * 16807) % 2147483647) / 2147483647;
  const bei = (n, f) => { const [x, y, b, h] = Z[n]; g.save(); g.translate(x, y); g.beginPath(); g.rect(0, 0, b, h); g.clip(); f(b, h); g.restore(); };
  const flecken = (b, h, n, farbe, gr) => { for (let i = 0; i < n; i++) { g.fillStyle = farbe(r()); g.beginPath(); g.ellipse(r() * b, r() * h, gr * (0.3 + r()), gr * (0.2 + r() * 0.7), r() * 3, 0, 7); g.fill(); } };
  const wellen = (b, h, T, a, m, d) => { for (let x = 0; x < b; x += T) { const v = g.createLinearGradient(x, 0, x + T, 0); v.addColorStop(0, a); v.addColorStop(0.35, m); v.addColorStop(0.68, d); v.addColorStop(1, a); g.fillStyle = v; g.fillRect(x, 0, T + 0.5, h); } };
  bei('asbest', (b, h) => {   // zwei Tafeln je 1,2 m, oben ausgebrochene Ecke
    wellen(b, h, 16, '#f2f0ea', '#d6d3ca', '#8f8c84'); flecken(b, h, 60, q => `rgba(70,64,52,${0.05 + 0.12 * q})`, 26); flecken(b, h, 34, q => `rgba(150,120,50,${0.1 + 0.2 * q})`, 6); g.fillStyle = 'rgba(30,26,20,0.75)'; g.fillRect(126, 0, 3, h); g.fillRect(254, 0, 2, h);
    const v = g.createLinearGradient(0, h * 0.6, 0, h); v.addColorStop(0, 'rgba(60,58,34,0)'); v.addColorStop(1, 'rgba(60,58,34,0.6)'); g.fillStyle = v; g.fillRect(0, 0, b, h); g.globalCompositeOperation = 'destination-out'; g.fillStyle = '#000'; g.beginPath(); g.moveTo(128, 0); g.lineTo(162, 0); g.lineTo(150, 12); g.lineTo(140, 10); g.lineTo(128, 26); g.fill(); g.beginPath(); g.moveTo(b, 0); g.lineTo(b - 12, 0); g.lineTo(b - 5, 9); g.lineTo(b, 12); g.fill(); g.globalCompositeOperation = 'source-over'; });
  bei('blech', (b, h) => {   // Trapezblech mit Rost an Stößen und Fuß
    wellen(b, h, 21.33, '#f6f6f4', '#e2e2de', '#a2a29c'); g.fillStyle = 'rgba(30,24,18,0.55)'; g.fillRect(127, 0, 2, h); for (let i = 0; i < 26; i++) { const x = r() < 0.5 ? 120 + r() * 14 : r() * b, y = r() * h, l = 12 + r() * 60, v = g.createLinearGradient(0, y, 0, y + l); v.addColorStop(0, 'rgba(118,54,20,0.75)'); v.addColorStop(1, 'rgba(118,54,20,0)'); g.fillStyle = v; g.fillRect(x, y, 2 + r() * 8, l); }
    const v = g.createLinearGradient(0, h * 0.7, 0, h); v.addColorStop(0, 'rgba(96,48,22,0)'); v.addColorStop(1, 'rgba(96,48,22,0.7)'); g.fillStyle = v; g.fillRect(0, 0, b, h); });
  bei('tor', (b, h) => {   // Torflügel aus Blech in Rohrrahmen, Diagonalen und Zierrauten aufgeschweißt
    g.fillStyle = '#e4e2dc'; g.fillRect(0, 0, b, h); flecken(b, h, 40, q => `rgba(60,40,24,${0.04 + 0.1 * q})`, 30); g.strokeStyle = 'rgba(40,34,28,0.55)'; g.lineWidth = 5; g.strokeRect(6, 6, b - 12, h - 12); g.strokeStyle = 'rgba(255,255,255,0.75)'; g.lineWidth = 7; for (const [x0, y0, x1, y1] of [[20, 20, b - 20, h - 20], [b - 20, 20, 20, h - 20]]) { g.beginPath(); g.moveTo(x0, y0); g.lineTo(x1, y1); g.stroke(); }
    g.save(); g.translate(b / 2, h / 2); g.rotate(Math.PI / 4); g.strokeStyle = 'rgba(255,255,255,0.85)'; g.lineWidth = 6; g.strokeRect(-34, -34, 68, 68); g.fillStyle = 'rgba(40,30,20,0.25)'; g.fillRect(-20, -20, 40, 40); g.restore(); for (let i = 0; i < 30; i++) { const x = r() * b, y = h * (0.5 + 0.5 * r()); g.fillStyle = `rgba(110,50,20,${0.2 + 0.4 * r()})`; g.fillRect(x, y, 2 + r() * 10, 3 + r() * 20); } });
  const platte = (b, h) => {   // Betonplatte 2,5 × 2,3 m: Rahmen und vorstehende Rauten
    g.fillStyle = '#c9c6bc'; g.fillRect(0, 0, b, h); const nx = 6, ny = 5, bx = (b - 28) / nx, by = (h - 48) / ny;
    for (let i = 0; i < nx; i++) for (let j = 0; j < ny; j++) { const x = 14 + i * bx, y = 14 + j * by, mx = x + bx / 2, my = y + by / 2; for (const [p, q, f] of [[[x, my], [mx, y], '#e6e3da'], [[mx, y], [x + bx, my], '#d3d0c6'], [[x + bx, my], [mx, y + by], '#8f8c83'], [[mx, y + by], [x, my], '#a6a399']]) { g.fillStyle = f; g.beginPath(); g.moveTo(mx, my); g.lineTo(...p); g.lineTo(...q); g.fill(); } }
    flecken(b, h, 50, q => `rgba(50,46,38,${0.04 + 0.1 * q})`, 40); for (let i = 0; i < 18; i++) { const x = r() * b, l = h * (0.2 + 0.6 * r()), v = g.createLinearGradient(0, 0, 0, l); v.addColorStop(0, 'rgba(40,38,32,0.5)'); v.addColorStop(1, 'rgba(40,38,32,0)'); g.fillStyle = v; g.fillRect(x, 0, 3 + r() * 14, l); }
    g.fillStyle = '#4a4842'; g.fillRect(0, 0, 4, h); g.fillRect(b - 4, 0, 4, h); g.fillStyle = 'rgba(255,255,255,0.35)'; g.fillRect(4, 0, b - 8, 5); g.fillStyle = 'rgba(52,54,34,0.55)'; g.fillRect(0, h - 34, b, 34); g.strokeStyle = 'rgba(30,28,24,0.8)'; g.lineWidth = 2; g.beginPath(); let x = r() * b, y = h; g.moveTo(x, y); while (y > h * 0.4) { x += (r() - 0.5) * 34; y -= 14 + r() * 18; g.lineTo(x, y); } g.stroke();
  };
  bei('beton', platte);
  const schrift = (t, x, y, gr, farbe, rand, dreh) => { g.save(); g.translate(x, y); g.rotate(dreh); g.font = `900 italic ${gr}px "Arial Black", "DejaVu Sans", Arial, sans-serif`; g.textAlign = 'center'; g.textBaseline = 'middle'; g.lineJoin = 'round'; g.strokeStyle = rand; g.lineWidth = gr * 0.2; g.strokeText(t, 0, 0); g.fillStyle = farbe; g.fillText(t, 0, 0); g.fillStyle = 'rgba(255,255,255,0.35)'; g.fillText(t, -2, -3); g.fillStyle = farbe; g.fillText(t, 0, 1); g.restore(); };
  bei('graf0', (b, h) => { platte(b, h); schrift(WINTER ? 'ВЕТРОВСК' : 'КЕРЧЬ', b / 2, h * 0.46, WINTER ? 88 : 128, '#e8a62c', '#22324c', -0.05); schrift('море', b * 0.74, h * 0.8, 58, '#5fb0c8', '#ffffff', 0.04); });
  bei('graf1', (b, h) => { platte(b, h); schrift('ЦОЙ ЖИВ', b / 2, h * 0.36, 92, '#d8d8d4', '#7c2030', 0.03); g.strokeStyle = '#2f6f8f'; g.lineWidth = 12; g.beginPath(); for (let x = 30; x < b - 30; x += 8) g.lineTo(x, h * 0.72 + Math.sin(x * 0.045) * 26); g.stroke(); });
  bei('welle', (b, h) => {   // niedriger Zaun: senkrechte Stäbe zwischen Holmen, darin Wellenbögen (2 m)
    g.clearRect(0, 0, b, h); g.strokeStyle = '#fff'; g.lineWidth = 9; g.strokeRect(5, 14, b - 10, h - 34); g.lineWidth = 6; for (let x = 34; x < b; x += 34) { g.beginPath(); g.moveTo(x, 14); g.lineTo(x, h - 20); g.stroke(); }
    g.lineWidth = 8; for (const v of [1, -1]) { g.beginPath(); for (let x = 5; x < b - 5; x += 6) g.lineTo(x, h * 0.48 + v * Math.sin(x / b * Math.PI * 4) * h * 0.24); g.stroke(); } g.fillStyle = '#fff'; g.fillRect(0, 0, 14, h); g.fillRect(b - 7, 0, 7, h); });
  bei('stab', (b, h) => { g.clearRect(0, 0, b, h); g.fillStyle = '#fff'; g.fillRect(0, 30, b, 10); g.fillRect(0, h - 44, b, 10); for (let x = 8; x < b; x += 24) { g.fillRect(x, 14, 6, h - 26); g.beginPath(); g.moveTo(x - 4, 16); g.lineTo(x + 3, 0); g.lineTo(x + 10, 16); g.fill(); } g.fillRect(0, 6, 13, h); });
  bei('fuss', (b, h) => { g.fillStyle = '#d8d5cc'; g.fillRect(0, 0, b, h); flecken(b, h, 30, q => `rgba(40,36,30,${0.2 * q})`, 6); });
  bei('draht', (b, h) => { g.clearRect(0, 0, b, h); g.strokeStyle = '#8e8e88'; g.lineWidth = 3; for (const y of [10, 32, 54]) { g.beginPath(); g.moveTo(0, y); g.lineTo(b, y); g.stroke(); for (let x = 10; x < b; x += 26) { g.beginPath(); g.moveTo(x - 5, y - 6); g.lineTo(x + 5, y + 6); g.moveTo(x + 5, y - 6); g.lineTo(x - 5, y + 6); g.stroke(); } } });
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8; return t;
}
export const krimZaunStoff = () => new THREE.MeshLambertMaterial({ map: blattMalen(), vertexColors: true, alphaTest: 0.4, side: THREE.DoubleSide });

const U = (n, u) => (Z[n][0] + 1.5 + u * (Z[n][2] - 3)) / 1024, V = (n, v) => 1 - (Z[n][1] + 1.5 + (1 - v) * (Z[n][3] - 3)) / 1024, uv = (n, u0, u1, v0 = 0, v1 = 1) => [[U(n, u0), V(n, v0)], [U(n, u1), V(n, v0)], [U(n, u1), V(n, v1)], [U(n, u0), V(n, v1)]];
// Kasten aus lokalen Maßen: t längs, q quer, h Höhe über dem Boden
function kasten(bau, P, t0, t1, q0, q1, h0, h1, zelle, f) {
  const F = (a, b, c, d, k) => bau.viereck([a, b, c, d], uv(zelle, 0, 1), [0, 0, 0, 0].map(() => f.map(v => v * k)));
  F(P(t0, q1, h0), P(t1, q1, h0), P(t1, q1, h1), P(t0, q1, h1), 0.95); F(P(t1, q0, h0), P(t0, q0, h0), P(t0, q0, h1), P(t1, q0, h1), 0.95); F(P(t0, q0, h0), P(t0, q1, h0), P(t0, q1, h1), P(t0, q0, h1), 0.8); F(P(t1, q1, h0), P(t1, q0, h0), P(t1, q0, h1), P(t1, q1, h1), 0.8); F(P(t0, q1, h1), P(t1, q1, h1), P(t1, q0, h1), P(t0, q0, h1), 1.1);
}
// bau: Netz des Feldes (client/zaeune.mjs Bau); s: Zaunstück, k: Nummer, y0/y1: Boden an beiden Enden, liegt: umgefallen
export function stueckKrim(bau, s, k, y0, y1, liegt) {
  const l = Math.hypot(s.dx, s.dz) || 1, ux = s.dx / l, uz = s.dz / l, nx = -uz, nz = ux, H = s.h, kipp = zufall(k + 3) < 0.5 ? 1 : -1, beton = s.sub === ZK.BETON;
  // schiefe, von Hand gebaute Zäune: jedes Stück lehnt ein wenig
  const lehnt = beton ? (zufall(k + 5) - 0.5) * 0.05 : (zufall(k + 5) - 0.5) * 0.12, P = (t, q, h) => { const y = y0 + (y1 - y0) * t / l; return liegt ? [s.x0 + ux * t + nx * kipp * h, y + 0.06 + Math.abs(q), s.z0 + uz * t + nz * kipp * h] : [s.x0 + ux * t + nx * (q + lehnt * h), y + h, s.z0 + uz * t + nz * (q + lehnt * h)]; };
  const tafel = (n, h0, h1, f, q = 0, u0 = 0, u1 = 1) => bau.viereck([P(0, q, h0), P(l, q, h0), P(l, q, h1), P(0, q, h1)], uv(n, u0, u1), [0.72, 0.72, 1, 1].map(d => f.map(v => v * d * (0.88 + 0.24 * zufall(k * 3 + 1)))));
  if (s.sub === ZK.BLECH) {
    const f = TON[s.ton ?? 0] ?? TON[0], n = s.ton ? 'blech' : 'asbest', dh = (zufall(k + 11) - 0.5) * 0.14, dreh = zufall(k + 13) < 0.5; tafel(n, 0.03, H + dh, f, 0, dreh ? 1 : 0, dreh ? 0 : 1);
    for (const h of [0.35, H - 0.35]) kasten(bau, P, 0, l, -0.07, -0.02, h, h + 0.06, 'fuss', [0.4, 0.32, 0.25]); kasten(bau, P, -0.04, 0.04, -0.11, -0.02, liegt ? 0 : -0.3, H + 0.06, 'fuss', [0.42, 0.36, 0.3]);   // Riegel und Pfosten hinten
  } else if (s.sub === ZK.TOR) {
    const f = TON[s.ton ?? 1] ?? TON[1]; tafel('tor', 0.08, H, f); for (const t of [0.03, l - 0.03]) kasten(bau, P, t - 0.045, t + 0.045, -0.045, 0.045, liegt ? 0 : -0.3, H + 0.12, 'fuss', f.map(v => v * 0.7)); kasten(bau, P, 0, l, -0.03, 0.03, H, H + 0.05, 'fuss', f.map(v => v * 0.7));
  } else if (beton) {
    const g = zufall(k * 7 + 2), n = g < 0.05 ? 'graf0' : g < 0.1 ? 'graf1' : 'beton', w = [0.92, 0.9, 0.84], d = 0.07;
    bau.viereck([P(0, d, -0.25), P(l, d, -0.25), P(l, d, H), P(0, d, H)], uv(n, 0, 1), [w, w, w, w]); bau.viereck([P(l, -d, -0.25), P(0, -d, -0.25), P(0, -d, H), P(l, -d, H)], uv('beton', 0, 1), [w, w, w, w]);
    bau.viereck([P(0, d, H), P(l, d, H), P(l, -d, H), P(0, -d, H)], uv('fuss', 0, 1), [w, w, w, w]); for (const t of [0, l]) bau.viereck([P(t, -d, -0.25), P(t, d, -0.25), P(t, d, H), P(t, -d, H)], uv('fuss', 0, 1), [w, w, w, w].map(c => c.map(v => v * 0.8)));
    kasten(bau, P, -0.17, 0.17, -0.24, 0.24, -0.1, 0.42, 'fuss', [0.75, 0.73, 0.68]);   // Köcherfuß
    if (!liegt && zufall(Math.floor(s.x0 / 40) + Math.floor(s.z0 / 40) * 31) < 0.45) { for (const t of [0, l]) kasten(bau, P, t - 0.02, t + 0.02, -0.02, 0.02, H, H + 0.42, 'fuss', [0.3, 0.26, 0.22]); tafel('draht', H + 0.04, H + 0.42, [0.8, 0.8, 0.78]); }
  } else if (s.sub === ZK.WELLE) { tafel('welle', 0.02, H, WELLENTON[s.ton ?? 0]); kasten(bau, P, -0.03, 0.03, -0.03, 0.03, liegt ? 0 : -0.25, H + 0.05, 'fuss', WELLENTON[s.ton ?? 0]); }
  else { tafel('stab', 0.02, H, STABTON[s.ton ?? 0]); kasten(bau, P, -0.03, 0.03, -0.03, 0.03, liegt ? 0 : -0.25, H + 0.06, 'fuss', STABTON[s.ton ?? 0]); }
}
// 25.12. aufgesprengtes Stück (client/zaunloch.mjs): Beton mit Bruchkante, herausstehenden Bewehrungseisen und Brocken; Blech und Tore aufgerissen und nach außen gebogen; niedrige Metallzäune mit losen Stäben
export function lochKrim(bau, s, k, y0, y1, boden, offen) {
  const l = Math.hypot(s.dx, s.dz) || 1, ux = s.dx / l, uz = s.dz / l, H = s.h, beton = s.sub === ZK.BETON, blech = s.sub === ZK.BLECH || s.sub === ZK.TOR, seite = zz(k, 4) < 0.5 ? 1 : -1;
  const auf = t => (beton ? 0 : seite * 0.3 * Math.sin(Math.min(t, l - t) / l * Math.PI)), P = (t, q, h) => { const b = q + auf(t) * Math.max(0, Math.min(1, h / H)); return [s.x0 + ux * t - uz * b, y0 + (y1 - y0) * t / l + h, s.z0 + uz * t + ux * b]; };
  const g = zufall(k * 7 + 2), n = beton ? (g < 0.05 ? 'graf0' : g < 0.1 ? 'graf1' : 'beton') : s.sub === ZK.TOR ? 'tor' : s.sub === ZK.WELLE ? 'welle' : s.sub === ZK.STAB ? 'stab' : s.ton ? 'blech' : 'asbest';
  const f = beton ? [0.92, 0.9, 0.84] : blech ? TON[s.ton ?? (s.sub === ZK.TOR ? 1 : 0)] ?? TON[0] : s.sub === ZK.WELLE ? WELLENTON[s.ton ?? 0] : STABTON[s.ton ?? 0], fuss = uv('fuss', 0, 1), bild = z => (t, h) => [U(z, Math.max(0, Math.min(1, t / l))), V(z, Math.max(0, Math.min(1, h / H)))];
  const S = saum(l, H, k, { breite: beton ? 0.13 : 0.1, sohle: beton ? [0.05, 0.24] : [0.02, 0.12], offen, rest: 0.4 });
  if (beton) {
    const d = 0.07, kern = [0.98, 0.95, 0.88], eisen = [0.34, 0.24, 0.18]; spalten(bau, P, S, bild(n), { quer: [d], unten: -0.25, licht: f }); spalten(bau, P, S, bild('beton'), { quer: [-d], unten: -0.25, licht: f.map(v => v * 0.95) });
    for (const c of S) bau.viereck([P(c.t0, d, c.a), P(c.t1, d, c.b), P(c.t1, -d, c.b), P(c.t0, -d, c.a)], fuss, Array(4).fill(kern.map(v => v * (0.85 + 0.25 * zz(k, 300 + c.t0 * 10)))));   // frischer Bruch, heller als die Fläche
    for (const t of [0, l]) { const h = t ? S[S.length - 1].b : S[0].a; bau.viereck([P(t, -d, -0.25), P(t, d, -0.25), P(t, d, h), P(t, -d, h)], fuss, Array(4).fill(f.map(v => v * 0.8))); }
    kasten(bau, P, -0.17, 0.17, -0.24, 0.24, -0.1, 0.42, 'fuss', [0.75, 0.73, 0.68]);   // Köcherfuß bleibt
    for (const e of [0, 1]) if (!offen[e]) for (let i = 0; i < 5; i++) {   // Bewehrung: aus der Bruchkante, einmal geknickt
      const h = H * (0.24 + 0.15 * i) + 0.1 * zz(k, 310 + i + e * 9), c = (e ? [...S].reverse() : S).find(q => (e ? q.b >= h && q.a < h : q.a >= h && q.b < h)); if (!c) continue; const f0 = e ? (c.b - h) / (c.b - c.a) : (c.a - h) / (c.a - c.b), v = e ? -1 : 1, t = (e ? c.t1 : c.t0) + v * f0 * (c.t1 - c.t0) - v * 0.03, a = 0.06 + 0.08 * zz(k, 330 + i + e * 9), q = (zz(k, 350 + i + e * 9) - 0.5) * 0.5, m = P(t + v * a, q * 0.3, h - 0.03), z = P(t + v * (a + 0.08), q, h + (zz(k, 370 + i) - 0.7) * 0.3);
      rute(bau, P(t, 0, h), m, 0.007, fuss, eisen); rute(bau, m, z, 0.007, fuss, eisen);
    }
    for (const [x, z, i] of streuen(s, k, 13, 1.5)) { const g2 = 0.08 + 0.3 * zz(i, 80) ** 2; trumm(bau, boden, x, z, [g2 * 1.4, g2 * 0.55, g2], i, zz(i, 81) < 0.4 ? uv('beton', 0.1, 0.3, 0.3, 0.5) : fuss, kern.map(v => v * (0.75 + 0.3 * zz(i, 82))), 0.5); }
    return;
  }
  spalten(bau, P, S, bild(n), { unten: 0.02, licht: f.map(v => v * (0.8 + 0.2 * zz(k, 1))) });
  const rahmen = blech ? [0.42, 0.36, 0.3] : f; kasten(bau, P, -0.04, 0.04, -0.08, 0.02, -0.3, offen[0] ? H * 0.4 : H + 0.05, 'fuss', rahmen); if (s.sub === ZK.TOR) kasten(bau, P, l - 0.04, l + 0.04, -0.05, 0.05, -0.3, H + 0.1, 'fuss', f.map(v => v * 0.7));
  if (blech) for (const e of [0, 1]) if (!offen[e]) for (const h of [0.35, H - 0.35]) rute(bau, P(e ? l : 0, -0.05, h), P(e ? l - 0.35 - 0.3 * zz(k, 40 + h) : 0.35 + 0.3 * zz(k, 41 + h), -0.05 - 0.15 * zz(k, 42 + h), h - 0.15 * zz(k, 43 + h)), 0.025, fuss, [0.4, 0.32, 0.25]);   // Riegel abgerissen
  for (const [x, z, i] of streuen(s, k, blech ? 5 : 3, 1.6)) {   // Fetzen am Boden
    if (blech) trumm(bau, boden, x, z, [0.3 + 0.45 * zz(i, 80), 0.03 + 0.07 * zz(i, 81), 0.25 + 0.35 * zz(i, 82)], i, uv(n, 0.1 + 0.4 * zz(i, 83), 0.4 + 0.5 * zz(i, 84), 0.1, 0.6), f.map(v => v * (0.65 + 0.4 * zz(i, 85))), 0.35);
    else { const w = zz(i, 86) * 6.283, r = 0.3, a = [x - Math.cos(w) * r, 0, z - Math.sin(w) * r], b = [x + Math.cos(w) * r, 0, z + Math.sin(w) * r]; a[1] = boden(a[0], a[2]) + 0.02; b[1] = boden(b[0], b[2]) + 0.03; rute(bau, a, b, 0.014, fuss, f); }
  }
}

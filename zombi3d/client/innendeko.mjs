// Aussehen der Innenräume je Hauszustand (P7): prozedurale Texturen (Atlas der Spuren, Tapeten, Schachbrett), Spuren eines Hauses als eine gemeinsame Geometrie
// (ein Zeichenaufruf je Haus), Bretter vor Fenstern, Putz der weißen Räume und die Bilder an den Wänden (0.35.0, ebenfalls eine Geometrie je Haus). Wo was liegt,
// bestimmen gemeinsam/innendeko.mjs und gemeinsam/innenbilder.mjs (fester Zufall je Haus).
import * as THREE from 'three';
import { Puffer } from './innengeometrie.mjs';
import { SPUR } from '../gemeinsam/innendeko.mjs';
import { GEMAELDE, ATLAS } from '../gemeinsam/gemaelde.mjs';
import { BILD_TIEFE } from '../gemeinsam/innenbilder.mjs';
import { mulberry32 } from '../gemeinsam/zufall.mjs';

const textur = (c, wiederholen = true) => { const t = new THREE.CanvasTexture(c); if (wiederholen) t.wrapS = t.wrapT = THREE.RepeatWrapping; t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4; return t; };
const leinwand = (b, h = b) => { const c = document.createElement('canvas'); c.width = b; c.height = h; return [c, c.getContext('2d')]; };

// Tapeten (hell, die Farbe kommt je Raum aus den Ecken) und Schachbrettfliesen
export function musterTextur(art) {
  const [c, g] = leinwand(256), r = mulberry32(art.length * 31);
  if (art === 'schach') {
    for (let i = 0; i < 8; i++) for (let j = 0; j < 8; j++) { g.fillStyle = (i + j) % 2 ? '#4a4a48' : '#e6e3da'; g.fillRect(i * 32, j * 32, 32, 32); }
    g.strokeStyle = 'rgba(90,85,75,0.7)'; g.lineWidth = 1.5; for (let i = 0; i <= 8; i++) { g.beginPath(); g.moveTo(i * 32, 0); g.lineTo(i * 32, 256); g.moveTo(0, i * 32); g.lineTo(256, i * 32); g.stroke(); }
  } else {
    g.fillStyle = '#d9d6cd'; g.fillRect(0, 0, 256, 256);
    if (art === 'streifen') for (let x = 0; x < 256; x += 32) { g.fillStyle = '#bcb8ac'; g.fillRect(x, 0, 12, 256); g.fillStyle = '#a9a496'; g.fillRect(x + 17, 0, 2, 256); }
    else { g.strokeStyle = '#aaa597'; g.lineWidth = 2; for (let i = -8; i < 16; i++) { g.beginPath(); g.moveTo(i * 32, 0); g.lineTo(i * 32 + 256, 256); g.moveTo(i * 32, 0); g.lineTo(i * 32 - 256, 256); g.stroke(); } g.fillStyle = '#9d9788'; for (let i = 0; i < 8; i++) for (let j = 0; j < 8; j++) { g.beginPath(); g.arc(i * 32 + 16, j * 32, 3, 0, 7); g.fill(); } }
    for (let n = 0; n < 900; n++) { g.fillStyle = `rgba(70,60,45,${0.03 + r() * 0.07})`; g.fillRect(r() * 256, r() * 256, 1 + r() * 3, 1 + r() * 3); }
  }
  return textur(c);
}

// Glatter weißer Putz (0.35.0): neutral (Rot = Grün = Blau), nur eine feine Körnung
export function putzWeissTextur() {
  const [c, g] = leinwand(256), r = mulberry32(2035);
  g.fillStyle = 'rgb(236,236,236)'; g.fillRect(0, 0, 256, 256);
  for (let n = 0; n < 2600; n++) { const v = r() < 0.5 ? 255 : 205; g.fillStyle = `rgba(${v},${v},${v},${0.12 + r() * 0.2})`; g.fillRect(r() * 256, r() * 256, 1 + r() * 2.5, 1 + r() * 2.5); }
  return textur(c);
}

// Alle Bilder eines Hauses (Liste aus wandBilder) als eine Geometrie: Vorderseite = Ausschnitt des Atlas (mit Rahmen), vier schmale Kanten in der Rahmenfarbe
export function gemaeldeGeometrie(liste, ton = 1) {
  const P = new Puffer();
  for (const s of liste) {
    const a = GEMAELDE[s.m], u = px => px / ATLAS, v = py => 1 - py / ATLAS;   // Textur mit flipY: v = 0 unten
    const rechts = [s.nz, 0, -s.nx], n = [s.nx, 0, s.nz];   // rechts aus Sicht des Betrachters vor der Wand
    const p = (i, j, t) => [s.x + rechts[0] * i * s.b / 2 + s.nx * t, s.y + j * s.h / 2, s.z + rechts[2] * i * s.b / 2 + s.nz * t];
    const T = BILD_TIEFE, t0 = 0.004;
    P.f = () => [ton, ton, ton];
    P.quad(p(-1, -1, T), p(1, -1, T), p(1, 1, T), p(-1, 1, T), n, [u(a.x + 0.5), v(a.y + a.h - 0.5)], [u(a.x + a.w - 0.5), v(a.y + a.h - 0.5)], [u(a.x + a.w - 0.5), v(a.y + 0.5)], [u(a.x + 0.5), v(a.y + 0.5)]);
    const r = [u(a.x + 1), v(a.y + 1)], kante = (q, nn) => P.quad(q[0], q[1], q[2], q[3], nn, r, r, r, r);
    kante([p(-1, 1, T), p(1, 1, T), p(1, 1, t0), p(-1, 1, t0)], [0, 1, 0]);
    kante([p(-1, -1, t0), p(1, -1, t0), p(1, -1, T), p(-1, -1, T)], [0, -1, 0]);
    kante([p(-1, -1, t0), p(-1, -1, T), p(-1, 1, T), p(-1, 1, t0)], rechts.map(c => -c));
    kante([p(1, -1, T), p(1, -1, t0), p(1, 1, t0), p(1, 1, T)], rechts);
  }
  return P.geo();
}

// Atlas der Spuren: 4 × 4 Felder zu 128 px (Reihenfolge SPUR), durchsichtiger Rand
export function spurAtlas() {
  const F = 128, [c, g] = leinwand(F * 4), r = mulberry32(4711), z = (a, b) => a + r() * (b - a);
  const fleck = (x, y, rad, farbe, alpha) => { const v = g.createRadialGradient(x, y, 0, x, y, rad); v.addColorStop(0, `rgba(${farbe},${alpha})`); v.addColorStop(0.6, `rgba(${farbe},${alpha * 0.6})`); v.addColorStop(1, `rgba(${farbe},0)`); g.fillStyle = v; g.beginPath(); g.arc(x, y, rad, 0, 7); g.fill(); };
  const zacken = (x, y, rad, n, streu, farbe) => { g.fillStyle = farbe; g.beginPath(); for (let i = 0; i < n; i++) { const w = i / n * Math.PI * 2, d = rad * (1 + (r() - 0.5) * streu); g[i ? 'lineTo' : 'moveTo'](x + Math.cos(w) * d, y + Math.sin(w) * d); } g.closePath(); g.fill(); };
  const feld = (name, maler) => { const i = SPUR[name]; g.save(); g.translate((i % 4) * F, Math.floor(i / 4) * F); g.beginPath(); g.rect(2, 2, F - 4, F - 4); g.clip(); maler(); g.restore(); };
  feld('schmutz', () => { for (let n = 0; n < 26; n++) fleck(z(30, 98), z(30, 98), z(8, 28), '58,44,28', z(0.18, 0.42)); for (let n = 0; n < 140; n++) { g.fillStyle = `rgba(40,30,18,${z(0.2, 0.6)})`; g.fillRect(z(14, 114), z(14, 114), z(1, 3), z(1, 3)); } });
  feld('russ', () => { for (let n = 0; n < 20; n++) fleck(z(36, 92), z(36, 92), z(14, 34), '8,6,5', z(0.35, 0.65)); });
  feld('brandloch', () => { fleck(64, 64, 60, '25,12,4', 0.75); zacken(64, 64, 38, 22, 0.55, '#4a2208'); zacken(64, 64, 29, 20, 0.5, '#170b05'); zacken(64, 64, 20, 16, 0.6, '#020101'); for (let n = 0; n < 22; n++) { const w = z(0, 7), d = z(22, 36); g.fillStyle = `rgba(${200 + r() * 55 | 0},${70 + r() * 60 | 0},10,${z(0.35, 0.85)})`; g.fillRect(64 + Math.cos(w) * d, 64 + Math.sin(w) * d, z(1, 3), z(1, 3)); } });
  feld('blut', () => { zacken(60, 62, 22, 18, 0.7, 'rgba(92,6,4,0.85)'); for (let n = 0; n < 40; n++) { const w = z(0, 7), d = z(16, 56); g.fillStyle = `rgba(${70 + r() * 50 | 0},4,3,${z(0.5, 0.9)})`; g.beginPath(); g.arc(62 + Math.cos(w) * d, 62 + Math.sin(w) * d, z(0.8, 5) * (1 - d / 80), 0, 7); g.fill(); } });
  feld('schleif', () => { for (let n = 0; n < 60; n++) { const y = z(46, 82), x = z(4, 40); g.strokeStyle = `rgba(88,8,5,${z(0.15, 0.55)})`; g.lineWidth = z(1, 6); g.beginPath(); g.moveTo(x, y); g.quadraticCurveTo(64, y + z(-8, 8), z(80, 124), y + z(-6, 6)); g.stroke(); } fleck(28, 64, 24, '80,5,4', 0.8); });
  feld('papier', () => { for (let n = 0; n < 7; n++) { g.save(); g.translate(z(28, 100), z(28, 100)); g.rotate(z(0, 7)); const w = z(18, 30), h = w * 1.35; g.fillStyle = `rgb(${200 + r() * 40 | 0},${195 + r() * 35 | 0},${170 + r() * 35 | 0})`; g.fillRect(-w / 2, -h / 2, w, h); g.fillStyle = 'rgba(40,40,50,0.55)'; for (let y = -h / 2 + 4; y < h / 2 - 3; y += 4) g.fillRect(-w / 2 + 3, y, z(w * 0.35, w - 6), 1.3); g.restore(); } });
  feld('truemmer', () => { for (let n = 0; n < 34; n++) { const x = z(20, 108), y = z(20, 108), s = z(2, 11); g.save(); g.translate(x, y); g.rotate(z(0, 7)); g.fillStyle = 'rgba(0,0,0,0.35)'; g.fillRect(-s / 2 + 2, -s / 3 + 2, s * 1.4, s * 0.6); const t = r(); g.fillStyle = t < 0.4 ? '#6d4b2e' : t < 0.75 ? '#8d8b84' : '#b9b3a5'; if (t < 0.4) g.fillRect(-s, -s / 6, s * 2.2, s / 2.5); else zacken(0, 0, s * 0.6, 5, 0.6, g.fillStyle); g.restore(); } });
  const ast = (x, y, w, l, dick) => { if (l < 6 || dick < 0.4) return; const nx = x + Math.cos(w) * l, ny = y + Math.sin(w) * l; g.lineWidth = dick; g.beginPath(); g.moveTo(x, y); g.lineTo(nx, ny); g.stroke(); ast(nx, ny, w + z(-0.6, 0.6), l * z(0.7, 0.9), dick * 0.8); if (r() < 0.45) ast(nx, ny, w + (r() < 0.5 ? 1 : -1) * z(0.6, 1.2), l * 0.6, dick * 0.6); };
  feld('riss', () => { g.strokeStyle = 'rgba(25,20,15,0.85)'; ast(18, z(40, 90), z(-0.4, 0.4), 22, 3); });
  feld('wasser', () => { for (let n = 0; n < 5; n++) { const x = z(44, 84), y = z(40, 80), rad = z(16, 34); fleck(x, y, rad, '150,112,52', 0.28); g.strokeStyle = 'rgba(120,85,35,0.45)'; g.lineWidth = 1.6; g.beginPath(); g.arc(x, y, rad * 0.72, 0, 7); g.stroke(); } });
  feld('glas', () => { for (let n = 0; n < 40; n++) { const x = z(20, 108), y = z(20, 108), s = z(3, 10); g.fillStyle = `rgba(205,232,240,${z(0.35, 0.8)})`; g.beginPath(); g.moveTo(x, y); g.lineTo(x + z(-s, s), y + s); g.lineTo(x + s, y + z(-s, s)); g.closePath(); g.fill(); g.strokeStyle = 'rgba(255,255,255,0.8)'; g.lineWidth = 0.7; g.stroke(); } });
  feld('kratzer', () => { for (let s = 0; s < 4; s++) { const x = 30 + s * 18; g.strokeStyle = 'rgba(55,40,28,0.75)'; g.lineWidth = z(1.5, 3.5); g.beginPath(); g.moveTo(x, z(12, 30)); g.quadraticCurveTo(x + z(0, 20), 64, x + z(8, 24), z(88, 118)); g.stroke(); } });
  feld('russwand', () => { for (let n = 0; n < 34; n++) { const t = r(); fleck(64 + (r() - 0.5) * (24 + t * 80), 112 - t * 90, 10 + t * 22, '6,5,4', 0.55 * (1 - t * 0.5)); } });
  feld('schimmel', () => { for (let n = 0; n < 220; n++) { const w = z(0, 7), d = Math.abs(r() + r() - 1) * 56; fleck(64 + Math.cos(w) * d, 64 + Math.sin(w) * d, z(1.5, 6), r() < 0.5 ? '36,52,30' : '28,30,24', z(0.35, 0.8)); } });
  feld('hand', () => { g.fillStyle = 'rgba(96,8,5,0.82)'; g.beginPath(); g.ellipse(64, 76, 20, 24, 0, 0, 7); g.fill(); for (let i = 0; i < 5; i++) { const w = -2.5 + i * 0.48, l = i === 0 ? 22 : 36; g.save(); g.translate(64 + Math.cos(w) * 22, 70 + Math.sin(w) * 22); g.rotate(w); g.beginPath(); g.ellipse(l / 2, 0, l / 2, 5.5, 0, 0, 7); g.fill(); g.restore(); } for (let n = 0; n < 4; n++) { g.fillRect(z(48, 78), z(86, 96), z(1.5, 3.5), z(10, 28)); } });
  feld('diele', () => { g.fillStyle = 'rgba(20,12,6,0.85)'; g.fillRect(10, 40, 108, 48); for (let i = 0; i < 2; i++) { g.fillStyle = i ? '#8a6038' : '#9a7044'; g.fillRect(14 + i * 2, 44 + i * 21, 100 - i * 3, 18); g.fillStyle = '#2a1b0e'; for (const x of [20 + i * 2, 106 - i]) { g.beginPath(); g.arc(x, 53 + i * 21, 2.4, 0, 7); g.fill(); } } });
  feld('bogen', () => { for (let n = 0; n < 5; n++) { g.strokeStyle = `rgba(235,225,200,${z(0.4, 0.75)})`; g.lineWidth = z(1, 2.5); g.beginPath(); g.arc(12, 12, 50 + n * 11 + z(-3, 3), 0.2, 1.35); g.stroke(); } });
  const t = textur(c, false); t.anisotropy = 8; return t;
}

// Alle Spuren eines Hauses (beide Geschosse) als eine Geometrie
export function spurGeometrie(liste) {
  const P = new Puffer(), e = 1 / 128 / 4;
  for (const s of liste) {
    const u0 = (s.t % 4) / 4 + e * 2, u1 = (s.t % 4 + 1) / 4 - e * 2, v1 = 1 - Math.floor(s.t / 4) / 4 - e * 2, v0 = 1 - (Math.floor(s.t / 4) + 1) / 4 + e * 2;
    const uv = [[u0, v0], [u1, v0], [u1, v1], [u0, v1]];
    let r, o, n;
    if (s.nx === undefined) { const c = Math.cos(s.dreh), q = Math.sin(s.dreh); r = [c, 0, -q]; o = [-q, 0, -c]; n = [0, 1, 0]; }
    else { r = [s.nz, 0, -s.nx]; o = [0, 1, 0]; n = [s.nx, 0, s.nz]; }
    const p = (a, b) => [s.x + r[0] * a * s.b / 2 + o[0] * b * s.h / 2, s.y + o[1] * b * s.h / 2, s.z + r[2] * a * s.b / 2 + o[2] * b * s.h / 2];
    P.quad(p(-1, -1), p(1, -1), p(1, 1), p(-1, 1), n, uv[0], uv[1], uv[2], uv[3]);
  }
  return P.geo();
}

// Bretter quer vor den Fenstern (liste aus fensterBretter): flache Quader, leicht schräg
export function bretterGeometrie(liste) {
  const P = new Puffer();
  liste.forEach((b, i) => {
    const c = Math.cos(b.neig), s = Math.sin(b.neig), a = [b.nz * c, s, -b.nx * c], o = [-b.nz * s, c, b.nx * s], n = [b.nx, 0, b.nz], hl = b.b / 2, hh = 0.07, hd = 0.018, dunkel = 0.45 + (i % 5) * 0.07;
    P.f = () => [dunkel, dunkel * 0.92, dunkel * 0.82];
    const p = (u, v, w) => [0, 1, 2].map(k => [b.x, b.y, b.z][k] + a[k] * u * hl + o[k] * v * hh + n[k] * w * hd), uv = [[0, 0], [b.b * 0.5, 0], [b.b * 0.5, 0.1], [0, 0.1]];
    const q = (v, nn) => P.quad(v[0], v[1], v[2], v[3], nn, uv[0], uv[1], uv[2], uv[3]);
    q([p(-1, -1, 1), p(1, -1, 1), p(1, 1, 1), p(-1, 1, 1)], n);
    q([p(-1, 1, 1), p(1, 1, 1), p(1, 1, -1), p(-1, 1, -1)], o);
    q([p(-1, -1, -1), p(1, -1, -1), p(1, -1, 1), p(-1, -1, 1)], o.map(v => -v));
    q([p(-1, -1, -1), p(-1, -1, 1), p(-1, 1, 1), p(-1, 1, -1)], a.map(v => -v));
    q([p(1, -1, 1), p(1, -1, -1), p(1, 1, -1), p(1, 1, 1)], a);
  });
  return P.geo();
}

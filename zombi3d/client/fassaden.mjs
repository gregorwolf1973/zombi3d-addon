// 16.12. Fassaden (gemeinsam/fassaden.mjs): Balkone, Gesimse, Brüstungsfelder, Rollläden und Eingänge der Wohnblocks; Torrahmen, Rammschutz, Fensterbänder, Schilder und Kleinteile der Hallen.
// Je Hauskachel zwei Netze mit einem gemeinsamen Bildblatt: „fern“ (was man von weitem sieht) und „nah“ (wird wie Fensterrahmen nur in der Nähe gezeigt).
import { ws, weltSprache } from '../gemeinsam/weltschrift.mjs';
import * as THREE from 'three';
import { fassadenZiele, waendeLesen, oeffnungenZuordnen, haustuerVon, blockPlan, hallenPlan, hausPlan, BALKON, FIRMEN, SOCKEL, ROHR } from '../gemeinsam/fassaden.mjs';
import { imRing } from '../gemeinsam/orte.mjs';
import { Raster } from '../gemeinsam/raster.mjs';
import { eingaenge } from '../gemeinsam/eingang.mjs';
import { fensterU } from './nachtlicht.mjs';
import { SPAREN } from './sparen.mjs';

// [x, y, w, h] je Zelle im Bildblatt 1024 × 512
const Z = { putz: [0, 0, 128, 128], lamellen: [128, 0, 128, 128], stab: [256, 0, 128, 128], glas: [384, 0, 128, 128], warn: [512, 0, 64, 128], gitter: [576, 0, 96, 64], lampe: [576, 64, 64, 64], kasten: [672, 0, 128, 128], band: [800, 0, 128, 128], tuer: [928, 0, 96, 192],
  ...Object.fromEntries(FIRMEN.map((_, i) => ['s' + i, [(i % 2) * 400, 128 + Math.floor(i / 2) * 64, 396, 64]])), ...Object.fromEntries([1, 2, 3, 4, 5, 6, 7, 8].map((n, i) => ['n' + n, [(i % 8) * 64, 400, 64, 64]])), blech: [512, 400, 64, 64],
  stein: [576, 400, 256, 112], rauh: [832, 400, 192, 112], brief: [320, 464, 48, 48], klingel: [368, 464, 32, 48], ...Object.fromEntries([...'0123456789'].map((n, i) => ['z' + n, [i * 32, 464, 32, 48]])) };
// 25.12. Kertsch (gemeinsam/krimhaus.mjs krimBalkon): Verglasung, Wellblech, Bretter, Wäscheleine, Schüssel, Klimaanlage – in freien Ecken des Blatts
Object.assign(Z, { vergl: [800, 128, 124, 128], welle: [800, 256, 124, 64], bretter: [800, 320, 124, 78], waesche: [928, 194, 96, 92], schuessel: [928, 288, 64, 62], klima: [928, 352, 96, 46] });
const KRIM = () => weltSprache() === 'ru';
const BW = 1024, BH = 512;
function bildblatt() {
  const c = document.createElement('canvas'), e = document.createElement('canvas'); for (const q of [c, e]) { q.width = BW; q.height = BH; }
  const g = c.getContext('2d'), l = e.getContext('2d'); l.fillStyle = '#000'; l.fillRect(0, 0, BW, BH);
  let s = 11; const r = () => (s = (s * 16807) % 2147483647) / 2147483647, bei = (n, f) => { const [x, y, w, h] = Z[n]; g.save(); g.translate(x, y); g.beginPath(); g.rect(0, 0, w, h); g.clip(); f(w, h); g.restore(); };
  const korn = (w, h, n, a) => { for (let i = 0; i < n; i++) { g.fillStyle = `rgba(${r() < 0.5 ? '0,0,0' : '255,255,255'},${a * r()})`; const d = 1 + r() * 2.5; g.fillRect(r() * w, r() * h, d, d); } };
  bei('putz', (w, h) => { g.fillStyle = '#e6e6e6'; g.fillRect(0, 0, w, h); korn(w, h, 1800, 0.12); });
  bei('blech', (w, h) => { g.fillStyle = '#f0f0f0'; g.fillRect(0, 0, w, h); korn(w, h, 60, 0.06); });
  bei('lamellen', (w, h) => { for (let y = 0; y < h; y += 6.4) { const v = g.createLinearGradient(0, y, 0, y + 6.4); v.addColorStop(0, '#f6f6f6'); v.addColorStop(0.7, '#d2d2d2'); v.addColorStop(0.86, '#8c8c8c'); v.addColorStop(1, '#6c6c6c'); g.fillStyle = v; g.fillRect(0, y, w, 6.5); } });
  bei('stab', (w, h) => { g.clearRect(0, 0, w, h); for (let x = 0; x < w; x += 16) { const v = g.createLinearGradient(x + 4, 0, x + 11, 0); v.addColorStop(0, '#8a8d90'); v.addColorStop(0.4, '#d8dadc'); v.addColorStop(1, '#6a6d70'); g.fillStyle = v; g.fillRect(x + 4, 0, 7, h); } g.fillStyle = '#b4b7ba'; g.fillRect(0, 0, w, 7); g.fillRect(0, h - 9, w, 7); });
  bei('glas', (w, h) => { const v = g.createLinearGradient(0, 0, w, h); v.addColorStop(0, '#dfe8ea'); v.addColorStop(0.5, '#c3d0d3'); v.addColorStop(1, '#d6e0e2'); g.fillStyle = v; g.fillRect(0, 0, w, h); g.fillStyle = 'rgba(255,255,255,0.3)'; for (let x = 0; x < w; x += 8) g.fillRect(x, 0, 3, h); g.fillStyle = '#85898c'; g.fillRect(0, 0, 4, h); g.fillRect(w - 4, 0, 4, h); });
  bei('warn', (w, h) => { g.fillStyle = '#e8b81c'; g.fillRect(0, 0, w, h); g.fillStyle = '#1c1c1c'; for (let y = -w; y < h + w; y += 43) { g.beginPath(); g.moveTo(0, y + w * 0.6); g.lineTo(w, y); g.lineTo(w, y + 21); g.lineTo(0, y + w * 0.6 + 21); g.fill(); } g.fillStyle = 'rgba(60,50,40,0.35)'; for (let i = 0; i < 26; i++) g.fillRect(r() * w, h * 0.35 + r() * h * 0.65, 2 + r() * 12, 1 + r() * 4); });
  bei('gitter', (w, h) => { g.fillStyle = '#9a9ea2'; g.fillRect(0, 0, w, h); g.fillStyle = '#181a1c'; g.fillRect(6, 6, w - 12, h - 12); for (let y = 8; y < h - 8; y += 7) { g.fillStyle = '#b9bdc0'; g.fillRect(6, y, w - 12, 3); g.fillStyle = '#6d7174'; g.fillRect(6, y + 3, w - 12, 1.5); } });
  bei('lampe', (w, h) => { g.fillStyle = '#34373a'; g.fillRect(0, 0, w, h); g.fillStyle = '#f1ead2'; g.fillRect(9, 9, w - 18, h - 18); g.fillStyle = 'rgba(0,0,0,0.18)'; for (let x = 16; x < w - 9; x += 9) g.fillRect(x, 9, 1.5, h - 18); });
  { const [x, y, w, h] = Z.lampe; l.fillStyle = '#ffe2ac'; l.fillRect(x + 9, y + 9, w - 18, h - 18); }
  bei('kasten', (w, h) => { g.fillStyle = '#c6c9cb'; g.fillRect(0, 0, w, h); for (let i = 0; i < 8; i++) { const x = 5 + (i % 4) * 30, y = 6 + Math.floor(i / 4) * 60; g.fillStyle = '#eceeef'; g.fillRect(x, y, 28, 55); g.strokeStyle = '#7c8084'; g.lineWidth = 2; g.strokeRect(x, y, 28, 55); g.fillStyle = '#2b2d30'; g.fillRect(x + 4, y + 8, 20, 4); g.fillStyle = '#fafafa'; g.fillRect(x + 6, y + 17, 16, 6); g.fillStyle = '#55595d'; g.beginPath(); g.arc(x + 14, y + 42, 2.5, 0, 7); g.fill(); } });
  bei('band', (w, h) => { const v = g.createLinearGradient(0, 0, w * 0.4, h); v.addColorStop(0, '#5f7180'); v.addColorStop(0.45, '#3a4752'); v.addColorStop(1, '#222b33'); g.fillStyle = v; g.fillRect(0, 0, w, h); g.fillStyle = 'rgba(255,255,255,0.12)'; g.beginPath(); g.moveTo(w * 0.2, 0); g.lineTo(w * 0.45, 0); g.lineTo(w * 0.15, h); g.lineTo(0, h); g.lineTo(0, h * 0.7); g.fill(); g.strokeStyle = '#d6d8d8'; g.lineWidth = 9; g.strokeRect(0, 0, w, h); });
  bei('tuer', (w, h) => { g.fillStyle = '#eeeeec'; g.fillRect(0, 0, w, h); const v = g.createLinearGradient(0, 0, w, h); v.addColorStop(0, '#5c6d7b'); v.addColorStop(1, '#1e262d'); g.fillStyle = v; g.fillRect(9, 9, w - 18, h - 18); });
  FIRMEN.map(ws).forEach((t, i) => bei('s' + i, (w, h) => { g.fillStyle = '#f4f4f1'; g.fillRect(0, 0, w, h); let p = 46; do g.font = `800 ${p}px system-ui, "Segoe UI", Roboto, Arial, sans-serif`; while (g.measureText(t).width > w - 60 && --p > 20); g.fillStyle = '#24282c'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(t, w / 2 + 16, h / 2 + 2); g.fillStyle = '#c23a2a'; g.fillRect(8, 10, 24, h - 20); korn(w, h, 120, 0.06); }));
  for (let n = 1; n <= 8; n++) bei('n' + n, (w, h) => { g.fillStyle = '#f2f2ee'; g.fillRect(0, 0, w, h); g.fillStyle = '#202326'; g.font = '800 50px system-ui, Arial, sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(String(n), w / 2, h / 2 + 3); });
  // Wohnhäuser: Bruchsteinsockel (2,0 × 0,75 m), rauer Putzsockel, Briefkasten, Klingel, Ziffern des Hausnummernschilds
  bei('stein', (w, h) => { g.fillStyle = '#8b867c'; g.fillRect(0, 0, w, h); for (let y = 0, k = 0; y < h; k++) { const hh = 22 + r() * 12; for (let x = -r() * 30; x < w;) { const b = 26 + r() * 34, t = 150 + r() * 80; g.fillStyle = `rgb(${t},${t * 0.97},${t * 0.91})`; g.beginPath(); g.roundRect(x + 1.5, y + 1.5, b - 3, hh - 3, 5); g.fill(); g.fillStyle = 'rgba(255,255,255,0.16)'; g.fillRect(x + 4, y + 3, b - 9, 2.5); g.fillStyle = 'rgba(0,0,0,0.2)'; g.fillRect(x + 4, y + hh - 5, b - 8, 2.5); x += b; } y += hh; } korn(w, h, 1600, 0.16); });
  bei('rauh', (w, h) => { g.fillStyle = '#dcdcdc'; g.fillRect(0, 0, w, h); for (let i = 0; i < 2600; i++) { const x = r() * w, y = r() * h, d = 1 + r() * 2.2; g.fillStyle = `rgba(0,0,0,${0.22 * r()})`; g.fillRect(x, y + 1, d, d); g.fillStyle = `rgba(255,255,255,${0.35 * r()})`; g.fillRect(x, y, d, d * 0.6); } const v = g.createLinearGradient(0, 0, 0, h); v.addColorStop(0.3, 'rgba(60,50,38,0)'); v.addColorStop(1, 'rgba(60,50,38,0.4)'); g.fillStyle = v; g.fillRect(0, 0, w, h); });
  bei('brief', (w, h) => { g.fillStyle = '#eeeeee'; g.fillRect(0, 0, w, h); g.fillStyle = '#bcbcbc'; g.fillRect(0, 13, w, 2); g.fillStyle = '#1c1d1f'; g.fillRect(7, 6, w - 14, 4); g.fillStyle = '#fafafa'; g.fillRect(13, 20, w - 26, 7); g.fillStyle = '#4a4d50'; g.beginPath(); g.arc(w / 2, 36, 2.6, 0, 7); g.fill(); g.strokeStyle = 'rgba(0,0,0,0.4)'; g.lineWidth = 2; g.strokeRect(1, 1, w - 2, h - 2); });
  bei('klingel', (w, h) => { g.fillStyle = '#c9ccce'; g.fillRect(0, 0, w, h); g.fillStyle = '#f6f6f2'; g.fillRect(5, 8, w - 10, 10); g.fillStyle = '#33363a'; g.beginPath(); g.arc(w / 2, 32, 7, 0, 7); g.fill(); });
  for (let n = 0; n <= 9; n++) bei('z' + n, (w, h) => { g.fillStyle = '#1d3f86'; g.fillRect(0, 0, w, h); g.fillStyle = '#ffffff'; g.font = '700 42px system-ui, Arial, sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(String(n), w / 2, h / 2 + 3); });
  if (KRIM()) {
    bei('vergl', (w, h) => {   // vier Felder, jedes ein wenig anders: Vorhang, Pappe, blanke Scheibe
      g.fillStyle = '#e4e0d4'; g.fillRect(0, 0, w, h); for (let k = 0; k < 4; k++) { const x = 4 + k * 30, b = 26; for (const [y, hh] of [[5, 34], [44, 79]]) { const v = g.createLinearGradient(x, y, x + b, y + hh); v.addColorStop(0, '#7e929c'); v.addColorStop(0.5, '#3c4a52'); v.addColorStop(1, '#232c32'); g.fillStyle = v; g.fillRect(x, y, b, hh); g.fillStyle = 'rgba(255,255,255,0.16)'; g.beginPath(); g.moveTo(x, y + hh * 0.7); g.lineTo(x + b * 0.7, y); g.lineTo(x + b, y); g.lineTo(x, y + hh); g.fill(); } }
      g.fillStyle = 'rgba(226,214,190,0.85)'; g.fillRect(34, 44, 26, 40); g.fillStyle = 'rgba(160,120,80,0.95)'; g.fillRect(94, 5, 26, 34); korn(w, h, 260, 0.2); });
    bei('welle', (w, h) => { for (let x = 0; x < w; x += 7.75) { const v = g.createLinearGradient(x, 0, x + 7.75, 0); v.addColorStop(0, '#f4f4f0'); v.addColorStop(0.45, '#c9c9c4'); v.addColorStop(0.72, '#84847f'); v.addColorStop(1, '#ececE8'); g.fillStyle = v; g.fillRect(x, 0, 7.9, h); } for (let i = 0; i < 16; i++) { g.fillStyle = `rgba(120,60,24,${0.1 + 0.3 * r()})`; g.fillRect(r() * w, r() * h * 0.6, 2 + r() * 9, 8 + r() * h * 0.5); } });
    bei('bretter', (w, h) => { for (let x = 0; x < w; x += 12.4) { const q = 150 + r() * 70; g.fillStyle = `rgb(${q},${q * 0.88},${q * 0.72})`; g.fillRect(x, 0, 12.4, h); g.fillStyle = 'rgba(30,20,12,0.75)'; g.fillRect(x + 11.2, 0, 1.4, h); for (let k = 0; k < 3; k++) { g.fillStyle = `rgba(60,40,22,${0.3 * r()})`; g.fillRect(x + r() * 10, 0, 1, h); } } korn(w, h, 200, 0.2); });
    bei('waesche', (w, h) => { g.clearRect(0, 0, w, h); g.fillStyle = '#6a6a66'; g.fillRect(0, 3, w, 2); let x = 3; for (const [b, hh, f] of [[22, 60, '#d9dde0'], [14, 34, '#4a6da0'], [20, 48, '#b8504a'], [9, 22, '#e6d9b0'], [9, 24, '#e6d9b0'], [12, 40, '#39424a']]) { g.fillStyle = f; g.beginPath(); g.moveTo(x, 4); g.lineTo(x + b, 4); g.lineTo(x + b - 1 + r() * 2, 4 + hh); g.quadraticCurveTo(x + b / 2, 2 + hh, x + r() * 2, 5 + hh); g.fill(); g.fillStyle = 'rgba(0,0,0,0.16)'; g.fillRect(x + b * 0.3, 8, 2, hh - 8); g.fillRect(x + b * 0.7, 8, 1.5, hh - 10); x += b + 1.6; } });
    bei('schuessel', (w, h) => { g.clearRect(0, 0, w, h); const v = g.createRadialGradient(26, 22, 3, 32, 31, 30); v.addColorStop(0, '#f6f6f3'); v.addColorStop(0.75, '#cfd0cc'); v.addColorStop(1, '#94958f'); g.fillStyle = v; g.beginPath(); g.ellipse(32, 31, 30, 30, 0, 0, 7); g.fill(); g.strokeStyle = '#4c4e50'; g.lineWidth = 2; g.beginPath(); g.moveTo(32, 58); g.lineTo(34, 30); g.stroke(); g.fillStyle = '#2f3133'; g.fillRect(30, 26, 8, 8); g.fillStyle = 'rgba(120,64,28,0.35)'; g.fillRect(30, 44, 3, 14); });
    bei('klima', (w, h) => { g.fillStyle = '#e9e8e0'; g.fillRect(0, 0, w, h); g.fillStyle = '#33373a'; g.beginPath(); g.arc(34, 23, 19, 0, 7); g.fill(); g.strokeStyle = '#c9cac6'; g.lineWidth = 1.5; for (let k = 4; k < 19; k += 3.5) { g.beginPath(); g.arc(34, 23, k, 0, 7); g.stroke(); } g.fillStyle = '#b9bab4'; for (let x = 62; x < 92; x += 4) g.fillRect(x, 6, 2, 34); g.strokeStyle = '#8e8f89'; g.strokeRect(1, 1, w - 2, h - 2); });
  }
  const mk = (q, srgb = true) => { const t = new THREE.CanvasTexture(q); if (srgb) t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8; return t; };
  return { map: mk(c), leucht: mk(e) };
}

const WEISS = [255, 255, 255], lin = f => { const c = new THREE.Color().setRGB(f[0] / 255, f[1] / 255, f[2] / 255, THREE.SRGBColorSpace); return [c.r, c.g, c.b]; };
class Netz {
  constructor() { this.p = []; this.n = []; this.uv = []; this.c = []; this.i = []; }
  // Wandkoordinaten: u entlang der Wand (von außen nach rechts), y Höhe, d vor der Wand. Ecken gegen den Uhrzeigersinn von der sichtbaren Seite: unten links, unten rechts, oben rechts, oben links
  flaeche(w, E, nor, zelle, f, teil = [0, 0, 1, 1]) {
    const o = this.p.length / 3, [x, y, bw, bh] = Z[zelle], c = lin(f), U = t => (x + 1 + t * (bw - 2)) / BW, V = t => 1 - (y + 1 + (1 - t) * (bh - 2)) / BH;
    for (const [u, h, d] of E) this.p.push(w.tx * u + w.nx * (w.d + d), h, w.tz * u + w.nz * (w.d + d));
    const n = [w.tx * nor[0] + w.nx * nor[2], nor[1], w.tz * nor[0] + w.nz * nor[2]]; for (let k = 0; k < 4; k++) { this.n.push(...n); this.c.push(...c); }
    this.uv.push(U(teil[0]), V(teil[1]), U(teil[2]), V(teil[1]), U(teil[2]), V(teil[3]), U(teil[0]), V(teil[3])); this.i.push(o, o + 1, o + 2, o, o + 2, o + 3);
  }
  tafel(w, u0, u1, y0, y1, d, zelle, f = WEISS, teil) { this.flaeche(w, [[u0, y0, d], [u1, y0, d], [u1, y1, d], [u0, y1, d]], [0, 0, 1], zelle, f, teil); }
  // Kasten; s: f vorn, k hinten, l/r links/rechts, t oben, u unten
  kasten(w, u0, u1, y0, y1, d0, d1, zelle, f = WEISS, s = 'flrtu', vorn = zelle) {
    if (s.includes('f')) this.tafel(w, u0, u1, y0, y1, d1, vorn, f);
    if (s.includes('k')) this.flaeche(w, [[u1, y0, d0], [u0, y0, d0], [u0, y1, d0], [u1, y1, d0]], [0, 0, -1], zelle, f);
    if (s.includes('l')) this.flaeche(w, [[u0, y0, d0], [u0, y0, d1], [u0, y1, d1], [u0, y1, d0]], [-1, 0, 0], zelle, f);
    if (s.includes('r')) this.flaeche(w, [[u1, y0, d1], [u1, y0, d0], [u1, y1, d0], [u1, y1, d1]], [1, 0, 0], zelle, f);
    if (s.includes('t')) this.flaeche(w, [[u0, y1, d1], [u1, y1, d1], [u1, y1, d0], [u0, y1, d0]], [0, 1, 0], zelle, f);
    if (s.includes('u')) this.flaeche(w, [[u0, y0, d0], [u1, y0, d0], [u1, y0, d1], [u0, y0, d1]], [0, -1, 0], zelle, f);
  }
  // rundes Rohr quer zur Wandlinie: von (y0, d0) nach (y1, d1) an der Stelle u, sechs Seiten (die an der Wand fehlt bei senkrechten Stücken)
  rohr(w, u, y0, d0, y1, d1, rad, zelle, f) {
    const l = Math.hypot(y1 - y0, d1 - d0) || 1, qy = -(d1 - d0) / l, qd = (y1 - y0) / l, P = (a, y, d) => [u + Math.sin(a) * rad, y + Math.cos(a) * rad * qy, d + Math.cos(a) * rad * qd];
    for (let k = -2; k < (d0 === d1 ? 2 : 4); k++) { const a = k * Math.PI / 3, b = a + Math.PI / 3, m = (a + b) / 2; this.flaeche(w, [P(a, y0, d0), P(b, y0, d0), P(b, y1, d1), P(a, y1, d1)], [Math.sin(m), Math.cos(m) * qy, Math.cos(m) * qd], zelle, f); }
  }
  geo() { const g = new THREE.BufferGeometry(); for (const [n, a, k] of [['position', this.p, 3], ['normal', this.n, 3], ['uv', this.uv, 2], ['color', this.c, 3]]) g.setAttribute(n, new THREE.Float32BufferAttribute(a, k)); g.setIndex(this.i); g.computeBoundingSphere(); return g; }
}
const heller = (f, k) => f.map(v => Math.min(255, Math.round(v * k)));

const BAUEN = {
  // ---- Wohnblock
  feld(N, n, t) { N.tafel(t.w, t.u0, t.u1, t.y0, t.y1, 0.014, 'putz', t.farbe); },
  gesims(N, n, t) { N.kasten(t.w, t.u0, t.u1, t.y0, t.y1, 0, 0.05, 'putz', [226, 224, 216], 'ftu'); },
  rollladen(N, n, t) { const h = t.y1 - t.y0; n.tafel(t.w, t.u0, t.u1, t.y0, t.y1, -0.05, 'lamellen', t.farbe, [0, 1 - Math.min(1, h / 1.35), 1, 1]); n.kasten(t.w, t.u0 + 0.01, t.u1 - 0.01, t.y0 - 0.035, t.y0 + 0.01, -0.07, -0.035, 'blech', heller(t.farbe, 0.8), 'fu'); },
  balkon(N, n, t) {
    const w = t.w, T = t.tief, grau = [196, 194, 188], y = t.y0, yo = t.y1, g = t.gelaender;
    N.kasten(w, t.u0, t.u1, y - BALKON.platte, y, 0, T, 'putz', grau);
    const laenge = t.u1 - t.u0, k = Math.max(1, Math.round(laenge)), yu = y + (g === 0 ? 0 : 0.07);
    const seite = (u, sg) => { const zelle = g === 0 ? 'putz' : g === 1 ? 'stab' : 'glas', f = g === 1 ? [92, 96, 100] : g === 0 ? t.farbe : [208, 220, 222]; for (const s of [1, -1]) { const E = s * sg > 0 ? [[u, yu, T], [u, yu, 0], [u, yo, 0], [u, yo, T]] : [[u, yu, 0], [u, yu, T], [u, yo, T], [u, yo, 0]]; N.flaeche(w, E, [s * sg, 0, 0], zelle, f); } };
    if (g === 0) { N.kasten(w, t.u0, t.u1, y, yo, T - 0.09, T, 'putz', t.farbe, 'fk'); }
    else for (let i = 0; i < k; i++) { const a = t.u0 + laenge * i / k, b = t.u0 + laenge * (i + 1) / k, z = g === 1 ? 'stab' : 'glas', f = g === 1 ? [92, 96, 100] : [208, 220, 222]; N.tafel(w, a, b, yu, yo, T - 0.02, z, f); N.flaeche(w, [[b, yu, T - 0.03], [a, yu, T - 0.03], [a, yo, T - 0.03], [b, yo, T - 0.03]], [0, 0, -1], z, f); }
    seite(t.u0 + 0.01, -1); seite(t.u1 - 0.01, 1);
    const hl = g === 0 ? heller(t.farbe, 1.25) : [120, 124, 128]; N.kasten(w, t.u0 - 0.02, t.u1 + 0.02, yo, yo + 0.05, T - 0.11, T + 0.03, 'blech', hl, 'fkltru'); for (const u of [t.u0 - 0.02, t.u1 - 0.05]) N.kasten(w, u, u + 0.07, yo, yo + 0.05, 0, T - 0.1, 'blech', hl, 'lrtu');
    N.tafel(w, t.tuer.u - t.tuer.b / 2, t.tuer.u + t.tuer.b / 2, y + 0.02, t.tuer.y1 - 0.04, 0.02, 'tuer', WEISS, [0, 0, 1, 0.45]);   // Balkontür: unterer Flügel unter der Scheibe
  },
  // 25.12. Kertsch: jeder Balkon für sich – Brüstung, selbstgebaute Verglasung oder Bretterverschlag, Dächlein, Wäscheleine, Schüssel, Kiste
  kbalkon(N, n, t) {
    const w = t.w, b = t.kb, T = t.tief, y = t.y0, yo = t.y1, L = t.u1 - t.u0, k = Math.max(1, Math.round(L / 1.25)), P = i => t.u0 + L * i / k;
    N.kasten(w, t.u0, t.u1, y - BALKON.platte, y, 0, T, 'rauh', [172, 168, 158], 'flrtu');
    const [zelle, f] = b.gel === 0 ? ['putz', t.farbe] : b.gel === 1 ? ['stab', heller(b.ton, 0.62)] : b.gel === 2 ? ['welle', b.ton] : b.gel === 3 ? ['bretter', [176, 140, 104]] : ['blech', b.ton], dick = b.gel === 0 ? 0.08 : 0.03, yu = y + (b.gel === 0 ? 0 : 0.05);
    const quer = (Q, u, sg, y0, y1, d0, d1, z2, f2) => { for (const s of [1, -1]) Q.flaeche(w, s * sg > 0 ? [[u, y0, d1], [u, y0, d0], [u, y1, d0], [u, y1, d1]] : [[u, y0, d0], [u, y0, d1], [u, y1, d1], [u, y1, d0]], [s * sg, 0, 0], z2, f2); };
    for (let i = 0; i < k; i++) { N.tafel(w, P(i), P(i + 1), yu, yo, T, zelle, f); N.flaeche(w, [[P(i + 1), yu, T - dick], [P(i), yu, T - dick], [P(i), yo, T - dick], [P(i + 1), yo, T - dick]], [0, 0, -1], zelle, f); }
    quer(N, t.u0 + 0.01, -1, yu, yo, 0, T, zelle, f); quer(N, t.u1 - 0.01, 1, yu, yo, 0, T, zelle, f);
    N.kasten(w, t.u0 - 0.02, t.u1 + 0.02, yo, yo + 0.045, T - 0.1, T + 0.03, 'blech', heller(f, 0.75), 'fkltru');
    N.tafel(w, t.tuer.u - t.tuer.b / 2, t.tuer.u + t.tuer.b / 2, y + 0.02, t.tuer.y1 - 0.04, 0.02, 'tuer', [214, 208, 194], [0, 0, 1, 0.45]);
    if (t.flach) { if (b.waesche) for (const s of [1, -1]) n.flaeche(w, s > 0 ? [[t.u0 + 0.1, yo - 0.62, T + 0.09], [t.u1 - 0.1, yo - 0.62, T + 0.09], [t.u1 - 0.1, yo, T + 0.09], [t.u0 + 0.1, yo, T + 0.09]] : [[t.u1 - 0.1, yo - 0.62, T + 0.09], [t.u0 + 0.1, yo - 0.62, T + 0.09], [t.u0 + 0.1, yo, T + 0.09], [t.u1 - 0.1, yo, T + 0.09]], [0, 0, s], 'waesche', WEISS); return; }
    const oben = t.oben, g0 = yo + 0.045, rahmen = b.zu === 1 ? [206, 186, 150] : [240, 242, 240];
    if (b.zu === 1 || b.zu === 2) {   // Verglasung über der Brüstung
      const q = Math.max(1, Math.round(L / 2.4)); for (let i = 0; i < q; i++) N.tafel(w, t.u0 + L * i / q, t.u0 + L * (i + 1) / q, g0, oben, T - 0.02, 'vergl', rahmen);
      quer(N, t.u0 + 0.015, -1, g0, oben, 0, T - 0.02, 'vergl', rahmen); quer(N, t.u1 - 0.015, 1, g0, oben, 0, T - 0.02, 'vergl', rahmen);
      for (const u of [t.u0, t.u1 - 0.06]) N.kasten(w, u, u + 0.06, g0, oben, T - 0.07, T + 0.01, 'blech', rahmen, 'flr');
    } else if (b.zu === 3) {   // halb mit Brettern und Blech zugenagelt
      const m = t.u0 + L * 0.55; N.tafel(w, t.u0, m, g0, oben, T - 0.015, 'bretter', [158, 124, 92]); N.flaeche(w, [[m, g0, T - 0.03], [t.u0, g0, T - 0.03], [t.u0, oben, T - 0.03], [m, oben, T - 0.03]], [0, 0, -1], 'bretter', [120, 96, 72]);
      quer(N, t.u0 + 0.015, -1, g0, oben, 0, T - 0.02, 'welle', b.ton); N.kasten(w, m - 0.03, m + 0.03, g0, oben, T - 0.07, T, 'bretter', [140, 108, 80], 'flrk');
    }
    if (b.dach || b.zu) {   // Dächlein: schräg, steht vorn über; über offenen Balkonen auf zwei Stützen
      const a = b.dach === 1 ? ['welle', b.ton] : b.dach === 2 ? ['welle', [150, 148, 142]] : ['blech', heller(rahmen, 0.75)], v = b.dach ? 0.28 : 0.05, hi = oben + (b.dach ? 0.16 : 0.03), vo = oben + (b.dach ? -0.08 : 0.01), a0 = t.u0 - v * 0.6, a1 = t.u1 + v * 0.6, sw = b.schraeg * L, q = Math.max(1, Math.round(L / 1.6)), l = Math.hypot(T + v, hi - vo);
      for (let i = 0; i < q; i++) { const u0 = a0 + (a1 - a0) * i / q, u1 = a0 + (a1 - a0) * (i + 1) / q, d0 = sw * (i / q - 0.5), d1 = sw * ((i + 1) / q - 0.5); N.flaeche(w, [[u0, vo + d0, T + v], [u1, vo + d1, T + v], [u1, hi + d1, 0], [u0, hi + d0, 0]], [0, (T + v) / l, (hi - vo) / l], ...a); N.flaeche(w, [[u1, vo + d1 - 0.02, T + v], [u0, vo + d0 - 0.02, T + v], [u0, hi + d0 - 0.02, 0], [u1, hi + d1 - 0.02, 0]], [0, -(T + v) / l, -(hi - vo) / l], a[0], heller(a[1], 0.6)); }
      if (!b.zu) for (const u of [t.u0 + 0.02, t.u1 - 0.07]) N.kasten(w, u, u + 0.05, yo, vo, T - 0.08, T - 0.03, 'blech', [120, 118, 112], 'fklr');
    }
    if (b.waesche) { const h = Math.min(1, 0.36 * L), u0 = t.u0 + 0.15, u1 = Math.min(t.u1 - 0.15, u0 + 2.4), d = T + 0.24; for (const s of [1, -1]) n.flaeche(w, s > 0 ? [[u0, yo - h + 0.1, d], [u1, yo - h + 0.1, d], [u1, yo + 0.1, d], [u0, yo + 0.1, d]] : [[u1, yo - h + 0.1, d], [u0, yo - h + 0.1, d], [u0, yo + 0.1, d], [u1, yo + 0.1, d]], [0, 0, s], 'waesche', WEISS); for (const u of [u0, u1 - 0.03]) n.kasten(w, u, u + 0.03, yo + 0.05, yo + 0.08, T, d + 0.02, 'blech', [90, 88, 84], 'flrtu'); }
    if (b.schuessel) for (const s of [1, -1]) n.flaeche(w, s > 0 ? [[t.u1 - 0.75, yo - 0.12, T + 0.2], [t.u1 - 0.05, yo - 0.12, T + 0.34], [t.u1 - 0.05, yo + 0.56, T + 0.2], [t.u1 - 0.75, yo + 0.56, T + 0.06]] : [[t.u1 - 0.05, yo - 0.12, T + 0.34], [t.u1 - 0.75, yo - 0.12, T + 0.2], [t.u1 - 0.75, yo + 0.56, T + 0.06], [t.u1 - 0.05, yo + 0.56, T + 0.2]], [0, 0.2 * s, s], 'schuessel', s > 0 ? WEISS : [150, 150, 146]);
    if (b.kiste) n.kasten(w, t.u0 + 0.1, t.u0 + 0.75, y, y + 1.25, 0.05, 0.5, 'bretter', [168, 140, 108], 'flrt');
  },
  klima(N, n, t) { n.kasten(t.w, t.u0, t.u1, t.y0, t.y1, 0.08, 0.36, 'blech', [226, 224, 214], 'flrtu', 'klima'); },
  schuessel(N, n, t) { for (const s of [1, -1]) n.flaeche(t.w, s > 0 ? [[t.u0, t.y0, 0.22], [t.u1, t.y0, 0.34], [t.u1, t.y1, 0.2], [t.u0, t.y1, 0.08]] : [[t.u1, t.y0, 0.34], [t.u0, t.y0, 0.22], [t.u0, t.y1, 0.08], [t.u1, t.y1, 0.2]], [0, 0.2 * s, s], 'schuessel', s > 0 ? WEISS : [150, 150, 146]); },
  eingang(N, n, t) {
    const w = t.w, f = t.farbe; for (const [a, b] of [[t.u0, t.u0 + 0.22], [t.u1 - 0.22, t.u1]]) N.kasten(w, a, b, t.y0, t.y1, 0, 0.1, 'putz', f, 'flrt'); N.kasten(w, t.u0 + 0.22, t.u1 - 0.22, t.y0 + 2.15, t.y1, 0, 0.1, 'putz', f, 'fu');
    if (t.kasten) n.kasten(w, t.u1 + 0.12, t.u1 + 0.88, t.y0 + 0.92, t.y0 + 1.56, 0, 0.14, 'blech', [186, 190, 193], 'flrtu', 'kasten');
  },
  // ---- Wohn- und Reihenhäuser
  sockel(N, n, t) {
    const w = t.w, T = SOCKEL.tief, f = t.stein ? heller(t.farbe, 1.5) : t.farbe, zelle = t.stein ? 'stein' : 'rauh', L = t.u1 - t.u0, k = Math.max(1, Math.round(L / 2)), yo = t.y1 - 0.02;
    for (let i = 0; i < k; i++) for (let y = yo, j = 0; y > t.y0 + 0.01 && j < 6; y -= 0.75, j++) { const yu = Math.max(t.y0, y - 0.75); N.tafel(w, t.u0 + L * i / k, t.u0 + L * (i + 1) / k, yu, y, T, zelle, f, [0, 1 - (y - yu) / 0.75, 1, 1]); }
    N.flaeche(w, [[t.u0, yo, T], [t.u1, yo, T], [t.u1, t.y1, 0], [t.u0, t.y1, 0]], [0, 0.87, 0.5], 'blech', heller(f, 1.15)); N.kasten(w, t.u0, t.u1, t.y0, yo, 0, T, 'putz', f, 'lr');   // schräge Abdeckung
  },
  fallrohr(N, n, t) {
    const w = t.w, yk = t.yr - 0.42, d = ROHR.d; n.rohr(w, t.u, t.y0, d, yk, d, ROHR.r, 'blech', t.farbe); n.rohr(w, t.u, yk - 0.02, d, t.yr + 0.02, t.dr, ROHR.r, 'blech', t.farbe);
    for (const y of [t.y0 + (yk - t.y0) * 0.3, yk - 0.25]) n.kasten(w, t.u - 0.062, t.u + 0.062, y, y + 0.035, 0, d + 0.058, 'blech', heller(t.farbe, 0.6), 'flrtu');   // Rohrschellen
  },
  fasche(N, n, t) { const w = t.w, b = 0.11, d = 0.012, f = [238, 236, 229]; n.tafel(w, t.u0 - b, t.u0, t.y0 - 0.02, t.y1 + b, d, 'putz', f); n.tafel(w, t.u1, t.u1 + b, t.y0 - 0.02, t.y1 + b, d, 'putz', f); n.tafel(w, t.u0, t.u1, t.y1, t.y1 + b, d, 'putz', f); },
  brief(N, n, t) { n.kasten(t.w, t.u0, t.u1, t.y0, t.y1, 0, 0.13, 'blech', t.farbe, 'flrtu', 'brief'); n.tafel(t.w, t.klingel - 0.04, t.klingel + 0.04, t.y0 + 0.2, t.y0 + 0.32, 0.015, 'klingel'); },
  nummer(N, n, t) { const w = t.w, z = String(t.zahl), b = 0.13, u = (t.u0 + t.u1) / 2 - z.length * b / 2; n.kasten(w, u - 0.025, u + z.length * b + 0.025, t.y0, t.y1, 0, 0.018, 'blech', WEISS, 'flrtu'); [...z].forEach((c, i) => n.tafel(w, u + i * b, u + (i + 1) * b, t.y0 + 0.02, t.y1 - 0.02, 0.024, 'z' + c)); },
  // ---- Halle
  tor(N, n, t) {
    const w = t.w, f = t.farbe, r = 0.2, x = 0.025, [rl, rr] = t.rahmen; for (const [a, b] of [[t.u0 - rl, t.u0 + x], [t.u1 - x, t.u1 + rr]]) N.kasten(w, a, b, t.y0, t.y1 + r, -0.04, 0.12, 'blech', f, 'flrt'); N.kasten(w, t.u0 + x, t.u1 - x, t.y1 - x, t.y1 + r, -0.04, 0.12, 'blech', f, 'fut');   // x: Rahmen greift etwas in die Öffnung (sonst flimmert die Kante)
    if (t.kasten) N.kasten(w, t.u0 - 0.05, t.u1 + 0.05, t.y1 + r, t.y1 + r + 0.34, 0, 0.36, 'blech', [176, 180, 183], 'flrtu');
    for (const u of t.schutz) N.kasten(w, u - 0.09, u + 0.09, t.y0 - 0.3, t.y0 + 1.1, 0.28, 0.46, 'warn', WEISS, 'fklrt');
    const yl = t.y1 + r + (t.kasten ? 0.38 : 0.06); if (t.nummer) n.tafel(w, t.u0 - r - 0.5, t.u0 - r - 0.06, t.y1 - 0.5, t.y1 - 0.06, 0.02, 'n' + t.nummer);
    if (t.lampe) { const m = (t.u0 + t.u1) / 2; n.kasten(w, m - 0.24, m + 0.24, yl, yl + 0.26, 0, 0.2, 'blech', [70, 74, 78], 'flrtu', 'lampe'); }
  },
  htuer(N, n, t) { const w = t.w; if (t.dach) N.kasten(w, t.u0, t.u1, t.y0 + 2.32, t.y0 + 2.4, 0, 0.95, 'blech', t.farbe, 'flrtu'); n.kasten(w, (t.u0 + t.u1) / 2 - 0.16, (t.u0 + t.u1) / 2 + 0.16, t.y0 + 2.14, t.y0 + 2.3, 0, 0.1, 'blech', [70, 74, 78], 'flrtu', 'lampe'); },
  band(N, n, t) {
    const w = t.w; for (const [a, b] of t.felder) { const k = Math.max(1, Math.round((b - a) / 1.5)); for (let i = 0; i < k; i++) N.tafel(w, a + (b - a) * i / k, a + (b - a) * (i + 1) / k, t.y0, t.y1, 0.012, 'band'); }
    N.kasten(w, t.u0 - 0.08, t.u1 + 0.08, t.y1, t.y1 + 0.09, 0, 0.05, 'blech', [72, 77, 82], 'flrtu'); N.kasten(w, t.u0 - 0.08, t.u1 + 0.08, t.y0 - 0.1, t.y0 - 0.01, 0, 0.15, 'blech', [150, 154, 157], 'flrtu');
  },
  schild(N, n, t) { N.kasten(t.w, t.u0, t.u1, t.y0, t.y1, 0.02, 0.12, 'blech', heller(t.farbe, 0.9), 'lrtu'); N.tafel(t.w, t.u0, t.u1, t.y0, t.y1, 0.12, 's' + t.text); },
  rohr(N, n, t) { n.kasten(t.w, t.u0, t.u1, t.y0, t.y1, 0.03, 0.16, 'blech', [146, 151, 155], 'flr'); },
  gitter(N, n, t) { n.kasten(t.w, t.u0, t.u1, t.y0, t.y1, 0, 0.06, 'blech', [150, 154, 158], 'flrtu', 'gitter'); },
  kasten(N, n, t) { n.kasten(t.w, t.u0, t.u1, t.y0, t.y1, 0, 0.22, 'blech', [178, 182, 180], 'flrtu'); },
};
// Dachrinnen einer Kachel: waagerechte Deckflächen des Blechnetzes (12 cm breit) als Strecken { x, z, dx, dz, l, y } im 8-m-Raster
function rinnen(bin) {
  const R = new Raster(8); if (!bin.kopf.metall_pos?.[2]) return R; const p = bin.feld('metall_pos'), n = bin.feld('metall_nrm'), idx = bin.feld('metall_idx');
  for (let t = 0; t + 5 < idx.length; t += 6) {   // je Viereck zwei Dreiecke
    const a = idx[t] * 3; if (n[a + 1] < 120) continue; const E = [...new Set([0, 1, 2, 3, 4, 5].map(k => idx[t + k]))].map(i => [p[i * 3], p[i * 3 + 1], p[i * 3 + 2]]); if (E.length !== 4) continue;
    const s = [[0, 1], [0, 2], [0, 3]].map(([i, j]) => Math.hypot(E[i][0] - E[j][0], E[i][2] - E[j][2])).sort((a, b) => a - b); if (s[0] > 0.14 || s[1] < 0.5) continue;   // schmal und lang; Attikableche sind 22 cm breit
    const cx = E.reduce((q, e) => q + e[0], 0) / 4, cz = E.reduce((q, e) => q + e[2], 0) / 4, y = Math.min(...E.map(e => e[1])), x0 = Math.min(...E.map(e => e[0])), x1 = Math.max(...E.map(e => e[0])), z0 = Math.min(...E.map(e => e[2])), z1 = Math.max(...E.map(e => e[2]));
    R.setze(x0, z0, x1, z1, { E, cx, cz, y, l: s[1] });
  }
  return R;
}
// Rinne über der Wand w an der Stelle u: { y (Boden), d (Abstand der Rinnenmitte von der Wand) } oder null
export function rinneAn(R, w, u) {
  const x = w.tx * u + w.nx * (w.d + 0.6), z = w.tz * u + w.nz * (w.d + 0.6); let best = null;
  for (const r of R.bereich(x - 1.2, z - 1.2, x + 1.2, z + 1.2)) {
    const U = r.E.map(e => e[0] * w.tx + e[2] * w.tz), d = r.cx * w.nx + r.cz * w.nz - w.d; if (Math.min(...U) > u || Math.max(...U) < u || Math.max(...U) - Math.min(...U) < r.l * 0.95 || d < 0.1 || d > 1.3 || r.y > w.traufe + 0.4 || r.y < w.traufe - 1.2) continue;
    if (!best || d < best.d) best = { y: r.y - 0.1, d };
  }
  return best;
}
const SPAR_OHNE = new Set(['rollladen', 'rohr', 'gitter', 'kasten', 'fallrohr', 'fasche', 'brief', 'nummer', 'klima', 'schuessel']);   // Tablet: ohne Kleinteile

// material(opt): Werkstoff der Hausteile (client/haeuser.mjs: Aufschnitt, Ruß, Kriegsschaden); innenAn(x, z): begehbares Haus; laeden: [{ x, z }]
export function baueFassaden({ grund, info, weg, innenAn, laeden, oeffnungen, material }) {
  if (!grund || !info) return null;
  const ziele = fassadenZiele(grund, info, weg ?? []), alleHaeuser = new Raster(16), lampen = new Map(eingaenge(info).map(e => [e.haus, e.lampe])), nachNr = new Map(ziele.map(z => [z.nr, z])); let mat = null;
  grund.forEach((r, nr) => { if (!r?.length) return; const X = r.map(p => p[0]), Z = r.map(p => p[1]); alleHaeuser.setze(Math.min(...X), Math.min(...Z), Math.max(...X), Math.max(...Z), nr); });
  const stoff = () => { if (mat) return mat; const B = bildblatt(); mat = material({ map: B.map, emissive: 0xffffff, emissiveMap: B.leucht, alphaTest: 0.5, roughness: 0.75 }, sh => { sh.uniforms.nlFa = fensterU; sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\nuniform vec2 nlFa;').replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\n totalEmissiveRadiance *= nlFa.x * 2.2;'); }); return mat; };
  return {
    ziele,
    // Wandnetz einer Kachel → { fa (Attribut aFa), waende, stil, rinnen }; stil: wandStil(...).stil derselben Kachel
    lesen(t, bin, stil = null) { const g = waendeLesen(ziele, bin.feld('wand_pos'), bin.feld('wand_nrm'), bin.feld('wand_ex'), bin.feld('wand_idx'), undefined, weltSprache() === 'ru'); g.stil = stil; g.rinnen = rinnen(bin); return g; },
    // → { fern, nah } (Netze oder null); fenster/tore: [{ x, y, z, yaw, b, h, klein }] der Kachel
    *netze(gelesen, fenster, tore, tueren, klappen = []) {   // in Häppchen von etwa 6 ms: jeder Schritt mehr kostet eine ganze Runde über alle wartenden Kacheln (KachelPlan.arbeiten), das Haus erschiene später
      const N = new Netz(), n = new Netz(); let t0 = performance.now();
      for (const [nr, waende] of gelesen.waende) {
        if (performance.now() - t0 > 6) { yield; t0 = performance.now(); }
        const z = nachNr.get(nr), im = o => { const x = o.x - Math.sin(o.yaw) * 0.4, q = o.z - Math.cos(o.yaw) * 0.4; return x > z.box[0] && x < z.box[1] && q > z.box[2] && q < z.box[3] && imRing(z.ring, x, q); };
        oeffnungenZuordnen(waende, fenster.filter(im), tore.filter(im), z.art === 'block' ? haustuerVon(z, tueren) : tueren.filter(im));
        const w0 = waende.find(w => w.f.length || w.t.length), begehbar = !!w0 && !!innenAn?.(w0.tx * (w0.u0 + w0.u1) / 2 + w0.nx * (w0.d - 0.6), w0.tz * (w0.u0 + w0.u1) / 2 + w0.nz * (w0.d - 0.6));
        const bebaut = (x, q) => alleHaeuser.bei(x, q).some(k => k !== nr && imRing(grund[k], x, q));
        for (const t of z.art === 'block' ? blockPlan(z, waende, { begehbar, bebaut, laeden, krim: KRIM() }) : z.art === 'halle' ? hallenPlan(z, waende) : hausPlan(z, waende, {
          krim: KRIM(), begehbar, bebaut, klappen: klappen.some(im), lampe: lampen.get(nr) ?? 0, rinne: (w, u) => rinneAn(gelesen.rinnen, w, u), stil: w => ({ alter: gelesen.stil?.[w.ecke * 4] ?? 1, klinker: gelesen.stil?.[w.ecke * 4 + 2] ?? 0 }),
          zugaenge: w => { const m = (w.u0 + w.u1) / 2; return (oeffnungen?.(w.tx * m + w.nx * w.d, w.tz * m + w.nz * w.d, (w.u1 - w.u0) / 2 + 0.5) ?? []).filter(o => Math.abs(o.x * w.nx + o.z * w.nz - w.d) < 0.6).map(o => { const u = o.x * w.tx + o.z * w.tz, b = (o.b ?? 1.2) / 2 + 0.08; return [u - b, u + b]; }); },
        })) if (!SPAREN || !SPAR_OHNE.has(t.art)) BAUEN[t.art](N, n, t);
      }
      const mk = (q, name, schatten) => { if (!q.i.length) return null; const m = new THREE.Mesh(q.geo(), stoff()); m.name = name; m.castShadow = schatten; m.receiveShadow = true; return m; };
      return { fern: mk(N, 'fassaden', true), nah: mk(n, 'fassadennah', false) };
    },
  };
}

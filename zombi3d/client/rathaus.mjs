// 16.12. Rathaus nach Gregors Bildern („das Rathaus sieht scheiße aus, siehe Bilder in Downloads“): Zierteile vor den Wänden als echte Formen (kein aufgemaltes Bild): ockergelbe Eckquader,
// Fensterumrahmungen mit Rundbögen im 1. OG, blau-weiß gestreifte Läden, Traufgesims, Giebelrand, Turm mit Uhr, Rundfenstern, Schriftzug und steinernem Bogentor, Vorbau, Gauben, Schneefang.
// Wo Fenster und Achsen sitzen, steht in gemeinsam/rathaus.mjs (dieselbe Liste hat die Wände geschnitten, tools/rathaus_bauen.mjs). Ein Netz, ein gezeichnetes Bildblatt.
import * as THREE from 'three';
import { schnittAnwenden } from './innenschnitt.mjs';
import { SPAREN } from './sparen.mjs';
import { RH, RH_MITTE, kante, rathausFenster } from '../gemeinsam/rathaus.mjs';

const G = RH.g, OCKER_T = 0.07, VOR = 0.057;   // VOR: so weit steht die Giebelwand über dem Vorbau vor den Wänden links und rechts
const hash = (a, b = 0, c = 0) => { const v = Math.sin(a * 12.9898 + b * 78.233 + c * 37.719) * 43758.5453; return v - Math.floor(v); };
// ---------------------------------------------------------------- Bildblatt 1024 × 1024 (Tablet halb so groß)
const ZELLEN = {
  ocker: [0, 0, 256, 256], weiss: [256, 0, 128, 128], granit: [384, 0, 128, 256], ziegel: [512, 0, 256, 256], laden: [768, 0, 128, 256], holztuer: [896, 0, 128, 256],
  tor: [0, 256, 256, 256], uhr: [256, 256, 256, 256], schrift: [512, 256, 512, 96], gitter: [512, 352, 160, 160], rund: [672, 352, 160, 160], gaube: [832, 352, 160, 160],
  wappen: [0, 512, 160, 192], halbrund: [160, 512, 192, 96], metall: [160, 608, 64, 64], dunkel: [224, 608, 32, 32], schiefer: [256, 608, 64, 64], blind: [256, 128, 128, 128],
};
let BLATT = null;
function blatt() {
  if (BLATT) return BLATT;
  const q = SPAREN ? 0.5 : 1, c = document.createElement('canvas'); c.width = c.height = 1024 * q; const g = c.getContext('2d'); g.scale(q, q); const z = {};
  const bei = (n, f) => { const [x, y, w, h] = ZELLEN[n]; g.save(); g.translate(x, y); g.beginPath(); g.rect(0, 0, w, h); g.clip(); f(w, h); g.restore(); z[n] = { u0: (x + 2) / 1024, u1: (x + w - 2) / 1024, v0: 1 - (y + h - 2) / 1024, v1: 1 - (y + 2) / 1024, w, h }; };
  const korn = (w, h, n, a, s) => { for (let i = 0; i < n; i++) { const d = hash(i, s) < 0.5; g.fillStyle = `rgba(${d ? '0,0,0' : '255,255,255'},${a * hash(i, s, 3)})`; const r = 1 + hash(i, s, 4) * 2.4; g.fillRect(hash(i, s, 1) * w, hash(i, s, 2) * h, r, r); } };
  const wolken = (w, h, n, farbe, a, s) => { for (let i = 0; i < n; i++) { const x = hash(i, s, 5) * w, y = hash(i, s, 6) * h, r = (0.1 + hash(i, s, 7) * 0.25) * w, v = g.createRadialGradient(x, y, 0, x, y, r); v.addColorStop(0, `rgba(${farbe},${a})`); v.addColorStop(1, `rgba(${farbe},0)`); g.fillStyle = v; g.fillRect(0, 0, w, h); } };
  const streifen = (w, h, breit, b1, b2) => { g.fillStyle = b1; g.fillRect(0, 0, w, h); g.fillStyle = b2; for (let k = -h; k < w + h; k += breit * 2) { g.beginPath(); g.moveTo(k, h); g.lineTo(k + breit, h); g.lineTo(k + breit + h, 0); g.lineTo(k + h, 0); g.fill(); } };
  bei('ocker', (w, h) => { g.fillStyle = '#d9a94e'; g.fillRect(0, 0, w, h); wolken(w, h, 14, '255,224,150', 0.16, 1); wolken(w, h, 12, '120,80,30', 0.12, 2); korn(w, h, 5200, 0.16, 3); });
  for (const n of ['weiss', 'blind']) bei(n, (w, h) => { g.fillStyle = '#efece3'; g.fillRect(0, 0, w, h); wolken(w, h, 8, '120,110,95', 0.07, 4); korn(w, h, 1300, 0.07, 5); });
  bei('granit', (w, h) => { g.fillStyle = '#a7a196'; g.fillRect(0, 0, w, h); wolken(w, h, 12, '70,65,58', 0.16, 6); korn(w, h, 6000, 0.3, 7); });
  bei('ziegel', (w, h) => {   // Biberschwanz 8 × 8 Reihen
    g.fillStyle = '#7d3a28'; g.fillRect(0, 0, w, h); const B = w / 8, H = h / 8;
    for (let j = 8; j >= 0; j--) for (let i = -1; i < 9; i++) { const t = 0.82 + hash(i & 7, j & 7, 8) * 0.34, x = i * B + (j & 1) * B / 2, y = j * H; g.fillStyle = `rgb(${168 * t | 0},${82 * t | 0},${56 * t | 0})`; g.beginPath(); g.moveTo(x + 1, y - H); g.lineTo(x + B - 1, y - H); g.lineTo(x + B - 1, y - 8); g.quadraticCurveTo(x + B / 2, y + 5, x + 1, y - 8); g.fill(); g.strokeStyle = 'rgba(40,15,8,.45)'; g.lineWidth = 1.5; g.stroke(); }
  });
  bei('laden', (w, h) => {   // Holzladen: Rahmen, zwei Felder, hellblau-weiß schräg gestreift
    streifen(w, h, 26, '#eef1f2', '#8fb0d2'); for (const [y0, y1] of [[10, h / 2 - 5], [h / 2 + 5, h - 10]]) { g.strokeStyle = 'rgba(25,35,50,.55)'; g.lineWidth = 3; g.strokeRect(12, y0, w - 24, y1 - y0); g.strokeStyle = 'rgba(255,255,255,.7)'; g.lineWidth = 2; g.strokeRect(15, y0 + 3, w - 30, y1 - y0 - 6); }
    g.fillStyle = 'rgba(30,40,55,.4)'; g.fillRect(0, 0, w, 2); g.fillRect(0, h - 3, w, 3); wolken(w, h, 6, '90,80,60', 0.12, 9); korn(w, h, 900, 0.14, 10); g.fillStyle = '#2c2f33'; for (const y of [26, h - 34]) { g.fillRect(0, y, 34, 5); }
  });
  bei('holztuer', (w, h) => { g.fillStyle = '#6b4a2c'; g.fillRect(0, 0, w, h); for (let i = 0; i < 5; i++) { const t = 0.85 + hash(i, 11) * 0.3; g.fillStyle = `rgb(${112 * t | 0},${78 * t | 0},${46 * t | 0})`; g.fillRect(i * w / 5 + 1, 0, w / 5 - 2, h); } for (let i = 0; i < 70; i++) { g.fillStyle = `rgba(30,18,8,${0.12 + hash(i, 12) * 0.18})`; g.fillRect(hash(i, 13) * w, hash(i, 14) * h, 1.5, 20 + hash(i, 15) * 70); } g.fillStyle = '#23211f'; for (const y of [50, h - 60]) g.fillRect(0, y, w * 0.8, 8); g.beginPath(); g.arc(w - 16, h * 0.56, 6, 0, 7); g.fill(); });
  bei('tor', (w, h) => {   // Rathaustor: zwei Flügel, Bretter im Fischgrät blau-weiß
    for (const s of [0, 1]) { g.save(); g.beginPath(); g.rect(s * w / 2, 0, w / 2, h); g.clip(); if (s) { g.translate(w, 0); g.scale(-1, 1); } streifen(w, h, 16, '#e6ebef', '#7f9fc4'); g.restore(); }
    korn(w, h, 1600, 0.16, 16); wolken(w, h, 6, '60,55,50', 0.12, 17); g.fillStyle = 'rgba(20,28,40,.75)'; g.fillRect(w / 2 - 2, 0, 4, h); g.strokeStyle = 'rgba(40,55,80,.7)'; g.lineWidth = 6; g.strokeRect(3, 3, w / 2 - 8, h - 6); g.strokeRect(w / 2 + 5, 3, w / 2 - 8, h - 6); g.fillStyle = '#1e1c1a'; g.beginPath(); g.arc(w / 2 + 16, h * 0.62, 7, 0, 7); g.fill(); g.fillRect(w / 2 - 22, h * 0.6, 10, 26);
  });
  bei('uhr', (w, h) => {   // schmiedeeiserne Uhr: Zackenkranz, zwölf Marken, Sonne in der Mitte; dazwischen scheint der Putz durch
    g.clearRect(0, 0, w, h); g.translate(w / 2, h / 2); g.strokeStyle = g.fillStyle = '#25211c'; g.lineWidth = 7; g.beginPath(); g.arc(0, 0, 100, 0, 7); g.stroke(); g.lineWidth = 4; g.beginPath(); g.arc(0, 0, 72, 0, 7); g.stroke();
    for (let i = 0; i < 12; i++) { g.save(); g.rotate(i * Math.PI / 6); g.fillRect(-5, -98, 10, i % 3 ? 20 : 28); g.beginPath(); g.moveTo(-9, -102); g.lineTo(0, -124); g.lineTo(9, -102); g.fill(); g.restore(); }
    g.fillStyle = '#c9982f'; for (let i = 0; i < 16; i++) { g.save(); g.rotate(i * Math.PI / 8); g.beginPath(); g.moveTo(-6, -20); g.lineTo(0, -44); g.lineTo(6, -20); g.fill(); g.restore(); } g.beginPath(); g.arc(0, 0, 24, 0, 7); g.fill();
    g.strokeStyle = '#17140f'; g.lineCap = 'round'; g.lineWidth = 9; g.beginPath(); g.moveTo(0, 0); g.lineTo(-38, -34); g.stroke(); g.lineWidth = 6; g.beginPath(); g.moveTo(0, 0); g.lineTo(22, -82); g.stroke(); g.fillStyle = '#17140f'; g.beginPath(); g.arc(0, 0, 8, 0, 7); g.fill();
  });
  bei('schrift', (w, h) => { g.clearRect(0, 0, w, h); g.fillStyle = '#2b2723'; g.font = `800 ${h * 0.98}px Arial, "Helvetica Neue", sans-serif`; g.strokeStyle = '#2b2723'; g.lineWidth = 3; g.textAlign = 'center'; g.textBaseline = 'middle'; const t = 'RATHAUS'; [...t].forEach((b, i) => { g.fillText(b, w * (0.5 + (i - 3) * 0.142), h * 0.55); g.strokeText(b, w * (0.5 + (i - 3) * 0.142), h * 0.55); }); });
  const glas = (w, h) => { const v = g.createLinearGradient(0, 0, w * 0.7, h); v.addColorStop(0, '#5b6f80'); v.addColorStop(0.45, '#2a3640'); v.addColorStop(1, '#11181d'); g.fillStyle = v; g.fillRect(0, 0, w, h); g.fillStyle = 'rgba(210,228,242,.16)'; g.beginPath(); g.moveTo(0, h); g.lineTo(w * 0.4, 0); g.lineTo(w * 0.62, 0); g.lineTo(w * 0.22, h); g.fill(); };
  bei('gitter', (w, h) => { glas(w, h); g.strokeStyle = '#e9e6dd'; g.lineWidth = 5; for (let k = -h; k < w; k += 32) { g.beginPath(); g.moveTo(k, 0); g.lineTo(k + h, h); g.moveTo(k + h, 0); g.lineTo(k, h); g.stroke(); } g.lineWidth = 12; g.strokeRect(5, 5, w - 10, h - 10); g.lineWidth = 8; g.beginPath(); g.moveTo(w / 2, 0); g.lineTo(w / 2, h); g.stroke(); });
  bei('rund', (w, h) => { g.clearRect(0, 0, w, h); g.save(); g.beginPath(); g.arc(w / 2, h / 2, w / 2 - 3, 0, 7); g.clip(); glas(w, h); g.restore(); g.strokeStyle = '#efece3'; g.lineWidth = 9; g.beginPath(); g.arc(w / 2, h / 2, w / 2 - 8, 0, 7); g.moveTo(w / 2, 4); g.lineTo(w / 2, h - 4); g.moveTo(4, h / 2); g.lineTo(w - 4, h / 2); g.stroke(); g.lineWidth = 6; g.beginPath(); g.arc(w / 2, h / 2, w * 0.2, 0, 7); g.stroke(); });
  bei('gaube', (w, h) => { glas(w, h); g.strokeStyle = '#efece3'; g.lineWidth = 13; g.strokeRect(6, 6, w - 12, h - 12); g.lineWidth = 9; g.beginPath(); g.moveTo(w / 2, 0); g.lineTo(w / 2, h); g.stroke(); });
  bei('wappen', (w, h) => {   // schlichter bayerischer Schild: Rauten, darüber ein Balken (kein echtes Stadtwappen)
    g.clearRect(0, 0, w, h); g.beginPath(); g.moveTo(10, 8); g.lineTo(w - 10, 8); g.lineTo(w - 10, h * 0.55); g.quadraticCurveTo(w - 14, h * 0.85, w / 2, h - 6); g.quadraticCurveTo(14, h * 0.85, 10, h * 0.55); g.closePath(); g.save(); g.clip(); g.fillStyle = '#cfc8b8'; g.fillRect(0, 0, w, h);
    g.fillStyle = '#a29b8b'; for (let i = -1; i < 7; i++) for (let j = 0; j < 8; j++) { const x = i * 28 + (j & 1) * 14, y = 40 + j * 22; g.beginPath(); g.moveTo(x, y + 22); g.lineTo(x + 14, y); g.lineTo(x + 28, y + 22); g.lineTo(x + 14, y + 44); g.fill(); } g.fillStyle = '#8f8878'; g.fillRect(0, 34, w, 7); g.restore(); g.strokeStyle = '#78715f'; g.lineWidth = 8; g.stroke();
  });
  bei('halbrund', (w, h) => { g.clearRect(0, 0, w, h); g.save(); g.beginPath(); g.arc(w / 2, h, h - 3, Math.PI, 2 * Math.PI); g.clip(); glas(w, h); g.strokeStyle = '#efece3'; g.lineWidth = 7; g.beginPath(); for (const a of [0.25, 0.5, 0.75]) { g.moveTo(w / 2, h); g.lineTo(w / 2 - Math.cos(a * Math.PI) * h, h - Math.sin(a * Math.PI) * h); } g.stroke(); g.lineWidth = 12; g.beginPath(); g.arc(w / 2, h, h - 7, Math.PI, 2 * Math.PI); g.moveTo(0, h - 5); g.lineTo(w, h - 5); g.stroke(); g.restore(); });
  bei('metall', (w, h) => { g.fillStyle = '#8b8f92'; g.fillRect(0, 0, w, h); korn(w, h, 500, 0.15, 18); }); bei('dunkel', (w, h) => { g.fillStyle = '#26262a'; g.fillRect(0, 0, w, h); }); bei('schiefer', (w, h) => { g.fillStyle = '#4b4643'; g.fillRect(0, 0, w, h); korn(w, h, 700, 0.25, 19); });
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8; return (BLATT = { t, z });
}

// ---------------------------------------------------------------- Formen vor einer Wandkante K (gemeinsam/rathaus.mjs kante): s längs, y hoch, ab vor der Wand
const MASS = 1.6;   // m je Zellenbreite bei Stein und Putz
class Formen {
  constructor(z) { this.z = z; this.p = []; this.n = []; this.uv = []; this.i = []; }
  // Ecken im Umlauf, n = Normale (Umlauf wird angepasst), uv je Ecke
  flaeche(e, n, uv) {
    const k = this.p.length / 3; for (let j = 0; j < e.length; j++) { this.p.push(...e[j]); this.n.push(...n); this.uv.push(...uv[j]); }
    const a = e[0], b = e[1], c = e[2], u = b.map((v, j) => v - a[j]), v = c.map((w, j) => w - a[j]), d = (u[1] * v[2] - u[2] * v[1]) * n[0] + (u[2] * v[0] - u[0] * v[2]) * n[1] + (u[0] * v[1] - u[1] * v[0]) * n[2];
    for (let j = 1; j + 1 < e.length; j++) this.i.push(k, ...(d >= 0 ? [k + j, k + j + 1] : [k + j + 1, k + j]));
  }
  // Ausschnitt einer Steinzelle in Metern (zufällige Stelle), damit nichts gestreckt wirkt
  stein(zelle, w, h, saat) { const Z = this.z[zelle], m = MASS * Z.w / 256, mh = MASS * Z.h / 256, fw = Math.min(1, w / m), fh = Math.min(1, h / mh), a = hash(saat, 1) * (1 - fw), b = hash(saat, 2) * (1 - fh); return [Z.u0 + (Z.u1 - Z.u0) * a, Z.v0 + (Z.v1 - Z.v0) * b, Z.u0 + (Z.u1 - Z.u0) * (a + fw), Z.v0 + (Z.v1 - Z.v0) * (b + fh)]; }
  ganz(zelle) { const Z = this.z[zelle]; return [Z.u0, Z.v0, Z.u1, Z.v1]; }
  // Quader vor der Wand; dreh: um die obere linke Ecke in der Wandebene gekippt (hängender Laden); bild: ganze Zelle auf die Vorderseite
  quader(K, s0, s1, y0, y1, a0, a1, zelle, { bild = false, dreh = 0, seiten = true, hinten = false } = {}) {
    const c = Math.cos(dreh), d = Math.sin(dreh), E = (s, y, ab) => { const ds = s - s0, dy = y - y1, S = s0 + ds * c - dy * d, Y = y1 + ds * d + dy * c, [x, z] = K.P(S, ab); return [x, Y, z]; };
    const saat = s0 * 7.3 + y0 * 3.1 + K.k, r = K.dx * K.nz - K.dz * K.nx > 0 ? 1 : -1, f = bild ? this.ganz(zelle) : this.stein(zelle, s1 - s0, y1 - y0, saat), uv = r > 0 ? [[f[0], f[1]], [f[2], f[1]], [f[2], f[3]], [f[0], f[3]]] : [[f[2], f[1]], [f[0], f[1]], [f[0], f[3]], [f[2], f[3]]];
    this.flaeche([E(s0, y0, a1), E(s1, y0, a1), E(s1, y1, a1), E(s0, y1, a1)], [K.nx, 0, K.nz], uv);
    if (!seiten) return; const m = bild ? 'weiss' : zelle, t = this.stein(m, a1 - a0, y1 - y0, saat + 1), o = this.stein(m, s1 - s0, a1 - a0, saat + 2), R = q => [[q[0], q[1]], [q[2], q[1]], [q[2], q[3]], [q[0], q[3]]];
    this.flaeche([E(s0, y0, a0), E(s0, y0, a1), E(s0, y1, a1), E(s0, y1, a0)], [-K.dx, 0, -K.dz], R(t)); this.flaeche([E(s1, y0, a0), E(s1, y0, a1), E(s1, y1, a1), E(s1, y1, a0)], [K.dx, 0, K.dz], R(t));
    this.flaeche([E(s0, y1, a0), E(s1, y1, a0), E(s1, y1, a1), E(s0, y1, a1)], [0, 1, 0], R(o)); this.flaeche([E(s0, y0, a0), E(s1, y0, a0), E(s1, y0, a1), E(s0, y0, a1)], [0, -1, 0], R(o));
    if (hinten) this.flaeche([E(s0, y0, a0), E(s1, y0, a0), E(s1, y1, a0), E(s0, y1, a0)], [-K.nx, 0, -K.nz], uv);
  }
  // langer Quader in Stücken, damit das Korn nicht gestreckt wird
  leiste(K, s0, s1, y0, y1, a0, a1, zelle) { const n = Math.max(1, Math.ceil((s1 - s0) / 1.5)); for (let i = 0; i < n; i++) this.quader(K, s0 + (s1 - s0) * i / n, s0 + (s1 - s0) * (i + 1) / n, y0, y1, a0, a1, zelle); }
  // Bogen (Halbkreis) aus Steinen: innen ri, außen ro
  bogen(K, s, y, ri, ro, a0, a1, zelle, teile = 10) {
    const P = (w, r, ab) => { const [x, z] = K.P(s - Math.cos(w) * r, ab); return [x, y + Math.sin(w) * r, z]; }, n = [K.nx, 0, K.nz];
    for (let i = 0; i < teile; i++) {
      const w0 = i / teile * Math.PI, w1 = (i + 1) / teile * Math.PI, wm = (w0 + w1) / 2, f = this.stein(zelle, ro * (w1 - w0), ro - ri, s + i * 3.7), uv = [[f[0], f[1]], [f[2], f[1]], [f[2], f[3]], [f[0], f[3]]], rad = [-Math.cos(wm) * K.dx, Math.sin(wm), -Math.cos(wm) * K.dz];
      this.flaeche([P(w0, ri, a1), P(w1, ri, a1), P(w1, ro, a1), P(w0, ro, a1)], n, uv); this.flaeche([P(w0, ro, a0), P(w1, ro, a0), P(w1, ro, a1), P(w0, ro, a1)], rad, uv); this.flaeche([P(w0, ri, a0), P(w1, ri, a0), P(w1, ri, a1), P(w0, ri, a1)], rad.map(v => -v), uv);
    }
  }
  // ausgefüllter Halbkreis; teil: Anteil der Zelle [v0, v1], Breite = ganze Zelle
  halbkreis(K, s, y, r, ab, zelle, teil = [0, 1], teile = 12) {
    const Z = this.z[zelle], e = [], uv = [], re = K.dx * K.nz - K.dz * K.nx > 0 ? 1 : -1; for (let i = 0; i <= teile; i++) { const w = i / teile * Math.PI, c = -Math.cos(w), d = Math.sin(w), [x, z] = K.P(s + c * r, ab); e.push([x, y + d * r, z]); uv.push([Z.u0 + (Z.u1 - Z.u0) * (0.5 + re * c / 2), Z.v0 + (Z.v1 - Z.v0) * (teil[0] + (teil[1] - teil[0]) * d)]); }
    this.flaeche(e, [K.nx, 0, K.nz], uv);
  }
  ring(K, s, y, ri, ro, a1, zelle, teile = 20) {   // runder Steinrahmen
    const P = (w, r, ab) => { const [x, z] = K.P(s + Math.cos(w) * r, ab); return [x, y + Math.sin(w) * r, z]; };
    for (let i = 0; i < teile; i++) { const w0 = i / teile * 6.28319, w1 = (i + 1) / teile * 6.28319, wm = (w0 + w1) / 2, f = this.stein(zelle, ro * 0.32, ro - ri, s + i), uv = [[f[0], f[1]], [f[2], f[1]], [f[2], f[3]], [f[0], f[3]]]; this.flaeche([P(w0, ri, a1), P(w1, ri, a1), P(w1, ro, a1), P(w0, ro, a1)], [K.nx, 0, K.nz], uv); this.flaeche([P(w0, ro, 0), P(w1, ro, 0), P(w1, ro, a1), P(w0, ro, a1)], [Math.cos(wm) * K.dx, Math.sin(wm), Math.cos(wm) * K.dz], uv); }
  }
}

// ---------------------------------------------------------------- Bauteile
function fenster(f, K, w, nr) {
  const b = w.b / 2, R = RH.rahmen, y0 = w.y, y1 = w.y + w.h, s = w.s, o = 'ocker';
  if (w.klein) { for (const [a, c, u, v] of [[-b - 0.09, b + 0.09, y0 - 0.09, y0], [-b - 0.09, b + 0.09, y1, y1 + 0.09], [-b - 0.09, -b, y0, y1], [b, b + 0.09, y0, y1]]) f.quader(K, s + a, s + c, u, v, 0, 0.03, 'weiss'); return; }
  f.quader(K, s - b - R, s - b, y0, y1, 0, OCKER_T, o); f.quader(K, s + b, s + b + R, y0, y1, 0, OCKER_T, o);
  f.quader(K, s - b - R - 0.09, s + b + R + 0.09, y0 - 0.17, y0, 0, 0.14, o);   // Sohlbank
  f.quader(K, s - b - R - 0.05, s + b + R + 0.05, y1, y1 + 0.2, 0, OCKER_T + 0.02, o);   // Sturz mit Ohren
  if (w.bogen) { f.bogen(K, s, y1 + 0.2, b - 0.06, b + R - 0.02, 0, OCKER_T, o); f.halbkreis(K, s, y1 + 0.2, b - 0.05, 0.02, 'blind'); f.quader(K, s - 0.11, s + 0.11, y1 + 0.2 + b - 0.16, y1 + 0.2 + b + R + 0.07, 0, OCKER_T + 0.05, o); }
  if (w.laden) for (const sg of [-1, 1]) {   // Läden; einzelne fehlen oder hängen schief (Krieg)
    const z = hash(nr, sg, 21); if (z < 0.06) continue; const a = sg < 0 ? s - b - R - 0.03 - RH.laden : s + b + R + 0.03;
    f.quader(K, a, a + RH.laden, y0 - 0.02, y1 + 0.02, 0.03, 0.08, 'laden', { bild: true, dreh: z > 0.95 ? sg * 0.13 : 0 });
  }
}
// Eckquader an der Grundrissecke i: auf beiden Kanten abwechselnd lang und kurz
function eckquader(f, ring, i, yo, yu = G - 0.5, lang = 0.95, kurz = 0.58) {
  const n = ring.length, A = kante(ring, (i + n - 1) % n), B = kante(ring, i), H = 0.46, anz = Math.floor((yo - yu) / H);
  for (let j = 0; j < anz; j++) { const a = Math.min(j & 1 ? lang : kurz, A.L), b = Math.min(j & 1 ? kurz : lang, B.L), y = yu + j * H, y1 = y + H - 0.025; f.quader(A, A.L - a, A.L + 0.06, y, y1, 0, 0.06, 'ocker'); f.quader(B, -0.06, b, y, y1, 0, 0.06, 'ocker'); }
}
const gesims = (f, K, s0, s1, y) => { f.leiste(K, s0, s1, y, y + 0.2, 0, 0.1, 'ocker'); f.leiste(K, s0, s1, y + 0.2, y + 0.42, 0, 0.2, 'ocker'); };
// Band unter der Dachschräge: von (s0, y0) nach (s1, y1), Höhe h senkrecht
function schraegband(f, K, s0, y0, s1, y1, h = 0.46, ab = 0.07) {
  const n = Math.ceil(Math.abs(s1 - s0) / 1.2), P = (s, y, a) => { const [x, z] = K.P(s, a); return [x, y, z]; };
  for (let i = 0; i < n; i++) { const a = s0 + (s1 - s0) * i / n, b = s0 + (s1 - s0) * (i + 1) / n, ya = y0 + (y1 - y0) * i / n, yb = y0 + (y1 - y0) * (i + 1) / n, u = f.stein('ocker', Math.abs(b - a), h, i * 5.1 + s0), q = [[u[0], u[1]], [u[2], u[1]], [u[2], u[3]], [u[0], u[3]]]; f.flaeche([P(a, ya - h, ab), P(b, yb - h, ab), P(b, yb, ab), P(a, ya, ab)], [K.nx, 0, K.nz], q); f.flaeche([P(a, ya - h, 0), P(b, yb - h, 0), P(b, yb - h, ab), P(a, ya - h, ab)], [0, -1, 0], q); }
}
// Gaube auf der Dachschräge über der Wand K: Front t m hinter der Wand
function gaube(f, K, s, yWand, steigung) {
  const t = 1.25, b = 0.72, y0 = yWand + steigung * t - 0.1, y1 = y0 + 1.32, first = y1 + 0.42, P = (q, y, a) => { const [x, z] = K.P(q, -a); return [x, y, z]; }, tief = y => (y - yWand) / steigung, n = [K.nx, 0, K.nz], W = f.stein('weiss', 0.7, 0.7, s), w4 = [[W[0], W[1]], [W[2], W[1]], [W[2], W[3]], [W[0], W[3]]], w3 = w4.slice(0, 3);
  f.flaeche([P(s - b, y0, t), P(s + b, y0, t), P(s + b, y1, t), P(s - b, y1, t)], n, w4); f.flaeche([P(s - b, y1, t), P(s + b, y1, t), P(s, first, t)], n, w3);
  const V = { ...K, P: (q, ab = 0) => K.P(q, ab - t) }; f.quader(V, s - 0.5, s + 0.5, y0 + 0.22, y1 - 0.1, 0, 0.03, 'gaube', { bild: true });
  for (const sg of [-1, 1]) {
    f.flaeche([P(s + sg * b, y0, t), P(s + sg * b, y1, t), P(s + sg * b, y1, tief(y1))], [K.dx * sg, 0, K.dz * sg], w3);
    const u = f.ganz('ziegel'), ue = b + 0.16, yt = y1 - 0.09, l = Math.hypot(ue, first - yt), nn = [K.dx * sg * (first - yt) / l, ue / l, K.dz * sg * (first - yt) / l];
    f.flaeche([P(s + sg * ue, yt, t - 0.2), P(s + sg * ue, yt, tief(yt)), P(s, first + 0.02, tief(first)), P(s, first + 0.02, t - 0.2)], nn, [[u[0], u[1]], [u[2], u[1]], [u[2], u[3]], [u[0], u[3]]]);
    f.flaeche([P(s + sg * ue, yt - 0.1, t - 0.2), P(s + sg * ue, yt, t - 0.2), P(s, first + 0.02, t - 0.2), P(s, first - 0.08, t - 0.2)], n, w4);
  }
}
const schneefang = (f, K, s0, s1, yWand, steigung, t) => { const y = yWand + steigung * t + 0.02, V = { ...K, P: (q, ab = 0) => K.P(q, ab - t) }; for (const d of [0, 0.13]) f.leiste(V, s0, s1, y + d, y + d + 0.035, 0, 0.035, 'metall'); for (let s = s0; s <= s1; s += 0.9) f.quader(V, s, s + 0.04, y - 0.14, y + 0.2, -0.02, 0.02, 'metall'); };

// Alle Zierteile → Mesh. o: Ort aus gemeinsam/sonderhaeuser.mjs einrichtungsOrte (ring), y0(x, z): Geländehöhe
export function rathausBauen(o, y0) {
  const { t, z } = blatt(), f = new Formen(z), ring = o.ring, K = k => kante(ring, k), boden = (k, s, ab = 0.4) => { const [x, zz] = K(k).P(s, ab); return y0(x, zz); };
  rathausFenster(ring).forEach((w, i) => fenster(f, w.s === RH_MITTE ? { ...K(4), P: (s, ab = 0) => K(4).P(s, ab + VOR) } : K(w.k), w, i));
  for (const i of [4, 23]) eckquader(f, ring, i, 7.25); eckquader(f, ring, 9, 7.25); eckquader(f, ring, 11, 6.2, G - 1.2);   // Ostflügel, Südwestecke, Westende
  for (const i of [1, 2]) eckquader(f, ring, i, 10.0, G - 0.5, 0.72, 0.45);   // Turm
  for (const k of [3, 23]) gesims(f, K(k), 0, K(k).L, 7.2); gesims(f, K(19), 0, 19.9, 7.2); gesims(f, K(10), 0, K(10).L, 6.2); for (const k of [14, 18]) gesims(f, K(k), 0, K(k).L, 6.2); for (const k of [0, 1, 2]) gesims(f, K(k), k ? -0.02 : 0, K(k).L, 9.9);
  // Giebel: Südseite (Mitte über dem Vorbau), Nordseite, Westseite (nur über dem Nachbarhaus)
  const M = { ...K(4), P: (s, ab = 0) => K(4).P(s, ab + VOR) }, N = K(22), W = K(12), st = 0.558; schraegband(f, M, 0, 7.9, RH_MITTE, 12.18); schraegband(f, M, 15.34, 7.9, RH_MITTE, 12.18); schraegband(f, N, N.L, 7.9, 3.46, 12.18); schraegband(f, N, -4.1, 7.95, 3.46, 12.18); schraegband(f, W, 0, 7.1, W.L / 2, 10.85); schraegband(f, W, W.L, 7.1, W.L / 2, 10.85);
  for (const [k, s, y] of [[M, RH_MITTE, 9.35], [N, 3.46, 9.35], [W, W.L / 2, 8.5]]) { f.halbkreis(k, s, y, 0.56, 0.045, 'halbrund'); f.bogen(k, s, y, 0.54, 0.76, 0, 0.07, 'ocker'); f.quader(k, s - 0.84, s + 0.84, y - 0.16, y, 0, 0.12, 'ocker'); f.quader(k, s - 0.1, s + 0.1, y + 0.5, y + 0.84, 0, 0.12, 'ocker'); }
  // Turm: Uhr, Schriftzug, Rundfenster an den Seiten, Bogentor mit Schild
  const T = K(RH.turm), m = T.L / 2; f.quader(T, m - 1.02, m + 1.02, 6.95, 8.99, 0, 0.05, 'uhr', { bild: true, seiten: false }); f.quader(T, m - 1.32, m + 1.32, 6.1, 6.6, 0, 0.04, 'schrift', { bild: true, seiten: false });
  for (const [k, s] of [[2, 1.5], [0, 0.3]]) { const S = K(k); f.quader(S, s - 0.4, s + 0.4, 8.35, 9.15, 0, 0.03, 'rund', { bild: true, seiten: false }); f.ring(S, s, 8.75, 0.38, 0.56, 0.07, 'ocker'); }
  const gT = boden(RH.turm, m), kaempfer = gT + 1.85, r = 0.95; f.quader(T, m - r, m + r, gT - 0.1, kaempfer, 0, 0.03, 'tor', { bild: true, seiten: false }); f.halbkreis(T, m, kaempfer, r, 0.03, 'tor', [0.5, 1]);
  for (const sg of [-1, 1]) { const a = sg < 0 ? m - r - 0.3 : m + r; for (let j = 0; j < 4; j++) f.quader(T, a, a + 0.3, gT - 0.1 + j * 0.4875, gT - 0.1 + (j + 1) * 0.4875 - 0.015, 0, 0.2, 'granit'); f.quader(T, a - 0.05, a + 0.35, kaempfer - 0.14, kaempfer + 0.02, 0, 0.25, 'granit'); }
  f.bogen(T, m, kaempfer, r, r + 0.3, 0, 0.2, 'granit', 11); f.quader(T, m - 0.13, m + 0.13, kaempfer + r - 0.06, kaempfer + r + 0.42, 0, 0.26, 'granit'); f.quader(T, m - r - 0.45, m + r + 0.45, gT - 0.3, gT + 0.1, 0, 0.75, 'granit');
  f.quader(T, m - 0.36, m + 0.36, kaempfer + r + 0.46, kaempfer + r + 1.32, 0.02, 0.07, 'wappen', { bild: true, seiten: false });
  // Vorbau am Giebel: Eckpfeiler, Gitterfenster
  const V = K(6), yo = 1.85; for (const i of [6, 7]) { const A = K(i - 1), B = K(i); f.quader(A, A.L - 0.34, A.L + 0.07, G - 0.8, yo, 0, 0.07, 'ocker'); f.quader(B, -0.07, 0.34, G - 0.8, yo, 0, 0.07, 'ocker'); }
  f.quader(V, 0.34, V.L - 0.34, G - 0.8, G + 0.75, 0, 0.05, 'ocker'); f.leiste(V, 0, V.L, yo - 0.28, yo, 0, 0.09, 'ocker'); f.quader(V, 0.42, V.L - 0.42, G + 0.85, yo - 0.36, 0, 0.03, 'gitter', { bild: true });
  for (const [k, a, b] of [[5, 0.3, 1.1], [7, 0.38, 1.18]]) f.quader(K(k), a, b, G + 0.85, yo - 0.36, 0, 0.03, 'gitter', { bild: true });
  // Eingang im Langbau: Bogentür aus Holz mit gelber Einfassung und zwei Stufen
  const L = K(10), sT = 1.6 + RH.tuerAchse * 2.9, gL = Math.max(boden(10, sT), G - 0.6) + 0.3, kL = gL + 1.75; f.quader(L, sT - 0.6, sT + 0.6, gL, kL, 0, 0.03, 'holztuer', { bild: true, seiten: false }); f.halbkreis(L, sT, kL, 0.6, 0.03, 'holztuer', [0.6, 1]);
  for (const a of [sT - 0.82, sT + 0.6]) f.quader(L, a, a + 0.22, gL - 0.3, kL, 0, 0.1, 'ocker'); f.bogen(L, sT, kL, 0.6, 0.82, 0, 0.1, 'ocker'); f.quader(L, sT - 1.1, sT + 1.1, gL - 0.7, gL - 0.15, 0, 1.1, 'granit'); f.quader(L, sT - 0.95, sT + 0.95, gL - 0.4, gL, 0, 0.75, 'granit');
  for (let i = 0; i < 7; i++) gaube(f, L, 3.05 + i * 4.35, 6.97, 0.606);
  for (const [k, a, b] of [[3, 0.8, 9.8], [23, 0.4, 20]]) schneefang(f, K(k), a, b, 7.95, st, 0.9); schneefang(f, L, 0.4, 32.5, 6.97, 0.606, 0.55);
  // Regenrohre
  for (const [k, s, y] of [[3, 8.98, 7.2], [23, 1.15, 7.2], [10, 31.7, 6.2], [19, 0.4, 7.2]]) f.quader(K(k), s, s + 0.1, boden(k, s) - 0.1, y, 0.04, 0.14, 'metall');
  // Turmspitze: Stange mit Kugel
  const spitze = { k: 99, dx: T.dx, dz: T.dz, nx: T.nx, nz: T.nz, P: (s, ab = 0) => { const [x, zz] = T.P(m + s, ab - 2.05); return [x, zz]; } }; f.quader(spitze, -0.03, 0.03, 14.5, 15.75, -0.03, 0.03, 'dunkel', { hinten: true }); f.quader(spitze, -0.13, 0.13, 14.95, 15.2, -0.13, 0.13, 'metall', { hinten: true });
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(f.p, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(f.n, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(f.uv, 2)); g.setIndex(f.i); g.computeBoundingSphere();
  if (!MAT) { MAT = new THREE.MeshStandardMaterial({ map: t, roughness: 0.88, metalness: 0, alphaTest: 0.5 }); MAT.customProgramCacheKey = () => 'rathaus'; MAT = schnittAnwenden(MAT); }
  const netz = new THREE.Mesh(g, MAT); netz.name = 'rathaus'; netz.castShadow = netz.receiveShadow = true; return netz;
}
let MAT = null;

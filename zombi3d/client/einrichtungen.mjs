// 13.12. Einrichtungen (Gregor: „mehr Abwechslung, Grafik sparsam“): Zutaten an wenigen echten Gebäuden, nach Karten/Luftbild (zombi3d-quellen/einrichtungen/befund-2026-12-13.md).
//   Feuerwehr: rote Rolltore, rot-weißer Schlauchturm (4 × 18 m), rotes Vordach, Schriftband. Rathaus: blau-weiß gestreifte Fensterläden, Geranienkästen,
//   Pflaster, Poller, Pflanzkübel, Café-Schirme auf dem Platz. Kaufhaus (erfundener Name „Kleiderhaus“): Schild, rote Markisen, Reihen von Einkaufswagen.
// Welche Häuser, steht in EINER Tabelle (gemeinsam/sonderhaeuser.mjs, Feld zusatz); Wandfarbe/Klinker macht gemeinsam/hausstil.mjs. Wie client/werbung.mjs: ein kleiner
// Canvas-Atlas (einmal gebaut), je Weltkachel EIN Netz (ein Zeichenaufruf), keine Kollision, nur in der Nähe (Ebene 'klein'). Alles erfunden, keine echten Marken.
import * as THREE from 'three';
import { schnittAnwenden } from './innenschnitt.mjs';
import { kachelNr } from '../gemeinsam/kacheln.mjs';
import { einrichtungsOrte } from '../gemeinsam/sonderhaeuser.mjs';
import { imRing, naechsterAufLinie } from '../gemeinsam/orte.mjs';
import { Raster } from '../gemeinsam/raster.mjs';
import { rahmen } from '../gemeinsam/karte.mjs';
import { mitMassen } from '../gemeinsam/fahrzeuge.mjs';
import { Hindernisse } from '../gemeinsam/hindernisse.mjs';

const SCHRIFT = 'system-ui, "Segoe UI", Roboto, Arial, sans-serif';
const hash = (x, z, s = 0) => { const v = Math.sin(x * 12.9898 + z * 78.233 + s * 37.719) * 43758.5453; return v - Math.floor(v); };

// ---------------------------------------------------------------- Atlas (1024 × 1024, alles selbst gezeichnet)
// [x, y, w, h] je Zelle; einfarbige Zellen (16 × 16) ganz unten
const ZELLEN = {
  tor: [0, 0, 256, 256], pflaster: [256, 0, 256, 256], turm: [512, 0, 128, 512], laden: [640, 0, 64, 128], kasten: [704, 0, 128, 64], markise: [832, 0, 128, 128], ecke: [968, 0, 48, 512],
  wagen: [704, 132, 128, 64], schirm: [832, 132, 128, 128], sf1: [0, 260, 256, 128], sf2: [260, 260, 256, 128], fband: [0, 392, 256, 64], bankglas: [260, 392, 256, 64],
  schild: [0, 520, 512, 128], kbname: [520, 520, 400, 64], bankt: [520, 590, 128, 128], fwnord: [0, 660, 512, 32], umrahmung: [660, 590, 64, 64], bogen: [730, 590, 64, 32],
  lamelle: [660, 660, 128, 64], uhr: [800, 590, 64, 64], stein: [800, 660, 32, 32],
};
const FLACH = { rot: '#a82a24', weiss: '#ecebe6', grau: '#7d8288', dunkel: '#2a2c2e', gruen: '#3f6b35', holz: '#8a6a45', dach: '#4a4d52', erde: '#3a2d22', beton: '#a9a79f', blau: '#2a5fa8', ocker: '#dea63c', orange: '#e15a28', bankrot: '#b3141c', hellgrau: '#b9b7b0', metall: '#5c6168' };
const FLACH_NAMEN = Object.keys(FLACH);
let ATLAS = null;
function atlas() {
  if (ATLAS) return ATLAS;
  const c = document.createElement('canvas'); c.width = c.height = 1024; const g = c.getContext('2d'), zellen = new Map();
  const zelle = (n, x, y, w, h) => zellen.set(n, { u0: (x + 1) / 1024, u1: (x + w - 1) / 1024, v0: 1 - (y + h - 1) / 1024, v1: 1 - (y + 1) / 1024 });
  const bei = (n, f) => { const [x, y, w, h] = ZELLEN[n]; g.save(); g.translate(x, y); g.beginPath(); g.rect(0, 0, w, h); g.clip(); f(w, h); g.restore(); zelle(n, x, y, w, h); };
  FLACH_NAMEN.forEach((n, i) => { g.fillStyle = FLACH[n]; g.fillRect(i * 20, 1000, 16, 16); zellen.set(n, { u0: (i * 20 + 8) / 1024, u1: (i * 20 + 8.01) / 1024, v0: 1 - 1008 / 1024, v1: 1 - 1008.01 / 1024 }); });
  bei('tor', (w, h) => {   // Rolltor: Lamellen, oben eine Reihe kleiner Fenster
    g.fillStyle = '#b3261e'; g.fillRect(0, 0, w, h); for (let y = 0; y < h; y += 10) { g.fillStyle = 'rgba(0,0,0,0.22)'; g.fillRect(0, y + 8, w, 2); g.fillStyle = 'rgba(255,255,255,0.08)'; g.fillRect(0, y, w, 2); }
    g.fillStyle = '#1b2530'; for (let i = 0; i < 4; i++) g.fillRect(14 + i * 60, 22, 48, 20); g.fillStyle = '#e8e4da'; g.fillRect(0, 0, w, 7); g.fillRect(0, 0, 7, h); g.fillRect(w - 7, 0, 7, h);
  });
  bei('turm', (w, h) => {   // Schlauchturm: orange, oben ein weißes Band mit zwei kleinen roten Schilden (neutral), darunter Schlitzfenster
    g.fillStyle = '#e15a28'; g.fillRect(0, 0, w, h); g.fillStyle = 'rgba(0,0,0,0.1)'; for (let y = 0; y < h; y += 16) g.fillRect(0, y, w, 1);
    g.fillStyle = '#f2efe8'; g.fillRect(0, 22, w, 56);
    for (const x of [32, 96]) { g.fillStyle = '#b3141c'; g.beginPath(); g.moveTo(x - 14, 28); g.lineTo(x + 14, 28); g.lineTo(x + 14, 52); g.quadraticCurveTo(x + 14, 66, x, 72); g.quadraticCurveTo(x - 14, 66, x - 14, 52); g.closePath(); g.fill(); g.fillStyle = '#f2efe8'; g.fillRect(x - 2, 34, 4, 28); g.fillRect(x - 8, 44, 16, 4); }
    g.fillStyle = '#2b2f33'; for (let i = 0; i < 3; i++) g.fillRect(24 + i * 34, 130, 14, 80); g.fillRect(40, 440, 48, 70);
  });
  bei('laden', (w, h) => {   // blau-weiß diagonal gestreift (bayerisch)
    g.fillStyle = '#f4f4f1'; g.fillRect(0, 0, w, h); g.fillStyle = '#2a63ad'; for (let k = -h; k < w + h; k += 32) { g.beginPath(); g.moveTo(k, h); g.lineTo(k + 16, h); g.lineTo(k + 16 + h, 0); g.lineTo(k + h, 0); g.fill(); }
    g.strokeStyle = '#d8d6cf'; g.lineWidth = 4; g.strokeRect(2, 2, w - 4, h - 4);
  });
  bei('kasten', (w, h) => {   // Blumenkasten mit roten Geranien
    g.fillStyle = '#4c6f2f'; g.fillRect(0, 0, w, h * 0.5); for (let i = 0; i < 40; i++) { g.fillStyle = hash(i, 1) < 0.75 ? '#d4141f' : '#ee3a44'; g.beginPath(); g.arc(4 + hash(i, 2) * (w - 8), 5 + hash(i, 3) * h * 0.3, 5 + hash(i, 4) * 3, 0, 2 * Math.PI); g.fill(); }
    g.fillStyle = '#6a4a2c'; g.fillRect(0, h * 0.5, w, h * 0.5); g.fillStyle = 'rgba(0,0,0,0.25)'; g.fillRect(0, h * 0.5, w, 3);
  });
  bei('markise', (w, h) => { for (let i = 0; i < 8; i++) { g.fillStyle = i % 2 ? '#f1ece0' : '#b3261e'; g.fillRect(i * w / 8, 0, w / 8 + 1, h); } });
  bei('pflaster', (w, h) => {   // sehr helles, fast weiß-beiges Pflaster, 3 × 3 m: Platten 75 × 75 cm
    g.fillStyle = '#d6d0c2'; g.fillRect(0, 0, w, h);
    for (let i = 0; i < 4; i++) for (let j = 0; j < 4; j++) { const t = 0.96 + hash(i, j, 5) * 0.08; g.fillStyle = `rgb(${Math.round(232 * t)},${Math.round(227 * t)},${Math.round(214 * t)})`; g.fillRect(i * 64 + 2, j * 64 + 2, 60, 60); }
    g.fillStyle = '#aaa396'; for (let i = 0; i <= 4; i++) { g.fillRect(i * 64 - 1, 0, 2, h); g.fillRect(0, i * 64 - 1, w, 2); }
  });
  bei('ecke', (w, h) => {   // Eckquader: abwechselnd lange und kurze gelbe Steine auf weißer Wand (32 Reihen)
    g.fillStyle = '#ece9df'; g.fillRect(0, 0, w, h); for (let i = 0; i < 32; i++) { const lang = i % 2 === 0, bw = lang ? w : w * 0.62; g.fillStyle = '#dea63c'; g.fillRect(0, i * 16 + 1, bw, 14); g.fillStyle = 'rgba(0,0,0,0.12)'; g.fillRect(0, i * 16 + 13, bw, 2); }
  });
  bei('umrahmung', (w, h) => {   // Fensterumrahmung: gelber Rand, innen schmale weiße Leiste, Mitte durchsichtig
    g.fillStyle = '#dea63c'; g.fillRect(0, 0, w, h); g.fillStyle = '#f4f2ea'; g.fillRect(10, 10, w - 20, h - 20); g.clearRect(13, 13, w - 26, h - 26);
  });
  bei('bogen', (w, h) => { g.clearRect(0, 0, w, h); g.fillStyle = '#dea63c'; g.beginPath(); g.arc(w / 2, h, w / 2 - 1, Math.PI, 2 * Math.PI); g.fill(); g.fillStyle = '#f0d58f'; g.beginPath(); g.arc(w / 2, h, w / 2 - 12, Math.PI, 2 * Math.PI); g.fill(); });
  bei('uhr', (w, h) => { g.fillStyle = '#dea63c'; g.beginPath(); g.arc(w / 2, h / 2, w / 2 - 1, 0, 2 * Math.PI); g.fill(); g.fillStyle = '#f4f2ea'; g.beginPath(); g.arc(w / 2, h / 2, w / 2 - 6, 0, 2 * Math.PI); g.fill(); g.strokeStyle = '#222'; g.lineWidth = 3; g.beginPath(); g.moveTo(w / 2, h / 2); g.lineTo(w / 2, 14); g.moveTo(w / 2, h / 2); g.lineTo(w / 2 + 14, h / 2 + 8); g.stroke(); });
  bei('stein', (w, h) => { g.fillStyle = '#b9b7b0'; g.fillRect(0, 0, w, h); g.fillStyle = 'rgba(0,0,0,0.12)'; g.fillRect(0, 0, 3, h); });
  const puppen = (w, h, art) => {   // dunkle Schaufensterscheibe, Spiegelung, dahinter Kleiderständer oder Schaufensterpuppen
    const v = g.createLinearGradient(0, 0, w * 0.4, h); v.addColorStop(0, '#2b333b'); v.addColorStop(1, '#10151a'); g.fillStyle = v; g.fillRect(0, 0, w, h);
    if (art === 1) { g.strokeStyle = '#6b7279'; g.lineWidth = 3; g.beginPath(); g.moveTo(10, h * 0.28); g.lineTo(w - 10, h * 0.28); g.stroke(); for (let i = 0; i < 14; i++) { g.fillStyle = ['#8a2e3a', '#3a5a82', '#d9d3c4', '#4b6b4a', '#c9a14a'][i % 5]; g.fillRect(14 + i * (w - 28) / 14, h * 0.28, 11, h * 0.4); } }
    else for (let i = 0; i < 3; i++) { const x = w * (0.2 + i * 0.3); g.fillStyle = ['#c9c2b4', '#8a2e3a', '#3a5a82'][i]; g.fillRect(x - 11, h * 0.34, 22, h * 0.34); g.fillStyle = '#d6cfc0'; g.beginPath(); g.arc(x, h * 0.26, 8, 0, 2 * Math.PI); g.fill(); g.fillStyle = '#555'; g.fillRect(x - 2, h * 0.68, 4, h * 0.2); }
    g.fillStyle = 'rgba(190,215,240,0.10)'; g.beginPath(); g.moveTo(0, h); g.lineTo(w * 0.35, 0); g.lineTo(w * 0.55, 0); g.lineTo(w * 0.2, h); g.fill();
    g.strokeStyle = '#8c9298'; g.lineWidth = 5; g.strokeRect(1, 1, w - 2, h - 2);
  };
  bei('sf1', (w, h) => puppen(w, h, 1)); bei('sf2', (w, h) => puppen(w, h, 2));
  bei('fband', (w, h) => { const v = g.createLinearGradient(0, 0, 0, h); v.addColorStop(0, '#3a4650'); v.addColorStop(1, '#1d252c'); g.fillStyle = v; g.fillRect(0, 0, w, h); g.fillStyle = '#9aa1a7'; for (let x = 0; x <= w; x += w / 4) g.fillRect(x - 2, 0, 4, h); g.fillStyle = 'rgba(190,215,240,0.12)'; g.fillRect(w * 0.1, 0, w * 0.15, h); });
  bei('bankglas', (w, h) => { const v = g.createLinearGradient(0, 0, w, h); v.addColorStop(0, '#24313b'); v.addColorStop(1, '#0d1419'); g.fillStyle = v; g.fillRect(0, 0, w, h); g.fillStyle = '#12161a'; for (let x = 0; x <= w; x += w / 3) g.fillRect(x - 2, 0, 5, h); g.fillRect(0, 0, w, 3); g.fillRect(0, h - 3, w, 3); g.fillStyle = 'rgba(190,215,240,0.14)'; g.fillRect(w * 0.15, 0, w * 0.1, h); });
  bei('bankt', (w, h) => { g.fillStyle = '#10161b'; g.fillRect(0, 0, w, h); g.fillStyle = '#1d2a34'; g.fillRect(8, 8, w / 2 - 12, h - 8); g.fillRect(w / 2 + 4, 8, w / 2 - 12, h - 8); g.fillStyle = '#9aa1a7'; g.fillRect(w / 2 - 14, h * 0.45, 4, 20); g.fillRect(w / 2 + 10, h * 0.45, 4, 20); });
  bei('kbname', (w, h) => { g.fillStyle = '#14191e'; g.fillRect(0, 0, w, h); g.fillStyle = '#f2efe8'; g.font = `800 ${h * 0.62}px ${SCHRIFT}`; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText('Kreisbank', w / 2, h * 0.54, w - 30); });
  bei('schild', (w, h) => {   // erfundenes Kaufhaus: dunkel, helle Schrift
    g.fillStyle = '#23272c'; g.fillRect(0, 0, w, h); g.strokeStyle = '#aab0b6'; g.lineWidth = 3; g.strokeRect(6, 6, w - 12, h - 12);
    g.fillStyle = '#f2efe8'; g.font = `800 ${h * 0.56}px ${SCHRIFT}`; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText('Kleiderhaus', w / 2, h * 0.53, w - 40);
  });
  bei('fwnord', (w, h) => { g.fillStyle = '#e15a28'; g.fillRect(0, 0, w, h); g.fillStyle = '#ffffff'; g.font = `900 ${h * 0.8}px ${SCHRIFT}`; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText('FEUERWACHE NORD', w / 2, h * 0.54, w - 20); });
  bei('lamelle', (w, h) => { g.fillStyle = '#3b4046'; g.fillRect(0, 0, w, h); for (let y = 0; y < h; y += 8) { g.fillStyle = '#2a2e33'; g.fillRect(0, y + 5, w, 3); g.fillStyle = 'rgba(255,255,255,0.07)'; g.fillRect(0, y, w, 1); } });
  bei('wagen', (w, h) => {   // Drahtgitter mit durchsichtigen Maschen
    g.clearRect(0, 0, w, h); g.strokeStyle = '#c9ced2'; g.lineWidth = 3; for (let x = 4; x < w; x += 12) { g.beginPath(); g.moveTo(x, 0); g.lineTo(x, h); g.stroke(); } for (let y = 4; y < h; y += 14) { g.beginPath(); g.moveTo(0, y); g.lineTo(w, y); g.stroke(); }
    g.lineWidth = 6; g.strokeRect(1, 1, w - 2, h - 2);
  });
  bei('schirm', (w, h) => { for (let i = 0; i < 8; i++) { g.fillStyle = i % 2 ? '#f1ece0' : '#2a63ad'; g.fillRect(i * w / 8, 0, w / 8 + 1, h); } });
  const bild = new THREE.CanvasTexture(c); bild.colorSpace = THREE.SRGBColorSpace; bild.anisotropy = 4;
  return (ATLAS = { bild, zellen });
}

// ---------------------------------------------------------------- Geometrie (Vierecke, Kästen, Säulen, Kegel) in Weltlage
class Bau {
  constructor() { this.p = []; this.n = []; this.uv = []; this.i = []; }
  // a, b, c, d: Ecken (gegen den Uhrzeigersinn von vorn gesehen), z: Zelle; u/v: optional (Kachelwiederholung 0..1 in der Zelle) als [u0, v0, u1, v1] Anteile
  viereck(a, b, c, d, z, flach = false, t = [0, 0, 1, 1]) {
    const k = this.p.length / 3, e1 = [b[0] - a[0], b[1] - a[1], b[2] - a[2]], e2 = [d[0] - a[0], d[1] - a[1], d[2] - a[2]];
    let nx = e1[1] * e2[2] - e1[2] * e2[1], ny = e1[2] * e2[0] - e1[0] * e2[2], nz = e1[0] * e2[1] - e1[1] * e2[0]; const l = Math.hypot(nx, ny, nz) || 1; nx /= l; ny /= l; nz /= l;
    const U = (s, w) => z.u0 + (z.u1 - z.u0) * (t[0] + (t[2] - t[0]) * s), V = (s, w) => z.v0 + (z.v1 - z.v0) * (t[1] + (t[3] - t[1]) * w);
    const uv = flach ? [[(z.u0 + z.u1) / 2, (z.v0 + z.v1) / 2], [(z.u0 + z.u1) / 2, (z.v0 + z.v1) / 2], [(z.u0 + z.u1) / 2, (z.v0 + z.v1) / 2], [(z.u0 + z.u1) / 2, (z.v0 + z.v1) / 2]]
      : [[U(0, 0), V(0, 0)], [U(1, 0), V(1, 0)], [U(1, 1), V(1, 1)], [U(0, 1), V(0, 1)]];
    [a, b, c, d].forEach((e, i) => { this.p.push(e[0], e[1], e[2]); this.n.push(nx, ny, nz); this.uv.push(uv[i][0], uv[i][1]); });
    this.i.push(k, k + 1, k + 2, k, k + 2, k + 3);
  }
  // Kasten in Weltlage: Mitte (x, z), Blickrichtung n (zur „Vorderseite“), Breite b (quer), Tiefe t (entlang n), y0..y1; Zellen: vorn, Seiten, oben
  kasten(x, z, nx, nz, b, t, y0, y1, vorn, seite = vorn, oben = seite) {
    const rx = nz, rz = -nx, E = (s, d, y) => [x + rx * s * b / 2 + nx * d * t / 2, y, z + rz * s * b / 2 + nz * d * t / 2];
    this.viereck(E(-1, 1, y0), E(1, 1, y0), E(1, 1, y1), E(-1, 1, y1), vorn);   // vorn (von außen gesehen links nach rechts = −r … +r)
    this.viereck(E(1, -1, y0), E(-1, -1, y0), E(-1, -1, y1), E(1, -1, y1), seite);   // hinten
    this.viereck(E(1, 1, y0), E(1, -1, y0), E(1, -1, y1), E(1, 1, y1), seite);   // rechts
    this.viereck(E(-1, -1, y0), E(-1, 1, y0), E(-1, 1, y1), E(-1, -1, y1), seite);   // links
    this.viereck(E(-1, 1, y1), E(1, 1, y1), E(1, -1, y1), E(-1, -1, y1), oben, oben === seite || oben === vorn ? false : false);   // oben
  }
  // Mantel eines (abgestumpften) Kegels, `seiten` Ecken, Radius r0 unten, r1 oben, Bild einmal rundum (oder flach)
  kegel(x, y, z, r0, r1, h, z0, seiten = 8, drehung = 0, flach = false) {
    const k0 = this.p.length / 3, uM = (z0.u0 + z0.u1) / 2, vM = (z0.v0 + z0.v1) / 2, dr = r0 - r1, l = Math.hypot(dr, h) || 1;
    for (let i = 0; i <= seiten; i++) {
      const w = drehung + i / seiten * 2 * Math.PI, c = Math.cos(w), s = Math.sin(w), u = flach ? uM : z0.u0 + (z0.u1 - z0.u0) * i / seiten, nx = c * h / l, ny = dr / l, nz = s * h / l;
      this.p.push(x + c * r0, y, z + s * r0, x + c * r1, y + h, z + s * r1); this.n.push(nx, ny, nz, nx, ny, nz); this.uv.push(u, flach ? vM : z0.v0, u, flach ? vM : z0.v1);
    }
    for (let i = 0; i < seiten; i++) { const a = k0 + i * 2; this.i.push(a, a + 3, a + 1, a, a + 2, a + 3); }
  }
  deckel(x, y, z, r, z0, seiten = 8) {
    const k0 = this.p.length / 3, u = (z0.u0 + z0.u1) / 2, v = (z0.v0 + z0.v1) / 2;
    this.p.push(x, y, z); this.n.push(0, 1, 0); this.uv.push(u, v);
    for (let i = 0; i <= seiten; i++) { const w = i / seiten * 2 * Math.PI; this.p.push(x + Math.cos(w) * r, y, z + Math.sin(w) * r); this.n.push(0, 1, 0); this.uv.push(u, v); }
    for (let i = 0; i < seiten; i++) this.i.push(k0, k0 + i + 2, k0 + i + 1);
  }
  netz(mat) {
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(this.p, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(this.n, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(this.uv, 2));
    g.setIndex(this.i); g.computeBoundingSphere(); return new THREE.Mesh(g, mat);
  }
}

// ---------------------------------------------------------------- Zeichnen je Kachel
export class Einrichtungen {
  constructor({ scene, daten, fenster = [], sparsam = false }) {
    this.scene = scene; this.daten = daten; this.sparsam = sparsam; this.gebaut = new Map(); this.je = new Map(); this.mat = null; this.orte = [];
    const { meta, gelaende, kollision, innen } = daten; if (!daten.hausInfo || !daten.grund) return;
    const R = rahmen(meta), haeuser = Raster.vonRingen(daten.grund ?? []), hindernisse = new Hindernisse(mitMassen(daten.autos ?? []));
    const frei = (x, z) => x > R.xw + 3 && x < R.xe - 3 && z > R.zn + 3 && z < R.zs - 3 && !kollision.blockiert(x, z, 0.3) && !((innen?.hausAn(x, z) ?? -1) >= 0)
      && !hindernisse.trifft(x, z, 0.6) && !haeuser.bei(x, z).some(r => imRing(r, x, z));
    this.gelaende = gelaende; this.frei = frei; this.strassen = (daten.strassen?.strassen ?? []).filter(s => !FUSS.has(s.t));
    this.orte = einrichtungsOrte({ grund: daten.grund, info: daten.hausInfo, fenster, frei });
    for (const o of this.orte) { const [x, , z] = o.F.P(0, 0, 0); const k = kachelNr(meta, x, z); (this.je.get(k) ?? this.je.set(k, []).get(k)).push(o); }
  }
  material() {
    if (this.mat) return this.mat;
    const A = atlas(), mat = new THREE.MeshLambertMaterial({ map: A.bild, alphaTest: 0.5, side: THREE.DoubleSide, emissive: 0xffffff, emissiveMap: A.bild, emissiveIntensity: 0.05 });
    mat.customProgramCacheKey = () => 'einrichtungen'; this.mat = schnittAnwenden(mat); return this.mat;
  }
  // Kachel k bauen (in Häppchen) → Eintrag oder null
  *bauen(k) {
    const orte = this.je.get(k); if (!orte?.length) return null;
    const A = atlas(), Z = A.zellen, b = new Bau(), y0 = (x, z) => this.gelaende.terrainAn(x, z);
    for (const o of orte) {
      yield;
      if (o.art === 'fw') feuerwehr(b, Z, o, y0);
      else if (o.art === 'rh') rathaus(b, Z, o, y0);
      else if (o.art === 'kh') kaufhaus(b, Z, o, y0);
      else if (o.art === 'bk') bank(b, Z, o, y0);
      else if (o.art === 'pl') platz(b, Z, o, y0, this.strassen);
    }
    if (!b.i.length) return null;
    const netz = b.netz(this.material()); netz.name = 'einrichtungen'; netz.castShadow = true; netz.receiveShadow = true; this.scene.add(netz);
    const e = { netz, dreiecke: b.i.length / 3 }; this.gebaut.set(k, e); return e;
  }
  entladen(k) { const e = this.gebaut.get(k); if (!e) return; this.gebaut.delete(k); this.scene.remove(e.netz); e.netz.geometry.dispose(); }
  get dreiecke() { return [...this.gebaut.values()].reduce((a, e) => a + e.dreiecke, 0); }
}
const FUSS = new Set(['footway', 'pedestrian', 'path', 'steps', 'cycleway', 'track']);

// Viereck auf der Wand: von s0 bis s1 (rechts), Höhe yu..yo (absolut), ab Meter vor der Wand
const wandTafel = (b, F, s0, s1, yu, yo, ab, z, t) => b.viereck(F.P(s0, ab, yu), F.P(s1, ab, yu), F.P(s1, ab, yo), F.P(s0, ab, yo), z, false, t);
// Wandfuß an der Stelle s
const fuss = (F, y0, s) => { const [x, , zz] = F.P(s, 0, 0); return y0(x, zz); };
// Umrissorientierung: +1, wenn die Außennormale einer Kante (dz, −dx)/L ist
const umlauf = ring => { let A = 0; for (let k = 0; k < ring.length; k++) { const a = ring[k], c = ring[(k + 1) % ring.length]; A += a[0] * c[1] - c[0] * a[1]; } return A < 0 ? -1 : 1; };
// Tafel auf einem Umrisstück a → c (Außennormale n), von Höhe yu bis yo über Gelände; ab vor der Wand
function kantenTafel(b, y0, a, c, n, yu, yo, ab, z, t) {
  const r = [n[1], -n[0]], rechts = (c[0] - a[0]) * r[0] + (c[1] - a[1]) * r[1] > 0, L = rechts ? a : c, R = rechts ? c : a;
  const P = (q, y) => [q[0] + n[0] * ab, y0(q[0], q[1]) + y, q[1] + n[1] * ab];
  b.viereck(P(L, yu), P(R, yu), P(R, yo), P(L, yo), z, false, t);
}

// ---------------------------------------------------------------- Feuerwache Nord
function feuerwehr(b, Z, o, y0) {
  const F = o.F, nx = F.nx, nz = F.nz, g0 = fuss(F, y0, 0), hf = o.haus.hf ?? 9.3;
  // Schlauchturm am rechten Ende: 4 × 4 m, 18 m, orange mit weißem Band und zwei kleinen roten Schilden; oben dunkler Lamellenaufsatz und Antenne
  const sT = F.sMax - 2.6, [tx, , tz] = F.P(sT, -1.5, 0), gT = fuss(F, y0, sT);
  b.kasten(tx, tz, nx, nz, 4, 4, gT - 0.5, gT + 18, Z.get('turm'), Z.get('turm'), Z.get('grau'));
  b.kasten(tx, tz, nx, nz, 3.2, 3.2, gT + 18, gT + 19.8, Z.get('lamelle'), Z.get('lamelle'), Z.get('dach'));
  b.kegel(tx, gT + 19.8, tz, 0.05, 0.03, 6, Z.get('metall'), 5, 0, true);
  // dunkelgraues Obergeschoss mit waagerechten Lamellen über Toren und Eingang
  wandTafel(b, F, F.sMin + 0.3, sT - 2.3, g0 + 4.55, g0 + hf - 0.3, 0.08, Z.get('lamelle'));
  // Rolltore: 4 × 4,2 m, 5,2 m Mitte-zu-Mitte, rechts der Tür bis zum Turm
  let nTor = 0;
  for (let s = 6.5; s + 2.4 < sT - 2.6 && nTor < 6; s += 5.2, nTor++) {
    const g = fuss(F, y0, s); wandTafel(b, F, s - 2, s + 2, g + 0.02, g + 4.2, 0.07, Z.get('tor'));
    wandTafel(b, F, s - 2.12, s - 2, g + 0.02, g + 4.3, 0.06, Z.get('beton')); wandTafel(b, F, s + 2, s + 2.12, g + 0.02, g + 4.3, 0.06, Z.get('beton'));
  }
  // Glaseingang unter einem großen Flachdach-Vordach (8 × 4,4 m) mit zwei Rundstützen; auf der Stirn weiße Schrift
  wandTafel(b, F, -2.4, 2.4, g0 + 0.02, g0 + 3.6, 0.08, Z.get('bankglas'));
  const [dx, , dz] = F.P(0, 2.2, 0); b.kasten(dx, dz, nx, nz, 8, 4.4, g0 + 3.7, g0 + 4.25, Z.get('fwnord'), Z.get('orange'), Z.get('grau'));
  for (const s of [-3.2, 3.2]) { const [px, , pz] = F.P(s, 3.9, 0); b.kegel(px, g0, pz, 0.2, 0.2, 3.7, Z.get('hellgrau'), 10, 0, true); }
}

// ---------------------------------------------------------------- Rathaus: weiß mit gelben Eckquadern, Umrahmungen, Rundbögen; blau-weiße Läden, rote Geranien
function rathaus(b, Z, o, y0) {
  const F = o.F, hf = o.haus.hf ?? 16.8, fh = hf / (o.haus.etagen || 4), U = umlauf(o.ring), ring = o.ring;
  for (const w of o.fenster) {
    const wx = Math.sin(w.yaw), wz = Math.cos(w.yaw), rx = wz, rz = -wx, B = w.sx, H = w.sy;
    const E = (s, y, d) => [w.x + rx * s + wx * d, y, w.z + rz * s + wz * d], viereck = (s0, s1, y0_, y1, d, zz) => b.viereck(E(s0, y0_, d), E(s1, y0_, d), E(s1, y1, d), E(s0, y1, d), zz);
    viereck(-B / 2 - 0.28, B / 2 + 0.28, w.y - 0.28, w.y + H + 0.28, 0.025, Z.get('umrahmung'));   // breite gelbe Umrahmung, innen weißer Rahmen
    if (Math.floor((w.y - F.zg + 0.5) / fh) === 1) viereck(-B / 2 - 0.28, B / 2 + 0.28, w.y + H + 0.26, w.y + H + 0.26 + (B + 0.56) / 2, 0.025, Z.get('bogen'));   // Rundbogen über den Fenstern des 1. OG
    const lb = 0.5 * B - 0.02;
    for (const sg of [-1, 1]) { const s0 = sg * (B / 2 + 0.3), s1 = sg * (B / 2 + 0.3 + lb), l = Math.min(s0, s1), r = Math.max(s0, s1); viereck(l, r, w.y - 0.02, w.y + H + 0.02, 0.06, Z.get('laden')); }
    if (w.y - F.zg > 0.5) b.kasten(w.x + wx * 0.12, w.z + wz * 0.12, wx, wz, B + 0.16, 0.24, w.y - 0.26, w.y + 0.08, Z.get('kasten'), Z.get('holz'), Z.get('gruen'));
  }
  // Eckquader an den Hausecken (rechte Winkel, beide Kanten ≥ 3 m), abwechselnd lang und kurz
  let n = 0; const m = ring.length;
  for (let k = 0; k < m && n < 24; k++) {
    const p = ring[k], a = ring[(k + m - 1) % m], c = ring[(k + 1) % m], d1 = [a[0] - p[0], a[1] - p[1]], d2 = [c[0] - p[0], c[1] - p[1]], l1 = Math.hypot(...d1), l2 = Math.hypot(...d2);
    if (l1 < 3 || l2 < 3 || Math.abs((d1[0] * d2[0] + d1[1] * d2[1]) / (l1 * l2)) > 0.26) continue;
    n++;
    for (const [q, l, edgeA, edgeB] of [[d1, l1, a, p], [d2, l2, p, c]]) {
      const nn = [U * (edgeB[1] - edgeA[1]) / Math.hypot(edgeB[0] - edgeA[0], edgeB[1] - edgeA[1]), -U * (edgeB[0] - edgeA[0]) / Math.hypot(edgeB[0] - edgeA[0], edgeB[1] - edgeA[1])];
      kantenTafel(b, y0, p, [p[0] + q[0] / l * 0.75, p[1] + q[1] / l * 0.75], nn, 0, hf * 0.6, 0.04, Z.get('ecke'));
    }
  }
}

// ---------------------------------------------------------------- Karl-Lederer-Platz: helles Pflaster, Würfelreihe, Laternen, Kübel, wenige Schirme
function platz(b, Z, o, y0, strassen) {
  const { x0, x1, z0, z1 } = o.platz, frei = o.frei, cs = 3, h = (x, z) => y0(x, z) + 0.04;
  const naheFahrbahn = (x, z, r = 0.2) => strassen.some(s => { const q = naechsterAufLinie(s.p, x, z); return q && q.d < s.b / 2 + r; });
  const ok = (x, z, r = 0.3) => frei(x, z) && frei(x + r, z) && frei(x - r, z) && frei(x, z + r) && frei(x, z - r) && !naheFahrbahn(x, z, 0.4 + r);
  for (let x = x0; x < x1; x += cs) for (let z = z0; z < z1; z += cs) {
    if (![[x + 1.5, z + 1.5], [x + 0.2, z + 0.2], [x + 2.8, z + 0.2], [x + 0.2, z + 2.8], [x + 2.8, z + 2.8]].every(([px, pz]) => frei(px, pz) && !naheFahrbahn(px, pz, 0))) continue;
    b.viereck([x, h(x, z + cs), z + cs], [x + cs, h(x + cs, z + cs), z + cs], [x + cs, h(x + cs, z), z], [x, h(x, z), z], Z.get('pflaster'));
  }
  // lange Reihe einzelner Steinwürfel (0,5 m, hellgrau) entlang der Südkante
  for (let x = x0 + 4; x < x1 - 4; x += 1.5) { const z = z1 - 4; if (ok(x, z, 0.4)) { const y = y0(x, z); b.kasten(x, z, 0, 1, 0.5, 0.5, y, y + 0.5, Z.get('stein'), Z.get('stein'), Z.get('hellgrau')); } }
  // Laternen
  for (const [x, z] of [[x0 + 8, z0 + 8], [x1 - 8, z0 + 10], [(x0 + x1) / 2, z0 + 7], [x0 + 10, z1 - 10], [x1 - 10, z1 - 9]]) if (ok(x, z, 0.5)) {
    const y = y0(x, z); b.kegel(x, y, z, 0.07, 0.05, 4.6, Z.get('metall'), 6, 0, true); b.kasten(x, z, 1, 0, 0.5, 0.5, y + 4.6, y + 4.85, Z.get('hellgrau'), Z.get('dunkel'), Z.get('dunkel'));
  }
  // wenige Pflanzkübel
  for (const [x, z] of [[x0 + 14, z0 + 15], [x1 - 14, z0 + 20], [(x0 + x1) / 2, z1 - 12]]) if (ok(x, z, 0.8)) {
    const y = y0(x, z); b.kegel(x, y, z, 0.55, 0.5, 0.6, Z.get('beton'), 10, 0, true); b.deckel(x, y + 0.6, z, 0.5, Z.get('erde'), 10); b.kegel(x, y + 0.6, z, 0.5, 0.12, 1.0, Z.get('gruen'), 8, 0, true);
  }
  // Café: zwei Schirme mit Tisch und Stühlen
  for (const [x, z] of [[x0 + 24, z0 + 26], [x0 + 29, z0 + 29]]) if (ok(x, z, 1.5)) {
    const y = y0(x, z) + 0.04;
    b.kegel(x, y, z, 0.03, 0.03, 2.35, Z.get('grau'), 5, 0, true); b.kegel(x, y + 2.15, z, 1.45, 0.05, 0.5, Z.get('schirm'), 8, 0.2);
    b.kegel(x, y + 0.74, z, 0.4, 0.4, 0.03, Z.get('weiss'), 10, 0, true); b.deckel(x, y + 0.77, z, 0.4, Z.get('weiss'), 10); b.kegel(x, y, z, 0.04, 0.04, 0.74, Z.get('grau'), 5, 0, true);
    for (let q = 0; q < 4; q++) { const w = q * Math.PI / 2 + 0.4, cx = x + Math.cos(w) * 0.78, cz = z + Math.sin(w) * 0.78; b.kasten(cx, cz, Math.cos(w), Math.sin(w), 0.38, 0.38, y + 0.42, y + 0.46, Z.get('holz')); b.kasten(cx - Math.cos(w) * 0.17, cz - Math.sin(w) * 0.17, Math.cos(w), Math.sin(w), 0.38, 0.04, y + 0.46, y + 0.85, Z.get('holz')); b.kasten(cx, cz, Math.cos(w), Math.sin(w), 0.05, 0.05, y, y + 0.42, Z.get('dunkel')); }
  }
}

// ---------------------------------------------------------------- Kaufhaus „Kleiderhaus“: hell, Flachdach, durchgehende dunkle Schaufenster im EG, Fensterband, dunkles Schild
function kaufhaus(b, Z, o, y0) {
  const F = o.F, ring = o.ring, U = umlauf(ring), m = ring.length;
  for (let k = 0; k < m; k++) {
    const a = ring[k], c = ring[(k + 1) % m], L = Math.hypot(c[0] - a[0], c[1] - a[1]); if (L < 6) continue;
    const n = [U * (c[1] - a[1]) / L, -U * (c[0] - a[0]) / L], mx = (a[0] + c[0]) / 2 + n[0] * 2, mz = (a[1] + c[1]) / 2 + n[1] * 2; if (!o.frei(mx, mz)) continue;   // nur Seiten zur Straße/zum Platz
    const bays = Math.ceil(L / 4);
    for (let i = 0; i < bays; i++) {
      const p = t => [a[0] + (c[0] - a[0]) * t, a[1] + (c[1] - a[1]) * t], A = p(i / bays), C = p((i + 1) / bays);
      kantenTafel(b, y0, A, C, n, 0.15, 3.7, 0.07, Z.get(hash(A[0], A[1], 3) < 0.5 ? 'sf1' : 'sf2'));
      kantenTafel(b, y0, A, C, n, 7.0, 9.4, 0.07, Z.get('fband'));
    }
  }
  const sM = (F.sMin + F.sMax) / 2 + 2, g = fuss(F, y0, sM);
  wandTafel(b, F, sM - 4.5, sM + 4.5, g + 3.95, g + 6.2, 0.1, Z.get('schild')); wandTafel(b, F, sM - 4.62, sM + 4.62, g + 3.85, g + 6.3, 0.08, Z.get('dunkel'));
  // wenige Einkaufswagen-Reihen auf dem Gehweg, parallel zur Wand
  for (const sc of [sM - 17, sM + 9]) {
    const [cx, , cz] = F.P(sc, 2.2, 0); if (![-1.4, 0, 1.4].every(q => { const [x, , z] = F.P(sc + q, 2.2, 0); return o.frei(x, z); })) continue;
    const y = y0(cx, cz), rx = F.nz, rz = -F.nx;
    b.kasten(cx, cz, rx, rz, 0.56, 3.0, y + 0.18, y + 0.9, Z.get('wagen'), Z.get('wagen'), Z.get('wagen'));
    for (const q of [-1.3, 1.3]) { const [x, , z] = F.P(sc + q, 2.2, 0); b.kasten(x, z, rx, rz, 0.4, 0.05, y, y + 0.18, Z.get('dunkel')); }
    const [hx, , hz] = F.P(sc + 1.55, 2.2, 0); b.kasten(hx, hz, rx, rz, 0.58, 0.04, y + 0.92, y + 0.97, Z.get('rot'));
  }
}

// ---------------------------------------------------------------- Kreisbank (erfunden): dunkle Pfosten-Riegel-Fassade, rotes Band in 2,8 m, große Glastür
function bank(b, Z, o, y0) {
  const F = o.F, hf = o.haus.hf ?? 12, g0 = fuss(F, y0, 0), bay = 3, n = Math.max(1, Math.round((F.sMax - F.sMin) / bay)), w = (F.sMax - F.sMin) / n;
  for (let i = 0; i < n; i++) { const s0 = F.sMin + i * w, g = fuss(F, y0, s0 + w / 2); wandTafel(b, F, s0, s0 + w, g + 0.1, g + hf - 0.9, 0.07, Z.get('bankglas')); }
  wandTafel(b, F, F.sMin, F.sMax, g0 + 2.65, g0 + 3.0, 0.1, Z.get('bankrot'));
  wandTafel(b, F, -1.2, 1.2, g0 + 0.05, g0 + 2.6, 0.12, Z.get('bankt'));
  wandTafel(b, F, -3.2, 3.2, g0 + 3.3, g0 + 4.3, 0.1, Z.get('kbname'));
}

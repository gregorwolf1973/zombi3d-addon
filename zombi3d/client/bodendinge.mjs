// 0.59.0 Abgelegte Gegenstände (Gregor: sahen schlecht aus): Waffen als ihre echten Modelle flach am Boden, alles andere als kleine eigene Formen (je Gegenstand EIN Netz mit
// Eckenfarben, einmal gebaut), darunter ein dezenter Schein; in der Nähe schwebt das Inventarbild darüber.
// 0.99.297 Utensilien: Fundstücke und Wurfkörper nah in Bundeswehr-Optik (FORMEN, höchstens ~600 Dreiecke), Feindetail aus EINEM gemeinsamen, im Code gezeichneten
// Atlas (Stoff, Flecktarn, Folien-/Pappenaufdrucke, Etiketten, Metall, Holz, Riffelung …). Die alten Grundformen bleiben als EINFACH: auf schwachen Geräten (SPAREN)
// immer, sonst ab FERN_AB Metern Entfernung (THREE.LOD).
import { ws } from '../gemeinsam/weltschrift.mjs';
import * as THREE from 'three';
import { mergeGeometries } from './lib/jsm/utils/BufferGeometryUtils.js';
import { SPAREN } from './sparen.mjs';

const GROSS = 1.35;          // etwas größer als echt, damit man sie findet
const FERN_AB = 25;          // m: ab hier die einfachen Formen
const WAFFEN_LIEGEN = ['pistole', 'gewehr', 'schrot', 'armbrust', 'messer', 'schlaeger', 'ak', 'pkm', 'mg3', 'mg5', 'scharf', 'g28', 'rpg7', 'panzerfaust', 'gl40', 'akgp'];

// ---- Atlas: Felder [x, y, Breite, Höhe] auf 512 × 512 (Zeichnung unten in atlasZeichnen) ----
const ATLAS = 512, RAND = 1.5;
const FELDER = {
  weiss: [0, 0, 64, 64], gewebe: [64, 0, 64, 64], tarn: [128, 0, 128, 128], folie: [256, 0, 128, 64], etikett: [384, 0, 128, 64],
  metall: [0, 64, 64, 64], holz: [64, 64, 64, 64], rippen: [256, 64, 64, 64], kreuz: [320, 64, 64, 64], hulse: [384, 64, 64, 64], mull: [448, 64, 64, 64],
  schrot: [0, 128, 128, 64], pappe_gew: [128, 128, 128, 64], pappe_pist: [256, 128, 128, 64], epa: [384, 128, 128, 64],
  epa_riegel: [0, 192, 128, 64], kanister: [128, 192, 64, 64], molle: [192, 192, 64, 64], mag: [256, 192, 64, 64], molo: [320, 192, 64, 64], benzin: [384, 192, 64, 64],
  zip: [448, 192, 64, 32], spritze: [448, 224, 64, 32], funk: [0, 256, 64, 128], rakete: [64, 256, 128, 32],
};

// Baustein: Geometrie → nicht indiziert, gesetzt (Ort, Drehung, Maßstab), Eckenfarbe, uv in das Atlasfeld umgerechnet. Teile ohne Feld zeigen auf das weiße Feld.
// Normalen bleiben die der Grundform (Zylinder, Kugeln, Wulste glatt, Kästen scharfkantig).
function teil(g, farbe, [x, y, z] = [0, 0, 0], [rx, ry, rz] = [0, 0, 0], feld = 'weiss', [sx, sy, sz] = [1, 1, 1]) {
  g = g.index ? g.toNonIndexed() : g;
  g.applyMatrix4(new THREE.Matrix4().compose(new THREE.Vector3(x, y, z), new THREE.Quaternion().setFromEuler(new THREE.Euler(rx, ry, rz)), new THREE.Vector3(sx, sy, sz)));
  const c = new THREE.Color(farbe), n = g.attributes.position.count, f = new Float32Array(n * 3); for (let i = 0; i < n; i++) f.set([c.r, c.g, c.b], i * 3);
  g.setAttribute('color', new THREE.BufferAttribute(f, 3));
  const [fx, fy, fw, fh] = FELDER[feld] ?? FELDER.weiss, u0 = (fx + RAND) / ATLAS, u1 = (fx + fw - RAND) / ATLAS, vo = 1 - (fy + RAND) / ATLAS, vu = 1 - (fy + fh - RAND) / ATLAS;
  const uv = g.attributes.uv; for (let i = 0; i < n; i++) uv.setXY(i, u0 + uv.getX(i) * (u1 - u0), vu + uv.getY(i) * (vo - vu));
  return g;
}
// Gruppe von Teilen als Ganzes versetzen/drehen
function bew(liste, [x, y, z] = [0, 0, 0], [rx, ry, rz] = [0, 0, 0]) {
  const m = new THREE.Matrix4().compose(new THREE.Vector3(x, y, z), new THREE.Quaternion().setFromEuler(new THREE.Euler(rx, ry, rz)), new THREE.Vector3(1, 1, 1));
  for (const g of liste) g.applyMatrix4(m); return liste;
}
const Q = (b, h, t) => new THREE.BoxGeometry(b, h, t), Z = (r, h, n = 12, r2 = r) => new THREE.CylinderGeometry(r, r2, h, n), K = (r, n = 10) => new THREE.SphereGeometry(r, n, 8);
const T = (r, d, bogen = Math.PI * 2) => new THREE.TorusGeometry(r, d, 6, 18, bogen), LIEGT = [Math.PI / 2, 0, 0], QUER = [0, 0, Math.PI / 2];
// sparsame Varianten für die neuen Formen
const Zs = (r, h, n, a0, la, r2 = r) => new THREE.CylinderGeometry(r, r2, h, n, 1, true, a0, la);           // offener Ausschnitt (Etikett, Aufdruck)
const Tn = (r, d, bogen = Math.PI * 2, s = 12, rad = 4) => new THREE.TorusGeometry(r, d, rad, s, bogen);
const Halb = (r, w = 16, h = 6) => new THREE.SphereGeometry(r, w, h, 0, Math.PI * 2, 0, Math.PI / 2);
const PI = Math.PI;

// ---- Atlas zeichnen (einmal, beim ersten Fundstück) ----
function zufall(s) { return () => { s |= 0; s = s + 0x6D2B79F5 | 0; let t = Math.imul(s ^ s >>> 15, 1 | s); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; }; }
function atlasZeichnen() {
  const cv = document.createElement('canvas'); cv.width = cv.height = ATLAS; const c = cv.getContext('2d'); c.fillStyle = '#fff'; c.fillRect(0, 0, ATLAS, ATLAS);
  const feld = (n, fn) => { const [x, y, w, h] = FELDER[n]; c.save(); c.beginPath(); c.rect(x, y, w, h); c.clip(); c.translate(x, y); fn(w, h); c.restore(); };
  const text = (s, x, y, px, farbe, w = 'bold', fam = 'Arial, sans-serif', br = 0) => { c.font = `${w} ${px}px ${fam}`; c.fillStyle = farbe; c.textAlign = 'center'; c.textBaseline = 'middle'; c.fillText(ws(s), x, y, br || undefined); };
  const r = zufall(7);
  feld('weiss', (w, h) => { c.fillStyle = '#fff'; c.fillRect(0, 0, w, h); });
  feld('gewebe', (w, h) => {   // Nylongewebe: Kreuzgitter, hell (die Eckenfarbe färbt)
    c.fillStyle = '#d4d4d4'; c.fillRect(0, 0, w, h);
    for (let i = 0; i < w; i += 2) { c.fillStyle = i % 4 ? '#c2c2c2' : '#e4e4e4'; c.fillRect(i, 0, 1, h); }
    for (let j = 0; j < h; j += 2) { c.fillStyle = j % 4 ? 'rgba(0,0,0,.10)' : 'rgba(255,255,255,.18)'; c.fillRect(0, j, w, 1); }
  });
  feld('tarn', (w, h) => {   // Flecktarn, fünf Farben (Grund, hellgrün, dunkelgrün, braun, schwarz), nahtlos
    c.fillStyle = 'rgb(140,139,104)'; c.fillRect(0, 0, w, h);
    const blob = (cx, cy, rr, farbe) => { c.fillStyle = farbe; for (const ox of [-w, 0, w]) for (const oy of [-h, 0, h]) { c.beginPath(); const n = 9, ph = r() * 6; for (let i = 0; i <= n; i++) { const a = i / n * 2 * PI, k = rr * (0.62 + 0.55 * r()); const px = cx + ox + Math.cos(a + ph) * k * 1.35, py = cy + oy + Math.sin(a + ph) * k * 0.8; i ? c.lineTo(px, py) : c.moveTo(px, py); } c.closePath(); c.fill(); } };
    const farben = [['rgb(111,122,70)', 12, 15], ['rgb(92,64,44)', 10, 12], ['rgb(62,76,42)', 10, 12], ['rgb(34,34,30)', 7, 7]];
    for (const [f, n, rr] of farben) for (let i = 0; i < n; i++) blob(r() * w, r() * h, rr * (0.7 + 0.6 * r()), f);
    for (let i = 0; i < w; i += 2) { c.fillStyle = 'rgba(0,0,0,.07)'; c.fillRect(i, 0, 1, h); }
    for (let j = 0; j < h; j += 2) { c.fillStyle = 'rgba(255,255,255,.05)'; c.fillRect(0, j, w, 1); }
  });
  feld('folie', (w, h) => {   // Verbandpäckchen: olive Folie mit Aufdruck
    const g = c.createLinearGradient(0, 0, 0, h); g.addColorStop(0, '#6f7650'); g.addColorStop(0.5, '#5a6040'); g.addColorStop(1, '#4b5136'); c.fillStyle = g; c.fillRect(0, 0, w, h);
    c.fillStyle = 'rgba(255,255,255,.13)'; c.fillRect(0, 4, w, 3); c.fillStyle = 'rgba(0,0,0,.18)'; c.fillRect(0, h - 6, w, 3);
    c.fillStyle = '#f0f0e8'; c.fillRect(5, 12, w - 10, 26); c.fillStyle = '#c81e1e'; c.fillRect(11, 17, 5, 16); c.fillRect(6, 22, 15, 6);
    text('VERBANDPÄCKCHEN', 74, 21, 8.5, '#222', 'bold', 'Arial Narrow, Arial, sans-serif', 88); text('GROSS · steril', 74, 31, 7, '#444', 'normal', 'Arial, sans-serif', 80); text('BUNDESWEHR  ·  Sanitätsmaterial', w / 2, 50, 6.5, '#e6e6d0', 'normal', 'Arial, sans-serif', 116);
  });
  feld('etikett', (w, h) => {   // Papieretikett
    c.fillStyle = '#ece6d2'; c.fillRect(0, 0, w, h); c.fillStyle = '#b02a22'; c.fillRect(0, 0, w, 10); c.fillRect(0, h - 5, w, 5);
    text('ARZNEIMITTEL', w / 2, 5.5, 7, '#fff'); for (let i = 0; i < 4; i++) { c.fillStyle = '#6a6a60'; c.fillRect(10, 18 + i * 9, 70 + (i % 2) * 30, 3); } c.fillStyle = '#222'; for (let i = 0; i < 18; i++) c.fillRect(12 + i * 3, h - 14, 1 + (i % 3 === 0), 6);
  });
  feld('metall', (w, h) => {   // gebürstetes Metall
    c.fillStyle = '#b9bdc2'; c.fillRect(0, 0, w, h); for (let j = 0; j < h; j++) { c.fillStyle = `rgba(${r() < 0.5 ? '255,255,255' : '0,0,0'},${0.05 + r() * 0.12})`; c.fillRect(0, j, w, 1); }
  });
  feld('holz', (w, h) => {   // Brettmaserung (Fasern längs, Äste)
    c.fillStyle = '#e0bd8a'; c.fillRect(0, 0, w, h);
    for (let j = 0; j < h; j += 1) { const a = 0.04 + r() * 0.14; c.fillStyle = r() < 0.7 ? `rgba(110,70,30,${a})` : `rgba(255,235,200,${a})`; c.fillRect(0, j, w, 1); }
    c.strokeStyle = 'rgba(90,55,22,.35)'; c.lineWidth = 1; for (let k = 0; k < 7; k++) { const y0 = r() * h; c.beginPath(); c.moveTo(0, y0); for (let x = 0; x <= w; x += 8) c.lineTo(x, y0 + Math.sin(x / 11 + k) * 2.2); c.stroke(); }
    for (const [kx, ky] of [[40, 22], [14, 46]]) { c.strokeStyle = 'rgba(70,40,15,.55)'; for (let i = 1; i < 4; i++) { c.beginPath(); c.ellipse(kx, ky, 1.5 + i * 2.2, 1 + i * 1.1, 0, 0, 7); c.stroke(); } }
  });
  feld('rippen', (w, h) => { c.fillStyle = '#dcdcdc'; c.fillRect(0, 0, w, h); for (let j = 0; j < h; j += 4) { c.fillStyle = '#9a9a9a'; c.fillRect(0, j, w, 2); c.fillStyle = '#f4f4f4'; c.fillRect(0, j + 2, w, 1); } });
  feld('kreuz', (w, h) => { c.fillStyle = '#f4f4ee'; c.fillRect(0, 0, w, h); c.fillStyle = '#c81e1e'; c.fillRect(h * 0.4, h * 0.14, h * 0.2, h * 0.72); c.fillRect(h * 0.14, h * 0.4, h * 0.72, h * 0.2); });
  feld('hulse', (w, h) => {   // Splitterhülse: Kerbraster (nahtlos auf 8-Pixel-Zellen)
    c.fillStyle = '#d0d0d0'; c.fillRect(0, 0, w, h);
    for (let i = 0; i < w; i += 8) for (let j = 0; j < h; j += 8) { c.fillStyle = '#eeeeee'; c.fillRect(i + 1, j + 1, 6, 6); c.fillStyle = '#8a8a8a'; c.fillRect(i, j, 8, 1); c.fillRect(i, j, 1, 8); c.fillStyle = '#b4b4b4'; c.fillRect(i + 6, j + 1, 1, 6); c.fillRect(i + 1, j + 6, 6, 1); }
  });
  feld('mull', (w, h) => { c.fillStyle = '#f2efe4'; c.fillRect(0, 0, w, h); for (let i = 0; i < w; i += 3) { c.fillStyle = 'rgba(120,115,95,.20)'; c.fillRect(i, 0, 1, h); } for (let j = 0; j < h; j += 3) c.fillRect(0, j, w, 1); for (let k = 0; k < 60; k++) { c.fillStyle = 'rgba(255,255,255,.5)'; c.fillRect(r() * w, r() * h, 2, 1); } });
  feld('schrot', (w, h) => {   // rote Schrotpatronen-Schachtel
    c.fillStyle = '#b8271e'; c.fillRect(0, 0, w, h); c.fillStyle = '#f2c230'; c.fillRect(0, 0, w, 7); c.fillRect(0, h - 7, w, 7);
    text('SCHROTPATRONEN', w / 2, 20, 11, '#fff', '900', 'Arial Black, Arial, sans-serif', 116); text('KALIBER 12/70', w / 2, 34, 9, '#fde7a4'); text('25 Stück · 3,5 mm · 32 g', w / 2, 46, 7, '#fff', 'normal');
    c.fillStyle = '#0006'; c.fillRect(0, 7, w, 1);
  });
  feld('pappe_gew', (w, h) => {
    c.fillStyle = '#6d7650'; c.fillRect(0, 0, w, h); c.fillStyle = '#d9d2a8'; c.fillRect(6, 8, w - 12, 20); c.fillStyle = '#d9ad4e'; c.fillRect(0, h - 12, w, 6);
    text('5,56 × 45 NATO', w / 2, 18, 11, '#2a3020', '900', 'Arial Black, Arial, sans-serif', 108); text('Patronen · 30 Stück · DM11', w / 2, 38, 7.5, '#f0efd0', 'normal'); text('Los 2026-41', w / 2, 50, 6.5, '#e0dcb0', 'normal');
  });
  feld('pappe_pist', (w, h) => {
    c.fillStyle = '#b79a52'; c.fillRect(0, 0, w, h); c.fillStyle = '#2a2a24'; c.fillRect(0, 0, w, 6); c.fillStyle = '#f4efd8'; c.fillRect(10, 14, w - 20, 22);
    text('9 × 19 mm', w / 2, 25, 13, '#222', '900', 'Arial Black, Arial, sans-serif', 96); text('Pistolenpatronen · 50 Stück', w / 2, 46, 7.5, '#2a2418', 'normal');
  });
  feld('epa', (w, h) => {   // EPa-Dosenetikett (läuft um die Dose, deshalb in der Länge gezogen)
    c.fillStyle = '#e9e3c8'; c.fillRect(0, 0, w, h); c.fillStyle = '#58633a'; c.fillRect(0, 0, w, 14); c.fillRect(0, h - 10, w, 10);
    text('EPa', 24, 8, 12, '#fff', '900', 'Arial Black, Arial, sans-serif'); text('Einpersonenpackung', 84, 8, 8, '#e9e6c0', 'normal'); text('GULASCH', w / 2, 30, 13, '#3a2a1c', '900', 'Arial Black, Arial, sans-serif', 100); text('mit Kartoffeln · 300 g', w / 2, 44, 7.5, '#4a3a2a', 'normal');
  });
  feld('epa_riegel', (w, h) => {
    const g = c.createLinearGradient(0, 0, 0, h); g.addColorStop(0, '#6f7650'); g.addColorStop(1, '#4a5036'); c.fillStyle = g; c.fillRect(0, 0, w, h); c.fillStyle = '#e8e2bc'; c.fillRect(6, 8, w - 12, 18); c.fillStyle = '#b45a1c'; c.fillRect(6, 30, w - 12, 5);
    text('EPa · RIEGEL', w / 2, 17, 11, '#2e3520', '900', 'Arial Black, Arial, sans-serif', 110); text('Nuss-Müsli · 60 g', w / 2, 46, 8, '#f0efd0', 'normal'); text('Notration', w / 2, 56, 6.5, '#d8d6aa', 'normal');
  });
  feld('kanister', (w, h) => {   // Kanisterwand: umlaufende Sicke und geprägtes X
    c.fillStyle = '#e4e4e4'; c.fillRect(0, 0, w, h); c.strokeStyle = '#8c8c8c'; c.lineWidth = 3; c.strokeRect(4, 4, w - 8, h - 8); c.strokeStyle = '#fff'; c.lineWidth = 1.5; c.strokeRect(6.5, 6.5, w - 13, h - 13);
    for (const [a, b] of [[[12, 12], [w - 12, h - 12]], [[w - 12, 12], [12, h - 12]]]) { c.strokeStyle = '#7e7e7e'; c.lineWidth = 5; c.beginPath(); c.moveTo(...a); c.lineTo(...b); c.stroke(); c.strokeStyle = '#fafafa'; c.lineWidth = 1.6; c.beginPath(); c.moveTo(a[0] - 2, a[1] - 2); c.lineTo(b[0] - 2, b[1] - 2); c.stroke(); }
  });
  feld('molle', (w, h) => {   // Tragegurtband mit Schlaufenreihen (PALS) und Nahtlinie
    c.fillStyle = '#cfcfcf'; c.fillRect(0, 0, w, h);
    for (let j = 2; j < h; j += 8) { c.fillStyle = '#9a9a9a'; c.fillRect(0, j, w, 5); c.fillStyle = '#e6e6e6'; c.fillRect(0, j + 5, w, 1); for (let i = 3; i < w; i += 5) { c.fillStyle = '#7e7e7e'; c.fillRect(i, j, 1, 5); } }
  });
  feld('mag', (w, h) => { c.fillStyle = '#e0e0e0'; c.fillRect(0, 0, w, h); for (let i = 0; i < w; i += 6) { c.fillStyle = '#a8a8a8'; c.fillRect(i, 0, 2, h); c.fillStyle = '#fff'; c.fillRect(i + 2, 0, 1, h); } for (let j = 12; j < h; j += 16) { c.fillStyle = '#8a8a8a'; c.fillRect(0, j, w, 2); } });
  feld('molo', (w, h) => {
    c.fillStyle = '#efe8cf'; c.fillRect(0, 0, w, h); c.fillStyle = '#a3241c'; c.fillRect(0, 0, w, 11); c.fillRect(0, h - 11, w, 11); text('KLARER', w / 2, 6, 7, '#fff', '900'); text('KORN', w / 2, 30, 14, '#2a2418', '900', 'Georgia, serif', 56); text('38 % vol · 0,7 l', w / 2, 46, 6.5, '#4a4030', 'normal'); text('Brennerei', w / 2, h - 5, 6, '#fff', 'normal');
  });
  feld('benzin', (w, h) => {
    c.fillStyle = '#f0ece0'; c.fillRect(0, 0, w, h); c.fillStyle = '#c2271c'; c.fillRect(0, 0, w, 14); text('BENZIN', w / 2, 7.5, 10, '#fff', '900'); text('ENTZÜNDBAR', w / 2, 28, 8, '#222', 'bold'); text('F · Fahrzeug', w / 2, 40, 6.5, '#444', 'normal');
    c.fillStyle = '#c2271c'; c.beginPath(); c.moveTo(32, 44); c.lineTo(38, 58); c.lineTo(26, 58); c.fill();
  });
  feld('zip', (w, h) => { c.fillStyle = '#2a2a2a'; c.fillRect(0, 0, w, h); for (let i = 0; i < w; i += 3) { c.fillStyle = '#b8b8b8'; c.fillRect(i, h / 2 - (i % 6 ? 4 : 0) - 2, 2, 4); c.fillRect(i + 1.5, h / 2 + (i % 6 ? 0 : 3) - 1, 2, 3); } });
  feld('spritze', (w, h) => { c.fillStyle = '#f4f6f6'; c.fillRect(0, 0, w, h); c.fillStyle = '#2a8c50'; c.fillRect(0, 0, w, 7); for (let i = 3; i < w; i += 5) { c.fillStyle = '#222'; c.fillRect(i, 12, 1, i % 15 === 3 ? 12 : 7); } text('mL', 52, 28, 6, '#222', 'normal'); });
  feld('funk', (w, h) => {   // Funkgerät-Front (hochkant): Lautsprecher, Display, Tastenfeld, Drehknöpfe
    c.fillStyle = '#34402f'; c.fillRect(0, 0, w, h);
    for (let j = 0; j < 4; j++) for (let i = 0; i < 8; i++) { c.fillStyle = '#10140e'; c.beginPath(); c.arc(10 + i * 6.3, 7 + j * 5, 1.4, 0, 7); c.fill(); }
    c.fillStyle = '#9cc79a'; c.fillRect(8, 30, 48, 20); c.fillStyle = '#0d1a10'; c.fillRect(10, 32, 44, 16); text('SEM 52  47,350', 32, 38, 6.5, '#a8f5b0', 'bold', 'monospace', 40); text('KANAL 03', 32, 45, 6, '#a8f5b0', 'normal', 'monospace', 40);
    for (let j = 0; j < 4; j++) for (let i = 0; i < 3; i++) { c.fillStyle = '#12160f'; c.fillRect(9 + i * 16, 58 + j * 11, 13, 8); c.fillStyle = '#7d8a74'; c.fillRect(10 + i * 16, 59 + j * 11, 11, 1); }
    c.fillStyle = '#16191a'; c.beginPath(); c.arc(16, 112, 7, 0, 7); c.fill(); c.beginPath(); c.arc(48, 112, 7, 0, 7); c.fill(); c.fillStyle = '#8a8f90'; c.fillRect(15, 106, 2, 6); c.fillRect(47, 106, 2, 6);
  });
  feld('rakete', (w, h) => { c.fillStyle = '#a5ad8a'; c.fillRect(0, 0, w, h); c.fillStyle = '#d9ad4e'; c.fillRect(0, 0, 14, h); c.fillRect(w - 14, 0, 14, h); text('PG-7VM  ·  HEAT', w / 2, 16, 11, '#2a3020', '900', 'Arial Black, Arial, sans-serif', 92); });
  return cv;
}

// Munitionsschachtel mit Deckelstreifen und davor liegenden Patronen
function schachtel(karton, streifen, patrone, r, l) {
  const a = [teil(Q(0.2, 0.09, 0.13), karton, [0, 0.045, 0]), teil(Q(0.202, 0.03, 0.132), streifen, [0, 0.06, 0]), teil(Q(0.07, 0.004, 0.08), 0xe8e2d0, [0, 0.092, 0])];
  for (let i = 0; i < 3; i++) {
    const x = -0.06 + i * 0.055, z = 0.11 + (i % 2) * 0.015;
    a.push(teil(Z(r, l, 8), patrone, [x, r, z], [Math.PI / 2, 0, 0.3 * (i - 1)]), teil(Z(0.001, r * 2.2, 8, r), 0xb87a48, [x - Math.sin(0.3 * (i - 1)) * 0.002, r, z + l / 2 + r], [Math.PI / 2, 0, 0.3 * (i - 1)]));
  }
  return a;
}
// 25.12. VOG-25 der GP-30: zwei liegende Granaten und eine stehende – grauer Körper, goldener Führungsring mit Treibsatz unten, heller Zünder oben (103 mm lang, 40 mm dick)
const vog25 = () => { const G = (x, y, z, d) => { const l = d === QUER, t = (r0, h, r1, f, o) => teil(Z(r0, h, 12, r1), f, l ? [x + o, y, z] : [x, y + o, z], l ? QUER : undefined), s = l ? -1 : 1;
  return [t(0.0195, 0.02, 0.0195, 0x9a9486, -0.036 * s), t(0.0205, 0.008, 0.0205, 0xb98a3c, -0.022 * s), t(0.0195, 0.034, 0.0195, 0x5d6358, -0.001 * s), l ? t(0.0105, 0.022, 0.0195, 0x5d6358, -0.027) : t(0.0195, 0.022, 0.0105, 0x5d6358, 0.027), l ? t(0.007, 0.014, 0.0105, 0xc9ccc8, -0.045) : t(0.0105, 0.014, 0.007, 0xc9ccc8, 0.045)]; };
  return [...G(0, 0.0205, -0.03, QUER), ...G(0.012, 0.0205, 0.018, QUER), ...G(-0.075, 0.047, -0.005)]; };
// Die alten einfachen Grundformen: schwache Geräte und große Entfernung
const EINFACH = {
  spritze_hand: () => [teil(Z(0.011, 0.1, 8), 0xcfe4ec, [0, 0.09, 0]), teil(Z(0.002, 0.04, 5), 0xc8ccd0, [0, 0.02, 0])],
  verband_hand: () => [teil(Z(0.034, 0.05, 10), 0xece6d6, [0, 0.105, 0]), teil(Q(0.046, 0.08, 0.002), 0xe2dccb, [0.0345, 0.04, 0])],
  mun_pistole: () => schachtel(0xb98a3c, 0x6a4a1c, 0xd9ad4e, 0.011, 0.035),
  mun_gewehr: () => schachtel(0x55663a, 0x2f3a20, 0xcaa24a, 0.01, 0.075),
  mun_schrot: () => schachtel(0xa83a30, 0x5e1c18, 0xc4342a, 0.018, 0.065),
  mun_gl40: () => schachtel(0x4a5636, 0x2a3320, 0xd9ad4e, 0.02, 0.1),   // 21.12. 40-mm-Granaten
  mun_vog25: () => vog25(),
  mun_rakete: () => [-0.07, 0.07].flatMap(z => [teil(Z(0.035, 0.36, 8), 0x4a5636, [0.03, 0.036, z], QUER), teil(Z(0.001, 0.16, 8, 0.05), 0x55663a, [-0.23, 0.05, z], QUER), teil(Z(0.037, 0.05, 8), 0xb8903a, [0.1, 0.036, z], QUER)]),
  mun_armbrust: () => [0, 1, 2].flatMap(i => { const z = (i - 1) * 0.05; return [teil(Z(0.007, 0.42, 6), 0x7a5a34, [0, 0.012 + i * 0.004, z], QUER), teil(Z(0.001, 0.05, 6, 0.016), 0xb8bec4, [-0.235, 0.012 + i * 0.004, z], QUER), teil(Q(0.07, 0.035, 0.003), 0xd0452c, [0.18, 0.022, z]), teil(Q(0.07, 0.003, 0.035), 0xd0452c, [0.18, 0.012, z])]; }),
  medikit: () => [teil(Q(0.3, 0.12, 0.22), 0xe9ebec, [0, 0.06, 0]), teil(Q(0.304, 0.012, 0.224), 0x9aa0a4, [0, 0.075, 0]), teil(Q(0.12, 0.004, 0.038), 0xc81e1e, [0, 0.123, 0]), teil(Q(0.038, 0.005, 0.12), 0xc81e1e, [0, 0.123, 0]), teil(T(0.045, 0.01, Math.PI), 0x33383c, [0, 0.06, 0.11], [Math.PI / 2, 0, 0])],
  verband: () => [teil(Z(0.065, 0.09, 16), 0xece6d6, [0, 0.065, 0], LIEGT), teil(Z(0.022, 0.094, 12), 0x8d8776, [0, 0.065, 0], LIEGT), teil(Q(0.17, 0.006, 0.088), 0xe2dccb, [0.085, 0.004, 0]), teil(Q(0.02, 0.008, 0.09), 0xc81e1e, [0.15, 0.006, 0])],
  spritze: () => [teil(Z(0.022, 0.15, 12), 0xcfe4ec, [0, 0.025, 0], QUER), teil(Z(0.017, 0.07, 10), 0x45c46a, [-0.03, 0.025, 0], QUER), teil(Z(0.003, 0.09, 6), 0xc8ccd0, [-0.12, 0.025, 0], QUER), teil(Z(0.008, 0.07, 8), 0x8a9096, [0.11, 0.025, 0], QUER), teil(Z(0.028, 0.012, 12), 0x3a4248, [0.15, 0.025, 0], QUER), teil(Q(0.012, 0.012, 0.09), 0x3a4248, [0.075, 0.025, 0])],
  wasser: () => [teil(Z(0.055, 0.2, 14), 0x8fc9ee, [0, 0.1, 0]), teil(Z(0.057, 0.07, 14), 0x1f6fc2, [0, 0.105, 0]), teil(Z(0.02, 0.05, 12, 0.055), 0x8fc9ee, [0, 0.225, 0]), teil(Z(0.022, 0.03, 10), 0x16457e, [0, 0.265, 0])],
  konserve: () => [teil(Z(0.065, 0.13, 18), 0xb9bec4, [0, 0.065, 0]), teil(Z(0.067, 0.085, 18), 0x9c3d22, [0, 0.065, 0]), teil(Z(0.068, 0.022, 18), 0xe7c35a, [0, 0.065, 0]), teil(T(0.056, 0.005), 0x8a9096, [0, 0.131, 0], LIEGT), teil(T(0.018, 0.004), 0x70767c, [0.012, 0.134, 0], LIEGT)],
  riegel: () => [teil(Q(0.19, 0.035, 0.07), 0x6a2f86, [0, 0.019, 0]), teil(Q(0.08, 0.037, 0.072), 0xf0b429, [0.015, 0.019, 0]), teil(Q(0.02, 0.008, 0.075), 0xb9a9c6, [-0.105, 0.019, 0]), teil(Q(0.02, 0.008, 0.075), 0xb9a9c6, [0.105, 0.019, 0])],
  bretter: () => [0, 1, 2].map(i => teil(Q(0.7, 0.035, 0.1), [0xa9743c, 0x94632f, 0xb88348][i], [(i - 1) * 0.03, 0.02 + i * 0.036, (i - 1) * 0.015], [0, (i - 1) * 0.18, 0])),
  rucksack: () => [teil(Q(0.3, 0.34, 0.17), 0x3f5a3a, [0, 0.17, 0]), teil(Z(0.15, 0.17, 14), 0x3f5a3a, [0, 0.34, 0], LIEGT), teil(Q(0.22, 0.16, 0.07), 0x2f4430, [0, 0.12, 0.11]), teil(Q(0.23, 0.02, 0.075), 0x1c241a, [0, 0.19, 0.11]), teil(T(0.09, 0.016, Math.PI), 0x22261f, [-0.07, 0.25, -0.09], [0, Math.PI / 2, -Math.PI / 2]), teil(T(0.09, 0.016, Math.PI), 0x22261f, [0.07, 0.25, -0.09], [0, Math.PI / 2, -Math.PI / 2])],
  helm: () => [teil(K(0.15, 14), 0x55603f, [0, 0.03, 0]), teil(Z(0.17, 0.02, 16), 0x4a5436, [0, 0.03, 0])],   // 0.93.0 Gefechtshelm (Halbkugel im Boden versenkt, Krempe)
  splitterweste: () => [teil(Q(0.36, 0.05, 0.3), 0x5d6b4a, [0, 0.03, 0]), teil(Q(0.1, 0.03, 0.1), 0x5d6b4a, [-0.12, 0.065, -0.14]), teil(Q(0.1, 0.03, 0.1), 0x5d6b4a, [0.12, 0.065, -0.14]), teil(Q(0.1, 0.03, 0.08), 0x3a452e, [-0.1, 0.065, 0.06]), teil(Q(0.1, 0.03, 0.08), 0x3a452e, [0.1, 0.065, 0.06])],
  schutzweste: () => [teil(Q(0.36, 0.06, 0.3), 0x2f3438, [0, 0.035, 0]), teil(Q(0.1, 0.03, 0.1), 0x2f3438, [-0.12, 0.08, -0.14]), teil(Q(0.1, 0.03, 0.1), 0x2f3438, [0.12, 0.08, -0.14]), teil(Q(0.24, 0.03, 0.2), 0x4a5258, [0, 0.08, 0.03])],
  taschenlampe: () => [teil(Z(0.025, 0.17, 14), 0x23262a, [0, 0.045, 0], QUER), teil(Z(0.042, 0.06, 16, 0.027), 0x34383d, [-0.11, 0.045, 0], QUER), teil(Z(0.036, 0.006, 16), 0xfff4c0, [-0.142, 0.045, 0], QUER), teil(Q(0.03, 0.012, 0.015), 0xd0452c, [-0.02, 0.072, 0]), teil(Z(0.027, 0.012, 14), 0x8a9096, [0.088, 0.045, 0], QUER)],
  fernglas: () => [-1, 1].flatMap(s => [teil(Z(0.026, 0.12, 14), 0x23262a, [0, 0.03, s * 0.033], QUER), teil(Z(0.03, 0.035, 14), 0x15171a, [0.06, 0.03, s * 0.033], QUER)]).concat([teil(Q(0.06, 0.02, 0.03), 0x23262a, [-0.01, 0.03, 0])]),   // 12.12. Fernglas: zwei Rohre, dicke Objektive, Brücke
  funkgeraet: () => [teil(Q(0.1, 0.19, 0.05), 0x2c3a2a, [0, 0.095, 0]), teil(Z(0.007, 0.13, 8), 0x15171a, [-0.03, 0.255, 0]), teil(Z(0.014, 0.025, 10), 0x15171a, [0.025, 0.2, 0]), teil(Q(0.07, 0.04, 0.004), 0x9fe08a, [0, 0.14, 0.027]), ...[0, 1, 2, 3].map(i => teil(Q(0.07, 0.008, 0.004), 0x10140f, [0, 0.04 + i * 0.018, 0.027]))],
  autoschluessel: () => [teil(Q(0.07, 0.025, 0.045), 0x17191d, [0.03, 0.014, 0]), teil(Q(0.085, 0.008, 0.014), 0xd5d9de, [-0.045, 0.014, 0]), teil(Q(0.012, 0.008, 0.01), 0xd5d9de, [-0.07, 0.014, 0.01]), teil(T(0.03, 0.004), 0xc9ced4, [0.09, 0.008, 0], LIEGT), teil(Q(0.012, 0.004, 0.012), 0x3aa0ff, [0.03, 0.029, 0])],
  benzin: () => [teil(Q(0.26, 0.3, 0.13), 0xc0261c, [0, 0.15, 0]), teil(Q(0.21, 0.025, 0.137), 0x8e1a13, [0, 0.15, 0], [0, 0, 0.85]), teil(Q(0.21, 0.025, 0.136), 0x8e1a13, [0, 0.15, 0], [0, 0, -0.85]), teil(T(0.055, 0.016, Math.PI), 0xc0261c, [-0.03, 0.3, 0]), teil(Z(0.025, 0.07, 10), 0x2a2d30, [0.09, 0.325, 0], [0, 0, -0.5])],
  granate: () => [teil(K(0.065, 12), 0x3f4d2c, [0, 0.07, 0]), teil(T(0.066, 0.004), 0x2a331d, [0, 0.07, 0], LIEGT), teil(T(0.064, 0.004), 0x2a331d, [0, 0.07, 0]), teil(Z(0.025, 0.035, 10), 0x6d7378, [0, 0.145, 0]), teil(Q(0.018, 0.1, 0.012), 0x8a9096, [0.045, 0.115, 0], [0, 0, 0.5]), teil(T(0.022, 0.004), 0xd9ad4e, [-0.035, 0.165, 0])],
  molotow: () => [teil(Z(0.052, 0.17, 14), 0x4f7a3c, [0, 0.085, 0]), teil(Z(0.054, 0.065, 14), 0xd8cfae, [0, 0.085, 0]), teil(Z(0.019, 0.07, 12, 0.052), 0x4f7a3c, [0, 0.205, 0]), teil(Z(0.019, 0.05, 10), 0x4f7a3c, [0, 0.265, 0]), teil(Q(0.045, 0.05, 0.03), 0xd9cdb4, [0.008, 0.31, 0], [0.2, 0.4, -0.35]), teil(Q(0.02, 0.09, 0.012), 0xbfae8e, [0.036, 0.265, 0], [0, 0, 0.45])],
  schalldaempfer: () => [teil(Z(0.028, 0.2, 14), 0x33373c, [0, 0.03, 0], QUER), teil(Z(0.019, 0.03, 12), 0x5a6067, [0.115, 0.03, 0], QUER), ...[-0.06, -0.035, -0.01].map(x => teil(Z(0.0295, 0.006, 14), 0x14161a, [x, 0.03, 0], QUER))],
};
const beutelEinfach = () => [teil(K(0.15), 0x7a6040, [0, 0.11, 0]), teil(Z(0.001, 0.1, 8, 0.05), 0x6a5236, [0, 0.27, 0]), teil(T(0.035, 0.008), 0x3a2c1c, [0, 0.225, 0], LIEGT)];

// ---- Neue, detailreiche Formen (Ursprung unten Mitte, Meter ohne GROSS; je Form höchstens ~600 Dreiecke) ----
const OLIV = 0x55603f, OLIVD = 0x3f4a2e, SCHWARZ = 0x1e2022, W = 0xffffff;

// Splitterhandgranate DM51-ähnlich (stehend): geriffelte Hülse, Zünderkopf mit Hebel und Splint; mit hebel=false (im Flug nach dem Abwurf)
function granateTeile(hebel = true) {
  const a = [teil(Z(0.029, 0.011, 14, 0.021), OLIVD, [0, 0.0055, 0]), teil(Z(0.03, 0.074, 14), OLIV, [0, 0.048, 0], [0, 0, 0], 'hulse'), teil(Z(0.0305, 0.007, 14), 0xd2a83c, [0, 0.062, 0]),
    teil(Z(0.0165, 0.02, 12, 0.03), OLIV, [0, 0.095, 0], [0, 0, 0], 'hulse'), teil(Z(0.0135, 0.026, 10), 0x7a8086, [0, 0.118, 0], [0, 0, 0], 'metall'), teil(Z(0.011, 0.007, 8), 0x4c5258, [0, 0.1345, 0])];
  if (hebel) a.push(teil(Q(0.003, 0.082, 0.013), 0x9aa0a6, [0.0315, 0.088, 0], [0, 0, -0.04], 'metall'), teil(Q(0.034, 0.003, 0.013), 0x9aa0a6, [0.0155, 0.1355, 0], [0, 0, 0.02], 'metall'), teil(Z(0.0022, 0.03, 5), 0xd9d9d9, [0, 0.12, 0.0], [PI / 2, 0, 0], 'metall'), teil(Tn(0.0125, 0.0018, PI * 2, 12, 4), 0xd9d9d9, [0, 0.12, 0.0295], [0, PI / 2, 0], 'metall'));
  return a;
}
// Rauchwurfkörper DM25-ähnlich (stehend): olive Büchse mit farbigem Band, Brennsatz-Deckel, Zünder mit Hebel
function rauchTeile() {
  return [teil(Z(0.0335, 0.12, 14), 0x5b6644, [0, 0.06, 0], [0, 0, 0], 'gewebe'), teil(Z(0.034, 0.013, 14), 0xd8d8d0, [0, 0.092, 0]), teil(Z(0.0342, 0.007, 14), 0xc8281e, [0, 0.092, 0]),
    teil(Zs(0.0344, 0.05, 12, -0.9, 1.8), W, [0, 0.045, 0], [0, 0, 0], 'etikett'), teil(Z(0.0325, 0.008, 14, 0.0345), 0x424a32, [0, 0.124, 0]), teil(Z(0.0345, 0.008, 14, 0.0345), 0x424a32, [0, 0.004, 0]),
    teil(Z(0.0135, 0.026, 10), 0x7a8086, [0, 0.141, 0], [0, 0, 0], 'metall'), teil(Z(0.011, 0.006, 8), 0x4c5258, [0, 0.157, 0]),
    teil(Q(0.003, 0.075, 0.013), 0x9aa0a6, [0.0345, 0.108, 0], [0, 0, -0.03], 'metall'), teil(Q(0.036, 0.003, 0.013), 0x9aa0a6, [0.017, 0.1565, 0], [0, 0, 0.02], 'metall'),
    teil(Z(0.0022, 0.03, 5), 0xd9d9d9, [0, 0.141, 0], [PI / 2, 0, 0], 'metall'), teil(Tn(0.0125, 0.0018, PI * 2, 12, 4), 0xd9d9d9, [0, 0.141, 0.0295], [0, PI / 2, 0], 'metall')];
}
// Flasche mit Etikett und Lappen (Molotow)
function flascheTeile() {
  return [teil(Z(0.0345, 0.15, 14), 0x3f7b3c, [0, 0.077, 0]), teil(Z(0.0345, 0.006, 14, 0.026), 0x2f5f2e, [0, 0.003, 0]), teil(Z(0.013, 0.05, 12, 0.0345), 0x3f7b3c, [0, 0.177, 0]), teil(Z(0.013, 0.05, 10), 0x4a8a46, [0, 0.227, 0]),
    teil(Z(0.0152, 0.009, 10), 0x2f5f2e, [0, 0.2525, 0]), teil(Zs(0.0352, 0.075, 14, 0.5, 4.4), W, [0, 0.085, 0], [0, 0, 0], 'molo'),
    teil(Z(0.0105, 0.05, 8), 0xe6e0c8, [0, 0.262, 0], [0.1, 0, 0.12], 'mull'), teil(Q(0.03, 0.095, 0.004), 0xe2dcc4, [0.026, 0.236, 0.002], [0, 0.2, 0.18], 'mull'), teil(Q(0.02, 0.06, 0.004), 0xd6d0b6, [-0.02, 0.246, 0.008], [0, 0.4, -0.3], 'mull')];
}
// Magazin STANAG-/HK416-Art, liegend (Länge entlang z, leicht gebogen nach +x): Segmente, Bodenplatte, Zubringerlippen, oben sichtbare Patrone
function magazin(laenge, breit, dick, seg, bogen, patrone = true) {
  const a = [], l = laenge / seg; let px = 0, pz = 0;
  for (let i = 0; i < seg; i++) { const w = bogen * (i + 0.5) / seg; a.push(teil(Q(breit, dick, l + 0.002), 0x34373a, [px + Math.sin(w) * l / 2, dick / 2, pz + Math.cos(w) * l / 2], [0, w, 0], 'mag')); px += Math.sin(w) * l; pz += Math.cos(w) * l; }
  a.push(teil(Q(breit + 0.004, dick + 0.003, 0.009), 0x17191b, [0, dick / 2, -0.003]), teil(Q(breit - 0.004, dick - 0.002, 0.012), 0x5a5e62, [px, dick / 2, pz], [0, bogen, 0], 'metall'));
  if (patrone) a.push(teil(Z(0.0056, 0.03, 8), 0xc9a24a, [px, dick - 0.002, pz - 0.004], [PI / 2, 0, 0], 'metall'), teil(Z(0.0008, 0.015, 8, 0.0056), 0xb8683a, [px, dick - 0.002, pz + 0.017], [PI / 2, 0, 0], 'metall'));
  return a;
}
// lose Patrone (liegend entlang z)
function weste(koerper, feld, tasche, platte) {
  const a = [teil(Q(0.34, 0.03, 0.30), koerper, [0, 0.015, 0], [0, 0, 0], feld), teil(Q(0.09, 0.028, 0.12), koerper, [-0.115, 0.015, -0.2], [0, 0, 0], feld), teil(Q(0.09, 0.028, 0.12), koerper, [0.115, 0.015, -0.2], [0, 0, 0], feld),
    teil(Q(0.12, 0.026, 0.12), tasche, [-0.23, 0.014, 0.05], [0, 0, 0], 'gewebe'), teil(Q(0.12, 0.026, 0.12), tasche, [0.23, 0.014, 0.05], [0, 0, 0], 'gewebe'),
    teil(Q(0.045, 0.002, 0.1), 0xd0d0c8, [-0.27, 0.028, 0.05], [0, 0, 0], 'rippen'), teil(Q(0.30, 0.003, 0.11), tasche, [0, 0.0315, -0.06], [0, 0, 0], 'molle'),
    teil(Q(0.07, 0.006, 0.03), tasche, [-0.115, 0.034, -0.215], [0, 0, 0], 'molle'), teil(Q(0.07, 0.006, 0.03), tasche, [0.115, 0.034, -0.215], [0, 0, 0], 'molle')];
  for (const x of [-0.1, 0, 0.1]) a.push(teil(Q(0.085, 0.034, 0.05), platte ? tasche : koerper, [x, 0.047, 0.105], [0, 0, 0], platte ? 'gewebe' : feld), teil(Q(0.087, 0.008, 0.054), tasche, [x, 0.066, 0.108], [0, 0, 0], 'gewebe'), teil(Q(0.012, 0.004, 0.012), 0x9aa0a6, [x, 0.071, 0.128], [0, 0, 0], 'metall'));
  if (platte) a.push(teil(Q(0.26, 0.014, 0.2), 0x4a5258, [0, 0.038, -0.01], [0, 0, 0], 'gewebe'), teil(Q(0.18, 0.003, 0.012), 0x9aa0a6, [0, 0.046, -0.085], [0, 0, 0], 'metall'));
  return a;
}
const FORMEN = {
  mun_pistole: () => [...bew(magazin(0.075, 0.03, 0.017, 2, 0.08), [-0.075, 0, 0.0], [0, 0.2, 0]), teil(Q(0.1, 0.03, 0.06), 0xc8b27a, [0.03, 0.015, -0.02]), teil(Q(0.094, 0.002, 0.054), W, [0.03, 0.031, -0.02], [0, 0, 0], 'pappe_pist'), teil(Q(0.102, 0.012, 0.062), 0xaa9462, [0.03, 0.035, -0.02]),
    ...bew([teil(Z(0.0045, 0.019, 8), 0xc9a24a, [0, 0.0045, 0], [PI / 2, 0, 0], 'metall'), teil(Z(0.0008, 0.011, 8, 0.0045), 0xb8683a, [0, 0.0045, 0.015], [PI / 2, 0, 0], 'metall')], [-0.03, 0, 0.08], [0, 0.5, 0])],
  mun_gewehr: () => [-1, 0, 1].flatMap(i => bew(magazin(0.17, 0.04, 0.024, 4, 0.3), [i * 0.052 - 0.01, 0, -0.085], [0, -i * 0.07, 0])),
  mun_schrot: () => [teil(Q(0.15, 0.052, 0.08), 0xb8271e, [0, 0.026, 0]), teil(Q(0.152, 0.004, 0.082), 0x7a1a14, [0, 0.036, 0]), teil(Q(0.14, 0.002, 0.07), W, [0, 0.0535, 0], [0, 0, 0], 'schrot'),
    ...[[-0.04, 0.115, 0.4], [0.03, 0.125, -0.5]].flatMap(([x, z, ry]) => bew([teil(Z(0.0105, 0.05, 10), 0xc4342a, [0, 0.0105, 0], [PI / 2, 0, 0]), teil(Z(0.0112, 0.014, 10), 0xc9a24a, [0, 0.0105, -0.018], [PI / 2, 0, 0], 'metall'), teil(Z(0.0108, 0.002, 10), 0xe0c060, [0, 0.0105, -0.0255], [PI / 2, 0, 0])], [x, 0, z], [0, ry, 0]))],
  mun_gl40: () => schachtel(0x4a5636, 0x2a3320, 0xd9ad4e, 0.02, 0.1),   // 21.12. 40-mm-Granaten
  mun_vog25: () => vog25(),
  mun_rakete: () => [-0.065, 0.065].flatMap((z, i) => bew([teil(Z(0.0265, 0.2, 10), 0x6e7556, [0.02, 0.0345, 0], QUER, 'rakete'), teil(Z(0.043, 0.09, 12), 0x4e5a3a, [-0.12, 0.043, 0], QUER, 'gewebe'), teil(Z(0.012, 0.06, 12, 0.043), 0x4e5a3a, [-0.2, 0.043, 0], QUER, 'gewebe'), teil(Z(0.0128, 0.018, 8), 0x2e332a, [-0.24, 0.043, 0], QUER),
    teil(Z(0.0432, 0.01, 12), 0xd9ad4e, [-0.095, 0.043, 0], QUER), teil(Z(0.012, 0.045, 8, 0.0265), 0x3a4030, [0.145, 0.0345, 0], QUER), teil(Z(0.0275, 0.008, 10), 0x2f3328, [0.13, 0.0345, 0], QUER),
    ...[0, 1, 2, 3].map(k => teil(Q(0.05, 0.002, 0.03), 0x2f3328, [0.175, 0.0345, 0], [k * PI / 4, 0, 0]))], [0, 0, z], [0, i ? 0.06 : -0.05, 0])),
  mun_armbrust: () => [...[0, 1, 2].flatMap(i => bew([teil(Z(0.0042, 0.3, 6), 0xd4b27a, [0, 0.0042, 0], QUER, 'holz'), teil(Z(0.0004, 0.034, 6, 0.0048), 0xbfc4c8, [-0.167, 0.0042, 0], QUER, 'metall'), teil(Z(0.0048, 0.014, 6, 0.0048), 0xbfc4c8, [-0.15, 0.0042, 0], QUER, 'metall'),
    teil(Q(0.045, 0.0015, 0.016), 0xd0452c, [0.12, 0.0042, 0]), teil(Q(0.045, 0.016, 0.0015), 0xd0452c, [0.12, 0.0042, 0]), teil(Z(0.006, 0.006, 6), 0x2a2a2a, [0.152, 0.0042, 0], QUER)], [0, i * 0.0085, (i - 1) * 0.021], [0, (i - 1) * 0.03, 0])),
    teil(Z(0.026, 0.016, 10), 0x6a4a2a, [0.03, 0.0127, 0], QUER, 'gewebe')],
  medikit: () => [teil(Q(0.28, 0.095, 0.19), 0x4d5736, [0, 0.0475, 0], [0, 0, 0], 'gewebe'), teil(Q(0.288, 0.024, 0.196), 0x59643e, [0, 0.107, 0], [0, 0, 0], 'gewebe'), teil(Q(0.118, 0.002, 0.118), W, [0, 0.1205, 0.012], [0, 0, 0], 'kreuz'),
    teil(Q(0.27, 0.0075, 0.004), 0x9aa0a6, [0, 0.104, 0.098], [0, 0, 0], 'zip'), teil(Q(0.012, 0.014, 0.01), 0xb8bcc2, [0.12, 0.104, 0.1], [0, 0, 0], 'metall'), teil(Q(0.06, 0.04, 0.012), 0x4d5736, [0.07, 0.04, 0.1], [0, 0, 0], 'gewebe'), teil(Q(0.062, 0.006, 0.014), 0x59643e, [0.07, 0.062, 0.1]),
    teil(Tn(0.05, 0.007, PI, 12, 4), 0x26291f, [0, 0.1189, -0.07], [0, 0, 0], 'gewebe'), teil(Q(0.02, 0.012, 0.03), 0x26291f, [-0.05, 0.123, -0.07]), teil(Q(0.02, 0.012, 0.03), 0x26291f, [0.05, 0.123, -0.07]),
    teil(Q(0.03, 0.002, 0.03), W, [-0.11, 0.1205, 0.07], [0, 0, 0], 'kreuz')],
  verband: () => [teil(Q(0.1, 0.018, 0.068), W, [0.065, 0.009, 0.0], [0, 0, 0], 'folie'), teil(Q(0.012, 0.012, 0.068), 0x4a5036, [0.115, 0.008, 0.0], [0, 0, 0], 'rippen'), teil(Q(0.012, 0.012, 0.068), 0x4a5036, [0.015, 0.008, 0.0], [0, 0, 0], 'rippen'),
    teil(Z(0.034, 0.05, 16), 0xf2efe4, [-0.075, 0.034, 0.0], LIEGT, 'mull'), teil(Z(0.011, 0.052, 10), 0x8d8776, [-0.075, 0.034, 0.0], LIEGT), teil(Q(0.078, 0.0025, 0.048), W, [-0.0, 0.00125, 0.0], [0, 0, 0], 'mull'),
    teil(Q(0.07, 0.002, 0.046), W, [-0.04, 0.0035, 0.006], [0, 0.18, 0], 'mull')],
  spritze: () => [teil(Q(0.2, 0.004, 0.075), W, [0, 0.002, 0], [0, 0, 0], 'etikett'), teil(Z(0.0105, 0.09, 12), 0xdfeef2, [0, 0.0145, 0], QUER), teil(Zs(0.0108, 0.04, 12, PI / 2 - 1.2, 2.4), W, [-0.006, 0.0145, 0], QUER, 'spritze'), teil(Z(0.0108, 0.032, 12), 0x46c46c, [0.027, 0.0145, 0], QUER),
    teil(Z(0.0025, 0.07, 6), 0xdddddd, [-0.075, 0.0145, 0], QUER, 'metall'), teil(Z(0.0095, 0.004, 12), 0xdddddd, [-0.113, 0.0145, 0], QUER), teil(Q(0.003, 0.009, 0.04), 0xdfeef2, [0.043, 0.0145, 0]),
    teil(Z(0.0045, 0.013, 8, 0.0075), 0x3a8fd0, [0.0525, 0.0145, 0], QUER), teil(Z(0.0011, 0.032, 5), 0xcfd3d7, [0.074, 0.0145, 0], QUER, 'metall'), teil(Z(0.0058, 0.042, 8, 0.0075), 0xbfd8e4, [0.08, 0.0145, 0], QUER)],

  wasser: () => [teil(Z(0.04, 0.12, 16), 0x4d5236, [0, 0.12, 0], [0, 0, 0], 'gewebe', [1, 1, 0.68]), teil(Z(0.0425, 0.085, 16), SCHWARZ, [0, 0.0425, 0], [0, 0, 0], 'rippen', [1, 1, 0.7]), teil(Z(0.0425, 0.004, 16), 0x2a2d30, [0, 0.087, 0], [0, 0, 0], 'metall', [1, 1, 0.7]),
    teil(Z(0.018, 0.026, 12, 0.04), 0x4d5236, [0, 0.19, 0], [0, 0, 0], 'gewebe', [1, 1, 0.68]), teil(Z(0.016, 0.018, 10), 0x3a3d40, [0, 0.212, 0], [0, 0, 0], 'rippen'), teil(Z(0.0205, 0.016, 10), SCHWARZ, [0, 0.229, 0], [0, 0, 0], 'rippen'),
    teil(Q(0.012, 0.11, 0.003), 0x32361f, [0.0, 0.11, 0.028], [0, 0, 0], 'gewebe'), teil(Q(0.04, 0.012, 0.004), 0x32361f, [0.0, 0.2, 0.0268], [0, 0, 0], 'gewebe'), teil(Tn(0.02, 0.003, PI, 10, 4), 0x23262a, [0, 0.235, 0], [0, PI / 2, 0], 'rippen')],
  konserve: () => [teil(Z(0.0375, 0.1, 16), 0x525e3c, [0, 0.05, 0], [0, 0, 0], 'gewebe'), teil(Zs(0.0382, 0.07, 16, 0.45, 5.4), W, [0, 0.05, 0], [0, 0, 0], 'epa'), teil(Z(0.0388, 0.008, 16), 0xa3a8ac, [0, 0.0045, 0], [0, 0, 0], 'metall'), teil(Z(0.0388, 0.008, 16), 0xa3a8ac, [0, 0.0955, 0], [0, 0, 0], 'metall'),
    teil(Z(0.0345, 0.002, 16), 0xb4b8bc, [0, 0.1005, 0], [0, 0, 0], 'metall'), teil(Tn(0.011, 0.0016, PI * 2, 10, 3), 0x8a9096, [0.013, 0.103, 0], LIEGT), teil(Q(0.016, 0.0016, 0.007), 0x8a9096, [0.003, 0.103, 0])],
  riegel: () => [teil(Q(0.15, 0.014, 0.062), W, [0, 0.007, 0.0], [0, 0.1, 0], 'epa_riegel'), teil(Q(0.012, 0.01, 0.064), 0x484e33, [-0.077, 0.006, 0.0], [0, 0.1, 0], 'rippen'), teil(Q(0.012, 0.01, 0.064), 0x484e33, [0.077, 0.006, 0.0], [0, 0.1, 0], 'rippen'),
    teil(Q(0.15, 0.013, 0.062), W, [0.02, 0.0205, 0.045], [0, -0.45, 0], 'epa_riegel'), teil(Q(0.012, 0.01, 0.064), 0x484e33, [-0.0565, 0.019, 0.0605], [0, -0.45, 0], 'rippen'), teil(Q(0.012, 0.01, 0.064), 0x484e33, [0.095, 0.019, 0.0295], [0, -0.45, 0], 'rippen')],
  bretter: () => [0, 1, 2].flatMap(i => { const l = [0.7, 0.62, 0.55][i], bt = [0.1, 0.12, 0.09][i]; return [teil(Q(l, 0.035, bt), [0xe0b078, 0xd09c62, 0xe8bc86][i], [(i - 1) * 0.03, 0.02 + i * 0.036, (i - 1) * 0.015], [0, (i - 1) * 0.18, 0], 'holz'), teil(Q(0.012, 0.004, 0.012), 0x55575a, [(i - 1) * 0.03 + l / 2 - 0.05, 0.04 + i * 0.036, (i - 1) * 0.015], [0, (i - 1) * 0.18, 0])]; }),
  rucksack: () => [teil(Q(0.3, 0.34, 0.17), W, [0, 0.17, 0], [0, 0, 0], 'tarn'), teil(Z(0.085, 0.3, 12), W, [0, 0.34, 0], [0, 0, PI / 2], 'tarn'),
    teil(Q(0.05, 0.19, 0.115), W, [-0.175, 0.105, 0.01], [0, 0, 0], 'tarn'), teil(Q(0.05, 0.19, 0.115), W, [0.175, 0.105, 0.01], [0, 0, 0], 'tarn'), teil(Q(0.052, 0.034, 0.12), W, [-0.175, 0.2, 0.01], [0, 0, 0], 'tarn'), teil(Q(0.052, 0.034, 0.12), W, [0.175, 0.2, 0.01], [0, 0, 0], 'tarn'),
    teil(Q(0.26, 0.2, 0.07), W, [0, 0.12, 0.115], [0, 0, 0], 'tarn'), teil(Q(0.264, 0.03, 0.074), W, [0, 0.235, 0.115], [0, 0, 0], 'tarn'), teil(Q(0.03, 0.2, 0.005), 0x2f3524, [-0.07, 0.14, 0.152], [0, 0, 0], 'gewebe'),
    teil(Q(0.03, 0.2, 0.005), 0x2f3524, [0.07, 0.14, 0.152], [0, 0, 0], 'gewebe'), teil(Q(0.3, 0.025, 0.005), 0x2f3524, [0, 0.27, 0.0865], [0, 0, 0], 'gewebe'), teil(Q(0.018, 0.022, 0.01), 0x1b1d1f, [-0.07, 0.23, 0.156], [0, 0, 0], 'metall'), teil(Q(0.018, 0.022, 0.01), 0x1b1d1f, [0.07, 0.23, 0.156], [0, 0, 0], 'metall'),
    teil(Q(0.018, 0.022, 0.01), 0x1b1d1f, [0, 0.27, 0.09], [0, 0, 0], 'metall'), teil(Tn(0.035, 0.007, PI, 10, 4), 0x2f3524, [0, 0.4, 0], [0, 0, 0], 'gewebe'), teil(Tn(0.1, 0.012, PI, 10, 4), 0x2f3524, [-0.06, 0.2, -0.088], [0, PI / 2, PI / 2 + 0.0], 'gewebe'), teil(Tn(0.1, 0.012, PI, 10, 4), 0x2f3524, [0.06, 0.2, -0.088], [0, PI / 2, PI / 2 + 0.0], 'gewebe')],
  helm: () => [teil(Halb(0.125, 18, 6), W, [0, 0, 0], [0, 0, 0], 'tarn', [1, 1.1, 1.2]), teil(Z(0.1, 0.012, 18, 0.1), 0x1c1e1c, [0, 0.045, 0], [0, 0, 0], 'gewebe', [1.17, 1, 1.4]), teil(Z(0.1275, 0.008, 18, 0.1275), 0x2c3228, [0, 0.004, 0], [0, 0, 0], 'gewebe', [1, 1, 1.2]),
    teil(Tn(0.074, 0.0035, PI, 12, 3), 0x2e3326, [0, 0.0035, 0.135], [PI / 2, 0, 0], 'gewebe', [1, 1, 0.6]), teil(Q(0.012, 0.016, 0.03), 0x2e3326, [-0.0745, 0.012, 0.125], [0, 0, 0], 'gewebe'), teil(Q(0.012, 0.016, 0.03), 0x2e3326, [0.0745, 0.012, 0.125], [0, 0, 0], 'gewebe'),
    teil(Q(0.016, 0.01, 0.014), 0x6a7076, [0.0, 0.125, 0.15], [0.3, 0, 0], 'metall')],
  splitterweste: () => weste(W, 'tarn', 0x4a5236, false),
  schutzweste: () => weste(0x3a4046, 'gewebe', 0x2c3236, true),
  taschenlampe: () => [teil(Z(0.0155, 0.14, 14), 0x2c2f33, [0.03, 0.0275, 0], QUER, 'rippen'), teil(Z(0.0285, 0.05, 16, 0.0185), 0x34383d, [-0.062, 0.0285, 0], QUER, 'metall'), teil(Z(0.025, 0.004, 16), 0xfff0b0, [-0.088, 0.0285, 0], QUER), teil(Z(0.0292, 0.006, 16), 0x25282b, [-0.083, 0.0285, 0], QUER, 'rippen'),
    teil(Z(0.0175, 0.012, 12), 0x23262a, [0.107, 0.0275, 0], QUER, 'rippen'), teil(Q(0.016, 0.007, 0.012), 0xd0452c, [0.015, 0.0585, 0]), teil(Tn(0.012, 0.0014, PI * 2, 10, 3), 0x8a9096, [0.119, 0.0275, 0], [0, PI / 2, 0], 'metall'), teil(Q(0.012, 0.0025, 0.012), 0x6a7076, [0.04, 0.0585, 0], [0, 0, 0], 'metall')],
  fernglas: () => [-1, 1].flatMap(s => [teil(Z(0.0255, 0.11, 14), 0x25282a, [0, 0.0285, s * 0.036], QUER, 'rippen'), teil(Z(0.031, 0.022, 14), 0x15171a, [0.062, 0.0285, s * 0.036], QUER, 'rippen'), teil(Z(0.0245, 0.003, 14), 0x2a4f7a, [0.0735, 0.0285, s * 0.036], QUER), teil(Z(0.0185, 0.014, 12), 0x16181a, [-0.062, 0.0285, s * 0.036], QUER, 'rippen'), teil(Z(0.016, 0.003, 12), 0x1a2a40, [-0.0695, 0.0285, s * 0.036], QUER),
    teil(Q(0.045, 0.03, 0.0455), 0x1d2022, [-0.025, 0.0285, s * 0.036])]).concat([teil(Q(0.03, 0.012, 0.045), 0x25282a, [0.0, 0.0285, 0], [0, 0, 0], 'rippen'), teil(Z(0.011, 0.028, 10), 0x16181a, [-0.005, 0.0495, 0], [PI / 2, 0, 0], 'rippen'), teil(Tn(0.05, 0.003, PI * 1.2, 12, 3), 0x3a3a30, [0.0, 0.0, 0.0], [PI / 2, 0, 0], 'gewebe')].slice(0, 2)),
  funkgeraet: () => [teil(Q(0.075, 0.042, 0.158), 0x2f3b2a, [0, 0.021, 0], [0, 0, 0], 'gewebe'), teil(Q(0.067, 0.002, 0.122), W, [0, 0.043, 0.012], [0, 0, 0], 'funk'), teil(Z(0.0075, 0.03, 8), 0x15171a, [-0.022, 0.0555, -0.075], [0, 0, 0], 'rippen'), teil(Z(0.0035, 0.19, 6, 0.0055), 0x15171a, [-0.022, 0.114, -0.149], [-0.9, 0, 0]),
    teil(Q(0.012, 0.022, 0.035), 0x1a1c1a, [0.0435, 0.022, 0.0], [0, 0, 0], 'rippen'), teil(Z(0.011, 0.014, 10), 0x1a1c1a, [0.022, 0.049, -0.062], [0, 0, 0], 'rippen'), teil(Q(0.075, 0.003, 0.008), 0x13170f, [0, 0.043, -0.066])],
  autoschluessel: () => [teil(Q(0.036, 0.011, 0.062), 0x17191d, [0.03, 0.0055, 0], [0, 0.15, 0], 'rippen'), teil(Q(0.0385, 0.004, 0.064), 0xbfc4ca, [0.03, 0.0055, 0], [0, 0.15, 0], 'metall'), teil(Q(0.03, 0.001, 0.052), 0x24272c, [0.03, 0.0115, 0], [0, 0.15, 0], 'gewebe'), teil(Q(0.012, 0.002, 0.012), 0x3aa0ff, [0.028, 0.0125, -0.013], [0, 0.15, 0]), teil(Q(0.012, 0.002, 0.012), 0xd5d9de, [0.032, 0.0125, 0.012], [0, 0.15, 0], 'metall'),
    teil(Q(0.012, 0.0014, 0.075), 0xd5d9de, [-0.042, 0.0035, 0.012], [0, 0.15, 0], 'metall'), teil(Q(0.004, 0.0014, 0.0035), 0xd5d9de, [-0.044, 0.0035, 0.045], [0, 0.15, 0]), teil(Q(0.004, 0.0014, 0.004), 0xd5d9de, [-0.038, 0.0035, 0.028], [0, 0.15, 0]), teil(Tn(0.017, 0.0016, PI * 2, 12, 3), 0xbfc4ca, [0.065, 0.003, 0.023], LIEGT, 'metall')],
  benzin: () => [teil(Q(0.34, 0.3, 0.15), 0xb92318, [0, 0.19, 0]), teil(Q(0.3, 0.26, 0.002), 0xd02a1c, [0, 0.19, 0.0765], [0, 0, 0], 'kanister'), teil(Q(0.3, 0.26, 0.002), 0xd02a1c, [0, 0.19, -0.0765], [0, PI, 0], 'kanister'), teil(Q(0.34, 0.04, 0.15), 0x8e1a13, [0, 0.02, 0]),
    ...[-0.145, 0, 0.145].map(x => teil(Q(0.05, 0.12, 0.14), 0xa01e14, [x, 0.4, 0])), teil(Q(0.34, 0.03, 0.14), 0xa01e14, [0, 0.485, 0]),
    teil(Z(0.019, 0.04, 8), 0x8a9096, [0.07, 0.355, 0], [0, 0, 0], 'metall'), teil(Z(0.025, 0.022, 10), 0x1e2022, [0.07, 0.386, 0], [0, 0, 0], 'rippen'), teil(Q(0.04, 0.008, 0.012), 0x4a4e52, [0.07, 0.4, 0]),
    teil(Q(0.1, 0.06, 0.002), W, [-0.08, 0.27, 0.0775], [0, 0, 0], 'benzin')],
  granate: () => granateTeile(true),
  molotow: () => flascheTeile(),
  schalldaempfer: () => [teil(Z(0.0195, 0.17, 16), 0x2b2e32, [0.01, 0.0195, 0], QUER, 'metall'), ...[-0.045, -0.015, 0.015, 0.045].map(x => teil(Z(0.0203, 0.007, 16), 0x16181b, [x, 0.0195, 0], QUER, 'rippen')), teil(Z(0.0185, 0.012, 16), 0x6a7077, [-0.081, 0.0195, 0], QUER, 'metall'), teil(Z(0.007, 0.004, 10), 0x050505, [-0.0875, 0.0195, 0], QUER),
    teil(Z(0.013, 0.03, 12), 0x7a8086, [0.1, 0.0195, 0], QUER, 'metall'), teil(Z(0.0143, 0.004, 12), 0x3a3e42, [0.088, 0.0195, 0], QUER, 'rippen'), teil(Z(0.0145, 0.003, 12), 0x3a3e42, [0.108, 0.0195, 0], QUER, 'rippen')],
  kampfheadset: () => [teil(Tn(0.078, 0.009, PI, 16, 4), 0x3a4230, [0, 0.05, 0], [0, 0, 0], 'gewebe'), teil(Q(0.05, 0.004, 0.022), 0x1a1c1a, [0, 0.131, 0], [0, 0, 0], 'gewebe'),
    ...[-1, 1].flatMap(s => [teil(Z(0.046, 0.04, 16), 0x4a5238, [s * 0.082, 0.05, 0], QUER, 'gewebe', [1, 1, 1.2]), teil(Z(0.042, 0.018, 16), 0x181a18, [s * 0.0605, 0.05, 0], QUER, 'gewebe', [1, 1, 1.2]), teil(Z(0.03, 0.005, 16), 0x2a2e24, [s * 0.1055, 0.05, 0], QUER, 'metall', [1, 1, 1.1]), teil(Z(0.012, 0.006, 10), 0xc9a24a, [s * 0.1085, 0.05, 0], QUER, 'metall'), teil(Q(0.016, 0.02, 0.024), 0x1a1c1a, [s * 0.082, 0.098, 0])]),
    teil(Z(0.0032, 0.06, 6), 0x15171a, [0.103, 0.03, 0.08], LIEGT), teil(Z(0.0032, 0.07, 6), 0x15171a, [0.07, 0.03, 0.112], QUER), teil(Z(0.007, 0.018, 8), 0x2a2c2a, [0.032, 0.03, 0.112], QUER, 'gewebe')],
};
FORMEN.rauch = () => rauchTeile();
FORMEN.granate_wurf = () => granateTeile(false);
FORMEN.spritze_hand = () => [teil(Z(0.0011, 0.032, 5), 0xcfd3d7, [0, 0.016, 0], [0, 0, 0], 'metall'), teil(Z(0.0058, 0.012, 8, 0.0045), 0x3a8fd0, [0, 0.038, 0]), teil(Z(0.0105, 0.09, 12), 0xdfeef2, [0, 0.09, 0]), teil(Z(0.0108, 0.03, 12), 0x46c46c, [0, 0.075, 0]),
  teil(Zs(0.0108, 0.04, 12, -1.2, 2.4), W, [0, 0.11, 0], [0, 0, 0], 'spritze'), teil(Q(0.04, 0.003, 0.009), 0xdfeef2, [0, 0.1365, 0]), teil(Z(0.0025, 0.07, 6), 0xdddddd, [0, 0.17, 0], [0, 0, 0], 'metall'), teil(Z(0.0095, 0.004, 12), 0xdddddd, [0, 0.207, 0])];
FORMEN.verband_hand = () => [teil(Z(0.034, 0.05, 16), 0xf2efe4, [0, 0.105, 0], [0, 0, 0], 'mull'), teil(Z(0.011, 0.052, 10), 0x8d8776, [0, 0.105, 0]), teil(Q(0.046, 0.08, 0.002), W, [0.0345, 0.04, 0.0], [0, 0, 0.04], 'mull')];
const beutelNeu = () => [teil(Z(0.09, 0.3, 14), 0x5d6848, [0, 0.09, 0], QUER, 'gewebe'), teil(Halb(0.09, 12, 4), 0x5d6848, [0.15, 0.09, 0], [0, 0, -PI / 2], 'gewebe'), teil(Halb(0.09, 12, 4), 0x5d6848, [-0.15, 0.09, 0], [0, 0, PI / 2], 'gewebe'),
  teil(Z(0.0925, 0.022, 14), 0x2c3222, [0.06, 0.09, 0], QUER, 'gewebe'), teil(Z(0.0925, 0.022, 14), 0x2c3222, [-0.06, 0.09, 0], QUER, 'gewebe'), teil(Tn(0.04, 0.005, PI, 10, 4), 0x2c3222, [0, 0.18, 0], [0, 0, 0], 'gewebe'), teil(Q(0.06, 0.003, 0.012), 0x2c3222, [0.0, 0.003, 0.1]), teil(Z(0.003, 0.08, 5), 0x2c3222, [0.17, 0.02, 0.05], [0.4, 0, 0.4])];

const netze = new Map(), netzeEinfach = new Map();
// Eckenfarben leicht verschatten (unten dunkler) – eingebackene Verschattung für die Stehformen
function schatten(g) {
  g.computeBoundingBox(); const p = g.attributes.position, c = g.attributes.color, y0 = g.boundingBox.min.y, h = Math.max(0.02, g.boundingBox.max.y - y0);
  for (let i = 0; i < p.count; i++) { const f = 0.8 + 0.2 * Math.min(1, (p.getY(i) - y0) / h); c.setXYZ(i, c.getX(i) * f, c.getY(i) * f, c.getZ(i) * f); }
  return g;
}
function bauen(liste) { const g = schatten(mergeGeometries(liste)); g.computeBoundingBox(); return g; }
// Nahe, detaillierte Form (Ursprung unten Mitte, Meter, ohne GROSS)
export function dingGeometrie(id) { let g = netze.get(id); if (!g) netze.set(id, g = bauen((FORMEN[id] ?? beutelNeu)())); return g; }
// Einfache Grundform (schwache Geräte, Ferne)
export function dingGeometrieEinfach(id) { let g = netzeEinfach.get(id); if (!g) netzeEinfach.set(id, g = bauen((EINFACH[id] ?? beutelEinfach)())); return g; }
export const hatForm = id => !!FORMEN[id];

export const BODEN_SCHEIN = 60;   // s: so lange leuchten Schein und Ring eines Fundstücks
let gemeinsam = null;
function teileHolen() {
  if (gemeinsam) return gemeinsam;
  const G = 64, px = new Uint8Array(G * G * 4);
  for (let y = 0; y < G; y++) for (let x = 0; x < G; x++) { const r = Math.hypot(x - 31.5, y - 31.5) / 32, a = Math.max(0, 1 - r) ** 1.4 + 0.5 * Math.max(0, 1 - Math.abs(r - 0.72) / 0.08); px.set([255, 226, 150, Math.round(255 * Math.min(1, a))], (y * G + x) * 4); }
  const t = new THREE.DataTexture(px, G, G); t.magFilter = t.minFilter = THREE.LinearFilter; t.needsUpdate = true;
  let atlas;
  if (typeof document === 'undefined') atlas = new THREE.DataTexture(new Uint8Array([255, 255, 255, 255]), 1, 1);
  else { atlas = new THREE.CanvasTexture(atlasZeichnen()); atlas.anisotropy = 4; }
  atlas.colorSpace = THREE.SRGBColorSpace; atlas.needsUpdate = true;
  return (gemeinsam = {
    mat: new THREE.MeshStandardMaterial({ vertexColors: true, map: atlas, roughness: 0.8, metalness: 0 }),
    matEinfach: new THREE.MeshLambertMaterial({ vertexColors: true }),
    scheibe: new THREE.PlaneGeometry(1, 1).rotateX(-Math.PI / 2),
    schein: new THREE.MeshBasicMaterial({ map: t, transparent: true, opacity: 0.5, depthWrite: false, blending: THREE.AdditiveBlending, polygonOffset: true, polygonOffsetFactor: -3, polygonOffsetUnits: -3 }),
  });
}
// Gemeinsames Material der Fundstücke (mit Atlas) – auch für Wurfkörper und Hand-Gegenstände
export function dingMaterial() { return teileHolen().mat; }
// Objekt am Boden; modelle = waffenmodelleLaden(). 0.98.6 Gregor: schwebendes Inventarbild darüber entfernt
// 18.12. Die neuen Formen sind maßstabsgetreu und damit oft kleiner als die alten (Granate, Dose, Verband): am Boden mindestens 90 % der alten Größe, damit man sie findet
const groessen = new Map();
const masse = g => { g.computeBoundingBox(); const v = g.boundingBox.getSize(new THREE.Vector3()); return Math.max(v.x, v.y, v.z); };
export function nahSkala(id) {
  if (!groessen.has(id)) groessen.set(id, GROSS * Math.min(2.2, Math.max(1, 0.9 * masse(dingGeometrieEinfach(id)) / masse(dingGeometrie(id)))));
  return groessen.get(id);
}
export function bodenObjekt(id, modelle = null, saat = 0) {
  const t = teileHolen(), g = new THREE.Group(), dreh = new THREE.Group(); dreh.rotation.y = (saat * 2.4) % (Math.PI * 2); g.add(dreh);
  const roh = WAFFEN_LIEGEN.includes(id) ? modelle?.roh?.[id] : null;
  let breit = 0.6;
  if (roh) {
    const w = roh.clone(true); w.traverse(o => { if (o.isMesh) { o.frustumCulled = true; o.castShadow = true; } });
    w.position.set(0, 0, 0); w.rotation.set(Math.PI / 2, 0, 0); w.scale.setScalar(1.1); w.updateMatrixWorld(true);   // auf die Seite gelegt
    const box = new THREE.Box3().setFromObject(w), mitte = box.getCenter(new THREE.Vector3());
    w.position.set(-mitte.x, 0.015 - box.min.y, -mitte.z); dreh.add(w); breit = Math.max(0.6, (box.max.x - box.min.x) * 1.15);
  } else {
    const dreiecke = g => (g.index ? g.index.count : g.attributes.position.count) / 3;
    if (dreiecke(dingGeometrieEinfach(id)) >= dreiecke(dingGeometrie(id))) {   // 18.12. die alte Form ist nicht billiger (Granate: Kugel 868 gegen 428) → überall die neue
      const nah = new THREE.Mesh(dingGeometrie(id), t.mat); nah.scale.setScalar(nahSkala(id)); nah.castShadow = true; nah.position.y = 0.01; dreh.add(nah);
      const s = new THREE.Mesh(t.scheibe, t.schein); s.scale.setScalar(breit); s.position.y = 0.025; s.renderOrder = 2; g.add(s); g.userData.schein = s; return g;
    }
    const fern = new THREE.Mesh(dingGeometrieEinfach(id), t.matEinfach); fern.scale.setScalar(GROSS); fern.castShadow = true;
    if (SPAREN) { fern.position.y = 0.01; dreh.add(fern); }
    else {   // nah: neue Form, ab FERN_AB Metern die einfache (THREE.LOD)
      const nah = new THREE.Mesh(dingGeometrie(id), t.mat); nah.scale.setScalar(nahSkala(id)); nah.castShadow = true;
      const lod = new THREE.LOD(); lod.position.y = 0.01; lod.addLevel(nah, 0); lod.addLevel(fern, FERN_AB); dreh.add(lod);
    }
  }
  const s = new THREE.Mesh(t.scheibe, t.schein); s.scale.setScalar(breit); s.position.y = 0.025; s.renderOrder = 2; g.add(s); g.userData.schein = s;
  return g;
}

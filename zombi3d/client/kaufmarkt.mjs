// 16.12.2026 Gregor: „verbessere Kaufland Gebäude und Parkplatz, siehe Maps für Vorlage“ – Darstellung des Kaufmarkts (erfundener Name, keine echten Marken): offenes Vordach mit rotem Band
// und großem Schild, Glasfront mit blaugrünen Rahmen, Ladenpassage, helle Wandplatten mit Betonsockel, Anlieferung, Lüftungsrohre, Glaspavillon, Lichtkuppeln, Solarfelder, Bordsteine der
// Grüninseln, Wagenunterstände, Paketstation, Ladesäulen, Werbemast. Maße und Hindernisse: gemeinsam/kaufmarkt.mjs. Alles ein Netz mit einem selbst gemalten Bild (dazu ein Netz Glas).
import * as THREE from 'three';
import { schnittAnwenden } from './innenschnitt.mjs';
import { Bau } from './einrichtungen.mjs';
import { frontMalen } from './ladenfront.mjs';
import { belagZeichnen } from './belag.mjs';
import { imRing } from '../gemeinsam/orte.mjs';
import { km, kmLokal, kmNummern, kmBelag, KM_U, KM_N, KM_VORDACH, KM_STUETZE, KM_PAVILLON, KM_PAV_PFOSTEN, KM_INSELN, KM_WAGEN, KM_UNTERSTAND, KM_DINGE } from '../gemeinsam/kaufmarkt.mjs';

const SCHRIFT = 'system-ui, "Segoe UI", Roboto, Arial, sans-serif', B = 2048, H = 1024, ROT = '#c8141c', PETROL = '#1f6f74';
const FLACH = { rot: ROT, weiss: '#e9e9e5', platte: '#dfe0dc', grau: '#8b9094', dunkel: '#2b2e31', zink: '#a9aeb1', beton: '#a19f98', petrol: PETROL, gelb: '#f0bd13', stahl: '#c4c9cc', holz: '#6b4a33', terrakotta: '#7a5342', schwarz: '#15171a', licht: '#fff3d6', untersicht: '#cfd0cb' };
// Ausstattung der Läden in der Passage: Art (client/ladenfront.mjs), Name (erfunden), Farben
const LAEDEN = [['schuhe', 'Schuhhaus Leisten', '#f4f4f0', '#1c2b3a'], ['baecker', 'Backstube Korn', '#7a3b12', '#ffe9c4'], ['lotto', 'Lotto & Zeitung', '#f4c20d', '#b01217'], ['kram', 'Schlüssel & Schuh', '#20507a', '#f4f4f0']];
const ZELLEN = {
  schild: [0, 0, 640, 160], band: [0, 160, 512, 64], glas1: [0, 224, 256, 256], glas2: [256, 224, 256, 256], tuer: [512, 224, 256, 256], tor: [768, 224, 128, 128], dock: [896, 224, 128, 128], gitter: [768, 352, 128, 128], solar: [896, 352, 128, 128],
  wand: [0, 480, 256, 256], sockel: [256, 480, 256, 128], paket: [512, 480, 256, 128], wagen: [512, 608, 256, 64], wagenschild: [512, 672, 128, 128], mast: [768, 480, 256, 448], laden: [640, 672, 64, 128], kuppel: [704, 672, 64, 64], stufen: [704, 736, 64, 64],
  f0: [1024, 0, 512, 224], f1: [1536, 0, 512, 224], f2: [1024, 224, 512, 224], f3: [1536, 224, 512, 224], n0: [1024, 448, 512, 64], n1: [1536, 448, 512, 64], n2: [1024, 512, 512, 64], n3: [1536, 512, 512, 64], oeff: [1024, 576, 128, 192], pfeil: [1152, 576, 256, 64], leiter: [1408, 576, 64, 256],
};
const zufall = s => { const v = Math.sin(s * 12.9898) * 43758.5453; return v - Math.floor(v); };
const korbSymbol = (g, x, y, r) => {   // erfundenes Zeichen: weißer Einkaufskorb auf roter Scheibe
  g.fillStyle = ROT; g.beginPath(); g.arc(x, y, r, 0, 7); g.fill(); g.strokeStyle = '#fff'; g.fillStyle = '#fff'; g.lineWidth = r * 0.11; g.lineJoin = 'round';
  g.beginPath(); g.moveTo(x - r * 0.62, y - r * 0.12); g.lineTo(x + r * 0.62, y - r * 0.12); g.lineTo(x + r * 0.44, y + r * 0.52); g.lineTo(x - r * 0.44, y + r * 0.52); g.closePath(); g.fill();
  g.beginPath(); g.arc(x, y - r * 0.12, r * 0.36, Math.PI, 2 * Math.PI); g.stroke(); g.strokeStyle = ROT; g.lineWidth = r * 0.07; for (const q of [-0.22, 0, 0.22]) { g.beginPath(); g.moveTo(x + q * r, y + r * 0.02); g.lineTo(x + q * r * 0.86, y + r * 0.4); g.stroke(); }
};
let ATLAS = null;
function atlas() {
  if (ATLAS) return ATLAS;
  const c = document.createElement('canvas'); c.width = B; c.height = H; const g = c.getContext('2d'), zellen = new Map();
  Object.keys(FLACH).forEach((n, i) => { g.fillStyle = FLACH[n]; g.fillRect(i * 20, 1000, 16, 16); const u = (i * 20 + 8) / B, v = 1 - 1008 / H; zellen.set(n, { u0: u, u1: u + 1e-5, v0: v - 1e-5, v1: v }); });
  const text = (t, x, y, px, farbe, breit, dick = 800, aus = 'center') => { g.fillStyle = farbe; g.font = `${dick} ${px}px ${SCHRIFT}`; g.textAlign = aus; g.textBaseline = 'middle'; g.fillText(t, x, y, breit); };
  const rr = (x, y, w, h, f) => { g.fillStyle = f; g.fillRect(x, y, w, h); };
  const M = {
    schild(w, h) { rr(0, 0, w, h, '#f5f5f2'); g.strokeStyle = '#c9cbc8'; g.lineWidth = 4; g.strokeRect(3, 3, w - 6, h - 6); korbSymbol(g, 82, h / 2, 58); text('Kaufmarkt', 396, h * 0.53, 92, ROT, 460, 900); },
    band(w, h) { rr(0, 0, w, h, ROT); rr(0, 0, w, 4, '#e0575c'); rr(0, h - 5, w, 5, '#7d0d12'); g.fillStyle = 'rgba(0,0,0,0.16)'; for (let x = 0; x < w; x += 128) g.fillRect(x, 0, 2, h); },
    glas1: (w, h) => glasfront(w, h, 1), glas2: (w, h) => glasfront(w, h, 2),
    tuer(w, h) {   // Schiebetür: roter Rahmen, zwei Flügel, Blick in den hellen Windfang
      innen(w, h, 5); g.fillStyle = ROT; for (const x of [0, w / 2 - 5, w - 10]) g.fillRect(x, 0, 10, h); g.fillRect(0, h - 8, w, 8); rr(0, 0, w, 34, ROT); text('EINGANG', w / 2, 18, 24, '#fff', w - 20);
      for (const x of [w * 0.25, w * 0.75]) { g.fillStyle = 'rgba(255,255,255,0.85)'; g.beginPath(); g.arc(x, h * 0.52, 13, 0, 7); g.fill(); text('↔', x, h * 0.52, 20, ROT, 30); } spiegel(w, h);
    },
    tor(w, h) { rr(0, 0, w, h, '#979c9f'); for (let y = 0; y < h; y += 9) { g.fillStyle = 'rgba(0,0,0,0.2)'; g.fillRect(0, y + 7, w, 2); g.fillStyle = 'rgba(255,255,255,0.14)'; g.fillRect(0, y, w, 2); } rr(0, 0, 4, h, '#5c6164'); rr(w - 4, 0, 4, h, '#5c6164'); },
    dock(w, h) { rr(0, 0, w, h, '#1b1d1f'); rr(16, 18, w - 32, h - 18, '#b7bcbe'); for (let y = 18; y < h; y += 18) rr(16, y, w - 32, 2, '#83888b'); rr(0, 0, w, 10, '#2c2f31'); g.fillStyle = '#f0bd13'; for (let y = 20; y < h; y += 24) { g.fillRect(2, y, 10, 12); g.fillRect(w - 12, y, 10, 12); } },
    gitter(w, h) { rr(0, 0, w, h, '#b9bdbe'); for (let y = 6; y < h - 4; y += 8) { rr(6, y, w - 12, 4, '#4b5053'); rr(6, y + 4, w - 12, 2, '#e3e5e5'); } g.strokeStyle = '#8e9395'; g.lineWidth = 6; g.strokeRect(3, 3, w - 6, h - 6); },
    solar(w, h) { rr(0, 0, w, h, '#10192c'); g.strokeStyle = '#2b3d5e'; g.lineWidth = 1.5; for (let x = 0; x <= w; x += w / 6) { g.beginPath(); g.moveTo(x, 0); g.lineTo(x, h); g.stroke(); } for (let y = 0; y <= h; y += h / 10) { g.beginPath(); g.moveTo(0, y); g.lineTo(w, y); g.stroke(); } g.strokeStyle = '#8e959c'; g.lineWidth = 4; g.strokeRect(1, 1, w - 2, h - 2); },
    wand(w, h) { for (let x = 0; x < w; x += 64) { const t = 0.975 + zufall(x + 3) * 0.04; rr(x, 0, 64, h, `rgb(${226 * t | 0},${227 * t | 0},${222 * t | 0})`); rr(x, 0, 2, h, '#b4b6b2'); rr(x + 2, 0, 1, h, '#f6f6f3'); } const v = g.createLinearGradient(0, 0, 0, h); v.addColorStop(0, 'rgba(70,72,66,0.14)'); v.addColorStop(0.25, 'rgba(70,72,66,0)'); g.fillStyle = v; g.fillRect(0, 0, w, h); for (let i = 0; i < 14; i++) { g.fillStyle = `rgba(80,82,72,${0.03 + zufall(i) * 0.05})`; g.fillRect(zufall(i + 20) * w, 0, 2 + zufall(i + 40) * 5, h * (0.2 + zufall(i + 60) * 0.6)); } },
    sockel(w, h) { rr(0, 0, w, h, '#9b9992'); for (let i = 0; i < 700; i++) { const q = 130 + zufall(i) * 50; g.fillStyle = `rgba(${q},${q},${q - 6},0.35)`; g.fillRect(zufall(i + 900) * w, zufall(i + 1900) * h, 2 + zufall(i + 7) * 4, 2); } rr(0, 0, w, 3, '#c8c6bf'); rr(0, 0, 2, h, '#6f6d67'); const v = g.createLinearGradient(0, h * 0.5, 0, h); v.addColorStop(0, 'rgba(50,48,38,0)'); v.addColorStop(1, 'rgba(50,48,38,0.45)'); g.fillStyle = v; g.fillRect(0, h * 0.5, w, h * 0.5); },
    paket(w, h) { rr(0, 0, w, h, '#f0bd13'); for (let i = 0; i < 8; i++) for (let j = 0; j < 4; j++) { if (i === 3 && j > 0) continue; g.strokeStyle = '#8a6a06'; g.lineWidth = 2; g.strokeRect(i * 32 + 1, 26 + j * 25, 30, 24); rr(i * 32 + 24, 36 + j * 25, 3, 5, '#333'); } rr(98, 54, 28, 60, '#2b2e31'); rr(102, 60, 20, 16, '#9fd0e8'); text('Paketstation', w / 2, 13, 18, '#1c1c1c', w - 10); },
    wagen(w, h) { g.clearRect(0, 0, w, h); g.strokeStyle = '#c9ced2'; g.lineWidth = 2.4; for (let x = 4; x < w; x += 13) { g.beginPath(); g.moveTo(x, 6); g.lineTo(x + 4, h - 4); g.stroke(); } for (let y = 8; y < h; y += 13) { g.beginPath(); g.moveTo(0, y); g.lineTo(w, y); g.stroke(); } for (let x = 20; x < w; x += 24) { rr(x, 0, 12, 7, ROT); rr(x + 2, 7, 3, h - 10, '#e6e9eb'); } },
    wagenschild(w, h) { rr(0, 0, w, h, '#f5f5f2'); korbSymbol(g, w / 2, 48, 36); text('Wagen', w / 2, 102, 26, '#222', w - 8); },
    mast(w, h) {   // vier Tafeln übereinander, dazu der Parkhinweis
      rr(0, 0, w, h, '#f5f5f2'); korbSymbol(g, w / 2, 62, 46); text('Kaufmarkt', w / 2, 136, 46, ROT, w - 16, 900);
      const tafel = (y, hh, f, s, t, px) => { rr(0, y, w, hh, f); text(t, w / 2, y + hh / 2, px, s, w - 18); rr(0, y, w, 4, '#b9bbb8'); };
      tafel(170, 64, '#1c2b3a', '#f4f4f0', 'Schuhhaus Leisten', 28); tafel(234, 60, '#7a3b12', '#ffe9c4', 'Backstube Korn', 28); tafel(294, 60, '#f4c20d', '#b01217', 'Lotto & Zeitung', 28); tafel(354, 94, '#1d58a8', '#ffffff', 'P  100 m rechts', 30);
      g.strokeStyle = '#8f9291'; g.lineWidth = 5; g.strokeRect(2, 2, w - 4, h - 4);
    },
    laden(w, h) { rr(0, 0, w, h, '#eceeed'); rr(0, 0, w, 20, '#1f8a54'); text('LADEN', w / 2, 11, 13, '#fff', w - 4); rr(12, 30, 40, 26, '#12212b'); rr(16, 34, 32, 12, '#5fd08c'); rr(20, 70, 24, 24, '#24272a'); g.fillStyle = '#d7dadb'; g.beginPath(); g.arc(32, 82, 8, 0, 7); g.fill(); },
    kuppel(w, h) { rr(0, 0, w, h, '#f1f3f2'); const v = g.createRadialGradient(w / 2, h / 2, 4, w / 2, h / 2, w * 0.7); v.addColorStop(0, '#ffffff'); v.addColorStop(1, '#c2c8c8'); g.fillStyle = v; g.fillRect(4, 4, w - 8, h - 8); },
    stufen(w, h) { rr(0, 0, w, h, '#8c8f90'); for (let y = 0; y < h; y += 8) rr(0, y, w, 2, '#5d6061'); },
    oeff(w, h) { rr(0, 0, w, h, '#f5f5f2'); rr(0, 0, w, 34, ROT); text('Geöffnet', w / 2, 18, 22, '#fff', w - 8); ['Mo–Sa', '7 – 20 Uhr', '', 'Wir haben', 'noch Wasser', 'und Batterien'].forEach((t, i) => text(t, w / 2, 56 + i * 24, 17, '#222', w - 10, i > 2 ? 500 : 700)); },
    pfeil(w, h) { rr(0, 0, w, h, '#f5f5f2'); korbSymbol(g, 34, h / 2, 24); text('Eingang  →', 150, h / 2, 30, ROT, 180); },
    leiter(w, h) { g.clearRect(0, 0, w, h); rr(8, 0, 6, h, '#b9bec1'); rr(w - 14, 0, 6, h, '#b9bec1'); for (let y = 6; y < h; y += 16) rr(8, y, w - 16, 4, '#a3a8ab'); },
  };
  const spiegel = (w, h) => { g.fillStyle = 'rgba(205,225,240,0.13)'; g.beginPath(); g.moveTo(0, h); g.lineTo(w * 0.38, 0); g.lineTo(w * 0.62, 0); g.lineTo(w * 0.24, h); g.fill(); };
  const innen = (w, h, s) => {   // heller Markt hinter Glas: Deckenlicht, Regale mit bunten Waren, Boden
    const v = g.createLinearGradient(0, 0, 0, h); v.addColorStop(0, '#5c6668'); v.addColorStop(0.3, '#8d948f'); v.addColorStop(1, '#6f6d66'); g.fillStyle = v; g.fillRect(0, 0, w, h);
    for (let i = 0; i < 4; i++) rr(w * (0.06 + i * 0.25), h * 0.08 + i % 2 * 6, w * 0.17, 5, '#f7f3de');
    for (let r = 0; r < 3; r++) { const x = w * (0.04 + r * 0.33), b = w * 0.26, y = h * 0.34; rr(x, y, b, h * 0.5, '#3d4244'); for (let k = 0; k < 4; k++) for (let i = 0; i < 9; i++) { const q = zufall(s * 97 + r * 31 + k * 13 + i); if (q < 0.12) continue; rr(x + 2 + i * (b - 4) / 9, y + 5 + k * h * 0.122, (b - 4) / 9 - 1, h * 0.095, ['#b8372f', '#d9a520', '#2f6fa8', '#4b8f4a', '#dcd7c8', '#b86a2a'][Math.floor(q * 60) % 6]); } }
    rr(0, h * 0.86, w, h * 0.14, '#8d897e');
  };
  const glasfront = (w, h, s) => {
    innen(w, h, s); if (s === 2) { rr(w * 0.5, h * 0.36, w * 0.42, h * 0.3, '#f6f2e6'); text('ANGEBOT', w * 0.71, h * 0.43, 20, ROT, w * 0.38); text('0,99', w * 0.71, h * 0.56, 36, '#1c1c1c', w * 0.36, 900); }
    spiegel(w, h); g.fillStyle = PETROL; for (const x of [0, w / 2 - 5, w - 10]) g.fillRect(x, 0, 10, h); g.fillRect(0, 0, w, 12); g.fillRect(0, h * 0.22, w, 8); g.fillRect(0, h - 26, w, 26); g.fillStyle = 'rgba(255,255,255,0.18)'; for (const x of [0, w / 2 - 5, w - 10]) g.fillRect(x, 0, 2, h);
  };
  LAEDEN.forEach(([art, name, farbe, schrift], i) => { M['f' + i] = (w, h) => frontMalen(g, art, farbe, schrift, w, h); M['n' + i] = (w, h) => { rr(0, 0, w, h, farbe); g.strokeStyle = schrift; g.lineWidth = 3; g.strokeRect(4, 4, w - 8, h - 8); text(name, w / 2, h * 0.54, 40, schrift, w - 30); }; });
  for (const [n, [x, y, w, h]] of Object.entries(ZELLEN)) { g.save(); g.translate(x, y); g.beginPath(); g.rect(0, 0, w, h); g.clip(); M[n](w, h); g.restore(); zellen.set(n, { u0: (x + 1) / B, u1: (x + w - 1) / B, v0: 1 - (y + h - 1) / H, v1: 1 - (y + 1) / H }); }
  const bild = new THREE.CanvasTexture(c); bild.colorSpace = THREE.SRGBColorSpace; bild.anisotropy = 8; return (ATLAS = { bild, zellen });
}

// ---------------------------------------------------------------- Bauen
const KUPPELN = [[-22, -12.2], [-8, -12.2], [-22, -28.8], [-8, -28.8], [-22, -45], [-8, -45], [7.4, -20], [7.4, -38], [19, -14], [19, -30], [19, -47], [25, -22], [25, -40], [38, -12.4], [52, -12.4], [66, -12.4], [40, -28.6], [58, -28.6], [72, -28.6], [38, -44.8], [54, -44.8], [70, -44.8], [-23.5, 4], [-14.5, 10]];
// Solarfelder auf den nach Südwesten geneigten Dächern: a0, a1, d0, d1
const SOLAR = [[35, 73, -56, -50.2], [35, 73, -39.6, -34], [35, 73, -24, -18]];

function bauen(b, glas, Z, y0, dach) {
  const z = n => Z.get(n), T = (a, d) => { const [x, zz] = km(a, d); return y0(x, zz); }, P = (a, d, y) => { const [x, zz] = km(a, d); return [x, y, zz]; };
  // Tafel an einer Wand: Wandlinie von (a0, d0) nach (a1, d1), Außenseite n = (na, nd); u läuft von außen gesehen von links nach rechts
  const tafel = (a0, d0, a1, d1, n, yu, yo, zelle, vor = 0.06, t) => {
    const p = [a0 + n[0] * vor, d0 + n[1] * vor], q = [a1 + n[0] * vor, d1 + n[1] * vor], re = (a1 - a0) * n[1] - (d1 - d0) * n[0] > 0, [l, r] = re ? [q, p] : [p, q];
    b.viereck(P(...l, yu), P(...r, yu), P(...r, yo), P(...l, yo), z(zelle), false, t);
  };
  const quader = (a0, d0, a1, d1, yu, yo, seite, oben = seite, unten = null) => {
    const E = [[a0, d0], [a1, d0], [a1, d1], [a0, d1]], S = z(seite), um = (a1 - a0) * (d1 - d0) > 0 ? E : [...E].reverse();
    for (let i = 0; i < 4; i++) { const p = um[i], q = um[(i + 1) % 4]; b.viereck(P(...q, yu), P(...p, yu), P(...p, yo), P(...q, yo), S, true); }
    b.viereck(P(...um[0], yo), P(...um[1], yo), P(...um[2], yo), P(...um[3], yo), z(oben), true); if (unten) b.viereck(P(...um[3], yu), P(...um[2], yu), P(...um[1], yu), P(...um[0], yu), z(unten), true);
  };
  const V = KM_VORDACH, yA = -4.07;   // Bodenhöhe vor dem Eingang

  // ---- Vordächer: Platte mit heller Untersicht, Blende, Stützen mit roter Manschette
  for (const [name, v] of Object.entries(V)) {
    const [a0, d0, a1, d1] = v.r, g = T((a0 + a1) / 2, (d0 + d1) / 2), yu = (name === 'terrasse' ? -4.35 : yA) + v.h, yo = yu + v.dicke;
    quader(a0, d0, a1, d1, yu, yo - 0.06, name === 'terrasse' ? 'terrakotta' : 'weiss', name === 'terrasse' ? 'terrakotta' : 'grau', 'untersicht');
    quader(a0 - 0.08, d0 - 0.08, a1 + 0.08, d1 + 0.08, yo - 0.1, yo, 'grau');   // Blechkante
    for (const [a, d] of v.stuetzen) { const s = KM_STUETZE / 2, t = T(a, d); quader(a - s, d - s, a + s, d + s, t - 0.1, yu, 'weiss'); quader(a - s - 0.015, d - s - 0.015, a + s + 0.015, d + s + 0.015, t + 0.45, t + 1.0, name === 'arkade' || name === 'passage' ? 'rot' : 'gelb'); }
    if (name !== 'terrasse') { const n = Math.max(1, Math.round((a1 - a0) / 4)), m = Math.max(1, Math.round((d1 - d0) / 5)); for (let i = 0; i < n; i++) for (let j = 0; j < m; j++) { const a = a0 + (i + 0.5) * (a1 - a0) / n, d = d0 + (j + 0.5) * (d1 - d0) / m; quader(a - 0.7, d - 0.09, a + 0.7, d + 0.09, yu - 0.06, yu + 0.01, 'licht', 'licht', 'licht'); } }
    void g;
  }
  // ---- Rotes Band um Arkade und Passage, großes Schild mit Strahlern
  const yB = yA + V.arkade.h + 0.06, bandO = yB + 0.82, pB = yA + V.passage.h + 0.04, bandP = pB + 0.74;
  for (let a = 0; a < 45.7; a += 5.08) tafel(a, 0, Math.min(45.7, a + 5.08), 0, [0, 1], yB, bandO, 'band', 0.1);
  tafel(45.7, -3, 45.7, 0, [1, 0], yB, bandO, 'band', 0.1);
  for (let d = 0; d < 18.3; d += 6.1) tafel(0, d, 0, d + 6.1, [1, 0], pB, bandP, 'band', 0.1);
  for (let a = -10.6; a < 0; a += 5.3) tafel(a, 18.3, a + 5.3, 18.3, [0, 1], pB, bandP, 'band', 0.1);
  { const a = 16.5, sb = 5.2, yu = bandO - 0.28, yo = yu + 2.6; quader(a - sb - 0.1, -0.15, a + sb + 0.1, 0.12, yu - 0.1, yo + 0.1, 'grau'); tafel(a - sb, 0.12, a + sb, 0.12, [0, 1], yu, yo, 'schild', 0.03);
    for (const q of [-3.9, -1.3, 1.3, 3.9]) { quader(a + q - 0.03, 0, a + q + 0.03, 0.9, yo + 0.1, yo + 0.16, 'dunkel'); quader(a + q - 0.12, 0.75, a + q + 0.12, 1.05, yo - 0.02, yo + 0.16, 'dunkel', 'dunkel', 'licht'); } }
  tafel(-9.6, 18.3, -2.2, 18.3, [0, 1], bandP + 0.1, bandP + 1.95, 'schild', 0.08); quader(-9.7, 18.15, -2.1, 18.35, bandP, bandP + 2.0, 'grau');
  // ---- Eingangsfront unter dem Vordach: Glasfelder, Schiebetüren; darüber bis zum Dachrand helle Wand
  const feld = (a0, a1, d, yu, yo, zellen) => { const n = Math.max(1, Math.round((a1 - a0) / 3.2)), w = (a1 - a0) / n; for (let i = 0; i < n; i++) tafel(a0 + i * w, d, a0 + (i + 1) * w, d, [0, 1], yu, yo, zellen(i, n), 0.07); };
  const ao = yA + V.arkade.h + 0.02;
  feld(8.4, 13.2, -3.3, yA, ao, () => 'glas1'); tafel(13.2, -3.3, 16.4, -3.3, [0, 1], yA, ao, 'tuer', 0.12); tafel(16.4, -3.3, 19.6, -3.3, [0, 1], yA, ao, 'tuer', 0.12); feld(19.6, 23.7, -3.3, yA, ao, () => 'glas1');
  feld(23.7, 43.2, -2.9, yA, ao, i => (i === 2 ? 'tor' : i % 2 ? 'glas2' : 'glas1')); tafel(43.2, -2.9, 45.7, -2.9, [0, 1], yA, ao, 'tor', 0.07);
  tafel(20.2, -3.2, 21.1, -3.2, [0, 1], yA + 1.1, yA + 2.4, 'oeff', 0.14);
  // Wände der Passage: vier Läden (zwei an der Schuhladen-Seite, zwei an der Stirnseite)
  const laden = (i, a0, d0, a1, d1, n) => { tafel(a0, d0, a1, d1, n, yA, yA + 2.75, 'f' + i, 0.1); tafel(a0, d0, a1, d1, n, yA + 2.82, yA + 3.5, 'n' + i, 0.14); };
  for (const [p, q, n] of [[[-10.6, -8.4], [-10.6, 18.3], [1, 0]], [[-10.6, -8.4], [5, -8.4], [0, 1]], [[5, -8.4], [5, -6.7], [-1, 0]], [[5, -6.7], [8.4, -3.3], [-0.707, 0.707]]]) wandFeld(p, q, n, yA - 0.1, yA + 6.6);
  wandFeld([0, 0], [0, -8.4], [-1, 0], yA + V.arkade.h + 0.9, yA + V.passage.h);
  laden(0, -10.6, 17.2, -10.6, 9.2, [1, 0]); laden(1, -10.6, 8, -10.6, 1.4, [1, 0]); laden(2, -10.6, 0.2, -10.6, -6.4, [1, 0]); laden(3, -9.4, -8.4, -3.2, -8.4, [0, 1]);
  tafel(-2.4, -8.4, 1.6, -8.4, [0, 1], yA + 2.6, yA + 3.5, 'pfeil', 0.12);
  // Wand über dem Vordach, Nische und Nordostfront bis zur Ostecke
  wandFeld([8.4, -3.3], [23.7, -3.3], [0, 1], bandO - 0.2, bandO + 0.45); wandFeld([45.7, -8.3], [75.9, -8.3], [0, 1], yA - 0.1, yA + 1.1, 'sockel'); wandFeld([45.7, -8.3], [45.7, -2.9], [1, 0], yA - 0.1, yA + 3.4);
  wandFeld([4.8, -57.3], [82.8, -57.2], [0, -1], -2.74, -0.9);   // alte Fensteröffnungen der Rückseite
  for (const a of [56, 61.5, 67]) { tafel(a, -8.3, a + 3.4, -8.3, [0, 1], yA + 1.5, yA + 3.2, 'glas1', 0.09); }
  function wandFeld(p, q, n, yu, yo, zelle = 'wand') { const l = Math.hypot(q[0] - p[0], q[1] - p[1]), k = Math.max(1, Math.round(l / 4)); for (let i = 0; i < k; i++) { const A = i / k, E = (i + 1) / k; tafel(p[0] + (q[0] - p[0]) * A, p[1] + (q[1] - p[1]) * A, p[0] + (q[0] - p[0]) * E, p[1] + (q[1] - p[1]) * E, n, yu, yo, zelle, 0.05); } }
  // ---- Betonsockel rundum (verdeckt die alten Fensteröffnungen in Bodenhöhe), Regenrohre
  for (const [p, q, n] of [[[-27.6, 18.3], [-27.6, -57.3], [-1, 0]], [[-27.6, 18.3], [-10.6, 18.3], [0, 1]], [[75.9, -8.3], [75.9, -22], [1, 0]], [[75.9, -22], [82.7, -22], [0, 1]], [[82.7, -22], [82.7, -57.2], [1, 0]], [[4.8, -57.3], [82.8, -57.2], [0, -1]], [[-27.2, -51.9], [4.8, -51.9], [0, -1]]]) {
    const l = Math.hypot(q[0] - p[0], q[1] - p[1]), k = Math.round(l / 4), re = n;
    for (let i = 0; i < k; i++) { const A = [p[0] + (q[0] - p[0]) * i / k, p[1] + (q[1] - p[1]) * i / k], E = [p[0] + (q[0] - p[0]) * (i + 1) / k, p[1] + (q[1] - p[1]) * (i + 1) / k], t = Math.min(T(A[0] + n[0], A[1] + n[1]), T(E[0] + n[0], E[1] + n[1])); tafel(A[0], A[1], E[0], E[1], re, t - 0.3, -2.72, 'sockel', 0.1); b.viereck(P(A[0], A[1], -2.72), P(E[0], E[1], -2.72), P(E[0] + n[0] * 0.1, E[1] + n[1] * 0.1, -2.72), P(A[0] + n[0] * 0.1, A[1] + n[1] * 0.1, -2.72), z('beton'), true); if (i % 4 === 2) { const r = [A[0] + n[0] * 0.14, A[1] + n[1] * 0.14]; b.kegel(...P(...r, t - 0.1), 0.07, 0.07, 1.2 - t + 0.1, z('zink'), 6, 0, true); } }
  }
  // ---- Blumenstraße: Edelstahl-Abluftrohre mit Schellen, Lüftungsgitter, Steigleiter mit Podest, blaugrüne Türen
  for (const d of [-31.5, -33]) { const t = T(-28.4, d); b.kegel(...P(-28.15, d, t + 1.5), 0.28, 0.28, 8.6, z('stahl'), 12, 0, true); b.kegel(...P(-28.15, d, t + 10.1), 0.4, 0.4, 0.12, z('zink'), 12, 0, true); for (const h of [2.4, 4.6, 6.6]) b.kegel(...P(-28.15, d, t + h), 0.31, 0.31, 0.08, z('grau'), 12, 0, true); quader(-28.5, d - 0.35, -27.6, d + 0.35, t + 1.1, t + 1.55, 'zink'); }
  for (const d of [-41, -9, 6.5]) tafel(-27.6, d, -27.6, d + 3.4, [-1, 0], -1.6, 0.1, 'gitter', 0.1);
  { const d = -26.5, t = T(-28, d); tafel(-27.6, d, -27.6, d + 0.7, [-1, 0], t + 2.2, 3.1, 'leiter', 0.28); quader(-28.7, d - 1.1, -27.5, d + 0.9, 2.2, 2.3, 'zink', 'stufen', 'stufen'); for (const [p, q] of [[[-28.7, d - 1.1], [-28.7, d + 0.9]], [[-28.7, d - 1.1], [-27.6, d - 1.1]]]) for (const h of [2.75, 3.25]) quader(Math.min(p[0], q[0]) - 0.02, Math.min(p[1], q[1]) - 0.02, Math.max(p[0], q[0]) + 0.02, Math.max(p[1], q[1]) + 0.02, h, h + 0.05, 'zink'); }
  for (const d of [-46.5, 1.5]) { const t = T(-28.4, d); tafel(-27.6, d, -27.6, d + 1.2, [-1, 0], t, t + 2.2, 'petrol', 0.13); }
  tafel(-27.6, -11.8, -27.6, -21.8, [-1, 0], 0.1, 2.6, 'schild', 0.12);
  // ---- Überdachung an der Thüringer-Wald-Straße: großes Schild; Anlieferung: Rolltore mit Gummipuffern und Rampenkante
  tafel(-26, -57.3, -17.6, -57.3, [0, -1], yA + V.rampe.h + 0.75, yA + V.rampe.h + 2.75, 'schild', 0.1); quader(-26.1, -57.3, -17.5, -57.1, yA + V.rampe.h + 0.65, yA + V.rampe.h + 2.85, 'grau');
  for (const a of KM_DINGE.dock) { const t = T(a, -58.2); tafel(a, -57.3, a + 3.6, -57.3, [0, -1], t + 0.1, t + 3.7, 'dock', 0.16); quader(a - 0.2, -58.0, a + 3.8, -57.3, t + 3.7, t + 3.95, 'grau'); for (const s of [0.2, 3.1]) quader(a + s, -57.75, a + s + 0.3, -57.3, t + 0.3, t + 0.9, 'schwarz'); }

  // ---- Dach: Lichtkuppeln und Solarfelder auf der wahren Dachfläche, Lüfter
  for (const [a, d] of KUPPELN) { const q = [[-0.9, -1.5], [0.9, -1.5], [0.9, 1.5], [-0.9, 1.5]].map(([s, t]) => [a + s, d + t, dach(a + s, d + t)]); if (q.some(v => v[2] === null)) continue; const hoch = q.map(([s, t, y]) => P(a + (s - a) * 0.86, d + (t - d) * 0.86, y + 0.42)), tief = q.map(([s, t, y]) => P(s, t, y - 0.05)); for (let i = 0; i < 4; i++) { const k = (i + 1) % 4; b.viereck(tief[k], tief[i], hoch[i], hoch[k], z('zink'), true); } b.viereck(hoch[0], hoch[1], hoch[2], hoch[3], z('kuppel')); }
  for (const [a0, a1, d0, d1] of SOLAR) for (let a = a0; a + 1.75 < a1; a += 1.85) for (let k = 0; k < 2; k++) { const u = d0 + k * (d1 - d0) / 2, o = u + (d1 - d0) / 2 - 0.12, q = [[a, u], [a + 1.75, u], [a + 1.75, o], [a, o]].map(([s, t]) => [s, t, dach(s, t)]); if (q.some(v => v[2] === null)) continue; b.viereck(...q.map(([s, t, y]) => P(s, t, y + 0.14)), z('solar')); }

  // ---- Glaspavillon: Stützen, Bögen, Sparren, Glasfelder
  { const V2 = KM_PAVILLON, F = V2.felder, ring = (r, i) => { const w = V2.w0 + (V2.w1 - V2.w0) * i / F; return [V2.a + Math.cos(w) * r, V2.d + Math.sin(w) * r]; }, g = -4.6, yv = r => g + V2.h0 + (V2.h1 - V2.h0) * (r - V2.r0) / (V2.r1 - V2.r0), stab = (p, q, yp, yq, s = 0.05) => {
    const l = Math.hypot(q[0] - p[0], q[1] - p[1]) || 1, ta = -(q[1] - p[1]) / l * s, td = (q[0] - p[0]) / l * s, E = (o, f, y, h) => P(o[0] + ta * f, o[1] + td * f, y + h);
    for (const f of [1, -1]) b.viereck(E(p, f, yp, -0.07), E(q, f, yq, -0.07), E(q, f, yq, 0.07), E(p, f, yp, 0.07), z('weiss'), true); for (const h of [0.07, -0.07]) b.viereck(E(p, 1, yp, h), E(q, 1, yq, h), E(q, -1, yq, h), E(p, -1, yp, h), z('weiss'), true); };
    KM_PAV_PFOSTEN.forEach(([a, d], i) => { const t = T(a, d); quader(a - 0.07, d - 0.07, a + 0.07, d + 0.07, t - 0.2, g + V2.h1, 'weiss'); stab(ring(V2.r0, i), ring(V2.r1, i), yv(V2.r0), yv(V2.r1)); if (i % 2 === 0) { const [pa, pd] = ring(V2.r0, i), tt = T(pa, pd); if (pa > 76.4 && !(pd < -21)) quader(pa - 0.07, pd - 0.07, pa + 0.07, pd + 0.07, tt - 0.2, yv(V2.r0), 'weiss'); } });
    for (let i = 0; i < F; i++) for (let k = 0; k <= 4; k++) { const r = V2.r0 + (V2.r1 - V2.r0) * k / 4; stab(ring(r, i), ring(r, i + 1), yv(r), yv(r), 0.035); if (k < 4) { const r2 = V2.r0 + (V2.r1 - V2.r0) * (k + 1) / 4, q = [ring(r, i), ring(r2, i), ring(r2, i + 1), ring(r, i + 1)]; glas.viereck(P(...q[0], yv(r) + 0.08), P(...q[1], yv(r2) + 0.08), P(...q[2], yv(r2) + 0.08), P(...q[3], yv(r) + 0.08), z('weiss'), true); } } }

  // ---- Parkplatz: Bordsteine der Inseln, Wagenunterstände, Paketstation, Ladesäulen, Einkaufswagen, Werbemast
  for (const { p, b: hb } of KM_INSELN) for (let i = 1; i < p.length; i++) {
    const o = p[i - 1], q = p[i], l = Math.hypot(q[0] - o[0], q[1] - o[1]), ta = (q[0] - o[0]) / l, td = (q[1] - o[1]) / l, n = Math.max(1, Math.round(l / 2)), stein = (a0, d0, a1, d1) => {   // 12 cm breiter Stein zwischen zwei Punkten
      const la = a1 - a0, ld = d1 - d0, ll = Math.hypot(la, ld), na = -ld / ll * 0.07, nd = la / ll * 0.07, y = [T(a0, d0), T(a1, d1)], E = (k, s, h) => P((k ? a1 : a0) + na * s, (k ? d1 : d0) + nd * s, y[k] + h);
      b.viereck(E(0, 1, -0.05), E(1, 1, -0.05), E(1, 1, 0.11), E(0, 1, 0.11), z('beton'), true); b.viereck(E(1, -1, -0.05), E(0, -1, -0.05), E(0, -1, 0.11), E(1, -1, 0.11), z('beton'), true); b.viereck(E(0, 1, 0.11), E(1, 1, 0.11), E(1, -1, 0.11), E(0, -1, 0.11), z('beton'), true);
    };
    for (const s of [1, -1]) for (let k = 0; k < n; k++) { const A = k / n * l, E = (k + 1) / n * l; stein(o[0] + ta * A - td * hb * s, o[1] + td * A + ta * hb * s, o[0] + ta * E - td * hb * s, o[1] + td * E + ta * hb * s); }
    for (const [e, v] of [[o, i === 1], [q, i === p.length - 1]]) if (v) stein(e[0] - td * hb, e[1] + ta * hb, e[0] + td * hb, e[1] - ta * hb);
  }
  const U = KM_UNTERSTAND;
  for (const [a, d] of KM_WAGEN) {
    const t = T(a, d), s = U.b / 2, l = U.l / 2; for (const p of [-1, 1]) for (const q of [-1, 0, 1]) quader(a + p * s - 0.035, d + q * l - 0.035, a + p * s + 0.035, d + q * l + 0.035, t - 0.1, t + U.h, 'zink');
    quader(a - s - 0.15, d - l - 0.15, a + s + 0.15, d + l + 0.15, t + U.h, t + U.h + 0.07, 'zink', 'stahl', 'untersicht'); for (const p of [-1, 1]) glas.viereck(P(a + p * s, d - l, t + 0.25), P(a + p * s, d + l, t + 0.25), P(a + p * s, d + l, t + U.h - 0.3), P(a + p * s, d - l, t + U.h - 0.3), z('weiss'), true);
    for (const p of [-0.55, 0.55]) wagen(a + p, d - 0.1, 0, 1, 3.8, t); tafel(a - 0.6, d + l + 0.15, a + 0.6, d + l + 0.15, [0, 1], t + U.h - 0.1, t + U.h + 1.0, 'wagenschild', 0.02); tafel(a - 0.6, d - l - 0.15, a + 0.6, d - l - 0.15, [0, -1], t + U.h - 0.1, t + U.h + 1.0, 'wagenschild', 0.02);
  }
  function wagen(a, d, ra, rd, l, t) {   // ineinandergeschobene Einkaufswagen: Gitterkorb, Griffe, Räder
    const p = [a - ra * l / 2, d - rd * l / 2], q = [a + ra * l / 2, d + rd * l / 2], w = 0.27; for (const s of [-1, 1]) tafel(p[0] - rd * w * s, p[1] + ra * w * s, q[0] - rd * w * s, q[1] + ra * w * s, [-rd * s, ra * s], t + 0.12, t + 1.02, 'wagen', 0);
    const n = Math.round(l / 0.42); for (let i = 0; i <= n; i++) { const c = [p[0] + (q[0] - p[0]) * i / n, p[1] + (q[1] - p[1]) * i / n]; quader(c[0] - Math.abs(rd) * w - 0.02, c[1] - Math.abs(ra) * w - 0.02, c[0] + Math.abs(rd) * w + 0.02, c[1] + Math.abs(ra) * w + 0.02, t + 1.0, t + 1.04, i % 1 ? 'zink' : 'rot'); }
    b.viereck(P(p[0] - rd * w, p[1] + ra * w, t + 0.5), P(q[0] - rd * w, q[1] + ra * w, t + 0.5), P(q[0] + rd * w, q[1] - ra * w, t + 0.5), P(p[0] + rd * w, p[1] - ra * w, t + 0.5), z('wagen'));
    for (const c of [p, q]) quader(c[0] - 0.05 - Math.abs(rd) * 0.2, c[1] - 0.05 - Math.abs(ra) * 0.2, c[0] + 0.05 + Math.abs(rd) * 0.2, c[1] + 0.05 + Math.abs(ra) * 0.2, t, t + 0.12, 'schwarz');
  }
  for (const [a, d, l] of KM_DINGE.wagen) wagen(a, d, 1, 0, l, T(a, d));
  { const [a, d, l, tf, h] = KM_DINGE.paket, t = T(a, d); quader(a - l / 2, d - tf / 2, a + l / 2, d + tf / 2, t - 0.1, t + h, 'gelb', 'dunkel'); tafel(a - l / 2, d + tf / 2, a + l / 2, d + tf / 2, [0, 1], t + 0.05, t + h, 'paket', 0.02); quader(a - l / 2 - 0.1, d - tf / 2, a + l / 2 + 0.1, d + tf / 2 + 0.5, t + h + 0.15, t + h + 0.22, 'dunkel'); }
  for (const [a, d] of KM_DINGE.ladesaeulen) { const t = T(a, d); quader(a - 0.2, d - 0.25, a + 0.2, d + 0.25, t - 0.05, t + 1.7, 'weiss', 'grau'); for (const s of [1, -1]) tafel(a + s * 0.2, d - 0.22, a + s * 0.2, d + 0.22, [s, 0], t + 0.5, t + 1.65, 'laden', 0.02); }
  { const [a, d, l, , h] = KM_DINGE.mast, t = T(a, d); for (const s of [-1, 1]) quader(a - 0.13, d + s * (l / 2 - 0.15) - 0.13, a + 0.13, d + s * (l / 2 - 0.15) + 0.13, t - 0.2, t + h, 'rot'); quader(a - 0.16, d - l / 2 + 0.3, a + 0.16, d + l / 2 - 0.3, t + 3.6, t + h - 0.2, 'grau'); for (const s of [1, -1]) tafel(a + s * 0.16, d - l / 2 + 0.32, a + s * 0.16, d + l / 2 - 0.32, [s, 0], t + 3.65, t + h - 0.25, 'mast', 0.02); }
}

// Höhe der Dachfläche des Markts an (a, d) aus den Ebenen des amtlichen Gebäudemodells: Satteldächer mit gleicher Neigung, First und Traufe je Feld
const QUER = [[-16.8, -25.5, -33, -0.02], [-33, -41.1, -49, 0]];
function dachHoehe(netze) {   // netze: Dreiecke [[a, d, y] × 3] in eigenen Achsen
  return (a, d) => { let best = null; for (const t of netze) { const [p, q, r] = t, D = (q[0] - p[0]) * (r[1] - p[1]) - (r[0] - p[0]) * (q[1] - p[1]); if (Math.abs(D) < 1e-6) continue; const u = ((a - p[0]) * (r[1] - p[1]) - (r[0] - p[0]) * (d - p[1])) / D, v = ((q[0] - p[0]) * (d - p[1]) - (a - p[0]) * (q[1] - p[1])) / D; if (u < -0.01 || v < -0.01 || u + v > 1.01) continue; const y = p[2] + u * (q[2] - p[2]) + v * (r[2] - p[2]); if (best === null || y > best) best = y; } return best; };
}
void QUER;

export class Kaufmarkt {
  constructor({ scene, daten }) {
    this.da = kmNummern(daten.hausInfo); if (!this.da) return;
    this.scene = scene; this.daten = daten; this.ring = daten.grund[this.da.haus]; this.gebaut = false;
    this.belag = belagZeichnen(scene, { art: 'platten', flaechen: kmBelag(), gelaende: daten.gelaende, meta: daten.meta, achse: KM_U, ursprung: km(0, 0) });
  }
  // Dachnetz der Hauskachel (client/haeuser.mjs meldet es): daraus Höhen für Kuppeln und Solarfelder; erst dann wird gezeichnet (einmal, bleibt stehen)
  dachNetz(g) {
    if (!this.da || this.gebaut) return; const p = g.attributes.position.array, idx = g.index.array, netze = [];
    for (let i = 0; i < idx.length; i += 3) { const v = [0, 1, 2].map(k => { const o = idx[i + k] * 3, [a, d] = kmLokal(p[o], p[o + 2]); return [a, d, p[o + 1]]; }), a = (v[0][0] + v[1][0] + v[2][0]) / 3, d = (v[0][1] + v[1][1] + v[2][1]) / 3; if (a > -29 && a < 89 && d > -59 && d < 19) netze.push(v); }
    if (!netze.length) return; this.gebaut = true;
    const A = atlas(), b = new Bau(), glas = new Bau(), gel = this.daten.gelaende; bauen(b, glas, A.zellen, (x, z) => gel.terrainAn(x, z), dachHoehe(netze));
    const mat = new THREE.MeshLambertMaterial({ map: A.bild, alphaTest: 0.4, side: THREE.DoubleSide, emissive: 0xffffff, emissiveMap: A.bild, emissiveIntensity: 0.05 }); mat.customProgramCacheKey = () => 'kaufmarkt';
    const n = b.netz(schnittAnwenden(mat)); n.castShadow = n.receiveShadow = true; n.name = 'kaufmarkt';
    const gm = new THREE.MeshLambertMaterial({ color: 0xbfd6dc, transparent: true, opacity: 0.28, depthWrite: false, side: THREE.DoubleSide }), gn = glas.netz(gm); gn.name = 'kaufmarkt-glas';
    this.scene.add(n, gn); this.netze = [n, gn]; this.dreiecke = (b.i.length + glas.i.length) / 3;
  }
}
// Für client/haeuser.mjs: alte Fenster, Tür und Tore des Markts weglassen (saßen halb im Boden), Dach heller, Wände an den Vordächern stehen lassen
export function kmHausregeln(daten) {
  const da = kmNummern(daten.hausInfo); if (!da) return null;
  const ring = daten.grund[da.haus], anWand = (x, z) => { const [a, d] = kmLokal(x, z); return a > -29 && a < 84 && d > -58.5 && d < 19.5; };
  return { ohne: (name, x, z) => anWand(x, z), behalten: (name, r, g, b) => name === 'wand' && Math.abs(r - 206) < 3 && Math.abs(g - 204) < 3 && Math.abs(b - 207) < 3,
    dach(g) { const p = g.attributes.position.array, c = g.attributes.color.array; for (let i = 0; i < c.length; i += 3) { const x = p[i], z = p[i + 2]; if (!anWand(x, z) || !(imRing(ring, x, z) || true)) continue; c[i] = 196; c[i + 1] = 198; c[i + 2] = 199; } g.attributes.color.needsUpdate = true; } };
}
export { KM_N };

// 0.99.43 Straßenausstattung zeichnen (Standorte: gemeinsam/strassenausstattung.mjs): Verkehrszeichen an Masten, Ampeln (ohne Strom: dunkel),
// Gullys, Schachtdeckel und Asphaltflicken. Die Zeichen werden selbst auf eine Leinwand gemalt (keine fremden Bilder), alles zusammen sind
// fünf Zeichenaufrufe für die ganze Karte. Reine Kulisse: kein Hindernis (wie die Laternen).
import { lochAus } from './erdwerke.mjs';
import { ws } from '../gemeinsam/weltschrift.mjs';
import * as THREE from 'three';
import { texturieren, FELD as SP } from './sperrbild.mjs';   // 20.12. P5: Textur statt Einheitsfarbe (CC0, client/sperrbild.mjs)

const ZELLE = 256, SPALTEN = 8, ZEILEN = 4;
// Zeichen: Zelle im Bild, Größe der Tafel (m), Form
export const ZEICHEN = {
  '205': { b: 0.9, h: 0.8 }, '206': { b: 0.6, h: 0.6 }, '306': { b: 0.6, h: 0.6 }, '274.1': { b: 0.6, h: 0.84 }, '274.2': { b: 0.6, h: 0.84 },
  '325.1': { b: 0.9, h: 0.6 }, '325.2': { b: 0.9, h: 0.6 }, '220': { b: 1.0, h: 0.33 }, '267': { b: 0.6, h: 0.6 }, '283': { b: 0.6, h: 0.6 }, '286': { b: 0.6, h: 0.6 },
  '350': { b: 0.6, h: 0.6 }, '224': { b: 0.45, h: 0.45 }, '310': { b: 1.2, h: 0.62 }, '311': { b: 1.2, h: 0.62 },
  '201': { b: 1.1, h: 1.1 }, '151': { b: 0.9, h: 0.8 },   // 13.12. Bahnübergang: Andreaskreuz, „Unbeschrankter Bahnübergang“ (Dampflok)
  '357': { b: 0.6, h: 0.6 }, '136': { b: 0.9, h: 0.8 }, '314': { b: 0.6, h: 0.6 }, '260': { b: 0.6, h: 0.6 }, '1020-30': { b: 0.6, h: 0.3 },   // 13.12. Paket C3: Sackgasse, Kinder, Parkplatz, Kraftfahrzeuge verboten, „Anlieger frei“
  '274-20': { b: 0.6, h: 0.6 }, '274-30': { b: 0.6, h: 0.6 }, '274-50': { b: 0.6, h: 0.6 }, '274-70': { b: 0.6, h: 0.6 }, '274-80': { b: 0.6, h: 0.6 }, '274-10': { b: 0.6, h: 0.6 }, '274-7': { b: 0.6, h: 0.6 },
};
Object.keys(ZEICHEN).forEach((k, i) => { ZEICHEN[k].zelle = i; });
const ROT = '#c1121c', BLAU = '#0f4c9c', GELB = '#f2c200', WEISS = '#f4f4f0', SCHWARZ = '#151515', GRUEN = '#0b7a3a';

// ein Zeichen in eine Zelle malen (Mittelpunkt cx, cy; Zelle 256 px; die Tafel füllt die Zelle in ihrem Seitenverhältnis)
function malen(g, typ, cx, cy) {
  const z = ZEICHEN[typ], s = ZELLE * 0.94, w = z.b >= z.h ? s : s * z.b / z.h, h = z.h >= z.b ? s : s * z.h / z.b, x0 = cx - w / 2, y0 = cy - h / 2;
  const kreis = (r, f) => { g.beginPath(); g.arc(cx, cy, r, 0, Math.PI * 2); g.fillStyle = f; g.fill(); };
  const text = (t, px, f, y = cy, gew = 'bold') => { g.fillStyle = f; g.font = `${gew} ${px}px "DejaVu Sans", Arial, sans-serif`; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(ws(t), cx, y); };
  const rund = (x, y, bw, bh, r, f, rand = null, rb = 0) => { g.beginPath(); g.roundRect(x, y, bw, bh, r); g.fillStyle = f; g.fill(); if (rand) { g.lineWidth = rb; g.strokeStyle = rand; g.stroke(); } };
  const balken = (f, breit = 0.12) => { g.save(); g.beginPath(); g.rect(x0, y0, w, h); g.clip(); g.strokeStyle = f; g.lineWidth = Math.min(w, h) * breit; g.beginPath(); g.moveTo(x0 + w * 0.1, y0 + h * 0.9); g.lineTo(x0 + w * 0.9, y0 + h * 0.1); g.stroke(); g.restore(); };
  if (typ.startsWith('274-')) { kreis(w / 2, WEISS); kreis(w / 2 - 3, ROT); kreis(w / 2 * 0.76, WEISS); text(typ.slice(4), w * (typ.length > 5 ? 0.42 : 0.5), SCHWARZ, cy + 4); return; }
  switch (typ) {
    case '205': { const my = y0 + h / 3, t = k => { const P = [[cx - w / 2, y0], [cx + w / 2, y0], [cx, y0 + h]]; g.beginPath(); P.forEach(([x, y], i) => { const px = cx + (x - cx) * k, py = my + (y - my) * k; if (i) g.lineTo(px, py); else g.moveTo(px, py); }); g.closePath(); };   // 9.12.: weißes Dreieck um denselben Schwerpunkt wie das rote (war nach oben verschoben)
      g.lineJoin = 'round'; g.lineWidth = 6; g.strokeStyle = ROT; t(1); g.fillStyle = ROT; g.fill(); g.stroke(); t(0.64); g.fillStyle = WEISS; g.fill(); return; }
    case '201': {   // Andreaskreuz: zwei weiße Balken mit rotem Rand, Ecken durchsichtig
      g.save(); g.translate(cx, cy); g.lineCap = 'butt';
      for (const a of [Math.PI / 4, -Math.PI / 4]) { g.save(); g.rotate(a); const L = Math.hypot(w, h) * 0.5 * 0.98, B = w * 0.17; g.fillStyle = ROT; g.fillRect(-L, -B / 2, 2 * L, B); g.restore(); }
      for (const a of [Math.PI / 4, -Math.PI / 4]) { g.save(); g.rotate(a); const L = Math.hypot(w, h) * 0.5 * 0.98 - 7, B = w * 0.17 - 14; g.fillStyle = WEISS; g.fillRect(-L, -B / 2, 2 * L, B); g.restore(); }
      g.restore(); return; }
    case '151': {   // Gefahrzeichen (Spitze oben) mit schwarzer Dampflok nach links
      const my = y0 + h * 2 / 3, t = k => { const P = [[cx, y0], [cx + w / 2, y0 + h], [cx - w / 2, y0 + h]]; g.beginPath(); P.forEach(([x, y], i) => { const px = cx + (x - cx) * k, py = my + (y - my) * k; if (i) g.lineTo(px, py); else g.moveTo(px, py); }); g.closePath(); };
      g.lineJoin = 'round'; g.lineWidth = 6; g.strokeStyle = ROT; t(1); g.fillStyle = ROT; g.fill(); g.stroke(); t(0.7); g.fillStyle = WEISS; g.fill();
      const e = w * 0.0042, bx = cx - 30 * e, by = my - 6 * e; g.fillStyle = SCHWARZ;   // Kessel, Führerhaus, Schornstein, Dom, Räder, Schienenstrich
      g.fillRect(bx, by - 10 * e, 38 * e, 16 * e); g.fillRect(bx + 36 * e, by - 22 * e, 22 * e, 28 * e); g.fillRect(bx + 33 * e, by - 25 * e, 28 * e, 4 * e);
      g.fillRect(bx + 4 * e, by - 20 * e, 7 * e, 11 * e); g.fillRect(bx + 2 * e, by - 22 * e, 11 * e, 3 * e); g.fillRect(bx + 18 * e, by - 15 * e, 8 * e, 6 * e);
      for (const [rx, rr] of [[bx + 8 * e, 5], [bx + 22 * e, 5], [bx + 44 * e, 8]]) { g.beginPath(); g.arc(rx, by + 8 * e, rr * e, 0, Math.PI * 2); g.fill(); }
      g.fillRect(bx - 6 * e, by + 15 * e, 70 * e, 2.5 * e); return; }
    case '206': { const ok = r => { g.beginPath(); for (let i = 0; i < 8; i++) { const a = Math.PI / 8 + i * Math.PI / 4; g.lineTo(cx + Math.cos(a) * r, cy + Math.sin(a) * r); } g.closePath(); };
      ok(w / 2); g.fillStyle = WEISS; g.fill(); ok(w / 2 - 6); g.fillStyle = ROT; g.fill(); text('STOP', w * 0.27, WEISS, cy + 3); return; }
    case '306': { const raute = (r, f) => { g.beginPath(); g.moveTo(cx, cy - r); g.lineTo(cx + r, cy); g.lineTo(cx, cy + r); g.lineTo(cx - r, cy); g.closePath(); g.fillStyle = f; g.fill(); };
      raute(w / 2, SCHWARZ); raute(w / 2 - 3, WEISS); raute(w / 2 * 0.62, GELB); return; }
    case '274.1': case '274.2': {
      const ende = typ === '274.2'; rund(x0, y0, w, h, 10, WEISS, SCHWARZ, 5);
      g.save(); if (ende) g.globalAlpha = 0.55; const r = w * 0.3; g.beginPath(); g.arc(cx, y0 + h * 0.36, r, 0, Math.PI * 2); g.fillStyle = ROT; g.fill(); g.beginPath(); g.arc(cx, y0 + h * 0.36, r * 0.76, 0, Math.PI * 2); g.fillStyle = WEISS; g.fill();
      text('30', r * 0.95, SCHWARZ, y0 + h * 0.36 + 3); text('ZONE', w * 0.22, SCHWARZ, y0 + h * 0.8); g.restore(); if (ende) balken(SCHWARZ, 0.08); return; }
    case '325.1': case '325.2': {
      rund(x0, y0, w, h, 10, BLAU, WEISS, 5); g.fillStyle = WEISS;
      g.beginPath(); g.moveTo(x0 + w * 0.12, y0 + h * 0.55); g.lineTo(x0 + w * 0.25, y0 + h * 0.3); g.lineTo(x0 + w * 0.38, y0 + h * 0.55); g.closePath(); g.fill(); g.fillRect(x0 + w * 0.15, y0 + h * 0.55, w * 0.2, h * 0.22);   // Haus
      g.beginPath(); g.arc(x0 + w * 0.55, y0 + h * 0.36, h * 0.07, 0, 7); g.fill(); g.fillRect(x0 + w * 0.53, y0 + h * 0.44, w * 0.04, h * 0.25);   // Erwachsener
      g.beginPath(); g.arc(x0 + w * 0.66, y0 + h * 0.5, h * 0.05, 0, 7); g.fill(); g.fillRect(x0 + w * 0.645, y0 + h * 0.56, w * 0.03, h * 0.14);   // Kind mit Ball
      g.beginPath(); g.arc(x0 + w * 0.72, y0 + h * 0.72, h * 0.035, 0, 7); g.fill();
      g.fillRect(x0 + w * 0.74, y0 + h * 0.6, w * 0.16, h * 0.1); g.beginPath(); g.arc(x0 + w * 0.77, y0 + h * 0.72, h * 0.04, 0, 7); g.arc(x0 + w * 0.87, y0 + h * 0.72, h * 0.04, 0, 7); g.fill();   // Auto
      g.fillRect(x0 + w * 0.08, y0 + h * 0.8, w * 0.84, h * 0.03);   // Straße
      if (typ === '325.2') balken(ROT, 0.07); return; }
    case '357': { rund(x0, y0, w, h, 10, BLAU, WEISS, 5); g.fillStyle = WEISS; g.fillRect(cx - w * 0.09, y0 + h * 0.34, w * 0.18, h * 0.56); g.fillStyle = ROT; g.fillRect(cx - w * 0.3, y0 + h * 0.16, w * 0.6, h * 0.17); return; }   // 13.12. Sackgasse
    case '314': { rund(x0, y0, w, h, 10, BLAU, WEISS, 5); text('P', w * 0.74, WEISS, cy + 6); return; }
    case '136': {   // Gefahrzeichen Kinder: zwei laufende Kinder
      const my = y0 + h * 2 / 3, t = k => { const P = [[cx, y0], [cx + w / 2, y0 + h], [cx - w / 2, y0 + h]]; g.beginPath(); P.forEach(([x, y], i) => { const px = cx + (x - cx) * k, py = my + (y - my) * k; if (i) g.lineTo(px, py); else g.moveTo(px, py); }); g.closePath(); };
      g.lineJoin = 'round'; g.lineWidth = 6; g.strokeStyle = ROT; t(1); g.fillStyle = ROT; g.fill(); g.stroke(); t(0.7); g.fillStyle = WEISS; g.fill();
      g.strokeStyle = SCHWARZ; g.fillStyle = SCHWARZ; g.lineCap = 'round'; const e = w * 0.0042;
      const kind = (x, y, k) => { g.beginPath(); g.arc(x, y - 30 * e * k, 7 * e * k, 0, 7); g.fill(); g.lineWidth = 7 * e * k; g.beginPath(); g.moveTo(x, y - 22 * e * k); g.lineTo(x - 3 * e * k, y); g.moveTo(x - 3 * e * k, y); g.lineTo(x - 12 * e * k, y + 16 * e * k); g.moveTo(x - 3 * e * k, y); g.lineTo(x + 9 * e * k, y + 15 * e * k); g.moveTo(x - 1 * e * k, y - 16 * e * k); g.lineTo(x - 13 * e * k, y - 6 * e * k); g.moveTo(x - 1 * e * k, y - 16 * e * k); g.lineTo(x + 11 * e * k, y - 9 * e * k); g.stroke(); };
      kind(cx - 12 * e, my + 4 * e, 1.15); kind(cx + 16 * e, my + 9 * e, 0.9); return; }
    case '260': {   // Verbot für Kraftfahrzeuge: Motorrad über Auto
      kreis(w / 2, WEISS); kreis(w / 2 - 3, ROT); kreis(w / 2 * 0.74, WEISS); g.fillStyle = SCHWARZ; const e = w * 0.0042;
      g.fillRect(cx - 26 * e, cy + 6 * e, 52 * e, 11 * e); g.fillRect(cx - 15 * e, cy - 3 * e, 28 * e, 10 * e); for (const rx of [-16, 16]) { g.beginPath(); g.arc(cx + rx * e, cy + 18 * e, 6 * e, 0, 7); g.fill(); }   // Auto
      for (const rx of [-15, 15]) { g.beginPath(); g.arc(cx + rx * e, cy - 16 * e, 7 * e, 0, 7); g.lineWidth = 3 * e; g.strokeStyle = SCHWARZ; g.stroke(); } g.fillRect(cx - 12 * e, cy - 24 * e, 22 * e, 6 * e); g.fillRect(cx - 4 * e, cy - 32 * e, 6 * e, 10 * e); return; }
    case '1020-30': { rund(x0, y0, w, h, 6, WEISS, SCHWARZ, 5); text('Anlieger frei', h * 0.3, SCHWARZ, cy + 2); return; }
    case '220': { rund(x0, y0, w, h, 8, SCHWARZ, WEISS, 5); g.fillStyle = WEISS; g.beginPath(); const m = cy, a = h * 0.3;
      g.moveTo(x0 + w * 0.06, m - a * 0.45); g.lineTo(x0 + w * 0.78, m - a * 0.45); g.lineTo(x0 + w * 0.78, m - a); g.lineTo(x0 + w * 0.95, m); g.lineTo(x0 + w * 0.78, m + a); g.lineTo(x0 + w * 0.78, m + a * 0.45); g.lineTo(x0 + w * 0.06, m + a * 0.45); g.closePath(); g.fill();
      g.fillStyle = SCHWARZ; g.font = `bold ${Math.round(h * 0.24)}px "DejaVu Sans", Arial, sans-serif`; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(ws('Einbahnstraße'), x0 + w * 0.43, m + 2); return; }
    case '267': kreis(w / 2, WEISS); kreis(w / 2 - 3, ROT); g.fillStyle = WEISS; g.fillRect(cx - w * 0.36, cy - w * 0.09, w * 0.72, w * 0.18); return;
    case '283': case '286': { kreis(w / 2, WEISS); kreis(w / 2 - 3, ROT); kreis(w / 2 * 0.74, BLAU); g.save(); g.beginPath(); g.arc(cx, cy, w / 2 * 0.74, 0, 7); g.clip(); g.strokeStyle = ROT; g.lineWidth = w * 0.13;
      g.beginPath(); g.moveTo(cx - w / 2, cy - w / 2); g.lineTo(cx + w / 2, cy + w / 2); if (typ === '283') { g.moveTo(cx + w / 2, cy - w / 2); g.lineTo(cx - w / 2, cy + w / 2); } g.stroke(); g.restore(); return; }
    case '350': { rund(x0, y0, w, h, 10, BLAU, WEISS, 5); g.fillStyle = WEISS; g.beginPath(); g.moveTo(cx, y0 + h * 0.12); g.lineTo(x0 + w * 0.88, y0 + h * 0.84); g.lineTo(x0 + w * 0.12, y0 + h * 0.84); g.closePath(); g.fill();
      g.fillStyle = SCHWARZ; for (let i = 0; i < 4; i++) g.fillRect(x0 + w * (0.3 + i * 0.11), y0 + h * 0.74, w * 0.07, h * 0.06);
      g.beginPath(); g.arc(cx + w * 0.02, y0 + h * 0.36, w * 0.045, 0, 7); g.fill(); g.lineWidth = w * 0.045; g.strokeStyle = SCHWARZ; g.lineCap = 'round';
      g.beginPath(); g.moveTo(cx, y0 + h * 0.43); g.lineTo(cx - w * 0.02, y0 + h * 0.58); g.lineTo(cx - w * 0.09, y0 + h * 0.7); g.moveTo(cx - w * 0.02, y0 + h * 0.58); g.lineTo(cx + w * 0.07, y0 + h * 0.7);
      g.moveTo(cx - w * 0.08, y0 + h * 0.5); g.lineTo(cx + w * 0.08, y0 + h * 0.48); g.stroke(); return; }
    case '224': kreis(w / 2, GRUEN); kreis(w / 2 - 8, GELB); text('H', w * 0.62, GRUEN, cy + 4); return;
    case '310': case '311': rund(x0, y0, w, h, 8, GELB, SCHWARZ, 6); text('Geretsried', h * 0.3, SCHWARZ, y0 + h * 0.42); text('Landkreis Bad Tölz-Wolfratshausen', h * 0.085, SCHWARZ, y0 + h * 0.76, 'normal');
      if (typ === '311') { g.strokeStyle = ROT; g.lineWidth = h * 0.09; g.beginPath(); g.moveTo(x0 + w * 0.08, y0 + h * 0.88); g.lineTo(x0 + w * 0.92, y0 + h * 0.12); g.stroke(); } return;
  }
}
export function zeichenBild() {
  const c = document.createElement('canvas'); c.width = ZELLE * SPALTEN; c.height = ZELLE * ZEILEN; const g = c.getContext('2d');
  for (const [typ, z] of Object.entries(ZEICHEN)) malen(g, typ, (z.zelle % SPALTEN + 0.5) * ZELLE, (Math.floor(z.zelle / SPALTEN) + 0.5) * ZELLE);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4; t.generateMipmaps = true; t.minFilter = THREE.LinearMipmapLinearFilter; return t;
}
// UV-Rechteck einer Tafel in der Zelle (Seitenverhältnis wie beim Malen)
function zellenUv(typ) {
  const z = ZEICHEN[typ], s = 0.94, w = z.b >= z.h ? s : s * z.b / z.h, h = z.h >= z.b ? s : s * z.h / z.b, c = z.zelle % SPALTEN, r = Math.floor(z.zelle / SPALTEN);
  return [(c + 0.5 - w / 2) / SPALTEN, 1 - (r + 0.5 + h / 2) / ZEILEN, (c + 0.5 + w / 2) / SPALTEN, 1 - (r + 0.5 - h / 2) / ZEILEN];
}

// Bodenbilder: Gully (Rost), Schachtdeckel (rund), zwei Flicken
function bodenBild() {
  const c = document.createElement('canvas'); c.width = 1024; c.height = 256; const g = c.getContext('2d');
  // Gully: Rahmen und Stäbe
  g.fillStyle = '#3a3a38'; g.fillRect(20, 50, 216, 156); g.fillStyle = '#1b1b1a'; g.fillRect(34, 64, 188, 128); g.fillStyle = '#4a4946';
  for (let i = 0; i < 9; i++) g.fillRect(40 + i * 21, 68, 9, 120);
  // Schachtdeckel: Kreis mit Rillenmuster
  g.save(); g.translate(384, 128); g.beginPath(); g.arc(0, 0, 118, 0, 7); g.fillStyle = '#3f3e3b'; g.fill(); g.beginPath(); g.arc(0, 0, 104, 0, 7); g.fillStyle = '#4b4a46'; g.fill(); g.clip();
  g.strokeStyle = '#353431'; g.lineWidth = 6; for (let i = -110; i < 110; i += 18) { g.beginPath(); g.moveTo(i, -110); g.lineTo(i + 40, 110); g.stroke(); g.beginPath(); g.moveTo(i + 40, -110); g.lineTo(i, 110); g.stroke(); }
  g.beginPath(); g.arc(0, 0, 30, 0, 7); g.fillStyle = '#42413d'; g.fill(); g.restore();
  // Flicken: dunkler, frischer Asphalt mit hellerer Fuge, Körnung
  for (const [x0, ton, deck] of [[512, 62, 0.5], [768, 84, 0.4]]) {   // halb durchsichtig: der Asphalt darunter scheint durch, der Flicken ist nur etwas dunkler und glatter
    g.globalAlpha = Math.min(1, deck + 0.25); g.fillStyle = `rgb(${ton + 40},${ton + 40},${ton + 36})`; g.fillRect(x0 + 6, 6, 244, 244);
    g.globalAlpha = deck; g.fillStyle = `rgb(${ton},${ton},${ton - 1})`; g.fillRect(x0 + 12, 12, 232, 232);
    for (let i = 0; i < 1400; i++) { const v = ton + (Math.random() * 26 - 13); g.fillStyle = `rgb(${v},${v},${v})`; g.fillRect(x0 + 12 + Math.random() * 230, 12 + Math.random() * 230, 2, 2); }
    g.globalAlpha = 1;
  }
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4; return t;
}

// kleine Sammler für zusammengefasste Geometrie
export class Bau {
  constructor(farben = false) { this.p = []; this.n = []; this.uv = []; this.c = []; this.i = []; this.farben = farben; }
  ecke(x, y, z, nx, ny, nz, u = 0, v = 0, f = null) { this.p.push(x, y, z); this.n.push(nx, ny, nz); this.uv.push(u, v); if (this.farben) this.c.push(...(f ?? [1, 1, 1])); return this.p.length / 3 - 1; }
  viereck(a, b, c, d) { this.i.push(a, b, c, a, c, d); }
  // Quader, Mitte (x, y, z), Drehung w um die Senkrechte, Maße b (quer), h, t (tief)
  quader(x, y, z, w, b, h, t, f) {
    const cs = Math.cos(w), sn = Math.sin(w), P = (u, v, s) => [x + u * cs + s * sn, y + v, z - u * sn + s * cs];
    for (const [nx, ny, nz, ecken] of [[0, 0, 1, [[-1, -1, 1], [1, -1, 1], [1, 1, 1], [-1, 1, 1]]], [0, 0, -1, [[1, -1, -1], [-1, -1, -1], [-1, 1, -1], [1, 1, -1]]], [1, 0, 0, [[1, -1, 1], [1, -1, -1], [1, 1, -1], [1, 1, 1]]], [-1, 0, 0, [[-1, -1, -1], [-1, -1, 1], [-1, 1, 1], [-1, 1, -1]]], [0, 1, 0, [[-1, 1, 1], [1, 1, 1], [1, 1, -1], [-1, 1, -1]]]]) {
      const N = [nx * cs + nz * sn, ny, -nx * sn + nz * cs], k = ecken.map(([u, v, s]) => this.ecke(...P(u * b / 2, v * h / 2, s * t / 2), ...N, 0, 0, f)); this.viereck(...k);
    }
  }
  // senkrechter Zylinder (Mast)
  zylinder(x, y0, z, r, h, f, seiten = 8) {
    const k0 = this.p.length / 3;
    for (let i = 0; i <= seiten; i++) { const a = i / seiten * Math.PI * 2, cx = Math.cos(a), cz = Math.sin(a); this.ecke(x + cx * r, y0, z + cz * r, cx, 0, cz, 0, 0, f); this.ecke(x + cx * r, y0 + h, z + cz * r, cx, 0, cz, 0, 0, f); }
    for (let i = 0; i < seiten; i++) { const a = k0 + i * 2; this.i.push(a, a + 1, a + 3, a, a + 3, a + 2); }
  }
  // flache Scheibe senkrecht, Blick (sin w, cos w)
  scheibe(x, y, z, w, r, f, n = 12) {
    const sx = Math.sin(w), sz = Math.cos(w), qx = Math.cos(w), qz = -Math.sin(w), m = this.ecke(x, y, z, sx, 0, sz, 0, 0, f), k = [];
    for (let i = 0; i < n; i++) { const a = i / n * Math.PI * 2; k.push(this.ecke(x + qx * Math.cos(a) * r, y + Math.sin(a) * r, z + qz * Math.cos(a) * r, sx, 0, sz, 0, 0, f)); }
    for (let i = 0; i < n; i++) this.i.push(m, k[(i + 1) % n], k[i]);
  }
  geometrie() {
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(this.p, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(this.n, 3));
    g.setAttribute('uv', new THREE.Float32BufferAttribute(this.uv, 2)); if (this.farben) g.setAttribute('color', new THREE.Float32BufferAttribute(this.c, 3));
    g.setIndex(this.p.length / 3 > 65535 ? new THREE.Uint32BufferAttribute(this.i, 1) : new THREE.Uint16BufferAttribute(this.i, 1)); g.computeBoundingSphere(); return g;
  }
}

export const MAST = { r: 0.032, unten: 2.05, luecke: 0.06 };
// Ampelmast und Signalgeber: Unterkante über dem Boden, Gehäusehöhe (Modell), Abstand der Modellmitte vor der Mastmitte (Halter greift in den Mast)
export const AMPEL = { r: 0.055, vor: 0.32, kfz: { unten: 2.3, h: 0.9 }, fuss: { unten: 2.1, h: 0.63 } };
export class StrassenAusstattung {
  // daten: Weltdaten (gelaende), orte: Ergebnis von ausstattungRechnen
  constructor({ scene, daten, orte, moebelBruch = null }) {
    this.scene = scene; this.netze = []; this.bereich = new Map(); this.saves = new Map(); if (!orte) return;
    const hoehe = (x, z) => daten.gelaende.hoeheAn(x, z, 0);
    const bild = zeichenBild(), vorn = new Bau(), hinten = new Bau(), masten = new Bau(true);
    const GRAU = [0.55, 0.57, 0.58];
    // Verkehrszeichen: Tafeln von unten nach oben (die erste im Feld oben), Mast bis über die oberste
    const stand = () => [vorn.i.length, hinten.i.length, masten.i.length], bez = (id, a) => { const e = stand(); this.bereich.set(id, [[0, a[0], e[0]], [1, a[1], e[1]], [2, a[2], e[2]]]); };   // 9.12. Indexbereiche je Schild/Ampel zum Ausblenden
    orte.schilder.forEach((s, si) => {
      const a0 = stand();
      const y0 = hoehe(s.x, s.z), sx = Math.sin(s.w), sz = Math.cos(s.w), qx = Math.cos(s.w), qz = -Math.sin(s.w), ortstafel = s.typ[0] === '310';
      let y = y0 + (ortstafel ? 1.5 : s.typ[0] === '224' ? 2.35 : s.typ[0] === '201' ? 1.3 : MAST.unten);   // Andreaskreuz tiefer (Mitte ≈ 1,85 m)
      const tafeln = [...s.typ].reverse();
      for (let k = 0; k < tafeln.length; k++) {
        const typ = tafeln[k], z = ZEICHEN[typ]; if (!z) continue;
        const [u0, v0, u1, v1] = zellenUv(typ), d = MAST.r + 0.012, cx = s.x + sx * d, cz = s.z + sz * d, hb = z.b / 2;
        const ecken = [[-hb, 0, u0, v0], [hb, 0, u1, v0], [hb, z.h, u1, v1], [-hb, z.h, u0, v1]];
        const a = ecken.map(([q, h, u, v]) => vorn.ecke(cx + qx * q, y + h, cz + qz * q, sx, 0, sz, u, v)); vorn.viereck(...a);
        const rueck = s.rueck?.[tafeln.length - 1 - k] ? zellenUv(s.rueck[tafeln.length - 1 - k]) : null;   // Rückseite mit eigenem Bild (Ortstafel 311), sonst grauer Umriss
        if (rueck) { const r = ecken.map(([q, h], j) => vorn.ecke(cx - sx * 0.004 - qx * q, y + h, cz - sz * 0.004 - qz * q, -sx, 0, -sz, j === 0 || j === 3 ? rueck[0] : rueck[2], j < 2 ? rueck[1] : rueck[3])); vorn.viereck(...r); }
        else { const b2 = ecken.map(([q, h, u, v]) => hinten.ecke(cx - sx * 0.004 + qx * q, y + h, cz - sz * 0.004 + qz * q, -sx, 0, -sz, u, v)); hinten.viereck(b2[1], b2[0], b2[3], b2[2]); }
        y += z.h + MAST.luecke;
      }
      if (ortstafel) for (const q of [-0.45, 0.45]) masten.zylinder(s.x + qx * q, y0 - 0.1, s.z + qz * q, 0.04, y - y0 + 0.05, GRAU);
      else masten.zylinder(s.x, y0 - 0.1, s.z, MAST.r, y - y0 + 0.12, GRAU);
      if (moebelBruch) bez(moebelBruch.nM + si, a0);
    });
    // Ampeln: nur der Mast; die Siemens-Signalgeber setzt client/strassenmoebel.mjs (Modell, ohne Strom dunkel)
    orte.ampeln.forEach((a, ai) => { const a0 = stand(), y0 = hoehe(a.x, a.z), g = AMPEL[a.fuss ? 'fuss' : 'kfz']; masten.zylinder(a.x, y0 - 0.1, a.z, AMPEL.r, g.unten + g.h + 0.25, GRAU, 10); if (moebelBruch) bez(moebelBruch.nM + orte.schilder.length + ai, a0); });
    const matVorn = new THREE.MeshStandardMaterial({ map: bild, roughness: 0.45, metalness: 0.05, alphaTest: 0.5 });
    const matHinten = new THREE.MeshStandardMaterial({ map: bild, color: 0x9aa0a4, roughness: 0.55, metalness: 0.5, alphaTest: 0.5 });
    matHinten.onBeforeCompile = sh => { sh.fragmentShader = sh.fragmentShader.replace('#include <map_fragment>', '#ifdef USE_MAP\n diffuseColor.a *= texture2D(map, vMapUv).a;\n#endif'); };
    matHinten.customProgramCacheKey = () => 'schild-rueck';
    const matMast = texturieren(new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.6, metalness: 0.45 }), SP.lack, 0.8, 0.6);
    for (const [b, m, name] of [[vorn, matVorn, 'zeichen'], [hinten, matHinten, 'zeichenRueck'], [masten, matMast, 'masten']]) if (b.i.length) { const netz = new THREE.Mesh(b.geometrie(), m); netz.name = name; netz.castShadow = name !== 'zeichenRueck'; netz.receiveShadow = true; scene.add(netz); this.netze.push(netz); }
    this.boden(orte, hoehe);
    if (moebelBruch) {
      const namen = ['zeichen', 'zeichenRueck', 'masten'], netzVon = n => this.netze.find(q => q.name === namen[n]);
      this.hoerer = id => {
        if (id < 0) { for (const [n, alt] of this.saves) { const g = netzVon(n)?.geometry.index; if (g) { g.array.set(alt); g.needsUpdate = true; } } return; }
        for (const [n, a, e] of this.bereich.get(id) ?? []) { const g = netzVon(n)?.geometry.index; if (!g || e <= a) continue; if (!this.saves.has(n)) this.saves.set(n, g.array.slice()); g.array.fill(0, a, e); g.needsUpdate = true; }
      };
      moebelBruch.hoerer.push(this.hoerer); for (const id of moebelBruch.wegListe()) this.hoerer(id);
    }
  }
  // Gullys, Schachtdeckel, Flicken: flache Bilder auf dem Gelände (lange Flicken in Stücken, damit sie der Höhe folgen)
  boden(orte, hoehe) {
    const b = new Bau(), auf = 0.022;
    const lege = (x, z, w, lang, breit, zelle) => {
      const ux = Math.sin(w), uz = Math.cos(w), qx = Math.cos(w), qz = -Math.sin(w), n = Math.max(1, Math.ceil(lang / 1.2)), u0 = zelle / 4 + 0.004, u1 = (zelle + 1) / 4 - 0.004;
      const reihe = [];
      for (let i = 0; i <= n; i++) { const t = -lang / 2 + lang * i / n; reihe.push([-1, 1].map(s => { const px = x + ux * t + qx * s * breit / 2, pz = z + uz * t + qz * s * breit / 2; return b.ecke(px, hoehe(px, pz) + auf, pz, 0, 1, 0, s < 0 ? u0 : u1, 0.02 + 0.96 * i / n); })); }
      for (let i = 0; i < n; i++) b.viereck(reihe[i][0], reihe[i + 1][0], reihe[i + 1][1], reihe[i][1]);
    };
    for (const [x, z, w] of orte.gullys) lege(x, z, w + Math.PI / 2, 0.5, 0.6, 0);   // Rost (im Bild quer) längs zum Bordstein
    // Schachtdeckel: als Modell (client/strassenmoebel.mjs)
    for (const [x, z, w, l, br, n] of orte.flicken) lege(x, z, w, l, br, 2 + (n % 2));
    if (!b.i.length) return;
    const mat = new THREE.MeshStandardMaterial({ map: bodenBild(), roughness: 0.92, transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -3, polygonOffsetUnits: -3 });
    mat.onBeforeCompile = sh => { sh.fragmentShader = sh.fragmentShader.replace('#include <map_fragment>', '#include <map_fragment>\n float rnd = min(min(vMapUv.y, 1.0 - vMapUv.y), min(fract(vMapUv.x * 4.0), 1.0 - fract(vMapUv.x * 4.0)));\n diffuseColor.a *= smoothstep(0.0, 0.03, rnd);'); };
    lochAus(mat); const netz = new THREE.Mesh(b.geometrie(), mat); netz.name = 'strassenBoden'; netz.receiveShadow = true; netz.renderOrder = 1; this.scene.add(netz); this.netze.push(netz);
  }
}

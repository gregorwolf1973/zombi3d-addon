// Bundeswehr-Soldaten (Militärzone, 0.47): Die Rocketbox-Militärfiguren (MIT, ~/code/zombi3d-quellen/berufe/Military_*) tragen US-Tarnmuster ACU und US-Flaggen.
// Dieses Werkzeug färbt ihre Texturen um: Jede graue Tarnfläche (Uniform, Weste, Helmbezug, Kragen) bekommt ein selbst erzeugtes Fünf-Farben-Flecktarn,
// Falten und Nähte bleiben als Schattierung (Helligkeit geglättet gegen großflächig geglättet). Haut, Stiefel, Schwarzes und Metall bleiben. Rote/blaue
// Flaggenflächen werden zu einer schwarz-rot-goldenen Flagge. Ausgabe je Textur: <name>_flecktarn.png neben der Quelle (nur lokal, nie ins Repo).
// Aufruf: node tools/soldaten_flecktarn.mjs [ordner,…|alle] [--vorschau <bild.png>]
import fs from 'node:fs';
import path from 'node:path';
import os from 'node:os';
import sharp from 'sharp';
import { tgaLesen } from './echt/tga.mjs';

const QUELLEN = path.join(os.homedir(), 'code/zombi3d-quellen/berufe');
// Flecktarn-Farben (Grundton zuerst, dann die Flecken in Zeichenreihenfolge)
const GRUND = [140, 139, 104];
const SCHICHTEN = [
  { farbe: [111, 122, 70], haufen: 3.2, punkte: [9, 16], r: [9, 20], streu: 58 },   // hellgrün, große Wolken
  { farbe: [62, 76, 42], haufen: 2.6, punkte: [8, 14], r: [8, 18], streu: 50 },     // dunkelgrün
  { farbe: [92, 64, 44], haufen: 1.6, punkte: [6, 11], r: [7, 15], streu: 40 },     // braun
  { farbe: [34, 34, 30], haufen: 2.2, punkte: [3, 7], r: [4, 9], streu: 28 },       // schwarz, kleine Tupfen
];

// fester Zufall (gleiche Muster bei jedem Lauf)
function zufall(saat) { let s = saat >>> 0 || 1; return () => ((s = (s * 1664525 + 1013904223) >>> 0) / 4294967296); }

// Flecktarn als RGB-Puffer w×h; masstab skaliert alle Längen (2048 px Kantenlänge = 1)
export function flecktarn(w, h, saat = 7, masstab = w / 2048, grund = GRUND, schichten = SCHICHTEN) {
  const bild = Buffer.alloc(w * h * 3);
  for (let p = 0; p < w * h; p++) bild.set(grund, p * 3);
  const z = zufall(saat);
  for (const s of schichten) {
    const n = Math.round(s.haufen * 100 * (w * h) / (2048 * 2048) / (masstab * masstab));   // Haufen je 2048² bei Maßstab 1
    for (let i = 0; i < n; i++) {
      const cx = z() * w, cy = z() * h, k = s.punkte[0] + Math.floor(z() * (s.punkte[1] - s.punkte[0] + 1));
      for (let j = 0; j < k; j++) {
        const a = z() * Math.PI * 2, d = Math.sqrt(z()) * s.streu * masstab, x = cx + Math.cos(a) * d, y = cy + Math.sin(a) * d;
        const r = (s.r[0] + z() * (s.r[1] - s.r[0])) * masstab;
        kreis(bild, w, h, x, y, r, s.farbe);
      }
    }
  }
  return bild;
}
// Gefecht (erfundene Armee): grobes Digitaltarn aus Klötzchen – dasselbe Wolkenmuster klein gezeichnet und ohne Glättung vergrößert
const DIGI_GRUND = [116, 134, 106];   // graugrün-hell: auf dem Feld deutlich anders als das satte Flecktarn der Bundeswehr
const DIGI_SCHICHTEN = [
  { farbe: [86, 104, 80], haufen: 3.4, punkte: [8, 14], r: [11, 24], streu: 58 },
  { farbe: [154, 164, 130], haufen: 2.2, punkte: [5, 10], r: [8, 17], streu: 44 },
  { farbe: [106, 94, 72], haufen: 1.2, punkte: [5, 10], r: [8, 16], streu: 40 },
  { farbe: [50, 62, 48], haufen: 1.6, punkte: [3, 7], r: [6, 11], streu: 30 },
];
export function digitaltarn(w, h, saat = 7) {
  const c = Math.max(2, Math.round(w / 2048 * 9)), kw = Math.ceil(w / c), kh = Math.ceil(h / c), klein = flecktarn(kw, kh, saat, w / 2048 / c, DIGI_GRUND, DIGI_SCHICHTEN), bild = Buffer.alloc(w * h * 3);
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) { const q = (Math.floor(y / c) * kw + Math.floor(x / c)) * 3; klein.copy(bild, (y * w + x) * 3, q, q + 3); }
  return bild;
}
// Abzeichen der erfundenen Armee an Stelle der Flagge: weißes „N“ auf dunklem Feld (u, v = Lage im Feld 0…1)
export const nFeld = (u, v) => u > 0.14 && u < 0.86 && v > 0.12 && v < 0.88 && (u < 0.32 || u > 0.68 || Math.abs((u - 0.23) / 0.54 - (v - 0.12) / 0.76) < 0.17);

function kreis(bild, w, h, cx, cy, r, f) {
  const x0 = Math.max(0, Math.floor(cx - r)), x1 = Math.min(w - 1, Math.ceil(cx + r)), y0 = Math.max(0, Math.floor(cy - r)), y1 = Math.min(h - 1, Math.ceil(cy + r)), rr = r * r;
  for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) { const dx = x - cx, dy = y - cy; if (dx * dx + dy * dy <= rr) bild.set(f, (y * w + x) * 3); }
}

function hsl(r, g, b) {
  r /= 255; g /= 255; b /= 255; const mx = Math.max(r, g, b), mn = Math.min(r, g, b), l = (mx + mn) / 2, d = mx - mn;
  if (!d) return [0, 0, l];
  const s = d / (1 - Math.abs(2 * l - 1)); let hh = mx === r ? ((g - b) / d) % 6 : mx === g ? (b - r) / d + 2 : (r - g) / d + 4; hh *= 60; if (hh < 0) hh += 360;
  return [hh, s, l];
}
// Tarnfläche: graugrüne bis graubeige Stellen mit wenig Sättigung (ACU: Sand, Grau, Laubgrün), nicht zu dunkel und nicht weiß
export const istTarn = (r, g, b) => { const [hh, s, l] = hsl(r, g, b); return l > 0.2 && l < 0.86 && (s < 0.13 || (s < 0.2 && hh > 45 && hh < 160)); };
const istFlagge = (r, g, b) => { const [hh, s, l] = hsl(r, g, b); return s > 0.35 && l > 0.2 && l < 0.8 && (hh < 15 || hh > 340 || (hh > 200 && hh < 250)); };

// eine Textur umfärben → RGB-Puffer
export async function umfaerben(datei, saat, mitFlagge = /_body_/.test(datei), digital = false) {   // Flaggen nur in der Körpertextur (Kopftexturen: Lippen und Nasenlöcher sind auch rot)
  const t = tgaLesen(datei), w = t.width, h = t.height, k = t.channels, q = t.data;
  const rgb = Buffer.alloc(w * h * 3); for (let p = 0; p < w * h; p++) { rgb[p * 3] = q[p * k]; rgb[p * 3 + 1] = q[p * k + 1]; rgb[p * 3 + 2] = q[p * k + 2]; }
  const m = Math.max(1, Math.round(w / 2048 * 11) | 1);
  const glatt = await sharp(rgb, { raw: { width: w, height: h, channels: 3 } }).greyscale().median(m).blur(1.2 * w / 2048 + 0.3).raw().toBuffer();   // ACU-Klötzchen weg, Falten bleiben
  const weit = await sharp(glatt, { raw: { width: w, height: h, channels: 1 } }).blur(40 * w / 2048).raw().toBuffer();
  const muster = digital ? digitaltarn(w, h, saat) : flecktarn(w, h, saat, w / 2048);
  const tarn = new Uint8Array(w * h), flagge = new Uint8Array(w * h);
  for (let p = 0; p < w * h; p++) { const r = rgb[p * 3], g = rgb[p * 3 + 1], b = rgb[p * 3 + 2]; if (istTarn(r, g, b)) tarn[p] = 1; else if (mitFlagge && istFlagge(r, g, b)) flagge[p] = 1; }
  // Lücken in der Tarnfläche schließen (einzelne dunkle ACU-Punkte, Nähte): Pixel mit ≥ 5 Tarn-Nachbarn im 5×5-Feld zählen mit, wenn nicht deutlich dunkel/gesättigt
  const tarn2 = tarn.slice();
  for (let y = 2; y < h - 2; y++) for (let x = 2; x < w - 2; x++) {
    const p = y * w + x; if (tarn[p] || flagge[p]) continue;
    const [, s, l] = hsl(rgb[p * 3], rgb[p * 3 + 1], rgb[p * 3 + 2]); if (s > 0.3 || l < 0.12) continue;
    let n = 0; for (let dy = -2; dy <= 2; dy++) for (let dx = -2; dx <= 2; dx++) n += tarn[p + dy * w + dx]; if (n >= 14) tarn2[p] = 1;
  }
  const aus = Buffer.from(rgb);
  for (let p = 0; p < w * h; p++) {
    if (!tarn2[p]) continue;
    const sh = Math.max(0.55, Math.min(1.35, (glatt[p] + 4) / (weit[p] + 4)));
    const l = Math.max(0.7, Math.min(1.15, weit[p] / 150));   // dunkle Flächen (Weste im Schatten) bleiben etwas dunkler
    for (let c = 0; c < 3; c++) aus[p * 3 + c] = Math.min(255, Math.round(muster[p * 3 + c] * sh * l));
  }
  flaggenErsetzen(aus, flagge, w, h, digital);
  return { w, h, rgb: aus, anteil: tarn2.reduce((a, b) => a + b, 0) / (w * h) };
}

// Flaggenflächen (zusammenhängende rote/blaue Stellen) → Rechteck schwarz/rot/gold mit dunklem Rand
function flaggenErsetzen(bild, maske, w, h, digital = false) {
  const gesehen = new Uint8Array(w * h), stapel = [];
  for (let p0 = 0; p0 < w * h; p0++) {
    if (!maske[p0] || gesehen[p0]) continue;
    let x0 = w, x1 = 0, y0 = h, y1 = 0, n = 0; stapel.push(p0); gesehen[p0] = 1;
    while (stapel.length) {
      const p = stapel.pop(), x = p % w, y = (p / w) | 0; n++;
      if (x < x0) x0 = x; if (x > x1) x1 = x; if (y < y0) y0 = y; if (y > y1) y1 = y;
      for (let dy = -3; dy <= 3; dy++) for (let dx = -3; dx <= 3; dx++) { const xx = x + dx, yy = y + dy; if (xx < 0 || yy < 0 || xx >= w || yy >= h) continue; const qq = yy * w + xx; if (maske[qq] && !gesehen[qq]) { gesehen[qq] = 1; stapel.push(qq); } }
    }
    const bw = x1 - x0 + 1, bh = y1 - y0 + 1;
    if (n < (w / 2048) ** 2 * 120 || bw < 12 * w / 2048 || bh < 8 * w / 2048 || n / (bw * bh) < 0.12) continue;   // Knicklichter, einzelne Punkte
    const rand = Math.max(1, Math.round(bw * 0.12)), X0 = x0 - rand, X1 = x1 + rand, Y0 = y0 - rand, Y1 = y1 + rand, hoch = bh > bw * 1.25;   // Flagge auf dem Ärmel ggf. hochkant
    for (let y = Math.max(0, Y0); y <= Math.min(h - 1, Y1); y++) for (let x = Math.max(0, X0); x <= Math.min(w - 1, X1); x++) {
      const innen = x >= x0 && x <= x1 && y >= y0 && y <= y1, t = hoch ? (x - x0) / bw : (y - y0) / bh;
      const f = digital ? (innen && nFeld((x - x0) / bw, (y - y0) / bh) ? [232, 230, 220] : [40, 44, 32]) : !innen ? [52, 54, 40] : t < 1 / 3 ? [28, 28, 28] : t < 2 / 3 ? [190, 30, 30] : [222, 180, 40];
      bild.set(f, (y * w + x) * 3);
    }
  }
}

async function main() {
  const arg = process.argv.slice(2), di = arg.indexOf('--digital'), digital = di >= 0; if (digital) arg.splice(di, 1);
  const vi = arg.indexOf('--vorschau'), vorschau = vi >= 0 ? arg.splice(vi, 2)[1] : null;
  const alle = fs.readdirSync(QUELLEN).filter(d => d.startsWith('Military_')).sort();
  const welche = !arg[0] || arg[0] === 'alle' ? alle : arg[0].split(',');
  const teile = []; let i = 0;
  for (const d of welche) for (const f of fs.readdirSync(path.join(QUELLEN, d)).filter(f => /_acu\.tga$/.test(f)).sort()) {
    const r = await umfaerben(path.join(QUELLEN, d, f), 7 + i * 13, undefined, digital);
    const ziel = path.join(QUELLEN, d, f.replace(/_acu\.tga$/, digital ? '_digital.png' : '_flecktarn.png'));
    await sharp(r.rgb, { raw: { width: r.w, height: r.h, channels: 3 } }).png().toFile(ziel);
    console.log(`${d}/${f} → ${path.basename(ziel)} (Tarnfläche ${(r.anteil * 100).toFixed(0)} %)`);
    if (vorschau) teile.push({ input: await sharp(r.rgb, { raw: { width: r.w, height: r.h, channels: 3 } }).resize(384, 384, { fit: 'fill' }).png().toBuffer(), left: (i % 6) * 384, top: Math.floor(i / 6) * 384 });
    i++;
  }
  if (vorschau) await sharp({ create: { width: 6 * 384, height: Math.ceil(i / 6) * 384, channels: 3, background: '#000' } }).composite(teile).png().toFile(vorschau);
}
if (import.meta.url === `file://${process.argv[1]}`) await main();

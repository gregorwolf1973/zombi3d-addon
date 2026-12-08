// Zombie-Texturen (0.37): aus den 12 Rocketbox-Zivilisten (client/modelle/menschen/<name>.glb) werden je Person bis zu zwei Zombie-Sammeltexturen gebacken
//   zombi3d/client/modelle/zombies/<name>_<v>.webp (1024², dieselbe Lage wie die Textur des Menschen: Kopf links oben, Körper „leicht“ rechts oben, Haare links unten,
//   Körper „schwer“ rechts unten – der Client wählt die Stufe mit dem Zeiger uStufe, der Alpha-Kanal des Körpers trägt wie beim Menschen die Maske des Oberteils).
// Gesicht: Bild-KI-Gesichter (eigene, KI-erzeugt; Quelle ~/code/zombi3d-quellen/zombiegesichter) werden per Kameraprojektion auf die Kopf-Texel gelegt:
//   Variante 1 deckt sich mit der Vorlage (gleiche Kamera, kamera.json), Variante 2 (Sammelbilder) wird über Augen und Mund auf die Vorlage ausgerichtet (affin).
//   Je Kopf-Texel: Lage im Raum (Bindepose) → Bildpunkt der Vorlagenkamera → Zombiebild; verdeckte (Haare) und schräg gesehene Texel behalten den Originalton, der an die Zombiehaut angeglichen wird.
// Körper: Haut an denselben Ton angeglichen, Kleidung verdreckt, Blut, zerrissene Stellen (3D-Rauschen über die Lage im Raum, darum ohne Nähte), zwei Stufen je Variante.
// Aufruf: node zombie_textur.mjs [person,…|alle] [--vorschau <ordner>]
import fs from 'node:fs';
import path from 'node:path';
import sharp from 'sharp';
import * as L from './zombie_lib.mjs';

const AUS = path.join(L.HIER, '../../zombi3d/client/modelle/zombies');
const FELD = 512;
const stufe = (a, b, x) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
const klemme = (v, a = 0, b = 1) => Math.min(b, Math.max(a, v));

// ---- Gesichtsbilder: Datei und Ausschnitt je Person und Variante. Zellen der Sammelbilder: Punkte [Auge links, Auge rechts, Mund] im Bild des Ausschnitts (Zell-Pixel)
const VARIANTEN = [
  { v1: '01_zombie.jpeg' }, { v1: '02_zombie.jpeg' }, { v1: '03_zombi.png' }, { v1: '04_zombie.jpeg' }, { v1: '05_zombie.jpeg' }, { v1: '06_zombie.jpeg' },
  { v1: '07_zombie.jpeg' }, { v1: '08_zombie.jpeg' }, { v1: '09_zombi.jpeg' }, { v1: null }, { v1: '11_zombi.jpeg' }, { v1: '12_zombie.jpeg' },
];
// Zellen von 1-10.jpeg (1024², 5×2) und 11+12.jpeg (2 × 688×768); Augenmitten und Mundlinie nach Augenmaß am vergrößerten Bild
const ZELLEN = [
  ['1-10.jpeg', 0, 0, [76, 178, 137, 180, 107, 247]], ['1-10.jpeg', 205, 0, [74, 177, 153, 178, 117, 245]], ['1-10.jpeg', 410, 0, [64, 179, 141, 179, 104, 245]],
  ['1-10.jpeg', 614, 0, [64, 184, 143, 182, 102, 256]], ['1-10.jpeg', 819, 0, [58, 182, 136, 180, 100, 248]],
  ['1-10.jpeg', 0, 512, [70, 207, 133.5, 207, 105.6, 285]], ['1-10.jpeg', 205, 512, [65.7, 211, 131.5, 211, 105.6, 285]], ['1-10.jpeg', 410, 512, [65.7, 209, 141.4, 207, 103.6, 287]],
  ['1-10.jpeg', 614, 512, [53.8, 217, 141.4, 219, 101.6, 299]], ['1-10.jpeg', 819, 512, [59.8, 211, 139.4, 211, 99.2, 295]],
  ['11+12.jpeg', 0, 0, [279, 338, 420, 337, 351, 485.5]], ['11+12.jpeg', 688, 0, [270, 344, 419, 344, 341.5, 488]],
];
// Mundlinie in der Vorlage (Bildpunkt y, nach Augenmaß am Original-Render)
const MUND_Y = [657, 646, 640, 663, 664, 656, 703, 692, 707, 706, 679, 697];

// Affine Abbildung Vorlage → Zielbild aus drei Punktpaaren (exakt)
function affin(von, nach) {
  const [a, b, c] = von, M = [[a[0], a[1], 1], [b[0], b[1], 1], [c[0], c[1], 1]];
  const det = m => m[0][0] * (m[1][1] * m[2][2] - m[1][2] * m[2][1]) - m[0][1] * (m[1][0] * m[2][2] - m[1][2] * m[2][0]) + m[0][2] * (m[1][0] * m[2][1] - m[1][1] * m[2][0]), D = det(M);
  const loese = r => [0, 1, 2].map(k => { const m = M.map((z, i) => z.map((x, j) => (j === k ? r[i] : x))); return det(m) / D; });
  const px = loese(nach.map(p => p[0])), py = loese(nach.map(p => p[1]));
  return (x, y, aus) => { aus[0] = px[0] * x + px[1] * y + px[2]; aus[1] = py[0] * x + py[1] * y + py[2]; return aus; };
}

// Feinabgleich der Ausrichtung: Hochpass der Helligkeit (Augenhöhlen, Nase, Mund, Brauen) von Referenz (Variante 1 oder Vorlage) und Ziel, Normalkorrelation über Gesichtsfeld,
// Koordinatenabstieg über Verschiebung, Maßstab x/y, Drehung, Scherung um die Gesichtsmitte
const hell = b => { const a = new Float32Array(b.w * b.h); for (let i = 0; i < a.length; i++) a[i] = 0.299 * b.d[i * 3] + 0.587 * b.d[i * 3 + 1] + 0.114 * b.d[i * 3 + 2]; return a; };
function weichzeichnen(a, w, h, r) {
  const t = new Float32Array(a.length), q = new Float32Array(a.length), n = 2 * r + 1;
  for (let y = 0; y < h; y++) { let s = 0; for (let x = -r; x <= r; x++) s += a[y * w + Math.min(w - 1, Math.max(0, x))]; for (let x = 0; x < w; x++) { t[y * w + x] = s / n; s += a[y * w + Math.min(w - 1, x + r + 1)] - a[y * w + Math.max(0, x - r)]; } }
  for (let x = 0; x < w; x++) { let s = 0; for (let y = -r; y <= r; y++) s += t[Math.min(h - 1, Math.max(0, y)) * w + x]; for (let y = 0; y < h; y++) { q[y * w + x] = s / n; s += t[Math.min(h - 1, y + r + 1) * w + x] - t[Math.max(0, y - r) * w + x]; } }
  return q;
}
const hochpass = b => { const l = hell(b), a = weichzeichnen(weichzeichnen(l, b.w, b.h, 1), b.w, b.h, 1), c = weichzeichnen(weichzeichnen(weichzeichnen(l, b.w, b.h, 5), b.w, b.h, 5), b.w, b.h, 5); return { w: b.w, h: b.h, d: a.map((v, i) => v - c[i]) }; };
const probeEin = (b, x, y) => { x -= 0.5; y -= 0.5; const x0 = Math.floor(x), y0 = Math.floor(y), fx = x - x0, fy = y - y0; if (x0 < 0 || y0 < 0 || x0 + 1 >= b.w || y0 + 1 >= b.h) return NaN; const i = y0 * b.w + x0; return (b.d[i] * (1 - fx) + b.d[i + 1] * fx) * (1 - fy) + (b.d[i + b.w] * (1 - fx) + b.d[i + b.w + 1] * fx) * fy; };
export function feinabgleich(ref, ziel, abb0, feld = [410, 450, 614, 720], protokoll = null) {
  const R = hochpass(ref), T = hochpass(ziel), pts = [], q = [0, 0];
  for (let y = feld[1]; y < feld[3]; y += 3) for (let x = feld[0]; x < feld[2]; x += 3) pts.push([x, y, probeEin(R, x, y)]);
  const cx = (feld[0] + feld[2]) / 2, cy = (feld[1] + feld[3]) / 2, ab = (pa, x, y, o) => { abb0(x, y, o); const dx = x - cx, dy = y - cy; o[0] += pa[0] + pa[2] * dx + pa[4] * dy; o[1] += pa[1] + pa[3] * dy + pa[5] * dx; return o; };
  const bewerte = pa => { let sa = 0, sb = 0, saa = 0, sbb = 0, sab = 0, n = 0; for (const [x, y, r] of pts) { ab(pa, x, y, q); const t = probeEin(T, q[0], q[1]); if (t !== t) continue; sa += r; sb += t; saa += r * r; sbb += t * t; sab += r * t; n++; }
    if (n < pts.length * 0.9) return -1; const cov = sab / n - sa * sb / n / n, va = saa / n - (sa / n) ** 2, vb = sbb / n - (sb / n) ** 2; return cov / Math.sqrt(va * vb + 1e-9); };
  let pa = [0, 0, 0, 0, 0, 0], best = bewerte(pa); const start = best;
  for (const f of [1, 0.5, 0.25, 0.12]) for (let runde = 0; runde < 4; runde++) { let besser = false;
    for (let k = 0; k < 6; k++) for (const sg of [1, -1]) { const t = pa.slice(); t[k] += sg * f * (k < 2 ? 2.5 : 0.03); const sc = bewerte(t); if (sc > best + 1e-4) { best = sc; pa = t; besser = true; } }
    if (!besser) break; }
  if (protokoll) protokoll(start, best, pa);
  return (x, y, o) => ab(pa, x, y, o);
}

// Bild der Variante (RGB) und Abbildung Vorlagen-Pixel → Bild-Pixel
async function gesichtLaden(nr, variante, kam, k) {
  if (variante === 1) { const f = VARIANTEN[nr].v1; if (!f) return null; return { bild: await L.bildLesen(path.join(L.GESICHTER, f)), abb: (x, y, aus) => { aus[0] = x; aus[1] = y; return aus; } }; }
  const [datei, zx, zy, p] = ZELLEN[nr], w = datei === '1-10.jpeg' ? 205 : 688, h = datei === '1-10.jpeg' ? 512 : 768;
  const bild = await L.bildLesen(path.join(L.GESICHTER, datei)), A = [0, 0, 0], B = [0, 0, 0];
  kam.zeig(k.augeRechts[0], k.augeRechts[1], k.augeRechts[2], A); kam.zeig(k.augeLinks[0], k.augeLinks[1], k.augeLinks[2], B);   // im Bild links = x < 0 (Figur-rechts)
  const mx = (A[0] + B[0]) / 2, von = [[A[0], A[1]], [B[0], B[1]], [mx, MUND_Y[nr]]], nach = [[zx + p[0], zy + p[1]], [zx + p[2], zy + p[3]], [zx + p[4], zy + p[5]]];
  let abb = affin(von, nach);
  const refDatei = VARIANTEN[nr].v1, ref = refDatei ? await L.bildLesen(path.join(L.GESICHTER, refDatei)) : await L.bildLesen(path.join(L.GESICHTER, k.datei));
  abb = feinabgleich(ref, bild, abb, undefined, (a, b, pa) => console.log(`  Abgleich ${a.toFixed(2)} → ${b.toFixed(2)} (${pa.map(v => v.toFixed(2))})`));
  return { bild, abb, zelle: { x: zx, y: zy, w, h } };
}

// ---- Rastern im Texturraum des Atlas (Bildpunkte). ruf(x, y, dreieck, u, v, w)
function rastern(m, tris, aw, ah, ruf, rand = 0.6) {
  for (const t of tris) {
    const i = m.idx[t * 3], j = m.idx[t * 3 + 1], k = m.idx[t * 3 + 2], x0 = m.uv[i * 2] * aw, y0 = m.uv[i * 2 + 1] * ah, x1 = m.uv[j * 2] * aw, y1 = m.uv[j * 2 + 1] * ah, x2 = m.uv[k * 2] * aw, y2 = m.uv[k * 2 + 1] * ah;
    const d = (y1 - y2) * (x0 - x2) + (x2 - x1) * (y0 - y2); if (Math.abs(d) < 1e-9) continue;
    const tol = [Math.hypot(x2 - x1, y2 - y1), Math.hypot(x0 - x2, y0 - y2), Math.hypot(x1 - x0, y1 - y0)].map(l => -rand * l / Math.abs(d));
    for (let y = Math.max(0, Math.floor(Math.min(y0, y1, y2) - rand)); y <= Math.min(ah - 1, Math.ceil(Math.max(y0, y1, y2) + rand)); y++)
      for (let x = Math.max(0, Math.floor(Math.min(x0, x1, x2) - rand)); x <= Math.min(aw - 1, Math.ceil(Math.max(x0, x1, x2) + rand)); x++) {
        const px = x + 0.5, py = y + 0.5, a = ((y1 - y2) * (px - x2) + (x2 - x1) * (py - y2)) / d, b = ((y2 - y0) * (px - x2) + (x0 - x2) * (py - y2)) / d, c = 1 - a - b;
        if (a >= tol[0] && b >= tol[1] && c >= tol[2]) ruf(x, y, t, a, b, c);
      }
  }
}

// ---- Kopf: Gesicht aus dem Zombiebild legen. Gibt { rgb (FELD² Float32 ×3), w (FELD² Gewicht) } zurück
function kopfBacken(m, tris, kam, sv, gesicht, orig) {
  const aw = m.atlas.w, ah = m.atlas.h, w = new Float32Array(FELD * FELD), rgb = new Float32Array(FELD * FELD * 3), p = [0, 0, 0], q = [0, 0], c = [0, 0, 0], K = kam.K;
  rastern(m, tris, aw, ah, (x, y, t, a, b, cc) => {
    if (x >= FELD || y >= FELD) return;
    const i = m.idx[t * 3], j = m.idx[t * 3 + 1], k = m.idx[t * 3 + 2], P = m.pos, N = m.nor;
    const X = a * P[i * 3] + b * P[j * 3] + cc * P[k * 3], Y = a * P[i * 3 + 1] + b * P[j * 3 + 1] + cc * P[k * 3 + 1], Z = a * P[i * 3 + 2] + b * P[j * 3 + 2] + cc * P[k * 3 + 2];
    let nx = a * N[i * 3] + b * N[j * 3] + cc * N[k * 3], ny = a * N[i * 3 + 1] + b * N[j * 3 + 1] + cc * N[k * 3 + 1], nz = a * N[i * 3 + 2] + b * N[j * 3 + 2] + cc * N[k * 3 + 2]; const nl = Math.hypot(nx, ny, nz) || 1; nx /= nl; ny /= nl; nz /= nl;
    const vx = K[0] - X, vy = K[1] - Y, vz = K[2] - Z, vl = Math.hypot(vx, vy, vz), cos = (nx * vx + ny * vy + nz * vz) / vl;
    kam.zeig(X, Y, Z, p); const ix = Math.floor(p[0]), iy = Math.floor(p[1]); if (ix < 0 || iy < 0 || ix >= kam.groesse || iy >= kam.groesse) return;
    // Sichtbarkeit: das vorderste Dreieck an diesem Bildpunkt muss (nahezu) dieser Punkt sein; Haare davor verdecken
    let sichtbar = 0; for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) { const jx = ix + dx, jy = iy + dy; if (jx < 0 || jy < 0 || jx >= kam.groesse || jy >= kam.groesse) continue; if (sv.tiefe[jy * kam.groesse + jx] > p[2] - 0.006) sichtbar += 1 / 9; }
    const gew = stufe(0.2, 0.6, cos) * stufe(0.55, 0.95, sichtbar); if (gew <= 0) return;
    gesicht.abb(p[0], p[1], q); L.bilinear(gesicht.bild, q[0], q[1], c);
    const o = y * FELD + x; w[o] = gew; rgb[o * 3] = c[0]; rgb[o * 3 + 1] = c[1]; rgb[o * 3 + 2] = c[2];
  });
  return { rgb, w };
}

// ---- Rauschen im Raum
const hash = (a, b, c, s) => { let h = (Math.imul(a | 0, 374761393) + Math.imul(b | 0, 668265263) + Math.imul(c | 0, 2147483647) + Math.imul(s | 0, 1013904223)) | 0; h = Math.imul(h ^ (h >>> 13), 1274126177); return ((h ^ (h >>> 16)) >>> 0) / 4294967296; };
function wert(x, y, z, s) {
  const ix = Math.floor(x), iy = Math.floor(y), iz = Math.floor(z), fx = x - ix, fy = y - iy, fz = z - iz, u = fx * fx * (3 - 2 * fx), v = fy * fy * (3 - 2 * fy), w = fz * fz * (3 - 2 * fz);
  const e = (a, b, c) => hash(ix + a, iy + b, iz + c, s), l = (a, b, t) => a + (b - a) * t;
  return l(l(l(e(0, 0, 0), e(1, 0, 0), u), l(e(0, 1, 0), e(1, 1, 0), u), v), l(l(e(0, 0, 1), e(1, 0, 1), u), l(e(0, 1, 1), e(1, 1, 1), u), v), w);
}
const fbm = (x, y, z, s) => (wert(x, y, z, s) * 0.55 + wert(x * 2.1, y * 2.1, z * 2.1, s + 5) * 0.3 + wert(x * 4.3, y * 4.3, z * 4.3, s + 9) * 0.15);

// Blutflecken: Kugeln in einem Raster, nach unten als Streifen auslaufend. Rückgabe 0…1
function blut(x, y, z, s, dichte, zone) {
  const C = 0.14; let m = 0; const gx = Math.floor(x / C), gy = Math.floor(y / C), gz = Math.floor(z / C);
  for (let a = -1; a <= 1; a++) for (let b = -1; b <= 2; b++) for (let c = -1; c <= 1; c++) {
    const cx = gx + a, cy = gy + b, cz = gz + c; if (hash(cx, cy, cz, s) > dichte * zone(((cx + 0.5) * C), ((cy + 0.5) * C), ((cz + 0.5) * C))) continue;
    const px = (cx + 0.2 + 0.6 * hash(cx, cy, cz, s + 1)) * C, py = (cy + 0.2 + 0.6 * hash(cx, cy, cz, s + 2)) * C, pz = (cz + 0.2 + 0.6 * hash(cx, cy, cz, s + 3)) * C, h4 = hash(cx, cy, cz, s + 4), r = 0.007 + 0.03 * h4 * h4;
    const dy = y - py, tropf = dy < 0 ? 1 / (1 + 7 * Math.min(1, -dy / (r * 6 + 0.001))) : 1, d = Math.hypot(x - px, (dy < 0 ? dy * 0.14 : dy), z - pz) / (r * (dy < 0 ? tropf : 1));
    m = Math.max(m, 1 - stufe(0.7, 1.0, d + (fbm(x * 45, y * 45, z * 45, s + 7) - 0.5) * 0.95));   // unregelmäßiger Rand, harte Kante (kein Hof)
  }
  return m;
}

// ---- Körper: Haut angleichen und Kleidung beschädigen. basis = Körperfeld (RGBA, FELD²) des Menschen; gibt zwei Felder (Stufe 0/1) zurück
function koerperBacken(m, tris, ton, haut, basis, saat) {
  const aw = m.atlas.w, ah = m.atlas.h, N = FELD * FELD, pos = new Float32Array(N * 3), nor = new Float32Array(N * 3), da = new Uint8Array(N), ox = FELD;   // Körperfeld liegt im Atlas bei x ≥ 512
  rastern(m, tris, aw, ah, (x, y, t, a, b, c) => {
    if (x < ox) return; const o = y * FELD + (x - ox); if (y >= FELD) return;
    const i = m.idx[t * 3], j = m.idx[t * 3 + 1], k = m.idx[t * 3 + 2];
    for (let e = 0; e < 3; e++) { pos[o * 3 + e] = a * m.pos[i * 3 + e] + b * m.pos[j * 3 + e] + c * m.pos[k * 3 + e]; nor[o * 3 + e] = a * m.nor[i * 3 + e] + b * m.nor[j * 3 + e] + c * m.nor[k * 3 + e]; } da[o] = 1;
  }, 0.5);
  // in die Ränder fortsetzen (verkleinerte Stufen)
  let rand = da.slice();
  for (let s = 0; s < 8; s++) { const neu = rand.slice(); for (let y = 0; y < FELD; y++) for (let x = 0; x < FELD; x++) { const o = y * FELD + x; if (rand[o]) continue; for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) { const X = x + dx, Y = y + dy; if (X < 0 || Y < 0 || X >= FELD || Y >= FELD || !rand[Y * FELD + X]) continue; const q = Y * FELD + X; for (let e = 0; e < 3; e++) { pos[o * 3 + e] = pos[q * 3 + e]; nor[o * 3 + e] = nor[q * 3 + e]; } neu[o] = 1; break; } } rand = neu; }
  const lum = (r, g, b) => 0.299 * r + 0.587 * g + 0.114 * b, sref = [haut.o[0] / (haut.o[0] + haut.o[1] + haut.o[2]), haut.o[1] / (haut.o[0] + haut.o[1] + haut.o[2])], lref = lum(...haut.o);
  // Haut am Körper (Hände, Unterarme, Hals …): Mittel der hautfarbenen Texel des Menschen → Zombieton; die Körperhaut ist im Original dunkler als das Gesicht, darum eigener Faktor
  { const m = [0, 0, 0]; let z = 0; for (let o = 0; o < N; o++) { const r0 = basis[o * 4], g0 = basis[o * 4 + 1], b0 = basis[o * 4 + 2], sum = r0 + g0 + b0 + 1e-3, dc = Math.hypot(r0 / sum - sref[0], g0 / sum - sref[1]), l = lum(r0, g0, b0) / lref;
      if (rand[o] && dc < 0.02 && l > 0.3 && l < 1.5 && basis[o * 4 + 3] > 240) { m[0] += r0; m[1] += g0; m[2] += b0; z++; } }
    haut.koerperGain = z > 400 ? m.map((v, e) => klemme(haut.z[e] / (v / z), 0.3, 2.5)) : haut.gain; haut.koerperHaut = z; }
  const felder = [];
  for (let st = 0; st < 2; st++) {
    const aus = Buffer.from(basis), s = saat * 31 + st * 7, S = st ? 1 : 0.6;
    // Blutzonen (Bisse): Kragen, Brust und Schultern vorn, Ärmel und Hände; sonst kaum etwas. Bindepose = T-Pose: Arme liegen waagrecht bei y ≈ 1,4 m
    const zone = (x, y, z) => (y > 1.2 && y < 1.55 && Math.abs(x) < 0.3 && z > -0.03 ? 3.2 : Math.abs(x) > 0.42 ? 2.4 : y > 0.7 && y < 1.2 && Math.abs(x) > 0.15 ? 1.2 : 0.18);
    for (let o = 0; o < N; o++) {
      const hat = rand[o] === 1;
      const x = pos[o * 3], y = pos[o * 3 + 1], z = pos[o * 3 + 2], r0 = basis[o * 4], g0 = basis[o * 4 + 1], b0 = basis[o * 4 + 2], sum = r0 + g0 + b0 + 1e-3;
      // Haut: Farbart nahe an der Hautfarbe des Menschen → Zombieton
      const dc = Math.hypot(r0 / sum - sref[0], g0 / sum - sref[1]), l = lum(r0, g0, b0) / lref, hautig = (1 - stufe(0.025, 0.06, dc)) * stufe(0.25, 0.5, l) * (1 - stufe(1.7, 2.3, l)) * (basis[o * 4 + 3] > 240 ? 1 : 0.6);
      let r = r0, g = g0, b = b0, abdeck = 0;
      if (hautig > 0) { const G = haut.koerperGain; r = r0 + (r0 * G[0] - r0) * hautig; g = g0 + (g0 * G[1] - g0) * hautig; b = b0 + (b0 * G[2] - b0) * hautig; }
      if (!hat) { aus[o * 4] = klemme(r, 0, 255); aus[o * 4 + 1] = klemme(g, 0, 255); aus[o * 4 + 2] = klemme(b, 0, 255); continue; }   // Rand ohne Lage im Raum: nur der Hautton
      const rauh = fbm(x * 9, y * 9, z * 9, s), unten = 1 - stufe(0.25, 1.0, y), saum = Math.max(1 - stufe(0.02, 0.2, y), 0);
      // Schmutz: grau-braun, multipliziert (Stoffstruktur bleibt), vor allem unten und an den Säumen, am Rücken/Schultern etwas
      const schmutz = klemme((rauh - 0.42) * 2.6 * (0.25 + 0.9 * unten + 0.3 * (0.5 - 0.5 * nor[o * 3 + 2])) * S + saum * 0.25 * S, 0, 0.75);
      abdeck = schmutz * 0.4;
      { const k = schmutz * 0.5; r = r * (1 - k * 0.75) + 96 * k * 0.18; g = g * (1 - k * 0.78) + 86 * k * 0.18; b = b * (1 - k * 0.82) + 74 * k * 0.18; }
      // Risse (nur schwere Stufe, selten, klein): blasse Haut mit dunklem Wundkern, ohne Rand
      if (st && (!hautig || hautig < 0.5)) {
        const z1 = fbm(x * 3.2 + 3, y * 3.2, z * 3.2, s + 11), mit = stufe(0.7, 0.76, z1), lk = fbm(x * 30, y * 30, z * 30, s + 3);
        if (mit > 0 && lk > 0.32) { const k = klemme(mit * 0.9); abdeck = Math.max(abdeck, k); const f = 0.62 + 0.5 * fbm(x * 60, y * 60, z * 60, s + 21), tief = stufe(0.78, 0.9, z1) * 0.8, haut2 = [haut.z[0] * 0.8 * f, haut.z[1] * 0.78 * f, haut.z[2] * 0.76 * f];
          const w = [haut2[0] * (1 - tief) + 58 * tief * f, haut2[1] * (1 - tief) + 16 * tief * f, haut2[2] * (1 - tief) + 14 * tief * f]; r = r + (w[0] - r) * k; g = g + (w[1] - g) * k; b = b + (w[2] - b) * k; }
      }
      // Blut: getrocknet, braunrot, multipliziert (Stoff scheint durch); unregelmäßige Spritzer, Läufe nach unten, wenig und konzentriert
      const bl = blut(x, y, z, s + 100, st ? 0.75 : 0.14, zone);
      if (bl > 0) { abdeck = Math.max(abdeck, bl * 0.9); const d = 0.6 + 0.4 * fbm(x * 55, y * 55, z * 55, s + 13), k = klemme(bl * 0.85) * d, mul = [0.46, 0.17, 0.13]; r = r * (1 - k + k * mul[0]); g = g * (1 - k + k * mul[1]); b = b * (1 - k + k * mul[2]); }
      aus[o * 4] = klemme(r, 0, 255); aus[o * 4 + 1] = klemme(g, 0, 255); aus[o * 4 + 2] = klemme(b, 0, 255);
      if (abdeck > 0) aus[o * 4 + 3] = 255 - Math.round((255 - basis[o * 4 + 3]) * (1 - klemme(abdeck)));   // Maske des Oberteils (Umfärben) dort zurücknehmen, wo Blut, Riss oder Dreck sitzt
    }
    felder.push(aus);
  }
  return felder;
}

// ---- Eine Person: beide Varianten
async function person(nr, vorschau, soldat = null) {
  const name = soldat ?? L.PERSONEN[nr], m = await L.modellLesen(name);
  let k = L.kameraVon(nr);
  if (soldat) {   // Kamera und Augenpunkte der Vorlage um den Unterschied der Kopfgelenke verschieben: das Gesicht sitzt dann gleich im Bild
    const v = (await L.modellLesen(L.PERSONEN[nr])).kopf, d = m.kopf.map((c, e) => c - v[e]), plus = p => p.map((c, e) => c + d[e]);
    k = { ...k, kameraPosition: plus(k.kameraPosition), augeRechts: plus(k.augeRechts), augeLinks: plus(k.augeLinks) };
  }
  const kam = L.kamera(k), sv = L.sichtbarkeit(m, kam), { feld } = L.felderVon(m);
  const aw = m.atlas.w, ah = m.atlas.h, kopfT = [], koerperT = []; feld.forEach((f, t) => { if (f === 0) kopfT.push(t); else if (f === 1) koerperT.push(t); });
  const orig = new Uint8Array(1024 * 1024 * 4); for (let i = 0; i < 1024 * 1024; i++) orig[i * 4 + 3] = 255; orig.set(m.atlas.data.subarray(0, aw * ah * 4), 0);
  const holeFeld = (x0, y0) => { const f = Buffer.alloc(FELD * FELD * 4); for (let y = 0; y < FELD; y++) f.set(m.atlas.data.subarray(((y0 + y) * aw + x0) * 4, ((y0 + y) * aw + x0 + FELD) * 4), y * FELD * 4); return f; };
  const kopf0 = holeFeld(0, 0), koerper0 = holeFeld(FELD, 0);
  const ergebnisse = [];
  for (const variante of [1, 2]) {
    const ges = await gesichtLaden(nr, variante, kam, k); if (!ges) { console.log(name, 'Variante', variante, 'fehlt'); continue; }
    const bk = kopfBacken(m, kopfT, kam, sv, ges, kopf0);
    // Hautton: Mittel über das sichere Gesicht (Zombiebild) gegen dasselbe im Original
    const so = [0, 0, 0], sz = [0, 0, 0]; let n = 0;
    for (let o = 0; o < FELD * FELD; o++) if (bk.w[o] > 0.95) { for (let e = 0; e < 3; e++) { so[e] += kopf0[o * 4 + e]; sz[e] += bk.rgb[o * 3 + e]; } n++; }
    if (n < 500) throw new Error(`${name} v${variante}: zu wenig Gesicht (${n})`);
    // Hautton des Zombies: Mittel der mittleren Helligkeiten (ohne dunkle Augenhöhlen, Blut und Glanz), so wirkt der Ton nicht dunkler als das Gesicht aussieht
    const lw = [], idxs = []; for (let o = 0; o < FELD * FELD; o++) if (bk.w[o] > 0.95) { lw.push(0.299 * bk.rgb[o * 3] + 0.587 * bk.rgb[o * 3 + 1] + 0.114 * bk.rgb[o * 3 + 2]); idxs.push(o); }
    const sortiert = Float32Array.from(lw).sort(), lo = sortiert[Math.floor(sortiert.length * 0.4)], hi = sortiert[Math.floor(sortiert.length * 0.9)], mitte = [0, 0, 0]; let nm = 0;
    idxs.forEach((o, i) => { if (lw[i] >= lo && lw[i] <= hi && bk.rgb[o * 3] >= bk.rgb[o * 3 + 2] * 0.85) { for (let e = 0; e < 3; e++) mitte[e] += bk.rgb[o * 3 + e]; nm++; } });
    const o3 = so.map(v => v / n), z3 = nm > 100 ? mitte.map(v => v / nm) : sz.map(v => v / n), gain = o3.map((v, e) => klemme(z3[e] / v, 0.35, 1.5));
    const haut = { o: o3, z: z3, gain };
    // Kopffeld: Original mit Zombieton, darüber das Gesicht
    const kopf = Buffer.from(kopf0);
    for (let o = 0; o < FELD * FELD; o++) {
      const w = bk.w[o]; for (let e = 0; e < 3; e++) { const t = kopf0[o * 4 + e] * gain[e]; kopf[o * 4 + e] = klemme(t + (bk.rgb[o * 3 + e] - t) * w, 0, 255); }
    }
    const [leicht, schwer] = koerperBacken(m, koerperT, null, haut, koerper0, nr * 2 + variante);
    const out = Buffer.from(orig);
    const setze = (f, x0, y0) => { for (let y = 0; y < FELD; y++) f.copy(out, ((y0 + y) * 1024 + x0) * 4, y * FELD * 4, (y + 1) * FELD * 4); };
    setze(kopf, 0, 0); setze(leicht, FELD, 0); setze(schwer, FELD, FELD);
    // Haarfeld bleibt (aus orig, falls vorhanden); ohne Haare ist das Feld unten links leer
    const webp = await sharp(out, { raw: { width: 1024, height: 1024, channels: 4 } }).webp({ quality: 80, alphaQuality: 90, effort: 5, smartSubsample: true }).toBuffer();
    fs.mkdirSync(AUS, { recursive: true }); fs.writeFileSync(path.join(AUS, `${name}_${variante}.webp`), webp);
    console.log(`${name} v${variante}: ${(webp.length / 1024).toFixed(0)} KB, Gesicht ${n} Texel, Hautgain ${gain.map(v => v.toFixed(2))}`);
    ergebnisse.push({ variante, out, kopf });
    if (vorschau) { fs.mkdirSync(vorschau, { recursive: true }); await sharp(out, { raw: { width: 1024, height: 1024, channels: 4 } }).flatten({ background: '#808080' }).png().toFile(path.join(vorschau, `atlas_${name}_${variante}.png`)); }
  }
  return ergebnisse;
}

if (process.argv[1] && path.resolve(process.argv[1]) === new URL(import.meta.url).pathname) {
  const arg = process.argv.slice(2), vi = arg.indexOf('--vorschau'), vorschau = vi >= 0 ? path.resolve(arg.splice(vi, 2)[1]) : null;
  const alle = [...L.PERSONEN, ...Object.keys(L.SOLDATEN)], welche = !arg[0] || arg[0] === 'alle' ? alle : arg[0].split(',').map(n => { if (!alle.includes(n)) throw new Error('unbekannt ' + n); return n; });
  for (const n of welche) await (L.SOLDATEN[n] ? person(L.SOLDATEN[n].vorbild, vorschau, n) : person(L.PERSONEN.indexOf(n), vorschau));
}
export { person, kopfBacken, gesichtLaden };

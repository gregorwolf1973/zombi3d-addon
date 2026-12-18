// Rechnungen für den gezeichneten Boden (client/gezeichnetboden.mjs): aus welt/strassen.json (Straßen, Gehwege, Wege, Parkplätze, Zebrastreifen) und dem
// 1-m-Raster welt/boden.bin (tools/boden_vorbereiten.py) entstehen zur Laufzeit zwei Karten – ohne three.js, damit sie in Node prüfbar sind.
//  - Wegekarte: je Punkt der Abstand zum Rand von Fahrbahn, Pflaster und Schotterweg in m (negativ = drinnen). Weil Abstände zwischen den Bildpunkten
//    sauber interpoliert werden, bleiben die Ränder aus jeder Nähe glatt (keine Treppen), auch bei 0,5 m je Bildpunkt.
//  - Flächenkarte: weiche Anteile von Waldboden, Schotter und Beton (Rest = Gras); unter Straßen mit der Umgebung gefüllt und geglättet.
import { BODEN_ARTEN } from './boden.mjs';
import { rahmenVon } from './karte.mjs';

export const REICHWEITE = 4;        // m: Abstände werden auf ±REICHWEITE begrenzt (1 Byte = 3 cm)
export const WEGE_N = 1024;         // Bildpunkte je Seite der Wegekarte
export const K_ASPHALT = 0, K_PFLASTER = 1, K_SCHOTTER = 2;
const PFLASTER = new Set(['footway', 'pedestrian']), SCHOTTER = new Set(['path', 'track']);
const MITTE_ARTEN = new Set(['primary', 'secondary', 'tertiary']);
export const MITTE_AB_BREITE = 6.5;   // Wohnstraßen ab dieser Breite (m; 13.12.: vorher 6, Luftbild zeigt bei 6-m-Wohnstraßen keine Mittellinie) bekommen auch eine Mittellinie
export const STRICH = 3, LUECKE = 6, MITTE_BREIT = 0.14;
export const RAND_AB_BREITE = 6, RAND_EIN = 0.3, RAND_BREIT = 0.12;   // 0.99.43 Randlinien
const art = n => BODEN_ARTEN.indexOf(n);

export const kodieren = d => Math.round((Math.max(-REICHWEITE, Math.min(REICHWEITE, d)) / (2 * REICHWEITE) + 0.5) * 255);
export const dekodieren = v => (v / 255 - 0.5) * 2 * REICHWEITE;
export const istFahrbahn = s => !PFLASTER.has(s.t) && !SCHOTTER.has(s.t);

// 0.97 Gregor: „Straßen zu eckig“ – OSM-Linien haben an Kurven nur wenige Stützpunkte; als Strecken gerechnet bekamen Fahrbahn- und Gehwegrand sichtbare Knicke.
// Zwischen den Stützpunkten (bleiben alle erhalten, Einmündungen also dort, wo sie waren) wird mit kubischen Hermite-Kurven unterteilt: Tangente = Mittel der beiden
// Nachbarrichtungen (auf die Streckenlänge gestreckt, kein Überschwingen); echte Ecken (> ~72°) bleiben Ecken. Gerade Stücke bleiben unverändert (1 Strecke).
const GLATT_SCHRITT = 2, GLATT_MAX = 14, GLATT_ECKE = 0.3;
const glattMerk = new WeakMap();
export function glatteLinie(p) {
  const n = p.length >> 1; if (n < 3) return p;
  const dir = [], len = [];
  for (let i = 0; i + 1 < n; i++) { const dx = p[2 * i + 2] - p[2 * i], dz = p[2 * i + 3] - p[2 * i + 1], l = Math.hypot(dx, dz); len.push(l); dir.push(l ? [dx / l, dz / l] : [0, 0]); }
  const tang = [];   // Tangente je Stützpunkt (Einheitsvektor) für die Strecke davor (0) und danach (1)
  for (let i = 0; i < n; i++) {
    const a = dir[i - 1], b = dir[i];
    if (!a) tang.push([b, b]); else if (!b) tang.push([a, a]);
    else if (a[0] * b[0] + a[1] * b[1] < GLATT_ECKE) tang.push([a, b]);   // Ecke bleibt
    else { const tx = a[0] + b[0], tz = a[1] + b[1], l = Math.hypot(tx, tz) || 1, t = [tx / l, tz / l]; tang.push([t, t]); }
  }
  const aus = [p[0], p[1]];
  for (let i = 0; i + 1 < n; i++) {
    const l = len[i], m0 = tang[i][1], m1 = tang[i + 1][0], bend = 1 - (m0[0] * m1[0] + m0[1] * m1[1]) + 1 - (m0[0] * dir[i][0] + m0[1] * dir[i][1]) + 1 - (m1[0] * dir[i][0] + m1[1] * dir[i][1]);
    const k = bend < 1e-4 || l < 0.5 ? 1 : Math.min(GLATT_MAX, Math.max(2, Math.ceil(l / GLATT_SCHRITT)));
    const x0 = p[2 * i], z0 = p[2 * i + 1], x1 = p[2 * i + 2], z1 = p[2 * i + 3];
    for (let j = 1; j < k; j++) {
      const t = j / k, t2 = t * t, t3 = t2 * t, h00 = 2 * t3 - 3 * t2 + 1, h10 = t3 - 2 * t2 + t, h01 = -2 * t3 + 3 * t2, h11 = t3 - t2;
      aus.push(h00 * x0 + h10 * l * 0.75 * m0[0] + h01 * x1 + h11 * l * 0.75 * m1[0], h00 * z0 + h10 * l * 0.75 * m0[1] + h01 * z1 + h11 * l * 0.75 * m1[1]);
    }
    aus.push(x1, z1);
  }
  return aus;
}
const glatt = s => { let q = glattMerk.get(s); if (!q) glattMerk.set(s, q = s.p && s.p.length >= 6 ? { ...s, p: glatteLinie(s.p) } : s); return q; };

// Abstand zur Strecke a–b; t = Fußpunkt (0..1)
function streckeAbstand(x, z, ax, az, bx, bz) {
  const dx = bx - ax, dz = bz - az, l2 = dx * dx + dz * dz, t = l2 ? Math.max(0, Math.min(1, ((x - ax) * dx + (z - az) * dz) / l2)) : 0;
  return Math.hypot(x - ax - dx * t, z - az - dz * t);
}

// n×n×4 Bytes (Zeile 0 = Nord = kleinstes z): R = Fahrbahn und Parkplätze, G = Pflaster (Gehwege, Fußwege), B = Schotterwege, A = 255
// fenster (0.36.0): { x0, z0, px (m je Bildpunkt), n } = quadratisches Stück der Welt statt der ganzen Karte (±halb)
export function wegeKarte({ strassen: roh = [], parken = [], belag = [], inseln = [] }, halb, n = WEGE_N, fenster = null) {
  const strassen = roh.map(glatt);
  const Rm = rahmenVon(halb), { x0, z0, px } = fenster ?? { x0: Rm.xw, z0: Rm.zn, px: Rm.g / n }; if (fenster) n = fenster.n;
  const felder = [0, 1, 2].map(() => new Float32Array(n * n).fill(REICHWEITE));
  const mitteX = i => x0 + (i + 0.5) * px, mitteZ = j => z0 + (j + 0.5) * px, von = (v, o) => Math.max(0, Math.floor((v - o) / px - 0.5)), bis = (v, o) => Math.min(n - 1, Math.ceil((v - o) / px - 0.5));
  // Strecke mit halber Breite je Seite (rechts = in Linienrichtung rechts auf der Karte)
  const strecke = (f, ax, az, bx, bz, links, rechts) => {
    const r = Math.max(links, rechts) + REICHWEITE, x1 = bis(Math.max(ax, bx) + r, x0), z1 = bis(Math.max(az, bz) + r, z0);
    for (let j = von(Math.min(az, bz) - r, z0); j <= z1; j++) for (let i = von(Math.min(ax, bx) - r, x0); i <= x1; i++) {
      const x = mitteX(i), z = mitteZ(j), halbe = (bx - ax) * (z - az) - (bz - az) * (x - ax) > 0 ? rechts : links;
      const d = streckeAbstand(x, z, ax, az, bx, bz) - halbe, k = j * n + i; if (d < f[k]) f[k] = d;
    }
  };
  for (const s of strassen) {
    const p = s.p, gl = s.gl || 0, gr = s.gr || 0;
    for (let i = 0; i + 3 < p.length; i += 2) {
      const [ax, az, bx, bz] = [p[i], p[i + 1], p[i + 2], p[i + 3]];
      if (PFLASTER.has(s.t)) { const h = Math.max(1.2, s.b) / 2; strecke(felder[K_PFLASTER], ax, az, bx, bz, h, h); }
      else if (s.t === 'living_street') strecke(felder[K_PFLASTER], ax, az, bx, bz, s.b / 2 + gl, s.b / 2 + gr);   // 13.12. Paket C2: Spielstraße = gepflasterte Mischfläche ohne Bordstein
      else if (SCHOTTER.has(s.t)) { const h = Math.max(1.2, s.b) / 2; strecke(felder[K_SCHOTTER], ax, az, bx, bz, h, h); }
      else {
        strecke(felder[K_ASPHALT], ax, az, bx, bz, s.b / 2, s.b / 2);
        if (gl || gr) strecke(felder[K_PFLASTER], ax, az, bx, bz, s.b / 2 + gl, s.b / 2 + gr);   // Gehwege (unter der Fahrbahn verdeckt)
      }
    }
  }
  // belag: befestigte Flächen mit eigenem Belag (client/belag.mjs), inseln: Grüninseln, die aus Parkplätzen ausgeschnitten werden
  for (const [flach, insel] of [...parken.map(f => [f, false]), ...belag.map(f => [f, false]), ...inseln.map(f => [f, true])]) {   // Parkplätze: Abstand zum Vieleck
    const q = []; for (let i = 0; i + 1 < flach.length; i += 2) q.push([flach[i], flach[i + 1]]);
    if (q.length < 3) continue;
    const xs = q.map(p => p[0]), zs = q.map(p => p[1]), x1 = bis(Math.max(...xs) + REICHWEITE, x0), z1 = bis(Math.max(...zs) + REICHWEITE, z0), f = felder[K_ASPHALT];
    for (let j = von(Math.min(...zs) - REICHWEITE, z0); j <= z1; j++) for (let i = von(Math.min(...xs) - REICHWEITE, x0); i <= x1; i++) {
      const x = mitteX(i), z = mitteZ(j); let d = Infinity, drin = false;
      for (let a = 0, b = q.length - 1; a < q.length; b = a++) {
        d = Math.min(d, streckeAbstand(x, z, q[a][0], q[a][1], q[b][0], q[b][1]));
        if ((q[a][1] > z) !== (q[b][1] > z) && x < (q[b][0] - q[a][0]) * (z - q[a][1]) / (q[b][1] - q[a][1]) + q[a][0]) drin = !drin;
      }
      if (drin) d = -d;
      const k = j * n + i; if (insel) { if (-d > f[k]) f[k] = -d; } else if (d < f[k]) f[k] = d;
    }
  }
  const aus = new Uint8Array(n * n * 4);
  for (let k = 0; k < n * n; k++) { for (let c = 0; c < 3; c++) aus[k * 4 + c] = kodieren(felder[c][k]); aus[k * 4 + 3] = 255; }
  return aus;
}

// Abstand (m) am Weltpunkt aus der Wegekarte, wie ihn die Grafikkarte liest (bilinear)
export function abstandBei(karte, halb, x, z, kanal, n = WEGE_N, fenster = null) {
  const Rm = fenster ? null : rahmenVon(halb);
  const bx = fenster ? (x - fenster.x0) / fenster.px : (x - Rm.xw) / Rm.g * n, bz = fenster ? (z - fenster.z0) / fenster.px : (z - Rm.zn) / Rm.g * n; if (fenster) n = fenster.n;
  const fx = Math.max(0, Math.min(n - 1.001, bx - 0.5)), fz = Math.max(0, Math.min(n - 1.001, bz - 0.5));
  const i = Math.floor(fx), j = Math.floor(fz), u = fx - i, v = fz - j, w = (a, b) => karte[((j + b) * n + i + a) * 4 + kanal];
  return dekodieren((w(0, 0) * (1 - u) + w(1, 0) * u) * (1 - v) + (w(0, 1) * (1 - u) + w(1, 1) * u) * v);
}
// Steht eine Pflanze auf Fahrbahn, Pflaster oder Weg? Dann entfällt sie auf dem gezeichneten Boden (auf dem Luftbild war dort grün)
export const aufWeg = (karte, halb, x, z, n = WEGE_N, f = null) => abstandBei(karte, halb, x, z, K_ASPHALT, n, f) < 0.3 || abstandBei(karte, halb, x, z, K_PFLASTER, n, f) < 0.15 || abstandBei(karte, halb, x, z, K_SCHOTTER, n, f) < -0.1;

// boden: n×n Bytes (BODEN_ARTEN, Zeile 0 = Nord) → n×n×4: R = Waldboden, G = Schotter, B = Beton, A = 255 (Rest zu 1 = Gras)
export function flaechenKarte(boden, wege, halb, wn = WEGE_N, sigma = 1.4) {
  const Rm = rahmenVon(halb), n = Math.round(Math.sqrt(boden.length)), zelle = Rm.g / n;
  return flaechenAus(boden, n, n, wege && ((i, j, kanal) => abstandBei(wege, Rm, Rm.xw + (i + 0.5) * zelle, Rm.zn + (j + 0.5) * zelle, kanal, wn)), sigma);
}
const FEST = 100;   // Zelle mit festem Untergrund (Grüninseln im Asphalt): zählt auch neben der Fahrbahn
// nx × nz Zellen; weg(i, j, kanal) → Abstand zum Weg an der Zellmitte (oder null: keine Wege)
function flaechenAus(boden, nx, nz, weg, sigma) {
  const N = nx * nz, klasse = new Int8Array(N), ASPHALT = art('asphalt'), HOLZ = art('holz');
  const schlange = new Int32Array(N); let ende = 0;
  // Unter und neben Straßen (und unter Asphalt/Holz) zählt die Umgebung: das Raster ist dort die Straße selbst und liefe als Treppe neben dem glatten Rand
  for (let k = 0; k < N; k++) {
    const i = k % nx, j = (k - i) / nx;
    const w = weg && (weg(i, j, K_ASPHALT) < 1.3 || weg(i, j, K_PFLASTER) < 0.8);
    if (boden[k] >= FEST) { klasse[k] = boden[k] - FEST; schlange[ende++] = k; } else if (w || boden[k] === ASPHALT || boden[k] === HOLZ) klasse[k] = -1; else { klasse[k] = boden[k]; schlange[ende++] = k; }
  }
  for (let a = 0; a < ende; a++) {   // vom Rand her mit dem nächsten bekannten Untergrund füllen
    const k = schlange[a], i = k % nx;
    for (const m of [i > 0 ? k - 1 : -1, i < nx - 1 ? k + 1 : -1, k - nx, k + nx]) if (m >= 0 && m < N && klasse[m] < 0) { klasse[m] = klasse[k]; schlange[ende++] = m; }
  }
  const r = Math.ceil(sigma * 2.5), kern = Array.from({ length: 2 * r + 1 }, (_, i) => Math.exp(-((i - r) ** 2) / (2 * sigma * sigma))), summe = kern.reduce((a, b) => a + b, 0);
  const aus = new Uint8Array(N * 4), quer = new Float32Array(N), feld = new Float32Array(N);
  [art('wald'), art('schotter'), art('beton')].forEach((welche, c) => {
    for (let k = 0; k < N; k++) feld[k] = klasse[k] === welche ? 1 : 0;
    for (let j = 0; j < nz; j++) for (let i = 0; i < nx; i++) { let s = 0; for (let o = -r; o <= r; o++) s += feld[j * nx + Math.max(0, Math.min(nx - 1, i + o))] * kern[o + r]; quer[j * nx + i] = s / summe; }
    for (let j = 0; j < nz; j++) for (let i = 0; i < nx; i++) { let s = 0; for (let o = -r; o <= r; o++) s += quer[Math.max(0, Math.min(nz - 1, j + o)) * nx + i] * kern[o + r]; aus[(j * nx + i) * 4 + c] = Math.round(s / summe * 255); }
  });
  for (let k = 0; k < N; k++) aus[k * 4 + 3] = 255;
  return aus;
}

// ---------- Karten je Weltkachel (0.36.0) ----------
export const UMFELD = 16;   // m: so weit über den Kachelrand hinaus wird gerechnet (Abstände ±4 m, Füllen unter den Straßen, Glätten)
const ausschnitt = (daten, breit, i0, j0, n) => {   // n×n×4 ab (i0, j0) aus einem breit×…-Feld; außerhalb die Randpunkte
  const hoch = daten.length / 4 / breit, aus = new Uint8Array(n * n * 4);
  for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) {
    const q = (Math.max(0, Math.min(hoch - 1, j0 + j)) * breit + Math.max(0, Math.min(breit - 1, i0 + i))) * 4, z = (j * n + i) * 4;
    for (let c = 0; c < 4; c++) aus[z + c] = daten[q + c];
  }
  return aus;
};
// Wege- und Flächenkarte der Kachel t = { x0, z0, ka } mit n Bildpunkten Wegekarte je Seite, jeweils mit schmalem Rand für die Bildfilterung.
// boden: Bytes der ganzen Welt (1 Zelle = 1 m). → { wege: { daten, fenster }, flaechen: { daten, fenster } }; Punkt für Punkt wie die Karten am Stück
export function bodenKachel({ strassen, boden, halb, t, n = 512, sigma = 1.4 }) {
  const Rm = rahmenVon(halb);
  const px = t.ka / n, b = Math.ceil((UMFELD + 1) / px), gross = { x0: t.x0 - b * px, z0: t.z0 - b * px, px, n: n + 2 * b };
  const wege = wegeKarte(strassen ?? {}, halb, gross.n, gross);
  const gn = Math.round(Math.sqrt(boden.length)), zelle = Rm.g / gn, kn = Math.round(t.ka / zelle);
  const ti = Math.round((t.x0 - Rm.xw) / zelle), tj = Math.round((t.z0 - Rm.zn) / zelle), um = Math.round(UMFELD / zelle);
  const i0 = Math.max(0, ti - um), i1 = Math.min(gn, ti + kn + um), j0 = Math.max(0, tj - um), j1 = Math.min(gn, tj + kn + um), nx = i1 - i0, nz = j1 - j0;
  const stueck = new Uint8Array(nx * nz); for (let j = 0; j < nz; j++) stueck.set(boden.subarray((j0 + j) * gn + i0, (j0 + j) * gn + i1), j * nx);
  for (const f of strassen?.inseln ?? []) {
    const q = []; for (let i = 0; i + 1 < f.length; i += 2) q.push([f[i], f[i + 1]]);
    for (let j = 0; j < nz; j++) for (let i = 0; i < nx; i++) {
      const x = Rm.xw + (i0 + i + 0.5) * zelle, z = Rm.zn + (j0 + j + 0.5) * zelle; let drin = false;
      for (let a = 0, b2 = q.length - 1; a < q.length; b2 = a++) if ((q[a][1] > z) !== (q[b2][1] > z) && x < (q[b2][0] - q[a][0]) * (z - q[a][1]) / (q[b2][1] - q[a][1]) + q[a][0]) drin = !drin;
      if (drin) stueck[j * nx + i] = FEST + art('gras');
    }
  }
  const fl = flaechenAus(stueck, nx, nz, (i, j, kanal) => abstandBei(wege, Rm, Rm.xw + (i0 + i + 0.5) * zelle, Rm.zn + (j0 + j + 0.5) * zelle, kanal, gross.n, gross), sigma);
  const rand = 2;
  return {
    wege: { daten: ausschnitt(wege, gross.n, b - 1, b - 1, n + 2), fenster: { x0: t.x0 - px, z0: t.z0 - px, px, n: n + 2 } },
    flaechen: { daten: ausschnitt(fl, nx, ti - rand - i0, tj - rand - j0, kn + 2 * rand), fenster: { x0: t.x0 - rand * zelle, z0: t.z0 - rand * zelle, px: zelle, n: kn + 2 * rand } },
  };
}

// Kachelbares Wertrauschen (n×n×4, je Kanal ein anderes Gitter) gegen sichtbare Wiederholung und für unregelmäßige Übergänge
export function rauschKarte(n = 256) {
  const aus = new Uint8Array(n * n * 4); let saat = 4711; const zufall = () => (saat = (saat * 1103515245 + 12345) % 2147483648) / 2147483648;
  [8, 16, 24, 48].forEach((g, c) => {
    const a = Float32Array.from({ length: g * g }, zufall), b = Float32Array.from({ length: 4 * g * g }, zufall);   // zwei Oktaven
    const wert = (f, m, x, y) => { const i = Math.floor(x), j = Math.floor(y), u = x - i, v = y - j, s = u * u * (3 - 2 * u), t = v * v * (3 - 2 * v), w = (p, q) => f[((j + q) % m) * m + (i + p) % m];
      return (w(0, 0) * (1 - s) + w(1, 0) * s) * (1 - t) + (w(0, 1) * (1 - s) + w(1, 1) * s) * t; };
    for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) aus[(y * n + x) * 4 + c] = Math.round(255 * Math.max(0, Math.min(1, 0.5 + (wert(a, g, x / n * g, y / n * g) * 0.7 + wert(b, 2 * g, x / n * 2 * g, y / n * 2 * g) * 0.3 - 0.5) * 1.35)));
  });
  return aus;
}

// Fahrbahnmarkierungen als Vierecke [[x, z] × 4]: unterbrochene Mittellinie (nicht in Einmündungen und an Zebrastreifen) und Zebrastreifen
export function markierungen({ strassen: roh = [], zebra = [] }, grenze = Infinity) {   // grenze: halbe Weltbreite oder Rahmen (außerhalb gibt es kein Gelände)
  const Rm = grenze === Infinity ? null : rahmenVon(grenze);
  const aus = [], fahr = roh.map(glatt).filter(istFahrbahn);
  const viereck = (x, z, ux, uz, lang, breit) => { const a = lang / 2, b = breit / 2, nx = -uz, nz = ux;
    return [[x - ux * a - nx * b, z - uz * a - nz * b], [x + ux * a - nx * b, z + uz * a - nz * b], [x + ux * a + nx * b, z + uz * a + nz * b], [x - ux * a + nx * b, z - uz * a + nz * b]]; };
  const kaesten = new Map(fahr.map(s => { let a = Infinity, b = Infinity, c = -Infinity, d = -Infinity; for (let i = 0; i + 1 < s.p.length; i += 2) { a = Math.min(a, s.p[i]); c = Math.max(c, s.p[i]); b = Math.min(b, s.p[i + 1]); d = Math.max(d, s.p[i + 1]); } const r = s.b / 2 + 1.2; return [s, [a - r, b - r, c + r, d + r]]; }));
  const kreuzt = (selbst, x, z, ux, uz) => fahr.some(s => {
    if (s === selbst) return false;
    const k = kaesten.get(s); if (x < k[0] || z < k[1] || x > k[2] || z > k[3]) return false;   // weit weg (die Suche bleibt auf großen Karten schnell)
    const p = s.p;
    for (let i = 0; i + 3 < p.length; i += 2) {
      const dx = p[i + 2] - p[i], dz = p[i + 3] - p[i + 1], l = Math.hypot(dx, dz);
      if (!l || Math.abs((dx * ux + dz * uz) / l) > 0.87) continue;   // Fortsetzung derselben Straße (fast gleiche Richtung) unterbricht nicht
      if (streckeAbstand(x, z, p[i], p[i + 1], p[i + 2], p[i + 3]) < s.b / 2 + 1.2) return true;
    }
    return false;
  });
  for (const s of fahr) {
    if (!(MITTE_ARTEN.has(s.t) || (s.t === 'residential' && s.b >= MITTE_AB_BREITE))) continue;
    const p = s.p; let weg = 0;   // Weg seit Beginn der Linie: Striche laufen über die Knicke hinweg
    for (let i = 0; i + 3 < p.length; i += 2) {
      const dx = p[i + 2] - p[i], dz = p[i + 3] - p[i + 1], l = Math.hypot(dx, dz); if (!l) continue;
      const ux = dx / l, uz = dz / l, takt = STRICH + LUECKE;
      for (let a = 0; a < l - 1e-6;) {
        const rest = (weg + a) % takt, voll = rest < STRICH - 1e-6, b = Math.min(l, a + Math.min(0.75, (voll ? STRICH : takt) - rest));
        if (voll && b - a > 0.02) {
          const m = (a + b) / 2, x = p[i] + ux * m, z = p[i + 1] + uz * m;
          if ((!Rm || (x > Rm.xw + 1 && x < Rm.xe - 1 && z > Rm.zn + 1 && z < Rm.zs - 1)) && !kreuzt(s, x, z, ux, uz) && !zebra.some(q => Math.hypot(q[0] - x, q[1] - z) < 4)) aus.push(viereck(x, z, ux, uz, b - a, MITTE_BREIT));
        }
        a = b > a + 1e-6 ? b : a + 0.01;
      }
      weg += l;
    }
  }
  // 0.99.43 Randlinien (Zeichen 295, durchgezogen) an Bundes-, Staats- und Kreisstraßen ab RAND_AB_BREITE m: RAND_EIN m innen vom Fahrbahnrand, offen an Einmündungen und Zebrastreifen
  for (const s of fahr) {
    if (!MITTE_ARTEN.has(s.t) || s.b < RAND_AB_BREITE) continue;
    const p = s.p, ab = s.b / 2 - RAND_EIN;
    for (let i = 0; i + 3 < p.length; i += 2) {
      const dx = p[i + 2] - p[i], dz = p[i + 3] - p[i + 1], l = Math.hypot(dx, dz); if (!l) continue;
      const ux = dx / l, uz = dz / l, n = Math.max(1, Math.ceil(l / 0.75)), st = l / n;
      for (let k = 0; k < n; k++) for (const v of [1, -1]) {
        const m = (k + 0.5) * st, x = p[i] + ux * m - uz * v * ab, z = p[i + 1] + uz * m + ux * v * ab;
        if ((!Rm || (x > Rm.xw + 1 && x < Rm.xe - 1 && z > Rm.zn + 1 && z < Rm.zs - 1)) && !kreuzt(s, x, z, ux, uz) && !zebra.some(q => Math.hypot(q[0] - x, q[1] - z) < 3.5)) aus.push(viereck(x, z, ux, uz, st + 0.02, RAND_BREIT));
      }
    }
  }
  // Zebrastreifen: [x, z, Fahrtrichtung ux, uz, Länge quer über die Fahrbahn]; Balken 3 m lang, 0,5 m breit, je Meter einer (wie im 2D-Spiel)
  for (const [x, z, ux, uz, quer] of zebra) for (let v = -quer / 2 + 0.5; v <= quer / 2 - 0.25 + 1e-6; v += 1)
    for (const t of [-0.75, 0.75]) aus.push(viereck(x - uz * v + ux * t, z + ux * v + uz * t, ux, uz, 1.5, 0.5));
  return aus;
}

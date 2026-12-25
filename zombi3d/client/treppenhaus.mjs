// 25.12.2026 LVL3 Kertsch, Gregor: „warum haben die großen Häuser kein Treppenhaus? mit Wohnungstüren“ – das Treppenhaus der Hochhäuser (Grundriss gemeinsam/wohnblock.mjs) sichtbar:
// zweite Treppe mit Geländer, Podest unterm Dach, Schacht, Ölsockel, Briefkästen, Klingeln und Nummern an den Wohnungen, Aufzug außer Betrieb.
// Nur Geometrie, alles aus dem Hausplan gerechnet: treppenhausTeile(plan) → [[Name, BufferGeometry, Material-Schlüssel]]; client/innenhaus.mjs fügt sie wie die Wände ein.
import * as THREE from 'three';
import { Puffer, treppeGeometrie } from './innengeometrie.mjs';
import { BLOCK, blockRahmen } from '../gemeinsam/wohnblock.mjs';
import { GESCHOSS_H, RAUM_HOEHE, TREPPE_B, TREPPE_WAND } from '../gemeinsam/innenplan.mjs';
import { hashText } from '../gemeinsam/zufall.mjs';

const UL = BLOCK.l + 0.06, UR = BLOCK.r - 0.06, TV = 0.31, KAB = TREPPE_WAND;   // Innenseiten der Wände (u links/rechts, t vorn), KAB: Wand um die untere Treppe
export const SCHACHT_H = 2 * GESCHOSS_H + 2.55;   // m über dem Hausboden: Decke über dem Podest
const SOCKEL = [[0.13, 0.25, 0.2], [0.12, 0.2, 0.3], [0.3, 0.19, 0.1], [0.24, 0.27, 0.2]], BLECH = [0.3, 0.33, 0.34], STAHL = [0.17, 0.2, 0.19], GRAU = [0.42, 0.42, 0.4], HOLZ = [0.2, 0.07, 0.04], WEISS = [0.86, 0.86, 0.82], SCHWARZ = [0.012, 0.012, 0.012];
// Loch der Decke über dem Obergeschoss: der ganze Schacht
export function schachtLoch(plan) { const R = blockRahmen(plan), t = (TV + BLOCK.bis) / 2, [x, z] = R.p((UL + UR) / 2, t); return { x, z, ux: R.ri[0], uz: R.ri[1], L: BLOCK.bis - TV - 0.08, B: UR - UL - 0.08 }; }   // etwas kleiner: die Decke reicht bis unter die Schachtwände

// Bild-Atlas 4 × 4: Nummern 1–8, große Ziffern 1/2, Schilder
const FELD = { schild: 12, ziffer: 8 };
let atlas = null;
export function tafelTextur() {
  if (atlas) return atlas;
  const c = document.createElement('canvas'); c.width = c.height = 512; const g = c.getContext('2d'); g.textAlign = 'center'; g.textBaseline = 'middle';
  for (let i = 0; i < 8; i++) { const x = (i % 4) * 128, y = (i >> 2) * 128; g.fillStyle = '#e9e4d2'; g.fillRect(x, y, 128, 128); g.strokeStyle = '#6b6250'; g.lineWidth = 6; g.strokeRect(x + 7, y + 7, 114, 114); g.fillStyle = '#23272b'; g.font = 'bold 84px sans-serif'; g.fillText(String(i + 1), x + 64, y + 69); }
  for (let i = 0; i < 2; i++) { g.fillStyle = '#dcdacd'; g.fillRect(i * 128, 256, 128, 128); g.fillStyle = '#7a1c14'; g.font = 'bold 128px sans-serif'; g.fillText(String(i + 1), i * 128 + 64, 2 * 128 + 70); }
  const schild = (x, y, grund, farbe, zeilen, gr) => { g.fillStyle = grund; g.fillRect(x, y, 256, 128); g.fillStyle = farbe; g.font = `bold ${gr}px sans-serif`; zeilen.forEach((z, i) => g.fillText(z, x + 128, y + 64 + (i - (zeilen.length - 1) / 2) * gr * 1.1)); };
  schild(0, 384, '#efece2', '#9c1710', ['ЛИФТ', 'НЕ РАБОТАЕТ'], 34);
  atlas = new THREE.CanvasTexture(c); atlas.colorSpace = THREE.SRGBColorSpace; atlas.anisotropy = 4; return atlas;
}

export function treppenhausTeile(plan) {
  const R = blockRahmen(plan), y0 = plan.yf, y1 = y0 + GESCHOSS_H, y2 = y1 + GESCHOSS_H, yS = y0 + SCHACHT_H, zufall = hashText(plan.id + '#th'), oel = SOCKEL[zufall % SOCKEL.length];
  const W = (u, t, y) => { const [x, z] = R.p(u, t); return [x, y, z]; }, richt = (du, dt) => [R.q[0] * du + R.ri[0] * dt, 0, R.q[1] * du + R.ri[1] * dt];
  const putz = new Puffer(), glatt = new Puffer(), tafel = new Puffer(), glas = new Puffer();
  // Viereck a b c d (Rundum-Reihenfolge) mit gewünschter Normale; uv in Metern
  const quad = (P, a, b, c, d, n, ton, uv = null) => {
    P.f = () => ton; const e = [b[0] - a[0], b[1] - a[1], b[2] - a[2]], f = [d[0] - a[0], d[1] - a[1], d[2] - a[2]], k = [e[1] * f[2] - e[2] * f[1], e[2] * f[0] - e[0] * f[2], e[0] * f[1] - e[1] * f[0]];
    const l = Math.hypot(...e) * 0.5, h = Math.hypot(...f) * 0.5, U = uv ?? [[0, a[1] * 0.5], [l, b[1] * 0.5], [l, b[1] * 0.5 + h], [0, a[1] * 0.5 + h]];
    if (k[0] * n[0] + k[1] * n[1] + k[2] * n[2] >= 0) P.quad(a, b, c, d, n, ...U); else P.quad(a, d, c, b, n, U[0], U[3], U[2], U[1]);
  };
  // Wandfläche zwischen (u, t) A und B, je Ende eigene Höhen; n = [du, dt]
  const wand = (P, A, B, ya0, ya1, yb0, yb1, n, ton, uv) => quad(P, W(...A, ya0), W(...B, yb0), W(...B, yb1), W(...A, ya1), richt(...n), ton, uv);
  // Kasten [u0, u1] × [t0, t1] × [y0, y1]
  const kasten = (u0, u1, t0, t1, a, b, ton, P = glatt) => {
    for (const [A, B, n] of [[[u0, t0], [u1, t0], [0, -1]], [[u0, t1], [u1, t1], [0, 1]], [[u0, t0], [u0, t1], [-1, 0]], [[u1, t0], [u1, t1], [1, 0]]]) wand(P, A, B, a, b, a, b, n, ton);
    quad(P, W(u0, t0, b), W(u1, t0, b), W(u1, t1, b), W(u0, t1, b), [0, 1, 0], ton); quad(P, W(u0, t0, a), W(u1, t0, a), W(u1, t1, a), W(u0, t1, a), [0, -1, 0], ton);
  };
  // Stab von A nach B ([u, t, y]), Querschnitt b × h: Handläufe
  const stab = (A, B, b, h, ton) => {
    const du = B[0] - A[0], dt = B[1] - A[1], l = Math.hypot(du, dt) || 1, qu = -dt / l * b / 2, qt = du / l * b / 2, e = (p, s, o) => W(p[0] + qu * s, p[1] + qt * s, p[2] + o * h / 2);
    for (const s of [1, -1]) quad(glatt, e(A, s, -1), e(B, s, -1), e(B, s, 1), e(A, s, 1), richt(-dt / l * s, du / l * s), ton);
    for (const o of [1, -1]) quad(glatt, e(A, -1, o), e(B, -1, o), e(B, 1, o), e(A, 1, o), [0, o, 0], ton);
  };
  const bild = (feld, b2, A, B, a, b, n, breit = 1) => { const u = (feld % 4) / 4, v = 1 - Math.floor(feld / 4) / 4, U = breit / 4; wand(tafel, A, B, a, b, a, b, n, [1, 1, 1], [[u, v - 0.25], [u + U, v - 0.25], [u + U, v], [u, v]]); };

  // ---- zweite Treppe (massiv), Podest, Schacht
  const T2 = plan.og.treppe2, uA = BLOCK.t2 - TREPPE_B / 2, uE = BLOCK.t2 + TREPPE_B / 2, N = 12, stufe = i => y1 + (i + 0.6) * GESCHOSS_H / N, tS = i => BLOCK.bis - (BLOCK.bis - BLOCK.ab) * i / N;
  for (let i = 0; i < N; i++) wand(glatt, [uE, tS(i)], [uE, tS(i + 1)], y1, stufe(i), y1, stufe(i), [1, 0], GRAU);
  wand(putz, [UL, BLOCK.ab], [uE, BLOCK.ab], y1, y2 - 0.2, y1, y2 - 0.2, [0, -1], WEISS); if (uA > UL) for (let i = 0; i < N; i++) quad(glatt, W(UL, tS(i), stufe(i)), W(uA, tS(i), stufe(i)), W(uA, tS(i + 1), stufe(i)), W(UL, tS(i + 1), stufe(i)), [0, 1, 0], GRAU);   // Spalt an der Wand
  kasten(UL, UR, TV, BLOCK.ab, y2 - 0.2, y2, GRAU);
  const u0 = y1 + RAUM_HOEHE;
  for (const [A, B, n] of [[[UL, TV], [UL, BLOCK.bis], [1, 0]], [[UR, TV], [UR, BLOCK.bis], [-1, 0]], [[UL, TV], [UR, TV], [0, 1]], [[UL, BLOCK.bis], [UR, BLOCK.bis], [0, -1]]]) wand(putz, A, B, u0, yS, u0, yS, n, WEISS);
  quad(putz, W(UL, TV, yS), W(UR, TV, yS), W(UR, BLOCK.bis, yS), W(UL, BLOCK.bis, yS), [0, -1, 0], WEISS);

  // ---- Ölsockel 1,5 m mit Strich, an Türen ausgespart
  const S = 1.5, sockel = (A, B, n, a, b = a, h = S) => { wand(glatt, A, B, a, a + h, b, b + h, n, oel); wand(glatt, [A[0] + n[0] * 0.002, A[1] + n[1] * 0.002], [B[0] + n[0] * 0.002, B[1] + n[1] * 0.002], a + h, a + h + 0.025, b + h, b + h + 0.025, n, [oel[0] * 0.35, oel[1] * 0.35, oel[2] * 0.35]); };
  const tueren = [plan, plan.og].map(g => g.tueren.filter(d => d.whg).map(d => { const [u, t] = R.zu(d.x, d.z); return { d, u, t, hinten: Math.abs(t - BLOCK.absatz) < 0.25 && u > UL + 0.3 && u < UR - 0.3, links: u < 0 }; }));
  // Ende des Absatzes: vor der Wohnung geradeaus, in flachen Häusern ohne sie erst an der Außenwand (dort sind auch die Seitentüren weiter hinten)
  const ende = [plan, plan.og].map((g, i) => (tueren[i].some(q => q.hinten) ? BLOCK.absatz - 0.06 : Math.max(BLOCK.absatz, ...g.waende.map(w => [R.zu(...w.a), R.zu(...w.b)]).filter(([a, b]) => Math.abs(a[0] - UL) < 0.12 && Math.abs(b[0] - UL) < 0.12).map(([a, b]) => Math.max(a[1], b[1]))) - 0.12));
  const frei = (von, bis, l) => { const aus = []; let a = von; for (const m of l.sort((p, q) => p - q)) { if (m - 0.59 > a + 0.02) aus.push([a, m - 0.59]); a = Math.max(a, m + 0.59); } if (bis > a + 0.02) aus.push([a, bis]); return aus; };
  const d = 0.006;
  [y0, y1].forEach((y, g) => {
    const l = tueren[g], hinten = l.some(q => q.hinten);
    for (const [q, u, n] of [[-1, UL + d, [1, 0]], [1, UR - d, [-1, 0]]]) {
      const auf = l.filter(e => !e.hinten && e.links === q < 0).map(e => e.t); for (const [a, b] of frei(g ? BLOCK.bis : q > 0 ? BLOCK.bis + KAB : TV, ende[g], auf)) sockel([u, a], [u, b], n, y); if (!g && q > 0) sockel([u, TV], [u, BLOCK.ab], n, y);   // rechts steht im Erdgeschoss die untere Treppe
    }
    if (hinten) for (const [a, b] of frei(UL, 1.27, l.filter(e => e.hinten).map(e => e.u))) sockel([a, BLOCK.absatz - 0.06 - d], [b, BLOCK.absatz - 0.06 - d], [0, -1], y);
  });
  const uK = BLOCK.t1 - TREPPE_B / 2 - KAB, tK = BLOCK.bis + KAB; sockel([uK - d, BLOCK.ab], [uK - d, tK], [-1, 0], y0); sockel([uK, tK + d], [UR, tK + d], [0, 1], y0);
  sockel([UL + d, BLOCK.bis], [UL + d, BLOCK.ab], [1, 0], y1 - 0.4, y2 - 0.4, S + 0.4); sockel([UR - d, BLOCK.bis], [UR - d, TV], [-1, 0], y1, y1); sockel([UL, TV + d], [UR, TV + d], [0, 1], y1, y1, 0.8); for (const u of [UL + d, UR - d]) sockel([u, TV], [u, BLOCK.ab], [u < 0 ? 1 : -1, 0], y2); sockel([UL, TV + d], [UR, TV + d], [0, 1], y2, y2, 0.95);

  // ---- Geländer: schräg an der zweiten Treppe, dann um die Podestkante
  const uG = (BLOCK.t1 + BLOCK.t2) / 2 - 0.03, hoch = t => y1 + (BLOCK.bis - t) / (BLOCK.bis - BLOCK.ab) * GESCHOSS_H, tG = BLOCK.ab + 0.04, uB = Math.min(uG, uE - 0.05);
  stab([uB, BLOCK.bis - 0.05, hoch(BLOCK.bis - 0.05) + 1], [uB, tG, y2 + 1], 0.05, 0.05, HOLZ); stab([uB, tG, y2 + 1], [UR, tG, y2 + 1], 0.05, 0.05, HOLZ); stab([uB, tG, y2 + 0.08], [UR, tG, y2 + 0.08], 0.02, 0.03, STAHL);
  for (let t = BLOCK.bis - 0.05; t > tG; t -= 0.135) kasten(uB - 0.007, uB + 0.007, t - 0.007, t + 0.007, hoch(t) - 0.1, hoch(t) + 0.98, STAHL);
  kasten(uB - 0.03, uB + 0.03, BLOCK.bis - 0.08, BLOCK.bis - 0.02, y1, y1 + 1.06, STAHL); kasten(uB - 0.03, uB + 0.03, tG - 0.03, tG + 0.03, y2 - 0.25, y2 + 1.04, STAHL);   // Pfosten unten und an der Ecke
  for (let u = uB; u < UR; u += 0.135) kasten(u - 0.007, u + 0.007, tG - 0.007, tG + 0.007, y2, y2 + 0.98, STAHL);

  // ---- Briefkästen (Erdgeschoss, linke Wand), Stromkasten, Lampen
  const kaesten = 2 * Math.max(4, tueren[0].length + tueren[1].length), je = kaesten / 2, bl = [[0.1, 0.17, 0.26], [0.14, 0.2, 0.15], [0.2, 0.2, 0.2]][zufall % 3];
  kasten(UL, UL + 0.03, 0.66, 0.74 + je * 0.27, y0 + 0.98, y0 + 1.7, STAHL);
  for (let i = 0; i < kaesten; i++) {
    const t = 0.7 + (i % je) * 0.27, y = y0 + 1.02 + Math.floor(i / je) * 0.34, auf = (hashText(plan.id + 'bk' + i) % 10) < 2;
    kasten(UL + 0.03, UL + 0.17, t, t + 0.25, y, y + 0.31, bl); wand(glatt, [UL + 0.172, t + 0.04], [UL + 0.172, t + 0.21], y + 0.24, y + 0.262, y + 0.24, y + 0.262, [1, 0], SCHWARZ);
    if (auf) { wand(glatt, [UL + 0.173, t + 0.015], [UL + 0.173, t + 0.235], y + 0.015, y + 0.2, y + 0.015, y + 0.2, [1, 0], SCHWARZ); kasten(UL + 0.17, UL + 0.36, t + 0.235, t + 0.245, y + 0.015, y + 0.2, bl); }   // Klappe steht offen
    else if (i < 8) bild(i % 8, 1, [UL + 0.174, t + 0.17], [UL + 0.174, t + 0.08], y + 0.09, y + 0.18, [1, 0]);
  }
  kasten(UL, UL + 0.12, 4.2, 4.65, y0 + 1.25, y0 + 1.9, GRAU); wand(glatt, [UL + 0.122, 4.3], [UL + 0.122, 4.55], y0 + 1.6, y0 + 1.75, y0 + 1.6, y0 + 1.75, [1, 0], SCHWARZ);
  // Wandleuchten (nicht an der Decke: von oben gesehen, ohne Decke, schwebten sie)
  kasten(BLOCK.t1 - 0.14, BLOCK.t1 + 0.14, tK, tK + 0.08, y0 + 2.2, y0 + 2.32, WEISS); kasten(UR - 0.08, UR, 4.7, 4.98, y1 + 2.2, y1 + 2.32, WEISS); kasten(0.74, 1.02, TV, TV + 0.08, y2 + 2.25, y2 + 2.37, WEISS);

  // ---- Wohnungstüren: Nummer und Klingel neben der Tür; Zarge
  [y0, y1].forEach((y, g) => { for (const { d: D, u, t, hinten, links } of tueren[g]) {
    const n = hinten ? [0, -1] : links ? [1, 0] : [-1, 0], w = hinten ? BLOCK.absatz - 0.06 : links ? UL : UR, o = (s, a) => (hinten ? [u + s, w - a] : [w + n[0] * a, t + s]), seite = hinten ? 1 : -1, c = seite * 0.72, li = hinten || links ? -1 : 1;   // li: Leserichtung
    bild(Math.min(7, D.whg - 1), 1, o(c - li * 0.075, 0.012), o(c + li * 0.075, 0.012), y + 1.56, y + 1.71, n);
    const k0 = o(c - 0.028, 0.02), k1 = o(c + 0.028, 0.02); wand(glatt, k0, k1, y + 1.36, y + 1.45, y + 1.36, y + 1.45, n, [0.03, 0.03, 0.03]); const m0 = o(c - 0.011, 0.022), m1 = o(c + 0.011, 0.022); wand(glatt, m0, m1, y + 1.395, y + 1.418, y + 1.395, y + 1.418, n, [0.75, 0.72, 0.6]);
  } });
  // ---- Aufzug außer Betrieb, daneben die Nummer des Stockwerks (ohne Wohnung geradeaus gibt es keinen, die Nummer steht dann an der linken Wand)
  [y0, y1].forEach((y, g) => { if (!tueren[g].some(q => q.hinten)) { bild(FELD.ziffer + g, 1, [UL + 0.008, BLOCK.bis + 0.32], [UL + 0.008, BLOCK.bis + 0.06], y + 1.62, y + 1.95, [1, 0]); return; }
    const w = BLOCK.absatz - 0.06, m = 1.76, b = 0.42, H = 2.05, spalt = 0.03 + (hashText(plan.id + 'lift' + g) % 10) / 100;
    wand(glatt, [m - b, w - 0.008], [m + b, w - 0.008], y, y + H, y, y + H, [0, -1], SCHWARZ);
    for (const s of [-1, 1]) kasten(...(s < 0 ? [m - b, m - spalt] : [m + spalt, m + b]), w - 0.03, w - 0.01, y + 0.01, y + H, BLECH);
    for (const s of [-1, 1]) kasten(...(s < 0 ? [m - b - 0.09, m - b] : [m + b, m + b + 0.09]), w - 0.06, w, y, y + H + 0.09, STAHL); kasten(m - b, m + b, w - 0.06, w, y + H, y + H + 0.09, STAHL);
    kasten(m + b + 0.12, m + b + 0.2, w - 0.025, w, y + 1.05, y + 1.2, SCHWARZ); wand(glatt, [m + b + 0.145, w - 0.027], [m + b + 0.175, w - 0.027], y + 1.11, y + 1.14, y + 1.11, y + 1.14, [0, -1], [0.5, 0.06, 0.03]);
    bild(FELD.schild, 1, [m + 0.24, w - 0.034], [m - 0.24, w - 0.034], y + 1.42, y + 1.66, [0, -1], 2);
    bild(FELD.ziffer + g, 1, [1.12, w - 0.008], [0.86, w - 0.008], y + 1.62, y + 1.95, [0, -1]);
  });

  // ---- Glasbausteine am Podest (die Dachtür samt Schild zeichnet client/hochdach.mjs)
  const ga = 0.25, gb = 1.5, gy = y2 + 1.05, gh = 1.0; for (let i = 0; i < 6; i++) for (let j = 0; j < 5; j++) { const bu = (gb - ga) / 6, bh = gh / 5; wand(glas, [ga + i * bu + 0.008, TV + 0.012], [ga + (i + 1) * bu - 0.008, TV + 0.012], gy + j * bh + 0.008, gy + (j + 1) * bh - 0.008, gy + j * bh + 0.008, gy + (j + 1) * bh - 0.008, [0, 1], [1, 1, 1]); }
  wand(glatt, [ga - 0.04, TV + 0.008], [gb + 0.04, TV + 0.008], gy - 0.04, gy + gh + 0.04, gy - 0.04, gy + gh + 0.04, [0, 1], GRAU);
  return [['th_treppe', treppeGeometrie(T2, y1, GRAU), 'thGlatt'], ['th_putz', putz.geo(), 'weiss'], ['th_glatt', glatt.geo(), 'thGlatt'], ['th_tafel', tafel.geo(), 'thTafel'], ['th_glas', glas.geo(), 'thGlas']];
}

// Gesichtsebene der Soldatinnen (0.23.0): grau-grüne Augen, Sommersprossen, Dreck- und Blutschmierer – selbst erzeugt (Zufallspunkte, Rauschen, Pinselstriche als Linienzüge). Greta (nr12) und Romy (nr05) sind gemalt.
// Gemalt wird im Raum: je Texel der Gesichtsdreiecke die 3D-Lage (paintUV aus gewichte.mjs), daraus Gesichtskoordinaten
// (fx nach links der Figur = +X, fy nach oben, Ursprung = Mitte zwischen den Augen), unabhängig von der UV-Lage. Maße in Metern bei 1,75 m Körpergröße.
import { paintUV } from './gewichte.mjs';

const zufall = saat => () => (saat = (saat * 1664525 + 1013904223) >>> 0) / 2 ** 32;
// Werterauschen 2D (0…1), zwei Oktaven
function rauschen(saat) {
  const z = zufall(saat), G = 64, g = Float32Array.from({ length: G * G }, z), s = t => t * t * (3 - 2 * t);
  const eins = (x, y) => { const x0 = Math.floor(x), y0 = Math.floor(y), fx = s(x - x0), fy = s(y - y0), a = (i, j) => g[(((j % G) + G) % G) * G + (((i % G) + G) % G)];
    return (a(x0, y0) * (1 - fx) + a(x0 + 1, y0) * fx) * (1 - fy) + (a(x0, y0 + 1) * (1 - fx) + a(x0 + 1, y0 + 1) * fx) * fy; };
  return (x, y) => eins(x, y) * 0.65 + eins(x * 2.7 + 11, y * 2.7 + 5) * 0.35;
}
const stufe = (a, b, x) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
// Abstand Punkt – Strecke, dazu Lage entlang der Strecke (0…1)
const strecke = (px, py, ax, ay, bx, by) => { const dx = bx - ax, dy = by - ay, l = dx * dx + dy * dy || 1e-12, t = Math.min(1, Math.max(0, ((px - ax) * dx + (py - ay) * dy) / l)); return [Math.hypot(px - ax - t * dx, py - ay - t * dy), t]; };

// Einstellungen je Figur. augen: Irismitten [x, y, z] (Nr. 5: werden aus den Augennetzen gemessen); iris/pupille: Radien; haut(r, g, b): ist das Texel Haut (nicht Haar, Lippe, Braue)?
// sommer: Bereiche [x0, y0, x1, y1] in Gesichtskoordinaten + Anzahl + Radius; dreck: Flecken { x, y, rx, ry, a }; blut: Striche { p: [[x, y] …], b: Breite, a } und Tropfen
export const GESICHT = {
  nr12: {
    augen: [[-0.0315, 1.6155, 0.085], [0.0305, 1.6145, 0.085]], iris: 0.0062, tiefe: 0.07, breit: 0.085, hoch: [-0.115, 0.03], saat: 1203,
    haut: (r, g, b) => r > 95 && g / r > 0.6 && g / r < 0.87 && b / r > 0.45 && r - b > 18,
    irisFarbe: [116, 128, 104], irisTest: (r, g, b) => !(r > 150 && g / r < 0.86 && r - b > 30),
    sommer: { bereiche: [[-0.052, -0.047, -0.008, -0.012], [0.008, -0.047, 0.05, -0.012], [-0.012, -0.04, 0.012, -0.008]], n: 170, r: [0.0006, 0.0013], a: [0.35, 0.65], farbe: [128, 78, 50] },
    dreck: [{ x: -0.04, y: -0.055, rx: 0.022, ry: 0.016, a: 0.5 }, { x: 0.012, y: -0.088, rx: 0.02, ry: 0.012, a: 0.45 }, { x: 0.03, y: -0.02, rx: 0.014, ry: 0.01, a: 0.3 }, { x: -0.015, y: 0.012, rx: 0.02, ry: 0.008, a: 0.35 }],
    blut: [{ p: [[-0.05, -0.022], [-0.038, -0.03], [-0.024, -0.034], [-0.012, -0.033]], b: 0.0028, a: 0.82 }, { p: [[-0.046, -0.03], [-0.03, -0.039], [-0.018, -0.04]], b: 0.0014, a: 0.6 }, { p: [[0.004, -0.075], [0.01, -0.082], [0.012, -0.092]], b: 0.0018, a: 0.75 }],
    tropfen: [[-0.02, -0.046, 0.0016], [-0.014, -0.05, 0.001], [0.016, -0.097, 0.0012], [-0.043, -0.04, 0.0011]],
  },
  nr05: {
    iris: 0.019, tiefe: 0.09, breit: 0.1, hoch: [-0.12, 0.05], saat: 507,
    haut: (r, g, b) => r > 175 && g > 140 && g / r > 0.78 && b / r > 0.7,
    irisFarbe: [118, 138, 104], irisTest: (r, g, b) => b > r + 8 || (r < 110 && g < 120 && b < 130), augenNetz: true,
    sommer: { bereiche: [[-0.085, -0.062, -0.012, -0.034], [0.012, -0.062, 0.085, -0.034], [-0.014, -0.058, 0.014, -0.03]], n: 44, r: [0.0022, 0.0032], a: [0.5, 0.75], farbe: [170, 104, 76] },
    dreck: [{ x: -0.06, y: -0.07, rx: 0.028, ry: 0.016, a: 0.5 }, { x: 0.035, y: -0.095, rx: 0.026, ry: 0.014, a: 0.45 }, { x: 0.07, y: -0.045, rx: 0.016, ry: 0.012, a: 0.35 }],
    blut: [{ p: [[0.085, -0.04], [0.068, -0.05], [0.05, -0.056], [0.034, -0.055]], b: 0.0042, a: 0.85 }, { p: [[0.08, -0.05], [0.06, -0.061], [0.045, -0.063]], b: 0.002, a: 0.6 }, { p: [[-0.02, -0.088], [-0.026, -0.098], [-0.027, -0.11]], b: 0.0026, a: 0.75 }],
    tropfen: [[0.04, -0.07, 0.0024], [0.03, -0.074, 0.0015], [-0.03, -0.116, 0.0018], [0.062, -0.068, 0.0016]],
  },
};

// pixels: RGBA (Zeile 0 oben), groesse: Kantenlänge, netz: { P, U, I } (Lage in Metern bei 1,75 m, Blick +Z), cfg: Eintrag aus GESICHT (+ augen)
export function gesichtMalen(pixels, groesse, netz, cfg) {
  if (!cfg?.augen || cfg.augen.length < 2) return 0;
  const [A, B] = cfg.augen, M = [(A[0] + B[0]) / 2, (A[1] + B[1]) / 2, (A[2] + B[2]) / 2], z = zufall(cfg.saat), N1 = rauschen(cfg.saat + 1), N2 = rauschen(cfg.saat + 2);
  // Sommersprossen: Zufallspunkte in den Bereichen, in ein Raster gelegt
  const ZELLE = 0.004, sommer = new Map(), S = cfg.sommer;
  for (let i = 0; i < S.n; i++) { const b = S.bereiche[Math.floor(z() * S.bereiche.length)], x = b[0] + z() * (b[2] - b[0]), y = b[1] + z() * (b[3] - b[1]), r = S.r[0] + z() * z() * (S.r[1] - S.r[0]), a = S.a[0] + z() * (S.a[1] - S.a[0]);
    const k = Math.floor(x / ZELLE) + ',' + Math.floor(y / ZELLE); (sommer.get(k) ?? sommer.set(k, []).get(k)).push([x, y, r, a]); }
  // nur Dreiecke im Gesichtsfeld (vorn am Kopf)
  const { P, U, I } = netz, idx = [];
  for (let t = 0; t < I.length; t += 3) { const x = (P[I[t] * 3] + P[I[t + 1] * 3] + P[I[t + 2] * 3]) / 3 - M[0], y = (P[I[t] * 3 + 1] + P[I[t + 1] * 3 + 1] + P[I[t + 2] * 3 + 1]) / 3 - M[1], zz = (P[I[t] * 3 + 2] + P[I[t + 1] * 3 + 2] + P[I[t + 2] * 3 + 2]) / 3 - M[2];
    if (Math.abs(x) < cfg.breit + 0.02 && y > cfg.hoch[0] - 0.02 && y < cfg.hoch[1] + 0.02 && zz > -cfg.tiefe) idx.push(I[t], I[t + 1], I[t + 2]); }
  const mische = (o, f, a) => { o[0] += (f[0] - o[0]) * a; o[1] += (f[1] - o[1]) * a; o[2] += (f[2] - o[2]) * a; };
  const DRECK = [62, 52, 40], BLUT = [112, 12, 10], BLUT_D = [70, 6, 6];
  return paintUV({ pixels, width: groesse, height: groesse, pos: P, uv: U, idx: Uint32Array.from(idx), shade: (x, y, zz, r, g, b, o) => {
    const fx = x - M[0], fy = y - M[1]; let neu = false;
    // Augen: Iris grau-grün (Helligkeit und Zeichnung der Vorlage bleiben, nur der Farbton wechselt)
    for (const E of cfg.augen) { const d = Math.hypot(x - E[0], y - E[1]); if (d < cfg.iris && Math.abs(zz - E[2]) < 0.03 && cfg.irisTest(r, g, b)) {
      const hell = (0.3 * r + 0.59 * g + 0.11 * b) / 255, f = cfg.irisFarbe, k = Math.min(1.9, hell / 0.42), rand = 1 - stufe(cfg.iris * 0.82, cfg.iris, d);
      mische(o, [f[0] * k, f[1] * k, f[2] * k], 0.88 * rand); return true; } }
    if (Math.abs(fx) > cfg.breit || fy < cfg.hoch[0] || fy > cfg.hoch[1] || !cfg.haut(r, g, b)) return false;
    if (cfg.augen.some(E => Math.hypot(x - E[0], (y - E[1]) * 1.5) < cfg.iris * 1.5)) return false;   // Auge samt Lidrand bleibt frei
    // Dreck: verwischte Flecken mit weicher Rauschkante
    let dreck = 0; for (const d of cfg.dreck) { const q = ((fx - d.x) / d.rx) ** 2 + ((fy - d.y) / d.ry) ** 2; if (q < 2.2) dreck = Math.max(dreck, d.a * stufe(0.3, 0.75, N1(fx * 150, fy * 150) * (1.3 - q * 0.55))); }
    if (dreck > 0.01) { mische(o, DRECK, dreck); neu = true; }
    // Sommersprossen
    const cx = Math.floor(fx / ZELLE), cy = Math.floor(fy / ZELLE);
    for (let j = -1; j <= 1; j++) for (let i = -1; i <= 1; i++) for (const s of sommer.get((cx + i) + ',' + (cy + j)) ?? []) { const d = Math.hypot(fx - s[0], fy - s[1]); if (d < s[2] * 1.5) { mische(o, S.farbe, s[3] * (1 - stufe(s[2] * 0.5, s[2] * 1.5, d))); neu = true; } }
    // Blut: Pinselstriche (Linienzüge, zu den Enden schmaler, Rand vom Rauschen ausgefranst) und Tropfen
    let blut = 0, kern = 0;
    for (const s of cfg.blut) for (let i = 0; i + 1 < s.p.length; i++) { const [d, t] = strecke(fx, fy, s.p[i][0], s.p[i][1], s.p[i + 1][0], s.p[i + 1][1]), lage = (i + t) / (s.p.length - 1), br = s.b * (0.45 + 0.75 * Math.sin(Math.PI * Math.min(1, lage * 1.15))) * (0.6 + 0.8 * N2(fx * 500, fy * 500));
      if (d < br) { const a = s.a * (1 - stufe(br * 0.55, br, d)) * (0.55 + 0.45 * stufe(0.25, 0.5, N1(fx * 700 + 3, fy * 700))); if (a > blut) { blut = a; kern = 1 - d / br; } } }
    for (const [tx, ty, tr] of cfg.tropfen) { const d = Math.hypot(fx - tx, fy - ty); if (d < tr) { const a = 0.85 * (1 - stufe(tr * 0.6, tr, d)); if (a > blut) { blut = a; kern = 1 - d / tr; } } }
    if (blut > 0.01) { mische(o, kern > 0.6 ? BLUT_D : BLUT, blut); neu = true; }
    return neu;
  } });
}

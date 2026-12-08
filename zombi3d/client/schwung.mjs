// Beidhändiger Schwung mit dem Baseballschläger (0.30.1), ganz aus dem Code: Stützpunkte für die Außenansicht (client/griffhaltung.mjs) und die Ego-Ansicht
// (client/egosicht.mjs). Ausholen nach rechts hinten, Treffer vorn, Durchschwingen über die linke Seite. Reine Rechnung ohne three.js.
export const SCHWUNG_DAUER = 0.55;   // s (kürzer als die Abklingzeit des Schlägers)
export const SCHWUNG_TREFFER = 0.34;   // Anteil, bei dem der Schläger vorn ist: nach 0,19 s – der Server zählt den Treffer beim Schlagbefehl, der Client sieht ihn eine Netzlaufzeit später

// Je Zeile: [Anteil, Ort des Griffs (m), Richtung zum dicken Ende, Fingerrichtung der Hände, Drehung des Oberkörpers in Grad (+ = nach links)]
// Außen: [rechts, oben, vorn] ab der Mitte zwischen den Schultern, für 0,5 m Armlänge
export const SCHWUNG_AUSSEN = [
  [0, [0.12, -0.2, 0.28], [0.3, 0.9, 0.1], [0, 0, 1], 0],
  [0.19, [0.2, -0.06, 0.14], [0.45, 0.65, -0.6], [-0.2, -0.2, 1], -34],
  [0.27, [0.18, -0.18, 0.32], [0.95, 0.15, 0.1], [-0.3, 0, 1], -22],
  [SCHWUNG_TREFFER, [0.03, -0.22, 0.42], [0.1, -0.05, 1], [-1, 0, 0.1], 2],
  [0.45, [-0.13, -0.18, 0.37], [-0.9, 0, 0.45], [-0.45, 0, -0.9], 24],
  [0.62, [-0.2, -0.07, 0.24], [-0.85, 0.3, -0.45], [0.35, 0, -0.95], 38],
  [0.8, [-0.18, -0.02, 0.2], [-0.5, 0.65, -0.55], [0.4, -0.2, -0.9], 30],
  [1, [-0.08, -0.16, 0.26], [-0.2, 0.9, -0.3], [0.2, 0, -1], 0],
];
// Ego: Kamerakoordinaten [rechts, oben, hinten]
export const SCHWUNG_EGO = [
  [0, [0.24, -0.34, -0.45], [0.2, 0.9, -0.35], [0, 0, -1], 0],
  [0.19, [0.26, -0.2, -0.46], [0.7, 0.7, -0.05], [0, -0.2, -1], 0],
  [0.27, [0.22, -0.22, -0.55], [0.85, 0.2, -0.5], [-0.4, 0.1, -0.9], 0],
  [SCHWUNG_TREFFER, [0.07, -0.21, -0.55], [-0.25, 0.15, -1], [-1, 0, 0.2], 0],
  [0.45, [-0.1, -0.21, -0.54], [-0.9, 0.12, -0.45], [-0.45, 0, 0.9], 0],
  [0.62, [-0.2, -0.2, -0.48], [-0.95, 0.3, 0], [0, 0, 1], 0],
  [0.8, [-0.2, -0.24, -0.46], [-0.7, 0.65, -0.1], [0.3, -0.2, 1], 0],
  [1, [-0.1, -0.34, -0.45], [-0.2, 0.9, -0.35], [0, 0, 1], 0],
];

const weich = (a, b, x) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
// Gewicht gegenüber der gewohnten Haltung: schnell hinein, gegen Ende weich zurück
export const schwungGewicht = p => (p <= 0 || p >= 1 ? 0 : weich(0, 0.13, p) * (1 - weich(0.72, 1, p)));

// Lage bei Anteil p (0..1), weich durch die Stützpunkte (Catmull-Rom) → { ort, richtung (Länge 1), finger, dreh (rad), w }
export function schwungLage(punkte, p) {
  p = Math.min(1, Math.max(0, p));
  let i = 0; while (i < punkte.length - 2 && p > punkte[i + 1][0]) i++;
  const a = punkte[Math.max(0, i - 1)], b = punkte[i], c = punkte[i + 1], d = punkte[Math.min(punkte.length - 1, i + 2)], t = (p - b[0]) / (c[0] - b[0]);
  const cr = (p0, p1, p2, p3) => 0.5 * (2 * p1 + (p2 - p0) * t + (2 * p0 - 5 * p1 + 4 * p2 - p3) * t * t + (3 * p1 - p0 - 3 * p2 + p3) * t * t * t);
  const v = k => b[k].map((_, j) => cr(a[k][j], b[k][j], c[k][j], d[k][j]));
  const r = v(2), l = Math.hypot(...r) || 1;
  return { ort: v(1), richtung: r.map(x => x / l), finger: v(3), dreh: cr(a[4], b[4], c[4], d[4]) * Math.PI / 180, w: schwungGewicht(p) };
}

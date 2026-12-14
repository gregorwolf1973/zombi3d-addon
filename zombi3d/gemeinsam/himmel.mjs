// Himmel (0.30.1), reine Rechnung ohne three.js (client/himmel.mjs zeichnet): Sichtbarkeit von Sonne und Wolken zur Tageszeit und das Wolkenbild.
const ZELLEN = 6;
const klemme = (x, a = 0, b = 1) => Math.min(b, Math.max(a, x));
export const weich = (a, b, x) => { const t = klemme((x - a) / (b - a)); return t * t * (3 - 2 * t); };
export const mix = (a, b, t) => a + (b - a) * t;

// Wie deutlich Sonne und Wolken zu sehen sind und welche Farbe die Wolken haben – reine Rechnung (l = licht() aus gemeinsam/tageszeit.mjs, Farben sRGB)
export function himmelBild(l) {
  const sonne = weich(0, 1, (0.5 - l.dunkel) * 2) * weich(-0.02, 0.05, l.hoehe);
  const warm = klemme(l.warm ?? 0), nacht = klemme(l.dunkel);
  const tag = [mix(1, 1, warm), mix(1, 0.8, warm), mix(1, 0.68, warm)];
  // 0.99.261 Gregor 14.12.: „Wolken auch nachts“ – nachts deutlich sichtbar (bis 0.99.260 fast unsichtbar), etwas heller als der Himmel (vom Mond beschienen;
  // ohne Mondlicht, z. B. hinter der Wolkendecke, kaum heller)
  const mond = klemme(l.mondSicht ?? 1) * weich(-0.02, 0.2, l.mond?.hoehe ?? 0.5);
  const nachtFarbe = l.himmel.map((v, i) => Math.min(1, v * (1.5 + 0.9 * mond) + 0.012 + 0.04 * mond + (i === 2 ? 0.015 * mond : 0)));
  return { sonne, wolken: 0.92 * (1 - 0.4 * weich(0.2, 0.9, nacht)), farbe: tag.map((v, i) => mix(v, nachtFarbe[i], weich(0, 0.85, nacht))) };
}

// kachelbares Wertrauschen (fester Zufall, jeder sieht dieselben Wolken)
export function wolkenDichte(breite = 256, saatStart = 7, decke = false) {
  let saat = saatStart; const zufall = () => (saat = (saat * 16807) % 2147483647) / 2147483647;
  const gitter = [1, 2, 4, 8].map(f => { const n = ZELLEN * f; return { n, w: Float32Array.from({ length: n * n }, zufall) }; });
  const rauschen = ({ n, w }, u, v) => {
    const x = u * n, y = v * n, i = Math.floor(x), j = Math.floor(y), fx = weich(0, 1, x - i), fy = weich(0, 1, y - j), a = (p, q) => w[(q % n) * n + (p % n)];
    return mix(mix(a(i, j), a(i + 1, j), fx), mix(a(i, j + 1), a(i + 1, j + 1), fx), fy);
  };
  const d = new Float32Array(breite * breite);
  for (let y = 0; y < breite; y++) for (let x = 0; x < breite; x++) {
    let s = 0, g = 0.55; for (const ebene of gitter) { s += g * rauschen(ebene, x / breite, y / breite); g *= 0.5; }
    d[y * breite + x] = decke ? s / 1.03125 : weich(0.53, 0.77, s / 1.03125);   // 0.98.0 Gregor: Decke = rohes Rauschen (weiche Helligkeit)   // nur die Spitzen: einzelne Wolken statt geschlossener Decke
  }
  return d;
}

// Gemeinsame Tarnmuster und Abzeichen für Gefecht-Fahrzeuge (tools/haubitzen_bauen.mjs, tools/fahrzeuge_bauen.mjs)
import sharp from 'sharp';

let saat = 7; const zufall = () => (saat = (saat * 16807) % 2147483647) / 2147483647;
// kachelbares Fleckenmuster: Grundfarbe + Flecken (jede Farbe [hex, Anzahl, Größe]); Ränder werden umlaufend gezeichnet
export async function fleckTextur(grund, flecken, S = 512) {
  let svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${S}" height="${S}"><rect width="${S}" height="${S}" fill="${grund}"/>`;
  for (const [farbe, anz, gr] of flecken) for (let i = 0; i < anz; i++) {
    const cx = zufall() * S, cy = zufall() * S, n = 7, pkt = [];
    for (let k = 0; k < n; k++) { const w = k / n * 2 * Math.PI, r = gr * S * (0.55 + 0.6 * zufall()); pkt.push([Math.cos(w) * r * (1.4 + 0.4 * zufall()), Math.sin(w) * r * 0.8]); }
    // glatter Umriss: Start in der Mitte der letzten Kante, je Punkt eine quadratische Kurve bis zur nächsten Kantenmitte
    const mid = (a, b) => `${((a[0] + b[0]) / 2).toFixed(1)},${((a[1] + b[1]) / 2).toFixed(1)}`;
    const dreh = zufall() * 180, d = `M${mid(pkt[n - 1], pkt[0])} ` + pkt.map((p, k) => `Q${p[0].toFixed(1)},${p[1].toFixed(1)} ${mid(p, pkt[(k + 1) % n])}`).join(' ') + ' Z';
    for (const ox of [-S, 0, S]) for (const oy of [-S, 0, S]) svg += `<path d="${d}" fill="${farbe}" transform="translate(${(cx + ox).toFixed(1)},${(cy + oy).toFixed(1)}) rotate(${dreh.toFixed(0)})"/>`;
  }
  return sharp(Buffer.from(svg + '</svg>')).blur(S > 256 ? 1.2 : 0.8).png().toBuffer();
}
export const SVG_N = '<svg xmlns="http://www.w3.org/2000/svg" width="128" height="128"><path d="M22 112 V16 H48 L86 76 V16 H108 V112 H82 L44 52 V112 Z" fill="#e8e6dc"/></svg>';
// 24.12. Gregor: Kreuz am Marder saß falsch und hatte gerade Balken. Jetzt das Tatzenkreuz der Bundeswehr: Arme werden nach außen breiter, Seiten leicht hohl, heller Rand.
// a halbe Breite innen, b außen, R Länge der Arme (Mitte 64, Bild 128); in fertige Modelle setzt es tools/kreuz_setzen.mjs
const tatzen = (a, b, R, c = 64) => { const arm = [[-a, -a, -b, -R, -a - 0.5, -R * 0.6], [b, -R], [a, -a, a + 0.5, -R * 0.6]]; let d = `M${c - a} ${c - a}`;
  for (let i = 0; i < 4; i++) { const w = i * Math.PI / 2, o = (x, y) => `${(c + x * Math.cos(w) - y * Math.sin(w)).toFixed(2)} ${(c + x * Math.sin(w) + y * Math.cos(w)).toFixed(2)}`; d += `L${o(arm[0][0], arm[0][1])}Q${o(arm[0][4], arm[0][5])} ${o(arm[0][2], arm[0][3])}L${o(...arm[1])}Q${o(arm[2][2], arm[2][3])} ${o(arm[2][0], arm[2][1])}`; } return d + 'Z'; };
export const SVG_KREUZ = `<svg xmlns="http://www.w3.org/2000/svg" width="256" height="256" viewBox="0 0 128 128"><path d="${tatzen(7.5, 19, 50)}" fill="#f2f2ee" stroke="#f2f2ee" stroke-width="11" stroke-linejoin="miter"/><path d="${tatzen(7.5, 19, 50)}" fill="#141414"/></svg>`;

// 9.12. Gregor (BW-Feinschliff A): NATO-Dreifarbtarnung der Bundeswehr wie im Original – große, ineinandergreifende Flächen mit kantig-unruhigen Rändern
// (Bronzegrün RAL 6031 ~45 %, Lederbraun RAL 8027 ~35 %, Teerschwarz RAL 9021 ~20 %) statt kleiner runder Kleckse. Kachelbar: Voronoi-Zellen auf dem Torus,
// Koordinaten mit kachelbarem Wertrauschen verzerrt (Ränder unruhig), Farben je Zelle nach Anteil; gleiche Nachbarfarben verschmelzen zu großen Flächen.
// zellen: Anzahl Zellen je Kachel (eine Kachel deckt am Fahrzeug `m` Meter: mit 22 Zellen auf 4 m entstehen Flecken von ~0,8–2 m)
export async function natoTextur(S = 512, { zellen = 22, farben = [['#3d4733', 0.45], ['#4a3a2a', 0.35], ['#1d1e1a', 0.2]], saatWert = 11 } = {}) {
  let s = saatWert; const z = () => (s = (s * 16807) % 2147483647) / 2147483647;
  const P = 8, gitter = Array.from({ length: P * P * 2 }, z);   // Rauschgitter (Periode P) für x- und y-Verzerrung
  const rausch = (x, y, k) => { const fx = Math.floor(x), fy = Math.floor(y), tx = x - fx, ty = y - fy, sx = tx * tx * (3 - 2 * tx), sy = ty * ty * (3 - 2 * ty);
    const g = (i, j) => gitter[(((i % P) + P) % P + (((j % P) + P) % P) * P) * 2 + k];
    return (g(fx, fy) * (1 - sx) + g(fx + 1, fy) * sx) * (1 - sy) + (g(fx, fy + 1) * (1 - sx) + g(fx + 1, fy + 1) * sx) * sy; };
  const fbm = (u, v, k) => rausch(u * P, v * P, k) * 0.6 + rausch(u * P * 2 + 3.1, v * P * 2 + 7.7, k) * 0.3 + rausch(u * P * 4 + 1.7, v * P * 4 + 5.3, k) * 0.1;   // u, v in [0,1): Perioden passen zur Kachel
  const kerne = Array.from({ length: zellen }, () => [z(), z(), z() * 0.6 + 0.7]);   // Lage, Gewicht (Zellgröße)
  // Farben nach Anteil verteilen, Schwarz bevorzugt neben Braun (wie im Original oft an braune Flächen gesetzt)
  const ord = kerne.map((_, i) => i).sort(() => z() - 0.5), farbe = new Array(zellen);
  let i0 = 0; farben.forEach(([, a], fi) => { const n = Math.round(a * zellen); for (let k = 0; k < n && i0 < zellen; k++) farbe[ord[i0++]] = fi; });
  while (i0 < zellen) farbe[ord[i0++]] = 0;
  const rgb = farben.map(([h]) => [1, 3, 5].map(o => parseInt(h.slice(o, o + 2), 16))), buf = Buffer.alloc(S * S * 3), W = 0.11;
  for (let y = 0; y < S; y++) for (let x = 0; x < S; x++) {
    const u = x / S, v = y / S, wu = u + (fbm(u, v, 0) - 0.5) * W * 2, wv = v + (fbm(u, v, 1) - 0.5) * W * 2;
    let best = Infinity, bi = 0;
    for (let i = 0; i < zellen; i++) { let dx = Math.abs(wu - kerne[i][0]), dy = Math.abs(wv - kerne[i][1]); dx = Math.min(dx, 1 - dx); dy = Math.min(dy, 1 - dy); const d = (dx * dx + dy * dy) / (kerne[i][2] * kerne[i][2]); if (d < best) { best = d; bi = i; } }
    const c = rgb[farbe[bi]], o = (y * S + x) * 3; buf[o] = c[0]; buf[o + 1] = c[1]; buf[o + 2] = c[2];
  }
  return sharp(buf, { raw: { width: S, height: S, channels: 3 } }).blur(0.6).png().toBuffer();
}

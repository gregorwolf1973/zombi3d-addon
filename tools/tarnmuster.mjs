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
export const SVG_KREUZ = '<svg xmlns="http://www.w3.org/2000/svg" width="128" height="128"><path d="M50 8 H78 V50 H120 V78 H78 V120 H50 V78 H8 V50 H50 Z" fill="#f2f2ee"/><path d="M56 14 H72 V56 H114 V72 H72 V114 H56 V72 H14 V56 H56 Z" fill="#141414"/></svg>';

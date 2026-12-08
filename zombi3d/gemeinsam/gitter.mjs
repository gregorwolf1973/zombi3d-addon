// 0.94.0 Gregor: Koordinatengitter für den Krieg. 100-m-Raster ab dem Kartenrand (Nordwestecke, gemeinsam/karte.mjs rahmen): „Pkt 4712“ = Spalte 47 (von West nach Ost),
// Zeile 12 (von Nord nach Süd), je zweistellig mit führender Null (beginnt bei 00). Server (Aufträge, Funk) und Client (Karte, Anzeige) rechnen gleich.
export const GITTER_M = 100;
const zwei = n => String(Math.max(0, Math.min(99, n))).padStart(2, '0');

// r = Rahmen der Karte (rahmen(meta)); Rückgabe { sp, ze, text } – text = vier Ziffern
export function pktVon(x, z, r) {
  const sp = Math.max(0, Math.min(99, Math.floor((x - r.xw) / GITTER_M))), ze = Math.max(0, Math.min(99, Math.floor((z - r.zn) / GITTER_M)));
  return { sp, ze, text: zwei(sp) + zwei(ze) };
}
export const pktText = (x, z, r) => 'Pkt ' + pktVon(x, z, r).text;
// Mitte des Gitterfelds: pkt = „4712“ (auch „Pkt 4712“) oder { sp, ze }
export function mitteVon(pkt, r) {
  let sp, ze;
  if (typeof pkt === 'string') { const m = /(\d{2})(\d{2})\s*$/.exec(pkt); if (!m) return null; sp = Number(m[1]); ze = Number(m[2]); } else ({ sp, ze } = pkt);
  return { x: r.xw + (sp + 0.5) * GITTER_M, z: r.zn + (ze + 0.5) * GITTER_M };
}
// Zahl der Spalten bzw. Zeilen, die die Karte hat
export const gitterZahl = r => Math.min(100, Math.ceil(r.g / GITTER_M));

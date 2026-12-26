// 26.12. Gregor: „Im Endlevel schießen die PzH durch ein Haus, das ganze Rohr steht hinein.“ Freies Schussfeld einer Haubitze: Im Schwenkbereich des Rohrs darf kein Haus stehen,
// und die Granate muss über die Firste vor der Mündung hinwegkommen. Wer kein freies Feld hat, bekommt einen anderen Platz oder schießt in eine andere Richtung (server/stuetzpunkt.mjs, server/auftraege.mjs, server/kolonne.mjs).
import { ROHR } from '../gemeinsam/rohr.mjs';
export const ROHRFREI = Object.freeze({ schritt: 1.5, weit: 90, luft: 1.5, breit: 1.1, dach: 9 });   // m: Abtastung, so weit nach vorn, Abstand über dem First, halbe Breite der Bahn, angenommene Höhe eines Hauses ohne Maß
// Turmachse der Haubitze an (x, z) mit Wannenrichtung w
const achse = (R, x, z, w) => [x + R.vor * Math.sin(w) + R.seit * Math.cos(w), z + R.vor * Math.cos(w) - R.seit * Math.sin(w)];
export const rohrLang = art => { const R = ROHR[art]; return R ? R.zapfenVor + R.muendung + 0.6 : 0; };
// Oberkante des Hauses an (x, z) in Welthöhe, null = keins
function first(welt, x, z) { const k = welt.kollision, h = k.dachAn(x, z); if (h != null) return h; return k.hausBlock(x, z) || (welt.innen?.hausAn(x, z) ?? -1) >= 0 ? welt.gelaende.terrainAn(x, z) + ROHRFREI.dach : null; }
// Kleinster Rohrwinkel (rad), mit dem die Haubitze in Richtung `turm` über alles hinwegschießt; Infinity = ein Haus steht schon im Rohr
export function rohrWinkelFrei(welt, art, x, z, w, turm) {
  const R = ROHR[art]; if (!R) return 0; const [ax, az] = achse(R, x, z, w), y = welt.gelaende.terrainAn(x, z) + R.zapfenHoch, st = Math.sin(turm), ct = Math.cos(turm), lang = rohrLang(art), Q = ROHRFREI; let auf = 0;
  for (let d = 1; d <= Q.weit; d += Q.schritt) for (const q of [-Q.breit, 0, Q.breit]) {
    const top = first(welt, ax + st * d + ct * q, az + ct * d - st * q); if (top === null) continue;
    if (d <= lang) { if (top > y - 0.6) return Infinity; continue; }   // im Rohrbereich: das Rohr hebt sich erst nach dem Schwenken
    auf = Math.max(auf, Math.atan2(top + Q.luft - y, d - R.zapfenVor));
  }
  return auf;
}
// Schwenkt das Rohr von `von` nach `nach` (rad), ohne ein Haus zu streifen? (kürzester Weg)
export function schwenkFrei(welt, art, x, z, w, von, nach) {
  const R = ROHR[art]; if (!R) return true; const d = Math.atan2(Math.sin(nach - von), Math.cos(nach - von)), n = Math.max(1, Math.ceil(Math.abs(d) / 0.14)), [ax, az] = achse(R, x, z, w), y = welt.gelaende.terrainAn(x, z) + R.zapfenHoch, lang = rohrLang(art);
  for (let i = 0; i <= n; i++) { const t = von + d * i / n; for (let s = 1; s <= lang; s += 1) { const top = first(welt, ax + Math.sin(t) * s, az + Math.cos(t) * s); if (top !== null && top > y - 0.6) return false; } }
  return true;
}

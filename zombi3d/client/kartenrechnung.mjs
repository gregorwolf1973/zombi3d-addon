// Die Kartenrechnungen je Weltkachel – dieselben im Hintergrund (kartenworker.mjs) und ersatzweise im Hauptfaden. daten: { strassen, boden, halb, quellen, ringe }
import { bodenKachel } from '../gemeinsam/bodenkarte.mjs';
import { lichtKachelSchritte } from '../gemeinsam/nachtlicht.mjs';

// → [Ergebnis, übertragbare Puffer]
export function rechne(art, daten, t, n) {
  if (art === 'boden') { const k = bodenKachel({ strassen: daten.strassen, boden: daten.boden, halb: daten.halb, t, n }); return [k, [k.wege.daten.buffer, k.flaechen.daten.buffer]]; }
  const g = lichtKachelSchritte({ t, quellen: daten.quellen, ringe: daten.ringe }); let s; do s = g.next(); while (!s.done);
  return [s.value, [s.value.karte.buffer, s.value.phasen.buffer]];
}

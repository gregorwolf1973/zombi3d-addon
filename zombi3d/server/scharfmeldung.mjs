// 12.12. Gregor: Nach dem ersten Schuss eines Scharfschützen auf einen Spieler oder Mitstreiter hört jeder auf dieser Seite im Umkreis die Warnung
// „Achtung, Scharfschütze! 180 Meter Nordost!“ – Entfernung (auf 10 m gerundet) und Himmelsrichtung vom eigenen Standort aus. Derselbe Schütze meldet sich
// frühestens nach SCHARF_MELDUNG.wieder s erneut (er wechselt inzwischen oft die Stellung).
import { SEITE } from '../gemeinsam/front.mjs';
import { richtungName } from './botlage.mjs';

export const SCHARF_MELDUNG = Object.freeze({ umkreis: 300, wieder: 120, runden: 10 });   // m um das Ziel; s; m

// immer deutsch: der Client übersetzt (client/texte/en.json, Richtung als eingesetztes Wort) und spricht die Warnung in der Sprache des Spielers (client/scharfansage.mjs)
export function scharfText(ich, z) {
  const R = SCHARF_MELDUNG.runden, m = Math.max(R, Math.round(Math.hypot(z.x - ich.x, z.z - ich.z) / R) * R);
  return `📻 Funk: „Achtung, Scharfschütze! ${m} Meter ${richtungName(ich, z)}!“`;
}

// z = Scharfschütze, ziel = beschossene Figur (Spieler, Bot oder Soldat), zeit = Spielzeit in s; Ergebnis: Zahl der gewarnten Spieler
export function scharfMelden(raum, z, ziel, zeit) {
  if (zeit - (z.s.scharfGemeldet ?? -Infinity) < SCHARF_MELDUNG.wieder) return 0;
  z.s.scharfGemeldet = zeit;
  let n = 0;
  for (const c of raum.clients ?? []) {
    const l = raum.lauf.get(c.sessionId);
    if (!l || (l.seite ?? SEITE.BW) === (z.seite ?? SEITE.N) || Math.hypot(l.x - ziel.x, l.z - ziel.z) > SCHARF_MELDUNG.umkreis) continue;
    c.send('meldung', scharfText(l, z));
    n++;
  }
  return n;
}

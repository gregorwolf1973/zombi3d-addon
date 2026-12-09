// 0.99.23 Funkspruch an einen Client: mit Ort als 'funk' [Text, x m, z m] (Client filtert nach Umkreis, gemeinsam/funkfilter.mjs), sonst als 'meldung'
// Funk entzerren (Gregor 8.12.): mit `raum` kommt nur durch, was den Spieler betrifft (gemeinsam/funkfilter.mjs funkBetrifft): Geschehen ≤ FUNK_NAH m entfernt,
// oder art 'auftrag' (aktiver Auftrag, Lage der Linie) / 'eigen' (eigener Trupp, eigene Fahrzeuge) / 'antwort' (Antwort auf einen Befehl). Ohne raum: wie früher, ungefiltert.
import { funkBetrifft } from '../gemeinsam/funkfilter.mjs';
export function funkSenden(c, text, ort = null, art = null, raum = null) {
  const ok = ort && Number.isFinite(ort.x) && Number.isFinite(ort.z), l = raum?.lauf.get(c.sessionId);
  if (raum && !funkBetrifft(ok && l ? Math.hypot(ort.x - l.x, ort.z - l.z) : null, art)) return false;
  if (ok) c.send('funk', [text, Math.round(ort.x), Math.round(ort.z)]); else c.send('meldung', text);
  return true;
}

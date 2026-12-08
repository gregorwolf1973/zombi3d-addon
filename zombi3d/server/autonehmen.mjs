// Automatisch aufnehmen (0.x, Bedienung): Munition und Verbände am Boden nimmt ein Spieler im Vorbeigehen mit, wenn er es eingeschaltet hat (Nachricht 'autoNehmen')
// und Platz da ist – ohne E und ohne Wartezeit. Selbst abgelegte Gegenstände (Boden-Eintrag `keinAuto`) bleiben liegen, sonst käme man nie los davon.
import { GEGENSTAENDE } from '../gemeinsam/gegenstaende.mjs';

export const AUTO_TYPEN = new Set(['munition', 'heil']);
export const AUTO_REICHWEITE = 1.3;   // m
export const AUTO_TAKT = 0.25;        // s zwischen zwei Prüfungen

// Nimmt alles passende in Reichweite auf; liefert die Meldungstexte (leer = nichts passiert)
export function autoNehmen(boden, l) {
  const texte = [];
  if (!l.autoNehmen || l.unten || l.fz != null || l.aktion) return texte;
  for (const b of [...boden.liste.values()]) {
    if (b.keinAuto || (b.e ?? 0) !== (l.ebene ?? 0) || !AUTO_TYPEN.has(GEGENSTAENDE[b.item.id]?.typ) || b.item.mag !== undefined) continue;
    if (Math.hypot(b.x - l.x, b.z - l.z) > AUTO_REICHWEITE) continue;
    const k = l.inv.hinzu(b.item.id, b.item.n, b.item.mag); if (k < 1) continue;
    if (k >= b.item.n) boden.entferne(b.id); else { b.item.n -= k; boden.senden('bd-', b.id); boden.senden('bd', boden.zeile(b)); }
    texte.push(`${GEGENSTAENDE[b.item.id].name}${k > 1 ? ' × ' + k : ''} aufgenommen`);
  }
  return texte;
}

// 0.92.0 Automatische Zielerfassung im Panzer (Gregor: „Automatische Zielerfassung ein/aus für Panzer“, „Automatisch feuern ein/aus“), ohne three:
// Wählt aus den sichtbaren Feinden vor dem Turm (Kamerarichtung) das beste Ziel: Fahrzeuge vor Soldaten, nah vor fern, nah an der Blickrichtung,
// das bisherige Ziel bleibt bevorzugt (kein Springen). Der Turm schwenkt dann von selbst darauf; mit Autofeuer schießt er, sobald das Rohr steht.
export const ERFASSUNG = Object.freeze({
  kegel: 0.7,            // rad zur Seite der Blickrichtung (≈ 40°)
  weitFz: 900, weitMann: 450,   // m
  fzVorrang: 0.45,       // Fahrzeuge wiegen weniger (= werden lieber gewählt)
  halten: 0.6,           // Faktor für das bisherige Ziel
  takt: 0.25,            // s zwischen zwei Suchen
  turmGenau: 0.012, rohrGenau: 0.02,   // rad: so genau muss das Rohr stehen, bevor Autofeuer schießt
  hoeheFz: 1.6, hoeheMann: 1.0,        // m über Grund: Zielpunkt
});
const winkel = (a, b) => Math.atan2(Math.sin(b - a), Math.cos(b - a));

// o: { x, z, blick } (blick wie Turm: 0 = +z); kandidaten: [{ id, x, z, fz }]; sichtbar(k) → bool; alt: id des bisherigen Ziels
export function zielWaehlen(o, kandidaten, sichtbar, alt = null) {
  let best = null, bestW = Infinity;
  for (const k of kandidaten) {
    const dx = k.x - o.x, dz = k.z - o.z, d = Math.hypot(dx, dz), weit = k.fz ? ERFASSUNG.weitFz : ERFASSUNG.weitMann;
    if (d > weit || d < 3) continue;
    const a = Math.abs(winkel(o.blick, Math.atan2(dx, dz))); if (a > ERFASSUNG.kegel) continue;
    let w = (a / ERFASSUNG.kegel) + d / weit; if (k.fz) w *= ERFASSUNG.fzVorrang; if (k.id === alt) w *= ERFASSUNG.halten;
    if (w >= bestW || !sichtbar(k)) continue;
    best = k; bestW = w;
  }
  return best;
}
// Rohr steht auf dem Ziel?
export const ausgerichtet = (ist, soll) => !!soll && Math.abs(winkel(ist.turm, soll.turm)) < ERFASSUNG.turmGenau && Math.abs(ist.rohr - soll.rohr) < ERFASSUNG.rohrGenau;

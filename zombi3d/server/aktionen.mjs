// Aktionen mit Dauer (Durchsuchen, Aufheben, Heilen): Fortschrittszähler in `lauf.aktion` { art, t, dauer, x, z, … }. Abbruch bei Bewegung (> ABBRUCH_WEG m),
// Treffer, Zubodengehen oder neuer Aktion. Während des Durchsuchens macht der Spieler alle 1 s Lärm (Vorbild: 150 px = 18,75 m).
// An alle: 'geste' [id, art, dauer, Ziel x, z (cm)] bei Verbinden und Klettern (client/geste.mjs), [id, null] beim Abbruch.
// Nachrichten an den Spieler: 'aktion' [art, dauer] (Start; ein dritter Wert 1 = von der Wache begonnen, die Fenster bleiben offen; beim Heilen vierter Wert = Gegenstand), 'aktionEnde' [art, ok 0/1].
import { DURCHSUCH_LAERM } from '../gemeinsam/gegenstaende.mjs';
import { laermHoeren } from './zombie_ki.mjs';
import { hoer } from './staerken.mjs';

const GESTE = new Set(['heilen', 'klettern']);
export const ABBRUCH_WEG = 0.3;   // m: so weit darf man sich während einer Aktion bewegen

export function aktionStarten(raum, id, art, dauer, daten = {}) {
  const l = raum.lauf.get(id); if (!l || l.unten || l.aufT > 0 || l.aktion) return false;
  l.aktion = { art, t: 0, dauer, x: l.x, z: l.z, laermT: 0, ...daten };
  // 18.12.: beim Heilen als vierter Wert der Gegenstand (Verband, Medikit, Spritze) – die Ego-Sicht zeigt ihn in den Händen (client/egoding.mjs)
  raum.clientSenden(id, 'aktion', art === 'heilen' && daten.id ? [art, dauer, daten.wache ? 1 : 0, daten.id] : daten.wache ? [art, dauer, 1] : [art, dauer]);
  if (GESTE.has(art)) raum.broadcast?.('geste', [id, art, dauer, ...(daten.nach ? [Math.round(daten.nach.x * 100), Math.round(daten.nach.z * 100)] : [])]);
  return true;
}

export function aktionAbbrechen(raum, id) {
  const l = raum.lauf.get(id); if (!l?.aktion) return;
  const art = l.aktion.art; l.aktion = null; raum.clientSenden(id, 'aktionEnde', [art, 0]);
  if (GESTE.has(art)) raum.broadcast?.('geste', [id, null]);
}

// Ein Tick für alle Spieler; fertig(id, lauf, aktion) wird beim Erreichen der Dauer aufgerufen
export function aktionenSchritt(raum, dt, fertig) {
  for (const [id, l] of raum.lauf) {
    const a = l.aktion; if (!a) continue;
    if (l.unten || l.aufT > 0 || Math.hypot(l.x - a.x, l.z - a.z) > ABBRUCH_WEG) { aktionAbbrechen(raum, id); continue; }
    a.t += dt;
    if (a.art === 'durchsuchen' && (a.laermT -= dt) <= 0) { a.laermT = 1; laermHoeren([...raum.zombies.liste.values()], l.x, l.z, DURCHSUCH_LAERM * hoer(l), raum.zombies.rnd, null, false, l.ebene ?? 0, raum.zombies); }
    if (a.t >= a.dauer) { l.aktion = null; raum.clientSenden(id, 'aktionEnde', [a.art, 1]); fertig(id, l, a); }
  }
}

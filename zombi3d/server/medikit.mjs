// Nachschub an großen Medikits: für jedes verbrauchte (Wiederbeleben oder Selbstheilung) liegt still ein neues in einem zufälligen Möbel eines Hauses – nicht am
// Safehouse (mind. 60 m), nicht nahe bei Spielern (mind. 30 m), erreichbar (kein verschlossenes Zimmer, kein Geheimvorrat). War das Möbel schon durchsucht, wird
// es wieder durchsuchbar: der alte Rest bleibt erhalten, das Medikit kommt dazu (server/behaelter.mjs fuelle: b.rest, b.extra).
import { BEHAELTER_ARTEN } from '../gemeinsam/gegenstaende.mjs';
import { WIEDERBELEBEN_MIT } from '../gemeinsam/regeln.mjs';

export const MEDIKIT_SAFE_MIN = 60, MEDIKIT_SPIELER_MIN = 30;   // m

// Kommt man vom Hauseingang in den Raum des Möbels (Treppe ja, abgeschlossene Türen nein)?
function erreichbar(innen, c) {
  const k = innen?.nachNr.get(c.haus), e = c.ebene ?? 0; if (k === undefined || innen.verschlossen(c.x, c.z, e)) return false;
  const raum = innen.raumAn(k, c.x, c.z, e); return raum >= 0 && innen.route(k, -1, raum, true) !== null;
}

export function medikitOrte(raum) {
  const safe = [raum.kiste, raum.welt.start[0]], spieler = [...raum.lauf.values()], innen = raum.welt.innen;
  const belegt = new Set(spieler.map(l => l.aktion?.id).filter(Boolean));
  const fern = (c, p, m) => Math.hypot(c.x - p.x, c.z - p.z) >= m;
  const passt = c => !c.quiz && !belegt.has(c.id) && safe.every(p => fern(c, p, MEDIKIT_SAFE_MIN)) && spieler.every(l => fern(c, l, MEDIKIT_SPIELER_MIN));
  const alle = [...raum.behaelter.liste.values()];
  const moebel = alle.filter(c => BEHAELTER_ARTEN[c.art].innen && c.art !== 'geheimvorrat' && !BEHAELTER_ARTEN[c.art].zusatz && passt(c) && erreichbar(innen, c));
  return moebel.length ? moebel : alle.filter(c => c.art === 'haus' && passt(c));   // Welt ohne begehbare Häuser: ein Haus von außen
}

// Ein Medikit verstecken; liefert den Behälter (oder null, wenn es keinen passenden gibt)
export function medikitVerstecken(raum, rnd = Math.random) {
  const orte = medikitOrte(raum), c = orte[Math.floor(rnd() * orte.length)]; if (!c) return null;
  (c.extra ??= []).push({ id: WIEDERBELEBEN_MIT, n: 1 });
  if (c.inhalt !== null) { c.rest = c.inhalt; c.inhalt = null; c.eigen = false; c.t = 0; raum.behaelter.melde(c); }
  return c;
}

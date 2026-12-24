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

// { moebel(c): kommt dieser Behälter in Frage? (erst das Billige, zuletzt der Weg durchs Haus); passt(c): Abstände, nicht gerade benutzt }
function regeln(raum) {
  const safe = [raum.kiste, raum.welt.start[0]], spieler = [...raum.lauf.values()], innen = raum.welt.innen;
  const belegt = new Set(spieler.map(l => l.aktion?.id).filter(Boolean));
  const fern = (c, p, m) => Math.hypot(c.x - p.x, c.z - p.z) >= m;
  const passt = c => !c.quiz && !belegt.has(c.id) && safe.every(p => fern(c, p, MEDIKIT_SAFE_MIN)) && spieler.every(l => fern(c, l, MEDIKIT_SPIELER_MIN));
  return { passt, moebel: c => BEHAELTER_ARTEN[c.art].innen && c.art !== 'geheimvorrat' && !BEHAELTER_ARTEN[c.art].zusatz && passt(c) && erreichbar(innen, c) };
}
export function medikitOrte(raum) {
  const { passt, moebel } = regeln(raum), alle = [...raum.behaelter.liste.values()], l = alle.filter(moebel);
  return l.length ? l : alle.filter(c => c.art === 'haus' && passt(c));   // Welt ohne begehbare Häuser: ein Haus von außen
}
// 24.12. Ein Ort aus medikitOrte, jeder gleich wahrscheinlich: erst ziehen, dann prüfen, sonst neu ziehen. Vorher wurden bei jedem Tod alle Behälter der Stadt samt Weg durchs Haus geprüft
// (auf Home Assistant 115 ms Stillstand für alle, jedes Mal wenn ein Bot wieder aufstand).
function ziehen(raum, rnd) {
  const { passt, moebel } = regeln(raum), alle = [...raum.behaelter.liste.values()], rest = alle.slice();
  for (let n = rest.length; n > 0; n--) { const i = Math.min(n - 1, Math.floor(rnd() * n)), c = rest[i]; if (moebel(c)) return c; rest[i] = rest[n - 1]; }
  const haus = alle.filter(c => c.art === 'haus' && passt(c)); return haus[Math.floor(rnd() * haus.length)];
}

// Ein Medikit verstecken; liefert den Behälter (oder null, wenn es keinen passenden gibt)
export function medikitVerstecken(raum, rnd = Math.random) {
  const c = ziehen(raum, rnd); if (!c) return null;
  (c.extra ??= []).push({ id: WIEDERBELEBEN_MIT, n: 1 });
  if (c.inhalt !== null) { c.rest = c.inhalt; c.inhalt = null; c.eigen = false; c.t = 0; raum.behaelter.melde(c); }
  return c;
}

// Behälterliste mit Innenräumen (M4a): die Haustür-Behälter `haus` (Art aus M3) entfallen für begehbare Häuser, dafür kommen die Möbelbehälter aus dem Hausplan
// (Ids `h<nr>`, `h<nr>m<n>`). Server UND Client bauen sie gleich aus behaelter.json + innen.json.
export function behaelterListe(behaelter, innen) {
  if (!innen) return behaelter;
  return behaelter.filter(b => !(b.art === 'haus' && innen.nachNr.has(Number(b.id.slice(1))))).concat(innen.behaelter());
}

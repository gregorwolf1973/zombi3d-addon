// Gregor 8.12.: „Feindliche Artillerieschläge auf meine Position nur, wenn dort mehr BW-Soldaten sind als N-Soldaten und keine N-Fahrzeuge gefährdet sind.
// Wenn kein Artillerieschlag möglich ist, kommt ein Schützentrupp.“ Gilt für beide Seiten gleich: Eine Seite schießt nur dorthin, wo der Gegner in der Überzahl
// ist und kein eigenes Militärfahrzeug im Wirkbereich steht. Geprüft wird an allen Auslösern (Drohnen und Geschütze: server/aufklaerung.mjs auftrag,
// server/kolonne.mjs artillerie; Zufallsbeschuss: server/einschlag.mjs).
import { FAHRZEUGE } from '../gemeinsam/fahrzeuge.mjs';

export const ARTREGEL = Object.freeze({ radius: 45, fahrzeug: 60, truppPause: 180, trupp: 4, anmarsch: 80 });
const andere = seite => (seite === 'n' ? 'bw' : 'n');

// Lage am Zielpunkt aus Sicht der schießenden Seite → { ok, eigene, feinde, fahrzeug }
// um = { x, z, r }: gezählt wird dort statt am Einschlagpunkt (Zufallsbeschuss fällt 40–110 m neben den Spieler: es zählt die Lage um ihn); Fahrzeuge immer am Einschlag
export function schlagLage(raum, seite, x, z, um = null) {
  const nah = (o, r) => Math.hypot(o.x - x, o.z - z) < r, zx = um?.x ?? x, zz = um?.z ?? z, zr = um?.r ?? ARTREGEL.radius, da = o => Math.hypot(o.x - zx, o.z - zz) < zr; let eigene = 0, feinde = 0;
  for (const s of raum.zombies?.liste.values() ?? []) if (s.soldat && !s.tot && !s.gefangen && da(s)) { if (s.seite === seite) eigene++; else feinde++; }
  for (const l of raum.lauf?.values() ?? []) if (!l.unten && da(l)) { if ((l.seite ?? 'bw') === seite) eigene++; else feinde++; }
  const kw = raum.kriegswaffen;
  const fahrzeug = (kw?.fahrzeuge() ?? []).some(({ g, f }) => !g?.platt && !f.zerstoert && nah(f, ARTREGEL.fahrzeug) && (g?.kolonne || kw.istPanzer(f) || FAHRZEUGE[f.art]?.seite) && kw.seiteVon(g, f) === seite);
  return { ok: feinde > eigene && !fahrzeug, eigene, feinde, fahrzeug };
}

// Darf die Seite dorthin schießen? Wenn nicht, rückt stattdessen (höchstens alle 3 min je Seite) ein Schützentrupp auf den Gegner vor.
export function artillerieDarf(raum, seite, x, z, um = null) {
  if (raum.einst?.spielart !== 'gefecht' || !seite) return true;
  if (schlagLage(raum, seite, x, z, um).ok) return true;
  const uhr = raum.zombies?.zeit ?? 0, merk = (raum.artErsatz ??= {}), T = raum.einst.truppen ?? {};
  if (uhr >= (merk[seite] ?? -1e9) && raum.gegner && (T.trupp ?? 0) > 0 && raum.gegner.soldaten(seite).length < (T.hoechstens ?? 0)) {
    const ziele = new Map([...raum.gegner.spieler(seite)].filter(([, l]) => Math.hypot(l.x - x, l.z - z) < 150));
    if (ziele.size && raum.gegner.trupp(ziele, ARTREGEL.trupp, ARTREGEL.anmarsch, false, false, seite) > 0) merk[seite] = uhr + ARTREGEL.truppPause;
  }
  return false;
}
export const gegenSeite = andere;

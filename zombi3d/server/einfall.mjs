// Paket 4 (Gregor 7.12.): „Die Angriffe scheinen immer über die selbe Straße geführt, das sollte sich auch ändern.“ Einfallstraßen = Stellen, an denen eine befahrbare
// Straße die Demarkationslinie quer schneidet und auf beiden Seiten weit (EINFALL.tief m) ins Gebiet führt (nicht dort, wo die Linie selbst einer Straße folgt).
// Kolonnen (server/kolonne.mjs) und Großangriffe (server/grossangriff.mjs) wählen darunter zufällig eine der nächsten, statt immer den kürzesten Weg zu nehmen.
// Je Welt und Linie einmal berechnet. Eintrag: { x, z, t (m entlang der Linie), n (Knoten im Fahrnetz auf der Seite N), b (Knoten auf der Seite der Bundeswehr) }.
import { fahrNetz } from './strassennetz.mjs';
import { jenseits, frontQuer, NORDOST } from '../gemeinsam/front.mjs';

export const EINFALL = { tief: 60, quer: 0.45, gruppe: 40, schritte: 60, waehlen: 3, weit: 650, fest: 150 };
const JE_WELT = new WeakMap();

export function einfallStrassen(welt, front) {
  const alt = JE_WELT.get(welt); if (alt?.front === front) return alt.liste;
  const K = fahrNetz(welt).knoten, J = K.map(k => jenseits(front, k));
  // wie weit kommt man von Knoten i aus auf seiner Seite (sg) noch ins Gebiet hinein (Breitensuche, ohne Zufahrten)
  const tief = (i, sg) => {
    const da = new Set([i]); let reihe = [i], best = sg * J[i];
    for (let s = 0; s < EINFALL.schritte && reihe.length && best < EINFALL.tief; s++) {
      const neu = []; for (const a of reihe) for (const [b] of K[a].nach) if (!da.has(b) && !K[b].zufahrt && sg * J[b] > -5) { da.add(b); neu.push(b); if (sg * J[b] > best) best = sg * J[b]; }
      reihe = neu;
    }
    return best;
  };
  const roh = [];
  for (const a of K) for (const [j] of a.nach) {
    const b = K[j]; if (a.zufahrt || b.zufahrt || !(J[a.i] > 0 && J[j] <= 0)) continue;
    const dx = b.x - a.x, dz = b.z - a.z, L = Math.hypot(dx, dz) || 1; if (Math.abs((dx * NORDOST.x + dz * NORDOST.z) / L) < EINFALL.quer) continue;   // längs der Linie
    if (tief(a.i, 1) < EINFALL.tief || tief(j, -1) < EINFALL.tief) continue;
    roh.push({ x: (a.x + b.x) / 2, z: (a.z + b.z) / 2, t: frontQuer(front, a), n: a.i, b: j });
  }
  roh.sort((p, q) => p.t - q.t);
  const liste = []; for (const e of roh) { const v = liste[liste.length - 1]; if (!v || e.t - v.t >= EINFALL.gruppe) liste.push(e); }
  JE_WELT.set(welt, { front, liste });
  return liste;
}

// Einfallstraße für einen Angriff auf p wählen: eine der EINFALL.waehlen nächsten (entlang der Linie, höchstens EINFALL.weit m), nicht dieselbe wie zuletzt;
// fest: die nächste, wenn sie höchstens EINFALL.fest m entfernt ist (Großangriff an einer vorgegebenen Stelle)
export function einfallWaehlen(liste, front, p, rnd, letzte = null, fest = false) {
  const tp = frontQuer(front, p), nah = liste.map(e => ({ e, d: Math.abs(e.t - tp) })).filter(o => o.d <= EINFALL.weit).sort((a, b) => a.d - b.d);
  if (!nah.length) return null;
  if (fest) return nah[0].d <= EINFALL.fest ? nah[0].e : null;
  const wahl = nah.slice(0, EINFALL.waehlen), ohne = wahl.filter(o => o.e !== letzte), aus = ohne.length ? ohne : wahl;
  return aus[Math.floor(rnd() * aus.length)].e;
}

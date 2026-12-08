// Durst und Hunger (Vorbild 2D-Spiel, raum.mjs beduerfnisse): beide sinken von 100 % auf 0 in der eingestellten Zeit (Vorgabe Durst 60 min, Hunger 90 min), die Stärke
// „Ausdauer“ verlangsamt das (keine Sprintleiste). Ist einer leer, verliert der Spieler 0,25 Lebenspunkte je Sekunde und geht irgendwann zu Boden. Trinken und Essen aus dem
// Inventar (verzehren). Bots und Vertretungen trinken und essen selbst, was sie tragen (botkampf.mjs), verlieren aber kein Leben; abgemeldete Figuren verbrauchen nichts.
import { wirkung } from '../gemeinsam/faehigkeiten.mjs';
import { GEGENSTAENDE } from '../gemeinsam/gegenstaende.mjs';
import { schadenSpieler } from './leben.mjs';
import { aktionAbbrechen } from './aktionen.mjs';

export const LEER_SCHADEN = 0.25;   // LP je Sekunde bei leerem Durst oder Hunger (wie 2D)
export const SATT = 95;             // darüber trinkt/isst man nicht (nichts verschwenden)
export const SU_MINDEST = 30;       // Unverwundbare (Testzugang) fallen nie darunter (wie 2D)

// einst: { an, durstMin, hungerMin }
export function verbrauchen(l, dt, einst) {
  const f = 100 * dt * wirkung.verbrauch(l.st);
  l.durst = Math.max(0, l.durst - f / (einst.durstMin * 60));
  l.hunger = Math.max(0, l.hunger - f / (einst.hungerMin * 60));
}

export function versorgungSchritt(raum, dt) {
  const einst = raum.einst.versorgung; if (!einst?.an) return;
  for (const [id, l] of raum.lauf) {
    if (l.verwaist || l.anBord) continue;   // Verbindung weg oder im Evakuierungsbus: Figur ruht
    verbrauchen(l, dt, einst);
    if (l.suUnsterblich) { l.durst = Math.max(SU_MINDEST, l.durst); l.hunger = Math.max(SU_MINDEST, l.hunger); continue; }
    if ((l.durst > 0 && l.hunger > 0) || l.unten || l.bot || l.afkBot) continue;
    if (schadenSpieler(l, LEER_SCHADEN * dt)) {
      aktionAbbrechen(raum, id); raum.fahr?.aussteigen(id, true);
      raum.broadcast('meldung', `${raum.state.spieler.get(id)?.name ?? 'Spieler'} ist ${l.durst <= 0 ? 'vor Durst' : 'vor Hunger'} zusammengebrochen!`);
    }
  }
}

// Platz i trinken bzw. essen → { ok, text }
export function verzehren(l, i) {
  const p = l.inv.plaetze[i], g = p && GEGENSTAENDE[p.id]; if (!g || (g.typ !== 'trinken' && g.typ !== 'essen')) return { ok: false, text: '' };
  const wert = g.typ === 'trinken' ? 'durst' : 'hunger';
  if (l[wert] >= SATT) return { ok: false, text: wert === 'durst' ? 'Du bist nicht durstig' : 'Du bist nicht hungrig' };
  l.inv.nimm(i, 1); l[wert] = Math.min(100, l[wert] + g[wert]);
  return { ok: true, text: `${g.name} ${g.typ === 'trinken' ? 'getrunken – Durst' : 'gegessen – Hunger'} ${Math.round(l[wert])} %` };
}
// Der passende Platz für einen Tipp auf die Anzeige: Getränk bzw. Essen; beim Essen das größte, das noch ganz hineinpasst, sonst das kleinste. -1 = nichts dabei
export function besterPlatz(l, wert) {
  const typ = wert === 'durst' ? 'trinken' : 'essen', fehlt = 100 - l[wert];
  const kand = l.inv.plaetze.map((p, i) => ({ i, g: GEGENSTAENDE[p.id] })).filter(k => k.g.typ === typ).sort((a, b) => b.g[wert] - a.g[wert]);
  return (kand.find(k => k.g[wert] <= fehlt) ?? kand.at(-1))?.i ?? -1;
}
export function versorgen(l, wert) {
  if (wert !== 'durst' && wert !== 'hunger') return { ok: false, text: '' };
  const i = besterPlatz(l, wert);
  return i < 0 ? { ok: false, text: wert === 'durst' ? 'Du hast nichts zu trinken' : 'Du hast nichts zu essen' } : verzehren(l, i);
}

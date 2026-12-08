// Zustand je Haus (P7): bewohnt-verlassen, geplündert, ausgebrannt oder verbarrikadiert – fest aus der Haus-Id (alle Spieler sehen dasselbe, nichts geht übers Netz).
// Hier nur, was Server UND Client brauchen: Auswahl des Zustands und was mit den Möbeln geschieht (umgekippt, kaputt). Farben und Spuren: gemeinsam/innendeko.mjs.
import { hashText } from './zufall.mjs';

export const ZUSTAENDE = ['bewohnt', 'gepluendert', 'ausgebrannt', 'verbarrikadiert'];
export const ZUSTAND_ANTEIL = { bewohnt: 34, gepluendert: 34, ausgebrannt: 13, verbarrikadiert: 19 };   // % der Häuser
// Zustand eines Hauses; halle: true = Safehouse (Kirche) → 'lager' (bleibt gepflegt)
export function hausZustand(id, halle = false) {
  if (halle === true) return 'lager';
  let w = hashText(id + '#zustand') % 100;
  for (const z of ZUSTAENDE) if ((w -= ZUSTAND_ANTEIL[z]) < 0) return z;
  return ZUSTAENDE[0];
}

// Umkippen: kleine Teile liegen dann flach am Boden (man steigt darüber), große bleiben als Hindernis liegen (Grundfläche Breite × Höhe ≈ wie vorher)
export const KIPP_FREI = new Set(['stuhl', 'muelleimer', 'karton', 'pflanze', 'stehlampe', 'hocker', 'buerostuhl']);
export const KIPP_FEST = new Set(['esstisch', 'couchtisch', 'sessel', 'schreibtisch']);
const KAPUTT_NIE = new Set(['teppich', 'fernseher']);
const CHANCEN = { bewohnt: { kipp: 0.05, kaputt: 0 }, gepluendert: { kipp: 0.45, kaputt: 0.2 }, ausgebrannt: { kipp: 0.35, kaputt: 0.65 }, verbarrikadiert: { kipp: 0.15, kaputt: 0.1 }, lager: { kipp: 0, kaputt: 0 } };

// Möbel eines Geschosses dem Zustand anpassen: g.u = ±1 (nach vorn/hinten umgekippt), g.k = 1 (kaputt). Behälter kippen nie (man muss sie durchsuchen können).
// g.stk = null bei kleinen umgekippten Teilen (keine Kollision mehr); rnd = eigener Zufall des Hauses, damit die Grundaufstellung unverändert bleibt.
export function zustandAnwenden(gestellt, zustand, rnd, behaelterArt) {
  const c = CHANCEN[zustand] ?? CHANCEN.bewohnt;
  for (const g of gestellt) {
    const a = rnd(), b = rnd(), r = rnd();   // je Möbel gleich viele Würfe
    if (g.deko || behaelterArt(g.art)) { if (!g.deko && b < c.kaputt * 0.5) g.k = 1; continue; }
    if (a < c.kipp && (KIPP_FREI.has(g.art) || KIPP_FEST.has(g.art))) { g.u = r < 0.5 ? -1 : 1; if (KIPP_FREI.has(g.art)) g.stk = null; }
    if (b < c.kaputt && !KAPUTT_NIE.has(g.art)) g.k = 1;
  }
}

// E11: Licht der Ego-Ansicht (client/egosicht.mjs) aus dem Licht der Welt – reine Rechnung ohne three.js.
// Stärken kommen von der Welt (Tageszeit, im Haus gedämpft); dazu nachts ein kleiner Aufschlag, damit Arme und Waffe erkennbar bleiben,
// und eine Aufhellung durch die eigene Taschenlampe und das Mündungsfeuer (nur so weit, wie es dunkel ist).
export const EGO_LAMPENFARBE = 0xfff0cc, EGO_BLITZFARBE = 0xffc57a;
export const NACHT_PLUS = 0.2, NACHT_PLUS_HELL = 0.38;   // Aufschlag in voller Nacht: dunkle Nacht (Vorgabe) bzw. hell wie bis 0.28 (Verwaltung → Nachtdunkelheit)
export const EGO_SONNE = 0.8, LAMPE_PLUS = 0.9, BLITZ_PLUS = 0.9, SCHEIN_PLUS = 2.6, SCHEIN_MAX = 1.4;   // SCHEIN: Laternen- und Fensterlicht am Standort

const klemme = x => Math.max(0, Math.min(1, Number(x) || 0));
// hemi, sonne: Lichtstärken der Welt; dunkel 0..1; lampe: eigene Taschenlampe an; blitz 0..1: Rest des Mündungsfeuers;
// schein: [r, g, b] linear – Außenlicht am Standort (client/nachtlicht.mjs scheinAn): heller und in dessen Farbe
const GLANZ_TAG = 1.35 + 1.9;   // Welt-Licht am hellen Tag draußen (client/szene.mjs basis)
export function egoLicht({ hemi, sonne, dunkel = 0, lampe = false, blitz = 0, schein = null, nachtStaerke = 1 }) {
  const d = klemme(dunkel), l = lampe ? d : 0, b = klemme(blitz) * (0.35 + 0.65 * d), staerke = schein ? Math.max(0, ...schein) : 0, s = Math.min(SCHEIN_MAX, SCHEIN_PLUS * staerke);
  const plus = NACHT_PLUS_HELL + (NACHT_PLUS - NACHT_PLUS_HELL) * klemme(nachtStaerke);
  const glanz = Math.min(1, Math.pow(klemme((hemi + sonne) / GLANZ_TAG), 1.5) + 0.25 * l + 0.3 * s / SCHEIN_MAX + 0.3 * b);   // 0.87.0 Spiegelung der Waffen (client/waffenmodelle.mjs glanzSetzen)
  return { glanz, hemi: hemi + plus * d + LAMPE_PLUS * l + BLITZ_PLUS * b + s, sonne: sonne * EGO_SONNE, lampenAnteil: 0.55 * l, blitzAnteil: 0.5 * b,
    scheinAnteil: 0.75 * s / SCHEIN_MAX, scheinFarbe: staerke > 0 ? schein.map(v => v / staerke) : [1, 1, 1] };
}

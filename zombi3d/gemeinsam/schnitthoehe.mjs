// Höhe des Aufschnitts: Third-Person schneidet am Plafond der Ebene. In der Ego-Sicht bleibt im Erdgeschoss das ganze Obergeschoss stehen (Wände und Decke):
// durch das Treppenloch sah man sonst schon von unten den Himmel. Der Schnitt liegt nie unter Augenhöhe + 0,4 m
// (reine Rechnung ohne three.js, damit sie ohne Browser testbar ist)
export const EGO_SCHNITT_UEBER = 0.4;
// 0.99.47 Großhalle (raumH, gemeinsam/grosshalle.mjs): von oben fällt nur Decke und Dach weg (Galerie bleibt sichtbar), in der Ego-Sicht bleibt die Decke stehen
export function schnittHoehe(yf, eb = 0, augeY = null, raumH = null) {
  const ego = augeY !== null && augeY !== undefined;
  if (raumH) return yf + raumH + (ego ? 0.1 : -0.05);
  const y = yf + 2.75 + (ego ? Math.max(1, eb) : eb) * 2.8;
  return ego ? Math.max(y, augeY + EGO_SCHNITT_UEBER) : y;
}

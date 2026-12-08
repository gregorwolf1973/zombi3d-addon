// Höhe des Aufschnitts: Third-Person schneidet am Plafond der Ebene. In der Ego-Sicht bleibt im Erdgeschoss das ganze Obergeschoss stehen (Wände und Decke):
// durch das Treppenloch sah man sonst schon von unten den Himmel. Der Schnitt liegt nie unter Augenhöhe + 0,4 m
// (reine Rechnung ohne three.js, damit sie ohne Browser testbar ist)
export const EGO_SCHNITT_UEBER = 0.4;
export function schnittHoehe(yf, eb = 0, augeY = null) {
  const ego = augeY !== null && augeY !== undefined, y = yf + 2.75 + (ego ? Math.max(1, eb) : eb) * 2.8;
  return ego ? Math.max(y, augeY + EGO_SCHNITT_UEBER) : y;
}

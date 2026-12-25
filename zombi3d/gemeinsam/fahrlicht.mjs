// Fahrzeugbeleuchtung (0.30.1), reine Rechnung für Server und Client: wann brennt das Licht, was macht Taste L, wo sitzen die Lampen.
// Flags wie server/fahrschema.mjs: platt 1, Licht von Hand an 8, ausgebrannt 16; FZ_LICHT_AUS = von Hand aus (übergeht die Automatik, bis alle ausgestiegen sind).
export const FZ_LICHT_AUS = 32;
const PLATT = 1, HAND = 8, BRAND = 16, ZIVIL = 64;
export const LICHT_AB = 0.35;   // Dunkelheit (0 hell … 1 Nacht), ab der besetzte und rollende Fahrzeuge von selbst leuchten
export const LICHT_ROLLT = 0.3;   // m/s

// besetzt = Zahl der Insassen, v = Tempo in m/s, dunkel = gemeinsam/tageszeit.mjs
// 13.12. Gregor: „Im Krieg macht man kein Licht an“ – im Gefecht keine Automatik (Panzer blinkten beim Anfahren/Halten), nur Taste L
// 16.12. Gregor: „die Zivilautos fahren alle ohne Licht!?“ – Zivilisten am Steuer schalten es auch im Krieg ein, dunkel bleiben Soldaten und Spieler
export function lichtAn(flags, besetzt, v, dunkel, krieg = false) {
  if (flags & (PLATT | BRAND)) return false;
  if (flags & HAND) return true;
  if (flags & FZ_LICHT_AUS || (krieg && !(flags & ZIVIL))) return false;
  return dunkel >= LICHT_AB && (besetzt > 0 || Math.abs(v) > LICHT_ROLLT);
}
// Taste L: schaltet gegenüber dem, was gerade zu sehen ist
export const lichtSchalten = (flags, an) => (an ? (flags & ~HAND) | FZ_LICHT_AUS : (flags & ~FZ_LICHT_AUS) | HAND);

// Lampenlage je Art: [Abstand zur Mitte vorn (Anteil der Breite), Höhe vorn (Anteil der Höhe), Abstand hinten, Höhe hinten] – aus den Modellansichten
export const LAMPEN_LAGE = {
  opel: [0.36, 0.43, 0.34, 0.5], limousine: [0.3, 0.46, 0.31, 0.58], passat: [0.34, 0.5, 0.27, 0.62], bwpkw: [0.34, 0.5, 0.27, 0.62], octavia: [0.36, 0.43, 0.31, 0.59],
  lada: [0.36, 0.5, 0.36, 0.55], buchanka: [0.3, 0.42, 0.4, 0.38], wolga: [0.36, 0.48, 0.38, 0.5], wolgabock: [0.36, 0.48, 0.38, 0.5],
  golf: [0.29, 0.45, 0.34, 0.57], stufenheck: [0.36, 0.46, 0.36, 0.6], sprinter: [0.31, 0.37, 0.39, 0.36], iveco: [0.31, 0.345, 0.27, 0.23],
  polizei: [0.34, 0.5, 0.27, 0.62], feuerwehr: [0.345, 0.27, 0.385, 0.36], rtw: [0.33, 0.25, 0.36, 0.28], bus: [0.3, 0.2, 0.36, 0.28],
  unimog: [0.34, 0.33, 0.3, 0.31], leopard: [0.36, 0.55, 0.4, 0.42], marder: [0.265, 0.44, 0.26, 0.56],
};
// 0.98.3 Militärfahrzeuge: feste Maße in m [Abstand zur Mitte vorn, Höhe vorn, Abstand hinten, Höhe hinten] statt Anteilen der Modellbox (die enthielt Turm und Rohr – die Lichter
// schwebten am Turm bzw. an der Rohrspitze, Gregor 6.12.: „leuchten nachts aus dem Nichts“). Mit kl/kv (gemeinsam/fahrzeuge.mjs) sitzen sie an der Wannenfront bzw. am Wannenheck.
export const LAMPEN_FEST = { leopard: [1.4, 1.15, 1.4, 1.25], bueffel: [1.42, 1.68, 1.45, 1.27], pzh: [1.3, 1.1, 1.3, 1.3], kamaz: [1.0, 1.0, 1.0, 1.1], boxer: [1.05, 1.5, 1.05, 1.6], skyranger: [1.05, 1.5, 1.05, 1.6] };
export const LAMPEN_TIEFE = { bueffel: [3.34, -4.14] };   // z vorn, z hinten (m), wo die Lampen nicht an der Wannenfront sitzen: beim Büffel hinter und über dem Räumschild
export const LAMPEN_VORGABE = [0.36, 0.42, 0.36, 0.45];

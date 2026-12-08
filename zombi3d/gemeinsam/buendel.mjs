// Ausrüstungsbündel (0.26.0): wer im Safehouse neu startet, lässt seine Ausrüstung dort liegen, wo er gefallen ist. Reichweite zum Zurückholen: Server UND Client.
export const BUENDEL_REICHWEITE = 1.8;   // m zum Zurückholen (E bzw. Handy-Knopf)

// Liegt das Bündel b ({ x, z, e }) in Reichweite der Figur an (x, z, eb)? Gleiches Geschoss ohne Wand dazwischen; auf einer Treppe zählt das Geschoss nicht.
export function buendelErreichbar(kollision, b, x, z, eb = 0, zuschlag = 0) {
  if (Math.hypot(b.x - x, b.z - z) > BUENDEL_REICHWEITE + zuschlag) return false;
  if (b.e === eb) return kollision.sichtfrei(x, z, b.x, b.z, eb);
  const innen = kollision.innen, k = innen ? innen.hausAn(b.x, b.z) : -1, T = k >= 0 ? innen.haeuser[k].treppe : null;
  return !!T && innen.fortschritt(T, b.x, b.z) !== null && innen.fortschritt(T, x, z) !== null;
}

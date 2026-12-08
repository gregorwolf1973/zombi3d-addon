// P3: Aufleveln (Server UND Client), wie im 2D-Vorbild zombies-addon/zombies/server/faehigkeiten.mjs: Punkte werden zu Erfahrung, je Stufe gibt es einen
// Fähigkeitspunkt; er kommt auf die Grundstärke des gespielten Helden (gemeinsam/faehigkeiten.mjs), je Fähigkeit höchstens MAX_STUFE.
import { FAEHIGKEIT_IDS, MAX_STUFE, HELD_STUFEN } from './faehigkeiten.mjs';

export const MAX_LEVEL = 50, XP_BASIS = 100;
// Erfahrung, die von Stufe L zu L+1 nötig ist
export const xpFuerAufstieg = (level, basis = XP_BASIS) => Math.round(basis * Math.pow(Math.max(1, level), 1.5));
// { level, im (Erfahrung in dieser Stufe), bis (nötig; 0 = Höchststufe) }
export function fortschritt(xp, basis = XP_BASIS) {
  let level = 1, rest = Math.max(0, Math.floor(Number(xp) || 0));
  while (level < MAX_LEVEL && rest >= xpFuerAufstieg(level, basis)) { rest -= xpFuerAufstieg(level, basis); level++; }
  return { level, im: rest, bis: level >= MAX_LEVEL ? 0 : xpFuerAufstieg(level, basis) };
}
// verfügbare Punkte insgesamt: je Stufe einer, höchstens `max` (Verwaltung)
export const punkteGesamt = (level, max) => Math.max(0, Math.min(Math.floor(max), level - 1));
const zahl = v => Math.max(0, Math.min(MAX_STUFE, Math.floor(Number(v) || 0)));
// gespeicherte Zusatzstufen auf das Erlaubte kürzen (zuerst die hinteren Fähigkeiten)
export function plusBegrenzt(plus, gesamt) {
  let frei = Math.max(0, gesamt);
  return Object.fromEntries(FAEHIGKEIT_IDS.map(id => { const n = Math.min(zahl(plus?.[id]), frei); frei -= n; return [id, n]; }));
}
export const verteilt = plus => FAEHIGKEIT_IDS.reduce((a, id) => a + (plus?.[id] ?? 0), 0);
// Darf der Held `held` in `id` noch eine Stufe bekommen?
export const darfSteigen = (held, plus, id) => FAEHIGKEIT_IDS.includes(id) && (HELD_STUFEN[held]?.[id] ?? 0) + (plus?.[id] ?? 0) < MAX_STUFE;

// Eine Bewegungs-Eingabe auf einen Spielerzustand anwenden – DIESELBE Funktion auf dem Server (maßgeblich) und im Client (Vorhersage).
// zustand: { x, z, blick, anim, ebene, tempoF, druck, hingelegt }; druck = Zeit (s), die der Spieler gegen ein niedriges Möbel läuft; eingabe: { dx, dz, s (0 gehen, 1 rennen, 2 hingelegt), b (Blickwinkel), d (Dauer in s) }
import { KLETTER_TEMPO } from './zaeune.mjs';
import { NIEDRIG_TEMPO } from './kollision.mjs';
import { TEMPO_GEHEN, TEMPO_RENNEN, TEMPO_KRIECHEN, EINGABE_MAX_D, KOERPER_RADIUS } from './regeln.mjs';

const TEILSCHRITT = 0.2;
export const STEIG_ZEIT = 0.3;    // s: so lange gegen ein niedriges Möbel (bis STEIG_MAX_H) laufen, dann steigt man hinüber
export const STEIG_TEMPO = 0.5;   // Geschwindigkeit auf dem Möbel (Anteil)
const STEIG_NUR = Object.freeze({ steig: 1, nied: true }), STEIG_ALLE = Object.freeze({ steig: 2, nied: true }), NIED = Object.freeze({ nied: true }), LIEGEND = Object.freeze({ liegt: true });   // liegend: unter Fahrzeugen mit Bodenfreiheit durch (0.96.0)   // 0.96.0 Gregor: nied = niedrige Büsche/Bäume übersteigen (Kollision.blockiert)   // m, damit auch schnelles Laufen nie durch eine Wand springt

export function bewegeSpieler(zustand, e, kollision, d = e.d) {
  d = Math.min(Math.max(d, 0), EINGABE_MAX_D);
  let dx = Number(e.dx) || 0, dz = Number(e.dz) || 0;
  const l = Math.hypot(dx, dz);
  zustand.blick = Number.isFinite(e.b) ? e.b : zustand.blick;
  const liegt = zustand.hingelegt = e.s === 2;   // 0.75.0 hingelegt: kriecht langsam, steigt über nichts
  if (l < 0.01) { zustand.anim = liegt ? 'liegen' : 'stehen'; zustand.druck = 0; return zustand; }
  dx /= l; dz /= l;                                   // immer volle Geschwindigkeit, nie schneller bei Diagonale
  const lauf = !!e.s && !liegt, v = (liegt ? TEMPO_KRIECHEN : lauf ? TEMPO_RENNEN : TEMPO_GEHEN) * (zustand.tempoF ?? 1) * (zustand.infektF ?? 1);   // tempoF: Stärke „Tempo“ des Helden (gemeinsam/faehigkeiten.mjs)
  const weg = v * d, n = Math.max(1, Math.ceil(weg / TEILSCHRITT)), sw = weg / n;
  for (let i = 0; i < n; i++) {
    const eb = zustand.ebene ?? 0, x0 = zustand.x, z0 = zustand.z;
    // Drübersteigen: Auf einem niedrigen Möbel halbes Tempo; wer STEIG_ZEIT lang dagegen läuft, darf hinauf (Zustand `druck` rechnen Server und Client gleich).
    // Der Fensterrahmen, Barrikaden und Wände sperren weiter (nur Möbelstücke mit `steig` zählen)
    const auf = !!kollision.steigAuf && kollision.steigAuf(x0, z0, KOERPER_RADIUS, eb), s2 = kollision.zaunKlettern?.(x0, z0, eb) ? sw * KLETTER_TEMPO : !liegt && kollision.niedrigKlettern?.(x0, z0, eb) ? sw * NIEDRIG_TEMPO : auf ? sw * STEIG_TEMPO : sw, tx = x0 + dx * s2, tz = z0 + dz * s2;
    [zustand.x, zustand.z] = kollision.bewege(x0, z0, tx, tz, KOERPER_RADIUS, eb, auf ? STEIG_NUR : (zustand.druck ?? 0) >= STEIG_ZEIT ? STEIG_ALLE : liegt ? LIEGEND : NIED);
    if (kollision.niedrigVoraus && !auf && Math.hypot(zustand.x - x0, zustand.z - z0) < s2 * 0.5 && kollision.niedrigVoraus(tx, tz, KOERPER_RADIUS, eb)) zustand.druck = (zustand.druck ?? 0) + d / n;
    else zustand.druck = 0;
    zustand.ebene = kollision.ebeneNach ? kollision.ebeneNach(zustand.x, zustand.z, eb) : eb;   // M4b: Treppe wechselt das Geschoss
  }
  zustand.anim = liegt ? 'kriechen' : lauf ? 'rennen' : 'gehen';
  return zustand;
}

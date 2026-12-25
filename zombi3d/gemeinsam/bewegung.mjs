// Eine Bewegungs-Eingabe auf einen Spielerzustand anwenden – DIESELBE Funktion auf dem Server (maßgeblich) und im Client (Vorhersage).
// zustand: { x, z, blick, anim, ebene, tempoF, druck, hingelegt }; druck = Zeit (s), die der Spieler gegen ein niedriges Möbel läuft; eingabe: { dx, dz, s (0 gehen, 1 rennen, 2 hingelegt, 3 schleichen, 4 geduckt), b (Blickwinkel), d (Dauer in s) }
import { KLETTER_TEMPO } from './zaeune.mjs';
import { NIEDRIG_TEMPO } from './kollision.mjs';
import { schlammFaktor } from './schlamm.mjs';
import { TEMPO_GEHEN, TEMPO_RENNEN, TEMPO_KRIECHEN, TEMPO_SCHLEICHEN, TEMPO_DUCKEN, EINGABE_MAX_D, KOERPER_RADIUS } from './regeln.mjs';
import { SPIELER_LAGE_S, LAGE_GLEIT, SPIELER_HUEFTE, lageGleitAnteil } from './lagezeiten.mjs';

const TEILSCHRITT = 0.2;
export const STEIG_ZEIT = 0.15;   // 24.12. vorher 0,3; s: so lange gegen ein niedriges Möbel (bis STEIG_MAX_H) laufen, dann steigt man hinüber
export const STEIG_TEMPO = 0.75;   // 24.12. vorher 0,5; Geschwindigkeit auf dem Möbel (Anteil)
const STEIG_NUR = Object.freeze({ steig: 1, nied: true }), STEIG_ALLE = Object.freeze({ steig: 2, nied: true }), NIED = Object.freeze({ nied: true }), SCHLEICH = Object.freeze({ nied: true, geduckt: true }), LIEGEND = Object.freeze({ liegt: true });   // liegend: unter Fahrzeugen mit Bodenfreiheit durch (0.96.0)   // 0.96.0 Gregor: nied = niedrige Büsche/Bäume übersteigen (Kollision.blockiert)   // m, damit auch schnelles Laufen nie durch eine Wand springt

// 0.99.150 Gregor 11.12. („Gleiten beim Aufstehen und Hinlegen auch für Spielfiguren beheben“): Hinlegen und Aufstehen (Bewegungsaufnahme, client/lagewechsel.mjs) verschieben
// den Standort um LAGE_GLEIT[art] × SPIELER_HUEFTE (gemeinsam/lagezeiten.mjs), verteilt wie die Aufnahme – Füße und Knie bleiben dabei am Platz, beim Aufstehen steht man
// danach über den Füßen (~0,5 m hinter der Liegestelle), beim Hinlegen liegt die Hüfte ~0,66 m vor dem alten Standort. zustand.lgw = { art, u (0…1) }; wer mittendrin
// umentscheidet, macht wie der Clip an der gespiegelten Stelle weiter; wer losläuft (Aufstehen im Laufschritt), verschiebt nicht. Nie durch Wände (Kollision.bewege).
const LIEGE_ANIM = new Set(['liegen', 'kriechen']);
export function lageGleitStart(zustand, liegt) {
  const alt = zustand.lgw, art = liegt ? 'ab' : 'auf';
  zustand.lgw = { art, u: alt && alt.art !== art ? 1 - alt.u : 0 };
}
export function lageGleiten(zustand, d, kollision, laeuft) {
  const g = zustand.lgw; if (laeuft) { zustand.lgw = null; return; }
  const u1 = Math.min(1, g.u + d / SPIELER_LAGE_S[g.art]), s = (lageGleitAnteil(u1) - lageGleitAnteil(g.u)) * SPIELER_HUEFTE, v = LAGE_GLEIT[g.art];
  g.u = u1; if (u1 >= 1) zustand.lgw = null;
  if (s <= 0) return;
  const sb = Math.sin(zustand.blick ?? 0), cb = Math.cos(zustand.blick ?? 0), gx = v[0] * s, gz = v[1] * s, eb = zustand.ebene ?? 0;   // Figurrahmen → Welt wie client/lagewechsel.mjs
  [zustand.x, zustand.z] = kollision.bewege(zustand.x, zustand.z, zustand.x + gx * cb + gz * sb, zustand.z - gx * sb + gz * cb, KOERPER_RADIUS, eb, LIEGEND);
}

export function bewegeSpieler(zustand, e, kollision, d = e.d) {
  d = Math.min(Math.max(d, 0), EINGABE_MAX_D);
  let dx = Number(e.dx) || 0, dz = Number(e.dz) || 0;
  const l = Math.hypot(dx, dz);
  zustand.blick = Number.isFinite(e.b) ? e.b : zustand.blick;
  const war = zustand.hingelegt, liegt = zustand.hingelegt = e.s === 2;   // 0.75.0 hingelegt: kriecht langsam, steigt über nichts
  if (war !== undefined && liegt !== !!war && !!war === LIEGE_ANIM.has(zustand.anim)) lageGleitStart(zustand, liegt);   // nur aus echter Lage (nicht nach Fahrzeug, am Boden)
  if (zustand.lgw) lageGleiten(zustand, d, kollision, l >= 0.01);
  const duckt = zustand.geduckt = e.s === 4;   // 24.12. ducken: im Stand auf einem Knie, sonst gebückt gehen – leise wie Schleichen, kleineres Ziel (server/gegner_ki.mjs geduckt)
  const leise = zustand.schleicht = e.s === 3 || duckt;   // 0.99.80 schleichen: halbes Gehtempo, Animation „gehen“ (Beine langsamer), später bemerkt (server/gegner_ki.mjs, zombie_ki.mjs)
  if (l < 0.01) { zustand.anim = liegt ? 'liegen' : 'stehen'; zustand.druck = 0; return zustand; }
  dx /= l; dz /= l;                                   // immer volle Geschwindigkeit, nie schneller bei Diagonale
  const lauf = !!e.s && !liegt && !leise, v = (liegt ? TEMPO_KRIECHEN : lauf ? TEMPO_RENNEN : duckt ? TEMPO_DUCKEN : leise ? TEMPO_SCHLEICHEN : TEMPO_GEHEN) * (zustand.tempoF ?? 1) * (zustand.infektF ?? 1);   // tempoF: Stärke „Tempo“ des Helden (gemeinsam/faehigkeiten.mjs)
  const weg = v * d, n = Math.max(1, Math.ceil(weg / TEILSCHRITT)), sw = weg / n;
  for (let i = 0; i < n; i++) {
    const eb = zustand.ebene ?? 0, x0 = zustand.x, z0 = zustand.z;
    // Drübersteigen: Auf einem niedrigen Möbel halbes Tempo; wer STEIG_ZEIT lang dagegen läuft, darf hinauf (Zustand `druck` rechnen Server und Client gleich).
    // Der Fensterrahmen, Barrikaden und Wände sperren weiter (nur Möbelstücke mit `steig` zählen)
    const swS = eb ? sw : sw * schlammFaktor(kollision, x0, z0);   // 19.12. nasser Schlamm bremst (gemeinsam/schlamm.mjs, nur LVL2)
    const auf = !!kollision.steigAuf && kollision.steigAuf(x0, z0, KOERPER_RADIUS, eb), s2 = kollision.zaunKlettern?.(x0, z0, eb) ? swS * KLETTER_TEMPO : !liegt && kollision.niedrigKlettern?.(x0, z0, eb) ? swS * NIEDRIG_TEMPO : auf ? swS * STEIG_TEMPO : swS, tx = x0 + dx * s2, tz = z0 + dz * s2;
    const hopt = auf ? STEIG_NUR : !liegt && (e.sp || (zustand.druck ?? 0) >= STEIG_ZEIT) ? STEIG_ALLE : liegt ? LIEGEND : leise ? SCHLEICH : NIED;   // 20.12. Leertaste: sofort hinaus- bzw. hinübersteigen
    // 20.12. Gregor „ich will hineinfallen oder springen“: Ein Schritt abwärts in Graben oder Trichter ist nie von der Erdwand gesperrt (die prüfte nur den Höhensprung zum Umfang,
    // also auch die Kante hinter einem), nur von allem anderen (Häuser, Zäune, Bäume …)
    const ew = !eb && kollision.erdwerke, runter = !!ew && !!kollision.ohneErdwerke && ew.da(tx, tz) && ew.hoehe(tx, tz) < ew.hoehe(x0, z0) - 0.02 && !kollision.ohneErdwerke(tx, tz, KOERPER_RADIUS, eb, hopt);
    [zustand.x, zustand.z] = runter ? [tx, tz] : kollision.bewege(x0, z0, tx, tz, KOERPER_RADIUS, eb, hopt);
    if (kollision.niedrigVoraus && !auf && Math.hypot(zustand.x - x0, zustand.z - z0) < s2 * 0.5 && kollision.niedrigVoraus(tx, tz, KOERPER_RADIUS, eb)) zustand.druck = (zustand.druck ?? 0) + d / n;
    else zustand.druck = 0;
    zustand.ebene = kollision.ebeneNach ? kollision.ebeneNach(zustand.x, zustand.z, eb) : eb;   // M4b: Treppe wechselt das Geschoss
  }
  zustand.anim = liegt ? 'kriechen' : lauf ? 'rennen' : 'gehen';
  return zustand;
}

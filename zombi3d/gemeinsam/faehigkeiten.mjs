// Stärken der Helden (Server UND Client), nach dem 2D-Vorbild zombies-addon/zombies/server/faehigkeiten.mjs: sieben Fähigkeiten in Stufen 0–5 mit denselben Wirkungen.
// Jeder Held hat feste Grundstufen mit derselben Punktsumme (PUNKTE), passend zur Figur. Ein Stand ist { s: { zielen, tempo, … } }; Aufleveln (später) zählt Stufen dazu
// (heldStand mit `plus`, höchstens MAX_STUFE). „Tragen“ bringt wie im 2D-Spiel erst ab Stufe 3 (und 5) einen Platz, darum stehen die Grundwerte dort auf 0 oder 3.
import { GESICHT_HELDEN, heldBasis } from './bwgesichter.mjs';
export const MAX_STUFE = 5;
export const PUNKTE = 12;

export const FAEHIGKEITEN = [
  { id: 'zielen', name: 'Zielen', symbol: '🎯', text: 'Chance, beim Schießen keine Munition zu verbrauchen' },
  { id: 'tempo', name: 'Tempo', symbol: '🏃', text: 'schneller gehen und rennen' },
  { id: 'leben', name: 'Zähigkeit', symbol: '❤️', text: 'Bisse und Treffer wirken schwächer' },
  { id: 'ausdauer', name: 'Ausdauer', symbol: '🥫', text: 'Durst und Hunger sinken langsamer' },
  { id: 'leise', name: 'Leise', symbol: '🤫', text: 'Zombies hören dich weniger weit' },
  { id: 'sanitaeter', name: 'Sanitäter', symbol: '🩺', text: 'schneller aufhelfen, Verbände heilen mehr' },
  { id: 'tragen', name: 'Tragen', symbol: '🎒', text: 'mehr Inventarplätze (ab Stufe 3 und 5)' },
];
export const FAEHIGKEIT_IDS = FAEHIGKEITEN.map(f => f.id);

//                  zielen tempo leben ausdauer leise sanitaeter tragen
const TABELLE = {
  susi:     [2, 1, 1, 2, 2, 4, 0],
  lea:      [1, 3, 1, 1, 4, 2, 0],
  jana:     [0, 4, 2, 4, 2, 0, 0],
  kim:      [2, 0, 0, 3, 2, 2, 3],
  rb_polizistin: [2, 0, 1, 2, 0, 4, 3],
  romy:     [3, 2, 2, 2, 3, 0, 0],
  greta:    [4, 1, 3, 1, 0, 0, 3],
  ronny:    [2, 3, 2, 2, 3, 0, 0],
  kai:      [0, 3, 0, 2, 4, 0, 3],
  finn:     [2, 3, 0, 2, 2, 3, 0],
  rb_sanitaeter: [2, 2, 4, 4, 0, 0, 0],
  rb_monteur: [3, 0, 3, 2, 0, 1, 3],
  rb_lieferant: [2, 0, 4, 2, 0, 1, 3],
  matt:     [3, 0, 3, 3, 0, 0, 3],
  lis:      [2, 3, 2, 2, 2, 1, 0],
  sam:      [0, 2, 0, 3, 3, 1, 3],
  shaun:    [2, 0, 3, 3, 1, 3, 0],
  bw_m5:    [4, 3, 2, 2, 1, 0, 0],
  bw_m6:    [2, 2, 3, 1, 1, 0, 3],
  bw_f1:    [4, 1, 1, 1, 2, 0, 3],
  bw_f2:    [2, 1, 2, 1, 0, 3, 3],
  soldat:   [4, 1, 2, 2, 0, 0, 3],
  rb_bau: [2, 3, 0, 1, 3, 0, 3],
  rb_feuerwehr: [3, 0, 4, 1, 0, 1, 3],
  rb_polizist: [3, 2, 3, 0, 2, 2, 0],
  lena:     [0, 0, 2, 4, 3, 3, 0],
  mara:     [2, 4, 0, 3, 3, 0, 0],
  // Krieg: N-Soldaten, bw_a2 und Zivilisten der Stadt (je 12 Punkte)
  g_s1:     [4, 2, 2, 2, 2, 0, 0],
  g_s2:     [3, 3, 3, 3, 0, 0, 0],
  g_s3:     [3, 0, 3, 2, 0, 1, 3],
  g_s4:     [4, 1, 1, 2, 4, 0, 0],
  g_s5:     [2, 2, 2, 3, 1, 2, 0],
  bw_a2:    [3, 2, 2, 2, 3, 0, 0],
  mz_mann_polo: [1, 2, 2, 1, 0, 3, 3],
  mz_mann_sakko: [0, 1, 1, 4, 3, 0, 3],
  mz_mann_weste: [2, 1, 3, 2, 1, 0, 3],
  mz_mann_shirt: [1, 4, 1, 3, 3, 0, 0],
  mz_mann_jeansjacke: [2, 3, 2, 1, 3, 1, 0],
  mz_mann_pullunder: [0, 1, 2, 3, 2, 4, 0],
  mz_frau_bluse: [1, 2, 0, 3, 2, 4, 0],
  mz_frau_pulli: [2, 4, 1, 1, 3, 1, 0],
  mz_frau_lederjacke: [3, 2, 2, 1, 4, 0, 0],
  mz_frau_strickjacke: [0, 1, 2, 4, 2, 3, 0],
  mz_frau_kapuze: [2, 3, 0, 2, 4, 1, 0],
  mz_frau_cardigan: [1, 0, 3, 3, 2, 0, 3],
};
export const HELD_STUFEN = Object.fromEntries(Object.entries(TABELLE).map(([h, w]) => [h, Object.fromEntries(FAEHIGKEIT_IDS.map((id, i) => [id, w[i]]))]));
for (const n of GESICHT_HELDEN) HELD_STUFEN[n] ??= HELD_STUFEN[heldBasis(n).figur];   // 1.0 Gesichtshelden: Stärken ihrer Grundfigur

const begrenzt = v => Math.max(0, Math.min(MAX_STUFE, v | 0));
// Stand eines Helden: Grundstufen + plus (spätere Level-Punkte); an = false (Verwaltung: Stärken aus) oder unbekannter Held: alles 0
export function heldStand(held, an = true, plus = {}) {
  const grund = an ? HELD_STUFEN[held] : null;
  return { s: Object.fromEntries(FAEHIGKEIT_IDS.map(id => [id, grund ? begrenzt(grund[id] + (plus[id] | 0)) : 0])) };
}

// ---------- Wirkungen (Stufe 0 = Verhalten ohne Stärken), Werte wie im 2D-Spiel ----------
const stufe = (st, id) => begrenzt(st?.s?.[id]);
export const wirkung = {
  schussFrei: st => 0.08 * stufe(st, 'zielen'),                 // Chance, keine Munition zu verbrauchen
  tempo: st => 1 + 0.04 * stufe(st, 'tempo'),                   // Faktor aufs Lauftempo
  schadenFaktor: st => 1 / (1 + 0.1 * stufe(st, 'leben')),      // Faktor auf erlittenen Schaden
  verbrauch: st => 1 - 0.1 * stufe(st, 'ausdauer'),             // Faktor auf Durst/Hunger-Verbrauch
  hoerweite: st => 1 - 0.08 * stufe(st, 'leise'),               // Faktor auf die Hörweite der Zombies
  heilen: st => 1 + 0.15 * stufe(st, 'sanitaeter'),             // Faktor auf Aufhelf-Tempo und Heilmenge
  plaetze: st => (stufe(st, 'tragen') >= 5 ? 2 : stufe(st, 'tragen') >= 3 ? 1 : 0),   // zusätzliche Inventarplätze
};

// Wirkung als kurzer Text für die Heldenwahl, z. B. „+16 % Tempo“; '' bei keiner Wirkung
export function wirkungText(id, st) {
  const p = v => Math.round(v * 100);
  const w = { zielen: [p(wirkung.schussFrei(st)), v => `${v} % Schüsse gratis`], tempo: [p(wirkung.tempo(st) - 1), v => `+${v} % Tempo`],
    leben: [p(1 - wirkung.schadenFaktor(st)), v => `−${v} % Schaden`], ausdauer: [p(1 - wirkung.verbrauch(st)), v => `−${v} % Verbrauch`],
    leise: [p(1 - wirkung.hoerweite(st)), v => `−${v} % Hörweite`], sanitaeter: [p(wirkung.heilen(st) - 1), v => `+${v} % Heilen`],
    tragen: [wirkung.plaetze(st), v => `+${v} ${v === 1 ? 'Platz' : 'Plätze'}`] }[id];
  return w && w[0] > 0 ? w[1](w[0]) : '';
}

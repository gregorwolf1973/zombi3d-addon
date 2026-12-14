// 12.12. Gregor: Grabenkampf-Ausbildung am Übungsgraben (gemeinsam/graben.mjs) – „Vorgehen im Graben Theorie, ein Kampf 2 gegen 2. Fehlende Mitspieler werden
// mit Bots aufgefüllt. Gehen hintereinander, Hintermann an Schulter zum Decken, Blick immer wieder nach oben zu Drohnen.“
// Drei Stufen an der Grabentafel bei Brandl: G1 Vorgehen zu zweit (Pappkameraden hinter den Ecken), G2 Drohnenwachsamkeit (Deckung unter dem Netz
// bzw. in einer Nische), G3 Kampf 2 gegen 2 mit Duellsimulator (Treffer = ausgeschieden, kein Schaden). Der Ablauf läuft im Server (server/grabenkampf.mjs);
// hier nur Reines: Routen im Graben, Stufen, Aufstellung der Scheiben, Bewertung. Ortsangaben in Bahnkoordinaten (e vorn, q links) wie gemeinsam/graben.mjs.
import { GRABEN_LINIEN, KAMPFSTAENDE, NISCHEN, GRABEN_TAFEL } from './graben.mjs';

export const GK = Object.freeze({
  reichweite: 4,          // m um die Grabentafel: Menü
  abbruch: 70,            // m von der Tafel: weiter weg endet die Übung
  abstand: 0.68,          // m: so dicht folgt der Hintermann (Hand auf der Schulter, Armlänge)
  schulter: 1.25,         // m: bis zu diesem Abstand liegt die Hand auf der Schulter
  zeit: { 1: 150, 2: 180, 3: 150 },   // s je Stufe
  drohneN: 3, drohneFlug: 8, drohneAnfang: [7, 13], drohnePause: [9, 16], drohneNah: 9,   // G2: drei Drohnen, je 8 s Anflug; Abstand zur nächsten Deckung höchstens 9 m (Weg im Graben)
  aufstellen: 20, aufstellenMax: 40, startNah: 3,   // G3: so lange können andere beitreten; Menschen an ihrem Eingang (m)
  reaktion: [0.45, 0.95], eckePause: [1.2, 2.2], sichtWeg: 1.5, fehler: 0.03,      // G3-Bots: Reaktionszeit, Halt an Ecken, Wartezeit ohne Sicht (s), Zielfehler
});
export const GK_STUFEN = Object.freeze([
  { stufe: 1, id: 'vorgehen' },
  { stufe: 2, id: 'drohne' },
  { stufe: 3, id: 'kampf' },
]);
export const GK_ANZAHL = GK_STUFEN.length;
export const gkFrei = (stufe, beste) => stufe >= 1 && stufe <= GK_ANZAHL && stufe <= (beste ?? 0) + 1;

// ---------- Routen (Mittellinien) ----------
const H = GRABEN_LINIEN[0].p, AST = GRABEN_LINIEN[1].p;   // Hauptgraben A (links, e klein) → B; Verbindungsgraben vom Knick P3 hangauf
export const ROUTE_HAUPT = Object.freeze(H.map(p => [...p]));
export const ROUTE_RUECK = Object.freeze([...H].reverse().map(p => [...p]));
export const ROUTE_AST = Object.freeze([AST[1], ...H.slice(0, 5).reverse()].map(p => [...p]));   // vom Ende des Verbindungsgrabens über P3 nach A
export const routeLaenge = p => p.slice(1).reduce((s, b, i) => s + Math.hypot(b[0] - p[i][0], b[1] - p[i][1]), 0);
// Punkt bei Bogenlänge s (geklemmt): [e, q, ue, uq] mit Richtung des Abschnitts
export function routePunkt(p, s) {
  let rest = Math.max(0, s);
  for (let i = 0; i + 1 < p.length; i++) {
    const a = p[i], b = p[i + 1], L = Math.hypot(b[0] - a[0], b[1] - a[1]), ue = (b[0] - a[0]) / L, uq = (b[1] - a[1]) / L;
    if (rest <= L || i + 2 === p.length) { const t = Math.min(rest, L); return [a[0] + ue * t, a[1] + uq * t, ue, uq]; }
    rest -= L;
  }
  return [p[0][0], p[0][1], 1, 0];
}
// nächster Punkt der Route zu (e, q): { s, d }
export function routeS(p, e, q) {
  let best = { s: 0, d: Infinity }, s0 = 0;
  for (let i = 0; i + 1 < p.length; i++) {
    const a = p[i], b = p[i + 1], L = Math.hypot(b[0] - a[0], b[1] - a[1]), ue = (b[0] - a[0]) / L, uq = (b[1] - a[1]) / L;
    const t = Math.max(0, Math.min(L, (e - a[0]) * ue + (q - a[1]) * uq)), d = Math.hypot(e - a[0] - ue * t, q - a[1] - uq * t);
    if (d < best.d - 1e-9) best = { s: s0 + t, d };
    s0 += L;
  }
  return best;
}
// Bogenlängen der Knicke (ohne Anfang und Ende): dort halten Bots kurz und sichern
export const routeEcken = p => { const r = []; let s = 0; for (let i = 1; i + 1 < p.length; i++) { s += Math.hypot(p[i][0] - p[i - 1][0], p[i][1] - p[i - 1][1]); r.push(s); } return r; };

// Eingänge (oben an den Rampen, ein Stück draußen): Team A links, Team B rechts und am Verbindungsgraben
const raus = (p, m) => { const a = p[0], b = p[1], L = Math.hypot(b[0] - a[0], b[1] - a[1]); return [a[0] - (b[0] - a[0]) / L * m, a[1] - (b[1] - a[1]) / L * m]; };
export const GK_START = Object.freeze({
  a1: raus(ROUTE_HAUPT, 1), a2: raus(ROUTE_HAUPT, 2),
  b1: raus(ROUTE_RUECK, 1), b2: raus(ROUTE_AST, 1),
});
export const GK_ROUTE = Object.freeze({ a1: ROUTE_HAUPT, a2: ROUTE_HAUPT, b1: ROUTE_RUECK, b2: ROUTE_AST });
export const GK_PLAETZE = Object.freeze(['a1', 'a2', 'b1', 'b2']);
export const gkTeam = platz => platz[0];

// ---------- G1: Pappkameraden hinter den Ecken ----------
// Plätze in den Taschen (Nischen, Kampfstände), am Ende des Verbindungsgrabens und an der Rampe B; „sieht“ = woher man sie zuerst sieht (Drehung der Scheibe)
const P = H.slice(1, 6);   // P0 … P4
export const G1_PLAETZE = Object.freeze([
  { e: NISCHEN[0].e, q: NISCHEN[0].q, sieht: P[0] },
  { e: KAMPFSTAENDE[0].e, q: KAMPFSTAENDE[0].q, sieht: P[1] },
  { e: AST[1][0], q: AST[1][1] - 1.5, sieht: AST[0] },
  { e: NISCHEN[1].e, q: NISCHEN[1].q, sieht: P[3] },
  { e: KAMPFSTAENDE[1].e, q: KAMPFSTAENDE[1].q, sieht: P[3] },
  { e: H.at(-1)[0] - 0.8, q: H.at(-1)[1], sieht: P[4] },
]);
// Bilder auf die Plätze: 13.12. Gregor „Die Zivilisten im Graben weglassen, das ist unrealistisch“ – nur Feinde (rnd bleibt für alte Aufrufe)
export function g1Bilder(rnd = Math.random) { void rnd; return G1_PLAETZE.map(() => 'feind'); }
// Drehung der Scheibe (Weltwinkel wie Figuren: atan2(dx, dz)) – sie schaut zum Punkt „sieht“
export const g1Winkel = (welt, pl) => { const [x, z] = welt(pl.e, pl.q), [sx, sz] = welt(...pl.sieht); return Math.atan2(sx - x, sz - z); };

// ---------- Übung ----------
export function gkNeu(stufe) {
  if (!GK_STUFEN.some(s => s.stufe === stufe)) return null;
  return { stufe, phase: 'erklaerung', t: 0, fehler: null, treffer: 0, feinde: 0, zivil: 0, drohnen: 0, gedeckt: 0, ergebnis: null };
}
// Ergebnis G1: Treffer auf Feinde (alle), keiner auf Zivilisten, am Ausgang angekommen
export function g1Pruefen(u, amEnde) {
  if (u.zivil > 0) return 'zivil';
  if (amEnde) return u.treffer >= u.feinde ? 'bestanden' : 'feind';
  return null;
}
// Ergebnis G2: alle Drohnen gedeckt abgewartet und am Ausgang
export function g2Pruefen(u, amEnde) {
  if (u.drohnen > u.gedeckt) return 'drohne';
  if (amEnde && u.drohnen >= GK.drohneN) return 'bestanden';
  return null;
}
// Ergebnis G3 aus Sicht eines Teams: alle Gegner aus → 'sieg', alle eigenen aus → 'niederlage', sonst null
export function g3Lage(aus, team) {
  const eigen = GK_PLAETZE.filter(p => gkTeam(p) === team), fremd = GK_PLAETZE.filter(p => gkTeam(p) !== team);
  if (fremd.every(p => aus[p])) return 'sieg';
  if (eigen.every(p => aus[p])) return 'niederlage';
  return null;
}
export const gkAusgabe = u => ({ stufe: u.stufe, phase: u.phase, t: Math.round(u.t), zeit: GK.zeit[u.stufe], fehler: u.fehler, ort: u.ort ?? null, treffer: u.treffer, feinde: u.feinde, drohnen: u.drohnen, gedeckt: u.gedeckt, noetig: GK.drohneN, ergebnis: u.ergebnis, team: u.team ?? 'a', plaetze: u.plaetze ?? null, rest: u.rest ?? null });
export { GRABEN_TAFEL };

// Neue Stationen am Schießstand (12.12.2026, Gregor: „Sprengplatz … Handgranaten werfen … Häuserkampf … Training Drohnen fliegen“; Ausbilder Brandl).
// Paket 1+2: Spreng- und Wurfplatz links hinter der Startreihe (dort liegt bis zur Nebenstraße Wiese; rechts der Bahn verläuft die B11):
// eine Wurfwand (zugleich Schutzmauer der Zuschauer), dahinter Zielkreise in 15, 25 und 35 m; um den 25-m-Kreis der Sprengplatz mit Absperrung,
// rot-weißen Ringen (tödlicher Bereich und Splitterbereich der Handgranate), Schildern, einem Wrack und Dummys in verschiedenen Abständen.
// Ortsangaben in Bahnkoordinaten (e die Bahn hinauf ab der Startreihe, q quer, links positiv) wie gemeinsam/schiesslehrer.mjs. Ohne three.js.
import { GRANATE } from './granaten.mjs';
import { DUMMY, DUMMY_FIGUREN } from './dummy.mjs';

export const SP = Object.freeze({
  wand: { e: -22, q: 38, lang: 9, dick: 0.5, hoch: 1.25 },   // Wurfwand quer zur Wurfrichtung (−e: weg von der Bahn)
  ziele: [15, 25, 35], zielR: 2.5,                            // m hinter der Wand; Radius der Zielkreise
  mitte: 25,                                                  // Sprengplatz um den 25-m-Kreis
  absperrung: 14, pfosten: 20,                                // m Radius; Zahl der Pfosten
  tafel: { e: -17.5, q: 46 }, reichweite: 4,                  // Tafel vor der Wand (zur Startreihe hin)
  frei: [{ e0: -70, e1: -14, q0: 24, q1: 56 }, { e0: 15, e1: 25, q0: 22, q1: 41 }],   // Rechtecke ohne Bäume und Büsche: Platz (zwischen Zaun q 54, Schuppen e −64, Erste-Hilfe-Station q 30) und Dummyreihe
  plaetze: [-2.6, 0, 2.6],                                    // Wurfplätze entlang der Wand (quer)
  deckung: 2.6,                                               // m: so nah an der Wand (auf der Zuschauerseite) gilt man als gedeckt
});
// Ringe: tödlich und Splitterbereich der Handgranate (gemeinsam/dummy.mjs splitterWeit)
export const SP_RINGE = Object.freeze([GRANATE.radius, Math.round(GRANATE.radius * DUMMY.splitterWeit * 10) / 10]);
// Dinge um die Mitte: [Abstand m, Richtung ° (0 = zur Wand hin), Art]
export const SP_DINGE = Object.freeze([
  [2, 200, 'dummy'], [4, 70, 'dummy'], [6, 320, 'dummy'], [9, 150, 'dummy'], [11, 30, 'dummy'], [12, 250, 'dummy'],
  [5, 110, 'schild'], [10, 280, 'schild'], [7.5, 0, 'wrack'],
]);

const welt = (m, ux, uz) => (e, q) => ({ x: m.x + ux * e + uz * q, z: m.z + uz * e - ux * q });
export const spBahn = (m, ux, uz) => welt(m, ux, uz);
// im freizuräumenden Rechteck?
export function spFrei(m, ux, uz, x, z) {
  const dx = x - m.x, dz = z - m.z, e = dx * ux + dz * uz, q = dx * uz - dz * ux;
  return SP.frei.some(F => e >= F.e0 && e <= F.e1 && q >= F.q0 && q <= F.q1);
}

// Aufstellung: Wand, Wurfplätze, Zielkreise, Mitte, Dinge, Absperrung, Tafel, Platz Brandls. frei(x, z, r) → ohne Hindernis (nach dem Freiräumen)
export function spAufstellung(m, ux, uz, frei = () => true) {
  const W = welt(m, ux, uz), S = SP, wE = S.wand.e, wQ = S.wand.q;
  const wurf = Math.atan2(-ux, -uz);   // Wurfrichtung: −e
  const wand = { ...W(wE, wQ), w: wurf, lang: S.wand.lang, dick: S.wand.dick, hoch: S.wand.hoch };
  const plaetze = S.plaetze.map(q => ({ ...W(wE + 1.2, wQ + q), blick: wurf }));   // 1,2 m vor der Wand (Zuschauerseite), Blick über die Wand
  const ziele = S.ziele.map(ab => ({ ab, ...W(wE - ab, wQ), r: S.zielR }));
  const mitte = W(wE - S.mitte, wQ);
  const dinge = SP_DINGE.map(([ab, grad, art], i) => {
    const a = grad * Math.PI / 180, e = wE - S.mitte + Math.cos(a) * ab, q = wQ + Math.sin(a) * ab, p = W(e, q);
    return { i, art, ab, ...p, w: Math.atan2(mitte.x - p.x, mitte.z - p.z), fig: art === 'dummy' ? DUMMY_FIGUREN[i % DUMMY_FIGUREN.length] : undefined };
  });
  const pfosten = Array.from({ length: S.pfosten }, (_, i) => { const a = i / S.pfosten * Math.PI * 2; return W(wE - S.mitte + Math.cos(a) * S.absperrung, wQ + Math.sin(a) * S.absperrung); })
    .filter(p => Math.hypot(p.x - wand.x, p.z - wand.z) > S.wand.lang / 2 + 1);   // nicht durch die Wand
  const t = W(S.tafel.e, S.tafel.q), tafel = { ...t, w: Math.atan2(m.x - t.x, m.z - t.z) };
  const fx = Math.sin(tafel.w), fz = Math.cos(tafel.w), lehrer = { x: t.x + fx * 1.0 + fz * 1.4, z: t.z + fz * 1.0 - fx * 1.4 };
  const werfer = W(wE + 0.9, wQ + 4.2);   // Brandl wirft bei der Vorführung vom Rand der Wand
  const ok = [wand, ...plaetze, tafel, lehrer].every(p => frei(p.x, p.z, 0.4));
  return { wand, plaetze, ziele, mitte, dinge, pfosten, tafel, lehrer, werfer, ringe: SP_RINGE, ok };
}

// gedeckt: hinter der Wand (Zuschauerseite, höchstens SP.deckung m davor und nicht seitlich vorbei) oder weiter als der Splitterbereich + 10 m von p
export function hinterWand(sp, x, z) {
  const W = sp.wand, ex = Math.sin(W.w), ez = Math.cos(W.w), dx = x - W.x, dz = z - W.z, vor = dx * ex + dz * ez, quer = dx * ez - dz * ex;
  return vor < 0 && vor > -SP.deckung && Math.abs(quer) <= W.lang / 2 - 0.3;
}
export function imGefahrenbereich(sp, x, z, radius = SP.absperrung) { return Math.hypot(x - sp.mitte.x, z - sp.mitte.z) < radius; }

// Wurfwand als Hindernis (Server- und Client-Kollision der Stand-Welt): versperrt den Weg und hält Splitter auf (sichtfrei – auch Sicht, sie ist 1,25 m hoch;
// im Stand braucht dort niemand Sicht hindurch). Einmal je Kollision.
const wandTrifft = (W, x, z, r) => {
  const ex = Math.sin(W.w), ez = Math.cos(W.w), dx = x - W.x, dz = z - W.z;
  return Math.abs(dx * ex + dz * ez) <= W.dick / 2 + r && Math.abs(dx * ez - dz * ex) <= W.lang / 2 + r;
};
// schneidet die Strecke a→b die Wand (Mittellinie, auf ganzer Länge)?
export function wandZwischen(W, x0, z0, x1, z1) {
  const ex = Math.sin(W.w), ez = Math.cos(W.w), v0 = (x0 - W.x) * ex + (z0 - W.z) * ez, v1 = (x1 - W.x) * ex + (z1 - W.z) * ez;
  if (v0 * v1 > 0 || v0 === v1) return false;
  const t = v0 / (v0 - v1), qx = x0 + (x1 - x0) * t - W.x, qz = z0 + (z1 - z0) * t - W.z;
  return Math.abs(qx * ez - qz * ex) <= W.lang / 2;
}
export function wandEinbauen(k, sp) {
  if (!k || !sp?.wand || k.spWand) return;
  const W = sp.wand; k.spWand = W;
  const blockiert = k.blockiert.bind(k), sichtfrei = k.sichtfrei.bind(k);
  k.blockiert = (x, z, r, eb = 0, hopt = null) => blockiert(x, z, r, eb, hopt) || (!eb && wandTrifft(W, x, z, r ?? 0.35));
  k.sichtfrei = (x0, z0, x1, z1, e0 = 0, e1 = e0) => sichtfrei(x0, z0, x1, z1, e0, e1) && !(e0 === 0 && wandZwischen(W, x0, z0, x1, z1));
}

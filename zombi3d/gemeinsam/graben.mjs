// 12.12. Gregor: Grabenkampf-Ausbildung – „echter“ Graben im Boden am Hangfuß links vom Schießstand (Bauplan zombi3d-quellen/graben/bauplan.png).
// Ortsangaben in Bahnkoordinaten wie gemeinsam/standbuehne.mjs: e entlang der Schussbahn (vorn positiv), q quer (links positiv); die Feindseite ist −q (zur Bahn hin).
// Zickzack aus vier 6-m-Abschnitten mit 90°-Knicken (je Abschnitt höchstens 6 m freies Schussfeld), Rampen an beiden Enden, Verbindungsgraben hangauf.
// Querschnitt nach BW-Feldbefestigung: 1,8 m tief, Sohle 0,7 m, oben 1,0 m (Wände mit Bohlen, leicht geböscht); vorn Brustwehr 0,4 m hinter einer Berme,
// hinten ein flacher Rückenwall. Zwei Kampfstände mit Feuerstufe an den vorderen Knicken, zwei Nischen in der Hangwand (Deckung vor Drohnen), Abschnitt 3 abgedeckt.
// Die Form ist ein Abstandsfeld phi (Abstand zur Mittellinie, Taschen als Kreise): phi < oben = Graben. Server und Client rechnen dasselbe (Höhe, Sicht, Wände);
// der Client schneidet das Gelände mit demselben Feld aus (client/graben.mjs).
export const GRABEN = Object.freeze({
  tiefe: 1.8, sohle: 0.35, oben: 0.5, rampe: 3.5,   // m; sohle/oben = halbe Breite unten/oben
  steigen: 0.8,                                     // höher steigt keine Figur auf einmal (aus dem Graben nur über Rampen und Stufen)
  brust: { h: 0.4, von: 0.8, bis: 2.5 }, rueck: { h: 0.2, von: 0.8, bis: 2.0 }, gang: { h: 0.15, von: 0.7, bis: 1.8 },
  mischen: 0.08,                                    // weicher Übergang der Sohle zwischen Abschnitten (m)
});
// 12.12. zuerst am Hangfuß bei e 0…25, q 84 geplant – dort stehen aber Schuppen und Häuser (im Graben und davor); verlegt an denselben Hang weiter hinten:
// kein Haus näher als 18 m, keins im Schussfeld davor, kein Baum im Graben, Hang dahinter ≈ 4 m hoch, quer zum Graben am flachsten (Suche zombi3d-quellen/graben)
export const GRABEN_ORT = Object.freeze({ e: -48, q: 108 });
const D = 6 / Math.SQRT2, E0 = GRABEN_ORT.e, Q0 = GRABEN_ORT.q;
const P = [[E0, Q0], [E0 + D, Q0 + D], [E0 + 2 * D, Q0], [E0 + 3 * D, Q0 + D], [E0 + 4 * D, Q0]];
// Mittellinien: [Punkte, freie Enden (Rampe) am Anfang/Ende, Art der Wälle]
export const GRABEN_LINIEN = Object.freeze([
  { p: [[E0 - 3.5, Q0], ...P, [E0 + 4 * D + 3.5, Q0]], frei: [true, true], wall: 'brust' },
  { p: [P[3], [P[3][0], P[3][1] + 8]], frei: [false, true], wall: 'gang' },
]);
// Taschen: Kampfstände vor den vorderen Knicken (Feuerstufe), Nischen in der Hangwand; r = Radius der Tasche
export const KAMPFSTAENDE = Object.freeze([[P[2][0], Q0 - 0.75], [P[4][0], Q0 - 0.75]].map(([e, q]) => ({ e, q, r: 0.45 })));
// 13.12. Gregor „die Nischen sind nicht voll mit dem Graben verbunden, ich komme nicht hinein“: Mitte 0,85 m neben der Grabenmitte mit r 0,45 ließ zwischen
// Sohle (bis 0,35 m) und Nischenboden (ab 0,55 m) einen Steg von gut 1 m Höhe stehen. Jetzt 0,6 m mit r 0,5: der Nischenboden (Radius r − (oben − sohle) = 0,35)
// reicht bis 0,25 m an die Mitte heran und geht ohne Stufe in die Sohle über; hinten reicht die Nische 1,1 m von der Grabenmitte in die Hangwand.
const NISCHE_AB = 0.6;
export const NISCHEN = Object.freeze([
  { e: P[1][0], q: P[1][1] + NISCHE_AB, r: 0.5, n: [0, 1] },
  { e: (P[3][0] + P[4][0]) / 2 + NISCHE_AB * Math.SQRT1_2, q: (P[3][1] + P[4][1]) / 2 + NISCHE_AB * Math.SQRT1_2, r: 0.5, n: [Math.SQRT1_2, Math.SQRT1_2] },
]);
export const DECKE = Object.freeze({ linie: 0, abschnitt: 3 });   // Abschnitt 3 (P2 → P3) mit Rundhölzern und Tarnnetz abgedeckt
export const GRABEN_TAFEL = Object.freeze({ e: E0 - 5, q: Q0 - 8 });   // vorn links vor dem Graben, auf der Wiese
const RAND = 3;   // m um die Mittellinien: dort wirkt der Graben (Wälle eingeschlossen)

// Abschnitte als flache Liste { a, b, linie, t0 (Bogenlänge am Anfang), L, n (Normale zur Feindseite −q bzw. ±e) }
function abschnitte() {
  const s = [];
  GRABEN_LINIEN.forEach((l, li) => {
    let t = 0;
    for (let i = 0; i + 1 < l.p.length; i++) {
      const a = l.p[i], b = l.p[i + 1], L = Math.hypot(b[0] - a[0], b[1] - a[1]), u = [(b[0] - a[0]) / L, (b[1] - a[1]) / L];
      let n = [u[1], -u[0]]; if (n[1] > 0 || (n[1] === 0 && n[0] < 0)) n = [-n[0], -n[1]];   // zur Feindseite (−q)
      s.push({ a, b, u, n, L, t0: t, linie: li, nr: i }); t += L;
    }
    l.lang = t;
  });
  return s;
}
const ABSCHNITTE = abschnitte();
const LAENGEN = GRABEN_LINIEN.map(l => l.p.slice(1).reduce((s, b, i) => s + Math.hypot(b[0] - l.p[i][0], b[1] - l.p[i][1]), 0));
export const GRABEN_KASTEN = (() => {
  const alle = [...GRABEN_LINIEN.flatMap(l => l.p), ...KAMPFSTAENDE.map(k => [k.e, k.q]), ...NISCHEN.map(k => [k.e, k.q])];
  return Object.freeze({ e0: Math.min(...alle.map(p => p[0])) - RAND, e1: Math.max(...alle.map(p => p[0])) + RAND, q0: Math.min(...alle.map(p => p[1])) - RAND, q1: Math.max(...alle.map(p => p[1])) + RAND });
})();
// Abschnitte und Taschen in Welt-xz (für den Shader in client/graben.mjs): Abschnitte [ax, az, bx, bz], Taschen [x, z, Zuschlag] (phi = Abstand + Zuschlag)
export function grabenFormWelt(welt) {
  return {
    abschnitte: ABSCHNITTE.map(s => [...welt(...s.a), ...welt(...s.b)]),
    taschen: [...KAMPFSTAENDE, ...NISCHEN].map(k => [...welt(k.e, k.q), GRABEN.oben - k.r]),
  };
}
// nur Geometrie (ohne Gelände): Abstand zur Mittellinie bzw. phi – für Büsche, Gras, Bäume (gemeinsam/schiesslehrer.mjs aufBahn)
export function grabenAbstand(e, q) {
  const K = GRABEN_KASTEN; if (e < K.e0 - 5 || e > K.e1 + 5 || q < K.q0 - 5 || q > K.q1 + 5) return Infinity;
  let m = Infinity;
  for (const s of ABSCHNITTE) { const dx = e - s.a[0], dq = q - s.a[1], t = Math.max(0, Math.min(s.L, dx * s.u[0] + dq * s.u[1])); m = Math.min(m, Math.hypot(dx - s.u[0] * t, dq - s.u[1] * t)); }
  for (const k of [...KAMPFSTAENDE, ...NISCHEN]) m = Math.min(m, Math.hypot(e - k.e, q - k.q) + GRABEN.oben - k.r);
  return m;
}
const glatt = (a, b, x) => { const t = Math.max(0, Math.min(1, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
const buckel = (u, h) => (u <= 0 || u >= 1 ? 0 : h * Math.sin(Math.PI * u) ** 2);

// m = { x, z } Mitte des Stands, (ux, uz) Richtung der Bahn, boden(x, z) Geländehöhe (gelaende.terrainAn)
export function grabenBauen(m, ux, uz, boden) {
  const G = GRABEN, K = GRABEN_KASTEN;
  const welt = (e, q) => [m.x + ux * e + uz * q, m.z + uz * e - ux * q];
  const lokal = (x, z) => { const dx = x - m.x, dz = z - m.z; return [dx * ux + dz * uz, dx * uz - dz * ux]; };
  const bodenEQ = (e, q) => boden(...welt(e, q));
  const tiefeBei = (li, t) => { const l = GRABEN_LINIEN[li], L = LAENGEN[li]; let f = 1; if (l.frei[0]) f = Math.min(f, t / G.rampe); if (l.frei[1]) f = Math.min(f, (L - t) / G.rampe); return G.tiefe * Math.max(0, Math.min(1, f)); };
  // Sohle unter dem Punkt t der Linie: Gelände an der Mittellinie minus Tiefe (stetig, auch an Knicken und am Abzweig)
  const sohleBei = (s, t) => bodenEQ(s.a[0] + s.u[0] * t, s.a[1] + s.u[1] * t) - tiefeBei(s.linie, s.t0 + t);
  const stufeH = KAMPFSTAENDE.map(() => 0);   // Feuerstufe je Kampfstand, unten aus der Brustwehr davor bestimmt
  // alles an (e, q): phi, Sohle F, Wälle w (Höhe über dem Gelände), Bogenlänge t der nächsten Linie, Feuerstufe
  const feld = (e, q) => {
    let dmin = Infinity, best = null; const d = [];
    for (const s of ABSCHNITTE) {
      const dx = e - s.a[0], dq = q - s.a[1], t = Math.max(0, Math.min(s.L, dx * s.u[0] + dq * s.u[1])), ab = Math.hypot(dx - s.u[0] * t, dq - s.u[1] * t);
      d.push([ab, s, t]); if (ab < dmin) { dmin = ab; best = [s, t, (dx - s.u[0] * t) * s.n[0] + (dq - s.u[1] * t) * s.n[1]]; }
    }
    let phi = dmin, stufe = 0;
    KAMPFSTAENDE.forEach((k, i) => { const a = Math.hypot(e - k.e, q - k.q); phi = Math.min(phi, a + G.oben - k.r); stufe = Math.max(stufe, stufeH[i] * glatt(k.r - 0.03, k.r - 0.1, a)); });
    for (const k of NISCHEN) phi = Math.min(phi, Math.hypot(e - k.e, q - k.q) + G.oben - k.r);
    if (dmin > RAND + 0.5 && phi > RAND) return { phi, F: 0, w: 0, t: 0, s: null };
    let sw = 0, F = 0, W = 0;
    for (const [ab, s, t] of d) {
      const g = Math.exp(-(ab - dmin) / G.mischen); if (g < 1e-4) continue;
      const vorn = ((e - s.a[0] - s.u[0] * t) * s.n[0] + (q - s.a[1] - s.u[1] * t) * s.n[1]) >= 0, l = GRABEN_LINIEN[s.linie];
      const art = l.wall === 'brust' ? (vorn ? G.brust : G.rueck) : G.gang;
      sw += g; F += g * sohleBei(s, t); W += g * buckel((phi - art.von) / (art.bis - art.von), art.h);
    }
    return { phi, F: F / sw + stufe, w: W / sw, t: best[0].t0 + best[1], s: best[0], vorn: best[2] };
  };
  const imKasten = (e, q) => e >= K.e0 && e <= K.e1 && q >= K.q0 && q <= K.q1;
  // Höhe der Oberfläche (Sohle, Wand, Gelände + Wälle); oben = Geländehöhe an der Kante (Client: die des Geländenetzes)
  const flaeche = (e, q, oben = bodenEQ(e, q)) => {
    const f = feld(e, q);
    if (f.phi >= G.oben) return { h: oben + f.w, f };
    if (f.phi <= G.sohle) return { h: f.F, f };
    const s = (f.phi - G.sohle) / (G.oben - G.sohle); return { h: f.F + (oben - f.F) * s, f };
  };
  // Feuerstufe: stehend (Auge 1,6 m) gut 0,3 m über der Krone der Brustwehr davor (1,6 m vor der Mitte des Kampfstands); höchstens so hoch, wie man steigen kann
  KAMPFSTAENDE.forEach((k, i) => { const F0 = feld(k.e, k.q).F, krone = flaeche(k.e, k.q - 1.6).h; stufeH[i] = Math.max(0.2, Math.min(G.steigen - 0.05, krone + 0.3 - 1.6 - F0)); });
  const hoehe = (x, z) => { const [e, q] = lokal(x, z); return imKasten(e, q) ? flaeche(e, q, boden(x, z)).h : boden(x, z); };
  // Körper (Radius r) an (x, z): steht ein Punkt seines Umfangs mehr als `steigen` höher als die Mitte, ist der Weg zu (Grabenwand von innen)
  const blockiert = (x, z, r) => {
    const [e, q] = lokal(x, z); if (!imKasten(e, q)) return false;
    const h0 = flaeche(e, q, boden(x, z)).h;
    for (let i = 0; i < 8; i++) { const w = i * Math.PI / 4, xx = x + Math.cos(w) * r, zz = z + Math.sin(w) * r; if (hoehe(xx, zz) > h0 + G.steigen) return true; }
    return false;
  };
  // verdecken Grabenwand oder Wall die Sichtlinie a → b ({ x, y, z })? Nur das Stück im Kasten, in 0,12-m-Schritten; die ersten/letzten 0,25 m zählen nicht
  const verdeckt = (a, b) => {
    const [ea, qa] = lokal(a.x, a.z), [eb, qb] = lokal(b.x, b.z), de = eb - ea, dq = qb - qa;
    let t0 = 0, t1 = 1;
    for (const [p, d, lo, hi] of [[ea, de, K.e0, K.e1], [qa, dq, K.q0, K.q1]]) {
      if (Math.abs(d) < 1e-9) { if (p < lo || p > hi) return false; continue; }
      let u = (lo - p) / d, v = (hi - p) / d; if (u > v) [u, v] = [v, u]; t0 = Math.max(t0, u); t1 = Math.min(t1, v);
    }
    if (t0 >= t1) return false;
    const L = Math.hypot(b.x - a.x, b.z - a.z); if (L < 0.6) return false;
    const rand = 0.25 / L, s0 = Math.max(t0, rand), s1 = Math.min(t1, 1 - rand), schritt = 0.12 / L;
    for (let t = s0; t <= s1; t += schritt) { const x = a.x + (b.x - a.x) * t, z = a.z + (b.z - a.z) * t; if (hoehe(x, z) > a.y + (b.y - a.y) * t + 0.03) return true; }
    return false;
  };
  // steht (x, z) im Graben (unter der Kante)? Für Aufgaben und Drohnen
  const drin = (x, z) => { const [e, q] = lokal(x, z); return imKasten(e, q) && feld(e, q).phi < G.oben; };
  const gedeckt = (x, z) => {   // unter Decke oder in einer Nische (von oben nicht zu sehen)
    const [e, q] = lokal(x, z); if (!imKasten(e, q)) return false;
    for (const k of NISCHEN) if (Math.hypot(e - k.e, q - k.q) < k.r - 0.15) return true;   // 13.12. wirklich in der Nische (≥ 0,25 m aus der Grabenmitte)
    const s = ABSCHNITTE.find(a => a.linie === DECKE.linie && a.nr === DECKE.abschnitt), dx = e - s.a[0], dq = q - s.a[1], t = dx * s.u[0] + dq * s.u[1];
    return t > 0.5 && t < s.L - 0.5 && Math.abs(dx * s.n[0] + dq * s.n[1]) < G.oben;
  };
  return { stufeH, welt, lokal, bodenEQ, feld, flaeche, hoehe, blockiert, verdeckt, drin, gedeckt, imKasten, form: grabenFormWelt(welt), abschnitte: ABSCHNITTE, m, ux, uz };
}

// gelaende.hoeheAn, gelaende.verdeckt und kollision.blockiert um den Graben erweitern (nur in der Weltkopie des Stands bzw. im Stand-Client)
export function grabenEinbauen(gelaende, kollision, g) {
  if (gelaende.graben) return;
  const hAlt = gelaende.hoeheAn.bind(gelaende), vAlt = gelaende.verdeckt.bind(gelaende);
  gelaende.hoeheAn = (x, z, eb = 0) => {
    if (eb) return hAlt(x, z, eb);
    const [e, q] = g.lokal(x, z); return g.imKasten(e, q) ? g.flaeche(e, q, gelaende.terrainAn(x, z)).h : hAlt(x, z, eb);
  };
  gelaende.verdeckt = (a, b) => vAlt(a, b) || g.verdeckt(a, b);
  gelaende.graben = g; g.gelaende = gelaende;
  if (kollision) { const bAlt = kollision.blockiert.bind(kollision); kollision.blockiert = (x, z, r, eb = 0, hopt = null) => bAlt(x, z, r, eb, hopt) || (!eb && !(hopt?.fahrzeug || hopt?.panzer) && g.blockiert(x, z, r ?? 0.3)); }
}

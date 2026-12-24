// Paket 4 der Stationen bei Brandl (12.12.2026, Gregor: „ein kleines Haus bauen im Stil von Schnöggersburg“): Übungshaus für den Häuserkampf rechts hinter
// der Startreihe. Ein Geschoss, Flachdach mit Attika, Betonwände ohne Glas und Türblätter (wie im Übungsdorf), Flur mit vier Räumen.
// Grundriss in Hauskoordinaten: u nach rechts (von vorn gesehen), v in die Tiefe; die Front schaut zur Startreihe.
// Wände sind Strecken mit Öffnungen (Tür: ab Boden, Fenster: ab Brüstung). Eingebaut in die Kollision (uhEinbauen): Wände versperren den Weg (Türen frei),
// halten Kugeln, Sicht und Würfe auf (kollision.strahl – mit Höhe fliegt es durch Fenster und Türen und über das Dach). Ohne three.js.
export const UH = Object.freeze({
  e: -42, q: -16,                     // Mitte in Bahnkoordinaten (e die Bahn hinauf, q links positiv)
  breite: 12, tiefe: 9, hoch: 3.0, attika: 0.45, dick: 0.3,
  tafel: { e: -30, q: -10 }, reichweite: 4,
  frei: { e0: -56, e1: -26, q0: -31, q1: -3 },   // ohne Bäume und Büsche
  tuer: { b: 1.0, h: 2.1 }, fenster: { b: 1.2, unten: 0.9, oben: 2.1 },
});
// Wände [u0, v0, u1, v1, Öffnungen [Mitte entlang der Wand ab (u0, v0), 't' Tür | 'f' Fenster]]
const WAENDE = [
  [0, 0, 12, 0, [[2.2, 'f'], [6, 't'], [9.7, 'f']]],          // Front: Eingang in den Flur
  [12, 0, 12, 9, [[2.5, 'f'], [7, 'f']]],                     // rechts
  [12, 9, 0, 9, [[2.3, 'f'], [6, 't'], [9.8, 'f']]],          // hinten: Hintertür
  [0, 9, 0, 0, [[2.2, 'f'], [6.8, 'f']]],                     // links
  [4.5, 0, 4.5, 9, [[2.2, 't'], [6.8, 't']]],                 // Flur | Räume A, B
  [7.5, 0, 7.5, 9, [[2.5, 't'], [7, 't']]],                   // Flur | Räume C, D
  [0, 4.5, 4.5, 4.5, []],                                     // A | B
  [7.5, 5, 12, 5, []],                                        // C | D
];
// Räume [Name, u0, v0, u1, v1]
export const UH_RAEUME = Object.freeze([['Flur', 4.5, 0, 7.5, 9], ['Raum 1', 0, 0, 4.5, 4.5], ['Raum 2', 0, 4.5, 4.5, 9], ['Raum 3', 7.5, 0, 12, 5], ['Raum 4', 7.5, 5, 12, 9]]);
// Scheiben (Pappkameraden) je Übung: [Raum, u, v, 'feind'] – gegen die Tür gerichtet, an der man hereinkommt (Ecken zuerst!)
// 14.12. Gregor: „da gibt es keine Zivilisten, es herrscht Krieg“ – die beiden Zivil-Scheiben (Raum 1 und 3, Mitte) sind jetzt Feinde
export const UH_SCHEIBEN = Object.freeze([
  [1, 0.8, 0.8, 'feind'], [1, 3.6, 3.7, 'feind'],
  [2, 0.9, 8.2, 'feind'], [2, 3.4, 5.3, 'feind'],
  [3, 11.2, 0.8, 'feind'], [3, 8.4, 4.2, 'feind'],
  [4, 11.1, 8.2, 'feind'],
  [0, 5.2, 8.3, 'feind'],
]);

const welt = (m, ux, uz) => (e, q) => ({ x: m.x + ux * e + uz * q, z: m.z + uz * e - ux * q });
// Hauskoordinaten → Welt
export function uhPunkt(m, ux, uz, u, v) { return welt(m, ux, uz)(UH.e + UH.tiefe / 2 - v, UH.q - UH.breite / 2 + u); }

// Aufstellung: Wände als Stücke ({ x0, z0, x1, z1, loch: [y0, y1] | null }; loch = Öffnung), Räume (Ecken in Welt), Scheiben, Tafel, Platz Brandls.
// boden: Höhe des Fußbodens (Geländehöhe in der Hausmitte); bodenBei(x, z) = gelaende.terrainAn
export function uhAufstellung(m, ux, uz, bodenBei = () => 0) {
  const P = (u, v) => uhPunkt(m, ux, uz, u, v), mitte = P(UH.breite / 2, UH.tiefe / 2);
  const stuecke = [], waende = [];
  for (const [u0, v0, u1, v1, oeff] of WAENDE) {
    const L = Math.hypot(u1 - u0, v1 - v0), du = (u1 - u0) / L, dv = (v1 - v0) / L, schnitte = [];
    for (const [s, art] of [...oeff].sort((a, b) => a[0] - b[0])) {
      const b = art === 't' ? UH.tuer.b : UH.fenster.b;
      schnitte.push([s - b / 2, s + b / 2, art === 't' ? [0, UH.tuer.h] : [UH.fenster.unten, UH.fenster.oben], art]);
    }
    let s = 0; const teile = [];
    for (const [a, b, loch, art] of schnitte) { if (a > s) teile.push([s, a, null]); teile.push([a, b, loch, art]); s = b; }
    if (s < L) teile.push([s, L, null]);
    for (const [a, b, loch, art] of teile) {
      const p = P(u0 + du * a, v0 + dv * a), q = P(u0 + du * b, v0 + dv * b);
      stuecke.push({ x0: p.x, z0: p.z, x1: q.x, z1: q.z, loch, art: art ?? 'wand' });
    }
    const p = P(u0, v0), q = P(u1, v1); waende.push({ x0: p.x, z0: p.z, x1: q.x, z1: q.z, teile: teile.map(([a, b, loch, art]) => ({ a, b, loch, art: art ?? 'wand' })), L });
  }
  const raeume = UH_RAEUME.map(([name, u0, v0, u1, v1], i) => ({ i, name, ecken: [P(u0, v0), P(u1, v0), P(u1, v1), P(u0, v1)], mitte: P((u0 + u1) / 2, (v0 + v1) / 2) }));
  const vorn = Math.atan2(-ux, -uz) + Math.PI;   // Blick aus dem Haus zur Startreihe (+e)
  const scheiben = UH_SCHEIBEN.map(([r, u, v, bild], i) => {
    const p = P(u, v), R = UH_RAEUME[r], tu = r === 0 ? 6 : (R[1] + R[3]) / 2 < 6 ? R[3] : R[1], tv = r === 0 ? 0 : (R[2] + R[4]) / 2;   // zur Tür bzw. zur Flurwand hin
    const t = P(r === 0 ? 6 : tu, tv); return { i, raum: r, bild, ...p, w: Math.atan2(t.x - p.x, t.z - p.z) };
  });
  const T = welt(m, ux, uz)(UH.tafel.e, UH.tafel.q), tafel = { ...T, w: Math.atan2(m.x - T.x, m.z - T.z) };
  const fx = Math.sin(tafel.w), fz = Math.cos(tafel.w), lehrer = { x: T.x + fx * 1.0 + fz * 1.4, z: T.z + fz * 1.0 - fx * 1.4 };
  const ecken = [P(0, 0), P(UH.breite, 0), P(UH.breite, UH.tiefe), P(0, UH.tiefe)];
  const boden = bodenBei(mitte.x, mitte.z);
  return { mitte, ecken, w: vorn, boden, hoch: UH.hoch, attika: UH.attika, dick: UH.dick, stuecke, waende, raeume, scheiben, tafel, lehrer, eingang: P(6, -1.5) };
}

// im Rechteck (Ecken a, b, c, d der Reihe nach)?
const imViereck = (E, x, z) => { let drin = false; for (let i = 0, j = 3; i < 4; j = i++) { const a = E[i], b = E[j]; if ((a.z > z) !== (b.z > z) && x < (b.x - a.x) * (z - a.z) / (b.z - a.z) + a.x) drin = !drin; } return drin; };
export const imHaus = (H, x, z) => imViereck(H.ecken, x, z);
export function raumAn(H, x, z) { for (const r of H.raeume) if (imViereck(r.ecken, x, z)) return r.i; return -1; }
export function uhFrei(m, ux, uz, x, z) {
  const dx = x - m.x, dz = z - m.z, e = dx * ux + dz * uz, q = dx * uz - dz * ux, F = UH.frei;
  return e >= F.e0 && e <= F.e1 && q >= F.q0 && q <= F.q1;
}

// Abstand Punkt–Strecke (waagrecht)
const abstand = (x, z, s) => {
  const dx = s.x1 - s.x0, dz = s.z1 - s.z0, L2 = dx * dx + dz * dz || 1, t = Math.max(0, Math.min(1, ((x - s.x0) * dx + (z - s.z0) * dz) / L2));
  return Math.hypot(x - s.x0 - dx * t, z - s.z0 - dz * t);
};
// Schnitt der Strecken p0→p1 und s: Anteil t auf p0→p1 oder null
const schnitt = (x0, z0, x1, z1, s) => {
  const rx = x1 - x0, rz = z1 - z0, sx = s.x1 - s.x0, sz = s.z1 - s.z0, n = rx * sz - rz * sx; if (Math.abs(n) < 1e-12) return null;
  const t = ((s.x0 - x0) * sz - (s.z0 - z0) * sx) / n, u = ((s.x0 - x0) * rz - (s.z0 - z0) * rx) / n;
  return t >= 0 && t <= 1 && u >= 0 && u <= 1 ? t : null;
};
// Wandstück im Weg? (Türen frei; Fenster versperren den Weg)
// 23.12. Umkreis aller Wände: weit weg vom Haus gleich fertig (die Prüfung hängt an jeder Bewegung und Wegsuche am Schießstand)
const umkreis = H => H.umkreis ??= Math.max(...H.stuecke.flatMap(s => [Math.hypot(s.x0 - H.mitte.x, s.z0 - H.mitte.z), Math.hypot(s.x1 - H.mitte.x, s.z1 - H.mitte.z)]));
export function uhBlockiert(H, x, z, r) {
  if (Math.hypot(x - H.mitte.x, z - H.mitte.z) > umkreis(H) + r + H.dick) return false;
  for (const s of H.stuecke) if ((!s.loch || s.loch[0] > 0.3) && abstand(x, z, s) < r + H.dick / 2) return true;
  return false;
}
// erster Treffer einer Wand auf x0,z0 → x1,z1 (Anteil t, sonst 1). hoch = [y0, y1]: Höhe am Anfang und Ende – durch Öffnungen und über das Dach hinweg;
// ohne Höhe (Sichtprüfung im Erdgeschoss) sind Fenster und Türen offen
export function uhStrahl(H, x0, z0, x1, z1, hoch = null) {
  const lo = Math.min(x0, x1), hi = Math.max(x0, x1), lz = Math.min(z0, z1), hz = Math.max(z0, z1), E = H.ecken;
  if (hi < Math.min(E[0].x, E[1].x, E[2].x, E[3].x) - 1 || lo > Math.max(E[0].x, E[1].x, E[2].x, E[3].x) + 1 || hz < Math.min(E[0].z, E[1].z, E[2].z, E[3].z) - 1 || lz > Math.max(E[0].z, E[1].z, E[2].z, E[3].z) + 1) return 1;
  let best = 1;
  for (const s of H.stuecke) {
    const t = schnitt(x0, z0, x1, z1, s); if (t == null || t >= best) continue;
    if (hoch) {
      const y = hoch[0] + (hoch[1] - hoch[0]) * t - H.boden;
      if (y > H.hoch + H.attika) continue;                        // über das Dach hinweg
      if (s.loch && y >= s.loch[0] && y <= s.loch[1]) continue;   // durch die Öffnung
    } else if (s.loch) continue;
    best = t;
  }
  return best;
}
// in die Kollision (Server und Client) einbauen: einmal je Kollision
export function uhEinbauen(k, H) {
  if (!k || !H || k.uhHaus) return;
  k.uhHaus = H;
  const blockiert = k.blockiert.bind(k), strahl = k.strahl.bind(k);
  k.blockiert = (x, z, r, eb = 0, hopt = null) => blockiert(x, z, r, eb, hopt) || (!eb && uhBlockiert(H, x, z, r ?? 0.35));
  k.strahl = (x0, z0, x1, z1, eb = 0, zaehlt = null, hoch = null) => { const t = strahl(x0, z0, x1, z1, eb, zaehlt, hoch); return eb ? t : Math.min(t, uhStrahl(H, x0, z0, x1, z1, hoch)); };
}

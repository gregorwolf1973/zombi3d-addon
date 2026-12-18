// Außenteile der Safehouse-Kirche: Maße und Seiten für die Zeichnung (client/kircheaussen.mjs) und ihre Hindernisse. Reine Rechnung, auf Server und Client gleich.
// 17.12. Gregor: „wir können durch z.B. gartenhäuser laufen … gleiches beim savehaus mit den säulen“ – bis dahin war alles vor dem Umriss nur Kulisse.
export const KIRCHE_D = { lam: 0.14, glas: 0.17, pil: 0.34, halb: 0.25, loggia: 2.05, saeule: 0.4, platzTiefe: 13.5, platzHalb: 12 };   // Tiefen vor dem Umriss, Pfeilerbreite/2, Loggiatiefe

// ---- Seiten des Umrisses: die Kirche ist ein um 45° gedrehtes Quadrat; ihr Umriss hat zusätzliche Punkte auf den Seiten. Ecken = Punkte mit rechtem Winkel.
export function kirchenSeiten(ring) {
  const n = ring.length, ecken = [];
  for (let i = 0; i < n; i++) {
    const a = ring[(i + n - 1) % n], b = ring[i], c = ring[(i + 1) % n], e1 = [b[0] - a[0], b[1] - a[1]], e2 = [c[0] - b[0], c[1] - b[1]];
    const l = Math.hypot(...e1) * Math.hypot(...e2) || 1; if (Math.abs(e1[0] * e2[1] - e1[1] * e2[0]) / l > 0.7) ecken.push(i);
  }
  if (ecken.length < 3) return [];
  let mx = 0, mz = 0; for (const p of ring) { mx += p[0] / n; mz += p[1] / n; }
  return ecken.map((i, k) => {
    const P0 = ring[i], P1 = ring[ecken[(k + 1) % ecken.length]], L = Math.hypot(P1[0] - P0[0], P1[1] - P0[1]), u = [(P1[0] - P0[0]) / L, (P1[1] - P0[1]) / L];
    let nv = [u[1], -u[0]]; if (nv[0] * ((P0[0] + P1[0]) / 2 - mx) + nv[1] * ((P0[1] + P1[1]) / 2 - mz) < 0) nv = [-nv[0], -nv[1]];
    return { P0, u, n: nv, L };
  });
}

// Zugänge (Tür/Fenster) der Seite: s = Lage längs der Seite
export function zugaengeDerSeite(plan, S) {
  const l = [...(plan.zugaenge ?? []), ...(plan.tueren ?? []).filter(t => t.haus).map(t => ({ ...t, art: 'tuer', haus: true }))], aus = [];
  for (const z of l) {
    if (z.nx * S.n[0] + z.nz * S.n[1] < 0.9) continue;
    const s = (z.x - S.P0[0]) * S.u[0] + (z.z - S.P0[1]) * S.u[1], o = (z.x - S.P0[0]) * S.n[0] + (z.z - S.P0[1]) * S.n[1];
    if (Math.abs(o) < 1 && s > 0 && s < S.L) aus.push({ s, b: z.b ?? 1.1, fenster: z.art === 'fenster', haus: !!z.haus });
  }
  return aus;
}

// Grenzen der Felder längs einer Seite: dort stehen Pfeiler bzw. Loggiastützen
export function felderGrenzen(plan, S) {
  const L = S.L, zug = zugaengeDerSeite(plan, S), tuerS = zug.find(z => !z.fenster), sd = tuerS?.s ?? L / 2, feld = L / Math.round(L / 3.05), pos = [];
  for (let k = Math.ceil((0.9 - sd) / feld - 0.5); ; k++) { const s = sd + (k + 0.5) * feld; if (s > L - 0.9) break; if (s > 0.9) pos.push(s); }
  return { zug, sd, grenz: [0, ...pos, L] };
}
export const eingangsSeiteVon = (plan, seiten) => seiten.findIndex(S => (plan.tueren ?? []).some(t => t.haus && t.nx * S.n[0] + t.nz * S.n[1] > 0.9 && Math.abs((t.x - S.P0[0]) * S.n[0] + (t.z - S.P0[1]) * S.n[1]) < 1));
// Vorplatz, gemessen von der Haustür: s längs der Seite, o nach außen
export const VORPLATZ = { kreuz: [8.5, 7.2], glocke: [4.6, 6.2], kuebel: [-9.5, -6.5, -3.5, 7.5, 10.5], kuebelO: 3.3, masten: [11.3, 13.4], mastO: 4.2 };

// Hindernisse im Format von gemeinsam/hindernisse.mjs (l längs (sin w, cos w) = nach außen, b längs der Seite)
export function kirchenHindernisse(plan) {
  const D = KIRCHE_D, seiten = kirchenSeiten(plan.ring), ein = eingangsSeiteVon(plan, seiten), aus = [];
  seiten.forEach((S, si) => {
    const { zug, sd, grenz } = felderGrenzen(plan, S), w = Math.atan2(S.n[0], S.n[1]), L = S.L;
    const kasten = (s0, s1, o0, o1, h, teil) => { const s = (s0 + s1) / 2, o = (o0 + o1) / 2; aus.push({ x: S.P0[0] + S.u[0] * s + S.n[0] * o, z: S.P0[1] + S.u[1] * s + S.n[1] * o, w, l: o1 - o0, b: s1 - s0, h, kiste: true, kirche: teil }); };
    const klotz = (s, o, halb, h, teil) => kasten(s - halb, s + halb, o - halb, o + halb, h, teil), frei = s => !zug.some(z => Math.abs(z.s - s) < z.b / 2 + 0.6);   // vor Türen und Einstiegsfenstern nichts
    if (si === ein) {
      for (const s of grenz.slice(1, -1)) kasten(s - D.saeule / 2, s + D.saeule / 2, D.loggia - D.saeule, D.loggia, 8, 'saeule');
      kasten(-0.34, 0.5, 0, D.loggia, 9, 'wange'); kasten(L - 0.5, L + 0.34, 0, D.loggia, 9, 'wange');
      const V = VORPLATZ; klotz(sd + V.kreuz[0], V.kreuz[1], 0.55, 0.4, 'sockel'); klotz(sd + V.kreuz[0], V.kreuz[1], 0.17, 10, 'kreuz'); klotz(sd + V.glocke[0], V.glocke[1], 0.55, 1.75, 'glocke');
      for (const d of V.kuebel) klotz(sd + d, V.kuebelO, 0.5, 1.75, 'kuebel');
    } else for (const s of grenz.slice(1, -1)) if (frei(s)) kasten(s - D.halb, s + D.halb, 0, D.pil, 8, 'pfeiler');
    if (frei(0.3)) kasten(-D.pil, 0.6, 0, D.pil, 9, 'ecke');
  });
  return aus;
}

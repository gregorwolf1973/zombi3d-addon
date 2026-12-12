// 0.99.152 Gregor 11.12.: neue Außenansicht der Safehouse-Kirche nach dem Vorbild eines modernen Pfarrzentrums (Fotos nur Vorlage, alles selbst gezeichnet):
// Flachdach mit schmaler heller Attika, zwei Geschosse, helle Betonbänder und Betonstützen, dazwischen senkrechte dunkle Holzlamellen und Fensterbänder mit
// Sprossen und hellen Vorhängen. Eingangsseite: oben offene Loggia (Holzbalkendecke, Glasbrüstung), unten verglaste Türen. Davor ein Vorplatz mit Pflaster, Stufen,
// Stahlkreuz-Stele, Glocke auf Sockel, Buchskugeln in Betonkübeln und zwei Fahnenmasten.
// Nur Darstellung: Grundriss (plan.ring), Innenraum (client/kirche.mjs, 8,5 m), Kollision und Zugänge bleiben. Die Teile liegen höchstens 0,38 m vor dem Umriss
// (Loggia und Vorplatz weiter draußen), damit der Aufschnitt (client/innenschnitt.mjs, Umriss + 0,4 m) sie drinnen mit der alten Außenhaut zusammen wegnimmt.
import * as THREE from 'three';
import { Puffer } from './innengeometrie.mjs';
import { schnittAnwenden } from './innenschnitt.mjs';

// Höhen über dem Hausboden (plan.yf). Innen reicht die Kassettendecke bis 8,5 m: das Dach liegt darüber, sonst ragten die Balken durch.
export const H = { sockel: 0.35, gf: 3.6, b1: 4.15, og: 8.0, b2: 8.5, dach: 8.6, attika: 9.2, glasGf: [0.95, 3.25], glasOg: [4.7, 7.65] };
const D = { lam: 0.14, glas: 0.17, pil: 0.34, halb: 0.25, loggia: 2.05, saeule: 0.4, platzTiefe: 13.5, platzHalb: 12 };   // Tiefen vor dem Umriss, Pfeilerbreite/2, Loggiatiefe
export const AUSSEN_MASS = { ...D, H };

const rund = x => Math.round(x * 1000) / 1000;
const hash = (a, b = 0) => { let h = (a * 374761393 + b * 668265263 + 1274126177) | 0; h = (h ^ (h >>> 13)) * 1274126177 | 0; return ((h ^ (h >>> 16)) >>> 0) / 4294967296; };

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
function zugaengeDerSeite(plan, S) {
  const l = [...(plan.zugaenge ?? []), ...(plan.tueren ?? []).filter(t => t.haus).map(t => ({ ...t, art: 'tuer', haus: true }))], aus = [];
  for (const z of l) {
    if (z.nx * S.n[0] + z.nz * S.n[1] < 0.9) continue;
    const s = (z.x - S.P0[0]) * S.u[0] + (z.z - S.P0[1]) * S.u[1], o = (z.x - S.P0[0]) * S.n[0] + (z.z - S.P0[1]) * S.n[1];
    if (Math.abs(o) < 1 && s > 0 && s < S.L) aus.push({ s, b: z.b ?? 1.1, fenster: z.art === 'fenster', haus: !!z.haus });
  }
  return aus;
}

// ---- Bausteine: Fläche aus vier Ecken mit erwarteter Normale (Umlaufrichtung wird angepasst)
function flaeche(P, a, b, c, d, n, ua, ub, uc, ud) {
  const x = (b[1] - a[1]) * (c[2] - a[2]) - (b[2] - a[2]) * (c[1] - a[1]), y = (b[2] - a[2]) * (c[0] - a[0]) - (b[0] - a[0]) * (c[2] - a[2]), z = (b[0] - a[0]) * (c[1] - a[1]) - (b[1] - a[1]) * (c[0] - a[0]);
  if (x * n[0] + y * n[1] + z * n[2] < 0) P.quad(a, d, c, b, n, ua, ud, uc, ub); else P.quad(a, b, c, d, n, ua, ub, uc, ud);
}

// Baumeister einer Seite: Rahmen (s längs, o nach außen, y ab Hausboden) → Weltpunkte
function Seite(plan, S, boden) {
  const W = (s, o, y) => [S.P0[0] + S.u[0] * s + S.n[0] * o, plan.yf + y, S.P0[1] + S.u[1] * s + S.n[1] * o], nU = [S.u[0], 0, S.u[1]], nN = [S.n[0], 0, S.n[1]];
  const bod = (s, o) => boden(S.P0[0] + S.u[0] * s + S.n[0] * o, S.P0[1] + S.u[1] * s + S.n[1] * o) - plan.yf - 0.25;   // Unterkante bis ins Gelände (Hang)
  // Wandfläche in der Ebene o: s0..s1, y0..y1 (nach außen), Textur in Metern (tu, tv je Kachel)
  const wand = (P, s0, s1, y0, y1, o, tu, tv, uv = null) => {
    const f = uv ?? [0, 0, s1 - s0, y1 - y0]; const u0 = uv ? uv[0] : s0 / tu, u1 = uv ? uv[2] : s1 / tu, v0 = uv ? uv[1] : y0 / tv, v1 = uv ? uv[3] : y1 / tv; void f;
    flaeche(P, W(s0, o, y0), W(s1, o, y0), W(s1, o, y1), W(s0, o, y1), nN, [u0, v0], [u1, v0], [u1, v1], [u0, v1]);
  };
  // Kasten: s0..s1, o0..o1, y0..y1; flaechen = Buchstaben der gezeichneten Seiten: f vorn (o1), h hinten (o0), l links (s0), r rechts (s1), o oben, u unten
  const kasten = (P, s0, s1, o0, o1, y0, y1, tex = 1.6, flaechen = 'fhlrou') => {
    const t = tex, q = (a, b, c, d, n, ua, ub) => flaeche(P, a, b, c, d, n, [ua[0], ua[1]], [ub[0], ua[1]], [ub[0], ub[1]], [ua[0], ub[1]]);
    if (flaechen.includes('f')) q(W(s0, o1, y0), W(s1, o1, y0), W(s1, o1, y1), W(s0, o1, y1), nN, [s0 / t, y0 / t], [s1 / t, y1 / t]);
    if (flaechen.includes('h')) q(W(s1, o0, y0), W(s0, o0, y0), W(s0, o0, y1), W(s1, o0, y1), [-nN[0], 0, -nN[2]], [s0 / t, y0 / t], [s1 / t, y1 / t]);
    if (flaechen.includes('l')) q(W(s0, o0, y0), W(s0, o1, y0), W(s0, o1, y1), W(s0, o0, y1), [-nU[0], 0, -nU[2]], [o0 / t, y0 / t], [o1 / t, y1 / t]);
    if (flaechen.includes('r')) q(W(s1, o1, y0), W(s1, o0, y0), W(s1, o0, y1), W(s1, o1, y1), nU, [o0 / t, y0 / t], [o1 / t, y1 / t]);
    if (flaechen.includes('o')) q(W(s0, o0, y1), W(s1, o0, y1), W(s1, o1, y1), W(s0, o1, y1), [0, 1, 0], [s0 / t, o0 / t], [s1 / t, o1 / t]);
    if (flaechen.includes('u')) q(W(s0, o1, y0), W(s1, o1, y0), W(s1, o0, y0), W(s0, o0, y0), [0, -1, 0], [s0 / t, o0 / t], [s1 / t, o1 / t]);
  };
  // Kasten bis ins Gelände (Unterkante folgt dem Boden an den vier Ecken des Grundrisses; nur Seitenflächen sichtbar)
  const stuetze = (P, s0, s1, o0, o1, y1, tex = 1.6) => {
    const b = Math.min(bod(s0, o0), bod(s1, o0), bod(s0, o1), bod(s1, o1)); kasten(P, s0, s1, o0, o1, b, y1, tex, 'fhlro');
  };
  return { W, wand, kasten, stuetze, bod, nN, nU };
}

// Ergebnis: { teile: { name: Puffer }, info }
export function kircheAussenGeometrie(plan, boden = () => plan.yf - 0.15) {
  const T = {}, P = name => (T[name] ??= new Puffer()), seiten = kirchenSeiten(plan.ring), info = { seiten: [], saeulen: 0, bays: 0, fenster: 0, stufen: 0, buchskugeln: 0, masten: 2, kreuzH: 10.2, loggia: null, platz: null };
  const eingangsSeite = seiten.findIndex(S => (plan.tueren ?? []).some(t => t.haus && t.nx * S.n[0] + t.nz * S.n[1] > 0.9 && Math.abs((t.x - S.P0[0]) * S.n[0] + (t.z - S.P0[1]) * S.n[1]) < 1));
  seiten.forEach((S, si) => {
    const B = Seite(plan, S, boden), { W, wand, kasten, stuetze } = B, L = S.L, zug = zugaengeDerSeite(plan, S), tuerS = zug.find(z => !z.fenster), sd = tuerS?.s ?? L / 2, eing = si === eingangsSeite;
    // Raster: Pfeiler/Stützen auf den Grenzen der Felder, ein Feldmittelpunkt über der Tür (Tür in der Mitte eines Feldes)
    const feld = L / Math.round(L / 3.05), pos = []; for (let k = Math.ceil((0.9 - sd) / feld - 0.5); ; k++) { const s = sd + (k + 0.5) * feld; if (s > L - 0.9) break; if (s > 0.9) pos.push(s); }
    const grenz = [0, ...pos, L], seite = { si, L, felder: grenz.length - 1, eing, tuer: sd };
    // Sockel (dunkler Beton) mit Gelände-Fuß, Lamellenflächen je Geschoss, Bänder
    const nS = Math.max(1, Math.ceil(L / 2.5));
    for (let i = 0; i < nS; i++) {
      const a = L * i / nS, b = L * (i + 1) / nS;
      flaeche(P('sockel'), W(a, D.pil, B.bod(a, D.pil)), W(b, D.pil, B.bod(b, D.pil)), W(b, D.pil, H.sockel), W(a, D.pil, H.sockel), B.nN, [a / 1.6, 0], [b / 1.6, 0], [b / 1.6, 0.4], [a / 1.6, 0.4]);
      flaeche(P('sockel'), W(a, 0, H.sockel), W(b, 0, H.sockel), W(b, D.pil, H.sockel), W(a, D.pil, H.sockel), [0, 1, 0], [0, 0], [1, 0], [1, 1], [0, 1]);
    }
    for (const [y0, y1] of [[H.sockel, H.gf], [H.b1, H.og]]) B.wand(P('lamelle'), 0, L, y0, y1, D.lam, 0.96, 2.4);
    // Bänder (Geschossdecken) und Attika: bei der Eingangsseite ragen sie als Loggia-Platten vor
    const tief = eing ? D.loggia : D.pil;
    kasten(P('beton'), 0, L, 0, tief, H.gf, H.b1, 1.6, eing ? 'fhou' : 'fo'); kasten(P('beton'), 0, L, 0, tief, H.og, H.b2, 1.6, eing ? 'fhou' : 'fo');
    if (!eing) { kasten(P('beton'), 0, L, 0, D.pil, H.gf, H.b1, 1.6, 'fhou'); kasten(P('beton'), 0, L, 0, D.pil, H.og, H.b2, 1.6, 'fhou'); }
    kasten(P('beton'), 0, L, 0.02, 0.22, H.b2, H.attika, 1.6, 'fo' + 'h');
    if (eing) {   // Attika-Kante vorn an der Loggia
      kasten(P('beton'), 0, L, D.loggia - 0.2, D.loggia, H.b2, H.attika, 1.6, 'fo');
      // Loggia: Balkendecke unter der Dachplatte (Textur), Balken quer, Glasbrüstung mit Handlauf, Stützen
      flaeche(P('decke'), W(0, 0, H.og), W(L, 0, H.og), W(L, D.loggia, H.og), W(0, D.loggia, H.og), [0, -1, 0], [0, 0], [L / 1.5, 0], [L / 1.5, D.loggia / 1.5], [0, D.loggia / 1.5]);
      for (let k = 0; k < grenz.length - 1; k++) { const m = (grenz[k] + grenz[k + 1]) / 2; kasten(P('balken'), m - 0.09, m + 0.09, 0, D.loggia, H.og - 0.3, H.og, 1.6, 'flrou'); }
      for (const [y0, y1] of [[H.b1, H.b1 + 0.12]]) kasten(P('beton'), 0, L, D.loggia - 0.14, D.loggia - 0.02, y0, y1, 1.6, 'fo');   // Aufkantung vor der Glasbrüstung
      for (let k = 0; k < grenz.length - 1; k++) { const a = grenz[k] + (k ? 0.25 : 0.0), b = grenz[k + 1] - (k < grenz.length - 2 ? 0.25 : 0.0); if (b - a < 0.3) continue;
        flaeche(P('glasplatte'), W(a, D.loggia - 0.08, H.b1 + 0.12), W(b, D.loggia - 0.08, H.b1 + 0.12), W(b, D.loggia - 0.08, H.b1 + 1.1), W(a, D.loggia - 0.08, H.b1 + 1.1), B.nN, [0, 0], [1, 0], [1, 1], [0, 1]);
        flaeche(P('glasplatte'), W(b, D.loggia - 0.08, H.b1 + 0.12), W(a, D.loggia - 0.08, H.b1 + 0.12), W(a, D.loggia - 0.08, H.b1 + 1.1), W(b, D.loggia - 0.08, H.b1 + 1.1), [-B.nN[0], 0, -B.nN[2]], [0, 0], [1, 0], [1, 1], [0, 1]); }
      kasten(P('stahl'), 0, L, D.loggia - 0.1, D.loggia - 0.04, H.b1 + 1.1, H.b1 + 1.16, 1.6, 'fhlrou');   // Handlauf
      for (let k = 1; k < grenz.length - 1; k++) { stuetze(P('beton'), grenz[k] - D.saeule / 2, grenz[k] + D.saeule / 2, D.loggia - D.saeule - 0.0, D.loggia, H.og); info.saeulen++; }
      for (const s of [0, L]) stuetze(P('beton'), s - (s ? 0.0 : 0.0) - (s ? 0.5 : 0.0) + (s ? 0 : 0) - (s ? 0 : 0.34), s + (s ? 0.34 : 0.5), 0, D.loggia, H.attika);   // Wangen an den Enden
      info.loggia = { tiefe: D.loggia, hoehe: H.attika, s0: 0, s1: L, si };
    }
    // Pfeiler (nur ohne Loggia: dort tragen die Stützen vorn), Eckpfeiler für jede Seite am Anfang
    if (!eing) for (let k = 1; k < grenz.length - 1; k++) stuetze(P('beton'), grenz[k] - D.halb, grenz[k] + D.halb, 0, D.pil, H.gf);
    if (!eing) for (let k = 1; k < grenz.length - 1; k++) stuetze(P('beton'), grenz[k] - D.halb, grenz[k] + D.halb, 0, D.pil, H.attika, 1.6), void 0;
    stuetze(P('beton'), -D.pil, 0.6, -0.6, D.pil, H.attika);   // Eckpfeiler am Anfang dieser Seite
    // Fenster je Feld
    for (let k = 0; k < grenz.length - 1; k++) {
      const a = grenz[k] + (k ? D.halb : 0.6) + 0.15, b = grenz[k + 1] - (k < grenz.length - 2 ? D.halb : 0.0) - 0.15 - (k < grenz.length - 2 ? 0 : 0.34 * 0), m = (a + b) / 2, w = b - a;
      if (w < 0.9) continue; info.bays++;
      const zi = zug.filter(z => z.s > grenz[k] && z.s < grenz[k + 1]), tuer = zi.find(z => !z.fenster), fen = zi.find(z => z.fenster);
      const zelle = Math.floor(hash(si * 31 + k, 7) * 3), uv = c => [c * 0.25 + 0.002, 0, c * 0.25 + 0.248, 1];
      // Obergeschoss: immer ein Fensterband
      B.wand(P('glas'), a, b, H.glasOg[0], H.glasOg[1], D.glas, 1, 1, uv(zelle)); info.fenster++;
      // Erdgeschoss
      if (fen) continue;   // alte Fensteröffnung der Zugänge: Lamellenwand, die Öffnung wird beim Näherkommen ausgespart
      if (tuer) {
        const hb = tuer.b / 2 + 0.03, la = [a, tuer.s - hb], ra = [tuer.s + hb, b];   // Seitenlichter und Oberlicht, dunkle Pfosten
        for (const [x0, x1] of [la, ra]) if (x1 - x0 > 0.15) B.wand(P('glas'), x0, x1, 0.0, H.glasGf[1], D.glas, 1, 1, uv(3));
        B.wand(P('glas'), tuer.s - hb, tuer.s + hb, 2.2, H.glasGf[1], D.glas, 1, 1, uv(3));
        for (const s of [tuer.s - hb - 0.07, tuer.s + hb]) kasten(P('stahl'), s, s + 0.07, D.glas, D.glas + 0.08, 0, H.glasGf[1] + 0.05, 1.6, 'flro');
        kasten(P('stahl'), la[0], ra[1], D.glas, D.glas + 0.08, 2.1, 2.2, 1.6, 'fo');
        continue;
      }
      B.wand(P('glas'), a, b, H.glasGf[0], H.glasGf[1], D.glas, 1, 1, uv(zelle)); info.fenster++;
    }
    // Stufen zur Haustür der Eingangsseite: drei Absätze bis zum Gelände
    if (eing) {
      const w = 3.4, m = sd;
      for (let i = 0; i < 3; i++) {
        const o0 = i * 0.5, o1 = o0 + 0.5, top = -0.01 - i * 0.075; stuetze(P('beton'), m - w / 2, m + w / 2, o0, o1, top); info.stufen++;
        // Oberseite mit Pflaster-Textur
        flaeche(P('pflaster'), W(m - w / 2, o0, top), W(m + w / 2, o0, top), W(m + w / 2, o1, top), W(m - w / 2, o1, top), [0, 1, 0], [0, 0], [w / 3.2, 0], [w / 3.2, 0.5 / 3.2], [0, 0.5 / 3.2]);
      }
      // Vorplatz: Pflaster auf dem Gelände (Gitter 1,5 m), Stele, Glocke, Kübel, Masten
      const s0 = sd - D.platzHalb, s1 = sd + D.platzHalb, o0 = 1.5, o1 = D.platzTiefe, ns = Math.round((s1 - s0) / 1.5), no = Math.round((o1 - o0) / 1.5), hoch = 0.06;
      const pt = (i, j) => { const s = s0 + (s1 - s0) * i / ns, o = o0 + (o1 - o0) * j / no, p = W(s, o, 0); p[1] = boden(p[0], p[2]) + hoch; return { p, uv: [s / 3.2, o / 3.2] }; };
      const g = []; for (let i = 0; i <= ns; i++) { g.push([]); for (let j = 0; j <= no; j++) g[i].push(pt(i, j)); }
      for (let i = 0; i < ns; i++) for (let j = 0; j < no; j++) { const a = g[i][j], b = g[i + 1][j], c = g[i + 1][j + 1], d = g[i][j + 1]; flaeche(P('pflaster'), a.p, b.p, c.p, d.p, [0, 1, 0], a.uv, b.uv, c.uv, d.uv); }
      info.platz = { s0, s1, o0, o1 };
      // Stahlkreuz-Stele rechts vom Eingang, dunkel, 10 m hoch (Querbalken bei 2/3)
      const sx = sd + 8.5, ox = 7.2; stuetze(P('beton'), sx - 0.55, sx + 0.55, ox - 0.55, ox + 0.55, 0.4);
      kasten(P('stahl'), sx - 0.17, sx + 0.17, ox - 0.17, ox + 0.17, 0.4, 10.6, 1.6, 'fhlro'); kasten(P('stahl'), sx - 1.7, sx + 1.7, ox - 0.17, ox + 0.17, 6.7, 7.1, 1.6, 'fhlro'); info.kreuz = { s: sx, o: ox, hoehe: 10.6 - 0.4 };
      // Glocke auf Sockel
      const gs = sd + 4.6, go = 6.2; stuetze(P('beton'), gs - 0.55, gs + 0.55, go - 0.55, go + 0.55, 0.9); info.glocke = { s: gs, o: go };
      const profil = [[0.001, 0.82], [0.1, 0.8], [0.16, 0.7], [0.2, 0.52], [0.3, 0.3], [0.44, 0.06], [0.5, 0.0], [0.5, -0.06], [0.4, -0.04], [0.34, 0.08], [0.2, 0.34], [0.12, 0.6], [0.001, 0.7]].map(([r, y]) => new THREE.Vector2(r, y));
      const gp = W(gs, go, 0.9); anhaengen(P('bronze'), new THREE.LatheGeometry(profil, 14), gp[0], gp[1] + 0.02, gp[2], 1);
      // Buchskugeln in Betonkübeln auf dem Platz vor den Stufen
      for (const ds of [-9.5, -6.5, -3.5, 7.5, 10.5]) {
        const ks = sd + ds, ko = 3.3; stuetze(P('beton'), ks - 0.45, ks + 0.45, ko - 0.45, ko + 0.45, 0.62); const kp = W(ks, ko, 0.62), pb = boden(kp[0], kp[2]);
        anhaengen(P('buchs'), new THREE.IcosahedronGeometry(0.58, 2), kp[0], Math.max(plan.yf + 0.62, pb) + 0.62 + (hash(ks, 3) * 0.04), kp[2], 1); info.buchskugeln++;
      }
      // Fahnenmasten
      for (const [ds, farbe] of [[11.3, 'fahneRot'], [13.4, 'fahneBlau']]) {
        const ms = sd + ds, mo = 4.2; stuetze(P('stahl'), ms - 0.06, ms + 0.06, mo - 0.06, mo + 0.06, 9.2, 1.6);
        flaeche(P(farbe), W(ms + 0.06, mo, 8.7), W(ms + 1.6, mo, 8.7), W(ms + 1.6, mo, 7.6), W(ms + 0.06, mo, 7.6), B.nN, [0, 0], [1, 0], [1, 1], [0, 1]);
        flaeche(P(farbe), W(ms + 1.6, mo, 8.7), W(ms + 0.06, mo, 8.7), W(ms + 0.06, mo, 7.6), W(ms + 1.6, mo, 7.6), [-B.nN[0], 0, -B.nN[2]], [0, 0], [1, 0], [1, 1], [0, 1]);
      }
    }
    info.seiten.push(seite);
  });
  // Dach: Membran über dem ganzen Umriss (liegt über der alten Hülle und den Kassettenbalken, die bis 8,5 m reichen)
  if (seiten.length) { const d = (plan.ring.length ? plattenGeometrie2(plan.ring, plan.yf + H.dach) : null); if (d) T.dachGeo = d; }
  return { teile: T, info, seiten };
}

import { plattenGeometrie } from './innengeometrie.mjs';
function plattenGeometrie2(ring, y) { return plattenGeometrie(ring, y - 0.04, y, null, 'beide', [1, 1, 1]); }

// Geometrie (non-indexed) mit Verschiebung an Puffer anhängen (Glocke, Buchskugeln)
function anhaengen(P, geo, x, y, z, s) {
  const g = geo.index ? geo.toNonIndexed() : geo, p = g.attributes.position, nn = g.attributes.normal, uv = g.attributes.uv;
  for (let i = 0; i + 2 < p.count; i += 3) {
    const v = k => [p.getX(i + k) * s + x, p.getY(i + k) * s + y, p.getZ(i + k) * s + z], n = k => [nn.getX(i + k), nn.getY(i + k), nn.getZ(i + k)], t = k => (uv ? [uv.getX(i + k), uv.getY(i + k)] : [0, 0]);
    for (let k = 0; k < 3; k++) { P.p.push(...v(k)); P.n.push(...n(k)); P.uv.push(...t(k)); P.c.push(1, 1, 1); }
  }
  g.dispose?.();
}

// ---- Texturen (Canvas, selbst gezeichnet)
function leinwand(w, h, f) { const c = document.createElement('canvas'); c.width = w; c.height = h; f(c.getContext('2d'), w, h); const t = new THREE.CanvasTexture(c); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8; return t; }
function zufall(seed) { let s = seed; return () => (s = (s * 16807) % 2147483647) / 2147483647; }
const texLamelle = () => leinwand(128, 128, (g, w, h) => {   // acht senkrechte dunkelbraune Latten
  const z = zufall(11), ton = ['#3a2418', '#42291b', '#36211a', '#3f2a1c', '#2f1d14']; g.fillStyle = '#110906'; g.fillRect(0, 0, w, h);
  for (let i = 0; i < 8; i++) { g.fillStyle = ton[Math.floor(z() * ton.length)]; g.fillRect(i * 16 + 1, 0, 13, h); g.fillStyle = 'rgba(255,230,200,0.06)'; for (let k = 0; k < 4; k++) g.fillRect(i * 16 + 2 + z() * 10, 0, 1, h); }
  g.fillStyle = 'rgba(0,0,0,0.25)'; for (let i = 0; i < 8; i++) g.fillRect(i * 16 + 13, 0, 1, h);
});
const texBeton = () => leinwand(128, 128, (g, w, h) => {
  const z = zufall(5); g.fillStyle = '#cfcdc6'; g.fillRect(0, 0, w, h);
  for (let i = 0; i < 700; i++) { g.fillStyle = `rgba(${z() < 0.5 ? '90,90,85' : '255,255,250'},${0.04 + z() * 0.07})`; g.fillRect(z() * w, z() * h, 1 + z() * 3, 1 + z() * 2); }
  g.fillStyle = 'rgba(80,80,76,0.35)'; g.fillRect(0, 0, w, 1); g.fillStyle = 'rgba(80,80,76,0.2)'; g.fillRect(0, h / 2, w, 1);
});
const texBalken = () => leinwand(256, 256, (g, w, h) => {   // Kassettendecke aus Holz: Balken dunkler, Füllung helle Bretter
  const z = zufall(3); g.fillStyle = '#8c6642'; g.fillRect(0, 0, w, h);
  for (let x = 0; x < w; x += 32) { g.fillStyle = z() < 0.5 ? 'rgba(60,35,15,0.12)' : 'rgba(255,220,170,0.08)'; g.fillRect(x, 0, 30, h); g.fillStyle = 'rgba(40,22,10,0.5)'; g.fillRect(x + 30, 0, 2, h); }
  g.fillStyle = '#4a311f'; g.fillRect(0, 0, w, 22); g.fillRect(0, 0, 22, h); g.fillStyle = 'rgba(0,0,0,0.35)'; g.fillRect(0, 22, w, 3); g.fillRect(22, 0, 3, h);
});
const texPflaster = () => leinwand(256, 256, (g, w, h) => {
  const z = zufall(9); g.fillStyle = '#6d6b66'; g.fillRect(0, 0, w, h);
  for (let r = 0; r < 8; r++) for (let i = 0; i < 4; i++) { const x = i * 64 + (r % 2) * 32, v = 150 + Math.floor(z() * 34), warm = Math.floor(z() * 10); g.fillStyle = `rgb(${v + warm},${v + warm * 0.6},${v - 4})`; g.fillRect(x + 1.5, r * 32 + 1.5, 61, 29); if (x + 64 > w) g.fillRect(x - w + 1.5, r * 32 + 1.5, 61, 29); }
});
const texFenster = () => leinwand(1024, 256, (g, w, h) => {   // vier Felder: drei Fenster mit Vorhängen (0–2), verglaste Tür (3)
  const z = zufall(17);
  for (let c = 0; c < 4; c++) {
    const x0 = c * 256; g.save(); g.beginPath(); g.rect(x0, 0, 256, 256); g.clip();
    const gr = g.createLinearGradient(0, 0, 0, 256); gr.addColorStop(0, '#6f879a'); gr.addColorStop(0.55, '#3d5063'); gr.addColorStop(1, '#2a3846'); g.fillStyle = gr; g.fillRect(x0, 0, 256, 256);
    g.fillStyle = 'rgba(255,255,255,0.10)'; g.beginPath(); g.moveTo(x0 + 20, 256); g.lineTo(x0 + 110, 0); g.lineTo(x0 + 150, 0); g.lineTo(x0 + 60, 256); g.fill();
    if (c < 3) {   // Vorhänge: helle Stoffbahnen mit Falten
      const bahn = (xa, xb, a) => { g.fillStyle = `rgba(236,228,208,${a})`; g.fillRect(x0 + xa, 0, xb - xa, 256); for (let x = xa; x < xb; x += 7) { g.fillStyle = `rgba(150,135,110,${0.18 + z() * 0.12})`; g.fillRect(x0 + x, 0, 2, 256); } };
      if (c === 0) { bahn(10, 44, 0.75); bahn(212, 246, 0.75); } else if (c === 1) bahn(10, 70, 0.7); else { bahn(10, 246, 0.25); bahn(10, 30, 0.6); }
    }
    g.strokeStyle = '#d6d6d0'; g.lineWidth = 12; g.strokeRect(x0 + 6, 6, 244, 244);
    g.fillStyle = '#d6d6d0'; if (c < 3) { g.fillRect(x0 + 84, 6, 6, 244); g.fillRect(x0 + 168, 6, 6, 244); g.fillRect(x0 + 6, 150, 244, 6); } else { g.fillStyle = '#1b1d1f'; g.fillRect(x0 + 6, 6, 244, 8); g.fillRect(x0 + 124, 6, 8, 244); }
    g.restore();
  }
});

// Loggia mit wegschneiden, solange man in der Kirche steht (Gregor 11.12.): uLogA = (x, z der Seitenanfang, nx, nz), uLogB = (ux, uz, Länge, aktiv)
const logU = { uLogA: { value: new THREE.Vector4() }, uLogB: { value: new THREE.Vector4() } };
function material(wahl) {   // true: Öffnungen der Zugänge (Türen, Fenster) aussparen
  const m = schnittAnwenden(new THREE.MeshStandardMaterial({ roughness: 0.88, metalness: 0, polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -1, ...wahl }), true, null, false), alt = m.onBeforeCompile, key = m.customProgramCacheKey;
  m.onBeforeCompile = (sh, r) => {
    alt.call(m, sh, r); sh.uniforms.uLogA = logU.uLogA; sh.uniforms.uLogB = logU.uLogB;
    sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\nuniform vec4 uLogA; uniform vec4 uLogB;')
      .replace('#include <clipping_planes_fragment>', `#include <clipping_planes_fragment>
 if (uLogB.w > 0.5 && vSW.y > uY) { vec2 d = vSW.xz - uLogA.xy; float o = dot(d, uLogA.zw), s = dot(d, uLogB.xy); if (o > -0.5 && o < 2.4 && s > -0.7 && s < uLogB.z + 0.7) discard; }`);
  };
  m.customProgramCacheKey = () => (key?.() ?? '') + 'loggia'; return m;
}

// Baut die Außenhaut und hängt sie an die Szene. Rückgabe: { gruppe, info }
export function kircheAussenBauen({ scene, plan, gelaende = null }) {
  const boden = gelaende?.terrainAn ? (x, z) => gelaende.terrainAn(x, z) : () => plan.yf - 0.15, { teile, info } = kircheAussenGeometrie(plan, boden);
  const tex = { lamelle: texLamelle(), beton: texBeton(), balken: texBalken(), pflaster: texPflaster(), fenster: texFenster() };
  tex.lamelle.repeat.set(1, 1);
  const M = {
    lamelle: material({ map: tex.lamelle }), beton: material({ map: tex.beton, color: 0xf2f0ea }), sockel: material({ map: tex.beton, color: 0x7d7b76 }), balken: material({ map: tex.balken, roughness: 0.7 }), decke: material({ map: tex.balken, roughness: 0.7 }),
    glas: material({ map: tex.fenster, metalness: 0.15, roughness: 0.35 }), stahl: material({ color: 0x25282b, roughness: 0.5, metalness: 0.4 }), pflaster: material({ map: tex.pflaster, roughness: 0.95 }),
    bronze: material({ color: 0x8d6a2c, roughness: 0.45, metalness: 0.5 }), buchs: material({ color: 0x2f5a2c, roughness: 1 }), fahneRot: material({ color: 0x7c2323, side: THREE.DoubleSide }), fahneBlau: material({ color: 0x27456a, side: THREE.DoubleSide }),
    glasplatte: material({ color: 0xa9c9d8, transparent: true, opacity: 0.24, depthWrite: false, roughness: 0.1, side: THREE.DoubleSide }), dach: material({ color: 0x57595c, roughness: 0.95 }),
  };
  const gr = new THREE.Group(); gr.name = 'kircheAussen'; const netze = {};
  for (const [name, P] of Object.entries(teile)) {
    const geo = P.geo ? P.geo() : P; if (!geo.attributes.position.count) continue;
    const m = new THREE.Mesh(geo, name === 'dachGeo' ? M.dach : M[name]); m.castShadow = !['glasplatte', 'pflaster'].includes(name); m.receiveShadow = true; if (name === 'glasplatte') m.renderOrder = 2; gr.add(m); netze[name] = m;
  }
  const lg = info.loggia && kirchenSeiten(plan.ring)[info.loggia.si];
  if (lg) { logU.uLogA.value.set(lg.P0[0], lg.P0[1], lg.n[0], lg.n[1]); logU.uLogB.value.set(lg.u[0], lg.u[1], lg.L, 0); }
  scene.add(gr); return { gruppe: gr, netze, info, schnitt: an => { logU.uLogB.value.w = an ? 1 : 0; } };
}

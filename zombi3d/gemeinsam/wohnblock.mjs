// 24.12.2026 LVL3 Kertsch, Gregor: „warum haben die großen Häuser kein Treppenhaus mit Wohnungstüren?“ – fester Grundriss für Hochhäuser (gemeinsam/innenplan.mjs bauePlan, Eingabe
// `block`): ein Aufgang hinter der Haustür, beiderseits (und wo Platz ist geradeaus) Wohnungen, in EG und 1. OG gleich. Der Rest langer Häuser gehört zu den Nachbaraufgängen: leere Räume
// ohne Tür. Nach zwei Treppen ist man unterm Dach („wenn ich 2 Stockwerke hochgelaufen bin, soll das Dachgeschoss erreicht sein“):
//   Treppe 1 (EG → OG) läuft von der Haustürwand ins Haus, oben liegt der Absatz mit den Wohnungstüren; Treppe 2 (plan.og.treppe2) läuft daneben zurück und endet auf dem Podest mit der
//   Dachtür (gemeinsam/hochdach.mjs). Sie gehört zur Ebene 1: Innen.boden kennt ihre Höhe, die Wände des OG reichen rechnerisch ohnehin bis unters Dach.
// Koordinaten: u = quer (entlang der Haustürwand, Haustür bei 0), t = Tiefe ins Haus. Das Raster des Plans (lok/welt) liegt genauso: u = Achse „u“, t = Achse „v“.
import { hashText, mulberry32 } from './zufall.mjs';

// T: Treppenlauf (Beginn und Ende in der Tiefe, wie TREPPE_L), podest: Vorderkante Podest = Beginn der Treppe 1; absatz: Ende des Absatzes; l/r: Wände des Aufgangs; t1/t2: Mitte der Läufe
export const BLOCK = Object.freeze({ l: -0.75, r: 2.49, t1: 1.62, t2: -0.01, ab: 2.1, bis: 5.3, absatz: 7.35, flurAb: 5.45, hinten: 2.6, tief: 14, spalte: [3.6, 5.2], wohnung: [7.2, 11], rest: 3.2, abteil: 12, min: 2.7 });

// Welche Räume? innen(u, t) = liegt der Punkt im Haus (mit Abstand zur Außenwand)? masse = { u0, u1, v0, v1 } im Raster. Rückgabe: { zellen, linien, … } oder null (kein Platz)
export function blockPlan({ id, innen, masse, istOg, fenster = [] }) {
  const B = BLOCK, rnd = mulberry32(hashText(id + '#block'));   // EG und OG gleich
  const weit = (t, q) => { let s = 0; while (s < 200 && innen(q * (s + 0.1), t)) s += 0.1; return s; };   // freie Breite nach links (q = −1) oder rechts
  let D = 0; while (D < 200 && innen(0.2, D + 0.45)) D += 0.1; D += 0.45;
  if (D < B.absatz + 0.9) return null;
  const T = D > B.tief + B.hinten + 1 ? B.tief : D, hinten = T - B.absatz >= B.hinten + 0.3, ende = hinten ? B.absatz : T;   // ende: Rückwand des Aufgangs
  // Trennwände weichen den Fenstern der Vorder- und Rückwand aus
  const amFenster = u => fenster.filter(f => Math.abs(f[0] - u) < 0.7 && (f[1] < 1.2 || f[1] > T - 1.2)).length, ruecken = (u, max = 0.9) => { let best = u, w = 1e9; for (let d = 0; d <= max; d += 0.1) for (const q of [1, -1]) { const n = amFenster(u + q * d) * 10 + d; if (n < w - 1e-9) { w = n; best = u + q * d; } } return best; };
  const zellen = [], linien = [], platz = q => Math.min(weit(1.2, q), weit(4, q), weit(Math.min(T - 0.8, 6.4), q));
  const zelle = (u0, u1, v0, v1, was) => { zellen.push({ u0: Math.min(u0, u1), u1: Math.max(u0, u1), v0, v1, ...was }); };
  // größte freie Breite in der Tiefe 0,6 m … T (verwinkelte Umrisse: dort geht das Haus neben der engsten Stelle weiter)
  const weitest = (q, bis = T) => { let m = 0; for (let t = 0.6; t < bis - 0.5; t += 0.4) m = Math.max(m, weit(t, q)); return m; };
  // abgeteilte leere Räume der Nachbaraufgänge im Rechteck, höchstens abteil × 14 m
  const leer = (u0, u1, v0, v1) => {
    const [a, b] = u0 < u1 ? [u0, u1] : [u1, u0], nu = Math.max(1, Math.round((b - a - 1) / B.abteil)), nv = Math.max(1, Math.ceil((v1 - v0 - 3) / 14)), us = [a], vs = [v0]; for (let i = 1; i < nu; i++) us.push(ruecken(a + (b - a) * i / nu)); us.push(b); for (let i = 1; i < nv; i++) vs.push(v0 + (v1 - v0) * i / nv); vs.push(v1);
    for (let i = 0; i < nu; i++) for (let j = 0; j < nv; j++) zelle(us[i], us[i + 1], vs[j], vs[j + 1], { whg: -1 - zellen.length, typ: 'leer', zu: true });
    for (const u of us.slice(1, -1)) linie('u', u, v0, v1); for (const v of vs.slice(1, -1)) linie('v', v, a, b);
  };
  // ---- Aufgang; an einer Seite ohne Platz für eine Wohnung reicht er bis zur Außenwand
  const L = platz(-1), R = platz(1), hatL = L + B.l >= B.min, hatR = R - B.r >= B.min;
  if (!hatL && !hatR) return null;
  const engL = !hatL && weitest(-1, ende) + B.l < B.min, engR = !hatR && weitest(1, ende) - B.r < B.min, tl = engL ? masse.u0 : B.l, tr = engR ? masse.u1 : B.r;   // eng: neben dem Aufgang ist überall nur ein Streifen, er gehört dazu
  zelle(tl, tr, masse.v0, ende, { whg: 0, typ: 'treppenhaus' });
  // ---- Wohnungen
  let nr = 0; function linie(achse, pos, e0, e1) { linien.push({ achse, pos, e0: Math.min(e0, e1), e1: Math.max(e0, e1) }); }
  if (!engL) linie('u', B.l, masse.v0, T); if (!engR) linie('u', B.r, masse.v0, T);
  const seite = (q, frei) => {
    const w0 = q < 0 ? B.l : B.r, platzU = frei - Math.abs(w0); let W = Math.min(platzU + 1, B.wohnung[0] + rnd() * (B.wohnung[1] - B.wohnung[0])); const ganz = platzU - W < B.rest; if (ganz) W = Math.min(platzU + 1, 40);
    const rand = q < 0 ? masse.u0 : masse.u1, aussen = ganz && weitest(q) - frei < 1.5 ? rand : ganz ? w0 + q * platzU : ruecken(w0 + q * W), breit = Math.abs(aussen - w0), nutz = Math.min(breit, platzU), whg = ++nr;
    const zwei = nutz >= 6.4, s1 = ruecken(w0 + q * Math.max(B.spalte[0], Math.min(B.spalte[1], nutz * (0.44 + rnd() * 0.08))), 0.6);
    // vorn: Wohnzimmer (und Schlafzimmer), Mitte: Flur mit Bad am Ende, hinten: Küche (und Kinderzimmer)
    if (zwei) { zelle(w0, s1, masse.v0, B.flurAb, { whg, typ: 'wohnzimmer' }); zelle(s1, aussen, masse.v0, B.flurAb, { whg, typ: 'schlafzimmer' }); linie('u', s1, masse.v0, B.flurAb); } else zelle(w0, aussen, masse.v0, B.flurAb, { whg, typ: 'wohnzimmer' });
    linie('v', B.flurAb, w0, aussen);
    const flurBis = hinten ? B.absatz : T, bad = zwei && nutz - Math.abs(s1 - w0) >= 3.9 ? s1 + q * 1.9 : null;   // der Flur reicht 1,9 m hinter die Zimmerwand: Platz für die Tür zum zweiten Zimmer
    zelle(w0, bad ?? aussen, B.flurAb, flurBis, { whg, typ: 'flur', diele: true }); if (bad !== null) { zelle(bad, aussen, B.flurAb, flurBis, { whg, typ: 'bad' }); linie('u', bad, B.flurAb, flurBis); }
    if (hinten) { linie('v', flurBis, w0, aussen); if (zwei) { zelle(w0, s1, flurBis, T, { whg, typ: 'kueche' }); zelle(s1, aussen, flurBis, T, { whg, typ: 'kinderzimmer' }); linie('u', s1, flurBis, T); } else zelle(w0, aussen, flurBis, T, { whg, typ: 'kueche' }); }
    // Nachbaraufgänge: abgeteilte leere Räume
    if (Math.abs(rand - aussen) > 0.2) { linie('u', aussen, masse.v0, T); leer(aussen, rand, masse.v0, T); }
  };
  if (hatL) seite(-1, L); else if (!engL) leer(masse.u0, B.l, masse.v0, T); if (hatR) seite(1, R); else if (!engR) leer(B.r, masse.u1, masse.v0, T);
  if (hinten) { linie('v', ende, tl, tr); zelle(tl, tr, ende, T, { whg: ++nr, typ: 'wohnkueche', diele: true }); }   // Einzimmerwohnung geradeaus
  // ---- hinter der Tiefe T (Haustür an der Stirnseite): ebenfalls Nachbaraufgänge
  if (masse.v1 - T > (T < D ? 0.2 : 1.5)) { linie('v', T, masse.u0, masse.u1); leer(masse.u0, masse.u1, T, masse.v1); }
  else if (masse.v1 - T > 0.2) for (const c of zellen) if (Math.abs(c.v1 - T) < 1e-6) c.v1 = masse.v1;   // schräge Rückwand: Zellen bis zum Rand
  if (masse.v1 - T > 0.2 && masse.v1 - T <= 1.5 && T >= D) for (const l of linien) if (l.achse === 'u' && Math.abs(l.e1 - T) < 1e-6) l.e1 = masse.v1;
  return { zellen, linien, T, D, ende, wohnungen: nr, tl, tr, istOg };
}

// Darf zwischen zwei Zellen eine Tür sein? In einer Wohnung überall; vom Aufgang nur in die Diele jeder Wohnung; zu Nachbaraufgängen nie
export const blockTuer = (a, b) => !a.zu && !b.zu && (a.whg === b.whg || (a.whg === 0 && !!b.diele) || (b.whg === 0 && !!a.diele));

// Lage der Treppen im Raster: Treppe 1 (EG) und Treppe 2 (OG), Podest als Rechteck, Dachtür an der Seitenwand des Podests. welt(u, t) → [x, z], ri = Richtung „ins Haus“ [x, z]
export function blockTreppen(welt, ri, r3) {
  const B = BLOCK, m = (B.ab + B.bis) / 2, L = B.bis - B.ab, p = (u, t) => welt(u, t).map(r3), w = Math.atan2(ri[0], ri[1]);
  const lauf = (u, dreh) => { const s = dreh ? -1 : 1, [x, z] = p(u, m); return { x, z, w: r3(dreh ? w + Math.PI : w), ux: r3(ri[0] * s), uz: r3(ri[1] * s), L, unten: p(u, m - s * (L / 2 + 0.95)), oben: p(u, m + s * (L / 2 + 0.95)), einstieg: p(u, m - s * (L / 2 - 0.5)) }; };
  const pu0 = B.l + 0.06, pu1 = B.r - 0.06, pt0 = 0.32, pt1 = B.ab, [px, pz] = p((pu0 + pu1) / 2, (pt0 + pt1) / 2), quer = [-ri[1], ri[0]], q1 = welt(1, 0), q0 = welt(0, 0), qs = Math.sign((q1[0] - q0[0]) * quer[0] + (q1[1] - q0[1]) * quer[1]) || 1;   // quer: Weltrichtung von +u
  const qx = quer[0] * qs, qz = quer[1] * qs;
  return { t1: lauf(B.t1, false), t2: { ...lauf(B.t2, true), podest: { x: px, z: pz, ux: r3(ri[0]), uz: r3(ri[1]), hl: r3((pt1 - pt0) / 2), hb: r3((pu1 - pu0) / 2) }, dachtuer: [...p(B.r - 0.06, 1.2), r3(-qx), r3(-qz)], vor: p(B.r - 0.78, 1.2) } };
}
// liegt (x, z) auf dem Podest P?
export const aufPodest = (P, x, z) => { const dx = x - P.x, dz = z - P.z; return Math.abs(dx * P.ux + dz * P.uz) <= P.hl + 0.02 && Math.abs(dx * -P.uz + dz * P.ux) <= P.hb + 0.05; };
// Rahmen eines fertigen Hausplans: p(u, t) → [x, z], q = Weltrichtung von +u, ri = ins Haus (aus der Lage der Treppen, damit im Plan keine Zusatzdaten stehen)
export function blockRahmen(plan) {
  const T = plan.treppe, D = plan.og.treppe2.dachtuer, ri = [T.ux, T.uz], q = [-D[2], -D[3]], m = (BLOCK.ab + BLOCK.bis) / 2;
  return { ri, q, p: (u, t) => [T.x + q[0] * (u - BLOCK.t1) + ri[0] * (t - m), T.z + q[1] * (u - BLOCK.t1) + ri[1] * (t - m)], zu: (x, z) => [(x - T.x) * q[0] + (z - T.z) * q[1] + BLOCK.t1, (x - T.x) * ri[0] + (z - T.z) * ri[1] + m] };
}

// Raumaufteilung eines begehbaren Erdgeschosses (M4a) aus dem Hausumriss: deterministisch (Zufall aus der Haus-Id), Server, Client und Werkzeug rechnen dasselbe.
// Ablauf (nach dem 2D-Vorbild innen.mjs/innen_fein.mjs: BSP-Zimmer, Spannbaum von Türen, höchstens eine Zusatztür, Eingangsraum = Flur, Zimmerarten
// wohnzimmer/kueche/schlafzimmer/abstell, kleinster Raum = bad): 1. Hauptachse = längste Kante, in dieser Achse rechnen alle Zellen als Rechtecke.
// 2. BSP teilt das Rechteck an Linien (Zahl der Zellen nach Fläche); Zellen zählen nur, soweit sie im Umriss liegen (innen = Abstand zur Außenwand ≥ 0,32 m).
// 3. Wandabschnitte zwischen Nachbarzellen; vom Flur aus Spannbaum, nicht erreichbare Zellen verschmelzen mit dem Nachbarn. 4. Türen (1,1 m) in den längsten Abschnitt.
// 5. Außenwände: Umrisskanten 0,3 m nach innen, Haustür + Fenster als Öffnungen. 6. Möbel (innenmoebel.mjs).
// Ergebnis (nur Zahlen/Texte, JSON): { id, nr, yf, ring, bbox, waende, tueren, raeume, moebel, behaelter, fenster, eingang, zombiePlaetze }.
import { imPolygon, randAbstand } from './kollision.mjs';
import { mulberry32, hashText } from './zufall.mjs';
import { moebelPlatzieren } from './innenmoebel.mjs';
import { hausZustand } from './innenzustand.mjs';
import { halleAusbauen } from './grosshalle.mjs';
import { stueckAus, kreisTrifft, wandStuecke, stueckeUeberlappen } from './innenstuecke.mjs';
import { BLOCK, blockPlan, blockTuer, blockTreppen } from './wohnblock.mjs';

export const RAUM_KERN = 1.8, KERN_WAND = 0.06;   // 0.99.68 m (vorher 1,4): Durchmesser des freien Kreises je Raum (Maske ohne Außenwand; darunter liegen rund 1 % der Räume); halbe Innenwand
export const WAND_AUSSEN = 0.3, WAND_INNEN = 0.12, RAUM_HOEHE = 2.6, TUER_B = 1.1, TUER_H = 2.1, RAND_MASKE = 0.32;
// Weitere Zugänge des Safehouse (Kirche): Brüstung und Sturz der Fenster (m über dem Hausboden), Breite, Abstand von der Haustür bzw. Seitentür entlang der Wand,
// Mindestlänge einer Wand, die Zugänge bekommt (die kurzen Wände der Vorsprünge bleiben zu)
export const FENSTER_Z = { b: 1.3, y0: 0.85, y1: 2.15, abstand: 6, wandMin: 15 };
const r3 = v => Math.round(v * 1000) / 1000;

export const DBG = { tuer: 0, tuer2: 0, kand: 0, mask: 0, wand: 0, haus: 0, ok: 0 };
export const GESCHOSS_H = 2.8, TREPPE_L = 3.2, TREPPE_B = 1.3, TREPPE_WAND = 0.12;   // Geschosshöhe, Treppenlänge/-breite (lichte Breite), Treppenwand

// Mehrere Versuche mit anderem Zufall, falls ein Raum selbst ohne Möbel nicht erreichbar wäre (sehr verwinkelte Umrisse); der beste Versuch gewinnt.
// Erdgeschoss mit Treppe (wenn etagen >= 2 und eine Stelle gefunden wird), danach das Obergeschoss (plan.og) um die Treppenöffnung herum.
export function bauePlan(eingabe) {
  if (eingabe.halle) { const p = bauePlanEinmal({ ...eingabe, wantOg: false, etagen: 1 }, 0); p.etagen = 1; if (eingabe.halle !== true) p.hoeheEtagen = eingabe.etagen ?? 1; if (eingabe.gross) halleAusbauen(p, { hoehe: eingabe.hoehe, art: eingabe.gross === true ? null : eingabe.gross, raumH: eingabe.raumH ?? null, ebH: eingabe.ebH ?? null, ohneFenster: !!eingabe.ohneFenster, werkstatt: eingabe.werkstatt ?? null }); return p; }   // 0.99.47 Großhalle mit Galerie (gemeinsam/grosshalle.mjs)   // Halle (Kirche = Safehouse; 'gewerbe' = Lagerhalle, P7): ein Raum, kein Raster, kein Obergeschoss
  if (eingabe.block) { const p = blockBauen(eingabe); if (p) return p; }   // 24.12. Hochhaus mit Treppenhaus und Wohnungen (gemeinsam/wohnblock.mjs)
  let beste = null;
  const schlecht = p => p.warnungen.filter(w => w.startsWith('UNERREICHBAR')).length;
  for (let salz = 0; salz < 8; salz++) {
    const p = bauePlanEinmal({ ...eingabe, wantOg: (eingabe.etagen ?? 1) >= 2 }, salz), n = schlecht(p);
    const wert = n * 2 + (!p.treppe && (eingabe.etagen ?? 1) >= 2 ? 1 : 0);   // Treppe ohne Probleme > keine Treppe > Treppe mit Problemen
    if (!beste || wert < beste.n) beste = { p, n: wert }; if (!wert) break;
  }
  if (beste.p.warnungen.some(w => w.includes('UNERREICHBAR Treppe'))) {   // Treppe lässt sich nirgends sinnvoll platzieren: Haus ohne OG
    let b2 = null;
    for (let salz = 0; salz < 8; salz++) { const p = bauePlanEinmal({ ...eingabe, wantOg: false }, salz), n = schlecht(p); if (!b2 || n < b2.n) b2 = { p, n }; if (!n) break; }
    beste = b2;
  }
  const plan = beste.p; plan.etagen = eingabe.etagen ?? 1;
  if (plan.treppe) {
    let og = null;
    for (let salz = 0; salz < 6; salz++) {
      const fen = (eingabe.fensterAlle ?? eingabe.fenster ?? []).filter(f => f.y >= eingabe.yf + GESCHOSS_H + (eingabe.fensterAb ?? FENSTER_AB) && f.y <= eingabe.yf + 2 * GESCHOSS_H - 0.4);
      const o = bauePlanEinmal({ id: eingabe.id, nr: eingabe.nr + 'o', ring: eingabe.ring, tuer: { x: plan.treppe.oben[0] + plan.treppe.ux * 0.8, z: plan.treppe.oben[1] + plan.treppe.uz * 0.8, nx: plan.treppe.ux, nz: plan.treppe.uz }, yf: eingabe.yf + GESCHOSS_H, fenster: fen }, salz, { treppe: plan.treppe });
      const n = schlecht(o); if (!og || n < og.n) og = { o, n }; if (!n) break;
    }
    const o = og.o; plan.og = { yf: o.yf, waende: o.waende, tueren: o.tueren, raeume: o.raeume, moebel: o.moebel, behaelter: o.behaelter, fenster: o.fenster, eingang: o.eingang, zombiePlaetze: o.zombiePlaetze, verstecke: o.verstecke, geheim: o.geheim, warnungen: o.warnungen };
  }
  return plan;
}

// m: Unterkante der Fenster über dem Boden des Obergeschosses. Am Hang sitzen die Reihen der Talseite tiefer und fielen dort ganz weg (außen Fenster, innen Wand);
// eingabe.fensterAb (tools/innen_vorbereiten.mjs ZOMBI3D_FENSTER_AB, bisher nur Kertsch) lässt sie zu, sichtbar bleibt der Teil über dem Boden
const FENSTER_AB = 0.1;
// Hochhaus: EG und 1. OG mit demselben Grundriss, Treppen fest; null = der Umriss gibt das nicht her (dann der gewöhnliche Plan)
function blockBauen(e) {
  const schlecht = p => p.warnungen.filter(w => w.startsWith('UNERREICHBAR')).length, suche = f => { let best = null; for (let salz = 0; salz < 6; salz++) { const p = f(salz); if (!p) return null; const n = schlecht(p); if (!best || n < best.n) best = { p, n }; if (!n) break; } return best.p; };
  const fen = (von, bis) => (e.fensterAlle ?? e.fenster ?? []).filter(f => f.y >= von && f.y <= bis);
  const plan = suche(salz => bauePlanEinmal({ ...e, wantOg: true }, salz)); if (!plan?.treppe) return null; plan.etagen = e.etagen ?? 1; plan.block = true;
  const T = plan.treppe, yo = e.yf + GESCHOSS_H;
  const o = suche(salz => bauePlanEinmal({ id: e.id, nr: e.nr + 'o', ring: e.ring, block: { tuer: e.tuer }, tuer: { x: T.oben[0] + T.ux * 0.8, z: T.oben[1] + T.uz * 0.8, nx: T.ux, nz: T.uz }, yf: yo, fenster: fen(yo + (e.fensterAb ?? FENSTER_AB), yo + GESCHOSS_H - 0.4) }, salz, { treppe: T })); if (!o) return null;
  plan.og = { yf: o.yf, waende: o.waende, tueren: o.tueren, raeume: o.raeume, moebel: o.moebel, behaelter: o.behaelter, fenster: o.fenster, eingang: o.eingang, zombiePlaetze: o.zombiePlaetze, verstecke: o.verstecke, geheim: o.geheim, warnungen: o.warnungen, treppe2: o.treppe2 };
  return plan;
}

function bauePlanEinmal({ id, nr, ring, tuer, yf, fenster = [], wantOg = false, halle = false, thema = null, block = null }, salz = 0, og = null) {
  const istOg = !!og, rnd = mulberry32(hashText(id + (istOg ? '#o' : '')) ^ 0x4d4 ^ Math.imul(salz, 0x9e3779b1));
  // ---- Hauptachse: längste Kante
  let theta = 0, best = 0;
  for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) { const l = Math.hypot(ring[i][0] - ring[j][0], ring[i][1] - ring[j][1]); if (l > best) { best = l; theta = Math.atan2(ring[i][1] - ring[j][1], ring[i][0] - ring[j][0]); } }
  const btuer = block ? block.tuer ?? tuer : null; if (block) theta = Math.atan2(btuer.nx, -btuer.nz);   // Hochhaus: Achse v zeigt von der Haustür ins Haus
  theta = Math.round(theta * 1000) / 1000;
  const C = Math.cos(theta), S = Math.sin(theta);
  const lok = (x, z) => [x * C + z * S, -x * S + z * C], welt = (u, v) => [u * C - v * S, u * S + v * C];
  const lring = ring.map(p => lok(p[0], p[1]));
  const bb = { u0: Math.min(...lring.map(p => p[0])), u1: Math.max(...lring.map(p => p[0])), v0: Math.min(...lring.map(p => p[1])), v1: Math.max(...lring.map(p => p[1])) };
  // ---- Maske (0,2-m-Raster): innen = im Umriss, ≥ RAND_MASKE von der Außenkante
  // OG: die Treppenöffnung (Treppe + 0,45 m ringsum) ist keine Raumfläche
  const loch = istOg ? stueckAus(og.treppe.x, og.treppe.z, og.treppe.w, TREPPE_B + 0.9, TREPPE_L + 0.9) : null, imLoch = (x, z) => !!loch && kreisTrifft(loch, x, z, 0);
  const ST = 0.2, nu = Math.ceil((bb.u1 - bb.u0) / ST) + 1, nv = Math.ceil((bb.v1 - bb.v0) / ST) + 1, gitter = new Uint8Array(nu * nv);
  for (let a = 0; a < nu; a++) for (let b = 0; b < nv; b++) { const [x, z] = welt(bb.u0 + a * ST, bb.v0 + b * ST); gitter[a * nv + b] = imPolygon(ring, x, z) && randAbstand(ring, x, z) >= RAND_MASKE && !imLoch(x, z) ? 1 : 0; }
  const maske = (u, v) => { const a = Math.round((u - bb.u0) / ST), b = Math.round((v - bb.v0) / ST); return a >= 0 && b >= 0 && a < nu && b < nv && gitter[a * nv + b] === 1; };
  // 0.99.60 (Gregor, Punkt 11 „Pkt 1205: Räume und Türen zu eng“): Passt ein freier Kreis mit Durchmesser RAUM_KERN in die Zelle (Maske und Zellränder)?
  // Vorher prüfte die Teilung nur das Hüllrechteck (≥ 1,9 m): schräge Umrisse ergaben schmale Streifen und spitze Zwickel. Kreis statt Quadrat: unabhängig von der Richtung.
  const RAD = Math.ceil(RAUM_KERN / 2 / ST) + 1, ABST = new Float32Array(nu * nv);   // Abstand jeder Maskenzelle zur nächsten Nicht-Maskenzelle (m, bis RAD Zellen)
  for (let a = 0; a < nu; a++) for (let b = 0; b < nv; b++) {
    if (!gitter[a * nv + b]) continue;
    let d2 = RAD * RAD;
    for (let da = -RAD; da <= RAD; da++) for (let db = -RAD; db <= RAD; db++) { const q = da * da + db * db; if (q >= d2) continue; const x = a + da, y = b + db; if (x < 0 || y < 0 || x >= nu || y >= nv || !gitter[x * nv + y]) d2 = q; }
    ABST[a * nv + b] = Math.sqrt(d2) * ST - ST / 2;
  }
  const kern = (c, k = RAUM_KERN) => {
    const r = k / 2;
    for (let a = Math.max(0, Math.ceil((c.u0 - bb.u0) / ST)); a < nu && bb.u0 + a * ST <= c.u1; a++) {
      const u = bb.u0 + a * ST; if (Math.min(u - c.u0, c.u1 - u) - KERN_WAND < r) continue;
      for (let b = Math.max(0, Math.ceil((c.v0 - bb.v0) / ST)); b < nv && bb.v0 + b * ST <= c.v1; b++) {
        const v = bb.v0 + b * ST; if (ABST[a * nv + b] >= r && Math.min(v - c.v0, c.v1 - v) - KERN_WAND >= r) return true;
      }
    }
    return false;
  };
  const maskeW = (x, z) => imPolygon(ring, x, z) && randAbstand(ring, x, z) >= RAND_MASKE && !imLoch(x, z);
  const deckung = c => { let n = 0; for (let u = c.u0 + 0.1; u < c.u1; u += 0.4) for (let v = c.v0 + 0.1; v < c.v1; v += 0.4) if (maske(u, v)) n++; return n * 0.16; };
  const deckBox = c => { let u0 = 1e9, u1 = -1e9, v0 = 1e9, v1 = -1e9; for (let u = c.u0 + 0.1; u < c.u1; u += 0.2) for (let v = c.v0 + 0.1; v < c.v1; v += 0.2) if (maske(u, v)) { u0 = Math.min(u0, u); u1 = Math.max(u1, u); v0 = Math.min(v0, v); v1 = Math.max(v1, v); } return { u0, u1, v0, v1 }; };
  const flaeche = deckung({ ...bb });
  const lfen = fenster.map(f => lok(f.x, f.z)), ltuer = lok(tuer.x, tuer.z);

  // ---- 1. BSP
  const n_ziel = halle ? 1 : Math.max(1, (flaeche < 16 ? 1 : flaeche < 28 ? 2 : flaeche < 52 ? 3 : flaeche < 80 ? 4 : flaeche < 115 ? 5 : flaeche < 160 ? 6 : 7) - (salz >= 3 ? 1 : 0) - (salz >= 5 ? 1 : 0));   // spätere Versuche: weniger Räume
  const zellen = [{ ...bb, fl: flaeche }], linien = [];
  for (let versuch = 0; zellen.length < n_ziel && versuch < 30; versuch++) {
    const kand = zellen.filter(c => !c.fest).sort((a, b) => b.fl - a.fl)[0]; if (!kand) break;
    const tb = deckBox(kand), achse = tb.u1 - tb.u0 >= tb.v1 - tb.v0 ? 'u' : 'v', [t0, t1] = achse === 'u' ? [tb.u0, tb.u1] : [tb.v0, tb.v1];
    let gut = null;
    for (const f of [0.5, 0.42, 0.58, 0.36, 0.64, 0.46, 0.54, 0.4, 0.6, 0.3, 0.34, 0.66, 0.7, 0.38, 0.62, 0.44, 0.56, 0.32, 0.68]) {
      const pos = Math.round((t0 + (t1 - t0) * f) * 10) / 10;
      const a = achse === 'u' ? { ...kand, u1: pos } : { ...kand, v1: pos }, b = achse === 'u' ? { ...kand, u0: pos } : { ...kand, v0: pos };
      a.fl = deckung(a); b.fl = deckung(b); if (a.fl < 5 || b.fl < 5) continue;
      const ba = deckBox(a), bb2 = deckBox(b);
      if ((achse === 'u' ? ba.u1 - ba.u0 : ba.v1 - ba.v0) < 1.9 || (achse === 'u' ? bb2.u1 - bb2.u0 : bb2.v1 - bb2.v0) < 1.9) continue;
      const fen = lfen.filter(w => Math.abs((achse === 'u' ? w[0] : w[1]) - pos) < 0.65).length;
      const naheTuer = Math.abs(pos - (achse === 'u' ? ltuer[0] : ltuer[1])) < 1.4 && (achse === 'u' ? ltuer[1] >= kand.v0 - 1.2 && ltuer[1] <= kand.v1 + 1.2 : ltuer[0] >= kand.u0 - 1.2 && ltuer[0] <= kand.u1 + 1.2);   // Trennwand nie an der Haustür
      const score = fen * 3 + Math.abs(f - 0.5) * 2 + rnd() * 0.1 + (naheTuer ? 50 : 0);
      if (!gut || score < gut.score) gut = { score, pos, a, b };
    }
    if (!gut) { kand.fest = true; continue; }
    zellen.splice(zellen.indexOf(kand), 1, gut.a, gut.b);
    linien.push({ achse, pos: gut.pos, e0: achse === 'u' ? kand.v0 : kand.u0, e1: achse === 'u' ? kand.v1 : kand.u1 });
  }
  let bt = null;
  if (block) {
    const o = lok(btuer.x, btuer.z), innenP = (u, t) => { const [x, z] = welt(o[0] + u, o[1] + t); return imPolygon(ring, x, z) && randAbstand(ring, x, z) >= RAND_MASKE; };
    bt = blockPlan({ id, innen: innenP, masse: { u0: bb.u0 - o[0], u1: bb.u1 - o[0], v0: bb.v0 - o[1], v1: bb.v1 - o[1] }, istOg, fenster: lfen.map(f => [f[0] - o[0], f[1] - o[1]]) }); if (!bt) return null; bt.o = o;
    zellen.length = linien.length = 0; for (const c of bt.zellen) { const q = { ...c, u0: c.u0 + o[0], u1: c.u1 + o[0], v0: c.v0 + o[1], v1: c.v1 + o[1] }; q.fl = deckung(q); if (q.zu && q.fl < 1.5) q.tot = true; zellen.push(q); }
    for (const l of bt.linien) { const [a, b] = l.achse === 'u' ? [o[0], o[1]] : [o[1], o[0]]; linien.push({ achse: l.achse, pos: l.pos + a, e0: l.e0 + b, e1: l.e1 + b }); }
  }
  // Wandabschnitte im Hochhaus laufen auch neben der Treppenöffnung (dort ist die Maske leer)
  const maskeV = !bt || !istOg ? maske : (u, v) => { const [x, z] = welt(u, v); return imPolygon(ring, x, z) && randAbstand(ring, x, z) >= RAND_MASKE; };
  const zelleAn = (u, v) => zellen.findIndex(c => u >= c.u0 && u < c.u1 && v >= c.v0 && v < c.v1);

  // ---- 2. Wandabschnitte zwischen Nachbarzellen
  const abschn = [];   // { li, t0, t1, a, b } (t = Koordinate entlang der Linie, a/b = Zellenindex beiderseits)
  linien.forEach((ln, li) => {
    let lauf = null;
    const schliesse = () => { if (lauf && lauf.t1 - lauf.t0 >= 0.25) abschn.push(lauf); lauf = null; };
    for (let t = ln.e0 + 0.05; t < ln.e1; t += 0.1) {
      const p1 = ln.achse === 'u' ? [ln.pos - 0.25, t] : [t, ln.pos - 0.25], p2 = ln.achse === 'u' ? [ln.pos + 0.25, t] : [t, ln.pos + 0.25];
      if (!maskeV(...p1) || !maskeV(...p2)) { schliesse(); continue; }
      const a = zelleAn(...p1), b = zelleAn(...p2);
      if (a < 0 || b < 0 || a === b) { schliesse(); continue; }
      if (lauf && lauf.a === a && lauf.b === b) lauf.t1 = t + 0.05; else { schliesse(); lauf = { li, t0: t - 0.05, t1: t + 0.05, a, b }; }
    }
    schliesse();
  });

  // ---- 3. Eingang, Flur, Gruppen (Räume), Spannbaum
  const nrm = Math.hypot(tuer.nx, tuer.nz) || 1, nx = tuer.nx / nrm, nz = tuer.nz / nrm;
  let ein = [tuer.x - nx * 0.8, tuer.z - nz * 0.8];
  if (!maskeW(...ein)) for (const d of [0.6, 1.0, 1.3, 0.45]) { const q = [tuer.x - nx * d, tuer.z - nz * d]; if (maskeW(...q)) { ein = q; break; } }
  let flurZelle = zelleAn(...lok(...ein)); if (flurZelle < 0) flurZelle = zellen.map((c, i) => [i, Math.hypot((c.u0 + c.u1) / 2 - lok(...ein)[0], (c.v0 + c.v1) / 2 - lok(...ein)[1])]).sort((p, q) => p[1] - q[1])[0][0];
  // Türposition: mindestens 0,85 m von der Außenkante (Körperradius 0,4 + Außenwand 0,3 + Luft); ein Abschnitt ist nur „türbar“, wenn so eine Stelle existiert
  const tuerGut = (a, t) => { const ln = linien[a.li], [x, z] = ln.achse === 'u' ? welt(ln.pos, t) : welt(t, ln.pos); return randAbstand(ring, x, z) >= 0.85; };
  const tuerStellen = a => { const aus = []; for (let t = a.t0 + TUER_B / 2 + 0.25; t <= a.t1 - TUER_B / 2 - 0.25; t += 0.1) if (tuerGut(a, t)) aus.push(t); return aus; };
  const grp = zellen.map((_, i) => i), tuerbar = a => (!bt || blockTuer(zellen[a.a], zellen[a.b])) && a.t1 - a.t0 >= TUER_B + 0.5 && tuerStellen(a).length > 0;
  const gruppenBaum = () => {   // BFS über Gruppen: Rückgabe { erreicht:Set, kanten:[[ga,gb,abschnitt]] }
    const erreicht = new Set([grp[flurZelle]]), kanten = [], reihe = [grp[flurZelle]];
    while (reihe.length) {
      const g = reihe.shift();
      const nach = new Map();   // Nachbargruppe → längster tuerbarer Abschnitt
      for (const a of abschn) { const ga = grp[a.a], gb = grp[a.b]; if (ga === gb || !tuerbar(a)) continue; const o = ga === g ? gb : gb === g ? ga : -1; if (o < 0 || erreicht.has(o)) continue; if (!nach.has(o) || nach.get(o).t1 - nach.get(o).t0 < a.t1 - a.t0) nach.set(o, a); }
      for (const [o, a] of [...nach].sort((p, q) => p[0] - q[0])) { erreicht.add(o); kanten.push([g, o, a]); reihe.push(o); }
    }
    return { erreicht, kanten };
  };
  let baum;
  for (let runde = 0; runde < 20; runde++) {
    baum = gruppenBaum();
    const alle = new Set(grp.filter((_, i) => zellen[i].fl >= 0.5 && !zellen[i].zu)); if ([...alle].every(g => baum.erreicht.has(g))) break;
    // eine nicht erreichte Gruppe mit einer erreichten (beliebiger Abschnitt) verschmelzen; sonst Rest streichen
    let getan = false;
    for (const a of abschn) { const ga = grp[a.a], gb = grp[a.b]; if (ga !== gb && baum.erreicht.has(ga) !== baum.erreicht.has(gb) && (!bt || (zellen[a.a].whg === zellen[a.b].whg && !zellen[a.a].zu))) { const von = baum.erreicht.has(ga) ? gb : ga, zu = baum.erreicht.has(ga) ? ga : gb; for (let i = 0; i < grp.length; i++) if (grp[i] === von) grp[i] = zu; getan = true; break; } }
    if (!getan && bt) { zellen.forEach((c, i) => { if (!c.zu && !baum.erreicht.has(grp[i])) { if (c.fl < 0.5) c.tot = true; else Object.assign(c, { zu: true, typ: 'leer', whg: -100 - i }); } }); break; }   // Wohnung ohne Platz für eine Tür: gehört zum Nachbaraufgang
    if (!getan) { for (let i = 0; i < grp.length; i++) if (!baum.erreicht.has(grp[i])) zellen[i].tot = true; break; }
  }
  // 0.99.60 (Punkt 11): Räume aus einer einzigen Zelle, in die kein freier Kreis von RAUM_KERN passt (schmaler Streifen, spitzer Zwickel an schrägen Außenwänden),
  // gehen im Nachbarraum mit der längsten gemeinsamen Wand auf (die Wand dazwischen entfällt). Erst hier, nach dem Zufall der Teilung: andere Häuser bleiben gleich.
  for (let runde = 0; runde < 4; runde++) {
    let getan = false;
    for (let i = 0; i < zellen.length && !getan; i++) {
      if (zellen[i].tot || grp.some((g, j) => j !== i && g === grp[i] && !zellen[j].tot) || (bt ? zellen[i].zu || !zellen[i].whg || kern(zellen[i], 1.3) : kern(zellen[i]))) continue;
      let best = null; for (const a of abschn) { const o = a.a === i ? a.b : a.b === i ? a.a : -1; if (o < 0 || zellen[o].tot || grp[o] === grp[i] || (bt && zellen[o].whg !== zellen[i].whg)) continue; if (!best || a.t1 - a.t0 > best.t1 - best.t0) best = { ...a, o }; }
      if (!best) continue;
      const von = grp[i], zu = grp[best.o]; for (let k = 0; k < grp.length; k++) if (grp[k] === von) grp[k] = zu;
      if (baum.kanten.length) baum = gruppenBaum();
      getan = true;
    }
    if (!getan) break;
  }
  const lebend = zellen.map((c, i) => (c.tot ? -1 : i)).filter(i => i >= 0);
  const gruppen = [...new Set(lebend.map(i => grp[i]))].sort((a, b) => (a === grp[flurZelle] ? -1 : b === grp[flurZelle] ? 1 : a - b));   // 0 = Flur
  const raumNr = new Map(gruppen.map((g, i) => [g, i])), raumVonZelle = i => (zellen[i].tot ? -1 : raumNr.get(grp[i]));

  // ---- Türen in die Spannbaum-Kanten (+ höchstens eine Zusatztür)
  const tueren = [], waende = [];
  const innenTueren = [];   // { li, t (Mitte), a, b }
  for (const [g1, g2, a] of baum.kanten) if (raumNr.has(g1) && raumNr.has(g2)) innenTueren.push(waehleTuer(a, g1, g2));
  const zusatz = abschn.filter(a => tuerbar(a) && raumNr.has(grp[a.a]) && raumNr.has(grp[a.b]) && grp[a.a] !== grp[a.b] && !innenTueren.some(t => (grp[t.a] === grp[a.a] && grp[t.b] === grp[a.b]) || (grp[t.a] === grp[a.b] && grp[t.b] === grp[a.a])));
  if (zusatz.length && rnd() < 0.5) { const a = zusatz.sort((p, q) => (q.t1 - q.t0) - (p.t1 - p.t0))[0]; innenTueren.push(waehleTuer(a, grp[a.a], grp[a.b])); }
  function waehleTuer(a) {
    const st = tuerStellen(a), gerade = bt && linien[a.li].achse === 'v' && (!zellen[a.a].whg || !zellen[a.b].whg), mitte = gerade ? bt.o[0] + BLOCK.t2 : (a.t0 + a.t1) / 2 + (rnd() * 2 - 1) * 0.4;   // gerade: Tür geradeaus am Absatz, rechts daneben ist der Aufzug
    const t = st.length ? st.reduce((bst, c) => (Math.abs(c - mitte) < Math.abs(bst - mitte) ? c : bst)) : (a.t0 + a.t1) / 2;   // Wunschstelle: nahe der Mitte
    return { li: a.li, t: Math.round(t * 20) / 20, a: a.a, b: a.b };
  }

  // ---- Innenwände aus den Abschnitten (zwischen verschiedenen Räumen)
  const endeAussen = (ln, t, richtung) => {   // Abschnittsende am Rand (kein Nachbarabschnitt dahinter)? → bis in die Außenwand verlängern
    const p = tt => (ln.achse === 'u' ? [ln.pos, tt] : [tt, ln.pos]), q1 = ln.achse === 'u' ? [ln.pos - 0.25, t + richtung * 0.15] : [t + richtung * 0.15, ln.pos - 0.25], q2 = ln.achse === 'u' ? [ln.pos + 0.25, t + richtung * 0.15] : [t + richtung * 0.15, ln.pos + 0.25];
    if (maskeV(...q1) && maskeV(...q2)) return 0.06;
    let e = 0; for (; e < 1.0; e += 0.05) { const [x, z] = welt(...p(t + richtung * e)); if (!imPolygon(ring, x, z) || randAbstand(ring, x, z) < 0.2 || (!bt && imLoch(x, z))) break; }   // nicht in die Treppenöffnung hineinverlängern
    return e + 0.05;
  };
  abschn.forEach(a => {
    if (raumVonZelle(a.a) < 0 || raumVonZelle(a.b) < 0 || raumVonZelle(a.a) === raumVonZelle(a.b)) return;
    const ln = linien[a.li], e0 = endeAussen(ln, a.t0, -1), e1 = endeAussen(ln, a.t1, 1), s = a.t0 - e0, e = a.t1 + e1;
    const pa = ln.achse === 'u' ? welt(ln.pos, s) : welt(s, ln.pos), pb = ln.achse === 'u' ? welt(ln.pos, e) : welt(e, ln.pos);
    const w = { a: pa.map(r3), b: pb.map(r3), d: WAND_INNEN, aus: false, oe: [] };
    for (const t of innenTueren) if (t.li === a.li && t.a === a.a && t.b === a.b) {
      const u0 = t.t - TUER_B / 2 - s;
      w.oe.push([r3(u0), r3(u0 + TUER_B), 0, TUER_H, 'tuer']);
      const [x, z] = ln.achse === 'u' ? welt(ln.pos, t.t) : welt(t.t, ln.pos), nl = ln.achse === 'u' ? [1, 0] : [0, 1], nw = [nl[0] * C - nl[1] * S, nl[0] * S + nl[1] * C];   // Normale (a-Seite → b-Seite)
      const T = { id: `i${nr}_${innenTueren.indexOf(t)}`, x: r3(x), z: r3(z), nx: r3(nw[0]), nz: r3(nw[1]), b: TUER_B, haus: false, r1: raumVonZelle(t.a), r2: raumVonZelle(t.b) };
      if (bt && (!zellen[t.a].whg || !zellen[t.b].whg)) { if (!zellen[t.a].whg) Object.assign(T, { nx: r3(-nw[0]), nz: r3(-nw[1]), r1: T.r2, r2: T.r1 }); T.whg = Math.max(zellen[t.a].whg, zellen[t.b].whg) + (istOg ? bt.wohnungen : 0); }   // Wohnungstür: die Normale zeigt ins Treppenhaus
      tueren.push(T);
    }
    waende.push(w);
  });
  // ---- Außenwände: Umrisskanten
  const flaecheVorz = ring.reduce((s, p, i) => { const q = ring[(i + 1) % ring.length]; return s + (p[0] * q[1] - q[0] * p[1]); }, 0);
  const aussen = [];   // für Fenster/Tür: Kante → Wand
  for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) {
    const p = ring[j], q = ring[i], L = Math.hypot(q[0] - p[0], q[1] - p[1]); if (L < 0.12) continue;
    const dx = (q[0] - p[0]) / L, dz = (q[1] - p[1]) / L;
    let nix = dz, niz = -dx; if (flaecheVorz < 0) { nix = -nix; niz = -niz; }   // nach innen
    if (!imPolygon(ring, (p[0] + q[0]) / 2 + nix * 0.05, (p[1] + q[1]) / 2 + niz * 0.05)) { nix = -nix; niz = -niz; }
    const off = WAND_AUSSEN / 2 + 0.02, ver = WAND_AUSSEN / 2;
    const w = { a: [r3(p[0] + nix * off - dx * ver), r3(p[1] + niz * off - dz * ver)], b: [r3(q[0] + nix * off + dx * ver), r3(q[1] + niz * off + dz * ver)], d: WAND_AUSSEN, aus: true, oe: [], dx, dz, nix, niz, p, q, L };
    aussen.push(w);
  }
  const aufKante = (x, z, nxx, nzz, maxd = 0.3) => {
    let bestW = null, bd = maxd;
    // 25.12. hier stand noch „… > 1“: durch Rundung (1,0000001) fielen bei 22 Häusern alle Fenster einer genau senkrechten Seite weg
    for (const w of aussen) { if (-(w.nix * nxx + w.niz * nzz) < 0.6) continue; const dd = Math.abs((x - w.p[0]) * -w.dz + (z - w.p[1]) * w.dx), u = (x - w.p[0]) * w.dx + (z - w.p[1]) * w.dz; if (u < -0.1 || u > w.L + 0.1) continue; if (dd < bd) { bd = dd; bestW = w; } }
    return bestW;
  };
  const uAuf = (w, x, z) => (x - w.a[0]) * (w.b[0] - w.a[0]) / Math.hypot(w.b[0] - w.a[0], w.b[1] - w.a[1]) + (z - w.a[1]) * (w.b[1] - w.a[1]) / Math.hypot(w.b[0] - w.a[0], w.b[1] - w.a[1]);
  // Öffnung (Tür/Fenster) in ALLE Außenwände legen, die an der Stelle liegen: liegt der Mittelpunkt nahe einem Eckpunkt des Umrisses (oder teilt sich eine gerade Wand in
  // mehrere Kanten), würde sonst die Verlängerung der Nachbarkante die Öffnung zumauern
  const oeffnungAlle = (x, z, nxx, nzz, breite, y0, y1, typ) => {
    for (const w of aussen) {
      if (-(w.nix * nxx + w.niz * nzz) < 0.9) continue;
      const dl = Math.hypot(w.b[0] - w.a[0], w.b[1] - w.a[1]), ux = (w.b[0] - w.a[0]) / dl, uz = (w.b[1] - w.a[1]) / dl;
      if (Math.abs((x - w.a[0]) * -uz + (z - w.a[1]) * ux) > 0.4) continue;
      const u = (x - w.a[0]) * ux + (z - w.a[1]) * uz, u0 = Math.max(0, u - breite / 2), u1 = Math.min(dl, u + breite / 2);
      if (u1 - u0 > 0.05 && !w.oe.some(o => o[4] === typ && Math.abs(o[0] - u0) < 1e-3)) w.oe.push([r3(u0), r3(u1), y0, y1, typ]);
    }
  };
  const wt = istOg ? null : aufKante(tuer.x, tuer.z, nx, nz, 0.4);
  let haustuer = null;
  if (wt) {
    oeffnungAlle(tuer.x + wt.nix * 0.17, tuer.z + wt.niz * 0.17, nx, nz, TUER_B, 0, TUER_H, 'tuer');
    haustuer = { id: `t${nr}`, x: r3(tuer.x + wt.nix * 0.17), z: r3(tuer.z + wt.niz * 0.17), nx: r3(-wt.nix), nz: r3(-wt.niz), b: TUER_B, haus: true, r1: -1, r2: 0 };
    tueren.unshift(haustuer);
  }
  const zugaenge = halle === true && haustuer ? safehouseZugaenge(nr, aussen, wt, tuer) : [];
  for (const z of zugaenge) oeffnungAlle(z.x, z.z, z.nx, z.nz, z.b, z.y0, z.y1, 'zugang');
  const fensterListe = [];
  for (const f of fenster) {
    const nxx = Math.sin(f.yaw), nzz = Math.cos(f.yaw), w = aufKante(f.x, f.z, nxx, nzz, 0.3); if (!w) continue;
    const y0 = Math.max(0, f.y - yf), y1 = Math.min(RAUM_HOEHE - 0.12, f.y + f.h - yf); if (y1 - y0 < 0.4 || y0 > 2.2) continue;
    const u = uAuf(w, f.x, f.z), u0 = Math.max(0.05, u - f.b / 2), u1 = Math.min(Math.hypot(w.b[0] - w.a[0], w.b[1] - w.a[1]) - 0.05, u + f.b / 2);
    if (u1 - u0 < 0.3) continue;
    oeffnungAlle(f.x + w.nix * 0.17, f.z + w.niz * 0.17, nxx, nzz, u1 - u0, r3(y0), r3(y1), 'fenster');
    fensterListe.push({ x: r3(f.x - w.nix * -0.0 + w.nix * 0.45), z: r3(f.z + w.niz * 0.45), nx: r3(w.nix), nz: r3(w.niz), b: r3(u1 - u0), y0: r3(y0), y1: r3(y1) });
  }
  // Fenster der Zugänge: wie gewöhnliche Fenster (nx nach innen) – Tageslicht innen, hohe Möbel bleiben davor weg
  for (const z of zugaenge) if (z.art === 'fenster') fensterListe.push({ x: r3(z.x - z.nx * 0.28), z: r3(z.z - z.nz * 0.28), nx: r3(-z.nx), nz: r3(-z.nz), b: z.b, y0: z.y0, y1: z.y1 });
  for (const w of aussen) { delete w.dx; delete w.dz; delete w.nix; delete w.niz; delete w.p; delete w.q; delete w.L; waende.push(w); }

  // ---- Räume: Fläche, Polygone (Umriss an Zellrechtecken geschnitten), Mitte, Zimmerarten
  const raeume = gruppen.map(g => ({ zellen: lebend.filter(i => grp[i] === g), typ: 'abstell', flaeche: 0, polys: [], mx: 0, mz: 0 }));
  for (const r of raeume) {
    let sx = 0, sz = 0, n = 0;
    for (const i of r.zellen) { const c = zellen[i]; r.flaeche += c.fl; const pg = schneide(lring, c); if (pg.length >= 3) r.polys.push(pg.map(p => welt(p[0], p[1]).map(r3)));
      for (let u = c.u0 + 0.1; u < c.u1; u += 0.4) for (let v = c.v0 + 0.1; v < c.v1; v += 0.4) if (maske(u, v)) { const [x, z] = welt(u, v); sx += x; sz += z; n++; } }
    r.flaeche = Math.round(r.flaeche * 10) / 10; r.mx = r3(n ? sx / n : 0); r.mz = r3(n ? sz / n : 0);
  }
  raeume[0].typ = halle === true ? 'halle' : halle ? 'lagerhalle' : 'flur';
  const rest = raeume.slice(1).sort((a, b) => b.flaeche - a.flaeche);
  if (bt) for (const r of raeume) { const c = r.zellen.map(i => zellen[i]).sort((a, b) => b.fl - a.fl)[0]; r.typ = c.typ; if (c.zu) r.zu = true; else if (c.whg) r.whg = c.whg + (istOg ? bt.wohnungen : 0); }
  else if (halle) { /* ein Raum: Typ steht schon */ }
  else if (istOg) {   // Obergeschoss: Schlafzimmer, Kinderzimmer, Bad (kleinster Raum ab 3 m²), sonst Schlaf-/Abstellraum
    if (!rest.length) raeume[0].typ = 'schlafzimmer';
    else { const klein = [...rest].sort((a, b) => a.flaeche - b.flaeche)[0]; if (rest.length >= 2 && klein.flaeche >= 3) klein.typ = 'bad'; let k = 0; for (const r of rest) if (r.typ !== 'bad') r.typ = k++ === 1 ? 'kinderzimmer' : r.flaeche >= 8 ? 'schlafzimmer' : 'abstell'; if (!rest.some(r => r.typ === 'schlafzimmer')) rest[0].typ = 'schlafzimmer'; }
  }
  else if (!rest.length) raeume[0].typ = 'wohnkueche';
  else if (rest.length === 1) rest[0].typ = 'wohnkueche';
  else if (!istOg) { rest[0].typ = 'wohnzimmer'; rest[1].typ = 'kueche'; const klein = rest.slice(2).sort((a, b) => a.flaeche - b.flaeche); if (klein.length && klein[0].flaeche >= 3) klein[0].typ = 'bad'; for (const r of rest.slice(2)) if (r.typ !== 'bad') r.typ = r.flaeche >= 10 ? 'schlafzimmer' : 'abstell'; }

  // ---- Treppe (EG): Rechteck 1,3 × 3,2 m in einem Raum (Flur zuerst), Wände an beiden Längsseiten und am oberen Ende; OG: Geländer um die Öffnung
  let treppe = null, sperre = [], treppe2 = null;
  if (bt) {
    const TR = blockTreppen((u, t) => welt(bt.o[0] + u, bt.o[1] + t), welt(0, 1), r3), { t1, t2 } = TR;
    if (!istOg) {
      const ax = Math.cos(t1.w), az = -Math.sin(t1.w), hb = TREPPE_B / 2 + TREPPE_WAND / 2, hl = TREPPE_L / 2, pt = (a, l) => [r3(t1.x + ax * a + t1.ux * l), r3(t1.z + az * a + t1.uz * l)];
      for (const sg of [1, -1]) waende.push({ a: pt(sg * hb, -hl), b: pt(sg * hb, hl + TREPPE_WAND), d: TREPPE_WAND, aus: false, oe: [] });
      waende.push({ a: pt(-hb - TREPPE_WAND / 2, hl + TREPPE_WAND / 2), b: pt(hb + TREPPE_WAND / 2, hl + TREPPE_WAND / 2), d: TREPPE_WAND, aus: false, oe: [] });
      treppe = { ...t1, B: TREPPE_B, h: GESCHOSS_H, raum: 0, unten: t1.unten.map(r3), oben: t1.oben.map(r3), einstieg: t1.einstieg.map(r3) };
    } else {   // Geländer zwischen den Läufen und an der Vorderkante des Podests (th: zeichnet client/treppenhaus.mjs)
      const p = (u, t) => welt(bt.o[0] + u, bt.o[1] + t).map(r3), um = (BLOCK.t1 + BLOCK.t2) / 2, gel = (a, b) => waende.push({ a, b, d: 0.06, aus: false, h: 1.0, gel: true, th: true, oe: [] });
      gel(p(um, BLOCK.ab), p(um, BLOCK.bis)); gel(p(um, BLOCK.ab), p(BLOCK.r - 0.06, BLOCK.ab));
      treppe2 = { ...t2, B: TREPPE_B, h: GESCHOSS_H };
    }
    sperre = [{ x: t1.x, z: t1.z, w: t1.w, b: TREPPE_B + 0.3, t: TREPPE_L + 0.3 }, istOg ? { x: t1.oben[0], z: t1.oben[1], w: t1.w, b: 1.6, t: 1.5 } : { x: t1.unten[0], z: t1.unten[1], w: t1.w, b: 1.6, t: 1.5 }];
    // an der Seite ohne Platz für eine Wohnung gehört der schmale Streifen neben der Treppe zum Aufgang: Wand bis zum Absatz, damit Treppe, Podest und Dachtür an etwas stehen
    for (const [w, r] of [[BLOCK.l, bt.tl], [BLOCK.r, bt.tr]]) if (Math.abs(w - r) > 0.05) { const p = (u, t) => welt(bt.o[0] + u, bt.o[1] + t).map(r3); waende.push({ a: p(w, 0.25), b: p(w, BLOCK.flurAb), d: WAND_INNEN, aus: false, oe: [] }, { a: p(w, BLOCK.flurAb), b: p(r, BLOCK.flurAb), d: WAND_INNEN, aus: false, oe: [] }); }
    if (istOg) { const P = t2.podest; sperre.push({ x: t2.x, z: t2.z, w: t2.w, b: TREPPE_B + 0.3, t: TREPPE_L + 1.8 }, { x: P.x, z: P.z, w: t1.w, b: 2 * P.hb, t: 2 * P.hl }); }
  } else if (wantOg && !istOg) {
    const innenStk0 = waende.filter(w => !w.aus).flatMap(wandStuecke), tz = [{ x: tuer.x, z: tuer.z, r: 1.7 }];
        const reihe = raeume.map((r, i) => i).filter(i => raeume[i].flaeche >= 8).sort((a, b) => (a === 0 ? -1 : b === 0 ? 1 : raeume[b].flaeche - raeume[a].flaeche));
    const kand = [];
    for (const ri of reihe) for (const zi of raeume[ri].zellen) {
      const c = zellen[zi];
      for (let u = c.u0; u <= c.u1; u += 0.2) for (let v = c.v0; v <= c.v1; v += 0.2) {
        const [x, z] = welt(u, v);
        for (let kk = 0; kk < 4; kk++) {
          const w = Math.PI / 2 - theta + kk * Math.PI / 2, ux = Math.sin(w), uz = Math.cos(w), fp = stueckAus(x, z, w, TREPPE_B + 2 * TREPPE_WAND + 0.02, TREPPE_L + TREPPE_WAND);
          const unten = [x - ux * (TREPPE_L / 2 + 0.95), z - uz * (TREPPE_L / 2 + 0.95)], oben = [x + ux * (TREPPE_L / 2 + 0.95), z + uz * (TREPPE_L / 2 + 0.95)];
          let ok = maskeW(...unten) && maskeW(...oben) && randAbstand(ring, ...oben) >= 0.9 && randAbstand(ring, ...unten) >= 0.9;
          for (const [pu, pv] of [[-1, -1], [1, -1], [1, 1], [-1, 1], [0, -1], [0, 1], [-1, 0], [1, 0], [0, 0]]) { if (!ok) break; const px = x + pu * (TREPPE_B / 2 + 0.14) * Math.cos(w) + pv * (TREPPE_L / 2) * ux, pz = z - pu * (TREPPE_B / 2 + 0.14) * Math.sin(w) + pv * (TREPPE_L / 2) * uz; if (!maskeW(px, pz)) ok = false; else { const q = zelleAn(...lok(px, pz)); if (q < 0 || raumVonZelle(q) !== ri) ok = false; } }
          if (!ok) { DBG.mask++; continue; }
          const zugang = stueckAus(x - ux * (TREPPE_L / 2 + 0.85), z - uz * (TREPPE_L / 2 + 0.85), w, 1.5, 1.7);   // Zugang vor dem unteren Ende: keine Wand quer davor
          if (innenStk0.some(st => stueckeUeberlappen(fp, st, 0.15) || stueckeUeberlappen(zugang, st, 0.05))) { DBG.wand++; continue; }
          if (tz.some(zz => kreisTrifft(fp, zz.x, zz.z, zz.r))) { DBG.haus++; continue; }
          DBG.ok++;
          if (tueren.some(t => kreisTrifft(fp, t.x, t.z, t.haus ? 1.3 : 1.1))) { DBG.tuer++; continue; }   // Türen: Körper (0,35 m) + halbe Öffnung (0,55 m) + Luft, sonst bleibt neben der Tür nur ein Spalt
          if (tueren.some(t => Math.hypot(t.x - unten[0], t.z - unten[1]) < 0.6 || Math.hypot(t.x - oben[0], t.z - oben[1]) < 0.6)) { DBG.tuer2++; continue; }
          DBG.kand++;
          // an einer Wand: eine Längsseite nahe Wand/Außenrand bevorzugt
          let wandnah = 0; for (const sg of [1, -1]) { const px = x + sg * (TREPPE_B / 2 + 0.4) * Math.cos(w), pz = z - sg * (TREPPE_B / 2 + 0.4) * Math.sin(w); if (!maskeW(px, pz) || innenStk0.some(st => kreisTrifft(st, px, pz, 0.15))) wandnah++; }
          kand.push({ x, z, w, ri, unten, oben, score: -wandnah * 2 + (ri === 0 ? 0 : 1.5) + rnd() * 0.5 });
        }
      }
      if (kand.length > 40 && ri === reihe[0]) break;
    }
    if (kand.length) {
      const t = kand.sort((a, b) => a.score - b.score)[0], ux = Math.sin(t.w), uz = Math.cos(t.w), ax = Math.cos(t.w), az = -Math.sin(t.w), hb = TREPPE_B / 2 + TREPPE_WAND / 2, hl = TREPPE_L / 2;
      const pt = (a, l) => [r3(t.x + ax * a + ux * l), r3(t.z + az * a + uz * l)];
      for (const sg of [1, -1]) waende.push({ a: pt(sg * hb, -hl), b: pt(sg * hb, hl + TREPPE_WAND), d: TREPPE_WAND, aus: false, oe: [] });
      waende.push({ a: pt(-hb - TREPPE_WAND / 2, hl + TREPPE_WAND / 2), b: pt(hb + TREPPE_WAND / 2, hl + TREPPE_WAND / 2), d: TREPPE_WAND, aus: false, oe: [] });
      treppe = { x: r3(t.x), z: r3(t.z), w: r3(t.w), ux: r3(ux), uz: r3(uz), L: TREPPE_L, B: TREPPE_B, h: GESCHOSS_H, raum: t.ri, unten: t.unten.map(r3), oben: t.oben.map(r3), einstieg: [r3(t.x - ux * (TREPPE_L / 2 - 0.5)), r3(t.z - uz * (TREPPE_L / 2 - 0.5))] };
      sperre = [{ x: t.x, z: t.z, w: t.w, b: TREPPE_B + 0.3, t: TREPPE_L + 0.3 }, { x: t.unten[0], z: t.unten[1], w: t.w, b: 1.6, t: 1.5 }];
    }
  }
  if (istOg && !bt) {   // Geländer an den Längsseiten und am unteren Ende der Öffnung (oben bleibt der Ausgang), 1 m hoch
    const T = og.treppe, ux = T.ux, uz = T.uz, ax = Math.cos(T.w), az = -Math.sin(T.w), hb = T.B / 2 + 0.03, hl = T.L / 2;
    const pt = (a, l) => [r3(T.x + ax * a + ux * l), r3(T.z + az * a + uz * l)];
    for (const sg of [1, -1]) waende.push({ a: pt(sg * hb, -hl - 0.03), b: pt(sg * hb, hl), d: 0.06, aus: false, h: 1.0, oe: [] });
    waende.push({ a: pt(-hb, -hl - 0.03), b: pt(hb, -hl - 0.03), d: 0.06, aus: false, h: 1.0, oe: [] });
    sperre = [{ x: T.x, z: T.z, w: T.w, b: T.B + 0.3, t: T.L + 0.3 }, { x: og.treppe.oben[0], z: og.treppe.oben[1], w: T.w, b: 1.6, t: 1.5 }];
  }

  const plan = { id, nr, yf: r3(yf), istOg, halle: halle || undefined, thema: thema || undefined, zustand: hausZustand(id, halle), treppe, sperre, theta, ring: ring.map(p => p.map(r3)), bbox: [Math.min(...ring.map(p => p[0])), Math.min(...ring.map(p => p[1])), Math.max(...ring.map(p => p[0])), Math.max(...ring.map(p => p[1]))].map(r3),
    waende, tueren, ...(bt ? { block: true, treppe2 } : {}), raeume: raeume.map(r => ({ typ: r.typ, flaeche: r.flaeche, x: r.mx, z: r.mz, polys: r.polys, ...(r.zu ? { zu: true } : {}), ...(r.whg ? { whg: r.whg } : {}) })), moebel: [], behaelter: [], fenster: fensterListe, eingang: ein.map(r3), zombiePlaetze: [], warnungen: [], ...(zugaenge.length ? { zugaenge } : {}) };
  if (!haustuer && !istOg) plan.warnungen.push('keine Haustür-Wand gefunden');
  // ---- Möbel
  const kontext = { plan, rnd, zellen, raumVonZelle, zelleAn, lok, welt, maskeW, raeume, C, S, nr };
  moebelPlatzieren(kontext);
  if (plan.warnungen.length > 40) plan.warnungen.length = 40;
  return plan;
}

// Zugänge des Safehouse neben der Haustür: zwei Fenster an der Eingangswand, an jeder langen Seitenwand eine Tür und zwei Fenster (die Rückwand bleibt zu).
// aussen = Außenwände aus bauePlan (p/q = Umrisskante, dx/dz Richtung, nix/niz nach innen, L Länge), wt = Wand der Haustür. Ergebnis je Zugang
// { id, art: 'tuer'|'fenster', x, z (Wandebene, wie die Haustür 0,17 m hinter dem Umriss), nx, nz (nach draußen), b, y0, y1 }.
function safehouseZugaenge(nr, aussen, wt, tuer) {
  const F = FENSTER_Z, aus = [];
  const dazu = (w, u, art) => {
    const b = art === 'tuer' ? TUER_B : F.b; if (u < b / 2 + 1 || u > w.L - b / 2 - 1) return;
    aus.push({ id: `z${nr}_${aus.length}`, art, x: r3(w.p[0] + w.dx * u + w.nix * 0.17), z: r3(w.p[1] + w.dz * u + w.niz * 0.17), nx: r3(-w.nix), nz: r3(-w.niz), b, y0: art === 'tuer' ? 0 : F.y0, y1: art === 'tuer' ? TUER_H : F.y1 });
  };
  const ut = (tuer.x - wt.p[0]) * wt.dx + (tuer.z - wt.p[1]) * wt.dz;
  dazu(wt, ut - F.abstand, 'fenster'); dazu(wt, ut + F.abstand, 'fenster');
  for (const w of aussen) {
    if (w === wt || w.L < F.wandMin || Math.abs(w.nix * wt.nix + w.niz * wt.niz) > 0.35) continue;
    dazu(w, w.L / 2, 'tuer'); dazu(w, w.L / 2 - F.abstand, 'fenster'); dazu(w, w.L / 2 + F.abstand, 'fenster');
  }
  return aus;
}

// Polygon (lokal) an einem achsenparallelen Rechteck schneiden (Sutherland-Hodgman; bei konkavem Umriss können Verbindungskanten ohne Fläche entstehen)
export function schneide(poly, c) {
  let aus = poly;
  const kanten = [[p => p[0] - c.u0, (a, b) => [c.u0, a[1] + (b[1] - a[1]) * (c.u0 - a[0]) / (b[0] - a[0])]], [p => c.u1 - p[0], (a, b) => [c.u1, a[1] + (b[1] - a[1]) * (c.u1 - a[0]) / (b[0] - a[0])]],
    [p => p[1] - c.v0, (a, b) => [a[0] + (b[0] - a[0]) * (c.v0 - a[1]) / (b[1] - a[1]), c.v0]], [p => c.v1 - p[1], (a, b) => [a[0] + (b[0] - a[0]) * (c.v1 - a[1]) / (b[1] - a[1]), c.v1]]];
  for (const [innen, schnitt] of kanten) {
    const ein = aus; aus = [];
    for (let i = 0; i < ein.length; i++) {
      const a = ein[i], b = ein[(i + 1) % ein.length], da = innen(a), db = innen(b);
      if (da >= 0) aus.push(a);
      if ((da >= 0) !== (db >= 0)) aus.push(schnitt(a, b));
    }
    if (!aus.length) break;
  }
  return aus;
}

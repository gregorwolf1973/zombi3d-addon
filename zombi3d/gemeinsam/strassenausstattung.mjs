// 0.99.43 Straßenausstattung (Gregor 8.12., Punkte 1–7): Verkehrszeichen, Ampeln, Halte- und Wartelinien, Gullys, Schachtdeckel und Flicken – reine Rechnung
// ohne three.js (in Node prüfbar), gezeichnet von client/strassenausstattung.mjs. Grundlage: welt/strassen.json und welt/ausstattung.json (OSM, ODbL;
// tools/ausstattung_bauen.py). Verkehrszeichen kennt OSM hier fast keine – sie folgen deutschen Regeln aus Straßenklasse und Einmündungen:
//  - Neben- an Hauptstraße: „Vorfahrt achten“ (205) mit Wartelinie, bei OSM-Stop bzw. jeder STOP_JEDE-ten Einmündung an Bundes-/Staatsstraßen „Halt“ (206) mit Haltelinie;
//    in die Wohnstraße hinein „Tempo-30-Zone“ (274.1), hinaus „Ende Tempo-30-Zone“ (274.2); Spielstraßen 325.1/325.2 statt der Zone.
//  - Hauptstraße: „Vorfahrtstraße“ (306) vor Einmündungen (je Richtung höchstens alle VORFAHRT_AB m), Tempo aus OSM (274) wo es wechselt, Halteverbot (283) an Hauptstraßen.
//  - Zebrastreifen: „Fußgängerüberweg“ (350) auf beiden Seiten; Einbahnstraßen 220 am Anfang, 267 am Ende; Bushaltestellen 224; Ortstafel 310/311 an den Einfallstraßen.
// Lage: rechts der Fahrtrichtung auf dem Gehweg (wie die Laternen, gemeinsam/laternen.mjs); Zeichen-Blickrichtung w: Vorderseite zeigt nach (sin w, cos w).
import { glatteLinie, istFahrbahn } from './bodenkarte.mjs';
import { rahmenVon } from './karte.mjs';
import { hash01 } from './front.mjs';
import { detailsRechnen } from './strassendetails.mjs';

export const RANG = { primary: 4, primary_link: 3, secondary: 3, tertiary: 2, residential: 1, unclassified: 1, living_street: 1, service: 0 };
export const AUSST = {
  halteAb: 1.5, schildAb: 2.6, zoneAb: 6, stopJede: 5, vorfahrtVor: 28, vorfahrtAb: 140, halteverbotJede: 3,
  sackAb: 7, anliegerAb: 150, anliegerAnteil: 0.5, kinderVor: 35, kinderNah: 45, parkplatzFlaeche: 250, parkplatzNah: 30,   // 13.12. Paket C3
  gullyTakt: 24, gullyRand: 0.32, deckelTakt: 70, flickenTakt: 38, flickenAnteil: 0.45, ampelVor: 3.5, ortsInnen: 35, ortsRand: 25, ortsAb: 200,
};
const glattMerk = new WeakMap(), gp = s => { let p = glattMerk.get(s); if (!p) glattMerk.set(s, p = s.p.length >= 6 ? glatteLinie(s.p) : s.p); return p; };
const rang = s => RANG[s.t] ?? -1;
// Abstand vom Achsmittel zum Schildmast: Fahrbahnhälfte + ein Stück Gehweg (ohne Gehweg knapp neben der Fahrbahn)
const seitenAb = (s, rechtsDerLinie) => { const g = rechtsDerLinie ? s.gr : s.gl; return s.b / 2 + (g >= 1 ? Math.min(0.55, g / 2) : 0.6); };
const blick = (tx, tz) => Math.atan2(-tx, -tz);   // Vorderseite gegen die Fahrtrichtung (zum Fahrer)
const strecke = (x, z, ax, az, bx, bz) => { const dx = bx - ax, dz = bz - az, l2 = dx * dx + dz * dz || 1, u = Math.max(0, Math.min(1, ((x - ax) * dx + (z - az) * dz) / l2)); return { d: Math.hypot(x - ax - dx * u, z - az - dz * u), fx: ax + dx * u, fz: az + dz * u, ux: dx / Math.sqrt(l2), uz: dz / Math.sqrt(l2) }; };
function schnitt(ax, az, bx, bz, cx, cz, dx, dz) {   // Schnittpunkt zweier Strecken oder null
  const r1 = bx - ax, r2 = bz - az, s1 = dx - cx, s2 = dz - cz, n = r1 * s2 - r2 * s1; if (Math.abs(n) < 1e-9) return null;
  const t = ((cx - ax) * s2 - (cz - az) * s1) / n, u = ((cx - ax) * r2 - (cz - az) * r1) / n;
  return t > 0 && t <= 1 && u >= 0 && u <= 1 ? [ax + r1 * t, az + r2 * t] : null;
}
function naechsterPunkt(p, x, z) { let best = null; for (let i = 0; i + 3 < p.length; i += 2) { const r = strecke(x, z, p[i], p[i + 1], p[i + 2], p[i + 3]); if (r.d < (best?.d ?? Infinity)) { best = r; best.i = i; } } return best; }
// Punkt L m vom Ende her auf der Linie: { x, z, tx, tz } mit (tx, tz) = Fahrtrichtung zum Ende hin; ende 0 = Anfang, 1 = Schluss
export function vomEnde(p, ende, L) {
  const n = p.length / 2, pt = k => (ende ? [p[(n - 1 - k) * 2], p[(n - 1 - k) * 2 + 1]] : [p[k * 2], p[k * 2 + 1]]);
  let rest = L;
  for (let k = 0; k + 1 < n; k++) {
    const [ax, az] = pt(k), [bx, bz] = pt(k + 1), l = Math.hypot(bx - ax, bz - az); if (l < 1e-6) continue;
    const tx = (ax - bx) / l, tz = (az - bz) / l;   // vom Inneren zum Ende
    if (rest <= l || k + 2 >= n) { const u = Math.min(rest, l); return { x: ax - tx * u, z: az - tz * u, tx, tz, ganz: rest <= l }; }
    rest -= l;
  }
  return null;
}

// 13.12. Bahnübergänge: Schnitt jeder Straße (geglättet wie gezeichnet) mit jedem Gleis (geglättet wie client/gleise.mjs)
export const BUE = { kreuzVor: 4.5, warnVor: 50, gleisB: 3.0 };
const gleisMerk = new WeakMap();
export const gleisLinie = g => { let p = gleisMerk.get(g); if (!p) gleisMerk.set(g, p = g.length >= 6 ? glatteLinie(g) : g); return p; };
export function bahnuebergaenge(strassen, gleise) {
  const aus = []; if (!gleise?.length) return aus;
  const glinien = gleise.filter(g => g?.length >= 4).map(gleisLinie);
  for (const s of strassen) {
    if (s.t === 'rail' || !(s.p?.length >= 4)) continue;
    const p = gp(s);
    for (const g of glinien) for (let j = 0; j + 3 < g.length; j += 2) {
      const gx0 = Math.min(g[j], g[j + 2]) - s.b, gx1 = Math.max(g[j], g[j + 2]) + s.b, gz0 = Math.min(g[j + 1], g[j + 3]) - s.b, gz1 = Math.max(g[j + 1], g[j + 3]) + s.b;
      for (let i = 0; i + 3 < p.length; i += 2) {
        if (Math.max(p[i], p[i + 2]) < gx0 || Math.min(p[i], p[i + 2]) > gx1 || Math.max(p[i + 1], p[i + 3]) < gz0 || Math.min(p[i + 1], p[i + 3]) > gz1) continue;
        const q = schnitt(p[i], p[i + 1], p[i + 2], p[i + 3], g[j], g[j + 1], g[j + 2], g[j + 3]); if (!q) continue;
        const l = Math.hypot(p[i + 2] - p[i], p[i + 3] - p[i + 1]), lg = Math.hypot(g[j + 2] - g[j], g[j + 3] - g[j + 1]);
        if (aus.some(o => o.s === s && Math.hypot(o.x - q[0], o.z - q[1]) < 1)) continue;
        aus.push({ x: q[0], z: q[1], s, p, i, u: Math.hypot(q[0] - p[i], q[1] - p[i + 1]), ux: (p[i + 2] - p[i]) / l, uz: (p[i + 3] - p[i + 1]) / l, gx: (g[j + 2] - g[j]) / lg, gz: (g[j + 3] - g[j + 1]) / lg, fuss: !istFahrbahn(s) });
      }
    }
  }
  return aus;
}
// Von Punkt (Abschnitt i, u m darin) die Linie p um L m entlanggehen, d = +1 in Linienrichtung, −1 dagegen → { x, z, tx, tz } (Richtung der Linie) oder null
function entlang(p, i, u, d, L) {
  let k = i, rest = d > 0 ? u + L : L - u;
  if (d < 0 && rest <= 0) { const l = Math.hypot(p[k + 2] - p[k], p[k + 3] - p[k + 1]), tx = (p[k + 2] - p[k]) / l, tz = (p[k + 3] - p[k + 1]) / l; return { x: p[k] + tx * (u - L), z: p[k + 1] + tz * (u - L), tx, tz }; }
  for (;;) {
    if (k < 0 || k + 3 >= p.length) return null;
    const l = Math.hypot(p[k + 2] - p[k], p[k + 3] - p[k + 1]), tx = (p[k + 2] - p[k]) / (l || 1), tz = (p[k + 3] - p[k + 1]) / (l || 1);
    if (d > 0) { if (rest <= l) return { x: p[k] + tx * rest, z: p[k + 1] + tz * rest, tx, tz }; rest -= l; k += 2; }
    else { k -= 2; if (k < 0) return null; const l2 = Math.hypot(p[k + 2] - p[k], p[k + 3] - p[k + 1]), tx2 = (p[k + 2] - p[k]) / (l2 || 1), tz2 = (p[k + 3] - p[k + 1]) / (l2 || 1); if (rest <= l2) return { x: p[k + 2] - tx2 * rest, z: p[k + 3] - tz2 * rest, tx: tx2, tz: tz2 }; rest -= l2; }
  }
}

// Einmündungen: Nebenstraße s endet an einer ranghöheren Fahrbahn h → { s, ende, h, x, z (Ende), fx, fz (Fußpunkt auf h), hx, hz (Richtung von h) }
export function einmuendungen(strassen) {
  const fahr = strassen.filter(s => istFahrbahn(s) && rang(s) >= 0 && s.p.length >= 4), aus = [];
  // 9.12. Vorprüfung über umschließende Rechtecke (Profil: 0,8 s beim Laden, jede Straße gegen jede); das Ergebnis bleibt gleich
  const box = new Map(), pts = new Map();
  for (const s of fahr) { const p = gp(s); pts.set(s, p); let a = Infinity, b = Infinity, c = -Infinity, d = -Infinity; for (let i = 0; i < p.length; i += 2) { a = Math.min(a, p[i]); c = Math.max(c, p[i]); b = Math.min(b, p[i + 1]); d = Math.max(d, p[i + 1]); } box.set(s, [a, b, c, d]); }
  const nahe = (h, x, z, r) => { const [a, b, c, d] = box.get(h); return x >= a - r && x <= c + r && z >= b - r && z <= d + r; };
  const ueber = (s, h, r) => { const A = box.get(s), B = box.get(h); return A[0] <= B[2] + r && B[0] <= A[2] + r && A[1] <= B[3] + r && B[1] <= A[3] + r; };
  for (const s of fahr) {
    if (rang(s) < 1) continue; const p = pts.get(s);
    for (const ende of [0, 1]) {
      const x = ende ? p[p.length - 2] : p[0], z = ende ? p[p.length - 1] : p[1];
      let best = null;
      for (const h of fahr) {
        if (h === s || rang(h) <= rang(s) || !nahe(h, x, z, h.b / 2 + 2.5)) continue;
        const r = naechsterPunkt(pts.get(h), x, z); if (r && r.d < h.b / 2 + 2.5 && (!best || r.d < best.r.d)) best = { h, r };
      }
      if (best) aus.push({ s, ende, h: best.h, x, z, fx: best.r.fx, fz: best.r.fz, hx: best.r.ux, hz: best.r.uz });
    }
    // Kreuzungen: die Nebenstraße läuft über die Hauptstraße hinweg – zwei Zufahrten (Teillinien bis zum Kreuzungspunkt)
    for (const h of fahr) {
      if (h === s || rang(h) <= rang(s) || !ueber(s, h, 0)) continue; const q = pts.get(h);
      for (let i = 0; i + 3 < p.length; i += 2) for (let j = 0; j + 3 < q.length; j += 2) {
        const X = schnitt(p[i], p[i + 1], p[i + 2], p[i + 3], q[j], q[j + 1], q[j + 2], q[j + 3]); if (!X) continue;
        const l = Math.hypot(q[j + 2] - q[j], q[j + 3] - q[j + 1]), hx = (q[j + 2] - q[j]) / l, hz = (q[j + 3] - q[j + 1]) / l;
        if (Math.min(Math.hypot(X[0] - p[0], X[1] - p[1]), Math.hypot(X[0] - p[p.length - 2], X[1] - p[p.length - 1])) < h.b / 2 + 4) continue;   // endet hier: oben schon gezählt
        aus.push({ s, p: [...p.slice(0, i + 2), X[0], X[1]], ende: 1, h, x: X[0], z: X[1], fx: X[0], fz: X[1], hx, hz });
        aus.push({ s, p: [X[0], X[1], ...p.slice(i + 2)], ende: 0, h, x: X[0], z: X[1], fx: X[0], fz: X[1], hx, hz });
      }
    }
  }
  return aus;
}

// Tempo einer Stelle aus den OSM-Abschnitten (ausstattung.tempo [v, zone, flach]); null = keiner in der Nähe
function tempoBei(tempo, x, z) { let best = null, bd = 4; for (const [v, zone, f] of tempo) { const r = naechsterPunkt(f, x, z); if (r && r.d < bd) { bd = r.d; best = { v, zone: !!zone }; } } return best; }

// 9.12. Schilder und Ampelmasten als kleine Kreise für den Bruch unter Panzer/Lkw (gemeinsam/moebelbruch.mjs): erst alle Schilder, dann alle Ampeln (Ortstafel: zwei Pfosten)
export const kleinListe = o => [...(o?.schilder ?? []).map(s => ({ x: s.x, z: s.z, r: s.typ[0] === '310' ? 0.6 : 0.2 })), ...(o?.ampeln ?? []).map(a => ({ x: a.x, z: a.z, r: 0.2 }))];

// Alles zusammen: { schilder: [{ x, z, w, typ: [Zeichen von oben nach unten], rueck? }], ampeln: [{ x, z, w, fuss }], linien: [Vierecke], gullys, deckel, flicken }
// frei(x, z): optional – false, wenn dort ein Haus/Hindernis steht (dann rückt das Zeichen ein Stück)
export function ausstattungRechnen({ strassen: sj, ausstattung: a = {}, halb, frei = () => true }) {
  a ??= {};   // LVL2: Welten ohne ausstattung.json (null)
  const strassen = (sj?.strassen ?? []).filter(s => s.p?.length >= 4), fahr = strassen.filter(s => istFahrbahn(s) && rang(s) >= 0);
  const R = halb !== undefined ? rahmenVon(halb) : null, drin = (x, z, r = 3) => !R || (x > R.xw + r && x < R.xe - r && z > R.zn + r && z < R.zs - r);
  const schilder = [], ampeln = [], linien = [], tempo = a.tempo ?? [], zebra = [...(sj?.zebra ?? [])];
  const viereck = (x, z, ux, uz, lang, breit) => { const l = lang / 2, b = breit / 2, nx = -uz, nz = ux; return [[x - ux * l - nx * b, z - uz * l - nz * b], [x + ux * l - nx * b, z + uz * l - nz * b], [x + ux * l + nx * b, z + uz * l + nz * b], [x - ux * l + nx * b, z - uz * l + nz * b]]; };
  // Zeichen rechts der Fahrtrichtung (tx, tz) auf Höhe (x, z) der Achse von s; linienRichtung: läuft die Fahrt in Linienrichtung von s?
  const schild = (s, x, z, tx, tz, typ, opt = {}) => {
    const mitLinie = opt.mitLinie ?? true, ab = (opt.ab ?? seitenAb(s, mitLinie)) + (opt.mehr ?? 0), rx = -tz, rz = tx;
    const w0 = blick(tx, tz);
    if (schilder.some(q => q.typ[0] === typ[0] && Math.hypot(q.x - x, q.z - z) < (opt.doppelAb ?? 12) && Math.cos(q.w - w0) > 0.7)) return null;   // gleiches Zeichen für dieselbe Richtung schon da
    for (const [weg, quer] of [[0, 0], [0, 0.5], [1.5, 0], [-1.5, 0], [0, 1.2], [3, 0]]) {
      const sx = x + rx * (ab + quer) - tx * weg, sz = z + rz * (ab + quer) - tz * weg;
      if (!drin(sx, sz) || !frei(sx, sz)) continue;
      if (schilder.some(q => Math.hypot(q.x - sx, q.z - sz) < 0.9)) continue;
      const e = { x: Math.round(sx * 100) / 100, z: Math.round(sz * 100) / 100, w: Math.round(blick(tx, tz) * 1000) / 1000, typ };
      if (opt.rueck) e.rueck = opt.rueck; schilder.push(e); return e;
    }
    return null;
  };
  const inLinie = (s, x, z, tx, tz) => { const r = naechsterPunkt(gp(s), x, z); return !r || r.ux * tx + r.uz * tz >= 0; };

  // 1. Einmündungen: Vorfahrt achten / Halt mit Warte- bzw. Haltelinie, Zone 30 bzw. Spielstraße, Vorfahrtstraße auf der Hauptstraße
  const ein = einmuendungen(strassen), vorfahrt = [], gesehen = [];
  let nrEin = 0;
  for (const e of ein) {
    const { s, h } = e, p = e.p ?? gp(s), L = h.b / 2 + AUSST.halteAb, q = vomEnde(p, e.ende, L); if (!q?.ganz || !drin(q.x, q.z, 6)) continue;
    if (gesehen.some(o => Math.hypot(o.x - q.x, o.z - q.z) < 4 && o.tx * q.tx + o.tz * q.tz > 0.7)) continue;   // dieselbe Zufahrt doppelt erkannt (Straße in Stücken, Kreuzung und Ende)
    gesehen.push(q);
    const stop = (a.stop ?? []).some(([x, z]) => Math.hypot(x - e.x, z - e.z) < 18) || (rang(h) >= 3 && hash01(Math.round(e.x), Math.round(e.z), 41) < 1 / AUSST.stopJede);
    const ampel = (a.ampeln ?? []).some(([x, z]) => Math.hypot(x - e.fx, z - e.fz) < 22);
    nrEin++;
    // Linie quer über die rechte Fahrbahnhälfte (Fahrt zum Ende hin)
    const rx = -q.tz, rz = q.tx, halb2 = s.b / 2 - 0.25, mx = q.x + rx * (halb2 / 2 + 0.05), mz = q.z + rz * (halb2 / 2 + 0.05);
    if (stop || ampel) linien.push(viereck(mx, mz, q.tx, q.tz, 0.5, halb2));   // Haltelinie (Zeichen 294), auch an Ampeln
    else for (let v = -halb2 / 2 + 0.25; v <= halb2 / 2 - 0.2; v += 0.75) linien.push(viereck(mx + rx * v, mz + rz * v, q.tx, q.tz, 0.5, 0.5));   // Wartelinie (341)
    const mit = inLinie(s, q.x, q.z, q.tx, q.tz);
    if (!ampel) { const zs = vomEnde(p, e.ende, L + AUSST.schildAb); if (zs) schild(s, zs.x, zs.z, zs.tx, zs.tz, [stop ? '206' : '205', ...(s.t === 'living_street' ? ['325.2'] : rang(s) === 1 && (tempoBei(tempo, zs.x, zs.z)?.zone ?? true) ? ['274.2'] : [])], { mitLinie: mit }); }
    // in die Nebenstraße hinein: Zone 30 / Spielstraße (rechts der Einfahrt, also auf der anderen Seite)
    const zi = vomEnde(p, e.ende, L + AUSST.zoneAb);
    if (zi && rang(s) === 1) {
      const t = tempoBei(tempo, zi.x, zi.z), typ = s.t === 'living_street' ? '325.1' : !t || t.zone || t.v === 30 ? (t && !t.zone && t.v === 30 ? '274-30' : '274.1') : t.v !== 50 ? `274-${t.v}` : null;
      if (typ) schild(s, zi.x, zi.z, -zi.tx, -zi.tz, [typ], { mitLinie: !mit });
    }
    // 13.12. Paket C3: Sackgasse (357) an der Einfahrt, wenn das andere Ende frei endet (keine andere Fahrbahn, nicht am Kartenrand);
    // lange Sackgassen zum Teil zusätzlich „Verbot für Kraftfahrzeuge – Anlieger frei“ (260 mit Zusatzzeichen 1020-30)
    if (zi && rang(s) === 1 && s.t !== 'living_street' && !e.p) {
      const g = gp(s), an = e.ende ? 0 : g.length - 2, ax = g[an], az = g[an + 1];
      const offen = drin(ax, az, 12) && !fahr.some(o => o !== s && Math.abs(o.p[0] - ax) + Math.abs(o.p[1] - az) < 4000 && (naechsterPunkt(gp(o), ax, az)?.d ?? 99) < o.b / 2 + 3);
      const zs = offen && vomEnde(p, e.ende, L + AUSST.zoneAb + AUSST.sackAb);
      if (zs) {
        schild(s, zs.x, zs.z, -zs.tx, -zs.tz, ['357'], { mitLinie: !mit });
        let lang = 0; for (let i = 0; i + 3 < g.length; i += 2) lang += Math.hypot(g[i + 2] - g[i], g[i + 3] - g[i + 1]);
        const za = lang > AUSST.anliegerAb && hash01(Math.round(e.x), Math.round(e.z), 57) < AUSST.anliegerAnteil && vomEnde(p, e.ende, L + AUSST.zoneAb + AUSST.sackAb + 4);
        if (za) schild(s, za.x, za.z, -za.tx, -za.tz, ['260', '1020-30'], { mitLinie: !mit });
      }
    }
    vorfahrt.push(e);
  }
  // 13.12. Paket C3: „Achtung Kinder“ (136) vor Spielplätzen, Schulen und Kinderhäusern auf der nächsten Fahrbahn, aus beiden Richtungen
  const kinderOrte = [...(a.punkte?.spielplatz ?? []).map(([x, z]) => [x, z]), ...(sj?.orte ?? []).filter(o => o.art === 'schule' || o.art === 'kinderhaus').map(o => [o.x, o.z])];
  for (const [x, z] of kinderOrte) {
    let best = null; for (const h of fahr) { if (rang(h) < 1) continue; const r = naechsterPunkt(gp(h), x, z); if (r && r.d < AUSST.kinderNah && (!best || r.d < best.r.d)) best = { h, r }; }
    if (!best) continue;
    for (const dir of [1, -1]) {
      const tx = best.r.ux * dir, tz = best.r.uz * dir, r = naechsterPunkt(gp(best.h), best.r.fx - tx * AUSST.kinderVor, best.r.fz - tz * AUSST.kinderVor);
      if (!r || r.d > 3 || !drin(r.fx, r.fz, 8)) continue;
      schild(best.h, r.fx, r.fz, r.ux * dir, r.uz * dir, ['136'], { mitLinie: dir > 0, doppelAb: 40 });
    }
  }
  // 13.12. Paket C3: Parkplatz (314) an der Zufahrt größerer Parkplätze, auf der Seite des Platzes
  for (const f of sj?.parken ?? []) {
    let fl = 0; for (let i = 0, j = f.length - 2; i < f.length; j = i, i += 2) fl += (f[j] + f[i]) * (f[j + 1] - f[i + 1]); if (Math.abs(fl / 2) < AUSST.parkplatzFlaeche) continue;
    let best = null;
    for (let i = 0; i + 1 < f.length; i += 2) for (const h of fahr) { if (rang(h) < 1) continue; const r = naechsterPunkt(gp(h), f[i], f[i + 1]); if (r && r.d < AUSST.parkplatzNah && (!best || r.d < best.r.d)) best = { h, r, vx: f[i], vz: f[i + 1] }; }
    if (!best || !drin(best.r.fx, best.r.fz, 8)) continue;
    const dir = Math.sign((best.vx - best.r.fx) * -best.r.uz + (best.vz - best.r.fz) * best.r.ux) || 1;
    schild(best.h, best.r.fx, best.r.fz, best.r.ux * dir, best.r.uz * dir, ['314'], { mitLinie: dir > 0, doppelAb: 30 });
  }
  // Vorfahrtstraße (306) auf der Hauptstraße vor den Einmündungen, je Richtung mit Abstand; an Bundes-/Staatsstraßen zum Teil Halteverbot (283) dazu
  let nrV = 0;
  for (const e of vorfahrt) {
    const h = e.h; if (rang(h) < 2) continue;
    for (const dir of [1, -1]) {
      const tx = e.hx * dir, tz = e.hz * dir, x = e.fx - tx * AUSST.vorfahrtVor, z = e.fz - tz * AUSST.vorfahrtVor, w = blick(tx, tz);
      if (!drin(x, z, 8) || schilder.some(q => q.typ[0] === '306' && Math.abs(Math.atan2(Math.sin(q.w - w), Math.cos(q.w - w))) < 0.6 && Math.hypot(q.x - x, q.z - z) < AUSST.vorfahrtAb)) continue;
      const r = naechsterPunkt(gp(h), x, z); if (!r || r.d > 3) continue;
      const typ = ['306']; if (nrV++ % AUSST.halteverbotJede === 0) typ.push(rang(h) >= 3 ? '283' : '286');   // Halteverbot bzw. eingeschränktes Halteverbot
      schild(h, r.fx, r.fz, tx, tz, typ, { mitLinie: r.ux * tx + r.uz * tz >= 0 });
    }
  }
  // 2. Tempo aus OSM, wo es zwischen zwei Abschnitten wechselt (nicht in Zonen); an beiden Enden für die einfahrende Richtung
  for (const [v, zone, f] of tempo) {
    if (zone || f.length < 4) continue;
    for (const ende of [0, 1]) {
      const x = ende ? f[f.length - 2] : f[0], z = ende ? f[f.length - 1] : f[1];
      const nachbar = tempo.filter(t => t[2] !== f && [[t[2][0], t[2][1]], [t[2][t[2].length - 2], t[2][t[2].length - 1]]].some(([a2, b2]) => Math.hypot(a2 - x, b2 - z) < 3));
      if (!nachbar.length || nachbar.some(t => t[0] === v)) continue;   // kein Wechsel (bzw. Ende der Straße: unbekannt, was folgt)
      const q = vomEnde(f, ende, 12); if (!q) continue;
      const s = fahr.find(s2 => (naechsterPunkt(gp(s2), q.x, q.z)?.d ?? 9) < 3); if (!s) continue;
      schild(s, q.x, q.z, -q.tx, -q.tz, [`274-${v}`], { mitLinie: inLinie(s, q.x, q.z, -q.tx, -q.tz) });
    }
  }
  // 3. Einbahnstraßen: 220 rechts am Anfang (Pfeil in Fahrtrichtung), 267 am Ende gegen die Einfahrt
  for (const f of a.einbahn ?? []) {
    if (f.length < 4) continue;
    const s = fahr.find(s2 => (naechsterPunkt(gp(s2), f[0], f[1])?.d ?? 9) < 3 || (naechsterPunkt(gp(s2), f[f.length - 2], f[f.length - 1])?.d ?? 9) < 3); if (!s || rang(s) < 1) continue;
    const weiter = (x, z, anf) => (a.einbahn ?? []).some(g => g !== f && Math.hypot((anf ? g[g.length - 2] : g[0]) - x, (anf ? g[g.length - 1] : g[1]) - z) < 3);
    const a0 = vomEnde(f, 0, 8); if (a0 && !weiter(f[0], f[1], true)) schild(s, a0.x, a0.z, -a0.tx, -a0.tz, ['220'], { mitLinie: inLinie(s, a0.x, a0.z, -a0.tx, -a0.tz) });
    const b0 = vomEnde(f, 1, 4); if (b0 && !weiter(f[f.length - 2], f[f.length - 1], false)) schild(s, b0.x, b0.z, -b0.tx, -b0.tz, ['267'], { mitLinie: inLinie(s, b0.x, b0.z, -b0.tx, -b0.tz) });
  }
  // 4. Fußgängerüberwege: 350 auf beiden Seiten am Zebrastreifen
  for (const [x, z, ux, uz, quer] of zebra) for (const d of [1, -1]) {
    const s = fahr.find(s2 => (naechsterPunkt(gp(s2), x, z)?.d ?? 9) < 3) ?? { b: quer, gl: 0, gr: 0 };
    schild(s, x, z, ux * d, uz * d, ['350'], { ab: quer / 2 + 0.7, mehr: 0 });
  }
  // 5. Bushaltestellen (Haltestellenschild 224 am Mast, quer zur Straße sichtbar)
  for (const [x, z] of a.punkte?.haltestelle ?? []) {
    if (!drin(x, z)) continue; let r = null, s = null;
    for (const s2 of fahr) { const q = naechsterPunkt(gp(s2), x, z); if (q && q.d < (r?.d ?? 14)) { r = q; s = s2; } }
    if (!r) continue;
    const seite = Math.sign((x - r.fx) * -r.uz + (z - r.fz) * r.ux) || 1, ab = s.b / 2 + 0.5, sx = r.fx - r.uz * seite * ab, sz = r.fz + r.ux * seite * ab;
    if (frei(sx, sz) && !schilder.some(q => Math.hypot(q.x - sx, q.z - sz) < 0.9)) schilder.push({ x: Math.round(sx * 100) / 100, z: Math.round(sz * 100) / 100, w: Math.round(Math.atan2(r.ux, r.uz) * 1000) / 1000, typ: ['224'], quer: 1 });
  }
  // 6. Ortstafeln an den Einfallstraßen (Bundes- und Staatsstraßen, die den Kartenrand erreichen): Vorderseite 310 hinein, Rückseite 311
  if (R) for (const s of fahr) {
    if (rang(s) < 3) continue; const p = gp(s);
    for (const ende of [0, 1]) {
      const x = ende ? p[p.length - 2] : p[0], z = ende ? p[p.length - 1] : p[1];
      if (Math.min(x - R.xw, R.xe - x, z - R.zn, R.zs - z) > AUSST.ortsRand) continue;
      const q = vomEnde(p, ende, AUSST.ortsInnen); if (!q?.ganz || !drin(q.x, q.z, 8) || schilder.some(o => o.typ[0] === '310' && Math.hypot(o.x - q.x, o.z - q.z) < AUSST.ortsAb)) continue;
      schild(s, q.x, q.z, -q.tx, -q.tz, ['310'], { rueck: ['311'], mitLinie: inLinie(s, q.x, q.z, -q.tx, -q.tz) });
    }
  }
  // 6b. Bahnübergänge (13.12.): stillgelegtes Industriegleis (a.gleise, tools/gleise_bauen.py) über Fahrbahnen, unbeschrankt. Je Fahrtrichtung rechts
  //     das Andreaskreuz (201) BUE.kreuzVor m vor der Gleismitte, innerorts „Unbeschrankter Bahnübergang“ (151) BUE.warnVor m davor, wenn die Straße so weit reicht
  const bue = bahnuebergaenge(strassen, a.gleise);
  for (const b of bue) {
    if (b.fuss || !drin(b.x, b.z, 6)) continue;
    for (const d of [1, -1]) {
      if (bue.some(o => o !== b && o.s === b.s && Math.hypot(o.x - b.x, o.z - b.z) < 15 && ((o.x - b.x) * b.ux + (o.z - b.z) * b.uz) * -d > 0)) continue;   // mehrere Gleise: ein Kreuz vor dem ersten
      const k = entlang(b.p, b.i, b.u, -d, BUE.kreuzVor); if (k) schild(b.s, k.x, k.z, k.tx * d, k.tz * d, ['201'], { mitLinie: d > 0 });
      if (rang(b.s) < 1) continue;
      const nachbar = bue.some(o => o !== b && Math.hypot(o.x - b.x, o.z - b.z) < BUE.warnVor + 10 && o.s === b.s && ((o.x - b.x) * b.ux + (o.z - b.z) * b.uz) * -d > 0);   // zweites Gleis davor: dort steht schon das Kreuz
      const w = !nachbar && entlang(b.p, b.i, b.u, -d, BUE.warnVor); if (w) schild(b.s, w.x, w.z, w.tx * d, w.tz * d, ['151'], { mitLinie: d > 0, doppelAb: 30 });
    }
  }
  // 7. Ampeln (aus: Stromausfall): je Zufahrt ein Mast rechts vor dem Knoten
  for (const [x, z, fuss] of a.ampeln ?? []) {
    if (!drin(x, z, 6)) continue;
    const durch = []; for (const s of fahr) { const r = naechsterPunkt(gp(s), x, z); if (r && r.d < 4 && !durch.some(d => Math.abs(d.r.ux * r.ux + d.r.uz * r.uz) > 0.75)) durch.push({ s, r }); }
    for (const { s, r } of durch) for (const d of [1, -1]) {
      const tx = r.ux * d, tz = r.uz * d, querMax = Math.max(...durch.map(o => o.s.b / 2)), vor = fuss ? AUSST.ampelVor : querMax + AUSST.ampelVor;
      const px = r.fx - tx * vor, pz = r.fz - tz * vor, ab = seitenAb(s, d > 0) + 1.0, ax = px - tz * ab, az = pz + tx * ab;
      if (!drin(ax, az) || !frei(ax, az) || ampeln.some(q => Math.hypot(q.x - ax, q.z - az) < 2)) continue;
      ampeln.push({ x: Math.round(ax * 100) / 100, z: Math.round(az * 100) / 100, w: Math.round(blick(tx, tz) * 1000) / 1000, fuss: fuss ? 1 : 0 });
      if (!fuss) { const halb2 = s.b / 2 - 0.25, lx = px - tz * halb2 / 2, lz = pz + tx * halb2 / 2; linien.push(viereck(lx + tx * 1.2, lz + tz * 1.2, tx, tz, 0.5, halb2)); }
    }
  }
  // 8. Gullys am Bordstein (abwechselnd links und rechts), Schachtdeckel in der Fahrbahn, Flicken – alles nur aus der Lage (auf allen Rechnern gleich)
  const gullys = [], deckel = [], flicken = [], nahKnoten = (x, z) => ein.some(e => Math.hypot(e.fx - x, e.fz - z) < e.h.b / 2 + 6) || zebra.some(q => Math.hypot(q[0] - x, q[1] - z) < 5) || bue.some(q => Math.hypot(q.x - x, q.z - z) < q.s.b / 2 + 4);
  fahr.forEach((s, nr) => {
    if (rang(s) < 1) return; const p = gp(s); let weg = AUSST.gullyTakt * hash01(nr, 1, 77), wd = AUSST.deckelTakt * hash01(nr, 2, 77), wf = AUSST.flickenTakt * hash01(nr, 3, 77), seite = hash01(nr, 4, 77) < 0.5 ? 1 : -1, k = 0;
    for (let i = 0; i + 3 < p.length; i += 2) {
      const ax = p[i], az = p[i + 1], dx = p[i + 2] - ax, dz = p[i + 3] - az, l = Math.hypot(dx, dz); if (l < 0.01) continue;
      const ux = dx / l, uz = dz / l, w = Math.atan2(ux, uz);
      for (; weg < l; weg += AUSST.gullyTakt) {
        const x = ax + ux * weg, z = az + uz * weg, ab = s.b / 2 - AUSST.gullyRand; if (!drin(x, z) || nahKnoten(x, z)) continue;
        gullys.push([Math.round((x - uz * seite * ab) * 100) / 100, Math.round((z + ux * seite * ab) * 100) / 100, Math.round(w * 1000) / 1000]); seite = -seite;
      }
      weg -= l;
      for (; wd < l; wd += AUSST.deckelTakt) { const x = ax + ux * wd, z = az + uz * wd, v = (hash01(nr, k++, 78) - 0.5) * Math.min(1.6, s.b * 0.3); if (drin(x, z) && !nahKnoten(x, z)) deckel.push([Math.round((x - uz * v) * 100) / 100, Math.round((z + ux * v) * 100) / 100, Math.round(hash01(nr, k, 79) * 6283) / 1000]); }
      wd -= l;
      for (; wf < l; wf += AUSST.flickenTakt) {
        const h = j => hash01(nr, k * 7 + j, 80); k++;
        if (h(0) > AUSST.flickenAnteil) continue;
        const x = ax + ux * wf, z = az + uz * wf, fl = 1 + h(1) * 3.2, fb = Math.min(s.b * 0.45, 0.7 + h(2) * 1.6), v = (h(3) - 0.5) * Math.max(0, s.b - fb - 0.4);
        if (drin(x, z)) flicken.push([Math.round((x - uz * v) * 100) / 100, Math.round((z + ux * v) * 100) / 100, Math.round((w + (h(4) - 0.5) * 0.12) * 1000) / 1000, Math.round(fl * 100) / 100, Math.round(fb * 100) / 100, Math.round(h(5) * 3) ]);
      }
      wf -= l;
    }
  });
  // 0.99.150 Sperrflächen und Bordsteinabsenkungen (gemeinsam/strassendetails.mjs): hängen als .details an linien – dieselbe Liste, dieselbe Zeichnung am Boden, vorhandene Auswertungen von linien bleiben gleich
  linien.details = detailsRechnen({ ein, zebra, vomEnde, gp, drin });
  return { schilder, ampeln, linien, gullys, deckel, flicken, einmuendungen: nrEin, bue: bue.map(({ x, z, ux, uz, gx, gz, fuss, s }) => ({ x, z, ux, uz, gx, gz, b: s.b, fuss })) };
}

// 25.12.2026 Gregor: „wenn X % der Grundmauern im EG und 1. OG zerstörte Wände haben, soll ein Teil oder das ganze Haus einstürzen“ – Freigabe: X = 40 %, gezählt je Abschnitt.
// Ein Haus wird längs seiner längsten Wand in Abschnitte geteilt (kleine Häuser zwei Hälften, Hochhäuser Aufgänge von rund 13 m). Gezählt werden die Löcher in den Außenwänden von
// Erdgeschoss und 1. Obergeschoss gegen die Wand, die sich überhaupt wegschießen lässt (ohne Hausecken und Türen). Ein eingestürzter Abschnitt ist offen: keine Wände, keine Decken,
// kein Dach, dafür ein begehbarer Schuttberg. Server und Client rechnen dasselbe (Höhe, Wände, Sicht); Auslösen: server/einsturz.mjs, Bild: client/einsturz.mjs.
import { imPolygon, randAbstand } from './kollision.mjs';
import { LOCH_RAND, LOCH_MIN } from './wandloch.mjs';
import { zellSchluessel as zs } from './raster.mjs';

export const EINSTURZ = Object.freeze({ ab: 0.4, frist: 4, abschnitt: 13, klein: 9, rest: 0.5, folge: 1.4 });   // Anteil Einsturz (Vorwarnung bei der Hälfte und bei drei Vierteln davon), s Frist, m Länge eines Abschnitts, m darunter ungeteilt; über diesem Anteil der Abschnitte stürzt der Rest nach, s Abstand dabei
export const SCHUTT = Object.freeze({ hoch: e => Math.min(5.2, 0.95 + 0.42 * e), weit: e => Math.min(6, 1.6 + 0.45 * e), naht: e => (e > 2 ? 4.5 : 3), nahtH: 0.22, zelle: 16, rad: 0.55, kette: Infinity, tempo: 0.4 });   // m Höhe und Überlauf nach Geschosszahl; zur stehenden Nachbarhälfte läuft er auf naht m bis nahtH m aus; so hoch (m) kommen Räder und Ketten (25.12. Gregor: „Der Leo kann nicht über den Schuttberg fahren – schade“: Ketten überall, vorher bis 2 m), Anteil des Höchsttempos auf dem Schutt

// Achsen des Hauses: u längs der längsten Wand, v quer
export function achsen(ring) {
  let la = 0, ux = 1, uz = 0; for (let i = 0; i < ring.length; i++) { const a = ring[i], b = ring[(i + 1) % ring.length], l = Math.hypot(b[0] - a[0], b[1] - a[1]); if (l > la) { la = l; ux = (b[0] - a[0]) / l; uz = (b[1] - a[1]) / l; } }
  const A = { ux, uz, u0: Infinity, u1: -Infinity, v0: Infinity, v1: -Infinity };
  for (const [x, z] of ring) { const u = x * ux + z * uz, v = -x * uz + z * ux; A.u0 = Math.min(A.u0, u); A.u1 = Math.max(A.u1, u); A.v0 = Math.min(A.v0, v); A.v1 = Math.max(A.v1, v); }
  return A;
}
// Abschnitte eines Umrisses: { A, n, von(i), bis(i) } (u-Maße)
export function abschnitte(ring) {
  const A = achsen(ring), L = A.u1 - A.u0, n = L < EINSTURZ.klein ? 1 : Math.min(30, Math.max(2, Math.round(L / EINSTURZ.abschnitt)));
  return { A, n, von: i => A.u0 + L * i / n, bis: i => A.u0 + L * (i + 1) / n, bei: (x, z) => Math.max(0, Math.min(n - 1, Math.floor((x * A.ux + z * A.uz - A.u0) / L * n))) };
}
const uAn = (A, p) => p[0] * A.ux + p[1] * A.uz;
// Länge (m) des Wandstücks a→b zwischen l0 und l1 (m ab a), die in [von, bis] liegt
function imAbschnitt(A, w, l0, l1, von, bis) {
  const L = Math.hypot(w.b[0] - w.a[0], w.b[1] - w.a[1]); if (!(l1 > l0) || L < 1e-6) return 0;
  const ua = uAn(A, w.a), k = (uAn(A, w.b) - ua) / L; if (Math.abs(k) < 1e-3) return ua >= von - 0.4 && ua <= bis + 0.4 ? l1 - l0 : 0;   // Querwand (Giebel): gehört zum Abschnitt am Rand
  let p = (von - ua) / k, q = (bis - ua) / k; if (p > q) [p, q] = [q, p]; return Math.max(0, Math.min(l1, q) - Math.max(l0, p));
}
// Tragende Außenwände von EG und 1. OG im Abschnitt, je Stockwerk [{ voll: wegschießbare Meter, weg: herausgeschossene Meter }, …]. umriss: Treffer an Häusern ohne Innenräume [[Kante, Geschoss, u0, u1], …]
// 25.12. Gregor (Haus bei Pkt 0210 in Kertsch: im Erdgeschoss fehlte die ganze Vorderwand, es stand bei 39 %): ein Stockwerk trägt das Haus nicht mit dem anderen zusammen – es zählt
// das schwächere der beiden (wandAnteil), nicht mehr die Summe aus EG und 1. OG
export function wandStand(plan, T, i) {
  const s = [{ voll: 0, weg: 0 }, { voll: 0, weg: 0 }], von = T.von(i), bis = T.bis(i);
  for (const [liste, og] of [[plan.waende, 0], [plan.og?.waende ?? [], 1]]) for (const w of liste) {
    if (!w.aus || w.gel || (w.h ?? 9) < 2) continue; const L = Math.hypot(w.b[0] - w.a[0], w.b[1] - w.a[1]), rand = og ? Math.min(LOCH_RAND, L / 5) : LOCH_RAND; if (L - 2 * rand < LOCH_MIN) continue;
    s[og].voll += imAbschnitt(T.A, w, rand, L - rand, von, bis);
    for (const o of w.oe0 ?? w.oe ?? []) if (o[4] === 'tuer') s[og].voll -= imAbschnitt(T.A, w, Math.max(rand, o[0]), Math.min(L - rand, o[1]), von, bis);
    for (const o of w.oe ?? []) if (o[4] === (og ? 'bresche' : 'loch')) s[og].weg += imAbschnitt(T.A, w, o[0], o[1], von, bis);
  }
  return s;
}
export const wandAnteil = s => Math.max(...s.map(q => (q.voll > 0.5 ? q.weg / q.voll : 0)));   // Anteil 0…1 der fehlenden Wand im schwächeren Stockwerk
export function umrissStand(ring, T, i, treffer, geschosse) {
  const von = T.von(i), bis = T.bis(i), s = Array.from({ length: Math.min(2, Math.max(1, geschosse)) }, () => ({ voll: 0, weg: 0 }));
  ring.forEach((a, k) => { const w = { a, b: ring[(k + 1) % ring.length] }, L = Math.hypot(w.b[0] - a[0], w.b[1] - a[1]); if (L - 2 * LOCH_RAND < LOCH_MIN) return; const m = imAbschnitt(T.A, w, LOCH_RAND, L - LOCH_RAND, von, bis); for (const q of s) q.voll += m; for (const t of treffer) if (t[0] === k && s[t[1]]) s[t[1]].weg += imAbschnitt(T.A, w, t[2], t[3], von, bis); });
  return s;
}

// Umriss ohne die eingestürzten Abschnitte: einzelne Polygone der stehenden Teile
const kappen = (r, A, grenze, unten) => { const aus = []; for (let i = 0; i < r.length; i++) { const p = r[i], q = r[(i + 1) % r.length], a = (uAn(A, p) - grenze) * (unten ? 1 : -1), b = (uAn(A, q) - grenze) * (unten ? 1 : -1); if (a >= 0) aus.push(p); if ((a > 0 && b < 0) || (a < 0 && b > 0)) { const t = a / (a - b); aus.push([p[0] + (q[0] - p[0]) * t, p[1] + (q[1] - p[1]) * t]); } } return aus; };
export function stehendeTeile(ring, T, weg) {
  const aus = []; for (let i = 0; i < T.n; i++) { if (weg.has(i)) continue; let j = i; while (j + 1 < T.n && !weg.has(j + 1)) j++; let r = ring; if (i > 0) r = kappen(r, T.A, T.von(i), true); if (j < T.n - 1) r = kappen(r, T.A, T.bis(j), false); if (r.length > 2) aus.push(r); i = j; }
  return aus;
}
const NICHTS = Object.freeze([[1e9, 1e9], [1e9 + 1, 1e9], [1e9, 1e9 + 1]]);
const verbunden = teile => (teile.length ? teile.flatMap(t => [...t, t[0]]) : [...NICHTS]);   // mehrere Teile als ein Umriss: doppelte Brückenkanten heben sich bei Innen/Außen auf
// eingestürzte Streifen [[von, bis], …], benachbarte zusammengefasst
export function streifen(T, weg) { const aus = []; for (let i = 0; i < T.n; i++) { if (!weg.has(i)) continue; let j = i; while (weg.has(j + 1)) j++; aus.push([i === 0 ? -Infinity : T.von(i), j === T.n - 1 ? Infinity : T.bis(j)]); i = j; } return aus; }

const wirr = (x, z, s) => { const i = Math.floor(x), j = Math.floor(z), f = x - i, g = z - j, u = f * f * (3 - 2 * f), v = g * g * (3 - 2 * g), h = (a, b) => { const q = Math.sin(a * 127.1 + b * 311.7 + s * 17.3) * 43758.5453; return q - Math.floor(q); }; return (h(i, j) * (1 - u) + h(i + 1, j) * u) * (1 - v) + (h(i, j + 1) * (1 - u) + h(i + 1, j + 1) * u) * v; };
const weich = t => { t = Math.max(0, Math.min(1, t)); return t * t * (3 - 2 * t); };

export class Einstuerze {
  // ringe: haeuser_grund.json, info: haeuser_info.json haeuser, boden(x, z): Gelände samt Trichtern (vor dem Einbau)
  constructor(ringe, info, boden) { this.ringe = ringe; this.info = info ?? []; this.boden = boden; this.haeuser = new Map(); this.gitter = new Map(); this.stand = 0; this.innen = null; this.kollision = null; this.teilung = new Map(); }
  get n() { return this.haeuser.size; }
  T(nr) { let t = this.teilung.get(nr); if (!t) this.teilung.set(nr, t = abschnitte(this.ringe[nr])); return t; }
  geschosse(nr) { return this.info[nr]?.etagen ?? 1; }
  weg(nr, i) { return !!this.haeuser.get(nr)?.weg.has(i); }
  // Abschnitt i von Haus nr einstürzen lassen → der Eintrag oder null (war schon weg)
  setzen(nr, i) {
    const ring = this.ringe[nr]; if (!ring) return null; const T = this.T(nr); if (!(i >= 0 && i < T.n)) return null;
    let E = this.haeuser.get(nr); if (E?.weg.has(i)) return null;
    if (!E) { const inf = this.info[nr] ?? {}, h = this.innen?.haeuser[this.innen.nachNr.get(nr) ?? -1]; E = { nr, ring, T, weg: new Set(), e: this.geschosse(nr), yf: h?.plan.yf ?? inf.zg ?? null }; this.haeuser.set(nr, E); }
    E.weg.add(i); this.rechnen(E); return E;
  }
  rechnen(E) {
    E.streifen = streifen(E.T, E.weg); E.hoch = SCHUTT.hoch(E.e); E.weit = SCHUTT.weit(E.e); E.teile = stehendeTeile(E.ring, E.T, E.weg);
    const { A } = E.T; E.kasten = E.streifen.map(([a, b]) => ({ u0: Math.max(a, A.u0), u1: Math.min(b, A.u1), offenA: a === -Infinity, offenB: b === Infinity }));
    this.gitter.clear(); for (const q of this.haeuser.values()) for (const k of q.kasten) {
      const e = []; for (const u of [k.u0 - q.weit - 1, k.u1 + q.weit + 1]) for (const v of [q.T.A.v0 - q.weit - 1, q.T.A.v1 + q.weit + 1]) e.push([u * q.T.A.ux - v * q.T.A.uz, u * q.T.A.uz + v * q.T.A.ux]);
      const Z = SCHUTT.zelle, x = e.map(p => p[0]), z = e.map(p => p[1]);
      for (let i = Math.floor(Math.min(...x) / Z); i <= Math.floor(Math.max(...x) / Z); i++) for (let j = Math.floor(Math.min(...z) / Z); j <= Math.floor(Math.max(...z) / Z); j++) { const s = zs(i, j), l = this.gitter.get(s) ?? this.gitter.set(s, []).get(s); if (!l.includes(q)) l.push(q); }
    }
    this.stand++; this.weltAnpassen(E);
  }
  bei(x, z) { return this.gitter.get(zs(Math.floor(x / SCHUTT.zelle), Math.floor(z / SCHUTT.zelle))) ?? null; }
  // liegt (x, z) im Grundriss eines eingestürzten Abschnitts?
  drin(x, z) { for (const E of this.bei(x, z) ?? []) { const u = x * E.T.A.ux + z * E.T.A.uz; if (E.streifen.some(([a, b]) => u > a && u < b) && imPolygon(E.ring, x, z)) return E; } return null; }
  // Oberfläche des Schuttbergs (Weltmaß y) oder null, wo keiner liegt; t = Geländehöhe
  hoehe(x, z, t = this.boden(x, z)) {
    const l = this.bei(x, z); if (!l) return null; let best = null;
    for (const E of l) { const y = this.hoeheVon(E, E.kasten, x, z, t); if (y !== null && (best === null || y > best)) best = y; }
    return best;
  }
  // dasselbe für ein Haus und einen Stand seiner eingestürzten Abschnitte (client/einsturz.mjs: der Berg wächst vom alten zum neuen Stand)
  hoeheVon(E, kasten, x, z, t = this.boden(x, z)) {
    let best = null; const { A } = E.T, u = x * A.ux + z * A.uz, v = -x * A.uz + z * A.ux, innen = imPolygon(E.ring, x, z);
    for (const k of kasten) {
      if (innen && ((!k.offenA && u < k.u0) || (!k.offenB && u > k.u1))) continue;   // in der stehenden Hälfte liegt nichts
      const du = Math.max(k.u0 - u, u - k.u1), dv = Math.max(A.v0 - v, v - A.v1), d = du > 0 && dv > 0 ? Math.hypot(du, dv) : Math.max(du, dv); if (d >= E.weit) continue;
      const tief = Math.min((k.u1 - k.u0) / 2, (A.v1 - A.v0) / 2, 5), franse = (wirr(x * 0.45, z * 0.45, E.nr) - 0.5) * 1.6;
      let h = E.hoch * weich((E.weit - d + (d > -1 ? franse * Math.min(1, (E.weit - d) / 2) : franse * 0.4)) / (E.weit + tief * 0.8));
      for (const [offen, g] of [[k.offenA, u - k.u0], [k.offenB, k.u1 - u]]) if (!offen && innen) h = Math.min(h, SCHUTT.nahtH + Math.max(0, E.hoch - SCHUTT.nahtH) * weich(g / SCHUTT.naht(E.e)));   // zur stehenden Hälfte auslaufen
      h += Math.min(1, h * 1.2) * ((wirr(x * 0.8, z * 0.8, E.nr + 1) - 0.5) * 0.55 + (wirr(x * 2.1, z * 2.1, E.nr + 2) - 0.5) * 0.24); if (h < 0.03) continue;
      const grund = innen && E.yf !== null ? t + (E.yf - t) * weich(randAbstand(E.ring, x, z) / 1.2) : t, y = grund + h; if (best === null || y > best) best = y;
    }
    return best;
  }
  // kleinster Anteil 0…1, bei dem die Strecke (Höhen in Weltmaß) in einen Schuttberg eintaucht; 1 = frei
  strahl(x0, y0, z0, x1, y1, z1) {
    const dx = x1 - x0, dz = z1 - z0, L = Math.hypot(dx, dz), n = Math.max(1, Math.ceil(L / 0.4));
    for (let i = 0; i <= n; i++) { const t = i / n, x = x0 + dx * t, z = z0 + dz * t; if (!this.bei(x, z)) { continue; } const h = this.hoehe(x, z); if (h !== null && h > y0 + (y1 - y0) * t + 0.03) return i ? t : L < 0.3 ? 1 : (this.hoehe(x0 + dx / n, z0 + dz / n) ?? -Infinity) > y0 + (y1 - y0) / n + 0.03 ? 0 : t || 1e-6; }
    return 1;
  }
  // ---- Kollision, Innenräume und Dächer an den Stand anpassen
  hausAnpassen(h, E) {   // h: Haus in gemeinsam/innenwelt.mjs
    const innen = this.innen, im = p => !!E && E.streifen.some(([a, b]) => { const u = p.x * E.T.A.ux + p.z * E.T.A.uz; return u > a && u < b; });
    h.einsturz = E ?? null; h.ring = E ? verbunden(E.teile) : h.plan.ring; h.treppe = h.plan.treppe && !im(h.plan.treppe) ? h.plan.treppe : null;
    if (E) {
      if (h.haustuer && im(h.haustuer)) { innen.setzeTuer(h.haustuer.id, 2); h.haustuerAlt ??= h.haustuer; h.haustuer = null; h.tuerStk = null; }
      h.eing = h.eing.filter(d => !im(d)); if (h.whg) { h.whgAlt ??= h.whg.map(l => [...l]); for (const l of h.whg) for (const d of l) if (im(d)) innen.setzeTuer(d.id, 2); h.whg = h.whg.map(l => l.filter(d => !im(d))); }
    } else { if (h.haustuerAlt) { h.haustuer = h.haustuerAlt; h.tuerStk = h.haustuer.stk; h.haustuerAlt = null; } if (h.whgAlt) { h.whg = h.whgAlt; h.whgAlt = null; } h.eing = [...(h.haustuer ? [h.haustuer] : []), ...(h.zugaenge ?? []), ...h.loecher.filter(l => l.aus)]; }
    innen.stueckeBauen(h); innen.obenBauen(h);
  }
  weltAnpassen(E) {
    const innen = this.innen, k = this.kollision, hk = innen?.nachNr.get(E.nr); if (hk !== undefined) this.hausAnpassen(innen.haeuser[hk], E);
    const p = k?.polys?.[E.nr]; if (p) {
      E.alt ??= { ring: p.ring, tot: p.tot }; for (const q of E.dazu ?? []) k.polys[q].tot = true; const [erst, ...rest] = E.teile;
      p.ring = erst ?? [...NICHTS]; p.ecken = null; if (!erst) p.tot = true; E.dazu = []; if (rest.length) { const a = k.ringeDazu(rest); rest.forEach((_, i) => { const q = k.polys[a + i]; q.top = p.top; q.tot = p.tot; q.haus = E.nr; E.dazu.push(a + i); }); }
    }
    const H = k?.hoch, D = H?.liste.find(d => d.nr === E.nr && !d.teil) ?? H?.nachNr.get(E.nr); if (D) {   // begehbares Dach: je stehendem Teil ein eigenes Stück
      D.ringAlt ??= D.ring; H.liste = H.liste.filter(d => d.nr !== E.nr); const im = q => E.streifen.some(([a, b]) => { const u = q.x * E.T.A.ux + q.z * E.T.A.uz; return u > a && u < b; });
      const teile = E.teile.map((r, i) => { const xs = r.map(q => q[0]), zz = r.map(q => q[1]); return { ...D, teil: true, ring: r, bbox: [Math.min(...xs), Math.min(...zz), Math.max(...xs), Math.max(...zz)], kaesten: D.kaesten.filter(q => imPolygon(r, q.x, q.z)), masten: D.masten.filter(q => imPolygon(r, q.x, q.z)) }; });
      if (im(D.unten) || im(D.oben)) for (const t of teile) { t.unten = { x: 1e9, z: 1e9 }; t.oben = { ...t.oben, x: 1e9, z: 1e9 }; }   // Treppenhaus weg: kein Weg mehr hinauf
      H.liste.push(...teile); H.dachAlt ??= new Map(); if (!H.dachAlt.has(E.nr)) H.dachAlt.set(E.nr, D); H.nachNr.set(E.nr, teile.find(t => imPolygon(t.ring, D.oben.x, D.oben.z)) ?? teile[0] ?? { ...D, ring: [...NICHTS], unten: { x: 1e9, z: 1e9 }, oben: { x: 1e9, z: 1e9 } });
    }
  }
  // nachgeladene Häuser (Client): den Stand übernehmen
  hausNeu(h) { const E = this.haeuser.get(h.nr); if (E) { E.yf = h.plan.yf; this.hausAnpassen(h, E); } }
  // alles steht wieder (Raumende, „Welt neu beginnen“) → die betroffenen Einträge
  leeren() {
    const l = [...this.haeuser.values()]; this.haeuser.clear(); this.gitter.clear(); this.stand++; const k = this.kollision, H = k?.hoch;
    for (const E of l) {
      const hk = this.innen?.nachNr.get(E.nr); if (hk !== undefined) this.hausAnpassen(this.innen.haeuser[hk], null);
      const p = k?.polys?.[E.nr]; if (p && E.alt) { Object.assign(p, E.alt); p.ecken = null; for (const q of E.dazu ?? []) k.polys[q].tot = true; }
      const D = H?.dachAlt?.get(E.nr); if (D) { D.ring = D.ringAlt; H.liste = H.liste.filter(d => d.nr !== E.nr); H.liste.push(D); H.nachNr.set(E.nr, D); H.dachAlt.delete(E.nr); }
    }
    return l;
  }
}
// in Gelände und Kollision einbauen (server/welt.mjs, client/welt.mjs), zuletzt (nach hochdachEinbauen, vor dem Wegfeld). Ohne Einsturz kostet es nur einen Vergleich
export function einsturzEinbauen(gelaende, kollision, ringe, info) {
  if (gelaende.einsturz) return gelaende.einsturz; const h0 = gelaende.hoeheAn.bind(gelaende), E = new Einstuerze(ringe, info, (x, z) => h0(x, z, 0));
  E.kollision = kollision; E.innen = kollision.innen ?? null;
  gelaende.hoeheAn = (x, z, eb = 0) => { const t = h0(x, z, eb); if (!E.n || eb > 1 || !E.bei(x, z) || (eb === 1 && !E.drin(x, z))) return t; return E.hoehe(x, z, t) ?? t; };
  const bl = kollision.blockiert.bind(kollision);   // Fahrzeuge: Autos fahren nur über den flachen Rand des Schutts, Kettenfahrzeuge überall hinüber
  kollision.blockiert = (x, z, r, eb = 0, hopt = null) => { if (E.n && hopt?.fahrzeug && !eb && E.bei(x, z)) { const t = E.boden(x, z), h = E.hoehe(x, z, t); if (h !== null && h - t > (hopt.panzer ? SCHUTT.kette : SCHUTT.rad)) return true; } return bl(x, z, r, eb, hopt); };
  const st = kollision.strahl.bind(kollision), auge = (x, z) => gelaende.hoeheAn(x, z) + 1.5;
  kollision.strahl = (x0, z0, x1, z1, eb = 0, zaehlt = null, hoch = null) => { const t = st(x0, z0, x1, z1, eb, zaehlt, hoch); if (!E.n || t <= 0 || (eb && !hoch)) return t; return Math.min(t, E.strahl(x0, hoch ? hoch[0] : auge(x0, z0), z0, x1, hoch ? hoch[1] : auge(x1, z1), z1)); };
  const en = kollision.ebeneNach?.bind(kollision); if (en) kollision.ebeneNach = (x, z, eb) => (E.n && eb > 0 && E.drin(x, z) ? 0 : en(x, z, eb));   // über die Bruchkante: hinunter auf den Schutt
  E.innen?.beiNeu?.push(neu => { if (E.n) for (const h of neu) E.hausNeu(h); });
  gelaende.einsturz = kollision.einsturz = E; return E;
}

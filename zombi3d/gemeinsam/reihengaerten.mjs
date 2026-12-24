// Reihenhaus-Gärten (Gregor 13.12.: „Reihenhaussiedlungen abwechslungsreicher, sparsam an Grafik“). Reine Rechnung aus Weltdaten, fest (hash01), auf Server UND Client
// gleich: Punkt 2 Grundstücksgrenzen (von jeder Trennwand zwischen zwei Reihenhäusern 4–6 m nach vorn und 8–12 m nach hinten, als zusätzliche Zaunstücke ins
// Zaunsystem gemeinsam/zaeune.mjs: halten Figuren auf, Panzer walzen sie platt), Gartentor + Plattenweg je Haus, Punkt 3 Terrassen hinten (Sichtschutzwände, Gartenmöbel
// mit Schirm, Markisen), Punkt 6 Carports neben Endhäusern und Kinderfahrzeuge auf Wegen. Darstellung: client/reihengaerten.mjs (Bilder auf einfachen Vierecken).
// Die Trennwände kommen vorläufig aus hausReihen (Umrisse, die sich berühren); später gemeinsam/reihenhaus.mjs.
// Ergebnis: { zaeune: [[art, höhe, x0, z0, x1, z1, unterart], …], dinge: [{ art, x, z, w, haus, v }], wege: [{ x0, z0, x1, z1 }] }
import { hash01 } from './front.mjs';
import { imPolygon } from './kollision.mjs';
import { ZA_ZAUN, ZA_HECKE } from './zaeune.mjs';
import { ZU_MASCHEN, ZU_LATTEN, ZU_STAB, mitNachbarn } from './zaunarten.mjs';
import { rahmenVon } from './karte.mjs';

export const SAAT = 71;
// Gartendinge dieses Moduls: Grundfläche (halbe Länge hx quer, hz tief; lokal +z = nach vorn/außen), gleiche Form wie GARTEN in gemeinsam/gartendinge.mjs
export const REIHEN_ARTEN = {
  sichtschutz: { hx: 1.4, hz: 0.07 }, gartentor: { hx: 0.55, hz: 0.07 }, gartenmoebel: { hx: 1.5, hz: 1.4 }, markise: { hx: 1.5, hz: 1.0 },
  carport: { hx: 1.5, hz: 2.7 }, kinderding: { hx: 0.35, hz: 0.4 },
};
const G = 12, zk = (x, z) => Math.floor(x / G) * 65536 + Math.floor(z / G);
const rd = v => Math.round(v * 100) / 100;
const STUECK = 2.5, SCHRITT = 0.5;

function umrissPunkte(ringe) {
  const aus = [];
  ringe.forEach((r, h) => {
    for (let i = 0; i < r.length; i++) {
      const a = r[i], b = r[(i + 1) % r.length], l = Math.hypot(b[0] - a[0], b[1] - a[1]), n = Math.max(1, Math.ceil(l / 0.5));
      for (let q = 0; q < n; q++) aus.push([a[0] + (b[0] - a[0]) * q / n, a[1] + (b[1] - a[1]) * q / n, h]);
    }
  });
  return aus;
}

// Trennwände: Paare benachbarter Wohnhäuser (Umrisse < 0,6 m auseinander, gemeinsame Wand ≥ 2 m). → [{ a, b, mx, mz, dx, dz, t0, t1 }] d = Richtung der Wand,
// t0/t1 = Ausdehnung quer zur Wand (hier noch ohne Vorn/Hinten; n wird später gewählt)
export function trennwaende(ringe, wohn) {
  const nb = mitNachbarn(ringe, 0.6), pts = umrissPunkte(ringe).filter(p => nb[p[2]] && wohn(p[2])), gitter = new Map();   // 22.12. nur Wohnhäuser mit Nachbar (Ergebnis unverändert, viermal so schnell)
  pts.forEach((p, i) => { const c = zk(p[0], p[1]); (gitter.get(c) ?? gitter.set(c, []).get(c)).push(i); });
  const paare = new Map();
  for (const p of pts) {
    if (!wohn(p[2])) continue;
    const ci = Math.floor(p[0] / G), cj = Math.floor(p[1] / G);
    for (let a = -1; a <= 1; a++) for (let b = -1; b <= 1; b++) for (const j of gitter.get((ci + a) * 65536 + cj + b) ?? []) {
      const q = pts[j]; if (q[2] <= p[2] || Math.abs(p[0] - q[0]) >= 0.6 || Math.abs(p[1] - q[1]) >= 0.6 || Math.hypot(p[0] - q[0], p[1] - q[1]) >= 0.6) continue;
      const k = p[2] * 100000 + q[2]; (paare.get(k) ?? paare.set(k, { a: p[2], b: q[2], p: [] }).get(k)).p.push([(p[0] + q[0]) / 2, (p[1] + q[1]) / 2]);
    }
  }
  const aus = [];
  for (const { a, b, p } of paare.values()) {
    if (p.length < 5) continue;
    let mx = 0, mz = 0; for (const [x, z] of p) { mx += x / p.length; mz += z / p.length; }
    let sxx = 0, sxz = 0, szz = 0; for (const [x, z] of p) { sxx += (x - mx) ** 2; sxz += (x - mx) * (z - mz); szz += (z - mz) ** 2; }
    const w = 0.5 * Math.atan2(2 * sxz, sxx - szz), dx = Math.cos(w), dz = Math.sin(w);
    let lo = 1e9, hi = -1e9, qu = 0; for (const [x, z] of p) { const u = (x - mx) * dx + (z - mz) * dz; lo = Math.min(lo, u); hi = Math.max(hi, u); qu = Math.max(qu, Math.abs(-(x - mx) * dz + (z - mz) * dx)); }
    if (hi - lo < 2 || qu > 1.2) continue;   // zu kurz oder keine gerade Wand (Eckberührung)
    aus.push({ a, b, mx, mz, dx, dz, lo, hi });
  }
  return aus;
}

// ctx: { ringe, haeuser (haeuser_info.haeuser), strassen (strassen.json), torFrei, zaeuneListe (Liste aus zaeune.json, bereits gefiltert), halb (meta), grenze }
export function reihenGaerten({ ringe, haeuser, strassen, torFrei = null, zaeuneListe = [], halb, grenze = null }) {
  const aus = { zaeune: [], dinge: [], wege: [], stat: { waende: 0, ohneStrasse: 0, schraeg: 0, flach: 0, vorn: 0, hinten: 0 } };
  if (!ringe?.length || !haeuser?.length || !strassen?.strassen) return aus;
  const wohn = i => haeuser[i]?.kl === 'wohn';
  const R = halb !== undefined ? rahmenVon(halb) : null;
  const waende = trennwaende(ringe, wohn); aus.stat.waende = waende.length; if (!waende.length) return aus;
  // Straßen (alle außer Bahn) im Raster
  const sg = new Map(), put = (s, a, b, c, d) => { for (let i = Math.floor(Math.min(a, c) / G) - 1; i <= Math.floor(Math.max(a, c) / G) + 1; i++) for (let j = Math.floor(Math.min(b, d) / G) - 1; j <= Math.floor(Math.max(b, d) / G) + 1; j++) { const k = i * 65536 + j; (sg.get(k) ?? sg.set(k, []).get(k)).push(s); } };
  for (const s of strassen.strassen) if (s.p?.length >= 4 && s.t !== 'rail') for (let i = 0; i + 3 < s.p.length; i += 2) put({ ax: s.p[i], az: s.p[i + 1], bx: s.p[i + 2], bz: s.p[i + 3], halb: (s.b ?? 2) / 2, t: s.t }, s.p[i], s.p[i + 1], s.p[i + 2], s.p[i + 3]);
  const dseg = (q, x, z) => { const dx = q.bx - q.ax, dz = q.bz - q.az, l2 = dx * dx + dz * dz || 1e-6, u = Math.max(0, Math.min(1, ((x - q.ax) * dx + (z - q.az) * dz) / l2)); const fx = q.ax + u * dx, fz = q.az + u * dz; return { d: Math.hypot(x - fx, z - fz), fx, fz }; };
  const aufStrasse = (x, z, r) => (sg.get(zk(x, z)) ?? []).some(q => dseg(q, x, z).d < q.halb + r + 0.3);
  const naechste = (x, z) => { let best = null; for (let i = -4; i <= 4; i++) for (let j = -4; j <= 4; j++) for (const q of sg.get(((Math.floor(x / G) + i) * 65536) + Math.floor(z / G) + j) ?? []) { const r = dseg(q, x, z); if (!best || r.d - q.halb < best.d) best = { d: r.d - q.halb, fx: r.fx, fz: r.fz }; } return best; };
  // Ringe im Raster, vorhandene Zäune im Raster
  const rg = new Map(); ringe.forEach((r, i) => { let a = 1e9, b = 1e9, c = -1e9, d = -1e9; for (const [x, z] of r) { a = Math.min(a, x); b = Math.min(b, z); c = Math.max(c, x); d = Math.max(d, z); } for (let x = Math.floor(a / G); x <= Math.floor(c / G); x++) for (let z = Math.floor(b / G); z <= Math.floor(d / G); z++) { const k = x * 65536 + z; (rg.get(k) ?? rg.set(k, []).get(k)).push(i); } });
  const imHaus = (x, z, r = 0) => { for (const i of rg.get(zk(x, z)) ?? []) { if (imPolygon(ringe[i], x, z)) return true; if (r > 0) for (const [dx, dz] of [[r, 0], [-r, 0], [0, r], [0, -r]]) if (imPolygon(ringe[i], x + dx, z + dz)) return true; } return false; };
  const zg = new Map(); for (const [, h, x0, z0, x1, z1] of zaeuneListe) { const n = Math.max(1, Math.ceil(Math.hypot(x1 - x0, z1 - z0) / 1.5)); for (let q = 0; q <= n; q++) { const x = x0 + (x1 - x0) * q / n, z = z0 + (z1 - z0) * q / n, k = zk(x, z); (zg.get(k) ?? zg.set(k, []).get(k)).push([x, z]); } }
  const amZaun = (x, z, r) => { const ci = Math.floor(x / G), cj = Math.floor(z / G); for (let a = -1; a <= 1; a++) for (let b = -1; b <= 1; b++) for (const [px, pz] of zg.get((ci + a) * 65536 + cj + b) ?? []) if (Math.hypot(px - x, pz - z) < r) return true; return false; };
  const frei = (x, z, r = 0.3, zaun = true) => {
    if (R && !(x > R.xw + 4 && x < R.xe - 4 && z > R.zn + 4 && z < R.zs - 4)) return false;
    if (grenze && !grenze.innen(x, z)) return false;
    return !imHaus(x, z, r) && !aufStrasse(x, z, r) && !(torFrei?.imStreifen(x, z, r)) && !(zaun && amZaun(x, z, r + 0.2));
  };
  const belegt = new Map();   // eigene Dinge (Kreise), damit sich nichts überlappt
  const setze = (art, x, z, w, haus, v = 0) => { const r = Math.max(REIHEN_ARTEN[art].hx, REIHEN_ARTEN[art].hz); const k = zk(x, z); aus.dinge.push({ art, x: rd(x), z: rd(z), w: rd(w), haus, v }); (belegt.get(k) ?? belegt.set(k, []).get(k)).push([x, z, r]); };
  const frei2 = (x, z, r) => { for (let a = -1; a <= 1; a++) for (let b = -1; b <= 1; b++) for (const [ox, oz, orr] of belegt.get(zk(x + a * G, z + b * G)) ?? []) if (Math.hypot(ox - x, oz - z) < r + orr) return false; return true; };
  const wAus = (nx, nz) => Math.atan2(-nz, nx);   // lokale x-Achse (lang) entlang (nx, nz)

  const wandId = new Map(); const hausN = new Map(), hausKontakt = new Map();
  waende.forEach((w, id) => {
    // Ausdehnung quer zur Wand (Umrisse beider Häuser nahe der Wand), dann vorn = die Seite, an der die Straße näher liegt
    let nx = -w.dz, nz = w.dx, tmin = 1e9, tmax = -1e9;
    for (const h of [w.a, w.b]) for (const [x, z] of ringe[h]) { const u = (x - w.mx) * w.dx + (z - w.mz) * w.dz; if (u < w.lo - 0.5 || u > w.hi + 0.5) continue; const t = (x - w.mx) * nx + (z - w.mz) * nz; tmin = Math.min(tmin, t); tmax = Math.max(tmax, t); }
    if (tmax - tmin < 3 || tmin > 1e8) { aus.stat.flach++; return; }
    const um0 = (w.lo + w.hi) / 2, mx0 = w.mx + w.dx * um0, mz0 = w.mz + w.dz * um0;
    const sv = naechste(mx0 + nx * (tmax + 5), mz0 + nz * (tmax + 5)), sh = naechste(mx0 + nx * (tmin - 5), mz0 + nz * (tmin - 5));
    if (!sv || !sh) { aus.stat.ohneStrasse++; return; }
    if (Math.abs(sv.d - sh.d) < 1.5) { aus.stat.schraeg++; return; }
    if (sh.d < sv.d) { nx = -nx; nz = -nz; const t = tmin; tmin = -tmax; tmax = -t; }
    const um = (w.lo + w.hi) / 2, cx = w.mx + w.dx * um, cz = w.mz + w.dz * um;   // Wandmitte (längs)
    // Linie der Wand: Start 0,05 m vor der Frontkante bzw. hinter der Rückkante
    const fx0 = cx + nx * (tmax + 0.05), fz0 = cz + nz * (tmax + 0.05), bx0 = cx + nx * (tmin - 0.05), bz0 = cz + nz * (tmin - 0.05);
    const u = k => hash01(id, k, SAAT);
    const art = u(1) < 0.3 ? 'hecke' : u(1) < 0.55 ? 'latten' : u(1) < 0.78 ? 'maschen' : 'stab';
    const sicht = u(2) < 0.6;   // Sichtschutzwand an der Terrasse (ersetzt die ersten Meter der hinteren Grenze)
    // Länge, bis etwas im Weg ist
    const lauf = (x0, z0, ux, uz, soll) => { let l = 0; while (l + SCHRITT <= soll + 1e-6) { const x = x0 + ux * (l + SCHRITT), z = z0 + uz * (l + SCHRITT); if (!frei(x, z, 0.25)) break; l += SCHRITT; } return l; };
    const stuecke = (x0, z0, ux, uz, von, bis, h, hart) => {
      const n = Math.max(1, Math.ceil((bis - von) / STUECK - 1e-6)), l = (bis - von) / n;
      for (let i = 0; i < n; i++) {
        const a = von + l * i, b = von + l * (i + 1), x1 = x0 + ux * a, z1 = z0 + uz * a, x2 = x0 + ux * b, z2 = z0 + uz * b;
        if (art === 'hecke') aus.zaeune.push([ZA_HECKE, h, rd(x1), rd(z1), rd(x2), rd(z2)]);
        else aus.zaeune.push([ZA_ZAUN, h, rd(x1), rd(z1), rd(x2), rd(z2), 0, art === 'latten' ? ZU_LATTEN : art === 'maschen' ? ZU_MASCHEN : ZU_STAB]);
      }
    };
    const hVorn = art === 'hecke' ? 0.9 : art === 'latten' ? 0.95 : 1.05, hHinten = art === 'hecke' ? 1.4 : art === 'latten' ? 1.7 : art === 'maschen' ? 1.25 : 1.3;
    const lv = lauf(fx0, fz0, nx, nz, 4 + u(3) * 2); if (lv < 1.5) aus.stat.vorn++; if (lv >= 1.5) stuecke(fx0, fz0, nx, nz, 0, lv, hVorn);
    // hinten: die ersten Meter als Sichtschutzwand, dann die Grenze
    const sl = 2.5 + u(4) * 0.5, lh = lauf(bx0, bz0, -nx, -nz, 8 + u(5) * 4);
    let von = 0;
    if (sicht && lh >= sl + 0.2) { const cxm = bx0 - nx * (sl / 2), czm = bz0 - nz * (sl / 2); if (frei2(cxm, czm, 0.5)) { setze('sichtschutz', cxm, czm, wAus(nx, nz), w.a, Math.floor(u(6) * 3)); von = sl + 0.05; } }
    if (lh - von < 1.5) aus.stat.hinten++; if (lh - von >= 1.5) stuecke(bx0, bz0, -nx, -nz, von, lh, hHinten);
    wandId.set(id, { nx, nz, bx0, bz0, cx, cz, w });
    for (const h of [w.a, w.b]) { if (!hausN.has(h)) hausN.set(h, { nx, nz, t: tmax }); hausKontakt.set(h, (hausKontakt.get(h) ?? 0) + 1); }
    // Terrasse hinten: Möbel auf der Seite eines der beiden Häuser, Markise an der Rückwand
    for (const [h, seite] of [[w.a, -1], [w.b, 1]]) {
      const cH = ringe[h].reduce((m, q) => [m[0] + q[0] / ringe[h].length, m[1] + q[1] / ringe[h].length], [0, 0]);
      const sg2 = ((cH[0] - cx) * w.dx + (cH[1] - cz) * w.dz) >= 0 ? 1 : -1;
      if (u(10 + (seite > 0 ? 1 : 0)) < 0.45) {   // Gartenmöbel mit Schirm
        const px = bx0 - nx * 1.9 + w.dx * sg2 * 2.0, pz = bz0 - nz * 1.9 + w.dz * sg2 * 2.0;
        if (frei(px, pz, 1.2, true) && frei2(px, pz, 1.4)) setze('gartenmoebel', px, pz, wAus(w.dx, w.dz) + hash01(id, 12 + seite, SAAT) * 0.4, h, Math.floor(hash01(id, 14 + seite, SAAT) * 4));
      }
      if (u(16 + (seite > 0 ? 1 : 0)) < 0.2) {   // Markise an der Rückwand
        const px = bx0 + w.dx * sg2 * 2.4 - nx * 0.05, pz = bz0 + w.dz * sg2 * 2.4 - nz * 0.05, mx = px - nx * 1.0, mz = pz - nz * 1.0;
        if (frei(mx, mz, 0.8, true)) { aus.dinge.push({ art: 'markise', x: rd(mx), z: rd(mz), w: rd(Math.atan2(-nx, -nz)), haus: h, v: Math.floor(hash01(id, 18 + seite, SAAT) * 4) }); }
      }
    }
  });

  // je Haus: Plattenweg von der Haustür zur Straße, Gartentor, selten ein Kinderfahrzeug; Endhaus mit Platz seitlich: Carport
  for (const [h, f] of hausN) {
    const ring = ringe[h], C = ring.reduce((m, q) => [m[0] + q[0] / ring.length, m[1] + q[1] / ring.length], [0, 0]);
    let ext = -1e9, sidemax = -1e9, sidemin = 1e9; const tx = -f.nz, tz = f.nx;
    for (const [x, z] of ring) { ext = Math.max(ext, (x - C[0]) * f.nx + (z - C[1]) * f.nz); const s = (x - C[0]) * tx + (z - C[1]) * tz; sidemax = Math.max(sidemax, s); sidemin = Math.min(sidemin, s); }
    const u = k => hash01(h, k, SAAT + 3);
    const x0 = C[0] + f.nx * (ext + 0.1), z0 = C[1] + f.nz * (ext + 0.1);
    let l = 0; const MAXL = 10;
    while (l < MAXL) { const x = x0 + f.nx * (l + 0.5), z = z0 + f.nz * (l + 0.5); if (imHaus(x, z) || amZaun(x, z, 0.4) || torFrei?.imStreifen(x, z, 0.3) || (R && !(x > R.xw + 4 && x < R.xe - 4 && z > R.zn + 4 && z < R.zs - 4))) break; const st = naechste(x, z); if (st && st.d < 0.4) break; l += 0.5; }
    if (l >= 2.5 && u(1) < 0.9) {
      const st = naechste(x0 + f.nx * l, z0 + f.nz * l), ende = st && st.d < 1.2 ? l : -1;   // Weg endet an Gehweg/Straße?
      aus.wege.push({ x0: rd(x0), z0: rd(z0), x1: rd(x0 + f.nx * l), z1: rd(z0 + f.nz * l), h });
      if (ende > 0 && l >= 3) { const gl = l - 0.7, gx = x0 + f.nx * gl, gz = z0 + f.nz * gl; if (frei2(gx, gz, 0.6) && (!grenze || grenze.innen(gx, gz)) && !imHaus(gx, gz, 0.4)) setze('gartentor', gx, gz, wAus(tx, tz), h, 0); }
      if (u(2) < 0.22 && l >= 3.5) { const kl = 1.2 + u(3) * (l - 2.4), side = u(4) < 0.5 ? 1 : -1, kx = x0 + f.nx * kl + tx * side * 0.85, kz = z0 + f.nz * kl + tz * side * 0.85; if (frei(kx, kz, 0.3, true) && frei2(kx, kz, 0.6)) setze('kinderding', kx, kz, u(5) * 6.28, h, Math.floor(u(6) * 3)); }
    }
    // Carport: Endhaus (nur eine Trennwand), seitlich 3,2 × 5,6 m frei
    if ((hausKontakt.get(h) ?? 0) === 1 && u(7) < 0.35) {
      const seite = (() => { const k = [...wandId.values()].find(q => q.w.a === h || q.w.b === h); const cc = ((k.cx - C[0]) * tx + (k.cz - C[1]) * tz); return cc >= 0 ? -1 : 1; })();
      const sd = seite > 0 ? sidemax : -sidemin, px = C[0] + tx * seite * (sd + 0.4 + 1.6) + f.nx * (ext - 2.9), pz = C[1] + tz * seite * (sd + 0.4 + 1.6) + f.nz * (ext - 2.9);
      let ok = frei2(px, pz, 3.4);
      for (const [a, b] of [[0, 0], [1.4, 2.6], [-1.4, 2.6], [1.4, -2.6], [-1.4, -2.6], [1.4, 0], [-1.4, 0], [0, 2.6], [0, -2.6]]) { const x = px + tx * a + f.nx * b, z = pz + tz * a + f.nz * b; if (!frei(x, z, 0.1, true)) { ok = false; break; } }
      if (ok) setze('carport', px, pz, Math.atan2(f.nx, f.nz), h, u(8) < 0.4 ? 1 : 0);
    }
  }
  return aus;
}

// Zaunliste zaeune.json (Format { l, … }) um die Grenzen erweitern; die Dinge/Wege hängen als `reihen` am Ergebnis (→ Zaeune.reihen). ctx wie reihenGaerten ohne zaeuneListe.
export function mitReihenZaeunen(daten, ctx) {
  if (!daten?.l) return daten;
  const r = reihenGaerten({ ...ctx, zaeuneListe: daten.l });
  return { ...daten, l: [...daten.l, ...r.zaeune], reihen: { dinge: r.dinge, wege: r.wege, ab: daten.l.length } };
}

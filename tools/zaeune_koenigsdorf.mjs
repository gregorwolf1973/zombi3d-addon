// 26.12.2026 LVL2 Königsdorf-Wiesen: Weidezäune (Holzpfosten + Drähte, Unterart ZS.WEIDE) entlang von Wegen und Gartenzäune/Hecken um die Höfe und Wohnhäuser
// → zombi3d/client/welt_koenigsdorf/zaeune.json (Format: zombi3d/gemeinsam/zaeune.mjs). Fester Zufall, wiederholbar. Flugplatz, Stellungen, Wege, Häuser, Wasser und Wald bleiben frei.
// Aufruf: node tools/zaeune_koenigsdorf.mjs
import fs from 'node:fs';
import { fileURLToPath } from 'node:url';
import { ladeWelt } from '../zombi3d/server/welt.mjs';
import { imPolygon, randNah } from '../zombi3d/gemeinsam/kollision.mjs';
import { glatteLinie } from '../zombi3d/gemeinsam/bodenkarte.mjs';
import { LANDEBAHN, aufFlugfeld } from '../zombi3d/gemeinsam/transportflug.mjs';
import { ZS } from '../zombi3d/gemeinsam/zaeune.mjs';
import { ZU_LATTEN, ZU_JAEGER, JAEGER_HOEHE } from '../zombi3d/gemeinsam/zaunarten.mjs';

const ordner = fileURLToPath(new URL('../zombi3d/client/welt_koenigsdorf/', import.meta.url)), ziel = ordner + 'zaeune.json';
fs.rmSync(ziel, { force: true });
const welt = ladeWelt(ordner), { meta, gelaende, kollision: kol, vtg } = welt, json = n => JSON.parse(fs.readFileSync(ordner + n, 'utf8'));
const sj = json('strassen.json'), grund = json('haeuser_grund.json'), info = json('haeuser_info.json').haeuser;
let saat = 2612; const rnd = () => { saat = (saat + 0x6D2B79F5) | 0; let t = Math.imul(saat ^ (saat >>> 15), 1 | saat); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
const zwischen = (a, b) => a + (b - a) * rnd(), r2 = v => Math.round(v * 100) / 100;

// Segelflugplatz (OSM aeroway=aerodrome, ODbL), Weltkoordinaten
const FLUGPLATZ = [[-486,205],[-511,153],[-559,145],[-661,131],[-677,207],[-683,236],[-799,221],[-892,205],[-1031,192],[-1081,236],[-1243,260],[-1132,280],[-455,387],[-361,426],[-309,462],[-117,491],[-62,493],[-49,417],[-35,331],[-80,319],[-68,285],[-155,256],[-280,235]];
const bahn = (x, z, ax, az, bx, bz) => { const dx = bx - ax, dz = bz - az, t = Math.max(0, Math.min(1, ((x - ax) * dx + (z - az) * dz) / (dx * dx + dz * dz || 1))); return Math.hypot(x - ax - t * dx, z - az - t * dz); };
const linienAbstand = (p, x, z) => { let d = Infinity; for (let i = 0; i + 3 < p.length; i += 2) d = Math.min(d, bahn(x, z, p[i], p[i + 1], p[i + 2], p[i + 3])); return d; };

// Raster: Strecken und Kreise, die freizuhalten sind
const G = 16, sperr = new Map(), schl = (i, j) => (i + 4096) * 8192 + j + 4096;
const sperre = (ax, az, bx, bz, r) => { for (let i = Math.floor((Math.min(ax, bx) - r) / G); i <= Math.floor((Math.max(ax, bx) + r) / G); i++) for (let j = Math.floor((Math.min(az, bz) - r) / G); j <= Math.floor((Math.max(az, bz) + r) / G); j++) (sperr.get(schl(i, j)) ?? sperr.set(schl(i, j), []).get(schl(i, j))).push([ax, az, bx, bz, r]); };
const gesperrt = (x, z) => (sperr.get(schl(Math.floor(x / G), Math.floor(z / G))) ?? []).some(([ax, az, bx, bz, r]) => bahn(x, z, ax, az, bx, bz) < r);
const kette = (P, r) => { for (let i = 0; i + 1 < P.length; i++) sperre(P[i][0], P[i][1], P[i + 1][0], P[i + 1][1], r); if (P.length === 1) sperre(...P[0], ...P[0], r); };
const punkt = (x, z, r) => sperre(x, z, x, z, r);
// Wege und Straßen (gezeichnete, geglättete Linie): halbe Breite + Gehweg + 1,3 m; Fuß- und Feldwege mit Überblendung der Bodentextur
const wege = sj.strassen.filter(s => s.t !== 'rail' && s.p?.length >= 4).map(s => ({ ...s, g: glatteLinie(s.p), halb: Math.max(1.2, s.b ?? 3) / 2 + Math.max(s.gl || 0, s.gr || 0) }));
const paare = p => { const a = []; for (let i = 0; i < p.length; i += 2) a.push([p[i], p[i + 1]]); return a; };
for (const w of wege) kette(paare(w.g), w.halb + 1.3);
const teiche = [];
for (const w of sj.wasser ?? []) { if (w.flaeche) { const P = paare(w.flaeche); teiche.push(P); kette([...P, P[0]], 2); } for (const q of w.linie ?? []) kette(paare(q), (w.b ?? 1.5) / 2 + 1.2); }
// Verteidigung: Gräben, Stände, Trichter, Sperren, Draht, Verhau, Panzerstellungen, Unterstände
for (const l of vtg.erdwerke.linien) kette(l.p, l.art === 'panzergraben' ? 8 : 5);
for (const s of vtg.erdwerke.staende) punkt(s.x, s.z, 5);
for (const [x, z, r] of vtg.erdwerke.krater) punkt(x, z, r * 1.4 + 0.5);
for (const [x, z] of vtg.drachenzaehne) punkt(x, z, 5);
for (const [x, z] of vtg.igel) punkt(x, z, 4);
for (const [x, z] of vtg.verhau) punkt(x, z, 6);
for (const l of vtg.draht) kette(l, 5);
for (const s of vtg.panzerstellungen) punkt(s.x, s.z, 16);
for (const sp of vtg.stuetzpunkte) { for (const s of sp.staende) punkt(s.x, s.z, 6); for (const u of sp.unterstand) punkt(u.x, u.z, 6); for (const n of sp.netze) kette(n.p, 4); }
for (const s of vtg.attrappen) punkt(s.x, s.z, 6);
// Häuser
const haeuser = new Map();
grund.forEach(p => { if (!p?.length) return; const xs = p.map(q => q[0]), zs = p.map(q => q[1]); for (let i = Math.floor((Math.min(...xs) - 1) / G); i <= Math.floor((Math.max(...xs) + 1) / G); i++) for (let j = Math.floor((Math.min(...zs) - 1) / G); j <= Math.floor((Math.max(...zs) + 1) / G); j++) (haeuser.get(schl(i, j)) ?? haeuser.set(schl(i, j), []).get(schl(i, j))).push(p); });
const amHaus = (x, z) => (haeuser.get(schl(Math.floor(x / G), Math.floor(z / G))) ?? []).some(p => imPolygon(p, x, z) || randNah(p, x, z, 1.2));
const wald = (x, z) => [[0, 0], [1.5, 0], [-1.5, 0], [0, 1.5], [0, -1.5]].some(([a, b]) => welt.boden.bei(x + a, z + b) === 'wald');
const flugplatz = (x, z) => imPolygon(FLUGPLATZ, x, z) || randNah(FLUGPLATZ, x, z, 12) || aufFlugfeld(LANDEBAHN.koenigsdorf, x, z, 12);
const rand = meta.groesse / 2 - 12;
const frei = (x, z) => Math.abs(x) < rand && Math.abs(z) < rand && !gesperrt(x, z) && !amHaus(x, z) && !wald(x, z) && !flugplatz(x, z) && !teiche.some(p => imPolygon(p, x, z))
  && !kol.blockiert(x, z, 0.5) && !kol.torFrei.imStreifen(x, z, 0.3) && !welt.start.some(s => Math.hypot(s.x - x, s.z - z) < 25);

// schon gesetzte Zäune (Punkte), damit nichts doppelt nebeneinander läuft
const gesetzt = new Map(), nah = (x, z, r) => { for (let i = -1; i <= 1; i++) for (let j = -1; j <= 1; j++) for (const p of gesetzt.get(schl(Math.floor(x / 4) + i, Math.floor(z / 4) + j)) ?? []) if (Math.hypot(p[0] - x, p[1] - z) < r) return true; return false; };
const merken = P => { for (const [x, z] of P) { const c = schl(Math.floor(x / 4), Math.floor(z / 4)); (gesetzt.get(c) ?? gesetzt.set(c, []).get(c)).push([x, z]); } };

const l = [], boden = (x, z) => gelaende.terrainAn(x, z);
// ein Stück; folgt das Gelände der Geraden nicht (Kuppe, Mulde), wird geteilt – nichts schwebt
const stueck = (art, h, a, b, zusatz) => {
  const m = [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2];
  if (Math.abs(boden(...m) - (boden(...a) + boden(...b)) / 2) > 0.1 && Math.hypot(b[0] - a[0], b[1] - a[1]) > 0.9) { stueck(art, h, a, m, zusatz); stueck(art, h, m, b, zusatz); return; }
  if ([0, 0.25, 0.5, 0.75, 1].some(t => welt.boden.bei(r2(a[0]) + (r2(b[0]) - r2(a[0])) * t, r2(a[1]) + (r2(b[1]) - r2(a[1])) * t) === 'wald')) return;   // Rasterkante des Waldes
  l.push([art, h, r2(a[0]), r2(a[1]), r2(b[0]), r2(b[1]), ...zusatz]);
};
// Linienzug → Stücke bis 2,4 m; Punkte, für die gut() nicht gilt, fallen weg, Reste unter `kurz` m auch. → gesetzte Punkte
const zug = (P, gut, art, h, zusatz, kurz) => {
  const q = [P[0]];
  for (let i = 1; i < P.length; i++) { const [ax, az] = P[i - 1], [bx, bz] = P[i], n = Math.max(1, Math.ceil(Math.hypot(bx - ax, bz - az) / 0.35)); for (let k = 1; k <= n; k++) q.push([ax + (bx - ax) * k / n, az + (bz - az) * k / n]); }
  const laeufe = [[]]; for (const p of q) { if (gut(...p)) laeufe.at(-1).push(p); else if (laeufe.at(-1).length) laeufe.push([]); }
  const alle = [];
  for (const r of laeufe) {
    let lang = 0; for (let i = 1; i < r.length; i++) lang += Math.hypot(r[i][0] - r[i - 1][0], r[i][1] - r[i - 1][1]);
    if (lang < kurz) continue; let a = 0;
    for (let i = 1; i < r.length; i++) {
      const [ax, az] = r[a], dx = r[i][0] - ax, dz = r[i][1] - az, d = Math.hypot(dx, dz) || 1;
      if (i - a > 1 && (d > 2.4 || r.slice(a + 1, i).some(m => Math.abs((m[0] - ax) * dz - (m[1] - az) * dx) / d > 0.12))) { stueck(art, h, r[a], r[i - 1], zusatz); a = i - 1; }
    }
    stueck(art, h, r[a], r.at(-1), zusatz); alle.push(...r);
  }
  return alle;
};
const schneidet = (ax, az, bx, bz, cx, cz, ex, ez) => { const d = (bx - ax) * (ez - cz) - (bz - az) * (ex - cx); if (Math.abs(d) < 1e-9) return false; const t = ((cx - ax) * (ez - cz) - (cz - az) * (ex - cx)) / d, u = ((cx - ax) * (bz - az) - (cz - az) * (bx - ax)) / d; return t >= 0 && t <= 1 && u >= 0 && u <= 1; };
const ueberWeg = (ax, az, bx, bz) => wege.some(w => { for (let i = 0; i + 3 < w.g.length; i += 2) if (schneidet(ax, az, bx, bz, w.g[i], w.g[i + 1], w.g[i + 2], w.g[i + 3])) return true; return false; });
const naechsterWeg = (x, z) => { let best = null; for (const w of wege) for (let i = 0; i + 3 < w.g.length; i += 2) { const [ax, az, bx, bz] = w.g.slice(i, i + 4), dx = bx - ax, dz = bz - az, t = Math.max(0, Math.min(1, ((x - ax) * dx + (z - az) * dz) / (dx * dx + dz * dz || 1))), px = ax + t * dx, pz = az + t * dz, d = Math.hypot(x - px, z - pz); if (!best || d < best.d) best = { x: px, z: pz, d }; } return best; };

// ---- Gärten: Rechteck um jedes Wohnhaus, ausgerichtet an der Haustür; Lücken an Haustür, Einfahrt und Wegen ----
const gaerten = [], arten = { latten: 0, jaeger: 0, hecke: 0 };
const tueren = welt.innen.haeuser.flatMap(h => [h.haustuer, ...(h.zugaenge ?? [])]).filter(t => t && Number.isFinite(t.nx));
const gaenge = [];   // [ax, az, bx, bz, halbe Breite]: hier steht nie ein Zaun
for (const t of tueren) {
  const ex = t.x + t.nx * 5, ez = t.z + t.nz * 5, w = naechsterWeg(ex, ez); gaenge.push([t.x, t.z, t.x + t.nx * 9, t.z + t.nz * 9, 1]);
  if (w.d < 40) gaenge.push([ex, ez, w.x, w.z, 1]);
}
const imGang = (x, z) => gaenge.some(([ax, az, bx, bz, b]) => bahn(x, z, ax, az, bx, bz) < b);
const wohn = info.flatMap((h, nr) => { if (h.kl !== 'wohn' || !h.tuer) return []; const t = welt.innen.haeuser.find(q => q.nr === nr)?.haustuer ?? { x: h.tuer[0], z: h.tuer[2], nx: h.tuer[3], nz: h.tuer[4] }; return [{ nr, haustuer: t }]; });
for (const { nr, haustuer: t } of wohn) if (!tueren.some(q => Math.hypot(q.x - t.x, q.z - t.z) < 1)) gaenge.push([t.x, t.z, t.x + t.nx * 9, t.z + t.nz * 9, 1]);
for (const H of wohn) {
  const ring = grund[H.nr], t = H.haustuer, n = [t.nx, t.nz], q = [-n[1], n[0]], cx = ring.reduce((a, p) => a + p[0], 0) / ring.length, cz = ring.reduce((a, p) => a + p[1], 0) / ring.length;
  const u = ring.map(p => (p[0] - cx) * q[0] + (p[1] - cz) * q[1]), v = ring.map(p => (p[0] - cx) * n[0] + (p[1] - cz) * n[1]);
  const u0 = Math.min(...u) - zwischen(4.5, 7), u1 = Math.max(...u) + zwischen(4.5, 7), v0 = Math.min(...v) - zwischen(7, 12), v1 = Math.max(...v) + zwischen(4.5, 6.5);
  const P = (a, b) => [cx + q[0] * a + n[0] * b, cz + q[1] * a + n[1] * b], ecken = [P(u0, v0), P(u1, v0), P(u1, v1), P(u0, v1), P(u0, v0)];
  const w = naechsterWeg(cx, cz); if (w.d < 45) gaenge.push([cx, cz, w.x, w.z, 1.7]);   // Einfahrt
  const wahl = rnd(), art = wahl < 0.5 ? 'latten' : wahl < 0.72 ? 'jaeger' : 'hecke';
  const gut = (x, z) => {
    if (!frei(x, z) || imGang(x, z) || nah(x, z, 1.8) || gaerten.some(g => imPolygon(g, x, z) && !randNah(g, x, z, 0.8))) return false;
    const a = Math.max(Math.min(...u), Math.min(Math.max(...u), (x - cx) * q[0] + (z - cz) * q[1])), b = Math.max(Math.min(...v), Math.min(Math.max(...v), (x - cx) * n[0] + (z - cz) * n[1]));
    return !ueberWeg(...P(a, b), x, z);   // nie jenseits des Wegs
  };
  const alle = art === 'hecke' ? zug(ecken, gut, 1, 1.2, [], 2.5) : zug(ecken, gut, 0, art === 'latten' ? 1.1 : JAEGER_HOEHE, [0, art === 'latten' ? ZU_LATTEN : ZU_JAEGER], 2.5);
  if (alle.length) arten[art]++; merken(alle); gaerten.push(ecken.slice(0, 4));
}

// ---- Weiden: Koppeln längs der Wege rund um Weiler und Höfe, Front 1,5–3 m neben dem Rand, Gatter in der Mitte ----
const hoefe = info.filter(h => (h.kl === 'wohn' || h.kl === 'gewerbe') && !flugplatz(h.x, h.z));
const beiHof = (x, z) => hoefe.some(h => Math.hypot(h.x - x, h.z - z) < 200);
// Wegstücke gleicher Art an gemeinsamen Enden zu langen Läufen verbinden
const k2 = (x, z) => Math.round(x) + ':' + Math.round(z), rest = wege.filter(w => ['primary', 'residential', 'track', 'service'].includes(w.t)).map(w => ({ t: w.t, halb: w.halb, P: paare(w.p) }));
const laeufe = [];
while (rest.length) {
  const a = rest.shift();
  for (let mehr = true; mehr;) {
    mehr = false;
    for (let i = 0; i < rest.length && !mehr; i++) {
      const b = rest[i]; if (b.t !== a.t) continue; const [a0, a1, b0, b1] = [a.P[0], a.P.at(-1), b.P[0], b.P.at(-1)].map(p => k2(...p));
      if (a1 === b0) a.P.push(...b.P.slice(1)); else if (a1 === b1) a.P.push(...b.P.slice(0, -1).reverse()); else if (a0 === b1) a.P.unshift(...b.P.slice(0, -1)); else if (a0 === b0) a.P.unshift(...b.P.slice(1).reverse()); else continue;
      rest.splice(i, 1); mehr = true;
    }
  }
  laeufe.push(a);
}
const koppeln = [];
for (const w of laeufe) {
  const g = paare(glatteLinie(w.P.flat())), s = [0]; for (let i = 1; i < g.length; i++) s.push(s[i - 1] + Math.hypot(g[i][0] - g[i - 1][0], g[i][1] - g[i - 1][1]));
  const lang = s.at(-1), an = d => { let i = 1; while (i < g.length - 1 && s[i] < d) i++; const a = g[i - 1], b = g[i], L = s[i] - s[i - 1] || 1, t = Math.max(0, Math.min(1, (d - s[i - 1]) / L)); return [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t]; };
  for (const seite of [1, -1]) for (let d0 = zwischen(0, 25); d0 < lang - 30;) {
    const L = Math.min(lang - d0, zwischen(80, 145)), wahl = rnd(), ab = w.halb + zwischen(1.6, 2.8), tief = zwischen(30, 70), tor = zwischen(0.3, 0.7), von = d0; d0 += L + (rnd() < 0.3 ? zwischen(5, 30) : 2.5);
    if (L < 30 || wahl > 0.55) continue;
    const front = [], normal = [0, 0];
    for (let d = von; ; d = Math.min(von + L, d + 2)) {
      const p = an(d), a = an(Math.max(0, d - 5)), b = an(Math.min(lang, d + 5)), dl = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1, nx = -(b[1] - a[1]) / dl * seite, nz = (b[0] - a[0]) / dl * seite;
      front.push([p[0] + nx * ab, p[1] + nz * ab, d - von]); normal[0] += nx; normal[1] += nz; if (d >= von + L) break;
    }
    const nl = Math.hypot(...normal) || 1, nx = normal[0] / nl, nz = normal[1] / nl, hinten = front.map(([x, z]) => [x + nx * tief, z + nz * tief]).reverse();
    const mitte = front[front.length >> 1], mx = mitte[0] + nx * tief / 2, mz = mitte[1] + nz * tief / 2;
    if (!beiHof(mx, mz) || info.filter(h => h.kl === 'gewerbe' && Math.hypot(h.x - mx, h.z - mz) < 90).length >= 3 || flugplatz(mx, mz) || wald(mx, mz) || koppeln.some(k => imPolygon(k, mx, mz)) || gaerten.some(k => imPolygon(k, mx, mz))) continue;
    const t = front[Math.round((front.length - 1) * tor)];   // Gatter 3,6 m
    const gut = (x, z) => frei(x, z) && welt.boden.bei(x, z) === 'gras' && !koppeln.some(k => imPolygon(k, x, z) && !randNah(k, x, z, 1)) && !imGang(x, z) && !nah(x, z, 2.5) && Math.hypot(x - t[0], z - t[1]) > 1.8 && !gaerten.some(k => imPolygon(k, x, z) || randNah(k, x, z, 3));
    const alle = zug([...front.map(p => [p[0], p[1]]), ...hinten, [front[0][0], front[0][1]]], gut, 0, 1.2, [0, ZS.WEIDE], 9);
    if (alle.length) { merken(alle); koppeln.push([...front.map(p => [p[0], p[1]]), ...hinten]); }
  }
}

fs.writeFileSync(ziel, JSON.stringify({ quelle: 'tools/zaeune_koenigsdorf.mjs', l }));
const km = [0, 0, 0]; for (const s of l) km[s[0] === 1 ? 2 : s[7] === ZS.WEIDE ? 0 : 1] += Math.hypot(s[4] - s[2], s[5] - s[3]);
console.log(`${l.length} Stücke: Weide ${km[0].toFixed(0)} m (${koppeln.length} Koppeln), Gartenzaun ${km[1].toFixed(0)} m, Hecke ${km[2].toFixed(0)} m; Gärten ${wohn.length}: ${JSON.stringify(arten)}`);

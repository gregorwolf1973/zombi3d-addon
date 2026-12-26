// 25.12.2026 LVL3 Kertsch: Straßenrand rechnen → client/welt_kertsch/{zaeune.json, krim.json}, Lampenmasten in strassen.json `laternen`
// Aufruf nach jedem Weltbau: node tools/krim_ausstattung.mjs <osm.json> <schilf.json|-> [kertsch|wetrowsk]   (fester Zufall: gleiche Welt → gleiches Ergebnis)
// Vorlage: Gregors Fotos vom 25.12. (Grundstücke mit Wellasbest- und Blechzäunen, Blechtoren, Gasrohr auf Pfosten mit Bogen über die Einfahrten, Betonmasten mit Freileitungen, Betonplattenzäune ПО-2,
// weißer Wellenzaun am See). Grundstücke gibt es in den Karten kaum; sie sind hier aus Häusern und Straßen gerechnet (Halbebenen zwischen Nachbarn), nicht die echten Grenzen.
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
const wurzel = path.join(path.dirname(fileURLToPath(import.meta.url)), '../zombi3d'), ORT = process.argv[4] ?? 'kertsch', W = path.join(wurzel, 'client/welt_' + ORT), imp = m => import(path.join(wurzel, m)), L = f => JSON.parse(fs.readFileSync(path.join(W, f), 'utf8'));
const { hash01 } = await imp('gemeinsam/front.mjs'), { glatteLinie, istFahrbahn } = await imp('gemeinsam/bodenkarte.mjs'), { ZA_ZAUN, ZA_MAUER, ZK } = await imp('gemeinsam/zaeune.mjs'), { imPolygon } = await imp('gemeinsam/kollision.mjs'), { Raster } = await imp('gemeinsam/raster.mjs');
const { laternenOrte } = await imp('gemeinsam/laternen.mjs'), { laenge, meterAuf } = await imp('gemeinsam/krimmass.mjs'), { ROHR } = await imp('gemeinsam/krimstrasse.mjs'), { LANDEBAHN } = await imp('gemeinsam/transportflug.mjs');
const [osmDatei, schilfDatei] = process.argv.slice(2), MITTE = { kertsch: [45.3389, 36.4570], wetrowsk: [44.7373, 37.7895] }[ORT], SAAT = 2512,   // Kartenmitte (Breite, Länge) wie beim Weltbau
  rd = v => Math.round(v * 100) / 100;

const sj = L('strassen.json'); sj.laternen = []; fs.writeFileSync(path.join(W, 'strassen.json'), JSON.stringify(sj));
for (const f of ['zaeune.json', 'krim.json']) fs.rmSync(path.join(W, f), { force: true });   // die Welt ohne die alten Zutaten laden
const { ladeWelt } = await imp('server/welt.mjs'), welt = ladeWelt(W), kol = welt.kollision, gel = welt.gelaende, info = L('haeuser_info.json').haeuser, ringe = L('haeuser_grund.json'), HALBW = 750;
const strassen = sj.strassen.filter(s => s.p.length >= 4).map(s => ({ ...s, g: s.p.length >= 6 ? glatteLinie(s.p) : s.p })), WEG = new Set(['footway', 'path', 'track', 'cycleway', 'steps']);
const drin = (x, z, r = 6) => Math.abs(x) < HALBW - r && Math.abs(z) < HALBW - r;

// ---- Hilfen: nächste Punkte, Raster über Straßenstücke und Häuser
const aufStrecke = (x, z, ax, az, bx, bz) => { const dx = bx - ax, dz = bz - az, u = Math.max(0, Math.min(1, ((x - ax) * dx + (z - az) * dz) / (dx * dx + dz * dz || 1))); return [ax + dx * u, az + dz * u]; };
const SR = new Raster(16); strassen.forEach((s, nr) => { for (let i = 0; i + 3 < s.g.length; i += 2) SR.setze(Math.min(s.g[i], s.g[i + 2]) - 6, Math.min(s.g[i + 1], s.g[i + 3]) - 6, Math.max(s.g[i], s.g[i + 2]) + 6, Math.max(s.g[i + 1], s.g[i + 3]) + 6, [nr, i]); });
// Abstand zum Rand der nächsten Straße (negativ: auf ihr); ohne: diese Straße auslassen; nur Fahrbahnen, wenn fahr
function strasseNah(x, z, r = 12, ohne = -1, fahr = false) {
  let best = null; for (const [nr, i] of SR.bereich(x - r, z - r, x + r, z + r)) { const s = strassen[nr]; if (nr === ohne || (fahr && WEG.has(s.t))) continue; const g = s.g, [px, pz] = aufStrecke(x, z, g[i], g[i + 1], g[i + 2], g[i + 3]), d = Math.hypot(px - x, pz - z) - (s.b ?? 2) / 2; if (!best || d < best.d) best = { d, nr, i, x: px, z: pz }; }
  return best;
}
const HR = new Raster(16); ringe.forEach((r, nr) => { if (r?.length) { const X = r.map(p => p[0]), Z = r.map(p => p[1]); HR.setze(Math.min(...X) - 1, Math.min(...Z) - 1, Math.max(...X) + 1, Math.max(...Z) + 1, nr); } });
const ringAb = (r, x, z) => { let d = Infinity, q = null; for (let i = 0; i < r.length; i++) { const a = r[i], b = r[(i + 1) % r.length], p = aufStrecke(x, z, ...a, ...b), e = Math.hypot(p[0] - x, p[1] - z); if (e < d) { d = e; q = p; } } return { d: imPolygon(r, x, z) ? -d : d, p: q }; };
const hausNah = (x, z, r = 1) => { let d = Infinity; for (const nr of HR.bereich(x - r, z - r, x + r, z + r)) d = Math.min(d, ringAb(ringe[nr], x, z).d); return d; };
const paar = (A, B) => { let best = { d: Infinity }; for (const [U, V, um] of [[A, B, 0], [B, A, 1]]) for (const [x, z] of U) { const q = ringAb(V, x, z); if (Math.abs(q.d) < best.d) best = { d: Math.abs(q.d), a: um ? q.p : [x, z], b: um ? [x, z] : q.p }; } return best; };
const nass = (x, z) => gel.seen?.some(s => x > s.kasten[0] && x < s.kasten[2] && z > s.kasten[1] && z < s.kasten[3] && gel.terrainAn(x, z) < s.y + 0.15) || gel.terrainAn(x, z) < (gel.meer ?? -99) + 0.3;
const feld = (x, z) => (welt.felder?.felder ?? []).some(F => { const [u, v] = welt.felder.lage(F, x, z); return Math.abs(u) < F.a + F.rand && Math.abs(v) < F.b + F.rand; });
const hafen = L('hafen.json'), bahn = LANDEBAHN[ORT] ?? (hafen.bahn && { ...hafen.bahn, lang: hafen.bahn.bis - hafen.bahn.von }), gerodet = (x, z) => { const t = hafen.terrasse; return !!t && x > t.x0 - 3 && x < t.x1 + 3 && z > t.z0 - 3 && z < t.z1 + 3; }, aufBahn = (x, z, r = 12) => { const c = Math.cos(bahn.winkel), s = Math.sin(bahn.winkel), dx = x - bahn.x, dz = z - bahn.z, u = dx * c + dz * s, v = dz * c - dx * s; return gerodet(x, z) || (Math.abs(v) < bahn.breit / 2 + r && Math.abs(u) < bahn.lang / 2 + r + (LANDEBAHN[ORT] ? 40 : 0)); };

// ---- Zaunstücke
const zaeune = [], ZR = new Raster(8), VOLL = new Set([ZK.BLECH, ZK.TOR, ZK.BETON]);
function stueck(art, h, x0, z0, x1, z1, sub, ton, gruppe, frei = false) {
  const mx = (x0 + x1) / 2, mz = (z0 + z1) / 2, l = Math.hypot(x1 - x0, z1 - z0); if (l < 0.25 || !drin(x0, z0) || !drin(x1, z1)) return false;
  for (const [x, z] of [[x0, z0], [mx, mz], [x1, z1]]) { if (hausNah(x, z) < 0.22 || nass(x, z) || feld(x, z) || aufBahn(x, z)) return false; const s = strasseNah(x, z, 8); if (s && s.d < (WEG.has(strassen[s.nr].t) ? 0.1 : 0.45)) return false; }
  if (!frei) { if (kol.blockiert(mx, mz, 0.3)) return false; if (ZR.bereich(mx - 0.8, mz - 0.8, mx + 0.8, mz + 0.8).some(q => q.gruppe !== gruppe && Math.hypot(q.x - mx, q.z - mz) < 0.8)) return false; }
  zaeune.push(sub === null ? [art, rd(h), rd(x0), rd(z0), rd(x1), rd(z1)] : [art, rd(h), rd(x0), rd(z0), rd(x1), rd(z1), 0, sub, null, ton]); ZR.punkt(mx, mz, { x: mx, z: mz, gruppe }); return true;
}
function reihe(a, b, w, gruppe, S = 2.4) { const l = Math.hypot(b[0] - a[0], b[1] - a[1]), n = Math.max(1, Math.round(l / S)); let k = 0; for (let i = 0; i < n; i++) { const p = t => [a[0] + (b[0] - a[0]) * t / n, a[1] + (b[1] - a[1]) * t / n]; k += stueck(w.art ?? ZA_ZAUN, w.h, ...p(i), ...p(i + 1), w.sub, w.ton, gruppe); } return k; }

// ---- Grundstücke der Privathäuser
const priv = [], neben = [];
info.forEach((h, nr) => { const r = ringe[nr]; if (!r?.length) return; if (h.fn === '31001_1000') priv.push({ nr, h, ringe: [r], c: [r.reduce((s, p) => s + p[0], 0) / r.length, r.reduce((s, p) => s + p[1], 0) / r.length] }); else if (h.fn === '51009_2463') neben.push(nr); });
const zuHaus = new Map(priv.map(p => [p.nr, p])); for (const nr of neben) { let best = null; for (const p of priv) { if (Math.hypot(p.c[0] - ringe[nr][0][0], p.c[1] - ringe[nr][0][1]) > 24) continue; const d = paar(p.ringe[0], ringe[nr]).d; if (d < 9 && (!best || d < best.d)) best = { d, p }; } if (best) { best.p.ringe.push(ringe[nr]); zuHaus.set(nr, best.p); } }
const schneiden = (poly, px, pz, nx, nz, was) => {   // Halbebene (x − p)·n ≥ 0 behalten; jede Kante trägt ihre Herkunft
  const aus = [], d = q => (q.x - px) * nx + (q.z - pz) * nz;
  poly.forEach((a, i) => { const b = poly[(i + 1) % poly.length], da = d(a), db = d(b); if (da >= 0) aus.push(da >= 0 && db < 0 ? a : a); if ((da >= 0) !== (db >= 0)) { const t = da / (da - db); aus.push({ x: a.x + (b.x - a.x) * t, z: a.z + (b.z - a.z) * t, was: da >= 0 ? was : a.was }); } });
  return aus;
};
let plaetze = 0; const tore = [];
for (const P of priv) {
  const z = k => hash01(P.nr, k, SAAT), r = P.ringe[0]; let ux = 1, uz = 0, lm = 0; for (let i = 0; i < r.length; i++) { const a = r[i], b = r[(i + 1) % r.length], l = Math.hypot(b[0] - a[0], b[1] - a[1]); if (l > lm) { lm = l; ux = (b[0] - a[0]) / l; uz = (b[1] - a[1]) / l; } }
  const U = P.ringe.flat().map(p => p[0] * ux + p[1] * uz), V = P.ringe.flat().map(p => -p[0] * uz + p[1] * ux), punkt = (u, v, was) => ({ x: u * ux - v * uz, z: u * uz + v * ux, was });
  const rand = [0, 1, 2, 3].map(k => 5 + 5.5 * z(k)), seg = SR.bereich(P.c[0] - 26, P.c[1] - 26, P.c[0] + 26, P.c[1] + 26).filter(([nr]) => !WEG.has(strassen[nr].t) && strassen[nr].t !== 'rail');
  // zur Straße hin bis an den Straßenrand (höchstens 15 m), sonst 5–10 m Garten
  for (const [nr, i] of seg) { const g = strassen[nr].g, [px, pz] = aufStrecke(P.c[0], P.c[1], g[i], g[i + 1], g[i + 2], g[i + 3]), du = (px - P.c[0]) * ux + (pz - P.c[1]) * uz, dv = -(px - P.c[0]) * uz + (pz - P.c[1]) * ux; if (Math.hypot(du, dv) < 24) { const k = Math.abs(du) > Math.abs(dv) ? (du < 0 ? 0 : 1) : dv < 0 ? 2 : 3; rand[k] = 15; } }
  let poly = [punkt(Math.min(...U) - rand[0], Math.min(...V) - rand[2], 'hinten'), punkt(Math.max(...U) + rand[1], Math.min(...V) - rand[2], 'seite'), punkt(Math.max(...U) + rand[1], Math.max(...V) + rand[3], 'hinten'), punkt(Math.min(...U) - rand[0], Math.max(...V) + rand[3], 'seite')];
  for (const [nr, i] of seg) {
    const s = strassen[nr], g = s.g, S = [[g[i], g[i + 1]], [g[i + 2], g[i + 3]]]; let best = { d: Infinity }; for (const q of P.ringe) { const e = paar(q, S); if (e.d < best.d) best = e; } if (best.d > 26 || best.d < 0.4) continue;
    const nx = (best.a[0] - best.b[0]) / best.d, nz = (best.a[1] - best.b[1]) / best.d, ab = s.b / 2 + (s.t === 'primary' ? 3 : 1.7); poly = schneiden(poly, best.b[0] + nx * ab, best.b[1] + nz * ab, nx, nz, 's' + nr);
  }
  const nb = new Set(HR.bereich(P.c[0] - 30, P.c[1] - 30, P.c[0] + 30, P.c[1] + 30).filter(nr => zuHaus.get(nr) !== P));
  for (const nr of nb) { let best = { d: Infinity }; for (const q of P.ringe) { const e = paar(q, ringe[nr]); if (e.d < best.d) best = e; } if (best.d > 26 || best.d < 0.3) continue; const nx = (best.a[0] - best.b[0]) / best.d, nz = (best.a[1] - best.b[1]) / best.d, t = zuHaus.has(nr) ? best.d / 2 : Math.max(best.d / 2, Math.min(best.d - 0.8, 3)); poly = schneiden(poly, best.b[0] + nx * t, best.b[1] + nz * t, nx, nz, zuHaus.has(nr) ? 'nachbar' : 'seite'); }
  if (poly.length < 3 || !imPolygon(poly.map(p => [p.x, p.z]), P.c[0], P.c[1]) || z(9) < 0.08) continue; plaetze++;
  const t0 = z(10), vorn = t0 < 0.3 ? { h: 1.65, sub: ZK.BLECH, ton: 0 } : t0 < 0.62 ? { h: 1.8, sub: ZK.BLECH, ton: 1 + Math.floor(z(11) * 6) } : t0 < 0.72 ? { h: 1.2, sub: 1 } : t0 < 0.8 ? { h: 1.45, sub: 0 } : t0 < 0.9 ? { h: 0.95, sub: ZK.STAB, ton: Math.floor(z(11) * 3) } : { art: ZA_MAUER, h: 1.3, sub: null }, torTon = 1 + Math.floor(z(12) * 6), offen = z(13) < (P.h.tuer ? 0.6 : 0.3);
  poly.forEach((a, i) => {
    const b = poly[(i + 1) % poly.length], l = Math.hypot(b.x - a.x, b.z - a.z), A = [a.x, a.z], B = [b.x, b.z]; if (l < 0.6) return;
    if (a.was[0] !== 's' || a.was === 'seite') { const q = hash01(P.nr, 20 + i, SAAT) * (ORT === 'kertsch' ? 1 : 2.1), w = q < 0.4 ? { h: 1.4, sub: 0 } : q < 0.78 ? { h: 1.6, sub: ZK.BLECH, ton: 0 } : q < 0.9 ? { h: 1.2, sub: 1 } : null; if (w) reihe(A, B, w, P.nr); return; }
    // Straßenseite: Tor (3,2 m) gegenüber der Haustür oder der Hausmitte, daneben eine Pforte
    const ex = (b.x - a.x) / l, ez = (b.z - a.z) / l, ziel = P.h.tuer ? [P.h.tuer[0], P.h.tuer[2]] : P.c, breit = 3.2, m = Math.max(breit / 2 + 0.3, Math.min(l - breit / 2 - 0.3, (ziel[0] - a.x) * ex + (ziel[1] - a.z) * ez + (z(14) - 0.5) * 5)), T = t => [a.x + ex * t, a.z + ez * t];
    if (l < breit + 1.4 || i !== poly.findIndex(q => q.was[0] === 's' && q.was !== 'seite')) { reihe(A, B, vorn, P.nr); return; }
    reihe(A, T(m - breit / 2), vorn, P.nr); reihe(T(m + breit / 2), B, vorn, P.nr); const [g0, g1] = [T(m - breit / 2), T(m + breit / 2)]; let nx = -ez, nz = ex; if ((P.c[0] - a.x) * nx + (P.c[1] - a.z) * nz < 0) { nx = -nx; nz = -nz; }
    const f = breit / 2, h = Math.max(1.6, vorn.h + 0.15); tore.push([...T(m), ex, ez]);
    if (offen) { const auf = 0.9 + 0.5 * z(15); stueck(ZA_ZAUN, h, ...g0, g0[0] + (nx * Math.sin(auf) + ex * Math.cos(auf)) * f, g0[1] + (nz * Math.sin(auf) + ez * Math.cos(auf)) * f, ZK.TOR, torTon, P.nr); if (z(16) < 0.75) stueck(ZA_ZAUN, h, ...g1, g1[0] + (nx - ex * 0.15) * f, g1[1] + (nz - ez * 0.15) * f, ZK.TOR, torTon, P.nr); }
    else { stueck(ZA_ZAUN, h, ...g0, ...T(m), ZK.TOR, torTon, P.nr); stueck(ZA_ZAUN, h, ...T(m), ...g1, ZK.TOR, torTon, P.nr); }
  });
}
const nPriv = zaeune.length;

// ---- Zäune und Mauern aus OpenStreetMap: Mauern = Betonplattenzaun ПО-2 (2,5-m-Platten), Zäune = Stab- oder Wellenzaun; Schulen und Kindergärten bekommen einen Zaun mit Lücken an den Wegen
const osm = JSON.parse(fs.readFileSync(osmDatei, 'utf8')).elements, KX = 111320 * Math.cos(MITTE[0] * Math.PI / 180), xz = p => [(p.lon - MITTE[1]) * KX, -(p.lat - MITTE[0]) * 111132], linie = e => (e.geometry ?? []).filter(Boolean).map(xz);
let nOsm = 0; osm.forEach((e, k) => {
  const t = e.tags ?? {}, P = linie(e); if (P.length < 2) return; const w = t.barrier === 'wall' ? { h: 2.3, sub: ZK.BETON, ton: 0, S: 2.5 } : t.barrier === 'fence' ? (hash01(k, 1, SAAT) < 0.5 ? { h: 1.7, sub: ZK.STAB, ton: 2 } : { h: 1.3, sub: ZK.WELLE, ton: 0 }) : t.amenity === 'school' || t.amenity === 'kindergarten' ? { h: 1.2, sub: ZK.WELLE, ton: t.amenity === 'school' ? 0 : 2 } : null; if (!w) return;
  for (let i = 0; i + 1 < P.length; i++) nOsm += reihe(P[i], P[i + 1], w, 'osm' + k, w.S);
});
// ---- Am See: weißer Wellenzaun zwischen Fahrbahn und Schilf
const seeMitte = (gel.seen ?? []).map(s => [(s.kasten[0] + s.kasten[2]) / 2, (s.kasten[1] + s.kasten[3]) / 2]);   // drei offene Uferstellen (Angelplätze) von je rund 25°, ausgefranst
const ufer = (x, z) => seeMitte.some(([a, b], n) => { const w = Math.atan2(z - b, x - a) + (hash01(Math.round(x / 3), Math.round(z / 3), SAAT) - 0.5) * 0.12; return [-1.9, 0.35, 2.4].some(o => Math.abs(((w - o - n + 9.4248) % 6.2832) - 3.1416) < 0.2); });
const schilf = (schilfDatei === '-' ? [] : JSON.parse(fs.readFileSync(schilfDatei, 'utf8'))).filter(([x, z]) => !kol.blockiert(x, z, 0.4) && drin(x, z) && !ufer(x, z)), SW = new Raster(8); for (const p of schilf) SW.punkt(p[0], p[1], p);
let nSee = 0; for (const [nr, s] of strassen.entries()) { if (WEG.has(s.t) || s.t === 'rail') continue; for (const v of [-1, 1]) { let vor = null; for (let t = 0; t < laenge(s.g); t += 2.4) { const q = meterAuf(s.g, t), ab = s.b / 2 + 1.3, x = q.x - q.uz * v * ab, z = q.z + q.ux * v * ab, nah = SW.bereich(x - 22, z - 22, x + 22, z + 22).some(p => Math.hypot(p[0] - x, p[1] - z) < 22 && (p[0] - q.x) * -q.uz * v + (p[1] - q.z) * q.ux * v > 0); if (nah && vor) nSee += stueck(ZA_ZAUN, 1.05, vor[0], vor[1], x, z, ZK.WELLE, 0, 'see'); vor = nah ? [x, z] : null; } } }

// ---- Masten: 27 m Abstand auf einer Straßenseite, an Hauptstraßen auf beiden; Leitungen von Mast zu Mast, Hausanschlüsse, an Hauptstraßen Fahrdrähte für den O-Bus mit Querseilen
const hausAn = (x, z, r) => priv.filter(p => Math.abs(p.c[0] - x) < r && Math.abs(p.c[1] - z) < r), viertel = s => { let n = 0; for (let t = 0; t < laenge(s.g); t += 12) { const q = meterAuf(s.g, t); n += hausAn(q.x, q.z, 22).length > 0; } return n * 12; };
const latern = [], reihen = [], MR = new Raster(16), ABST = 27;
strassen.forEach((s, nr) => {
  const l = laenge(s.g), haupt = s.t === 'primary', neb = s.t === 'residential' || (s.t === 'service' && l > 45 && viertel(s) > 24); if (!(haupt || neb) || l < 24) return; s.mast = hash01(nr, 40, SAAT) < 0.5 ? 1 : -1; const kette = v => {
    const R = []; for (let t = haupt ? 5 : 8; t < l; t += ABST) for (const dt of [0, 3, -3, 6, -6, 9]) { const q = meterAuf(s.g, t + dt); if (!q) continue; const ab = s.b / 2 + 0.7, x = q.x - q.uz * v * ab, z = q.z + q.ux * v * ab; if (!drin(x, z, 8) || aufBahn(x, z, 25) || kol.blockiert(x, z, 0.35) || hausNah(x, z) < 0.6 || strasseNah(x, z, 10).d < 0.5 || MR.bereich(x - 9.5, z - 9.5, x + 9.5, z + 9.5).some(m => Math.hypot(m[0] - x, m[1] - z) < 9.5)) continue; const m = [rd(x), rd(z), rd(q.uz * v), rd(-q.ux * v)]; latern.push(m); MR.punkt(x, z, m); R.push(m); break; }
    if (R.length > 1) reihen.push({ R, haupt }); };
  kette(s.mast); if (haupt) kette(-s.mast);
});
sj.laternen = latern; const orte = laternenOrte({ strassen: sj, ringe, autos: welt.autos, baeume: L('baeume.json').baeume ?? L('baeume.json'), halb: L('meta.json') }), OR = new Raster(8); for (const o of orte) OR.punkt(o.x, o.z, o);
const wirklich = m => { let best = null, bd = 3.6; for (const o of OR.bereich(m[0] - 4, m[1] - 4, m[0] + 4, m[1] + 4)) { const d = Math.hypot(o.x - m[0], o.z - m[1]); if (d < bd) { bd = d; best = o; } } return best; };
const drahte = [], anschluss = [], quer = [], frei = (a, b) => { const n = Math.ceil(Math.hypot(b.x - a.x, b.z - a.z) / 3); for (let i = 1; i < n; i++) { const x = a.x + (b.x - a.x) * i / n, z = a.z + (b.z - a.z) * i / n; for (const nr of HR.bereich(x - 1, z - 1, x + 1, z + 1)) if ((info[nr].hf ?? 6) > 6 && ringAb(ringe[nr], x, z).d < 0.5) return false; } return true; };
for (const { R, haupt } of reihen) for (let i = 0; i + 1 < R.length; i++) { const a = wirklich(R[i]), b = wirklich(R[i + 1]); if (a && b && a !== b && Math.hypot(a.x - b.x, a.z - b.z) < 46 && frei(a, b)) drahte.push([a.x, a.z, b.x, b.z, haupt ? 3 : 4]); }
for (const p of priv) { let best = null; for (const o of OR.bereich(p.c[0] - 32, p.c[1] - 32, p.c[0] + 32, p.c[1] + 32)) { const q = ringAb(p.ringe[0], o.x, o.z); if (q.d < 30 && (!best || q.d < best.d)) best = { d: q.d, o, p: q.p }; } if (best && best.d > 1.5) anschluss.push([best.o.x, best.o.z, rd(best.p[0]), rd(best.p[1]), rd(p.h.zg + Math.min(p.h.hf ?? 3, 3.2) - 0.2)]); }
// Fahrdraht: über jeder Hauptstraße ein Paar in Fahrbahnmitte; Querseile zwischen gegenüberliegenden Masten
const fahr = []; strassen.forEach((s, nr) => { if (s.t !== 'primary' || laenge(s.g) < 30) return; const p = []; for (let t = 0; t <= laenge(s.g); t += 6) { const q = meterAuf(s.g, t); if (drin(q.x, q.z, 4)) p.push(rd(q.x), rd(q.z)); } if (p.length >= 4) fahr.push(p); });
for (const o of orte) { const s = strasseNah(o.x, o.z, 4, -1, true); if (!s || strassen[s.nr].t !== 'primary') continue; let best = null; for (const q of OR.bereich(o.x - 16, o.z - 16, o.x + 16, o.z + 16)) { if (q === o || q.x < o.x || (q.x === o.x && q.z < o.z) || q.nx * o.nx + q.nz * o.nz > -0.6) continue; const d = Math.hypot(q.x - o.x, q.z - o.z), laengs = Math.abs((q.x - o.x) * o.nz - (q.z - o.z) * o.nx); if (d > 7 && laengs < 8 && (!best || laengs < best.l)) best = { l: laengs, q }; } if (best) quer.push([o.x, o.z, best.q.x, best.q.z]); }

// ---- Gasleitung: gegenüber den Masten am Straßenrand der Viertel, 2,35 m hoch auf Pfosten, über Tore und Querstraßen im Bogen auf 5 m; Anschlüsse zu den Häusern, ab und zu ein Bogen über die Straße
const rohre = [], stuetzen = [], TR = new Raster(8); for (const t of tore) TR.punkt(t[0], t[1], t);
strassen.forEach((s, nr) => {
  const l = laenge(s.g); if (WEG.has(s.t) || s.t === 'rail' || s.t === 'primary' || l < 40 || viertel(s) < 36) return; const v = -(s.mast ?? 1), ab = s.b / 2 + 1.15; let lauf = [], letzteQuer = -40;
  const ende = () => { if (lauf.length > 4) {
    const p = []; lauf.forEach((q, i) => {   // im Bogen senkrecht hinauf und hinunter
      const v0 = lauf[i - 1]; if (i && q.hoch && !v0.hoch) { p.push([v0.x, v0.z, ROHR.hoch]); stuetzen.push([rd(v0.x), rd(v0.z), ROHR.hoch]); } else if (i && !q.hoch && v0.hoch) { p.push([q.x, q.z, ROHR.hoch]); stuetzen.push([rd(q.x), rd(q.z), ROHR.hoch]); }
      p.push([q.x, q.z, q.hoch ? ROHR.hoch : ROHR.tief]); });
    const glatt = p.filter((q, i) => { const a = p[i - 1], b = p[i + 1]; if (!a || !b || a[2] !== q[2] || b[2] !== q[2]) return true; const kx = (q[0] - a[0]) * (b[1] - q[1]) - (q[1] - a[1]) * (b[0] - q[0]); return Math.abs(kx) > 0.02 * Math.hypot(b[0] - a[0], b[1] - a[1]) || (i % 3 === 0); });
    rohre.push({ r: ROHR.r, p: glatt.flatMap(q => [rd(q[0]), rd(q[1]), q[2]]) }); let seit = 99; lauf.forEach((q, i) => { seit += i ? Math.hypot(q.x - lauf[i - 1].x, q.z - lauf[i - 1].z) : 0; if (seit > ROHR.stuetze && !q.hoch) { stuetzen.push([rd(q.x), rd(q.z), ROHR.tief]); seit = 0; } }); } lauf = []; };
  for (let t = 1; t < l; t += 1.5) {
    const q = meterAuf(s.g, t), x = q.x - q.uz * v * ab, z = q.z + q.ux * v * ab; if (!drin(x, z, 5) || hausNah(x, z) < 0.35 || aufBahn(x, z, 25) || nass(x, z)) { ende(); continue; }
    const kreuz = strasseNah(x, z, 9, nr), tor = TR.bereich(x - 3, z - 3, x + 3, z + 3).some(g => Math.hypot(g[0] - x, g[1] - z) < 2.4); if (kreuz && kreuz.d < 0.8 && WEG.has(strassen[kreuz.nr].t) === false && Math.abs(strassen[kreuz.nr].g.length) && kreuz.d < -1.2 && Math.hypot(kreuz.x - q.x, kreuz.z - q.z) < 0.5) { ende(); continue; }
    lauf.push({ x, z, hoch: !!(kreuz && kreuz.d < 0.8) || tor });
    if (t - letzteQuer > 85 && !lauf.at(-1).hoch && hash01(nr, Math.round(t), SAAT) < 0.2) { const y = q.x + q.uz * v * ab, w = q.z - q.ux * v * ab; if (hausNah(y, w) > 0.5) { rohre.push({ r: ROHR.r, p: [x, z, ROHR.tief, x, z, ROHR.hoch, y, w, ROHR.hoch, y, w, ROHR.tief - 1.1].map(rd) }); stuetzen.push([rd(x), rd(z), ROHR.hoch], [rd(y), rd(w), ROHR.hoch]); letzteQuer = t; } }
  }
  ende();
});
let nAn = 0; for (const p of priv) { let best = null; for (const R of rohre) { if (R.r !== ROHR.r) continue; for (let i = 0; i + 5 < R.p.length; i += 3) { if (R.p[i + 2] !== ROHR.tief || R.p[i + 5] !== ROHR.tief || Math.abs(R.p[i] - p.c[0]) > 30 || Math.abs(R.p[i + 1] - p.c[1]) > 30) continue; const e = paar(p.ringe[0], [[R.p[i], R.p[i + 1]], [R.p[i + 3], R.p[i + 4]]]); if (e.d < 16 && e.d > 0.8 && (!best || e.d < best.d)) best = e; } } if (best) { rohre.push({ r: ROHR.rAnschluss, p: [best.b[0], best.b[1], ROHR.tief, best.a[0], best.a[1], ROHR.tief].map(rd) }); nAn++; } }
// ---- Fernleitungen (Wärme, Öl) aus OpenStreetMap: dickes helles Rohr auf blauen Stützen
const FERN = { tief: 1.0, hoch: 5.4 }, fern = [];
for (const e of osm) {
  if (e.tags?.man_made !== 'pipeline') continue; const P = linie(e), g = P.flat(), l = laenge(g); let lauf = [];
  const ende = () => { while (lauf[0]?.hoch) lauf.shift(); while (lauf.at(-1)?.hoch) lauf.pop(); if (lauf.length > 3) { const p = []; lauf.forEach((q, i) => { const v = lauf[i - 1]; if (i && q.hoch !== v.hoch) p.push(q.hoch ? [v.x, v.z, FERN.hoch] : [q.x, q.z, FERN.hoch]); p.push([q.x, q.z, q.hoch ? FERN.hoch : FERN.tief]); }); fern.push(p.flatMap(q => [rd(q[0]), rd(q[1]), q[2]])); } lauf = []; };
  for (let t = 0; t < l; t += 2) { const q = meterAuf(g, t); if (!q || !drin(q.x, q.z, 3) || hausNah(q.x, q.z) < 0.4 || kol.tankAn?.(q.x, q.z)) { ende(); continue; } const s = strasseNah(q.x, q.z, 9); lauf.push({ x: q.x, z: q.z, hoch: !!s && s.d < 1 }); } ende();
}

// ---- Haltestellen: Wartehäuschen am Rand der nächsten Hauptstraße, offen zur Fahrbahn
const halte = []; for (const e of osm) { if (e.tags?.highway !== 'bus_stop') continue; const [x0, z0] = xz(e); if (!drin(x0, z0, 12)) continue; const s = strasseNah(x0, z0, 14, -1, true); if (!s) continue; const S = strassen[s.nr]; let nx = x0 - s.x, nz = z0 - s.z, l = Math.hypot(nx, nz); const g = S.g, i = s.i, tl = Math.hypot(g[i + 2] - g[i], g[i + 3] - g[i + 1]), tx = (g[i + 2] - g[i]) / tl, tz = (g[i + 3] - g[i + 1]) / tl; let v = l > 0.3 ? Math.sign(nx * -tz + nz * tx) || 1 : 1;
  for (const [vv, dt] of [[v, 0], [v, 7], [v, -7], [-v, 0], [-v, 7], [v, 14], [v, -14], [-v, -7]]) { nx = -tz * vv; nz = tx * vv; const ab = S.b / 2 + 2.6, x = s.x + nx * ab + tx * dt, z = s.z + nz * ab + tz * dt; if ([[0, 0], [2.2, 0], [-2.2, 0], [0, 1], [0, -1], [2.2, 1], [-2.2, 1]].some(([a, b]) => { const X = x + tx * a + nx * b, Z = z + tz * a + nz * b; return kol.blockiert(X, Z, 0.5) || (strasseNah(X, Z, 8, -1, true)?.d ?? 9) < 0.5 || OR.bereich(X - 1, Z - 1, X + 1, Z + 1).some(o => Math.hypot(o.x - X, o.z - Z) < 0.9); })) continue; halte.push([rd(x), rd(z), rd(Math.atan2(-nx, -nz)), Math.floor(hash01(Math.round(x0), Math.round(z0), SAAT) * 3), e.tags.name ?? '']); break; } }
// Zäune, die in einem Wartehäuschen stünden, weglassen
const zaunFrei = zaeune.filter(z => !halte.some(h => Math.hypot(h[0] - (z[2] + z[4]) / 2, h[1] - (z[3] + z[5]) / 2) < 3.4));

// ---- Spielplätze [x, z, Drehung, Art] und Bolzplätze [x, z, Drehung (längs), Länge, Breite, Art 0 Fußball 1 Basketball] aus OSM; Geräte client/krimbauten.mjs
const spiel = [], sport = [], GR = new Raster(8), platzFrei = (x, z, r) => drin(x, z, 6) && !nass(x, z) && !feld(x, z) && !aufBahn(x, z) && [[0, 0], [r, 0], [-r, 0], [0, r], [0, -r]].every(([a, b]) => !kol.blockiert(x + a, z + b, 0.4) && hausNah(x + a, z + b) > 1 && (strasseNah(x + a, z + b, 7)?.d ?? 9) > 0.8);
for (const e of osm) {
  const L = e.tags?.leisure; if (L !== 'playground' && L !== 'pitch') continue; const P = linie(e); if (P.length < 4) continue; const cx = P.reduce((s, p) => s + p[0], 0) / P.length, cz = P.reduce((s, p) => s + p[1], 0) / P.length; if (!drin(cx, cz, 10)) continue;
  if (L === 'pitch') { let b = 0, w = 0; P.forEach((p, i) => { const q = P[(i + 1) % P.length], l = Math.hypot(q[0] - p[0], q[1] - p[1]); if (l > b) { b = l; w = Math.atan2(q[0] - p[0], q[1] - p[1]); } }); const s = Math.sin(w), c = Math.cos(w), U = P.map(p => (p[0] - cx) * s + (p[1] - cz) * c), V = P.map(p => (p[0] - cx) * c - (p[1] - cz) * s), l = Math.max(...U) - Math.min(...U), br = Math.max(...V) - Math.min(...V); sport.push([rd(cx), rd(cz), rd(w), rd(l), rd(br), /basket/.test(e.tags.sport ?? '') ? 1 : 0]); continue; }
  for (let i = 0; i < 7; i++) for (let v = 0; v < 8; v++) { const h = k => hash01(Math.round(cx) * 31 + Math.round(cz) + i * 8 + v, k, SAAT + 9), a = i / 7 * 6.283 + h(1), r = i ? 4 + h(2) * 6 : 0, x = cx + Math.sin(a) * r, z = cz + Math.cos(a) * r; if (!platzFrei(x, z, 1.8) || GR.bereich(x - 4.2, z - 4.2, x + 4.2, z + 4.2).some(p => Math.hypot(p.x - x, p.z - z) < 4.2)) continue; GR.punkt(x, z, { x, z }); spiel.push([rd(x), rd(z), rd(h(3) * 6.283), [2, 1, 3, 0, 4, 5, 1][i]]); break; }
}
// Schulhöfe: Reck und Barren, wo Platz ist
const SCHULEN = ORT === 'kertsch' ? [[640, -600], [-705, 330]] : osm.filter(e => e.tags?.amenity === 'school' && linie(e).length > 3).map(e => { const P = linie(e); return [P.reduce((q, p) => q + p[0], 0) / P.length, P.reduce((q, p) => q + p[1], 0) / P.length]; }).filter(p => drin(...p, 30));
for (const [x0, z0] of SCHULEN) for (let i = 0, n = 0; i < 40 && n < 3; i++) { const x = x0 + (hash01(i, x0, SAAT) - 0.5) * 50, z = z0 + (hash01(i, z0, SAAT) - 0.5) * 50; if (!platzFrei(x, z, 2) || GR.bereich(x - 5, z - 5, x + 5, z + 5).some(p => Math.hypot(p.x - x, p.z - z) < 5)) continue; GR.punkt(x, z, { x, z }); spiel.push([rd(x), rd(z), rd(hash01(i, 5, SAAT) * 6.283), n++ < 2 ? 5 : 0]); }

// ---- Müll am Bordstein, an Tonnen, Haltestellen und Zäunen: [x, z, Art, Drehung]; Arten client/krim.mjs MUELL
const muell = [], MF = new Raster(4), wirf = (x, z, art, w) => { if (!drin(x, z, 4) || kol.blockiert(x, z, 0.25) || nass(x, z) || feld(x, z) || aufBahn(x, z) || hausNah(x, z) < 0.2 || MF.bereich(x - 0.4, z - 0.4, x + 0.4, z + 0.4).length) return; MF.punkt(x, z, 1); muell.push([rd(x), rd(z), art, rd(w * 6.283)]); };
strassen.forEach((s, nr) => { if (WEG.has(s.t) || s.t === 'rail') return; const l = laenge(s.g); for (let t = 2; t < l; t += 5) for (const v of [-1, 1]) { const h = k => hash01(nr * 2048 + Math.round(t) * 2 + (v > 0 ? 1 : 0), k, SAAT + 3); if (h(0) > 0.24) continue; const q = meterAuf(s.g, t + h(1) * 4); if (!q) continue; const n = 1 + Math.floor(h(2) * 3.4); for (let i = 0; i < n; i++) { const ab = s.b / 2 + 0.05 + h(3 + i) * 1.3; wirf(q.x - q.uz * v * ab + q.ux * h(10 + i) * 2, q.z + q.ux * v * ab + q.uz * h(10 + i) * 2, Math.floor(h(20 + i) * 8), h(30 + i)); } } });
for (const [i, b] of welt.behaelter.entries()) if (b.art === 'tonne' || b.klasse === 'tonne') for (let k = 0; k < 3; k++) { const w = hash01(i, k, SAAT + 5) * 6.283, r = 0.75 + hash01(i, k + 9, SAAT + 5) * 0.8; wirf(b.x + Math.sin(w) * r, b.z + Math.cos(w) * r, hash01(i, k + 20, SAAT + 5) < 0.5 ? 1 + Math.floor(hash01(i, k + 30, SAAT) * 2) : Math.floor(hash01(i, k + 40, SAAT) * 8), hash01(i, k + 50, SAAT)); }

fs.writeFileSync(path.join(W, 'zaeune.json'), JSON.stringify({ l: zaunFrei }));
fs.writeFileSync(path.join(W, 'krim.json'), JSON.stringify({ draht: drahte.map(d => d.map(rd)), anschluss, fahr, quer: quer.map(d => d.map(rd)), rohre, stuetzen, fern, halte, spiel, sport, muell, schilf }));
fs.writeFileSync(path.join(W, 'strassen.json'), JSON.stringify(sj));
console.log(`Grundstücke ${plaetze} von ${priv.length}, Zaunstücke ${zaunFrei.length} (Privat ${nPriv}, OSM ${nOsm}, See ${nSee}), Tore ${tore.length}\nMasten ${latern.length} (mit Lückenfüllern ${orte.length}), Leitungen ${drahte.length}, Hausanschlüsse ${anschluss.length}, Fahrdraht ${fahr.length}, Querseile ${quer.length}\nGasrohre ${rohre.length} (Anschlüsse ${nAn}), Stützen ${stuetzen.length}, Fernleitungen ${fern.length}; Haltestellen ${halte.length}, Geräte ${spiel.length}, Sportfelder ${sport.length}, Müll ${muell.length}, Schilf ${schilf.length}`);

// Pflanzen: die buntblättrigen Arten (violett, rot) und Farne passen nicht in die Steppe → hohes, trockenes Gras an derselben Stelle
{ const pf = L('pflanzen.json'), nr = n => pf.arten.indexOf(n), gras = nr('Grass_Wispy_Short'), fremd = new Set(['Plant_1_Big', 'Plant_7', 'Fern_1'].map(nr)); let n = 0;
  for (const p of pf.p) if (fremd.has(p[2])) { p[2] = gras; p[3] = +(0.95 + 0.35 * ((Math.abs(p[0] * 7.3 + p[1] * 3.1)) % 1)).toFixed(2); n++; }
  fs.writeFileSync(path.join(W, 'pflanzen.json'), JSON.stringify(pf)); console.log('Pflanzen ersetzt:', n); }

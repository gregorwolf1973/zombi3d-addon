// Gartenzäune, Hecken und Mauern für die Karte (0.66.0) → zombi3d/client/welt/zaeune.json (Format: zombi3d/gemeinsam/zaeune.mjs).
// 24.12.2026: Quelle ist jetzt zombi3d-quellen/grenzen/geretsried.json aus tools/grenzen_schliessen.py (durchgehende Grenzen der Wohngrundstücke). Der Bauzaun der Baustelle bleibt stehen.
// Quelle der Rohdaten: Auswertung der amtlichen Daten (Parzellengrenzen, DOM20−DGM1, CIR-Luftbild; © Bayerische Vermessungsverwaltung, CC BY 4.0), wie im 2D-Spiel:
// zombies-addon/tools/luftbild/cache/bayern/auswertung/grenzen_klassifiziert.json (Pfad als erstes Argument).
// Weggelassen wird, was im Weg wäre: außerhalb der Spielfläche, auf Straßen und Wegen, an Häusern, vor Türen und Garagen, in Fahrzeugen und Kisten,
// auf der Haustürachse (Gartentor), dazu alleinstehende Stummel unter 3 m. Danach immer tools/zaeune_wege_frei.mjs laufen lassen (0.99.25: Hecken an den gezeichneten Wegrand). Danach Prüfung: keine Fläche darf durch hohe Hecken/Mauern abgeschnitten werden, sonst entsteht dort eine Lücke.
import fs from 'node:fs';
import { fileURLToPath } from 'node:url';
import { ladeWelt } from '../zombi3d/server/welt.mjs';
import { imPolygon, randNah } from '../zombi3d/gemeinsam/kollision.mjs';
import { hash01 } from '../zombi3d/gemeinsam/front.mjs';
import { Zaeune, KLETTER_HOCH, ohneKurze } from '../zombi3d/gemeinsam/zaeune.mjs';
import { artAusU, hausReihen, SAAT0, ZU_JAEGER, JAEGER_HOEHE } from '../zombi3d/gemeinsam/zaunarten.mjs';

const quelle = process.argv[2]; if (!quelle) throw new Error('Aufruf: node tools/zaeune_bauen.mjs ../zombi3d-quellen/grenzen/geretsried.json');
const ordner = fileURLToPath(new URL('../zombi3d/client/welt/', import.meta.url)), ziel = ordner + 'zaeune.json';
const bauzaun = JSON.parse(fs.readFileSync(ziel, 'utf8')).l.filter(s => s[6] === 1);   // Lorenzareal (tools/baustelle_bauen.py)
fs.rmSync(ziel, { force: true });
const welt = ladeWelt(ordner), kol = welt.kollision, meta = welt.meta;
const json = n => JSON.parse(fs.readFileSync(ordner + n, 'utf8'));
const strassen = json('strassen.json').strassen, grund = json('haeuser_grund.json'), info = json('haeuser_info.json').haeuser;

// Raster für schnelle Nachbarschaft
const raster = (z = 16) => {
  const m = new Map(), s = (i, j) => i + ':' + j;
  return {
    rein(x0, z0, x1, z1, w) { for (let i = Math.floor(x0 / z); i <= Math.floor(x1 / z); i++) for (let j = Math.floor(z0 / z); j <= Math.floor(z1 / z); j++) (m.get(s(i, j)) ?? m.set(s(i, j), []).get(s(i, j))).push(w); },
    bei: (x, y) => m.get(s(Math.floor(x / z), Math.floor(y / z))) ?? [],
  };
};
const wege = raster();
for (const s of strassen) {
  if (s.t === 'rail') continue;
  for (let i = 0; i + 3 < s.p.length; i += 2) {
    const [ax, az, bx, bz] = s.p.slice(i, i + 4), halb = (s.b || (['footway', 'path', 'cycleway'].includes(s.t) ? 2 : 4)) / 2, rand = halb + Math.max(s.gl || 0, s.gr || 0) + 1;
    wege.rein(Math.min(ax, bx) - rand, Math.min(az, bz) - rand, Math.max(ax, bx) + rand, Math.max(az, bz) + rand, { ax, az, bx, bz, halb, gl: s.gl || 0, gr: s.gr || 0 });
  }
}
const aufWeg = (x, z) => wege.bei(x, z).some(w => {
  const dx = w.bx - w.ax, dz = w.bz - w.az, t = Math.max(0, Math.min(1, ((x - w.ax) * dx + (z - w.az) * dz) / (dx * dx + dz * dz || 1))), vx = x - w.ax - t * dx, vz = z - w.az - t * dz;
  return Math.hypot(vx, vz) < w.halb + (vx * -dz + vz * dx > 0 ? w.gr : w.gl) + 0.25;   // 0.99.25 Seiten wie in gemeinsam/bodenkarte.mjs (vorher vertauscht)
});
// 24.12.: Grenze zur Straße liegt oft auf dem gezeichneten Gehweg – solche Punkte an dessen Außenrand schieben (höchstens 3 m) statt den Zaun wegzulassen. → [x, z] | null
const anRand = (x, z) => {
  for (let i = 0; i < 3 && aufWeg(x, z); i++) {
    let best = null, bd = Infinity;
    for (const w of wege.bei(x, z)) {
      const dx = w.bx - w.ax, dz = w.bz - w.az, L = Math.hypot(dx, dz) || 1, t = Math.max(0, Math.min(1, ((x - w.ax) * dx + (z - w.az) * dz) / (L * L))), vx = x - w.ax - t * dx, vz = z - w.az - t * dz, d = Math.hypot(vx, vz);
      const soll = w.halb + (vx * -dz + vz * dx > 0 ? w.gr : w.gl) + 0.3; if (d < soll && d - soll < bd && d > 0.05) { bd = d - soll; best = [vx / d * (soll - d), vz / d * (soll - d)]; }
    }
    if (!best || Math.hypot(...best) > 3) return null; x += best[0]; z += best[1];
  }
  return aufWeg(x, z) ? null : [x, z];
};
const haeuser = raster();
grund.forEach((p, k) => {
  if (!p?.length) return; const xs = p.map(q => q[0]), zs = p.map(q => q[1]), r = 0.45;   // 24.12.: vor Garagentoren hält die Zufahrt frei (unten), daneben darf der Zaun bis an die Garage
  haeuser.rein(Math.min(...xs) - r, Math.min(...zs) - r, Math.max(...xs) + r, Math.max(...zs) + r, { p, r });
});
const amHaus = (x, z) => haeuser.bei(x, z).some(h => imPolygon(h.p, x, z) || randNah(h.p, x, z, h.r));
// Haustüren: Platz davor und ein 1,5 m breites Tor auf der Türachse bis zum nächsten Weg (höchstens 30 m). Garagen: Zufahrt in Torbreite bis zur Straße (höchstens 25 m, sonst 6 m).
// An Grenzen zum Nachbarn zählen nur die ersten 3 m vor der Tür.
const bisWeg = (x, z, nx, nz, weit) => { for (let t = 1; t <= weit; t += 0.5) if (aufWeg(x + nx * t, z + nz * t)) return t; return 0; };
const tueren = raster(), pforten = raster(), bahn = (r, x, z, nx, nz, t, b, w) => { const ex = x + nx * t, ez = z + nz * t; r.rein(Math.min(x, ex) - b - 1, Math.min(z, ez) - b - 1, Math.max(x, ex) + b + 1, Math.max(z, ez) + b + 1, { x, z, nx, nz, t, b, ...w }); };
const ohneWeg = [];
for (const h of welt.innen?.haeuser ?? []) for (const t of [h.haustuer, ...(h.zugaenge ?? [])]) {
  if (!t || !Number.isFinite(t.nx)) continue; const l = bisWeg(t.x, t.z, t.nx, t.nz, 30);
  if (!l && t === h.haustuer) ohneWeg.push(t); bahn(tueren, t.x, t.z, t.nx, t.nz, l || 3, 0.75, {});
}
for (const s of kol.torFrei?.s ?? []) bahn(tueren, s.x, s.z, s.nx, s.nz, bisWeg(s.x, s.z, s.nx, s.nz, 25) || 6, s.hb, { tor: true });
const vorTuer = (x, z, nachbar) => tueren.bei(x, z).some(t => { const dx = x - t.x, dz = z - t.z, l = dx * t.nx + dz * t.nz, q = Math.abs(dx * t.nz - dz * t.nx); return (!t.tor && Math.hypot(dx, dz) < 2) || (l > 0 && l < (nachbar && !t.tor ? Math.min(3, t.t) : t.t) && q < t.b); })
  || pforten.bei(x, z).some(p => Math.hypot(p.x - x, p.z - z) < 0.75);
const frei = (x, z, nachbar = false) => !(kol.grenze?.zu(x, z, 0.9) || aufWeg(x, z) || amHaus(x, z) || vorTuer(x, z, nachbar) || kol.hind?.trifft(x, z, 0.55, null)
  || welt.start.some(s => Math.hypot(s.x - x, s.z - z) < 3));

// Quelle (UTM) → Karte, in Stücke zerlegen, Unerwünschtes weglassen
const { laeufe } = JSON.parse(fs.readFileSync(quelle, 'utf8')), r2 = v => Math.round(v * 100) / 100;
// Häuser, deren Türachse keinen Weg trifft: eine Pforte an der nächsten Straßengrenze (bis 25 m)
{
  const g = raster(8); let n = 0;
  for (const l of laeufe) if (l.seite === 'strasse') for (let i = 1; i < l.pts.length; i++) {
    const [ax, az, bx, bz] = [l.pts[i - 1][0] - meta.mitteE, meta.mitteN - l.pts[i - 1][1], l.pts[i][0] - meta.mitteE, meta.mitteN - l.pts[i][1]], k = Math.max(1, Math.ceil(Math.hypot(bx - ax, bz - az)));
    for (let q = 0; q <= k; q++) { const x = ax + (bx - ax) * q / k, z = az + (bz - az) * q / k; g.rein(x, z, x, z, { x, z }); }
  }
  for (const t of ohneWeg) {
    let best = null, bd = 25; const x0 = t.x + t.nx * 2, z0 = t.z + t.nz * 2;
    for (let a = -3; a <= 3; a++) for (let b = -3; b <= 3; b++) for (const p of g.bei(x0 + a * 8, z0 + b * 8)) { const d = Math.hypot(p.x - x0, p.z - z0); if (d < bd && ![0.25, 0.5, 0.75].some(q => amHaus(x0 + (p.x - x0) * q, z0 + (p.z - z0) * q))) { bd = d; best = p; } }
    if (best) { pforten.rein(best.x - 1, best.z - 1, best.x + 1, best.z + 1, best); n++; }
  }
  console.log(`${n} Pforten für ${ohneWeg.length} Häuser ohne geraden Weg zur Straße`);
}
const { reihe } = hausReihen(grund);   // Zaunstil je Häuserreihe wie in gemeinsam/zaunarten.mjs, hier fest eingetragen: durchgehende Zäune hingen sonst alle an einer Kette
let l = [];
for (const lauf of laeufe) {
  const art = lauf.klasse === 'hecke' ? 1 : lauf.klasse === 'mauer' ? 2 : 0;
  const sub = art === 0 && lauf.u !== undefined ? artAusU(lauf.haus >= 0 ? hash01(reihe[lauf.haus], 7, SAAT0) : lauf.u, 1.2) : null, h = r2(art === 0 ? (sub === ZU_JAEGER ? JAEGER_HOEHE : lauf.hoehe ?? 1.1) : Math.max(0.8, Math.min(2.4, lauf.hoehe ?? 1.4))), nachbar = lauf.seite === 'nachbar', zusatz = sub === null ? [] : [0, sub];
  const p = lauf.pts.map(([e, n]) => [e - meta.mitteE, meta.mitteN - n]);
  if (!p.some(([x, z]) => x > meta.xw && x < meta.xw + meta.groesse && z > meta.zn && z < meta.zn + meta.groesse)) continue;
  // Punkte alle ~0,4 m; ein Stück endet an Sperrstellen, an Knicken (> 0,15 m neben der Sehne) und nach 2,5 m
  const q = [p[0]];
  for (let i = 1; i < p.length; i++) { const [ax, az] = p[i - 1], [bx, bz] = p[i], n = Math.max(1, Math.ceil(Math.hypot(bx - ax, bz - az) / 0.4)); for (let k = 1; k <= n; k++) q.push([ax + (bx - ax) * k / n, az + (bz - az) * k / n]); }
  let anfang = null, letzte = null, dazw = [];
  const schluss = () => { if (anfang && Math.hypot(letzte[0] - anfang[0], letzte[1] - anfang[1]) > 0.5) l.push([art, h, r2(anfang[0]), r2(anfang[1]), r2(letzte[0]), r2(letzte[1]), ...zusatz]); };
  for (let o of q) {
    if (lauf.seite === 'strasse' && aufWeg(o[0], o[1])) o = anRand(o[0], o[1]) ?? o;
    if (!frei(o[0], o[1], nachbar)) { schluss(); anfang = letzte = null; dazw = []; continue; }
    if (!anfang) { anfang = letzte = o; dazw = []; continue; }
    const dx = o[0] - anfang[0], dz = o[1] - anfang[1], d = Math.hypot(dx, dz) || 1;
    if (d > 2.5 || dazw.some(m => Math.abs((m[0] - anfang[0]) * dz - (m[1] - anfang[1]) * dx) / d > 0.15)) { schluss(); anfang = letzte; letzte = o; dazw = []; continue; }
    dazw.push(o); letzte = o;
  }
  schluss();
}

// kleine geschlossene Ringe (Verkehrsinseln, unter 32 m Umfang) sind keine Grundstücke
{
  const k2 = (x, z) => Math.round(x * 2) + ':' + Math.round(z * 2), an = new Map(); l.forEach((s, k) => { for (const c of [k2(s[2], s[3]), k2(s[4], s[5])]) (an.get(c) ?? an.set(c, []).get(c)).push(k); });
  const da = new Uint8Array(l.length), weg = new Set();
  for (let a = 0; a < l.length; a++) {
    if (da[a]) continue; const q = [a]; da[a] = 1; let offen = false, lang = 0;
    for (let i = 0; i < q.length; i++) { const s = l[q[i]]; lang += Math.hypot(s[4] - s[2], s[5] - s[3]); for (const c of [k2(s[2], s[3]), k2(s[4], s[5])]) { const n = an.get(c); if (n.length < 2) offen = true; for (const o of n) if (!da[o]) { da[o] = 1; q.push(o); } } }
    if (!offen && lang < 32) for (const o of q) weg.add(o);
  }
  l = l.filter((_, k) => !weg.has(k)); console.log(`${weg.size} Stücke in winzigen Ringen weggelassen`);
}
const roh = l.length; l = ohneKurze(l); console.log(`${roh - l.length} Stücke aus alleinstehenden Stummeln weggelassen`);

// Erreichbarkeit: Flutfüllung ab dem Start ohne und mit Zäunen (nur Hohes sperrt); abgeschnittene Flächen bekommen eine Lücke
const S = 0.6, n = Math.ceil(meta.groesse / S);
const ohne = new Uint8Array(n * n);   // 1 = ohne Zäune begehbar
for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) ohne[j * n + i] = kol.blockiert(meta.xw + (i + 0.5) * S, meta.zn + (j + 0.5) * S, 0.36) ? 0 : 1;
const flut = begehbar => {
  const da = new Uint8Array(n * n), q = new Int32Array(n * n); let a = 0, b = 0;
  for (const c0 of saat) if (begehbar[c0]) { da[c0] = 1; q[b++] = c0; }
  while (a < b) { const c = q[a++], i = c % n; for (const d of [i > 0 ? c - 1 : -1, i < n - 1 ? c + 1 : -1, c - n, c + n]) if (d >= 0 && d < n * n && !da[d] && begehbar[d]) { da[d] = 1; q[b++] = d; } }
  return da;
};
// Saat: Punkte auf den Wohnstraßen (das Safehouse liegt im Haus)
const saat = strassen.filter(s => s.t === 'residential').map(s => [s.p[0], s.p[1]]).map(([x, z]) => Math.floor((z - meta.zn) / S) * n + Math.floor((x - meta.xw) / S)).filter(c => c >= 0 && c < n * n);
const vorher = flut(ohne);
console.log(`begehbar ohne Zäune: ${(vorher.reduce((a, v) => a + v, 0) * S * S / 10000).toFixed(0)} ha (${saat.length} Saatpunkte)`);
for (let runde = 1; runde <= 12; runde++) {
  const zn = new Zaeune({ l }), mit = ohne.slice();
  for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) { const c = j * n + i; if (mit[c] && zn.blockiert(meta.xw + (i + 0.5) * S, meta.zn + (j + 0.5) * S, 0.36)) mit[c] = 0; }
  const nach = flut(mit), gesehen = new Uint8Array(n * n), weg = new Set(); let taschen = 0;
  for (let c0 = 0; c0 < n * n; c0++) {
    if (gesehen[c0] || nach[c0] || !vorher[c0] || !mit[c0]) continue;
    const q = [c0], rand = []; gesehen[c0] = 1;
    for (let a = 0; a < q.length; a++) { const c = q[a]; for (const d of [c - 1, c + 1, c - n, c + n]) { if (d < 0 || d >= n * n) continue; if (!mit[d]) { if (ohne[d]) rand.push(d); continue; } if (!gesehen[d]) { gesehen[d] = 1; q.push(d); } } }
    if (q.length * S * S < 6 || !rand.length) continue;
    taschen++;
    // Lücke: am Rand der Tasche das Stück entfernen, hinter dem es weitergeht
    const aussen = rand.find(c => [c - 2, c + 2, c - 2 * n, c + 2 * n].some(d => nach[d])) ?? rand[Math.floor(rand.length / 2)];
    const x = meta.xw + (aussen % n + 0.5) * S, z = meta.zn + (Math.floor(aussen / n) + 0.5) * S;
    for (const k of zn.bei(x, z) ?? []) { const s = zn.seg[k]; if (s.kletter) continue; const t = Math.max(0, Math.min(1, ((x - s.x0) * s.dx + (z - s.z0) * s.dz) / s.l2)); if (Math.hypot(x - s.x0 - t * s.dx, z - s.z0 - t * s.dz) < 1.2) weg.add(k); }
  }
  console.log(`Runde ${runde}: ${taschen} abgeschnittene Flächen, ${weg.size} Stücke entfernt`);
  if (!weg.size) break;
  l = l.filter((_, k) => !weg.has(k));
}
l = [...ohneKurze(l), ...bauzaun];   // die Lücken oben können neue Stummel hinterlassen
fs.writeFileSync(ziel, JSON.stringify({ quelle: 'Geodaten © Bayerische Vermessungsverwaltung, CC BY 4.0 (tools/zaeune_bauen.mjs)', l }));
const km = [0, 0, 0]; let hoch = 0; for (const [a, h, x0, z0, x1, z1] of l) { const d = Math.hypot(x1 - x0, z1 - z0) / 1000; km[a] += d; if (a && h > KLETTER_HOCH) hoch += d; }
console.log(`${l.length} Stücke; Zaun ${km[0].toFixed(1)} km, Hecke ${km[1].toFixed(1)} km, Mauer ${km[2].toFixed(1)} km, davon unüberwindbar ${hoch.toFixed(1)} km; ${(fs.statSync(ziel).size / 1024).toFixed(0)} kB`);

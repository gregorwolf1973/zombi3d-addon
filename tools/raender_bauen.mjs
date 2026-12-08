// Ränder der Karte (0.39.0): erzeugt `client/welt/grenze.json` (Spielfläche, Kantenarten, Quarantänesperren, Kollisionskästen) aus den Weltdaten.
// Ablauf: Verlauf je Seite (tools/raender_ring.mjs, Wegsuche um Häuser/Türen/Behälter/Parkplätze/Fahrzeuge) → Ring im Uhrzeigersinn → Sperren an jeder Straße, die aus der
// Fläche führt (Quarantäne mit Betonleitwänden, Wracks, Lkw, NATO-Draht, Gittern, Schildern) → Kästen für Kollision und Darstellung.
// Aufruf: ZOMBI3D_WELT=<Ordner> node tools/raender_bauen.mjs [Ausgabe.json]     (Voreinstellung: <Welt>/grenze.json; mit Speicherdeckel laufen lassen)
import fs from 'node:fs';
import path from 'node:path';
import { WELT, weltLaden, hindernisRaster, hoeheAn, fein, suche, vereinfachen, punkte, dSeg, imRing } from './raender_ring.mjs';

const w = weltLaden(), { meta } = w, R0 = hindernisRaster(w), R = { ...R0, N: R0.N };
const xe = meta.xw + meta.groesse, ze = meta.zn + meta.groesse;
const AUS = process.argv[2] ?? path.join(WELT, 'grenze.json');

// ---- Basislinien (grob von Hand nach Luftbild, B 11 und Höhenmodell), die Wegsuche legt sie zwischen die Häuser ----
// Hangkante im Osten: je Zeile die erste Stelle östlich von x = 300, an der das Gelände um mehr als 3 m unter das Plateau fällt; 6 m davor
function hangkante(z) {
  let plateau = 0, n = 0; for (let x = 262; x <= 300; x += 2) { plateau += hoeheAn(w, x, z); n++; } plateau /= n;
  for (let x = 300; x < xe - 6; x += 1) if (hoeheAn(w, x, z) < plateau - 3) return x;
  return null;
}
const ostX = [];
{ let letzte = 515; for (let z = meta.zn + 12; z <= 636; z += 12) { const k = hangkante(z); ostX.push([z, k === null ? null : k]); }
  // Lücken (kein Hang): vom letzten Hang sanft zu 520
  const roh = ostX.map(([z, k]) => [z, k === null ? 520 : k - 7]);
  for (let pass = 0; pass < 12; pass++) for (let i = 1; i < roh.length - 1; i++) roh[i][1] = (roh[i - 1][1] + roh[i][1] * 2 + roh[i + 1][1]) / 4;
  ostX.length = 0; ostX.push(...roh); void letzte; }
const OST = ostX.map(([z, x]) => [x, z]);   // von Norden nach Süden

// B 11: die Kette der Hauptstraßen vom Nordwesten (Kartenrand) nach Südosten; Basislinie 11 m zur Stadt hin versetzt
const b11 = (() => {   // Kette der Primärstraßen (Stücke aus strassen.json), von der Kartenrand-Einfahrt im Nordwesten nach Südosten
  const stuecke = w.st.strassen.filter(s => s.t === 'primary' && s.p.length >= 4).map(s => punkte(s.p));
  let kette = stuecke.find(p => Math.hypot(p[0][0] + 968, p[0][1] + 357) < 3); if (!kette) throw new Error('B-11-Anfang fehlt'); stuecke.splice(stuecke.indexOf(kette), 1);
  for (let guard = 0; guard < 60 && stuecke.length; guard++) {   // das jeweils nächste Stück (Anfang oder Ende, bis 45 m entfernt), das vom Kettenende wegführt
    const ende = kette.at(-1); let best = null, bd = 45;
    stuecke.forEach((p, i) => { for (const rev of [false, true]) { const q = rev ? [...p].reverse() : p, d = Math.hypot(q[0][0] - ende[0], q[0][1] - ende[1]); if (d < bd && Math.hypot(q.at(-1)[0] - ende[0], q.at(-1)[1] - ende[1]) > d + 3) { bd = d; best = { i, q }; } } });
    if (!best) break;
    stuecke.splice(best.i, 1); kette = [...kette, ...(bd > 0.5 ? best.q : best.q.slice(1))];
  }
  return kette;
})();
console.error('B11-Kette', b11.length, JSON.stringify(b11[0]), JSON.stringify(b11.at(-1)));
const b11Fein = fein(b11, 1);   // Reihenfolge Nordwest → Südost; Normale n = (dz, −dx) zeigt nach Nordost (zur Stadt) – nach außen ist die Gegenrichtung
const B11_ABST = 11;
const b11Basis = b11Fein.map(p => [p.x + p.nx * B11_ABST, p.z + p.nz * B11_ABST]);   // zur Stadt hin versetzt

// Eckpunkte: SW dort, wo die B-11-Basis z = 632 erreicht
const iSW = b11Basis.findIndex(p => p[1] >= 632), SW = frei(b11Basis[iSW >= 0 ? iSW : b11Basis.length - 1]);
// Eckpunkte brauchen freien Boden ringsum (Spielraum für die Sperrenden und den Zaunverlauf)
function frei(p, r = 3) {
  const ok = (x, z) => { for (let a = -r; a <= r; a += 2) for (let c = -r; c <= r; c += 2) if (R.wert(x + a, z + c) !== 0) return false; return true; };
  for (let rad = 0; rad < 120; rad += 2) for (let k = 0; k < Math.max(1, rad * 2); k++) { const t = k / Math.max(1, rad * 2) * 2 * Math.PI, x = p[0] + Math.cos(t) * rad, z = p[1] + Math.sin(t) * rad; if (ok(x, z)) return [Math.round(x), Math.round(z)]; }
  throw new Error('kein freier Eckpunkt bei ' + p);
}
const NW = frei([-765, meta.zn + 12]), NO = frei(OST[0]), SO = frei(OST.at(-1)), SWW = frei([-872, 646]);   // SWW: 0.48.0 – die Südwestecke liegt westlich der B 11 und ihrer Häuser
const westNord = [[-952, -378], [-952, -612], [-935, -626], [-800, -640], [-778, -700], NW];   // von Süden nach Norden

// Zusammenbau: jede Seite einzeln suchen (Ecken fest), danach zusammenfügen
function seite(linie, opt) {
  const f = fein(linie, 1), erg = suche(R, f, opt);
  if (!erg) throw new Error('keine Linie gefunden: ' + JSON.stringify(linie[0]) + ' → ' + JSON.stringify(linie.at(-1)));
  return erg;
}
const teile = [
  { art: 'nord', p: seite([NW, [-300, meta.zn + 12], [0, meta.zn + 12], [200, meta.zn + 12], NO], { innen: 170, aussen: 4 }) },
  { art: 'hang', p: seite([NO, ...OST.slice(1, -1), SO], { innen: 100, aussen: 4 }) },
  { art: 'sued', p: seite([SO, [250, 636], [0, 636], [-150, 642], [-400, 648], [-650, 648], SWW], { innen: 90, aussen: 6 }) },
];
// 0.48.0: Westrand großräumig jenseits der B 11 (samt ihren Häusern); die B 11 verlässt die Fläche im Süden und Nordwesten durch bewachte Sperren (Bundeswehrposten)
teile.push({ art: 'west', p: seite([SWW, [-884, 520], [-890, 300], [-886, 80], [-915, -140], [-950, -280], [-952, -378]], { innen: 60, aussen: 6 }) });
teile.push({ art: 'rand', p: seite([teile.at(-1).p.at(-1), ...westNord.slice(1)], { innen: 120, aussen: 0 }) });

// ---- Ring als Linienzug mit Bogenlänge ----
let ring = [], seiteVon = [];   // seiteVon[i]: Art der Seite für die Kante ring[i] → ring[i+1]
for (const t of teile) { const v = vereinfachen(t.p, t.art === 'hang' ? 1.5 : 0.7); for (let i = 0; i < v.length - 1; i++) { ring.push(v[i]); seiteVon.push(t.art); } }
const kanteLen = i => Math.hypot(ring[(i + 1) % ring.length][0] - ring[i][0], ring[(i + 1) % ring.length][1] - ring[i][1]);
const bogen = () => { const s = [0]; for (let i = 0; i < ring.length; i++) s.push(s[i] + kanteLen(i)); return s; };
let S = bogen(); const UMFANG = () => S.at(-1);
// Ort und Richtung (Einheitstangente) bei Bogenlänge s
function ortBei(s) {
  s = ((s % UMFANG()) + UMFANG()) % UMFANG();
  let i = 0; while (i < ring.length - 1 && S[i + 1] <= s) i++;
  const a = ring[i], b = ring[(i + 1) % ring.length], l = kanteLen(i) || 1, t = (s - S[i]) / l, tx = (b[0] - a[0]) / l, tz = (b[1] - a[1]) / l;
  return { x: a[0] + (b[0] - a[0]) * t, z: a[1] + (b[1] - a[1]) * t, tx, tz, nx: tz, nz: -tx, i };   // n = nach außen
}

// ---- Schnitte der Straßen mit dem Ring → Sperren ----
const ART = { primary: 'strasse', secondary: 'strasse', tertiary: 'strasse', residential: 'strasse', living_street: 'strasse', service: 'strasse', unclassified: 'strasse', track: 'weg', footway: 'weg', path: 'weg', cycleway: 'weg', pedestrian: 'weg', rail: 'bahn' };
const BREITE = { strasse: 6, weg: 3, bahn: 4 };
function schnitt(p0, p1, q0, q1) {
  const rx = p1[0] - p0[0], rz = p1[1] - p0[1], sx = q1[0] - q0[0], sz = q1[1] - q0[1], d = rx * sz - rz * sx; if (Math.abs(d) < 1e-9) return null;
  const t = ((q0[0] - p0[0]) * sz - (q0[1] - p0[1]) * sx) / d, u = ((q0[0] - p0[0]) * rz - (q0[1] - p0[1]) * rx) / d;
  return t >= 0 && t < 1 && u >= 0 && u < 1 ? { t, u } : null;
}
const kreuzungen = [];
for (const st of w.st.strassen) {
  const art = ART[st.t]; if (!art) continue;
  const p = punkte(st.p);
  for (let k = 0; k + 1 < p.length; k++) for (let i = 0; i < ring.length; i++) {
    const h = schnitt(ring[i], ring[(i + 1) % ring.length], p[k], p[k + 1]); if (!h) continue;
    const l = kanteLen(i), s = S[i] + h.t * l, sx = p[k + 1][0] - p[k][0], sz = p[k + 1][1] - p[k][1], sl = Math.hypot(sx, sz) || 1;
    kreuzungen.push({ s, art, b: st.b ?? BREITE[art], t: st.t, name: st.n ?? null, rx: sx / sl, rz: sz / sl });
  }
}
kreuzungen.sort((a, b) => a.s - b.s);
// nahe Kreuzungen zusammenfassen (zwei Fahrbahnen derselben Straße, Gehweg neben Fahrbahn): die breitere gilt
const sperren = [];
for (const k of kreuzungen) { const v = sperren.find(q => Math.abs(q.s - k.s) < 7 || Math.abs(q.s - k.s - UMFANG()) < 7); if (v) { if (k.b > v.b) Object.assign(v, k); } else sperren.push({ ...k }); }
for (const q of sperren) { const o = ortBei(q.s); Object.assign(q, { x: o.x, z: o.z, tx: o.tx, tz: o.tz, w: Math.atan2(o.tx, o.tz) }); q.sinus = Math.max(0.35, Math.abs(q.rx * o.tz - q.rz * o.tx)); q.l = Math.min(36, Math.max(q.art === 'strasse' ? 9 : 5, (q.b + (q.art === 'strasse' ? 5 : 2.4)) / q.sinus)); }

// ---- Kantenarten über Bogenlängen-Bereiche ----
// Sperren: Betonleitwand (Jersey) auf der Länge l; sonst je Seite eine Mischung aus Abschnitten (hash-fest, damit der Verlauf bei jedem Lauf gleich bleibt)
function zufall(seed) { let s = seed >>> 0 || 1; return () => (s = (s * 1664525 + 1013904223) >>> 0) / 4294967296; }
const rnd = zufall(39);
const AB = [];   // [s0, s1, art]
for (const q of sperren) AB.push([q.s - q.l / 2, q.s + q.l / 2, 'beton']);
const art_je_seite = { b11: () => 'laerm', rand: () => 'zaun', nord: ow => ow, sued: ow => ow, hang: () => 'gelaender' };
void art_je_seite;
function seiteBei(s) { const o = ortBei(s); return seiteVon[o.i]; }
// Abschnitte ohne Sperre: Länge 18–55 m, Art je nach Seite
const ARTEN_ZAUN = ['bauzaun', 'zaun', 'hecke', 'zaun', 'bauzaun', 'hecke'];
{ let s = 0; const U = UMFANG();
  while (s < U) {
    const sv = seiteBei(s + 1), len = 18 + rnd() * 37; let art;
    if (sv === 'b11') art = 'laerm'; else if (sv === 'hang') { const o = ortBei(s + 1); art = o.z > 180 ? ARTEN_ZAUN[Math.floor(rnd() * ARTEN_ZAUN.length)] : 'gelaender'; }
    else if (sv === 'rand' || sv === 'west') art = rnd() < 0.5 ? 'zaun' : 'bauzaun'; else art = ARTEN_ZAUN[Math.floor(rnd() * ARTEN_ZAUN.length)];
    if (sv === 'nord' && ortBei(s + 1).x > 215) art = 'zaun';   // im Wald nordöstlich: einfacher Zaun
    AB.push([s, Math.min(U, s + len), art, true]); s += len;
  } }
// Ring an den Bereichsgrenzen auftrennen
function einfuegen(s) {
  s = ((s % UMFANG()) + UMFANG()) % UMFANG();
  if (S.some(v => Math.abs(v - s) < 0.05)) return;
  const o = ortBei(s), i = o.i; ring.splice(i + 1, 0, [o.x, o.z]); seiteVon.splice(i + 1, 0, seiteVon[i]); S = bogen();
}
for (const [a, b] of AB) { einfuegen(a); einfuegen(b); }
const kante = ring.map((_, i) => {
  const m = (S[i] + S[i + 1]) / 2, U = UMFANG(); let art = null;
  for (const [a, b, n, fuell] of AB) { const mm = [m, m + U, m - U]; if (!fuell && mm.some(v => v >= a && v <= b)) { art = n; break; } }
  if (!art) for (const [a, b, n] of AB) { if ([m, m + U, m - U].some(v => v >= a && v <= b)) { art = n; break; } }
  return art ?? 'zaun';
});

// ---- Gegenstände der Sperren (Darstellung + Kollision) ----
// Rahmen je Sperre: u entlang der Grenze (Tangente), v nach innen (−n); Gegenstände mit Maßen (halbe Länge a entlang yaw, halbe Breite b)
const kisten = [], teileAus = [];   // kisten: [cx, cz, a, b, yaw, art]  (Kollision + Darstellung, art gibt das Aussehen); teileAus: nur Darstellung [art, x, z, yaw, p1]
const abstRing = (x, z) => { let m = 1e9; for (let i = 0; i < ring.length; i++) m = Math.min(m, dSeg(x, z, ring[i][0], ring[i][1], ring[(i + 1) % ring.length][0], ring[(i + 1) % ring.length][1])); return m; };
const bel = (x, z, a, bb, yaw, pad = 0.3) => {   // belegt? Kasten gegen Raster (Hindernis = 1), den Ring (ganz innen, 0,9 m Abstand) und schon gesetzte Kästen
  const ux = Math.sin(yaw), uz = Math.cos(yaw);
  for (const [i, j] of [[0, 0], [a, bb], [a, -bb], [-a, bb], [-a, -bb], [a, 0], [-a, 0]]) { const px = x + ux * i + uz * j, pz = z + uz * i - ux * j; if (!imRing(ring, px, pz) || abstRing(px, pz) < 0.9) return true; }
  for (let i = -a - pad; i <= a + pad + 0.01; i += 0.5) for (let j = -bb - pad; j <= bb + pad + 0.01; j += 0.5) { const px = x + ux * i + uz * j, pz = z + uz * i - ux * j; if (R.wert(px, pz) === 1) return true; }
  for (const k of kisten) { const dx = x - k[0], dz = z - k[1]; if (Math.hypot(dx, dz) < Math.hypot(a, bb) + Math.hypot(k[2], k[3]) + 0.3) { /* grob nah: genauer */
    const u2 = Math.sin(k[4]), w2 = Math.cos(k[4]); for (let i = -a; i <= a; i += 0.4) for (let j = -bb; j <= bb; j += 0.4) { const px = x + ux * i + uz * j, pz = z + uz * i - ux * j, ex = px - k[0], ez = pz - k[1]; if (Math.abs(ex * u2 + ez * w2) < k[2] + 0.2 && Math.abs(ex * w2 - ez * u2) < k[3] + 0.2) return true; } }
  }
  return false;
};
const setze = (cx, cz, a, bb, yaw, art, pad) => { if (bel(cx, cz, a, bb, yaw, pad)) return false; kisten.push([+cx.toFixed(2), +cz.toFixed(2), a, bb, +yaw.toFixed(3), art]); return true; };
// ---- Bundeswehrposten (0.48.0) an den großen Ausfallstraßen: Sandsäcke beiderseits der Fahrbahn, dazwischen die Wachen, seitlich ein Leopard und ein Marder.
// Rahmen: d = Fahrbahn nach innen, p = quer dazu. Statt Wracks und Lkw der übrigen Sperren.
const POSTEN_ORTE = [['B 11 Süd', -303, 646], ['B 11 Nord', -952, -331], ['Böhmerwaldstraße', 60, 627]], FIGUREN = ['bw_m5', 'bw_f1', 'bw_m6', 'bw_f2'];
const posten = [];
// Abstand eines Punkts zur nächsten Fahrbahn-Mittellinie (Sandsäcke dürfen keine Fahrbahn sperren; Prüfung tools/raender_pruefen.mjs, Teil 6)
const FAHRBAHN = new Set(['residential', 'tertiary', 'secondary', 'primary', 'service', 'unclassified', 'living_street']);
const fahrbahnen = w.st.strassen.filter(s => FAHRBAHN.has(s.t)).map(s => punkte(s.p));
function fahrbahnAbstand(x, z) {
  let m = Infinity;
  for (const p of fahrbahnen) for (let k = 0; k + 1 < p.length; k++) {
    const [ax, az] = p[k], [bx, bz] = p[k + 1], dx = bx - ax, dz = bz - az, l2 = dx * dx + dz * dz || 1, t = Math.max(0, Math.min(1, ((x - ax) * dx + (z - az) * dz) / l2));
    m = Math.min(m, Math.hypot(ax + dx * t - x, az + dz * t - z));
  }
  return m;
}
function postenBauen(q, name) {
  const v = [-ortBei(q.s).nx, -ortBei(q.s).nz], vz = q.rx * v[0] + q.rz * v[1] < 0 ? -1 : 1, d = [q.rx * vz, q.rz * vz], p = [d[1], -d[0]], W = q.b;
  const pos = (seite, tief) => [q.x + d[0] * tief + p[0] * seite, q.z + d[1] * tief + p[1] * seite], yaw = Math.atan2(d[0], d[1]);
  // fern: [[x, z, Mindestabstand], …]; Marder neben dem Leopard
  const sucheKasten = (vorz, a, bb, art, fern = []) => { for (let tief = 9; tief <= 34; tief += 1) for (let ab = W / 2 + bb + 2; ab <= W / 2 + 18; ab += 1) for (const sv of [vorz, -vorz]) { const [x, z] = pos(sv * ab, tief); if (fern.some(f => f && Math.hypot(x - f[0], z - f[1]) < f[2])) continue; if (setze(x, z, a, bb, yaw, art, 0.4)) return [x, z]; } console.error('Posten', name, ': kein Platz für', art); return null; };
  const panzer = sucheKasten(1, 3.9, 1.9, 'panzer'), marder = sucheKasten(1, 3.4, 1.6, 'marder');
  for (const sv of [-1, 1]) for (const tief of [11, 17]) { const [x, z] = pos(sv * (W / 2 + 0.7), tief); if (fahrbahnAbstand(x, z) > 2.2) setze(x, z, 1.7, 0.45, yaw, 'sand', 0.1); }   // nie auf eine Fahrbahn (B 11 Nord biegt ab)
  const soldaten = [];
  for (const [seite, tief] of [[-(W / 2 - 0.9), 11], [W / 2 - 0.9, 11], [-1.2, 15], [1.2, 15], [-(W / 2 - 0.9), 17], [W / 2 - 0.9, 17]]) {
    if (soldaten.length >= 4) break; const [x, z] = pos(seite, tief); if (bel(x, z, 0.4, 0.4, yaw, 0.2)) continue; soldaten.push([+x.toFixed(2), +z.toFixed(2), +yaw.toFixed(3), FIGUREN[soldaten.length]]);
  }
  for (const sv of [-1, 1]) { const [x, z] = pos(sv * (W / 2 + 1.6), 4); setze(x, z, 0.15, 0.15, q.w, 'mast'); }
  const [mx, mz] = pos(0, 13); posten.push({ name, x: +mx.toFixed(2), z: +mz.toFixed(2), soldaten, panzer: !!panzer, marder: !!marder });
}
for (const q of sperren) { const o = POSTEN_ORTE.find(([, x, z]) => q.art === 'strasse' && Math.hypot(q.x - x, q.z - z) < 30); if (o && !posten.some(pp => pp.name === o[0])) { q.posten = o[0]; postenBauen(q, o[0]); } }
if (posten.length !== POSTEN_ORTE.length) throw new Error('Posten fehlen: ' + posten.map(pp => pp.name));
for (const q of sperren) {
  if (q.posten) continue;
  const u = [q.tx, q.tz], v = [-ortBei(q.s).nx, -ortBei(q.s).nz], r = zufall(Math.round(q.s * 7)), W = q.b;
  const pos = (du, dv) => [q.x + u[0] * du + v[0] * dv, q.z + u[1] * du + v[1] * dv];
  if (q.art === 'weg') {
    q.n = 1;
    for (const du of [-1.4, 1.4]) { const [x, z] = pos(du, 1.6); setze(x, z, 1.0, 0.07, q.w, 'gitter'); }
    for (const du of [-(q.b / 2 + 1.1), q.b / 2 + 1.1]) { const [x, z] = pos(du, 1.2); setze(x, z, 0.12, 0.12, q.w, 'schild'); }
    continue;
  }
  // Straße oder Bahn: zwei Wracks quer, ein Lkw seitlich, Gitter, Schilder, Flutlichtmast
  const seite1 = r() < 0.5 ? 1 : -1, wr = Math.floor(r() * 2);
  let n = 0;
  for (const [du, dv, gier] of [[-W * 0.22, 3.7, 0.2], [W * 0.26, 3.6, -0.25]]) { const [x, z] = pos(du, dv); if (setze(x, z, 2.2, 0.9, q.w + gier + Math.PI / 2 * 0, 'wrack' + (n++ % 2 ^ wr))) { /* gesetzt */ } }
  { const [x, z] = pos(seite1 * (W / 2 + 3.2), 3.4); setze(x, z, 3.8, 1.3, q.w + (r() - 0.5) * 0.1, 'lkw'); }
  for (const du of [-W * 0.05, W * 0.05 + 1.9]) { const [x, z] = pos(du, 1.7); setze(x, z, 1.0, 0.07, q.w, 'gitter'); }
  for (const du of [-(W / 2 + 1.4), W / 2 + 1.4]) { const [x, z] = pos(du, 1.0); setze(x, z, 0.12, 0.12, q.w, 'schild'); }
  { const [x, z] = pos(-seite1 * (W / 2 + 2.6), 1.4); setze(x, z, 0.15, 0.15, q.w, 'mast'); }
  q.n = kisten.length;
}
// ---- Ausgabe ----
const r2 = v => +v.toFixed(2);
const aus = {
  version: 1, hinweis: 'Spielfläche und Ränder (tools/raender_bauen.mjs). ring: im Uhrzeigersinn; kante[i]: Art der Kante ring[i] → ring[i+1]; sperren: Quarantänesperren; kisten: [x, z, halbe Länge, halbe Breite, Gier, Art] (Kollision und Darstellung)',
  ring: ring.map(p => [r2(p[0]), r2(p[1])]), kante, sperren: sperren.map(q => ({ x: r2(q.x), z: r2(q.z), w: +q.w.toFixed(3), l: r2(q.l), b: q.b, art: q.art, t: q.t })), kisten, teile: teileAus, posten,
};
fs.writeFileSync(AUS, JSON.stringify(aus));
const U = UMFANG(), zaehle = {}; kante.forEach((a, i) => { zaehle[a] = (zaehle[a] ?? 0) + kanteLen(i); });
console.log(JSON.stringify({ ring: ring.length, umfangM: Math.round(U), kantenM: Object.fromEntries(Object.entries(zaehle).map(([k, v]) => [k, Math.round(v)])), sperren: sperren.length, posten: posten.map(pp => `${pp.name} (${pp.x}, ${pp.z}): ${pp.soldaten.length} Wachen${pp.panzer ? ', Panzer' : ''}${pp.zelt ? ', Zelt' : ''}`), nachArt: sperren.reduce((m, q) => (m[q.art] = (m[q.art] ?? 0) + 1, m), {}), kisten: kisten.length }));

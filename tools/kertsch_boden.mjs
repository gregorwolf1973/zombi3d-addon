// 26.12.2026 Gregor: „Die Kiesstellen, kahle Grasstellen usw. können wir die auch in Kertsch machen, wie in Geretsried“ – dort ist der Boden ein feines Mosaik (Landbedeckung aus Luftbildern), in Kertsch lagen
// große einheitliche Wiesen (OpenStreetMap kennt nur grobe Flächen). Dieses Werkzeug streut nur auf Wiese: bröckelnde Betonstreifen und ausgetretene Ränder um die Häuser, Kies am Straßenrand,
// Trampelpfade (Haus–Straße, Haus–Haus), kahle Erde und Kiesstellen auf offener Fläche. Felder, hohes Gras, Wasser, Sportplatz bleiben. Fester Zufall: gleicher Aufruf → gleiches Ergebnis.
// Aufruf: node tools/kertsch_boden.mjs <boden_vorher.bin>   (Vorlage: ~/code/zombi3d-quellen/lvl3-kertsch/boden_vor_0413.bin) → zombi3d/client/welt_kertsch/boden.bin
import fs from 'node:fs'; import path from 'node:path'; import { fileURLToPath } from 'node:url';
const wurzel = path.join(path.dirname(fileURLToPath(import.meta.url)), '../zombi3d'), W = path.join(wurzel, 'client/welt_kertsch'), imp = m => import(path.join(wurzel, m));
const alt = new Uint8Array(fs.readFileSync(process.argv[2])), n = Math.round(Math.sqrt(alt.length)), neu = alt.slice();
const { ladeWelt } = await imp('server/welt.mjs'), { rahmen } = await imp('gemeinsam/karte.mjs'), { glatteLinie } = await imp('gemeinsam/bodenkarte.mjs'), welt = ladeWelt(W), gel = welt.gelaende, R = rahmen(welt.meta), Z = welt.meta.groesse / n;
const [GRAS, ASPHALT, KIES, ERDE, , BETON] = [0, 1, 2, 3, 4, 5], X = i => (i + 0.5) * Z - R.ox, Y = j => (j + 0.5) * Z - R.oz, I = x => Math.floor((x + R.ox) / Z), J = z => Math.floor((z + R.oz) / Z);
// ---- Rauschen
const h = (a, b, s) => { let q = Math.imul(a, 374761393) + Math.imul(b, 668265263) + Math.imul(s, 2147483629) | 0; q = Math.imul(q ^ (q >>> 13), 1274126177); return ((q ^ (q >>> 16)) >>> 0) / 4294967296; };
const wn = (x, y, s) => { const i = Math.floor(x), j = Math.floor(y); let u = x - i, v = y - j; u *= u * (3 - 2 * u); v *= v * (3 - 2 * v); const a = h(i, j, s), b = h(i + 1, j, s), c = h(i, j + 1, s), d = h(i + 1, j + 1, s); return (a + (b - a) * u) * (1 - v) + (c + (d - c) * u) * v; };
const fb = (x, y, m, s) => wn(x / m, y / m, s) * 0.55 + wn(x / m * 2.1 + 5, y / m * 2.1, s + 1) * 0.29 + wn(x / m * 4.3, y / m * 4.3 + 9, s + 2) * 0.16;
// ---- Abstand (m, bis 14) zu allen Zellen, für die an(k) gilt
function abstand(an) {
  const d = new Float32Array(n * n).fill(99); for (let k = 0; k < d.length; k++) if (an(k)) d[k] = 0;
  const D = Z * Math.SQRT2, zug = (k, m, w) => { if (d[m] + w < d[k]) d[k] = d[m] + w; };
  for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) { const k = j * n + i; if (i) zug(k, k - 1, Z); if (j) { zug(k, k - n, Z); if (i) zug(k, k - n - 1, D); if (i < n - 1) zug(k, k - n + 1, D); } }
  for (let j = n - 1; j >= 0; j--) for (let i = n - 1; i >= 0; i--) { const k = j * n + i; if (i < n - 1) zug(k, k + 1, Z); if (j < n - 1) { zug(k, k + n, Z); if (i < n - 1) zug(k, k + n + 1, D); if (i) zug(k, k + n - 1, D); } }
  return d;
}
// ---- Häuser: Umrisse einfärben
const ringe = JSON.parse(fs.readFileSync(path.join(W, 'haeuser_grund.json'), 'utf8')), haus = new Uint8Array(n * n), haeuser = [];
for (const r of ringe) {
  let x0 = 1e9, x1 = -1e9, z0 = 1e9, z1 = -1e9, fl = 0; r.forEach(([x, z], i) => { x0 = Math.min(x0, x); x1 = Math.max(x1, x); z0 = Math.min(z0, z); z1 = Math.max(z1, z); const q = r[(i + 1) % r.length]; fl += x * q[1] - q[0] * z; });
  const f = Math.abs(fl) / 2; haeuser.push({ x: (x0 + x1) / 2, z: (z0 + z1) / 2, r, f, w: Math.max(x1 - x0, z1 - z0) });
  for (let j = Math.max(0, J(z0)); j <= Math.min(n - 1, J(z1)); j++) for (let i = Math.max(0, I(x0)); i <= Math.min(n - 1, I(x1)); i++) { const x = X(i), z = Y(j); let drin = false; for (let a = 0, b = r.length - 1; a < r.length; b = a++) if ((r[a][1] > z) !== (r[b][1] > z) && x < (r[b][0] - r[a][0]) * (z - r[a][1]) / (r[b][1] - r[a][1]) + r[a][0]) drin = !drin; if (drin) haus[j * n + i] = f > 260 ? 2 : 1; }
}
const nass = (x, z) => gel.terrainAn(x, z) < (gel.meer ?? -99) + 0.4 || (gel.seen ?? []).some(s => x > s.kasten[0] && x < s.kasten[2] && z > s.kasten[1] && z < s.kasten[3] && gel.terrainAn(x, z) < s.y + 0.3);
const sport = (JSON.parse(fs.readFileSync(path.join(W, 'krim.json'), 'utf8')).sport ?? []).map(s => Array.isArray(s) ? { x: s[0], z: s[1] } : s).filter(s => Number.isFinite(s.x));
const frei = (x, z) => !nass(x, z) && !welt.felder?.drin(x, z, 1.5) && !welt.hochgras?.drin(x, z, 1) && !sport.some(s => Math.hypot(s.x - x, s.z - z) < 26);
const dGross = abstand(k => haus[k] === 2), dHaus = abstand(k => haus[k] > 0), dStr = abstand(k => alt[k] === ASPHALT);
// ---- Trampelpfade: vom Haus zur nächsten Straße und zu Nachbarhäusern, leicht geschwungen, nur über Wiese (bricht an Häusern ab)
const pfad = new Float32Array(n * n), hell = (x, z, breit, stark) => { for (let j = J(z - 2); j <= J(z + 2); j++) for (let i = I(x - 2); i <= I(x + 2); i++) if (i >= 0 && j >= 0 && i < n && j < n) { const d = Math.hypot(X(i) - x, Y(j) - z); if (d < breit) pfad[j * n + i] = Math.max(pfad[j * n + i], stark); } };
let pfade = 0; const zieh = (a, b, s) => {
  const L = Math.hypot(b.x - a.x, b.z - a.z), bieg = (h(Math.round(a.x), Math.round(b.z), s) - 0.5) * 0.3 * L, qx = -(b.z - a.z) / L, qz = (b.x - a.x) / L, P = []; let zu = 0;
  for (let m = 0; m <= L; m += 0.5) { const t = m / L, o = Math.sin(Math.PI * t) * bieg + (wn(m / 6, s, 71) - 0.5) * 1.6, x = a.x + (b.x - a.x) * t + qx * o, z = a.z + (b.z - a.z) * t + qz * o, k = J(z) * n + I(x); if (!(k >= 0 && k < n * n)) return; if (haus[k] && m > a.los && m < L - b.los) zu++; P.push([x, z]); }
  if (zu > 2) return; pfade++; for (const [x, z] of P) hell(x, z, 1.05 + 0.35 * wn(x / 5, z / 5, 73), 1);
};
haeuser.forEach((A, nr) => {
  if (A.f < 45 || nass(A.x, A.z)) return; const los = A.w / 2 + 2;
  let best = null; for (let w = 0; w < 48; w++) for (let m = los; m < los + 45; m += 1.5) { const x = A.x + Math.sin(w * Math.PI / 24) * m, z = A.z + Math.cos(w * Math.PI / 24) * m, k = J(z) * n + I(x); if (alt[k] === ASPHALT) { if (!best || m < best.m) best = { x, z, m, los: 0 }; break; } }
  if (best && best.m - los > 3) zieh({ x: A.x, z: A.z, los }, best, nr);
  if (A.f < 150) return;
  haeuser.map((B, k) => ({ B, k, d: Math.hypot(B.x - A.x, B.z - A.z) })).filter(q => q.k > nr && q.B.f > 90 && q.d > 18 && q.d < 95).sort((p, q) => p.d - q.d).slice(0, 2).forEach(q => zieh({ x: A.x, z: A.z, los }, { x: q.B.x, z: q.B.z, los: q.B.w / 2 + 2 }, nr + 5000));
});
// ---- Streuen
let zahl = 0; const summe = [0, 0, 0, 0, 0, 0];
for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) {
  const k = j * n + i; if (alt[k] !== GRAS || haus[k]) continue; const x = X(i), z = Y(j); if (!frei(x, z)) continue; zahl++;
  const fein = wn(x / 2.6, z / 2.6, 11), mittel = fb(x, z, 9, 21), gross = fb(x, z, 34, 31), art = fb(x, z, 15, 41), insel = fb(x, z, 6, 81); let a = GRAS;
  if (dGross[k] < 1.5 && fein > 0.3) a = BETON;                                                             // Betonstreifen am Sockel der großen Häuser, stellenweise weggebrochen
  else if (pfad[k] && fein > 0.12) a = mittel > 0.42 ? KIES : ERDE;
  else if (dHaus[k] < 7 && mittel + (1 - dHaus[k] / 7) * 0.24 > 0.6) a = art > 0.46 ? KIES : ERDE;          // ausgetreten um die Häuser
  else if (dStr[k] < 3.4 && mittel + (1 - dStr[k] / 3.4) * 0.3 > 0.62) a = KIES;                            // ausgefahrener Straßenrand
  else if (gross * 0.5 + mittel * 0.5 > 0.6 && insel < 0.6) a = art + (insel - 0.4) * 0.5 > 0.43 ? KIES : ERDE;   // kahle Stellen: heller Lehm und Kies, Erde nur stellenweise, dazwischen Grasinseln
  else if (mittel > 0.73 && fein > 0.35) a = art > 0.4 ? KIES : ERDE;                                      // kleine Flecken
  neu[k] = a; summe[a]++;
}
// große Kiesflächen: Unkraut und festgefahrene Erde, nicht auf Wegen (schmaler als 8 m) und nicht an Gleisen
const dKies = abstand(k => alt[k] !== KIES), gleis = new Uint8Array(n * n); let kraut = 0, kies = 0;
for (const st of JSON.parse(fs.readFileSync(path.join(W, 'strassen.json'), 'utf8')).strassen) if (st.t === 'rail') for (let q = 0; q + 3 < st.p.length; q += 2) { const [ax, az, bx, bz] = st.p.slice(q, q + 4), L = Math.hypot(bx - ax, bz - az) || 1; for (let m = 0; m <= L; m += 1) { const i = I(ax + (bx - ax) * m / L), j = J(az + (bz - az) * m / L); if (i >= 0 && j >= 0 && i < n && j < n) gleis[j * n + i] = 1; } }
const dGleis = abstand(k => gleis[k] === 1);
for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) {
  const k = j * n + i; if (alt[k] !== KIES) continue; kies++; if (dKies[k] < 4 || dGleis[k] < 4 || haus[k]) continue; const x = X(i), z = Y(j), mittel = fb(x, z, 11, 51), art = fb(x, z, 17, 61);
  if (mittel > 0.585) { neu[k] = art > 0.44 ? GRAS : ERDE; kraut++; }
}
fs.writeFileSync(path.join(W, 'boden.bin'), neu);
console.log(`${pfade} Pfade; von ${zahl} m² Wiese: Kies ${(summe[KIES] / zahl * 100).toFixed(1)} %, Erde ${(summe[ERDE] / zahl * 100).toFixed(1)} %, Beton ${(summe[BETON] / zahl * 100).toFixed(1)} %, bleibt Wiese ${(summe[GRAS] / zahl * 100).toFixed(1)} %; von ${kies} m² Kies bewachsen oder erdig ${(kraut / kies * 100).toFixed(1)} %`);

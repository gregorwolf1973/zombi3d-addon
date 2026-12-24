// 0.98.3 Querfeldein fahren (Gregor 6.12.): „Die Panzer sollen nicht auf der Straße bleiben, die können überall fahren, nur nicht durch Gebäude.“
// Wegsuche für Militärfahrzeuge auf einem groben Raster (GW.zelle m) über die Kollisionsdaten: gesperrt sind Häuser, Mauern, Innenwände, Kartenrand, große Bäume,
// zu steile Hänge und (frei wählbar) Kreise um stehende Fahrzeuge; frei sind Wiesen, Gärten, Felder, kleine Bäume und Büsche (die Wanne fällt sie, server/kolonne.mjs fahre),
// bei Kettenfahrzeugen auch Zäune und Hecken und weiche Autos (werden plattgewalzt). Radfahrzeuge meiden Zäune und alle Bäume. Das Ergebnis ist ein glatter Linienzug
// (Sichtlinien-Abkürzung, dann bahnVon rundet die Ecken – keine Treppen): { p, s, lang } wie server/strassennetz.mjs. Gesucht wird selten (beim Losschicken), nie je Takt.
import { FAHRKLASSE, FAHRZEUGE } from '../gemeinsam/fahrzeuge.mjs';
import { bahnVon } from './strassennetz.mjs';

export const GW = Object.freeze({ zelle: 4, rand: 0.7, baumGross: 0.9, steil: 0.62, max: 9000, rundum: 90 });   // m, m Sicherheitsrand, Stammradius ab dem ein Baum sperrt, Steigung (tan), Zellen je Suche, m Suchrand um Start/Ziel
export const KETTE = new Set(['leopard', 'marder', 'puma', 't80', 'pzh', 'haubitze', 'lynx', 'bueffel']);   // Kettenfahrzeuge: Zäune, Hecken, Büsche, kleine Bäume, weiche Autos halten sie nicht auf
const HOPT_KETTE = { ohne: -1, panzer: true, nurWeich: false, baeumeFrei: true, buescheFrei: true, fahrzeug: true, tempo: 0 };
const HOPT_RAD = { ohne: -1, panzer: false, nurWeich: false, baeumeFrei: false, buescheFrei: true, fahrzeug: true, tempo: 0 };

// Kleiner Binärhaufen (Schlüssel, Wert)
class Haufen {
  constructor() { this.a = []; }
  get n() { return this.a.length; }
  rein(k, v) { const a = this.a; let i = a.push([k, v]) - 1; const e = a[i]; while (i) { const p = (i - 1) >> 1; if (a[p][0] <= k) break; a[i] = a[p]; i = p; } a[i] = e; }
  raus() {
    const a = this.a, o = a[0], l = a.pop();
    if (a.length) { let i = 0; for (;;) { let c = 2 * i + 1; if (c >= a.length) break; if (c + 1 < a.length && a[c + 1][0] < a[c][0]) c++; if (a[c][0] >= l[0]) break; a[i] = a[c]; i = c; } a[i] = l; }
    return o[1];
  }
}

// Prüfer für eine Fahrzeugart: frei(x, z, extra) – Mitte eines Kreises mit dem Halbmaß der Wanne
export function pruefer(welt, art, scheiben = [], breiter = 0) {
  const kol = welt.kollision, gel = welt.gelaende, kette = KETTE.has(art) || FAHRKLASSE[art] === 'panzer', F = FAHRZEUGE[art] ?? { b: 3 };
  const r = F.b / 2 + GW.rand + breiter, hopt = kette ? HOPT_KETTE : HOPT_RAD;
  const frei = (x, z, rr = r) => {
    if (kol.blockiert(x, z, rr, 0, hopt) || (welt.innen?.hausAn?.(x, z) ?? -1) >= 0) return false;
    for (const q of scheiben) if (Math.hypot(q.x - x, q.z - z) < q.r + rr) return false;
    if (kette) for (const k of kol.baeumeBei(x, z, rr + 2)) if (!kol.baumWeg[k] && kol.baumR[k] >= GW.baumGross && Math.hypot(kol.baeume[k][0] - x, kol.baeume[k][1] - z) < kol.baumR[k] + rr) return false;
    const h = gel.terrainAn(x, z), st = Math.max(Math.abs(gel.terrainAn(x + 3, z) - h), Math.abs(gel.terrainAn(x, z + 3) - h)) / 3;
    return st < GW.steil;
  };
  return { frei, r, kette };
}

// Weg von a nach b ({x, z}); opt: { scheiben: [{x,z,r}] Sperrkreise, max }. Ergebnis: Bahn oder null
export function gelaendeWeg(welt, art, a, b, opt = {}) {
  const h = opt.zelle ?? GW.zelle, rundum = opt.rundum ?? GW.rundum, P = pruefer(welt, art, opt.scheiben ?? [], opt.breiter);
  const x0 = Math.min(a.x, b.x) - rundum, z0 = Math.min(a.z, b.z) - rundum, nx = Math.ceil((Math.abs(a.x - b.x) + 2 * rundum) / h) + 1, nz = Math.ceil((Math.abs(a.z - b.z) + 2 * rundum) / h) + 1;
  if (nx * nz > 400000) return null;
  const stand = new Int8Array(nx * nz), pos = (i, j) => [x0 + i * h, z0 + j * h];
  const i0 = Math.round((a.x - x0) / h), j0 = Math.round((a.z - z0) / h);
  const ok = (i, j) => {
    if (i < 0 || j < 0 || i >= nx || j >= nz) return false;
    const n = j * nx + i; if (stand[n]) return stand[n] === 1;
    const [x, z] = pos(i, j), nah = Math.hypot(x - a.x, z - a.z) < (opt.nah ?? 6);   // am Start ist es frei (dort steht das Fahrzeug selbst)
    const f = nah || P.frei(x, z); stand[n] = f ? 1 : 2; return f;
  };
  let i1 = Math.round((b.x - x0) / h), j1 = Math.round((b.z - z0) / h);
  if (!ok(i1, j1)) { let ges = false; for (let rr = 1; rr <= 4 && !ges; rr++) for (let di = -rr; di <= rr && !ges; di++) for (let dj = -rr; dj <= rr && !ges; dj++) if (Math.max(Math.abs(di), Math.abs(dj)) === rr && ok(i1 + di, j1 + dj)) { i1 += di; j1 += dj; ges = true; } if (!ges) return null; }
  const g = new Float32Array(nx * nz).fill(Infinity), vor = new Int32Array(nx * nz).fill(-1), zu = new Uint8Array(nx * nz), offen = new Haufen();
  const start = j0 * nx + i0; g[start] = 0; offen.rein(0, start);
  const hoch = (i, j) => welt.gelaende.terrainAn(x0 + i * h, z0 + j * h);
  let ziel = -1, schritte = 0; const max = opt.max ?? GW.max;
  while (offen.n) {
    const n = offen.raus(); if (zu[n]) continue; zu[n] = 1;
    const i = n % nx, j = (n - i) / nx; if (i === i1 && j === j1) { ziel = n; break; }
    if (++schritte > max) break;
    const hn = hoch(i, j);
    for (let di = -1; di <= 1; di++) for (let dj = -1; dj <= 1; dj++) {
      if (!di && !dj) continue; const ii = i + di, jj = j + dj; if (!ok(ii, jj)) continue;
      if (di && dj && (!ok(i + di, j) || !ok(i, j + dj))) continue;   // nicht um die Ecke schrammen
      const m = jj * nx + ii, st = Math.abs(hoch(ii, jj) - hn) / (h * (di && dj ? 1.4142 : 1)), c = g[n] + (di && dj ? 1.4142 : 1) * (1 + 2 * st);
      if (c < g[m]) { g[m] = c; vor[m] = n; const dx = Math.abs(ii - i1), dz = Math.abs(jj - j1); offen.rein(c + Math.max(dx, dz) + 0.4142 * Math.min(dx, dz), m); }
    }
  }
  if (ziel < 0) return null;
  const roh = []; for (let n = ziel; n >= 0; n = vor[n]) { const i = n % nx; roh.push(pos(i, (n - i) / nx)); } roh.reverse();
  roh[0] = [a.x, a.z]; if (Math.hypot(b.x - roh.at(-1)[0], b.z - roh.at(-1)[1]) < h * 5 && P.frei(b.x, b.z) && sichtFrei(P, a, roh.at(-1), [b.x, b.z])) roh.push([b.x, b.z]);   // 0.99.77 nur, wenn das Ziel selbst frei ist (vorher fuhr ein Panzer zum Spieler in die Kirche)
  // Sichtlinien-Abkürzung: möglichst lange gerade Stücke (Kreise im Abstand 2 m geprüft, am Start großzügig)
  const sicht = (p, q) => { const d = Math.hypot(q[0] - p[0], q[1] - p[1]); for (let t = 2; t < d; t += 2) { const x = p[0] + (q[0] - p[0]) * t / d, z = p[1] + (q[1] - p[1]) * t / d; if (Math.hypot(x - a.x, z - a.z) < (opt.nah ?? 6)) continue; if (!P.frei(x, z, P.r + 0.3)) return false; } return true; };
  const kurz = [roh[0]]; for (let i = 0; i < roh.length - 1;) { let j = Math.min(roh.length - 1, i + 12); while (j > i + 1 && !sicht(roh[i], roh[j])) j--; kurz.push(roh[j]); i = j; }
  // Zwischenpunkte alle ~8 m, damit das Ecken-Abrunden (bahnVon) nie weit vom geprüften Weg abweicht
  const dicht = [kurz[0]]; for (let i = 1; i < kurz.length; i++) { const p = kurz[i - 1], q = kurz[i], d = Math.hypot(q[0] - p[0], q[1] - p[1]), n = Math.max(1, Math.round(d / 8)); for (let t = 1; t <= n; t++) dicht.push([p[0] + (q[0] - p[0]) * t / n, p[1] + (q[1] - p[1]) * t / n]); }
  let bahn = bahnVon(dicht);
  const glatt = bahnVon(bahn.p), eng = (FAHRZEUGE[art]?.b ?? 3) / 2 + 0.3;   // zwei weitere Runden Ecken runden, sofern der Weg dabei frei bleibt (sonst die engere Kurve)
  let gut = true; for (let t = 0; t <= glatt.lang && gut; t += 2) { const [x, z] = bahnPunktXZ(glatt, t); if (Math.hypot(x - a.x, z - a.z) > (opt.nah ?? 6) && !P.frei(x, z, eng)) gut = false; }
  if (gut) bahn = glatt;
  bahn.quer = true; return bahn;
}

// gerades Stück p→q frei (alle 1 m, am Start a großzügig)?
function sichtFrei(P, a, p, q) {
  const d = Math.hypot(q[0] - p[0], q[1] - p[1]);
  for (let t = 1; t < d; t += 1) { const x = p[0] + (q[0] - p[0]) * t / d, z = p[1] + (q[1] - p[1]) * t / d; if (Math.hypot(x - a.x, z - a.z) >= 6 && !P.frei(x, z)) return false; }
  return true;
}
// Punkte der Bahn zwischen s0 und s1 im Abstand `schritt` (für das Zusammensetzen von Bahnen)
export function bahnStueck(bahn, s0, s1, schritt = 2) {
  const aus = [], n = Math.max(1, Math.ceil((s1 - s0) / schritt));
  for (let i = 0; i <= n; i++) { const s = Math.max(0, Math.min(bahn.lang, s0 + (s1 - s0) * i / n)); aus.push(punktBei(bahn, s)); }
  return aus;
}
const bahnPunktXZ = (b, s) => punktBei(b, s);
function punktBei(b, s) {
  const { p } = b; let lo = 0, hi = p.length - 1; if (hi < 1) return p[0];
  while (hi - lo > 1) { const m = (lo + hi) >> 1; if (b.s[m] <= s) lo = m; else hi = m; }
  const l = b.s[hi] - b.s[lo] || 1, f = Math.max(0, Math.min(1, (s - b.s[lo]) / l));
  return [p[lo][0] + (p[hi][0] - p[lo][0]) * f, p[lo][1] + (p[hi][1] - p[lo][1]) * f];
}
// Abstand eines Punkts zur Bahn zwischen s0 und s1 (m), abgetastet
export function abstandZurBahn(bahn, s0, s1, x, z, schritt = 3) {
  let d = Infinity; for (let s = Math.max(0, s0); s <= Math.min(bahn.lang, s1) + 1e-6; s += schritt) { const [px, pz] = punktBei(bahn, s); d = Math.min(d, Math.hypot(px - x, pz - z)); } return d;
}

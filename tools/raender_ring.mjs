// Ränder der Karte (0.39.0), Teil 1: Verlauf der Spielfläche. Die Grenze folgt echten Linien statt eines Quadrats: im Westen der B 11 (Lärmschutzwand zwischen Straße und
// Stadt), im Osten der Hangkante über der Isar, im Norden und Süden zieht sie durch die Wohngebiete – dort sucht eine Wegsuche (dynamische Programmierung) je Seite die
// Linie, die an Häusern, Türen, Behältern, Parkplätzen, Fahrzeugen und Straßen vorbeiläuft (Straßen werden nur gequert, nie der Länge nach belegt).
// Ausgabe: `ring` (geschlossen, im Uhrzeigersinn auf dem Bildschirm: Norden → Osten → Süden → Westen) und je Kante die Art (`kante`).
// Aufruf: ZOMBI3D_WELT=<Ordner> node tools/raender_ring.mjs [ring.json]   – reine Rechnung, ohne Netz; mit Speicherdeckel (systemd-run … MemoryMax=3G).
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const hier = path.dirname(fileURLToPath(import.meta.url));
export const WELT = process.env.ZOMBI3D_WELT ?? path.join(hier, '..', 'zombi3d', 'client', 'welt');
const json = n => JSON.parse(fs.readFileSync(path.join(WELT, n), 'utf8'));

const ABST_HAUS = 2.1, ABST_TUER = 3.2, ABST_BEH = 2.4, ABST_AUTO = 1.0, ABST_PARK = 1.6, RAND = 4;   // m Abstand der Grenze zu Hindernissen / zum Kartenrand
const FAHRBAR = new Set(['residential', 'tertiary', 'secondary', 'primary', 'service', 'unclassified', 'living_street', 'track']);

export function weltLaden() {
  const meta = json('meta.json'), st = json('strassen.json'), grund = json('haeuser_grund.json'), bh = json('behaelter.json'), inn = json('innen/index.json');
  const hb = fs.readFileSync(path.join(WELT, 'hoehe.bin')), hoehe = new Float32Array(hb.buffer.slice(hb.byteOffset, hb.byteOffset + hb.byteLength));
  return { meta, st, grund, bh, inn, hoehe };
}
export const punkte = p => { const a = []; for (let i = 0; i + 1 < p.length; i += 2) a.push([p[i], p[i + 1]]); return a; };
const dSeg = (px, pz, ax, az, bx, bz) => { const dx = bx - ax, dz = bz - az, l2 = dx * dx + dz * dz, t = l2 ? Math.max(0, Math.min(1, ((px - ax) * dx + (pz - az) * dz) / l2)) : 0; return Math.hypot(px - ax - t * dx, pz - az - t * dz); };
const imRing = (ring, x, z) => { let d = false; for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) { const [xi, zi] = ring[i], [xj, zj] = ring[j]; if ((zi > z) !== (zj > z) && x < (xj - xi) * (z - zi) / (zj - zi) + xi) d = !d; } return d; };

// Raster 1 m: 0 frei, 1 Hindernis, 2 Fahrbahn (nur quer durchqueren)
export function hindernisRaster(w) {
  const { meta, st, grund, bh, inn } = w, N = Math.round(meta.groesse), xw = meta.xw, zn = meta.zn, m = new Uint8Array(N * N);
  const zelle = (x, z) => { const i = Math.floor(x - xw), j = Math.floor(z - zn); return i < 0 || j < 0 || i >= N || j >= N ? -1 : j * N + i; };
  const kreis = (x, z, r, v) => { for (let j = Math.floor(z - r - zn); j <= Math.ceil(z + r - zn); j++) for (let i = Math.floor(x - r - xw); i <= Math.ceil(x + r - xw); i++) if (i >= 0 && j >= 0 && i < N && j < N && (xw + i + 0.5 - x) ** 2 + (zn + j + 0.5 - z) ** 2 <= r * r && (v === 1 || m[j * N + i] === 0)) m[j * N + i] = v; };
  // Fahrbahnen zuerst (Hindernisse überschreiben sie)
  for (const s of st.strassen) {
    if (!FAHRBAR.has(s.t)) continue;
    const p = punkte(s.p), r = (s.b ?? 5) / 2 + 1.2;
    for (let k = 0; k + 1 < p.length; k++) { const l = Math.hypot(p[k + 1][0] - p[k][0], p[k + 1][1] - p[k][1]), n = Math.max(1, Math.ceil(l / 1)); for (let q = 0; q <= n; q++) kreis(p[k][0] + (p[k + 1][0] - p[k][0]) * q / n, p[k][1] + (p[k + 1][1] - p[k][1]) * q / n, r, 2); }
  }
  for (const ring of grund) {
    let x0 = 1e9, x1 = -1e9, z0 = 1e9, z1 = -1e9; for (const [x, z] of ring) { x0 = Math.min(x0, x); x1 = Math.max(x1, x); z0 = Math.min(z0, z); z1 = Math.max(z1, z); }
    for (let j = Math.floor(z0 - ABST_HAUS - zn); j <= Math.ceil(z1 + ABST_HAUS - zn); j++) for (let i = Math.floor(x0 - ABST_HAUS - xw); i <= Math.ceil(x1 + ABST_HAUS - xw); i++) {
      if (i < 0 || j < 0 || i >= N || j >= N) continue; const x = xw + i + 0.5, z = zn + j + 0.5;
      let nah = imRing(ring, x, z); if (!nah) for (let a = 0, b = ring.length - 1; a < ring.length; b = a++) if (dSeg(x, z, ring[b][0], ring[b][1], ring[a][0], ring[a][1]) < ABST_HAUS) { nah = true; break; }
      if (nah) m[j * N + i] = 1;
    }
  }
  for (const b of bh.behaelter) kreis(b.x, b.z, ABST_BEH, 1);
  for (const h of inn.haeuser) if (h[2] !== null && h[2] !== undefined) kreis(h[2], h[3], ABST_TUER, 1);
  for (const a of bh.autos) kreis(a.x, a.z, 2.5 + ABST_AUTO, 1);   // nur grob (Fahrzeugmitte, größte übliche halbe Länge); die Maße prüft das Prüfwerkzeug genau
  for (const p of st.parken ?? []) { const q = punkte(p); let x0 = 1e9, x1 = -1e9, z0 = 1e9, z1 = -1e9; for (const [x, z] of q) { x0 = Math.min(x0, x); x1 = Math.max(x1, x); z0 = Math.min(z0, z); z1 = Math.max(z1, z); }
    for (let j = Math.floor(z0 - ABST_PARK - zn); j <= Math.ceil(z1 + ABST_PARK - zn); j++) for (let i = Math.floor(x0 - ABST_PARK - xw); i <= Math.ceil(x1 + ABST_PARK - xw); i++) { if (i < 0 || j < 0 || i >= N || j >= N) continue; const x = xw + i + 0.5, z = zn + j + 0.5; let nah = imRing(q, x, z); if (!nah) for (let a = 0, b = q.length - 1; a < q.length; b = a++) if (dSeg(x, z, q[b][0], q[b][1], q[a][0], q[a][1]) < ABST_PARK) { nah = true; break; } if (nah) m[j * N + i] = 1; } }
  return { m, N, xw, zn, zelle, wert: (x, z) => { const c = zelle(x, z); return c < 0 ? 1 : m[c]; } };
}

// Höhenmodell → Höhe bei (x, z) relativ zu zref (wie gemeinsam/gelaende.mjs)
export const hoeheAn = (w, x, z) => { const { meta, hoehe } = w, n = meta.nh, fx = (x - meta.xw) / meta.raster, fz = (z - meta.zn) / meta.raster, i = Math.max(0, Math.min(n - 2, Math.floor(fz))), j = Math.max(0, Math.min(n - 2, Math.floor(fx))), tx = Math.max(0, Math.min(1, fx - j)), tz = Math.max(0, Math.min(1, fz - i));
  return (hoehe[i * n + j] * (1 - tx) + hoehe[i * n + j + 1] * tx) * (1 - tz) + (hoehe[(i + 1) * n + j] * (1 - tx) + hoehe[(i + 1) * n + j + 1] * tx) * tz; };

// Linie in 1-m-Schritten: [{ x, z, nx, nz }] mit nach außen zeigender Normale (n = (dz, −dx): Verlauf im Uhrzeigersinn auf dem Bildschirm, außen liegt rechts vom Weg)
export function fein(pts, schritt = 1) {
  const aus = []; let lang = 0;
  for (let k = 0; k + 1 < pts.length; k++) {
    const [ax, az] = pts[k], [bx, bz] = pts[k + 1], l = Math.hypot(bx - ax, bz - az); if (!l) continue;
    for (let s = lang === 0 ? 0 : Math.ceil(lang / schritt) * schritt - lang; s < l; s += schritt) aus.push({ x: ax + (bx - ax) * s / l, z: az + (bz - az) * s / l });
    lang += l;
  }
  const e = pts.at(-1), v = aus.at(-1); if (!v || Math.hypot(e[0] - v.x, e[1] - v.z) > 0.01) aus.push({ x: e[0], z: e[1] });
  // Tangenten glätten (±3 m), Normale daraus
  return aus.map((p, i) => { const a = aus[Math.max(0, i - 3)], b = aus[Math.min(aus.length - 1, i + 3)], l = Math.hypot(b.x - a.x, b.z - a.z) || 1, dx = (b.x - a.x) / l, dz = (b.z - a.z) / l; return { x: p.x, z: p.z, nx: dz, nz: -dx }; });
}

// Wegsuche entlang der Basislinie: Versatz d (m, + = nach außen) je Schritt; Kosten: Abweichung, Wackeln; verboten: Hindernisse, Fahrbahnen nur mit gleichbleibendem Versatz
export function suche(R, basis, { innen = 40, aussen = 4, ende0 = 0, ende1 = 0, abw = 0.04, wack = 0.8 } = {}) {
  const S = basis.length, D = innen + aussen + 1, d0 = innen, INF = 1e9, kost = new Float32Array(S * D).fill(INF), vor = new Int8Array(S * D);
  const xe = R.xw + R.N - RAND, ze = R.zn + R.N - RAND;
  const wert = (s, di) => { const p = basis[s], d = di - d0, x = p.x + p.nx * d, z = p.z + p.nz * d; return x < R.xw + RAND || z < R.zn + RAND || x > xe || z > ze ? 1 : R.wert(x, z); };
  for (let di = 0; di < D; di++) if (Math.abs(di - d0 - ende0) < 0.5 && wert(0, di) !== 1) kost[di] = 0;
  for (let s = 1; s < S; s++) for (let di = 0; di < D; di++) {
    const w = wert(s, di); if (w === 1) continue;
    let b = INF, bv = 0;
    for (let q = -2; q <= 2; q++) {
      const dj = di + q; if (dj < 0 || dj >= D) continue; const k0 = kost[(s - 1) * D + dj]; if (k0 >= INF) continue;
      const k = k0 + abw * Math.abs(di - d0) + (q ? wack * Math.abs(q) : 0) + (w === 2 ? 0.3 + (q ? 8 * Math.abs(q) : 0) : 0);
      if (k < b) { b = k; bv = q; }
    }
    if (b < INF) { kost[s * D + di] = b; vor[s * D + di] = bv; }
  }
  let ziel = d0 + ende1; if (kost[(S - 1) * D + ziel] >= INF) { let best = INF; for (let di = 0; di < D; di++) if (kost[(S - 1) * D + di] < best) { best = kost[(S - 1) * D + di]; ziel = di; } if (best >= INF) { let m = 0; for (let q = 0; q < S; q++) { let ok = false; for (let di = 0; di < D; di++) if (kost[q * D + di] < INF) ok = true; if (ok) m = q; else break; } console.error('Suche bricht bei Schritt', m, 'von', S, 'ab bei', JSON.stringify([basis[m].x, basis[m].z])); return null; } }
  const d = new Float32Array(S); let di = ziel;
  for (let s = S - 1; s >= 0; s--) { d[s] = di - d0; if (s) di += vor[s * D + di]; }
  // Treppenstufen glätten (gleitender Mittelwert des Versatzes), nur wo die Zelle frei bleibt; Enden bleiben
  const glatt = Float32Array.from(d);
  for (let durch = 0; durch < 3; durch++) {
    const alt = Float32Array.from(glatt);
    for (let q = 1; q < S - 1; q++) {
      let sum = 0, n = 0; for (let k = Math.max(0, q - 6); k <= Math.min(S - 1, q + 6); k++) { sum += alt[k]; n++; }
      const v = sum / n, p = basis[q], x = p.x + p.nx * v, z = p.z + p.nz * v;
      if (R.wert(x, z) !== 1 && x >= R.xw + RAND && z >= R.zn + RAND && x <= xe && z <= ze && Math.abs(v - d[q]) < 2.5) glatt[q] = v;
    }
  }
  return basis.map((p, q) => [p.x + p.nx * glatt[q], p.z + p.nz * glatt[q]]);
}

// Ramer-Douglas-Peucker
export function vereinfachen(p, tol) {
  if (p.length < 3) return p;
  let best = 0, bi = 0; const [ax, az] = p[0], [bx, bz] = p.at(-1);
  for (let i = 1; i < p.length - 1; i++) { const d = dSeg(p[i][0], p[i][1], ax, az, bx, bz); if (d > best) { best = d; bi = i; } }
  if (best <= tol) return [p[0], p.at(-1)];
  return [...vereinfachen(p.slice(0, bi + 1), tol).slice(0, -1), ...vereinfachen(p.slice(bi), tol)];
}
export { dSeg, imRing };

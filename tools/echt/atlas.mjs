// Neue Texturlage für ein vereinfachtes Netz und Umbacken der Textur vom Ausgangsnetz (soldatin_vorab.mjs, Nr. 12: das Quellnetz hat 768 UV-Inseln, deren Nähte
// die Vereinfachung bei rund 26 000 Dreiecken festhalten – darum wird ohne Rücksicht auf die Nähte vereinfacht und die Textur neu aufgenommen).
// TriGrid und unwrapByProjection: Grundgerüst von DeepSeek (deepseek-v4-pro, 28.11.2026) nach Vorgabe, hier geprüft und berichtigt (Abbruchbedingung der Schalensuche,
// Eckenversatz je Insel); backen() eigene Arbeit.
import { closestPointOnTriangle } from './gewichte.mjs';

// Gleichmäßiges Gitter über Dreiecke (CSR-Ablage) für die Suche nach dem nächsten Dreieck
export class TriGrid {
  constructor(pos, idx, cellSize) {
    this.pos = pos; this.idx = idx; this.cs = cellSize; const nT = idx.length / 3, mn = [Infinity, Infinity, Infinity], mx = [-Infinity, -Infinity, -Infinity];
    for (let i = 0; i < pos.length; i += 3) for (let k = 0; k < 3; k++) { if (pos[i + k] < mn[k]) mn[k] = pos[i + k]; if (pos[i + k] > mx[k]) mx[k] = pos[i + k]; }
    this.min = mn; const n = this.n = [0, 1, 2].map(k => Math.max(1, Math.ceil((mx[k] - mn[k]) / cellSize))), zellen = n[0] * n[1] * n[2];
    const bereich = new Int32Array(nT * 6), zelle = (v, k) => Math.max(0, Math.min(n[k] - 1, Math.floor((v - mn[k]) / cellSize)));
    for (let t = 0; t < nT; t++) { const a = idx[t * 3] * 3, b = idx[t * 3 + 1] * 3, c = idx[t * 3 + 2] * 3; for (let k = 0; k < 3; k++) { bereich[t * 6 + k] = zelle(Math.min(pos[a + k], pos[b + k], pos[c + k]), k); bereich[t * 6 + 3 + k] = zelle(Math.max(pos[a + k], pos[b + k], pos[c + k]), k); } }
    const jede = (t, f) => { for (let z = bereich[t * 6 + 2]; z <= bereich[t * 6 + 5]; z++) for (let y = bereich[t * 6 + 1]; y <= bereich[t * 6 + 4]; y++) for (let x = bereich[t * 6]; x <= bereich[t * 6 + 3]; x++) f((z * n[1] + y) * n[0] + x); };
    const start = new Int32Array(zellen + 1); for (let t = 0; t < nT; t++) jede(t, c => { start[c + 1]++; }); for (let i = 0; i < zellen; i++) start[i + 1] += start[i];
    const fuell = Int32Array.from(start.subarray(0, zellen)), tris = new Int32Array(start[zellen]); for (let t = 0; t < nT; t++) jede(t, c => { tris[fuell[c]++] = t; });
    this.start = start; this.tris = tris; this.stempel = new Uint32Array(nT); this.zaehler = 0;
  }
  // Nächstes Dreieck zu p: { tri, bary, dist2 } oder null (weiter weg als maxDist). Schalen um die Zelle von p; nach Schale r ist alles bis r · Zellgröße sicher erfasst.
  closest(p, maxDist = Infinity) {
    const { cs, n, min, pos, idx, start, tris, stempel } = this, c = [0, 1, 2].map(k => Math.floor((p[k] - min[k]) / cs)), q = ++this.zaehler;
    let bd = Infinity, bt = -1, bb = null; const A = [0, 0, 0], B = [0, 0, 0], C = [0, 0, 0];
    const rMax = Math.min(Math.ceil(maxDist / cs) + 1, Math.max(...n) + Math.max(0, ...c.map((v, k) => Math.max(-v, v - n[k] + 1))) + 1);
    for (let r = 0; r <= rMax; r++) {
      for (let dz = -r; dz <= r; dz++) { const gz = c[2] + dz; if (gz < 0 || gz >= n[2]) continue;
        for (let dy = -r; dy <= r; dy++) { const gy = c[1] + dy; if (gy < 0 || gy >= n[1]) continue; const innen = Math.abs(dz) !== r && Math.abs(dy) !== r;
          for (let dx = -r; dx <= r; dx += innen ? Math.max(1, 2 * r) : 1) { const gx = c[0] + dx; if (gx < 0 || gx >= n[0]) continue;
            const ci = (gz * n[1] + gy) * n[0] + gx;
            for (let i = start[ci]; i < start[ci + 1]; i++) { const t = tris[i]; if (stempel[t] === q) continue; stempel[t] = q;
              const a = idx[t * 3] * 3, b = idx[t * 3 + 1] * 3, e = idx[t * 3 + 2] * 3; A[0] = pos[a]; A[1] = pos[a + 1]; A[2] = pos[a + 2]; B[0] = pos[b]; B[1] = pos[b + 1]; B[2] = pos[b + 2]; C[0] = pos[e]; C[1] = pos[e + 1]; C[2] = pos[e + 2];
              const res = closestPointOnTriangle(p, A, B, C); if (res.dist2 < bd) { bd = res.dist2; bt = t; bb = res.bary; } } } } }
      if (bt >= 0 && bd <= (r * cs) * (r * cs)) break;
    }
    return bt < 0 || bd > maxDist * maxDist ? null : { tri: bt, bary: bb, dist2: bd };
  }
}

// Neue UV-Lage durch achsparallele Projektion: Dreiecke nach der Hauptachse ihrer Normale (6 Klassen), zusammenhängende Flächen gleicher Klasse = Insel, Kleinstinseln zum Nachbarn,
// Inseln mit einem Regalpacker in texSize × texSize (größter Maßstab per Bisektion). weight je Dreieck = gewünschte Texeldichte (Fläche). Ecken werden je Insel verdoppelt (src = Ursprungsecke).
export function unwrapByProjection({ pos, idx, weight = null, texSize = 1024, padding = 3, minChartTris = 6 }) {
  const N = pos.length / 3, nT = idx.length / 3, kl = new Int8Array(nT), tn = new Float32Array(nT * 3), fl = new Float32Array(nT), leer = new Uint8Array(nT);
  for (let t = 0; t < nT; t++) {
    const a = idx[t * 3] * 3, b = idx[t * 3 + 1] * 3, c = idx[t * 3 + 2] * 3, ux = pos[b] - pos[a], uy = pos[b + 1] - pos[a + 1], uz = pos[b + 2] - pos[a + 2], vx = pos[c] - pos[a], vy = pos[c + 1] - pos[a + 1], vz = pos[c + 2] - pos[a + 2];
    const nx = uy * vz - uz * vy, ny = uz * vx - ux * vz, nz = ux * vy - uy * vx, l = Math.hypot(nx, ny, nz); fl[t] = l / 2;
    if (l < 1e-12) { leer[t] = 1; continue; }
    tn[t * 3] = nx / l; tn[t * 3 + 1] = ny / l; tn[t * 3 + 2] = nz / l; const ax = Math.abs(nx), ay = Math.abs(ny), az = Math.abs(nz);
    kl[t] = ax >= ay && ax >= az ? (nx >= 0 ? 0 : 1) : ay >= az ? (ny >= 0 ? 2 : 3) : (nz >= 0 ? 4 : 5);
  }
  const kante = new Map(), schl = (v0, v1) => v0 < v1 ? v0 * N + v1 : v1 * N + v0;
  for (let t = 0; t < nT; t++) for (let e = 0; e < 3; e++) { const k = schl(idx[t * 3 + e], idx[t * 3 + (e + 1) % 3]); let a = kante.get(k); if (!a) kante.set(k, a = []); a.push(t); }
  const nachbarn = (t, f) => { for (let e = 0; e < 3; e++) for (const nt of kante.get(schl(idx[t * 3 + e], idx[t * 3 + (e + 1) % 3])) ?? []) if (nt !== t) f(nt); };
  for (let lauf = 0; lauf < 3; lauf++) for (let t = 0; t < nT; t++) if (leer[t]) nachbarn(t, nt => { if (leer[t] && !leer[nt]) { kl[t] = kl[nt]; tn.set(tn.subarray(nt * 3, nt * 3 + 3), t * 3); leer[t] = 0; } });
  // Inseln
  const insel = new Int32Array(nT).fill(-1), listen = [], stapel = [];
  for (let t = 0; t < nT; t++) { if (insel[t] >= 0) continue; const id = listen.length, tris = []; insel[t] = id; stapel.push(t);
    while (stapel.length) { const c = stapel.pop(); tris.push(c); nachbarn(c, nt => { if (insel[nt] < 0 && kl[nt] === kl[t]) { insel[nt] = id; stapel.push(nt); } }); } listen.push(tris); }
  const iKl = listen.map(l => kl[l[0]]);
  for (let lauf = 0; lauf < 4; lauf++) { let etwas = false;
    for (let c = 0; c < listen.length; c++) { const L = listen[c]; if (!L.length || L.length >= minChartTris) continue;
      const zahl = new Map(); for (const t of L) nachbarn(t, nt => { const nc = insel[nt]; if (nc !== c) zahl.set(nc, (zahl.get(nc) ?? 0) + 1); });
      const kand = [...zahl].sort((a, b) => b[1] - a[1]).map(e => e[0]).find(nc => { const achse = iKl[nc] >> 1, vz = iKl[nc] & 1 ? -1 : 1; return L.every(t => tn[t * 3 + achse] * vz >= 0.15); });
      if (kand === undefined) continue; for (const t of L) insel[t] = kand; listen[kand].push(...L); listen[c] = []; etwas = true; }
    if (!etwas) break; }
  const inseln = listen.map((l, i) => ({ tris: l, kl: iKl[i] })).filter(c => c.tris.length);
  // Projektion
  for (const c of inseln) {
    const achse = c.kl >> 1, vz = c.kl & 1 ? -1 : 1, ecken = [...new Set(c.tris.flatMap(t => [idx[t * 3], idx[t * 3 + 1], idx[t * 3 + 2]]))];
    c.ecken = ecken; c.platz = new Map(ecken.map((v, i) => [v, i])); c.uv = new Float32Array(ecken.length * 2); c.min = [Infinity, Infinity]; c.max = [-Infinity, -Infinity];
    ecken.forEach((v, i) => { const x = pos[v * 3], y = pos[v * 3 + 1], z = pos[v * 3 + 2], u = (achse === 0 ? z : x) * vz, w = achse === 1 ? z : y; c.uv[i * 2] = u; c.uv[i * 2 + 1] = w;
      c.min[0] = Math.min(c.min[0], u); c.min[1] = Math.min(c.min[1], w); c.max[0] = Math.max(c.max[0], u); c.max[1] = Math.max(c.max[1], w); });
    let fs = 0, ws = 0; for (const t of c.tris) { fs += fl[t]; ws += fl[t] * (weight ? weight[t] : 1); } c.dichte = Math.sqrt(fs > 0 ? ws / fs : 1);
  }
  // Packen
  const packe = S => { const r = inseln.map(c => ({ c, w: (c.max[0] - c.min[0]) * c.dichte * S + padding * 2, h: (c.max[1] - c.min[1]) * c.dichte * S + padding * 2 })).sort((a, b) => b.h - a.h || b.w - a.w);
    let x = 0, y = 0, zeile = 0; const lage = new Map();
    for (const e of r) { if (e.w > texSize || e.h > texSize) return null; if (x + e.w > texSize) { x = 0; y += zeile; zeile = 0; } if (y + e.h > texSize) return null; lage.set(e.c, [x, y]); x += e.w; zeile = Math.max(zeile, e.h); }
    return lage; };
  let lo = 1, hi = 1e5, S = 1, lage = packe(1);
  for (let i = 0; i < 36; i++) { const m = (lo + hi) / 2, l = packe(m); if (l) { lo = m; S = m; lage = l; } else hi = m; }
  if (!lage) throw new Error('Inseln passen nicht');
  // Ausgabe
  const P = [], U = [], src = [], I = new Uint32Array(nT * 3), inselVon = new Uint32Array(nT);
  inseln.forEach((c, ci) => { c.versatz = P.length / 3; const [ox, oy] = lage.get(c);
    c.ecken.forEach((v, i) => { P.push(pos[v * 3], pos[v * 3 + 1], pos[v * 3 + 2]); U.push(((c.uv[i * 2] - c.min[0]) * c.dichte * S + ox + padding) / texSize, ((c.uv[i * 2 + 1] - c.min[1]) * c.dichte * S + oy + padding) / texSize); src.push(v); });
    for (const t of c.tris) { inselVon[t] = ci; for (let e = 0; e < 3; e++) I[t * 3 + e] = c.versatz + c.platz.get(idx[t * 3 + e]); } });
  return { pos: Float32Array.from(P), uv: Float32Array.from(U), idx: I, src: Uint32Array.from(src), chartOfTri: inselVon, chartCount: inseln.length, texelsPerUnit: S };
}

// Textur umbacken: je Texel des neuen Bildes (Netz lo mit neuer UV-Lage) die 3D-Lage bestimmen, das nächste Dreieck des Ausgangsnetzes suchen und dessen Textur (bilinear) übernehmen.
// hi: { pos, uv, idx, pixels (RGB oder RGBA), width, height, kanaele }; Rückgabe RGBA (size × size); leere Texel werden vom Rand der Inseln aus aufgefüllt (Auslaufen, `auslauf` Schritte).
export function backen({ lo, hi, size, zelle = 0.012, maxDist = 0.12, auslauf = 8 }) {
  const gitter = new TriGrid(hi.pos, hi.idx, zelle), aus = new Uint8Array(size * size * 4), belegt = new Uint8Array(size * size), k = hi.kanaele ?? 4, p = [0, 0, 0]; let fehlt = 0;
  const lies = (u, v, o) => { u = (u - Math.floor(u)) * hi.width - 0.5; v = (v - Math.floor(v)) * hi.height - 0.5; const x0 = Math.max(0, Math.floor(u)), y0 = Math.max(0, Math.floor(v)), x1 = Math.min(hi.width - 1, x0 + 1), y1 = Math.min(hi.height - 1, y0 + 1), fx = Math.min(1, Math.max(0, u - x0)), fy = Math.min(1, Math.max(0, v - y0));
    for (let c = 0; c < 3; c++) aus[o + c] = Math.round((hi.pixels[(y0 * hi.width + x0) * k + c] * (1 - fx) + hi.pixels[(y0 * hi.width + x1) * k + c] * fx) * (1 - fy) + (hi.pixels[(y1 * hi.width + x0) * k + c] * (1 - fx) + hi.pixels[(y1 * hi.width + x1) * k + c] * fx) * fy); aus[o + 3] = 255; };
  const { pos, uv, idx } = lo, rand = 1.0;
  for (let t = 0; t < idx.length; t += 3) {
    const i0 = idx[t], i1 = idx[t + 1], i2 = idx[t + 2], x0 = uv[i0 * 2] * size, y0 = uv[i0 * 2 + 1] * size, x1 = uv[i1 * 2] * size, y1 = uv[i1 * 2 + 1] * size, x2 = uv[i2 * 2] * size, y2 = uv[i2 * 2 + 1] * size;
    const f = (x1 - x0) * (y2 - y0) - (x2 - x0) * (y1 - y0); if (Math.abs(f) < 1e-9) continue;
    const l0 = Math.hypot(x2 - x1, y2 - y1), l1 = Math.hypot(x0 - x2, y0 - y2), l2 = Math.hypot(x1 - x0, y1 - y0), h = Math.abs(f);
    const ax = Math.max(0, Math.floor(Math.min(x0, x1, x2) - rand)), bx = Math.min(size - 1, Math.ceil(Math.max(x0, x1, x2) + rand)), ay = Math.max(0, Math.floor(Math.min(y0, y1, y2) - rand)), by = Math.min(size - 1, Math.ceil(Math.max(y0, y1, y2) + rand));
    for (let py = ay; py <= by; py++) for (let px = ax; px <= bx; px++) {
      const cx = px + 0.5, cy = py + 0.5; let w0 = ((x1 - cx) * (y2 - cy) - (x2 - cx) * (y1 - cy)) / f, w1 = ((x2 - cx) * (y0 - cy) - (x0 - cx) * (y2 - cy)) / f, w2 = 1 - w0 - w1;
      const innen = w0 >= 0 && w1 >= 0 && w2 >= 0, pi = py * size + px;
      if (!innen && (belegt[pi] || w0 * h < -rand * l0 || w1 * h < -rand * l1 || w2 * h < -rand * l2)) continue;   // Randtexel nur, wenn noch frei; Texel im Dreieck gewinnen immer
      if (belegt[pi] === 2) continue;
      for (let c = 0; c < 3; c++) p[c] = w0 * pos[i0 * 3 + c] + w1 * pos[i1 * 3 + c] + w2 * pos[i2 * 3 + c];   // am Rand leicht über das Dreieck hinaus (lineare Fortsetzung)
      const r = gitter.closest(p, maxDist); if (!r) { fehlt++; continue; }
      const a = hi.idx[r.tri * 3], b = hi.idx[r.tri * 3 + 1], c = hi.idx[r.tri * 3 + 2];
      lies(r.bary[0] * hi.uv[a * 2] + r.bary[1] * hi.uv[b * 2] + r.bary[2] * hi.uv[c * 2], r.bary[0] * hi.uv[a * 2 + 1] + r.bary[1] * hi.uv[b * 2 + 1] + r.bary[2] * hi.uv[c * 2 + 1], pi * 4); belegt[pi] = innen ? 2 : 1;
    }
  }
  // Auslaufen: leere Texel bekommen den Mittelwert belegter Nachbarn (verhindert dunkle Nähte beim Verkleinern)
  let rand0 = belegt;
  for (let s = 0; s < auslauf; s++) { const neu = Uint8Array.from(rand0);
    for (let y = 0; y < size; y++) for (let x = 0; x < size; x++) { const pi = y * size + x; if (rand0[pi]) continue; let r = 0, g = 0, b = 0, n = 0;
      for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) { const xx = x + dx, yy = y + dy; if (xx < 0 || yy < 0 || xx >= size || yy >= size || !rand0[yy * size + xx]) continue; const o = (yy * size + xx) * 4; r += aus[o]; g += aus[o + 1]; b += aus[o + 2]; n++; }
      if (n) { aus.set([r / n, g / n, b / n, 255], pi * 4); neu[pi] = 1; } }
    rand0 = neu; }
  for (let i = 0; i < size * size; i++) if (!rand0[i]) aus.set([70, 70, 60, 255], i * 4);
  return { pixels: aus, fehlt };
}

// 23.12.2026 Eckenschatten für Modelle aus STL-Dateien (tools/pzh_stl.mjs): je Ecke wird mit Strahlen gemessen, wie viel Himmel sie sieht. Fugen, Lüftungsgitter und Stellen unter
// Überständen werden so dunkel, auch ohne Normalmap. Große Flächen vorher teilen (feiner), sonst zieht sich der Schatten einer Ecke über das ganze Blech.
export function feiner(m, L) {
  let pos = Array.from(m.pos), idx = Array.from(m.idx);
  for (let runde = 0; runde < 8; runde++) {
    const mitte = new Map(), aus = []; let geteilt = 0;
    const lang = (a, b) => (pos[a * 3] - pos[b * 3]) ** 2 + (pos[a * 3 + 1] - pos[b * 3 + 1]) ** 2 + (pos[a * 3 + 2] - pos[b * 3 + 2]) ** 2 > L * L;
    const mi = (a, b) => { const k = a < b ? a + '_' + b : b + '_' + a; let j = mitte.get(k); if (j === undefined) { j = pos.length / 3; mitte.set(k, j); for (let q = 0; q < 3; q++) pos.push((pos[a * 3 + q] + pos[b * 3 + q]) / 2); } return j; };
    for (let t = 0; t < idx.length; t += 3) {   // jede zu lange Kante wird in beiden Nachbardreiecken gleich geteilt: keine Risse
      const [a, b, c] = [idx[t], idx[t + 1], idx[t + 2]], e = [lang(a, b), lang(b, c), lang(c, a)], n = e.filter(Boolean).length; if (!n) { aus.push(a, b, c); continue; } geteilt++;
      if (n === 3) { const x = mi(a, b), y = mi(b, c), z = mi(c, a); aus.push(a, x, z, x, b, y, z, y, c, x, y, z); continue; }
      let [p, q, s] = [a, b, c]; if (n === 1) { if (e[1]) [p, q, s] = [b, c, a]; else if (e[2]) [p, q, s] = [c, a, b]; const x = mi(p, q); aus.push(p, x, s, x, q, s); continue; }
      if (!e[0]) [p, q, s] = [b, c, a]; else if (!e[1]) [p, q, s] = [c, a, b]; const x = mi(p, q), y = mi(q, s); aus.push(x, q, y, p, x, y, p, y, s);   // Kanten p–q und q–s geteilt
    }
    idx = aus; if (!geteilt) break;
  }
  return { pos: new Float32Array(pos), idx: Uint32Array.from(idx) };
}
function baum(teile) {
  const D = []; for (const m of teile) for (let t = 0; t < m.idx.length; t++) for (let k = 0; k < 3; k++) D.push(m.pos[m.idx[t] * 3 + k]);
  const n = D.length / 9, T = new Float64Array(D), id = Uint32Array.from({ length: n }, (_, i) => i), mi = new Float64Array(n * 3); for (let i = 0; i < n; i++) for (let k = 0; k < 3; k++) mi[i * 3 + k] = (T[i * 9 + k] + T[i * 9 + 3 + k] + T[i * 9 + 6 + k]) / 3;
  const kn = []; const bau = (a, z) => { const b = [1e9, 1e9, 1e9, -1e9, -1e9, -1e9]; for (let i = a; i < z; i++) for (let e = 0; e < 9; e++) { const v = T[id[i] * 9 + e], k = e % 3; if (v < b[k]) b[k] = v; if (v > b[k + 3]) b[k + 3] = v; }
    const nr = kn.length; kn.push({ b, a, z, l: -1, r: -1 }); if (z - a > 4) { const g = [0, 1, 2].map(k => b[k + 3] - b[k]), k = g.indexOf(Math.max(...g)), teil = id.subarray(a, z); teil.sort((p, q) => mi[p * 3 + k] - mi[q * 3 + k]); const m = (a + z) >> 1; kn[nr].l = bau(a, m); kn[nr].r = bau(m, z); } return nr; };
  bau(0, n); return { T, id, kn };
}
// kürzeste Entfernung entlang des Strahls (bis weit), sonst weit
function strahl(B, ox, oy, oz, dx, dy, dz, weit) {
  const st = [0], ix = 1 / dx, iy = 1 / dy, iz = 1 / dz; let nah = weit;
  while (st.length) {
    const k = B.kn[st.pop()], b = k.b; let a = 0, z = nah;
    for (const [o, i, p, q] of [[ox, ix, b[0], b[3]], [oy, iy, b[1], b[4]], [oz, iz, b[2], b[5]]]) { let u = (p - o) * i, v = (q - o) * i; if (u > v) { const w = u; u = v; v = w; } if (u > a) a = u; if (v < z) z = v; } if (a > z) continue;
    if (k.l >= 0) { st.push(k.l, k.r); continue; }
    for (let i = k.a; i < k.z; i++) { const t = B.id[i] * 9, T = B.T, e1x = T[t + 3] - T[t], e1y = T[t + 4] - T[t + 1], e1z = T[t + 5] - T[t + 2], e2x = T[t + 6] - T[t], e2y = T[t + 7] - T[t + 1], e2z = T[t + 8] - T[t + 2], px = dy * e2z - dz * e2y, py = dz * e2x - dx * e2z, pz = dx * e2y - dy * e2x, det = e1x * px + e1y * py + e1z * pz; if (Math.abs(det) < 1e-12) continue;
      const f = 1 / det, sx = ox - T[t], sy = oy - T[t + 1], sz = oz - T[t + 2], u = (sx * px + sy * py + sz * pz) * f; if (u < 0 || u > 1) continue; const qx = sy * e1z - sz * e1y, qy = sz * e1x - sx * e1z, qz = sx * e1y - sy * e1x, v = (dx * qx + dy * qy + dz * qz) * f; if (v < 0 || u + v > 1) continue; const w = (e2x * qx + e2y * qy + e2z * qz) * f; if (w > 1e-4 && w < nah) nah = w; }
  }
  return nah;
}
// P, N: Ecken ohne Index; teile: verdeckende Netze → Uint8 RGB je Ecke (255 = frei)
export function schatten(P, N, teile, { strahlen = 28, weit = 0.7, staerke = 0.8 } = {}) {
  const B = baum(teile), n = P.length / 3, C = new Uint8Array(n * 3), merk = new Map(), R = [];
  for (let i = 0; i < strahlen; i++) { const u = (i + 0.5) / strahlen, w = i * 2.399963, r = Math.sqrt(u); R.push([r * Math.cos(w), r * Math.sin(w), Math.sqrt(1 - u)]); }   // kosinusgewichtet
  for (let i = 0; i < n; i++) {
    const key = [0, 1, 2].map(k => Math.round(P[i * 3 + k] * 2000)).join() + '|' + [0, 1, 2].map(k => Math.round(N[i * 3 + k] * 20)).join(); let c = merk.get(key);
    if (c === undefined) {
      const nx = N[i * 3], ny = N[i * 3 + 1], nz = N[i * 3 + 2], h = Math.abs(ny) < 0.9 ? [0, 1, 0] : [1, 0, 0]; let tx = h[1] * nz - h[2] * ny, ty = h[2] * nx - h[0] * nz, tz = h[0] * ny - h[1] * nx; const l = Math.hypot(tx, ty, tz) || 1; tx /= l; ty /= l; tz /= l; const bx = ny * tz - nz * ty, by = nz * tx - nx * tz, bz = nx * ty - ny * tx; let s = 0;
      for (const [a, b, q] of R) { const t = strahl(B, P[i * 3] + nx * 0.004, P[i * 3 + 1] + ny * 0.004, P[i * 3 + 2] + nz * 0.004, a * tx + b * bx + q * nx + 1e-9, a * ty + b * by + q * ny + 1e-9, a * tz + b * bz + q * nz + 1e-9, weit); s += Math.min(1, t / weit) ** 0.6; }
      merk.set(key, c = Math.round(255 * (1 - staerke * (1 - s / strahlen))));
    }
    C[i * 3] = C[i * 3 + 1] = C[i * 3 + 2] = c;
  }
  return C;
}

// Backt Umgebungsverdunkelung (Ambient Occlusion) in die Eckpunktfarben COLOR_0 aller Primitive eines Dokuments: Ritzen, Innenkanten und verdeckte Flächen
// werden dunkler, ohne Kosten im Spiel (die Farbe multipliziert sich mit der Grundfarbe). Erwartet flache Netze an der Szenenwurzel (siehe waffe_flach.mjs).
// weite = Strahllänge in Modelleinheiten, staerke 0..1, strahlen je Eckpunkt.
export function aoBacken(doc, { weite = 0.06, staerke = 0.8, strahlen = 64, minimum = 0.3 } = {}) {
  const root = doc.getRoot(), prims = root.listMeshes().flatMap(m => m.listPrimitives()).filter(p => p.getAttribute('POSITION'));
  // alle Dreiecke sammeln
  const T = [];
  for (const p of prims) {
    const pos = p.getAttribute('POSITION'), ix = p.getIndices(), n = ix ? ix.getCount() : pos.getCount(), a = [0, 0, 0];
    for (let i = 0; i + 2 < n; i += 3) for (let k = 0; k < 3; k++) { pos.getElement(ix ? ix.getScalar(i + k) : i + k, a); T.push(a[0], a[1], a[2]); }
  }
  const tri = new Float32Array(T), nt = tri.length / 9, bvh = baueBvh(tri, nt);
  const dir = [0, 0, 0], o = [0, 0, 0];
  for (const p of prims) {
    const pos = p.getAttribute('POSITION'), cnt = pos.getCount(), N = eckNormalen(p), farbe = new Float32Array(cnt * 4), a = [0, 0, 0];
    for (let v = 0; v < cnt; v++) {
      pos.getElement(v, a); const nx = N[v * 3], ny = N[v * 3 + 1], nz = N[v * 3 + 2];
      // Tangentenbasis
      const hx = Math.abs(nx) < 0.9 ? 1 : 0, hy = hx ? 0 : 1;
      let tx = hy * nz - 0 * ny, ty = 0 * nx - hx * nz, tz = hx * ny - hy * nx; const tl = Math.hypot(tx, ty, tz) || 1; tx /= tl; ty /= tl; tz /= tl;
      const bx = ny * tz - nz * ty, by = nz * tx - nx * tz, bz = nx * ty - ny * tx;
      o[0] = a[0] + nx * weite * 0.02; o[1] = a[1] + ny * weite * 0.02; o[2] = a[2] + nz * weite * 0.02;
      let frei = 0, summe = 0;
      for (let s = 0; s < strahlen; s++) {
        // kosinusgewichtete Halbkugel, Fibonacci-Verteilung (gleichmäßig, ohne Rauschen)
        const u = (s + 0.5) / strahlen, r = Math.sqrt(u), phi = s * 2.399963229728653, x = r * Math.cos(phi), y = r * Math.sin(phi), z = Math.sqrt(1 - u);
        dir[0] = tx * x + bx * y + nx * z; dir[1] = ty * x + by * y + ny * z; dir[2] = tz * x + bz * y + nz * z;
        const t = trifft(bvh, tri, o, dir, weite);
        summe += 1; frei += t < 0 ? 1 : Math.min(1, t / weite) ** 0.5;   // nahe Treffer verdunkeln stärker
      }
      const ao = Math.max(minimum, 1 - staerke * (1 - frei / summe));
      farbe.set([ao, ao, ao, 1], v * 4);
    }
    p.setAttribute('COLOR_0', doc.createAccessor().setType('VEC4').setArray(farbe).setBuffer(root.listBuffers()[0]));
  }
  return nt;
}

// Eckpunktnormalen: vorhandene NORMAL oder aus den Flächen gemittelt
function eckNormalen(p) {
  const pos = p.getAttribute('POSITION'), cnt = pos.getCount(), nor = p.getAttribute('NORMAL'), N = new Float32Array(cnt * 3), a = [0, 0, 0];
  if (nor) { for (let v = 0; v < cnt; v++) { nor.getElement(v, a); const l = Math.hypot(a[0], a[1], a[2]) || 1; N.set([a[0] / l, a[1] / l, a[2] / l], v * 3); } return N; }
  const ix = p.getIndices(), n = ix ? ix.getCount() : cnt, A = [0, 0, 0], B = [0, 0, 0], C = [0, 0, 0];
  for (let i = 0; i + 2 < n; i += 3) {
    const i0 = ix ? ix.getScalar(i) : i, i1 = ix ? ix.getScalar(i + 1) : i + 1, i2 = ix ? ix.getScalar(i + 2) : i + 2;
    pos.getElement(i0, A); pos.getElement(i1, B); pos.getElement(i2, C);
    const ux = B[0] - A[0], uy = B[1] - A[1], uz = B[2] - A[2], wx = C[0] - A[0], wy = C[1] - A[1], wz = C[2] - A[2];
    const fx = uy * wz - uz * wy, fy = uz * wx - ux * wz, fz = ux * wy - uy * wx;
    for (const k of [i0, i1, i2]) { N[k * 3] += fx; N[k * 3 + 1] += fy; N[k * 3 + 2] += fz; }
  }
  for (let v = 0; v < cnt; v++) { const l = Math.hypot(N[v * 3], N[v * 3 + 1], N[v * 3 + 2]) || 1; N[v * 3] /= l; N[v * 3 + 1] /= l; N[v * 3 + 2] /= l; }
  return N;
}

// einfache BVH (Mittelwert-Teilung entlang der längsten Achse, Blätter ≤ 6 Dreiecke)
function baueBvh(tri, nt) {
  const ids = new Uint32Array(nt).map((_, i) => i), mitte = new Float32Array(nt * 3);
  for (let i = 0; i < nt; i++) for (let k = 0; k < 3; k++) mitte[i * 3 + k] = (tri[i * 9 + k] + tri[i * 9 + 3 + k] + tri[i * 9 + 6 + k]) / 3;
  const knoten = [];
  const bau = (von, bis) => {
    const mn = [Infinity, Infinity, Infinity], mx = [-Infinity, -Infinity, -Infinity];
    for (let i = von; i < bis; i++) for (let e = 0; e < 3; e++) for (let k = 0; k < 3; k++) { const w = tri[ids[i] * 9 + e * 3 + k]; if (w < mn[k]) mn[k] = w; if (w > mx[k]) mx[k] = w; }
    const k = { mn, mx, von, bis, l: null, r: null }; knoten.push(k);
    if (bis - von <= 6) return k;
    const ach = [0, 1, 2].reduce((b, a) => (mx[a] - mn[a] > mx[b] - mn[b] ? a : b), 0);
    const teil = ids.subarray(von, bis); teil.sort((x, y) => mitte[x * 3 + ach] - mitte[y * 3 + ach]);
    const m = (von + bis) >> 1; k.l = bau(von, m); k.r = bau(m, bis); return k;
  };
  return { wurzel: bau(0, nt), ids };
}

function trifft(bvh, tri, o, d, maxT) {
  const inv = [1 / d[0], 1 / d[1], 1 / d[2]]; let best = -1, grenze = maxT;
  const stapel = [bvh.wurzel];
  while (stapel.length) {
    const k = stapel.pop();
    let t0 = 0, t1 = grenze;
    for (let a = 0; a < 3; a++) {
      let ta = (k.mn[a] - o[a]) * inv[a], tb = (k.mx[a] - o[a]) * inv[a]; if (ta > tb) { const x = ta; ta = tb; tb = x; }
      if (ta > t0) t0 = ta; if (tb < t1) t1 = tb; if (t0 > t1) break;
    }
    if (t0 > t1) continue;
    if (k.l) { stapel.push(k.l, k.r); continue; }
    for (let i = k.von; i < k.bis; i++) {
      const b = bvh.ids[i] * 9;
      const e1x = tri[b + 3] - tri[b], e1y = tri[b + 4] - tri[b + 1], e1z = tri[b + 5] - tri[b + 2], e2x = tri[b + 6] - tri[b], e2y = tri[b + 7] - tri[b + 1], e2z = tri[b + 8] - tri[b + 2];
      const px = d[1] * e2z - d[2] * e2y, py = d[2] * e2x - d[0] * e2z, pz = d[0] * e2y - d[1] * e2x, det = e1x * px + e1y * py + e1z * pz;
      if (Math.abs(det) < 1e-12) continue;
      const id = 1 / det, sx = o[0] - tri[b], sy = o[1] - tri[b + 1], sz = o[2] - tri[b + 2], u = (sx * px + sy * py + sz * pz) * id; if (u < 0 || u > 1) continue;
      const qx = sy * e1z - sz * e1y, qy = sz * e1x - sx * e1z, qz = sx * e1y - sy * e1x, v = (d[0] * qx + d[1] * qy + d[2] * qz) * id; if (v < 0 || u + v > 1) continue;
      const t = (e2x * qx + e2y * qy + e2z * qz) * id;
      if (t > 1e-6 && t < grenze) { grenze = t; best = t; }
    }
  }
  return best;
}

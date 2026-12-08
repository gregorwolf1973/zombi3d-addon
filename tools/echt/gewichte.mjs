// Hautgewichte von einem Spendernetz (mit Skelett) auf ein Netz ohne Skelett übertragen und Texturen über die UV-Lage bemalen (soldatin_vorab.mjs).
// Grundgerüst von DeepSeek (deepseek-v4-pro, 28.11.2026) nach Vorgabe geschrieben, hier geprüft und berichtigt: Spendergewichte werden über dJoints verteilt (waren als dichte Zeile gelesen),
// Dreiecke werden über den Abstand zur Hüllbox übersprungen, der Rand beim Bemalen zählt in Pixeln (nicht in baryzentrischen Einheiten), entartete Dreiecke ohne NaN.
// Selbsttest: node gewichte.mjs

// Nächster Punkt auf dem Dreieck abc zu p (Ericson, Real-Time Collision Detection): { point, bary: [u, v, w], dist2 }
export function closestPointOnTriangle(p, a, b, c) {
  const abx = b[0] - a[0], aby = b[1] - a[1], abz = b[2] - a[2], acx = c[0] - a[0], acy = c[1] - a[1], acz = c[2] - a[2];
  const fertig = (u, v, w) => { const point = [u * a[0] + v * b[0] + w * c[0], u * a[1] + v * b[1] + w * c[1], u * a[2] + v * b[2] + w * c[2]], dx = p[0] - point[0], dy = p[1] - point[1], dz = p[2] - point[2]; return { point, bary: [u, v, w], dist2: dx * dx + dy * dy + dz * dz }; };
  const apx = p[0] - a[0], apy = p[1] - a[1], apz = p[2] - a[2], d1 = abx * apx + aby * apy + abz * apz, d2 = acx * apx + acy * apy + acz * apz;
  if (d1 <= 0 && d2 <= 0) return fertig(1, 0, 0);
  const bpx = p[0] - b[0], bpy = p[1] - b[1], bpz = p[2] - b[2], d3 = abx * bpx + aby * bpy + abz * bpz, d4 = acx * bpx + acy * bpy + acz * bpz;
  if (d3 >= 0 && d4 <= d3) return fertig(0, 1, 0);
  const vc = d1 * d4 - d3 * d2;
  if (vc <= 0 && d1 >= 0 && d3 <= 0) { const v = d1 - d3 !== 0 ? d1 / (d1 - d3) : 0; return fertig(1 - v, v, 0); }
  const cpx = p[0] - c[0], cpy = p[1] - c[1], cpz = p[2] - c[2], d5 = abx * cpx + aby * cpy + abz * cpz, d6 = acx * cpx + acy * cpy + acz * cpz;
  if (d6 >= 0 && d5 <= d6) return fertig(0, 0, 1);
  const vb = d5 * d2 - d1 * d6;
  if (vb <= 0 && d2 >= 0 && d6 <= 0) { const w = d2 - d6 !== 0 ? d2 / (d2 - d6) : 0; return fertig(1 - w, 0, w); }
  const va = d3 * d6 - d5 * d4;
  if (va <= 0 && d4 - d3 >= 0 && d5 - d6 >= 0) { const n = (d4 - d3) + (d5 - d6), w = n !== 0 ? (d4 - d3) / n : 0; return fertig(0, 1 - w, w); }
  const s = va + vb + vc; if (!(Math.abs(s) > 1e-30)) return fertig(1, 0, 0);   // entartet
  const v = vb / s, w = vc / s; return fertig(1 - v - w, v, w);
}

// Für jede Ziel-Ecke den nächsten Punkt auf der Spenderfläche suchen (nur Dreiecke, deren Flächennormale zur Ziel-Normale passt: Skalarprodukt ≥ normalMinDot; findet sich keines
// innerhalb maxDist, zählt das nächste Dreieck ohne Normalenprüfung) und die Spendergewichte dort baryzentrisch mischen.
// tPos/tNor: Ziel (3 je Ecke, tNor darf fehlen); dPos, dIdx: Spender; dJoints (4 je Ecke, Uint16), dWeights (4 je Ecke); filter(ecke, dreieck) → false schließt ein Spenderdreieck für diese Ecke aus.
// Rückgabe { weights: Float32Array(nZiel × boneCount), Zeilensumme 1; dist: Abstand zum gewählten Punkt }
export function transferWeights({ tPos, tNor, dPos, dIdx, dJoints, dWeights, boneCount, normalMinDot = 0, maxDist = Infinity, filter = null }) {
  const nT = tPos.length / 3, nD = dIdx.length / 3, weights = new Float32Array(nT * boneCount), dist = new Float32Array(nT), tn = new Float32Array(nD * 3), box = new Float32Array(nD * 6), gut = new Uint8Array(nD);
  const ecke = (i, o) => { o[0] = dPos[i * 3]; o[1] = dPos[i * 3 + 1]; o[2] = dPos[i * 3 + 2]; return o; }, A = [0, 0, 0], B = [0, 0, 0], C = [0, 0, 0];
  for (let t = 0; t < nD; t++) {
    ecke(dIdx[t * 3], A); ecke(dIdx[t * 3 + 1], B); ecke(dIdx[t * 3 + 2], C);
    const ux = B[0] - A[0], uy = B[1] - A[1], uz = B[2] - A[2], vx = C[0] - A[0], vy = C[1] - A[1], vz = C[2] - A[2], nx = uy * vz - uz * vy, ny = uz * vx - ux * vz, nz = ux * vy - uy * vx, l = Math.hypot(nx, ny, nz);
    if (l > 1e-14) { gut[t] = 1; tn[t * 3] = nx / l; tn[t * 3 + 1] = ny / l; tn[t * 3 + 2] = nz / l; }
    for (let k = 0; k < 3; k++) { box[t * 6 + k] = Math.min(A[k], B[k], C[k]); box[t * 6 + 3 + k] = Math.max(A[k], B[k], C[k]); }
  }
  const p = [0, 0, 0];
  const suche = (v, mitNormale, n0, n1, n2) => {
    let best = null, bd = Infinity, bt = -1;
    for (let t = 0; t < nD; t++) {
      if (!gut[t]) continue;
      if (mitNormale && tn[t * 3] * n0 + tn[t * 3 + 1] * n1 + tn[t * 3 + 2] * n2 < normalMinDot) continue;
      let q = 0; for (let k = 0; k < 3; k++) { const d = p[k] < box[t * 6 + k] ? box[t * 6 + k] - p[k] : p[k] > box[t * 6 + 3 + k] ? p[k] - box[t * 6 + 3 + k] : 0; q += d * d; }
      if (q >= bd) continue;
      if (filter && !filter(v, t)) continue;
      const r = closestPointOnTriangle(p, ecke(dIdx[t * 3], A), ecke(dIdx[t * 3 + 1], B), ecke(dIdx[t * 3 + 2], C));
      if (r.dist2 < bd) { bd = r.dist2; best = r; bt = t; }
    }
    return { best, bd, bt };
  };
  for (let v = 0; v < nT; v++) {
    p[0] = tPos[v * 3]; p[1] = tPos[v * 3 + 1]; p[2] = tPos[v * 3 + 2];
    let n0 = 0, n1 = 0, n2 = 0, hat = false;
    if (tNor) { n0 = tNor[v * 3]; n1 = tNor[v * 3 + 1]; n2 = tNor[v * 3 + 2]; const l = Math.hypot(n0, n1, n2); if (l > 1e-12) { n0 /= l; n1 /= l; n2 /= l; hat = true; } }
    let r = suche(v, hat, n0, n1, n2);
    if (hat && (r.bt < 0 || r.bd > maxDist * maxDist)) r = suche(v, false, 0, 0, 0);
    const row = v * boneCount;
    if (r.bt < 0) { dist[v] = Infinity; weights[row] = 1; continue; }
    dist[v] = Math.sqrt(r.bd);
    let sum = 0;
    for (let e = 0; e < 3; e++) { const i = dIdx[r.bt * 3 + e], f = r.best.bary[e]; for (let k = 0; k < 4; k++) { const w = dWeights[i * 4 + k]; if (w > 0) { weights[row + dJoints[i * 4 + k]] += f * w; sum += f * w; } } }
    if (sum > 1e-12) for (let b = 0; b < boneCount; b++) weights[row + b] /= sum; else weights[row] = 1;
  }
  return { weights, dist };
}

// Nachbarschaft über Dreieckskanten; Ecken mit gleicher Lage (UV-Nähte) bilden einen Knoten: { group, nodeCount, neighbors }
export function buildAdjacency(pos, idx, weldEps = 1e-5) {
  const n = pos.length / 3, group = new Uint32Array(n), karte = new Map(), inv = 1 / weldEps; let nodeCount = 0;
  for (let i = 0; i < n; i++) { const k = Math.round(pos[i * 3] * inv) + ',' + Math.round(pos[i * 3 + 1] * inv) + ',' + Math.round(pos[i * 3 + 2] * inv); let g = karte.get(k); if (g === undefined) { g = nodeCount++; karte.set(k, g); } group[i] = g; }
  const sets = Array.from({ length: nodeCount }, () => new Set());
  for (let t = 0; t < idx.length; t += 3) { const a = group[idx[t]], b = group[idx[t + 1]], c = group[idx[t + 2]]; if (a !== b) { sets[a].add(b); sets[b].add(a); } if (b !== c) { sets[b].add(c); sets[c].add(b); } if (c !== a) { sets[c].add(a); sets[a].add(c); } }
  return { group, nodeCount, neighbors: sets.map(s => Uint32Array.from(s)) };
}

// Laplace-Glättung der Gewichte auf den Knoten (Jacobi): w ← (1 − λ·m)·w + λ·m·Mittel(Nachbarn); mask (je Knoten, 0…1) begrenzt die Wirkung. Nahtecken bekommen gleiche Gewichte.
export function smoothWeights({ weights, boneCount, adjacency, iterations = 10, lambda = 0.5, mask = null }) {
  const nV = weights.length / boneCount, { group, nodeCount, neighbors } = adjacency;
  let W = new Float32Array(nodeCount * boneCount), T = new Float32Array(nodeCount * boneCount); const zahl = new Uint32Array(nodeCount);
  for (let v = 0; v < nV; v++) { const g = group[v]; zahl[g]++; for (let b = 0; b < boneCount; b++) W[g * boneCount + b] += weights[v * boneCount + b]; }
  for (let g = 0; g < nodeCount; g++) if (zahl[g] > 1) for (let b = 0; b < boneCount; b++) W[g * boneCount + b] /= zahl[g];
  for (let it = 0; it < iterations; it++) {
    for (let g = 0; g < nodeCount; g++) {
      const nb = neighbors[g], f = lambda * (mask ? mask[g] : 1), o = g * boneCount;
      if (!nb.length || f <= 0) { for (let b = 0; b < boneCount; b++) T[o + b] = W[o + b]; continue; }
      let sum = 0;
      for (let b = 0; b < boneCount; b++) { let s = 0; for (let j = 0; j < nb.length; j++) s += W[nb[j] * boneCount + b]; const w = (1 - f) * W[o + b] + f * s / nb.length; T[o + b] = w; sum += w; }
      if (sum > 1e-12) for (let b = 0; b < boneCount; b++) T[o + b] /= sum;
    }
    [W, T] = [T, W];
  }
  const aus = new Float32Array(nV * boneCount);
  for (let v = 0; v < nV; v++) aus.set(W.subarray(group[v] * boneCount, group[v] * boneCount + boneCount), v * boneCount);
  return aus;
}

// Je Zeile die vier größten Gewichte (unter minWeight fällt weg, das größte bleibt immer), auf Summe 1: { joints: Uint16Array(n × 4), weights: Float32Array(n × 4) }
export function topFour(weights, boneCount, minWeight = 0.01) {
  const n = weights.length / boneCount, joints = new Uint16Array(n * 4), aus = new Float32Array(n * 4);
  for (let i = 0; i < n; i++) {
    const k = []; for (let b = 0; b < boneCount; b++) { const w = weights[i * boneCount + b]; if (w > 0) k.push([b, w]); }
    k.sort((x, y) => y[1] - x[1]); const wahl = k.filter((e, j) => j < 4 && (j === 0 || e[1] >= minWeight)), sum = wahl.reduce((s, e) => s + e[1], 0);
    wahl.forEach((e, j) => { joints[i * 4 + j] = e[0]; aus[i * 4 + j] = sum > 1e-12 ? e[1] / sum : 1; });
  }
  return { joints, weights: aus };
}

// Textur über die UV-Lage bemalen: jedes Dreieck (idx) wird im Bild gerastert, je Pixel die 3D-Lage P gemischt und shade(x, y, z, r, g, b, out) gefragt (true = out übernehmen).
// uv nach glTF (v von oben nach unten), pixels RGBA (Zeile 0 oben). Rand: Pixel bis `rand` Pixel außerhalb der Kante zählen mit (Nähte), jedes Pixel höchstens einmal je Aufruf.
export function paintUV({ pixels, width, height, pos, uv, idx, shade, flipV = false, rand = 0.75 }) {
  const besucht = new Uint8Array(width * height), out = [0, 0, 0]; let geaendert = 0;
  for (let t = 0; t < idx.length; t += 3) {
    const i0 = idx[t], i1 = idx[t + 1], i2 = idx[t + 2], bu = Math.floor((uv[i0 * 2] + uv[i1 * 2] + uv[i2 * 2]) / 3), bv = Math.floor((uv[i0 * 2 + 1] + uv[i1 * 2 + 1] + uv[i2 * 2 + 1]) / 3);   // Kachel des Schwerpunkts (UV außerhalb 0…1 wiederholt sich)
    const y = v => (flipV ? 1 - (v - bv) : v - bv) * height;
    const x0 = (uv[i0 * 2] - bu) * width, y0 = y(uv[i0 * 2 + 1]), x1 = (uv[i1 * 2] - bu) * width, y1 = y(uv[i1 * 2 + 1]), x2 = (uv[i2 * 2] - bu) * width, y2 = y(uv[i2 * 2 + 1]);
    const fl = (x1 - x0) * (y2 - y0) - (x2 - x0) * (y1 - y0); if (Math.abs(fl) < 1e-9) continue;
    const l0 = Math.hypot(x2 - x1, y2 - y1), l1 = Math.hypot(x0 - x2, y0 - y2), l2 = Math.hypot(x1 - x0, y1 - y0), h = Math.abs(fl);   // Abstand zur Kante in Pixeln = bary · |fl| / Kantenlänge
    const minX = Math.max(0, Math.floor(Math.min(x0, x1, x2) - rand)), maxX = Math.min(width - 1, Math.ceil(Math.max(x0, x1, x2) + rand)), minY = Math.max(0, Math.floor(Math.min(y0, y1, y2) - rand)), maxY = Math.min(height - 1, Math.ceil(Math.max(y0, y1, y2) + rand));
    for (let py = minY; py <= maxY; py++) for (let px = minX; px <= maxX; px++) {
      const pi = py * width + px; if (besucht[pi]) continue;
      const cx = px + 0.5, cy = py + 0.5;
      let w0 = ((x1 - cx) * (y2 - cy) - (x2 - cx) * (y1 - cy)) / fl, w1 = ((x2 - cx) * (y0 - cy) - (x0 - cx) * (y2 - cy)) / fl, w2 = 1 - w0 - w1;
      if (w0 * h < -rand * l0 || w1 * h < -rand * l1 || w2 * h < -rand * l2) continue;
      w0 = Math.max(0, w0); w1 = Math.max(0, w1); w2 = Math.max(0, w2); const s = w0 + w1 + w2 || 1; w0 /= s; w1 /= s; w2 /= s;
      const o = pi * 4, r = pixels[o], g = pixels[o + 1], b = pixels[o + 2]; out[0] = r; out[1] = g; out[2] = b;
      besucht[pi] = 1;
      if (shade(w0 * pos[i0 * 3] + w1 * pos[i1 * 3] + w2 * pos[i2 * 3], w0 * pos[i0 * 3 + 1] + w1 * pos[i1 * 3 + 1] + w2 * pos[i2 * 3 + 1], w0 * pos[i0 * 3 + 2] + w1 * pos[i1 * 3 + 2] + w2 * pos[i2 * 3 + 2], r, g, b, out)) {
        pixels[o] = Math.max(0, Math.min(255, Math.round(out[0]))); pixels[o + 1] = Math.max(0, Math.min(255, Math.round(out[1]))); pixels[o + 2] = Math.max(0, Math.min(255, Math.round(out[2]))); geaendert++;
      }
    }
  }
  return geaendert;
}

if (process.argv[1] && import.meta.url === 'file://' + process.argv[1]) {
  const assert = (await import('node:assert')).default, nah = (a, b, e = 1e-5) => assert(Math.abs(a - b) < e, `${a} ≠ ${b}`);
  { const a = [0, 0, 0], b = [2, 0, 0], c = [0, 2, 0];
    const r1 = closestPointOnTriangle([0.5, 0.5, 1], a, b, c); nah(r1.bary[0], 0.5); nah(r1.bary[1], 0.25); nah(r1.dist2, 1);
    const r2 = closestPointOnTriangle([3, 0.5, 0], a, b, c); nah(r2.bary[1], 1); nah(r2.dist2, 1.25);
    const r3 = closestPointOnTriangle([-1, -1, 0], a, b, c); nah(r3.bary[0], 1); nah(r3.dist2, 2);
    const r4 = closestPointOnTriangle([1, 1, 0], a, a, a); assert(Number.isFinite(r4.dist2)); }
  { // Viereck, Knochen 0 bei x = 0, Knochen 1 bei x = 1 (Knochenplätze vertauscht abgelegt, damit dJoints wirklich gelesen wird)
    const dPos = new Float32Array([0, 0, 0, 1, 0, 0, 0, 1, 0, 1, 1, 0]), dIdx = new Uint32Array([0, 1, 2, 1, 3, 2]);
    const dJoints = new Uint16Array([5, 0, 0, 0, 0, 2, 0, 0, 5, 0, 0, 0, 2, 0, 0, 0]), dWeights = new Float32Array([0, 1, 0, 0, 0, 1, 0, 0, 0, 1, 0, 0, 1, 0, 0, 0]);
    const r = transferWeights({ tPos: new Float32Array([0.25, 0.5, 0.1, 0.25, 0.5, -0.1]), tNor: new Float32Array([0, 0, 1, 0, 0, -1]), dPos, dIdx, dJoints, dWeights, boneCount: 6 });
    nah(r.weights[0], 0.75); nah(r.weights[2], 0.25); nah(r.dist[0], 0.1); nah(r.weights[6], 0.75); nah(r.dist[1], 0.1);   // zweite Ecke: Normale passt nicht → Ausweichsuche
    const f = transferWeights({ tPos: new Float32Array([0.9, 0.9, 0]), tNor: null, dPos, dIdx, dJoints, dWeights, boneCount: 6, filter: (v, t) => t === 0 }); nah(f.dist[0], Math.hypot(0.4, 0.4)); }
  { const pos = new Float32Array([0, 0, 0, 1, 0, 0, 0, 1, 0, 1, 1, 0, 1, 1, 0]), idx = new Uint32Array([0, 1, 2, 1, 4, 2]), adj = buildAdjacency(pos, idx);
    assert.equal(adj.nodeCount, 4); assert.equal(adj.group[3], adj.group[4]); assert.equal(adj.neighbors[0].length, 2); assert.equal(adj.neighbors[1].length, 3);
    const w = new Float32Array([1, 0, 0, 1, 0, 0, 0, 1, 0, 0, 0, 1, 0, 1, 0]), s = smoothWeights({ weights: w, boneCount: 3, adjacency: adj, iterations: 5 });
    for (let i = 0; i < 5; i++) nah(s[i * 3] + s[i * 3 + 1] + s[i * 3 + 2], 1); nah(s[9], s[12]); assert(s[1] > 0.05);
    const m = smoothWeights({ weights: w, boneCount: 3, adjacency: adj, iterations: 5, mask: new Float32Array(4) }); nah(m[0], 1); nah(m[10], 0.5); }
  { const r = topFour(new Float32Array([0.5, 0.3, 0.2, 0, 0, 0.005, 0.995, 0, 0, 0, 0.1, 0.2, 0.3, 0.25, 0.15]), 5);
    assert.deepEqual([...r.joints.slice(0, 4)], [0, 1, 2, 0]); nah(r.weights[1], 0.3); assert.equal(r.joints[4], 1); nah(r.weights[4], 1); nah(r.weights[5], 0);
    assert.deepEqual([...r.joints.slice(8, 12)], [2, 3, 1, 4]); nah(r.weights[8] + r.weights[9] + r.weights[10] + r.weights[11], 1); }
  { const W = 8, pixels = new Uint8Array(W * W * 4); let rufe = 0, xmax = 0;
    const n = paintUV({ pixels, width: W, height: W, pos: new Float32Array([0, 0, 0, 1, 0, 0, 0, 1, 0, 1, 1, 0]), uv: new Float32Array([0, 0, 1, 0, 0, 1, 1, 1]), idx: new Uint32Array([0, 1, 2, 1, 3, 2]), shade: (x, y, z, r, g, b, o) => { rufe++; xmax = Math.max(xmax, x); o[0] = 255; return true; } });
    assert.equal(n, 64); assert.equal(rufe, 64); nah(xmax, 7.5 / 8, 0.01);
    const p2 = new Uint8Array(W * W * 4), m = paintUV({ pixels: p2, width: W, height: W, pos: new Float32Array(9), uv: new Float32Array([0, 0, 1, 0, 0, 1]), idx: new Uint32Array([0, 1, 2]), shade: (x, y, z, r, g, b, o) => { o[1] = 200; return true; } });
    assert(m >= 32 && m <= 46, 'halbe Fläche + Rand: ' + m); }
  console.log('gewichte.mjs: Selbsttest bestanden');
}

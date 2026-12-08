// Gemeinsame Hilfen für Fahrzeuge aus 3D-Druck-STLs (pzh_stl.mjs, flak_bauen.mjs): Laden, Verschweißen, lose Kleinteile entfernen, Vereinfachen, Normalen + Box-UV.
import fs from 'node:fs';
import { MeshoptSimplifier } from 'meshoptimizer';
import sharp from 'sharp';
await MeshoptSimplifier.ready;

// ---------- STL laden, verschweißen, aufräumen ----------
export function stlLaden(datei) {
  const b = fs.readFileSync(datei), n = b.readUInt32LE(80), P = new Float32Array(n * 9);
  for (let i = 0; i < n; i++) { const o = 84 + i * 50 + 12; for (let k = 0; k < 9; k++) P[i * 9 + k] = b.readFloatLE(o + k * 4); }
  return P;
}
// Dreiecksuppe → { pos (Spielkoordinaten, m), idx }, Scheitel verschweißt; transform(x,y,z) liefert Spielkoordinaten
export function verschweissen(P, transform) {
  const map = new Map(), pos = [], idx = new Uint32Array(P.length / 3), q = 1 / 0.002;   // Raster 0,002 STL-Einheiten
  for (let i = 0; i < P.length; i += 3) {
    const k = Math.round(P[i] * q) + ',' + Math.round(P[i + 1] * q) + ',' + Math.round(P[i + 2] * q);
    let j = map.get(k); if (j === undefined) { j = pos.length / 3; map.set(k, j); pos.push(...transform(P[i], P[i + 1], P[i + 2])); }
    idx[i / 3] = j;
  }
  // entartete Dreiecke entfernen
  const ok = []; for (let t = 0; t < idx.length; t += 3) if (idx[t] !== idx[t + 1] && idx[t + 1] !== idx[t + 2] && idx[t] !== idx[t + 2]) ok.push(idx[t], idx[t + 1], idx[t + 2]);
  return { pos: new Float32Array(pos), idx: Uint32Array.from(ok) };
}
// lose kleine Teile entfernen: Zusammenhangskomponenten, deren Bounding-Box-Diagonale < minDiag (m)
export function kleinesWeg(m, minDiag, nurWenn = null) {
  const n = m.pos.length / 3, el = new Int32Array(n).map((_, i) => i), find = a => { while (el[a] !== a) { el[a] = el[el[a]]; a = el[a]; } return a; };
  for (let t = 0; t < m.idx.length; t += 3) { const a = find(m.idx[t]), b = find(m.idx[t + 1]), c = find(m.idx[t + 2]); el[b] = a; el[c] = a; }
  const mn = new Map(), mx = new Map();
  for (let i = 0; i < n; i++) { const r = find(i); if (!mn.has(r)) { mn.set(r, [1e9, 1e9, 1e9]); mx.set(r, [-1e9, -1e9, -1e9]); } for (let k = 0; k < 3; k++) { mn.get(r)[k] = Math.min(mn.get(r)[k], m.pos[i * 3 + k]); mx.get(r)[k] = Math.max(mx.get(r)[k], m.pos[i * 3 + k]); } }
  const weg = r => { const d = Math.hypot(...mx.get(r).map((v, k) => v - mn.get(r)[k])); return d < minDiag && (!nurWenn || nurWenn(mn.get(r), mx.get(r))); };
  const ok = []; let w = 0;
  for (let t = 0; t < m.idx.length; t += 3) { if (weg(find(m.idx[t]))) w++; else ok.push(m.idx[t], m.idx[t + 1], m.idx[t + 2]); }
  return { pos: m.pos, idx: Uint32Array.from(ok), entfernt: w };
}
export function vereinfachen(m, ziel) {
  if (m.idx.length / 3 <= ziel) return m;
  const [idx] = MeshoptSimplifier.simplify(m.idx, m.pos, 3, ziel * 3, 1.0, []);
  return { pos: m.pos, idx };
}
// unbenutzte Scheitel entfernen
export function kompakt(m) {
  const neu = new Int32Array(m.pos.length / 3).fill(-1), pos = []; let n = 0;
  const idx = m.idx.map(i => { if (neu[i] < 0) { neu[i] = n++; pos.push(m.pos[i * 3], m.pos[i * 3 + 1], m.pos[i * 3 + 2]); } return neu[i]; });
  return { pos: new Float32Array(pos), idx: Uint32Array.from(idx) };
}

// ---------- Normalen (harte Kanten ab 40°) und Box-UV ----------
// liefert nicht indizierte Attribute; Scheitelnormale = Mittel der anliegenden Flächen, deren Normale weniger als `grad` von der eigenen Fläche abweicht
export function normalenUndUV(m, uvMeter, grad = 40) {
  const { pos, idx } = m, nt = idx.length / 3, FN = new Float32Array(nt * 3), cosw = Math.cos(grad * Math.PI / 180);
  const adj = Array.from({ length: pos.length / 3 }, () => []);
  for (let t = 0; t < nt; t++) {
    const a = idx[t * 3], b = idx[t * 3 + 1], c = idx[t * 3 + 2], u = [0, 1, 2].map(k => pos[b * 3 + k] - pos[a * 3 + k]), v = [0, 1, 2].map(k => pos[c * 3 + k] - pos[a * 3 + k]);
    const n = [u[1] * v[2] - u[2] * v[1], u[2] * v[0] - u[0] * v[2], u[0] * v[1] - u[1] * v[0]];   // Betrag = 2·Fläche
    FN.set(n, t * 3); adj[a].push(t); adj[b].push(t); adj[c].push(t);
  }
  const P = new Float32Array(nt * 9), N = new Float32Array(nt * 9), T = new Float32Array(nt * 6);
  for (let t = 0; t < nt; t++) {
    const fl = Math.hypot(FN[t * 3], FN[t * 3 + 1], FN[t * 3 + 2]) || 1, fn = [FN[t * 3] / fl, FN[t * 3 + 1] / fl, FN[t * 3 + 2] / fl];
    const ax = Math.abs(fn[0]) > Math.abs(fn[1]) ? (Math.abs(fn[0]) > Math.abs(fn[2]) ? 0 : 2) : (Math.abs(fn[1]) > Math.abs(fn[2]) ? 1 : 2);
    for (let e = 0; e < 3; e++) {
      const vi = idx[t * 3 + e], s = [0, 0, 0];
      for (const o of adj[vi]) {
        const ol = Math.hypot(FN[o * 3], FN[o * 3 + 1], FN[o * 3 + 2]) || 1;
        if ((FN[o * 3] * fn[0] + FN[o * 3 + 1] * fn[1] + FN[o * 3 + 2] * fn[2]) / ol >= cosw) for (let k = 0; k < 3; k++) s[k] += FN[o * 3 + k];   // Gewicht = Fläche
      }
      const l = Math.hypot(...s) || 1, p = [pos[vi * 3], pos[vi * 3 + 1], pos[vi * 3 + 2]];
      P.set(p, t * 9 + e * 3); N.set([s[0] / l, s[1] / l, s[2] / l], t * 9 + e * 3);
      const [u, w] = ax === 0 ? [p[2], p[1]] : ax === 1 ? [p[0], p[2]] : [p[0], p[1]];
      T.set([u / uvMeter, -w / uvMeter], t * 6 + e * 2);
    }
  }
  return { P, N, T };
}


// ---------- Abzeichen (Bild als Textur) beidseitig an einem Knoten: Seitenwand x = ±xs, Mitte y/z, Kante g ----------
export async function abzeichen(doc, buf, an, svg, xs, y, z, g) {
  const tex = doc.createTexture('abz_' + an.getName()).setImage(await sharp(Buffer.from(svg)).png().toBuffer()).setMimeType('image/png');
  const mat = doc.createMaterial('abzeichen').setBaseColorTexture(tex).setAlphaMode('MASK').setAlphaCutoff(0.5).setRoughnessFactor(0.9).setMetallicFactor(0).setDoubleSided(true);
  const P = [], N = [], T = [], I = [], h = g / 2, acc = (t, a) => doc.createAccessor().setType(t).setArray(a).setBuffer(buf);
  for (const seite of [1, -1]) {
    const s = P.length / 3;
    for (const [u, v] of [[0, 0], [1, 0], [1, 1], [0, 1]]) { P.push(seite * (xs + 0.02), y + h - v * g, z + seite * (h - u * g)); N.push(seite, 0, 0); T.push(u, v); }
    I.push(s, s + 3, s + 2, s, s + 2, s + 1);
  }
  const prim = doc.createPrimitive().setMaterial(mat).setIndices(acc('SCALAR', new Uint16Array(I))).setAttribute('POSITION', acc('VEC3', new Float32Array(P))).setAttribute('NORMAL', acc('VEC3', new Float32Array(N))).setAttribute('TEXCOORD_0', acc('VEC2', new Float32Array(T)));
  an.addChild(doc.createNode('abzeichen').setMesh(doc.createMesh('abzeichen').addPrimitive(prim)));
}


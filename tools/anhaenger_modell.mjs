// 13.12.2026 Planenanhänger (Einachser, selbst gebaut, ~350 Dreiecke) → zombi3d/client/modelle/fahrzeuge/anh_<farbe>.glb, eine Datei je Planenfarbe.
// Längsachse z, Deichsel vorn (+z), Fußpunkt y = 0; Maße 3,5 m × 1,75 m × 1,95 m (gemeinsam/fahrzeuge.mjs anh_*). Flächen mit eigenen Normalen, Farben je Eckpunkt.
// Aufruf: node tools/anhaenger_modell.mjs
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { Document, NodeIO } from '@gltf-transform/core';

const hier = path.dirname(fileURLToPath(import.meta.url)), ziel = path.join(hier, '../zombi3d/client/modelle/fahrzeuge');
const PLANEN = { grau: [0.42, 0.44, 0.45], blau: [0.12, 0.25, 0.48], gruen: [0.18, 0.3, 0.2], rot: [0.45, 0.1, 0.09] };
const BLECH = [0.62, 0.64, 0.65], DUNKEL = [0.09, 0.09, 0.1], REIFEN = [0.05, 0.05, 0.05], FELGE = [0.55, 0.56, 0.58], ROT = [0.7, 0.05, 0.04], WEISS = [0.9, 0.9, 0.88];

function bauen(plane) {
  const P = [], N = [], C = [];
  const dreieck = (a, b, c, f) => {
    const u = b.map((v, i) => v - a[i]), v = c.map((w, i) => w - a[i]);
    const n = [u[1] * v[2] - u[2] * v[1], u[2] * v[0] - u[0] * v[2], u[0] * v[1] - u[1] * v[0]], l = Math.hypot(...n) || 1;
    for (const p of [a, b, c]) { P.push(...p); N.push(n[0] / l, n[1] / l, n[2] / l); C.push(...f); }
  };
  const viereck = (a, b, c, d, f) => { dreieck(a, b, c, f); dreieck(a, c, d, f); };
  const kiste = (x0, x1, y0, y1, z0, z1, f, ohneBoden = false) => {
    const e = (x, y, z) => [x ? x1 : x0, y ? y1 : y0, z ? z1 : z0];
    viereck(e(0, 0, 1), e(1, 0, 1), e(1, 1, 1), e(0, 1, 1), f);   // vorn +z
    viereck(e(1, 0, 0), e(0, 0, 0), e(0, 1, 0), e(1, 1, 0), f);   // hinten
    viereck(e(0, 0, 0), e(0, 0, 1), e(0, 1, 1), e(0, 1, 0), f);   // links −x
    viereck(e(1, 0, 1), e(1, 0, 0), e(1, 1, 0), e(1, 1, 1), f);   // rechts
    viereck(e(0, 1, 1), e(1, 1, 1), e(1, 1, 0), e(0, 1, 0), f);   // oben
    if (!ohneBoden) viereck(e(0, 0, 0), e(1, 0, 0), e(1, 0, 1), e(0, 0, 1), f);
  };
  const balken = (p0, p1, d, f) => {   // waagrechter Balken von p0 nach p1 (Querschnitt d × d)
    const dx = p1[0] - p0[0], dz = p1[2] - p0[2], l = Math.hypot(dx, dz), qx = -dz / l * d / 2, qz = dx / l * d / 2, h = d / 2;
    const e = (p, s, t) => [p[0] + qx * s, p[1] + h * t, p[2] + qz * s];
    viereck(e(p0, -1, 1), e(p0, 1, 1), e(p1, 1, 1), e(p1, -1, 1), f); viereck(e(p0, 1, -1), e(p0, -1, -1), e(p1, -1, -1), e(p1, 1, -1), f);
    viereck(e(p0, 1, -1), e(p1, 1, -1), e(p1, 1, 1), e(p0, 1, 1), f); viereck(e(p1, -1, -1), e(p0, -1, -1), e(p0, -1, 1), e(p1, -1, 1), f);
  };
  const rad = (x, zc, r, b, aussen) => {   // Achse x, 10 Ecken; Lauffläche + Außenseite (Felge heller)
    const n = 10, xa = x - b / 2 * aussen, xi = x + b / 2 * aussen, w = i => [Math.cos(i / n * Math.PI * 2) * r, Math.sin(i / n * Math.PI * 2) * r];
    for (let i = 0; i < n; i++) {
      const [y0, z0] = w(i), [y1, z1] = w(i + 1);
      const a = [xa, r + y0, zc + z0], bb = [xa, r + y1, zc + z1], c = [xi, r + y1, zc + z1], d = [xi, r + y0, zc + z0];
      if (aussen > 0) viereck(a, d, c, bb, REIFEN); else viereck(a, bb, c, d, REIFEN);
      const m = [xa, r, zc], f = [xa, r + y0 * 0.62, zc + z0 * 0.62], g = [xa, r + y1 * 0.62, zc + z1 * 0.62];
      if (aussen > 0) { dreieck(m, g, f, FELGE); viereck(f, g, bb, a, REIFEN); } else { dreieck(m, f, g, FELGE); viereck(f, a, bb, g, REIFEN); }
    }
  };
  const ZH = -1.75, ZV = 0.75, X = 0.8;   // Kasten: hinten, vorn, halbe Breite
  kiste(-X, X, 0.42, 0.86, ZH, ZV, BLECH);                       // Bordwände
  kiste(-0.55, 0.55, 0.3, 0.42, ZH + 0.2, ZV - 0.1, DUNKEL, true);   // Rahmen darunter
  kiste(-X + 0.02, X - 0.02, 0.86, 1.86, ZH + 0.02, ZV - 0.02, plane);   // Plane
  for (const z of [-1.25, -0.5, 0.25]) kiste(-X - 0.005, X + 0.005, 0.8, 1.87, z - 0.025, z + 0.025, plane.map(v => v * 0.6));   // Spanngurte
  kiste(-X + 0.02, X - 0.02, 1.86, 1.95, ZH + 0.02, ZV - 0.02, plane.map(v => v * 1.08));   // gewölbtes Dach (flache Kappe)
  for (const s of [-1, 1]) {
    rad(s * 0.86, -0.55, 0.3, 0.18, s);
    kiste(s * 0.8, s * 0.8 + s * 0.2, 0.62, 0.68, -0.95, -0.15, DUNKEL);   // Kotflügel
    kiste(s * 0.45 - 0.08, s * 0.45 + 0.08, 0.5, 0.58, ZH - 0.03, ZH, ROT);   // Rücklicht
    balken([s * 0.5, 0.36, ZV], [0, 0.4, 1.62], 0.07, DUNKEL);   // Deichsel (A)
  }
  for (const s of [-1, 1]) kiste(Math.min(s * 0.92, s * 0.8), Math.max(s * 0.92, s * 0.8), 0.25, 0.32, -0.6, -0.5, DUNKEL);   // Achsenden
  kiste(-0.8, 0.8, 0.27, 0.33, -0.6, -0.5, DUNKEL);                // Achse
  kiste(-0.26, 0.26, 0.46, 0.58, ZH - 0.02, ZH, WEISS);            // Nummernschild
  kiste(-0.06, 0.06, 0.34, 0.48, 1.6, 1.75, DUNKEL);               // Kupplungskopf
  kiste(-0.03, 0.03, 0.0, 0.4, 1.25, 1.31, DUNKEL);                // Stützrad/Stütze
  kiste(-0.07, 0.07, 0.0, 0.05, 1.2, 1.36, REIFEN);
  return { P: new Float32Array(P), N: new Float32Array(N), C: new Float32Array(C) };
}

const io = new NodeIO();
for (const [name, farbe] of Object.entries(PLANEN)) {
  const { P, N, C } = bauen(farbe), doc = new Document(), buf = doc.createBuffer();
  const mat = doc.createMaterial('anhaenger').setBaseColorFactor([1, 1, 1, 1]).setRoughnessFactor(0.85).setMetallicFactor(0);
  const prim = doc.createPrimitive().setMaterial(mat)
    .setAttribute('POSITION', doc.createAccessor().setType('VEC3').setArray(P).setBuffer(buf))
    .setAttribute('NORMAL', doc.createAccessor().setType('VEC3').setArray(N).setBuffer(buf))
    .setAttribute('COLOR_0', doc.createAccessor().setType('VEC3').setArray(C).setBuffer(buf));
  const mesh = doc.createMesh('anhaenger').addPrimitive(prim), node = doc.createNode('anhaenger').setMesh(mesh);
  doc.createScene('anhaenger').addChild(node);
  const datei = path.join(ziel, `anh_${name}.glb`); await io.write(datei, doc); await io.write(datei.replace('.glb', '_lod.glb'), doc);   // Fernstufe = dasselbe kleine Modell (sonst 404)
  console.log(datei, P.length / 9, 'Dreiecke');
}

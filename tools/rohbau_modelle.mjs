// 13.12.2026 Baustoffe für die begehbaren Rohbau-Blöcke (selbst gebaut, je ~100–300 Dreiecke, Farben je Eckpunkt) → zombi3d/client/modelle/innen/<name>.glb:
// schubkarre, fliesenstapel (Palette mit Fliesenkartons), zementsaecke (Palette mit Säcken), gipsplatten (Stapel auf Kanthölzern).
// Vorderseite +z, Breite x, Höhe y; die Maße streckt client/innenmodelle.mjs auf den Katalog (gemeinsam/moebelkatalog.mjs). Format wie tools/innen_modelle.mjs:
// COLOR_0 = Eigenfarbe × ECK_FAKTOR, _STOFF = (Stoffklasse, Höhe 0…1) aus gemeinsam/moebelstoffe.mjs, Indizes.
// Aufruf: node tools/rohbau_modelle.mjs
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { Document, NodeIO } from '@gltf-transform/core';
import { ALL_EXTENSIONS } from '@gltf-transform/extensions';
import { meshopt, weld } from '@gltf-transform/functions';
import { MeshoptEncoder, MeshoptDecoder } from 'meshoptimizer';
import { KL, ECK_FAKTOR } from '../zombi3d/gemeinsam/moebelstoffe.mjs';

const hier = path.dirname(fileURLToPath(import.meta.url)), ziel = path.join(hier, '../zombi3d/client/modelle/innen');
let saat = 3; const zufall = () => (saat = (saat * 1664525 + 1013904223) >>> 0) / 4294967296;
const HOLZ = [0.62, 0.48, 0.3], HOLZ_D = [0.45, 0.34, 0.2], DUNKEL = [0.1, 0.1, 0.11], REIFEN = [0.05, 0.05, 0.05];

function sammler() {
  const P = [], N = [], C = [], ST = []; let klasse = KL.eigen_matt;
  const dreieck = (a, b, c, f) => {
    const u = b.map((v, i) => v - a[i]), v = c.map((w, i) => w - a[i]);
    const n = [u[1] * v[2] - u[2] * v[1], u[2] * v[0] - u[0] * v[2], u[0] * v[1] - u[1] * v[0]], l = Math.hypot(...n) || 1;
    for (const p of [a, b, c]) { P.push(...p); N.push(n[0] / l, n[1] / l, n[2] / l); C.push(...f.map(v => v * ECK_FAKTOR)); ST.push(klasse, 0); }
  };
  const viereck = (a, b, c, d, f) => { dreieck(a, b, c, f); dreieck(a, c, d, f); };
  // Quader; f = Farbe oder { seite, oben }
  const kiste = (x0, x1, y0, y1, z0, z1, f, ohneBoden = true) => {
    const fs = Array.isArray(f) ? f : f.seite, fo = Array.isArray(f) ? f : f.oben, e = (x, y, z) => [x ? x1 : x0, y ? y1 : y0, z ? z1 : z0];
    viereck(e(0, 0, 1), e(1, 0, 1), e(1, 1, 1), e(0, 1, 1), fs); viereck(e(1, 0, 0), e(0, 0, 0), e(0, 1, 0), e(1, 1, 0), fs);
    viereck(e(0, 0, 0), e(0, 0, 1), e(0, 1, 1), e(0, 1, 0), fs.map(v => v * 0.92)); viereck(e(1, 0, 1), e(1, 0, 0), e(1, 1, 0), e(1, 1, 1), fs.map(v => v * 0.92));
    viereck(e(0, 1, 1), e(1, 1, 1), e(1, 1, 0), e(0, 1, 0), fo);
    if (!ohneBoden) viereck(e(0, 0, 0), e(1, 0, 0), e(1, 0, 1), e(0, 0, 1), fs.map(v => v * 0.6));
  };
  // Stab zwischen zwei Punkten (Querschnitt d × d, nur die vier Seiten)
  const stab = (p0, p1, d, f) => {
    const v = p1.map((x, i) => x - p0[i]), l = Math.hypot(...v), t = v.map(x => x / l), hilf = Math.abs(t[1]) < 0.9 ? [0, 1, 0] : [1, 0, 0];
    const kr = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]], nrm = a => { const k = Math.hypot(...a); return a.map(x => x / k); };
    const s = nrm(kr(t, hilf)).map(x => x * d / 2), u = nrm(kr(s, t)).map(x => x * d / 2);
    const e = (p, a, b) => p.map((x, i) => x + s[i] * a + u[i] * b), E = [[1, 1], [-1, 1], [-1, -1], [1, -1]];
    for (let k = 0; k < 4; k++) { const [a, b] = E[k], [c, dd] = E[(k + 1) % 4]; viereck(e(p0, a, b), e(p0, c, dd), e(p1, c, dd), e(p1, a, b), f); }
  };
  return { P, N, C, ST, dreieck, viereck, kiste, stab, set klasse(k) { klasse = k; } };
}
const palette = (S, B, T) => {   // Europalette-artig: Deckbretter, Klötze, Bodenbretter (Höhe 0,14)
  S.klasse = KL.eigen_matt;
  for (let i = 0; i < 5; i++) { const x = -B / 2 + 0.05 + i * (B - 0.1) / 4; S.kiste(x - 0.05, x + 0.05, 0.12, 0.14, -T / 2, T / 2, i % 2 ? HOLZ : HOLZ.map(v => v * 0.93)); }
  for (const x of [-B / 2 + 0.05, 0, B / 2 - 0.05]) for (const z of [-T / 2 + 0.05, 0, T / 2 - 0.05]) S.kiste(x - 0.05, x + 0.05, 0.02, 0.12, z - 0.05, z + 0.05, HOLZ_D);
  for (const z of [-T / 2 + 0.05, 0, T / 2 - 0.05]) S.kiste(-B / 2, B / 2, 0, 0.02, z - 0.05, z + 0.05, HOLZ_D);
};

const MODELLE = {
  schubkarre(S) {   // Mulde (gekippte Wanne), Rad vorn, zwei Holme nach hinten, Stützbeine
    const GR = [0.16, 0.42, 0.22], M = [0.55, 0.56, 0.58];
    const ob = (x, z) => [x, 0.6, z], un = (x, z) => [x, 0.3, z];
    const O = [ob(-0.31, -0.35), ob(0.31, -0.35), ob(0.31, 0.5), ob(-0.31, 0.5)], U = [un(-0.18, -0.2), un(0.18, -0.2), un(0.18, 0.2), un(-0.18, 0.2)];
    S.klasse = KL.eigen_lack;
    for (let k = 0; k < 4; k++) { const j = (k + 1) % 4; S.viereck(U[k], U[j], O[j], O[k], GR); S.viereck(O[k], O[j], U[j], U[k], GR.map(v => v * 0.5)); }   // Wand außen und innen
    S.viereck(U[0], U[3], U[2], U[1], GR.map(v => v * 0.45)); S.viereck(U[1], U[2], U[3], U[0], GR.map(v => v * 0.8));
    for (const s of [-1, 1]) {
      S.stab([s * 0.2, 0.3, 0.6], [s * 0.27, 0.55, -0.75], 0.045, M);   // Holm
      S.stab([s * 0.2, 0.3, 0.6], [s * 0.06, 0.2, 0.62], 0.04, M);      // Gabel zum Rad
      S.stab([s * 0.18, 0.32, -0.25], [s * 0.2, 0.0, -0.3], 0.04, M);   // Stützbein
      S.kiste(s * 0.27 - 0.03, s * 0.27 + 0.03, 0.52, 0.58, -0.78, -0.62, DUNKEL);   // Griff
    }
    S.klasse = KL.kunststoff;
    const n = 12, r = 0.2, zc = 0.62;   // Rad (Achse x)
    for (let i = 0; i < n; i++) {
      const a0 = i / n * Math.PI * 2, a1 = (i + 1) / n * Math.PI * 2, p = (x, a, rr) => [x, r + Math.sin(a) * rr, zc + Math.cos(a) * rr];
      S.viereck(p(-0.05, a0, r), p(-0.05, a1, r), p(0.05, a1, r), p(0.05, a0, r), REIFEN);
      for (const x of [-0.05, 0.05]) { const m = [x, r, zc]; if (x < 0) S.dreieck(m, p(x, a1, r), p(x, a0, r), i % 3 ? REIFEN : M); else S.dreieck(m, p(x, a0, r), p(x, a1, r), i % 3 ? REIFEN : M); }
    }
  },
  fliesenstapel(S) {   // Palette mit Fliesenkartons (3 Lagen, leicht versetzt), oben ein angebrochener Karton
    palette(S, 1.2, 0.8); S.klasse = KL.pappe;
    const FARBEN = [[0.72, 0.62, 0.46], [0.68, 0.58, 0.43], [0.75, 0.66, 0.5]];
    for (let l = 0; l < 3; l++) for (let i = 0; i < 3; i++) for (let j = 0; j < 2; j++) {
      if (l === 2 && i === 2 && j === 1) continue;
      const x = -0.57 + i * 0.38 + (zufall() - 0.5) * 0.02, z = -0.38 + j * 0.38 + (zufall() - 0.5) * 0.02, y = 0.14 + l * 0.2, f = FARBEN[Math.floor(zufall() * 3)];
      S.kiste(x, x + 0.37, y, y + 0.19, z, z + 0.37, { seite: f, oben: f.map(v => v * 1.08) });
      S.kiste(x + 0.05, x + 0.32, y + 0.06, y + 0.12, z + 0.371, z + 0.372, [0.25, 0.35, 0.55]);   // Aufdruck vorn
    }
    S.kiste(0.19, 0.56, 0.54, 0.6, 0.0, 0.37, { seite: [0.82, 0.82, 0.8], oben: [0.88, 0.88, 0.86] });   // offene Fliesen
  },
  zementsaecke(S) {   // Palette mit drei Lagen Säcken (Kreuzverband), Papier grau-braun
    palette(S, 1.2, 0.8); S.klasse = KL.leinen;
    const SACK = [[0.62, 0.6, 0.55], [0.58, 0.56, 0.5], [0.66, 0.63, 0.57]];
    for (let l = 0; l < 3; l++) {
      const y = 0.14 + l * 0.13, quer = l % 2;
      for (let i = 0; i < 4; i++) {
        const f = SACK[Math.floor(zufall() * 3)], d = (zufall() - 0.5) * 0.03;
        if (!quer) { const x = -0.6 + (i % 2) * 0.6 + d, z = -0.4 + Math.floor(i / 2) * 0.4; S.kiste(x + 0.02, x + 0.58, y, y + 0.12, z + 0.02, z + 0.38, { seite: f, oben: f.map(v => v * 1.06) }); S.kiste(x + 0.18, x + 0.42, y + 0.04, y + 0.08, z + 0.381, z + 0.382, [0.7, 0.15, 0.1]); }
        else { const x = -0.6 + i * 0.3 + d; S.kiste(x + 0.02, x + 0.28, y, y + 0.12, -0.38, 0.38, { seite: f, oben: f.map(v => v * 1.06) }); }
      }
    }
  },
  gipsplatten(S) {   // Stapel Platten (Kanten etwas dunkler), zwei Kanthölzer darunter
    S.klasse = KL.eigen_matt;
    for (const z of [-0.6, 0.6]) S.kiste(-0.6, 0.6, 0, 0.08, z - 0.05, z + 0.05, HOLZ_D);
    S.klasse = KL.eigen_matt;
    for (let i = 0; i < 9; i++) { const y = 0.08 + i * 0.026, d = (zufall() - 0.5) * 0.02; S.kiste(-0.62 + d, 0.62 + d, y, y + 0.025, -1.0 + d, 1.0 + d, { seite: [0.78, 0.78, 0.76], oben: [0.9, 0.9, 0.88] }); }
    S.kiste(-0.62, 0.62, 0.315, 0.316, -0.2, 0.2, [0.3, 0.42, 0.62]);   // Banderole
  },
};

await Promise.all([MeshoptEncoder.ready, MeshoptDecoder.ready]);
const io = new NodeIO().registerExtensions(ALL_EXTENSIONS).registerDependencies({ 'meshopt.encoder': MeshoptEncoder, 'meshopt.decoder': MeshoptDecoder });   // gepackt wie tools/innen_modelle.mjs
for (const [name, bau] of Object.entries(MODELLE)) {
  const S = sammler(); bau(S);
  let y0 = Infinity, y1 = -Infinity; for (let i = 1; i < S.P.length; i += 3) { y0 = Math.min(y0, S.P[i]); y1 = Math.max(y1, S.P[i]); }
  for (let i = 0; i < S.ST.length; i += 2) S.ST[i + 1] = (S.P[i / 2 * 3 + 1] - y0) / (y1 - y0 || 1);
  const n = S.P.length / 3, idx = new Uint16Array(n); for (let i = 0; i < n; i++) idx[i] = i;
  const doc = new Document(), buf = doc.createBuffer(), mat = doc.createMaterial(name).setBaseColorFactor([1, 1, 1, 1]).setRoughnessFactor(0.9).setMetallicFactor(0);
  const prim = doc.createPrimitive().setMaterial(mat)
    .setAttribute('POSITION', doc.createAccessor().setType('VEC3').setArray(new Float32Array(S.P)).setBuffer(buf))
    .setAttribute('NORMAL', doc.createAccessor().setType('VEC3').setArray(new Float32Array(S.N)).setBuffer(buf))
    .setAttribute('COLOR_0', doc.createAccessor().setType('VEC3').setArray(new Float32Array(S.C)).setBuffer(buf))
    .setAttribute('_STOFF', doc.createAccessor().setType('VEC2').setArray(new Float32Array(S.ST)).setBuffer(buf))
    .setIndices(doc.createAccessor().setType('SCALAR').setArray(idx).setBuffer(buf));
  doc.createScene(name).addChild(doc.createNode(name).setMesh(doc.createMesh(name).addPrimitive(prim)));
  await doc.transform(weld(), meshopt({ encoder: MeshoptEncoder, level: 'medium' }));
  const datei = path.join(ziel, name + '.glb'); await io.write(datei, doc); console.log(datei, S.P.length / 9, 'Dreiecke');
}

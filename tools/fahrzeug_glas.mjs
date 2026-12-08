// Scheiben und Lampen eines gebauten Fahrzeugmodells messen (0.44.0): Glasflächen (Werkstoff-Name oder Blend) nach Blickrichtung der Dreiecke sortiert, im Fahrzeugrahmen
// (Maßstab auf die Länge l aus gemeinsam/fahrzeuge.mjs, vor = +z, quer = nach rechts, hoch über dem Boden). Ausgabe: Vorschlag für SCHEIBEN (gemeinsam/scheiben.mjs).
// Aufruf: node tools/fahrzeug_glas.mjs <art> [Werkstoff-Regex]
import path from 'node:path';
import { NodeIO } from '@gltf-transform/core';
import { ALL_EXTENSIONS } from '@gltf-transform/extensions';
import { getBounds } from '@gltf-transform/functions';
import { MeshoptDecoder } from 'meshoptimizer';
import { FAHRZEUGE } from '../zombi3d/gemeinsam/fahrzeuge.mjs';
await MeshoptDecoder.ready;
const io = new NodeIO().registerExtensions(ALL_EXTENSIONS).registerDependencies({ 'meshopt.decoder': MeshoptDecoder });
const art = process.argv[2], re = process.argv[3] ? new RegExp(process.argv[3], 'i') : /glass|window|fnster|glas/i;
const doc = await io.read(path.join(path.dirname(new URL(import.meta.url).pathname), '../zombi3d/client/modelle/fahrzeuge', art + '.glb')), szene = doc.getRoot().listScenes()[0], b = getBounds(szene);
const f = FAHRZEUGE[art].l / Math.max(b.max[0] - b.min[0], b.max[2] - b.min[2]), cx = (b.min[0] + b.max[0]) / 2, cz = (b.min[2] + b.max[2]) / 2;
const mal = (m, p) => [m[0] * p[0] + m[4] * p[1] + m[8] * p[2] + m[12], m[1] * p[0] + m[5] * p[1] + m[9] * p[2] + m[13], m[2] * p[0] + m[6] * p[1] + m[10] * p[2] + m[14]];
const F = p => [(cx - p[0]) * f, (p[1] - b.min[1]) * f, (p[2] - cz) * f];   // [quer rechts (= −x), hoch, vor]
const gruppen = { seiteR: [], seiteL: [], vorn: [], hinten: [] };
for (const n of doc.getRoot().listNodes()) for (const prim of n.getMesh()?.listPrimitives() ?? []) {
  const mat = prim.getMaterial(); if (!mat || !(re.test(mat.getName()) || (!process.argv[3] && mat.getAlphaMode() === 'BLEND' && mat.getBaseColorFactor()[3] > 0.6))) continue;
  const pos = prim.getAttribute('POSITION'), ix = prim.getIndices(), w = n.getWorldMatrix();
  for (let i = 0; i + 2 < ix.getCount(); i += 3) {
    const P = [0, 1, 2].map(j => F(mal(w, pos.getElement(ix.getScalar(i + j), []))));
    const u = [P[1][0] - P[0][0], P[1][1] - P[0][1], P[1][2] - P[0][2]], v = [P[2][0] - P[0][0], P[2][1] - P[0][1], P[2][2] - P[0][2]], k = [u[1] * v[2] - u[2] * v[1], u[2] * v[0] - u[0] * v[2], u[0] * v[1] - u[1] * v[0]], l = Math.hypot(...k) || 1;
    const nx = k[0] / l, nz = k[2] / l,   // F spiegelt x: der Umlaufsinn kehrt sich um, nz zeigt dann nach innen
     q = (P[0][0] + P[1][0] + P[2][0]) / 3;
    const g = Math.abs(nx) > 0.6 ? (q > 0 ? 'seiteR' : 'seiteL') : nz < -0.35 ? 'vorn' : nz > 0.35 ? 'hinten' : null; if (g) gruppen[g].push(...P);
  }
}
const bb = l => { if (!l.length) return null; const mn = [1e9, 1e9, 1e9], mx = [-1e9, -1e9, -1e9]; for (const p of l) for (let i = 0; i < 3; i++) { mn[i] = Math.min(mn[i], p[i]); mx[i] = Math.max(mx[i], p[i]); } return { mn: mn.map(v => +v.toFixed(2)), mx: mx.map(v => +v.toFixed(2)), n: l.length / 3 }; };
if (process.env.LAMPEN) {   // Lampen: Werkstoffe nach LAMPEN-Regex, Mitte je Gruppe (vorn/hinten × rechts/links) als Anteil von Breite/Höhe
  const lre = new RegExp(process.env.LAMPEN, 'i'), L = [], B = FAHRZEUGE[art].b, H = FAHRZEUGE[art].h;
  for (const n of doc.getRoot().listNodes()) for (const prim of n.getMesh()?.listPrimitives() ?? []) {
    const mat = prim.getMaterial(); if (!mat || !lre.test(mat.getName())) continue; const pos = prim.getAttribute('POSITION'), w = n.getWorldMatrix();
    for (let i = 0; i < pos.getCount(); i++) L.push({ m: mat.getName(), p: F(mal(w, pos.getElement(i, []))) });
  }
  const gr = {}; for (const e of L) { const k = e.m + (e.p[2] > 0 ? ' vorn' : ' hinten') + (e.p[0] > 0 ? ' R' : ' L'); (gr[k] ??= []).push(e.p); }
  for (const [k, l] of Object.entries(gr)) { const m = [0, 1, 2].map(i => l.reduce((a, p) => a + p[i], 0) / l.length), mx = [0, 1, 2].map(i => Math.max(...l.map(p => p[i]))), mn = [0, 1, 2].map(i => Math.min(...l.map(p => p[i]))); console.log('lampe', k.padEnd(34), 'n', l.length, 'quer/b', (Math.abs(m[0]) / B).toFixed(2), 'hoch/h', (m[1] / H).toFixed(2), 'vor', m[2].toFixed(2), 'bb', mn.map(v => v.toFixed(2)).join(','), mx.map(v => v.toFixed(2)).join(',')); }
}
// Anzeige [quer, hoch, vor]
for (const [g, l] of Object.entries(gruppen)) {
  console.log(g.padEnd(7), JSON.stringify(bb(l)));
  if (l.length && (g === 'vorn' || g === 'hinten')) { const y0 = Math.min(...l.map(p => p[1])), y1 = Math.max(...l.map(p => p[1])), mz = (a, c) => { const q = l.filter(p => Math.abs(p[1] - a) < 0.05); return [q.reduce((s, p) => s + p[2], 0) / q.length, Math.max(...q.map(p => Math.abs(p[0])))]; }; console.log('   ', g, 'unten: vor', mz(y0).map(v => v.toFixed(2)).join(' halb '), 'oben: vor', mz(y1).map(v => v.toFixed(2)).join(' halb '), 'hoch', y0.toFixed(2), y1.toFixed(2)); }
}
console.log('Maße', JSON.stringify(FAHRZEUGE[art]), 'Modell hoch', ((b.max[1] - b.min[1]) * f).toFixed(2), 'breit', ((b.max[0] - b.min[0]) * f).toFixed(2));

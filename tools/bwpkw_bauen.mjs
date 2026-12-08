// 0.99.1 Gregor: „Lass ein paar BW-Autos rumstehen … nimm ein ziviles Auto und mach es tarnfarben.“ Der Bundeswehr-Pkw (Art `bwpkw`) entsteht aus dem fertigen Passat-Kombi
// (zombi3d/client/modelle/fahrzeuge/passat.glb, Quelle und Lizenz: QUELLEN.txt): Lack → Flecktarn (Fleckentextur tools/tarnmuster.mjs, Würfel-UV je Dreieck nach der Hauptrichtung
// der Normale), Chrom und helle Zierteile → mattes Dunkelgrau, Glas und Lichter bleiben; dazu das Eiserne Kreuz an beiden Türen und weiße Kennzeichen „Y-…“ vorn und hinten.
// Aufruf: node tools/bwpkw_bauen.mjs   (danach: node tools/fahrzeuge_lod.mjs bwpkw → bwpkw_lod.glb)
import fs from 'node:fs';
import path from 'node:path';
import { NodeIO } from '@gltf-transform/core';
import { ALL_EXTENSIONS } from '@gltf-transform/extensions';
import { unweld, meshopt, textureCompress } from '@gltf-transform/functions';
import { MeshoptEncoder, MeshoptDecoder } from 'meshoptimizer';
import sharp from 'sharp';
import { fleckTextur, SVG_KREUZ } from './tarnmuster.mjs';

const DIR = path.join(path.dirname(new URL(import.meta.url).pathname), '../zombi3d/client/modelle/fahrzeuge');
await MeshoptDecoder.ready; await MeshoptEncoder.ready;
const io = new NodeIO().registerExtensions(ALL_EXTENSIONS).registerDependencies({ 'meshopt.decoder': MeshoptDecoder, 'meshopt.encoder': MeshoptEncoder });

// Flecktarn (Grundfarbe Oliv, dazu Dunkelgrün, Braun, Schwarz); ein Muster je 1,8 m Karosserie
const MUSTER = ['#68764a', [['#8a7650', 10, 0.14], ['#34432b', 12, 0.12], ['#1d1f19', 9, 0.075]], 512], KACHEL = 1.8;
const LACK = [0.42, 0.43, 0.46], HELL = [0.8, 0.8, 0.8], DUNKEL = [0.045, 0.05, 0.043];   // Lack und Chromteile des Passat (Scheitelfarben); Chrom → mattes Dunkelgrün-Grau
const nah = (c, z) => Math.abs(c[0] - z[0]) < 0.04 && Math.abs(c[1] - z[1]) < 0.04 && Math.abs(c[2] - z[2]) < 0.04;
const mal = (m, p) => [m[0] * p[0] + m[4] * p[1] + m[8] * p[2] + m[12], m[1] * p[0] + m[5] * p[1] + m[9] * p[2] + m[13], m[2] * p[0] + m[6] * p[1] + m[10] * p[2] + m[14]];
const dreh = (m, n) => { const v = [m[0] * n[0] + m[4] * n[1] + m[8] * n[2], m[1] * n[0] + m[5] * n[1] + m[9] * n[2], m[2] * n[0] + m[6] * n[1] + m[10] * n[2]], l = Math.hypot(...v) || 1; return v.map(x => x / l); };

const doc = await io.read(path.join(DIR, 'passat.glb')), root = doc.getRoot(), buf = root.listBuffers()[0], szene = root.listScenes()[0];
await doc.transform(unweld());
const acc = (t, f) => doc.createAccessor().setType(t).setArray(f).setBuffer(buf);
const tex = doc.createTexture('tarn_bwpkw').setImage(await fleckTextur(...MUSTER)).setMimeType('image/png');
const tarn = doc.createMaterial('tarn').setBaseColorTexture(tex).setBaseColorFactor([1, 1, 1, 1]).setRoughnessFactor(0.92).setMetallicFactor(0.02).setDoubleSided(true);
const dreiecke = [];   // Weltkoordinaten der Karosserie für die Aufkleber
let lack = 0, zier = 0;
for (const node of root.listNodes()) {
  const mesh = node.getMesh(); if (!mesh || /^rad_/.test(node.getParentNode()?.getName() ?? '') || !mesh.listPrimitives()[0].getAttribute('COLOR_0')) continue;
  const w = node.getWorldMatrix();
  for (const prim of mesh.listPrimitives()) {
    const pos = prim.getAttribute('POSITION'), nor = prim.getAttribute('NORMAL'), col = prim.getAttribute('COLOR_0'), n = pos.getCount();
    const P = [], Nn = [], C = [], U = [], P2 = [], N2 = [], C2 = [];
    for (let t = 0; t + 2 < n; t += 3) {
      const cs = [0, 1, 2].map(i => col.getElement(t + i, [])), ps = [0, 1, 2].map(i => mal(w, pos.getElement(t + i, []))), ns = [0, 1, 2].map(i => dreh(w, nor.getElement(t + i, [])));
      dreiecke.push(ps);
      const istLack = cs.filter(c => nah(c, LACK)).length >= 2;
      const ax = ns[0].map((_, k) => Math.abs(ns[0][k] + ns[1][k] + ns[2][k])), h = ax[0] >= ax[1] && ax[0] >= ax[2] ? 0 : ax[1] >= ax[2] ? 1 : 2;   // Hauptrichtung des Dreiecks (nicht der Ecke: keine Verzerrung)
      for (let i = 0; i < 3; i++) {
        const q = ps[i], pl = h === 0 ? [q[2], q[1]] : h === 1 ? [q[0], q[2]] : [q[0], q[1]];
        if (istLack) { P.push(...pos.getElement(t + i, [])); Nn.push(...nor.getElement(t + i, [])); U.push(pl[0] / KACHEL, -pl[1] / KACHEL); }
        else { P2.push(...pos.getElement(t + i, [])); N2.push(...nor.getElement(t + i, [])); const c = cs[i]; C2.push(...(nah(c, HELL) ? [...DUNKEL] : c.slice(0, 3)), 1); }
      }
      if (istLack) lack++; else zier++;
    }
    const mk = (p, nn) => ({ POSITION: acc('VEC3', new Float32Array(p)), NORMAL: acc('VEC3', new Float32Array(nn)) });
    const roh = prim.getMaterial();
    if (P.length) { const a = mk(P, Nn), pr = doc.createPrimitive().setMaterial(tarn).setAttribute('POSITION', a.POSITION).setAttribute('NORMAL', a.NORMAL).setAttribute('TEXCOORD_0', acc('VEC2', new Float32Array(U))); mesh.addPrimitive(pr); }
    prim.setAttribute('POSITION', acc('VEC3', new Float32Array(P2))).setAttribute('NORMAL', acc('VEC3', new Float32Array(N2))).setAttribute('COLOR_0', acc('VEC4', new Float32Array(C2))).setMaterial(roh);
    prim.setAttribute('TEXCOORD_0', null);
  }
}
{ const mn=[1e9,1e9,1e9],mx=[-1e9,-1e9,-1e9]; for (const T of dreiecke) for (const p of T) for (let k=0;k<3;k++){mn[k]=Math.min(mn[k],p[k]);mx[k]=Math.max(mx[k],p[k]);} console.log('Rahmen',mn.map(v=>v.toFixed(2)),mx.map(v=>v.toFixed(2))); }
console.log(`Dreiecke: Lack → Flecktarn ${lack}, übrige ${zier}`);

// äußerste Stelle der Karosserie entlang der Achse `a` (0 x, 1 y, 2 z) in Richtung `s` (±1) im Fenster der beiden anderen Achsen
const aussen = (a, s, f1, f2) => {
  const [b, c] = [0, 1, 2].filter(k => k !== a); let best = null;
  for (const T of dreiecke) {
    const [A, B, C] = T, det = (B[b] - A[b]) * (C[c] - A[c]) - (C[b] - A[b]) * (B[c] - A[c]); if (Math.abs(det) < 1e-9) continue;
    const u = ((f1 - A[b]) * (C[c] - A[c]) - (C[b] - A[b]) * (f2 - A[c])) / det, v = ((B[b] - A[b]) * (f2 - A[c]) - (f1 - A[b]) * (B[c] - A[c])) / det;
    if (u < 0 || v < 0 || u + v > 1) continue;
    const x = A[a] + u * (B[a] - A[a]) + v * (C[a] - A[a]); if (best === null || x * s > best * s) best = x;
  }
  return best;
};
const SCHILD = (t) => `<svg xmlns="http://www.w3.org/2000/svg" width="260" height="60"><rect width="260" height="60" rx="4" fill="#f4f4ee" stroke="#15151a" stroke-width="3"/><rect x="3" y="3" width="26" height="54" fill="#1b3a8c"/><text x="${16 + 120}" y="46" font-family="DejaVu Sans, Arial, sans-serif" font-weight="bold" font-size="40" text-anchor="middle" fill="#15151a">${t}</text></svg>`;
const kreuzTex = doc.createTexture('kreuz').setImage(await sharp(Buffer.from(SVG_KREUZ)).png().toBuffer()).setMimeType('image/png');
const kreuzMat = doc.createMaterial('kreuz').setBaseColorTexture(kreuzTex).setAlphaMode('MASK').setAlphaCutoff(0.5).setRoughnessFactor(0.9).setMetallicFactor(0).setDoubleSided(true);
const plaetze = [];
const quad = (name, mat, _, p0, ex, ey, norm) => {   // p0 = untere linke Ecke von außen gesehen, ex nach rechts, ey nach oben
  const P = [], T = [], N = [], I = [0, 1, 2, 0, 2, 3];
  for (const [u, v] of [[0, 1], [1, 1], [1, 0], [0, 0]]) { P.push(...[0, 1, 2].map(k => p0[k] + ex[k] * u + ey[k] * (1 - v))); T.push(u, v); N.push(...norm); }
  const pr = doc.createPrimitive().setMaterial(mat).setIndices(acc('SCALAR', new Uint16Array(I))).setAttribute('POSITION', acc('VEC3', new Float32Array(P))).setAttribute('NORMAL', acc('VEC3', new Float32Array(N))).setAttribute('TEXCOORD_0', acc('VEC2', new Float32Array(T)));
  szene.addChild(doc.createNode(name).setMesh(doc.createMesh(name).addPrimitive(pr)));
};
// Maße unten in Metern des fertigen Fahrzeugs (4,77 m lang); das Modell hat die Länge 2,95 (der Client skaliert), Boden bei y = −0,27
const S = 4.77 / 2.95, BODEN = -0.27, hoch = m => BODEN + m / S;
// Eisernes Kreuz an beiden Vordertüren (weiß, 0,32 m), die Seite sucht die Außenhaut bei (y, z)
for (const s of [1, -1]) {
  const g = 0.32 / S, y = hoch(0.68), z = 0.12;
  let x = 0; for (const dy of [-0.5, 0, 0.5]) for (const dz of [-0.5, 0, 0.5]) { const v = aussen(0, s, y + dy * g, z + dz * g); if (v !== null && v * s > x * s) x = v; }
  if (x === 0) { console.log('Kreuz ohne Fläche', s); continue; }
  const xx = x + s * 0.006;
  // von außen gelesen: bei s = +1 (Seite +x) läuft „rechts“ nach −z
  quad('kreuz' + s, kreuzMat, null, [xx, y - g / 2, z + s * g / 2], [0, 0, -s * g], [0, g, 0], [s, 0, 0]);
  console.log('Kreuz x', xx.toFixed(3));
}
// Kennzeichen vorn (s = +1, z nach vorn) und hinten
for (const [s, ym, text, nm] of [[1, 0.5, 'Y-123 456', 'schild_v'], [-1, 0.78, 'Y-123 457', 'schild_h']]) {
  const b = 0.52 / S, h = b * 60 / 260, y = hoch(ym);
  const z = aussen(2, s, 0, y); if (z === null) { console.log('Schild ohne Fläche', nm); continue; }
  const mat = doc.createMaterial(nm).setBaseColorTexture(doc.createTexture(nm).setImage(await sharp(Buffer.from(SCHILD(text))).png().toBuffer()).setMimeType('image/png')).setRoughnessFactor(0.6).setMetallicFactor(0).setDoubleSided(true);
  const zz = z + s * 0.006;
  // von außen gelesen ist „rechts“ vorn +x, hinten −x
  quad(nm, mat, null, [-s * b / 2, y - h / 2, zz], [s * b, 0, 0], [0, h, 0], [0, 0, s]);
  console.log(nm, 'z', zz.toFixed(3));
}
await doc.transform(textureCompress({ encoder: sharp, targetFormat: 'webp', resize: [1024, 1024], quality: 82 }), meshopt({ encoder: MeshoptEncoder, level: 'medium' }));
await io.write(path.join(DIR, 'bwpkw.glb'), doc);
console.log('bwpkw.glb', Math.round(fs.statSync(path.join(DIR, 'bwpkw.glb')).size / 1024), 'KB');

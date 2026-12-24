// 0.91.0 Ausrüstung der Soldaten (Gregor: B1–B7) aus den Sketchfab-Modellen (CC BY 4.0, Urheber in CREDITS) → zombi3d/client/modelle/ausruestung/<name>.glb:
// in Weltkoordinaten gebacken, auf die echte Größe gebracht (größte Ausdehnung = groesse m), mittig um den Ursprung, vereinfacht, Texturen klein (WebP), meshopt.
// Sitz am Körper (Knochen, Versatz, Drehung) regelt der Client (client/ausruestung.mjs). Aufruf: node tools/ausruestung_bauen.mjs [name …]
import fs from 'node:fs';
import path from 'node:path';
import { NodeIO } from '@gltf-transform/core';
import { ALL_EXTENSIONS } from '@gltf-transform/extensions';
import { prune, dedup, weld, simplify, textureCompress, meshopt, getBounds, transformMesh, flatten, join } from '@gltf-transform/functions';
import { MeshoptEncoder, MeshoptDecoder, MeshoptSimplifier } from 'meshoptimizer';
import sharp from 'sharp';

const hier = path.dirname(new URL(import.meta.url).pathname);
const QUELLE = path.join(hier, '..', '..', 'zombi3d-quellen', 'sketchfab', 'ausruestung'), AUS = path.join(hier, '..', 'zombi3d', 'client', 'modelle', 'ausruestung');
// dreh: Grad um x, y, z (danach Vorderseite +z, oben +y); groesse: größte Ausdehnung in m; dreiecke: Ziel; tex: Kantenlänge der Texturen
export const TEILE = {
  b1_weste: { datei: 'B1_plattentraeger_txyrm70.glb', dreh: [0, -90, 0], groesse: 0.52, dreiecke: 1400, tex: 512 },
  b2_headset: { datei: 'B2_headset_txyrm70.glb', groesse: 0.22, grob: true, dreiecke: 900, tex: 256 },
  b3_helm: { datei: 'B3_helm_headset_txyrm70.glb', dreh: [0, -90, 0], groesse: 0.3, grob: true, dreiecke: 1800, tex: 512 },
  b4_funkgeraet: { datei: 'B4_prc152_r4m.glb', groesse: 0.42, dreiecke: 500, tex: 256 },
  b5_funk: { datei: 'B5_falcon2_funk_arbuzz747.glb', dreh: [-90, 0, 0], groesse: 0.36, grob: true, dreiecke: 900, tex: 256 },
  b6_helm: { datei: 'B6_ach_helm_armoredwave.glb', groesse: 0.29, dreiecke: 1200, tex: 512 },
  b7_weste: { datei: 'B7_lpc_plattentraeger_forstegalax.glb', dreh: [0, 90, 0], groesse: 0.5, dreiecke: 972, tex: 512 },
  b8_weste: { datei: 'B8_military_armor_txyrm70.glb', groesse: 0.52, lose: true, fehler: 0.02, dreiecke: 3000, tex: 1024, tarn: 'multitarn', strecken: { ab: 0.0, vorn: 0.03, hinten: 0.015 }, biegen: { ab: -0.13, um: 0.08 } },   // 10.12. Gregor: ersetzt b1_weste; 3900 UV-Inseln → nur ~11 800 Dreiecke (Umbacken wirkte körnig)
  b9_rucksack: { datei: '../../mint-rucksack/military-tactical-backpack.glb', dreh: [0, 180, 0], groesse: 0.72, lose: true, fehler: 0.02, dreiecke: 3500, tex: 512, tarn: 'multitarn' },   // 22.12. Gregor: „ein großer Rucksack“ für die Nachschub-Träger (CC0)
};
// 10.12. Multitarn (BW): Fleckmuster aus 3D-Rauschen in echten Maßen, über die Textur gelegt (Helligkeit der Vorlage bleibt als Schattierung)
const MULTITARN = { grund: [150, 145, 108], schichten: [[118, 123, 80, 0.075, 0.12], [104, 82, 58, 0.05, 0.3], [62, 70, 48, 0.045, 0.28], [96, 92, 62, 0.03, 0.4], [40, 38, 30, 0.012, 0.62]] };   // r, g, b, Fleckgröße m, Schwelle
function rauschen3(x, y, z, saat) {
  const h = (i, j, k) => { let n = (i * 374761393 + j * 668265263 + k * 1274126177 + saat * 1442695041) | 0; n = Math.imul(n ^ (n >>> 13), 1274126177); return ((n ^ (n >>> 16)) >>> 0) / 4294967296; };
  const xi = Math.floor(x), yi = Math.floor(y), zi = Math.floor(z), f = t => t * t * (3 - 2 * t), u = f(x - xi), v = f(y - yi), w = f(z - zi), L = (a, b, t) => a + (b - a) * t;
  return L(L(L(h(xi, yi, zi), h(xi + 1, yi, zi), u), L(h(xi, yi + 1, zi), h(xi + 1, yi + 1, zi), u), v), L(L(h(xi, yi, zi + 1), h(xi + 1, yi, zi + 1), u), L(h(xi, yi + 1, zi + 1), h(xi + 1, yi + 1, zi + 1), u), v), w);
}
const fbm = (x, y, z, s) => (rauschen3(x, y, z, s) * 0.65 + rauschen3(x * 2.3, y * 2.3, z * 2.3, s + 7) * 0.35) * 2 - 1;
function tarnFarbe(p) {
  let c = MULTITARN.grund;
  MULTITARN.schichten.forEach(([r, g, b, gr, sw], i) => { if (fbm(p[0] / gr, p[1] / gr, p[2] / gr, i * 31 + 3) > sw) c = [r, g, b]; });
  return c;
}
async function tarnen(doc, T) {
  const root = doc.getRoot(), N = T.tex;
  for (const m of root.listMeshes()) for (const p of m.listPrimitives()) {
    const tex = p.getMaterial()?.getBaseColorTexture(); if (!tex || !p.getAttribute('TEXCOORD_0')) continue;
    const { data: q } = await sharp(Buffer.from(tex.getImage())).resize(N, N).removeAlpha().raw().toBuffer({ resolveWithObject: true });
    const lum = i => 0.2126 * q[i] + 0.7152 * q[i + 1] + 0.0722 * q[i + 2]; let L0 = 0; for (let i = 0; i < q.length; i += 3) L0 += lum(i); L0 /= q.length / 3;
    const aus = Buffer.from(q), belegt = new Uint8Array(N * N), P = p.getAttribute('POSITION'), U = p.getAttribute('TEXCOORD_0'), I = p.getIndices().getArray(), a = [], b = [], c = [], ua = [], ub = [], uc = [];
    for (let t = 0; t < I.length; t += 3) {
      P.getElement(I[t], a); P.getElement(I[t + 1], b); P.getElement(I[t + 2], c); U.getElement(I[t], ua); U.getElement(I[t + 1], ub); U.getElement(I[t + 2], uc);
      const X = [ua[0], ub[0], uc[0]].map(v => (v - Math.floor(ua[0])) * N), Y = [ua[1], ub[1], uc[1]].map(v => (v - Math.floor(ua[1])) * N);
      const d = (X[1] - X[0]) * (Y[2] - Y[0]) - (X[2] - X[0]) * (Y[1] - Y[0]); if (Math.abs(d) < 1e-9) continue;
      for (let y = Math.floor(Math.min(...Y)) - 1; y <= Math.ceil(Math.max(...Y)) + 1; y++) for (let x = Math.floor(Math.min(...X)) - 1; x <= Math.ceil(Math.max(...X)) + 1; x++) {
        if (x < 0 || y < 0 || x >= N || y >= N) continue;
        const px = x + 0.5, py = y + 0.5, l1 = ((X[1] - px) * (Y[2] - py) - (X[2] - px) * (Y[1] - py)) / d, l2 = ((X[2] - px) * (Y[0] - py) - (X[0] - px) * (Y[2] - py)) / d, l3 = 1 - l1 - l2;
        const rand = Math.min(l1, l2, l3); if (rand < -0.25) continue; const k = y * N + x; if (belegt[k] === 2 || (belegt[k] === 1 && rand < 0)) continue;
        const pos = [0, 1, 2].map(j => a[j] * l1 + b[j] * l2 + c[j] * l3), f = tarnFarbe(pos), o = k * 3, s = Math.min(1.5, Math.max(0.35, lum(o) / L0));
        for (let j = 0; j < 3; j++) aus[o + j] = Math.min(255, f[j] * s); belegt[k] = rand >= 0 ? 2 : 1;
      }
    }
    tex.setImage(new Uint8Array(await sharp(aus, { raw: { width: N, height: N, channels: 3 } }).png().toBuffer())).setMimeType('image/png');
    let n = 0; for (const v of belegt) if (v) n++; console.log(`${T.datei}: Multitarn auf ${(n / N / N * 100).toFixed(0)} % der Textur`);
  }
}
const dreiecke = doc => doc.getRoot().listMeshes().reduce((n, m) => n + m.listPrimitives().reduce((k, p) => k + (p.getIndices()?.getCount() ?? p.getAttribute('POSITION').getCount()) / 3, 0), 0);

async function bauen(name) {
  const T = TEILE[name], io = new NodeIO().registerExtensions(ALL_EXTENSIONS).registerDependencies({ 'meshopt.decoder': MeshoptDecoder, 'meshopt.encoder': MeshoptEncoder });
  await MeshoptDecoder.ready; await MeshoptEncoder.ready; await MeshoptSimplifier.ready;
  const doc = await io.read(path.join(QUELLE, T.datei)), root = doc.getRoot(), szene = root.getDefaultScene() ?? root.listScenes()[0];
  for (const a of root.listAnimations()) a.dispose(); for (const s of root.listSkins()) s.dispose();
  await doc.transform(flatten());
  for (const n of root.listNodes()) if (n.getMesh()) transformMesh(n.getMesh(), n.getWorldMatrix());
  for (const n of root.listNodes()) n.setTranslation([0, 0, 0]).setRotation([0, 0, 0, 1]).setScale([1, 1, 1]);
  if (T.dreh) {   // Drehung einbacken (Reihenfolge x, y, z)
    const [ax, ay, az] = T.dreh.map(g => g * Math.PI / 180), cx = Math.cos(ax), sx = Math.sin(ax), cy = Math.cos(ay), sy = Math.sin(ay), cz = Math.cos(az), sz = Math.sin(az);
    const mul = (a, b) => { const r = new Array(16).fill(0); for (let i = 0; i < 4; i++) for (let j = 0; j < 4; j++) for (let k = 0; k < 4; k++) r[j * 4 + i] += a[k * 4 + i] * b[j * 4 + k]; return r; };
    const RX = [1, 0, 0, 0, 0, cx, sx, 0, 0, -sx, cx, 0, 0, 0, 0, 1], RY = [cy, 0, -sy, 0, 0, 1, 0, 0, sy, 0, cy, 0, 0, 0, 0, 1], RZ = [cz, sz, 0, 0, -sz, cz, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1];
    const R = mul(RZ, mul(RY, RX)); for (const m of root.listMeshes()) transformMesh(m, R);
  }
  const vor = dreiecke(doc), b = getBounds(szene), mass = b.max.map((v, i) => v - b.min[i]), s = T.groesse / Math.max(...mass), c = b.max.map((v, i) => (v + b.min[i]) / 2);
  const M = [s, 0, 0, 0, 0, s, 0, 0, 0, 0, s, 0, -c[0] * s, -c[1] * s, -c[2] * s, 1];
  for (const m of root.listMeshes()) transformMesh(m, M);
  for (const m of root.listMaterials()) { m.setName(name); if (m.getAlphaMode() === 'BLEND') m.setAlphaMode('MASK'); }
  if (T.grob && MeshoptSimplifier.simplifySloppy) {   // Nähte der Texturen bremsen simplify: grob vereinfachen (meshoptimizer simplifySloppy), je Primitive anteilig
    await doc.transform(prune(), dedup(), join({ keepNamed: false }), weld());
    const alle = dreiecke(doc);
    for (const m of root.listMeshes()) for (const p of m.listPrimitives()) {
      const idx = p.getIndices(), pos = p.getAttribute('POSITION'); if (!idx || !pos) continue;
      const ziel = Math.max(36, Math.floor(idx.getCount() * T.dreiecke / alle / 3) * 3);
      const r = MeshoptSimplifier.simplifySloppy(new Uint32Array(idx.getArray()), new Float32Array(pos.getArray()), 3, ziel, 0.02), neu = Array.isArray(r) ? r[0] : r;
      idx.setArray(pos.getCount() > 65535 ? new Uint32Array(neu) : new Uint16Array(neu));
    }
  }
  if (T.tarn) await tarnen(doc, T);   // 10.12. Gregor: Weste in BW-Multitarn (vor dem Verformen, Muster im Raum)
  if (T.strecken) {   // 10.12. Gregor: unteren Ring (Kummerbund, Taschen) vorn und hinten nach außen strecken; oberhalb von ab bleibt alles, Übergang über 3 cm
    const { ab, vorn, hinten } = T.strecken;
    for (const m of root.listMeshes()) for (const p of m.listPrimitives()) {
      const a = p.getAttribute('POSITION'), v = [];
      for (let i = 0; i < a.getCount(); i++) { a.getElement(i, v); if (v[1] >= ab) continue; const t = Math.min(1, (ab - v[1]) / 0.03), w = Math.min(1, Math.abs(v[2]) / 0.05); v[2] += (v[2] > 0 ? vorn : -hinten) * t * w; a.setElement(i, v); }
    }
  }
  if (T.biegen) {   // 10.12. Gregor: Bauchteil vorn nach außen biegen (steckte sonst in weiten Jacken): unterhalb y = ab vorn (z > 0) bis zu um m nach vorn, unten am meisten
    const { ab, um } = T.biegen, bb = getBounds(szene), unten = bb.min[1], vorn = bb.max[2] - 0.005;   // nicht über die vorderste Kante (Sitz im Spiel richtet sich nach ihr)
    for (const m of root.listMeshes()) for (const p of m.listPrimitives()) {
      const a = p.getAttribute('POSITION'), v = [];
      for (let i = 0; i < a.getCount(); i++) { a.getElement(i, v); if (v[1] >= ab || v[2] <= 0) continue; const t = Math.sqrt(Math.min(1, (ab - v[1]) / (ab - unten))), w = Math.min(1, v[2] / 0.06); v[2] = Math.max(v[2], Math.min(vorn, v[2] + um * t * w)); a.setElement(i, v); }
    }
  }
  if (T.lose) {   // 10.12.: viele kleine Einzelteile (Schnallen, Riemen) blockieren simplify → meshoptimizer mit Prune (entfernt kleine lose Teile), Nähte bleiben erhalten
    await doc.transform(prune(), dedup(), join({ keepNamed: false }), weld());
    MeshoptSimplifier.useExperimentalFeatures = true;
    const alle = dreiecke(doc);
    for (const m of root.listMeshes()) for (const p of m.listPrimitives()) {
      const idx = p.getIndices(), pos = p.getAttribute('POSITION'); if (!idx || !pos) continue;
      const ziel = Math.max(36, Math.floor(idx.getCount() * T.dreiecke / alle / 3) * 3);
      const [neu] = MeshoptSimplifier.simplify(new Uint32Array(idx.getArray()), new Float32Array(pos.getArray()), 3, ziel, T.fehler ?? 0.05, ['Prune']);
      idx.setArray(pos.getCount() > 65535 ? new Uint32Array(neu) : new Uint16Array(neu));
    }
  }
  if (T.flagge) {   // 10.12. Aufnäher Schwarz-Rot-Gold: drei Streifen mit Eckfarben, flach knapp vor der Brust ({ x, y, z } Mitte, b Breite in m, Höhe = 3/5 b)
    const { x, y, z, b } = T.flagge, h = b * 0.6, buf = root.listBuffers()[0], acc = (typ, arr) => doc.createAccessor().setType(typ).setArray(arr).setBuffer(buf);
    const F = [[0.009, 0.009, 0.009], [0.45, 0.012, 0.01], [0.73, 0.42, 0.003]], P = [], C = [], N = [], I = [];   // linear (sRGB 22/22/22, 178/30/26, 222/172/10)
    F.forEach((f, s) => { const o = y + h / 2 - s * h / 3, u = o - h / 3, n = P.length / 3; P.push(x - b / 2, o, z, x + b / 2, o, z, x + b / 2, u, z, x - b / 2, u, z); for (let k = 0; k < 4; k++) { C.push(...f, 1); N.push(0, 0, 1); } I.push(n, n + 3, n + 2, n, n + 2, n + 1); });
    const fm = doc.createMaterial(name + '_flagge').setMetallicFactor(0).setRoughnessFactor(0.9);
    const fp = doc.createPrimitive().setMaterial(fm).setAttribute('POSITION', acc('VEC3', new Float32Array(P))).setAttribute('NORMAL', acc('VEC3', new Float32Array(N))).setAttribute('COLOR_0', acc('VEC4', new Float32Array(C))).setIndices(acc('SCALAR', new Uint16Array(I)));
    szene.addChild(doc.createNode('flagge').setMesh(doc.createMesh('flagge').addPrimitive(fp)));
  }
  await doc.transform(prune(), dedup(), join({ keepNamed: false }), weld(), simplify({ simplifier: MeshoptSimplifier, ratio: Math.min(1, T.dreiecke / vor), error: T.fehler ?? 0.03, lockBorder: false }),
    textureCompress({ encoder: sharp, targetFormat: 'webp', resize: [T.tex, T.tex], quality: 80 }), prune(), meshopt({ encoder: MeshoptEncoder, level: 'medium' }));
  fs.mkdirSync(AUS, { recursive: true });
  const ziel = path.join(AUS, name + '.glb'); await io.write(ziel, doc);
  const g = getBounds(szene);
  console.log(`${name}: ${Math.round(vor)} → ${Math.round(dreiecke(doc))} Dreiecke, ${(fs.statSync(ziel).size / 1024).toFixed(0)} KB, x ${(g.max[0] - g.min[0]).toFixed(2)} y ${(g.max[1] - g.min[1]).toFixed(2)} z ${(g.max[2] - g.min[2]).toFixed(2)}, Texturen ${root.listTextures().length}`);
}

for (const n of process.argv.slice(2).length ? process.argv.slice(2) : Object.keys(TEILE)) await bauen(n);

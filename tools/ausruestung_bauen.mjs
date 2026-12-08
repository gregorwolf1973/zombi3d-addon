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
};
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
  await doc.transform(prune(), dedup(), join({ keepNamed: false }), weld(), simplify({ simplifier: MeshoptSimplifier, ratio: Math.min(1, T.dreiecke / vor), error: T.fehler ?? 0.03, lockBorder: false }),
    textureCompress({ encoder: sharp, targetFormat: 'webp', resize: [T.tex, T.tex], quality: 80 }), prune(), meshopt({ encoder: MeshoptEncoder, level: 'medium' }));
  fs.mkdirSync(AUS, { recursive: true });
  const ziel = path.join(AUS, name + '.glb'); await io.write(ziel, doc);
  const g = getBounds(szene);
  console.log(`${name}: ${Math.round(vor)} → ${Math.round(dreiecke(doc))} Dreiecke, ${(fs.statSync(ziel).size / 1024).toFixed(0)} KB, x ${(g.max[0] - g.min[0]).toFixed(2)} y ${(g.max[1] - g.min[1]).toFixed(2)} z ${(g.max[2] - g.min[2]).toFixed(2)}, Texturen ${root.listTextures().length}`);
}

for (const n of process.argv.slice(2).length ? process.argv.slice(2) : Object.keys(TEILE)) await bauen(n);

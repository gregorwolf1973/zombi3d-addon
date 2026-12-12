// Weste B8 (txyrm70 „Military Armor“, CC BY 4.0): das Netz hat ~3900 UV-Inseln, deren Nähte jede Vereinfachung blockieren.
// Darum: nur nach der Form vereinfachen, neue Texturlage (echt/atlas.mjs unwrapByProjection) und die Textur vom Ausgangsnetz umbacken (backen).
// Dazu ein Flaggen-Aufnäher (Schwarz-Rot-Gold) als eigenes kleines Netz auf dem Klettfeld der Brust.
// Aufruf: node tools/weste_backen.mjs <roh.glb aus ausruestung_bauen (b8_weste, ohne Vereinfachung)> <aus.glb> [dreiecke=3000] [tex=1024]
import { NodeIO } from '@gltf-transform/core';
import { ALL_EXTENSIONS } from '@gltf-transform/extensions';
import { prune, dedup, weld, join, meshopt, normals, textureCompress } from '@gltf-transform/functions';
import { MeshoptEncoder, MeshoptDecoder, MeshoptSimplifier } from 'meshoptimizer';
import sharp from 'sharp';
import { unwrapByProjection, backen } from './echt/atlas.mjs';

const [ein, aus, zielD = '3000', texS = '1024'] = process.argv.slice(2), TEX = +texS;
const FLAGGE = JSON.parse(process.env.FLAGGE ?? 'null');   // { x, y, z, b, h } Mitte, Breite, Höhe in m (Vorderseite +z); null = keine
await MeshoptDecoder.ready; await MeshoptEncoder.ready; await MeshoptSimplifier.ready;
const io = new NodeIO().registerExtensions(ALL_EXTENSIONS).registerDependencies({ 'meshopt.decoder': MeshoptDecoder, 'meshopt.encoder': MeshoptEncoder });
const doc = await io.read(ein), root = doc.getRoot();
await doc.transform(dedup(), join({ keepNamed: false }), weld());
const prim = root.listMeshes()[0].listPrimitives()[0], mat = prim.getMaterial();
const hi = { pos: new Float32Array(prim.getAttribute('POSITION').getArray()), uv: new Float32Array(prim.getAttribute('TEXCOORD_0').getArray()), idx: new Uint32Array(prim.getIndices().getArray()) };
const tex = mat.getBaseColorTexture(), qb = await sharp(Buffer.from(tex.getImage())).raw().toBuffer({ resolveWithObject: true });

// 1. nur nach der Form vereinfachen (gleiche Positionen = eine Ecke)
const nV = hi.pos.length / 3, schl = new Map(), remap = new Uint32Array(nV), P = [];
for (let i = 0; i < nV; i++) { const k = `${Math.round(hi.pos[i * 3] * 1e5)},${Math.round(hi.pos[i * 3 + 1] * 1e5)},${Math.round(hi.pos[i * 3 + 2] * 1e5)}`; if (!schl.has(k)) { schl.set(k, P.length / 3); P.push(hi.pos[i * 3], hi.pos[i * 3 + 1], hi.pos[i * 3 + 2]); } remap[i] = schl.get(k); }
const I0 = Uint32Array.from(hi.idx, i => remap[i]), pos0 = new Float32Array(P);
MeshoptSimplifier.useExperimentalFeatures = true;
const [I1, fehler] = MeshoptSimplifier.simplify(I0, pos0, 3, Math.floor(+zielD) * 3, 0.05, ['Prune']);
// kompakt: nur benutzte Ecken
const neuNr = new Int32Array(pos0.length / 3).fill(-1), P2 = []; const I2 = new Uint32Array(I1.length);
I1.forEach((v, k) => { if (neuNr[v] < 0) { neuNr[v] = P2.length / 3; P2.push(pos0[v * 3], pos0[v * 3 + 1], pos0[v * 3 + 2]); } I2[k] = neuNr[v]; });
console.log(`Form: ${hi.idx.length / 3} → ${I2.length / 3} Dreiecke (Fehler ${(fehler * 100).toFixed(2)} %)`);

// 2. neue Texturlage und umbacken
const uw = unwrapByProjection({ pos: new Float32Array(P2), idx: I2, texSize: TEX, padding: 4 });
const t0 = Date.now(), gb = backen({ lo: uw, hi: { ...hi, pixels: qb.data, width: qb.info.width, height: qb.info.height, kanaele: qb.info.channels }, size: TEX, zelle: 0.01, maxDist: 0.05 });
console.log(`Textur: ${uw.chartCount} Inseln, gebacken in ${((Date.now() - t0) / 1000).toFixed(0)} s, ohne Treffer ${gb.fehlt}`);
const bild = await sharp(Buffer.from(gb.pixels), { raw: { width: TEX, height: TEX, channels: 4 } }).removeAlpha().png().toBuffer();

// 3. neues Netz ins Dokument
const buf = root.listBuffers()[0], acc = (typ, arr) => doc.createAccessor().setType(typ).setArray(arr).setBuffer(buf);
for (const a of prim.listSemantics()) prim.setAttribute(a, null);
prim.setAttribute('POSITION', acc('VEC3', uw.pos)).setAttribute('TEXCOORD_0', acc('VEC2', uw.uv)).setIndices(acc('SCALAR', uw.idx));
tex.setImage(new Uint8Array(bild)).setMimeType('image/png');
mat.setNormalTexture(null).setOcclusionTexture(null).setMetallicRoughnessTexture(null).setMetallicFactor(0).setRoughnessFactor(0.85);

// 4. Flaggen-Aufnäher: Viereck knapp vor der Brust, Textur 1 × 3 Streifen
if (FLAGGE) {
  const { x, y, z, b, h } = FLAGGE, fb = await sharp(Buffer.from([22, 22, 22, 178, 30, 26, 222, 172, 10]), { raw: { width: 1, height: 3, channels: 3 } }).resize(8, 24, { kernel: 'nearest' }).png().toBuffer();
  const fm = doc.createMaterial('flagge').setBaseColorTexture(doc.createTexture('flagge').setImage(new Uint8Array(fb)).setMimeType('image/png')).setMetallicFactor(0).setRoughnessFactor(0.9);
  const fp = doc.createPrimitive().setMaterial(fm)
    .setAttribute('POSITION', acc('VEC3', new Float32Array([x - b / 2, y + h / 2, z, x + b / 2, y + h / 2, z, x + b / 2, y - h / 2, z, x - b / 2, y - h / 2, z])))
    .setAttribute('NORMAL', acc('VEC3', new Float32Array([0, 0, 1, 0, 0, 1, 0, 0, 1, 0, 0, 1])))
    .setAttribute('TEXCOORD_0', acc('VEC2', new Float32Array([0, 0, 1, 0, 1, 1, 0, 1]))).setIndices(acc('SCALAR', new Uint16Array([0, 3, 2, 0, 2, 1])));
  doc.createMesh('flagge').addPrimitive(fp); root.listScenes()[0].addChild(doc.createNode('flagge').setMesh(root.listMeshes().at(-1)));
}
await doc.transform(normals({ overwrite: false }), prune(), textureCompress({ encoder: sharp, targetFormat: 'webp', quality: 82, slots: /baseColor/ }), meshopt({ encoder: MeshoptEncoder, level: 'medium' }));
// Flagge: harte Streifen (nearest) – nach dem Komprimieren Filter setzen
for (const t of root.listTextures()) if (t.getName() === 'flagge') for (const m of root.listMaterials()) if (m.getName() === 'flagge') m.getBaseColorTextureInfo().setMagFilter(9728).setMinFilter(9728);
await io.write(aus, doc);
console.log('geschrieben', aus);

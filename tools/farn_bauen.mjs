// 24.12. Gregor: „Die Farne sehen nicht echt aus.“ Ersetzt den gemalten Farn (Quaternius Fern_1) durch einen gescannten: Poly Haven „Fern 02“ (CC0, Scan Rob Tuytel, Modell
// Rico Cilliers, https://polyhaven.com/a/fern_02), Pflanze „fern_02_b“, vereinfacht, Farbe und Maske in einer WebP-Textur, Farbe leicht ins Winterliche (oliv-braun) gezogen.
// Quelle: ~/code/zombi3d-quellen/farn (fern_02_1k.gltf, fern_02.bin, textures/). Aufruf: node tools/farn_bauen.mjs [Zieldatei]
import fs from 'node:fs'; import path from 'node:path'; import os from 'node:os';
import { NodeIO } from '@gltf-transform/core';
import { ALL_EXTENSIONS } from '@gltf-transform/extensions';
import { dedup, prune, flatten, weld, simplify, meshopt } from '@gltf-transform/functions';
import { MeshoptEncoder, MeshoptDecoder, MeshoptSimplifier } from 'meshoptimizer';
import sharp from 'sharp';
const Q = path.join(os.homedir(), 'code/zombi3d-quellen/farn'), ZIEL = process.argv[2] ?? path.join(path.dirname(new URL(import.meta.url).pathname), '../zombi3d/client/modelle/pflanzen/Fern_1.glb');
const PFLANZE = 'fern_02_b', DREIECKE = 1500, KANTE = 1024, GROESSE = 1.05;   // GROESSE: Durchmesser des Modells in m (Größe je Pflanze 0,8–1,4 in pflanzen.json)
await MeshoptDecoder.ready; await MeshoptEncoder.ready; await MeshoptSimplifier.ready;
const io = new NodeIO().registerExtensions(ALL_EXTENSIONS).registerDependencies({ 'meshopt.decoder': MeshoptDecoder, 'meshopt.encoder': MeshoptEncoder });
// die Rauheitskarte wird nicht gebraucht (und ist nicht geladen): vor dem Lesen aus der Datei nehmen
const j = JSON.parse(fs.readFileSync(path.join(Q, 'fern_02_1k.gltf'), 'utf8')); for (const m of j.materials) { delete m.normalTexture; delete m.pbrMetallicRoughness.metallicRoughnessTexture; m.pbrMetallicRoughness.baseColorTexture.index = 0; }
const bild = j.textures[1].source; j.textures = [{ ...j.textures[1], source: 0 }]; j.images = [j.images[bild]];
const res = { [j.buffers[0].uri]: fs.readFileSync(path.join(Q, j.buffers[0].uri)), [j.images[0].uri]: fs.readFileSync(path.join(Q, j.images[0].uri)) };
const doc = await io.readJSON({ json: j, resources: res }), wurzel = doc.getRoot();
for (const n of wurzel.listNodes()) if (n.getName() !== PFLANZE) n.dispose(); else n.setTranslation([0, 0, 0]);
// Farbe + Maske, Winterton: ein Viertel Richtung Braun, etwas dunkler
const rgb = await sharp(path.join(Q, 'textures/fern_02_diff_1k.jpg')).resize(KANTE, KANTE).removeAlpha().raw().toBuffer(), a = await sharp(path.join(Q, 'textures/fern_02_alpha_1k.png')).resize(KANTE, KANTE).greyscale().raw().toBuffer();
const rgba = Buffer.alloc(KANTE * KANTE * 4); for (let i = 0; i < KANTE * KANTE; i++) { const r = rgb[i * 3], g = rgb[i * 3 + 1], b = rgb[i * 3 + 2], l = 0.3 * r + 0.6 * g + 0.1 * b; rgba[i * 4] = Math.min(255, (r * 0.75 + l * 0.32) * 1.15); rgba[i * 4 + 1] = Math.min(255, (g * 0.75 + l * 0.2) * 1.15); rgba[i * 4 + 2] = Math.min(255, (b * 0.75 + l * 0.09) * 1.15); rgba[i * 4 + 3] = a[i]; }
const mat = wurzel.listMaterials()[0], tx = mat.getBaseColorTexture(); tx.setImage(await sharp(rgba, { raw: { width: KANTE, height: KANTE, channels: 4 } }).webp({ quality: 82, alphaQuality: 90 }).toBuffer()).setMimeType('image/webp').setURI('farn.webp');
mat.setName('Leaves').setAlphaMode('MASK').setAlphaCutoff(0.4).setDoubleSided(true).setRoughnessFactor(0.85).setMetallicFactor(0);
await doc.transform(prune(), dedup(), flatten(), weld());
const pr = wurzel.listMeshes()[0].listPrimitives()[0], pos = pr.getAttribute('POSITION'), v = []; let lo = [1e9, 1e9, 1e9], hi = [-1e9, -1e9, -1e9];
for (let i = 0; i < pos.getCount(); i++) { pos.getElement(i, v); for (let k = 0; k < 3; k++) { lo[k] = Math.min(lo[k], v[k]); hi[k] = Math.max(hi[k], v[k]); } }
const f = GROESSE / Math.max(hi[0] - lo[0], hi[2] - lo[2]); for (let i = 0; i < pos.getCount(); i++) { pos.getElement(i, v); pos.setElement(i, [v[0] * f, (v[1] - lo[1]) * f, v[2] * f]); }
const vor = pr.getIndices().getCount() / 3; await doc.transform(simplify({ simplifier: MeshoptSimplifier, ratio: DREIECKE / vor, error: 0.02, lockBorder: false }));
const nach = pr.getIndices().getCount() / 3; await doc.transform(prune(), meshopt({ encoder: MeshoptEncoder, level: 'medium' }));
await io.write(ZIEL, doc); console.log(`${PFLANZE}: ${vor} → ${nach} Dreiecke, Höhe ${((hi[1] - lo[1]) * f).toFixed(2)} m, ${(fs.statSync(ZIEL).size / 1024).toFixed(0)} KB`);

// 25.12.2026 AK-74 mit Unterlauf-Granatwerfer GP-30 (Gregor): zombi3d/client/modelle/akgp.glb aus der AK des Spiels (ak.glb) und dem „low-poly GP-25“ von D_U (DU1701, Sketchfab, CC BY 4.0).
// Umbau GP-25 → GP-30: Heck gekürzt (die GP-30 ist 276 mm lang statt 323 mm), Stoßplatte weg, Visier von links nach rechts und kürzer; Granate (VOG-25) im Lauf als eigener Knoten `gefechtskopf`.
// node gp30_bauen.mjs [Ausgabeordner]
import fs from 'node:fs'; import path from 'node:path'; import * as THREE from 'three';
import { NodeIO, Document } from '@gltf-transform/core'; import { ALL_EXTENSIONS } from '@gltf-transform/extensions'; import { meshopt, prune, dedup } from '@gltf-transform/functions'; import { MeshoptDecoder, MeshoptEncoder } from 'meshoptimizer';
import { mergeVertices, toCreasedNormals } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
const hier = path.dirname(new URL(import.meta.url).pathname), MODELLE = path.join(hier, '../../zombi3d/client/modelle'), aus = path.resolve(process.argv[2] ?? MODELLE), QUELLE = process.env.HOME + '/code/zombi3d-quellen/gp30/low-poly_gp-25.glb';
await Promise.all([MeshoptDecoder.ready, MeshoptEncoder.ready]); const io = new NodeIO().registerExtensions(ALL_EXTENSIONS).registerDependencies({ 'meshopt.decoder': MeshoptDecoder, 'meshopt.encoder': MeshoptEncoder });
export const LAGE = { x: 0.318, y: 0.0445, mass: 0.1 };   // Ursprung der GP-25 (Lauf auf y 0) im Rahmen der AK; 1 Einheit der Quelle = 10 cm
const FARBE = { stahl: [0.052, 0.054, 0.058, 0.3, 0.46], kunst: [0.04, 0.041, 0.043, 0, 0.68], granate: [0.42, 0.43, 0.42, 0.6, 0.42], kappe: [0.07, 0.075, 0.07, 0.1, 0.5] };
// Bauteile der Quelle: Knoten → [Materialart, Verformung (v) => v | null]
const heck = v => { if (v.x < -0.62) v.x = -0.62 + (v.x + 0.62) * 0.6; return v; }, visier = v => { v.z = -v.z; v.x = 0.62 + (v.x - 0.32) * 0.62; v.y = 0.27 + (v.y - 0.29) * 0.85; return v; };
const TEILE = { Object_7: ['stahl', heck], Object_8: ['stahl'], Object_9: ['kunst', v => { v.x = -0.55 + (v.x + 0.55) * 0.86 + 0.06; v.y *= 0.95; return v; }], Object_11: ['stahl', visier], Object_15: ['stahl'] };
const GRANATE = { Object_4: ['granate', v => { v.x -= 0.86; return v; }], Object_5: ['kappe', v => { v.x -= 0.86; return v; }] };
const q = await io.read(QUELLE), doc = await io.read(path.join(MODELLE, 'ak.glb')), root = doc.getRoot(), buf = root.listBuffers()[0] ?? doc.createBuffer(), szene = root.listScenes()[0], M = new THREE.Matrix4(), v = new THREE.Vector3();
// AK: alles in einen Rahmen, unkomprimiert
for (const n of root.listNodes()) { const m = n.getMesh(); if (!m) continue; M.fromArray(n.getWorldMatrix()); const N = new THREE.Matrix3().getNormalMatrix(M);
  for (const p of m.listPrimitives()) for (const s of p.listSemantics()) { const a = p.getAttribute(s), g = a.getElementSize(), f = new Float32Array(a.getCount() * g), e = []; for (let i = 0; i < a.getCount(); i++) { a.getElement(i, e); if (s === 'POSITION') { v.fromArray(e).applyMatrix4(M).toArray(e); } else if (s === 'NORMAL') v.fromArray(e).applyMatrix3(N).normalize().toArray(e); f.set(e.slice(0, g), i * g); }
    p.setAttribute(s, doc.createAccessor().setType(a.getType()).setArray(f).setBuffer(buf)); }
  n.setMatrix(new THREE.Matrix4().toArray()); }
const mats = {}, stoff = a => mats[a] ??= doc.createMaterial(`akgp_${a === 'granate' ? 'blank' : a === 'kappe' ? 'lack' : a}_gp_${a}`).setBaseColorFactor([...FARBE[a].slice(0, 3), 1]).setMetallicFactor(FARBE[a][3]).setRoughnessFactor(FARBE[a][4]);
const kopf = doc.createNode('gefechtskopf'); szene.addChild(kopf); const knoten = new Map(q.getRoot().listNodes().map(n => [n.getName(), n])); let tri = 0;
for (const [liste, eltern] of [[TEILE, szene], [GRANATE, kopf]]) for (const [name, [art, form]] of Object.entries(liste)) { const n = knoten.get(name); M.fromArray(n.getWorldMatrix());
  for (const p of n.getMesh().listPrimitives()) {
    const a = p.getAttribute('POSITION'), e = [], pos = []; for (let i = 0; i < a.getCount(); i++) { v.fromArray(a.getElement(i, e)).applyMatrix4(M); form?.(v); pos.push(v.x * LAGE.mass + LAGE.x, v.y * LAGE.mass + LAGE.y, v.z * LAGE.mass); }
    let ix = [...p.getIndices().getArray()]; if (form === visier) for (let i = 0; i < ix.length; i += 3) [ix[i + 1], ix[i + 2]] = [ix[i + 2], ix[i + 1]];   // gespiegelt: Umlaufsinn drehen
    let g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setIndex(ix); g = toCreasedNormals(mergeVertices(g, 1e-6), 40 * Math.PI / 180); g = mergeVertices(g, 1e-6); tri += g.index.count / 3;
    const c = new Float32Array(g.attributes.position.count * 4).fill(1), nn = doc.createPrimitive().setMaterial(stoff(art)).setAttribute('POSITION', doc.createAccessor().setType('VEC3').setArray(new Float32Array(g.attributes.position.array)).setBuffer(buf)).setAttribute('NORMAL', doc.createAccessor().setType('VEC3').setArray(new Float32Array(g.attributes.normal.array)).setBuffer(buf))
      .setAttribute('COLOR_0', doc.createAccessor().setType('VEC4').setArray(c).setBuffer(buf)).setIndices(doc.createAccessor().setType('SCALAR').setArray(new Uint32Array(g.index.array)).setBuffer(buf));
    eltern.addChild(doc.createNode('gp30_' + name).setMesh(doc.createMesh('gp30_' + name).addPrimitive(nn)));
  } }
szene.addChild(doc.createNode('muendung_gp').setTranslation([1.6 * LAGE.mass + LAGE.x, LAGE.y, 0]));
for (const n of root.listNodes()) if (n.getName() === 'vorder') n.setTranslation([LAGE.x + 0.022, LAGE.y - 0.012, 0]);   // Stützhand am Granatwerfer
await doc.transform(prune({ keepLeaves: true }), dedup(), meshopt({ encoder: MeshoptEncoder, level: 'high' }));
fs.mkdirSync(aus, { recursive: true }); await io.write(path.join(aus, 'akgp.glb'), doc); console.log('akgp.glb', (fs.statSync(path.join(aus, 'akgp.glb')).size / 1024).toFixed(0), 'kB, GP-30', tri, 'Dreiecke');

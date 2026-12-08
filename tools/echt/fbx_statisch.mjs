// FBX ohne Skelett (z. B. Quaternius „50 Lowpoly Guns“, CC0) → einfache GLB: je Material ein Teilnetz mit Grundfarbe, Weltlage eingebacken, Maße unverändert.
// Aufruf: node fbx_statisch.mjs ein.fbx aus.glb   – oder als Modul: fbxStatisch(pfad) → gltf-transform-Dokument.
// Der FBXLoader braucht three mit examples/jsm: ~/code/zombi3d-quellen/fbxlib/node_modules/three (siehe LIESMICH.txt).
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { Document, NodeIO } from '@gltf-transform/core';
export const FBXLIB = path.join(os.homedir(), 'code/zombi3d-quellen/fbxlib/node_modules/three/');
export async function fbxLaden(datei) {
  globalThis.document ??= { createElementNS: () => ({ addEventListener() {}, removeEventListener() {}, set src(v) {}, style: {} }) };
  globalThis.window ??= globalThis; globalThis.self ??= globalThis;
  const THREE = await import(FBXLIB + 'build/three.module.js'), { FBXLoader } = await import(FBXLIB + 'examples/jsm/loaders/FBXLoader.js');
  const buf = fs.readFileSync(datei), warn = console.warn; console.warn = () => {};
  const obj = new FBXLoader().parse(buf.buffer.slice(buf.byteOffset, buf.byteOffset + buf.byteLength), ''); console.warn = warn;
  obj.updateMatrixWorld(true);
  return { THREE, obj };
}
export async function fbxStatisch(datei) {
  const { THREE, obj } = await fbxLaden(datei);
  const doc = new Document(), buffer = doc.createBuffer(), szene = doc.createScene('Szene'), netz = doc.createMesh(path.basename(datei, '.fbx')), v = new THREE.Vector3(), teile = new Map();   // Materialname → { farbe, P, N }
  obj.traverse(o => {
    if (!o.isMesh) return;
    const g = o.geometry, pos = g.attributes.position, nor = g.attributes.normal, mats = [].concat(o.material), gruppen = g.groups.length ? g.groups : [{ start: 0, count: g.index ? g.index.count : pos.count, materialIndex: 0 }];
    for (const gr of gruppen) {
      const m = mats[gr.materialIndex ?? 0], c = m.color ?? new THREE.Color(1, 1, 1), name = m.name || 'Material';
      if (!teile.has(name)) teile.set(name, { farbe: [c.r, c.g, c.b, 1], P: [], N: [] });
      const { P, N } = teile.get(name);
      for (let i = gr.start; i < gr.start + gr.count; i++) {
        const k = g.index ? g.index.getX(i) : i;
        v.fromBufferAttribute(pos, k).applyMatrix4(o.matrixWorld); P.push(v.x, v.y, v.z);
        v.fromBufferAttribute(nor, k).transformDirection(o.matrixWorld); N.push(v.x, v.y, v.z);
      }
    }
  });
  for (const [name, { farbe, P, N }] of teile) netz.addPrimitive(doc.createPrimitive().setMaterial(doc.createMaterial(name).setBaseColorFactor(farbe).setMetallicFactor(0).setRoughnessFactor(0.7))
    .setAttribute('POSITION', doc.createAccessor().setType('VEC3').setArray(new Float32Array(P)).setBuffer(buffer))
    .setAttribute('NORMAL', doc.createAccessor().setType('VEC3').setArray(new Float32Array(N)).setBuffer(buffer))
    .setIndices(doc.createAccessor().setType('SCALAR').setArray(Uint32Array.from({ length: P.length / 3 }, (_, i) => i)).setBuffer(buffer)));
  szene.addChild(doc.createNode(netz.getName()).setMesh(netz));
  return doc;
}
if (process.argv[1] === new URL(import.meta.url).pathname) await new NodeIO().write(process.argv[3], await fbxStatisch(process.argv[2]));

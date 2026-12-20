// 20.12. G95-Visier: Holo-Visier „EOTech XPS2-1 holographic scope“ von 3DGunsmith (Sketchfab, CC BY 4.0) für die Ego-Ansicht aufbereiten.
// Eingang: das Original-GLB (nicht im Repo, ~/code/zombi3d-quellen/sketchfab/visiere/eotech_xps2.glb). Ausgang: zombi3d/client/modelle/visier/eotech.glb
// Rahmen wie das Ego-Modell (client/visierlinie.mjs): Meter, Lauf +x (vorn), oben +y, rechts +z; Ursprung = hinteres Ende, Unterseite, Mitte.
// Der Leuchtpunkt des Originals fällt weg (das Absehen zeichnet ein Shader „im Unendlichen“); die Gläser bleiben als eigene Netze glas_hinten / glas_vorn.
// 20.12. Gregor: „das innere Loch etwas größer, damit der Rand außen rum nicht mehr so groß ist“: FENSTER = Faktor fürs Fenster (Vorgabe 1,35, Gregors Wahl F2); die Haube wird dazu
// quer zur Blickachse verzerrt (Fenster wächst, Außenkante bleibt, der Rahmen dazwischen wird schmaler). AUS = anderer Zielname (Entwürfe).
// Aufruf: node tools/visier_bauen.mjs [quelle.glb]
import fs from 'node:fs';
import path from 'node:path';
import os from 'node:os';
import { NodeIO } from '@gltf-transform/core';
import { ALL_EXTENSIONS } from '@gltf-transform/extensions';
import { prune, dedup, weld, textureCompress, meshopt, getBounds, transformMesh, flatten, join } from '@gltf-transform/functions';
import { MeshoptEncoder, MeshoptDecoder } from 'meshoptimizer';
import sharp from 'sharp';

const hier = path.dirname(new URL(import.meta.url).pathname);
const QUELLE = process.argv[2] || path.join(os.homedir(), 'code/zombi3d-quellen/sketchfab/visiere/eotech_xps2.glb');
const ZIEL = path.join(hier, '..', 'zombi3d/client/modelle/visier', process.env.AUS || 'eotech.glb'), FENSTER = +(process.env.FENSTER || 1.35);
await MeshoptEncoder.ready; await MeshoptDecoder.ready;
const io = new NodeIO().registerExtensions(ALL_EXTENSIONS).registerDependencies({ 'meshopt.decoder': MeshoptDecoder, 'meshopt.encoder': MeshoptEncoder });
const doc = await io.read(QUELLE), root = doc.getRoot();
await doc.transform(flatten());

// Original: Zentimeter, Länge entlang z (vorn = −z), oben +y. Drehung um y um −90° (−z → +x, +x → +z), dann ×0,01
const zMax = getBounds(root.listScenes()[0]).max[2];
const M = [0, 0, 0.01, 0, 0, 0.01, 0, 0, -0.01, 0, 0, 0, zMax * 0.01, 0, 0, 1];   // Spalten: x' = −z·0,01 + zMax·0,01, y' = y·0,01, z' = x·0,01
const mal = (a, b) => { const o = new Array(16).fill(0); for (let c = 0; c < 4; c++) for (let r = 0; r < 4; r++) for (let k = 0; k < 4; k++) o[c * 4 + r] += a[k * 4 + r] * b[c * 4 + k]; return o; };   // Spaltenweise wie glTF
const NAMEN = { glass_back: 'glas_hinten', glass_front: 'glas_vorn' };
for (const n of root.listNodes()) {
  const me = n.getMesh(); if (!me) continue;
  const roh = n.getName();
  if (roh.startsWith('red_dot')) { n.dispose(); continue; }
  const kurz = Object.keys(NAMEN).find(k => roh.startsWith(k));
  transformMesh(me, mal(M, n.getWorldMatrix())); n.setMatrix([1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1]);
  if (kurz) { n.setName(NAMEN[kurz]); me.setName(NAMEN[kurz]); }
}
// Fenster aufziehen: Abstand zur Fenstermitte als abgerundetes Rechteck (Hochnorm p = 4, 1 = Fensterrand, AUSSEN = Außenkante der Haube);
// innen × FENSTER, zwischen Fensterrand und Außenkante gleitend zurück auf 1 – alle Netze, über die ganze Länge (Tunnel und Gläser wachsen mit)
const FM = { y: 0.0447, hb: 0.0183, hh: 0.0126 }, AUSSEN = 1.45, P = 4;
if (FENSTER !== 1) for (const me of root.listMeshes()) for (const pr of me.listPrimitives()) {
  const a = pr.getAttribute('POSITION'), v = [];
  for (let i = 0; i < a.getCount(); i++) {
    a.getElement(i, v); const qy = (v[1] - FM.y) / FM.hh, qz = v[2] / FM.hb, d = Math.pow(Math.abs(qy) ** P + Math.abs(qz) ** P, 1 / P);
    if (d >= AUSSEN || d < 1e-6) continue;
    const neu = d <= 1 ? d * FENSTER : FENSTER + (AUSSEN - FENSTER) * (d - 1) / (AUSSEN - 1), f = neu / d;
    a.setElement(i, [v[0], FM.y + qy * f * FM.hh, qz * f * FM.hb]);
  }
}
// Gehäuse undurchsichtig (im Original BLEND: falsche Reihenfolge der Teile); die Gläser bekommen im Spiel eigene Stoffe
for (const m of root.listMaterials()) if (m.getName() === 'Scope') { m.setAlphaMode('OPAQUE'); m.setExtension('KHR_materials_transmission', null); }   // Transmission auf dem ganzen Gehäuse: in der Ego-Szene weiß
for (const m of root.listMaterials()) if (m.getName() === 'Red_dot') m.dispose();
await doc.transform(prune(), dedup(), join({ keepNamed: true }), weld(),
  textureCompress({ encoder: sharp, targetFormat: 'webp', resize: [1024, 1024], quality: 82 }), prune(), meshopt({ encoder: MeshoptEncoder, level: 'medium' }));
fs.mkdirSync(path.dirname(ZIEL), { recursive: true });
await io.write(ZIEL, doc);
const b = getBounds(root.listScenes()[0]);
console.log(path.basename(ZIEL), 'Fenster ×' + FENSTER, (fs.statSync(ZIEL).size / 1024 | 0) + ' KB', 'min', b.min.map(v => v.toFixed(4)).join(' '), 'max', b.max.map(v => v.toFixed(4)).join(' '));
for (const n of root.listNodes()) if (n.getMesh() && /glas/.test(n.getName())) { const g = getBounds(n); console.log(n.getName(), g.min.map(v => v.toFixed(4)).join(' '), '|', g.max.map(v => v.toFixed(4)).join(' ')); }

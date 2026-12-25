// Fernstufen der Fahrzeugmodelle (0.45.0): zombi3d/client/modelle/fahrzeuge/<art>.glb → <art>_lod.glb (Karosserie ≤ ~3000 Dreiecke, Texturen 256 px).
// Der Client (client/weltobjekte.mjs) zeichnet geparkte Autos jenseits von 40 m (niedrig: 22 m) mit dieser Fassung. Aufruf: node tools/fahrzeuge_lod.mjs [art …]
// Die Knotennamen (rad_…, turm, rohr) bleiben, damit teile() die Räder wie beim Original zusammenfasst; vereinfacht wird mit meshopt (gltf-transform simplify).
import fs from 'node:fs';
import path from 'node:path';
import { NodeIO } from '@gltf-transform/core';
import { ALL_EXTENSIONS } from '@gltf-transform/extensions';
import { weld, simplify, normals, prune, dedup, meshopt, textureCompress, getBounds } from '@gltf-transform/functions';
import { MeshoptEncoder, MeshoptDecoder, MeshoptSimplifier } from 'meshoptimizer';
import sharp from 'sharp';
import { stuecke } from './fahrzeug_teile.mjs';

const DIR = path.join(path.dirname(new URL(import.meta.url).pathname), '../zombi3d/client/modelle/fahrzeuge'), ZIEL = 3000;
const io = new NodeIO().registerExtensions(ALL_EXTENSIONS).registerDependencies({ 'meshopt.decoder': MeshoptDecoder, 'meshopt.encoder': MeshoptEncoder });
const FEIN = { boxer: { ziel: 13000, fehler: 0.004 }, lada: { ziel: 3000, fehler: 0.25, klein: 0.6 } };   // 0.99.393 Lada: viele lose Kleinteile (Zierleisten, Innenraum), die sich nicht zusammenfassen lassen   // 0.99.146 Boxer: Radnaben und Radkästen gehören zur Karosserie und wurden zu grob
await MeshoptDecoder.ready; await MeshoptEncoder.ready; await MeshoptSimplifier.ready;
const dreiecke = doc => doc.getRoot().listMeshes().reduce((n, m) => n + m.listPrimitives().reduce((k, p) => k + (p.getIndices()?.getCount() ?? p.getAttribute('POSITION').getCount()) / 3, 0), 0);
const arten = process.argv.length > 2 ? process.argv.slice(2) : fs.readdirSync(DIR).filter(f => f.endsWith('.glb') && !f.includes('_lod') && !f.startsWith('wrack') && f !== 'bus.glb').map(f => f.slice(0, -4));   // 24.12. Bus: tools/bus_bauen.mjs lod
for (const art of arten) {
  const doc = await io.read(path.join(DIR, art + '.glb')), vor = dreiecke(doc), b0 = getBounds(doc.getRoot().listScenes()[0]);
  // 0.99.146 Räder bleiben, wie sie sind (je Rad nur ~100 Dreiecke; vereinfacht wurden sie eckig – Gregor: „beim Boxer die Räder verbessern“): vorher merken, nachher zurücksetzen
  const raeder = [];
  for (const m of doc.getRoot().listMeshes()) if (/^(rad|abzeichen)/.test(m.getName())) for (const p of m.listPrimitives())
    raeder.push({ p, idx: p.getIndices()?.getArray().slice() ?? null, attr: p.listSemantics().map(sem => { const c = p.getAttribute(sem); return { sem, typ: c.getType(), norm: c.getNormalized(), feld: c.getArray().slice(), puffer: c.getBuffer() }; }) });
  // FEIN.klein: in der Ferne lose Stücke mit kleinerer Raumdiagonale (m) weglassen (nicht an den Rädern)
  if (FEIN[art]?.klein) for (const n of doc.getRoot().listNodes()) if (n.getMesh() && !/^rad/.test(n.getName())) for (const p of n.getMesh().listPrimitives()) {
    const bleibt = stuecke(p, n.getWorldMatrix()).filter(c => Math.hypot(...[0, 1, 2].map(i => c.max[i] - c.min[i])) >= FEIN[art].klein).flatMap(c => c.ix);
    if (bleibt.length) p.setIndices(doc.createAccessor().setType('SCALAR').setArray(new Uint32Array(bleibt)).setBuffer(p.getIndices().getBuffer())); else p.dispose();
  }
  for (const m of doc.getRoot().listMeshes()) for (const p of m.listPrimitives()) { p.setAttribute('NORMAL', null); p.setAttribute('TANGENT', null); }
  // Gebackene Eckfarben (Ziele, Werkstoff `lack`, tools/fahrzeuge_bauen.mjs backen()): für die Ferne grob runden (sRGB-Stufen à 40), sonst trennen Farbnähte jedes Dreieck
  for (const m of doc.getRoot().listMeshes()) for (const p of m.listPrimitives()) {
    const c = p.getAttribute('COLOR_0'); if (!c || p.getMaterial()?.getName() !== 'lack') continue;
    const a = new Float32Array(c.getCount() * 4);
    for (let i = 0; i < c.getCount(); i++) { const e = c.getElement(i, []); a.set([0, 1, 2].map(k => Math.pow(Math.round(Math.pow(e[k], 1 / 2.2) * 255 / 40) * 40 / 255, 2.2)).concat(e[3] ?? 1), i * 4); }
    p.setAttribute('COLOR_0', doc.createAccessor().setType('VEC4').setArray(a).setBuffer(c.getBuffer()));
  }   // harte Kanten trennen sonst jedes Dreieck vom Nachbarn: nichts ließe sich zusammenfassen; glatte Normalen kommen danach neu
  await doc.transform(weld(), simplify({ simplifier: MeshoptSimplifier, ratio: Math.min(1, (FEIN[art]?.ziel ?? ZIEL) / vor), error: FEIN[art]?.fehler ?? 0.25, lockBorder: false }), normals({ overwrite: true }));
  for (const r of raeder) {
    for (const sem of r.p.listSemantics()) r.p.setAttribute(sem, null);
    for (const a of r.attr) r.p.setAttribute(a.sem, doc.createAccessor().setType(a.typ).setNormalized(a.norm).setArray(a.feld).setBuffer(a.puffer));
    if (r.idx) r.p.setIndices(doc.createAccessor().setType('SCALAR').setArray(r.idx).setBuffer(r.attr[0].puffer));
  }
  await doc.transform(prune(), dedup(),
    textureCompress({ encoder: sharp, targetFormat: 'webp', resize: [256, 256] }));
  await doc.transform(meshopt({ encoder: MeshoptEncoder, level: 'high' }));
  const nach = dreiecke(doc), b1 = getBounds(doc.getRoot().listScenes()[0]), d = b0.min.concat(b0.max).map((v, i) => Math.abs(v - b1.min.concat(b1.max)[i])).reduce((a, c) => Math.max(a, c), 0);
  await io.write(path.join(DIR, art + '_lod.glb'), doc);
  console.log(art.padEnd(10), Math.round(vor), '→', Math.round(nach), 'Dreiecke,', Math.round(fs.statSync(path.join(DIR, art + '_lod.glb')).size / 1024), 'KB, Rahmenabweichung', d.toFixed(3), 'm');
}

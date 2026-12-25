// Baut Waffen-GLB für Zombi3D aus Sketchfab-Modellen (CC BY 4.0): flachbacken, ausrichten (Lauf/Klinge +x, oben +y, rechts +z; Ursprung = Griffpunkt der Waffenhand),
// auf Originallänge skalieren, Texturen ≤ 512 px (nur Farbe), Marker-Knoten `muendung`, `vorder` (Stützhand), `griff` setzen. Maße (m) im Waffenrahmen stehen in WAFFEN.
// Aufruf: node waffen_bauen.mjs <schlüssel…|alle> [ausgabe]    (Ausgabe Standard: ../../zombi3d/client/modelle)
import fs from 'node:fs';
import path from 'node:path';
import * as THREE from 'three';
import sharp from 'sharp';
import { NodeIO } from '@gltf-transform/core';
import { ALL_EXTENSIONS } from '@gltf-transform/extensions';
import { prune, dedup, join, weld, metalRough, meshopt, simplify, simplifyPrimitive } from '@gltf-transform/functions';
import { toCreasedNormals } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { MeshoptEncoder, MeshoptDecoder, MeshoptSimplifier } from 'meshoptimizer';
import { flach } from './waffe_flach.mjs';
import { fbxStatisch } from './fbx_statisch.mjs';
import { aoBacken } from './ao_backen.mjs';
import { g28Anbau } from './g28_anbau.mjs';
const SK = (process.env.HOME + '/code/zombi3d-quellen/sketchfab/'), quelle = nr => SK + nr + '/' + fs.readdirSync(SK + nr).find(f => f.endsWith('.glb'));
// nr = Katalognummer; vorn/oben = Quellachsen für Lauf (Klinge) und oben (z. B. '+x', '-y'); laenge (m) gesamt entlang des Laufs; griff = [Anteil von hinten, Anteil von unten] des Griffpunkts;
// muendungY = Anteil von unten (Höhe der Laufmitte); vorder = [x, y] Stützhand im Waffenrahmen relativ zum Griffpunkt (m); nur = Netzname-Teil (bei Packs)
export const WAFFEN = {
  pistole:         { nr: 'W1', vorn: '-x', oben: '+y', laenge: 0.216, griff: [0.2, 0.45], muendungY: 0.8, vorder: [0.05, -0.02] },
  // seit E5: Sturmgewehr mit Pistolengriff und Vorderschaft (Quaternius „50 Lowpoly Guns“, AssaultRifle2_1, CC0; FBX über fbx_statisch.mjs) statt des Bullpup-Gewehrs FAMAS (W8)
  // 0.99.5 Gregor: „G95 als Ersatz für das Gewehr“ – „low-poly G95 A1“ von D_U (DU1701), Sketchfab, CC BY 4.0; Farben wie das echte G95 A1: RAL 8000 (Gehäuse, Handschutz),
  // hellere Sand-Kunststoffteile (Schaft, Griff, Magazin), Lauf/Kleinteile dunkelgrau; loses Magazin und Patronen daneben entfernt (weg)
  gewehr:          { gltf: 'low-poly_g95_a1', vorn: '+x', oben: '+y', laenge: 0.92, griff: [0.307, 0.476], muendungY: 0.718, vorder: [0.293, 0.041], anteil: 0.35, kanten: 0.003,
                     weg: c => (c[0] > 0.2 && c[1] < -0.2) || (c[0] < -0.9 && c[0] > -1.9 && c[1] > 0.6),   // 0.99.7 Gregor „Kimme stört“: Klappkimme hinten (x −1,7…−1,0, bis 0,97 hoch) weg, Korn bleibt
                     teile: { ral8k: [0.2, 0.14, 0.045, 'kunst'], goldy_pol: [0.26, 0.19, 0.085, 'kunst'], 'h-190': [0.06, 0.062, 0.066, 'stahl'], stell: [0.11, 0.112, 0.118, 'stahl'],
                              polymer: [0.03, 0.031, 0.033, 'kunst'], polycarbonate: [0.25, 0.24, 0.2, 'glas'], material_0: [0.07, 0.072, 0.076, 'stahl'],
                              brass: [0.78, 0.55, 0.2, 'messing'], copper: [0.62, 0.34, 0.17, 'kupfer'] } },
  gewehr_alt:      { fbx: 'modelle/quaternius-50-lowpoly-guns/AssaultRifle2_1.fbx', vorn: '+x', oben: '+y', laenge: 0.84, griff: [0.305, 0.42], muendungY: 0.765, vorder: [0.29, 0.085],
                     farben: { Main: [0.07, 0.075, 0.08], MainDark: [0.04, 0.042, 0.045], MainLight: [0.11, 0.115, 0.12], Metal: [0.16, 0.165, 0.175], DarkMetal: [0.09, 0.093, 0.1], DarkWood: [0.2, 0.13, 0.08] } },   // farben: Grundfarbe je Materialname (die FBX-Farben sind fast schwarz)
  schrot:          { nr: 'W9', vorn: '+z', oben: '+y', laenge: 1.0, griff: [0.31, 0.4], muendungY: 0.7, vorder: [0.41, -0.02] },
  messer:          { nr: 'M2', vorn: '-x', oben: '+y', laenge: 0.28, griff: [0.2, 0.5], nahkampf: true },
  fleischermesser: { nr: 'M3', vorn: '-x', oben: '+y', laenge: 0.30, griff: [0.15, 0.5], nahkampf: true },
  schlaeger:       { nr: 'B1', vorn: '-x', oben: '+y', laenge: 0.86, griff: [0.1, 0.5], nahkampf: true, nur: 'Baseball_Bat007' },
  // Gefecht: Waffen der erfundenen Armee und Panzerabwehr (Sketchfab CC BY 4.0 unter sketchfab/gefecht/; AK aus Quaternius „50 Lowpoly Guns“, CC0)
  ak:              { fbx: 'modelle/quaternius-50-lowpoly-guns/AssaultRifle_2.fbx', vorn: '+x', oben: '+y', laenge: 0.88, griff: [0.34, 0.4], muendungY: 0.72, vorder: [0.29, 0.08],
                     teile: { Wood: [0.26, 0.095, 0.035, 'holz'], DarkWood: [0.17, 0.06, 0.025, 'holz'], Black: [0.045, 0.047, 0.05, 'kunst'], DarkMetal: [0.04, 0.042, 0.046, 'stahl'], Metal: [0.075, 0.078, 0.085, 'stahl'] } },
  // 12.12. Gregor: G22 (Accuracy International AWM .338 LM) – „AWM Sniper Weapon“ von fauzan_3d (@mbooo1), Sketchfab, CC BY 4.0, mit Zielfernrohr; ausgeklapptes Zweibein weg
  scharf:          { glb: process.env.HOME + '/code/zombi3d-quellen/g22/awm_sniper_weapon.glb', vorn: '-z', oben: '+y', laenge: 1.23, griff: [0.27, 0.28], muendungY: 0.56, vorder: [0.38, 0.03], anteil: 0.5, pbr: true,
                     masseOhne: c => c[2] > -0.95 && c[2] < -0.68 && c[1] < -0.05 },   // Zweibein bleibt (12.12.): client/zweibein.mjs klappt es ein und im Liegen aus; masseOhne: zählt nicht für Höhe/Griffpunkt (sonst rutscht die Waffe in der Hand nach oben)
  scharf_alt:      { fbx: 'modelle/quaternius-50-lowpoly-guns/SniperRifle_2.fbx', vorn: '+x', oben: '+y', laenge: 1.2, griff: [0.33, 0.4], muendungY: 0.62, vorder: [0.3, 0.06],
                     teile: { Wood: [0.13, 0.15, 0.07, 'kunst'], DarkWood: [0.08, 0.095, 0.045, 'kunst'], Black: [0.045, 0.047, 0.05, 'kunst'], DarkMetal: [0.04, 0.042, 0.046, 'stahl'], Metal: [0.075, 0.078, 0.085, 'stahl'],
                              Main: [0.15, 0.17, 0.085, 'kunst'], MainDark: [0.075, 0.09, 0.045, 'kunst'], MainLight: [0.2, 0.22, 0.12, 'kunst'] } },
  // teile: Materialname → [r, g, b (linear), Materialart aus ART]; Zuordnung per Materialkarte (je Material rot hervorgehoben) geprüft
  mg3:             { gltf: 'mg_3_low-poly', vorn: '+z', oben: '+y', laenge: 1.22, griff: [0.28, 0.35], muendungY: 0.62, vorder: [0.3, 0.02], anteil: 0.45,
                     teile: { MG_3_1_Material_1: [0.06, 0.061, 0.064, 'stahl'], MG_3_1_Material_2: [0.02, 0.021, 0.023, 'stahl'], MG_3_1_Material_3: [0.32, 0.32, 0.33, 'blank'],
                              MG_3_1_Material_4: [0.035, 0.036, 0.038, 'kunst'], MG_3_1_Material_5: [0.03, 0.03, 0.03, 'gummi'], MG_3_1_Material_6: [0.3, 0.3, 0.31, 'blank'],
                              '7.6251mm_Round_1_Material_1': [0.78, 0.55, 0.2, 'messing'], '7.6251mm_Round_1_Material_2': [0.05, 0.048, 0.045, 'stahl'],
                              '7.6251mm_Round_1_Material_3': [0.04, 0.04, 0.042, 'stahl'], '7.6251mm_Round_1_Material_4': [0.62, 0.34, 0.17, 'kupfer'] } },
  // 21.12. Gregor „Wir brauchen das MG5“: „low-poly HK MG5“ von D_U (DU1701), Sketchfab, CC BY 4.0; Farben wie das G95 (RAL 8000, Sand, Stahl). ohne: lose Patronen und der danebenstehende
  // Munitionskasten; eigen: Zweibein als eigenes Netz (client/zweibein.mjs klappt es aus); masseOhne: Kasten links am Gehäuse und Ladehebel zählen nicht für die Mitte
  mg5:             { glb: process.env.HOME + '/code/zombi3d-quellen/mg5/low-poly_hk_mg5.glb', vorn: '+x', oben: '+y', laenge: 1.16, griff: [0.274, 0.297], muendungY: 0.707, vorder: [0.345, 0.03], anteil: 0.45, kanten: 0.002,
                     ohne: ['Object_4', 'Object_5', 'Object_7', 'Object_9', 'Object_11', 'Object_12', 'Object_13', 'Object_64', 'Object_65', 'Object_66', 'Object_67'], eigen: { Object_69: 'zweibein' }, masseOhne: c => Math.abs(c[2]) > 0.3,
                     teile: { 'v-172': [0.2, 0.14, 0.045, 'kunst'], 'v-172_polymer': [0.24, 0.172, 0.075, 'kunst'], 'h-267': [0.17, 0.12, 0.045, 'kunst'], 'h-190': [0.06, 0.062, 0.066, 'stahl'], zweibein: [0.058, 0.06, 0.064, 'stahl'],
                              stell: [0.14, 0.142, 0.148, 'stahl'], polymer: [0.03, 0.031, 0.033, 'kunst'], olive: [0.085, 0.1, 0.04, 'lack'], tritium: [0.5, 0.55, 0.45, 'kunst'], brass: [0.78, 0.55, 0.2, 'messing'], copper: [0.62, 0.34, 0.17, 'kupfer'] } },
  // 25.12. Gregor: „G28 für die BW“ – „low-poly HK MR762“ von D_U (DU1701), Sketchfab, CC BY 4.0 (zivile Fassung desselben Gewehrs); loses Magazin, Patronen und das kleine Zielfernrohr weg,
  // eigene Anbauteile (g28_anbau.mjs); Farben wie das echte: RAL 8000, Magazin und Lauf dunkel. eigen gibt den Bauteilen eigene Materialnamen für teile
  g28:             { glb: process.env.HOME + '/code/zombi3d-quellen/g28/low-poly_hk_mr762.glb', vorn: '+x', oben: '+y', laenge: 1.0, griff: [0.335, 0.42], muendungY: 0.79, vorder: [0.27, 0.05], anteil: 0.5, kanten: 0.002,
                     ohne: ['Object_17', 'Object_18', 'Object_20', 'Object_40', 'Object_41'], anbau: g28Anbau, rund: /optik$|linse/, masseOhne: c => c[1] > 0.4 || Math.abs(c[2]) > 0.26 || (c[0] > 1 && c[1] < -0.26),
                     eigen: { Object_4: 'klein', Object_6: 'klein', Object_8: 'klein', Object_10: 'verschluss', Object_12: 'lauf', Object_13: 'lauf', Object_15: 'magazin', Object_22: 'schaft', Object_23: 'kappe', Object_25: 'schaft', Object_27: 'klein',
                              Object_29: 'gehaeuse', Object_31: 'klein', Object_33: 'gehaeuse', Object_35: 'klein', Object_36: 'klein', Object_38: 'handschutz', Object_43: 'lauf' },
                     teile: { klein: [0.034, 0.034, 0.035, 'eloxal'], verschluss: [0.3, 0.3, 0.31, 'blank'], lauf: [0.045, 0.046, 0.05, 'stahl'], magazin: [0.035, 0.036, 0.038, 'kunst'], schaft: [0.25, 0.182, 0.08, 'kunst'], kappe: [0.03, 0.03, 0.031, 'gummi'],
                              gehaeuse: [0.2, 0.14, 0.047, 'lack'], handschutz: [0.215, 0.152, 0.055, 'lack'], optik: [0.2, 0.142, 0.052, 'lack'], optik_dunkel: [0.03, 0.03, 0.031, 'eloxal'], linse: [0.03, 0.06, 0.09, 'glas'], wange: [0.26, 0.19, 0.085, 'kunst'],
                              stahl: [0.055, 0.057, 0.06, 'stahl'], zweibein: [0.05, 0.052, 0.056, 'stahl'] } },
  pkm:             { gltf: 'low-poly_pkm', vorn: '+x', oben: '+y', laenge: 1.17, griff: [0.28, 0.45], muendungY: 0.68, vorder: [0.32, 0.03],
                     teile: { Material: [0.065, 0.068, 0.078, 'stahl'], 'Material.006': [0.05, 0.052, 0.058, 'stahl'], 'Material.007': [0.3, 0.3, 0.31, 'blank'], 'Material.013': [0.3, 0.3, 0.31, 'blank'],
                              'Material.008': [0.09, 0.092, 0.1, 'stahl'], 'Material.012': [0.075, 0.078, 0.088, 'stahl'], 'Material.014': [0.09, 0.092, 0.1, 'stahl'],
                              'Material.011': [0.78, 0.55, 0.2, 'messing'], 'Material.001': [0.78, 0.55, 0.2, 'messing'], 'Material.003': [0.62, 0.34, 0.17, 'kupfer'], 'Material.002': [0.05, 0.048, 0.045, 'stahl'],
                              'Material.010': [0.085, 0.1, 0.04, 'lack'], 'Material.009': [0.065, 0.08, 0.032, 'lack'],
                              'Material.005': [0.24, 0.085, 0.035, 'holz'], 'Material.004': [0.15, 0.04, 0.028, 'bakelit'] } },
  panzerfaust:     { gltf: 'low-poly_panzerfaust_3', vorn: '+x', oben: '+y', laenge: 1.2, griff: [0.45, 0.35], muendungY: 0.72, vorder: [0.22, -0.02],
                     teile: { Material: [0.075, 0.09, 0.05, 'lack'], 'Material.007': [0.085, 0.1, 0.055, 'lack'], 'Material.008': [0.075, 0.09, 0.05, 'lack'], 'Material.009': [0.075, 0.09, 0.05, 'lack'],
                              'Material.004': [0.05, 0.055, 0.045, 'kunst'], 'Material.005': [0.035, 0.036, 0.038, 'kunst'], 'Material.006': [0.035, 0.036, 0.038, 'kunst'], 'Material.001': [0.03, 0.031, 0.033, 'kunst'],
                              'Material.012': [0.06, 0.065, 0.06, 'kunst'], 'Material.013': [0.06, 0.065, 0.06, 'kunst'], 'Material.002': [0.25, 0.25, 0.26, 'blank'], 'Material.003': [0.25, 0.25, 0.26, 'blank'],
                              'Material.010': [0.05, 0.052, 0.058, 'stahl'], 'Material.011': [0.03, 0.035, 0.045, 'stahl'], 'Material.014': [0.1, 0.25, 0.32, 'glas'] } },
  rpg7:            { gltf: 'rpg-7', vorn: '+z', oben: '+y', laenge: 1.34, griff: [0.575, 0.35], muendungY: 0.68, vorder: [-0.15, 0], pbr: true },   // pbr: Normal- und Metall/Rau-Texturen der Quelle behalten
  stinger:         { gltf: 'fim-92_stinger', vorn: '+x', oben: '+y', laenge: 1.35, griff: [0.39, 0.3], muendungY: 0.7, vorder: [0.22, 0], weg: p => p[0] < -0.048, ton: [0.55, 0.42, 0.5] },   // weg: Dreiecke der lose daneben liegenden Rakete (Quellkoordinaten)
};
// Materialarten (Metallanteil, Rauheit) für teile
const ART = { stahl: [0.3, 0.46], blank: [0.9, 0.3], holz: [0, 0.58], bakelit: [0, 0.38], kunst: [0, 0.68], gummi: [0, 0.9], lack: [0.08, 0.55], messing: [1, 0.28], kupfer: [1, 0.32], glas: [0.3, 0.06], eloxal: [0, 0.72] };
const ach = { x: 0, y: 1, z: 2 }, vek = s => { const v = [0, 0, 0]; v[ach[s[1]]] = s[0] === '-' ? -1 : 1; return new THREE.Vector3(...v); };
const arg = process.argv.slice(2), aus = path.resolve(arg[1] ?? path.join(path.dirname(new URL(import.meta.url).pathname), '../../zombi3d/client/modelle'));
await Promise.all([MeshoptEncoder.ready, MeshoptDecoder.ready, MeshoptSimplifier.ready]);
const io = new NodeIO().registerExtensions(ALL_EXTENSIONS).registerDependencies({ 'meshopt.encoder': MeshoptEncoder, 'meshopt.decoder': MeshoptDecoder });
async function bauen(name) {
  const W = WAFFEN[name], doc = W.fbx ? await fbxStatisch((process.env.HOME + '/code/zombi3d-quellen/') + W.fbx) : await io.read(W.glb ? W.glb : W.gltf ? SK + 'gefecht/' + W.gltf + '/scene.gltf' : quelle(W.nr)), root = doc.getRoot();
  if (W.nur) for (const n of root.listNodes()) if (n.getMesh() && !n.getName().includes(W.nur) && !(n.getParentNode()?.getName() ?? '').includes(W.nur) && !n.getMesh().getName().includes(W.nur)) { /* unten: Knoten, deren Name nicht passt, entfernen */ n.setMesh(null); }
  if (W.ohne) for (const n of root.listNodes()) if (W.ohne.includes(n.getName())) n.setMesh(null);
  if (W.eigen) for (const n of root.listNodes()) if (W.eigen[n.getName()] && n.getMesh()) for (const q of n.getMesh().listPrimitives()) q.setMaterial(q.getMaterial().clone().setName(W.eigen[n.getName()]));   // eigenes Material = eigenes Netz nach join()
  W.anbau?.(doc);
  await doc.transform(metalRough());
  flach(doc); await doc.transform(prune());
  if (W.weg) {
    for (const m of root.listMeshes()) for (const p of m.listPrimitives()) {
      const pos = p.getAttribute('POSITION'), ix = p.getIndices(), n = ix ? ix.getCount() : pos.getCount(), idx = i => ix ? ix.getScalar(i) : i, bleibt = [];
      for (let i = 0; i + 2 < n; i += 3) { const t = [idx(i), idx(i + 1), idx(i + 2)], c = [0, 0, 0]; for (const v of t) pos.getElement(v, []).forEach((x, k) => c[k] += x / 3); if (!W.weg(c)) bleibt.push(...t); }
      if (!bleibt.length) { p.dispose(); continue; }
      const neu = new Map(), alt = [], neuIx = bleibt.map(v => { let k = neu.get(v); if (k === undefined) { neu.set(v, k = alt.length); alt.push(v); } return k; });
      for (const s of p.listSemantics()) { const a = p.getAttribute(s), g = a.getElementSize(), f = new Float32Array(alt.length * g); alt.forEach((v, i) => f.set(a.getElement(v, []), i * g)); p.setAttribute(s, doc.createAccessor().setType(a.getType()).setArray(f).setBuffer(root.listBuffers()[0])); }
      p.setIndices(doc.createAccessor().setType('SCALAR').setArray(new Uint32Array(neuIx)).setBuffer(root.listBuffers()[0]));
    }
    for (const k of root.listNodes()) if (k.getMesh() && !k.getMesh().listPrimitives().length) k.dispose();
    await doc.transform(prune());
  }
  // Ausrichtung: Quelle → Waffenrahmen
  const vx = vek(W.vorn), vy = vek(W.oben), vz = new THREE.Vector3().crossVectors(vx, vy), R = new THREE.Matrix4().makeBasis(vx, vy, vz).transpose();
  const prims = root.listMeshes().flatMap(m => m.listPrimitives()), tmp = new THREE.Vector3(), mn = new THREE.Vector3(1e9, 1e9, 1e9), mx = new THREE.Vector3(-1e9, -1e9, -1e9);
  for (const p of prims) { const pos = p.getAttribute('POSITION'), a = pos.getArray(); for (let i = 0; i < a.length; i += 3) { if (W.masseOhne?.([a[i], a[i + 1], a[i + 2]])) continue; tmp.set(a[i], a[i + 1], a[i + 2]).applyMatrix4(R); mn.min(tmp); mx.max(tmp); } }
  const s = W.laenge / (mx.x - mn.x), g = new THREE.Vector3(mn.x + W.griff[0] * (mx.x - mn.x), mn.y + W.griff[1] * (mx.y - mn.y), (mn.z + mx.z) / 2);
  for (const p of prims) {
    const pos = p.getAttribute('POSITION'), a = pos.getArray(), nor = p.getAttribute('NORMAL'), na = nor?.getArray();
    for (let i = 0; i < a.length; i += 3) { tmp.set(a[i], a[i + 1], a[i + 2]).applyMatrix4(R).sub(g).multiplyScalar(s); a.set([tmp.x, tmp.y, tmp.z], i); if (na) { tmp.set(na[i], na[i + 1], na[i + 2]).applyMatrix4(new THREE.Matrix4().extractRotation(R)); na.set([tmp.x, tmp.y, tmp.z], i); } }
    pos.setArray(a); if (nor) nor.setArray(na);
  }
  const hoch = (mx.y - mn.y) * s, vorneX = (mx.x - g.x) * s, hintenX = (mn.x - g.x) * s, untenY = (mn.y - g.y) * s;
  // Texturen: nur Farbe, ≤ 512 px, JPEG
  for (const m of root.listMaterials()) {
    m.setMetallicFactor(0).setRoughnessFactor(0.6).setOcclusionTexture(null).setEmissiveTexture(null).setEmissiveFactor([0, 0, 0]);
    if (W.pbr) { m.setMetallicFactor(1).setRoughnessFactor(1); for (const t of [m.getNormalTexture(), m.getMetallicRoughnessTexture()]) if (t) t.setImage(await sharp(Buffer.from(t.getImage())).resize(512, 512, { fit: 'inside', withoutEnlargement: true }).removeAlpha().jpeg({ quality: 82, mozjpeg: true }).toBuffer()).setMimeType('image/jpeg'); }
    else m.setMetallicRoughnessTexture(null).setNormalTexture(null);
    const tl = W.teile?.[m.getName()]; if (tl) { const [mt, rh] = ART[tl[3]]; m.setBaseColorFactor([tl[0], tl[1], tl[2], 1]).setMetallicFactor(mt).setRoughnessFactor(rh); m.setName(name + '_' + tl[3] + '_' + m.getName()); }
    const fb = W.farben?.[m.getName()]; if (fb) m.setBaseColorFactor([...fb, 1]);
    const bf = m.getBaseColorFactor(); if (!tl && !fb && !m.getBaseColorTexture() && bf[0] + bf[1] + bf[2] < 0.24) m.setBaseColorFactor(W.teile ? [0.075, 0.09, 0.05, 1] : [0.17, 0.18, 0.19, 1]);   // reines Schwarz (FAMAS) wirkt im Spiel als Silhouette; mit teile: nicht zugeordnete Reste oliv
    if (W.ton) m.setBaseColorFactor([...W.ton, 1]);
    const t = m.getBaseColorTexture(); if (t) t.setImage(await sharp(Buffer.from(t.getImage())).removeAlpha().resize(512, 512, { fit: 'inside', withoutEnlargement: true }).jpeg({ quality: 80, mozjpeg: true }).toBuffer()).setMimeType('image/jpeg');
  }
  await doc.transform(weld(), join(), dedup(), prune());
  if (W.kanten) {   // 0.99.5 harte Kanten verhindern das Vereinfachen: Normalen weg, verschweißen, vereinfachen, dann flach schattiert neu (wie Lowpoly-Waffen)
    for (const p of root.listMeshes().flatMap(m => m.listPrimitives())) p.setAttribute('NORMAL', null);
    if (W.rund) { await doc.transform(weld()); for (const p of root.listMeshes().flatMap(m => m.listPrimitives())) if (!W.rund.test(p.getMaterial()?.getName() ?? '')) simplifyPrimitive(p, { simplifier: MeshoptSimplifier, ratio: W.anteil, error: W.kanten }); }   // rund: diese Teile nicht vereinfachen
    else await doc.transform(weld(), simplify({ simplifier: MeshoptSimplifier, ratio: W.anteil, error: W.kanten }));
    for (const p of root.listMeshes().flatMap(m => m.listPrimitives())) {   // Normalen mit Knickwinkel 35°: Rundungen glatt, Kanten hart (three.js toCreasedNormals)
      const geo = new THREE.BufferGeometry(); geo.setAttribute('position', new THREE.BufferAttribute(p.getAttribute('POSITION').getArray().slice(), 3)); geo.setIndex(new THREE.BufferAttribute(p.getIndices().getArray().slice(), 1));
      const k = toCreasedNormals(geo, 35 * Math.PI / 180), buf = root.listBuffers()[0];
      p.setAttribute('POSITION', doc.createAccessor().setType('VEC3').setArray(new Float32Array(k.attributes.position.array)).setBuffer(buf));
      p.setAttribute('NORMAL', doc.createAccessor().setType('VEC3').setArray(new Float32Array(k.attributes.normal.array)).setBuffer(buf));
      p.setIndices(doc.createAccessor().setType('SCALAR').setArray(Uint32Array.from({ length: k.attributes.position.count }, (_, i) => i)).setBuffer(buf));
    }
    await doc.transform(weld(), prune());
  } else if (W.anteil) await doc.transform(simplify({ simplifier: MeshoptSimplifier, ratio: W.anteil, error: 0.02 }));
  if (W.teile || W.pbr) aoBacken(doc, { weite: 0.05 * W.laenge, staerke: 0.85 });   // Umgebungsverdunkelung in die Eckpunktfarben (Ritzen, Innenkanten)
  const szene = root.listScenes()[0];
  const marker = (n, p) => szene.addChild(doc.createNode(n).setTranslation(p));
  marker('griff', [0, 0, 0]);
  if (W.vorder) { marker('muendung', [vorneX, untenY + W.muendungY * hoch, 0]); marker('vorder', [W.vorder[0], W.vorder[1], 0]); }
  szene.setExtras({ zombi3d: { laenge: W.laenge, vorneX: +vorneX.toFixed(4), hintenX: +hintenX.toFixed(4), hoehe: +hoch.toFixed(4), untenY: +untenY.toFixed(4) } });
  const tr = () => root.listMeshes().flatMap(m => m.listPrimitives()).reduce((a, p) => a + p.getIndices().getCount() / 3, 0), vor = tr();
  await doc.transform(meshopt({ encoder: MeshoptEncoder, level: 'high' }));
  fs.mkdirSync(aus, { recursive: true }); await io.write(path.join(aus, name + '.glb'), doc);
  console.log(`${name} (${W.nr ?? W.gltf ?? W.fbx}): Länge ${W.laenge} m, Höhe ${hoch.toFixed(3)} m, vorn ${vorneX.toFixed(3)} hinten ${hintenX.toFixed(3)} unten ${untenY.toFixed(3)}, Dreiecke ${vor}, ${(fs.statSync(path.join(aus, name + '.glb')).size / 1024).toFixed(0)} KB`);
}
for (const n of (arg[0] === 'alle' ? Object.keys(WAFFEN) : arg[0].split(','))) { try { await bauen(n); } catch (e) { console.error('FEHLER', n, e.stack.split('\n').slice(0, 4).join(' | ')); } }

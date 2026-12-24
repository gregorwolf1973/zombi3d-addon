// Gefecht (5.12.2026): Panzerhaubitze 2000 aus dem 3D-Druck-Modell von Blackwin62 (Thingiverse thing:5022607, GPL) → zombi3d/client/modelle/fahrzeuge/pzh.glb + pzh_lod.glb
// Quelle: STL-Dateien (Body, Turret, Gun, Tracks_L/R easyprint) liegen in zombi3d-quellen/haubitzen-kandidaten/thingiverse-pzh2000/entpackt/files/ (nicht im Repo).
// STL-Achsen: x quer (+x = links), y längs (vorn = −y), z oben; Teile sind im selben Koordinatensystem zusammengesetzt, das Rohr steht im Original um ~18° erhöht.
// Ausgabe wie im Spiel: Meter, y oben, Kettenunterkante y = 0, vorn +z, links +x, Wannenbreite über Ketten 3,58 m.
// 23.12.2026 Gregor („der pzh2000 muss echter aussehen“): mehr Dreiecke für Wanne und Turm, echte NATO-Tarnung statt ovaler Tupfen, Eckenschatten (COLOR_0) in Fugen, Gittern und unter
// Kanten; das Laufwerk mit Kettengliedern baut das Spiel selbst (zombi3d/client/pzhlaufwerk.mjs), nur das Fernmodell behält das alte.
// Knoten: wanne, laufwerk (nur Fernmodell), `turm` (Drehpunkt Turmdrehachse) mit Kind `rohr` (Drehpunkt Schildzapfen, Rohr waagerecht nach +z) und Abzeichen am Turm.
// Aufruf: systemd-run --user --scope -q -p MemoryMax=6G -p MemorySwapMax=0 node tools/pzh_stl.mjs
import fs from 'node:fs';
import path from 'node:path';
import { NodeIO, Document } from '@gltf-transform/core';
import { ALL_EXTENSIONS } from '@gltf-transform/extensions';
import { weld, prune, dedup, textureCompress, meshopt, getBounds } from '@gltf-transform/functions';
import { MeshoptEncoder, MeshoptDecoder, MeshoptSimplifier } from 'meshoptimizer';
import sharp from 'sharp';
import { natoTextur, SVG_KREUZ } from './tarnmuster.mjs';
import { feiner, schatten } from './stl_schatten.mjs';
import { stlLaden as stlDatei, verschweissen, kleinesWeg, vereinfachen, kompakt, normalenUndUV, abzeichen } from './stl_hilfen.mjs';
const stlLaden = datei => stlDatei(STL + datei);

const hier = path.dirname(new URL(import.meta.url).pathname);
const STL = path.join(process.env.QUELLEN ?? path.join(hier, '../../zombi3d-quellen'), 'haubitzen-kandidaten/thingiverse-pzh2000/entpackt/files/');
const AUS = path.join(hier, '../zombi3d/client/modelle/fahrzeuge');
const io = new NodeIO().registerExtensions(ALL_EXTENSIONS).registerDependencies({ 'meshopt.decoder': MeshoptDecoder, 'meshopt.encoder': MeshoptEncoder });
await MeshoptDecoder.ready; await MeshoptEncoder.ready; await MeshoptSimplifier.ready;

// ---------- Maßstab und Lage (STL-Einheiten → Meter) ----------
const BREITE = 3.58, S = BREITE / (68.8 + 1.9);          // größte Breite der Wanne einschließlich Seitenschürzen und Ketten: x −1,9 … 68,8 (Wannenlänge dann 7,7 m)
const XM = 33.4;                                          // Mitte quer
const BODEN = -8.9;                                       // z_STL der Kettenunterkante
const ACHSE = [33.4, 97.0, 24.0];                         // Turmdrehachse (STL): Mitte des Drehkranzes
const ZAPFEN_ROH = 140;                                   // Schildzapfen: Abstand t vom Mündungsende des Rohrs (STL-Einheiten) entlang der Rohrachse
// STL (x, y, z) → Spiel (x, y, z) in Metern, Ursprung = Mitte quer / Längsmitte der Ketten / Boden
const ZM = (117.3 - 25.4) / 2 - 0;                        // Längsmitte der Ketten (y_STL), vorn = −y_STL
const lage = (x, y, z) => [(x - XM) * S, (z - BODEN) * S, -(y - ZM) * S];

// ---------- Teile vorbereiten (einmal, hochaufgelöst verschweißt) ----------
console.log('STL laden …');
const quellen = {};
const achse = lage(...ACHSE);            // Turmdrehachse im Spielraum (m)
// Rohrachse aus den Rohrenden bestimmen (STL)
const gunP = stlLaden('Gun.stl');
{
  const mean = f => { const s = [0, 0, 0]; let n = 0; for (let i = 0; i < gunP.length; i += 3) if (f(gunP[i + 1])) { for (let k = 0; k < 3; k++) s[k] += gunP[i + k]; n++; } return s.map(v => v / n); };
  const m1 = mean(y => y < -70), m2 = mean(y => y > 50 && y < 65), d = m1.map((v, k) => m2[k] - v), l = Math.hypot(...d), u = d.map(v => v / l);   // u: Mündung → Verschluss
  const t0 = m1.map((v, k) => v + u[k] * ZAPFEN_ROH);                                       // Schildzapfen (STL)
  const mund = [-u[0], -u[1], -u[2]], elev = Math.atan2(mund[2], Math.hypot(mund[0], mund[1])); // Erhöhung des Rohrs im Original
  quellen.zapfenSTL = t0; quellen.elev = elev;
  console.log(`Rohr: Erhöhung im Original ${(elev * 180 / Math.PI).toFixed(1)}°, Schildzapfen STL ${t0.map(v => v.toFixed(1))}`);
}
const zapfen = lage(...quellen.zapfenSTL);    // Spielraum (m)
// Rohrteile: um den Zapfen so drehen, dass das Rohr waagerecht nach +z zeigt (Drehung um die x-Achse), danach relativ zum Zapfen
const ce = Math.cos(quellen.elev), se = Math.sin(quellen.elev);
const rohrTransform = (x, y, z) => { const [gx, gy, gz] = lage(x, y, z), dy = gy - zapfen[1], dz = gz - zapfen[2]; return [gx - zapfen[0], dy * ce - dz * se, dy * se + dz * ce]; };
const turmTransform = (x, y, z) => { const p = lage(x, y, z); return [p[0] - achse[0], p[1] - achse[1], p[2] - achse[2]]; };

// Antennen am Turmheck (z_STL > 57,5 und y_STL > 110) weglassen
function ohneAntennen(P) { const ok = []; for (let i = 0; i < P.length; i += 9) { let a = false; for (let e = 0; e < 3; e++) if (P[i + e * 3 + 2] > 57.5 && P[i + e * 3 + 1] > 110) a = true; if (!a) for (let k = 0; k < 9; k++) ok.push(P[i + k]); } return Float32Array.from(ok); }
const teile = {
  wanne: kleinesWeg(verschweissen(stlLaden('PzH_2000_2022_Body.stl'), lage), 0.25),
  laufL: kleinesWeg(verschweissen(stlLaden('PzH_2000_2022_Tracks_L_easyprint.stl'), lage), 0.25),
  laufR: kleinesWeg(verschweissen(stlLaden('PzH_2000_2022_Tracks_R_easyprint.stl'), lage), 0.25),
  turm: kleinesWeg(verschweissen(ohneAntennen(stlLaden('PzH_2000_2022_Turret.stl')), turmTransform), 0.09)   /* 23.12. Nebelwerfer, Optik und Griffe bleiben (vorher ab 35 cm) */,
  rohr: kleinesWeg(verschweissen(gunP, rohrTransform), 0.1),
};
for (const [k, v] of Object.entries(teile)) console.log(`  ${k}: ${v.idx.length / 3} Dreiecke, ${v.entfernt} lose entfernt`);

// ---------- GLB bauen ----------
// ziele: Dreiecke je Teil; tex: Texturkante; datei
async function bauen(datei, ziele, texKante) {
  const doc = new Document(), root = doc.getRoot(), buf = doc.createBuffer(), szene = doc.createScene('pzh'); root.listScenes();
  const tarn = doc.createTexture('tarn_pzh').setImage(await natoTextur(1024, { zellen: 20, saatWert: 23 })).setMimeType('image/png');
  const lack = doc.createMaterial('lack').setBaseColorTexture(tarn).setRoughnessFactor(0.8).setMetallicFactor(0.05);
  const lauf = doc.createMaterial('laufwerk').setBaseColorFactor([...[0x2b, 0x2b, 0x28].map(v => Math.pow(v / 255, 2.2)), 1]).setRoughnessFactor(0.95).setMetallicFactor(0.0);
  const UVM = 4.0, acc = (t, a) => doc.createAccessor().setType(t).setArray(a).setBuffer(buf);
  const prim = (m, material, decker = null) => {
    if (decker) m = feiner(m, 0.65);
    const { P, N, T } = normalenUndUV(m, UVM), C = decker ? schatten(P, N, decker) : null;
    return doc.createPrimitive().setMaterial(material).setAttribute('POSITION', acc('VEC3', P)).setAttribute('NORMAL', acc('VEC3', N)).setAttribute('TEXCOORD_0', acc('VEC2', T)).setAttribute('COLOR_0', C && doc.createAccessor().setType('VEC3').setArray(C).setNormalized(true).setBuffer(buf));
  };
  const verein = (a, b) => { const off = a.pos.length / 3, pos = new Float32Array(a.pos.length + b.pos.length); pos.set(a.pos); pos.set(b.pos, a.pos.length); const idx = new Uint32Array(a.idx.length + b.idx.length); idx.set(a.idx); for (let i = 0; i < b.idx.length; i++) idx[a.idx.length + i] = b.idx[i] + off; return { pos, idx }; };
  const fein = !ziele.lauf, vw = vereinfachen(teile.wanne, ziele.wanne), vl = [teile.laufL, teile.laufR].map(t => kompakt(vereinfachen(t, (ziele.lauf || 5000) / 2))), vt = vereinfachen(teile.turm, ziele.turm), vr = vereinfachen(teile.rohr, ziele.rohr);
  const knoten = (name, mesh) => szene.addChild(doc.createNode(name).setMesh(doc.createMesh(name).addPrimitive(mesh)));
  knoten('wanne', prim(kompakt(vw), lack, fein && [kompakt(vw), ...vl]));
  if (ziele.lauf) knoten('laufwerk', prim(verein(vl[0], vl[1]), lauf));
  // 0.98.1 Gregor „das Rohr dreht um das Rohrende“: meshopt verschiebt bei Knoten mit Netz UND Verschiebung den Drehpunkt – das Netz steht darum in einem Kindknoten (wie Puma/Skyranger, tools/flak_bauen.mjs)
  const turm = doc.createNode('turm').setTranslation(achse); turm.addChild(doc.createNode('turm_netz').setMesh(doc.createMesh('turm').addPrimitive(prim(kompakt(vt), lack, fein && [kompakt(vt)]))));
  const rohr = doc.createNode('rohr').setTranslation(zapfen.map((v, k) => v - achse[k])); rohr.addChild(doc.createNode('rohr_netz').setMesh(doc.createMesh('rohr').addPrimitive(prim(kompakt(vr), lack, fein && [kompakt(vr)]))));
  turm.addChild(rohr); szene.addChild(turm);
  // Abzeichen an die Turmseiten (Spielraum relativ zur Achse): Turmbreite aus den Turmdaten
  const tb = (() => { let mx = 0; for (let i = 0; i < teile.turm.pos.length; i += 3) mx = Math.max(mx, Math.abs(teile.turm.pos[i])); return mx; })();
  await abzeichen(doc, buf, turm, SVG_KREUZ, ABZ.x ?? (tb - 0.03), ABZ.y, ABZ.z, ABZ.g);
  await doc.transform(weld(), prune(), dedup(), textureCompress({ encoder: sharp, targetFormat: 'webp', resize: [texKante, texKante], quality: 82, pattern: /^(tarn|abz)_/ }), meshopt({ encoder: MeshoptEncoder, level: datei.includes('lod') ? 'high' : 'medium' }));
  await io.write(path.join(AUS, datei), doc);
  return doc;
}
// Abzeichen: Mitte relativ zur Turmachse (y/z), x = Turmseitenwand (aus der Geometrie) – nach Sichtprüfung angepasst
const ABZ = { y: 0.95, z: -0.2, g: 0.5 };

// alte Fassungen sichern (einmalig)
const alt = path.join(process.env.QUELLEN ?? path.join(hier, '../../zombi3d-quellen'), 'haubitzen-kandidaten/alt_pzh_glb');
fs.mkdirSync(alt, { recursive: true });
for (const f of ['pzh.glb', 'pzh_lod.glb']) if (!fs.existsSync(path.join(alt, f)) && fs.existsSync(path.join(AUS, f))) fs.copyFileSync(path.join(AUS, f), path.join(alt, f));

const dreiecke = d => d.getRoot().listMeshes().reduce((n, m) => n + m.listPrimitives().reduce((k, p) => k + (p.getIndices()?.getCount() ?? p.getAttribute('POSITION').getCount()) / 3, 0), 0);
for (const [datei, ziele, tex] of [['pzh.glb', { wanne: 17000, lauf: 0, turm: 13000, rohr: 4000 }, 1024], ['pzh_lod.glb', { wanne: 2800, lauf: 2200, turm: 1800, rohr: 700 }, 256]]) {
  const doc = await bauen(datei, ziele, tex), b = getBounds(doc.getRoot().listScenes()[0]);
  console.log(`${datei}: ${Math.round(dreiecke(doc))} Dreiecke, ${(fs.statSync(path.join(AUS, datei)).size / 1024).toFixed(0)} KB, x ${b.min[0].toFixed(2)}..${b.max[0].toFixed(2)} y ${b.min[1].toFixed(2)}..${b.max[1].toFixed(2)} z ${b.min[2].toFixed(2)}..${b.max[2].toFixed(2)}`);
}
console.log('Turmachse (m):', achse.map(v => v.toFixed(3)), 'Schildzapfen (m):', zapfen.map(v => v.toFixed(3)), 'relativ zur Achse:', zapfen.map((v, k) => (v - achse[k]).toFixed(3)));
{
  const ext = (m, k) => { let a = 1e9, b = -1e9; for (let i = k; i < m.pos.length; i += 3) { a = Math.min(a, m.pos[i]); b = Math.max(b, m.pos[i]); } return [a, b]; };
  const [w0, w1] = ext(teile.wanne, 2), [l0, l1] = ext(teile.laufL, 2), doc = await io.read(path.join(AUS, 'pzh.glb')), g = getBounds(doc.getRoot().listScenes()[0]);
  console.log(`Wanne z ${w0.toFixed(2)}..${w1.toFixed(2)} (Länge ${(w1 - w0).toFixed(2)} m), Ketten z ${l0.toFixed(2)}..${l1.toFixed(2)} (${(l1 - l0).toFixed(2)} m), Gesamt Länge ${(g.max[2] - g.min[2]).toFixed(2)} m, Breite ${(g.max[0] - g.min[0]).toFixed(2)} m, Höhe ${g.max[1].toFixed(2)} m; Mitte der Gesamtbox z ${((g.max[2] + g.min[2]) / 2).toFixed(2)} → kv = Wannenmitte − Boxmitte = ${(((w0 + w1) / 2) - (g.max[2] + g.min[2]) / 2).toFixed(2)} m`);
}

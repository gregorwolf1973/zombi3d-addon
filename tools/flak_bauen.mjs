// Gefecht (5.12.2026): Flugabwehr der Bundeswehr → zombi3d/client/modelle/fahrzeuge/<art>.glb + <art>_lod.glb
//   skyranger – Skyranger 30 nach Art des Boxer-Flugabwehrsystems: Wanne = boxer.glb (ScurvyWoof, CC BY), Turm = eigene Formen nach Fotos und Maßzeichnung (9.12., ohne Flugkörperwerfer)
//               mit Boxer-Wanne; Turmkörper mit Wangen, spitzer Rohrverkleidung, Sensorkopf auf Mast, Sensorfenstern (Fotos Commons ILA 2022–2026).
//   puma      – Schützenpanzer Puma: „PUMA IFV“ von Blackwin62 (PUMA_IFV.stl, zusammengesetztes Modell), Turm/Rohr/Laufwerk aus den Bauteilen getrennt,
//               NATO-Dreifarbtarnung und Kreuze eigene Zutaten.
//   ozelot    – LeFlaSys Ozelot (Wiesel 2) von Adityakm/Aditya Graphical (Sketchfab 7f64c4535b1d4af4ac3c2bde282e4fc9, CC BY 4.0), auf Meter gebracht, vorn +z.
// Quellen liegen in zombi3d-quellen/flak-kandidaten/ (nicht im Repo, LIZENZEN.md dort).
// Knoten wie bei den übrigen Fahrzeugen: `turm` (Drehpunkt Turmachse) mit Kind `rohr` (Drehpunkt Schildzapfen, Rohr waagerecht nach +z), vorn +z, links +x.
// Aufruf: systemd-run --user --scope -q -p MemoryMax=4G -p MemorySwapMax=0 node tools/flak_bauen.mjs [skyranger] [puma] [ozelot]
import fs from 'node:fs';
import path from 'node:path';
import { NodeIO, Document } from '@gltf-transform/core';
import { ALL_EXTENSIONS } from '@gltf-transform/extensions';
import { prune, dedup, weld, simplify, textureCompress, meshopt, getBounds, transformMesh } from '@gltf-transform/functions';
import { MeshoptEncoder, MeshoptDecoder, MeshoptSimplifier } from 'meshoptimizer';
import sharp from 'sharp';
import { stlLaden, verschweissen, kleinesWeg, vereinfachen, kompakt, normalenUndUV, abzeichen } from './stl_hilfen.mjs';
import { fleckTextur, natoTextur, SVG_KREUZ } from './tarnmuster.mjs';

const hier = path.dirname(new URL(import.meta.url).pathname);
const QUELLE = path.join(hier, '../../zombi3d-quellen/flak-kandidaten');
const AUS = process.env.AUS || path.join(hier, '../zombi3d/client/modelle/fahrzeuge');
const io = new NodeIO().registerExtensions(ALL_EXTENSIONS).registerDependencies({ 'meshopt.decoder': MeshoptDecoder, 'meshopt.encoder': MeshoptEncoder });
await MeshoptDecoder.ready; await MeshoptEncoder.ready;

const dreiecke = d => d.getRoot().listMeshes().reduce((n, m) => n + m.listPrimitives().reduce((k, p) => k + (p.getIndices()?.getCount() ?? p.getAttribute('POSITION').getCount()) / 3, 0), 0);
const lin = h => [1, 3, 5].map(i => Math.pow(parseInt(h.slice(i, i + 2), 16) / 255, 2.2));

// Weltpunkte eines Knotens (für Dachhöhe usw.)
function weltPunkte(n) {
  const m = n.getWorldMatrix(), aus = [];
  for (const p of n.getMesh()?.listPrimitives() ?? []) {
    const a = p.getAttribute('POSITION'), v = [0, 0, 0];
    for (let i = 0; i < a.getCount(); i++) { a.getElement(i, v); aus.push([m[0] * v[0] + m[4] * v[1] + m[8] * v[2] + m[12], m[1] * v[0] + m[5] * v[1] + m[9] * v[2] + m[13], m[2] * v[0] + m[6] * v[1] + m[10] * v[2] + m[14]]); }
  }
  return aus;
}

// ---------- einfache eigene Formen (flache Dreiecke, Box-UV) ----------
class Formen {
  constructor(uvM) { this.P = []; this.N = []; this.T = []; this.uvM = uvM; }
  drei(a, b, c) {
    const u = [0, 1, 2].map(k => b[k] - a[k]), v = [0, 1, 2].map(k => c[k] - a[k]);
    let n = [u[1] * v[2] - u[2] * v[1], u[2] * v[0] - u[0] * v[2], u[0] * v[1] - u[1] * v[0]]; const l = Math.hypot(...n) || 1; n = n.map(x => x / l);
    const ax = Math.abs(n[0]) > Math.abs(n[1]) ? (Math.abs(n[0]) > Math.abs(n[2]) ? 0 : 2) : (Math.abs(n[1]) > Math.abs(n[2]) ? 1 : 2);
    for (const p of [a, b, c]) { this.P.push(...p); this.N.push(...n); const [s, t] = ax === 0 ? [p[2], p[1]] : ax === 1 ? [p[0], p[2]] : [p[0], p[1]]; this.T.push(s / this.uvM, -t / this.uvM); }
  }
  viereck(a, b, c, d) { this.drei(a, b, c); this.drei(a, c, d); }   // gegen den Uhrzeigersinn von außen gesehen
  // Quader aus 8 Ecken (Reihenfolge: unten v0..v3 gegen Uhrzeigersinn von oben, dann oben v4..v7)
  achtEck(e) {
    const [a, b, c, d, A, B, C, D] = e;
    this.viereck(a, d, c, b); this.viereck(A, B, C, D);
    this.viereck(a, b, B, A); this.viereck(b, c, C, B); this.viereck(c, d, D, C); this.viereck(d, a, A, D);
  }
  quader([x0, x1], [y0, y1], [z0, z1], dreh = null) {   // dreh: Punkt → Punkt
    const f = dreh ?? (p => p);
    this.achtEck([[x0, y0, z1], [x1, y0, z1], [x1, y0, z0], [x0, y0, z0], [x0, y1, z1], [x1, y1, z1], [x1, y1, z0], [x0, y1, z0]].map(f));
  }
  // 9.12. konvexer Körper aus Querschnitten gleicher Eckenzahl; der Umlaufsinn jeder Fläche richtet sich nach dem Schwerpunkt (Newell-Normale)
  huelle(ringe) {
    const alle = ringe.flat(), S = [0, 1, 2].map(k => alle.reduce((s, p) => s + p[k], 0) / alle.length);
    const flaeche = pts => {
      const n = [0, 0, 0], m = [0, 0, 0];
      pts.forEach((p, i) => { const q = pts[(i + 1) % pts.length]; n[0] += (p[1] - q[1]) * (p[2] + q[2]); n[1] += (p[2] - q[2]) * (p[0] + q[0]); n[2] += (p[0] - q[0]) * (p[1] + q[1]); for (let k = 0; k < 3; k++) m[k] += p[k] / pts.length; });
      if (Math.hypot(...n) < 1e-12) return;
      if (n[0] * (m[0] - S[0]) + n[1] * (m[1] - S[1]) + n[2] * (m[2] - S[2]) < 0) pts = [...pts].reverse();
      for (let i = 1; i < pts.length - 1; i++) this.drei(pts[0], pts[i], pts[i + 1]);
    };
    for (let r = 0; r < ringe.length - 1; r++) { const A = ringe[r], B = ringe[r + 1]; for (let j = 0; j < A.length; j++) { const j1 = (j + 1) % A.length; flaeche([A[j], A[j1], B[j1], B[j]]); } }
    flaeche(ringe[0]); flaeche(ringe.at(-1));
  }
  zylZ(x, y, z0, z1, r, seg = 10) {   // Zylinder längs z
    for (let i = 0; i < seg; i++) {
      const w0 = i / seg * 2 * Math.PI, w1 = (i + 1) / seg * 2 * Math.PI, p = w => [x + r * Math.cos(w), y + r * Math.sin(w)];
      const [a0, b0] = p(w0), [a1, b1] = p(w1);
      this.viereck([a0, b0, z0], [a1, b1, z0], [a1, b1, z1], [a0, b0, z1]);
      this.drei([x, y, z1], [a0, b0, z1], [a1, b1, z1]); this.drei([x, y, z0], [a1, b1, z0], [a0, b0, z0]);
    }
  }
  primitiv(doc, buf, mat) {
    const acc = (t, a) => doc.createAccessor().setType(t).setArray(new Float32Array(a)).setBuffer(buf);
    return doc.createPrimitive().setMaterial(mat).setAttribute('POSITION', acc('VEC3', this.P)).setAttribute('NORMAL', acc('VEC3', this.N)).setAttribute('TEXCOORD_0', acc('VEC2', this.T));
  }
}
const drehX = (w, um) => p => { const c = Math.cos(w), s = Math.sin(w), y = p[1] - um[1], z = p[2] - um[2]; return [p[0], um[1] + y * c - z * s, um[2] + y * s + z * c]; };
const drehY = (w, um) => p => { const c = Math.cos(w), s = Math.sin(w), x = p[0] - um[0], z = p[2] - um[2]; return [um[0] + x * c + z * s, p[1], um[2] - x * s + z * c]; };

// ============================================================ Skyranger 30 ============================================================
// 9.12. Turm nicht mehr aus dem Puma-STL, sondern eigene Formen (siehe unten)
const S_PUMA = 3.7 / 312;                     // m je STL-Einheit des Puma-Druckmodells (Thingiverse 4961768)

async function skyranger(lod) {
  const doc = await io.read(path.join(AUS, lod ? 'boxer_lod.glb' : 'boxer.glb')), root = doc.getRoot(), szene = root.listScenes()[0], buf = root.listBuffers()[0];
  // Maßstab des Boxer-Modells: FAHRZEUGE.boxer.l = 7,9 m auf die Modelllänge
  const b0 = getBounds(szene), f = 7.9 / (b0.max[2] - b0.min[2]);
  // Waffenstation und Antennen des Boxers entfernen (Material.009 = FLW 200 + Antennen; Material.010 = Kleinteil daneben)
  let wegN = 0;
  for (const n of root.listNodes()) { const m = n.getMesh(); if (m && m.listPrimitives().every(p => /^Material\.(009|010)$/.test(p.getMaterial()?.getName() ?? ''))) { n.setMesh(null); wegN++; } }
  // Dachhöhe: flaches Heckdach (Mitte, hinteres Drittel); Sockel der Waffenstation und Luken stecken in den Wannennetzen
  const ZT = (b0.max[2] + b0.min[2]) / 2 - 1.25 / f;   // Turmmitte 1,25 m hinter der Wannenmitte (flaches Missionsmodul)
  const wanne = root.listNodes().filter(n => n.getMesh() && !n.getName().startsWith('netz_rad') && n.getName() !== 'abzeichen');
  let dach = 0;
  for (const n of wanne) for (const p of weltPunkte(n)) if (Math.abs(p[0]) < 0.4 && p[2] < b0.min[2] + 0.4 * (b0.max[2] - b0.min[2]) && p[2] > b0.min[2] + 0.1 * (b0.max[2] - b0.min[2])) dach = Math.max(dach, p[1]);
  // alles über dem Dach unter der Turmfläche entfernen (Waffenstationssockel, Luken): Dreiecke, deren Ecken alle darüber und im Bereich liegen
  // 9.12. dazu höhere Aufbauten (ab 20 cm über Dach) bis 2,3 m vor der Turmmitte: ein Periskoparm des Boxers ragte vor den neuen Wangen heraus
  const unterTurm = p => Math.abs(p[0]) >= 1.0 / f ? 0 : p[1] > dach + 0.2 / f && p[2] > ZT - 1.6 / f && p[2] < ZT + 2.3 / f ? 2 : p[1] > dach + 0.015 && p[2] > ZT - 1.35 / f && p[2] < ZT + 1.55 / f ? 1 : 0;   // 2: Dreieck fällt schon mit einer Ecke
  let geloescht = 0;
  for (const n of wanne) {
    const m = n.getWorldMatrix(), w = v => [m[0] * v[0] + m[4] * v[1] + m[8] * v[2] + m[12], m[1] * v[0] + m[5] * v[1] + m[9] * v[2] + m[13], m[2] * v[0] + m[6] * v[1] + m[10] * v[2] + m[14]];
    for (const p of n.getMesh().listPrimitives()) {
      const a = p.getAttribute('POSITION'), ix = p.getIndices(), v = [0, 0, 0], drin = new Uint8Array(a.getCount());
      for (let i = 0; i < a.getCount(); i++) { a.getElement(i, v); drin[i] = unterTurm(w(v)); }
      const alt = ix ? ix.getArray() : Uint32Array.from({ length: a.getCount() }, (_, i) => i), neu = [];
      for (let t = 0; t < alt.length; t += 3) { if ((drin[alt[t]] && drin[alt[t + 1]] && drin[alt[t + 2]]) || drin[alt[t]] === 2 || drin[alt[t + 1]] === 2 || drin[alt[t + 2]] === 2) geloescht++; else neu.push(alt[t], alt[t + 1], alt[t + 2]); }
      p.setIndices(doc.createAccessor().setType('SCALAR').setArray(Uint32Array.from(neu)).setBuffer(buf));
    }
  }
  const lack = root.listMaterials().find(m => m.getName() === 'Material');            // Tarnlack der Boxer-Wanne
  const dunkel = doc.createMaterial('sensor').setBaseColorFactor([...lin('#2a2d27'), 1]).setRoughnessFactor(0.55).setMetallicFactor(0.2);
  const glas = doc.createMaterial('optik').setBaseColorFactor([...lin('#1b2630'), 1]).setRoughnessFactor(0.15).setMetallicFactor(0.6);
  const UVM = 1.85;   // 9.12. wie die Kachel der neu getarnten Boxer-Wanne (0,55 × Länge)

  // --- 9.12. eigener Turm nach Fotos (Commons, ILA 2022/2024/2026) und Maßzeichnung Skyranger 30 A3 auf Boxer (l 7,93 / b 2,99 / h 3,95 m),
  // ohne Flugkörperwerfer (Gregor). Turmrahmen in Metern: +z vorn, +x links, y hoch ab Dach; M() rechnet in Modelleinheiten um.
  const m1 = 1 / f, M = p => p.map(v => v * m1);
  const lackF = new Formen(UVM), dunkelF = new Formen(UVM), glasF = new Formen(UVM);
  const achteck = (y, W, zf, zr, cf, cr) => [[W, y, zf - cf], [W, y, zr + cr], [W - cr, y, zr], [-W + cr, y, zr], [-W, y, zr + cr], [-W, y, zf - cf], [-W + cf, y, zf], [W - cf, y, zf]].map(M);
  // Turmkörper: flach, Unter- und Oberkante abgeschrägt, Ecken vorn/hinten gebrochen
  lackF.huelle([achteck(0, 0.86, 0.62, -1.32, 0.32, 0.18), achteck(0.2, 1.02, 0.78, -1.48, 0.36, 0.22), achteck(0.5, 1.02, 0.78, -1.48, 0.36, 0.22), achteck(0.7, 0.84, 0.62, -1.32, 0.30, 0.18)]);
  // Wangen links/rechts der Waffe: keilförmige Front, oben nach innen geneigt
  const wange = (s, y, xi, xo, zf, c) => [[xi, 0.30], [xo, 0.30], [xo, zf - c], [xo - c, zf], [xi, zf]].map(([x, z]) => M([s * x, y, z]));
  for (const s of [1, -1]) lackF.huelle([wange(s, 0.05, 0.30, 0.98, 1.12, 0.22), wange(s, 0.36, 0.30, 0.98, 1.42, 0.26), wange(s, 0.62, 0.30, 0.96, 1.38, 0.26), wange(s, 0.86, 0.32, 0.84, 1.05, 0.2)]);
  // Bugplatte unter der Waffe zwischen den Wangen
  const bug = (y, zf) => [[0.3, 0.3], [0.3, zf], [-0.3, zf], [-0.3, 0.3]].map(([x, z]) => M([x, y, z]));
  lackF.huelle([bug(0.02, 1.08), bug(0.36, 0.98)]);
  const bolzen = (x, y, z, ax) => { const h = 0.024, d = 0.018; const e = [[x - h, x + h], [y - h, y + h], [z - h, z + h]]; e[ax] = ax === 1 ? [y, y + d] : ax === 0 ? (x > 0 ? [x, x + d] : [x - d, x]) : [z, z + d]; dunkelF.quader(...e.map(M)); };
  if (!lod) {
    for (const s of [1, -1]) {
      for (const z of [0.42, 0.58, 0.74, 0.9]) for (const x of [0.45, 0.68]) bolzen(s * x, 0.86, z, 1);        // Schraubenreihen auf den Wangen
      for (const z of [0.5, 0.68, 0.86, 1.04]) for (const y of [0.42, 0.52]) bolzen(s * 0.98, y, z, 0);       // und an ihren Außenseiten
      for (const z of [-1.1, -0.9, 0.1, 0.3]) bolzen(s * 1.02, 0.42, z, 0);                                     // Turmseite
    }
  }
  // Sensorfenster an beiden Turmseiten (Rahmen + dunkles Glas)
  for (const s of [1, -1]) {
    const xa = s * 1.0, xb = s * 1.06, xg = s * 1.066;
    lackF.quader([Math.min(xa, xb), Math.max(xa, xb)].map(v => v * m1), [0.24 * m1, 0.47 * m1], [-0.78 * m1, -0.08 * m1]);
    glasF.quader([Math.min(xb, xg), Math.max(xb, xg)].map(v => v * m1), [0.29 * m1, 0.42 * m1], [-0.7 * m1, -0.16 * m1]);
  }
  // Sensorkopf hinten auf kurzem Mast: Querjoch, zwei Kästen mit runden Optiken (Stand 2024)
  lackF.quader([-0.13 * m1, 0.13 * m1], [0.66 * m1, 1.12 * m1], [-1.06 * m1, -0.8 * m1]);
  lackF.quader([-0.56 * m1, 0.56 * m1], [1.08 * m1, 1.17 * m1], [-1.0 * m1, -0.86 * m1]);
  const kasten = (x, y, zf) => [[x - 0.21, -1.16], [x + 0.21, -1.16], [x + 0.21, zf], [x - 0.21, zf]].map(([a, z]) => M([a, y, z]));
  for (const s of [1, -1]) {
    const x = s * 0.31; lackF.huelle([kasten(x, 1.12, -0.74), kasten(x, 1.44, -0.74), kasten(x, 1.56, -0.86)]);
    for (const [dx, dy, r] of [[-0.09, 1.22, 0.07], [0.09, 1.22, 0.07], [s * 0.09, 1.36, 0.045]]) glasF.zylZ((x + dx) * m1, dy * m1, -0.745 * m1, -0.725 * m1, r * m1, lod ? 6 : 12);
  }
  // Peitschenantenne am Turmheck links
  if (!lod) for (let i = 0; i < 4; i++) { const w0 = i * Math.PI / 2, w1 = w0 + Math.PI / 2, r = 0.012, x = 0.72, z = -1.3, q = (w, y) => M([x + r * Math.cos(w), y, z + r * Math.sin(w)]); dunkelF.viereck(q(w0, 0.6), q(w1, 0.6), q(w1, 1.9), q(w0, 1.9)); }
  // Waffe (Rahmen am Schildzapfen): lange, eckige, spitz zulaufende Rohrverkleidung, dünnes Rohr, Mündungsbremse
  const ZAPF = [0, 0.62, 0.55], zl = M(ZAPF), rohrF = new Formen(UVM), laufF = new Formen(UVM);
  const mantel = (z, hx, y0, y1, c) => [[hx, y0 + c], [hx, y1 - c], [hx - c, y1], [-hx + c, y1], [-hx, y1 - c], [-hx, y0 + c], [-hx + c, y0], [hx - c, y0]].map(([x, y]) => M([x, y, z]));
  rohrF.huelle([mantel(-0.4, 0.24, -0.24, 0.22, 0.06), mantel(0.3, 0.24, -0.24, 0.24, 0.07), mantel(2.1, 0.085, -0.08, 0.08, 0.025)]);
  laufF.zylZ(0, 0, 2.05 * m1, 2.62 * m1, 0.042 * m1, lod ? 6 : 10);
  laufF.zylZ(0, 0, 2.62 * m1, 2.80 * m1, 0.068 * m1, lod ? 6 : 10);
  laufF.zylZ(0, 0, 2.80 * m1, 2.83 * m1, 0.05 * m1, lod ? 6 : 10);
  // Funkantennen am Wannenheck (ersetzen die entfernten)
  const ant = new Formen(UVM);
  for (const sx of [1, -1]) { const x = sx * 1.0 * m1, z = b0.min[2] + 0.5 * m1; for (let i = 0; i < 4; i++) { const w0 = i * Math.PI / 2, w1 = w0 + Math.PI / 2, r = 0.012 * m1, y0 = dach - 0.05 * m1, y1 = dach + 1.6 * m1; ant.viereck([x + r * Math.cos(w0), y0, z + r * Math.sin(w0)], [x + r * Math.cos(w1), y0, z + r * Math.sin(w1)], [x + r * Math.cos(w1), y1, z + r * Math.sin(w1)], [x + r * Math.cos(w0), y1, z + r * Math.sin(w0)]); } }

  // --- Knoten ---
  const turm = doc.createNode('turm').setTranslation([0, dach - 0.01 * m1, ZT]);
  const tm = doc.createMesh('turm').addPrimitive(lackF.primitiv(doc, buf, lack)).addPrimitive(dunkelF.primitiv(doc, buf, dunkel)).addPrimitive(glasF.primitiv(doc, buf, glas));
  turm.setMesh(tm);
  const rohr = doc.createNode('rohr').setTranslation(zl); rohr.addChild(doc.createNode('rohr_netz').setMesh(doc.createMesh('rohr').addPrimitive(rohrF.primitiv(doc, buf, lack)).addPrimitive(laufF.primitiv(doc, buf, dunkel))));   // 0.93.0 Drehpunkt bleibt am Zapfen (siehe Puma)
  turm.addChild(rohr); szene.addChild(turm);
  if (!lod) szene.addChild(doc.createNode('antennen').setMesh(doc.createMesh('antennen').addPrimitive(ant.primitiv(doc, buf, dunkel))));

  await doc.transform(prune(), dedup(), weld(), meshopt({ encoder: MeshoptEncoder, level: lod ? 'high' : 'medium' }));
  const datei = lod ? 'skyranger_lod.glb' : 'skyranger.glb';
  await io.write(path.join(AUS, datei), doc);
  const b = getBounds(szene);
  console.log(`${datei}: ${Math.round(dreiecke(doc))} Dreiecke, ${(fs.statSync(path.join(AUS, datei)).size / 1024).toFixed(0)} KB, Waffenstation-Knoten weg ${wegN}, Dreiecke über Dach weg ${geloescht}, Faktor Modell→m ${f.toFixed(3)}, Dach ${dach.toFixed(3)}`);
  console.log(`  Maße (m): l ${((b.max[2] - b.min[2]) * f).toFixed(2)} b ${((b.max[0] - b.min[0]) * f).toFixed(2)} h ${((b.max[1] - b.min[1]) * f).toFixed(2)}; turm ${turm.getTranslation().map(v => v.toFixed(3))} > rohr ${zl.map(v => v.toFixed(3))}`);
}

// 10.12. Zutaten nach der Maßzeichnung (zombi3d-quellen/vorlagen-fotos/puma, nur Vorlage): Seitenschürzen aus Modulen, Turmaufbauten, Rohrhülse, Kleinteile.
// Alle Maße in Weltmetern des fertigen Modells (vorn +z, links +x); `ab` verschiebt in den Rahmen des Zielknotens.
function pumaTeile(doc, buf, lod, mats, achse, zapf) {
  const gruppe = ab => {
    const f = { lack: new Formen(4.5), dunkel: new Formen(4.5), glas: new Formen(4.5), rot: new Formen(4.5), weiss: new Formen(4.5), oliv: new Formen(4.5), loch: new Formen(4.5) };
    const m = p => p.map((v, k) => v - ab[k]);
    return { f,
      huelle: (art, ringe) => f[art].huelle(ringe.map(r => r.map(m))),
      q: (art, [x0, x1], [y0, y1], [z0, z1]) => f[art].quader([x0, x1], [y0, y1], [z0, z1], m),
      in: mesh => { for (const [art, g] of Object.entries(f)) if (g.P.length) mesh.addPrimitive(g.primitiv(doc, buf, mats[art])); } };
  };
  const wanne = gruppe([0, 0, 0]), turm = gruppe(achse), rohr = gruppe(zapf);
  // --- Seitenschürzen: Module mit Fuge, unten senkrecht, oben der Wannenschräge folgend; vorn läuft die Oberkante mit der Bugschräge ab
  const oben = z => (z <= 1.35 ? 1.84 : 1.84 - (z - 1.35) * 0.43);
  const KANTEN = [-3.22, -2.46, -1.70, -0.94, -0.18, 0.58, 1.34, 2.10, 2.86];
  for (const s of [1, -1]) {
    for (let i = 0; i < KANTEN.length - 1; i++) {
      const z0 = KANTEN[i] + 0.018, z1 = KANTEN[i + 1] - 0.018;
      const ring = (z, ein) => { const yo = oben(z) - ein, yk = Math.min(1.34, yo - 0.05), yu = 0.76 + ein;
        return [[1.70, yu], [1.89 - ein, yu], [1.89 - ein, yk], [Math.max(1.74, 1.89 - (yo - yk) * 0.3) - ein, yo], [1.58, yo]].map(([x, y]) => [s * x, y, z]); };
      wanne.huelle('lack', lod ? [ring(z0, 0), ring(z1, 0)] : [ring(z0, 0.025), ring(z0 + 0.03, 0), ring(z1 - 0.03, 0), ring(z1, 0.025)]);
      if (!lod) for (const z of [z0 + 0.1, z1 - 0.1]) for (const y of [0.88, Math.min(1.28, oben(z) - 0.16)]) wanne.q('dunkel', [s * 1.875, s * 1.902].sort((a, b) => a - b), [y - 0.022, y + 0.022], [z - 0.022, z + 0.022]);
    }
    // Gummischürze darunter (deckt die Stützrollen), Warntafel hinten rot-weiß, Spiegel vorn
    wanne.q('dunkel', [s * 1.80, s * 1.86].sort((a, b) => a - b), [0.60, 0.77], [-2.9, 2.5]);
    for (let k = 0; k < 5; k++) wanne.q(k % 2 ? 'weiss' : 'rot', [s * 1.62, s * 1.88].sort((a, b) => a - b), [0.82 + k * 0.17, 0.99 + k * 0.17], [-3.46, -3.42]);
    wanne.q('dunkel', [s * 1.78, s * 1.81].sort((a, b) => a - b), [1.35, 1.95], [2.55, 2.58]);
    wanne.q('dunkel', [s * 1.72, s * 1.88].sort((a, b) => a - b), [1.90, 2.22], [2.54, 2.62]);
    wanne.q('glas', [s * 1.74, s * 1.86].sort((a, b) => a - b), [1.93, 2.19], [2.525, 2.54]);
    // Winkelspiegel mit blauem Glas an der Dachkante
    if (!lod) for (const z of [-2.4, -1.65, -0.9, 0.2, 0.95]) { wanne.q('dunkel', [s * 1.50, s * 1.68].sort((a, b) => a - b), [1.84, 1.97], [z - 0.13, z + 0.13]); wanne.q('glas', [s * 1.68, s * 1.69].sort((a, b) => a - b), [1.87, 1.95], [z - 0.10, z + 0.10]); }
  }
  // --- Turm: flache Zusatzpanzerung beidseits mit schräger Front, Kommandanten-Periskop, Richtschützenoptik, Nebelwerfer, Spike-Werfer, Antennen
  for (const [s, x0] of [[1, 1.00], [-1, -0.38]]) {
    const ring = (x, ein) => [[2.02 + ein, 0.30 - ein], [2.02 + ein, -1.95 + ein], [2.62 - ein, -1.95 + ein], [2.62 - ein, 0.02 - ein], [2.40, 0.30 - ein]].map(([y, z]) => [x, y, z]);
    turm.huelle('lack', [ring(x0, 0), ring(x0 + s * 0.10, 0), ring(x0 + s * 0.15, 0.06)]);
    const xa = x0 + s * 0.15;
    turm.q('dunkel', [xa, xa + s * 0.03].sort((a, b) => a - b), [2.18, 2.46], [-1.40, -1.12]);            // Sensorfeld
    turm.q('glas', [xa + s * 0.03, xa + s * 0.036].sort((a, b) => a - b), [2.23, 2.41], [-1.36, -1.16]);
    if (!lod) for (let i = 0; i < 4; i++) for (let j = 0; j < 2; j++) {   // Nebelwerfer: zwei Reihen Rohre, nach vorn oben
      const x = xa + s * 0.02, y = 2.22 + j * 0.13, z = -1.92 + i * 0.13;
      turm.huelle('dunkel', [[[x, y - 0.05, z - 0.045], [x, y - 0.05, z + 0.045], [x, y + 0.05, z + 0.045], [x, y + 0.05, z - 0.045]], [[x + s * 0.14, y + 0.03, z - 0.02], [x + s * 0.14, y + 0.03, z + 0.07], [x + s * 0.14, y + 0.12, z + 0.07], [x + s * 0.14, y + 0.12, z - 0.02]]]);
    }
  }
  // Dachplatte und Staukorb am Heck
  turm.q('lack', [-0.36, 0.98], [2.60, 2.68], [-1.85, 0.0]);
  if (!lod) { for (const y of [2.1, 2.36, 2.6]) turm.q('dunkel', [-0.40, 1.02], [y, y + 0.025], [-2.36, -2.335]); for (let x = -0.40; x <= 1.0; x += 0.23) turm.q('dunkel', [x, x + 0.025], [2.1, 2.62], [-2.36, -2.335]); }
  // Kommandanten-Periskop (links hinten): Fuß, Mast, Kopf mit zwei Fenstern
  turm.q('lack', [0.50, 0.86], [2.68, 2.84], [-1.38, -1.00]);
  turm.q('dunkel', [0.60, 0.76], [2.84, 3.00], [-1.27, -1.11]);
  turm.q('lack', [0.46, 0.90], [3.00, 3.34], [-1.36, -1.02]);
  turm.q('glas', [0.50, 0.72], [3.06, 3.28], [-1.02, -1.005]); turm.q('glas', [0.76, 0.86], [3.12, 3.24], [-1.02, -1.005]);
  // Richtschützenoptik rechts vorn
  turm.q('lack', [-0.34, 0.06], [2.68, 2.92], [-0.55, -0.05]);
  turm.q('glas', [-0.29, 0.01], [2.72, 2.87], [-0.05, -0.035]);
  // Spike-Werfer außen an der linken Turmseite
  turm.q('lack', [1.17, 1.46], [2.18, 2.54], [-0.55, 0.45]);
  for (const y of [2.27, 2.45]) turm.q('dunkel', [1.23, 1.40], [y - 0.07, y + 0.07], [0.45, 0.465]);
  // Antennen am Turmheck
  if (!lod) for (const x of [-0.26, 0.9]) { turm.q('dunkel', [x - 0.045, x + 0.045], [2.68, 2.80], [-1.80, -1.71]); turm.q('dunkel', [x - 0.011, x + 0.011], [2.80, 3.85], [-1.766, -1.744]); }
  // --- Kanone MK 30-2 nach Zeichnung und Foto (Commons „Puma, first series“): Gehäuse mit schräg ansteigender Unterkante (Knick), daran ein gelochter Träger
  // mit abfallender Oberkante, unten die Rohrwiege, vorn Rohr und Mündungsbremse. y relativ zur Rohrachse; Mündung bleibt, wo das Spiel sie erwartet.
  const [zx, zy] = zapf;
  const quer = (z, b, unten, ob) => [[zx - b, zy + unten, z], [zx + b, zy + unten, z], [zx + b, zy + ob, z], [zx - b, zy + ob, z]];
  rohr.huelle('lack', [quer(0.40, 0.17, -0.145, 0.18), quer(1.10, 0.105, -0.075, 0.165)]);   // Gehäuse
  const oberK = z => 0.165 - (z - 1.10) * (0.095 / 0.82);
  rohr.huelle('oliv', [quer(1.10, 0.080, -0.025, oberK(1.10)), quer(1.92, 0.065, -0.025, oberK(1.92))]);                    // Träger
  rohr.huelle('dunkel', [quer(1.08, 0.060, -0.075, -0.025), quer(1.94, 0.045, -0.060, -0.025)]);                            // Wiege unter dem Rohr
  if (!lod) {
    for (let i = 0; i < 7; i++) {   // runde Löcher beidseits, nach vorn kleiner
      const z = 1.18 + i * 0.108, r = 0.052 - i * 0.0050, y = zy + (oberK(z) - 0.025) / 2;
      for (const s of [1, -1]) { const x = zx + s * (0.080 - (z - 1.10) * (0.015 / 0.82) + 0.003); const p = k => [x, y + r * Math.sin(k * Math.PI / 5), z - s * r * Math.cos(k * Math.PI / 5)];
        for (let k = 1; k < 9; k++) rohr.f.loch.drei(...[p(0), p(k), p(k + 1)].map(q => q.map((v, j) => v - zapf[j]))); }
    }
    for (const z of [1.108, 1.90]) rohr.q('dunkel', [zx - 0.088, zx + 0.088], [zy - 0.03, zy + oberK(z)], [z - 0.012, z + 0.012]);   // Spanten
  }
  const rund = (art, z0, z1, r) => rohr.huelle(art, [z0, z1].map(z => [...Array(lod ? 6 : 12).keys()].map(i => { const w = i * 2 * Math.PI / (lod ? 6 : 12); return [zx + r * Math.cos(w), zy + r * Math.sin(w), z]; })));
  rund('dunkel', 1.90, 2.10, 0.030); rund('dunkel', 1.96, 2.01, 0.048); rund('dunkel', 2.09, 2.30, 0.062);
  return { wanne, turm, rohr };
}

// ============================================================ Puma ============================================================
// PUMA_IFV.stl: x quer, y längs (vorn = −y, Rohr dort), z oben; Bauteile als getrennte Schalen (Wanne, Turm, 12 Laufrollen, Kleinteile)
const PUMA_GANZ = path.join(QUELLE, 'thingiverse-puma/entpackt/files/PUMA_IFV.stl');
const PG = { xm: 303, ym: 174, boden: 1, turmAchse: [303, 238, 166], zapfen: [302, 112, 195] };
const puLage = (x, y, z) => [(x - PG.xm) * S_PUMA, (z - PG.boden) * S_PUMA, -(y - PG.ym) * S_PUMA];
async function puma(lod) {
  const P = stlLaden(PUMA_GANZ), m = verschweissen(P, (x, y, z) => [x, y, z]);
  // Schalen bestimmen
  const n = m.pos.length / 3, el = new Int32Array(n).map((_, i) => i), find = a => { while (el[a] !== a) { el[a] = el[el[a]]; a = el[a]; } return a; };
  for (let t = 0; t < m.idx.length; t += 3) { const a = find(m.idx[t]), b = find(m.idx[t + 1]), c = find(m.idx[t + 2]); el[b] = a; el[c] = a; }
  const box = new Map();
  for (let i = 0; i < n; i++) { const r = find(i); const b = box.get(r) ?? [1e9, 1e9, 1e9, -1e9, -1e9, -1e9]; for (let k = 0; k < 3; k++) { b[k] = Math.min(b[k], m.pos[i * 3 + k]); b[k + 3] = Math.max(b[k + 3], m.pos[i * 3 + k]); } box.set(r, b); }
  const istTurm = b => b[2] >= 160 && b[0] > 200 && b[3] < 410 && b[1] > -40;
  // 0.93.1 auch Treib-/Leitrad (bis z 100) zum Laufwerk; schräge Kettenstücke vorn/hinten in den Kettenspuren ebenfalls (sonst im Tarnmuster)
  const istRad = b => b[5] < 100 && b[2] > 3 && (b[3] - b[0]) < 60;
  const kettenSchraeg = v => v.every(([x, y, z]) => (x < 228 || x > 372) && (y < -25 || y > 385) && z < 100);
  const tri = { wanne: [], lauf: [], turm: [], rohr: [] };
  for (let t = 0; t < m.idx.length; t += 3) {
    const b = box.get(find(m.idx[t])), v = [0, 1, 2].map(e => [0, 1, 2].map(k => m.pos[m.idx[t + e] * 3 + k]));
    let ziel;
    // 0.93.0 Rohr = alles im Rohrquerschnitt, was vor den Zapfen reicht (die langen Manteldreiecke reichen über den Zapfen zurück; vorher fielen sie an den Turm,
    // und nur die Mündung drehte sich)
    if (istTurm(b)) ziel = v.every(([x, , z]) => Math.abs(x - PG.zapfen[0]) < 20 && z > 183 && z < 208) && Math.min(...v.map(p => p[1])) < PG.zapfen[1] ? 'rohr' : 'turm';
    else if (istRad(b) || v.every(([, , z]) => z < 26) || kettenSchraeg(v)) ziel = 'lauf';
    else ziel = 'wanne';
    if (ziel === 'turm' && v.some(p => puLage(...p)[2] > 0.9)) continue;   // 10.12. Reste des alten Rohrkegels, die im Turmnetz steckten
    for (const p of v) tri[ziel].push(...p);
  }
  const achse = puLage(...PG.turmAchse), zapf = puLage(...PG.zapfen);
  const turmT = (x, y, z) => { const p = puLage(x, y, z); return [p[0] - achse[0], p[1] - achse[1], p[2] - achse[2]]; };
  const rohrT = (x, y, z) => { const p = puLage(x, y, z); return [p[0] - zapf[0], p[1] - zapf[1], p[2] - zapf[2]]; };
  const ziele = lod ? { wanne: 1000, lauf: 700, turm: 700, rohr: 80 } : { wanne: 12000, lauf: 9000, turm: 9000, rohr: 1200 };
  const teil = (name, T) => kompakt(vereinfachen(kleinesWeg(verschweissen(Float32Array.from(tri[name]), T), 0.06), ziele[name]));
  const mw = teil('wanne', puLage), ml = teil('lauf', puLage), mt = teil('turm', turmT), mr = teil('rohr', rohrT);

  const doc = new Document(), buf = doc.createBuffer(), szene = doc.createScene('puma'); doc.getRoot().setDefaultScene(szene);
  const tarn = doc.createTexture('tarn_puma').setImage(await natoTextur(512)   /* 9.12. NATO-Dreifarbtarnung mit großen Flächen */).setMimeType('image/png');
  const lack = doc.createMaterial('lack').setBaseColorTexture(tarn).setRoughnessFactor(0.8).setMetallicFactor(0.05);
  const laufM = doc.createMaterial('laufwerk').setBaseColorFactor([...lin('#2b2b28'), 1]).setRoughnessFactor(0.95).setMetallicFactor(0);
  const rohrM = doc.createMaterial('rohr').setBaseColorFactor([...lin('#30332c'), 1]).setRoughnessFactor(0.6).setMetallicFactor(0.2);
  const acc = (t, a) => doc.createAccessor().setType(t).setArray(a).setBuffer(buf);
  const prim = (mm, mat) => { const { P, N, T } = normalenUndUV(mm, 4.5); return doc.createPrimitive().setMaterial(mat).setAttribute('POSITION', acc('VEC3', P)).setAttribute('NORMAL', acc('VEC3', N)).setAttribute('TEXCOORD_0', acc('VEC2', T)); };
  const wanne = doc.createNode('wanne').setMesh(doc.createMesh('wanne').addPrimitive(prim(mw, lack)));
  szene.addChild(wanne);
  szene.addChild(doc.createNode('laufwerk').setMesh(doc.createMesh('laufwerk').addPrimitive(prim(ml, laufM))));
  const turm = doc.createNode('turm').setTranslation(achse).setMesh(doc.createMesh('turm').addPrimitive(prim(mt, lack)));
  // 0.93.0 Gregor: „Die Kanone dreht um die Spitze, sie muss um die Basis drehen“ – das Netz hängt an einem Kindknoten: meshopt quantisiert sonst
  // den Knoten `rohr` selbst und legt seinen Ursprung (= Drehpunkt) in die Mitte des Rohrs
  const rohr = doc.createNode('rohr').setTranslation(zapf.map((v, k) => v - achse[k]));
  rohr.addChild(doc.createNode('rohr_netz').setMesh(doc.createMesh('rohr')));   // 10.12. eigene Form aus pumaTeile statt des Kegels aus dem Druckmodell
  turm.addChild(rohr); szene.addChild(turm);
  const farbe = (name, hex, r = 0.8, m = 0.05) => doc.createMaterial(name).setBaseColorFactor([...lin(hex), 1]).setRoughnessFactor(r).setMetallicFactor(m);
  const mats = { lack, dunkel: farbe('dunkel', '#2a2d27', 0.7, 0.15), glas: farbe('optik', '#35607c', 0.15, 0.6), rot: farbe('warnrot', '#b3261e'), weiss: farbe('warnweiss', '#d9d9d2'), oliv: farbe('traeger', '#5c6b48'), loch: farbe('loch', '#070807', 1, 0) };
  const zapfW = zapf, T = pumaTeile(doc, buf, lod, mats, achse, zapfW);
  T.wanne.in(wanne.getMesh()); T.turm.in(turm.getMesh()); T.rohr.in(rohr.listChildren()[0].getMesh());
  // 10.12. Kreuz wie in der Zeichnung an den Turmseiten (vorher an der Wanne, dort sitzen jetzt die Schürzen)
  const kreuz = doc.createNode('kreuz').setTranslation([0.31, 0, 0]); turm.addChild(kreuz);   // Mitte zwischen den beiden Turmwänden (der Turm sitzt nicht mittig)
  await abzeichen(doc, buf, kreuz, SVG_KREUZ, 0.84, 2.30 - achse[1], -0.88 - achse[2], 0.34);
  await doc.transform(weld(), prune(), dedup(), textureCompress({ encoder: sharp, targetFormat: 'webp', resize: lod ? [256, 256] : [1024, 1024], quality: 82, pattern: /^(tarn|abz)_/ }), meshopt({ encoder: MeshoptEncoder, level: lod ? 'high' : 'medium' }));
  const datei = lod ? 'puma_lod.glb' : 'puma.glb';
  await io.write(path.join(AUS, datei), doc);
  const g = getBounds(szene), wb = getBounds(wanne);
  console.log(`${datei}: ${Math.round(dreiecke(doc))} Dreiecke, ${(fs.statSync(path.join(AUS, datei)).size / 1024).toFixed(0)} KB, l ${(g.max[2] - g.min[2]).toFixed(2)} b ${(g.max[0] - g.min[0]).toFixed(2)} h ${g.max[1].toFixed(2)}, Wanne z ${wb.min[2].toFixed(2)}..${wb.max[2].toFixed(2)}, Box z ${g.min[2].toFixed(2)}..${g.max[2].toFixed(2)}; turm ${achse.map(v => v.toFixed(2))} > rohr ${zapf.map((v, k) => (v - achse[k]).toFixed(2))}`);
}

// ============================================================ Ozelot ============================================================
const OZELOT = path.join(QUELLE, 'sketchfab-ozelot/ozelot_adityakm_7f64c453.glb');
const OZ_LAENGE = 4.78;   // Wiesel 2 Länge über alles (m)

async function ozelot(lod) {
  const doc = await io.read(OZELOT), root = doc.getRoot(), szene = root.listScenes()[0];
  // alles in Weltkoordinaten backen, dann auf Meter bringen, Boden y = 0, mittig
  for (const n of root.listNodes()) if (n.getMesh()) { transformMesh(n.getMesh(), n.getWorldMatrix()); }
  for (const n of root.listNodes()) { n.setTranslation([0, 0, 0]).setRotation([0, 0, 0, 1]).setScale([1, 1, 1]); }
  const b = getBounds(szene), s = OZ_LAENGE / (b.max[2] - b.min[2]), cx = (b.max[0] + b.min[0]) / 2, cz = (b.max[2] + b.min[2]) / 2;
  const M = [s, 0, 0, 0, 0, s, 0, 0, 0, 0, s, 0, -cx * s, -b.min[1] * s, -cz * s, 1];
  for (const m of root.listMeshes()) transformMesh(m, M);
  await doc.transform(prune(), dedup(), weld(), ...(lod ? [simplify({ simplifier: MeshoptSimplifier, ratio: 0.2, error: 0.02 })] : []), textureCompress({ encoder: sharp, targetFormat: 'webp', resize: lod ? [256, 256] : [1024, 1024], quality: 82 }), meshopt({ encoder: MeshoptEncoder, level: lod ? 'high' : 'medium' }));
  const datei = lod ? 'ozelot_lod.glb' : 'ozelot.glb';
  await io.write(path.join(AUS, datei), doc);
  const g = getBounds(szene);
  console.log(`${datei}: ${Math.round(dreiecke(doc))} Dreiecke, ${(fs.statSync(path.join(AUS, datei)).size / 1024).toFixed(0)} KB, Maße l ${(g.max[2] - g.min[2]).toFixed(2)} b ${(g.max[0] - g.min[0]).toFixed(2)} h ${g.max[1].toFixed(2)}`);
  for (const n of root.listNodes()) if (n.getMesh()) { const nb = getBounds(n); console.log(`  ${n.getName()} ${n.getMesh().listPrimitives().map(p => p.getMaterial()?.getName()).join(',')} ${nb.min.map(v => v.toFixed(2))}..${nb.max.map(v => v.toFixed(2))}`); }
}

const wahl = process.argv.slice(2).length ? process.argv.slice(2) : ['skyranger', 'ozelot'];
for (const a of wahl) {
  if (a === 'skyranger') { await skyranger(false); await skyranger(true); }
  else if (a === 'puma') { await puma(false); await puma(true); }
  else if (a === 'ozelot') { await ozelot(false); await ozelot(true); }
  else console.log('unbekannt:', a);
}

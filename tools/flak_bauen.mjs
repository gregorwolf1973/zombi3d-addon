// Gefecht (5.12.2026): Flugabwehr der Bundeswehr → zombi3d/client/modelle/fahrzeuge/<art>.glb + <art>_lod.glb
//   skyranger – Skyranger 30 nach Art des Boxer-Flugabwehrsystems: Wanne = boxer.glb (ScurvyWoof, CC BY), Turm = Turm des „PUMA IFV“ von Blackwin62
//               (Thingiverse thing:4961768, CC BY; der echte Boxer RCT30 trägt ebenfalls den Puma-Turm), dazu eigene Formen: Radarblock mit vier Antennenflächen,
//               Optik-Kopf, Flugkörperbehälter links/rechts. MELLS-Werfer des Puma-Turms entfällt.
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
import { fleckTextur, SVG_KREUZ } from './tarnmuster.mjs';

const hier = path.dirname(new URL(import.meta.url).pathname);
const QUELLE = path.join(hier, '../../zombi3d-quellen/flak-kandidaten');
const AUS = path.join(hier, '../zombi3d/client/modelle/fahrzeuge');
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
// Puma-Turm-STL: x längs (Rohr nach +x), y quer, z oben; Einheiten des Druckmodells, 312 Einheiten = 3,7 m Wannenbreite des Puma
const PUMA = path.join(QUELLE, 'thingiverse-puma/entpackt/files/PUMA_18.03.21_1_100_Turm.stl');
const S_PUMA = 3.7 / 312;                     // m je STL-Einheit
const TURM_XC = 215, TURM_YC = 197;           // Turmdrehachse im STL (Mitte des Turmkörpers ohne Rohr)
const ZAPFEN = [332, 171, 31.5];
const DECKE = 61;                             // Turmdecke im STL (darüber nur die Kommandantenoptik bis 88)              // Schildzapfen im STL (Rohrachse quer/hoch, Vorderkante Turmkörper)
const istRohr = (x, y, z) => x > 342 && y > 156 && y < 186;   // Rohr samt Mündung
const istMells = (x, y) => x > 322 && y < 158;                 // MELLS-Werfer (rechte Turmseite) – entfällt

async function skyranger(lod) {
  const doc = await io.read(path.join(AUS, lod ? 'boxer_lod.glb' : 'boxer.glb')), root = doc.getRoot(), szene = root.listScenes()[0], buf = root.listBuffers()[0];
  // Maßstab des Boxer-Modells: FAHRZEUGE.boxer.l = 7,9 m auf die Modelllänge
  const b0 = getBounds(szene), f = 7.9 / (b0.max[2] - b0.min[2]), k = S_PUMA / f;   // k: STL-Einheit → Modelleinheit
  // Waffenstation und Antennen des Boxers entfernen (Material.009 = FLW 200 + Antennen; Material.010 = Kleinteil daneben)
  let wegN = 0;
  for (const n of root.listNodes()) { const m = n.getMesh(); if (m && m.listPrimitives().every(p => /^Material\.(009|010)$/.test(p.getMaterial()?.getName() ?? ''))) { n.setMesh(null); wegN++; } }
  // Dachhöhe: flaches Heckdach (Mitte, hinteres Drittel); Sockel der Waffenstation und Luken stecken in den Wannennetzen
  const ZT = (b0.max[2] + b0.min[2]) / 2 - 1.25 / f;   // Turmmitte 1,25 m hinter der Wannenmitte (flaches Missionsmodul)
  const wanne = root.listNodes().filter(n => n.getMesh() && !n.getName().startsWith('netz_rad') && n.getName() !== 'abzeichen');
  let dach = 0;
  for (const n of wanne) for (const p of weltPunkte(n)) if (Math.abs(p[0]) < 0.4 && p[2] < b0.min[2] + 0.4 * (b0.max[2] - b0.min[2]) && p[2] > b0.min[2] + 0.1 * (b0.max[2] - b0.min[2])) dach = Math.max(dach, p[1]);
  // alles über dem Dach unter der Turmfläche entfernen (Waffenstationssockel, Luken): Dreiecke, deren Ecken alle darüber und im Bereich liegen
  const unterTurm = p => p[1] > dach + 0.015 && Math.abs(p[0]) < 1.0 / f && p[2] > ZT - 1.35 / f && p[2] < ZT + 1.55 / f;
  let geloescht = 0;
  for (const n of wanne) {
    const m = n.getWorldMatrix(), w = v => [m[0] * v[0] + m[4] * v[1] + m[8] * v[2] + m[12], m[1] * v[0] + m[5] * v[1] + m[9] * v[2] + m[13], m[2] * v[0] + m[6] * v[1] + m[10] * v[2] + m[14]];
    for (const p of n.getMesh().listPrimitives()) {
      const a = p.getAttribute('POSITION'), ix = p.getIndices(), v = [0, 0, 0], drin = new Uint8Array(a.getCount());
      for (let i = 0; i < a.getCount(); i++) { a.getElement(i, v); drin[i] = unterTurm(w(v)) ? 1 : 0; }
      const alt = ix ? ix.getArray() : Uint32Array.from({ length: a.getCount() }, (_, i) => i), neu = [];
      for (let t = 0; t < alt.length; t += 3) { if (drin[alt[t]] && drin[alt[t + 1]] && drin[alt[t + 2]]) geloescht++; else neu.push(alt[t], alt[t + 1], alt[t + 2]); }
      p.setIndices(doc.createAccessor().setType('SCALAR').setArray(Uint32Array.from(neu)).setBuffer(buf));
    }
  }
  const lack = root.listMaterials().find(m => m.getName() === 'Material');            // Tarnlack der Boxer-Wanne
  const dunkel = doc.createMaterial('sensor').setBaseColorFactor([...lin('#2a2d27'), 1]).setRoughnessFactor(0.55).setMetallicFactor(0.2);
  const glas = doc.createMaterial('optik').setBaseColorFactor([...lin('#1b2630'), 1]).setRoughnessFactor(0.15).setMetallicFactor(0.6);
  const UVM = 1.35;

  // --- STL-Turm laden, zerlegen ---
  const roh = stlLaden(PUMA), turmTri = [], rohrTri = [];
  for (let i = 0; i < roh.length; i += 9) {
    let rohr = true, mells = false;
    for (let e = 0; e < 3; e++) { const x = roh[i + e * 3], y = roh[i + e * 3 + 1], z = roh[i + e * 3 + 2]; if (!istRohr(x, y, z)) rohr = false; if (istMells(x, y)) mells = true; }
    if (mells) continue;
    (rohr ? rohrTri : turmTri).push(...roh.subarray(i, i + 9));
  }
  const turmLokal = (x, y, z) => [(y - TURM_YC) * k, z * k, (x - TURM_XC) * k];
  const zl = turmLokal(...ZAPFEN), rohrLokal = (x, y, z) => { const p = turmLokal(x, y, z); return [p[0] - zl[0], p[1] - zl[1], p[2] - zl[2]]; };
  let mt = kleinesWeg(verschweissen(Float32Array.from(turmTri), turmLokal), 0.12 / f), mr = kleinesWeg(verschweissen(Float32Array.from(rohrTri), rohrLokal), 0.05 / f);
  mt = kompakt(vereinfachen(mt, lod ? 500 : 7000)); mr = kompakt(vereinfachen(mr, lod ? 60 : 900));
  const prim = (m, mat) => { const { P, N, T } = normalenUndUV(m, UVM); const acc = (t, a) => doc.createAccessor().setType(t).setArray(a).setBuffer(buf); return doc.createPrimitive().setMaterial(mat).setAttribute('POSITION', acc('VEC3', P)).setAttribute('NORMAL', acc('VEC3', N)).setAttribute('TEXCOORD_0', acc('VEC2', T)); };

  // Turmmaße (Modelleinheiten, lokal)
  const ext = (m, a) => { let lo = 1e9, hi = -1e9; for (let i = a; i < m.pos.length; i += 3) { lo = Math.min(lo, m.pos[i]); hi = Math.max(hi, m.pos[i]); } return [lo, hi]; };
  const [tx0, tx1] = ext(mt, 0), ty1 = DECKE * k, [tz0, tz1] = ext(mt, 2), m1 = 1 / f;   // ty1: Turmdecke ohne Kommandantenoptik   // m1 = 1 m in Modelleinheiten

  // --- eigene Skyranger-Teile ---
  const lackF = new Formen(UVM), dunkelF = new Formen(UVM), glasF = new Formen(UVM);
  // Radarblock auf dem Turmheck: Sockel, Kasten, vier schräge Antennenflächen (AESA) rundum
  const rz = tz0 + 0.5 * m1, ry = ty1 - 0.12 * m1, rb = 0.36 * m1, rh = 0.48 * m1;
  lackF.quader([-0.15 * m1, 0.15 * m1], [ry, ry + 0.22 * m1], [rz - 0.15 * m1, rz + 0.15 * m1]);
  lackF.quader([-rb, rb], [ry + 0.22 * m1, ry + 0.22 * m1 + rh], [rz - rb, rz + rb]);
  lackF.quader([-rb - 0.03 * m1, rb + 0.03 * m1], [ry + 0.22 * m1 + rh, ry + 0.27 * m1 + rh], [rz - rb - 0.03 * m1, rz + rb + 0.03 * m1]);   // Deckel
  for (let s = 0; s < 4; s++) {   // Antennenflächen, leicht nach oben geneigt
    const w = s * Math.PI / 2, um = [0, 0, rz];
    dunkelF.quader([-0.3 * m1, 0.3 * m1], [ry + 0.28 * m1, ry + 0.22 * m1 + rh - 0.05 * m1], [rz + rb, rz + rb + 0.05 * m1], p => drehY(w, um)(drehX(-0.12, [0, ry + 0.5 * m1, rz + rb])(p)));
  }
  // Optik-Kopf links vorn auf dem Turmdach
  const ox = tx1 - 0.3 * m1, oz = tz1 - 0.55 * m1;
  lackF.quader([ox - 0.08 * m1, ox + 0.08 * m1], [ty1 - 0.05 * m1, ty1 + 0.2 * m1], [oz - 0.12 * m1, oz + 0.12 * m1]);
  lackF.quader([ox - 0.17 * m1, ox + 0.17 * m1], [ty1 + 0.2 * m1, ty1 + 0.46 * m1], [oz - 0.16 * m1, oz + 0.18 * m1]);
  glasF.quader([ox - 0.12 * m1, ox + 0.12 * m1], [ty1 + 0.25 * m1, ty1 + 0.42 * m1], [oz + 0.18 * m1, oz + 0.2 * m1]);
  // Flugkörperbehälter (je 2 Rohre) an beiden Turmseiten, Mündung nach vorn
  for (const sx of [1, -1]) {
    const x0 = sx > 0 ? tx1 + 0.04 * m1 : tx0 - 0.04 * m1, xa = x0 + sx * 0.0, xb = x0 + sx * 0.42 * m1, y0 = 0.35 * m1, y1 = 0.78 * m1, z0 = -0.65 * m1, z1 = 1.05 * m1;
    lackF.quader([Math.min(xa, xb), Math.max(xa, xb)], [y0, y1], [z0, z1]);
    for (const dx of [0.11, 0.31]) glasF.zylZ(x0 + sx * dx * m1, (y0 + y1) / 2, z1, z1 + 0.01 * m1, 0.08 * m1, 8);   // dunkle Rohrdeckel vorn
    lackF.quader([Math.min(x0, x0 - sx * 0.08 * m1), Math.max(x0, x0 - sx * 0.08 * m1)], [0.45 * m1, 0.68 * m1], [0.0, 0.4 * m1]);   // Halter
  }
  // Funkantennen am Wannenheck (ersetzen die entfernten)
  const ant = new Formen(UVM);
  for (const sx of [1, -1]) { const x = sx * 1.0 * m1, z = b0.min[2] + 0.5 * m1; for (let i = 0; i < 4; i++) { const w0 = i * Math.PI / 2, w1 = w0 + Math.PI / 2, r = 0.012 * m1, y0 = dach - 0.05 * m1, y1 = dach + 1.6 * m1; ant.viereck([x + r * Math.cos(w0), y0, z + r * Math.sin(w0)], [x + r * Math.cos(w1), y0, z + r * Math.sin(w1)], [x + r * Math.cos(w1), y1, z + r * Math.sin(w1)], [x + r * Math.cos(w0), y1, z + r * Math.sin(w0)]); } }

  // --- Knoten ---
  const turm = doc.createNode('turm').setTranslation([0, dach - 0.01 * m1, ZT]);
  const tm = doc.createMesh('turm').addPrimitive(prim(mt, lack)).addPrimitive(lackF.primitiv(doc, buf, lack)).addPrimitive(dunkelF.primitiv(doc, buf, dunkel)).addPrimitive(glasF.primitiv(doc, buf, glas));
  turm.setMesh(tm);
  const rohr = doc.createNode('rohr').setTranslation(zl); rohr.addChild(doc.createNode('rohr_netz').setMesh(doc.createMesh('rohr').addPrimitive(prim(mr, dunkel))));   // 0.93.0 Drehpunkt bleibt am Zapfen (siehe Puma)
  turm.addChild(rohr); szene.addChild(turm);
  if (!lod) szene.addChild(doc.createNode('antennen').setMesh(doc.createMesh('antennen').addPrimitive(ant.primitiv(doc, buf, dunkel))));

  await doc.transform(prune(), dedup(), weld(), meshopt({ encoder: MeshoptEncoder, level: lod ? 'high' : 'medium' }));
  const datei = lod ? 'skyranger_lod.glb' : 'skyranger.glb';
  await io.write(path.join(AUS, datei), doc);
  const b = getBounds(szene);
  console.log(`${datei}: ${Math.round(dreiecke(doc))} Dreiecke, ${(fs.statSync(path.join(AUS, datei)).size / 1024).toFixed(0)} KB, Waffenstation-Knoten weg ${wegN}, Dreiecke über Dach weg ${geloescht}, Faktor Modell→m ${f.toFixed(3)}, Dach ${dach.toFixed(3)}`);
  console.log(`  Maße (m): l ${((b.max[2] - b.min[2]) * f).toFixed(2)} b ${((b.max[0] - b.min[0]) * f).toFixed(2)} h ${((b.max[1] - b.min[1]) * f).toFixed(2)}; turm ${turm.getTranslation().map(v => v.toFixed(3))} > rohr ${zl.map(v => v.toFixed(3))}`);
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
    for (const p of v) tri[ziel].push(...p);
  }
  const achse = puLage(...PG.turmAchse), zapf = puLage(...PG.zapfen);
  const turmT = (x, y, z) => { const p = puLage(x, y, z); return [p[0] - achse[0], p[1] - achse[1], p[2] - achse[2]]; };
  const rohrT = (x, y, z) => { const p = puLage(x, y, z); return [p[0] - zapf[0], p[1] - zapf[1], p[2] - zapf[2]]; };
  const ziele = lod ? { wanne: 1000, lauf: 700, turm: 700, rohr: 80 } : { wanne: 12000, lauf: 9000, turm: 9000, rohr: 1200 };
  const teil = (name, T) => kompakt(vereinfachen(kleinesWeg(verschweissen(Float32Array.from(tri[name]), T), 0.06), ziele[name]));
  const mw = teil('wanne', puLage), ml = teil('lauf', puLage), mt = teil('turm', turmT), mr = teil('rohr', rohrT);

  const doc = new Document(), buf = doc.createBuffer(), szene = doc.createScene('puma'); doc.getRoot().setDefaultScene(szene);
  const tarn = doc.createTexture('tarn_puma').setImage(await fleckTextur('#3f4a33', [['#4a3a2a', 9, 0.13], ['#1f201c', 8, 0.09]], 512)).setMimeType('image/png');
  const lack = doc.createMaterial('lack').setBaseColorTexture(tarn).setRoughnessFactor(0.8).setMetallicFactor(0.05);
  const laufM = doc.createMaterial('laufwerk').setBaseColorFactor([...lin('#2b2b28'), 1]).setRoughnessFactor(0.95).setMetallicFactor(0);
  const rohrM = doc.createMaterial('rohr').setBaseColorFactor([...lin('#30332c'), 1]).setRoughnessFactor(0.6).setMetallicFactor(0.2);
  const acc = (t, a) => doc.createAccessor().setType(t).setArray(a).setBuffer(buf);
  const prim = (mm, mat) => { const { P, N, T } = normalenUndUV(mm, 3.0); return doc.createPrimitive().setMaterial(mat).setAttribute('POSITION', acc('VEC3', P)).setAttribute('NORMAL', acc('VEC3', N)).setAttribute('TEXCOORD_0', acc('VEC2', T)); };
  const wanne = doc.createNode('wanne').setMesh(doc.createMesh('wanne').addPrimitive(prim(mw, lack)));
  szene.addChild(wanne);
  szene.addChild(doc.createNode('laufwerk').setMesh(doc.createMesh('laufwerk').addPrimitive(prim(ml, laufM))));
  const turm = doc.createNode('turm').setTranslation(achse).setMesh(doc.createMesh('turm').addPrimitive(prim(mt, lack)));
  // 0.93.0 Gregor: „Die Kanone dreht um die Spitze, sie muss um die Basis drehen“ – das Netz hängt an einem Kindknoten: meshopt quantisiert sonst
  // den Knoten `rohr` selbst und legt seinen Ursprung (= Drehpunkt) in die Mitte des Rohrs
  const rohr = doc.createNode('rohr').setTranslation(zapf.map((v, k) => v - achse[k]));
  rohr.addChild(doc.createNode('rohr_netz').setMesh(doc.createMesh('rohr').addPrimitive(prim(mr, rohrM))));
  turm.addChild(rohr); szene.addChild(turm);
  // Kreuze an den Wannenseiten hinten (Seitenwand aus der Geometrie)
  let xs = 0; for (let i = 0; i < mw.pos.length; i += 3) if (mw.pos[i + 1] > 1.0 && mw.pos[i + 1] < 1.6) xs = Math.max(xs, Math.abs(mw.pos[i]));
  await abzeichen(doc, buf, wanne, SVG_KREUZ, xs, 1.3, -2.2, 0.5);
  await doc.transform(weld(), prune(), dedup(), textureCompress({ encoder: sharp, targetFormat: 'webp', resize: lod ? [256, 256] : [1024, 1024], quality: 82, pattern: /^(tarn|abz)_/ }), meshopt({ encoder: MeshoptEncoder, level: lod ? 'high' : 'medium' }));
  const datei = lod ? 'puma_lod.glb' : 'puma.glb';
  await io.write(path.join(AUS, datei), doc);
  const g = getBounds(szene), wb = getBounds(wanne);
  console.log(`${datei}: ${Math.round(dreiecke(doc))} Dreiecke, ${(fs.statSync(path.join(AUS, datei)).size / 1024).toFixed(0)} KB, l ${(g.max[2] - g.min[2]).toFixed(2)} b ${(g.max[0] - g.min[0]).toFixed(2)} h ${g.max[1].toFixed(2)}, Wanne z ${wb.min[2].toFixed(2)}..${wb.max[2].toFixed(2)}, Box z ${g.min[2].toFixed(2)}..${g.max[2].toFixed(2)}; turm ${achse.map(v => v.toFixed(2))} > rohr ${zapf.map((v, k) => (v - achse[k]).toFixed(2))}, Kreuz x ${xs.toFixed(2)}`);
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

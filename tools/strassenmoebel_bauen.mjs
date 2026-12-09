// Straßenmöbel für Zombi3D: Quellmodelle aus ~/code/zombi3d-quellen/strassenmoebel/<Ordner>/ (Poly Haven CC0, Sketchfab CC BY – siehe LIZENZEN.md dort)
// in kleine, spielfertige GLBs umrechnen: Teile auswählen, Transformationen einbacken, auf echte Größe bringen (Meter), Ursprung = Mitte unten,
// Sichtseite nach +Z, EIN Netz je Material, vereinfachen (meshoptimizer, mit UV/Normalen), Texturen verkleinern (WebP), Meshopt-Kompression.
// Aufruf:  node tools/strassenmoebel_bauen.mjs [name …] [--vorschau] [--quellen <Ordner>]
//   ohne Namen: alle; --vorschau: danach je GLB Bilder (glb_ansicht.mjs) nach <quellen>/strassenmoebel/vorschau/ und vorschau/index.html
// Ziel: zombi3d/client/modelle/strasse/<name>.glb (vorhandene andere Dateien dort bleiben unberührt)
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { NodeIO, Document } from '@gltf-transform/core';
import { ALL_EXTENSIONS, EXTTextureWebP } from '@gltf-transform/extensions';
import { meshopt, getBounds } from '@gltf-transform/functions';
import { MeshoptEncoder, MeshoptDecoder, MeshoptSimplifier } from 'meshoptimizer';
import sharp from 'sharp';

const hier = path.dirname(fileURLToPath(import.meta.url));
const args = process.argv.slice(2);
const vorschau = args.includes('--vorschau');
const qi = args.indexOf('--quellen');
const quellenWurzel = qi >= 0 ? args[qi + 1] : path.join(os.homedir(), 'code', 'zombi3d-quellen');
const namen = args.filter((a, i) => !a.startsWith('--') && args[i - 1] !== '--quellen');
const QUELLE = path.join(quellenWurzel, 'strassenmoebel');
const ZIEL = path.join(hier, '..', 'zombi3d', 'client', 'modelle', 'strasse');
const VORSCHAU = path.join(QUELLE, 'vorschau');
await Promise.all([MeshoptEncoder.ready, MeshoptDecoder.ready, MeshoptSimplifier.ready]); MeshoptSimplifier.useExperimentalFeatures = true;
const io = new NodeIO().registerExtensions(ALL_EXTENSIONS).registerDependencies({ 'meshopt.encoder': MeshoptEncoder, 'meshopt.decoder': MeshoptDecoder });

// ------------------------------------------------------------------ Modelle
// nimm(knotenname, pfad, meshname) → Teil behalten?   achse: 'pca' = längste waagerechte Achse auf X drehen   drehY: danach zusätzlich um Y (Grad; 180 = Vorderseite wechseln)
// groesse: { hoehe | laenge }  (Meter)   oben: Oberseite bei y = Wert statt Boden bei 0 (Schachtdeckel)   normal/orm: true/false = erzwingen, sonst nach Messung
const alle = n => !!n;
const MODELLE = [
  { name: 'muelleimer', ordner: 'muelleimer_lyskilde/original.glb', nimm: (n, p, m) => m === 'TrashCan_Grey_TrashCan(Grey)_0', groesse: { hoehe: 0.95 }, tris: 1200, tex: 512 },
  { name: 'betonleitwand', ordner: 'concrete_road_barrier/concrete_road_barrier_1k.gltf', nimm: alle, groesse: { faktor: 1 /* Vorgabe war 3,0 m Länge = Faktor 1,94 → 1,6 m hoch; Originalmaß (1,54 × 0,83 m) ist wirklichkeitsnah */ }, tris: 1500, tex: 512 },
  { name: 'pflanzkuebel', ordner: 'planter_box_01/planter_box_01_1k.gltf', nimm: alle, groesse: { laenge: 1.6 }, tris: 1500, tex: 512 },
  { name: 'verteilerkasten', ordner: 'utility_box_01/utility_box_01_1k.gltf', nimm: alle, groesse: { hoehe: 1.25 }, tris: 1200, tex: 512 },
  { name: 'hydrant', ordner: 'fire_hydrant/fire_hydrant_1k.gltf', nimm: n => !n.includes('aged'), groesse: { hoehe: 0.95 }, tris: 2500, tex: 512 },
  { name: 'schachtdeckel', ordner: 'water_manhole_cover/water_manhole_cover_1k.gltf', nimm: alle, groesse: { laenge: 0.65 }, oben: 0.01, ersatzScheibe: 'water_manhole_cover', tris: 400, tex: 512 },
  { name: 'bank', ordner: 'modular_street_seating/modular_street_seating_1k.gltf',
    nimm: n => ['crossbar', 'legs_double', 'legs_single', 'suspended_support_01', 'back_support_r', 'back_support_l', 'arm_rest_01', 'arm_rest_02', 'seat', 'seat_back'].includes(n),
    groesse: { faktor: 1 /* Vorgabe 1,8 m Länge = Faktor 0,73 → nur 0,64 m hoch; Original 2,4 × 0,87 m */ }, tris: 3000, tex: 512 },
  { name: 'strommast', ordner: 'modular_electricity_poles/modular_electricity_poles_1k.gltf', nimm: n => n.startsWith('preset_02_'), groesse: { hoehe: 9 }, tris: 3000, tex: 512 },
  { name: 'schaukel', ordner: 'spielplatz_sergei/original.glb', nimm: n => ['Cylinder006__0', 'Cylinder007__0', 'Cylinder008__0'].includes(n), achse: 'pca', groesse: { hoehe: 2.3 }, tris: 1500, tex: 512 },
  { name: 'wippe', ordner: 'spielplatz_sergei/original.glb', nimm: n => ['Cylinder003__0', 'Line001__0'].includes(n), achse: 'pca', groesse: { laenge: 3.2 }, tris: 1500, tex: 512 },
  { name: 'klettergeruest', ordner: 'spielplatz_sergei/original.glb', nimm: n => n === 'Circle002__0', achse: 'pca', groesse: { laenge: 3.5 }, tris: 1500, tex: 512 },
  { name: 'altglas', ordner: 'altglas_container_matousek/original.glb', nimm: alle, bodenKappen: 0.06, groesse: { hoehe: 1.75 }, tris: 3000, tex: 512 },
  { name: 'litfass', ordner: 'litfasssaeule_olexx/original.glb', nimm: alle, groesse: { hoehe: 3.2 }, tris: 1000, tex: 1024 },
  // Siemens-Signalgeber (Signalrenders, CC BY): 3 × 200 mm für Fahrzeuge, 2 × 200 mm für Fußgänger; Maße des Originals sind Meter
  { name: 'ampel_kfz', ordner: 'ampel_siemens/original.glb', nimm: (n, p) => p.includes('/Cylinder.008_9/'), groesse: { faktor: 1 }, tris: 1500, tex: 512 },
  { name: 'ampel_fuss', ordner: 'ampel_siemens/original.glb', nimm: (n, p) => p.includes('/Cylinder.007_8/'), groesse: { faktor: 1 }, tris: 1200, tex: 512 },
  { name: 'haltestelle', ordner: 'bushaltestelle_ottto3d/original.glb', nimm: alle, groesse: { laenge: 4.0 }, tris: 5000, tex: 1024 },
];
// Ausrichtung/Feinheiten je Modell (nach Sichtprüfung der Vorschaubilder ergänzt)
const FEIN = {
  muelleimer: { drehY: 180 }, verteilerkasten: { drehY: 0 }, bank: { drehY: 0 }, haltestelle: { drehY: 0 }, altglas: { drehY: 0 }, litfass: { drehY: 0 },
  schaukel: { drehY: 0 }, wippe: { drehY: 0 }, klettergeruest: { drehY: 0 }, betonleitwand: { drehY: 0 }, strommast: { drehY: 0 }, hydrant: { drehY: 0 },
};

// ------------------------------------------------------------------ Mathe
const mulPunkt = (m, x, y, z) => [m[0] * x + m[4] * y + m[8] * z + m[12], m[1] * x + m[5] * y + m[9] * z + m[13], m[2] * x + m[6] * y + m[10] * z + m[14]];
function kofaktor3(m) {   // Normalenmatrix (inverse transponierte 3×3, Vorzeichen der Determinante berücksichtigt), spaltenweise
  const a = m[0], b = m[1], c = m[2], d = m[4], e = m[5], f = m[6], g = m[8], h = m[9], i = m[10];
  const det = a * (e * i - f * h) - d * (b * i - c * h) + g * (b * f - c * e), s = Math.sign(det) || 1;
  return { det, k: [(e * i - f * h) * s, (f * g - d * i) * s, (d * h - e * g) * s, (c * h - b * i) * s, (a * i - c * g) * s, (b * g - a * h) * s, (b * f - c * e) * s, (c * d - a * f) * s, (a * e - b * d) * s] };
}

// ------------------------------------------------------------------ Teile einsammeln (Welt-Transformation einbacken, je Material zusammenfassen)
function sammeln(doc, cfg) {
  const gruppen = new Map();   // Material → { pos, nor, uv, idx }
  const pfadVon = n => { const t = []; for (let p = n; p; p = p.getParentNode?.()) t.unshift(p.getName()); return t.join('/'); };
  for (const node of doc.getRoot().listNodes()) {
    const mesh = node.getMesh(); if (!mesh || !cfg.nimm(node.getName(), pfadVon(node), mesh.getName())) continue;
    const W = node.getWorldMatrix(), { det, k } = kofaktor3(W);
    for (const prim of mesh.listPrimitives()) {
      const mat = prim.getMaterial(), P = prim.getAttribute('POSITION'), N = prim.getAttribute('NORMAL'), T = prim.getAttribute('TEXCOORD_0');
      if (!P || !N || !T) throw new Error(`${cfg.name}: ${mesh.getName()} ohne Normalen/UV`);
      const schluessel = cfg.ersatzScheibe && node.getName() === cfg.ersatzScheibe ? 'ersatz' : mat;   // Gitterdeckel: Geometrie nur zum Messen, wird durch eine Scheibe ersetzt
      let g = gruppen.get(schluessel); if (!g) gruppen.set(schluessel, (g = { pos: [], nor: [], uv: [], idx: [], n: 0, ersatz: schluessel === 'ersatz', mat }));
      const nv = P.getCount(), p = P.getArray(), nn = N.getArray(), uv = T.getArray(), ind = prim.getIndices()?.getArray() ?? Array.from({ length: nv }, (_, i) => i);
      for (let i = 0; i < nv; i++) {
        const q = mulPunkt(W, p[i * 3], p[i * 3 + 1], p[i * 3 + 2]); g.pos.push(...q);
        const x = nn[i * 3], y = nn[i * 3 + 1], z = nn[i * 3 + 2];
        const nx = k[0] * x + k[3] * y + k[6] * z, ny = k[1] * x + k[4] * y + k[7] * z, nz = k[2] * x + k[5] * y + k[8] * z, l = Math.hypot(nx, ny, nz) || 1;
        g.nor.push(nx / l, ny / l, nz / l); g.uv.push(uv[i * 2], uv[i * 2 + 1]);
      }
      for (let i = 0; i < ind.length; i += 3) g.idx.push(det < 0 ? g.n + ind[i] : g.n + ind[i], det < 0 ? g.n + ind[i + 2] : g.n + ind[i + 1], det < 0 ? g.n + ind[i + 1] : g.n + ind[i + 2]);
      g.n += nv;
    }
  }
  if (!gruppen.size) throw new Error(`${cfg.name}: keine Teile gewählt`);
  return [...gruppen].map(([, g]) => ({ mat: g.mat, ersatz: g.ersatz, pos: Float32Array.from(g.pos), nor: Float32Array.from(g.nor), uv: Float32Array.from(g.uv), idx: Uint32Array.from(g.idx) }));
}

// ------------------------------------------------------------------ Ausrichten und Skalieren
function ausrichten(gr, cfg, fein) {
  const alleP = gr.flatMap(g => [g.pos]);
  let rot = (fein.drehY ?? 0) * Math.PI / 180;
  if (cfg.achse === 'pca') {   // längste waagerechte Hauptachse (Eckpunkte, flächengewichtet über Dreiecksmitten) auf X
    let sx = 0, sz = 0, sxx = 0, szz = 0, sxz = 0, n = 0;
    for (const g of gr) for (let i = 0; i < g.idx.length; i += 3) { const a = g.idx[i] * 3, b = g.idx[i + 1] * 3, c = g.idx[i + 2] * 3; const x = (g.pos[a] + g.pos[b] + g.pos[c]) / 3, z = (g.pos[a + 2] + g.pos[b + 2] + g.pos[c + 2]) / 3; sx += x; sz += z; sxx += x * x; szz += z * z; sxz += x * z; n++; }
    const mx = sx / n, mz = sz / n, cxx = sxx / n - mx * mx, czz = szz / n - mz * mz, cxz = sxz / n - mx * mz;
    const phi = 0.5 * Math.atan2(2 * cxz, cxx - czz);   // Winkel der Hauptachse zur X-Achse (in der x/z-Ebene)
    rot += phi;                                          // Drehung um Y um +phi macht aus Achse (cos φ, 0, sin φ) die X-Achse
  }
  const c = Math.cos(rot), s = Math.sin(rot);
  for (const g of alleP.length ? gr : []) for (const [arr] of [[g.pos], [g.nor]]) for (let i = 0; i < arr.length; i += 3) { const x = arr[i], z = arr[i + 2]; arr[i] = c * x + s * z; arr[i + 2] = -s * x + c * z; }
  // Maße
  const b = { min: [1e9, 1e9, 1e9], max: [-1e9, -1e9, -1e9] };
  const messen = () => { for (const g of gr) for (let i = 0; i < g.pos.length; i += 3) for (let k = 0; k < 3; k++) { b.min[k] = Math.min(b.min[k], g.pos[i + k]); b.max[k] = Math.max(b.max[k], g.pos[i + k]); } };
  messen();
  const dx = b.max[0] - b.min[0], dy = b.max[1] - b.min[1], dz = b.max[2] - b.min[2];
  // Modelle ohne PCA: längere waagerechte Seite soll bei „laenge“ auf X liegen
  if (cfg.groesse.laenge && cfg.achse !== 'pca' && dz > dx * 1.05 && !fein.nichtDrehen) throw new Error(`${cfg.name}: Längsachse liegt auf Z (dx ${dx.toFixed(2)}, dz ${dz.toFixed(2)}) – achse: 'pca' setzen`);
  const faktor = cfg.groesse.faktor ?? (cfg.groesse.hoehe ? cfg.groesse.hoehe / dy : cfg.groesse.laenge / Math.max(dx, dz));
  const cx = (b.min[0] + b.max[0]) / 2, cz = (b.min[2] + b.max[2]) / 2, y0 = cfg.oben != null ? b.max[1] : b.min[1], yv = cfg.oben ?? 0;
  for (const g of gr) for (let i = 0; i < g.pos.length; i += 3) { g.pos[i] = (g.pos[i] - cx) * faktor; g.pos[i + 1] = (g.pos[i + 1] - y0) * faktor + yv; g.pos[i + 2] = (g.pos[i + 2] - cz) * faktor; }
  return faktor;
}

// Dreiecke, die ganz unter dem Boden liegen, entfernen (Schachtdeckel-Unterseite)
function unterBodenKappen(g, grenze = -0.0005) {
  const neu = [];
  for (let i = 0; i < g.idx.length; i += 3) { const a = g.idx[i], b = g.idx[i + 1], c = g.idx[i + 2]; if (Math.max(g.pos[a * 3 + 1], g.pos[b * 3 + 1], g.pos[c * 3 + 1]) > grenze) neu.push(a, b, c); }
  g.idx = Uint32Array.from(neu);
  for (let i = 1; i < g.pos.length; i += 3) if (g.pos[i] < 0) g.pos[i] = 0;   // Rest flach auf den Boden
}

// ------------------------------------------------------------------ Vereinfachen
function verdichten(g, idx) {   // nur benutzte Eckpunkte behalten
  const map = new Int32Array(g.pos.length / 3).fill(-1); let n = 0; const pos = [], nor = [], uv = [];
  const neu = Uint32Array.from(idx, i => { if (map[i] < 0) { map[i] = n++; pos.push(g.pos[i * 3], g.pos[i * 3 + 1], g.pos[i * 3 + 2]); nor.push(g.nor[i * 3], g.nor[i * 3 + 1], g.nor[i * 3 + 2]); uv.push(g.uv[i * 2], g.uv[i * 2 + 1]); } return map[i]; });
  return { ...g, pos: Float32Array.from(pos), nor: Float32Array.from(nor), uv: Float32Array.from(uv), idx: neu };
}
// Eckpunkte mit gleicher Lage und gleichen UV zusammenlegen (Normalen bleiben unberücksichtigt) – sonst ist jede Hartkante eine „Naht“ und der Vereinfacher kommt nicht weit
function verschweissen(g) {
  const karte = new Map(), pos = [], uv = [], q = v => Math.round(v * 1e5);
  const neu = Uint32Array.from(g.idx, i => {
    const k = `${q(g.pos[i * 3])},${q(g.pos[i * 3 + 1])},${q(g.pos[i * 3 + 2])},${q(g.uv[i * 2])},${q(g.uv[i * 2 + 1])}`; let n = karte.get(k);
    if (n === undefined) { n = pos.length / 3; karte.set(k, n); pos.push(g.pos[i * 3], g.pos[i * 3 + 1], g.pos[i * 3 + 2]); uv.push(g.uv[i * 2], g.uv[i * 2 + 1]); } return n;
  });
  const idx = []; for (let i = 0; i < neu.length; i += 3) if (neu[i] !== neu[i + 1] && neu[i + 1] !== neu[i + 2] && neu[i] !== neu[i + 2]) idx.push(neu[i], neu[i + 1], neu[i + 2]);
  return { pos: Float32Array.from(pos), uv: Float32Array.from(uv), idx: Uint32Array.from(idx) };
}
// Normalen neu berechnen: flächengewichtet, Hartkanten ab KNICK Grad (Eckpunkte werden je Normalenklasse verdoppelt)
const KNICK = 42;
function normalenNeu(w) {
  const nt = w.idx.length / 3, fn = new Float32Array(nt * 3), nv = w.pos.length / 3, um = Array.from({ length: nv }, () => []);
  for (let t = 0; t < nt; t++) {
    const [a, b, c] = [w.idx[t * 3], w.idx[t * 3 + 1], w.idx[t * 3 + 2]], P = i => [w.pos[i * 3], w.pos[i * 3 + 1], w.pos[i * 3 + 2]], A = P(a), B = P(b), C = P(c);
    const u = [B[0] - A[0], B[1] - A[1], B[2] - A[2]], v = [C[0] - A[0], C[1] - A[1], C[2] - A[2]];
    fn.set([u[1] * v[2] - u[2] * v[1], u[2] * v[0] - u[0] * v[2], u[0] * v[1] - u[1] * v[0]], t * 3);   // Länge = 2 × Fläche
    um[a].push(t); um[b].push(t); um[c].push(t);
  }
  const cosK = Math.cos(KNICK * Math.PI / 180), einheit = (t) => { const l = Math.hypot(fn[t * 3], fn[t * 3 + 1], fn[t * 3 + 2]) || 1; return [fn[t * 3] / l, fn[t * 3 + 1] / l, fn[t * 3 + 2] / l]; };
  const pos = [], nor = [], uv = [], idx = new Uint32Array(w.idx.length), karte = new Map();
  for (let t = 0; t < nt; t++) for (let e = 0; e < 3; e++) {
    const vi = w.idx[t * 3 + e], me = einheit(t); let nx = 0, ny = 0, nz = 0;
    for (const t2 of um[vi]) { const o = einheit(t2); if (me[0] * o[0] + me[1] * o[1] + me[2] * o[2] >= cosK) { nx += fn[t2 * 3]; ny += fn[t2 * 3 + 1]; nz += fn[t2 * 3 + 2]; } }
    const l = Math.hypot(nx, ny, nz) || 1; nx /= l; ny /= l; nz /= l;
    const k = `${vi}:${Math.round(nx * 20)},${Math.round(ny * 20)},${Math.round(nz * 20)}`; let n = karte.get(k);
    if (n === undefined) { n = pos.length / 3; karte.set(k, n); pos.push(w.pos[vi * 3], w.pos[vi * 3 + 1], w.pos[vi * 3 + 2]); nor.push(nx, ny, nz); uv.push(w.uv[vi * 2], w.uv[vi * 2 + 1]); }
    idx[t * 3 + e] = n;
  }
  return { pos: Float32Array.from(pos), nor: Float32Array.from(nor), uv: Float32Array.from(uv), idx };
}
function vereinfachen(g, zielDreiecke) {
  if (g.idx.length / 3 <= zielDreiecke) return verdichten(g, g.idx);
  const w = verschweissen(g);
  let kurz = w.idx;   // mehrere Durchgänge, bis das Ziel erreicht ist
  const lauf = (flags, fehler = 1e6) => { const [neu] = MeshoptSimplifier.simplifyWithAttributes(kurz, w.pos, 3, w.uv, 2, [UV_GEWICHT, UV_GEWICHT], null, zielDreiecke * 3, fehler, ['ErrorAbsolute', ...flags]); return neu; };
  for (let durchgang = 0; durchgang < 6 && kurz.length / 3 > zielDreiecke; durchgang++) { const neu = lauf(['Sparse']); if (neu.length === kurz.length) break; kurz = neu; }
  if (kurz.length / 3 > zielDreiecke) {   // Nähte zwischen UV-Inseln bremsen: zuletzt lose Kleinteile (Schrauben …) abwerfen, mit steigender Größenschwelle (m), damit nichts Großes verschwindet
    const nach = kurz; let letzte = null;
    for (const fehler of [0.002, 0.004, 0.008, 0.015, 0.03, 0.06, 0.12]) { kurz = w.idx; const neu = lauf(['Prune'], fehler); letzte = neu; if (neu.length / 3 <= zielDreiecke) break; }
    kurz = letzte.length < nach.length ? letzte : nach;
  }
  const kompakt = verdichten({ pos: w.pos, nor: new Float32Array(w.pos.length), uv: w.uv }, kurz);
  return { ...g, ...normalenNeu(kompakt) };
}
const UV_GEWICHT = 0.5;
function verteilen(gr, budget) {   // Dreiecksbudget auf die Material-Gruppen verteilen (kleine Gruppen bleiben ganz)
  const t = gr.map(g => g.idx.length / 3), ziel = t.map(() => 0), offen = new Set(t.keys());
  let rest = budget;
  for (;;) {
    const summe = [...offen].reduce((s, i) => s + t[i], 0); let fertig = true;
    for (const i of [...offen]) { const anteil = rest * t[i] / summe; if (t[i] <= anteil) { ziel[i] = t[i]; rest -= t[i]; offen.delete(i); fertig = false; } }
    if (fertig) { for (const i of offen) ziel[i] = Math.max(12, Math.floor(rest * t[i] / summe)); break; }
    if (!offen.size) break;
  }
  return ziel;
}

// ------------------------------------------------------------------ Texturen
const GLB_JSON = new Map();
function glbBildAusErweiterung(datei, matName) {   // KHR_materials_pbrSpecularGlossiness.diffuseTexture (gltf-transform liest die nicht)
  const b = fs.readFileSync(datei), l = b.readUInt32LE(12), j = JSON.parse(b.subarray(20, 20 + l).toString('utf8'));
  const m = j.materials.find(x => x.name === matName), t = m?.extensions?.KHR_materials_pbrSpecularGlossiness?.diffuseTexture; if (!t) return null;
  const bv = j.bufferViews[j.images[j.textures[t.index].source].bufferView], binStart = 20 + l + 8;
  return b.subarray(binStart + (bv.byteOffset ?? 0), binStart + (bv.byteOffset ?? 0) + bv.byteLength);
}
async function klein(bytes, max, qualitaet = 82) {
  const { data, info } = await sharp(Buffer.from(bytes)).resize({ width: max, height: max, fit: 'inside', withoutEnlargement: true }).webp({ quality: qualitaet, effort: 5 }).toBuffer({ resolveWithObject: true });
  return { data, w: info.width, h: info.height };
}
async function statistik(bytes, max) {   // Kanalmittel und -streuung in der Zielgröße (0…1)
  const { data, info } = await sharp(Buffer.from(bytes)).resize({ width: Math.min(max, 256), height: Math.min(max, 256), fit: 'inside' }).removeAlpha().raw().toBuffer({ resolveWithObject: true });
  const n = info.width * info.height, m = [0, 0, 0], q = [0, 0, 0];
  for (let i = 0; i < n; i++) for (let k = 0; k < 3; k++) { const v = data[i * 3 + k] / 255; m[k] += v; q[k] += v * v; }
  return m.map((s, k) => ({ mittel: s / n, streu: Math.sqrt(Math.max(0, q[k] / n - (s / n) ** 2)) }));
}


// Material mit BLEND: Dreiecke nach Alpha der Farbtextur (Mitte des Dreiecks) trennen – sonst würde das ganze Netz als durchsichtig sortiert
async function alphaTeilen(g) {
  const tx = g.mat.getBaseColorTexture();
  if (g.mat.getAlphaMode() !== 'BLEND' || !tx) return [g];
  const { data, info } = await sharp(Buffer.from(tx.getImage())).resize(512, 512, { fit: 'fill' }).ensureAlpha().raw().toBuffer({ resolveWithObject: true });
  const alpha = i => { const u = g.uv[i * 2] - Math.floor(g.uv[i * 2]), v = g.uv[i * 2 + 1] - Math.floor(g.uv[i * 2 + 1]); return data[((Math.min(511, Math.floor(v * 512)) * 512) + Math.min(511, Math.floor(u * 512))) * 4 + 3] / 255 * g.mat.getBaseColorFactor()[3]; };
  const fest = [], glas = [];
  for (let t = 0; t < g.idx.length; t += 3) { const a = (alpha(g.idx[t]) + alpha(g.idx[t + 1]) + alpha(g.idx[t + 2])) / 3; (a < 0.95 ? glas : fest).push(g.idx[t], g.idx[t + 1], g.idx[t + 2]); }
  return [fest.length ? { ...g, idx: Uint32Array.from(fest), modus: 'OPAQUE' } : null, glas.length ? { ...g, idx: Uint32Array.from(glas), modus: 'BLEND' } : null].filter(Boolean);
}

async function bauen(cfg) {
  const fein = FEIN[cfg.name] ?? {};
  const datei = path.join(QUELLE, cfg.ordner), doc = await io.read(datei); let roh = sammeln(doc, cfg);
  const trisRoh = roh.reduce((s, g) => s + g.idx.length / 3, 0);
  const faktor = ausrichten(roh, cfg, fein);
  for (const g of roh) if (g.ersatz) {   // Scheibe an Stelle des durchbrochenen Deckels (Muster ginge bei 400 Dreiecken ohnehin verloren)
    let x0 = 1e9, x1 = -1e9, z0 = 1e9, z1 = -1e9, y1 = -1e9; for (let i = 0; i < g.pos.length; i += 3) { x0 = Math.min(x0, g.pos[i]); x1 = Math.max(x1, g.pos[i]); z0 = Math.min(z0, g.pos[i + 2]); z1 = Math.max(z1, g.pos[i + 2]); y1 = Math.max(y1, g.pos[i + 1]); }
    const N = 40, pos = [(x0 + x1) / 2, y1 - 0.002, (z0 + z1) / 2], idx = [];
    for (let k = 0; k < N; k++) { const a = k / N * 2 * Math.PI; pos.push(pos[0] + Math.cos(a) * 1.04 * (x1 - x0) / 2, y1 - 0.002, pos[2] + Math.sin(a) * 1.04 * (z1 - z0) / 2); idx.push(0, 1 + (k + 1) % N, 1 + k); }
    g.pos = Float32Array.from(pos); g.nor = Float32Array.from({ length: pos.length }, (_, i) => i % 3 === 1 ? 1 : 0); g.uv = new Float32Array(pos.length / 3 * 2).fill(0.5); g.idx = Uint32Array.from(idx);
  }
  if (cfg.oben != null) roh.forEach(g => unterBodenKappen(g));
  if (cfg.bodenKappen) roh.forEach(g => unterBodenKappen(g, cfg.bodenKappen));   // Scan-Pflaster unter dem Container weg
  roh = (await Promise.all(roh.map(alphaTeilen))).flat();   // durchsichtige Dreiecke (Glas) in eigene Gruppe, der Rest bleibt deckend
  const ziele = verteilen(roh, cfg.tris), gr = roh.map((g, i) => vereinfachen(g, ziele[i]));

  const neu = new Document(), puffer = neu.createBuffer(); neu.createExtension(EXTTextureWebP).setRequired(true);
  const mesh = neu.createMesh(cfg.name), szene = neu.createScene(cfg.name), knoten = neu.createNode(cfg.name).setMesh(mesh); szene.addChild(knoten);
  const texCache = new Map(), info = { texturen: [] };
  const tex = async (quelle, name, qual) => {
    const key = name + ':' + Buffer.from(quelle).subarray(0, 64).toString('base64') + quelle.length; if (texCache.has(key)) return texCache.get(key);
    const k = await klein(quelle, cfg.tex, qual); const t = neu.createTexture(name).setImage(new Uint8Array(k.data)).setMimeType('image/webp'); t._groesse = [k.w, k.h]; texCache.set(key, t);
    info.texturen.push(`${name} ${k.w}x${k.h} ${Math.round(k.data.length / 1024)} KB`); return t;
  };
  let nr = 0;
  for (const g of gr) {
    const m0 = roh[gr.indexOf(g)].mat, mat = neu.createMaterial(m0.getName() || `m${nr}`).setBaseColorFactor(m0.getBaseColorFactor()).setDoubleSided(m0.getDoubleSided())
      .setRoughnessFactor(Math.min(1, m0.getRoughnessFactor())).setMetallicFactor(0).setEmissiveFactor(m0.getEmissiveFactor());
    const modus = g.modus ?? m0.getAlphaMode(); if (modus !== 'OPAQUE') mat.setAlphaMode(modus).setAlphaCutoff(m0.getAlphaCutoff());
    if (g.modus) mat.setName(`${m0.getName()}_${g.modus === 'BLEND' ? 'glas' : 'fest'}`);
    if (roh[gr.indexOf(g)].ersatz) {   // Scheibe: Mittelfarbe der Textur, keine Textur
      const bc0 = m0.getBaseColorTexture(), st = await statistik(bc0.getImage(), 64), lin = v => (v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4);
      mat.setBaseColorFactor([lin(st[0].mittel) * 0.55, lin(st[1].mittel) * 0.55, lin(st[2].mittel) * 0.55, 1]).setRoughnessFactor(0.8).setName('scheibe'); info.texturen.push('  Scheibe ohne Textur'); mat.setMetallicFactor(0); nr++;
      mesh.addPrimitive(neu.createPrimitive().setMaterial(mat).setAttribute('POSITION', neu.createAccessor().setType('VEC3').setArray(g.pos).setBuffer(puffer)).setAttribute('NORMAL', neu.createAccessor().setType('VEC3').setArray(g.nor).setBuffer(puffer)).setAttribute('TEXCOORD_0', neu.createAccessor().setType('VEC2').setArray(g.uv).setBuffer(puffer)).setIndices(neu.createAccessor().setType('SCALAR').setArray(g.idx).setBuffer(puffer))); continue;
    }
    // Farbtextur (ggf. aus der alten SpecGloss-Erweiterung)
    const bc = m0.getBaseColorTexture(); let farbe = bc ? bc.getImage() : glbBildAusErweiterung(datei, m0.getName());
    if (farbe) mat.setBaseColorTexture(await tex(farbe, `${m0.getName()}_farbe`, 82));
    // Normal: nur wenn in Zielgröße noch Struktur
    const nt = m0.getNormalTexture(), ot = m0.getMetallicRoughnessTexture();
    if (nt) { const s = await statistik(nt.getImage(), cfg.tex), abw = Math.hypot(s[0].streu, s[1].streu); info.texturen.push(`  Normal-Streuung ${abw.toFixed(3)}`);
      if (fein.normal ?? abw > 0.045) mat.setNormalTexture(await tex(nt.getImage(), `${m0.getName()}_normal`, 88)).setNormalScale(m0.getNormalScale()); }
    if (ot) { const s = await statistik(ot.getImage(), cfg.tex), streu = Math.max(s[1].streu, s[2].streu); info.texturen.push(`  ORM Streuung R ${s[0].streu.toFixed(3)} G ${s[1].streu.toFixed(3)} (Mittel ${s[1].mittel.toFixed(2)}) B ${s[2].streu.toFixed(3)} (Mittel ${s[2].mittel.toFixed(2)})`);
      if (fein.orm ?? streu > 0.08) { const t = await tex(ot.getImage(), `${m0.getName()}_orm`, 85); mat.setMetallicRoughnessTexture(t).setRoughnessFactor(1).setMetallicFactor(0.5 /* ohne Umgebungslicht würden Metalle schwarz */); if (s[0].streu > 0.05) mat.setOcclusionTexture(t); }
      else mat.setRoughnessFactor(+s[1].mittel.toFixed(2)).setMetallicFactor(+(s[2].mittel > 0.5 ? s[2].mittel : 0).toFixed(2)); }
    else if (!ot) mat.setRoughnessFactor(fein.rauheit ?? 0.7);
    const prim = neu.createPrimitive().setMaterial(mat)
      .setAttribute('POSITION', neu.createAccessor().setType('VEC3').setArray(g.pos).setBuffer(puffer))
      .setAttribute('NORMAL', neu.createAccessor().setType('VEC3').setArray(g.nor).setBuffer(puffer))
      .setAttribute('TEXCOORD_0', neu.createAccessor().setType('VEC2').setArray(g.uv).setBuffer(puffer))
      .setIndices(neu.createAccessor().setType('SCALAR').setArray(g.idx).setBuffer(puffer));
    mesh.addPrimitive(prim); nr++;
  }
  await neu.transform(meshopt({ encoder: MeshoptEncoder, level: 'medium' }));
  fs.mkdirSync(ZIEL, { recursive: true });
  const aus = path.join(ZIEL, cfg.name + '.glb'); await io.write(aus, neu);
  // Kontrolle: wieder einlesen
  const kontrolle = await io.read(aus), bb = getBounds(kontrolle.getRoot().listScenes()[0]);
  let tris = 0; for (const me of kontrolle.getRoot().listMeshes()) for (const p of me.listPrimitives()) tris += p.getIndices().getCount() / 3;
  const r = { name: cfg.name, tris: Math.round(tris), trisRoh, kb: Math.round(fs.statSync(aus).size / 1024), faktor: +faktor.toFixed(4), min: bb.min.map(v => +v.toFixed(3)), max: bb.max.map(v => +v.toFixed(3)),
    masse: [0, 1, 2].map(k => +(bb.max[k] - bb.min[k]).toFixed(2)), texturen: info.texturen };
  console.log(`${cfg.name}: ${r.trisRoh} → ${r.tris} Dreiecke (Budget ${cfg.tris}), ${r.kb} KB, Maße b×h×t ${r.masse[0]}×${r.masse[1]}×${r.masse[2]} m, y ab ${r.min[1]}, Faktor ${r.faktor}\n   ${info.texturen.join('\n   ')}`);
  return r;
}


// Vorschau über tools/glb_ansicht.mjs; dessen Kamera richtet sich nur nach der waagerechten Ausdehnung → Kopie mit unsichtbaren Eckpunkten (Nullflächen)
// in X/Z, damit hohe Dinge (Strommast) ganz ins Bild kommen
async function vorschauBilder(name, d) {
  const datei = path.join(ZIEL, name + '.glb'), doc = await io.read(datei), E = 1.2 * Math.max(...d.masse), puffer = doc.getRoot().listBuffers()[0];
  const pos = new Float32Array([-E, 0.1, -E, E, 0.1, E, -E, 0.1, E, E, 0.1, -E]);
  const prim = doc.createPrimitive().setAttribute('POSITION', doc.createAccessor().setType('VEC3').setArray(pos).setBuffer(puffer)).setIndices(doc.createAccessor().setType('SCALAR').setArray(new Uint16Array([0, 0, 0, 1, 1, 1, 2, 2, 2, 3, 3, 3])).setBuffer(puffer));
  doc.getRoot().listScenes()[0].addChild(doc.createNode('rand').setMesh(doc.createMesh('rand').addPrimitive(prim)));
  const tmp = path.join(os.tmpdir(), `sm_vorschau_${name}.glb`); await io.write(tmp, doc);
  try { execFileSync('node', [path.join(hier, 'glb_ansicht.mjs'), tmp, path.join(VORSCHAU, name)], { stdio: ['ignore', 'ignore', 'inherit'], timeout: 180000 }); } catch (e) { console.log('  Vorschau fehlgeschlagen:', e.message.split('\n')[0]); }
  fs.rmSync(tmp, { force: true });
}

// ------------------------------------------------------------------ Lauf
const daten = path.join(VORSCHAU, 'daten.json'); fs.mkdirSync(VORSCHAU, { recursive: true });
const stand = fs.existsSync(daten) ? JSON.parse(fs.readFileSync(daten, 'utf8')) : {};
for (const cfg of MODELLE) {
  if (namen.length && !namen.includes(cfg.name)) continue;
  stand[cfg.name] = await bauen(cfg);
  fs.writeFileSync(daten, JSON.stringify(stand, null, 1));
  if (vorschau) await vorschauBilder(cfg.name, stand[cfg.name]);
}
if (vorschau) {
  const zeilen = MODELLE.filter(m => stand[m.name]).map(m => { const d = stand[m.name]; return `<div class="k"><a href="${m.name}_schraeg.png"><img src="${m.name}_schraeg.png" loading="lazy"></a><b>${m.name}.glb</b><span>${d.tris} Dreiecke (Roh ${d.trisRoh}) · ${d.kb} KB</span><span>${d.masse[0]} × ${d.masse[1]} × ${d.masse[2]} m (b×h×t)</span><small>${m.ordner.split('/')[0]}</small></div>`; });
  fs.writeFileSync(path.join(VORSCHAU, 'index.html'), `<!doctype html><meta charset="utf-8"><title>Straßenmöbel – Vorschau</title><style>body{font:14px system-ui;background:#222;color:#eee;margin:16px}h1{font-size:18px}.g{display:grid;grid-template-columns:repeat(auto-fill,minmax(420px,1fr));gap:14px}.k{background:#333;border-radius:8px;padding:8px;display:flex;flex-direction:column;gap:2px}.k img{width:100%;border-radius:6px}small{color:#999}a{color:inherit}</style><h1>Straßenmöbel für Zombi3D (${zeilen.length} Modelle)</h1><div class="g">${zeilen.join('')}</div>`);
  console.log('Übersicht:', path.join(VORSCHAU, 'index.html'));
}

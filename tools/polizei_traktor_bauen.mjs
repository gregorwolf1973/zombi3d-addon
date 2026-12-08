// 0.68.0 Ersatz für zwei Fahrzeugmodelle ohne saubere Rechte:
// Polizeiwagen = unser Kombi (passat.glb, CC BY 4.0, siehe CREDITS.md) mit selbst gezeichnetem blauen Streifen „POLIZEI“ und Blaulichtbalken;
// Traktor = Kenney Car Kit „tractor“ (CC0). Aufruf: node tools/polizei_traktor_bauen.mjs [kenney-car-kit-Ordner]
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { NodeIO, getBounds } from '@gltf-transform/core';
import { ALL_EXTENSIONS } from '@gltf-transform/extensions';
import { dedup, prune, unpartition } from '@gltf-transform/functions';
import { MeshoptDecoder, MeshoptEncoder } from 'meshoptimizer';
import sharp from 'sharp';

const Z = fileURLToPath(new URL('../zombi3d/client/modelle/fahrzeuge/', import.meta.url));
const KIT = process.argv[2] ?? path.join(os.homedir(), 'code/zombi3d-quellen/modelle/kenney-car-kit');
await MeshoptDecoder.ready; await MeshoptEncoder.ready;
const io = new NodeIO().registerExtensions(ALL_EXTENSIONS).registerDependencies({ 'meshopt.decoder': MeshoptDecoder, 'meshopt.encoder': MeshoptEncoder });

const schild = await sharp(Buffer.from(`<svg xmlns="http://www.w3.org/2000/svg" width="1024" height="64"><rect width="1024" height="64" fill="#10408f"/><rect y="0" width="1024" height="6" fill="#d9e021"/><text x="512" y="50" font-family="DejaVu Sans, Arial" font-weight="bold" font-size="46" letter-spacing="6" text-anchor="middle" fill="#ffffff">POLIZEI</text></svg>`)).png().toBuffer();

// Weltmatrix auf einen Punkt / eine Richtung
const punkt = (m, p) => [0, 1, 2].map(i => m[i] * p[0] + m[4 + i] * p[1] + m[8 + i] * p[2] + m[12 + i]);
const richtung = (m, p) => { const v = [0, 1, 2].map(i => m[i] * p[0] + m[4 + i] * p[1] + m[8 + i] * p[2]), l = Math.hypot(...v) || 1; return v.map(c => c / l); };
const schneiden = (vieleck, achse, wert, oben) => {
  const aus = [], drin = e => oben ? e.p[achse] <= wert : e.p[achse] >= wert;
  vieleck.forEach((a, i) => { const b = vieleck[(i + 1) % vieleck.length]; if (drin(a)) aus.push(a); if (drin(a) !== drin(b)) { const t = (wert - a.p[achse]) / (b.p[achse] - a.p[achse]), m = k => a[k].map((v, j) => v + (b[k][j] - v) * t); aus.push({ p: m('p'), n: m('n') }); } });
  return aus;
};

async function polizei(datei) {
  const doc = await io.read(Z + datei.replace('polizei', 'passat')), wurzel = doc.getRoot(), szene = wurzel.listScenes()[0], puffer = wurzel.listBuffers()[0];
  const b = getBounds(szene), hoch = b.max[1] - b.min[1], y0 = b.min[1] + hoch * 0.36, y1 = b.min[1] + hoch * 0.50, z0 = b.min[2] * 0.62, z1 = b.max[2] * 0.62;
  const pos = [], nor = [], uv = [];
  for (const k of wurzel.listNodes()) {
    if (!k.getMesh() || /^rad_/.test(k.getName()) || /^rad_/.test(k.getParentNode?.()?.getName() ?? '')) continue;
    const m = k.getWorldMatrix();
    for (const t of k.getMesh().listPrimitives()) {
      if (!/karosserie|lack/i.test(t.getMaterial()?.getName() ?? '')) continue;
      const P = t.getAttribute('POSITION'), N = t.getAttribute('NORMAL'), I = t.getIndices(), n = I ? I.getCount() : P.getCount();
      for (let i = 0; i < n; i += 3) {
        let v = [0, 1, 2].map(j => { const q = I ? I.getScalar(i + j) : i + j; return { p: punkt(m, P.getElement(q, [])), n: richtung(m, N.getElement(q, [])) }; });
        const nx = (v[0].n[0] + v[1].n[0] + v[2].n[0]) / 3, mx = (v[0].p[0] + v[1].p[0] + v[2].p[0]) / 3;
        if (Math.abs(nx) < 0.6 || nx * mx < 0 || Math.abs(mx) < b.max[0] * 0.7) continue;
        for (const [a, w, o] of [[1, y0, false], [1, y1, true], [2, z0, false], [2, z1, true]]) v = schneiden(v, a, w, o);
        for (let j = 2; j < v.length; j++) for (const e of [v[0], v[j - 1], v[j]]) {
          pos.push(...e.p.map((c, a) => c + e.n[a] * 0.006)); nor.push(...e.n);
          const u = (e.p[2] - z0) / (z1 - z0); uv.push(mx > 0 ? 1 - u : u, (y1 - e.p[1]) / (y1 - y0));
        }
      }
    }
  }
  const acc = (typ, a) => doc.createAccessor().setType(typ).setArray(Float32Array.from(a)).setBuffer(puffer);
  const mat = (name, farbe) => doc.createMaterial(name).setBaseColorFactor(farbe).setRoughnessFactor(0.45).setMetallicFactor(0);
  const netz = (name, p, n, material, t = null) => {
    const prim = doc.createPrimitive().setMaterial(material).setAttribute('POSITION', acc('VEC3', p)).setAttribute('NORMAL', acc('VEC3', n)); if (t) prim.setAttribute('TEXCOORD_0', acc('VEC2', t));
    szene.addChild(doc.createNode(name).setMesh(doc.createMesh(name).addPrimitive(prim)));
  };
  netz('streifen', pos, nor, mat('streifen', [1, 1, 1, 1]).setBaseColorTexture(doc.createTexture('polizei').setImage(schild).setMimeType('image/png')), uv);
  const kasten = (name, mitte, halb, material) => {
    const p = [], n = [];
    for (let a = 0; a < 3; a++) for (const s of [-1, 1]) {
      const u = (a + 1) % 3, w = (a + 2) % 3, ecke = (i, j) => { const e = [0, 0, 0]; e[a] = mitte[a] + s * halb[a]; e[u] = mitte[u] + i * halb[u]; e[w] = mitte[w] + j * halb[w]; return e; };
      const q = [ecke(-1, -1), ecke(1, -1), ecke(1, 1), ecke(-1, 1)]; if (s < 0) q.reverse();
      for (const i of [0, 1, 2, 0, 2, 3]) { p.push(...q[i]); const nn = [0, 0, 0]; nn[a] = s; n.push(...nn); }
    }
    netz(name, p, n, material);
  };
  const dach = b.max[1], bx = b.max[0], zm = b.min[2] * 0.12;
  kasten('balken', [0, dach + 0.012, zm], [bx * 0.62, 0.014, 0.075], mat('balken', [0.12, 0.12, 0.13, 1]));
  for (const s of [-1, 1]) kasten('blau' + s, [s * bx * 0.37, dach + 0.052, zm], [bx * 0.23, 0.03, 0.065], mat('blaulicht' + s, [0.03, 0.12, 0.75, 1]));
  await doc.transform(dedup(), prune(), unpartition()); await io.write(Z + datei, doc);
  console.log(datei, pos.length / 9, 'Streifendreiecke, Maße', getBounds(szene).max.map(v => v.toFixed(2)).join(' '));
}

async function traktor(datei) {
  const doc = await io.read(path.join(KIT, 'tractor.glb')), wurzel = doc.getRoot();
  const NAMEN = { 'wheel-front-left': 'rad_vl', 'wheel-front-right': 'rad_vr', 'wheel-back-left': 'rad_hl', 'wheel-back-right': 'rad_hr' }, LANG = 1.22;   // etwas gestreckt auf die Maße unseres Traktors; die Räder bleiben rund
  for (const k of wurzel.listNodes()) {
    const t = k.getTranslation(); k.setTranslation([t[0], t[1], t[2] * LANG]);
    if (NAMEN[k.getName()]) k.setName(NAMEN[k.getName()]); else if (k.getName() === 'body') { const s = k.getScale(); k.setScale([s[0], s[1], s[2] * LANG]); }
  }
  // Radknoten nur verschoben, das Netz hängt als Kind daran (Drehpunkt Radmitte); rechts dasselbe Netz wie links, um 180° gedreht (geparkt: ein Netz je Achse)
  const rad = n => wurzel.listNodes().find(k => k.getName() === n);
  for (const [n, vorlage] of [['rad_vl', 'rad_vl'], ['rad_vr', 'rad_vl'], ['rad_hl', 'rad_hl'], ['rad_hr', 'rad_hl']]) {
    const k = rad(n), netz = rad(vorlage).getMesh() ?? rad(vorlage).listChildren()[0].getMesh(), kind = doc.createNode('netz_' + n.slice(4)).setMesh(netz);
    if (n !== vorlage) kind.setRotation([0, 1, 0, 0]);
    k.setMesh(null).addChild(kind);
  }
  for (const m of wurzel.listMaterials()) m.setMetallicFactor(0).setRoughnessFactor(0.8);
  await doc.transform(dedup(), prune(), unpartition()); await io.write(Z + datei, doc);
  const b = getBounds(wurzel.listScenes()[0]); console.log(datei, b.min.map(v => v.toFixed(2)).join(' '), '…', b.max.map(v => v.toFixed(2)).join(' '));
}

for (const f of ['polizei.glb', 'polizei_lod.glb']) await polizei(f);
for (const f of ['traktor.glb', 'traktor_lod.glb']) await traktor(f);

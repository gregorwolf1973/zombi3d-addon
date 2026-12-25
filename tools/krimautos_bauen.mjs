// Russische Autos für Kertsch (0.99.393): Lada 2107, UAZ-452 „Buchanka“, Wolga GAZ-24 (fahrbereit und auf Böcken) aus den Rohmodellen (CC BY 4.0, Autor und
// Link in asset.extras) → zombi3d/client/modelle/fahrzeuge/{lada,buchanka,wolga,wolgabock}.glb. Aufruf: node tools/krimautos_bauen.mjs, danach
// node tools/fahrzeuge_lod.mjs lada buchanka wolga wolgabock
// - alles in Metern, vorn = +z, Boden y = 0; Räder als Knoten rad_<v|h><l|r> (Drehpunkt = Radmitte)
// - drei Werkstoffe: `lack` (Karosserie, die Lackfarbe des Modells ist auf Hellgrau gebracht, die Farbe je Auto gibt client/weltobjekte.mjs),
//   `reifen` (Räder, Achsen, Böcke: ungefärbt), `glas` (durchsichtig)
import fs from 'node:fs';
import path from 'node:path';
import os from 'node:os';
import { NodeIO, Document } from '@gltf-transform/core';
import { ALL_EXTENSIONS, EXTTextureWebP } from '@gltf-transform/extensions';
import { weld, prune, meshopt, getBounds } from '@gltf-transform/functions';
import { MeshoptEncoder, MeshoptDecoder } from 'meshoptimizer';
import sharp from 'sharp';
import { stuecke } from './fahrzeug_teile.mjs';

const Q = path.join(os.homedir(), 'code/zombi3d-quellen/lvl3-kertsch/modelle/autos');
const AUS = path.join(path.dirname(new URL(import.meta.url).pathname), '../zombi3d/client/modelle/fahrzeuge');
const io = new NodeIO().registerExtensions(ALL_EXTENSIONS).registerDependencies({ 'meshopt.decoder': MeshoptDecoder, 'meshopt.encoder': MeshoptEncoder });
await MeshoptDecoder.ready; await MeshoptEncoder.ready;

// Lackpixel der Textur auf neutrales Hellgrau bringen (Helligkeitsverlauf = Schmutz und Schatten bleibt); ist(r, g, b) wählt die Pixel
async function entfaerben(bild, ist, grund, ziel) {
  const { data, info } = await sharp(bild).removeAlpha().raw().toBuffer({ resolveWithObject: true }), hell = (r, g, b) => 0.3 * r + 0.59 * g + 0.11 * b, h0 = hell(...grund);
  for (let i = 0; i < data.length; i += info.channels) {
    const r = data[i], g = data[i + 1], b = data[i + 2]; if (!ist(r, g, b)) continue;
    data[i] = data[i + 1] = data[i + 2] = Math.max(0, Math.min(236, Math.round(ziel * hell(r, g, b) / h0)));
  }
  return sharp(data, { raw: info }).png().toBuffer();
}
const beige = (r, g, b) => r > 70 && Math.abs(r / Math.max(g, 1) - 1.21) < 0.13 && Math.abs(g / Math.max(b, 1) - 1.27) < 0.17;
const gruen = (r, g, b) => g >= r && g > b * 1.12 && g / Math.max(r, 1) > 1.04 && g > 14 && g < 150;

// Dreiecke eines Modells in Weltkoordinaten: [{ name (Knoten), mat (Werkstoffname), prim, w, ix }]
function lesen(doc) {
  const aus = [];
  for (const n of doc.getRoot().listNodes()) for (const prim of n.getMesh()?.listPrimitives() ?? []) {
    const ix = prim.getIndices(), l = []; for (let i = 0; i < (ix ? ix.getCount() : prim.getAttribute('POSITION').getCount()); i++) l.push(ix ? ix.getScalar(i) : i);
    aus.push({ name: n.getName(), mat: prim.getMaterial().getName(), prim, w: n.getWorldMatrix(), ix: l, b: getBounds(n) });
  }
  return aus;
}
const punkt = (w, p) => [w[0] * p[0] + w[4] * p[1] + w[8] * p[2] + w[12], w[1] * p[0] + w[5] * p[1] + w[9] * p[2] + w[13], w[2] * p[0] + w[6] * p[1] + w[10] * p[2] + w[14]];
const richtung = (w, p) => { const v = [w[0] * p[0] + w[4] * p[1] + w[8] * p[2], w[1] * p[0] + w[5] * p[1] + w[9] * p[2], w[2] * p[0] + w[6] * p[1] + w[10] * p[2]], l = Math.hypot(...v) || 1; return v.map(x => x / l); };
const spiegelt = w => w[0] * (w[5] * w[10] - w[6] * w[9]) - w[4] * (w[1] * w[10] - w[2] * w[9]) + w[8] * (w[1] * w[6] - w[2] * w[5]) < 0;
// Stück: { P, N, T, I, mat, teil (null = Aufbau, sonst Radname) }
function stueck(t, liste, mat, teil = null, uvWie = u => u, versatz = [0, 0, 0]) {
  const pos = t.prim.getAttribute('POSITION'), nor = t.prim.getAttribute('NORMAL'), uv = t.prim.getAttribute('TEXCOORD_0'), neu = new Map(), P = [], N = [], T = [], I = [];
  for (const v of liste) {
    let k = neu.get(v);
    if (k === undefined) { neu.set(v, k = P.length / 3); P.push(...punkt(t.w, pos.getElement(v, [])).map((x, i) => x + versatz[i])); N.push(...richtung(t.w, nor.getElement(v, []))); T.push(...uvWie(uv ? uv.getElement(v, []) : [0, 0])); }
    I.push(k);
  }
  if (spiegelt(t.w)) for (let i = 0; i < I.length; i += 3) [I[i + 1], I[i + 2]] = [I[i + 2], I[i + 1]];
  return { P, N, T, I, mat, teil };
}

// ---- je Modell: Stücke und Texturen; front = Vorzeichen der z-Achse der Quelle, in die das Auto schaut ----
async function lada(doc) {
  const tex = name => Buffer.from(doc.getRoot().listMaterials().find(m => m.getName() === name).getBaseColorTexture().getImage());
  // ein Bild für alle undurchsichtigen Werkstoffe: die große Fläche links (1024 px), rechts daneben die drei kleinen
  const W = 1152, felder = { material_1: [0, 0, 1024, 1024, 0], material_0: [1024, 0, 128, 128, 4], material_2: [1024, 128, 128, 128, 4], material_4: [1024, 256, 128, 128, 4] }, teile = [];
  for (const [name, [x, y, w, h, rand]] of Object.entries(felder)) {
    let b = name === 'material_1' ? await entfaerben(tex(name), beige, [188, 155, 122], 222) : tex(name);
    b = sharp(b).resize(w - 2 * rand, h - 2 * rand, { fit: 'fill' }).removeAlpha(); if (rand) b = b.extend({ top: rand, bottom: rand, left: rand, right: rand, extendWith: 'copy' });
    teile.push({ input: await b.png().toBuffer(), left: x, top: y });
  }
  const gross = await sharp({ create: { width: W, height: 1024, channels: 3, background: '#222' } }).composite(teile).png().toBuffer();
  const atlas = await sharp(gross).resize(1024, 1024, { fit: 'fill' }).png().toBuffer();
  const stk = [];
  for (const t of lesen(doc)) {
    if (t.mat === 'material_3') { stk.push(stueck(t, t.ix, 'glas')); continue; }
    const [x, y, w, h, rand] = felder[t.mat], uvWie = ([u, v]) => [(x + rand + u * (w - 2 * rand)) / W, (y + rand + v * (h - 2 * rand)) / 1024];
    const b = t.b, ax = Math.min(Math.abs(b.min[0]), Math.abs(b.max[0])), rad = b.min[1] < 0.11 && b.max[1] < 0.67 && ax > 0.69 && b.min[0] * b.max[0] > 0 && t.ix.length > 60;
    if (rad) stk.push(stueck(t, t.ix, 'reifen', 'rad_' + (b.min[2] + b.max[2] < 0 ? 'v' : 'h') + (b.min[0] + b.max[0] < 0 ? 'l' : 'r'), uvWie));   // vorn ist −z: links liegt in der Quelle bei −x
    else stk.push(stueck(t, t.ix, 'lack', null, uvWie));
  }
  return { stk, front: -1, laenge: 4.15, texturen: { lack: atlas, reifen: atlas }, glas: [0.2, 0.26, 0.3, 0.42] };
}
async function buchanka(doc) {
  const mat = n => doc.getRoot().listMaterials().find(m => m.getName() === n);
  const atlas = await entfaerben(Buffer.from(mat('Uaz_01').getBaseColorTexture().getImage()), gruen, [70, 86, 55], 215);
  const glas = Buffer.from(mat('Uaz_glass').getBaseColorTexture().getImage()), stk = [];
  for (const t of lesen(doc)) {
    const rest = [];
    for (const c of stuecke(t.prim, t.w)) {
      if (t.mat === 'Uaz_glass') { if (c.max[1] - c.min[1] < 0.005) console.log(`  buchanka: Bodenscheibe (${c.n} Dreiecke) entfernt`); else rest.push(...c.ix); continue; }
      if (c.n > 200 && c.min[1] < -0.46 && c.max[1] < -0.1) stk.push(stueck(t, c.ix, 'reifen', 'rad_' + (c.min[2] + c.max[2] > 0 ? 'v' : 'h') + (c.min[0] + c.max[0] > 0 ? 'l' : 'r')));
      else rest.push(...c.ix);
    }
    stk.push(stueck(t, rest, t.mat === 'Uaz_glass' ? 'glas' : 'lack'));
  }
  return { stk, front: 1, laenge: 4.36, texturen: { lack: atlas, reifen: atlas, glas }, glas: [1, 1, 1, 1] };
}
// Wolga: die Quelle hat nur Vorderräder; hinten sitzen Bremstrommeln auf zwei Böcken. bock = so lassen, sonst Böcke weg und die Vorderräder nach hinten kopieren
async function wolga(doc, bock) {
  const mat = n => doc.getRoot().listMaterials().find(m => m.getName() === n), stk = [];
  const atlas = Buffer.from(mat('gaz24').getBaseColorTexture().getImage()), rad = await sharp(Buffer.from(mat('Material_12').getBaseColorTexture().getImage())).resize(512, 512).png().toBuffer();
  for (const t of lesen(doc)) {
    if (t.mat === 'gaz24') { stk.push(stueck(t, t.ix, 'lack')); continue; }
    const c = stuecke(t.prim, t.w), achsen = c.filter(q => q.n === 8), mz = q => (q.min[2] + q.max[2]) / 2, radstand = Math.max(...achsen.map(mz)) - Math.min(...achsen.map(mz)), fest = [];
    for (const q of c) {
      if (q.n === 8) { fest.push(...q.ix); continue; }
      if (mz(q) < 0) {
        const seite = q.min[0] + q.max[0] < 0 ? 'l' : 'r';   // vorn ist −z: links liegt bei −x
        stk.push(stueck(t, q.ix, 'reifen', 'rad_v' + seite));
        if (!bock) stk.push(stueck(t, q.ix, 'reifen', 'rad_h' + seite, undefined, [0, 0, radstand]));
      } else if (bock) fest.push(...q.ix);
    }
    stk.push(stueck(t, fest, 'reifen'));
  }
  return { stk, front: -1, laenge: 4.735, texturen: { lack: atlas, reifen: rad } };
}

const ARTEN = {
  lada: ['vaz2107/free_vaz_2107.glb', lada], buchanka: ['uaz452/uaz_452.glb', buchanka],
  wolga: ['gaz24/gaz_24.glb', d => wolga(d, false)], wolgabock: ['gaz24/gaz_24.glb', d => wolga(d, true)],
};
async function baue(art) {
  const [datei, bau] = ARTEN[art], quelle = await io.read(path.join(Q, datei)), { stk, front, laenge, texturen, glas } = await bau(quelle);
  const min = [1e9, 1e9, 1e9], max = [-1e9, -1e9, -1e9];
  for (const s of stk) for (let i = 0; i < s.P.length; i++) { min[i % 3] = Math.min(min[i % 3], s.P[i]); max[i % 3] = Math.max(max[i % 3], s.P[i]); }
  const f = laenge / (max[2] - min[2]), cx = (min[0] + max[0]) / 2, cz = (min[2] + max[2]) / 2;
  for (const s of stk) for (let i = 0; i < s.P.length; i += 3) {   // Meter, Mitte, Boden y = 0, vorn +z (front −1: halbe Drehung um die Hochachse)
    s.P[i] = (s.P[i] - cx) * f * front; s.P[i + 1] = (s.P[i + 1] - min[1]) * f; s.P[i + 2] = (s.P[i + 2] - cz) * f * front;
    s.N[i] *= front; s.N[i + 2] *= front;
  }
  const doc = new Document(), buf = doc.createBuffer(), szene = doc.createScene();
  doc.getRoot().getAsset().extras = quelle.getRoot().getAsset().extras;
  doc.createExtension(EXTTextureWebP).setRequired(true);
  const bilder = new Map(), textur = async bild => {
    let t = bilder.get(bild);
    if (!t) bilder.set(bild, t = doc.createTexture('farbe').setImage(await sharp(bild).resize(1024, 1024, { fit: 'inside', withoutEnlargement: true }).webp({ quality: 80, alphaQuality: 80 }).toBuffer()).setMimeType('image/webp'));
    return t;
  };
  const werkstoff = {};
  for (const name of new Set(stk.map(s => s.mat))) {
    const m = werkstoff[name] = doc.createMaterial(name).setMetallicFactor(name === 'reifen' ? 0 : 0.15).setRoughnessFactor(name === 'reifen' ? 0.85 : name === 'glas' ? 0.15 : 0.45);
    if (texturen[name]) m.setBaseColorTexture(await textur(texturen[name]));
    if (name === 'glas') m.setAlphaMode('BLEND').setBaseColorFactor(glas);
  }
  const acc = (typ, feld) => doc.createAccessor().setType(typ).setArray(feld).setBuffer(buf);
  const gruppen = new Map();   // Knoten → Werkstoff → Stücke
  for (const s of stk) { if (!s.I.length) continue; const k = s.teil ?? 'karosserie', g = gruppen.get(k) ?? gruppen.set(k, new Map()).get(k); (g.get(s.mat) ?? g.set(s.mat, []).get(s.mat)).push(s); }
  for (const [knoten, jeMat] of gruppen) {
    let mitte = [0, 0, 0];
    if (knoten !== 'karosserie') {
      const a = [1e9, 1e9, 1e9], b = [-1e9, -1e9, -1e9];
      for (const l of jeMat.values()) for (const s of l) for (let i = 0; i < s.P.length; i++) { a[i % 3] = Math.min(a[i % 3], s.P[i]); b[i % 3] = Math.max(b[i % 3], s.P[i]); }
      mitte = a.map((v, i) => (v + b[i]) / 2);
      console.log(`  ${art}: ${knoten} r=${((b[1] - a[1]) / 2).toFixed(2)} unten ${a[1].toFixed(2)} mitte ${mitte.map(v => v.toFixed(2)).join()}`);
    }
    const mesh = doc.createMesh(knoten === 'karosserie' ? 'karosserie' : knoten);
    for (const [name, liste] of jeMat) {
      const P = [], N = [], T = [], I = [];
      for (const s of liste) { const o = P.length / 3; for (let i = 0; i < s.P.length; i++) { P.push(s.P[i] - mitte[i % 3]); N.push(s.N[i]); } for (const v of s.T) T.push(v); for (const v of s.I) I.push(v + o); }
      const p = doc.createPrimitive().setMaterial(werkstoff[name]).setIndices(acc('SCALAR', new Uint32Array(I))).setAttribute('POSITION', acc('VEC3', new Float32Array(P))).setAttribute('NORMAL', acc('VEC3', new Float32Array(N)));
      if (texturen[name]) p.setAttribute('TEXCOORD_0', acc('VEC2', new Float32Array(T)));
      mesh.addPrimitive(p);
    }
    szene.addChild(doc.createNode(knoten).setMesh(mesh).setTranslation(mitte));
  }
  await doc.transform(weld(), prune(), meshopt({ encoder: MeshoptEncoder, level: 'medium' }));
  const ziel = path.join(AUS, art + '.glb'); await io.write(ziel, doc);
  const b = getBounds(szene), tri = doc.getRoot().listMeshes().reduce((n, m) => n + m.listPrimitives().reduce((k, p) => k + p.getIndices().getCount() / 3, 0), 0);
  console.log(`${art}: ${Math.round(fs.statSync(ziel).size / 1024)} KB, ${tri} Dreiecke, l ${(b.max[2] - b.min[2]).toFixed(2)} b ${(b.max[0] - b.min[0]).toFixed(2)} h ${(b.max[1] - b.min[1]).toFixed(2)}`);
}
for (const a of process.argv.slice(2).length ? process.argv.slice(2) : Object.keys(ARTEN)) await baue(a);

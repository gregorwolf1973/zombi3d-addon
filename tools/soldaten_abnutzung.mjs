// Bundeswehr-Soldaten bw_m5/m6/f1/f2 (Gregor 18.12., Vorbild: sein Coverbild): sandfarbene Handschuhe, Tarnschminke im Gesicht, Abnutzung an Uniform,
// Helm, Koppeltaschen und Weste b8 – nur in den Texturen, kein Dreieck mehr. Dazu für die Grafikstufe Ultra echte Normal- und Glanz-Maps der Rocketbox-Originale
// (MIT, github.com/microsoft/Microsoft-Rocketbox, ~/code/zombi3d-quellen/berufe/Military_*/*_normal.tga, *_specular.tga) als eigene Dateien, die nur Ultra lädt
// (client/soldatenultra.mjs).
// Die Masken entstehen im Raum der Figur: jedes Dreieck wird in seine UV-Fläche gerastert, so kennt jeder Texel Lage, Richtung und Handgewicht.
// Liest immer die unveränderten Originale aus ~/code/zombi3d-quellen/soldaten-abnutzung/orig (beim ersten Lauf von den Repo-Dateien angelegt) → beliebig oft wiederholbar.
// Aufruf (im Ordner tools): node soldaten_abnutzung.mjs [--vorschau <ordner>]
import fs from 'node:fs';
import path from 'node:path';
import os from 'node:os';
import sharp from 'sharp';
import { NodeIO } from '@gltf-transform/core';
import { ALL_EXTENSIONS } from '@gltf-transform/extensions';
import { MeshoptEncoder, MeshoptDecoder } from 'meshoptimizer';
import { tgaLesen } from './echt/tga.mjs';
await MeshoptDecoder.ready; await MeshoptEncoder.ready;
const io = new NodeIO().registerExtensions(ALL_EXTENSIONS).registerDependencies({ 'meshopt.decoder': MeshoptDecoder, 'meshopt.encoder': MeshoptEncoder });

const REPO = path.resolve(path.dirname(new URL(import.meta.url).pathname), '../zombi3d/client/modelle');
const ORIG = path.join(os.homedir(), 'code/zombi3d-quellen/soldaten-abnutzung/orig');
const BERUFE = path.join(os.homedir(), 'code/zombi3d-quellen/berufe');
const FIGUREN = ['bw_m5', 'bw_m6', 'bw_f1', 'bw_f2'];
const vi = process.argv.indexOf('--vorschau'), VORSCHAU = vi > 0 ? process.argv[vi + 1] : null;
if (VORSCHAU) fs.mkdirSync(VORSCHAU, { recursive: true });

// Farben (sRGB) aus Gregors Coverbild gemessen
const HANDSCHUH = [146, 126, 100];                                    // Leder sandbraun (Bild: 122/105/86 im Licht, 78/65/52 im Schatten)
const SCHMINKE = [[50, 54, 40], [70, 64, 46], [34, 34, 30]];        // oliv-dunkel, lehmbraun, fast schwarz
const STAUB = [150, 136, 108], SCHLAMM = [108, 92, 70];   // getrockneter Schlamm

// ---------- Rauschen (fest, gleiches Ergebnis bei jedem Lauf) ----------
function hash(i, j, k) { let h = Math.imul(i, 374761393) ^ Math.imul(j, 668265263) ^ Math.imul(k, 1274126177); h = Math.imul(h ^ (h >>> 13), 1103515245); return ((h ^ (h >>> 16)) >>> 0) / 4294967296; }
const glatt = t => t * t * (3 - 2 * t);
function rauschen(x, y, z) {
  const i = Math.floor(x), j = Math.floor(y), k = Math.floor(z), u = glatt(x - i), v = glatt(y - j), w = glatt(z - k);
  const l = (a, b, t) => a + (b - a) * t;
  return l(l(l(hash(i, j, k), hash(i + 1, j, k), u), l(hash(i, j + 1, k), hash(i + 1, j + 1, k), u), v),
    l(l(hash(i, j, k + 1), hash(i + 1, j, k + 1), u), l(hash(i, j + 1, k + 1), hash(i + 1, j + 1, k + 1), u), v), w);
}
function fbm(x, y, z, okt = 4) { let s = 0, a = 0.5, f = 1, n = 0; for (let o = 0; o < okt; o++) { s += a * rauschen(x * f + o * 17.3, y * f - o * 9.1, z * f + o * 5.7); n += a; a *= 0.5; f *= 2.03; } return s / n; }
const stufe = (a, b, x) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
const mix = (a, b, t) => a + (b - a) * t;
const lum = (r, g, b) => 0.299 * r + 0.587 * g + 0.114 * b;

// ---------- Rastern: je Texel Lage (m), Normale, Handgewicht ----------
function rasterAnlegen(w, h) { return { w, h, P: new Float32Array(w * h * 3), N: new Float32Array(w * h * 3), H: new Float32Array(w * h), da: new Uint8Array(w * h) }; }
function uvTransform(textureInfo) {
  const t = textureInfo?.getExtension?.('KHR_texture_transform');
  return t ? { o: t.getOffset(), s: t.getScale() } : { o: [0, 0], s: [1, 1] };
}
// prim: gltf-transform Primitive; m: Umrechnung Lage → Meter ({ y0, s, vorn }); handJ: Set der Gelenk-Indizes der Hände
function rastern(r, prim, m, handJ, tt) {
  const pos = prim.getAttribute('POSITION'), nor = prim.getAttribute('NORMAL'), uv = prim.getAttribute('TEXCOORD_0'), jo = prim.getAttribute('JOINTS_0'), we = prim.getAttribute('WEIGHTS_0');
  const n = pos.getCount(), P = new Float32Array(n * 3), N = new Float32Array(n * 3), U = new Float32Array(n * 2), H = new Float32Array(n), a = [], b = [];
  for (let i = 0; i < n; i++) {
    pos.getElement(i, a); P[i * 3] = a[0] * m.s * m.vorn; P[i * 3 + 1] = (a[1] - m.y0) * m.s; P[i * 3 + 2] = a[2] * m.s * m.vorn;   // vorn: +z zeigt danach nach vorn
    if (nor) { nor.getElement(i, a); N[i * 3] = a[0] * m.vorn; N[i * 3 + 1] = a[1]; N[i * 3 + 2] = a[2] * m.vorn; }
    uv.getElement(i, a); U[i * 2] = a[0] * tt.s[0] + tt.o[0]; U[i * 2 + 1] = a[1] * tt.s[1] + tt.o[1];
    if (jo && we && handJ) { jo.getElement(i, a); we.getElement(i, b); let s = 0; for (let k = 0; k < 4; k++) if (handJ.has(a[k])) s += b[k]; H[i] = s; }
  }
  const idx = prim.getIndices(), tri = idx ? idx.getArray() : Uint32Array.from({ length: n }, (_, i) => i);
  for (let t = 0; t < tri.length; t += 3) {
    const [i0, i1, i2] = [tri[t], tri[t + 1], tri[t + 2]];
    const x0 = U[i0 * 2] * r.w, y0 = U[i0 * 2 + 1] * r.h, x1 = U[i1 * 2] * r.w, y1 = U[i1 * 2 + 1] * r.h, x2 = U[i2 * 2] * r.w, y2 = U[i2 * 2 + 1] * r.h;
    const d = (x1 - x0) * (y2 - y0) - (x2 - x0) * (y1 - y0); if (Math.abs(d) < 1e-9) continue;
    const minx = Math.max(0, Math.floor(Math.min(x0, x1, x2))), maxx = Math.min(r.w - 1, Math.ceil(Math.max(x0, x1, x2)));
    const miny = Math.max(0, Math.floor(Math.min(y0, y1, y2))), maxy = Math.min(r.h - 1, Math.ceil(Math.max(y0, y1, y2)));
    for (let y = miny; y <= maxy; y++) for (let x = minx; x <= maxx; x++) {
      const px = x + 0.5, py = y + 0.5;
      const l1 = ((px - x0) * (y2 - y0) - (x2 - x0) * (py - y0)) / d, l2 = ((x1 - x0) * (py - y0) - (px - x0) * (y1 - y0)) / d, l0 = 1 - l1 - l2;
      if (l0 < -0.02 || l1 < -0.02 || l2 < -0.02) continue;
      const p = y * r.w + x; r.da[p] = 1;
      for (let k = 0; k < 3; k++) { r.P[p * 3 + k] = l0 * P[i0 * 3 + k] + l1 * P[i1 * 3 + k] + l2 * P[i2 * 3 + k]; r.N[p * 3 + k] = l0 * N[i0 * 3 + k] + l1 * N[i1 * 3 + k] + l2 * N[i2 * 3 + k]; }
      r.H[p] = l0 * H[i0] + l1 * H[i1] + l2 * H[i2];
    }
  }
}
// Ränder der UV-Inseln auffüllen (sonst Nähte in den Mip-Stufen)
function dehnen(r, schritte = 6) {
  for (let s = 0; s < schritte; s++) {
    const neu = [];
    for (let y = 0; y < r.h; y++) for (let x = 0; x < r.w; x++) {
      const p = y * r.w + x; if (r.da[p]) continue;
      for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) { const q = (y + dy) * r.w + x + dx; if (x + dx >= 0 && x + dx < r.w && y + dy >= 0 && y + dy < r.h && r.da[q] === 1) { neu.push([p, q]); break; } }
    }
    for (const [p, q] of neu) { r.da[p] = 2; r.H[p] = r.H[q]; for (let k = 0; k < 3; k++) { r.P[p * 3 + k] = r.P[q * 3 + k]; r.N[p * 3 + k] = r.N[q * 3 + k]; } }
    for (const [p] of neu) r.da[p] = 1;
  }
}

// ---------- Wirkungen ----------
const istHaut = (r, g, b) => r > 55 && r > g + 6 && g >= b - 4 && (r - b) > 18 && (r - b) < 150;
// Handschuhe: Handgewicht → Leder; die Schattierung (Finger, Knöchel) bleibt aus der Helligkeit der Hand
function handschuhe(px, r) {
  let summe = 0, z = 0; for (let p = 0; p < r.w * r.h; p++) if (r.da[p] && r.H[p] > 0.6) { summe += lum(px[p * 4], px[p * 4 + 1], px[p * 4 + 2]); z++; }
  const mittel = z ? summe / z : 128;
  for (let p = 0; p < r.w * r.h; p++) {
    if (!r.da[p]) continue; const a = stufe(0.3, 0.6, r.H[p]); if (a <= 0) continue;
    const x = r.P[p * 3], y = r.P[p * 3 + 1], zz = r.P[p * 3 + 2];
    const f = Math.min(1.25, Math.max(0.7, lum(px[p * 4], px[p * 4 + 1], px[p * 4 + 2]) / mittel)) * (0.88 + 0.24 * fbm(x * 40, y * 40, zz * 40, 3));
    for (let k = 0; k < 3; k++) px[p * 4 + k] = mix(px[p * 4 + k], HANDSCHUH[k] * f, a);
  }
}
// Tarnschminke: Streifen in der Gesichtsebene (Stirnband, Nasenrücken, schräg über die Wangen, Kinn), Haut dazwischen frei
function schminke(px, r, kopfOben) {
  let zs = 0, zn = 0; for (let p = 0; p < r.w * r.h; p++) if (r.da[p]) { zs += r.P[p * 3 + 2]; zn++; } const zMitte = zs / Math.max(1, zn);   // nur die vordere Kopfhälfte (Haarknoten hinten bleibt frei)
  for (let p = 0; p < r.w * r.h; p++) {
    if (!r.da[p]) continue;
    const R = px[p * 4], G = px[p * 4 + 1], B = px[p * 4 + 2]; if (!istHaut(R, G, B)) continue;
    const x = r.P[p * 3], y = r.P[p * 3 + 1], z = r.P[p * 3 + 2], nz = r.N[p * 3 + 2];
    const unten = kopfOben - y;                                      // m unter dem Scheitel
    const bereich = stufe(0.03, 0.055, unten) * stufe(0.19, 0.155, unten) * stufe(-0.2, 0.25, nz);   // bis knapp über den Mund (sonst wirkt es wie ein Bart)
    if (bereich <= 0 || z < zMitte + 0.01) continue;
    const ax = Math.abs(x);
    // Grundform: Streifen schräg (außen tiefer), dazu Rauschen für die verwischten Ränder
    const schraeg = Math.sin((unten * 80 - ax * 55) + (x > 0 ? 0.8 : 2.3) + (fbm(x * 16, y * 16, z * 16, 3) - 0.5) * 4) * 0.5 + 0.5;   // breite, verwischte Streifen, nach außen abfallend, links und rechts versetzt   // Streifen gut 2 cm breit, nach außen abfallend
    const stirn = stufe(0.075, 0.06, unten) * stufe(0.035, 0.05, unten);       // Band über der Stirn
    const nase = stufe(0.016, 0.006, ax) * stufe(0.07, 0.09, unten) * stufe(0.15, 0.13, unten);   // Nasenrücken
    const v = Math.max(schraeg * 0.9, stirn, nase) + (fbm(x * 45, y * 45, z * 45, 4) - 0.5) * 1.1;
    let a = stufe(0.55, 0.78, v) * bereich;
    const lippe = stufe(0.018, 0.008, ax) * stufe(0.165, 0.175, unten) * stufe(0.2, 0.19, unten); a *= 1 - 0.8 * lippe;   // Lippen bleiben eher frei
    if (a <= 0.01) continue;
    const welche = fbm(x * 18 + 3, y * 18, z * 18, 2), c = welche < 0.42 ? SCHMINKE[1] : welche > 0.62 ? SCHMINKE[2] : SCHMINKE[0];
    const f = Math.min(1.25, Math.max(0.6, lum(R, G, B) / 150));
    for (let k = 0; k < 3; k++) px[p * 4 + k] = mix(px[p * 4 + k], c[k] * f, a * 0.88);
  }
}
// Abnutzung an Stoff/Gerät: Staub, Schlamm unten, Knie und Ellbogen dunkler, ausgeblichen oben
function abnutzung(px, r, art) {
  for (let p = 0; p < r.w * r.h; p++) {
    if (!r.da[p]) continue;
    const R = px[p * 4], G = px[p * 4 + 1], B = px[p * 4 + 2];
    if (art === 'koerper' && (r.H[p] > 0.3 || istHaut(R, G, B) && lum(R, G, B) > 90)) continue;
    const x = r.P[p * 3], y = r.P[p * 3 + 1], z = r.P[p * 3 + 2], ny = r.N[p * 3 + 1], nz = r.N[p * 3 + 2];
    const grob = fbm(x * 6, y * 6, z * 6, 4), fein = fbm(x * 38, y * 38, z * 38, 3);
    let c = [R, G, B];
    // ausgeblichen + leicht verstaubt überall, oben (Schultern, Helmdach) mehr
    const staub = (art === 'helm' ? 0.16 : 0.08) + 0.14 * stufe(0.2, 0.9, ny) * (art === 'koerper' ? 0.6 : 1) + 0.1 * stufe(0.55, 0.8, grob);
    const g = lum(...c); c = c.map(v => mix(v, g, 0.12));
    c = c.map((v, k) => mix(v, STAUB[k] * Math.min(1.2, Math.max(0.7, g / 120)), staub * (0.6 + 0.8 * fein)));
    if (art === 'koerper' || art === 'koppel') {
      // Schlamm von unten (Stiefel, Unterschenkel), fleckig
      const s = stufe(0.5, 0.06, y) * stufe(0.35, 0.65, grob * 0.6 + fein * 0.6) * 0.75;
      // Knie und Ellbogen: dunkler, abgewetzt
      const knie = Math.max(0, nz) * stufe(0.12, 0.04, Math.abs(y - 0.5)) * stufe(0.3, 0.55, fein + 0.2) * 0.45;
      const ell = art === 'koerper' ? stufe(0.25, 0.05, Math.abs(Math.abs(x) - 0.47)) * stufe(0.12, 0.03, Math.abs(y - 1.38)) * stufe(0.35, 0.6, fein) * 0.35 : 0;
      c = c.map((v, k) => mix(v, SCHLAMM[k], Math.max(s, knie, ell)));
    }
    if (art === 'helm' || art === 'weste' || art === 'koppel') {
      // Kratzer/Scheuerstellen: helle Flecken
      const kr = stufe(0.74, 0.8, fbm(x * 90, y * 90, z * 90, 2)) * 0.35;
      c = c.map((v, k) => mix(v, STAUB[k] * 1.1, kr));
    }
    px[p * 4] = c[0]; px[p * 4 + 1] = c[1]; px[p * 4 + 2] = c[2];
  }
}

// ---------- Bilder ----------
async function lesen(buf) { const { data, info } = await sharp(buf).ensureAlpha().raw().toBuffer({ resolveWithObject: true }); return { px: Float32Array.from(data), w: info.width, h: info.height }; }
async function webp(bild, q = 88) { return sharp(Buffer.from(Uint8ClampedArray.from(bild.px)), { raw: { width: bild.w, height: bild.h, channels: 4 } }).removeAlpha().webp({ quality: q }).toBuffer(); }

function origSichern() {
  for (const [ord, dateien] of [['figuren', FIGUREN.map(f => f + '.glb')], ['ausruestung', ['b8_weste.glb']], ['bwgesichter', fs.readdirSync(path.join(REPO, 'bwgesichter')).filter(d => /^bw_/.test(d))]]) {
    fs.mkdirSync(path.join(ORIG, ord), { recursive: true });
    for (const d of dateien) { const z = path.join(ORIG, ord, d); if (!fs.existsSync(z)) fs.copyFileSync(path.join(REPO, ord, d), z); }
  }
}

// Maßstab und Blickrichtung der Figur aus allen Netzen (Füße: Zehen zeigen nach vorn)
function massFinden(doc) {
  let ymin = 1e9, ymax = -1e9; const a = [], fuss = [];
  for (const me of doc.getRoot().listMeshes()) for (const pr of me.listPrimitives()) { const pos = pr.getAttribute('POSITION'); for (let i = 0; i < pos.getCount(); i++) { pos.getElement(i, a); ymin = Math.min(ymin, a[1]); ymax = Math.max(ymax, a[1]); } }
  for (const me of doc.getRoot().listMeshes()) for (const pr of me.listPrimitives()) { const pos = pr.getAttribute('POSITION'); for (let i = 0; i < pos.getCount(); i++) { pos.getElement(i, a); if (a[1] < ymin + (ymax - ymin) * 0.06) fuss.push(a[2]); } }
  const zmin = Math.min(...fuss), zmax = Math.max(...fuss), mitte = fuss.reduce((s, v) => s + v, 0) / fuss.length;
  return { y0: ymin, s: 1.8 / (ymax - ymin), vorn: 1 };   // alle Rocketbox-Figuren schauen nach +z (Füße-Schätzung war unzuverlässig)
}
const artVon = name => /_head$/.test(name) ? 'kopf' : /_body$/.test(name) ? 'koerper' : /helm/.test(name) ? 'helm' : /equipment|koppel/.test(name) ? 'koppel' : null;

const ULTRA = path.join(REPO, 'figuren/ultra'); fs.mkdirSync(ULTRA, { recursive: true });
const ultraFertig = new Set();
// Ultra-Karten: Normal-Map (1024) und Glanz → Rauheit (512, im G-Kanal wie three.js es liest)
async function ultraKarten(texName) {
  if (ultraFertig.has(texName) || /_head$/.test(texName)) return; ultraFertig.add(texName);
  const ordner = fs.readdirSync(BERUFE).filter(d => d.startsWith('Military_')).find(d => fs.existsSync(path.join(BERUFE, d, texName + '_normal.tga')));
  if (!ordner) { console.warn('keine Normal-Map für', texName); return; }
  for (const [art, groesse] of [['normal', 1024], ['specular', 512]]) {
    const t = tgaLesen(path.join(BERUFE, ordner, `${texName}_${art}.tga`));
    let s = sharp(Buffer.from(t.data.buffer, t.data.byteOffset, t.data.byteLength), { raw: { width: t.width, height: t.height, channels: t.channels } }).removeAlpha().resize(groesse, groesse, { kernel: 'lanczos3' });
    if (art === 'specular') {   // Glanz hell → Rauheit klein; Stoff bleibt matt (0,78–0,95), Leder/Kunststoff/Metall glatter
      const { data, info } = await s.raw().toBuffer({ resolveWithObject: true }); const o = Buffer.alloc(info.width * info.height * 3);
      for (let p = 0; p < info.width * info.height; p++) { const g = data[p * info.channels] / 255; const rau = Math.round(255 * (0.95 - 0.5 * Math.pow(g, 0.8))); o[p * 3] = rau; o[p * 3 + 1] = rau; o[p * 3 + 2] = rau; }
      s = sharp(o, { raw: { width: info.width, height: info.height, channels: 3 } });
    }
    await s.webp({ quality: art === 'normal' ? 92 : 85 }).toFile(path.join(ULTRA, `${texName}_${art === 'normal' ? 'n' : 'r'}.webp`));
  }
}

origSichern();
const raster = {};   // figur → { kopf, koerper, kopfOben }
for (const fig of FIGUREN) {
  const doc = await io.read(path.join(ORIG, 'figuren', fig + '.glb'));
  const m = massFinden(doc), joints = doc.getRoot().listSkins()[0]?.listJoints() ?? [];
  const handJ = new Set(joints.map((j, i) => (/Hand/.test(j.getName()) ? i : -1)).filter(i => i >= 0));
  // Raster je Textur (Netze, die dieselbe Textur nutzen, teilen sich ein Raster; die Mütze liegt auf der Kopftextur → nicht mitrastern, sonst überdeckt sie Gesicht)
  const jeTex = new Map();
  for (const me of doc.getRoot().listMeshes()) for (const pr of me.listPrimitives()) {
    const mat = pr.getMaterial(), tex = mat?.getBaseColorTexture(); if (!tex || me.getName() === 'muetze') continue;
    const art = artVon(tex.getName() || mat.getName()); if (!art) continue;
    if (!jeTex.has(tex)) { const b = await lesen(Buffer.from(tex.getImage())); jeTex.set(tex, { art, bild: b, r: rasterAnlegen(b.w, b.h) }); }
    rastern(jeTex.get(tex).r, pr, m, handJ, uvTransform(mat.getBaseColorTextureInfo()));
  }
  let kopfOben = 0;
  for (const { art, r } of jeTex.values()) { if (art === 'kopf') for (let p = 0; p < r.w * r.h; p++) if (r.da[p]) kopfOben = Math.max(kopfOben, r.P[p * 3 + 1]); }
  for (const [tex, { art, bild, r }] of jeTex) {
    dehnen(r);
    if (art === 'koerper') { abnutzung(bild.px, r, 'koerper'); handschuhe(bild.px, r); raster[fig] = { ...raster[fig], koerper: r }; }
    else if (art === 'kopf') continue;   // Gregor 18.12.: Tarnschminke wieder weg – Köpfe bleiben unverändert (schminke() bleibt für später)
    else abnutzung(bild.px, r, art);
    tex.setImage(await webp(bild)); tex.setMimeType('image/webp');
    if (VORSCHAU) await sharp(Buffer.from(Uint8ClampedArray.from(bild.px)), { raw: { width: bild.w, height: bild.h, channels: 4 } }).png().toFile(path.join(VORSCHAU, `${fig}_${tex.getName()}.png`));
    await ultraKarten(tex.getName());
  }
  await io.write(path.join(REPO, 'figuren', fig + '.glb'), doc);
  console.log(fig, 'fertig, vorn', m.vorn, 'Maßstab', m.s.toFixed(3), 'Kopf oben', kopfOben.toFixed(2), 'm');
}
// Gesichtsvarianten (bwgesichter/<figur>_<n>.webp Kopf, _koerper.webp Körper mit Händen im Hautton)
for (const d of fs.readdirSync(path.join(ORIG, 'bwgesichter'))) {
  const mm = /^(bw_[mf]\d)_\d+(_koerper)?\.webp$/.exec(d); if (!mm || !mm[2] || !raster[mm[1]]) continue;   // nur Körper (Hände); Köpfe ohne Schminke
  const b = await lesen(fs.readFileSync(path.join(ORIG, 'bwgesichter', d))), R = raster[mm[1]];
  const r = mm[2] ? R.koerper : R.kopf; if (!r || r.w !== b.w || r.h !== b.h) { console.warn('Größe passt nicht:', d, b.w, r?.w); continue; }
  if (mm[2]) { abnutzung(b.px, r, 'koerper'); handschuhe(b.px, r); } else schminke(b.px, r, R.kopfOben);
  fs.writeFileSync(path.join(REPO, 'bwgesichter', d), await webp(b));
  if (VORSCHAU) await sharp(Buffer.from(Uint8ClampedArray.from(b.px)), { raw: { width: b.w, height: b.h, channels: 4 } }).png().toFile(path.join(VORSCHAU, 'g_' + d.replace('.webp', '.png')));
}
// Weste b8 (ohne Skelett, eigener Maßstab)
{
  const doc = await io.read(path.join(ORIG, 'ausruestung', 'b8_weste.glb')), m = massFinden(doc); m.s = 0.5 / (1 / m.s * 1.8); m.vorn = 1;
  for (const me of doc.getRoot().listMeshes()) for (const pr of me.listPrimitives()) {
    const mat = pr.getMaterial(), tex = mat?.getBaseColorTexture(); if (!tex) continue;
    const bild = await lesen(Buffer.from(tex.getImage())), r = rasterAnlegen(bild.w, bild.h);
    rastern(r, pr, m, null, uvTransform(mat.getBaseColorTextureInfo())); dehnen(r); abnutzung(bild.px, r, 'weste');
    tex.setImage(await webp(bild)); tex.setMimeType('image/webp');
    if (VORSCHAU) await sharp(Buffer.from(Uint8ClampedArray.from(bild.px)), { raw: { width: bild.w, height: bild.h, channels: 4 } }).png().toFile(path.join(VORSCHAU, 'b8_weste.png'));
  }
  await io.write(path.join(REPO, 'ausruestung', 'b8_weste.glb'), doc);
  console.log('b8_weste fertig');
}

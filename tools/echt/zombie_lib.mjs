// Gemeinsame Hilfen für die Zombie-Texturen (zombie_textur.mjs): Spielmodell (client/modelle/menschen/<name>.glb) lesen, Kamera der Vorlagen (kamera.json) nachbauen,
// Bildpunkt ↔ Modellpunkt rechnen und die sichtbare Fläche (Tiefenpuffer) bestimmen. Reines Rechnen auf der CPU (Node, sharp), nichts davon kommt ins Spiel.
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import sharp from 'sharp';
import { NodeIO } from '@gltf-transform/core';
import { ALL_EXTENSIONS } from '@gltf-transform/extensions';
import { dequantize } from '@gltf-transform/functions';
import { MeshoptDecoder, MeshoptEncoder } from 'meshoptimizer';

export const HIER = path.dirname(new URL(import.meta.url).pathname);
export const QUELLEN = path.join(os.homedir(), 'code/zombi3d-quellen');
export const GESICHTER = path.join(QUELLEN, 'zombiegesichter');
export const MODELLE = path.join(HIER, '../../zombi3d/client/modelle/menschen');
// Reihenfolge und Dateinamen wie in kamera.json (Nr. 01–12)
export const PERSONEN = ['mann_polo', 'mann_sakko', 'mann_weste', 'mann_shirt', 'mann_jeansjacke', 'mann_pullunder', 'frau_bluse', 'frau_pulli', 'frau_lederjacke', 'frau_strickjacke', 'frau_kapuze', 'frau_cardigan'];
export const KAMERA = JSON.parse(fs.readFileSync(path.join(GESICHTER, 'kamera.json'), 'utf8'));
export const kameraVon = nr => { const k = Object.entries(KAMERA)[nr]; return { datei: k[0], ...k[1] }; };
// 0.48.0: Soldaten (Flecktarn) haben keine eigene Vorlage: sie tragen das Zombiegesicht eines Zivilisten (vorbild = Nr. in PERSONEN), die Kamera wandert mit dem Kopf mit
export const SOLDATEN = { soldat_m5: { vorbild: 3 }, soldat_m6: { vorbild: 4 } };

let io = null;
export async function leser() {
  if (io) return io;
  await Promise.all([MeshoptDecoder.ready, MeshoptEncoder.ready]);
  return (io = new NodeIO().registerExtensions(ALL_EXTENSIONS).registerDependencies({ 'meshopt.decoder': MeshoptDecoder, 'meshopt.encoder': MeshoptEncoder }));
}
// Spielmodell: nur das Netz „nah“ (Körper, Kopf, Haare) mit Lage, Normalen, Texturkoordinaten und Gelenken; atlas = RGBA der Sammeltextur (Kopf links oben, Körper rechts oben, Haare links unten)
export async function modellLesen(name, ordner = MODELLE) {
  const doc = await (await leser()).read(path.join(ordner, name + '.glb')); await doc.transform(dequantize());
  const knoten = doc.getRoot().listNodes().find(n => n.getName() === 'nah' && n.getMesh());
  const p = knoten.getMesh().listPrimitives()[0], P = p.getAttribute('POSITION'), N = p.getAttribute('NORMAL'), U = p.getAttribute('TEXCOORD_0'), I = p.getIndices();
  const J = p.getAttribute('JOINTS_0'), W = p.getAttribute('WEIGHTS_0');
  const tex = p.getMaterial().getBaseColorTexture(), roh = await sharp(Buffer.from(tex.getImage())).ensureAlpha().raw().toBuffer({ resolveWithObject: true });
  // quantisierte Netze tragen ihren Maßstab im Knoten: Lagen in Meter umrechnen, Normalen mit der Gegenmatrix
  const haut = knoten.getSkin(), jk = haut.listJoints().findIndex(j => j.getName() === 'Head'), ib = haut.getInverseBindMatrices().getElement(jk, []), jw = haut.listJoints()[jk].getWorldMatrix();
  const M = new Array(16).fill(0); for (let c = 0; c < 4; c++) for (let r = 0; r < 4; r++) for (let k = 0; k < 4; k++) M[c * 4 + r] += jw[k * 4 + r] * ib[c * 4 + k];   // Bindepose: Gelenk-Welt × Gegenmatrix = Quantisierung rückwärts
  const pos = Float32Array.from(P.getArray()), nor = Float32Array.from(N.getArray());
  for (let i = 0; i < pos.length; i += 3) { const x = pos[i], y = pos[i + 1], z = pos[i + 2]; pos[i] = M[0] * x + M[4] * y + M[8] * z + M[12]; pos[i + 1] = M[1] * x + M[5] * y + M[9] * z + M[13]; pos[i + 2] = M[2] * x + M[6] * y + M[10] * z + M[14]; }
  const sx = Math.hypot(M[0], M[1], M[2]), sy = Math.hypot(M[4], M[5], M[6]), sz = Math.hypot(M[8], M[9], M[10]);
  for (let i = 0; i < nor.length; i += 3) { const x = nor[i] / sx, y = nor[i + 1] / sy, z = nor[i + 2] / sz, l = Math.hypot(x, y, z) || 1; nor[i] = x / l; nor[i + 1] = y / l; nor[i + 2] = z / l; }
  const gelenke = haut.listJoints().map(j => j.getName());
  return { name, kopf: [jw[12], jw[13], jw[14]], pos, nor, uv: U.getArray(), idx: I.getArray(), joints: J.getArray(), weights: W.getArray(), gelenke, atlas: { data: roh.data, w: roh.info.width, h: roh.info.height },
    extras: doc.getRoot().listScenes()[0].getExtras() };
}
// Feld des Atlas je Dreieck: 'kopf' | 'koerper' | 'haar' (aus der Texturlage der Ecken)
export function felderVon(m) {
  const feld = new Uint8Array(m.idx.length / 3), hoch = m.atlas.h < m.atlas.w ? 1 : 0.5;
  for (let t = 0; t < feld.length; t++) { const i = m.idx[t * 3]; const u = m.uv[i * 2], v = m.uv[i * 2 + 1]; feld[t] = v >= hoch - 1e-6 && hoch < 1 ? 2 : u < 0.5 ? 0 : 1; }
  return { feld, hoch };
}

// Kamera der Vorlage: Lochkamera, vertikaler Öffnungswinkel, Hauptpunkt y = Mitte − Verschiebung (setViewOffset), Blick nach −Z, +X rechts im Bild, +Y oben
export function kamera(k, groesse = 1024) {
  const f = (groesse / 2) / Math.tan(k.fovVertikalGrad * Math.PI / 360), cx = groesse / 2, cy = groesse / 2 - k.linsenverschiebungYPixel, K = k.kameraPosition;
  return { f, cx, cy, K, groesse,
    zeig: (x, y, z, aus = [0, 0, 0]) => { const t = K[2] - z; aus[0] = cx + f * (x - K[0]) / t; aus[1] = cy - f * (y - K[1]) / t; aus[2] = t; return aus; } };
}

// Tiefenpuffer des ganzen Netzes (alle Dreiecke) aus der Kamera: gibt je Bildpunkt die Nummer des vordersten Dreiecks (−1 = keins) zurück
export function sichtbarkeit(m, kam, nurGesicht = null) {
  const n = kam.groesse, tiefe = new Float32Array(n * n).fill(Infinity), dreieck = new Int32Array(n * n).fill(-1), a = [0, 0, 0], b = [0, 0, 0], c = [0, 0, 0];
  for (let t = 0; t < m.idx.length / 3; t++) {
    const i = m.idx[t * 3], j = m.idx[t * 3 + 1], k = m.idx[t * 3 + 2];
    kam.zeig(m.pos[i * 3], m.pos[i * 3 + 1], m.pos[i * 3 + 2], a); kam.zeig(m.pos[j * 3], m.pos[j * 3 + 1], m.pos[j * 3 + 2], b); kam.zeig(m.pos[k * 3], m.pos[k * 3 + 1], m.pos[k * 3 + 2], c);
    const d = (b[1] - c[1]) * (a[0] - c[0]) + (c[0] - b[0]) * (a[1] - c[1]); if (Math.abs(d) < 1e-9) continue;
    const x0 = Math.max(0, Math.floor(Math.min(a[0], b[0], c[0]))), x1 = Math.min(n - 1, Math.ceil(Math.max(a[0], b[0], c[0]))), y0 = Math.max(0, Math.floor(Math.min(a[1], b[1], c[1]))), y1 = Math.min(n - 1, Math.ceil(Math.max(a[1], b[1], c[1])));
    for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) {
      const px = x + 0.5, py = y + 0.5, u = ((b[1] - c[1]) * (px - c[0]) + (c[0] - b[0]) * (py - c[1])) / d, v = ((c[1] - a[1]) * (px - c[0]) + (a[0] - c[0]) * (py - c[1])) / d, w = 1 - u - v;
      if (u < 0 || v < 0 || w < 0) continue;
      const z = u * a[2] + v * b[2] + w * c[2]; if (z < tiefe[y * n + x]) { tiefe[y * n + x] = z; dreieck[y * n + x] = t; }
    }
  }
  return { tiefe, dreieck };
}

// Bild lesen (RGB, 8 Bit) → { w, h, d }
export async function bildLesen(pfad, region = null) {
  let s = sharp(pfad).removeAlpha(); if (region) s = s.extract(region);
  const r = await s.raw().toBuffer({ resolveWithObject: true }); return { w: r.info.width, h: r.info.height, d: r.data };
}
export function bilinear(b, x, y, aus) {
  x -= 0.5; y -= 0.5; const x0 = Math.floor(x), y0 = Math.floor(y), fx = x - x0, fy = y - y0, W = b.w, H = b.h;
  const ix = q => Math.min(W - 1, Math.max(0, q)), iy = q => Math.min(H - 1, Math.max(0, q)), a = (iy(y0) * W + ix(x0)) * 3, c = (iy(y0) * W + ix(x0 + 1)) * 3, d = (iy(y0 + 1) * W + ix(x0)) * 3, e = (iy(y0 + 1) * W + ix(x0 + 1)) * 3;
  for (let k = 0; k < 3; k++) aus[k] = (b.d[a + k] * (1 - fx) + b.d[c + k] * fx) * (1 - fy) + (b.d[d + k] * (1 - fx) + b.d[e + k] * fx) * fy;
  return aus;
}
export async function pngSchreiben(pfad, d, w, h, kanaele = 3) { fs.mkdirSync(path.dirname(pfad), { recursive: true }); await sharp(Buffer.from(d.buffer ?? d, d.byteOffset, d.byteLength), { raw: { width: w, height: h, channels: kanaele } }).png().toFile(pfad); }

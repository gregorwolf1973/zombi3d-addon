// Stiefel und Hände einer Rocketbox-Soldatenfigur schwarz färben (Gregor 10.12.: „Stiefel und Hände schwarz färben“ – Handschuhe und Kampfstiefel).
// Maske aus der Geometrie: Hände = Dreiecke, deren Ecken alle hauptsächlich an Hand-/Fingerknochen hängen; Stiefel = Dreiecke ganz am Fuß-/Zehenknochen und solche unter 0,35 m (Bindepose), deren
// Texturfarbe sandfarben ist (die Hose darunter ist Flecktarn und bleibt). Die Dreiecke werden in UV gerastert und um 3 Pixel erweitert (keine hellen Nähte);
// gefärbt wird nach der Helligkeit der Vorlage (Falten, Nähte und Schnürung bleiben als Schattierung erhalten).
// Aufruf: node tools/schwarz_faerben.mjs <figur.glb> [weitere Körpertexturen.webp …]   (schreibt an Ort und Stelle – vorher Originale sichern; nicht zweimal laufen lassen)
// 10.12.: bw_m5 (+ bwgesichter bw_m5_1_koerper, bw_m5_3_koerper), bw_m6 (+ bw_m6_1_koerper, bw_m6_2_koerper); Originale in zombi3d-quellen/figuren-original
import fs from 'node:fs';
import { NodeIO } from '@gltf-transform/core';
import { ALL_EXTENSIONS } from '@gltf-transform/extensions';
import { MeshoptEncoder, MeshoptDecoder } from 'meshoptimizer';
import sharp from 'sharp';
import * as THREE from '../zombi3d/client/lib/three.module.js';

const [glb, ...webps] = process.argv.slice(2);
await MeshoptDecoder.ready; await MeshoptEncoder.ready;
const io = new NodeIO().registerExtensions(ALL_EXTENSIONS).registerDependencies({ 'meshopt.decoder': MeshoptDecoder, 'meshopt.encoder': MeshoptEncoder });
const d = await io.read(glb);
const sk = d.getRoot().listSkins()[0], m = []; sk.getInverseBindMatrices().getElement(0, m);
const D = new THREE.Matrix4().fromArray(sk.listJoints()[0].getWorldMatrix()).multiply(new THREE.Matrix4().fromArray(m)), nm = sk.listJoints().map(j => j.getName());
const p = d.getRoot().listMeshes().flatMap(x => x.listPrimitives()).find(x => /_body$/.test(x.getMaterial()?.getName() ?? ''));
const tex = p.getMaterial().getBaseColorTexture(), tt = p.getMaterial().getBaseColorTextureInfo().getExtension('KHR_texture_transform');
const off = tt?.getOffset() ?? [0, 0], sc = tt?.getScale() ?? [1, 1];
const { data: vorlage, info } = await sharp(Buffer.from(tex.getImage())).removeAlpha().raw().toBuffer({ resolveWithObject: true });
const B = info.width, H = info.height;

const P = p.getAttribute('POSITION'), T = p.getAttribute('TEXCOORD_0'), J = p.getAttribute('JOINTS_0'), W = p.getAttribute('WEIGHTS_0'), I = p.getIndices().getArray(), v = [], e = [], j = [], w = [];
const farbe = (u, q) => { const x = Math.min(B - 1, Math.max(0, Math.round(u * B))), y = Math.min(H - 1, Math.max(0, Math.round(q * H))), k = (y * B + x) * 3; return [vorlage[k], vorlage[k + 1], vorlage[k + 2]]; };
const polys = [], dreiecke = []; let haende = 0, stiefel = 0;
for (let t = 0; t < I.length; t += 3) {
  let ymax = -9, hand = 0, fuss = 0; const uv = [];
  for (const i of [I[t], I[t + 1], I[t + 2]]) {
    P.getElement(i, v); ymax = Math.max(ymax, new THREE.Vector3().fromArray(v).applyMatrix4(D).y);
    T.getElement(i, e); uv.push([e[0] * sc[0] + off[0], e[1] * sc[1] + off[1]]);
    J.getElement(i, j); W.getElement(i, w); let b = 0; for (let c = 1; c < 4; c++) if (w[c] > w[b]) b = c; if (/Hand|Thumb|Index|Middle|Ring|Pinky/.test(nm[j[b]])) hand++; if (/Foot$|ToeBase$/.test(nm[j[b]])) fuss++;
  }
  let nehmen = false, art = hand === 3 ? 'hand' : null;
  if (art) nehmen = true;
  else if (fuss === 3) { nehmen = true; art = 'stiefel'; }   // ganz am Fuß: immer Stiefel (Zunge, Schnürung)
  else if (ymax < 0.35) {   // Stiefel: mittlere Farbe des Dreiecks sandfarben (Rot vor Grün, hell) – Flecktarn ist grünstichig oder dunkel
    const pk = [[1 / 3, 1 / 3, 1 / 3], [0.6, 0.2, 0.2], [0.2, 0.6, 0.2], [0.2, 0.2, 0.6]].map(([a, b2, c]) => farbe(uv[0][0] * a + uv[1][0] * b2 + uv[2][0] * c, uv[0][1] * a + uv[1][1] * b2 + uv[2][1] * c));
    const [r, g, bl] = [0, 1, 2].map(k => pk.reduce((s, x) => s + x[k], 0) / pk.length);
    if (r >= g && r > 120 && r - bl > 18) { nehmen = true; art = 'stiefel'; }
  }
  dreiecke.push({ t, uv, art: nehmen ? art : null, ymax });
}
// ganze UV-Inseln nehmen (gemeinsame Ecken = zusammenhängend in UV): überwiegend Hand bzw. überwiegend Stiefel (und unter 0,5 m) → die ganze Insel, so bleiben keine hellen Ränder
{
  const n = P.getCount(), par = [...Array(n).keys()], f = x => par[x] === x ? x : (par[x] = f(par[x]));
  for (const { t } of dreiecke) { par[f(I[t])] = f(I[t + 1]); par[f(I[t])] = f(I[t + 2]); }
  const insel = new Map(); for (const d of dreiecke) { const k = f(I[d.t]), e2 = insel.get(k) ?? { n: 0, hand: 0, stiefel: 0, y: -9 }; e2.n++; if (d.art) e2[d.art]++; e2.y = Math.max(e2.y, d.ymax); insel.set(k, e2); }
  for (const d of dreiecke) { const e2 = insel.get(f(I[d.t])); const art = e2.hand / e2.n > 0.5 ? 'hand' : e2.stiefel / e2.n > 0.5 && e2.y < 0.5 ? 'stiefel' : null; if (art) { polys.push(d.uv); art === 'hand' ? haende++ : stiefel++; } }
}
console.log(glb, 'Textur', B, '×', H, 'Hände', haende, 'Stiefel', stiefel, 'Dreiecke');

async function maske(b, h) {
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${b}" height="${h}"><rect width="100%" height="100%" fill="black"/>${polys.map(q => `<polygon points="${q.map(([u, s]) => `${(u * b).toFixed(1)},${(s * h).toFixed(1)}`).join(' ')}" fill="white" stroke="white" stroke-width="${(6 * b / 1024).toFixed(1)}" stroke-linejoin="round"/>`).join('')}</svg>`;
  return (await sharp(Buffer.from(svg)).greyscale().raw().toBuffer({ resolveWithObject: true })).data;
}
// schwarz nach Helligkeit: dunkles Grauschwarz, Lichter der Vorlage bleiben schwach erkennbar
function faerben(rgb, mk) { for (let i = 0, k = 0; i < mk.length; i++, k += 3) { const a = mk[i] / 255; if (!a) continue; const L = 0.3 * rgb[k] + 0.59 * rgb[k + 1] + 0.11 * rgb[k + 2], z = 14 + L * 0.2; for (let c = 0; c < 3; c++) rgb[k + c] = Math.round(rgb[k + c] * (1 - a) + z * a); } }

{ const mk = await maske(B, H), rgb = Buffer.from(vorlage); faerben(rgb, mk); tex.setImage(new Uint8Array(await sharp(rgb, { raw: { width: B, height: H, channels: 3 } }).webp({ quality: 88 }).toBuffer())).setMimeType('image/webp'); }
await io.write(glb, d);
for (const f of webps) {
  const { data, info: i2 } = await sharp(f).removeAlpha().raw().toBuffer({ resolveWithObject: true }), mk = await maske(i2.width, i2.height), rgb = Buffer.from(data);
  faerben(rgb, mk); fs.writeFileSync(f, await sharp(rgb, { raw: { width: i2.width, height: i2.height, channels: 3 } }).webp({ quality: 88 }).toBuffer());
  console.log('gefärbt', f, i2.width, '×', i2.height);
}
console.log('geschrieben', glb);

// Stammmitte und -radius je Baumart aus den Modellen messen (0.33.0) → zombi3d/gemeinsam/baumprofil.mjs. Aufruf: node tools/baum_messen.mjs
// Gemessen wird am gestutzten Modell (gemeinsam/baumstutzen.mjs): waagerechte Schnitte durch das Stammstück in verschiedenen Höhen.
// Alle Werte als Anteil der Baumhöhe; x/z zählen vom Modellursprung (dort setzt das Modell am Boden an).
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { MeshoptDecoder } from '../zombi3d/client/lib/jsm/libs/meshopt_decoder.module.js';
import { stutzen } from '../zombi3d/gemeinsam/baumstutzen.mjs';
import { BAUM_ARTEN } from '../zombi3d/gemeinsam/baeume.mjs';

const hier = path.dirname(fileURLToPath(import.meta.url)), MODELLE = path.join(hier, '../zombi3d/client/modelle/pflanzen');
export const HOEHEN = [0.01, 0.02, 0.03, 0.05, 0.08, 0.12, 0.16, 0.2, 0.25, 0.3];   // Anteil der Baumhöhe (1,6 m beim kleinsten Baum ≈ 0,29)
const TYP = { 5120: [Int8Array, 'getInt8', 127], 5121: [Uint8Array, 'getUint8', 255], 5122: [Int16Array, 'getInt16', 32767], 5123: [Uint16Array, 'getUint16', 65535], 5125: [Uint32Array, 'getUint32', 1], 5126: [Float32Array, 'getFloat32', 1] };
const ZAHL = { SCALAR: 1, VEC2: 2, VEC3: 3, VEC4: 4 };

// GLB lesen (meshopt-komprimiert) → Teile [{ material, punkte: [[x, y, z]], index }] in Modellkoordinaten (Knoten: Verschiebung, Drehung, Maßstab)
export async function modellTeile(datei) {
  await MeshoptDecoder.ready;
  const b = fs.readFileSync(datei), n = b.readUInt32LE(12), j = JSON.parse(b.subarray(20, 20 + n).toString()), bin = b.subarray(20 + n + 8);
  const ansichten = j.bufferViews.map(v => {
    const k = v.extensions?.EXT_meshopt_compression; if (!k) return new Uint8Array(bin.subarray(v.byteOffset ?? 0, (v.byteOffset ?? 0) + v.byteLength));
    const ziel = new Uint8Array(k.count * k.byteStride); MeshoptDecoder.decodeGltfBuffer(ziel, k.count, k.byteStride, new Uint8Array(bin.subarray(k.byteOffset ?? 0, (k.byteOffset ?? 0) + k.byteLength)), k.mode, k.filter); return ziel;
  });
  const lesen = i => {
    const a = j.accessors[i], v = j.bufferViews[a.bufferView], [T, holen, max] = TYP[a.componentType], z = ZAHL[a.type], schritt = v.byteStride ?? v.extensions?.EXT_meshopt_compression?.byteStride ?? z * T.BYTES_PER_ELEMENT;
    const d = ansichten[a.bufferView], sicht = new DataView(d.buffer, d.byteOffset, d.byteLength), f = a.normalized ? 1 / max : 1;
    return Array.from({ length: a.count }, (_, e) => Array.from({ length: z }, (_, c) => sicht[holen]((a.byteOffset ?? 0) + e * schritt + c * T.BYTES_PER_ELEMENT, true) * f));
  };
  const dreh = ([x, y, z, w], [px, py, pz]) => { const tx = 2 * (y * pz - z * py), ty = 2 * (z * px - x * pz), tz = 2 * (x * py - y * px); return [px + w * tx + y * tz - z * ty, py + w * ty + z * tx - x * tz, pz + w * tz + x * ty - y * tx]; };
  const aus = [];
  const lauf = (i, vorher) => {
    const k = j.nodes[i]; if (k.matrix) throw new Error('Knoten mit Matrix: ' + datei);
    const s = k.scale ?? [1, 1, 1], t = k.translation ?? [0, 0, 0], q = k.rotation ?? [0, 0, 0, 1];
    const hin = p => vorher(dreh(q, p.map((v, c) => v * s[c])).map((v, c) => v + t[c]));
    for (const p of j.meshes?.[k.mesh]?.primitives ?? []) {
      const punkte = lesen(p.attributes.POSITION).map(hin);
      aus.push({ material: j.materials?.[p.material]?.name ?? '', punkte, index: p.indices === undefined ? punkte.map((_, i) => i) : lesen(p.indices).map(e => e[0]) });
    }
    for (const c of k.children ?? []) lauf(c, hin);
  };
  for (const i of j.scenes[j.scene ?? 0].nodes) lauf(i, p => p);
  return aus;
}
export const hoehenVon = teile => { let u = Infinity, o = -Infinity; for (const t of teile) for (const p of t.punkte) { u = Math.min(u, p[1]); o = Math.max(o, p[1]); } return { unten: u, hoehe: o - u }; };

// Schnitt durch Dreiecke in Höhe y: Schwerpunkt der Schnittlinie und mittlerer Abstand davon
function schnitt(teil, index, y) {
  const seg = [];
  for (let t = 0; t < index.length; t += 3) {
    const e = [0, 1, 2].map(k => teil.punkte[index[t + k]]), s = [];
    for (let k = 0; k < 3; k++) { const a = e[k], b = e[(k + 1) % 3]; if ((a[1] - y) * (b[1] - y) < 0) { const u = (y - a[1]) / (b[1] - a[1]); s.push([a[0] + (b[0] - a[0]) * u, a[2] + (b[2] - a[2]) * u]); } }
    if (s.length === 2) seg.push(s);
  }
  let L = 0, x = 0, z = 0;
  for (const [a, b] of seg) { const l = Math.hypot(b[0] - a[0], b[1] - a[1]); L += l; x += l * (a[0] + b[0]) / 2; z += l * (a[1] + b[1]) / 2; }
  if (!L) throw new Error('kein Stamm in dieser Höhe');
  x /= L; z /= L; let r = 0;
  for (const [a, b] of seg) r += Math.hypot(b[0] - a[0], b[1] - a[1]) / L * (Math.hypot(a[0] - x, a[1] - z) + Math.hypot(b[0] - x, b[1] - z)) / 2;
  return [x, z, r];
}
export async function profil(name) {
  const teile = await modellTeile(path.join(MODELLE, name + '.glb')), { unten, hoehe } = hoehenVon(teile);
  const rinde = teile.filter(t => /^Bark/.test(t.material)); if (rinde.length !== 1) throw new Error(name + ': Rinde nicht eindeutig');
  const stamm = stutzen(i => rinde[0].punkte[i], rinde[0].index, unten, hoehe).stamm;
  return HOEHEN.map(f => [f, ...schnitt(rinde[0], stamm, unten + f * hoehe).map(v => +(v / hoehe).toFixed(4) || 0)]);   // || 0: kein -0
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const zeilen = [];
  for (const name of BAUM_ARTEN) zeilen.push(`  // ${name}\n  ${JSON.stringify(await profil(name))},`);
  fs.writeFileSync(path.join(hier, '../zombi3d/gemeinsam/baumprofil.mjs'), `// Erzeugt von tools/baum_messen.mjs – nicht von Hand ändern. Je Baumart (Reihenfolge wie BAUM_ARTEN) Schnitte durch den Stamm:
// [Höhe, Mitte x, Mitte z, Radius], alles als Anteil der Baumhöhe, x/z vom Modellursprung.
export const BAUM_PROFIL = [
${zeilen.join('\n')}
];
`);
  console.log('gemeinsam/baumprofil.mjs geschrieben');
}

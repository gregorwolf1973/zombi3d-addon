// Möbel-Oberflächen (0.26.1): beleuchtete Modelle mit Stoffklasse und gebackener Verdeckung je Eckpunkt, ein Netz je Modell, klein;
// Mustertextur kachelbar; Farben und Abnutzung je Möbelstück fest.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { MODELLE, MOEBEL } from '../gemeinsam/moebelkatalog.mjs';
import { KLASSEN, KL, MUSTER, PALETTE_HOLZ, PALETTE_STOFF, PALETTE_LACK, moebelStil } from '../gemeinsam/moebelstoffe.mjs';
import { stoffDaten } from '../client/moebelstoff.mjs';
import { MeshoptDecoder } from '../client/lib/jsm/libs/meshopt_decoder.module.js';

const ORDNER = path.join(import.meta.dirname, '..', 'client', 'modelle', 'innen');
const TYP = { 5120: Int8Array, 5121: Uint8Array, 5122: Int16Array, 5123: Uint16Array, 5125: Uint32Array, 5126: Float32Array }, ZAHL = { SCALAR: 1, VEC2: 2, VEC3: 3, VEC4: 4 };

// GLB lesen (meshopt-komprimiert): Kopf und Zugriff auf die Attribute
async function glb(name) {
  await MeshoptDecoder.ready;
  const b = fs.readFileSync(path.join(ORDNER, name + '.glb')), n = b.readUInt32LE(12), j = JSON.parse(b.subarray(20, 20 + n).toString()), bin = b.subarray(20 + n + 8);
  const ansichten = j.bufferViews.map(v => {
    const k = v.extensions?.EXT_meshopt_compression; if (!k) return new Uint8Array(bin.subarray(v.byteOffset ?? 0, (v.byteOffset ?? 0) + v.byteLength));
    const ziel = new Uint8Array(k.count * k.byteStride); MeshoptDecoder.decodeGltfBuffer(ziel, k.count, k.byteStride, new Uint8Array(bin.subarray(k.byteOffset ?? 0, (k.byteOffset ?? 0) + k.byteLength)), k.mode, k.filter); return ziel;
  });
  const lesen = i => {
    const a = j.accessors[i], v = j.bufferViews[a.bufferView], T = TYP[a.componentType], z = ZAHL[a.type], schritt = v.byteStride ?? v.extensions?.EXT_meshopt_compression?.byteStride ?? z * T.BYTES_PER_ELEMENT, d = ansichten[a.bufferView], sicht = new DataView(d.buffer, d.byteOffset);
    const holen = { 5120: 'getInt8', 5121: 'getUint8', 5122: 'getInt16', 5123: 'getUint16', 5125: 'getUint32', 5126: 'getFloat32' }[a.componentType];
    return { n: a.count, z, werte: Array.from({ length: a.count }, (_, e) => Array.from({ length: z }, (_, c) => sicht[holen]((a.byteOffset ?? 0) + e * schritt + c * T.BYTES_PER_ELEMENT, true))) };
  };
  return { j, lesen };
}

test('Alle Möbelmodelle: ein beleuchtetes Netz mit Stoffklasse und Verdeckung je Eckpunkt, ohne Bildtexturen, zusammen klein', async () => {
  let bytes = 0, tris = 0; const klassen = new Set();
  for (const name of MODELLE) {
    bytes += fs.statSync(path.join(ORDNER, name + '.glb')).size;
    const { j, lesen } = await glb(name);
    assert.equal(j.meshes.length, 1, name); assert.equal(j.meshes[0].primitives.length, 1, `${name}: ein Zeichenaufruf`);
    assert.ok(!(j.extensionsUsed ?? []).includes('KHR_materials_unlit'), `${name}: unbeleuchtet (sähe flach aus)`);
    assert.ok(!j.images && !j.textures, name);
    const p = j.meshes[0].primitives[0], a = p.attributes;
    for (const k of ['POSITION', 'NORMAL', 'COLOR_0', '_STOFF']) assert.ok(a[k] !== undefined, `${name}: ${k}`);
    const stoff = lesen(a._STOFF).werte, farbe = lesen(a.COLOR_0).werte;
    for (const [k] of stoff) { assert.ok(k < KLASSEN.length, `${name}: Klasse ${k}`); klassen.add(k); }
    const hell = farbe.map(c => c[0] + c[1] + c[2]);
    assert.ok(Math.min(...hell) < Math.max(...hell) * 0.85, `${name}: keine dunkleren Ecken`);
    const idx = lesen(p.indices); assert.ok(idx.n / 3 <= 6000, `${name}: ${idx.n / 3} Dreiecke`); tris += idx.n / 3;
  }
  assert.ok(bytes < 900_000, `${bytes} Bytes`); assert.ok(tris < 60_000, `${tris} Dreiecke`);
  for (const k of ['holz', 'stoff', 'lack', 'metall', 'keramik', 'kunststoff', 'rost']) assert.ok(klassen.has(KL[k]), k);
});

test('Mustertextur: vier kachelbare Muster mit mittlerer Helligkeit und Struktur', () => {
  const n = 256, d = stoffDaten(n);
  assert.deepEqual(stoffDaten(n), d, 'fester Zufall');
  for (const [name, c] of Object.entries(MUSTER)) {
    let s = 0, q = 0, innen = 0, randU = 0, randV = 0;
    const w = (i, j) => d[(j * n + i) * 4 + c];
    for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) { s += w(i, j); q += w(i, j) ** 2; if (i && j) innen += (Math.abs(w(i, j) - w(i - 1, j)) + Math.abs(w(i, j) - w(i, j - 1))) / 2; }
    for (let i = 0; i < n; i++) { randU += Math.abs(w(0, i) - w(n - 1, i)); randV += Math.abs(w(i, 0) - w(i, n - 1)); }
    const mittel = s / n / n, streu = Math.sqrt(q / n / n - mittel ** 2), inn = innen / (n - 1) ** 2;
    assert.ok(mittel > 90 && mittel < 175, `${name}: Mittel ${mittel}`); assert.ok(streu > 12, `${name}: Struktur ${streu}`);
    assert.ok(randU / n < inn * 2 + 8, `${name}: Naht links/rechts ${randU / n} (innen ${inn})`);
    if (name !== 'holz') assert.ok(randV / n < inn * 2 + 8, `${name}: Naht oben/unten ${randV / n} (innen ${inn})`);   // Holz hat dort eine Brettfuge
  }
});

test('Stil je Möbelstück: fest je Haus, gleiche Art gleich, Häuser verschieden, Abnutzung nach Zustand', () => {
  assert.deepEqual(moebelStil(7, 'stuhl', 'bewohnt', false, 'a'), moebelStil(7, 'stuhl', 'bewohnt', false, 'b'));
  const holz = new Set(), stoff = new Set(), lack = new Set();
  for (let h = 0; h < 80; h++) for (const art of Object.keys(MOEBEL)) {
    const [a, b, c, w] = moebelStil(h, art, 'bewohnt');
    assert.ok(a >= 0 && a < PALETTE_HOLZ.length && b >= 0 && b < PALETTE_STOFF.length && c >= 0 && c < PALETTE_LACK.length && w > 0 && w <= 1);
    holz.add(a); stoff.add(b); lack.add(c);
  }
  assert.ok(holz.size >= 6 && stoff.size >= 6 && lack.size >= 4);
  const w = z => moebelStil(3, 'sofa', z)[3];
  assert.ok(w('bewohnt') < w('verbarrikadiert') && w('verbarrikadiert') < w('gepluendert') && w('gepluendert') <= 1);
  assert.equal(w('ausgebrannt'), 2);
  assert.ok(moebelStil(3, 'sofa', 'bewohnt', true)[3] > w('bewohnt'), 'kaputt: stärker abgenutzt');
  assert.ok(new Set(Array.from({ length: 12 }, (_, i) => moebelStil(120, 'feldbett', 'lager', false, i)[1])).size >= 3, 'Lager: verschiedene Decken');
});

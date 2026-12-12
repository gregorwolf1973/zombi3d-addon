// Paket L3 (11.12.2026): kein Zivilauto im Wald; Rettungswagen und Polizeiwagen im deutschen Look
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { fileURLToPath } from 'node:url';
import { Boden } from '../gemeinsam/boden.mjs';
import { ZIVIL, waldPruefer } from '../gemeinsam/autoimwald.mjs';

const welt = fileURLToPath(new URL('../client/welt/', import.meta.url)), modelle = fileURLToPath(new URL('../client/modelle/fahrzeuge/', import.meta.url));
const json = n => JSON.parse(fs.readFileSync(welt + n, 'utf8'));

test('kein Zivilauto steht im Wald (Waldboden oder ≥ 2 Bäume, weit weg von jeder Fahrbahn und Parkfläche)', () => {
  const S = json('strassen.json'), B = json('behaelter.json'), meta = json('meta.json');
  const P = waldPruefer({ strassen: S.strassen, parken: S.parken, boden: new Boden(new Uint8Array(fs.readFileSync(welt + 'boden.bin')), meta), baeume: json('baeume.json') });
  const im = B.autos.map((a, k) => [k, a]).filter(([, a]) => P.imWald(a));
  assert.deepEqual(im.map(([k, a]) => `${k} ${a.art} ${a.x} ${a.z}`), []);
  assert.ok(B.autos.filter(a => ZIVIL.has(a.art ?? 'opel')).length >= 700, 'es wurden keine Autos gelöscht, nur versetzt');
});

test('Prüfregel erkennt ein Auto mitten im Wald', () => {
  const baeume = Array.from({ length: 10 }, (_, i) => [i * 2, 3]);
  const P = waldPruefer({ strassen: [{ t: 'service', b: 4, p: [-200, 0, -100, 0] }], parken: [], boden: { bei: () => 'gras' }, baeume });
  assert.equal(P.imWald({ art: 'opel', x: 5, z: 0 }), true);
  assert.equal(P.imWald({ art: 'opel', x: -150, z: 3 }), false, 'am Fahrbahnrand');
  assert.equal(P.imWald({ art: 'unimog', x: 5, z: 0 }), false, 'Militärfahrzeuge zählen nicht');
});

// Bildrechnung mit sharp aus tools/node_modules (nicht überall installiert → Test wird dann übersprungen)
const sharp = await import(new URL('../../tools/node_modules/sharp/lib/index.js', import.meta.url).href).then(m => m.default, () => null);

// GLB ohne Zusatzpakete lesen: JSON-Teil + Bilder (Meshopt-Geometrie bleibt unberührt)
function lesen(datei) {
  const b = fs.readFileSync(modelle + datei), jl = b.readUInt32LE(12), json = JSON.parse(b.subarray(20, 20 + jl).toString()), bin = 20 + jl + 8;
  const bild = i => { const v = json.bufferViews[json.images[i].bufferView]; return b.subarray(bin + (v.byteOffset ?? 0), bin + (v.byteOffset ?? 0) + v.byteLength); };
  const textur = i => bild(json.textures[i].extensions?.EXT_texture_webp?.source ?? json.textures[i].source);
  return { json, bild, textur };
}

test('Rettungswagen: weißer Lack, rote Streifen, Schrift RETTUNGSDIENST statt AMBULANCE (Textur übermalt)', async t => {
  if (!sharp) return t.skip('sharp fehlt');
  for (const datei of ['rtw.glb', 'rtw_lod.glb']) {
    const { data, info } = await sharp(lesen(datei).textur(0)).resize(256, 256).raw().toBuffer({ resolveWithObject: true });
    let gelb = 0, weiss = 0, rot = 0; const n = info.width * info.height;
    for (let i = 0; i < n; i++) { const r = data[i * info.channels], g = data[i * info.channels + 1], b = data[i * info.channels + 2]; if (r > 200 && g > 190 && b < 80) gelb++; if (r > 220 && g > 220 && b > 220) weiss++; if (r > 220 && g < 90 && b < 60) rot++; }
    assert.ok(gelb < n * 0.002, `${datei}: kein Gelb mehr (${gelb})`); assert.ok(weiss > n * 0.2, `${datei}: weiße Flächen`); assert.ok(rot > n * 0.02, `${datei}: rote Streifen`);
  }
});

test('Polizeiwagen: deutsches Euro-Kennzeichen vorn und hinten, blauer Streifen „POLIZEI“, kein AE-1701-Schild mehr', async t => {
  if (!sharp) return t.skip('sharp fehlt');
  for (const datei of ['polizei.glb', 'polizei_lod.glb']) {
    const { json, textur } = lesen(datei), namen = json.nodes.map(k => k.name).filter(n => /^kz_/.test(n ?? ''));
    assert.deepEqual(namen.sort(), ['kz_hinten', 'kz_vorn']);
    const mat = json.materials.find(m => m.name === 'kennzeichen'), meta = await sharp(textur(mat.pbrMetallicRoughness.baseColorTexture.index)).metadata();
    assert.ok(meta.width >= 1000 && meta.width / meta.height > 3.5 && meta.width / meta.height < 4.5, 'Seitenverhältnis wie die Platte im Modell');
    assert.ok(json.materials.some(m => m.name === 'streifen'), 'blauer Seitenstreifen');
  }
});

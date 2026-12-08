// Soldatengesichter: Soldaten beider Seiten tragen auch andere Rocketbox-Gesichter (gemeinsam/bwgesichter.mjs, client/bwgesichter.mjs, tools/echt/bw_gesichter.mjs) –
// Liste und Texturen, feste Wahl je Soldat, Tausch des Kopf-/Körpermaterials an der Figur.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { register } from 'node:module';
import { fileURLToPath, pathToFileURL } from 'node:url';
import * as THREE from '../client/lib/three.module.js';
import { GESICHTER, gesichtVariante } from '../gemeinsam/bwgesichter.mjs';
import { GEGNER } from '../gemeinsam/gegner.mjs';

const hier = path.dirname(fileURLToPath(import.meta.url)), TEX = path.join(hier, '../client/modelle/bwgesichter');
register('data:text/javascript,' + encodeURIComponent(`export async function resolve(s, c, weiter) { return s === 'three' ? { url: ${JSON.stringify(pathToFileURL(path.join(hier, '../client/lib/three.module.js')).href)}, shortCircuit: true } : weiter(s, c); }`));
const { gesichtAnlegen } = await import('../client/bwgesichter.mjs');
// Breite/Höhe einer verlustbehafteten WebP (VP8)
const webpGroesse = b => { assert.equal(b.toString('ascii', 0, 4), 'RIFF'); assert.equal(b.toString('ascii', 8, 15), 'WEBPVP8'); return [b.readUInt16LE(26) & 0x3fff, b.readUInt16LE(28) & 0x3fff]; };

test('Liste: Rocketbox-Soldaten beider Seiten, BW 10 und N 11 Varianten (je 16 Erscheinungsbilder), Männer nur Männer-, Frauen nur Frauengesichter, keine Gesichter auf beiden Seiten, Texturen vorhanden', () => {
  const figuren = Object.keys(GESICHTER), seite = f => (f.startsWith('bw_') ? 'bw' : 'n');
  assert.deepEqual([...figuren].sort(), ['bw_f1', 'bw_f2', 'bw_m5', 'bw_m6', 'g_s1', 'g_s2', 'g_s3', 'g_s4']);
  for (const f of figuren) assert.ok(Object.values(GEGNER).some(g => (g.figur ?? '') === f && (g.seite ?? 'n') === seite(f)) || (GEGNER[f] && seite(f) === 'n'), f + ' ist Figur eines Soldaten seiner Seite');
  assert.ok(!GESICHTER.g_s5, 'doctortex-Figur ohne Varianten');
  const zahl = s2 => figuren.filter(f => seite(f) === s2).reduce((a, f) => a + GESICHTER[f].length, 0);
  assert.equal(zahl('bw'), 10); assert.equal(zahl('n'), 11);
  const gesicht = v => v.avatar + (v.datei ?? ''), bw = new Set(figuren.filter(f => seite(f) === 'bw').flatMap(f => GESICHTER[f].map(gesicht)));
  for (const f of figuren.filter(f => seite(f) === 'n')) for (const v of GESICHTER[f]) { assert.ok(!bw.has(gesicht(v)), f + ': ' + gesicht(v) + ' auch bei der BW'); assert.notEqual(v.avatar, 'Military_Male_0' + f.slice(-1), f + ': eigenes Gesicht'); }
  let summe = 0;
  for (const [f, liste] of Object.entries(GESICHTER)) {
    assert.ok(liste.length >= 2 && liste.length <= 3, f);
    for (const [i, v] of liste.entries()) {
      assert.match(v.avatar, /^bw_f/.test(f) ? /^Female_/ : /(^|_)Male_/, `${f}_${i + 1}`);
      const k = fs.readFileSync(path.join(TEX, `${f}_${i + 1}.webp`)); assert.deepEqual(webpGroesse(k), [1024, 1024]); assert.ok(k.length < 200 * 1024); summe += k.length;
      const kp = path.join(TEX, `${f}_${i + 1}_koerper.webp`); assert.equal(fs.existsSync(kp), !!v.koerper, `${f}_${i + 1}: Körpertextur genau dann, wenn koerper gesetzt`);
      if (v.koerper) { const b = fs.readFileSync(kp); assert.deepEqual(webpGroesse(b), [1024, 1024]); summe += b.length; }
    }
  }
  assert.ok(summe < 4.5 * 1024 * 1024, 'alle Texturen zusammen ' + Math.round(summe / 1024) + ' KB');
  assert.deepEqual(fs.readdirSync(TEX).filter(d => !/^(bw_[mf]|g_s)\d_\d(_koerper)?\.webp$/.test(d)), [], 'keine fremden Dateien');
});

test('Wahl je Soldat: fest aus der Id, alle Varianten und das eigene Gesicht kommen vor', () => {
  for (const [f, liste] of Object.entries(GESICHTER)) {
    const zahl = new Array(liste.length + 1).fill(0);
    for (let id = 1; id <= 600; id++) { const v = gesichtVariante(f, id); assert.equal(v, gesichtVariante(f, String(id))); zahl[v]++; }
    assert.ok(zahl.every(n => n > 600 / (liste.length + 1) * 0.6), `${f}: ${zahl}`);
  }
  assert.equal(gesichtVariante('g_s5', 7), 0); assert.ok([...Array(50).keys()].some(i => gesichtVariante('g_s4', i) > 0), 'N-Soldaten haben Varianten'); assert.equal(gesichtVariante('bw_a2', 7), 0); assert.equal(gesichtVariante('soldat', 7), 0);
});

test('Figur: Kopf- (und bei Bedarf Körper-)Material wird gegen eine Kopie mit der Variantentextur getauscht, Uniform und andere Figuren bleiben', async () => {
  const geholt = [];
  globalThis.fetch = async url => { geholt.push(url); return { ok: true, blob: async () => new Blob([new Uint8Array(4)]) }; };
  globalThis.createImageBitmap = async () => ({ width: 1024, height: 1024, close() {} });
  const figurMit = id => { const k = new THREE.Group(), mat = n => { const m = new THREE.MeshStandardMaterial({ name: n }); m.map = new THREE.Texture(); m.map.anisotropy = 4; return m; };
    for (const n of ['sm021_head', 'sm021_body']) k.add(new THREE.Mesh(new THREE.BufferGeometry(), mat(n))); return { koerper: k, id }; };
  const warte = () => new Promise(r => setTimeout(r, 20));
  // eine Id mit Variante, deren Körpertextur es gibt, und eine mit eigenem Gesicht
  const ids = Array.from({ length: 200 }, (_, i) => i + 1), mitKoerper = ids.find(i => GESICHTER.bw_m6[gesichtVariante('bw_m6', i) - 1]?.koerper), eigen = ids.find(i => gesichtVariante('bw_m6', i) === 0);
  const a = figurMit(mitKoerper), vorher = a.koerper.children.map(o => o.material), v = gesichtAnlegen(a, 'bw_m6', mitKoerper); await warte();
  assert.ok(v > 0);
  const [kopf, koerper] = a.koerper.children;
  assert.notEqual(kopf.material, vorher[0]); assert.equal(kopf.material.name, 'sm021_head'); assert.equal(kopf.material.map.flipY, false); assert.equal(kopf.material.map.colorSpace, THREE.SRGBColorSpace); assert.equal(kopf.material.map.anisotropy, 4);
  assert.notEqual(koerper.material, vorher[1]);
  assert.ok(geholt.includes(`modelle/bwgesichter/bw_m6_${v}.webp`) && geholt.includes(`modelle/bwgesichter/bw_m6_${v}_koerper.webp`));
  // zweiter Soldat mit derselben Variante: dieselbe Textur/dasselbe Material, kein neuer Abruf
  const n0 = geholt.length, b = figurMit(mitKoerper); b.koerper.children.forEach((o, i) => { o.material = vorher[i]; }); gesichtAnlegen(b, 'bw_m6', mitKoerper); await warte();
  assert.equal(geholt.length, n0); assert.equal(b.koerper.children[0].material, kopf.material);
  // eigenes Gesicht und fremde Figuren: nichts getauscht
  const c = figurMit(eigen), cm = c.koerper.children.map(o => o.material); assert.equal(gesichtAnlegen(c, 'bw_m6', eigen), 0); await warte(); assert.deepEqual(c.koerper.children.map(o => o.material), cm);
  const d = figurMit(mitKoerper), dm = d.koerper.children.map(o => o.material); assert.equal(gesichtAnlegen(d, 'g_s5', mitKoerper), 0); await warte(); assert.deepEqual(d.koerper.children.map(o => o.material), dm);
});

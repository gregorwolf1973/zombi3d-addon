// 0.26.0: wählbare Ego-Arme (gemeinsam/egoarme.mjs, tools/egoarme_wahl_bauen.mjs): Einstellung in der Verwaltung, gleiches Skelett wie die bisherigen Arme, kleine Dateien, Namensnennung.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import * as THREE from '../client/lib/three.module.js';
import { EGO_ARME, EGO_ARME_VORGABE, egoArmeEintrag } from '../gemeinsam/egoarme.mjs';
import { bereinige, grundwerte, laufzeit, beschreibung, GRUPPEN } from '../server/einstellungen.mjs';
import { pruefeEgolage } from '../gemeinsam/handdaten.mjs';

const lies = datei => {
  const b = fs.readFileSync(new URL('../client/modelle/' + datei, import.meta.url)), n = b.readUInt32LE(12), json = JSON.parse(b.subarray(20, 20 + n).toString());
  return { b, json, bin: b.subarray(20 + n + 8) };
};
// Weltlage aller Knoten
function knochen({ json }) {
  const orte = new Map();
  const gehe = (i, eltern) => {
    const k = json.nodes[i], m = new THREE.Matrix4().compose(new THREE.Vector3(...(k.translation ?? [0, 0, 0])), new THREE.Quaternion(...(k.rotation ?? [0, 0, 0, 1])), new THREE.Vector3(...(k.scale ?? [1, 1, 1])));
    if (k.matrix) m.fromArray(k.matrix);
    m.premultiply(eltern); if (k.name) orte.set(k.name, m);
    for (const c of k.children ?? []) gehe(c, m);
  };
  for (const i of json.scenes[0].nodes) gehe(i, new THREE.Matrix4());
  return orte;
}
const NAMEN = ['R', 'L'].flatMap(S => ['clavicle', 'upper_arm', 'forearm', 'hand'].map(n => n + S).concat(`forearm${S}_end`, `hand${S}control`,
  ['thumb', 'f_index', 'f_middle', 'f_ring', 'f_pinky'].flatMap(f => [`${f}01${S}`, `${f}02${S}`, `${f}03${S}`, `${f}03${S}_end`])));

test('Ego-Arme: Auswahl in der Verwaltung, Vorgabe bisherige, Unsinn und alte Dateien → Vorgabe, Laufzeitform', () => {
  assert.deepEqual(EGO_ARME.map(a => a.id), ['standard', 'arm3', 'arm5', 'arm6']); assert.equal(EGO_ARME_VORGABE, 'standard');
  assert.equal(egoArmeEintrag('gibtsnicht').datei, 'egoarme.glb');
  const f = GRUPPEN.find(g => g.id === 'egoansicht').felder.find(f => f.k === 'arme');
  assert.ok(f.wahl); assert.deepEqual(f.optionen.map(o => o.id), EGO_ARME.map(a => a.id)); assert.ok(beschreibung().gruppen.some(g => g.id === 'egoansicht'));
  assert.equal(grundwerte().egoansicht.arme, 'standard');
  const alt = grundwerte(); delete alt.egoansicht; assert.equal(bereinige(alt).egoansicht.arme, 'standard');
  assert.equal(bereinige({ egoansicht: { arme: '../x' } }).egoansicht.arme, 'standard');
  const w = bereinige({ egoansicht: { arme: 'arm5' } }); assert.equal(laufzeit(w).egoansicht.arme, 'arm5');
  assert.equal(bereinige({ egoansicht: { arme: 7 } }, w).egoansicht.arme, 'arm5', 'Ungültiges lässt den bisherigen Wert');
});

test('Ego-Arme: jedes Modell hat das Skelett der bisherigen Arme, Hände und Glieder in derselben Richtung', () => {
  const vor = knochen(lies('egoarme.glb')), ort = (o, n) => new THREE.Vector3().setFromMatrixPosition(o.get(n));
  for (const a of EGO_ARME) {
    const k = knochen(lies(a.datei));
    for (const n of NAMEN) assert.ok(k.has(n), `${a.id}: Knochen ${n}`);
    if (a.id === 'standard') continue;
    for (const S of ['R', 'L']) {
      assert.ok(ort(k, `forearm${S}_end`).distanceTo(ort(vor, `forearm${S}_end`)) < 0.002, `${a.id} ${S}: Handgelenk am selben Ort`);
      const glieder = [[`forearm${S}`, `forearm${S}_end`], [`hand${S}`, `f_middle01${S}`], [`f_middle01${S}`, `f_middle02${S}`], [`f_index02${S}`, `f_index03${S}`], [`thumb01${S}`, `thumb02${S}`], [`f_pinky03${S}`, `f_pinky03${S}_end`]];
      for (const [von, bis] of glieder) {
        const r = o => ort(o, bis).sub(ort(o, von)), w = r(k).angleTo(r(vor)) * 180 / Math.PI, grenze = von === `hand${S}` ? 6 : 1;
        assert.ok(w < grenze, `${a.id} ${von}→${bis}: Richtung wie bisher (${w.toFixed(1)}°)`);
        const verh = r(k).length() / r(vor).length(); assert.ok(verh > 0.55 && verh < 1.7, `${a.id} ${von}→${bis}: Länge plausibel (${verh.toFixed(2)})`);
      }
      const y = new THREE.Vector3().setFromMatrixColumn(k.get(`forearm${S}`), 1).normalize();
      assert.ok(y.angleTo(ort(k, `forearm${S}_end`).sub(ort(k, `forearm${S}`))) < 0.01, `${a.id} ${S}: Unterarm längs +y (Streckung)`);
    }
  }
});

test('Ego-Arme: Dateien klein, Texturen höchstens 1024 px (WebP), Handflächentiefe und Urheber hinterlegt, in den Credits', () => {
  const credits = fs.readFileSync(new URL('../CREDITS.md', import.meta.url), 'utf8');
  for (const a of EGO_ARME.slice(1)) {
    const d = lies(a.datei), { json } = d;
    assert.ok(d.b.length < 450e3, `${a.id}: ${d.b.length} Bytes`);
    assert.ok(json.images.length >= 2);
    for (const bild of json.images) {
      assert.equal(bild.mimeType, 'image/webp');
      const v = json.bufferViews[bild.bufferView], t = d.bin.subarray(v.byteOffset ?? 0, (v.byteOffset ?? 0) + v.byteLength);
      assert.equal(t.toString('latin1', 12, 16), 'VP8 ', a.id + ': verlustbehaftetes WebP');
      assert.ok((t.readUInt16LE(26) & 0x3fff) <= 1024 && (t.readUInt16LE(28) & 0x3fff) <= 1024, a.id + ': Kante ≤ 1024');
    }
    for (const m of json.materials) assert.ok(m.pbrMetallicRoughness.baseColorTexture, a.id + ': Farbtextur');
    const z = json.scenes[0].extras.zombi3d; assert.ok(z.tiefe >= 0.008 && z.tiefe <= 0.04); assert.match(z.quelle, /CC BY 4\.0/);
    const seite = z.quelle.match(/https:\S+/)[0]; assert.ok(credits.includes(seite), a.id + ': Link in CREDITS.md');
    for (const wort of [seite.includes('e80b') ? 'Tactical_Beard' : 'DJMaesen', a.datei.replace('.glb', '')]) assert.ok(credits.includes(wort), `${a.id}: ${wort} in CREDITS.md`);
  }
});

test('egolage.json: eigene Haltung je Armmodell (arm6 Pistole) bleibt beim Prüfen erhalten, Unsinn abgewiesen', () => {
  const d = JSON.parse(fs.readFileSync(new URL('../client/daten/egolage.json', import.meta.url), 'utf8')), p = pruefeEgolage(d), kopie = () => JSON.parse(JSON.stringify(d));
  assert.deepEqual(p.modelle, d.modelle); assert.ok(p.modelle.arm6.pistole.finger.daumen === 1 && p.modelle.arm6.pistole.arme.L);
  assert.ok(d.hinweis.length <= 1200 && p.hinweis === d.hinweis);
  const a = kopie(); a.modelle.arm9 = {}; assert.throws(() => pruefeEgolage(a), /Armmodell/);
  const b = kopie(); b.modelle.arm6.laser = {}; assert.throws(() => pruefeEgolage(b), /Waffe/);
  const c = kopie(); c.modelle.arm6.pistole.finger.zeige = 3; assert.throws(() => pruefeEgolage(c));
});

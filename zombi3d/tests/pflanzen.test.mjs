// Pflanzen (0.11.1; große Büsche sind seit 0.33.0 Hindernisse, tests/runde5_baeume.test.mjs): Modelle vorhanden, Plätze nicht in Häusern und nicht auf Autos, Mengen im Rahmen.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { ladeWelt } from '../server/welt.mjs';
import { Hindernisse } from '../gemeinsam/hindernisse.mjs';
import { mitMassen } from '../gemeinsam/fahrzeuge.mjs';
import { regelnAn, NIEDRIG, REGELN } from '../../tools/pflanzen_regeln.mjs';
import { grasAusduennen, pruefer, behalten, GRAS_ARTEN, GRAS_STAND } from '../../tools/pflanzen_gras.mjs';
const hier = path.dirname(fileURLToPath(import.meta.url)), WELT = path.join(hier, '../client/welt'), MOD = path.join(hier, '../client/modelle/pflanzen');

test('Pflanzen: Modelle vorhanden, Plätze frei, Mengen im Rahmen', () => {
  const d = JSON.parse(fs.readFileSync(path.join(WELT, 'pflanzen.json')));
  for (const a of [...d.arten, 'CommonTree_1', 'Pine_1']) assert.ok(fs.existsSync(path.join(MOD, a + '.glb')), a + '.glb');
  assert.ok(d.p.length > 20000 && d.p.length < 180000, 'Anzahl ' + d.p.length);   // 1,5-km-Karte (500 m: 2000–20000)
  const w = ladeWelt(WELT), autos = new Hindernisse(mitMassen(w.autos)); let unterAutos = 0;
  for (const [x, z, art] of d.p) {
    assert.ok(art >= 0 && art < d.arten.length);
    assert.equal(w.innen.hausAn(x, z), -1, `Pflanze in Haus bei ${x},${z}`);
    // 24.12. unter später dazugestellten Autos darf etwas Gras oder Niedriges stehen (28 Stück), nie ein Busch oder Baum
    if (autos.trifft(x, z, 0.1)) { assert.match(d.arten[art], /^(Grass|Plant|Fern|Flower|Clover)/, `Pflanze auf Fahrzeug bei ${x},${z}`); unterAutos++; }
  }
  assert.ok(unterAutos <= 40, `${unterAutos} Pflanzen unter Fahrzeugen`);
});

// Höhe eines Modells in m (Skala 1) aus dem glTF-Kopf: Eckwerte der Positionen durch die Knoten gerechnet
function modellHoehe(datei) {
  const b = fs.readFileSync(datei), j = JSON.parse(b.subarray(20, 20 + b.readUInt32LE(12)).toString());
  const max = { 5120: 127, 5121: 255, 5122: 32767, 5123: 65535 };
  let u = Infinity, o = -Infinity;
  const lauf = (i, sy, ty) => {
    const n = j.nodes[i]; assert.ok(!n.matrix && (!n.rotation || n.rotation.every((v, k) => Math.abs(v - (k === 3)) < 1e-6)), 'nur Verschiebung und Maßstab erwartet');
    const s = sy * (n.scale?.[1] ?? 1), t = ty + sy * (n.translation?.[1] ?? 0);
    for (const p of j.meshes[n.mesh]?.primitives ?? []) { const a = j.accessors[p.attributes.POSITION], f = a.normalized ? 1 / max[a.componentType] : 1; u = Math.min(u, t + s * a.min[1] * f); o = Math.max(o, t + s * a.max[1] * f); }
    for (const k of n.children ?? []) lauf(k, s, t);
  };
  for (const i of j.scenes[j.scene ?? 0].nodes) lauf(i, 1, 0);
  return o - u;
}

test('Pflanzen E11: Blumen 30–60 cm, große Blattpflanze 40–70 cm und nur ein Drittel so viele, Steine auf 10 %', () => {
  const d = JSON.parse(fs.readFileSync(path.join(WELT, 'pflanzen.json'))); assert.equal(d.regeln, REGELN);
  const von = name => d.p.filter(p => d.arten[p[2]] === name);
  for (const [name, r] of Object.entries(NIEDRIG)) {
    const h = modellHoehe(path.join(MOD, name + '.glb')); assert.ok(Math.abs(h - r.modell) < 0.02, `${name}: Modellhöhe ${h}`);
    for (const p of von(name)) assert.ok(p[3] * h >= r.von - 0.003 && p[3] * h <= r.bis + 0.003, `${name}: ${(p[3] * h).toFixed(2)} m`);
  }
  // Mengen vorher: Flower_3 72, Flower_4 111, Plant_1_Big 99, Steine 64
  // (1,5-km-Karte: die Mengen wachsen mit der Fläche – 500 m: 24, 37, 33, 64)
  [['Flower_3_Group', 150, 600], ['Flower_4_Group', 200, 700], ['Plant_1_Big', 200, 650], ['Rock_Medium_1', 500, 1600]].forEach(([n, a, b]) => assert.ok(von(n).length > a && von(n).length < b, `${n}: ${von(n).length}`));
  const stein = modellHoehe(path.join(MOD, 'Rock_Medium_1.glb'));
  for (const p of von('Rock_Medium_1')) assert.ok(p[3] >= 0.049 && p[3] <= 0.121 && p[3] * stein < 0.3, 'Stein ' + p[3]);
  assert.ok(d.p.filter(p => !GRAS_ARTEN.has(d.arten[p[2]])).length > 8000 && d.p.filter(p => !GRAS_ARTEN.has(d.arten[p[2]])).length < 20000, 'alle anderen (außer Gras, siehe unten)');
});

test('Pflanzen E11: die Regeln verschieben nichts und lassen andere Arten unverändert', () => {
  const arten = ['Bush_Common', 'Flower_3_Group', 'Rock_Medium_1'], p = [[1, 2, 0, 1, 9], [3, 4, 1, 0.8, 8], [5, 6, 1, 1.4, 7], [7, 8, 1, 1, 6], [9, 10, 1, 1.4, 5], [11, 12, 2, 1, 4]];
  const n = regelnAn(arten, p);
  assert.deepEqual(n.map(e => [e[0], e[1], e[4]]), [[1, 2, 9], [3, 4, 8], [9, 10, 5], [11, 12, 4]]); assert.equal(n[0], p[0]); assert.equal(n[3][3], 0.1);
});

test('Gras seltener: rund 60 % weniger, dicht nur unter Bäumen und auf großen Wiesen, ein zweiter Lauf ändert nichts', () => {
  const d = JSON.parse(fs.readFileSync(path.join(WELT, 'pflanzen.json'))); assert.equal(d.gras, GRAS_STAND);
  const dicht = pruefer(WELT), gras = d.p.filter(p => GRAS_ARTEN.has(d.arten[p[2]])), inDicht = gras.filter(([x, z]) => dicht(x, z)).length;
  assert.ok(gras.length > 20000 && gras.length < 80000, `Gras ${gras.length} (500 m: rund 2800)`);
  assert.ok(inDicht > gras.length * 0.8, `${inDicht} von ${gras.length} Büscheln stehen an dichten Stellen`);
  // 24.12. spätere Kartenänderungen (Rohbau, Wege) machten einzelne dichte Stellen dünn: bis 3 % dürfen abweichen. Kein deepEqual über 60.000 Einträge: der Textvergleich belegte 13 GB
  const n = grasAusduennen(d.arten, d.p, dicht).length; assert.ok(n > d.p.length * 0.97, `wiederholt anwenden dünnt kaum weiter aus: ${n} von ${d.p.length}`);
});

test('Gras-Filter: nur Gras, fester Zufall je Ort, an dichten Stellen 90 %, sonst 10 %', () => {
  const arten = ['Grass_Common_Short', 'Flower_3_Group', 'Rock_Medium_1', 'Grass_Wispy_Short'], p = [];
  for (let i = 0; i < 4000; i++) p.push([i / 10, (i % 97) / 10, i % 4, 1, 0]);
  for (const [istDicht, soll] of [[true, 0.9], [false, 0.1]]) {
    const n = grasAusduennen(arten, p, () => istDicht);
    assert.equal(n.filter(e => e[2] === 1 || e[2] === 2).length, 2000, 'andere Pflanzen bleiben alle');
    const q = n.filter(e => e[2] === 0 || e[2] === 3).length / 2000; assert.ok(Math.abs(q - soll) < 0.03, `Anteil ${q} statt ${soll}`);
  }
  assert.equal(behalten(1.2, 3.4, false), behalten(1.2, 3.4, false));
});

// Kertsch: russische Wagen (gemeinsam/krimautos.mjs) – nur dort, Anteile, das Auto auf Böcken fährt nie und steht nie auf der Fahrbahn, alle Dateien und Tabellen vorhanden
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { ladeWelt } from '../server/welt.mjs';
import { gemischt } from '../server/verkehr.mjs';
import { FAHRZEUGE, FAHRKLASSE, FAHRNAME, WEICH } from '../gemeinsam/fahrzeuge.mjs';
import { KRIM_ARTEN, ERSETZBAR, amRand, mitKrimAutos } from '../gemeinsam/krimautos.mjs';
import { SCHEIBEN } from '../gemeinsam/scheiben.mjs';
import { KZ_LAGE } from '../gemeinsam/kennzeichen.mjs';
import { LAMPEN_LAGE } from '../gemeinsam/fahrlicht.mjs';
import { LEVEL_KATALOG } from '../gemeinsam/levelkatalog.mjs';

const client = path.join(path.dirname(fileURLToPath(import.meta.url)), '..', 'client');
const J = (w, n) => JSON.parse(fs.readFileSync(path.join(client, w, n), 'utf8'));
const welten = Object.fromEntries(LEVEL_KATALOG.map(l => [l.id, ladeWelt(path.join(client, l.welt))]));
const zahl = autos => autos.reduce((z, a) => (z[a.art] = (z[a.art] ?? 0) + 1, z), {});

test('russische Wagen nur in Kertsch', () => {
  for (const id of ['geretsried', 'koenigsdorf']) assert.ok(!welten[id].autos.some(a => KRIM_ARTEN.has(a.art)), id);
  assert.ok(welten.kertsch.autos.some(a => a.art === 'lada'));
});
test('Anteile: rund 40 % Lada, 18 % Buchanka, 4 % Wolga, höchstens 2 % auf Böcken; Plätze bleiben', () => {
  const roh = J('welt_kertsch', 'behaelter.json').autos, z = zahl(welten.kertsch.autos), n = roh.filter(a => ERSETZBAR.has(a.art)).length;
  console.log('Kertsch', welten.kertsch.autos.length, 'Autos, davon zivil', n, JSON.stringify(z));
  assert.ok(Math.abs(z.lada / n - 0.4) < 0.02, 'lada'); assert.ok(Math.abs(z.buchanka / n - 0.18) < 0.02, 'buchanka');
  assert.ok(Math.abs(z.wolga / n - 0.04) < 0.01, 'wolga'); assert.ok(z.wolgabock >= 1 && z.wolgabock / n <= 0.02, 'wolgabock');
  const neu = mitKrimAutos(structuredClone(roh), J('welt_kertsch', 'strassen.json').strassen);
  assert.equal(neu.length, roh.length); neu.forEach((a, i) => { assert.equal(a.x, roh[i].x); assert.equal(a.z, roh[i].z); assert.equal(a.w, roh[i].w); });
  assert.deepEqual(neu.map(a => a.art), mitKrimAutos(structuredClone(roh), J('welt_kertsch', 'strassen.json').strassen).map(a => a.art), 'fest aus dem Ort');
  // Wolga und Buchanka stehen nur, wo vorher ein etwa gleich langer Wagen stand
  neu.forEach((a, i) => { if (a.art === 'buchanka' || a.art === 'wolga' || a.art === 'wolgabock') assert.ok(FAHRZEUGE[a.art].l <= FAHRZEUGE[roh[i].art].l + 0.11, `${a.art} statt ${roh[i].art}`); });
});
test('das Auto auf Böcken fährt nie und steht nie auf der Fahrbahn', () => {
  assert.equal(FAHRKLASSE.wolgabock, undefined);
  const strassen = J('welt_kertsch', 'strassen.json').strassen;
  for (const a of welten.kertsch.autos.filter(a => a.art === 'wolgabock')) assert.ok(amRand(strassen, a, 'wolgabock'), `bei ${a.x.toFixed(1)} ${a.z.toFixed(1)}`);
  const reihe = gemischt(welten.kertsch.autos.filter(a => FAHRZEUGE[a.art].zivil).map((a, k) => ({ art: a.art, k }))), vorn = zahl(reihe.slice(0, 60));
  assert.ok(!reihe.some(f => f.art === 'wolgabock'));
  assert.ok(vorn.lada >= 30 && vorn.buchanka >= 15 && vorn.wolga >= 3 && vorn.wolga <= 8, JSON.stringify(vorn));
  assert.deepEqual(Object.keys(vorn).sort(), ['buchanka', 'lada', 'wolga']);
});
test('Modelle (mit Fernstufe) in den Größengrenzen, Tabellen vollständig', () => {
  for (const a of KRIM_ARTEN) {
    for (const [datei, max] of [[a + '.glb', 900], [a + '_lod.glb', 120]]) assert.ok(fs.statSync(path.join(client, 'modelle', 'fahrzeuge', datei)).size <= max * 1024, datei);
    for (const t of [FAHRZEUGE, FAHRNAME, WEICH, SCHEIBEN, KZ_LAGE, LAMPEN_LAGE]) assert.ok(t[a], a);
    const F = FAHRZEUGE[a]; for (const [y, z] of [KZ_LAGE[a].h, KZ_LAGE[a].v]) assert.ok(y > 0.35 && y < 0.95 && Math.abs(z - F.l / 2) < 0.12, a + ' Schild ' + z);
  }
});

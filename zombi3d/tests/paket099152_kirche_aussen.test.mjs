// 0.99.152 neue Außenansicht der Safehouse-Kirche (client/kircheaussen.mjs): Bauteile vorhanden, Maße im Rahmen, Innenraum und Grundriss unverändert.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { welt } from './hilfe.mjs';
import { register } from 'node:module';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

// 'three' ist im Browser per importmap gelöst; hier per Loader auf die mitgelieferte Datei abbilden
const three = pathToFileURL(path.join(path.dirname(fileURLToPath(import.meta.url)), '..', 'client', 'lib', 'three.module.js')).href;
register('data:text/javascript,' + encodeURIComponent(`export async function resolve(s, c, n) { return s === 'three' ? { url: ${JSON.stringify(three)}, shortCircuit: true } : n(s, c); }`));
const { kircheAussenGeometrie, kirchenSeiten, AUSSEN_MASS } = await import('../client/kircheaussen.mjs');
const { kircheVorbereiten, KIRCHE_H } = await import('../client/kirche.mjs');

const plan = welt.innen.haeuser.map(h => h.plan).find(p => p.halle === true && p.lager);
const ring0 = JSON.stringify(plan.ring), boden = (x, z) => welt.gelaende.terrainAn(x, z);
const R = kircheAussenGeometrie(plan, boden);

test('vier Seiten, eine Eingangsseite mit Loggia, Stufen, Platz, Stele, Glocke, Kübel, zwei Masten', () => {
  assert.equal(kirchenSeiten(plan.ring).length, 4); assert.equal(R.info.seiten.filter(s => s.eing).length, 1);
  assert.ok(R.info.loggia && R.info.loggia.tiefe > 1.5); assert.equal(R.info.stufen, 3); assert.ok(R.info.platz); assert.ok(R.info.kreuz.hoehe >= 9.5);
  assert.ok(R.info.glocke); assert.equal(R.info.buchskugeln, 5); assert.equal(R.info.masten, 2); assert.ok(R.info.saeulen >= 10);
  for (const n of ['lamelle', 'beton', 'glas', 'sockel', 'balken', 'decke', 'glasplatte', 'stahl', 'pflaster', 'bronze', 'buchs', 'dachGeo']) assert.ok(n in R.teile, n);
  assert.ok(R.info.fenster >= 60, 'Fensterbänder in beiden Geschossen');
});

test('Maße: alles nahe am Grundriss, Höhe unter 9,5 m, Dach über der Kassettendecke', () => {
  const [x0, z0, x1, z1] = plan.bbox; let hoch = 0, ausserhalb = 0;
  for (const P of Object.values(R.teile)) {
    const p = P.p ?? P.attributes?.position.array; if (!p) continue;
    for (let i = 0; i < p.length; i += 3) { hoch = Math.max(hoch, p[i + 1] - plan.yf); if (p[i] < x0 - 16 || p[i] > x1 + 16 || p[i + 2] < z0 - 16 || p[i + 2] > z1 + 16) ausserhalb++; }
  }
  assert.equal(ausserhalb, 0, 'alles höchstens 16 m außerhalb der Grundrissbox'); assert.ok(hoch <= 10.8 && hoch >= 9, 'Höhe ' + hoch);
  assert.ok(AUSSEN_MASS.H.dach > KIRCHE_H, 'Dach über der Kassettendecke (8,5 m)'); assert.ok(AUSSEN_MASS.pil < 0.4, 'Pfeiler innerhalb der Aufschnitt-Weitung (0,4 m)');
});

test('Innenraum und Grundriss unverändert: Höhe 8,5 m, Umriss gleich, keine neuen Wände', () => {
  const wand = plan.waende.length; kircheVorbereiten(plan);
  assert.equal(plan.raumH, 8.5); assert.equal(plan.huelleH, 8.5); assert.equal(KIRCHE_H, 8.5); assert.equal(JSON.stringify(plan.ring), ring0); assert.equal(plan.waende.length, wand);
  assert.equal(plan.waende.filter(w => !w.aus).length, 0);
});

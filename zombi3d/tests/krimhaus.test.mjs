// LVL3 Kertsch: Aussehen der Häuser (gemeinsam/krimhaus.mjs), Straßenrand (krim.json, gemeinsam/krimstrasse.mjs) und Plakate
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { krimStil, krimBalkon, blockWert, MUSTERFARBEN } from '../gemeinsam/krimhaus.mjs';
import { krimHindernisse, MAST, ROHR, HALTE } from '../gemeinsam/krimstrasse.mjs';
import { imQuadrat } from '../gemeinsam/krimmass.mjs';
import { ladeWelt } from '../server/welt.mjs';
import { laternenOrte } from '../gemeinsam/laternen.mjs';
import { hash01 } from '../gemeinsam/front.mjs';

const ordner = path.join(path.dirname(fileURLToPath(import.meta.url)), '..', 'client', 'welt_kertsch'), J = n => JSON.parse(fs.readFileSync(path.join(ordner, n), 'utf8'));
const K = J('krim.json'), sj = J('strassen.json'), info = J('haeuser_info.json').haeuser, welt = ladeWelt(ordner);

test('Hausstil: fest je Farbe, gemischt über viele Häuser', () => {
  assert.deepEqual(krimStil(226, 168, 158), krimStil(226, 168, 158));
  const alle = []; for (let r = 150; r < 240; r += 3) for (let g = 150; g < 240; g += 5) alle.push(krimStil(r, g, 160)); const anteil = f => alle.filter(f).length / alle.length;
  assert.ok(anteil(s => s.alter === 0) > 0.6 && anteil(s => s.alter === 0) < 0.85); assert.ok(anteil(s => s.mauer) > 0.2 && anteil(s => s.mauer) < 0.5); assert.ok(alle.every(s => s.zeichen >= 0 && s.zeichen < 16));
  for (let i = 0; i < 40; i++) assert.equal(krimStil(200, 180 - i, 150, true).mauer, 0);
});
test('Hochhäuser: Art und Farbmuster; Kirche glatt, Schulen nie Ziegelbau', () => {
  const z = h => ({ h, z: k => hash01(h.nr, k, 5) }), werte = Array.from({ length: 60 }, (_, nr) => blockWert(z({ nr, id: 'KRT_' + nr, etagen: 5 })));
  assert.deepEqual([...new Set(werte.map(w => w % 10))].sort(), [4, 5]); assert.ok(werte.every(w => Math.floor(w / 10) < MUSTERFARBEN.length * 4)); assert.ok(new Set(werte).size > 15);
  assert.equal(blockWert(z({ nr: 1, id: 'KRT_105939292', etagen: 3 })), 0); for (let nr = 0; nr < 20; nr++) assert.equal(blockWert(z({ nr, id: 'x', etagen: 3, fn: '31001_1098' })) % 10, 4);
});
test('Balkone: jeder anders', () => { const b = Array.from({ length: 40 }, (_, i) => JSON.stringify(krimBalkon(7, i))); assert.ok(new Set(b).size > 36); assert.equal(b[3], JSON.stringify(krimBalkon(7, 3))); });
test('Kirche, Schulen und Hotel haben die richtige Hausart', () => { for (const id of ['KRT_105939292', 'KRT_107107291', 'KRT_582318528', 'KRT_110899600', 'KRT_121758726']) assert.equal(info.find(h => h.id === id)?.fn, '31001_1098', id); });
test('Straßenrand: Masten tragen alle Leitungen, nichts steht in Häusern oder auf der Fahrbahn', () => {
  const mast = new Set(laternenOrte({ strassen: sj, ringe: J('haeuser_grund.json'), autos: welt.autos, baeume: J('baeume.json').baeume ?? J('baeume.json'), halb: J('meta.json') }).map(l => l.x + '/' + l.z)); assert.ok(K.draht.length > 400 && K.rohre.length > 200 && K.halte.length >= 6);
  for (const [x0, z0, x1, z1, n] of K.draht) { assert.ok(mast.has(x0 + '/' + z0) && mast.has(x1 + '/' + z1), `${x0} ${z0} → ${x1} ${z1}`); assert.ok(Math.hypot(x1 - x0, z1 - z0) < 75 && n >= 2 && n <= 4); }
  for (const [x, z, h] of K.stuetzen) { assert.ok(!welt.kollision.imHaus?.(x, z), `Stütze im Haus ${x} ${z}`); assert.ok(h > 0.5 && h <= ROHR.hoch + 0.01); }
  assert.equal(krimHindernisse(K).length, K.halte.length * 3); assert.ok(MAST.hoch > ROHR.hoch && HALTE.h > 2.2);
  for (const [x, z, w] of K.halte) assert.ok(!welt.kollision.blockiert(x + Math.sin(w) * 1.6, z + Math.cos(w) * 1.6, 0.3), `Haltestelle ${x} ${z} ist zu`);
});
test('Spielplätze, Sportfelder, Müll und Schilf liegen im Gelände', () => {
  assert.ok(K.spiel.length > 60 && K.sport.length >= 5); for (const [x, z, , art] of K.spiel) { assert.ok(art >= 0 && art <= 5); assert.ok(!welt.kollision.imHaus?.(x, z)); }
  assert.ok(K.muell.every(q => q[2] >= 0 && q[2] <= 7) && K.muell.length < 4000 && K.schilf.length > 2000);
});
test('Gleise enden an der Karte', () => {
  assert.deepEqual(imQuadrat([-20, 0, 20, 0], 10), [[-10, 0, 10, 0]]); assert.deepEqual(imQuadrat([-20, 0, 0, 0, 0, 5], 10), [[-10, 0, 0, 0, 0, 5]]); assert.deepEqual(imQuadrat([0, 0, 0, 20, 5, 20, 5, 0], 10), [[0, 0, 0, 10], [5, 10, 5, 0]]); assert.deepEqual(imQuadrat([20, 0, 20, 5], 10), []);
  for (const s of sj.strassen.filter(q => q.t === 'rail')) for (const l of imQuadrat(s.p, 746)) for (let i = 0; i < l.length; i += 2) assert.ok(Number.isFinite(welt.gelaende.terrainAn(l[i], l[i + 1])));
});
test('Russische Plakatbilder gehören zu einem Motiv, die Pflanzen passen in die Steppe', () => {
  const quelle = fs.readFileSync(path.join(ordner, '..', 'werbung.mjs'), 'utf8'), bilder = fs.readdirSync(path.join(ordner, '..', 'aushang')).filter(n => n.startsWith('ru_')); assert.ok(bilder.length >= 24);
  for (const b of bilder) assert.match(quelle, new RegExp(`\\b${b.slice(3, -4)}\\b`), b);
  const pf = J('pflanzen.json'), fremd = ['Plant_1_Big', 'Plant_7', 'Fern_1'].map(n => pf.arten.indexOf(n)); assert.equal(pf.p.filter(p => fremd.includes(p[2])).length, 0);
});

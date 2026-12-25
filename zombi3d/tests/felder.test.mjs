// 24.12. Felder um Kertsch (gemeinsam/felder.mjs): Lage, Tarnung, Schlamm, Gelände, freie Wege; Geretsried und Königsdorf bleiben unberührt
import test from 'node:test'; import assert from 'node:assert/strict'; import fs from 'node:fs';
import { felderBauen, FELD_LISTEN, FRUCHT, felderFreiraeumen } from '../gemeinsam/felder.mjs';
import { ladeWelt } from '../server/welt.mjs';
import { sichtweite } from '../server/gegner_ki.mjs';
import { LANDEBAHN } from '../gemeinsam/transportflug.mjs';
import { imPolygon } from '../gemeinsam/kollision.mjs';
const ord = w => new URL('../client/' + w + '/', import.meta.url), J = (w, n) => JSON.parse(fs.readFileSync(new URL(n, ord(w)), 'utf8'));
const meta = J('welt_kertsch', 'meta.json'), strassen = J('welt_kertsch', 'strassen.json').strassen, ringe = J('welt_kertsch', 'haeuser_grund.json'), autos = J('welt_kertsch', 'behaelter.json').autos, fe = felderBauen(meta, { strassen, ringe, autos });
const welt = ladeWelt(ord('welt_kertsch').pathname);

test('nur Kertsch hat Felder: Weizen, Raps, Acker und Schlammvulkane', () => {
  for (const w of ['welt', 'welt_koenigsdorf']) assert.equal(felderBauen(J(w, 'meta.json')), null);
  assert.deepEqual([...new Set(fe.felder.map(f => f.art))].sort(), ['acker', 'raps', 'vulkan', 'weizen']); assert.ok(fe.kegel.length >= 3 && fe.seen.length >= 1 && fe.loecher.length >= 3);
});
test('kein Feld überdeckt Häuser oder die Landebahn; Feldwege und geparkte Autos bleiben frei', () => {
  const L = LANDEBAHN.kertsch, w = L.winkel;
  for (const F of fe.felder) for (let i = 0; i <= 8; i++) for (let j = 0; j <= 8; j++) { const [x, z] = fe.welt(F, F.a * (i / 4 - 1), F.b * (j / 4 - 1)); assert.ok(!ringe.some(r => imPolygon(r, x, z)), `${F.art}: Haus bei ${x.toFixed(0)}/${z.toFixed(0)}`); const quer = Math.abs((z - L.z) * Math.cos(w) - (x - L.x) * Math.sin(w)); assert.ok(quer > 45, `${F.art}: ${quer.toFixed(0)} m neben der Bahn`); }
  for (const a of autos) assert.equal(fe.fruchtAn(a.x, a.z), null); let n = 0;
  for (const s of strassen) for (let i = 0; i + 1 < s.p.length; i += 2) if (fe.felder.some(F => F.dichte && fe.zelleAn(F, s.p[i], s.p[i + 1]) >= 0)) { n++; assert.equal(fe.fruchtAn(s.p[i], s.p[i + 1]), null); }
  assert.ok(n > 5);
});
test('wer im Weizen liegt, wird viel später gesehen; im Stehen und auf dem Acker nicht', () => {
  const W = fe.felder.find(f => f.art === 'weizen'), A = fe.felder.find(f => f.art === 'acker'), ctx = { einst: { truppen: {} }, boden: welt.boden, innen: welt.innen, felder: welt.felder, tageszeit: null }, p = { figur: 'bw_m5', anim: 'kriechen', hingelegt: true, ebene: 0 };
  assert.equal(welt.felder.fruchtAn(W.x, W.z), 'weizen'); const im = sichtweite({ ...p, x: W.x, z: W.z }, ctx), drauf = sichtweite({ ...p, x: A.x, z: A.z }, ctx); assert.ok(im < drauf * 0.45, `${im} zu ${drauf}`);
  assert.equal(fe.tarnung({ x: W.x, z: W.z }), FRUCHT.weizen.steht); assert.equal(fe.tarnung({ x: W.x, z: W.z, hingelegt: true, ebene: 1 }), 1);
});
test('Schlamm bremst im See und im Schlammloch, kaum auf dem Acker; Kegel ragen auf, Seen sind eben', () => {
  const k = welt.kollision, l = fe.loecher[0], s = fe.seen[0], g = welt.gelaende, K = fe.kegel[0]; assert.ok(k.schlamm(l.x, l.z) > 0.8 && k.schlamm(s.x, s.z) > 0.8 && k.schlamm(-300, 108) < 0.1);
  assert.ok(g.terrainAn(K.x, K.z) - Math.min(...[0, 1, 2, 3].map(i => g.terrainAn(K.x + Math.sin(i * 1.57) * (K.r + 1), K.z + Math.cos(i * 1.57) * (K.r + 1)))) > K.h * 0.6);
  const h = [0, 1, 2, 3].map(i => g.terrainAn(s.x + Math.sin(i * 1.57) * s.r * 0.7, s.z + Math.cos(i * 1.57) * s.r * 0.7)); assert.ok(Math.max(...h) - Math.min(...h) < 0.05);
});
test('Bäume und Büsche stehen nicht im Feld; Fahrzeuge walzen den Bestand nieder', () => {
  const b = J('welt_kertsch', 'baeume.json'), n = felderFreiraeumen(fe, b); assert.ok(n > 10); assert.ok(!b.some(p => fe.fruchtAn(p[0], p[1])));
  const W = fe.felder[0]; assert.ok(fe.walzen(W.x, W.z, 1.4)); assert.ok(!fe.walzen(W.x, W.z, 1.4)); assert.equal(W.platt[fe.zelleAn(W, W.x, W.z)], 255); assert.equal(FELD_LISTEN.kertsch.felder.length, fe.felder.length);
});

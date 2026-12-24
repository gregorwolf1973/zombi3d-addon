// 10.12. Panzerschützen: Rakete nur auf Gruppen ab 5 Gegnern (mit Schalter auch auf Häuser/Fenster/Stellungen), sonst Zweitwaffe; 3 Raketen je Schütze
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { raketeLohnt, raketenUebrig, feuern } from '../server/gegner_ki.mjs';
import { GEGNER_WAFFEN, RAKETE_ZIEL, RAKETEN_JE_SCHUETZE, ZWEITWAFFE } from '../gemeinsam/gegner.mjs';
import { grundwerte, laufzeit } from '../server/einstellungen.mjs';
import { SEITE } from '../gemeinsam/front.mjs';

const schuetze = () => ({ id: 1, soldat: 'g_s6', seite: SEITE.N, x: 0, z: 0, s: { rest: 0 } });
const ctxMit = (ziele, truppen = {}, innen = null) => {
  const raketen = [];
  return { raketen, einst: { truppen: { genau: 100, schaden: 100, ...truppen } }, spieler: new Map(ziele.map((p, i) => ['p' + i, p])), zeit: 0, rnd: () => 0.5, innen, schuesse: [],
    rakete: (z, ziel, wd) => raketen.push({ ziel, wd }) };
};

test('Werte: Gruppe ab 5 im Umkreis 6 m, 3 Raketen, Zweitwaffe AK bzw. G36, Wirkung im Freien kleiner als im Haus, Schalter aus', () => {
  assert.equal(RAKETE_ZIEL.gruppe, 5); assert.equal(RAKETEN_JE_SCHUETZE, 3);
  assert.equal(ZWEITWAFFE.rpg7.art, 'ak'); assert.equal(ZWEITWAFFE.panzerfaust.art, 'gewehr');
  assert.ok(ZWEITWAFFE.rpg7.nah < GEGNER_WAFFEN.ak.nah && !ZWEITWAFFE.rpg7.rakete);
  for (const k of ['rpg7', 'panzerfaust']) { const R = GEGNER_WAFFEN[k].rakete.rakete; assert.ok(R.radius < R.haus.radius && R.spieler < R.haus.spieler); }
  const w = grundwerte(); w.spielart.art = 'gefecht'; assert.equal(laufzeit(w).truppen.raketeDeckung, false);
});

test('Einzelner Soldat oder kleine Gruppe: keine Rakete; ab 5 Gegnern dicht beieinander schon', () => {
  const z = schuetze();
  const vier = [0, 1, 2, 3].map(i => ({ x: 40 + i, z: 0 }));
  assert.equal(raketeLohnt(z, vier[0], ctxMit(vier)), false);
  const fuenf = [...vier, { x: 42, z: 2 }];
  assert.equal(raketeLohnt(z, fuenf[0], ctxMit(fuenf)), true);
  const verstreut = [0, 1, 2, 3, 4].map(i => ({ x: 40 + i * 5, z: 0 }));
  assert.equal(raketeLohnt(z, verstreut[0], ctxMit(verstreut)), false);
  z.raketen = 0; assert.equal(raketenUebrig(z), false); assert.equal(raketeLohnt(z, fuenf[0], ctxMit(fuenf)), false);
});

test('Haus, Fenster, Stellung: nur mit Schalter raketeDeckung', () => {
  const z = schuetze(), innen = { hausAn: (x) => (x > 30 ? 7 : -1) };
  const imHaus = { x: 40, z: 0 }, oben = { x: 10, z: 0, ebene: 1 }, stellung = { x: 10, z: 0, s: { stg: {} } };
  for (const p of [imHaus, oben, stellung]) {
    assert.equal(raketeLohnt(z, p, ctxMit([p], {}, innen)), false);
    assert.equal(raketeLohnt(z, p, ctxMit([p], { raketeDeckung: true }, innen)), true);
  }
});

test('feuern: Gruppe bekommt die Rakete, Einzelner außerhalb der AK-Reichweite nichts', () => {
  const W = GEGNER_WAFFEN.rpg7;
  const fuenf = [0, 1, 2, 3, 4].map(i => ({ x: 60 + i * 0.5, z: 0 })), c1 = ctxMit(fuenf), z1 = schuetze();
  feuern(z1, fuenf[0], 60, W, c1, 0.1);
  assert.equal(c1.raketen.length, 1);
  // 12.12.: AK/G36 reichen 120 m (vorher kürzer) – auf 70 m schießt er mit der Zweitwaffe, auf 130 m gar nicht
  const einer = [{ x: 130, z: 0 }], c2 = ctxMit(einer), z2 = schuetze();
  for (let i = 0; i < 30; i++) assert.equal(feuern(z2, einer[0], 130, W, c2, 0.1), false);
  assert.equal(z2.s.waffeJetzt, ZWEITWAFFE.rpg7); assert.equal(c2.raketen.length, 0); assert.equal(c2.schuesse.length, 0);
  const nah = [{ x: 70, z: 0 }], c3 = { ...ctxMit(nah), kollision: { sichtfrei: () => true, barrikadeZwischen: () => false } }, z3 = schuetze();
  for (let i = 0; i < 30; i++) feuern(z3, nah[0], 70, W, c3, 0.1);
  assert.equal(c3.raketen.length, 0, 'keine Rakete auf einen Einzelnen'); assert.ok(c3.schuesse.length > 0, 'AK auf 70 m');
});

// 0.99.92 Kampf-Headset und Konvoi
import { HEADSET, traumaKnall } from '../client/knalltrauma.mjs';
import { hatFunkDing } from '../gemeinsam/sprache_regeln.mjs';
import { GEGENSTAENDE } from '../gemeinsam/gegenstaende.mjs';
import { KONVOI } from '../server/auftraege.mjs';
test('Kampf-Headset: Gegenstand, funkt, Ton unverändert (0.99.261); Konvoi im Schritttempo', () => {
  assert.equal(GEGENSTAENDE[HEADSET.id].typ, 'funk');
  const inv = ids => ({ zaehle: id => ids.filter(x => x === id).length });
  assert.ok(hatFunkDing(inv(['kampfheadset'])) && hatFunkDing(inv(['funkgeraet'])) && !hatFunkDing(inv(['helm'])));
  assert.ok(traumaKnall('einschlag', { knall: true }, 3), 'ohne Headset weiter Trauma (die Sperre sitzt in client/ton.mjs)');
  assert.ok(KONVOI.tempo <= 1.5 && KONVOI.tempo >= 1.2, 'Schrittgeschwindigkeit');
});

// 18.12. Gregor: „mit der RPG fliegen die Geschosse durch den Panzer, das Visier stimmt nicht“ – mit Mitte (bis 120 m) bzw. der nächsten Marke
// (200/300/400, ab 125 m die 200er) liegt die Bahn über der ganzen Entfernung höchstens gut 1 m über oder unter dem Haltepunkt (Panzer etwa 2,4 m hoch, Haltepunkt Mitte)
test('RPG-7: zwischen den Visiermarken bleibt die Bahn am Panzer', async () => {
  const { WAFFEN } = await import('../gemeinsam/waffen.mjs'), { abfall } = await import('../gemeinsam/ballistik.mjs'), v = WAFFEN.rpg7.rakete.tempo;
  for (let R = 40; R <= 325; R += 5) {
    const M = R < 125 ? 0 : Math.max(200, Math.round(R / 100) * 100), fehler = (M ? R * abfall(M, v) / M : 0) - abfall(R, v);
    assert.ok(Math.abs(fehler) <= 1.2, `${R} m mit Marke ${M}: ${fehler.toFixed(2)} m`);
  }
});

// 18.12. Panzerfaust 3 ebenso: nächste Marke 100/200/300/400 (bis 100 m die 100er), höchstens gut 1 m neben dem Haltepunkt
test('Panzerfaust 3: zwischen den Visiermarken bleibt die Bahn am Panzer', async () => {
  const { WAFFEN } = await import('../gemeinsam/waffen.mjs'), { abfall } = await import('../gemeinsam/ballistik.mjs'), v = WAFFEN.panzerfaust.rakete.tempo;
  for (let R = 40; R <= 325; R += 5) {
    const M = Math.max(100, Math.round(R / 100) * 100), fehler = R * abfall(M, v) / M - abfall(R, v);
    assert.ok(Math.abs(fehler) <= 1.3, `${R} m mit Marke ${M}: ${fehler.toFixed(2)} m`);
  }
});

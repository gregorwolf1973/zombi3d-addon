// 0.84.2 Waffen von selbst anlegen, Panzerfaust/RPG laden selbst nach
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { Inventar } from '../server/inventar.mjs';
import { neueWaffen } from '../gemeinsam/waffen.mjs';
import { autoWaffen, merken } from '../server/autowaffen.mjs';
import { abruesten } from '../server/ausruestung.mjs';
import { waffenSchritt, waffeWechseln } from '../server/waffen.mjs';

const neu = () => { const l = { inv: new Inventar(), w: neueWaffen(), unten: false }; l.w.plaetze[1] = null; autoWaffen(l); return l; };

test('Aufgehobene Waffe kommt sofort auf den freien Platz, stärkere ersetzt schwächere, Panzerfaust verdrängt keine Schusswaffe', () => {
  const l = neu(); l.w.munition.gewehr = 60; l.w.munition.rakete = 2;
  l.inv.hinzu('gewehr', 1, 5); assert.match(autoWaffen(l), /Platz 2/); assert.equal(l.w.plaetze[1].art, 'gewehr');
  l.inv.hinzu('ak', 1, 30); autoWaffen(l); assert.equal(l.w.plaetze[1].art, 'ak', 'stärker: ersetzt'); assert.equal(l.inv.zaehle('gewehr'), 1, 'alte ins Inventar');
  l.inv.hinzu('panzerfaust', 1, 1); autoWaffen(l); assert.equal(l.w.plaetze[1].art, 'ak', 'Panzerfaust verdrängt die AK nicht'); assert.equal(l.w.plaetze[0].art, 'panzerfaust', 'sondern die Pistole (0.84.3)');
  l.inv.hinzu('gewehr', 1, 5); autoWaffen(l); assert.equal(l.w.plaetze[1].art, 'ak', 'schwächere bleibt im Inventar');
});

test('Freier Platz füllt sich mit der stärksten Waffe mit Munition; von Hand Abgelegtes kommt nicht gleich zurück', () => {
  const l = neu(); l.w.munition.gewehr = 60; l.w.munition.rakete = 1;
  l.inv.hinzu('gewehr', 1, 5); l.inv.hinzu('ak', 1, 30); l.inv.hinzu('panzerfaust', 1, 1); l.w.invWaffen = { gewehr: 1, ak: 1, panzerfaust: 1 };
  autoWaffen(l); assert.equal(l.w.plaetze[1].art, 'ak');
  const r = abruesten(l, 1); assert.ok(r.ok); merken(l, 'ak');
  autoWaffen(l); assert.equal(l.w.plaetze[1].art, 'gewehr', 'nächste: Gewehr (AK von Hand abgelegt; die Panzerfaust gehört auf Platz 1)');
  l.w.munition.gewehr = 0; l.w.plaetze[1] = null; l.inv.hinzu('panzerfaust', 0); merken(l, 'panzerfaust');
  autoWaffen(l); assert.ok(['ak', 'gewehr'].includes(l.w.plaetze[1]?.art), 'Waffe mit Magazin vor leerer');
});

test('Panzerfaust lädt nach dem Schuss sofort selbst nach (0.99.25)', () => {
  const l = neu(); l.w.plaetze[1] = { art: 'panzerfaust', mag: 0 }; l.w.munition.rakete = 2; waffeWechseln(l, 2); l.w.feuerT = 1;
  const d = waffenSchritt(l, 0.05); assert.ok(d > 0, 'Nachladen beginnt sofort, auch in der Feuerpause');
  for (let i = 0; i < 80; i++) waffenSchritt(l, 0.05);
  assert.equal(l.w.plaetze[1].mag, 1); assert.equal(l.w.munition.rakete, 1);
  l.w.plaetze[1] = { art: 'ak', mag: 0 }; l.w.munition.gewehr = 30; assert.equal(waffenSchritt(l, 0.1), 0, 'Gewehre nicht von selbst');
});

test('0.84.3 Panzerfaust auf Platz 1 (statt der Pistole): MG3 und Panzerfaust zugleich', () => {
  const l = neu(); l.w.munition.gewehr = 100; l.w.munition.rakete = 1;
  l.inv.hinzu('mg3', 1, 50); autoWaffen(l); assert.equal(l.w.plaetze[1].art, 'mg3');
  l.inv.hinzu('panzerfaust', 1, 1); autoWaffen(l);
  assert.equal(l.w.plaetze[0].art, 'panzerfaust', 'Panzerfaust auf Platz 1'); assert.equal(l.w.plaetze[1].art, 'mg3', 'MG3 bleibt'); assert.equal(l.inv.zaehle('pistole'), 1, 'Pistole ins Inventar');
});

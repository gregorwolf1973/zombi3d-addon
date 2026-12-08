// 0.99.25 Panzerfaust/RPG: leer ohne Vorrat → nächste Waffe; Kolonnen schießen nicht durch eigene Fahrzeuge
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { Inventar } from '../server/inventar.mjs';
import { neueWaffen } from '../gemeinsam/waffen.mjs';
import { autoWaffen, werferLeer } from '../server/autowaffen.mjs';
import { waffeWechseln } from '../server/waffen.mjs';
import { KolonnenSystem } from '../server/kolonne.mjs';

const neu = () => { const l = { inv: new Inventar(), w: neueWaffen(), unten: false }; l.w.plaetze[1] = null; autoWaffen(l); return l; };

test('Werfer leer, kein Geschoss mehr: nach der Feuerpause auf die Waffe von Platz 2', () => {
  const l = neu(); l.w.plaetze[0] = { art: 'panzerfaust', mag: 0 }; l.w.plaetze[1] = { art: 'gewehr', mag: 5 }; waffeWechseln(l, 1); l.w.feuerT = 0.5;
  assert.equal(werferLeer(l), '', 'in der Feuerpause noch nicht');
  l.w.feuerT = 0; assert.match(werferLeer(l), /gezogen/); assert.equal(l.w.aktiv, 2);
});

test('Werfer leer, Platz 2 frei: Pistole aus dem Inventar, sonst Faust; mit Vorrat bleibt der Werfer', () => {
  const l = neu(); l.inv.hinzu('pistole', 1, 8); l.w.plaetze[0] = { art: 'rpg7', mag: 0 }; waffeWechseln(l, 1); l.w.feuerT = 0;
  l.w.munition.rakete = 1; assert.equal(werferLeer(l), '', 'Vorrat da: nachladen statt wechseln');
  l.w.munition.rakete = 0; assert.match(werferLeer(l), /Platz 1/); assert.equal(l.w.plaetze[0].art, 'pistole'); assert.equal(l.w.aktiv, 1); assert.equal(l.inv.zaehle('rpg7'), 1, 'RPG ins Inventar');
  assert.equal(autoWaffen(l), '', 'die leere RPG kommt nicht von selbst zurück');
  const m = neu(); m.inv.plaetze.length = 0; m.w.plaetze[0] = { art: 'rpg7', mag: 0 }; waffeWechseln(m, 1); m.w.feuerT = 0;
  werferLeer(m); assert.equal(m.w.aktiv, 0, 'nichts da: Faust');
});

test('Kolonne: eigenes Fahrzeug in der Schusslinie sperrt, eines daneben nicht', () => {
  const g = { x: 0, z: 0, w: 0, l: 7, b: 3.4 }, lkw = { x: 0, z: 25, w: 0, l: 8, b: 2.5 }, K = { seite: 'n', glieder: [g, lkw] }, fremd = { seite: 'bw', glieder: [{ x: 0, z: 40, w: 0, l: 7, b: 3 }] };
  const sys = { liste: [K, fremd] }, imWeg = t => KolonnenSystem.prototype.eigeneImWeg.call(sys, K, g, t);
  assert.ok(imWeg({ x: 0, z: 80 }), 'LKW genau dazwischen');
  assert.ok(!imWeg({ x: 60, z: 30 }), 'Ziel seitlich: LKW nicht im Weg');
  assert.ok(!imWeg({ x: 0, z: 20 }), 'Ziel vor dem LKW');
  lkw.platt = true; assert.ok(!imWeg({ x: 0, z: 80 }), 'Wrack zählt nicht (Kanone darf drüber)');
});

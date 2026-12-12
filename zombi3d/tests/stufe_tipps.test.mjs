// 0.99.81 Paket 2: Schwierigkeit im Krieg (gemeinsam/gegner.mjs STUFE über server/aufgaben.mjs verschaerfen) und Tipps für Einsteiger (client/tipps.mjs)
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { grundwerte, laufzeit } from '../server/einstellungen.mjs';
import { AufgabenSystem } from '../server/aufgaben.mjs';
import { Tipps, TIPPS } from '../client/tipps.mjs';

test('Schwierigkeit: leicht weniger und seltener, schwer mehr; zusammen mit den Runden; Vorgabe normal ändert nichts', () => {
  const T0 = laufzeit((() => { const w = grundwerte(); w.spielart.art = 'gefecht'; return w; })()).truppen;
  assert.equal(T0.stufe, 'normal');
  const mit = (stufe, runde = 1) => {
    const einst = { spielart: 'gefecht', truppen: { ...T0, stufe } }, A = Object.create(AufgabenSystem.prototype);
    Object.assign(A, { raum: { einst, lauf: new Map(), clients: [] }, runde, erfuellt: 0, tObj: null, tRunde: 0 }); A.verschaerfen(); return einst.truppen;
  };
  const n = mit('normal'), l = mit('leicht'), s = mit('schwer');
  assert.equal(n.jeSpieler, T0.jeSpieler); assert.equal(n.grossangriff, T0.grossangriff); assert.equal(n.trupp, T0.trupp);
  assert.equal(l.jeSpieler, Math.round(T0.jeSpieler * 0.7)); assert.equal(l.grossangriff, Math.round(T0.grossangriff / 0.7)); assert.equal(l.trupp, T0.trupp - 1);
  assert.equal(s.jeSpieler, Math.round(T0.jeSpieler * 1.3)); assert.equal(s.kolonne, Math.round(T0.kolonne / 1.3)); assert.equal(s.trupp, T0.trupp + 1);
  assert.equal(mit('schwer', 3).jeSpieler, Math.round(T0.jeSpieler * 1.5 * 1.3), 'Runde 3 × schwer');
  assert.equal(l.genau, T0.genau, 'Treffgenauigkeit bleibt im Regler (wirkt nur gegen Spieler, server/gegner_ki.mjs)');
});

test('Tipps: Zeit und Ereignisse, je Tipp nur einmal, einer nach dem anderen, nicht im Menü, abschaltbar, Krieg-Tipps nur im Krieg', () => {
  let gespeichert = [], an = true, kr = true;
  const el = { hidden: true, textContent: '' }, sp = { lesen: () => new Set(gespeichert), schreiben: s => { gespeichert = [...s]; } };
  const t = new Tipps({ el, an: () => an, touch: () => false, krieg: () => kr, speicher: sp });
  const lauf = (sek, lage = {}) => { for (let i = 0; i < sek * 10; i++) t.schritt(0.1, { frei: true, aufgaben: [], ...lage }); };
  lauf(5); assert.equal(el.hidden, true, 'noch nichts');
  lauf(1.5); assert.equal(el.hidden, false); assert.match(el.textContent, /^💡 Willkommen! WASD/); assert.deepEqual(gespeichert, ['start']);
  t.ereignis('getroffen'); lauf(3); assert.match(el.textContent, /Willkommen/, 'der laufende Tipp bleibt stehen');
  lauf(13); assert.match(el.textContent, /Unter Beschuss\? Y/); assert.equal(el.hidden, false);
  lauf(12); assert.equal(el.hidden, true);
  t.ereignis('getroffen'); lauf(6); assert.equal(el.hidden, true, 'schon gesehen');
  // Auftrag erscheint, im Menü wird nichts gezeigt
  for (let i = 0; i < 30; i++) t.schritt(0.1, { frei: false, aufgaben: [{ id: '1', ok: 0 }] }); assert.equal(el.hidden, true, 'Menü offen');
  lauf(0.2, { aufgaben: [{ id: '1', ok: 0 }] }); assert.match(el.textContent, /Neuer Auftrag/);
  // neuer Tipp aus einer neuen Sitzung: gesehene bleiben gesehen
  const t2 = new Tipps({ el: { hidden: true }, an: () => an, touch: () => true, krieg: () => kr, speicher: sp }); t2.ereignis('start'); assert.equal(t2.schlange.length, 0);
  // Zombies: keine Krieg-Tipps; abgeschaltet: nichts
  kr = false; t2.ereignis('panzer'); assert.equal(t2.schlange.length, 0); t2.ereignis('bots'); assert.equal(t2.schlange.length, 1); assert.match(t2.text('bots'), /Über „Befehle“/, 'Touch-Text');
  an = false; t2.ereignis('nacht'); kr = true; t2.ereignis('nacht'); assert.equal(t2.schlange.length, 1);
  an = true; t2.zuruecksetzen(); assert.deepEqual(gespeichert, []);
  assert.ok(Object.values(TIPPS).every(x => x.t.length < 170 && (!x.h || x.h.length < 170)), 'kurz');
});

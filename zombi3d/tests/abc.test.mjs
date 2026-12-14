import { test } from 'node:test';
import assert from 'node:assert/strict';
import { ABC, abcNeu, abcStarten, abcSchritt, abcMaske, abcAusgabe, abcFrei, rufFolge, ABC_ECHT, windRichtung } from '../gemeinsam/abc.mjs';

const rnd = (() => { let s = 7; return () => (s = (s * 1664525 + 1013904223) >>> 0) / 4294967296; })();
// lässt den Drill laufen; tun(u, l, ereignis) reagiert wie ein Spieler
function lauf(stufe, tun, { l = { x: 0, z: 0, anim: 'stehen' }, wind = [3, 0], max = 400 } = {}) {
  const u = abcNeu(stufe); abcStarten(u, rnd, l, wind);
  const log = [];
  for (let i = 0; i < max * 10 && u.phase === 'drill'; i++) { const e = abcSchritt(u, l, rnd, 0.1); if (e) log.push(e); tun(u, l, e); }
  return { u, log };
}
// Spieler setzt bei echtem Alarm nach `reaktion` s die Maske auf und nimmt sie nach der Entwarnung ab
const gehorsam = (reaktion = 1) => (u, l, e) => {
  if (u.ruf && ABC_ECHT.includes(u.ruf) && u.maske === 0 && u.entwarnung == null && u.rufT >= reaktion && !u.sitzt) abcMaske(u);
  if (u.ruf === 'deckung') l.anim = 'liegen';
  if (u.entwarnung != null && u.rufT >= u.entwarnung && u.maske === 2) abcMaske(u);
  if (!u.ruf) l.anim = 'stehen';
};

test('Stufe 1: drei Alarme, Maske in 9 s → bestanden; zu spät → zu_langsam', () => {
  const ok = lauf(1, gehorsam(1));
  assert.equal(ok.u.phase, 'bestanden'); assert.equal(ok.u.zeiten.length, 3); assert.ok(ok.u.zeiten.every(z => z <= ABC.grenze));
  assert.equal(ok.log.filter(e => e === 'ruf:gas').length, 3);
  const spaet = lauf(1, gehorsam(ABC.grenze - ABC.aufsetzen + 0.5));
  assert.equal(spaet.u.phase, 'nochmal'); assert.equal(spaet.u.fehler, 'zu_langsam');
});

test('Stufe 2: Rufe gemischt, „Deckung!“ → hinlegen; Maske bei fremdem Ruf ist falsch', () => {
  for (let k = 0; k < 20; k++) { const f = rufFolge(rnd); assert.equal(f.length, 5); assert.equal(f.filter(r => r === 'deckung').length, 1); assert.ok(f.filter(r => ABC_ECHT.includes(r)).length >= 3); }
  assert.equal(lauf(2, gehorsam(1)).u.phase, 'bestanden');
  const panisch = lauf(2, (u, l, e) => { if (u.ruf && u.maske === 0 && u.entwarnung == null && !u.sitzt) abcMaske(u); if (u.entwarnung != null && u.maske === 2 && u.rufT >= u.entwarnung) abcMaske(u); });
  assert.equal(panisch.u.phase, 'nochmal'); assert.equal(panisch.u.fehler, 'falsch_maske');
  const stehen = lauf(2, (u, l, e) => { gehorsam(1)(u, l, e); if (u.ruf === 'deckung') l.anim = 'stehen'; });
  assert.equal(stehen.u.fehler, 'falsch_deckung');
});

test('Stufe 3: Maske, hinlegen, bis zur Entwarnung aufbehalten', () => {
  const ok = lauf(3, (u, l) => { if (u.ruf && u.maske === 0 && !u.sitzt) abcMaske(u); if (u.sitzt) l.anim = 'liegen'; });
  assert.equal(ok.u.phase, 'bestanden'); assert.equal(ok.log.at(-1), 'ruf:entwarnung');
  const ab = lauf(3, (u, l) => { if (u.ruf && u.maske === 0 && !u.sitzt) abcMaske(u); if (u.sitzt) l.anim = 'liegen'; if (u.sitzt && u.rufT > 12 && u.maske === 2) abcMaske(u); });
  assert.equal(ab.u.fehler, 'zu_frueh_ab');
  const steht = lauf(3, (u) => { if (u.ruf && u.maske === 0 && !u.sitzt) abcMaske(u); });
  assert.equal(steht.u.fehler, 'keine_deckung');
});

test('Stufe 4: quer zum Wind heraus besteht, mit dem Wind laufen nicht', () => {
  const quer = lauf(4, (u, l) => { if (u.ruf && u.maske === 0 && !u.sitzt) abcMaske(u); if (u.sitzt && Math.abs(l.z) < 25) l.z += 0.35; });   // Wind +x, Flucht nach +z (3,5 m/s)
  assert.equal(quer.u.phase, 'bestanden', JSON.stringify(abcAusgabe(quer.u)));
  const mit = lauf(4, (u, l) => { if (u.ruf && u.maske === 0 && !u.sitzt) abcMaske(u); if (u.sitzt) l.x += 0.35; });
  assert.equal(mit.u.fehler, 'mit_wind');
  const bleibt = lauf(4, (u) => { if (u.ruf && u.maske === 0 && !u.sitzt) abcMaske(u); });
  assert.equal(bleibt.u.fehler, 'zu_lange');
  assert.deepEqual(windRichtung([0, 0]).x, 1, 'Flaute: trotzdem eine Richtung');
});

test('Stufen werden der Reihe nach frei', () => {
  assert.equal(abcFrei(1, 0), true); assert.equal(abcFrei(2, 0), false); assert.equal(abcFrei(2, 1), true); assert.equal(abcFrei(4, 3), true); assert.equal(abcFrei(5, 4), false);
  assert.equal(abcNeu(0), null); assert.equal(abcNeu(5), null);
});

import { abzPacken, abzLesen, abzeichen } from '../gemeinsam/lehrsaal.mjs';
import { AusbildungDatei } from '../server/ausbildung.mjs';
test('ABC-Abzeichen: Stufe 2–4 = Bronze–Gold in Bit 7–8, Speicher kennt Bereich abc', () => {
  const a = abzeichen(4, 4, 0, 5, 4); assert.equal(a.abc, 3); assert.equal(abzeichen(1, 0, 0, 5, 1).abc, 0);
  const v = abzPacken({ eh: 3, schiessen: 4, ls: 3, abc: 3 }); assert.ok(v > 255, 'braucht uint16'); assert.deepEqual(abzLesen(v), { eh: 3, schiessen: 4, ls: 3, abc: 3, pza: 0 });
  const d = new AusbildungDatei(null); d.speichern = () => {};
  assert.equal(d.eintragen('Anna', 'abc', 1, { zeit: 6, fehler: 0 }), true); assert.equal(d.eintragen('Anna', 'abc', 2, { zeit: 7, fehler: 0 }), true);
  assert.equal(d.stufe('Anna', 'abc'), 2);
});

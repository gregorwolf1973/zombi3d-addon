// Panzerabwehr-Station bei Brandl (gemeinsam/panzerabwehr.mjs), Schützenhügel (gemeinsam/standbuehne.mjs) und Scheibensockel (gemeinsam/schiesslehrer.mjs)
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { pzaNeu, pzaStarten, pzaZiel, pzaSchuss, pzaDurch, pzaAusgabe, pzaFrei, pzaFehlerArt, PZA_ANZAHL } from '../gemeinsam/panzerabwehr.mjs';
import { abzPacken, abzLesen, abzeichen } from '../gemeinsam/lehrsaal.mjs';
import { HUEGEL, KISTE, huegelAnteil, standBuehne } from '../gemeinsam/standbuehne.mjs';
import { scheibeSockel, SCHEIBE, SCHEIBEN_AB } from '../gemeinsam/schiesslehrer.mjs';

test('Stufe 1: zwei Treffer aus drei Schuss bestehen; zwei Fehlschüsse am Anfang → nochmal', () => {
  const u = pzaStarten(pzaNeu(1)); assert.equal(pzaZiel(u).abstand, 200);
  assert.equal(pzaSchuss(u, true), 'treffer'); assert.equal(u.phase, 'drill');
  assert.equal(pzaSchuss(u, false, 'kurz'), 'fehler'); assert.equal(u.phase, 'drill');
  pzaSchuss(u, true); assert.equal(u.phase, 'bestanden');
  const v = pzaStarten(pzaNeu(1)); pzaSchuss(v, false, 'kurz'); assert.equal(v.phase, 'drill'); pzaSchuss(v, false, 'weit');
  assert.equal(v.phase, 'nochmal'); assert.equal(v.fehler, 'weit');
});

test('Stufe 2: Entfernung wechselt und bleibt dem Client verborgen', () => {
  const u = pzaStarten(pzaNeu(2)); let vorher = null;
  for (let i = 0; i < 12; i++) { const a = pzaZiel(u, Math.random).abstand; assert.ok([200, 300, 400].includes(a)); assert.notEqual(a, vorher); vorher = a; }
  assert.equal(pzaAusgabe(u).abstand, null); assert.equal(pzaAusgabe(pzaStarten(pzaNeu(1))).abstand, null);
  const w = pzaStarten(pzaNeu(1)); pzaZiel(w); assert.equal(pzaAusgabe(w).abstand, 200);
});

test('Stufe 4: Panzer auf 100 m heran → nochmal (durch)', () => {
  const u = pzaStarten(pzaNeu(4)); assert.equal(pzaAusgabe(u).waffe, 'rpg7');
  assert.ok(pzaDurch(u)); assert.equal(u.phase, 'nochmal'); assert.equal(u.fehler, 'durch'); assert.equal(pzaDurch(u), false);
});

test('Fehlschüsse einordnen: kurz, weit, vor und hinter dem fahrenden Panzer', () => {
  assert.equal(pzaFehlerArt({ laengs: -30, quer: 0 }), 'kurz');
  assert.equal(pzaFehlerArt({ laengs: 80, quer: 0 }), 'weit');
  assert.equal(pzaFehlerArt({ laengs: Infinity, quer: 0 }), 'weit');
  assert.equal(pzaFehlerArt({ laengs: 0, quer: 1.5 }), 'daneben');
  assert.equal(pzaFehlerArt({ laengs: 0, quer: 3, fahrt: 5.6 }), 'vorn');     // fährt nach rechts, Einschlag rechts davon: zu viel vorgehalten
  assert.equal(pzaFehlerArt({ laengs: 0, quer: -3, fahrt: 5.6 }), 'hinten');
});

test('Stufen der Reihe nach frei; Abzeichen Panzerabwehr in Bit 9–10', () => {
  assert.ok(pzaFrei(1, 0)); assert.ok(!pzaFrei(2, 0)); assert.ok(pzaFrei(PZA_ANZAHL, PZA_ANZAHL - 1)); assert.ok(!pzaFrei(PZA_ANZAHL + 1, 9));
  const a = abzeichen(0, 0, 0, 0, 0, 4); assert.equal(a.pza, 3);
  const v = abzPacken({ eh: 3, schiessen: 7, ls: 3, abc: 3, pza: 2 }); assert.deepEqual(abzLesen(v), { eh: 3, schiessen: 7, ls: 3, abc: 3, pza: 2 }); assert.ok(v < 65536);
});

test('Schützenhügel: oben 2,5 m, weich auslaufend, Kiste ganz oben, keine Podeste mehr', () => {
  assert.equal(huegelAnteil(HUEGEL.e, HUEGEL.q), 1); assert.equal(huegelAnteil(HUEGEL.e + 20, HUEGEL.q), 0); assert.equal(huegelAnteil(HUEGEL.e, HUEGEL.q + 10), 0);
  const halb = huegelAnteil(HUEGEL.e + HUEGEL.oben[0] + HUEGEL.hang.vorn / 2, HUEGEL.q); assert.ok(halb > 0.4 && halb < 0.6);
  const b = standBuehne({ x: 0, z: 0 }, 0, 1, () => 10), [x, z] = b.welt(HUEGEL.e, HUEGEL.q);
  assert.equal(b.y(x, z), 12.5); assert.equal(b.podeste.length, 0);
  for (const [de, dq] of [[-0.8, -0.8], [-0.8, 0.8], [0.8, -0.8], [0.8, 0.8]]) { const [kx, kz] = b.welt(KISTE.e + de, KISTE.q + dq); assert.equal(b.y(kx, kz), 12.5, 'Kiste steht ganz auf dem ebenen Hügel'); }
});

test('Scheibensockel: hinter einem Rücken so hoch, dass die Unterkante zu sehen ist; ohne Rücken 0', () => {
  assert.deepEqual(SCHEIBEN_AB, [50, 100, 150, 200, 300, 400]);
  const auge = { x: 0, z: 0, y: 2.85 }, eben = () => 0;
  assert.equal(scheibeSockel({ x: 0, z: 200 }, auge, eben), 0);
  const ruecken = (x, z) => (z > 80 && z < 110 ? 2.0 : 0), s = scheibeSockel({ x: 0, z: 200 }, auge, ruecken);
  assert.ok(s > 0 && s <= 2, `Sockel ${s}`);
  const unten = s + SCHEIBE.mitte - SCHEIBE.h / 2, beiRuecken = auge.y + (unten - auge.y) * 108 / 200;
  assert.ok(beiRuecken >= 2.0, 'Sichtlinie über dem Rücken');
});

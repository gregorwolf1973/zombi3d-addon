// Gregors Wünsche 8.12. (Zweig verhalten): Lkw durch Hecken, plattgewalzte Autos überwindbar, Artillerie nur gegen Überzahl (sonst Schützentrupp), Leuchtkugeln bei Nacht
import test from 'node:test';
import assert from 'node:assert/strict';
import { Zaeune, ZA_ZAUN, ZA_HECKE, ZA_MAUER } from '../gemeinsam/zaeune.mjs';
import { Hindernisse, FLACH_H } from '../gemeinsam/hindernisse.mjs';
import { WRACK_HOEHE } from '../gemeinsam/fahrzeuge.mjs';
import { schlagLage, artillerieDarf, ARTREGEL } from '../server/artillerieregel.mjs';
import { LeuchtSystem, LEUCHT } from '../server/leuchtkugel.mjs';
import { sichtweite } from '../server/gegner_ki.mjs';

test('Hecken: Lkw fahren durch, Pkw nicht; Mauern halten beide, Panzer fahren durch alles', () => {
  const z = new Zaeune({ l: [[ZA_HECKE, 2.4, 0, 0, 10, 0], [ZA_MAUER, 1.5, 0, 20, 10, 20], [ZA_ZAUN, 1.2, 0, 40, 10, 40]] });
  const pkw = { fahrzeug: true, panzer: false, hecken: false, tempo: 1 }, lkw = { ...pkw, hecken: true }, panzer = { ...pkw, panzer: true };
  assert.equal(z.blockiert(5, 0, 0.5, pkw), true); assert.equal(z.blockiert(5, 0, 0.5, lkw), false, 'Lkw durch die Hecke'); assert.equal(z.blockiert(5, 0, 0.5, panzer), false);
  assert.equal(z.blockiert(5, 20, 0.5, lkw), true, 'Mauer hält den Lkw'); assert.equal(z.blockiert(5, 20, 0.5, panzer), false);
  assert.equal(z.blockiert(5, 40, 0.5, lkw), true, 'Zaun bei Schritttempo wie bisher'); assert.equal(z.blockiert(5, 0, 0.3, null), true, 'zu Fuß bleibt die Hecke zu');
});
test('Plattgewalzte Autos sperren niemanden, ausgebrannte und heile weiter', () => {
  const h = new Hindernisse([{ x: 0, z: 0, w: 0 }, { x: 20, z: 0, w: 0 }, { x: 40, z: 0, w: 0 }]);
  assert.ok(WRACK_HOEHE <= FLACH_H); Object.assign(h.liste[1], { platt: true, h: WRACK_HOEHE }); Object.assign(h.liste[2], { platt: true, h: 1.15 });
  const fz = { ohne: -1, fahrzeug: true };
  assert.equal(h.trifft(0, 0, 0.4), true); assert.equal(h.trifft(0, 0, 0.4, fz), true);
  assert.equal(h.trifft(20, 0, 0.4), false, 'zu Fuß darüber'); assert.equal(h.trifft(20, 0, 0.4, fz), false, 'Fahrzeug darüber'); assert.ok(h.treffer(20, 0, 0.4, { flach: true }), 'für die Darstellung noch da');
  assert.equal(h.trifft(40, 0, 0.4, fz), true, 'ausgebranntes Wrack bleibt Hindernis'); assert.equal(h.trifft(40, 0, 0.4, { nied: true }), false, 'Spieler steigt wie bisher darüber');
});

function raum({ bw = 0, n = 0, spieler = [{ x: 0, z: 0, seite: 'bw' }], fz = [] } = {}) {
  const liste = new Map(); let id = 0;
  for (let i = 0; i < bw; i++) liste.set(++id, { soldat: 'x', seite: 'bw', x: 5 + i, z: 0 });
  for (let i = 0; i < n; i++) liste.set(++id, { soldat: 'x', seite: 'n', x: -5 - i, z: 0 });
  const r = { einst: { spielart: 'gefecht', truppen: { trupp: 4, hoechstens: 40 } }, zombies: { liste, zeit: 100 }, lauf: new Map(spieler.map((l, i) => ['s' + i, l])), trupps: [],
    kriegswaffen: { fahrzeuge: () => fz.map(f => ({ g: f, f })), istPanzer: f => !!f.panzer, seiteVon: (g, f) => f.seite } };
  r.gegner = { soldaten: s => [...liste.values()].filter(z => z.seite === s), spieler: s => new Map([...r.lauf].filter(([, l]) => (l.seite ?? 'bw') !== s)), trupp: (ziele, anzahl, abstand, h, l, seite) => { r.trupps.push({ ziele: ziele.size, anzahl, seite }); return anzahl; } };
  return r;
}
test('Artillerie: N schießt nur, wo die Bundeswehr in der Überzahl ist und kein eigenes Fahrzeug steht', () => {
  assert.deepEqual(schlagLage(raum({ bw: 2, n: 1 }), 'n', 0, 0), { ok: true, eigene: 1, feinde: 3, fahrzeug: false });
  assert.equal(schlagLage(raum({ bw: 1, n: 3 }), 'n', 0, 0).ok, false, 'mehr N als BW'); assert.equal(schlagLage(raum({ bw: 0, n: 1 }), 'n', 0, 0).ok, false, 'gleich viele');
  assert.equal(schlagLage(raum({ bw: 3, fz: [{ x: 30, z: 0, seite: 'n', panzer: true }] }), 'n', 0, 0).ok, false, 'N-Panzer im Wirkbereich');
  assert.equal(schlagLage(raum({ bw: 3, fz: [{ x: 30, z: 0, seite: 'n', panzer: true, platt: true }, { x: 10, z: 0, seite: 'n', art: 'golf' }, { x: ARTREGEL.fahrzeug + 5, z: 0, seite: 'n', panzer: true }] }), 'n', 0, 0).ok, true, 'Wrack, Zivilauto, fernes Fahrzeug zählen nicht');
  assert.equal(schlagLage(raum({ bw: 3, n: 1, spieler: [{ x: 0, z: 0, seite: 'n' }] }), 'bw', 0, 0).ok, false, 'gilt für beide Seiten');
  assert.equal(schlagLage(raum(), 'n', 80, 0).ok, false, 'am Einschlagpunkt steht niemand'); assert.equal(schlagLage(raum(), 'n', 80, 0, { x: 0, z: 0, r: 110 }).ok, true, 'Zufallsbeschuss: es zählt die Lage um den Spieler');
});
test('Artillerie abgelehnt: stattdessen ein Schützentrupp, höchstens alle 3 Minuten; Zombie-Spielart unberührt', () => {
  const r = raum({ bw: 0, n: 3 });
  assert.equal(artillerieDarf(r, 'n', 0, 0), false); assert.deepEqual(r.trupps, [{ ziele: 1, anzahl: ARTREGEL.trupp, seite: 'n' }]);
  assert.equal(artillerieDarf(r, 'n', 0, 0), false); assert.equal(r.trupps.length, 1, 'Pause'); r.zombies.zeit += ARTREGEL.truppPause + 1;
  artillerieDarf(r, 'n', 0, 0); assert.equal(r.trupps.length, 2);
  const ok = raum({ bw: 2 }); assert.equal(artillerieDarf(ok, 'n', 0, 0), true); assert.equal(ok.trupps.length, 0);
  const z = raum({ n: 5 }); z.einst.spielart = 'zombies'; assert.equal(artillerieDarf(z, 'n', 0, 0), true);
});
test('Leuchtkugel: nur nachts, Pause je Stellung, höchstens zwei, nicht über schon hellem Gebiet; Soldaten sehen im Licht wie am Tag', () => {
  let dunkel = 0; const gesendet = [], r = { einst: { spielart: 'gefecht', truppen: { sichtTag: 200, sichtNacht: 40 } }, zeit: { dunkel: () => dunkel }, broadcast: (n, m) => gesendet.push([n, m]) };
  const L = new LeuchtSystem(r, () => 0), s = { c: { x: 0, z: 0 } }, feind = { x: 100, z: 0 };
  assert.equal(L.anfordern(s, feind), null, 'am Tag keine'); dunkel = 1;
  const k = L.anfordern(s, feind); assert.ok(k); assert.equal(gesendet[0][0], 'lk'); assert.deepEqual(gesendet[0][1].slice(0, 5), [1, 0, 0, 10000, 0]);
  assert.equal(L.anfordern(s, feind), null, 'Pause der Stellung'); assert.equal(L.anfordern({ c: { x: 5, z: 5 } }, { x: 110, z: 0 }), null, 'dort ist es schon hell');
  assert.ok(L.anfordern({ c: { x: 5, z: 5 } }, { x: 400, z: 0 })); assert.equal(L.anfordern({ c: { x: 9, z: 9 } }, { x: 800, z: 0 }), null, 'höchstens zwei gleichzeitig');
  const ctx = { einst: r.einst, zeit: 0, tageszeit: r.zeit, leucht: L };
  assert.equal(sichtweite(feind, ctx), 40, 'Kugel steigt noch: Nacht'); L.schritt(LEUCHT.steig + 0.1);
  assert.equal(sichtweite(feind, ctx), 200, 'im Licht wie am Tag'); assert.equal(sichtweite({ x: 100 + LEUCHT.radius + 5, z: 0 }, ctx), 40, 'außerhalb des Kreises Nacht');
  L.schritt(LEUCHT.dauer); assert.equal(L.liste.length, 0); assert.equal(sichtweite(feind, ctx), 40, 'erloschen');
  s.leuchtAb = 0; assert.ok(L.anfordern(s, feind), 'nach der Pause die nächste');
});

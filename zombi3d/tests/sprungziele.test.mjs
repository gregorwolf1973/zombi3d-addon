// 14.12. Testmenü: weitere Sprungziele (server/sprungziele.mjs, sprungZiel/befehl in server/superuser.mjs) mit kleinen Attrappen-Räumen
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { sprungZiel, befehl, offenerPlatz } from '../server/superuser.mjs';
import { dynZiel, festOrt, SPRUNG_DYN } from '../server/sprungziele.mjs';

const meta = { groesse: 4000, mitteE: 684710, mitteN: 5305810 };
// Attrappen-Raum: freie Welt (nichts blockiert, keine Häuser), Spielart wählbar
const raum = (extra = {}, spielart = 'gefecht') => {
  const lauf = new Map([['ich', { x: 0, z: 0, seite: 'bw', queue: [], ebene: 3, fz: null }]]);
  return { einst: { spielart, truppen: {} }, lauf, state: { spieler: new Map([['ich', { name: 'Ich' }]]) }, zombies: { liste: new Map() }, gegner: { soldaten: () => [], trupps: [] },
    welt: { meta, kollision: { blockiert: () => false }, innen: { haeuser: [], hausAn: () => -1 } }, fahr: { liste: [] }, ...extra };
};
const ich = r => r.lauf.get('ich');

test('Feindpanzer und Artillerie: nächstes Feindfahrzeug der anderen Seite, Zivilfahrzeuge/Wracks/eigene zählen nicht', () => {
  const r = raum({ fahr: { liste: [
    { art: 't80', x: 300, z: 0 }, { art: 't80', x: 100, z: 0 }, { art: 't80', x: 50, z: 0, platt: true }, { art: 'leopard', x: 20, z: 0 },
    { art: 'pkw', x: 10, z: 0 }, { art: 'grad', x: 0, z: 200 }, { art: 'smerch', x: 0, z: 150 },
  ] } });
  const p = sprungZiel(r, ich(r), 'panzer_n'); assert.deepEqual([p.x, p.z], [100, 0]); assert.match(p.text, /Feindpanzer.*Pkt/);
  const a = sprungZiel(r, ich(r), 'artillerie_n'); assert.deepEqual([a.x, a.z], [0, 150]); assert.match(a.text, /Artillerie/);
  ich(r).seite = 'n'; assert.deepEqual(['x', 'z'].map(k => sprungZiel(r, ich(r), 'panzer_n')[k]), [20, 0], 'als Seite N ist der Leopard der Feind');
  assert.equal(sprungZiel(raum(), ich(raum()), 'panzer_n'), null);
});

test('Einbruch, Hubschrauber, Lkw, Gefangene, Hinterland, Batterie: nur wenn aktiv', () => {
  const leer = raum();
  for (const a of ['einbruch', 'heli', 'lkw', 'bergung', 'haeuserkampf', 'streife', 'fahrzeugwache', 'konvoi', 'gefangene', 'hinterland', 'batterie', 'aufklaerung_n']) assert.equal(sprungZiel(leer, ich(leer), a), null, a);
  const r = raum({
    grossangriff: { lauf: { mitte: { x: 500, z: 10 }, pkt: 'Pkt 0603' } },
    heli: { h: { ziel: { x: -200, z: 5 }, x: 0, z: 0, pkt: 'Pkt 0101', abhol: true } },
    lkw: { t: { ziel: { x: 40, z: 40 }, pkt: 'Pkt 0102' } },
    bergung: { auftraege: [{ leiche: { x: 70, z: 0 } }, { leiche: { x: 60, z: 0 } }] },
    haeuserkampf: { liste: [{ h: { bbox: [100, 100, 120, 120] } }] },
    streifen: { liste: [{ mann: [{ x: 5, z: 5, tot: true }, { x: 80, z: 80 }], pos: { x: 1, z: 1 } }] },
    fahrzeugwache: { liste: [{ f: { x: 33, z: 44 } }] },
    aufgaben: { offene: () => [{ art: 'gefangene', d: { ort: { x: -50, z: 50 } } }, { art: 'konvoi', d: { K: { glieder: [{ platt: true, x: 1, z: 1 }, { x: 9, z: 9 }] } } }] },
    hinterland: { sperren: [{ x: 400, z: 0 }, { x: 150, z: 0 }], einsatz: { pose: { x: 90, z: 0 } } },
    stuetzpunkt: { aufgebaut: true, batterieMitte: () => ({ x: 12, z: 34 }) },
    aufklaerung: { liste: [{ seite: 'bw', x: 1, z: 1 }, { seite: 'n', x: 70, z: 70 }] },
  });
  const xz = a => { const p = sprungZiel(r, ich(r), a); return p && [p.x, p.z]; };
  assert.deepEqual(xz('einbruch'), [500, 10]); assert.match(sprungZiel(r, ich(r), 'einbruch').text, /Pkt 0603/);
  assert.deepEqual(xz('heli'), [-200, 5]); assert.match(sprungZiel(r, ich(r), 'heli').text, /Abholung/);
  assert.deepEqual(xz('lkw'), [40, 40]); assert.deepEqual(xz('bergung'), [60, 0]);
  assert.deepEqual(xz('haeuserkampf'), [110, 110]); assert.deepEqual(xz('streife'), [80, 80]); assert.deepEqual(xz('fahrzeugwache'), [33, 44]);
  assert.deepEqual(xz('gefangene'), [-50, 50]); assert.deepEqual(xz('konvoi'), [9, 9]); assert.deepEqual(xz('hinterland'), [90, 0]);
  assert.deepEqual(xz('batterie'), [12, 34]); assert.equal(sprungZiel(r, ich(r), 'batterie').nah, true); assert.deepEqual(xz('aufklaerung_n'), [70, 70]);
  r.stuetzpunkt.aufgebaut = false; assert.equal(sprungZiel(r, ich(r), 'batterie'), null);
});

test('Mitspieler (Mensch, nicht Bot, nicht ich) und BW-Bot; Zombies: Horde, Boss, Evakuierung', () => {
  const r = raum();
  r.lauf.set('bot', { x: 30, z: 0, bot: true, seite: 'bw' }); r.lauf.set('m1', { x: 90, z: 0 }); r.lauf.set('m2', { x: 60, z: 0, afkBot: true }); r.lauf.set('m3', { x: 120, z: 0 });
  r.state.spieler.set('m1', { name: 'Anna' });
  const m = sprungZiel(r, ich(r), 'mensch'); assert.deepEqual([m.x, m.nah], [90, true]); assert.match(m.text, /Anna/);
  assert.equal(sprungZiel(r, ich(r), 'bot_bw').x, 30);
  const z = raum({ boss: { lebt: () => ({ x: 77, z: 7 }) }, evak: { ort: { x: -30, z: -30 }, fahrt: null } }, 'zombies');
  const h = { angriff: true };
  z.zombies.liste.set(1, { x: 200, z: 0, horde: h }); z.zombies.liste.set(2, { x: 40, z: 0, horde: h }); z.zombies.liste.set(3, { x: 10, z: 0 }); z.zombies.liste.set(4, { x: 20, z: 0, horde: h, tot: true });
  assert.equal(sprungZiel(z, ich(z), 'horde').x, 40); assert.equal(sprungZiel(z, ich(z), 'boss').x, 77); assert.equal(sprungZiel(z, ich(z), 'evakuierung').x, -30);
  assert.equal(dynZiel(z, ich(z), 'panzer_n'), null, 'Krieg-Ziele gibt es in Zombies nicht');
  assert.equal(dynZiel(r, ich(r), 'horde'), null, 'Zombie-Ziele nicht im Krieg');
  assert.ok(SPRUNG_DYN.includes('mensch'));
});

test('feste Orte: Schießstand, Tiefgarage (nur Geretsried), Sanitätsstelle (UG), Baustelle', () => {
  const r = raum({ sanitaet: { platz: { x: 10, z: 20, w: 0, eb: 9 } } });
  assert.equal(festOrt(r, 'schiessstand').x, -710); assert.match(festOrt(r, 'schiessstand').text, /Pkt/);
  assert.match(festOrt(r, 'tiefgarage').text, /Tiefgarage/); assert.equal(festOrt(r, 'verbandsplatz').eb, 9); assert.match(festOrt(r, 'baustelle').text, /Lorenzareal/);
  const fremd = raum({}); fremd.welt.meta = { groesse: 4000, mitteE: 1, mitteN: 1 };
  for (const a of ['tiefgarage', 'baustelle']) assert.equal(festOrt(fremd, a), null, a);
  assert.equal(festOrt(raum(), 'verbandsplatz'), null);
});

test('Befehl springen/ort: Fahrzeug, Spielart, Nichts aktiv, Platz daneben, Geschoss', () => {
  const r = raum({ grossangriff: { lauf: { mitte: { x: 500, z: 10 }, pkt: 'Pkt 0603' } }, sanitaet: { platz: { x: 10, z: 20, w: 0, eb: 9 } } }), l = ich(r), cl = { sessionId: 'ich' };
  const tu = m => befehl(r, cl, m);
  l.su = true; l.fz = 3; assert.equal(tu({ befehl: 'springen', art: 'einbruch' }), 'Erst aussteigen'); assert.equal(tu({ befehl: 'ort', art: 'schiessstand' }), 'Erst aussteigen'); l.fz = null;
  assert.equal(tu({ befehl: 'springen', art: 'heli' }), 'Nichts aktiv');
  const t = tu({ befehl: 'springen', art: 'einbruch' }); assert.match(t, /Einbruch/); const d = Math.hypot(l.x - 500, l.z - 10); assert.ok(d >= 24 && d <= 46, 'Abstand ' + d); assert.equal(l.ebene, 0);
  assert.match(tu({ befehl: 'ort', art: 'schiessstand' }), /Ausbildungswiese/); assert.ok(Math.hypot(l.x + 710, l.z - 260) <= 21, 'dicht an der Wiese');
  assert.match(tu({ befehl: 'ort', art: 'verbandsplatz' }), /Tiefgarage/); assert.equal(l.ebene, 9);
  const fremd = raum(); fremd.welt.meta = { groesse: 4000, mitteE: 1, mitteN: 1 }; fremd.lauf.get('ich').su = true;
  assert.equal(befehl(fremd, cl, { befehl: 'ort', art: 'baustelle' }), 'Diesen Ort gibt es nicht');
  const z = raum({ boss: { lebt: () => ({ x: 77, z: 7 }) } }, 'zombies'); z.lauf.get('ich').su = true;
  assert.equal(befehl(z, cl, { befehl: 'springen', art: 'gross_n' }), 'Das gibt es in dieser Spielart nicht');
  assert.match(befehl(z, cl, { befehl: 'springen', art: 'boss' }), /Boss/);
});

test('offenerPlatz: nah-Ziele landen dicht daneben, belegte Plätze werden übersprungen', () => {
  const r = raum(); r.welt.kollision.blockiert = (x, z) => Math.hypot(x - 100, z) < 6;
  const p = offenerPlatz(r, { x: 100, z: 0, nah: true }, ich(r)); assert.ok(Math.hypot(p.x - 100, p.z) >= 6 && Math.hypot(p.x - 100, p.z) <= 24);
  const q = offenerPlatz(r, { x: 100, z: 0 }, ich(r)); assert.ok(Math.hypot(q.x - 100, q.z) >= 25);
});

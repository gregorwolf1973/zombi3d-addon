// 0.99.60 Gregor: Kolonnenpanzer halten für Spieler zu Fuß nicht mehr an (beiseiteschieben/überrollen, a)
// und halten SPRUNG.nah nur zu Feinden mit Panzerfaust/RPG, sonst nur SPRUNG.nahOhne (c)
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { KolonnenSystem, ROLLEN, SPRUNG } from '../server/kolonne.mjs';

const raum = () => {
  const treffer = [];
  return { treffer, lauf: new Map(), zombies: { zeit: 10, liste: new Map() }, fahr: { aktiv: [] },
    welt: { kollision: { bewege: (x, z, nx, nz) => [nx, nz] } },
    spielerGetroffen: (sid, menge, biss, quelle, zone, ursache) => treffer.push({ sid, menge, ursache }) };
};
const spieler = (seite, x, z, extra = {}) => ({ seite, x, z, ebene: 0, w: { plaetze: [] }, inv: { plaetze: [] }, queue: [1], ...extra });

test('(a) Spieler zu Fuß blockiert die Kolonne nicht mehr', () => {
  const r = raum(), ks = new KolonnenSystem(r), lead = { x: 0, z: 0, w: 0, l: 7, b: 3.5 };
  r.lauf.set('a', spieler('bw', 0, 6.5));   // genau vor dem Bug
  assert.equal(ks.blockiert({}, lead), false);
  r.fahr.aktiv.push({ klasse: 'panzer', x: 0, z: 7, w: 0, l: 7, b: 3.5, kl: 7, kv: 0 });   // ein fremder Panzer bremst weiter
  assert.equal(typeof ks.blockiert({}, lead), 'boolean');
});

test('(a) Wanne schiebt Spieler zur Seite, Gegner werden überrollt (einmal je Takt), eigene nicht', () => {
  const r = raum(), ks = new KolonnenSystem(r), f = { x: 0, z: 0, w: 0, kv: 0, l: 7, kl: 7, b: 3.5, art: 't80' }, K = { seite: 'n', v: 6 };
  const feind = spieler('bw', 0.5, 2), freund = spieler('n', -0.3, -2), fern = spieler('bw', 6, 0);
  r.lauf.set('f', feind); r.lauf.set('e', freund); r.lauf.set('x', fern);
  ks.ueberrollen(f, K, 0, 1, 0);
  assert.ok(Math.abs(feind.x) > f.b / 2 + ROLLEN.rad, `Feind aus der Wanne geschoben (x ${feind.x.toFixed(2)})`);
  assert.ok(feind.x > 0 && freund.x < 0, 'zur näheren Seite');
  assert.ok(Math.abs(freund.x) > f.b / 2 + ROLLEN.rad, 'eigener Spieler auch beiseite');
  assert.equal(fern.x, 6, 'weiter weg: unberührt');
  assert.deepEqual(r.treffer.map(t => t.sid), ['f'], 'nur der Feind nimmt Schaden');
  assert.equal(r.treffer[0].menge, 6 * ROLLEN.schaden); assert.match(r.treffer[0].ursache, /überrollt/);
  feind.x = 0.2; ks.ueberrollen(f, K, 0, 1, 0); assert.equal(r.treffer.length, 1, 'innerhalb ROLLEN.takt kein zweiter Treffer');
  r.zombies.zeit += ROLLEN.takt + 0.1; feind.x = 0.2; ks.ueberrollen(f, K, 0, 1, 0); assert.equal(r.treffer.length, 2);
  feind.x = 0.2; r.zombies.zeit += 5; ks.ueberrollen(f, { seite: 'n', v: 1 }, 0, 1, 0); assert.equal(r.treffer.length, 2, 'Schritttempo: nur schieben');
});

test('(c) Panzerabwehr erkannt: Spieler mit Werfer (Waffenplatz oder Rucksack), Soldat mit RPG', () => {
  const r = raum(), ks = new KolonnenSystem(r);
  r.lauf.set('p', spieler('bw', 0, 0, { w: { plaetze: [{ art: 'panzerfaust', mag: 1 }] } }));
  r.lauf.set('q', spieler('bw', 0, 0, { inv: { plaetze: [{ id: 'rpg7' }] } }));
  r.lauf.set('o', spieler('bw', 0, 0, { w: { plaetze: [{ art: 'pkm', mag: 50 }] } }));
  assert.equal(ks.panzerabwehr({ sid: 'p' }), true); assert.equal(ks.panzerabwehr({ sid: 'q' }), true); assert.equal(ks.panzerabwehr({ sid: 'o' }), false);
  assert.equal(ks.panzerabwehr({ soldat: { soldat: 'g_s6' } }), true); assert.equal(ks.panzerabwehr({ soldat: { soldat: 'g_s4' } }), false);
  assert.ok(SPRUNG.nahOhne < SPRUNG.nah);
});

test('Gregor „Garage im Safehouse?“: von drinnen kein Außen-Fundort durch die Wand, Möbel und Kiste im selben Haus schon', async () => {
  const { durchWand } = await import('../server/behaelter.mjs');
  const innen = { hausAn: (x) => x < 10 ? 7 : -1 };   // Haus 7 reicht bis x = 10
  const drin = { x: 9, z: 0 }, draussen = { x: 12, z: 0 };
  assert.equal(durchWand(innen, drin, { art: 'garage', x: 11, z: 0 }), true, 'Rolltor-Fundort draußen');
  assert.equal(durchWand(innen, drin, { art: 'safekiste', x: 8, z: 0 }), false, 'Safehouse-Kiste im Haus');
  assert.equal(durchWand(innen, drin, { art: 'kommode', x: 8, z: 0 }), false, 'Möbel');
  assert.equal(durchWand(innen, draussen, { art: 'garage', x: 11, z: 0 }), false, 'von draußen wie bisher');
  assert.equal(durchWand(null, drin, { art: 'garage', x: 11, z: 0 }), false, 'Welt ohne Innenräume');
});

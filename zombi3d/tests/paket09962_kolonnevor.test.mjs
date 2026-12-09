// 0.99.62 Gregor: Kolonnen beider Seiten rücken im Gefecht weiter vor (Feuer und Bewegung), warten nur ohne genug eigene Soldaten und fordern dann Nachschub an
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { KolonnenSystem, SICHERN, NACHSCHUB, SPRUNG } from '../server/kolonne.mjs';
import { bahnVon } from '../server/strassennetz.mjs';

const raum = (soldaten = []) => {
  const trupps = [], funk = [];
  return { trupps, funk, einst: { spielart: 'gefecht' }, lauf: new Map(), clients: [], welt: { kollision: { blockiert: () => false }, meta: null },
    zombies: { zeit: 100, liste: new Map(soldaten.map((z, i) => [i, z])) }, fahr: { aktiv: [] },
    gegner: { front: { x: 0, z: 0 }, trupps, spieler: () => new Map(), funk: (t) => funk.push(t),
      trupp(sp, n, a, h, l, seite, o) { trupps.push({ seite, o, n }); return n; } } };
};
const soldat = (seite, x, z, extra = {}) => ({ soldat: 'g_s4', seite, x, z, ...extra });

test('gesichert: SICHERN.min eigene Soldaten im Umkreis, Feinde/Tote/Gefangene/Aufgesessene zählen nicht', () => {
  const lead = { x: 0, z: 0 }, eigene = Array.from({ length: SICHERN.min - 1 }, (_, i) => soldat('n', i * 5, 0));
  const r = raum([...eigene, soldat('bw', 1, 1), soldat('n', 2, 2, { tot: true }), soldat('n', 3, 3, { gefangen: true }), soldat('n', 4, 4, { reiter: {} }), soldat('n', SICHERN.r + 5, 0)]);
  const ks = new KolonnenSystem(r);
  assert.equal(ks.gesichert({ seite: 'n' }, lead), false);
  r.zombies.liste.set(99, soldat('n', 10, 10)); assert.equal(ks.gesichert({ seite: 'n' }, lead), true);
});

test('Nachschub: Trupp hinter der Kolonne auf der eigenen Seite, folgt dem Fahrzeug, höchstens alle NACHSCHUB.takt s und NACHSCHUB.max mal', () => {
  const r = raum(), ks = new KolonnenSystem(r, () => 0.5), lead = { x: 0, z: 0 }, K = { nr: 1, seite: 'n' };
  ks.feinde = () => [];
  assert.equal(ks.nachschub(K, lead), true); assert.equal(r.trupps.length, 1);
  const o = r.trupps[0].o; assert.ok(o.x * 0.7071 - o.z * 0.7071 > NACHSCHUB.hinten[0] - 1, 'N: nordöstlich hinter der Kolonne ' + JSON.stringify(o));
  assert.equal(r.trupps[0].punkt, lead, 'folgt dem Führungsfahrzeug');
  assert.equal(ks.nachschub(K, lead), false, 'Takt');
  for (let i = 0; i < 5; i++) { r.zombies.zeit += NACHSCHUB.takt + 1; ks.nachschub(K, lead); }
  assert.equal(r.trupps.length, NACHSCHUB.max);
  const B = { nr: 2, seite: 'bw' }; ks.nachschub(B, lead); const ob = r.trupps.at(-1).o;
  assert.ok(ob.x * 0.7071 - ob.z * 0.7071 < -(NACHSCHUB.hinten[0] - 1), 'BW: südwestlich ' + JSON.stringify(ob)); assert.equal(r.funk.length, 1, 'BW-Spieler hören es');
});

test('Kampfphase: Kolonne springt mit genug Infanterie vor, ohne wartet sie und fordert Nachschub an', () => {
  for (const genug of [true, false]) {
    const r = raum(genug ? Array.from({ length: SICHERN.min }, (_, i) => soldat('n', i, 3)) : []), ks = new KolonnenSystem(r, () => 0.5);
    const g = { x: 0, z: 0, w: 0, l: 7, b: 3.5, art: 't80' }, K = { nr: 1, seite: 'n', bahn: bahnVon([[0, 0], [0, 400]]), s: 20, v: 0, phase: 'kampf', glieder: [g], ruhe: 0, steht: 0, abgesessen: true, spaeter: [] };
    g.kolonne = { K, i: 0 }; ks.liste.push(K);
    ks.feinde = () => [{ x: 0, z: 200 }]; ks.bordwaffe = () => true; ks.sieht = () => true; ks.nachschub = function (...a) { this.nachgefragt = (this.nachgefragt ?? 0) + 1; return true; };
    for (let i = 0; i < Math.ceil(SPRUNG.halt[1] / 0.1) + 5 && K.phase === 'kampf'; i++) ks.denken(K, 0.1);
    if (genug) { assert.equal(K.phase, 'fahrt', 'springt'); assert.ok(K.sprungBis >= K.s + SPRUNG.weit[0] - 0.01); assert.ok(!ks.nachgefragt); }
    else { assert.equal(K.phase, 'kampf', 'wartet'); assert.ok(ks.nachgefragt >= 1, 'Nachschub angefordert'); }
  }
});

// 19.12.2026 Geplauder der Soldaten (server/geplauder.mjs, gemeinsam/geplauder.mjs)
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { GeplauderSystem } from '../server/geplauder.mjs';
import { WECHSEL, GP, GP_DATEIEN, gpDatei } from '../gemeinsam/geplauder.mjs';
import { MITGELIEFERT, EN_DATEIEN } from '../gemeinsam/toene.mjs';
import { SEITE } from '../gemeinsam/front.mjs';

function raum({ spielart = 'gefecht', soldaten = [], spieler = [{ id: 'a', x: 0, z: 0 }] } = {}) {
  const liste = new Map(soldaten.map((s, i) => [i, { soldat: true, seite: SEITE.BW, ...s }]));
  const lauf = new Map(spieler.map(s => [s.id, { seite: SEITE.BW, ...s }]));
  const post = new Map(spieler.map(s => [s.id, []]));
  const clients = spieler.filter(s => !s.bot).map(s => ({ sessionId: s.id, send: (n, m) => post.get(s.id).push([n, m]) }));
  return { einst: { spielart }, zombies: { liste }, lauf, clients, post, geplaudert: [] };
}
const laufen = (sys, s, dt = 0.25) => { for (let t = 0; t < s; t += dt) sys.schritt(dt); };

test('Satzliste: Kennungen eindeutig, Arten bekannt, Dateien mitgeliefert (de und en)', () => {
  assert.equal(new Set(WECHSEL.map(w => w[0])).size, WECHSEL.length);
  for (const [, art, z] of WECHSEL) { assert.ok(GP.pause[art], art); assert.ok(z.length >= 2 && z.length <= 3); for (const [de, en] of z) assert.ok(de && en); }
  assert.equal(GP_DATEIEN.length, WECHSEL.reduce((n, w) => n + w[2].length, 0));
  for (const d of GP_DATEIEN) { assert.ok(MITGELIEFERT.includes(d), d); assert.ok(EN_DATEIEN.includes('en_' + d), d); }
  assert.equal(gpDatei(0, 1), 'stimme_gp_p1_1.ogg');
});

test('Aufnahmen liegen im Spiel (de und en, nicht leer)', () => {
  const T = path.join(import.meta.dirname, '..', 'client', 'toene');
  for (const d of GP_DATEIEN) for (const f of [d, 'en_' + d]) assert.ok(fs.statSync(path.join(T, f)).size > 3000, f);
});

test('auf Patrouille: zwei eigene Soldaten nah beim Spieler flüstern, Zeilen nacheinander am Ort des Sprechers', () => {
  const r = raum({ soldaten: [{ x: 5, z: 0 }, { x: 8, z: 2 }] }), sys = new GeplauderSystem(r, () => 0.5);
  laufen(sys, GP.erst - 2); assert.equal(r.geplaudert.length, 0, 'nicht gleich nach dem Beitritt');
  laufen(sys, 20);
  const gp = r.post.get('a').filter(([n]) => n === 'gp').map(([, m]) => m);
  assert.ok(gp.length >= 2, JSON.stringify(gp));
  const nr = gp[0][0]; assert.equal(WECHSEL[nr][1], 'leise'); assert.equal(WECHSEL[nr][2].length, 2, 'mit zwei Sprechern nur Wechsel mit zwei Zeilen');
  assert.deepEqual(gp.slice(0, 2).map(m => m[1]), [0, 1]);
  assert.notDeepEqual(gp[0].slice(2), gp[1].slice(2), 'zwei verschiedene Sprecher');
  laufen(sys, 40); assert.equal(r.post.get('a').filter(([n]) => n === 'gp').length, 2, 'danach Pause (≥ 60 s)');
});

test('kein Geplauder: Zombiespielart, nur ein Soldat, Soldaten zu weit weg, Gegenseite', () => {
  for (const o of [{ spielart: 'zombies', soldaten: [{ x: 3, z: 0 }, { x: 4, z: 0 }] }, { soldaten: [{ x: 3, z: 0 }] }, { soldaten: [{ x: 40, z: 0 }, { x: 42, z: 0 }] },
    { soldaten: [{ x: 3, z: 0, seite: SEITE.N }, { x: 4, z: 0, seite: SEITE.N }] }]) {
    const r = raum(o), sys = new GeplauderSystem(r, () => 0.5); laufen(sys, 120);
    assert.equal(r.geplaudert.length, 0, JSON.stringify(o));
  }
});

test('Feind in der Nähe: Gefechtswechsel; nach dem Gefecht einmal „danach“; Bots reden mit', () => {
  const feind = { x: 100, z: 0, seite: SEITE.N };
  const r = raum({ soldaten: [{ x: 10, z: 0 }, feind], spieler: [{ id: 'a', x: 0, z: 0 }, { id: 'b1', x: 12, z: 3, bot: true }] }), sys = new GeplauderSystem(r, () => 0.3);
  laufen(sys, GP.erst + 25);
  const arten = () => r.geplaudert.filter(m => m[1] === 0).map(m => WECHSEL[m[0]][1]);
  assert.ok(arten().length && arten().every(a => a === 'gefecht'), arten().join());
  for (const z of r.zombies.liste.values()) if (z.seite === SEITE.N) z.tot = true;   // raum() legt Kopien an
  const vorher = arten().length;
  laufen(sys, GP.ruhe + 30);
  const nach = arten().slice(vorher); assert.equal(nach[0], 'danach', nach.join()); assert.equal(nach.filter(a => a === 'danach').length, 1); assert.ok(!nach.includes('gefecht'));
});

test('fällt ein Sprecher, endet der Wechsel', () => {
  const r = raum({ soldaten: [{ x: 5, z: 0 }, { x: 8, z: 2 }] }), sys = new GeplauderSystem(r, () => 0.5);
  laufen(sys, GP.erst + 1.2); assert.equal(r.geplaudert.length, 1);
  for (const z of r.zombies.liste.values()) z.tot = true;
  laufen(sys, 10); assert.equal(r.geplaudert.length, 1);
});

test('drei Sprecher: auch Wechsel mit drei Zeilen; ein Wechsel kommt erst wieder, wenn alle seiner Art dran waren', () => {
  const r = raum({ soldaten: [{ x: 4, z: 0 }, { x: 6, z: 2 }, { x: 7, z: -2 }] }); let k = 0; const sys = new GeplauderSystem(r, () => ((k = (k * 7 + 3) % 11) / 11));
  const leise = WECHSEL.filter(w => w[1] === 'leise').length;
  laufen(sys, GP.erst + leise * 125, 0.5);
  const starts = r.geplaudert.filter(m => m[1] === 0).map(m => m[0]);
  assert.ok(starts.length >= leise, `${starts.length} Wechsel`);
  assert.equal(new Set(starts.slice(0, leise)).size, leise, 'erst alle, dann Wiederholung');
  assert.ok(r.geplaudert.some(m => m[1] === 2), 'p1 mit drei Zeilen');
});

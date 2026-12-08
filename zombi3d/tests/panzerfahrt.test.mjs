// 0.58.0 Panzer der Posten fahren vor: freier Weg, Marder rückt bei Zombies vor und kehrt zurück, Hindernis wandert mit, Spieler im Weg halten ihn auf.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { welt } from './hilfe.mjs';
import { ausOptionen } from '../server/einstellungen.mjs';
import { ZombieSystem } from '../server/zombies.mjs';
import { Militaer } from '../server/militaer.mjs';
import { FAHRT } from '../gemeinsam/panzerfahrt.mjs';

function raum() {
  const einst = ausOptionen({ zombies_grund: 0, zombies_je_spieler: 0, horde_je_spieler: 0, mil_panzer: true });
  const r = { welt, einst, zombies: new ZombieSystem({ welt, einst, rnd: () => 0.5 }), lauf: new Map(), nachrichten: [] };
  r.zombies.nachschubAn = false; r.broadcast = (a, d) => r.nachrichten.push([a, d]); r.fahr = { laerm() {} };
  r.militaer = new Militaer(r, () => 0.5); return r;
}
const sim = (r, s, jede) => { for (let i = 0; i < Math.round(s / 0.05); i++) { r.militaer.zeit = (r.militaer.zeit ?? 0) + 0.05; for (const f of r.militaer.marder) r.militaer.fahrtSchritt(f, 0.05); jede?.(); } };
const zombies = (r, f, n) => Array.from({ length: n }, (_, i) => r.zombies.spawn(f.x - 60 + i, f.z + 50));

test('jeder Marder hat einen freien Weg von mindestens 8 m', () => {
  const r = raum();
  for (const f of r.militaer.marder) { const w = r.militaer.wegSuchen(f); assert.ok(w.l >= 8 && w.l <= FAHRT.marder.weit, String(w.l)); }
});

test('Marder: rückt bei 5 Zombies vor, Kollision wandert mit, fährt ohne Ziele zurück', () => {
  const r = raum(), M = r.militaer, f = M.marder[1], H = { ...f.heim };
  r.lauf.set('a', { x: H.x + 60, z: H.z + 60 });
  const zs = zombies(r, H, FAHRT.marder.ab - 1); sim(r, 8); assert.equal(f.fahrt.zustand, 'heim', 'zu wenige');
  zs.push(r.zombies.spawn(H.x - 40, H.z + 40)); sim(r, 16);
  assert.equal(f.fahrt.zustand, 'halt'); const weit = Math.hypot(f.x - H.x, f.z - H.z); assert.ok(Math.abs(weit - f.fahrt.weg.l) < 0.1, String(weit));
  const k = welt.grenze.kasten[f.kiste]; assert.ok(welt.grenze.zu(k.cx, k.cz, 0.3), 'Hindernis am neuen Platz');
  assert.ok(r.nachrichten.some(([a]) => a === 'milf'));
  r.zombies.liste.clear(); sim(r, 40);
  assert.equal(f.fahrt.zustand, 'heim'); assert.ok(Math.hypot(f.x - H.x, f.z - H.z) < 1e-6 && Math.abs(f.w - H.w) < 1e-6);
  M.neuStart();
});

test('Marder: ein Spieler im Weg hält ihn auf', () => {
  const r = raum(), M = r.militaer, f = M.marder[1], H = { ...f.heim }, weg = M.wegSuchen(f);
  const s = { x: H.x + Math.sin(weg.th) * 12, z: H.z + Math.cos(weg.th) * 12 }; r.lauf.set('a', s);
  zombies(r, H, 6); let nah = Infinity; sim(r, 20, () => { nah = Math.min(nah, Math.hypot(f.x - s.x, f.z - s.z)); });
  assert.ok(nah > 3, String(nah)); M.neuStart();
});

test('0.58.0 Superuser: Uhrzeit 7:00 oder 20:00 stellen', async () => {
  const { befehl } = await import('../server/superuser.mjs'); const { Tageszeit } = await import('../server/tageszeit.mjs');
  const einst = ausOptionen({}), zeit = new Tageszeit(einst), n = [], r = { einst, zeit, lauf: new Map([['a', { su: true }]]), broadcast: a => n.push(a) };
  assert.match(befehl(r, { sessionId: 'a' }, { befehl: 'uhrzeit', ziel: 20 }), /20:00/); assert.ok(Math.abs(zeit.stunde() - 20) < 0.01); assert.deepEqual(n, ['zeit']);
  befehl(r, { sessionId: 'a' }, { befehl: 'uhrzeit', ziel: 7 }); assert.ok(Math.abs(zeit.stunde() - 7) < 0.01);
  assert.match(befehl(r, { sessionId: 'a' }, { befehl: 'uhrzeit', ziel: 13 }), /nicht/);
});

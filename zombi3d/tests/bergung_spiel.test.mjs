// 10.12. Bergung im echten Spiel: zwei Soldaten von Seite N gehen zum Toten und legen den Sack an den Straßenrand.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { Client } from '@colyseus/sdk';
import { matchMaker } from '@colyseus/core';
import { starte } from '../server/index.mjs';
import { begrenzungZuruecksetzen } from '../server/superuser.mjs';
import { GEGNER } from '../gemeinsam/gegner.mjs';
import { ZOMBIE_TYPEN } from '../gemeinsam/regeln.mjs';
import { freierPort, bis, offenerPlatz } from './hilfe.mjs';

async function spiel(f) {
  begrenzungZuruecksetzen();
  const port = await freierPort(), s = await starte({ port, leise: true, optionen: { spielart: 'gefecht', zombies_grund: 0, menschen: 0, afk_sekunden: 0, vertretung: 0, superuser_passwort: 'richtig-geheim' } });
  try {
    s.einstellungenAnwenden({ spielart: { art: 'gefecht' }, superuserPasswort: 'richtig-geheim' });
    const c = new Client(`http://127.0.0.1:${port}`), a = await c.create('zombi3d', { name: 'Anna', testzugang: 'richtig-geheim' }), post = []; a.onMessage('*', (t, m) => post.push([t, m]));
    await bis(() => a.state?.spieler?.has(a.sessionId));
    const raum = matchMaker.getLocalRoomById(a.roomId), l = raum.lauf.get(a.sessionId); raum.takten = () => {};
    const o = offenerPlatz(30); Object.assign(l, { x: o.x, z: o.z, ebene: 0, schutzT: 0 });
    const lauf = s2 => { for (let t = 0; t < s2; t += 0.05) raum.schritt(0.05); };
    await f({ raum, l, a, o, post, lauf, id: a.sessionId });
  } finally { await s.gracefullyShutdown(false).catch(() => {}); }
}
test('Bergung im Spiel: Trupp geht hin, kniet, Leiche weg, Sack liegt', () => spiel(async ({ raum, l, o, post, lauf }) => {
  l.x = o.x; l.z = o.z - 200; l.suUnsterblich = true; raum.einst.truppen.bergen = true; raum.einst.truppen.einschlag = 0; raum.gegner.t = 1e9;
  const art = ZOMBIE_TYPEN.indexOf(Object.keys(GEGNER).find(k => !k.startsWith('b_') && GEGNER[k].waffe === 'ak'));
  const [q, a, b] = [[0, 0], [10, 0], [-10, 0]].map(([x, z]) => raum.zombies.spawn(o.x + x, o.z + z, art, 0, {}, 0));
  assert.equal(a.seite, 'n'); raum.zombies.treffer(q, 999, o.x, o.z, null); assert.ok(q.tot);
  lauf(100);
  assert.ok(!raum.zombies.liste.has(q.id), 'Leiche geborgen: ' + JSON.stringify([q.ruhig, q.geborgen, a.x - q.x, b.x - q.x, !!a.bergen]));
  assert.equal(raum.bergung.saecke.length, 1); await bis(() => post.some(([t]) => t === 'sack'));
}));

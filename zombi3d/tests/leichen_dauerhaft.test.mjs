// 20.12. Gregor: Tote bleiben in Geretsried und Königsdorf dauerhaft liegen (server/leichen.mjs); andere Level: wie bisher (Liegezeit, 60 Leichen).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { Client } from '@colyseus/sdk';
import { matchMaker } from '@colyseus/core';
import { starte } from '../server/index.mjs';
import { begrenzungZuruecksetzen } from '../server/superuser.mjs';
import { LEICHEN_DAUER, leichenBleiben } from '../server/leichen.mjs';
import { LEICHEN_MAX } from '../server/zombies.mjs';
import { BergungSystem, BERGUNG } from '../server/bergung.mjs';
import { freierPort, bis, offenerPlatz } from './hilfe.mjs';

async function spiel(f) {
  begrenzungZuruecksetzen();
  const port = await freierPort(), s = await starte({ port, leise: true, optionen: { spielart: 'gefecht', zombies_grund: 0, menschen: 0, afk_sekunden: 0, vertretung: 0, superuser_passwort: 'richtig-geheim' } });
  try {
    s.einstellungenAnwenden({ spielart: { art: 'gefecht' }, superuserPasswort: 'richtig-geheim' });
    const c = new Client(`http://127.0.0.1:${port}`), a = await c.create('zombi3d', { name: 'Anna', testzugang: 'richtig-geheim' });
    await bis(() => a.state?.spieler?.has(a.sessionId));
    const raum = matchMaker.getLocalRoomById(a.roomId), l = raum.lauf.get(a.sessionId); raum.takten = () => {};
    const o = offenerPlatz(30); Object.assign(l, { x: o.x, z: o.z, ebene: 0, schutzT: 0 });
    await f({ raum, l, o, lauf: s2 => { for (let t = 0; t < s2; t += 0.05) raum.schritt(0.05); } });
  } finally { await s.gracefullyShutdown(false).catch(() => {}); }
}
const leichen = (raum, n, o) => { for (let i = 0; i < n; i++) { const z = raum.zombies.spawn(o.x + 8 + (i % 20), o.z + 8 + Math.floor(i / 20), 0, 0, {}, 0); z.lp = 0; raum.zombies.treffer(z, 999, o.x, o.z, null); } };

test('leichenBleiben: nur Geretsried und Königsdorf', () => {
  assert.ok(leichenBleiben({ level: 'geretsried' }) && leichenBleiben({ level: 'koenigsdorf' })); assert.ok(!leichenBleiben({ level: 'anderes' }) && !leichenBleiben({}));
  assert.equal(LEICHEN_DAUER.max, 300); assert.equal(LEICHEN_DAUER.saecke, 300);
});

test('Königsdorf/Geretsried: Leichen verschwinden nicht, Obergrenze 300 (älteste zuerst); anderes Level: Liegezeit und 60', () => spiel(async ({ raum, o, lauf }) => {
  raum.einst.level = 'koenigsdorf'; raum.einst.leicheS = 5;
  leichen(raum, 320, o);
  const tote = () => [...raum.zombies.liste.values()].filter(z => z.tot);
  assert.equal(tote().length, LEICHEN_DAUER.max, 'auf 300 begrenzt');
  assert.ok(Math.min(...tote().map(z => z.totNr)) > 20, 'die ältesten 20 sind weg');
  lauf(20); assert.equal(tote().length, LEICHEN_DAUER.max, 'nach 20 s (Liegezeit 5 s) noch alle da');
  // Messung: Server-Takt mit 300 Leichen
  const t0 = process.hrtime.bigint(); for (let i = 0; i < 200; i++) raum.schritt(0.05); const ms = Number(process.hrtime.bigint() - t0) / 1e6 / 200;
  const t1 = process.hrtime.bigint(); for (let i = 0; i < 200; i++) raum.zombiesAbgleichen(); const ab = Number(process.hrtime.bigint() - t1) / 1e6 / 200;
  console.log(`[Messung] 300 Leichen: raum.schritt ${ms.toFixed(2)} ms/Takt, zombiesAbgleichen ${ab.toFixed(3)} ms`);
  assert.ok(ms < 25, 'Takt bleibt billig: ' + ms);
  raum.einst.level = 'geretsried'; lauf(10); assert.equal(tote().length, LEICHEN_DAUER.max, 'Geretsried ebenso');
  raum.einst.level = 'sonstwo'; lauf(6); assert.equal(tote().length, 0, 'anderes Level: nach der Liegezeit weg');
  leichen(raum, 80, o); assert.equal(tote().length, LEICHEN_MAX, 'anderes Level: 60');
}));

test('Säcke: in Geretsried/Königsdorf bis 300, sonst 40', () => {
  const mk = level => { const raum = { einst: { spielart: 'gefecht', level }, zombies: { liste: new Map() }, lauf: new Map(), welt: { meta: { halbe: 500 }, kollision: { blockiert: () => false }, innen: null, strassen: [] }, broadcast() {} }; return new BergungSystem(raum); };
  const a = mk('geretsried'); for (let i = 0; i < 320; i++) a.ablegen({ x: i * 3, z: 0, blick: 0 }); assert.equal(a.saecke.length, 300);
  const b = mk('sonstwo'); for (let i = 0; i < 60; i++) b.ablegen({ x: i * 3, z: 0, blick: 0 }); assert.equal(b.saecke.length, BERGUNG.max);
});

// Schusswaffen über das echte Netz (zwei SDK-Clients): Startbestand, Schuss trifft/tötet, Marker, 'sp' nur an andere, Waffenwechsel, Kiste, Nachladen.
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { Client } from '@colyseus/sdk';
import { matchMaker } from '@colyseus/core';
import { starte } from '../server/index.mjs';
import { freierPort, bis, warte, offenerPlatz, welt } from './hilfe.mjs';

let server, url;
before(async () => { const port = await freierPort(); url = `http://127.0.0.1:${port}`; server = await starte({ port, leise: true, optionen: { zombies_grund: 0, zombies_je_spieler: 0, horde_je_spieler: 0 } }); });
after(async () => { await server.gracefullyShutdown(false).catch(() => {}); });

async function eintreten(name, mit = null) {
  const c = new Client(url), raum = mit ? await c.joinById(mit.roomId, { name }) : await c.create('zombi3d', { name });
  raum.nachr = { waffen: [], marker: [], sp: [], nachladen: [], zt: [], meldung: [], inv: [], bzAlle: [], bdAlle: [], bz: [], bd: [], fund: [], aktion: [], aktionEnde: [] };
  for (const k of Object.keys(raum.nachr)) raum.onMessage(k, m => raum.nachr[k].push(m));
  await bis(() => raum.state?.spieler?.has(raum.sessionId));
  return raum;
}
const serverRaum = r => matchMaker.getLocalRoomById(r.roomId);
const eye = (raum, l) => [l.x, raum.welt.gelaende.hoeheAn(l.x, l.z) + 1.5, l.z];

test('Start: Pistole mit 15 im Magazin + 2 Magazine Vorrat (als Munitionsgegenstand im Inventar), Bestand kommt als Nachricht', async () => {
  const a = await eintreten('Anna');
  assert.ok(await bis(() => a.nachr.waffen.length > 0, 2000), 'Nachricht waffen');
  const w = a.nachr.waffen.at(-1); assert.equal(w.a, 1); assert.deepEqual(w.p, [['pistole', 15], null]); assert.equal(w.m.pistole, 30);
  assert.ok(a.state.kisteX !== 0 || a.state.kisteZ !== 0, 'Platz der Safehouse-Kiste');
  assert.equal(a.state.spieler.get(a.sessionId).waffe, 1);
  await a.leave();
});

test('Schuss über das Netz tötet Zombie (3 Rumpftreffer), Marker nur für den Schützen, sp nur für den Mitspieler, Waffenwechsel im State', async () => {
  const a = await eintreten('Schütze'), b = await eintreten('Zeuge', a), raum = serverRaum(a), l = raum.lauf.get(a.sessionId), lb = raum.lauf.get(b.sessionId), o = offenerPlatz(20);
  raum.zombies.nachschubAn = false; raum.zombies.liste.clear(); l.x = o.x; l.z = o.z; lb.x = o.x + 4; lb.z = o.z; l.schutzT = lb.schutzT = 99;
  const z = raum.zombies.spawn(o.x, o.z + 10, 0); z.steht = true; z.wechsel = 999;
  const hz = (hoch) => { const ey = eye(raum, l), gy = welt.gelaende.hoeheAn(z.x, z.z) + hoch; return [...ey, z.x - ey[0], gy - ey[1], z.z - ey[2], 1, 0]; };
  for (let i = 0; i < 3; i++) {
    z.x = o.x; z.z = o.z + 10; z.taumelT = 0; z.ziel = null; z.reakT = 99;
    a.send('schuss', hz(1.1)); assert.ok(await bis(() => z.lp <= Math.max(0, 100 - 34 * (i + 1)) + 1e-9, 2000), 'Treffer ' + (i + 1) + ': ' + z.lp);
    await warte(520);   // Feuerpause 0,45 s
  }
  assert.ok(z.tot, 'tot nach drei Treffern');
  assert.ok(a.nachr.marker.length >= 3 && a.nachr.marker.at(-1)[1] === 1, 'Treffermarker mit Tötung');
  assert.equal(b.nachr.marker.length, 0, 'Marker nur für den Schützen');
  assert.equal(a.nachr.sp.length, 0, 'der Schütze bekommt kein sp');
  assert.ok(await bis(() => b.nachr.sp.length === 3, 2000), 'der Mitspieler sieht drei Schüsse');
  assert.equal(b.nachr.sp[0][0], a.sessionId); assert.equal(b.nachr.sp[0][1], 1, 'Waffe Pistole'); assert.equal(b.nachr.sp[0][2].length, 4); assert.equal(b.nachr.sp[0][3], 0, 'ohne Schalldämpfer: Flag 0');
  assert.ok(b.nachr.zt.length >= 3 && [6, 7].includes(b.nachr.zt[0].length), 'zt mit Höhe, Zone, Nummer (und Flugrichtung für den Blutspritzer)');
  // Waffenwechsel: auf Faust und zurück
  a.send('waffe', 0); assert.ok(await bis(() => b.state.spieler.get(a.sessionId).waffe === 0, 2000), 'Faust');
  a.send('waffe', 2); await warte(200); assert.equal(l.w.aktiv, 0, 'Platz 2 ist leer: kein Wechsel');
  a.send('waffe', 1); assert.ok(await bis(() => b.state.spieler.get(a.sessionId).waffe === 1, 2000));
  await a.leave(); await b.leave();
});

test('Nachladen über das Netz (Waffenplatz 2 aus dem Inventar), Flag im State', async () => {
  const a = await eintreten('Nachlader'), raum = serverRaum(a), l = raum.lauf.get(a.sessionId);
  raum.zombies.nachschubAn = false; raum.zombies.liste.clear();
  l.inv.hinzu('schrot', 1, 6); a.send('ausruesten', l.inv.plaetze.findIndex(p => p.id === 'schrot'));
  assert.ok(await bis(() => l.w.plaetze[1]?.art === 'schrot', 2000), 'Schrotflinte auf Platz 2'); l.w.munition.schrot = 12;
  a.send('waffe', 2); await warte(100); l.w.plaetze[1].mag = 2; l.w.feuerT = 0;
  a.send('nachladen'); assert.ok(await bis(() => a.nachr.nachladen.at(-1) === 4, 2000), 'Nachladen 4 s'); assert.ok(l.w.nachladenT > 3);
  assert.ok(await bis(() => a.state.spieler.get(a.sessionId).flags & 2, 2000), 'Nachladen-Flag im State');
  await a.leave();
});

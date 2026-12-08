// Zwei SDK-Clients gegen den echten Server: Zombies im Sichtfilter, Schlag tötet, Zubodengehen, Wiederbeleben (E halten), Neustart.
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { Client } from '@colyseus/sdk';
import { matchMaker } from '@colyseus/core';
import { starte } from '../server/index.mjs';
import { ZOMBIE_TYPEN } from '../gemeinsam/regeln.mjs';
import { freierPort, bis, warte, offenerPlatz, welt } from './hilfe.mjs';

let server, url;
before(async () => { const port = await freierPort(); url = `http://127.0.0.1:${port}`; server = await starte({ port, leise: true, optionen: { zombies_grund: 6, zombies_je_spieler: 0, horde_je_spieler: 0 } }); });
after(async () => { await server.gracefullyShutdown(false).catch(() => {}); });

async function eintreten(name, mit = null) {
  const c = new Client(url);
  const raum = mit ? await c.joinById(mit.roomId, { name }) : await c.create('zombi3d', { name });
  await bis(() => raum.state?.spieler?.has(raum.sessionId));
  return raum;
}
const serverRaum = r => matchMaker.getLocalRoomById(r.roomId);
const stell = (r, lauf, x, z) => { lauf.x = x; lauf.z = z; };   // Spieler an eine offene Stelle setzen

test('Zombies kommen im Sichtfilter an, Zahl stimmt, nur gültige Typen', async () => {
  const a = await eintreten('Anna');
  assert.ok(await bis(() => a.state.zombieZahl === 6 && a.state.zombies.size > 0, 8000), 'Zombies da: ' + a.state.zombieZahl + '/' + a.state.zombies.size);
  a.state.zombies.forEach(z => { assert.ok(z.typ < ZOMBIE_TYPEN.length && z.lp <= 20); });
  await a.leave();
});

test('Schlag trifft Zombie im Kegel, vier Schläge töten ihn (Sterbe-Anim), Abklingzeit zählt', async () => {
  const a = await eintreten('Schläger'), raum = serverRaum(a), lauf = raum.lauf.get(a.sessionId), o = offenerPlatz(8);
  raum.zombies.nachschubAn = false; raum.zombies.liste.clear();
  stell(a, lauf, o.x, o.z); lauf.blick = 0;
  const z = raum.zombies.spawn(o.x, o.z + 1.3, 0); z.steht = true; z.wechsel = 999; z.reakT = 99;
  const sz = () => a.state.zombies.get(z.id);
  assert.ok(await bis(() => sz(), 3000), 'Zombie im State');
  a.send('schlag', 0); assert.ok(await bis(() => z.lp === 75, 2000), 'erster Treffer: 25 Schaden');
  a.send('schlag', 0); await warte(150); assert.equal(z.lp, 75, 'Abklingzeit: zweiter Schlag sofort wirkungslos');
  for (let i = 0; i < 3; i++) { await warte(700); z.x = o.x; z.z = o.z + 1.3; z.taumelT = 0; a.send('schlag', 0); await bis(() => z.lp <= 75 - 25 * (i + 1), 1500); }
  assert.ok(z.tot, 'tot');
  assert.ok(await bis(() => sz()?.anim === 4, 2000), 'Sterbe-Animation im Netz (Index 4)');
  await a.leave();
});

test('am Boden: liegt (anim boden), Mitspieler hält E 4 s und belebt mit 30 % LP wieder, Neustart nach Ablauf', async () => {
  const a = await eintreten('Anna'), b = await eintreten('Bernd', a), raum = serverRaum(a);
  raum.zombies.nachschubAn = false; raum.zombies.liste.clear();
  const la = raum.lauf.get(a.sessionId), lb = raum.lauf.get(b.sessionId), o = offenerPlatz(8);
  stell(a, la, o.x, o.z); stell(b, lb, o.x + 1.2, o.z);
  assert.ok(await bis(() => a.state.spieler.size === 2 && b.state.spieler.size === 2));
  raum.spielerGetroffen(a.sessionId, 100);
  const pa = b.state.spieler.get(a.sessionId);
  assert.ok(await bis(() => pa.anim === 'boden' && pa.lp === 0, 2000), 'Anna liegt');
  lb.inv.hinzu('medikit', 1);
  const t0 = Date.now(); let n = 0;
  while (Date.now() - t0 < 5500 && pa.anim === 'boden') { b.send('helfen', 1); await warte(300); n++; }
  assert.ok(await bis(() => pa.anim !== 'boden', 2000), 'wiederbelebt');
  assert.equal(pa.lp, 30);
  const dauer = (Date.now() - t0) / 1000; assert.ok(dauer >= 3.7 && dauer < 6, 'Dauer ≈ 4 s: ' + dauer);
  // Anna erneut zu Boden, Bernd hilft nicht → nach 60 s (hier verkürzt über untenSek) die Frage, Anna wählt den Neustart
  raum.spielerGetroffen(b.sessionId, 100); raum.spielerGetroffen(a.sessionId, 100);   // Schutz nach dem Beleben: Anna noch geschützt
  la.schutzT = 0; raum.spielerGetroffen(a.sessionId, 100);
  assert.ok(la.unten && lb.unten);
  la.untenSek = 59.5;
  assert.ok(await bis(() => a.state.spieler.get(a.sessionId).frage === 1, 3000), 'Frage im Zustand'); assert.ok(la.unten, 'kein Zwang');
  a.send('neustartWahl', 'neustart');
  assert.ok(await bis(() => !la.unten && la.lp === 100, 3000), 'Neustart mit vollen LP');
  assert.ok(la.x === welt.start[la.platz % welt.start.length].x, 'am Startplatz (Safehouse)');
  await a.leave(); await b.leave();
});

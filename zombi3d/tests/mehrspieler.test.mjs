// Zwei SDK-Clients gegen den echten Server: verbinden, laufen, gegenseitig sehen, Wand blockiert.
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { Client } from '@colyseus/sdk';
import { starte } from '../server/index.mjs';
import { matchMaker } from '@colyseus/core';
import { freierPort, bis, warte, welt, offenerPlatz } from './hilfe.mjs';
import { TEMPO_GEHEN, KOERPER_RADIUS, HELDEN } from '../gemeinsam/regeln.mjs';

let server, port, url;
before(async () => { port = await freierPort(); url = `http://127.0.0.1:${port}`; server = await starte({ port, leise: true, optionen: { zombies_grund: 0, zombies_je_spieler: 0, horde_je_spieler: 0 } }); });
after(async () => { await server.gracefullyShutdown(false).catch(() => {}); });

const cm = v => v / 100;
async function eintreten(name, mit = null) {   // mit = anderer Raum: demselben Raum beitreten, sonst neuen Raum anlegen (Tests bleiben getrennt)
  const c = new Client(url);
  const raum = mit ? await c.joinById(mit.roomId, { name }) : await c.create('zombi3d', { name });
  await bis(() => raum.state?.spieler?.has(raum.sessionId));
  return raum;
}
async function laufen(raum, n0, dx, dz, s, stuecke) {   // sendet Stücke zu 50 ms in Echtzeit
  for (let i = 0; i < stuecke; i++) { raum.send('e', [n0 + i, dx, dz, s, 0.05, 0]); await warte(50); }
  return n0 + stuecke;
}

test('Info-Seite, Client-Dateien, Weltdaten werden ausgeliefert', async () => {
  const info = await (await fetch(url + '/info')).json();
  assert.equal(info.spiel, 'Zombi3D');
  assert.equal((await fetch(url + '/index.html')).status, 200);
  assert.equal((await fetch(url + '/welt/meta.json')).status, 200);
  assert.equal((await fetch(url + '/gemeinsam/kollision.mjs')).status, 200);
  assert.equal((await fetch(url + '/vendor/colyseus.js')).status, 200);
  assert.equal((await fetch(url + '/assets/gibtsnicht.glb')).status, 404);
});

test('zwei Clients: Startplätze verschieden, sehen sich, Namen kommen an', async () => {
  const a = await eintreten('Anna'), b = await eintreten('<b>Bernd</b>', a);
  assert.ok(await bis(() => a.state.spieler.size === 2 && b.state.spieler.size === 2), 'beide sehen beide');
  assert.equal(a.state.anzahl, 2);
  const pa = a.state.spieler.get(a.sessionId), pb = a.state.spieler.get(b.sessionId);
  assert.equal(pa.name, 'Anna'); assert.equal(pb.name, 'bBernd/b');   // Spitzklammern entfernt
  assert.ok(!pb.name.includes('<'));
  assert.ok(Math.hypot(pa.x - pb.x, pa.z - pb.z) > 100, 'mindestens 1 m Abstand');
  assert.equal(pa.figur, HELDEN[0], 'Vorgabe: erste wählbare Figur (Susi)');
  await a.leave(); await b.leave();
});

test('Laufen: Tempo stimmt, seq wird bestätigt, der andere sieht die Bewegung', async () => {
  const a = await eintreten('A'), b = await eintreten('B', a);
  await bis(() => b.state.spieler.size === 2);
  const pa = a.state.spieler.get(a.sessionId), vonB = b.state.spieler.get(a.sessionId);
  const x0 = cm(pa.x), z0 = cm(pa.z);
  // Straße verläuft schräg: in eine Richtung laufen, die frei ist (Weg ausprobieren)
  const t0 = Date.now();
  const n = await laufen(a, 1, 1, 0, 0, 20);   // 1 s gehen nach Osten (oder bis zur Wand)
  await bis(() => pa.seq >= n - 1);
  const dt = (Date.now() - t0) / 1000;
  const weg = Math.hypot(cm(pa.x) - x0, cm(pa.z) - z0);
  assert.ok(weg <= TEMPO_GEHEN * 1.1 + 0.2, 'nicht schneller als erlaubt: ' + weg);
  assert.ok(pa.seq >= n - 1, 'seq bestätigt');
  assert.equal(pa.anim === 'gehen' || pa.anim === 'stehen', true);
  assert.ok(await bis(() => Math.abs(vonB.x - pa.x) <= 30), 'B sieht dieselbe Position wie A (±30 cm)');
  await a.leave(); await b.leave();
});

test('Rennen ist schneller als Gehen, Wand hält auf', async () => {
  const a = await eintreten('R'), lauf = matchMaker.getLocalRoomById(a.roomId).lauf.get(a.sessionId), o = offenerPlatz(10);
  lauf.x = o.x; lauf.z = o.z;   // der Start liegt in der Kirche (Möbel, Wände): für den Lauftest auf freies Feld setzen
  await bis(() => Math.abs(cm(a.state.spieler.get(a.sessionId).x) - o.x) < 0.5);
  const pa = a.state.spieler.get(a.sessionId), x0 = cm(pa.x), z0 = cm(pa.z);
  let n = await laufen(a, 1, 0, 1, 1, 20);   // 1 s rennen nach Süden
  await bis(() => pa.seq >= n - 1);
  const rennen = Math.hypot(cm(pa.x) - x0, cm(pa.z) - z0);
  assert.ok(rennen <= 7.5);
  // 10 s gegen Norden-Westen rennen: bleibt in der Karte (Rand) und nie in einem Haus
  for (let r = 0; r < 4; r++) n = await laufen(a, n, -1, -1, 1, 20);
  await bis(() => pa.seq >= n - 1);
  assert.ok(!welt.kollision.blockiert(cm(pa.x), cm(pa.z), KOERPER_RADIUS - 0.02, 0, { nied: true }), 'nicht in Wand/Haus');   // nied: niedrige Büsche dürfen Spieler durchqueren
  await a.leave();
});

test('Sichtfilter: weit entfernte Spieler werden nicht gesendet', async () => {
  const { SpielRaum } = await import('../server/raum.mjs');
  const alt = SpielRaum.einstellungen.sichtRadius; SpielRaum.einstellungen.sichtRadius = 0.001;
  try {
    const a = await eintreten('X'), b = await eintreten('Y', a);
    await warte(400);
    assert.equal(a.state.spieler.size, 1, 'A sieht nur sich selbst'); assert.equal(a.state.anzahl, 2, 'Zahl stimmt trotzdem');
    SpielRaum.einstellungen.sichtRadius = 400;
    assert.ok(await bis(() => a.state.spieler.size === 2), 'nach Vergrößern sichtbar');
    await a.leave(); await b.leave();
  } finally { SpielRaum.einstellungen.sichtRadius = alt; }
});

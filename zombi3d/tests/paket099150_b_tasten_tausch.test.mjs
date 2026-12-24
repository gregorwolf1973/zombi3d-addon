// 0.99.150 Paket B: Tastenbelegung (Umbelegen, Doppelbelegung, Standard) und Tauschfenster-Server ('tausch' bei vollem Inventar)
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { Client } from '@colyseus/sdk';
import { matchMaker } from '@colyseus/core';
import { starte } from '../server/index.mjs';
import { freierPort, bis, warte, offenerPlatz } from './hilfe.mjs';
import { AKTIONEN, aktionenVon, tasteVon, zuweisen, tastenStandard, hinweisUmschreiben, tastenName, tasteName, tasteGelernt, beiTastenNamen } from '../client/tastenbelegung.mjs';

test('Tastenbelegung: Standard, Umbelegen, Doppelbelegung und feste Tasten werden abgewiesen, Hinweise folgen der Belegung', () => {
  tastenStandard(); tasteGelernt({ code: 'KeyY', key: 'y' }); tasteGelernt({ code: 'KeyZ', key: 'z' });   // US-Tastatur, unabhängig von der Sprache des Rechners
  assert.equal(tasteVon('aufheben'), 'KeyE'); assert.deepEqual(aktionenVon('KeyR'), ['nachladen']); assert.equal(hinweisUmschreiben('E: Tür öffnen'), 'E: Tür öffnen');
  assert.equal(new Set(AKTIONEN.map(a => a.id)).size, AKTIONEN.length, 'Aktions-IDs eindeutig');
  assert.equal(zuweisen('aufheben', 'KeyW'), 'Diese Taste ist fest belegt'); assert.equal(zuweisen('aufheben', 'Tab'), 'Diese Taste ist fest belegt');
  assert.match(zuweisen('aufheben', 'KeyR'), /^Schon belegt: Nachladen/); assert.equal(tasteVon('aufheben'), 'KeyE', 'abgewiesen: unverändert');
  // 12.12. KeyY gehört jetzt dem Fernglas – umbelegt wird auf die freie Taste 8
  assert.match(zuweisen('aufheben', 'KeyY'), /^Schon belegt: Fernglas/);
  assert.equal(zuweisen('aufheben', 'Digit8'), ''); assert.equal(tasteVon('aufheben'), 'Digit8');
  assert.deepEqual(aktionenVon('KeyE'), [], 'alte Taste frei'); assert.deepEqual(aktionenVon('Digit8'), ['aufheben']);
  assert.equal(hinweisUmschreiben('E: Tür öffnen · X: Brett'), '8: Tür öffnen · X: Brett');
  assert.equal(zuweisen('nachladen', 'KeyE'), '', 'frei gewordene Taste ist neu belegbar');
  assert.equal(zuweisen('zweit', 'Digit9'), ''); assert.equal(tastenName('Digit9'), '9'); assert.equal(tastenName('KeyY'), 'Y');
  tastenStandard(); assert.equal(tasteVon('aufheben'), 'KeyE'); assert.equal(tasteVon('nachladen'), 'KeyR');
});

// 12.12. Gregor: Hinlegen liegt auf KeyZ = Y der deutschen Tastatur – angezeigt wird der Buchstabe der eigenen Tastatur
test('Tastennamen folgen der Tastatur: KeyZ heißt auf QWERTZ „Y“, Beobachter erfahren den Wechsel', () => {
  tastenStandard(); let n = 0; beiTastenNamen(() => n++);
  tasteGelernt({ code: 'KeyZ', key: 'z' }); tasteGelernt({ code: 'KeyY', key: 'y' }); const vorher = n;
  assert.equal(tasteName('hinlegen'), 'Z', 'US-Tastatur');
  tasteGelernt({ code: 'KeyZ', key: 'y' }); tasteGelernt({ code: 'KeyY', key: 'Z' });
  assert.equal(tasteName('hinlegen'), 'Y', 'deutsche Tastatur'); assert.equal(tastenName('KeyY'), 'Z'); assert.equal(n, vorher + 2, 'Beobachter je Wechsel');
  tasteGelernt({ code: 'KeyZ', key: 'y' }); assert.equal(n, vorher + 2, 'gleiche Taste: kein Aufruf');
  tasteGelernt({ code: 'KeyQ', key: '@', altKey: true }); tasteGelernt({ code: 'Digit1', key: '1' }); tasteGelernt({ code: 'KeyE', key: 'Dead' });
  assert.equal(tastenName('KeyQ'), 'Q'); assert.equal(tastenName('KeyE'), 'E'); assert.equal(tastenName('Digit1'), '1');
  tasteGelernt({ code: 'KeyZ', key: 'z' }); tasteGelernt({ code: 'KeyY', key: 'y' });
});

let server, url;
before(async () => { const port = await freierPort(); url = `http://127.0.0.1:${port}`; server = await starte({ port, leise: true, optionen: { zombies_grund: 0, zombies_je_spieler: 0, horde_je_spieler: 0, menschen: 0 } }); });
after(async () => { await server.gracefullyShutdown(false).catch(() => {}); });

test('Tausch bei vollem Inventar: Boden → Inventar, Reichweite und ungültige Ziele ändern nichts', async () => {
  const c = new Client(url), a = await c.create('zombi3d', { name: 'Tauscher' }), meld = [];
  a.onMessage('meldung', m => meld.push(m)); a.onMessage('*', () => {});
  await bis(() => a.state?.spieler?.has(a.sessionId));
  const raum = matchMaker.getLocalRoomById(a.roomId), l = raum.lauf.get(a.sessionId), o = offenerPlatz(10);
  raum.zombies.nachschubAn = false; raum.zombies.liste.clear(); l.x = o.x; l.z = o.z; l.schutzT = 99; l.blick = Math.PI / 2;
  while (l.inv.hinzu('benzin', 99) > 0);
  const n0 = l.inv.zaehle('benzin'), fund = raum.boden.legeHin({ id: 'konserve', n: 1 }, o.x + 0.4, o.z);
  a.send('aufheben', fund.id); assert.ok(await bis(() => meld.includes('Kein Platz im Inventar'), 2000), 'Server meldet: voll');
  const i = l.inv.plaetze.findIndex(p => p.id === 'benzin'), bodenN = raum.boden.liste.size;
  a.send('tausch', ['boden', fund.id, i]);
  assert.ok(await bis(() => l.inv.zaehle('konserve') === 1, 3000), 'Fund im Inventar');
  assert.ok(l.inv.zaehle('benzin') < n0, 'Benzin abgelegt'); assert.ok(![...raum.boden.liste.values()].every(b => b.item.id !== 'benzin'), 'Benzin liegt am Boden'); assert.equal(raum.boden.liste.has(fund.id), false);
  // Rückfall: ein Fund, der auch nach dem Ablegen nicht passt (zu weit weg → gar nichts)
  const fern = raum.boden.legeHin({ id: 'konserve', n: 1 }, o.x + 9, o.z), vorher = l.inv.zaehle('benzin');
  a.send('tausch', ['boden', fern.id, 0]); await warte(300); assert.equal(l.inv.zaehle('benzin'), vorher, 'außer Reichweite: nichts geändert'); assert.ok(raum.boden.liste.has(fern.id));
  a.send('tausch', ['boden', 999999, 0]); await warte(100);
  await a.leave();
});

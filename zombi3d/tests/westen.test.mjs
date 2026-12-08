// 0.75 Schutzwesten: Minderung je Quelle und Zone, Haltbarkeit, Anziehen/Ausziehen, Funde (Lager, Behälter, Testmenü).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { Client } from '@colyseus/sdk';
import { matchMaker } from '@colyseus/core';
import { starte } from '../server/index.mjs';
import { begrenzungZuruecksetzen, waffeGeben } from '../server/superuser.mjs';
import { spielstandLoeschen } from '../server/spielstand.mjs';
import { LAGER } from '../server/kriegswaffen.mjs';
import { FUNDTABELLEN } from '../server/fundtabellen.mjs';
import { westeWirkt, westeAnteil, WESTEN_VORGABE } from '../gemeinsam/westen.mjs';
import { GEGENSTAENDE } from '../gemeinsam/gegenstaende.mjs';
import { freierPort, bis, offenerPlatz } from './hilfe.mjs';

async function spiel(f, optionen = {}) {
  begrenzungZuruecksetzen(); spielstandLoeschen();
  const port = await freierPort(), s = await starte({ port, leise: true, optionen: { zombies_grund: 0, menschen: 0, afk_sekunden: 0, vertretung: 0, ...optionen } });
  try {
    const c = new Client(`http://127.0.0.1:${port}`), a = await c.create('zombi3d', { name: 'Anna' });
    await bis(() => a.state?.spieler?.has(a.sessionId));
    const raum = matchMaker.getLocalRoomById(a.roomId), l = raum.lauf.get(a.sessionId); raum.takten = () => {};
    const o = offenerPlatz(30); Object.assign(l, { x: o.x, z: o.z, ebene: 0, schutzT: 0, lp: 100 });
    await f({ raum, l, id: a.sessionId });
  } finally { await s.gracefullyShutdown(false).catch(() => {}); }
}
const verlust = (raum, l, id, menge, quelle, zone) => { l.lp = 100; l.schutzT = 0; raum.spielerGetroffen(id, menge, false, quelle, zone); return 100 - l.lp; };

test('Anteile: Splitter-, Schutzweste, Kopf und Beine ungeschützt', () => {
  assert.equal(westeAnteil('splitterweste', 'splitter', 'rumpf'), 0.5); assert.equal(westeAnteil('splitterweste', 'schuss', 'rumpf'), 0.2);
  assert.equal(westeAnteil('schutzweste', 'schuss', 'rumpf'), 0.6); assert.equal(westeAnteil('schutzweste', 'splitter'), 0.5);
  assert.equal(westeAnteil('schutzweste', 'schuss', 'kopf'), 0); assert.equal(westeAnteil('schutzweste', 'schuss', 'bein'), 0);
  assert.equal(westeAnteil('schutzweste', 'schuss', 'rumpf', { ...WESTEN_VORGABE, schutzSchuss: 30 }), 0.3);
});

test('Haltbarkeit: gefangener Schaden wird abgezogen, bei 0 wirkungslos mit Meldung', () => {
  const w = { weste: { id: 'schutzweste', halt: 30 } };
  let r = westeWirkt(w, 40, 'schuss', 'rumpf'); assert.equal(r.menge, 16); assert.equal(w.weste.halt, 6); assert.equal(r.text, undefined);
  r = westeWirkt(w, 40, 'schuss', 'rumpf'); assert.ok(Math.abs(r.menge - 34) < 1e-9); assert.equal(w.weste.halt, 0); assert.match(r.text, /nicht mehr/);
  assert.equal(westeWirkt(w, 40, 'schuss', 'rumpf').menge, 40);
  assert.equal(westeWirkt({ weste: null }, 10, 'splitter').menge, 10);
});

test('Spielerschaden mit und ohne Weste, Haltbarkeit sinkt, Zombiebiss ungemindert', () => spiel(async ({ raum, l, id }) => {
  assert.equal(verlust(raum, l, id, 40, 'schuss', 'rumpf'), 40);
  assert.equal(verlust(raum, l, id, 40, 'splitter'), 40);
  waffeGeben(l, 'schutzweste'); assert.deepEqual(l.w.weste, { id: 'schutzweste', halt: 100 });
  assert.equal(verlust(raum, l, id, 40, 'schuss', 'rumpf'), 16);
  assert.equal(l.w.weste.halt, 76);
  assert.equal(verlust(raum, l, id, 40, 'schuss', 'kopf'), 40); assert.equal(l.w.weste.halt, 76);
  assert.equal(verlust(raum, l, id, 40, 'splitter'), 20); assert.equal(l.w.weste.halt, 56);
  assert.equal(verlust(raum, l, id, 40), 40);   // Biss/Rammen: keine Quelle
  waffeGeben(l, 'splitterweste'); assert.equal(l.w.weste.id, 'splitterweste'); assert.ok(l.inv.zaehle('schutzweste') === 1, 'alte Weste im Inventar');
  assert.equal(l.inv.plaetze.find(p => p.id === 'schutzweste').mag, 56, 'Haltbarkeit bleibt erhalten');
  assert.equal(verlust(raum, l, id, 40, 'splitter'), 20); assert.equal(verlust(raum, l, id, 50, 'schuss', 'rumpf'), 40);
}));

test('Anziehen und Ausziehen im Inventar, nur eine Weste, Haltbarkeit bleibt', () => spiel(async ({ raum, l, id }) => {
  const { benutzen, abruesten } = await import('../server/ausruestung.mjs');
  l.inv.hinzu('splitterweste', 1); l.inv.hinzu('schutzweste', 1, 10);
  let r = benutzen(l, l.inv.plaetze.findIndex(p => p.id === 'splitterweste')); assert.match(r.text, /angezogen/); assert.equal(l.w.weste.halt, 100);
  r = benutzen(l, l.inv.plaetze.findIndex(p => p.id === 'schutzweste')); assert.equal(l.w.weste.id, 'schutzweste'); assert.equal(l.w.weste.halt, 10);
  assert.equal(l.inv.zaehle('splitterweste'), 1);
  r = abruesten(l, 4); assert.equal(l.w.weste, null); assert.equal(l.inv.plaetze.find(p => p.id === 'schutzweste').mag, 10);
  assert.equal(abruesten(l, 4).ok, false);
}));

test('Verwaltungswert wirkt (Haltbarkeit, Minderung)', () => spiel(async ({ raum, l, id }) => {
  raum.einst.westen = { ...raum.einst.westen, schutzSchuss: 100, haltbarkeit: 50 };
  const { benutzen } = await import('../server/ausruestung.mjs');
  l.inv.hinzu('schutzweste', 1); benutzen(l, l.inv.plaetze.findIndex(p => p.id === 'schutzweste'), { westeMax: raum.einst.westen.haltbarkeit }); assert.equal(l.w.weste.halt, 50);
  assert.equal(verlust(raum, l, id, 30, 'schuss', 'rumpf'), 0); assert.equal(l.w.weste.halt, 20);
}));

test('Funde: Gegenstände, Lager am Posten, Behälter, Testmenü; Westen mit Symbol', () => {
  for (const id of ['splitterweste', 'schutzweste']) assert.equal(GEGENSTAENDE[id].typ, 'weste');
  const lager = LAGER.map(e => e[0]); assert.ok(lager.includes('splitterweste') && lager.includes('schutzweste'));
  const alle = Object.values(FUNDTABELLEN).flat(); assert.ok(alle.includes('splitterweste') && alle.includes('schutzweste'));
});

test('Gefallener Soldat lässt manchmal eine Weste liegen (Krieg)', () => spiel(async ({ raum, l }) => {
  const z = { x: l.x + 3, z: l.z, ebene: 0, soldat: 'ak' }; const zahl = () => [...raum.boden.liste.values()].filter(b => b.item.id.endsWith('weste')).length;
  raum.einst.westen = { ...raum.einst.westen, soldat: 100 }; raum.kriegswaffen.rnd = () => 0.1; const vor = zahl();
  raum.kriegswaffen.gefallen(z); assert.equal(zahl(), vor + 1);
  raum.einst.westen.soldat = 0; raum.kriegswaffen.gefallen(z); assert.equal(zahl(), vor + 1);
}, { spielart: 'gefecht' }));

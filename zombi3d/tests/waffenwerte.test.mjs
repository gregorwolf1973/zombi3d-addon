// Waffenwerte je Waffe in der Verwaltung: Vorgaben = ursprüngliche Werte, Laden alter Dateien, Grenzen, Wirkung auf Server (Nachladen, Schaden, Lärm) und Nachricht an die Clients.
import { test, after } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { Client } from '@colyseus/sdk';
import { matchMaker } from '@colyseus/core';
import { starte } from '../server/index.mjs';
import { bereinige, grundwerte, laufzeit, EinstellungsDatei, beschreibung } from '../server/einstellungen.mjs';
import { WAFFEN } from '../gemeinsam/waffen.mjs';
import { NAHKAMPF } from '../gemeinsam/gegenstaende.mjs';
import { FERN_IDS, NAH_IDS, waffenVorgabe, bereinigeWaffen, waffenAnwenden, WAFFEN_LISTE, SCHUSS_TON_IDS } from '../gemeinsam/waffenwerte.mjs';
import { nachladenStarten } from '../server/waffen.mjs';
import { freierPort, bis, warte } from './hilfe.mjs';

const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'zombi3d-waffen-'));
after(() => { fs.rmSync(tmp, { recursive: true, force: true }); });
const ORIG = JSON.stringify([WAFFEN, NAHKAMPF]);

test('Vorgaben sind die heutigen Werte', () => {
  const v = waffenVorgabe();
  assert.equal(v.pistole.nachlade, 4); assert.equal(v.pistole.magazin, 15); assert.equal(v.pistole.pause, 0.45); assert.equal(v.pistole.schaden, 34);
  assert.equal(v.gewehr.laerm, 380 / 8 * 1.4); assert.equal(v.schrot.kugeln, 9); assert.equal(v.pistole.ton, 'schussPistole'); assert.equal(v.pistole.daempfer, 50);
  assert.equal(v.messer.abkling, 0.45); assert.equal(v.faust.reichweite, 1.6); assert.equal(v.schlaeger.schaden, 40);
  assert.deepEqual(grundwerte().waffen, v);
  waffenAnwenden(v); assert.equal(JSON.stringify([WAFFEN, NAHKAMPF]), ORIG, 'Anwenden der Vorgaben ändert nichts');
});

test('alte einstellungen.json ohne waffen lädt; ungültige Werte werden begrenzt', () => {
  const datei = path.join(tmp, 'alt.json'); fs.writeFileSync(datei, JSON.stringify({ kampf: { waffenSchaden: 150 }, level: 'geretsried' }));
  const e = new EinstellungsDatei(datei); assert.deepEqual(e.werte.waffen, waffenVorgabe()); assert.equal(e.werte.kampf.waffenSchaden, 150);
  const b = bereinigeWaffen({ pistole: { nachlade: 0, magazin: -3, pause: 'x', schaden: 1e9, kugeln: 2.6, streuung: -1, ton: 'gibtsnicht', tonLaut: 999, daempfer: 500 }, messer: { abkling: 0, reichweite: -2 }, quatsch: { a: 1 } }, {});
  assert.equal(b.pistole.nachlade, 0.3); assert.equal(b.pistole.magazin, 1); assert.equal(b.pistole.pause, 0.45); assert.equal(b.pistole.schaden, 1000);
  assert.equal(b.pistole.kugeln, 3); assert.equal(b.pistole.streuung, 0); assert.equal(b.pistole.ton, 'schussPistole'); assert.equal(b.pistole.tonLaut, 200); assert.equal(b.pistole.daempfer, 100);
  assert.equal(b.messer.abkling, 0.1); assert.equal(b.messer.reichweite, 0.5); assert.ok(!('quatsch' in b));
  for (const w of WAFFEN_LISTE) for (const f of w.felder) if (!f.wahl) assert.ok(f.min >= 0 && f.max > f.min && f.vor >= f.min && f.vor <= f.max, `${w.id}.${f.k} Vorgabe in Grenzen`);
  for (const id of ['nachlade', 'magazin', 'pause', 'schaden', 'kugeln', 'reichweite']) assert.ok(WAFFEN_LISTE[0].felder.find(f => f.k === id).min > 0, id + ' nie 0');
  // Teilwerte: der Rest bleibt
  const c = bereinige({ waffen: { gewehr: { schaden: 250 } } }, bereinige({ waffen: { gewehr: { nachlade: 2 } } }));
  assert.equal(c.waffen.gewehr.schaden, 250); assert.equal(c.waffen.gewehr.nachlade, 2); assert.equal(c.waffen.gewehr.magazin, 30);
  assert.ok(beschreibung().waffenListe.length === FERN_IDS.length + NAH_IDS.length && beschreibung().schussTonAuswahl.length === SCHUSS_TON_IDS.length);
});

test('waffenAnwenden schreibt in WAFFEN/NAHKAMPF (Streuung in Grad, Lautstärken in %), Zurücksetzen stellt her', () => {
  try {
    waffenAnwenden(bereinige({ waffen: { pistole: { nachlade: 1.5, streuung: 2, tonLaut: 50, ton: 'kanone', daempfer: 20, daempferTon: 30 }, messer: { schaden: 99 } } }).waffen);
    assert.equal(WAFFEN.pistole.nachlade, 1.5); assert.ok(Math.abs(WAFFEN.pistole.streuung - 2 / 180 * Math.PI) < 1e-12); assert.equal(WAFFEN.pistole.tonLaut, 0.5);
    assert.equal(WAFFEN.pistole.ton, 'kanone'); assert.equal(WAFFEN.pistole.daempfer, 0.2); assert.equal(WAFFEN.pistole.daempferTon, 0.3); assert.equal(NAHKAMPF.messer.schaden, 99);
  } finally { waffenAnwenden(waffenVorgabe()); }
  assert.equal(JSON.stringify([WAFFEN, NAHKAMPF]), ORIG);
});

test('Server rechnet mit den eingestellten Werten und sagt sie den Clients (ohne Neustart)', async () => {
  const port = await freierPort(), s = await starte({ port, leise: true, optionen: { zombies_grund: 0, zombies_je_spieler: 0, horde_je_spieler: 0 } });
  try {
    const c = new Client(`http://127.0.0.1:${port}`), raum = await c.create('zombi3d', { name: 'Waffen' }), nachr = { waffenEinst: [], nachladen: [] };
    for (const k of Object.keys(nachr)) raum.onMessage(k, m => nachr[k].push(m)); raum.onMessage('*', () => {});
    await bis(() => raum.state?.spieler?.has(raum.sessionId) && nachr.waffenEinst.length > 0);
    assert.equal(nachr.waffenEinst[0].pistole.nachlade, 4, 'Beitritt: Vorgaben');
    s.einstellungenAnwenden({ waffen: { pistole: { nachlade: 1.5, magazin: 10, schaden: 60 } } });
    assert.ok(await bis(() => nachr.waffenEinst.at(-1)?.pistole.nachlade === 1.5, 2000), 'Änderung kommt per Nachricht');
    assert.equal(WAFFEN.pistole.magazin, 10);
    const sr = matchMaker.getLocalRoomById(raum.roomId), l = sr.lauf.get(raum.sessionId);
    assert.ok(l.w.plaetze[0].mag <= 10, 'Magazin auf die neue Größe gekürzt'); l.w.plaetze[0].mag = 3; l.w.munition.pistole = 50;
    assert.equal(nachladenStarten(l), 1.5, 'Nachladezeit vom Server'); assert.equal(l.w.nachladenT, 1.5);
    assert.equal(sr.einst.waffen.pistole.schaden, 60);
    s.einstellungenAnwenden({ waffen: { pistole: waffenVorgabe().pistole } });
    assert.equal(WAFFEN.pistole.nachlade, 4); assert.equal(WAFFEN.pistole.schaden, 34);
    await raum.leave();
  } finally { waffenAnwenden(waffenVorgabe()); await s.gracefullyShutdown(false).catch(() => {}); }
  await warte(50);
});

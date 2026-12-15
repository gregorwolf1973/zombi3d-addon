// P3.3: Punkte je Name (Zombies, Aufgaben, Wiederbeleben, Barrikade, Funde, Evakuierung, Überlebenszeit), dauerhafte Bestenliste (nur Name und Punkte, ohne Bots,
// robust gegen kaputte Datei), Startseite und Verwaltung (zurücksetzbar).
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { Client } from '@colyseus/sdk';
import { starte } from '../server/index.mjs';
import { SpielRaum } from '../server/raum.mjs';
import { Bestenliste, BESTEN_MAX } from '../server/bestenliste.mjs';
import { GRUPPEN, bereinige, laufzeit } from '../server/einstellungen.mjs';
import { freierPort, bis, warte } from './hilfe.mjs';

const ordner = fs.mkdtempSync(path.join(os.tmpdir(), 'z3d-punkte-')), datei = path.join(ordner, 'bestenliste.json');

test('Bestenliste: bestes Ergebnis je Name, nur Name und Punkte, begrenzt, dauerhaft, kaputte Datei schadet nicht', () => {
  const d = path.join(ordner, 'a.json'), b = new Bestenliste(d);
  b.melden([['Anna', 50], ['  <b>Böse ', 7], ['', 9], ['Null', 0], ['Anna', 20], ['anna', 80.7]]);
  assert.deepEqual(b.oben(), [{ name: 'anna', punkte: 80 }, { name: 'bBöse', punkte: 7 }]);
  assert.deepEqual(new Bestenliste(d).oben(), b.oben(), 'neu geladen');
  assert.deepEqual(Object.keys(JSON.parse(fs.readFileSync(d, 'utf8')).liste[0]), ['name', 'punkte']);
  for (let i = 0; i < BESTEN_MAX + 20; i++) b.eintragen('s' + i, 100 + i);
  assert.equal(b.oben(999).length, BESTEN_MAX);
  for (const kaputt of ['{ halb', '"text"', '{"liste":[null,{"name":5},{"name":"Ok","punkte":"x"},{"name":"Gut","punkte":3}]}']) {
    fs.writeFileSync(d, kaputt); const n = new Bestenliste(d); assert.deepEqual(n.oben(), kaputt.includes('Gut') ? [{ name: 'Gut', punkte: 3 }] : []);
    n.melden([['Neu', 5]]); assert.ok(new Bestenliste(d).oben().some(e => e.name === 'Neu'));
  }
  assert.ok(fs.existsSync(d + '.kaputt'), 'kaputte Datei bleibt zum Nachsehen');
  b.leeren(); assert.deepEqual(new Bestenliste(d).oben(), []);
  assert.deepEqual(new Bestenliste(null).oben(), []);
});

test('Verwaltung: Punktwerte mit Vorgaben, abschaltbar', () => {
  assert.ok(GRUPPEN.some(g => g.id === 'punkte'));
  assert.deepEqual(laufzeit(bereinige({})).punkte, { an: true, bestenliste: true, zombie: 10, fahrzeug: 50, aufgabe: 100, belebt: 50, brett: 15, zettel: 40, andenken: 20, fund: 10, evak: 300, minute: 5 });
});

let server, url;
before(async () => {
  const port = await freierPort(); url = `http://127.0.0.1:${port}`;
  server = await starte({ port, leise: true, datenOrdner: ordner, verwaltungLokal: true, optionen: { zombies_grund: 0, zombies_je_spieler: 0, horde_je_spieler: 0, bots: 1, afk_sekunden: 0, aufgaben: 1 } });
});
after(async () => { await server.gracefullyShutdown(false).catch(() => {}); fs.rmSync(ordner, { recursive: true, force: true }); });

test('Im Spiel: Punkte aus allen Quellen, Bots nicht in der Bestenliste; Startseite und Verwaltung', async () => {
  const { sitzung } = await SpielRaum.konten.registrieren({ mail: 'paula@example.org', name: 'Paula', passwort: 'nur-ein-test' });   // nur Konten bleiben in der Datei
  const c = await new Client(url).joinOrCreate('zombi3d', { sitzung });
  let stand = null; c.onMessage('punkte', m => { stand = m; }); c.onMessage('*', () => {});
  try {
    await bis(() => [...SpielRaum.alle].some(r => r.lauf.has(c.sessionId)));
    const raum = [...SpielRaum.alle][0], sid = c.sessionId, l = raum.lauf.get(sid), [bsid, bl] = raum.bots.botListe()[0], P = raum.punkte;
    const z = raum.zombies.spawn(l.x + 30, l.z, 0, 0, {}, 0); raum.zombies.treffer(z, 999, l.x, l.z, sid);
    const z2 = raum.zombies.spawn(l.x + 30, l.z, 0, 0, {}, 0); raum.zombies.treffer(z2, 999, l.x, l.z, bsid);
    raum.aufgaben.fertig(raum.aufgaben.offene()[0] ?? raum.aufgaben.ziehen('zombies'));
    // wiederbeleben
    bl.unten = true; l.inv.hinzu('medikit', 1); bl.hilfe = 0.99; bl.x = l.x + 1; bl.z = l.z; for (let i = 0; i < 40 && bl.unten; i++) { l.helfenT = 1; await warte(60); }
    assert.ok(!bl.unten);
    P.brett(sid); P.fund(sid, 'zettel'); P.evakuiert([sid]);
    const e = P.eintrag(sid); e.minute = 59.99; await warte(200);
    assert.equal(e.punkte, 10 + 100 + 50 + 15 + 40 + 300 + 5, JSON.stringify(e));
    assert.deepEqual([e.zombies, e.aufgaben, e.belebt, e.bretter, e.funde, e.evak], [1, 1, 1, 1, 1, 1]);
    assert.ok(P.eintrag(bsid).punkte >= 110);
    await bis(() => stand?.liste.some(q => q[0] === 'Paula' && q[1] === e.punkte), 4000); assert.ok(stand.liste.some(q => q[9] === 1), 'Bots stehen in der Übersicht');
    // während ein Bot vertritt: eigene Taten zählen nicht
    l.afkBot = { ein: {}, plan: {} }; P.zombie(sid); l.afkBot = null; assert.equal(e.zombies, 1);
    P.sichern();
    const r = await (await fetch(url + '/bestenliste')).json();
    assert.deepEqual(r, { an: true, liste: [{ name: 'Paula', punkte: e.punkte }] });
    assert.ok(fs.readFileSync(datei, 'utf8').includes('Paula'));
    // neues Spiel: gesichert, Zähler von vorn
    raum.neuesSpiel(); assert.equal(P.eintrag(sid).punkte, 0); assert.equal(new Bestenliste(datei).oben()[0].punkte, e.punkte);
    // Verwaltung: ansehen und zurücksetzen (nicht per Formular)
    assert.equal((await (await fetch(url + '/verwaltung/api')).json()).bestenliste[0].name, 'Paula');
    assert.equal((await fetch(url + '/verwaltung/bestenliste/leeren', { method: 'POST', body: 'x=1', headers: { 'Content-Type': 'application/x-www-form-urlencoded' } })).status, 415);
    assert.equal((await fetch(url + '/verwaltung/bestenliste/leeren', { method: 'POST', body: '{}', headers: { 'Content-Type': 'application/json', 'X-Forwarded-For': '1.2.3.4' } })).status, 403);
    const nach = await (await fetch(url + '/verwaltung/bestenliste/leeren', { method: 'POST', body: '{}', headers: { 'Content-Type': 'application/json' } })).json();
    assert.deepEqual(nach.bestenliste, []); assert.deepEqual(new Bestenliste(datei).oben(), []);
    // unverwundbar im Testzugang: nicht in die Liste
    l.suUnsterblich = true; P.gib(sid, 500); P.sichern(); assert.deepEqual(P.besten.oben(), []);
  } finally { await c.leave(); }
});

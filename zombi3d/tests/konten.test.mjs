// 15.12. Benutzerkonten (server/konten.mjs): Registrieren mit Zugangscode, Anmelden, Namensschutz, Fortschritte und Inventar über den Neustart, Gäste, Verwaltung
import { test, after } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { Client } from '@colyseus/sdk';
import { matchMaker } from '@colyseus/core';
import { starte } from '../server/index.mjs';
import { SpielRaum } from '../server/raum.mjs';
import { Konten, mailSauber, nameFehler, schutzSchluessel, SITZUNG_TAGE } from '../server/konten.mjs';
import { begrenzungZuruecksetzen } from '../server/superuser.mjs';
import { freierPort, bis } from './hilfe.mjs';

const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'zombi3d-konten-'));
let server; const offen = [];
after(async () => { for (const r of offen) await r.leave().catch(() => {}); await server?.gracefullyShutdown(false).catch(() => {}); fs.rmSync(tmp, { recursive: true, force: true }); });

test('Prüfungen: Mailadresse, Spielername, Vergleichsschlüssel', () => {
  assert.equal(mailSauber(' Max@Example.ORG '), 'max@example.org');
  for (const m of ['', 'max', 'max@x', 'a b@c.de', 'a@b@c.de', '<a@b.de>', null, { a: 1 }]) assert.equal(mailSauber(m), '', String(m));
  assert.equal(nameFehler('Jörg 2'), ''); for (const n of ['', 'A', 'Spieler 3', 'a​b', '💀💀', 'a  b', 'Ａｎｎａ']) assert.ok(nameFehler(n), n);
  for (const n of ['anna', ' ANNA ', 'An​na', 'Ａｎｎａ']) assert.equal(schutzSchluessel(n), 'anna');
});

test('Konten: nur Hashes in der Datei, Sitzung läuft ab, Sperre und neues Passwort melden ab, Löschen gibt den Namen frei', async () => {
  let jetzt = Date.UTC(2026, 11, 15); const datei = path.join(tmp, 'einzeln.json'), weg = [], K = () => new Konten(datei, { uhr: () => jetzt, geloescht: n => weg.push(n) }); let k = K();
  const r = await k.registrieren({ mail: 'Anna@example.org', name: 'Anna', passwort: 'sehr-geheim-1' }); assert.ok(r.sitzung);
  const text = fs.readFileSync(datei, 'utf8'); assert.ok(!text.includes('sehr-geheim-1') && !text.includes(r.sitzung)); assert.equal(fs.statSync(datei).mode & 0o777, 0o600);
  assert.ok((await k.registrieren({ mail: 'anna@example.org', name: 'Anders', passwort: 'sehr-geheim-1' })).grund); assert.ok((await k.registrieren({ mail: 'b@example.org', name: 'aNNa', passwort: 'sehr-geheim-1' })).grund);
  assert.ok((await k.registrieren({ mail: 'b@example.org', name: 'Bert', passwort: 'kurz' })).grund);
  const zwei = await Promise.all([1, 2].map(i => k.registrieren({ mail: `c${i}@example.org`, name: 'Carl', passwort: 'sehr-geheim-1' }))); assert.equal(zwei.filter(x => x.konto).length, 1, 'gleichzeitig: nur einer bekommt den Namen');
  k = K(); assert.equal(k.sitzung(r.sitzung)?.name, 'Anna', 'nach Neustart'); assert.equal(k.sitzung(r.sitzung + 'x'), null);
  jetzt += (SITZUNG_TAGE - 2) * 86400000; assert.ok(k.sitzung(r.sitzung)); jetzt += 100 * 86400000; assert.ok(k.sitzung(r.sitzung), 'verlängert'); jetzt += (SITZUNG_TAGE + 1) * 86400000; assert.equal(k.sitzung(r.sitzung), null, 'abgelaufen');
  assert.ok((await k.anmelden('anna@example.org', 'falsch')).falsch); assert.ok((await k.anmelden('niemand@example.org', 'falsch')).falsch);
  const a = await k.anmelden('ANNA@example.org', 'sehr-geheim-1'), anna = a.konto; assert.ok(k.sitzung(a.sitzung));
  k.sperren(anna, true); assert.equal(k.sitzung(a.sitzung), null); assert.match((await k.anmelden('anna@example.org', 'sehr-geheim-1')).grund, /gesperrt/); k.sperren(anna, false);
  const b = await k.anmelden('anna@example.org', 'sehr-geheim-1'); assert.equal(await k.passwortSetzen(anna, 'ganz-neues-2'), ''); assert.equal(k.sitzung(b.sitzung), null);
  assert.ok((await k.anmelden('anna@example.org', 'sehr-geheim-1')).falsch); assert.ok((await k.anmelden('anna@example.org', 'ganz-neues-2')).sitzung);
  k.loeschen(anna); assert.deepEqual(weg, ['Anna']); assert.ok(!k.vergeben('anna')); assert.ok(!fs.readFileSync(datei, 'utf8').includes('anna@'));
});

test('Server: Registrieren nur mit Zugangscode; Konto behält Fortschritte und Inventar über den Neustart, Gäste nicht; Name geschützt', async () => {
  const ordner = path.join(tmp, 'daten'); fs.mkdirSync(ordner);
  fs.writeFileSync(path.join(ordner, 'erfahrung.json'), JSON.stringify({ liste: [{ name: 'Alt', xp: 50, s: {} }, { name: 'Paula', xp: 70, s: {} }] }));
  let port, basis; const start = async () => {
    port = await freierPort(); basis = `http://127.0.0.1:${port}`; begrenzungZuruecksetzen();
    server = await starte({ port, leise: true, einstellungsDatei: path.join(ordner, 'einstellungen.json'), verwaltungLokal: true, optionen: { zombies_grund: 0, zombies_je_spieler: 0, horde_je_spieler: 0, menschen: 0 } });
  };
  const ruf = async (pfad, daten, kopf = {}) => { const r = await fetch(basis + pfad, { ...(daten ? { method: 'POST', body: JSON.stringify(daten) } : {}), headers: { ...(daten ? { 'content-type': 'application/json' } : {}), ...kopf } }); return { status: r.status, ...(await r.json()) }; };
  const bei = async o => { const r = await new Client(basis).joinOrCreate('zombi3d', o); offen.push(r); r.onMessage('*', () => {}); await bis(() => r.state?.spieler?.has(r.sessionId)); return r; };
  const raum = r => matchMaker.getLocalRoomById(r.roomId);
  await start(); server.einstellungenAnwenden({ zugangscode: 'Einlass-1', heimnetzFrei: false, bots: { anzahl: 0 } });

  const neu = { mail: 'paula@example.org', name: 'Paula', passwort: 'sehr-geheim-1' };
  assert.equal((await ruf('/konto/registrieren', neu)).status, 403, 'ohne Code'); assert.equal((await ruf('/konto/registrieren', { ...neu, code: 'falsch' })).status, 403);
  assert.equal((await fetch(basis + '/konto/registrieren', { method: 'POST', body: 'mail=a' })).status, 415); begrenzungZuruecksetzen();
  const p = await ruf('/konto/registrieren', { ...neu, code: 'Einlass-1' }); assert.ok(p.ok && p.sitzung); const K = { 'x-zombi3d-sitzung': p.sitzung };
  assert.equal((await ruf('/konto', null, K)).name, 'Paula'); assert.equal((await ruf('/konto')).ok, false);

  // Namensschutz: als Gast gesperrt (auch anders geschrieben), angemeldet ohne Code und immer mit dem Kontonamen
  await assert.rejects(() => bei({ name: ' paula', code: 'Einlass-1' }), /gehört zu einem Konto/); await assert.rejects(() => bei({ name: 'Paula', sitzung: 'x'.repeat(43) }), /abgelaufen/); await assert.rejects(() => bei({ name: 'Gast' }), /Zugangscode/);
  const a = await bei({ name: 'Egal', sitzung: p.sitzung }), R = raum(a), sid = a.sessionId; assert.equal(R.state.spieler.get(sid).name, 'Paula');
  const g = await bei({ name: 'Gast', code: 'Einlass-1' });
  assert.match((await ruf('/konto/registrieren', { mail: 'g@example.org', name: 'gast', passwort: 'sehr-geheim-1', code: 'Einlass-1' })).grund, /spielt gerade jemand/);

  // Fortschritte und Inventar
  for (const [r, n] of [[a, 'Paula'], [g, 'Gast']]) { const l = R.lauf.get(r.sessionId); l.inv.hinzu('verband', 3); SpielRaum.erfahrung.holen(n).xp += 1000; SpielRaum.ausbildung.eintragen(n, 'eh', 1, { zeit: 30, fehler: 0 }); SpielRaum.bestenliste.melden([[n, 500]]); }
  SpielRaum.erfahrung.holen('Alt').xp = 9999; SpielRaum.erfahrung.merken(); SpielRaum.erfahrung.speichern();
  const verband = R.lauf.get(sid).inv.zaehle('verband');

  // zweite Anmeldung: die erste Verbindung wird getrennt, das Inventar geht über, keine zweite Figur
  let abgeloest = ''; a.onMessage('abgeloest', t => { abgeloest = t; });
  const a2 = await bei({ sitzung: p.sitzung }); await bis(() => abgeloest); assert.equal([...R.state.spieler.values()].filter(x => x.name === 'Paula').length, 1); assert.equal(R.lauf.get(a2.sessionId).inv.zaehle('verband'), verband);
  assert.equal((await ruf('/bestenliste', null, K)).an, (await ruf('/bestenliste')).an); assert.ok((await ruf('/bestenliste', null, K)).liste.length >= 1 && (await ruf('/bestenliste')).liste.length === 0, 'Bestenliste: Sitzung ersetzt den Code');

  await a2.leave(); await g.leave(); offen.length = 0; await server.gracefullyShutdown(false); await start();
  const dateien = ['erfahrung', 'ausbildung', 'bestenliste', 'spielstaende'].map(n => fs.readFileSync(path.join(ordner, n + '.json'), 'utf8')); assert.ok(dateien.every(t => /paula/i.test(t)), 'Konto gespeichert'); assert.ok(dateien.every(t => !/gast/i.test(t)), 'Gast nicht gespeichert');
  assert.equal(SpielRaum.erfahrung.lesen('Paula').xp, 1070, 'alter Stand übernommen'); assert.equal(SpielRaum.erfahrung.lesen('Alt').xp, 50, 'Name ohne Konto bleibt, wie er war'); assert.equal(SpielRaum.ausbildung.stufe('Paula', 'eh'), 1);
  const b = await bei({ sitzung: p.sitzung }); assert.equal(raum(b).lauf.get(b.sessionId).inv.zaehle('verband'), verband, 'Inventar nach Neustart');

  // am Boden liegend neu anmelden rettet die Ausrüstung nicht: sie bleibt als Bündel liegen
  const RB = raum(b); RB.lauf.get(b.sessionId).unten = true; const b2 = await bei({ sitzung: p.sitzung }); assert.equal(RB.lauf.get(b2.sessionId).inv.zaehle('verband'), 0);

  // Verwaltung: Liste ohne Hash, sperren trennt, löschen verwirft alles
  const V = await ruf('/verwaltung/api'), k = V.konten.find(x => x.name === 'Paula'); assert.equal(k.mail, 'paula@example.org'); assert.ok(!JSON.stringify(V).includes('scrypt$') && !('sitzungen' in k));
  assert.equal((await fetch(basis + '/verwaltung/api', { headers: { 'cf-ray': 'x' } })).status, 403, 'nicht von außen');
  const weg = new Promise(ok => b2.onLeave(ok)); assert.equal((await ruf('/verwaltung/konto/sperren', { id: k.id })).status, 200); await weg; offen.length = 0;
  await assert.rejects(() => bei({ sitzung: p.sitzung }), /abgelaufen/); assert.equal((await ruf('/verwaltung/konto/entsperren', { id: k.id })).status, 200);
  assert.equal((await ruf('/verwaltung/konto/passwort', { id: k.id, passwort: 'kurz' })).status, 409); assert.equal((await ruf('/verwaltung/konto/passwort', { id: k.id, passwort: 'vom-Betreiber-3' })).status, 200);
  begrenzungZuruecksetzen(); const n = await ruf('/konto/anmelden', { mail: 'paula@example.org', passwort: 'vom-Betreiber-3' }); assert.ok(n.sitzung);
  assert.equal((await ruf('/konto/loeschen', { passwort: 'falsch' }, { 'x-zombi3d-sitzung': n.sitzung })).status, 403);
  assert.ok((await ruf('/konto/loeschen', { passwort: 'vom-Betreiber-3' }, { 'x-zombi3d-sitzung': n.sitzung })).ok);
  for (const d of ['konten', 'erfahrung', 'ausbildung', 'bestenliste', 'spielstaende']) assert.ok(!/paula/i.test(fs.readFileSync(path.join(ordner, d + '.json'), 'utf8')), d + ' ohne Paula');
  for (let i = 0; i < 6; i++) await ruf('/konto/anmelden', { mail: 'x@example.org', passwort: 'falsch' }); assert.equal((await ruf('/konto/anmelden', { mail: 'y@example.org', passwort: 'falsch' })).status, 429, 'Fehlversuche begrenzt');
});

test('Neues Spiel leert die gespeicherten Inventare, Abzeichen bleiben', async () => {
  const { spielstandDatei, spielstandSichern, spielstandDa, spielstandLoeschen } = await import('../server/spielstand.mjs'), { Lauf } = await import('../server/spieler.mjs');
  const datei = path.join(tmp, 'stand.json'); let art = 'zombies'; const auf = () => spielstandDatei(datei, n => n.toLowerCase() === 'paula', () => art);
  auf(); spielstandSichern('Paula', new Lauf({ x: 0, z: 0, blick: 0 })); auf(); assert.ok(spielstandDa('paula')); art = 'gefecht'; auf(); assert.ok(!spielstandDa('paula'), 'andere Spielart'); art = 'zombies'; auf(); assert.ok(spielstandDa('paula'));
  spielstandLoeschen(); auf(); assert.ok(!spielstandDa('paula')); spielstandDatei(null);
});

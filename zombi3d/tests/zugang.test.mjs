// Zugangscode: Hash statt Klartext, Prüfung beim Beitritt (onAuth), Fehlversuch-Grenze je IP (Cloudflare-Kopf), Heimnetz-Ausnahme, /info, Verwaltung.
import { test, after } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { Client } from '@colyseus/sdk';
import { starte } from '../server/index.mjs';
import { EinstellungsDatei, grundwerte, oeffentlich, ohneGeheimnisse, laufzeit } from '../server/einstellungen.mjs';
import { hashe, hashGueltig, begrenzungZuruecksetzen } from '../server/superuser.mjs';
import { pruefeZugang, herkunft, istPrivat, codeNoetig } from '../server/zugang.mjs';
import { freierPort } from './hilfe.mjs';

const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'zombi3d-zugang-'));
after(() => { fs.rmSync(tmp, { recursive: true, force: true }); });
const kopf = o => new Headers(o);

test('Einstellung: nur Hash gespeichert, Klartext nie in Datei/Oberfläche/Export, Löschen, Heimnetz-Vorgabe an', () => {
  const pfad = path.join(tmp, 'e.json'), d = new EinstellungsDatei(pfad);
  assert.equal(d.werte.zugangHash, ''); assert.equal(d.werte.heimnetzFrei, true); assert.equal(oeffentlich(d.werte).zugangGesetzt, false);
  d.aendern({ zugangscode: '  Geheim-Code-77 ' });
  assert.ok(hashGueltig(d.werte.zugangHash));
  const text = fs.readFileSync(pfad, 'utf8'); assert.ok(!text.includes('Geheim-Code-77') && !text.includes('"zugangscode"'));
  const o = oeffentlich(d.werte); assert.ok(o.zugangGesetzt && !('zugangHash' in o) && !('zugangscode' in o));
  assert.ok(!('zugangHash' in ohneGeheimnisse(d.werte)) && !('zugangGesetzt' in ohneGeheimnisse(d.werte)));
  const alt = d.werte.zugangHash; d.aendern({ zugangHash: hashe('untergeschoben') }); assert.equal(d.werte.zugangHash, alt, 'Hash von außen verworfen');
  d.aendern({ kampf: { leiche: 20 } }); assert.equal(d.werte.zugangHash, alt, 'bleibt bei anderen Änderungen');
  d.aendern({ heimnetzFrei: false }); assert.equal(d.werte.heimnetzFrei, false); assert.equal(laufzeit(d.werte).zugang.heimnetzFrei, false);
  assert.equal(new EinstellungsDatei(pfad).werte.zugangHash, alt, 'nach Neustart geladen');
  d.aendern({ zugangLoeschen: true }); assert.equal(d.werte.zugangHash, ''); assert.equal(oeffentlich(d.werte).zugangGesetzt, false);
  assert.equal(grundwerte().zugangHash, '');
});

test('Herkunft und Prüfung: Cloudflare-IP, Heimnetz nur ohne Proxy-Köpfe, Fehlversuch-Grenze je IP', () => {
  begrenzungZuruecksetzen();
  assert.ok(istPrivat('192.168.0.5') && istPrivat('::ffff:10.1.2.3') && istPrivat('172.30.32.2') && istPrivat('fd00::1') && !istPrivat('8.8.8.8') && !istPrivat('172.32.0.1'));
  assert.equal(herkunft(kopf({ 'cf-connecting-ip': '1.2.3.4' }), '172.30.33.1').ip, '1.2.3.4');
  const cfg = { hash: hashe('richtig'), heimnetzFrei: true };
  assert.deepEqual(pruefeZugang({ hash: '', heimnetzFrei: true }, '', kopf({}), '8.8.8.8'), { ok: true }, 'ohne Code frei');
  assert.ok(pruefeZugang(cfg, '', kopf({}), '192.168.0.9').ok, 'Heimnetz frei');
  assert.ok(!pruefeZugang({ ...cfg, heimnetzFrei: false }, '', kopf({}), '192.168.0.9').ok, 'Schalter aus: auch Heimnetz fragt');
  const tunnel = kopf({ 'cf-connecting-ip': '5.6.7.8' });   // Tunnel läuft über eine private Docker-Adresse – trotzdem kein Heimnetz
  assert.match(pruefeZugang(cfg, '', tunnel, '172.30.33.1').grund, /Zugangscode erforderlich/);
  assert.ok(!pruefeZugang(cfg, '', kopf({ 'x-forwarded-for': '192.168.0.9' }), '172.30.33.1').ok, 'Proxy-Kopf → kein Heimnetz');
  assert.ok(pruefeZugang(cfg, 'richtig', tunnel, '172.30.33.1').ok); assert.ok(pruefeZugang(cfg, ' richtig ', tunnel, '172.30.33.1').ok, 'Leerzeichen am Rand egal');
  assert.ok(pruefeZugang(cfg, 'x', kopf({ 'x-ingress-path': '/api/hassio_ingress/abc' }), '172.30.32.2').ok, 'HA-Ingress');
  for (let i = 0; i < 5; i++) assert.match(pruefeZugang(cfg, 'falsch' + i, tunnel, '172.30.33.1').grund, /Falscher Zugangscode/);
  const g = pruefeZugang(cfg, 'richtig', tunnel, '172.30.33.1'); assert.ok(!g.ok && /Zu viele Fehlversuche/.test(g.grund), 'gesperrt, auch mit richtigem Code');
  assert.ok(pruefeZugang(cfg, 'richtig', kopf({ 'cf-connecting-ip': '9.9.9.9' }), '172.30.33.1').ok, 'andere IP unberührt');
  assert.ok(!JSON.stringify(g).includes('richtig'), 'Code nicht in der Meldung');
  begrenzungZuruecksetzen();
  assert.equal(codeNoetig(cfg, { headers: { 'cf-connecting-ip': '1.1.1.1' }, socket: { remoteAddress: '172.30.33.1' } }), true);
  assert.equal(codeNoetig(cfg, { headers: {}, socket: { remoteAddress: '192.168.0.9' } }), false);
});

test('Beitritt über das Netz: ohne Code abgewiesen, falscher Code abgewiesen, richtiger Code und Heimnetz-Ausnahme ok; /info und Datei-Abruf', async () => {
  begrenzungZuruecksetzen();
  const port = await freierPort(), s = await starte({ port, leise: true, optionen: { zombies_grund: 0, zombies_je_spieler: 0, horde_je_spieler: 0 }, einstellungsDatei: path.join(tmp, 'netz.json') });
  const url = `http://127.0.0.1:${port}`, zu = () => s.gracefullyShutdown(false).catch(() => {});
  try {
  s.einstellungenAnwenden({ zugangscode: 'tor-4711', heimnetzFrei: false });
  const info = await (await fetch(url + '/info')).json(); assert.equal(info.code, true);
  assert.equal((await fetch(url + '/index.html')).status, 200, 'Dateien ohne Code');
  assert.equal((await fetch(url + '/info', { headers: { 'cf-connecting-ip': '1.2.3.4' } })).status, 200);
  await assert.rejects(new Client(url).create('zombi3d', { name: 'Ohne' }), /Zugangscode/);
  await assert.rejects(new Client(url).create('zombi3d', { name: 'Falsch', code: 'nein' }), /Falscher Zugangscode/);
  const ok = await new Client(url).create('zombi3d', { name: 'Richtig', code: 'tor-4711' }); assert.ok(ok.sessionId);
  const zweiter = await new Client(url).joinById(ok.roomId, { name: 'Zwei', code: 'tor-4711' }); assert.ok(zweiter.sessionId, 'Beitritt in bestehenden Raum ebenfalls geprüft');
  await assert.rejects(new Client(url).joinById(ok.roomId, { name: 'Dritter' }), /Zugangscode/);
  // Tunnel-Anfrage (CF-Kopf) mit gefälschtem Socket-Kopf: wird abgewiesen, der Kopf gilt nie vom Client
  const roh = (kopf, code) => fetch(url + '/matchmake/joinOrCreate/zombi3d', { method: 'POST', headers: { 'Content-Type': 'application/json', ...kopf }, body: JSON.stringify({ name: 'Roh', ...(code ? { code } : {}) }) });
  const gefaelscht = { 'cf-connecting-ip': '1.2.3.4', 'x-z3d-sockel': '192.168.0.5' };
  s.einstellungenAnwenden({ heimnetzFrei: true });
  assert.equal((await roh(gefaelscht)).status, 403, 'Tunnel ohne Code abgewiesen, auch bei gefälschtem Heimnetz-Kopf');
  assert.equal((await roh({ ...gefaelscht, 'cf-connecting-ip': '1.2.3.5' }, 'tor-4711')).status, 200, 'Tunnel mit Code ok');
  assert.equal((await (await fetch(url + '/info')).json()).code, false, 'Heimnetz: kein Feld nötig');
  const heim = await new Client(url).joinById(ok.roomId, { name: 'Heim' }); assert.ok(heim.sessionId, 'Heimnetz ohne Code');
  s.einstellungenAnwenden({ zugangLoeschen: true });
  assert.equal((await (await fetch(url + '/info')).json()).code, false);
  await Promise.all([ok.leave(), zweiter.leave(), heim.leave()]);
  } finally { await zu(); }
});

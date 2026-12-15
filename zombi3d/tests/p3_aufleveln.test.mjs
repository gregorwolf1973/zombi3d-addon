// P3.4: Aufleveln – Punkte werden Erfahrung, je Stufe ein Fähigkeitspunkt auf die Grundstärke des Helden (Obergrenzen), je Spielername dauerhaft
// gespeichert (robust), in der Verwaltung einstellbar, abschaltbar und zurücksetzbar.
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { Client } from '@colyseus/sdk';
import { starte } from '../server/index.mjs';
import { SpielRaum } from '../server/raum.mjs';
import { GRUPPEN, bereinige, laufzeit } from '../server/einstellungen.mjs';
import { fortschritt, xpFuerAufstieg, punkteGesamt, plusBegrenzt, darfSteigen, MAX_LEVEL } from '../gemeinsam/erfahrung.mjs';
import { ErfahrungDatei } from '../server/erfahrung.mjs';
import { HELD_STUFEN, MAX_STUFE, wirkung } from '../gemeinsam/faehigkeiten.mjs';
import { freierPort, bis, warte } from './hilfe.mjs';

const ordner = fs.mkdtempSync(path.join(os.tmpdir(), 'z3d-stufen-'));

test('Rechnung wie im 2D-Spiel, Obergrenzen, Verwaltung', () => {
  assert.equal(xpFuerAufstieg(1), 100); assert.equal(xpFuerAufstieg(4), 800);
  assert.deepEqual(fortschritt(0), { level: 1, im: 0, bis: 100 }); assert.deepEqual(fortschritt(100 + 283 + 5), { level: 3, im: 5, bis: xpFuerAufstieg(3) });
  assert.equal(fortschritt(1e12).level, MAX_LEVEL); assert.equal(punkteGesamt(30, 10), 10); assert.equal(punkteGesamt(1, 10), 0);
  assert.deepEqual(Object.values(plusBegrenzt({ zielen: 4, tempo: 9, leben: -2, quatsch: 3 }, 6)), [4, 2, 0, 0, 0, 0, 0]);
  assert.equal(darfSteigen('susi', { sanitaeter: 1 }, 'sanitaeter'), false, 'Grund 4 + 1 = Obergrenze'); assert.ok(darfSteigen('susi', {}, 'tragen')); assert.ok(!darfSteigen('susi', {}, 'fliegen'));
  assert.ok(GRUPPEN.some(g => g.id === 'aufleveln'));
  assert.deepEqual(laufzeit(bereinige({})).aufleveln, { an: true, faktor: 100, basis: 100, max: 10 });
});

test('Datei: nur Name, Erfahrung und Punkte; kaputt oder unsinnig schadet nicht', () => {
  const d = path.join(ordner, 'x.json'), a = new ErfahrungDatei(d);
  a.holen('Anna').xp = 500; a.holen('anna').s.tempo = 2; a.merken(); a.speichern();
  assert.deepEqual(new ErfahrungDatei(d).lesen('ANNA'), { name: 'Anna', xp: 500, s: { zielen: 0, tempo: 2, leben: 0, ausdauer: 0, leise: 0, sanitaeter: 0, tragen: 0 } });
  fs.writeFileSync(d, '{"liste":[{"name":"B","xp":-4},{"name":"C","xp":10,"s":{"tempo":99}},7]}');
  const b = new ErfahrungDatei(d); assert.equal(b.liste.size, 1); assert.equal(b.lesen('C').s.tempo, MAX_STUFE);
  fs.writeFileSync(d, 'kein json'); assert.equal(new ErfahrungDatei(d).liste.size, 0); assert.ok(fs.existsSync(d + '.kaputt'));
});

let server, url;
const start = async () => { const port = await freierPort(); url = `http://127.0.0.1:${port}`; server = await starte({ port, leise: true, datenOrdner: ordner, verwaltungLokal: true, optionen: { zombies_grund: 0, zombies_je_spieler: 0, horde_je_spieler: 0, bots: 1, afk_sekunden: 0, faehigkeiten: true } }); };
before(start);
after(async () => { await server.gracefullyShutdown(false).catch(() => {}); fs.rmSync(ordner, { recursive: true, force: true }); });

async function beitreten(sitzung, figur) { // mit Konto: nur dann bleibt die Erfahrung gespeichert
  const c = await new Client(url).joinOrCreate('zombi3d', { sitzung, figur }), s = { c, ef: null, staerke: null, meldungen: [] };
  c.onMessage('ef', m => { s.ef = m; }); c.onMessage('staerke', m => { s.staerke = m; }); c.onMessage('meldung', t => s.meldungen.push(t)); c.onMessage('*', () => {});
  await bis(() => [...SpielRaum.alle].some(r => r.lauf.has(c.sessionId)) && s.ef);
  s.raum = [...SpielRaum.alle].find(r => r.lauf.has(c.sessionId)); s.l = s.raum.lauf.get(c.sessionId);
  return s;
}

test('Im Spiel: Punkte → Stufe → Fähigkeit wirkt, bleibt über Neustart, Heldenwechsel und Zurücksetzen', async () => {
  const { sitzung } = await SpielRaum.konten.registrieren({ mail: 'timo@example.org', name: 'Timo', passwort: 'nur-ein-test' });
  let s = await beitreten(sitzung, 'susi');
  const { raum, l, c } = s, sid = c.sessionId, grund = HELD_STUFEN.susi;
  assert.deepEqual([s.ef.an, s.ef.level, s.ef.frei, s.ef.max], [true, 1, 0, 10]);
  c.send('efPlus', 'tempo'); await warte(200); assert.equal(l.st.s.tempo, grund.tempo, 'ohne Punkt nichts');
  raum.punkte.gib(sid, 400);
  await bis(() => s.ef.frei === 2); assert.equal(s.ef.level, 3); assert.ok(s.meldungen.some(t => /Stufe 3/.test(t)));
  c.send('efPlus', 'tempo'); await bis(() => s.ef.plus.tempo === 1);
  assert.equal(l.st.s.tempo, grund.tempo + 1); assert.equal(l.tempoF, wirkung.tempo(l.st)); await bis(() => s.staerke.s.tempo === grund.tempo + 1);
  c.send('efPlus', 'tragen'); await bis(() => s.ef.frei === 0); c.send('efPlus', 'leben'); await warte(200); assert.equal(l.st.s.leben, grund.leben);
  c.send('efNeu'); await bis(() => s.ef.frei === 2); assert.equal(l.st.s.tempo, grund.tempo);
  c.send('efPlus', 'sanitaeter'); await bis(() => s.ef.plus.sanitaeter === 1); c.send('efPlus', 'sanitaeter'); await warte(200); assert.equal(l.st.s.sanitaeter, MAX_STUFE, 'Obergrenze');
  // Bots leveln nicht
  const [bsid] = raum.bots.botListe()[0]; raum.punkte.gib(bsid, 5000); assert.equal(raum.erfahrung.datei.liste.size, 1);
  await c.leave(); await bis(() => SpielRaum.alle.size === 0);
  await server.gracefullyShutdown(false).catch(() => {}); await start();
  s = await beitreten(sitzung, 'rb_sanitaeter');
  assert.equal(s.ef.level, 3); assert.equal(s.l.st.s.sanitaeter, HELD_STUFEN.rb_sanitaeter.sanitaeter + 1, 'je Konto gespeichert, gilt auch mit anderem Helden');
  // höchstens verteilbare Punkte und abschalten
  server.einstellungenAnwenden({ aufleveln: { max: 0 } }); await bis(() => s.ef.max === 0); assert.equal(s.l.st.s.sanitaeter, HELD_STUFEN.rb_sanitaeter.sanitaeter);
  server.einstellungenAnwenden({ aufleveln: { max: 10, an: false } }); await bis(() => s.ef.an === false); assert.equal(s.l.st.s.sanitaeter, HELD_STUFEN.rb_sanitaeter.sanitaeter);
  server.einstellungenAnwenden({ aufleveln: { an: true } }); await bis(() => s.ef.an); assert.equal(s.l.st.s.sanitaeter, HELD_STUFEN.rb_sanitaeter.sanitaeter + 1);
  // Verwaltung: zurücksetzen
  const r = await (await fetch(url + '/verwaltung/erfahrung/leeren', { method: 'POST', body: '{}', headers: { 'Content-Type': 'application/json' } })).json();
  assert.equal(r.erfahrung, 0); await bis(() => s.ef.level === 1); assert.equal(s.l.st.s.sanitaeter, HELD_STUFEN.rb_sanitaeter.sanitaeter);
  assert.deepEqual(JSON.parse(fs.readFileSync(path.join(ordner, 'erfahrung.json'), 'utf8')).liste, []);
  await s.c.leave();
});

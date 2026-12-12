// Ausbildung Schritt 2: Station Erste Hilfe am Schießstand (gemeinsam/erstehilfe.mjs, server/erstehilfe.mjs, server/ausbildung.mjs).
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { Client } from '@colyseus/sdk';
import { matchMaker } from '@colyseus/core';
import { starte } from '../server/index.mjs';
import { SpielRaum } from '../server/raum.mjs';
import { AusbildungDatei } from '../server/ausbildung.mjs';
import { Woerterbuch } from '../client/uebersetzung.mjs';
import { EH, EH_STUFEN, FAELLE, FALL, GRIFFE, UEBERGABE, ZONEN, EH_SAETZE, uebungNeu, griffWaehlen, miniFertig, weiter, zeitSchritt, uebungAusgabe, uebergabeWaehlen, tippGeben, koerperUntersuchen, saetze, sprechSchluessel, fallWiederholen } from '../gemeinsam/erstehilfe.mjs';
import { freierPort, bis } from './hilfe.mjs';

// eine Übung fehlerfrei lösen (Minispiele gut)
function loesen(u, takt = { rate: 110, anteil: 0.9 }) {
  while (!u.ende) {
    const F = FALL[u.fall.id];
    for (const schritt of F.folge) for (const id of schritt) { griffWaehlen(u, id); if (u.fall.mini) miniFertig(u, u.fall.mini.art === 'takt' ? takt : { fertig: true }); }
    if (u.fall.uebergabe) uebergabeWaehlen(u, u.fall.uebergabe.reihe.indexOf(0));
    assert.ok(u.fall.geloest, `${F.id} gelöst`); weiter(u);
  }
}

test('Fälle: jede Stufe hat genug, alle Handgriffe gibt es, Ablenker gehören nicht zur Lösung, jede Seite ist ein Wiki-Name', () => {
  for (const s of EH_STUFEN) assert.ok(FAELLE.filter(f => f.stufe === s.n).length >= EH.faelle, `Stufe ${s.n}`);
  for (const f of FAELLE) {
    const loesung = new Set(f.folge.flat());
    for (const g of [...loesung, ...f.ablenker]) assert.ok(GRIFFE[g], `${f.id}: ${g}`);
    for (const g of f.ablenker) { assert.ok(!loesung.has(g), `${f.id}: Ablenker ${g} ist Teil der Lösung`); assert.ok(f.falsch?.[g] || GRIFFE[g].falsch, `${f.id}: ${g} ohne Begründung`); }
    assert.ok(loesung.size + f.ablenker.length <= 10, `${f.id}: höchstens 10 Knöpfe (Tasten 1–0)`);
    assert.match(f.seite, /^[a-z0-9_:]+$/); assert.ok(f.merke && f.lage && f.titel);
    for (const p of f.puppen) assert.ok(['ruecken', 'seite', 'sitzen', 'beine'].includes(p.pose));
  }
});

test('Ablauf: richtig lösen = bestanden, Puppe ändert sich, Befund erscheint', () => {
  const u = uebungNeu(1, () => 0.3);
  assert.equal(u.faelle.length, EH.faelle); assert.equal(new Set(u.faelle).size, EH.faelle);
  const a = uebungAusgabe(u); assert.ok(a.fall.knoepfe.length >= 7 && !('folge' in a.fall), 'keine Lösung in der Ausgabe');
  loesen(u);
  assert.equal(u.ende.bestanden, true); assert.equal(u.ende.fehler, 0); assert.equal(u.ende.faelle.length, EH.faelle);
});

test('Fehler: falscher Handgriff, zu früh, schlechter Takt; zu viele Fehler = nicht bestanden', () => {
  const u = uebungNeu(1); u.faelle = ['b_hlw', 'b_seitenlage', 'b_blutung']; u.i = -1; weiterStart(u);
  assert.equal(griffWaehlen(u, 'seitenlage').ok, false); assert.match(u.fall.verlauf.at(-1).text, /Schnappatmung/);
  assert.equal(griffWaehlen(u, 'seitenlage').ok, false); assert.equal(u.fehler, 1, 'gesperrter Knopf zählt nicht doppelt');
  assert.match(griffWaehlen(u, 'hlw').text, /Zu früh/); assert.equal(u.fehler, 2);
  griffWaehlen(u, 'hlw'); assert.equal(u.fehler, 2, '„zu früh“ zählt je Handgriff einmal');
  for (const id of ['umgebung', 'ansprechen', 'atmung', 'notruf']) assert.equal(griffWaehlen(u, id).ok, true, id);
  assert.match(u.fall.befund.join(' '), /keine normale Atmung/i);
  griffWaehlen(u, 'hlw'); assert.equal(u.fall.mini.art, 'takt'); assert.equal(u.fall.mini.zyklen, EH.zyklen);
  miniFertig(u, { rate: 80, anteil: 0.2 }); assert.equal(u.fehler, 3); assert.ok(u.fall.verlauf.some(v => !v.ok && /Zu langsam/.test(v.text)));
  assert.equal(u.fall.geloest, true); weiter(u); loesen(u);
  assert.equal(u.ende.bestanden, false); assert.match(u.ende.grund, /Zu viele Fehler/);
  assert.equal(u.ende.faelle[0].fehler.length, 3);
});
function weiterStart(u) { u.ende = null; u.i = -1; u.fall = { geloest: true }; weiter(u); }

test('Puppen und Minispiele: Seitenlage, Tourniquet bei Puppe B, AED mit einem Durchgang', () => {
  const u = uebungNeu(1); u.faelle = ['b_seitenlage']; weiterStart(u);
  for (const id of ['umgebung', 'ansprechen', 'notruf', 'atmung', 'seitenlage']) griffWaehlen(u, id);
  assert.equal(u.fall.puppen[0].pose, 'seite');
  const g = uebungNeu(4); g.faelle = ['g_triage']; weiterStart(g);
  for (const id of ['sichern', 'triage', 'b_tq']) griffWaehlen(g, id);
  assert.equal(g.fall.mini.art, 'halten'); miniFertig(g, { fertig: true });
  assert.equal(g.fall.puppen[1].tq, true); assert.ok(!g.fall.puppen[2].tq);
  const h = uebungNeu(2); h.faelle = ['h_aed']; weiterStart(h);
  for (const id of ['umgebung', 'ansprechen', 'notruf_aed', 'atmung', 'hlw']) griffWaehlen(h, id);
  assert.equal(h.fall.mini.zyklen, 1);
});

test('Zeit: läuft nur im Fall, Ablauf beendet die Übung', () => {
  const u = uebungNeu(1); zeitSchritt(u, 10); assert.equal(u.zeit, 10);
  u.fall.geloest = true; zeitSchritt(u, 10); assert.equal(u.zeit, 10, 'Pause zwischen den Fällen zählt nicht');
  u.fall.geloest = false; zeitSchritt(u, u.limit); assert.equal(u.ende.bestanden, false); assert.equal(u.ende.grund, 'Zeit abgelaufen');
});

test('Speicher: bestes Ergebnis je Name, robust beim Laden', () => {
  const ord = fs.mkdtempSync(path.join(os.tmpdir(), 'eh-')), datei = path.join(ord, 'ausbildung.json');
  const d = new AusbildungDatei(datei);
  assert.equal(d.eintragen('Gregor', 'eh', 1, { zeit: 200, fehler: 1 }, '2026-12-11'), true);
  assert.equal(d.eintragen('gregor', 'eh', 1, { zeit: 250, fehler: 1 }), false, 'schlechter bleibt draußen');
  assert.equal(d.eintragen('GREGOR', 'eh', 1, { zeit: 260, fehler: 0 }, '2026-12-12'), true, 'weniger Fehler zählt mehr');
  const neu = new AusbildungDatei(datei);
  assert.deepEqual(neu.lesen('gregor').eh['1'], { zeit: 260, fehler: 0, am: '2026-12-11' });
  assert.equal(neu.stufe('Gregor'), 1);
  fs.writeFileSync(datei, '{kaputt'); assert.equal(new AusbildungDatei(datei).liste.size, 0);
});

// ---- im Stand-Raum
let server, port, c, raum, nachrichten = [];
before(async () => {
  port = await freierPort();
  server = await starte({ port, leise: true, optionen: { zombies_grund: 0, zombies_je_spieler: 0, horde_je_spieler: 0, menschen: 0, schiessstand: { an: true } } });
  c = await new Client(`http://127.0.0.1:${port}`).joinOrCreate('schiessstand', { name: 'Sani' });
  c.onMessage('*', (art, d) => nachrichten.push([art, d]));
  await bis(() => c.state?.spieler?.has(c.sessionId));
  raum = matchMaker.getLocalRoomById(c.roomId);
});
after(async () => { await c?.leave().catch(() => {}); await server.gracefullyShutdown(false).catch(() => {}); });
const letzte = art => nachrichten.filter(([a]) => a === art).at(-1)?.[1];
const warte = async (art, n = nachrichten.length) => { await bis(() => nachrichten.slice(n).some(([a]) => a === art)); return nachrichten.slice(n).filter(([a]) => a === art).at(-1)[1]; };

test('Stand: Station gefunden (links hinter der Startreihe, frei), an Client geschickt, Sanitätsstelle dort', async () => {
  const eh = raum.welt.standEh, m = raum.welt.standMitte, B = raum.welt.standBahn;
  assert.ok(eh, 'Platz gefunden');
  for (const p of [eh.tafel, ...eh.puppen]) {
    const dx = p.x - m.x, dz = p.z - m.z, ent = dx * B.ux + dz * B.uz, quer = dx * B.uz - dz * B.ux;
    assert.ok(ent < -3 && quer > 8 && Math.hypot(dx, dz) < 60, `hinter der Linie, links (ent ${ent.toFixed(1)}, quer ${quer.toFixed(1)})`);
  }
  await bis(() => letzte('stand')?.eh && letzte('san'));
  assert.equal(letzte('stand').eh.puppen.length, 3);
  const san = letzte('san'); assert.equal(san.length, 3); assert.ok(Math.hypot(san[0] / 100 - eh.san.x, san[1] / 100 - eh.san.z) < 0.02);
});

test('Stand: Menü nur an der Tafel, Stufe 2 erst nach Stufe 1, Übung kniend, bestanden wird gespeichert', async () => {
  const l = raum.lauf.get(c.sessionId), t = raum.welt.standEh.tafel;
  let n = nachrichten.length; c.send('ehMenue'); assert.match(await warte('meldung', n), /Tafel/);
  l.x = t.x + 1; l.z = t.z;
  n = nachrichten.length; c.send('ehMenue'); const menue = await warte('ehMenue', n);
  assert.deepEqual(menue.stufen.map(s => s.frei), [true, false, false, false]);
  n = nachrichten.length; c.send('ehStart', 2); assert.match(await warte('meldung', n), /Stufe davor/);
  n = nachrichten.length; c.send('ehStart', 1); let e = await warte('eh', n);
  assert.equal(e.stufe, 1); assert.equal(e.anzahl, EH.faelle);
  const k = raum.welt.standEh.knien[1]; assert.ok(Math.hypot(l.x - k.x, l.z - k.z) < 0.01, 'kniet an der mittleren Puppe');
  await bis(() => c.state.spieler.get(c.sessionId)?.anim === 'helfen');
  const u = raum.eh.u.get(c.sessionId);
  while (!u.ende) {
    for (const s of FALL[u.fall.id].folge) for (const id of s) {
      n = nachrichten.length; c.send('ehGriff', id); e = await warte('eh', n);
      if (e.fall.mini) { n = nachrichten.length; c.send('ehMini', e.fall.mini.art === 'takt' ? { rate: 110, anteil: 1 } : { fertig: true }); e = await warte('eh', n); }
    }
    assert.ok(e.fall.geloest && e.fall.merke);
    n = nachrichten.length; c.send('ehWeiter'); e = await warte('eh', n);
  }
  assert.equal(e.ende.bestanden, true);
  assert.equal(SpielRaum.ausbildung.stufe('Sani'), 1);
  n = nachrichten.length; c.send('ehZu'); assert.equal(await warte('eh', n), null);
  await bis(() => c.state.spieler.get(c.sessionId)?.anim !== 'helfen');
  l.x = t.x + 1; l.z = t.z; n = nachrichten.length; c.send('ehMenue'); assert.equal((await warte('ehMenue', n)).stufen[1].frei, true, 'Stufe 2 frei');
});

test('Übergabe ab Stufe 2: erst nach dem letzten Handgriff, falsche Wahl = Fehler, richtige löst den Fall; Lösung nicht erkennbar', () => {
  for (const f of FAELLE.filter(f => f.stufe >= 2)) { const ue = UEBERGABE[f.id]; assert.ok(ue && ue.length === 3 && ue[1][1] && ue[2][1], f.id); }
  for (const f of FAELLE.filter(f => f.stufe === 1)) assert.ok(!UEBERGABE[f.id], f.id);
  const u = uebungNeu(2, () => 0.4); u.faelle = ['h_schock', 'h_aed', 'h_verbrennung']; weiterStart(u);
  for (const id of ['notruf', 'hinlegen', 'beine_hoch', 'zudecken']) griffWaehlen(u, id);
  assert.equal(u.fall.geloest, false); const a = uebungAusgabe(u).fall.uebergabe;
  assert.equal(a.wahl.length, 3); assert.ok(!JSON.stringify(a).includes('reihe'));
  assert.equal(griffWaehlen(u, 'wasser').ok, false, 'während der Übergabe keine Handgriffe'); assert.equal(u.fehler, 0);
  const falsch = u.fall.uebergabe.reihe.findIndex(k => k !== 0);
  assert.equal(uebergabeWaehlen(u, falsch).ok, false); assert.equal(u.fehler, 1); assert.equal(uebungAusgabe(u).fall.uebergabe.wahl[falsch].falsch, true);
  assert.equal(uebergabeWaehlen(u, falsch).ok, false); assert.equal(u.fehler, 1, 'gesperrte Antwort zählt nicht doppelt');
  assert.equal(uebergabeWaehlen(u, u.fall.uebergabe.reihe.indexOf(0)).ok, true); assert.equal(u.fall.geloest, true);
  weiter(u); loesen(u); assert.ok(u.ende.faelle[0].uebergabe.startsWith('Frau'));
});

test('Lernmodus (jede Stufe, alle Fälle, Wiederholen): Tipp nach Fehler und auf Wunsch, keine Zeitgrenze, nie bestanden/gespeichert', () => {
  const u = uebungNeu(1, () => 0.2, true); assert.equal(u.lernen, true); assert.equal(uebungNeu(2, Math.random, true).lernen, true); assert.equal(u.faelle.length, 8); assert.equal(uebungNeu(1, Math.random, true, 'b_krampf').faelle[0], 'b_krampf'); assert.equal(uebungNeu(1).faelle.length, 3);
  u.faelle = ['b_hlw', 'b_seitenlage', 'b_blutung']; weiterStart(u);
  assert.equal(uebungAusgabe(u).fall.tipp, null);
  griffWaehlen(u, 'seitenlage'); assert.deepEqual(uebungAusgabe(u).fall.tipp.griffe, ['umgebung'], 'nach einem Fehler zeigt Jan den nächsten Schritt');
  griffWaehlen(u, 'umgebung'); assert.equal(uebungAusgabe(u).fall.tipp, null);
  tippGeben(u); assert.deepEqual(uebungAusgabe(u).fall.tipp.griffe, ['ansprechen']);
  zeitSchritt(u, 10000); assert.equal(u.ende, null, 'keine Zeitgrenze');
  const n = uebungNeu(1, () => 0.2); tippGeben(n); assert.equal(uebungAusgabe(n).fall.tipp, null, 'in der Prüfung kein Tipp');
  const g = uebungNeu(1, () => 0.3, true); loesen(g); assert.equal(g.ende.bestanden, false); assert.equal(g.ende.lernen, true);
  const w = uebungNeu(2, Math.random, true), id0 = w.fall.id; griffWaehlen(w, w.fall.knoepfe[0]); assert.ok(fallWiederholen(w)); assert.equal(w.fall.id, id0); assert.equal(w.i, 0); assert.equal(w.fall.erledigt.length, 0);
  assert.equal(fallWiederholen(uebungNeu(2)), false, 'in der Prüfung nicht');
});

test('Körperbild: Befund je Zone, Kopf erledigt Ansprechen/Atmung, Abtasten des ganzen Körpers = sweep, kein Fehler', () => {
  const u = uebungNeu(1); u.faelle = ['b_blutung', 'b_hlw', 'b_unfall']; weiterStart(u);
  koerperUntersuchen(u, 'arm_l'); assert.match(u.fall.verlauf.at(-1).text, /Starke Blutung/); assert.equal(u.fall.verlauf.at(-1).ort, ZONEN.arm_l);
  koerperUntersuchen(u, 'bein_r'); assert.match(u.fall.verlauf.at(-1).text, /Keine Verletzung/);
  assert.equal(koerperUntersuchen(u, 'quatsch').ok, false); assert.equal(u.fehler, 0);
  for (const id of ['umgebung', 'abdruecken', 'notruf', 'hinlegen', 'druckverband']) { griffWaehlen(u, id); if (u.fall.mini) miniFertig(u, { fertig: true }); }
  koerperUntersuchen(u, 'arm_l'); assert.match(u.fall.verlauf.at(-1).text, /Verband sitzt/);
  const h = uebungNeu(1); h.faelle = ['b_hlw', 'b_blutung', 'b_unfall']; weiterStart(h);
  griffWaehlen(h, 'umgebung'); koerperUntersuchen(h, 'kopf'); assert.ok(h.fall.erledigt.includes('ansprechen'), 'Kopf = ansprechen');
  koerperUntersuchen(h, 'kopf'); assert.ok(h.fall.erledigt.includes('atmung'), 'dann Atmung prüfen');
  const s = uebungNeu(3); s.faelle = ['s_brust', 's_leiste', 's_beschuss']; weiterStart(s);
  for (const z of Object.keys(ZONEN).slice(0, -1)) { koerperUntersuchen(s, z); assert.ok(!s.fall.erledigt.includes('sweep'), z); }
  koerperUntersuchen(s, Object.keys(ZONEN).at(-1)); assert.ok(s.fall.erledigt.includes('sweep'), 'alle Zonen abgetastet = sweep');
  koerperUntersuchen(s, 'kopf'); assert.ok(s.fall.erledigt.includes('atemweg'));
  koerperUntersuchen(s, 'brust'); assert.match(s.fall.verlauf.at(-1).text, /zischt/); assert.equal(s.fehler, 0);
});

test('Stimme: Sätze und Schlüssel stabil, Jans Kernsätze sind vertont (client/toene/eh/liste.json)', () => {
  assert.deepEqual(saetze('Merke: Er atmet. Herzdruckmassage 30 : 2! Gut'), ['Merke:', 'Er atmet.', 'Herzdruckmassage 30 : 2!', 'Gut']);
  assert.equal(sprechSchluessel('Gut.'), sprechSchluessel('Gut.')); assert.notEqual(sprechSchluessel('Gut.'), sprechSchluessel('Gut.', 'en')); assert.match(sprechSchluessel('Good.', 'en'), /^en_/);
  const liste = new Set(JSON.parse(fs.readFileSync(new URL('../client/toene/eh/liste.json', import.meta.url), 'utf8')));
  // Kernsätze; Antwort- und Übergabe-Texte („Antworten vorlesen“) sind auf Deutsch bis Januar stumm (Luvvoice-Kontingent), englisch alle
  // 12.12.: die 17 neuen Fälle sind deutsch noch nicht vertont (Luvvoice-Kontingent erst im Januar), englisch schon (Piper)
  const NEU = new Set(['b_ersticken', 'b_krampf', 'b_schlaganfall', 'b_herzinfarkt', 'h_unterzucker', 'h_bruch', 'h_kopf', 'h_allergie', 's_amputation', 's_bewusstlos', 's_ventil', 's_nachziehen', 'g_fahrzeug', 'g_kopf', 'g_triage2', 'g_nass', 'g_schock']);
  const alt = FAELLE.filter(f => !NEU.has(f.id));
  const pflicht = [EH_SAETZE.gruss, EH_SAETZE.pruefung, ...alt.map(f => f.lage), ...alt.map(f => f.merke), ...Object.entries(UEBERGABE).filter(([id]) => !NEU.has(id)).flatMap(([, u]) => [u[1][1], u[2][1]])];
  const fehlt = pflicht.flatMap(saetze).filter(s => !liste.has(sprechSchluessel(s)));
  const en = new Woerterbuch(JSON.parse(fs.readFileSync(new URL('../client/texte/en.json', import.meta.url), 'utf8')));
  const fehltEn = [...Object.values(UEBERGABE).flatMap(u => [u[0], u[1][1], u[2][1]]), ...FAELLE.flatMap(f => [f.lage, f.merke])].flatMap(t => saetze(en.t(t))).filter(s => !liste.has(sprechSchluessel(s, 'en')));
  fehlt.push(...fehltEn);
  assert.deepEqual(fehlt, [], 'neu vertonen: node tools/eh_sprechtexte.mjs … && tools/eh_stimme.py …');
});


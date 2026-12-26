// 24.12. Feldzug (server/feldzug.mjs): Fortschritt je Gebiet gespeichert, Front rückt je Runde näher, nach dem Endkampf wechselt der laufende Server die Welt, Ausrüstung bleibt
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { Client } from '@colyseus/sdk';
import { matchMaker } from '@colyseus/core';
import { starte } from '../server/index.mjs';
import { SpielRaum } from '../server/raum.mjs';
import { Feldzug } from '../server/feldzug.mjs';
import { frontAbstand } from '../gemeinsam/feldzug.mjs';
import { istHasel } from '../gemeinsam/baeume.mjs';
import { begrenzungZuruecksetzen } from '../server/superuser.mjs';
import { freierPort, bis } from './hilfe.mjs';

const ordner = () => fs.mkdtempSync(path.join(os.tmpdir(), 'z3d-feldzug-'));
const einst = (mehr = {}) => ({ spielart: 'gefecht', level: 'geretsried', truppen: { auftraege: true, rundeAuftraege: 2, siegRunden: 3, feldzugFront: 60, ...mehr } });

test('Feldzug: Runde und Endkampf aus den erfüllten Aufträgen, je Gebiet gespeichert, Niederlage kostet einen Auftrag', async () => {
  const datei = path.join(ordner(), 'feldzug.json'), E = einst(), ziele = [], bau = () => new Feldzug({ datei, einst: () => E, folge: () => ['geretsried', 'koenigsdorf'], wechseln: async (id, o) => { ziele.push([id, o.neu]); E.level = id; } });
  let F = bau(); assert.deepEqual(F.stand(), { erfuellt: 0, runde: 1, endkampf: false });
  F.merken(3); F = bau(); assert.deepEqual(F.stand(), { erfuellt: 3, runde: 2, endkampf: false }, 'nach einem Neustart noch da');
  F.merken(6); assert.deepEqual(F.stand(), { erfuellt: 6, runde: 3, endkampf: true });
  F.niederlage(); assert.deepEqual(F.stand(), { erfuellt: 5, runde: 3, endkampf: false }, 'ein Auftrag bis zum nächsten Endkampf');
  assert.equal(F.weiterText(), 'Königsdorf-Wiesen'); await F.weiter(); assert.deepEqual(F.stand(), { erfuellt: 0, runde: 1, endkampf: false }); assert.equal(F.info().nr, 2);
  F.zaehlen('feinde', 12); F.zaehlen('zeit', 61); F.zaehlen('amBoden'); F.merken(1); F.merken(2); F.niederlage(); F = bau();   // Rückblick: Zahlen je Gebiet, nach einem Neustart noch da
  const r = F.rueckblick(); assert.equal(r.gewonnen, 1); assert.deepEqual(r.gebiete.map(g => g.id), ['geretsried', 'koenigsdorf']); assert.deepEqual(r.gebiete[1].zahlen, [61, 2, 12, 0, 1, 1]); assert.deepEqual(r.gebiete[0].zahlen.slice(1, 3), [6, 0]);
  for (const g of r.gebiete) { assert.ok(g.text.length > 40, g.id); assert.ok(fs.existsSync(new URL(`../client/feldzug/${g.id}.webp`, import.meta.url)), g.id); }
  assert.equal(F.weiterText(), null); await F.weiter(); assert.equal(F.info().gewonnen, 1); assert.deepEqual(F.d.bilanz, {}, 'neuer Feldzug zählt von vorn'); assert.deepEqual(ziele, [['koenigsdorf', false], ['geretsried', true]], 'nach dem letzten Gebiet von vorn');
  E.truppen.feldzug = false; assert.equal(F.stand(), null); E.truppen.feldzug = true; E.truppen.siegRunden = 0; assert.equal(F.stand(), null, 'ohne Einsatzende kein Feldzug'); E.truppen.siegRunden = 3; E.spielart = 'zombies'; assert.equal(F.stand(), null);
});

test('Front: in Geretsried je Runde 60 m näher, in der letzten Runde der eingestellte Abstand; Königsdorf bleibt', () => {
  assert.deepEqual([1, 2, 3].map(r => frontAbstand(120, r, 3, 60)), [240, 180, 120]); assert.equal(frontAbstand(120, 1, 20, 60), 600); assert.equal(frontAbstand(120, 1, 3, 0), 120);
  const E = einst(), F = new Feldzug({ einst: () => E, folge: () => ['geretsried', 'koenigsdorf'], wechseln: async () => {} });
  assert.equal(F.linie(120, 1), 240); E.level = 'koenigsdorf'; assert.equal(F.linie(120, 1), 120);
});

test('Gebietswechsel im laufenden Server: Sieg in Geretsried → Königsdorf → wieder Geretsried; Weltstand je Gebiet, Ausrüstung bleibt beim Rückzug', async () => {
  begrenzungZuruecksetzen();
  const dir = ordner(), port = await freierPort(), info = async () => (await fetch(`http://127.0.0.1:${port}/info`)).json();
  const datei = path.join(dir, 'einstellungen.json'); fs.writeFileSync(datei, JSON.stringify({ spielart: { art: 'gefecht' }, bots: { afk: 0, vertretung: 0 }, truppen: { rundeAuftraege: 1, siegRunden: 2, siegNeu: 5, auftragPause: 3600, grund: 0, jeSpieler: 0, hoechstens: 0, haeuser: 0, einschlag: 0, kolonne: 0, aufklaerung: 0, grossangriff: 0 } }));
  const s = await starte({ port, leise: true, feldzug: true, einstellungsDatei: datei });
  try {
    const beitreten = async () => {
      const c = await new Client(`http://127.0.0.1:${port}`).joinOrCreate('zombi3d', { name: 'Anna' }), N = {}; for (const n of ['feldzug', 'abschluss', 'front', 'meldung']) c.onMessage(n, m => (N[n] ??= []).push(m)); c.onMessage('*', () => {});
      await bis(() => c.state?.spieler?.has(c.sessionId)); const raum = matchMaker.getLocalRoomById(c.roomId); raum.takten = () => {}; return { c, N, raum, l: raum.lauf.get(c.sessionId), weg: new Promise(r => c.onLeave(r)) };
    };
    const siegen = async S => {   // letzten Endkampf gewinnen und das Abschlussbild abwarten
      S.raum.einsatz.phase = 'endkampf'; S.raum.einsatz.ende(true, S.raum.einsatz.text.sieg.zerschlagen);
      assert.ok(await bis(() => S.N.abschluss?.length, 3000)); S.raum.einsatz.rest = 0; S.raum.einsatz.schritt(0.1); await S.weg;
    };
    let i = await info(); assert.equal(i.level.id, 'geretsried'); assert.deepEqual([i.feldzug.nr, i.feldzug.von, i.feldzug.runde, i.feldzug.ziel], [1, 4, 1, 2]);

    const A = await beitreten(), W1 = A.raum.welt, haseln = W1.kollision.baeume.filter(istHasel).length; assert.ok(haseln > 0);
    assert.match(A.N.meldung?.[0] ?? '', /Rückzugsgefecht/);
    A.raum.schritt(0.6); assert.equal(A.raum.gegner.front.d, 180, 'Runde 1 von 2: 60 m weiter weg');
    A.raum.aufgaben.rundeZaehlen(); assert.equal(A.raum.aufgaben.runde, 2); assert.equal(A.raum.gegner.front.d, 120); assert.ok(await bis(() => A.N.front?.at(-1)?.d === 120, 2000), 'neue Linie beim Client');
    s.einstellungenAnwenden({ truppen: { siegNeu: 6 } }); assert.equal(A.raum.gegner.front.d, 120, 'Änderung in der Verwaltung verschiebt die Linie nicht');
    assert.equal(JSON.parse(fs.readFileSync(path.join(dir, 'feldzug.json'))).erfuellt, 1);
    const baum = W1.kollision.baeume.findIndex(b => b && !istHasel(b)); A.raum.zerst.baumFaellen(baum, 0, false);
    A.l.inv.hinzu('medikit', 1); const vorrat = JSON.stringify(A.l.inv.speichern()); A.l.unten = true; A.l.lp = 0;   // liegt beim Wechsel am Boden: Ausrüstung bleibt trotzdem
    await siegen(A); assert.equal(A.N.abschluss[0].titel, '↩️ Rückzug nach Königsdorf'); assert.equal(A.N.abschluss[0].feldzug, 'Königsdorf-Wiesen'); assert.equal(A.N.feldzug[0].level, 'koenigsdorf');

    assert.ok(await bis(async () => (await info()).level.id === 'koenigsdorf', 60000)); i = await info(); assert.equal(i.feldzug.nr, 2); assert.equal(i.level.welt, 'welt_koenigsdorf');
    assert.equal(JSON.parse(fs.readFileSync(datei)).level, 'koenigsdorf', 'nach einem Neustart geht es dort weiter');
    assert.equal(Object.keys((await (await fetch(`http://127.0.0.1:${port}/ladeliste`)).json()).dateien).some(d => d.startsWith('welt_koenigsdorf/')), true, 'Ladeliste des neuen Gebiets');
    assert.ok(JSON.parse(fs.readFileSync(path.join(dir, 'welt.json'))).zerst.b.some(([k]) => k === baum), 'Schäden in Geretsried gesichert');
    await assert.rejects(new Client(`http://127.0.0.1:${port}`).joinOrCreate('schiessstand', { name: 'Bert' }), 'Schießstand nur in Geretsried');

    await assert.rejects(new Client(`http://127.0.0.1:${port}`).joinOrCreate('zombi3d', { name: 'Bert', level: 'geretsried' }), /Das Gebiet hat gewechselt/, 'wer noch die alte Welt geladen hat, muss neu laden');

    const B = await beitreten(); assert.notEqual(B.raum.welt, W1); assert.equal(B.raum.einst.level, 'koenigsdorf'); assert.equal(JSON.stringify(B.l.inv.speichern()), vorrat, 'Ausrüstung mitgenommen'); assert.equal(B.l.unten, false);
    B.raum.schritt(0.6); assert.equal(B.raum.gegner.front.d, 120);
    await siegen(B); assert.equal(B.N.abschluss[0].titel, '🎖️ Stellung gehalten!'); assert.equal(B.N.abschluss[0].feldzug, 'Kertsch');

    assert.ok(await bis(async () => (await info()).level.id === 'kertsch', 60000)); i = await info(); assert.equal(i.feldzug.nr, 3);
    const K = await beitreten(); await siegen(K); assert.equal(K.N.abschluss[0].titel, '🚢 Schiff versenkt!'); assert.equal(K.N.abschluss[0].feldzug, 'Wetrowsk');

    assert.ok(await bis(async () => (await info()).level.id === 'wetrowsk', 90000)); i = await info(); assert.equal(i.feldzug.nr, 4);
    const W = await beitreten(); await siegen(W); assert.equal(W.N.abschluss[0].titel, '🎖️ Der Feldzug ist gewonnen'); assert.match(W.N.abschluss[0].text, /Raketen sind zerstört/); assert.equal(W.N.abschluss[0].feldzug, ''); assert.equal(W.N.abschluss[0].rueck.gebiete.length, 4); assert.equal(W.N.abschluss[0].neuIn, 180);

    assert.ok(await bis(async () => (await info()).level.id === 'geretsried', 60000)); const C = await beitreten();
    assert.notEqual(JSON.stringify(C.l.inv.speichern()), vorrat, 'neuer Feldzug: Startausrüstung'); assert.equal(C.raum.welt.kollision.baeume.filter(istHasel).length, haseln, 'Haselsträucher wie vorher');
    assert.ok(C.raum.zerst.stand().b.some(([k]) => k === baum), 'gefällter Baum liegt noch'); assert.equal(SpielRaum.weltWechsel, false);
  } finally { await s.gracefullyShutdown(false).catch(() => {}); fs.rmSync(dir, { recursive: true, force: true }); }
});

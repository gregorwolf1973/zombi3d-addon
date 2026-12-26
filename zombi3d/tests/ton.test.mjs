// Etappe 4 (0.15.0): Geräuschwelt – Tonzuordnung, /info, tonEinst (Radio-Einstellung), Eilmeldung, Türschlag und im echten Chrome:
// Töne werden geladen und abgespielt (Zombies, Horde, Türen, Musik, Autoradio, Eilmeldung), ohne Fehler in der Konsole.
import { test, after } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { execFileSync } from 'node:child_process';
import { Client } from '@colyseus/sdk';
import { matchMaker } from '@colyseus/core';
import { starte } from '../server/index.mjs';
import { TON_KATALOG, TON_VORGABE, toeneZuordnen, musikFuerLevel, bereinigeToene, bereinigeMusikLevel, bereinigeRadio, MUSIK_LEVEL_VORGABE } from '../gemeinsam/toene.mjs';
import { grundwerte, bereinige, laufzeit } from '../server/einstellungen.mjs';
import { tonEinstellung } from '../server/radio.mjs';
import { chromeStarten, tabOeffnen } from '../../tools/cdp.mjs';
import { freierPort, bis } from './hilfe.mjs';

const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'zombi3d-ton-'));
after(() => { fs.rmSync(tmp, { recursive: true, force: true }); });
let chromeDa = true; try { execFileSync('google-chrome', ['--version'], { stdio: 'ignore' }); } catch { chromeDa = false; }
const sleep = ms => new Promise(r => setTimeout(r, ms));
const serverRaum = r => matchMaker.getLocalRoomById(r.roomId);

test('Tonzuordnung: nur vorhandene Dateien, Vorgaben, Bereinigung, Musik je Level', () => {
  const da = ['gewehr-schuss.mp3', 'dragon-studio-zombie-scream-324752.mp3', 'eilmeldung_allgemein.mp3', 'geoffharvey-infestation-382980.mp3'];
  const z = toeneZuordnen({}, da);
  assert.deepEqual(z.schussGewehr, { dateien: ['gewehr-schuss.mp3'], laut: 80 });
  assert.deepEqual(z.entdeckt.dateien, ['dragon-studio-zombie-scream-324752.mp3'], 'fehlende Dateien fallen weg, die vorhandene bleibt');
  assert.equal(z.schussPistole, undefined, 'keine Datei da → kein Eintrag (Client nimmt den erzeugten Ton)');
  assert.deepEqual(Object.keys(toeneZuordnen({}, [])).filter(k => !k.startsWith('schritt')).sort(), ['hausEinsturzGross', 'hausEinsturzKlein', 'hausKnirschen', 'turmAufschlag', 'erdregen', 'erdklumpen', 'helmTreffer', 'autoWalzen', 'stimmeMensch', 'stimmeSoldat', 'tuerSchlag', 'brettSchlag', 'holzBruch', 'fensterBruch', 'annageln', 'einschlag', 'einschlagHolz', 'funk', 'soldatRuf', 'soldatTreffer', 'soldatTod', 'verletzt', 'durstFrau', 'durstMann', 'truheLeer', 'baumGross', 'baumGrossAuf', 'baumMittel', 'baumMittelAuf', 'baumDuenn', 'stammBruch', 'fahrtGeaest'].sort().sort(), 'ohne Asset-Ordner nur die mitgelieferten Schritte, Tür- und Brettschläge (0.39.1), Stimmen (0.51.9), Explosionen (0.83.1), Funksprüche (0.84.3), Gefechtsrufe und Schmerzlaute (0.99.42)');
  // Änderungen ersetzen die Vorgabe
  assert.deepEqual(toeneZuordnen({ schussGewehr: { dateien: ['eilmeldung_allgemein.mp3'], laut: 10 } }, da).schussGewehr, { dateien: ['eilmeldung_allgemein.mp3'], laut: 10 });
  // jede Vorgabe gehört zu einem Katalog-Eintrag
  for (const id of Object.keys(TON_VORGABE)) assert.ok(TON_KATALOG.some(t => t.id === id), id);
  // Bereinigung: nur bekannte ids, nur einfache Dateinamen, Lautstärke begrenzt; Vorgabe wird nicht gespeichert
  const b = bereinigeToene({ schussGewehr: { dateien: ['../geheim.mp3', 'a.mp3', 'a.mp3', 'x.txt'], laut: 250 }, gibtEsNicht: { dateien: ['b.mp3'] }, tuerZu: { dateien: TON_VORGABE.tuerZu.dateien, laut: TON_VORGABE.tuerZu.laut } }, {});
  assert.deepEqual(b, { schussGewehr: { fassung: 'eigen', dateien: ['a.mp3'], laut: 100 } });
  assert.deepEqual(bereinigeToene({ schussGewehr: null }, b), {}, 'null setzt auf die Vorgabe zurück');
  assert.deepEqual(bereinigeToene({}, b), b, 'Fehlendes bleibt wie es war');
  // Musik: eigene Auswahl, sonst Level-Vorgabe, sonst startmusik
  assert.deepEqual(musikFuerLevel('geretsried', { geretsried: ['geoffharvey-infestation-382980.mp3'] }, {}, da), ['geoffharvey-infestation-382980.mp3']);
  assert.deepEqual(musikFuerLevel('geretsried', {}, {}, da), ['geoffharvey-infestation-382980.mp3'], 'Vorgabe des Levels: ' + MUSIK_LEVEL_VORGABE.geretsried[0]);
  assert.deepEqual(musikFuerLevel('geretsried', {}, {}, []), []);
  assert.deepEqual(bereinigeMusikLevel({ geretsried: ['../x.mp3', 'm.mp3'], gibtEsNicht: ['n.mp3'] }, {}, ['geretsried']), { geretsried: ['m.mp3'] });
  // Radio: nur https
  assert.equal(bereinigeRadio({ an: true, url: 'http://sender.example/live' }, {}).url, '');
  assert.deepEqual(bereinigeRadio({ an: true, url: ' https://sender.example/live ', laut: 500, durchsage: -3 }, {}), { an: true, autoradioAn: true, ansagenAn: true, url: 'https://sender.example/live', name: '', laut: 100, vorlauf: 30, durchsage: 0 });
  // Einstellungen: Gruppe ton, Laufzeit, Nachricht
  const w = bereinige({ ton: { musik: 20, stoehnen: false }, radio: { an: true, url: 'https://s.example/l', name: 'Test' } });
  assert.equal(w.ton.musik, 20); assert.equal(w.ton.stoehnen, false); assert.equal(grundwerte().ton.zombies, 100);
  const m = tonEinstellung(laufzeit(w), da);
  assert.equal(m.laut.musik, 0.2); assert.equal(m.laut.stoehnen, false); assert.equal(m.radio.an, true); assert.equal(m.radio.url, 'https://s.example/l'); assert.deepEqual(m.musik, ['geoffharvey-infestation-382980.mp3']);
  assert.equal(tonEinstellung(laufzeit(bereinige({ radio: { an: true } })), da).radio.an, false, 'ohne Adresse kein Live-Radio');
});

test('Server: /info listet Töne, tonEinst beim Beitritt und nach Änderung (Radio), Eilmeldung, Türschlag', async () => {
  const dir = path.join(tmp, 'assets'); fs.mkdirSync(path.join(dir, 'toene'), { recursive: true });
  for (const f of ['gewehr-schuss.mp3', 'eilmeldung_allgemein.mp3', 'stadt-ferne-autos.mp3', 'soldat_keine_bewegung.wav', 'notiz.txt']) fs.writeFileSync(path.join(dir, 'toene', f), 'x');
  const port = await freierPort(), s = await starte({ port, leise: true, assetDir: dir, optionen: { zombies_grund: 0, zombies_je_spieler: 0, horde_je_spieler: 0 } });
  try {
    const info = await (await fetch(`http://127.0.0.1:${port}/info`)).json();
    assert.deepEqual([...info.toeneDateien].sort(), ['eilmeldung_allgemein.mp3', 'gewehr-schuss.mp3', 'soldat_keine_bewegung.wav', 'stadt-ferne-autos.mp3'], 'Textdatei nicht dabei, mit Endung');
    assert.ok(info.toene.includes('gewehr-schuss'));
    assert.equal((await fetch(`http://127.0.0.1:${port}/assets/toene/gewehr-schuss.mp3`)).status, 200, 'wird unter /assets/toene/ ausgeliefert');
    const raum = await new Client(`http://127.0.0.1:${port}`).create('zombi3d', { name: 'Ton' });
    const nachr = { tonEinst: [], eilmeldung: [], ts: [] };
    for (const k of Object.keys(nachr)) raum.onMessage(k, m => nachr[k].push(m));
    raum.onMessage('*', () => {});
    assert.ok(await bis(() => nachr.tonEinst.length >= 1), 'tonEinst beim Beitritt');
    const e1 = nachr.tonEinst[0];
    assert.deepEqual(e1.zuordnung.schussGewehr.dateien, ['gewehr-schuss.mp3']); assert.equal(e1.zuordnung.schussPistole, undefined);
    assert.equal(e1.radio.an, false); assert.equal(e1.laut.zombies, 1);
    // Radio-Einstellung: https wird übernommen, http nicht
    s.einstellungenAnwenden({ radio: { an: true, url: 'https://radio.example/live', name: 'Testsender', laut: 40, durchsage: 2 } });
    assert.ok(await bis(() => nachr.tonEinst.length >= 2), 'tonEinst nach Änderung');
    const e2 = nachr.tonEinst.at(-1); assert.deepEqual(e2.radio, { an: true, url: 'https://radio.example/live', name: 'Testsender', laut: 40, vorlauf: 30, durchsage: 2, autoradioAn: true, ansagenAn: true });
    s.einstellungenAnwenden({ radio: { url: 'http://unsicher.example/live' } });
    assert.ok(await bis(() => nachr.tonEinst.length >= 3)); assert.equal(nachr.tonEinst.at(-1).radio.an, false, 'http nicht erlaubt → Radio aus');
    s.einstellungenAnwenden({ ton: { musik: 10 }, toene: { schussGewehr: { dateien: ['gewehr-schuss.mp3'], laut: 33 } } });
    assert.ok(await bis(() => nachr.tonEinst.length >= 4)); assert.equal(nachr.tonEinst.at(-1).laut.musik, 0.1); assert.equal(nachr.tonEinst.at(-1).zuordnung.schussGewehr.laut, 33);
    // Eilmeldung
    const r = serverRaum(raum); assert.equal(r.radio.eilmeldungSenden(), true);
    assert.ok(await bis(() => nachr.eilmeldung.length === 1)); assert.deepEqual(nachr.eilmeldung[0], { datei: 'eilmeldung_allgemein.mp3', laut: 1 });
    // Türschlag: nur Spieler im Umkreis hören ihn
    const l = [...r.lauf.values()][0];
    r.tueren.schlagTon({ x: l.x + 5, z: l.z }); assert.ok(await bis(() => nachr.ts.length === 1)); assert.deepEqual(nachr.ts[0], [Math.round((l.x + 5) * 100), Math.round(l.z * 100)]);
    r.tueren.schlagTon({ x: l.x + 500, z: l.z }); await sleep(200); assert.equal(nachr.ts.length, 1, 'weit entfernt: nichts');
    await raum.leave();
  } finally { await s.gracefullyShutdown(false).catch(() => {}); }
  // ohne Asset-Ordner: leere Liste, keine Fehler
  const port2 = await freierPort(), s2 = await starte({ port: port2, leise: true, assetDir: path.join(tmp, 'gibtsnicht'), optionen: {} });
  try { assert.deepEqual((await (await fetch(`http://127.0.0.1:${port2}/info`)).json()).toeneDateien, []); } finally { await s2.gracefullyShutdown(false).catch(() => {}); }
});

test('Browser: Töne werden geladen und gespielt (Zombies, Horde, Türen, Musik, Radio, Eilmeldung), keine Konsolenfehler', { skip: !chromeDa, timeout: 240000 }, async () => {
  const port = await freierPort(), s = await starte({ port, leise: true, optionen: { zombies_grund: 0, zombies_je_spieler: 0, horde_je_spieler: 0 } });
  const chrome = await chromeStarten({ port: await freierPort(), flags: ['--autoplay-policy=no-user-gesture-required'] });
  try {
    const A = await tabOeffnen(chrome.port, `http://127.0.0.1:${port}/?auto&name=Ton&touch=0&sprache=aus`, { breite: 1100, hoehe: 700 });
    assert.ok(await A.warteBis('window.__z3d?.geraeusche?.letzte && !!__z3d.netz.id', 90000), 'im Spiel mit tonEinst ' + JSON.stringify(A.fehler.slice(0, 3)));
    // Dateien laden nacheinander im Hintergrund; Schüsse zuerst
    assert.ok(await A.warteBis('__z3d.ton.geladen >= 8', 60000), 'Dateien geladen: ' + await A.ev('__z3d.ton.geladen'));
    assert.equal(await A.ev(`__z3d.ton.bereit`), true, 'AudioContext läuft');
    assert.equal(await A.ev(`(() => { const b = __z3d.ton.waehle('schussGewehr'); return !!b && b.duration > 0; })()`), true, 'Schussdatei dekodiert');
    assert.equal(await A.ev(`__z3d.ton.spiele('schuss_gewehr', [0, 1, 0], 1)`), true);
    assert.equal(await A.ev(`__z3d.ton.spiele('schritt', [0, 0, 0], 0.3)`), true, 'erzeugter Schritt');
    assert.ok(await A.warteBis(`['entdeckt', 'angriff', 'stoehnen', 'zombieTod'].every(i => !!__z3d.ton.waehle(i))`, 60000), 'Zombie-Töne geladen');
    // Zombies (künstliche Liste, direkt in die Geräuschwelt; jede Folge in EINER Auswertung, damit kein Spielbild dazwischen die Zustände leert):
    // Schrei beim Entdecken (stehen → rennen), Stöhnen, Sterben
    const folge = await A.ev(`(() => { const g = __z3d.geraeusche, v = { x: 0, z: 0, ebene: 0, anim: 'stehen' };
      const liste = a => Array.from({ length: 22 }, (_, i) => ({ id: 'q' + i, typ: 0, x: 4 + (i % 5) * 2, z: 3 + Math.floor(i / 5) * 2, anim: a, ebene: 0 }));
      window.__zl = liste; g.letzterSchrei = -1e9; g.letztesStoehnen = -1e9;
      g.aktualisieren(0.05, v, liste(0), []); g.aktualisieren(0.05, v, liste(2), []);
      const schrei = g.zaehler.schrei;
      g.stimmen = []; for (const st of g.z.values()) st.naechst = 0; g.aktualisieren(0.05, v, liste(1), []);   // Stimmenbegrenzung: vorherige Stimmen zählen hier nicht
      const stoehnen = g.zaehler.stoehnen;
      g.stimmen = []; g.aktualisieren(0.05, v, liste(4), []);
      const r = { schrei, stoehnen, tod: g.zaehler.tod }; g.aktualisieren(0.05, v, [], []); return r; })()`);
    assert.ok(folge.schrei >= 1, 'Schrei beim Entdecken: ' + JSON.stringify(folge)); assert.ok(folge.stoehnen >= 1, 'Stöhnen'); assert.ok(folge.tod >= 1, 'Sterben');
    assert.ok(await A.warteBis(`(() => { __z3d.geraeusche.aktualisieren(0.05, { x: 0, z: 0, ebene: 0, anim: 'stehen' }, __zl(2), []); return !!__z3d.geraeusche.horde; })()`, 20000), 'Hordengeräusch läuft');
    // Schritte: Bewegung mit anim gehen
    await A.ev(`(() => { const g = __z3d.geraeusche; for (let i = 0; i < 12; i++) g.aktualisieren(0.05, { x: 0.5 * i, z: 0, ebene: 0, anim: 'gehen' }, [], []); return true; })()`);
    assert.ok(await A.ev(`__z3d.geraeusche.zaehler.schritt`) >= 3, 'Schritte beim Gehen');
    // Kreischen jagender Zombies (lauter Ton 'angriff'), Stimmenbegrenzung, Zombie-Schritte
    const stimmen = await A.ev(`(() => { const g = __z3d.geraeusche, v = { x: 0, z: 0, ebene: 0, anim: 'stehen' }; g.laut.stimmenMax = 3; g.stimmen = [];
      const jagd = Array.from({ length: 20 }, (_, i) => ({ id: 'j' + i, typ: 0, x: 5 + i * 0.8, z: 4, anim: 2, ebene: 0 }));
      g.aktualisieren(0.05, v, jagd.map(z => ({ ...z, anim: 0 })), []);
      for (const st of g.z.values()) st.angriffNaechst = 0;
      g.aktualisieren(0.05, v, jagd, []);
      const a1 = g.zaehler.angriff, laufend = g.stimmen.length;
      // ruhige Zombies dürfen bei belegten Stimmen nicht dazukommen
      const ruhig = jagd.map(z => ({ ...z, id: 'r' + z.id, anim: 0 })); g.aktualisieren(0.05, v, ruhig, []); for (const st of g.z.values()) st.naechst = 0; const st0 = g.zaehler.stoehnen; g.aktualisieren(0.05, v, [...ruhig], []);
      const r = { a1, laufend, maxOk: laufend <= 3, stoehnenNeu: g.zaehler.stoehnen - st0 }; g.laut.stimmenMax = 4; g.stimmen = []; g.aktualisieren(0.05, v, [], []); return r; })()`);
    assert.ok(stimmen.a1 >= 1 && stimmen.maxOk, 'Kreischen jagender Zombies, begrenzt: ' + JSON.stringify(stimmen));
    assert.equal(stimmen.stoehnenNeu, 0, 'ruhiges Stöhnen weicht, solange die Stimmen belegt sind');
    const zs = await A.ev(`(() => { const g = __z3d.geraeusche, v = { x: 0, z: 0, ebene: 0, anim: 'stehen' }; g.stimmen = []; let n0 = g.zaehler.zschritt;
      for (let i = 0; i < 40; i++) g.aktualisieren(0.05, v, [{ id: 'w1', typ: 0, x: 8 - i * 0.3, z: 2, anim: 2, ebene: 0 }, { id: 'w2', typ: 0, x: 6, z: 5 - i * 0.2, anim: 1, ebene: 0 }], []);
      const r = g.zaehler.zschritt - n0; g.aktualisieren(0.05, v, [], []); return r; })()`);
    assert.ok(zs >= 8, 'Schritte laufender Zombies, Takt nach Strecke: ' + zs);
    // Türen: erster Zustand merken, Wechsel spielt Ton; Türschlag
    const tuer = await A.ev(`[...__z3d.daten.innen.tueren.entries()].find(([, t]) => t.haus)?.[0] ?? null`);
    assert.ok(tuer, 'Haustür vorhanden');
    const pos = await A.ev(`(() => { const t = __z3d.daten.innen.tueren.get(${JSON.stringify(tuer)}); return [t.x, t.z]; })()`);
    await A.ev(`(() => { const g = __z3d.geraeusche; g.hoerer = [${pos[0]}, 1.6, ${pos[1]}]; g.tuerZustand(${JSON.stringify(tuer)}, 0); g.tuerZustand(${JSON.stringify(tuer)}, 1); g.tuerZustand(${JSON.stringify(tuer)}, 0); return true; })()`);
    assert.equal(await A.ev(`__z3d.geraeusche.zaehler.tuer`), 2, 'Tür auf und zu');
    // Musik des Levels streamt
    assert.ok(await A.ev(`__z3d.geraeusche.musik.liste.length`) > 0, 'Musikliste vom Server');
    assert.ok(await A.warteBis(`!!__z3d.geraeusche.musik.el && !__z3d.geraeusche.musik.el.paused && __z3d.geraeusche.musik.el.currentTime > 0`, 30000), 'Musik spielt');
    // Autoradio ohne Live-Sender: Datei als Schleife am nächsten Radio-Auto
    const auto = await A.ev(`(() => { const a = __z3d.geraeusche.radio.autos[0]; return a ? [a.x, a.z] : null; })()`);
    assert.ok(auto, 'Radio-Auto vorhanden');
    await A.ev(`(() => { for (const id of ['menu-radioan', 'menu-ansagenan']) { const e = document.getElementById(id); if (!e.checked) e.click(); } return true; })()`);   // Vorgabe im Spielmenü: beides aus
    assert.ok(await A.warteBis(`(() => { __z3d.geraeusche.radio.aktualisieren(${auto[0] + 2}, ${auto[1]}); return !!__z3d.geraeusche.radio.datei?.isPlaying; })()`, 20000), 'Autoradio-Datei spielt');
    // Eilmeldung vom Server: wird geladen und abgespielt, Musik wird leiser
    const raum = [...(await import('../server/raum.mjs')).SpielRaum.alle][0];
    assert.equal(raum.radio.eilmeldungSenden(), true);
    assert.ok(await A.warteBis(`__z3d.geraeusche.zaehler.eilmeldung === 1 && __z3d.geraeusche.letzteEilmeldung === 'eilmeldung_allgemein.mp3'`, 20000), 'Eilmeldung abgespielt');
    assert.equal(await A.ev(`(() => { __z3d.geraeusche.aktualisieren(0.05, { x: 0, z: 0, ebene: 0, anim: 'stehen' }, [], []); return __z3d.geraeusche.musik.duck; })()`), 0.25, 'Musik leiser während der Eilmeldung');
    assert.deepEqual(A.fehler, [], 'keine Konsolenfehler bis hier: ' + JSON.stringify(A.fehler));
    // Radio-Einstellung kommt im Client an (Live-Sender; Verbindung zur Beispieladresse scheitert erwartungsgemäß)
    s.einstellungenAnwenden({ radio: { an: true, url: 'https://radio.invalid/live', laut: 50, vorlauf: 5, durchsage: 3 } });
    assert.ok(await A.warteBis(`__z3d.geraeusche.radio.stand.an === true && __z3d.geraeusche.radio.stand.url === 'https://radio.invalid/live' && __z3d.geraeusche.radio.versucht === 'https://radio.invalid/live'`, 15000), 'Radio-Einstellung im Client');
    // Spielmenü: eigene Lautstärken für Musik und Radio
    assert.equal(await A.ev(`!!document.getElementById('menu-laut-musik') && !!document.getElementById('menu-laut-radio')`), true);
    await A.ev(`(() => { const e = document.getElementById('menu-laut-musik'); e.value = 0.5; e.dispatchEvent(new Event('input')); return true; })()`);
    assert.equal(await A.ev(`__z3d.einst.lautMusik`), 0.5);
    await A.schliessen();
  } finally { chrome.beenden(); await s.gracefullyShutdown(false).catch(() => {}); }
});

test('Verwaltung: Reiter Ton (Radio, Musik je Level, Zuordnung) speichert und wirkt', { skip: !chromeDa, timeout: 120000 }, async () => {
  const port = await freierPort(), s = await starte({ port, leise: true, verwaltungLokal: true, optionen: {} });
  const chrome = await chromeStarten({ port: await freierPort() });
  try {
    const V = await tabOeffnen(chrome.port, `http://127.0.0.1:${port}/verwaltung.html`, { breite: 1100, hoehe: 800 });
    assert.ok(await V.warteBis(`!!document.querySelector('#ton-liste .ton')`, 30000), 'Zuordnung gebaut ' + JSON.stringify(V.fehler));
    await V.ev(`document.querySelector('nav button[data-seite=ton]').click()`);
    assert.equal(await V.ev(`document.getElementById('seite-ton').hidden`), false);
    // Radio-Adresse eintragen
    await V.ev(`(() => { const u = document.getElementById('radio-url'); u.value = 'https://radio.example/live'; u.dispatchEvent(new Event('change')); return true; })()`);
    assert.ok(await bis(() => s.einstellungen.werte.radio.url === 'https://radio.example/live'), 'Adresse gespeichert');
    const sz = await V.ev(`fetch('info').then(r => r.json()).then(i => i.toeneDateien.some(d => d.startsWith('sz_')))`);
    // 0.47.0: Waffengeräusche stehen bei den Waffen, nicht mehr in der Zuordnung
    assert.equal(await V.ev(`[...document.querySelectorAll('#wf-pistole .ton b')].map(b => b.textContent).join()`), 'Schuss Pistole');
    assert.equal(await V.ev(`document.querySelectorAll('#wf-faust .ton').length + ':' + document.querySelectorAll('#wf-alle .ton').length`), '2:' + (sz ? 4 : 5));   // ohne Schussaufnahmen steht dort auch der Rückfall „Schuss Gewehr“
    assert.equal(await V.ev(`[...document.querySelectorAll('#ton-liste .ton b')].some(b => /^(Schuss|Nachladen|Faust)/.test(b.textContent))`), false);
    // Lautstärke eines Tons ändern, Musik des Levels wählen
    await V.ev(`(() => { const d = document.querySelector('#ton-liste .ton'); const n = d.querySelector('input[type=number]'); n.value = 20; n.dispatchEvent(new Event('change')); return true; })()`);
    assert.ok(await bis(() => Object.values(s.einstellungen.werte.toene).some(t => t.laut === 20)), 'Lautstärke gespeichert: ' + JSON.stringify(s.einstellungen.werte.toene));
    // 23.12. Fassung wählen und mit ↺ zurück auf die Vorgabe
    await V.ev(`(() => { const w = document.querySelector('button.hoer[data-key=tuerSchlag]').closest('.ton').querySelector('select'); w.value = 'brett'; w.dispatchEvent(new Event('change')); return true; })()`);
    assert.ok(await bis(() => s.einstellungen.werte.toene.tuerSchlag?.fassung === 'brett'), 'Fassung gespeichert: ' + JSON.stringify(s.einstellungen.werte.toene));
    assert.ok(await V.warteBis(`!document.querySelector('button.hoer[data-key=tuerSchlag]').closest('.ton').querySelector('button.vorgabe').disabled`, 5000));
    await V.ev(`document.querySelector('button.hoer[data-key=tuerSchlag]').closest('.ton').querySelector('button.vorgabe').click()`);
    assert.ok(await bis(() => !s.einstellungen.werte.toene.tuerSchlag), 'Vorgabe wieder da');
    assert.deepEqual(V.fehler, [], JSON.stringify(V.fehler));
    await V.schliessen();
  } finally { chrome.beenden(); await s.gracefullyShutdown(false).catch(() => {}); }
});

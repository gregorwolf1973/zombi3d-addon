// Startseite sofort (Zweig startwahl) im echten Chrome (ohne google-chrome übersprungen): Die Soldatenwahl steht und „Weiter“ ist frei, bevor die Welt fertig geladen ist;
// ein früher Klick sperrt den Knopf, zeigt den Ladestand und startet das Spiel von selbst. Bilder mit BILDER=<Ordner>.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { mkdirSync } from 'node:fs';
import path from 'node:path';
import { chromeStarten, tabOeffnen } from '../../tools/cdp.mjs';
import { starte } from '../server/index.mjs';
import { freierPort } from './hilfe.mjs';

let chromeDa = true; try { execFileSync('google-chrome', ['--version'], { stdio: 'ignore' }); } catch { chromeDa = false; }
const BILDER = process.env.BILDER; if (BILDER) mkdirSync(BILDER, { recursive: true });

test('Startseite sofort: Auswahl und früher Klick vor dem Ende des Ladens, Start von selbst', { skip: !chromeDa, timeout: 300000 }, async () => {
  const port = await freierPort(), server = await starte({ port, leise: true, optionen: { spielart: 'gefecht', zombies_grund: 0, menschen: 0 } });
  const chrome = await chromeStarten({ port: await freierPort(), groesse: '1280,720' });
  try {
    const A = await tabOeffnen(chrome.port, `http://127.0.0.1:${port}/?name=Frueh&sprache=aus&zeit=13:00`, { breite: 1280, hoehe: 720 });
    assert.ok(await A.warteBis("!document.getElementById('start-knopf').disabled && document.querySelectorAll('#start-helden [data-held]').length > 3", 60000), 'Auswahl steht ' + JSON.stringify(A.fehler.slice(0, 3)));
    const frueh = await A.ev("({ bereit: !!window.__bereit, knopf: document.getElementById('start-knopf').textContent, reiter: document.querySelectorAll('[data-gruppenwahl]').length, name: document.getElementById('start-name').value })");
    assert.equal(frueh.bereit, false, 'die Welt lädt noch, die Auswahl ist schon da'); assert.equal(frueh.knopf, 'Weiter'); assert.ok(frueh.reiter >= 2); assert.equal(frueh.name, 'Frueh');
    await A.ev("document.querySelector('[data-gruppenwahl=\"bw\"]').click()");
    if (BILDER) await A.shot(path.join(BILDER, '1_auswahl_waehrend_laden.png'));
    await A.ev("document.getElementById('start-knopf').click()");
    const nach = await A.ev("({ bereit: !!window.__bereit, aus: document.getElementById('start-knopf').disabled, text: document.getElementById('start-knopf').textContent })");
    if (!nach.bereit) { assert.equal(nach.aus, true, 'Knopf gesperrt, solange geladen wird'); assert.match(nach.text, /Lade Welt|Verbinde/); }
    if (BILDER) await A.shot(path.join(BILDER, '2_nach_klick.png'));
    assert.ok(await A.warteBis('!!window.__z3d?.netz?.id', 150000), 'Spiel startet von selbst ' + JSON.stringify(A.fehler.slice(0, 3)));
    assert.ok(await A.warteBis("document.getElementById('start-knopf').classList.contains('loslegen')", 120000), 'Ladebild fertig: Loslegen'); assert.equal(await A.ev("document.querySelectorAll('#lade [id$=fuell]').length"), 1, 'ein Balken'); await A.ev("document.getElementById('start-knopf').click()");
    assert.ok(await A.warteBis("document.getElementById('start').hidden || getComputedStyle(document.getElementById('start')).display === 'none'", 30000), 'Startseite zu');
    assert.deepEqual(A.fehler, [], 'keine Fehler in der Konsole');
  } finally { chrome.beenden(); await server.gracefullyShutdown(false).catch(() => {}); }
});

test('Ausrüstungswahl: Vorgabe steht, Tausch gegen MG3, Seitenwechsel tauscht die Waffe, der Server gibt die Wahl aus', { skip: !chromeDa, timeout: 300000 }, async () => {
  const { SpielRaum } = await import('../server/raum.mjs');
  const port = await freierPort(), server = await starte({ port, leise: true, optionen: { spielart: 'gefecht', zombies_grund: 0, menschen: 0, startwahl: { an: true } } });
  const chrome = await chromeStarten({ port: await freierPort(), groesse: '1280,720' });
  try {
    const A = await tabOeffnen(chrome.port, `http://127.0.0.1:${port}/?name=Wahl&sprache=aus&zeit=13:00&seite=bw`, { breite: 1280, hoehe: 720 });
    assert.ok(await A.warteBis("document.querySelectorAll('#start-ausruestung [data-ding]').length > 10", 60000), 'Angebot steht ' + JSON.stringify(A.fehler.slice(0, 3)));
    const plaetze = () => A.ev("[...document.querySelectorAll('#start-ausruestung [data-platz]')].map(b => b.dataset.platz)");
    const tipp = sel => A.ev(`document.querySelector('#start-ausruestung ${sel}').click()`);
    assert.deepEqual(await plaetze(), ['gewehr', 'kampfheadset', 'splitterweste', 'helm'], 'Vorgabe (0.99.261 mit Headset)');
    assert.equal(await A.ev("document.querySelector('#start-ausruestung [data-ding=\"mg3\"]').disabled"), true, 'voll: MG3 gesperrt');
    if (BILDER) await A.shot(path.join(BILDER, '3_ausruestung_vorgabe.png'));
    await tipp('[data-platz="gewehr"]'); await tipp('[data-platz="helm"]'); await tipp('[data-ding="mg3"]');
    assert.deepEqual(await plaetze(), ['kampfheadset', 'splitterweste', 'mg3']); assert.match(await A.ev("document.querySelector('.sw-stand').textContent"), /4 von 4/);
    if (BILDER) await A.shot(path.join(BILDER, '4_ausruestung_mg3.png'));
    await A.ev("document.querySelector('[data-gruppenwahl=\"n\"]').click()");
    assert.ok(await A.warteBis("!!document.querySelector('#start-ausruestung [data-platz=\"pkm\"]')", 5000), 'Seite N: PKM statt MG3 ' + JSON.stringify(await plaetze()));
    await A.ev("document.querySelector('[data-gruppenwahl=\"bw\"]').click()");
    assert.ok(await A.warteBis("!!document.querySelector('#start-ausruestung [data-platz=\"mg3\"]')", 5000), 'zurück: MG3');
    await A.ev("document.getElementById('start-knopf').click()");
    assert.ok(await A.warteBis('!!window.__z3d?.netz?.id', 150000), 'Spiel läuft ' + JSON.stringify(A.fehler.slice(0, 3)));
    const id = await A.ev('__z3d.netz.id'), l = [...SpielRaum.alle].find(r => r.lauf.has(id)).lauf.get(id);
    assert.deepEqual(l.startwahl, ['kampfheadset', 'splitterweste', 'mg3']); assert.equal(l.w.plaetze[1]?.art, 'mg3'); assert.equal(l.w.plaetze[0], null, 'keine Pistole'); assert.equal(l.w.weste?.id, 'splitterweste');
    assert.ok(await A.warteBis("JSON.parse(localStorage.getItem(Object.keys(localStorage).find(k => /einst/i.test(k)) ?? 'x') ?? '{}').startwahl?.includes('mg3')", 5000), 'Wahl gemerkt');
    assert.deepEqual(A.fehler, [], 'keine Fehler in der Konsole');
  } finally { chrome.beenden(); await server.gracefullyShutdown(false).catch(() => {}); }
});

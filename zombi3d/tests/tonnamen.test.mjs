// Tonnamen (Verwaltung): jede Tondatei hat einen eindeutigen deutschen Anzeigenamen, der Dateiname wird nirgends gezeigt,
// Änderungen des Betreibers bleiben über Neustart erhalten, Eingaben werden bereinigt. Mit Chrome: die Listen zeigen keinen Dateinamen.
import { test, after } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { execFileSync } from 'node:child_process';
import { TON_DATEI_NAMEN, TON_NAME_MAX, namenAusDatei, bereinigeTonName, bereinigeTonNamen, tonDateiName, tonNamenFuerAnzeige, TON_VORGABE, MUSIK_LEVEL_VORGABE, MITGELIEFERT, DATEI_RE } from '../gemeinsam/toene.mjs';
import { EinstellungsDatei, bereinige, grundwerte, oeffentlich } from '../server/einstellungen.mjs';
import { starte } from '../server/index.mjs';
import { chromeStarten, tabOeffnen } from '../../tools/cdp.mjs';
import { freierPort, warte } from './hilfe.mjs';

const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'zombi3d-tonnamen-'));
after(() => { fs.rmSync(tmp, { recursive: true, force: true }); });
const ASSET = process.env.ASSET_DIR;
const haveAssets = !!ASSET && fs.existsSync(path.join(ASSET, 'toene'));
let chromeDa = true; try { execFileSync('google-chrome', ['--version'], { stdio: 'ignore' }); } catch { chromeDa = false; }

test('Namentabelle: eindeutig, lesbar, ohne Dateinamen, deckt Asset-Ordner und Vorgaben ab', { skip: !haveAssets && 'ASSET_DIR nicht gesetzt' }, () => {
  const namen = Object.values(TON_DATEI_NAMEN);
  assert.equal(new Set(namen.map(n => n.toLowerCase())).size, namen.length, 'Namen eindeutig (ohne Groß/Klein)');
  for (const n of namen) {
    assert.ok(n.length >= 3 && n.length <= TON_NAME_MAX, 'Länge: ' + n);
    assert.ok(!/[<>\u0000-\u001f]/.test(n) && !/\.(mp3|ogg|wav)$/i.test(n), 'kein HTML, kein Dateiname: ' + n);
    assert.match(n, /\(\d+,\d s\)|Kopie|Musik|Horn|Schritt|Eilmeldung|Schuss|Tür|Zombie|Hund/, 'Name mit Erkennbarem: ' + n);
  }
  const datei = fs.readdirSync(path.join(ASSET, 'toene')).filter(f => /\.(mp3|ogg|wav)$/i.test(f));
  assert.deepEqual(datei.filter(f => !(f in TON_DATEI_NAMEN)), [], 'jede Datei im Asset-Ordner hat einen Namen');
  assert.deepEqual(Object.keys(TON_DATEI_NAMEN).filter(f => !datei.includes(f) && !MITGELIEFERT.includes(f)), [], 'keine Namen für fehlende Dateien');
  for (const v of Object.values(TON_VORGABE)) for (const f of v.dateien) assert.ok(f in TON_DATEI_NAMEN, 'Vorgabe ' + f);
  for (const l of Object.values(MUSIK_LEVEL_VORGABE)) for (const f of l) assert.ok(f in TON_DATEI_NAMEN, 'Musik ' + f);
  for (const f of Object.keys(TON_DATEI_NAMEN)) assert.ok(DATEI_RE.test(f), 'Schlüssel ist ein Dateiname: ' + f);
});

test('Anzeigenamen: Ersatz aus dem Dateinamen, Bereinigung, Vorrang der Betreiber-Änderung', () => {
  assert.equal(namenAusDatei('dragon-studio-foo_bar.mp3'), 'Dragon studio foo bar');
  assert.equal(tonDateiName('neu-hochgeladen.mp3'), 'Neu hochgeladen', 'unbekannte Datei');
  assert.equal(tonDateiName('gewehr-schuss.mp3'), 'Gewehrschuss (2,0 s)', 'aus der Tabelle');
  assert.equal(tonDateiName('gewehr-schuss.mp3', { 'gewehr-schuss.mp3': 'Mein Gewehr' }), 'Mein Gewehr', 'Änderung gewinnt');
  assert.equal(tonDateiName('gewehr-schuss.mp3', { 'gewehr-schuss.mp3': '   ' }), 'Gewehrschuss (2,0 s)', 'leer = Vorgabe');
  assert.equal(bereinigeTonName('  <b>Fett</b>\u0007  Name  '), 'Fett Name', 'HTML und Steuerzeichen raus');
  assert.equal(bereinigeTonName('<<>>'), null, 'nur Zeichen weg → leer');
  assert.equal(bereinigeTonName('x'.repeat(100)).length, TON_NAME_MAX, 'Länge begrenzt');
  assert.equal(bereinigeTonName(42), null);
  assert.deepEqual(bereinigeTonNamen({ '../evil.mp3': 'a', 'bild.png': 'b', 'ok.mp3': 'Gut' }, {}), { 'ok.mp3': 'Gut' }, 'nur gültige Dateinamen');
  assert.deepEqual(bereinigeTonNamen({ 'ok.mp3': null, 'x.wav': '' }, { 'ok.mp3': 'Alt', 'x.wav': 'Neu' }), {}, 'null und leer = zurück auf Vorgabe');
  assert.deepEqual(bereinigeTonNamen({ 'b.mp3': 'Neu' }, { 'a.mp3': 'Alt' }), { 'a.mp3': 'Alt', 'b.mp3': 'Neu' }, 'alte Änderungen bleiben');
  const k = tonNamenFuerAnzeige(['gewehr-schuss.mp3', 'unbekannt-datei.mp3'], { toene: { horde: { dateien: ['neu.ogg'], laut: 3 } }, tonNamen: { 'gewehr-schuss.mp3': 'Laut' } });
  assert.equal(k['gewehr-schuss.mp3'], 'Laut'); assert.equal(k['unbekannt-datei.mp3'], 'Unbekannt datei'); assert.equal(k['neu.ogg'], 'Neu');
  assert.ok(k['footstep_wood_000.ogg'], 'mitgelieferte Schritte sind dabei');
});

test('Betreiber-Namen überleben Neustart, werden nur als Änderungen gespeichert, ohne Dateinamen in der Antwort', async () => {
  const pfad = path.join(tmp, 'n', 'einstellungen.json');
  const a = new EinstellungsDatei(pfad);
  a.aendern({ tonNamen: { 'gewehr-schuss.mp3': '<i>Mein</i> Gewehr', 'stadt-ferne-autos.mp3': 'Ferne Stadt' } });
  assert.equal(JSON.parse(fs.readFileSync(pfad, 'utf8')).tonNamen['gewehr-schuss.mp3'], 'Mein Gewehr');
  const b = new EinstellungsDatei(pfad);
  assert.equal(b.werte.tonNamen['stadt-ferne-autos.mp3'], 'Ferne Stadt', 'nach Neustart noch da');
  b.aendern({ tonNamen: { 'stadt-ferne-autos.mp3': null } });
  assert.equal(new EinstellungsDatei(pfad).werte.tonNamen['stadt-ferne-autos.mp3'], undefined, 'null setzt zurück');
  assert.deepEqual(grundwerte().tonNamen, {}, 'Vorgabe: keine Änderungen');
  assert.deepEqual(bereinige({ tonNamen: 'kaputt' }).tonNamen, {}, 'Unsinn wird verworfen');
  assert.equal(oeffentlich(b.werte).tonNamen['gewehr-schuss.mp3'], 'Mein Gewehr');
  // über das Netz: Antwort der Verwaltung enthält Anzeigenamen, aber keine Dateinamen als Anzeige
  const port = await freierPort();
  const s = await starte({ port, leise: true, verwaltungLokal: true, einstellungsDatei: path.join(tmp, 'netz.json'), optionen: { zombies_grund: 0 } });
  const url = `http://127.0.0.1:${port}`;
  try {
    const r = await fetch(url + '/verwaltung/api', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ tonNamen: { 'gewehr-schuss.mp3': '<b>Laut</b> Gewehr' } }) });
    const lage = await r.json();
    assert.equal(lage.einstellungen.tonNamen['gewehr-schuss.mp3'], 'Laut Gewehr');
    assert.equal(lage.tonNamen['gewehr-schuss.mp3'], 'Laut Gewehr');
    if (haveAssets) for (const d of fs.readdirSync(path.join(ASSET, 'toene'))) assert.ok(lage.tonNamen[d], 'Name für ' + d);
    const nachNamen = Object.values(lage.tonNamen);
    assert.ok(nachNamen.every(n => !/\.(mp3|ogg|wav)$/i.test(n)), 'nirgends ein Dateiname als Name');
    await fetch(url + '/verwaltung/api', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ tonNamen: { 'gewehr-schuss.mp3': null } }) });
  } finally { await s.gracefullyShutdown(false).catch(() => {}); }
});

test('Verwaltung im Chrome: keine Dateinamen in Tonliste, Musikliste und Hörproben', { skip: !(chromeDa && haveAssets) && 'Chrome oder ASSET_DIR fehlt', timeout: 120000 }, async () => {
  const port = await freierPort(), cdp = await freierPort();
  const s = await starte({ port, leise: true, verwaltungLokal: true, einstellungsDatei: path.join(tmp, 'chrome.json'), optionen: { zombies_grund: 0 } });
  const chrome = await chromeStarten({ port: cdp });
  try {
    const A = await tabOeffnen(chrome.port, `http://127.0.0.1:${port}/verwaltung.html`);
    assert.ok(await A.warteBis('document.querySelectorAll("#ton-liste details").length > 0 && document.querySelector("#musik-dateien .datei")', 30000), 'Seite läuft: ' + A.fehler.join(' | '));
    const text = await A.ev(`[...document.querySelectorAll('#ton-liste, #musik-dateien, #level-felder')].map(e => e.textContent + ' ' + [...e.querySelectorAll('button.hoer, input, label')].map(x => (x.getAttribute('aria-label') ?? '') + ' ' + (x.value ?? '') + ' ' + (x.title ?? '')).join(' ')).join('\\n')`);
    assert.doesNotMatch(text, /\.(mp3|ogg|wav)\b/i, 'kein Dateiname sichtbar');
    assert.doesNotMatch(text, /dragon-studio|freesound_community|pixabay/i);
    assert.ok(await A.ev(`document.querySelectorAll('input.tonname').length > 20`), 'Umbenennen-Felder neben den Hörproben');
    assert.ok(await A.ev(`[...document.querySelectorAll('#ton-liste .datei')].slice(0, 3).length === 3`), 'Dateilisten gefüllt');
    assert.deepEqual(A.fehler.filter(f => !/favicon/.test(f)), [], 'keine Fehler im Browser');
  } finally { chrome.beenden(); await s.gracefullyShutdown(false).catch(() => {}); }
});

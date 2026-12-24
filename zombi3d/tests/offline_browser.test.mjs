// E8 Offline-Speicher im echten Chrome (127.0.0.1 gilt als sicherer Kontext, Worker dort nur mit ?sw=1): erster Besuch füllt den Speicher,
// der zweite kommt ohne Datenverkehr aus; nach einem Neustart mit geänderter Datei (neuer Stand; ohne Änderung bleibt er seit 0.51.5 gleich) werden die Dateien nur bestätigt und der alte Cache gelöscht.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { chromeStarten, tabOeffnen } from '../../tools/cdp.mjs';
import fs from 'node:fs';
import path from 'node:path';
import { starte, WURZEL } from '../server/index.mjs';
import { freierPort } from './hilfe.mjs';

let chromeDa = true; try { execFileSync('google-chrome', ['--version'], { stdio: 'ignore' }); } catch { chromeDa = false; }
const sleep = ms => new Promise(r => setTimeout(r, ms));

test('Offline-Speicher im Browser: zweiter Start ohne Datenverkehr, neuer Stand prüft nur, ohne ?sw=1 kein Worker', { skip: !chromeDa, timeout: 420000 }, async () => {
  const port = await freierPort(), cdp = await freierPort(), opt = { port, leise: true, optionen: { zombies_grund: 0, zombies_je_spieler: 0, horde_je_spieler: 0 } };
  let server = await starte(opt);
  const chrome = await chromeStarten({ port: cdp });
  try {
    const url = `http://127.0.0.1:${port}/index.html?auto=1&name=Offline&sw=1`;
    const A = await tabOeffnen(chrome.port, url);
    const geladen = async () => { assert.ok(await A.warteBis('window.__bereit === true && !!window.__z3d.netz.id', 180000), 'Spiel geladen'); assert.ok(await A.warteBis('window.__z3dOffline.fertig === true', 120000), 'Worker hat nachgetragen und aufgeräumt: ' + JSON.stringify(await A.ev('window.__z3dOffline'))); };
    const lage = () => A.ev(`(async () => { const Z = window.__z3dOffline, es = performance.getEntriesByType('resource'), namen = (await caches.keys()).filter(n => n !== 'z3d-meta'); let eintraege = 0; const liste = []; for (const n of namen) { const k = await (await caches.open(n)).keys(); eintraege += k.length; liste.push(...k.map(r => r.url.split('/__z3d/')[1])); }
      return { bytes: Z.bytes, liste, zuletzt: Z.zuletzt, stand: Z.stand, cache: Z.cache, netz: Z.netz, geprueft: Z.geprueft, namen, eintraege, dateien: es.length, uebertragen: es.filter(e => !e.name.includes('assets/toene')).reduce((s, e) => s + (e.transferSize || 0), 0), gesteuert: !!navigator.serviceWorker.controller, fehler: Z.grund }; })()`);
    await geladen();
    const eins = await lage();
    assert.equal(eins.namen.length, 1, 'ein Cache: ' + JSON.stringify(eins)); assert.equal(eins.namen[0], 'z3d-' + eins.stand);
    assert.ok(eins.eintraege > 80, 'Code, Welt und Modelle gespeichert: ' + eins.eintraege);
    // zweiter Start: alles aus dem Speicher
    await A.rufe('Page.reload'); await sleep(500); await geladen();
    const zwei = await lage();
    assert.equal(zwei.gesteuert, true);
    // Musik und Geräusche (assets/toene, falls vorhanden) lädt das Spiel erst bei Bedarf und zufällig gewählt – nur sie dürfen beim zweiten Start neu dazukommen
    const neu = zwei.liste.filter(u => !eins.liste.includes(u) && u !== 'index.html');
    // Das Tab-Symbol holt Chrome selbst und erst nach dem Laden: es darf beim zweiten Start dazukommen
    // (1,5-km-Karte: Kacheln, Hauspläne und Luftbilder laden je nach Ort und Zeit nach – nur sie dürfen neu dazukommen)
    assert.deepEqual(neu.filter(u => !/^(assets\/)?(toene|egowaffen)\/|^favicon|^welt[^/]*\/(kacheln\/|innen\/k|luftbild_|kulisse\/k_)/.test(u)), [], 'zweiter Start: keine Datei neu aus dem Netz');
    assert.ok(zwei.netz - eins.netz <= neu.length + 12,   // (+ 10: Weltkacheln, die gerade erst geladen werden und noch nicht im Speicher stehen)
       'Netzabrufe beim zweiten Start: ' + (zwei.netz - eins.netz) + ' (zuletzt ' + zwei.zuletzt?.slice(-3).join(', ') + ')'); assert.equal(zwei.geprueft, eins.geprueft);
    assert.ok(zwei.cache - eins.cache > 80, 'Dateien kamen aus dem Offline-Speicher: ' + (zwei.cache - eins.cache));
    assert.ok(zwei.uebertragen < 200000, 'kaum Datenverkehr beim zweiten Start: ' + zwei.uebertragen + ' Bytes (erster Start: ' + eins.uebertragen + ')');
    assert.equal(A.fehler.filter(f => !/favicon|404/.test(f)).length, 0, 'keine Fehler: ' + A.fehler.join(' | '));
    // 0.51.5: Neustart ohne geänderte Dateien = gleicher Stand (nichts wird neu geprüft)
    await server.gracefullyShutdown(false).catch(() => {}); await sleep(300); server = await starte(opt);
    assert.equal((await (await fetch(`http://127.0.0.1:${port}/info`)).json()).stand, zwei.stand, 'Neustart ohne Änderung: gleicher Stand');
    // geänderte Datei (hier nur die Änderungszeit) = neuer Stand: Dateien werden bestätigt statt neu geladen, alter Cache verschwindet
    const stil = path.join(WURZEL, 'client', 'stil.css'), alt = fs.statSync(stil);
    try {
      fs.utimesSync(stil, alt.atime, new Date(alt.mtimeMs + 5000));
      await server.gracefullyShutdown(false).catch(() => {}); await sleep(300); server = await starte(opt);
    } finally { fs.utimesSync(stil, alt.atime, alt.mtime); }
    await A.rufe('Page.navigate', { url }); await sleep(500); await geladen();
    const drei = await lage();
    assert.notEqual(drei.stand, zwei.stand, 'neuer Stand erkannt'); assert.deepEqual(drei.namen, ['z3d-' + drei.stand], 'nur noch der neue Cache');
    assert.ok(drei.geprueft - zwei.geprueft > 80, 'unveränderte Dateien nur bestätigt (304): ' + (drei.geprueft - zwei.geprueft));
    const neueToene = drei.liste.filter(u => !zwei.liste.includes(u) && /^assets\/toene\//.test(u));   // zufällig erstmals gewählte Töne zählen nicht
    assert.ok(drei.netz - zwei.netz <= 3 + neueToene.length, 'nichts Unverändertes neu übertragen (höchstens neue Töne): ' + (drei.netz - zwei.netz) + ' neu, ' + (drei.geprueft - zwei.geprueft) + ' bestätigt, zuletzt ' + drei.zuletzt?.join(', '));
    assert.ok(drei.eintraege >= zwei.eintraege, 'Speicher vollständig übernommen');
    // ohne ?sw=1 auf 127.0.0.1: Worker wird abgemeldet, Speicher geleert, das Spiel läuft
    await A.rufe('Page.navigate', { url: url.replace('&sw=1', '') }); await sleep(500);
    assert.ok(await A.warteBis('window.__bereit === true && !!window.__z3d.netz.id', 180000));
    assert.ok(await A.warteBis('navigator.serviceWorker.getRegistrations().then(r => r.length === 0)', 90000), 'Worker abgemeldet');
    assert.equal(await A.ev('window.__z3dOffline.grund'), 'aus');
    console.log('# Offline-Messung: erster Start ' + ((eins.uebertragen + eins.bytes) / 1048576).toFixed(1) + ' MB in ' + eins.dateien + ' Dateien, zweiter Start ' + ((zwei.uebertragen + zwei.bytes - eins.bytes) / 1024).toFixed(0) + ' kB (ohne nachgeladene Musik: ' + (zwei.uebertragen / 1024).toFixed(0) + ' kB), nach Server-Neustart ' + ((drei.bytes - zwei.bytes) / 1024).toFixed(0) + ' kB und ' + (drei.geprueft - zwei.geprueft) + ' Bestätigungen (304), gespeichert ' + eins.eintraege + ' Dateien');
  } finally { chrome.beenden(); await server.gracefullyShutdown(false).catch(() => {}); }
});

test('Ladeanzeige im Browser (ohne Worker, gedrosseltes Netz): Prozent steigt, Restzeit erscheint, zweiter Start kennt die genaue Menge', { skip: !chromeDa, timeout: 420000 }, async () => {
  const port = await freierPort(), cdp = await freierPort(), server = await starte({ port, leise: true, optionen: { zombies_grund: 0, zombies_je_spieler: 0, horde_je_spieler: 0 } });
  const chrome = await chromeStarten({ port: cdp });
  try {
    const url = `http://127.0.0.1:${port}/index.html?name=Lade`;
    const A = await tabOeffnen(chrome.port, 'about:blank');
    await A.rufe('Network.enable'); await A.rufe('Network.emulateNetworkConditions', { offline: false, latency: 5, downloadThroughput: 4 * 1048576, uploadThroughput: 1048576 });
    await A.rufe('Page.navigate', { url });
    const proben = []; let bild = false;
    for (let i = 0; i < 600 && !(await A.ev('window.__bereit === true').catch(() => false)); i++) {
      const l = await A.ev('window.__z3dOffline?.lade ? { ...window.__z3dOffline.lade, text: document.getElementById("lade-text")?.textContent, breite: document.getElementById("lade-fuell")?.style.width } : null').catch(() => null);
      if (l) proben.push(l);
      if (l && l.prozent > 35 && !bild && process.env.BILDER) { bild = true; await A.shot(process.env.BILDER + '/ladeanzeige.png'); }
      await sleep(250);
    }
    assert.ok(proben.length > 8, 'Anzeige lief während des Ladens: ' + proben.length);
    const mit = proben.filter(p => p.prozent !== null), letzte = proben.at(-1);
    assert.ok(mit.length > 5 && mit.every((p, i) => !i || p.prozent >= mit[i - 1].prozent), 'Prozent steigt, fällt nie');
    // Erster Besuch: Die Schätzung zählt alle Dateien (rund 160 MB), gebraucht werden bis zur Auswahl rund 70 MB. Der Balken nutzt sie nur, solange die Welt lädt.
    assert.ok(mit.at(-1).prozent >= 35 && mit.at(-1).prozent <= 99, 'erster Besuch: Schätzung über alle Dateien, am Ende ' + mit.at(-1).prozent + ' %');
    assert.ok(letzte.gesamt > 20e6 && letzte.geladen > 15e6, 'Mengen in Bytes: ' + letzte.geladen + ' / ' + letzte.gesamt);
    const rest = proben.filter(p => p.rest !== null && p.rest > 1.5);
    assert.ok(rest.length > 3, 'Restzeit geschätzt'); assert.match(rest.at(-1).text, /^(Lädt im Hintergrund … \d+ %|Alles vorgeladen)$/);
    // 0.99.372: angezeigt wird nur noch der Anteil in Prozent; die geschätzte Restzeit schwankt je nach Rechnerlast und wird hier nur noch auf Plausibles geprüft
    assert.ok(rest.every(p => Number.isFinite(p.rest) && p.rest < 600), 'Restzeit plausibel');
    // Beitritt: zweite Phase, danach sind beide Listen gemerkt
    await A.ev('void __z3d.starten("Lade")'); assert.ok(await A.warteBis('document.getElementById("start-knopf").classList.contains("loslegen")', 90000), 'Loslegen');
    await A.ev('document.getElementById("start-knopf").click()'); assert.ok(await A.warteBis('!!__z3d.netz.id && document.getElementById("start").hidden', 10000), 'im Spiel');
    const gemerkt = await A.ev('JSON.parse(localStorage.getItem("zombi3d.ladeliste"))');
    assert.ok(gemerkt.vor.length > 80 && gemerkt.vor.includes('welt/hoehe.bin') && Array.isArray(gemerkt.nach), 'gebrauchte Dateien gemerkt');
    // zweiter Start: genaue Gesamtmenge aus dem Gedächtnis, Dateien aus dem Browser-Speicher
    await A.rufe('Network.emulateNetworkConditions', { offline: false, latency: 0, downloadThroughput: -1, uploadThroughput: -1 });
    await A.rufe('Page.reload'); await sleep(300); const zwei = [];
    for (let i = 0; i < 400 && !(await A.ev('window.__bereit === true').catch(() => false)); i++) { const l = await A.ev('window.__z3dOffline?.lade ?? null').catch(() => null); if (l) zwei.push(l); await sleep(100); }
    const z = await A.ev('window.__z3dOffline.lade');
    assert.ok(z.geladen / z.gesamt > 0.97 && z.geladen / z.gesamt < 1.03, 'zweiter Start: Gesamtmenge stimmt (' + z.geladen + ' / ' + z.gesamt + ')');
    assert.equal(z.ausSpeicher, true, 'zweiter Start kommt aus dem Speicher');
    console.log('# Ladeanzeige: erster Besuch geschätzt ' + (letzte.gesamt / 1048576).toFixed(1) + ' MB, gebraucht ' + (letzte.geladen / 1048576).toFixed(1) + ' MB (' + mit.at(-1).prozent + ' % am Ende), erste Restzeit ' + rest[0].rest.toFixed(0) + ' s nach ' + rest[0].prozent + ' %');
  } finally { chrome.beenden(); await server.gracefullyShutdown(false).catch(() => {}); }
});

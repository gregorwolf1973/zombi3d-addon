// Safehouse-Kiste im echten Chrome: Fundfenster → Inventar mit „In Kiste legen“ (Knopf und Taste K) → Stand aktualisiert sich. Bilder mit BILDER=<Ordner>.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { mkdirSync } from 'node:fs';
import path from 'node:path';
import { chromeStarten, tabOeffnen } from '../../tools/cdp.mjs';
import { starte } from '../server/index.mjs';
import { SpielRaum } from '../server/raum.mjs';
import { freierPort, bis } from './hilfe.mjs';

let chromeDa = true; try { execFileSync('google-chrome', ['--version'], { stdio: 'ignore' }); } catch { chromeDa = false; }
const BILDER = process.env.BILDER; if (BILDER) mkdirSync(BILDER, { recursive: true });

test('Kiste im Browser: öffnen, Inventar bietet „In Kiste legen“, Klick und Taste K legen hinein', { skip: !chromeDa, timeout: 240000 }, async () => {
  const port = await freierPort(), server = await starte({ port, leise: true, optionen: { zombies_grund: 0, zombies_je_spieler: 0, horde_je_spieler: 0 } });
  const chrome = await chromeStarten({ port: await freierPort(), groesse: '1180,820' });
  try {
    const A = await tabOeffnen(chrome.port, `http://127.0.0.1:${port}/?auto&name=Kistler`, { breite: 1180, hoehe: 820 });
    assert.ok(await A.warteBis('window.__z3d?.wk && !!__z3d.netz.id', 90000), 'Spiel läuft');
    const id = await A.ev('__z3d.netz.id'), raum = [...SpielRaum.alle].find(r => r.lauf.has(id)), l = raum.lauf.get(id), kiste = raum.behaelter.liste.get('safe');
    l.schutzT = 99; l.x = kiste.x + 1.2; l.z = kiste.z; l.inv.hinzu('verband', 3); l.inv.hinzu('mun_pistole', 10);
    await A.ev(`__z3d.netz.senden2('oeffne', 'safe')`);
    assert.ok(await A.warteBis('__z3d.ui.fundOffen', 5000), 'Fundfenster offen');
    assert.equal(await A.ev(`!document.getElementById('fund-legen').hidden`), true, 'Knopf „Hineinlegen“ in der Waffenkiste');
    if (BILDER) await A.shot(path.join(BILDER, 'kiste_fund.png'));
    await A.ev(`document.getElementById('fund-legen').click()`);
    assert.equal(await A.ev('__z3d.ui.offen'), true, 'Inventar offen'); assert.equal(await A.ev('__z3d.ui.fundOffen'), false);
    const iv = await A.ev(`__z3d.ui.inv.p.findIndex(p => p[0] === 'verband')`); await A.ev(`__z3d.ui.platzGeklickt(${iv}); 0`);
    assert.equal(await A.ev(`!!document.getElementById('a-kiste')`), true, 'Knopf „In Kiste legen“');
    if (BILDER) await A.shot(path.join(BILDER, 'kiste_inventar.png'));
    const vor0 = 0, vor = kiste.inhalt.find(e => e.id === 'verband').n;
    await A.ev(`document.getElementById('a-kiste-alle').click()`);
    await new Promise(r => setTimeout(r, 800)); assert.ok(kiste.inhalt.find(e => e.id === 'verband').n > vor && l.inv.zaehle('verband') < 3 + (vor0 - 0), 'Stapel in der Kiste ' + JSON.stringify([vor, kiste.inhalt, l.inv.plaetze]));
    const im = await A.ev(`__z3d.ui.inv.p.findIndex(p => p[0] === 'mun_pistole')`); await A.ev(`__z3d.ui.platzGeklickt(${im}); 0`);
    await A.ev(`dispatchEvent(new KeyboardEvent('keydown', { code: 'KeyK', shiftKey: true, bubbles: true }))`);
    assert.ok(await bis(() => l.inv.zaehle('mun_pistole') === 0, 3000), 'Taste K + Umschalt: ganzer Stapel');
    assert.equal(await A.ev('__z3d.ui.fundDaten.inhalt.some(e => e[0] === "verband")'), true, 'Stand im Client aktuell');
    await A.ev(`__z3d.ui.schliessen(); __z3d.ui.fundZeigen(); 0`); await new Promise(r => setTimeout(r, 300));
    if (BILDER) await A.shot(path.join(BILDER, 'kiste_danach.png'));
    assert.deepEqual(A.fehler, [], 'keine Fehler in der Konsole');
  } finally { chrome.beenden(); await server.gracefullyShutdown(false).catch(() => {}); }
});

test('Waffenkiste öffnet immer: nur noch ein zweites Funkgerät oder leer – sichtbar mit Erklärung, Hineinlegen möglich; andere Behälter sagen, warum nichts geht', { skip: !chromeDa, timeout: 240000 }, async () => {
  const port = await freierPort(), server = await starte({ port, leise: true, optionen: { zombies_grund: 0, zombies_je_spieler: 0, horde_je_spieler: 0 } });
  const chrome = await chromeStarten({ port: await freierPort(), groesse: '1180,820' });
  try {
    const A = await tabOeffnen(chrome.port, `http://127.0.0.1:${port}/?auto&name=Funker&touch=0`, { breite: 1180, hoehe: 820 });
    assert.ok(await A.warteBis('window.__z3d?.wk && !!__z3d.netz.id', 90000), 'Spiel läuft');
    const id = await A.ev('__z3d.netz.id'), raum = [...SpielRaum.alle].find(r => r.lauf.has(id)), l = raum.lauf.get(id), kiste = raum.behaelter.liste.get('safe');
    l.schutzT = 99; l.x = kiste.x + 1.2; l.z = kiste.z; l.inv.hinzu('funkgeraet', 1); l.inv.hinzu('verband', 2);
    kiste.inhalt = [{ id: 'funkgeraet', n: 1 }]; raum.behaelter.melde(kiste);
    const hinweis = () => A.ev(`__z3d.behaelter.text(__z3d.behaelter.liste.find(b => b.id === 'safe'), __z3d.ui.inv.p)`);
    const taste = code => A.ev(`dispatchEvent(new KeyboardEvent('keydown', { code: '${code}', bubbles: true })), 0`);
    assert.ok(await A.warteBis(`__z3d.behaelter.zustand.get('safe') === 2 && __z3d.ui.inv.p.some(p => p[0] === 'funkgeraet')`, 10000));
    // auch mit „Funde automatisch nehmen“ zeigt die Waffenkiste ihr Fenster
    await A.ev(`__z3d.einst.fundAuto = true; __z3d.netz.senden2('oeffne', 'safe')`);
    assert.ok(await A.warteBis('__z3d.ui.fundOffen', 5000), 'Fenster offen');
    const zeile = await A.ev(`(() => { const b = document.querySelector('#fund-liste button'); return { text: b.textContent, bleibt: b.classList.contains('bleibt'), alles: document.getElementById('fund-alles').hidden, legen: document.getElementById('fund-legen').hidden }; })()`);
    assert.match(zeile.text, /Funkgerät.*du hast schon eines/); assert.deepEqual([zeile.bleibt, zeile.alles, zeile.legen], [true, true, false]);
    if (BILDER) await A.shot(path.join(BILDER, 'kiste_funk.png'));
    await A.ev(`document.querySelector('#fund-liste button').click()`);
    assert.ok(await A.warteBis(`/Funkgerät bleibt liegen – du hast schon eines/.test(document.getElementById('meldung').textContent)`, 3000), 'Erklärung beim Antippen');
    assert.equal(l.inv.zaehle('funkgeraet'), 1);
    assert.equal(await hinweis(), 'E: Waffenkiste öffnen');
    // hineinlegen geht
    await A.ev(`document.getElementById('fund-legen').click()`);
    const iv = await A.ev(`__z3d.ui.inv.p.findIndex(p => p[0] === 'verband')`); await A.ev(`__z3d.ui.platzGeklickt(${iv}); document.getElementById('a-kiste-alle').click()`);
    assert.ok(await bis(() => kiste.inhalt.some(e => e.id === 'verband' && e.n === 2), 3000), 'Verbände in der Kiste');
    // E schließt, wenn nichts zu nehmen ist
    await A.ev(`__z3d.ui.schliessen(); __z3d.ui.fundSchliessen()`); kiste.inhalt = [{ id: 'funkgeraet', n: 1 }];
    await A.ev(`__z3d.netz.senden2('oeffne', 'safe')`); assert.ok(await A.warteBis('__z3d.ui.fundOffen', 5000));
    await taste('KeyE'); assert.equal(await A.ev('__z3d.ui.fundOffen'), false);
    // leere Kiste öffnet ebenfalls
    kiste.inhalt = []; raum.behaelter.melde(kiste); assert.ok(await A.warteBis(`__z3d.behaelter.zustand.get('safe') === 1`, 5000));
    assert.equal(await hinweis(), 'E: Waffenkiste – leer, hineinlegen');
    await A.ev(`__z3d.netz.senden2('oeffne', 'safe')`); assert.ok(await A.warteBis('__z3d.ui.fundOffen', 5000), 'leere Kiste offen');
    assert.match(await A.ev(`document.getElementById('fund-liste').textContent`), /Die Kiste ist leer/);
    await A.ev('__z3d.ui.fundSchliessen()');
    // anderer Behälter mit nur einem zweiten Funkgerät: verständliche Meldung, passender Hinweis
    const b = [...raum.behaelter.liste.values()].find(q => q.art === 'streugut');
    b.inhalt = [{ id: 'funkgeraet', n: 1 }]; raum.behaelter.melde(b); Object.assign(l, { x: b.x + 0.8, z: b.z });
    assert.ok(await A.warteBis(`Math.hypot(__z3d.netz.vor.x - ${b.x + 0.8}, __z3d.netz.vor.z - ${b.z}) < 0.2`, 10000));
    await A.ev(`__z3d.netz.senden2('oeffne', '${b.id}')`);
    assert.ok(await A.warteBis(`/Funkgerät bleibt liegen – du hast schon eines/.test(document.getElementById('meldung').textContent) && !__z3d.ui.fundOffen && __z3d.behaelter.nurBleibt.has('${b.id}')`, 5000), 'Meldung');
    assert.match(await A.ev(`__z3d.behaelter.text(__z3d.behaelter.liste.find(q => q.id === '${b.id}'), __z3d.ui.inv.p)`), /nichts für dich \(Funkgerät hast du schon\)/);
    assert.match(await A.ev(`__z3d.behaelter.text(__z3d.behaelter.liste.find(q => q.id === '${b.id}'), [])`), /etwas liegt noch drin/, 'Funkgerät abgegeben: wieder normaler Hinweis');
    assert.deepEqual(A.fehler, [], 'keine Fehler in der Konsole');
  } finally { chrome.beenden(); await server.gracefullyShutdown(false).catch(() => {}); }
});

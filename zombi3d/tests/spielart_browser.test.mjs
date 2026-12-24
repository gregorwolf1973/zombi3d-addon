// 0.69.0 Zentraler Schalter im echten Chrome (ohne google-chrome übersprungen): in der Verwaltung auf „Krieg“ stellen – das offene Spiel lädt neu,
// und weder Verwaltung noch Startbild, Anzeige oder Testmenü zeigen noch etwas für Zombies; zurück ist alles wieder da. Bilder mit BILDER=<Ordner>.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { mkdirSync } from 'node:fs';
import path from 'node:path';
import { chromeStarten, tabOeffnen } from '../../tools/cdp.mjs';
import { starte } from '../server/index.mjs';
import { freierPort } from './hilfe.mjs';

let chromeDa = true; try { execFileSync('google-chrome', ['--version'], { stdio: 'ignore' }); } catch { chromeDa = false; }
const sleep = ms => new Promise(r => setTimeout(r, ms));
const BILDER = process.env.BILDER; if (BILDER) mkdirSync(BILDER, { recursive: true });
const VERBOTEN = 'zombie|horde|boss|gebiss|ansteck|barrikade|evaku';
// sichtbare Zeilen mit verbotenen Wörtern (innerText lässt Ausgeblendetes weg); der Schalter „Zombieapokalypse“ selbst zählt nicht
// innerText enthält auch ausgeblendete Einträge der Auswahllisten (class nur-zombie): die zählen nicht
const reste = `document.body.innerText.split('\\n').filter(z => ![...document.querySelectorAll('select option')].some(o => o.textContent.trim() === z.trim() && getComputedStyle(o).display === 'none')).concat([...document.querySelectorAll('select option')].filter(o => o.closest('select').offsetParent && getComputedStyle(o).display !== 'none').map(o => o.textContent))
  .filter(z => new RegExp('${VERBOTEN}', 'i').test(z) && !/Zombieapokalypse/.test(z))`;

test('Spielart umschalten im Browser', { skip: !chromeDa, timeout: 300000 }, async () => {
  const port = await freierPort(), server = await starte({ port, leise: true, verwaltungLokal: true, optionen: {} });
  const chrome = await chromeStarten({ port: await freierPort(), groesse: '1280,800' });
  const bild = async (t, n) => { if (BILDER) await t.shot(path.join(BILDER, n)); };
  try {
    server.einstellungenAnwenden({ superuserPasswort: 'nur-fuer-den-test' });
    const S = await tabOeffnen(chrome.port, `http://127.0.0.1:${port}/?auto&name=Probe&sprache=aus`, { breite: 1280, hoehe: 800 });
    assert.ok(await S.warteBis('window.__z3d?.wk && !!__z3d.netz.id', 150000), 'Spiel läuft');
    assert.equal(await S.ev('document.title'), 'Zombi3D');
    const V = await tabOeffnen(chrome.port, `http://127.0.0.1:${port}/verwaltung.html`, { breite: 1280, hoehe: 800 });
    assert.ok(await V.warteBis(`!!document.querySelector('#gruppen .karte') && !!document.querySelector('#spielart [aria-pressed="true"]')`, 30000));
    assert.ok((await V.ev(reste)).length > 5, 'im Zombiespiel steht natürlich viel davon');
    await bild(V, 'v_zombie.png');
    await V.ev(`document.querySelector('#spielart [data-art="gefecht"]').click()`);
    // das offene Spiel fliegt raus und lädt als Gefecht3D neu
    const vorn = t => t.rufe('Page.bringToFront');   // Tabs im Hintergrund laden kaum
    await vorn(S);
    assert.ok(await S.warteBis(`document.title === 'Gefecht3D' && document.body.classList.contains('krieg')`, 90000), 'Spiel lädt als Krieg neu: ' + await S.ev('document.title'));
    await vorn(V);
    assert.ok(await V.warteBis(`document.body.classList.contains('krieg') && !!document.querySelector('#gruppen .karte')`, 30000), 'Verwaltung neu geladen');
    for (const seite of ['level', 'allgemein', 'waffen', 'ton', 'zugang', 'spiel']) {
      await V.ev(`document.querySelector('nav [data-seite="${seite}"]').click(); for (const d of document.querySelectorAll('#seite-${seite} details')) d.open = true;`); await sleep(500);
      assert.deepEqual(await V.ev(reste), [], 'Verwaltung, Reiter ' + seite);
      if (seite === 'level' || seite === 'allgemein') await bild(V, `v_krieg_${seite}.png`);
    }
    await vorn(S);
    // Spiel im Krieg: Startbild, dann im Spiel Anzeige und Menü samt Testmenü
    assert.ok(await S.warteBis('window.__z3d?.wk && !!__z3d.netz.id', 150000), 'wieder im Spiel'); await sleep(1500);
    await bild(S, 's_krieg.png');
    assert.deepEqual(await S.ev(reste), [], 'Anzeige im Spiel');
    await S.ev(`__z3d.netz.senden2('suAnmelden', 'nur-fuer-den-test')`); await sleep(800);
    await S.ev(`document.getElementById('menu').hidden = false; document.getElementById('menu-su').hidden = false; document.getElementById('menu-su').scrollIntoView()`); await sleep(400);
    assert.deepEqual(await S.ev(reste), [], 'Menü und Testmenü');
    const knoepfe = () => S.ev(`[...document.querySelectorAll('#menu-su button'), ...[...document.querySelectorAll('#menu-su select')].filter(w => w.offsetParent).flatMap(w => [...w.options])].filter(b => b.tagName === 'OPTION' ? getComputedStyle(b).display !== 'none' : b.offsetParent).map(b => b.textContent)`);   // 0.87.0 auch die Pulldowns
    const k = await knoepfe(); assert.ok(k.includes('Fliegerbombe') && !k.some(t => /Horde|Zombie|Boss/.test(t)), k.join(', '));
    await bild(S, 's_krieg_menue.png');
    const O = await tabOeffnen(chrome.port, `http://127.0.0.1:${port}/?sprache=aus`, { breite: 1280, hoehe: 800 });
    assert.ok(await O.warteBis(`document.title === 'Gefecht3D' && /Spielen|Los/.test(document.getElementById('start-knopf')?.textContent ?? '')`, 90000) || await O.warteBis(`document.title === 'Gefecht3D'`, 1000));
    await sleep(1500); assert.deepEqual(await O.ev(reste), [], 'Startbild'); await bild(O, 's_krieg_start.png');
    // zurück zur Zombieapokalypse
    await vorn(V); await V.ev(`document.querySelector('#spielart [data-art="zombies"]').click()`);
    await vorn(S); assert.ok(await S.warteBis(`document.title === 'Zombi3D' && window.__z3d?.wk && !!__z3d.netz.id`, 150000), 'zurück');
    await S.ev(`__z3d.netz.senden2('suAnmelden', 'nur-fuer-den-test')`); await sleep(800);
    await S.ev(`document.getElementById('menu').hidden = false; document.getElementById('menu-su').hidden = false`); await sleep(300);
    const z = await knoepfe(); assert.ok(z.includes('Horde 10') && z.some(t => /Boss/.test(t)) && !z.includes('Fliegerbombe'), z.join(', '));
    assert.deepEqual([...S.fehler, ...V.fehler], []);
  } finally { chrome.beenden(); await server.gracefullyShutdown(false).catch(() => {}); }
});

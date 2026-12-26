// Krieg: Heldenwahl mit den Reitern BW / N / Zivil (statt Frauen/Männer und Seitenwahl). Der Reiter bestimmt die Seite. Zombie-Spielart unverändert.
// Logik ohne Browser; die Startseite im echten Chrome (ohne google-chrome übersprungen), Bilder mit BILDER=<Ordner>.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { execFileSync } from 'node:child_process';
import { mkdirSync } from 'node:fs';
import { chromeStarten, tabOeffnen } from '../../tools/cdp.mjs';
import { starte } from '../server/index.mjs';
import { SpielRaum } from '../server/raum.mjs';
import { HELDEN, HELDEN_STANDARD, HELDEN_NAMEN, HELDEN_GRUPPEN, HELDEN_KRIEG, HELDEN_KRIEG_GRUPPEN, HELDEN_BW, HELDEN_N, HELDEN_ZIVIL, HELDEN_MENSCHEN, HELDEN_COMIC, heldenAuswahl, heldenErlaubt, heldSeite } from '../gemeinsam/regeln.mjs';
import { GESICHT_HELDEN, heldBasis } from '../gemeinsam/bwgesichter.mjs';
import { HELD_STUFEN } from '../gemeinsam/faehigkeiten.mjs';
import { MENSCH_ARTEN } from '../gemeinsam/menschen.mjs';
import { freierPort } from './hilfe.mjs';

const CLIENT = path.join(path.dirname(fileURLToPath(import.meta.url)), '..', 'client');
let chromeDa = true; try { execFileSync('google-chrome', ['--version'], { stdio: 'ignore' }); } catch { chromeDa = false; }
const sleep = ms => new Promise(r => setTimeout(r, ms));
const BILDER = process.env.BILDER; if (BILDER) mkdirSync(BILDER, { recursive: true });

test('Reiter: jeder Kriegsheld in genau einem Reiter, Seite nach Reiter, Modelle, Namen, Bilder und Stärken da', () => {
  assert.deepEqual(HELDEN_KRIEG_GRUPPEN.map(g => g.titel), ['BW', 'N', 'Zivil', 'Comic']);
  assert.deepEqual(HELDEN_BW, ['bw_m5', 'bw_m6', 'bw_f1', 'bw_f2', ...GESICHT_HELDEN.filter(h => h.startsWith('bw_')), 'romy', 'greta']);   // 0.99.79 soldat und bw_a2 (Lukas) unter Zivil assert.deepEqual(HELDEN_N, ['g_s1', 'g_s2', 'g_s3', 'g_s4', 'g_s5', ...GESICHT_HELDEN.filter(h => h.startsWith('g_'))]);   // 1.0 Gesichtshelden
  assert.equal(HELDEN_MENSCHEN.length, MENSCH_ARTEN.filter(a => !a.soldat && !a.nur).length); assert.deepEqual(HELDEN_MENSCHEN, MENSCH_ARTEN.filter(a => !a.soldat && !a.nur).map(a => 'mz_' + a.name));
  assert.equal(new Set(HELDEN_KRIEG).size, HELDEN_KRIEG.length, 'keiner doppelt');
  for (const h of HELDEN_KRIEG) {
    assert.ok(HELDEN.includes(h), h); assert.equal(HELDEN_KRIEG_GRUPPEN.filter(g => g.passt(h)).length, 1, h); assert.ok(HELDEN_NAMEN[h], h + ' hat einen Anzeigenamen'); assert.ok(HELD_STUFEN[h], h + ' hat Stärken');
    for (const f of [`modelle/figuren/${heldBasis(h).figur}.glb`, `modelle/vorschau/held_${h}.webp`]) assert.ok(fs.existsSync(path.join(CLIENT, f)), f);
    assert.equal(heldSeite(h), HELDEN_N.includes(h) ? 'n' : 'bw', h);
  }
  assert.ok(HELDEN_KRIEG.filter(h => HELDEN_KRIEG_GRUPPEN[2].passt(h)).every(h => HELDEN_ZIVIL.includes(h)) && HELDEN_ZIVIL.includes('rb_bau') && HELDEN_ZIVIL.includes('lena') && HELDEN_ZIVIL.includes('soldat') && HELDEN_ZIVIL.includes('bw_a2'));   // 0.99.79 Gregor: beide zu Zivil
  assert.deepEqual(HELDEN_KRIEG.filter(HELDEN_KRIEG_GRUPPEN[3].passt).sort(), ['finn', 'jana', 'kai', 'kim', 'lea', 'lena', 'romy', 'ronny', 'susi'], 'Reiter Comic');
  assert.ok(!HELDEN_KRIEG.some(h => HELDEN_COMIC.includes(h)), 'keine Figuren des Comic-Bausatzes');
});

test('Zombie-Spielart unverändert: Standardauswahl und Gruppen Frauen/Männer; Krieg nur mit Schalter; Verwaltung blendet aus', () => {
  assert.deepEqual(heldenAuswahl(''), HELDEN_STANDARD); assert.deepEqual(heldenAuswahl('', false), HELDEN_STANDARD); assert.deepEqual(heldenAuswahl('', true), HELDEN_KRIEG); assert.deepEqual(heldenAuswahl('?helden=comic', true), HELDEN_COMIC);
  assert.deepEqual(HELDEN_GRUPPEN.map(g => g.titel), ['Frauen', 'Männer']); assert.ok(!HELDEN_STANDARD.includes('g_s1') && !HELDEN_STANDARD.includes('mz_mann_polo'));
  assert.deepEqual(heldenErlaubt(['g_s1', 'bw_a2'], HELDEN_KRIEG), HELDEN_KRIEG.filter(h => h !== 'g_s1' && h !== 'bw_a2'));
});

test('Krieg im Chrome: Reiter BW/N/Zivil/Comic, keine Seiten-Radioknöpfe, N-Held spielt für N, Zivilist für die Bundeswehr', { skip: !chromeDa, timeout: 400000 }, async () => {
  const port = await freierPort(), server = await starte({ port, leise: true, optionen: { spielart: 'gefecht', zombies_grund: 0, menschen: 0 } });
  const chrome = await chromeStarten({ port: await freierPort(), groesse: '1280,720' });
  try {
    for (const [reiter, wahl, seite, bildname] of [['n', 'g_s2', 'n', 'n'], ['zivil', 'mz_frau_pulli', 'bw', 'zivil']]) {
      const A = await tabOeffnen(chrome.port, `http://127.0.0.1:${port}/?name=Probe&sprache=aus&zeit=13:00&figur=${wahl}`, { breite: 1280, hoehe: 720 });
      const bild = async n => { if (BILDER) await A.shot(path.join(BILDER, `heldenwahl_${n}.png`)); };
      assert.ok(await A.warteBis("!document.getElementById('start-knopf').disabled && !!window.__z3d?.heldenWahl", 150000), 'Startseite bereit ' + JSON.stringify(A.fehler.slice(0, 3)));
      assert.deepEqual(await A.ev(`[...document.querySelectorAll('#held-gruppenwahl button')].map(b => b.textContent)`), ['BW', 'N', 'Zivil', 'Comic']);
      assert.equal(await A.ev(`!!document.getElementById('start-seite') || !!document.querySelector('input[name=seite]')`), false);
      for (const g of ['bw', 'n', 'zivil', 'comic']) {
        await A.ev(`document.querySelector('[data-gruppenwahl="${g}"]').click()`); assert.ok(await A.warteBis(`!!__z3d.heldenWahl.buehne.name && document.querySelector('section[data-gruppe="${g}"]:not([hidden])')`, 60000), 'Vorschau ' + g); await sleep(2500);
        const zahl = await A.ev(`document.querySelectorAll('section[data-gruppe="${g}"] [data-held]').length`); assert.equal(zahl, HELDEN_KRIEG.filter(HELDEN_KRIEG_GRUPPEN.find(q => q.id === g).passt).length, g); assert.ok(zahl > 0, g);
        if (g === 'bw' && !BILDER) continue; await bild(g === 'comic' ? 'comic' : g === 'zivil' && reiter !== 'zivil' ? 'zivil' : g === 'n' && reiter !== 'n' ? 'n' : g === 'bw' ? 'bw' : `${g}_${bildname}`);
      }
      await A.ev(`document.querySelector('[data-gruppenwahl="${reiter}"]').click()`); await A.ev(`document.querySelector('[data-held="${wahl}"]').click()`); await sleep(1500);
      await A.ev("document.getElementById('start-knopf').click()");
      assert.ok(await A.warteBis('!!window.__z3d?.netz?.id', 90000), 'Spiel läuft ' + JSON.stringify(A.fehler.slice(0, 3)));
      const id = await A.ev('__z3d.netz.id'), raum = [...SpielRaum.alle].find(r => r.lauf.has(id)), l = raum.lauf.get(id);
      assert.equal(l.seite, seite); assert.equal(raum.state.spieler.get(id).figur, wahl); l.suUnsterblich = true;
      await sleep(6000); await bild(`spiel_${bildname}`);
      assert.deepEqual(A.fehler.filter(f => !/404.*hriday-talur-dominion-ccby3\.mp3/.test(f)), []);   // Startmusik liegt nicht im Repository (nur auf dem Server)
      await A.rufe('Page.navigate', { url: 'about:blank' }).catch(() => {});
    }
  } finally { chrome.beenden(); await server.gracefullyShutdown(false).catch(() => {}); }
});

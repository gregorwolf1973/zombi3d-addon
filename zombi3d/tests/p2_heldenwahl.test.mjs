// P2.1 Heldenwahl: Gruppen Frauen/Männer (im Krieg Reiter BW/N/Zivil, tests/heldwahl_krieg.test.mjs), je Held ein Auswahlbild; im Browser (ohne google-chrome übersprungen): auf dem Handy quer ist alles bedienbar, nur der gewählte Held wird
// geladen, die 3D-Vorschau dreht sich mit dem Finger, Mitspieler laden ihr Modell erst, wenn sie erscheinen.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { execFileSync } from 'node:child_process';
import { Client } from '@colyseus/sdk';
import { chromeStarten, tabOeffnen } from '../../tools/cdp.mjs';
import { starte } from '../server/index.mjs';
import { HELDEN_NAMEN, HELDEN, HELDEN_FRAUEN, HELDEN_STANDARD, HELDEN_GRUPPEN } from '../gemeinsam/regeln.mjs';
import { freierPort, warte } from './hilfe.mjs';

const CLIENT = path.join(path.dirname(fileURLToPath(import.meta.url)), '..', 'client');
let chromeDa = true; try { execFileSync('google-chrome', ['--version'], { stdio: 'ignore' }); } catch { chromeDa = false; }

test('Heldenwahl: jeder Held in genau einer Gruppe, mit Namen und kleinem Auswahlbild', () => {
  for (const h of HELDEN_FRAUEN) assert.ok(HELDEN.includes(h), h);
  for (const h of HELDEN) {
    assert.equal(HELDEN_GRUPPEN.filter(g => g.passt(h)).length, 1, h); assert.ok(HELDEN_NAMEN[h], h + ' hat einen Anzeigenamen');
    const b = fs.readFileSync(path.join(CLIENT, 'modelle', 'vorschau', `held_${h}.webp`));
    assert.equal(b.subarray(8, 12).toString(), 'WEBP', h); assert.ok(b.length < 20000, `${h}: ${b.length} Bytes`);
  }
  assert.ok(HELDEN_STANDARD.filter(h => HELDEN_FRAUEN.includes(h)).length >= 5 && HELDEN_STANDARD.filter(h => !HELDEN_FRAUEN.includes(h)).length >= 5);
});

for (const [B, H] of [[844, 390], [740, 360]]) test(`Heldenwahl ${B} × ${H}: Startknopf sichtbar, nur der gewählte Held lädt, Vorschau dreht, Mitspieler laden nach`, { skip: !chromeDa, timeout: 240000 }, async () => {
  const port = await freierPort(), server = await starte({ port, leise: true, optionen: { zombies_grund: 0, zombies_je_spieler: 0, horde_je_spieler: 0 } });
  const chrome = await chromeStarten({ port: await freierPort(), groesse: `${B},${H}` });
  let mit = null;
  try {
    const A = await tabOeffnen(chrome.port, 'about:blank', { breite: B, hoehe: H });
    await A.rufe('Emulation.setDeviceMetricsOverride', { width: B, height: H, deviceScaleFactor: 1, mobile: true }); await A.touchAn();
    await A.rufe('Page.navigate', { url: `http://127.0.0.1:${port}/?figur=greta` });
    assert.ok(await A.warteBis('window.__bereit === true && !!__z3d.heldenWahl', 90000), 'Startseite steht ' + JSON.stringify(A.fehler));
    assert.equal(await A.ev(`[...document.querySelectorAll('#start-helden [data-held]')].filter(b => b.offsetParent).length`), 0, 'ohne Gruppenwahl keine Figuren');
    assert.equal(await A.ev(`document.querySelectorAll('#start-helden img[src]').length`), 0, 'noch keine Bilder geladen'); assert.equal(await A.ev(`!!document.querySelector('#start-testpw')`), false, 'kein Testzugang im Anmeldefenster');
    await A.ev(`document.querySelector('[data-gruppenwahl="frauen"]').click()`);
    assert.ok(await A.warteBis(`__z3d.heldenWahl.buehne.name === 'greta'`, 60000), 'Vorschau steht');
    assert.deepEqual(await A.ev('Object.keys(__z3d.heldenDaten)'), ['greta'], 'nur das gewählte Modell geladen');
    const lage = await A.ev(`(() => { const r = q => { const b = document.querySelector(q).getBoundingClientRect(); return [b.left, b.top, b.right, b.bottom, b.width, b.height]; };
      return { knopf: r('#start-knopf'), name: r('#start-name'), buehne: r('#held-3d'), liste: r('#start-helden'), gruppen: [...document.querySelectorAll('#held-gruppenwahl button')].map(e => e.textContent), werte: document.querySelectorAll('#held-werte .wert').length }; })()`);
    for (const k of ['knopf', 'name', 'buehne', 'liste']) { const [l, t, r, b] = lage[k]; assert.ok(l >= 0 && t >= 0 && r <= B + 0.5 && b <= H + 0.5, `${k} im Bild: ${lage[k]}`); }
    assert.ok(lage.buehne[4] >= 150 && lage.buehne[5] >= 150, 'Vorschau groß: ' + lage.buehne); assert.deepEqual(lage.gruppen, ['Frauen', 'Männer']); assert.equal(lage.werte, 7);
    // mit dem Finger drehen
    const vor = await A.ev('__z3d.heldenWahl.buehne.drehung'), x = (lage.buehne[0] + lage.buehne[2]) / 2, y = (lage.buehne[1] + lage.buehne[3]) / 2;
    await A.touch('touchStart', [{ x: x - 50, y }]); for (let k = 1; k <= 8; k++) { await A.touch('touchMove', [{ x: x - 50 + k * 12, y }]); await warte(25); } await A.touch('touchEnd', []);
    assert.ok(await A.ev('__z3d.heldenWahl.buehne.drehung') - vor > 0.7, 'gedreht');
    // anderen Helden antippen
    await A.ev(`document.querySelector('[data-gruppenwahl="maenner"]').click()`);
    assert.ok(await A.warteBis(`__z3d.heldenWahl.buehne.name === 'ronny'`, 60000));
    await A.ev(`document.querySelector('[data-held="rb_sanitaeter"]').scrollIntoView({ block: 'center' })`); await warte(200);
    const k = await A.ev(`(() => { const b = document.querySelector('[data-held="rb_sanitaeter"]').getBoundingClientRect(); return [b.left + b.width / 2, b.top + b.height / 2]; })()`);
    await A.touch('touchStart', [{ x: k[0], y: k[1] }]); await warte(60); await A.touch('touchEnd', []);
    assert.ok(await A.warteBis(`__z3d.heldenWahl.buehne.name === 'rb_sanitaeter'`, 30000), 'Jan gewählt');
    assert.deepEqual((await A.ev('Object.keys(__z3d.heldenDaten)')).sort(), ['greta', 'rb_sanitaeter', 'ronny'], 'greta, erste Männerfigur, Jan');
    await A.ev(`void __z3d.starten('Quer')`); assert.ok(await A.warteBis(`document.getElementById('start-knopf').classList.contains('loslegen')`, 90000), 'Loslegen'); await A.ev(`document.getElementById('start-knopf').click()`);   // 0.99.372: erst „Loslegen“ beendet starten()
    assert.ok(await A.warteBis('__z3d.eigene && !!__z3d.netz.id', 90000), 'Spiel läuft ' + JSON.stringify(A.fehler));
    assert.equal(await A.ev('__z3d.eigene.held'), 'rb_sanitaeter'); assert.equal(await A.ev('__z3d.heldenWahl.buehne.renderer'), null, 'Vorschau freigegeben');
    // ein Mitspieler mit noch nicht geladenem Helden erscheint mit seiner Figur
    mit = await new Client(`http://127.0.0.1:${port}`).joinOrCreate('zombi3d', { name: 'Mit', figur: 'rb_lieferant' }); mit.onMessage('*', () => {});
    assert.ok(await A.warteBis(`[...__z3d.fremde.values()].some(f => f.held === 'rb_lieferant')`, 60000), 'Mitspieler mit eigenem Modell');
    assert.deepEqual(A.fehler.filter(f => !/favicon/.test(f)).slice(0, 3), []);
  } finally { await mit?.leave().catch(() => {}); chrome.beenden(); await server.gracefullyShutdown(false).catch(() => {}); }
});

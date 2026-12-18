// 16.12. Anmeldebildschirm: kleines Fenster „Grafik & Ton“ (client/startmenue.mjs) – Werte kommen aus den Einstellungen, Änderungen werden gespeichert und stehen auch im Spielmenü.
import test from 'node:test';
import assert from 'node:assert/strict';
import { starte } from '../server/index.mjs';
import { execFileSync } from 'node:child_process';
import { freierPort } from './hilfe.mjs';
let chromeDa = true; try { execFileSync('which', ['google-chrome'], { stdio: 'ignore' }); } catch { chromeDa = false; }
import { chromeStarten, tabOeffnen } from '../../tools/cdp.mjs';


test('Grafikstufe, Bildfrequenz und Lautstärken vor dem Spielstart', { skip: !chromeDa, timeout: 240000 }, async () => {
  const port = await freierPort(), srv = await starte({ port, leise: true }), chrome = await chromeStarten({ port: await freierPort() });
  try {
    const A = await tabOeffnen(chrome.port, `http://127.0.0.1:${port}/`, { breite: 1280, hoehe: 720 }), einst = () => A.ev(`JSON.parse(localStorage.getItem('zombi3d.einstellungen') ?? '{}')`);
    const bereit = () => A.warteBis(`document.getElementById('start-einstellungen')?.disabled === false && !document.getElementById('start').hidden`, 120000);
    assert.ok(await bereit(), 'Knopf wird bedienbar ' + JSON.stringify(A.fehler.slice(0, 3)));
    const stelle = (id, wert, art) => A.ev(`(() => { const e = document.getElementById('${id}'); e.value = '${wert}'; e.dispatchEvent(new Event('${art}', { bubbles: true })); return e.value; })()`);
    await A.ev(`document.getElementById('start-einstellungen').click(); 1`);
    assert.equal(await A.ev(`document.getElementById('startmenue').hidden`), false);
    if (process.env.AUS) await A.shot(process.env.AUS + '_pc.png');
    assert.equal(await stelle('sm-qualitaet', 'niedrig', 'change'), 'niedrig'); assert.equal(await stelle('sm-bildrate', '30', 'change'), '30');
    await stelle('sm-laut', 0.5, 'input'); await stelle('sm-musik', 0, 'input'); await stelle('sm-rede', 0, 'input'); await stelle('sm-regen', 0.3, 'input');
    const e = await einst(); assert.deepEqual([e.qualitaet, e.bildrate, e.lautstaerke, e.lautMusik, e.lautRede, e.lautRegen], ['niedrig', 30, 0.5, 0, 0, 0.3]);
    assert.equal(await A.ev(`document.getElementById('menu-qualitaet').value + document.getElementById('menu-bildrate').value`), 'niedrig30', 'Spielmenü zeigt dasselbe');
    await stelle('sm-rede', 0.6, 'input'); assert.ok(Math.abs(await A.ev(`window.__kirchenrede.ton.volume`) - 0.5 * 0.6 * 0.6) < 0.01 || await A.ev(`window.__kirchenrede.ton.volume`) === 0.3, 'Anfangsmusik folgt sofort');
    await A.ev(`document.getElementById('sm-zu').click(); 1`); assert.equal(await A.ev(`document.getElementById('startmenue').hidden`), true);
    // Ultra lädt ohne Rückfrage neu und behält den eingetippten Namen
    await A.ev(`(() => { document.getElementById('start-name').value = 'Probe'; window.__alt = 1; return 1; })()`); await stelle('sm-qualitaet', 'ultra', 'change').catch(() => {});
    assert.ok(await A.warteBis('window.__alt === undefined', 30000), 'neu geladen'); assert.ok(await bereit()); const n = await einst(); assert.equal(n.qualitaet, 'ultra'); assert.equal(n.name, 'Probe');
    await stelle('sm-qualitaet', 'auto', 'change').catch(() => {}); await A.schliessen();
    // kleiner Bildschirm (Handy quer): Fenster passt, „Fertig“ erreichbar
    const B = await tabOeffnen(chrome.port, `http://127.0.0.1:${port}/`, { breite: 740, hoehe: 340 }); assert.ok(await B.warteBis(`document.getElementById('start-einstellungen')?.disabled === false`, 120000));
    await B.ev(`document.getElementById('start-einstellungen').click(); document.getElementById('sm-zu').scrollIntoView(); 1`); const r = await B.ev(`(() => { const q = document.getElementById('sm-zu').getBoundingClientRect(); return [q.top, q.bottom, innerHeight]; })()`); assert.ok(r[0] >= 0 && r[1] <= r[2], JSON.stringify(r));
    if (process.env.AUS) await B.shot(process.env.AUS + '_handy.png'); await B.schliessen();
  } finally { chrome.beenden(); await srv.gracefullyShutdown(false).catch(() => {}); }
});

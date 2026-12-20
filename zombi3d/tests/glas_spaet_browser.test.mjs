// 19.12. Fensterglas im Hintergrund (client/haeuser.mjs glasVorbereiten): Unter Windows (Direct3D 11) braucht das volle Glas ~100 s zum Übersetzen. Der Start wartet
// nicht darauf (zählt als „spaet“), die Scheiben tragen bis dahin das schlichte Glas; danach das volle, ohne dass beim Zeichnen ein weiteres Programm entsteht.
// ?glaswarte=12 spielt das langsame Übersetzen nach.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { chromeStarten, tabOeffnen } from '../../tools/cdp.mjs';
import { starte } from '../server/index.mjs';
import { freierPort } from './hilfe.mjs';

let chromeDa = true; try { execFileSync('google-chrome', ['--version'], { stdio: 'ignore' }); } catch { chromeDa = false; }
const STAND = `(() => { const R = __z3d.szene.renderer, S = new Set(); __z3d.szene.scene.traverse(o => { const k = o.isInstancedMesh && o.material?.customProgramCacheKey0?.(); if (/fensterlicht|glaseinfach/.test(k || '')) S.add(k); });
  return { scheiben: [...S], voll: R.info.programs.filter(p => /fensterlicht8/.test(p.cacheKey)).length, einfach: R.info.programs.filter(p => /glaseinfach/.test(p.cacheKey)).length }; })()`;

test('Fensterglas: Start mit schlichtem Glas, volles im Hintergrund', { skip: !chromeDa, timeout: 300000 }, async () => {
  const zeilen = [], alt = console.log; console.log = (...a) => { const t = a.join(' '); if (t.startsWith('[grafik]')) zeilen.push(t); else alt(...a); };
  const port = await freierPort(), server = await starte({ port, leise: true, optionen: { zombies_grund: 0, zombies_je_spieler: 0, horde_je_spieler: 0, bots: 0, afk_sekunden: 0 } });
  const chrome = await chromeStarten({ port: await freierPort(), groesse: '1280,720' });
  try {
    const A = await tabOeffnen(chrome.port, `http://127.0.0.1:${port}/?auto&name=Anna&zeit=14:00&glaswarte=12`, { breite: 1280, hoehe: 720 });
    assert.ok(await A.warteBis('window.__z3d?.netz?.id && document.getElementById("start").hidden', 180000), 'Spiel läuft ' + JSON.stringify(A.fehler.slice(0, 3)));
    const vor = await A.ev(STAND);
    assert.deepEqual(vor.scheiben, ['glaseinfach'], JSON.stringify(vor));
    assert.ok(vor.einfach >= 1, JSON.stringify(vor));
    await new Promise(r => setTimeout(r, 500));
    const fertig = zeilen.find(z => / fertig /.test(z)); assert.match(fertig ?? '', / spaet=2\/2 /, 'Glas zählt nicht mit: ' + fertig);
    assert.ok(await A.warteBis(`${STAND}.scheiben.join() === 'fensterlicht8#spaet'`, 30000), 'volles Glas eingesetzt');
    await new Promise(r => setTimeout(r, 1500));
    const nach = await A.ev(STAND);
    assert.equal(nach.voll, 2, 'nur die vorbereiteten Varianten (Bildschirm, Zwischenbild): ' + JSON.stringify(nach));
  } finally { console.log = alt; chrome.beenden(); await server.gracefullyShutdown(false).catch(() => {}); }
});

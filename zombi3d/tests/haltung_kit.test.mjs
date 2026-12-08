// Waffenhaltung der Comic-Helden im echten Spiel (headless Chrome, ohne google-chrome übersprungen): Pistole/Gewehr/Schrot in Stehen, Gehen und Zielen – die Mündung liegt immer VOR der Hüfte
// (Weltposition in Blickrichtung der Figur). Regression 0.10.1: Im Stehen wanderte die IK-Korrektur jedes Bild weiter auf den Arm, bis die Pistole auf dem Rücken lag.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { chromeStarten, tabOeffnen } from '../../tools/cdp.mjs';
import { starte } from '../server/index.mjs';
import { SpielRaum } from '../server/raum.mjs';
import { freierPort, offenerPlatz } from './hilfe.mjs';

let chromeDa = true; try { execFileSync('google-chrome', ['--version'], { stdio: 'ignore' }); } catch { chromeDa = false; }
const sleep = ms => new Promise(r => setTimeout(r, ms));

test('Comic-Helden: Mündung liegt in Stehen, Gehen und Zielen vor der Hüfte', { skip: !chromeDa, timeout: 540000 }, async () => {
  const port = await freierPort(), cdp = await freierPort(), server = await starte({ port, leise: true, optionen: { zombies_grund: 0, zombies_je_spieler: 0, horde_je_spieler: 0 } });
  const chrome = await chromeStarten({ port: cdp });
  try {
    for (const held of ['matt', 'lis', 'sam', 'shaun']) {
      const A = await tabOeffnen(chrome.port, `http://127.0.0.1:${port}/index.html?auto=1&name=${held}&figur=${held}`);
      assert.ok(await A.warteBis('window.__bereit === true && !!window.__z3d.netz.id', 120000), held + ' startet ' + JSON.stringify(A.fehler.slice(0, 3)));
      const r = [...SpielRaum.alle].at(-1), la = r.lauf.get(await A.ev('__z3d.netz.id')), o = offenerPlatz(16);
      r.zombies.nachschubAn = false; r.zombies.liste.clear(); Object.assign(la, { schutzT: 9999, lp: 100, x: o.x, z: o.z, blick: Math.PI });
      await A.warteBis('__z3d.fps > 1', 60000);
      for (const w of ['pistole', 'gewehr', 'schrot']) {
        await A.ev(`(() => { const T = __z3d; T.wk.inv = { ...T.wk.inv, a: 1, p: [['${w}', 10], null] }; })()`); await sleep(800);
        for (const [name, tasten, zielen] of [['stehen', [], false], ['gehen', ['KeyW'], false], ['zielen', [], true]]) {
          await A.ev(`(() => { const s = __z3d.steuerung; s.yaw = 0; s.pitch = 0.22; s.zielen = ${zielen}; s.tasten.KeyW = ${tasten.includes('KeyW')}; })()`);
          await sleep(1300);   // genug Bilder, damit sich eine wandernde Korrektur zeigen würde
          const m = await A.ev(`(() => { const e = __z3d.eigene, w = e.waffenObjekt; e.gruppe.updateMatrixWorld(true); const V = w.position.constructor, b = e.gruppe.rotation.y,
            mu = w.userData.muendung.getWorldPosition(new V()), h = e.koerper.getObjectByName('Hips').getWorldPosition(new V()); return (mu.x - h.x) * Math.sin(b) + (mu.z - h.z) * Math.cos(b); })()`);
          assert.ok(m > 0.5, `${held}/${w}/${name}: Mündung ${m.toFixed(2)} m vor der Hüfte (erwartet > 0,5)`);
        }
        await A.ev('(() => { const s = __z3d.steuerung; s.zielen = false; s.tasten.KeyW = false; })()');
      }
      // Kopf nach Ego-Sicht und zurück wieder in voller Größe (seit E5 wird der Kopf nicht mehr verkleinert; die Prüfung bleibt als Absicherung)
      await A.ev('__z3d.steuerung.egoModus = true'); await sleep(700); await A.ev('__z3d.steuerung.egoModus = false'); await sleep(700);
      const kopf = await A.ev(`__z3d.eigene.koerper.getObjectByName('Head').scale.x`);
      assert.ok(Math.abs(kopf - 1) < 1e-6, `${held}: Kopf nach Ego-Wechsel Größe ${kopf} (erwartet 1)`);
      await A.schliessen();
    }
  } finally { chrome.beenden(); await server.gracefullyShutdown(false).catch(() => {}); }
});

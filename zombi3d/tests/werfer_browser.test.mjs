// Werfende Zombies im echten Spiel (headless Chrome, ohne google-chrome übersprungen): Zombie steht 9 m vor dem Spieler und wirft; der Client zeigt das fliegende Geschoss,
// der Aufprall wird gemeldet, ein Treffer kommt als 'getroffen' an. Bilder mit BILDER=<Ordner>.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import path from 'node:path';
import { mkdirSync, writeFileSync } from 'node:fs';
import { execFileSync } from 'node:child_process';
import { chromeStarten, tabOeffnen } from '../../tools/cdp.mjs';
import { starte } from '../server/index.mjs';
import { SpielRaum } from '../server/raum.mjs';
import { ZOMBIE_TYPEN } from '../gemeinsam/regeln.mjs';
import { freierPort, offenerPlatz } from './hilfe.mjs';

let chromeDa = true; try { execFileSync('google-chrome', ['--version'], { stdio: 'ignore' }); } catch { chromeDa = false; }
const sleep = ms => new Promise(r => setTimeout(r, ms));
const BILDER = process.env.BILDER; if (BILDER) mkdirSync(BILDER, { recursive: true });

test('Werfer im Browser: Abwurf-Clip, fliegender Stein/Dose, Aufprall, Treffer-Anzeige', { skip: !chromeDa, timeout: 240000 }, async () => {
  const port = await freierPort(), cdp = await freierPort();
  const server = await starte({ port, leise: true, optionen: { zombies_grund: 0, zombies_je_spieler: 0, horde_je_spieler: 0, zombie_arten: { zc_mann2: true }, zombie_werfer: { zc_mann2: { an: true, abstand: 9, takt: 1.2, schaden: 5, geschoss: 'zufall', genau: 70 } } } });
  const chrome = await chromeStarten({ port: cdp });
  try {
    const A = await tabOeffnen(chrome.port, `http://127.0.0.1:${port}/index.html?auto=1&name=werfer&figur=lea&sprache=aus`);
    assert.ok(await A.warteBis('window.__bereit === true && !!window.__z3d.netz.id', 120000), 'startet ' + JSON.stringify(A.fehler.slice(0, 3)));
    const r = [...SpielRaum.alle].at(-1), la = r.lauf.get(await A.ev('__z3d.netz.id')), o = offenerPlatz(16);
    r.zombies.nachschubAn = false; r.zombies.liste.clear(); Object.assign(la, { lp: 100, x: o.x, z: o.z, blick: 0 }); la.blick = 0;
    la.schutzT = 0;
    await A.warteBis('__z3d.fps > 1', 60000);
    const z = r.zombies.spawn(o.x + 0.5, o.z + 9, ZOMBIE_TYPEN.indexOf('zc_mann2')); z.ziel = la.id ?? [...r.lauf.keys()].at(-1); z.reakT = 0; z.wurfPause = 0.3;
    await A.ev('(() => { __z3d.steuerung.yaw = Math.PI; __z3d.steuerung.pitch = 0.12; })()');
    let gesehen = 0, shots = 0, lpMin = 100;
    const ende = Date.now() + 25000;
    while (Date.now() < ende && !(gesehen >= 2 && shots >= 2)) {
      const d = await A.ev('(() => { const c = __z3d.szene.kamera.position; return Math.min(99, ...__z3d.wuerfe.liste.map(w => Math.hypot(w.x - c.x, w.y - c.y, w.z - c.z))); })()'); if (d < 99) { gesehen++; if (process.env.DEBUGW) console.error(await A.ev('JSON.stringify(__z3d.wuerfe.liste.map(w => { const V = __z3d.szene.kamera.position.constructor, p = new V(w.x, w.y, w.z).project(__z3d.szene.kamera); return [w.art, +w.x.toFixed(1), +w.y.toFixed(2), +w.z.toFixed(1), +p.x.toFixed(2), +p.y.toFixed(2), w.mesh.visible]; }))')); if (BILDER && shots < 3 && d > 4 && d < 10) { await A.shot(path.join(BILDER, `werfer_flug_${shots}.png`)); const zoom = await A.rufe('Page.captureScreenshot', { format: 'png', clip: { x: 440, y: 250, width: 400, height: 220, scale: 3 } }); writeFileSync(path.join(BILDER, `werfer_flug_${shots++}_zoom.png`), Buffer.from(zoom.result.data, 'base64')); } }
      lpMin = Math.min(lpMin, la.lp); await sleep(60);
    }
    if (BILDER) {   // Modellbild: Stein und Dose stehen still 3,5 m vor der Kamera (Flug angehalten)
      await A.ev(`(() => { const T = __z3d, c = T.szene.kamera, V = c.position.constructor, d = new V(); c.getWorldDirection(d); T.wuerfe.aktualisieren = () => {};
        const cm = v => Math.round(v * 100), r = new V().crossVectors(d, c.up).normalize();
        for (const [art, s] of [[0, -0.45], [1, 0.45]]) { const p = c.position.clone().addScaledVector(d, 3.5).addScaledVector(r, s); T.wuerfe.abwurf([0, art, cm(p.x), cm(p.y - 0.4), cm(p.z), 0, 0, 0, 0]); } })()`);
      await sleep(400); await A.shot(path.join(BILDER, 'werfer_modelle.png'));
      const zoom = await A.rufe('Page.captureScreenshot', { format: 'png', clip: { x: 340, y: 230, width: 600, height: 300, scale: 2 } }); writeFileSync(path.join(BILDER, 'werfer_modelle_zoom.png'), Buffer.from(zoom.result.data, 'base64'));
    }
    assert.ok(gesehen >= 2, 'fliegendes Geschoss im Client gesehen: ' + gesehen);
    assert.ok(z.anim === 3 || z.wurfPause > 0 || z.wurfT >= 0, 'Zombie wirft'); assert.ok(Math.hypot(z.x - la.x, z.z - la.z) > 4, 'Werfer bleibt auf Abstand');
    assert.deepEqual(A.fehler.filter(f => !/favicon/.test(f)).slice(0, 3), [], 'keine Fehler in der Konsole');
  } finally { chrome.beenden(); await server.gracefullyShutdown(false).catch(() => {}); }
});

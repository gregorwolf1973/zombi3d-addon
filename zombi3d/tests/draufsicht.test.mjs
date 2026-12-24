// Zielen aus der Draufsicht (0.11.4): steiler Blick, weit herausgezoomt – der Schuss geht von der Brust auf den Punkt unter dem Fadenkreuz und trifft den Zombie dort.
// Vorher: Server nahm den Augenpunkt (Kamera > 4,5 m entfernt) mit der steil nach unten zeigenden Kamerarichtung → Schuss in den Boden.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { chromeStarten, tabOeffnen } from '../../tools/cdp.mjs';
import { starte } from '../server/index.mjs';
import { SpielRaum } from '../server/raum.mjs';
import { freierPort, offenerPlatz } from './hilfe.mjs';

let chromeDa = true; try { execFileSync('google-chrome', ['--version'], { stdio: 'ignore' }); } catch { chromeDa = false; }
const sleep = ms => new Promise(r => setTimeout(r, ms));

test('Draufsicht: Schuss trifft den Zombie unter dem Fadenkreuz; rechte Maustaste richtet den Blick waagerecht', { skip: !chromeDa, timeout: 240000 }, async () => {
  const port = await freierPort(), cdp = await freierPort(), server = await starte({ port, leise: true, optionen: { zombies_grund: 0, zombies_je_spieler: 0, horde_je_spieler: 0 } });
  const chrome = await chromeStarten({ port: cdp });
  try {
    const A = await tabOeffnen(chrome.port, `http://127.0.0.1:${port}/index.html?auto=1&name=susi&figur=susi`);
    assert.ok(await A.warteBis('window.__bereit === true && !!window.__z3d.netz.id', 120000));
    const r = [...SpielRaum.alle].at(-1), la = r.lauf.get(await A.ev('__z3d.netz.id')), o = offenerPlatz(20);
    r.zombies.nachschubAn = false; r.zombies.liste.clear(); Object.assign(la, { schutzT: 9999, lp: 100, x: o.x, z: o.z });
    await A.warteBis('__z3d.fps > 1', 60000);
    await A.ev(`(() => { const T = __z3d; T.wk.inv = { ...T.wk.inv, a: 1, p: [['pistole', 15], null] }; const s = T.steuerung; s.egoModus = false; /* 0.99.133: neue Spieler starten in der Ego-Sicht, die Draufsicht gibt es nur in der Schultersicht */ s.yaw = 0; s.pitch = 1.1; s.abstand = 25; })()`); await sleep(1500);
    assert.equal(await A.ev('__z3d.steuerung.draufsicht'), true, 'steiler Blick gilt als Draufsicht');
    const p = await A.ev(`(() => { const g = __z3d.eigene.gruppe.position, p = __z3d.wk.draufsichtZiel(g); return p && [p.x, p.z, Math.hypot(p.x - g.x, p.z - g.z)]; })()`);
    assert.ok(p && p[2] > 2 && p[2] < 25, 'Zielpunkt vor der Figur: ' + JSON.stringify(p));
    const z = r.zombies.spawn(p[0], p[1]), lp0 = z.lp; z.tempo = 0;
    await sleep(200); await A.ev('__z3d.steuerung.feuer = true'); await sleep(400); await A.ev('__z3d.steuerung.feuer = false'); await sleep(600);
    assert.ok(z.lp < lp0 || !r.zombies.liste.has(z.id) || z.tot, `Zombie unter dem Fadenkreuz getroffen (LP ${lp0} → ${z.lp})`);
    // rechte Maustaste: Blick waagerecht, beim Loslassen zurück
    const vor = await A.ev('__z3d.steuerung.pitch'); assert.ok(Math.abs(vor - 1.1) < 0.05, 'steiler Blick nach dem Schuss: ' + vor);   // der Rückstoß verschiebt den Blick ein wenig
    await A.ev('__z3d.steuerung.zielBeginn()'); assert.ok(await A.ev('__z3d.steuerung.pitch') < 0.3, 'Zielen: Blick waagerecht');
    await A.ev('__z3d.steuerung.zielEnde()'); assert.equal(await A.ev('__z3d.steuerung.pitch'), vor, 'Loslassen: alter Blick');
  } finally { chrome.beenden(); await server.gracefullyShutdown(false).catch(() => {}); }
});

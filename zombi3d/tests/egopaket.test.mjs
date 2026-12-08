// Animierte Ego-Waffen (client/egopaket.mjs, Probe 0.43): Liegt assets/egowaffen/pistole.glb im Asset-Ordner, zeigt die Ego-Ansicht mit der Pistole das Paket
// (Arme + Waffe mit eigenen Clips) statt der gerechneten Arme; die Mündung liegt unten in Bildmitte, beim Nachladen folgt der Clip der Spiel-Uhr, ein Schuss spielt
// den Feuer-Clip. Ohne Datei (oder mit ?ohnepaket) bleibt alles wie bisher. Ohne Chrome oder ohne Datei übersprungen.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { execFileSync } from 'node:child_process';
import { chromeStarten, tabOeffnen } from '../../tools/cdp.mjs';
import { starte } from '../server/index.mjs';
import { SpielRaum } from '../server/raum.mjs';
import { freierPort, offenerPlatz } from './hilfe.mjs';

let chromeDa = true; try { execFileSync('google-chrome', ['--version'], { stdio: 'ignore' }); } catch { chromeDa = false; }
const datei = path.join(process.env.ASSET_DIR || path.join(import.meta.dirname, '..', '..', 'assets'), 'egowaffen', 'pistole.glb');   // wie EGO_PAKETE.pistole.datei (client/egopaket.mjs braucht three aus der importmap, nicht in Node)
const sleep = ms => new Promise(r => setTimeout(r, ms));

test('Ego-Pakete: Pistole animiert, gerechnete Arme aus, Mündung unten mittig, Nachladen und Schuss spielen Clips', { skip: !chromeDa || !fs.existsSync(datei), timeout: 240000 }, async () => {
  const port = await freierPort(), cdp = await freierPort(), server = await starte({ port, leise: true, optionen: { zombies_grund: 0, zombies_je_spieler: 0, horde_je_spieler: 0 } });
  const chrome = await chromeStarten({ port: cdp });
  try {
    const A = await tabOeffnen(chrome.port, `http://127.0.0.1:${port}/index.html?auto=1&name=paket&figur=lea&sprache=aus`);
    assert.ok(await A.warteBis('window.__bereit === true && !!window.__z3d.netz.id', 120000), 'startet ' + JSON.stringify(A.fehler.slice(0, 3)));
    const r = [...SpielRaum.alle].at(-1), la = r.lauf.get(await A.ev('__z3d.netz.id')), o = offenerPlatz(16);
    r.zombies.nachschubAn = false; r.zombies.liste.clear(); Object.assign(la, { schutzT: 9999, lp: 100, x: o.x, z: o.z, blick: Math.PI });
    await A.warteBis('__z3d.fps > 1', 60000);
    await A.ev(`(() => { const T = __z3d; T.wk.inv = { ...T.wk.inv, a: 1, p: [['pistole', 10], null] }; T.steuerung.egoModus = true; T.steuerung.zielen = false; T.steuerung.pitch = 0.05; })()`);
    assert.ok(await A.warteBis(`__z3d.ego.paket?.art === 'pistole'`, 60000), 'Paket geladen');
    await sleep(800);
    const zustand = () => A.ev(`(() => { const e = __z3d.ego, p = e.paket, V = __z3d.szene.kamera.position.constructor, m = p.muendung.getWorldPosition(new V()).project(e.kamera);
      const lauf = Object.entries(p.akt).filter(([, a]) => a.isRunning() && a.getEffectiveWeight() > 0.01).map(([n]) => n);
      return { paket: p.halter.visible, rechnen: e.halter.visible, arme: e.armSzene?.visible ?? false, mx: m.x, my: m.y, lauf, reloadT: p.akt.Reload?.time ?? -1 }; })()`);
    let z = await zustand();
    assert.equal(z.paket, true, 'Paket sichtbar'); assert.equal(z.rechnen, false, 'gerechnete Waffe aus'); assert.equal(z.arme, false, 'gerechnete Arme aus');
    assert.ok(Math.abs(z.mx) < 0.3 && z.my < 0 && z.my > -0.95, `Mündung unten in Bildmitte (${z.mx.toFixed(2)}, ${z.my.toFixed(2)})`);
    assert.ok(z.lauf.includes('Idle') || z.lauf.includes('Equip'), 'Grundhaltung läuft: ' + z.lauf);
    // Schuss: Feuer-Clip
    await A.ev('__z3d.ego.feuer(0.11)'); await sleep(120); z = await zustand();
    assert.ok(z.lauf.includes('Fire') || z.lauf.includes('Aim_Fire'), 'Feuer-Clip: ' + z.lauf);
    // Nachladen: der Clip steht dort, wo die Spiel-Uhr ist
    await A.ev(`(() => { const e = __z3d.ego, alt = e.aktualisieren.bind(e); e.aktualisieren = (dt, z) => alt(dt, { ...z, laden: 0.5 }); })()`); await sleep(400); z = await zustand();
    const dauer = await A.ev('__z3d.ego.paket.akt.Reload.getClip().duration');
    assert.ok(Math.abs(z.reloadT - dauer / 2) < 0.05, `Nachlade-Clip auf halber Strecke (${z.reloadT.toFixed(2)} von ${dauer.toFixed(2)} s)`);
    assert.deepEqual(A.fehler.filter(f => !/favicon/.test(f)).slice(0, 3), [], 'keine Fehler in der Konsole');
  } finally { chrome.beenden(); await server.gracefullyShutdown(false).catch(() => {}); }
});

const faustDatei = path.join(import.meta.dirname, '..', 'client', 'modelle', 'ego', 'faust.glb');   // optional, nicht im öffentlichen Repo
test('Ego-Pakete: Fäuste und Messer (optionales Modell client/modelle/ego/faust.glb): Messer in der Hand, Schläge abwechselnd', { skip: !chromeDa || !fs.existsSync(faustDatei), timeout: 300000 }, async () => {
  const port = await freierPort(), cdp = await freierPort(), server = await starte({ port, leise: true, optionen: { zombies_grund: 0, zombies_je_spieler: 0, horde_je_spieler: 0 } });
  const chrome = await chromeStarten({ port: cdp });
  try {
    const A = await tabOeffnen(chrome.port, `http://127.0.0.1:${port}/index.html?auto=1&name=faust&figur=lea&sprache=aus`);
    assert.ok(await A.warteBis('window.__bereit === true && !!window.__z3d.netz.id', 180000), 'startet ' + JSON.stringify(A.fehler.slice(0, 3)));
    await A.warteBis('__z3d.fps > 1', 60000);
    const waffe = nk => A.ev(`(() => { const T = __z3d; T.wk.inv = { ...T.wk.inv, a: 0, nk: ${JSON.stringify(nk)} }; T.steuerung.egoModus = true; })()`);
    const clips = () => A.ev(`Object.entries(__z3d.ego.paket.akt).filter(([, a]) => a.isRunning() && a.getEffectiveWeight() > 0.01).map(([n]) => n)`);
    await waffe(null);
    assert.ok(await A.warteBis(`__z3d.ego.paket?.art === 'faust'`, 60000), 'Fäuste geladen');
    await sleep(1200);
    await A.ev('__z3d.ego.schlag(0.45)'); await sleep(100); assert.ok((await clips()).includes('Fire'), 'erster Schlag rechts');
    await sleep(900); await A.ev('__z3d.ego.schlag(0.45)'); await sleep(100); assert.ok((await clips()).includes('Fire2'), 'zweiter Schlag links');
    await waffe('messer');
    assert.ok(await A.warteBis(`__z3d.ego.paket?.art === 'messer' && !!__z3d.ego.paket.inhand`, 60000), 'Messer in der Hand');
    // die Zusatzdrehung des Unterarms darf sich nicht aufschaukeln
    const dreh = () => A.ev(`(() => { const p = __z3d.ego.paket, [k] = p.zusatz[0]; return k.quaternion.angleTo(p.vorher.get(k)); })()`);
    await sleep(500); const a = await dreh(); await sleep(1500); const b = await dreh();
    assert.ok(Math.abs(a - b) < 0.01 && a > 0.1, `Unterarm gedreht und stabil (${a.toFixed(2)} / ${b.toFixed(2)})`);
    assert.deepEqual(A.fehler.filter(f => !/favicon/.test(f)).slice(0, 3), [], 'keine Fehler in der Konsole');
  } finally { chrome.beenden(); await server.gracefullyShutdown(false).catch(() => {}); }
});

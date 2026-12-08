// 0.96.0 im echten Chrome: Bundeswehr-Stützpunkt (Übersicht), Panzerhaubitze beim Kulissenschuss, Kolonne auf der Fahrt in den Wald. Bilder mit BILDER=<Ordner>.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { mkdirSync } from 'node:fs';
import path from 'node:path';
import { chromeStarten, tabOeffnen } from '../../tools/cdp.mjs';
import { starte } from '../server/index.mjs';
import { SpielRaum } from '../server/raum.mjs';
import { freierPort } from './hilfe.mjs';

let chromeDa = true; try { execFileSync('google-chrome', ['--version'], { stdio: 'ignore' }); } catch { chromeDa = false; }
const sleep = ms => new Promise(r => setTimeout(r, ms));
const BILDER = process.env.BILDER; if (BILDER) mkdirSync(BILDER, { recursive: true });

test('0.96.0 Stützpunkt im Bild: Übersicht, Kulissenschuss, Kolonne', { skip: !chromeDa, timeout: 400000 }, async () => {
  const port = await freierPort(), server = await starte({ port, leise: true, optionen: { spielart: 'gefecht', zombies_grund: 0, zombies_je_spieler: 0, horde_je_spieler: 0, menschen: 0, bots: 0 } });
  const chrome = await chromeStarten({ port: await freierPort(), groesse: '1280,720' });
  try {
    const A = await tabOeffnen(chrome.port, `http://127.0.0.1:${port}/?auto&name=Probe&sprache=aus&zeit=12:00&wetter=aus`, { breite: 1280, hoehe: 720 });
    assert.ok(await A.warteBis('window.__z3d?.stuetz && !!__z3d.netz.id', 150000), 'Spiel läuft ' + JSON.stringify(A.fehler.slice(0, 3)));
    const id = await A.ev('__z3d.netz.id'), raum = [...SpielRaum.alle].find(r => r.lauf.has(id)), l = raum.lauf.get(id), S = raum.stuetzpunkt;
    raum.gegner.t = 1e9; Object.assign(raum.einst.truppen, { grund: 0, jeSpieler: 0, haeuser: 0, kolonne: 0, aufklaerung: 0, grossangriff: 0, einschlag: 0, stuetzpunkt: true }); l.suUnsterblich = true; l.schutzT = 999;
    S.aufbauen(); const mt = S.lage.mitte; l.x = mt.x; l.z = mt.z; l.queue.length = 0;
    const bild = async n => { if (BILDER) await A.shot(path.join(BILDER, n)); };
    const kamera = (x, hoch, z, lx, ly, lz) => A.ev(`(() => { const q = __z3d; q.kameraFrei = true; q.szene.kamera.position.set(${x}, q.gelaende.terrainAn(${x}, ${z}) + ${hoch}, ${z}); q.szene.kamera.lookAt(${lx}, q.gelaende.terrainAn(${lx}, ${lz}) + ${ly}, ${lz}); })()`);
    assert.ok(await A.warteBis('!!__z3d.stuetz.mesh && __z3d.stuetz.wachen.length >= 2', 20000), 'Lager beim Client');
    const pz = S.geschuetze.map(m => raum.fahr.liste[m.k]);
    for (const m of S.geschuetze) m.tw = 1e9;   // nur auf Kommando schießen
    assert.ok(await A.warteBis(`[${pz.map(f => f.k)}].every(k => __z3d.fahrK.dar.objekte.has(k))`, 30000), 'Haubitzen im Bild');
    // 1. Übersicht aus der Höhe, von Westen
    const alle = [...S.lager.zelte, S.lager.kueche, ...S.lager.tische, ...S.lager.kisten, ...S.lager.wachen, ...pz, raum.fahr.liste[S.skyranger.k]].filter(Boolean);
    const cx = alle.reduce((a, o) => a + o.x, 0) / alle.length, cz = alle.reduce((a, o) => a + o.z, 0) / alle.length;
    await kamera(cx - 6, 80, cz + 30, cx, 0, cz - 4); await sleep(5000); await bild('stuetz_uebersicht.png');
    assert.ok(await A.ev('__z3d.stuetz.mesh.visible && __z3d.stuetz.wachen.some(w => w.fig)'), 'Zelte und Wachen sichtbar');
    const lg = [...S.lager.zelte, S.lager.kueche, ...S.lager.tische, ...S.lager.kisten].filter(Boolean), lx = lg.reduce((a, o) => a + o.x, 0) / lg.length, lz = lg.reduce((a, o) => a + o.z, 0) / lg.length;
    await kamera(lx + 26, 14, lz + 20, lx, 1, lz); await sleep(3000); await bild('stuetz_lager.png');
    // 2. Kulissenschuss der ersten Haubitze: Kamera seitlich, kurz nach dem Knall
    const g = pz[0], gm = S.geschuetze[0], vor = S.schuesse ?? 0;
    await kamera(g.x - 17, 4.5, g.z - 17, g.x, 4, g.z); gm.tw = 0; await sleep(1500);
    const t0 = Date.now(); while ((S.schuesse ?? 0) === vor && Date.now() - t0 < 30000) await sleep(15);
    assert.ok((S.schuesse ?? 0) > vor, 'Schuss gefallen');
    await sleep(120); await bild('stuetz_schuss_0.png'); await sleep(700); await bild('stuetz_schuss_1.png');
    assert.ok(await A.warteBis('__z3d.stuetz.schuesse >= 1', 5000), 'Client hat den Schuss gezeigt');
    assert.ok(g.rohr > 0.8, 'Rohr gehoben: ' + g.rohr);
    // 3. Aufklärungsdrohne: Kolonne fährt in den Wald
    for (const m of S.geschuetze) m.tw = 1e9;
    const d = raum.aufklaerung.starten('n') || assert.fail('Drohne startet'); d.treffer = -1e6; d.mitte = { x: mt.x, z: mt.z }; d.x = mt.x + 60; d.z = mt.z; d.phase = 'anflug';
    assert.ok(await A.warteBis('true', 1000)); const t1 = Date.now(); while (S.phase === 'bereit' && Date.now() - t1 < 8000) await sleep(100);
    raum.aufklaerung.liste.length = 0; assert.notEqual(S.phase, 'bereit', 'Ausweichen beginnt');
    const t2 = Date.now(); while (S.phase !== 'fahrt' && Date.now() - t2 < 20000) await sleep(100); assert.equal(S.phase, 'fahrt');
    await sleep(14000);
    const f1 = pz[0], vorn = raum.fahr.liste[S.skyranger.k];
    assert.ok(Math.hypot(f1.x - S.geschuetze[0].slot.x, f1.z - S.geschuetze[0].slot.z) > 30, 'Haubitze unterwegs');
    const sw = f1.w; await kamera(f1.x - Math.sin(sw) * 20 + Math.cos(sw) * 14, 28, f1.z - Math.cos(sw) * 20 - Math.sin(sw) * 14, f1.x + Math.sin(sw) * 6, 1, f1.z + Math.cos(sw) * 6);
    await sleep(600); await bild('stuetz_fahrt.png'); void vorn;
    assert.deepEqual(A.fehler, []);
  } finally { chrome.beenden(); await server.gracefullyShutdown(false).catch(() => {}); }
});

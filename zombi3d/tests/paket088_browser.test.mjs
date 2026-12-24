// 0.88.0 im echten Chrome (ohne google-chrome übersprungen): Beobachtungsdrohne (Blick nach unten, Zoom, Markierkreis), Marken über Feinden,
// Raketensalve im Bogen, Knöpfe der drei Drohnenarten. Bilder mit BILDER=<Ordner>.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { mkdirSync } from 'node:fs';
import path from 'node:path';
import { chromeStarten, tabOeffnen } from '../../tools/cdp.mjs';
import { starte } from '../server/index.mjs';
import { SpielRaum } from '../server/raum.mjs';
import { freierPort, offenerPlatz } from './hilfe.mjs';

let chromeDa = true; try { execFileSync('google-chrome', ['--version'], { stdio: 'ignore' }); } catch { chromeDa = false; }
const sleep = ms => new Promise(r => setTimeout(r, ms));
const BILDER = process.env.BILDER; if (BILDER) mkdirSync(BILDER, { recursive: true });
const cm = v => Math.round(v * 100);

test('0.88.0 Beobachtungsdrohne, Marken, Raketensalve', { skip: !chromeDa, timeout: 300000 }, async () => {
  const port = await freierPort(), server = await starte({ port, leise: true, optionen: { spielart: 'gefecht', zombies_grund: 0, menschen: 0 } });
  const chrome = await chromeStarten({ port: await freierPort(), groesse: '1280,720' });
  try {
    const A = await tabOeffnen(chrome.port, `http://127.0.0.1:${port}/?auto&name=Probe&sprache=aus&zeit=14:00`, { breite: 1280, hoehe: 720 });
    assert.ok(await A.warteBis('!!window.__z3d?.netz?.id', 150000), 'Spiel läuft ' + JSON.stringify(A.fehler.slice(0, 3)));
    const id = await A.ev('__z3d.netz.id'), raum = [...SpielRaum.alle].find(r => r.lauf.has(id)), l = raum.lauf.get(id), g = raum.welt.gelaende;
    l.suUnsterblich = true; raum.einst.truppen.grund = 0; raum.einst.truppen.jeSpieler = 0; raum.einst.truppen.haeuser = 0; raum.einst.truppen.aufklaerung = 0; raum.einst.truppen.kolonne = 0; raum.gegner.t = 1e9;
    const bild = async n => { if (BILDER) await A.shot(path.join(BILDER, n)); };
    const o = offenerPlatz(22); l.x = o.x; l.z = o.z; l.ebene = 0; l.queue.length = 0; await sleep(1500);
    assert.equal(await A.ev(`[...document.querySelectorAll('#t-drohne, #t-abfang, #t-beob')].filter(b => b.offsetParent).length`), 3, 'drei Drohnenknöpfe');
    // Feindtrupp 60 m entfernt
    const t = { x: o.x + 60, z: o.z }; raum.gegner.trupp(raum.gegner.spieler('n'), 4, 0, false, false, 'n', t);
    const feinde = () => [...raum.zombies.liste.values()].filter(z => z.soldat && !z.tot && z.seite === 'n');
    for (const z of feinde()) z.t = 1e9;
    // Beobachtungsdrohne starten, über den Trupp setzen
    await A.ev(`__z3d.drohne.schalten('beob')`); assert.ok(await A.warteBis('__z3d.drohne.d?.art === "beob"', 5000), 'Beobachtungsdrohne fliegt');
    const f0 = feinde().sort((a, b) => Math.hypot(a.x - t.x, a.z - t.z) - Math.hypot(b.x - t.x, b.z - t.z))[0], y = g.terrainAn(f0.x, f0.z);
    await A.ev(`(() => { const d = __z3d.drohne.d; Object.assign(d, { x: ${f0.x - 60}, y: ${y + 170}, z: ${f0.z}, vx: 0, vy: 0, vz: 0 }); __z3d.drohne.oben = true; const s = __z3d.steuerung; s.yaw = -Math.PI / 2; s.pitch = 1.2; })()`);
    await sleep(1500);
    const n = raum.drohnen.markieren(id, [cm(f0.x), cm(f0.z), 2500]); assert.ok(n >= 2, 'markiert ' + n);
    assert.ok(await A.warteBis('document.querySelectorAll("#marken .marke").length >= 2', 5000), 'Rauten im Bild');
    await bild('1_beob_weit.png');
    await A.ev(`__z3d.drohne.fov = 12`); await sleep(1200); await bild('2_beob_zoom.png');
    assert.ok(await A.ev('Math.abs(__z3d.szene.kamera.fov - 12) < 0.1'), 'Zoom');
    await A.ev(`__z3d.drohne.schalten()`); await sleep(1200);
    assert.ok(await A.ev('__z3d.szene.kamera.fov > 30'), 'Bildwinkel zurück');
    // normale Sicht: Rauten über dem Trupp
    await A.ev(`(() => { const s = __z3d.steuerung; s.yaw = Math.atan2(-(${t.x - o.x}), -(${t.z - o.z})); s.pitch = 0.05; })()`); await sleep(1500);
    await bild('3_marken_boden.png');
    // Raketensalve im Bogen (Grad) und Flugabwehrrakete steil nach oben
    for (let i = 0; i < 6; i++) raum.broadcast('rk', [cm(o.x - 150 + i * 2), cm(g.terrainAn(o.x - 150, o.z) + 2.6), cm(o.z - 40), cm(o.x + 200), cm(g.terrainAn(o.x + 200, o.z + 60)), cm(o.z + 60), 3500 + i * 150, Math.round(350 * 0.22)]);
    raum.broadcast('rk', [cm(o.x - 30), cm(g.terrainAn(o.x - 30, o.z) + 4), cm(o.z + 30), cm(o.x - 10), cm(g.terrainAn(o.x, o.z) + 120), cm(o.z + 60), 900, 0]);
    await A.ev(`(() => { const q = __z3d; q.kameraFrei = true; q.szene.kamera.position.set(${o.x}, ${g.terrainAn(o.x, o.z) + 3}, ${o.z + 70}); q.szene.kamera.lookAt(${o.x}, ${g.terrainAn(o.x, o.z) + 50}, ${o.z}); })()`);
    await sleep(1500); await bild('4_raketen.png');
    assert.ok(await A.ev('__z3d.raketen.gezaehlt') >= 7, 'Raketen im Bild');
    // ausgebranntes Haus ohne Dach von oben: Boden und Innenwände statt Himmel
    const e = await A.ev(`(() => { const L = (__z3d.kriegsschaden.dachHaeuser ?? []).filter(e => e.dach > 0.85); const e = L[Math.floor(L.length / 2)]; if (!e) return null; let x = 0, z = 0; for (const p of e.ring) { x += p[0]; z += p[1]; } return { x: x / e.ring.length, z: z / e.ring.length, n: L.length, h: __z3d.kriegsschaden.huellen }; })()`);
    assert.ok(e && e.h > 0, 'Innenhülle gebaut: ' + JSON.stringify(e));
    l.x = e.x + 150; l.z = e.z; await sleep(1500);
    const ye = g.terrainAn(e.x, e.z);
    for (let i = 0; i < 4; i++) { await A.ev(`(() => { const q = __z3d; q.kameraFrei = true; q.szene.kamera.position.set(${e.x - 18}, ${ye + 26}, ${e.z + 14}); q.szene.kamera.lookAt(${e.x}, ${ye}, ${e.z}); })()`); await sleep(700); }
    await bild('5_haus_ohne_dach.png');
    assert.deepEqual(A.fehler.filter(f => !/favicon|ERR_|Failed to load resource/.test(f)), []);
  } finally { chrome.beenden(); await server.gracefullyShutdown(false).catch(() => {}); }
});

// 0.75.0 Büsche und Hinlegen im echten Chrome (ohne google-chrome übersprungen): Bilder mit BILDER=<Ordner>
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

test('Büsche und Hinlegen im Bild', { skip: !chromeDa, timeout: 300000 }, async () => {
  const port = await freierPort(), server = await starte({ port, leise: true, optionen: { spielart: 'gefecht', zombies_grund: 0, menschen: 0 } });
  const chrome = await chromeStarten({ port: await freierPort(), groesse: '1280,720' });
  try {
    const A = await tabOeffnen(chrome.port, `http://127.0.0.1:${port}/?auto&name=Probe&sprache=aus&zeit=13:00`, { breite: 1280, hoehe: 720 });
    assert.ok(await A.warteBis('window.__z3d && !!__z3d.netz.id', 150000), 'Spiel läuft ' + JSON.stringify(A.fehler.slice(0, 3)));
    const id = await A.ev('__z3d.netz.id'), raum = [...SpielRaum.alle].find(r => r.lauf.has(id)), l = raum.lauf.get(id);
    l.schutzT = 9999; raum.einst.truppen.grund = 0; raum.einst.truppen.jeSpieler = 0; raum.einst.truppen.haeuser = 0;
    const bild = async n => { if (BILDER) await A.shot(path.join(BILDER, n)); };
    // ein Busch nahe beim Spieler, frei zugänglich
    const b = raum.welt.kollision.buesche.map(q => ({ ...q, d: Math.hypot(q.x - l.x, q.z - l.z) })).filter(q => q.d > 20 && !raum.welt.kollision.blockiert(q.x + 4, q.z + 4, 0.5)).sort((a, c) => a.d - c.d)[0];
    assert.ok(b, 'Busch gefunden');
    l.x = b.x + 4; l.z = b.z + 4; l.queue.length = 0; await sleep(3000);
    for (let i = 0; i < 2; i++) { await A.ev(`(() => { const q = __z3d; q.kameraFrei = true; const y = q.gelaende.terrainAn(${b.x}, ${b.z}); q.szene.kamera.position.set(${b.x} + 3.2, y + 1.6, ${b.z} + 2.4); q.szene.kamera.lookAt(${b.x}, y + 0.5, ${b.z}); })()`); await sleep(1500); }
    await bild('1_busch.png');
    // 0.76.2 ganz nah am Busch: einzelne halb durchsichtige Blätter, man sieht hindurch (Abstand vom Laubrand 0,3 m und 1,5 m)
    for (const [n, rand] of [['4_busch_nah.png', 0.3], ['5_busch_mittel.png', 1.5]]) {
      const a = (b.r ?? 1) + rand;
      for (let i = 0; i < 2; i++) { await A.ev(`(() => { const q = __z3d; q.kameraFrei = true; const y = q.gelaende.terrainAn(${b.x}, ${b.z}); q.szene.kamera.position.set(${b.x} + ${a * 0.8}, y + 1.3, ${b.z} + ${a * 0.6}); q.szene.kamera.lookAt(${b.x} - 8, y + 1.0, ${b.z} - 6); })()`); await sleep(1500); }
      await bild(n);
    }
    // hinlegen (Taste Y = KeyZ) und kriechen: der Server sieht die Haltung
    await A.ev('__z3d.kameraFrei = false; __z3d.steuerung.liegt = true');
    await sleep(1500);
    assert.equal(l.hingelegt, true, 'Server: hingelegt');
    assert.equal(l.anim, 'liegen');
    await A.ev(`__z3d.steuerung.yaw = ${Math.PI / 4}; __z3d.steuerung.abstand = 3.5`); await sleep(1500);
    await bild('2_liegt.png');
    await A.ev(`__z3d.steuerung.egoModus = true`); await sleep(1200); await bild('3_ego_liegend.png');
    await A.ev('__z3d.steuerung.egoModus = false; __z3d.steuerung.liegt = false'); await sleep(1200);
    assert.equal(l.hingelegt, false, 'Server: aufgestanden');
    assert.deepEqual(A.fehler, []);
  } finally { chrome.beenden(); await server.gracefullyShutdown(false).catch(() => {}); }
});

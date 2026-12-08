// 0.79.0 Nebelwand im echten Chrome (ohne google-chrome übersprungen): ein Soldat wirft eine Rauchgranate, die Wolke steht zwischen Spieler und Trupp. Bilder mit BILDER=<Ordner>.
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

test('Nebelwand der Rauchgranate', { skip: !chromeDa, timeout: 300000 }, async () => {
  const port = await freierPort(), server = await starte({ port, leise: true, optionen: { spielart: 'gefecht', zombies_grund: 0, menschen: 0 } });
  const chrome = await chromeStarten({ port: await freierPort(), groesse: '1280,720' });
  try {
    const A = await tabOeffnen(chrome.port, `http://127.0.0.1:${port}/?auto&name=Probe&sprache=aus&zeit=13:00`, { breite: 1280, hoehe: 720 });
    assert.ok(await A.warteBis('!!window.__z3d?.netz?.id', 150000), 'Spiel läuft ' + JSON.stringify(A.fehler.slice(0, 3)));
    const id = await A.ev('__z3d.netz.id'), raum = [...SpielRaum.alle].find(r => r.lauf.has(id)), l = raum.lauf.get(id), k = raum.welt.kollision;
    l.suUnsterblich = true; raum.einst.truppen.grund = 0; raum.einst.truppen.jeSpieler = 0; raum.einst.truppen.haeuser = 0;
    const o = offenerPlatz(18); l.x = o.x; l.z = o.z; l.queue.length = 0; await sleep(4000);
    // freie Sicht 30 m nach vorn
    let w = 0; for (let i = 0; i < 16; i++) { const v = i * Math.PI / 8; if (k.sichtfrei(l.x, l.z, l.x + Math.sin(v) * 32, l.z + Math.cos(v) * 32, 0)) { w = v; break; } }
    await sleep(2000);
    assert.ok(raum.gegner.trupp(raum.gegner.spieler(), 3, 30, true) >= 2, 'Trupp');
    const t = raum.gegner.soldaten();
    t.forEach((z, i) => { z.x = l.x + Math.sin(w) * 28 + Math.cos(w) * (i - 1) * 2; z.z = l.z + Math.cos(w) * 28 - Math.sin(w) * (i - 1) * 2; z.ebene = 0; z.blick = w + Math.PI; z.trupp.seit = 1e9; });
    const ort = { x: l.x + Math.sin(w) * 16, z: l.z + Math.cos(w) * 16, e: 0 };
    assert.ok(raum.granaten.feindWurf(t[0], ort, 'rauch'), 'Wurf');
    const bild = async n => { if (BILDER) await A.shot(path.join(BILDER, n)); };
    const kamera = async () => A.ev(`(() => { const q = __z3d; q.kameraFrei = true; const y = q.gelaende.terrainAn(${l.x}, ${l.z}); q.szene.kamera.position.set(${l.x - Math.sin(w) * 2}, y + 1.8, ${l.z - Math.cos(w) * 2}); q.szene.kamera.lookAt(${l.x + Math.sin(w) * 28}, y + 1.2, ${l.z + Math.cos(w) * 28}); })()`);
    await kamera(); await sleep(1000); await bild('1_wurf.png');
    assert.ok(await A.warteBis('__z3d.fahrK?.rauch?.nebelListe?.length > 0', 15000), 'Nebel im Bild');
    for (let i = 0; i < 5; i++) { await kamera(); await sleep(1500); }
    await bild('2_nebelwand.png');
    assert.ok(raum.nebelSperrt(l.x, l.z, l.x + Math.sin(w) * 28, l.z + Math.cos(w) * 28), 'Server: Sicht gesperrt');
    // von der Seite
    await A.ev(`(() => { const q = __z3d; const y = q.gelaende.terrainAn(${ort.x}, ${ort.z}); q.szene.kamera.position.set(${ort.x + Math.cos(w) * 24}, y + 5, ${ort.z - Math.sin(w) * 24}); q.szene.kamera.lookAt(${ort.x}, y + 1.5, ${ort.z}); })()`); await sleep(1500); await bild('3_seite.png');
    assert.deepEqual(A.fehler, []);
  } finally { chrome.beenden(); await server.gracefullyShutdown(false).catch(() => {}); }
});

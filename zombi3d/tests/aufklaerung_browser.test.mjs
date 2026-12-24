// 0.80.0 Aufklärungsdrohne im echten Chrome (ohne google-chrome übersprungen): kreist über dem Spieler, Modell nah und von unten, Absturz. Bilder mit BILDER=<Ordner>.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { mkdirSync } from 'node:fs';
import path from 'node:path';
import { chromeStarten, tabOeffnen } from '../../tools/cdp.mjs';
import { starte } from '../server/index.mjs';
import { SpielRaum } from '../server/raum.mjs';
import { AUFKL } from '../server/aufklaerung.mjs';
import { freierPort, offenerPlatz } from './hilfe.mjs';

let chromeDa = true; try { execFileSync('google-chrome', ['--version'], { stdio: 'ignore' }); } catch { chromeDa = false; }
const sleep = ms => new Promise(r => setTimeout(r, ms));
const BILDER = process.env.BILDER; if (BILDER) mkdirSync(BILDER, { recursive: true });

test('Aufklärungsdrohne im Bild', { skip: !chromeDa, timeout: 300000 }, async () => {
  const port = await freierPort(), server = await starte({ port, leise: true, optionen: { spielart: 'gefecht', zombies_grund: 0, menschen: 0 } });
  const chrome = await chromeStarten({ port: await freierPort(), groesse: '1280,720' });
  try {
    const A = await tabOeffnen(chrome.port, `http://127.0.0.1:${port}/?auto&name=Probe&sprache=aus&zeit=13:00`, { breite: 1280, hoehe: 720 });
    assert.ok(await A.warteBis('!!window.__z3d?.netz?.id', 150000), 'Spiel läuft ' + JSON.stringify(A.fehler.slice(0, 3)));
    const id = await A.ev('__z3d.netz.id'), raum = [...SpielRaum.alle].find(r => r.lauf.has(id)), l = raum.lauf.get(id);
    l.suUnsterblich = true; raum.einst.truppen.grund = 0; raum.einst.truppen.jeSpieler = 0; raum.einst.truppen.haeuser = 0;
    const o = offenerPlatz(18); l.x = o.x; l.z = o.z; l.queue.length = 0; await sleep(3000);
    const d = raum.aufklaerung.starten('n'); assert.ok(d);
    assert.ok(await A.warteBis('__z3d.aufklaerung.liste.size === 1', 10000), 'Drohne beim Client');
    for (let i = 0; i < 60 && d.phase !== 'kreisen'; i++) { d.treffer = 0; await sleep(500); }   // seit 0.99.377 (4 Treffer) holen Kameraden sie sonst schon im Anflug herunter
    assert.equal(d.phase, 'kreisen');
    const bild = async n => { if (BILDER) await A.shot(path.join(BILDER, n)); };
    // vom Boden aus nach oben
    await A.ev(`(() => { const q = __z3d, p = [...q.aufklaerung.liste.values()][0].p; q.kameraFrei = true; const y = q.gelaende.terrainAn(${l.x}, ${l.z}); q.szene.kamera.position.set(${l.x}, y + 1.7, ${l.z}); q.szene.kamera.lookAt(p.x, p.y, p.z); })()`); await sleep(300); await bild('1_vom_boden.png');
    // nah dran (Kamera fliegt mit)
    for (let i = 0; i < 8; i++) { await A.ev(`(() => { const q = __z3d, e = [...q.aufklaerung.liste.values()][0], p = e.p; q.kameraFrei = true; q.szene.kamera.position.set(p.x + Math.cos(e.kurs) * 4, p.y + 1.6, p.z - Math.sin(e.kurs) * 4); q.szene.kamera.lookAt(p.x, p.y, p.z); })()`); await sleep(60); }
    await bild('2_nah.png');
    // Abschuss: stürzt mit Rauchfahne
    d.treffer = AUFKL.treffer - 1;   // 0.99.377: fällt nach AUFKL.treffer (4) statt 7 – der nächste Treffer ist der letzte
    raum.aufklaerung.beschuss(l, [d.x, d.y - 5, d.z], [0, 1, 0], 100); assert.ok(d.faellt > 0);
    await sleep(1500);
    await A.ev(`(() => { const q = __z3d, e = [...q.aufklaerung.liste.values()][0]; if (!e) return; const p = e.p; q.szene.kamera.position.set(p.x + 14, p.y + 3, p.z + 14); q.szene.kamera.lookAt(p.x, p.y - 3, p.z); })()`); await sleep(200);
    await bild('3_absturz.png');
    assert.ok(await A.warteBis('__z3d.aufklaerung.liste.size === 0', 20000), 'abgestürzt und weg');
    assert.deepEqual(A.fehler, []);
  } finally { chrome.beenden(); await server.gracefullyShutdown(false).catch(() => {}); }
});

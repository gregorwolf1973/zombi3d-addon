// 0.84.1 Bildprobe im echten Chrome (ohne google-chrome übersprungen): Mündungsfeuer bei Nacht erhellt die Hauswand. Bilder mit BILDER=<Ordner>.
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

test('0.84.1 Mündungslicht bei Nacht auf der Hauswand', { skip: !chromeDa, timeout: 300000 }, async () => {
  const port = await freierPort(), server = await starte({ port, leise: true, optionen: { spielart: 'gefecht', zombies_grund: 0, menschen: 0 } });
  const chrome = await chromeStarten({ port: await freierPort(), groesse: '1280,720' });
  try {
    const A = await tabOeffnen(chrome.port, `http://127.0.0.1:${port}/?auto&name=Probe&sprache=aus&zeit=23:30`, { breite: 1280, hoehe: 720 });
    assert.ok(await A.warteBis('!!window.__z3d?.netz?.id', 150000), 'Spiel läuft ' + JSON.stringify(A.fehler.slice(0, 3)));
    const id = await A.ev('__z3d.netz.id'), raum = [...SpielRaum.alle].find(r => r.lauf.has(id)), l = raum.lauf.get(id);
    l.suUnsterblich = true; raum.einst.truppen.grund = 0; raum.einst.truppen.jeSpieler = 0; raum.einst.truppen.haeuser = 0; raum.gegner.t = 1e9;
    const o0 = offenerPlatz(18);
    l.x = o0.x; l.z = o0.z; l.ebene = 0; l.queue.length = 0; await sleep(5000);
    const f = await A.ev(`(() => { const h = __z3d.scheiben.haus, x = ${o0.x}, z = ${o0.z}; let b = -1, d = 1e9; h.fenster.forEach((w, i) => { const e = Math.hypot(w.x - x, w.z - z); if (e < d && !w.klein && w.y - __z3d.gelaende.terrainAn(w.x, w.z) < 3) { d = e; b = i; } }); return { ...h.fenster[b] }; })()`);
    const nx = Math.sin(f.yaw), nz = Math.cos(f.yaw); l.x = f.x + nx * 8; l.z = f.z + nz * 8; await sleep(4000);
    assert.ok(await A.ev('__z3d.sfx.nacht()') > 0.5, 'Nacht: ' + await A.ev('__z3d.szene.dunkel'));
    const kam = () => A.ev(`(() => { const q = __z3d; q.kameraFrei = true; q.szene.kamera.position.set(${f.x + nx * 9 + nz * 3}, ${f.y + 0.3}, ${f.z + nz * 9 - nx * 3}); q.szene.kamera.lookAt(${f.x}, ${f.y - 0.5}, ${f.z}); })()`);
    const hell = () => A.ev(`(() => { const c = __z3d.szene.renderer.domElement, g = document.createElement('canvas'); g.width = 64; g.height = 36; const x = g.getContext('2d'); x.drawImage(c, 0, 0, 64, 36); const d = x.getImageData(0, 0, 64, 36).data; let s = 0; for (let i = 0; i < d.length; i += 4) s += d[i] + d[i + 1] + d[i + 2]; return s / (d.length / 4) / 3; })()`);
    for (let i = 0; i < 3; i++) { await kam(); await sleep(500); }
    const dunkel = await hell(); if (BILDER) await A.shot(path.join(BILDER, '1_nacht_ohne.png'));
    // Schuss 3 m vor der Wand, das Licht für die Aufnahme festhalten
    await A.ev(`(() => { const s = __z3d.sfx, p = new (s.licht.position.constructor)(${f.x + nx * 3}, ${f.y - 0.4}, ${f.z + nz * 3}); s.muendungsblitz(p, 0.55, 8); for (const e of s.lichter) if (e.t > 0) { e.dauer = e.t = 30; } for (const b of s.blitze) if (b.m.visible) b.t = 30; })()`);
    await kam(); await sleep(400); await kam(); await sleep(100);
    const mit = await hell(); if (BILDER) await A.shot(path.join(BILDER, '2_nacht_muendungslicht.png'));
    console.log(`   Helligkeit ohne ${dunkel.toFixed(1)}, mit Mündungslicht ${mit.toFixed(1)}, Weite ${await A.ev('__z3d.sfx.lichter.map(e => e.l.distance.toFixed(0)).join(",")')}`);
    assert.ok(mit > dunkel * 1.15 + 2, `heller: ${dunkel.toFixed(1)} → ${mit.toFixed(1)}`);
    assert.deepEqual(A.fehler, []);
  } finally { chrome.beenden(); await server.gracefullyShutdown(false).catch(() => {}); }
});

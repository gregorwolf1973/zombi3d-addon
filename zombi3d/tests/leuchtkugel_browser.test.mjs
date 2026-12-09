// Vorfeldbeleuchtung im echten Chrome (ohne google-chrome übersprungen): eine Leuchtkugel über dem Spieler hellt die Nacht auf und erlischt wieder. Bilder mit BILDER=<Ordner>.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { mkdirSync } from 'node:fs';
import path from 'node:path';
import { chromeStarten, tabOeffnen } from '../../tools/cdp.mjs';
import { starte } from '../server/index.mjs';
import { SpielRaum } from '../server/raum.mjs';
import { LEUCHT } from '../server/leuchtkugel.mjs';
import { freierPort } from './hilfe.mjs';

let chromeDa = true; try { execFileSync('google-chrome', ['--version'], { stdio: 'ignore' }); } catch { chromeDa = false; }
const sleep = ms => new Promise(r => setTimeout(r, ms));
const BILDER = process.env.BILDER; if (BILDER) mkdirSync(BILDER, { recursive: true });

test('Leuchtkugel: steigt auf, Nacht wird hell, danach wieder dunkel', { skip: !chromeDa, timeout: 300000 }, async () => {
  const port = await freierPort(), server = await starte({ port, leise: true, optionen: { spielart: 'gefecht', zombies_grund: 0, menschen: 0, zeit_start: 23.5, zeit_anhalten: true } });
  const chrome = await chromeStarten({ port: await freierPort(), groesse: '1280,720' });
  try {
    const A = await tabOeffnen(chrome.port, `http://127.0.0.1:${port}/?name=Nacht&sprache=aus&auto=1`, { breite: 1280, hoehe: 720 });
    assert.ok(await A.warteBis('!!window.__z3d?.netz?.id && !!window.__bereit', 150000), 'Spiel läuft ' + JSON.stringify(A.fehler.slice(0, 3)));
    const id = await A.ev('__z3d.netz.id'), raum = [...SpielRaum.alle].find(r => r.lauf.has(id)), l = raum.lauf.get(id); l.suUnsterblich = true;
    assert.ok(raum.zeit.dunkel() >= LEUCHT.nachtAb, 'es ist Nacht ' + raum.zeit.dunkel());
    const sicht = () => A.ev(`(() => { const q = __z3d; q.kameraFrei = true; const y = q.gelaende.terrainAn(${l.x}, ${l.z}); q.szene.kamera.position.set(${l.x} + 30, y + 16, ${l.z} + 30); q.szene.kamera.lookAt(${l.x} + 90, y + 14, ${l.z} + 75); })()`);
    for (let i = 0; i < 3; i++) { await sicht(); await sleep(800); } if (BILDER) await A.shot(path.join(BILDER, '1_nacht.png'));
    const w = l.blick ?? 0, k = raum.leucht.anfordern({ c: { x: l.x - Math.sin(w) * 20, z: l.z - Math.cos(w) * 20 } }, { x: l.x + 80, z: l.z + 70 }); assert.ok(k, 'Kugel verschossen');
    assert.ok(await A.warteBis('__z3d.leuchtKugeln.liste.length === 1', 5000), 'Kugel beim Client');
    assert.ok(await A.warteBis('__z3d.leuchtKugeln.hell > 0.9', (LEUCHT.steig + 3) * 1000), 'Nacht aufgehellt ' + await A.ev('__z3d.leuchtKugeln.hell'));
    await sicht(); await sleep(1500); await sicht(); if (BILDER) await A.shot(path.join(BILDER, '2_leuchtkugel.png'));
    assert.ok(await A.warteBis('__z3d.leuchtKugeln.liste.length === 0 && __z3d.leuchtKugeln.hell === 0', (LEUCHT.dauer + 6) * 1000), 'erloschen, wieder dunkel');
    assert.deepEqual(A.fehler, [], 'keine Fehler in der Konsole');
  } finally { chrome.beenden(); await server.gracefullyShutdown(false).catch(() => {}); }
});

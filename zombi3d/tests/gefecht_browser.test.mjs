// 0.69.0 Einschläge im echten Chrome (ohne google-chrome übersprungen): Trümmer, Krater, Rauchsäule, Aufräumen beim Neustart, Testknöpfe. Bilder mit BILDER=<Ordner>.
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

test('Einschläge im Browser: Hauswand und Straße', { skip: !chromeDa, timeout: 240000 }, async () => {
  const port = await freierPort(), server = await starte({ port, leise: true, optionen: { spielart: 'gefecht', zombies_grund: 0, menschen: 10 } });
  const chrome = await chromeStarten({ port: await freierPort(), groesse: '1280,720' });
  try {
    const A = await tabOeffnen(chrome.port, `http://127.0.0.1:${port}/?auto&name=Probe&sprache=aus&zeit=13:00`, { breite: 1280, hoehe: 720 });
    assert.ok(await A.warteBis('window.__z3d?.truemmer && !!__z3d.netz.id', 150000), 'Spiel läuft ' + JSON.stringify(A.fehler.slice(0, 3)));
    const id = await A.ev('__z3d.netz.id'), raum = [...SpielRaum.alle].find(r => r.lauf.has(id)), l = raum.lauf.get(id), welt = raum.welt, innen = welt.innen;
    // ein Haus mit freiem Blick davor suchen (nahe am Start)
    let ort = null;
    for (let r = 6; r < 200 && !ort; r += 3) for (let i = 0; i < 24 && !ort; i++) {
      const w = i / 24 * Math.PI * 2, x = l.x + Math.sin(w) * r, z = l.z + Math.cos(w) * r;
      if (welt.kollision.blockiert(x, z, 3)) continue;
      for (let j = 0; j < 16 && !ort; j++) { const b = j / 16 * Math.PI * 2, hx = x + Math.sin(b) * 17, hz = z + Math.cos(b) * 17;
        if (innen.hausAn(hx, hz) >= 0 && innen.hausAn(x + Math.sin(b) * 13, z + Math.cos(b) * 13) < 0 && welt.kollision.sichtfrei(x, z, x + Math.sin(b) * 12, z + Math.cos(b) * 12)) ort = { x, z, b }; }
    }
    assert.ok(ort, 'Haus gefunden');
    l.x = ort.x; l.z = ort.z; l.blick = ort.b; l.queue.length = 0; l.schutzT = 999;
    await sleep(2500);
    const p = raum.einschlaege.zielPunkt({ ...l, blick: ort.b }, 2), s = [Math.sin(ort.b), Math.cos(ort.b)], y = welt.gelaende.terrainAn(ort.x, ort.z);
    const kamera = (zur, hoch, seite) => A.ev(`(() => { const z = __z3d; z.kameraFrei = true; z.szene.kamera.position.set(${p[0] - s[0] * zur + s[1] * seite}, ${y + hoch}, ${p[2] - s[1] * zur - s[0] * seite}); z.szene.kamera.lookAt(${p[0]}, ${y + 1.5}, ${p[2]}); })()`);
    await kamera(13, 4.5, 4); await sleep(1500);
    const bild = async n => { if (BILDER) await A.shot(path.join(BILDER, n)); };
    await bild('1_vorher.png');
    raum.einschlaege.ausloesen(p[0], p[1], p[2], 2);
    await sleep(250); await bild('2_einschlag.png');
    assert.ok(await A.ev('__z3d.truemmer.pool.zahl()') > 100, 'Trümmer fliegen');
    await sleep(900); await bild('3_trümmer.png');
    await sleep(6000); await bild('4_danach.png');
    assert.equal(await A.ev('__z3d.truemmer.zaehler'), 1);
    // schwere Bombe auf freiem Platz
    const o = offenerPlatz(14), q = [o.x, welt.gelaende.terrainAn(o.x, o.z) + 0.2, o.z]; l.x = o.x; l.z = o.z - 13; l.blick = 0; l.queue.length = 0;
    const frei = (zur, hoch, seite) => A.ev(`(() => { const z = __z3d; z.szene.kamera.position.set(${q[0] + seite}, ${q[1] + hoch}, ${q[2] - zur}); z.szene.kamera.lookAt(${q[0]}, ${q[1] + 1.2}, ${q[2]}); })()`);
    await frei(22, 7, 5); await sleep(4000); await frei(22, 7, 5); raum.einschlaege.ausloesen(q[0], q[1], q[2], 3);
    await sleep(350); await bild('5_bombe.png'); await sleep(1500); await bild('6_bombe_wolke.png'); await sleep(10000); await bild('7_rauchsaeule.png');
    await sleep(25000); await frei(8, 6, 2); await sleep(500); await bild('8_krater.png');
    assert.ok(await A.ev('__z3d.truemmer.krater.length') >= 1, 'Krater'); // 0.97.0 keine hohe Rauchsäule mehr am Krater (nur bei Brand)
    raum.einschlaege.neuStart(); assert.ok(await A.warteBis('__z3d.truemmer.pool.zahl() === 0 && __z3d.truemmer.krater.length === 0', 5000), 'aufgeräumt');
    assert.equal(await A.ev(`(async () => { const { REITER } = await import('./sumenue.mjs'); return REITER.flatMap(r => r[2] ?? []).flatMap(g => g[1]).filter(k => String(k[0]).startsWith('einschlag:')).length; })()`), 3);
    assert.deepEqual(A.fehler, []);
  } finally { chrome.beenden(); await server.gracefullyShutdown(false).catch(() => {}); }
});

// 0.85.0 Panzerwracks im echten Chrome (ohne google-chrome übersprungen): Explosion aus Flipbooks, der Turm fliegt und landet daneben, die Wanne brennt
// mit Rauchsäule, ein Leopard fährt über die Wanne; ferne Rauchsäulen am Himmel. Bilder mit BILDER=<Ordner>.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { mkdirSync } from 'node:fs';
import path from 'node:path';
import { chromeStarten, tabOeffnen } from '../../tools/cdp.mjs';
import { starte } from '../server/index.mjs';
import { SpielRaum } from '../server/raum.mjs';
import { fahrzeugFrei, weicheUnter } from '../gemeinsam/fahren.mjs';
import { freierPort, offenerPlatz } from './hilfe.mjs';

let chromeDa = true; try { execFileSync('google-chrome', ['--version'], { stdio: 'ignore' }); } catch { chromeDa = false; }
const sleep = ms => new Promise(r => setTimeout(r, ms));
const BILDER = process.env.BILDER; if (BILDER) mkdirSync(BILDER, { recursive: true });

test('0.85.0 Panzerwrack: Explosion, Turmwurf, Brand, Säule, überfahrbar', { skip: !chromeDa, timeout: 400000 }, async () => {
  const port = await freierPort(), server = await starte({ port, leise: true, optionen: { spielart: 'gefecht', zombies_grund: 0, menschen: 0 } });
  const chrome = await chromeStarten({ port: await freierPort(), groesse: '1280,720' });
  try {
    const A = await tabOeffnen(chrome.port, `http://127.0.0.1:${port}/?auto&name=Probe&sprache=aus&zeit=14:00`, { breite: 1280, hoehe: 720 });
    assert.ok(await A.warteBis('!!window.__z3d?.netz?.id', 150000), 'Spiel läuft ' + JSON.stringify(A.fehler.slice(0, 3)));
    const id = await A.ev('__z3d.netz.id'), raum = [...SpielRaum.alle].find(r => r.lauf.has(id)), l = raum.lauf.get(id);
    l.suUnsterblich = true; raum.einst.truppen.grund = 0; raum.einst.truppen.jeSpieler = 0; raum.einst.truppen.haeuser = 0; raum.gegner.t = 1e9;
    const bild = async n => { if (BILDER) await A.shot(path.join(BILDER, n)); };
    const blick = (px, py, pz, zx, zy, zz) => A.ev(`(() => { const q = __z3d; q.kameraFrei = true; q.szene.kamera.position.set(${px}, ${py}, ${pz}); q.szene.kamera.lookAt(${zx}, ${zy}, ${zz}); })()`);
    const o = offenerPlatz(22), g = raum.welt.gelaende, kol = raum.welt.kollision; l.x = o.x - 20; l.z = o.z; l.ebene = 0; l.queue.length = 0;
    assert.ok(await A.warteBis('__z3d.fahrK.feuer.bereit()', 30000), 'Flipbooks geladen');
    // T-72 bei o aufstellen und abschießen
    const t = raum.fahr.liste.find(q => q.art === 't80' && q.nr !== undefined && !q.schema); assert.ok(t, 'T-72 da');
    raum.fahr.postenFreigeben(t.nr, o.x, o.z, 0.4, 0.4); t.klasse = null;
    const y = g.terrainAn(o.x, o.z), kam = () => blick(o.x - 22, y + 4, o.z + 6, o.x + 2, y + 4, o.z);
    for (let i = 0; i < 4; i++) { await kam(); await sleep(800); }
    await bild('1_t72_heil.png');
    const r = raum.kriegswaffen.panzerTreffer({ g: t, f: t }, 1e4, [Math.cos(0.4), 0, -Math.sin(0.4)], null); assert.ok(r?.zerstoert, 'zerstört');
    for (const [ms, n] of [[250, '2_explosion.png'], [700, '3_turm_fliegt.png'], [2400, '4_turm_gelandet.png'], [5000, '5_brennt.png']]) { await sleep(ms); await kam(); await bild(n); }
    const tw = await A.ev(`(() => { const w = __z3d.fahrK.turmwurf.liste.get(${t.k}); return w && { gelandet: w.gelandet, x: w.g.position.x, z: w.g.position.z, y: w.g.position.y, versteckt: !w.o.turm.visible }; })()`);
    assert.ok(tw?.gelandet && tw.versteckt, 'Turm abgeworfen: ' + JSON.stringify(tw));
    const weit = Math.hypot(tw.x - o.x, tw.z - o.z); assert.ok(weit > 3 && weit < 13, 'landet daneben ' + weit.toFixed(1));
    assert.ok(Math.abs(tw.y - g.terrainAn(tw.x, tw.z)) < 3, 'liegt am Boden');
    assert.ok(await A.ev(`__z3d.fahrK.feuer.wracks.has(${t.k}) && __z3d.fahrK.feuer.anzahl > 50`), 'brennt mit Rauch');
    // nah: rußige Wanne
    await blick(o.x - 8, y + 3, o.z + 6, o.x, y + 1, o.z); await sleep(400); await blick(o.x - 8, y + 3, o.z + 6, o.x, y + 1, o.z); await bild('6_wanne_nah.png');
    // Säule von weit
    for (let i = 0; i < 12; i++) { await blick(o.x - 150, y + 12, o.z + 90, o.x, y + 40, o.z); await sleep(1500); }
    await bild('7_saeule_fern.png');
    // überfahrbar: Server und Client halten die Wanne für weich, walzen sie aber nicht
    const hind = kol.hind.liste[t.k]; assert.ok(hind.weich && hind.platt && hind.h < 1.5, 'Wanne weich ' + JSON.stringify({ w: hind.weich, h: hind.h }));
    const leo = raum.fahr.liste.find(q => q.art === 'leopard' && q.nr !== undefined && !q.schema); assert.ok(leo);
    assert.ok(fahrzeugFrei(kol, 'leopard', leo.k, o.x, o.z, 0.4), 'Leopard darf auf die Wanne');
    assert.ok(weicheUnter(kol, 'leopard', leo.k, o.x, o.z, 0.4).some(a => a.k === t.k), 'und fährt darüber (langsam)');
    assert.equal(raum.fahr.plattmachen(t, 0), false, 'Wanne wird nicht plattgewalzt');
    assert.ok(await A.ev(`__z3d.kollision.hind.liste[${t.k}].weich === true`), 'Client: weich');
    raum.fahr.postenFreigeben(leo.nr, o.x + Math.sin(0.4) * 3, o.z + Math.cos(0.4) * 3, 0.4, 0.4);
    assert.ok(await A.warteBis(`(() => { const d = __z3d.fahrK.dar.objekt(${leo.k}); return d && d.y > ${y} + 0.4; })()`, 8000), 'Leopard steht auf der Wanne: ' + await A.ev(`__z3d.fahrK.dar.objekt(${leo.k})?.y`) + ' Boden ' + y);
    for (let i = 0; i < 3; i++) { await blick(o.x - 14, y + 3, o.z - 8, o.x, y + 1.5, o.z); await sleep(700); }
    await bild('8_leopard_drueber.png');
    // Rauch am Himmel (Feindgebiet im Nordosten)
    const cx = o.x - 20, cz = o.z;
    for (let i = 0; i < 3; i++) { await blick(cx, y + 2, cz, cx + 100, y + 25, cz - 100); await sleep(700); }
    await bild('9_himmel.png');
    assert.ok(await A.ev('__z3d.fahrK.feuer.himmel.p.length') > 10, 'Säulen am Himmel');
    assert.deepEqual(A.fehler.filter(f => !/favicon|ERR_|Failed to load resource/.test(f)), []);
  } finally { chrome.beenden(); await server.gracefullyShutdown(false).catch(() => {}); }
});

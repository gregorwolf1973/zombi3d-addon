// 0.96.0 Paket Panzer im echten Chrome (ohne google-chrome übersprungen): gelandete Türme (T-90, BTR) liegen flach auf dem Boden, ausgebrannte Wracks mit Brandtextur,
// Airburst-Effekt. Bilder mit BILDER=<Ordner>.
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

test('0.96.0 Türme liegen flach auf dem Boden, Wracks mit Brandtextur, Airburst-Effekt', { skip: !chromeDa, timeout: 400000 }, async () => {
  const port = await freierPort(), server = await starte({ port, leise: true, optionen: { spielart: 'gefecht', zombies_grund: 0, menschen: 0 } });
  const chrome = await chromeStarten({ port: await freierPort(), groesse: '1280,720' });
  try {
    const A = await tabOeffnen(chrome.port, `http://127.0.0.1:${port}/?auto&name=Probe&sprache=aus&zeit=14:00`, { breite: 1280, hoehe: 720 });
    assert.ok(await A.warteBis('!!window.__z3d?.netz?.id', 150000), 'Spiel läuft ' + JSON.stringify(A.fehler.slice(0, 3)));
    const id = await A.ev('__z3d.netz.id'), raum = [...SpielRaum.alle].find(r => r.lauf.has(id)), l = raum.lauf.get(id);
    l.suUnsterblich = true; raum.einst.truppen.grund = 0; raum.einst.truppen.jeSpieler = 0; raum.einst.truppen.haeuser = 0; raum.gegner.t = 1e9;
    const bild = async n => { if (BILDER) await A.shot(path.join(BILDER, n)); };
    const blick = (px, py, pz, zx, zy, zz) => A.ev(`(() => { const q = __z3d; q.kameraFrei = true; q.szene.kamera.position.set(${px}, ${py}, ${pz}); q.szene.kamera.lookAt(${zx}, ${zy}, ${zz}); })()`);
    const o = offenerPlatz(30), g = raum.welt.gelaende; l.x = o.x - 25; l.z = o.z; l.ebene = 0; l.queue.length = 0;
    assert.ok(await A.warteBis('__z3d.fahrK.feuer.bereit()', 30000), 'Flipbooks geladen');
    const y = g.terrainAn(o.x, o.z), stellen = (art, dx) => { const t = raum.fahr.liste.find(q => q.art === art && q.nr !== undefined && !q.schema); assert.ok(t, art); raum.fahr.postenFreigeben(t.nr, o.x + dx, o.z, 0.3, 0.3); t.klasse = null; return t; };
    const ts = [stellen('t80', 0), stellen('btr82', 14)];
    for (let i = 0; i < 3; i++) { await blick(o.x - 20, y + 5, o.z + 10, o.x + 7, y + 2, o.z); await sleep(700); }
    for (const t of ts) assert.ok(raum.kriegswaffen.panzerTreffer({ g: t, f: t }, 1e4, [1, 0, 0], null, true)?.zerstoert);
    for (let i = 0; i < 40; i++) { await sleep(1000); if (i >= 5 && await A.ev(`[${ts.map(t => t.k).join(',')}].every(k => { const w = __z3d.fahrK.turmwurf.liste.get(k); return w?.gelandet && w.huepf == null; })`)) break; }   // Turm geflogen und gelandet (Software-Zeichnen ist langsam)
    for (const t of ts) {
      const m = await A.ev(`(() => { const w = __z3d.fahrK.turmwurf.liste.get(${t.k}); if (!w || !w.gelandet) return null; const T = __z3d.THREE ?? null; const b = new w.g.constructor(); void b; let min = Infinity; w.g.updateMatrixWorld(true); w.g.traverse(n => { if (n.isMesh && n.name !== 'turminnen' && n.geometry.attributes.position) { const p = n.geometry.attributes.position, v = n.position.clone(); for (let i = 0; i < p.count; i++) { v.set(p.getX(i), p.getY(i), p.getZ(i)).applyMatrix4(n.matrixWorld); if (v.y < min) min = v.y; } } }); return { x: w.g.position.x, z: w.g.position.z, min, zy: w.ziel.y, gy: w.g.position.y, bo: __z3d.gelaende.terrainAn(w.g.position.x, w.g.position.z), sk: w.g.children[0].scale.toArray() }; })()`);
      assert.ok(m, 'Turm gelandet ' + t.art);
      const luft = m.min - g.terrainAn(m.x, m.z); assert.ok(luft > -0.6 && luft < 0.1, `${t.art}: Turm schwebt/steckt nicht (Abstand ${luft.toFixed(2)} m)`);
      assert.ok(await A.ev(`__z3d.kollision.turmKreise.size >= 1`), 'Client kennt das Turm-Hindernis');
    }
    // Bodennähe: T-90-Turm und BTR-Turm
    for (const [t, n] of [[ts[0], 'panzer_turm_t90.png'], [ts[1], 'panzer_turm_btr.png']]) {
      const w = await A.ev(`(() => { const p = __z3d.fahrK.turmwurf.liste.get(${t.k}).g.position; return [p.x, p.y, p.z]; })()`);
      const dx = w[0] - t.x, dz = w[2] - t.z, L = Math.hypot(dx, dz) || 1, cx = w[0] - dz / L * 7 + dx / L * 2, cz = w[2] + dx / L * 7 + dz / L * 2;   // seitlich vom Turm, nicht in der Wanne
      for (let i = 0; i < 3; i++) { await blick(cx, g.terrainAn(cx, cz) + 0.6, cz, w[0], w[1] + 0.2, w[2]); await sleep(600); }
      await bild(n);
    }
    // Wanne mit Brandtextur
    for (let i = 0; i < 3; i++) { await blick(o.x - 7, y + 2.2, o.z + 7, o.x, y + 1, o.z); await sleep(600); }
    await bild('panzer_wrack_textur.png');
    assert.ok(await A.ev(`(() => { let n = 0; __z3d.fahrK.dar.objekt(${ts[1].k}).innen.traverse(m => { if (m.isMesh && m.material.name === 'brandwrack') n++; }); return n > 0; })()`), 'Brandwerkstoff auf dem BTR (client/wrackschaden.mjs)');
    // Airburst: Blitz, Splitterwolke, Funken
    const ax = o.x - 20, az = o.z - 25, ay = g.terrainAn(ax, az) + 4;
    for (let i = 0; i < 3; i++) { await blick(ax - 7, ay + 0.5, az - 1, ax, ay, az); await sleep(300); }
    await A.ev(`__z3d.fahrK.luftzEreignis([${Math.round(ax * 100)}, ${Math.round(ay * 100)}, ${Math.round(az * 100)}, 100, 0, 0])`);
    await sleep(70); await bild('panzer_airburst.png');
    assert.ok(await A.ev('__z3d.fahrK.zaehler.luftz >= 1'));
    assert.deepEqual(A.fehler.filter(f => !/favicon|ERR_|Failed to load resource/.test(f)), []);
  } finally { chrome.beenden(); await server.gracefullyShutdown(false).catch(() => {}); }
});

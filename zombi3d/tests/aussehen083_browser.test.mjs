// 0.83.0 Bildprobe im echten Chrome (ohne google-chrome übersprungen): Hecke und Zaun mit Körper, zerschossenes Fenster, Handgranate ohne Feuer,
// Nebelwand treibt mit dem Wind. Bilder mit BILDER=<Ordner>.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { mkdirSync } from 'node:fs';
import path from 'node:path';
import { chromeStarten, tabOeffnen } from '../../tools/cdp.mjs';
import { starte } from '../server/index.mjs';
import { SpielRaum } from '../server/raum.mjs';
import { ZA_ZAUN, ZA_HECKE } from '../gemeinsam/zaeune.mjs';
import { freierPort, offenerPlatz } from './hilfe.mjs';

let chromeDa = true; try { execFileSync('google-chrome', ['--version'], { stdio: 'ignore' }); } catch { chromeDa = false; }
const sleep = ms => new Promise(r => setTimeout(r, ms));
const BILDER = process.env.BILDER; if (BILDER) mkdirSync(BILDER, { recursive: true });

test('0.83.0 Hecke, Zaun, Fenster, Granate, Nebel im Bild', { skip: !chromeDa, timeout: 400000 }, async () => {
  const port = await freierPort(), server = await starte({ port, leise: true, optionen: { spielart: 'gefecht', zombies_grund: 0, menschen: 0 } });
  const chrome = await chromeStarten({ port: await freierPort(), groesse: '1280,720' });
  try {
    const A = await tabOeffnen(chrome.port, `http://127.0.0.1:${port}/?auto&name=Probe&sprache=aus&zeit=13:00`, { breite: 1280, hoehe: 720 });
    assert.ok(await A.warteBis('!!window.__z3d?.netz?.id', 150000), 'Spiel läuft ' + JSON.stringify(A.fehler.slice(0, 3)));
    const id = await A.ev('__z3d.netz.id'), raum = [...SpielRaum.alle].find(r => r.lauf.has(id)), l = raum.lauf.get(id);
    l.suUnsterblich = true; raum.einst.truppen.grund = 0; raum.einst.truppen.jeSpieler = 0; raum.einst.truppen.haeuser = 0; raum.gegner.t = 1e9;
    const bild = async n => { if (BILDER) await A.shot(path.join(BILDER, n)); };
    const hin = async (x, z) => { l.x = x; l.z = z; l.ebene = 0; l.queue.length = 0; await sleep(5000); };
    const blick = (px, py, pz, zx, zy, zz) => A.ev(`(() => { const q = __z3d; q.kameraFrei = true; q.szene.kamera.position.set(${px}, ${py}, ${pz}); q.szene.kamera.lookAt(${zx}, ${zy}, ${zz}); })()`);
    const g = raum.welt.gelaende, seg = raum.welt.kollision.zaeune.seg, o0 = offenerPlatz(18);
    const nah = art => seg.filter(s => s.art === art && s.l2 > 4).sort((a, b) => Math.hypot(a.x0 - o0.x, a.z0 - o0.z) - Math.hypot(b.x0 - o0.x, b.z0 - o0.z))[0];
    // Hecke und Zaun schräg von der Seite
    for (const [art, n] of [[ZA_HECKE, '1_hecke.png'], [ZA_ZAUN, '2_zaun.png']]) {
      const s = nah(art); if (!s) continue; const mx = (s.x0 + s.x1) / 2, mz = (s.z0 + s.z1) / 2, L = Math.sqrt(s.l2), qx = -s.dz / L, qz = s.dx / L;
      await hin(mx + qx * 3, mz + qz * 3); const y = g.terrainAn(mx, mz);
      for (let i = 0; i < 3; i++) { await blick(mx + qx * 3.2 + s.dx / L * 2.5, y + 1.7, mz + qz * 3.2 + s.dz / L * 2.5, mx, y + 0.8, mz); await sleep(700); }
      await bild(n);
    }
    // Fenster: nächstes Erdgeschossfenster, Schuss hindurch
    await hin(o0.x, o0.z);
    const f = await A.ev(`(() => { const h = __z3d.scheiben.haus, x = ${o0.x}, z = ${o0.z}; let b = -1, d = 1e9; h.fenster.forEach((w, i) => { const e = Math.hypot(w.x - x, w.z - z); if (e < d && !w.klein && w.y - __z3d.gelaende.terrainAn(w.x, w.z) < 3) { d = e; b = i; } }); const w = h.fenster[b]; return { i: b, ...w }; })()`);
    assert.ok(f.i >= 0, 'Fenster');
    const nx = Math.sin(f.yaw), nz = Math.cos(f.yaw); await hin(f.x + nx * 6, f.z + nz * 6);
    const kam = () => blick(f.x + nx * 4.5 + nz * 1.5, f.y + 0.2, f.z + nz * 4.5 - nx * 1.5, f.x, f.y, f.z);
    for (let i = 0; i < 3; i++) { await kam(); await sleep(600); } await bild('3_fenster_heil.png');
    // 0.99.251: f.y ist die Unterkante der Scheibe (Schuss auf die Mitte), und ein Schuss macht ein Loch oder lässt sie einstürzen – hier fest: Einsturz
    const fm = f.y + f.sy / 2; const n = await A.ev(`(__z3d.scheiben.zufall = () => 0, __z3d.scheiben.schuss([${f.x + nx * 5}, ${fm}, ${f.z + nz * 5}], [${f.x - nx * 3}, ${fm}, ${f.z - nz * 3}]))`); assert.equal(n, 1, 'Scheibe getroffen');
    await kam(); await sleep(120); await bild('4_fenster_splitter.png'); await sleep(1500); await kam(); await sleep(300); await bild('5_fenster_kaputt.png');
    assert.ok(await A.warteBis(`__z3d.scheiben.gemeldet.length === 0`, 3000), JSON.stringify(A.fehler.slice(0, 3)) + await A.ev('JSON.stringify([__z3d.scheiben.gemeldet, !!__z3d.netz.raum, typeof __z3d.scheiben.aktualisieren])'));
    for (let i = 0; i < 20 && !raum.scheiben.kaputt.has(f.i); i++) await sleep(100); assert.ok(raum.scheiben.kaputt.has(f.i), 'Server weiß es');
    // Handgranate: Blitz, Staub, kein Feuer danach
    const o = offenerPlatz(18); await hin(o.x - 9, o.z); const y = g.terrainAn(o.x, o.z);
    await A.ev(`__z3d.granaten.detonation([${o.x}, ${y + 0.1}, ${o.z}], 77, 0)`);
    for (const [ms, nn] of [[150, '6_granate.png'], [2500, '7_granate_danach.png']]) { await blick(o.x - 9, y + 1.7, o.z, o.x, y + 1, o.z); await sleep(ms); await bild(nn); }
    assert.equal(await A.ev('__z3d.fahrK.rauch.flaechen.length'), 0, 'kein Brand');
    // Nebel: nach 20 s von der Seite, Wolke treibt
    await A.ev(`__z3d.fahrK.rauch.nebel([${o.x}, ${y}, ${o.z}], 0)`);
    for (let i = 0; i < 16; i++) { await blick(o.x - 4, y + 4, o.z + 30, o.x + 4, y + 2, o.z); await sleep(1250); }
    await bild('8_nebel.png');
    assert.deepEqual(A.fehler, []);
  } finally { chrome.beenden(); await server.gracefullyShutdown(false).catch(() => {}); }
});

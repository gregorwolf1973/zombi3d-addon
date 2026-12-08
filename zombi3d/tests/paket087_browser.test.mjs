// 0.87.0 im echten Chrome (ohne google-chrome übersprungen): getroffenes Haus brennt (Flammen aus den Fenstern, Säule), Krater ohne Flammen,
// Waffenglanz bei Tag und Nacht, Nachtsicht (Röhre, grün/weiß, Tagesschutz), Testmenü mit Pulldowns (Leopard hinstellen). Bilder mit BILDER=<Ordner>.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { mkdirSync } from 'node:fs';
import path from 'node:path';
import { chromeStarten, tabOeffnen } from '../../tools/cdp.mjs';
import { starte } from '../server/index.mjs';
import { SpielRaum } from '../server/raum.mjs';
import { waffeGeben } from '../server/superuser.mjs';
import { freierPort, offenerPlatz } from './hilfe.mjs';

let chromeDa = true; try { execFileSync('google-chrome', ['--version'], { stdio: 'ignore' }); } catch { chromeDa = false; }
const sleep = ms => new Promise(r => setTimeout(r, ms));
const BILDER = process.env.BILDER; if (BILDER) mkdirSync(BILDER, { recursive: true });

test('0.87.0 Hausbrand, Krater, Waffenglanz, Nachtsicht, Testmenü', { skip: !chromeDa, timeout: 400000 }, async () => {
  const port = await freierPort(), server = await starte({ port, leise: true, optionen: { spielart: 'gefecht', zombies_grund: 0, menschen: 0 } });
  const chrome = await chromeStarten({ port: await freierPort(), groesse: '1280,720' });
  try {
    const A = await tabOeffnen(chrome.port, `http://127.0.0.1:${port}/?auto&name=Probe&sprache=aus`, { breite: 1280, hoehe: 720 });
    assert.ok(await A.warteBis('!!window.__z3d?.netz?.id', 150000), 'Spiel läuft ' + JSON.stringify(A.fehler.slice(0, 3)));
    const id = await A.ev('__z3d.netz.id'), raum = [...SpielRaum.alle].find(r => r.lauf.has(id)), l = raum.lauf.get(id);
    l.suUnsterblich = true; l.su = true; raum.einst.truppen.grund = 0; raum.einst.truppen.jeSpieler = 0; raum.einst.truppen.haeuser = 0; raum.gegner.t = 1e9;
    const bild = async n => { if (BILDER) await A.shot(path.join(BILDER, n)); };
    const uhr = async h => { raum.zeit.stellen(h); raum.broadcast('zeit', raum.zeit.nachricht()); await sleep(1500); };
    const blick = (px, py, pz, zx, zy, zz) => A.ev(`(() => { const q = __z3d; q.kameraFrei = true; q.szene.kamera.position.set(${px}, ${py}, ${pz}); q.szene.kamera.lookAt(${zx}, ${zy}, ${zz}); })()`);
    const o = offenerPlatz(22), g = raum.welt.gelaende; l.x = o.x; l.z = o.z; l.ebene = 0; l.queue.length = 0;
    await uhr(14);
    assert.ok(await A.warteBis('__z3d.fahrK.feuer.bereit()', 30000), 'Flipbooks geladen');

    // 1. Haus mit Fenstern in der Nähe: Treffer → es brennt (Flammen aus den Fenstern, Säule über dem Dach)
    const h = await A.ev(`(() => { const K = __z3d.kriegsschaden, G = K.daten.grund; let best = null;
      G.forEach((r, nr) => { if (!r?.length) return; let x = 0, z = 0; for (const p of r) { x += p[0]; z += p[1]; } x /= r.length; z /= r.length; const d = Math.hypot(x - ${o.x}, z - ${o.z}); if (d < 140 && (!best || d < best.d) && K.fensterVon(nr).filter(i => K.haus.fenster[i].y > __z3d.gelaende.terrainAn(x, z) + 0.5 && !K.haus.fenster[i].klein).length >= 6 && (K.daten.hausInfo?.[nr]?.hf ?? 0) > 6) best = { nr, x, z, d }; });
      return best; })()`);
    assert.ok(h, 'Haus mit Fenstern gefunden');
    const q = await A.ev(`(() => { const q = __z3d.kriegsschaden.treffer(${h.nr}, ${h.x}, ${h.z}); if (!q) return null; const w = q.brennt[0]; return { n: q.fenster.length, dach: q.dach, y0: q.y0, w, kaputt: __z3d.kriegsschaden.fensterVon(${h.nr}).map(i => __z3d.kriegsschaden.haus.kaputt[i]).slice(0, 4) }; })()`);
    console.log('   Haus', JSON.stringify(h), JSON.stringify(q));
    const vor = (d, hoch) => blick(q.w.x + q.w.nx * d - q.w.nz * d * 0.4, q.w.y + hoch, q.w.z + q.w.nz * d + q.w.nx * d * 0.4, q.w.x, q.w.y + hoch * 0.4, q.w.z);
    assert.ok(q?.n >= 4, 'Flammen an Fenstern: ' + JSON.stringify(q));
    for (let i = 0; i < 8; i++) { await vor(22, 3); await sleep(700); }
    await bild('1_haus_brennt.png');
    assert.ok(await A.ev(`__z3d.fahrK.feuer.flamme.anzahl > 25 && __z3d.fahrK.feuer.saeule.anzahl > 3`), 'Flammen und Säule: ' + await A.ev(`[__z3d.fahrK.feuer.flamme.anzahl, __z3d.fahrK.feuer.saeule.anzahl]`));
    await uhr(23); for (let i = 0; i < 3; i++) { await vor(22, 3); await sleep(700); }
    await bild('2_haus_brennt_nacht.png');
    for (let i = 0; i < 6; i++) { await vor(150, 25); await sleep(1200); }
    await bild('3_saeule_fern.png');
    await uhr(14);

    // 2. Krater auf freiem Boden: Staub und Rauch, keine Flammen
    const y = g.terrainAn(o.x + 12, o.z);
    await A.ev(`__z3d.truemmer.einschlag([${o.x + 12}, ${y}, ${o.z}], 2, 7, false)`);
    await sleep(2500); for (let i = 0; i < 2; i++) { await blick(o.x - 8, y + 3, o.z + 6, o.x + 12, y + 2, o.z); await sleep(500); }
    await bild('4_krater_ohne_feuer.png');
    // 0.90.0 mehr Zeug am Boden: Steine, Splitter, Fetzen (Kleidung und Kabel am Haus)
    await sleep(3000); for (let i = 0; i < 2; i++) { await blick(o.x + 4, y + 2.2, o.z + 4, o.x + 12, y, o.z); await sleep(500); }
    await bild('4b_truemmer_nah.png');
    assert.ok(await A.ev(`['stein', 'splitter', 'fetzen'].every(n => __z3d.truemmer.pool.arten[n].p.some(q => q.an))`), 'neue Trümmerarten liegen');
    const kr = await A.ev(`(() => { const B = __z3d.fahrK.rauch.braende; return [...B.liste.values()].filter(b => b.k <= -1000 && b.k > -50000).map(b => b.alter); })()`);
    assert.ok(kr.length >= 1 && kr.every(a => a >= 30), 'Kraterbrand ohne Flammen: ' + JSON.stringify(kr));

    // 3. Waffen bei Tag und Nacht (Ego-Sicht): bei Nacht kaum Glanz
    await A.ev('__z3d.kameraFrei = false');
    const glanz = () => A.ev(`(() => { let m = []; __z3d.ego.obj?.traverse(o => { if (o.isMesh) for (const x of [].concat(o.material)) if (x.envMap) m.push(x.envMapIntensity); }); return m.length ? Math.max(...m) : null; })()`);
    for (const w of ['mg3', 'pkm', 'gewehr', 'ak']) {
      waffeGeben(l, w); await sleep(300); await A.ev(`(() => { const T = __z3d; T.wk.inv = { ...T.wk.inv, a: 1, p: [['${w}', 30], null] }; })()`); await sleep(500);
      await A.ev(`(() => { const s = __z3d.steuerung; s.egoModus = true; s.zielen = false; s.pitch = 0.02; })()`);
      for (const [h2, n] of [[14, 'tag'], [23, 'nacht']]) {
        await uhr(h2); await sleep(600); await bild(`5_${w}_${n}.png`);
        const gl = await glanz(); if (gl !== null) assert.ok(n === 'tag' ? gl > 0.3 : gl < 0.12, `${w} ${n}: Glanz ${gl}`);
      }
    }
    // Soldatenwaffen bei Nacht und Tag
    raum.gegner.trupp(raum.gegner.spieler('bw'), 3, 0, false, false, 'bw', { x: o.x + 6, z: o.z + 2 });
    for (const [h2, n] of [[23, 'nacht'], [14, 'tag']]) { await uhr(h2); for (let i = 0; i < 3; i++) { await blick(o.x, y + 1.7, o.z - 3, o.x + 6, y + 1.2, o.z + 2); await sleep(600); } await bild(`6_soldaten_${n}.png`); }
    await A.ev('__z3d.kameraFrei = false');

    // 4. Nachtsicht: nachts Röhrenbild (grün, weiß), am Tag Tagesschutz
    await uhr(23); await A.ev(`__z3d.nachtsicht.schalten(true)`); await sleep(150); await bild('7_nv_einschalten.png'); await sleep(1500);
    assert.ok(await A.ev('!!__z3d.nachtsicht.rt'), 'Röhre zeichnet');
    await bild('8_nv_gruen.png');
    await A.ev(`__z3d.nachtsicht.farbeSetzen('weiss')`); await sleep(500); await bild('9_nv_weiss.png');
    await A.ev(`__z3d.nachtsicht.farbeSetzen('gruen')`);
    for (let i = 0; i < 3; i++) { await vor(30, 3); await sleep(600); }
    await bild('10_nv_brand.png');
    await A.ev('__z3d.kameraFrei = false');
    await uhr(14); await sleep(1500);
    assert.match(await A.ev(`document.getElementById('nachtsicht').textContent`), /TAGESSCHUTZ/);
    await bild('11_nv_tagesschutz.png');
    await A.ev(`__z3d.nachtsicht.schalten(false)`); await sleep(400);
    assert.ok(await A.ev('!__z3d.nachtsicht.rt'), 'Röhre aus');

    // 5. Testmenü: Pulldowns, Leopard hinstellen
    await A.ev(`(() => { document.getElementById('menu-su').hidden = false; document.getElementById('menu').hidden = false; })()`); await sleep(400);
    await bild('12_testmenue.png');
    assert.ok(await A.ev(`document.querySelectorAll('#menu-su select').length`) >= 9, 'Pulldowns');
    await A.ev(`(() => { const w = [...document.querySelectorAll('#menu-su select')].find(s => [...s.options].some(o => o.value === 'fahrzeug:leopard')); w.value = 'fahrzeug:leopard'; w.dispatchEvent(new Event('change')); })()`);
    await sleep(800);
    const leo = raum.fahr.liste.filter(f => f.art === 'leopard' && f.schema && Math.hypot(f.x - l.x, f.z - l.z) < 100);
    assert.ok(leo.length >= 1, 'Leopard steht in der Nähe');
    await A.ev(`document.getElementById('menu').hidden = true`);
    assert.deepEqual(A.fehler.filter(f => !/favicon|ERR_|Failed to load resource/.test(f)), []);
  } finally { chrome.beenden(); await server.gracefullyShutdown(false).catch(() => {}); }
});

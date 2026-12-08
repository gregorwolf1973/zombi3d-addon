// 0.74.0 Kriegsschäden im echten Chrome (ohne google-chrome übersprungen): zackige Demarkationslinie, zersprungene Fenster, Ruß, Krater, Schutt, Tote, Wandlöcher
// und ausgebrannte Autos vom Server. Bilder mit BILDER=<Ordner>.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { mkdirSync } from 'node:fs';
import path from 'node:path';
import { chromeStarten, tabOeffnen } from '../../tools/cdp.mjs';
import { starte } from '../server/index.mjs';
import { SpielRaum } from '../server/raum.mjs';
import { jenseits } from '../gemeinsam/front.mjs';
import { freierPort } from './hilfe.mjs';

let chromeDa = true; try { execFileSync('google-chrome', ['--version'], { stdio: 'ignore' }); } catch { chromeDa = false; }
const sleep = ms => new Promise(r => setTimeout(r, ms));
const BILDER = process.env.BILDER; if (BILDER) mkdirSync(BILDER, { recursive: true });

test('Kriegsschäden entlang der Front', { skip: !chromeDa, timeout: 300000 }, async () => {
  const port = await freierPort(), server = await starte({ port, leise: true, optionen: { spielart: 'gefecht', zombies_grund: 0, menschen: 0 } });
  const chrome = await chromeStarten({ port: await freierPort(), groesse: '1280,720' });
  try {
    const A = await tabOeffnen(chrome.port, `http://127.0.0.1:${port}/?auto&name=Probe&sprache=aus&zeit=13:00`, { breite: 1280, hoehe: 720 });
    assert.ok(await A.warteBis('window.__z3d?.kriegsschaden && !!__z3d.netz.id', 150000), 'Spiel läuft ' + JSON.stringify(A.fehler.slice(0, 3)));
    const id = await A.ev('__z3d.netz.id'), raum = [...SpielRaum.alle].find(r => r.lauf.has(id)), l = raum.lauf.get(id);
    l.schutzT = 9999; raum.einst.truppen.grund = 0; raum.einst.truppen.jeSpieler = 0;
    const vorher = JSON.parse(JSON.stringify(raum.einst)); raum.einst.truppen.linie = 90; raum.einstellungenGeaendert(vorher);
    assert.ok(await A.warteBis('__z3d.kriegsschaden.front?.d === 90 && __z3d.kriegsschaden.tote.length + __z3d.kriegsschaden.decken.length > 0', 20000), 'Schäden gezeichnet ' + JSON.stringify(await A.ev('({ d: __z3d.kriegsschaden.front?.d, k: !!__z3d.kriegsschaden.front?.k, tote: __z3d.kriegsschaden.tote.length, decken: __z3d.kriegsschaden.decken.length, haufen: __z3d.kriegsschaden.haufen, russ: __z3d.kriegsschaden.russ })')) + JSON.stringify(A.fehler.slice(0, 3)));
    const f = raum.gegner.front;
    assert.ok(f.k && f.k.n.length > 50, 'Linie folgt den Straßen');
    assert.ok(Math.max(...f.k.n) - Math.min(...f.k.n) > 20, 'Linie ist nicht gerade');
    await sleep(500);
    assert.ok(raum.kriegsschaden.loecher > 20, 'Wandlöcher ' + raum.kriegsschaden.loecher);
    assert.ok(raum.kriegsschaden.wracks > 3, 'Wracks ' + raum.kriegsschaden.wracks);
    const k = await A.ev('(() => { const k = __z3d.kriegsschaden, h = __z3d.daten && k.haus; let n = 0; for (const v of k.haus.kaputt) if (v > 0) n++; return { fenster: n, russ: k.russ, krater: k.kraterZahl, haufen: k.haufen, tote: k.tote.length, decken: k.decken.length }; })()');
    assert.ok(k.fenster > 200 && k.russ > 20 && k.krater > 10 && k.haufen > 10, JSON.stringify(k));
    assert.ok(k.tote + k.decken >= 5, 'Tote ' + JSON.stringify(k));
    // jenseits der Linie liegen mehr kaputte Fenster als diesseits
    const seiten = await A.ev('(() => { const k = __z3d.kriegsschaden, f = k.front; const W = Math.SQRT1_2; let a = 0, b = 0, na = 0, nb = 0; k.haus.fenster.forEach((w, i) => { const t = (w.x - f.x) * W + (w.z - f.z) * W, n = (w.x - f.x) * W - (w.z - f.z) * W, kk = f.k, j = (t - kk.t0) / kk.dt, lin = kk.n[Math.max(0, Math.min(kk.n.length - 1, Math.round(j)))]; if (n > lin) { na++; if (k.haus.kaputt[i] > 0) a++; } else { nb++; if (k.haus.kaputt[i] > 0) b++; } }); return { jen: a / Math.max(1, na), dies: b / Math.max(1, nb) }; })()');
    assert.ok(seiten.jen > 0.4 && seiten.dies < 0.15, JSON.stringify(seiten));
    const bild = async n => { if (BILDER) await A.shot(path.join(BILDER, n)); };
    // Bilder: an einem Toten bzw. einer Decke, dann eine Straße jenseits der Linie
    const ziele = await A.ev('[...__z3d.kriegsschaden.decken.map(d => ({ x: d.x, z: d.z, w: d.w, art: "decke" })), ...__z3d.kriegsschaden.tote.map(t => ({ x: t.x, z: t.z, w: t.blick, art: "tot" }))]');
    ziele.sort((a, b) => jenseits(f, a) - jenseits(f, b));
    const schau = async (z, zur, hoch, seite = 0) => {
      l.x = z.x - 6; l.z = z.z - 6; l.queue.length = 0; await sleep(2500);
      for (let i = 0; i < 2; i++) { await A.ev(`(() => { const q = __z3d; q.kameraFrei = true; const y = q.gelaende.terrainAn(${z.x}, ${z.z}); q.szene.kamera.position.set(${z.x} + ${zur}, y + ${hoch}, ${z.z} + ${seite}); q.szene.kamera.lookAt(${z.x}, y + 0.3, ${z.z}); })()`); await sleep(1800); }
    };
    const decke = ziele.find(z => z.art === 'decke'), tot = ziele.find(z => z.art === 'tot');
    if (decke) { await schau(decke, 4, 2.2, 2); await bild('1_decke.png'); }
    if (tot) { await schau(tot, 4, 2.2, -2); await bild('2_liegend.png'); }
    const fern = ziele[Math.floor(ziele.length / 2)] ?? decke ?? tot;
    // Fassade mit zersprungenen Fenstern, von der Straße aus
    const fa = await A.ev('(() => { const q = __z3d, h = q.kriegsschaden.haus, k = q.kollision; for (let r = 0; r < 2; r++) for (let i = 0; i < h.fenster.length; i++) { const w = h.fenster[i]; if (h.kaputt[i] < 1.5 || w.klein) continue; const x = w.x + Math.sin(w.yaw) * 11, z = w.z + Math.cos(w.yaw) * 11; if (k.blockiert(x, z, 1.5) || !k.sichtfrei(x, z, w.x + Math.sin(w.yaw) * 1, w.z + Math.cos(w.yaw) * 1)) continue; if (r === 0 && q.kriegsschaden.russ && (i % 3)) continue; return { x, z, wx: w.x, wy: w.y, wz: w.z }; } return null; })()');
    if (fa) {
      l.x = fa.x; l.z = fa.z; l.queue.length = 0; await sleep(3000);
      for (let i = 0; i < 2; i++) { await A.ev(`(() => { const q = __z3d; q.kameraFrei = true; q.szene.kamera.position.set(${fa.x}, q.gelaende.terrainAn(${fa.x}, ${fa.z}) + 1.7, ${fa.z}); q.szene.kamera.lookAt(${fa.wx}, ${fa.wy} + 0.8, ${fa.wz}); })()`); await sleep(1800); }
      await bild('3_fassade.png');
    }
    await schau(fern, -25, 14, -20); await bild('4_haeuser.png');
    // 0.76.0 kaputte Dächer und ausgebrannte Häuser: je eins mit Loch und eins eingestürzt, von schräg oben
    const daecher = await A.ev('(__z3d.kriegsschaden.dachHaeuser ?? []).slice(0, 40).map(e => { let x = 0, z = 0; for (const p of e.ring) { x += p[0]; z += p[1]; } return { x: x / e.ring.length, z: z / e.ring.length, dach: e.dach, russ: e.russ }; })');
    assert.ok(daecher.length > 3, 'kaputte Dächer ' + daecher.length);
    for (const [n, d] of [['6_dach_loch.png', daecher.find(e => e.dach < 0.85)], ['7_dach_weg.png', daecher.find(e => e.dach > 0.85)]]) { if (d) { await schau(d, -14, 13, -10); await bild(n); } }
    // 0.76.0 Strommasten: einer jenseits der Linie, von der Straße aus
    assert.ok(await A.ev('__z3d.kriegsschaden.mastZahl') > 20, 'Strommasten');
    const mast = await A.ev('(__z3d.kriegsschaden.mastOrte ?? []).find(m => m.lage > 0) ?? null');
    if (mast) { await schau(mast, 9, 4, 6); await bild('8_mast.png'); }
    // 0.76.1 Alltagsgegenstände: geladen und gelegt, Bilder je eins diesseits (steht) und jenseits (liegt)
    assert.ok(await A.warteBis('__z3d.kriegsschaden.dingeZahl > 20', 30000), 'Straßendinge ' + await A.ev('__z3d.kriegsschaden.dingeZahl'));
    const dinge = await A.ev('__z3d.kriegsschaden.dingeOrte');
    for (const [n, d] of [['9_dinge_liegen.png', dinge.filter(o => o.liegt)[5]], ['10_dinge_stehen.png', dinge.filter(o => !o.liegt)[5]]]) { if (d) { await schau(d, 3.5, 2, 2.5); await bild(n); } }
    await A.ev('__z3d.kameraFrei = false; __z3d.minikarte?.umschalten(true)'); await sleep(2500); await bild('5_karte.png');
    assert.deepEqual(A.fehler, []);
  } finally { chrome.beenden(); await server.gracefullyShutdown(false).catch(() => {}); }
});

// 0.97.0 im echten Chrome: Einschlag Stärke 3 (0,5 / 2 / 6 / 30 s), Polizeisperre, Feuerwehr beim Löschen. Bilder mit BILDER=<Ordner>.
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

test('0.97.0 Einschlag, Polizeisperre, Feuerwehr im Bild', { skip: !chromeDa, timeout: 400000 }, async () => {
  const port = await freierPort(), server = await starte({ port, leise: true, optionen: { spielart: 'gefecht', zombies_grund: 0, zombies_je_spieler: 0, horde_je_spieler: 0, menschen: 0, bots: 0 } });
  const chrome = await chromeStarten({ port: await freierPort(), groesse: '1280,720' });
  try {
    const A = await tabOeffnen(chrome.port, `http://127.0.0.1:${port}/?auto&name=Probe&sprache=aus&zeit=13:00&wetter=aus`, { breite: 1280, hoehe: 720 });
    assert.ok(await A.warteBis('window.__z3d?.truemmer && !!__z3d.netz.id', 150000), 'Spiel läuft ' + JSON.stringify(A.fehler.slice(0, 3)));
    const id = await A.ev('__z3d.netz.id'), raum = [...SpielRaum.alle].find(r => r.lauf.has(id)), l = raum.lauf.get(id), welt = raum.welt, H = raum.hinterland;
    raum.gegner.t = 1e9; Object.assign(raum.einst.truppen, { grund: 0, jeSpieler: 0, haeuser: 0, kolonne: 0, aufklaerung: 0, grossangriff: 0 }); l.suUnsterblich = true; l.schutzT = 999;
    const bild = async n => { if (BILDER) await A.shot(path.join(BILDER, n)); };
    const kamera = (ziel, zur, hoch, seite = 0, ly = 1.5) => A.ev(`(() => { const z = __z3d; z.kameraFrei = true; const y = z.gelaende.terrainAn(${ziel.x}, ${ziel.z}); z.szene.kamera.position.set(${ziel.x + seite}, y + ${hoch}, ${ziel.z - zur}); z.szene.kamera.lookAt(${ziel.x}, y + ${ly}, ${ziel.z}); })()`);
    // 1. Einschlag Stärke 3 auf freiem Platz
    const o = offenerPlatz(40); l.x = o.x; l.z = o.z - 60; l.queue.length = 0;
    await kamera(o, 70, 9, 0, 14); await sleep(4000);
    const q = [o.x, welt.gelaende.terrainAn(o.x, o.z) + 0.2, o.z]; raum.einschlaege.ausloesen(q[0], q[1], q[2], 3);
    await sleep(500); await bild('p097_einschlag_0,5s.png');
    await sleep(1500); await bild('p097_einschlag_2s.png');
    await sleep(4000); await bild('p097_einschlag_6s.png');
    await sleep(24000); await bild('p097_einschlag_30s.png');
    // 2. Polizeisperre
    assert.ok(H.sperren.length >= 1, 'Sperren da'); const sp = H.sperren[0];
    l.x = sp.x; l.z = sp.z; l.queue.length = 0; H.pause = 1e9;
    const zur = Math.cos(sp.w) * 0, dx = Math.sin(sp.w), dz = Math.cos(sp.w);   // Blick zur Front: Kamera hinter der Sperre
    await A.ev(`(() => { const z = __z3d; z.kameraFrei = true; const y = z.gelaende.terrainAn(${sp.x}, ${sp.z}); z.szene.kamera.position.set(${sp.x - dx * 12}, y + 3.2, ${sp.z - dz * 12}); z.szene.kamera.lookAt(${sp.x + dx * 2}, y + 1.2, ${sp.z + dz * 2}); })()`);
    await sleep(6000); await bild('p097_polizeisperre.png');
    assert.ok(await A.ev('[...__z3d.hinterland.leute.values()].filter(o => o.fig).length') >= 1, 'Polizisten sichtbar'); void zur;
    // 3. Feuerwehr beim Löschen
    let t = 0; while (!H.einsatz && t++ < 80) { H.pause = 0; H.schritt(1); }
    H.pause = 1e9; const e = H.einsatz; assert.ok(e, 'Einsatz');
    for (let i = 0; i < 600 && e.phase === 0; i++) H.schritt(0.5);
    const w = raum.fahr.liste[e.wehr]; H.fahre(w); raum.fahr.kopieren(w);
    const hx = e.haus[0], hz = e.haus[1], lx = e.leute[0]?.x ?? w.x, lz = e.leute[0]?.z ?? w.z;
    l.x = w.x; l.z = w.z; l.queue.length = 0;
    const ab = Math.atan2(hx - w.x, hz - w.z), s = [Math.sin(ab), Math.cos(ab)];
    await A.ev(`(() => { const z = __z3d; z.kameraFrei = true; const y = z.gelaende.terrainAn(${w.x}, ${w.z}); z.szene.kamera.position.set(${(w.x + hx) / 2 + s[1] * 13}, y + 4, ${(w.z + hz) / 2 - s[0] * 13}); z.szene.kamera.lookAt(${(w.x + hx) / 2}, y + 2.5, ${(w.z + hz) / 2}); })()`);
    await sleep(9000); await bild('p097_feuerwehr_loescht.png');
    assert.ok(await A.ev('!!__z3d.hinterland.brand && __z3d.fahrK.feuer.haeuser.has(__z3d.hinterland.brand.k)'), 'Haus brennt: ' + await A.ev('JSON.stringify([__z3d.hinterland.brand, __z3d.fahrK.feuer.haeuser.size, __z3d.hinterland.einsatz?.phase])'));
    for (let i = 0; i < 300 && e.phase === 1; i++) H.schritt(1);
    assert.ok(await A.warteBis('!__z3d.hinterland.brand', 25000), 'Brand erloschen'); await bild('p097_feuerwehr_aus.png'); void lx; void lz;
    assert.deepEqual(A.fehler, []);
  } finally { chrome.beenden(); await server.gracefullyShutdown(false).catch(() => {}); }
});

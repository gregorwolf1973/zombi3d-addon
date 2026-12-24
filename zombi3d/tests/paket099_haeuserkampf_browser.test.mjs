// 0.99.0 im echten Chrome: Häuserkampf – Reihe an der Tür (Hand auf der Schulter), Sturm ins Haus. Bilder mit BILDER=<Ordner>.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { mkdirSync } from 'node:fs';
import path from 'node:path';
import { chromeStarten, tabOeffnen } from '../../tools/cdp.mjs';
import { starte } from '../server/index.mjs';
import { SpielRaum } from '../server/raum.mjs';
import { stellungsPosten } from '../server/gegner_stellung.mjs';
import { freierPort } from './hilfe.mjs';

let chromeDa = true; try { execFileSync('google-chrome', ['--version'], { stdio: 'ignore' }); } catch { chromeDa = false; }
const sleep = ms => new Promise(r => setTimeout(r, ms));
const BILDER = process.env.BILDER; if (BILDER) mkdirSync(BILDER, { recursive: true });

test('0.99.0 Häuserkampf im Bild: Reihe an der Tür, Sturm ins Haus', { skip: !chromeDa, timeout: 500000 }, async () => {
  const port = await freierPort(), server = await starte({ port, leise: true, optionen: { spielart: 'gefecht', zombies_grund: 0, zombies_je_spieler: 0, horde_je_spieler: 0, menschen: 0, bots: 0 } });
  const chrome = await chromeStarten({ port: await freierPort(), groesse: '1280,720' });
  try {
    const A = await tabOeffnen(chrome.port, `http://127.0.0.1:${port}/?auto&name=Probe&sprache=aus&zeit=12:00&wetter=aus`, { breite: 1280, hoehe: 720 });
    assert.ok(await A.warteBis('window.__z3d?.gegner && !!__z3d.netz.id', 150000), 'Spiel läuft ' + JSON.stringify(A.fehler.slice(0, 3)));
    const id = await A.ev('__z3d.netz.id'), raum = [...SpielRaum.alle].find(r => r.lauf.has(id)), l = raum.lauf.get(id), H = raum.haeuserkampf, innen = raum.welt.innen, k = raum.welt.kollision;
    raum.gegner.t = 1e9; raum.gegner.besatzT = 1e9; Object.assign(raum.einst.truppen, { grund: 0, jeSpieler: 0, haeuser: 0, kolonne: 0, aufklaerung: 0, grossangriff: 0, einschlag: 0, stuetzpunkt: false, vorruecken: false, haeuserkampf: false });
    l.suUnsterblich = true; l.suUnsichtbar = true; l.schutzT = 99999;
    // Haus mit Eingang, Obergeschoss und Treppe, nicht Haus 0
    let w = null; for (const h of innen.haeuser) {
      if (h.nr === 0 || !H.eingang(h) || !h.plan.og || !h.treppe || h.plan.raeume.length < 3) continue;
      const eg = stellungsPosten(innen, h, 0, k, 'n'), og = stellungsPosten(innen, h, 1, k, 'n'); if (eg.length < 2 || og.length < 2) continue;
      if (!H.punktWahl(h.haustuer, [14], [0]) || !H.punktWahl(h.haustuer, [32, 40], [0, 0.6, -0.6])) continue;
      w = { h, eg, og }; break;
    }
    assert.ok(w, 'Haus gefunden'); const { h } = w, D = h.haustuer; innen.setzeTuer(D.id, 0); D.hp = 100;
    raum.gegner.besatzung(raum.gegner.spieler('n'), 'n', { h, posten: w.og, eb: 1 }); raum.gegner.besatzung(raum.gegner.spieler('n'), 'n', { h, posten: w.eg, eb: 0 });
    const immer = () => { for (const z of raum.zombies.liste.values()) if (z.soldat) z.lp = z.lpMax = 1e7; };
    const an = H.punktWahl(D, [22], [0.9, -0.9, 1.5, -1.5, 0]); l.x = an.x; l.z = an.z; l.ebene = 0; l.queue.length = 0;
    const bild = async n => { if (BILDER) await A.shot(path.join(BILDER, n)); };
    const kamera = (x, hoch, z, lx, ly, lz) => A.ev(`(() => { const q = __z3d; q.kameraFrei = true; q.szene.kamera.position.set(${x}, q.gelaende.terrainAn(${x}, ${z}) + ${hoch}, ${z}); q.szene.kamera.lookAt(${lx}, q.gelaende.terrainAn(${lx}, ${lz}) + ${ly}, ${lz}); })()`);
    const S = H.starten('bw', h, { start: H.punktWahl(D, [34, 38, 42], [0.4, -0.4, 0, 0.9, -0.9]) }); assert.ok(S, 'Sturm gestartet');
    await kamera(D.x + D.nx * 20 + D.nz * 6, 8, D.z + D.nz * 20 - D.nx * 6, D.x, 1.5, D.z);
    await sleep(500);
    // Phasen abwarten (Echtzeit, der Server läuft selbst)
    const warte = async (bis, ms) => { const t0 = Date.now(); while (Date.now() - t0 < ms) { immer(); if (bis()) return true; await sleep(60); } return false; };
    assert.ok(await A.warteBis('[...(__z3d.gegner.figuren.values())].filter(e => e.fig).length >= 4', 60000), 'Soldaten im Client');
    await kamera(D.x + D.nx * 16 + D.nz * 5, 6, D.z + D.nz * 16 - D.nx * 5, D.x, 1.5, D.z); await warte(() => S.phase === 'wand', 120000); await bild('anmarsch_wand.png');
    // Reihe an der Tür: Kamera schräg vor der Wand, Blick auf den Stack
    assert.ok(await warte(() => S.phase === 'wand' && S.stack.length >= 3 && S.stack.every(z => z.s.hk?.dort), 90000) || ['tritt', 'sturm'].includes(S.phase), 'Reihe steht: ' + S.phase);
    const mx = S.stack.reduce((a, z) => a + z.x, 0) / S.stack.length, mz = S.stack.reduce((a, z) => a + z.z, 0) / S.stack.length;
    const q = S.q, dx = q.length > 1 ? q[1].x - q[0].x : D.nz, dz = q.length > 1 ? q[1].z - q[0].z : -D.nx, dl = Math.hypot(dx, dz) || 1;
    await kamera(mx + D.nx * 4.2 + dx / dl * 1.5, 1.7, mz + D.nz * 4.2 + dz / dl * 1.5, mx, 1.3, mz); await sleep(900); await bild('reihe_tuer_1.png');
    await kamera(mx + D.nx * 3.0 - dx / dl * 3.2, 1.9, mz + D.nz * 3.0 - dz / dl * 3.2, mx, 1.3, mz); await sleep(500); await bild('reihe_tuer_2.png');
    const schulter = await A.ev('[...(__z3d.gegner.figuren.values())].filter(e => e.sw > 0.5).length'); console.log('Soldaten mit Hand auf der Schulter (Client):', schulter);
    // Tür tritt auf, Granate, Sturm
    assert.ok(await warte(() => ['tritt', 'knall', 'sturm'].includes(S.phase), 60000), 'Tür wird getreten: ' + S.phase);   // je nach Rechner ist der Trupp beim Bildermachen schon weiter
    await kamera(D.x + D.nx * 3.4 + D.nz * 1.2, 1.6, D.z + D.nz * 3.4 - D.nx * 1.2, D.x, 1.2, D.z); await sleep(900); await bild('tuer_tritt.png');
    assert.ok(await warte(() => S.phase === 'knall' || S.phase === 'sturm', 60000), 'Granate geworfen: ' + S.phase);
    await sleep(2500); await bild('granate_knall.png');
    assert.ok(await warte(() => S.phase === 'sturm', 20000), 'Sturm');
    await kamera(D.x + D.nx * 5.5 + D.nz * 2, 2.6, D.z + D.nz * 5.5 - D.nx * 2, D.x - D.nx * 2.5, 1.0, D.z - D.nz * 2.5); await sleep(700); await bild('sturm_1.png');
    await sleep(1800); await bild('sturm_2.png');
    await kamera(D.x - D.nx * 2.2, 1.7, D.z - D.nz * 2.2, D.x - D.nx * 6, 1.1, D.z - D.nz * 6); await sleep(1500); await bild('sturm_drinnen.png');
    assert.ok(S.stack.some(z => innen.hausAn(z.x, z.z) === h.k) || H.liste.includes(S) === false, 'drin');
    assert.deepEqual(A.fehler, []);
  } finally { chrome.beenden(); await server.gracefullyShutdown(false).catch(() => {}); }
});

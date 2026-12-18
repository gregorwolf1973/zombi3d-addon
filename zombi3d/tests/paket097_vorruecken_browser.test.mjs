// 0.97.0 im echten Chrome: aufgesessene N-Soldaten auf dem T-90 und eine BW-Reihe hinter dem Leopard/Marder. Bilder mit BILDER=<Ordner>.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { mkdirSync } from 'node:fs';
import path from 'node:path';
import { chromeStarten, tabOeffnen } from '../../tools/cdp.mjs';
import { starte } from '../server/index.mjs';
import { SpielRaum } from '../server/raum.mjs';
import { VOR } from '../server/vorruecken.mjs';
import { freierPort } from './hilfe.mjs';

let chromeDa = true; try { execFileSync('google-chrome', ['--version'], { stdio: 'ignore' }); } catch { chromeDa = false; }
const sleep = ms => new Promise(r => setTimeout(r, ms));
const BILDER = process.env.BILDER; if (BILDER) mkdirSync(BILDER, { recursive: true });

test('0.97.0 Vorrücken im Bild: Aufgesessene sitzen auf dem Panzer, BW-Reihe hinter dem Panzer', { skip: !chromeDa, timeout: 400000 }, async () => {
  const port = await freierPort(), server = await starte({ port, leise: true, optionen: { spielart: 'gefecht', zombies_grund: 0, zombies_je_spieler: 0, horde_je_spieler: 0, menschen: 0, bots: 0 } });
  const chrome = await chromeStarten({ port: await freierPort(), groesse: '1280,720' });
  try {
    const A = await tabOeffnen(chrome.port, `http://127.0.0.1:${port}/?auto&name=Probe&sprache=aus&zeit=12:00&wetter=aus`, { breite: 1280, hoehe: 720 });
    assert.ok(await A.warteBis('window.__z3d?.gegner && !!__z3d.netz.id', 150000), 'Spiel läuft ' + JSON.stringify(A.fehler.slice(0, 3)));
    const id = await A.ev('__z3d.netz.id'), raum = [...SpielRaum.alle].find(r => r.lauf.has(id)), l = raum.lauf.get(id), V = raum.vorruecken;
    raum.gegner.t = 1e9; Object.assign(raum.einst.truppen, { grund: 0, jeSpieler: 0, haeuser: 0, kolonne: 0, aufklaerung: 0, grossangriff: 0, einschlag: 0, stuetzpunkt: false, vorruecken: false }); l.suUnsterblich = true; l.suUnsichtbar = true; l.schutzT = 999;
    raum.kolonnen.feinde = () => [];   // niemand wird gesehen: keine Halte, kein Absitzen
    const bild = async n => { if (BILDER) await A.shot(path.join(BILDER, n)); };
    const kamera = (x, hoch, z, lx, ly, lz) => A.ev(`(() => { const q = __z3d; q.kameraFrei = true; q.szene.kamera.position.set(${x}, q.gelaende.terrainAn(${x}, ${z}) + ${hoch}, ${z}); q.szene.kamera.lookAt(${lx}, q.gelaende.terrainAn(${lx}, ${lz}) + ${ly}, ${lz}); })()`);
    const bei = async (v, sek, seite, vor, hoch, ly = 1.5) => {   // Kamera neben/hinter dem Fahrzeug, es fährt ein Stück
      const t0 = Date.now(); while (Date.now() - t0 < sek * 1000) {
        const f = v.fz, ux = Math.sin(f.w), uz = Math.cos(f.w), qx = uz, qz = -ux;
        await kamera(f.x + qx * seite + ux * vor, hoch, f.z + qz * seite + uz * vor, f.x + ux * (vor * -0.3), ly, f.z + uz * (vor * -0.3)); await sleep(150);
      }
    };

    // N: T-90 mit Aufgesessenen, 70 m vor dem Ziel losgelassen
    const vN = V.starten('n', l, { mit: true }); assert.ok(vN && vN.reiter.length >= 3, 'N-Vorstoß mit Aufgesessenen');
    vN.K.s = Math.max(vN.K.s, vN.K.bahn.lang - 95);   // der Spieler (Anna) bleibt, wo der Client ihn hält: der Panzer kommt zu ihm
    // der Panzer hält nahe beim Spieler, bis der Client die Figuren geladen und die Bilder gemacht hat (im Software-Zeichnen dauert beides lange; sonst ist er am Ziel und sie sitzen ab)
    const tempoAlt = VOR.tempoReiter, soll = Math.min(3, vN.reiter.length);
    const anhalten = setInterval(() => { if (Math.hypot(vN.fz.x - l.x, vN.fz.z - l.z) < 60) VOR.tempoReiter = 0; }, 100);   // im Server-Takt, unabhängig vom langsamen Browser
    let sitzen = false; for (let i = 0; i < 120 && !sitzen; i++) { await sleep(1000); sitzen = await A.ev(`[...(__z3d.gegner.figuren.values())].filter(e => e.fig && e.sitzt).length >= ${soll}`); }
    clearInterval(anhalten); VOR.tempoReiter = 0; assert.ok(sitzen, 'Aufgesessene sitzen im Client');
    await bei(vN, 2, 9, 7, 3.2, 2.3); await bild('n_seite.png');
    await bei(vN, 1, 0, -11, 3.4, 2.4); await bild('n_hinten.png');
    await bei(vN, 1, 6, 5, 4.5, 2.0); await bild('n_vorn_schraeg.png');
    const gezeigt = await A.ev('[...__z3d.gegner.figuren.values()].filter(e => e.sitzt).length'); assert.ok(gezeigt >= 3, 'sitzend gezeichnet: ' + gezeigt); VOR.tempoReiter = tempoAlt;

    // BW: Marder/Leopard fährt vorn, die Reihe dahinter
    V.neuStart(); raum.kolonnen.neuStart(); for (const z of [...raum.zombies.liste.values()]) raum.zombies.liste.delete(z.id);
    const vB = V.starten('bw', l); assert.ok(vB, 'BW-Vorstoß');
    for (const z of V.mitglieder(vB)) z.lp = z.lpMax = 1e6;
    vB.K.s = Math.max(vB.K.s, vB.K.bahn.lang - 150); raum.kolonnen.fahre(vB.fz);
    V.mitglieder(vB).forEach((z, i) => { const f = vB.fz, d = f.l / 2 + 3 + i * 0.8; z.x = f.x - Math.sin(f.w) * d; z.z = f.z - Math.cos(f.w) * d; z.blick = f.w; });
    assert.ok(await A.warteBis(`[...(__z3d.gegner.figuren.values())].filter(e => e.fig).length >= 5`, 90000), 'BW-Soldaten im Client');
    await sleep(3000);   // formieren
    await bei(vB, 2, 5, -13, 2.2, 1.0); await bild('bw_reihe_seite.png');
    await bei(vB, 1, 0, -12, 2.4, 1.2); await bild('bw_reihe_hinten.png');
    await bei(vB, 1, 4, 9, 2.4, 1.2); await bild('bw_reihe_vorn.png');
    assert.deepEqual(A.fehler, []);
  } finally { chrome.beenden(); await server.gracefullyShutdown(false).catch(() => {}); }
});

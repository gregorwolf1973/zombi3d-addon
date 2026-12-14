// Prüfbilder Laub/Asphalt im Boden (Luftbild und gezeichnet) aus Augenhöhe und ca. 8 m. Aufruf: node tools/laub_bilder.mjs   Umgebung: BILD_DIR, PORT, ORT='{"x":515,"z":330,"dx":0.31,"dz":0.95}', BODEN=gezeichnet,luft, LAUB=2
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { chromeStarten, tabOeffnen } from './cdp.mjs';
import { starte } from '../zombi3d/server/index.mjs';
import { SpielRaum } from '../zombi3d/server/raum.mjs';
const hier = path.dirname(fileURLToPath(import.meta.url));
const DIR = process.env.BILD_DIR || path.join(hier, '..', '..', 'zombi3d-quellen', 'abwechslung'), PORT = +(process.env.PORT || 3190);
fs.mkdirSync(DIR, { recursive: true });
const sleep = ms => new Promise(r => setTimeout(r, ms));
const O = JSON.parse(process.env.ORT || '{"x":515,"z":330,"dx":0.31,"dz":0.95}'), BODEN = (process.env.BODEN || 'gezeichnet,luft').split(','), HOEHEN = (process.env.HOEHEN || '1.7,8').split(',').map(Number);
const server = await starte({ port: PORT, leise: true, optionen: { zombies_grund: 0, zombies_je_spieler: 0, horde_je_spieler: 0, zeit_start: 13, zeit_anhalten: true } });
const chrome = await chromeStarten({ port: PORT + 20, groesse: '1280,720' });
try {
  for (const boden of BODEN) {
    const A = await tabOeffnen(chrome.port, `http://127.0.0.1:${PORT}/index.html?auto=1&name=Pia&sprache=aus&boden=${boden}${process.env.LAUB ? '&laub=' + process.env.LAUB : ''}`, { breite: 1280, hoehe: 720 });
    await A.warteBis('window.__bereit === true && !!window.__z3d.netz.id', 300000);
    const r = [...SpielRaum.alle][0], la = r.lauf.get(await A.ev('__z3d.netz.id'));
    r.zombies.nachschubAn = false; r.zombies.liste.clear(); la.schutzT = 1e9;
    await A.ev("__z3d.szene.qualitaetSetzen('hoch')"); await A.warteBis('__z3d.fps > 1', 120000);
    const frames = (n = 3) => A.ev(`(async () => { for (let i = 0; i < ${n}; i++) await new Promise(r => requestAnimationFrame(r)); return 1; })()`);
    la.x = O.x - O.dx * 16; la.z = O.z - O.dz * 16; la.ebene = 0; la.queue.length = 0; await sleep(4000);
    for (const h of HOEHEN) {
      await A.ev(`(() => { const T = __z3d, c = T.szene.kamera, g = T.gelaende, bx = ${O.x} - ${O.dx} * ${h > 3 ? 12 : 8}, bz = ${O.z} - ${O.dz} * ${h > 3 ? 12 : 8}; T.kameraFrei = true;
        c.position.set(bx, g.terrainAn(bx, bz) + ${h}, bz); c.lookAt(${O.x} + ${O.dx} * 14, g.terrainAn(${O.x}, ${O.z}) + ${h > 3 ? -2 : 0.6}, ${O.z} + ${O.dz} * 14); T.szene.scene.fog.near = 300; T.szene.scene.fog.far = 600; })()`);
      await sleep(3500); await frames(6);
      const f = path.join(DIR, `laub_${boden}_${String(h).replace('.', '_')}m.png`); await A.shot(f); console.log('Bild', f);
    }
    console.log(boden, 'Fehler:', JSON.stringify(A.fehler.slice(0, 8)), JSON.stringify(A.logs?.filter?.(l => /Laub|laub|shader|GL/i.test(l)).slice(0, 5)));
    await A.schliessen();
  }
} finally { chrome.beenden(); await server.gracefullyShutdown?.(false).catch(() => {}); process.exit(0); }

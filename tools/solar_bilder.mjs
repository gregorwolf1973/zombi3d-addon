// Prüfbilder Solarmodule (freie Kamera über Wohn- und Gewerbegebiet). Aufruf: node tools/solar_bilder.mjs   Umgebung: BILD_DIR, PORT, NUR
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { chromeStarten, tabOeffnen } from './cdp.mjs';
import { starte } from '../zombi3d/server/index.mjs';
import { SpielRaum } from '../zombi3d/server/raum.mjs';
const hier = path.dirname(fileURLToPath(import.meta.url));
const DIR = process.env.BILD_DIR || path.join(hier, '..', '..', 'zombi3d-quellen', 'solar'), PORT = +(process.env.PORT || 3170), NUR = process.env.NUR?.split(',') ?? null;
fs.mkdirSync(DIR, { recursive: true });
const sleep = ms => new Promise(r => setTimeout(r, ms));
const ORTE = JSON.parse(process.env.ORTE || 'null') ?? {
  wohn1: { x: -261, z: -235, hoch: 20, abst: 42, text: 'Wohngebiet West' },
  wohn2: { x: 297, z: 250, hoch: 16, abst: 34, text: 'Wohngebiet Ost' },
  flach1: { x: -178, z: -106, hoch: 28, abst: 55, text: 'Flachdächer' },
  flach2: { x: -379, z: -335, hoch: 30, abst: 60, text: 'Gewerbe' },
};
const server = await starte({ port: PORT, leise: true, optionen: { zombies_grund: 0, zombies_je_spieler: 0, horde_je_spieler: 0, zeit_start: 13, zeit_anhalten: true } });
const chrome = await chromeStarten({ port: PORT + 20, groesse: '1280,720' });
try {
  const A = await tabOeffnen(chrome.port, `http://127.0.0.1:${PORT}/index.html?auto=1&name=Pia&sprache=aus`, { breite: 1280, hoehe: 720 });
  await A.warteBis('window.__bereit === true && !!window.__z3d.netz.id', 300000);
  const r = [...SpielRaum.alle][0], la = r.lauf.get(await A.ev('__z3d.netz.id'));
  r.zombies.nachschubAn = false; r.zombies.liste.clear(); la.schutzT = 1e9;
  await A.ev("__z3d.szene.qualitaetSetzen('hoch')"); await A.warteBis('__z3d.fps > 1', 120000);
  const frames = (n = 3) => A.ev(`(async () => { for (let i = 0; i < ${n}; i++) await new Promise(r => requestAnimationFrame(r)); return 1; })()`);
  for (const [n, o] of Object.entries(ORTE)) {
    if (NUR && !NUR.includes(n)) continue;
    la.x = o.px ?? o.x; la.z = o.pz ?? o.z; la.ebene = 0; la.queue.length = 0;   // Kacheln um den Ort laden lassen
    await sleep(3500);
    await A.ev(`(() => { const T = __z3d, c = T.szene.kamera, y = T.gelaende.terrainAn(${o.x}, ${o.z}); T.kameraFrei = true; c.position.set(${o.x}, y + ${o.hoch}, ${o.z} + ${o.abst}); c.lookAt(${o.x}, y + 4, ${o.z}); T.szene.scene.fog.near = 400; T.szene.scene.fog.far = 700; })()`);
    await sleep(2500); if (process.env.OHNE) await A.ev("__z3d.szene.scene.traverse(o => { if (o.name === 'solar') o.visible = false; })"); await frames(5);
    await A.shot(path.join(DIR, n + '.png')); console.log('Bild', n, o.text);
  }
  console.log('Fehler:', JSON.stringify(A.fehler.slice(0, 8)));
} finally { chrome.beenden(); await server.gracefullyShutdown?.(false).catch(() => {}); process.exit(0); }

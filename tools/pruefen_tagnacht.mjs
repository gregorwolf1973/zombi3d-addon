// Sichtprüfung Tag und Nacht (0.24.0): Bilder zu 15:00, 20:30, 21:45, 2:00, 6:30 (+ Lampe nachts) und Abgleich Uhr Client ↔ Server.
// Aufruf: node tools/pruefen_tagnacht.mjs   (Bilder nach FIG_DIR, Standard bilder_tagnacht/; Server Port 2751, Chrome 3751)
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { chromeStarten, tabOeffnen } from './cdp.mjs';
import { starte } from '../zombi3d/server/index.mjs';
import { SpielRaum } from '../zombi3d/server/raum.mjs';

const hier = path.dirname(fileURLToPath(import.meta.url));
const DIR = process.env.FIG_DIR || path.join(hier, '..', 'bilder_tagnacht'); fs.mkdirSync(DIR, { recursive: true });
const PORT = +(process.env.PORT || 2751), CDP = PORT + 1000, sleep = ms => new Promise(r => setTimeout(r, ms));
const server = await starte({ port: PORT, leise: true, optionen: { zombies_grund: 6, zombies_je_spieler: 0, horde_je_spieler: 0 } });
const chrome = await chromeStarten({ port: CDP });
const offen = (await import('../zombi3d/tests/hilfe.mjs')).offenerPlatz(14);
let fehler = [];
try {
  const A = await tabOeffnen(chrome.port, `http://127.0.0.1:${PORT}/index.html?auto=1&name=susi&figur=susi`);
  await A.warteBis('window.__bereit === true && !!window.__z3d.netz.id', 240000);
  const r = [...SpielRaum.alle][0], la = r.lauf.get(await A.ev('__z3d.netz.id'));
  r.zombies.nachschubAn = false; la.schutzT = 9999; la.inv.hinzu('taschenlampe', 1); la.lp = 100; la.x = offen.x; la.z = offen.z; la.blick = Math.PI;
  await A.ev("__z3d.szene.qualitaetSetzen('mittel')"); await A.rufe('Emulation.setDeviceMetricsOverride', { width: 1280, height: 720, deviceScaleFactor: 1, mobile: false });
  await A.warteBis('__z3d.fps > 1', 120000);
  const frames = (n = 3) => A.ev(`(async () => { for (let i = 0; i < ${n}; i++) await new Promise(r => requestAnimationFrame(r)); return 1; })()`);
  // Uhr: Server-Stand kommt an (Beitritt) und stimmt mit der Serveruhr überein
  const sv = r.zeit.stunde(), cl = await A.ev('__z3d.tagNacht.stunde()');
  console.log(`Uhr Server ${sv.toFixed(3)} Client ${cl.toFixed(3)} (Startzeit 15)`, Math.abs(sv - cl) < 0.05 ? 'OK' : 'ABWEICHUNG');
  console.log('HUD-Uhr:', await A.ev("document.getElementById('uhr').textContent + ' hidden=' + document.getElementById('uhr').hidden"));
  // Zombies zur Szene: ein paar vor dem Spieler
  const z0 = r.zombies; z0.liste.clear();
  for (const [dx, dz] of [[-7, -9], [4, -12], [10, -7]]) { const zo = z0.spawn(la.x + dx, la.z + dz, 0); zo.steht = true; zo.wechsel = 999; zo.blick = 0; }
  for (const [name, h, lampe] of [['1500', 15], ['2030', 20.5], ['2107', 21.1], ['2145', 21.75], ['0200', 2], ['0200_lampe', 2, true], ['0630', 6.5]]) {
    await A.ev(`__z3d.tagNacht.festsetzen(${h})`); la.lampe = !!lampe; await sleep(900); await frames(4);
    await A.shot(path.join(DIR, `${name}.png`)); console.log('Bild', name, await A.ev("document.getElementById('uhr').textContent"));
  }
  fehler.push(...A.fehler.slice(0, 8));
  await A.schliessen();
} finally { chrome.beenden(); server.close?.(); }
console.log('Browser-Fehler:', fehler.length ? fehler : 'keine');
process.exit(0);

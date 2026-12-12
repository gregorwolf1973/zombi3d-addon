// Sichtprüfung Windrichtung des Rauchs (11.12., Gregor: „einige Rauchwolken ziehen nach rechts, andere nach links“ am Schießstand mit Wind):
// Wind 3 m/s quer (im Bild nach rechts) wie am Stand, links eine Rauchgranate, rechts ein Einschlag mit Dunstfahne; Bilder nach 3, 8 und 15 s.
// Aufruf: PRAEFIX=vorher_ WURZEL=<alter Stand> node tools/pruefen_windrichtung.mjs   (Bilder nach FIG_DIR; Server Port 2837, Chrome 3837)
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { chromeStarten, tabOeffnen } from './cdp.mjs';

const WURZEL = process.env.WURZEL || path.join(path.dirname(fileURLToPath(import.meta.url)), '..');
const DIR = process.env.FIG_DIR || path.join(os.tmpdir(), 'zombi3d-wind'); fs.mkdirSync(DIR, { recursive: true });
const PORT = +(process.env.PORT || 2837), CDP = PORT + 1000, sleep = ms => new Promise(r => setTimeout(r, ms)), VOR = process.env.PRAEFIX || '';
const { starte } = await import(path.join(WURZEL, 'zombi3d/server/index.mjs')), { SpielRaum } = await import(path.join(WURZEL, 'zombi3d/server/raum.mjs'));
const { offenerPlatz } = await import(path.join(WURZEL, 'zombi3d/tests/hilfe.mjs'));
const server = await starte({ port: PORT, leise: true, optionen: { zombies_grund: 0, zombies_je_spieler: 0, horde_je_spieler: 0, menschen: 0 } });
const chrome = await chromeStarten({ port: CDP, groesse: '960,540' });
try {
  const A = await tabOeffnen(chrome.port, `http://127.0.0.1:${PORT}/index.html?auto=1&name=susi&figur=susi&sprache=aus`, { breite: 960, hoehe: 540 });
  await A.warteBis('window.__bereit === true && !!window.__z3d.netz.id && !!window.__z3d.fahrK && !!window.__z3d.truemmer', 240000);
  const id = await A.ev('__z3d.netz.id'), r = [...SpielRaum.alle].find(q => q.lauf.has(id)), la = r.lauf.get(id), welt = r.welt;
  r.zombies.nachschubAn = false; r.zombies.liste.clear(); la.schutzT = 9999;
  await A.ev("__z3d.szene.qualitaetSetzen('mittel')"); await A.warteBis('__z3d.fps > 1', 120000);
  await A.ev(`(() => { let s = document.head.appendChild(document.createElement('style')); s.textContent = 'body > *:not(canvas) { visibility: hidden !important }'; })()`);
  const o = offenerPlatz(18), y = welt.gelaende.terrainAn(o.x, o.z);
  la.x = o.x; la.z = o.z - 40; la.queue.length = 0; await sleep(1500);
  await A.ev(`__z3d.tagNacht.festsetzen(13)`);
  // Blick nach +z: im Bild rechts = −x. Wind wie am Stand (3 m/s) nach rechts
  await A.ev(`import('./wind.mjs').then(m => { m.windSetzen(-3, 0); m.wind.duenner = 0.03; return 1; })`);
  await A.ev(`(() => { const z = __z3d; z.kameraFrei = true; z.szene.kamera.position.set(${o.x}, ${y + 3}, ${o.z - 38}); z.szene.kamera.lookAt(${o.x}, ${y + 5}, ${o.z}); })()`);
  await A.ev(`(() => { const z = __z3d; z.fahrK.rauch.nebel([${o.x + 10}, ${y}, ${o.z}]); z.truemmer.einschlag([${o.x - 6}, ${y}, ${o.z}], 2, 7); return 1; })()`);
  let t = 0;
  for (const s of [3, 8, 15]) { await sleep((s - t) * 1000); t = s; await A.shot(path.join(DIR, `${VOR}${s}s.png`)); }
  console.log('Ordner', DIR);
} finally { chrome.beenden?.(); await server.gracefullyShutdown?.(false).catch(() => {}); process.exit(0); }

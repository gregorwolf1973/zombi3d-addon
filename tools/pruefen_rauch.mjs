// Sichtprüfung Rauch am Tag (0.99.25, Gregor: „Tagsüber muss der Rauch wieder undurchsichtiger werden, teilweise schwarze bzw. dunkle Schwaden“):
// Rauchgranate, brennendes Wrack, Einschlag mit Explosion und Kanonenrauch nebeneinander, mittags und abends, Kamera fest.
// Aufruf: PRAEFIX=vorher_ node tools/pruefen_rauch.mjs   (Bilder nach FIG_DIR, Standard <scratch>/rauch; Server Port 2833, Chrome 3833)
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { chromeStarten, tabOeffnen } from './cdp.mjs';

const WURZEL = process.env.WURZEL || path.join(path.dirname(fileURLToPath(import.meta.url)), '..');
const DIR = process.env.FIG_DIR || path.join(os.tmpdir(), 'zombi3d-rauch'); fs.mkdirSync(DIR, { recursive: true });
const PORT = +(process.env.PORT || 2833), CDP = PORT + 1000, sleep = ms => new Promise(r => setTimeout(r, ms)), VOR = process.env.PRAEFIX || '';
const { starte } = await import(path.join(WURZEL, 'zombi3d/server/index.mjs')), { SpielRaum } = await import(path.join(WURZEL, 'zombi3d/server/raum.mjs'));
const { offenerPlatz } = await import(path.join(WURZEL, 'zombi3d/tests/hilfe.mjs'));
const server = await starte({ port: PORT, leise: true, optionen: { zombies_grund: 0, zombies_je_spieler: 0, horde_je_spieler: 0, menschen: 0 } });
const chrome = await chromeStarten({ port: CDP, groesse: '960,540' });
try {
  const A = await tabOeffnen(chrome.port, `http://127.0.0.1:${PORT}/index.html?auto=1&name=susi&figur=susi&sprache=aus`, { breite: 960, hoehe: 540 });
  await A.warteBis('window.__bereit === true && !!window.__z3d.netz.id && !!window.__z3d.fahrK', 240000);
  const id = await A.ev('__z3d.netz.id'), r = [...SpielRaum.alle].find(q => q.lauf.has(id)), la = r.lauf.get(id), welt = r.welt;
  r.zombies.nachschubAn = false; r.zombies.liste.clear(); la.schutzT = 9999;
  await A.ev("__z3d.szene.qualitaetSetzen('mittel')"); await A.warteBis('__z3d.fps > 1', 120000);
  await A.ev(`(() => { let s = document.head.appendChild(document.createElement('style')); s.textContent = 'body > *:not(canvas) { visibility: hidden !important }'; })()`);
  const o = offenerPlatz(15), gy = (x, z) => welt.gelaende.terrainAn(x, z), y = gy(o.x, o.z);
  la.x = o.x + 2; la.z = o.z - 26; la.queue.length = 0; await sleep(1500);
  const kamera = (p, q) => A.ev(`(() => { const z = __z3d; z.kameraFrei = true; z.szene.kamera.position.set(${p}); z.szene.kamera.lookAt(${q}); })()`);
  const quellen = () => A.ev(`(() => { const R = __z3d.fahrK.rauch, y = ${y};
    R.nebel([${o.x - 9}, y, ${o.z}]);
    R.braende.start(9999, ${o.x}, y, ${o.z + 1}, 0.4, 4.5, 1.8, 0);
    R.pool.boden = y; R.pool.einschlag([${o.x + 9}, y, ${o.z}]); R.pool.explosion([${o.x + 9}, y + 0.6, ${o.z}], true);
    R.pool.muendung([${o.x + 15}, y + 2.3, ${o.z - 4}], [-0.7, 0.05, 0.7], y); return 1; })()`);
  for (const [h, name] of [[13, 'mittag'], [18.5, 'abend']]) {
    await A.ev(`__z3d.tagNacht.festsetzen(${h})`); await kamera([o.x + 1, y + 2.2, o.z - 24], [o.x + 1, y + 3, o.z]);
    await quellen(); await sleep(2500); await A.shot(path.join(DIR, `${VOR}${name}_2s.png`)); await sleep(4000); await A.shot(path.join(DIR, `${VOR}${name}_6s.png`));
    console.log('Bild', VOR + name, 'Teilchen', await A.ev('__z3d.fahrK.rauch.pool.aktiv()'));
    await A.ev('(() => { const R = __z3d.fahrK.rauch; R.braende.stopp(9999); R.nebelListe.length = 0; for (const q of R.pool.p) q.an = false; })()'); await sleep(500);
  }
  console.log('Ordner', DIR);
} finally { chrome.beenden?.(); await server.gracefullyShutdown?.(false).catch(() => {}); process.exit(0); }

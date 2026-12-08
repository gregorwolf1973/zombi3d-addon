// Prüfwerkzeug Optik (0.26.1): Möbel in mehreren Räumen (Tag, Nacht ohne/mit Lampe), Eckkarte in allen Zoomstufen (PC, Handy quer/hoch) und
// plattgewalzte Fahrzeuge aus mehreren Winkeln; misst Zeichenaufrufe, Dreiecke und Bildzeit.
// Aufruf:  node tools/pruefen_optik.mjs [moebel|messen|karte|autos]   Umgebung: OPT_DIR (Bildordner), OPT_ROOT (anderer Quellstand zum Vergleichen),
// ZUSATZ (Namenszusatz, z. B. _vorher), NUR (Zustände bzw. Ansichten mit Komma), PORT (Vorgabe 2741, Chrome PORT+7000).
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { chromeStarten, tabOeffnen } from './cdp.mjs';

const hier = path.dirname(fileURLToPath(import.meta.url)), ROOT = process.env.OPT_ROOT || path.join(hier, '..');
const von = p => import(pathToFileURL(path.join(ROOT, 'zombi3d', p)).href);
const { starte } = await von('server/index.mjs'), { SpielRaum } = await von('server/raum.mjs');
const MODUS = process.argv[2] || 'moebel', DIR = process.env.OPT_DIR || path.join(hier, '..', 'bilder_optik'), ZUSATZ = process.env.ZUSATZ ?? ''; fs.mkdirSync(DIR, { recursive: true });
const PORT = +(process.env.PORT || 2741), sleep = ms => new Promise(r => setTimeout(r, ms)), NUR = process.env.NUR?.split(',') ?? null;
const server = await starte({ port: PORT, leise: true, optionen: { zombies_grund: 0, zombies_je_spieler: 0, horde_je_spieler: 0, zeit_start: 13, zeit_anhalten: true } });
const chrome = await chromeStarten({ port: PORT + 7000, flags: MODUS === 'messen' ? ['--disable-gpu-vsync', '--disable-frame-rate-limit'] : [] });
let A;
try {
  A = await tabOeffnen(chrome.port, `http://127.0.0.1:${PORT}/index.html?auto=1&name=Pia`);
  await A.warteBis('window.__bereit === true && !!window.__z3d.netz.id', 300000);
  const r = [...SpielRaum.alle][0], la = r.lauf.get(await A.ev('__z3d.netz.id')), inn = r.welt.innen, kol = r.welt.kollision;
  r.zombies.nachschubAn = false; r.zombies.liste.clear(); la.schutzT = 1e9;
  const bild = (b, h, extra = {}) => A.rufe('Emulation.setDeviceMetricsOverride', { width: b, height: h, deviceScaleFactor: 1, mobile: false, ...extra });
  await A.ev("__z3d.szene.qualitaetSetzen('mittel')"); await bild(1280, 720);
  await A.warteBis('__z3d.fps > 1', 120000);
  const frames = (n = 3) => A.ev(`(async () => { for (let i = 0; i < ${n}; i++) await new Promise(r => requestAnimationFrame(r)); return 1; })()`);
  const shot = n => A.shot(path.join(DIR, n + ZUSATZ + '.png'));
  const messen = sek => A.ev(`(async () => { const d = [], i = __z3d.szene.renderer.info; i.autoReset = false; let t = performance.now(), calls = 0, tris = 0, n = 0; const ende = t + ${sek} * 1000;
    await new Promise(ok => { const h = () => { const j = performance.now(); d.push(j - t); t = j; calls += i.render.calls; tris += i.render.triangles; i.reset(); n++; if (j > ende) ok(); else requestAnimationFrame(h); }; i.reset(); requestAnimationFrame(h); });
    i.autoReset = true; d.shift(); d.sort((a, b) => a - b); const q = p => +d[Math.min(d.length - 1, Math.floor(d.length * p))].toFixed(2);
    return { median: q(0.5), p95: q(0.95), aufrufe: Math.round(calls / n), dreiecke: Math.round(tris / n), programme: i.programs.length }; })()`);
  const teil = await import(pathToFileURL(path.join(hier, 'pruefen_optik_teile.mjs')).href);
  const tab = name => tabOeffnen(chrome.port, `http://127.0.0.1:${PORT}/index.html?auto=1&name=${name}`);
  await teil[MODUS]({ A, r, la, inn, kol, bild, frames, shot, messen, sleep, NUR, DIR, von, tab });
  console.log('Fehler:', JSON.stringify(A.fehler.slice(0, 8)));
} finally { chrome.beenden(); await server.gracefullyShutdown?.(false).catch(() => {}); process.exit(0); }

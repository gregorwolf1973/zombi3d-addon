// Bildzeit-Messung mit 13 und 40 künstlichen Zombies (Software-Renderer, nur relativer Vergleich sinnvoll). Server Port 2599, Chrome Port 9599.
// Aufruf:  node tools/pruefen_fps.mjs [Wurzel-des-Repos]   (Standard: dieses Repo; für „alt“ ein Worktree mit ASSET_DIR=…/assets)
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { chromeStarten, tabOeffnen } from './cdp.mjs';

const hier = path.dirname(fileURLToPath(import.meta.url)), wurzel = path.resolve(process.argv[2] || path.join(hier, '..')), sleep = ms => new Promise(r => setTimeout(r, ms));
const { starte } = await import(pathToFileURL(path.join(wurzel, 'zombi3d/server/index.mjs')).href), { SpielRaum } = await import(pathToFileURL(path.join(wurzel, 'zombi3d/server/raum.mjs')).href);
const { offenerPlatz } = await import(pathToFileURL(path.join(wurzel, 'zombi3d/tests/hilfe.mjs')).href);
const server = await starte({ port: 2599, leise: true, optionen: { zombies_grund: 0, zombies_je_spieler: 0, horde_je_spieler: 0 } });
const chrome = await chromeStarten({ port: 9599 });
try {
  const A = await tabOeffnen(chrome.port, 'http://127.0.0.1:2599/index.html?auto=1&name=Messung');
  await A.warteBis('window.__bereit === true && !!window.__z3d.netz.id', 300000);
  const r = [...SpielRaum.alle][0], la = r.lauf.get(await A.ev('__z3d.netz.id')), o = offenerPlatz(16);
  r.zombies.nachschubAn = false; r.zombies.liste.clear(); la.schutzT = 9999; la.x = o.x; la.z = o.z; la.blick = Math.PI;
  await A.ev("__z3d.szene.qualitaetSetzen('mittel')"); await A.rufe('Emulation.setDeviceMetricsOverride', { width: 1280, height: 720, deviceScaleFactor: 1, mobile: false });
  await A.warteBis('__z3d.fps > 1', 120000);
  const aus = {};
  for (const n of [0, 13, 40]) {
    await A.ev(`__z3d.probeSetzen(${n})`); await sleep(6000);
    const messungen = []; for (let i = 0; i < 6; i++) { await sleep(2500); messungen.push(await A.ev('({ bildMs: __z3d.perf.bild, zombiesMs: __z3d.perf.zd, fps: __z3d.fps, tris: __z3d.szene.renderer.info.render.triangles, calls: __z3d.szene.renderer.info.render.calls })')); }
    const mittel = k => +(messungen.reduce((s, m) => s + m[k], 0) / messungen.length).toFixed(1);
    aus[n] = { bildMs: mittel('bildMs'), zombiesMs: mittel('zombiesMs'), fps: mittel('fps'), tris: mittel('tris'), calls: mittel('calls') };
  }
  console.log(JSON.stringify({ wurzel, ...aus }));
} finally { chrome.beenden(); server.close?.(); process.exit(0); }

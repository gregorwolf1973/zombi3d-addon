// Sichtprüfung Gretas Gesicht im Spiel (0.35.1): Spielentfernung (Verfolgerkamera) bei Tag und Nacht, dazu Nahaufnahmen der Kamera.
// Aufruf: node tools/pruefen_greta_gesicht.mjs <bilderordner> <vorsatz>    (Server Port 2672, Chrome 9672). Ergebnis: <vorsatz>_spiel_tag.png usw. Nahaufnahmen ohne Spiel: tools/echt/greta_ansicht.mjs
import fs from 'node:fs'; import path from 'node:path';
import { chromeStarten, tabOeffnen } from './cdp.mjs';
import { starte } from '../zombi3d/server/index.mjs';
import { SpielRaum } from '../zombi3d/server/raum.mjs';
import { offenerPlatz } from '../zombi3d/tests/hilfe.mjs';
const [DIR, VOR = 'greta'] = process.argv.slice(2); fs.mkdirSync(DIR, { recursive: true });
const PORT = 2672, CDP = 9672, sleep = ms => new Promise(r => setTimeout(r, ms));
const server = await starte({ port: PORT, leise: true, optionen: { zombies_grund: 0, zombies_je_spieler: 0, horde_je_spieler: 0 } });
const chrome = await chromeStarten({ port: CDP });
try {
  const A = await tabOeffnen(chrome.port, `http://127.0.0.1:${PORT}/index.html?auto=1&name=Anna&figur=greta&sprache=aus`, { breite: 1280, hoehe: 720 });
  if (!await A.warteBis('window.__bereit === true && !!window.__z3d.netz.id', 180000)) throw new Error('Start: ' + A.fehler.slice(0, 3));
  const r = [...SpielRaum.alle].at(-1), la = r.lauf.get(await A.ev('__z3d.netz.id')), o = offenerPlatz(16);
  r.zombies.nachschubAn = false; r.zombies.liste.clear(); Object.assign(la, { schutzT: 9999, lp: 100, x: o.x, z: o.z, blick: Math.PI });
  await A.ev("__z3d.szene.qualitaetSetzen('mittel')"); await A.warteBis('__z3d.fps > 1', 120000); await sleep(2500);
  for (const [name, stunde] of [['tag', 13], ['nacht', 23.5]]) {
    await A.ev(`__z3d.tagNacht.festsetzen(${stunde})`); await sleep(2500);
    const s = await A.rufe('Page.captureScreenshot', { format: 'png', clip: { x: 440, y: 160, width: 400, height: 400, scale: 2 } }); fs.writeFileSync(path.join(DIR, `${VOR}_spiel_${name}.png`), Buffer.from(s.result.data, 'base64'));
  }
  console.log('Fehler:', JSON.stringify(A.fehler.slice(0, 5)));
} finally { chrome.beenden(); await server.gracefullyShutdown(false).catch(() => {}); process.exit(0); }

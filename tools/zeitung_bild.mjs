// Prüfbild Zeitungen an Fenstern (client/kriegsschaden.mjs, Gefecht). Aufruf: node tools/zeitung_bild.mjs
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { chromeStarten, tabOeffnen } from './cdp.mjs';
import { starte } from '../zombi3d/server/index.mjs';
import { SpielRaum } from '../zombi3d/server/raum.mjs';
const hier = path.dirname(fileURLToPath(import.meta.url));
const DIR = process.env.BILD_DIR || path.join(hier, '..', '..', 'zombi3d-quellen', 'abwechslung'), PORT = +(process.env.PORT || 3250);
fs.mkdirSync(DIR, { recursive: true });
const sleep = ms => new Promise(r => setTimeout(r, ms));
const ABST = { plane: [4.5, 1.4], gross: [11, 2.2], laterne: [4, 1.9], aufsteller: [3.2, 1.5], litfass: [5, 1.8] };
const server = await starte({ port: PORT, leise: true, optionen: { spielart: 'gefecht', zombies_grund: 0, zombies_je_spieler: 0, horde_je_spieler: 0, menschen: 0, bots: 0, zeit_start: 13, zeit_anhalten: true } });
const chrome = await chromeStarten({ port: PORT + 20, groesse: '1280,720' });
try {
  const A = await tabOeffnen(chrome.port, `http://127.0.0.1:${PORT}/index.html?auto=1&name=Pia&sprache=aus&zeit=13:00&wetter=aus`, { breite: 1280, hoehe: 720 });
  await A.warteBis('window.__bereit === true && !!window.__z3d.netz.id', 300000);
  const r = [...SpielRaum.alle][0], la = r.lauf.get(await A.ev('__z3d.netz.id'));
  r.zombies.nachschubAn = false; r.zombies.liste.clear(); la.schutzT = 1e9; if (r.gegner) r.gegner.t = 1e9;
  await A.ev("__z3d.szene.qualitaetSetzen('hoch')"); await A.warteBis('__z3d.fps > 1', 120000);
  r.einst.truppen.grund = 0; r.einst.truppen.jeSpieler = 0;
  const vorher = JSON.parse(JSON.stringify(r.einst)); r.einst.truppen.linie = 90; r.einstellungenGeaendert(vorher);
  await A.warteBis('__z3d.kriegsschaden.front?.d === 90', 30000).catch(() => {});
  await A.warteBis('(__z3d.kriegsschaden?.brettOrte ?? []).some(o => o.art === 4)', 90000).catch(() => {});
  const orte = JSON.parse(await A.ev(`JSON.stringify((__z3d.kriegsschaden?.brettOrte ?? []).filter(o => o.art === 4))`));
  console.log('Zeitungsfenster', orte.length);
  const haeuser = []; for (const o of orte) if (!haeuser.some(h => Math.hypot(h.x - o.x, h.z - o.z) < 25)) haeuser.push(o);
  for (const [n, o] of haeuser.slice(0, 3).entries()) {
    const nx = Math.sin(o.yaw), nz = Math.cos(o.yaw); la.x = o.x + nx * 8; la.z = o.z + nz * 8; la.ebene = 0; la.queue.length = 0; await sleep(4500);
    for (const [d, name] of [[3.5, 'nah'], [12, 'weit']]) {
      await A.ev(`(() => { const T = __z3d, c = T.szene.kamera; T.kameraFrei = true; c.position.set(${o.x + nx * d + nz * d * 0.3}, ${o.y + 0.7 + d * 0.1}, ${o.z + nz * d - nx * d * 0.3}); c.lookAt(${o.x}, ${o.y + 0.7}, ${o.z}); })()`);
      await sleep(2000); await A.shot(path.join(DIR, `zeitung_${n}_${name}.png`)); console.log('Bild', n, name, Math.round(o.x), Math.round(o.z));
    }
  }
  console.log('Fehler:', JSON.stringify(A.fehler.slice(0, 8)));
} finally { chrome.beenden(); await server.gracefullyShutdown?.(false).catch(() => {}); process.exit(0); }

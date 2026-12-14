// Prüfbilder Werbung (client/werbung.mjs): je Art ein Standort, Kamera vor dem Plakat. Aufruf: node tools/werbung_bilder.mjs   Umgebung: BILD_DIR, PORT, KRIEG=1 (Gefecht)
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { chromeStarten, tabOeffnen } from './cdp.mjs';
import { starte } from '../zombi3d/server/index.mjs';
import { SpielRaum } from '../zombi3d/server/raum.mjs';
const hier = path.dirname(fileURLToPath(import.meta.url));
const DIR = process.env.BILD_DIR || path.join(hier, '..', '..', 'zombi3d-quellen', 'abwechslung'), PORT = +(process.env.PORT || 3250), KRIEG = !!process.env.KRIEG;
fs.mkdirSync(DIR, { recursive: true });
const sleep = ms => new Promise(r => setTimeout(r, ms));
const ABST = { plane: [4.5, 1.4], gross: [11, 2.2], laterne: [4, 1.9], aufsteller: [3.2, 1.5], litfass: [5, 1.8] };
const server = await starte({ port: PORT, leise: true, optionen: { ...(KRIEG ? { spielart: 'gefecht' } : {}), zombies_grund: 0, zombies_je_spieler: 0, horde_je_spieler: 0, menschen: 0, bots: 0, zeit_start: 13, zeit_anhalten: true } });
const chrome = await chromeStarten({ port: PORT + 20, groesse: '1280,720' });
try {
  const A = await tabOeffnen(chrome.port, `http://127.0.0.1:${PORT}/index.html?auto=1&name=Pia&sprache=aus&zeit=13:00&wetter=aus`, { breite: 1280, hoehe: 720 });
  await A.warteBis('window.__bereit === true && !!window.__z3d.netz.id', 300000);
  const r = [...SpielRaum.alle][0], la = r.lauf.get(await A.ev('__z3d.netz.id'));
  r.zombies.nachschubAn = false; r.zombies.liste.clear(); la.schutzT = 1e9; if (r.gegner) r.gegner.t = 1e9;
  await A.ev("__z3d.szene.qualitaetSetzen('hoch')"); await A.warteBis('__z3d.fps > 1', 120000);
  console.log('Zahl', await A.ev('JSON.stringify(__z3d.werbung.zahl)'));
  const orte = JSON.parse(await A.ev(`JSON.stringify((() => { const aus = {}; for (const l of __z3d.werbung.je.values()) for (const o of l) if (!aus[o.art] || Math.abs(o.x) + Math.abs(o.z) < Math.abs(aus[o.art].x) + Math.abs(aus[o.art].z)) aus[o.art] = o; return aus; })())`));
  for (const [art, o] of Object.entries(orte)) {
    la.x = o.x + (o.nx ?? 0) * 6; la.z = o.z + (o.nz ?? 1) * 6; la.ebene = 0; la.queue.length = 0; await sleep(4500);
    const [d, h] = ABST[art], nx = o.nx ?? 0.7, nz = o.nz ?? 0.7;
    await A.ev(`(() => { const T = __z3d, c = T.szene.kamera, y = T.gelaende.terrainAn(${o.x}, ${o.z}); T.kameraFrei = true; c.position.set(${o.x + nx * d + nz * d * 0.25}, y + ${h + 0.4}, ${o.z + nz * d - nx * d * 0.25}); c.lookAt(${o.x}, y + ${h}, ${o.z}); })()`);
    await sleep(2500); await A.shot(path.join(DIR, `werbung_${art}${KRIEG ? '_krieg' : ''}.png`)); console.log('Bild', art, Math.round(o.x), Math.round(o.z));
  }
  console.log('Fehler:', JSON.stringify(A.fehler.slice(0, 8)));
} finally { chrome.beenden(); await server.gracefullyShutdown?.(false).catch(() => {}); process.exit(0); }

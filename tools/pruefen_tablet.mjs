// Sichtprüfung Paket 3 (Gregor 7.12.: „Wenn ich das Tablet quer halte, ist die obere Menüleiste unübersichtlich und kollidiert mit der Uhrzeit. Die Bedienknöpfe z. B.
// Karte groß könntest du unterhalb der Karte als kleinen Text anzeigen“): Tablet quer (1180×820 und 1280×800) und hochkant, Gefecht, Touch an.
// Aufruf: PRAEFIX=vorher_ node tools/pruefen_tablet.mjs   (Bilder nach FIG_DIR, Standard <tmp>/zombi3d-tablet; Server Port 2883, Chrome 3883)
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { chromeStarten, tabOeffnen } from './cdp.mjs';

const WURZEL = process.env.WURZEL || path.join(path.dirname(fileURLToPath(import.meta.url)), '..');
const DIR = process.env.FIG_DIR || path.join(os.tmpdir(), 'zombi3d-tablet'); fs.mkdirSync(DIR, { recursive: true });
const PORT = +(process.env.PORT || 2883), sleep = ms => new Promise(r => setTimeout(r, ms)), VOR = process.env.PRAEFIX || '';
const { starte } = await import(path.join(WURZEL, 'zombi3d/server/index.mjs')), { SpielRaum } = await import(path.join(WURZEL, 'zombi3d/server/raum.mjs'));
const server = await starte({ port: PORT, leise: true, optionen: { zombies_grund: 0, zombies_je_spieler: 0, horde_je_spieler: 0, menschen: 0, spielart: 'gefecht' } });
const chrome = await chromeStarten({ port: PORT + 1000, groesse: '1280,820' });
try {
  const A = await tabOeffnen(chrome.port, `http://127.0.0.1:${PORT}/index.html?auto=1&name=susi&figur=susi&sprache=aus`, { breite: 1280, hoehe: 820 });
  await A.warteBis('window.__bereit === true && !!window.__z3d.netz.id', 240000);
  const id = await A.ev('__z3d.netz.id'), r = [...SpielRaum.alle].find(q => q.lauf.has(id)), la = r.lauf.get(id); la.schutzT = 9999;
  await A.ev("__z3d.szene.qualitaetSetzen('niedrig'); __z3d.tagNacht.festsetzen(13)");
  for (const [b, h, name] of [[1180, 820, 'quer_1180'], [1280, 800, 'quer_1280'], [820, 1180, 'hoch_820']]) {
    await A.rufe('Emulation.setDeviceMetricsOverride', { width: b, height: h, deviceScaleFactor: 1, mobile: true }); await A.touchAn(); await A.ev('__z3d.touch.setzen(true)'); await sleep(1500);
    await A.shot(path.join(DIR, `${VOR}${name}.png`));
    if (name === 'quer_1180') { await A.ev("__z3d.minikarte.umschalten(true)"); await sleep(1200); await A.shot(path.join(DIR, `${VOR}${name}_karte.png`)); await A.ev("__z3d.minikarte.umschalten(false)"); await sleep(500); }
  }
  console.log('Ordner', DIR);
} catch (e) { console.log('FEHLER', e?.message ?? e); } finally { chrome.beenden?.(); await server.gracefullyShutdown?.(false).catch(() => {}); process.exit(0); }

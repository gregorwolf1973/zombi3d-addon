// Sichtprüfung der 1,5-km-Karte (0.37.0): startet den Server (Zombies aus), öffnet das Spiel in Headless-Chrome und macht Bilder:
//   uebersicht.png  große Eckkarte (Taste M, kleinste Vergrößerung) beim Rathaus, stadtplatz.png  Ansicht am Rathaus/Markt, fahrt_*.png  Bilder während einer Fahrt quer über die Karte
// Aufruf:  node tools/pruefen_karte_a.mjs [Ordner zombi3d] [Bildordner]    Umgebung: PORT, CDP, STUFE; mit Speicherdeckel laufen lassen (systemd-run … MemoryMax=4G).
import path from 'node:path';
import fs from 'node:fs';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { chromeStarten, tabOeffnen } from './cdp.mjs';

const hier = path.dirname(fileURLToPath(import.meta.url)), APP = path.resolve(process.argv[2] ?? path.join(hier, '..', 'zombi3d')), BILDER = path.resolve(process.argv[3] ?? path.join(hier, '..', 'bilder_karte_a'));
const PORT = Number(process.env.PORT) || 2651, CDP = Number(process.env.CDP) || 9651, STUFE = process.env.STUFE || 'mittel';
const sleep = ms => new Promise(r => setTimeout(r, ms));
const modul = p => import(pathToFileURL(path.join(APP, p)).href);
fs.mkdirSync(BILDER, { recursive: true });

const { starte } = await modul('server/index.mjs'), { SpielRaum } = await modul('server/raum.mjs');
const server = await starte({ port: PORT, leise: true, optionen: { zombies_grund: 0, zombies_je_spieler: 0, horde_je_spieler: 0 } });
const chrome = await chromeStarten({ port: CDP, flags: ['--disable-gpu-vsync'] });
try {
  const A = await tabOeffnen(chrome.port, 'about:blank');
  await A.rufe('Page.navigate', { url: `http://127.0.0.1:${PORT}/index.html?auto=1&name=Sicht&qualitaet=${STUFE}&zeit=11:00` });
  if (!await A.warteBis('window.__bereit === true && !!window.__z3d.netz.id && __z3d.fps > 0', 600000)) throw new Error('lädt nicht: ' + A.fehler.slice(0, 5).join('\n'));
  const r = [...SpielRaum.alle].at(-1), la = r.lauf.get(await A.ev('__z3d.netz.id')); r.zombies.nachschubAn = false; r.zombies.liste.clear();
  const halten = (x, z) => { la.x = x; la.z = z; la.schutzT = 999; la.lp = 100; };
  const warte = async (x, z) => { halten(x, z); await A.warteBis(`Math.hypot(__z3d.netz.vor.x - (${x}), __z3d.netz.vor.z - (${z})) < 3 && !(__z3d.kachelWelt?.fehlt?.())`, 60000); await sleep(2500); halten(x, z); };
  // Stadtplatz: der Ort „rathaus“ (strassen.json) bzw. der Markt
  const st = JSON.parse(fs.readFileSync(path.join(APP, 'client', 'welt', 'strassen.json'), 'utf8')), ort = st.orte.find(o => o.art === 'rathaus') ?? st.orte.find(o => o.art === 'markt') ?? { x: 0, z: 0 };
  await warte(ort.x, ort.z + 14);
  await A.ev(`__z3d.steuerung.yaw = ${Math.PI}`); await sleep(800); await A.shot(path.join(BILDER, 'stadtplatz.png'));
  // Übersicht: große Eckkarte, kleinste Vergrößerung
  await A.ev(`(() => { const m = __z3d.minikarte; if (!m) return; m.umschalten(true); for (let i = 0; i < 6; i++) m.zoomen?.(1); })()`); await sleep(1500); await A.shot(path.join(BILDER, 'uebersicht.png'));
  await A.ev(`__z3d.minikarte?.umschalten(false)`);
  // Fahrt quer über die Karte (20 m/s): Bilder nach 5, 15 und 30 s
  const R = (await modul('gemeinsam/karte.mjs')).rahmen(SpielRaum.welt.meta), a = [R.xw + 80, R.zn + 80], b = [R.xe - 80, R.zs - 80], l = Math.hypot(b[0] - a[0], b[1] - a[1]), w = Math.atan2(b[0] - a[0], b[1] - a[1]);
  const t0 = Date.now(); const fahrt = setInterval(() => { const s = Math.min(l, (Date.now() - t0) / 1000 * 20), x = a[0] + (b[0] - a[0]) * s / l, z = a[1] + (b[1] - a[1]) * s / l; halten(x, z); A.ev(`__z3d.steuerung.yaw = ${w + Math.PI}`).catch(() => {}); }, 50);
  for (const s of [5, 15, 30]) { await sleep(Math.max(0, t0 + s * 1000 - Date.now())); await A.shot(path.join(BILDER, `fahrt_${s}.png`)); }
  clearInterval(fahrt);
  console.log(JSON.stringify({ bilder: fs.readdirSync(BILDER), fehler: A.fehler.slice(0, 6) }));
  await A.schliessen();
} finally { chrome.beenden(); await server.gracefullyShutdown(false).catch(() => {}); }
process.exit(0);

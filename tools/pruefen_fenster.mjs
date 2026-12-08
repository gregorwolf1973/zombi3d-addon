// Sichtprüfung Paket 3 (Gregor 7.12.): Fensterkreuze nur noch bei ~30 % der Häuser; Scheibe von außen zerschossen (Loch) und von innen (ganz heraus).
// Aufruf: node tools/pruefen_fenster.mjs [fensterNr]   (Bilder nach FIG_DIR, Standard <tmp>/zombi3d-fenster; Server Port 2853, Chrome 3853)
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { chromeStarten, tabOeffnen } from './cdp.mjs';

const WURZEL = process.env.WURZEL || path.join(path.dirname(fileURLToPath(import.meta.url)), '..');
const DIR = process.env.FIG_DIR || path.join(os.tmpdir(), 'zombi3d-fenster'); fs.mkdirSync(DIR, { recursive: true });
const PORT = +(process.env.PORT || 2853), sleep = ms => new Promise(r => setTimeout(r, ms));
const { starte } = await import(path.join(WURZEL, 'zombi3d/server/index.mjs')), { SpielRaum } = await import(path.join(WURZEL, 'zombi3d/server/raum.mjs'));
const server = await starte({ port: PORT, leise: true, optionen: { zombies_grund: 0, zombies_je_spieler: 0, horde_je_spieler: 0, menschen: 0 } });
const chrome = await chromeStarten({ port: PORT + 1000, groesse: '960,540' });
try {
  const A = await tabOeffnen(chrome.port, `http://127.0.0.1:${PORT}/index.html?auto=1&name=susi&figur=susi&sprache=aus`, { breite: 960, hoehe: 540 });
  await A.warteBis('window.__bereit === true && !!window.__z3d.netz.id', 240000);
  const id = await A.ev('__z3d.netz.id'), r = [...SpielRaum.alle].find(q => q.lauf.has(id)), la = r.lauf.get(id);
  r.zombies.nachschubAn = false; r.zombies.liste.clear(); la.schutzT = 9999;
  await A.ev("__z3d.szene.qualitaetSetzen('mittel')"); await A.ev('__z3d.tagNacht.festsetzen(13)');
  await A.ev(`(() => { const s = document.head.appendChild(document.createElement('style')); s.textContent = 'body > *:not(canvas) { visibility: hidden !important }'; })()`);
  // ein Erdgeschossfenster nahe dem Start, davor 9 m frei
  const w = await A.ev(`(() => { const z = __z3d, F = z.scheiben.haus.fenster, p = z.szene.kamera.position, nr = ${+(process.argv[2] ?? -1)};
    let best = nr >= 0 ? nr : -1, bd = Infinity; if (best < 0) F.forEach((w, i) => { const d = Math.hypot(w.x - p.x, w.z - p.z); if (d < bd && d > 60 && !w.klein && !z.scheiben.haus.durch?.[i]) { bd = d; best = i; } });
    const w = F[best]; return { i: best, ...w }; })()`);
  const nx = Math.sin(w.yaw), nz = Math.cos(w.yaw), tx = Math.cos(w.yaw), tz = -Math.sin(w.yaw);
  la.x = w.x + nx * 12; la.z = w.z + nz * 12; la.queue.length = 0; await sleep(6000);
  const kamera = () => A.ev(`(() => { const z = __z3d; z.kameraFrei = true; z.szene.kamera.position.set(${w.x + nx * 7 + tx * 1.5}, ${w.y + 0.3}, ${w.z + nz * 7 + tz * 1.5}); z.szene.kamera.lookAt(${w.x}, ${w.y}, ${w.z}); })()`);
  await kamera(); await sleep(2500); await A.shot(path.join(DIR, 'heil.png'));
  await A.ev(`(() => { const k = __z3d.szene.kamera; k.position.set(${w.x + nx * 30}, ${w.y + 6}, ${w.z + nz * 30}); k.lookAt(${w.x}, ${w.y}, ${w.z}); })()`); await sleep(2500); await A.shot(path.join(DIR, 'strasse.png'));
  await kamera(); await sleep(800);
  // Nachbarfenster derselben Wand: eines von außen, eines von innen zerschossen
  const n = await A.ev(`(() => { const z = __z3d, S = z.scheiben, F = S.haus.fenster, w = F[${w.i}];
    const nah = F.map((v, i) => [i, v]).filter(([i, v]) => Math.abs(v.yaw - w.yaw) < 0.05 && Math.hypot(v.x - w.x, v.z - w.z) < 8).map(([i]) => i);
    const sx = Math.sin(w.yaw), sz = Math.cos(w.yaw); let k = 0;
    for (const i of nah) { const v = F[i], aus = [v.x + sx * 6, v.y, v.z + sz * 6], ein = [v.x - sx * 3, v.y, v.z - sz * 3]; if (k++ % 2) S.schuss(ein, aus, false); else S.schuss(aus, ein, false); }
    S.aktualisieren(); return nah.length; })()`);
  await sleep(2500); await A.shot(path.join(DIR, 'zerschossen.png'));
  console.log('Fenster', w.i, 'Nachbarn', n, 'Ordner', DIR);
} catch (e) { console.log('FEHLER', e?.message ?? e); } finally { chrome.beenden?.(); await server.gracefullyShutdown?.(false).catch(() => {}); process.exit(0); }

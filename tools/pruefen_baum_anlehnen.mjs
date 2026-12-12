// Sichtprüfung 11.12. (Gregor: „Bäume sollten entweder auf der Garage liegen oder sie durchbrechen“): Baum neben einer Garage bzw. einem hohen Haus
// zum Gebäude hin fällen (server zerst.baumFaellen) und aus der Ich-Sicht ansehen. Aufruf: node tools/pruefen_baum_anlehnen.mjs (FIG_DIR, Port 2869)
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { chromeStarten, tabOeffnen } from './cdp.mjs';

const WURZEL = process.env.WURZEL || path.join(path.dirname(fileURLToPath(import.meta.url)), '..');
const DIR = process.env.FIG_DIR || path.join(os.tmpdir(), 'zombi3d-baumanlehnen'); fs.mkdirSync(DIR, { recursive: true });
const PORT = +(process.env.PORT || 2869), sleep = ms => new Promise(r => setTimeout(r, ms));
const { starte } = await import(path.join(WURZEL, 'zombi3d/server/index.mjs')), { SpielRaum } = await import(path.join(WURZEL, 'zombi3d/server/raum.mjs'));
const { baumAnlehnen } = await import(path.join(WURZEL, 'zombi3d/gemeinsam/baumanlehnen.mjs'));
const server = await starte({ port: PORT, leise: true, optionen: { zombies_grund: 0, zombies_je_spieler: 0, horde_je_spieler: 0, menschen: 0 } });
const chrome = await chromeStarten({ port: PORT + 1000, groesse: '960,540' });
try {
  const A = await tabOeffnen(chrome.port, `http://127.0.0.1:${PORT}/index.html?auto=1&name=susi&figur=susi&sprache=aus`, { breite: 960, hoehe: 540 });
  await A.warteBis('window.__bereit === true && !!window.__z3d.netz.id', 240000);
  const id = await A.ev('__z3d.netz.id'), r = [...SpielRaum.alle].find(q => q.lauf.has(id)), la = r.lauf.get(id), kol = r.welt.kollision;
  r.zombies.nachschubAn = false; r.zombies.liste.clear(); la.schutzT = 9999;
  await A.ev("__z3d.szene.qualitaetSetzen('mittel')"); await A.ev('__z3d.tagNacht.festsetzen(13)'); await sleep(1500);
  await A.ev(`(() => { const s = document.head.appendChild(document.createElement('style')); s.textContent = 'body > *:not(canvas) { visibility: hidden !important }'; })()`);
  // Kandidaten: Baum mit Gebäude 3–6 m entfernt in einer von 16 Richtungen, nahe am Start
  const fall = { garage: null, wand: null };
  for (let k = 0; k < kol.baeume.length && !(fall.garage && fall.wand); k++) {
    const b = kol.baeume[k]; if (Math.hypot(b[0] - la.x, b[1] - la.z) > 400 || (b[2] ?? 6) < 9) continue;
    for (let j = 0; j < 16; j++) { const w = j * Math.PI / 8, l = baumAnlehnen(kol, k, w); if (!(l.d > 2.5 && l.d < 6)) continue;
      const hoch = Math.hypot(l.d, 1) && l.kipp < Math.asin(Math.min(1, l.d / (b[2] ?? 6))) + 1e-6;   // Spitze an der Wand
      const art = l.kipp > 0.7 && !hoch ? 'garage' : hoch ? 'wand' : null; if (art && !fall[art]) { fall[art] = { k, w, ...l }; break; } }
  }
  console.log('Fälle', JSON.stringify(fall));
  for (const [name, f] of Object.entries(fall)) {
    if (!f) continue; const b = kol.baeume[f.k], sx = Math.sin(f.w), sz = Math.cos(f.w);
    // Standpunkt: 14 m seitlich vom Baum, Blick auf die Mitte zwischen Baum und Gebäude
    const mx = b[0] + sx * f.d * 0.6, mz = b[1] + sz * f.d * 0.6, px = mx + sz * 14, pz = mz - sx * 14, yaw = Math.atan2(-(mx - px), -(mz - pz));
    la.x = px; la.z = pz; la.queue.length = 0; await sleep(4000);
    await A.ev(`(() => { const z = __z3d; if (z.einst.kamera !== 'ego') z.kameraUmschalten(); z.steuerung.yaw = ${yaw}; z.steuerung.pitch = -0.12; })()`); await sleep(1500);
    await A.shot(path.join(DIR, `${name}_vorher.png`));
    r.zerst.baumFaellen(f.k, f.w); await sleep(4000);
    await A.shot(path.join(DIR, `${name}_nachher.png`));
  }
  console.log('Ordner', DIR);
} catch (e) { console.log('FEHLER', e?.message ?? e); } finally { chrome.beenden?.(); await server.gracefullyShutdown?.(false).catch(() => {}); process.exit(0); }

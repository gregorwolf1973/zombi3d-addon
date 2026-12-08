// Sichtprüfung Paket 3 (Gregor 7.12.: „Beleuchtete Fenster von innen. Ich kann fast nicht raussehen, weil es blendet. Die Beleuchtung kommt nicht vom Fensterrahmen,
// sondern von der Lampe an der Decke oder einer Stehlampe“): im begehbaren Haus mit beleuchtetem Zimmer, Blick aufs Fenster – mittags und nachts.
// Aufruf: node tools/pruefen_zimmerlicht.mjs   (Bilder nach FIG_DIR, Standard <tmp>/zombi3d-zimmerlicht; Server Port 2863, Chrome 3863)
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { chromeStarten, tabOeffnen } from './cdp.mjs';

const WURZEL = process.env.WURZEL || path.join(path.dirname(fileURLToPath(import.meta.url)), '..');
const DIR = process.env.FIG_DIR || path.join(os.tmpdir(), 'zombi3d-zimmerlicht'); fs.mkdirSync(DIR, { recursive: true });
const PORT = +(process.env.PORT || 2863), sleep = ms => new Promise(r => setTimeout(r, ms)), VOR = process.env.PRAEFIX || '';
const { starte } = await import(path.join(WURZEL, 'zombi3d/server/index.mjs')), { SpielRaum } = await import(path.join(WURZEL, 'zombi3d/server/raum.mjs'));
const server = await starte({ port: PORT, leise: true, optionen: { zombies_grund: 0, zombies_je_spieler: 0, horde_je_spieler: 0, menschen: 0 } });
const chrome = await chromeStarten({ port: PORT + 1000, groesse: '960,540' });
try {
  const A = await tabOeffnen(chrome.port, `http://127.0.0.1:${PORT}/index.html?auto=1&name=susi&figur=susi&sprache=aus`, { breite: 960, hoehe: 540 });
  await A.warteBis('window.__bereit === true && !!window.__z3d.netz.id && !!window.__z3d.innenH', 240000);
  const id = await A.ev('__z3d.netz.id'), r = [...SpielRaum.alle].find(q => q.lauf.has(id)), la = r.lauf.get(id);
  r.zombies.nachschubAn = false; r.zombies.liste.clear(); la.schutzT = 9999;
  await A.ev("__z3d.szene.qualitaetSetzen('mittel')"); await A.ev('__z3d.tagNacht.festsetzen(22.5)'); await sleep(3000);
  await A.ev(`(() => { const s = document.head.appendChild(document.createElement('style')); s.textContent = 'body > *:not(canvas) { visibility: hidden !important }'; })()`);
  // EG-Zimmer mit Fenster, das nachts beleuchtet ist, nahe am Start
  const w = await A.ev(`(() => { const z = __z3d, H = z.innenH.innen.haeuser, N = z.nachtLicht, p = z.szene.kamera.position; let best = null, bd = Infinity;
    H.forEach((h, k) => { const pl = h.plan; for (const f of pl.fenster) { const zi = N.zimmer(h.nr, f.x - f.nx * 0.45, pl.yf + f.y0, f.z - f.nz * 0.45); if (!zi || zi.ritzen) continue;
      const ri = pl.raeume.findIndex(r => r.polys.some(q => z.innenH.constructor && q.length && (() => { let c = false; for (let i = 0, j = q.length - 1; i < q.length; j = i++) { const [xi, zi2] = q[i], [xj, zj] = q[j]; if ((zi2 > f.z) !== (zj > f.z) && f.x < (xj - xi) * (f.z - zi2) / (zj - zi2) + xi) c = !c; } return c; })()));
      if (ri < 0) continue; const d = Math.hypot(h.bbox[0] - p.x, h.bbox[1] - p.z); if (d < bd) { bd = d; best = { k, f, yf: pl.yf, mx: pl.raeume[ri].x, mz: pl.raeume[ri].z, steh: pl.moebel.some(m => m.art === 'stehlampe') }; } } });
    return best; })()`);
  if (!w) throw new Error('kein beleuchtetes Zimmer gefunden');
  const { f } = w, sx = w.mx + (w.mx - f.x) * 0.15, sz = w.mz + (w.mz - f.z) * 0.15;
  la.x = sx; la.z = sz; la.queue.length = 0; await sleep(5000);
  const kamera = () => A.ev(`(() => { const z = __z3d; z.kameraFrei = true; z.szene.kamera.position.set(${sx}, ${w.yf + 1.6}, ${sz}); z.szene.kamera.lookAt(${f.x}, ${w.yf + (f.y0 + f.y1) / 2}, ${f.z}); })()`);
  for (const [h, name] of [[22.5, 'nacht'], [13, 'mittag']]) {
    await A.ev(`__z3d.tagNacht.festsetzen(${h})`); await kamera(); await sleep(4000);
    console.log(name, 'drin', await A.ev('__z3d.innenH.drin'), await A.ev(`JSON.stringify(__z3d.innenH.lichter.map(l => [Math.round(l.intensity * 10) / 10, l.userData.decke, l.position.toArray().map(v => Math.round(v * 10) / 10)]))`));
    await A.shot(path.join(DIR, `${VOR}${name}.png`));
    if (name === 'nacht') { const l = JSON.parse(await A.ev('JSON.stringify(__z3d.innenH.lichter.find(l => l.userData.decke)?.position.toArray() ?? null)')); if (l) {
      await A.ev(`(() => { const k = __z3d.szene.kamera; k.position.set(${l[0] + 2.2}, ${l[1] - 1.4}, ${l[2] + 0.3}); k.lookAt(${l[0]}, ${l[1]}, ${l[2]}); })()`); await sleep(1000); await A.shot(path.join(DIR, `${VOR}decke.png`)); } }
  }
  console.log('Haus', w.k, 'Stehlampe', w.steh, 'Ordner', DIR);
} catch (e) { console.log('FEHLER', e?.message ?? e); } finally { chrome.beenden?.(); await server.gracefullyShutdown?.(false).catch(() => {}); process.exit(0); }

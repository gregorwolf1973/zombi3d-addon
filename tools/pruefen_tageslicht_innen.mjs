// Sichtprüfung 11.12. (Gregor: „Das Licht in den Räumen ist teilweise viel zu hell“): Tageslicht der Fensterlichter (client/innenhaus.mjs) um 16:30
// in drei Räumen – kleinster Raum mit Fenster, größter Raum, Safehouse –, je vorher (alte Stärke 12 / Safehouse 9, ohne Wandabstand) und nachher.
// Aufruf: node tools/pruefen_tageslicht_innen.mjs   (Bilder nach FIG_DIR, Standard <tmp>/zombi3d-tageslicht; Server Port 2867, Chrome 3867)
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { chromeStarten, tabOeffnen } from './cdp.mjs';

const WURZEL = process.env.WURZEL || path.join(path.dirname(fileURLToPath(import.meta.url)), '..');
const DIR = process.env.FIG_DIR || path.join(os.tmpdir(), 'zombi3d-tageslicht'); fs.mkdirSync(DIR, { recursive: true });
const PORT = +(process.env.PORT || 2867), sleep = ms => new Promise(r => setTimeout(r, ms));
const { starte } = await import(path.join(WURZEL, 'zombi3d/server/index.mjs')), { SpielRaum } = await import(path.join(WURZEL, 'zombi3d/server/raum.mjs'));
const server = await starte({ port: PORT, leise: true, optionen: { zombies_grund: 0, zombies_je_spieler: 0, horde_je_spieler: 0, menschen: 0 } });
const chrome = await chromeStarten({ port: PORT + 1000, groesse: '960,540' });
try {
  const A = await tabOeffnen(chrome.port, `http://127.0.0.1:${PORT}/index.html?auto=1&name=susi&figur=susi&sprache=aus`, { breite: 960, hoehe: 540 });
  await A.warteBis('window.__bereit === true && !!window.__z3d.netz.id && !!window.__z3d.innenH', 240000);
  const id = await A.ev('__z3d.netz.id'), r = [...SpielRaum.alle].find(q => q.lauf.has(id)), la = r.lauf.get(id);
  r.zombies.nachschubAn = false; r.zombies.liste.clear(); la.schutzT = 9999;
  await A.ev("__z3d.szene.qualitaetSetzen('mittel')"); await A.ev('__z3d.tagNacht.festsetzen(16.5)'); await sleep(2000);
  await A.ev(`(() => { const s = document.head.appendChild(document.createElement('style')); s.textContent = 'body > *:not(canvas) { visibility: hidden !important }'; })()`);
  // Räume im EG mit Fenster: Fläche aus dem Polygon, nahe am Start (300 m)
  const raeume = JSON.parse(await A.ev(`(() => { const z = __z3d, H = z.innenH.innen.haeuser, p = z.szene.kamera.position, fl = q => { let a = 0; for (let i = 0, j = q.length - 1; i < q.length; j = i++) a += (q[j][0] + q[i][0]) * (q[j][1] - q[i][1]); return Math.abs(a / 2); };
    const drin = (q, x, zz) => { let c = false; for (let i = 0, j = q.length - 1; i < q.length; j = i++) { const [xi, zi] = q[i], [xj, zj] = q[j]; if ((zi > zz) !== (zj > zz) && x < (xj - xi) * (zz - zi) / (zj - zi) + xi) c = !c; } return c; };
    const L = []; H.forEach((h, k) => { const pl = h.plan, d = Math.hypot((h.bbox[0] + h.bbox[2]) / 2 - p.x, (h.bbox[1] + h.bbox[3]) / 2 - p.z); if (!pl.raeume || (d > 300 && !pl.zugaenge)) return;
      pl.raeume.forEach((ra, ri) => { const f = pl.fenster.find(f => ra.polys.some(q => drin(q, f.x - f.nx * 0.3, f.z - f.nz * 0.3))); if (!f || !ra.polys.some(q => drin(q, ra.x, ra.z))) return;
        L.push({ k, ri, a: ra.polys.reduce((s, q) => s + fl(q), 0), x: ra.x, z: ra.z, yf: pl.yf, fx: f.x, fz: f.z, safe: !!pl.zugaenge, kirche: !!pl.kirche }); }); });
    return JSON.stringify(L); })()`));
  const norm = raeume.filter(q => !q.safe && !q.kirche).sort((a, b) => a.a - b.a), safe = raeume.filter(q => q.safe && !q.kirche).sort((a, b) => b.a - a.a);
  const wohn = norm.filter(q => q.a > 18 && q.a < 40), wahl = [['klein', norm[0]], ['wohnzimmer', wohn[Math.floor(wohn.length / 2)]], ['safehouse', safe[0]]].filter(w => w[1]);
  console.log('Räume', raeume.length, wahl.map(([n, w]) => `${n} ${w.a.toFixed(1)} m²`).join(', '));
  for (const [name, w] of wahl) {
    // Ich-Sicht wie Gregor: Figur von der Raummitte 30 % weiter weg vom Fenster, Blick zum Fenster
    const sx = w.x + (w.x - w.fx) * 0.3, sz = w.z + (w.z - w.fz) * 0.3, yaw = Math.atan2(-(w.fx - sx), -(w.fz - sz));
    la.x = sx; la.z = sz; la.queue.length = 0; await sleep(4000);
    await A.ev(`(() => { const z = __z3d; if (z.einst.kamera !== 'ego') z.kameraUmschalten(); z.steuerung.yaw = ${yaw}; z.steuerung.pitch = 0.05; })()`); await sleep(1500);
    for (const fass of ['vorher', 'nachher']) {
      if (fass === 'vorher') await A.ev(`(() => { const z = __z3d.innenH, pl = z.innen.haeuser[z.drin]?.plan; for (const l of z.lichter) if (l.userData.ziel !== undefined) { l.userData.neu = l.userData.ziel; l.userData.ziel = pl?.zugaenge ? 9 : 12; } })()`);
      else await A.ev(`(() => { for (const l of __z3d.innenH.lichter) if (l.userData.neu !== undefined) { l.userData.ziel = l.userData.neu; l.userData.neu = undefined; } })()`);
      await sleep(3000);
      console.log(name, fass, 'drin', await A.ev('__z3d.innenH.drin'), await A.ev(`JSON.stringify(__z3d.innenH.lichter.map(l => Math.round(l.intensity * 10) / 10))`));
      await A.shot(path.join(DIR, `${name}_${fass}.png`));
    }
  }
  console.log('Ordner', DIR);
} catch (e) { console.log('FEHLER', e?.message ?? e); } finally { chrome.beenden?.(); await server.gracefullyShutdown?.(false).catch(() => {}); process.exit(0); }

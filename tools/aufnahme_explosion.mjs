// Vergleichsvideo Paket 4 (Gregor 7.12.: „Die Granatexplosion sieht eher wie eine große Staub- und Rauchwolke aus als wie eine realistische Granatexplosion“):
// Handgranate und Granateinschlag Stärke 2 auf freier Fläche, mittags, Kamera fest in 25 m; Aufnahme im Browser (MediaRecorder, WebM), je 6 s.
// Aufruf: PRAEFIX=vorher_ node tools/aufnahme_explosion.mjs   (Videos nach FIG_DIR, Standard <tmp>/zombi3d-explosion; Server Port 2893, Chrome 3893)
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { chromeStarten, tabOeffnen } from './cdp.mjs';

const WURZEL = process.env.WURZEL || path.join(path.dirname(fileURLToPath(import.meta.url)), '..');
const DIR = process.env.FIG_DIR || path.join(os.tmpdir(), 'zombi3d-explosion'); fs.mkdirSync(DIR, { recursive: true });
const PORT = +(process.env.PORT || 2893), sleep = ms => new Promise(r => setTimeout(r, ms)), VOR = process.env.PRAEFIX || '';
const { starte } = await import(path.join(WURZEL, 'zombi3d/server/index.mjs')), { SpielRaum } = await import(path.join(WURZEL, 'zombi3d/server/raum.mjs'));
const { offenerPlatz } = await import(path.join(WURZEL, 'zombi3d/tests/hilfe.mjs'));
const server = await starte({ port: PORT, leise: true, optionen: { zombies_grund: 0, zombies_je_spieler: 0, horde_je_spieler: 0, menschen: 0 } });
const chrome = await chromeStarten({ port: PORT + 1000, groesse: '960,540' });
try {
  const A = await tabOeffnen(chrome.port, `http://127.0.0.1:${PORT}/index.html?auto=1&name=susi&figur=susi&sprache=aus`, { breite: 960, hoehe: 540 });
  await A.warteBis('window.__bereit === true && !!window.__z3d.netz.id && !!window.__z3d.truemmer', 240000);
  const id = await A.ev('__z3d.netz.id'), r = [...SpielRaum.alle].find(q => q.lauf.has(id)), la = r.lauf.get(id);
  r.zombies.nachschubAn = false; r.zombies.liste.clear(); la.schutzT = 9999;
  await A.ev("__z3d.szene.qualitaetSetzen('mittel'); __z3d.tagNacht.festsetzen(13)");
  await A.ev(`(() => { const s = document.head.appendChild(document.createElement('style')); s.textContent = 'body > *:not(canvas) { visibility: hidden !important }'; })()`);
  const o = offenerPlatz(18); la.x = o.x + 3; la.z = o.z - 28; la.queue.length = 0; await sleep(3000);
  const y = r.welt.gelaende.terrainAn(o.x, o.z);
  for (const [name, aufruf] of [['handgranate', `t.einschlag([${o.x}, ${y + 0.1}, ${o.z}], 1, 4711, false, false, { granate: true })`], ['einschlag2', `t.einschlag([${o.x}, ${y}, ${o.z}], 2, 815, false, false)`],
    ['airburst', `__z3d.fahrK.luftzEreignis([${Math.round(o.x * 100) + 300}, ${Math.round((y + 3.5) * 100)}, ${Math.round(o.z * 100)}, -90, -40, 15])`]].filter(([n]) => !process.env.NUR || process.env.NUR.split(',').includes(n))) {
    await A.ev(`(() => { const z = __z3d; z.kameraFrei = true; z.szene.kamera.position.set(${o.x + 2}, ${y + 2.5}, ${o.z - 25}); z.szene.kamera.lookAt(${o.x}, ${y + 3}, ${o.z}); })()`); await sleep(1500);
    await A.ev(`(() => { const cv = document.querySelector('canvas'), st = cv.captureStream(30), rec = new MediaRecorder(st, { mimeType: 'video/webm;codecs=vp9', videoBitsPerSecond: 4e6 }); window.__teile = []; window.__rec = rec;
      rec.ondataavailable = e => __teile.push(e.data); rec.start(); return 1; })()`); await sleep(400);
    const t0 = Date.now(); await A.ev(`(() => { const t = __z3d.truemmer; ${aufruf}; return 1; })()`);
    for (const ms of [80, 250, 600, 1500, 3500]) { await sleep(Math.max(0, ms - (Date.now() - t0))); await A.shot(path.join(DIR, `${VOR}${name}_${ms}ms.png`)); }
    await sleep(Math.max(0, 6000 - (Date.now() - t0)));
    const b64 = await A.ev(`(async () => { const rec = __rec; rec.stop(); await new Promise(r => rec.onstop = r);
      const buf = new Uint8Array(await new Blob(__teile, { type: 'video/webm' }).arrayBuffer()); let s = ''; for (let i = 0; i < buf.length; i += 32768) s += String.fromCharCode(...buf.subarray(i, i + 32768)); return btoa(s); })()`);
    fs.writeFileSync(path.join(DIR, `${VOR}${name}.webm`), Buffer.from(b64, 'base64'));
    await sleep(500); await A.ev(`(() => { const p = __z3d.fahrK.rauch.pool; for (const q of p.p) q.an = false; })()`); await sleep(8000);
  }
  console.log('Ordner', DIR, fs.readdirSync(DIR).map(f => f + ' ' + fs.statSync(path.join(DIR, f)).size).join(', '));
} catch (e) { console.log('FEHLER', e?.message ?? e); } finally { chrome.beenden?.(); await server.gracefullyShutdown?.(false).catch(() => {}); process.exit(0); }

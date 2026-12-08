// Sichtprüfung Paket 4 (Gregor 7.12.): Sicherungssoldaten bei den PzH 2000 am Kaufland und der Unimog im Flecktarn. Bild schräg von oben auf die Batterie.
// Aufruf: node tools/pruefen_pzh_sicherung.mjs   (Bilder nach FIG_DIR, Standard <tmp>/zombi3d-pzh; Server Port 2903, Chrome 3903)
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { chromeStarten, tabOeffnen } from './cdp.mjs';

const WURZEL = process.env.WURZEL || path.join(path.dirname(fileURLToPath(import.meta.url)), '..');
const DIR = process.env.FIG_DIR || path.join(os.tmpdir(), 'zombi3d-pzh'); fs.mkdirSync(DIR, { recursive: true });
const PORT = +(process.env.PORT || 2903), sleep = ms => new Promise(r => setTimeout(r, ms));
const { starte } = await import(path.join(WURZEL, 'zombi3d/server/index.mjs')), { SpielRaum } = await import(path.join(WURZEL, 'zombi3d/server/raum.mjs'));
const server = await starte({ port: PORT, leise: true, optionen: { zombies_grund: 0, zombies_je_spieler: 0, horde_je_spieler: 0, menschen: 0, spielart: 'gefecht' } });
const chrome = await chromeStarten({ port: PORT + 1000, groesse: '960,540' });
try {
  const A = await tabOeffnen(chrome.port, `http://127.0.0.1:${PORT}/index.html?auto=1&name=susi&figur=susi&sprache=aus`, { breite: 960, hoehe: 540 });
  await A.warteBis('window.__bereit === true && !!window.__z3d.netz.id', 240000);
  const id = await A.ev('__z3d.netz.id'), r = [...SpielRaum.alle].find(q => q.lauf.has(id)), la = r.lauf.get(id); la.schutzT = 9999;
  r.einst.truppen.stuetzpunkt = true; for (let i = 0; i < 60 && !r.stuetzpunkt.aufgebaut; i++) await sleep(500);
  const S = r.stuetzpunkt; console.log('an', S.an, 'aufgebaut', S.aufgebaut, 'fz', S.fz.length, r.einst.spielart, JSON.stringify(r.einst.truppen)); const bm = S.batterieMitte(), mit = r.fahr.liste[S.mitfahrt?.k]; console.log('Batterie', bm, 'Unimog', mit && [mit.x, mit.z], 'Sicherung', S.sicherung.map(s => s.zahl));
  la.x = bm.x + 30; la.z = bm.z + 30; la.queue.length = 0;
  await A.ev("__z3d.szene.qualitaetSetzen('mittel'); __z3d.tagNacht.festsetzen(13)");
  await A.ev(`(() => { const s = document.head.appendChild(document.createElement('style')); s.textContent = 'body > *:not(canvas) { visibility: hidden !important }'; })()`);
  for (let i = 0; i < 20 && !S.sicherung.every(s => s.zustand === 'aktiv'); i++) await sleep(500);
  await sleep(8000);
  console.log('Soldaten', S.sicherung.map(s => s.zustand + ' ' + s.mann.length));
  const y = r.welt.gelaende.terrainAn(bm.x, bm.z);
  await A.ev(`(() => { const z = __z3d; z.kameraFrei = true; z.szene.kamera.position.set(${bm.x + 6}, ${y + 42}, ${bm.z + 10}); z.szene.kamera.lookAt(${bm.x}, ${y}, ${bm.z}); })()`); await sleep(3000);
  await A.shot(path.join(DIR, 'batterie.png'));
  const sold = S.sicherung[0]?.mann?.[0];
  const sp = sold; if (sp && Number.isFinite(sp.x)) { await A.ev(`(() => { const k = __z3d.szene.kamera; k.position.set(${sp.x + 5}, ${y + 2}, ${sp.z + 5}); k.lookAt(${sp.x}, ${y + 1}, ${sp.z}); })()`); await sleep(2500); await A.shot(path.join(DIR, 'soldat.png')); console.log('Soldat', sp.x, sp.z); }
  if (mit) { await A.ev(`(() => { const k = __z3d.szene.kamera; k.position.set(${mit.x + 7}, ${y + 3}, ${mit.z + 7}); k.lookAt(${mit.x}, ${y + 1.2}, ${mit.z}); })()`); await sleep(2500); await A.shot(path.join(DIR, 'unimog.png')); }
  console.log('Ordner', DIR);
} catch (e) { console.log('FEHLER', e?.message ?? e); } finally { chrome.beenden?.(); await server.gracefullyShutdown?.(false).catch(() => {}); process.exit(0); }

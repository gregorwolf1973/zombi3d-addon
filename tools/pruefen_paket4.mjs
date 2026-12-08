// Sichtprüfung Paket 4 (Gregor 7.12.): Bereitstellungsraum im feindlichen Hinterland (von oben, wie aus der Drohne), ein besetztes Feindhaus (Fenster),
// große Karte mit dem zweiten Safehouse am Kaufland. Aufruf: node tools/pruefen_paket4.mjs   (Bilder nach FIG_DIR, Standard <tmp>/zombi3d-paket4; Port 2913/3913)
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { chromeStarten, tabOeffnen } from './cdp.mjs';

const WURZEL = process.env.WURZEL || path.join(path.dirname(fileURLToPath(import.meta.url)), '..');
const DIR = process.env.FIG_DIR || path.join(os.tmpdir(), 'zombi3d-paket4'); fs.mkdirSync(DIR, { recursive: true });
const PORT = +(process.env.PORT || 2913), sleep = ms => new Promise(r => setTimeout(r, ms));
const { starte } = await import(path.join(WURZEL, 'zombi3d/server/index.mjs')), { SpielRaum } = await import(path.join(WURZEL, 'zombi3d/server/raum.mjs'));
const server = await starte({ port: PORT, leise: true, optionen: { zombies_grund: 0, zombies_je_spieler: 0, horde_je_spieler: 0, menschen: 0, spielart: 'gefecht' } });
const chrome = await chromeStarten({ port: PORT + 1000, groesse: '960,540' });
try {
  const A = await tabOeffnen(chrome.port, `http://127.0.0.1:${PORT}/index.html?auto=1&name=susi&figur=susi&sprache=aus`, { breite: 960, hoehe: 540 });
  await A.warteBis('window.__bereit === true && !!window.__z3d.netz.id', 240000);
  const id = await A.ev('__z3d.netz.id'), r = [...SpielRaum.alle].find(q => q.lauf.has(id)), la = r.lauf.get(id); la.schutzT = 9999;
  Object.assign(r.einst.truppen, { ziele: true, stuetzpunkt: true, feindhaeuser: true }); r.gegner.t = 1e9;
  for (let i = 0; i < 40 && !(r.bereitstellung.raeume.length && r.stuetzpunkt.aufgebaut); i++) await sleep(500);
  console.log('Bereitstellung', JSON.stringify(r.bereitstellung.lage()), 'Stützpunkt', r.stuetzpunkt.aufgebaut);
  await A.ev("__z3d.szene.qualitaetSetzen('mittel'); __z3d.tagNacht.festsetzen(13)");
  await A.ev(`(() => { const s = document.head.appendChild(document.createElement('style')); s.textContent = 'body > *:not(canvas) { visibility: hidden !important }'; })()`);
  const y = (x, z) => r.welt.gelaende.terrainAn(x, z);
  const R = r.bereitstellung.raeume[0];
  if (R) { la.x = R.mitte.x - 60; la.z = R.mitte.z + 60; la.queue.length = 0; await sleep(6000);
    const g = R.fz[0]; await A.ev(`(() => { const z = __z3d; z.kameraFrei = true; z.szene.kamera.position.set(${g.x + 18}, ${y(g.x, g.z) + 30}, ${g.z + 18}); z.szene.kamera.lookAt(${g.x}, ${y(g.x, g.z)}, ${g.z}); })()`); await sleep(3000);
    await A.shot(path.join(DIR, 'bereitstellung.png')); }
  // Feindhaus: das nächste zum Safehouse besetzen lassen, Blick von 45 m vor dem Fenster
  const FH = r.feindhaeuser, L = FH.haeuser(), st = r.welt.start[0]; const H = L.map(H => ({ H, d: Math.hypot(H.c.x - st.x, H.c.z - st.z) })).sort((a, b) => a.d - b.d)[0]?.H;
  if (H) { FH.besetzen(H); const m = [...r.zombies.liste.values()].filter(z => z.trupp === H.trupp), p = m[0].stellung.posten[0];
    const ox = Math.sin(p.blick), oz = Math.cos(p.blick), kx = p.fx + ox * 40, kz = p.fz + oz * 40; la.x = kx; la.z = kz + 3; la.queue.length = 0; la.schutzT = 9999; await sleep(7000);
    await A.ev(`(() => { const k = __z3d.szene.kamera; k.position.set(${kx}, ${y(kx, kz) + 1.7}, ${kz}); k.lookAt(${p.fx}, ${p.y}, ${p.fz}); })()`); await sleep(2500);
    await A.shot(path.join(DIR, 'feindhaus.png')); console.log('Feindhaus', H.h.nr, 'Mann', m.length, 'Ebenen', m.map(z => z.ebene)); }
  await A.ev(`(() => { document.querySelectorAll('style').forEach(s => { if (s.textContent.includes('visibility: hidden')) s.remove(); }); __z3d.minikarte?.umschalten(true); })()`); await sleep(2500);
  await A.shot(path.join(DIR, 'karte.png'));
  console.log('Ordner', DIR);
} catch (e) { console.log('FEHLER', e?.message ?? e); } finally { chrome.beenden?.(); await server.gracefullyShutdown?.(false).catch(() => {}); process.exit(0); }

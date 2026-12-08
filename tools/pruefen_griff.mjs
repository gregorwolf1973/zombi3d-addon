// Sichtprüfung Waffenhaltung (Griff, linke Hand, Aim-Offset): ein Spieler, Server Port 2599, eigener Chrome (Port 9599).
// Bilder nach GRIFF_DIR (Standard bilder_griff/): je Waffe Third-Person stehend/zielend/Blick hoch/runter, Seitenansicht (freie Kamera), Ego.
// Aufruf:  node tools/pruefen_griff.mjs [pistole,gewehr,schrot]
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { chromeStarten, tabOeffnen } from './cdp.mjs';
import { starte } from '../zombi3d/server/index.mjs';
import { SpielRaum } from '../zombi3d/server/raum.mjs';

const hier = path.dirname(fileURLToPath(import.meta.url));
const DIR = process.env.GRIFF_DIR || path.join(hier, '..', 'bilder_griff'); fs.mkdirSync(DIR, { recursive: true });
const WAFFEN = (process.argv[2] || 'pistole,gewehr,schrot').split(','), PORT = 2599, CDP = 9599, sleep = ms => new Promise(r => setTimeout(r, ms));
const server = await starte({ port: PORT, leise: true, optionen: { zombies_grund: 0, zombies_je_spieler: 0, horde_je_spieler: 0 } });
const chrome = await chromeStarten({ port: CDP });
try {
  const A = await tabOeffnen(chrome.port, `http://127.0.0.1:${PORT}/index.html?auto=1&name=Anna`);
  await A.warteBis('window.__bereit === true && !!window.__z3d.netz.id', 240000);
  const r = [...SpielRaum.alle][0], la = r.lauf.get(await A.ev('__z3d.netz.id'));
  const { offenerPlatz } = await import('../zombi3d/tests/hilfe.mjs'); const o = offenerPlatz(16);
  r.zombies.nachschubAn = false; r.zombies.liste.clear(); la.schutzT = 999; la.lp = 100; la.x = o.x; la.z = o.z; la.blick = Math.PI;
  await A.ev("__z3d.szene.qualitaetSetzen('mittel')"); await A.rufe('Emulation.setDeviceMetricsOverride', { width: 1280, height: 720, deviceScaleFactor: 1, mobile: false });
  await A.warteBis('__z3d.fps > 1', 120000);
  const frames = (n = 3) => A.ev(`(async () => { for (let i = 0; i < ${n}; i++) await new Promise(r => requestAnimationFrame(r)); return 1; })()`);
  const kam = (yaw, pitch, abstand = 4.5, zielen = false) => A.ev(`(() => { const s = __z3d.steuerung; s.yaw = ${yaw}; s.pitch = ${pitch}; s.abstand = ${abstand}; s.zielen = ${zielen}; })()`);
  // freie Kamera: Blick auf die Figur aus Richtung w (Rad, 0 = von hinten), Höhe h, Abstand d
  const frei = async (w, h, d, fov = 40) => { await A.ev(`(() => { const T = __z3d, f = T.eigene.gruppe.position, c = T.szene.kamera; T.festPunkt(); T.kameraFrei = true; const b = T.blick + ${w};
    c.position.set(f.x - Math.sin(b) * ${d}, f.y + ${h}, f.z - Math.cos(b) * ${d}); c.fov = ${fov}; c.updateProjectionMatrix(); c.lookAt(f.x, f.y + 1.25, f.z); })()`); await sleep(1500); await frames(3); };
  const normal = () => A.ev('(() => { const T = __z3d; T.festLoesen(); T.kameraFrei = false; T.szene.kamera.fov = 60; T.szene.kamera.updateProjectionMatrix(); })()');
  for (const w of WAFFEN) {
    await A.ev(`(() => { const T = __z3d; T.wk.inv = { ...T.wk.inv, a: 1, p: [['${w}', 10], null] }; })()`);
    await sleep(1500);
    await kam(0, 0.22, 4.5, false); await sleep(3000); await frames(); await A.shot(path.join(DIR, `${w}_1_stehend.png`));
    await kam(0, 0.22, 4.5, true); await sleep(1500); await frames(); await A.shot(path.join(DIR, `${w}_2_zielend.png`));
    await kam(0, 0.9, 4.5, true); await sleep(1500); await frames(); await A.shot(path.join(DIR, `${w}_3_zielend_runter.png`));
    await kam(0, -0.5, 4.5, true); await sleep(1500); await frames(); await A.shot(path.join(DIR, `${w}_4_zielend_hoch.png`));
    await kam(0, 0.22, 4.5, true); await sleep(800);
    await frei(Math.PI / 2, 0.8, 2.6); await A.shot(path.join(DIR, `${w}_5_seite_rechts.png`));   // Kamera rechts von der Figur
    await frei(0.9, 0.9, 2.4); await A.shot(path.join(DIR, `${w}_6_hinten_rechts.png`));
    await frei(-Math.PI / 2, 0.9, 2.6); await A.shot(path.join(DIR, `${w}_7_seite_links.png`));
    await frei(0.35, 1.7, 2.0); await A.shot(path.join(DIR, `${w}_7b_oben.png`));
    await normal();
    await A.ev('__z3d.steuerung.zielen = false; __z3d.kameraUmschalten()'); await sleep(1500); await frames(); await A.shot(path.join(DIR, `${w}_8_ego.png`));
    await A.ev('__z3d.steuerung.zielen = true'); await sleep(1200); await frames(); await A.shot(path.join(DIR, `${w}_9_ego_zielen.png`));
    await A.ev('__z3d.steuerung.zielen = false; __z3d.kameraUmschalten()'); await sleep(500);
  }
  console.log('Fehler:', JSON.stringify(A.fehler.slice(0, 5)));
} finally { chrome.beenden(); server.close?.(); process.exit(0); }

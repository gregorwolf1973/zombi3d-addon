// Prüfbilder Baumton (client/pflanzen.mjs laubTonAn): Laubbaumgruppe nah, mittel, fern. Aufruf: node tools/baumton_bilder.mjs   Umgebung: BILD_DIR, PORT, NAME
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { chromeStarten, tabOeffnen } from './cdp.mjs';
import { starte } from '../zombi3d/server/index.mjs';
import { SpielRaum } from '../zombi3d/server/raum.mjs';
const hier = path.dirname(fileURLToPath(import.meta.url));
const DIR = process.env.BILD_DIR || path.join(hier, '..', '..', 'zombi3d-quellen', 'abwechslung'), PORT = +(process.env.PORT || 3270), NAME = process.env.NAME || 'neu';
fs.mkdirSync(DIR, { recursive: true });
const sleep = ms => new Promise(r => setTimeout(r, ms));
const B = { x: 528.7, z: 328.9, h: 19.4 };   // Mitte einer Gruppe von 9 Laubbäumen
const ANS = [['nah', 7, 9, 0.3], ['mittel', 30, 6, -0.6], ['fern', 110, 12, -0.9]];   // Name, Abstand, Augenhöhe, Richtung (rad)
const server = await starte({ port: PORT, leise: true, optionen: { zombies_grund: 0, zombies_je_spieler: 0, horde_je_spieler: 0, menschen: 0, zeit_start: 13, zeit_anhalten: true } });
const chrome = await chromeStarten({ port: PORT + 20, groesse: '1280,720' });
try {
  const A = await tabOeffnen(chrome.port, `http://127.0.0.1:${PORT}/index.html?auto=1&name=Pia&sprache=aus&zeit=13:00&wetter=aus`, { breite: 1280, hoehe: 720 });
  await A.warteBis('window.__bereit === true && !!window.__z3d.netz.id', 300000);
  const r = [...SpielRaum.alle][0], la = r.lauf.get(await A.ev('__z3d.netz.id'));
  r.zombies.nachschubAn = false; r.zombies.liste.clear(); la.schutzT = 1e9;
  await A.ev("__z3d.szene.qualitaetSetzen('hoch')"); await A.warteBis('__z3d.fps > 1', 120000);
  if (process.env.PRUEF) { await sleep(6000); console.log('Ton', await A.ev(`(() => { const z = { ton: 0, fern: 0, leaves: [], progs: 0 }; __z3d.szene.scene.traverse(o => { if (!o.isMesh) return; for (const m of [].concat(o.material)) { if (m.userData.z3dTon) z.ton++; if (/leaves/i.test(m.name||'')) z.leaves.push(m.name + ':' + !!m.userData.z3dTon + ':' + o.count + ':' + o.visible); } }); const gl = __z3d.szene.renderer.getContext(); z.progs = (__z3d.szene.renderer.info.programs||[]).filter(p => /z3dTon/.test(p.cacheKey)).map(p => { const sh = gl.getAttachedShaders(p.program); const f = gl.getShaderSource(sh[1]); return p.cacheKey.slice(-40) + ' ton=' + f.includes('th1') + ' map=' + f.includes('vMapUv') + ' len=' + f.length; }); return JSON.stringify(z); })()`)); }
  for (const [name, d, aug, w] of ANS) {
    const cx = B.x - Math.cos(w) * d, cz = B.z - Math.sin(w) * d;
    la.x = cx; la.z = cz; la.ebene = 0; la.queue.length = 0; await sleep(4500);
    await A.ev(`(() => { const T = __z3d, c = T.szene.kamera, g = T.gelaende; T.kameraFrei = true; c.position.set(${cx}, g.terrainAn(${cx}, ${cz}) + ${aug}, ${cz}); c.lookAt(${B.x}, g.terrainAn(${B.x}, ${B.z}) + ${name === 'nah' ? 9 : 7}, ${B.z}); })()`);
    await sleep(3000); const f = path.join(DIR, `baumton_${NAME}_${name}.png`); await A.shot(f); console.log('Bild', f);
  }
  console.log('Fehler:', JSON.stringify(A.fehler.slice(0, 8)));
} finally { chrome.beenden(); await server.gracefullyShutdown?.(false).catch(() => {}); process.exit(0); }

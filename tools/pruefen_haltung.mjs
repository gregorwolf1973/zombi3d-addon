// Sichtprüfung Waffenhaltung der Helden im echten Spiel (0.10.1; Vorgabe seit 0.12.1 die VRoid-Helden): je Held (?figur=) und Schusswaffe Stehen/Gehen/Rennen/Zielen aus Spielkamera und von der Seite.
// Aufruf: HALT_DIR=<ordner> PORT=2614 node tools/pruefen_haltung.mjs [susi,ronny,…] [pistole,gewehr,schrot]. Bilder + Mündungsmessung (Konsole).
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { chromeStarten, tabOeffnen } from './cdp.mjs';
import { starte } from '../zombi3d/server/index.mjs';
import { SpielRaum } from '../zombi3d/server/raum.mjs';

const hier = path.dirname(fileURLToPath(import.meta.url));
const DIR = process.env.HALT_DIR || path.join(hier, '..', 'bilder_haltung'); fs.mkdirSync(DIR, { recursive: true });
const HELDEN = (process.argv[2] || 'susi,ronny,mia,kai,finn,nora,lea,jana,kim,vera,romy,greta,jonas,rick,bruno').split(','), WAFFEN = (process.argv[3] || 'pistole,gewehr,schrot').split(','), PORT = +(process.env.PORT || 2614), sleep = ms => new Promise(r => setTimeout(r, ms));
const server = await starte({ port: PORT, leise: true, optionen: { zombies_grund: 0, zombies_je_spieler: 0, horde_je_spieler: 0 } });
const chrome = await chromeStarten({ port: +(process.env.CDP || PORT + 1000) });
try {
  for (const held of HELDEN) {
    const A = await tabOeffnen(chrome.port, `http://127.0.0.1:${PORT}/index.html?auto=1&name=${held}&figur=${held}`);
    await A.warteBis('window.__bereit === true && !!window.__z3d.netz.id', 240000);
    const r = [...SpielRaum.alle].at(-1), la = r.lauf.get(await A.ev('__z3d.netz.id'));
    const { offenerPlatz } = await import('../zombi3d/tests/hilfe.mjs'); const o = offenerPlatz(16);
    r.zombies.nachschubAn = false; r.zombies.liste.clear(); la.schutzT = 9999; la.lp = 100; la.x = o.x; la.z = o.z; la.blick = Math.PI;
    await A.ev("__z3d.szene.qualitaetSetzen('mittel')"); await A.rufe('Emulation.setDeviceMetricsOverride', { width: 1280, height: 720, deviceScaleFactor: 1, mobile: false });
    await A.warteBis('__z3d.fps > 1', 120000);
    const frames = (n = 3) => A.ev(`(async () => { for (let i = 0; i < ${n}; i++) await new Promise(r => requestAnimationFrame(r)); return 1; })()`);
    const frei = async (w, h, d, fov = 40) => { await A.ev(`(() => { const T = __z3d, f = T.eigene.gruppe.position, c = T.szene.kamera; T.festPunkt(); T.kameraFrei = true; const b = T.blick + ${w};
      c.position.set(f.x - Math.sin(b) * ${d}, f.y + ${h}, f.z - Math.cos(b) * ${d}); c.fov = ${fov}; c.updateProjectionMatrix(); c.lookAt(f.x, f.y + 1.0, f.z); })()`); await sleep(600); await frames(3); };
    const normal = () => A.ev('(() => { const T = __z3d; T.festLoesen(); T.kameraFrei = false; T.szene.kamera.fov = 60; T.szene.kamera.updateProjectionMatrix(); })()');
    // Mündung relativ zur Figur: Weltpunkt, Hüfte, Blickrichtung der Figur (Vorwärts = (sin b, cos b)); vor > 0 heißt Mündung vor der Hüfte
    const messen = () => A.ev(`(() => { const e = __z3d.eigene, w = e.waffenObjekt, T = __z3d; if (!w?.userData.muendung) return null; e.gruppe.updateMatrixWorld(true);
      const m = w.userData.muendung.getWorldPosition(new w.position.constructor()), h = e.koerper.getObjectByName("Hips").getWorldPosition(new w.position.constructor()), b = e.gruppe.rotation.y;
      return { vor: +((m.x - h.x) * Math.sin(b) + (m.z - h.z) * Math.cos(b)).toFixed(3), seit: +((m.x - h.x) * Math.cos(b) - (m.z - h.z) * Math.sin(b)).toFixed(3), hoch: +(m.y - h.y).toFixed(3), clip: e.aktiv?.getClip().name }; })()`);
    for (const w of WAFFEN) {
      await A.ev(`(() => { const T = __z3d; T.wk.inv = { ...T.wk.inv, a: 1, p: [['${w}', 10], null] }; })()`); await sleep(1200);
      for (const [name, tasten, zielen] of [['stehen', '', false], ['gehen', 'KeyW', false], ['rennen', 'KeyW,ShiftLeft', false], ['zielen', '', true]]) {
        await A.ev(`(() => { const s = __z3d.steuerung; s.yaw = 0; s.pitch = 0.22; s.abstand = 4.5; s.zielen = ${zielen}; for (const k of ['KeyW','ShiftLeft']) s.tasten[k] = false; for (const k of '${tasten}'.split(',').filter(Boolean)) s.tasten[k] = true; })()`);
        await sleep(1800); await frames(); await A.shot(path.join(DIR, `${held}_${w}_${name}_spiel.png`));
        const m1 = await messen();
        await frei(Math.PI / 2, 0.8, 2.6); await A.shot(path.join(DIR, `${held}_${w}_${name}_seite.png`)); const m2 = await messen();
        await normal();
        console.log(JSON.stringify({ held, w, name, ...m1 }), m2 && m2.vor !== m1.vor ? 'seite:' + m2.vor : '');
      }
      await A.ev("(() => { const s = __z3d.steuerung; s.zielen = false; s.tasten.KeyW = false; s.tasten.ShiftLeft = false; })()");
    }
    console.log(held, 'Fehler:', JSON.stringify(A.fehler.slice(0, 5)));
    await A.schliessen();
  }
} finally { chrome.beenden(); server.close?.(); process.exit(0); }

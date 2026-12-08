// Sichtprüfung der Gegner-Verhalten (P6): Haltungen und Rollen nebeneinander (künstliche Zombies im Client) und Einkreisen von oben (echter Server).
// Aufruf: node tools/pruefen_p6.mjs  (Bilder nach FIG_DIR, Standard bilder_p6/). Server Port 2631, Chrome 3631.
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { chromeStarten, tabOeffnen } from './cdp.mjs';
import { starte } from '../zombi3d/server/index.mjs';
import { SpielRaum } from '../zombi3d/server/raum.mjs';
import { ZOMBIE_TYPEN, ZA, ROLLE, MERKMAL_KRIECHT, MERKMAL_GEDUCKT } from '../zombi3d/gemeinsam/regeln.mjs';

const hier = path.dirname(fileURLToPath(import.meta.url));
const DIR = process.env.FIG_DIR || path.join(hier, '..', 'bilder_p6'); fs.mkdirSync(DIR, { recursive: true });
const PORT = +(process.env.PORT || 2631), sleep = ms => new Promise(r => setTimeout(r, ms));
const server = await starte({ port: PORT, leise: true, optionen: { zombies_grund: 0, zombies_je_spieler: 0, horde_je_spieler: 0, zombie_schaden: 0, gegner: { einkreisen: true, sprung: true, trefferfolgen: true, rollen: true }, zeit_start: 13, zeit_anhalten: true } });
const chrome = await chromeStarten({ port: PORT + 1000 });
const offen = (await import('../zombi3d/tests/hilfe.mjs')).offenerPlatz(16);
let A;
try {
  A = await tabOeffnen(chrome.port, `http://127.0.0.1:${PORT}/index.html?auto=1&name=susi&figur=susi`);
  await A.warteBis('window.__bereit === true && !!window.__z3d.netz.id', 240000);
  const r = [...SpielRaum.alle][0], la = r.lauf.get(await A.ev('__z3d.netz.id'));
  r.zombies.nachschubAn = false; r.zombies.liste.clear(); la.schutzT = 9999; la.x = offen.x; la.z = offen.z; la.blick = Math.PI;
  await A.ev("__z3d.szene.qualitaetSetzen('mittel')"); await A.warteBis('__z3d.fps > 1', 120000); await sleep(2500);
  const frames = (n = 3) => A.ev(`(async () => { for (let i = 0; i < ${n}; i++) await new Promise(r => requestAnimationFrame(r)); return 1; })()`);
  const kamera = async (dx, h, dz, fov, ziel) => { await A.ev(`(() => { const T = __z3d, c = T.szene.kamera; T.festPunkt(); T.kameraFrei = true; c.position.set(${ziel.x + dx}, ${ziel.y + h}, ${ziel.z + dz}); c.fov = ${fov}; c.updateProjectionMatrix(); c.lookAt(${ziel.x}, ${ziel.y + 0.7}, ${ziel.z}); })()`); await sleep(800); await frames(3); };
  const p = await A.ev('(() => { const f = __z3d.eigene.gruppe.position; return { x: f.x, y: f.y, z: f.z }; })()');
  const typ = ZOMBIE_TYPEN.indexOf('zc_mann1');
  const reihe = async (name, liste) => {
    await A.ev('__z3d.probeSetzen(0)'); await sleep(300);
    const l = liste.map(([anim, merkmal], i) => ({ id: name + i, typ, x: p.x + (i - (liste.length - 1) / 2) * 2.1, z: p.z + 7, blick: Math.PI / 2, anim, merkmal, lp: 20 }));
    await A.ev(`__z3d.probeSetzen(${JSON.stringify(l)})`); await A.ev('__z3d.steuerung.egoModus = false');
    await kamera(0, 1.5, -5.8, 62, { x: p.x, y: p.y, z: p.z + 7 }); await A.ev('__z3d.vorspulen(0.6)');
    await A.ev(`for (const f of __z3d.zd.aktiv.values()) if (f.anim === ${ZA.sprung}) Object.defineProperty(f, 'animT', { configurable: true, get: () => 0.22, set() {} })`);
    await sleep(1800); await A.ev('__z3d.vorspulen(1.2)'); await frames(4); await A.shot(path.join(DIR, name + '.png'));
  };
  // 1: stehen · geduckt anlaufen · Ansatz · Sprung · kriecht (Beinschüsse)
  await reihe('1_haltungen', [[ZA.stehen, 0], [ZA.rennen, MERKMAL_GEDUCKT], [ZA.ansatz, 0], [ZA.sprung, 0], [ZA.gehen, MERKMAL_KRIECHT]]);
  // 2: Rollen: gewöhnlich · Schleicher · Kreischer (Schrei) · Brecher · Lauerer (liegt)
  await reihe('2_rollen', [[ZA.stehen, 0], [ZA.gehen, ROLLE.schleicher | MERKMAL_GEDUCKT], [ZA.schrei, ROLLE.kreischer], [ZA.stehen, ROLLE.brecher], [ZA.liegen, ROLLE.lauerer]]);
  // 3: Einkreisen von oben, echter Server: acht Zombies kommen aus einer Richtung
  await A.ev('__z3d.probeSetzen(0)'); la.x = offen.x; la.z = offen.z;
  const zs = Array.from({ length: 8 }, (_, i) => { const z = r.zombies.spawn(offen.x + (i % 2) * 0.6 - 0.3, offen.z + 9 + i * 0.8, typ, 0, {}, 0); z.ziel = [...r.lauf.keys()][0]; z.reakT = 0; return z; });
  await kamera(0, 15, -0.5, 42, { x: p.x, y: p.y, z: p.z + 2 });
  await A.shot(path.join(DIR, '3_einkreisen_start.png'));
  await sleep(1500); await frames(2); await A.shot(path.join(DIR, '4_einkreisen_unterwegs.png'));
  await sleep(6000); await kamera(0, 11, -0.5, 36, { x: p.x, y: p.y, z: p.z }); await A.shot(path.join(DIR, '5_einkreisen_ring.png'));
  console.log('Winkel um den Spieler (Grad):', zs.map(z => Math.round(Math.atan2(z.x - la.x, z.z - la.z) * 180 / Math.PI)).sort((a, b) => a - b).join(' '));
  console.log('Fehler:', JSON.stringify(A.fehler.slice(0, 6)));
} catch (e) { console.log('Fehler im Ablauf:', e.stack); console.log(JSON.stringify(A?.fehler.slice(0, 8))); } finally { await A?.schliessen(); chrome.beenden(); server.close?.(); await sleep(200); process.exit(0); }

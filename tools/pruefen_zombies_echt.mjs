// Sichtprüfung der realistischen Probe-Zombies (z_scream, z_walker, Sketchfab CC BY 4.0) – abgeleitet von pruefen_figuren.mjs.
// Aufruf: ZOMBIES_URL=1 node tools/pruefen_zombies_echt.mjs   (Bilder nach FIG_DIR). Alt-Kopf: Sichtprüfung der Quaternius-Figuren (S1): Helden mit Pistole/Gewehr (stehend, zielend, laufend, Seitenansicht, Ego), alle Zombie-Typen (gehen, rennen, angreifen, tot),
// Kirche/Safehouse. Server Port 2599, eigener Chrome (Port 9599). Bilder nach FIG_DIR (Standard: bilder_figuren/).
// Aufruf:  node tools/pruefen_figuren.mjs [helden|zombies|kirche|fps ...]
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { chromeStarten, tabOeffnen } from './cdp.mjs';
import { starte } from '../zombi3d/server/index.mjs';
import { SpielRaum } from '../zombi3d/server/raum.mjs';

const hier = path.dirname(fileURLToPath(import.meta.url));
const DIR = process.env.FIG_DIR || path.join(hier, '..', 'bilder_figuren'); fs.mkdirSync(DIR, { recursive: true });
const TEILE = new Set(process.argv.slice(2).length ? process.argv.slice(2) : ['helden', 'zombies']), PORT = 2599, CDP = 9599, sleep = ms => new Promise(r => setTimeout(r, ms));
const HELDEN = (process.env.HELDEN || 'susi,ronny,mia,kai,finn,nora,lea,jana,kim,vera,romy,greta,jonas,rick,bruno').split(',');
const server = await starte({ port: PORT, leise: true, optionen: { zombies_grund: 0, zombies_je_spieler: 0, horde_je_spieler: 0 } });
const chrome = await chromeStarten({ port: CDP });
const gesamtFehler = [];
async function sitzung(held, platzFn, fn) {
  const A = await tabOeffnen(chrome.port, `http://127.0.0.1:${PORT}/index.html?auto=1&name=${held}&figur=${held}&zombies=real`);
  try {
    await A.warteBis('window.__bereit === true && !!window.__z3d.netz.id', 240000);
    const r = [...SpielRaum.alle][0], la = r.lauf.get(await A.ev('__z3d.netz.id'));
    r.zombies.nachschubAn = false; r.zombies.liste.clear(); la.schutzT = 9999; la.lp = 100;
    platzFn(la); la.blick = Math.PI;
    await A.ev("__z3d.szene.qualitaetSetzen('mittel')"); await A.rufe('Emulation.setDeviceMetricsOverride', { width: 1280, height: 720, deviceScaleFactor: 1, mobile: false });
    await A.warteBis('__z3d.fps > 1', 120000);
    const frames = (n = 3) => A.ev(`(async () => { for (let i = 0; i < ${n}; i++) await new Promise(r => requestAnimationFrame(r)); return 1; })()`);
    const kam = (yaw, pitch, abstand = 4.5, zielen = false) => A.ev(`(() => { const s = __z3d.steuerung; s.yaw = ${yaw}; s.pitch = ${pitch}; s.abstand = ${abstand}; s.zielen = ${zielen}; })()`);
    // freie Kamera: Blick auf (fx, fy, fz) aus Richtung w (Rad relativ zur Figurblickrichtung), Höhe h, Abstand d
    const frei = async (w, h, d, fov = 40, ziel = null) => { await A.ev(`(() => { const T = __z3d, f = ${ziel ? JSON.stringify(ziel) : 'T.eigene.gruppe.position'}, c = T.szene.kamera; T.festPunkt(); T.kameraFrei = true; const b = ${ziel ? 0 : 'T.blick'} + ${w};
      c.position.set(f.x - Math.sin(b) * ${d}, f.y + ${h}, f.z - Math.cos(b) * ${d}); c.fov = ${fov}; c.updateProjectionMatrix(); c.lookAt(f.x, f.y + 1.1, f.z); })()`); await sleep(1500); await frames(3); };
    const normal = () => A.ev('(() => { const T = __z3d; T.festLoesen(); T.kameraFrei = false; T.szene.kamera.fov = 60; T.szene.kamera.updateProjectionMatrix(); })()');
    await fn({ A, r, la, frames, kam, frei, normal });
    gesamtFehler.push(...A.fehler.slice(0, 5));
  } finally { await A.schliessen(); }
}
const server_welt = () => [...SpielRaum.alle][0].welt;
const offen = (await import('../zombi3d/tests/hilfe.mjs')).offenerPlatz(16);
try {
  await sitzung('susi', la => { la.x = offen.x; la.z = offen.z; }, async ({ A, frames, frei, normal }) => {
    let p = null; const holeP = async () => { p = await A.ev('(() => { const f = __z3d.eigene.gruppe.position; return { x: f.x, y: f.y, z: f.z }; })()'); }; await holeP();
    const setze = async (liste, ziel, d, h, fov = 40, w = 0) => { await A.ev(`__z3d.probeSetzen(${JSON.stringify(liste)})`); await A.ev('__z3d.steuerung.egoModus = false'); await frei(w, h, d, fov, ziel); await A.ev('__z3d.vorspulen(0.7)'); await sleep(900); await frames(2); };
    const paar = (anim, versatz = 6) => [4, 5].map((t, i) => ({ id: 'p' + i, typ: t, x: p.x + (i - 0.5) * 1.8, z: p.z + versatz, blick: Math.PI, anim, lp: 20 }));
    // (a) gehend: Vorderansicht und Seite
    await setze(paar(1), { x: p.x, y: p.y, z: p.z + 6 }, 3.6, 0.9); await A.shot(path.join(DIR, 'a1_gehen_vorn.png'));
    await A.ev('__z3d.vorspulen(0.35)'); await frei(Math.PI / 2, 0.8, 3.8, 40, { x: p.x, y: p.y, z: p.z + 6 }); await A.shot(path.join(DIR, 'a2_gehen_seite.png'));
    // (b) angreifend, sterbend, Treffer, Rennen
    for (const [n, i] of [['b_angreifen', 3], ['b2_rennen', 2], ['b3_treffer', 5], ['b4_sterben', 4], ['b5_stehen', 0]]) { await setze(paar(i), { x: p.x, y: p.y, z: p.z + 6 }, 3.6, 0.9); await A.shot(path.join(DIR, n + '.png')); }
    await normal(); await sleep(2000); await holeP();
    // (c) Stilvergleich: Held (Matt, Spielkamera von hinten) und vor ihm 3 m entfernt Kit-Zombie (links), z_scream, z_walker, Blick zum Helden
    const reihe = [{ typ: 0, dx: -1.5 }, { typ: 4, dx: 0.1 }, { typ: 5, dx: 1.6 }].map((e, i) => ({ id: 'c' + i, typ: e.typ, roh: 1, x: p.x + e.dx, z: p.z - 3.4, blick: 0, anim: 0, lp: 20 }));
    await A.ev(`__z3d.probeSetzen(${JSON.stringify(reihe)})`); await normal(); await A.ev('__z3d.steuerung.egoModus = false'); await sleep(1500); await A.ev('__z3d.vorspulen(0.7)'); await frames(3); await A.shot(path.join(DIR, 'c_neben_held_stehen.png'));
    const reihe2 = reihe.map(r => ({ ...r, anim: 1 })); await A.ev(`__z3d.probeSetzen(${JSON.stringify(reihe2)})`); await A.ev('__z3d.vorspulen(0.5)'); await sleep(700); await frames(2); await A.shot(path.join(DIR, 'c2_neben_held_gehen.png'));
    // (d) Gruppe 8 auf freier Fläche, Blick aus der Spielkamera-Perspektive (Hinterkopf Matt)
    const gruppe = Array.from({ length: 8 }, (_, i) => ({ id: 'g' + i, typ: 4 + (i & 1), x: p.x + ((i * 53) % 9 - 4) * 1.1, z: p.z - 5 - i * 1.4, blick: ((i * 37) % 7 - 3) * 0.12, anim: [1, 1, 2, 3, 1, 0, 2, 1][i], lp: 20 }));
    await A.ev(`__z3d.probeSetzen(${JSON.stringify(gruppe)})`); await normal(); await A.ev('__z3d.steuerung.egoModus = false'); await sleep(1500); await A.ev('__z3d.vorspulen(0.8)'); await frames(3); await A.shot(path.join(DIR, 'd_gruppe_spielkamera.png'));
    await frei(0, 2.2, 7, 55, { x: p.x, y: p.y, z: p.z - 9 }); await A.ev('__z3d.vorspulen(0.3)'); await A.shot(path.join(DIR, 'd2_gruppe_hoch.png'));
    await A.ev('__z3d.probeSetzen(0)'); await normal();
  });
  console.log('Fehler:', JSON.stringify(gesamtFehler));
} finally { chrome.beenden(); server.close?.(); process.exit(0); }

// Sichtprüfung der Quaternius-Figuren (S1): Helden mit Pistole/Gewehr (stehend, zielend, laufend, Seitenansicht, Ego), alle Zombie-Typen (gehen, rennen, angreifen, tot),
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
  const A = await tabOeffnen(chrome.port, `http://127.0.0.1:${PORT}/index.html?auto=1&name=${held}&figur=${held}`);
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
  if (TEILE.has('helden')) for (const h of HELDEN) await sitzung(h, la => { la.x = offen.x; la.z = offen.z; }, async ({ A, frames, kam, frei, normal }) => {
    for (const w of ['pistole', 'gewehr']) {
      await A.ev(`(() => { const T = __z3d; T.wk.inv = { ...T.wk.inv, a: 1, p: [['${w}', 10], null] }; })()`); await sleep(1200);
      await kam(0, 0.22, 4.5, false); await sleep(2500); await frames(); await A.shot(path.join(DIR, `${h}_${w}_1_stehend.png`));
      await kam(0, 0.22, 4.5, true); await sleep(1500); await frames(); await A.shot(path.join(DIR, `${h}_${w}_2_zielend.png`));
      await frei(Math.PI / 2, 0.6, 2.8); await A.shot(path.join(DIR, `${h}_${w}_3_seite_rechts.png`));
      await frei(-Math.PI / 2, 0.6, 2.8); await A.shot(path.join(DIR, `${h}_${w}_4_seite_links.png`));
      await frei(Math.PI - 0.5, 0.35, 1.9, 45); await A.shot(path.join(DIR, `${h}_${w}_5_vorne.png`));
      await frei(Math.PI + 0.7, 0.9, 1.9, 45); await A.shot(path.join(DIR, `${h}_${w}_6_vorne_links.png`));
      await normal();
    }
  });
  if (TEILE.has('zombies')) await sitzung('susi', la => { la.x = offen.x; la.z = offen.z; }, async ({ A, frames, frei, normal }) => {
    const NAMEN = ['z_basic', 'z_chubby', 'z_ribcage', 'z_arm'], ANIM = [['stehen', 0], ['gehen', 1], ['rennen', 2], ['angreifen', 3], ['sterben', 4], ['treffer', 5]];
    const p = await A.ev('(() => { const f = __z3d.eigene.gruppe.position; return { x: f.x, y: f.y, z: f.z }; })()');
    for (const [an, i] of ANIM) {
      // vier Zombies nebeneinander (je Typ), 6 m vor der Figur, Blick zur Kamera
      const liste = NAMEN.map((_, t) => ({ id: 'p' + t, typ: t, x: p.x + (t - 1.5) * 1.6, z: p.z + 6, blick: Math.PI, anim: i, lp: 20 }));
      await A.ev(`__z3d.probeSetzen(${JSON.stringify(liste)})`); await A.ev('__z3d.steuerung.egoModus = false');
      await frei(0, 0.9, 3.4, 40, { x: p.x, y: p.y, z: p.z + 6 }); await A.ev('__z3d.vorspulen(0.6)'); await sleep(900); await frames(2); await A.shot(path.join(DIR, `zombies_${an}.png`));
    }
    await A.ev('__z3d.probeSetzen(0)'); await normal();
  });
  if (TEILE.has('kirche')) await sitzung('lis', la => { const st = server_welt().start[0]; la.x = st.x; la.z = st.z; la.blick = st.blick; }, async ({ A, r, frames, normal }) => {
    const W = r.welt, plan = W.innen.haeuser.find(h => h.plan.halle).plan, ht = plan.tueren.find(t => t.haus), ix = -ht.nx, iz = -ht.nz, tx = -iz, tz = ix;
    const P = (d, a, y) => ({ x: ht.x + ix * d + tx * a, y: plan.yf + y, z: ht.z + iz * d + tz * a });
    const kam = async (von, nach, fov = 70) => { await A.ev(`(() => { const T = __z3d, c = T.szene.kamera; T.festPunkt(); T.kameraFrei = true; c.position.set(${von.x}, ${von.y}, ${von.z}); c.fov = ${fov}; c.updateProjectionMatrix(); c.lookAt(${nach.x}, ${nach.y}, ${nach.z}); })()`); await sleep(2500); await frames(3); };
    await A.ev('__z3d.innenH?.aktualisieren(1, __z3d.netz.vor)'); await sleep(2500);
    await normal(); await sleep(1500); await frames(); await A.shot(path.join(DIR, 'kirche_1_start_dritte.png'));
    await kam(P(1.5, 0, 1.7), P(10, 0, 1.0)); await A.shot(path.join(DIR, 'kirche_2_innen_tuer_zu_schikane.png'));
    await kam(P(7, 8, 2.2), P(14, -4, 0.6), 75); await A.shot(path.join(DIR, 'kirche_3_innen_feldbetten.png'));
    await kam(P(22, 0, 2.0), P(4, 0, 0.8), 75); await A.shot(path.join(DIR, 'kirche_4_innen_von_hinten.png'));
    await kam(P(-22, 6, 7), P(2, 0, 2), 55); await A.shot(path.join(DIR, 'kirche_5_aussen.png'));
    await normal(); await A.ev('__z3d.steuerung.zielen = false; __z3d.kameraUmschalten()'); await sleep(1500); await frames(); await A.shot(path.join(DIR, 'kirche_6_ego_start.png'));
  });
  console.log('Fehler:', JSON.stringify(gesamtFehler));
} finally { chrome.beenden(); server.close?.(); process.exit(0); }

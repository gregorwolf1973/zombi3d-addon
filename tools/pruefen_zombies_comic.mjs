// Sichtprüfung und Bildzeit der Comic-Zombies (0.10.0): alle Arten in Gehen, Rennen, Angreifen, Treffer und Sterben (Vorder- und Seitenansicht), dazu Größenvielfalt und ?zombies=real.
// Aufruf: node tools/pruefen_zombies_comic.mjs [bilder|fps]   (Bilder nach FIG_DIR, Standard bilder_zombies_comic/). Server Port 2613, Chrome 3613.
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { chromeStarten, tabOeffnen } from './cdp.mjs';
import { starte } from '../zombi3d/server/index.mjs';
import { SpielRaum } from '../zombi3d/server/raum.mjs';
import { ZOMBIE_TYPEN, ZOMBIE_TYPEN_COMIC } from '../zombi3d/gemeinsam/regeln.mjs';

const hier = path.dirname(fileURLToPath(import.meta.url));
const DIR = process.env.FIG_DIR || path.join(hier, '..', 'bilder_zombies_comic'); fs.mkdirSync(DIR, { recursive: true });
const TEILE = new Set(process.argv.slice(2).length ? process.argv.slice(2) : ['bilder', 'fps']), PORT = +(process.env.PORT || 2613), CDP = PORT + 1000, sleep = ms => new Promise(r => setTimeout(r, ms));
const server = await starte({ port: PORT, leise: true, optionen: { zombies_grund: 0, zombies_je_spieler: 0, horde_je_spieler: 0 } });
const chrome = await chromeStarten({ port: CDP });
const fehler = [], offen = (await import('../zombi3d/tests/hilfe.mjs')).offenerPlatz(16), ergebnis = {};
async function sitzung(suche, fn) {
  const A = await tabOeffnen(chrome.port, `http://127.0.0.1:${PORT}/index.html?auto=1&name=susi&figur=susi${suche}`);
  try {
    await A.warteBis('window.__bereit === true && !!window.__z3d.netz.id', 240000);
    const r = [...SpielRaum.alle][0], la = r.lauf.get(await A.ev('__z3d.netz.id'));
    r.zombies.nachschubAn = false; r.zombies.liste.clear(); la.schutzT = 9999; la.lp = 100; la.x = offen.x; la.z = offen.z; la.blick = Math.PI;
    await A.ev("__z3d.szene.qualitaetSetzen('mittel')"); await A.rufe('Emulation.setDeviceMetricsOverride', { width: 1280, height: 720, deviceScaleFactor: 1, mobile: false });
    await A.warteBis('__z3d.fps > 1', 120000);
    const frames = (n = 3) => A.ev(`(async () => { for (let i = 0; i < ${n}; i++) await new Promise(r => requestAnimationFrame(r)); return 1; })()`);
    const frei = async (w, h, d, fov, ziel) => { await A.ev(`(() => { const T = __z3d, f = ${JSON.stringify(ziel)}, c = T.szene.kamera; T.festPunkt(); T.kameraFrei = true; const b = ${w};
      c.position.set(f.x - Math.sin(b) * ${d}, f.y + ${h}, f.z - Math.cos(b) * ${d}); c.fov = ${fov}; c.updateProjectionMatrix(); c.lookAt(f.x, f.y + 1.0, f.z); })()`); await sleep(1200); await frames(3); };
    const normal = () => A.ev('(() => { const T = __z3d; T.festLoesen(); T.kameraFrei = false; T.szene.kamera.fov = 60; T.szene.kamera.updateProjectionMatrix(); })()');
    await fn({ A, r, la, frames, frei, normal });
    fehler.push(...A.fehler.slice(0, 5));
  } finally { await A.schliessen(); }
}
try {
  if (TEILE.has('bilder')) {
    await sitzung('', async ({ A, frames, frei, normal }) => {
      const p = await A.ev('(() => { const f = __z3d.eigene.gruppe.position; return { x: f.x, y: f.y, z: f.z }; })()');
      const idx = ZOMBIE_TYPEN_COMIC.map(n => ZOMBIE_TYPEN.indexOf(n)), gruppen = [idx.slice(0, 4), idx.slice(4, 8), idx.slice(8)];
      const setze = async (liste, d, h, w, fov = 42) => { await A.ev(`__z3d.probeSetzen(${JSON.stringify(liste)})`); await A.ev('__z3d.steuerung.egoModus = false'); await frei(w, h, d, fov, { x: p.x, y: p.y, z: p.z + 7 }); await A.ev('__z3d.vorspulen(0.8)'); await sleep(700); await frames(2); };
      for (const [name, anim] of [['gehen', 1], ['rennen', 2], ['angreifen', 3], ['treffer', 5], ['sterben', 4], ['stehen', 0]]) {
        for (const [gi, g] of gruppen.entries()) {
          // Zombies mit Blick zur Kamera (blick = π: schauen nach −z, Kamera liegt bei kleinerem z → Vorderansicht); gleiche Zeitverschiebung je Gruppe
          const liste = g.map((t, i) => ({ id: 'q' + gi + '_' + i + '_' + anim, typ: t, x: p.x + (i - (g.length - 1) / 2) * 1.9, z: p.z + 7, blick: Math.PI, anim, lp: 20 }));
          await setze(liste, 6.2, 1.1, 0); await A.shot(path.join(DIR, `${name}_vorn_${gi + 1}.png`));
          if (anim === 1 || anim === 3 || anim === 4) { await setze(liste, 7.5, 1.0, Math.PI / 2); await A.shot(path.join(DIR, `${name}_seite_${gi + 1}.png`)); }
        }
      }
      // Größenvielfalt: 12 Zombies derselben Art mit verschiedenen IDs nebeneinander
      const gleich = Array.from({ length: 12 }, (_, i) => ({ id: 'gross' + i * 7, typ: idx[0], x: p.x + (i - 5.5) * 1.3, z: p.z + 7, blick: Math.PI, anim: 0, lp: 20 }));
      await setze(gleich, 11, 1.3, 0, 38); await A.shot(path.join(DIR, 'groesse_farbe.png'));
      ergebnis.groessen = await A.ev('[...__z3d.zd.aktiv.values()].map(f => [+(f.gruppe.scale.y * 1.8).toFixed(2), "#" + f.materialien[0].color.getHexString()])');
      const gemischt = Array.from({ length: 11 }, (_, i) => ({ id: 'mix' + i * 13, typ: idx[i], x: p.x + (i - 5) * 1.4, z: p.z + 7, blick: Math.PI, anim: 1, lp: 20 }));
      await setze(gemischt, 12, 1.3, 0, 38); await A.shot(path.join(DIR, 'alle_arten_gehen.png'));
      // Spielkamera: Gruppe hinter dem Helden
      await A.ev(`__z3d.probeSetzen(${JSON.stringify(Array.from({ length: 10 }, (_, i) => ({ id: 'sp' + i, typ: idx[i % idx.length], x: p.x + ((i * 53) % 9 - 4) * 1.1, z: p.z - 5 - i * 1.4, blick: ((i * 37) % 7 - 3) * 0.12, anim: [1, 1, 2, 3, 1, 0, 2, 1][i % 8], lp: 20 })))})`);
      await normal(); await A.ev('__z3d.steuerung.egoModus = false'); await sleep(1500); await A.ev('__z3d.vorspulen(0.8)'); await frames(3); await A.shot(path.join(DIR, 'spielkamera_gruppe.png'));
      await A.ev('__z3d.probeSetzen(0)');
    });
    await sitzung('&zombies=real', async ({ A, frames, frei }) => {   // alte Auswahl: reihum die realistischen
      const p = await A.ev('(() => { const f = __z3d.eigene.gruppe.position; return { x: f.x, y: f.y, z: f.z }; })()');
      const idx = ZOMBIE_TYPEN_COMIC.map(n => ZOMBIE_TYPEN.indexOf(n)).slice(0, 8);
      await A.ev(`__z3d.probeSetzen(${JSON.stringify(idx.map((t, i) => ({ id: 'r' + i, typ: t, x: p.x + (i - 3.5) * 1.6, z: p.z + 7, blick: Math.PI, anim: 1, lp: 20 })))})`);
      await frei(0, 1.3, 11, 40, { x: p.x, y: p.y, z: p.z + 7 }); await A.ev('__z3d.vorspulen(0.8)'); await sleep(900); await frames(2); await A.shot(path.join(DIR, 'real_gehen.png'));
      ergebnis.realModelle = await A.ev('Object.keys(window.__z3d).length > 0');
    });
  }
  if (TEILE.has('fps')) {
    await sitzung('', async ({ A }) => {
      const aus = {};
      for (const n of [0, 13, 40, 60]) {
        await A.ev(`__z3d.probeSetzen(${n})`); await sleep(6000);
        const m = []; for (let i = 0; i < 6; i++) { await sleep(2500); m.push(await A.ev('({ bildMs: __z3d.perf.bild, zombiesMs: __z3d.perf.zd, fps: __z3d.fps, tris: __z3d.szene.renderer.info.render.triangles, calls: __z3d.szene.renderer.info.render.calls })')); }
        const mittel = k => +(m.reduce((s, x) => s + x[k], 0) / m.length).toFixed(1);
        aus[n] = { bildMs: mittel('bildMs'), zombiesMs: mittel('zombiesMs'), fps: mittel('fps'), tris: mittel('tris'), calls: mittel('calls') };
      }
      ergebnis.bildzeit = aus; ergebnis.gpu = chrome.gpu;
    });
  }
  console.log('Ergebnis:', JSON.stringify(ergebnis)); console.log('Fehler:', JSON.stringify(fehler));
} finally { chrome.beenden(); server.close?.(); process.exit(0); }

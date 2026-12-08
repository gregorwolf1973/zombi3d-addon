// Sichtprüfung und Messung der Menschen der Stadt (0.34.0) im Spiel: Standbilder aller Figuren, Biss und Verwandlung über den Server, Bildzeit/Zeichenaufrufe/Dreiecke.
// Aufruf: node tools/pruefen_menschen.mjs [bilder|leistung …]   Bilder nach BILDER (Standard bilder_menschen/). WURZEL = anderer Arbeitsordner (Vergleich mit einem alten Stand, nur „leistung“).
// Server Port 2861 (PORT), Chrome Port +1000. DROSSEL=4 misst zusätzlich mit gebremstem Prozessor.
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { chromeStarten, tabOeffnen } from './cdp.mjs';

const hier = path.dirname(fileURLToPath(import.meta.url)), wurzel = process.env.WURZEL || path.join(hier, '..'), sleep = ms => new Promise(r => setTimeout(r, ms));
const TEILE = new Set(process.argv.slice(2).length ? process.argv.slice(2) : ['bilder', 'leistung']), PORT = +(process.env.PORT || 2861);
const DIR = process.env.BILDER || path.join(wurzel, 'bilder_menschen'); fs.mkdirSync(DIR, { recursive: true });
const laden = d => import(pathToFileURL(path.join(wurzel, d)).href);
const { starte } = await laden('zombi3d/server/index.mjs'), { SpielRaum } = await laden('zombi3d/server/raum.mjs'), { offenerPlatz } = await laden('zombi3d/tests/hilfe.mjs');
const M = await laden('zombi3d/gemeinsam/menschen.mjs');
const server = await starte({ port: PORT, leise: true, optionen: { zombies_grund: 0, zombies_je_spieler: 0, horde_je_spieler: 0 } });
const chrome = await chromeStarten({ port: PORT + 1000, flags: TEILE.has('leistung') ? ['--disable-gpu-vsync', '--disable-frame-rate-limit'] : [] });
const ergebnis = { gpu: chrome.gpu }, fehler = [];
async function sitzung(fn, bots = '') {
  const A = await tabOeffnen(chrome.port, `http://127.0.0.1:${PORT}/index.html?auto=1&name=susi&figur=susi${bots}`);
  try {
    await A.warteBis('window.__bereit === true && !!window.__z3d.netz.id', 300000);
    const r = [...SpielRaum.alle].at(-1), la = r.lauf.get(await A.ev('__z3d.netz.id')), o = offenerPlatz(16);
    r.zombies.nachschubAn = false; r.zombies.liste.clear(); r.menschen.liste.clear(); r.verkehr.abraeumen(); la.schutzT = 1e9; la.lp = 100; la.x = o.x; la.z = o.z; la.blick = Math.PI;
    await A.ev("__z3d.szene.qualitaetSetzen('mittel')"); await A.rufe('Emulation.setDeviceMetricsOverride', { width: 1280, height: 720, deviceScaleFactor: 1, mobile: false });
    await A.warteBis('__z3d.fps > 1', 120000); await sleep(2500);
    const frames = (n = 3) => A.ev(`(async () => { for (let i = 0; i < ${n}; i++) await new Promise(r => requestAnimationFrame(r)); return 1; })()`);
    await fn({ A, r, la, o, frames });
    fehler.push(...A.fehler.filter(x => !/favicon/.test(x)).slice(0, 5));
  } finally { await A.schliessen(); }
}
try {
  if (TEILE.has('bilder')) await sitzung(async ({ A, r, o, frames }) => {
    const p = await A.ev('(() => { const f = __z3d.eigene.gruppe.position; return { x: f.x, y: f.y, z: f.z }; })()');
    const frei = async (ziel, d, h, fov, zh = 1.0) => { await A.ev(`(() => { const T = __z3d, c = T.szene.kamera; T.festPunkt(); T.kameraFrei = true; const y = ${p.y};
      c.position.set(${ziel.x}, y + ${h}, ${ziel.z} - ${d}); c.fov = ${fov}; c.updateProjectionMatrix(); c.lookAt(${ziel.x}, y + ${zh}, ${ziel.z}); })()`); await sleep(900); await frames(3); };
    const menschen = async l => { await A.ev(`(() => { const l = ${JSON.stringify(l)}; __z3d.netz.menschen = () => l; })()`); };
    const reihe = (anim, mehr = {}) => Array.from({ length: 12 }, (_, i) => ({ id: 'a' + anim + '_' + i, typ: i, farbe: 0, x: p.x + (5.5 - i) * 0.85, z: p.z + 7, blick: Math.PI, anim, lp: 0, ...mehr }));
    await menschen(reihe(0)); await frei({ x: p.x, z: p.z + 7 }, 9.5, 1.5, 40); await A.warteBis('__z3d.menschenD.aktiv.size === 12', 60000); await sleep(1500); await A.shot(path.join(DIR, 'spiel_alle_stehen.png'));
    await menschen(reihe(1, { blick: Math.PI * 0.8 })); await sleep(900); await A.shot(path.join(DIR, 'spiel_alle_gehen.png'));
    await menschen(reihe(2, { blick: Math.PI * 0.7 })); await sleep(900); await A.shot(path.join(DIR, 'spiel_alle_rennen.png'));
    await menschen(reihe(0).map((m, i) => ({ ...m, id: 'n' + i, x: p.x + (2.5 - (i % 6)) * 0.7, z: p.z + 4 + Math.floor(i / 6) * 1.4 }))); await frei({ x: p.x, z: p.z + 4.6 }, 4.4, 2.0, 46, 1.2); await A.shot(path.join(DIR, 'spiel_nah.png'));
    // 36 Menschen: gleiche Figuren in anderen Farben
    await menschen(Array.from({ length: 36 }, (_, i) => ({ id: 'f' + i, typ: i % 12, farbe: Math.floor(i / 12), x: p.x + (5.5 - (i % 12)) * 0.85, z: p.z + 6 + Math.floor(i / 12) * 2.2, blick: Math.PI, anim: 0, lp: 0 })));
    await frei({ x: p.x, z: p.z + 8 }, 11, 4.2, 40, 0.8); await A.shot(path.join(DIR, 'spiel_farben.png'));
    // Spielkamera
    await menschen(Array.from({ length: 12 }, (_, i) => ({ id: 's' + i, typ: i, farbe: 0, x: p.x + ((i * 53) % 11 - 5) * 0.9, z: p.z - 3.5 - ((i * 37) % 12) * 1.3, blick: (i * 1.7) % 6.28, anim: [0, 1, 1, 0, 2, 1][i % 6], lp: 0 })));
    await A.ev('(() => { const T = __z3d; T.festLoesen(); T.kameraFrei = false; })()'); await sleep(1500); await frames(3); await A.shot(path.join(DIR, 'spiel_kamera.png'));
    await A.ev("__z3d.tagNacht.festsetzen(23)"); await sleep(1500); await A.shot(path.join(DIR, 'spiel_kamera_nacht.png')); await A.ev("__z3d.tagNacht.festsetzen(13)");
    // Verwandlung über den Server (Netz bis zur Darstellung)
    await A.ev('delete __z3d.netz.menschen');
    const ms = [0, 1, 2, 3].map(i => { const m = r.menschen.neu(p.x + (i - 1.5) * 1.5, p.z + 5 + (i % 2)); m.steht = 999; m.blick = Math.PI + (i - 1.5) * 0.25; return m; });
    await frei({ x: p.x, z: p.z + 5.5 }, 6, 2.2, 42, 0.8); await A.warteBis('__z3d.menschenD.aktiv.size === 4', 60000); await sleep(800); await A.shot(path.join(DIR, 'biss_0_gesund.png'));
    for (const m of ms) { r.menschen.beissen(m); m.gebissen.nach = 1e9; }
    await sleep(500); await A.shot(path.join(DIR, 'biss_1_taumeln.png')); await sleep(1000); await A.shot(path.join(DIR, 'biss_2_fallen.png'));
    for (const m of ms) { m.gebissen.nach = 100; m.gebissen.t = 90; } await sleep(1800); await A.shot(path.join(DIR, 'biss_3_liegen.png'));
    for (const m of ms) m.gebissen.t = 200; await sleep(450); await A.shot(path.join(DIR, 'biss_4_aufstehen.png'));
    await sleep(2500);
    for (const z of r.zombies.liste.values()) { z.reakT = 1e9; z.ziel = null; }
    await sleep(600); await A.shot(path.join(DIR, 'biss_5_zombies.png'));
    ergebnis.verwandelt = await A.ev('[...__z3d.zd.aktiv.values()].map(f => ({ mensch: !!f.daten?.zivil, hoehe: +(f.gruppe.scale.y * (f.daten?.zivil?.hoehe ?? 1.8)).toFixed(2) }))');
    // verwandelte Menschen in allen Bewegungen der Zombies (Darstellung)
    r.zombies.liste.clear();
    for (const [name, anim] of [['stehen', 0], ['gehen', 1], ['rennen', 2], ['angreifen', 3], ['treffer', 5], ['sterben', 4]]) {
      await A.ev(`__z3d.probeSetzen(${JSON.stringify(Array.from({ length: 12 }, (_, i) => ({ id: 'z' + anim + '_' + i, typ: 0, aus: M.gestaltCode(i, 0), x: p.x + (5.5 - i) * 0.95, z: p.z + 7, blick: Math.PI * 0.82, anim, lp: 20, merkmal: 0 })))})`);
      await frei({ x: p.x, z: p.z + 7 }, 10, 1.6, 40, 0.9); await A.ev('__z3d.vorspulen(0.7)'); await sleep(anim === 4 ? 2600 : 700); await frames(2); await A.shot(path.join(DIR, `zombie_${name}.png`));
    }
    await A.ev('__z3d.probeSetzen(0)');
  });
  if (TEILE.has('leistung')) await sitzung(async ({ A }) => {
    const messen = sek => A.ev(`(async () => { const d = [], i = __z3d.szene.renderer.info; let t = performance.now(), calls = 0, tris = 0, n = 0; const ende = t + ${sek} * 1000;
      await new Promise(ok => { const h = () => { const j = performance.now(); d.push(j - t); t = j; calls += i.render.calls; tris += i.render.triangles; n++; if (j > ende) ok(); else requestAnimationFrame(h); }; requestAnimationFrame(h); });
      d.sort((a, b) => a - b); const q = p => +d[Math.min(d.length - 1, Math.floor(d.length * p))].toFixed(2); return { median: q(0.5), p95: q(0.95), aufrufe: Math.round(calls / n), dreiecke: Math.round(tris / n) }; })()`);
    const arten = M.MENSCH_ARTEN.length, aus = {};
    // Menschen im Blickfeld der Spielkamera, 4–55 m, gehend, rennend und stehend
    for (const [name, n, weit] of [['0', 0, 51], ['12', 12, 51], ['40', 40, 51], ['12 nah', 12, 10]]) {   // „nah“: alle 4–14 m, also meist mit dem vollen Netz und Schatten
      await A.ev(`(() => { const v = __z3d.netz.vor, l = []; for (let i = 0; i < ${n}; i++) { const d = 4 + ${weit} * ((i + 0.5) / ${n || 1}), w = ((i * 0.618) % 1 - 0.5) * 0.9;
        l.push({ id: 'm' + i, typ: i % ${arten}, farbe: Math.floor(i / ${arten}), x: v.x + Math.sin(w) * d, z: v.z - Math.cos(w) * d, blick: i * 1.3, anim: [1, 1, 2, 0][i % 4], lp: 0 }); } __z3d.netz.menschen = () => l; })()`);
      await A.warteBis(`__z3d.menschenD.aktiv.size === ${n}`, 120000); await sleep(5000);
      aus[name] = await messen(12);
      if (process.env.DROSSEL) { await A.rufe('Emulation.setCPUThrottlingRate', { rate: Number(process.env.DROSSEL) }); await sleep(3000); aus[name].gedrosselt = (await messen(12)).median; await A.rufe('Emulation.setCPUThrottlingRate', { rate: 1 }); }
      if (n) await A.shot(path.join(DIR, `leistung_${name.replace(' ', '_')}.png`));
    }
    ergebnis.leistung = aus;
    ergebnis.geladen = await A.ev("(() => { const l = performance.getEntriesByType('resource').filter(e => e.name.includes('/modelle/menschen/')); return { dateien: l.length, kb: Math.round(l.reduce((s, e) => s + e.decodedBodySize, 0) / 1024) }; })()");
    ergebnis.texturen = await A.ev('__z3d.szene.renderer.info.memory.textures');
  });
  console.log('Ergebnis:', JSON.stringify(ergebnis)); console.log('Fehler:', JSON.stringify(fehler));
} finally { chrome.beenden(); await server.gracefullyShutdown(false).catch(() => {}); process.exit(0); }

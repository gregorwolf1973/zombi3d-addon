// Prüfbilder Reihenhaus-Gärten (Grenzen, Sichtschutz, Tore, Wege, Carports …) aus 1,7 m und 9 m Höhe sowie aus einem Hintergarten.
// Aufruf: node tools/reihen_bilder_b.mjs   Umgebung: BILD_DIR, PORT, SPIELART=gefecht (Tore offen, Sichtschutz teils umgekippt), PRAEFIX
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { chromeStarten, tabOeffnen } from './cdp.mjs';
import { starte } from '../zombi3d/server/index.mjs';
import { SpielRaum } from '../zombi3d/server/raum.mjs';
const hier = path.dirname(fileURLToPath(import.meta.url));
const DIR = process.env.BILD_DIR || path.join(hier, '..', '..', 'zombi3d-quellen', 'reihen'), PORT = +(process.env.PORT || 3195), PRAEFIX = process.env.PRAEFIX || 'b_';
fs.mkdirSync(DIR, { recursive: true });
const sleep = ms => new Promise(r => setTimeout(r, ms));
const ORTE = JSON.parse(process.env.ORTE || '[{"n":"fussweg","x":401.5,"z":583.3,"dx":0.26,"dz":0.96},{"n":"wohnstrasse","x":-434.6,"z":345.5,"dx":0.53,"dz":0.85}]');
const opt = { zombies_grund: 0, zombies_je_spieler: 0, horde_je_spieler: 0, zeit_start: 13, zeit_anhalten: true }; if (process.env.SPIELART) opt.spielart = process.env.SPIELART;
const server = await starte({ port: PORT, leise: true, optionen: opt });
// Hintergarten-Blick: nächste Sichtschutzwand zum Ort (Lage aus dem Server-Welt-Zaun)
const raum0 = () => [...SpielRaum.alle][0];
const chrome = await chromeStarten({ port: PORT + 20, groesse: '1280,720' });
try {
  const A = await tabOeffnen(chrome.port, `http://127.0.0.1:${PORT}/index.html?auto=1&name=Pia&sprache=aus&boden=gezeichnet`, { breite: 1280, hoehe: 720 });
  await A.warteBis('window.__bereit === true && !!window.__z3d.netz.id', 300000);
  const r = raum0(), la = r.lauf.get(await A.ev('__z3d.netz.id')); r.zombies.nachschubAn = false; r.zombies.liste.clear(); la.schutzT = 1e9;
  await A.ev("__z3d.szene.qualitaetSetzen('hoch')"); await A.warteBis('__z3d.fps > 1', 120000);
  const frames = (n = 3) => A.ev(`(async () => { for (let i = 0; i < ${n}; i++) await new Promise(r => requestAnimationFrame(r)); return 1; })()`);
  const kamera = async (bx, by, bz, lx, ly, lz) => { await A.ev(`(() => { const T = __z3d, c = T.szene.kamera; T.kameraFrei = true; c.position.set(${bx}, ${by}, ${bz}); c.lookAt(${lx}, ${ly}, ${lz}); T.szene.scene.fog.near = 300; T.szene.scene.fog.far = 600; })()`); };
  const dinge = r.welt.kollision.zaeune.reihen.dinge;
  for (const O of ORTE) {
    la.x = O.x - O.dx * 16; la.z = O.z - O.dz * 16; la.ebene = 0; la.queue.length = 0; await sleep(4000);
    for (const h of [1.7, 9]) {
      const g = h > 3 ? 12 : 8;
      await A.ev(`(() => { const g = __z3d.gelaende; return g.terrainAn(${O.x}, ${O.z}); })()`);
      const y = await A.ev(`__z3d.gelaende.terrainAn(${O.x - O.dx * g}, ${O.z - O.dz * g})`), y2 = await A.ev(`__z3d.gelaende.terrainAn(${O.x}, ${O.z})`);
      await kamera(O.x - O.dx * g, y + h, O.z - O.dz * g, O.x + O.dx * 14, y2 + (h > 3 ? -2 : 0.8), O.z + O.dz * 14);
      await sleep(3500); await frames(6);
      const f = path.join(DIR, `${PRAEFIX}${O.n}_${String(h).replace('.', '_')}m.png`); await A.shot(f); console.log('Bild', f);
    }
    // Blick in einen Hintergarten: Sichtschutzwand in der Nähe, Kamera 7 m dahinter (gegen die Hausrichtung), Blick zum Haus
    const s = dinge.filter(d => d.art === 'sichtschutz').sort((a, b) => Math.hypot(a.x - O.x, a.z - O.z) - Math.hypot(b.x - O.x, b.z - O.z))[0];
    if (s && Math.hypot(s.x - O.x, s.z - O.z) < 120) {
      const nx = Math.cos(s.w), nz = -Math.sin(s.w), cx = s.x - nx * 7, cz = s.z - nz * 7;
      la.x = cx; la.z = cz; la.queue.length = 0; await sleep(4000);
      const y = await A.ev(`__z3d.gelaende.terrainAn(${cx}, ${cz})`), y2 = await A.ev(`__z3d.gelaende.terrainAn(${s.x}, ${s.z})`);
      await kamera(cx + nz * 2.5 + nx * 3, y + 3.2, cz - nx * 2.5 + nz * 3, s.x + nx * 1, y2 + 0.8, s.z + nz * 1); await sleep(3500); await frames(6);
      const f = path.join(DIR, `${PRAEFIX}${O.n}_garten.png`); await A.shot(f); console.log('Bild', f, 'Sichtschutz', s.x, s.z);
    } else console.log('kein Sichtschutz nahe', O.n);
  }
  console.log('Fehler:', JSON.stringify(A.fehler.slice(0, 8)));
  const info = await A.ev('JSON.stringify({ aufrufe: __z3d.szene.renderer.info.render.calls, dreiecke: __z3d.szene.renderer.info.render.triangles })'); console.log('Renderinfo', info);
  await A.schliessen();
} finally { chrome.beenden(); await server.gracefullyShutdown?.(false).catch(() => {}); process.exit(0); }

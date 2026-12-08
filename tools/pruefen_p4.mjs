// Sicht- und Leistungsprüfung „Licht bei Nacht“ (P4): feste Ansichten bei Nacht. Aufruf:  node tools/pruefen_p4.mjs [messen|bilder|beides]
// Umgebung: P4_DIR (Bildordner), P4_ROOT (anderer Quellstand zum Vergleichen), STUNDE (23), STUFE (mittel), SKALA (Pixeldichte, 1), ANSICHTEN (Namen mit Komma), PORT (2643, Chrome PORT+7000).
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { chromeStarten, tabOeffnen } from './cdp.mjs';

const hier = path.dirname(fileURLToPath(import.meta.url)), ROOT = process.env.P4_ROOT || path.join(hier, '..');
const von = p => import(pathToFileURL(path.join(ROOT, 'zombi3d', p)).href);
const { starte } = await von('server/index.mjs'), { SpielRaum } = await von('server/raum.mjs');
const MODUS = process.argv[2] || 'beides', DIR = process.env.P4_DIR || path.join(hier, '..', 'bilder_p4'); fs.mkdirSync(DIR, { recursive: true });
const PORT = +(process.env.PORT || 2643), STUNDE = Number(process.env.STUNDE ?? 23), STUFE = process.env.STUFE || 'mittel', sleep = ms => new Promise(r => setTimeout(r, ms));
// Ansichten: Spieler (x, z, ebene), freie Kamera: von [x, Höhe über Grund, z] nach [x, Höhe, z]; ego: Kamera des Spiels (yaw = Blickrichtung der Kamera)
const ANSICHTEN = JSON.parse(fs.readFileSync(path.join(hier, 'p4_ansichten.json'), 'utf8'));
const wahl = process.env.ANSICHTEN ? process.env.ANSICHTEN.split(',') : null;
const server = await starte({ port: PORT, leise: true, optionen: { zombies_grund: 0, zombies_je_spieler: 0, horde_je_spieler: 0, zeit_start: STUNDE, zeit_anhalten: true } });
const chrome = await chromeStarten({ port: PORT + 7000, flags: MODUS === 'bilder' ? [] : ['--disable-gpu-vsync', '--disable-frame-rate-limit'] });
let A;
try {
  A = await tabOeffnen(chrome.port, `http://127.0.0.1:${PORT}/index.html?auto=1&name=Pia`);
  await A.warteBis('window.__bereit === true && !!window.__z3d.netz.id', 300000);
  const r = [...SpielRaum.alle][0], la = r.lauf.get(await A.ev('__z3d.netz.id'));
  r.zombies.nachschubAn = false; r.zombies.liste.clear(); la.schutzT = 1e9;
  await A.ev(`__z3d.szene.qualitaetSetzen('${STUFE}')`); await A.rufe('Emulation.setDeviceMetricsOverride', { width: 1280, height: 720, deviceScaleFactor: Number(process.env.SKALA) || 1, mobile: false });
  await A.warteBis('__z3d.fps > 1', 120000);
  const frames = (n = 3) => A.ev(`(async () => { for (let i = 0; i < ${n}; i++) await new Promise(r => requestAnimationFrame(r)); return 1; })()`);
  const messen = sek => A.ev(`(async () => { const d = [], i = __z3d.szene.renderer.info; i.autoReset = false; let t = performance.now(), calls = 0, tris = 0, n = 0; const ende = t + ${sek} * 1000;
    await new Promise(ok => { const h = () => { const j = performance.now(); d.push(j - t); t = j; calls += i.render.calls; tris += i.render.triangles; i.reset(); n++; if (j > ende) ok(); else requestAnimationFrame(h); }; i.reset(); requestAnimationFrame(h); });
    i.autoReset = true; d.shift(); d.sort((a, b) => a - b); const q = p => +d[Math.min(d.length - 1, Math.floor(d.length * p))].toFixed(2);
    return { median: q(0.5), p95: q(0.95), aufrufe: Math.round(calls / n), dreiecke: Math.round(tris / n), programme: i.programs.length }; })()`);
  const werte = [];
  for (const a of ANSICHTEN) {
    if (wahl && !wahl.includes(a.name)) continue;
    la.x = a.spieler[0]; la.z = a.spieler[1]; la.ebene = 0; la.queue.length = 0; r.zombies.liste.clear();
    await sleep(900);
    await A.ev(`(() => { const T = __z3d, s = T.steuerung; s.yaw = ${a.yaw ?? 0}; s.pitch = ${a.pitch ?? 0.2}; s.abstand = ${a.abstand ?? 6}; s.egoModus = ${!!a.ego}; T.kameraFrei = ${!!a.von};
      const v = ${JSON.stringify(a.von ?? null)}, n = ${JSON.stringify(a.nach ?? null)}, c = T.szene.kamera;
      if (v) { c.position.set(v[0], T.gelaende.terrainAn(v[0], v[2]) + v[1], v[2]); c.lookAt(n[0], T.gelaende.terrainAn(n[0], n[2]) + n[1], n[2]); }
      T.probeSetzen(${a.zombies ? `(${JSON.stringify(a.zombies)}).map((p, i) => { const arten = T.zd.daten.map((d, k) => (d ? k : -1)).filter(k => k >= 0); return { id: 'p' + i, typ: arten[i % arten.length], x: p[0], z: p[1], blick: p[2] ?? 0, anim: i % 2, lp: 20, ebene: 0 }; })` : '{ liste: [] }'});
    })()`);
    await sleep(3500); await frames(4);
    if (MODUS !== 'messen') await A.shot(path.join(DIR, `${a.name}${process.env.ZUSATZ ?? ''}.png`));
    if (MODUS !== 'bilder') werte.push({ ansicht: a.name, ...(await messen(Number(process.env.SEKUNDEN) || 6)) });
  }
  if (werte.length) console.log('WERTE', JSON.stringify({ gpu: chrome.gpu, stufe: STUFE, stunde: STUNDE, werte }));
  if (process.env.AUSWERTEN) console.log('AUS', JSON.stringify(await A.ev(process.env.AUSWERTEN)));
  console.log('Fehler:', JSON.stringify(A.fehler.slice(0, 8)));
} finally { chrome.beenden(); await server.gracefullyShutdown?.(false).catch(() => {}); process.exit(0); }

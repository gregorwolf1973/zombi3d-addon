// 0.99.28 Sichtprüfung: Laternen auf dem Gehweg und Umknicken durch einen Panzer (nachts, Kamera fest). Aufruf: node tools/pruefen_laternen.mjs <ordner>
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { chromeStarten, tabOeffnen } from './cdp.mjs';
const WURZEL = path.join(path.dirname(fileURLToPath(import.meta.url)), '..'), DIR = process.argv[2], sleep = ms => new Promise(r => setTimeout(r, ms));
const { starte } = await import(path.join(WURZEL, 'zombi3d/server/index.mjs')), { SpielRaum } = await import(path.join(WURZEL, 'zombi3d/server/raum.mjs'));
const PORT = 2853, server = await starte({ port: PORT, leise: true, optionen: { zombies_grund: 0, zombies_je_spieler: 0, horde_je_spieler: 0, menschen: 0 } });
const chrome = await chromeStarten({ port: PORT + 1000, groesse: '960,540' });
try {
  const A = await tabOeffnen(chrome.port, `http://127.0.0.1:${PORT}/index.html?auto=1&name=susi&figur=susi&sprache=aus`, { breite: 960, hoehe: 540 });
  await A.warteBis('window.__bereit === true && !!window.__z3d.netz.id', 240000);
  const id = await A.ev('__z3d.netz.id'), r = [...SpielRaum.alle].find(q => q.lauf.has(id)), la = r.lauf.get(id); la.schutzT = 9999;
  await A.ev(`(() => { let s = document.head.appendChild(document.createElement('style')); s.textContent = 'body > *:not(canvas) { visibility: hidden !important }'; })()`);
  // eine Laterne an einer Wohnstraße, ~60 m vom Start
  const l = await A.ev(`(() => { const n = __z3d.nachtLicht ?? null; const L = (n ?? window.__z3d).orte ?? null; return L ? JSON.stringify(L.filter(o => !o.neu).sort((a, b) => Math.hypot(a.x - ${la.x}, a.z - ${la.z}) - Math.hypot(b.x - ${la.x}, b.z - ${la.z}))[3]) : 'null'; })()`);
  console.log('Laterne', l); const o = JSON.parse(l); if (!o) throw new Error('keine Laternenliste unter __z3d.nachtLicht');
  la.x = o.x + o.nx * 9; la.z = o.z + o.nz * 9; la.queue.length = 0; await sleep(2500);
  for (const [h, n] of [[13, 'tag'], [22.5, 'nacht']]) {
    await A.ev(`__z3d.tagNacht.festsetzen(${h})`);
    await A.ev(`(() => { const z = __z3d, k = z.szene.kamera; z.kameraFrei = true; k.position.set(${o.x + o.nx * 7 - o.nz * 9}, z.daten.gelaende.terrainAn(${o.x}, ${o.z}) + 2.2, ${o.z + o.nz * 7 + o.nx * 9}); k.lookAt(${o.x}, z.daten.gelaende.terrainAn(${o.x}, ${o.z}) + 2.5, ${o.z}); })()`);
    await sleep(2500); await A.shot(path.join(DIR, `laterne_${n}_steht.png`));
  }
  await A.ev(`__z3d.nachtLicht.ueberfahren([{ art: 'leopard', x: ${o.x}, z: ${o.z}, w: ${Math.atan2(-o.nz, o.nx)}, v: 3 }])`); await sleep(1500);
  await A.shot(path.join(DIR, 'laterne_nacht_umgeknickt.png'));
  console.log('Zustand', JSON.stringify(await A.ev(`(() => { const z = __z3d.nachtLicht.zustaende.find(q => q.um !== undefined); return z && { art: z.art, um: z.um }; })()`)));
} catch (e) { console.log('FEHLER', e.message); } finally { chrome.beenden(); process.exit(0); }

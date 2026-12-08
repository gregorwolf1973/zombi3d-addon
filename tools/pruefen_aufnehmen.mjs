// Sichtprüfung Paket 3 (Gregor 7.12.): Waffen aufnehmen – das Fadenkreuz entscheidet, Hinweis „Name 12/30“, langes E tauscht gegen die Waffe auf demselben Platz.
// Aufruf: node tools/pruefen_aufnehmen.mjs   (Bild nach FIG_DIR, Standard <tmp>/zombi3d-aufnehmen; Server Port 2873, Chrome 3873)
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { chromeStarten, tabOeffnen } from './cdp.mjs';

const WURZEL = process.env.WURZEL || path.join(path.dirname(fileURLToPath(import.meta.url)), '..');
const DIR = process.env.FIG_DIR || path.join(os.tmpdir(), 'zombi3d-aufnehmen'); fs.mkdirSync(DIR, { recursive: true });
const PORT = +(process.env.PORT || 2873), sleep = ms => new Promise(r => setTimeout(r, ms));
const { starte } = await import(path.join(WURZEL, 'zombi3d/server/index.mjs')), { SpielRaum } = await import(path.join(WURZEL, 'zombi3d/server/raum.mjs'));
const { offenerPlatz } = await import(path.join(WURZEL, 'zombi3d/tests/hilfe.mjs'));
const server = await starte({ port: PORT, leise: true, optionen: { zombies_grund: 0, zombies_je_spieler: 0, horde_je_spieler: 0, menschen: 0 } });
const chrome = await chromeStarten({ port: PORT + 1000, groesse: '960,540' });
try {
  const A = await tabOeffnen(chrome.port, `http://127.0.0.1:${PORT}/index.html?auto=1&name=susi&figur=susi&sprache=aus`, { breite: 960, hoehe: 540 });
  await A.warteBis('window.__bereit === true && !!window.__z3d.netz.id && !!window.__z3d.behaelter', 240000);
  const id = await A.ev('__z3d.netz.id'), r = [...SpielRaum.alle].find(q => q.lauf.has(id)), la = r.lauf.get(id);
  r.zombies.nachschubAn = false; r.zombies.liste.clear(); la.schutzT = 9999;
  await A.ev("__z3d.szene.qualitaetSetzen('niedrig'); __z3d.tagNacht.festsetzen(13)");
  const o = offenerPlatz(12); la.x = o.x; la.z = o.z; la.blick = 0; la.queue.length = 0; la.w.plaetze[1] = { art: 'gewehr', mag: 7 }; la.w.aktiv = 2; la.w.aenderung = true;
  while (la.inv.hinzu('benzin', 99) > 0);   // Inventar voll
  const ak = r.boden.legeHin({ id: 'ak', n: 1, mag: 12 }, o.x - 0.4, o.z + 1.4), vb = r.boden.legeHin({ id: 'verband', n: 1 }, o.x + 0.3, o.z + 0.4);
  await sleep(2500);
  await A.ev(`(() => { const s = __z3d.steuerung; s.egoModus = true; s.yaw = ${Math.PI}; })()`); await sleep(500);
  // Neigung suchen, bei der das Fadenkreuz auf der AK liegt
  let gef = null;
  for (let p = -1.2; p <= 1.2 && !gef; p += 0.05) { await A.ev(`__z3d.steuerung.pitch = ${p}`); await sleep(120);
    const n = await A.ev(`(() => { const v = __z3d.netz.vor, n = __z3d.behaelter.naechste(v.x, v.z, v.ebene ?? 0); return n.gezielt ? n.boden.item : null; })()`); if (n === 'ak') gef = p; }
  console.log('Fadenkreuz auf AK bei Neigung', gef?.toFixed(2), '(Verband liegt näher)');
  await sleep(600); const hinweis = await A.ev(`document.getElementById('kistenhinweis').textContent`); console.log('Hinweis:', hinweis);
  await A.shot(path.join(DIR, 'hinweis.png'));
  await A.rufe('Input.dispatchKeyEvent', { type: 'keyDown', code: 'KeyE', key: 'e', windowsVirtualKeyCode: 69 }); await sleep(700);
  await A.rufe('Input.dispatchKeyEvent', { type: 'keyUp', code: 'KeyE', key: 'e', windowsVirtualKeyCode: 69 }); await sleep(2000);
  console.log('nach langem E: Platz 2 =', JSON.stringify(la.w.plaetze[1]), 'aktiv', la.w.aktiv, 'AK am Boden', r.boden.liste.has(ak.id), 'G95 am Boden', [...r.boden.liste.values()].some(b => b.item.id === 'gewehr'), 'Verband am Boden', r.boden.liste.has(vb.id));
  console.log('Meldung', await A.ev(`document.getElementById('meldung')?.textContent ?? ''`));
} catch (e) { console.log('FEHLER', e?.message ?? e); } finally { chrome.beenden?.(); await server.gracefullyShutdown?.(false).catch(() => {}); process.exit(0); }

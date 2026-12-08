// Sichtprüfung E5 (Ego-Viewmodel und Griffpunkt-Haltung): je Held und Waffe Stehen/Gehen/Rennen/Zielen, jeweils Ego-Ansicht und Außenansicht (schräg von vorn-rechts und von links).
// Aufruf: E5_DIR=<ordner> PORT=2611 node tools/pruefen_e5.mjs [susi,ronny,…] [pistole,gewehr,schrot,messer,schlaeger,faust] [stehen,gehen,rennen,zielen]
// Ergebnis: Einzelbilder <held>_<waffe>_<zustand>_<ego|aussen|links>.png und je Held ein Übersichtsblatt blatt_<held>_<ego|aussen|links>.jpg (Zeilen = Waffen, Spalten = Zustände).
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import sharp from 'sharp';
import { chromeStarten, tabOeffnen } from './cdp.mjs';
import { starte } from '../zombi3d/server/index.mjs';
import { SpielRaum } from '../zombi3d/server/raum.mjs';
import { offenerPlatz } from '../zombi3d/tests/hilfe.mjs';

const hier = path.dirname(fileURLToPath(import.meta.url));
const DIR = process.env.E5_DIR || path.join(hier, '..', 'bilder_e5'); fs.mkdirSync(DIR, { recursive: true });
const ALLE_W = ['pistole', 'gewehr', 'schrot', 'messer', 'schlaeger', 'faust'], ALLE_Z = ['stehen', 'gehen', 'rennen', 'zielen'];
const HELDEN = (process.argv[2] || 'susi,ronny,mia,kai,finn,nora,lea,jana,kim,vera,romy,greta,jonas,rick,bruno').split(','), WAFFEN = (process.argv[3] || 'pistole,gewehr,schrot,messer,schlaeger,faust').split(','), ZUST = (process.argv[4] || 'stehen,gehen,rennen,zielen').split(',');
const PORT = +(process.env.PORT || 2611), sleep = ms => new Promise(r => setTimeout(r, ms)), B = 960, H = 540;
const TASTEN = { stehen: '', gehen: 'KeyW', rennen: 'KeyW,ShiftLeft', zielen: '' };
const server = await starte({ port: PORT, leise: true, optionen: { zombies_grund: 0, zombies_je_spieler: 0, horde_je_spieler: 0 } });
const chrome = await chromeStarten({ port: +(process.env.CDP || PORT + 1000), groesse: `${B},${H}` });
const fehler = [];
try {
  for (const held of HELDEN) {
    const A = await tabOeffnen(chrome.port, `http://127.0.0.1:${PORT}/index.html?auto=1&name=${held}&figur=${held}&sprache=aus`, { breite: B, hoehe: H });
    if (!await A.warteBis('window.__bereit === true && !!window.__z3d.netz.id', 240000)) { console.log(held, 'startet nicht', A.fehler.slice(0, 5)); continue; }
    const r = [...SpielRaum.alle].at(-1), la = r.lauf.get(await A.ev('__z3d.netz.id')), o = offenerPlatz(16);
    r.zombies.nachschubAn = false; r.zombies.liste.clear(); la.schutzT = 9999; la.lp = 100; la.x = o.x; la.z = o.z; la.blick = Math.PI;
    await A.ev("__z3d.szene.qualitaetSetzen('mittel')"); await A.warteBis('__z3d.fps > 1', 120000);
    const frames = (n = 3) => A.ev(`(async () => { for (let i = 0; i < ${n}; i++) await new Promise(r => requestAnimationFrame(r)); return 1; })()`);
    const frei = async (w, h, d) => { await A.ev(`(() => { const T = __z3d, f = T.eigene.gruppe.position, c = T.szene.kamera; T.festPunkt(); T.kameraFrei = true; const b = T.blick + ${w};
      c.position.set(f.x - Math.sin(b) * ${d}, f.y + ${h}, f.z - Math.cos(b) * ${d}); c.fov = 38; c.updateProjectionMatrix(); c.lookAt(f.x, f.y + 1.05, f.z); })()`); await frames(3); };
    const normal = () => A.ev('(() => { const T = __z3d; T.festLoesen(); T.kameraFrei = false; })()');
    for (const w of WAFFEN) {
      const schuss = ['pistole', 'gewehr', 'schrot'].includes(w);
      await A.ev(`(() => { const T = __z3d; T.wk.inv = ${schuss ? `{ ...T.wk.inv, a: 1, p: [['${w}', 10], null] }` : `{ ...T.wk.inv, a: 0, nk: ${w === 'faust' ? 'null' : `'${w}'`} }`}; })()`); await sleep(700);
      for (const z of ZUST) {
        if (z === 'zielen' && !schuss) continue;
        await A.ev(`(() => { const s = __z3d.steuerung; s.egoModus = false; s.yaw = 0; s.pitch = 0.1; s.abstand = 4.5; s.zielen = ${z === 'zielen'}; for (const k of ['KeyW','ShiftLeft']) s.tasten[k] = false; for (const k of '${TASTEN[z]}'.split(',').filter(Boolean)) s.tasten[k] = true; })()`);
        await sleep(1500);
        await frei(Math.PI - 0.75, 0.45, 2.7); await A.shot(path.join(DIR, `${held}_${w}_${z}_aussen.png`));
        await frei(Math.PI / 2, 0.3, 2.7); await A.shot(path.join(DIR, `${held}_${w}_${z}_links.png`));
        await normal(); await A.ev('(() => { const s = __z3d.steuerung; s.egoModus = true; s.pitch = 0.04; })()'); await sleep(900); await frames(3);
        await A.shot(path.join(DIR, `${held}_${w}_${z}_ego.png`));
        await A.ev('__z3d.steuerung.egoModus = false');
      }
      await A.ev("(() => { const s = __z3d.steuerung; s.zielen = false; s.tasten.KeyW = false; s.tasten.ShiftLeft = false; })()");
    }
    const f = A.fehler.filter(x => !/favicon/.test(x)); if (f.length) fehler.push(held + ': ' + f.slice(0, 4).join(' | '));
    await A.schliessen();
    // Übersichtsblätter
    for (const sicht of ['ego', 'aussen', 'links']) {
      const kb = 480, kh = 270, teile = [];
      // immer alle Zeilen/Spalten aus den vorhandenen Dateien (auch nach einem Teil-Lauf)
      ALLE_W.forEach((w, zi) => ALLE_Z.forEach((z, si) => { const f = path.join(DIR, `${held}_${w}_${z}_${sicht}.png`); if (fs.existsSync(f)) teile.push({ f, left: si * kb, top: zi * kh }); }));
      const bilder = await Promise.all(teile.map(async t => ({ input: await sharp(t.f).resize(kb, kh).toBuffer(), left: t.left, top: t.top })));
      await sharp({ create: { width: ALLE_Z.length * kb, height: ALLE_W.length * kh, channels: 3, background: '#222' } }).composite(bilder).jpeg({ quality: 85 }).toFile(path.join(DIR, `blatt_${held}_${sicht}.jpg`));
    }
    console.log(held, 'fertig');
  }
  console.log('Fehler:', JSON.stringify(fehler));
} finally { chrome.beenden(); server.close?.(); process.exit(0); }

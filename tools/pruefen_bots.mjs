// Sichtprüfung Bots (server/bots.mjs): eine Runde mit einem Menschen (headless Chrome) und drei Bots – Start im Safehouse, Folgen nach draußen, Kampf,
// Durchsuchen, Wiederbeleben, Treppe ins Obergeschoss. Bilder nach BOTS_DIR (Vorgabe bilder_bots/, gitignored), Messwerte als JSON auf die Konsole.
// Aufruf: node tools/pruefen_bots.mjs   (Server PORT 2691, Chrome CDP 9691; nur die eigenen Prozesse werden beendet)
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { chromeStarten, tabOeffnen } from './cdp.mjs';
import { starte } from '../zombi3d/server/index.mjs';
import { SpielRaum } from '../zombi3d/server/raum.mjs';
import { ZOMBIE_TYPEN } from '../zombi3d/gemeinsam/regeln.mjs';

const hier = path.dirname(fileURLToPath(import.meta.url));
const DIR = process.env.BOTS_DIR || path.join(hier, '..', 'bilder_bots'); fs.mkdirSync(DIR, { recursive: true });
const PORT = Number(process.env.PORT) || 2691, CDP = Number(process.env.CDP) || 9691, sleep = ms => new Promise(r => setTimeout(r, ms));
const server = await starte({ port: PORT, leise: true, optionen: { zombies_grund: 0, zombies_je_spieler: 0, horde_je_spieler: 0, zombie_schaden: 4, bots: 3, afk_sekunden: 0 } });
const chrome = await chromeStarten({ port: CDP }); const erg = {};
try {
  const A = await tabOeffnen(chrome.port, `http://127.0.0.1:${PORT}/index.html?auto=1&name=Gregor`);
  await A.warteBis('window.__bereit === true && !!window.__z3d.netz.id', 300000);
  const r = [...SpielRaum.alle][0], id = await A.ev('__z3d.netz.id'), la = r.lauf.get(id), inn = r.welt.innen, kol = r.welt.kollision, gel = r.welt.gelaende;
  r.zombies.nachschubAn = false; r.zombies.liste.clear(); la.schutzT = 999;
  await A.ev("__z3d.szene.qualitaetSetzen('mittel')"); await A.warteBis('__z3d.fps > 1', 120000);
  const frames = (n = 3) => A.ev(`(async () => { for (let i = 0; i < ${n}; i++) await new Promise(r => requestAnimationFrame(r)); return 1; })()`);
  const setze = (x, z, eb = 0, blick = la.blick) => { la.x = x; la.z = z; la.ebene = eb; la.blick = blick; la.queue.length = 0; };
  const blick = (yaw, pitch = 0.3, abstand = 6) => A.ev(`(() => { const s = __z3d.steuerung; s.yaw = ${yaw}; s.pitch = ${pitch}; s.abstand = ${abstand}; })()`);
  const kamera = async (px, py, pz, zx, zy, zz, fov = 60) => { await A.ev(`(() => { const T = __z3d; T.kameraFrei = true; const c = T.szene.kamera; c.position.set(${px}, ${py}, ${pz}); c.lookAt(${zx}, ${zy}, ${zz}); c.fov = ${fov}; c.updateProjectionMatrix(); })()`); await sleep(700); await frames(3); };
  const normal = () => A.ev('(() => { const T = __z3d; T.kameraFrei = false; T.szene.kamera.fov = 60; T.szene.kamera.updateProjectionMatrix(); })()');
  const shot = async n => { await frames(2); await A.shot(path.join(DIR, n + '.png')); };
  const bots = () => r.bots.botListe(), namen = () => bots().map(([s]) => r.state.spieler.get(s).name);
  const lage = () => bots().map(([s, l, b]) => ({ name: r.state.spieler.get(s).name, x: +l.x.toFixed(1), z: +l.z.toFixed(1), eb: l.ebene, lp: Math.round(l.lp), rolle: b.plan.rolle, auftrag: b.plan.auftrag?.art ?? null, d: +Math.hypot(l.x - la.x, l.z - la.z).toFixed(1) }));
  const warte = async (bed, ms) => { const ende = Date.now() + ms; while (Date.now() < ende) { if (bed()) return true; await sleep(100); } return bed(); };
  erg.bots = namen(); erg.figuren = bots().map(([s]) => r.state.spieler.get(s).figur);

  // a) Start im Safehouse: der Mensch und drei Bots mit Namensschild
  await blick(la.blick + Math.PI * 0.9, 0.45, 7); await sleep(3000); await shot('a_start_safehouse'); erg.start = lage();

  // b) Folgen: der Mensch steht vor der Kirche, die Begleiter kommen durch die Haustür nach
  const hs = inn.haeuser[inn.hausAn(la.x, la.z)], d0 = hs.haustuer, vor = { x: d0.x + d0.nx * 9, z: d0.z + d0.nz * 9 };
  r.bots.befehl(id, 'alle folgt mir');
  setze(vor.x, vor.z, 0, Math.atan2(d0.nx, d0.nz)); await blick(Math.atan2(d0.nx, d0.nz), 0.35, 8);
  erg.folgenOk = await warte(() => bots().every(([, l]) => inn.hausAn(l.x, l.z) < 0 && Math.hypot(l.x - la.x, l.z - la.z) < 7), 25000); await sleep(1500);
  await shot('b_folgen_vor_der_kirche'); erg.folgen = lage(); erg.tuerOffen = !inn.zu(hs);

  // c) Kampf: vier Zombies jagen den Menschen, die Bots schießen (Bild mit Blick über die Gruppe zu den Zombies)
  const typ = ZOMBIE_TYPEN.indexOf('zc_mann1'), zs = [];
  for (let i = 0; i < 4; i++) { let x = vor.x + d0.nx * 16 - d0.nz * (i * 2 - 3), z = vor.z + d0.nz * 16 + d0.nx * (i * 2 - 3); if (kol.blockiert(x, z, 0.5)) { x = vor.x + d0.nx * 12; z = vor.z + d0.nz * 12; } const zo = r.zombies.spawn(x, z, typ, 0); zo.ziel = id; zo.reakT = 0; zo.tempoF = 0.35; zs.push(zo); }
  const sch0 = bots().map(([, l]) => l.w.schussNr);
  await blick(Math.atan2(d0.nx, d0.nz) + Math.PI, 0.3, 9); await sleep(1600); await shot('c_kampf');
  erg.kampfOk = await warte(() => zs.every(z => z.tot || !r.zombies.liste.has(z.id)), 25000);
  erg.schuesse = bots().map(([, l], i) => l.w.schussNr - sch0[i]); erg.menschLp = Math.round(la.lp); await sleep(600); await shot('c2_nach_dem_kampf');

  // d) Durchsuchen: Befehl im Chat, Bild vom ersten Bot, der draußen einen Behälter durchsucht
  r.bots.befehl(id, 'alle durchsuchen');
  let sucher = null;
  await warte(() => (sucher = bots().find(([, l]) => l.aktion?.art === 'durchsuchen' && inn.hausAn(l.x, l.z) < 0)), 60000);
  if (sucher) { const l = sucher[1], y = gel.hoeheAn(l.x, l.z); await kamera(l.x + 3.2, y + 2.2, l.z + 3.2, l.x, y + 1, l.z); await shot('d_durchsuchen'); await normal(); }
  erg.durchsuchen = { gefunden: !!sucher, behaelter: [...r.behaelter.liste.values()].filter(c => c.inhalt !== null && c.art !== 'safekiste').length, lage: lage() };

  // e) Wiederbeleben: der Mensch liegt am Boden, ein Bot kniet bei ihm
  r.bots.befehl(id, 'alle folgt mir'); await warte(() => bots().some(([, l]) => Math.hypot(l.x - la.x, l.z - la.z) < 8), 25000);
  Object.assign(la, { lp: 0, unten: true, untenSek: 0, hilfe: 0, schutzT: 0 });
  erg.helferDa = await warte(() => la.hilfe > 0.35, 20000);
  { const y = gel.hoeheAn(la.x, la.z); await kamera(la.x + 3, y + 2, la.z - 3, la.x, y + 0.7, la.z); await shot('e_wiederbeleben'); await normal(); }
  erg.belebt = await warte(() => !la.unten, 15000); la.schutzT = 999; la.lp = 100;

  // f) Treppe: der Mensch geht ins Obergeschoss eines Hauses, die Bots kommen durch Haustür und Treppe nach
  const start = r.welt.start[0];
  const kand = inn.haeuser.map((h, i) => ({ h, i, d: Math.hypot(h.plan.eingang[0] - start.x, h.plan.eingang[1] - start.z) })).filter(({ h }) => h.treppe && h.haustuer && h.plan.og?.raeume.length >= 2 && !kol.blockiert(h.haustuer.x + h.haustuer.nx * 3, h.haustuer.z + h.haustuer.nz * 3, 0.6)).sort((a, b) => a.d - b.d);
  const { h, i: hk } = kand[0], T = h.treppe, oben = { x: T.x + T.ux * (T.L / 2 + 1.0), z: T.z + T.uz * (T.L / 2 + 1.0) };
  setze(oben.x, oben.z, 1, Math.atan2(-T.ux, -T.uz)); await A.warteBis(`__z3d.innenH.drin === ${hk} && __z3d.netz.vor.ebene === 1`, 20000);
  await blick(Math.atan2(-T.ux, -T.uz) + Math.PI, 0.75, 3.8);
  const t0 = Date.now(); erg.treppeOk = await warte(() => bots().filter(([, l]) => l.ebene === 1 && Math.hypot(l.x - la.x, l.z - la.z) < 4.5).length >= 2, 60000); erg.treppeSek = +((Date.now() - t0) / 1000).toFixed(1);
  await sleep(1200); await shot('f_obergeschoss'); erg.treppe = lage(); erg.haus = h.plan.id;
  erg.chat = r.chat.verlauf.map(n => `${n.name}: ${n.text}`).slice(-12);
  await A.ev("document.querySelector('#chat, .chat')?.classList.remove('zu')").catch(() => {}); await shot('g_chat');
  erg.fehler = A.fehler.slice(0, 8); erg.pfade = r.bots.weg.pfade;
  console.log(JSON.stringify(erg, null, 1));
} finally { chrome.beenden(); await server.gracefullyShutdown(false).catch(() => {}); process.exit(0); }

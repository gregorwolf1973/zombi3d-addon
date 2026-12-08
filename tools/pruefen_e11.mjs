// Sichtprüfung E11: Pflanzen am Boden, Ego-Sicht Tag/Nacht, Kanonenrauch, brennendes Auto, ausgebranntes Wrack; zählt Shader-Programme vor/nach dem Schuss.
// Aufruf: node tools/pruefen_e11.mjs   (Bilder nach FIG_DIR, Standard ~/code/zombi3d-quellen/pruefbilder-e11; Server Port 2811, Chrome 3811)
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { chromeStarten, tabOeffnen } from './cdp.mjs';
import { starte } from '../zombi3d/server/index.mjs';
import { SpielRaum } from '../zombi3d/server/raum.mjs';
import { zielWinkel } from '../zombi3d/gemeinsam/kanone.mjs';

const DIR = process.env.FIG_DIR || path.join(os.homedir(), 'code/zombi3d-quellen/pruefbilder-e11'); fs.mkdirSync(DIR, { recursive: true });
const PORT = +(process.env.PORT || 2811), CDP = PORT + 1000, sleep = ms => new Promise(r => setTimeout(r, ms)), NUR = process.env.NUR?.split(',');
const server = await starte({ port: PORT, leise: true, optionen: { zombies_grund: 0, zombies_je_spieler: 0, horde_je_spieler: 0, kanone_pause: 2 } });
const chrome = await chromeStarten({ port: CDP, groesse: '900,506' });
const offen = (await import('../zombi3d/tests/hilfe.mjs')).offenerPlatz(15), bilder = [];
try {
  const A = await tabOeffnen(chrome.port, `http://127.0.0.1:${PORT}/index.html?auto=1&name=susi&figur=susi&sprache=aus`, { breite: 900, hoehe: 506 });
  await A.warteBis('window.__bereit === true && !!window.__z3d.netz.id && !!window.__z3d.fahrK', 240000);
  const id = await A.ev('__z3d.netz.id'), r = [...SpielRaum.alle].find(q => q.lauf.has(id)), la = r.lauf.get(id), welt = r.welt;
  r.zombies.nachschubAn = false; r.zombies.liste.clear(); la.schutzT = 9999; la.inv.hinzu('taschenlampe', 1);
  await A.ev("__z3d.szene.qualitaetSetzen('mittel')"); await A.warteBis('__z3d.fps > 1', 120000);
  const frames = (n = 3) => A.ev(`(async () => { for (let i = 0; i < ${n}; i++) await new Promise(r => requestAnimationFrame(r)); return 1; })()`);
  const shot = async (name, text) => { await frames(3); await A.shot(path.join(DIR, name + '.png')); bilder.push([name, text]); console.log('Bild', name); };
  const kamera = (p, q) => A.ev(`(() => { const z = __z3d; z.kameraFrei = true; z.szene.kamera.position.set(${p}); z.szene.kamera.lookAt(${q}); })()`);
  const stelle = (x, z, blick = Math.PI) => { la.x = x; la.z = z; la.blick = blick; la.queue.length = 0; };
  // 1. Pflanzen
  const d = JSON.parse(fs.readFileSync(new URL('../zombi3d/client/welt/pflanzen.json', import.meta.url)));
  await A.ev('__z3d.tagNacht.festsetzen(14)');
  // Nahaufnahme ohne Anzeigen: je eine Pflanze der vier geänderten Arten nebeneinander wäre selten – deshalb ein Bild je Art
  const css = an => A.ev(`(() => { let s = document.getElementById('p11') ?? document.head.appendChild(Object.assign(document.createElement('style'), { id: 'p11' })); s.textContent = ${an ? "''" : "'body > *:not(canvas) { visibility: hidden !important }'"}; })()`);
  await css(false);
  for (const [art, name] of [[5, 'flower3'], [6, 'flower4'], [2, 'plant1'], [9, 'stein']]) {
    // möglichst allein stehend (kein anderes Gewächs davor)
    const e = d.p.find(p => p[2] === art && !welt.kollision.blockiert(p[0], p[1] + 2, 0.8) && welt.kollision.sichtfrei(p[0], p[1] + 3, p[0], p[1]) && !d.p.some(q => q !== p && Math.hypot(q[0] - p[0], q[1] - p[1] - 1.2) < (q[2] < 5 ? 3.5 : 1.8))); if (!e) continue;
    const [x, z] = e, y = welt.gelaende.terrainAn(x, z); stelle(x + 3, z + 3); await sleep(700); await kamera([x + 0.3, y + 1.4, z + 2.1], [x, y + 0.2, z]); await sleep(900); await shot('1_' + name, 'Pflanze am Boden: ' + d.arten[art] + ' (Skala ' + e[3] + ')');
  }
  await css(true);
  // 2. Ego-Sicht
  await A.ev('__z3d.kameraFrei = false'); stelle(offen.x, offen.z);
  await A.ev("if (__z3d.einst.kamera !== 'ego') __z3d.kameraUmschalten(); __z3d.steuerung.yaw = 0; __z3d.steuerung.pitch = 0.05"); await sleep(2500);
  la.inv.hinzu('pistole', 1);
  await A.ev("__z3d.ego.setzenAlt ??= __z3d.ego.setzen.bind(__z3d.ego); __z3d.ego.setzen = () => __z3d.ego.setzenAlt('gewehr', 0)"); await sleep(1200);
  for (const [name, h, lampe, text] of [['2a_ego_tag', 13, false, 'Ego-Sicht 13:00'], ['2b_ego_nacht', 1, false, 'Ego-Sicht 01:00 ohne Lampe'], ['2c_ego_nacht_lampe', 1, true, 'Ego-Sicht 01:00 mit Taschenlampe']]) {
    await A.ev(`__z3d.tagNacht.festsetzen(${h})`); la.lampe = lampe; await sleep(1500); await shot(name, text);
  }
  await A.ev('(() => { const e = __z3d.ego, alt = e.aktualisieren.bind(e); e.altAkt = alt; e.feuer(0.18); e.aktualisieren = (dt, z) => { e.blitzT = 0.04 + dt; alt(dt, z); }; })()'); la.lampe = false; await sleep(1200); await shot('2d_ego_nacht_feuer', 'Ego-Sicht 01:00 beim Mündungsfeuer');
  await A.ev('__z3d.ego.aktualisieren = __z3d.ego.altAkt; __z3d.ego.blitzT = 0.01; __z3d.ego.setzen = __z3d.ego.setzenAlt'); await sleep(500);
  // 3.–5. Leopard schießt auf ein Auto
  await A.ev("__z3d.tagNacht.festsetzen(15); if (__z3d.einst.kamera === 'ego') __z3d.kameraUmschalten()");
  const leo = r.fahr.liste.find(f => f.art === 'leopard'), autos = ['opel', 'limousine'].map(a => r.fahr.liste.find(f => f.art === a));
  const setze = (f, x, z, w) => { f.x = x; f.z = z; f.w = w; f.turm = w; f.v = 0; welt.kollision.hind.versetze(f.k, x, z, w); r.fahr.aktivieren(f); };
  const o = offen, gy = welt.gelaende.terrainAn(o.x, o.z);
  setze(leo, o.x, o.z - 11, 0); setze(autos[0], o.x - 0.5, o.z + 7, 1.2);
  stelle(o.x + 3.2, o.z - 12); await sleep(1500); r.fahr.einsteigen(id, leo.k);
  await A.warteBis('__z3d.fahrK.drin', 10000); await sleep(800);
  const info = () => A.ev('(() => { const i = __z3d.szene.renderer.info; return { programme: i.programs.length, aufrufe: i.render.calls }; })()');
  const merken = () => A.ev('window.__prog = new Set(__z3d.szene.renderer.info.programs.map(p => p.cacheKey))');
  const neue = () => A.ev('__z3d.szene.renderer.info.programs.filter(p => !window.__prog.has(p.cacheKey)).map(p => p.name + " | " + p.cacheKey.slice(0, 60))');
  const zielen = async (x, y, z) => { await A.ev(`__z3d.fahrK.festesZiel = [${x}, ${y}, ${z}]`); const t = zielWinkel(leo, gy, [x, y, z]); for (let i = 0; i < 80 && Math.abs(Math.atan2(Math.sin(leo.turm - t.turm), Math.cos(leo.turm - t.turm))) > 0.02; i++) await sleep(150); await sleep(700); };
  await zielen(autos[0].x, gy + 0.7, autos[0].z);
  await kamera([o.x + 15, gy + 5, o.z - 6], [o.x, gy + 1.8, o.z]); await sleep(500);
  console.log('vor dem Schuss', JSON.stringify(await info())); await merken();
  await A.ev('__z3d.steuerung.feuer = true'); await A.warteBis('__z3d.fahrK.zaehler.schuss >= 1', 10000); await A.ev('__z3d.steuerung.feuer = false');
  await sleep(450); await shot('3a_kanonenrauch_frueh', 'Kanonenschuss, kurz danach: Rauch an der Mündung, Auto explodiert');
  await sleep(2200); await shot('3b_kanonenrauch', 'Rund 3 s nach dem Schuss: die Wolke steht und verweht');
  await kamera([autos[0].x + 7, gy + 3, autos[0].z - 5], [autos[0].x, gy + 1.2, autos[0].z]); await sleep(3500); await shot('4_brennendes_auto', 'Brennendes Wrack (einige Sekunden nach dem Treffer)');
  console.log('neue Programme', JSON.stringify(await neue()));
  console.log('nach dem Schuss', JSON.stringify(await info()), 'Teilchen', await A.ev('__z3d.fahrK.rauch.pool.aktiv()'), 'Brände', await A.ev('__z3d.fahrK.rauch.braende.liste.size'));
  await A.ev('__z3d.tagNacht.festsetzen(23)'); await sleep(1800); await shot('4b_brand_nachts', 'Dasselbe nachts: Flackerlicht');
  await A.ev(`__z3d.tagNacht.festsetzen(15); __z3d.fahrK.rauch.braende.stopp(${autos[0].k}); __z3d.fahrK.rauch.pool.p.forEach(q => q.an = false)`); await sleep(1000);
  await kamera([autos[0].x + 4.5, gy + 2.2, autos[0].z - 3.5], [autos[0].x, gy + 0.5, autos[0].z]); await shot('5a_wrack_1', 'Fertiges Wrack (Rauch ausgeblendet)');
  setze(autos[1], o.x + 6, o.z + 7, -0.4); r.fahr.plattmachen(autos[1], 2); await sleep(1500); await A.ev(`__z3d.fahrK.rauch.braende.stopp(${autos[1].k}); __z3d.fahrK.rauch.pool.p.forEach(q => q.an = false); __z3d.fahrK.nachExplosion.length = 0`); await sleep(1500);
  await kamera([o.x + 3, gy + 3.5, o.z - 1], [o.x + 2.5, gy + 0.4, o.z + 7]); await shot('5b_beide_wracks', 'Beide Wrack-Modelle nebeneinander');
  console.log('Fehler im Browser:', A.fehler.length ? A.fehler.slice(0, 6) : 'keine');
  await A.schliessen();
  fs.writeFileSync(path.join(DIR, 'index.html'), `<!doctype html><meta charset="utf-8"><meta name="viewport" content="width=device-width"><title>Zombi3D E11 Prüfbilder</title><style>body{font:16px sans-serif;margin:16px;background:#111;color:#eee}img{max-width:100%;display:block;margin:6px 0 24px}</style><h1>Zombi3D E11 – Prüfbilder</h1>${bilder.map(([n, t]) => `<p>${t}</p><img src="${n}.png" alt="${t}">`).join('')}`);
} finally { chrome.beenden(); await server.gracefullyShutdown(false).catch(() => {}); }
process.exit(0);

// Sichtprüfung E6 (zerstörbare Welt): Fahrtrichtungs-Pfeil, Wandloch durch die Leopard-Kanone (vorher/nachher, von außen und innen), fallender Baum, Nachzügler.
// Aufruf: node tools/pruefen_e6.mjs   (Server im selben Prozess auf PORT, Vorgabe 2671; eigener Chrome auf CDP, Vorgabe 9671; Bilder nach BILDER oder bilder_e6/)
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { chromeStarten, tabOeffnen } from './cdp.mjs';
import { starte } from '../zombi3d/server/index.mjs';
import { SpielRaum } from '../zombi3d/server/raum.mjs';
import { fahrzeugFrei } from '../zombi3d/gemeinsam/fahren.mjs';
import { muendung, schussBahn } from '../zombi3d/gemeinsam/kanone.mjs';
import { lochPlanen } from '../zombi3d/gemeinsam/wandloch.mjs';

const hier = path.dirname(fileURLToPath(import.meta.url));
const DIR = process.env.BILDER || path.join(hier, '..', 'bilder_e6'); fs.mkdirSync(DIR, { recursive: true });
const PORT = Number(process.env.PORT || 2671), CDP = Number(process.env.CDP || 9671), sleep = ms => new Promise(r => setTimeout(r, ms));
const server = await starte({ port: PORT, leise: true, optionen: { zombies_grund: 0, zombies_je_spieler: 0, horde_je_spieler: 0, kanone_pause: 1 } });
const chrome = await chromeStarten({ port: CDP });
const m = {};
try {
  const url = n => `http://127.0.0.1:${PORT}/?auto&name=${n}&sprache=aus`, bereit = 'window.__z3d?.wk && !!__z3d.netz.id && !!__z3d.fahrK && !!__z3d.zerst';
  const A = await tabOeffnen(chrome.port, url('Kanonier'));
  if (!await A.warteBis(bereit, 240000)) throw new Error('Spiel startet nicht: ' + JSON.stringify(A.fehler.slice(0, 5)));
  const id = await A.ev('__z3d.netz.id'), r = [...SpielRaum.alle].find(q => q.lauf.has(id)), l = r.lauf.get(id), welt = r.welt, { innen, kollision: kol, gelaende: gel } = welt;
  r.zombies.nachschubAn = false; r.zombies.liste.clear(); l.schutzT = 99999;
  await A.ev("__z3d.szene.qualitaetSetzen('mittel')"); await A.warteBis('__z3d.fps > 1', 120000);
  const frames = (t, n = 3) => t.ev(`(async () => { for (let i = 0; i < ${n}; i++) await new Promise(r => requestAnimationFrame(r)); return 1; })()`);
  const shot = async (t, n) => { await frames(t); await t.shot(path.join(DIR, n + '.png')); };
  const frei = async (t, von, zu, fov = 55) => { await t.ev(`(() => { const z = __z3d, c = z.szene.kamera; z.fahrK.festesZiel = z.fahrK.zielP.toArray(); z.kameraFrei = true; c.fov = ${fov}; c.updateProjectionMatrix(); c.position.set(${von.join(',')}); c.lookAt(${zu.join(',')}); })()`); await sleep(500); };
  const normal = t => t.ev('(() => { const z = __z3d; z.kameraFrei = false; z.fahrK.festesZiel = null; z.szene.kamera.fov = 60; z.szene.kamera.updateProjectionMatrix(); })()');
  const programme = t => t.ev('__z3d.szene.renderer.info.programs.length');
  const leo = r.fahr.liste.find(f => f.art === 'leopard');
  const setze = (f, x, z, w) => { f.x = x; f.z = z; f.w = w; f.turm = w; f.rohr = 0; f.v = 0; f.kuehl = 0; kol.hind.versetze(f.k, x, z, w); r.fahr.aktivieren(f); };
  const einsteigen = async (t, f) => { const p = r.fahr.platzNeben(f); l.x = p.x; l.z = p.z; l.queue.length = 0; await sleep(700); await t.ev(`__z3d.fahrNetz.einsteigen(${f.k})`); for (let i = 0; i < 40 && l.fz !== f.k; i++) await sleep(100); if (l.fz !== f.k) throw new Error('nicht eingestiegen'); };
  const taste = (t, code, art = 'keydown') => t.ev(`dispatchEvent(new KeyboardEvent('${art}', { code: '${code}', bubbles: true }))`);

  // ---- Wand suchen, die der Leopard aus 15 m gerade trifft (wie tests/zerstoerung.test.mjs)
  let W = null; const AB = 15;
  for (const h of innen.haeuser) {
    if (W || h.plan.halle || h.plan.lager || !h.haustuer || !h.plan.og) continue;
    for (const [wi, w] of h.plan.waende.entries()) {
      if (!w.aus || (w.oe ?? []).some(o => o[4] === 'tuer') || !(w.oe ?? []).some(o => o[4] === 'fenster')) continue;
      const dx = w.b[0] - w.a[0], dz = w.b[1] - w.a[1], L = Math.hypot(dx, dz); if (L < 7) continue;
      const ux = dx / L, uz = dz / L, mx = (w.a[0] + w.b[0]) / 2, mz = (w.a[1] + w.b[1]) / 2;
      for (const s of [1, -1]) {
        const nx = -uz * s, nz = ux * s, px = mx + nx * AB, pz = mz + nz * AB, wk = Math.atan2(-nx, -nz);
        if (innen.hausAn(mx + nx * 0.6, mz + nz * 0.6) >= 0 || Math.abs(px) > 225 || Math.abs(pz) > 225 || kol.strahl(px, pz, mx + nx * 0.3, mz + nz * 0.3) < 1 || kol.baumStrahl(px, pz, mx, mz) < 1 || kol.blockiert(px, pz, 5) || !fahrzeugFrei(kol, 'leopard', leo.k, px, pz, wk)) continue;
        const mu = muendung({ art: 'leopard', x: px, z: pz, w: wk, turm: wk, rohr: 0 }, gel.terrainAn(px, pz)), b = schussBahn({ m: mu.m, d: mu.d, reichweite: 400, kollision: kol, gelaende: gel, k: leo.k });
        if (b.art === 'haus' && b.punkt[1] < h.plan.yf + 2.3 && b.punkt[1] > h.plan.yf + 0.6 && Math.abs(gel.terrainAn(px, pz) - h.plan.yf) < 1 && lochPlanen(innen, b.punkt[0], b.punkt[2])?.wi === wi) { W = { h, hk: h.k, wi, mx, mz, nx, nz, ux, uz, px, pz, w: wk, yf: h.plan.yf }; break; }
      }
      if (W) break;
    }
  }
  if (!W) throw new Error('keine Wand gefunden');
  m.haus = W.h.plan.id;
  setze(leo, W.px, W.pz, W.w); await einsteigen(A, leo);
  await A.warteBis('!!__z3d.fahrK.eig', 10000); await sleep(1500);
  const seitlich = [0, 2, -2, 4, -4, 6, -6].find(q => { const cx = W.mx + W.nx * 8 + W.ux * q, cz = W.mz + W.nz * 8 + W.uz * q; return !kol.blockiert(cx, cz, 2) && [-2, 0, 2].every(e => kol.strahl(cx, cz, W.mx + W.ux * e + W.nx * 0.3, W.mz + W.uz * e + W.nz * 0.3) === 1); }) ?? 0;
  const aussen = [W.mx + W.nx * 8 + W.ux * seitlich, W.yf + 2.2, W.mz + W.nz * 8 + W.uz * seitlich], wand = [W.mx, W.yf + 1.2, W.mz];

  // ---- 1. Fahrtrichtungs-Pfeil: stehend, vorwärts, rückwärts (Spielkamera), Turm quer
  let frP = null; for (let i = -150; i <= 150 && !frP; i += 5) for (let j = -150; j <= 150; j += 5) if (!kol.blockiert(i, j, 15) && !kol.blockiert(i, j + 8, 15)) { frP = { x: i, z: j }; break; }
  if (frP) { setze(leo, frP.x, frP.z - 8, 0); await sleep(1200); } m.freierPlatz = frP;
  await A.ev('(() => { const s = __z3d.steuerung; s.pitch = 0.32; s.abstand = 9; })()');
  await sleep(600); await shot(A, '1a_pfeil_steht');
  await taste(A, 'KeyS'); await sleep(1300); await shot(A, '1b_pfeil_rueckwaerts'); m.pfeilRueck = await A.ev(`document.getElementById('fahr-richtung').className + ' ' + document.getElementById('fahr-richtung').dataset.w`);
  await taste(A, 'KeyS', 'keyup'); await taste(A, 'KeyW'); await sleep(1900);
  await A.ev('__z3d.steuerung.yaw += 1.2; __z3d.steuerung.drehT = performance.now()'); await sleep(700); await shot(A, '1c_pfeil_vorwaerts_turm_quer'); m.pfeilVor = await A.ev(`document.getElementById('fahr-richtung').className + ' ' + document.getElementById('fahr-richtung').dataset.w`);
  await taste(A, 'KeyW', 'keyup'); await sleep(1500);
  await A.rufe('Emulation.setDeviceMetricsOverride', { width: 1180, height: 820, deviceScaleFactor: 1, mobile: true }); await A.touchAn(); await A.ev("document.body.classList.add('touch')"); await sleep(800); await shot(A, '1d_pfeil_tablet');
  await A.ev("document.body.classList.remove('touch')"); await A.rufe('Emulation.setTouchEmulationEnabled', { enabled: false }); await A.rufe('Emulation.setDeviceMetricsOverride', { width: 1280, height: 720, deviceScaleFactor: 1, mobile: false });
  setze(leo, W.px, W.pz, W.w); await sleep(1200);

  // ---- 2. Wandloch: vorher, Schuss, nachher (außen, nah, innen, oben)
  await frei(A, aussen, wand); await sleep(1200); await shot(A, '2a_wand_vorher');
  leo.turm = W.w; leo.rohr = -0.16; leo.turmZiel = null; m.bodenschuss = r.fahr.feuern(id)?.bahn.art; await sleep(2500); leo.kuehl = 0;   // erster Schuss in den Boden: Effekte der Kanone sind dann übersetzt
  m.programmeVorher = await programme(A); m.geoVorher = await A.ev('__z3d.szene.renderer.info.memory.geometries');
  leo.turm = W.w; leo.rohr = 0; leo.turmZiel = null; const t0 = performance.now(); const erg = r.fahr.feuern(id); m.schuss = erg?.bahn.art;
  await A.warteBis('__z3d.zerst.zaehler.loecher >= 1', 8000); m.lochNachMs = Math.round(performance.now() - t0);
  await sleep(350); await shot(A, '2b_wand_staub');
  await sleep(3500); await shot(A, '2c_wand_nachher');
  m.programmeNachher = await programme(A); m.loecher = r.zerst.loecher.map(q => ({ hk: q.hk, wi: q.wi, b: q.b, moebel: q.moebel.length }));
  const L = r.zerst.loecher[0];
  await frei(A, [L.x + L.nx * 4.5 - L.ux * 1.5, W.yf + 1.6, L.z + L.nz * 4.5 - L.uz * 1.5], [L.x, W.yf + 1.1, L.z], 60); await sleep(600); await shot(A, '2d_loch_nah');
  await frei(A, [L.x + L.nx * 2.2 + L.ux * 2.6, W.yf + 1.2, L.z + L.nz * 2.2 + L.uz * 2.6], [L.x + L.ux * 0.6, W.yf + 1.0, L.z + L.uz * 0.6], 60); await sleep(400); await shot(A, '2e_loch_rand');
  await frei(A, [L.x + L.nx * 6, W.yf + 14, L.z + L.nz * 6], [L.x, W.yf, L.z], 55); await sleep(400); await shot(A, '2f_loch_oben');
  // zu Fuß durch das Loch (Server setzt den Spieler davor, Client läuft mit W hinein)
  await normal(A); await A.ev('__z3d.fahrNetz.aussteigen()'); for (let i = 0; i < 30 && l.fz != null; i++) await sleep(100);
  l.x = L.x + L.nx * 3; l.z = L.z + L.nz * 3; l.queue.length = 0; await sleep(900);
  await A.ev(`(() => { const s = __z3d.steuerung; s.yaw = Math.atan2(${L.nx}, ${L.nz}); s.pitch = 0.15; s.abstand = 4; })()`); await sleep(500); await shot(A, '2g_vor_dem_loch');
  await taste(A, 'KeyW'); await sleep(2600); await taste(A, 'KeyW', 'keyup'); await sleep(500);
  m.durchgegangen = { haus: innen.hausAn(l.x, l.z) === W.hk, abstand: +((l.x - L.x) * -L.nx + (l.z - L.z) * -L.nz).toFixed(2) };
  await shot(A, '2h_im_haus');
  await A.ev('__z3d.steuerung.yaw += Math.PI'); await sleep(900); await shot(A, '2i_blick_hinaus');
  m.geoNachher = await A.ev('__z3d.szene.renderer.info.memory.geometries');

  // ---- 3. Baum: vorher, im Fallen, liegend; Panzer walzt einen zweiten
  const ks = kol.baeume.map((b, k) => k).filter(k => { const b = kol.baeume[k]; return Math.abs(b[0]) < 200 && Math.abs(b[1]) < 200 && b[2] > 9 && !kol.blockiert(b[0], b[1] - 14, 5, 0, { baeumeFrei: true }) && kol.strahl(b[0], b[1] - 14, b[0], b[1]) === 1 && kol.baeumeBei(b[0], b[1], 3).length === 1 && kol.baumStrahl(b[0], b[1] - 14, b[0], b[1] - 0.5) === 1; });
  const kb = ks[0], bb = kol.baeume[kb], yb = gel.terrainAn(bb[0], bb[1]); m.baum = { k: kb, h: bb[2] };
  setze(leo, bb[0], bb[1] - 14, 0); await einsteigen(A, leo); await sleep(1500);
  const seite = [bb[0] + 16, yb + 5, bb[1] - 2], bz = [bb[0], yb + 3.5, bb[1] + 2];
  await frei(A, seite, bz); await sleep(1500); await shot(A, '3a_baum_vorher');
  leo.turm = 0; leo.rohr = 0.02; leo.turmZiel = null; leo.kuehl = 0; const e2 = r.fahr.feuern(id); m.baumSchuss = e2?.bahn.art;
  await A.warteBis('__z3d.zerst.zaehler.baeume >= 1', 8000); await sleep(650); await shot(A, '3b_baum_faellt');
  await sleep(2600); await shot(A, '3c_baum_liegt'); m.baumFrei = !kol.baumTrifft(bb[0], bb[1], 0.1);
  await normal(A);
  const kc = ks.find(k => k !== kb && Math.hypot(kol.baeume[k][0] - bb[0], kol.baeume[k][1] - bb[1]) > 25 && !kol.baumWeg[k]), bc = kol.baeume[kc];
  setze(leo, bc[0], bc[1] - 14, 0); await sleep(1500);
  await A.ev('(() => { const s = __z3d.steuerung; s.yaw = Math.PI; s.pitch = 0.3; s.abstand = 11; s.drehT = performance.now() + 60000; })()');
  await taste(A, 'KeyW'); await sleep(3200); await shot(A, '3d_panzer_walzt_baum'); await sleep(2500); await taste(A, 'KeyW', 'keyup'); m.gewalzt = kol.baumWeg[kc] === 1; m.panzerDurch = +(leo.z - bc[1]).toFixed(1);
  await sleep(1200); await frei(A, [bc[0] + 14, gel.terrainAn(bc[0], bc[1]) + 5, bc[1] - 4], [bc[0], gel.terrainAn(bc[0], bc[1]) + 1, bc[1] + 3]); await sleep(600); await shot(A, '3e_baum_gewalzt'); await normal(A);

  // ---- 4. Nachzügler sieht denselben Stand (Loch und liegende Bäume)
  const B = await tabOeffnen(chrome.port, url('Spaeter'));
  if (!await B.warteBis(bereit, 240000)) throw new Error('zweiter Client startet nicht');
  await B.rufe('Page.bringToFront'); await B.ev("__z3d.szene.qualitaetSetzen('mittel')");
  const idB = await B.ev('__z3d.netz.id'), lb = r.lauf.get(idB); lb.schutzT = 99999; lb.x = L.x + L.nx * 7; lb.z = L.z + L.nz * 7; lb.queue.length = 0;
  await B.warteBis(`Math.hypot(__z3d.netz.vor.x - ${lb.x}, __z3d.netz.vor.z - ${lb.z}) < 1`, 15000); await sleep(2500);
  m.nachzuegler = await B.ev('__z3d.zerst.zaehler');
  await B.ev(`(() => { const s = __z3d.steuerung; s.yaw = Math.atan2(${L.nx}, ${L.nz}); s.pitch = 0.12; s.abstand = 4; })()`); await sleep(1200); await shot(B, '4a_nachzuegler_loch');
  await B.ev(`(() => { const z = __z3d, c = z.szene.kamera; z.kameraFrei = true; c.position.set(${seite.join(',')}); c.lookAt(${bz.join(',')}); })()`); lb.x = bb[0] + 8; lb.z = bb[1] - 6; await sleep(3000); await shot(B, '4b_nachzuegler_baum');
  m.fehlerA = A.fehler.slice(0, 6); m.fehlerB = B.fehler.slice(0, 6); m.fps = await A.ev('__z3d.fps');
  console.log(JSON.stringify(m, null, 1));
} catch (e) { console.log('FEHLER', e.stack, JSON.stringify(m)); } finally { chrome.beenden(); await server.gracefullyShutdown(false).catch(() => {}); setTimeout(() => process.exit(0), 500); }

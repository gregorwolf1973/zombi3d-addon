// M4b-Prüfung im echten Browser (Szene m4b von pruefen_browser.mjs, auch allein: `node tools/pruefen_m4b.mjs`, Server Port 2599, eigene Chrome-Prozesse).
// Bilder nach bilder_m4b/ (gitignored): a) Treppe im Erdgeschoss, b) Obergeschoss von innen (Dach ausgeblendet), c) Zombie auf der Treppe, d) Haus von oben im OG.
// Dazu: Ebene und Höhe folgen der Treppe (Server + Client), Bildzeit/Dreiecke/Aufrufe draußen, im EG, im OG.
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const hier = path.dirname(fileURLToPath(import.meta.url));
export const BILDER = path.join(hier, '..', 'bilder_m4b');
const sleep = ms => new Promise(r => setTimeout(r, ms));

export async function m4b({ A, B, r, la, lb, idA, idB, gr }) {
  fs.mkdirSync(BILDER, { recursive: true });
  const m = {}, inn = r.welt.innen, k = r.welt.kollision;
  for (const t of [A, B]) { await t.ev("__z3d.szene.qualitaetSetzen('mittel')"); await gr(t, 1280, 720); }
  r.zombies.nachschubAn = false; r.zombies.liste.clear(); la.schutzT = lb.schutzT = 999; la.lp = lb.lp = 100;
  const setze = (l, x, z, eb = 0) => { l.x = x; l.z = z; l.ebene = eb; l.queue.length = 0; };
  const frames = (t, n = 2) => t.ev(`(async () => { for (let i = 0; i < ${n}; i++) await new Promise(r => requestAnimationFrame(r)); return 1; })()`);
  const blickZu = (t, vx, vz, zx, zz, pitch = 0.18, abstand = 5) => t.ev(`(() => { const s = __z3d.steuerung; s.yaw = Math.atan2(${-(zx - vx)}, ${-(zz - vz)}); s.pitch = ${pitch}; s.abstand = ${abstand}; })()`);
  const start = r.welt.start[0], imPoly = (pg, x, z) => { let d = false; for (let i = 0, j = pg.length - 1; i < pg.length; j = i++) if ((pg[i][1] > z) !== (pg[j][1] > z) && x < (pg[j][0] - pg[i][0]) * (z - pg[i][1]) / (pg[j][1] - pg[i][1]) + pg[i][0]) d = !d; return d; };
  const kand = inn.haeuser.map((h, i) => ({ h, i, d: Math.hypot(h.plan.eingang[0] - start.x, h.plan.eingang[1] - start.z) })).filter(({ h }) => h.treppe && h.plan.og && h.plan.og.raeume.length >= 3 && h.plan.og.raeume.some(q => q.typ === 'bad') && h.plan.og.raeume.some(q => q.typ === 'schlafzimmer')
    && h.plan.raeume.reduce((a, q) => a + q.flaeche, 0) > 70 && h.plan.raeume.reduce((a, q) => a + q.flaeche, 0) < 140 && h.haustuer && !k.blockiert(h.haustuer.x + h.haustuer.nx * 3, h.haustuer.z + h.haustuer.nz * 3, 0.6)).sort((a, b) => a.d - b.d);
  const { h: haus, i: hk } = kand[0], plan = haus.plan, og = plan.og, T = haus.treppe, yf = plan.yf;
  m.haus = { id: plan.id, etagen: plan.etagen, ogRaeume: og.raeume.map(q => q.typ + ':' + q.flaeche), ogMoebel: og.moebel.length, ogBehaelter: og.behaelter.map(b => b.art) };
  const frei = (rr, eb) => { for (let d = 0; d < 6; d += 0.25) for (let w = 0; w < 16; w++) { const x = rr.x + Math.sin(w * 0.39) * d, z = rr.z + Math.cos(w * 0.39) * d; if (inn.hausAn(x, z) === hk && !k.blockiert(x, z, 0.6, eb) && rr.polys.some(pg => imPoly(pg, x, z))) return { x, z }; } return { x: rr.x, z: rr.z }; };
  inn.setzeTuer(haus.haustuer.id, 1); r.tueren.t = 0;

  // a) Treppe im EG: Anna steht am unteren Ende, Blick die Treppe hinauf
  setze(la, T.unten[0], T.unten[1], 0); setze(lb, T.unten[0] + 30, T.unten[1] + 30, 0);
  await A.warteBis(`__z3d.innenH.drin === ${hk}`, 20000); await sleep(2500);
  await A.ev(`(() => { const s = __z3d.steuerung; s.yaw = Math.atan2(${-T.ux}, ${-T.uz}) + 0.35; s.pitch = 0.5; s.abstand = 3.5; })()`); await sleep(1500); await frames(A, 4);
  await A.shot(path.join(BILDER, 'a_treppe_erdgeschoss.png'));
  m.ebeneUnten = await A.ev('__z3d.netz.vor.ebene'); m.yUnten = +(await A.ev('__z3d.gelaende.hoeheAn(__z3d.netz.vor.x, __z3d.netz.vor.z, __z3d.netz.vor.ebene)') - yf).toFixed(2);
  // auf der Treppe (p = 0,5, Ebene 0): Höhe in der Mitte
  setze(la, T.x, T.z, 0); await sleep(1500); await frames(A, 2);
  m.yMitte = +(await A.ev('__z3d.gelaende.hoeheAn(__z3d.netz.vor.x, __z3d.netz.vor.z, __z3d.netz.vor.ebene)') - yf).toFixed(2);

  // b) Obergeschoss von innen: Anna per Server im Schlafzimmer (Ebene 1), Client übernimmt die Ebene
  const sz = frei(og.raeume.find(q => q.typ === 'schlafzimmer'), 1); setze(la, sz.x, sz.z, 1);
  m.ebeneClient = await A.warteBis('__z3d.netz.vor.ebene === 1', 15000); await sleep(2500);
  m.yOben = +(await A.ev('__z3d.gelaende.hoeheAn(__z3d.netz.vor.x, __z3d.netz.vor.z, __z3d.netz.vor.ebene)') - yf).toFixed(2);
  m.drinOben = await A.ev('JSON.stringify(__z3d.innenH.statistik())');
  const bq = og.raeume.find(q => q.typ === 'bad'); await blickZu(A, sz.x, sz.z, bq.x, bq.z, 0.65, 3.8); await sleep(1800); await frames(A, 4);
  await A.shot(path.join(BILDER, 'b_obergeschoss_schlafzimmer.png'));
  const bad = frei(bq, 1); setze(la, bad.x, bad.z, 1); await sleep(1500); await blickZu(A, bad.x, bad.z, bq.x + 1, bq.z, 0.7, 3.4); await sleep(1500); await frames(A, 3);
  await A.shot(path.join(BILDER, 'b2_obergeschoss_bad.png'));
  // Möbelbehälter im OG: nur im OG durchsuchbar
  const ob = og.behaelter[0], bx = r.behaelter.liste.get(ob.id); setze(la, ob.x + Math.sin(ob.b) * 1.2, ob.z + Math.cos(ob.b) * 1.2, 1); await sleep(1500);
  m.ogHinweis = await A.ev("document.getElementById('kistenhinweis').textContent");
  await A.ev(`__z3d.netz.senden2('oeffne', '${ob.id}')`); m.ogFund = await A.warteBis(`__z3d.ui.fundDaten?.id === '${ob.id}'`, 8000); m.ogArt = bx.art; await A.ev('__z3d.ui.fundSchliessen()');

  // c) Zombie auf der Treppe: Zombie im EG jagt Anna im OG, Bild, wenn er auf der Treppe steht
  const ziel = frei(og.raeume.find(q => q.typ === 'schlafzimmer'), 1); setze(la, ziel.x, ziel.z, 1);
  const z = r.zombies.spawn(T.unten[0], T.unten[1], 1, 0); z.ziel = idA; z.reakT = 0;
  await A.ev(`(() => { const s = __z3d.steuerung; s.yaw = Math.atan2(${-T.ux}, ${-T.uz}); s.pitch = 0.6; s.abstand = 3.8; })()`);
  let aufTreppe = false, oben = false; const t0 = Date.now();
  for (let i = 0; i < 300 && !oben; i++) {
    await sleep(100); const p = inn.fortschritt(T, z.x, z.z);
    if (p !== null && p > 0.25 && p < 0.65 && !aufTreppe) { aufTreppe = true; m.zombieHoehe = +(r.welt.gelaende.hoeheAn(z.x, z.z, z.ebene) - yf).toFixed(2); }
    if (z.ebene === 1) oben = true;
  }
  m.zombieAufTreppe = aufTreppe; m.zombieOben = oben; m.zombieZeit = (Date.now() - t0) / 1000;
  // Bild: Kamera von Anna mit Blick zur Treppenöffnung; Zombie neu auf die Treppe setzen und festhalten
  z.x = T.x - T.ux * 0.4; z.z = T.z - T.uz * 0.4; z.ebene = 0; z.ziel = null; z.steht = true; z.wechsel = 1e9; z.reakT = 1e9;
  const halte = setInterval(() => { z.x = T.x - T.ux * 0.4; z.z = T.z - T.uz * 0.4; z.ebene = 0; z.ziel = null; z.reakT = 1e9; z.taumelT = 0; }, 20);
  setze(la, T.x - T.ux * 3.2, T.z - T.uz * 3.2, 0); await sleep(1500);
  await A.ev(`(() => { const s = __z3d.steuerung; s.yaw = Math.atan2(${T.ux}, ${T.uz}) + 3.14159 - 0.5; s.pitch = 0.45; s.abstand = 3.4; })()`); await sleep(2500); await frames(A, 4);
  await A.shot(path.join(BILDER, 'c_zombie_auf_der_treppe.png')); clearInterval(halte); r.zombies.liste.clear();

  // d) Haus von oben, Anna im OG (Dach ausgeblendet, EG darunter sichtbar)
  const cx = (plan.bbox[0] + plan.bbox[2]) / 2, cz = (plan.bbox[1] + plan.bbox[3]) / 2, hh = Math.max(plan.bbox[2] - plan.bbox[0], plan.bbox[3] - plan.bbox[1]);
  const wz = frei(og.raeume[0], 1); setze(la, wz.x, wz.z, 1); await sleep(1500);
  await A.ev(`(() => { const z = __z3d; z.kameraFrei = true; const c = z.szene.kamera; c.position.set(${cx + 0.01}, ${yf + hh * 0.95 + 8}, ${cz + 0.01}); c.lookAt(${cx}, ${yf + 2.8}, ${cz}); c.fov = 55; c.updateProjectionMatrix(); })()`);
  await sleep(2000); await frames(A, 4); await A.shot(path.join(BILDER, 'd_haus_von_oben_im_og.png'));
  await A.ev('(() => { const z = __z3d; z.kameraFrei = false; z.szene.kamera.fov = 60; z.szene.kamera.updateProjectionMatrix(); })()');

  // Leistung
  await A.ev("__z3d.szene.qualitaetSetzen('niedrig')"); await gr(A, 400, 225); await gr(B, 64, 36);
  const messen = () => A.ev(`(async () => { const i = __z3d.szene.renderer.info; const t0 = performance.now(); let f = 0; await new Promise(ok => { const h = () => { if (performance.now() - t0 > 5000) ok(); else { f++; requestAnimationFrame(h); } }; requestAnimationFrame(h); });
    return { bildMs: Math.round((performance.now() - t0) / f), dreiecke: i.render.triangles, aufrufe: i.render.calls, innen: __z3d.innenH.statistik() }; })()`);
  const fern = r.welt.start[0]; setze(la, fern.x, fern.z, 0); await sleep(3000); await blickZu(A, fern.x, fern.z, fern.x, fern.z - 10, 0.3, 6); m.leistungDraussen = await messen();
  setze(la, T.unten[0], T.unten[1], 0); await sleep(3500); await blickZu(A, T.unten[0], T.unten[1], T.x, T.z, 0.6, 3.5); await sleep(1500); m.leistungImEG = await messen();
  setze(la, wz.x, wz.z, 1); await sleep(3500); await blickZu(A, wz.x, wz.z, cx, cz, 0.6, 3.5); await sleep(1500); m.leistungImOG = await messen();
  m.fehlerKonsole = A.fehler.length + B.fehler.length;
  return m;
}

if (process.argv[1] && fileURLToPath(import.meta.url) === path.resolve(process.argv[1])) {
  const { chromeStarten, tabOeffnen } = await import('./cdp.mjs');
  const { starte } = await import('../zombi3d/server/index.mjs');
  const { SpielRaum } = await import('../zombi3d/server/raum.mjs');
  const PORT = Number(process.env.PRUEF_PORT) || 2599, CDP = Number(process.env.PRUEF_CDP) || 9570;
  const server = await starte({ port: PORT, leise: true, optionen: { zombies_grund: 0, zombies_je_spieler: 0, horde_je_spieler: 0 } });
  const chrome = await chromeStarten({ port: CDP }), chrome2 = await chromeStarten({ port: CDP + 10 });
  let ergebnis = {};
  try {
    const url = n => `http://127.0.0.1:${PORT}/index.html?auto=1&name=${n}`;
    const A = await tabOeffnen(chrome.port, url('Anna')), B = await tabOeffnen(chrome2.port, url('Bernd'));
    for (const t of [A, B]) { await t.rufe('Emulation.setFocusEmulationEnabled', { enabled: true }); await t.rufe('Page.bringToFront'); }
    const bereit = t => t.warteBis('window.__bereit === true && !!window.__z3d.netz.id', 300000);
    ergebnis.bereit = [await bereit(A), await bereit(B)];
    const gr = (t, w, h) => t.rufe('Emulation.setDeviceMetricsOverride', { width: w, height: h, deviceScaleFactor: 1, mobile: false });
    for (const t of [A, B]) { await t.ev("__z3d.szene.qualitaetSetzen('niedrig')"); await gr(t, 400, 225); }
    await A.warteBis('__z3d.fps > 1', 120000);
    const r = [...SpielRaum.alle][0], idA = await A.ev('__z3d.netz.id'), idB = await B.ev('__z3d.netz.id');
    ergebnis.m4b = await m4b({ A, B, r, la: r.lauf.get(idA), lb: r.lauf.get(idB), idA, idB, gr });
    ergebnis.fehlerA = A.fehler; ergebnis.fehlerB = B.fehler; await A.schliessen(); await B.schliessen();
  } catch (e) { ergebnis.abbruch = String(e.stack ?? e); }
  finally { chrome.beenden(); chrome2.beenden(); await server.gracefullyShutdown(false).catch(() => {}); }
  console.log(JSON.stringify(ergebnis, null, 1));
  process.exit(ergebnis.abbruch || ergebnis.fehlerA?.length || ergebnis.fehlerB?.length ? 1 : 0);
}

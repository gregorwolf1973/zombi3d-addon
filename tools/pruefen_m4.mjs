// M4a-Prüfung im echten Browser (Szene m4 von pruefen_browser.mjs, auch allein startbar: `node tools/pruefen_m4.mjs`, Server Port 2599, eigener Chrome, eigene PIDs).
// Bilder nach bilder_m4/ (gitignored): a) offene Haustür von außen, b) Flur/Wohnzimmer Third-Person (Dach ausgeblendet), c) Küche Ego, d) Bad, e) Zombie in der Tür, f) Haus von oben.
// Dazu: Haustür öffnen (E), Haus betreten, Kühlschrank durchsuchen, Zombie folgt durch die offene Tür, geschlossene Tür hält ihn auf (hämmert), Bildzeit/Dreiecke draußen und drinnen.
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { MOEBEL } from '../zombi3d/gemeinsam/moebelkatalog.mjs';

const hier = path.dirname(fileURLToPath(import.meta.url));
export const BILDER = path.join(hier, '..', 'bilder_m4');
const sleep = ms => new Promise(r => setTimeout(r, ms));

export async function m4({ A, B, r, la, lb, idA, idB, gr }) {
  fs.mkdirSync(BILDER, { recursive: true });
  const m = {}, inn = r.welt.innen, k = r.welt.kollision;
  for (const t of [A, B]) { await t.ev("__z3d.szene.qualitaetSetzen('mittel')"); await gr(t, 1280, 720); }
  r.zombies.nachschubAn = false; r.zombies.liste.clear(); la.schutzT = lb.schutzT = 999; la.lp = lb.lp = 100;
  const setze = (l, x, z) => { l.x = x; l.z = z; l.queue.length = 0; };
  const frames = (t, n = 2) => t.ev(`(async () => { for (let i = 0; i < ${n}; i++) await new Promise(r => requestAnimationFrame(r)); return 1; })()`);
  const blickZu = (t, vx, vz, zx, zz, pitch = 0.18, abstand = 5) => t.ev(`(() => { const s = __z3d.steuerung; s.yaw = Math.atan2(${-(zx - vx)}, ${-(zz - vz)}); s.pitch = ${pitch}; s.abstand = ${abstand}; })()`);
  // Haus: das Haus mit allen Raumtypen (Flur, Küche, Bad, Wohnzimmer) und freier Fläche vor der Tür, möglichst nah am Start
  const start = r.welt.start[0];
  const kand = inn.haeuser.map((h, i) => ({ h, i, d: Math.hypot(h.plan.eingang[0] - start.x, h.plan.eingang[1] - start.z) })).filter(({ h }) => h.plan.raeume.reduce((a, q) => a + q.flaeche, 0) > 90 && h.plan.raeume.reduce((a, q) => a + q.flaeche, 0) < 150 && ['kueche', 'bad', 'wohnzimmer'].every(t => h.plan.raeume.some(q => q.typ === t)) && h.plan.behaelter.some(b => b.art === 'kuehlschrank') && h.haustuer
    && !k.blockiert(h.haustuer.x + h.haustuer.nx * 3, h.haustuer.z + h.haustuer.nz * 3, 0.6)).sort((a, b) => a.d - b.d);
  const { h: haus, i: hk } = kand[0], plan = haus.plan, tuer = haus.haustuer; m.haus = { id: plan.id, raeume: plan.raeume.map(q => q.typ + ':' + q.flaeche), moebel: plan.moebel.length, behaelter: plan.behaelter.length };
  const raum = typ => plan.raeume.find(q => q.typ === typ);
  // freier Punkt im Raum nahe seiner Mitte (nicht in Möbeln/Wänden)
  const wo = typ => { const q = raum(typ); for (let d = 0; d < 6; d += 0.25) for (let w = 0; w < 16; w++) { const x = q.x + Math.sin(w * 0.39) * d, z = q.z + Math.cos(w * 0.39) * d; if (inn.hausAn(x, z) === hk && !k.blockiert(x, z, 0.6) && q.polys.some(pg => { let dr = false; for (let i = 0, j = pg.length - 1; i < pg.length; j = i++) if ((pg[i][1] > z) !== (pg[j][1] > z) && x < (pg[j][0] - pg[i][0]) * (z - pg[i][1]) / (pg[j][1] - pg[i][1]) + pg[i][0]) dr = !dr; return dr; })) return { x, z }; } return { x: q.x, z: q.z }; };
  const flurPunkt = { x: plan.eingang[0] - tuer.nx * 1.2, z: plan.eingang[1] - tuer.nz * 1.2 };

  // a) von außen: Tür zu → E → offen (Server + beide Clients), Blick auf die offene Tür
  inn.setzeTuer(tuer.id, 0); r.tueren.t = 0;
  const vor = { x: tuer.x + tuer.nx * 3.2, z: tuer.z + tuer.nz * 3.2 };
  setze(la, vor.x, vor.z); setze(lb, vor.x + 2, vor.z + 2);
  await A.warteBis(`__z3d.daten.innen.tuerZustand('${tuer.id}') === 0 && Math.abs(__z3d.netz.vor.x - ${vor.x}) < 0.5`, 15000); await sleep(800);
  m.tuerZuBlockiert = k.blockiert(tuer.x, tuer.z, 0.35); m.sichtDurchZu = k.sichtfrei(vor.x, vor.z, tuer.x - tuer.nx * 2, tuer.z - tuer.nz * 2);
  await blickZu(A, vor.x, vor.z, tuer.x, tuer.z, 0.2, 3); await sleep(700); await frames(A, 2);
  await A.shot(path.join(BILDER, 'a0_haustuer_zu.png'));
  setze(la, tuer.x + tuer.nx * 1.5, tuer.z + tuer.nz * 1.5); await sleep(900);
  await frames(A, 3); m.hinweisTuer = await A.ev("document.getElementById('kistenhinweis').textContent");
  await A.ev(`__z3d.netz.senden2('tuer', '${tuer.id}')`);   // E (die Taste löst eAktion aus; hier direkt die Nachricht)
  m.tuerOffenServer = await (async () => { for (let i = 0; i < 40 && inn.tuerZustand(tuer.id) !== 1; i++) await sleep(100); return inn.tuerZustand(tuer.id); })();
  m.tuerOffenBeiAnna = await A.warteBis(`__z3d.daten.innen.tuerZustand('${tuer.id}') === 1`, 6000); m.tuerOffenBeiBernd = await B.warteBis(`__z3d.daten.innen.tuerZustand('${tuer.id}') === 1`, 6000);
  m.tuerAngeblickAnna = await A.ev(`__z3d.innenH.tuerWinkel[${hk >= 0 ? 'Math.max(0, __z3d.innenH.tuerDh.findIndex(h => h.haustuer.id === "' + tuer.id + '"))' : 0}]`);
  await sleep(1500); await frames(A, 3);
  setze(la, vor.x, vor.z); await sleep(900); await blickZu(A, vor.x, vor.z, tuer.x, tuer.z, 0.2, 3.2); await sleep(600); await frames(A, 3);
  await A.shot(path.join(BILDER, 'a_haustuer_offen_von_aussen.png'));
  m.tuerOffenBlockiert = k.blockiert(tuer.x, tuer.z, 0.35);

  // b) Flur/Wohnzimmer Third-Person (Dach/Obergeschoss ausgeblendet)
  const wz = wo('wohnzimmer'); setze(la, plan.eingang[0], plan.eingang[1]); await A.warteBis(`__z3d.innenH.drin === ${hk}`, 10000); await sleep(2500);
  setze(la, wz.x, wz.z); await sleep(1500);
  m.drinStatistik = await A.ev('JSON.stringify(__z3d.innenH.statistik())');
  await blickZu(A, wz.x, wz.z, plan.eingang[0], plan.eingang[1], 0.7, 3.8); await sleep(1500); await frames(A, 4);
  await A.shot(path.join(BILDER, 'b_flur_wohnzimmer_drittperson.png'));
  m.schnitt = await A.ev('JSON.stringify({ aktiv: __z3d.szene.scene.children.length > 0, ambient: +__z3d.szene.hemi.intensity.toFixed(2) })');

  // c) Küche Ego: vor dem Kühlschrank, Blick auf ihn, durchsuchen
  const fr = plan.behaelter.find(b => b.art === 'kuehlschrank'), zug = { x: fr.x + Math.sin(fr.b) * 1.4, z: fr.z + Math.cos(fr.b) * 1.4 };
  setze(la, zug.x, zug.z); await sleep(900);
  await A.ev(`(() => { const s = __z3d.steuerung; s.egoModus = true; s.yaw = Math.atan2(${-(fr.x - zug.x)}, ${-(fr.z - zug.z)}); s.pitch = 0.0; })()`);
  await sleep(1500); await frames(A, 4);
  await A.shot(path.join(BILDER, 'c_kueche_ego.png'));
  m.kuehlschrankHinweis = await A.ev("document.getElementById('kistenhinweis').textContent");
  await A.ev(`__z3d.netz.senden2('oeffne', '${fr.id}')`);
  m.fundKuehlschrank = await A.warteBis(`__z3d.ui.fundDaten?.id === '${fr.id}'`, 8000); await sleep(500); await frames(A, 2);
  m.fundArt = await A.ev('__z3d.ui.fundDaten?.art'); await A.shot(path.join(BILDER, 'c2_kuehlschrank_fund.png'));
  await A.ev('__z3d.ui.fundSchliessen()'); await A.ev('__z3d.steuerung.egoModus = false');

  // d) Bad
  const bq = wo('bad'); setze(la, bq.x, bq.z); await sleep(1200);
  await blickZu(A, bq.x, bq.z, raum('bad').x + 1, raum('bad').z, 0.7, 3.2); await sleep(1200); await frames(A, 3); await A.shot(path.join(BILDER, 'd_bad.png'));

  // Schuss durch Innenwand und Sicht: stehen in zwei Räumen
  m.wandSchuss = (() => { const w = plan.tueren.find(t => !t.haus); const a = { x: w.x - w.nx * 1.5, z: w.z - w.nz * 1.5 }, b = { x: w.x + w.nx * 1.5, z: w.z + w.nz * 1.5 }; return { durchTuer: k.sichtfrei(a.x, a.z, b.x, b.z) }; })();

  // e) Zombie in der Tür: Zombie draußen jagt Anna im Haus durch die offene Tür
  const hinten = flurPunkt; setze(la, hinten.x, hinten.z); setze(lb, tuer.x + tuer.nx * 40, tuer.z + tuer.nz * 40);
  const zd = r.zombies.spawn(tuer.x + tuer.nx * 9, tuer.z + tuer.nz * 9, 1); zd.ziel = idA; zd.reakT = 0;
  await blickZu(A, hinten.x, hinten.z, tuer.x, tuer.z, 0.5, 3.8); await A.ev("__z3d.steuerung.abstand = 3.8");
  let inTuer = false, zeit = 0;
  for (let i = 0; i < 400 && !inTuer; i++) { await sleep(100); zeit = i; if (Math.hypot(zd.x - tuer.x, zd.z - tuer.z) < 1.3) inTuer = true; }
  m.zombieErreichtTuer = inTuer; m.zombieTuerNach = zeit / 10; await sleep(500); await frames(A, 2); await A.shot(path.join(BILDER, 'e_zombie_in_der_tuer.png'));
  for (let i = 0; i < 300 && Math.hypot(zd.x - la.x, zd.z - la.z) > 2.5 && !zd.tot; i++) await sleep(100);
  m.zombieDrinnen = inn.hausAn(zd.x, zd.z) === hk; m.zombieNaheAnna = +Math.hypot(zd.x - la.x, zd.z - la.z).toFixed(1);
  r.zombies.liste.clear();

  // geschlossene Tür hält den Zombie auf: Tür zu, Zombie draußen → hämmert bis zum Bruch (Zeit verkürzt: 4 HP/s → HP auf 40 setzen)
  inn.setzeTuer(tuer.id, 0); r.tueren.t = 0; const t0 = inn.tueren.get(tuer.id); t0.hp = 40;
  const z2 = r.zombies.spawn(tuer.x + tuer.nx * 6, tuer.z + tuer.nz * 6, 1); z2.ziel = idA; z2.reakT = 0; setze(la, hinten.x, hinten.z);
  let haemmert = false; for (let i = 0; i < 200 && !t0.kaputt; i++) { await sleep(100); if (t0.hp < 40 && !t0.kaputt) haemmert = true; if (i === 40) await A.shot(path.join(BILDER, 'e2_zombie_haemmert.png')); }
  m.zuHaeltAuf = haemmert; m.tuerKaputt = t0.kaputt; await sleep(1500); m.zombieNachBruchDrin = inn.hausAn(z2.x, z2.z) === hk || Math.hypot(z2.x - la.x, z2.z - la.z) < 3;
  m.kaputtOffenBeiAnna = await A.warteBis(`__z3d.daten.innen.tuerZustand('${tuer.id}') === 2`, 6000);
  r.zombies.liste.clear(); t0.kaputt = false; t0.hp = 100; inn.setzeTuer(tuer.id, 1); r.tueren.t = 0;

  // f) Haus von oben: freie Kamera über dem Haus (Aufschnitt aktiv, Anna im Haus)
  const cx = (plan.bbox[0] + plan.bbox[2]) / 2, cz = (plan.bbox[1] + plan.bbox[3]) / 2, hh = Math.max(plan.bbox[2] - plan.bbox[0], plan.bbox[3] - plan.bbox[1]);
  setze(la, wz.x, wz.z); await sleep(1200);
  await A.ev(`(() => { const z = __z3d; z.kameraFrei = true; const c = z.szene.kamera; c.position.set(${cx + 0.01}, ${plan.yf + hh * 0.95 + 4}, ${cz + 0.01}); c.lookAt(${cx}, ${plan.yf}, ${cz}); c.fov = 55; c.updateProjectionMatrix(); })()`);
  await sleep(1500); await frames(A, 4); await A.shot(path.join(BILDER, 'f_haus_von_oben.png'));
  await A.ev('(() => { const z = __z3d; z.kameraFrei = false; z.szene.kamera.fov = 60; z.szene.kamera.updateProjectionMatrix(); })()');

  // Leistung: Bildzeit, Dreiecke, Zeichenaufrufe – draußen weit von Häusern, draußen im Dorf, im Haus (niedrig, kleines Fenster)
  await A.ev("__z3d.szene.qualitaetSetzen('niedrig')"); await gr(A, 400, 225); await gr(B, 64, 36);
  const messen = () => A.ev(`(async () => { const i = __z3d.szene.renderer.info; const t0 = performance.now(); let f = 0; await new Promise(ok => { const h = () => { if (performance.now() - t0 > 5000) ok(); else { f++; requestAnimationFrame(h); } }; requestAnimationFrame(h); });
    return { bildMs: Math.round((performance.now() - t0) / f), dreiecke: i.render.triangles, aufrufe: i.render.calls, innen: __z3d.innenH.statistik() }; })()`);
  const fern = r.welt.start[0]; setze(la, fern.x, fern.z); await sleep(2500); await blickZu(A, fern.x, fern.z, fern.x, fern.z - 10, 0.3, 6);
  await A.ev('(() => { window.__z3d.innenH.moebel.teile.forEach(t => t.teile.forEach(p => { p.mesh.visible = true; })); })()');
  m.leistungDraussen = await messen();
  await A.ev('__z3d.innenH.tuerNetze.forEach(m => { m.visible = true; }); __z3d.innenH.gebaut.forEach(g => { g.gr.visible = false; }); __z3d.innenH.moebel.teile.forEach(t => t.teile.forEach(p => { p.mesh.visible = false; }))');
  await sleep(1500); m.leistungDraussenOhneInnen = await messen();
  await A.ev('__z3d.innenH.moebel.teile.forEach(t => t.teile.forEach(p => { p.mesh.visible = true; })); __z3d.innenH.nahSetzen(__z3d.netz.vor)');
  setze(la, wz.x, wz.z); await sleep(3000); await blickZu(A, wz.x, wz.z, plan.eingang[0], plan.eingang[1], 0.6, 3.8); await sleep(1500);
  m.leistungImHaus = await messen();
  m.fehlerKonsole = A.fehler.length + B.fehler.length;
  void MOEBEL;
  return m;
}

// ---- allein startbar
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
    ergebnis.m4 = await m4({ A, B, r, la: r.lauf.get(idA), lb: r.lauf.get(idB), idA, idB, gr });
    ergebnis.fehlerA = A.fehler; ergebnis.fehlerB = B.fehler; await A.schliessen(); await B.schliessen();
  } catch (e) { ergebnis.abbruch = String(e.stack ?? e); }
  finally { chrome.beenden(); chrome2.beenden(); await server.gracefullyShutdown(false).catch(() => {}); }
  console.log(JSON.stringify(ergebnis, null, 1));
  process.exit(ergebnis.abbruch || ergebnis.fehlerA?.length || ergebnis.fehlerB?.length ? 1 : 0);
}

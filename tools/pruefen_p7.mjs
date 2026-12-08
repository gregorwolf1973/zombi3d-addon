// Sicht- und Leistungsprüfung der Räume (P7): misst Zeichenaufrufe und Dreiecke eines Bildes in festen Häusern (ganzes Bild und Anteil Innenraum) und macht
// auf Wunsch Prüfbilder. Aufruf:  node tools/pruefen_p7.mjs [messen|bilder|spiel]   Umgebung: P7_DIR (Bildordner), P7_ROOT (anderer Quellstand zum Vergleichen),
// P7_HAEUSER (Haus-Nummern, mit Komma), PORT (Vorgabe 2637, Chrome PORT+1000).
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { chromeStarten, tabOeffnen } from './cdp.mjs';

const hier = path.dirname(fileURLToPath(import.meta.url)), ROOT = process.env.P7_ROOT || path.join(hier, '..');
const von = p => import(pathToFileURL(path.join(ROOT, 'zombi3d', p)).href);
const { starte } = await von('server/index.mjs'), { SpielRaum } = await von('server/raum.mjs');
const MODUS = process.argv[2] || 'messen', DIR = process.env.P7_DIR || path.join(hier, '..', 'bilder_p7'); fs.mkdirSync(DIR, { recursive: true });
const PORT = +(process.env.PORT || 2637), sleep = ms => new Promise(r => setTimeout(r, ms));
const server = await starte({ port: PORT, leise: true, optionen: { zombies_grund: 0, zombies_je_spieler: 0, horde_je_spieler: 0, zeit_start: 13, zeit_anhalten: true, geheimnisse: { an: true, zettel: 8, andenken: 12, schloesser: 6, regale: 8, dielen: 8, botAnteil: 25 } } });
const chrome = await chromeStarten({ port: PORT + 1000 });
let A;
try {
  A = await tabOeffnen(chrome.port, `http://127.0.0.1:${PORT}/index.html?auto=1&name=Pia`);
  await A.warteBis('window.__bereit === true && !!window.__z3d.netz.id', 300000);
  const r = [...SpielRaum.alle][0], la = r.lauf.get(await A.ev('__z3d.netz.id')), inn = r.welt.innen, kol = r.welt.kollision;
  r.zombies.nachschubAn = false; r.zombies.liste.clear(); la.schutzT = 1e9;
  await A.ev("__z3d.szene.qualitaetSetzen('mittel')"); await A.rufe('Emulation.setDeviceMetricsOverride', { width: 960, height: 540, deviceScaleFactor: 1, mobile: false });
  await A.warteBis('__z3d.fps > 1', 120000);
  const frames = (n = 3) => A.ev(`(async () => { for (let i = 0; i < ${n}; i++) await new Promise(r => requestAnimationFrame(r)); return 1; })()`);
  const imPoly = (pg, x, z) => { let d = false; for (let i = 0, j = pg.length - 1; i < pg.length; j = i++) if ((pg[i][1] > z) !== (pg[j][1] > z) && x < (pg[j][0] - pg[i][0]) * (z - pg[i][1]) / (pg[j][1] - pg[i][1]) + pg[i][0]) d = !d; return d; };
  const frei = (rr, hk, eb) => { for (let d = 0; d < 6; d += 0.25) for (let w = 0; w < 16; w++) { const x = rr.x + Math.sin(w * 0.39) * d, z = rr.z + Math.cos(w * 0.39) * d; if (inn.hausAn(x, z) === hk && !kol.blockiert(x, z, 0.45, eb) && rr.polys.some(pg => imPoly(pg, x, z))) return { x, z }; } return { x: rr.x, z: rr.z }; };
  const setze = async (x, z, eb, yaw, pitch = 0.5, abstand = 3.2) => { la.x = x; la.z = z; la.ebene = eb; la.queue.length = 0; await A.ev(`(() => { const s = __z3d.steuerung; s.yaw = ${yaw}; s.pitch = ${pitch}; s.abstand = ${abstand}; })()`); await sleep(1400); await frames(3); };
  const messen = () => A.ev(`(async () => { const i = __z3d.szene.renderer.info; i.autoReset = false; const f = () => new Promise(r => requestAnimationFrame(r));
    const eins = async () => { await f(); i.reset(); await f(); return [i.render.calls, i.render.triangles]; };
    const alle = [0, 0]; for (let n = 0; n < 6; n++) { const w = await eins(); alle[0] = Math.max(alle[0], w[0]); alle[1] = Math.max(alle[1], w[1]); } i.autoReset = true; return alle; })()`);
  // Innenraum aus-/einblenden (Hauswände, Möbel, alles mit userData.innen) für den Anteil am Bild
  const innenSicht = an => A.ev(`(async () => { const h = __z3d.innenH; if (!h.__alt) h.__alt = h.aktualisieren; h.aktualisieren = ${an} ? h.__alt : () => {};
    for (const g of h.gebaut.values()) g.gr.visible = ${an} && h.nahe.has(g.k);
    for (const t of h.moebel.teile.values()) for (const x of (t.teile ?? [])) x.mesh.visible = ${an};
    __z3d.szene.scene.traverse(o => { if (o.userData.innen) o.visible = ${an}; }); for (const m of h.tuerNetze) m.visible = ${an}; await new Promise(r => requestAnimationFrame(r)); return 1; })()`);
  const nummern = process.env.P7_HAEUSER ? process.env.P7_HAEUSER.split(',').map(Number) : null;
  const start = r.welt.start[0];
  const gross = inn.haeuser.map((h, k) => ({ h, k, d: Math.hypot(h.plan.eingang[0] - start.x, h.plan.eingang[1] - start.z) })).filter(({ h }) => h.haustuer && h.plan.og && !h.plan.halle && h.plan.raeume.reduce((a, q) => a + q.flaeche, 0) > 60).sort((a, b) => a.d - b.d);
  const kand = nummern ? nummern.map(nr => { const k = inn.nachNr.get(nr); return { h: inn.haeuser[k], k }; }) : gross.slice(0, 4);
  const werte = [];
  for (const { h, k } of kand) {
    const raum = [...h.plan.raeume].sort((a, b) => b.flaeche - a.flaeche)[0], p = frei(raum, k, 0);
    let calls = 0, tris = 0, ic = 0, it = 0;
    for (const yaw of [0.3, 1.9, 3.5, 5.1]) { await setze(p.x, p.z, 0, yaw); const w = await messen(); calls += w[0] / 4; tris += w[1] / 4; await innenSicht(false); const o = await messen(); await innenSicht(true); ic += (w[0] - o[0]) / 4; it += (w[1] - o[1]) / 4; if (MODUS === 'bilder' && (yaw === 0.3 || yaw === 3.5)) await A.shot(path.join(DIR, `haus_${h.nr}_${h.plan.zustand ?? 'alt'}_${Math.round(yaw)}.png`)); }
    werte.push({ haus: h.nr, zustand: h.plan.zustand ?? '-', aufrufe: Math.round(calls), dreiecke: Math.round(tris), innenAufrufe: Math.round(ic), innenDreiecke: Math.round(it) });
    if (MODUS === 'bilder') {   // Draufsicht auf das Erdgeschoss
      await setze(p.x, p.z, 0, 0.3); const b = h.bbox, cx = (b[0] + b[2]) / 2, cz = (b[1] + b[3]) / 2, hoehe = Math.max(b[2] - b[0], b[3] - b[1]) * 1.25 + 3;
      await A.ev(`(() => { const T = __z3d; T.kameraFrei = true; const c = T.szene.kamera; c.position.set(${cx}, ${h.plan.yf + hoehe}, ${cz + 1.5}); c.lookAt(${cx}, ${h.plan.yf}, ${cz}); c.fov = 55; c.updateProjectionMatrix(); })()`); await sleep(900); await frames(3);
      await A.shot(path.join(DIR, `plan_${h.nr}_${h.plan.zustand ?? 'alt'}.png`)); await A.ev('(() => { const T = __z3d; T.kameraFrei = false; T.szene.kamera.fov = 60; T.szene.kamera.updateProjectionMatrix(); })()');
    }
  }
  console.log('WERTE', JSON.stringify(werte));
  if (MODUS === 'spiel') {   // Versteck, Geheimnisse und Notizheft mit echten Tasten
    const taste = async () => { await A.ev("(() => { for (const t of ['keydown', 'keyup']) window.dispatchEvent(new KeyboardEvent(t, { code: 'KeyE', key: 'e', bubbles: true })); })()"); await sleep(900); await frames(3); };
    const hinweis = () => A.ev("document.getElementById('kistenhinweis').hidden ? '' : document.getElementById('kistenhinweis').textContent");
    const shot = n => A.shot(path.join(DIR, n + '.png')), erg = {};
    const { versteckListe } = await von('gemeinsam/versteckorte.mjs');
    for (const art of ['schrank', 'bett']) {
      const v = versteckListe(inn).find(o => o.art === art && o.ebene === 0), yaw = Math.atan2(v.x - v.mx, v.z - v.mz);
      await setze(v.x, v.z, 0, yaw, 0.6, 3); erg[art] = await hinweis(); await shot(`versteck_${art}_davor`); await taste();
      erg[art + '_drin'] = [!!la.versteckt, await hinweis()]; await shot(`versteck_${art}_drin`); await taste(); erg[art + '_raus'] = !la.versteckt;
    }
    const g = r.geheim, eins = a => [...g.liste.values()].find(e => e.art === a && e.ebene === 0);
    for (const a of ['zettel', 'stueck', 'diele', 'regal', 'tuer', 'schluessel']) {
      const e = eins(a); if (!e) continue;
      let x = e.x, z = e.z;
      if (a === 'tuer') { x = e.x + e.nx * 0.6; z = e.z + e.nz * 0.6; const o = { x: e.x - e.nx * 0.6, z: e.z - e.nz * 0.6 }; if (inn.raumAn(e.haus, x, z, e.ebene) === e.raum) { x = o.x; z = o.z; } }
      else for (let w = 0; w < 16; w++) { const px = e.x + Math.sin(w * 0.39) * 0.75, pz = e.z + Math.cos(w * 0.39) * 0.75; if (!kol.blockiert(px, pz, 0.4, e.ebene) && kol.sichtfrei(px, pz, e.x, e.z, e.ebene, e.ebene)) { x = px; z = pz; break; } }
      await setze(x, z, e.ebene, Math.atan2(x - e.x, z - e.z), 0.75, 2.4); erg[a] = await hinweis(); await shot(`geheim_${a}_davor`); await taste(); erg[a + '_gefunden'] = g.gefunden.has(e.id);
      if (a === 'zettel') { await shot('geheim_zettel_offen'); await taste(); erg.zettel_zu = await A.ev("document.getElementById('zettel').hidden"); }
      if (a === 'regal' || a === 'diele') await shot(`geheim_${a}_offen`);
    }
    erg.zaehler = await A.ev("document.getElementById('geheimstand').textContent");
    console.log('SPIEL', JSON.stringify(erg));
  }
  console.log('Fehler:', JSON.stringify(A.fehler.slice(0, 6)));
} finally { chrome.beenden(); await server.gracefullyShutdown?.(false).catch(() => {}); process.exit(0); }

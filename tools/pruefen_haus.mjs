// Sichtprüfung Häuser (0.6.3): a) Held läuft durch die Haustür (echte Server-Bewegung), b) Blick nach oben im EG und OG (Decke), c) Blick nach unten im OG (kein Durchblick ins EG).
// Ein Spieler, Server Port 2599, eigener Chrome (Port 9598). Bilder nach HAUS_DIR; Aufruf:  node tools/pruefen_haus.mjs [Anzahl Häuser, Standard 4]
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { chromeStarten, tabOeffnen } from './cdp.mjs';
import { starte } from '../zombi3d/server/index.mjs';
import { SpielRaum } from '../zombi3d/server/raum.mjs';
import { bewegeSpieler } from '../zombi3d/gemeinsam/bewegung.mjs';

const hier = path.dirname(fileURLToPath(import.meta.url));
const DIR = process.env.HAUS_DIR || path.join(hier, '..', 'bilder_haus'); fs.mkdirSync(DIR, { recursive: true });
const N = Number(process.argv[2]) || 4, PORT = 2599, CDP = 9598, sleep = ms => new Promise(r => setTimeout(r, ms));
const server = await starte({ port: PORT, leise: true, optionen: { zombies_grund: 0, zombies_je_spieler: 0, horde_je_spieler: 0 } });
const chrome = await chromeStarten({ port: CDP }); const erg = { tuer: [] };
try {
  const A = await tabOeffnen(chrome.port, `http://127.0.0.1:${PORT}/index.html?auto=1&name=Anna`);
  await A.warteBis('window.__bereit === true && !!window.__z3d.netz.id', 300000);
  const r = [...SpielRaum.alle][0], la = r.lauf.get(await A.ev('__z3d.netz.id')), inn = r.welt.innen, kol = r.welt.kollision;
  r.zombies.nachschubAn = false; r.zombies.liste.clear(); la.schutzT = 999; la.lp = 100;
  await A.ev("__z3d.szene.qualitaetSetzen('mittel')"); await A.rufe('Emulation.setDeviceMetricsOverride', { width: 960, height: 540, deviceScaleFactor: 1, mobile: false });
  await A.warteBis('__z3d.fps > 1', 120000);
  const frames = (n = 3) => A.ev(`(async () => { for (let i = 0; i < ${n}; i++) await new Promise(r => requestAnimationFrame(r)); return 1; })()`);
  const setze = (x, z, eb = 0) => { la.x = x; la.z = z; la.ebene = eb; la.queue.length = 0; };
  const imPoly = (pg, x, z) => { let d = false; for (let i = 0, j = pg.length - 1; i < pg.length; j = i++) if ((pg[i][1] > z) !== (pg[j][1] > z) && x < (pg[j][0] - pg[i][0]) * (z - pg[i][1]) / (pg[j][1] - pg[i][1]) + pg[i][0]) d = !d; return d; };
  const start = r.welt.start[0];
  const kand = inn.haeuser.map((h, i) => ({ h, i, d: Math.hypot(h.plan.eingang[0] - start.x, h.plan.eingang[1] - start.z) })).filter(({ h }) => h.treppe && h.plan.og && h.plan.og.raeume.length >= 3 && h.haustuer
    && h.plan.raeume.reduce((a, q) => a + q.flaeche, 0) > 60 && !kol.blockiert(h.haustuer.x + h.haustuer.nx * 3, h.haustuer.z + h.haustuer.nz * 3, 0.6)).sort((a, b) => a.d - b.d).slice(0, N);
  const frei = (rr, hk, eb) => { for (let d = 0; d < 6; d += 0.25) for (let w = 0; w < 16; w++) { const x = rr.x + Math.sin(w * 0.39) * d, z = rr.z + Math.cos(w * 0.39) * d; if (inn.hausAn(x, z) === hk && !kol.blockiert(x, z, 0.6, eb) && rr.polys.some(pg => imPoly(pg, x, z))) return { x, z }; } return { x: rr.x, z: rr.z }; };
  // freie Kamera auf Augenhöhe (Position) mit Blick zum Punkt (Weltkoordinaten)
  const kamera = async (px, py, pz, zx, zy, zz, fov = 75) => { await A.ev(`(() => { const T = __z3d; T.kameraFrei = true; const c = T.szene.kamera; c.position.set(${px}, ${py}, ${pz}); c.lookAt(${zx}, ${zy}, ${zz}); c.fov = ${fov}; c.updateProjectionMatrix(); })()`); await sleep(900); await frames(3); };
  const normal = () => A.ev('(() => { const T = __z3d; T.kameraFrei = false; T.szene.kamera.fov = 60; T.szene.kamera.updateProjectionMatrix(); })()');
  const shot = n => A.shot(path.join(DIR, n + '.png'));
  let nr = 0;
  for (const { h, i: hk } of kand) {
    nr++; const plan = h.plan, og = plan.og, T = h.treppe, yf = plan.yf, tag = `h${nr}_${plan.id}`, d = h.haustuer;
    inn.setzeTuer(d.id, 1); r.tueren.t = 0;
    // a) durch die Haustür: 3 m vor der Tür, 17° schräg zur Türachse, Ziel 2 m hinter der Tür; Fotos vor / in / hinter der Tür
    const w = nr % 2 ? 0.3 : 0, ex = d.nx * Math.cos(w) - d.nz * Math.sin(w), ez = d.nz * Math.cos(w) + d.nx * Math.sin(w);
    const sx = d.x + ex * 3, sz = d.z + ez * 3, zx = d.x - ex * 2, zz = d.z - ez * 2; setze(sx, sz, 0); la.blick = Math.atan2(-ex, -ez);
    await A.ev(`(() => { const s = __z3d.steuerung; s.yaw = ${Math.atan2(ex, ez) + Math.PI}; s.pitch = 0.25; s.abstand = 4; })()`); await sleep(2500);
    const zust = { x: sx, z: sz, ebene: 0, blick: 0, anim: '' }; let bild = 0; const punkte = [2.0, 0, -1.4];   // Abstand „außen“ (m) der Fotostopps
    for (let s = 0; s < 400; s++) {
      const dx = zx - zust.x, dz = zz - zust.z; if (Math.hypot(dx, dz) < 0.3) break;
      const vor = [zust.x, zust.z]; bewegeSpieler(zust, { dx, dz, s: 0, b: 0, d: 0.05 }, kol); setze(zust.x, zust.z, 0);
      const aussen = (zust.x - d.x) * d.nx + (zust.z - d.z) * d.nz;
      if (bild < punkte.length && aussen <= punkte[bild]) { await sleep(700); await frames(2); await shot(`a_${tag}_tuer${bild + 1}`); bild++; setze(zust.x, zust.z, 0); }
      if (Math.hypot(zust.x - vor[0], zust.z - vor[1]) < 0.002) break;
      await sleep(50);
    }
    const drinnen = inn.hausAn(zust.x, zust.z) === hk && ((zust.x - d.x) * d.nx + (zust.z - d.z) * d.nz) < -1.0;
    erg.tuer.push({ haus: plan.id, schraegRad: w, durch: drinnen }); await sleep(300);
    // b) Blick nach oben: EG (größter Raum) und OG; c) Blick nach unten im OG an drei Stellen
    const raumEG = [...plan.raeume].sort((a, b) => b.flaeche - a.flaeche)[0], pE = frei(raumEG, hk, 0);
    setze(pE.x, pE.z, 0); await A.warteBis(`__z3d.innenH.drin === ${hk} && __z3d.netz.vor.ebene === 0`, 20000); await sleep(2500);
    await kamera(pE.x, yf + 1.6, pE.z, pE.x + 1.2, yf + 4.2, pE.z + 0.6); await shot(`b_${tag}_eg_oben1`);
    await kamera(pE.x, yf + 1.6, pE.z, pE.x - 1.5, yf + 3.6, pE.z - 1.5, 85); await shot(`b_${tag}_eg_oben2`);
    const raeumeOG = [...og.raeume].sort((a, b) => b.flaeche - a.flaeche).slice(0, 3);
    const p0 = frei(raeumeOG[0], hk, 1); setze(p0.x, p0.z, 1); await A.warteBis('__z3d.netz.vor.ebene === 1', 20000); await sleep(2500);
    const y0 = yf + 2.8;
    await kamera(p0.x, y0 + 1.6, p0.z, p0.x + 1.2, y0 + 4.4, p0.z + 0.6); await shot(`b_${tag}_og_oben1`);
    await kamera(p0.x, y0 + 1.6, p0.z, p0.x - 1.5, y0 + 3.8, p0.z - 1.5, 85); await shot(`b_${tag}_og_oben2`);
    let k = 0;
    for (const rr of raeumeOG) {
      k++; const p = frei(rr, hk, 1); setze(p.x, p.z, 1); await sleep(1200);
      for (const [a, nm] of [[0.6, 'a'], [3.6, 'b']]) {   // zwei Blickrichtungen, 50° nach unten
        await kamera(p.x, y0 + 1.7, p.z, p.x + Math.sin(a) * 2.2, y0 + 0.2, p.z + Math.cos(a) * 2.2, 80); await shot(`c_${tag}_og_unten${k}${nm}`);
      }
    }
    // Stelle an der Treppenöffnung: Blick schräg in die Öffnung und auf den Boden daneben
    const tp = [T.x - T.ux * (T.L / 2 + 1.2), T.z - T.uz * (T.L / 2 + 1.2)]; if (!kol.blockiert(tp[0], tp[1], 0.4, 1)) { setze(tp[0], tp[1], 1); await sleep(1000); await kamera(tp[0], y0 + 1.7, tp[1], T.x, y0 - 0.2, T.z, 80); await shot(`c_${tag}_og_treppenloch`); }
    await normal();
  }
  console.log(JSON.stringify(erg), 'Fehler:', JSON.stringify(A.fehler.slice(0, 5)));
} finally { chrome.beenden(); await server.gracefullyShutdown?.(false).catch(() => {}); process.exit(0); }

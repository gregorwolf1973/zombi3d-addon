// Sichtprüfung und Messung E13: Räder/Laufrollen, Bäume (Impostor), Greta, Kanonenrauch, Taschenlampe.
// Aufruf: node tools/pruefen_e13.mjs            (Bilder nach FIG_DIR, Standard ~/code/zombi3d-quellen/pruefbilder-e13; Server Port 2813, Chrome 3813)
// NUR=baeume,raeder,lampe,rauch wählt Teile (Greta: tools/echt/ansicht.mjs); PRAEFIX=vorher_ benennt die Bilder; WURZEL=<Ordner> misst einen anderen Stand (z. B. das Hauptrepo für „vorher“).
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { chromeStarten, tabOeffnen } from './cdp.mjs';

const WURZEL = process.env.WURZEL || path.join(path.dirname(fileURLToPath(import.meta.url)), '..');
const DIR = process.env.FIG_DIR || path.join(os.homedir(), 'code/zombi3d-quellen/pruefbilder-e13'); fs.mkdirSync(DIR, { recursive: true });
const PORT = +(process.env.PORT || 2813), CDP = PORT + 1000, sleep = ms => new Promise(r => setTimeout(r, ms)), NUR = (process.env.NUR || 'baeume,raeder,lampe,rauch').split(','), VOR = process.env.PRAEFIX || '';
const { starte } = await import(path.join(WURZEL, 'zombi3d/server/index.mjs')), { SpielRaum } = await import(path.join(WURZEL, 'zombi3d/server/raum.mjs'));
const { zielWinkel } = await import(path.join(WURZEL, 'zombi3d/gemeinsam/kanone.mjs')), { offenerPlatz } = await import(path.join(WURZEL, 'zombi3d/tests/hilfe.mjs'));
const server = await starte({ port: PORT, leise: true, optionen: { zombies_grund: 0, zombies_je_spieler: 0, horde_je_spieler: 0, kanone_pause: 2 } });
const chrome = await chromeStarten({ port: CDP, groesse: '900,506' });
try {
  const A = await tabOeffnen(chrome.port, `http://127.0.0.1:${PORT}/index.html?auto=1&name=susi&figur=susi&sprache=aus`, { breite: 900, hoehe: 506 });
  await A.warteBis('window.__bereit === true && !!window.__z3d.netz.id && !!window.__z3d.fahrK', 240000);
  const id = await A.ev('__z3d.netz.id'), r = [...SpielRaum.alle].find(q => q.lauf.has(id)), la = r.lauf.get(id), welt = r.welt;
  r.zombies.nachschubAn = false; r.zombies.liste.clear(); la.schutzT = 9999; la.inv.hinzu('taschenlampe', 1);
  await A.ev("__z3d.szene.qualitaetSetzen('mittel')"); await A.warteBis('__z3d.fps > 1', 120000);
  const frames = (n = 3) => A.ev(`(async () => { for (let i = 0; i < ${n}; i++) await new Promise(r => requestAnimationFrame(r)); return 1; })()`);
  const shot = async name => { await frames(3); await A.shot(path.join(DIR, VOR + name + '.png')); console.log('Bild', VOR + name); };
  const kamera = (p, q) => A.ev(`(() => { const z = __z3d; z.kameraFrei = true; z.szene.kamera.position.set(${p}); z.szene.kamera.lookAt(${q}); })()`);
  const stelle = (x, z, blick = Math.PI) => { la.x = x; la.z = z; la.blick = blick; la.queue.length = 0; };
  const css = an => A.ev(`(() => { let s = document.getElementById('p13') ?? document.head.appendChild(Object.assign(document.createElement('style'), { id: 'p13' })); s.textContent = ${an ? "''" : "'body > *:not(canvas) { visibility: hidden !important }'"}; })()`);
  // Zeichenaufrufe und Dreiecke eines ganzen Bildes (mit Schattendurchgang)
  const messen = () => A.ev(`(() => { const s = __z3d.szene, R = s.renderer, i = R.info; i.autoReset = false; i.reset(); R.shadowMap.needsUpdate = true; R.render(s.scene, s.kamera); const a = { aufrufe: i.render.calls, dreiecke: i.render.triangles, programme: i.programs.length }; i.autoReset = true; return a; })()`);
  const gy = (x, z) => welt.gelaende.terrainAn(x, z);

  if (NUR.includes('baeume')) {
    await css(false); await A.ev('__z3d.tagNacht.festsetzen(14)');
    const orte = [[98, -110, 0.79], [226, -78, 5.11]];
    for (const [n, [x, z, w]] of orte.entries()) {
      const dx = Math.sin(w), dz = Math.cos(w), y = gy(x, z); stelle(x, z, w); await sleep(800); await kamera([x, y + 2.4, z], [x + dx * 50, y + 3.5, z + dz * 50]); await sleep(1500);
      for (const q of ['mittel', 'niedrig', 'hoch']) {
        await A.ev(`__z3d.szene.qualitaetSetzen('${q}')`); await sleep(900); await frames(4);
        console.log(VOR + 'Ort ' + (n + 1), q, JSON.stringify(await messen()), JSON.stringify(await A.ev('__z3d.pflanzen.anzahl()')));
        if (q === 'mittel') await shot('b' + (n + 1) + '_tag');
      }
      await A.ev("__z3d.szene.qualitaetSetzen('mittel')");
      for (const [h, name] of [[20.3, 'abend'], [1, 'nacht']]) { await A.ev(`__z3d.tagNacht.festsetzen(${h})`); await sleep(900); await shot('b' + (n + 1) + '_' + name); }
      await A.ev('__z3d.tagNacht.festsetzen(14)');
    }
    // Übergang: derselbe Ausschnitt, der Spieler (Mitte des Nahbereichs) rückt vor; Kamera mit langer Brennweite steht fest
    const [x, z, w] = orte[0], dx = Math.sin(w), dz = Math.cos(w), y = gy(x, z);
    await kamera([x, y + 3, z], [x + dx * 60, y + 5, z + dz * 60]); await A.ev('(() => { const k = __z3d.szene.kamera; k.fov = 32; k.updateProjectionMatrix(); })()');
    for (const [i, vor] of [-40, -8, 0, 8, 40].entries()) { stelle(x + dx * vor, z + dz * vor, w); await sleep(1300); await shot('b3_uebergang_' + i); }
    await A.ev('(() => { const k = __z3d.szene.kamera; k.fov = 60; k.updateProjectionMatrix(); })()');
    // gefällte Bäume nah und fern
    stelle(x, z, w); await sleep(500);
    const faellen = await A.ev(`(() => { const B = __z3d.daten.baeume, l = B.map(([bx, bz], i) => ({ i, d: Math.hypot(bx - ${x}, bz - ${z}), c: ((bx - ${x}) * ${dx} + (bz - ${z}) * ${dz}) / Math.hypot(bx - ${x}, bz - ${z}) })).filter(q => q.c > 0.93 && q.d > 25).sort((a, b) => a.d - b.d); const wahl = [l[0], l[1], l.find(q => q.d > 85), l.filter(q => q.d > 85)[2]].filter(Boolean); for (const q of wahl) __z3d.pflanzen.faellen(q.i, ${w} + 1.57, false); return wahl.map(q => Math.round(q.d)); })()`);
    console.log('gefällt in', faellen, 'm'); await sleep(2600); await kamera([x, y + 3.5, z], [x + dx * 60, y + 2, z + dz * 60]); await shot('b4_gefaellt');
    await css(true);
  }

  if (NUR.includes('raeder')) {
    await css(false); await A.ev('__z3d.kameraFrei = false'); await A.ev('__z3d.tagNacht.festsetzen(14)');
    const o = offenerPlatz(15), y = gy(o.x, o.z);
    const setze = (f, x, z, w) => { f.x = x; f.z = z; f.w = w; f.turm = w; f.v = 0; welt.kollision.hind.versetze(f.k, x, z, w); r.fahr.aktivieren(f); };
    stelle(o.x, o.z - 16); await sleep(800);
    for (const art of ['opel', 'limousine', 'polizei', 'leopard']) {
      const f = r.fahr.liste.find(q => q.art === art); setze(f, o.x, o.z, Math.PI / 2); await sleep(700);
      const nah = art === 'leopard' ? 11 : 6.2;
      await kamera([o.x + 1.2, y + (art === 'leopard' ? 1.9 : 1.1), o.z - nah], [o.x, y + 0.8, o.z]); await sleep(600); await shot('r_' + art);
      // rollen lassen und lenken, dann wieder an den Platz (Drehwinkel bleibt)
      await A.ev(`(() => { const o = __z3d.fahrK.dar.objekt(${f.k}); window.__r = o; })()`);
      f.v = 1.2; f.lenk = 1; await sleep(450); f.v = 0; const st = await A.ev('({ roll: __r?.roll, raeder: __r?.raeder.length, rollen: __r?.rollen?.map(s => s.weg) })'); console.log(art, JSON.stringify(st));
      setze(f, o.x, o.z, Math.PI / 2); f.lenk = art === 'leopard' ? 0 : 1; await sleep(500);
      await shot('r_' + art + '_gedreht'); f.lenk = 0;
      if (art !== 'leopard') { r.fahr.plattmachen(f, 1); await sleep(900); await shot('r_' + art + '_platt'); }
      setze(f, o.x + 40, o.z + 40, 0);
    }
    await css(true);
  }

  if (NUR.includes('lampe')) {
    await css(false); await A.ev('__z3d.kameraFrei = false'); const o = offenerPlatz(15); stelle(o.x, o.z);
    la.inv.hinzu('pistole', 1); await A.ev('__z3d.tagNacht.festsetzen(1)');
    for (const [name, ego, pitch] of [['l_ego', true, 0.05], ['l_ego_boden', true, 0.45], ['l_dritte', false, 0.22]]) {
      await A.ev(`(() => { const z = __z3d; if ((z.einst.kamera === 'ego') !== ${ego}) z.kameraUmschalten(); z.steuerung.yaw = 0; z.steuerung.pitch = ${pitch}; })()`);
      la.lampe = true; await sleep(2200); await shot(name);
    }
    // vor einer Hauswand: nächstes Haus in der Nähe, Spieler 3 m davor
    const wand = (() => { for (let d = 3; d < 60; d += 0.5) for (let a = 0; a < 16; a++) { const w = a / 16 * Math.PI * 2, x = o.x + Math.sin(w) * d, z = o.z + Math.cos(w) * d; if (welt.innen.hausAn(x, z) >= 0) { const bx = x - Math.sin(w) * 2.5, bz = z - Math.cos(w) * 2.5; if (!welt.kollision.blockiert(bx, bz, 0.5)) return { x: bx, z: bz, w }; } } return null; })();
    if (wand) { stelle(wand.x, wand.z, wand.w); await A.ev(`(() => { const z = __z3d; if (z.einst.kamera !== 'ego') z.kameraUmschalten(); z.steuerung.yaw = ${wand.w - Math.PI}; z.steuerung.pitch = 0.02; })()`); await sleep(2500); await shot('l_wand'); }
    // Blick von der Seite auf die eigene Lampe (so sieht man sie bei Mitspielern)
    stelle(o.x, o.z, Math.PI / 2); await A.ev("(() => { const z = __z3d; if (z.einst.kamera === 'ego') z.kameraUmschalten(); z.steuerung.yaw = -Math.PI / 2; })()"); await sleep(1200);
    const y = gy(o.x, o.z); await kamera([o.x + 6, y + 3.5, o.z + 12], [o.x + 7, y + 0.5, o.z]); await sleep(900); await shot('l_von_der_seite');
    la.lampe = false; await A.ev('__z3d.kameraFrei = false'); await css(true);
  }

  if (NUR.includes('rauch')) {
    await css(false); await A.ev("__z3d.tagNacht.festsetzen(15); if (__z3d.einst.kamera === 'ego') __z3d.kameraUmschalten()");
    const leo = r.fahr.liste.find(f => f.art === 'leopard'), auto = r.fahr.liste.find(f => f.art === 'opel');
    const setze = (f, x, z, w) => { f.x = x; f.z = z; f.w = w; f.turm = w; f.v = 0; welt.kollision.hind.versetze(f.k, x, z, w); r.fahr.aktivieren(f); };
    const o = offenerPlatz(15), y = gy(o.x, o.z);
    setze(leo, o.x, o.z - 11, 0); setze(auto, o.x - 0.5, o.z + 9, 1.2); stelle(o.x + 3.2, o.z - 12); await sleep(1500); r.fahr.einsteigen(id, leo.k);
    await A.warteBis('__z3d.fahrK.drin', 10000); await sleep(800);
    await A.ev(`__z3d.fahrK.festesZiel = [${auto.x}, ${y + 0.7}, ${auto.z}]`); const t = zielWinkel(leo, y, [auto.x, y + 0.7, auto.z]); for (let i = 0; i < 80 && Math.abs(Math.atan2(Math.sin(leo.turm - t.turm), Math.cos(leo.turm - t.turm))) > 0.02; i++) await sleep(150);
    await sleep(700); await kamera([o.x + 15, y + 5, o.z - 6], [o.x, y + 1.8, o.z]); await sleep(500);
    const prog = () => A.ev('__z3d.szene.renderer.info.programs.length'), vorher = await prog();
    await A.ev('__z3d.steuerung.feuer = true'); await A.warteBis('__z3d.fahrK.zaehler.schuss >= 1', 10000); await A.ev('__z3d.steuerung.feuer = false');
    await sleep(150); await shot('k1_rauch_sofort'); await sleep(700); await shot('k2_rauch_1s'); await sleep(2200); await shot('k3_rauch_3s'); console.log('Rauch', JSON.stringify(await messen()), 'Programme vorher', vorher, 'nachher', await prog(), 'Teilchen', await A.ev('__z3d.fahrK.rauch.pool.aktiv()'));
    await kamera([o.x + 6, y + 1.6, o.z - 2], [o.x, y + 1, o.z - 4]); await sleep(300); await shot('k4_rauch_nah');
    await A.ev('__z3d.fahrK.festesZiel = null; __z3d.kameraFrei = false'); await css(true);
  }
  console.log('Fehler im Browser:', A.fehler.length ? A.fehler.slice(0, 6) : 'keine');
  await A.schliessen();
} finally { chrome.beenden(); await server.gracefullyShutdown(false).catch(() => {}); }
process.exit(0);

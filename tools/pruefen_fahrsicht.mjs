// Prüfwerkzeug Fahrsicht und Gras: jedes Fahrzeug auf einer freien Fläche (Autos als Marken 6 und 20 m voraus), Bilder in Ego- und Außensicht samt Rück- und
// Seitenblick; misst, ob die Kamera im eigenen Modell steckt und bis wohin der Boden vor dem Fahrzeug verdeckt ist. Dazu feste Grasansichten.
// Aufruf:  node tools/pruefen_fahrsicht.mjs [autos|gras]   Umgebung: SICHT_DIR (Bildordner), ZUSATZ (vorher|nachher), PORT (Vorgabe 2641, Chrome PORT+20),
// NUR (Fahrzeugarten mit Komma).
import fs from 'node:fs';
import path from 'node:path';
import { chromeStarten, tabOeffnen } from './cdp.mjs';
import { starte } from '../zombi3d/server/index.mjs';
import { SpielRaum } from '../zombi3d/server/raum.mjs';

const MODUS = process.argv[2] || 'autos', DIR = process.env.SICHT_DIR || path.join(import.meta.dirname, '../../zombi3d-quellen/pruefbilder-fahrsicht'), ZUSATZ = process.env.ZUSATZ || 'nachher';
const PORT = +(process.env.PORT || 2641), NUR = process.env.NUR?.split(',') ?? null, sleep = ms => new Promise(r => setTimeout(r, ms));
fs.mkdirSync(DIR, { recursive: true });
const server = await starte({ port: PORT, leise: true, optionen: { zombies_grund: 0, zombies_je_spieler: 0, horde_je_spieler: 0, zeit_start: 13, zeit_anhalten: true, fahr_schluessel: false } });
const chrome = await chromeStarten({ port: PORT + 20 });
try {
  const A = await tabOeffnen(chrome.port, `http://127.0.0.1:${PORT}/index.html?auto=1&name=Pia&sprache=aus`);
  if (!await A.warteBis('window.__bereit === true && !!window.__z3d.netz.id && !!window.__z3d.fahrK', 300000)) throw new Error('Spiel startet nicht ' + JSON.stringify(A.fehler.slice(0, 4)));
  const id = await A.ev('__z3d.netz.id'), raum = [...SpielRaum.alle].find(r => r.lauf.has(id)), l = raum.lauf.get(id), welt = raum.welt, kol = welt.kollision;
  raum.zombies.nachschubAn = false; raum.zombies.liste.clear(); l.schutzT = 1e9;
  await A.ev("__z3d.szene.qualitaetSetzen('mittel')"); await A.warteBis('__z3d.fps > 1', 120000);
  const frames = (n = 4) => A.ev(`(async () => { for (let i = 0; i < ${n}; i++) await new Promise(r => requestAnimationFrame(r)); return 1; })()`);
  const shot = n => A.shot(path.join(DIR, n + '.png'));
  const kamera = art => A.ev(`(() => { if (__z3d.einst.kamera !== '${art}') __z3d.kameraUmschalten(); return __z3d.einst.kamera; })()`);
  if (MODUS === 'gras') {
    // feste Ansichten allein aus Bodenraster und Bäumen (unabhängig von pflanzen.json, also vorher und nachher gleich)
    const boden = new Uint8Array(fs.readFileSync(new URL('../zombi3d/client/welt/boden.bin', import.meta.url))), baeume = JSON.parse(fs.readFileSync(new URL('../zombi3d/client/welt/baeume.json', import.meta.url)));
    const anteil = (x, z) => { let n = 0, g = 0; for (let a = -10; a <= 10; a++) for (let b = -10; b <= 10; b++) { if (a * a + b * b > 100) continue; n++; const i = Math.floor(x + a + 250), j = Math.floor(z + b + 250); const v = boden[j * 500 + i]; if (v === 0 || v === 3) g++; } return g / n; };
    const baum = (x, z) => Math.min(...baeume.map(([bx, bz]) => Math.hypot(bx - x, bz - z)));
    const suche = test => { for (let r = 0; r < 220; r += 3) for (let a = 0; a < 64; a++) { const x = Math.round(Math.sin(a / 64 * 2 * Math.PI) * r), z = Math.round(Math.cos(a / 64 * 2 * Math.PI) * r); if (!kol.blockiert(x, z, 1.5) && welt.innen.hausAn(x, z) < 0 && test(x, z)) return { x, z }; } return null; };
    const orte = {
      wiese: suche((x, z) => anteil(x, z) >= 0.97 && baum(x, z) > 14),
      baeume: suche((x, z) => anteil(x, z) >= 0.6 && baum(x, z) > 2 && baum(x, z) < 3.5 && baeume.filter(([bx, bz]) => Math.hypot(bx - x, bz - z) < 12).length >= 3),
      garten: suche((x, z) => { const a = anteil(x, z); return a > 0.4 && a < 0.65 && baum(x, z) > 7; }),
    };
    console.log('Orte', JSON.stringify(orte));
    await kamera('dritte');
    for (const [name, o] of Object.entries(orte)) {
      if (!o) continue; l.x = o.x; l.z = o.z; l.ebene = 0; l.queue.length = 0;
      await A.warteBis(`Math.hypot(__z3d.netz.vor.x - ${o.x}, __z3d.netz.vor.z - ${o.z}) < 1.5`, 15000);
      await A.ev(`(() => { const s = __z3d.steuerung; s.yaw = 0.7; s.pitch = 0.42; s.abstand = 10; })()`); await sleep(3500); await frames(6); await shot(`gras_${name}_${ZUSATZ}`);
    }
  } else {
    // freie Fläche mit langer Sicht: Mitte (x, z) und Richtung w
    let platz = null;
    for (let r = 0; r < 200 && !platz; r += 5) for (let a = 0; a < 48 && !platz; a++) {
      const x = Math.sin(a / 48 * 2 * Math.PI) * r, z = Math.cos(a / 48 * 2 * Math.PI) * r; if (kol.blockiert(x, z, 7)) continue;
      for (let i = 0; i < 16 && !platz; i++) {
        const w = i / 16 * 2 * Math.PI, ux = Math.sin(w), uz = Math.cos(w);
        const frei = [-4, 0, 4].every(q => kol.sichtfrei(x - ux * 16 + uz * q, z - uz * 16 - ux * q, x + ux * 40 + uz * q, z + uz * 40 - ux * q)) && [-12, -6, 0, 6, 12, 18, 24, 30].every(s => !kol.blockiert(x + ux * s, z + uz * s, 3.5));
        if (frei) platz = { x, z, w };
      }
    }
    console.log('Platz', JSON.stringify(platz));
    const setze = (f, x, z, w) => { f.x = x; f.z = z; f.w = w; f.turm = w; f.v = 0; kol.hind.versetze(f.k, x, z, w); raum.fahr.aktivieren(f); };
    const arten = [...new Set(raum.fahr.liste.filter(f => f.klasse).map(f => f.art))].filter(a => !NUR || NUR.includes(a));
    const { x, z, w } = platz, ux = Math.sin(w), uz = Math.cos(w), werte = {};
    for (const art of arten) {
      const f = raum.fahr.liste.find(f => f.art === art), alt = [f.x, f.z, f.w];
      // Marken: zwei Autos quer, 6 und 20 m vor der Front
      const marken = raum.fahr.liste.filter(m => (m.art === 'opel' || m.art === 'limousine') && m !== f).slice(0, 2), altM = marken.map(m => [m.x, m.z, m.w]);
      [[6, 3.2], [20, -2.5]].forEach(([d, q], i) => { const s = f.l / 2 + d + 1; setze(marken[i], x + ux * s + uz * q, z + uz * s - ux * q, w + Math.PI / 2); });
      setze(f, x, z, w); l.x = x + uz * (f.b / 2 + 0.9); l.z = z - ux * (f.b / 2 + 0.9); l.queue.length = 0; l.ebene = 0;
      await sleep(300); if (!raum.fahr.einsteigen(id, f.k)) throw new Error('Einsteigen ' + art);
      if (!await A.warteBis(`__z3d.fahrK.drin && __z3d.fahrK.eig?.k === ${f.k}`, 15000)) throw new Error('nicht drin ' + art);
      const m = werte[art] = {};
      for (const [sicht, blick] of [['ego', 0], ['dritte', 0], ['ego', 90], ['ego', 180]]) {
        if (ZUSATZ === 'vorher' && blick) continue;
        await kamera(sicht);
        await A.ev(`(() => { const s = __z3d.steuerung; s.yaw = ${w + Math.PI - blick * Math.PI / 180}; s.pitch = 0.28; s.abstand = 7; s.drehT = performance.now(); })()`); await sleep(sicht === 'dritte' ? 1500 : 900); await frames(4);
        const name = sicht === 'dritte' ? 'aussen' : blick ? 'ego' + blick : 'ego';
        await shot(`${art}_${name}_${ZUSATZ}`);
        m[name] = await A.ev(`(async () => { const T = await import('/lib/three.module.js'), z = __z3d, f = z.fahrK.eig, o = z.fahrK.dar.objekt(f.k), cam = z.szene.kamera; o.g.updateMatrixWorld(true); cam.updateMatrixWorld(true);
          const netze = []; o.g.traverseVisible(q => { if (q.isMesh) netze.push(q); }); const kiste = new T.Box3(); for (const q of netze) kiste.expandByObject(q);
          const ray = new T.Raycaster(), L = ${f.l}, ux = Math.sin(f.w), uz = Math.cos(f.w); let verdeckt = 0;
          for (let d = 0.5; d <= 60; d += 0.5) { const s = L / 2 + d, p = new T.Vector3(f.x + ux * s, z.gelaende.terrainAn(f.x + ux * s, f.z + uz * s) + 0.05, f.z + uz * s), r = p.clone().sub(cam.position), n = r.length(); ray.set(cam.position, r.normalize()); ray.far = n; if (ray.intersectObjects(netze, false).length) verdeckt = d; }
          // Modellmaße im Fahrzeugrahmen (Breite × Länge; die Tabelle gemeinsam/fahrzeuge.mjs weicht bei der Breite teils ab)
          const alt = o.g.rotation.clone(); o.g.rotation.set(0, 0, 0); o.g.updateMatrixWorld(true); const lok = new T.Box3(); for (const q of netze) lok.expandByObject(q); const modellB = +(2 * Math.max(lok.max.x - o.g.position.x, o.g.position.x - lok.min.x)).toFixed(2), modellL = +(lok.max.z - lok.min.z).toFixed(2); o.g.rotation.copy(alt); o.g.updateMatrixWorld(true);
          const rel = cam.position.clone().sub(new T.Vector3(f.x, z.gelaende.terrainAn(f.x, f.z), f.z));
          // trifft der Blick selbst (Bildmitte und Raster) das eigene Fahrzeug? Anteil der Bildfläche
          let eigen = 0, alle = 0; for (let a = -0.9; a <= 0.9; a += 0.2) for (let b = -0.9; b <= 0.9; b += 0.2) { ray.setFromCamera(new T.Vector2(a, b), cam); ray.far = 200; alle++; if (ray.intersectObjects(netze, false).length) eigen++; }
          return { modellB, modellL, vorn: +(rel.x * ux + rel.z * uz).toFixed(2), hoch: +rel.y.toFixed(2), modellH: +(kiste.max.y - z.gelaende.terrainAn(f.x, f.z)).toFixed(2), verdeckt, bildEigen: Math.round(eigen / alle * 100) }; })()`);
      }
      raum.fahr.aussteigen(id); await A.warteBis('!__z3d.fahrK.drin', 8000);
      setze(f, ...alt); marken.forEach((mm, i) => setze(mm, ...altM[i]));
      console.log(art, JSON.stringify(m));
    }
    fs.writeFileSync(path.join(DIR, `werte_${ZUSATZ}.json`), JSON.stringify(werte, null, 1));
  }
  console.log('Fehler:', JSON.stringify(A.fehler.slice(0, 8)));
} catch (e) { console.error(e); process.exitCode = 1; }
finally { chrome.beenden(); await server.gracefullyShutdown?.(false).catch(() => {}); process.exit(); }

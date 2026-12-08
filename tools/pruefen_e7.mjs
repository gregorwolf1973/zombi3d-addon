// Sichtprüfung E7 (weitere Fahrzeuge, drehende Räder, laufende Ketten): je Fahrzeug ein Bild stehend und eins in der Kurvenfahrt (freie Kamera von schräg vorn),
// dazu Messwerte (Raddrehung, Lenkeinschlag, Kettenversatz, Zeichenaufrufe). Aufruf: node tools/pruefen_e7.mjs [art …]
// (Server im selben Prozess auf PORT, Vorgabe 2711; eigener Chrome auf CDP, Vorgabe 9711; Bilder nach BILDER oder bilder_e7/)
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { chromeStarten, tabOeffnen } from './cdp.mjs';
import { starte } from '../zombi3d/server/index.mjs';
import { SpielRaum } from '../zombi3d/server/raum.mjs';
import { fahrzeugFrei } from '../zombi3d/gemeinsam/fahren.mjs';

const hier = path.dirname(fileURLToPath(import.meta.url));
const DIR = process.env.BILDER || path.join(hier, '..', 'bilder_e7'); fs.mkdirSync(DIR, { recursive: true });
const PORT = Number(process.env.PORT || 2711), CDP = Number(process.env.CDP || 9711), sleep = ms => new Promise(r => setTimeout(r, ms));
const ARTEN = process.argv.slice(2).length ? process.argv.slice(2) : ['bus', 'iveco', 'sprinter', 'feuerwehr', 'rtw', 'passat', 'unimog', 'leopard', 'marder'];
const server = await starte({ port: PORT, leise: true, optionen: { zombies_grund: 0, zombies_je_spieler: 0, horde_je_spieler: 0, fahr_schluessel: false } });
const chrome = await chromeStarten({ port: CDP });
const m = {};
try {
  const A = await tabOeffnen(chrome.port, `http://127.0.0.1:${PORT}/?auto&name=Fahrer&sprache=aus`);
  if (!await A.warteBis('window.__z3d?.wk && !!__z3d.netz.id && !!__z3d.fahrK', 240000)) throw new Error('Spiel startet nicht: ' + JSON.stringify(A.fehler.slice(0, 5)));
  const id = await A.ev('__z3d.netz.id'), r = [...SpielRaum.alle].find(q => q.lauf.has(id)), l = r.lauf.get(id), kol = r.welt.kollision, gel = r.welt.gelaende;
  r.zombies.nachschubAn = false; r.zombies.liste.clear(); l.schutzT = 99999;
  await A.ev("__z3d.szene.qualitaetSetzen('mittel')"); await A.warteBis('__z3d.fps > 1', 120000);
  m.aufrufeGeparkt = await A.ev('__z3d.szene.renderer.info.render.calls'); m.instanzNetze = await A.ev('__z3d.fahrK.weltobjekte.meshes.length');
  const frames = (n = 3) => A.ev(`(async () => { for (let i = 0; i < ${n}; i++) await new Promise(r => requestAnimationFrame(r)); return 1; })()`);
  const shot = async n => { await frames(); await A.shot(path.join(DIR, n + '.png')); };
  const taste = (code, art = 'keydown') => A.ev(`dispatchEvent(new KeyboardEvent('${art}', { code: '${code}', bubbles: true }))`);
  // freie Kamera: schräg vorn-links neben dem Fahrzeug (Lage aus der Darstellung des Clients)
  const kamera = (k, vor, seit, hoch, fov = 45) => A.ev(`(() => { const z = __z3d, c = z.szene.kamera, f = z.fahrK.liste.find(f => f.k === ${k}) ?? z.fahrNetz.lage(${k}), o = z.fahrK.dar.objekt(${k}), y = o?.y ?? 0, sx = Math.sin(f.w), sz = Math.cos(f.w);
    z.kameraFrei = true; c.fov = ${fov}; c.updateProjectionMatrix(); c.position.set(f.x + sx * ${vor} + sz * ${seit}, y + ${hoch}, f.z + sz * ${vor} - sx * ${seit}); c.lookAt(f.x, y + 1.1, f.z); })()`);
  // ebener, freier Platz: 60 m geradeaus und Platz zum Kurven
  let P = null;
  for (let i = -180; i <= 180 && !P; i += 6) for (let j = -180; j <= 120; j += 6) {
    let ok = true; for (let s = -6; s <= 60 && ok; s += 3) ok = !kol.blockiert(i, j + s, 9) && Math.abs(gel.terrainAn(i, j + s) - gel.terrainAn(i, j)) < 1.2;
    if (ok) { P = { x: i, z: j }; break; }
  }
  if (!P) throw new Error('kein freier Platz'); m.platz = P;
  const setze = (f, x, z, w) => { f.x = x; f.z = z; f.w = w; f.turm = w; f.rohr = 0; f.v = 0; f.lenk = 0; kol.hind.versetze(f.k, x, z, w); r.fahr.aktivieren(f); };
  const rad = k => A.ev(`(() => { const o = __z3d.fahrK.dar.objekt(${k}); return o ? { raeder: o.raeder.map(r => [r.n.name, +r.r.toFixed(2), +r.n.rotation.x.toFixed(2), +r.n.rotation.y.toFixed(2)]), ketten: o.ketten.map(k => [k.seite, +k.lauf.toFixed(3)]) } : null; })()`);
  for (const art of ARTEN) {
    const f = r.fahr.liste.find(g => g.art === art); if (!f) { m[art] = 'fehlt in der Welt'; continue; }
    const e = m[art] = { klasse: f.klasse };
    setze(f, P.x, P.z, 0); e.frei = fahrzeugFrei(kol, art, f.k, P.x, P.z, 0);
    const p = r.fahr.platzNeben(f); l.x = p.x; l.z = p.z; l.queue.length = 0; await sleep(700);
    await A.ev(`__z3d.fahrNetz.einsteigen(${f.k})`); for (let i = 0; i < 40 && l.fz !== f.k; i++) await sleep(100);
    if (l.fz !== f.k) { e.fehler = 'nicht eingestiegen'; continue; }
    await A.warteBis('!!__z3d.fahrK.eig', 10000); await sleep(900);
    const L = f.l;
    await kamera(f.k, L * 0.95, L * 0.75 + 2, 2.2 + L * 0.12); await sleep(400); await shot(art + '_1_steht');
    e.steht = await rad(f.k);
    await A.ev('__z3d.kameraFrei = false'); await taste('KeyW'); await sleep(2600); await taste('KeyD'); await sleep(700);
    await kamera(f.k, L * 0.95 + 6, -(L * 0.75 + 2), 2.0 + L * 0.1); await frames(2); await kamera(f.k, L * 0.95 + 6, -(L * 0.75 + 2), 2.0 + L * 0.1); await shot(art + '_2_faehrt');
    e.faehrt = await rad(f.k); e.kmh = Math.round(f.v * 3.6); e.aufrufe = await A.ev('__z3d.szene.renderer.info.render.calls');
    await A.ev('__z3d.kameraFrei = false'); await taste('KeyW', 'keyup'); await taste('KeyD', 'keyup');
    if (f.klasse === 'panzer') {   // auf der Stelle drehen: Ketten gegenläufig
      await taste('Space'); await sleep(2500); await taste('Space', 'keyup'); const a = (await rad(f.k)).ketten;
      await taste('KeyA'); await sleep(1500); const b = (await rad(f.k)).ketten; await kamera(f.k, L * 0.9, L * 0.7 + 2, 2.6); await shot(art + '_3_dreht'); await A.ev('__z3d.kameraFrei = false'); await taste('KeyA', 'keyup');
      e.drehtStand = { vorher: a, nachher: b };
    }
    await sleep(300); r.fahr.aussteigen(id); f.v = 0; await sleep(500);
    setze(f, r.welt.autos[f.k].x, r.welt.autos[f.k].z, r.welt.autos[f.k].w);   // zurück auf den Parkplatz
    await sleep(300);
  }
  m.programme = await A.ev('__z3d.szene.renderer.info.programs.length'); m.fehler = A.fehler.slice(0, 8);
} catch (e) { m.abbruch = String(e.stack ?? e); }
finally { chrome.beenden(); await server.gracefullyShutdown(false).catch(() => {}); }
fs.writeFileSync(path.join(DIR, 'messung.json'), JSON.stringify(m, null, 1));
console.log(JSON.stringify(m, null, 1));
process.exit(0);

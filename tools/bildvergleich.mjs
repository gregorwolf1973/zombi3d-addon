// 23.12.2026 Bildlast an festen Blickpunkten zählen: Zeichenaufrufe und Dreiecke je Herkunft (Welt, Schatten, sonst), dazu die Bildzeit. Vergleicht Versionen: WURZEL zeigt auf eine andere Arbeitskopie.
// Aufruf: WURZEL=<Arbeitskopie> PORT=2910 STUFE=ultra node tools/bildvergleich.mjs <aus.json>   PARAM='&eigen=…' ZEIT=1 misst zusätzlich die Bildzeit, BILD=<Ordner> speichert Bilder, TRUPPEN=1 mit Soldaten
import fs from 'node:fs'; import path from 'node:path'; import { fileURLToPath } from 'node:url'; import { chromeStarten, tabOeffnen } from './cdp.mjs';
const WURZEL = process.env.WURZEL || path.join(path.dirname(fileURLToPath(import.meta.url)), '..'), sleep = ms => new Promise(r => setTimeout(r, ms)), PORT = +(process.env.PORT || 2910), st = process.env.STUFE || 'ultra';
const { starte } = await import(path.join(WURZEL, 'zombi3d/server/index.mjs')), { SpielRaum } = await import(path.join(WURZEL, 'zombi3d/server/raum.mjs'));
const ORTE = JSON.parse(process.env.ORTE || '[["ost","300,-75,1.2"],["ost2","350,-75,-2"],["mitte","175,0,0.5"],["nord","250,-280,2.6"],["west","-350,220,-0.8"]]');   // Name, x, z, Blickwinkel: Gregors Kampforte laut [leistung]-Zeilen
let einstellungsDatei = null; if (process.env.KARTE) { einstellungsDatei = path.join(fs.mkdtempSync(path.join(process.env.TMPDIR || '/tmp', 'bildvergleich-')), 'einstellungen.json'); fs.writeFileSync(einstellungsDatei, JSON.stringify({ level: process.env.KARTE, spielart: { art: 'gefecht' }, bots: { anzahl: 0 }, menschen: { anzahl: 0 } })); }   // KARTE=koenigsdorf
const server = await starte({ port: PORT, leise: true, vorrat: false, ...(einstellungsDatei ? { einstellungsDatei } : {}), optionen: { bots: 0, zombies_grund: 0, zombies_je_spieler: 0, horde_je_spieler: 0, menschen: 0, spielart: 'gefecht' } });
const chrome = await chromeStarten({ port: PORT + 1000, groesse: '1920,1080', flags: ['--disable-frame-rate-limit', '--disable-gpu-vsync'] }), erg = {};
try {
  const A = await tabOeffnen(chrome.port, `http://127.0.0.1:${PORT}/index.html?auto=1&name=mess&figur=susi&sprache=aus&wetter=aus&qualitaet=${st}${process.env.PARAM || ''}`, { breite: 1920, hoehe: 1080 });
  if (!await A.warteBis('window.__bereit === true && !!window.__z3d?.netz?.id', 240000)) throw new Error('nicht bereit');
  const id = await A.ev('__z3d.netz.id'), r = [...SpielRaum.alle].find(q => q.lauf.has(id)), la = r.lauf.get(id); la.schutzT = 1e9; la.suUnsterblich = true;
  if (!process.env.TRUPPEN) { r.einst.truppen.grund = 0; r.einst.truppen.jeSpieler = 0; r.gegner.t = 1e9; }
  await A.ev('__z3d.tagNacht.festsetzen(11)');
  // SOLDATEN=24: stillstehende Soldaten beider Seiten, 12–90 m vor der Kamera (KI steht), damit das Bild vergleichbar bleibt
  const { ZOMBIE_TYPEN } = await import(path.join(WURZEL, 'zombi3d/gemeinsam/regeln.mjs')), { GEGNER } = await import(path.join(WURZEL, 'zombi3d/gemeinsam/gegner.mjs')), zahl = +(process.env.SOLDATEN || 0), arten = Object.keys(GEGNER).filter(a => ZOMBIE_TYPEN.includes(a));
  const [nah, weit] = (process.env.ABSTAND || '12,90').split(',').map(Number);   // ABSTAND=3,9: Nahaufnahme
  if (zahl) { r.zombies.schritt = () => {}; r.gegner.schritt = () => {}; r.zombies.nachschubAn = false; }
  const stellen = (x, z, w) => { r.zombies.liste.clear(); for (let i = 0; i < zahl; i++) { const d = nah + (weit - nah) * i / zahl, a = w + Math.sin(i * 2.4) * 0.45, px = x + Math.sin(a) * d, pz = z + Math.cos(a) * d; const s = r.zombies.spawn(px, pz, ZOMBIE_TYPEN.indexOf(arten[i % arten.length]), 0, {}, 0); if (s) s.seite = GEGNER[arten[i % arten.length]].seite ?? 'n'; } };
  for (const [name, wo] of ORTE) {
    const [x, z, w] = wo.split(',').map(Number); la.x = x; la.z = z; la.blick = w; la.queue.length = 0; if (zahl) stellen(x, z, w);
    const stelle = `(() => { const T = __z3d, k = T.szene.kamera, y = T.gelaende.hoeheAn(${x}, ${z}, 0) + 1.7; T.kameraFrei = true; k.position.set(${x}, y, ${z}); k.lookAt(${x} + Math.sin(${w}) * 50, y + 1, ${z} + Math.cos(${w}) * 50); })()`;
    await A.ev(stelle); let vor = -1; for (let i = 0; i < 14; i++) { await sleep(1000); await A.ev(stelle); const n = await A.ev('__z3d.szene.renderer.info.memory.geometries'); if (n === vor && i > 4) break; vor = n; }
    const e = await A.ev(`(async () => { const R = __z3d.szene.renderer, S = __z3d.szene.scene, alt = R.renderBufferDirect, L = [], K = __z3d.szene.kamera;
      await new Promise(r => requestAnimationFrame(() => requestAnimationFrame(r))); R.renderBufferDirect = function (cam, sc, geo, mat, o, g) { L.push([cam, mat, o, geo, g]); return alt.call(this, cam, sc, geo, mat, o, g); };
      let n0 = 0; for (let i = 0; i < 6 && !(n0 = L.length); i++) await new Promise(r => requestAnimationFrame(r)); await new Promise(r => setTimeout(r, 0)); L.length = 0; const B = 6;   // über 6 Bilder (die Schattenstaffeln wechseln sich ab), unten geteilt
      for (let i = 0; i < B; i++) await new Promise(r => requestAnimationFrame(() => setTimeout(r, 0))); R.renderBufferDirect = alt;
      const nenne = o => { const k = []; for (let p = o; p && p !== S; p = p.parent) k.unshift((p.name || p.type).replace(/[0-9_-]+$/, '') + (Object.keys(p.userData).length ? '{' + Object.keys(p.userData).slice(0, 2) + '}' : '')); return k.slice(0, 2).join('>'); };
      const g1 = {}; let c = 0, d = 0; const teil = { welt: [0, 0], schatten: [0, 0], sonst: [0, 0] };
      for (const [cam, mat, o, geo, g] of L) { const art = cam === K ? 'welt' : cam.isOrthographicCamera && o.isMesh && (mat.isMeshDepthMaterial || /depth/i.test(mat.type)) ? 'schatten' : 'sonst', n = (g ? g.count : (geo.index ?? geo.attributes.position).count) / 3 * (o.isInstancedMesh ? o.count : 1);
        c++; d += n; teil[art][0]++; teil[art][1] += n; const q = g1[art + ' ' + nenne(o) + ' ' + (art === 'schatten' ? [].concat(o.material)[0] : mat).type.replace(/Mesh|Material/g, '') + ' ' + ([].concat(o.material)[0].name || [].concat(o.material)[0].map?.name || '') + (o.name ? '' : ' ecken' + geo.attributes.position.count) + (o.isInstancedMesh ? ' ×' + (o.count > 99 ? '100+' : o.count > 9 ? '10+' : '1+') : '')] ??= [0, 0]; q[0]++; q[1] += Math.round(n); }
      c = Math.round(c / B); d /= B; for (const q of Object.values(teil)) { q[0] = Math.round(q[0] / B); q[1] /= B; } for (const q of Object.values(g1)) { q[0] = +(q[0] / B).toFixed(1); q[1] = Math.round(q[1] / B); }
      return { aufrufe: c, dreiecke: Math.round(d), teil, gruppen: g1, geo: R.info.memory.geometries, tex: R.info.memory.textures }; })()`);
    // ms = Bildabstand (Median), js = davon Rechenzeit des Spiels im Hauptprogramm: js ≈ ms heißt, der Prozessor bremst (Zeichenaufrufe), js deutlich kleiner die Grafikkarte
    if (process.env.ZEIT) { Object.assign(e, await A.ev(`(async () => { const l = [], js = [], alt = window.requestAnimationFrame; let summe = 0; window.requestAnimationFrame = f => alt.call(window, z => { const t0 = performance.now(); f(z); summe += performance.now() - t0; });
      await new Promise(r => alt.call(window, r)); await new Promise(r => alt.call(window, r)); let t = performance.now(); summe = 0;
      for (let i = 0; i < 90; i++) { await new Promise(r => alt.call(window, r)); const n = performance.now(); l.push(n - t); js.push(summe); summe = 0; t = n; } window.requestAnimationFrame = alt; const m = q => { q.sort((a, b) => a - b); return +q[45].toFixed(1); }; return { ms: m(l), js: m(js) }; })()`)); console.log(`${name.padEnd(6)} ${e.ms} ms je Bild, davon Prozessor ${e.js}`); }
    // PROFIL=<Ordner>: Rechenprofil des Hauptprogramms über 5 s je Ort; SKRIPT=<Datei>: Ausdruck in der Seite auswerten und ausgeben
    if (process.env.PROFIL) { fs.mkdirSync(process.env.PROFIL, { recursive: true }); await A.rufe('Profiler.enable'); await A.rufe('Profiler.setSamplingInterval', { interval: 500 }); await A.rufe('Profiler.start'); await sleep(5000); const { profile } = (await A.rufe('Profiler.stop')).result; fs.writeFileSync(path.join(process.env.PROFIL, `${name}.cpuprofile`), JSON.stringify(profile)); }
    if (process.env.SKRIPT) console.log(await A.ev(fs.readFileSync(process.env.SKRIPT, 'utf8')));
    if (process.env.BILD) { fs.mkdirSync(process.env.BILD, { recursive: true }); await A.shot(path.join(process.env.BILD, `${name}.png`)); }
    erg[name] = e; const m = v => (v / 1e6).toFixed(1); console.log(`${name.padEnd(6)} Aufrufe ${e.aufrufe} (Welt ${e.teil.welt[0]}, Schatten ${e.teil.schatten[0]}, sonst ${e.teil.sonst[0]})  Dreiecke ${m(e.dreiecke)} Mio. (${m(e.teil.welt[1])} / ${m(e.teil.schatten[1])} / ${m(e.teil.sonst[1])})  geo ${e.geo} tex ${e.tex}${e.ms ? `  ${e.ms} ms/Bild` : ''}`);
  }
  if (process.argv[2]) fs.writeFileSync(process.argv[2], JSON.stringify(erg));
} catch (x) { console.log('FEHLER', x?.stack ?? x); process.exitCode = 1; } finally { chrome.beenden(); await server.gracefullyShutdown?.(false).catch(() => {}); process.exit(); }

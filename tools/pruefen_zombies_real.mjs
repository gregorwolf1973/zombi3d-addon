// Sichtprüfung und Messung der realistischen Zombies (0.37.0, Rocketbox-Figuren mit Zombiegesicht) im Spiel – abgeleitet von pruefen_menschen.mjs.
// Aufruf: node tools/pruefen_zombies_real.mjs [nah|spiel|bewegung|leistung …]   Bilder nach BILDER (Standard bilder_zombies_real/). WURZEL = anderer Arbeitsordner (Vergleich, nur „leistung“).
// ZOMBIES=comic misst mit den Comic-Zombies (typ 7–17) als Vorher-Stand. Server Port 2871 (PORT), Chrome Port +1000. DROSSEL=4 misst zusätzlich mit gebremstem Prozessor.
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { chromeStarten, tabOeffnen } from './cdp.mjs';

const hier = path.dirname(fileURLToPath(import.meta.url)), wurzel = process.env.WURZEL || path.join(hier, '..'), sleep = ms => new Promise(r => setTimeout(r, ms));
const TEILE = new Set(process.argv.slice(2).length ? process.argv.slice(2) : ['nah', 'spiel', 'bewegung', 'leistung']), PORT = +(process.env.PORT || 2871);
const DIR = process.env.BILDER || path.join(wurzel, 'bilder_zombies_real'); fs.mkdirSync(DIR, { recursive: true });
const laden = d => import(pathToFileURL(path.join(wurzel, d)).href);
const { starte } = await laden('zombi3d/server/index.mjs'), { SpielRaum } = await laden('zombi3d/server/raum.mjs'), { offenerPlatz } = await laden('zombi3d/tests/hilfe.mjs');
const R = await laden('zombi3d/gemeinsam/regeln.mjs'), M = await laden('zombi3d/gemeinsam/menschen.mjs');
const COMIC = process.env.ZOMBIES === 'comic';
const ARTEN = COMIC ? R.ZOMBIE_TYPEN_COMIC.filter(n => n !== 'zc_kriecher').map(n => R.ZOMBIE_TYPEN.indexOf(n)) : R.ZOMBIE_TYPEN_ZIVIL.map(n => R.ZOMBIE_TYPEN.indexOf(n));
const server = await starte({ port: PORT, leise: true, optionen: { zombies_grund: 0, zombies_je_spieler: 0, horde_je_spieler: 0 } });
const chrome = await chromeStarten({ port: PORT + 1000, flags: TEILE.has('leistung') ? ['--disable-gpu-vsync', '--disable-frame-rate-limit'] : [] });
const ergebnis = { gpu: chrome.gpu, arten: ARTEN.length }, fehler = [];
async function sitzung(fn, kopf = '') {
  const A = await tabOeffnen(chrome.port, `http://127.0.0.1:${PORT}/index.html?auto=1&name=susi&figur=susi${kopf}`);
  try {
    await A.warteBis('window.__bereit === true && !!window.__z3d.netz.id', 300000);
    const r = [...SpielRaum.alle].at(-1), la = r.lauf.get(await A.ev('__z3d.netz.id')), o = offenerPlatz(16);
    r.zombies.nachschubAn = false; r.zombies.liste.clear(); r.menschen.liste.clear(); r.verkehr.abraeumen(); la.schutzT = 1e9; la.lp = 100; la.x = o.x; la.z = o.z; la.blick = Math.PI;
    await A.ev("__z3d.szene.qualitaetSetzen('mittel')"); await A.rufe('Emulation.setDeviceMetricsOverride', { width: 1280, height: 720, deviceScaleFactor: 1, mobile: false });
    await A.warteBis('__z3d.fps > 1', 120000); await sleep(2500);
    const frames = (n = 3) => A.ev(`(async () => { for (let i = 0; i < ${n}; i++) await new Promise(r => requestAnimationFrame(r)); return 1; })()`);
    const p = await A.ev('(() => { const f = __z3d.eigene.gruppe.position; return { x: f.x, y: f.y, z: f.z }; })()');
    const frei = async (ziel, d, h, fov, zh = 1.0, seite = 0) => { await A.ev(`(() => { const T = __z3d, c = T.szene.kamera; T.festPunkt(); T.kameraFrei = true; const y = ${p.y};
      c.position.set(${ziel.x} + Math.sin(${seite}) * ${d}, y + ${h}, ${ziel.z} - Math.cos(${seite}) * ${d}); c.fov = ${fov}; c.updateProjectionMatrix(); c.lookAt(${ziel.x}, y + ${zh}, ${ziel.z}); })()`); await sleep(900); await frames(3); };
    await fn({ A, r, la, o, p, frames, frei });
    fehler.push(...A.fehler.filter(x => !/favicon/.test(x)).slice(0, 8));
  } finally { await A.schliessen(); }
}
const probe = (liste) => `__z3d.probeSetzen(${JSON.stringify(liste)})`;
try {
  if (TEILE.has('nah')) await sitzung(async ({ A, p, frames, frei }) => {
    // alle Figuren × Gesichter × Stufen: je Figur und Gesicht ein Bild mit zwei Zombies (leichte und schwere Körperstufe), Brustbild von vorn; Figur 10 hat nur Gesicht 2
    for (let person = +(process.env.AB || 0); person < +(process.env.BIS || 12); person++) for (const v of person === 9 ? [2] : [1, 2]) {
      const typ = R.ZOMBIE_TYPEN.indexOf('zr_' + M.MENSCH_ARTEN[person].name);
      const liste = [0, 1].map(i => ({ id: `n${person}_${v}_${i}`, typ, x: p.x + (0.5 - i) * 0.85, z: p.z + 7, blick: Math.PI, anim: 0, lp: 20 }));
      await A.ev(probe(liste)); await A.warteBis(`__z3d.zd.aktiv.size === 2 && [...__z3d.zd.aktiv.keys()].every(k => k.startsWith('n${person}_${v}_'))`, 60000); await sleep(400);
      await A.ev(`(() => { const zd = __z3d.zd; [...zd.aktiv.values()].forEach((f, i) => { f.look = { person: ${person}, farbe: 0, v: ${v}, st: i, k: 'x' }; zd.aussehenAnwenden(f); }); })()`);
      await frei({ x: p.x, z: p.z + 7 }, 1.35, 1.5, 60, 1.38); await A.ev('__z3d.vorspulen(0.3)'); await sleep(1300); await frames(3);
      await A.shot(path.join(DIR, `nah_${String(person + 1).padStart(2, '0')}_${M.MENSCH_ARTEN[person].name}_v${v}.png`));
    }
    await A.ev(probe(0));
  });
  if (TEILE.has('vorschau')) await sitzung(async ({ A, p, frames, frei }) => {
    // Vorschaubilder für die Verwaltung (modelle/vorschau/zr_*.webp, 192×240): eine Figur, Gesicht 1 (Figur 10: 2), leichte Stufe, Ruhehaltung, Tageslicht
    const sharp = (await import(pathToFileURL(path.join(wurzel, 'tools/node_modules/sharp/lib/index.js')).href)).default, ziel = path.join(wurzel, 'zombi3d/client/modelle/vorschau');
    for (let person = 0; person < 12; person++) {
      const typ = R.ZOMBIE_TYPEN.indexOf(R.ZOMBIE_TYPEN_ZIVIL[person]), id = 'v' + person;
      await A.ev(probe([{ id, typ, x: p.x, z: p.z + 7, blick: Math.PI + 0.45, anim: 0, lp: 20 }])); await A.warteBis(`[...__z3d.zd.aktiv.keys()].join() === '${id}'`, 60000); await sleep(400);
      await A.ev(`(() => { const zd = __z3d.zd, f = [...zd.aktiv.values()][0]; f.look = { person: ${person}, farbe: 0, v: ${person === 9 ? 2 : 1}, st: 0, k: 'x' }; zd.aussehenAnwenden(f); })()`);
      await frei({ x: p.x, z: p.z + 7 }, 3.1, 1.1, 60, 0.85); await A.ev('__z3d.vorspulen(0.1)'); await sleep(1200); await frames(3);
      const png = path.join(DIR, `vorschau_${person}.png`); await A.shot(png);
      await sharp(png).extract({ left: 496, top: 150, width: 288, height: 360 }).resize(192, 240).webp({ quality: 82 }).toFile(path.join(ziel, R.ZOMBIE_TYPEN_ZIVIL[person] + '.webp'));
    }
    await A.ev(probe(0));
  });
  if (TEILE.has('spiel')) await sitzung(async ({ A, p, frames, frei }) => {
    // Horde: 24 Zombies in zwei Reihen, Tag und Nacht, Spielkamera und freie Kamera
    const horde = n => Array.from({ length: n }, (_, i) => ({ id: 'h' + i, typ: ARTEN[(i * 5) % ARTEN.length], x: p.x + ((i * 53) % 13 - 6) * 0.9, z: p.z + 6 + Math.floor(i / 7) * 2.1 + ((i * 37) % 5) * 0.3, blick: Math.PI + ((i * 17) % 7 - 3) * 0.12, anim: [1, 1, 0, 2][i % 4], lp: 20 }));
    await A.ev(probe(horde(24))); await frei({ x: p.x, z: p.z + 7.5 }, 11, 2.6, 42, 0.9); await A.ev('__z3d.vorspulen(0.6)'); await sleep(900); await A.shot(path.join(DIR, 'spiel_horde_tag.png'));
    await frei({ x: p.x, z: p.z + 7.5 }, 6, 1.7, 40, 1.2); await A.shot(path.join(DIR, 'spiel_horde_nah_tag.png'));
    await A.ev("__z3d.tagNacht.festsetzen(23)"); await sleep(1500); await A.shot(path.join(DIR, 'spiel_horde_nah_nacht.png'));
    await frei({ x: p.x, z: p.z + 7.5 }, 11, 2.6, 42, 0.9); await A.shot(path.join(DIR, 'spiel_horde_nacht.png'));
    await A.ev("__z3d.tagNacht.festsetzen(13)");
    await A.ev(probe(0)); await A.ev('(() => { const T = __z3d; T.festLoesen(); T.kameraFrei = false; })()');
    await A.ev(probe(horde(16).map((z, i) => ({ ...z, z: p.z - 5 - (i % 8) * 1.8, x: p.x + ((i * 53) % 13 - 6) * 1.1, blick: (i * 1.3) % 6.28 })))); await sleep(2500); await frames(3); await A.shot(path.join(DIR, 'spiel_kamera.png'));
  });
  if (TEILE.has('bewegung')) await sitzung(async ({ A, p, frames, frei }) => {
    const T = R.ZOMBIE_TYPEN.indexOf('zr_mann_polo'), U = R.ZOMBIE_TYPEN.indexOf('zr_frau_pulli');
    const zeig = async (name, liste, wartet = 700, vor = 0.6, kam = [4.2, 1.2, 34, 0.9]) => { await A.ev(probe(liste)); await frei({ x: p.x, z: p.z + 5 }, kam[0], kam[1], kam[2], kam[3]); await A.ev(`__z3d.vorspulen(${vor})`); await sleep(wartet); await frames(2); await A.shot(path.join(DIR, `bew_${name}.png`)); };
    const paar = (anim, merkmal = 0, mehr = {}) => [T, U].map((t, i) => ({ id: 'b' + anim + '_' + merkmal + i, typ: t, x: p.x + (i - 0.5) * 1.6, z: p.z + 5, blick: Math.PI * 0.85, anim, lp: 20, merkmal, ...mehr }));
    for (const [name, anim, merkmal, wartet] of [['stehen', 0, 0], ['gehen', 1, 0], ['rennen', 2, 0], ['angreifen', 3, 0], ['treffer', 5, 0], ['sterben', 4, 0, 2600], ['liegen', 6, 0, 2000], ['aufstehen', 7, 0, 1500], ['ansatz', 8, 0], ['sprung', 9, 0], ['schrei', 10, 0],
      ['kriechen', 1, R.MERKMAL_KRIECHT], ['kriechen_tot', 4, R.MERKMAL_KRIECHT, 2600], ['geduckt', 1, R.MERKMAL_GEDUCKT], ['trommeln', 3, R.MERKMAL_TROMMELT]]) await zeig(name, paar(anim, merkmal), wartet ?? 700);
    ergebnis.clips = await A.ev('(() => { const f = [...__z3d.zd.aktiv.values()][0]; return f ? Object.keys(f.aktionen) : null; })()');
    await A.ev(probe(0));
  });
  if (TEILE.has('leistung')) await sitzung(async ({ A, p }) => {
    const messen = sek => A.ev(`(async () => { const d = [], i = __z3d.szene.renderer.info; let t = performance.now(), calls = 0, tris = 0, n = 0; const ende = t + ${sek} * 1000;
      await new Promise(ok => { const h = () => { const j = performance.now(); d.push(j - t); t = j; calls += i.render.calls; tris += i.render.triangles; n++; if (j > ende) ok(); else requestAnimationFrame(h); }; requestAnimationFrame(h); });
      d.sort((a, b) => a - b); const q = p => +d[Math.min(d.length - 1, Math.floor(d.length * p))].toFixed(2); return { median: q(0.5), p95: q(0.95), aufrufe: Math.round(calls / n), dreiecke: Math.round(tris / n), texturen: i.memory.textures }; })()`);
    const aus = {};
    // 40 Zombies + 12 Menschen im Blickfeld der Spielkamera, 4–55 m, gehend/rennend/stehend (wie die Messung der Menschen)
    for (const [name, nz, nm] of [['0', 0, 0], ['40 Zombies', 40, 0], ['40 Zombies + 12 Menschen', 40, 12]]) {
      await A.ev(`(() => { const v = __z3d.netz.vor, l = [], m = []; const arten = ${JSON.stringify(ARTEN)};
        for (let i = 0; i < ${nz}; i++) { const d = 4 + 51 * ((i + 0.5) / ${nz || 1}), w = ((i * 0.618) % 1 - 0.5) * 0.9; l.push({ id: 'z' + i, typ: arten[i % arten.length], x: v.x + Math.sin(w) * d, z: v.z - Math.cos(w) * d, blick: i * 1.3, anim: [1, 1, 2, 0][i % 4], lp: 20 }); }
        for (let i = 0; i < ${nm}; i++) { const d = 4 + 51 * ((i + 0.3) / ${nm || 1}), w = ((i * 0.37) % 1 - 0.5) * 0.9; m.push({ id: 'm' + i, typ: i % 12, farbe: Math.floor(i / 12), x: v.x + Math.sin(w) * d, z: v.z - Math.cos(w) * d, blick: i * 1.3, anim: [1, 1, 2, 0][i % 4], lp: 0 }); }
        __z3d.probeSetzen(l.length ? l : 0); __z3d.netz.menschen = () => m; })()`);
      await sleep(7000);
      aus[name] = await messen(12);
      if (process.env.DROSSEL) { await A.rufe('Emulation.setCPUThrottlingRate', { rate: Number(process.env.DROSSEL) }); await sleep(3000); aus[name].gedrosselt = (await messen(12)).median; await A.rufe('Emulation.setCPUThrottlingRate', { rate: 1 }); }
      if (nz) await A.shot(path.join(DIR, `leistung_${name.replace(/[ +]/g, '_')}.png`));
    }
    ergebnis.leistung = aus;
    ergebnis.geladen = await A.ev("(() => { const f = n => performance.getEntriesByType('resource').filter(e => e.name.includes(n)); const s = l => ({ dateien: l.length, kb: Math.round(l.reduce((a, e) => a + e.encodedBodySize, 0) / 1024) }); return { menschen: s(f('/modelle/menschen/')), zombietexturen: s(f('/modelle/zombies/')), zombieanim: s(f('/assets/zombieanim/')), figuren: s(f('/modelle/figuren/')) }; })()");
  });
  console.log('Ergebnis:', JSON.stringify(ergebnis)); console.log('Fehler:', JSON.stringify(fehler));
} finally { chrome.beenden(); await server.gracefullyShutdown(false).catch(() => {}); process.exit(0); }

// Leistungsmessung E8: feste Szene mit 50 Zombies rund um den Spieler (5–70 m, alle Richtungen), Bildzeit Median/95. Perzentil, Zeichenaufrufe.
// Chrome ohne Bildratenbremse (GPU, falls vorhanden). Server Port 2731, Chrome Port 9731.
// Aufruf:  node tools/pruefen_leistung.mjs [fest|auto]   (fest: Stufe „mittel“; auto: Regler mit gedrosseltem Prozessor, zeigt die gewählte Stufe)
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { chromeStarten, tabOeffnen } from './cdp.mjs';

const hier = path.dirname(fileURLToPath(import.meta.url)), wurzel = path.join(hier, '..'), sleep = ms => new Promise(r => setTimeout(r, ms));
const art = process.argv[2] || 'fest', N = Number(process.env.ZOMBIES) || 50;
const { starte } = await import(pathToFileURL(path.join(wurzel, 'zombi3d/server/index.mjs')).href), { SpielRaum } = await import(pathToFileURL(path.join(wurzel, 'zombi3d/server/raum.mjs')).href);
const { offenerPlatz } = await import(pathToFileURL(path.join(wurzel, 'zombi3d/tests/hilfe.mjs')).href);
const server = await starte({ port: 2731, leise: true, optionen: { zombies_grund: 0, zombies_je_spieler: 0, horde_je_spieler: 0 } });
const chrome = await chromeStarten({ port: 9731, flags: ['--disable-gpu-vsync', '--disable-frame-rate-limit'] });
try {
  const A = await tabOeffnen(chrome.port, 'http://127.0.0.1:2731/index.html?auto=1&name=Messung');
  await A.warteBis('window.__bereit === true && !!window.__z3d.netz.id', 300000);
  const r = [...SpielRaum.alle][0], la = r.lauf.get(await A.ev('__z3d.netz.id')), o = offenerPlatz(16);
  r.zombies.nachschubAn = false; r.zombies.liste.clear(); la.schutzT = 9999; la.x = o.x; la.z = o.z; la.blick = Math.PI;
  await A.rufe('Emulation.setDeviceMetricsOverride', { width: 1280, height: 720, deviceScaleFactor: 1, mobile: false });
  if (art === 'fest') await A.ev("__z3d.szene.qualitaetSetzen('mittel')");
  await A.warteBis('__z3d.fps > 1', 120000); await sleep(3000);
  // feste Zombie-Liste: Ring um den Spieler, 5–70 m, goldener Winkel → alle Richtungen (auch hinter der Kamera), Animationen gemischt (auch Tote)
  await A.ev(`(() => { const v = __z3d.netz.vor, arten = __z3d.zd.daten.map((d, i) => (d ? i : -1)).filter(i => i >= 0), l = [];
    for (let i = 0; i < ${N}; i++) { const w = i * 2.39996, rad = 5 + 65 * Math.sqrt((i + 0.5) / ${N}); l.push({ id: 'p' + i, typ: arten[i % arten.length], x: v.x + Math.sin(w) * rad, z: v.z + Math.cos(w) * rad, blick: w + Math.PI, anim: [2, 1, 3, 0, 2, 1, 4, 2][i % 8], lp: 20, ebene: 0 }); }
    __z3d.probeSetzen(l); })()`);
  await sleep(8000);
  const messen = sek => A.ev(`(async () => { const d = [], i = __z3d.szene.renderer.info; let t = performance.now(), calls = 0, tris = 0, n = 0; const ende = t + ${sek} * 1000;
    await new Promise(ok => { const h = () => { const j = performance.now(); d.push(j - t); t = j; calls += i.render.calls; tris += i.render.triangles; n++; if (j > ende) ok(); else requestAnimationFrame(h); }; requestAnimationFrame(h); });
    d.sort((a, b) => a - b); const q = p => +d[Math.min(d.length - 1, Math.floor(d.length * p))].toFixed(2);
    return { bilder: n, median: q(0.5), p95: q(0.95), fps: +(1000 / q(0.5)).toFixed(1), aufrufe: Math.round(calls / n), dreiecke: Math.round(tris / n), zombiesMs: +__z3d.perf.zd.toFixed(3), zd: __z3d.zd.statistik, stufe: __z3d.szene.stufenText?.() ?? null }; })()`);
  const aus = { art, gpu: chrome.gpu, zombies: N };
  if (process.env.PROFIL) {   // PROFIL=1: Prozessor-Profil (Eigenzeit je Funktion) und die größten Netze der Szene
    await A.rufe('Profiler.enable'); await A.rufe('Profiler.start'); await sleep(6000); const pr = (await A.rufe('Profiler.stop')).result.profile;
    const selbst = new Map(), byId = new Map(pr.nodes.map(n => [n.id, n])); let ges = 0;
    pr.samples.forEach((id, i) => { const n = byId.get(id), k = (n.callFrame.functionName || '(anonym)') + ' ' + n.callFrame.url.split('/').pop() + ':' + n.callFrame.lineNumber; selbst.set(k, (selbst.get(k) ?? 0) + pr.timeDeltas[i]); ges += pr.timeDeltas[i]; });
    aus.profil = [...selbst].sort((a, b) => b[1] - a[1]).slice(0, 25).map(([k, v]) => (v / ges * 100).toFixed(1) + '% ' + k);
    aus.netze = await A.ev(`(() => { const l = []; let n = 0; __z3d.szene.scene.traverse(o => { n++; if (!o.isMesh || !o.visible) return; const g = o.geometry, t = (g.index ? g.index.count : g.attributes.position.count) / 3 * (o.isInstancedMesh ? o.count : 1); l.push([Math.round(t), o.name || o.type, o.isInstancedMesh ? o.count : 1, o.castShadow ? 'S' : '', o.frustumCulled ? 'C' : '']); }); l.sort((a, b) => b[0] - a[0]); return { objekte: n, netze: l.length, top: l.slice(0, 22).map(x => x.join(' ')) }; })()`);
    aus.skelette = await A.ev(`(() => { const sk = new Map(); let netze = 0; __z3d.szene.scene.traverse(o => { if (!o.isSkinnedMesh) return; let v = true; for (let p = o; p; p = p.parent) if (!p.visible) v = false; if (!v) return; netze++; sk.set(o.skeleton, o.skeleton.bones.length); });
      const z = [...__z3d.zd.aktiv.values()][0], zm = []; z?.gruppe.traverse(o => { if (o.isSkinnedMesh) zm.push(o.skeleton.bones.length + (o.visible ? '' : ' (aus)')); });
      return { sichtbareHautnetze: netze, skelette: sk.size, knochen: [...sk.values()].reduce((a, b) => a + b, 0), einZombie: zm }; })()`);
    // Materialien, deren Programm jedes Bild neu bestimmt wird (teuer: getProgram/getParameters): Version zählt hoch oder Netze mit verschiedenen Merkmalen teilen sich ein Material
    aus.material = await A.ev(`(async () => { const T = __z3d, mats = new Map(), sz = [['welt', T.szene.scene], ['ego', T.ego.szene ?? T.ego.scene]];
      for (const [wo, s] of sz) s?.traverse(o => { if (!(o.isMesh || o.isPoints || o.isLine || o.isSprite) || !o.material) return; for (const m of [].concat(o.material)) { const e = mats.get(m) ?? { n: 0, wo: new Set(), art: new Set(), name: m.name || m.type }; e.n++; e.wo.add(wo); e.art.add((o.isInstancedMesh ? 'I' : '') + (o.isSkinnedMesh ? 'K' : '') + (o.receiveShadow ? 'R' : '') + (o.morphTargetInfluences ? 'M' : '')); mats.set(m, e); } });
      const v0 = new Map([...mats.keys()].map(m => [m, m.version])); await new Promise(r => setTimeout(r, 1000));
      const P = T.szene.renderer.properties, lv = () => [...mats.keys()].map(m => P.get(m).lightsStateVersion), l0 = lv(); await new Promise(r => requestAnimationFrame(() => requestAnimationFrame(r))); const l1 = lv();
      const lichter = {}; T.szene.scene.traverse(o => { if (o.isLight) { const k = o.type + (o.visible ? '' : ' (aus)') + (o.castShadow ? ' S' : ''); lichter[k] = (lichter[k] ?? 0) + 1; } });
      const aus = { materialien: mats.size, lichtwechsel: l0.filter((v, i) => v !== undefined && v !== l1[i]).length, lichtVersion: [l0.find(v => v !== undefined), l1.find(v => v !== undefined)], programme: T.szene.renderer.info.programs.length, lichter, hochzaehlend: [], gemischt: [], beideSzenen: [] };
      for (const [m, e] of mats) { if (m.version !== v0.get(m)) aus.hochzaehlend.push(e.name + ' x' + e.n + ' +' + (m.version - v0.get(m))); if (e.art.size > 1) aus.gemischt.push(e.name + ' x' + e.n + ' ' + [...e.art].join('/')); if (e.wo.size > 1) aus.beideSzenen.push(e.name + ' x' + e.n); }
      return aus; })()`);
  }
  if (art === 'bild') {   // je Automatik-Stufe ein Bild (BILDER=Ordner) und die Bildzeit
    const dir = process.env.BILDER || '.'; aus.stufen = [];
    await A.ev("__z3d.szene.qualitaetSetzen('auto'); __z3d.szene.regler.o.hochFps = 1e9; __z3d.szene.regler.o.runterFps = 0");   // Regler hält still
    for (let n = 0; n < 6; n++) { await A.ev(`__z3d.szene.autoStufeSetzen(${n})`); await sleep(2500); const m = await messen(4); await A.shot(path.join(dir, `stufe_${n}.png`)); aus.stufen.push({ n, median: m.median, p95: m.p95, aufrufe: m.aufrufe, dreiecke: m.dreiecke, stufe: m.stufe, pflanzen: await A.ev('__z3d.pflanzen.anzahl()') }); }
  } else if (art === 'fest') { aus.messung = await messen(15); aus.pflanzen = await A.ev('__z3d.pflanzen.anzahl()'); if (process.env.BILDER) await A.shot(path.join(process.env.BILDER, 'fest.png')); if (process.env.DROSSEL) { await A.rufe('Emulation.setCPUThrottlingRate', { rate: Number(process.env.DROSSEL) }); await sleep(3000); aus.gedrosselt = await messen(15); } }
  else {   // Regler: Prozessor gedrosselt → Stufe sinkt; danach ungedrosselt → Stufe steigt
    aus.start = await messen(5);
    await A.rufe('Emulation.setCPUThrottlingRate', { rate: Number(process.env.DROSSEL) || 6 }); aus.gedrosseltAnfang = await messen(4); await sleep(30000); aus.gedrosseltNach35s = await messen(8);
    await A.rufe('Emulation.setCPUThrottlingRate', { rate: 1 }); await sleep(60000); aus.freiNach60s = await messen(6);
  }
  console.log(JSON.stringify(aus));
} finally { chrome.beenden(); server.close?.(); process.exit(0); }

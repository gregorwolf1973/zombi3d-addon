// 15.12. Grafikumbau: woran hängt die Bildzeit? Schaltet einzeln ab (Auflösung, Schatten, Nachbild, Gruppen) und misst Bildzeit und Rechenzeit des Hauptfadens je Bild.
// Aufruf: node tools/grafik_last.mjs [stufe]   PARAM='&…'
import path from 'node:path'; import { fileURLToPath } from 'node:url'; import { chromeStarten, tabOeffnen } from './cdp.mjs';
const WURZEL = path.join(path.dirname(fileURLToPath(import.meta.url)), '..'), sleep = ms => new Promise(r => setTimeout(r, ms));
const { starte } = await import(path.join(WURZEL, 'zombi3d/server/index.mjs')), { SpielRaum } = await import(path.join(WURZEL, 'zombi3d/server/raum.mjs'));
const PORT = +(process.env.PORT || 2875), st = process.argv[2] || 'hoch';
const server = await starte({ port: PORT, leise: true, optionen: { zombies_grund: 0, zombies_je_spieler: 0, horde_je_spieler: 0, menschen: 0, spielart: 'gefecht' } });
const chrome = await chromeStarten({ port: PORT + 1000, groesse: '1920,1080' });
try {
  const A = await tabOeffnen(chrome.port, `http://127.0.0.1:${PORT}/index.html?auto=1&name=susi&figur=susi&sprache=aus&wetter=aus${process.env.PARAM || ''}`, { breite: 1920, hoehe: 1080 });
  await A.warteBis('window.__bereit === true && !!window.__z3d.netz.id', 240000);
  const id = await A.ev('__z3d.netz.id'), r = [...SpielRaum.alle].find(q => q.lauf.has(id)), la = r.lauf.get(id); la.schutzT = 9999; la.x = 118; la.z = 55; la.blick = -0.8; la.queue.length = 0;
  await A.ev('__z3d.tagNacht.festsetzen(10)'); await A.ev(`__z3d.szene.qualitaetSetzen('${st}')`); await sleep(12000);
  await A.ev(`(() => { const z = __z3d, k = z.szene.kamera, y = z.gelaende.hoeheAn(118, 55, 0) + 1.7; z.kameraFrei = true; k.position.set(118, y, 55); k.lookAt(118 + Math.sin(-0.8) * 50, y + 2, 55 + Math.cos(-0.8) * 50);
    const raf = window.requestAnimationFrame.bind(window); window.__cpu = 0; window.__zn = 0; window.requestAnimationFrame = f => raf(t => { const a = performance.now(); f(t); window.__cpu += performance.now() - a; });
    const s = z.szene, zei = s.zeichnen; s.zeichnen = (...a) => { const t = performance.now(); zei(...a); window.__zn += performance.now() - t; }; })()`);
  console.log(await A.ev(`(() => { const g = __z3d.szene.renderer.getContext(), e = g.getExtension('WEBGL_debug_renderer_info'); return e ? g.getParameter(e.UNMASKED_RENDERER_WEBGL) : '?'; })()`));
  const mess = async n => { await sleep(1500); console.log(n.padEnd(34), await A.ev(`(async () => { __cpu = 0; __zn = 0; let n = 0; const t0 = performance.now(); while (performance.now() - t0 < 4000) { await new Promise(r => requestAnimationFrame(r)); n++; } const d = performance.now() - t0; return (n / d * 1000).toFixed(1) + ' B/s · ' + (d / n).toFixed(1) + ' ms/Bild · Hauptfaden ' + (__cpu / n).toFixed(1) + ' ms, davon Zeichnen ' + (__zn / n).toFixed(1) + ' ms'; })()`)); };
  await mess('wie es ist'); if (process.env.NURPROFIL) await (async () => { await profil(); chrome.beenden(); process.exit(0); })();
  await A.ev('(() => { const s = __z3d.szene; s.renderer.setPixelRatio(0.5); s.groesse(); })()'); await mess('halbe Auflösung');
  await A.ev('(() => { const s = __z3d.szene; s.renderer.setPixelRatio(0.1); s.groesse(); })()'); await mess('Zehntel Auflösung');
  await A.ev('(() => { const s = __z3d.szene; s.renderer.setPixelRatio(1); s.groesse(); s.renderer.shadowMap.autoUpdate = false; })()'); await mess('Schattenkarte steht');
  await A.ev('(() => { const s = __z3d.szene; s.renderer.shadowMap.autoUpdate = true; s.nachbild.stufeSetzen(0); })()'); await mess('ohne Nachbild');
  await A.ev('(() => { const s = __z3d.szene; s.nachbild.stufeSetzen(2); s.nachbild.ao.enabled = false; })()'); await mess('ohne GTAO');
  await A.ev('(() => { const s = __z3d.szene; s.nachbild.ao.enabled = true; s.nachbild.bloom.enabled = false; window.__zeichnen = s.zeichnen; s.zeichnen = () => {}; })()'); await mess('gar nicht zeichnen');
  await A.ev('(() => { const s = __z3d.szene; s.zeichnen = window.__zeichnen; })()');
  for (const [n, f] of [['ohne Instanzen', 'o.isInstancedMesh'], ['ohne Durchsichtiges', '[].concat(o.material || []).some(m => m.transparent)'], ['ohne Lambert', '[].concat(o.material || []).some(m => m.isMeshLambertMaterial)'], ['ohne Standard', '[].concat(o.material || []).some(m => m.isMeshStandardMaterial)']]) {
    await A.ev(`(() => { window.__weg = []; __z3d.szene.scene.traverse(o => { if (o.isMesh && (${f}) && o.layers.mask) { __weg.push([o, o.layers.mask]); o.layers.mask = 0; } }); return __weg.length; })()`); await mess(n); await A.ev('__weg.forEach(([o, m]) => o.layers.mask = m)');
  }
  async function profil() { // 5 s Stichproben des Hauptfadens
    await A.rufe('Profiler.enable'); await A.rufe('Profiler.setSamplingInterval', { interval: 500 }); await A.rufe('Profiler.start'); await sleep(5000); const { profile } = (await A.rufe('Profiler.stop')).result;
    const selbst = new Map(); const dt = profile.timeDeltas, m = new Map(profile.nodes.map(n => [n.id, n])); profile.samples.forEach((s, i) => { const c = m.get(s).callFrame, k = `${c.functionName || '(anonym)'} ${c.url.split('/').pop()}:${c.lineNumber + 1}`; selbst.set(k, (selbst.get(k) || 0) + dt[i] / 1000); });
    for (const [k, v] of [...selbst].sort((a, b) => b[1] - a[1]).slice(0, 26)) console.log((v / 50).toFixed(1).padStart(6) + ' % ' + k);
    const eltern = new Map(); for (const n of profile.nodes) for (const c of n.children ?? []) eltern.set(c, n.id); const summe = new Map();
    profile.samples.forEach((s, i) => { const da = new Set(); for (let x = s; x !== undefined; x = eltern.get(x)) { const c = m.get(x).callFrame, k = `${c.functionName || '(anonym)'} ${c.url.split('/').pop()}:${c.lineNumber + 1}`; if (!da.has(k)) { da.add(k); summe.set(k, (summe.get(k) || 0) + dt[i] / 1000); } } });
    console.log('--- mit allem darunter'); for (const [k, v] of [...summe].sort((a, b) => b[1] - a[1]).slice(0, 45)) console.log((v / 50).toFixed(1).padStart(6) + ' % ' + k);
  }
  if (process.env.PROFIL) await profil();
} catch (e) { console.log('FEHLER', e?.stack ?? e); } finally { chrome.beenden(); await server.gracefullyShutdown?.(false).catch(() => {}); process.exit(0); }

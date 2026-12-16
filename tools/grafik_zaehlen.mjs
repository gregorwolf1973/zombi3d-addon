// 15.12. Grafikumbau: Bestand der Szene zählen (Objekte, automatische Matrizen, Lichter, Einzelaufrufe nach Herkunft). Aufruf: node tools/grafik_zaehlen.mjs [stufe]
import path from 'node:path'; import { fileURLToPath } from 'node:url'; import { chromeStarten, tabOeffnen } from './cdp.mjs';
const WURZEL = path.join(path.dirname(fileURLToPath(import.meta.url)), '..'), sleep = ms => new Promise(r => setTimeout(r, ms));
const { starte } = await import(path.join(WURZEL, 'zombi3d/server/index.mjs')), { SpielRaum } = await import(path.join(WURZEL, 'zombi3d/server/raum.mjs'));
const PORT = +(process.env.PORT || 2877), st = process.argv[2] || 'hoch';
const server = await starte({ port: PORT, leise: true, optionen: { zombies_grund: 0, zombies_je_spieler: 0, horde_je_spieler: 0, menschen: 0, spielart: 'gefecht' } });
const chrome = await chromeStarten({ port: PORT + 1000, groesse: '1920,1080' });
try {
  const A = await tabOeffnen(chrome.port, `http://127.0.0.1:${PORT}/index.html?auto=1&name=susi&figur=susi&sprache=aus&wetter=aus`, { breite: 1920, hoehe: 1080 });
  await A.warteBis('window.__bereit === true && !!window.__z3d.netz.id', 240000);
  const id = await A.ev('__z3d.netz.id'), r = [...SpielRaum.alle].find(q => q.lauf.has(id)), la = r.lauf.get(id); la.schutzT = 9999; la.x = 118; la.z = 55; la.blick = -0.8; la.queue.length = 0;
  await A.ev('__z3d.tagNacht.festsetzen(10)'); await A.ev(`__z3d.szene.qualitaetSetzen('${st}')`); await sleep(12000);
  console.log(JSON.stringify(await A.ev(`(() => { const S = __z3d.szene.scene, R = __z3d.szene.renderer; let n = 0, auto = 0, sicht = 0, lichter = {}; const gr = {}, tot = {};
    S.traverse(o => { n++; if (o.matrixAutoUpdate) auto++; if (o.isLight) { const k = o.type + (o.visible ? '' : ' (aus)') + (o.castShadow ? ' Schatten' : ''); lichter[k] = (lichter[k] || 0) + 1; } });
    S.traverseVisible(() => sicht++);
    for (const c of S.children) { let k = 0, a = 0; c.traverse(o => { k++; if (o.matrixAutoUpdate) a++; }); const nm = (c.name || c.type) + (c.visible ? '' : ' (aus)'); const e = gr[nm] ??= { wurzeln: 0, objekte: 0, auto: 0 }; e.wurzeln++; e.objekte += k; e.auto += a; }
    const mat = new Set(), geo = new Set(); const bsp = {}; S.traverseVisible(o => { if (o.isMesh) { [].concat(o.material).forEach(m => mat.add(m)); geo.add(o.geometry); if (!o.name && !o.isInstancedMesh && o.material?.isMeshLambertMaterial) { let p = o, k = []; while (p.parent && p !== S) { k.unshift((p.name || p.type) + '#' + p.children.length); p = p.parent; } const s = k.slice(0, 3).join(' > ') + ' uD:' + Object.keys(o.userData).join(',') + ' ecken≈' + (Math.round((o.geometry.attributes.position?.count ?? 0) / 100) * 100) + ' trans:' + o.material.transparent; bsp[s] = (bsp[s] || 0) + 1; } } });
    return { n, auto, sicht, lichter, programme: R.info.programs.length, materialien: mat.size, geometrien: geo.size, gruppen: Object.entries(gr).sort((a, b) => b[1].objekte - a[1].objekte).slice(0, 25), lambert: Object.entries(bsp).sort((a, b) => b[1] - a[1]).slice(0, 25) }; })()`), null, 1).replace(/\n\s{3,}/g, ' '));
} catch (e) { console.log('FEHLER', e?.stack ?? e); } finally { chrome.beenden(); await server.gracefullyShutdown?.(false).catch(() => {}); process.exit(0); }

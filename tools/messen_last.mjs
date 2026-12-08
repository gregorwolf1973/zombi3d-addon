// 0.99.27 Grafiklast messen: je Grafikstufe Bilder/s (Mittel über 6 s, 1920×1080), Zeichenaufrufe und Dreiecke im Hauptbild und im Schattendurchgang,
// dazu die größten Posten (analytisch, ohne Zuschnitt). Mittags, Blick über die Stadt.
// Aufruf: [WURZEL=<Arbeitskopie>] node tools/messen_last.mjs [x z blick]   (Server Port 2843, Chrome 3843)
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { chromeStarten, tabOeffnen } from './cdp.mjs';
const WURZEL = process.env.WURZEL || path.join(path.dirname(fileURLToPath(import.meta.url)), '..'), sleep = ms => new Promise(r => setTimeout(r, ms));
const { starte } = await import(path.join(WURZEL, 'zombi3d/server/index.mjs')), { SpielRaum } = await import(path.join(WURZEL, 'zombi3d/server/raum.mjs'));
const PORT = +(process.env.PORT || 2843), B = 1920, H = 1080;
const server = await starte({ port: PORT, leise: true, optionen: { zombies_grund: 0, zombies_je_spieler: 0, horde_je_spieler: 0, spielart: process.env.SPIELART || 'gefecht' } });
const chrome = await chromeStarten({ port: PORT + 1000, groesse: `${B},${H}` });
try {
  const A = await tabOeffnen(chrome.port, `http://127.0.0.1:${PORT}/index.html?auto=1&name=susi&figur=susi&sprache=aus`, { breite: B, hoehe: H });
  await A.warteBis('window.__bereit === true && !!window.__z3d.netz.id', 240000);
  const id = await A.ev('__z3d.netz.id'), r = [...SpielRaum.alle].find(q => q.lauf.has(id)), la = r.lauf.get(id);
  la.schutzT = 9999; r.zombies.nachschubAn = false; const [x, z, b] = process.argv.slice(2).map(Number);
  if (Number.isFinite(x)) { la.x = x; la.z = z; la.blick = b || 0; la.queue.length = 0; }
  await A.ev('__z3d.tagNacht.festsetzen(13)');
  for (const q of (process.env.STUFEN || 'niedrig,mittel,hoch').split(',')) {
    await A.ev(`__z3d.szene.qualitaetSetzen('${q}')`); await sleep(9000);
    const fps = await A.ev('(async () => { let n = 0; const t0 = performance.now(); while (performance.now() - t0 < 6000) { await new Promise(r => requestAnimationFrame(r)); n++; } return Math.round(n / (performance.now() - t0) * 10000) / 10; })()');
    const m = await A.ev(`(() => { const s = __z3d.szene, R = s.renderer, i = R.info, auto = R.shadowMap.autoUpdate; i.autoReset = false;
      i.reset(); R.shadowMap.autoUpdate = false; R.shadowMap.needsUpdate = false; R.render(s.scene, s.kamera); const haupt = { a: i.render.calls, d: i.render.triangles };
      i.reset(); R.shadowMap.needsUpdate = true; R.render(s.scene, s.kamera); const ges = { a: i.render.calls, d: i.render.triangles };
      i.autoReset = true; R.shadowMap.autoUpdate = auto;
      const teil = {}; if (${!!process.env.TOP}) { const alle = []; s.scene.traverseVisible(o => { if (o.isMesh || o.isPoints || o.isLine || o.isSprite) alle.push(o); }); const an = alle.map(o => o.visible);
        alle.forEach(o => o.visible = false); R.shadowMap.autoUpdate = false; i.autoReset = false;
        i.reset(); R.render(s.scene, s.kamera); teil['(alles aus)'] = { d: i.render.triangles, a: i.render.calls, n: 0 };
        const rb = []; for (const o of alle) if (o.onBeforeRender && o.onBeforeRender.toString().length > 40) rb.push((o.name || o.type) + ':' + o.onBeforeRender.toString().slice(0, 160)); teil['onBeforeRender ' + rb.length + ' ' + rb.slice(0, 3).join(' | ')] = { d: 0, a: 0, n: 0 };
        for (const o of alle) { o.visible = true; i.reset(); R.render(s.scene, s.kamera); o.visible = false; if (!i.render.triangles && !i.render.calls) continue; i.render.triangles -= teil['(alles aus)'].d; i.render.calls -= teil['(alles aus)'].a;
          let p = o, kette = []; while (p && p !== s.scene && kette.length < 2) { if (p.name) kette.unshift(p.name); p = p.parent; }
          const name = (kette.join('/') || (o.isInstancedMesh ? 'Inst' : o.type)) + '[' + (o.material?.name || o.material?.type) + ']' + (o.isInstancedMesh ? ' n' + Math.round((o.geometry.index?.count ?? o.geometry.attributes.position.count) / 3) : ''); const e = teil[name] ??= { d: 0, a: 0, n: 0 }; e.d += i.render.triangles; e.a += i.render.calls; e.n++; }
        alle.forEach((o, j) => o.visible = an[j]); i.autoReset = true; R.shadowMap.autoUpdate = auto; }
      const weg = {}; if (${!!process.env.WEG}) { R.shadowMap.autoUpdate = false; i.autoReset = false; i.reset(); R.render(s.scene, s.kamera); const voll = i.render.triangles, vollA = i.render.calls;
        const gruppen = new Map(); for (const c of s.scene.children) { if (!c.visible) continue; let name = c.name || c.type; if (!c.name) { const k = []; c.traverse(o => { if (o.name && k.length < 1) k.push(o.name); if (o.material && !Array.isArray(o.material) && k.length < 2) k.push('[' + (o.material.name || o.material.type) + ']'); }); name += ' ' + k.join(','); } (gruppen.get(name) ?? gruppen.set(name, []).get(name)).push(c); }
        for (const [name, l] of gruppen) { l.forEach(c => c.visible = false); i.reset(); R.render(s.scene, s.kamera); l.forEach(c => c.visible = true); const d = voll - i.render.triangles, a = vollA - i.render.calls; if (d < 1000 && a < 3) continue; weg[name] = { d, a, n: l.length }; }
        i.autoReset = true; R.shadowMap.autoUpdate = auto; }
      const wegTop = Object.entries(weg).sort((a, b) => b[1].d - a[1].d).slice(0, 25).map(([n, g]) => (g.d / 1e6).toFixed(2) + 'M ' + g.a + ' Aufr. ×' + g.n + ' ' + n);
      const teilTop = Object.entries(teil).sort((a, b) => b[1].d - a[1].d).slice(0, 26).map(([n, g]) => (g.d / 1e6).toFixed(2) + 'M ' + g.a + ' Aufr. ×' + g.n + ' ' + n);
      const teilAufr = Object.entries(teil).sort((a, b) => b[1].a - a[1].a).slice(0, 10).map(([n, g]) => g.a + ' Aufr. ' + (g.d / 1e6).toFixed(2) + 'M ×' + g.n + ' ' + n);
      const grp = {}; s.scene.traverseVisible(o => { if (!o.isMesh || !o.geometry) return; const g = o.geometry, n = (g.index ? g.index.count : g.attributes.position?.count ?? 0) / 3, k = o.isInstancedMesh ? o.count : (g.isInstancedBufferGeometry ? (g.instanceCount ?? 1) : 1);
        let p = o, kette = []; while (p && p !== s.scene && kette.length < 2) { if (p.name) kette.unshift(p.name); p = p.parent; }
        const name = (kette.join('/') || (o.isInstancedMesh ? 'Inst' : o.type)) + '[' + (o.material?.name || o.material?.type) + (o.frustumCulled ? '' : ',ohneZuschnitt') + (o.castShadow ? ',Schatten' : '') + ']'; const e = grp[name] ??= { d: 0, n: 0 }; e.d += n * k; e.n++; });
      const top = Object.entries(grp).sort((a, b) => b[1].d - a[1].d).slice(0, 12).map(([n, g]) => (g.d / 1e6).toFixed(2) + 'M ×' + g.n + ' ' + n);
      return { haupt, schatten: { a: ges.a - haupt.a, d: ges.d - haupt.d }, px: R.getPixelRatio(), top: ${!!process.env.WEG} ? wegTop : [...teilTop, '--- nach Aufrufen', ...teilAufr] }; })()`);
    console.log(`${q}: ${fps} B/s · Hauptbild ${m.haupt.a} Aufrufe ${(m.haupt.d / 1e6).toFixed(2)}M · Schatten ${m.schatten.a} Aufrufe ${(m.schatten.d / 1e6).toFixed(2)}M · px ${m.px}`);
    if (process.env.HOCHBLICK) { await A.ev(`(() => { const z = __z3d, k = z.szene.kamera; z.kameraFrei = true; k.position.set(${la.x}, 90, ${la.z}); k.lookAt(${la.x} + 500, 0, ${la.z} + 300); })()`); await sleep(4000); }
    if (process.env.BILD) await A.shot(`${process.env.BILD}_${q}.png`);
    if (process.env.TOP || process.env.WEG) console.log('  ' + m.top.join('\n  '));
  }
} catch (e) { console.log("FEHLER", e?.message ?? e); } finally { chrome.beenden(); process.exit(0); }

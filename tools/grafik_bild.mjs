// 15.12. Grafikumbau: feste Blickpunkte am Johannisplatz aus Augenhöhe, Bilder und Bilder/s je Grafikstufe (Vorher/Nachher).
// Aufruf: node tools/grafik_bild.mjs <Zielordner> [Vorsilbe]   ZEITEN=10:00,17:30 STUFEN=hoch PARAM='&licht=neu' NURBILD=1
import fs from 'node:fs'; import path from 'node:path'; import { fileURLToPath } from 'node:url';
import { chromeStarten, tabOeffnen } from './cdp.mjs';
const WURZEL = process.env.WURZEL || path.join(path.dirname(fileURLToPath(import.meta.url)), '..'), sleep = ms => new Promise(r => setTimeout(r, ms));
const { starte } = await import(path.join(WURZEL, 'zombi3d/server/index.mjs')), { SpielRaum } = await import(path.join(WURZEL, 'zombi3d/server/raum.mjs'));
const ZIEL = process.argv[2], VOR = process.argv[3] || 'bild', PORT = +(process.env.PORT || 2871), B = 1920, H = 1080; fs.mkdirSync(ZIEL, { recursive: true });
// x, z = Standort, yaw = Blick, nick = Neigung
const ORTE_ALLE = { platz: { x: 118, z: 55, yaw: -0.8 }, baeume: { x: 118, z: 55, yaw: 2.2 }, haeuser: { x: 100, z: 75, yaw: 0.6 }, hof: { x: 95, z: 35, yaw: -2.2 }, wiese: { x: 80, z: 20, yaw: 0.9 }, hof2: { x: 70, z: 45, yaw: 2.4 }, strasse: { x: 128, z: 78, yaw: -1.6 }, wald: { x: 172, z: -46, yaw: 0.4 }, wald2: { x: 164, z: -30, yaw: 2.6 }, hasel: { x: 88, z: 42, yaw: -2.0 }, fahrbahn: { x: 104, z: -20.5, yaw: -1.36, nick: -5 }, gehweg: { x: 60, z: -14.5, yaw: 1.85, nick: -7 }, fassade: { x: 112, z: 62, yaw: -0.75, nick: 4 }, fenster: { x: 104, z: 69, yaw: -0.75, nick: 0 } };
if (process.env.EXTRA) for (const q of process.env.EXTRA.split(';')) { const [n, x, z, yaw, nick] = q.split(','); ORTE_ALLE[n] = { x: +x, z: +z, yaw: +yaw, nick: +(nick ?? 0) }; }
const ORTE = process.env.ORTE ? Object.fromEntries(process.env.ORTE.split(',').map(n => [n, ORTE_ALLE[n]])) : ORTE_ALLE;
const server = await starte({ port: PORT, leise: true, optionen: { zombies_grund: 0, zombies_je_spieler: 0, horde_je_spieler: 0, menschen: 0, spielart: 'gefecht' } });
const chrome = await chromeStarten({ port: PORT + 1000, groesse: `${B},${H}` });
try {
  const A = await tabOeffnen(chrome.port, `http://127.0.0.1:${PORT}/index.html?auto=1&name=susi&figur=susi&sprache=aus&wetter=${process.env.WETTER || 'aus'}${process.env.PARAM || ''}`, { breite: B, hoehe: H });
  await A.warteBis('window.__bereit === true && !!window.__z3d.netz.id', 240000);
  const id = await A.ev('__z3d.netz.id'), r = [...SpielRaum.alle].find(q => q.lauf.has(id)), la = r.lauf.get(id); la.schutzT = 9999;
  for (const zeit of (process.env.ZEITEN || '10:00,17:30').split(',')) {
    const [h, m] = zeit.split(':').map(Number); await A.ev(`__z3d.tagNacht.festsetzen(${h + m / 60})`);
    for (const st of (process.env.STUFEN || 'hoch').split(',')) {
      await A.ev(`__z3d.szene.qualitaetSetzen('${st}')`);
      for (const [n, o] of Object.entries(ORTE)) {
        la.x = o.x; la.z = o.z; la.blick = o.yaw; la.queue.length = 0; await sleep(n === 'platz' ? 9000 : 4000);
        await A.ev(`(() => { const z = __z3d, k = z.szene.kamera, y = z.gelaende.hoeheAn(${o.x}, ${o.z}, 0) + 1.7; z.kameraFrei = true; k.position.set(${o.x}, y, ${o.z}); k.lookAt(${o.x} + Math.sin(${o.yaw}) * 50, y + (${o.nick ?? 2}), ${o.z} + Math.cos(${o.yaw}) * 50); })()`);
        await sleep(2500); const fps = process.env.NURBILD ? '' : await A.ev('(async () => { let n = 0; const t0 = performance.now(); while (performance.now() - t0 < 5000) { await new Promise(r => requestAnimationFrame(r)); n++; } return Math.round(n / (performance.now() - t0) * 10000) / 10; })()');
        const i = await A.ev('(() => { const i = __z3d.szene.renderer.info.render; return i.calls + " Aufrufe " + (i.triangles / 1e6).toFixed(2) + "M"; })()');
        if (process.env.OHNEHUD) await A.ev(`document.querySelectorAll('body > *:not(canvas):not(script)').forEach(e => { if (!e.querySelector('canvas')) e.style.visibility = 'hidden'; })`);
        await A.shot(`${ZIEL}/${VOR}_${n}_${zeit.replace(':', '')}_${st}.png`); console.log(`${zeit} ${st} ${n}: ${fps} B/s · ${i}`);
      }
    }
  }
  for (const f of [...new Set(A.fehler ?? [])].slice(0, 8)) console.log('SEITE', String(f).slice(0, 1500));
} catch (e) { console.log('FEHLER', e?.stack ?? e); } finally { chrome.beenden(); await server.gracefullyShutdown?.(false).catch(() => {}); process.exit(0); }

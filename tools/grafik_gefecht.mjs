// 16.12. Grafikumbau: Bildrate im laufenden Gefecht. Der Spieler steht mit echter Kamera beim Feindverband, dreht sich langsam; alle 10 s Ortswechsel zum nächsten Verband. Aufruf: node tools/grafik_gefecht.mjs [stufe]  BILD=<Ordner/Vorsilbe> TAKT=1 (mit Bildschirmgrenze)
import path from 'node:path'; import { fileURLToPath } from 'node:url'; import { chromeStarten, tabOeffnen } from './cdp.mjs';
const WURZEL = path.join(path.dirname(fileURLToPath(import.meta.url)), '..'), sleep = ms => new Promise(r => setTimeout(r, ms));
const { starte } = await import(path.join(WURZEL, 'zombi3d/server/index.mjs')), { SpielRaum } = await import(path.join(WURZEL, 'zombi3d/server/raum.mjs'));
const PORT = +(process.env.PORT || 2887), st = process.argv[2] || 'hoch';
const server = await starte({ port: PORT, leise: true, optionen: { zombies_grund: 0, zombies_je_spieler: 0, horde_je_spieler: 0, spielart: 'gefecht' } });
const chrome = await chromeStarten({ port: PORT + 1000, groesse: '1920,1080', flags: process.env.TAKT ? [] : ['--disable-frame-rate-limit', '--disable-gpu-vsync'] });
try {
  const A = await tabOeffnen(chrome.port, `http://127.0.0.1:${PORT}/index.html?auto=1&name=susi&figur=susi&sprache=aus&wetter=aus${process.env.PARAM || ''}`, { breite: 1920, hoehe: 1080 });
  await A.warteBis('window.__bereit === true && !!window.__z3d.netz.id', 240000);
  const id = await A.ev('__z3d.netz.id'), r = [...SpielRaum.alle].find(q => q.lauf.has(id)), la = r.lauf.get(id); la.schutzT = 1e6; la.su = true; la.suUnsterblich = true;
  await A.ev('__z3d.tagNacht.festsetzen(10)'); await A.ev(`__z3d.szene.qualitaetSetzen('${st}')`);
  await A.ev(`(() => { window.__f = []; let t0 = performance.now(); const raf = window.requestAnimationFrame.bind(window); const m = () => { const t = performance.now(); __f.push(t - t0); t0 = t; raf(m); }; raf(m); })()`);
  if (process.env.EV) await A.ev(process.env.EV);
  const alles = []; r.einst.truppen.grund = 30; r.gegner.t = 0; for (let i = 0; i < 40 && r.gegner.soldaten('n').length < 15; i++) { la.hp = 1e6; await sleep(1000); } console.log('Feinde', r.gegner.soldaten('n').length);
  for (let ort = 0; ort < (+process.env.ORTE || 5); ort++) {
    const f = r.gegner.soldaten('n').filter(s => !(s.hp <= 0)); if (!f.length) { console.log('keine Soldaten'); await sleep(5000); continue; }
    const z = f[Math.floor(ort * f.length / 5) % f.length], nah = f.filter(s => Math.hypot(s.x - z.x, s.z - z.z) < 120).length; la.hp = 1e6; la.x = z.x + 25; la.z = z.z + 25; la.blick = Math.atan2(z.x - la.x, z.z - la.z); la.queue.length = 0; await sleep(9000); la.hp = 1e6;
    const dreh = setInterval(() => { la.blick += 0.02; }, 50); await A.ev('void (__f.length = 0)'); await sleep(10000); clearInterval(dreh);
    const l = (await A.ev('__f.slice()')).sort((a, b) => a - b), su = l.reduce((a, b) => a + b, 0), q = p => l[Math.floor(l.length * p)]; alles.push(...l);
    const i = await A.ev('(() => { const i = __z3d.szene.renderer.info, s = __z3d.szene.scene; let sk = 0; s.traverseVisible(o => { if (o.isSkinnedMesh) sk++; }); return sk + " Figurenteile, " + i.programs.length + " Programme"; })()');
    console.log(`Ort ${Math.round(la.x)},${Math.round(la.z)}: ${(l.length / su * 1000).toFixed(1)} B/s · langsamste 1 %: ${q(0.99).toFixed(0)} ms · ${nah} Soldaten im Umkreis · ${i}`);
    if (process.env.PROFIL && ort === 1) { const { zeitbaum } = await import('./_baum.mjs'); console.log(await zeitbaum(A, { ab: +process.env.AB || 0.25 })); }
    if (process.env.BILD) await A.shot(`${process.env.BILD}_${ort}_${st}.png`);
  }
  const su = alles.reduce((a, b) => a + b, 0); alles.sort((a, b) => a - b); console.log(`GESAMT ${st}: ${(alles.length / su * 1000).toFixed(1)} B/s, langsamste 1 %: ${alles[Math.floor(alles.length * 0.99)].toFixed(0)} ms`);
  for (const f of [...new Set(A.fehler ?? [])].slice(0, 4)) console.log('SEITE', String(f).slice(0, 500));
} catch (e) { console.log('FEHLER', e?.stack ?? e); } finally { chrome.beenden(); await server.gracefullyShutdown?.(false).catch(() => {}); process.exit(0); }

// 16.12.2026 Bilder beliebiger Orte aus der Spielansicht. Aufruf: BILD=<Vorsilbe> ART=gefecht ORTE="name:x,z>zielx,zielz[,neigung][@höhe];…" node tools/ort_bilder.mjs [stufe]   @höhe = freie Kamera so viele m über Grund statt Augenhöhe
import path from 'node:path'; import { fileURLToPath } from 'node:url'; import { chromeStarten, tabOeffnen } from './cdp.mjs';
const WURZEL = path.join(path.dirname(fileURLToPath(import.meta.url)), '..'), sleep = ms => new Promise(r => setTimeout(r, ms));
const { starte } = await import(path.join(WURZEL, 'zombi3d/server/index.mjs')), { SpielRaum } = await import(path.join(WURZEL, 'zombi3d/server/raum.mjs'));
const PORT = +(process.env.PORT || 2899), st = process.argv[2] || 'hoch', B = process.env.BILD || '/tmp/ort', orte = (process.env.ORTE || '').split(';').filter(Boolean).map(s => { const [, n, x, z, bx, bz, , p, , h] = s.trim().match(/^(\w+):(-?[\d.]+),(-?[\d.]+)>(-?[\d.]+),(-?[\d.]+)(,(-?[\d.]+))?(@([\d.]+))?$/); return { n, x: +x, z: +z, bx: +bx, bz: +bz, p: +(p ?? -0.05), h: h ? +h : 0 }; });
const server = await starte({ port: PORT, leise: true, optionen: { zombies_grund: 0, zombies_je_spieler: 0, horde_je_spieler: 0, spielart: process.env.ART || 'gefecht' } }), chrome = await chromeStarten({ port: PORT + 1000, groesse: '1600,900' });
try {
  const A = await tabOeffnen(chrome.port, `http://127.0.0.1:${PORT}/index.html?auto=1&name=susi&figur=susi&sprache=aus&wetter=aus`, { breite: 1600, hoehe: 900 });
  await A.warteBis('window.__bereit === true && !!window.__z3d.netz.id', 240000);
  const id = await A.ev('__z3d.netz.id'), r = [...SpielRaum.alle].find(q => q.lauf.has(id)), la = r.lauf.get(id); la.schutzT = 1e6; la.su = true; la.suUnsterblich = true; if (r.einst.truppen) r.einst.truppen.grund = 0;
  await A.ev(`__z3d.tagNacht.festsetzen(${process.env.UHR || 13})`); await A.ev(`__z3d.szene.qualitaetSetzen('${st}')`); await A.ev('__z3d.steuerung.egoModus = true');
  for (const o of orte) {
    la.x = o.x; la.z = o.z; la.hp = 1e6; la.queue.length = 0; await sleep(500); await A.ev(`(() => { const s = __z3d.steuerung; s.yaw = ${Math.atan2(o.x - o.bx, o.z - o.bz)}; s.pitch = ${o.p}; })()`); await sleep(+(process.env.WARTE || 7000));
    if (o.h) { const y = r.welt.gelaende.hoeheAn(o.x, o.z), yz = r.welt.gelaende.hoeheAn(o.bx, o.bz); await A.ev(`(() => { const k = __z3d.szene.kamera; window.__u ??= k.updateMatrixWorld; k.updateMatrixWorld = function (f) { this.position.set(${o.x}, ${y + o.h}, ${o.z}); this.lookAt(${o.bx}, ${yz}, ${o.bz}); window.__u.call(this, f); }; })()`); await sleep(1500); }
    await A.shot(`${B}_${o.n}.png`); if (o.h) await A.ev('void (__z3d.szene.kamera.updateMatrixWorld = window.__u)'); console.log(o.n, 'steht', Math.round(la.x), Math.round(la.z));
  }
  for (const q of [...new Set(A.fehler ?? [])].slice(0, 6)) console.log('SEITE', String(q).slice(0, 700));
} catch (e) { console.log('FEHLER', e?.stack ?? e); } finally { chrome.beenden(); await server.gracefullyShutdown?.(false).catch(() => {}); process.exit(0); }

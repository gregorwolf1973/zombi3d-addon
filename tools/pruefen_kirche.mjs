// Sichtprüfung Safehouse-Zugänge (0.26.0): Kirche von allen Seiten (offen, zerbrochen, vernagelt), innen mit offenen und vernagelten Öffnungen, ein Zombie bricht
// durch ein Fenster ein, Nacht. Aufruf:  ASSET_DIR=… node tools/pruefen_kirche.mjs   Umgebung: KIRCHE_DIR (Bildordner, mit index.html), PORT (Vorgabe 2661, Chrome PORT+1000).
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { starte } from '../zombi3d/server/index.mjs';
import { SpielRaum } from '../zombi3d/server/raum.mjs';
import { ROLLE } from '../zombi3d/gemeinsam/regeln.mjs';
import { chromeStarten, tabOeffnen } from './cdp.mjs';

const hier = path.dirname(fileURLToPath(import.meta.url)), DIR = process.env.KIRCHE_DIR || path.join(hier, '..', 'bilder_kirche'); fs.mkdirSync(DIR, { recursive: true });
const PORT = +(process.env.PORT || 2661), sleep = ms => new Promise(r => setTimeout(r, ms));
const server = await starte({ port: PORT, leise: true, optionen: { zombies_grund: 0, zombies_je_spieler: 0, horde_je_spieler: 0, bots: 0, afk_sekunden: 0, zeit_start: 13, zeit_anhalten: true, vorraete: true, barrikaden: { bots: false, dauer: 30 } } });
const chrome = await chromeStarten({ port: PORT + 1000 });
const bilder = [], maengel = [];
try {
  const A = await tabOeffnen(chrome.port, `http://127.0.0.1:${PORT}/?auto=1&name=Pia&sprache=aus&figur=susi`, { breite: 1280, hoehe: 720 });
  if (!(await A.warteBis('window.__z3d?.minikarte?.gezeichnet > 0 && !!__z3d.netz.id', 180000))) throw new Error('kein Spiel ' + JSON.stringify(A.fehler));
  await A.ev("__z3d.szene.qualitaetSetzen('hoch')");
  await A.ev("(() => { const s = document.createElement('style'); s.textContent = '#hilfe, #credits, #info { display: none !important }'; document.head.append(s); })()");
  const r = [...SpielRaum.alle][0], sid = await A.ev('__z3d.netz.id'), l = r.lauf.get(sid), inn = r.welt.innen, B = r.barrikaden;
  l.suUnsterblich = true; r.zombies.nachschubAn = false; r.zombies.liste.clear();
  const T = B.tueren, h = inn.haeuser[T[0].hk], yf = h.plan.yf;
  const frames = (n = 4) => A.ev(`(async () => { for (let i = 0; i < ${n}; i++) await new Promise(r => requestAnimationFrame(r)); return 1; })()`);
  const bild = async (name, text) => { await frames(); await A.shot(path.join(DIR, name + '.png')); bilder.push([name, text]); };
  const spieler = async (x, z) => { l.x = x; l.z = z; l.ebene = 0; l.queue.length = 0; await sleep(900); };
  const kamera = async (von, nach, fov = 60) => { await A.ev(`(() => { const T = __z3d; T.kameraFrei = true; const c = T.szene.kamera; c.position.set(${von}); c.lookAt(${nach}); c.fov = ${fov}; c.updateProjectionMatrix(); })()`); await sleep(600); };
  const blick = async (yaw, pitch = 0.35, abstand = 3.5) => { await A.ev(`(() => { const T = __z3d; T.kameraFrei = false; T.szene.kamera.fov = 60; T.szene.kamera.updateProjectionMatrix(); const s = T.steuerung; s.yaw = ${yaw}; s.pitch = ${pitch}; s.abstand = ${abstand}; })()`); await sleep(1500); };
  const tuer = (t, z) => { inn.setzeTuer(t.id, z); r.tueren.t = 0; };
  const brett = (t, w) => { B.setzen(t, w); B.senden(true); };
  const alleZu = () => { inn.tuerenZurueck(); inn.setzeTuer(T[0].id, 0); r.tueren.gesendet.clear(); r.tueren.t = 0; for (const t of T) B.setzen(t, 0); B.senden(true); };
  // Seiten: Zugänge nach Außenrichtung gruppiert (Eingang, rechts, links) und die Rückwand
  const seiten = [];
  for (const t of T) { let s = seiten.find(q => q.nx * t.nx + q.nz * t.nz > 0.9); if (!s) seiten.push(s = { nx: t.nx, nz: t.nz, t: [] }); s.t.push(t); }
  const mitte = s => ({ x: s.t.reduce((a, t) => a + t.x, 0) / s.t.length, z: s.t.reduce((a, t) => a + t.z, 0) / s.t.length });
  const cx = (h.bbox[0] + h.bbox[2]) / 2, cz = (h.bbox[1] + h.bbox[3]) / 2;
  const e = seiten[0]; seiten.push({ nx: -e.nx, nz: -e.nz, t: [], m: { x: cx - e.nx * 17, z: cz - e.nz * 17 } });
  const namen = ['eingang', 'seite_a', 'seite_b', 'rueckwand'];
  // 1 außen: alle Seiten (je Seite eine Tür bzw. ein Fenster vernagelt, ein Fenster offen, eines zerbrochen)
  alleZu();
  for (const s of seiten) { const f = s.t.filter(t => t.fenster); if (f[0]) brett(f[0], 100); if (f[1]) tuer(f[1], 2); }
  await spieler(T[0].x + T[0].nx * 24, T[0].z + T[0].nz * 24);
  for (let i = 0; i < seiten.length; i++) {
    const s = seiten[i], m = s.m ?? mitte(s);
    await kamera([m.x + s.nx * 15 - s.nz * 3, yf + 3.6, m.z + s.nz * 15 + s.nx * 3], [m.x, yf + 1.4, m.z], 62);
    await bild(`1_aussen_${i + 1}_${namen[i] ?? 'seite'}`, `Außen, ${namen[i]}: vernagelt, zerbrochen, geschlossen`);
  }
  await kamera([cx + 8, yf + 75, cz + 30], [cx, yf, cz], 55); await bild('1_aussen_5_oben', 'Außen von schräg oben');
  { const s = seiten[1], f = s.t.find(t => t.fenster); brett(f, 0); tuer(f, 0);
    for (const [name, z, w, text] of [['zu', 0, 0, 'geschlossene Scheibe'], ['offen', 1, 0, 'offen, Flügel innen'], ['zerbrochen', 2, 0, 'zerbrochen'], ['halb', 1, 50, 'halb vernagelt (50 %)'], ['voll', 1, 100, 'voll vernagelt']]) {
      tuer(f, z); brett(f, w); await sleep(900); await kamera([f.x + f.nx * 3.4 - f.nz * 1.2, yf + 1.9, f.z + f.nz * 3.4 + f.nx * 1.2], [f.x, yf + 1.35, f.z], 55); await bild(`2_fenster_${name}`, `Fenster von außen: ${text}`);
    } }
  // 3 innen: offen und vernagelt
  for (const vernagelt of [false, true]) {
    alleZu();
    T.forEach((t, i) => { if (vernagelt) { tuer(t, 1); brett(t, i % 3 === 2 ? 35 : 100); } else tuer(t, t.fenster && i % 2 ? 2 : 1); });
    for (let i = 0; i < 3; i++) {
      const s = seiten[i], d = s.t.find(t => !t.fenster), m = mitte(s);
      await spieler(d.x - d.nx * 4.5, d.z - d.nz * 4.5); await blick(Math.atan2(-s.nx, -s.nz) + Math.PI, 0.3, 4);
      await kamera([m.x - s.nx * 11.5 + s.nz * 2, yf + 5.2, m.z - s.nz * 11.5 - s.nx * 2], [m.x, yf + 0.9, m.z], 66);
      await bild(`3_innen_${vernagelt ? 'vernagelt' : 'offen'}_${namen[i]}`, `Innen, ${namen[i]}: ${vernagelt ? 'vernagelt' : 'offen bzw. zerbrochen'}`);
    }
    await spieler(T[0].x - T[0].nx * 6, T[0].z - T[0].nz * 6); await blick(0, 0.3);
    await kamera([cx + 1, yf + 52, cz + 14], [cx, yf, cz], 62); await bild(`3_innen_${vernagelt ? 'vernagelt' : 'offen'}_oben`, `Innen von oben: alle Zugänge ${vernagelt ? 'vernagelt' : 'offen'}`);
    const f = seiten[0].t.find(t => t.fenster);
    await spieler(f.x - f.nx * 1.5, f.z - f.nz * 1.5); l.inv.hinzu('bretter', 3); await blick(Math.atan2(-f.nx, -f.nz), 0.28, 3.2); await bild(`3_innen_${vernagelt ? 'vernagelt' : 'offen'}_spielersicht`, 'Spielersicht vor einem Fenster mit Hinweis');
  }
  // 4 ein Zombie bricht ein: Bretter → Scheibe ist offen → hineinsteigen
  alleZu();
  const f = seiten[0].t.find(t => t.fenster);
  tuer(f, 1); brett(f, 45); Object.assign(r.einst.barrikaden, { schaden: 7, klettern: 5 });
  await spieler(f.x - f.nx * 4.2 - f.nz * 1.6, f.z - f.nz * 4.2 + f.nx * 1.6);
  const z = r.zombies.spawn(f.x + f.nx * 2.2, f.z + f.nz * 2.2, 0, 0, {}, ROLLE.normal); z.ziel = sid; z.blick = Math.atan2(-f.nx, -f.nz); z.lp = z.lpMax = 1e6;
  const innenCam = () => kamera([f.x - f.nx * 4 + f.nz * 2.4, yf + 2.35, f.z - f.nz * 4 - f.nx * 2.4], [f.x, yf + 1.15, f.z], 55);
  await innenCam(); await sleep(1500); await bild('4_einbruch_1_haemmert', 'Zombie hämmert gegen die Bretter (innen)');
  await kamera([f.x + f.nx * 3.6 - f.nz * 2.4, yf + 2.1, f.z + f.nz * 3.6 + f.nx * 2.4], [f.x, yf + 1.2, f.z], 55); await bild('4_einbruch_2_aussen', 'derselbe Moment von außen');
  await innenCam();
  for (let i = 0; i < 300 && !z.kletter; i++) await sleep(50);
  if (!z.kletter) maengel.push('Zombie steigt nicht ein');
  await sleep(900); await bild('4_einbruch_3_steigt', 'Bretter weg: er steigt durchs Fenster');
  await sleep(1500); await bild('4_einbruch_4_halb', 'halb drinnen');
  for (let i = 0; i < 300 && z.kletter; i++) await sleep(50);
  await sleep(700); await bild('4_einbruch_5_drin', 'er ist drin');
  if (inn.hausAn(z.x, z.z) !== T[0].hk) maengel.push('Zombie nicht in der Kirche');
  r.zombies.liste.clear();
  // 5 Nacht
  alleZu(); { const w = seiten[0].t.filter(t => t.fenster); if (w[1]) { tuer(w[1], 1); brett(w[1], 100); } }
  r.zeit.stellen(23.5); r.broadcast('zeit', r.zeit.nachricht());
  await spieler(T[0].x + T[0].nx * 24, T[0].z + T[0].nz * 24); await sleep(3500);
  for (const i of [0, 1]) { const s = seiten[i], m = mitte(s); await kamera([m.x + s.nx * 14 - s.nz * 4, yf + 3.8, m.z + s.nz * 14 + s.nx * 4], [m.x, yf + 0.9, m.z], 62); await bild(`5_nacht_aussen_${namen[i]}`, `Nacht außen, ${namen[i]}`); }
  await spieler(f.x - f.nx * 4, f.z - f.nz * 4); await blick(Math.atan2(-f.nx, -f.nz), 0.3, 3.5); await sleep(2000); await bild('5_nacht_innen', 'Nacht innen');
  if (A.fehler.length) maengel.push('Fehler im Browser: ' + JSON.stringify(A.fehler.slice(0, 5)));
  fs.writeFileSync(path.join(DIR, 'index.html'), `<!doctype html><meta charset="utf-8"><meta name="viewport" content="width=device-width"><title>Prüfbilder Kirche</title><style>body{font:15px sans-serif;margin:16px;background:#1b1b1b;color:#eee}img{max-width:100%;display:block}figure{margin:0 0 24px}</style><h1>Safehouse-Zugänge – Prüfbilder</h1>`
    + bilder.map(([n, t]) => `<figure><img src="${n}.png" loading="lazy"><figcaption>${t} (${n})</figcaption></figure>`).join(''));
  console.log('Bilder', bilder.length, 'MÄNGEL', maengel.length ? '\n' + maengel.join('\n') : 'keine');
} finally { chrome.beenden(); await server.gracefullyShutdown?.(false).catch(() => {}); process.exit(0); }

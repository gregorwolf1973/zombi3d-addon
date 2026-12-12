// 11.12. Sichtprüfung Gleiten (client/robben.mjs): Figur bewegt sich liegend; Bilder von schräg oben für ein GIF. Aufruf: node tools/pruefen_robben.mjs <ordner> [figur]
import fs from 'node:fs';
import { chromeStarten, tabOeffnen } from './cdp.mjs';
import { starte } from '../zombi3d/server/index.mjs';
import { SpielRaum } from '../zombi3d/server/raum.mjs';
import { offenerPlatz } from '../zombi3d/tests/hilfe.mjs';

const DIR = process.argv[2] || 'bilder_robben', FIGUR = process.argv[3] || 'bw_m5', PORT = +(process.env.PORT || 2695), BILDER = 24;
fs.mkdirSync(DIR, { recursive: true });
const sleep = ms => new Promise(r => setTimeout(r, ms));
const server = await starte({ port: PORT, leise: true, optionen: { zombies_grund: 0, zombies_je_spieler: 0, horde_je_spieler: 0, menschen: 0 } });
const chrome = await chromeStarten({ port: PORT + 1000, groesse: '1280,720' });
try {
  const A = await tabOeffnen(chrome.port, `http://127.0.0.1:${PORT}/index.html?auto=1&name=Probe&figur=jana&sprache=aus&zeit=13:00&wetter=aus`, { breite: 1280, hoehe: 720 });
  if (!await A.warteBis('window.__bereit === true && !!window.__z3d?.netz?.id', 180000)) throw new Error('Start: ' + A.fehler.slice(0, 3));
  const r = [...SpielRaum.alle].at(-1), id = await A.ev('__z3d.netz.id'), la = r.lauf.get(id), o = offenerPlatz(20);
  r.zombies.nachschubAn = false; r.zombies.liste.clear(); Object.assign(la, { schutzT: 9999, lp: 100, x: o.x, z: o.z, blick: 0 }); la.suUnsterblich = true;
  await A.ev("__z3d.szene.qualitaetSetzen?.('mittel')"); await A.warteBis('__z3d.fps > 1', 120000); await sleep(2500);
  await A.ev(`(() => { const st = document.createElement('style'); st.textContent = 'body > *:not(canvas) { visibility: hidden !important; }'; document.head.append(st); })()`);
  await A.ev(`(async () => {
    const T = __z3d, THREE = await import('three'), { Figur, figurLaden } = await import('./figur.mjs'), LW = await import('./lagewechsel.mjs');
    await LW.lageBewegungLaden(); T.kameraFrei = true; T.eigene.gruppe.visible = false;
    const p = T.eigene.gruppe.position, x0 = p.x + 6, z = p.z + 3, y = T.gelaende.hoeheAn(x0, z, 0), c = T.szene.kamera;
    const fig = new Figur(await figurLaden(${JSON.stringify(FIGUR)}), 'Bot Ida', T.waffenModelle); T.szene.scene.add(fig.gruppe);
    let x = x0;
    const takt = (anim, v) => { const dt = 1 / 60; x += v * dt; fig.setzeAnim(anim, { waffe: 'gewehr', zielt: false, richtung: 'vor' }); fig.setzePose(x, y, z, Math.PI / 2); fig.aktualisieren(dt);
      fig.haltungAnwenden(dt, new THREE.Vector3(x + 30, y + 1.5, z), false); };
    window.__pl = {
      start() { for (let i = 0; i < 90; i++) takt('stehen', 0); for (let i = 0; i < 300; i++) takt('liegen', 0); for (let i = 0; i < 60; i++) takt('kriechen', 0.7); },
      async bild(n, art) { for (let i = 0; i < n; i++) takt('kriechen', 0.7);
        const s = () => { if (art === 'hinten') { c.position.set(x - 2.1, y + 1.1, z + 0.01); c.lookAt(x - 0.6, y, z); } else if (art === 'oben') { c.position.set(x - 0.2, y + 3.2, z + 0.01); c.lookAt(x + 0.1, y, z); } else { c.position.set(x + 1.6, y + 1.1, z - 2.0); c.lookAt(x, y + 0.2, z); } c.updateMatrixWorld(); };
        s(); await new Promise(res => requestAnimationFrame(() => { s(); requestAnimationFrame(res); })); },
    };
  })()`);
  const sharp = (await import('sharp')).default;
  await A.ev('__pl.start()');
  const jeBild = Math.round(0.9 / 0.7 * 60 / BILDER);   // ein Doppelschritt
  for (const art of ['schraeg', 'oben', 'hinten']) for (let i = 0; i < BILDER; i++) {
    await A.ev(`__pl.bild(${jeBild}, '${art}')`);
    const s = await A.rufe('Page.captureScreenshot', { format: 'png', clip: { x: 340, y: 110, width: 600, height: 500, scale: 1 } });
    await sharp(Buffer.from(s.result.data, 'base64')).png().toFile(`${DIR}/${art}_${String(i).padStart(2, '0')}.png`);
  }
} finally { await chrome.stop?.(); await chrome.beenden?.(); await server.gracefullyShutdown?.(false).catch(() => {}); }
process.exit(0);

// 0.99.22 Sichtprüfung Paket 2: Figur wie im Spiel (setzeAnim 'liegen', Namensschild) – Hinlegen/Aufstehen mit und ohne Gewehr, liegend 20°/70° seitlich zielen.
// Aufruf: node tools/pruefen_liegen.mjs <bilderordner> [figur]   (Server PORT, Vorgabe 2675; Chrome PORT + 1000)
import fs from 'node:fs';
import path from 'node:path';
import { chromeStarten, tabOeffnen } from './cdp.mjs';
import { starte } from '../zombi3d/server/index.mjs';
import { SpielRaum } from '../zombi3d/server/raum.mjs';
import { offenerPlatz } from '../zombi3d/tests/hilfe.mjs';

const DIR = process.argv[2] || 'bilder_liegen', FIGUR = process.argv[3] || 'bw_m5', PORT = +(process.env.PORT || 2675);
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
    const p = T.eigene.gruppe.position, x = p.x + 6, z = p.z + 3, y = T.gelaende.hoeheAn(x, z, 0), basis = Math.PI / 2;
    let fig = null, st = { anim: 'stehen', waffe: 'gewehr', blick: basis };
    const c = T.szene.kamera;
    window.__pl = {
      async neu(name) { fig?.gruppe.removeFromParent(); fig = new Figur(await figurLaden(name), 'Bot Ida', T.waffenModelle); T.szene.scene.add(fig.gruppe); },
      setze(o) { Object.assign(st, o); },
      lauf(s) { for (let t = 0; t < s - 1e-6; t += 1 / 60) { const dt = 1 / 60;
        fig.setzeAnim(st.anim, { waffe: st.waffe, zielt: false, richtung: 'vor' }); fig.setzePose(x, y, z, st.blick); fig.aktualisieren(dt); fig.schildAnpassen(c);
        fig.haltungAnwenden(dt, new THREE.Vector3(x + Math.sin(st.blick) * 30, y + 1.5, z + Math.cos(st.blick) * 30), false); }
        return { liegeBlick: +((fig.liegeBlick ?? 0) - basis).toFixed(2), schildY: fig.schild ? +fig.schild.getWorldPosition(new THREE.Vector3()).y.toFixed(2) - y : null, waffeSichtbar: fig.waffenObjekt?.visible ?? null, anschlag: !!fig.anschlag }; },
      async rahmen(art) {
        const v = art === 'oben' ? [x - 1.2, y + 3.4, z + 0.01, x + 0.4, y, z] : [x + 0.3, y + 1.3, z - 4.2, x + 0.3, y + 0.8, z];
        c.position.set(v[0], v[1], v[2]); c.lookAt(v[3], v[4], v[5]); c.updateMatrixWorld();
        await new Promise(res => requestAnimationFrame(() => { c.position.set(v[0], v[1], v[2]); c.lookAt(v[3], v[4], v[5]); c.updateMatrixWorld(); requestAnimationFrame(res); }));
      },
    };
  })()`);
  const sharp = (await import('sharp')).default, B = 320, teile = [];
  let zeile = 0, spalte = 0;
  const bild = async (text, art = 'seite') => {
    await A.ev(`__pl.rahmen('${art}')`);
    const s = await A.rufe('Page.captureScreenshot', { format: 'png', clip: { x: 240, y: 60, width: 800, height: 600, scale: 1 } });
    const svg = Buffer.from(`<svg width="${B}" height="${B}"><rect x="0.5" y="0.5" width="${B - 1}" height="${B - 1}" fill="none" stroke="#666"/><rect x="0" y="0" width="${B}" height="22" fill="#fff" opacity="0.8"/><text x="6" y="16" font-size="14" font-family="sans-serif">${text}</text></svg>`);
    teile.push({ input: await sharp(Buffer.from(s.result.data, 'base64')).resize(B, B, { fit: 'cover' }).composite([{ input: svg }]).png().toBuffer(), left: spalte++ * B, top: zeile * B });
  };
  await A.ev(`__pl.neu(${JSON.stringify(FIGUR)})`);
  for (const waffe of ['gewehr', 'faust']) {
    spalte = 0;
    await A.ev(`__pl.setze({ anim: 'stehen', waffe: '${waffe}', blick: Math.PI / 2 })`); console.log(waffe, 'steht', JSON.stringify(await A.ev('__pl.lauf(1.5)'))); await bild(`${waffe}: steht`);
    await A.ev(`__pl.setze({ anim: 'liegen' })`);
    for (const t of [0.5, 1.0]) { console.log(waffe, 'ab', t, JSON.stringify(await A.ev('__pl.lauf(0.5)'))); await bild(`${waffe}: hinlegen ${t} s`); }
    console.log(waffe, 'liegt', JSON.stringify(await A.ev('__pl.lauf(1.5)'))); await bild(`${waffe}: liegt`);
    await A.ev(`__pl.setze({ blick: Math.PI / 2 + 20 * Math.PI / 180 })`); console.log(waffe, '20°', JSON.stringify(await A.ev('__pl.lauf(1.0)'))); await bild(`${waffe}: zielt 20° (oben)`, 'oben');
    await A.ev(`__pl.setze({ blick: Math.PI / 2 + 70 * Math.PI / 180 })`); console.log(waffe, '70° kurz', JSON.stringify(await A.ev('__pl.lauf(0.1)'))); await bild(`${waffe}: 70° nach 0,1 s (oben)`, 'oben');
    console.log(waffe, '70°', JSON.stringify(await A.ev('__pl.lauf(1.0)'))); await bild(`${waffe}: 70° nach 1,1 s (oben)`, 'oben');
    await A.ev(`__pl.setze({ anim: 'stehen', blick: Math.PI / 2 })`); console.log(waffe, 'auf', JSON.stringify(await A.ev('__pl.lauf(0.6)'))); await bild(`${waffe}: aufstehen 0,6 s`);
    console.log(waffe, 'steht', JSON.stringify(await A.ev('__pl.lauf(2.0)'))); await bild(`${waffe}: steht wieder`);
    zeile++;
  }
  await sharp({ create: { width: B * 9, height: B * zeile, channels: 3, background: '#fff' } }).composite(teile).png().toFile(path.join(DIR, 'liegen.png'));
  console.log('Fehler:', JSON.stringify(A.fehler.slice(0, 5)));
} finally { chrome.beenden(); await server.gracefullyShutdown(false).catch(() => {}); process.exit(0); }

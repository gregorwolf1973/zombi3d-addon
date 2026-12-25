// 20.12. Prüfbilder der Visiere aus der Spielansicht (Ego, Maus): je Waffe Hüfte und Zielen. Echtes Zielen (rechte Maustaste
// gedrückt), also auch mit dem Zielzoom der Welt. Eigener Server (Port VB_PORT, Vorgabe 2632) und Chrome (VB_CDP, 9632). Bilder nach VB_DIR mit Vorsatz VB_VOR.
// Aufruf: node tools/visier_bilder.mjs [gewehr,pistole,…]   VB_GROESSE=1280x720   VB_AUGEN=0.11 (Augenabstand Holo-Visier, wie der Testmenü-Regler)
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { chromeStarten, tabOeffnen } from './cdp.mjs';
import { starte } from '../zombi3d/server/index.mjs';
import { SpielRaum } from '../zombi3d/server/raum.mjs';
import { offenerPlatz } from '../zombi3d/tests/hilfe.mjs';

const hier = path.dirname(fileURLToPath(import.meta.url));
const DIR = process.env.VB_DIR || path.join(hier, '..', 'bilder_visier'), VOR = process.env.VB_VOR || ''; fs.mkdirSync(DIR, { recursive: true });
const WAFFEN = (process.argv[2] || 'gewehr').split(','), [B, H] = (process.env.VB_GROESSE || '1280x720').split('x').map(Number);
const PORT = +(process.env.VB_PORT || 2632), CDP = +(process.env.VB_CDP || 9632), sleep = ms => new Promise(r => setTimeout(r, ms));
const server = await starte({ port: PORT, leise: true, optionen: { zombies_grund: 0, zombies_je_spieler: 0, horde_je_spieler: 0 } });
const chrome = await chromeStarten({ port: CDP });
try {
  const A = await tabOeffnen(chrome.port, `http://127.0.0.1:${PORT}/index.html?auto=1&name=ego&figur=mia&sprache=aus${process.env.VB_URL_ZUSATZ ?? ''}`, { breite: B, hoehe: H });
  if (!await A.warteBis('window.__bereit === true && !!window.__z3d.netz.id', 180000)) throw new Error('Start: ' + A.fehler.slice(0, 3));
  const r = [...SpielRaum.alle].at(-1), la = r.lauf.get(await A.ev('__z3d.netz.id')), o = offenerPlatz(16);
  r.zombies.nachschubAn = false; r.zombies.liste.clear(); Object.assign(la, { schutzT: 9999, lp: 100, x: o.x, z: o.z, blick: Math.PI });
  await A.ev("__z3d.szene.qualitaetSetzen('mittel')"); await A.warteBis('__z3d.fps > 1', 120000);
  if (process.env.VB_HUEFTE) await A.ev(`window.__paketTest = { huefte: ${process.env.VB_HUEFTE} }`);   // Entwurf: Hüftversatz des Ego-Pakets (client/egopaket.mjs huefte)
  if (process.env.VB_AUGEN) await A.ev(`localStorage.setItem('zombi3d.visier.augen', '${process.env.VB_AUGEN}')`);
  await A.ev(`(() => { const T = __z3d; T.steuerung.egoModus = true; T.steuerung.pitch = 0.03;
    const st = document.createElement('style'); st.textContent = 'body > *:not(canvas) { visibility: hidden !important; }'; if (!${!!process.env.VB_HUD}) document.head.append(st); })()`);   // VB_HUD=1: Einblendungen (Zielfernrohr-Bild, Fadenkreuz) zeigen
  for (const w of WAFFEN) {
    await A.ev(`(() => { const T = __z3d; T.wk.inv = { ...T.wk.inv, a: 1, p: [['${w}', 30], null] }; })()`); await sleep(1200);
    if (process.env.VB_ANLEGEN) for (const ms of process.env.VB_ANLEGEN.split(',').map(Number)) {   // VB_ANLEGEN=80,160: Bilder mitten im Anlegen (ms nach Zielbeginn)
      await A.ev(`__z3d.steuerung.zielen = false`); await sleep(1200); await A.ev(`__z3d.steuerung.zielen = true`); await sleep(ms);
      const s = await A.rufe('Page.captureScreenshot', { format: 'jpeg', quality: 88 }); fs.writeFileSync(path.join(DIR, `${VOR}${w}_anlegen${ms}.jpg`), Buffer.from(s.result.data, 'base64'));
    }
    const bilder = { huefte: { zielen: false, zf: 0 }, zielen: { zielen: true, zf: 0 } }; for (const n of (process.env.VB_ZF ?? '').split(',').filter(Boolean)) bilder[`zielen_zf${n}`] = { zielen: true, zf: +n };   // VB_ZF=1,2: weitere Zoomstufen
    for (const [name, z] of Object.entries(bilder)) {
      await A.ev(`(() => { const T = __z3d; T.wk._zfJe = { ...(T.wk._zfJe ?? {}), ${w === 'gewehr' || w === 'gl40' ? w : 'scharf'}: ${z.zf} }; T.steuerung.zielen = ${z.zielen}; T.steuerung.pitch = 0.03; })()`); await sleep(1600);
      if (process.env.VB_OHNE_VISIER) await A.ev(`(() => { const o = __z3d.ego.obj; o?.traverse(x => { if (x.name === 'visier') x.visible = false; }); })()`);   // angebautes Visier ausblenden (Modell-Kimme prüfen)
      const s = await A.rufe('Page.captureScreenshot', { format: 'jpeg', quality: 88 }); fs.writeFileSync(path.join(DIR, `${VOR}${w}_${name}.jpg`), Buffer.from(s.result.data, 'base64'));
      console.log(`${w}_${name}`, JSON.stringify(await A.ev(`(() => { const v = __z3d.ego._vis, k = __z3d.szene.kamera; return { fov: +k.fov.toFixed(1), augen: v ? +v.augen.toFixed(3) : null, achse: v?.holo ? v.holo.holoGlas.uniforms.uAchse.value.toArray().map(x => +x.toFixed(3)) : null }; })()`)));
    }
  }
  console.log('Fehler:', JSON.stringify(A.fehler.slice(0, 12)));
} finally { chrome.beenden(); await server.gracefullyShutdown(false).catch(() => {}); process.exit(0); }

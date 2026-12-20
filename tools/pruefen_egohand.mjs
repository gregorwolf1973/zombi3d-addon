// Sichtprüfung Ego-Hände (E14): ein Spieler, eigener Server (Port 2614) und Chrome (Port 9614). Bilder nach EGO_DIR (Standard bilder_ego/) mit Vorsatz EGO_VOR.
// Je Waffe Hüfte, Gehen, Rennen, Zielen, Nachladen (drei Zeitpunkte), Rückstoß; dazu Handy-Breitbild und eine Schrägansicht auf das Viewmodel. Misst Handgelenk-Verdrehung und -Knick.
// Aufruf:  node tools/pruefen_egohand.mjs [gewehr,schrot,pistole,…] [bild1,bild2,…]
// EGO_ARME=arm3|arm5|arm6 prüft ein anderes Armmodell (über die Verwaltungs-Einstellung); EGO_PORT / EGO_CDP verlegen Server und Chrome.
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { chromeStarten, tabOeffnen } from './cdp.mjs';
import { starte } from '../zombi3d/server/index.mjs';
import { SpielRaum } from '../zombi3d/server/raum.mjs';
import { offenerPlatz } from '../zombi3d/tests/hilfe.mjs';

const hier = path.dirname(fileURLToPath(import.meta.url));
const DIR = process.env.EGO_DIR || path.join(hier, '..', 'bilder_ego'), VOR = process.env.EGO_VOR || ''; fs.mkdirSync(DIR, { recursive: true });
const WAFFEN = (process.argv[2] || 'gewehr,schrot,pistole,faust,messer,schlaeger').split(','), NUR = process.argv[3]?.split(',') ?? (process.env.EGO_BILDER ? Object.keys(JSON.parse(process.env.EGO_BILDER)) : null);
const PORT = +(process.env.EGO_PORT || 2614), CDP = +(process.env.EGO_CDP || 9614), sleep = ms => new Promise(r => setTimeout(r, ms));
// Bildname → Zustand (Überschreibung von EgoSicht.aktualisieren)
const BILDER = process.env.EGO_BILDER ? JSON.parse(process.env.EGO_BILDER) : { huefte: {}, gehen: { anim: 'gehen' }, rennen: { anim: 'rennen' }, zielen: { zielF: 1 }, laden20: { laden: 0.2 }, laden50: { laden: 0.5 }, laden80: { laden: 0.8 }, ruck: { ruck: 0.05 }, handy: { format: [844, 390] }, handyz: { format: [844, 390], zielF: 1 }, feuer: { feuer: true }, feuerz: { feuer: true, zielF: 1 }, schraeg: { schraeg: true } };   // EGO_BILDER (JSON) ersetzt die Liste, z. B. zum Ausprobieren: {"v1":{"lage":{"stuetz":{…}}}} überschreibt Felder aus egolage.json
const server = await starte({ port: PORT, leise: true, optionen: { zombies_grund: 0, zombies_je_spieler: 0, horde_je_spieler: 0 } });
const chrome = await chromeStarten({ port: CDP });
try {
  const A = await tabOeffnen(chrome.port, `http://127.0.0.1:${PORT}/index.html?auto=1&name=ego&figur=mia&sprache=aus${process.env.EGO_URL_ZUSATZ ?? ''}`, { breite: 960, hoehe: 540 });
  if (!await A.warteBis('window.__bereit === true && !!window.__z3d.netz.id', 180000)) throw new Error('Start: ' + A.fehler.slice(0, 3));
  const r = [...SpielRaum.alle].at(-1), la = r.lauf.get(await A.ev('__z3d.netz.id')), o = offenerPlatz(16);
  if (process.env.EGO_ARME) { server.einstellungenAnwenden({ egoansicht: { arme: process.env.EGO_ARME } }); if (!await A.warteBis(`__z3d.ego.armModell === '${process.env.EGO_ARME}'`, 60000)) throw new Error('Armmodell nicht geladen'); }
  r.zombies.nachschubAn = false; r.zombies.liste.clear(); Object.assign(la, { schutzT: 9999, lp: 100, x: o.x, z: o.z, blick: Math.PI });
  await A.ev("__z3d.szene.qualitaetSetzen('mittel')"); await A.warteBis('__z3d.fps > 1', 120000);
  await A.ev(`(() => { const T = __z3d, e = T.ego, alt = e.aktualisieren.bind(e); window.__zu = {};
    e.aktualisieren = (dt, z) => { const u = window.__zu; if (u.ruck) e.ruck = u.ruck; if (u.feuer) { e.feuer(); e.blitzG = 0.15; e.blitz.material.rotation = 0.6; } const k = e.kamera; if (u.schraeg) { k.position.set(-0.55, 0.12, 0.05); k.lookAt(0.05, -0.24, -0.45); } else if (u.hoch) { k.position.set(0.06, 0.25, 0.25); k.lookAt(0, -0.02, -0.9); } else if (u.seite) { k.position.set(-0.75, 0.03, -0.42); k.lookAt(0, -0.02, -0.42); } else { k.position.set(0, 0, 0); k.quaternion.identity(); }
      return alt(dt, { ...z, ...(u.anim ? { anim: u.anim } : {}), ...(u.zielF != null ? { zielF: u.zielF } : {}), ...(u.laden != null ? { laden: u.laden } : {}) }); };
    T.steuerung.egoModus = true; T.steuerung.pitch = 0.08;
    const st = document.createElement('style'); st.textContent = 'body > *:not(canvas) { visibility: hidden !important; } #fadenkreuz, #fadenkreuz * { visibility: visible !important; } #fadenkreuz.ohne i { display: block !important; opacity: 0.45; }'; document.head.append(st); })()`);
  const mass = {};
  for (const w of WAFFEN) {
    const nah = ['faust', 'messer', 'schlaeger'].includes(w);
    await A.ev(`(() => { const T = __z3d; T.wk.inv = ${nah ? `{ ...T.wk.inv, a: 0, nk: ${w === 'faust' ? 'null' : `'${w}'`} }` : `{ ...T.wk.inv, a: 1, p: [['${w}', 10], null] }`}; })()`);
    await sleep(900);
    for (const [name, zu] of Object.entries(BILDER)) {
      if (NUR ? !NUR.includes(name) : (nah || w === 'pistole') && !['huefte', 'zielen', 'laden50', 'handy', 'handyz'].includes(name)) continue;
      if (nah && /laden|zielen/.test(name)) continue;
      const [b, h] = zu.format ?? [960, 540];
      await A.rufe('Emulation.setDeviceMetricsOverride', { width: b, height: h, deviceScaleFactor: 1, mobile: false });
      await A.ev(`(() => { const u = window.__zu = ${JSON.stringify(zu)}, l = __z3d.ego.lage.waffen; window.__paketTest = u.paket ?? null; if (u.lage) Object.assign(l['${w}'] ?? (l['${w}'] = {}), u.lage); const e = __z3d.ego; e.obj?.scale.setScalar(l[e.art]?.skala ?? 1); })()`); await sleep(1100);
      const s = await A.rufe('Page.captureScreenshot', { format: 'jpeg', quality: 82 }); fs.writeFileSync(path.join(DIR, `${VOR}${w}_${name}.jpg`), Buffer.from(s.result.data, 'base64'));
      // Messung linker und rechter Arm: Knick = Winkel Unterarmachse ↔ Handrichtung, Verdrehung = Rolle der Hand gegen den Unterarm (gegenüber der Ruhepose), Griffabstand
      mass[`${w}_${name}`] = await A.ev(`(() => { const e = __z3d.ego, V = __z3d.szene.kamera.position.constructor; return Object.fromEntries(['L', 'R'].map(S => { const a = e.arme[S], p = k => k.getWorldPosition(new V()), E = p(a.unter), H = p(a.ende), u = H.clone().sub(E).normalize(), f = new V(1, 0, 0).transformDirection(a.rahmen.matrixWorld);
        const t = e.messen?.(S); return [S, {  knick: +(t?.knick ?? u.angleTo(f) * 180 / Math.PI).toFixed(0), dreh: t == null ? null : +t.dreh.toFixed(0), unterarm: u.toArray().map(v => +v.toFixed(2)), ellbogen: E.toArray().map(v => +v.toFixed(2)), hand: H.toArray().map(v => +v.toFixed(2)) }]; })); })()`);
    }
  }
  if (process.env.EGO_EVAL) console.log('EVAL', JSON.stringify(await A.ev(process.env.EGO_EVAL)));   // Fehlersuche: beliebiger Ausdruck im Spiel
  fs.writeFileSync(path.join(DIR, `${VOR}masse.json`), JSON.stringify(mass, null, 1));
  for (const [k, v] of Object.entries(mass)) if (/_(huefte|zielen|laden50)$/.test(k)) console.log(k, 'L', JSON.stringify(v.L), 'R knick', v.R.knick, 'dreh', v.R.dreh);
  console.log('Fehler:', JSON.stringify(A.fehler.slice(0, 12)));
} finally { chrome.beenden(); await server.gracefullyShutdown(false).catch(() => {}); process.exit(0); }

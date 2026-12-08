// 0.76.0 Aus dem Fenster schauen und schießen (echtes Chrome, ohne google-chrome übersprungen): Spieler im Obergeschoss am Fenster, Ego- und
// Schulterblick hinaus, ein Schuss nach draußen trifft keine Wand. Bilder mit BILDER=<Ordner>.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { mkdirSync } from 'node:fs';
import path from 'node:path';
import { chromeStarten, tabOeffnen } from '../../tools/cdp.mjs';
import { starte } from '../server/index.mjs';
import { SpielRaum } from '../server/raum.mjs';
import { stellungsPosten } from '../server/gegner_stellung.mjs';
import { schiesse } from '../gemeinsam/schuss.mjs';
import { freierPort } from './hilfe.mjs';

let chromeDa = true; try { execFileSync('google-chrome', ['--version'], { stdio: 'ignore' }); } catch { chromeDa = false; }
const sleep = ms => new Promise(r => setTimeout(r, ms));
const BILDER = process.env.BILDER; if (BILDER) mkdirSync(BILDER, { recursive: true });

test('Aus dem Fenster schauen und schießen', { skip: !chromeDa, timeout: 300000 }, async () => {
  const port = await freierPort(), server = await starte({ port, leise: true, optionen: { spielart: 'gefecht', zombies_grund: 0, menschen: 0 } });
  const chrome = await chromeStarten({ port: await freierPort(), groesse: '1280,720' });
  try {
    const A = await tabOeffnen(chrome.port, `http://127.0.0.1:${port}/?auto&name=Probe&sprache=aus&zeit=13:00`, { breite: 1280, hoehe: 720 });
    assert.ok(await A.warteBis('window.__z3d && !!__z3d.netz.id', 150000), 'Spiel läuft ' + JSON.stringify(A.fehler.slice(0, 3)));
    const id = await A.ev('__z3d.netz.id'), raum = [...SpielRaum.alle].find(r => r.lauf.has(id)), l = raum.lauf.get(id), welt = raum.welt;
    l.schutzT = 9999; Object.assign(raum.einst.truppen, { grund: 0, jeSpieler: 0, haeuser: 0 });
    // ein Obergeschoss-Fenster nahe beim Spieler
    let wahl = null;
    for (const h of [...welt.innen.haeuser].sort((a, b) => Math.hypot(a.bbox[0] - l.x, a.bbox[1] - l.z) - Math.hypot(b.bbox[0] - l.x, b.bbox[1] - l.z))) {
      if (!h.plan?.og || h.plan.halle) continue;
      const p = stellungsPosten(welt.innen, h, 1, welt.kollision)[0]; if (p) { wahl = p; break; }
    }
    assert.ok(wahl, 'OG-Fenster gefunden');
    const nx = wahl.fx - wahl.x, nz = wahl.fz - wahl.z, n = Math.hypot(nx, nz), yaw = Math.atan2(-nx / n, -nz / n);   // Kamera-yaw: 0 = nach −z
    l.x = wahl.fx - nx / n * 0.6; l.z = wahl.fz - nz / n * 0.6; l.ebene = 1; l.queue.length = 0; await sleep(3500);
    await A.ev(`(() => { const s = __z3d.steuerung; s.yaw = ${yaw}; s.pitch = 0.08; s.egoModus = true; })()`); await sleep(2000);
    if (BILDER) await A.shot(path.join(BILDER, '1_ego_fenster.png'));
    await A.ev(`(() => { const s = __z3d.steuerung; s.egoModus = false; s.pitch = 0.25; })()`); await sleep(2000);
    if (BILDER) await A.shot(path.join(BILDER, '2_schulter_fenster.png'));
    // Schuss vom Auge hinaus (wie der Server ihn rechnet): keine Wand
    const y = welt.gelaende.hoeheAn(l.x, l.z, 1) + 1.5, r = schiesse({ o: [l.x, y, l.z], auge: [l.x, y, l.z], d: (q => q.map(c => c / Math.hypot(...q)))([nx / n, -0.12, nz / n]), reichweite: 40, kollision: welt.kollision, gelaende: welt.gelaende, ebene: 1, ziele: [] });
    assert.notEqual(r.art, 'wand', 'Schuss geht durchs Fenster: ' + JSON.stringify(r));
    const ich = await A.ev('({ e: __z3d.netz.vor.ebene, x: __z3d.netz.vor.x, z: __z3d.netz.vor.z, fehler: 0 })');
    assert.equal(ich.e, 1, 'Client sieht Obergeschoss');
  } finally { chrome.beenden(); await server.gracefullyShutdown(false).catch(() => {}); }
});

// Sanitätsstelle im echten Chrome (ohne google-chrome übersprungen): Platz an einer Straße beim Start, Unimog mit Rotem Kreuz und Feldbetten gezeichnet,
// Wagen sperrt, Verwundete werden versorgt. Bilder mit BILDER=<Ordner>.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { mkdirSync } from 'node:fs';
import path from 'node:path';
import { chromeStarten, tabOeffnen } from '../../tools/cdp.mjs';
import { starte } from '../server/index.mjs';
import { SpielRaum } from '../server/raum.mjs';
import { SAN, sanTeile } from '../gemeinsam/sanitaet.mjs';
import { freierPort } from './hilfe.mjs';

let chromeDa = true; try { execFileSync('google-chrome', ['--version'], { stdio: 'ignore' }); } catch { chromeDa = false; }
const sleep = ms => new Promise(r => setTimeout(r, ms));
const BILDER = process.env.BILDER; if (BILDER) mkdirSync(BILDER, { recursive: true });

test('Sanitätsstelle: Platz an der Straße, gezeichnet, Wagen sperrt, Verwundete werden versorgt', { skip: !chromeDa, timeout: 300000 }, async () => {
  const port = await freierPort(), server = await starte({ port, leise: true, optionen: { spielart: 'gefecht', zombies_grund: 0, menschen: 0 } });
  const chrome = await chromeStarten({ port: await freierPort(), groesse: '1280,720' });
  try {
    const A = await tabOeffnen(chrome.port, `http://127.0.0.1:${port}/?name=Sani&sprache=aus&zeit=13:00&auto=1`, { breite: 1280, hoehe: 720 });
    assert.ok(await A.warteBis('!!window.__z3d?.netz?.id && !!window.__bereit', 150000), 'Spiel läuft ' + JSON.stringify(A.fehler.slice(0, 3)));
    const id = await A.ev('__z3d.netz.id'), raum = [...SpielRaum.alle].find(r => r.lauf.has(id)), l = raum.lauf.get(id), p = raum.sanitaet.platz, k = raum.welt.kollision;
    assert.ok(p, 'Platz gefunden'); const d = Math.hypot(p.x - raum.welt.start[0].x, p.z - raum.welt.start[0].z); assert.ok(d >= SAN.nahMin && d <= SAN.nahMax, 'beim Start: ' + Math.round(d) + ' m');
    const t = sanTeile(p.x, p.z, p.w); assert.equal(t.betten.length, SAN.betten);
    assert.equal(k.blockiert(p.x, p.z, 0.3), true, 'Wagen sperrt'); assert.equal(k.blockiert(t.betten[0].x, t.betten[0].z, 0.3), true, 'Bett sperrt Soldaten'); assert.equal(k.blockiert(t.betten[0].x, t.betten[0].z, 0.3, 0, { nied: true }), false, 'Spieler steigt darüber');
    const lx = (p.x + t.betten[0].x) / 2 + (t.betten[0].x - p.x) * 0.12, lz = (p.z + t.betten[0].z) / 2 + (t.betten[0].z - p.z) * 0.12; assert.equal(k.blockiert(lx, lz, 0.4), false, 'Durchgang zwischen Wagen und Betten');
    assert.ok(await A.warteBis('!!__z3d.sanitaet.gruppe && __z3d.sanitaet.gruppe.children[0].children.length >= 4 && __z3d.sanitaet.gruppe.getObjectByName("feldbetten")?.geometry.attributes.position.count > 1000', 10000), 'gezeichnet: Wagen mit Kreuzen und Feldbetten (alle Betten sind ein Netz)');
    assert.equal(await A.ev(`__z3d.kollision?.blockiert?.(${p.x}, ${p.z}, 0.3) ?? __z3d.sanitaet.kollision.blockiert(${p.x}, ${p.z}, 0.3)`), true, 'Kollision auch im Client');
    l.suUnsterblich = true; Object.assign(l, { x: lx, z: lz, lp: 40 }); await sleep(3000); assert.ok(l.lp > 48 && l.lp <= 100, 'wird versorgt: ' + l.lp);
    if (BILDER) for (const [n, vor, quer, hoch] of [['1_sanitaet_seite.png', 6, 13, 4], ['2_sanitaet_oben.png', 8, 9, 14]]) {
      const ux = Math.sin(p.w), uz = Math.cos(p.w);
      for (let i = 0; i < 3; i++) { await A.ev(`(() => { const q = __z3d; q.kameraFrei = true; const y = q.gelaende.terrainAn(${p.x}, ${p.z}); q.szene.kamera.position.set(${p.x + ux * vor - uz * quer}, y + ${hoch}, ${p.z + uz * vor + ux * quer}); q.szene.kamera.lookAt(${p.x + ux * 6}, y + 1, ${p.z + uz * 6}); })()`); await sleep(700); }
      await A.shot(path.join(BILDER, n));
    }
    assert.deepEqual(A.fehler, [], 'keine Fehler in der Konsole');
  } finally { chrome.beenden(); await server.gracefullyShutdown(false).catch(() => {}); }
});

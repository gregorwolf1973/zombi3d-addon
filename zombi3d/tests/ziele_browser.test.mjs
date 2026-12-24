// 0.78.0 alle Ziel-Fahrzeuge im echten Chrome (ohne google-chrome übersprungen): jedes einzeln nahe beim Spieler aufgestellt, Modell geladen, Bild je Fahrzeug (BILDER=<Ordner>)
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { mkdirSync } from 'node:fs';
import path from 'node:path';
import { chromeStarten, tabOeffnen } from '../../tools/cdp.mjs';
import { starte } from '../server/index.mjs';
import { SpielRaum } from '../server/raum.mjs';
import { ZIELARTEN, NUR_POOL, zielSeite, zielAktiv } from '../gemeinsam/fahrzeuge.mjs';
import { jenseits } from '../gemeinsam/front.mjs';
import { freierPort } from './hilfe.mjs';

let chromeDa = true; try { execFileSync('google-chrome', ['--version'], { stdio: 'ignore' }); } catch { chromeDa = false; }
const sleep = ms => new Promise(r => setTimeout(r, ms));
const BILDER = process.env.BILDER; if (BILDER) mkdirSync(BILDER, { recursive: true });

test('Ziel-Fahrzeuge: aufstellen je Seite, im Bild', { skip: !chromeDa, timeout: 400000 }, async () => {
  const port = await freierPort(), server = await starte({ port, leise: true, optionen: { spielart: 'gefecht', zombies_grund: 0, menschen: 0 } });
  const chrome = await chromeStarten({ port: await freierPort(), groesse: '1280,720' });
  try {
    const A = await tabOeffnen(chrome.port, `http://127.0.0.1:${port}/?auto&name=Probe&sprache=aus&zeit=13:00`, { breite: 1280, hoehe: 720 });
    assert.ok(await A.warteBis('window.__z3d && !!__z3d.netz.id', 150000), 'Spiel läuft ' + JSON.stringify(A.fehler.slice(0, 3)));
    const id = await A.ev('__z3d.netz.id'), raum = [...SpielRaum.alle].find(r => r.lauf.has(id)), l = raum.lauf.get(id), f = raum.gegner.front;
    l.suUnsterblich = true; raum.einst.truppen.grund = 0; raum.einst.truppen.jeSpieler = 0; raum.einst.truppen.haeuser = 0;
    await sleep(2000);
    // von selbst: Ziele der Seite N jenseits der Linie; die der Bundeswehr erst, wenn jemand auf Seite N spielt
    const stehen = art => raum.fahr.liste.filter(g => g.art === art && g.nr !== undefined && g.x < 1e5);
    for (const art of ZIELARTEN) if (zielSeite(art) === 'n' && zielAktiv(art)) assert.ok(stehen(art).every(g => jenseits(f, g) > 0), art + ' jenseits');
    assert.equal(ZIELARTEN.filter(a => zielSeite(a) === 'bw' && zielAktiv(a)).flatMap(stehen).filter(g => !g.klasse).length, 0, 'Bundeswehr-Ziele noch nicht (0.89.0: Puma/Skyranger an den Posten sind fahrbar, keine Ziele)');
    raum.drohnen.zieleAufstellen('bw');
    for (const art of ZIELARTEN) if (zielSeite(art) === 'bw' && zielAktiv(art) && !NUR_POOL[art]) assert.ok(stehen(art).length && stehen(art).every(g => jenseits(f, g) < 0), art + ' diesseits');
    // jedes neue Fahrzeug nahe beim Spieler (zweites Exemplar), Bild schräg von vorn
    for (const art of ZIELARTEN.filter(zielAktiv)) {   // 0.85.1 alle (Bildprobe der Modelle)
      const g = raum.drohnen.zielSetzen(art, l); assert.ok(g, art + ' aufgestellt'); const v = stehen(art).find(q => Math.hypot(q.x - l.x, q.z - l.z) < 100);
      assert.ok(v, art + ' nahe');
      const L = { x: v.x + Math.sin(v.w) * 9 + Math.cos(v.w) * 6, z: v.z + Math.cos(v.w) * 9 - Math.sin(v.w) * 6 };
      for (let i = 0; i < 2; i++) { await A.ev(`(() => { const q = __z3d; q.kameraFrei = true; const y = q.gelaende.terrainAn(${L.x}, ${L.z}); q.szene.kamera.position.set(${L.x}, y + 3.2, ${L.z}); q.szene.kamera.lookAt(${v.x}, q.gelaende.terrainAn(${v.x}, ${v.z}) + 1.2, ${v.z}); })()`); await sleep(1800); }
      if (BILDER) await A.shot(path.join(BILDER, art + '.png'));
    }
    assert.deepEqual(A.fehler, []);
  } finally { chrome.beenden(); await server.gracefullyShutdown(false).catch(() => {}); }
});

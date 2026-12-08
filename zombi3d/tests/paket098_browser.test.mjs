// 0.98.0 Gregor im echten Chrome: dieselbe Stelle mittags bei klar / heiter / bedeckt / trüb / Schauer (Wetterlage über den Server wie im Testmenü). Bilder mit BILDER=<Ordner>.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { mkdirSync } from 'node:fs';
import path from 'node:path';
import { chromeStarten, tabOeffnen } from '../../tools/cdp.mjs';
import { starte } from '../server/index.mjs';
import { SpielRaum } from '../server/raum.mjs';
import { freierPort, offenerPlatz } from './hilfe.mjs';

let chromeDa = true; try { execFileSync('google-chrome', ['--version'], { stdio: 'ignore' }); } catch { chromeDa = false; }
const sleep = ms => new Promise(r => setTimeout(r, ms));
const BILDER = process.env.BILDER; if (BILDER) mkdirSync(BILDER, { recursive: true });

for (const spielart of ['zombies', 'gefecht']) test(`0.98.0 Wetterlagen im Bild (${spielart})`, { skip: !chromeDa, timeout: 300000 }, async () => {
  const port = await freierPort(), server = await starte({ port, leise: true, optionen: { spielart, zombies_grund: 0, zombies_je_spieler: 0, horde_je_spieler: 0, menschen: 0, bots: 0 } });
  const chrome = await chromeStarten({ port: await freierPort(), groesse: '1280,720' });
  try {
    const A = await tabOeffnen(chrome.port, `http://127.0.0.1:${port}/?auto&name=Wetter&sprache=aus&seite=bw&zeit=13:00`, { breite: 1280, hoehe: 720 });
    assert.ok(await A.warteBis('window.__z3d?.wk && !!__z3d.netz.id', 150000), 'Spiel läuft ' + JSON.stringify(A.fehler.slice(0, 3)));
    const id = await A.ev('__z3d.netz.id'), raum = [...SpielRaum.alle].find(r => r.lauf.has(id)), l = raum.lauf.get(id);
    l.suUnsterblich = true; const o = offenerPlatz(40); l.x = o.x; l.z = o.z; l.queue.length = 0; await sleep(1500);
    await A.ev(`(() => { const q = __z3d; q.kameraFrei = true; const y = q.gelaende.terrainAn(${o.x}, ${o.z}); q.szene.kamera.position.set(${o.x}, y + 1.8, ${o.z}); q.szene.kamera.lookAt(${o.x + 30}, y + 14, ${o.z + 30}); })()`);
    const lagen = [['klar', 'klar', 0.08], ['heiter', 'echt', 0.367], ['bedeckt', 'bedeckt', 0.62], ['trueb', 'trueb', 0.95], ['schauer', 'schauer', 0.95]];
    for (const [name, lage, b] of lagen) {
      if (name === 'heiter') { raum.zeit.wetterLage('echt'); raum.zeit.schauerBis = 0; raum.zeit.saat = 10; raum.zeit.einst.wetter = { trueb: 0, schauer: 'aus' }; }
      else if (lage === 'schauer') { raum.zeit.wetterLage('echt'); raum.zeit.einst.wetter = { trueb: 20, schauer: 'normal' }; raum.zeit.schauerJetzt(); }
      else raum.zeit.wetterLage(lage);
      raum.broadcast('zeit', raum.zeit.nachricht());
      if (b !== null) assert.ok(await A.warteBis(`Math.abs(__z3d.szene.bew - ${b}) < 0.03`, 15000), `Bewölkung ${name}: ` + await A.ev('__z3d.szene.bew'));
      await sleep(name === 'schauer' ? 32000 : 3500);   // Schauer: Einblenden
      const z = await A.ev('({ b: __z3d.szene.bew, regen: __z3d.szene.regen, nebel: __z3d.szene.nebel })'); console.log(name, JSON.stringify(z));
      if (name === 'schauer') assert.ok(z.regen > 0.5, 'Schauer sichtbar'); else assert.ok(z.regen < 0.05, 'kein Regen bei ' + name);
      if (BILDER) await A.shot(path.join(BILDER, `p098_${spielart}_${name}.png`));
    }
  } finally { chrome.beenden(); await server.gracefullyShutdown(false).catch(() => {}); }
});

// 0.96.0 Gregor im echten Chrome: Spieler mit drei Bots vor sich (in Deckung/liegend). Bilder mit BILDER=<Ordner>.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { mkdirSync } from 'node:fs';
import path from 'node:path';
import { chromeStarten, tabOeffnen } from '../../tools/cdp.mjs';
import { starte } from '../server/index.mjs';
import { SpielRaum } from '../server/raum.mjs';
import { waffeGeben } from '../server/superuser.mjs';
import { freierPort, bis, offenerPlatz } from './hilfe.mjs';

let chromeDa = true; try { execFileSync('google-chrome', ['--version'], { stdio: 'ignore' }); } catch { chromeDa = false; }
const sleep = ms => new Promise(r => setTimeout(r, ms));
const BILDER = process.env.BILDER; if (BILDER) mkdirSync(BILDER, { recursive: true });

test('0.96.0 Bots liegen vor dem Spieler', { skip: !chromeDa, timeout: 300000 }, async () => {
  const port = await freierPort(), server = await starte({ port, leise: true, optionen: { spielart: 'gefecht', zombies_grund: 0, zombies_je_spieler: 0, horde_je_spieler: 0, menschen: 0, bots: 3, afk_sekunden: 0, vertretung: 0 } });
  const chrome = await chromeStarten({ port: await freierPort(), groesse: '1280,720' });
  try {
    const A = await tabOeffnen(chrome.port, `http://127.0.0.1:${port}/?auto&name=Gregor&sprache=aus&seite=bw&zeit=13:00&wetter=aus`, { breite: 1280, hoehe: 720 });
    assert.ok(await A.warteBis('window.__z3d?.wk && !!__z3d.netz.id', 150000), 'Spiel läuft ' + JSON.stringify(A.fehler.slice(0, 3)));
    const id = await A.ev('__z3d.netz.id'), raum = [...SpielRaum.alle].find(r => r.lauf.has(id)), l = raum.lauf.get(id), o = offenerPlatz(40), front = Math.atan2(Math.SQRT1_2, -Math.SQRT1_2);
    raum.gegner.t = 1e9; Object.assign(raum.einst.truppen, { grund: 0, jeSpieler: 0, haeuser: 0, kolonne: 0, aufklaerung: 0, grossangriff: 0 }); l.suUnsterblich = true;
    const B = raum.bots.botListe(); assert.equal(B.length, 3);
    l.x = o.x; l.z = o.z; l.queue.length = 0;
    for (const [, q] of B) { q.x = o.x - 2; q.z = o.z + 2; waffeGeben(q, 'gewehr'); q.suUnsterblich = true; }
    assert.ok(await bis(() => B.filter(([, q]) => (q.bot.beschossen = raum.zombies.zeit, q.hingelegt) && Math.hypot(q.x - o.x, q.z - o.z) > 9).length >= 2, 60000), 'Bots liegen vor dem Spieler');
    await A.ev(`__z3d.steuerung.yaw = ${front + Math.PI}`);   // Kamera hinter dem Spieler, Blick zur Front
    await sleep(3000);
    if (BILDER) await A.shot(path.join(BILDER, 'p096_bots_vor.png'));
  } finally { chrome.beenden(); await server.gracefullyShutdown(false).catch(() => {}); }
});

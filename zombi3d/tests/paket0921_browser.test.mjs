// 0.92.1 Knalltrauma im echten Chrome: Einschlag in 8 m → Ausgang auf 30 % und dumpf, Piepen; nach 30 s alles wieder normal. Einschlag in 20 m: nichts.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { chromeStarten, tabOeffnen } from '../../tools/cdp.mjs';
import { starte } from '../server/index.mjs';
import { TRAUMA } from '../client/knalltrauma.mjs';
import { freierPort } from './hilfe.mjs';

let chromeDa = true; try { execFileSync('google-chrome', ['--version'], { stdio: 'ignore' }); } catch { chromeDa = false; }
const sleep = ms => new Promise(r => setTimeout(r, ms));

test('0.92.1 Knalltrauma: gedämpft, Piepen, nach 30 s zurück', { skip: !chromeDa, timeout: 300000 }, async () => {
  const port = await freierPort(), server = await starte({ port, leise: true, optionen: { spielart: 'gefecht', zombies_grund: 0, zombies_je_spieler: 0, horde_je_spieler: 0, menschen: 0, bots: 0 } });
  const chrome = await chromeStarten({ port: await freierPort(), groesse: '1280,720' });
  try {
    const A = await tabOeffnen(chrome.port, `http://127.0.0.1:${port}/?auto&name=Ohr&sprache=aus&seite=bw&zeit=13:00&wetter=aus`, { breite: 1280, hoehe: 720 });
    assert.ok(await A.warteBis('window.__z3d?.ton?.bereit && !!__z3d.netz.id', 150000), 'Spiel läuft, Ton an ' + JSON.stringify(A.fehler.slice(0, 3)));
    await sleep(1500);
    const stand = () => A.ev(`(() => { const t = __z3d.ton; return { t0: t.traumaT0 ?? null, laut: t.listener.gain.gain.value / t.gesamt, hz: t.dumpf?.frequency.value ?? -1, piep: t.piepGain?.gain.value ?? 0 }; })()`);
    const knall = m => A.ev(`(() => { const p = __z3d.ton.listener.position; return __z3d.ton.spiele('einschlag', [p.x + ${m}, p.y, p.z], 2, 1, { knall: true, weite: 500 }); })()`);
    assert.ok((await stand()).hz > 15000, 'vorher offen');
    await knall(20); await sleep(300); let s = await stand();
    assert.equal(s.t0, null, 'in 20 m: kein Trauma ' + JSON.stringify(s));
    await knall(8); await sleep(400); s = await stand();
    assert.ok(s.t0 !== null && s.laut < 0.4 && s.hz < 900 && s.piep > 0.1, 'in 8 m: 30 %, dumpf, Piepen ' + JSON.stringify(s));
    await sleep(TRAUMA.dauer * 500); const mitte = await stand();   // 0.99.91: das Knalltrauma dauert TRAUMA.dauer (8 s statt 30 s)
    assert.ok(mitte.laut > s.laut && mitte.laut < 0.95 && mitte.piep < s.piep && mitte.hz > s.hz, 'zur Halbzeit: halb zurück ' + JSON.stringify(mitte));
    await sleep(TRAUMA.dauer * 500 + 1500); s = await stand();
    assert.ok(s.t0 === null && s.laut > 0.97 && s.piep < 0.01 && s.hz > 15000, 'nach Ablauf wieder normal ' + JSON.stringify(s));
  } finally { chrome.beenden(); await server.gracefullyShutdown(false).catch(() => {}); }
});

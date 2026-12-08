// 0.98.2 Fahrzeuge stehen nicht still, wenn der Spieler rennt: Fahrzeugposition je Bild im Client, Spieler steht vs. rennt
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { chromeStarten, tabOeffnen } from '../../tools/cdp.mjs';
import { starte } from '../server/index.mjs';
import { SpielRaum } from '../server/raum.mjs';
import { freierPort } from './hilfe.mjs';

let chromeDa = true; try { execFileSync('google-chrome', ['--version'], { stdio: 'ignore' }); } catch { chromeDa = false; }
const sleep = ms => new Promise(r => setTimeout(r, ms));

test('0.98.2 fahrende Fahrzeuge laufen im Client weiter, auch wenn der Spieler rennt', { skip: !chromeDa, timeout: 300000 }, async () => {
  const port = await freierPort(), server = await starte({ port, leise: true, optionen: { spielart: 'gefecht', zombies_grund: 0, zombies_je_spieler: 0, horde_je_spieler: 0, menschen: 0, bots: 0 } });
  const chrome = await chromeStarten({ port: await freierPort(), groesse: '1280,720' });
  try {
    const A = await tabOeffnen(chrome.port, `http://127.0.0.1:${port}/?auto&name=Probe&sprache=aus&zeit=12:00&wetter=aus`, { breite: 1280, hoehe: 720 });
    assert.ok(await A.warteBis('window.__z3d?.fahrK && !!__z3d.netz.id', 150000), 'Spiel läuft ' + JSON.stringify(A.fehler.slice(0, 3)));
    const id = await A.ev('__z3d.netz.id'), raum = [...SpielRaum.alle].find(r => r.lauf.has(id)), l = raum.lauf.get(id);
    raum.gegner.t = 1e9; Object.assign(raum.einst.truppen, { grund: 0, jeSpieler: 0, haeuser: 0, kolonne: 0, aufklaerung: 0, grossangriff: 0, einschlag: 0, stuetzpunkt: false, vorruecken: false }); l.suUnsterblich = true; l.suUnsichtbar = true;
    raum.kolonnen.feinde = () => [];
    const K = raum.kolonnen.starten('n', l, [150, 450], ['t80']); assert.ok(K, 'Kolonne');
    K.bahn && (K.s = Math.max(K.s, K.bahn.lang - 120)); raum.kolonnen.fahre(K.glieder[0]);
    const fz = K.glieder[0];
    await A.ev(`(() => { window.__log = []; const t0 = performance.now(); const f = () => { const l = __z3d.fahrK.liste.find(q => q.k === ${fz.k}); if (l) __log.push([performance.now() - t0, l.x, l.z]); requestAnimationFrame(f); }; f(); })()`);
    const taste = (code, art = 'keydown') => A.ev(`dispatchEvent(new KeyboardEvent('${art}', { code: '${code}', bubbles: true }))`);
    const auswerten = async name => {
      const daten = await A.ev('__log.splice(0)'); const srv = []; 
      let stand = 0, maxLuecke = 0, bewegt = 0, letzt = null;
      for (const [t, x, z] of daten) { if (letzt) { const d = Math.hypot(x - letzt[1], z - letzt[2]); if (d < 1e-4) { stand += t - letzt[0]; maxLuecke = Math.max(maxLuecke, stand); } else { stand = 0; bewegt++; } } letzt = [t, x, z]; }
      console.log(name, 'Bilder', daten.length, 'bewegt', bewegt, 'längster Stillstand ms', Math.round(maxLuecke)); return { n: daten.length, maxLuecke, bewegt };
    };
    await sleep(500); await A.ev('__log.splice(0)');
    await sleep(4000); const steht = await auswerten('Spieler steht');
    await taste('ShiftLeft'); await taste('KeyW'); await sleep(7000); const rennt = await auswerten('Spieler rennt');
    await taste('KeyW', 'keyup'); await taste('ShiftLeft', 'keyup');
    assert.ok(steht.bewegt > 20, 'Fahrzeug bewegt sich bei stehendem Spieler');
    assert.ok(rennt.maxLuecke < 400, 'Fahrzeug bleibt beim Rennen nicht stehen: ' + Math.round(rennt.maxLuecke) + ' ms');
  } finally { chrome.beenden(); await server.gracefullyShutdown(false).catch(() => {}); }
});

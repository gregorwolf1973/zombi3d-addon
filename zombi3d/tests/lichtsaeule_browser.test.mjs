// Lichtsäule an der Waffenkiste (Aufgabe „Bringt …“): Wer an der Kiste steht, darf nicht durch die gelbe Säulenwand schauen (die ganze Kirche erschien flach gelb);
// von fern bleibt sie als Wegweiser sichtbar. Geprüft im echten Chrome in Ego- und Außenansicht.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { chromeStarten, tabOeffnen } from '../../tools/cdp.mjs';
import { starte } from '../server/index.mjs';
import { SpielRaum } from '../server/raum.mjs';
import { freierPort } from './hilfe.mjs';

let chromeDa = true; try { execFileSync('google-chrome', ['--version'], { stdio: 'ignore' }); } catch { chromeDa = false; }

test('Browser: an der Waffenkiste liegt kein Farbschleier der Aufgaben-Lichtsäule über dem Bild, von fern ist sie zu sehen', { skip: !chromeDa, timeout: 180000 }, async () => {
  const port = await freierPort(), server = await starte({ port, leise: true, optionen: { zombies_grund: 0, zombies_je_spieler: 0, horde_je_spieler: 0 } });
  const chrome = await chromeStarten({ port: await freierPort() });
  try {
    const A = await tabOeffnen(chrome.port, `http://127.0.0.1:${port}/?auto&name=Kiste&touch=0&sprache=aus`, { breite: 900, hoehe: 600 });
    assert.ok(await A.warteBis('window.__bereit === true && !!window.__z3d?.netz.id && __z3d.fps > 1', 120000), 'im Spiel ' + JSON.stringify(A.fehler.slice(0, 3)));
    const r = [...SpielRaum.alle].at(-1), la = r.lauf.get(await A.ev('__z3d.netz.id')), k = r.kiste;
    Object.assign(la, { x: k.x + 0.9, z: k.z + 0.6, ebene: 0, schutzT: 999 });
    r.einst.aufgabenAnzahl = 1; r.aufgaben.liste.length = 0; assert.ok(r.aufgaben.ziehen('bringen')); r.broadcast('aufgaben', r.aufgaben.ausgabe());
    // Deckung der Säule, nachdem Spieler und Kamera angekommen sind und neu gezeichnet wurde
    const deckung = () => A.ev(`new Promise(f => requestAnimationFrame(() => requestAnimationFrame(() => requestAnimationFrame(() => { const s = __z3d.aufgabenUi.saeulen[0]; f(s.visible ? s.material.opacity : -1); }))))`);
    assert.ok(await A.warteBis(`__z3d.aufgabenUi.saeulen[0].visible && Math.hypot(__z3d.netz.vor.x - ${k.x + 0.9}, __z3d.netz.vor.z - ${k.z + 0.6}) < 0.2`, 30000), 'an der Kiste');
    for (const ego of [true, false]) {
      await A.ev(`(() => { const s = __z3d.steuerung; s.egoModus = ${ego}; s.abstand = 4; s.pitch = 0.3; s.yaw = ${Math.atan2(0.9, 0.6)}; })()`);
      assert.ok(await A.warteBis(`__z3d.szene.kamera.position.distanceTo(__z3d.eigene.gruppe.position) ${ego ? '< 2' : '> 2'}`, 20000));
      const d = await deckung(); assert.ok(d >= 0 && d < 0.02, `${ego ? 'Ego' : 'Außen'}: Deckung ${d}`);
      if (process.env.BILDER) await A.shot(`${process.env.BILDER}/kiste_${ego ? 'ego' : 'dritte'}.png`);
    }
    // 30 m entfernt, Blick zur Kiste: volle Deckung
    await A.ev(`(() => { __z3d.kameraFrei = true; const c = __z3d.szene.kamera; c.position.set(${k.x + 30}, __z3d.gelaende.hoeheAn(${k.x}, ${k.z}) + 12, ${k.z}); c.lookAt(${k.x}, c.position.y - 4, ${k.z}); })()`);
    assert.ok(Math.abs(await deckung() - 0.42) < 1e-6, 'von fern sichtbar');
    if (process.env.BILDER) await A.shot(`${process.env.BILDER}/kiste_fern.png`);
    assert.deepEqual(A.fehler, [], JSON.stringify(A.fehler));
  } finally { chrome.beenden(); await server.gracefullyShutdown(false).catch(() => {}); }
});

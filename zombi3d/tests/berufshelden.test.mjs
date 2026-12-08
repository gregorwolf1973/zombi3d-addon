// Die sieben Berufshelden (Microsoft Rocketbox, MIT): Auswahl und Namen, GLB, Handpunkte, Lauftempo, Credits
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { HELDEN_BERUFE, HELDEN_NAMEN, HELDEN_STANDARD } from '../gemeinsam/regeln.mjs';

const lies = n => fs.readFileSync(new URL('../' + n, import.meta.url));
const json = n => JSON.parse(lies('client/daten/' + n));

test('Berufshelden: in der Standardauswahl mit Namen, GLB mit Clips und Handlage, Handpunkte, Lauftempo, Credits', () => {
  const sockets = json('handsockets.json'), tempo = json('clip_tempo.json'), credits = lies('CREDITS.md').toString();
  assert.equal(HELDEN_BERUFE.length, 7);
  for (const h of HELDEN_BERUFE) {
    assert.ok(HELDEN_STANDARD.includes(h) && HELDEN_NAMEN[h], h);
    const b = lies(`client/modelle/figuren/${h}.glb`), j = JSON.parse(b.subarray(20, 20 + b.readUInt32LE(12)).toString());
    assert.ok(b.length < 1.5 * 1024 * 1024, `${h}: ${b.length} Bytes`);
    const clips = new Set(j.animations.map(a => a.name)); for (const c of ['Idle', 'Idle_Gun', 'Walk', 'Run', 'Walk_Gun', 'Run_Gun', 'Punch', 'HitReact', 'Death', 'Duck']) assert.ok(clips.has(c), `${h}: Clip ${c}`);
    assert.ok(j.scenes[0].extras?.zombi3d?.hand, h + ': Handlage im GLB');
    assert.ok(sockets.helden[h]?.R?.pos.length === 3, `${h}: Haltepunkt R`);   // wie die Bundeswehr-Figuren nur rechts (links greift die Griffhaltung)
    assert.ok(tempo[h]?.Walk > 0.7 && tempo[h].Walk < 1.3 && tempo[h].Run > 4 && tempo[h].Run < 6.5, `${h}: Lauftempo`);
    assert.ok(credits.includes(h), h + ' in CREDITS.md');
  }
});

// 0.99.150 Paket E (Gregor 11.12.: „ein N-Soldat hat einen Panzer nicht gesehen – zu weit weg?“): Panzer werden am Tag bis 350 m gesehen, nachts bis 120 m, fahrend
// bis 150 m gehört (auch hinter Häusern), nie durch Häuser oder Kuppen gesehen (server/gegner_ki.mjs panzerBemerkt).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { Kollision } from '../gemeinsam/kollision.mjs';
import { panzerBemerkt, panzerSichtweite, PANZER_WAHR, PANZER_NAH, soldatDenken, neuerSoldatZustand, JAGD_MAX } from '../server/gegner_ki.mjs';
import { GEGNER_SICHT } from '../gemeinsam/gegner.mjs';

const HAUS = [[[-10, 95], [10, 95], [10, 115], [-10, 115]]];   // Haus zwischen 95 und 115 m auf der z-Achse
const ctxVon = (dunkel = 0, nebel = false) => ({ kollision: new Kollision(HAUS, 600, []), tageszeit: { dunkel: () => dunkel }, nebel: nebel ? () => true : null, gelaende: null });
const soldat = { x: 0, z: 0, ebene: 0 };
const bemerkt = (pz, v = 0, ctx = ctxVon(), px = 30) => { const p = { x: px, z: pz, v }; return panzerBemerkt(soldat, p, Math.hypot(px, pz), ctx); };

test('Tag: weit mehr als ein Fußsoldat (150 m), bis 350 m bei freier Sicht', () => {
  assert.ok(PANZER_WAHR.tag >= 2 * GEGNER_SICHT, 'deutlich weiter als Fußsoldaten');
  assert.ok(bemerkt(300, 0, ctxVon(), 40), 'stehender Panzer 300 m auf freiem Feld');
  assert.ok(!bemerkt(360, 0, ctxVon(), 40), 'über 350 m nicht');
});
test('Nacht: nur bis 120 m gesehen, fahrend bis 150 m gehört', () => {
  assert.equal(panzerSichtweite({ x: 0, z: 0 }, ctxVon(1)), PANZER_WAHR.nacht);
  assert.ok(!bemerkt(200, 0, ctxVon(1), 40), 'stehend 200 m nachts: nein');
  assert.ok(bemerkt(110, 0, ctxVon(1), 40), 'stehend 110 m nachts: ja');
  assert.ok(bemerkt(140, 3, ctxVon(1), 40), 'fahrend 140 m nachts: gehört');
});
test('keine Sicht durch Häuser, aber Motorlärm: fahrend hinter dem Haus gehört, stehend nicht', () => {
  assert.ok(!bemerkt(140, 0, ctxVon(), 0), 'stehend hinter dem Haus 140 m: nein');
  assert.ok(bemerkt(140, 4, ctxVon(), 0), 'fahrend hinter dem Haus 140 m: gehört');
  assert.ok(!bemerkt(200, 4, ctxVon(), 0), 'fahrend hinter dem Haus 200 m: zu weit zum Hören, keine Sicht');
  assert.ok(bemerkt(PANZER_NAH - 1, 0, ctxVon(), 0), 'ganz nah immer');
});
test('Nebelwand verdeckt', () => { assert.ok(!bemerkt(200, 0, ctxVon(0, true), 40)); });
test('Kuppe verdeckt (Gelände dazwischen höher als die Sichtlinie)', () => {
  const ctx = ctxVon(); ctx.gelaende = { hoeheAn: () => 0, kuppeZwischen: (a, hA, b, hB) => { assert.equal(hB, PANZER_WAHR.hoehe); return true; } };
  assert.ok(!bemerkt(250, 0, ctx, 40));
});

// ---- 0.99.150 Gregor 11.12.: Hausbesatzungen reagieren auf Panzer (server/gegner_ki.mjs stellungPanzer): sieht sie ihn durchs Fenster, geht sie weg vom Fenster hinter
// die Wand daneben; der Panzerfaust-/RPG-Schütze nimmt das Fenster zum Panzer und schießt. Keiner verlässt das Haus.
const kolStub = (durchsicht = true) => Object.assign(new Kollision([], 250, []), { durchsicht: () => durchsicht });   // Sicht durchs Fenster vorgegeben
function besatzung(soldat, panzerZ, { durchsicht = true, v = 0 } = {}) {
  const post = { x: 0, z: 0, blick: 0, fx: 0, fz: 0.5 }, P = { posten: [post], i: 0, alle: [post], stoesse: 0, wechselNach: 2, deckung: true };
  const z = { id: 7, typ: 0, x: 0, z: 0, ebene: 0, blick: 0, soldat, seite: 'n', stellung: P, s: neuerSoldatZustand(() => 0.5) }, raketen = [];
  const ctx = { zeit: 0, rnd: () => 0.5, einst: { spielart: 'gefecht', truppen: {} }, spieler: new Map(), panzer: panzerZ == null ? [] : [{ x: 0, z: panzerZ, v, seite: 'bw' }],
    kollision: kolStub(durchsicht), tageszeit: { dunkel: () => 0 }, alle: () => [z], rakete: (q, ziel) => raketen.push(ziel) };
  return { z, P, post, ctx, raketen, lauf(s) { for (let t = 0; t < s; t += 0.05) { ctx.zeit += 0.05; soldatDenken(z, ctx, 0.05); } } };
}
const vomFenster = b => Math.hypot(b.z.x - b.post.x, b.z.z - b.post.z);
test('Hausbesatzung: Panzer durchs Fenster gesehen → weg vom Fenster hinter die Wand daneben, bleibt im Haus; ohne Panzer am Fenster', () => {
  const ohne = besatzung('g_s1', null); ohne.lauf(4); assert.ok(vomFenster(ohne) < 0.5, 'ohne Panzer am Fenster');
  const b = besatzung('g_s1', 300); b.lauf(4);
  const weg = vomFenster(b); console.log('vom Fenster weg', weg.toFixed(2), 'm', b.z.x.toFixed(2), b.z.z.toFixed(2));
  assert.ok(weg > 0.8 && weg < 2, 'neben dem Fenster hinter der Wand: ' + weg); assert.ok(b.z.z < 0, 'im Raum, nicht hinaus'); assert.ok(b.z.geduckt); assert.ok(b.z.stellung, 'bleibt Hausbesatzung');
  assert.equal(b.raketen.length, 0);
  const zu = besatzung('g_s1', 300, { durchsicht: false }); zu.lauf(4); assert.ok(vomFenster(zu) < 0.5, 'Panzer nicht zu sehen (Wand, steht still, 300 m): bleibt am Fenster');
  const laut = besatzung('g_s1', 120, { durchsicht: false, v: 4 }); laut.lauf(4); assert.ok(vomFenster(laut) > 0.8, 'fahrend 120 m gehört: auch in Deckung');
});
test('Hausbesatzung: Panzerschütze mit Raketen schießt aus dem Fenster auf den Panzer (bis JAGD_MAX), nur bei Sicht', () => {
  const b = besatzung('g_s6', 80); b.lauf(6);
  assert.ok(b.raketen.length >= 1, 'geschossen'); assert.deepEqual([b.raketen[0].x, b.raketen[0].z], [0, 80]); assert.ok(vomFenster(b) < 0.5, 'am Fenster');
  const gehoert = besatzung('g_s6', 80, { durchsicht: false, v: 4 }); gehoert.lauf(6); assert.equal(gehoert.raketen.length, 0, 'nur gehört: kein Schuss');
  const fern = besatzung('g_s6', JAGD_MAX + 40); fern.lauf(6); assert.equal(fern.raketen.length, 0, 'zu weit'); assert.ok(vomFenster(fern) > 0.8, 'zu weit: in Deckung wie die anderen');
  const leer = besatzung('g_s6', 80); leer.z.raketen = 0; leer.lauf(6); assert.equal(leer.raketen.length, 0, 'ohne Raketen'); assert.ok(vomFenster(leer) > 0.8);
});

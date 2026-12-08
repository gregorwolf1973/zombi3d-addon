// Paket 4 (Gregor 7.12.): Sicherungssoldaten bei den PzH 2000 am Kaufland – zwei Sonderstreifen (3 + 2 Mann) auf einem Ring um die Batterie; beim Verlegen sitzen sie
// auf dem Unimog auf, der am Ende der Kolonne mitfährt, im Wald sichern sie wieder
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { welt } from './hilfe.mjs';
import { FahrSystem } from '../server/fahren.mjs';
import { StuetzpunktSystem } from '../server/stuetzpunkt.mjs';
import { mulberry32 } from '../gemeinsam/zufall.mjs';

function bauen(seed = 3) {
  const sonder = [], raum = { welt, einst: { spielart: 'gefecht', truppen: { stuetzpunkt: true } }, lauf: new Map([['a', { x: 0, z: 0, seite: 'bw' }]]), clients: [], onMessage() {},
    state: { fahrzeuge: new Map() }, broadcast() {}, aufklaerung: { liste: [] }, gegner: { soldaten: () => [] }, kolonnen: { liste: [] },
    streifen: { sonder(seite, weg, zahl, start) { const s = { seite, weg, zahl, start, weg0: weg[start] }; sonder.push(s); return s; }, entfernen(s) { s.weg = null; } } };
  raum.fahr = new FahrSystem(raum);
  const S = new StuetzpunktSystem(raum, mulberry32(seed)); return { raum, S, sonder };
}
const tick = (S, raum, s, dt = 0.25) => { for (let t = 0; t < s; t += dt) { S.schritt(dt); for (const m of S.fz) S.fahre(raum.fahr.liste[m.k]); } };

test('PzH-Sicherung: 3 + 2 Mann auf einem Ring um die Batterie, Unimog dabei; beim Verlegen aufgesessen, im Wald wieder abgesessen', () => {
  const { raum, S, sonder } = bauen(); S.aufbauen();
  assert.deepEqual(S.sicherung.map(s => s.zahl), [3, 2], 'zwei Trupps');
  const bm = S.batterieMitte(); for (const p of S.sicherung[0].weg) assert.ok(Math.abs(Math.hypot(p.x - bm.x, p.z - bm.z) - 18) < 10, 'Ring um die Batterie');
  for (const p of S.sicherung[0].weg) assert.ok(!welt.kollision.blockiert(p.x, p.z, 0.5), 'Wegpunkt frei');
  const mit = S.mitfahrt; assert.ok(mit, 'Unimog der Sicherung'); const f = raum.fahr.liste[mit.k]; assert.equal(f.art, 'unimog'); assert.equal(f.klasse, null, 'nicht fahrbar');
  assert.ok(Math.hypot(f.x - bm.x, f.z - bm.z) < 45, 'bei der Batterie');
  assert.equal(S.nachricht().mit, mit.k, 'Client kennt ihn (Flecktarn)');
  raum.aufklaerung.liste.push({ nr: 1, seite: 'n', x: S.lage.mitte.x + 30, z: S.lage.mitte.z, y: 80, faellt: 0 });
  tick(S, raum, 15); assert.ok(['fahrt', 'wald'].includes(S.phase), S.phase); assert.equal(S.sicherung.length, 0, 'aufgesessen'); assert.ok(mit.bahn, 'Unimog fährt mit');
  let t = 0; while (S.phase !== 'wald' && t++ < 3000) tick(S, raum, 1); assert.equal(S.phase, 'wald');
  assert.equal(S.sicherung.length, 2, 'im Wald abgesessen'); const sp = S.route.spot; assert.ok(S.sicherung[0].weg.every(p => Math.hypot(p.x - sp.x, p.z - sp.z) < 30), 'Ring ums Versteck');
  S.abbauen(); assert.equal(S.sicherung.length, 0); assert.equal(raum.fahr.liste[mit.k].stuetz, null);
  assert.ok(sonder.length >= 4);
});

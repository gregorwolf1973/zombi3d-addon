// Haken schlagen (P6): im Visier oder unter Beschuss laufen manche Zickzack oder geduckt an; ohne Zielen, hinter Wänden oder abgeschaltet nicht.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { hakenArt } from '../server/ki_haken.mjs';
import { ZA, MERKMAL_GEDUCKT, zombieMerkmal } from '../gemeinsam/regeln.mjs';
import { zielTreffer } from '../gemeinsam/schuss.mjs';
import { offenerPlatz, sys, spieler, lauf, jaeger } from './ki_hilfe.mjs';

const KI = { haken: true, staerke: 'normal' };
// Zombie mit der gewünschten Anlage (ID fest, damit der Test deterministisch ist)
function mitArt(s, art, x, z) { for (let i = 0; i < 400; i++) { const o = jaeger(s, x, z); if (hakenArt(o, s.einst.ki) === art) return o; s.liste.delete(o.id); } throw new Error('keine Art ' + art); }
// größte seitliche Abweichung von der Geraden zum Spieler und Zahl der Seitenwechsel
function bahn(an, art, zielt, sek = 3.5) {
  const o = offenerPlatz(20), s = sys({ haken: an }), z = mitArt(s, art, o.x, o.z + 18);
  const sp = spieler({ x: o.x, z: o.z, blick: 0, zielt });
  let min = 0, max = 0, wechsel = 0, vorher = 0, letzte = z.x, geduckt = 0;
  lauf(s, sp, sek, () => {}, () => { const dx = z.x - o.x; min = Math.min(min, dx); max = Math.max(max, dx); const r = Math.sign(Math.round((z.x - letzte) * 100)); if (r && vorher && r !== vorher) wechsel++; if (r) vorher = r; letzte = z.x; if (zombieMerkmal(z) & MERKMAL_GEDUCKT) geduckt++; });
  return { breite: max - min, wechsel, geduckt, rest: Math.hypot(z.x - o.x, z.z - o.z) };
}

test('Anteil: bei normaler Stärke kann knapp ein Drittel Haken schlagen, die Anlage ist je Zombie fest', () => {
  const arten = Array.from({ length: 1000 }, (_, i) => hakenArt({ id: String(i) }, KI));
  const n = arten.filter(a => a > 0).length; assert.ok(n > 250 && n < 350, 'mit Anlage ' + n);
  assert.ok(arten.includes(1) && arten.includes(2));
  assert.equal(hakenArt({ id: '17' }, KI), hakenArt({ id: '17' }, KI));
  assert.ok(Array.from({ length: 1000 }, (_, i) => hakenArt({ id: String(i) }, { staerke: 'leicht' })).filter(a => a > 0).length < n);
});

test('Im Visier: Zickzack mit Seitenwechseln; ohne Zielen oder abgeschaltet gerade', () => {
  const mit = bahn(true, 1, 1, 2.5), ruhig = bahn(true, 1, 0, 2.5), aus = bahn(false, 1, 1, 2.5);
  assert.ok(mit.breite > 2 * ruhig.breite && mit.wechsel >= 3, `Zickzack: Breite ${mit.breite.toFixed(2)} m, Wechsel ${mit.wechsel}`);
  assert.ok(ruhig.breite < 0.8, 'ohne Zielen gerade: ' + ruhig.breite.toFixed(2));
  assert.ok(aus.breite < 0.8, 'abgeschaltet gerade: ' + aus.breite.toFixed(2));
  assert.ok(mit.breite > 1.6, 'sichtbarer Ausschlag ' + mit.breite.toFixed(2));
  assert.ok(mit.rest < 12, 'kommt trotzdem näher: ' + mit.rest.toFixed(1));
});

test('Geduckt anlaufen: Merkmal gesetzt, Kopf-Trefferzone liegt tiefer (Schuss auf Stehhöhe geht darüber)', () => {
  const g = bahn(true, 2, 1);
  assert.ok(g.geduckt > 20, 'geduckt in ' + g.geduckt + ' Ticks'); assert.equal(bahn(true, 2, 0).geduckt, 0);
  const o = [0, 1.64, -10], d = [0, 0, 1], z = { x: 0, z: 0, y: 0, typ: 99, anim: ZA.rennen, groesse: 1.8 };
  assert.equal(zielTreffer(o, d, z, 0, 50)?.zone, 'kopf');
  assert.equal(zielTreffer(o, d, { ...z, merkmal: MERKMAL_GEDUCKT }, 0, 50), null);
  assert.equal(zielTreffer([0, 1.22, -10], d, { ...z, merkmal: MERKMAL_GEDUCKT }, 0, 50).zone, 'kopf');
});

test('Knapp verfehlte Zombies merken den Schuss, hinter einer Wand nicht', () => {
  const o = offenerPlatz(20), s = sys({ haken: true }), a = jaeger(s, o.x + 1, o.z + 15), b = jaeger(s, o.x + 12, o.z + 2);
  s.beschuss({ x: o.x, z: o.z, ebene: 0 }, 0);
  assert.ok(a.bedrohtT > 1, 'in Schussrichtung'); assert.ok(!b.bedrohtT, 'abseits');
});

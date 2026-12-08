// Trefferfolgen (P6): Beinschüsse machen Kriecher (langsam, flach), schwere Treffer werfen um (liegen, aufstehen), kleine nur taumeln; abschaltbar.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { ZA, MERKMAL_KRIECHT, zombieMerkmal, ZOMBIE_TYPEN } from '../gemeinsam/regeln.mjs';
import { zielTreffer } from '../gemeinsam/schuss.mjs';
import { offenerPlatz, sys, spieler, lauf, jaeger, entf } from './ki_hilfe.mjs';

const TYP = ZOMBIE_TYPEN.indexOf('zc_mann1');
function aufbau(ki = { trefferfolgen: true }, d = 14) { const o = offenerPlatz(20), s = sys(ki), sp = spieler({ x: o.x, z: o.z }), z = jaeger(s, o.x, o.z + d, 's0', TYP); return { o, s, sp, z }; }

test('Kleiner Treffer: kurz benommen, bleibt stehen', () => {
  const { o, s, z } = aufbau(); s.treffer(z, 34, o.x, o.z, 's0', { rueck: 0.25, taumel: 0.3 });
  assert.equal(z.anim, ZA.treffer); assert.ok(z.taumelT > 0 && !z.liegt && !z.kriecht);
});

test('Zwei Beintreffer: er stürzt und kriecht dauerhaft, langsam, mit flacher Trefferzone', () => {
  const { o, s, sp, z } = aufbau();
  s.treffer(z, 23.8, o.x, o.z, 's0', { bein: 23.8 }); assert.ok(!z.kriecht, 'ein Beintreffer reicht nicht');
  s.treffer(z, 23.8, o.x, o.z, 's0', { bein: 23.8 }); assert.ok(z.kriecht); assert.equal(z.anim, ZA.liegen);
  assert.ok(zombieMerkmal(z) & MERKMAL_KRIECHT);
  lauf(s, sp, 1); assert.ok(!z.liegt && z.aufstehT <= 0, 'kriecht statt aufzustehen');
  const d0 = entf(z, o); lauf(s, sp, 2); const v = (d0 - entf(z, o)) / 2;
  assert.ok(v > 0.5 && v < 2, 'Kriechtempo ' + v.toFixed(2) + ' m/s'); assert.equal(z.anim, ZA.gehen);
  const ziel = { x: 0, z: 0, y: 0, typ: TYP, anim: z.anim, merkmal: zombieMerkmal(z), groesse: 1.8 };
  assert.equal(zielTreffer([0, 1.6, -9], [0, 0, 1], ziel, 0, 20), null, 'über ihn hinweg'); assert.ok(zielTreffer([0, 0.4, -9], [0, 0, 1], ziel, 0, 20), 'unten getroffen');
});

test('Schwerer Treffer wirft um: liegt (bewegt sich nicht, greift nicht an), steht wieder auf, jagt weiter; nicht sofort erneut', () => {
  const { o, s, sp, z } = aufbau({ trefferfolgen: true }, 4);
  s.treffer(z, 68, o.x, o.z, 's0'); assert.ok(z.liegt); assert.equal(z.anim, ZA.liegen); assert.ok(z.lp > 0);
  const p0 = { x: z.x, z: z.z }; let schaden = 0; const folge = [];
  lauf(s, sp, 1.2, () => schaden++, () => folge.push(z.anim));
  assert.ok(entf(z, p0) < 0.05 && schaden === 0 && folge.every(a => a === ZA.liegen));
  s.treffer(z, 5, o.x, o.z, 's0'); assert.equal(z.anim, ZA.liegen, 'Treffer am Boden: bleibt liegen'); assert.ok(entf(z, p0) < 0.05);
  lauf(s, sp, 1, () => {}, () => folge.push(z.anim)); assert.ok(folge.includes(ZA.aufstehen), 'steht auf');
  lauf(s, sp, 3, () => schaden++); assert.ok(!z.liegt && schaden > 0, 'greift wieder an');
  z.lp = 100; z.umwerfPause = 2; s.treffer(z, 68, o.x, o.z, 's0'); assert.ok(!z.liegt, 'Pause nach dem Aufstehen');
});

test('Wucht (Fahrzeug, Kanone) wirft um; tödliche Treffer bleiben tödlich', () => {
  const { o, s, z } = aufbau(); s.treffer(z, 10, o.x, o.z, null, { rueck: 1.6, taumel: 0.9 }); assert.ok(z.liegt);
  assert.equal(s.treffer(z, 500, o.x, o.z), true); assert.ok(z.tot && !z.liegt); assert.equal(z.anim, ZA.sterben);
});

test('Abgeschaltet: nie Kriecher, nie umgeworfen', () => {
  const { o, s, z } = aufbau({ trefferfolgen: false }); s.treffer(z, 68, o.x, o.z, 's0', { bein: 68 });
  assert.ok(!z.liegt && !z.kriecht); assert.equal(z.anim, ZA.treffer);
});

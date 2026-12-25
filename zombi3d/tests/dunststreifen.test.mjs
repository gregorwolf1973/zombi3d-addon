// 25.12. Panzerfaust: Rauchwolke am Abschuss, Dunststreifen, der schnell verzieht (client/dunststreifen.mjs, client/raketenklient.mjs)
import test from 'node:test';
import assert from 'node:assert/strict';
import { registerHooks } from 'node:module';
const DREI = new URL('../client/lib/three.module.js', import.meta.url).href; registerHooks({ resolve: (s, c, n) => (s === 'three' ? { url: DREI, shortCircuit: true } : n(s, c)) });
const THREE = await import('three'), { RaketenKlient } = await import('../client/raketenklient.mjs'), { DUNST } = await import('../client/dunststreifen.mjs'), { RauchPool, ART, RAUCH_MAX } = await import('../client/rauchpool.mjs'), { wind, windSetzen } = await import('../client/wind.mjs');

function aufbau(kamera = new THREE.Vector3(60, 2, 40)) {
  const scene = new THREE.Scene(), pool = new RauchPool(), staub = [], K = new RaketenKlient({ netz: { ereignis: {} }, scene, sfx: { muendungsblitz() {} }, effekte: { staub: { ausstossen: (...a) => staub.push(a) } }, waffen: () => ({ schussTon() {} }), rauch: () => ({ pool }), kamera: () => kamera, boden: () => 0 });
  return { K, scene, pool, staub };
}
const schuss = (extra = []) => [0, 150, 0, 0, 150, 12000, 730, 0, 40, 0, ...extra];   // 120 m in 0,73 s (165 m/s)

test('Abschuss: Rauchwolke am Schützen bleibt Sekunden stehen, der Streifen folgt dem Geschoss ohne Lücken und ist kurz nach dem Einschlag weg', () => {
  windSetzen(3, 0); const { K, scene, pool } = aufbau(); K.start(schuss()); const an = pool.p.filter(q => q.an); assert.ok(an.length >= 15 && an.length < RAUCH_MAX / 20, `${an.length} Teilchen`); assert.ok(an.filter(q => q.art === ART.RAUCH && q.z < 0).length >= 8, 'hinter dem Rohr'); assert.ok(an.every(q => q.y > -0.1 && Math.abs(q.z) < 9));
  const r = K.liste[0]; assert.ok(r.g.getObjectByName('schweif')); let laengste = 0;
  for (let t = 0; t < 0.7; t += 1 / 30) { K.aktualisieren(1 / 30); const l = r.dunst.punkte; assert.ok(l.length <= DUNST.punkte); for (let i = 1; i < l.length; i++) laengste = Math.max(laengste, Math.hypot(l[i].x - l[i - 1].x, l[i].y - l[i - 1].y, l[i].z - l[i - 1].z)); assert.ok(r.dunst.pos.every(Number.isFinite)); assert.ok(Math.abs(l[l.length - 1].z - r.g.position.z) < 0.01, 'klebt am Geschoss'); }
  assert.ok(laengste < DUNST.abstand + 0.6, `Lücke ${laengste.toFixed(1)} m`); const da = scene.children.length; assert.equal(r.dunst.netz.geometry.drawRange.count, (r.dunst.punkte.length - 1) * 6);
  const p = r.dunst.punkte[0], x0 = p.x; K.aktualisieren(0.1); K.aktualisieren(0.1); assert.ok(p.x > x0 + 0.25, 'der Wind nimmt ihn mit'); assert.equal(K.liste.length, 0); assert.equal(K.streifen.length, 1); for (let t = 0; t < DUNST.dauer + 0.2; t += 0.05) K.aktualisieren(0.05); assert.equal(K.streifen.length, 0, 'verweht'); assert.ok(scene.children.length < da); assert.equal(scene.children.length, 0);
  for (let t = 0; t < 2.5; t += 0.05) pool.schritt(0.05); assert.ok(pool.p.filter(q => q.an && q.art === ART.RAUCH).length >= 8, 'die Wolke zeigt noch, von wo geschossen wurde'); for (let t = 0; t < 5; t += 0.05) pool.schritt(0.05); assert.equal(pool.aktiv(), 0); windSetzen(0.5, 0.3); assert.equal(wind.x, 0.5);
});

test('Der Schütze selbst sieht sein Ziel: vor dem Rohr fast kein Rauch; Granatpistole und Raketenartillerie bleiben wie sie sind', () => {
  let { K, pool } = aufbau(new THREE.Vector3(0.2, 1.6, -0.3)); K.start(schuss()); assert.ok(pool.p.filter(q => q.an && q.art === ART.RAUCH && q.z > 0).length <= 1); assert.ok(pool.p.filter(q => q.an && q.z < 0).length >= 8);
  ({ K, pool } = aufbau()); K.start(schuss([1])); assert.equal(pool.aktiv(), 0); assert.equal(K.liste[0].dunst, null); const art = schuss(); art[7] = 60; K.start(art); assert.equal(K.liste[1].dunst, null); K.aktualisieren(0.05);
});

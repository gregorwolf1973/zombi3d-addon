// 12.12. Ausbildung 3c Tarnen und Täuschen (gemeinsam/tarnung.mjs, server/gegner_ki.mjs sichtweite)
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { TARN, tarnFigur, tarnFaktor, silhouette } from '../gemeinsam/tarnung.mjs';
import { sichtweite, LIEGT_SICHT } from '../server/gegner_ki.mjs';

const BODEN = art => ({ bei: () => art });
const nah = (a, b) => Math.abs(a - b) < 1e-9;

test('Kleidung: Tarnuniform schlechter zu sehen als bunte Zivilkleidung', () => {
  assert.equal(tarnFigur('bw_m5'), TARN.uniform); assert.equal(tarnFigur('g_s3'), TARN.uniform); assert.equal(tarnFigur('soldat'), TARN.zivil);   // 0.99.79 unter Zivil
  assert.equal(tarnFigur('susi'), TARN.zivil); assert.equal(tarnFigur('mz_frau_bluse'), TARN.zivil);
  assert.equal(tarnFigur(undefined), 1);   // Soldaten der KI, Bots ohne Figur
});

test('Bewegung und Untergrund: stillliegen im Gras am besten, rennen verrät', () => {
  const p = { figur: 'bw_m5', x: 0, z: 0 };
  const steht = tarnFaktor({ ...p, anim: 'stehen' }, BODEN('gras'));
  const rennt = tarnFaktor({ ...p, anim: 'rennen' }, BODEN('gras'));
  const robbtGras = tarnFaktor({ ...p, anim: 'kriechen', hingelegt: true }, BODEN('gras'));
  const liegtGras = tarnFaktor({ ...p, anim: 'liegen', hingelegt: true }, BODEN('gras'));
  const liegtStrasse = tarnFaktor({ ...p, anim: 'liegen', hingelegt: true }, BODEN('asphalt'));
  assert.ok(nah(rennt, steht * TARN.rennen));
  assert.ok(liegtGras < robbtGras && robbtGras < steht && liegtGras < liegtStrasse);
  // liegend im Gras mit Liegen zusammen etwa die halbe Entfernung (Plan: × 0,5)
  assert.ok(Math.abs(LIEGT_SICHT * TARN.bewuchs - 0.5) < 0.05);
  assert.ok(nah(tarnFaktor({ ...p, anim: 'liegen', hingelegt: true, ebene: 1 }, BODEN('gras')), TARN.uniform * TARN.stillLiegen));   // im Haus kein Gras
});

// Hügel: Kuppe bei x = 0 (20 m hoch), fällt nach beiden Seiten ab
const huegel = { terrainAn: x => Math.max(0, 20 - Math.abs(x) * 0.2) };
test('Silhouette: auf der Kuppe vor dem Himmel ja, am Hang mit Hügel dahinter nein', () => {
  const auge = [-150, 1.55, 0];   // unten im Tal
  assert.equal(silhouette({ x: 0, z: 0 }, auge, huegel), true);
  assert.equal(silhouette({ x: 0, z: 0, hingelegt: true }, auge, huegel), false);
  assert.equal(silhouette({ x: -40, z: 0 }, auge, huegel), false);   // am Hang: die Kuppe liegt dahinter
  assert.equal(silhouette({ x: 0, z: 0 }, [-150, 1.55, 0], huegel, { strahl: () => 0.5 }), false);   // Haus dahinter
  assert.equal(silhouette({ x: 0, z: 0 }, [0, 21.55, 60], huegel), false);   // Beobachter oben auf gleicher Höhe: kein Himmel dahinter
});

test('Sichtweite der Soldaten: Tarnung und Silhouette wirken', () => {
  const ctx = { einst: { truppen: {} }, zeit: 0, tageszeit: { dunkel: () => 0 }, gelaende: { ...huegel, hoeheAn: huegel.terrainAn }, boden: BODEN('gras') };
  const grund = sichtweite({}, ctx);
  assert.ok(nah(sichtweite({ figur: 'bw_m5', anim: 'liegen', hingelegt: true, x: 5, z: 0 }, ctx), grund * LIEGT_SICHT * TARN.uniform * TARN.stillLiegen * TARN.bewuchs));
  const p = { figur: 'susi', anim: 'stehen', x: 0, z: 0 }, w = sichtweite(p, ctx);
  const z = { x: -w * 1.2, z: 0 };   // etwas zu weit für die normale Sicht, aber p steht auf der Kuppe
  assert.ok(nah(sichtweite(p, ctx, z), w * TARN.silhouette));
  assert.ok(nah(sichtweite(p, ctx, { x: -w * 0.5, z: 0 }), w));   // nah genug: Silhouette wird nicht geprüft
});

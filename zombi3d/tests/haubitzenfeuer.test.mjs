// 22.12. Rückstoß der Haubitzen (client/haubitzenrueckstoss.mjs): die Kurve kehrt genau auf 0 zurück, schnelle Schussfolge schaukelt nicht auf
import test from 'node:test';
import assert from 'node:assert/strict';
import { HF, rueckZustand, rueckStoss, rueckSchritt, istHaubitze } from '../client/haubitzenrueckstoss.mjs';

const lauf = (dt, schuesse, dauer = 5) => {
  const s = rueckZustand(); let max = 0, min = 0, rohrMax = 0, t = 0, i = 0;
  while (t < dauer) {
    while (i < schuesse.length && t >= schuesse[i]) { rueckStoss(s); i++; }
    rueckSchritt(s, dt); t += dt; max = Math.max(max, s.x); min = Math.min(min, s.x); rohrMax = Math.max(rohrMax, s.rohr);
  }
  return { s, max, min, rohrMax };
};

test('ein Schuss: deutlicher Ausschlag, leichtes Zurückschwingen, danach genau Ausgangslage', () => {
  for (const dt of [1 / 144, 1 / 60, 1 / 20, 0.1]) {
    const { s, max, min, rohrMax } = lauf(dt, [0]);
    assert.ok(max > 0.85 && max < 1.1, 'größter Ausschlag ' + max);
    assert.ok(min < -0.1 && min > -0.5, 'Gegenschwingen ' + min);
    assert.ok(rohrMax > 0.85 && rohrMax <= 1);
    assert.deepEqual([s.x, s.v, s.rohr, s.an], [0, 0, 0, false]);
  }
});

test('mehrere Schüsse kurz nacheinander schaukeln nicht auf', () => {
  for (const abstand of [0.05, 0.15, 0.3, 0.5, 0.8]) {
    const { s, max, min, rohrMax } = lauf(1 / 60, Array.from({ length: 12 }, (_, i) => i * abstand), 12 * abstand + 5);
    assert.ok(max < 1.15, `Abstand ${abstand}: ${max}`);
    assert.ok(min > -0.7, `Abstand ${abstand}: ${min}`);
    assert.ok(rohrMax <= 1);
    assert.equal(s.x, 0); assert.equal(s.an, false);
  }
});

test('nur Haubitzen', () => {
  assert.ok(istHaubitze('pzh') && istHaubitze('haubitze'));
  assert.ok(!istHaubitze('leopard') && !istHaubitze(undefined));
  assert.ok(HF.quer >= 10 && HF.rauchQuer >= 11);
});

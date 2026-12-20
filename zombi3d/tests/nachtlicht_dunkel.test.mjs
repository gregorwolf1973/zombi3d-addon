// 20.12. Gregor (Königsdorf nachts: beleuchtete Flächen ohne Lichtquelle): Fenster mit herausgebrannter Scheibe oder Brettern/Zeitung geben kein Licht (fensterPlan dunkel, fensterQuellen)
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { fensterPlan, fensterQuellen, fensterHaeuser } from '../gemeinsam/nachtlicht.mjs';

const ring = [[0, 0], [20, 0], [20, 10], [0, 10]];
// zwei Geschosse an der Südwand (Normale +z, yaw 0): sechs Fenster in einem Haus
const fenster = [2, 6, 10, 14].map(x => ({ x, y: 1.2, z: 10.1, yaw: 0, sx: 1, sy: 1.2 })).concat([4, 12].map(x => ({ x, y: 4.0, z: 10.1, yaw: 0, sx: 1, sy: 1.2 })));
const haus = fensterHaeuser(fenster, [ring]);
const cfg = { haeuser: 100, laternen: true, kaputt: 0, flackern: 0 };

test('ohne dunkel(): Haus hell', () => {
  const p = fensterPlan({ fenster, haus, cfg });
  assert.ok(p.filter(Boolean).length >= 1);
});
test('dunkel(i): betroffene Fenster ohne Plan und ohne Lichtschein', () => {
  const alle = fensterPlan({ fenster, haus, cfg });
  const dunkel = new Set(alle.map((f, i) => (f ? i : -1)).filter(i => i >= 0));
  const p = fensterPlan({ fenster, haus, cfg, dunkel: i => dunkel.has(i) });
  assert.equal(p.filter(Boolean).length, 0);
  assert.equal(fensterQuellen(fenster, p).length, 0);
  assert.ok(fensterQuellen(fenster, alle).length > 0);
});
test('dunkel(i) lässt andere Fenster unverändert', () => {
  const alle = fensterPlan({ fenster, haus, cfg }), erstes = alle.findIndex(Boolean);
  const p = fensterPlan({ fenster, haus, cfg, dunkel: i => i === erstes });
  assert.equal(p[erstes], null);
  alle.forEach((f, i) => { if (i !== erstes) assert.deepEqual(p[i], f); });
});

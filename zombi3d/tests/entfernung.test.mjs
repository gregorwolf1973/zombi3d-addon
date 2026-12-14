// 12.12. Entfernungsmesser und Wind im Zielfernrohr (client/entfernung.mjs)
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { windRelativ, windText, entfernungMessen } from '../client/entfernung.mjs';

test('Wind relativ zur Blickrichtung: quer nach rechts, längs vom Schützen weg', () => {
  // yaw 0: Blick nach −z, rechts = +x
  const r = windRelativ([3, 0], 0);
  assert.ok(Math.abs(r.quer - 3) < 1e-9 && Math.abs(r.laengs) < 1e-9);
  assert.ok(Math.abs(r.winkel - Math.PI / 2) < 1e-9);
  const g = windRelativ([0, -2], 0);   // weht in Blickrichtung
  assert.ok(Math.abs(g.laengs - 2) < 1e-9 && Math.abs(g.quer) < 1e-9);
  const d = windRelativ([3, 0], Math.PI / 2);   // Blick nach −x: Wind nach +x kommt von vorn
  assert.ok(Math.abs(d.laengs + 3) < 1e-9);
  assert.match(windText(r), /3,0 m\/s · quer 3,0 m\/s nach rechts/);
  assert.equal(windText(windRelativ([0.1, 0], 0)), 'Wind still');
});

test('Entfernung vom Schützen bis zum Boden unter dem Fadenkreuz', () => {
  const gelaende = { hoeheAn: () => 0, terrainAn: () => 0 };
  const kollision = { strahl: () => 1, baeume: [] };
  // Kamera 2 m hoch, schaut schräg nach unten (1:10) → Boden in 20 m waagrecht
  const d = [0, -0.1, -1], l = Math.hypot(...d);
  const m = entfernungMessen({ o: [0, 2, 0], d: d.map(x => x / l), von: [0, 1.5, 0], kollision, gelaende, weit: 200 });
  assert.ok(m >= 19 && m <= 21, `gemessen ${m}`);
  assert.equal(entfernungMessen({ o: [0, 2, 0], d: [0, 0.1, -1], von: [0, 1.5, 0], kollision, gelaende, weit: 200 }), null);
});

// 26.12. Gregor: „wenn ich mit dem Leo über die Schutthaufen fahre, sehe ich erst das Innere des Leopard und dann das Innere des Schutthügels“: Kamera, Visier und Mündung stehen auf dem Berg, nicht darunter
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { fahrHoehe, lageAufGelaende } from '../gemeinsam/fahren.mjs';
import { Einstuerze } from '../gemeinsam/einsturz.mjs';
import { FAHRZEUGE } from '../gemeinsam/fahrzeuge.mjs';

const ring = [[0, 0], [40, 0], [40, 12], [0, 12]], boden = () => 3;
const gel = () => { const g = { terrainAn: boden }, E = new Einstuerze([ring], [{ etagen: 5, zg: 3, hf: 15 }], boden); g.einsturz = E; return g; };

test('Fahrzeughöhe: ohne Schutt das Gelände, auf dem Schuttberg die Höhe der Wanne', () => {
  const g = gel(), f = { art: 'leopard', x: 20, z: 6, w: Math.PI / 2 }; assert.equal(fahrHoehe(g, f), 3, 'kein Einsturz');
  for (let i = 0; i < g.einsturz.T(0).n; i++) g.einsturz.setzen(0, i);
  const y = fahrHoehe(g, f), berg = g.einsturz.hoehe(20, 6, 3); assert.ok(y > 4.5 && Math.abs(y - lageAufGelaende(g, 'leopard', 20, 6, f.w).y) < 1e-9, 'steht auf dem Berg: ' + y);
  assert.ok(y + FAHRZEUGE.leopard.h + 0.9 > berg + 1.5, 'Auge über der Schuttkuppe'); assert.equal(fahrHoehe(g, { ...f, x: 200 }), 3, 'weit weg');
});
test('auf der ganzen Fahrt über den Berg bleibt das Auge über dem Schutt', () => {
  const g = gel(); for (let i = 0; i < g.einsturz.T(0).n; i++) g.einsturz.setzen(0, i); let tief = Infinity;
  for (let z = -25; z <= 37; z += 0.5) { const f = { art: 'leopard', x: 20, z, w: 0 }, auge = fahrHoehe(g, f) + FAHRZEUGE.leopard.h + 0.9; for (let d = -2; d <= 6; d += 0.5) tief = Math.min(tief, auge - Math.max(3, g.einsturz.hoehe(20, z + d, 3) ?? 3)); }
  assert.ok(tief > 0.3, 'kleinster Abstand Auge–Schutt: ' + tief.toFixed(2));
});
test('Client und Server benutzen diese Höhe; das überrollte Auto hat einen eigenen Ton ohne Reifenquietschen', () => {
  const lies = p => fs.readFileSync(new URL('../' + p, import.meta.url), 'utf8');
  assert.match(lies('client/spiel.mjs'), /fahrK\.kameraBoden\(fz/); assert.match(lies('server/fahren.mjs'), /muendung\(f, fahrHoehe\(/); assert.match(lies('server/bordmg.mjs'), /muendung\(f, fahrHoehe\(/); assert.match(lies('client/fahrklient.mjs'), /'autoWalzen'/);
});

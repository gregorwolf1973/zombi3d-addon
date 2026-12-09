// 0.99.61 Gregor („die Türen und Garagentore gibt es jetzt plötzlich beim Safehaus“): Rolltore an begehbaren Häusern rücken vor die Innenwand
// und sparen die Haustür bzw. den Zugang aus (Werte vom Safehouse-Lager, Haus 651: Tor 125 = Haustür, Tor 126 = Fenster z651_0)
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { torLoch, INNEN_VOR } from '../gemeinsam/garagen.mjs';

const tor = (x, z, yaw) => ({ x, z, rx: Math.cos(yaw), rz: -Math.sin(yaw), nx: Math.sin(yaw), nz: Math.cos(yaw) });
test('Rolltor über der Haustür: Türöffnung ausgespart, Tor davor', () => {
  const t = tor(180.56, 47.77, -0.779), l = torLoch([{ x: 180.679, z: 47.649 }], t.x, t.z, t.rx, t.rz, t.nx, t.nz, 4, 4);
  assert.ok(l, 'Loch'); assert.ok(l.u0 > -2 && l.u1 < 2 && l.u1 - l.u0 >= 1.1, JSON.stringify(l)); assert.equal(l.y0, 0); assert.ok(l.y1 >= 2.1 && l.y1 < 4);
  assert.ok(Math.abs((l.u0 + l.u1) / 2) < 0.2, 'mittig');
  assert.ok(INNEN_VOR > 0.17, 'Tor (7–17 cm tief) kommt vor die bündige Innenwand');
});
test('Rolltor über einem Fenster-Zugang: Brüstung bleibt', () => {
  const t = tor(184.83, 51.98, -0.779), l = torLoch([{ x: 184.95, z: 51.863, art: 'fenster', b: 1.3, y0: 0.85, y1: 2.15 }], t.x, t.z, t.rx, t.rz, t.nx, t.nz, 4, 4);
  assert.ok(l && l.y0 > 0.8 && l.y1 > 2.15 && l.u1 - l.u0 >= 1.3, JSON.stringify(l));
});
test('fremde Öffnung daneben: kein Loch', () => {
  const t = tor(180.56, 47.77, -0.779);
  assert.equal(torLoch([{ x: 182.98, z: 50.15 }, { x: 180.56 - t.nx * 3, z: 47.77 - t.nz * 3 }], t.x, t.z, t.rx, t.rz, t.nx, t.nz, 4, 4), null);
});

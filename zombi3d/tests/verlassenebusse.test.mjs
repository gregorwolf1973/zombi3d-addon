// Verlassene Linienbusse (gemeinsam/verlassenebusse.mjs): innerhalb der Grenze, auf/an einer Fahrstraße, frei von Häusern, Bäumen, anderen Fahrzeugen, nicht auf Schienen
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { ladeWelt } from '../server/welt.mjs';
import { FAHRZEUGE, mitMassen } from '../gemeinsam/fahrzeuge.mjs';
import { VERLASSENE_BUSSE } from '../gemeinsam/verlassenebusse.mjs';
import { Hindernisse } from '../gemeinsam/hindernisse.mjs';

const ORDNER = path.join(path.dirname(new URL(import.meta.url).pathname), '../client/welt');
const welt = ladeWelt(ORDNER), k = welt.kollision, f = FAHRZEUGE.bus, sj = JSON.parse(fs.readFileSync(path.join(ORDNER, 'strassen.json')));
k.hind = null; k.setzeGrenze(null);   // Prüfung ohne die Fahrzeuge und Ränder selbst
const abstand = (s, x, z) => { let m = Infinity; for (let i = 0; i + 3 < s.p.length; i += 2) { const ax = s.p[i], az = s.p[i + 1], dx = s.p[i + 2] - ax, dz = s.p[i + 3] - az, l2 = dx * dx + dz * dz || 1e-6, u = Math.max(0, Math.min(1, ((x - ax) * dx + (z - az) * dz) / l2)); m = Math.min(m, Math.hypot(x - ax - u * dx, z - az - u * dz)); } return m; };

test('vier Busse sind Teil der Weltautos', () => {
  assert.equal(VERLASSENE_BUSSE.length, 4);
  const busse = welt.autos.filter(a => a.art === 'bus'); assert.ok(busse.length >= 5);
  for (const b of VERLASSENE_BUSSE) assert.ok(welt.autos.some(a => a.x === b.x && a.z === b.z && a.art === 'bus'));
});
test('jeder Bus: in der Grenze, an einer Straße, frei von Häusern/Bäumen/Fahrzeugen, nicht auf Schienen', () => {
  const liste = welt.autos, nur = new Hindernisse(mitMassen(liste.filter(a => !VERLASSENE_BUSSE.some(b => b.x === a.x && b.z === a.z))));
  for (const b of VERLASSENE_BUSSE) {
    assert.ok(welt.grenze.innen(b.x, b.z), 'Mitte in der Grenze ' + `${b.x}, ${b.z}`);
    const ux = Math.sin(b.w), uz = Math.cos(b.w);
    for (let l = -f.l / 2; l <= f.l / 2 + 1e-6; l += 0.5) for (let q = -f.b / 2; q <= f.b / 2 + 1e-6; q += 0.5) {
      const x = b.x + ux * l + uz * q, z = b.z + uz * l - ux * q;
      assert.ok(welt.grenze.innen(x, z), 'in der Grenze'); assert.ok(!k.blockiert(x, z, 0.05), 'frei von Häusern ' + `${b.x}, ${b.z}`); assert.ok(!nur.trifft(x, z, 0.3), 'frei von Fahrzeugen');
    }
    const nah = sj.strassen.filter(s => s.t !== 'rail' && s.p.length >= 4).some(s => !['footway', 'path', 'cycleway', 'track', 'pedestrian'].includes(s.t) && abstand(s, b.x, b.z) < s.b / 2 + 3);
    assert.ok(nah, 'an einer Fahrstraße ' + `${b.x}, ${b.z}`);
    assert.ok(!sj.strassen.some(s => s.t === 'rail' && abstand(s, b.x, b.z) < 8), 'nicht auf Schienen');
  }
});

// 8.12.: mitten auf der Fahrbahn trennten die Busse das Fahrnetz (Spielstart 6–12 s, Zivilverkehr ohne Route) – mit Bussen darf keine Kante fehlen
test('Busse trennen das Fahrnetz nicht', async () => {
  const { ladeWelt } = await import('../server/welt.mjs'), { fahrNetz } = await import('../server/strassennetz.mjs'), { WELT_ORDNER } = await import('./hilfe.mjs'), { VERLASSENE_BUSSE } = await import('../gemeinsam/verlassenebusse.mjs');
  const kanten = () => { let e = 0; for (const k of fahrNetz(ladeWelt(WELT_ORDNER)).knoten) e += k.nach.size; return e / 2; };
  const mit = kanten(), alt = VERLASSENE_BUSSE.map(b => [b.x, b.z]);
  try { for (const b of VERLASSENE_BUSSE) { b.x = 1e6; b.z = 1e6; } assert.equal(mit, kanten()); } finally { VERLASSENE_BUSSE.forEach((b, i) => { [b.x, b.z] = alt[i]; }); }
});

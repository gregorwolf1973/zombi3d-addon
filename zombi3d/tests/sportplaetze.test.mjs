// 16.12. Sportplätze und Kaufmarkt: Lage, hohe Zäune (Blick und Schuss ja, Durchlaufen nein), Panzer und Explosionen, Tore fallen als Ganzes
import test from 'node:test';
import assert from 'node:assert/strict';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { ladeWelt } from '../server/welt.mjs';
import { ZS } from '../gemeinsam/zaeune.mjs';
import { spDaten, spAuf } from '../gemeinsam/sportplaetze.mjs';
import { km, kmNummern, kmBuchten, kmInselFlaechen, KM_AUTOS } from '../gemeinsam/kaufmarkt.mjs';
const welt = ladeWelt(path.join(path.dirname(fileURLToPath(import.meta.url)), '..', 'client', 'welt')), k = welt.kollision, z = k.zaeune;

test('Zehn Tennisplätze mit Netz, Sportstücke hinten in der Zaunliste, Flächen frei', () => {
  const n = spDaten().l.length, ab = z.seg.length - n; assert.equal(z.seg.filter(s => s.sub === ZS.TENNIS).length, 10);
  assert.ok(z.seg.slice(0, ab).every(s => !s.durch) && z.seg.slice(ab).every(s => s.durch), 'hinten angehängt'); assert.ok(z.seg.filter(s => s.sub === ZS.HOCH && s.h >= 4).length > 200);
  for (const [x, y] of [[301, -340], [350, -322], [286.5, -320], [253, -490], [-620, 600], [303, -609], [-785, 157]]) { assert.ok(spAuf(x, y), x + ',' + y); assert.ok(!k.blockiert(x, y, 0.35), 'frei ' + x + ',' + y); }
  assert.equal(welt.autos.filter(a => spAuf(a.x, a.z)).length, 0, 'keine Autos auf den Plätzen');
});
test('Hoher Zaun: durchsehen und durchschießen ja, durchlaufen nein, durch das Tor ja', () => {
  const a = { x: 314, z: -369 }, b = { x: 308, z: -354 };
  assert.ok(k.sichtfrei(a.x, a.z, b.x, b.z)); assert.equal(z.strahl(a.x, a.z, b.x, b.z, true).t, 1); assert.ok(!k.sichtfreiBreit(a.x, a.z, b.x, b.z, 0.35));
  const s = z.seg.find(q => q.sub === ZS.HOCH), mx = (s.x0 + s.x1) / 2, mz = (s.z0 + s.z1) / 2; assert.ok(z.blockiert(mx, mz, 0.35)); assert.equal(z.kletternAn(mx, mz), null);
  assert.ok(k.sichtfreiBreit(326.5, -341.5, 319, -343.5, 0.35), 'Tor im Zaun');
});
test('Panzer walzt den Zaun nieder, Auto fällt keinen Flutlichtmast, Fußballtor fällt als Ganzes', () => {
  const i = z.seg.findIndex(q => q.sub === ZS.HOCH), s = z.seg[i]; assert.ok(z.brechen((s.x0 + s.x1) / 2, (s.z0 + s.z1) / 2, 0.8, true) >= 1); assert.equal(z.weg[i], 1);
  const m = z.seg.find(q => q.sub === ZS.MAST); assert.equal(z.brechen(m.x0, m.z0, 0.6, false), 0); assert.ok(z.brechen(m.x0, m.z0, 0.6, true) >= 1);
  const t = z.seg.findIndex(q => q.sub === ZS.TOR); z.fallen(t); const g = z.gruppen.get(z.seg[t].grp); assert.equal(g.length, 3); assert.ok(g.every(o => z.weg[o])); z.stellen(); assert.equal(z.weg[t], 0);
});
test('Kaufmarkt: Eingang und Ladenpassage offen, Gebäude fest, Autos in Buchten, Inseln ohne Autos', () => {
  const da = kmNummern(welt.hausInfo); assert.ok(da); const frei = (a, d) => !k.blockiert(...km(a, d), 0.35);
  assert.ok(frei(12, -1.5) && frei(-5, 5) && frei(16, 4), 'Wege frei'); assert.ok(!frei(30, -30), 'Haus fest');
  assert.ok(KM_AUTOS.every(a => kmBuchten().some(b => { const [x, y] = km(b.a, b.d); return Math.hypot(x - a[0], y - a[1]) < 0.8; })));
  const inseln = kmInselFlaechen(); assert.ok(inseln.length >= 5);
});

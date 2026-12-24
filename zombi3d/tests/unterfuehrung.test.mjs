// 24.12.2026 Radweg-Unterführung unter der B11, Geretsried Süd (gemeinsam/tiefgarage.mjs UF) in der echten Welt: hindurchgehen, oben darüber bleiben, Schüsse, Sicht, Wege.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { welt } from './hilfe.mjs';
import { UG, UF } from '../gemeinsam/tiefgarage.mjs';
import { schiesse } from '../gemeinsam/schuss.mjs';
import { siehtZiel } from '../server/gegner_ki.mjs';

const { gelaende: G, kollision: K } = welt, u = G.tg.uf, A = u.arme[0].A, N = u.zonen[0], S = u.zonen[1], L = A.L;
const M = (l, q = 0) => u.welt(A, l, q);   // l entlang des Tunnels: 0 = Nordtor, L = Südtor
function gehe(p, nach, schritt = 0.12) {
  let sprung = 0, y = G.hoeheAn(p.x, p.z, p.ebene);
  for (let i = 0; i < 4000; i++) {
    const dx = nach[0] - p.x, dz = nach[1] - p.z, d = Math.hypot(dx, dz); if (d < 0.05) break;
    const s = Math.min(schritt, d), eb = p.ebene, [x, z] = K.bewege(p.x, p.z, p.x + dx / d * s, p.z + dz / d * s, 0.3, eb, null);
    if (Math.hypot(x - p.x, z - p.z) < 1e-6) { p.fest = true; break; }
    p.x = x; p.z = z; p.ebene = K.ebeneNach(x, z, eb); const h = G.hoeheAn(x, z, p.ebene); sprung = Math.max(sprung, Math.abs(h - y)); y = h;
  }
  p.y = y; p.sprung = sprung; return p;
}

test('Von Norden nach Süden durch den Tunnel und zurück, ohne Stufe', () => {
  for (const [von, nach] of [[-12, L + 13], [L + 13, -12]]) {
    const [x, z] = M(von), p = { x, z, ebene: 0 };
    gehe(p, M(L / 2)); assert.ok(!p.fest, 'frei bis zur Mitte'); assert.equal(p.ebene, UG, 'in der Mitte unten'); assert.ok(Math.abs(p.y - UF.boden) < 0.01, 'auf dem Tunnelboden: ' + p.y);
    assert.ok(p.sprung < 0.25, 'keine Stufe: ' + p.sprung.toFixed(2));
    gehe(p, M(nach)); assert.ok(!p.fest, 'frei bis hinaus'); assert.equal(p.ebene, 0, 'wieder im Freien'); assert.ok(p.sprung < 0.25, 'keine Stufe: ' + p.sprung.toFixed(2));
  }
});

test('Oben auf der B11 bleibt man oben, am Tor hält die Brüstung', () => {
  const s = M(L / 2, -12), p = { x: s[0], z: s[1], ebene: 0 };
  gehe(p, M(L / 2, 12)); assert.equal(p.ebene, 0); assert.ok(!p.fest, 'über die Straße'); assert.ok(p.y > -0.9 && p.y < 0.2, 'auf der Straße: ' + p.y);
  for (const l of [1.2, 2, L - 2, L - 1.2]) assert.ok(G.hoeheAn(...M(l), 0) > UF.boden + UF.hoehe + 0.2, 'Platte über dem Tor bei ' + l + ': ' + G.hoeheAn(...M(l), 0));
  for (const zu of [-3, L + 3]) { const a = M(L / 2), q = { x: a[0], z: a[1], ebene: 0 }; gehe(q, M(zu)); assert.ok(q.fest, 'Brüstung'); assert.ok(q.y > -1, 'nicht hinuntergefallen'); }
});

const schuss = (o, zu, eb, mehr = {}) => { const v = zu.map((c, i) => c - o[i]), l = Math.hypot(...v); return schiesse({ o, d: v.map(c => c / l), auge: o, reichweite: 200, kollision: K, gelaende: G, ebene: eb, ...mehr }); };
const P = (l, q, y) => { const [x, z] = M(l, q); return [x, y, z]; };
test('Schüsse: längs durch den Tunnel ins Freie, Wand, Boden und Decke halten', () => {
  const o = P(3, 0, UF.boden + 1.5), m = (l, q, h) => P(l, q, UF.boden + h);
  assert.equal(schuss(o, m(8, 0, -0.5), UG).art, 'boden'); assert.equal(schuss(o, m(8, 0, 4), UG).art, 'wand'); assert.equal(schuss(o, m(6, 4, 1.5), UG).art, 'wand');
  const [tx, tz] = M(L + 9), ziel = { id: 'z', x: tx, z: tz, e: 0, typ: 0, anim: 0 }, ty = G.hoeheAn(tx, tz, 0) + 1.2;
  assert.equal(schuss(o, [tx, ty, tz], UG, { ziele: [ziel] }).art, 'zombie', 'von drinnen nach draußen');
  const [dx, dz] = M(L - 4), drin = { id: 'd', x: dx, z: dz, e: UG, typ: 0, anim: 0 };
  assert.equal(schuss([tx, ty + 0.3, tz], [dx, UF.boden + 1.2, dz], 0, { ziele: [drin] }).art, 'zombie', 'von draußen hinein');
  const oben = M(L / 2, 1), r = schuss([oben[0], G.terrainAn(...oben) + 1.6, oben[1]], P(L / 2, 0, UF.boden + 1), 0, { ziele: [{ ...drin, x: M(L / 2)[0], z: M(L / 2)[1] }] });
  assert.equal(r.art, 'boden', 'von der Straße durch die Decke geht nichts');
});

test('Gegner sehen durch das offene Ende, nicht durch die Straße', () => {
  const ctx = { gelaende: G, kollision: K }, fig = (l, q, eb) => { const [x, z] = M(l, q); return { x, z, ebene: eb, soldat: 1 }; };
  const drin = fig(L - 4, 0, UG);
  assert.equal(siehtZiel(fig(L + 9, 0, 0), drin, ctx), true, 'von vorn hinein'); assert.equal(siehtZiel(drin, fig(L + 9, 0, 0), ctx), true, 'und hinaus');
  assert.equal(siehtZiel(fig(L / 2, 6, 0), drin, ctx), false, 'von der B11 nicht'); assert.equal(siehtZiel(fig(L + 5, 9, 0), drin, ctx), false, 'von der Seite nicht');
  assert.equal(K.sichtfrei(...M(L + 9), ...M(L - 4), 0, UG), true); assert.equal(K.sichtfrei(...M(L + 5, 9), ...M(L - 4), 0, UG), false);
});

test('Wegführung: hinein von beiden Seiten, hinaus, und die Garage bleibt davon unberührt', () => {
  for (const [start, zn] of [[-9, N], [L + 12, S]]) {
    const [x, z] = M(start); let p = { x, z, ebene: 0 }; const [zx, zz] = M(L / 2);
    for (let i = 0; i < 300 && Math.hypot(p.x - zx, p.z - zz) > 0.6; i++) { const w = G.tg.lenken(p.x, p.z, p.ebene, zx, zz, UG) ?? { x: zx, z: zz }, k = Math.hypot(w.x - p.x, w.z - p.z) || 1, s = Math.min(1, 0.4 / k); gehe(p, [p.x + (w.x - p.x) * s, p.z + (w.z - p.z) * s]); }
    assert.ok(Math.hypot(p.x - zx, p.z - zz) <= 0.6, 'angekommen von ' + zn.name); assert.equal(p.ebene, UG);
  }
  const [mx, mz] = M(L / 2), E1 = G.tg.zonen.find(z => z.name === 'E1'), w = G.tg.lenken(...M(-6), 0, ...G.tg.welt(E1.A, E1.A.L + 5, 0), UG);
  assert.ok(w && G.tg.garage.zonen.some(zn => Math.hypot(...G.tg.welt(zn.A, -3, 0).map((c, i) => c - [w.x, w.z][i])) < 5), 'Ziel in der Garage: über eine Garagenrampe');
  assert.equal(G.tg.feldZiele({ x: mx, z: mz }).length, 2); assert.equal(G.tg.kaesten.length, 2);
});

test('Drohne: im Tunnel frei, Decke und Wand halten auf', () => {
  const q = (l, s, y) => { const [x, z] = M(l, s); return { x, y, z }; };
  assert.equal(G.tg.drohneBahn(q(2, 0, UF.boden + 1.5), q(L - 2, 0, UF.boden + 1.5)), null, 'längs frei'); assert.ok(G.tg.drohneBahn(q(5, 0, UF.boden + 1.5), q(5, 4, UF.boden + 1.5)), 'Wand');
  assert.equal(G.tg.drohneHier(...Object.values(q(L / 2, 0, 5))), null, 'über der Straße normale Regeln');
});

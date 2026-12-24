// 13.12.2026 Tiefgarage Neue Mitte (gemeinsam/tiefgarage.mjs) in der echten Welt: Baugrube aufgefüllt, Rampen hinab und hinauf, Treppen, Kollision, Sichtlinien.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { welt } from './hilfe.mjs';
import { UG, TG } from '../gemeinsam/tiefgarage.mjs';

const { gelaende: G, kollision: K } = welt, g = G.tg;
// Gehen wie gemeinsam/bewegung.mjs: kleine Schritte mit bewege + ebeneNach; liefert den Zustand
function gehe(p, nach, schritt = 0.12) {
  for (let i = 0; i < 4000; i++) {
    const dx = nach[0] - p.x, dz = nach[1] - p.z, d = Math.hypot(dx, dz); if (d < 0.05) break;
    const s = Math.min(schritt, d), eb = p.ebene;
    const [x, z] = K.bewege(p.x, p.z, p.x + dx / d * s, p.z + dz / d * s, 0.3, eb, null);
    if (Math.hypot(x - p.x, z - p.z) < 1e-6) { p.fest = true; break; }
    p.x = x; p.z = z; p.ebene = K.ebeneNach(x, z, eb);
  }
  p.y = G.hoeheAn(p.x, p.z, p.ebene); return p;
}
const W = (zn, l, q = 0) => g.welt(zn.A, l, q);

test('Garage eingebaut, Baugrube unter der Egerlandstraße aufgefüllt', () => {
  assert.ok(g, 'Tiefgarage in der Welt'); assert.ok(K.tg);
  for (const [x, z] of [[-267, 397], [-300, 371], [-225, 429]]) assert.ok(G.terrainAn(x, z) > -1.6, `Straße bei ${x},${z}: ${G.terrainAn(x, z).toFixed(2)}`);
  assert.ok(g.saeulen.length > 60, 'Stützen: ' + g.saeulen.length);
  for (const a of g.arme) for (const s of g.saeulen) { const [l, q] = g.lokal(a.A, s.x, s.z); if (l > 0 && l < a.A.L) assert.ok(Math.abs(q) > 3.5, 'keine Stütze in der Fahrgasse'); }
});

test('Rampe E1 hinab, durch die Garage, Rampe E3 hinauf', () => {
  const E1 = g.zonen.find(z => z.name === 'E1'), E3 = g.zonen.find(z => z.name === 'E3');
  const start = W(E1, -3), p = { x: start[0], z: start[1], ebene: 0 };
  assert.ok(Math.abs(G.hoeheAn(...W(E1, 0.2), 0) - E1.top) < 0.1, 'oben auf Straßenhöhe');
  gehe(p, W(E1, E1.A.L + 2)); assert.equal(p.ebene, UG, 'unten im Untergeschoss'); assert.ok(Math.abs(p.y - TG.boden) < 0.05, 'auf dem Garagenboden: ' + p.y);
  // durch den Platz-Arm zur Mitte des T, dann den Egerland-Arm hinunter zum Tor E3
  const P = g.arme[0], E = g.arme[1];
  gehe(p, g.welt(P.A, P.A.L - 16.5, 0)); assert.ok(!p.fest, 'Platz-Arm frei'); assert.equal(p.ebene, UG);
  gehe(p, g.welt(E.A, E.A.L - 2, 0)); assert.ok(!p.fest, 'Egerland-Arm frei'); assert.equal(p.ebene, UG);
  gehe(p, W(E3, -2)); assert.ok(!p.fest, 'Rampe E3 frei'); assert.equal(p.ebene, 0, 'oben wieder Erdgeschoss'); assert.ok(Math.abs(p.y - G.terrainAn(p.x, p.z)) < 0.3, 'auf der Straße');
});

test('Treppen F1 und F2 hinab und wieder hinauf', () => {
  for (const name of ['F1', 'F2']) {
    const T = g.zonen.find(z => z.name === name), s = W(T, -1.5), p = { x: s[0], z: s[1], ebene: 0 };
    gehe(p, W(T, T.A.L + 1.2)); assert.equal(p.ebene, UG, name + ' unten'); assert.ok(Math.abs(p.y - TG.boden) < 0.1, name + ' Boden ' + p.y);
    gehe(p, W(T, -1.5)); assert.equal(p.ebene, 0, name + ' oben'); assert.ok(!p.fest, name + ' frei');
  }
});

test('Oben: nicht seitlich in Rampe oder Treppe fallen, über der Garage bleibt man oben', () => {
  const E2 = g.zonen.find(z => z.name === 'E2'), s = W(E2, E2.A.L * 0.6, 7), p = { x: s[0], z: s[1], ebene: 0 };
  gehe(p, W(E2, E2.A.L * 0.6, 0)); assert.ok(p.fest, 'Seitenwand hält auf'); assert.equal(p.ebene, 0);
  const P = g.arme[0], a = g.welt(P.A, 20, 8), q = { x: a[0], z: a[1], ebene: 0 };
  gehe(q, g.welt(P.A, 60, 8)); assert.equal(q.ebene, 0, 'über der Garage oben'); assert.ok(q.y > TG.boden + 3, 'auf dem Platz');
});

test('Sichtlinien: in der Garage frei, durch die Decke nicht', () => {
  const P = g.arme[0], [ax, az] = g.welt(P.A, 20, -6), [bx, bz] = g.welt(P.A, 60, -6);
  const a = { x: ax, y: TG.boden + 1.5, z: az }, b = { x: bx, y: TG.boden + 1.5, z: bz };
  assert.equal(G.verdeckt(a, b), false, 'in der Garage frei');
  assert.equal(G.verdeckt(a, { x: bx, y: G.terrainAn(bx, bz) + 1.6, z: bz }), true, 'zur Oberfläche verdeckt');
  assert.ok(K.strahl(ax, az, bx, bz, UG) > 0.99 || K.strahl(ax, az, bx, bz, UG) < 1, 'Strahl rechnet');
  const [cx, cz] = g.welt(P.A, 20, 40); assert.ok(K.strahl(ax, az, cx, cz, UG) < 0.5, 'Außenwand hält den Strahl auf');
});

// 24.12. Gregor: „wenn ich in der Tiefgarage schieße, treffe ich die Decke und Staub sehe ich auch, selbst wenn ich weiter nach unten schieße“
import { schiesse } from '../gemeinsam/schuss.mjs';
const schuss = (o, zu, mehr = {}) => { const v = zu.map((c, i) => c - o[i]), l = Math.hypot(...v); return schiesse({ o, d: v.map(c => c / l), auge: o, reichweite: 200, kollision: K, gelaende: G, ebene: UG, ...mehr }); };
test('Schüsse in der Garage: Boden, Wand, Decke und Ziele statt Gelände, Bäume und Autos darüber', () => {
  const P = g.arme[0].A, au = TG.boden + 1.5, a = g.welt(P, 20, -1), b = g.welt(P, 60, -1), o = [a[0], au, a[1]];
  const boden = schuss(o, [b[0], TG.boden, b[1]]); assert.equal(boden.art, 'boden'); assert.ok(Math.abs(boden.punkt[1] - TG.boden) < 0.05, 'am Garagenboden, nicht an der Decke');
  assert.ok(Math.abs(Math.hypot(boden.punkt[0] - a[0], boden.punkt[2] - a[1]) - 40) < 1, '40 m weit');
  const oben = schuss(o, [g.welt(P, 24, -1)[0], g.decke, g.welt(P, 24, -1)[1]]); assert.equal(oben.art, 'wand'); assert.ok(Math.abs(oben.punkt[1] - g.decke) < 0.05, 'Decke nur, wenn man hinaufschießt');
  const w = g.welt(P, 20, -30), wand = schuss(o, [w[0], au, w[1]]); assert.equal(wand.art, 'wand'); assert.ok(Math.abs(g.lokal(P, wand.punkt[0], wand.punkt[2])[1] + P.hw) < 0.1, 'an der Außenwand');
  assert.deepEqual(g.normaleAn(boden.punkt), [0, 1, 0]); assert.deepEqual(g.normaleAn(oben.punkt), [0, -1, 0]);
  const n = g.normaleAn(wand.punkt); assert.ok(n && Math.abs(n[1]) < 1e-9 && n[0] * (a[0] - wand.punkt[0]) + n[2] * (a[1] - wand.punkt[2]) > 0, 'Wand zeigt zum Schützen');
  const z = schuss(o, [b[0], au - 0.4, b[1]], { ziele: [{ id: 7, x: b[0], z: b[1], e: UG }] }); assert.equal(z.art, 'zombie');
  assert.notEqual(schuss(o, [b[0], au - 0.4, b[1]], { ziele: [{ id: 7, x: b[0], z: b[1], e: 0 }] }).art, 'zombie', 'wer oben auf dem Platz steht, wird nicht getroffen');
});
test('Schüsse durch die Rampe: hinunter in die Garage und hinaus ins Freie', () => {
  const E = g.zonen.find(q => q.name === 'E1'), v = g.welt(E.A, -4, 0), t = g.welt(E.A, E.A.L + 8, 0), o = [v[0], G.terrainAn(...v) + 1.5, v[1]];
  const r = schuss(o, [t[0], TG.boden + 0.2, t[1]], { ebene: 0 }); assert.ok(g.lokal(E.A, r.punkt[0], r.punkt[2])[0] > 4, 'nicht schon an der Kante'); assert.ok(r.punkt[1] < G.terrainAn(r.punkt[0], r.punkt[2]) - 1, 'trifft unten');
  const u = g.welt(E.A, E.A.L - 6, 0), h = g.welt(E.A, 2, 0), f = schuss([u[0], E.top - 1.2, u[1]], [h[0], E.top + 4, h[1]], { ebene: UG });
  assert.ok(f.art === 'nichts' || f.punkt[1] > E.top, 'hinauf ins Freie');
});

// ---- Schritt 3 (13.12.): Fahrzeuge, Wege für Zombies und Bots
import { fahrSchritt } from '../gemeinsam/fahren.mjs';
const fahre = (art, zn, von, richtung, eb, n = 400) => {
  const Z = g.zonen.find(z => z.name === zn), [x, z] = g.welt(Z.A, von, 0), w = Math.atan2(richtung * Z.A.ux, richtung * Z.A.uz);
  const f = { art, k: -1, x, z, w, v: 0, lenk: 0, eb };
  for (let i = 0; i < n; i++) fahrSchritt(f, { g: 0.5, l: 0, b: 0, d: 0.1 }, K, null, G);
  return { f, l: g.lokal(Z.A, f.x, f.z)[0], L: Z.A.L };
};
test('Fahrzeuge: Pkw und Transporter hinab und hinauf, Panzer und Bus bleiben vor dem Höhenbalken', () => {
  for (const zn of ['E1', 'E2', 'E3']) {
    for (const art of ['opel', 'sprinter']) {
      const r = fahre(art, zn, -8, 1, 0); assert.equal(r.f.eb, UG, `${art} ${zn} unten`); assert.ok(r.l > r.L + 5, `${art} ${zn} in der Garage`);
      const h = fahre(art, zn, r.L + 6, -1, UG, 300); assert.equal(h.f.eb, 0, `${art} ${zn} wieder oben`); assert.ok(h.l < -10, `${art} ${zn} auf der Straße`);
    }
    for (const art of ['leopard', 'bus']) { const r = fahre(art, zn, -8, 1, 0); assert.equal(r.f.eb, 0, `${art} ${zn} bleibt oben`); assert.ok(r.l < 0.8 * r.L, `${art} ${zn} vor dem Tor`); }
  }
});
// Läufer mit der Wegführung (lenken), wie Zombie/Bot: Wegpunkt direkt ansteuern
function folge(p, ziel, n = 6000) {
  for (let i = 0; i < n; i++) {
    if (p.ebene === ziel.ebene && Math.hypot(ziel.x - p.x, ziel.z - p.z) < 1) return true;
    const w = g.lenken(p.x, p.z, p.ebene, ziel.x, ziel.z, ziel.ebene) ?? ziel, dx = w.x - p.x, dz = w.z - p.z, d = Math.hypot(dx, dz) || 1, s = Math.min(0.15, d);
    const [x, z] = K.bewege(p.x, p.z, p.x + dx / d * s, p.z + dz / d * s, 0.3, p.ebene, null);
    p.x = x; p.z = z; p.ebene = K.ebeneNach(x, z, p.ebene);
  }
  return false;
}
test('Wegführung: vom Platz über eine Rampe in den Egerland-Arm und wieder hinauf', () => {
  const E1 = g.zonen.find(z => z.name === 'E1'), [sx, sz] = g.welt(E1.A, -12, 0), E = g.arme[1], [tx, tz] = g.welt(E.A, 60, -2);
  const p = { x: sx, z: sz, ebene: 0 };
  assert.ok(folge(p, { x: tx, z: tz, ebene: UG }), `unten angekommen: ${p.x.toFixed(1)},${p.z.toFixed(1)} eb ${p.ebene}`);
  assert.ok(folge(p, { x: sx, z: sz, ebene: 0 }), `wieder oben: ${p.x.toFixed(1)},${p.z.toFixed(1)} eb ${p.ebene}`);
  assert.ok(K.sichtfrei(...g.welt(E1.A, E1.A.L * 0.7, 0), ...g.welt(E1.A, E1.A.L * 0.9, 0), 0, UG), 'in derselben Rampe sehen sich 0 und UG');
});

test('Drohne: unten zwischen Boden und Decke frei, Decke, Stütze und Erdreich halten auf, durch die Rampe hinaus', () => {
  const T0 = (x, z) => G.terrainAn(x, z), A = g.arme[0].A, P = (l, q, y) => { const [x, z] = g.welt(A, l, q); return { x, y, z }; };
  const mitte = P(40, 0, g.boden + 1.4), h = g.drohneHier(mitte.x, mitte.y, mitte.z, T0);
  assert.ok(h?.frei && h.lo < mitte.y && h.hi > mitte.y && h.eb === UG, JSON.stringify(h));
  assert.equal(g.drohneBahn(mitte, P(70, 0, g.boden + 1.4), T0), null, 'Mittelgasse frei');
  assert.ok(g.drohneBahn(mitte, P(40, 0, g.decke + 0.5), T0), 'Decke');
  const s = g.saeulen.find(c => { const [l] = g.lokal(A, c.x, c.z); return l > 30 && l < 60; }), [sl, sq] = g.lokal(A, s.x, s.z);
  assert.ok(g.drohneBahn(P(sl - 3, sq, g.boden + 2), P(sl + 3, sq, g.boden + 2), T0), 'Stütze');
  assert.ok(g.drohneBahn(mitte, P(40, A.hw + 3, g.boden + 1.4), T0), 'Wand/Erdreich');
  const E1 = g.zonen.find(z => z.name === 'E1'), W = (l, y) => { const [x, z] = g.welt(E1.A, l, 0); return { x, y, z }; };
  const weg = [W(E1.A.L + 3, g.boden + 1.4), W(E1.A.L - 6, g.zoneH(E1, (E1.A.L - 6) / E1.A.L) + 1.4), W(E1.A.L / 2, g.zoneH(E1, 0.5) + 1.6), W(4, T0(...g.welt(E1.A, 4, 0)) + 2)];
  for (let i = 1; i < weg.length; i++) assert.equal(g.drohneBahn(weg[i - 1], weg[i], T0) ?? null, null, 'Rampe E1 Abschnitt ' + i);
  assert.equal(g.drohneHier(0, 50, 0, T0), null, 'weit weg: normale Regeln');
});

test('13.12. BGZ-Hof: vom Gang über die Treppe (OSM 254653932) in die Hofmitte und zurück', () => {
  const hin = gehe({ x: -317.5, z: 445.2, ebene: 0 }, [-309.9, 435.4]); assert.ok(!hin.fest, 'Treppe frei: ' + JSON.stringify(hin));
  const hof = gehe(hin, [-303, 422]); assert.ok(!hof.fest && Math.hypot(hof.x + 303, hof.z - 422) < 0.2, 'in der Hofmitte: ' + JSON.stringify(hof));
  const zur = gehe(gehe(hof, [-309.9, 435.4]), [-317.5, 445.2]); assert.ok(!zur.fest, 'zurück: ' + JSON.stringify(zur));
});

// 25.12.2026 Gregor: Häuser stürzen abschnittsweise ein, wenn 40 % der tragenden Außenwände von EG und 1. OG weg sind (gemeinsam/einsturz.mjs)
import test from 'node:test'; import assert from 'node:assert/strict'; import path from 'node:path'; import { fileURLToPath } from 'node:url';
import { ladeWelt } from '../server/welt.mjs'; import { lochPlanen, lochSetzen, loecherSchliessen, ogHoehe } from '../gemeinsam/wandloch.mjs';
import { EINSTURZ, wandStand, wandAnteil, umrissStand, streifen, stehendeTeile } from '../gemeinsam/einsturz.mjs'; import { imPolygon } from '../gemeinsam/kollision.mjs';
const W = path.join(path.dirname(fileURLToPath(import.meta.url)), '..', 'client'), welt = ladeWelt(path.join(W, 'welt_kertsch')), { innen, kollision: k, gelaende: g } = welt, E = g.einsturz;
const mitte = i => { const [a, b] = i; return (a + b) / 2; }, wo = (A, u, v) => [u * A.ux - v * A.uz, u * A.uz + v * A.ux];
const nach = (min, max) => innen.haeuser.filter(h => !h.plan.halle && !h.plan.lager && !h.plan.gross && E.geschosse(h.nr) >= min && E.geschosse(h.nr) <= max && E.T(h.nr).n >= 2);
// Panzerkanone von einer Seite auf den Abschnitt i, EG und 1. OG im Wechsel → Schüsse bis zum Einsturz
function beschiessen(h, i) {
  const T = E.T(h.nr), st = []; for (const [l, o] of [[h.plan.waende, 0], [h.plan.og?.waende ?? [], 1]]) for (const w of l) { if (!w.aus) continue; const L = Math.hypot(w.b[0] - w.a[0], w.b[1] - w.a[1]); for (let d = 1.3; d < L; d += 2.6) { const x = w.a[0] + (w.b[0] - w.a[0]) * d / L, z = w.a[1] + (w.b[1] - w.a[1]) * d / L; if (T.bei(x, z) === i) st.push([x, h.plan.yf + (o ? ogHoehe(h.plan) : 0) + 1.2, z, -x * T.A.uz + z * T.A.ux]); } }
  st.sort((p, q) => p[3] - q[3]); let n = 0; for (const [x, y, z] of st) { if (wandAnteil(wandStand(h.plan, T, i)) >= EINSTURZ.ab) return n; const p = lochPlanen(innen, x, z, 2.5, { y }); n++; if (p && !p.tuer) lochSetzen(innen, p.hk, p.wi, p.u0, p.u1); } return null;
}
test('40 %: kleine Häuser fallen nach wenigen, Hochhaus-Aufgänge nach etwa acht Kanonentreffern', () => {
  for (const [name, l, min, max] of [['kleines Haus', nach(1, 2), 2, 7], ['Hochhaus', nach(5, 99), 5, 13]]) {
    const n = l.filter((_, i) => i % Math.ceil(l.length / 16) === 0).map(h => beschiessen(h, E.T(h.nr).n >> 1)).sort((a, b) => (a ?? 99) - (b ?? 99)), med = n[n.length >> 1]; loecherSchliessen(innen);
    console.log(`   ${name}: ${n.join(' ')} → Mitte ${med}`); assert.ok(med >= min && med <= max, name + ' ' + med); assert.ok(!n.includes(null), 'jeder Abschnitt kann fallen');
  }
});
test('eingestürzter Aufgang: offen, begehbarer Schuttberg, Nachbarn stehen; danach steht alles wieder', () => {
  const h = nach(9, 99)[0], T = E.T(h.nr), i = T.n >> 1, { A } = T, [x, z] = wo(A, mitte([T.von(i), T.bis(i)]), mitte([A.v0, A.v1])), [nx, nz] = wo(A, mitte([T.von(i + 1), T.bis(i + 1)]), mitte([A.v0, A.v1]));
  const vorher = { wand: h.wand.length, wand1: h.wand1.length, boden: g.hoeheAn(x, z), polys: k.polys.length, dach: k.hoch.an(x, z)?.y }, [ax, az] = wo(A, mitte([T.von(i), T.bis(i)]), A.v0 - 12), [bx, bz] = wo(A, mitte([T.von(i), T.bis(i)]), A.v1 + 12), y = h.plan.yf + 9;
  assert.ok(innen.hausAn(x, z) >= 0); assert.ok(k.strahl(ax, az, bx, bz, 0, null, [y, y]) < 1, 'vorher versperrt das Haus die Schusslinie');
  assert.ok(E.setzen(h.nr, i)); assert.equal(E.setzen(h.nr, i), null, 'nur einmal');
  assert.equal(innen.hausAn(x, z), -1, 'im Freien'); assert.ok(innen.hausAn(nx, nz) >= 0, 'Nachbar steht'); assert.equal(k.hoch.an(x, z), null, 'kein Dach mehr'); assert.ok(k.hoch.an(nx, nz), 'Dach des Nachbarn');
  const berg = g.hoeheAn(x, z) - h.plan.yf; assert.ok(berg > 2.5 && berg < 7, 'Schuttberg ' + berg.toFixed(1)); assert.ok(!k.blockiert(x, z, 0.35), 'begehbar'); assert.equal(k.strahl(ax, az, bx, bz, 0, null, [y, y]), 1, 'darüber frei'); assert.ok(k.strahl(ax, az, bx, bz, 0, null, [h.plan.yf + 1.5, h.plan.yf + 1.5]) < 1, 'der Berg gibt Deckung');
  // Oberfläche ohne Sprünge: vom Vorplatz über den Berg bis in den Nachbarabschnitt
  let sprung = 0, alt = null; for (let s = 0; s <= 1; s += 0.004) { const q = g.hoeheAn(ax + (bx - ax) * s, az + (bz - az) * s); if (alt !== null) sprung = Math.max(sprung, Math.abs(q - alt)); alt = q; } assert.ok(sprung < 0.45, 'quer ' + sprung.toFixed(2));
  sprung = 0; alt = null; for (let u = T.bis(i) - 6; u < T.bis(i) + 1; u += 0.1) { const q = g.hoeheAn(...wo(A, u, mitte([A.v0, A.v1]))); if (alt !== null) sprung = Math.max(sprung, Math.abs(q - alt)); alt = q; } assert.ok(sprung < 0.45, 'zur Bruchkante ' + sprung.toFixed(2));
  E.leeren(); assert.deepEqual({ wand: h.wand.length, wand1: h.wand1.length, boden: g.hoeheAn(x, z), dach: k.hoch.an(x, z)?.y }, { wand: vorher.wand, wand1: vorher.wand1, boden: vorher.boden, dach: vorher.dach }); assert.ok(innen.hausAn(x, z) >= 0); assert.ok(k.strahl(ax, az, bx, bz, 0, null, [y, y]) < 1);
});
test('Leo fährt über den ganzen Schuttberg, langsam und ohne hängen zu bleiben; der Pkw nicht (25.12. Gregor)', async () => {
  const { fahrSchritt, lageAufGelaende, aufSchutt } = await import('../gemeinsam/fahren.mjs');
  for (const [name, h] of [['kleines Haus', nach(1, 2)[0]], ['Hochhaus', nach(9, 99)[0]]]) {
    const T = E.T(h.nr), { A } = T, alle = Array.from({ length: T.n }, (_, i) => i), um = (A.u0 + A.u1) / 2; for (const i of alle) E.setzen(h.nr, i);
    const nur = { blockiert: (x, z, r, eb, o) => k.einsturz.bei(x, z) && k.einsturz.hoehe(x, z) !== null ? k.blockiert(x, z, r, eb, o) : false, hind: null, erdwerke: null };   // nur der Schuttberg zählt, nicht Zäune und Bäume davor
    for (const art of ['leopard', 'pkw']) {
      const [x0, z0] = wo(A, um, A.v0 - 16), f = { art: art === 'pkw' ? 'limousine' : art, k: -1, x: x0, z: z0, w: Math.atan2(-A.uz, A.ux), v: 0, lenk: 0 }; if (!(await import('../gemeinsam/fahrzeuge.mjs')).FAHRKLASSE[f.art]) continue;
      let hoch = 0, vmax = 0, t = 0, steil = 0; const v = () => -f.x * A.uz + f.z * A.ux; for (; t < 60 && v() < A.v1 + 14; t += 0.05) { fahrSchritt(f, { g: 1, l: 0 }, nur, null, g, 0.05); const l = lageAufGelaende(g, f.art, f.x, f.z, f.w); hoch = Math.max(hoch, l.y - E.boden(f.x, f.z)); steil = Math.max(steil, Math.abs(l.neigung), Math.abs(l.schraeg)); if (aufSchutt(g, f.x, f.z) && t > 3) vmax = Math.max(vmax, f.v); }
      if (art === 'leopard') { console.log(`   ${name}: ${t.toFixed(0)} s, ${hoch.toFixed(1)} m hoch, bis ${(vmax * 3.6).toFixed(0)} km/h, ${(steil * 57.3).toFixed(0)}° steil`); assert.ok(v() >= A.v1 + 14, name + ': drüber'); assert.ok(hoch > 1, 'obenauf ' + hoch); assert.ok(steil < 0.7, 'Neigung ' + steil); assert.ok(vmax < 9, 'langsam ' + vmax); } else assert.ok(v() < A.v1, 'Pkw kommt nicht hinüber');
    }
    E.leeren();
  }
});
test('Haus ohne Innenräume: der Block verliert den Abschnitt, der getroffene Umfang zählt', () => {
  const nr = k.polys.findIndex((p, i) => !p.tot && E.ringe[i] && E.T(i).n >= 3 && innen.nachNr.get(i) === undefined && E.geschosse(i) >= 2), T = E.T(nr), { A } = T, i = 1, ring = E.ringe[nr];
  let p = null; for (let v = A.v0 + 1; v < A.v1 && !p; v += 0.5) { const q = wo(A, mitte([T.von(i), T.bis(i)]), v); if (imPolygon(ring, ...q)) p = q; }
  const [s] = umrissStand(ring, T, i, [], 2); assert.ok(s.voll > 5 && !s.weg); assert.ok(k.blockiert(...p)); E.setzen(nr, i); assert.ok(!k.blockiert(...p, 0.2) || k.hind?.trifft(...p, 0.2), 'offen'); assert.equal(stehendeTeile(ring, T, new Set([i])).length, 2); assert.equal(streifen(T, new Set([0, 1])).length, 1);
  E.leeren(); assert.ok(k.blockiert(...p));
});
test('Server: Kanone → Warnung, Frist, Einsturz; Verschüttete, Speicherstand, Rest folgt, zurück', async () => {
  const { ZerstoerSystem } = await import('../server/zerstoerung.mjs'), post = [], opfer = [], h = nach(5, 99).find(q => E.T(q.nr).n >= 5), T = E.T(h.nr), i = 1, { A } = T;
  const raum = { welt, einst: { fahr: { zerst: { baeume: false, loecher: true, lochBreite: 2.5, einsturz: 40 } } }, broadcast: (n, m) => post.push([n, m]), clientSenden() {}, lauf: new Map(), spielerGetroffen: (id, m, b, q, z, text) => opfer.push([id, text]) }, zs = raum.zerst = new ZerstoerSystem(raum);
  const [px, pz] = wo(A, mitte([T.von(i), T.bis(i)]), mitte([A.v0, A.v1])), [qx, qz] = wo(A, mitte([T.von(i + 2), T.bis(i + 2)]), mitte([A.v0, A.v1])); raum.lauf.set('drin', { x: px, z: pz, ebene: 1 }); raum.lauf.set('neben', { x: qx, z: qz, ebene: 1 });
  const wege = [...welt.wegfeld.gesperrt.slice(0)], st = []; for (const [l, o] of [[h.plan.waende, 0], [h.plan.og.waende, 1]]) for (const w of l) { if (!w.aus) continue; const L = Math.hypot(w.b[0] - w.a[0], w.b[1] - w.a[1]); for (let d = 1.3; d < L; d += 2.6) { const x = w.a[0] + (w.b[0] - w.a[0]) * d / L, z = w.a[1] + (w.b[1] - w.a[1]) * d / L; if (T.bei(x, z) === i) st.push([x, h.plan.yf + (o ? ogHoehe(h.plan) : 0) + 1.2, z]); } }
  let n = 0; for (const [x, y, z] of st) { if (zs.einsturz.laeuft.size) break; zs.einschlag({ punkt: [x, y, z], art: 'haus' }, 'kanone', [0, 0, 1]); n++; } assert.ok(n > 2 && n < 14, n + ' Treffer');   // Erdgeschoss zuerst: das schwächere Stockwerk zählt
  const warn = post.flatMap(([, m]) => m.ew ?? []); assert.deepEqual(warn[0], [h.nr, i, -1], 'erst Warnung'); assert.deepEqual(warn.at(-1), [h.nr, i, 40], 'dann 4 s Frist'); assert.equal(E.n, 0);
  zs.einsturz.schritt(3.9); assert.equal(E.n, 0); zs.einsturz.schritt(0.2); assert.ok(E.weg(h.nr, i)); assert.deepEqual(opfer, [['drin', 'Verschüttet']]); assert.deepEqual(post.at(-1)[1].e, [[h.nr, i]]); assert.deepEqual(zs.stand().e, [[h.nr, i]]);
  assert.ok(welt.wegfeld.zu(welt.wegfeld.zelle(qx, qz)), 'Nachbar bleibt Haus'); const frei = []; for (let u = T.von(i) + 2; u < T.bis(i) - 2; u++) frei.push(!welt.wegfeld.zu(welt.wegfeld.zelle(...wo(A, u, mitte([A.v0, A.v1]))))); assert.ok(frei.filter(Boolean).length > frei.length * 0.7, 'über den Schutt führen Wege');
  assert.equal(k.ebeneNach(px, pz, 1), 0, 'über die Bruchkante fällt man auf den Schutt'); assert.equal(k.ebeneNach(qx, qz, 1), 1);
  const d = JSON.parse(JSON.stringify(zs.einsturz.daten())); for (let j = 2; j <= T.n >> 1; j++) zs.einsturz.stuerzen([[h.nr, j]]); if (E.haeuser.get(h.nr).weg.size <= T.n / 2) zs.einsturz.stuerzen([[h.nr, 0]]); assert.ok(zs.einsturz.laeuft.size > 0, 'der Rest folgt'); for (let s = 0; s < 40; s++) zs.einsturz.schritt(1); assert.equal(E.haeuser.get(h.nr).weg.size, T.n, 'alles liegt');
  zs.zurueck(); assert.equal(E.n, 0); assert.deepEqual([...welt.wegfeld.gesperrt], wege); zs.einsturz.laden(d); assert.ok(E.weg(h.nr, i)); zs.zurueck();
  assert.equal(zs.einsturz.kann(welt.lager?.nr), false, 'nie das Safehouse'); raum.einst.fahr.zerst.einsturz = 0; zs.einsturz.getroffen(h.nr, px, pz); assert.equal(zs.einsturz.laeuft.size, 0, '0 = aus');
});

test('Haus 0210: fehlt im Erdgeschoss die ganze Vorderwand, fällt der Aufgang; aus dem Speicherstand, sobald jemand in der Nähe ist', async () => {
  const { ZerstoerSystem } = await import('../server/zerstoerung.mjs'), h = innen.haeuser.find(q => q.nr === 446), T = E.T(446), i = 2, post = [];
  const raum = { welt, einst: { fahr: { zerst: { baeume: false, loecher: true, lochBreite: 2.5, einsturz: 40 } } }, broadcast: (n, m) => post.push(m), clientSenden() {}, lauf: new Map() }, zs = new ZerstoerSystem(raum), hk = innen.haeuser.indexOf(h);
  h.plan.waende.forEach((w, wi) => { if (!w.aus) return; const v = p => -p[0] * T.A.uz + p[1] * T.A.ux; if (Math.abs(v(w.a) - v(w.b)) > 1 || (v(w.a) + v(w.b)) / 2 > (T.A.v0 + T.A.v1) / 2) return; const L = Math.hypot(w.b[0] - w.a[0], w.b[1] - w.a[1]); for (let u = 1; u < L - 1; u += 2.5) { const l = lochSetzen(innen, hk, wi, u, Math.min(L - 0.5, u + 2.5)); if (l) zs.loecher.push(l); } });
  const s = wandStand(h.plan, T, i); assert.ok(s[0].weg / s[0].voll > 0.4 && s[1].weg === 0, JSON.stringify(s)); zs.einsturz.laden(); assert.ok(zs.einsturz.reif.has('446:2')); zs.einsturz.schritt(1.1); assert.equal(zs.einsturz.laeuft.size, 0, 'niemand da');
  raum.lauf.set('ich', { x: E.ringe[446][0][0] + 30, z: E.ringe[446][0][1], ebene: 0 }); zs.einsturz.schritt(1.1); assert.ok(zs.einsturz.laeuft.has('446:2')); for (let q = 0; q < 6; q++) zs.einsturz.schritt(1); assert.ok(E.weg(446, 2)); zs.zurueck(); loecherSchliessen(innen);
});

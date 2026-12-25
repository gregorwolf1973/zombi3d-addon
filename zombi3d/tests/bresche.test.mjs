// 24.12. Gregor: „Ich möchte in oberen Geschossen auch Wände durchschießen können und Fenster usw.“ – Löcher im Obergeschoss (gemeinsam/wandloch.mjs, 'bresche')
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { WELT_ORDNER } from './hilfe.mjs';
import { ladeWelt } from '../server/welt.mjs';
import { ZerstoerSystem, MK_WAND_TREFFER } from '../server/zerstoerung.mjs';
import { schussBahn } from '../gemeinsam/kanone.mjs';
import { lochSetzen, loecherSchliessen, breschen, breschenMit, OG_WAND, BRESCHE, ogHoehe } from '../gemeinsam/wandloch.mjs';

const welt = await ladeWelt(WELT_ORDNER), innen = welt.innen, kol = welt.kollision;
const quer = [];
// Außenwände des Obergeschosses mit freiem Schussfeld: { h, w, wi, mx, mz, nx, nz, ux, uz, L, y (Brusthöhe oben) }
function* waende(mitFenster) {
  for (const h of innen.haeuser) {
    if (!h.plan.og || h.plan.gross || h.plan.halle || h.plan.lager || h.plan.rohbau) continue;
    for (const [wi, w] of h.plan.og.waende.entries()) {
      if (!w.aus || (w.h ?? 9) < 2) continue; const dx = w.b[0] - w.a[0], dz = w.b[1] - w.a[1], L = Math.hypot(dx, dz); if (L < 5) continue;
      const f = (w.oe ?? []).find(o => o[4] === 'fenster' && o[0] > 1.6 && o[1] < L - 1.6); if (!!f !== mitFenster) continue;
      const u = f ? (f[0] + f[1]) / 2 : L / 2, ux = dx / L, uz = dz / L, mx = w.a[0] + ux * u, mz = w.a[1] + uz * u, y = h.plan.yf + ogHoehe(h.plan) + 1.4;
      if (h.plan.og.waende.some((v, j) => { if (j === wi) return false; const ex = v.b[0] - v.a[0], ez = v.b[1] - v.a[1], t = Math.max(0, Math.min(1, ((mx - v.a[0]) * ex + (mz - v.a[1]) * ez) / (ex * ex + ez * ez || 1))); return Math.hypot(v.a[0] + ex * t - mx, v.a[1] + ez * t - mz) < 0.5; })) { quer.push([h.nr, wi]); continue; }   // Querwand stößt innen an die Mitte: die hält (wie im Erdgeschoss)
      for (const s of [1, -1]) {
        const nx = -uz * s, nz = ux * s; if (innen.hausAn(mx + nx * 0.8, mz + nz * 0.8) >= 0 || innen.hausAn(mx - nx * 0.8, mz - nz * 0.8) !== h.k) continue;
        if (welt.gelaende.terrainAn(mx + nx * 16, mz + nz * 16) > h.plan.yf + 2 || kol.strahl(mx + nx * 16, mz + nz * 16, mx + nx * 0.4, mz + nz * 0.4, 0, null, [y, y, true]) < 1 || kol.baumStrahl(mx + nx * 16, mz + nz * 16, mx, mz) < 1) continue;
        yield { h, w, wi, mx, mz, nx, nz, ux, uz, L, y, f };
      }
    }
  }
}
const schuss = q => schussBahn({ m: [q.mx + q.nx * 15, q.y, q.mz + q.nz * 15], d: [-q.nx, 0, -q.nz], reichweite: 60, kollision: kol, gelaende: welt.gelaende });
const raum = () => { const post = []; return { post, welt, einst: { fahr: { zerst: { baeume: false, loecher: true, lochBreite: 2.5 } } }, broadcast: (n, m) => post.push([n, m]) }; };

test('Öffnungen: Fenster im Loch gehen auf, Türen bleiben, ferne Fenster auch', () => {
  assert.deepEqual(breschenMit([[1, 2.2, 0.9, 2.2, 'fenster'], [6, 7, 0.9, 2.2, 'fenster'], [3.6, 4.5, 0, 2, 'tuer']], [[1.5, 3.2, 0.5, 2.1]]), [[1, 3.2, 0.5, 2.2, 'bresche'], [3.6, 4.5, 0, 2, 'tuer'], [6, 7, 0.9, 2.2, 'fenster']]);
});

test('Kanone reißt ein Loch in die Wand des Obergeschosses, die nächste Granate fliegt hinein; das Erdgeschoss bleibt heil, niemand läuft hindurch', () => {
  let n = 0;
  for (const q of waende(false)) {
    if (++n > 6) break;
    const b = schuss(q); assert.equal(b.art, 'haus'); assert.ok(Math.hypot(b.punkt[0] - q.mx, b.punkt[2] - q.mz) < 0.6, 'trifft die Außenwand');
    const r = raum(), z = new ZerstoerSystem(r), neu = z.einschlag(b, 'kanone', [-q.nx, 0, -q.nz]);
    assert.equal(neu.l.length, 1, 'ein Loch'); const [nr, wi, u0, u1] = neu.l[0]; assert.equal(nr, q.h.nr); assert.equal(wi, q.wi + OG_WAND); assert.ok(u1 - u0 >= 120);
    assert.equal(q.h.loecher.length, 0, 'Erdgeschoss heil'); const o = breschen(q.h)[0]; assert.ok(o.unten >= 0.4 && o.unten <= BRESCHE.unten && o.h >= BRESCHE.oben, `Brüstung bleibt: ${o.unten}–${o.h}`);
    const b2 = schuss(q); assert.ok(b2.t * 60 > 15.5, 'die nächste Granate fliegt durch das Loch: ' + (b2.t * 60).toFixed(1));
    assert.ok(q.h.wand1.some(s => Math.hypot(q.mx - s.cx, q.mz - s.cz) < s.hl + 0.3), 'die Wand sperrt weiter für Figuren');
    assert.ok(kol.strahl(q.mx + q.nx, q.mz + q.nz, q.mx - q.nx * 0.5, q.mz - q.nz * 0.5, 1) >= 1, 'Splitter und Sicht gehen hindurch');
    const tief = { ...q, y: q.h.plan.yf + ogHoehe(q.h.plan) + 0.2 }; assert.ok(schuss(tief).t * 60 < 15.4, 'Brüstung hält');
    z.zurueck(); assert.equal(breschen(q.h).length, 0); assert.ok(schuss(q).t * 60 < 15.4, 'nach dem Zurückstellen wieder heil');
  }
  assert.ok(n > 3, n + ' Wände geprüft');
});

test('Fenster im Obergeschoss: die Granate detoniert daran und reißt es samt Wand heraus; Bordkanone erst nach mehreren Treffern und kleiner', () => {
  let n = 0;
  for (const q of waende(true)) {
    if (++n > 4) break;
    const r = raum(), z = new ZerstoerSystem(r), b = schuss(q); assert.ok(b.t * 60 < 15.4, 'Fenster hält die Granate auf');
    for (let i = 1; i < MK_WAND_TREFFER; i++) assert.equal(z.einschlag(b, 'mk', [-q.nx, 0, -q.nz]).l.length, 0);
    const l = z.einschlag(b, 'mk', [-q.nx, 0, -q.nz]).l; assert.equal(l.length, 1); assert.ok(l[0][4] > 0, 'Höhe gemeldet (Bordkanone)');
    assert.ok(!q.w.oe.some(o => o[4] === 'fenster' && o[0] < q.f[1] && o[1] > q.f[0]), 'Fenster ist weg'); assert.ok(schuss(q).t * 60 > 15.5);
    // Client und Spielstand: dieselbe Zeile ergibt dasselbe Loch
    const vorher = JSON.stringify(breschen(q.h)); loecherSchliessen(innen); const [, wi, u0, u1, hoch] = l[0]; assert.ok(lochSetzen(innen, q.h.k, wi, u0 / 100, u1 / 100, hoch / 100)); assert.equal(JSON.stringify(breschen(q.h)), vorher);
    loecherSchliessen(innen);
  }
  assert.ok(n > 2, n + ' Fenster geprüft');
});

test('über dem Dach und in höheren Stockwerken: kein Loch, kein Absturz', () => {
  const q = waende(false).next().value, z = new ZerstoerSystem(raum());
  assert.equal(z.lochReissen(q.mx, q.h.plan.yf + 3 * ogHoehe(q.h.plan), q.mz, 2.5), null);
  assert.equal(schuss({ ...q, y: q.h.plan.yf + 60 }).art === 'haus' && kol.mitHoehen, false, '60 m hoch fliegt die Granate darüber');
});

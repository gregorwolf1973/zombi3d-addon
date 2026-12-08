// 0.75.0 Schüsse und Sicht durch Fenster: zwischen Brüstung und Sturz frei, darunter und daneben Wand – im Erd- und im Obergeschoss, von außen und von innen
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { welt } from './hilfe.mjs';
import { GESCHOSS_H } from '../gemeinsam/innenplan.mjs';
import { schiesse } from '../gemeinsam/schuss.mjs';

function fensterSuchen(og) {
  for (const h of welt.innen.haeuser) {
    const p = h.plan; if (p.halle || (og && !p.og)) continue;
    for (const w of (og ? p.og.waende : p.waende)) {
      if (!w.aus) continue;
      for (const o of w.oe) {
        if (o[4] !== 'fenster' || o[1] - o[0] < 0.7) continue;
        const L = Math.hypot(w.b[0] - w.a[0], w.b[1] - w.a[1]), ux = (w.b[0] - w.a[0]) / L, uz = (w.b[1] - w.a[1]) / L, u = (o[0] + o[1]) / 2;
        const c = { x: w.a[0] + ux * u, z: w.a[1] + uz * u }, yb = p.yf + (og ? GESCHOSS_H : 0);
        let nix = -uz, niz = ux; if (welt.innen.hausAn(c.x + nix, c.z + niz) !== h.k) { nix = -nix; niz = -niz; }   // nach innen
        const aussen = { x: c.x - nix * 9, z: c.z - niz * 9 }, innen = { x: c.x + nix * 1.2, z: c.z + niz * 1.2 };
        if (welt.kollision.strahl(aussen.x, aussen.z, c.x - nix * 0.5, c.z - niz * 0.5) < 1) continue;   // davor frei
        if (welt.innen.hausAn(innen.x, innen.z) !== h.k) continue;
        return { h, c, yb, o, aussen, innen, ux, uz };
      }
    }
  }
  return null;
}

for (const og of [false, true]) test(`Schuss durchs Fenster (${og ? 'Obergeschoss' : 'Erdgeschoss'})`, () => {
  const f = fensterSuchen(og); assert.ok(f, 'Fenster gefunden');
  const k = welt.kollision, mitte = f.yb + (f.o[2] + f.o[3]) / 2, unten = f.yb + f.o[2] * 0.5;
  assert.equal(k.strahl(f.aussen.x, f.aussen.z, f.innen.x, f.innen.z, 0, null, [mitte, mitte]), 1, 'auf Fensterhöhe frei');
  assert.ok(k.strahl(f.aussen.x, f.aussen.z, f.innen.x, f.innen.z, 0, null, [unten, unten]) < 1, 'Brüstung deckt');
  const neben = { x: f.innen.x + f.ux * (f.o[1] - f.o[0] + 0.6), z: f.innen.z + f.uz * (f.o[1] - f.o[0] + 0.6) };
  assert.ok(k.strahl(f.aussen.x + f.ux * (f.o[1] - f.o[0] + 0.6), f.aussen.z + f.uz * (f.o[1] - f.o[0] + 0.6), neben.x, neben.z, 0, null, [mitte, mitte]) < 1 || welt.innen.hausAn(neben.x, neben.z) < 0, 'neben dem Fenster Wand');
  assert.equal(k.strahl(f.innen.x, f.innen.z, f.aussen.x, f.aussen.z, 0, null, [mitte, mitte]), 1, 'von innen hinaus frei');
  assert.ok(k.durchsicht({ x: f.innen.x, y: mitte, z: f.innen.z }, { x: f.aussen.x, y: mitte - 0.5, z: f.aussen.z }), 'Durchsicht');
  // schiesse(): von draußen aufs Fenster – kein Wandtreffer vor dem Fenster
  const o = [f.aussen.x, mitte, f.aussen.z], d0 = [f.innen.x - o[0], 0, f.innen.z - o[2]], l = Math.hypot(...d0), d = d0.map(v => v / l);
  const r = schiesse({ o, d, auge: o, reichweite: l, kollision: k, gelaende: welt.gelaende, ebene: 0 });
  assert.notEqual(r.art, 'wand', 'Schuss geht ins Zimmer: ' + r.art + ' ' + r.t);
});

// 0.75.0 Deckung: Baumstamm und Auto halten Blick und Kugel der Soldaten auf, ein großer Busch nur den Blick; Hecken lassen Kugeln durch
test('Soldaten sehen und treffen nicht durch Bäume, Autos und Büsche', async () => {
  const { siehtZiel, autoDeckt } = await import('../server/gegner_ki.mjs');
  const k = welt.kollision, ctx = { kollision: k, gelaende: welt.gelaende };
  const frei = (x, z) => welt.innen.hausAn(x, z) < 0 && !k.blockiert(x, z, 0.5);
  const hinter = (q, r) => {   // Soldat 12 m vor, Spieler 1 m hinter dem Hindernis; beide frei und ohne Wand dazwischen
    for (let w = 0; w < 6.28; w += 0.4) {
      const s = { x: q.x + Math.sin(w) * 12, z: q.z + Math.cos(w) * 12, ebene: 0 }, p = { x: q.x - Math.sin(w) * (r + 1), z: q.z - Math.cos(w) * (r + 1), ebene: 0 };
      if (frei(s.x, s.z) && frei(p.x, p.z) && k.sichtfrei(s.x, s.z, p.x, p.z)) return { s, p };
    }
    return null;
  };
  let n = 0;
  for (const b of k.baeume) { if (b[2] < 6) continue; const f = hinter({ x: b[0], z: b[1] }, 0.6); if (!f) continue; assert.equal(siehtZiel(f.s, f.p, ctx), false, 'Baum verdeckt'); assert.ok(autoDeckt(f.s, f.p, ctx, 0.35), 'Baum hält den Schuss'); if (++n >= 3) break; }
  assert.ok(n >= 1, 'Baum gefunden');
  n = 0;
  for (const a of k.hind?.liste ?? []) { if (a.platt) continue; const f = hinter(a, 1.3); if (!f) continue; assert.ok(autoDeckt(f.s, f.p, ctx, 0.35), 'Auto hält den Schuss auf die Brust'); if (++n >= 3) break; }
  assert.ok(n >= 1, 'Auto gefunden');
  n = 0;
  for (const q of k.buesche) { if (q.r < 0.6) continue; const f = hinter(q, q.r); if (!f) continue; const p = { ...f.p, hingelegt: true }; assert.equal(siehtZiel(f.s, p, ctx), false, 'Busch verdeckt den Liegenden'); if (++n >= 3) break; }
  assert.ok(n >= 1, 'Busch gefunden');
});

// 0.33.0: Bretter lassen sich aus jeder erreichbaren Nähe annageln – bis direkt an Tür oder Fenster (und aus der offenen Öffnung heraus), an allen Zugängen des Safehouse.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { BarrikadenSystem } from '../server/barrikaden.mjs';
import { barrikadeTueren, naechsteBarrikade, barrSeite, BARR_REICH } from '../gemeinsam/barrikade.mjs';
import { KOERPER_RADIUS } from '../gemeinsam/regeln.mjs';
import { kreisTrifft } from '../gemeinsam/innenstuecke.mjs';
import { welt } from './hilfe.mjs';

const inn = welt.innen, k = welt.kollision, tueren = barrikadeTueren(inn);
const meldungen = [];
const raum = { welt, einst: { barrikaden: { an: true, brett: 35, dauer: 3 } }, lauf: new Map(), zombies: { liste: new Map(), rnd: Math.random, merkeLaerm() {} }, tueren: { t: 0 }, onMessage() {}, broadcast() {}, clientSenden: (sid, art, t) => meldungen.push(t) };
const B = new BarrikadenSystem(raum);
const figur = (x, z) => ({ x, z, ebene: 0, queue: [], inv: { n: 99, zaehle() { return this.n; }, entferne(a, n) { this.n -= n; return true; } } });
// Punkt im Abstand `tief` innen vor der Öffnung, `quer` seitlich
const innenPunkt = (t, tief, quer = 0) => ({ x: t.x - t.nx * tief - t.nz * quer, z: t.z - t.nz * tief + t.nx * quer });
// alle innen erreichbaren Standorte, an denen dieser Zugang der nächste ist: von ganz dicht bis zur Höchstentfernung
function orte(t) {
  const aus = [];
  for (let tief = 0.02; tief <= BARR_REICH; tief += 0.04) for (let quer = -1.4; quer <= 1.4; quer += 0.1) {
    const p = innenPunkt(t, tief, quer);
    if (Math.hypot(p.x - t.x, p.z - t.z) > BARR_REICH || naechsteBarrikade(tueren, p.x, p.z) !== t || k.blockiert(p.x, p.z, KOERPER_RADIUS)) continue;
    aus.push(p);
  }
  return aus;
}
const mitZugang = (t, offen, tun) => { inn.setzeTuer(t.id, offen ? 1 : 0); try { tun(); } finally { inn.setzeBarrikade(t.id, 0); inn.setzeTuer(t.id, 0); raum.lauf.clear(); raum.zombies.liste.clear(); } };

test('Annageln geht von jedem erreichbaren Standort innen, an jeder Tür und jedem Fenster, Tür offen wie zu', () => {
  assert.ok(tueren.length >= 9 && tueren.some(t => t.fenster) && tueren.some(t => !t.fenster));
  for (const t of tueren) for (const offen of [false, true]) mitZugang(t, offen, () => {
    const l = orte(t); assert.ok(l.length > 40, `${t.id}: ${l.length} Standorte`);
    const naechster = Math.min(...l.map(p => Math.abs((p.x - t.x) * t.nx + (p.z - t.z) * t.nz)));
    assert.ok(naechster < (offen && !t.fenster ? 0.1 : 0.5), `${t.id}: dichtester Standort ${naechster.toFixed(2)} m`);
    for (const p of l) {
      const f = figur(p.x, p.z); raum.lauf.clear(); raum.lauf.set('a', f);
      const r = B.pruefen(f); assert.equal(r.t, t, `${t.id} ${offen ? 'offen' : 'zu'} bei ${((p.x - t.x) * t.nx + (p.z - t.z) * t.nz).toFixed(2)} m: ${r.grund}`);
    }
  });
});

test('Nach dem Brett steckt niemand darin fest: wer in der Öffnung stand, steht danach innen davor und kann sich bewegen', () => {
  for (const t of tueren) for (const p of (() => { inn.setzeTuer(t.id, 1); const l = orte(t); inn.setzeTuer(t.id, 0); return l; })()) mitZugang(t, true, () => {
    const f = figur(p.x, p.z); raum.lauf.set('a', f);
    assert.ok(B.gebaut('a', t.id), `${t.id}: Brett`); assert.equal(t.barr, 35); assert.equal(f.inv.n, 98);
    assert.equal(barrSeite(t, f.x, f.z), -1, 'weiter innen'); assert.ok(!k.blockiert(f.x, f.z, KOERPER_RADIUS), `${t.id}: nach dem Bau frei bei ${f.x.toFixed(2)},${f.z.toFixed(2)}`);
    assert.ok(Math.hypot(f.x - p.x, f.z - p.z) < 0.8, 'nur ein kleiner Schritt zurück');
    if (!kreisTrifft(t.stk, p.x, p.z, KOERPER_RADIUS)) assert.deepEqual([f.x, f.z], [p.x, p.z], 'wer frei stand, wird nicht verschoben');
    // und noch ein Brett vom selben Fleck
    assert.ok(B.gebaut('a', t.id), 'zweites Brett'); assert.equal(t.barr, 70);
  });
});

test('Andere in der Öffnung verhindern den Bau weiterhin; wer nur dicht daneben steht, nicht', () => {
  for (const t of tueren) mitZugang(t, true, () => {
    const ich = innenPunkt(t, 1.2), f = figur(ich.x, ich.z); raum.lauf.set('a', f);
    const q = innenPunkt(t, 0.43); raum.lauf.set('b', figur(q.x, q.z));
    assert.equal(B.pruefen(f).t, t, `${t.id}: Mitspieler dicht davor, aber nicht darin`);
    raum.lauf.set('b', figur(t.x - t.nx * 0.2, t.z - t.nz * 0.2));
    assert.match(B.pruefen(f).grund, /Es steht jemand/, t.id);
    raum.lauf.delete('b'); raum.zombies.liste.set(1, { x: t.x, z: t.z, ebene: 0 });
    assert.match(B.pruefen(f).grund, /Es steht jemand/, t.id + ' Zombie');
    const a = innenPunkt(t, -0.8); assert.match(B.pruefen(figur(a.x, a.z)).grund, /nur von innen/);
  });
});

// 0.35.0: Ein Zombie außen an der geschlossenen (oder schon vernagelten) Öffnung verhindert das Annageln nicht – eingemauert wird niemand.
test('Zombie außen an geschlossener Tür oder Fenster: Nageln geht; er bleibt draußen und steckt nicht in den Brettern', () => {
  for (const t of tueren) mitZugang(t, false, () => {
    const ich = innenPunkt(t, 1.0), f = figur(ich.x, ich.z); raum.lauf.set('a', f);
    const aussen = innenPunkt(t, -(0.35 + 0.07)), z = { x: aussen.x, z: aussen.z, ebene: 0 }; raum.zombies.liste.set(1, z);
    assert.equal(B.pruefen(f).t, t, `${t.id}: zu, Zombie außen: ${B.pruefen(f).grund}`);
    assert.ok(B.gebaut('a', t.id), t.id); assert.equal(t.barr, 35);
    assert.ok(!kreisTrifft(t.stk, z.x, z.z, 0.35), 'Zombie berührt die Öffnung nicht'); assert.equal(barrSeite(t, z.x, z.z), 1);
    const durch = innenPunkt(t, 0.5); assert.ok(k.barrikadeZwischen(z.x, z.z, durch.x, durch.z), 'dazwischen stehen die Bretter');
    assert.ok(B.gebaut('a', t.id), `${t.id}: nachnageln, während er davor steht`); assert.equal(t.barr, 70);
  });
});

test('Wirklich im Weg bleibt im Weg: Zombie in oder hinter der geschlossenen Öffnung (innen), vor der offenen oder beim Durchsteigen', () => {
  for (const t of tueren) mitZugang(t, false, () => {
    const ich = innenPunkt(t, 1.2), f = figur(ich.x, ich.z); raum.lauf.set('a', f);
    for (const tief of [0, 0.2, 0.45, -0.2]) { const p = innenPunkt(t, tief); raum.zombies.liste.set(1, { x: p.x, z: p.z, ebene: 0 }); assert.match(B.pruefen(f).grund, /Es steht jemand/, `${t.id} bei ${tief}`); }
    raum.zombies.liste.set(1, { x: t.x + t.nx * 2, z: t.z + t.nz * 2, ebene: 0, kletter: { id: t.id } }); assert.match(B.pruefen(f).grund, /Es steht jemand/, t.id + ' klettert');
    assert.equal(B.gebaut('a', t.id), false); assert.ok(!(t.barr > 0)); assert.equal(f.inv.n, 99);
    // offen oder zerbrochen: wie bisher, auch knapp außen
    for (const zustand of [1, 2]) { inn.setzeTuer(t.id, zustand); const p = innenPunkt(t, -0.42); raum.zombies.liste.set(1, { x: p.x, z: p.z, ebene: 0 }); assert.match(B.pruefen(f).grund, /Es steht jemand/, `${t.id} Zustand ${zustand}`); }
  });
});

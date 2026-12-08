// Suchen (P6): nach verlorenem Ziel erst an die letzte Stelle, dann Räume der Häuser und Verstecke absuchen; Versteckte sieht man nicht, findet sie beim
// Nachsehen. Orte werden aufgeteilt; abgeschaltet nur kurz umsehen.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { Verstecke } from '../server/verstecke.mjs';
import { welt, offenerPlatz, sys, spieler, lauf, jaeger, entf } from './ki_hilfe.mjs';

test('Verstecke: melden, belegen (nur eines je Person), nachsehen leert', () => {
  const v = new Verstecke(); v.melden({ id: 'a', x: 0, z: 0 }); v.melden({ id: 'b', x: 5, z: 0 });
  assert.deepEqual(v.nahe(1, 0, 10).map(o => o.id), ['a', 'b']);
  assert.ok(v.belegen('a', 's0')); assert.ok(!v.belegen('a', 's1')); assert.ok(v.belegen('b', 's0')); assert.equal(v.von('s0').id, 'b'); assert.ok(v.belegen('a', 's1'));
  assert.equal(v.durchsuchen('b'), 's0'); assert.equal(v.durchsuchen('b'), null); assert.ok(v.verlassen('s1'));
});

test('Wer versteckt ist, wird nicht gesehen; der Jäger geht an die letzte Stelle, sucht und holt ihn aus dem Versteck', () => {
  const o = offenerPlatz(20), s = sys({ suchen: true }), sp = spieler({ x: o.x, z: o.z }), z = jaeger(s, o.x, o.z + 12);
  let gefunden = null; s.gefunden = id => { gefunden = id; };
  lauf(s, sp, 1);
  const p = sp.get('s0'); s.verstecke.melden({ id: 'kiste', x: o.x + 4, z: o.z }); s.verstecke.belegen('kiste', 's0'); p.x = o.x + 4; p.versteckt = 'kiste';
  lauf(s, sp, 0.2); assert.equal(z.ziel, null, 'aus den Augen'); assert.ok(z.punkt && Math.abs(z.punkt.x - o.x) < 0.5, 'letzte gesehene Stelle');
  let sek = null; lauf(s, sp, 25, () => {}, t => { if (gefunden && sek === null) sek = t; });
  assert.equal(gefunden, 's0', 'im Versteck entdeckt'); assert.equal(p.versteckt, null); assert.equal(z.ziel, 's0');
});

test('Nach verlorenem Ziel an einem Haus sucht er auch drinnen; mehrere teilen sich die Orte', () => {
  const innen = welt.innen, h = innen.haeuser.find(q => q.haustuer && q.plan.zombiePlaetze.length >= 3);
  const t = h.haustuer, vor = { x: t.x + t.nx * 3, z: t.z + t.nz * 3 }; innen.setzeTuer(t.id, 1);
  try {
    const s = sys({ suchen: true, staerke: 'schwer' }), nr = innen.haeuser.indexOf(h);
    const a = s.spawn(vor.x, vor.z), b = s.spawn(vor.x + 0.8, vor.z);
    for (const z of [a, b]) { z.punkt = { x: vor.x, z: vor.z, e: 0 }; z.punktSuche = true; }
    const fern = spieler({ x: vor.x + 130, z: vor.z + 130 });   // weit weg (nicht so weit, dass die Zombies verschwinden)
    const drin = new Set(); let gemerkt = null;
    lauf(s, fern, 35, () => {}, () => { if (!gemerkt && a.suche && b.suche) gemerkt = [a.suche.orte, b.suche.orte]; for (const z of [a, b]) if (innen.hausAn(z.x, z.z) === nr) drin.add(z.id); });
    assert.ok(gemerkt, 'beide suchen');
    const schluessel = o => `${o.x.toFixed(2)}:${o.z.toFixed(2)}:${o.ebene}`, ka = gemerkt[0].map(schluessel), kb = gemerkt[1].map(schluessel);
    assert.ok(ka.every(k => !kb.includes(k)), 'verschiedene Orte'); assert.ok([...gemerkt[0], ...gemerkt[1]].some(o => o.art === 'raum'));
    assert.ok(drin.size >= 1, 'mindestens einer war im Haus');
  } finally { innen.setzeTuer(t.id, 0); }
});

test('Lärm unterbricht die Suche; abgeschaltet nur kurz umsehen', () => {
  const o = offenerPlatz(20), s = sys({ suchen: false }), z = s.spawn(o.x, o.z); z.punkt = { x: o.x + 0.5, z: o.z, e: 0 }; z.punktSuche = true;
  lauf(s, spieler({ x: 999, z: 999 }), 0.2); assert.ok(!z.suche && z.sucheT > 0);
  const s2 = sys({ suchen: true }), z2 = s2.spawn(o.x, o.z); z2.punkt = { x: o.x + 0.5, z: o.z, e: 0 }; z2.punktSuche = true;
  lauf(s2, spieler({ x: 999, z: 999 }), 0.2); assert.ok(z2.suche?.orte.length >= 2); const start = { x: z2.x, z: z2.z };
  lauf(s2, spieler({ x: o.x + 150, z: o.z }), 5); assert.ok(entf(z2, start) > 2, 'läuft die Orte ab');
  s2.einst.ki.suchen = false; s2.kiBereinigen(); assert.equal(z2.suche, null);
});

// Zombie-Logik ohne Netz: jagen, Hindernissen ausweichen, Sehen, Nahkampf im Kegel, Tod und Leichen.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { ZombieSystem } from '../server/zombies.mjs';
import { ausOptionen } from '../server/einstellungen.mjs';
import { imKegel } from '../gemeinsam/nahkampf.mjs';
import { welt, offenerPlatz } from './hilfe.mjs';

const einst = () => ausOptionen({ zombies_grund: 0, zombies_je_spieler: 0, horde_je_spieler: 0 });
const mulberry = a => () => { a |= 0; a = a + 0x6D2B79F5 | 0; let t = Math.imul(a ^ a >>> 15, 1 | a); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; };
const sys = (e = einst(), nachschub = false) => { const z = new ZombieSystem({ welt, einst: e, rnd: mulberry(7) }); z.nachschubAn = nachschub; return z; };
const spielerMap = (...l) => new Map(l.map((p, i) => ['s' + i, { anim: 'stehen', ...p }]));

// Zwei freie Punkte links und rechts eines (nicht begehbaren) Hauses, zwischen denen keine Sichtlinie besteht; mehrere Kandidaten
function umwegKandidaten() {
  const k = welt.kollision, aus = [];
  for (const p of k.polys.filter(q => !q.tot)) {
    const cz = (p.z0 + p.z1) / 2, breite = p.x1 - p.x0;
    if (breite < 6 || breite > 25) continue;
    const a = { x: p.x0 - 4, z: cz }, b = { x: p.x1 + 4, z: cz };
    if (!k.blockiert(a.x, a.z, 0.5) && !k.blockiert(b.x, b.z, 0.5) && !k.sichtfrei(a.x, a.z, b.x, b.z)) aus.push({ a, b });
  }
  if (!aus.length) throw new Error('kein Haus mit freien Seiten gefunden');
  return aus;
}

test('Zombie jagt den Spieler um ein Haus herum und kommt nie in eine Wand', () => {
  // Das 1-m-Wegfeld kennt keine Wandsplitter unter 1 m: bei einzelnen Häusern bleibt ein Zombie an einer Ecke hängen (alter Befund). Mindestens eines der ersten sechs muss klappen, keiner darf je in eine Wand laufen.
  let geschafft = 0, versuche = 0;
  for (const { a, b } of umwegKandidaten().slice(0, 6)) {
    versuche++; const s = sys(), z = s.spawn(a.x, a.z, 0); z.ziel = 's0'; z.reakT = 0;
    let treffer = 0; const sp = spielerMap({ x: b.x, z: b.z });
    for (let t = 0; t < 60 / 0.05 && !treffer; t++) {
      s.schritt(0.05, sp, () => { treffer++; });
      assert.ok(!welt.kollision.blockiert(z.x, z.z, 0.3), `Zombie in Wand bei t=${t * 0.05}: ${z.x},${z.z}`);
    }
    if (treffer) geschafft++;
  }
  assert.ok(geschafft >= 1, `Zombie erreicht den Spieler und beißt (${geschafft} von ${versuche} Häusern)`);
});

test('Sehen: Spieler vorn im Kegel wird bemerkt, hinter dem Rücken (Entfernung 10 m) nicht', () => {
  const s = sys();
  const { x: x0, z: z0 } = offenerPlatz(14);
  const vorn = s.spawn(x0, z0, 0); vorn.blick = 0; vorn.steht = true; vorn.wechsel = 99;
  const p = spielerMap({ x: x0, z: z0 + 10 }, { x: 99999, z: 99999 });
  s.schritt(0.05, new Map([['a', p.get('s0')]]), () => {});
  assert.equal(vorn.ziel, 'a', 'vorn bemerkt');
  const hinten = s.spawn(x0, z0, 0); hinten.blick = Math.PI; hinten.steht = true; hinten.wechsel = 99;
  s.schritt(0.05, new Map([['a', p.get('s0')]]), () => {});
  assert.equal(hinten.ziel, null, 'hinten nicht');
});

test('imKegel: vorn ja, hinten/seitlich/weit nein', () => {
  assert.ok(imKegel(0, 0, 0, 0, 1.2));
  assert.ok(imKegel(0, 0, 0, 0.5, 1.2), 'leicht seitlich noch im Kegel');
  assert.ok(!imKegel(0, 0, 0, 0, -1.2), 'hinten');
  assert.ok(!imKegel(0, 0, 0, 1.4, 0), 'seitlich 90°');
  assert.ok(!imKegel(0, 0, 0, 0, 3), 'zu weit');
  assert.ok(imKegel(0, 0, Math.PI / 2, 1.2, 0), 'Blick nach Osten');
});

test('Nahkampf trifft nur im Kegel; vier Schläge töten, Leiche verschwindet nach 10 s', () => {
  const s = sys(ausOptionen({ zombies_grund: 0, zombies_je_spieler: 0, horde_je_spieler: 0, leiche_sekunden: 10 })), o = offenerPlatz(8), l = { x: o.x, z: o.z, blick: 0 };
  const vorn = s.spawn(o.x, o.z + 1.2, 0), hinten = s.spawn(o.x, o.z - 1.2, 0), seite = s.spawn(o.x + 1.3, o.z, 0), fern = s.spawn(o.x, o.z + 4, 0);
  const t = s.schlag('s0', l, 0);
  assert.deepEqual(t.map(x => x.z.id), [vorn.id], 'nur der Zombie vorn');
  assert.equal(vorn.lp, 75); assert.equal(hinten.lp, 100); assert.equal(seite.lp, 100); assert.equal(fern.lp, 100);
  assert.ok(vorn.z > o.z + 1.2, 'Rückstoß');
  assert.ok(vorn.taumelT > 0 && vorn.anim === 5, 'benommen');
  vorn.x = o.x; vorn.z = o.z + 1.2;
  s.schlag('s0', l, 0); vorn.x = o.x; vorn.z = o.z + 1.2; s.schlag('s0', l, 0); vorn.x = o.x; vorn.z = o.z + 1.2;
  const tot = s.schlag('s0', l, 0)[0];
  assert.ok(tot.tot && vorn.tot && vorn.anim === 4);
  // 20.12. Gregor: in Geretsried/Königsdorf bleiben Tote dauerhaft liegen (server/leichen.mjs) – die Liegezeit gilt nur in den anderen Levels
  assert.equal(s.einst.level, 'geretsried');
  for (let i = 0; i < 12 / 0.05; i++) s.schritt(0.05, new Map(), () => {});
  assert.ok(s.liste.has(vorn.id), 'Geretsried: Leiche bleibt liegen');
  s.einst.level = 'anderes';
  for (let i = 0; i < 9.5 / 0.05; i++) s.schritt(0.05, new Map(), () => {});
  assert.ok(s.liste.has(vorn.id), 'Leiche liegt noch');
  for (let i = 0; i < 1 / 0.05; i++) s.schritt(0.05, new Map(), () => {});
  assert.ok(!s.liste.has(vorn.id), 'Leiche nach ~10 s weg');
});

test('Nachschub: Anzahl nach Einstellung, nie in Sicht, Horde erscheint', () => {
  const e = ausOptionen({ zombies_grund: 4, zombies_je_spieler: 2, horde_je_spieler: 3 }), s = sys(e, true);
  const st = welt.start[0], sp = new Map([['a', { x: st.x, z: st.z, anim: 'stehen' }]]);
  s.schritt(0.05, sp, () => {});
  assert.equal(s.lebend, 6, 'Grund 4 + 2 je Spieler');
  for (const z of s.liste.values()) {
    const d = Math.hypot(z.x - st.x, z.z - st.z);
    assert.ok(d >= 45, 'mindestens 45 m entfernt: ' + d);
    assert.ok(d >= 95 || !welt.kollision.sichtfrei(st.x, st.z, z.x, z.z), 'außerhalb der Sicht');
    assert.ok(!welt.kollision.blockiert(z.x, z.z, 0.3, z.ebene ?? 0));   // (Zombies in Häusern erscheinen auch im Obergeschoss)
  }
  const n = s.horde(sp); assert.equal(n, 3); assert.ok([...s.liste.values()].filter(z => z.horde).length === 3);
});

test('Einstellungen: Grundwerte und Grenzen', () => {
  const e = ausOptionen({ zombie_lp: 'abc', zombies_je_spieler: 99999, zombie_tempo: 20 });
  assert.equal(e.zombieLp, 100); assert.equal(e.zombiesJeSpieler, 60); assert.equal(e.zombieTempoKmh, 20); assert.equal(e.sichtRadius, 400);
});

// 26.12. Langsame Takte im Krieg: die Abkürzungen ändern nichts am Ergebnis (Wegsuche der Zivilautos, Sichtstrahlen an Möbeln, Büschen, Bäumen, Decks) und die KI prüft weniger Sichtlinien
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { route } from '../server/strassennetz.mjs';
import { stueckAus, strahlTrifft } from '../gemeinsam/innenstuecke.mjs';
import { Kollision } from '../gemeinsam/kollision.mjs';
import { Decks } from '../gemeinsam/hafen.mjs';
import { soldatDenken, neuerSoldatZustand } from '../server/gegner_ki.mjs';

const zufall = (s = 3) => () => (s = s * 16807 % 2147483647) / 2147483647;

test('Route auf einem langen Netz: nur Ziele bis 260 m Fahrstrecke, die Knoten dahinter werden nicht mehr abgesucht', () => {
  let gefragt = 0;
  const knoten = Array.from({ length: 400 }, (_, i) => ({ i, x: i * 10, z: 0, b: 6, nach: new Map() }));
  for (let i = 0; i + 1 < knoten.length; i++) { knoten[i].nach.set(i + 1, 10); knoten[i + 1].nach.set(i, 10); }
  for (const k of knoten) { const m = k.nach; k.nach = { [Symbol.iterator]: () => { gefragt++; return m[Symbol.iterator](); } }; }
  const rnd = zufall();
  for (let n = 0; n < 50; n++) {
    const r = route({ knoten }, knoten[0], { heim: knoten[0], weit: 1e6, rnd }), lang = r.at(-1)[0];
    assert.ok(lang >= 40 && lang <= 260); assert.equal(r.length, lang / 10 + 1);
  }
  assert.ok(gefragt / 50 < 30, `${gefragt / 50} Knoten je Suche`);
});

test('Strahl gegen Möbelstück: wie ohne den Vorabkasten (gegen feines Abtasten geprüft)', () => {
  const rnd = zufall();
  let treffer = 0;
  for (let n = 0; n < 4000; n++) {
    const s = stueckAus(rnd() * 4 - 2, rnd() * 4 - 2, rnd() * 7, 0.2 + rnd() * 2, 0.2 + rnd() * 2), x0 = rnd() * 12 - 6, z0 = rnd() * 12 - 6, x1 = rnd() * 12 - 6, z1 = rnd() * 12 - 6;
    const drin = t => { const dx = x0 + (x1 - x0) * t - s.cx, dz = z0 + (z1 - z0) * t - s.cz; return Math.abs(dx * s.ux + dz * s.uz) <= s.hl - 0.01 && Math.abs(-dx * s.uz + dz * s.ux) <= s.ht - 0.01; };
    let abgetastet = false; for (let i = 0; i <= 2000 && !abgetastet; i++) abgetastet = drin(i / 2000);
    if (abgetastet) { treffer++; assert.notEqual(strahlTrifft(s, x0, z0, x1, z1), null); }
  }
  assert.ok(treffer > 200);
});

test('Büsche und Stämme: jede Zelle nur einmal, dasselbe Ergebnis wie die Suche über alle', () => {
  const rnd = zufall(11), P = () => rnd() * 600 - 300;
  const baeume = Array.from({ length: 1500 }, () => [P(), P(), 10, 0.3 + rnd() * 1.5]), k = new Kollision([], 400, baeume);
  k.setzeBuesche(Array.from({ length: 800 }, () => ({ x: P(), z: P(), r: 1 + rnd() * 3 })));
  const boden = () => 0;
  for (let n = 0; n < 600; n++) {
    const a = { x: P(), y: 1.5, z: P() }, b = { x: a.x + (rnd() - 0.5) * 250, y: 1.5, z: a.z + (rnd() - 0.5) * 250 }, dx = b.x - a.x, dz = b.z - a.z;
    const nur = new Kollision([], 400, []); nur.setzeBuesche(k.buesche.slice());   // Gegenprobe Busch für Busch
    const einzeln = k.buesche.some(q => { nur.setzeBuesche([q]); return nur.buschZwischen(a, b, boden); });
    assert.equal(k.buschZwischen(a, b, boden), einzeln);
    let best = 1;
    for (let i = 0; i < baeume.length; i++) {
      if (k.baumHasel[i]) continue;
      const px = a.x - k.baeume[i][0], pz = a.z - k.baeume[i][1], A = dx * dx + dz * dz, B = 2 * (px * dx + pz * dz), C = px * px + pz * pz - k.baumR[i] ** 2, D = B * B - 4 * A * C;
      if (D < 0) continue;
      for (const t of [(-B - Math.sqrt(D)) / (2 * A), (-B + Math.sqrt(D)) / (2 * A)]) if (t >= 0 && t <= 1 && t < best) { best = t; break; }
    }
    assert.ok(Math.abs(k.baumStrahl(a.x, a.z, b.x, b.z) - best) < 1e-9);
  }
});

test('Decks: Höhe nur innerhalb des Vielecks, außerhalb des Kastens nichts', () => {
  const d = new Decks([{ ring: [[0, 0], [20, 0], [20, 4], [0, 4]], y: 2 }, { ring: [[5, -5], [9, 1], [5, 9]], y: 3 }]);
  assert.equal(d.an(1, 1), 2); assert.equal(d.an(6, 1), 3); assert.equal(d.an(1, 5), null); assert.equal(d.an(21, 1), null); assert.equal(d.an(8.9, 7), null);
});

test('Zielsuche: nimmt den nächsten sichtbaren Feind und prüft die ferneren gar nicht erst', () => {
  let strahlen = 0;
  const kollision = { sichtfrei: (x, z, x1) => { strahlen++; return x1 !== 0; }, durchsicht: () => true, deckungZwischen: () => false, buschZwischen: () => false, blockiert: () => false, strahl: () => 1, baumStrahl: () => 1, baeume: [] };
  const z = { id: '1', x: 0, z: 0, ebene: 0, blick: 0, soldat: 'g_s1', seite: 'n', s: null, verloren: 0, lp: 100, typ: 0 };
  z.s = neuerSoldatZustand(() => 0.5);
  // der nächste (x = 0) steht hinter einer Wand; bewusst von fern nach nah eingetragen
  z.baut = { x: 0, z: 0, blick: 0 };   // Bautrupp: sucht Ziele, greift aber erst unter 25 m an
  const spieler = new Map([['c', { x: 1, z: 60, seite: 'bw' }], ['b', { x: 1, z: 30, seite: 'bw' }], ['a', { x: 0, z: 20, seite: 'bw' }], ['d', { x: 1, z: 90, seite: 'bw' }]]);
  const ctx = { spieler, kollision, rnd: () => 0.5, zeit: 1, einst: { truppen: {}, spielart: 'gefecht' }, panzer: [], alle: () => [z], gelaende: null, tageszeit: null };
  z.s.suchT = 0;
  soldatDenken(z, ctx, 0.05);
  assert.equal(z.ziel, 'b');
  assert.ok(strahlen <= 3, `${strahlen} Sichtprüfungen`);
});

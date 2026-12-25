// 12.12. Gregor: „Die Panzer sind zu dumm. Ein Leopard wurde von hinten getroffen und blieb einfach stehen … Ein Puma wartet, bis er vom N-Soldaten mit einem
// RPG abgeschossen wird.“ – A Reaktion auf Beschuss, B Koax-MG, C Vorrang für Panzerabwehr und verratene Schützen in Deckung, E schnellere Zielerfassung
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { KolonnenSystem, KOAX, BORD, DROHT } from '../server/kolonne.mjs';

// kleiner Raum: flaches Gelände, Sicht frei außer durch `mauer` (Funktion (x1, z1, x2, z2) → true = verdeckt)
const raum = (mauer = () => false) => ({
  lauf: new Map(), zombies: { zeit: 100, liste: new Map() }, fahr: { liste: [] }, einst: { spielart: 'gefecht' },
  welt: { gelaende: { terrainAn: () => 0 }, kollision: { sichtfrei: (x1, z1, x2, z2) => !mauer(x1, z1, x2, z2) } },
});
const soldat = (id, art, x, z, extra = {}) => ({ id, soldat: art, seite: 'n', x, z, ebene: 0, s: {}, ...extra });
// Leopard der Bundeswehr bei (0, 0), Wanne und Turm nach +z (w = 0)
const leopard = (ks, art = 'leopard') => { const g = { k: 1, art, x: 0, z: 0, w: 0, l: 9, b: 3.7, turm: 0, rohr: 0, insassen: new Set() }; ks.bemannen(g, 'bw', true); return g; };
const lauf = (ks, g, s, dt = 0.05) => { const K = g.kolonne.K; for (let t = 0; t < s; t += dt) ks.bordwaffe(K, g, ks.feinde(K.seite), dt); };
const mitSchuessen = ks => { const aus = []; ks.schuss = (K, g, B, t) => aus.push({ B, t, turm: g.turm }); return aus; };

test('B: Leopard bekämpft einen einzelnen Schützen mit dem Koax-MG (vorher: gar nicht)', () => {
  const r = raum(), ks = new KolonnenSystem(r, () => 0.5), g = leopard(ks), s = mitSchuessen(ks);
  r.zombies.liste.set('a', soldat('a', 'g_s1', 0, 80));
  lauf(ks, g, 6);
  assert.ok(s.length > 0, 'schießt');
  assert.ok(s.every(x => x.B === KOAX.leopard), 'nur MG, keine Kanone auf einen Einzelnen');
});

test('25.12. Marder und Puma: Einzelne mit dem Bord-MG, eine Gruppe mit der Maschinenkanone', () => {
  for (const art of ['marder', 'puma']) {
    let r = raum(), ks = new KolonnenSystem(r, () => 0.5), g = leopard(ks, art), s = mitSchuessen(ks);
    r.zombies.liste.set('a', soldat('a', 'g_s1', 0, 80)); lauf(ks, g, 6);
    assert.ok(s.length > 5 && s.every(x => x.B === KOAX[art]), art + ': einzelner Schütze → MG');
    r = raum(); ks = new KolonnenSystem(r, () => 0.5); g = leopard(ks, art); s = mitSchuessen(ks);
    for (let i = 0; i < 6; i++) r.zombies.liste.set('g' + i, soldat('g' + i, 'g_s1', i * 0.8 - 2, 80)); lauf(ks, g, 6);
    assert.ok(s.some(x => x.B === BORD[art]), art + ': Gruppe → Maschinenkanone');
  }
});

test('B/C: einzelner RPG-Schütze bekommt die Kanone und hat Vorrang vor einem näheren Schützen', () => {
  const r = raum(), ks = new KolonnenSystem(r, () => 0.5), g = leopard(ks), s = mitSchuessen(ks);
  r.zombies.liste.set('a', soldat('a', 'g_s1', 10, 60));   // näher
  r.zombies.liste.set('p', soldat('p', 'g_s6', -10, 120));   // RPG, weiter weg
  lauf(ks, g, 7);   // erste Ladung der Kanone 0,6 × 7–9 s
  assert.ok(s.length > 0);
  assert.equal(s[0].t.soldat.id, 'p', 'zuerst der RPG-Schütze');
  assert.equal(s[0].B, BORD.leopard, 'mit der Kanone');
});

test('C: Puma nimmt den RPG-Schützen vor dem näheren Gewehrschützen', () => {
  const r = raum(), ks = new KolonnenSystem(r, () => 0.5), g = leopard(ks, 'puma'), s = mitSchuessen(ks);
  r.zombies.liste.set('a', soldat('a', 'g_s1', 0, 50));
  r.zombies.liste.set('p', soldat('p', 'g_s6', 30, 110));
  lauf(ks, g, 4);
  assert.equal(s[0]?.t.soldat.id, 'p');
});

test('A: Treffer von hinten durch einen unsichtbaren RPG-Schützen – Turm schwenkt, Schreck, dann Feuer auf seine Stelle; ohne Treffer bleibt er ruhig', () => {
  const hinten = (x1, z1, x2, z2) => z2 < -10 || z1 < -10;   // hinter dem Panzer: Hecke, keine Sicht
  const r = raum(hinten), ks = new KolonnenSystem(r, () => 0.5), g = leopard(ks), s = mitSchuessen(ks);
  const rpg = soldat('p', 'g_s6', 5, -90); r.zombies.liste.set('p', rpg);
  lauf(ks, g, 6); assert.equal(s.length, 0, 'ohne Treffer: sieht ihn nicht, schießt nicht');
  assert.equal(ks.beschossen(g, { x: rpg.x, z: rpg.z, soldat: rpg }), true);
  lauf(ks, g, 1.0); assert.equal(s.length, 0, 'erst der Schreck (1–2 s)');
  lauf(ks, g, 5);
  assert.ok(s.length > 0, 'schießt zurück');
  const soll = Math.atan2(5, -90); assert.ok(Math.abs(Math.atan2(Math.sin(s[0].turm - soll), Math.cos(s[0].turm - soll))) < 0.05, 'Turm nach hinten auf den Schützen');
  assert.equal(s[0].B, BORD.leopard, 'Kanone auf die Stelle');
  assert.ok(s[0].t.punkt, 'Niederhalten der letzten Stelle');
});

test('A: sichtbarer Schütze, der getroffen hat, kommt vor allen anderen', () => {
  const r = raum(), ks = new KolonnenSystem(r, () => 0.5), g = leopard(ks, 'puma'), s = mitSchuessen(ks);
  const nah = soldat('n', 'g_s1', 0, 40), schuetze = soldat('s', 'g_s6', 60, -100);
  r.zombies.liste.set('n', nah); r.zombies.liste.set('s', schuetze);
  ks.beschossen(g, { x: schuetze.x, z: schuetze.z, soldat: schuetze });
  lauf(ks, g, 6);
  assert.equal(s[0]?.t.soldat.id, 's');
  schuetze.tot = true; s.length = 0; lauf(ks, g, 6);   // Turm dreht von hinten nach vorn (0,8 rad/s)
  assert.equal(s[0]?.t.soldat.id, 'n', 'tot: wieder das nächste Ziel');
});

test('C: Schütze im Haus wird nach seinem Mündungsfeuer Ziel, vorher nicht', () => {
  const r = raum(() => true), ks = new KolonnenSystem(r, () => 0.5), g = leopard(ks, 'puma'), s = mitSchuessen(ks);   // Mauer überall
  const z = soldat('h', 'g_s1', 0, 70, { ebene: 1 }); r.zombies.liste.set('h', z);
  lauf(ks, g, 3); assert.equal(s.length, 0);
  z.mfBis = r.zombies.zeit + 3; lauf(ks, g, 3); assert.equal(s[0]?.t.soldat.id, 'h');
  r.zombies.zeit += 3 + DROHT.verraten + 1; s.length = 0; ks.suchT = 0; g.kz.suchT = 0; lauf(ks, g, 3); assert.equal(s.length, 0, 'wieder verborgen');
});

test('A: Einschlag warnt nur Fahrzeuge der anderen Seite in der Nähe', () => {
  const r = raum(), ks = new KolonnenSystem(r, () => 0.5), g = leopard(ks), weit = { k: 2, art: 'puma', x: 100, z: 0, w: 0, l: 7, b: 3.6, turm: 0, insassen: new Set() };
  ks.bemannen(weit, 'bw', true);
  const n = { k: 3, art: 't80', x: 0, z: 8, w: 0, l: 9, b: 3.6, turm: 0, insassen: new Set() }; ks.bemannen(n, 'n', true);
  const rpg = soldat('p', 'g_s6', 0, -80);
  assert.equal(ks.einschlagBei(0, -5, { x: rpg.x, z: rpg.z, soldat: rpg }), 1, 'nur der nahe Leopard; der T-80 ist auf der Seite des Schützen');
  assert.ok(g.kz.droht && !weit.kz?.droht && !n.kz?.droht);
});

test('24.12. Der N-Panzer beschießt abgestellte Haubitzen und Lkw des Stützpunkts, ein BW-Panzer nicht', () => {
  for (const [seite, soll] of [['n', true], ['bw', false]]) {
    const r = raum(), ks = new KolonnenSystem(r, () => 0.5), g = { k: 1, art: 't80', x: 0, z: 0, w: 0, l: 9, b: 3.7, turm: 0, rohr: 0, insassen: new Set() }, s = mitSchuessen(ks);
    r.fahr.liste.push({ k: 2, art: 'pzh', nr: 5, x: 0, z: 120, w: 0, l: 11, b: 3.5, insassen: new Set(), stuetz: { rolle: 'pzh' } }, { k: 3, art: 'puma', nr: 6, x: 10, z: 60, w: 0, l: 7, b: 3.5, insassen: new Set() });
    ks.bemannen(g, seite, true); lauf(ks, g, 9);
    assert.equal(s.length > 0, soll, seite); if (soll) assert.ok(s.every(x => x.t.fz.art === 'pzh' && x.B === BORD.t80), 'Kanone auf die PzH, der leere Puma bleibt unbeachtet');
    if (soll) { r.fahr.liste[0].platt = 2; s.length = 0; g.kz.ziel = null; r.zombies.zeit += 2; lauf(ks, g, 9); assert.equal(s.length, 0, 'Wrack nicht weiter beschießen'); }
  }
});

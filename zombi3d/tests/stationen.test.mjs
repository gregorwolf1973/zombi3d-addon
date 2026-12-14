// Paket 1+2: Sprengplatz und Handgranatenwurf bei Brandl (gemeinsam/stationen.mjs, server/stationen.mjs)
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { spAufstellung, hinterWand, imGefahrenbereich, SP, SP_RINGE } from '../gemeinsam/stationen.mjs';
import { StationSystem, ST } from '../server/stationen.mjs';
import { DummySystem } from '../server/dummies.mjs';
import { GRANATE } from '../gemeinsam/granaten.mjs';

const M = { x: 0, z: 0 }, UX = 0, UZ = 1;   // Bahn nach +z, links = −x? (q = dx·uz − dz·ux = dx)
const sp = spAufstellung(M, UX, UZ);

test('Aufstellung: Wand quer, Ziele dahinter, Tafel vor der Wand, Ringe, Absperrung', () => {
  assert.ok(sp.ok);
  assert.deepEqual(sp.ziele.map(z => Math.round(sp.wand.z - z.z)), [15, 25, 35]);
  assert.ok(hinterWand(sp, sp.plaetze[1].x, sp.plaetze[1].z), 'Wurfplatz gilt als gedeckt');
  assert.ok(!hinterWand(sp, sp.ziele[0].x, sp.ziele[0].z) && !hinterWand(sp, sp.wand.x + 10, sp.wand.z + 1), 'vor der Wand bzw. seitlich vorbei nicht');
  assert.ok(!imGefahrenbereich(sp, sp.tafel.x, sp.tafel.z) && !imGefahrenbereich(sp, sp.plaetze[0].x, sp.plaetze[0].z));
  for (const d of sp.dinge) assert.ok(imGefahrenbereich(sp, d.x, d.z), 'Dinge innerhalb der Absperrung');
  assert.equal(SP_RINGE[0], GRANATE.radius); assert.ok(SP_RINGE[1] > SP_RINGE[0]);
  const J = JSON.parse(fs.readFileSync(new URL('../client/schiesslehrer/stationen.json', import.meta.url)));
  for (const id of ['sprengplatz', 'handgranate']) { assert.ok(J[id].fragen.length >= ST.fragen); for (const f of J[id].fragen) assert.ok(f.richtig >= 0 && f.richtig < f.antworten.length); }
});

function raumBauen() {
  const gesendet = [], handler = {}, lauf = new Map([['a', { x: sp.tafel.x, z: sp.tafel.z, anim: 'stehen', inv: { n: 0, zaehle() { return this.n; }, hinzu(id, n) { this.n += n; } }, w: {} }]]);
  const raum = {
    lauf, state: { spieler: new Map([['a', { name: 'Tester' }]]) },
    welt: { standSp: sp, standDummies: [], gelaende: { terrainAn: () => 0 }, kollision: { sichtfrei: () => true } },
    onMessage: (art, f) => { handler[art] = m => f({ sessionId: 'a' }, m); },
    clientSenden: (id, art, d) => gesendet.push([art, d]), broadcast: () => {},
    granaten: { geworfen: [], werfen(id, a) { const g = { art: 'granate', x: 0, z: 0, von: id }; this.geworfen.push(g); return g; }, explodieren() {}, wurfVon() { this.brandl = true; return true; } },
    einschlaege: { aus: [], ausloesen(...a) { this.aus.push(a); }, sprengen() {} },
  };
  raum.dummies = new DummySystem(raum);
  const eingetragen = [];
  const S = new StationSystem(raum, { lektionen: () => [], lektionEintragen: (n, id) => eingetragen.push(id) }, () => 0.3);
  return { raum, S, handler, gesendet, eingetragen, l: lauf.get('a'), letzte: art => gesendet.filter(([a]) => a === art).at(-1)?.[1], rufe: () => gesendet.filter(([a]) => a === 'stRuf').map(([, d]) => d) };
}

test('Sprengplatz: Dinge aufgestellt, Vorführung wartet bei Leuten im Gefahrenbereich, dann Fragen', () => {
  const { raum, S, handler, l, letzte, rufe, eingetragen } = raumBauen();
  assert.equal(raum.dummies.liste.length, sp.dinge.length);
  handler.stStart('sprengplatz'); assert.equal(letzte('st').phase, 'erklaerung');
  handler.stLos(); assert.equal(letzte('st').phase, 'vorfuehrung');
  // ein Spieler steht in der Mitte: es knallt nicht
  const l2 = { x: sp.mitte.x, z: sp.mitte.z }; raum.lauf.set('b', l2);
  for (let i = 0; i < 100; i++) S.schritt(0.1);
  assert.ok(!raum.granaten.brandl && rufe().includes('warnung_gefahrenbereich'));
  raum.lauf.delete('b');
  for (let i = 0; i < 100; i++) S.schritt(0.1);
  assert.ok(raum.granaten.brandl, 'Brandl wirft'); assert.ok(rufe().includes('zaehlen'));
  for (let i = 0; i < 340; i++) S.schritt(0.1);
  assert.equal(raum.einschlaege.aus.length, 1, 'Artilleriegranate eingeschlagen'); assert.equal(raum.einschlaege.aus[0][3], 3, '13.12. volle Stärke');
  assert.equal(letzte('st').phase, 'ansehen');
  // hingehen, zurück zur Tafel → Fragen
  Object.assign(l, { x: sp.mitte.x + 3, z: sp.mitte.z }); for (let i = 0; i < 30; i++) S.schritt(0.1);
  Object.assign(l, { x: sp.tafel.x, z: sp.tafel.z }); for (let i = 0; i < 200; i++) S.schritt(0.1);
  const a = letzte('st'); assert.equal(a.phase, 'fragen'); assert.equal(a.fragen.length, ST.fragen);
  const J = JSON.parse(fs.readFileSync(new URL('../client/schiesslehrer/stationen.json', import.meta.url)));
  for (const k of a.fragen) handler.stAntwort(J.sprengplatz.fragen[k].richtig);
  assert.equal(letzte('st').phase, 'ende'); assert.equal(letzte('st').fragenOk, true); assert.deepEqual(eingetragen, ['sprengplatz']);
});

test('Handgranate: erst entsichern, Treffer nur mit Deckung, drei Kreise, dann Fragen', () => {
  const { raum, S, handler, l, letzte, rufe } = raumBauen();
  handler.stStart('handgranate'); handler.stLos();
  assert.equal(letzte('st').phase, 'uebung'); assert.ok(l.inv.n >= 1, 'bekommt Granaten');
  assert.equal(raum.granaten.werfen('a', [0, 0, 0, -1]), null, 'gesichert: kein Wurf'); assert.equal(rufe().at(-1), 'hinweis_entsichern');
  const wirf = (ziel, wo) => { handler.stEntsichern(); const g = raum.granaten.werfen('a', [0, 0, 0, -1]); assert.ok(g?.station === 'a'); Object.assign(g, ziel); Object.assign(l, wo); raum.granaten.explodieren(g); return rufe().at(-1); };
  const hinten = { x: sp.plaetze[1].x, z: sp.plaetze[1].z, anim: 'stehen' }, vorn = { x: sp.ziele[0].x, z: sp.ziele[0].z + 8, anim: 'stehen' };
  assert.equal(wirf({ x: sp.ziele[0].x, z: sp.ziele[0].z }, vorn), 'ohne_deckung');
  assert.equal(wirf({ x: sp.ziele[0].x, z: sp.ziele[0].z + 6 }, hinten), 'zu_kurz');
  assert.equal(wirf({ x: sp.ziele[0].x, z: sp.ziele[0].z - 6 }, hinten), 'zu_weit');
  assert.equal(wirf({ x: sp.ziele[0].x + 6, z: sp.ziele[0].z }, hinten), 'daneben');
  for (const z of sp.ziele) assert.equal(wirf({ x: z.x + 0.5, z: z.z }, hinten), 'gut');
  assert.equal(letzte('st').phase, 'fragen');
});

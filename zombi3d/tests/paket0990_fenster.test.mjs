// 0.99.0 Blick durch die Fenster: Umschalten Schein-Zimmer ↔ durchsichtiges Glas, Grafikstufen, Shader-Bausteine (client/fensterzimmer.mjs)
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { durchsichtigeHaeuser, durchReichweite, durchSchreiben, mengeGleich, hausAbstand, ZU, raeumeVon, fensterOhneRaum, ZIMMER_GLSL, SCHEIBE_B, SCHEIBE_H, FENSTER_B, FENSTER_H, DURCH_VOLL, DURCH_TABLET, DURCH_HYSTERESE } from '../client/fensterzimmer.mjs';
import { AUTO_STUFEN, festStufe } from '../client/qualitaetsregler.mjs';
import { QUALITAET } from '../client/einstellungen.mjs';

const H = [{ nr: 1, bbox: [0, 0, 10, 10] }, { nr: 2, bbox: [100, 0, 110, 10] }, { nr: 3, bbox: [40, 0, 50, 10] }];

test('Abstand zum Hausumriss', () => {
  assert.equal(hausAbstand([0, 0, 10, 10], 5, 5), 0);
  assert.equal(hausAbstand([0, 0, 10, 10], 13, 14), 5);
});
test('Reichweite je Stufe: voll 30 m, Tablet 20 m, aus 0', () => {
  assert.equal(durchReichweite(2), DURCH_VOLL); assert.equal(durchReichweite(1), DURCH_TABLET); assert.equal(durchReichweite(0), 0);
  assert.ok(DURCH_TABLET <= 20 && DURCH_VOLL <= 30);
});
test('nur Häuser in Reichweite sind durchsichtig', () => {
  assert.deepEqual([...durchsichtigeHaeuser(H, 25, 5, 2)].sort(), [1, 3]);       // je 15 m
  assert.deepEqual([...durchsichtigeHaeuser(H, 70, 5, 2)].sort(), [2, 3]);          // Haus 3: 20 m, Haus 2: 30 m genau am Rand → ja
  assert.deepEqual([...durchsichtigeHaeuser(H, 75, 50, 2)].sort(), []);
  assert.deepEqual([...durchsichtigeHaeuser(H, 36, 5, 1)].sort(), [3]);          // Tablet: Haus 1 ist 26 m weg
});
test('Tablet-Reichweite 20 m: 25 m entfernt nicht mehr', () => {
  assert.equal(durchsichtigeHaeuser(H, 35, 5, 1).has(1), false); assert.equal(durchsichtigeHaeuser(H, 35, 5, 2).has(1), true);   // Haus 1: 25 m
});
test('Hysterese: knapp außerhalb bleibt ein durchsichtiges Haus durchsichtig, weit außerhalb nicht', () => {
  const an = durchsichtigeHaeuser(H, 39, 5, 2);                                  // Haus 1: 29 m
  assert.ok(an.has(1));
  assert.ok(durchsichtigeHaeuser(H, 10 + 30 + DURCH_HYSTERESE - 1, 5, 2, an).has(1));
  assert.ok(!durchsichtigeHaeuser(H, 10 + 30 + DURCH_HYSTERESE + 1, 5, 2, an).has(1));
  assert.ok(!durchsichtigeHaeuser(H, 10 + 30 + 1, 5, 2, new Set()).has(1));      // ohne Vorgeschichte: sofort zu
});
test('Stufe 0: nie durchsichtig', () => { assert.equal(durchsichtigeHaeuser(H, 5, 5, 0).size, 0); });
test('Instanz-Attribut: nur Fenster der durchsichtigen Häuser auf 1, zählt Änderungen', () => {
  const durch = new Float32Array(6), von = new Map([[1, [0, 1]], [2, [2, 3]], [3, [4, 5]]]);
  assert.equal(durchSchreiben(durch, von, new Set([1, 3])), 4); assert.deepEqual([...durch], [1, 1, 0, 0, 1, 1]);
  assert.equal(durchSchreiben(durch, von, new Set([1, 3])), 0);
  assert.equal(durchSchreiben(durch, von, new Set()), 4); assert.deepEqual([...durch], [0, 0, 0, 0, 0, 0]);
});
test('Mengenvergleich', () => { assert.ok(mengeGleich(new Set([1, 2]), new Set([2, 1]))); assert.ok(!mengeGleich(new Set([1]), new Set([1, 2]))); });
test('Grafikstufen tragen `fenster`: oben voll, Tablet/niedrig nur Raumkasten', () => {
  assert.equal(AUTO_STUFEN[0].fenster, 2); assert.equal(AUTO_STUFEN[1].fenster, 2);
  assert.equal(AUTO_STUFEN.at(-1).fenster, 1); assert.equal(AUTO_STUFEN.at(-2).fenster, 1);
  for (const s of AUTO_STUFEN) assert.ok([1, 2].includes(s.fenster));
  assert.equal(festStufe(QUALITAET.niedrig).fenster, 1); assert.equal(festStufe(QUALITAET.hoch).fenster, 2);
});
test('Scheibenmaße im Shader passen zu haeuser.mjs', () => {
  assert.equal(FENSTER_B, 1.1); assert.equal(FENSTER_H, 1.35); assert.ok(Math.abs(SCHEIBE_B - 1.0) < 1e-9 && Math.abs(SCHEIBE_H - 1.25) < 1e-9);
});
test('Shader-Bausteine vorhanden (Raumkasten, Vorhang, Staub, Fresnel im Material)', async () => {
  for (const n of ['fzZimmer', 'fzVorhang', 'fzStaub', 'fzLinie']) assert.match(ZIMMER_GLSL, new RegExp(n));
  const t = await import('node:fs').then(f => f.readFileSync(new URL('../client/nachtlicht.mjs', import.meta.url), 'utf8'));
  assert.match(t, /aDurch/); assert.match(t, /pow\(1\.0 - nv, 5\.0\)/); assert.match(t, /nlFlackern/); assert.match(t, /vKap > 0\.5/);
});

// 18.12. Fenster ohne Raum dahinter (Rollladen/Vorhang statt Schein-Zimmer)
test('fensterOhneRaum: Hüllen, Dachgeschoss und Obergeschoss ohne Treppe sind zu, Hallen und Ausnahmen bleiben', () => {
  const raeume = raeumeVon([[1, 0, 0, 0, 0, 'bewohnt', null, 10, 2], [2, 0, 0, 0, 0, 'bewohnt', null, 0, 1], [3, 0, 0, 0, 0, null, 'halle', 0, 1]]);
  const fenster = [{ y: 10.9 }, { y: 14 }, { y: 16 }, { y: 0.9 }, { y: 3.5 }, { y: 6 }, { y: 1 }, { y: 1 }, { y: 1 }];
  const hausVon = [1, 1, 1, 2, 2, 3, 4, 5, -1];
  const zu = fensterOhneRaum(fenster, hausVon, raeume, new Set([5]));
  assert.deepEqual([...zu].sort((a, b) => a - b), [2, 4, 6]);   // DG von 1, OG von 2 (keine Treppe), Hülle 4; Halle 3, Ausnahme 5, unbekannt −1 bleiben
  assert.equal(ZU, 2);
  const t = ZIMMER_GLSL; assert.match(t, /void fzZu\(/);
});

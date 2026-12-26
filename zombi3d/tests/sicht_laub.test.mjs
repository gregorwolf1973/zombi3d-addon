// 26.12.2026 Sichtschutz für die KI (Gregor: „Bietet alles, wo ich nicht hindurchsehen kann, auch Sichtschutz vor dem Feind?“): Baumkronen, Haselsträucher, niedrige Hecken und Mauern
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { Kollision } from '../gemeinsam/kollision.mjs';
import { zellSchluessel } from '../gemeinsam/raster.mjs';
import { Zaeune, ZA_ZAUN, ZA_MAUER } from '../gemeinsam/zaeune.mjs';
import { baumArt, nadelSetzen, KRONE } from '../gemeinsam/baeume.mjs';
import { siehtZiel } from '../server/gegner_ki.mjs';

const boden = () => 0, p = (x, y, z) => ({ x, y, z });
// erster Platz mit Laub- bzw. Nadelbaum
const ort = nadel => { nadelSetzen(0.5); for (let x = 20; x < 200; x += 0.37) if ((baumArt(x, 0) >= 5) === nadel) return x; };

test('Krone: verdeckt nur, wenn Kopf und Rumpf dahinter liegen; Kugeln fliegen durch; Winter, gefällt und entlaubt ohne Sichtschutz', () => {
  const x = ort(false), h = 6, k = new Kollision([], 500, [[x, 0, h, 0.2]]); k.belaubt = true;
  const [u] = KRONE[baumArt(x, 0)], hoch = u * h + 1.2, a = p(x - 20, hoch, 0.8), b = p(x + 20, hoch, 0.8);   // 0,8 m neben dem Stamm, mitten durchs Laub
  assert.ok(k.kroneZwischen(a, b, boden) && k.buschZwischen(a, b, boden) && !k.durchsicht(a, b, boden));
  assert.ok(k.sichtfrei(a.x, a.z, b.x, b.z, 0) && !k.deckungZwischen(a, b, boden), 'keine Deckung: Schüsse gehen durch');
  const halb = u * h + 0.3; assert.ok(!k.kroneZwischen(p(x - 20, halb, 0.8), p(x + 20, halb, 0.8), boden), 'nur der Kopf im Laub: gesehen');
  assert.ok(!k.kroneZwischen(p(x - 20, 1.55, 0.8), p(x + 20, 1.55, 0.8), boden), 'unter der Krone hindurch');
  assert.ok(!k.kroneZwischen(p(x - 20, hoch, 4), p(x + 20, hoch, 4), boden), 'daneben');
  k.belaubt = false; assert.ok(!k.kroneZwischen(a, b, boden), 'kahl im Winter');
  k.belaubt = true; k.baumKahl[0] = 1; assert.ok(!k.kroneZwischen(a, b, boden), 'entlaubt');
  k.baumKahl[0] = 0; k.baumFaellen(0); assert.ok(!k.kroneZwischen(a, b, boden), 'gefällt');
});

test('Nadelbaum verdeckt auch im Winter', () => {
  const x = ort(true), h = 8, k = new Kollision([], 500, [[x, 0, h, 0.2]]), [u] = KRONE[baumArt(x, 0)];
  assert.ok(k.kroneZwischen(p(x - 20, u * h + 1.2, 0.6), p(x + 20, u * h + 1.2, 0.6), boden));
});

test('niedrige Mauer: liegend dahinter unsichtbar, stehend zu sehen; Lattenzaun bleibt durchsichtig', () => {
  for (const [art, verdeckt] of [[ZA_MAUER, true], [ZA_ZAUN, false]]) {
    const k = new Kollision([], 500); k.setzeZaeune(new Zaeune({ l: [[art, 1.2, 10, -3, 10, 3]] }));
    const von = p(0, 1.55, 0);
    assert.equal(k.buschZwischen(von, p(11, 0.35, 0), boden), verdeckt, `Art ${art} liegend`);
    assert.ok(!k.buschZwischen(von, p(11, 1.55, 0), boden), `Art ${art} stehend`);
    assert.ok(k.sichtfrei(0, 0, 11, 0, 0), 'im Grundriss weiter frei (Schüsse, Wege)');
    const ctx = { kollision: k, einst: {}, zeit: 1 };
    assert.equal(siehtZiel({ x: 0, z: 0, ebene: 0 }, { x: 11, z: 0, hingelegt: true }, { ...ctx, gelaende: { hoeheAn: () => 0, terrainAn: () => 0 } }), !verdeckt);
  }
});

test('N-Soldat sieht nicht durch einen Haselstrauch bzw. eine Krone, die Kopf und Rumpf verdeckt', () => {
  const k = new Kollision([], 500, []); k.belaubt = true;
  k.baeume = [[10, 0, 3.5, 0.7]]; k.baumWeg = new Uint8Array(1); k.baumKahl = new Uint8Array(1);
  k.kronen = { d: Float64Array.from([10, 0, 0.9, -1, 3.15]), art: Uint8Array.of(8), gitter: new Map() };
  for (let i = -1; i <= 2; i++) for (let j = -1; j <= 0; j++) k.kronen.gitter.set(zellSchluessel(i, j), [0]);
  const ctx = { kollision: k, einst: {}, zeit: 1, gelaende: { hoeheAn: () => 0, terrainAn: () => 0 } };
  const sieht = () => siehtZiel({ x: 0, z: 0, ebene: 0 }, { x: 20, z: 0 }, ctx);
  assert.equal(sieht(), false); k.baumKahl[0] = 1; assert.equal(sieht(), true, 'kahl geschossen');
});

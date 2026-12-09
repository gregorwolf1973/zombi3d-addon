// 9.12. Gregor: „Warum gibt es Fenster, die nicht kaputt gehen und ich nicht durchklettern kann?“ – der Client kannte nur die Kletterfenster der Häuser,
// deren Innenpläne beim Start schon da waren; nachgeladene Häuser (client/innenkacheln.mjs → Innen.ergaenze) kamen nicht dazu
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { Innen } from '../gemeinsam/innenwelt.mjs';
import { kletterFenster, naechstesFenster } from '../gemeinsam/kletterfenster.mjs';
import { FensterKletternKlient } from '../client/fensterklettern.mjs';
import { welt } from './hilfe.mjs';

test('nachgeladene Häuser bekommen Kletterfenster, Klettern wird dort angeboten', () => {
  const alle = kletterFenster(welt.innen), [k, liste] = [...alle][0], plan = welt.innen.haeuser[k].plan, f0 = liste[0];
  const I = new Innen({ version: welt.innen.version, haeuser: [] });
  const glas = { x: f0.x, y: f0.yf + (f0.y0 + f0.y1) / 2, z: f0.z }, scheiben = { kaputt: new Set([0]), runde: 0, haus: { fenster: [glas], kaputt: [0] }, *naehe() { yield 0; } };
  const K = new FensterKletternKlient({ innen: I, scheiben });
  assert.equal(K.alle.length, 0, 'beim Start: Haus noch nicht geladen');
  I.ergaenze({ haeuser: [plan] });
  assert.ok(K.alle.length >= 1, 'nach dem Nachladen da');
  const f = K.alle.find(q => q.id === f0.id); assert.ok(f, 'dasselbe Fenster');
  const vor = { x: f.x - f.nx * 0.8, z: f.z - f.nz * 0.8, ebene: 0 };
  assert.ok(naechstesFenster(I, K.liste, vor.x, vor.z, 0), 'in Reichweite gefunden');
  assert.match(K.angebot(vor)?.hinweis ?? '', /einsteigen/);
});

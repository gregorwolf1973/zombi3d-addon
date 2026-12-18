// 18.12.2026 Gefecht: in Häusern zivile Funde (Essen, Wasser, Taschenlampe …), nichts rein Militärisches; Zombie-Spielart unverändert (server/fundtabellen.mjs)
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { fuellen, mulberry32, GEFECHT_MILITAER, GEFECHT_HAUS } from '../server/fundtabellen.mjs';

const V = { moebel: 0.3, wasser: 1, konserve: 1, riegel: 1, bretter: 0 };
const zaehle = (art, gefecht, N = 3000) => { const c = {}; let leer = 0; for (let i = 0; i < N; i++) { const inh = fuellen(art, mulberry32(i * 7919 + 17), 1, 1, V, null, gefecht); if (!inh.length) leer++; for (const f of inh) c[f.id] = (c[f.id] ?? 0) + 1; } return { c, leer: leer / N }; };

test('Gefecht: Häuser ohne Militärisches, mehr Vorräte und zivile Dinge', () => {
  for (const art of GEFECHT_HAUS) { const { c } = zaehle(art, true, 1500); for (const id of GEFECHT_MILITAER) assert.ok(!c[id], `${art}: ${id} im Gefecht`); }
  const alt = zaehle('kuehlschrank', false), neu = zaehle('kuehlschrank', true);
  assert.ok((neu.c.wasser ?? 0) + (neu.c.konserve ?? 0) > 1.6 * ((alt.c.wasser ?? 0) + (alt.c.konserve ?? 0)), 'Kühlschrank: viel öfter Essen/Wasser');
  assert.ok(neu.leer < alt.leer, 'Möbel seltener leer');
  const s = zaehle('schrank', true); assert.ok(s.c.taschenlampe > 0 && s.c.rucksack > 0 && s.c.fernglas > 0, 'Schrank: Taschenlampe, Rucksack, Fernglas');
});
test('Zombie-Spielart und Militärbehälter unverändert', () => {
  assert.deepEqual(zaehle('haus', false, 500), zaehle('haus', false, 500));
  for (const art of ['kiste', 'waffenschrank', 'munkiste', 'auto']) assert.deepEqual(zaehle(art, true, 800), zaehle(art, false, 800), art);
  assert.ok(zaehle('spind', false).c.gewehr > 0, 'Zombies: Gewehr im Spind wie bisher');
});

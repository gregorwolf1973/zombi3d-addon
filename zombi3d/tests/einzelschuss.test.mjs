// 18.12. Einzelschüsse je Waffe (Sonniss-Aufnahmen, geschnitten): Katalog und Vorgaben passen zusammen, alte gespeicherte „Schuss Gewehr“ werden umgestellt,
// selbst gewählte Töne bleiben, Ego/Nachhall stehen nicht in der Waffenauswahl, Nachhall-Ids zählen als Waffentöne.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { WAFFEN } from '../gemeinsam/waffen.mjs';
import { TON_IDS, TON_VORGABE, fassungenVon, toeneZuordnen } from '../gemeinsam/toene.mjs';
import { waffenUmstellen, WAFFEN_STAND, SCHUSS_TON_IDS } from '../gemeinsam/waffenwerte.mjs';
import { EINZELSCHUSS_IDS, EINZELSCHUSS_ALLE, WAFFEN_TOENE, KNALL_TOENE, NACHHALL_NACH, HALL_EINSATZ } from '../client/tonlogik.mjs';

test('jede Einzelschuss-Id steht im Katalog und hat eine Vorgabe', () => {
  // 23.12. ein Eintrag je Waffe: eigener Schuss und Nachhall gehören zur Fassung und kommen beim Zuordnen als …Ego/…Hall dazu
  const alle = EINZELSCHUSS_IDS.flatMap(id => fassungenVon(id).flatMap(f => [...f.dateien, ...(f.ego ?? []), ...(f.hall ?? [])])), z = toeneZuordnen({}, alle);
  for (const id of EINZELSCHUSS_IDS) {
    assert.ok(TON_IDS.includes(id), id); assert.ok(TON_VORGABE[id].dateien.length > 0, id); assert.ok(!TON_IDS.includes(id + 'Ego') && !TON_IDS.includes(id + 'Hall'), id);
    for (const f of fassungenVon(id)) assert.ok(f.hall?.length > 0, `${id} ${f.id}: Nachhall`);
    assert.ok(z[id + 'Hall'].dateien.length > 0 && z[id + 'Hall'].laut < z[id].laut, id + 'Hall');
  }
  assert.ok(z.schussG22Ego.dateien.length > 0); for (const k of Object.keys(z).filter(k => /Ego$|Hall$/.test(k))) assert.ok(EINZELSCHUSS_ALLE.includes(k), k);
  for (const d of alle) assert.match(d, /^sz_[a-z0-9]+_(\d\d|hall|h\d)\.ogg$/);
});

test('Waffen nutzen ihren Einzelschuss-Ton, PKM tiefer gestimmt', () => {
  assert.deepEqual(['gewehr', 'mg3', 'mg5', 'ak', 'pkm', 'scharf', 'g28'].map(w => WAFFEN[w].ton), ['schussG95', 'schussMg3', 'schussMg5', 'schussAk', 'schussPkm', 'schussG22', 'schussG28']);
  assert.ok(WAFFEN.pkm.tonHoehe < 1);
});

test('Waffenauswahl ohne Ego- und Nachhall-Fassungen', () => {
  for (const id of EINZELSCHUSS_IDS) assert.ok(SCHUSS_TON_IDS.includes(id), id);
  assert.ok(!SCHUSS_TON_IDS.some(id => /(Ego|Hall)$/.test(id)));
});

test('Umstellung: alte Vorgabe „Schuss Gewehr“ → eigener Ton, Selbstgewähltes bleibt', () => {
  assert.equal(WAFFEN_STAND, 7);
  assert.equal(waffenUmstellen({ waffenStand: 6, waffen: { mg5: { ton: 'schussPkm', tonLaut: 90 } } }).waffen.mg5.ton, 'schussMg5'); assert.equal(waffenUmstellen({ waffenStand: 6, waffen: { mg5: { ton: 'kanone' } } }).waffen.mg5.ton, 'kanone');
  const alt = { waffenStand: 5, waffen: { gewehr: { ton: 'schussGewehr', tonLaut: 100 }, mg3: { ton: 'schussGewehr' }, ak: { ton: 'kanone' }, pkm: { ton: 'schussGewehr' }, scharf: { ton: 'schussGewehr', tonLaut: 110 }, pistole: { ton: 'schussPistole' } } };
  const neu = waffenUmstellen(alt).waffen;
  assert.equal(neu.gewehr.ton, 'schussG95'); assert.equal(neu.gewehr.tonLaut, 100);
  assert.equal(neu.mg3.ton, 'schussMg3'); assert.equal(neu.pkm.ton, 'schussPkm'); assert.equal(neu.scharf.ton, 'schussG22');
  assert.equal(neu.ak.ton, 'kanone');            // selbst gewählt
  assert.equal(neu.pistole.ton, 'schussPistole');
  assert.equal(waffenUmstellen({ waffenStand: 7, waffen: { gewehr: { ton: 'schussGewehr' } } }).waffen.gewehr.ton, 'schussGewehr');   // schon umgestellt: bleibt
});

test('Köpfe zählen als Knall, alle Fassungen als Waffentöne; Nachhall kurz nach dem Kopf', () => {
  for (const id of EINZELSCHUSS_IDS) { assert.ok(KNALL_TOENE.has(id)); assert.ok(KNALL_TOENE.has(id + 'Ego')); }
  for (const id of EINZELSCHUSS_ALLE) assert.ok(WAFFEN_TOENE.has(id), id);
  assert.ok(NACHHALL_NACH > 0.05 && NACHHALL_NACH < 0.2); assert.ok(HALL_EINSATZ > NACHHALL_NACH && HALL_EINSATZ < 0.45, '19.12. Nachhall erst, wenn der Schuss ausklingt');
  // Dauerfeuer: Feuerpause kürzer als die Wartezeit des Nachhalls (sonst spielt er zwischen den Schüssen)
  for (const w of ['gewehr', 'mg3', 'ak', 'pkm']) assert.ok(WAFFEN[w].pause < Math.max(NACHHALL_NACH, WAFFEN[w].pause * 1.35), w);
});

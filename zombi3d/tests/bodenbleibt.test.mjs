// Gregor 8.12.: Fundstücke bleiben liegen; das Alter geht an den Client (Schein und Ring nur in der ersten Minute); ab BODEN_MAX weicht das älteste, feste (Posten) nie
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { Boden, BODEN_MAX } from '../server/boden.mjs';

test('Fundstücke verfallen nicht, Alter wird mitgeschickt, Obergrenze', () => {
  const raus = [], b = new Boden((art, d) => raus.push([art, d]));
  const a = b.legeHin({ id: 'verband', n: 1 }, 1, 2); assert.equal(b.zeile(a)[7], 0);
  for (let i = 0; i < 600; i++) b.schritt(1);
  assert.ok(b.liste.has(a.id), 'liegt nach 10 min noch'); assert.equal(b.alle()[0][7], 600);
  const fest = b.legeHin({ id: 'mg3', n: 1 }, 0, 0); fest.fest = true; fest.alt = 1e6;
  for (let i = 0; i < BODEN_MAX; i++) b.legeHin({ id: 'verband', n: 1 }, i, 0);
  b.schritt(0.1);
  assert.equal(b.liste.size, BODEN_MAX + 1); assert.ok(!b.liste.has(a.id), 'das älteste weicht'); assert.ok(b.liste.has(fest.id), 'feste Beute bleibt');
  assert.ok(raus.some(([art, d]) => art === 'bd-' && d === a.id));
});

// 0.99.28 Paket 3: Laternen auf dem Gehweg, Panzer knicken sie um
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { laternenOrte, laternenZustand, laternenQuellen, ueberfaehrt, umknicken, walzt, GEHWEG_AB, UMKNICK_KAPUTT } from '../gemeinsam/laternen.mjs';

const strasse = { t: 'residential', b: 6, gl: 2.5, gr: 0, p: [-100, 0, 100, 0] };   // gerade von West nach Ost; gl: Gehweg auf der linken Seite (z < 0 bzw. > 0 je nach Rechnung unten)

test('Laterne der Karte rückt auf den Gehweg der nächsten Straße, Ausleger zur Fahrbahn', () => {
  // Seite „links“ (gl) im Sinn von bodenkarte.mjs: Kreuzprodukt dx·(z−az) − dz·(x−ax) < 0 → bei dx > 0: z < 0
  const orte = laternenOrte({ strassen: { strassen: [strasse], laternen: [[10, -7, 0, 1]] }, ringe: [], halb: 400 });
  const l = orte.find(o => !o.neu); assert.ok(l, 'Laterne der Karte bleibt');
  assert.ok(Math.abs(l.z - -(3 + GEHWEG_AB)) < 0.05, 'auf dem Gehweg 0,5 m hinter dem Bordstein: ' + l.z);
  assert.ok(l.nz > 0.99, 'Ausleger zur Straße');
});

test('Ergänzte Laternen stehen auf der Gehwegseite', () => {
  const orte = laternenOrte({ strassen: { strassen: [strasse] }, ringe: [], halb: 400 }).filter(o => o.neu);
  assert.ok(orte.length >= 4);
  assert.ok(orte.every(o => Math.abs(o.z - -(3 + GEHWEG_AB)) < 0.05), JSON.stringify(orte.slice(0, 3)));
});

test('Panzer überfährt den Mast: umgeknickt, etwa 70 % kaputt, Pkw walzt nicht', () => {
  assert.ok(walzt('leopard') && walzt('t80') && walzt('boxer')); assert.ok(!walzt('opel'));
  assert.ok(ueberfaehrt({ art: 'leopard', x: 0, z: 0, w: 0 }, { x: 0.5, z: 2 })); assert.ok(!ueberfaehrt({ art: 'leopard', x: 0, z: 0, w: 0 }, { x: 4, z: 0 }));
  const orte = Array.from({ length: 400 }, (_, i) => ({ x: i * 13.7, z: (i % 7) * 5.1, nx: 0, nz: 1 }));
  const um = laternenZustand(orte, { laternen: true, kaputt: 0, flackern: 0 }).map(z => umknicken(z, 1));
  const anteil = um.filter(z => z.kaputt).length / um.length;
  assert.ok(Math.abs(anteil - UMKNICK_KAPUTT) < 0.08, 'Anteil kaputt ' + anteil);
  assert.ok(um.every(z => z.um === 1)); assert.ok(um.filter(z => !z.kaputt).every(z => z.art === 'an'));
  const q = laternenQuellen(um); assert.equal(q.length, um.filter(z => !z.kaputt).length, 'nur heile leuchten');
  assert.ok(Math.abs(q[0].x - (um.find(z => !z.kaputt).x + Math.sin(1) * 4.9 * 0.95)) < 1e-6, 'Schein am liegenden Kopf');
});

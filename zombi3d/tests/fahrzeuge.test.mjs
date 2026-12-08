// Fahrzeuge (0.11.0): jede Art hat ein Modell, Maße wirken auf Kollision und Deckung, Sonderfahrzeuge stehen frei (nicht in Häusern, Türkorridor der Kirche frei).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { FAHRZEUGE, mitMassen } from '../gemeinsam/fahrzeuge.mjs';
import { Hindernisse } from '../gemeinsam/hindernisse.mjs';
import { ladeWelt } from '../server/welt.mjs';
const hier = path.dirname(fileURLToPath(import.meta.url)), WELT = path.join(hier, '../client/welt');

test('Fahrzeuge: jede Art der Welt hat ein Modell, Maße plausibel', () => {
  const autos = mitMassen(JSON.parse(fs.readFileSync(path.join(WELT, 'behaelter.json'))).autos);
  for (const a of autos) {
    assert.ok(FAHRZEUGE[a.art], a.art); assert.ok(fs.existsSync(path.join(hier, '../client/modelle/fahrzeuge', a.art + '.glb')), a.art + '.glb fehlt');
    assert.ok(a.l > a.b && a.l <= 12.5 && a.h >= 1 && a.h <= 3.5, a.art + ': Maße');
  }
  for (const art of ['leopard', 'marder', 'unimog']) assert.ok(autos.some(a => a.art === art), art + ' steht in der Welt');
  assert.ok(autos.filter(a => FAHRZEUGE[a.art].zivil).length >= 25, 'genug zivile Autos');
});

test('Fahrzeuge: Kollision und Deckung nach echten Maßen', () => {
  const h = new Hindernisse(mitMassen([{ x: 0, z: 0, w: 0, art: 'leopard' }, { x: 50, z: 0, w: 0, art: 'opel' }]));
  assert.ok(h.trifft(0, -4.5, 0.3) && h.trifft(0, 2.5, 0.3) && !h.trifft(0, 4.5, 0.3), 'Leopard: die Wanne zählt (7,7 m, Mitte 1 m hinter der Modellmitte), unter dem Rohr geht man durch'); assert.ok(!h.trifft(50, 2.6, 0.3), 'Opel nur 4,4 m');
  const hoehe = [];
  h.strahl(-10, 0, 60, 0, (t, a) => { hoehe.push(a.h); return false; });
  assert.deepEqual(hoehe.sort(), [1.45, 2.6], 'Deckungshöhe je Fahrzeug');
});

test('Sonderfahrzeuge: nicht in Häusern, Kirchentür frei', () => {
  const w = ladeWelt(WELT), k = w.kollision, autos = mitMassen(w.autos), safe = { x: w.kiste[0], z: w.kiste[1] };
  const tuer = w.innen.haeuser.map(h => h.haustuer).filter(Boolean).sort((p, q) => Math.hypot(p.x - safe.x, p.z - safe.z) - Math.hypot(q.x - safe.x, q.z - safe.z))[0];
  const sonder = new Hindernisse(autos.filter(a => a.sonder));
  for (let s = 0; s <= 20; s++) assert.ok(!sonder.trifft(tuer.x + tuer.nx * s, tuer.z + tuer.nz * s, 2.5), `Türkorridor bei ${s} m frei`);
  for (const a of autos.filter(a => a.sonder)) assert.equal(w.innen.hausAn(a.x, a.z), -1, a.art + ' steht nicht in einem begehbaren Haus');
});

test('Credits: /credits liefert CREDITS.md mit allen Fahrzeug-Urhebern', async () => {
  const { starte } = await import('../server/index.mjs'), { freierPort } = await import('./hilfe.mjs');
  const port = await freierPort(), server = await starte({ port, leise: true, optionen: { zombies_grund: 0, zombies_je_spieler: 0, horde_je_spieler: 0 } });
  try {
    const t = await (await fetch(`http://127.0.0.1:${port}/credits`)).text();
    for (const n of ['Exidnost', 'ROH3D', 'JG3D', 'RCC Design', 'KarpWorkz', 'D_U', 'Nick Broad', 'kuwalol93', 'kekomag', 'Levi Giovani', 'Usman Zia', 'LM3D', 'Jungle Jim', 'chaofrankj']) assert.ok(t.includes(n), n);
  } finally { await server.gracefullyShutdown(false).catch(() => {}); }
});

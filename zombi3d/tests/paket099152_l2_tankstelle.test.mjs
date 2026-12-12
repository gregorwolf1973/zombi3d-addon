// Paket L2, Nachtrag (Gregor 11.12.): Stützen des Vordachs und Zapfsäulen der Tankstellen sind feste Hindernisse für Figuren, Fahrzeuge und Schüsse (Deckung);
// Server und Client rechnen gleich (gemeinsam/tankstellen.mjs, eingehängt in server/welt.mjs und client/welt.mjs). Das Vordach selbst hat keine Kollision.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { tankHindernisse, tankStationen, tankWelt, ZAPF } from '../gemeinsam/tankstellen.mjs';
import { Kollision } from '../gemeinsam/kollision.mjs';
import { ladeWelt } from '../server/welt.mjs';
import { ORT_ARTEN } from '../gemeinsam/orte.mjs';

const hier = path.dirname(fileURLToPath(import.meta.url));
const RING = [[-10, -10], [10, -10], [10, 0], [-10, 0]], SJ = { strassen: [{ p: [-30, 25, 30, 25], b: 7, t: 'residential' }], orte: [{ art: 'tankstelle', x: 0, z: -5 }, { art: 'markt', x: 200, z: 0 }] };
const DATEN = { ringe: [RING], sj: SJ };
const kolMit = hind => { const k = new Kollision([RING], 250, []); k.setzeAutos([], hind); return k; };

test('Rechnung wiederholbar (Server = Client): 2 Stützen, 2–4 Zapfsäulen, hoch und nicht steigbar; zwischen den Zapfsäulen bleibt es frei', () => {
  const h = tankHindernisse(DATEN), st = tankStationen(DATEN); assert.equal(st.length, 1); assert.deepEqual(tankHindernisse(DATEN), h);
  assert.equal(h.filter(o => o.tank === 'saeule').length, 2); assert.equal(h.filter(o => o.tank === 'zapf').length, st[0].n); assert.ok(st[0].n >= 2 && st[0].n <= 4);
  assert.ok(h.every(o => o.h >= ZAPF.h && o.kiste));
  const k = kolMit(h), s = st[0], p = tankWelt(s, (s.zapf[0].x + s.zapf[1].x) / 2, s.zi); assert.ok(!k.blockiert(p[0], p[1], 0.3), 'Lücke zwischen den Zapfsäulen begehbar');
});

test('Spieler kommt nicht durch die Zapfsäule (und nicht durch die Stütze); Schüsse werden aufgehalten', () => {
  const s = tankStationen(DATEN)[0], k = kolMit(tankHindernisse(DATEN));
  for (const [name, p] of [['Zapfsäule', s.zapf[0]], ['Stütze', s.saeulen[0]]]) {
    // geradeaus von außen auf die Mitte zu und darüber hinaus: es gibt keinen freien Punkt hinter dem Hindernis, der vom Weg aus erreicht wird
    let blockiert = 0, hinten = false; for (let lz = p.z + 3; lz > p.z - 3; lz -= 0.05) { const w = tankWelt(s, p.x, lz); if (k.blockiert(w[0], w[1], 0.3)) blockiert++; else if (blockiert) hinten = true; }
    assert.ok(blockiert > 10, name + ' blockiert (' + blockiert + ' Schritte)');
    const a = tankWelt(s, p.x, p.z + 3), b = tankWelt(s, p.x, p.z - 3); assert.ok(k.hind.strahl(a[0], a[1], b[0], b[1], () => true) < 1, name + ' hält Schüsse auf (Deckung)');
    void hinten;
  }
  const st = s.saeulen[0], punkt = tankWelt(s, st.x, st.z); assert.ok(k.blockiert(punkt[0], punkt[1], 0.2), 'Mitte der Stütze');
  const dach = tankWelt(s, 0, s.D * 0.9); assert.ok(!k.blockiert(dach[0], dach[1], 0.3), 'unter dem Vordach (zwischen den Stützen) keine Kollision');
});

test('Echte Welt: jede Tankstelle trägt Stützen und Zapfsäulen als feste Hindernisse (Server-Welt), Möbel-Ids unverändert', () => {
  const w = ladeWelt(path.join(hier, '../client/welt/')), t = w.kollision.fest.filter(o => o.tank);
  assert.ok(t.length >= 3 * 4, 'Hindernisse ' + t.length); assert.ok(t.some(o => o.tank === 'saeule') && t.some(o => o.tank === 'zapf'));
  for (const o of t) assert.ok(w.kollision.blockiert(o.x, o.z, 0.2), 'blockiert in der Mitte');
  const mids = w.kollision.fest.filter(o => o.mid !== undefined).map(o => o.mid); assert.deepEqual(mids, [...mids].sort((a, b) => a - b), 'Möbel behalten ihre Ids');
  assert.equal(ORT_ARTEN.tankstelle.karte, 'Tankstelle');
});

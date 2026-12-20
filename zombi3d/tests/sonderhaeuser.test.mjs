import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { SONDERHAEUSER, sonderListe, fassade, amUmriss, einrichtungsOrte, gesperrt } from '../gemeinsam/sonderhaeuser.mjs';
import { hausStil, wandStil } from '../gemeinsam/hausstil.mjs';

const lies = n => JSON.parse(readFileSync(new URL('../client/welt/' + n, import.meta.url)));
const info = lies('haeuser_info.json').haeuser, grund = lies('haeuser_grund.json');

test('13.12. Sonderhäuser: alle IDs der Tabelle gibt es, mit Umriss und Tür', () => {
  const l = sonderListe(grund, info); assert.equal(l.length, Object.keys(SONDERHAEUSER).length);
  for (const s of l) assert.ok(s.ring.length >= 3 && (s.haus.tuer || !s.zusatz), s.id);   // Tür nur für Häuser mit Zutaten nötig (13.12.: reine Hausfarben ohne)
  const fw = l.find(s => s.zusatz === 'feuerwehr'); assert.ok(Math.hypot(fw.haus.x + 312, fw.haus.z + 230) < 5);
});

test('13.12. Fassade: gerade Wandkette an der Tür, Kaufhaus nimmt die längste Kette', () => {
  for (const s of sonderListe(grund, info).filter(s => s.zusatz)) {
    const f = fassade(s.ring, s.haus.tuer, s.zusatz === 'kaufhaus'); assert.ok(f, s.id);
    assert.ok(f.u1 - f.u0 > 10, `${s.id} ${f.u1 - f.u0}`);
    const [x, z] = f.pos((f.u0 + f.u1) / 2, 0); assert.ok(amUmriss(s.ring, x, z, 1.8), s.id);   // Mitte der Kette liegt (fast) auf dem Umriss
  }
});

test('13.12. Einrichtungen: je Sonderhaus mit Zusatz ein Ort', () => {
  const w = [{ x: -400, y: 3, z: 535, yaw: 0, sx: 1.1, sy: 1.35, klein: false }];
  const o = einrichtungsOrte({ grund, info, fenster: w });
  assert.deepEqual(o.map(e => e.art).sort(), ['bk', 'fw', 'kh', 'pl', 'rh']);
});

test('LVL2: ohne plaetze (Königsdorf) kein Karl-Lederer-Platz – kein Pflaster und keine Café-Tische bei Pkt 0312', () => {
  const o = einrichtungsOrte({ grund: [], info: [], plaetze: false });
  assert.equal(o.length, 0);
  assert.deepEqual(einrichtungsOrte({ grund: [], info: [] }).map(e => e.art), ['pl'], 'Geretsried behält ihn');
});

test('13.12. Stil: Klinker selten (ganz ~2 %, Sockel ~5 %)', () => {
  let ganz = 0, sockel = 0, N = 6000;
  for (let i = 0; i < N; i++) { const s = hausStil(100 + i % 100, 60 + (i >> 4) % 120, 40 + (i >> 8)); if (s.klinker === 2) ganz++; else if (s.klinker === 1) sockel++; }
  assert.ok(ganz / N > 0.005 && ganz / N < 0.04, String(ganz / N)); assert.ok(sockel / N > 0.025 && sockel / N < 0.08, String(sockel / N));
});

test('13.12. wandStil: Ecken auf dem Umriss eines Sonderhauses bekommen festen Stil (Klinker ganz, rotbraun)', () => {
  const ring = [[0, 0], [10, 0], [10, 10], [0, 10]], pos = new Float32Array([0, 0, 0, 10, 0, 5, 50, 0, 50]), col = new Uint8Array([200, 200, 190, 200, 200, 190, 200, 200, 190]), ex = new Float32Array(12);
  const r = wandStil(col, ex, pos, [{ ring, stil: { klinker: 2, ton: 0, alter: 1 } }]);
  assert.equal(r.stil[2], 2); assert.equal(r.stil[4 + 2], 2); assert.equal(r.stil[3], 0); assert.notEqual(r.stil[8 + 2], 2);
});

test('13.12. Sperrliste Tiefgarage: Rampe, Treppe, Aufzughaus, Oberlicht gesperrt, Platzmitte frei', () => {
  assert.ok(gesperrt(-355, 545) && gesperrt(-322, 484) && gesperrt(-330, 489) && gesperrt(-251, 406));
  assert.ok(!gesperrt(-352, 490));
});

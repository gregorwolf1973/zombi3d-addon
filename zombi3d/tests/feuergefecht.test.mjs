// 26.12. Gregor: Computer-Soldaten beider Seiten trafen einander zu selten – Feuergefechte dauerten ewig. Zielwerte nach 60 s (6 gegen 6) und: auf Spieler und Bots unverändert
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mittel } from './feuergefecht_hilfe.mjs';
import { feuern, trefferGrund, KI_GEGEN_KI } from '../server/gegner_ki.mjs';
import { GEGNER_WAFFEN, STUFE } from '../gemeinsam/gegner.mjs';
import { Kollision } from '../gemeinsam/kollision.mjs';
import { ausOptionen } from '../server/einstellungen.mjs';

const lauf = {};
for (const abstand of [60, 120, 200]) lauf[abstand] = [false, true].map(deckung => mittel({ abstand, deckung }, 20));
const beide = a => lauf[a].reduce((s, r) => s + r.n + r.bw, 0) / 4;   // Ausfälle je Seite, mit und ohne Deckung

test('Ausfälle nach 60 s: auf 60 m 2 bis 4 je Seite, auf 120 m 1 bis 2, auf 200 m höchstens 1', () => {
  assert.ok(beide(60) >= 2 && beide(60) <= 4, `60 m: ${beide(60)}`);
  assert.ok(beide(120) >= 1 && beide(120) <= 2, `120 m: ${beide(120)}`);
  assert.ok(beide(200) <= 1, `200 m: ${beide(200)}`);
  const [offen, gedeckt] = lauf[120]; assert.ok(offen.n + offen.bw > gedeckt.n + gedeckt.bw, 'offen mehr als hinter Deckung');
});

test('Beide Seiten gleich stark', () => {
  let n = 0, bw = 0; for (const a of [60, 120]) for (const r of lauf[a]) { n += r.n; bw += r.bw; }
  assert.ok(Math.abs(n - bw) / Math.max(n, bw) < 0.25, `N ${n}, Bw ${bw}`);
});

// Die Trefferchance je Schuss aus der Zufallszahl eingegabelt: größte Zahl, bei der der Schuss noch trifft
function chance(id, ziel, stufe = 'normal', d = 60) {
  let lo = 0, hi = 1;
  for (let i = 0; i < 30; i++) {
    const r = (lo + hi) / 2, schuesse = [];
    const ctx = { einst: ausOptionen({ truppen: { stufe } }), kollision: new Kollision([], 500, []), gelaende: null, rnd: () => r, schuesse, schaden: () => {}, zeit: 1, spieler: new Map(), alle: () => [] };
    const z = { id: '1', x: 0, z: 0, ebene: 0, soldat: 'g_s1', seite: 'n', ziel: id, s: { reak: 0, pause: 0, rest: 1, schussT: 0, druck: 0 } };
    feuern(z, { x: 0, z: d, ebene: 0, anim: 'stehen', ...ziel }, d, GEGNER_WAFFEN.ak, ctx, 0.05);
    assert.equal(schuesse.length, 1);
    if (schuesse[0][3]) lo = r; else hi = r;
  }
  return lo;
}

test('Auf Spieler und Bots trifft ein Feind wie bisher, nur Soldat gegen Soldat und Wache öfter', () => {
  const grund = trefferGrund(GEGNER_WAFFEN.ak, 60), nah = (a, b) => assert.ok(Math.abs(a - b) < 1e-6, `${a} statt ${b}`);
  for (const s of ['leicht', 'normal', 'schwer']) { nah(chance('abc', {}, s), grund * STUFE[s].genau); nah(chance('bot1', { bot: {} }, s), grund * STUFE[s].genau); }
  nah(chance('~s2', { soldat: 'b_s1', seite: 'bw', s: { druck: 0, feuerT: 0 } }), grund * KI_GEGEN_KI);
  nah(chance('~w0', {}), grund * KI_GEGEN_KI);
});

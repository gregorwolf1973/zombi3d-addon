// Spieler-Leben: Zubodengehen, Wiederbeleben (E halten ≤ 2 m, 4 s), nach 10 s (alle am Boden) bzw. 60 s Frage an Menschen und Neustart ohne Frage für Bots/Vertretungen, Abstoßen, Bäume, Strahl.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { Lauf } from '../server/spieler.mjs';
import { schadenSpieler, lebenSchritt, neustartSpieler, spielerTrennen } from '../server/leben.mjs';
import { Kollision } from '../gemeinsam/kollision.mjs';
import { welt } from './hilfe.mjs';
import { KOERPER_RADIUS } from '../gemeinsam/regeln.mjs';

const platz = { x: 5, z: 5, blick: 0 };
const mk = (x, z, medikits = 3) => { const l = new Lauf({ x, z, blick: 0 }); if (medikits) l.inv.hinzu('medikit', medikits); return l; };
const lauf = (...l) => new Map(l.map((p, i) => ['s' + i, p]));
const neu = (id, l) => neustartSpieler(l, platz);
function simuliere(m, sek, team, vor = () => {}) {
  const ev = [];
  for (let t = 0; t < sek; t += 0.05) { vor(t); ev.push(...lebenSchritt(m, 0.05, team, neu)); }
  return ev;
}

test('Schaden: bei 0 LP am Boden, Schutzzeit verhindert Schaden', () => {
  const a = mk(0, 0);
  assert.equal(schadenSpieler(a, 40), false); assert.equal(a.lp, 60);
  a.schutzT = 1; schadenSpieler(a, 60); assert.equal(a.lp, 60, 'Schutz');
  a.schutzT = 0; assert.equal(schadenSpieler(a, 70), true); assert.ok(a.unten && a.lp === 0);
});

test('Wiederbeleben: E halten ≤ 2 m, 4 s → 30 % LP; zu weit oder losgelassen = kein Erfolg', () => {
  const a = mk(0, 0), b = mk(1.5, 0), m = lauf(a, b), team = { alle: 0 };
  schadenSpieler(a, 100);
  simuliere(m, 3.5, team, () => { b.helfenT = 1; });
  assert.ok(b.kniet, 'Helfer kniet');
  assert.ok(a.unten && a.hilfe > 0.8 && a.hilfe < 1, 'nach 3,5 s noch nicht fertig: ' + a.hilfe);
  const ev = simuliere(m, 1, team, () => { b.helfenT = 1; });
  assert.ok(!a.unten && a.lp === 30 && ev.some(e => e.art === 'belebt'), 'wiederbelebt mit 30 % LP');
  assert.ok(a.schutzT > 0 && a.aufT > 0, 'Schutz und Aufstehen-Animation');
  const ev2 = simuliere(m, 0.1, team, () => {}); assert.ok(a.kniet === false);
  // zu weit weg
  const c = mk(0, 0), d = mk(3, 0), m2 = lauf(c, d); schadenSpieler(c, 100);
  simuliere(m2, 6, { alle: 0 }, () => { d.helfenT = 1; });
  assert.ok(c.unten && c.hilfe === 0, 'nicht bei 3 m');
  // E losgelassen: Fortschritt fällt
  const e1 = mk(0, 0), f = mk(1, 0), m3 = lauf(e1, f); schadenSpieler(e1, 100);
  simuliere(m3, 2, { alle: 0 }, () => { f.helfenT = 1; }); const h = e1.hilfe;
  simuliere(m3, 2, { alle: 0 }); assert.ok(e1.hilfe < h, 'Fortschritt fällt: ' + e1.hilfe + ' < ' + h);
});

test('Wiederbeleben nur mit großem Medikit: ohne kein Fortschritt (Verband reicht nicht), mit genau eines verbraucht', () => {
  const a = mk(0, 0, 0), b = mk(1, 0, 0), m = lauf(a, b); b.inv.hinzu('verband', 5); schadenSpieler(a, 100);
  simuliere(m, 6, { alle: 0 }, () => { b.helfenT = 1; });
  assert.ok(a.unten && a.hilfe === 0 && !b.kniet, 'ohne Medikit passiert nichts');
  b.inv.hinzu('medikit', 2);
  simuliere(m, 4.5, { alle: 0 }, () => { b.helfenT = 1; });
  assert.ok(!a.unten, 'mit Medikit wiederbelebt'); assert.equal(b.inv.zaehle('medikit'), 1, 'genau eines verbraucht'); assert.equal(b.inv.zaehle('verband'), 5);
});

test('Bots und Vertretungen: Neustart allein nach 10 s am Safehouse; alle am Boden nach 10 s; einzeln nach 60 s', () => {
  const bot = l => Object.assign(l, { bot: {} });
  const solo = bot(mk(50, 50)), m = lauf(solo), team = { alle: 0 };
  schadenSpieler(solo, 100);
  assert.deepEqual(simuliere(m, 9.5, team), []); assert.ok(solo.unten);
  const ev = simuliere(m, 1, team);
  assert.ok(ev.some(e => e.art === 'neustart') && !solo.unten && solo.lp === 100 && solo.x === platz.x && solo.schutzT > 0);
  // zwei, nur einer am Boden: erst nach 60 s
  const a = bot(mk(50, 50)), b = bot(mk(80, 80)), m2 = lauf(a, b), t2 = { alle: 0 };
  schadenSpieler(a, 100);
  simuliere(m2, 59, t2); assert.ok(a.unten, 'nach 59 s noch unten');
  simuliere(m2, 2, t2); assert.ok(!a.unten && a.lp === 100, 'nach 60 s Neustart'); assert.equal(b.x, 80, 'der andere bleibt stehen');
  // beide am Boden: eine Vertretung (afkBot) und eine getrennte Figur (verwaist)
  const c = Object.assign(mk(50, 50), { afkBot: {} }), d = Object.assign(mk(80, 80), { verwaist: 99 }), m3 = lauf(c, d), t3 = { alle: 0 };
  schadenSpieler(c, 100); schadenSpieler(d, 100);
  simuliere(m3, 9, t3); assert.ok(c.unten && d.unten);
  simuliere(m3, 2, t3); assert.ok(!c.unten && !d.unten && c.lp === 100 && d.lp === 100);
});

test('Menschen: statt Neustart eine Frage (allein nach 10 s, sonst nach 60 s) – kein Zwang, auch nach langer Zeit; Beleben beendet sie', () => {
  const solo = mk(50, 50), m = lauf(solo), team = { alle: 0 };
  schadenSpieler(solo, 100);
  assert.deepEqual(simuliere(m, 9.5, team), []); assert.ok(solo.rest >= 1 && solo.frage === 0, 'Countdown bis zur Frage');
  const ev = simuliere(m, 600, team);
  assert.deepEqual(ev, [{ art: 'frage', id: 's0' }], 'genau eine Frage, kein Neustart'); assert.ok(solo.unten && solo.frage === 1 && solo.rest === 0 && solo.x === 50);
  solo.frage = 2; assert.deepEqual(simuliere(m, 100, team), [], 'wer wartet, wird nicht mehr gefragt und nie versetzt'); assert.ok(solo.unten);
  // zwei: erst nach 60 s; Helfer beendet die Frage
  const a = mk(0, 0), b = mk(9, 0), m2 = lauf(a, b), t2 = { alle: 0 };
  schadenSpieler(a, 100);
  simuliere(m2, 59, t2); assert.equal(a.frage, 0); simuliere(m2, 2, t2); assert.equal(a.frage, 1);
  b.x = 1; simuliere(m2, 4.5, t2, () => { b.helfenT = 1; });
  assert.ok(!a.unten && a.frage === 0);
});

test('Spieler stoßen einander ab, ohne in Wände zu geraten', () => {
  const a = mk(10, 10), b = mk(10.3, 10), k = welt.kollision;
  spielerTrennen(lauf(a, b), new Kollision([], 250));
  assert.ok(Math.hypot(a.x - b.x, a.z - b.z) >= 0.79);
  const u = mk(10, 10), w = mk(10, 10.2); u.unten = true; spielerTrennen(lauf(u, w), new Kollision([], 250)); assert.equal(u.x, 10, 'Liegende werden nicht geschoben');
});

test('Bäume blockieren; Strahl trifft Häuser', () => {
  const k = welt.kollision, [bx, bz] = k.baeume.find(([x, z]) => Math.abs(x) < 200 && Math.abs(z) < 200);
  assert.ok(k.blockiert(bx, bz), 'Stamm blockiert');
  const nr = k.baeume.findIndex(([x, z]) => x === bx && z === bz);   // Stand 23.12.: jeder Baum hat seinen eigenen Stammradius (baumR, ab 0,1 m) statt 0,35 m für alle
  assert.ok(k.blockiert(bx + k.baumR[nr] + KOERPER_RADIUS - 0.02, bz), 'Stamm + Körperradius');
  assert.ok(!k.blockiert(bx + 2, bz) || k.buschTrifft(bx + 2, bz, 0.35) || k.baeume.some(([x, z]) => Math.hypot(x - bx - 2, z - bz) < 1), 'zwei Meter daneben frei (sofern kein anderer Baum oder Busch)');
  const p = k.polys.find(q => !q.tot && q.x1 - q.x0 > 6 && q.x1 - q.x0 < 30), cz = (p.z0 + p.z1) / 2;
  assert.ok(k.strahl(p.x0 - 10, cz, p.x1 + 10, cz) < 0.5, 'Strahl durch das Haus bricht ab');
  assert.equal(k.strahl(p.x0 - 10, p.z0 - 30, p.x0 - 12, p.z0 - 35), 1);
});

// 0.98.0 Gregor: Wetter – Bewölkung als glatter Verlauf, Schauer nur bei trüb (1–4 Minuten), gleiche Werte bei gleicher Zeit, Verwaltung und Testmenü
import test from 'node:test';
import assert from 'node:assert/strict';
import { bewoelkung, schauer, wetterZustand, stufeVon, LAGEN } from '../gemeinsam/wetter.mjs';
import { grundwerte, bereinige } from '../server/einstellungen.mjs';
import { SU_BEFEHLE } from '../server/superuser.mjs';
import { Tageszeit } from '../server/tageszeit.mjs';
import fs from 'node:fs';

const TAGE = 400, SAAT = 12345;

test('Verlauf glatt: je Spielminute nur kleine Änderung, Werte im Bereich', () => {
  let maxSprung = 0, vor = bewoelkung(0, SAAT);
  for (let m = 1; m < TAGE * 24 * 60; m += 1) { const b = bewoelkung(m / 60, SAAT); assert.ok(b >= 0 && b <= 1, 'Bereich'); maxSprung = Math.max(maxSprung, Math.abs(b - vor)); vor = b; }
  assert.ok(maxSprung < 0.02, 'größte Änderung je Spielminute: ' + maxSprung);
});

test('rund 40 % der Zeit bedeckt oder trüb; Anteil trüb folgt der Einstellung', () => {
  const anteil = (trueb) => { let n = 0, t = 0, N = 0; for (let k = 0; k < TAGE * 24 * 4; k++) { const b = bewoelkung(k / 4, SAAT, trueb); N++; if (b >= 0.5) n++; if (b > 0.75) t++; } return [n / N, t / N]; };
  const [dicht, trueb] = anteil(0.2);
  assert.ok(dicht > 0.33 && dicht < 0.47, 'bedeckt+trüb ' + dicht.toFixed(3));
  assert.ok(trueb > 0.1 && trueb < 0.25, 'trüb ' + trueb.toFixed(3));
  assert.equal(anteil(0)[1], 0, '0 %: nie trüb');
  assert.ok(anteil(0.6)[1] > 0.4, 'mehr trübe Tage');
  assert.deepEqual([0.1, 0.3, 0.6, 0.9].map(stufeVon), ['klar', 'heiter', 'bedeckt', 'trüb']);
});

test('gleiche Zeit und Saat → gleiche Werte', () => {
  const o = { saat: 7, trueb: 0.3, schauer: 'normal', tagMinuten: 45 };
  for (const a of [0.5, 13, 77.7, 400.25]) assert.deepEqual(wetterZustand(a, o), wetterZustand(a, { ...o }));
  assert.notEqual(bewoelkung(50, 1), bewoelkung(50, 2));
  const tz = (j) => new Tageszeit({ zeit: {}, wetter: { trueb: 20, schauer: 'normal' } }, () => j);   // zwei Räume, gleiche Uhr
  const a = tz(1000), b = tz(1000); b.saat = a.saat; assert.deepEqual(a.nachricht(), b.nachricht());
});

test('Schauer: nur bei trüb, 1–4 echte Minuten, nie Dauerregen, aus/selten/normal', () => {
  const tm = 45, proStunde = tm / 24 * 60, o = { saat: SAAT, trueb: 0.5, schauer: 'normal', tagMinuten: tm };
  let regnend = 0, N = 0, bei = 0, dauern = [], laeuft = null;
  for (let t = 0; t < TAGE * 24 * 3600; t += 5) {   // je 5 echte Sekunden
    const abs = t / proStunde, r = schauer(abs, o); N++;
    if (r > 0) { regnend++; if (wetterZustand(abs, o).regen > 0 && bewoelkung(abs, SAAT, 0.5) <= 0.55) bei++; laeuft ??= t; } else if (laeuft !== null) { dauern.push(t - laeuft); laeuft = null; }
  }
  assert.ok(regnend > 0 && dauern.length > 20, 'es gibt Schauer');
  assert.equal(bei, 0, 'nie bei klarem/heiterem Himmel');
  assert.ok(Math.min(...dauern) >= 50 && Math.max(...dauern) <= 250 + 10, `Dauer ${Math.min(...dauern)}–${Math.max(...dauern)} s`);
  assert.ok(regnend / N < 0.2, 'Regenanteil klein ' + (regnend / N).toFixed(3));
  const summe = s => { let z = 0; for (let t = 0; t < 40 * 24 * 3600; t += 10) if (schauer(t / proStunde, { ...o, schauer: s }) > 0) z++; return z; };
  assert.equal(summe('aus'), 0); assert.ok(summe('selten') < summe('normal'), 'selten < normal');
  assert.equal(schauer(100, { ...o, trueb: 0 }), 0, 'ohne trübe Tage kein Regen');
});

test('Lagen und Schauer jetzt', () => {
  for (const [l, b] of Object.entries(LAGEN)) { const z = wetterZustand(13, { lage: l }); assert.equal(z.b, b); assert.equal(z.regen, 0); }
  assert.equal(stufeVon(LAGEN.klar), 'klar'); assert.equal(stufeVon(LAGEN.bedeckt), 'bedeckt'); assert.equal(stufeVon(LAGEN.trueb), 'trüb');
  const mitte = wetterZustand(13, { lage: 'echt', jetztS: 60 }), anfang = wetterZustand(13, { lage: 'echt', jetztS: 0 }), spaet = wetterZustand(13, { lage: 'echt', jetztS: 130 });
  assert.ok(mitte.regen > 0.99 && mitte.b >= 0.95 && anfang.regen === 0 && spaet.regen === 0, 'Ein- und Ausblenden');
});

test('Verwaltung und Testmenü', () => {
  const g = grundwerte(), w = bereinige({ wetter: { trueb: 150, schauer: 'selten' } });
  assert.equal(g.wetter.trueb, 20); assert.equal(g.wetter.schauer, 'normal');
  assert.equal(w.wetter.trueb, 100); assert.equal(w.wetter.schauer, 'selten');
  assert.equal(bereinige({ wetter: { schauer: 'xyz' } }).wetter.schauer, 'normal');
  assert.ok(SU_BEFEHLE.includes('wetterlage'));
  const menue = fs.readFileSync(new URL('../client/sumenue.mjs', import.meta.url), 'utf8');   // seit 0.99.390 stehen die Knöpfe im Superuser-Menü
  for (const a of ['echt', 'klar', 'bedeckt', 'trueb', 'schauer']) assert.ok(menue.includes(`'wetterlage:${a}'`), a);
});

test('Server: Spielzeit liefert absolute Stunden und Wetterfelder; Schauer jetzt läuft aus', () => {
  let jetzt = 0; const t = new Tageszeit({ zeit: {}, wetter: { trueb: 40, schauer: 'selten' } }, () => jetzt);
  const m0 = t.nachricht(); assert.equal(m0.wa, 15); assert.equal(m0.wt, 40); assert.equal(m0.wh, 'selten'); assert.equal(m0.sj, 0);
  jetzt = 45 * 60 * 1000; assert.ok(Math.abs(t.absStunde() - 39) < 1e-6, 'nach 45 Minuten +24 h');
  t.stellen(7); assert.ok(Math.abs(t.absStunde() - 31) < 1e-6, 'stellen hält den Tag');
  t.schauerJetzt(); assert.ok(t.nachricht().sj > 100); jetzt += 121000; assert.equal(t.nachricht().sj, 0);
  t.wetterLage('trueb'); assert.equal(t.nachricht().wl, 'trueb');
});

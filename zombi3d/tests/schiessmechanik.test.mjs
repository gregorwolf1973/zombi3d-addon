// Plan Ausbildung 3b (12.12.): Anschlag (liegend, MG aus der Hand / auf dem Zweibein), Geschossfall und Wind für Gewehrkugeln, Schwanken und Atem anhalten.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { ZombieSystem } from '../server/zombies.mjs';
import { ausOptionen } from '../server/einstellungen.mjs';
import { Lauf } from '../server/spieler.mjs';
import { schiessen, schussWind } from '../server/schiessen.mjs';
import { waffeWechseln, waffenSchritt } from '../server/waffen.mjs';
import { WAFFEN, streuungFuer, streuungSpieler, anschlagFaktor, zweibeinAuf } from '../gemeinsam/waffen.mjs';
import { kugelFall, kugelVerzug, kugelVersatz, kugelRichtung, FLECK } from '../gemeinsam/ballistik.mjs';
import { Schwanken, LUFT_S, ZITTER_MAX_S } from '../client/schwanken.mjs';
import { welt, offenerPlatz } from './hilfe.mjs';

test('Anschlag: liegend halbe Streuung, MG aus der Hand 2,5-fach, auf dem Zweibein 0,4-fach', () => {
  assert.equal(anschlagFaktor('gewehr', 'stehen'), 1);
  assert.equal(anschlagFaktor('gewehr', 'liegen'), 0.5);
  assert.equal(anschlagFaktor('mg3', 'stehen'), 2.5);
  assert.equal(anschlagFaktor('pkm', 'gehen'), 2.5);
  assert.equal(anschlagFaktor('mg3', 'liegen'), 0.4);
  assert.ok(zweibeinAuf('mg3', 'liegen') && !zweibeinAuf('mg3', 'kriechen') && !zweibeinAuf('gewehr', 'liegen'));
  assert.equal(streuungSpieler('gewehr', 'liegen', true), streuungFuer(WAFFEN.gewehr, 'liegen', true) * 0.5);
});

test('Geschossfall: Fleckschuss 100 m, davor knapp hoch, Scharfschützengewehr auf 300 m 40–60 cm tief', () => {
  assert.ok(Math.abs(kugelFall('scharf', FLECK)) < 1e-9);
  assert.ok(kugelFall('gewehr', 50) < 0 && kugelFall('gewehr', 50) > -0.03, 'vor dem Fleck höchstens 3 cm hoch');
  const f = kugelFall('scharf', 300); assert.ok(f > 0.4 && f < 0.6, String(f));
  assert.ok(kugelFall('mg3', 200) > kugelFall('scharf', 200), 'MG-Kugel langsamer, fällt mehr');
  assert.equal(kugelFall('pistole', 100), 0, 'Pistole: kein Kugelfall gerechnet');
});

test('Wind: nur der Querwind versetzt, Gegenwind nicht; Abdrift wächst mit der Entfernung', () => {
  const d = [0, 0, 1];
  const quer = kugelVersatz('scharf', 300, d, [10, 0]), gegen = kugelVersatz('scharf', 300, d, [0, -10]);
  assert.ok(quer[0] > 0.15 && quer[0] < 0.35, 'Seitenwind 10 m/s auf 300 m: ' + quer[0]);   // 12.12. G22 .338 LM: etwa 0,2–0,25 m (.308 wäre ~0,4 m)
  assert.ok(Math.abs(gegen[0]) < 1e-9 && Math.abs(gegen[2]) < 1e-9);
  assert.ok(kugelVerzug('gewehr', 200) > kugelVerzug('gewehr', 100) * 3, 'ungefähr quadratisch');
  const r = kugelRichtung('scharf', d, 300, [10, 0]), p = r.map(c => c * 300 / r[2]);
  assert.ok(Math.abs(p[0] - quer[0]) < 1e-6 && Math.abs(p[1] - quer[1]) < 1e-6, 'Strahl trifft auf 300 m den versetzten Punkt');
});

test('Wind am Schießstand vor dem Wetter', () => {
  assert.deepEqual(schussWind({ nebelWind: () => [3, 0], granaten: { windJetzt: () => [1, 1] } }), [3, 0]);
  assert.deepEqual(schussWind({ granaten: { windJetzt: () => [1, 1] } }), [1, 1]);
  assert.ok(Array.isArray(schussWind({})));
});

// Raum-Ersatz wie tests/schuss.test.mjs
function raum(wind) {
  const einst = ausOptionen({ zombies_grund: 0, zombies_je_spieler: 0, horde_je_spieler: 0 });
  const r = { welt, einst, zombies: new ZombieSystem({ welt, einst, rnd: () => 0.5 }), lauf: new Map(), nachrichten: [], getroffen: [], clients: [], uhr: 10000, nebelWind: () => wind };
  r.zombies.nachschubAn = false; r.takt = () => r.uhr;
  r.clientSenden = (id, art, d) => r.nachrichten.push([id, art, d]); r.broadcast = (art, d) => r.nachrichten.push(['alle', art, d]); r.spielerGetroffen = () => {};
  r.lauf.set('s0', new Lauf({ x: 0, z: 0, blick: 0 }, 2));
  return r;
}
test('Server: der Mensch muss den Wind vorhalten, der Bot nicht (eigene Treffsicherheit)', () => {
  const o = offenerPlatz(32);
  const probe = (bot, vorhalt = 0) => {
    const r = raum([150, 0]), l = r.lauf.get('s0'); l.x = o.x; l.z = o.z - 30; l.anim = 'stehen'; if (bot) l.bot = true;
    l.w.plaetze[1] = { art: 'gewehr', mag: 30 }; waffeWechseln(l, 2); waffenSchritt(l, 1);
    const z = r.zombies.spawn(o.x, o.z + 30, 0); z.steht = true; z.wechsel = 999;
    const a = [l.x, welt.gelaende.hoeheAn(l.x, l.z) + 1.5, l.z], ky = welt.gelaende.hoeheAn(z.x, z.z) + 1.62, d = [z.x - a[0] - vorhalt, ky - a[1], z.z - a[2]];
    return schiessen(r, 's0', [...a, ...d, 1, 0], () => 0.5);   // Zufall 0,5: keine Streuung
  };
  assert.equal(probe(true).treffer[0]?.zone, 'kopf', 'Bot trifft den Kopf');
  assert.equal(probe(false).treffer.length, 0, 'Mensch: 150 m/s Seitenwind (Prüfwert) treibt die Kugel am Kopf vorbei');
  const drift = kugelVersatz('gewehr', 60, [0, 0, 1], [150, 0])[0];
  assert.equal(probe(false, drift).treffer[0]?.zone, 'kopf', 'mit Vorhalt um ' + drift.toFixed(2) + ' m gegen den Wind: Kopftreffer');
});

test('Schwanken: stehend deutlich, liegend kaum, MG auf dem Zweibein fast ruhig; ohne Zielen nichts', () => {
  const ausschlag = (e, s = 12) => { const w = new Schwanken(); let max = 0; for (let t = 0; t < s; t += 1 / 60) { w.schritt(1 / 60, e); if (t > 6) max = Math.max(max, Math.abs(w.y)); } return max; };
  const steh = ausschlag({ zielt: true, anim: 'stehen', art: 'gewehr' }), lieg = ausschlag({ zielt: true, anim: 'liegen', art: 'gewehr' });
  const mgHand = ausschlag({ zielt: true, anim: 'stehen', art: 'mg3' }), mgBein = ausschlag({ zielt: true, anim: 'liegen', art: 'mg3' });
  assert.ok(steh > 0.002, 'stehend ' + steh); assert.ok(lieg < steh * 0.3); assert.ok(mgHand > steh * 1.3); assert.ok(mgBein < lieg);
  assert.equal(ausschlag({ zielt: false, anim: 'stehen', art: 'gewehr' }), 0);
});

test('Atem anhalten: ruhiger, nach der Luft Zittern, dann muss man ausatmen; nach Rennen schwankt es mehr', () => {
  const w = new Schwanken(), e = { zielt: true, anim: 'stehen', art: 'scharf' };
  for (let i = 0; i < 400; i++) w.schritt(1 / 60, e);
  const frei = w.a;
  for (let i = 0; i < 120; i++) w.schritt(1 / 60, { ...e, atem: true });
  assert.ok(w.haelt && w.a < frei * 0.5, 'gehalten ruhiger: ' + w.a + ' < ' + frei);
  for (let t = 0; t < LUFT_S + 0.5; t += 1 / 60) w.schritt(1 / 60, { ...e, atem: true });
  assert.ok(w.anzeige.zittert, 'ohne Luft: Zittern');
  for (let t = 0; t < ZITTER_MAX_S; t += 1 / 60) w.schritt(1 / 60, { ...e, atem: true });
  assert.ok(!w.haelt, 'muss ausatmen, auch wenn die Taste gehalten bleibt');
  const lauf = new Schwanken(); for (let i = 0; i < 600; i++) lauf.schritt(1 / 60, { zielt: false, anim: 'rennen', art: 'gewehr' });
  assert.ok(lauf.puls > 0.9);
  const ruhig = new Schwanken(); for (let i = 0; i < 120; i++) { ruhig.schritt(1 / 60, e); lauf.schritt(1 / 60, e); }
  assert.ok(lauf.a > ruhig.a * 2, 'nach dem Rennen stärker');
});

test('Tablet: Atem wird beim Zielen von selbst angehalten, ohne Zittern ausgeatmet und später wieder angehalten', () => {
  const w = new Schwanken(), e = { zielt: true, anim: 'liegen', art: 'scharf', auto: true }; let zittert = false, wieder = false, aus = false;
  for (let t = 0; t < 20; t += 1 / 60) { w.schritt(1 / 60, e); if (w.anzeige?.zittert) zittert = true; if (!w.haelt) aus = true; if (aus && w.haelt) wieder = true; }
  assert.ok(!zittert, 'kein Zittern'); assert.ok(aus && wieder, 'aus- und wieder angehalten');
  const n = new Schwanken(); n.schritt(1 / 60, e); assert.ok(n.haelt, 'sofort angehalten');
});

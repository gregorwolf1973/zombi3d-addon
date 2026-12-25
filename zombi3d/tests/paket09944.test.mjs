// 0.99.44 Siemens-Ampeln, Gregors Punkte (a)–(f): schlankere Laubbaumstämme, Bäume knicken auf 1 m ab, Panzer drücken liegende Bäume platt,
// Weste/Helm werden angelegt, ein aufgehobenes Gewehr kommt in die Hand, aus dem Liegen losrennen ohne Wartezeit, Funk unter den Drohnenwerten
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { stammMasse, schnittBei, baumKnickt, KNICK, BAUM_ARTEN, BAUM_QUER } from '../gemeinsam/baeume.mjs';
import { Kollision } from '../gemeinsam/kollision.mjs';
import { Inventar } from '../server/inventar.mjs';
import { neueWaffen } from '../gemeinsam/waffen.mjs';
import { autoWaffen, merken } from '../server/autowaffen.mjs';
import { ZerstoerSystem } from '../server/zerstoerung.mjs';

const C = path.join(path.dirname(fileURLToPath(import.meta.url)), '../client/');

test('(a) Stämme natürlich dick (0.99.274): 16 m hoch → Fuß rund einen halben Meter, nach oben nie dicker', () => {
  for (let art = 0; art < 8; art++) {
    const fuss = schnittBei(art, 0.01)[2] * 2 * 16 * BAUM_QUER, r = stammMasse(art, 15).r;
    assert.ok(fuss > 0.35 && fuss < 0.6, BAUM_ARTEN[art] + ' Fuß: ' + fuss.toFixed(2)); assert.ok(r > 0.12 && r < 0.3, BAUM_ARTEN[art] + ' Kollision 15 m: ' + r.toFixed(2));
    for (let f = 0.02; f < 0.3; f += 0.02) assert.ok(schnittBei(art, f + 0.02)[2] <= schnittBei(art, f)[2] * 1.06, BAUM_ARTEN[art] + ' wird nach oben dicker bei ' + f.toFixed(2));
  }
});

test('(a) Abknicken: fest je Baum und Richtung, Stumpf bleibt Hindernis (übersteigbar), Aufstellen räumt ihn weg', () => {
  const baeume = Array.from({ length: 60 }, (_, k) => [k * 6, 0, 15, 0.4]);
  const knick = baeume.map((b, k) => baumKnickt(k, 1.23, 0.4)), n = knick.filter(Boolean).length;
  assert.ok(n > 10 && n < 45, 'etwa die Hälfte knickt: ' + n);
  assert.deepEqual(baeume.map((b, k) => baumKnickt(k, 1.23, 0.4)), knick, 'gleich auf Server und Client');
  assert.ok(!baumKnickt(knick.indexOf(true), 1.23, KNICK.rMin - 0.01), 'dünne Bäume knicken nicht');
  const kol = new Kollision([], 400, baeume), ja = knick.indexOf(true), nein = knick.indexOf(false);
  kol.baumFaellen(ja, 1.23); kol.baumFaellen(nein, 1.23);
  assert.ok(kol.baumTrifft(baeume[ja][0], 0, 0.3), 'Stumpf sperrt'); assert.ok(!kol.baumTrifft(baeume[ja][0], 0, 0.3, true), 'man steigt über den Stumpf');
  assert.ok(!kol.baumTrifft(baeume[nein][0], 0, 0.3), 'entwurzelt: kein Stumpf');
  kol.baeumeStellen(); assert.equal(kol.baumStumpf[ja], 0);
});

test('(c) Panzer über einem liegenden Baum: einmal platt gemeldet, auch beim Beitritt', () => {
  const baeume = [[0, 0, 15, 0.4]], kol = new Kollision([], 400, baeume), gesendet = [];
  const raum = { welt: { kollision: kol, wegfeld: null }, einst: { fahr: { zerst: { baeume: true } } }, broadcast: (t, m) => gesendet.push([t, m]) };
  const z = Object.create(ZerstoerSystem.prototype); Object.assign(z, { raum, baeume: new Map(), platt: new Set(), stumpfPlatt: new Set(), verhauPlatt: new Set(), kahl: new Set(), laub: new Map(), laubTreffer: new Map(), hallen: { liste: [], ausgabe: () => [] }, einsturz: { ausgabe: () => [] }, loecher: [],   /* 20.12. Stümpfe, Verhaue, Laub und Hallenschäden gehören zum Stand */ mkBaum: new Map(), mkWand: [] });
  assert.ok(z.baumFaellen(0, Math.PI / 2, false), 'gefällt nach Osten');
  z.walzen(30, 0, 0, 1, 3.5, 1.7, 0); assert.equal(z.platt.size, 0, 'weit weg: nichts');
  z.walzen(4, 0, 0, 1, 3.5, 1.7, 0); assert.deepEqual([...z.platt], [0]);
  z.walzen(4, 0, 0, 1, 3.5, 1.7, 0); assert.equal(gesendet.filter(([t, m]) => t === 'wz' && m.p?.length).length, 1, 'nur einmal gemeldet');
  assert.deepEqual(z.stand().p, [0]);
});

test('(d)(e) Weste und Helm werden angelegt, ein aufgehobenes Gewehr kommt sofort in die Hand', () => {
  const l = { inv: new Inventar(), w: neueWaffen(), unten: false }; autoWaffen(l); assert.equal(l.w.aktiv, 1, 'Pistole in der Hand');
  l.inv.hinzu('gewehr', 1, 5); autoWaffen(l); assert.equal(l.w.plaetze[1].art, 'gewehr'); assert.equal(l.w.aktiv, 2, 'Gewehr ist die aktuelle Waffe');
  l.inv.hinzu('splitterweste', 1); l.inv.hinzu('helm', 1); const t = autoWaffen(l);
  assert.ok(l.w.weste && l.w.helm, t); assert.equal(l.inv.zaehle('splitterweste') + l.inv.zaehle('helm'), 0);
  // getragen: eine zweite Weste bleibt im Inventar
  l.inv.hinzu('schutzweste', 1); autoWaffen(l); assert.equal(l.w.weste.id, 'splitterweste'); assert.equal(l.inv.zaehle('schutzweste'), 1);
  // von Hand abgelegt (Inventar), dann nicht gleich wieder angezogen
  const w = l.w.weste; l.w.weste = null; l.inv.hinzu(w.id, 1, w.halt); merken(l); autoWaffen(l); assert.equal(l.w.weste, null);
});

test('(f) aus dem Liegen losrennen: Aufstehen schneller und ohne Sperre; (b) Funk rückt unter die Drohnenwerte; Ampelmodelle', async () => {
  const lw = fs.readFileSync(C + 'lagewechsel.mjs', 'utf8');
  assert.match(lw, /lageWechselSperrt = fig => \{[^\n]*z\.art === 'auf' && fig\.lageEile > 1/);
  assert.match(fs.readFileSync(C + 'spiel.mjs', 'utf8'), /eigene\.lageEile = steuerung\.liegAuf \? LAGE_EILE : 1/);
  assert.match(fs.readFileSync(C + 'stil.css', 'utf8'), /body:has\(#drohne-hud:not\(\[hidden\]\)\) #meldung \{ top: 1\d\dpx/);
  for (const n of ['ampel_kfz', 'ampel_fuss']) assert.ok(fs.statSync(C + 'modelle/strasse/' + n + '.glb').size > 5000, n);
  assert.match(fs.readFileSync(C + '../CREDITS.md', 'utf8'), /Signalrenders/);
});

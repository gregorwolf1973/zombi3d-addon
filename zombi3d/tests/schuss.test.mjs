// Schusswaffen ohne Netz: Treffer Kopf/Rumpf, Wand blockiert, Lärm, Magazin/Nachladen, Schrot, Friendly Fire, Verzugsausgleich.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { ZombieSystem } from '../server/zombies.mjs';
import { ausOptionen } from '../server/einstellungen.mjs';
import { Lauf } from '../server/spieler.mjs';
import { schiessen, streuen } from '../server/schiessen.mjs';
import { aktiveWaffe, waffeWechseln, nachladenStarten, waffenSchritt, schussErlaubt } from '../server/waffen.mjs';
import { WAFFEN, ZONEN, ZONEN_FAKTOR } from '../gemeinsam/waffen.mjs';
import { schiesse, zielTreffer } from '../gemeinsam/schuss.mjs';
import { welt, offenerPlatz } from './hilfe.mjs';

const mulberry = a => () => { a |= 0; a = a + 0x6D2B79F5 | 0; let t = Math.imul(a ^ a >>> 15, 1 | a); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; };
const null0 = () => 0;   // Zufall 0: keine Streuung

// Kleiner Raum-Ersatz mit allem, was schiessen() braucht
function raum(opt = {}, anz = 1) {
  const einst = ausOptionen({ zombies_grund: 0, zombies_je_spieler: 0, horde_je_spieler: 0, ...opt });
  const r = { welt, einst, zombies: new ZombieSystem({ welt, einst, rnd: mulberry(3) }), lauf: new Map(), nachrichten: [], getroffen: [], clients: [], uhr: 10000 };
  r.zombies.nachschubAn = false;
  r.takt = () => r.uhr;
  r.clientSenden = (id, art, d) => r.nachrichten.push([id, art, d]);
  r.broadcast = (art, d) => r.nachrichten.push(['alle', art, d]);
  r.spielerGetroffen = (id, m) => r.getroffen.push([id, m]);
  for (let i = 0; i < anz; i++) r.lauf.set('s' + i, new Lauf({ x: 0, z: 0, blick: 0 }, 2));
  return r;
}
const steh = (l, x, z) => { l.x = x; l.z = z; l.anim = 'stehen'; };
const auge = (l) => [l.x, welt.gelaende.hoeheAn(l.x, l.z) + 1.5, l.z];
// Schuss geradeaus nach +z auf Höhe hoch (m über dem Boden des Zombies) – Kamera = Augenpunkt
const feuer = (r, id, zx, zz, hoch, extra = []) => {
  const l = r.lauf.get(id), o = auge(l), gz = welt.gelaende.hoeheAn(zx, zz) + hoch, d = [zx - o[0], gz - o[1], zz - o[2]];
  return schiessen(r, id, [...o, ...d, extra[0] ?? 1, extra[1] ?? 0], null0);
};
const frei = () => offenerPlatz(20);

test('Pistole: Rumpf 34, Kopf doppelt (68), Bein weniger; drei Rumpftreffer töten (LP 100)', () => {
  const o = frei(), r = raum(), l = r.lauf.get('s0'); steh(l, o.x, o.z);
  const z = r.zombies.spawn(o.x, o.z + 10, 0); z.steht = true; z.wechsel = 999;
  let res = feuer(r, 's0', z.x, z.z, 1.1); assert.equal(res.treffer[0].zone, 'rumpf'); assert.equal(z.lp, 100 - 34);
  l.w.feuerT = 0; res = feuer(r, 's0', z.x, z.z, 1.62); assert.equal(res.treffer[0].zone, 'kopf'); assert.equal(z.lp, 100 - 34 - 68 < 0 ? 0 : 100 - 34 - 68); assert.ok(z.tot, 'Kopftreffer tötet den angeschlagenen');
  const z2 = r.zombies.spawn(o.x + 0.2, o.z + 10, 1); z2.steht = true; z2.wechsel = 999; z2.x = o.x + 0.2;
  l.w.feuerT = 0; res = feuer(r, 's0', z2.x, z2.z, 0.4); assert.equal(res.treffer[0].zone, 'bein'); assert.ok(Math.abs(z2.lp - (100 - 34 * 0.7)) < 1e-9);
  const marker = r.nachrichten.filter(n => n[1] === 'marker'); assert.equal(marker.length, 3);
  assert.deepEqual(marker[1][2], [1, 1], 'Kopf-Marker + tot');
});

test('Arme zählen 20 %: seitlicher Streifschuss am Rumpf, Mitte bleibt voll, darunter Bein', () => {
  const ziel = { x: 0, z: 10, y: 0 }, zone = (x, y) => zielTreffer([x, y, 0], [0, 0, 1], ziel, 0, 50)?.zone;
  assert.equal(zone(0, 1.2), 'rumpf'); assert.equal(zone(0.18, 1.2), 'rumpf'); assert.equal(zone(-0.24, 1.2), 'arm'); assert.equal(zone(0.28, 1.4), 'arm'); assert.equal(zone(0.22, 0.4), 'bein'); assert.equal(zone(0.35, 1.2), undefined);
  assert.equal(ZONEN_FAKTOR.arm, 0.2); assert.equal(ZONEN[3], 'arm');
  const o = frei(), r = raum(), l = r.lauf.get('s0'); steh(l, o.x, o.z);
  const z = r.zombies.spawn(o.x, o.z + 10, 0); z.steht = true; z.wechsel = 999;
  const oa = auge(l), res = schiessen(r, 's0', [oa[0] + 0.25, oa[1], oa[2], 0, (welt.gelaende.hoeheAn(z.x, z.z) + 1.1 - oa[1]) / 10, 1, 1, 0], null0);
  assert.equal(res.treffer[0].zone, 'arm'); assert.ok(Math.abs(z.lp - (100 - 34 * 0.2)) < 1e-9, `LP ${z.lp}`);
});

test('Gewehr 100 Schaden tötet sofort; Waffenfaktor skaliert', () => {
  const o = frei(), r = raum({ waffen_schaden: 50 }), l = r.lauf.get('s0'); steh(l, o.x, o.z);
  l.w.plaetze[1] = { art: 'gewehr', mag: 30 }; waffeWechseln(l, 2); waffenSchritt(l, 1);
  const z = r.zombies.spawn(o.x, o.z - 15, 0); z.steht = true; z.wechsel = 999;
  const oa = auge(l), res = schiessen(r, 's0', [...oa, 0, (welt.gelaende.hoeheAn(z.x, z.z) + 1.1 - oa[1]) / 15, -1, 1, 0], null0);
  assert.equal(res.treffer[0].schaden, 50, 'Faktor 50 %'); assert.equal(z.lp, 50);
  l.w.feuerT = 0; waffenSchritt(l, 1); schiessen(r, 's0', [...oa, 0, (welt.gelaende.hoeheAn(z.x, z.z) + 1.1 - oa[1]) / 15, -1, 1, 0], null0); assert.ok(z.tot, 'zweiter Schuss (Faktor 50 %) tötet');
});

test('Wand blockiert den Schuss: Zombie hinter einem Haus wird nicht getroffen', () => {
  const k = welt.kollision;
  for (const p of k.polys.filter(q => !q.tot)) {
    const cz = (p.z0 + p.z1) / 2, a = { x: p.x0 - 5, z: cz }, b = { x: p.x1 + 5, z: cz };
    if (p.x1 - p.x0 < 5 || p.x1 - p.x0 > 25 || k.blockiert(a.x, a.z, 0.5) || k.blockiert(b.x, b.z, 0.5) || k.sichtfrei(a.x, a.z, b.x, b.z)) continue;
    const r = raum(), l = r.lauf.get('s0'); steh(l, a.x, a.z);
    const z = r.zombies.spawn(b.x, b.z, 0); z.steht = true; z.wechsel = 999;
    const o = auge(l), d = [b.x - o[0], welt.gelaende.hoeheAn(b.x, b.z) + 1.1 - o[1], b.z - o[2]];
    const res = schiessen(r, 's0', [...o, ...d, 1, 0], null0);
    assert.equal(res.treffer.length, 0); assert.equal(res.ergebnisse[0].art, 'wand'); assert.equal(z.lp, 100);
    // gemeinsame Strahlfunktion: dieselbe Antwort ohne Server
    const sr = schiesse({ o, d: d.map(c => c / Math.hypot(...d)), auge: o, reichweite: 40, ziele: [{ id: 'x', x: b.x, z: b.z }], kollision: k, gelaende: welt.gelaende });
    assert.equal(sr.art, 'wand');
    return;
  }
  assert.fail('kein Haus gefunden');
});

test('Baumstamm blockiert, Krone nicht; Gelände stoppt flache Schüsse nach unten', () => {
  const k = welt.kollision, b = k.baeume.find(([x, z, h]) => h > 10 && Math.abs(x) < 200 && Math.abs(z) < 200);
  const gy = (x, z) => welt.gelaende.hoeheAn(x, z), ay = gy(b[0] - 6, b[1]) + 1.3;
  const stamm = schiesse({ o: [b[0] - 6, ay, b[1]], d: [1, 0, 0], auge: [b[0] - 6, ay, b[1]], reichweite: 20, kollision: k, gelaende: welt.gelaende });
  assert.equal(stamm.art, 'baum', 'Stamm in Augenhöhe trifft'); assert.ok(Math.abs(stamm.t - 6) < 1, 'ca. 5,6 m');
  const krone = schiesse({ o: [b[0] - 6, gy(b[0], b[1]) + 9, b[1]], d: [1, 0, 0], auge: [b[0] - 6, gy(b[0], b[1]) + 9, b[1]], reichweite: 20, kollision: k, gelaende: welt.gelaende });
  assert.notEqual(krone.art, 'baum', 'über dem Stamm geht der Schuss durch');
  const boden = schiesse({ o: [0, 50, 0], d: [0, -1, 0], auge: [0, 50, 0], reichweite: 100, kollision: k, gelaende: welt.gelaende });
  assert.equal(boden.art, 'boden'); assert.ok(Math.abs(boden.punkt[1] - gy(0, 0)) < 0.1);
});

test('Schuss lockt Zombies im Lärmradius an (Pistole 47,5 m), weiter entfernte nicht', () => {
  const o = frei(), r = raum(), l = r.lauf.get('s0'); steh(l, o.x, o.z);
  const nah = r.zombies.spawn(o.x + 12, o.z + 30, 0), fern = r.zombies.spawn(o.x - 12, o.z - 18, 1); nah.steht = fern.steht = true;
  fern.x = o.x - 20; fern.z = o.z + 70; nah.wechsel = fern.wechsel = 999;
  const sk = k => { const d = Math.hypot(k.x - o.x, k.z - o.z); return d; };
  assert.ok(sk(nah) < 47.5 && sk(fern) > 47.5);
  feuer(r, 's0', o.x, o.z + 40, 1.1);
  assert.ok(nah.punkt && Math.hypot(nah.punkt.x - o.x, nah.punkt.z - o.z) < 8, 'nahe Zombies gehen zur Schussstelle');
  assert.ok(!fern.punkt, 'ferner Zombie hört nichts');
});

test('Magazin und Nachladen: 15 Schuss, dann leer, Nachladen 4 s holt 15 aus dem Vorrat (30 → 15)', () => {
  const r = raum(), l = r.lauf.get('s0'); steh(l, 0, 0);
  assert.equal(aktiveWaffe(l).mag, 15); assert.equal(l.w.munition.pistole, 30);
  for (let i = 0; i < 15; i++) { assert.equal(schussErlaubt(l), 'ok'); schiessen(r, 's0', [0, 1.5, 0, 0, 0, 1, 1, 0], null0); assert.equal(schussErlaubt(l), 'pause', 'Feuerpause'); waffenSchritt(l, 0.5); }
  assert.equal(aktiveWaffe(l).mag, 0); assert.equal(schussErlaubt(l), 'leer');
  const res = schiessen(r, 's0', [0, 1.5, 0, 0, 0, 1, 1, 0], null0); assert.equal(res.grund, 'leer');
  assert.ok(r.nachrichten.some(n => n[1] === 'nachladen' && n[2] === 4), 'leeres Magazin lädt automatisch nach');
  assert.equal(schussErlaubt(l), 'nachladen'); assert.equal(nachladenStarten(l), 0, 'läuft schon');
  waffenSchritt(l, 3.9); assert.equal(aktiveWaffe(l).mag, 0); waffenSchritt(l, 0.2);
  assert.equal(aktiveWaffe(l).mag, 15); assert.equal(l.w.munition.pistole, 15);
  assert.equal(nachladenStarten(l), 0, 'Magazin voll');
  // Waffenwechsel bricht Nachladen ab
  aktiveWaffe(l).mag = 3; assert.equal(nachladenStarten(l), 4); l.w.plaetze[1] = { art: 'gewehr', mag: 30 }; waffeWechseln(l, 2); assert.equal(l.w.nachladenT, 0);
  assert.equal(waffeWechseln(l, 0), true); assert.equal(aktiveWaffe(l), null); assert.equal(schiessen(r, 's0', [0, 1.5, 0, 0, 0, 1, 1, 0], null0).grund, 'faust');
});

test('Schrotflinte: mehrere Kugeln, mehrere Treffer an einem Zombie (Kugeln × 14), Streukegel', () => {
  const o = frei(), r = raum(), l = r.lauf.get('s0'); steh(l, o.x, o.z);
  l.w.plaetze[1] = { art: 'schrot', mag: 6 }; l.w.munition.schrot = 12;   // wie aus der Safehouse-Kiste
  waffeWechseln(l, 2); waffenSchritt(l, 1); assert.equal(aktiveWaffe(l).art, 'schrot'); assert.equal(aktiveWaffe(l).mag, 6);
  const z = r.zombies.spawn(o.x, o.z + 4, 0); z.steht = true; z.wechsel = 999; z.lpMax = z.lp = 1000;
  const oa = auge(l), d = [0, (welt.gelaende.hoeheAn(z.x, z.z) + 1.1 - oa[1]) / 4, 1];
  const res = schiessen(r, 's0', [...oa, ...d, 0, 0], mulberry(11));
  assert.equal(res.ergebnisse.length, 9, 'neun Kugeln'); const n = res.ergebnisse.filter(e => e.art === 'zombie').length;
  assert.ok(n >= 3, 'aus 4 m treffen mehrere Kugeln: ' + n); assert.ok(res.treffer[0].schaden >= n * 14 * 0.7 - 1e-9);
  const weit = []; const rnd = mulberry(5); for (let i = 0; i < 400; i++) { const e = streuen([0, 0, 1], 0.075, rnd); weit.push(Math.acos(e[2])); }
  assert.ok(Math.max(...weit) <= 0.0751 && Math.max(...weit) > 0.07, 'Kegel-Halbwinkel 0,075 rad');
});

test('Streuung wächst beim Laufen und sinkt beim Zielen', () => {
  const o = frei(), mess = (anim, zielt) => { const r = raum(), l = r.lauf.get('s0'); steh(l, o.x, o.z); l.anim = anim; let s = 0; const rnd = mulberry(9);
    for (let i = 0; i < 60; i++) { l.w.feuerT = 0; l.w.plaetze[0].mag = 15; const res = schiessen(r, 's0', [...auge(l), 0, 0, 1, zielt, 0], rnd); const e = res.ergebnisse[0]; s += Math.hypot(e.punkt[0] - o.x, e.punkt[1] - auge(l)[1]); } return s; };
  const ruhig = mess('stehen', 0), renn = mess('rennen', 0), ziel = mess('stehen', 1);
  assert.ok(renn > ruhig * 1.5, 'Rennen streut stärker'); assert.ok(ziel < ruhig * 0.8, 'Zielen streut weniger');
});

test('Kein Friendly Fire (Standard); mit Einstellung trifft der Schuss den Mitspieler', () => {
  const o = frei();
  for (const ff of [false, true]) {
    const r = raum({ friendly_fire: ff }, 2), l = r.lauf.get('s0'), m = r.lauf.get('s1'); steh(l, o.x, o.z); steh(m, o.x, o.z + 6);
    const z = r.zombies.spawn(o.x, o.z + 12, 0); z.steht = true; z.wechsel = 999;
    const oa = auge(l), res = schiessen(r, 's0', [...oa, 0, (welt.gelaende.hoeheAn(o.x, o.z + 6) + 1.1 - oa[1]) / 6, 1, 1, 0], null0);
    if (!ff) { assert.equal(r.getroffen.length, 0); assert.equal(res.ergebnisse[0].art === 'spieler', false); }
    else { assert.equal(r.getroffen.length, 1); assert.equal(r.getroffen[0][0], 's1'); assert.equal(res.ergebnisse[0].art, 'spieler'); assert.equal(z.lp, 100, 'der Mitspieler fängt die Kugel'); }
  }
});

test('Verzugsausgleich: Zombie wird dort getroffen, wo ihn der Schütze vor 200 ms sah', () => {
  const o = frei(), r = raum(), l = r.lauf.get('s0'); steh(l, o.x, o.z);
  const z = r.zombies.spawn(o.x, o.z + 15, 0); z.steht = true; z.wechsel = 999;
  r.uhr = 10000; r.zombies.verlaufAufnehmen(10000);
  z.x += 3; r.uhr = 10050; r.zombies.verlaufAufnehmen(10050); r.uhr = 10250;      // inzwischen 3 m weiter; Schütze sah die alte Stelle (Takt 10000)
  const oa = auge(l), d = [0, (welt.gelaende.hoeheAn(z.x, z.z) + 1.1 - oa[1]) / 15, 1];
  assert.equal(schiessen(r, 's0', [...oa, ...d, 1, 0], null0).treffer.length, 0, 'ohne Verzugsausgleich: vorbei');
  l.w.feuerT = 0;
  const res = schiessen(r, 's0', [...oa, ...d, 1, 10000], null0);
  assert.equal(res.treffer.length, 1, 'mit Verzugsausgleich: Treffer');
  assert.equal(r.zombies.positionenAn(11000), null, 'Zukunft: nichts zurückrechnen');
});

test('Waffenwerte: Vorbild-Zahlen', () => {
  assert.deepEqual([WAFFEN.pistole.magazin, WAFFEN.pistole.schaden, WAFFEN.pistole.pause, WAFFEN.pistole.reichweite], [15, 34, 0.45, 60]);
  assert.equal(WAFFEN.gewehr.reichweite, 150); assert.equal(WAFFEN.schrot.reichweite, 30);
  assert.deepEqual([WAFFEN.pistole.abfallAb, WAFFEN.gewehr.abfallAb, WAFFEN.schrot.abfallAb], [28.75, 51.75, 20], 'voller Schaden bis zur früheren Reichweite'); assert.equal(WAFFEN.schrot.magazin, 6);
});

test('Fadenkreuz: Kamerastrahl von der Schulter (seitlich versetzt, hinter dem Spieler) trifft genau den angezielten Zombie, nicht seitlich daneben', () => {
  const o = frei(), r = raum(), l = r.lauf.get('s0'); steh(l, o.x, o.z);
  // Zombie schräg vor dem Spieler (2 m rechts, 12 m vor ihm in +z); Kamera 0,6 m rechts und 3,5 m hinter dem Spieler, 1,5 m über dem Boden
  const z = r.zombies.spawn(o.x + 2, o.z + 12, 0); z.steht = true; z.wechsel = 999;
  const gz = welt.gelaende.hoeheAn(z.x, z.z) + 1.1, cam = [o.x + 0.6, welt.gelaende.hoeheAn(o.x, o.z) + 2.2, o.z - 3.5];
  const d = [z.x - cam[0], gz - cam[1], z.z - cam[2]];   // Blickrichtung = Strahl durch die Bildmitte auf die Brust des Zombies
  const res = schiessen(r, 's0', [...cam, ...d, 1, 0], null0);
  assert.equal(res.treffer?.length, 1, 'Treffer');
  assert.equal(res.treffer[0].id, z.id); assert.equal(res.treffer[0].zone, 'rumpf');
  // Der Einschlagpunkt liegt auf der Kamerastrahl-Geraden (kein seitlicher Versatz zum Fadenkreuz)
  const e = res.ergebnisse[0], dl = Math.hypot(...d), t = (e.punkt[2] - cam[2]) / (d[2] / dl);
  assert.ok(Math.abs(cam[0] + d[0] / dl * t - e.punkt[0]) < 0.01 && Math.abs(cam[1] + d[1] / dl * t - e.punkt[1]) < 0.01);
});

// 0.83.1 Fahrzeuge: Wanne auf ganzer Fläche, darüber nur der schmalere Aufbau (Turm/Kabine) – knapp über die Wanne hinweg geht der Schuss vorbei
test('Schuss knapp über ein Fahrzeug: Wanne hält, Aufbau hält, daneben vorbei', async () => {
  const { Hindernisse } = await import('../gemeinsam/hindernisse.mjs');
  const { schiesse } = await import('../gemeinsam/schuss.mjs');
  const flach = { hoeheAn: () => 0, terrainAn: () => 0 }, hind = new Hindernisse([{ x: 0, z: 10, w: 0, l: 7, b: 3.6, h: 3 }]);
  const k = { hind, strahl: () => 1, baeume: [], staemme: [] }, s = (x, y) => schiesse({ o: [x, y, 0], d: [0, 0, 1], auge: [x, y, 0], reichweite: 30, kollision: k, gelaende: flach }).art;
  assert.equal(s(0, 1), 'auto', 'Wanne');
  assert.equal(s(0, 2.5), 'auto', 'Turm in der Mitte');
  assert.equal(s(1.6, 2.5), 'nichts', 'über die Wannenkante neben dem Turm');
  assert.equal(s(0, 3.2), 'nichts', 'über das Dach');
});

// 0.55.0 Handgranate und Molotow (server/granaten.mjs): Wurf verbraucht den Gegenstand, Granate explodiert nach dem Zünder und trifft eine Gruppe, Molotow brennt weiter
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { welt, offenerPlatz } from './hilfe.mjs';
import { ausOptionen } from '../server/einstellungen.mjs';
import { ZombieSystem } from '../server/zombies.mjs';
import { GranatSystem } from '../server/granaten.mjs';
import { GRANATE, MOLOTOW } from '../gemeinsam/granaten.mjs';

function raum() {
  const einst = ausOptionen({ zombies_grund: 0, zombies_je_spieler: 0, horde_je_spieler: 0 });
  const r = { welt, einst, zombies: new ZombieSystem({ welt, einst }), lauf: new Map(), nachrichten: [], schaden: [] };
  r.zombies.nachschubAn = false; r.broadcast = (a, d) => r.nachrichten.push([a, d]); r.spielerGetroffen = (id, m) => r.schaden.push([id, m]);
  const o = offenerPlatz(40), bestand = { granate: 1, molotow: 1 };
  r.lauf.set('a', { x: o.x, z: o.z, ebene: 0, w: {}, inv: { zaehle: i => bestand[i], entferne: (i, n) => { bestand[i] -= n; } } });
  r.g = new GranatSystem(r); r.o = o; r.bestand = bestand; return r;
}
const sim = (r, s) => { for (let i = 0; i < Math.round(s / 0.05); i++) r.g.schritt(0.05); };

test('Granate: Wurf verbraucht eine, Explosion nach dem Zünder tötet die Zombies am Ziel; ohne Vorrat kein Wurf', () => {
  const r = raum(), g = r.g.werfen('a', [0, 0, 0.1, 1]); assert.ok(g); assert.equal(r.bestand.granate, 0);
  r.g.zeit = 10; assert.equal(r.g.werfen('a', [0, 0, 0.1, 1]), null, 'keine mehr');
  sim(r, GRANATE.zuender - 0.2); assert.equal(r.g.liste.length, 1);
  const z = r.zombies.spawn(g.x, g.z + 1); sim(r, 0.4);
  assert.equal(r.g.liste.length, 0); assert.ok(z.tot, 'Zombie neben der Granate'); assert.ok(r.nachrichten.some(([a]) => a === 'ge'));
  assert.equal(r.schaden.length, 0, 'der Werfer steht weit genug weg');
});

test('Molotow: zerplatzt beim Aufprall, die Fläche brennt weiter und trifft auch den, der hineinläuft', () => {
  const r = raum(); r.g.werfen('a', [1, 0, 0, 1]); sim(r, 2);
  assert.equal(r.g.liste.length, 0, 'zerplatzt'); assert.equal(r.g.braende.length, 1);
  const b = r.g.braende[0], z = r.zombies.spawn(b.x, b.z), lp = z.lp; sim(r, 1);
  assert.ok(z.lp < lp || z.tot);
  const l = r.lauf.get('a'); l.x = b.x; l.z = b.z; sim(r, 1); assert.ok(r.schaden.length > 0, 'Feuer verletzt auch Spieler');
  sim(r, MOLOTOW.dauer); assert.equal(r.g.braende.length, 0, 'erloschen');
});

test('0.58.0 Molotow: brennt eine Minute und wird langsam weniger', async () => {
  const { brandStaerke, brandRadius } = await import('../gemeinsam/granaten.mjs');
  assert.equal(MOLOTOW.dauer, 60); assert.equal(brandStaerke(0), 1); assert.equal(brandStaerke(MOLOTOW.voll), 1);
  for (let t = MOLOTOW.voll + 5; t <= 60; t += 5) assert.ok(brandStaerke(t) < brandStaerke(t - 5));
  assert.ok(brandRadius(59) < MOLOTOW.radius * 0.5 && brandRadius(59) > 1);
});

test('1.0 Granate: fliegt über eine niedrige Garage hinweg, prallt an einer hohen Wand ab und bleibt auf einem flachen Dach liegen', async () => {
  const { Kollision } = await import('../gemeinsam/kollision.mjs');
  const { abwurf, flug } = await import('../gemeinsam/granaten.mjs');
  const gel = { hoeheAn: () => 0 };
  const werfen = (top, d = [0, 0.45, 0.89]) => {   // Garage 6 × 3 m, 8 m vor dem Werfer
    const k = new Kollision([[[-3, 8], [3, 8], [3, 11], [-3, 11]]], 500); k.setzeHoehen([top]);
    const n = Math.hypot(...d), g = abwurf('granate', 0, 0, 0, d.map(c => c / n));
    for (let t = 0; t < 3; t += 0.02) flug(g, 0.02, k, gel);
    return g;
  };
  const tief = werfen(2.6); assert.ok(tief.z > 11, 'über die Garage hinweg, nicht zurück (z ' + tief.z.toFixed(1) + ')');
  const hoch = werfen(40); assert.ok(hoch.z < 8, 'an der Hochhauswand abgeprallt');
  const dach = werfen(2.6, [0, 0.05, 1]); assert.ok(dach.z < 8, 'flach geworfen trifft sie die Garagenwand');
  const k = new Kollision([[[-30, 8], [30, 8], [30, 60], [-30, 60]]], 500); k.setzeHoehen([2.6]);
  const g = abwurf('granate', 0, 0, 0, [0, 0.5, 0.866]); for (let t = 0; t < 6; t += 0.02) flug(g, 0.02, k, gel);
  assert.ok(g.z > 8 && Math.abs(g.y - 2.65) < 0.01, 'liegt auf dem großen Flachdach (y ' + g.y.toFixed(2) + ')');
});

test('11.12. Soldatengranaten: nie auf Eigene (auch Spieler), höchstens 3 m neben dem Ziel, BW-Granaten schonen BW-Spieler', () => {
  const r = raum(), o = r.o, l = r.lauf.get('a'); l.seite = 'bw'; l.x = o.x + 60; l.z = o.z;
  const werfer = { x: o.x, z: o.z, ebene: 0, seite: 'bw', soldat: true }, ziel = { x: o.x + 20, z: o.z };
  assert.ok(r.g.feindWurf(werfer, ziel), 'Ziel frei: geworfen');
  const g = r.g.liste.at(-1), land = r.g.landung(g); assert.ok(Math.hypot(land.x - ziel.x, land.z - ziel.z) <= 3, 'höchstens 3 m daneben');
  l.x = ziel.x + 4; l.z = ziel.z; assert.equal(r.g.feindWurf(werfer, ziel), false, 'BW-Spieler am Landepunkt: kein Wurf');
  assert.equal(r.g.feindWurf({ ...werfer, seite: 'n' }, ziel), true, 'der Feind wirft trotzdem');
  r.g.liste.length = 0; r.schaden.length = 0;
  r.g.flaeche({ x: l.x, z: l.z, ebene: 0, feind: true, seite: 'bw' }, 6.5, () => 0, () => 50, {}); assert.equal(r.schaden.length, 0, 'BW-Granate schont BW-Spieler');
  r.g.flaeche({ x: l.x, z: l.z, ebene: 0, feind: true, seite: 'n' }, 6.5, () => 0, () => 50, {}); assert.equal(r.schaden.length, 1, 'Feindgranate trifft');
  assert.equal(r.g.feindWurf(werfer, { x: o.x + 70, z: o.z }), false, '70 m: zu weit, kein Wurf');
});

test('16.12. Gregor: keine Handgranate neben den eigenen Panzer; Wrack, Feindpanzer und Zivilautos zählen nicht', async () => {
  const { KriegsWaffen, ...rest } = await import('../server/kriegswaffen.mjs'), K = KriegsWaffen ?? Object.values(rest).find(v => typeof v === 'function' && v.prototype?.seiteVon);
  const r = raum(), o = r.o, werfer = { x: o.x, z: o.z, ebene: 0, seite: 'bw', soldat: true }, ziel = { x: o.x + 20, z: o.z }, leo = { art: 'leopard', x: ziel.x + 9, z: ziel.z, w: Math.PI / 2, kl: 7.7, kv: -1, b: 3.7, insassen: [] };
  r.kriegswaffen = { raum: r, fahrzeuge: () => [{ g: leo, f: leo }], istPanzer: K.prototype.istPanzer, seiteVon: K.prototype.seiteVon };
  assert.equal(r.g.feindWurf(werfer, ziel), false, 'eigener Leopard 9 m daneben: kein Wurf');
  assert.equal(r.g.feindWurf({ ...werfer, seite: 'n' }, ziel), true, 'der Feind wirft auf den Leopard');
  leo.kolonne = { K: { seite: 'n' } }; assert.equal(r.g.feindWurf(werfer, ziel), true, 'vom Feind besetzt: Wurf'); delete leo.kolonne;
  leo.platt = true; assert.equal(r.g.feindWurf(werfer, ziel), true, 'Wrack: Wurf'); delete leo.platt;
  leo.art = 'golf'; assert.equal(r.g.feindWurf(werfer, ziel), true, 'Zivilauto: Wurf');
  leo.art = 'leopard'; leo.x = ziel.x + 40; assert.equal(r.g.feindWurf(werfer, ziel), true, 'weit weg: Wurf');
});

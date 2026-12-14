// Grabenkampf-Ausbildung (gemeinsam/grabenkampf.mjs, server/grabenkampf.mjs): Routen im Graben, G1 mit Hintermann und Pappkameraden,
// G3 2 gegen 2 mit Bots und Duellsimulator (Treffer = ausgeschieden, kein Schaden) im echten Schießstand-Raum
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { Client } from '@colyseus/sdk';
import { matchMaker } from '@colyseus/core';
import { starte } from '../server/index.mjs';
import { freierPort, bis } from './hilfe.mjs';
import { ROUTE_HAUPT, ROUTE_AST, ROUTE_RUECK, routeLaenge, routePunkt, routeS, routeEcken, G1_PLAETZE, g1Bilder, g3Lage, gkFrei, GK_START, GRABEN_TAFEL } from '../gemeinsam/grabenkampf.mjs';

test('Routen: Längen, Punkte, Projektion, Ecken', () => {
  const L = routeLaenge(ROUTE_HAUPT);
  assert.ok(Math.abs(L - 31) < 0.01, 'Hauptgraben 3,5 + 4 × 6 + 3,5 m: ' + L);
  assert.ok(Math.abs(routeLaenge(ROUTE_RUECK) - L) < 1e-9);
  assert.equal(routeEcken(ROUTE_HAUPT).length, 5);
  for (const s of [0, 4, 10.2, 17, 30]) { const [e, q] = routePunkt(ROUTE_HAUPT, s), o = routeS(ROUTE_HAUPT, e, q); assert.ok(Math.abs(o.s - s) < 1e-6 && o.d < 1e-6, `s ${s}`); }
  assert.deepEqual(ROUTE_AST.at(-1), ROUTE_HAUPT[0], 'Verbindungsgraben führt zum Eingang A');
  assert.ok(gkFrei(1, 0) && !gkFrei(2, 0) && gkFrei(3, 2) && !gkFrei(4, 3));
  assert.equal(g3Lage({ b1: true, b2: true }, 'a'), 'sieg'); assert.equal(g3Lage({ a1: true, a2: true }, 'a'), 'niederlage'); assert.equal(g3Lage({ a1: true, b1: true }, 'a'), null);
  { const b = g1Bilder(); assert.equal(b.length, G1_PLAETZE.length); assert.ok(b.every(x => x === 'feind'), '13.12.: nur Feinde, keine Zivilisten'); }
});

let server, st, sr, nachrichten = [];
before(async () => {
  const port = await freierPort();
  server = await starte({ port, leise: true, optionen: { zombies_grund: 0, zombies_je_spieler: 0, horde_je_spieler: 0, menschen: 0, schiessstand: { an: true } } });
  st = await new Client(`http://127.0.0.1:${port}`).joinOrCreate('schiessstand', { name: 'Grabler' });
  st.onMessage('*', (art, d) => nachrichten.push([art, d]));
  await bis(() => st.state?.spieler?.has(st.sessionId));
  sr = matchMaker.getLocalRoomById(st.roomId);
});
after(async () => { await st?.leave().catch(() => {}); await server.gracefullyShutdown(false).catch(() => {}); });
const letzte = art => nachrichten.filter(([a]) => a === art).at(-1)?.[1];
const ereignisse = art => nachrichten.filter(([a, d]) => a === 'gkEreignis' && d?.art === art).map(([, d]) => d);

test('Pappkameraden stehen im Graben, Plätze liegen im Graben', () => {
  const G = sr.welt.gelaende.graben; assert.ok(G, 'Graben eingebaut');
  for (const pl of G1_PLAETZE) { const [x, z] = G.welt(pl.e, pl.q); assert.ok(G.drin(x, z), `Platz ${pl.e.toFixed(1)}/${pl.q.toFixed(1)} im Graben`); }
  for (const p of ['a1', 'b1', 'b2']) { const [x, z] = G.welt(...GK_START[p]); assert.ok(!G.drin(x, z), `${p} draußen am Eingang`); }
});

test('Nischen (13.12.): von der Grabenmitte ohne Stufe hinein, drinnen gedeckt, in der Grabenmitte nicht', async () => {
  const { NISCHEN } = await import('../gemeinsam/graben.mjs');
  const G = sr.welt.gelaende.graben;
  for (const k of NISCHEN) {
    const [ke, kq] = [k.e - k.n[0] * 0.6, k.q - k.n[1] * 0.6];   // Punkt auf der Grabenmitte vor der Nische
    for (let i = 0; i <= 10; i++) { const a = i / 10 * 0.6, [x, z] = G.welt(ke + k.n[0] * a, kq + k.n[1] * a); assert.ok(!G.blockiert(x, z, 0.3), `Nische ${k.e.toFixed(1)}: bei ${a.toFixed(2)} m blockiert`); }
    const h0 = G.hoehe(...G.welt(ke, kq)), h1 = G.hoehe(...G.welt(k.e, k.q)); assert.ok(Math.abs(h1 - h0) < 0.3, `Nischenboden auf Sohlenhöhe (${(h1 - h0).toFixed(2)} m)`);
    assert.ok(G.gedeckt(...G.welt(k.e, k.q)), 'in der Nische gedeckt'); assert.ok(!G.gedeckt(...G.welt(ke, kq)), 'Grabenmitte davor nicht gedeckt');
  }
});

test('G1: Menü an der Tafel, Hintermann folgt mit Hand auf der Schulter, Pappkameraden in der Tiefe', async () => {
  const G = sr.welt.gelaende.graben, l = sr.lauf.get(st.sessionId), [tx, tz] = G.welt(GRABEN_TAFEL.e, GRABEN_TAFEL.q);
  Object.assign(l, { x: tx + 1, z: tz, ebene: 0 });
  st.send('gkMenue'); await bis(() => letzte('gkMenue'));
  assert.deepEqual(letzte('gkMenue').stufen.map(s => s.frei), [true, false, false]);
  st.send('gkStart', 1); await bis(() => letzte('gk')?.phase === 'erklaerung');
  st.send('gkLos'); await bis(() => letzte('gk')?.phase === 'drill');
  const r = sr.gk.r, hm = sr.lauf.get(r.plaetze.get('a2').sid);
  assert.ok(hm?.gk === 'a2' && hm.bot, 'Hintermann ist ein Bot der Übung');
  const sch = sr.dummies.liste.filter(d => d.gruppe === 'gk' && !d.weg);
  assert.equal(sch.length, G1_PLAETZE.length);
  assert.ok(sch.filter(d => d.y < sr.welt.gelaende.terrainAn(d.x, d.z) - 1).length >= 4, 'Scheiben in Nischen und Kampfständen unten im Graben (die übrigen auf den Rampen)');
  // Spieler steht im Graben bei s = 10 (nach dem ersten Knick): der Hintermann kommt nach und legt die Hand auf
  const [e, q] = routePunkt(ROUTE_HAUPT, 10), [x, z] = G.welt(e, q); Object.assign(l, { x, z });
  await bis(() => hm.gkSchulter && routeS(ROUTE_HAUPT, ...G.lokal(hm.x, hm.z)).s > 8.8, 12000);
  const [he, hq] = G.lokal(hm.x, hm.z), o = routeS(ROUTE_HAUPT, he, hq);
  assert.ok(o.d < 0.3 && o.s > 8.6 && o.s < 9.8, `hinter dem Spieler im Graben: s ${o.s.toFixed(2)} d ${o.d.toFixed(2)}`);
  assert.ok(G.drin(hm.x, hm.z));
  st.send('gkZu'); await bis(() => !sr.gk.r);
  assert.ok(!sr.lauf.has(hm.sid ?? r.plaetze.get('a2')?.sid ?? 'x'), 'Bot entfernt');
  assert.ok(!sr.dummies.liste.some(d => d.gruppe === 'gk' && !d.weg), 'Scheiben weg');
});

test('G1 (13.12.): von der Handgranate umgeworfene Feinde zählen, Brandl nennt den Ort des stehen gelassenen; „Zurück zur Tafel“ geht auch vom Ausgang', async () => {
  const G = sr.welt.gelaende.graben, l = sr.lauf.get(st.sessionId), [tx, tz] = G.welt(GRABEN_TAFEL.e, GRABEN_TAFEL.q);
  Object.assign(l, { x: tx + 1, z: tz, ebene: 0 });
  st.send('gkStart', 1); await bis(() => letzte('gk')?.phase === 'erklaerung');
  st.send('gkLos'); await bis(() => letzte('gk')?.phase === 'drill');
  const sch = sr.gk.gkScheiben(); assert.equal(sch.length, G1_PLAETZE.length); assert.ok(sch.every(d => d.bild === 'feind'), 'keine Zivilisten');
  sch.forEach((d, i) => { if (i !== 2) { d.liegt = 0.5; d.aufBei = Infinity; sr.gk.scheibe(d, null); } });   // alle bis auf den im Verbindungsgraben „gesprengt“
  assert.equal(sr.gk.r.u.treffer, G1_PLAETZE.length - 1);
  const [e, q] = routePunkt(ROUTE_HAUPT, routeLaenge(ROUTE_HAUPT) - 0.5), [x, z] = G.welt(e, q); Object.assign(l, { x, z });
  await bis(() => letzte('gk')?.phase === 'nochmal', 8000);
  assert.equal(letzte('gk').fehler, 'feind'); assert.equal(letzte('gk').ort, 2, 'Ort: Verbindungsgraben');
  assert.ok(Math.hypot(l.x - tx, l.z - tz) > 10, 'Spieler steht weit weg von der Tafel');
  const n = nachrichten.length; st.send('gkMenue'); await bis(() => nachrichten.slice(n).some(([a]) => a === 'gkMenue'));
  assert.ok(!sr.gk.r, 'Übung beendet, Menü an der Tafel');
  st.send('gkStart', 1); await bis(() => sr.gk.r?.phase === 'erklaerung');   // „Nochmal“ von dort aus geht auch
  st.send('gkZu'); await bis(() => !sr.gk.r);
});

test('G3: 2 gegen 2 mit Bots, Treffer = ausgeschieden ohne Schaden', async () => {
  const G = sr.welt.gelaende.graben, l = sr.lauf.get(st.sessionId), [tx, tz] = G.welt(GRABEN_TAFEL.e, GRABEN_TAFEL.q);
  l.su = true; Object.assign(l, { x: tx + 1, z: tz, ebene: 0 });
  st.send('gkStart', 3); await bis(() => letzte('gk')?.stufe === 3);
  st.send('gkLos'); await bis(() => letzte('gk')?.phase === 'aufstellen');
  const [ax, az] = G.welt(...GK_START.a1); Object.assign(l, { x: ax, z: az });
  sr.gk.r.t = 100;   // Aufstellzeit überspringen
  await bis(() => letzte('gk')?.phase === 'kampf');
  const r = sr.gk.r; assert.equal(r.plaetze.size, 4);
  for (const p of ['a2', 'b1', 'b2']) { const b = sr.lauf.get(r.plaetze.get(p).sid); assert.ok(b.bot && b.gk === p); assert.equal(b.seite, p[0] === 'a' ? (l.seite ?? 'bw') : (l.seite === 'n' ? 'bw' : 'n')); }
  const lp = l.lp;
  // Spieler geht in den Graben bis zum ersten Knick und wartet dort; die Gegner kommen
  const [e, q] = routePunkt(ROUTE_HAUPT, 6), [x, z] = G.welt(e, q); Object.assign(l, { x, z });
  await bis(() => ereignisse('aus').length > 0, 60000);
  const a = ereignisse('aus')[0]; console.log('aus', a, 'nach', sr.gk.r?.t?.toFixed(1), 's');
  assert.ok(['a1', 'a2', 'b1', 'b2'].includes(a.platz));
  assert.equal(l.lp, lp, 'kein Schaden');
  const b = sr.lauf.get(r.plaetze.get(a.platz)?.sid);
  if (b) assert.ok(b.gkAus || sr.gk.r?.phase !== 'kampf');
  st.send('gkZu'); await bis(() => !sr.gk.r);
  assert.ok(![...sr.lauf.values()].some(x => x.gk), 'alle Grabenbots entfernt');
});

test('G2: Drohne kommt, unter dem Netz gedeckt zählt', async () => {
  const G = sr.welt.gelaende.graben, l = sr.lauf.get(st.sessionId), [tx, tz] = G.welt(GRABEN_TAFEL.e, GRABEN_TAFEL.q);
  l.su = true; Object.assign(l, { x: tx + 1, z: tz, ebene: 0 });
  st.send('gkStart', 2); await bis(() => letzte('gk')?.stufe === 2 && letzte('gk')?.phase === 'erklaerung');
  st.send('gkLos'); await bis(() => letzte('gk')?.phase === 'drill');
  const [e, q] = routePunkt(ROUTE_HAUPT, 18.5), [x, z] = G.welt(e, q); Object.assign(l, { x, z });   // unter der Decke
  assert.ok(G.gedeckt(x, z), 'Abschnitt 3 ist abgedeckt');
  sr.gk.r.drohneAb = 0;
  await bis(() => ereignisse('drohne').length > 0, 4000);
  assert.ok(ereignisse('drohne')[0].ruf, 'die erste ruft Brandl an');
  await bis(() => ereignisse('drohneEnde').length > 0, 12000);
  assert.equal(ereignisse('drohneEnde')[0].ok, true);
  assert.equal(sr.gk.r.u.gedeckt, 1);
  st.send('gkZu'); await bis(() => !sr.gk.r);
});

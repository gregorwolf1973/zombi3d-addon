// 11.12. Schießstand an der B11: freigeschnittene Bahn (Bäume nur in der Stand-Welt gefällt), Zielpanzer auf 100–400 m, fahren, schießen zurück (schaltbar).
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { Client } from '@colyseus/sdk';
import { matchMaker } from '@colyseus/core';
import { starte } from '../server/index.mjs';
import { SpielRaum } from '../server/raum.mjs';
import { STAND_SICHT, standMelden } from '../server/schiessstand.mjs';
import { WAFFEN } from '../gemeinsam/waffen.mjs';
import { freierPort, bis } from './hilfe.mjs';

let server, st, sr, nachrichten = [];
before(async () => {
  const port = await freierPort();
  server = await starte({ port, leise: true, optionen: { zombies_grund: 0, zombies_je_spieler: 0, horde_je_spieler: 0, spielart: 'gefecht', schiessstand: { an: true } } });
  st = await new Client(`http://127.0.0.1:${port}`).joinOrCreate('schiessstand', { name: 'Schütze' });
  st.onMessage('*', (art, d) => nachrichten.push([art, d]));
  await bis(() => st.state?.spieler?.has(st.sessionId));
  sr = matchMaker.getLocalRoomById(st.roomId);
});
after(async () => { await st?.leave().catch(() => {}); await server.gracefullyShutdown(false).catch(() => {}); });
const su = async m => { const n = nachrichten.length; st.send('su', m); await bis(() => nachrichten.slice(n).some(([a]) => a === 'su')); return nachrichten.slice(n).filter(([a]) => a === 'meldung').map(([, d]) => d)[0]; };
const abstand = g => { const B = sr.welt.standBahn; return (g.x - B.x) * B.ux + (g.z - B.z) * B.uz; };

test('Bahn: Bäume nur in der Stand-Welt gefällt, Spielwelt unberührt', () => {
  const k = sr.welt.standBaeume.map(([i]) => i);
  assert.ok(k.length > 20, `${k.length} Bäume in der Bahn`);
  assert.ok(k.every(i => sr.welt.kollision.baumWeg[i]), 'im Stand gefällt');
  assert.ok(k.every(i => !SpielRaum.welt.kollision.baumWeg[i]), 'im Spiel stehen sie');
  assert.equal(sr.kolonnen.sichtM, STAND_SICHT);
});

test('Zielpanzer auf 400 m frontal, 300 m quer fahrend, 200 m anrollend; aufräumen', async () => {
  sr.standFeuer = false;
  assert.match(await su({ befehl: 'standziel', art: 't80', abstand: 400, haltung: 'frontal' }), /400 m/);
  const [a] = sr.standZiele; assert.ok(Math.abs(abstand(a.g) - 400) < 1, 'auf der Bahn in 400 m');
  await su({ befehl: 'standziel', art: 'btr82', abstand: 300, haltung: 'quer' });
  await su({ befehl: 'standziel', art: 't80', abstand: 200, haltung: 'anfahrt' });
  const q = sr.standZiele[1].g, x0 = q.x, z0 = q.z, f = sr.standZiele[2].g;
  await bis(() => Math.hypot(q.x - x0, q.z - z0) > 5 && abstand(f) < 190, 4000);
  assert.match(await su({ befehl: 'aufraeumen' }), /3 Zielpanzer/); assert.equal(sr.standZiele.length, 0);
});

test('Zielpanzer schießt auf 380 m zurück; Schalter aus → nicht', async () => {
  const l = sr.lauf.get(st.sessionId), B = sr.welt.standBahn; Object.assign(l, { x: B.x, z: B.z, ebene: 0, lp: 100 }); l.queue.length = 0;
  await su({ befehl: 'standfeuer' }); assert.equal(sr.standFeuer, true);
  let n = 0; const alt = sr.kolonnen.schuss.bind(sr.kolonnen); sr.kolonnen.schuss = (...a) => { n++; return alt(...a); };
  await su({ befehl: 'standziel', art: 't80', abstand: 400, haltung: 'anfahrt' });
  await bis(() => n > 0, 20000);
  await su({ befehl: 'standfeuer' }); const m = n; await new Promise(r => setTimeout(r, 2500)); assert.equal(n, m, 'aus: kein Schuss mehr');
});

test('Podeste (12.12. entfernt, Code bleibt): Höhe nur im Stand, Geländer halten auf, Rampe führt hinauf', () => {
  const b = sr.welt.gelaende.buehne, g = sr.welt.gelaende, k = sr.welt.kollision; assert.ok(b, 'Bühne eingebaut'); assert.ok(!SpielRaum.welt.gelaende.buehne, 'nicht im Spiel');
  for (const p of b.podeste) {
    const [x, z] = b.welt((b.e0 + b.e1) / 2, p.q);
    assert.ok(Math.abs(g.hoeheAn(x, z) - g.terrainAn(x, z) - p.h) < 0.05, `Deck ${p.h} m`);
    assert.equal(k.blockiert(x, z, 0.3), false, 'auf dem Deck frei');
    const [rx, rz] = b.welt(b.e0 - p.lang / 2, p.q), hr = g.hoeheAn(rx, rz) - g.terrainAn(rx, rz);
    assert.ok(hr > p.h * 0.3 && hr < p.h * 0.7, `Rampe halb oben (${hr.toFixed(2)} m)`); assert.equal(k.blockiert(rx, rz, 0.3), false, 'Rampe frei');
    assert.ok(k.blockiert(...b.welt(b.e1 + 0.25, p.q), 0.3), 'Brüstung vorn'); assert.ok(k.blockiert(...b.welt((b.e0 + b.e1) / 2, p.q + 1.75), 0.3), 'Geländer seitlich');
  }
});

test('Tafel: Entfernung, Treffer, wie weit daneben (Gewehr und Rakete)', async () => {
  await su({ befehl: 'aufraeumen' }); sr.standFeuer = false;
  await su({ befehl: 'standziel', art: 't80', abstand: 100, haltung: 'frontal' });
  const id = st.sessionId, l = sr.lauf.get(id), B = sr.welt.standBahn, g = sr.standZiele[0].g, gel = sr.welt.gelaende;
  Object.assign(l, { x: B.x, z: B.z, ebene: 0 });
  const o = [l.x, gel.hoeheAn(l.x, l.z) + 1.5, l.z], c = [g.x, gel.terrainAn(g.x, g.z) + 1.2, g.z], norm = v => { const n = Math.hypot(...v); return v.map(a => a / n); };
  const d = norm(c.map((v, i) => v - o[i])), hx = d[0] / Math.hypot(d[0], d[2]), hz = d[2] / Math.hypot(d[0], d[2]);
  const kv = g.kv ?? 0, hl = (g.kl ?? g.l) / 2, mx = g.x + Math.sin(g.w) * kv, mz = g.z + Math.cos(g.w) * kv, vorn = [mx - hx * (hl - 0.1), c[1], mz - hz * (hl - 0.1)];
  let m = standMelden(sr, id, o, d, vorn, 'auto', null, 300);
  assert.ok(m.ok, m.text); assert.match(m.text, /^T-90 · 10\d m · Treffer (Turm|Wanne) vorn$/);
  const d2 = norm([d[0] - hz * 0.05, d[1], d[2] + hx * 0.05]);   // rechts vorbei (rechts von (hx, hz) ist (−hz, hx))
  m = standMelden(sr, id, o, d2, o.map((v, i) => v + d2[i] * 300), 'nichts', null, 300);
  assert.ok(!m.ok); assert.match(m.text, /daneben: \d,\d m rechts$/);
  m = standMelden(sr, id, o, d, o.map((v, i) => v + d[i] * 60), 'nichts', null, 60); assert.match(m.text, /außer Reichweite \(60 m\)/);
  const n = nachrichten.length;
  sr.kriegswaffen.einschlag({ von: id, luft: false, b: { punkt: vorn, art: 'auto', fz: { g, f: g } }, d, wd: WAFFEN.panzerfaust });
  const rak = ([a, d]) => a === 'standTreffer' && / – /.test(d.text);   // die Tafeln der Aufrufe oben kommen auch noch an
  await bis(() => nachrichten.slice(n).some(rak));
  const t = nachrichten.slice(n).find(rak)[1];
  assert.ok(t.ok, t.text); assert.match(t.text, /^T-90 · 10\d m · Treffer .* vorn – (zerstört|Panzerung \d+ %)$/);
});

test('Alle Wracks entfernen: zerstörte Zielpanzer verschwinden, zerstörte Autos stehen wieder heil', async () => {
  await su({ befehl: 'aufraeumen' }); sr.standFeuer = false;
  await su({ befehl: 'standziel', art: 't80', abstand: 200, haltung: 'frontal' });
  const g = sr.standZiele[0].g; sr.fahr.plattmachen(g, 2); assert.ok(g.platt);
  const auto = sr.fahr.liste.find(f => f.nr === undefined && !f.wrack && f.x < 1e5 && !f.platt && sr.welt.autos?.[f.k]);
  sr.fahr.plattmachen(auto, 2); assert.ok(auto.platt, 'Auto ausgebrannt');
  assert.match(await su({ befehl: 'wrackweg' }), /Wracks entfernt/);
  assert.ok(g.x > 1e5 && !sr.fahr.aktiv.has(g), 'Zielpanzer weg'); assert.equal(sr.standZiele.length, 0);
  assert.ok(sr.fahr.liste.every(f => !f.platt || f.x > 1e5), 'kein Wrack mehr');
  const a = sr.welt.autos[auto.k]; assert.ok(!auto.platt && Math.hypot(auto.x - a.x, auto.z - a.z) < 0.01, 'Auto heil an seinem Platz');
  assert.equal(sr.welt.kollision.hind.liste[auto.k].platt, false);
});

test('Rakete auf fahrenden Panzer: genau draufgehalten vorbei, mit Vorhalt getroffen', async () => {
  await su({ befehl: 'aufraeumen' }); sr.standFeuer = false;
  await su({ befehl: 'standziel', art: 't80', abstand: 150, haltung: 'quer' });
  const g = sr.standZiele[0].g, B = sr.welt.standBahn, gel = sr.welt.gelaende, kw = sr.kriegswaffen, wd = WAFFEN.panzerfaust;
  await bis(() => Math.abs(g.v ?? 0) > 3, 5000); assert.ok(Math.abs(g.v) > 3, 'fährt');
  const start = [B.x, gel.hoeheAn(B.x, B.z) + 1.5, B.z], norm = v => { const n = Math.hypot(...v); return v.map(a => a / n); };
  const kv = g.kv ?? 0, mx = g.x + Math.sin(g.w) * kv, mz = g.z + Math.cos(g.w) * kv, mitte = [mx, gel.terrainAn(mx, mz) + 1.2, mz];
  const t = Math.hypot(mx - B.x, mz - B.z) / wd.rakete.tempo, vor = [mx + Math.sin(g.w) * g.v * t, mitte[1], mz + Math.cos(g.w) * g.v * t];
  const drauf = kw.feuern(null, start, start, norm(mitte.map((c, i) => c - start[i])), wd), vorhalt = kw.feuern(null, start, start, norm(vor.map((c, i) => c - start[i])), wd);
  kw.raketen = kw.raketen.filter(r => r !== drauf && r !== vorhalt);
  assert.ok(!drauf.b.fz, `genau drauf: vorbei (${drauf.b.art})`);
  assert.equal(vorhalt.b.fz?.g, g, 'mit Vorhalt: Treffer');
});

// Paket 4: Übungshaus (Häuserkampf) – Wände, Türen, Fenster in der Kollision; im echten Stand: Haus säubern mit „Raum frei“, Raum mit Handgranate (echter Wurf)
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { Client } from '@colyseus/sdk';
import { matchMaker } from '@colyseus/core';
import { starte } from '../server/index.mjs';
import { freierPort, bis } from './hilfe.mjs';
import { uhAufstellung, uhPunkt, uhBlockiert, uhStrahl, raumAn, imHaus } from '../gemeinsam/uebungshaus.mjs';

test('Grundriss: Türen frei, Wände und Fenster versperren, Schüsse durch Öffnungen und über das Dach', () => {
  const m = { x: 0, z: 0 }, ux = -0.383, uz = -0.924, H = uhAufstellung(m, ux, uz, () => 10), P = (u, v) => uhPunkt(m, ux, uz, u, v);
  const tuer = P(6, 0), wand = P(4, 0), fenster = P(2.2, 0);
  assert.ok(!uhBlockiert(H, tuer.x, tuer.z, 0.35), 'Haustür frei');
  assert.ok(uhBlockiert(H, wand.x, wand.z, 0.35), 'Wand');
  assert.ok(uhBlockiert(H, fenster.x, fenster.z, 0.35), 'Fenster: nicht hindurchlaufen');
  const vor = (u) => P(u, -5), rein = u => P(u, 2);
  const s = (a, b, h0, h1) => uhStrahl(H, a.x, a.z, b.x, b.z, h0 == null ? null : [10 + h0, 10 + h1]);
  assert.equal(s(vor(2.2), rein(2.2), 1.5, 1.5), 1, 'Schuss durchs Fenster');
  assert.ok(s(vor(2.2), rein(2.2), 0.5, 0.5) < 1, 'unter dem Fenster: Brüstung');
  assert.ok(s(vor(3.5), rein(3.5), 1.5, 1.5) < 1, 'Wand');
  assert.equal(s(vor(3.5), rein(3.5), 5, 5), 1, 'über das Dach');
  assert.equal(s(vor(6), rein(6), 1.0, 1.0), 1, 'durch die Tür');
  assert.equal(s(vor(2.2), rein(2.2)), 1, 'Sicht durchs Fenster (ohne Höhe)');
  assert.ok(s(vor(3.5), rein(3.5)) < 1, 'Sicht: Wand');
  assert.equal(raumAn(H, P(1, 1).x, P(1, 1).z), 1); assert.equal(raumAn(H, P(6, 4).x, P(6, 4).z), 0); assert.equal(raumAn(H, P(10, 7).x, P(10, 7).z), 4);
  assert.ok(imHaus(H, P(6, 4).x, P(6, 4).z) && !imHaus(H, vor(6).x, vor(6).z));
});

let server, st, sr, nachrichten = [];
before(async () => {
  const port = await freierPort();
  server = await starte({ port, leise: true, optionen: { zombies_grund: 0, zombies_je_spieler: 0, horde_je_spieler: 0, menschen: 0, schiessstand: { an: true } } });
  st = await new Client(`http://127.0.0.1:${port}`).joinOrCreate('schiessstand', { name: 'Stürmer' });
  st.onMessage('*', (art, d) => nachrichten.push([art, d]));
  await bis(() => st.state?.spieler?.has(st.sessionId));
  sr = matchMaker.getLocalRoomById(st.roomId);
});
after(async () => { await st?.leave().catch(() => {}); await server.gracefullyShutdown(false).catch(() => {}); });
const letzte = art => nachrichten.filter(([a]) => a === art).at(-1)?.[1];
const rufe = () => nachrichten.filter(([a]) => a === 'stRuf').map(([, d]) => d);
const warte = ms => new Promise(r => setTimeout(r, ms));
const P = (u, v) => { const w = sr.welt; return uhPunkt(w.standMitte, w.standBahn.ux, w.standBahn.uz, u, v); };
async function lektion(id) {
  const H = sr.welt.standUh, l = sr.lauf.get(st.sessionId);
  Object.assign(l, { x: H.tafel.x + 1, z: H.tafel.z, ebene: 0 });
  st.send('stMenue'); await bis(() => letzte('stMenue')?.platz === 'hk');
  st.send('stStart', id); await bis(() => letzte('st')?.id === id && letzte('st')?.phase === 'erklaerung');
  st.send('stLos'); await bis(() => letzte('st')?.id === id && letzte('st')?.phase === 'uebung');
  return { H, l };
}

test('im Stand: Haus steht frei, Wände in der Kollision, Scheiben aufgestellt', () => {
  const w = sr.welt, H = w.standUh, k = w.kollision;
  assert.ok(H?.stuecke?.length, 'Aufstellung');
  assert.ok(k.blockiert(P(3.5, 0).x, P(3.5, 0).z, 0.35), 'Außenwand'); assert.ok(!k.blockiert(P(6, 0).x, P(6, 0).z, 0.35), 'Tür');
  for (let u = 0.6; u < 12; u += 0.8) for (let v = 0.6; v < 9; v += 0.8) { const p = P(u, v); assert.ok(!k.baumTrifft(p.x, p.z, 0.3, false, false) && !k.buschTrifft(p.x, p.z, 0.3, false), 'kein Baum, kein Busch im Haus'); }
  assert.ok(!k.blockiert(H.tafel.x, H.tafel.z, 0.5) && !k.blockiert(H.lehrer.x, H.lehrer.z, 0.5), 'Tafel frei');
  assert.equal(sr.dummies.liste.filter(d => d.gruppe === 'hk').length, H.scheiben.length);
  assert.ok(letzte('stand')?.uh?.waende, 'Client bekommt das Haus');
});

test('Haus säubern: nicht frei melden, Feind getroffen, alle Räume frei; 14.12. keine Zivilisten', async () => {
  const { l } = await lektion('hk_haus');
  assert.ok(sr.dummies.liste.filter(d => d.gruppe === 'hk').every(d => d.bild === 'feind'), 'nur Feinde im Übungshaus');
  Object.assign(l, { x: P(2.5, 2.5).x, z: P(2.5, 2.5).z }); st.send('stMelden'); await bis(() => rufe().at(-1) === 'nicht_frei');
  // Schuss auf die Scheibe in der Mitte von Raum 1 (früher Zivilist; über das Dummy-System wie raum.standSchuss)
  const ziel = sr.dummies.liste.find(d => d.gruppe === 'hk' && d.raum === 1 && Math.hypot(d.x - P(3.6, 3.7).x, d.z - P(3.6, 3.7).z) < 0.5), g = sr.welt.gelaende, y = g.terrainAn(ziel.x, ziel.z) + 1.3;
  const o = [l.x, y, l.z], dd = [ziel.x - l.x, 0, ziel.z - l.z], n = Math.hypot(...dd);
  const m = sr.dummies.schuss(o, dd.map(c => c / n), { art: 'nichts' }, { reichweite: 50 }, st.sessionId);
  assert.ok(m && m.ok && /Feind/.test(m.text), JSON.stringify(m));
  assert.notEqual(ziel.liegt, null, 'Pappkamerad klappt um');
  for (const d of sr.dummies.liste) if (d.gruppe === 'hk' && d.bild === 'feind') Object.assign(d, { liegt: 0, aufBei: Infinity });   // alle Feinde getroffen
  for (const [u, v] of [[2.5, 2.5], [2.5, 7], [6, 4], [10, 2.5], [10, 7]]) { Object.assign(l, { x: P(u, v).x, z: P(u, v).z }); st.send('stMelden'); await warte(120); }
  await bis(() => letzte('st')?.phase === 'fragen');
  const e = letzte('st').ergebnis; assert.ok(e, JSON.stringify(letzte('st'))); assert.equal(e.e, 'fehler'); assert.equal(e.fehler, 1); assert.equal(e.zivil, undefined);
  assert.ok(!rufe().includes('zivil'));
});

test('Raum mit Handgranate: entsichern, echter Wurf durch die Tür in Raum 2, rein, Raum frei', async () => {
  const { l } = await lektion('hk_granate');
  const S = P(5.8, 6.2); Object.assign(l, { x: S.x, z: S.z });   // im Flur, schräg vor der Tür zu Raum 2
  const { abwurf, flug, SCHRITT, GRANATE } = await import('../gemeinsam/granaten.mjs');
  const Z = P(2.2, 6.8), k = sr.welt.kollision, g = sr.welt.gelaende, g0 = g.hoeheAn(S.x, S.z, 0);
  let best = null;
  for (let w = -0.5; w <= 0.5; w += 0.05) for (let n = -0.3; n <= 0.4; n += 0.05) {
    const a = Math.atan2(Z.x - S.x, Z.z - S.z) + w, d = [Math.sin(a) * Math.cos(n), Math.sin(n), Math.cos(a) * Math.cos(n)], gr = abwurf('granate', S.x, S.z, g0, d, 0);
    for (let t = 0; t < GRANATE.zuender; t += SCHRITT) flug(gr, SCHRITT, k, g);
    if (raumAn(sr.welt.standUh, gr.x, gr.z) !== 2) continue;
    const ab = Math.hypot(gr.x - Z.x, gr.z - Z.z); if (!best || ab < best.ab) best = { ab, d };
  }
  assert.ok(best, 'ein Wurf durch die Tür landet in Raum 2');
  st.send('werfen', [0, ...best.d]); await warte(300); assert.equal(rufe().at(-1), 'hinweis_entsichern');
  st.send('stMelden'); await bis(() => letzte('st')?.entsichert);
  st.send('werfen', [0, ...best.d]); await bis(() => letzte('st')?.unterwegs);
  await bis(() => letzte('st')?.granateDrin, 8000);
  assert.ok(sr.dummies.liste.filter(d => d.gruppe === 'hk' && d.raum === 2).every(d => d.liegt != null), 'beide Feinde in Raum 2 liegen');
  Object.assign(l, { x: P(2.2, 6.8).x, z: P(2.2, 6.8).z }); st.send('stMelden');
  await bis(() => letzte('st')?.phase === 'fragen'); assert.equal(letzte('st').ergebnis.e, 'gut');
});

test('14.12. Gregor: wer die Übung verlässt, beendet sie („Übung abgebrochen“); das ganze Haus liegt im Bereich', async () => {
  const { l } = await lektion('hk_haus');
  const T = sr.st.tafel('hk');
  for (const [u, v] of [[0, 0], [12, 0], [0, 9], [12, 9]]) assert.ok(Math.hypot(P(u, v).x - T.x, P(u, v).z - T.z) < 22, 'Hausecke im Bereich');
  Object.assign(l, { x: P(6, 4).x, z: P(6, 4).z }); await warte(200); assert.ok(sr.st.u.has(st.sessionId), 'im Haus läuft sie weiter');
  const n = nachrichten.length;
  Object.assign(l, { x: T.x + 30, z: T.z }); await bis(() => !sr.st.u.has(st.sessionId));
  await bis(() => nachrichten.slice(n).some(([a, d]) => a === 'meldung' && d === 'Übung abgebrochen'));
  assert.equal(sr.st.hkVon, null, 'Haus wieder frei für andere');
});

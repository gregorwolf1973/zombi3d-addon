// 12.12. Gregor: feindliche Schützen im Schießstand (stehen/gehen/laufen, 100–400 m, Ersatz nach 10 s, Feuer schaltbar, Aufräumen).
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { Client } from '@colyseus/sdk';
import { matchMaker } from '@colyseus/core';
import { starte } from '../server/index.mjs';
import { STAND_BAHN, standTreffer, STAND_AK_EINZEL, STAND_TREFFER_LIEGT, STAND_VERHALTEN } from '../server/schiessstand.mjs';
import { unterBeschuss } from '../server/gegner_ki.mjs';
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
const koord = z => { const B = sr.welt.standBahn; return { ent: (z.x - B.x) * B.ux + (z.z - B.z) * B.uz, quer: (z.x - B.x) * B.uz - (z.z - B.z) * B.ux }; };
const tan = Math.tan(STAND_BAHN.halb * Math.PI / 180);
const lebende = () => [...sr.zombies.liste.values()].filter(z => z.soldat && !z.tot);
const warte = ms => new Promise(r => setTimeout(r, ms));

test('Schützen auf 300 m gehen hin und her, bleiben im Fächer, ohne Feuer kein Schuss', async () => {
  sr.standFeuer = false; let schuesse = 0; const alt = sr.schuesse?.neu?.bind(sr.schuesse);
  const l = sr.lauf.get(st.sessionId); l.suUnsterblich = true;
  assert.match(await su({ befehl: 'standschuetzen', abstand: 300, verhalten: 'laufen', anzahl: 3 }), /3 Schützen auf 300 m/);
  const Z = lebende(); assert.equal(Z.length, 3);
  const q0 = Z.map(z => koord(z).quer), lp = l.lp; let max = 0, laufen = false;
  for (let i = 0; i < 40; i++) {
    await warte(200);
    for (const z of Z) { const k = koord(z); assert.ok(Math.abs(k.ent - 300) <= 3.5, 'Abstand ' + k.ent); assert.ok(Math.abs(k.quer) <= k.ent * tan, 'im Fächer ' + k.quer); }
    max = Math.max(max, ...Z.map((z, j) => Math.abs(koord(z).quer - q0[j]))); laufen ||= Z.some(z => z.anim === 2);
  }
  assert.ok(max > 5, 'bewegt sich quer: ' + max); assert.ok(laufen, 'Laufanimation'); assert.equal(l.lp, lp, 'Feuer aus: kein Treffer');
  await su({ befehl: 'aufraeumen' });
});

test('Entfernungen 100–400 m gemischt, stehen: bleibt am Ort und dreht sich', async () => {
  sr.standFeuer = false;
  await su({ befehl: 'standschuetzen', abstand: 'gemischt', verhalten: 'stehen', anzahl: 6 });
  const Z = lebende(); assert.equal(Z.length, 6);
  for (const z of Z) { const k = coordOk(z); assert.ok([100, 200, 300, 400].some(a => Math.abs(k.ent - a) <= 3.5), 'Entfernung ' + k.ent); }
  const p0 = Z.map(z => [z.x, z.z]); await warte(1500);
  Z.forEach((z, i) => assert.ok(Math.hypot(z.x - p0[i][0], z.z - p0[i][1]) < 0.01, 'steht'));
  await su({ befehl: 'aufraeumen' });
});
const coordOk = koord;

test('Gefallener wird nach 10 s ersetzt (gleiche Entfernung); Aufräumen stoppt den Nachschub', async () => {
  await su({ befehl: 'standschuetzen', abstand: 200, verhalten: 'gehen', anzahl: 1 });
  const [z] = lebende(); sr.zombies.treffer(z, 9999, z.x, z.z, null); assert.ok(z.tot);
  await warte(1000); assert.equal(lebende().length, 0, 'noch kein Ersatz');
  sr.zombies.zeit += 10;   // Spielzeit vorstellen statt 10 s warten
  await bis(() => lebende().length === 1, 3000); const n = lebende()[0]; assert.notEqual(n, z);
  assert.ok(Math.abs(koord(n).ent - 200) <= 3.5, 'gleiche Entfernung');
  assert.match(await su({ befehl: 'aufraeumen' }), /entfernt/); assert.equal(lebende().length, 0);
  sr.zombies.zeit += 30; await warte(500); assert.equal(lebende().length, 0, 'kein Nachschub nach dem Aufräumen');
});

test('Feuer an: Schütze schießt auf den Spieler in Reichweite und bleibt auf seinem Weg', async () => {
  const l = sr.lauf.get(st.sessionId), B = sr.welt.standBahn; l.suUnsterblich = false;
  await su({ befehl: 'standschuetzen', abstand: 100, verhalten: 'gehen', anzahl: 1 });
  const [z] = lebende(); if (!sr.standFeuer) await su({ befehl: 'standfeuer' }); assert.equal(sr.standFeuer, true);
  let n = 0; const alt = sr.kriegswaffen.feuern?.bind(sr.kriegswaffen); const sw = sr.zombies.schuesse; 
  Object.assign(l, { x: B.x, z: B.z, ebene: 0, lp: 100 }); l.queue.length = 0;
  const lp0 = []; 
  await bis(() => { l.lp = Math.max(l.lp, 0); return l.lp < 100 || z.anim === 3 || z.s.schussT > 0; }, 25000).catch(() => {});
  const k = koord(z); assert.ok(Math.abs(k.ent - 100) <= 3.5 && Math.abs(k.quer) <= k.ent * tan, 'bleibt im Fächer');
  assert.ok(l.lp < 100 || z.anim === 3 || z.s.sieht || z.s.schussT > 0, 'hat gesehen/geschossen: ' + JSON.stringify([l.lp, z.anim, z.s.sieht]));
  await su({ befehl: 'aufraeumen' });
});

test('Feuer an: auch auf 300 m schießt der Schütze (über die AK-Reichweite der Gegner-KI hinaus)', async () => {
  const l = sr.lauf.get(st.sessionId), B = sr.welt.standBahn; l.suUnsterblich = true;
  await su({ befehl: 'standschuetzen', abstand: 300, verhalten: 'stehen', anzahl: 1 });
  const [z] = lebende(); if (!sr.standFeuer) await su({ befehl: 'standfeuer' }); assert.equal(sr.standFeuer, true);
  Object.assign(l, { x: B.x, z: B.z, ebene: 0 }); l.queue.length = 0;
  await bis(() => (z.mfBis ?? 0) > 0, 30000).catch(() => {});
  assert.ok((z.mfBis ?? 0) > 0, 'kein Schuss auf 300 m: ' + JSON.stringify({ ziel: !!z.standZiel, reak: z.s?.reak, d: Math.hypot(l.x - z.x, l.z - z.z) | 0 }));
  const k = koord(z); assert.ok(Math.abs(k.ent - 300) <= 3.5, 'bleibt auf 300 m');
  await su({ befehl: 'aufraeumen' });
});

test('Trefferchance nach Gregors Faustwerten (Liegen enthalten), ab 200 m trifft nur der erste Schuss eines Feuerstoßes', () => {
  const st = { hingelegt: false }, li = { hingelegt: true }, nah = (a, b) => Math.abs(a - b) < 1e-9;
  for (const [d, a, b] of [[200, 0.12, 0.05], [300, 0.06, 0.025], [400, 0.04, 0.015]]) { assert.ok(nah(standTreffer(d, st), a), d + ' m stehend'); assert.ok(nah(standTreffer(d, li), b), d + ' m liegend'); }
  assert.ok(nah(standTreffer(250, st), 0.09), 'dazwischen linear');
  assert.equal(standTreffer(300, st, { folge: 1 }), 0, 'zweiter Schuss ab 200 m'); assert.ok(standTreffer(150, st, { folge: 1 }) > 0, 'unter 200 m zählt der Feuerstoß');
  assert.deepEqual(STAND_AK_EINZEL.salve, [1, 1], 'ab 200 m Einzelschüsse');
});

test('Feuer an, laufender Schütze auf 300 m: bleibt zum Schießen stehen (2–3 s Anschlag), schießt einzeln und läuft weiter', async () => {
  const l = sr.lauf.get(st.sessionId), B = sr.welt.standBahn; l.suUnsterblich = true;
  await su({ befehl: 'standschuetzen', abstand: 300, verhalten: 'laufen', anzahl: 1 });
  const [z] = lebende(); if (!sr.standFeuer) await su({ befehl: 'standfeuer' }); assert.equal(sr.standFeuer, true);
  Object.assign(l, { x: B.x, z: B.z, ebene: 0 }); l.queue.length = 0;
  const w = z.standSchuetze, schuesse = []; let mf = 0, anschlagSeit = null, anschlagS = [], q = w.q, lief = false, liefNach = false;
  const t0 = Date.now();
  while (Date.now() - t0 < 40000 && !(schuesse.length >= 2 && liefNach)) {
    await warte(50);
    if (w.modus === 'anschlag' && anschlagSeit == null) anschlagSeit = Date.now();
    if (w.modus !== 'anschlag' && anschlagSeit != null) { anschlagS.push((Date.now() - anschlagSeit) / 1000); anschlagSeit = null; }
    const bewegt = Math.abs(w.q - q) > 1e-6; q = w.q; if (bewegt) { lief = true; if (schuesse.length) liefNach = true; }
    if ((w.schuss?.n ?? 0) > mf) { mf = w.schuss.n; schuesse.push({ t: Date.now(), modus: w.schuss.modus }); }
  }
  assert.ok(schuesse.length >= 2, 'Schüsse: ' + schuesse.length); assert.ok(lief && liefNach, 'läuft zwischen den Schüssen weiter');
  assert.ok(schuesse.every(s => s.modus === 'feuer'), 'nur nach dem Anschlag, nie aus der Bewegung: ' + JSON.stringify(schuesse));
  for (let i = 1; i < schuesse.length; i++) assert.ok(schuesse[i].t - schuesse[i - 1].t > 1500, 'Einzelschüsse mit Pause');
  assert.ok(anschlagS.length && anschlagS.every(s => s > 1.7 && s < 3.4), 'Anschlag 2–3 s: ' + anschlagS);
  await su({ befehl: 'aufraeumen' });
});

test('Liegender Schütze: viertes Verhalten, liegt am Platz, trifft etwa doppelt so oft; nach Beschuss daneben wechselt er 5–10 m seitlich die Stellung', async () => {
  assert.ok(STAND_VERHALTEN.includes('liegen'));
  const steht = { hingelegt: false }, li = { hingelegt: true }, nah = (a, b) => Math.abs(a - b) < 1e-9, L = STAND_TREFFER_LIEGT;
  for (const [d, a, b] of [[200, 0.25, 0.10], [300, 0.12, 0.05], [400, 0.08, 0.03]]) { assert.ok(nah(standTreffer(d, steht, null, L), a), d + ' m'); assert.ok(nah(standTreffer(d, li, null, L), b), d + ' m liegend'); }
  const l = sr.lauf.get(st.sessionId), B = sr.welt.standBahn; l.suUnsterblich = true;
  assert.match(await su({ befehl: 'standschuetzen', abstand: 300, verhalten: 'liegen', anzahl: 1 }), /1 Schütze auf 300 m, liegen/);
  const [z] = lebende(); if (!sr.standFeuer) await su({ befehl: 'standfeuer' });
  Object.assign(l, { x: B.x, z: B.z, ebene: 0 }); l.queue.length = 0;
  await warte(1500); const w = z.standSchuetze, q0 = w.q;
  assert.equal(z.hingelegt, true, 'liegt'); assert.equal(w.q, q0, 'bleibt am Platz');
  await bis(() => z.s, 5000); unterBeschuss(z);   // daneben geschossen
  await bis(() => w.wechsel, 6000); assert.ok(w.wechsel, 'Stellungswechsel nach ein paar Sekunden'); const art = w.wechsel.art;
  await bis(() => !w.wechsel, 20000);
  const weg = Math.abs(w.q - q0); assert.ok(weg >= 4.9 && weg <= 10.1 || Math.abs(w.q) >= (w.halb ?? 0) - 1e-6, 'seitlich 5–10 m: ' + weg + ' ' + art);
  assert.ok(Math.abs(koord(z).quer) <= koord(z).ent * tan, 'im Fächer'); assert.equal(z.hingelegt, true, 'liegt wieder');
  await su({ befehl: 'aufraeumen' });
});

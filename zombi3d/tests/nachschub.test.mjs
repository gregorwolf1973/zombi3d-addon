// 21.12./22.12. Nachschub: Taste 6 ruft einen 2-Mann-Trupp, der die Munition bringt und ablegt; fällt ein Träger, bleibt seine Füllung liegen (server/nachschub.mjs,
// gemeinsam/nachschub.mjs). LEVEL=koenigsdorf: dasselbe dort (nachschub_koenigsdorf.test.mjs)
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs'; import os from 'node:os'; import path from 'node:path';
import { Client } from '@colyseus/sdk';
import { matchMaker } from '@colyseus/core';
import { NACHSCHUB as N, TRAEGER_AUS, fehlt, reserveZiel, himmel } from '../gemeinsam/nachschub.mjs';
import { WAFFEN, MG_ARTEN } from '../gemeinsam/waffen.mjs';
import { jenseits } from '../gemeinsam/front.mjs';
import { starte } from '../server/index.mjs';
import { freierPort, bis } from './hilfe.mjs';

const LEVEL = process.env.LEVEL ?? null; let server, c, c2, sr, l, l2, ns, dir; const post = [];
before(async () => {
  dir = fs.mkdtempSync(path.join(os.tmpdir(), 'z3dns-')); fs.writeFileSync(path.join(dir, 'e.json'), JSON.stringify({ ...(LEVEL ? { level: LEVEL } : {}), spielart: { art: 'gefecht' } }));
  const port = await freierPort(); server = await starte({ port, leise: true, vorrat: false, einstellungsDatei: path.join(dir, 'e.json'), optionen: { zombies_grund: 0, zombies_je_spieler: 0, horde_je_spieler: 0, spielart: 'gefecht' } });
  c = await new Client(`http://127.0.0.1:${port}`).create('zombi3d', { name: 'Nachschub' }); c.onMessage('*', (t, d) => { post.push([t, d]); });
  assert.ok(await bis(() => c.state?.spieler?.has(c.sessionId))); sr = matchMaker.getLocalRoomById(c.roomId); l = sr.lauf.get(c.sessionId); ns = sr.nachschub; l.schutzT = 1e6; if (sr.einst.truppen) sr.einst.truppen.grund = 0;
  c2 = await new Client(`http://127.0.0.1:${port}`).joinById(c.roomId, { name: 'Zweiter' }); assert.ok(await bis(() => sr.lauf.has(c2.sessionId))); l2 = sr.lauf.get(c2.sessionId); l2.schutzT = 1e6;
  assert.ok(await bis(() => !!sr.gegner?.front, 8000), 'Front steht');
  ns.feindT = 1e9;   // der Feind-Trupp kommt im eigenen Test
});
after(async () => { await server?.gracefullyShutdown(false).catch(() => {}); fs.rmSync(dir, { recursive: true, force: true }); });
const meldungen = () => post.filter(([t]) => t === 'meldung').map(([, d]) => typeof d === 'string' ? d : JSON.stringify(d));
const takt = () => { ns.t = 0; ns.schritt(0.01); };
const neben = (a, d = 2) => { for (const [i, q] of a.leute.entries()) { if (q.tot) continue; q.x = a.ziel.x + d + i * 0.6; q.z = a.ziel.z; } };

test('Regeln: halb so viel wie am 21.12. (1 Gurt bzw. 120 Schuss, 2 Granaten, 2 Verbände), nur Fehlendes, Himmelsrichtung', () => {
  for (const a of MG_ARTEN) assert.equal(reserveZiel(a), WAFFEN[a].magazin, a);
  assert.equal(reserveZiel('gewehr'), 120); assert.equal(reserveZiel('panzerfaust'), 2);
  assert.deepEqual(fehlt(['mg5', 'panzerfaust'], id => ({ mun_gewehr: 50, granate: 2, verband: 1 })[id] ?? 0), [['mun_gewehr', 50], ['mun_rakete', 2], ['verband', 1]]);
  assert.deepEqual(fehlt(['mg3'], () => 999), []);
  assert.equal(himmel(0, -5), 'Norden'); assert.equal(himmel(5, 0), 'Osten'); assert.equal(himmel(-5, 5), 'Südwesten');
  assert.equal(ns.punkte.length, 0, 'keine festen Munitionspunkte mehr');
});

test('Ruf: 2 Träger mit Rucksack starten hinter der eigenen Linie außer Sicht; Wartezeit 4 min', async () => {
  const s = sr.welt.start[0]; l.x = s.x; l.z = s.z; l.queue.length = 0; l.ebene = 0;
  c.send('nsruf'); assert.ok(await bis(() => ns.trupps.length === 1), 'gerufen');
  const a = ns.trupps[0]; assert.equal(a.leute.length, 2); assert.equal(a.seite, 'bw'); assert.equal(a.sid, c.sessionId);
  for (const q of a.leute) { assert.equal(q.aus, TRAEGER_AUS, 'Rucksack'); assert.ok(q.traeger && q.soldat !== false); }
  const d = Math.hypot(a.start.x - l.x, a.start.z - l.z); console.log('# Start', Math.round(d), 'm vom Rufer, jenseits', Math.round(jenseits(sr.gegner.front, a.start)));
  assert.ok(d > 100, `Start ${d} m – zu nah`); assert.ok(jenseits(sr.gegner.front, a.start) < 0, 'hinter der eigenen Linie');
  assert.equal(ns.rufen(c.sessionId), false, 'Wartezeit'); assert.ok(await bis(() => meldungen().some(m => /Nachschub wieder in \d+:\d\d min/.test(m))));
  assert.ok(await bis(() => meldungen().some(m => /Nachschub-Trupp kommt: 2 Mann/.test(m))));
});

test('Unterwegs geduckt und höchstens im Schritttempo', async () => {
  const a = ns.trupps[0], q = a.leute[0], x0 = q.x, z0 = q.z, t0 = Date.now();
  assert.ok(await bis(() => Math.hypot(q.x - x0, q.z - z0) > 2, 15000), 'läuft los');
  const v = Math.hypot(q.x - x0, q.z - z0) / ((Date.now() - t0) / 1000); assert.ok(v <= N.tempo * 1.25, `Tempo ${v.toFixed(2)} m/s`);
  assert.ok(await bis(() => a.leute.some(z => z.geduckt), 8000), 'geduckt');
});

test('Angekommen: Kiste mit zwei Füllungen beim Rufer, Meldung, Rückzug', async () => {
  const a = ns.trupps[0]; neben(a); takt();
  assert.equal(a.phase, 'zurueck'); const p = ns.punkte.at(-1); assert.ok(p, 'Kiste'); assert.equal(p.ladung, 2); assert.equal(p.seite, 'bw');
  assert.ok(Math.hypot(p.x - l.x, p.z - l.z) < 6, 'nah beim Rufer'); assert.ok(await bis(() => meldungen().some(m => /Nachschub ist da: Munition für zwei/.test(m))));
  assert.ok(await bis(() => post.some(([t, d]) => t === 'nsp' && d.some(q => q[0] === p.id && q[5] === 2 && q[6] === 1))), 'Client erfährt die Kiste');
});

test('Auffüllen: jeder einmal, dann ist die Kiste leer und weg', () => {
  const p = ns.punkte.at(-1);
  for (const [s, L] of [[c.sessionId, l], [c2.sessionId, l2]]) { L.w.plaetze[1] = { art: 'mg5', mag: 3 }; L.w.munition.gewehr = 0; L.inv.plaetze.length = 0; L.inv.basis = 12; L.x = p.x + 1.2; L.z = p.z; L.queue.length = 0; L.ebene = 0; L.fz = null; }
  l.x = p.x + 9; assert.equal(ns.fuellen(c.sessionId, p.id), false, 'zu weit'); l.x = p.x + 1.2;
  assert.equal(ns.fuellen(c.sessionId, p.id), true); assert.equal(l.w.plaetze[1].mag, 100); assert.equal(l.inv.zaehle('mun_gewehr'), 100); assert.equal(l.inv.zaehle('granate'), 2); assert.equal(l.inv.zaehle('verband'), 2);
  assert.equal(p.ladung, 1); ns.griff.clear(); assert.equal(ns.fuellen(c.sessionId, p.id), false, 'eigene Füllung schon genommen');
  assert.equal(ns.fuellen(c2.sessionId, p.id), true, 'der Zweite'); assert.ok(!ns.punkte.includes(p), 'leer und weg');
});

test('Zurück und außer Sicht: der Trupp verschwindet', () => {
  const a = ns.trupps[0]; for (const q of a.leute) { q.x = a.start.x; q.z = a.start.z; } for (const L of [l, l2]) { L.x = a.ziel.x; L.z = a.ziel.z; }
  a.seit -= 30; takt(); assert.equal(ns.trupps.length, 0); for (const q of a.leute) assert.ok(!sr.zombies.liste.has(q.id)); assert.ok(!sr.gegner.trupps.includes(a.t));
});

test('Träger fällt: seine Füllung liegt an seiner Stelle, der andere bringt den Rest', async () => {
  ns.sperre.clear(); const s = sr.welt.start[0]; l.x = s.x; l.z = s.z; assert.equal(ns.rufen(c.sessionId), true); const a = ns.trupps.at(-1), [q1] = a.leute;
  q1.x = (a.start.x + l.x) / 2; q1.z = (a.start.z + l.z) / 2; q1.tot = true; q1.lp = 0; q1.anim = 4; const vor = ns.punkte.length; takt();
  const p1 = ns.punkte.at(-1); assert.equal(ns.punkte.length, vor + 1); assert.equal(p1.ladung, 1); assert.ok(Math.hypot(p1.x - q1.x, p1.z - q1.z) < 5.5, 'bei dem Gefallenen');
  assert.ok(await bis(() => meldungen().some(m => /Nachschub-Träger ist gefallen/.test(m))));
  neben(a); takt(); const p2 = ns.punkte.at(-1); assert.notEqual(p2, p1); assert.equal(p2.ladung, 1); assert.ok(await bis(() => meldungen().some(m => /Munition für einen/.test(m))));
  for (const q of a.leute) sr.zombies.liste.delete(q.id); takt(); assert.equal(ns.trupps.filter(x => x === a).length, 0);
});

test('Seite N: Trupp zu einer Stelle hinter ihrer Linie; ihre Kiste sieht die Bundeswehr, aber nicht auf der Karte', () => {
  const vor = ns.trupps.length; ns.feindT = 0; takt();
  assert.equal(ns.trupps.length, vor + 1); const a = ns.trupps.at(-1);
  assert.equal(a.seite, 'n'); assert.ok(jenseits(sr.gegner.front, a.ziel) > 0, 'hinter der Linie von N'); assert.ok(jenseits(sr.gegner.front, a.start) > jenseits(sr.gegner.front, a.ziel) + 30, 'Start weiter hinten');
  neben(a); takt(); const p = ns.punkte.at(-1); assert.equal(p.seite, 'n'); const z = ns.liste('bw').find(q => q[0] === p.id); assert.equal(z[6], 0, 'nicht auf der Karte der Bundeswehr');
  ns.feindT = 1e9;
});

test('22.12. Träger kämpfen nicht: Feind in Sicht, sie laufen weiter zur Rufstelle; kommen sie nahe davor nicht weiter, legen sie dort ab', () => {
  ns.sperre.clear(); assert.ok(ns.rufen(c.sessionId)); const a = ns.trupps.at(-1), q = a.leute[0]; assert.ok(Math.hypot(a.ziel.x - l.x, a.ziel.z - l.z) < 6, 'Ziel ist der Rufer');
  assert.ok(Math.hypot(q.marsch.x - a.ziel.x, q.marsch.z - a.ziel.z) < 3, 'Marschziel'); q.ziel = 'irgendwer'; q.zuletzt = { x: 0, z: 0 }; const x0 = q.x, z0 = q.z; let bew = 0;
  for (let i = 0; i < 40; i++) { sr.schritt(0.05); bew = Math.max(bew, Math.hypot(q.x - x0, q.z - z0)); assert.equal(q.ziel, null, 'kein Kampfziel'); }
  assert.ok(bew > 1, `läuft los (${bew.toFixed(1)} m)`);
  const n = ns.punkte.length; for (const t of a.leute) { t.x = a.ziel.x + 15; t.z = a.ziel.z; } takt(); assert.equal(ns.punkte.length, n, '15 m davor noch nicht'); ns.zeit += N.steckt[0] + 1; takt(); assert.equal(ns.punkte.length, n + 1, 'steckt: abgelegt');
  for (const t of a.leute) sr.zombies.liste.delete(t.id); takt();
});

test('Hinweis bei knapper Munition, höchstens alle 75 s', async () => {
  ns.sperre.clear(); l.w.plaetze[1] = { art: 'mg5', mag: 40 }; l.w.aktiv = 2; l.w.munition.gewehr = 0; ns.hinweis.clear(); const n0 = () => meldungen().filter(m => /Munition knapp/.test(m)).length, alt = n0(); takt(); takt();
  assert.ok(await bis(() => n0() === alt + 1)); assert.match(meldungen().findLast(m => /Munition knapp/.test(m)), /Taste 6: Nachschub anfordern/); assert.equal(n0(), alt + 1);
});

test('Kiste bleibt 5 min, Neustart räumt alles weg', () => {
  const p = ns.kiste(l.x, l.z, 'bw', 2); ns.zeit = p.bis + 1; takt(); assert.ok(!ns.punkte.includes(p));
  ns.sperre.clear(); ns.rufen(c.sessionId); const leute = ns.trupps.flatMap(a => a.leute); ns.neuStart(); assert.equal(ns.punkte.length, 0); assert.equal(ns.trupps.length, 0);
  for (const q of leute) assert.ok(!sr.zombies.liste.has(q.id));
});

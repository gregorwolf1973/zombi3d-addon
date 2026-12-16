// Sprache ohne Browser: Lautstärke-Regeln (nah, Haus, Geschoss, Funk), Signalisierung zwischen zwei Clients, Funkgeräte, Ausweichweg über den Server.
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { Client } from '@colyseus/sdk';
import { matchMaker } from '@colyseus/core';
import { starte } from '../server/index.mjs';
import { freierPort, bis, warte, welt, offenerPlatz } from './hilfe.mjs';
import { lautstaerke, kurve, sprachOrt, SPRACHE_VORGABE } from '../gemeinsam/sprache_regeln.mjs';
import { paketBauen, paketLesen, FORMAT_MULAW, FORMAT_OPUS, mulawKodieren, mulawDekodieren, Abtaster } from '../gemeinsam/sprache_kodierung.mjs';
import { iceAus, ausOptionen } from '../server/einstellungen.mjs';
import { fuellen, mulberry32, FUNDTABELLEN, SAFEKISTE } from '../server/fundtabellen.mjs';
import { GEGENSTAENDE } from '../gemeinsam/gegenstaende.mjs';

let server, url;
const STUN = 'stun:stun.beispiel.invalid:3478';
before(async () => { const port = await freierPort(); url = `http://127.0.0.1:${port}`; server = await starte({ port, leise: true, optionen: { zombies_grund: 0, zombies_je_spieler: 0, horde_je_spieler: 0, stun_server: STUN, turn_server: 'turn:turn.beispiel.invalid:3478', turn_username: 'u', turn_password: 'p' } }); });
after(async () => { await server.gracefullyShutdown(false).catch(() => {}); });

async function eintreten(name, mit = null) {
  const c = new Client(url), raum = mit ? await c.joinById(mit.roomId, { name }) : await c.create('zombi3d', { name });
  const s = { start: null, partner: null, rtc: [], weg: [], format: [], daten: [], spricht: [] };
  raum.onMessage('sprachStart', m => { s.start = m; }); raum.onMessage('sprachPartner', m => { s.partner = m; }); raum.onMessage('rtc', m => s.rtc.push(m));
  raum.onMessage('sprachWeg', m => s.weg.push(m)); raum.onMessage('sprachFormat', m => s.format.push(m)); raum.onMessage('sprachDaten', b => s.daten.push(Uint8Array.from(b)));
  raum.onMessage('spricht', m => s.spricht.push(m)); raum.onMessage('*', () => {});
  await bis(() => raum.state?.spieler?.has(raum.sessionId));
  return [raum, s];
}
const O = (x, z, mehr = {}) => ({ x, z, ebene: 0, haus: -1, funk: false, ...mehr });

test('Regeln: Hörweite, Ausklingen, Haus und Geschoss, Funk über jede Entfernung, links/rechts', () => {
  const h = SPRACHE_VORGABE.hoerweite;
  assert.equal(kurve(h, h), 1); assert.equal(kurve(h * 1.5, h), 0); assert.ok(kurve(h * 1.25, h) > 0.4 && kurve(h * 1.25, h) < 0.6);
  assert.equal(lautstaerke(O(0, 0), O(10, 0)).nah, 1, 'nah draußen: voll');
  const fern = lautstaerke(O(0, 0), O(400, 0)); assert.equal(fern.nah, 0, 'weit weg ohne Funk: nichts'); assert.equal(fern.funk, 0);
  assert.equal(lautstaerke(O(0, 0, { funk: true }), O(400, 0)).funk, 0, 'Funk braucht zwei Geräte');
  const funk = lautstaerke(O(0, 0, { funk: true }), O(400, 0, { funk: true })); assert.equal(funk.funk, 0.7, 'zwei Funkgeräte: Funkkanal über 400 m'); assert.equal(funk.nah, 0);
  assert.equal(lautstaerke(O(0, 0, { funk: true }), O(400, 0, { funk: true }), { funk: 0.3 }).funk, 0.3, 'Funklautstärke einstellbar');
  assert.equal(lautstaerke(O(0, 0, { haus: 3 }), O(5, 0, { haus: 3, ebene: 1 })).nah, 0.35, 'selbes Haus, anderes Geschoss: gedämpft');
  assert.equal(lautstaerke(O(0, 0, { haus: 3 }), O(5, 0, { haus: 3 })).nah, 1);
  assert.equal(lautstaerke(O(0, 0, { haus: 3 }), O(5, 0)).nah, 0.1, 'drinnen/draußen durch die Wand: 10 %');
  assert.equal(lautstaerke(O(0, 0, { haus: 3 }), O(5, 0), {}, () => true).nah, 1, 'offene Tür (Sichtlinie frei): voll');
  assert.equal(lautstaerke(O(0, 0, { haus: 3 }), O(5, 0, { haus: 4 })).nah, 0, 'zwei verschiedene Häuser: nichts');
  assert.ok(lautstaerke({ ...O(0, 0), rx: 1, rz: 0 }, O(10, 0)).pan > 0.5, 'Sprecher rechts vom Hörer'); assert.ok(lautstaerke({ ...O(0, 0), rx: 1, rz: 0 }, O(-10, 0)).pan < -0.5);
  // Ort aus der echten Welt: Startplatz liegt in der Kirche (begehbares Haus), ein freier Platz draußen nicht
  const s = welt.start[0], o = offenerPlatz(10);
  assert.ok(sprachOrt(s.x, s.z, 0, welt.innen, true).haus >= 0); assert.equal(sprachOrt(o.x, o.z, 0, welt.innen).haus, -1);
});

test('Kodierung (aus dem Vorbild): Paketkopf, μ-law hin und zurück, Abtaster', () => {
  const p = paketBauen(FORMAT_MULAW, 0x1234, Uint8Array.from([1, 2, 3])), l = paketLesen(p);
  assert.equal(l.format, FORMAT_MULAW); assert.equal(l.nr, 0x1234); assert.deepEqual([...l.nutz], [1, 2, 3]); assert.equal(paketLesen(Uint8Array.from([7, 0, 0, 1])), null);
  const f = Float32Array.from({ length: 200 }, (_, i) => Math.sin(i / 7) * 0.6), z = mulawDekodieren(mulawKodieren(f));
  assert.ok(f.every((v, i) => Math.abs(v - z[i]) < 0.03), 'μ-law-Fehler klein');
  assert.equal(new Abtaster(48000, 8000).push(new Float32Array(480)).length, 80);
});

test('Optionen: ohne stun/turn keine ICE-Server (Heimnetz), mit Optionen STUN und TURN samt Zugangsdaten', () => {
  assert.deepEqual(iceAus({}), []); assert.deepEqual(ausOptionen({}).ice, []); assert.equal(ausOptionen({}).sprache.an, true); assert.equal(ausOptionen({ sprache: false }).sprache.an, false);
  assert.deepEqual(iceAus({ stun_server: ' stun:a:1 ', turn_server: 'turn:b:2', turn_username: 'u', turn_password: 'p' }), [{ urls: 'stun:a:1' }, { urls: 'turn:b:2', username: 'u', credential: 'p' }]);
  assert.equal(ausOptionen({ sprache_hoerweite: 20, funk_lautstaerke: 50 }).sprache.hoerweite, 20); assert.equal(ausOptionen({ funk_lautstaerke: 50 }).sprache.funk, 0.5);
});

test('Funkgerät: Gegenstand, in den Fundtabellen (wie im Vorbild in Schrank, Spind, Kofferraum), zwei in der Safehouse-Kiste', () => {
  assert.equal(GEGENSTAENDE.funkgeraet.typ, 'funk');
  for (const art of ['schrank', 'spind', 'auto', 'kiste', 'haus', 'garage']) assert.ok(FUNDTABELLEN[art].includes('funkgeraet'), art);
  assert.ok(SAFEKISTE.some(([id, n]) => id === 'funkgeraet' && n === 2));
  let n = 0; for (let i = 0; i < 3000; i++) if (fuellen('schrank', mulberry32(i)).some(e => e.id === 'funkgeraet')) n++;
  assert.ok(n > 100 && n < 500, 'Schrank: etwa jeder 11. Fund ein Funkgerät, gefunden ' + n);
});

test('Signalisierung zwischen zwei Clients: sprachStart mit ICE-Servern, Partnerliste, rtc nur an den Empfänger, zu Großes verworfen', async () => {
  const [a, sa] = await eintreten('Anna'), [b, sb] = await eintreten('Bernd', a), [c, sc] = await eintreten('Clara', a);
  a.send('sprachBereit');
  assert.ok(await bis(() => sa.start && sa.partner), 'sprachStart und sprachPartner kommen');
  assert.deepEqual(sa.start.ice, [{ urls: STUN }, { urls: 'turn:turn.beispiel.invalid:3478', username: 'u', credential: 'p' }]); assert.equal(sa.start.einst.hoerweite, 40); assert.equal(sa.start.einst.an, true);
  assert.deepEqual(sa.partner.ids, [a.sessionId], 'nur wer die Sprache gestartet hat, steht in der Liste');
  a.send('rtc', { an: b.sessionId, daten: { t: 'angebot', sdp: { type: 'offer', sdp: 'zu früh' } } }); await warte(150);
  assert.equal(sb.rtc.length, 0, 'an Clients ohne gestartete Sprache geht nichts');
  b.send('sprachBereit'); c.send('sprachBereit');
  assert.ok(await bis(() => sa.partner.ids.length === 3 && sc.partner?.ids.length === 3)); assert.equal(sa.partner.namen[b.sessionId], 'Bernd'); assert.deepEqual(sa.partner.funk, []);
  a.send('rtc', { an: b.sessionId, daten: { t: 'angebot', sdp: { type: 'offer', sdp: 'v=0' } } });
  assert.ok(await bis(() => sb.rtc.length === 1)); assert.deepEqual(sb.rtc[0], { von: a.sessionId, daten: { t: 'angebot', sdp: { type: 'offer', sdp: 'v=0' } } });
  b.send('rtc', { an: a.sessionId, daten: { t: 'antwort', sdp: { type: 'answer', sdp: 'v=0' } } }); b.send('rtc', { an: a.sessionId, daten: { t: 'ice', k: { candidate: 'x' } } });
  assert.ok(await bis(() => sa.rtc.length === 2)); assert.equal(sa.rtc[0].von, b.sessionId); assert.equal(sa.rtc[0].daten.t, 'antwort');
  a.send('rtc', { an: b.sessionId, daten: { t: 'ice', k: 'x'.repeat(21000) } }); a.send('rtc', { an: a.sessionId, daten: {} }); a.send('rtc', { an: 'gibtsnicht', daten: {} }); a.send('rtc', null); await warte(200);
  assert.equal(sb.rtc.length, 1, 'zu große Nachricht verworfen'); assert.equal(sc.rtc.length, 0, 'Dritte bekommen nichts'); assert.equal(sa.rtc.length, 2);
  // spricht: an alle, gedrosselt
  a.send('spricht', { an: true });
  assert.ok(await bis(() => sb.spricht.length === 1 && sc.spricht.length === 1)); assert.deepEqual(sb.spricht[0], [a.sessionId, 1]);
  a.send('spricht', { an: false }); assert.ok(await bis(() => sb.spricht.length === 2, 1500), 'Wechsel wird nachgeholt'); assert.deepEqual(sb.spricht[1], [a.sessionId, 0]);
  // verlässt einer den Raum, schrumpft die Liste
  await c.leave(); assert.ok(await bis(() => sa.partner.ids.length === 2));
  await a.leave(); await b.leave();
});

test('Funk und Server-Umweg: Pakete nur in Hörweite oder mit zwei Funkgeräten, Funkgeräte stehen in der Partnerliste, Format, Größe, Menge', async () => {
  const [a, sa] = await eintreten('Sepp'), [b, sb] = await eintreten('Vroni', a), [c, sc] = await eintreten('Hias', a);
  const raum = matchMaker.getLocalRoomById(a.roomId), la = raum.lauf.get(a.sessionId), lb = raum.lauf.get(b.sessionId), lc = raum.lauf.get(c.sessionId), o = offenerPlatz(12);
  for (const k of [a, b, c]) k.send('sprachBereit');
  assert.ok(await bis(() => sc.partner?.ids.length === 3));
  const stelle = (l, x, z) => { l.x = x; l.z = z; l.ebene = 0; };
  stelle(la, o.x, o.z); stelle(lb, o.x + 3, o.z); stelle(lc, o.x, o.z + 3);
  const paket = n => paketBauen(FORMAT_MULAW, n, Uint8Array.from({ length: 320 }, (_, i) => i & 255));
  a.sendBytes('sprachDaten', paket(1)); await warte(150);
  assert.equal(sb.daten.length, 0, 'ohne Server-Paar wird nichts weitergeleitet');
  a.send('sprachWeg', { mit: b.sessionId, server: true }); a.send('sprachWeg', { mit: a.sessionId, server: true }); a.send('sprachWeg', { mit: 'gibtsnicht', server: true });
  assert.ok(await bis(() => sa.weg.length === 1 && sb.weg.length === 1)); assert.equal(sa.weg[0].mit, b.sessionId); assert.equal(sb.weg[0].mit, a.sessionId); assert.ok(sb.weg[0].nr >= 1 && sb.weg[0].nr !== sa.weg[0].nr);
  assert.ok(await bis(() => sa.format.length === 1)); assert.equal(sa.format[0].format, FORMAT_MULAW, 'ohne Opus-Meldung: μ-law');
  a.sendBytes('sprachDaten', paket(2));
  assert.ok(await bis(() => sb.daten.length === 1), 'nah: Paket kommt beim Server-Partner an');
  assert.equal(sb.daten[0][0], sb.weg[0].nr, 'vorn die Absender-Nr.'); const pk = paketLesen(sb.daten[0], 1); assert.equal(pk.nr, 2); assert.equal(pk.nutz.length, 320);
  await warte(100); assert.equal(sc.daten.length, 0, 'wer kein Server-Paar mit dem Sprecher ist, bekommt nichts'); assert.equal(sa.daten.length, 0);
  // weit weg, kein Funk: still
  stelle(lb, o.x + 200 > 240 ? o.x - 200 : o.x + 200, o.z);
  a.sendBytes('sprachDaten', paket(3)); await warte(200);
  assert.equal(sb.daten.length, 1, 'über 200 m ohne Funkgerät: nichts');
  assert.equal(raum.sprache.laut(b.sessionId, a.sessionId).nah, 0);
  // nur einer mit Funkgerät: weiter still; beide: Funk über jede Entfernung
  la.inv.hinzu('funkgeraet', 1);
  assert.ok(await bis(() => sa.partner.funk.length === 1, 2000), 'Funkgerät erscheint in der Partnerliste'); assert.deepEqual(sa.partner.funk, [a.sessionId]);
  a.sendBytes('sprachDaten', paket(4)); await warte(200); assert.equal(sb.daten.length, 1);
  lb.inv.hinzu('funkgeraet', 1);
  assert.ok(await bis(() => sb.partner.funk.length === 2, 2000));
  assert.deepEqual(raum.sprache.laut(b.sessionId, a.sessionId), { nah: 0, funk: 0.7, pan: 0 });
  a.sendBytes('sprachDaten', paket(5)); b.sendBytes('sprachDaten', paket(1));
  assert.ok(await bis(() => sb.daten.length === 2 && sa.daten.length === 1), 'zwei Funkgeräte: Sprache kommt über 200 m in beide Richtungen an');
  // abgelegt: wieder still
  lb.inv.entferne('funkgeraet', 1); assert.ok(await bis(() => sb.partner.funk.length === 1, 2000));
  a.sendBytes('sprachDaten', paket(6)); await warte(200); assert.equal(sb.daten.length, 2);
  // Opus erst, wenn beide es können
  a.send('sprachKann', { opus: true }); await warte(150); assert.equal(sa.format.length, 1, 'Partner kann kein Opus: bleibt μ-law');
  b.send('sprachKann', { opus: true }); assert.ok(await bis(() => sa.format.at(-1).format === FORMAT_OPUS && sb.format.at(-1).format === FORMAT_OPUS));
  // Größe, Format, Menge
  stelle(lb, o.x + 3, o.z); const vor = sb.daten.length;
  a.sendBytes('sprachDaten', new Uint8Array(3000)); a.sendBytes('sprachDaten', Uint8Array.from([9, 0, 1, 5, 5])); await warte(200);
  assert.equal(sb.daten.length, vor, 'zu groß oder unbekanntes Format: verworfen');
  for (let i = 0; i < 200; i++) a.sendBytes('sprachDaten', paket(100 + i));
  await warte(500); assert.ok(sb.daten.length - vor >= 60 && sb.daten.length - vor <= 130, 'Mengengrenze (Eimer 90 + 60/s): ' + (sb.daten.length - vor));
  // Partner lädt neu (sprachBereit): Server-Paar gelöst, der andere erfährt es
  b.send('sprachBereit'); assert.ok(await bis(() => sa.weg.some(m => m.mit === b.sessionId && m.server === false)));
  await a.leave(); await b.leave(); await c.leave();
});

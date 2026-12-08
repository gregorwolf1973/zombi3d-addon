// Paket D (0.42.0): Ansteckung durch Zombiebisse – Chance, Uhr (läuft draußen, ruht im Safehouse), Spritze, Folgen „Boden“ und „Zombie“, aus, Bots, Einstellungen.
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { Client } from '@colyseus/sdk';
import { matchMaker } from '@colyseus/core';
import { starte } from '../server/index.mjs';
import { freierPort, bis, offenerPlatz } from './hilfe.mjs';
import { grundwerte, laufzeit, vonOptionen, bereinige } from '../server/einstellungen.mjs';
import { anstecken, imSafehouse } from '../server/ansteckung.mjs';
import { aktionStarten } from '../server/aktionen.mjs';
import { benutzen } from '../server/ausruestung.mjs';
import { versorgen as botVersorgen } from '../server/botkampf.mjs';
import { restText, INFEKT_TEMPO } from '../gemeinsam/ansteckung.mjs';
import { bewegeSpieler } from '../gemeinsam/bewegung.mjs';
import { GEGENSTAENDE } from '../gemeinsam/gegenstaende.mjs';
import { FUNDTABELLEN, fuellen, mulberry32 } from '../server/fundtabellen.mjs';

let server, url, raum, sr, sid;
before(async () => {
  const port = await freierPort(); url = `http://127.0.0.1:${port}`;
  server = await starte({ port, leise: true, optionen: { zombies_grund: 0, zombies_je_spieler: 0, horde_je_spieler: 0, zombie_schaden: 0, bots: 0, afk_sekunden: 0, vertretung: 0 } });
  raum = await new Client(url).create('zombi3d', { name: 'Anna' }); raum.onMessage('*', () => {});
  await bis(() => raum.state?.spieler?.has(raum.sessionId));
  sr = matchMaker.getLocalRoomById(raum.roomId); sid = raum.sessionId;
  sr.setSimulationInterval(() => {}, 1e8); sr.zombies.nachschubAn = false;
});
after(async () => { await raum?.leave().catch(() => {}); await server.gracefullyShutdown(false).catch(() => {}); });

const draussen = offenerPlatz(15);
const lauf = () => sr.lauf.get(sid);
const takte = (sek) => { for (let i = 0; i < Math.round(sek / 0.05); i++) sr.schritt(0.05); };
const einst = (mehr = {}) => { sr.einst.ansteckung = { an: true, chance: 1, dauer: 600, folge: 'boden', ...mehr }; };
function frisch(ort = draussen) {
  sr.zombies.liste.clear(); sr.menschen?.liste.clear(); sr.fahr.aussteigen(sid, true);
  const l = lauf(); Object.assign(l, { x: ort.x, z: ort.z, lp: 100, unten: false, untenSek: 0, schutzT: 0, infekt: 0, infektF: 1, frage: 0 });
  l.durst = l.hunger = 100; l.inv.plaetze.length = 0; return l;
}
const biss = (menge = 1) => sr.spielerGetroffen(sid, menge, true);

test('Einstellungen: Vorgaben je Level (an, 12 %, 90 min, Folge Boden), Tests ohne Angabe ohne Ansteckung, Bereinigung', () => {
  const g = grundwerte(), lv = g.zombies.level[g.level];
  assert.equal(lv.ansteckung, true); assert.equal(lv.ansteckChance, 12); assert.equal(lv.ansteckMinuten, 90); assert.equal(lv.ansteckFolge, 'boden');
  assert.deepEqual(laufzeit(g).ansteckung, { an: true, chance: 0.12, dauer: 5400, folge: 'boden' });
  assert.equal(laufzeit(vonOptionen({ zombies_grund: 0 })).ansteckung.an, false);
  assert.equal(laufzeit(vonOptionen({ zombies_grund: 0, ansteckung: true, ansteck_folge: 'zombie' })).ansteckung.folge, 'zombie');
  const n = bereinige({ zombies: { level: { [g.level]: { ansteckChance: 500, ansteckMinuten: 0, ansteckFolge: 'quatsch' } } } }).zombies.level[g.level];
  assert.equal(n.ansteckChance, 100); assert.equal(n.ansteckMinuten, 1); assert.equal(n.ansteckFolge, 'boden');
  assert.equal(restText(4350), '1:12:30'); assert.equal(restText(59), '0:59');
});

test('Biss mit Chance 1 steckt an (Tempo ×0,85, Netzfeld), Wurf und Chance 0 nicht, schon Infizierte bleiben bei der Zeit', () => {
  einst(); const l = frisch();
  sr.spielerGetroffen(sid, 1, false); assert.equal(l.infekt, 0, 'Wurf/Rammen steckt nicht an');
  biss(); assert.equal(l.infekt, 600); assert.equal(l.infektF, INFEKT_TEMPO);
  sr.broadcastPatch?.(); sr.netzAbgleich?.(); assert.equal(sr.state.spieler.get(sid).infekt, 600);
  l.infekt = 300; biss(); assert.equal(l.infekt, 300, 'nicht erneut gesetzt');
  const a = frisch(), b = { ...a, x: a.x, z: a.z, blick: 0, anim: 'stehen', ebene: 0 };
  const c = { x: 0, z: 0, blick: 0, anim: 'stehen', ebene: 0, tempoF: 1 }, d = { ...c, infektF: INFEKT_TEMPO };
  const frei = { bewege: (x, z, nx, nz) => [nx, nz] };
  bewegeSpieler(c, { dx: 0, dz: 1, s: 0, b: 0, d: 0.1 }, frei); bewegeSpieler(d, { dx: 0, dz: 1, s: 0, b: 0, d: 0.1 }, frei);
  assert.ok(Math.abs(d.z / c.z - INFEKT_TEMPO) < 1e-6, 'Bewegung ×0,85 (gleiche Rechnung für Client und Server)');
  einst({ chance: 0 }); frisch(); biss(); assert.equal(lauf().infekt, 0);
  assert.equal(anstecken({ infekt: 0 }, { an: true, chance: 0.5, dauer: 9 }, () => 0.49), true); assert.equal(anstecken({ infekt: 0 }, { an: true, chance: 0.5, dauer: 9 }, () => 0.5), false);
});

test('aus = nie Ansteckung; wird sie ausgeschaltet, sind alle sofort gesund', () => {
  einst({ an: false }); const l = frisch(); biss(); assert.equal(l.infekt, 0);
  einst(); biss(); assert.ok(l.infekt > 0); einst({ an: false }); takte(0.1); assert.equal(l.infekt, 0); assert.equal(l.infektF, 1);
});

test('Uhr läuft draußen, ruht im Safehouse und am Boden', () => {
  einst(); const l = frisch(); biss(); takte(10); assert.ok(Math.abs(l.infekt - 590) < 0.2, 'draußen: ' + l.infekt);
  const s = sr.welt.start[0]; l.x = s.x; l.z = s.z; assert.ok(imSafehouse(sr, l), 'Startplatz = Safehouse');
  const vor = l.infekt; takte(10); assert.equal(l.infekt, vor, 'im Safehouse steht die Uhr');
  l.x = draussen.x; l.z = draussen.z; assert.ok(!imSafehouse(sr, l)); takte(5); assert.ok(l.infekt < vor - 4.9, 'wieder draußen: läuft');
});

test('Spritze: Gegenstand (selten in Funden), heilt die Infektion, nur wenn infiziert; Medikit/Verband heilen sie nicht', () => {
  einst(); const l = frisch(); assert.equal(GEGENSTAENDE.spritze.typ, 'heil');
  l.inv.hinzu('spritze', 1); l.inv.hinzu('medikit', 1); const ip = l.inv.plaetze.findIndex(p => p.id === 'spritze'), im = l.inv.plaetze.findIndex(p => p.id === 'medikit');
  assert.equal(benutzen(l, ip).ok, false); assert.match(benutzen(l, ip).text, /nicht infiziert/);
  biss(0); assert.equal(benutzen(l, im).ok, false, 'Medikit bei vollem Leben: nichts'); assert.ok(l.infekt > 0);
  const r = benutzen(l, ip); assert.ok(r.ok && r.aktion.art === 'heilen' && r.aktion.id === 'spritze');
  aktionStarten(sr, sid, r.aktion.art, r.aktion.dauer, { id: r.aktion.id }); takte(1); assert.ok(l.infekt > 0, 'dauert 2 s'); takte(r.aktion.dauer);
  assert.equal(l.infekt, 0); assert.equal(l.infektF, 1); assert.equal(l.inv.zaehle('spritze'), 0, 'verbraucht'); assert.equal(l.lp, 100);
  // Funde: selten, in Apotheke/Warenregal, Badschrank, Wohnhaus und Kofferraum
  for (const art of ['laden', 'badschrank', 'haus']) assert.ok(FUNDTABELLEN[art].includes('spritze'), art);
  let n = 0, alle = 0; for (let i = 0; i < 4000; i++) { const f = fuellen('auto', mulberry32(i)); alle++; if (f.some(x => x.id === 'spritze')) n++; }
  assert.ok(n > 0 && n / alle < 0.2, 'Kofferraum selten: ' + n / alle);
  assert.ok(FUNDTABELLEN.laden.filter(x => x === 'spritze').length / FUNDTABELLEN.laden.length < 0.1);
});

test('Folge „Boden“: Spieler geht zu Boden (kein Zombie), Infektion erledigt, Medikit hilft nicht gegen sie, Neustart gesund', () => {
  einst({ dauer: 5, folge: 'boden' }); const l = frisch(); biss(); takte(5.2);
  assert.ok(l.unten && l.lp === 0 && l.infekt === 0 && l.infektF === 1, 'am Boden');
  assert.equal(sr.zombies.lebend, 0, 'kein Zombie');
  l.inv.hinzu('medikit', 1); takte(0.5); assert.equal(l.infekt, 0);
  sr.neustart(sid, l); assert.ok(!l.unten && l.infekt === 0 && l.lp === 100);
});

test('Folge „Zombie“: Zombie entsteht am Ort, Spieler am Boden (Neustart-Ablauf)', () => {
  einst({ dauer: 5, folge: 'zombie' }); const l = frisch(); const x = l.x, z = l.z; biss(); takte(5.2);
  assert.ok(l.unten, 'Spieler fällt'); assert.equal(sr.zombies.lebend, 1);
  const zb = [...sr.zombies.liste.values()][0]; assert.ok(Math.hypot(zb.x - x, zb.z - z) < 1 && zb.verwandelt, 'Zombie an der Stelle');
  sr.zombies.liste.clear(); l.untenSek = 1e6; takte(0.2); assert.ok(l.frage === 1 || !l.unten, 'normaler Neustart-Ablauf: Frage');
  sr.neustartWahl(sid, 'neustart'); assert.ok(!l.unten && l.infekt === 0);
});

test('Bot (gleiche Folge, benutzt eine Spritze, wenn infiziert und eine da ist)', async () => {
  server.einstellungenAnwenden({ bots: { anzahl: 1, afk: 0, vertretung: 0 } });
  einst({ dauer: 5, folge: 'zombie' }); frisch();
  const [bid, b] = sr.bots.botListe()[0]; Object.assign(b, { x: draussen.x + 3, z: draussen.z, schutzT: 0, lp: 100, unten: false, infekt: 0, infektF: 1 }); b.inv.plaetze.length = 0;
  const bo = sr.bots.zustand?.get?.(bid) ?? {};
  sr.zombies.liste.clear();
  anstecken(b, sr.einst.ansteckung, () => 0); assert.ok(b.infekt > 0);
  b.inv.hinzu('spritze', 1);
  botVersorgen(sr, bid, b, bo, 50); assert.ok(b.aktion?.art === 'heilen' && b.aktion.id === 'spritze', 'Bot spritzt');
  takte(2.6); assert.equal(b.infekt, 0); assert.equal(b.inv.zaehle('spritze'), 0);
  // ohne Spritze: gleiche Folge wie beim Spieler (hier Zombie am Ort)
  Object.assign(b, { x: draussen.x + 3, z: draussen.z, schutzT: 0, lp: 100, unten: false }); anstecken(b, sr.einst.ansteckung, () => 0);
  const bx = b.x, bz = b.z; takte(5.2);
  assert.ok(b.unten === true || b.lp === 100, 'Bot fällt oder startet schon neu'); assert.equal(sr.zombies.lebend >= 1, true);
  const zb = [...sr.zombies.liste.values()].find(q => Math.hypot(q.x - bx, q.z - bz) < 1.5); assert.ok(zb, 'Zombie an der Stelle des Bots');
  server.einstellungenAnwenden({ bots: { anzahl: 0, afk: 0, vertretung: 0 } });
});

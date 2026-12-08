// Drei-Tage-Bogen (server/bogen.mjs, 0.49.0) gegen den echten Server: Ziel je Abschnitt als erste Aufgabenzeile, Nacht ab der Abenddämmerung mit Horde zum Safehouse,
// Sonnenaufgang → nächster Tag mit Menschen zum Retten, Menschen folgen und sind an der Safehouse-Tür gerettet, am letzten Tag Benzin abgeben → Evakuierung frei.
// Die Uhr steht (zeit_anhalten) und wird mit raum.zeit.stellen(h) gestellt; Spielzeit läuft von Hand (raum.schritt in 50-ms-Schritten).
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { Client } from '@colyseus/sdk';
import { matchMaker } from '@colyseus/core';
import { starte } from '../server/index.mjs';
import { freierPort, bis, offenerPlatz } from './hilfe.mjs';
import { grundwerte, laufzeit, vonOptionen } from '../server/einstellungen.mjs';
import { BARRIKADEN_ZIEL, FOLGE_NAH } from '../server/bogen.mjs';

let server, url;
const OPT = { zombies_grund: 0, zombies_je_spieler: 0, horde_je_spieler: 0, zombie_schaden: 0, bots: 0, afk_sekunden: 0, vertretung: 0,
  bogen: true, bogen_tage: 3, bogen_menschen: 2, bogen_benzin: 2, zeit_anhalten: true, zeit_start: 12 };
before(async () => { const port = await freierPort(); url = `http://127.0.0.1:${port}`; server = await starte({ port, leise: true, optionen: OPT }); });
after(async () => { await server.gracefullyShutdown(false).catch(() => {}); });

async function eintreten(name) {
  const c = new Client(url), r = await c.create('zombi3d', { name });
  const s = { meldung: [], aufgaben: [] };
  r.onMessage('meldung', m => s.meldung.push(m)); r.onMessage('aufgaben', a => s.aufgaben.push(a)); r.onMessage('*', () => {});
  await bis(() => r.state?.spieler?.has(r.sessionId));
  const raum = matchMaker.getLocalRoomById(r.roomId); raum.zombies.nachschubAn = false;
  return [r, s, raum];
}
const sim = (raum, sek) => { for (let i = 0; i < Math.round(sek / 0.05); i++) raum.schritt(0.05); };
const erste = raum => raum.aufgaben.ausgabe()[0];

test('Einstellungen: Bogen je Level, Vorgabe an mit 3 Tagen, 10 Menschen, 2 Kanistern; Tests ohne Angabe ohne Bogen', () => {
  const g = laufzeit(grundwerte());
  assert.deepEqual(g.bogen, { an: true, tage: 3, menschen: 10, benzin: 2 });
  assert.equal(laufzeit(vonOptionen({ zombies_grund: 0 })).bogen.an, false);
  assert.deepEqual(laufzeit(vonOptionen({ zombies_grund: 0, bogen: true, bogen_tage: 5, bogen_menschen: 4, bogen_benzin: 1 })).bogen, { an: true, tage: 5, menschen: 4, benzin: 1 });
});

test('Ablauf: Tag 1 Barrikaden → Nacht mit Horde zum Safehouse → Tag 2 Menschen retten → Tag 3 Benzin → Evakuierung frei', async () => {
  const [r, s, raum] = await eintreten('Anna');
  const b = raum.bogen, l = raum.lauf.get(r.sessionId);
  raum.zeit.stellen(12); sim(raum, 1);
  // Tag 1
  let e = erste(raum);
  assert.equal(e.id, 'bogen'); assert.equal(e.sym, '🔨'); assert.match(e.text, /^Tag 1\/3/); assert.equal(e.z, BARRIKADEN_ZIEL); assert.ok(e.ort, 'Ort: Safehouse');
  assert.ok(await bis(() => s.aufgaben.some(a => a[0]?.id === 'bogen')), 'Liste geht an die Spieler');
  assert.equal(raum.evak.noetig?.() ?? 0, 0, 'mit Bogen zählen die Aufgaben nicht für die Evakuierung');
  assert.equal(b.evakFrei(), false);
  // Nacht: ab der Abenddämmerung (dunkel > 0,5), Horde zieht zum Safehouse
  raum.zombies.einst.zombiesMax = 200;
  raum.zeit.stellen(22.5); sim(raum, 1);
  assert.equal(b.nacht, true); e = erste(raum); assert.equal(e.sym, '🌙');
  assert.ok(await bis(() => s.meldung.some(m => /Nacht beginnt/.test(m))));
  const k = b.safeOrt(), lz = raum.zombies.laermZuletzt;
  assert.ok(lz && Math.hypot(lz.x - k.x, lz.z - k.z) < 1, 'Hordenziel = Safehouse');
  assert.ok([...raum.zombies.liste.values()].some(z => z.horde), 'eine Horde ist unterwegs');
  // Sonnenaufgang → Tag 2: Menschen retten, auf der Karte stehen genug
  raum.zombies.liste.clear();
  raum.zeit.stellen(12); sim(raum, 1);
  assert.equal(b.nacht, false); assert.equal(b.tag, 2); assert.equal(b.nachtOk, 1);
  e = erste(raum); assert.equal(e.sym, '🧑‍🤝‍🧑'); assert.equal(e.z, 2); assert.equal(e.f, 0);
  assert.ok(raum.menschen.liste.size >= 2, 'Menschen aufgefüllt');
  // Ein Mensch schließt sich an, wer nah herangeht …
  const p = offenerPlatz(12);
  for (const m of raum.menschen.liste.values()) { m.x = p.x + 300; m.z = p.z + 300; }   // die anderen weit weg
  const m = raum.menschen.neu(p.x + FOLGE_NAH - 1.5, p.z);
  l.x = p.x; l.z = p.z; l.ebene = 0; l.fz = null;
  sim(raum, 1);
  assert.equal(m.folgt, r.sessionId, 'folgt dem Spieler');
  // … folgt ihm …
  l.x = p.x - 10; sim(raum, 4);
  assert.ok(Math.hypot(m.x - l.x, m.z - l.z) < 8, `folgt hinterher (${Math.hypot(m.x - l.x, m.z - l.z).toFixed(1)} m)`);
  // … und ist an der Safehouse-Tür in Sicherheit
  const t = b.tuerenSafehouse()[0]; assert.ok(t, 'Safehouse hat Türen');
  l.x = t.x + (t.nx ?? 0) * 6; l.z = t.z + (t.nz ?? 0) * 6; m.x = t.x + (t.nx ?? 0) * 3; m.z = t.z + (t.nz ?? 0) * 3; sim(raum, 1);
  assert.equal(raum.menschen.liste.has(m.kennung), false, 'aus der Welt (drinnen)');
  assert.equal(b.gerettet, 1); assert.equal(erste(raum).f, 1);
  assert.ok(await bis(() => s.meldung.some(x => /in Sicherheit \(1\/2\)/.test(x))));
  // Nacht 2 → Tag 3 = letzter Tag: Benzin
  raum.zeit.stellen(22.5); sim(raum, 1); raum.zombies.liste.clear();
  raum.zeit.stellen(12); sim(raum, 1);
  assert.equal(b.tag, 3); assert.equal(b.letzterTag, true);
  e = erste(raum); assert.equal(e.sym, '⛽'); assert.equal(e.z, 2); assert.equal(e.f, 0);
  assert.equal(b.evakFrei(), false);
  l.inv.hinzu('benzin', 2);
  l.x = p.x; l.z = p.z; sim(raum, 1);
  assert.equal(b.benzin, 0, 'draußen wird nichts abgegeben');
  l.x = raum.kiste.x; l.z = raum.kiste.z + 1; sim(raum, 1);
  assert.equal(b.benzin, 2); assert.equal(l.inv.zaehle('benzin'), 0);
  assert.equal(b.evakFrei(), true);
  assert.match(erste(raum).text, /Ruft im Safehouse Hilfe/);
  // eine weitere Nacht: der letzte Tag bleibt
  raum.zeit.stellen(22.5); sim(raum, 1); raum.zombies.liste.clear(); raum.zeit.stellen(12); sim(raum, 1);
  assert.equal(b.tag, 3); assert.equal(b.evakFrei(), true);
  await r.leave();
});

test('Ohne Bogen: keine Zeile, Evakuierung wie bisher', async () => {
  const [r0, , raum0] = await eintreten('Vorab'); const L = raum0.einst.level; await r0.leave();
  server.einstellungenAnwenden({ zombies: { level: { [L]: { bogen: false } } } });
  const [r, , raum] = await eintreten('Bernd');
  sim(raum, 1);
  assert.notEqual(erste(raum)?.id, 'bogen');
  assert.equal(raum.bogen.evakFrei(), true);
  await r.leave();
  server.einstellungenAnwenden({ zombies: { level: { [L]: { bogen: true } } } });
});

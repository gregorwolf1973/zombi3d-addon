// 0.31.0: Fahrzeuge sind nicht sicher – Zombies verteilen sich an den Scheiben, trommeln, zerbrechen sie und treffen dann Insassen; Fahrt, Panzer und neues Spiel;
// Bots am Steuer fahren davon, Mitfahrer steigen bei zerbrochener Scheibe aus.
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { Client } from '@colyseus/sdk';
import { matchMaker } from '@colyseus/core';
import { starte } from '../server/index.mjs';
import { SCHEIBEN, SEITEN, trommelStellen, scheibenEcken } from '../gemeinsam/scheiben.mjs';
import { FAHRZEUGE, FAHRKLASSE } from '../gemeinsam/fahrzeuge.mjs';
import { MERKMAL_TROMMELT, ZOMBIE_RADIUS, zombieMerkmal } from '../gemeinsam/regeln.mjs';
import { haltungSoll } from '../client/zombiehaltung.mjs';
import { grundwerte, laufzeit } from '../server/einstellungen.mjs';
import { STELLE_RAND, umWanne } from '../server/ki_auto.mjs';
import { freierPort, bis, warte, offenerPlatz } from './hilfe.mjs';

test('Daten: jede Art außer den Panzern hat Scheiben, Stellen liegen rundum außerhalb der Wanne; Vorgabe 50 s', () => {
  for (const [art, klasse] of Object.entries(FAHRKLASSE)) {
    assert.equal(!!SCHEIBEN[art], klasse !== 'panzer' && art !== 'skyranger', art);   // Skyranger: fährt wie ein Lkw, ist aber gepanzert (Boxer-Fahrgestell, keine Scheiben)
    if (klasse === 'panzer' || art === 'skyranger') continue;
    const st = trommelStellen(art, STELLE_RAND), m = FAHRZEUGE[art];
    assert.ok(st.length >= 4 && new Set(st.map(s => s.seite)).size >= 3, art + ': vorn und beide Seiten');
    for (const s of st) assert.ok(Math.abs(s.vor) >= m.l / 2 + ZOMBIE_RADIUS || Math.abs(s.quer) >= m.b / 2 + ZOMBIE_RADIUS, art + ': außerhalb der Wanne ' + JSON.stringify(s));
    for (let i = 0; i < st.length; i++) for (let j = i + 1; j < st.length; j++) assert.ok(Math.hypot(st[i].vor - st[j].vor, st[i].quer - st[j].quer) > 0.7, art + ': Abstand untereinander');
    for (let s = 0; s < SEITEN.length; s++) if (st.some(q => q.seite === s)) assert.equal(scheibenEcken(art, s).ecken.length, 4);
  }
  assert.equal(laufzeit(grundwerte()).fahr.scheibe, 50);
  // Weg um die Wanne: gegenüber geht es über die Ecken, nicht hindurch
  const f = { x: 0, z: 0, w: 0, kl: 4.4, kv: 0, b: 1.8 }, u = umWanne(f, -2, 0, { x: 1.4, z: 0 });
  assert.ok(u.ecke && Math.abs(u.ecke.z) > 2.2 && u.weg > 6, 'über eine Ecke: ' + JSON.stringify(u));
  assert.equal(umWanne(f, -2, 0, { x: -1.4, z: 1 }).ecke, null);
  // Darstellung: Trommelbewegung
  assert.ok(zombieMerkmal({ trommelt: true }) & MERKMAL_TROMMELT);
  assert.ok(haltungSoll(3, MERKMAL_TROMMELT, 0, Math.PI / 22).neigung > 0.12 && haltungSoll(3, 0, 0, 0.1).neigung === 0);
});

let server, url;
before(async () => { const port = await freierPort(); url = `http://127.0.0.1:${port}`; server = await starte({ port, leise: true, optionen: { zombies_grund: 0, zombies_je_spieler: 0, horde_je_spieler: 0, fahr_schluessel: false, fahr_scheibe: 9 } }); });
after(async () => { await server.gracefullyShutdown(false).catch(() => {}); });
async function eintreten(name, mit = null) {
  const c = new Client(url), raum = mit ? await c.joinById(mit.roomId, { name }) : await c.create('zombi3d', { name });
  raum.nachr = { meldung: [], fzt: [] };
  for (const k of Object.keys(raum.nachr)) raum.onMessage(k, m => raum.nachr[k].push(m));
  raum.onMessage('*', () => {});
  await bis(() => raum.state?.spieler?.has(raum.sessionId));
  return raum;
}
const serverRaum = r => matchMaker.getLocalRoomById(r.roomId);
const O = () => offenerPlatz(15);
function setze(sr, f, x, z, w = 0) { f.x = x; f.z = z; f.w = w; f.turm = w; f.v = 0; sr.welt.kollision.hind.versetze(f.k, x, z, w); sr.fahr.aktivieren(f); }
function rein(sr, sid, f) { const l = sr.lauf.get(sid), p = sr.fahr.platzNeben(f); l.x = p.x; l.z = p.z; assert.ok(sr.fahr.einsteigen(sid, f.k), 'eingestiegen in ' + f.art); return l; }
// n Zombies rund ums Fahrzeug, Blick zu ihm
function umstellen(sr, f, n, r = 6) {
  return Array.from({ length: n }, (_, i) => { const w = Math.PI / 2 + i * 2 * Math.PI / n, x = f.x + Math.sin(w) * r, z = f.z + Math.cos(w) * r, q = sr.zombies.spawn(x, z); q.blick = Math.atan2(f.x - x, f.z - z); q.reakT = 0; return q; });
}
function leeren(sr) { sr.zombies.nachschubAn = false; sr.zombies.liste.clear(); sr.fahr.neuStart(); }

test('Stehendes Auto: drei Zombies verteilen sich, trommeln, brechen die Scheibe und treffen dann; Aussteigen, Anfahren, neues Spiel', { timeout: 60000 }, async () => {
  const a = await eintreten('Angegriffen'), sr = serverRaum(a), opel = sr.fahr.liste.find(f => f.art === 'opel'), o = O();
  leeren(sr); setze(sr, opel, o.x, o.z, 0); const l = rein(sr, a.sessionId, opel); l.lp = 100; l.schutzT = 0;
  const zs = umstellen(sr, opel, 3), t0 = sr.zombies.zeit;
  assert.ok(await bis(() => zs.every(z => z.trommelt), 12000), 'alle drei trommeln: ' + zs.map(z => [z.zustand, z.auto?.i, sr.fahr.abstand(opel, z.x, z.z).toFixed(2)]).join(' | '));
  for (const z of zs) assert.ok(sr.fahr.abstand(opel, z.x, z.z) > ZOMBIE_RADIUS - 0.02 && sr.fahr.abstand(opel, z.x, z.z) < 1.2, 'an der Karosserie, nicht darin: ' + sr.fahr.abstand(opel, z.x, z.z));
  assert.equal(new Set(zs.map(z => z.auto.i)).size, 3, 'jeder an seiner Stelle');
  assert.equal(l.lp, 100, 'hinter heiler Scheibe unverletzt'); assert.ok(opel.glas > 0 && opel.glas < 1 && opel.seiten > 0, 'Anriss: ' + opel.glas);
  assert.ok(await bis(() => a.nachr.fzt.length > 2 && a.nachr.meldung.some(m => /trommeln/.test(m))), 'hörbar und gemeldet');
  assert.ok(await bis(() => a.state.fahrzeuge.get(String(opel.k))?.glas > 0), 'Schaden im Zustand');
  assert.ok(await bis(() => opel.glas === 1, 8000), 'Scheibe bricht');
  const dauer = sr.zombies.zeit - t0; assert.ok(dauer > 3 && dauer < 12, 'drei Zombies, 9 s je Zombie: ' + dauer.toFixed(1));
  assert.ok(a.nachr.fzt.some(m => m[0] === opel.k && m[2] === 1)); assert.ok(await bis(() => l.lp < 100, 3000), 'jetzt treffen sie');
  assert.ok(await bis(() => a.state.fahrzeuge.get(String(opel.k)).glas === 100));
  // Anfahren schüttelt sie ab und schützt
  l.lp = 100; l.schutzT = 0; opel.v = 6;
  sr.fahr.abschuetteln(opel); assert.ok(zs.every(z => z.taumelT > 0 && !z.trommelt), 'abgeschüttelt'); assert.ok(!sr.fahr.ausgesetzt().has(a.sessionId), 'in Fahrt geschützt');
  sr.zombies.liste.clear(); opel.v = 0; assert.ok(sr.fahr.ausgesetzt().has(a.sessionId));
  assert.ok(sr.fahr.aussteigen(a.sessionId) && l.fz === null, 'Aussteigen geht');
  sr.neuesSpiel(); assert.equal(opel.glas, 0); assert.equal(opel.seiten, 0);
  assert.ok(await bis(() => a.state.fahrzeuge.get(String(opel.k))?.glas === 0), 'neues Spiel: Scheiben heil');
  await a.leave();
});

test('Fahrend und im Panzer sicher; Anfahren per Eingabe schüttelt ab', { timeout: 40000 }, async () => {
  const a = await eintreten('Sicher'), sr = serverRaum(a), opel = sr.fahr.liste.find(f => f.art === 'opel'), leo = sr.fahr.liste.find(f => f.art === 'leopard'), o = O();
  leeren(sr); setze(sr, leo, o.x, o.z, 0); leo.platt = false; const l = rein(sr, a.sessionId, leo); l.lp = 100; l.schutzT = 0;
  const zs = umstellen(sr, leo, 3, 8); await warte(2500);
  assert.ok(zs.every(z => !z.ziel && !z.trommelt) && leo.glas === 0 && l.lp === 100, 'Panzer: niemand bemerkt die Insassen');
  sr.fahr.aussteigen(a.sessionId); sr.zombies.liste.clear(); setze(sr, leo, o.x + 14, o.z - 14, 0); setze(sr, opel, o.x, o.z - 8, 0); rein(sr, a.sessionId, opel);
  const z = umstellen(sr, opel, 1, 4)[0]; assert.ok(await bis(() => z.trommelt, 8000), 'trommelt');
  const vor = opel.z; for (let i = 0; i < 30; i++) { a.send('f', [i + 1, 1, 0, 0, 0.05, 2, 0]); await warte(50); }
  assert.ok(opel.z - vor > 4, 'gefahren'); assert.ok(!z.trommelt && l.lp === 100, 'abgeschüttelt, unverletzt');
  await a.leave();
});

test('Bots: am Steuer wegfahren; als Mitfahrer bei zerbrochener Scheibe aussteigen', { timeout: 60000 }, async () => {
  server.einstellungenAnwenden({ bots: { anzahl: 1 } });
  const a = await eintreten('Mensch'), sr = serverRaum(a), opel = sr.fahr.liste.find(f => f.art === 'opel'), o = O();
  leeren(sr); assert.ok(await bis(() => sr.bots.botListe().length === 1));
  const [bid, bl, b] = sr.bots.botListe()[0]; bl.schutzT = 999;
  setze(sr, opel, o.x, o.z - 8, 0); const l = sr.lauf.get(a.sessionId); l.schutzT = 999;
  rein(sr, bid, opel); rein(sr, a.sessionId, opel); assert.equal(opel.insassen[0], bid);
  const z = umstellen(sr, opel, 1, 3)[0]; z.x = opel.x + 1.5; z.z = opel.z; z.blick = -Math.PI / 2; const start = { x: opel.x, z: opel.z };
  assert.ok(await bis(() => Math.hypot(opel.x - start.x, opel.z - start.z) > 4, 12000), 'der Bot fährt davon: ' + [opel.x - start.x, opel.z - start.z]);
  assert.equal(bl.fz, opel.k);
  // Mitfahrer: Mensch am Steuer, Scheibe kaputt
  sr.zombies.liste.clear(); assert.ok(await bis(() => !b.fahrt && opel.v === 0, 8000), 'hält wieder an');
  sr.fahr.aussteigen(bid); sr.fahr.aussteigen(a.sessionId); setze(sr, opel, o.x, o.z, 0); sr.fahr.neuStart(); rein(sr, a.sessionId, opel); rein(sr, bid, opel);
  b.befehl = { art: 'ein', k: opel.k }; opel.glas = 1; umstellen(sr, opel, 2, 3);
  assert.ok(await bis(() => bl.fz === null, 12000), 'Bot steigt aus'); await warte(700);
  assert.ok(bl.fz === null && b.befehl?.art === 'ein', 'bleibt draußen, solange sie am Wagen sind');
  await a.leave(); server.einstellungenAnwenden({ bots: { anzahl: 0 } });
});

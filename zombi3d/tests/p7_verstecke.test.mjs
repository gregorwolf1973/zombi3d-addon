// P7.4: Verstecke – Orte in den Häusern, hinein/heraus über das Netz (unsichtbar, unverwundbar, nichts tun), Zeugen holen einen heraus,
// wer nicht gesehen wurde, bleibt meist unentdeckt; Bots verstecken sich mit.
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { Client } from '@colyseus/sdk';
import { matchMaker } from '@colyseus/core';
import { starte } from '../server/index.mjs';
import { versteckListe, naechstesVersteck } from '../gemeinsam/versteckorte.mjs';
import { VersteckSpiel, FINDE_CHANCE } from '../server/versteckspiel.mjs';
import { sys, mulberry } from './ki_hilfe.mjs';
import { welt, freierPort, bis, warte } from './hilfe.mjs';

const inn = welt.innen, orte = versteckListe(inn);

// freies Versteck, vor dem ein Zombie in 2–3 m Abstand mit freier Sicht stehen kann
function platzMitSicht() {
  for (const v of orte) for (let w = 0; w < 16; w++) {
    const x = v.x + Math.sin(w * 0.39) * 2.2, z = v.z + Math.cos(w * 0.39) * 2.2;
    if (inn.hausAn(x, z) === v.haus && !welt.kollision.blockiert(x, z, 0.4, v.ebene) && welt.kollision.sichtfreiBreit(x, z, v.x, v.z, 0.35, v.ebene) && v.ebene === 0) return { v, x, z };
  }
  throw new Error('kein Platz');
}
function raumBau(seed = 3) {
  const s = sys({ suchen: false }, seed), meld = [];
  const raum = { welt, zombies: s, einst: s.einst, lauf: new Map(), zeit: null, onMessage() {}, clientSenden: (id, a, d) => meld.push([id, a, d]) };
  return { raum, s, meld, spiel: new VersteckSpiel(raum) };
}
const figur = v => ({ x: v.x, z: v.z, ebene: v.ebene, blick: 0, anim: 'stehen', zielt: 0, lp: 100, versteckt: null, unten: false, fz: null });

test('Verstecke in vielen Häusern: Schränke und Betten, die Stelle davor ist frei, Ids eindeutig', () => {
  assert.ok(orte.length > 250, orte.length + ' Verstecke');
  assert.equal(new Set(orte.map(o => o.id)).size, orte.length);
  for (const art of ['schrank', 'bett']) assert.ok(orte.filter(o => o.art === art).length > 80, art);
  assert.ok(new Set(orte.map(o => o.haus)).size > 100);
  const zu = orte.filter(o => welt.kollision.blockiert(o.x, o.z, 0.38, o.ebene)); assert.ok(zu.length <= orte.length * 0.005, `Stelle davor blockiert (höchstens 0,5 %): ${zu.map(o => o.id).join(' ')}`);   // (1,5-km-Karte: Baumstämme und Autos draußen)
  const o = orte[0]; assert.equal(naechstesVersteck(orte, o.x + 0.3, o.z, o.ebene)?.id, o.id); assert.equal(naechstesVersteck(orte, o.x + 30, o.z + 30, 5), null);
});

test('Wer gesehen wird, wird herausgeholt; die Zombies suchen auch ohne die Einstellung „gründlich suchen“', () => {
  const { v, x, z } = platzMitSicht(), { raum, s, meld, spiel } = raumBau(), l = figur(v); raum.lauf.set('a', l);
  const zo = s.spawn(x, z, undefined, v.ebene); zo.ziel = 'a'; zo.verloren = 0; zo.reakT = 0;
  assert.ok(spiel.betreten('a', v.id)); assert.equal(l.versteckt, v.id); assert.equal(zo.ziel, null); assert.equal(zo.suche.gesehen, v.id);
  const sp = new Map([['a', l]]); for (let t = 0; t < 300 && l.versteckt; t++) s.schritt(0.05, sp, () => {});
  assert.equal(l.versteckt, null, 'herausgeholt'); assert.equal(zo.ziel, 'a'); assert.ok(meld.some(m => /entdeckt/.test(m[2])));
});

test('Ungesehen versteckt: der Zombie davor greift nicht an; Nachsehen findet nur manchmal; belegt nur einer', () => {
  const { v, x, z } = platzMitSicht(), { raum, s, spiel } = raumBau(), l = figur(v); raum.lauf.set('a', l); raum.lauf.set('b', figur(v));
  assert.ok(spiel.betreten('a', v.id)); assert.ok(!spiel.betreten('b', v.id), 'belegt');
  const zo = s.spawn(x, z, undefined, v.ebene); let schaden = 0; const sp = new Map([['a', l]]);
  for (let t = 0; t < 100; t++) s.schritt(0.05, sp, () => { schaden++; });
  assert.equal(schaden, 0); assert.equal(zo.ziel ?? null, null);
  s.rnd = mulberry(9); let n = 0; for (let i = 0; i < 400; i++) if (spiel.v.findet(spiel.v.liste.get(v.id), zo)) n++;
  assert.ok(Math.abs(n / 400 - FINDE_CHANCE[1]) < 0.1, n + ' von 400');
  l.unten = true; spiel.schritt(); assert.equal(l.versteckt, null, 'wer liegt, ist nicht versteckt'); assert.equal(spiel.v.von('a'), null);
});

let server, url;
before(async () => { const port = await freierPort(); url = `http://127.0.0.1:${port}`; server = await starte({ port, leise: true, optionen: { zombies_grund: 0, zombies_je_spieler: 0, horde_je_spieler: 0, bots: 1, afk_sekunden: 0 } }); });
after(async () => { await server.gracefullyShutdown(false).catch(() => {}); });

test('Über das Netz: hinein, unsichtbar und still, Türen/Schüsse gesperrt, heraus; ein Bot in der Nähe versteckt sich mit', async () => {
  const c = new Client(url), r = await c.create('zombi3d', { name: 'Vera' }); r.onMessage('*', () => {});
  await bis(() => r.state?.spieler?.has(r.sessionId));
  const raum = matchMaker.getLocalRoomById(r.roomId); raum.zombies.nachschubAn = false; raum.zombies.liste.clear();
  const paar = orte.map(a => [a, orte.find(b => b !== a && b.haus === a.haus && b.ebene === a.ebene && Math.hypot(a.x - b.x, a.z - b.z) < 8 && welt.kollision.sichtfreiBreit(a.x, a.z, b.x, b.z, 0.35, a.ebene))]).find(p => p[1] && p[0].ebene === 0);
  assert.ok(paar, 'Haus mit zwei Verstecken'); const [v] = paar;
  const l = raum.lauf.get(r.sessionId); Object.assign(l, { x: v.x, z: v.z, ebene: v.ebene });
  const [bid, bot] = [...raum.lauf].find(([, q]) => q.bot); Object.assign(bot, { x: v.x, z: v.z, ebene: v.ebene });
  r.send('verstecken', v.id);
  assert.ok(await bis(() => (r.state.spieler.get(r.sessionId).flags & 16) !== 0), 'Flag im Netz');
  const vor = [l.x, l.z]; r.send('e', [1, 1, 0, 0, 0.05, 0, 0]); r.send('schlag', 0); await warte(300);
  assert.deepEqual([l.x, l.z], vor, 'bleibt stehen'); assert.ok(!(l.klingT > 0), 'kein Schlag');
  raum.spielerGetroffen(r.sessionId, 20); assert.equal(Math.round(l.lp), 100);
  assert.ok(await bis(() => !!bot.versteckt, 12000), 'der Bot macht mit'); assert.notEqual(bot.versteckt, l.versteckt);
  r.send('verstecken'); assert.ok(await bis(() => (r.state.spieler.get(r.sessionId).flags & 16) === 0));
  assert.ok(await bis(() => !bot.versteckt, 12000), 'Bot kommt wieder heraus (' + bid + ')');
  await r.leave();
});

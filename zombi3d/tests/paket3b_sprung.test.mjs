// Paket 3b (9.12.): Bots auf freiem Feld „sprangen vor“, gewannen aber kein Gelände und legten sich am selben Fleck wieder hin.
// Ursache: ein angefangener Sprung (Feuerüberfall, Aufhelfen …) wurde unterbrochen; danach galt die alte Startzeit als „Zeit abgelaufen = angekommen“ (server/botgefecht.mjs).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { gefechtSchritt, ueberfallSchritt, GF } from '../server/botgefecht.mjs';
import { beschussMelden } from '../server/botlage.mjs';

const abst = (a, b) => Math.hypot(a.x - b.x, a.z - b.z);
function raumMit() {
  const lauf = new Map(), kollision = { blockiert: () => false, sichtfrei: () => true, sichtfreiBreit: () => true, baeume: [], hind: null, buesche: [], kreiseBei: () => [] };
  return { einst: { spielart: 'gefecht' }, lauf, gesagt: [], welt: { kollision, gelaende: { hoeheAn: () => 0 }, innen: null }, zombies: { liste: new Map(), zeit: 100 },
    bots: { zeit: 100, sagen() {}, botListe: () => [...lauf].filter(([, l]) => l.bot).map(([s, l]) => [s, l, l.bot]), naechsterMensch: () => null } };
}
const bot = (raum, sid, x, z) => { const l = { x, z, ebene: 0, seite: 'bw', lp: 100, unten: false, w: { aktiv: 1, plaetze: [{ art: 'gewehr', mag: 30 }], munition: {} } }; l.bot = { nr: raum.lauf.size, plan: {}, ein: {}, taktik: 'vor' }; raum.lauf.set(sid, l); return l; };
const feind = raum => { const s = { id: 'n1', x: 0, z: -50, ebene: 0, soldat: 'schuetze', seite: 'n' }; raum.zombies.liste.set('n1', s); return { z: s, d: 50 }; };
const schritt = (raum, sid, l, ziel) => { ziel.d = abst(l, ziel.z); l.bot.tun = null; l.bot.feuer = ziel.z.id; return gefechtSchritt(raum, sid, l, l.bot, ziel, 80); };

test('unterbrochener Sprung läuft danach weiter, statt am selben Fleck als „angekommen“ zu gelten', () => {
  const raum = raumMit(), l = bot(raum, 'b1', 0, 0), ziel = feind(raum);
  schritt(raum, 'b1', l, ziel); raum.bots.zeit += GF.feuer[1] + 0.5; l.bot.gf.phase = 'feuer'; l.bot.gf.bis = 0;
  schritt(raum, 'b1', l, ziel); const g = l.bot.gf;
  assert.equal(g.phase, 'hin', 'Sprung begonnen'); assert.ok(raum.bots.sprung?.sid === 'b1');
  const p = { ...g.p }; assert.ok(abst(p, l) > 5, 'Sprungziel liegt weit weg: ' + abst(p, l).toFixed(1));
  // 12 s lang kümmert sich etwas anderes um den Bot (Feuerüberfall, Aufhelfen): gefechtSchritt läuft nicht
  raum.bots.zeit += 12;
  schritt(raum, 'b1', l, ziel);
  assert.equal(g.phase, 'hin', 'weiter unterwegs, nicht „angekommen“'); assert.equal(l.bot.tun?.key, 'deckung'); assert.deepEqual({ x: l.bot.tun.ziel.x, z: l.bot.tun.ziel.z }, { x: p.x, z: p.z });
  l.x = p.x; l.z = p.z; raum.bots.zeit += 0.3; schritt(raum, 'b1', l, ziel);
  assert.equal(g.phase, 'feuer', 'am Ziel angekommen');
});

test('Zeit abgelaufen, aber kaum Gelände gewonnen: kein „Stellung!“, Platz gemieden, hier hinlegen', () => {
  const raum = raumMit(), l = bot(raum, 'b1', 0, 0), ziel = feind(raum);
  schritt(raum, 'b1', l, ziel); l.bot.gf.phase = 'feuer'; l.bot.gf.bis = 0; schritt(raum, 'b1', l, ziel);
  assert.equal(l.bot.gf.phase, 'hin'); const p = l.bot.gf.p;
  for (let t = 0; t < 12; t++) { raum.bots.zeit += 1; l.bot.lageT = 1; schritt(raum, 'b1', l, ziel); }   // steht die ganze Zeit (Aufstehen/blockiert), kommt nicht voran
  assert.equal(l.bot.gf.p.hier, true, 'liegt, wo er ist'); assert.ok(l.bot.schlecht?.some(q => q.x === p.x && q.z === p.z), 'Ziel gemieden'); assert.equal(raum.bots.sprung, null, 'Sperre frei');
});

test('Feuerüberfall unterbricht den Sprung: die Sperre für die anderen wird frei', () => {
  const raum = raumMit(), l = bot(raum, 'b1', 0, 0); l.bot.taktik = null; raum.bots.sprung = { sid: 'b1', bis: 200 };
  beschussMelden(raum, 'bw', { x: 0, z: -50, bei: { x: 0, z: 0 } });
  assert.equal(ueberfallSchritt(raum, 'b1', l, l.bot), true); assert.equal(raum.bots.sprung, null);
});

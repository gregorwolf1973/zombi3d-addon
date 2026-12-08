// 0.99.18 Gregor: „Die Bots laufen beim Angriff planlos herum, rennen gegen Büsche, einer schießt im Stehen. Wird geschossen und nicht angegriffen: alle in Deckung.
// Beim Angriff gibt einer Feuerschutz, die anderen springen vor. Ohne Deckung hinlegen.“ (server/botgefecht.mjs, botlage.mjs UEBERFALL)
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { gefechtSchritt, ueberfallSchritt, feuerschutzSid, GF } from '../server/botgefecht.mjs';
import { beschussMelden } from '../server/botlage.mjs';
import { deckungSuchen } from '../server/gegner_deckung.mjs';

const abst = (a, b) => Math.hypot(a.x - b.x, a.z - b.z);
// offene Ebene; mauer: niedrige Mauer quer bei z = -5 (x −4…4) zwischen den Bots (z ≈ 0) und dem Feind (z = −50); busch: großer Busch bei (0, −5)
function raumMit({ mauer = false, busch = false } = {}) {
  const lauf = new Map(), gesagt = [];
  const strahl = (x0, z0, x1, z1) => { if (!mauer || (z0 + 5) * (z1 + 5) > 0) return 1; const t = (z0 + 5) / (z0 - z1), x = x0 + (x1 - x0) * t; return Math.abs(x) <= 4 ? t : 1; };
  const B = busch ? [{ x: 0, z: -5, r: 1.5, tief: 1.5 }] : [];
  const kollision = { blockiert: () => false, sichtfrei: () => true, sichtfreiBreit: () => true, baeume: [], hind: mauer ? { strahl } : null, buesche: B,
    kreiseBei: (x, z, r) => B.filter(b => Math.hypot(b.x - x, b.z - z) < b.r + r) };
  const raum = { einst: { spielart: 'gefecht' }, lauf, gesagt, welt: { kollision, gelaende: { hoeheAn: () => 0 }, innen: null }, zombies: { liste: new Map(), zeit: 100 },
    bots: { zeit: 100, sagen: (sid, t) => gesagt.push([sid, t]), botListe: () => [...lauf].filter(([, l]) => l.bot).map(([s, l]) => [s, l, l.bot]).sort((a, b) => a[2].nr - b[2].nr), naechsterMensch: () => null } };
  return raum;
}
const bot = (raum, sid, x, z, waffe = 'gewehr', mehr = {}) => {
  const l = { x, z, ebene: 0, seite: 'bw', lp: 100, unten: false, w: { aktiv: 1, plaetze: [{ art: waffe, mag: 30 }], munition: {} } };
  l.bot = { nr: raum.lauf.size, plan: {}, ein: {}, ...mehr }; raum.lauf.set(sid, l); return l;
};
const feind = (raum, x = 0, z = -50) => { const s = { id: 'n1', x, z, ebene: 0, soldat: 'schuetze', seite: 'n' }; raum.zombies.liste.set('n1', s); return { z: s, d: 0 }; };
const schritt = (raum, sid, l, ziel) => { ziel.d = abst(l, ziel.z); l.bot.tun = null; l.bot.feuer = ziel.z.id;   /* wie denken(): jeder Takt neu */ return gefechtSchritt(raum, sid, l, l.bot, ziel, 60); };

test('ohne Deckung: hinlegen und liegend schießen, nicht im Stehen', () => {
  const raum = raumMit(), l = bot(raum, 'b1', 0, 0), ziel = feind(raum);
  assert.equal(schritt(raum, 'b1', l, ziel), true, 'entscheidet selbst (früher: stehen und schießen)');
  raum.bots.zeit += 5; schritt(raum, 'b1', l, ziel);
  assert.ok(l.bot.liegt || l.bot.liegtFeuer, 'liegt'); assert.ok(!l.bot.tun, 'läuft nicht herum');
});

test('hinter niedriger Deckung: hinlaufen, kurz anlegen, dann über die Deckung schießen', () => {
  const raum = raumMit({ mauer: true }), l = bot(raum, 'b1', 0, 0), ziel = feind(raum);
  schritt(raum, 'b1', l, ziel);
  const p = l.bot.tun?.ziel; assert.ok(p && l.bot.tun.key === 'deckung' && p.z < -3 && p.z > -5, 'zur Mauer');
  assert.equal(l.bot.feuer, null, 'im Lauf zur Deckung kein Feuer');
  l.x = p.x; l.z = p.z; raum.bots.zeit += 0.3; schritt(raum, 'b1', l, ziel);
  assert.ok(l.bot.liegt && !l.bot.feuer, 'angekommen: erst anlegen');
  raum.bots.zeit += GF.anlegen + 0.1; schritt(raum, 'b1', l, ziel);
  assert.ok(l.bot.feuer && !l.bot.liegtFeuer && /über Deckung/.test(l.bot.gedanke), l.bot.gedanke);
});

test('hängt fest: nach 2 s ohne Fortschritt Platz aufgeben, merken, hinlegen', () => {
  const raum = raumMit({ mauer: true }), l = bot(raum, 'b1', 0, 0), ziel = feind(raum);
  schritt(raum, 'b1', l, ziel); assert.equal(l.bot.tun?.key, 'deckung');
  raum.bots.zeit += 1; schritt(raum, 'b1', l, ziel); raum.bots.zeit += 1.5; schritt(raum, 'b1', l, ziel);
  assert.ok(l.bot.schlecht?.length === 1 && l.bot.liegtFeuer && !l.bot.tun, 'gibt auf und legt sich hin');
});

test('Büsche sind für Bots kein Laufziel', () => {
  const raum = raumMit({ busch: true }), k = raum.welt.kollision, gefahr = { x: 0, z: -50, e: 0 };
  assert.ok(deckungSuchen({ x: 0, z: 0 }, gefahr, k, () => 0.5, { min: 10, max: 80, wunsch: 45 }), 'Feindsoldaten nutzen den Busch weiter');
  assert.equal(deckungSuchen({ x: 0, z: 0 }, gefahr, k, () => 0.5, { min: 10, max: 80, wunsch: 45, buesche: false }), null);
});

test('Feuerüberfall: alle in die nächste Deckung bzw. hinlegen, Zuruf; mit Angriffsbefehl weiter', () => {
  const raum = raumMit({ mauer: true }), a = bot(raum, 'b1', 0, 0), c = bot(raum, 'b2', 30, 0), v = bot(raum, 'b3', -2, 1, 'gewehr', { taktik: 'vor' });
  beschussMelden(raum, 'bw', { x: 0, z: -50, bei: { x: 0, z: 0 } });
  assert.equal(ueberfallSchritt(raum, 'b1', a, a.bot), true);
  assert.equal(a.bot.tun?.key, 'deckung'); assert.ok(raum.gesagt.some(([, t]) => t === 'Feuerüberfall – Deckung!'));
  assert.equal(ueberfallSchritt(raum, 'b2', c, c.bot), true); assert.ok(c.bot.liegt && !c.bot.tun, 'keine Deckung in der Nähe: liegt');
  assert.equal(ueberfallSchritt(raum, 'b3', v, v.bot), false, 'Angriffsbefehl: kein Halt');
  raum.bots.zeit += 13; assert.equal(ueberfallSchritt(raum, 'b2', c, c.bot), false, 'nach 12 s ohne Schüsse vorbei');
});

test('Angriff: das MG gibt Feuerschutz und springt nicht, die anderen springen einzeln', () => {
  const raum = raumMit(), ziel = feind(raum);
  const g = bot(raum, 'b1', 0, 0, 'gewehr', { taktik: 'vor' }), m = bot(raum, 'b2', 6, 0, 'mg3', { taktik: 'vor' }), h = bot(raum, 'b3', -6, 0, 'gewehr', { taktik: 'vor' });
  for (const [s, l] of [['b1', g], ['b2', m], ['b3', h]]) schritt(raum, s, l, ziel);
  assert.equal(feuerschutzSid(raum, 'bw'), 'b2');
  const springer = new Set(); let mgZog = false;
  for (let i = 0; i < 40; i++) {
    raum.bots.zeit += 0.5;
    for (const [s, l] of [['b1', g], ['b2', m], ['b3', h]]) { schritt(raum, s, l, ziel); if (l.bot.tun?.key === 'deckung') { const p = l.bot.tun.ziel; l.x += Math.sign(p.x - l.x) * Math.min(2, Math.abs(p.x - l.x)); l.z += Math.sign(p.z - l.z) * Math.min(2, Math.abs(p.z - l.z)); } }
    const sp = raum.bots.sprung?.sid; if (sp) springer.add(sp);
    if (sp === 'b2' && !mgZog) { mgZog = true; assert.ok(abst(g, ziel.z) < abst(m, ziel.z) - GF.nachziehen + 2.5 && abst(h, ziel.z) < abst(m, ziel.z) - GF.nachziehen + 2.5, 'MG zieht erst nach, wenn die anderen weit voraus sind'); }
    assert.ok([g, m, h].filter(l => l.bot.tun?.key === 'deckung').length <= 1, 'immer nur einer im Sprung');
  }
  assert.ok(springer.has('b1') && springer.has('b3'), 'beide Schützen springen vor');
  assert.ok(raum.gesagt.some(([s, t]) => s === 'b2' && t === 'Feuerschutz!'), 'Kampfgespräch');
  assert.ok(m.z > Math.min(g.z, h.z), 'MG bleibt hinten');
});

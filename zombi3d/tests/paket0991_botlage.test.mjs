// 0.99.1 Gregor: „Die Bots weniger Rambo-like, realistische Einschätzung, gemeinsames Vorgehen.“ Lagebeurteilung der Spieler-Bots im Gefecht (server/botlage.mjs):
// Kräfteverhältnis, Ausweichen bei Übermacht und vor Panzern, Leine zum Menschen, gemeinsames Ziel, Verwundete gehen zurück, Befehle haben Vorrang.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { LAGE, urteilen, lageBeurteilen, lageSchritt, gemeinsamesZiel, leineHaelt, offenErlaubt, belebenErlaubt, feindBekannt, verwundetUnterwegs, richtungName } from '../server/botlage.mjs';
import { KLASSE_MANN } from '../gemeinsam/fahrzeuge.mjs';

const abst = (a, b) => Math.hypot(a.x - b.x, a.z - b.z);
// offene Ebene ohne Hindernisse; deckung(x, z) = true: dort ist man vor dem Feind verborgen
function welt(deckung = () => false) {
  return { innen: null, gelaende: { hoeheAn: () => 0 },
    kollision: { blockiert: () => false, sichtfrei: (x0, z0, x1, z1) => !deckung(x1, z1), sichtfreiBreit: () => true, kreiseBei: () => [], baeume: [], hind: null, buesche: [] } };
}
function inv(dinge = {}) { return { plaetze: Object.entries(dinge).map(([id, n]) => ({ id, n })), zaehle: id => dinge[id] ?? 0 }; }
function figur(x, z, mehr = {}) { return { x, z, ebene: 0, seite: 'bw', lp: 100, unten: false, fz: null, w: { plaetze: [{ art: 'gewehr', mag: 30 }, null], munition: {} }, inv: inv(), ...mehr }; }   // 0.99.20 mit Gewehr: ohne Schusswaffe haut der Bot ab
function raumMit(deckung) {
  const lauf = new Map(), gesagt = [];
  const raum = { einst: { spielart: 'gefecht' }, lauf, welt: welt(deckung), zombies: { liste: new Map(), zeit: 100 }, kolonnen: { liste: [] }, gesagt,
    bots: { zeit: 100, sagen: (sid, t) => gesagt.push([sid, t]),
      botListe: () => [...lauf].filter(([, l]) => l.bot).map(([s, l]) => [s, l, l.bot]),
      naechsterMensch(l) { let best = null; for (const [sid, m] of lauf) { if (m.bot || m.unten) continue; const d = abst(l, m); if (!best || d < best.d) best = { sid, l: m, d }; } return best; } } };
  return raum;
}
const bot = (raum, sid, x, z, mehr = {}) => { const l = figur(x, z, mehr); l.bot = { nr: raum.lauf.size, plan: {} }; raum.lauf.set(sid, l); return l; };
const soldat = (raum, id, x, z, seite = 'n') => { const s = { id, x, z, ebene: 0, soldat: 'schuetze', seite, tot: false }; raum.zombies.liste.set(id, s); return s; };
// was der Bot sieht (wie botkampf.lage): alle Feindsoldaten mit Sicht
const sicht = (raum, l) => [...raum.zombies.liste.values()].filter(z => z.seite !== l.seite).map(z => ({ z, d: abst(z, l), sicht: true, jagt: true })).sort((a, b) => a.d - b.d);

test('Urteil aus den Zahlen: angreifen ab 1,5:1, ausweichen ab 1:2, Übermacht ab 1:3 oder Panzer ohne Panzerabwehr', () => {
  assert.equal(urteilen(0, 3).urteil, 'ruhe');
  assert.equal(urteilen(2, 4).urteil, 'angreifen');
  assert.equal(urteilen(3, 3).urteil, 'halten');
  assert.deepEqual(urteilen(6, 3), { urteil: 'ausweichen', uebermacht: false });
  assert.deepEqual(urteilen(9, 3), { urteil: 'ausweichen', uebermacht: true });
  assert.deepEqual(urteilen(4, 6, true, false), { urteil: 'ausweichen', uebermacht: true }, 'Panzer, keine Panzerabwehr');
  assert.equal(urteilen(4, 6, true, true).urteil, 'angreifen', 'mit Panzerfaust zählt nur die Stärke');
  assert.deepEqual([KLASSE_MANN.spz, KLASSE_MANN.kpz], [4, 8]);
  assert.equal(richtungName({ x: 0, z: 0 }, { x: 50, z: -50 }), 'Nordost');
});

test('Lage: eigene Kräfte im 30-m-Umkreis, Feinde aus Sicht und Teammeldung (10 s), Kampfpanzer zählt 8 Mann, „Kontakt!“', () => {
  const raum = raumMit(), a = bot(raum, 'bot-1', 0, 0), c = bot(raum, 'bot-2', 6, 0);
  raum.lauf.set('anna', figur(-5, 3)); soldat(raum, 's9', 10, 10, 'bw');   // Mensch und befreundeter Soldat in der Nähe
  for (const [i, x] of [-8, 0, 8].entries()) soldat(raum, 'n' + i, x, -60);
  const lg = lageBeurteilen(raum, 'bot-1', a, a.bot, sicht(raum, a));
  assert.deepEqual([lg.feind, lg.eigen, lg.urteil], [3, 4, 'halten']);
  assert.ok(raum.gesagt.some(([s, t]) => s === 'bot-1' && /^Kontakt! Nord, 60 m!/.test(t)), 'meldet den Kontakt mit Richtung');
  // der zweite Bot sieht nichts, weiß aber aus der Meldung von drei Feinden; das Team gilt als im Feindkontakt (Planer: keine Sucher)
  assert.equal(lageBeurteilen(raum, 'bot-2', c, c.bot, []).feind, 3);
  assert.ok(feindBekannt(raum, 'bw'));
  // Kampfpanzer der Gegenseite in 80 m: 3 + 8 gegen 4, keine Panzerabwehr → ausweichen mit Übermacht
  raum.kolonnen.liste.push({ seite: 'n', glieder: [{ art: 't80', x: 0, z: -80 }] });
  raum.bots.zeit += 1.1;
  let l2 = lageBeurteilen(raum, 'bot-1', a, a.bot, sicht(raum, a));
  assert.deepEqual([l2.feind, l2.panzer, l2.urteil, l2.uebermacht], [11, true, 'ausweichen', true]);
  // mit Panzerfaust in der Gruppe: noch 11:4 → ausweichen, aber keine Übermacht mehr
  a.w.plaetze = [{ art: 'panzerfaust', mag: 1 }]; raum.bots.zeit += 1.1;
  l2 = lageBeurteilen(raum, 'bot-1', a, a.bot, sicht(raum, a));
  assert.deepEqual([l2.pzAbw, l2.urteil, l2.uebermacht], [true, 'ausweichen', false]);
  // höchstens einmal je Sekunde gerechnet
  raum.kolonnen.liste.length = 0; raum.bots.zeit += 0.3;
  assert.equal(lageBeurteilen(raum, 'bot-1', a, a.bot, sicht(raum, a)), l2, 'innerhalb von LAGE.takt dieselbe Lage');
  // Meldungen verfallen nach 10 s
  raum.bots.zeit += LAGE.melden + 1;
  assert.equal(lageBeurteilen(raum, 'bot-2', c, c.bot, []).urteil, 'ruhe'); assert.ok(!feindBekannt(raum, 'bw'));
});

test('Ausweichen bei Übermacht: sprungweise weg vom Feind, Richtung Mensch, mit Zuruf; wer liegt, wird nicht ohne Rauch geholt', () => {
  const raum = raumMit(), a = bot(raum, 'bot-1', 0, 0); raum.lauf.set('anna', figur(0, 40));
  for (let i = 0; i < 6; i++) soldat(raum, 'n' + i, i * 3 - 8, -50);
  const lg = lageBeurteilen(raum, 'bot-1', a, a.bot, sicht(raum, a)); assert.equal(lg.urteil, 'ausweichen');
  const m = raum.bots.naechsterMensch(a);
  assert.equal(lageSchritt(raum, 'bot-1', a, a.bot, m), true);
  const p = a.bot.tun?.ziel; assert.ok(p && a.bot.tun.key === 'absetzen' && a.bot.tun.rennen, 'setzt sich ab');
  assert.ok(abst(p, lg.schwer) > abst(a, lg.schwer) + 5 && abst(p, m.l) < m.d, 'weg vom Feind, zum Menschen hin');
  assert.equal(a.bot.feuer, null, 'im Sprung kein Feuer');
  assert.ok(raum.gesagt.some(([, t]) => t === 'Feind überlegen, setze mich ab!' || t === 'Allein gegen viele – ich hau ab!'));   // 0.99.20 allein gegen Übermacht: abhauen
  // Kamerad am Boden: bei „ausweichen“ nicht hinlaufen, sondern niederhalten (keine Rauchgranate da)
  const liegt = { sid: 'anna', l: m.l, d: m.d };
  assert.equal(belebenErlaubt(raum, 'bot-1', a, a.bot, liegt), false); assert.equal(a.bot.niederhalten, true);
  assert.equal(lageSchritt(raum, 'bot-1', a, a.bot, m), false, 'niederhalten: kein Absetzen');
  a.bot.niederhalten = false; a.bot.lage = { ...lg, urteil: 'halten' };
  assert.equal(belebenErlaubt(raum, 'bot-1', a, a.bot, liegt), true, 'Lage ausgeglichen: hin');
});

test('Leine 35 m bei bekanntem Feind, kein Sprung über freies Feld ohne Überlegenheit', () => {
  const raum = raumMit(), a = bot(raum, 'bot-1', 0, 0), c = bot(raum, 'bot-2', 3, 0), d = bot(raum, 'bot-3', -3, 0);
  raum.lauf.set('anna', figur(0, 50)); soldat(raum, 'n1', 0, -70); soldat(raum, 'n2', 5, -70);
  const lg = lageBeurteilen(raum, 'bot-1', a, a.bot, sicht(raum, a)); assert.equal(lg.urteil, 'angreifen');
  const m = raum.bots.naechsterMensch(a); assert.ok(m.d > LAGE.leine);
  assert.equal(lageSchritt(raum, 'bot-1', a, a.bot, m), true);
  assert.ok(a.bot.tun && abst(a.bot.tun.ziel, m.l) < m.d - 5, 'zurück zum Menschen');
  assert.equal(leineHaelt(raum, a, a.bot, { x: 0, z: 0 }), false); assert.equal(leineHaelt(raum, a, a.bot, { x: 0, z: 30 }), true);
  assert.equal(offenErlaubt(a.bot), true, 'überlegen: offener Sprung erlaubt');
  for (const u of ['halten', 'ausweichen']) assert.equal(offenErlaubt({ lage: { urteil: u } }), false, u);
  assert.equal(offenErlaubt({ lage: { urteil: 'halten' }, taktik: 'vor' }), true, 'auf Befehl „Vorrücken“');
  assert.equal(offenErlaubt({ lage: { urteil: 'ausweichen' }, taktik: 'vor' }), true, 'Befehl hat Vorrang');
  assert.equal(offenErlaubt({ lage: { urteil: 'ausweichen', uebermacht: true }, taktik: 'vor' }), false, 'außer bei Übermacht');
  // auf Befehl gilt keine Leine
  a.bot.taktik = 'halten'; assert.equal(leineHaelt(raum, a, a.bot, { x: 0, z: 0 }), true);
  assert.equal(lageSchritt(raum, 'bot-1', a, a.bot, m), false);
});

test('Gemeinsames Ziel: worauf der Mensch schießt, sonst der zuerst gemeldete', () => {
  const raum = raumMit(), a = bot(raum, 'bot-1', 0, 0), anna = figur(-4, 0); raum.lauf.set('anna', anna);
  const s1 = soldat(raum, 'n1', 0, -40); raum.bots.zeit = 100;
  lageBeurteilen(raum, 'bot-1', a, a.bot, sicht(raum, a));
  const s2 = soldat(raum, 'n2', 30, -40); raum.bots.zeit = 101.5;
  lageBeurteilen(raum, 'bot-1', a, a.bot, sicht(raum, a));
  const zs = sicht(raum, a);
  assert.equal(gemeinsamesZiel(raum, a, zs, 100)?.z, s1, 'der zuerst gemeldete');
  anna.schussMeld = { t: raum.bots.zeit, x: anna.x, z: anna.z, w: Math.atan2(s2.x - anna.x, s2.z - anna.z) };   // Anna schießt auf n2
  raum.bots.zeit += 1.1; lageBeurteilen(raum, 'bot-1', a, a.bot, zs);
  assert.equal(gemeinsamesZiel(raum, a, zs, 100)?.z, s2, 'das Ziel des Menschen');
  assert.equal(gemeinsamesZiel(raum, a, zs, 30), null, 'außer Reichweite: eigenes Ziel');
  assert.equal(gemeinsamesZiel(raum, a, zs, 100, id => id === 'n2'), null, 'Bahn versperrt: eigenes Ziel');
});

test('Verwundet (< 40 % LP): erst hinter Deckung, dann verbinden; mit Befehl wie bisher', () => {
  // Deckung: alles nördlich von z = 8 ist vom Feind im Süden aus nicht zu sehen
  const raum = raumMit((x, z) => z > 8), a = bot(raum, 'bot-1', 0, 0, { lp: 30, inv: inv({ verband: 2 }) });
  raum.lauf.set('anna', figur(0, 15)); bot(raum, 'bot-2', 4, 2);
  soldat(raum, 'n1', 0, -40); soldat(raum, 'n2', 3, -40);
  lageBeurteilen(raum, 'bot-1', a, a.bot, sicht(raum, a));
  assert.equal(verwundetUnterwegs(a, a.bot), true, 'noch nicht verbinden');
  const m = raum.bots.naechsterMensch(a);
  assert.equal(lageSchritt(raum, 'bot-1', a, a.bot, m), true);
  assert.equal(a.bot.tun?.key, 'verwundet'); assert.ok(a.bot.tun.ziel.z > 8, 'Deckung abseits vom Feind'); assert.equal(a.bot.zurDeckung, true);
  assert.ok(raum.gesagt.some(([, t]) => t === 'Verwundet, verbinde mich!'));
  assert.ok(raum.bots.sichernBis > raum.bots.zeit, 'die anderen sichern (kein Sprung)');
  Object.assign(a, { x: a.bot.tun.ziel.x, z: a.bot.tun.ziel.z });   // angekommen
  assert.equal(lageSchritt(raum, 'bot-1', a, a.bot, m), true);
  assert.equal(a.bot.liegt, true); assert.equal(verwundetUnterwegs(a, a.bot), false, 'jetzt verbinden');
  // Befehl hat Vorrang
  const b2 = bot(raum, 'bot-3', 0, 0, { lp: 30, inv: inv({ verband: 1 }) }); b2.bot.befehl = { art: 'deck', fuer: 'anna' };
  lageBeurteilen(raum, 'bot-3', b2, b2.bot, sicht(raum, b2));
  assert.equal(verwundetUnterwegs(b2, b2.bot), false);
});

test('Befehl hat Vorrang: ausweichen nur bei Übermacht (≥ 3:1 oder Panzer ohne Panzerabwehr), dann „Feind überlegen“', () => {
  const raum = raumMit(), a = bot(raum, 'bot-1', 0, 0); raum.lauf.set('anna', figur(0, 10)); a.bot.taktik = 'vor';
  for (let i = 0; i < 5; i++) soldat(raum, 'n' + i, i * 3, -60);
  let lg = lageBeurteilen(raum, 'bot-1', a, a.bot, sicht(raum, a));
  assert.deepEqual([lg.urteil, lg.uebermacht], ['ausweichen', false]);
  const m = raum.bots.naechsterMensch(a);
  assert.equal(lageSchritt(raum, 'bot-1', a, a.bot, m), false, '5:2 – der Befehl gilt');
  for (let i = 5; i < 7; i++) soldat(raum, 'n' + i, i * 3, -60);
  raum.bots.zeit += 1.1; lg = lageBeurteilen(raum, 'bot-1', a, a.bot, sicht(raum, a));
  assert.equal(lg.uebermacht, true);
  assert.equal(lageSchritt(raum, 'bot-1', a, a.bot, m), true, '7:2 – weicht trotzdem aus');
  assert.equal(a.bot.tun?.key, 'absetzen'); assert.equal(a.bot.taktik, 'vor', 'der Befehl bleibt für später');
  assert.ok(raum.gesagt.some(([, t]) => /^Feind überlegen/.test(t)));
  // Zombie-Spielart: nichts davon
  raum.einst.spielart = 'zombies'; a.bot.taktik = null;
  assert.equal(lageSchritt(raum, 'bot-1', a, a.bot, m), false);
});

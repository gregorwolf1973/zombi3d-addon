// 0.99.152 PzF-Nachschub (server/pzfnachschub.mjs): (a) Befehl „Panzerabwehr-Munition!“ an die Bots, (b) Nachfassen zu Fuß an Schützenpanzern der Bundeswehr.
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { Client } from '@colyseus/sdk';
import { matchMaker } from '@colyseus/core';
import { starte } from '../server/index.mjs';
import { freierPort, bis } from './hilfe.mjs';
import { botAbgabe, NACHFASSEN, PZF } from '../server/pzfnachschub.mjs';
import { BEFEHLE, befehleFuer, befehlsSatz, SPRACHEN } from '../client/befehlslogik.mjs';

let server, url;
const OPT = { zombies_grund: 0, zombies_je_spieler: 0, horde_je_spieler: 0, zombie_schaden: 0, bots: 2, afk_sekunden: 0, vertretung: 0 };
before(async () => { const port = await freierPort(); url = `http://127.0.0.1:${port}`; server = await starte({ port, leise: true, optionen: OPT }); });
after(async () => { await server.gracefullyShutdown(false).catch(() => {}); });

async function spiel(name = 'Anna') {
  const c = new Client(url), r = await c.create('zombi3d', { name }), s = { pzn: null, meldung: [] };
  r.onMessage('pzn', m => { s.pzn = m; }); r.onMessage('meldung', t => s.meldung.push(t)); r.onMessage('*', () => {});
  await bis(() => r.state?.spieler?.has(r.sessionId));
  const raum = matchMaker.getLocalRoomById(r.roomId); raum.zombies.nachschubAn = false;
  const sid = r.sessionId, m = raum.lauf.get(sid), bots = raum.bots.botListe();
  const antworten = []; const alt = raum.chat.sagen.bind(raum.chat); raum.chat.sagen = (s2, t) => { antworten.push([s2, t]); alt(s2, t); };
  return { r, s, raum, sid, m, bots, antworten, B: t => raum.bots.befehl(sid, t) };
}
function sim(raum, m, sek) { for (let i = 0; i < Math.round(sek / 0.05); i++) { m.aktivT = raum.bots.zeit; raum.schritt(0.05); } }
function leeren(l) { l.inv.plaetze.length = 0; l.w.plaetze.forEach((p, i) => { if (p && /^(panzerfaust|rpg7)$/.test(p.art)) l.w.plaetze[i] = null; }); }
function dicht(t, abst = 4) { t.bots.forEach(([, l], i) => { Object.assign(l, { x: t.m.x + abst + i, z: t.m.z, ebene: 0 }); l.queue.length = 0; }); }

test('botAbgabe: zweite Panzerfaust ja, letzte nie; sonst 1–2 Geschosse, bei leerer Waffe bleibt eines', async () => {
  const t = await spiel(), l = t.bots[0][1]; leeren(l);
  assert.equal(botAbgabe(l), null);
  l.inv.hinzu('mun_rakete', 5); assert.deepEqual(botAbgabe(l), { id: 'mun_rakete', n: PZF.geschosse });
  l.inv.hinzu('panzerfaust', 1, 1); const eine = botAbgabe(l);
  assert.equal(eine.id, 'mun_rakete', 'nur eine Panzerfaust: die bleibt, er gibt Geschosse');
  l.inv.hinzu('panzerfaust', 1, 1);
  const zwei = botAbgabe(l); assert.equal(zwei.id, 'panzerfaust'); assert.equal(zwei.mag, 1);
  leeren(l); l.inv.hinzu('panzerfaust', 1, 0); l.inv.hinzu('mun_rakete', 1);
  assert.equal(botAbgabe(l), null, 'leere Waffe + 1 Geschoss: das Geschoss bleibt');
  l.inv.hinzu('mun_rakete', 1); assert.equal(botAbgabe(l).n, 1);
  await t.r.leave();
});

test('Befehl: alle Sätze erkannt, der nächste Bot mit Vorrat kommt und übergibt, die Tragegrenze gilt', async () => {
  const t = await spiel(), { raum, m, bots, B, antworten } = t; dicht(t);
  assert.ok(BEFEHLE.some(b => b.k === 'pzf') && befehleFuer(true).some(b => b.k === 'pzf') && !befehleFuer(false).some(b => b.k === 'pzf'));
  const [[, l0, b0], [, l1, b1]] = bots; leeren(l0); leeren(l1);
  for (const s of SPRACHEN) for (const wer of [null, 'x']) {
    const be = BEFEHLE.find(b => b.k === 'pzf'); assert.equal(B(befehlsSatz(be, s, wer && raum.state.spieler.get(bots[0][0]).name)), 'pzf', `${s}`);
  }
  for (const [, , b] of bots) { b.befehl = null; b.plan.auftrag = null; }
  // niemand hat etwas: kurze Meldung, kein Auftrag
  antworten.length = 0; assert.equal(B('alle gebt panzerabwehr-munition'), 'pzf');
  assert.ok(antworten.some(([, x]) => /Keiner von uns|None of us/.test(x)), 'Meldung bei leerem Vorrat');
  assert.ok(bots.every(([, , b]) => b.befehl?.art !== 'pzf'));
  // Bot 1 hat 5 Geschosse, Bot 0 nichts: Bot 1 bringt 2
  l1.inv.hinzu('mun_rakete', 5); const vor = m.inv.zaehle('mun_rakete');
  antworten.length = 0; assert.equal(B('alle give anti-tank ammo'), 'pzf');
  assert.equal(b1.befehl?.art, 'pzf'); assert.equal(b0.befehl, null);
  sim(raum, m, 8);
  assert.equal(m.inv.zaehle('mun_rakete') - vor, PZF.geschosse); assert.equal(l1.inv.zaehle('mun_rakete'), 3);
  assert.equal(b1.befehl, null, 'Auftrag erledigt');
  // zu weit weg: keiner kommt
  Object.assign(l1, { x: m.x + PZF.weit + 10 }); antworten.length = 0; B('alle gebt panzerabwehr-munition');
  assert.notEqual(b1.befehl?.art, 'pzf'); assert.ok(antworten.length > 0);
  // zweite Panzerfaust wird abgegeben; Inventar des Spielers voll: der Rest liegt am Boden
  Object.assign(l1, { x: m.x + 3, z: m.z }); leeren(l1); l1.inv.hinzu('panzerfaust', 2, 1); // Stapel? Waffen sind einzeln
  while (m.inv.plaetze.length < m.inv.max) m.inv.plaetze.push({ id: 'verband', n: 1 });
  const boden0 = raum.boden.liste.size; B('alle gebt panzerabwehr-munition'); sim(raum, m, 8);
  assert.ok(m.inv.plaetze.length <= m.inv.max, 'Tragegrenze eingehalten');
  assert.ok(raum.boden.liste.size > boden0, 'Übergabe vor die Füße, wenn kein Platz');
  assert.ok(l1.inv.plaetze.some(p => p.id === 'panzerfaust'), 'seine letzte Panzerfaust bleibt');
  await t.r.leave();
});

function amPuma(t, art = 'puma', extra = {}) {
  const { raum, m } = t, f = { art, x: m.x + 6, z: m.z, w: Math.PI / 2, nr: 77, l: 7, kl: 7, kv: 0, h: 3, ...extra };   // Wanne läuft in +x; Heck bei x - 3,5
  raum.einst.spielart = 'gefecht'; raum.kriegswaffen.fahrzeuge = () => [{ g: null, f }];
  Object.assign(m, { x: f.x - 3.5 - 1.2, z: f.z, ebene: 0, seite: 'bw' });
  return f;
}
test('Schützenpanzer: E gibt erst Panzerfaust (wenn keine), dann Geschosse; Vorrat begrenzt; zerstört = nichts', async () => {
  const t = await spiel(), { raum, m, r } = t; leeren(m); m.inv.plaetze.length = 0;
  const f = amPuma(t); const ges = NACHFASSEN.geschosse + NACHFASSEN.pzf;
  sim(raum, m, 1); await bis(() => t.s.pzn?.[0] === ges);
  assert.deepEqual(t.s.pzn, [ges], 'Angebot mit Rest');
  const nimm = async () => { raum.pzfNachschub.pause.clear(); t.s.meldung.length = 0; r.send('pznehmen'); await bis(() => t.s.meldung.some(x => /übrig|leer|Platz im/.test(x))); return t.s.meldung.find(x => /übrig|leer|Platz im/.test(x)); };
  assert.match(await nimm(), /Panzerfaust genommen \(4 übrig\)/); assert.ok(m.inv.plaetze.some(p => p.id === 'panzerfaust') || m.w.plaetze.some(p => p?.art === 'panzerfaust'));
  for (let i = 3; i >= 0; i--) assert.match(await nimm(), new RegExp(`Geschoss genommen \\(${i} übrig\\)`));
  assert.equal(m.inv.zaehle('mun_rakete'), NACHFASSEN.geschosse);
  assert.match(await nimm(), /leer/); assert.equal(m.inv.zaehle('mun_rakete'), NACHFASSEN.geschosse, 'nichts mehr');
  sim(raum, m, 1); await bis(() => t.s.pzn?.[0] === 0);
  // anderes Fahrzeug, zerstört: kein Angebot
  f.nr = 78; f.zerstoert = true; sim(raum, m, 1); await bis(() => t.s.pzn?.length === 0);
  assert.equal(raum.pzfNachschub.fahrzeugFuer(m), null);
  await r.leave();
});

test('Schützenpanzer: nur BW-Seite, nur Puma/Marder/Boxer, Tragegrenze, nicht aus der Ferne', async () => {
  const t = await spiel(), { raum, m, r } = t; m.inv.plaetze.length = 0;
  const f = amPuma(t, 'boxer', { nr: 5 });
  assert.ok(raum.pzfNachschub.fahrzeugFuer(m), 'Boxer ok');
  f.art = 'marder'; assert.ok(raum.pzfNachschub.fahrzeugFuer(m), 'Marder ok');
  f.art = 'leopard'; assert.equal(raum.pzfNachschub.fahrzeugFuer(m), null, 'Leopard nicht');
  f.art = 'puma'; m.seite = 'n'; assert.equal(raum.pzfNachschub.fahrzeugFuer(m), null, 'Gegenseite nicht'); m.seite = 'bw';
  Object.assign(m, { x: m.x - 30 }); assert.equal(raum.pzfNachschub.fahrzeugFuer(m), null, 'zu weit weg');
  Object.assign(m, { x: f.x - 4.7 });
  while (m.inv.plaetze.length < m.inv.max) m.inv.plaetze.push({ id: 'verband', n: 1 });
  raum.pzfNachschub.pause.clear(); assert.equal(raum.pzfNachschub.nehmen(t.sid), false, 'voll: nichts genommen');
  assert.equal(raum.pzfNachschub.vorrat.get('n5')?.geschosse ?? NACHFASSEN.geschosse, NACHFASSEN.geschosse, 'Vorrat unberührt');
  // ein fahrbarer Panzer: nur am Heck (vorn gilt „Einsteigen“)
  raum.kriegswaffen.fahrzeuge = () => [{ g: { ...f, k: 3, insassen: [], platt: false }, f: { ...f, k: 3, nr: undefined } }];
  assert.ok(raum.pzfNachschub.fahrzeugFuer(m), 'am Heck');
  Object.assign(m, { x: f.x + 4.7 }); assert.equal(raum.pzfNachschub.fahrzeugFuer(m), null, 'vorn nicht');
  await r.leave();
});

// Neue Regeln 0.26.0 gegen den echten Server: Rettung behält die Ausrüstung; Neustart-Frage (warten, wählen, abwesend, getrennt); nur ein Messer und das
// Ausrüstungsbündel (zurückholen, Platznot, nichts verloren oder doppelt, Wiederbeitritt, neues Spiel, Obergeschoss, Wände); Medikit-Nachschub; Bots mit Messer.
// Die Spielzeit läuft von Hand (raum.schritt), wie in tests/bots.test.mjs.
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { Client } from '@colyseus/sdk';
import { matchMaker } from '@colyseus/core';
import { starte } from '../server/index.mjs';
import { BEHAELTER_ARTEN } from '../gemeinsam/gegenstaende.mjs';
import { BUENDEL_REICHWEITE, buendelErreichbar } from '../gemeinsam/buendel.mjs';
import { medikitOrte, medikitVerstecken, MEDIKIT_SAFE_MIN, MEDIKIT_SPIELER_MIN } from '../server/medikit.mjs';
import { spielstandLoeschen } from '../server/spielstand.mjs';
import { aktionStarten } from '../server/aktionen.mjs';
import { hatFernwaffe } from '../server/botkampf.mjs';
import { ZOMBIE_RADIUS } from '../gemeinsam/regeln.mjs';
import { freierPort, bis, offenerPlatz } from './hilfe.mjs';

let server, url;
const OPT = { zombies_grund: 0, zombies_je_spieler: 0, horde_je_spieler: 0, zombie_schaden: 0, bots: 0, afk_sekunden: 0, vertretung: 0 };
before(async () => { const port = await freierPort(); url = `http://127.0.0.1:${port}`; server = await starte({ port, leise: true, optionen: OPT }); });
after(async () => { await server.gracefullyShutdown(false).catch(() => {}); });
const botEinst = (anzahl = 0, afk = 0, vertretung = 0) => server.einstellungenAnwenden({ bots: { anzahl, afk, vertretung } });

async function eintreten(name, mit = null) {
  const c = new Client(url), r = mit ? await c.joinById(mit.roomId, { name }) : await c.create('zombi3d', { name });
  const s = { meldung: [], neustart: [], buendel: [] };
  r.onMessage('meldung', m => s.meldung.push(m)); r.onMessage('neustart', m => s.neustart.push(m)); r.onMessage('buendel', m => s.buendel.push(m)); r.onMessage('*', () => {});
  assert.ok(await bis(() => r.state?.spieler?.has(r.sessionId)));
  const raum = matchMaker.getLocalRoomById(r.roomId); raum.zombies.nachschubAn = false;
  return [r, s, raum, raum.lauf.get(r.sessionId)];
}
const sim = (raum, sek, halte = null) => { for (let i = 0; i < Math.round(sek / 0.05); i++) { halte?.(i); raum.schritt(0.05); } };
async function raumZu(...clients) { const ids = clients.map(c => c.roomId); for (const c of clients) await c.leave(); for (const id of ids) assert.ok(await bis(() => !matchMaker.getLocalRoomById(id), 3000)); }
function ausruesten(l) {
  l.inv.plaetze = []; l.inv.rucksack = true;
  l.w.plaetze = [{ art: 'pistole', mag: 7 }, { art: 'gewehr', mag: 13 }]; l.w.aktiv = 2; l.w.nahkampf = 'schlaeger'; l.w.daempfer = true; l.lampe = true;
  for (const [id, n] of [['mun_pistole', 44], ['mun_gewehr', 71], ['verband', 4], ['medikit', 2], ['taschenlampe', 1], ['funkgeraet', 1], ['autoschluessel', 1], ['wasser', 3], ['bretter', 6]]) l.inv.hinzu(id, n);
  l.inv.hinzu('schrot', 1, 3);
}
// alles Vorhandene (Figur + Bündel) als Zählung je Gegenstand; mag zählt als eigener Gegenstand
function bestand(raum, ...laeufe) {
  const n = {}, dazu = (id, k = 1) => { n[id] = (n[id] ?? 0) + k; }, ding = p => { dazu(p.id, p.n); if (p.mag !== undefined) dazu(`${p.id} Schuss`, p.mag); };
  for (const l of laeufe) {
    for (const p of l.inv.plaetze) ding(p);
    if (l.inv.rucksack) dazu('rucksack');
    for (const a of l.w.plaetze) if (a) ding({ id: a.art, n: 1, mag: a.mag });
    if (l.w.nahkampf) dazu(l.w.nahkampf); if (l.w.daempfer) dazu('schalldaempfer');
  }
  for (const b of raum.buendel.liste.values()) b.dinge.forEach(ding);
  return n;
}
const faellen = l => { l.schutzT = 0; l.unten = true; l.lp = 0; l.untenSek = 0; };
const neuStarten = (raum, sid, l) => { faellen(l); l.frage = 1; assert.ok(raum.neustartWahl(sid, 'neustart')); };
const nurMesser = l => { assert.deepEqual(l.inv.plaetze, []); assert.equal(l.inv.rucksack, false); assert.deepEqual(l.w.plaetze, [null, null]); assert.equal(l.w.nahkampf, 'messer'); assert.equal(l.w.aktiv, 0); assert.equal(l.w.daempfer, false); assert.equal(l.lampe, false); assert.deepEqual(l.w.munition.pistole + l.w.munition.gewehr + l.w.munition.schrot, 0); };

test('Rettung mit großem Medikit: die Ausrüstung bleibt, es entsteht kein Bündel, ein neues Medikit wird versteckt', async () => {
  spielstandLoeschen(); botEinst(0);
  const [a, , raum, la] = await eintreten('Anna'), [b, , , lb] = await eintreten('Bernd', a), o = offenerPlatz(8);
  ausruesten(la); Object.assign(la, o); Object.assign(lb, { x: o.x + 1, z: o.z }); lb.inv.hinzu('medikit', 1);
  const vorher = bestand(raum, la), versteckt = () => [...raum.behaelter.liste.values()].flatMap(c => c.extra ?? []).length;
  faellen(la); sim(raum, 4.5, () => { lb.helfenT = 1; });
  assert.ok(!la.unten && la.lp === 30); assert.deepEqual(bestand(raum, la), vorher); assert.equal(raum.buendel.liste.size, 0); assert.equal(la.w.plaetze[1].mag, 13);
  assert.equal(lb.inv.zaehle('medikit'), 0); assert.equal(versteckt(), 1, 'genau ein Ersatz');
  await raumZu(a, b);
});

test('Frage statt Zwang: Warten hält beliebig lange (auch ohne Eingaben bei kurzer Abwesend-Zeit), der Knopf startet neu', async () => {
  spielstandLoeschen(); botEinst(0, 5);
  const [a, sa, raum, la] = await eintreten('Anna'), o = offenerPlatz(8);
  Object.assign(la, o); faellen(la);
  sim(raum, 9); assert.equal(la.frage, 0); sim(raum, 2); assert.equal(la.frage, 1, 'allein: nach 10 s die Frage');
  assert.ok(await bis(() => a.state.spieler.get(a.sessionId).frage === 1 && a.state.spieler.get(a.sessionId).rest === 0, 2000));
  assert.equal(raum.neustartWahl(a.sessionId, 'quatsch'), false);
  a.send('neustartWahl', 'warten'); assert.ok(await bis(() => la.frage === 2, 2000));
  sim(raum, 400); assert.ok(la.unten && !la.afkBot && la.x === o.x, 'kein Zwangs-Neustart, keine Vertretung'); assert.equal(sa.neustart.length, 0);
  a.send('neustartWahl', 'neustart'); assert.ok(await bis(() => !la.unten, 2000)); assert.equal(la.x, raum.welt.start[0].x);
  assert.equal(raum.neustartWahl(a.sessionId, 'neustart'), false, 'wer steht, kann nicht „neu starten“');
  await raumZu(a);
});

test('Ohne Frage kein Neustart durch die Anfrage: vor Ablauf der Zeit wird die Antwort verworfen', async () => {
  spielstandLoeschen(); botEinst(0);
  const [a, , raum, la] = await eintreten('Anna'); faellen(la); sim(raum, 2);
  assert.equal(raum.neustartWahl(a.sessionId, 'neustart'), false); assert.ok(la.unten);
  await raumZu(a);
});

test('Abwesend (Frage unbeantwortet): nach der Abwesend-Zeit übernimmt die Vertretung und startet neu', async () => {
  spielstandLoeschen(); botEinst(0, 20);
  const [a, , raum, la] = await eintreten('Anna'); Object.assign(la, offenerPlatz(8)); ausruesten(la); faellen(la);
  sim(raum, 11); assert.equal(la.frage, 1);
  sim(raum, 17); assert.ok(la.unten && !la.afkBot, 'noch innerhalb der Frist');
  sim(raum, 5); assert.ok(!la.unten && la.afkBot, 'abwesend: Neustart'); assert.equal(raum.buendel.liste.size, 1);
  await raumZu(a);
});

test('Allein mit Bots: die Bots starten von selbst neu, der Mensch wird gefragt', async () => {
  spielstandLoeschen(); botEinst(2);
  const [a, , raum, la] = await eintreten('Anna');
  const alle = [...raum.lauf.values()]; assert.equal(alle.length, 3);
  for (const l of alle) faellen(l);
  sim(raum, 11);
  assert.equal(la.frage, 1); assert.ok(la.unten); assert.ok(raum.bots.botListe().every(([, l]) => !l.unten && l.w.nahkampf === 'messer'), 'Bots sind neu gestartet');
  assert.equal([...raum.buendel.liste.values()].length, 2, 'auch ihre Ausrüstung liegt da');
  await raumZu(a);
});

test('Neustart: nur ein Messer, alles im Bündel am Fallort; zurückholen stellt alles wieder her, nichts verloren oder doppelt', async () => {
  spielstandLoeschen(); botEinst(0);
  const [a, sa, raum, la] = await eintreten('Anna'), o = offenerPlatz(8);
  ausruesten(la); Object.assign(la, o); const vorher = bestand(raum, la);
  neuStarten(raum, a.sessionId, la);
  nurMesser(la); assert.equal(raum.buendel.liste.size, 1);
  const bue = [...raum.buendel.liste.values()][0];
  assert.deepEqual([bue.x, bue.z, bue.e, bue.name], [o.x, o.z, 0, 'Anna']);
  assert.deepEqual(bestand(raum, la), { ...vorher, messer: 1 }, 'das Messer in der Hand ist das neue; der Schläger liegt im Bündel');
  assert.ok(await bis(() => sa.buendel.at(-1)?.length === 1 && sa.neustart.at(-1) === 1, 2000), 'Netz: Liste und Hinweis');
  assert.equal(raum.buendel.nimm(a.sessionId, bue.id), false, 'vom Safehouse aus zu weit weg');
  Object.assign(la, { x: o.x + 1, z: o.z });
  a.send('buendel', bue.id); assert.ok(await bis(() => la.inv.zaehle('mun_gewehr') === 71, 2000));
  assert.deepEqual(la.w.plaetze, [{ art: 'pistole', mag: 7 }, { art: 'gewehr', mag: 13 }]); assert.equal(la.w.nahkampf, 'schlaeger'); assert.ok(la.w.daempfer && la.inv.rucksack);
  assert.equal(raum.buendel.liste.size, 0, 'alles passt (Rucksack zuerst)');
  assert.deepEqual(bestand(raum, la), { ...vorher, messer: 1 });
  assert.equal(raum.buendel.nimm(a.sessionId, bue.id), false, 'zweimal geht nicht');
  await raumZu(a);
});

test('Nur ein Messer getragen: kein Bündel, kein zweites Messer', async () => {
  spielstandLoeschen(); botEinst(0);
  const [a, , raum, la] = await eintreten('Anna'); neuStarten(raum, a.sessionId, la); nurMesser(la);
  neuStarten(raum, a.sessionId, la); nurMesser(la); assert.equal(raum.buendel.liste.size, 1, 'nur das erste (Startausrüstung)');
  await raumZu(a);
});

test('Platz knapp: der Rest bleibt liegen; ein anderer kann ihn holen; nicht durch die Wand, nicht aus dem anderen Geschoss', async () => {
  spielstandLoeschen(); botEinst(0);
  const [a, , raum, la] = await eintreten('Anna'), [b, sb, , lb] = await eintreten('Bernd', a), o = offenerPlatz(8);
  ausruesten(la); Object.assign(la, o); const vorherA = bestand(raum, la); neuStarten(raum, a.sessionId, la);
  const bue = [...raum.buendel.liste.values()][0];
  Object.assign(lb, { x: o.x, z: o.z + 1 }); lb.inv.plaetze = []; lb.inv.hinzu('konserve', 5 * 6); lb.w.plaetze = [{ art: 'pistole', mag: 1 }, null];
  const zusammen = bestand(raum, lb);
  assert.ok(raum.buendel.nimm(b.sessionId, bue.id));
  assert.ok(raum.buendel.liste.has(bue.id), 'Rest liegt noch'); assert.ok(bue.dinge.length > 0);
  assert.deepEqual(bestand(raum, lb), zusammen, 'Summe aus Figur und Bündel unverändert');
  assert.equal(lb.w.plaetze[0].mag, 1, 'seine Pistole bleibt'); assert.equal(lb.w.plaetze[1].art, 'gewehr');
  assert.ok(await bis(() => sb.meldung.some(m => /bleibt liegen/.test(m)), 2000));
  // Anna holt den Rest
  Object.assign(la, { x: o.x, z: o.z - 1 }); la.inv.hinzu('rucksack'); raum.buendel.nimm(a.sessionId, bue.id);
  const alle = bestand(raum, la, lb); for (const [id, n] of Object.entries(vorherA)) assert.ok((alle[id] ?? 0) >= n, `${id} verloren`);
  // Wand und Geschoss
  const inn = raum.welt.innen, k = raum.welt.kollision, h = inn.haeuser.find(q => !q.zugaenge && q.plan.og);
  const s = h.wand.find(q => Math.abs(q.ht - 0.06) < 1e-6 && q.hl > 0.7 && [-0.5, 0.5].every(m => !k.blockiert(q.cx - q.uz * m, q.cz + q.ux * m, ZOMBIE_RADIUS) && inn.hausAn(q.cx - q.uz * m, q.cz + q.ux * m) === h.k) && !k.sichtfrei(q.cx + q.uz * 0.5, q.cz - q.ux * 0.5, q.cx - q.uz * 0.5, q.cz + q.ux * 0.5));
  assert.ok(s, 'Zimmerwand');
  const p = { x: s.cx - s.uz * 0.5, z: s.cz + s.ux * 0.5 }, q = { x: s.cx + s.uz * 0.5, z: s.cz - s.ux * 0.5 };
  const w = raum.buendel.legen('Anna', [{ id: 'verband', n: 1 }], p.x, p.z, 0);
  Object.assign(lb, q, { ebene: 0 }); lb.inv.plaetze = []; assert.equal(raum.buendel.nimm(b.sessionId, w.id), false, 'durch die Wand');
  Object.assign(lb, p, { ebene: 1 }); assert.equal(raum.buendel.nimm(b.sessionId, w.id), false, 'anderes Geschoss');
  lb.ebene = 0; faellen(lb); assert.equal(raum.buendel.nimm(b.sessionId, w.id), false, 'am Boden'); lb.unten = false;
  assert.ok(raum.buendel.nimm(b.sessionId, w.id)); assert.equal(lb.inv.zaehle('verband'), 1);
  await raumZu(a, b);
});

test('Obergeschoss und Wand: das Bündel liegt auf der richtigen Ebene und nie in einer Wand; auf der Treppe zählt das Geschoss nicht', async () => {
  spielstandLoeschen(); botEinst(0);
  const [a, , raum, la] = await eintreten('Anna'), inn = raum.welt.innen, k = raum.welt.kollision, h = inn.haeuser.find(q => q.plan.og?.zombiePlaetze.length && q.treppe);
  const [x, z] = h.plan.og.zombiePlaetze[0]; Object.assign(la, { x, z, ebene: 1 }); neuStarten(raum, a.sessionId, la);
  const o = [...raum.buendel.liste.values()][0]; assert.equal(o.e, 1); assert.ok(!k.blockiert(o.x, o.z, 0.2, 1));
  Object.assign(la, { x, z, ebene: 0 }); assert.equal(raum.buendel.nimm(a.sessionId, o.id), false); la.ebene = 1; assert.ok(raum.buendel.nimm(a.sessionId, o.id));
  const s = h.wand[0], w = raum.buendel.legen('Anna', [{ id: 'verband', n: 1 }], s.cx, s.cz, 0); assert.ok(!k.blockiert(w.x, w.z, 0.2, 0), 'neben die Wand gelegt'); assert.ok(Math.hypot(w.x - s.cx, w.z - s.cz) < 2.5);
  const T = h.treppe, t = { x: T.x, z: T.z, e: 0 };
  assert.ok(buendelErreichbar(k, t, T.x + T.ux * 0.3, T.z + T.uz * 0.3, 1)); assert.ok(!buendelErreichbar(k, t, T.x + BUENDEL_REICHWEITE + 1, T.z, 1));
  await raumZu(a);
});

test('Liegend gegangen oder Verbindung weg: Bündel bleibt, Wiederbeitritt nur mit Messer; auch eine neue Welt hat das Bündel genau einmal', async () => {
  spielstandLoeschen(); botEinst(0, 0, 60);
  const [a, , raum, la] = await eintreten('Anna'), o = offenerPlatz(8);
  ausruesten(la); Object.assign(la, o); const vorher = bestand(raum, la); faellen(la);
  await raumZu(a);   // letzter Spieler: die Welt schließt
  const [a2, , raum2, l2] = await eintreten('Anna');
  nurMesser(l2); assert.ok(!l2.unten); assert.equal(raum2.buendel.liste.size, 1);
  assert.deepEqual(bestand(raum2, l2), { ...vorher, messer: 1 });
  await raumZu(a2);
  const [a3, , raum3, l3] = await eintreten('Anna'); assert.equal(raum3.buendel.liste.size, 1); assert.deepEqual(bestand(raum3, l3), { ...vorher, messer: 1 });
  // zweiter Spieler bleibt; Anna verliert die Verbindung, die Vertretung startet neu – beim Wiederkommen nichts doppelt
  const [b, , , lb] = await eintreten('Bernd', a3); lb.inv.plaetze = []; lb.w.plaetze = [null, null];
  const bue = [...raum3.buendel.liste.values()][0]; Object.assign(l3, { x: bue.x + 0.8, z: bue.z }); raum3.buendel.nimm(a3.sessionId, bue.id);
  const mit = bestand(raum3, l3); Object.assign(l3, o); faellen(l3);
  a3.reconnection && (a3.reconnection.enabled = false); a3.connection.close(4001);
  assert.ok(await bis(() => raum3.lauf.get(a3.sessionId)?.verwaist, 3000), 'Vertretung');
  raum3.lauf.get(a3.sessionId).untenSek = 59; sim(raum3, 3); const v = raum3.lauf.get(a3.sessionId); assert.ok(!v.unten, 'getrennt: Neustart ohne Frage');
  const [a4, , , l4] = await eintreten('Anna', b); nurMesser(l4);
  assert.deepEqual(bestand(raum3, l4), { ...mit, messer: mit.messer + 1 }, 'dazu nur das neue Messer');
  raum3.neuesSpiel(); assert.equal(raum3.buendel.liste.size, 0, 'neues Spiel räumt ab');
  await raumZu(b, a4);
  const [a5, , raum5] = await eintreten('Anna'); assert.equal(raum5.buendel.liste.size, 0); await raumZu(a5);
});

test('Liegend die Verbindung verloren und vor Ablauf zurück: Ausrüstung und Lage bleiben, danach kommt die Frage', async () => {
  spielstandLoeschen(); botEinst(0, 0, 60);
  const [a, , raum, la] = await eintreten('Anna'), [b] = await eintreten('Bernd', a), o = offenerPlatz(8);
  ausruesten(la); Object.assign(la, o); const vorher = bestand(raum, la); faellen(la);
  a.reconnection && (a.reconnection.enabled = false); a.connection.close(4001);
  assert.ok(await bis(() => raum.lauf.get(a.sessionId)?.verwaist, 3000));
  const [a2, , , l2] = await eintreten('Anna', b);
  assert.ok(l2.unten); assert.equal(raum.buendel.liste.size, 0); assert.deepEqual(bestand(raum, l2), vorher);
  await raumZu(a2, b);
});

test('Medikit-Nachschub: im Haus, weit vom Safehouse und von Spielern, erreichbar; durchsuchte Möbel behalten ihren Rest und werden wieder durchsuchbar', async () => {
  spielstandLoeschen(); botEinst(0);
  const [a, , raum, la] = await eintreten('Anna'), inn = raum.welt.innen, orte = medikitOrte(raum);
  assert.ok(orte.length > 50, String(orte.length));
  for (const c of orte) {
    assert.ok(BEHAELTER_ARTEN[c.art].innen && c.art !== 'geheimvorrat');
    for (const p of [raum.kiste, raum.welt.start[0]]) assert.ok(Math.hypot(c.x - p.x, c.z - p.z) >= MEDIKIT_SAFE_MIN);
    assert.ok(Math.hypot(c.x - la.x, c.z - la.z) >= MEDIKIT_SPIELER_MIN); assert.ok(!inn.verschlossen(c.x, c.z, c.ebene ?? 0));
  }
  // verschlossenes Zimmer: was dahinter steht, scheidet aus
  const tueren = [...inn.tueren.values()].filter(t => !t.haus && !t.ebene), davor = new Set(orte); let zu = 0;
  for (const t of tueren.slice(0, 200)) {
    inn.sperren(t.id, true, t.r2); const jetzt = new Set(medikitOrte(raum)), weg = [...davor].filter(c => !jetzt.has(c)); inn.sperren(t.id, false);
    if (weg.length) { zu++; assert.ok(weg.every(c => inn.nachNr.get(c.haus) === t.hk), 'nur im selben Haus'); }
  }
  assert.ok(zu > 0, 'abgeschlossene Türen schließen Möbel dahinter aus');
  const nah = orte[0]; Object.assign(la, { x: nah.x + 5, z: nah.z }); assert.ok(!medikitOrte(raum).includes(nah), 'nicht nahe bei Spielern'); Object.assign(la, raum.welt.start[0]);
  // 24.12. gezogen wird, bevor geprüft wird: immer ein erlaubter Ort, gut verteilt, und ohne die ganze Stadt durchzugehen
  { const erlaubt = new Set(medikitOrte(raum)), echt = inn.route, wo = new Set(); let wege = 0; inn.route = function (...x) { wege++; return echt.apply(this, x); };
    try { for (let i = 0; i < 60; i++) { const c = medikitVerstecken(raum); assert.ok(erlaubt.has(c)); c.extra = null; wo.add(c.haus); } } finally { delete inn.route; } assert.ok(wo.size > 20, 'verschiedene Häuser: ' + wo.size); assert.ok(wege < 60 * 8, 'Wege geprüft: ' + wege); }
  // ungesucht: kommt beim Durchsuchen zum gewürfelten Inhalt dazu
  const c = medikitVerstecken(raum, () => 0); assert.equal(c.inhalt, null); raum.behaelter.fuelle(c);
  assert.ok(c.inhalt.some(p => p.id === 'medikit' && p.n >= 1)); assert.equal(c.extra, null);
  // durchsucht (mit Rest bzw. leer): wieder durchsuchbar, Rest bleibt, nichts neu gewürfelt, keine Quizfrage
  for (const rest of [[], [{ id: 'verband', n: 2 }, { id: 'medikit', n: 1 }]]) {
    const d = orte[5]; d.inhalt = rest.map(p => ({ ...p })); d.extra = null; d.t = 99;
    const alle = [...raum.behaelter.liste.values()]; assert.equal(medikitVerstecken(raum, () => (alle.indexOf(d) + 0.5) / alle.length), d); assert.equal(d.inhalt, null); assert.equal(raum.behaelter.zustand(d), 0);
    raum.einst.quizChance = 100;
    Object.assign(la, { x: d.x, z: d.z, ebene: d.ebene ?? 0 }); raum.behaelter.durchsucht(a.sessionId, d.id); raum.einst.quizChance = 0; Object.assign(la, raum.welt.start[0], { ebene: 0 });
    assert.deepEqual(d.inhalt, rest.length ? [{ id: 'verband', n: 2 }, { id: 'medikit', n: 2 }] : [{ id: 'medikit', n: 1 }]);
  }
  await raumZu(a);
});

test('Medikit-Nachschub: Selbstheilung (nur abgeschlossen) und Bots; Verband zählt nicht', async () => {
  spielstandLoeschen(); botEinst(1);
  const [a, , raum, la] = await eintreten('Anna'), [[bsid, lb]] = raum.bots.botListe(), neu = () => [...raum.behaelter.liste.values()].flatMap(c => c.extra ?? []).length;
  lb.bot.denkBis = 1e9; lb.bot.tun = null;
  la.inv.plaetze = []; la.inv.hinzu('medikit', 2); la.inv.hinzu('verband', 1); la.lp = 20;
  aktionStarten(raum, a.sessionId, 'heilen', 3, { id: 'medikit' }); sim(raum, 1); la.lp = 20; raum.spielerGetroffen(a.sessionId, 1); assert.equal(neu(), 0, 'abgebrochen zählt nicht'); assert.equal(la.inv.zaehle('medikit'), 2);
  aktionStarten(raum, a.sessionId, 'heilen', 1.5, { id: 'verband' }); sim(raum, 2); assert.equal(neu(), 0);
  la.lp = 20; aktionStarten(raum, a.sessionId, 'heilen', 3, { id: 'medikit' }); sim(raum, 3.2); assert.equal(la.inv.zaehle('medikit'), 1); assert.equal(neu(), 1);
  lb.inv.hinzu('medikit', 1); lb.lp = 20; aktionStarten(raum, bsid, 'heilen', 3, { id: 'medikit' }); sim(raum, 3.2); assert.equal(neu(), 2, 'auch beim Bot');
  await raumZu(a);
});

test('Bots mit nur einem Messer: auch wenn der einzige Mensch liegt und wartet, bewaffnen sie sich neu', async () => {
  spielstandLoeschen(); botEinst(1);
  const [a, , raum, la] = await eintreten('Anna'), [[bsid, lb]] = raum.bots.botListe();
  Object.assign(la, offenerPlatz(8)); faellen(la); la.frage = 2; neuStarten(raum, bsid, lb);
  sim(raum, 30);
  assert.ok(la.unten); assert.ok(hatFernwaffe(lb), JSON.stringify([lb.w.plaetze, lb.inv.plaetze, lb.bot.plan]));
  await raumZu(a);
});

test('Bots mit nur einem Messer holen sich in der Nähe eine Waffe aus der Safehouse-Kiste', async () => {
  spielstandLoeschen(); botEinst(2);
  const [a, , raum, la] = await eintreten('Anna');
  for (const [sid, l] of raum.bots.botListe()) { neuStarten(raum, sid, l); nurMesser(l); }
  sim(raum, 40, () => { la.aktivT = raum.bots.zeit; });
  const bewaffnet = raum.bots.botListe().filter(([, l]) => hatFernwaffe(l));
  assert.ok(bewaffnet.length >= 1, 'mindestens einer hat wieder eine Schusswaffe: ' + JSON.stringify(raum.bots.botListe().map(([, l]) => [l.w.plaetze, l.inv.plaetze, l.bot.plan])));
  for (const [, l] of raum.bots.botListe()) assert.ok(l.w.nahkampf, 'das Messer bleibt');
  await raumZu(a);
});

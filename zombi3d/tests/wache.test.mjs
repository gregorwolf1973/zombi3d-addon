// Wache (server/botwache.mjs) gegen den echten Server: Übernahme und Rückgabe mit „Fenster offen/zu“, Aktionen aus den Fenstern wirken weiter, der Bot bleibt stehen
// und wehrt sich, Verband und Flucht (nie das große Medikit), Bedingungen, laufende Aktionen, Quiz, Abwesend-Regel, Verbindungsabbruch, Schalter der Verwaltung.
// Spielzeit von Hand wie in bots.test.mjs.
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { Client } from '@colyseus/sdk';
import { matchMaker } from '@colyseus/core';
import { starte } from '../server/index.mjs';
import { freierPort, bis, warte, offenerPlatz } from './hilfe.mjs';
import { ZOMBIE_TYPEN } from '../gemeinsam/regeln.mjs';
import { grundwerte, laufzeit, vonOptionen } from '../server/einstellungen.mjs';
import { aktionStarten } from '../server/aktionen.mjs';
import { STAND } from '../server/botwache.mjs';

let server, url;
const OPT = { zombies_grund: 0, zombies_je_spieler: 0, horde_je_spieler: 0, zombie_schaden: 0, bots: 0, afk_sekunden: 0, vertretung: 0, wache: true };
before(async () => { const port = await freierPort(); url = `http://127.0.0.1:${port}`; server = await starte({ port, leise: true, optionen: OPT }); });
after(async () => { await server.gracefullyShutdown(false).catch(() => {}); });
const einst = (b = {}) => server.einstellungenAnwenden({ bots: { anzahl: 0, afk: 0, vertretung: 0, wache: true, wacheLp: 30, ...b } });
const TYP = ZOMBIE_TYPEN.indexOf('zc_mann1');

async function eintreten(name, mit = null) {
  const c = new Client(url), r = mit ? await c.joinById(mit.roomId, { name }) : await c.create('zombi3d', { name });
  const s = { wache: [], meldung: [], aktion: [], chat: [], sp: [], quiz: [] };
  for (const n of ['wache', 'meldung', 'aktion', 'chat', 'sp', 'quiz']) r.onMessage(n, m => s[n].push(m));
  r.onMessage('*', () => {});
  await bis(() => r.state?.spieler?.has(r.sessionId));
  const raum = matchMaker.getLocalRoomById(r.roomId); raum.zombies.nachschubAn = false;
  const l = raum.lauf.get(r.sessionId);
  return { r, s, raum, l, sid: r.sessionId };
}
function sim(raum, sek, halte = null) { for (let i = 0; i < Math.round(sek / 0.05); i++) { halte?.(i); raum.schritt(0.05); } }
const abstand = (a, b) => Math.hypot(a.x - b.x, a.z - b.z);
const auf = async sp => { sp.r.send('fenster', 1); assert.ok(await bis(() => !!sp.l.wache), 'Wache übernimmt'); };
const zu = async sp => { sp.r.send('fenster', 0); assert.ok(await bis(() => !sp.l.wache && sp.l.fenster === false), 'Spieler hat wieder die Figur'); };
function zombie(raum, x, z, ziel, tempoF = 0.001) { const q = raum.zombies.spawn(x, z, TYP, 0); q.ziel = ziel; q.tempoF = tempoF; return q; }
const leeren = raum => raum.zombies.liste.clear();
const hinstellen = (l, p) => Object.assign(l, { x: p.x, z: p.z, ebene: 0, lp: 100 });

test('Einstellungen: Schalter (Vorgabe an) und Lebensschwelle (30 %); Tests ohne Angabe laufen ohne Wache', () => {
  const g = grundwerte(); assert.equal(g.bots.wache, true); assert.equal(g.bots.wacheLp, 30);
  assert.deepEqual([laufzeit(g).bots.wache, laufzeit(g).bots.wacheLp], [true, 30]);
  assert.equal(laufzeit(vonOptionen({ zombies_grund: 0 })).bots.wache, false); assert.equal(laufzeit(vonOptionen({ zombies_grund: 0, wache: true, wache_lp: 50 })).bots.wacheLp, 50);
  assert.equal(laufzeit(vonOptionen({})).bots.wache, true);
});

test('Fenster auf/zu: Bot übernimmt sofort, Eingaben und Schüsse des Clients ruhen, Aktionen aus den Fenstern wirken weiter, beim Schließen sofort zurück', async () => {
  einst();
  const a = await eintreten('Anna'), { raum, l, sid } = a, P = offenerPlatz(14), p = raum.state.spieler.get(sid);
  hinstellen(l, P); leeren(raum);
  a.r.send('e', [3, 0, 0, 0, 0.05, 0, 0]); await bis(() => p.seq === 3);
  await auf(a);
  assert.ok(await bis(() => a.s.wache.at(-1) === STAND.sichert), 'Anzeige „Bot sichert“');
  raum.netzAbgleich(); assert.equal(p.flags & 8, 8, 'andere sehen 🤖'); assert.ok(!l.afkBot, 'keine Abwesend-Vertretung');
  const ort = { x: l.x, z: l.z }, mag = l.w.plaetze[0].mag;
  for (let n = 4; n <= 20; n++) a.r.send('e', [n, 1, 0, 1, 0.05, 0, 0]);
  a.r.send('schuss', [l.x, 1.5, l.z, 0, 0, 1, 0, 0]); a.r.send('schlag', 0);
  assert.ok(await bis(() => l.afkSeq === 20)); await warte(100); sim(raum, 1);
  assert.ok(abstand(l, ort) < 0.05, 'bleibt stehen, Lauf-Eingaben werden nur quittiert'); assert.equal(l.w.plaetze[0].mag, mag, 'eigener Schuss zählt nicht'); assert.ok(await bis(() => p.seq === 20));
  // Aktionen aus den Fenstern
  l.lp = 60; l.inv.hinzu('verband', 1); l.inv.hinzu('pistole', 1, 3);
  const i = () => l.inv.plaetze.findIndex(q => q.id === 'verband');
  a.r.send('chat', { text: 'bin kurz im Inventar' }); assert.ok(await bis(() => a.s.chat.some(n => /Inventar/.test(n.text))), 'Chat geht');
  a.r.send('ablege', [l.inv.plaetze.findIndex(q => q.id === 'pistole'), 1]); assert.ok(await bis(() => !l.inv.plaetze.some(q => q.id === 'pistole')), 'Ablegen geht');
  a.r.send('benutze', i()); assert.ok(await bis(() => l.aktion?.art === 'heilen'), 'Benutzen geht');
  sim(raum, 6); assert.ok(l.lp > 60, 'geheilt'); assert.ok(l.wache, 'Wache läuft weiter');
  await zu(a); assert.ok(await bis(() => a.s.wache.at(-1) === STAND.aus));
  a.r.send('e', [21, 1, 0, 0, 0.05, Math.PI / 2, 0]); assert.ok(await bis(() => p.seq === 21)); sim(raum, 0.2); assert.ok(abstand(l, ort) > 0.03, 'Eingabe wirkt sofort wieder');
  assert.ok(l.queue.length === 0);
  await a.r.leave();
});

test('Wehren: stehen bleiben, drehen, Zombies erschießen, bei Nähe zuschlagen; keine Abschuss-Punkte, nichts aufsammeln; danach dieselbe Waffe in der Hand', async () => {
  einst();
  const a = await eintreten('Anna'), { raum, l, sid } = a, P = offenerPlatz(14);
  hinstellen(l, P); leeren(raum); l.blick = 0;
  l.w.aktiv = 0;   // der Spieler hatte die Faust in der Hand
  l.autoNehmen = false; raum.boden.legeHin({ id: 'konserve', n: 1 }, P.x + 4, P.z);
  await auf(a);
  const zs = [zombie(raum, P.x, P.z - 12, sid), zombie(raum, P.x - 9, P.z - 5, sid)], nr = l.w.schussNr, boden = raum.boden.liste.size;
  const punkte = () => raum.punkte.liste.get('anna')?.zombies ?? 0, vorher = punkte();
  sim(raum, 0.3); assert.equal(l.w.schussNr, nr, 'kurze Reaktionszeit vor dem ersten Schuss');
  sim(raum, 20);
  assert.ok(zs.every(z => z.tot || !raum.zombies.liste.has(z.id)), `Zombies erledigt (${l.w.schussNr - nr} Schuss)`);
  assert.ok(l.w.schussNr > nr); assert.ok(abstand(l, P) < 0.05, 'nicht von der Stelle'); assert.ok(Math.abs(Math.atan2(Math.sin(l.blick), Math.cos(l.blick))) > 0.5, 'hat sich gedreht');
  assert.ok(await bis(() => a.s.sp.some(m => m[0] === sid)), 'der Spieler sieht die Schüsse seines Bots');
  assert.equal(punkte(), vorher, 'keine Abschuss-Punkte'); assert.equal(raum.boden.liste.size, boden, 'sammelt nichts');
  // Nahkampf: Zombie direkt davor, Magazin leer, Reserve vorhanden → zuschlagen
  leeren(raum); const z = zombie(raum, P.x, P.z + 1.0, sid); z.lp = z.lpMax = 5000; for (const w of l.w.plaetze) if (w) w.mag = 0; l.klingT = 0;
  let schlug = false; sim(raum, 3, () => { Object.assign(z, { x: l.x, z: l.z + 1.0 }); if (l.schlagT > 0) schlug = true; });
  assert.ok(schlug, 'schlägt bei Nähe zu'); assert.ok(z.lp < 5000);
  leeren(raum); await zu(a); assert.equal(l.w.aktiv, 0, 'wieder die Faust in der Hand');
  await a.r.leave();
});

test('Unter der Schwelle: erst ein Verband im Stehen, nie das große Medikit; reicht er, bleibt die Figur stehen', async () => {
  einst();
  const a = await eintreten('Anna'), { raum, l, sid } = a, P = offenerPlatz(16);
  hinstellen(l, P); leeren(raum); l.inv.entferne('verband', 99); l.inv.entferne('medikit', 99); l.inv.hinzu('medikit', 2); l.inv.hinzu('verband', 2); l.lp = 10;
  const z = zombie(raum, P.x + 14, P.z, sid); z.lp = z.lpMax = 1e6;
  await auf(a);
  sim(raum, 0.5); assert.equal(l.aktion?.art, 'heilen', 'zuerst der Verband'); assert.equal(l.aktion.id, 'verband'); assert.ok(abstand(l, P) < 0.05, 'im Stehen');
  assert.ok(await bis(() => a.s.aktion.some(m => m[0] === 'heilen' && m[2] === 1)), 'als Aktion der Wache gekennzeichnet (Fenster bleiben offen)');
  sim(raum, 8);
  assert.equal(l.lp, 55); assert.equal(l.inv.zaehle('verband'), 1, 'nur einer'); assert.equal(l.inv.zaehle('medikit'), 2); assert.equal(l.wache.flucht, null); assert.ok(abstand(l, P) < 0.05);
  // ohne Verband bei 5 LP und ohne Zombies: nichts tun, auch nicht zum Medikit greifen
  leeren(raum); l.inv.entferne('verband', 99); l.lp = 5; sim(raum, 4); assert.equal(l.lp, 5); assert.equal(l.aktion, null); assert.equal(l.inv.zaehle('medikit'), 2); assert.equal(l.wache.flucht, null);
  await zu(a); await a.r.leave();
});

test('Verband reicht nicht: Flucht zum Mitspieler (rote Warnung) und dort stehen bleiben', async () => {
  einst({ wacheLp: 70 });
  const a = await eintreten('Anna'), b = await eintreten('Bernd', a.r), { raum, l, sid } = a, P = offenerPlatz(16);
  hinstellen(l, P); hinstellen(b.l, { x: P.x - 12, z: P.z }); leeren(raum);
  l.inv.entferne('verband', 99); l.inv.entferne('medikit', 99); l.inv.hinzu('medikit', 2); l.inv.hinzu('verband', 1); l.lp = 10;
  const z = zombie(raum, P.x + 14, P.z, sid); z.lp = z.lpMax = 1e6;
  await auf(a);
  sim(raum, 0.5); assert.equal(l.aktion?.id, 'verband'); assert.equal(l.wache.flucht, null, 'erst der Verband');
  sim(raum, 1.8); assert.equal(l.lp, 55); assert.ok(l.wache.flucht && !l.wache.flucht.safe, 'flieht zum Mitspieler'); assert.ok(await bis(() => a.s.wache.includes(STAND.flieht)), 'rote Warnung');
  sim(raum, 8);
  assert.ok(abstand(l, b.l) < 4, `beim Mitspieler (${abstand(l, b.l).toFixed(1)} m)`); assert.equal(l.wache.stand, STAND.weg); assert.equal(l.inv.zaehle('medikit'), 2, 'das große Medikit bleibt unangetastet');
  const ort = { x: l.x, z: l.z }; Object.assign(b.l, { x: P.x - 12, z: P.z + 14 }); sim(raum, 6); assert.ok(abstand(l, ort) < 0.5, 'folgt niemandem');
  await zu(a); leeren(raum); await b.r.leave(); await a.r.leave(); einst();
});

test('Flucht ohne Munition zum Safehouse – nur bei Gefahr; ohne Zombies bleibt die Figur stehen', async () => {
  einst();
  const a = await eintreten('Anna'), { raum, l, sid } = a, k = raum.welt.kollision, s = raum.welt.start[0], innen = raum.welt.innen, d = innen.haeuser[innen.hausAn(s.x, s.z)].haustuer;
  let P; for (const m of [10, 9, 11, 12, 8, 13, 7]) { P = { x: d.x + d.nx * m, z: d.z + d.nz * m }; if (!k.blockiert(P.x, P.z, 0.4)) break; }   // (1,5-km-Karte: vor der Tür steht manchmal ein Baum)
  assert.ok(!k.blockiert(P.x, P.z, 0.4));
  hinstellen(l, P); leeren(raum); for (const w of l.w.plaetze) if (w) w.mag = 0; l.inv.entferne('mun_pistole', 999);
  await auf(a); sim(raum, 2); assert.equal(l.wache.flucht, null, 'keine Gefahr: stehen bleiben'); assert.ok(abstand(l, P) < 0.05);
  const z = zombie(raum, P.x + d.nx * 8, P.z + d.nz * 8, sid); z.lp = z.lpMax = 1e6;
  sim(raum, 15);
  assert.ok(l.wache.flucht?.safe, 'Ziel Safehouse'); assert.ok(l.wache.flucht.da, `angekommen (${abstand(l, s).toFixed(1)} m vor dem Platz)`); assert.ok(abstand(l, s) < 2);
  await zu(a); leeren(raum); await a.r.leave();
});

test('Bedingungen: nicht am Boden, im Fahrzeug, versteckt oder im Bus; Schalter aus = wie bisher; Meldung ohne Wirkung für Fremdwerte', async () => {
  einst();
  const a = await eintreten('Anna'), { raum, l } = a;
  for (const [feld, an, aus] of [['unten', true, false], ['fz', 0, null], ['versteckt', 'x', null], ['anBord', true, false], ['aufT', 5, 0]]) {
    l[feld] = an; l.fenster = false; raum.bots.fenster(a.sid, true); assert.equal(!!l.wache, false, feld);
    l[feld] = aus; raum.bots.schritt(0.05, performance.now()); assert.ok(l.wache, 'danach übernimmt sie: ' + feld);
    l[feld] = an; raum.bots.schritt(0.05, performance.now()); assert.equal(!!l.wache, false, 'und gibt ab: ' + feld);
    l[feld] = aus; raum.bots.fenster(a.sid, false);
  }
  a.r.send('fenster', 'ja'); await warte(150); assert.equal(!!l.wache, false, 'nur 1 oder true');
  await auf(a); einst({ wache: false }); raum.schritt(0.05); assert.equal(!!l.wache, false, 'Schalter aus: sofort zurück'); assert.ok(await bis(() => a.s.wache.at(-1) === STAND.aus));
  einst({ wache: false, afk: 2 }); sim(raum, 3.2); assert.ok(l.afkBot, 'ohne Wache gilt die Abwesend-Regel auch bei offenem Fenster');
  await a.r.leave();
});

test('Abwesend-Regel: offenes Fenster macht nicht abwesend; nach dem Schließen zählt sie wieder; Fenster öffnen holt Abwesende zurück; Verbindungsabbruch wie bisher', async () => {
  einst({ afk: 2, vertretung: 60 });
  const a = await eintreten('Anna'), b = await eintreten('Bernd', a.r), { raum, l } = a;
  leeren(raum); await auf(a);
  sim(raum, 8, () => { b.l.aktivT = raum.bots.zeit; }); assert.ok(l.wache && !l.afkBot, 'lange im Menü: kein Folge-Bot');
  await zu(a); sim(raum, 0.5, () => { b.l.aktivT = raum.bots.zeit; }); assert.ok(!l.afkBot);
  sim(raum, 3.5, () => { b.l.aktivT = raum.bots.zeit; }); assert.ok(l.afkBot, 'ohne Fenster wie bisher abwesend');
  await auf(a); assert.ok(!l.afkBot, 'Fenster geöffnet: wieder da');
  a.r.send('fenster', 0); await bis(() => !l.wache);   // verdeckter Tab meldet „zu“
  await auf(a);
  await a.r.leave(false); assert.ok(await bis(() => l.verwaist && l.afkBot), 'Vertretung'); assert.equal(!!l.wache, false); assert.equal(l.fenster, false);
  await b.r.leave(); einst();
});

test('Laufende Aktion: Durchsuchen läuft ohne Bedrohung weiter, bei Bedrohung bricht die Wache ab und wehrt sich; Quizfrage kommt und wird beantwortet', async () => {
  einst();
  const a = await eintreten('Dora'), { raum, l, sid } = a, P = offenerPlatz(14), kiste = raum.behaelter.liste.get('safe');   // eigener Name: kein gesicherter Spielstand aus den Tests davor
  hinstellen(l, P); leeren(raum); await auf(a);
  assert.ok(aktionStarten(raum, sid, 'durchsuchen', 3, { id: 'gibtsnicht' }));
  const fern = zombie(raum, P.x, P.z + 13, sid); fern.lp = fern.lpMax = 1e6; const nr = l.w.schussNr;
  sim(raum, 1); assert.equal(l.aktion?.art, 'durchsuchen', 'weiter'); assert.equal(l.w.schussNr, nr);
  Object.assign(fern, { x: P.x, z: P.z + 3.5 }); sim(raum, 2); assert.equal(l.aktion, null, 'bedroht: abgebrochen'); assert.ok(l.w.schussNr > nr, 'wehrt sich');
  leeren(raum);
  // Quiz: bei offenem Fenster (z. B. Chat) wird trotzdem gefragt, die Antwort wirkt
  raum.einst.quizChance = 100; const b = [...raum.behaelter.liste.values()].find(x => x !== kiste && x.inhalt === null);
  assert.ok(raum.quiz.stellen(sid, b), 'Frage trotz Wache'); assert.ok(await bis(() => a.s.quiz.length === 1));
  a.r.send('quizAntwort', { id: a.s.quiz[0].id, index: 0 }); assert.ok(await bis(() => !raum.quiz.offen.has(sid)), 'beantwortet'); assert.ok(l.wache, 'Wache läuft weiter');
  raum.einst.quizChance = 0; await a.r.leave();
});

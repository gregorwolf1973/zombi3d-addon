// Etappe 4 (0.15.0): gemeinsame Aufgaben (erzeugen, Fortschritt und Belohnung – auch zu zweit –, Einstellungen je Level) und Quiz beim Durchsuchen
// (richtig/falsch → Fund, Zeit, Abbruch, zwei Spieler am selben Behälter, Fragen aus dem Wiki mit Rückfall auf die mitgelieferte Liste).
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { Client } from '@colyseus/sdk';
import { matchMaker } from '@colyseus/core';
import { starte } from '../server/index.mjs';
import { fuellen, mulberry32, hashText } from '../server/fundtabellen.mjs';
import { ARTEN, AUFGABEN_MAX, BELOHNUNG, belohnung, belohnungText } from '../server/aufgaben.mjs';
import { QUIZ_BONUS } from '../server/quiz.mjs';
import { leseSpielfragen, mischeAntworten, waehleFrage, holeFragen, setzeFragenquelle, fragenLage } from '../server/quizfragen.mjs';
import { bereinige, grundwerte, laufzeit, vonOptionen, ausOptionen, bereinigeUrl, LEVEL_FELDER, GRUPPEN } from '../server/einstellungen.mjs';
import { LEVEL_KATALOG } from '../gemeinsam/levelkatalog.mjs';
import { GEGENSTAENDE, BEHAELTER_ARTEN } from '../gemeinsam/gegenstaende.mjs';
import { freierPort, bis, warte } from './hilfe.mjs';

const L = LEVEL_KATALOG[0].id;
const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'zombi3d-quiz-'));
const MITGELIEFERT = path.join(import.meta.dirname, '..', 'server', 'spielfragen.txt');
let server, url;
before(async () => {
  setzeFragenquelle(path.join(tmp, 'gibtsnicht.txt'));   // kein Wiki: mitgelieferte Liste
  const port = await freierPort(); url = `http://127.0.0.1:${port}`;
  server = await starte({ port, leise: true, optionen: { zombies_grund: 0, zombies_je_spieler: 0, horde_je_spieler: 0, aufgaben: 3, aufgaben_pause: 0, quiz_chance: 0, wiki_adresse: 'https://wiki.example.org/' } });
});
after(async () => { await server.gracefullyShutdown(false).catch(() => {}); fs.rmSync(tmp, { recursive: true, force: true }); });

const NACHR = ['inv', 'fund', 'bz', 'meldung', 'aufgaben', 'quiz', 'quizErgebnis', 'bd'];
async function eintreten(name, mit = null) {
  const c = new Client(url), raum = mit ? await c.joinById(mit.roomId, { name }) : await c.create('zombi3d', { name });
  raum.nachr = Object.fromEntries(NACHR.map(k => [k, []]));
  for (const k of NACHR) raum.onMessage(k, m => raum.nachr[k].push(m));
  raum.onMessage('*', () => {});
  await bis(() => raum.state?.spieler?.has(raum.sessionId));
  return raum;
}
const serverRaum = r => matchMaker.getLocalRoomById(r.roomId);
const zu = (l, b) => { const d = b.innen ? 0.5 : 0.3; l.x = b.x + Math.sin(b.b ?? 0) * d; l.z = b.z + Math.cos(b.b ?? 0) * d; l.ebene = b.ebene ?? 0; l.schutzT = 99; l.aktion = null; };
const letzte = r => r.nachr.aufgaben.at(-1) ?? [];
// nur diese eine Aufgabe laufen lassen (die übrigen Plätze sind durch lange Pausen belegt)
function nur(sr, art) { const s = sr.aufgaben; s.liste = []; s.pausen = Array(AUFGABEN_MAX - 1).fill(1e6); const a = s.ziehen(art); assert.ok(a, 'Aufgabe ' + art + ' lässt sich ziehen'); return a; }
// frischen Behälter einer Art durchsuchen (Spieler dorthin stellen, öffnen, auf Fund oder Quiz warten)
async function suche(sr, raum, b, warteAuf = 'fund') {
  const l = sr.lauf.get(raum.sessionId), n = raum.nachr[warteAuf].length; zu(l, b);
  assert.ok(sr.behaelter.oeffnen(raum.sessionId, b.id), 'öffnen ' + b.id);
  assert.ok(await bis(() => raum.nachr[warteAuf].length > n, 8000), `${warteAuf} nach dem Durchsuchen von ${b.id}`);
  return raum.nachr[warteAuf].at(-1);
}
const frische = (sr, art, n = 1) => [...sr.behaelter.liste.values()].filter(b => b.art === art && b.inhalt === null && !b.quiz).slice(0, n);
const normal = (b, faktor = 1) => fuellen(b.art, mulberry32(hashText(b.id) ^ Math.imul(b.fuellung + 1, 0x9e3779b1)), faktor);

test('Einstellungen je Level: Vorgaben, Grenzen, Laufzeitwerte, Wiki-Adresse; Tests und Werkzeuge laufen ohne Aufgaben und Quiz', () => {
  const g = grundwerte(), lv = g.zombies.level[L];
  assert.equal(lv.aufgaben, 3); assert.equal(lv.aufgabenBelohnung, 100); assert.equal(lv.aufgabenUmfang, 100); assert.equal(lv.aufgabenPause, 30); assert.equal(lv.quizChance, 30); assert.equal(lv.quizBonus, 2);
  assert.equal(g.quiz.zeit, 30); assert.equal(g.quiz.wikiAdresse, '');
  for (const k of ['aufgaben', 'aufgabenBelohnung', 'aufgabenUmfang', 'aufgabenPause', 'quizChance', 'quizBonus']) assert.ok(LEVEL_FELDER.some(f => f.k === k), 'Feld je Level: ' + k);
  assert.ok(GRUPPEN.find(x => x.id === 'quiz').felder.some(f => f.k === 'wikiAdresse' && f.text), 'Wiki-Adresse als Textfeld in der Verwaltung');
  const e = bereinige({ zombies: { level: { [L]: { aufgaben: 9, aufgabenBelohnung: -5, quizChance: 250, quizBonus: 2.6 } } }, quiz: { zeit: 1, wikiAdresse: ' https://wiki.example.org/ ' } }, g);
  assert.equal(e.zombies.level[L].aufgaben, AUFGABEN_MAX, 'höchstens 3 gleichzeitig'); assert.equal(e.zombies.level[L].aufgabenBelohnung, 0); assert.equal(e.zombies.level[L].quizChance, 100); assert.equal(e.zombies.level[L].quizBonus, 3);
  assert.equal(e.quiz.zeit, 5); assert.equal(e.quiz.wikiAdresse, 'https://wiki.example.org/');
  assert.equal(bereinige({ quiz: { wikiAdresse: 'javascript:alert(1)' } }, e).quiz.wikiAdresse, '', 'nur http/https'); assert.equal(bereinigeUrl('http://x.de/a b'), '');
  assert.equal(bereinige({ zombies: { level: { [L]: { aufgaben: 1 } } } }, e).quiz.wikiAdresse, 'https://wiki.example.org/', 'Teiländerung lässt den Rest stehen');
  const r = laufzeit(bereinige({ zombies: { level: { [L]: { aufgaben: 2, aufgabenBelohnung: 150, aufgabenUmfang: 50, aufgabenPause: 12, quizChance: 40, quizBonus: 1 } } }, quiz: { zeit: 20, wikiAdresse: 'https://w.de' } }));
  assert.deepEqual([r.aufgabenAnzahl, r.aufgabenBelohnung, r.aufgabenUmfang, r.aufgabenPause, r.quizChance, r.quizBonus, r.quizZeit, r.wikiAdresse], [2, 1.5, 0.5, 12, 40, 1, 20, 'https://w.de']);
  assert.equal(ausOptionen({ zombies_grund: 0 }).aufgabenAnzahl, 0, 'Tests: ohne Aufgaben'); assert.equal(ausOptionen({ zombies_grund: 0 }).quizChance, 0, 'Tests: ohne Quiz');
  assert.equal(ausOptionen({ zombies_grund: 0, aufgaben: 2, quiz_chance: 50 }).aufgabenAnzahl, 2); assert.equal(ausOptionen({ zombies_grund: 0, quiz_chance: 50 }).quizChance, 50);
  assert.equal(laufzeit(vonOptionen({ stun_server: 'stun:x' })).aufgabenAnzahl, 3, 'Add-on (nur STUN/TURN-Optionen): Vorgaben'); assert.equal(laufzeit(vonOptionen({})).quizChance, 30);
});

test('Fragen lesen: Wiki-Tabelle, Fehlerzeilen, Antworten mischen, keine Wiederholung bis alle dran waren', () => {
  const text = '====== Spielfragen ======\n^ Thema ^ Frage ^ Richtig ^ Falsch 1 ^ Falsch 2 ^ Seite ^\n| Wasser | Wie viel **Wasser** je Tag? | Zwei Liter | Ein Glas | Zehn Liter | [[handbuch:de:k07_wasser|Wasser]] |\n| Licht | Was nimmt man? | LED-Lampe | Kerze | Fackel | [[handbuch:de:k09]] |\n| Kaputt | Ohne Antworten? | | | | |\n| Licht | Was nimmt man? | LED-Lampe | Kerze | Fackel | |\n';
  const { fragen, fehler } = leseSpielfragen(text);
  assert.equal(fragen.length, 2); assert.equal(fehler.length, 2, 'unvollständige und doppelte Zeile übersprungen');
  assert.deepEqual({ ...fragen[0], id: 0 }, { id: 0, thema: 'Wasser', frage: 'Wie viel Wasser je Tag?', richtig: 'Zwei Liter', falsch: ['Ein Glas', 'Zehn Liter'], seite: 'handbuch:de:k07_wasser' });
  const m = mischeAntworten(fragen[0], mulberry32(3)); assert.equal(m.antworten.length, 3); assert.equal(m.antworten[m.richtigIndex], 'Zwei Liter');
  const gestellt = new Set(), a = waehleFrage(fragen, gestellt, mulberry32(1)); gestellt.add(a.id);
  assert.notEqual(waehleFrage(fragen, gestellt, mulberry32(1)).id, a.id, 'erst die noch nicht gestellte'); assert.equal(waehleFrage([], gestellt), null);
});

test('Fragenquelle: Wiki-Seite zuerst, ohne Wiki die mitgelieferte Liste, ohne beides keine Fragen', () => {
  const wiki = path.join(tmp, 'spielfragen.txt');
  fs.writeFileSync(wiki, '^ Thema ^ Frage ^ Richtig ^ Falsch 1 ^ Falsch 2 ^ Seite ^\n| T | Frage aus dem Wiki? | Ja | Nein | Vielleicht | [[x:y]] |\n');
  try {
    setzeFragenquelle(wiki, MITGELIEFERT);
    assert.deepEqual(holeFragen().map(f => f.frage), ['Frage aus dem Wiki?']); assert.deepEqual(fragenLage(), { anzahl: 1, quelle: 'wiki', seite: 'krisenvorsorge:spielfragen' });
    setzeFragenquelle(path.join(tmp, 'fehlt.txt'), MITGELIEFERT);
    assert.ok(holeFragen().length >= 20, 'mitgelieferte Liste: ' + holeFragen().length); assert.equal(fragenLage().quelle, 'mitgeliefert');
    for (const f of holeFragen()) { assert.ok(f.frage && f.richtig && f.falsch.length === 2 && f.id); assert.ok(!f.falsch.includes(f.richtig)); }
    fs.writeFileSync(wiki, 'Seite ohne Tabelle\n'); setzeFragenquelle(wiki, MITGELIEFERT);
    assert.equal(fragenLage().quelle, 'mitgeliefert', 'leere Wiki-Seite: Rückfall');
    setzeFragenquelle(path.join(tmp, 'fehlt.txt'), null);
    assert.deepEqual(holeFragen(), []); assert.equal(fragenLage().quelle, 'keine');
  } finally { setzeFragenquelle(path.join(tmp, 'gibtsnicht.txt'), MITGELIEFERT); }
});

test('Belohnung: Würfe aus der Tabelle, zusammengefasst, nur bekannte Gegenstände', () => {
  for (const c of [...BELOHNUNG, ...QUIZ_BONUS]) assert.ok(c === 'mun' || GEGENSTAENDE[c], c);
  const b = belohnung(6, mulberry32(5)); assert.ok(b.length >= 1 && b.length <= 6); assert.equal(new Set(b.map(e => e.id)).size, b.length, 'gleiche Dinge zusammengefasst');
  for (const e of b) assert.ok(GEGENSTAENDE[e.id] && e.n >= 1); assert.equal(belohnung(0, mulberry32(5)).length, 0);
  assert.match(belohnungText([{ id: 'mun_pistole', n: 24 }, { id: 'verband', n: 1 }]), /^24 × Pistolenmunition, Verband$/);
});

test('Aufgaben erzeugen: bis zu drei verschiedene, an alle gemeldet; allein ohne „retten“; Anzahl aus der Verwaltung gilt sofort', async () => {
  const a = await eintreten('Anna'), sr = serverRaum(a);
  try {
    assert.ok(await bis(() => letzte(a).length === 3), 'drei Aufgaben nach dem Beitritt: ' + JSON.stringify(letzte(a)));
    const l = letzte(a); assert.equal(new Set(sr.aufgaben.liste.map(x => x.art)).size, 3, 'drei verschiedene Arten');
    for (const x of l) { assert.ok(x.id && x.sym && x.text && x.z >= 1 && x.f === 0 && x.ok === 0, JSON.stringify(x)); }
    assert.ok(!sr.aufgaben.liste.some(x => x.art === 'retten'), 'allein gibt es nichts zu retten');
    for (const x of sr.aufgaben.liste) if (x.ort) { assert.ok(Number.isFinite(x.ort.x) && x.ort.x >= -960 && x.ort.x <= 540 && x.ort.z >= -840 && x.ort.z <= 660); assert.ok(l.find(y => y.id === x.id).ort.length === 2); }
    // jede Art lässt sich ziehen und hat Text und Ziel
    sr.aufgaben.liste = []; sr.aufgaben.pausen = [1e6, 1e6, 1e6];
    for (const art of Object.keys(ARTEN)) { const x = sr.aufgaben.ziehen(art); assert.ok(x && x.text.length > 5 && x.ziel >= 1, art); if (['haus', 'fahrzeug', 'erkunden', 'bringen'].includes(art)) assert.ok(x.ort, art + ' hat einen Ort'); }
    sr.aufgaben.liste = []; sr.aufgaben.pausen = [];
    // zweiter Spieler bekommt denselben Stand; Ziele wachsen mit der Spielerzahl
    const zAllein = nur(sr, 'zombies').ziel; sr.aufgaben.pausen = [];
    const b = await eintreten('Bernd', a);
    assert.ok(await bis(() => letzte(b).length === 3 && letzte(a).length === 3)); assert.deepEqual(letzte(b).map(x => x.id).sort(), letzte(a).map(x => x.id).sort());
    assert.ok(await bis(() => sr.aufgaben.liste.find(x => x.art === 'zombies').ziel > zAllein), 'zu zweit mehr Zombies');
    // Verwaltung: Anzahl 1 → nur noch eine, 0 → keine, 3 → wieder drei
    server.einstellungenAnwenden({ zombies: { level: { [L]: { aufgaben: 1 } } } });
    assert.ok(await bis(() => letzte(a).length === 1 && letzte(b).length === 1), 'Anzahl 1');
    server.einstellungenAnwenden({ zombies: { level: { [L]: { aufgaben: 0 } } } });
    assert.ok(await bis(() => letzte(a).length === 0), 'Anzahl 0 = keine Aufgaben');
    server.einstellungenAnwenden({ zombies: { level: { [L]: { aufgaben: 3 } } } });
    assert.ok(await bis(() => letzte(a).length === 3), 'wieder drei');
    await b.leave();
  } finally { server.einstellungenAnwenden({ zombies: { level: { [L]: { aufgaben: 3, aufgabenBelohnung: 100, aufgabenUmfang: 100, aufgabenPause: 0 } } } }); await a.leave(); }
});

test('Fortschritt und Belohnung zu zweit: Zombies, Durchsuchen (beide zählen), Belohnung für jeden, volle Taschen → Boden, neue Aufgabe danach', async () => {
  const a = await eintreten('Anna'), b = await eintreten('Bernd', a), sr = serverRaum(a), la = sr.lauf.get(a.sessionId), lb = sr.lauf.get(b.sessionId);
  try {
    await bis(() => letzte(a).length === 3);
    sr.aufgaben.rnd = mulberry32(11);
    // Zombies erledigen: gemeinsamer Zähler
    const z = nur(sr, 'zombies'); assert.equal(z.ziel, 16, '12 + 4 je weiterem Spieler');
    sr.zombies.besiegt = (sr.zombies.besiegt ?? 0) + 5;
    assert.ok(await bis(() => letzte(a).find(x => x.id === z.id)?.f === 5 && letzte(b).find(x => x.id === z.id)?.f === 5), 'beide sehen 5/16');
    const vorA = la.inv.plaetze.reduce((s, p) => s + p.n, 0), vorB = lb.inv.plaetze.reduce((s, p) => s + p.n, 0);
    lb.inv.plaetze = Array.from({ length: lb.inv.max }, () => ({ id: 'rucksack', n: 1 }));   // Bernds Taschen sind voll
    const boden0 = sr.boden.liste.size;
    sr.zombies.besiegt += 11;
    assert.ok(await bis(() => letzte(a).find(x => x.id === z.id)?.ok === 1), 'erledigt');
    const fertig = letzte(a).find(x => x.id === z.id); assert.ok(fertig.bel.length > 3, 'Belohnung genannt: ' + fertig.bel);
    assert.ok(a.nachr.meldung.some(t => /Aufgabe erledigt: Erledigt 16 Zombies – Belohnung für alle: /.test(t)) && b.nachr.meldung.some(t => /Aufgabe erledigt/.test(t)), 'Meldung an beide');
    assert.ok(la.inv.plaetze.reduce((s, p) => s + p.n, 0) > vorA, 'Anna hat die Belohnung im Inventar'); void vorB;
    assert.ok(sr.boden.liste.size > boden0, 'Bernds Belohnung liegt am Boden (Taschen voll)');
    assert.ok([...sr.boden.liste.values()].some(x => Math.hypot(x.x - lb.x, x.z - lb.z) < 0.1), 'vor seinen Füßen');
    lb.inv.plaetze = []; lb.inv.geaendert = true;
    // Pause 0: sofort eine neue Aufgabe (die Pausenplätze aus nur() halten die anderen frei)
    sr.aufgaben.pausen = [1e6];
    assert.ok(await bis(() => sr.aufgaben.offene().length === 2), 'Nachschub nach dem Erledigen');
    // Durchsuchen: Anna und Bernd durchsuchen je eine Mülltonne, beide zählen für dieselbe Aufgabe
    sr.aufgaben.rnd = () => 0.5;   // SUCH[2] = Mülltonnen
    const s = nur(sr, 'suchen'); assert.equal(s.d.v, 'tonne'); assert.equal(s.ziel, 8, '6 + 2 je weiterem Spieler'); assert.match(s.text, /Durchsucht 8 Mülltonnen/);
    const [t1, t2, t3] = frische(sr, 'tonne', 3), [g1] = frische(sr, 'garage');
    await suche(sr, a, t1); await suche(sr, b, t2);
    assert.ok(await bis(() => letzte(a).find(x => x.id === s.id)?.f === 2), 'zwei Tonnen von zwei Spielern');
    await suche(sr, a, g1); await suche(sr, a, t1);   // falsche Art und schon durchsuchte Tonne zählen nicht
    await warte(700); assert.equal(sr.aufgaben.liste.find(x => x.id === s.id).f, 2);
    // Umfang 25 %: Ziel 2 → sofort erledigt
    server.einstellungenAnwenden({ zombies: { level: { [L]: { aufgabenUmfang: 25, aufgabenBelohnung: 0 } } } });
    const meld = a.nachr.meldung.length;
    assert.ok(await bis(() => letzte(a).find(x => x.id === s.id)?.ok === 1), 'Umfang gesenkt: erledigt');
    assert.ok(a.nachr.meldung.slice(meld).some(t => /Aufgabe erledigt: Durchsucht 2 Mülltonnen$/.test(t)), 'Belohnung 0 %: Meldung ohne Belohnung');
    void t3;
  } finally { server.einstellungenAnwenden({ zombies: { level: { [L]: { aufgaben: 3, aufgabenBelohnung: 100, aufgabenUmfang: 100, aufgabenPause: 0 } } } }); await b.leave(); await a.leave(); }
});

test('Aufgaben der 3D-Welt: Haus, Sonderfahrzeug, Erkunden, Bringen zur Kirche, Retten', async () => {
  const a = await eintreten('Anna'), b = await eintreten('Bernd', a), sr = serverRaum(a), la = sr.lauf.get(a.sessionId), lb = sr.lauf.get(b.sessionId);
  const erledigt = x => bis(() => sr.aufgaben.liste.find(y => y.id === x.id)?.ok || !sr.aufgaben.liste.some(y => y.id === x.id) && a.nachr.meldung.some(t => t.includes(x.text)), 8000);
  try {
    await bis(() => letzte(a).length === 3); sr.aufgaben.rnd = mulberry32(4);
    // markiertes Haus: nur Möbel dieses Hauses zählen
    const h = nur(sr, 'haus'), haus = sr.aufgaben.haeuser.find(x => x.nr === h.d.nr);
    assert.ok(h.ziel >= 2 && h.ziel <= 3); assert.ok(Math.hypot(h.ort.x - sr.kiste.x, h.ort.z - sr.kiste.z) >= 70, 'nicht gleich neben der Kirche');
    const fremd = [...sr.behaelter.liste.values()].find(x => x.innen && x.haus !== h.d.nr && x.inhalt === null);
    await suche(sr, a, fremd); await warte(600); assert.equal(sr.aufgaben.liste.find(x => x.id === h.id).f, 0, 'fremdes Haus zählt nicht');
    const moebel = haus.ids.map(id => sr.behaelter.liste.get(id)).filter(x => x.inhalt === null).slice(0, h.ziel);
    for (const [i, m] of moebel.entries()) await suche(sr, i % 2 ? b : a, m);
    assert.ok(await erledigt(h), 'Haus durchsucht');
    // Sonderfahrzeug mit Kofferraum
    const f = nur(sr, 'fahrzeug'); assert.match(f.text, /^Durchsucht (das|den) .+ \(Kofferraum\)$/);
    await suche(sr, b, sr.behaelter.liste.get(f.d.bid)); assert.ok(await erledigt(f), 'Kofferraum des Sonderfahrzeugs');
    assert.equal(sr.aufgaben.ziehen('fahrzeug')?.d.bid === f.d.bid, false, 'ein durchsuchter Kofferraum wird nicht noch einmal Ziel'); sr.aufgaben.liste = sr.aufgaben.liste.filter(x => x.ok);
    // Erkunden: ein Spieler muss hin
    const e = nur(sr, 'erkunden'); assert.match(e.text, /^Erkundet (den|das|die) /);
    la.x = e.ort.x + 30; la.z = e.ort.z; await warte(700); assert.equal(sr.aufgaben.liste.find(x => x.id === e.id).f, 0, '30 m entfernt zählt nicht');
    la.x = e.ort.x + 4; assert.ok(await erledigt(e), 'Fahrzeug erreicht');
    // Bringen: Benzin im Inventar, an der Waffenkiste wird abgegeben – gemeinsam
    sr.aufgaben.rnd = () => 0;   // BRING[0] = Benzinkanister
    const br = nur(sr, 'bringen'); assert.equal(br.d.ding, 'benzin'); assert.equal(br.ziel, 3, '2 + 1 je weiterem Spieler'); assert.deepEqual([br.ort.x, br.ort.z], [sr.kiste.x, sr.kiste.z]);
    la.inv.plaetze = []; lb.inv.plaetze = []; la.ebene = 0; lb.ebene = 0; la.inv.hinzu('benzin', 2); lb.inv.hinzu('benzin', 2);
    la.x = sr.kiste.x + 40; la.z = sr.kiste.z; lb.x = sr.kiste.x + 40; lb.z = sr.kiste.z + 2;
    await warte(700); assert.equal(la.inv.zaehle('benzin'), 2, 'unterwegs wird nichts abgegeben');
    la.x = sr.kiste.x + 1; la.z = sr.kiste.z;
    assert.ok(await bis(() => la.inv.zaehle('benzin') === 0 && letzte(b).find(x => x.id === br.id)?.f === 2), 'Anna gibt zwei ab, Bernd sieht 2/3');
    assert.ok(a.nachr.meldung.some(t => /2 × Benzinkanister abgegeben \(2\/3\)/.test(t)));
    lb.x = sr.kiste.x - 1; lb.z = sr.kiste.z;
    assert.ok(await erledigt(br), 'Bernd bringt den dritten'); assert.equal(lb.inv.zaehle('benzin'), 1, 'nur so viel wie fehlt');
    // Retten: Bernd belebt Anna wieder
    sr.aufgaben.rnd = mulberry32(2);
    const r = nur(sr, 'retten');
    la.x = sr.kiste.x + 3; la.z = sr.kiste.z + 3; lb.x = la.x + 1; lb.z = la.z; la.schutzT = 0; la.unten = true; la.untenSek = 0; la.hilfe = 0.9; la.lp = 0; lb.inv.hinzu('medikit', 1);
    const halten = setInterval(() => { lb.helfenT = 1; }, 100);
    try { assert.ok(await erledigt(r), 'wiederbelebt'); } finally { clearInterval(halten); }
    assert.equal(la.unten, false);
    // allein gibt es „retten“ nicht: die laufende Aufgabe entfällt, wenn der Mitspieler geht
    const r2 = nur(sr, 'retten'); await b.leave();
    assert.ok(await bis(() => !sr.aufgaben.liste.some(x => x.id === r2.id)), '„retten“ entfällt allein');
  } finally { try { await b.leave(); } catch { /* schon weg */ } await a.leave(); }
});

test('Quiz beim Durchsuchen: Frage statt Fund, richtig = Zusatzfunde, falsch/Abbruch/Zeit = normaler Fund, Link ins Wiki', async () => {
  const a = await eintreten('Anna'), sr = serverRaum(a), q = sr.quiz;
  try {
    server.einstellungenAnwenden({ zombies: { level: { [L]: { quizChance: 100, quizBonus: 2, aufgaben: 0 } } } });
    q.rnd = mulberry32(21);
    // die Waffenkiste am Safehouse fragt nie
    const kiste = sr.behaelter.liste.get('safe'); await suche(sr, a, { ...kiste, b: 0 }); assert.equal(a.nachr.quiz.length, 0);
    // richtig
    const [t1, t2, t3, t4] = frische(sr, 'tonne', 4), erwartet1 = normal(t1);
    const frage = await suche(sr, a, t1, 'quiz');
    assert.ok(frage.id && frage.frage.length > 5 && frage.antworten.length === 3 && frage.zeit === 30 && frage.bonus === 2, JSON.stringify(frage));
    assert.equal(a.nachr.fund.filter(f => f.id === t1.id).length, 0, 'noch kein Fund'); assert.equal(t1.inhalt, null, 'Inhalt erst nach der Antwort'); assert.equal(sr.behaelter.zustand(t1), 0);
    assert.equal(frage.richtig, undefined, 'die Lösung geht nicht zum Client'); assert.ok(!JSON.stringify(frage).includes('richtigIndex'));
    const offen = q.offen.get(a.sessionId); assert.equal(frage.antworten[offen.richtigIndex], offen.richtig);
    a.send('quizAntwort', { id: frage.id, index: offen.richtigIndex });
    assert.ok(await bis(() => a.nachr.quizErgebnis.length === 1 && a.nachr.fund.some(f => f.id === t1.id)));
    const erg = a.nachr.quizErgebnis[0]; assert.equal(erg.richtig, true); assert.equal(erg.index, offen.richtigIndex); assert.equal(erg.loesung, offen.richtig);
    assert.match(erg.link, /^https:\/\/wiki\.example\.org\/doku\.php\?id=[a-z0-9_%A-F]+$/, 'Link zur Erklärseite: ' + erg.link);
    const menge = l => l.reduce((s, e) => s + (e.mag !== undefined ? 1 : e.n), 0);
    assert.ok(menge(t1.inhalt) > menge(erwartet1), `mehr als der normale Inhalt: ${JSON.stringify(t1.inhalt)} statt ${JSON.stringify(erwartet1)}`);
    for (const e of erwartet1) assert.ok(t1.inhalt.some(x => x.id === e.id && x.n >= e.n), 'der normale Inhalt ist dabei');
    assert.deepEqual(a.nachr.fund.at(-1).inhalt.map(e => e[0]), t1.inhalt.map(e => e.id), 'Fundfenster zeigt den Inhalt');
    // falsch: genau der normale Inhalt
    const erwartet2 = normal(t2), f2 = await suche(sr, a, t2, 'quiz'), o2 = q.offen.get(a.sessionId);
    assert.notEqual(f2.id, frage.id, 'nicht dieselbe Frage noch einmal');
    a.send('quizAntwort', { id: f2.id, index: (o2.richtigIndex + 1) % 3 });
    assert.ok(await bis(() => a.nachr.quizErgebnis.length === 2 && a.nachr.fund.some(f => f.id === t2.id)));
    assert.equal(a.nachr.quizErgebnis[1].richtig, false); assert.equal(a.nachr.quizErgebnis[1].loesung, o2.richtig); assert.deepEqual(t2.inhalt, erwartet2, 'falsch = normaler Fund');
    // weggeklickt
    const erwartet3 = normal(t3); await suche(sr, a, t3, 'quiz'); a.send('quizAbbruch');
    assert.ok(await bis(() => a.nachr.quizErgebnis.length === 3)); assert.equal(a.nachr.quizErgebnis[2].grund, 'abbruch'); assert.deepEqual(t3.inhalt, erwartet3);
    // Zeit um; eine Antwort auf eine alte Frage zählt nicht
    const erwartet4 = normal(t4), f4 = await suche(sr, a, t4, 'quiz'), o4 = q.offen.get(a.sessionId);
    a.send('quizAntwort', { id: frage.id, index: o4.richtigIndex }); await warte(200); assert.ok(q.offen.has(a.sessionId), 'falsche Frage-Id wird übergangen');
    o4.t = 0.05;
    assert.ok(await bis(() => a.nachr.quizErgebnis.length === 4)); assert.equal(a.nachr.quizErgebnis[3].grund, 'zeit'); assert.equal(a.nachr.quizErgebnis[3].richtig, false); assert.deepEqual(t4.inhalt, erwartet4);
    a.send('quizAntwort', { id: f4.id, index: o4.richtigIndex }); await warte(200); assert.deepEqual(t4.inhalt, erwartet4, 'zu spät: kein Zusatzfund');
    // Chance 0: kein Quiz; ohne Fragen: kein Quiz
    server.einstellungenAnwenden({ zombies: { level: { [L]: { quizChance: 0 } } } });
    const [t5, t6, t7] = frische(sr, 'tonne', 3); await suche(sr, a, t5); assert.equal(a.nachr.quiz.length, 4);
    server.einstellungenAnwenden({ zombies: { level: { [L]: { quizChance: 100 } } } });
    setzeFragenquelle(path.join(tmp, 'fehlt.txt'), null);
    try { await suche(sr, a, t6); assert.equal(a.nachr.quiz.length, 4, 'ohne Fragen wird ganz normal durchsucht'); } finally { setzeFragenquelle(path.join(tmp, 'gibtsnicht.txt'), MITGELIEFERT); }
    // jagt ein Zombie den Spieler in der Nähe, kommt keine Frage
    const la = sr.lauf.get(a.sessionId); zu(la, t7);
    const zb = sr.zombies.spawn(la.x + 8, la.z); zb.ziel = a.sessionId;
    assert.equal(q.gefahr(a.sessionId), true); assert.equal(q.stellen(a.sessionId, t7), false, 'Gefahr: keine Frage'); sr.zombies.liste.delete(zb.id);
    assert.equal(q.stellen(a.sessionId, t7), true); q.aufloesen(a.sessionId, -1, 'abbruch');
  } finally { server.einstellungenAnwenden({ zombies: { level: { [L]: { quizChance: 0, aufgaben: 3 } } } }); await a.leave(); }
});

test('Quiz zu zweit: der Zweite bekommt sofort den normalen Inhalt, die richtige Antwort legt die Zusatzfunde dazu; Durchsuchen mit Quiz zählt für Aufgaben', async () => {
  const a = await eintreten('Anna'), b = await eintreten('Bernd', a), sr = serverRaum(a), q = sr.quiz;
  try {
    server.einstellungenAnwenden({ zombies: { level: { [L]: { quizChance: 100, quizBonus: 3, aufgaben: 3, aufgabenBelohnung: 0 } } } });
    await bis(() => letzte(a).length === 3);
    sr.aufgaben.rnd = () => 0.5; const s = nur(sr, 'suchen'); assert.equal(s.d.v, 'tonne');
    const [t1] = frische(sr, 'tonne'), erwartet = normal(t1);
    await suche(sr, a, t1, 'quiz'); assert.equal(t1.quiz, a.sessionId);
    sr.lauf.get(a.sessionId).x += 1.2;   // Anna tritt zur Seite (sonst schieben sich die beiden weg und Bernds Durchsuchen bricht ab); die Frage bleibt offen
    await warte(600); assert.equal(sr.aufgaben.liste.find(x => x.id === s.id).f, 0, 'während der Frage zählt der Behälter noch nicht');
    const fb = await suche(sr, b, t1);   // Bernd durchsucht dieselbe Tonne: keine zweite Frage, normaler Inhalt
    assert.equal(b.nachr.quiz.length, 0); assert.deepEqual(t1.inhalt, erwartet); assert.deepEqual(fb.inhalt.map(e => e[0]), erwartet.map(e => e.id));
    assert.ok(await bis(() => letzte(a).find(x => x.id === s.id)?.f === 1), 'zählt einmal');
    const o = q.offen.get(a.sessionId); a.send('quizAntwort', { id: o.id, index: o.richtigIndex });
    assert.ok(await bis(() => a.nachr.quizErgebnis.length === 1 && a.nachr.fund.some(f => f.id === t1.id)));
    const menge = l => l.reduce((x, e) => x + (e.mag !== undefined ? 1 : e.n), 0);
    assert.ok(menge(t1.inhalt) >= menge(erwartet) + 3, 'drei Zusatzfunde liegen dazu: ' + JSON.stringify(t1.inhalt)); assert.equal(t1.quiz, null);
    await warte(700); assert.equal(sr.aufgaben.liste.find(x => x.id === s.id).f, 1, 'nicht doppelt gezählt');
    // geht der Gefragte, bleibt der Behälter ungesucht und frei
    const [t2] = frische(sr, 'tonne'); await suche(sr, b, t2, 'quiz'); assert.equal(t2.quiz, b.sessionId);
    await b.leave(); assert.ok(await bis(() => t2.quiz === null && !q.offen.has(b.sessionId))); assert.equal(t2.inhalt, null);
  } finally { server.einstellungenAnwenden({ zombies: { level: { [L]: { quizChance: 0, quizBonus: 2, aufgaben: 3, aufgabenBelohnung: 100 } } } }); try { await b.leave(); } catch { /* schon weg */ } await a.leave(); }
});

test('Verwaltung: Lage nennt Fragenquelle und laufende Aufgaben; Behälterarten der Aufgaben gibt es', async () => {
  const a = await eintreten('Anna'), sr = serverRaum(a);
  try {
    await bis(() => letzte(a).length === 3);
    const r = await fetch(url + '/verwaltung/api'); assert.equal(r.status, 403, 'ohne Ingress gesperrt (unverändert)');
    const r2 = await fetch(url + '/verwaltung/api', { headers: { 'x-ingress-path': '/api/hassio_ingress/x' } }); assert.equal(r2.status, 403, 'gefälschter Ingress-Kopf von fremder Adresse');
    assert.ok(sr.aufgaben.haeuser.length > 50 && sr.aufgaben.fahrzeuge.some(f => f.bid) && sr.aufgaben.fahrzeuge.some(f => !f.bid), 'Häuser und Sonderfahrzeuge der Welt');
    for (const b of sr.behaelter.liste.values()) assert.ok(BEHAELTER_ARTEN[b.art]);
    assert.deepEqual(sr.aufgaben.ausgabe().map(x => Object.keys(x).filter(k => !['ort', 'bel'].includes(k)).sort().join()), Array(3).fill('f,id,ok,sym,text,z'));
  } finally { await a.leave(); }
});

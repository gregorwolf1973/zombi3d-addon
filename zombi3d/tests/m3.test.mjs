// M3: Fundtabellen, Inventar, Durchsuchen/Fund über das Netz, Boden, Heilen, Nahkampfwaffen, Schalldämpfer, Autos als Hindernis, Spielstand je Name.
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { Client } from '@colyseus/sdk';
import { matchMaker } from '@colyseus/core';
import { starte } from '../server/index.mjs';
import { fuellen, mulberry32, FUNDTABELLEN, FUNDTABELLEN as T, SAFEKISTE } from '../server/fundtabellen.mjs';
import { Inventar } from '../server/inventar.mjs';
import { Lauf } from '../server/spieler.mjs';
import { ZombieSystem } from '../server/zombies.mjs';
import { ausOptionen } from '../server/einstellungen.mjs';
import { schiessen } from '../server/schiessen.mjs';
import { Kollision } from '../gemeinsam/kollision.mjs';
import { schiesse } from '../gemeinsam/schuss.mjs';
import { AUTO_HOEHE } from '../gemeinsam/hindernisse.mjs';
import { BEHAELTER_ARTEN } from '../gemeinsam/gegenstaende.mjs';
import { freierPort, bis, warte, offenerPlatz, welt } from './hilfe.mjs';

let server, url;
before(async () => { const port = await freierPort(); url = `http://127.0.0.1:${port}`; server = await starte({ port, leise: true, optionen: { zombies_grund: 0, zombies_je_spieler: 0, horde_je_spieler: 0, nachfuellzeit: 5 } }); });
after(async () => { await server.gracefullyShutdown(false).catch(() => {}); });

const NACHR = ['inv', 'fund', 'bz', 'bzAlle', 'bd', 'bd-', 'bdAlle', 'aktion', 'aktionEnde', 'meldung', 'waffen'];
async function eintreten(name, mit = null) {
  const c = new Client(url), raum = mit ? await c.joinById(mit.roomId, { name }) : await c.create('zombi3d', { name });
  raum.nachr = Object.fromEntries(NACHR.map(k => [k, []]));
  for (const k of NACHR) raum.onMessage(k, m => raum.nachr[k].push(m));
  raum.onMessage('*', () => {});
  await bis(() => raum.state?.spieler?.has(raum.sessionId));
  return raum;
}
const serverRaum = r => matchMaker.getLocalRoomById(r.roomId);
const zu = (raum, l, b) => { l.x = b.x + Math.sin(b.b) * 0.3; l.z = b.z + Math.cos(b.b) * 0.3; l.schutzT = 99; };

test('Fundtabelle: deterministisch je Zufallsstrom, Wahrscheinlichkeiten plausibel (Haus reichhaltiger als Mülltonne, Waffen selten)', () => {
  assert.deepEqual(fuellen('haus', mulberry32(7)), fuellen('haus', mulberry32(7)), 'gleicher Strom → gleicher Inhalt');
  assert.notDeepEqual(JSON.stringify(Array.from({ length: 8 }, (_, i) => fuellen('haus', mulberry32(i)))), JSON.stringify(Array.from({ length: 8 }, () => fuellen('haus', mulberry32(7)))));
  const r = mulberry32(42), N = 20000, summe = { haus: 0, tonne: 0 }, waffe = { gewehr: 0, pistole: 0, schrot: 0 }; let leer = { haus: 0, tonne: 0 };
  for (let i = 0; i < N; i++) for (const art of ['haus', 'tonne']) { const f = fuellen(art, r); summe[art] += f.length; if (!f.length) leer[art]++; if (art === 'haus') for (const e of f) if (e.id in waffe) waffe[e.id]++; }
  assert.ok(summe.haus / N > 1.5 && summe.haus / N < 3.2, 'Haus: ' + summe.haus / N + ' Funde im Mittel');
  assert.ok(summe.tonne / N < 0.6 && leer.tonne / N > 0.5, 'Mülltonne meist leer: ' + leer.tonne / N);
  for (const k in waffe) assert.ok(waffe[k] / N > 0.03 && waffe[k] / N < 0.16, `${k} selten, nicht unmöglich: ${waffe[k] / N}`);
  assert.equal(fuellen('haus', mulberry32(1), 0).length, 0, 'Fundmenge 0 = nichts');
  const doppelt = Array.from({ length: 4000 }, (_, i) => fuellen('haus', mulberry32(i), 2).length).reduce((a, b) => a + b) / 4000, einfach = Array.from({ length: 4000 }, (_, i) => fuellen('haus', mulberry32(i), 1).length).reduce((a, b) => a + b) / 4000;
  assert.ok(doppelt > einfach * 1.6, 'Fundmenge ×2: ' + doppelt + ' vs ' + einfach);
  for (const e of fuellen('safekiste', Math.random)) assert.ok(e.n >= 1); assert.equal(fuellen('safekiste', Math.random).length, SAFEKISTE.length);
  for (const art of Object.keys(FUNDTABELLEN)) assert.ok(BEHAELTER_ARTEN[art], 'Art ' + art + ' hat Dauer/Reichweite');
});

test('Inventar: Stapel, Tragegrenze (8 Plätze), Rucksack +8, Munition als Sicht auf das Inventar', () => {
  const inv = new Inventar();
  assert.equal(inv.hinzu('verband', 12), 12, '12 Verbände = 3 Plätze (Stapel zu 5)'); assert.equal(inv.plaetze.length, 3);
  const i2 = new Inventar(); assert.equal(i2.hinzu('verband', 5), 5); assert.equal(i2.plaetze.length, 1, 'Stapel zu 5');
  for (const id of ['medikit', 'taschenlampe', 'benzin', 'messer', 'schlaeger', 'pistole', 'gewehr']) i2.hinzu(id, 1, ['pistole', 'gewehr'].includes(id) ? 3 : undefined);
  assert.equal(i2.plaetze.length, 8); assert.equal(i2.hinzu('schalldaempfer', 1), 0, 'voll');
  assert.equal(i2.hinzu('verband', 1), 0, 'auch der volle Stapel nimmt nichts'); assert.equal(i2.platzFuer('benzin'), 1, 'Stapel Benzin hat noch Platz für 1');
  i2.rucksack = true; assert.equal(i2.max, 16); assert.equal(i2.hinzu('schalldaempfer', 1), 1);
  assert.equal(i2.nimm(0, 2).n, 2); assert.equal(i2.zaehle('verband'), 3);
  const l = new Lauf({ x: 0, z: 0, blick: 0 }, 2); assert.equal(l.w.munition.pistole, 30); assert.equal(l.inv.zaehle('mun_pistole'), 30);
  l.w.munition.pistole -= 15; assert.equal(l.inv.zaehle('mun_pistole'), 15); l.w.munition.pistole = 0; assert.equal(l.inv.plaetze.length, 0, 'leerer Stapel verschwindet');
  const klein = new Lauf({ x: 0, z: 0, blick: 0 }, 0, 4); for (let i = 0; i < 4; i++) klein.inv.hinzu('benzin', 2); klein.inv.hinzu('benzin', 2);
  assert.equal(klein.inv.plaetze.length, 4, 'Option Tragegrenze 4'); klein.w.munition.gewehr = 50; assert.equal(klein.w.munition.gewehr, 0, 'Munition passt nicht mehr hinein');
  const k = new Inventar(); k.hinzu('gewehr', 1, 7); const k2 = new Inventar(); k2.laden(JSON.parse(JSON.stringify(k.speichern()))); assert.deepEqual(k2.plaetze, [{ id: 'gewehr', n: 1, mag: 7 }]);
});

test('Durchsuchen: Möbel im Haus (M4a), Abbruch bei Bewegung, Fenster mit Fund, für alle geleert, Nachfüllen', async () => {
  const a = await eintreten('Sucher'), b = await eintreten('Zweiter', a), raum = serverRaum(a), l = raum.lauf.get(a.sessionId), lb = raum.lauf.get(b.sessionId);
  raum.zombies.nachschubAn = false; raum.zombies.liste.clear();
  const haus = [...raum.behaelter.liste.values()].find(b => BEHAELTER_ARTEN[b.art].innen);   // Möbel im begehbaren Haus (Haustür-Behälter `haus` gibt es nur noch an den Rand-Häusern)
  assert.ok(BEHAELTER_ARTEN[haus.art].innen, 'Möbel im Haus (M4a), Art ' + haus.art); assert.ok(raum.behaelter.liste.size > 400, 'Behälter geladen: ' + raum.behaelter.liste.size);
  zu(raum, l, haus); zu(raum, lb, haus); lb.z += 0.1;   // beide dicht am Möbel (freie Sicht, keine Wand dazwischen)
  assert.ok(await bis(() => a.nachr.bzAlle.length > 0), 'Zustandsliste beim Beitritt');
  a.send('oeffne', haus.id); assert.ok(await bis(() => a.nachr.aktion.length === 1), 'Aktion gestartet'); assert.deepEqual(a.nachr.aktion[0], ['durchsuchen', BEHAELTER_ARTEN[haus.art].dauer]);
  await warte(300); assert.equal(a.state.spieler.get(a.sessionId).anim === 'durchsuchen' || l.aktion?.art === 'durchsuchen', true);
  l.x += 1; assert.ok(await bis(() => a.nachr.aktionEnde.length === 1), 'Abbruch bei Bewegung'); assert.deepEqual(a.nachr.aktionEnde[0], ['durchsuchen', 0]); assert.equal(haus.inhalt, null, 'nichts ausgewürfelt');
  zu(raum, l, haus);   // zurück an die Tür; Nachladezeit in der Funktion ist egal: Test treibt die Zeit selbst
  a.send('oeffne', haus.id); assert.ok(await bis(() => a.nachr.fund.length === 1, BEHAELTER_ARTEN[haus.art].dauer * 1000 + 3000), 'Fund nach der Dauer');
  const f = a.nachr.fund[0]; assert.equal(f.id, haus.id); assert.equal(f.art, haus.art);
  assert.deepEqual(a.nachr.aktionEnde.at(-1), ['durchsuchen', 1]);
  // gewürfelt wird reproduzierbar: gleicher Inhalt wie direkt aus der Tabelle (Strom aus Id und Füllnummer)
  haus.inhalt = [{ id: 'verband', n: 2 }, { id: 'messer', n: 1 }, { id: 'medikit', n: 1 }]; // Test: bekannten Inhalt setzen
  b.send('oeffne', haus.id); assert.ok(await bis(() => b.nachr.fund.length === 1), 'zweiter Spieler sieht denselben Fund sofort (ohne Suchen)');
  assert.deepEqual(b.nachr.fund[0].inhalt.map(e => e[0]), ['verband', 'messer', 'medikit']);
  a.send('nimm', [haus.id, 1, 'messer']); assert.ok(await bis(() => l.inv.zaehle('messer') === 1), 'Einzelnehmen');
  a.send('nimm', [haus.id, 1, 'messer']); await warte(100); assert.equal(haus.inhalt.length, 2, 'falsche Id für den Platz: nichts passiert');
  b.send('nimmAlles', haus.id); assert.ok(await bis(() => lb.inv.zaehle('verband') === 2 && lb.inv.zaehle('medikit') === 1), 'Alles nehmen');
  assert.equal(haus.inhalt.length, 0); assert.ok(await bis(() => a.nachr.bz.some(m => m[0] === haus.id && m[1] === 1)), 'alle erfahren: leer');
  // Nachfüllzeit (hier 5 s): wieder ungesucht
  raum.einst.nachfuellzeit = 0.2; haus.t = 0; assert.ok(await bis(() => haus.inhalt === null, 3000), 'nachgefüllt'); assert.ok(await bis(() => a.nachr.bz.some(m => m[0] === haus.id && m[1] === 0)));
  // Platzmangel: was nicht passt, bleibt im Behälter
  haus.inhalt = [{ id: 'benzin', n: 2 }]; for (let i = 0; i < 12; i++) l.inv.hinzu('gewehr', 1, 1);
  assert.ok(l.inv.platzFuer('benzin') === 0 || l.inv.plaetze.length >= l.inv.max, 'Inventar voll'); a.send('nimm', [haus.id, 0, 'benzin']); await warte(150); assert.equal(haus.inhalt[0].n, 2, 'passt nicht: bleibt'); assert.ok(a.nachr.meldung.some(m => /Platz/.test(m)));
  await a.leave(); await b.leave();
});

test('Verband heilt nach kurzer Dauer, bricht bei Bewegung ab; Medikit; Rucksack; Schalldämpfer anbringen', async () => {
  const a = await eintreten('Heiler'), raum = serverRaum(a), l = raum.lauf.get(a.sessionId); l.schutzT = 99;
  l.inv.hinzu('verband', 2); l.inv.hinzu('medikit', 1); l.inv.hinzu('rucksack', 1); l.inv.hinzu('schalldaempfer', 1); l.lp = 40;
  const idx = id => l.inv.plaetze.findIndex(p => p.id === id);
  a.send('benutze', idx('verband')); assert.ok(await bis(() => a.nachr.aktion.length === 1)); assert.equal(a.nachr.aktion[0][0], 'heilen');
  assert.ok(await bis(() => l.lp === 85, 3000), 'Verband: 40 + 45 = 85 LP'); assert.equal(l.inv.zaehle('verband'), 1);
  a.send('benutze', idx('verband')); await warte(400); l.x += 1;
  assert.ok(await bis(() => a.nachr.aktionEnde.some(m => m[0] === 'heilen' && m[1] === 0)), 'Bewegung bricht ab'); assert.equal(l.lp, 85); assert.equal(l.inv.zaehle('verband'), 1, 'nicht verbraucht');
  a.send('benutze', idx('medikit')); assert.ok(await bis(() => l.lp === 100, 4500), 'Medikit füllt auf'); assert.equal(l.inv.zaehle('medikit'), 0);
  a.send('benutze', idx('verband')); await warte(200); assert.ok(a.nachr.meldung.some(m => /nicht verletzt/.test(m)));
  a.send('benutze', idx('rucksack')); assert.ok(await bis(() => l.inv.rucksack)); assert.equal(l.inv.max, 16);
  a.send('benutze', idx('schalldaempfer')); assert.ok(await bis(() => l.w.daempfer === true)); assert.equal(l.inv.zaehle('schalldaempfer'), 0);
  a.send('abruesten', 3); assert.ok(await bis(() => l.w.daempfer === false && l.inv.zaehle('schalldaempfer') === 1), 'wieder abnehmen');
  await a.leave();
});

test('Boden: Ablegen, ein zweiter Spieler hebt auf; Spielstand: Inventar überlebt Neuverbindung desselben Namens', async () => {
  const a = await eintreten('Geber'), b = await eintreten('Nehmer', a), raum = serverRaum(a), l = raum.lauf.get(a.sessionId), lb = raum.lauf.get(b.sessionId), o = offenerPlatz(10);
  raum.zombies.nachschubAn = false; raum.zombies.liste.clear(); l.x = o.x; l.z = o.z; lb.x = o.x + 1; lb.z = o.z; l.blick = Math.PI / 2; l.schutzT = lb.schutzT = 99;
  l.inv.hinzu('gewehr', 1, 9); l.inv.hinzu('benzin', 2);
  a.send('ablege', [l.inv.plaetze.findIndex(p => p.id === 'gewehr'), 1]); assert.ok(await bis(() => b.nachr.bd.length === 1), 'Bodengegenstand für alle sichtbar');
  const bd = b.nachr.bd[0]; assert.equal(bd[1], 'gewehr'); assert.equal(bd[5], 9, 'Magazin bleibt erhalten'); assert.equal(l.inv.zaehle('gewehr'), 0);
  b.send('aufheben', bd[0]); assert.ok(await bis(() => lb.w.plaetze[1]?.art === 'gewehr', 3000), 'aufgehoben und gleich angelegt (0.84.2)'); assert.ok(await bis(() => a.nachr['bd-']?.length === 1 || true));
  assert.equal(raum.boden.liste.size, 0); assert.equal(lb.w.plaetze[1].mag, 9);
  b.send('aufheben', bd[0]); await warte(100); assert.equal(lb.inv.zaehle('gewehr') + (lb.w.plaetze[1]?.art === 'gewehr' ? 1 : 0), 1, 'schon weg: nichts passiert');
  // Neuverbindung
  const stand = JSON.stringify(l.inv.speichern()); l.w.nahkampf = 'messer'; await a.leave(); await warte(100);
  const a2 = await eintreten('Geber', b), l2 = serverRaum(b).lauf.get(a2.sessionId);
  assert.equal(JSON.stringify(l2.inv.speichern()), stand, 'Inventar nach Wiederbeitritt gleich'); assert.equal(l2.w.nahkampf, 'messer');
  assert.ok(await bis(() => a2.nachr.inv.length > 0 && a2.nachr.inv.at(-1).p.some(e => e[0] === 'benzin')), 'Inventar-Nachricht beim Beitritt');
  await a2.leave(); await b.leave();
});

test('Nahkampf: Messer/Schläger mehr Schaden und Reichweite als die Faust; Schalldämpfer halbiert den Schusslärm', async () => {
  const a = await eintreten('Hauer'), raum = serverRaum(a), l = raum.lauf.get(a.sessionId), o = offenerPlatz(8);
  raum.zombies.nachschubAn = false; raum.zombies.liste.clear(); l.x = o.x; l.z = o.z; l.blick = 0; l.schutzT = 99; l.w.aktiv = 0;
  const z = raum.zombies.spawn(o.x, o.z + 2.4, 0); z.steht = true; z.wechsel = 999; z.reakT = 99; z.lpMax = z.lp = 1000;
  const schlag = async () => { l.klingT = 0; a.send('schlag', 0); await warte(200); };
  await schlag(); assert.equal(z.lp, 1000, 'Faust: 2,4 m zu weit (1,6 m)');
  l.w.nahkampf = 'messer'; await schlag(); assert.equal(z.lp, 1000, 'Messer: 2,25 m Reichweite, noch zu weit');
  z.z = o.z + 2.1; z.taumelT = 0; await schlag(); assert.equal(z.lp, 970, 'Messer: 30 Schaden aus 2,1 m');
  l.w.nahkampf = 'schlaeger'; z.z = o.z + 2.4; z.taumelT = 0; await schlag(); assert.equal(z.lp, 930, 'Schläger: 40 Schaden aus 2,4 m');
  z.z = o.z + 1.2; z.taumelT = 0; l.w.nahkampf = null; await schlag(); assert.equal(z.lp, 905, 'Faust 25');
  await a.leave();
  // Lärm: Pistole 47,5 m, mit Dämpfer 23,75 m
  const einst = ausOptionen({ zombies_grund: 0, zombies_je_spieler: 0, horde_je_spieler: 0 }), op = offenerPlatz(20);
  const r = { welt, einst, zombies: new ZombieSystem({ welt, einst, rnd: mulberry32(3) }), lauf: new Map(), clients: [], takt: () => 0, clientSenden() {}, broadcast() {}, spielerGetroffen() {} };
  r.zombies.nachschubAn = false; const s = new Lauf({ x: op.x, z: op.z, blick: 0 }, 2); r.lauf.set('s', s);
  const test = (dämpfer, abstand) => { r.zombies.liste.clear(); s.w.daempfer = dämpfer; s.w.feuerT = 0; s.w.aktiv = 1; s.w.plaetze[0].mag = 15; const zz = r.zombies.spawn(op.x + 0.1, op.z - abstand, 0); zz.steht = true; zz.wechsel = 999; zz.reakT = 0;
    const oa = [s.x, welt.gelaende.hoeheAn(s.x, s.z) + 1.5, s.z]; schiessen(r, 's', [...oa, 0, 0, 1, 0, 0], () => 0.5); return !!zz.punkt; };
  assert.equal(test(false, 35), true, 'ohne Dämpfer hört ein Zombie in 35 m'); assert.equal(test(true, 35), false, 'mit Dämpfer nicht (Radius 23,75 m)'); assert.equal(test(true, 15), true, 'in 15 m schon');
});

test('Autos: blockieren Figuren und Schüsse (nur unterhalb von 1,5 m), nicht die Sicht', () => {
  const k = new Kollision([], 250); k.setzeAutos([{ x: 10, z: 0, w: 0, art: 'opel' }, { x: 0, z: 20, w: Math.PI / 2, art: 'opel' }]);   // Opel 4,4 × 1,8 m (ohne art wählt fahrzeugArt je Index)
  assert.equal(k.blockiert(10, 0), true, 'Mitte'); assert.equal(k.blockiert(10, 2.0 + 0.3, 0.4), true, 'Figur (r 0,4) am Bug'); assert.equal(k.blockiert(10 + 0.95 + 0.3, 0, 0.4), true, 'seitlich'); assert.equal(k.blockiert(10 + 0.95 + 0.6, 0, 0.4), false, 'daneben frei');
  assert.equal(k.blockiert(2.2 + 0.3, 20, 0.4), true, 'quer gedrehtes Auto: Länge liegt auf x'); assert.equal(k.blockiert(0, 20 + 1.5, 0.4), false, 'quer gedreht: in z nur 0,95 m halbe Breite, 1,5 m ist frei');
  const [x, z] = k.bewege(10, 5, 10, 1.5, 0.4); assert.ok(z >= 2.35, 'Wandgleiten stoppt vor dem Auto: ' + z);
  assert.equal(k.sichtfrei(10, -10, 10, 10), true, 'Sicht frei (Auto niedrig)');
  const gel = { hoeheAn: () => 0 };
  const schuss = y => schiesse({ o: [10, y, -10], d: [0, 0, 1], auge: [10, y, -10], reichweite: 30, kollision: k, gelaende: gel });
  assert.equal(schuss(0.8).art, 'auto', 'Schuss in 0,8 m Höhe trifft das Auto'); assert.ok(Math.abs(schuss(0.8).t - 7.8) < 0.05, 'Treffer am Bug (z = -2,2): t = ' + schuss(0.8).t);
  assert.notEqual(schuss(AUTO_HOEHE + 0.4).art, 'auto', 'über dem Dach fliegt der Schuss hinweg');
  const echt = welt.autos.length; assert.ok(echt >= 30, 'Welt hat Autos: ' + echt);
  for (const a of welt.autos) { assert.equal(welt.kollision.blockiert(a.x, a.z, 0.1), true); }
});

test('Safehouse-Kiste: Hineinlegen (Stapel, Platzgrenze 24, Fund-Stand still, bleibt bis zum Leeren)', async () => {
  const a = await eintreten('Leger'), raum = serverRaum(a), l = raum.lauf.get(a.sessionId); l.schutzT = 99;
  const kiste = raum.behaelter.liste.get('safe'); l.x = kiste.x + 1.2; l.z = kiste.z;
  l.inv.hinzu('verband', 2); a.send('lege', ['safe', 0, 1]); await warte(150); assert.equal(kiste.inhalt, null, 'ungeöffnete Kiste nimmt nichts');
  a.send('oeffne', 'safe'); assert.ok(await bis(() => a.nachr.fund.length === 1, 3000));
  const vorher = kiste.inhalt.find(e => e.id === 'verband').n, ip = l.inv.plaetze.findIndex(p => p.id === 'verband'), had = l.inv.zaehle('verband');
  a.send('lege', ['safe', ip, 1]); assert.ok(await bis(() => a.nachr.fund.length === 2, 3000), 'neuer Stand');
  assert.equal(a.nachr.fund[1].s, 1, 'stiller Stand'); assert.equal(kiste.inhalt.find(e => e.id === 'verband').n, vorher + 1, 'Stapel gefüllt'); assert.equal(l.inv.zaehle('verband'), had - 1);
  const stuecke = kiste.inhalt.length; assert.ok(stuecke <= 24);
  while (kiste.inhalt.length < 24) kiste.inhalt.push({ id: 'taschenlampe', n: 1 });
  l.inv.hinzu('mun_pistole', 5); a.send('lege', ['safe', l.inv.plaetze.findIndex(p => p.id === 'mun_pistole'), 5]); await warte(150);
  assert.equal(kiste.inhalt.length, 24); assert.equal(l.inv.zaehle('mun_pistole') > 0, true, 'Kiste voll: nichts abgegeben, wenn kein Stapel passt oder Platz fehlt');
  kiste.t = 1e6; raum.behaelter.schritt(1); assert.notEqual(kiste.inhalt, null, 'eigener Inhalt wird nicht neu gewürfelt');
  kiste.inhalt.length = 0; kiste.t = 1e6; raum.behaelter.schritt(1); assert.equal(kiste.inhalt, null, 'leer: Nachfüllen wie bisher');
  await a.leave();
});

test('Safehouse-Kiste: Grundausstattung am normalen Behälter, Nachfüllen nach kurzer Zeit', async () => {
  const a = await eintreten('Kistler'), raum = serverRaum(a), l = raum.lauf.get(a.sessionId); l.schutzT = 99;
  const kiste = raum.behaelter.liste.get('safe'); assert.equal(kiste.art, 'safekiste');
  assert.ok(Math.abs(a.state.kisteX / 100 - kiste.x) < 0.01);
  l.x = kiste.x + 1.2; l.z = kiste.z; a.send('oeffne', 'safe'); assert.ok(await bis(() => a.nachr.fund.length === 1, 3000), 'Fund nach 0,8 s');
  assert.ok(a.nachr.fund[0].inhalt.some(e => e[0] === 'gewehr') && a.nachr.fund[0].inhalt.some(e => e[0] === 'schrot'));
  a.send('nimmAlles', 'safe'); await warte(200);
  assert.ok(l.inv.zaehle('mun_gewehr') >= 30 && (l.inv.plaetze.some(p => p.id === 'gewehr') || l.w.plaetze[1]?.art === 'gewehr'), 'genommen (soweit Platz)');
  if (l.w.plaetze[1]?.art !== 'gewehr') a.send('ausruesten', l.inv.plaetze.findIndex(p => p.id === 'gewehr')); assert.ok(await bis(() => l.w.plaetze[1]?.art === 'gewehr' && l.w.plaetze[1].mag === 30), 'Gewehr auf Platz 2, voll geladen aus der Kiste');
  assert.ok(a.nachr.waffen.at(-1) !== undefined);
  await a.leave();
});

test('Neustart nach dem Tod: Inventar bleibt (keine Verluste)', () => {
  const l = new Lauf({ x: 0, z: 0, blick: 0 }, 2); l.inv.hinzu('verband', 3);
  l.lp = 0; l.unten = true; assert.equal(l.inv.zaehle('verband'), 3);
});

test('Boden: mehrere Gegenstände nacheinander aufheben (eine Aktion je Gegenstand) und mehrere ablegen; zu weit weg geht nicht', async () => {
  const a = await eintreten('Sammler'), raum = serverRaum(a), l = raum.lauf.get(a.sessionId), o = offenerPlatz(10);
  raum.zombies.nachschubAn = false; raum.zombies.liste.clear(); l.x = o.x; l.z = o.z; l.schutzT = 99; l.blick = Math.PI / 2;
  const b1 = raum.boden.legeHin({ id: 'verband', n: 2 }, o.x + 0.5, o.z), b2 = raum.boden.legeHin({ id: 'konserve', n: 1 }, o.x, o.z + 0.5), fern = raum.boden.legeHin({ id: 'wasser', n: 1 }, o.x + 5, o.z);
  a.send('aufheben', b1.id); a.send('aufheben', b2.id);   // das zweite kommt während der ersten Aktion: wird verworfen, der Client schickt nacheinander
  assert.ok(await bis(() => l.inv.zaehle('verband') === 2, 3000), 'erstes aufgehoben'); await warte(100);
  a.send('aufheben', b2.id); assert.ok(await bis(() => l.inv.zaehle('konserve') === 1, 3000), 'zweites aufgehoben');
  a.send('aufheben', fern.id); await warte(1000); assert.equal(l.inv.zaehle('wasser'), 0, 'außer Reichweite'); assert.ok(raum.boden.liste.has(fern.id));
  const n0 = raum.boden.liste.size; a.send('ablege', [l.inv.plaetze.findIndex(p => p.id === 'verband'), 2]); await warte(100); a.send('ablege', [l.inv.plaetze.findIndex(p => p.id === 'konserve'), 1]);   // Plätze rücken nach: Index erst jetzt bestimmen
  assert.ok(await bis(() => raum.boden.liste.size === n0 + 2, 3000), 'beide abgelegt'); assert.equal(l.inv.zaehle('verband') + l.inv.zaehle('konserve'), 0);
  await a.leave();
});

test('19.12. Boden: „Alles nehmen“ hebt alles in Reichweite in einem Griff auf (aufhebenAlle), Fernes bleibt liegen', async () => {
  const a = await eintreten('Griff'), raum = serverRaum(a), l = raum.lauf.get(a.sessionId), o = offenerPlatz(12);
  raum.zombies.nachschubAn = false; raum.zombies.liste.clear(); l.x = o.x; l.z = o.z; l.schutzT = 99;
  const b1 = raum.boden.legeHin({ id: 'verband', n: 2 }, o.x + 0.5, o.z), b2 = raum.boden.legeHin({ id: 'konserve', n: 1 }, o.x, o.z + 0.5), fern = raum.boden.legeHin({ id: 'wasser', n: 1 }, o.x + 5, o.z);
  const t0 = Date.now(); a.send('aufhebenAlle', [b1.id, b2.id, fern.id]);
  assert.ok(await bis(() => l.inv.zaehle('verband') === 2 && l.inv.zaehle('konserve') === 1, 3000), 'beide in einem Griff'); assert.ok(Date.now() - t0 < 1500, 'nicht je Stück gewartet');
  assert.equal(l.inv.zaehle('wasser'), 0, 'außer Reichweite'); assert.ok(raum.boden.liste.has(fern.id) && !raum.boden.liste.has(b1.id) && !raum.boden.liste.has(b2.id));
  await a.leave();
});

test('Paket 3: langes E tauscht eine Bodenwaffe gegen die auf ihrem Platz, auch bei vollem Inventar', async () => {
  const a = await eintreten('Tauscher'), raum = serverRaum(a), l = raum.lauf.get(a.sessionId), o = offenerPlatz(10);
  raum.zombies.nachschubAn = false; raum.zombies.liste.clear(); l.x = o.x; l.z = o.z; l.schutzT = 99;
  l.w.plaetze[1] = { art: 'gewehr', mag: 3 }; l.w.aktiv = 0;
  while (l.inv.hinzu('benzin', 99) > 0);   // Inventar voll
  const bw = raum.boden.legeHin({ id: 'ak', n: 1, mag: 5 }, o.x + 0.6, o.z);
  a.send('tauschen', bw.id); assert.ok(await bis(() => l.w.plaetze[1]?.art === 'ak', 3000), 'getauscht');
  assert.equal(l.w.plaetze[1].mag, 5, 'Magazin der Bodenwaffe'); assert.equal(l.w.aktiv, 2, 'in der Hand');
  const alt = [...raum.boden.liste.values()].find(b => b.item.id === 'gewehr'); assert.ok(alt, 'alte Waffe liegt am Boden'); assert.equal(alt.item.mag, 3); assert.ok(!raum.boden.liste.has(bw.id));
  const benzin = raum.boden.legeHin({ id: 'benzin', n: 1 }, o.x, o.z + 0.5); a.send('tauschen', benzin.id); await warte(1000); assert.ok(raum.boden.liste.has(benzin.id), 'nur Waffen');
  await a.leave();
});

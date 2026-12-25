// 0.94.0 Aufträge im Krieg: Koordinatengitter („Pkt 4712“) und vier Auftragsarten (Zerstören, Halten mit Nachschub-LKW, Abholpunkt, Gefangene) mit Start, Erfolg, Scheitern
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { Client } from '@colyseus/sdk';
import { matchMaker } from '@colyseus/core';
import { starte } from '../server/index.mjs';
import { befehl, begrenzungZuruecksetzen } from '../server/superuser.mjs';
import { grundwerte, laufzeit } from '../server/einstellungen.mjs';
import { pktVon, pktText, mitteVon, gitterZahl } from '../gemeinsam/gitter.mjs';
import { rahmen } from '../gemeinsam/karte.mjs';
import { freierPort, bis } from './hilfe.mjs';
import { HALTEN_LEER_S } from '../server/auftraege.mjs';

test('Gitter: Spalte von West nach Ost, Zeile von Nord nach Süd, zweistellig, ab Kartenrand', () => {
  const R = rahmen({ groesse: 1500, xw: -960, zn: -840 });
  assert.deepEqual(pktVon(-960, -840, R), { sp: 0, ze: 0, text: '0000' });
  assert.equal(pktVon(-960 + 4750, -840 + 1250, R).text, '4712', 'Spalte 47 / Zeile 12 (auf großen Karten)');
  assert.equal(pktVon(-960 + 99.9, -840 + 100, R).text, '0001');
  assert.equal(pktText(-960 + 705, -840 + 1105, R), 'Pkt 0711');
  assert.deepEqual(mitteVon('4712', R), { x: -960 + 4750, z: -840 + 1250 });
  assert.deepEqual(mitteVon('Pkt 0305', R), { x: -960 + 350, z: -840 + 550 });
  assert.equal(mitteVon('x', R), null);
  const m = mitteVon(pktVon(-123.4, 56.7, R), R); assert.equal(pktVon(m.x, m.z, R).text, pktVon(-123.4, 56.7, R).text, 'Rückrechnung landet im selben Feld');
  assert.equal(pktVon(1e5, 1e5, R).text, '9999', 'außerhalb: auf den Rand begrenzt'); assert.equal(gitterZahl(R), 15);
});

test('Einstellung: Aufträge im Krieg an, 1 gleichzeitig, Pause 45 s, Haltezeit 4 min', () => {
  const w = grundwerte(); w.spielart.art = 'gefecht'; const T = laufzeit(w).truppen;
  assert.deepEqual([T.auftraege, T.auftragAnzahl, T.auftragPause, T.auftragHalten], [true, 1, 45, 4]);
  assert.equal(laufzeit(w).aufgabenAnzahl, 0, 'Zombie-Aufgaben bleiben im Krieg aus');
});

test('Aufträge: Zerstören, Halten (Nachschub), Abholpunkt, Gefangene – Start, Erfolg, Scheitern; Testmenü', async () => {
  begrenzungZuruecksetzen();
  const port = await freierPort(), s = await starte({ port, leise: true, optionen: { spielart: 'gefecht', zombies_grund: 0, menschen: 0, afk_sekunden: 0, vertretung: 0 } });
  try {
    const c = new Client(`http://127.0.0.1:${port}`), a = await c.create('zombi3d', { name: 'Anna' }); const meldung = [], liste = []; a.onMessage('meldung', m => meldung.push(m)); a.onMessage('aufgaben', m => liste.push(m)); a.onMessage('*', () => {});
    await bis(() => a.state?.spieler?.has(a.sessionId));
    const raum = matchMaker.getLocalRoomById(a.roomId), l = raum.lauf.get(a.sessionId), A = raum.aufgaben; raum.takten = () => {}; raum.flak.schritt = () => {};
    Object.assign(raum.einst.truppen, { auftraege: true, auftragAnzahl: 2, auftragPause: 10, auftragHalten: 1, grund: 0, jeSpieler: 0, hoechstens: 0, einschlag: 0, kolonne: 0, aufklaerung: 0, grossangriff: 0, haeuser: 0 });
    raum.gegner.t = 1e9; const o = raum.welt.start[0]; Object.assign(l, { x: o.x, z: o.z, ebene: 0 });   // Startplatz: von hier gibt es Hinterland und Feindgebiet (in der Kartenecke nicht) l.suUnsterblich = true;
    const R = rahmen(raum.welt.meta), takt = (sek, f) => { for (let i = 0; i < sek * 10; i++) { raum.schritt(0.1); l.lp = 100; l.unten = false; f?.(); } };
    const neu = art => { A.liste = []; A.pausen = []; const q = A.ziehen(art); assert.ok(q, art + ' gestartet'); return q; };
    assert.equal(A.soll(), 2); A.liste = []; A.pausen = [];
    const hat = async (re, ab = 0) => { await bis(() => meldung.slice(ab).some(m => re.test(m)), 2000); return meldung.slice(ab).some(m => re.test(m)); };
    const pktIm = t => /Pkt (\d{4})/.exec(t)?.[1];
    const stelle = ort => { Object.assign(l, { x: ort.x, z: ort.z, ebene: 0 }); l.queue.length = 0; };

    // a) Zerstören
    let q = neu('zerstoeren'); assert.match(q.text, /^Zerstört (den|die|das) .+ an Pkt \d{4}$/); assert.equal(pktIm(q.text), pktVon(q.ort.x, q.ort.z, R).text);
    assert.ok(await hat(/📻 Funk: Neuer Auftrag: Zerstört/), 'Funk beim Start');
    A.t = 1; takt(1); await bis(() => liste.at(-1)?.some(e => e.id === q.id)); const ausg = liste.at(-1).find(e => e.id === q.id); assert.ok(ausg?.ort, 'Marke (ort) in der Nachricht');
    const ziel = q.d.fz; assert.ok(!ziel.platt); ziel.platt = true; takt(2);
    assert.ok(q.ok, 'zerstört → erledigt'); assert.ok(await hat(/Auftrag erfüllt: Zerstört/), 'Funk bei Erfolg'); assert.equal(A.pausen.length, 1, 'danach Pause');

    // c) Abholpunkt
    q = neu('abholen'); const d0 = Math.hypot(q.ort.x - l.x, q.ort.z - l.z); assert.ok(d0 >= 240 && d0 <= 510, 'Abholpunkt 250–500 m entfernt: ' + Math.round(d0));
    assert.match(q.text, /^Erreicht den Abholpunkt Pkt \d{4}$/); takt(2); assert.ok(!q.ok, 'noch nicht dort');
    stelle(q.ort); takt(2); assert.ok(!q.ok, 'angekommen: erst der Transport-Lkw holt ab (13.12., tests/abholung.test.mjs)');
    { const M = raum[q.d.ruf?.mit ?? 'lkw']; M.abgeholt = (M.abgeholt ?? 0) + 1; } takt(2); assert.ok(q.ok, 'abgeholt → erledigt');

    // b) Halten: Scheitern, wenn niemand im Bereich bleibt
    q = neu('halten'); assert.equal(q.ziel, 60, 'Haltezeit 1 min'); assert.match(q.text, /^Haltet Pkt \d{4} – Nachschub kommt$/);
    stelle({ x: q.ort.x + 200, z: q.ort.z }); const n0 = meldung.length; takt(HALTEN_LEER_S + 4);
    assert.ok(!A.liste.includes(q), 'niemand im Bereich → gescheitert'); assert.ok(await hat(/Auftrag gescheitert: Haltet/, n0), 'Funk beim Scheitern');
    // b) Halten: Erfolg, Feinde greifen an, dann der Nachschub
    q = neu('halten'); q.d.soll = 30; stelle(q.ort); let feinde = 0;
    takt(36, () => { feinde = Math.max(feinde, raum.gegner.soldaten('n').length); });
    assert.ok(feinde > 0, 'Gegner greifen den Punkt an'); assert.ok(q.d.phase === 'lkw' || q.ok, 'Haltezeit erreicht');
    takt(160, () => { if (q.ok) return; });
    assert.ok(q.ok, 'Nachschub abgeladen → erledigt'); assert.ok(q.d.lkw, 'der Nachschub-LKW ist gefahren'); assert.ok([...raum.boden.liste.values()].some(b => b.item.id === 'mun_rakete'), 'Belohnung liegt am Boden'); assert.ok(q.d.abgeladen.length >= 4);
    assert.ok(await hat(/Nachschub ist da/));

    // d) Gefangene: befreien (E 3 s) und Scheitern
    for (const z of raum.zombies.liste.values()) if (z.soldat) raum.zombies.liste.delete(z.id);
    q = neu('gefangene'); const g = q.d.gef; assert.ok(g.length >= 2 && g.length <= 4 && g.every(z => z.gefangen && z.puppe && z.seite === 'bw'), '2–4 Gefangene');
    assert.ok(q.d.wachenZahl >= 5 && q.d.wachenZahl <= 9, '5–7 Wachen (0.99.45; +2 Gefangenenwache seit 0.99.0)'); assert.ok(raum.gegner.soldaten('n').length >= 3);
    assert.equal(raum.gegner.soldaten('bw').length, 0, 'Gefangene zählen nicht als Kämpfer');
    A.t = 1; takt(1); await bis(() => liste.at(-1)?.find(e => e.id === q.id)?.gef); assert.equal(liste.at(-1).find(e => e.id === q.id).gef.length, g.length, 'Gefangene stehen in der Nachricht');
    stelle({ x: g[0].x + 1, z: g[0].z }); raum.gegner.soldaten('n').forEach(z => { z.tot = true; });
    assert.equal(A.befreienStart(a.sessionId, 'x'), false); assert.ok(A.befreienStart(a.sessionId, g[0].id), 'E startet die Aktion'); takt(1); assert.equal(q.d.frei, 0, 'dauert 3 s'); takt(2.5);
    assert.equal(q.d.frei, 1); assert.ok(!g[0].gefangen && !g[0].puppe && g[0].trupp?.begleit === a.sessionId, 'befreit: Soldat der Bundeswehr, folgt dem Befreier');
    for (const z of g.slice(1)) { stelle({ x: z.x + 1, z: z.z }); assert.ok(A.befreienStart(a.sessionId, z.id)); takt(3.5); }
    // 22.12.: befreit reicht nicht – erst wenn mindestens die Hälfte der Befreiten wieder hinter der Linie bzw. am Safehouse ist
    takt(2); assert.equal(q.d.frei, g.length, 'alle befreit'); assert.ok(!q.ok && q.d.heim, 'alle befreit: noch nicht erledigt, Rückweg');
    assert.match(q.text, /^Bringt die befreiten Kameraden zurück/);
    g.forEach((z, i) => { z.x = raum.kiste.x + i; z.z = raum.kiste.z; }); takt(1); assert.ok(q.ok, 'zurückgebracht → erledigt');
    for (const z of raum.zombies.liste.values()) if (z.soldat) raum.zombies.liste.delete(z.id);
    q = neu('gefangene'); for (const z of q.d.gef) z.tot = true; const n1 = meldung.length; takt(2);
    assert.ok(!A.liste.includes(q), 'alle tot → gescheitert'); assert.ok(await hat(/Auftrag gescheitert: Befreit/, n1));

    // Testmenü: Auftrag starten und erledigen; Seite N bekommt keine Aufträge
    for (const z of raum.zombies.liste.values()) if (z.soldat) raum.zombies.liste.delete(z.id);
    l.su = true; const cl = { sessionId: a.sessionId, send() {} };
    for (const art of ['zerstoeren', 'halten', 'abholen', 'gefangene']) { assert.equal(befehl(raum, cl, { befehl: 'auftrag', art }), null, art); assert.ok(A.offene().some(x => x.art === art), art + ' läuft'); }
    assert.equal(A.offene().length, 2, 'höchstens so viele wie eingestellt');
    assert.match(befehl(raum, cl, { befehl: 'auftrag', art: 'erledigen' }), /erledigt/); takt(2); assert.ok(A.liste.every(x => x.ok));
    l.seite = 'n'; assert.match(befehl(raum, cl, { befehl: 'auftrag', art: 'abholen' }), /nur für die Bundeswehr/); l.seite = 'bw';
  } finally { await s.gracefullyShutdown(false).catch(() => {}); }
});

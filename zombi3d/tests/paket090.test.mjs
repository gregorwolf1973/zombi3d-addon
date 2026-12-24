// 0.90.0 Großangriff an 2–3 Stellen mit Gegenstoß der Bundeswehr (Server)
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { Client } from '@colyseus/sdk';
import { matchMaker } from '@colyseus/core';
import { starte } from '../server/index.mjs';
import { begrenzungZuruecksetzen, waffeGeben } from '../server/superuser.mjs';
import { fahrNetz } from '../server/strassennetz.mjs';
import { jenseits, frontQuer } from '../gemeinsam/front.mjs';
import { ZIEL_NR } from '../gemeinsam/postenpanzer.mjs';
import { befehl } from '../server/botplan.mjs';
import { mulberry32 } from '../gemeinsam/zufall.mjs';
import { freierPort, bis } from './hilfe.mjs';
import { turmFliegt, wrackHoehe, FAHRZEUGE } from '../gemeinsam/fahrzeuge.mjs';

test('0.90.0 Großangriff und Gegenstoß', async () => {
  begrenzungZuruecksetzen();
  const port = await freierPort(), s = await starte({ port, leise: true, optionen: { spielart: 'gefecht', zombies_grund: 0, menschen: 0, afk_sekunden: 0, vertretung: 0, bots: 2 } });
  try {
    const c = new Client(`http://127.0.0.1:${port}`), a = await c.create('zombi3d', { name: 'Anna' }), meldung = [];
    a.onMessage('meldung', m => meldung.push(m)); a.onMessage('*', () => {});
    await bis(() => a.state?.spieler?.has(a.sessionId));
    const raum = matchMaker.getLocalRoomById(a.roomId), id = a.sessionId, l = raum.lauf.get(id), f = raum.gegner.front, k = raum.welt.kollision;
    raum.takten = () => {}; raum.gegner.t = 1e9; raum.einst.truppen.haeuser = 0; raum.einst.truppen.kolonne = 0; raum.einst.truppen.aufklaerung = 0; raum.einst.truppen.grossangriff = 0; l.suUnsterblich = true;
    const netz = fahrNetz(raum.welt), platz = netz.knoten.find(q => !q.zufahrt && jenseits(f, q) < -60 && jenseits(f, q) > -160 && !k.blockiert(q.x + 6, q.z, 1.5)) ?? netz.knoten[0];
    const o = { x: platz.x + 6, z: platz.z }, stellen = () => { l.x = o.x; l.z = o.z; l.ebene = 0; l.queue.length = 0; };
    const takt = (sek, bisDa) => { for (let i = 0; i < sek * 20; i++) { raum.schritt(0.05); l.lp = 100; l.unten = false; stellen(); if (bisDa?.()) return true; } return false; };
    stellen(); takt(0.5);

    // 1. Großangriff: 2–3 Stellen entlang der Linie, je T-72 + BTR und ein Trupp; Funkspruch an die Bundeswehr
    const G = raum.grossangriff, n = G.starten(l);
    assert.ok(n >= 2 && n <= 3, 'Stellen: ' + n);
    const st = G.lauf.stellen, qs = st.map(x => x.q);
    assert.ok(Math.max(...qs) - Math.min(...qs) >= 60, 'Stellen auseinander: ' + qs.map(Math.round));
    assert.ok(st.filter(x => x.K).length >= 2, 'mindestens zwei Panzergruppen');
    for (const x of st.filter(y => y.K)) { assert.deepEqual(x.K.glieder.map(g => g.art), ['t80', 'btr82']); assert.equal(x.K.seite, 'n'); }
    assert.ok(st.filter(x => x.trupp).length >= 2, 'Infanterie an mindestens zwei Stellen');
    for (const x of st.filter(y => y.trupp)) assert.ok(jenseits(f, [...raum.zombies.liste.values()].find(z => z.trupp === x.trupp)) > 30, 'Trupp startet im Feindgebiet');
    assert.ok(Math.min(...st.map(x => Math.abs(frontQuer(f, x.auf) - frontQuer(f, l)))) < 200, 'um den Spieler herum');   // 0.99.40 die nächste Stelle (bei 3 Einfallstraßen liegt st[0] oft weit weg)
    await bis(() => meldung.some(m => /Großangriff/.test(m)), 3000);

    // 2. Kolonnen rollen an die Linie
    const s0 = st.filter(x => x.K).map(x => x.K.s);
    takt(8); assert.ok(st.filter(x => x.K).some((x, i) => x.K.s > s0[i] + 10 || x.K.phase !== 'fahrt'), 'Angriffspanzer fahren an oder kämpfen schon');

    // 3. Gegenstoß: Leopard + Marder aus dem Pool (nicht die Postenpanzer), BW-Infanterie, Funk an die Bundeswehr
    // Kolonnen starten nur außer Sicht und >230 m von jedem Spieler (server/kolonne.mjs starten); die Bots stehen sonst neben Anna und sperren alle Startpunkte des Gegenstoßes – für den Start weit ins eigene Hinterland parken (Schritt 4 stellt sie neu)
    const fern = netz.knoten.reduce((m, q) => (jenseits(f, q) < jenseits(f, m) ? q : m)); for (const [, q] of raum.bots.botListe()) { q.x = fern.x; q.z = fern.z; q.ebene = 0; }
    const g = G.gegenstoss(); assert.ok(g, 'Gegenstoß'); G.lauf.gegen = g;
    assert.match(g.K.glieder.map(x => x.art).join(), /^leopard,(marder|puma)$/); assert.ok(g.K.glieder.every(x => x.nr >= ZIEL_NR), 'aus dem Pool');
    assert.equal(g.K.seite, 'bw'); assert.ok(g.m >= 6, 'Infanterie: ' + g.m);
    assert.equal(G.gegenListe.length, 1, '0.99.40 Panzergrenadiere im Marder'); G.absitzen(G.gegenListe.pop(), false);
    assert.ok([...raum.zombies.liste.values()].filter(z => z.seite === 'bw' && !z.tot).length >= 6, 'BW-Soldaten im Feld');
    await bis(() => meldung.some(m => /Gegenstoß/.test(m)), 3000);
    // Feuerschutz: sobald gehalten wird, fährt der Leopard allein vor, der Marder bleibt in seiner Kolonne
    const [leo, mar] = g.K.glieder;
    g.K.phase = 'kampf'; g.K.v = 0; takt(0.2);
    assert.ok(g.K.geteilt, 'geteilt'); assert.notEqual(leo.kolonne?.K, g.K, 'Leopard eigenständig'); assert.ok(leo.kolonne?.K.einzel); assert.equal(mar.kolonne?.K, g.K, 'Marder bleibt');


    // 4. Bots im Gefecht: Deckung, hinlegen zwischen den Feuerstößen; „Vorrücken“ = Feuer und Bewegung, immer nur einer springt
    G.lauf = null; for (const z of [...raum.zombies.liste.values()]) raum.zombies.liste.delete(z.id);
    for (const K of [...raum.kolonnen.liste]) for (const x of K.glieder) raum.kriegswaffen.panzerTreffer({ g: x, f: x }, 1e4, [1, 0, 0], null);
    // 0.90.1 Wracks schießen nicht und kommen nie wieder in eine neue Kolonne
    const wracks = raum.kolonnen.liste.flatMap(K => K.glieder); assert.ok(wracks.length && wracks.every(x => x.platt));
    assert.equal(raum.kolonnen.bordwaffe({ seite: 'n' }, wracks.find(x => x.art === 'btr82') ?? wracks[0], [{ x: o.x, z: o.z, y: 1.5 }], 1), false, 'Wrack schießt nicht');
    raum.kolonnen.liste.length = 0;
    const K2 = raum.kolonnen.starten('n', o, [150, 800], ['t80', 'btr82']);
    if (K2) { assert.ok(K2.glieder.every(x => !x.platt && !wracks.includes(x)), 'kein Wrack in der neuen Kolonne'); for (const x of K2.glieder) raum.kriegswaffen.panzerTreffer({ g: x, f: x }, 1e4, [1, 0, 0], null); }
    raum.kolonnen.liste.length = 0;
    const echt = Math.random; Math.random = mulberry32(Number(process.env.SAAT ?? 7));   // wiederholbar
    const B = raum.bots.botListe(); assert.equal(B.length, 2, 'zwei Bots');
    for (const [, q] of B) { q.x = o.x + 2; q.z = o.z + 2; q.ebene = 0; q.seite = 'bw'; waffeGeben(q, 'gewehr'); }
    let p = null; for (let v = 0; v < 120 && !p; v++) { const w = v * 0.37, d = 45 + (v % 4) * 8, c = { x: o.x + Math.sin(w) * d, z: o.z + Math.cos(w) * d }; if (!k.blockiert(c.x, c.z, 2) && k.sichtfrei(o.x, o.z, c.x, c.z, 0) && (raum.welt.innen?.hausAn(c.x, c.z) ?? -1) < 0) p = c; }
    assert.ok(p, 'Feindplatz mit Sicht');
    raum.gegner.trupp(raum.gegner.spieler('n'), 4, 0, false, false, 'n', p);
    const feinde = () => [...raum.zombies.liste.values()].filter(z => z.soldat && !z.tot && z.seite === 'n');
    const fest = () => { for (const z of feinde()) { z.lp = 1e6; z.x = p.x + (z.id % 3); z.z = p.z + (z.id % 2); } for (const [, q, b] of B) { q.lp = 100; q.unten = false; b.beschossen = raum.zombies.zeit; } };   // 0.99.148 (11.12.): hingelegt wird nur unter Beschuss – hier dauerhaft beschossen
    let gedeckt = false, lag = false;
    for (let i = 0; i < 25 * 20; i++) { raum.schritt(0.05); fest(); l.lp = 100; stellen(); if (B.some(([, , b]) => b.gf?.phase === 'feuer')) gedeckt = true; if (B.some(([, q]) => q.hingelegt)) lag = true; }
    assert.ok(gedeckt, 'Bots in Deckung: ' + B.map(([, , b]) => JSON.stringify(b.gf?.p ?? null)).join(' | '));
    const vorher = B.map(([, q]) => Math.hypot(q.x - p.x, q.z - p.z));
    l.blick = Math.atan2(p.x - o.x, p.z - o.z);   // 0.99.117: Marschziel ist nur ein Feind vor dem Befehlenden, sonst die Blickrichtung
    assert.equal(befehl(raum, id, 'alle rückt vor'), 'vor'); assert.ok(B.every(([, , b]) => b.taktik === 'vor'));
    let springer = new Set(), zugleich = 0;
    for (let i = 0; i < 40 * 20; i++) {
      raum.schritt(0.05); fest(); l.lp = 100; stellen();
      if (raum.bots.sprung?.sid) springer.add(raum.bots.sprung.sid); if (B.some(([, q]) => q.hingelegt)) lag = true;
      zugleich = Math.max(zugleich, B.filter(([, q, b]) => b.gf?.phase === 'hin' && b.gf.p && Math.hypot(q.x - b.gf.p.x, q.z - b.gf.p.z) > 3 && raum.bots.sprung).length);
    }
    const nachher = B.map(([, q]) => Math.hypot(q.x - p.x, q.z - p.z));
    assert.ok(lag, 'Bots legen sich zwischen den Feuerstößen hin');
    assert.ok(nachher.some((d, i) => d < vorher[i] - 8), `näher am Feind: ${vorher.map(Math.round)} → ${nachher.map(Math.round)}`);
    assert.ok(zugleich <= 1, 'immer nur einer im Sprung: ' + zugleich);
    Math.random = echt;
    await a.leave();
  } finally { await s.gracefullyShutdown(false).catch(() => {}); }
});

test('0.90.1 Turm fliegt nur bei russischen Fahrzeugen, deutsche Wracks behalten die Höhe', () => {
  for (const a of ['t80', 'btr82']) assert.ok(turmFliegt(a), a);
  for (const a of ['leopard', 'marder', 'puma', 'pzh', 'lynx', 'skyranger']) { assert.ok(!turmFliegt(a), a); assert.ok(wrackHoehe(a, 0, true) > FAHRZEUGE[a].h * 0.9, a + ' mit Turm'); }
  assert.ok(wrackHoehe('t80', 0, true) < FAHRZEUGE.t80.h * 0.7, 'T-72 nur Wanne');
});

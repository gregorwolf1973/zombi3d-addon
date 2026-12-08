// 0.70.0 Gefecht: feindliche Soldaten – Trupps, Schießen, Treffer, nie auf Zivilisten, Testknopf, Neustart
import { jenseits } from '../gemeinsam/front.mjs';
import { ZIELARTEN, zielAktiv } from '../gemeinsam/fahrzeuge.mjs';
import { ZA, zombieMerkmal, MERKMAL_KRIECHT } from '../gemeinsam/regeln.mjs';
import { sichtweite } from '../server/gegner_ki.mjs';
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { Client } from '@colyseus/sdk';
import { matchMaker } from '@colyseus/core';
import { starte } from '../server/index.mjs';
import { ausOptionen, grundwerte, laufzeit, beschreibung } from '../server/einstellungen.mjs';
import { begrenzungZuruecksetzen } from '../server/superuser.mjs';
import { ZOMBIE_TYPEN } from '../gemeinsam/regeln.mjs';
import { GEGNER, GEGNER_ARTEN } from '../gemeinsam/gegner.mjs';
import { freierPort, bis, warte, offenerPlatz } from './hilfe.mjs';
import { mulberry32 } from '../gemeinsam/zufall.mjs';
const festerZufall = (raum, seed) => { const r = mulberry32(seed); for (const v of Object.values(raum)) if (v && typeof v === 'object' && typeof v.rnd === 'function') v.rnd = r; };

test('Arten und Einstellungen: Soldaten hinten an der Liste, Gruppe nur im Krieg', () => {
  assert.deepEqual(ZOMBIE_TYPEN.slice(-GEGNER_ARTEN.length), GEGNER_ARTEN); assert.ok(ZOMBIE_TYPEN.length < 256);
  assert.ok(Object.values(GEGNER).some(g => g.waffe === 'pkm'));
  const w = grundwerte(); w.spielart.art = 'gefecht'; assert.equal(laufzeit(w).truppen.jeSpieler, 10);
  assert.ok(beschreibung('gefecht').gruppen.some(g => g.id === 'truppen'));
  assert.ok(!beschreibung().gruppen.some(g => g.id === 'truppen'));
  assert.equal(ausOptionen({ zombies_grund: 0 }).truppen.grund, 0);
});

test('Server: Trupp kommt, schießt auf den Spieler, nicht auf Zivilisten, lässt sich ausschalten, Neustart räumt auf', async () => {
  begrenzungZuruecksetzen();
  const port = await freierPort(), s = await starte({ port, leise: true, optionen: { spielart: 'gefecht', zombies_grund: 0, menschen: 4, afk_sekunden: 0, vertretung: 0 } }), url = `http://127.0.0.1:${port}`;
  try {
    s.einstellungenAnwenden({ spielart: { art: 'gefecht' }, superuserPasswort: 'richtig-geheim' });
    const c = new Client(url), a = await c.create('zombi3d', { name: 'Anna', testzugang: 'richtig-geheim' }), n = { gs: [], su: [] };
    a.onMessage('gs', m => n.gs.push(...m)); a.onMessage('*', () => {});
    await bis(() => a.state?.spieler?.has(a.sessionId));
    const raum = matchMaker.getLocalRoomById(a.roomId), l = raum.lauf.get(a.sessionId), o = offenerPlatz(30); festerZufall(raum, 4321);
    const stellen = () => { l.suUnsterblich = false; l.schutzT = 0; l.lp = 100; l.x = o.x; l.z = o.z - 12; l.ebene = 0; l.queue.length = 0; }; stellen();
    for (const m of raum.menschen.liste.values()) { m.x = o.x + 2; m.z = o.z + 2; }
    a.send('su', { befehl: 'trupp' });
    assert.ok(await bis(() => raum.gegner.soldaten().length >= 4, 3000), 'Trupp da');
    const s0 = raum.gegner.soldaten(); assert.ok(s0.every(z => z.soldat && z.lp === 100 && !z.rolle));
    assert.equal(s0.filter(z => GEGNER[z.soldat].waffe === 'pkm').length, 1, 'ein MG');
    const z = s0[0]; for (const q of s0.slice(1)) raum.zombies.liste.delete(q.id);
    z.trupp.start = 1;   // allein übrig: kein Rückzug (Rückzug gilt erst ab Trupp von 3, gegner.mjs:151) – sonst wackelt der Test
    z.x = o.x; z.z = o.z + 14; z.ebene = 0;
    const menschenLeben = () => [...raum.menschen.liste.values()].filter(m => !m.tot).length, vorher = menschenLeben(), lp = l.lp;
    assert.ok(await bis(() => n.gs.length >= 3, 12000), 'schießt: ' + JSON.stringify([z.ziel, z.anim, z.s.phase, z.s.sieht, z.trupp?.art, Math.hypot(z.x - l.x, z.z - l.z)]));
    assert.equal(z.ziel, a.sessionId); assert.equal(z.anim === ZA.angreifen || z.anim === ZA.rennen, true);
    assert.ok(await bis(() => l.lp < lp, 20000), 'trifft irgendwann: ' + JSON.stringify([n.gs.length, n.gs.filter(g => g[3]).length, l.lp, l.su, l.suUnsterblich, l.schutzT, l.unten, z.ziel, z.anim, z.s.sieht])); assert.equal(menschenLeben(), vorher, 'Zivilisten unbehelligt');
    // fern: er rückt vor
    stellen(); z.x = o.x; z.z = o.z + 60; z.zuletzt = { x: l.x, z: l.z, e: 0 }; z.ziel = a.sessionId; const d0 = Math.hypot(z.x - l.x, z.z - l.z);
    z.trupp = { ziel: { x: l.x, z: l.z } };
    assert.ok(await bis(() => Math.hypot(z.x - l.x, z.z - l.z) < d0 - 4, 8000), 'rückt vor');
    // Körpertreffer zählen voll, Kopfschuss tötet
    raum.einst.nurKopf = true; raum.zombies.treffer(z, 30, l.x, l.z, a.sessionId, { schuss: true }); assert.equal(z.lp, 70); assert.ok(!z.liegt && !z.kriecht);
    raum.zombies.treffer(z, 1, l.x, l.z, a.sessionId, { schuss: true, kopf: true }); assert.ok(z.tot);
    // Nachschub von selbst
    raum.einst.truppen.grund = 6; raum.gegner.t = 0; assert.ok(await bis(() => raum.gegner.soldaten().length >= 3, 3000), 'Nachschub');
    raum.zombies.neuStart(); raum.gegner.neuStart(); await warte(200);
    assert.equal(raum.gegner.soldaten().length, 0);
  } finally { await s.gracefullyShutdown(false).catch(() => {}); }
});

test('Taktik: Deckung mit Wechsel zwischen Ducken und Feuern, Hinterhalt wartet, Panzer wird gemieden', async () => {
  begrenzungZuruecksetzen();
  const port = await freierPort(), s = await starte({ port, leise: true, optionen: { spielart: 'gefecht', zombies_grund: 0, menschen: 0, afk_sekunden: 0, vertretung: 0 } });
  try {
    const c = new Client(`http://127.0.0.1:${port}`), a = await c.create('zombi3d', { name: 'Anna' }); a.onMessage('*', () => {});
    await bis(() => a.state?.spieler?.has(a.sessionId));
    const raum = matchMaker.getLocalRoomById(a.roomId), l = raum.lauf.get(a.sessionId), k = raum.welt.kollision;
    festerZufall(raum, 777); raum.takten = () => {};   // Takte von Hand: wiederholbar und schnell
    const zs = raum.zombies, takt = (sek, jeTakt) => { for (let i = 0; i < sek * 20; i++) { raum.schritt(0.05); l.lp = 100; l.unten = false; jeTakt?.(); } };
    const start = { ...raum.welt.start[0] }, stellen = () => { l.x = start.x; l.z = start.z; l.ebene = 0; l.queue.length = 0; };
    const einer = (abstand, hinterhalt) => {
      zs.neuStart(); raum.gegner.neuStart(); raum.gegner.t = 1e9; stellen();
      assert.ok(raum.gegner.trupp(raum.gegner.spieler(), 5, abstand, hinterhalt) >= 3, 'Trupp'); return raum.gegner.soldaten();
    };
    // Gefecht: sie suchen Deckung, ducken sich, feuern
    const haus = { x: start.x, z: start.z }; Object.assign(start, offenerPlatz(15));   // freies Feld: im Safehouse sehen sie niemanden und marschieren nur
    let t = einer(45, false), phasen = new Set(), geduckt = 0, voll = 0, schuesse = 0;
    t.forEach((z, i) => { z.ziel = a.sessionId; z.zuletzt = { x: l.x, z: l.z, e: 0 }; });
    const lagen = new Set();
    takt(60, () => { stellen(); for (const z of t) { phasen.add(z.s.phase); if (z.anim === ZA.angreifen) lagen.add(z.hingelegt ? 'liegt' : z.geduckt ? 'kniet' : 'steht'); if (z.hingelegt) assert.ok(zombieMerkmal(z) & MERKMAL_KRIECHT, 'liegend = flaches Ziel'); if (z.geduckt || z.hingelegt) geduckt++; if (z.s.deckung?.voll) voll++; if (z.s.rest > 0) schuesse++; } });
    assert.ok(lagen.has('liegt') || lagen.has('kniet'), 'feuert kniend oder liegend: ' + [...lagen]);
    for (const p of ['hin', 'ducken', 'feuern']) assert.ok(phasen.has(p), 'Phase ' + p + ': ' + [...phasen]);
    assert.ok(geduckt > 100 && schuesse > 0, JSON.stringify({ geduckt, voll, schuesse }));
    // Hinterhalt: aus 45–105 m lauern sie still; kommt man nah, greifen sie an
    Object.assign(start, haus);
    t = einer(50, true); const weit = () => t.every(z => Math.hypot(z.x - l.x, z.z - l.z) > 28);
    takt(8, stellen); assert.ok(weit(), 'sie kommen nicht heran'); assert.equal(t[0].trupp.art, 'hinterhalt'); assert.ok(t.filter(z => z.geduckt || z.hingelegt).length >= 3, 'versteckt');
    const z0 = t[0]; l.x = z0.x + 6; l.z = z0.z; if (k.blockiert(l.x, l.z, 0.4)) { l.x = z0.x - 6; }
    z0.s.druck = 2; takt(0.5); assert.equal(z0.trupp.art, 'angriff', 'ausgelöst');
    // Panzer: keiner läuft darauf zu
    t = einer(50, false); const o = offenerPlatz(12), p = { x: l.x, z: l.z };
    raum.gegner.panzer = () => [p]; zs.panzerBedrohung = () => [p];
    t.forEach(z => { z.ziel = a.sessionId; z.zuletzt = { x: l.x, z: l.z, e: 0 }; z.trupp.ziel = { x: l.x, z: l.z }; });
    const vorher = t.map(z => Math.hypot(z.x - p.x, z.z - p.z)); let naechst = Infinity;
    takt(25, () => { stellen(); for (const z of t) naechst = Math.min(naechst, Math.hypot(z.x - p.x, z.z - p.z)); });
    assert.ok(naechst > Math.min(...vorher) - 8, 'niemand läuft auf den Panzer zu: ' + JSON.stringify([naechst, vorher.map(Math.round)]));
    const sicht = t.filter(z => k.sichtfrei(p.x, p.z, z.x, z.z, 0)).length; assert.ok(sicht <= 2, 'die meisten außer Sicht: ' + sicht);
  } finally { await s.gracefullyShutdown(false).catch(() => {}); }
});

test('Zufälliger Beschuss: alle x Sekunden ein Einschlag, 0 = aus; die Sprengung trifft Soldaten und Spieler', async () => {
  begrenzungZuruecksetzen();
  const port = await freierPort(), s = await starte({ port, leise: true, optionen: { spielart: 'gefecht', zombies_grund: 0, menschen: 0, afk_sekunden: 0, vertretung: 0 } });
  try {
    const c = new Client(`http://127.0.0.1:${port}`), a = await c.create('zombi3d', { name: 'Anna' }); a.onMessage('*', () => {});
    await bis(() => a.state?.spieler?.has(a.sessionId));
    const raum = matchMaker.getLocalRoomById(a.roomId), l = raum.lauf.get(a.sessionId), e = raum.einschlaege; raum.takten = () => {}; raum.gegner.t = 1e9;
    assert.equal(ausOptionen({}).truppen.einschlag, 300);
    const takt = sek => { for (let i = 0; i < sek * 20; i++) raum.schritt(0.05); };
    takt(30); assert.equal(e.liste.length, 0, 'aus');
    raum.aufklaerung.beginn = -1e6; raum.einst.truppen.einschlag = 10;   // 0.99.11: 3 min Schonzeit am Anfang überspringen
    takt(7); assert.equal(e.liste.length, 0); takt(30); assert.ok(e.liste.length >= 2 && e.liste.length <= 4, 'Takt: ' + e.liste.length);
    const o = offenerPlatz(12); l.x = o.x; l.z = o.z; l.ebene = 0; l.schutzT = 0; l.lp = 100; l.suUnsterblich = false;
    raum.gegner.trupp(raum.gegner.spieler(), 3, 45); const z = raum.gegner.soldaten()[0]; z.x = o.x + 6; z.z = o.z; z.ebene = 0;
    e.sprengen(o.x + 3, o.z, 3); assert.ok(l.lp < 40, 'Spieler getroffen ' + l.lp); assert.ok(z.tot, 'Soldat gefallen');
  } finally { await s.gracefullyShutdown(false).catch(() => {}); }
});

test('Zivilisten laufen vor Schüssen davon (Spieler und Gegner), nicht vor der Armbrust', async () => {
  begrenzungZuruecksetzen();
  const port = await freierPort(), s = await starte({ port, leise: true, optionen: { spielart: 'gefecht', zombies_grund: 0, menschen: 6, afk_sekunden: 0, vertretung: 0 } });
  try {
    const c = new Client(`http://127.0.0.1:${port}`), a = await c.create('zombi3d', { name: 'Anna' }); a.onMessage('*', () => {});
    await bis(() => a.state?.spieler?.has(a.sessionId));
    const raum = matchMaker.getLocalRoomById(a.roomId), m = [...raum.menschen.liste.values()][0], o = offenerPlatz(15); raum.takten = () => {}; raum.gegner.t = 1e9;
    const l = raum.lauf.get(a.sessionId); l.x = o.x; l.z = o.z + 25;   // sonst räumt die Fernprüfung den Menschen weg
    const hin = () => { m.x = o.x; m.z = o.z; m.flucht = 0; m.versteck = null; m.knallOrt = null; m.liegt = null; m.zuflucht = false; m.weg = null; m.ziel = null; };
    const reagiert = () => m.flucht > 0 || !!m.liegt || !!m.zuflucht || !!m.versteck;   // 0.86.0: wegrennen, hinwerfen, ins Haus oder in Deckung
    const kr = raum.menschen.kriegReaktion; raum.menschen.kriegReaktion = () => false;   // erst die einfache Flucht
    hin(); raum.menschen.schuss(o.x + 40, o.z, 4); assert.ok(!(m.flucht > 0), 'Armbrust');
    raum.menschen.schuss(o.x + 40, o.z, 35); assert.ok(m.flucht > 0, 'Schuss 40 m entfernt');
    for (let i = 0; i < 60; i++) raum.schritt(0.05); const weg = Math.hypot(m.x - (o.x + 40), m.z - o.z); assert.ok(weg > 44, 'läuft weg ' + weg);
    raum.menschen.kriegReaktion = kr;
    hin(); raum.gegner.trupp(new Map(raum.lauf), 3, 45); const z = raum.gegner.soldaten()[0]; z.x = o.x - 30; z.z = o.z;
    raum.zombies.schuesse.push([Number(z.id), 0, 0, 0]); raum.gegner.senden(); assert.ok(reagiert(), 'Gegnerfeuer');
  } finally { await s.gracefullyShutdown(false).catch(() => {}); }
});

test('Sichtweite der Soldaten: Tag, Nacht, Taschenlampe und Mündungsfeuer', () => {
  const einst = { truppen: { sichtTag: 100, sichtNacht: 20 } }, ctx = d => ({ einst, zeit: 10, tageszeit: { dunkel: () => d } });
  assert.equal(sichtweite({}, ctx(0)), 100); assert.equal(sichtweite({}, ctx(1)), 20); assert.equal(sichtweite({}, ctx(0.5)), 60);
  assert.equal(sichtweite({ lampe: true }, ctx(1)), 100); assert.equal(sichtweite({ mfBis: 12 }, ctx(1)), 200);   /* 0.99.20 wer schießt, ist doppelt so weit zu sehen */ assert.equal(sichtweite({ mfBis: 9 }, ctx(1)), 20);
  assert.equal(ausOptionen({}).truppen.sichtNacht, 35);
});

test('Leopard-Kanone zerstört auch Bus, Lkw und besetzte Verkehrswagen', async () => {
  begrenzungZuruecksetzen();
  const port = await freierPort(), s = await starte({ port, leise: true, optionen: { spielart: 'gefecht', zombies_grund: 0, menschen: 0, afk_sekunden: 0, vertretung: 0 } });
  try {
    const c = new Client(`http://127.0.0.1:${port}`), a = await c.create('zombi3d', { name: 'Anna' }); a.onMessage('*', () => {});
    await bis(() => a.state?.spieler?.has(a.sessionId));
    const raum = matchMaker.getLocalRoomById(a.roomId), F = raum.fahr; raum.takten = () => {};
    const bus = F.liste.find(f => f.art === 'bus' || f.art === 'iveco' || f.art === 'feuerwehr'), fahrend = F.liste.find(f => f.art === 'passat' && !f.zivil) ?? F.liste.find(f => f.art === 'opel'), panzer = F.liste.find(f => f.art === 'leopard');
    assert.ok(bus && fahrend, 'Fahrzeuge da: ' + [!!bus, !!fahrend]); raum.verkehr.fahrerDazu(fahrend); raum.verkehr.autos.push(fahrend.k);
    assert.ok(F.plattmachen(bus, 2) && bus.platt, 'Großfahrzeug'); assert.equal(F.plattmachen(fahrend, 0), false, 'Walzen verschont besetzte Wagen');
    assert.ok(F.plattmachen(fahrend, 2) && fahrend.platt && !fahrend.zivil, 'Volltreffer'); assert.ok(panzer);
    for (let i = 0; i < 20; i++) raum.schritt(0.05);
    raum.verkehr.neuStart(); assert.ok(!fahrend.platt, 'neues Spiel: wieder heil');
  } finally { await s.gracefullyShutdown(false).catch(() => {}); }
});

test('Ersatzverkehr bremst den Server nicht (0.70.0: bis 11 s Stillstand)', async () => {
  begrenzungZuruecksetzen();
  const port = await freierPort(), s = await starte({ port, leise: true, optionen: { spielart: 'gefecht', zombies_grund: 0, menschen: 20, afk_sekunden: 0, vertretung: 0 } });
  try {
    const c = new Client(`http://127.0.0.1:${port}`), a = await c.create('zombi3d', { name: 'Anna' }); a.onMessage('*', () => {});
    await bis(() => a.state?.spieler?.has(a.sessionId));
    const raum = matchMaker.getLocalRoomById(a.roomId), v = raum.verkehr; raum.takten = () => {};
    v.nachschub = [{ ab: 0 }]; v.schritt();   // der erste Aufruf baut Zwischenspeicher
    const t = performance.now(); for (let i = 0; i < 4; i++) { v.nachschub = [{ ab: 0 }]; v.schritt(); }
    assert.ok(performance.now() - t < 1500, 'vier Nachschübe in ' + Math.round(performance.now() - t) + ' ms');
  } finally { await s.gracefullyShutdown(false).catch(() => {}); }
});

test('Der Gegner kommt aus Nordosten, von jenseits der Demarkationslinie', async () => {
  begrenzungZuruecksetzen();
  const port = await freierPort(), s = await starte({ port, leise: true, optionen: { spielart: 'gefecht', zombies_grund: 0, menschen: 0, afk_sekunden: 0, vertretung: 0 } });
  try {
    const c = new Client(`http://127.0.0.1:${port}`), a = await c.create('zombi3d', { name: 'Anna' }), post = []; a.onMessage('*', (t, m) => post.push([t, m]));
    await bis(() => a.state?.spieler?.has(a.sessionId));
    const raum = matchMaker.getLocalRoomById(a.roomId), G = raum.gegner; raum.takten = () => {};
    assert.ok(await bis(() => post.some(([n, m]) => n === 'front' && m.d === 120)), 'Linie an den Client');
    const f = G.front; let n = 0;
    for (let i = 0; i < 30; i++) {
      const o = G.anmarsch(G.spieler(), i % 2 ? 80 : 45, true); if (!o) continue; n++;
      assert.ok(jenseits(f, o) > 14, 'jenseits der Linie ' + jenseits(f, o));
      const l = [...G.spieler().values()][0]; assert.ok((o.x - l.x) * Math.SQRT1_2 - (o.z - l.z) * Math.SQRT1_2 > 30, 'Richtung Nordost');
    }
    assert.ok(n >= 25, 'Plätze gefunden: ' + n);
    raum.drohnen.zieleAufstellen(); const z = raum.fahr.liste.filter(g => ZIELARTEN.includes(g.art) && g.schema);
    assert.ok(z.length >= 2 && z.every(g => jenseits(f, g) > 0), 'Ziele jenseits der Linie');
  } finally { await s.gracefullyShutdown(false).catch(() => {}); }
});

// 0.69.0 Spielart „Gefecht“ und Einschläge: Einstellung, Trümmerrechnung, Server (keine Zombies, Zivilisten fliehen, Testknopf, Neue sehen die Krater)
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { Client } from '@colyseus/sdk';
import { matchMaker } from '@colyseus/core';
import { starte } from '../server/index.mjs';
import { ausOptionen, grundwerte, laufzeit, beschreibung } from '../server/einstellungen.mjs';
import { begrenzungZuruecksetzen } from '../server/superuser.mjs';
import { TruemmerPool, mischung, LEBEN_S, STECKT } from '../client/truemmerpool.mjs';
import { mulberry32 } from '../gemeinsam/zufall.mjs';
import { freierPort, bis, warte, offenerPlatz } from './hilfe.mjs';

test('Einstellung: Vorgabe Zombies; Gefecht schaltet alles ab, was Zombies braucht, die Level-Werte bleiben gespeichert', () => {
  const w = grundwerte(), z = laufzeit(w); assert.equal(z.spielart, 'zombies'); assert.ok(z.zombiesGrund > 0);
  w.spielart.art = 'gefecht'; const g = laufzeit(w);
  assert.equal(g.spielart, 'gefecht'); assert.deepEqual([g.zombiesGrund, g.zombiesJeSpieler, g.hordeJeSpieler, g.militaer.angriff, g.aufgabenAnzahl], [0, 0, 0, 0, 0]);
  assert.ok(!g.boss.an && !g.evak.an && !g.bogen.an && !g.ansteckung.an && !g.tagruhe.an);
  assert.ok(g.menschen.anzahl > 0, 'Zivilisten bleiben'); assert.ok(w.zombies.level[w.level].grund > 0, 'Level unverändert');
  assert.equal(ausOptionen({ spielart: 'quatsch' }).spielart, 'zombies');
});

test('Trümmer: fliegen, landen auf dem Boden, prallen von Wänden ab, Speicher begrenzt, verschwinden nach der Liegezeit', () => {
  const pool = new TruemmerPool({ zufall: mulberry32(3), boden: () => 2, wand: x => x > 4 });
  const n = pool.werfen(3, true, 0, 3, 0); assert.ok(n > 150, 'viele Stücke: ' + n); assert.equal(pool.zahl(), n);
  for (let i = 0; i < 400; i++) pool.schritt(0.05);
  const alle = Object.entries(pool.arten).flatMap(([art, a]) => a.p.filter(q => q.an).map(q => ({ art, a, q })));
  assert.ok(alle.every(({ q }) => q.ruht), 'alles liegt nach 20 s');
  assert.ok(alle.every(({ a, q }) => Math.abs(q.y - 2 - a.h * q.gr * (1 - (STECKT[a.art] ?? 0))) < 1e-6 && q.x <= 4), 'auf dem Boden, nicht im Haus');
  for (let i = 0; i < 20; i++) pool.werfen(3, true, 0, 3, 0);
  for (const [art, a] of Object.entries(pool.arten)) assert.ok(a.p.filter(q => q.an).length <= a.max, art);
  for (let i = 0; i < (LEBEN_S + 1) / 0.05; i++) pool.schritt(0.05);
  const bleibt = Object.entries(pool.arten).flatMap(([art, a]) => a.p.filter(q => q.an).map(q => art));   // 0.97.0 Hausrat bleibt liegen, Erde und Steine versinken
  assert.ok(bleibt.length > 100 && bleibt.every(art => !['erde', 'brocken', 'stein', 'splitter'].includes(art)), 'nur Haus-Trümmer bleiben: ' + bleibt.length);
  pool.leeren(); assert.equal(pool.zahl(), 0);
  assert.ok(mischung(1, false).every(([art]) => !['stuhl', 'ziegel', 'matratze'].includes(art)), 'Hausrat nur am Haus');
  const tab = new TruemmerPool({ sparen: true, zufall: mulberry32(3) }); assert.ok(tab.werfen(3, true, 0, 1, 0) < n * 0.7, 'Tablet: weniger');
});

async function eintreten(url, name, mehr = {}, mit = null) {
  const c = new Client(url), r = mit ? await c.joinById(mit.roomId, { name, ...mehr }) : await c.create('zombi3d', { name, ...mehr });
  r.nachr = { su: [], meldung: [], bum: [] };
  for (const k of Object.keys(r.nachr)) r.onMessage(k, m => r.nachr[k].push(m));
  r.onMessage('*', () => {});
  await bis(() => r.state?.spieler?.has(r.sessionId));
  return r;
}

test('Server im Gefecht: keine Zombies, Testeinschlag, Zivilist rennt weg, Neue bekommen die Krater, Neustart räumt auf', async () => {
  begrenzungZuruecksetzen();
  const port = await freierPort(), s = await starte({ port, leise: true, optionen: { spielart: 'gefecht', zombies_grund: 30, menschen: 6, afk_sekunden: 0, vertretung: 0 } }), url = `http://127.0.0.1:${port}`;
  try {
    s.einstellungenAnwenden({ spielart: { art: 'gefecht' }, superuserPasswort: 'richtig-geheim' });
    const a = await eintreten(url, 'Anna', { testzugang: 'richtig-geheim' }), raum = matchMaker.getLocalRoomById(a.roomId), l = raum.lauf.get(a.sessionId);
    assert.equal(raum.einst.spielart, 'gefecht'); assert.ok(await bis(() => a.nachr.meldung.some(t => /^Krieg/.test(t)), 3000), 'Hinweis beim Beitritt');
    const m = [...raum.menschen.liste.values()][0]; assert.ok(m, 'Zivilisten sind da');
    const o = offenerPlatz(15); l.x = o.x; l.z = o.z - 10; l.blick = 0; l.ebene = 0; l.queue.length = 0;
    const p = raum.einschlaege.zielPunkt(l, 2); m.x = p[0] + 5; m.z = p[2]; m.versteck = null; const vorher = Math.hypot(m.x - p[0], m.z - p[2]);
    a.send('su', { befehl: 'einschlag', groesse: 2 });
    assert.ok(await bis(() => a.nachr.bum.some(b => b.neu === 1), 3000), 'Einschlag gemeldet');
    const e = a.nachr.bum.find(b => b.neu === 1).l[0]; assert.equal(e[3], 2); assert.ok(Math.hypot(e[0] / 100 - l.x, e[2] / 100 - l.z) < 33);
    assert.ok(m.liegt, 'wirft sich hin (0.86.0)'); m.liegt.t = 0.1;   // aufstehen lassen
    assert.ok(await bis(() => !m.liegt, 3000), 'steht auf'); assert.ok(await bis(() => Math.hypot(m.x - p[0], m.z - p[2]) > vorher + 3, 8000), 'rennt weg: ' + JSON.stringify([vorher, Math.hypot(m.x - p[0], m.z - p[2]), m.flucht, m.netzAnim, m.fluchtW, m.versteck]));
    a.send('su', { befehl: 'horde', groesse: 25 }); a.send('su', { befehl: 'boss', ziel: 0 }); await warte(1500);
    assert.equal(raum.zombies.liste.size, 0, 'keine Zombies');
    // Panzergranaten an Hauswänden reißen Löcher (nicht am Safehouse)
    const innen = raum.welt.innen, vorher2 = raum.zerst.loecher.length;
    for (const h of innen.haeuser) {
      if (raum.zerst.loecher.length > vorher2) break;
      for (const w of h.plan.waende.filter(w => w.aus).slice(0, 4)) {
        const dx = w.b[0] - w.a[0], dz = w.b[1] - w.a[1], n = Math.hypot(dx, dz); if (n < 5) continue;
        for (const q of [-0.45, 0.45]) { const x = w.a[0] + dx * 0.5 - dz / n * q, z = w.a[1] + dz * 0.5 + dx / n * q; if (innen.hausAn(x, z) < 0 && raum.zerst.loecher.length === vorher2) raum.einschlaege.ausloesen(x, h.plan.yf + 1.2, z, 2); }
      }
    }
    assert.ok(raum.zerst.loecher.length > vorher2, 'Wandloch'); raum.einschlaege.liste.splice(1);
    const b = await eintreten(url, 'Bernd', {}, a); assert.ok(await bis(() => b.nachr.bum.some(x => x.neu === 0 && x.l.length === 1), 3000), 'Stand für Neue');
    raum.einschlaege.neuStart(); assert.ok(await bis(() => a.nachr.bum.some(x => x.leer), 3000)); assert.equal(raum.einschlaege.liste.length, 0);
    await b.leave(); await a.leave();
  } finally { await s.gracefullyShutdown(false).catch(() => {}); }
});

// alle Texte (ohne Kennungen) einer Beschreibung
const texte = (o, aus = []) => { if (Array.isArray(o)) o.forEach(v => texte(v, aus)); else if (o && typeof o === 'object') for (const [k, v] of Object.entries(o)) { if (!['k', 'id', 'dateien', 'gruppe'].includes(k)) texte(v, aus); } else if (typeof o === 'string') aus.push(o); return aus; };

test('Verwaltung im Krieg: kein Feld, Text oder Geräusch mehr für Zombies; doppelt genutzte heißen anders; im Zombiespiel alles wie vorher', () => {
  const z = beschreibung('zombies'), k = beschreibung('gefecht');
  assert.ok(!z.gruppen.some(g => g.id === 'spielart') && !k.gruppen.some(g => g.id === 'spielart'), 'Spielart nur als Schalter oben');
  const rest = ['levelFelder', 'gruppen', 'waffenListe', 'tonKatalog', 'schussTonAuswahl'].flatMap(n => texte(k[n])).filter(t => /zombie|horde|boss|gebiss|ansteck|barrikade|evaku/i.test(t));
  assert.deepEqual(rest, []);
  assert.equal(k.gruppen.find(g => g.id === 'punkte').felder.find(f => f.k === 'zombie').name, 'Gegner ausgeschaltet');
  assert.ok(k.levelFelder.some(f => f.k === 'menschen') && !k.levelFelder.some(f => f.k === 'grund'));
  assert.equal(k.levelFelder.find(f => f.k === 'milPanzer').titel, 'Bundeswehr');
  assert.ok(z.levelFelder.some(f => f.k === 'grund') && z.gruppen.some(g => g.id === 'boss'));
});

test('Umschalten im laufenden Betrieb: alle fliegen raus, neues Spiel in der neuen Art, zurück wie vorher', async () => {
  const port = await freierPort(), s = await starte({ port, leise: true, optionen: { zombies_grund: 5, menschen: 4, afk_sekunden: 0, vertretung: 120 } }), url = `http://127.0.0.1:${port}`;
  try {
    const a = await eintreten(url, 'Anna'), art = [], weg = new Promise(ok => a.onLeave(ok));
    a.onMessage('spielart', x => art.push(x));
    const alt = matchMaker.getLocalRoomById(a.roomId); assert.equal(alt.einst.spielart, 'zombies');
    s.einstellungenAnwenden({ spielart: { art: 'gefecht' } });
    await Promise.race([weg, warte(5000).then(() => assert.fail('nicht getrennt'))]);
    assert.ok(art.includes('gefecht'), 'Bescheid bekommen: ' + art);
    assert.ok(await bis(() => !matchMaker.getLocalRoomById(alt.roomId), 5000), 'alter Raum zu');
    assert.equal((await (await fetch(url + '/info')).json()).spielart, 'gefecht');
    const b = await eintreten(url, 'Anna'), neu = matchMaker.getLocalRoomById(b.roomId);
    assert.notEqual(neu.roomId, alt.roomId); assert.equal(neu.einst.spielart, 'gefecht'); await warte(1500); assert.equal(neu.zombies.liste.size, 0);
    const weg2 = new Promise(ok => b.onLeave(ok)); s.einstellungenAnwenden({ spielart: { art: 'zombies' } }); await weg2;
    assert.ok(await bis(() => !matchMaker.getLocalRoomById(neu.roomId), 5000));
    const c = await eintreten(url, 'Anna'), wieder = matchMaker.getLocalRoomById(c.roomId); assert.equal(wieder.einst.spielart, 'zombies'); assert.ok(wieder.einst.zombiesGrund > 0);
    assert.ok(await bis(() => wieder.zombies.liste.size > 0, 5000), 'Zombies sind wieder da');
    await c.leave();
  } finally { await s.gracefullyShutdown(false).catch(() => {}); }
});

test('0.76.0 Krieg: kein Zivilverkehr im Kampfgebiet', async () => {
  begrenzungZuruecksetzen();
  const port = await freierPort(), s = await starte({ port, leise: true, optionen: { spielart: 'gefecht', zombies_grund: 0, afk_sekunden: 0, vertretung: 0 } });
  try {
    s.einstellungenAnwenden({ spielart: { art: 'gefecht' } });
    const c = new Client(`http://127.0.0.1:${port}`), a = await c.create('zombi3d', { name: 'Anna' }); a.onMessage('*', () => {});
    await bis(() => a.state?.spieler?.has(a.sessionId));
    const raum = matchMaker.getLocalRoomById(a.roomId), v = raum.verkehr;
    const { KAMPF_VOR } = await import('../server/verkehr.mjs'), { jenseits } = await import('../gemeinsam/front.mjs');
    raum.einst.menschen.autos = 8; v.neuStart();
    const f = raum.gegner.front, fahrend = () => v.autos.map(k => raum.fahr.liste[k]).filter(g => g.zivil);
    assert.ok(fahrend().length > 0, 'es fährt überhaupt jemand');
    assert.ok(fahrend().every(g => jenseits(f, g) < -KAMPF_VOR), 'alle außerhalb des Kampfgebiets');
    assert.ok([...v.gesperrt.values()].filter(b => b === Infinity).length > 10, 'Kampfgebiet gesperrt');
    // ein Auto, das trotzdem hineinkommt, hält an
    const g = fahrend()[0], vor = jenseits(f, g); g.x += (0 - vor + 10) * Math.SQRT1_2; g.z -= (0 - vor + 10) * Math.SQRT1_2;
    v.fahre(g, 0.05); assert.equal(g.zivil?.halt ?? true, true);
  } finally { await s.gracefullyShutdown(false).catch(() => {}); }
});

// 0.77.0 Seitenwahl: Anna (Bundeswehr) und Nils (Seite N) im selben Spiel
test('0.77.0 Seitenwahl: Start hinter der Linie, Trupps je Seite, eigene Soldaten schonen, Spieler der anderen Seite treffbar', async () => {
  begrenzungZuruecksetzen();
  const port = await freierPort(), s = await starte({ port, leise: true, optionen: { spielart: 'gefecht', zombies_grund: 0, menschen: 0, afk_sekunden: 0, vertretung: 0 } }), url = `http://127.0.0.1:${port}`;
  try {
    s.einstellungenAnwenden({ spielart: { art: 'gefecht' }, superuserPasswort: 'richtig-geheim' });
    const a = await eintreten(url, 'Anna', { testzugang: 'richtig-geheim' }), raum = matchMaker.getLocalRoomById(a.roomId);
    raum.einst.truppen.grund = 0; raum.einst.truppen.jeSpieler = 0; raum.einst.truppen.haeuser = 0;
    const n = await eintreten(url, 'Nils', { seite: 'n', testzugang: 'richtig-geheim' }, a);
    const la = raum.lauf.get(a.sessionId), ln = raum.lauf.get(n.sessionId);
    const { jenseits } = await import('../gemeinsam/front.mjs'), { soldatSeite } = await import('../gemeinsam/gegner.mjs'), { schiessen } = await import('../server/schiessen.mjs');
    const f = raum.gegner.front;
    assert.equal(la.seite, 'bw'); assert.equal(ln.seite, 'n');
    assert.ok(jenseits(f, ln) > 100, 'Nils beginnt jenseits der Linie: ' + jenseits(f, ln)); assert.ok(jenseits(f, la) < 0, 'Anna diesseits');
    assert.ok(await bis(() => [...n.state.spieler.values()].some(p => p.name === 'Nils' && (p.flags & 64)), 3000), 'Seite im Netz (Bit 6)');
    // Testmenü: jeder ruft einen Trupp der anderen Seite
    n.send('su', { befehl: 'trupp' }); a.send('su', { befehl: 'trupp' });
    assert.ok(await bis(() => raum.gegner.soldaten('bw').length > 0 && raum.gegner.soldaten('n').length > 0, 4000), 'Trupps beider Seiten');
    const bw = raum.gegner.soldaten('bw'), nn = raum.gegner.soldaten('n');
    assert.ok(bw.every(z => soldatSeite(z.soldat) === 'bw' && /^b_s/.test(z.soldat)), 'Bundeswehr-Soldaten');
    assert.ok(nn.every(z => /^g_s/.test(z.soldat)), 'Soldaten der Seite N');
    assert.ok(bw.every(z => jenseits(f, z) < jenseits(f, ln)), 'Bundeswehr kommt aus Südwesten');
    // Zielwahl: die Bundeswehr jagt Nils, die Seite N jagt Anna
    assert.ok(await bis(() => bw.some(z => z.ziel === n.sessionId) || bw.some(z => z.trupp?.ziel && Math.hypot(z.trupp.ziel.x - ln.x, z.trupp.ziel.z - ln.z) < 1), 6000), 'Bundeswehr-Trupp geht auf Nils los');
    assert.ok(!bw.some(z => z.ziel === a.sessionId) && !nn.some(z => z.ziel === n.sessionId), 'niemand jagt die eigene Seite');
    // Schüsse: Nils trifft keinen eigenen Soldaten, Anna schon; Spieler der anderen Seite sind ohne Eigenbeschuss treffbar
    const sammel = { x: ln.x, z: ln.z }, o = offenerPlatz(15); ln.x = o.x - 3; ln.z = o.z; ln.queue.length = 0;
    const soldat = nn[0]; soldat.x = ln.x + 6; soldat.z = ln.z; soldat.ebene = 0; ln.ebene = 0; ln.w.aktiv = 1; ln.w.plaetze[0].mag = 10; ln.unten = false; ln.aufT = 0;
    const lpVor = soldat.lp, auge = raum.welt.gelaende.hoeheAn(ln.x, ln.z, 0) + 1.5;
    schiessen(raum, n.sessionId, [ln.x, auge, ln.z, 1, 0, 0, 1, 0], () => 0.5); assert.equal(soldat.lp, lpVor, 'eigener Soldat bleibt heil');
    assert.equal(raum.einst.friendlyFire, false);
    la.x = ln.x + 5; la.z = ln.z; la.ebene = 0; la.lp = 100; la.schutzT = 0; la.suUnsterblich = false; la.queue.length = 0; ln.w.nachladenT = 0; ln.w.schussT = 0;
    await warte(400);
    const brust = raum.welt.gelaende.hoeheAn(la.x, la.z, 0) + 1.2, dy = brust - auge, dl = Math.hypot(5, dy);
    const r2 = schiessen(raum, n.sessionId, [ln.x, auge, ln.z, 5 / dl, dy / dl, 0, 1, 0], () => 0.5); assert.ok(la.lp < 100, 'Anna (andere Seite) getroffen: ' + la.lp + JSON.stringify(r2).slice(0, 300));
    // Neustart: Nils am Sammelpunkt jenseits der Linie
    raum.neustart(n.sessionId, ln); assert.ok(jenseits(f, ln) > 100 && Math.hypot(ln.x - sammel.x, ln.z - sammel.z) < 15, 'Neustart am Sammelpunkt jenseits');
  } finally { await s.gracefullyShutdown(false).catch(() => {}); }
});

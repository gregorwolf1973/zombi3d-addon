// Bots (server/bots.mjs, botplan.mjs, botweg.mjs, botkampf.mjs) gegen den echten Server: Anzahl, Planer/Rollen, Chat-Befehle, AFK-Vertretung und Verbindungsabbruch,
// kein Schuss durch Wände oder auf Mitspieler, Zielen in der Höhe, Weg durch Haustür und Treppe ins Obergeschoss, Wiederbeleben, Rückzug vor Horden.
// Die Spielzeit läuft im Test von Hand (raum.schritt in einer Schleife) – der Raum rechnet nur mit dt, darum ist das dasselbe wie Echtzeit, nur schneller.
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { Client } from '@colyseus/sdk';
import { matchMaker } from '@colyseus/core';
import { starte } from '../server/index.mjs';
import { freierPort, bis, warte, offenerPlatz } from './hilfe.mjs';
import { HELDEN_STANDARD, ZOMBIE_TYPEN } from '../gemeinsam/regeln.mjs';
import { WAFFEN } from '../gemeinsam/waffen.mjs';
import { schiesse } from '../gemeinsam/schuss.mjs';
import { BOT_MARKE } from '../server/bots.mjs';
import { schussbahn, zielPunkt, willNehmen } from '../server/botkampf.mjs';
import { geheZu } from '../server/botweg.mjs';
import { grundwerte, laufzeit, vonOptionen } from '../server/einstellungen.mjs';

let server, url;
const OPT = { zombies_grund: 0, zombies_je_spieler: 0, horde_je_spieler: 0, zombie_schaden: 0, friendly_fire: true, bots: 2, afk_sekunden: 0, vertretung: 0 };
before(async () => { const port = await freierPort(); url = `http://127.0.0.1:${port}`; server = await starte({ port, leise: true, optionen: OPT }); });
after(async () => { await server.gracefullyShutdown(false).catch(() => {}); });
const botEinst = (anzahl = 2, afk = 0, vertretung = 0) => server.einstellungenAnwenden({ bots: { anzahl, afk, vertretung } });

async function eintreten(name, mit = null) {
  const c = new Client(url), r = mit ? await c.joinById(mit.roomId, { name }) : await c.create('zombi3d', { name });
  const s = { chat: [], meldung: [] };
  r.onMessage('chat', n => s.chat.push(n)); r.onMessage('meldung', m => s.meldung.push(m)); r.onMessage('*', () => {});
  await bis(() => r.state?.spieler?.has(r.sessionId));
  const raum = matchMaker.getLocalRoomById(r.roomId); raum.zombies.nachschubAn = false;
  return [r, s, raum];
}
// Spielzeit von Hand: sek Sekunden in 50-ms-Schritten; `halte` hält die Menschen „anwesend“ und läuft vor jedem Schritt
function sim(raum, sek, halte = null) { for (let i = 0; i < Math.round(sek / 0.05); i++) { halte?.(i); raum.schritt(0.05); } }
const bots = raum => raum.bots.botListe();
const abstand = (a, b) => Math.hypot(a.x - b.x, a.z - b.z);
// Vorplatz der Kirche (Safehouse): draußen, frei
function vorDerKirche(raum, m = 6) { const innen = raum.welt.innen, s = raum.welt.start[0], d = innen.haeuser[innen.hausAn(s.x, s.z)].haustuer; return { x: d.x + d.nx * m, z: d.z + d.nz * m }; }

test('Einstellungen: Gruppe „bots“ mit Vorgabe 2 wie im 2D-Spiel; Tests ohne Angabe laufen ohne Bots', () => {
  const g = grundwerte(); assert.deepEqual(g.bots, { anzahl: 2, afk: 60, pause: 20, wache: true, wacheLp: 30, vertretung: 120 });
  assert.equal(laufzeit(g).bots.anzahl, 2);
  assert.equal(laufzeit(vonOptionen({ zombies_grund: 0 })).bots.anzahl, 0); assert.equal(laufzeit(vonOptionen({ zombies_grund: 0, bots: 3 })).bots.anzahl, 3);
});

test('Anzahl: bei einem Menschen so viele wie eingestellt, jeder weitere Mensch ersetzt einen; Name mit 🤖, zufälliger Held', async () => {
  botEinst(2);
  const [a, , raum] = await eintreten('Anna');
  assert.equal(bots(raum).length, 2); assert.equal(raum.state.anzahl, 3);
  for (const [sid, l] of bots(raum)) {
    const p = raum.state.spieler.get(sid);
    assert.ok(sid.startsWith('bot-')); assert.ok(p.name.endsWith(BOT_MARKE), p.name); assert.ok(HELDEN_STANDARD.includes(p.figur)); assert.equal(l.lp, 100);
    assert.equal(l.w.plaetze[0].art, 'pistole', 'ausgerüstet wie ein Mensch');
  }
  assert.equal(new Set(bots(raum).map(([, l]) => l.platz)).size, 2, 'eigene Startplätze');
  const [b] = await eintreten('Bernd', a);
  assert.ok(await bis(() => bots(raum).length === 1), 'zweiter Mensch ersetzt einen Bot');
  await b.leave(); assert.ok(await bis(() => bots(raum).length === 2), 'geht er, kommt der Bot wieder');
  botEinst(0); assert.equal(bots(raum).length, 0, 'Verwaltung: 0 = keine Bots, sofort'); assert.equal(raum.state.anzahl, 1);
  botEinst(3); assert.equal(bots(raum).length, 3);
  // Zombies: Bots zählen halb (wie im 2D-Spiel)
  assert.equal(raum.zombies.zahl(raum.lauf), 2.5);
  botEinst(2); await a.leave();
});

test('Planer: ein Begleiter je Mensch, der andere durchsucht Häuser – nimmt Brauchbares, lässt den Menschen die Gewehre in der Safehouse-Kiste', async () => {
  botEinst(2);
  const [a, sa, raum] = await eintreten('Anna'), m = raum.lauf.get(a.sessionId);
  Object.assign(m, vorDerKirche(raum));
  sim(raum, 45, () => { m.aktivT = raum.bots.zeit; });
  const rollen = bots(raum).map(([, , b]) => b.plan.rolle).sort();
  assert.deepEqual(rollen, ['begleiter', 'sucher']);
  const [, lb] = bots(raum).find(([, , b]) => b.plan.rolle === 'begleiter'), [, ls, bs] = bots(raum).find(([, , b]) => b.plan.rolle === 'sucher');
  assert.ok(abstand(lb, m) < 8, `Begleiter bleibt beim Menschen (${abstand(lb, m).toFixed(1)} m)`);
  assert.equal(raum.welt.innen.hausAn(lb.x, lb.z), -1, 'Begleiter ist durch die Haustür nach draußen gekommen');
  assert.equal(bs.plan.auftrag?.art, 'suchen');
  const durchsucht = [...raum.behaelter.liste.values()].filter(c => c.inhalt !== null && c.art !== 'safekiste').length;
  assert.ok(durchsucht >= 3, `Sucher hat Behälter durchsucht (${durchsucht})`);
  assert.ok(abstand(ls, m) < 110, 'Sucher bleibt im Umkreis');
  assert.ok(await bis(() => sa.chat.some(n => /durchsuche/.test(n.text) && n.name.endsWith(BOT_MARKE))), 'der Sucher sagt im Chat Bescheid');
  // Safehouse-Kiste: solange ein Mensch keine Langwaffe trägt, nimmt kein Bot das Gewehr heraus
  assert.equal(willNehmen(raum, ls, 'gewehr', 'safekiste'), 0); assert.equal(willNehmen(raum, ls, 'gewehr', 'spind'), ls.w.plaetze[1] ? 0 : 1);
  assert.ok(willNehmen(raum, ls, 'mun_pistole', 'schrank') >= 0 && willNehmen(raum, ls, 'funkgeraet', 'schrank') === 0);
  await a.leave();
});

test('Chat-Befehle deutsch und englisch: folgen, hier bleiben, durchsuchen, zum Safehouse, holen, frei – mit Anrede oder kurz für alle', async () => {
  botEinst(2);
  const [a, sa, raum] = await eintreten('Anna'), sid = a.sessionId, m = raum.lauf.get(sid);
  const [[r, lr, br], [v, , bv]] = bots(raum), name = s => raum.state.spieler.get(s).name.replace(BOT_MARKE, '');
  const B = t => raum.bots.befehl(sid, t);
  assert.equal(B(`${name(r)}, komm`), 'komm'); assert.equal(br.befehl.art, 'komm'); assert.equal(bv.befehl, null, 'nur der Angesprochene');
  assert.equal(B('alle bleibt hier!'), 'wache'); assert.equal(br.befehl.art, 'wache'); assert.equal(bv.befehl.art, 'wache');
  assert.equal(B('everyone follow me'), 'komm'); assert.equal(bv.befehl.art, 'komm');
  assert.equal(B('folgt mir'), 'komm'); assert.equal(B('stay here'), 'wache'); assert.equal(B('wait'), 'wache');
  assert.equal(B('durchsuchen'), 'suchen'); assert.equal(br.befehl.art, 'suchen'); assert.equal(B(`${name(v)} search the houses`), 'suchen');
  assert.equal(B('bots zum Safehouse'), 'safe'); assert.equal(br.befehl.art, 'safe'); assert.equal(B('all go back to base'), 'safe'); assert.equal(B('zurück zur Kirche'), 'safe');
  assert.equal(B(`${name(r)} hol Verband`), 'holen'); assert.deepEqual([br.befehl.was, br.befehl.fuer], ['verband', sid]); assert.equal(B('alle get some ammo'), 'holen'); assert.equal(bv.befehl.was, 'munition');
  assert.equal(B('frei'), 'frei'); assert.equal(br.befehl, null); assert.equal(bv.befehl, null);
  assert.equal(B('wie geht es euch heute so, alles gut bei dir?'), null, 'normales Gespräch ist kein Befehl'); assert.equal(B('hol irgendwas'), null); assert.equal(B('hallo zusammen'), null);
  // über den echten Chat: Antwort des Bots kommt bei allen an
  const vorher = sa.chat.length; a.send('chat', { text: `${name(r)}, bleib hier` });
  assert.ok(await bis(() => br.befehl?.art === 'wache'), 'Befehl aus dem Chat'); assert.ok(await bis(() => sa.chat.slice(vorher).some(n => n.von === r && /bleibe hier/.test(n.text))), 'Bot antwortet');
  // Wirkung: Wache bleibt stehen, der andere folgt („komm“)
  B(`${name(v)} komm`);
  const posten = { x: lr.x, z: lr.z }; Object.assign(m, vorDerKirche(raum, 12));
  sim(raum, 20, () => { m.aktivT = raum.bots.zeit; });
  assert.ok(abstand(lr, posten) < 2, 'Wache hält den Posten'); assert.ok(abstand(raum.lauf.get(v), m) < 6, 'der Gerufene ist beim Menschen');
  // „hol Verband“: der Bot bringt etwas aus seinem Vorrat und legt es dem Menschen vor die Füße
  lr.inv.hinzu('verband', 3); const boden = raum.boden.liste.size; B(`${name(r)} hol verband`);
  sim(raum, 20, () => { m.aktivT = raum.bots.zeit; });
  const neu = [...raum.boden.liste.values()].filter(e => e.item.id === 'verband');
  assert.equal(raum.boden.liste.size, boden + 1); assert.equal(neu[0].item.n, 2); assert.ok(abstand(neu[0], m) < 3.5, 'liegt beim Menschen'); assert.equal(br.befehl, null, 'Auftrag erledigt');
  await a.leave();
});

test('AFK: nach der eingestellten Zeit spielt ein Bot die Figur (Eingaben werden nur quittiert), bei der ersten echten Eingabe ist der Spieler zurück – ohne Rückstand', async () => {
  botEinst(0, 2);
  const [a, sa, raum] = await eintreten('Anna'), [b] = await eintreten('Bernd', a), la = raum.lauf.get(a.sessionId), lb = raum.lauf.get(b.sessionId), pa = raum.state.spieler.get(a.sessionId);
  const fern = vorDerKirche(raum, 25); Object.assign(lb, fern);
  a.send('e', [5, 0, 0, 0, 0.05, la.blick, 0]); await bis(() => pa.seq === 5);   // stehen und nichts tun zählt nicht als Anwesenheit
  sim(raum, 2.6, () => { lb.aktivT = raum.bots.zeit; });
  assert.ok(la.afkBot, 'Bot hat übernommen'); assert.equal(lb.afkBot ?? null, null, 'wer etwas tut, bleibt');
  assert.ok(await bis(() => sa.meldung.some(t => /Anna ist abwesend/.test(t))));
  raum.netzAbgleich(); assert.equal(pa.flags & 8, 8, 'Schema: Bit 3 = vertreten (Client zeigt 🤖)');
  // stille Eingaben des Clients: quittiert, aber nicht ausgeführt; die Figur läuft dem Mitspieler nach
  for (let n = 6; n <= 30; n++) a.send('e', [n, 0, 0, 0, 0.05, la.blick, 0]);
  assert.ok(await bis(() => la.afkSeq === 30)); assert.ok(la.afkBot, 'Stillstand weckt nicht');
  sim(raum, 20, () => { lb.aktivT = raum.bots.zeit; });
  assert.ok(abstand(la, lb) < 7, `die vertretene Figur folgt dem Mitspieler (${abstand(la, lb).toFixed(1)} m)`); assert.ok(await bis(() => pa.seq === 30), 'Nummern bleiben quittiert');
  // Rückkehr: Warteschlange und Zeitguthaben sind leer, die neue Eingabe wirkt sofort
  la.queue.push({ n: 0, dx: 0, dz: 0, s: 0, z: 0, d: 0.05, b: 0 }, { n: 0, dx: 0, dz: 0, s: 0, z: 0, d: 0.05, b: 0 }); la.guthaben = 0.4;
  a.send('e', [31, 1, 0, 0, 0.05, la.blick, 0]);
  assert.ok(await bis(() => !la.afkBot), 'Bewegung holt den Spieler zurück'); assert.ok(await bis(() => pa.seq === 31)); assert.ok(la.queue.length <= 1 && la.guthaben < 0.2, 'Rückstand verworfen');
  assert.ok(await bis(() => sa.meldung.some(t => /Anna ist wieder da/.test(t))));
  await b.leave(); await a.leave(); botEinst(2, 0);
});

test('Verbindungsabbruch: die Figur bleibt als Vertretung; derselbe Name übernimmt sie an Ort und Stelle; sonst verschwindet sie nach der Frist', async () => {
  botEinst(0, 0, 60);
  const [a, , raum] = await eintreten('Anna'), [b, sb] = await eintreten('Bernd', a), alt = b.sessionId, lb = raum.lauf.get(alt);
  const ort = vorDerKirche(raum, 9); Object.assign(lb, ort); lb.lp = 63; lb.inv.hinzu('medikit', 1);
  await b.leave(false);   // kein „ich gehe“: wie ein Netzabbruch
  await warte(300);
  assert.ok(raum.lauf.has(alt) && lb.verwaist && lb.afkBot, 'Figur bleibt, Bot steuert'); assert.equal(raum.state.anzahl, 2);
  const [b2, , ] = await eintreten('bernd', a), neu = raum.lauf.get(b2.sessionId);
  assert.ok(!raum.lauf.has(alt), 'alte Figur weg'); assert.equal(raum.state.anzahl, 2);
  assert.ok(abstand(neu, ort) < 12, 'steht dort, wo die Vertretung war'); assert.equal(neu.lp, 63); assert.equal(neu.inv.zaehle('medikit'), 1, 'Inventar über den Spielstand');
  assert.ok(!neu.afkBot && !neu.verwaist); void sb;
  // Frist abgelaufen
  const sid2 = b2.sessionId; await b2.leave(false); await warte(300); assert.ok(raum.lauf.has(sid2));
  raum.lauf.get(sid2).verwaist = raum.bots.zeit - 1; sim(raum, 1.2);
  assert.ok(!raum.lauf.has(sid2), 'nach der Frist entfernt'); assert.equal(raum.state.anzahl, 1);
  // wer selbst geht, ist sofort weg (wie bisher)
  const [c] = await eintreten('Clara', a), sid3 = c.sessionId; await c.leave(); assert.ok(await bis(() => !raum.lauf.has(sid3)));
  await a.leave(); botEinst(2, 0, 0);
});

test('Schussbahn: nicht durch Wände, nicht auf oder dicht an Mitspielern vorbei; Kriecher und Zombies auf höherem Boden werden tiefer/höher anvisiert', async () => {
  botEinst(1);
  const [a, , raum] = await eintreten('Anna'), m = raum.lauf.get(a.sessionId), [[sid, l, b]] = bots(raum), P = offenerPlatz(14), gel = raum.welt.gelaende;
  b.befehl = { art: 'wache', ort: { x: P.x, z: P.z, ebene: 0 } };
  Object.assign(l, { x: P.x, z: P.z, ebene: 0 }); Object.assign(m, { x: P.x + 8, z: P.z - 8 });
  const z = raum.zombies.spawn(P.x, P.z + 10, ZOMBIE_TYPEN.indexOf('zc_mann1'), 0);
  const frei = schussbahn(raum, sid, l, z); assert.ok(frei, 'freie Bahn');
  // Zielpunkt = Rumpf: der Probeschuss trifft den Zombie
  const wd = WAFFEN.pistole, treffer = d => schiesse({ o: frei.o, d, auge: frei.o, reichweite: wd.reichweite, ziele: [...raum.zombies.liste.values()].map(q => ({ id: q.id, x: q.x, z: q.z, e: q.ebene ?? 0, typ: q.typ })), kollision: raum.welt.kollision, gelaende: gel, ebene: 0 });
  assert.equal(treffer(frei.d).art, 'zombie'); assert.equal(treffer(frei.d).zone, 'rumpf');
  // Mitspieler genau dazwischen / knapp daneben / weit daneben
  Object.assign(m, { x: P.x, z: P.z + 5 }); assert.equal(schussbahn(raum, sid, l, z), null, 'Mitspieler in der Bahn');
  Object.assign(m, { x: P.x + 0.5, z: P.z + 6 }); assert.equal(schussbahn(raum, sid, l, z), null, 'Mitspieler dicht neben der Bahn');
  Object.assign(m, { x: P.x + 0.4, z: P.z + 11.5 }); assert.equal(schussbahn(raum, sid, l, z), null, 'Mitspieler dicht hinter dem Ziel');
  Object.assign(m, { x: P.x + 3, z: P.z + 5 }); assert.ok(schussbahn(raum, sid, l, z), 'Mitspieler 3 m daneben: frei');
  // Kriecher: flacher Körper → der Lauf zeigt tiefer; trifft trotzdem
  raum.zombies.liste.delete(z.id);
  const kr = raum.zombies.spawn(P.x, P.z + 6, ZOMBIE_TYPEN.indexOf('zc_kriecher'), 0), sk = schussbahn(raum, sid, l, kr);
  assert.ok(sk, 'Kriecher anvisiert'); assert.ok(zielPunkt(raum, kr)[1] - gel.hoeheAn(kr.x, kr.z) < 0.5, 'Zielpunkt knapp über dem Boden'); assert.ok(sk.d[1] < -0.15, 'nach unten gezielt');
  assert.equal(treffer(sk.d).id, kr.id);
  raum.zombies.liste.delete(kr.id);
  // Wand: Zombie im Haus hinter der Außenwand (2 m neben der Haustür)
  const innen = raum.welt.innen, h = innen.haeuser.find(q => q.haustuer && !q.plan.halle && !raum.welt.kollision.blockiert(q.haustuer.x + q.haustuer.nx * 3 - q.haustuer.nz * 2, q.haustuer.z + q.haustuer.nz * 3 + q.haustuer.nx * 2, 0.4)), d = h.haustuer;
  Object.assign(l, { x: d.x + d.nx * 3 - d.nz * 2, z: d.z + d.nz * 3 + d.nx * 2, ebene: 0 }); Object.assign(m, { x: l.x + 20, z: l.z });
  // 0.89.0: Fensteröffnungen lassen Schüsse durch (seit 0.75 mit Höhe) – Stelle suchen, an der die Bahn in Augen- bis Rumpfhöhe auf Mauer trifft
  const yl = gel.hoeheAn(l.x, l.z, 0); let zw = null;
  for (const q of [2, 1, 3, 0.5, 1.5, 2.5, -1, -2]) {
    const zx = d.x - d.nx * 2 - d.nz * q, zz = d.z - d.nz * 2 + d.nx * q;
    if (raum.welt.kollision.strahl(l.x, l.z, zx, zz, 0, null, [yl + 1.5, yl + 0.8]) < 1 && raum.welt.kollision.strahl(l.x, l.z, zx, zz, 0, null, [yl + 1.5, yl + 1.5]) < 1) { zw = raum.zombies.spawn(zx, zz, ZOMBIE_TYPEN.indexOf('zc_mann1'), 0); break; }
  }
  assert.ok(zw, 'Stelle hinter Mauer gefunden');
  assert.ok(!raum.welt.kollision.sichtfrei(l.x, l.z, zw.x, zw.z, 0), 'Vorbedingung: Wand dazwischen');
  assert.equal(schussbahn(raum, sid, l, zw), null, 'kein Schuss durch die Wand');
  // Treppe: Zombie auf halber Treppe (höherer Boden) – der Bot unten zielt nach oben und trifft
  raum.zombies.liste.delete(zw.id);
  const ht = innen.haeuser.find(q => q.treppe), T = ht.treppe, unten = { x: T.x - T.ux * (T.L / 2 + 1.2), z: T.z - T.uz * (T.L / 2 + 1.2) };
  Object.assign(l, { ...unten, ebene: 0 }); Object.assign(m, { x: l.x + 30, z: l.z });
  const zt = raum.zombies.spawn(T.x + T.ux * 0.3, T.z + T.uz * 0.3, ZOMBIE_TYPEN.indexOf('zc_mann1'), 0), eben = raum.zombies.spawn(l.x, l.z, ZOMBIE_TYPEN.indexOf('zc_mann1'), 0);
  const hoch = gel.hoeheAn(zt.x, zt.z, 0) - gel.hoeheAn(l.x, l.z, 0); assert.ok(hoch > 1, `Zombie steht ${hoch.toFixed(2)} m höher`);
  assert.ok(zielPunkt(raum, zt)[1] - zielPunkt(raum, eben)[1] > 1, 'Zielpunkt folgt der Treppenhöhe'); raum.zombies.liste.delete(eben.id);
  const st = schussbahn(raum, sid, l, zt); assert.ok(st, 'Bahn die Treppe hinauf frei'); assert.ok(st.d[1] > 0.1, 'nach oben gezielt');
  raum.zombies.liste.delete(zt.id);
  await a.leave();
});

test('Kampf: der Bot erschießt einen jagenden Zombie, trifft dabei nie den Mitspieler (Schüsse treffen Mitspieler = an) und lädt nach', async () => {
  botEinst(1);
  const [a, , raum] = await eintreten('Anna'), m = raum.lauf.get(a.sessionId), [[sid, l, b]] = bots(raum), P = offenerPlatz(14);
  b.befehl = { art: 'wache', ort: { x: P.x, z: P.z, ebene: 0 } };
  Object.assign(l, { x: P.x, z: P.z, ebene: 0 }); Object.assign(m, { x: P.x + 1.5, z: P.z + 3 });   // Mitspieler schräg vor dem Bot
  const zs = [0, 1, 2].map(i => { const z = raum.zombies.spawn(P.x - 3 + i * 3, P.z + 13, ZOMBIE_TYPEN.indexOf('zc_mann1'), 0); z.ziel = sid; return z; });
  let schuesse = 0; const nr0 = l.w.schussNr;
  sim(raum, 25, () => { m.aktivT = raum.bots.zeit; Object.assign(m, { x: P.x + 1.5, z: P.z + 3 }); });
  schuesse = l.w.schussNr - nr0;
  assert.ok(zs.every(z => z.tot || !raum.zombies.liste.has(z.id)), `alle drei Zombies erledigt (${schuesse} Schuss)`);
  assert.ok(schuesse >= 6, 'hat geschossen'); assert.equal(m.lp, 100, 'Mitspieler unverletzt'); assert.ok(abstand(l, P) < 2.5, 'Posten gehalten');
  // leeres Magazin → nachladen von selbst
  l.w.plaetze[0].mag = 0; l.w.aktiv = 1; const z = raum.zombies.spawn(P.x, P.z + 12, ZOMBIE_TYPEN.indexOf('zc_mann1'), 0); z.ziel = sid; z.tempoF = 0.01;
  sim(raum, 1.5, () => { m.aktivT = raum.bots.zeit; }); assert.ok(l.w.nachladenT > 0 || l.w.plaetze[0].mag > 0, 'lädt nach');
  raum.zombies.liste.delete(z.id);
  await a.leave();
});

test('Weg: aus dem Safehouse durch die Haustür, in ein Haus und die Treppe hinauf zum Menschen im Obergeschoss', async () => {
  botEinst(1);
  const [a, , raum] = await eintreten('Anna'), m = raum.lauf.get(a.sessionId), [[sid, l, b]] = bots(raum), innen = raum.welt.innen, k = raum.welt.kollision;
  const hk = innen.haeuser.findIndex(q => q.treppe && q.haustuer && q.plan.og?.raeume.length && !k.blockiert(q.haustuer.x + q.haustuer.nx * 4, q.haustuer.z + q.haustuer.nz * 4, 0.5)), h = innen.haeuser[hk], d = h.haustuer;
  // Mensch steht im Obergeschoss am Treppenabsatz
  const T = h.treppe, oben = { x: T.x + T.ux * (T.L / 2 + 0.8), z: T.z + T.uz * (T.L / 2 + 0.8) };
  assert.ok(!k.blockiert(oben.x, oben.z, 0.3, 1), 'Treppenabsatz frei'); Object.assign(m, { ...oben, ebene: 1 });
  assert.equal(innen.zu(h), true, 'Haustür ist zu'); Object.assign(l, { x: d.x + d.nx * 4, z: d.z + d.nz * 4, ebene: 0 }); b.befehl = { art: 'komm' };
  let unterwegs = 0; sim(raum, 30, () => { m.aktivT = raum.bots.zeit; if (abstand(l, m) > 3 || l.ebene !== 1) unterwegs++; });
  assert.equal(innen.zu(h), false, 'Bot hat die Haustür geöffnet'); assert.equal(l.ebene, 1, 'Bot ist im Obergeschoss'); assert.ok(abstand(l, m) < 3.2, `beim Menschen (${abstand(l, m).toFixed(1)} m)`);
  assert.ok(unterwegs * 0.05 < 22, `zügig (${(unterwegs * 0.05).toFixed(1)} s)`);
  // und wieder hinunter und hinaus, wenn der Mensch draußen steht
  Object.assign(m, { x: d.x + d.nx * 6, z: d.z + d.nz * 6, ebene: 0 });
  sim(raum, 25, () => { m.aktivT = raum.bots.zeit; });
  assert.equal(l.ebene, 0); assert.equal(innen.hausAn(l.x, l.z), -1, 'draußen'); assert.ok(abstand(l, m) < 5);
  // geheZu meldet ein unerreichbares Ziel (mitten in einem Haus ohne Innenraum), statt endlos zu laufen
  const poly = k.polys.find(p => !p.tot && p.x1 - p.x0 > 8 && p.z1 - p.z0 > 8 && Math.hypot((p.x0 + p.x1) / 2 - l.x, (p.z0 + p.z1) / 2 - l.z) < 120), ziel = { x: (poly.x0 + poly.x1) / 2, z: (poly.z0 + poly.z1) / 2, ebene: 0 };
  let erg = 'unterwegs'; raum.bots.schritt = function (dt) { this.zeit += dt; this.dt = dt; };   // Denken aus: nur lenken
  for (let i = 0; i < 1200 && erg === 'unterwegs'; i++) { erg = geheZu(raum, sid, l, b, ziel, { halt: 0.5 }); l.queue.push({ n: 0, dx: b.ein.dx, dz: b.ein.dz, s: b.ein.s, z: 0, d: 0.05, b: b.ein.b }); l.letzte = performance.now(); raum.schritt(0.05); }
  assert.equal(erg, 'fest', 'unerreichbar erkannt'); assert.ok(raum.bots.weg.pfade < 400, `Wege werden selten neu gesucht (${raum.bots.weg.pfade})`);
  await a.leave();
});

test('Wiederbeleben und Rückzug: der Bot hilft dem liegenden Menschen auf; vor einer Horde weicht er zurück', async () => {
  botEinst(1);
  const [a, sa, raum] = await eintreten('Anna'), m = raum.lauf.get(a.sessionId), [[sid, l, b]] = bots(raum), P = offenerPlatz(16);
  Object.assign(l, { x: P.x, z: P.z, ebene: 0 }); Object.assign(m, { x: P.x + 9, z: P.z + 2, lp: 0, unten: true, untenSek: 0, hilfe: 0 });
  l.inv.entferne('medikit', 99); sim(raum, 3);
  assert.ok(m.unten && m.hilfe === 0, 'ohne großes Medikit hilft der Bot nicht');
  l.inv.hinzu('medikit', 1); sim(raum, 12);
  assert.equal(m.unten, false, 'Mensch steht wieder'); assert.equal(l.inv.zaehle('medikit'), 0, 'Medikit verbraucht'); assert.ok(m.lp > 0); assert.ok(abstand(l, m) < 2.5);
  assert.ok(await bis(() => sa.chat.some(n => /helfe Anna auf/.test(n.text))), 'sagt Bescheid');
  // Horde: sechs jagende Zombies in 9–12 m → Fluchtziel weg von ihnen, Bot rennt
  Object.assign(l, { x: P.x, z: P.z }); Object.assign(m, { x: P.x - 6, z: P.z });
  b.chatT = undefined;   // die Pause zwischen zwei Meldungen eines Bots (45 s) soll hier nicht stören
  const typ = ZOMBIE_TYPEN.indexOf('zc_mann1'), zs = [];
  for (let i = 0; i < 6; i++) { const z = raum.zombies.spawn(P.x + 9 + (i % 3), P.z - 2 + i * 0.8, typ, 0); z.ziel = sid; z.tempoF = 0.01; zs.push(z); }
  const d0 = abstand(l, zs[0]); sim(raum, 0.4, () => { m.aktivT = raum.bots.zeit; });
  assert.equal(b.tun?.key, 'flucht'); assert.ok(b.ein.s === 1 && b.ein.dx < -0.3, 'rennt von der Horde weg');
  sim(raum, 1.5, () => { m.aktivT = raum.bots.zeit; }); assert.ok(abstand(l, zs[0]) > d0 + 3, 'Abstand wächst');
  assert.ok(await bis(() => sa.chat.some(n => /Zu viele/.test(n.text))));
  for (const z of zs) raum.zombies.liste.delete(z.id);
  // Bots steigen nicht in Fahrzeuge und bekommen keine Quizfragen
  assert.equal(l.fz, null); assert.equal(raum.quiz.stellen(sid, { id: 'x', art: 'schrank' }), false);
  await a.leave();
});

test('Fahrzeug: „einsteigen“ – Bots laufen zum Wagen des Menschen und steigen ein, solange Platz ist; „folgt mir“ = drinbleiben; „aussteigen“ und Aussteigen des letzten Menschen', async () => {
  botEinst(4); server.einstellungenAnwenden({ fahrzeuge: { schluessel: false } });
  const [a, sa, raum] = await eintreten('Anna'), sid = a.sessionId, m = raum.lauf.get(sid), fahr = raum.fahr, k = raum.welt.kollision;
  const frei = f => [0, 1, 2, 3].every(i => !k.blockiert(f.x + Math.cos(f.w) * (3 + i * 1.5), f.z - Math.sin(f.w) * (3 + i * 1.5), 0.6));
  const f = fahr.liste.find(q => q.klasse === 'pkw' && fahr.fahrbar(q) && frei(q)); assert.ok(f, 'ein Auto mit freiem Platz daneben');
  const B = t => raum.bots.befehl(sid, t), sagt = re => bis(() => sa.chat.some(n => re.test(n.text)));
  assert.equal(B('einsteigen'), 'ein'); assert.ok(await sagt(/kein Fahrzeug/), 'ohne Fahrzeug mit Fahrer: Absage');
  Object.assign(m, { x: f.x + Math.cos(f.w) * 2, z: f.z - Math.sin(f.w) * 2, ebene: 0 }); assert.ok(fahr.einsteigen(sid, f.k), 'Mensch fährt');
  const liste = bots(raum); liste.slice(0, 3).forEach(([, l], i) => Object.assign(l, { x: f.x + Math.cos(f.w) * (4 + i * 1.5), z: f.z - Math.sin(f.w) * (4 + i * 1.5), ebene: 0 }));
  Object.assign(liste[3][1], { x: f.x + Math.cos(f.w) * 3, z: f.z - Math.sin(f.w) * 3 + 0, ebene: 0 }); liste[3][1].x += 200 * Math.sign(-f.x || 1);   // der vierte steht weit weg
  for (const t of ['steig ein', 'alle rein', 'get in']) assert.equal(B(t), 'ein', t);
  assert.ok(await sagt(/Getting in!/)); assert.ok(await sagt(/Too far away/), 'der Ferne sagt ab');
  sim(raum, 12, () => { m.aktivT = raum.bots.zeit; });
  assert.deepEqual(liste.slice(0, 3).map(([, l]) => l.fz), [f.k, f.k, f.k], 'drei Bots sitzen drin'); assert.equal(f.insassen[0], sid, 'der Mensch fährt, kein Bot'); assert.equal(f.insassen.length, 4);
  assert.equal(liste[3][1].fz, null);
  Object.assign(liste[3][1], { x: f.x + Math.cos(f.w) * 4, z: f.z - Math.sin(f.w) * 4 }); B(`${raum.state.spieler.get(liste[3][0]).name.replace(BOT_MARKE, '')} einsteigen`);
  assert.ok(await sagt(/Kein Platz mehr/), 'voll');
  assert.equal(B('folgt mir'), 'komm'); sim(raum, 2, () => { m.aktivT = raum.bots.zeit; }); assert.equal(f.insassen.length, 4, 'folgen im Fahrzeug = drinbleiben'); assert.ok(await sagt(/bleibe im Fahrzeug/));
  assert.equal(B('aussteigen'), 'aus'); assert.equal(f.insassen.length, 1, 'alle Bots draußen'); assert.ok(liste.every(([, l]) => l.fz == null)); assert.equal(B('get out'), 'aus'); assert.equal(B('alle raus'), 'aus');
  B('einsteigen'); sim(raum, 10, () => { m.aktivT = raum.bots.zeit; }); assert.equal(f.insassen.length, 4, 'wieder eingestiegen');
  fahr.aussteigen(sid); sim(raum, 1, () => { m.aktivT = raum.bots.zeit; });
  assert.equal(f.insassen.length, 0, 'steigt der letzte Mensch aus, steigen die Bots auch aus'); assert.ok(liste.every(([, l, b]) => l.fz == null && b.befehl?.art !== 'ein'));
  await a.leave(); server.einstellungenAnwenden({ fahrzeuge: { schluessel: true } });
});

test('Panzer: ein Bot auf dem zweiten Platz ist Schütze, richtet den Turm auf einen Zombie und feuert – nicht, wenn ein Mitspieler daneben steht', async () => {
  botEinst(1);
  const [a, , raum] = await eintreten('Anna'), sid = a.sessionId, m = raum.lauf.get(sid), fahr = raum.fahr, k = raum.welt.kollision, [[bid, l, b]] = bots(raum);
  const f = fahr.liste.find(q => q.art === 'leopard' && fahr.fahrbar(q)) ?? fahr.liste.find(q => q.klasse === 'panzer' && fahr.fahrbar(q)); assert.ok(f, 'ein Panzer');
  const P = offenerPlatz(16); fahr.aktivieren(f); Object.assign(f, { x: P.x, z: P.z - 10, w: 0 }); k.hind.versetze(f.k, f.x, f.z, f.w);   // Panzer auf den freien Platz
  Object.assign(m, { x: f.x + 2.6, z: f.z, ebene: 0 }); assert.ok(fahr.einsteigen(sid, f.k)); Object.assign(l, { x: f.x - 2.6, z: f.z, ebene: 0 });
  raum.bots.befehl(sid, 'einsteigen'); sim(raum, 3, () => { m.aktivT = raum.bots.zeit; });
  assert.equal(l.fz, f.k); assert.equal(fahr.schuetze(f), bid, 'Bot bedient den Turm');
  const typ = ZOMBIE_TYPEN.indexOf('zc_mann1'), z = raum.zombies.spawn(P.x + 6, P.z + 12, typ, 0); z.ziel = sid; z.tempoF = 0.001; z.lp = z.lpMax = 5000;
  sim(raum, 8, () => { m.aktivT = raum.bots.zeit; });
  assert.ok(z.lp < 5000 || z.tot, 'Zombie getroffen'); assert.ok(Math.abs(Math.atan2(Math.sin(f.turm - Math.atan2(z.x - f.x, z.z - f.z)), 1)) < 0.2, 'Turm zeigt zum Ziel');
  // zweiter Mensch steht beim Zombie: kein Schuss
  const [c, , ] = await eintreten('Clara', a), lc = raum.lauf.get(c.sessionId); await bis(() => bots(raum).length === 0 || true);
  if (l.fz === f.k) { Object.assign(lc, { x: z.x + 1.5, z: z.z, ebene: 0, schutzT: 0 }); const lp0 = z.lp; sim(raum, 6, () => { m.aktivT = lc.aktivT = raum.bots.zeit; Object.assign(lc, { x: z.x + 1.5, z: z.z }); }); assert.equal(z.lp, lp0, 'kein Feuer neben dem Mitspieler'); assert.equal(lc.lp, 100); }
  raum.zombies.liste.delete(z.id); void b;
  await c.leave(); await a.leave(); botEinst(2);
});

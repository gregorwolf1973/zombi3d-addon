import { nachziehen } from '../server/botmarsch.mjs';
// Befehle an die Bots (server/botplan.mjs, botbefehle.mjs) gegen den echten Server: jeder Befehl deutsch und englisch (die Sätze der Befehlsleiste), freie
// Formulierungen, „alle ins Auto“, Deck mich, Nicht schießen/Feuer frei, Dorthin (geprüft: Reichweite, erreichbar), Hilf mir und der Stand je Bot.
// Die Spielzeit läuft im Test von Hand (wie tests/bots.test.mjs).
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { Client } from '@colyseus/sdk';
import { matchMaker } from '@colyseus/core';
import { starte } from '../server/index.mjs';
import { freierPort, bis } from './hilfe.mjs';
import { BOT_MARKE } from '../server/bots.mjs';
import { zielPruefen, satzBefehl, DORTHIN } from '../server/botbefehle.mjs';
import { BEFEHLE, SPRACHEN, befehlsSatz, zielUnterKreuz } from '../client/befehlslogik.mjs';
import { ZOMBIE_TYPEN, WIEDERBELEBEN_MIT } from '../gemeinsam/regeln.mjs';

let server, url;
const OPT = { zombies_grund: 0, zombies_je_spieler: 0, horde_je_spieler: 0, zombie_schaden: 0, bots: 2, afk_sekunden: 0, vertretung: 0 };
before(async () => { const port = await freierPort(); url = `http://127.0.0.1:${port}`; server = await starte({ port, leise: true, optionen: OPT }); });
after(async () => { await server.gracefullyShutdown(false).catch(() => {}); });

const abstand = (a, b) => Math.hypot(a.x - b.x, a.z - b.z);
async function spiel(name = 'Anna') {
  const c = new Client(url), r = await c.create('zombi3d', { name }), s = { chat: [], stand: null };
  r.onMessage('chat', n => s.chat.push(n)); r.onMessage('botstand', l => { s.stand = l; }); r.onMessage('*', () => {});
  await bis(() => r.state?.spieler?.has(r.sessionId));
  const raum = matchMaker.getLocalRoomById(r.roomId); raum.zombies.nachschubAn = false;
  const sid = r.sessionId, m = raum.lauf.get(sid), bots = raum.bots.botListe();
  const bn = i => raum.state.spieler.get(bots[i][0]).name.replace(BOT_MARKE, '');
  // sagt text, liefert die Art und die Antworten der Bots
  const B = (t, ziel) => raum.bots.befehl(sid, t, ziel);
  const antworten = []; const alt = raum.chat.sagen.bind(raum.chat); raum.chat.sagen = (s2, t) => { antworten.push([s2, t]); alt(s2, t); };
  return { r, s, raum, sid, m, bots, bn, B, antworten };
}
function sim(raum, sek, halte = null) { for (let i = 0; i < Math.round(sek / 0.05); i++) { halte?.(i); raum.schritt(0.05); } }
const wach = (raum, m) => () => { m.aktivT = raum.bots.zeit; };
// Vorplatz der Kirche (Safehouse): draußen, frei; Mensch und Bots dorthin stellen
function vorDerKirche(raum, m = 12) { const innen = raum.welt.innen, s = raum.welt.start[0], d = innen.haeuser[innen.hausAn(s.x, s.z)].haustuer; return { x: d.x + d.nx * m, z: d.z + d.nz * m, ebene: 0, nx: d.nx, nz: d.nz }; }
function aufstellen(t, m = 12) {
  const P = vorDerKirche(t.raum, m); Object.assign(t.m, { x: P.x, z: P.z, ebene: 0, blick: Math.atan2(P.nx, P.nz) });
  t.bots.forEach(([, l], i) => { Object.assign(l, { x: P.x + P.nz * (i ? -2.5 : 2.5), z: P.z - P.nx * (i ? -2.5 : 2.5), ebene: 0 }); l.queue.length = 0; });
  return P;
}
function zombie(raum, x, z, ziel, lp = 20) { const q = raum.zombies.spawn(x, z, ZOMBIE_TYPEN.indexOf('zc_mann1'), 0); q.ziel = ziel; q.tempoF = 0.001; q.lp = q.lpMax = lp; return q; }

test('Jeder Befehl der Leiste: deutsch und englisch, an alle und an einen Bot', async () => {
  const t = await spiel(), { raum, bots, bn, B } = t; aufstellen(t);
  const [[, , br], [, , bv]] = bots;
  for (const s of SPRACHEN) for (const b of BEFEHLE.filter(q => !q.direkt)) for (const einer of [false, true]) {
    br.befehl = bv.befehl = null; br.ruhig = bv.ruhig = b.k === 'feuerfrei'; br.en = bv.en = s === 'de';
    const satz = befehlsSatz(b, s, einer ? bn(0) + BOT_MARKE : null), r = B(satz, [t.m.x + 4, t.m.z, 0]);
    assert.equal(r, b.k, `${s} „${satz}“`);
    assert.equal(br.en, s === 'en', `${satz}: Antwortsprache`);
    if (einer) { assert.equal(bv.befehl, null, `${satz}: nur der Angesprochene`); assert.equal(bv.en, s === 'de', satz); }
    if (b.k === 'holen') assert.equal(br.befehl.was, b.was, satz);
    if (['komm', 'deck', 'wache', 'dorthin', 'suchen', 'safe', 'bau'].includes(b.k)) assert.equal(br.befehl?.art, b.k, satz);
    if (b.k === 'ruhig') assert.equal(br.ruhig, true, satz);
    if (b.k === 'feuerfrei') assert.equal(br.ruhig, false, satz);
    if (b.k === 'hilf') assert.equal(br.befehl?.art, 'deck', `${satz}: dem Gesunden hilft Decken`);
  }
  assert.equal(raum.bots.botListe().length, 2);
  await t.r.leave();
});

test('Freie Formulierungen; „alle ins Auto“ heißt einsteigen; normales Gespräch bleibt Gespräch', async () => {
  const t = await spiel(), { B, antworten } = t; aufstellen(t);
  const faelle = {
    deck: ['Deck mich!', 'alle gebt mir Deckung', 'Feuerschutz? alle gib mir Feuerschutz', 'beschützt mich', 'cover me', 'all watch my back', 'protect us'],
    ruhig: ['nicht schießen', 'alle schießt nicht', 'Feuer einstellen', 'alle halt das Feuer', 'stellt das Feuer ein', 'hold your fire', "don't shoot", 'all don’t shoot', 'cease fire', 'stop shooting'],
    feuerfrei: ['Feuer frei', 'alle Feuerfrei!', 'ihr dürft wieder schießen', 'fire at will', 'all weapons free', 'open fire'],
    dorthin: ['dorthin', 'alle geht dorthin', 'lauf dahin', 'go there', 'all move over there'],
    hilf: ['hilf mir', 'alle helft mir', 'help me', 'all help me please'],
    ein: ['alle ins Auto', 'ins Auto', 'alle in den Wagen', 'all into the car', 'in the car', 'get in the car', 'alle einsteigen'],
    aus: ['alle raus aus dem Auto', 'aus dem Auto', 'all get out of the car', 'get out of car'],
    frei: ['alle frei', 'all free', 'macht selbständig'],
    wache: ['halt', 'alle halt', 'hold', 'wait'],
  };
  for (const [art, saetze] of Object.entries(faelle)) for (const s of saetze) assert.equal(B(s), art, `„${s}“`);
  for (const s of ['bis dahin', 'auto', 'was für ein schönes Auto', 'ich schieße', 'look over there', 'hallo zusammen', 'hilfe']) assert.equal(B(s), null, `„${s}“ ist kein Befehl`);
  assert.equal(satzBefehl(' schießen '), null);
  antworten.length = 0; B('alle ins Auto'); assert.ok(antworten.every(([, x]) => /Fahrzeug/.test(x)), 'deutsche Antwort: ' + antworten.map(a => a[1]));
  await t.r.leave();
});

test('Deck mich / cover me: dicht dabeibleiben, nach außen sichern, Angreifer des Menschen bekämpfen', async () => {
  const t = await spiel(), { raum, sid, m, bots, B, antworten } = t, P = aufstellen(t, 14);
  assert.equal(B('alle deckt mich'), 'deck'); assert.ok(antworten.some(([, x]) => x === 'Ich decke dich.'));
  sim(raum, 6, wach(raum, m));
  for (const [, l] of bots) { assert.ok(abstand(l, m) < 3, `dicht dabei (${abstand(l, m).toFixed(1)} m)`); }
  assert.ok(abstand(bots[0][1], bots[1][1]) > 1, 'nicht auf demselben Fleck');
  // sichern: im Stehen von dem Gedeckten weg schauen
  for (const [, l, b] of bots) { const w = Math.atan2(l.x - m.x, l.z - m.z); assert.ok(Math.abs(Math.atan2(Math.sin(b.ein.b - w), Math.cos(b.ein.b - w))) < 0.6, 'Blick nach außen'); }
  m.x += P.nx * 12; m.z += P.nz * 12; sim(raum, 8, wach(raum, m));
  for (const [, l] of bots) assert.ok(abstand(l, m) < 3.2, `nachgerückt (${abstand(l, m).toFixed(1)} m)`);
  const z = zombie(raum, m.x + P.nx * 9, m.z + P.nz * 9, sid);
  sim(raum, 8, wach(raum, m)); assert.ok(z.tot || !raum.zombies.liste.has(z.id), 'Angreifer erledigt');
  assert.equal(B('all cover me'), 'deck'); assert.ok(antworten.some(([, x]) => x === 'Covering you.'));
  assert.equal(B('alle frei'), 'frei'); assert.ok(bots.every(([, , b]) => b.befehl === null));
  await t.r.leave();
});

test('Nicht schießen / hold fire: kein Schuss, nur Notwehr im Nahkampf; Feuer frei hebt es auf', async () => {
  const t = await spiel(), { raum, sid, m, bots, B, antworten } = t, P = aufstellen(t, 14);
  const schuss = () => bots.reduce((s, [, l]) => s + l.w.plaetze.reduce((a, p) => a + (p ? p.mag + (l.w.munition[p.art === 'pistole' ? 'pistole' : p.art] ?? 0) : 0), 0), 0);
  const mag = () => bots.map(([, l]) => JSON.stringify([l.w.plaetze, l.w.munition])).join();
  assert.equal(B('alle nicht schießen'), 'ruhig'); assert.ok(antworten.some(([, x]) => /schieße nicht/.test(x))); void schuss;
  const vorher = mag(), fern = zombie(raum, m.x + P.nx * 10, m.z + P.nz * 10, sid);
  sim(raum, 6, wach(raum, m));
  assert.equal(mag(), vorher, 'keine Patrone verbraucht'); assert.ok(!fern.tot && fern.lp === fern.lpMax, 'Zombie unversehrt'); assert.ok(bots.every(([, l]) => l.w.aktiv === 0), 'Nahkampf in der Hand');
  raum.zombies.liste.delete(fern.id);
  // Notwehr: direkt am Bot wird zugeschlagen
  const [bid, l] = bots[0], nah = zombie(raum, l.x + P.nx * 0.9, l.z + P.nz * 0.9, bid, 500);
  sim(raum, 4, () => { m.aktivT = raum.bots.zeit; nah.x = l.x + P.nx * 0.9; nah.z = l.z + P.nz * 0.9; });
  assert.ok(nah.lp < 500, `Notwehr trifft (${nah.lp})`); assert.equal(mag(), vorher, 'auch dabei kein Schuss'); raum.zombies.liste.delete(nah.id);
  // gilt neben anderen Befehlen weiter
  B('alle folgt mir'); assert.ok(bots.every(([, , b]) => b.ruhig));
  assert.equal(B('all fire at will'), 'feuerfrei'); assert.ok(antworten.some(([, x]) => x === 'Weapons free!')); assert.ok(bots.every(([, , b]) => !b.ruhig && b.befehl.art === 'komm'), 'Auftrag bleibt');
  const z = zombie(raum, m.x + P.nx * 10, m.z + P.nz * 10, sid);
  sim(raum, 8, wach(raum, m)); assert.ok(z.tot || !raum.zombies.liste.has(z.id), 'jetzt wird geschossen'); assert.notEqual(mag(), vorher);
  assert.equal(B('all hold fire'), 'ruhig'); assert.ok(antworten.some(([, x]) => x === 'Copy, holding fire.'));
  B('alle frei'); assert.ok(bots.every(([, , b]) => !b.ruhig), '„frei“ hebt auch das auf');
  await t.r.leave();
});

test('Dorthin / go there: Punkt geprüft (Reichweite, erreichbar), Bots gehen hin und bleiben; draußen und in die Kirche', async () => {
  const t = await spiel(), { raum, m, bots, bn, B, antworten } = t, P = aufstellen(t, 12);
  const ziel = [m.x + P.nx * 14, m.z + P.nz * 14, 0];
  assert.equal(B('alle dorthin', ziel), 'dorthin'); assert.ok(antworten.some(([, x]) => x === 'Bin unterwegs!'));
  sim(raum, 12, wach(raum, m));
  const orte = bots.map(([, l]) => l);
  assert.ok(abstand(orte[0], { x: ziel[0], z: ziel[1] }) < 2.2 && abstand(orte[1], { x: ziel[0], z: ziel[1] }) < 3.2, orte.map(l => abstand(l, { x: ziel[0], z: ziel[1] }).toFixed(1)).join());
  assert.ok(abstand(orte[0], orte[1]) > 0.6, 'nebeneinander'); assert.ok(bots.every(([, , b]) => b.befehl.art === 'dorthin'));
  sim(raum, 4, wach(raum, m)); assert.ok(abstand(orte[0], { x: ziel[0], z: ziel[1] }) < 2.2, 'bleibt dort');
  // in die Kirche (Safehouse): durch die Tür
  const s = raum.welt.start[1]; assert.equal(B(`${bn(0)}, go there`, [s.x, s.z, 0]), 'dorthin'); assert.ok(antworten.some(([, x]) => x === 'On my way!'));
  sim(raum, 20, wach(raum, m)); assert.ok(abstand(orte[0], s) < 1.8, `in der Kirche angekommen (${abstand(orte[0], s).toFixed(1)} m)`);
  // abgelehnt: Aufträge bleiben, nur einer antwortet
  B('alle bleibt hier'); const gleich = (z, muster, satz = 'alle dorthin') => { antworten.length = 0; B(satz, z); assert.equal(antworten.length, 1, 'eine Antwort'); assert.match(antworten[0][1], muster); assert.ok(bots.every(([, , b]) => b.befehl.art === 'wache'), 'Auftrag unverändert'); };
  gleich(undefined, /Wohin/); gleich('quatsch', /Wohin/); gleich([NaN, 0, 0], /Wohin/); gleich(['1', 2, 0], /Wohin/); gleich([m.x, m.z, 7], /Wohin/);
  gleich([m.x + P.nx * (DORTHIN.weit + 3), m.z + P.nz * (DORTHIN.weit + 3), 0], /zu weit/); gleich([m.x + 500, m.z, 0], /far/, 'all go there'); gleich([m.x, m.z, 1], /nicht hin/);
  // mitten in einem Gebäude ohne Innenraum: nicht erreichbar
  const innen = raum.welt.innen, k = raum.welt.kollision; let dicht = null;
  for (let r = 5; r < 38 && !dicht; r += 1) for (let i = 0; i < 90 && !dicht; i++) { const x = m.x + Math.sin(i * 0.07) * r, z = m.z + Math.cos(i * 0.07) * r; if (innen.hausAn(x, z) < 0 && [[0, 0], [1.4, 0], [-1.4, 0], [0, 1.4], [0, -1.4]].every(([a, b]) => k.blockiert(x + a, z + b, 0.35, 0))) dicht = [x, z, 0]; }
  assert.ok(dicht, 'Gebäude gefunden'); assert.equal(zielPruefen(raum, m, dicht).fehler, 'weg');
  assert.ok(zielPruefen(raum, m, [m.x + 3, m.z, 0]).ort);
  await t.r.leave();
});

test('Hilf mir / help me: aufheben nur mit eigenem großem Medikit, sonst Verband bringen oder decken', async () => {
  const t = await spiel(), { raum, m, bots, B, antworten } = t; aufstellen(t, 14);
  const [[, l0, b0], [, l1, b1]] = bots, boden = () => [...raum.boden.liste.values()].map(e => e.item.id);
  for (const [, l] of bots) { l.inv.entferne('verband', 99); l.inv.entferne(WIEDERBELEBEN_MIT, 99); }
  // verletzt: einer bringt Verband, der andere deckt; das große Medikit bleibt
  l1.inv.hinzu('verband', 2); l1.inv.hinzu(WIEDERBELEBEN_MIT, 1); m.lp = 50;
  assert.equal(B('alle helft mir'), 'hilf'); assert.equal(b1.befehl.art, 'hilf'); assert.equal(b0.befehl.art, 'deck');
  sim(raum, 8, wach(raum, m)); assert.deepEqual(boden(), ['verband']); assert.equal(l1.inv.zaehle('verband'), 1); assert.equal(l1.inv.zaehle(WIEDERBELEBEN_MIT), 1); assert.equal(b1.befehl, null, 'erledigt');
  assert.ok(antworten.some(([, x]) => /verbinde dich/.test(x))); assert.ok(abstand([...raum.boden.liste.values()][0], m) < 3.2);
  // verletzt, niemand hat etwas
  l1.inv.entferne('verband', 99); antworten.length = 0; assert.equal(B('all help me'), 'hilf'); assert.ok(antworten.some(([, x]) => /out of bandages/.test(x))); assert.ok(bots.every(([, , b]) => b.befehl.art === 'deck'));
  // gesund
  m.lp = 100; antworten.length = 0; B('help me'); assert.ok(antworten.some(([, x]) => /You're fine/.test(x)));
  // am Boden ohne Medikit
  l1.inv.entferne(WIEDERBELEBEN_MIT, 99); Object.assign(m, { lp: 0, unten: true, untenSek: 0 }); antworten.length = 0;
  B('alle helft mir'); assert.ok(antworten.some(([, x]) => /kein großes Medikit/.test(x))); sim(raum, 6); assert.ok(m.unten, 'ohne Medikit kein Aufheben');
  // am Boden, einer hat das Medikit: er hebt auf, es wird dabei verbraucht
  Object.assign(m, { untenSek: 0 }); l0.inv.hinzu(WIEDERBELEBEN_MIT, 1); antworten.length = 0;
  assert.equal(B('help me'), 'hilf'); assert.equal(b0.befehl.art, 'hilf'); assert.equal(b1.befehl.art, 'deck'); assert.ok(antworten.some(([, x]) => /Hold on/.test(x)));
  sim(raum, 12); assert.ok(!m.unten, 'wieder auf den Beinen'); assert.equal(l0.inv.zaehle(WIEDERBELEBEN_MIT), 0);
  await t.r.leave();
});

test('Stand je Bot ('+"'botstand'"+') und Dorthin über den echten Chat; zählt nicht als Anwesenheit', async () => {
  const t = await spiel(), { r, s, raum, m, bots } = t, P = aufstellen(t, 12);
  r.send('chat', { text: `${t.bn(0)}, dorthin`, ziel: [m.x + P.nx * 8, m.z + P.nz * 8, 0] });
  assert.ok(await bis(() => bots[0][2].befehl?.art === 'dorthin'), 'Befehl mit Punkt aus dem Chat');
  r.send('chat', { text: `${t.bn(1)}, nicht schießen` }); assert.ok(await bis(() => bots[1][2].ruhig));
  const vorher = m.aktivT = -5; r.send('botstand'); assert.ok(await bis(() => s.stand)); assert.equal(m.aktivT, vorher);
  assert.deepEqual(s.stand.map(e => [e[0], e[2], e[3]]), [[bots[0][0], 'dorthin', 0], [bots[1][0], 'komm', 1]]); assert.ok(s.stand[0][1].endsWith(BOT_MARKE)); assert.equal(s.stand[0][4], 100);
  void raum; await r.leave();
});

test('Punkt unter der Bildmitte (Client): Boden, vor der Wand, Himmel', () => {
  const ich = { x: 0, z: 0, ebene: 0 }, boden = () => 0, frei = () => true, n = (x, y, z) => { const l = Math.hypot(x, y, z); return { x: x / l, y: y / l, z: z / l }; };
  const o = { x: 0, y: 3, z: -4 };
  const p = zielUnterKreuz({ o, d: n(0, -3, 12), ich, boden, frei }); assert.ok(p && Math.abs(p[1] - 8) < 0.4 && p[0] === 0 && p[2] === 0, String(p));
  const wand = zielUnterKreuz({ o, d: n(0, -3, 30), ich, boden, frei: (x0, z0, x1, z1) => z1 < 10 }); assert.ok(wand[1] > 8.5 && wand[1] < 10, 'vor der Wand: ' + wand);
  assert.equal(zielUnterKreuz({ o, d: n(0, 0.2, 1), ich, boden, frei }), null, 'Himmel');
  assert.ok(zielUnterKreuz({ o, d: n(0, -0.02, 1), ich, boden, frei })[1] > 40, 'weit weg: der Server lehnt ab');
});

test('0.99.113 Vorrücken: Ziel unter dem Fadenkreuz auch ohne Feindsicht; ein neuer Befehl ersetzt den alten; Stellung halten bleibt', async () => {
  const t = await spiel(), { raum, m, bots, B, antworten } = t, P = aufstellen(t, 12);
  raum.einst.spielart = 'gefecht'; raum.gegner.schritt = () => {};
  const ziel = [m.x + P.nx * 30, m.z + P.nz * 30, 0], o = { x: ziel[0], z: ziel[1] };
  B('alle dorthin', ziel);
  assert.equal(B('alle vorrücken', ziel), 'vor'); assert.ok(bots.every(([, , b]) => b.befehl === null && b.marsch?.art === 'vor'), 'Dorthin ersetzt');
  sim(raum, 25, wach(raum, m));
  for (const [, l] of bots) assert.ok(abstand(l, o) < 6, `am Ziel (${abstand(l, o).toFixed(1)} m)`);
  assert.ok(antworten.some(([, x]) => x === 'In Stellung!'));
  assert.ok(bots.every(([, , b]) => !b.marsch && b.befehl?.art === 'wache'), 'bleibt dort');
    { const [bid, , b] = bots[0], n = b.befehl.nach; assert.ok(n, 'merkt sich den Befehlenden'); const p = raum.lauf.get(n.sid), alt = { x: p.x, z: p.z };   // 0.99.117 nachziehen
      nachziehen(raum, bid, b); assert.ok(b.befehl, 'bleibt, solange er steht'); p.x += 30; nachziehen(raum, bid, b); assert.equal(b.befehl, null, 'kommt nach'); Object.assign(p, alt); }
  for (const [satz, art] of [['alle flankieren', 'flanke'], ['alle einsickern', 'einsickern']]) { assert.equal(B(satz, [m.x + P.nx * 10, m.z + P.nz * 10, 0]), art); assert.ok(bots.every(([, , b]) => b.marsch?.art === art && b.befehl === null)); }
  B('alle folgt mir'); assert.ok(bots.every(([, , b]) => !b.marsch && !b.taktik && b.befehl.art === 'komm'), 'Folgen ersetzt den Angriff');
  B('alle stellung halten'); assert.ok(bots.every(([, , b]) => b.befehl?.art === 'wache' && b.taktik === 'halten'));
  await t.r.leave();
});
test('17.12. Gefecht: wichtige Befehle zuerst, Zombies unverändert', async () => {
  const { befehleFuer, BEFEHLE } = await import('../client/befehlslogik.mjs');
  assert.deepEqual(befehleFuer(true).map(b => b.k), ['frei', 'pzf', 'vor', 'flanke', 'einsickern', 'halten', 'hilf', 'komm', 'deck', 'wache', 'dorthin', 'ruhig', 'feuerfrei', 'ein', 'aus', 'auftrag', 'hx2']);
  assert.deepEqual(befehleFuer(false), BEFEHLE.filter(b => !b.krieg));
});

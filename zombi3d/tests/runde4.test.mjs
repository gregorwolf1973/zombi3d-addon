// 0.30.0: Reichweite mit Schadensabfall, treffsicher beim Zielen, Bots kämpfen nicht weiter als bisher, alte Waffenwerte werden umgestellt;
// Bots nie doppelt (Figur, Name); Testzugang aus dem laufenden Spiel (sofort unverwundbar), Waffenwahl im Testmenü.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { Client } from '@colyseus/sdk';
import { matchMaker } from '@colyseus/core';
import { starte } from '../server/index.mjs';
import { schiessen } from '../server/schiessen.mjs';
import { botReichweite } from '../server/botkampf.mjs';
import { BOT_MARKE } from '../server/bots.mjs';
import { EinstellungsDatei, ausOptionen } from '../server/einstellungen.mjs';
import { begrenzungZuruecksetzen } from '../server/superuser.mjs';
import { Lauf } from '../server/spieler.mjs';
import { waffeWechseln, waffenSchritt } from '../server/waffen.mjs';
import { WAFFEN, streuungFuer, schadenAnteil } from '../gemeinsam/waffen.mjs';
import { waffenAnwenden, waffenVorgabe } from '../gemeinsam/waffenwerte.mjs';
import { schiesse, streuen } from '../gemeinsam/schuss.mjs';
import { HELDEN_STANDARD } from '../gemeinsam/regeln.mjs';
import { mulberry32 } from '../gemeinsam/zufall.mjs';
import { freierPort, bis, warte } from './hilfe.mjs';

const flach = { hoeheAn: () => 0 };

test('Reichweite: voller Schaden bis zur alten Grenze, dann linear bis zur Hälfte', () => {
  for (const [art, ab, weit] of [['pistole', 28.75, 60], ['gewehr', 51.75, 150], ['schrot', 20, 30]]) {
    const w = WAFFEN[art];
    assert.equal(schadenAnteil(w, 1), 1); assert.equal(schadenAnteil(w, ab), 1);
    assert.ok(Math.abs(schadenAnteil(w, (ab + weit) / 2) - 0.75) < 1e-9, art); assert.equal(schadenAnteil(w, weit), 0.5); assert.equal(schadenAnteil(w, weit + 5), 0.5);
    assert.equal(schadenAnteil({ ...w, reichweite: ab - 5 }, ab - 6), 1, 'kürzer eingestellt: kein Abfall');
  }
});

// Raum-Ersatz auf flachem, leerem Gelände
function raum(art, zombies) {
  const l = new Lauf({ x: 0, z: 0, blick: 0 }, 2); l.anim = 'stehen';
  l.w.plaetze[art === 'pistole' ? 0 : 1] = { art, mag: WAFFEN[art].magazin }; waffeWechseln(l, 0); waffeWechseln(l, art === 'pistole' ? 1 : 2); waffenSchritt(l, 1);
  const treffer = [], r = { welt: { gelaende: flach, kollision: { sichtfrei: () => true, strahl: () => 1, baeume: [] } }, einst: ausOptionen({ zombies_grund: 0 }), lauf: new Map([['s', l]]), clients: [],
    zombies: { liste: new Map(zombies.map(z => [z.id, z])), beschuss() {}, merkeLaerm() {}, treffer: (z, s) => { treffer.push(s); return false; } }, takt: () => 0, clientSenden() {}, broadcast() {} };
  return { r, l, treffer };
}

test('Server: Treffer auf 150 m mit dem Gewehr (halber Schaden), dahinter nichts', () => {
  const nah = raum('gewehr', [{ id: '1', x: 0, z: 149.6, typ: 0, anim: 0 }]), d = [0, 1.17 - 1.5, 149.6];
  assert.equal(schiessen(nah.r, 's', [0, 1.5, 0, ...d, 1, 0], () => 0).treffer.length, 1);
  assert.ok(Math.abs(nah.treffer[0] - 50) < 0.6, 'halber Schaden: ' + nah.treffer[0]);
  const weit = raum('gewehr', [{ id: '1', x: 0, z: 152, typ: 0, anim: 0 }]);
  assert.equal(schiessen(weit.r, 's', [0, 1.5, 0, 0, 1.17 - 1.5, 152, 1, 0], () => 0).treffer.length, 0);
});

test('Zielen im Stehen: auf Reichweite wird ein Oberkörper zuverlässig getroffen', () => {
  const rnd = mulberry32(7);
  for (const [art, soll] of [['pistole', 0.98], ['gewehr', 0.98], ['schrot', 0.85]]) {
    const w = WAFFEN[art], D = w.reichweite - 0.5, auge = [0, 1.5, 0], v = [0, 1.17 - 1.5, D], d = v.map(c => c / Math.hypot(...v));
    let n = 0;
    for (let s = 0; s < 600; s++) { let t = false; for (let k = 0; k < w.kugeln; k++) t ||= schiesse({ o: auge, d: streuen(d, streuungFuer(w, 'stehen', 1), rnd), auge, reichweite: w.reichweite, ziele: [{ id: '1', x: 0, z: D, typ: 0 }], gelaende: flach }).art === 'zombie'; n += t; }
    assert.ok(n / 600 >= soll, `${art}: ${n / 600}`);
  }
});

test('Bots kämpfen höchstens so weit wie bisher (auch bei kurz eingestellter Reichweite)', () => {
  assert.deepEqual(['pistole', 'gewehr', 'schrot'].map(botReichweite), [28.75, 51.75, 20]);
  try { const v = waffenVorgabe(); v.pistole.reichweite = 12; waffenAnwenden(v); assert.equal(botReichweite('pistole'), 12); } finally { waffenAnwenden(waffenVorgabe()); }
});

test('Gespeicherte Waffenwerte von vor 0.30.0: alte Vorgaben werden einmalig angehoben, eigene bleiben', () => {
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'zombi3d-r4-')), datei = path.join(tmp, 'einstellungen.json');
  try {
    fs.writeFileSync(datei, JSON.stringify({ waffen: { pistole: { reichweite: 28.75, schaden: 40 }, gewehr: { reichweite: 80 }, schrot: { reichweite: 20 } } }));
    const e = new EinstellungsDatei(datei);
    assert.deepEqual([e.werte.waffen.pistole.reichweite, e.werte.waffen.pistole.schaden, e.werte.waffen.gewehr.reichweite, e.werte.waffen.schrot.reichweite], [60, 40, 80, 30]);
    e.aendern({ waffen: { pistole: { reichweite: 28.75 } } });   // bewusst wieder kurz: bleibt
    assert.equal(new EinstellungsDatei(datei).werte.waffen.pistole.reichweite, 28.75);
  } finally { fs.rmSync(tmp, { recursive: true, force: true }); }
});

async function eintreten(url, name, mehr = {}, mit = null) {
  const c = new Client(url), r = mit ? await c.joinById(mit.roomId, { name, ...mehr }) : await c.create('zombi3d', { name, ...mehr });
  r.nachr = { su: [], suAbgelehnt: [], meldung: [] };
  for (const k of Object.keys(r.nachr)) r.onMessage(k, m => r.nachr[k].push(m));
  r.onMessage('*', () => {});
  await bis(() => r.state?.spieler?.has(r.sessionId));
  return r;
}
async function mitServer(optionen, tun) {
  const port = await freierPort(), s = await starte({ port, leise: true, optionen: { zombies_grund: 0, zombies_je_spieler: 0, horde_je_spieler: 0, afk_sekunden: 0, vertretung: 0, ...optionen } });
  try { await tun(s, `http://127.0.0.1:${port}`); } finally { await s.gracefullyShutdown(false).catch(() => {}); }
}

test('Bots nie doppelt: eigene Figur und eigener Name; wer als Mensch dieselbe wählt, verdrängt den Bot – sichtbar auch beim Client', async () => {
  await mitServer({ bots: 6 }, async (s, url) => {
    const a = await eintreten(url, 'Anna', { figur: 'susi' }), raum = matchMaker.getLocalRoomById(a.roomId);
    const alle = () => [...raum.state.spieler.values()], bots = () => raum.bots.botListe().map(([sid]) => [sid, raum.state.spieler.get(sid)]);
    const eindeutig = () => {
      const f = bots().map(([, p]) => p.figur), n = alle().map(p => p.name.replace(BOT_MARKE, '').toLowerCase());
      assert.equal(new Set(f).size, f.length, 'Figuren der Bots: ' + f); assert.equal(new Set(n).size, n.length, 'Namen: ' + n);
      const menschen = alle().filter(p => !p.name.endsWith(BOT_MARKE)).map(p => p.figur); assert.ok(f.every(x => !menschen.includes(x) && HELDEN_STANDARD.includes(x)), `Bot wie Mensch: ${f} / ${menschen}`);
    };
    for (let i = 0; i < 8; i++) { raum.bots.einst.anzahl = 0; raum.bots.anpassen(); raum.bots.einst.anzahl = 6; raum.bots.anpassen(); eindeutig(); }
    // der zweite Mensch kommt mit Figur und Namen eines Bots (nicht des letzten, der ohnehin geht)
    const [sid, p] = bots()[0], figur = p.figur, name = p.name.replace(BOT_MARKE, '');
    await bis(() => a.state.spieler.get(sid)?.figur === figur);
    const b = await eintreten(url, name, { figur }, a);
    await bis(() => bots().length === 5);
    eindeutig();
    const neu = raum.state.spieler.get(sid);
    assert.ok(neu.figur !== figur && neu.name !== name + BOT_MARKE, 'der Bot weicht'); assert.equal(raum.lauf.get(sid).held, neu.figur, 'Stärken zur neuen Figur'); assert.equal(raum.lauf.get(sid).name, neu.name);
    assert.ok(await bis(() => a.state.spieler.get(sid)?.figur === neu.figur && a.state.spieler.get(sid)?.name === neu.name, 3000), 'beim Client angekommen');
    assert.equal(raum.state.spieler.get(b.sessionId).figur, figur, 'der Mensch behält seine Wahl');
    await b.leave(); await a.leave();
  });
});

test('Testzugang im laufenden Spiel: gleiche Prüfung und Begrenzung, sofort unverwundbar; Waffenwahl und Munition', async () => {
  begrenzungZuruecksetzen();
  await mitServer({}, async (s, url) => {
    s.einstellungenAnwenden({ superuserPasswort: 'richtig-geheim' });
    const a = await eintreten(url, 'Spaet'), raum = matchMaker.getLocalRoomById(a.roomId), l = raum.lauf.get(a.sessionId);
    a.send('su', { befehl: 'waffe', art: 'gewehr' }); await warte(200); assert.ok(!l.su && !l.w.plaetze[1], 'ohne Anmeldung wirkungslos');
    a.send('suAnmelden', 'falsch-geheim');
    assert.ok(await bis(() => a.nachr.suAbgelehnt.at(-1)?.art === 'falsch', 2000)); assert.ok(!l.su && !l.suUnsterblich);
    a.send('suAnmelden', 'richtig-geheim');
    assert.ok(await bis(() => a.nachr.su.at(-1)?.unsterblich === true, 2000)); assert.ok(l.su && l.suUnsterblich);
    l.schutzT = 0; raum.spielerGetroffen(a.sessionId, 40); assert.equal(l.lp, 100);
    const waehle = async (art, pruefe) => { a.send('su', { befehl: 'waffe', art }); assert.ok(await bis(pruefe, 2000), art); };
    await waehle('gewehr', () => l.w.plaetze[1]?.art === 'gewehr' && l.w.aktiv === 2 && l.w.plaetze[1].mag === 30 && l.w.munition.gewehr >= 60);
    await waehle('schrot', () => l.w.plaetze[1]?.art === 'schrot' && l.inv.zaehle('gewehr') === 1);
    await waehle('pistole', () => l.w.plaetze[0]?.art === 'pistole' && l.w.aktiv === 1);
    await waehle('messer', () => l.w.nahkampf === 'messer' && l.w.aktiv === 0);
    await waehle('schlaeger', () => l.w.nahkampf === 'schlaeger');
    await waehle('schalldaempfer', () => l.w.daempfer === true);
    a.send('su', { befehl: 'munition' }); assert.ok(await bis(() => l.w.munition.pistole >= 60 && l.w.munition.schrot >= 24, 2000), JSON.stringify(l.inv.plaetze));
    // Anmeldung beim Beitritt: ebenfalls sofort unverwundbar; fünf Fehlversuche sperren (auch das richtige Passwort)
    const b = await eintreten(url, 'Frueh', { testzugang: 'richtig-geheim' }, a);
    assert.ok(await bis(() => b.nachr.su.at(-1)?.unsterblich === true, 2000)); assert.ok(raum.lauf.get(b.sessionId).suUnsterblich);
    begrenzungZuruecksetzen();
    const c = await eintreten(url, 'Rater', {}, a);
    for (let i = 0; i < 5; i++) c.send('suAnmelden', 'falsch-' + i);
    c.send('suAnmelden', 'richtig-geheim');
    assert.ok(await bis(() => c.nachr.suAbgelehnt.at(-1)?.art === 'gesperrt', 3000)); assert.ok(!raum.lauf.get(c.sessionId).su);
    begrenzungZuruecksetzen();
    await Promise.all([a.leave(), b.leave(), c.leave()]);
  });
});

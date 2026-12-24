// 0.99.77 Gregor: Pause, wenn kein Mensch spielt; Bots verteidigen ohne Menschen das Safehouse (Fenster, Panzerfaust im Gefecht); „kommt“ hat Vorrang
// vor Deckung und Beobachten; kein Panzer fährt mehr in ein Haus (Ziel im Haus: server/gelaendeweg.mjs).
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { Client } from '@colyseus/sdk';
import { matchMaker } from '@colyseus/core';
import { starte } from '../server/index.mjs';
import { freierPort, bis, welt } from './hilfe.mjs';
import { grundwerte, laufzeit, vonOptionen } from '../server/einstellungen.mjs';
import { gelaendeWeg, pruefer } from '../server/gelaendeweg.mjs';
import { bahnPunkt } from '../server/strassennetz.mjs';
import { verteidigungsOrte, KOMMEN } from '../server/botplan.mjs';

let server, url;
before(async () => { const port = await freierPort(); url = `http://127.0.0.1:${port}`; server = await starte({ port, leise: true, optionen: { spielart: 'gefecht', zombies_grund: 0, menschen: 0, bots: 2, afk_sekunden: 0, vertretung: 0 } }); });
after(async () => { await server.gracefullyShutdown(false).catch(() => {}); });

async function eintreten(name) {
  const c = new Client(url), r = await c.create('zombi3d', { name }), s = { chat: [], pause: [] };
  r.onMessage('chat', n => s.chat.push(n)); r.onMessage('pause', v => s.pause.push(v)); r.onMessage('*', () => {});
  await bis(() => r.state?.spieler?.has(r.sessionId));
  const raum = matchMaker.getLocalRoomById(r.roomId); raum.zombies.nachschubAn = false;
  return [r, s, raum];
}
const sim = (raum, sek) => { for (let i = 0; i < Math.round(sek / 0.05); i++) raum.schritt(0.05); };
const abstand = (a, b) => Math.hypot(a.x - b.x, a.z - b.z);

test('Einstellung „Spiel pausiert … nach“: Vorgabe 20 s, Tests ohne Angabe 0', () => {
  assert.equal(grundwerte().bots.pause, 20);
  assert.equal(laufzeit(grundwerte()).bots.pause, 20);
  assert.equal(laufzeit(vonOptionen({ zombies_grund: 0 })).bots.pause, 0);
});

test('Pause: rührt sich 20 s kein Mensch, steht das Spiel; Bewegen setzt fort, alle bekommen „pause“ 1/0', async () => {
  const [r, s, raum] = await eintreten('Pia');
  raum.einst.bots = { ...raum.einst.bots, pause: 20 };
  const l = raum.lauf.get(r.sessionId);
  let schritte = 0; const echt = raum.schritt.bind(raum); raum.schritt = dt => { schritte++; echt(dt); };
  l.regMs = performance.now();
  raum.takten(0.05); assert.equal(schritte, 1, 'frisch gerührt: Spiel läuft');
  l.regMs = performance.now() - 21_000;
  raum.takten(0.05); raum.takten(0.05); assert.equal(schritte, 1, 'nach 21 s ohne Eingabe: Pause');
  await bis(() => s.pause.includes(1));
  l.botModus = true; raum.takten(0.05); assert.equal(schritte, 2, 'Bot-Modus zählt als „spielt“'); l.botModus = false;
  raum.takten(0.05); assert.equal(schritte, 2);
  raum.bots.ruehrt(r.sessionId, 'e', [1, 1, 0, 0, 0.05, 0]);   // Eingabe mit Bewegung
  raum.takten(0.05); assert.equal(schritte, 3, 'Bewegen beendet die Pause');
  await bis(() => s.pause.at(-1) === 0);
  raum.schritt = echt; raum.einst.bots = { ...raum.einst.bots, pause: 0 };
  await r.leave();
});

test('Ohne Menschen verteidigen die Bots das Safehouse an den Fenstern; im Gefecht mit Panzerfaust', async () => {
  const [r, s, raum] = await eintreten('Vera');
  const orte = verteidigungsOrte(raum), kirche = orte.find(o => o.art === 'kirche');
  assert.ok(kirche && kirche.posten.length >= 2, 'Fensterposten in der Kirche: ' + kirche?.posten.length);
  raum.lauf.get(r.sessionId).suUnsichtbar = true;   // für die Bots nicht da (wie abwesend)
  sim(raum, 30);
  const bots = raum.bots.botListe();
  for (const [, l, b] of bots) {
    assert.ok(b.plan.auftrag?.verteidigen, 'Auftrag verteidigen');
    assert.ok(l.inv.zaehle('panzerfaust') + l.w.plaetze.filter(p => p?.art === 'panzerfaust').length >= 1, 'Panzerfaust bekommen');
  }
  const am = bots.filter(([, l, b]) => abstand(l, b.plan.auftrag) < 1.5 && (l.ebene ?? 0) === (b.plan.auftrag.ebene ?? 0)).length;
  assert.ok(am >= 1, `am Fenster angekommen: ${am} von ${bots.length}`);
  await bis(() => s.chat.some(n => /halte das Safehouse|sichere das Lager/.test(n.text ?? n)));
  raum.lauf.get(r.sessionId).suUnsichtbar = false;
  sim(raum, 3);
  for (const [, , b] of raum.bots.botListe()) assert.ok(!b.plan.auftrag?.verteidigen, 'Mensch wieder da: Verteidigung endet');
  await r.leave();
});

test('„kommt“: der Bot verlässt die Beobachtungsdeckung, kommt zum Rufer und meldet „Bin da!“', async () => {
  const [r, s, raum] = await eintreten('Kai');
  const l = raum.lauf.get(r.sessionId), [bid, bl, b] = raum.bots.botListe()[0];
  const innen = raum.welt.innen, st = raum.welt.start[0], tuer = innen.haeuser[innen.hausAn(st.x, st.z)].haustuer;
  l.x = tuer.x + tuer.nx * 6; l.z = tuer.z + tuer.nz * 6; l.ebene = 0;   // Rufer draußen vor der Kirche
  sim(raum, 1);
  // Bot 25 m entfernt in eine „Feind weg – beobachtet“-Deckung setzen (gefechtHalten hielte ihn dort GF.halten s fest)
  const P = pruefer(welt, 'kamaz'); let ziel = null;
  for (let w = 0; w < 6.3 && !ziel; w += 0.3) { const x = l.x + Math.sin(w) * 25, z = l.z + Math.cos(w) * 25; if (P.frei(x, z) && raum.welt.kollision.sichtfrei(l.x, l.z, x, z, 0)) ziel = { x, z }; }
  assert.ok(ziel, 'freier Platz 25 m weg');
  bl.x = ziel.x; bl.z = ziel.z; bl.ebene = 0;
  for (const [, , q] of raum.bots.botListe()) q.befehl = { art: 'wache', ort: { x: q === b ? ziel.x : l.x, z: q === b ? ziel.z : l.z, ebene: 0 } };
  b.gf = { p: { x: ziel.x, z: ziel.z, hier: true }, zuletzt: raum.bots.zeit + 100 };
  const name = raum.state.spieler.get(bid).name.replace(/ 🤖$/, '').trim();
  r.send('chat', { text: `${name}, kommt` });
  await bis(() => b.befehl?.art === 'komm');
  assert.equal(b.befehl.fuer, r.sessionId); assert.ok(b.kommBis - raum.bots.zeit > KOMMEN.vorrang - 1);
  // 0.99.113 (10.12.): ein neuer Befehl ersetzt den alten vollständig, also auch die Deckung (botbefehle befehlWeg) – deshalb hier neu setzen: „kommt“ muss auch gegen sie gewinnen
  assert.equal(b.gf, null, 'neuer Befehl: alte Deckung verworfen');
  for (let i = 0; i < 600 && abstand(bl, l) > KOMMEN.daFeind; i++) { (b.gf ??= { p: { x: ziel.x, z: ziel.z, hier: true } }).zuletzt = raum.bots.zeit; raum.schritt(0.05); }
  assert.ok(abstand(bl, l) <= KOMMEN.daFeind, 'angekommen: ' + abstand(bl, l).toFixed(1));
  for (let i = 0; i < 40; i++) raum.schritt(0.05);
  await bis(() => s.chat.some(n => /Bin da/.test(n.text ?? n)));
  await r.leave();
});

test('Geländeweg: liegt das Ziel in einem Haus, endet der Weg davor (vorher fuhr ein Panzer in die Kirche)', () => {
  const innen = welt.innen, P = pruefer(welt, 't80'); let geprueft = 0;
  for (const h of innen.haeuser) {
    if (!h.plan || h.plan.halle) continue;
    const c = { x: (h.bbox[0] + h.bbox[2]) / 2, z: (h.bbox[1] + h.bbox[3]) / 2 }; if (innen.hausAn(c.x, c.z) < 0) continue;
    let a = null; for (let w = 0; w < 6.3 && !a; w += 0.4) { const x = c.x + Math.sin(w) * 45, z = c.z + Math.cos(w) * 45; if (P.frei(x, z)) a = { x, z }; }
    if (!a) continue;
    const weg = gelaendeWeg(welt, 't80', a, c, { max: 4000 }); if (!weg) continue;
    for (let t = 0; t <= weg.lang; t += 1) { const [x, z] = bahnPunkt(weg, t); assert.ok(innen.hausAn(x, z) < 0, `nicht ins Haus ${h.k}: s=${t}`); }
    if (++geprueft >= 4) break;
  }
  assert.ok(geprueft >= 2, 'Häuser geprüft: ' + geprueft);
});

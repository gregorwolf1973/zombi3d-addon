// 0.95.0 Hören und Sehen: Entfernungskurve, Ton-Modus, Knalltrauma (Verzug, Tunnelblick), träge Nachtsicht-Verstärkung, Testmenü (Unsichtbar, Springen zu)
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { Client } from '@colyseus/sdk';
import { matchMaker } from '@colyseus/core';
import { starte } from '../server/index.mjs';
import { begrenzungZuruecksetzen, SU_BEFEHLE, status } from '../server/superuser.mjs';
import { SCHUSS_WEITE, schussDaempfung, fernDaempfung, entfernungsPegel, lautsprecherPan, panModell, TON_MODI } from '../client/tonlogik.mjs';
import { traumaStand, traumaSicht, TRAUMA } from '../client/knalltrauma.mjs';
import { gainSchritt, NV } from '../client/nachtlogik.mjs';
import * as Einst from '../client/einstellungen.mjs';
import { freierPort, bis, warte, offenerPlatz } from './hilfe.mjs';

test('Entfernung: 10 m voll, 50 m ≈ 0,35, 150 m ≈ 0,12, 300 m klein, danach 0; stetig fallend', () => {
  assert.equal(schussDaempfung(10, 900), 1); assert.equal(schussDaempfung(3, 900), 1);
  assert.ok(Math.abs(schussDaempfung(50, 900) - 0.35) < 0.01); assert.ok(Math.abs(schussDaempfung(150, 900) - 0.12) < 0.01);
  assert.ok(Math.abs(entfernungsPegel(300, 900) - 0.04) < 0.005); assert.equal(fernDaempfung(113), 0);
  // 14.12. Gregor: Schüsse reichen 600 statt 320 m – dahinter leise, ab der Weite still
  assert.equal(SCHUSS_WEITE, 600); assert.ok(schussDaempfung(321) > 0.03 && schussDaempfung(450) > 0.02, 'auf 450 m noch zu hören'); assert.equal(schussDaempfung(601), 0);
  let v = 1; for (let d = 10; d < 610; d += 5) { const w = schussDaempfung(d); assert.ok(w <= v + 1e-9, 'fallend bei ' + d); v = w; }
});

test('Ton-Modus: Vorgabe Lautsprecher (equalpower), Kopfhörer HRTF; Links/Rechts nach Blickwinkel', () => {
  assert.equal(Einst.VORGABE.tonModus, 'lautsprecher'); assert.deepEqual(TON_MODI, ['lautsprecher', 'kopfhoerer']);
  assert.equal(panModell('lautsprecher'), 'equalpower'); assert.equal(panModell('kopfhoerer'), 'HRTF'); assert.equal(panModell(undefined), 'equalpower');
  assert.equal(lautsprecherPan(0, -1, 1, 0), 1); assert.equal(lautsprecherPan(0, -1, -3, 0), -1); assert.equal(lautsprecherPan(0, -1, 0, -9), 0);
  assert.ok(lautsprecherPan(0, -1, 1, -1) > 0.6 && lautsprecherPan(0, -1, 1, -1) < 0.8);
});

test('Knalltrauma: Knall zuerst voll (Verzug), Tunnelblick anfangs ~40 %, klingt in TRAUMA.dauer s ab', () => {
  assert.equal(TRAUMA.verzug, 0.2); assert.equal(traumaStand(0 - TRAUMA.verzug).laut, 1); assert.ok(traumaStand(0.01).laut < 0.31);
  const a = traumaSicht(0), m = traumaSicht(TRAUMA.dauer / 2), e = traumaSicht(TRAUMA.dauer - 0.1);
  assert.ok(a.an && a.mitte === 0.4 && a.deckkraft === 1); assert.ok(m.mitte > a.mitte && m.mitte < 1.2 && m.deckkraft === 1); assert.ok(e.deckkraft < 0.3);
  assert.equal(traumaSicht(TRAUMA.dauer).an, false); assert.equal(traumaSicht(null).an, false);
});

test('Nachtsicht: Verstärkung dunkelt träge ab (Blitz), hellt schneller auf, erster Wert sofort', () => {
  assert.equal(gainSchritt(3, 9, 0.016, true), 9);
  const ab = gainSchritt(8, 1, 0.016), auf = gainSchritt(1, 8, 0.016);
  assert.ok(8 - ab < 0.1, 'ein Bild lang kaum Abdunkeln'); assert.ok(auf - 1 > (8 - ab) * 3);
  let g = 8; for (let i = 0; i < 10; i++) g = gainSchritt(g, 1, 0.016); assert.ok(g > 6, 'ein 0,16-s-Blitz zieht die Verstärkung nicht herunter');
  assert.ok(NV.trag > NV.hell);
});

test('Testmenü: Unsichtbar – Soldaten wählen den Spieler nicht als Ziel; Springen zu: nichts aktiv, Großangriff, Gegenstoß, Angriff', async () => {
  begrenzungZuruecksetzen(); assert.ok(SU_BEFEHLE.includes('unsichtbar') && SU_BEFEHLE.includes('springen'));
  assert.equal(status({ suUnsichtbar: true }).unsichtbar, true);
  const port = await freierPort(), s = await starte({ port, leise: true, optionen: { spielart: 'gefecht', zombies_grund: 0, menschen: 0, afk_sekunden: 0, vertretung: 0 } });
  try {
    s.einstellungenAnwenden({ spielart: { art: 'gefecht' }, superuserPasswort: 'richtig-geheim' });
    const c = new Client(`http://127.0.0.1:${port}`), a = await c.create('zombi3d', { name: 'Anna', testzugang: 'richtig-geheim' }), n = { meldung: [], su: [] };
    a.onMessage('meldung', t => n.meldung.push(t)); a.onMessage('su', m => n.su.push(m)); a.onMessage('*', () => {});
    await bis(() => a.state?.spieler?.has(a.sessionId));
    const raum = matchMaker.getLocalRoomById(a.roomId), l = raum.lauf.get(a.sessionId), o = offenerPlatz(30);
    const stelle = () => { l.suUnsterblich = true; l.x = o.x; l.z = o.z - 12; l.ebene = 0; l.queue.length = 0; l.seite = 'bw'; };
    stelle();
    // nichts aktiv
    a.send('su', { befehl: 'springen', art: 'gross_n' }); a.send('su', { befehl: 'springen', art: 'gross_bw' }); a.send('su', { befehl: 'springen', art: 'angriff_n' }); a.send('su', { befehl: 'springen', art: 'angriff_bw' });
    await warte(300); assert.equal(Math.hypot(l.x - o.x, l.z - (o.z - 12)) < 0.01, true, 'nichts aktiv: keine Bewegung');
    assert.ok(n.meldung.filter(t => /Nichts aktiv/.test(t)).length >= 4, JSON.stringify(n.meldung));
    // 8.12.: für Unsichtbare entsteht kein Trupp (gegner.spieler) – also erst den Trupp rufen, dann verschwinden
    a.send('su', { befehl: 'trupp' }); assert.ok(await bis(() => raum.gegner.soldaten().length >= 4, 3000), 'Trupp da');
    const z = raum.gegner.soldaten()[0]; for (const q of raum.gegner.soldaten().slice(1)) raum.zombies.liste.delete(q.id);
    // Unsichtbar
    a.send('su', { befehl: 'unsichtbar' }); assert.ok(await bis(() => l.suUnsichtbar === true, 2000)); assert.ok(await bis(() => n.su.at(-1)?.unsichtbar === true, 2000));
    // 23.12. auch sein Panzer und sein Haus zählen für den Feind nicht (Panzerabwehr, Häuserkampf)
    const fz = raum.fahr.liste.find(f => f.art === 'leopard' && !f.platt && !f.insassen.length), da = () => raum.gegner.panzer().some(p => p.x === fz.x && p.z === fz.z);
    fz.insassen.push(a.sessionId); assert.equal(da(), false, 'Panzer eines Unsichtbaren'); l.suUnsichtbar = false; assert.equal(da(), true, 'Panzer sichtbar'); l.suUnsichtbar = true; fz.insassen.length = 0;
    const H = raum.welt.innen.haeuser.find(h => { const x = (h.bbox[0] + h.bbox[2]) / 2, z = (h.bbox[1] + h.bbox[3]) / 2; return raum.welt.innen.hausAn(x, z) === h.k; }), alt = { x: l.x, z: l.z };
    l.x = (H.bbox[0] + H.bbox[2]) / 2; l.z = (H.bbox[1] + H.bbox[3]) / 2; assert.equal(raum.haeuserkampf.insassen(H, 'n').includes(l), false, 'Haus eines Unsichtbaren');
    l.suUnsichtbar = false; assert.equal(raum.haeuserkampf.insassen(H, 'n').includes(l), true); l.suUnsichtbar = true; l.x = alt.x; l.z = alt.z;
    z.x = o.x; z.z = o.z + 10; z.ebene = 0;
    await warte(2500); assert.ok(!z.ziel, 'unsichtbar: kein Ziel (' + z.ziel + ')');
    // Angriff N: der Spieler landet 25–45 m beim Feind
    a.send('su', { befehl: 'springen', art: 'angriff_n' }); assert.ok(await bis(() => { const d = Math.hypot(l.x - z.x, l.z - z.z); return d >= 20 && d <= 50; }, 2000), 'Angriff N');
    // sichtbar: er wird erfasst
    a.send('su', { befehl: 'unsichtbar' }); assert.ok(await bis(() => !l.suUnsichtbar, 2000));
    z.x = l.x; z.z = l.z + 14; assert.ok(await bis(() => z.ziel === a.sessionId, 8000), 'sichtbar: Ziel');
    // Großangriff N und Gegenstoß BW
    raum.zombies.neuStart(); raum.gegner.neuStart(); raum.gegner.t = 1e9; stelle();
    a.send('su', { befehl: 'grossangriff' }); assert.ok(await bis(() => raum.grossangriff.lauf, 3000), 'Großangriff läuft');
    stelle(); a.send('su', { befehl: 'springen', art: 'gross_n' }); assert.ok(await bis(() => Math.hypot(l.x - o.x, l.z - (o.z - 12)) > 5, 2000), 'Sprung zum Großangriff');
    a.send('su', { befehl: 'springen', art: 'gross_bw' }); await warte(300); assert.ok(n.meldung.some(t => /Nichts aktiv/.test(t)));
    a.send('su', { befehl: 'gegenstoss' }); assert.ok(await bis(() => raum.grossangriff.lauf?.gegen?.s, 3000), 'Gegenstoß');
    stelle(); a.send('su', { befehl: 'springen', art: 'gross_bw' }); assert.ok(await bis(() => Math.hypot(l.x - o.x, l.z - (o.z - 12)) > 5, 2000), 'Sprung zum Gegenstoß');
  } finally { await s.gracefullyShutdown(false).catch(() => {}); }
});

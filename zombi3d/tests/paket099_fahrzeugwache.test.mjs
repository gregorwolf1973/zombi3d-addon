// 0.99.0 Fahrzeugwache (server/fahrzeugwache.mjs): verlassene Militärfahrzeuge werden nach 45 s von 4 Soldaten der Gegenseite bewacht (beide Richtungen),
// Rundumsicherung, höchstens 3 je Seite, Auflösen beim Wegfahren, frei nach dem Tod; dazu die Gefangenenwache (server/gefangenenwache.mjs).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { Client } from '@colyseus/sdk';
import { matchMaker } from '@colyseus/core';
import { starte } from '../server/index.mjs';
import { begrenzungZuruecksetzen, SU_BEFEHLE } from '../server/superuser.mjs';
import { grundwerte, laufzeit } from '../server/einstellungen.mjs';
import { FW } from '../server/fahrzeugwache.mjs';
import { GW } from '../server/gefangenenwache.mjs';
import { ZA } from '../gemeinsam/regeln.mjs';
import { freierPort, bis } from './hilfe.mjs';

const abst = (a, b) => Math.hypot(a.x - b.x, a.z - b.z);

test('Einstellung und Testmenü: Fahrzeugwache', () => {
  const w = grundwerte(); w.spielart.art = 'gefecht'; assert.equal(laufzeit(w).truppen.fahrzeugwache, true);
  assert.ok(SU_BEFEHLE.includes('fahrzeugwache'));
});

async function aufbau() {
  begrenzungZuruecksetzen();
  const port = await freierPort(), s = await starte({ port, leise: true, optionen: { spielart: 'gefecht', zombies_grund: 0, menschen: 0, afk_sekunden: 0, vertretung: 0, bots: 0 } });
  const c = new Client(`http://127.0.0.1:${port}`), a = await c.create('zombi3d', { name: 'Anna' }); a.onMessage('*', () => {});
  await bis(() => a.state?.spieler?.has(a.sessionId));
  const raum = matchMaker.getLocalRoomById(a.roomId), l = raum.lauf.get(a.sessionId);
  raum.takten = () => {}; raum.gegner.t = 1e9; raum.gegner.besatzT = 1e9;
  Object.assign(raum.einst.truppen, { grund: 0, jeSpieler: 0, haeuser: 0, kolonne: 0, aufklaerung: 0, grossangriff: 0, einschlag: 0, stuetzpunkt: false, vorruecken: false, haeuserkampf: false, fahrzeugwache: true });
  l.suUnsterblich = true; l.suUnsichtbar = true; l.schutzT = 9999;
  return { s, a, raum, l, W: raum.fahrzeugwache };
}
// Fahrzeug der Art `art` an einen freien Platz (Abstand d vom Spieler) stellen; es gilt als schon besetzt gewesen und ist jetzt leer
function hinstellen(raum, l, art, d, w = 0.5) {
  const f0 = raum.fahr.liste.find(f => f.art === art && !f.wache); assert.ok(f0, 'Fahrzeug ' + art);
  const k = raum.welt.kollision;
  for (let v = 0; v < 200; v++) {
    const a = v * 0.7, e = d + (v % 5) * 3, x = l.x + Math.sin(a) * e, z = l.z + Math.cos(a) * e; if (k.blockiert(x, z, 6)) continue;
    const f = raum.fahr.hinstellen(f0, x, z, w); f.war = true; f.leerT = 0; f.insassen = []; f.kolonne = null; f.wSeite = undefined; return f;
  }
  assert.fail('kein Platz für ' + art);
}
const laufen = (raum, l, sek, bisDa) => { for (let i = 0; i < sek * 20; i++) { raum.schritt(0.05); l.lp = 100; l.unten = false; if (bisDa?.()) return true; } return false; };
const wachen = (raum, w) => [...raum.zombies.liste.values()].filter(z => z.trupp === w.trupp && !z.tot);

test('Fahrzeugwache: nach 45 s kommen 4 N-Soldaten zum BW-Panzer, sichern rundum, steigen nicht ein, lösen sich beim Wegfahren auf; frei nach dem Tod', { timeout: 600000 }, async () => {
  const { s, raum, l, W } = await aufbau();
  try {
    const f = hinstellen(raum, l, 'leopard', 40);
    assert.equal(W.liste.length, 0);
    laufen(raum, l, FW.leer - 3); assert.equal(W.liste.length, 0, 'vor 45 s keine Wache');
    laufen(raum, l, 6, () => W.liste.length > 0); assert.equal(W.liste.length, 1, 'nach 45 s Wache');
    const w = W.liste[0]; assert.equal(w.seite, 'n'); assert.equal(f.wache, w);
    const z0 = wachen(raum, w); assert.equal(z0.length, 4, 'vier Soldaten'); for (const z of z0) { assert.equal(z.seite, 'n'); z.lp = z.lpMax = 1e7; }
    const start = z0.map(z => abst(z, f)); assert.ok(Math.min(...start) >= FW.weg[0] - 12, 'Start weit weg: ' + start.map(Math.round));
    assert.ok(laufen(raum, l, 200, () => z0.filter(z => z.s.wache?.da).length >= 3), 'mindestens drei am Platz: ' + z0.map(z => Math.round(abst(z, f)) + (z.s.wache?.da ? '*' : '')));
    laufen(raum, l, 20); const da = z0.filter(z => z.s.wache?.da);   // wen ein Zaun aufhält, der kämpft nach 2 min als normaler Trupp (Rückfall)
    // Rundum: verteilt auf die Ecken, 4–20 m vom Fahrzeug
    const lok = da.map(z => Math.atan2(z.x - f.x, z.z - f.z) - f.w), ecke = lok.map(a => Math.round(((a + 8 * Math.PI) % (2 * Math.PI)) / (Math.PI / 2) - 0.5) % 4);
    assert.ok(new Set(ecke).size >= 3, 'rundum verteilt (zäunebedingt mindestens drei Ecken) ' + lok.map(a => a.toFixed(2)));
    for (const z of da) { const e = abst(z, f); assert.ok(e >= 4 && e <= 20, 'Abstand ' + e.toFixed(1)); }
    laufen(raum, l, 5); assert.equal(f.insassen.length, 0, 'sie steigen nicht ein'); assert.ok(da.every(z => abst(z, f) > 3));
    assert.ok(da.every(z => z.anim === ZA.stehen && (z.hingelegt || z.geduckt || z.s.lage === 0)), 'knien/liegen/stehen am Platz');
    // Lage zählt mit
    assert.equal(raum.lage.constructor.name, 'Lage'); const { lageBauen } = await import('../server/lage.mjs'); assert.equal(lageBauen(raum).s.n.wache, 1);
    // Besetzen ändert nichts
    f.kolonne = { K: { seite: 'bw', abgesessen: false } }; laufen(raum, l, 3); assert.equal(W.liste.length, 1, 'Besetzen ändert nichts'); f.kolonne = null;
    // Wegfahren: auflösen
    f.x += FW.weggefahren + 5; laufen(raum, l, 3);
    assert.equal(W.liste.length, 0, 'aufgelöst'); assert.equal(f.wache, null); assert.ok(z0.every(z => !z.sturm), 'normale KI');
    // erneut bewachen (SU-Weg), dann alle ausschalten: frei
    f.x -= FW.weggefahren + 5; f.leerT = 0; f.wacheFrei = 0;
    const w2 = W.starten(f, { sofort: true }); assert.ok(w2, 'zweite Wache'); const z1 = wachen(raum, w2); assert.equal(z1.length, 4);
    for (const z of z1) z.tot = true;
    laufen(raum, l, 2); assert.equal(W.liste.length, 0, 'nach dem Tod frei'); assert.equal(f.wache, null); assert.ok(f.wacheFrei > W.zeit, 'Ruhezeit');
    laufen(raum, l, FW.leer + 5); assert.equal(W.liste.length, 0, 'in der Ruhezeit keine neue Wache');
  } finally { await s.gracefullyShutdown(false).catch(() => {}); }
});

test('Fahrzeugwache: umgekehrt bewacht die Bundeswehr einen verlassenen T-90; höchstens 3 je Seite; Testmenü', { timeout: 600000 }, async () => {
  const { s, raum, l, W } = await aufbau();
  try {
    const t = hinstellen(raum, l, 't80', 40); assert.equal(t.klasse ?? null, t.klasse);
    laufen(raum, l, FW.leer + 3, () => W.liste.length > 0); assert.equal(W.liste.length, 1); const w = W.liste[0]; assert.equal(w.seite, 'bw');
    const z0 = wachen(raum, w); assert.equal(z0.length, 4); assert.ok(z0.every(z => z.seite === 'bw'));
    W.loesen(w, false); t.war = false;
    // Höchstzahl: vier BW-Fahrzeuge, nur 3 bekommen Wachen
    const fz = ['leopard', 'marder', 'puma', 'unimog'].map((a, i) => hinstellen(raum, l, a, 25 + i * 25, i));
    laufen(raum, l, FW.leer + 15);
    assert.equal(W.liste.filter(q => q.seite === 'n').length, FW.max, 'höchstens ' + FW.max); assert.equal(fz.filter(f => f.wache).length, 3);
    assert.ok(W.liste.every(q => q.f.wache === q), 'ein Fahrzeug nur einmal');
    // Testmenü: bewacht das nächste verlassene Fahrzeug sofort, ohne Höchstzahl
    const frei = fz.find(f => !f.wache); frei.x = l.x + 6; frei.z = l.z + 6; frei.w = 0;
    assert.equal(W.vonSpieler(l), null); assert.equal(W.liste.length, 4); assert.ok(frei.wache);
    assert.match(W.vonSpieler({ x: -9999, z: -9999 }), /Kein verlassenes/);
  } finally { await s.gracefullyShutdown(false).catch(() => {}); }
});

test('Gefangenenwache: zwei Wachen im Anschlag bei den Gefangenen, schwenken, schießen nie auf Gefangene, kämpfen bei Feindkontakt', { timeout: 600000 }, async () => {
  const { s, raum, l } = await aufbau();
  try {
    const A = raum.aufgaben; A.soll = () => 9; A.platzMachen('gefangene'); const a = A.ziehen('gefangene'); assert.ok(a, 'Auftrag gezogen');
    const d = a.d; assert.equal(d.waechter.length, GW.anzahl, 'zwei Wachen'); const ws = d.waechter;
    for (const z of ws) { const m = Math.min(...d.gef.map(g => abst(g, z))); assert.ok(m >= GW.nah[0] - 0.01 && m <= GW.nah[1] + 0.5, 'Abstand zu Gefangenen ' + m.toFixed(1)); assert.equal(z.seite, 'n'); }
    for (const z of ws) z.lp = z.lpMax = 1e7;
    const blicke = new Set(), vor = ws.map(z => ({ x: z.x, z: z.z }));   // (erste Sekunde: Denken kommt in Gang)
    for (let i = 0; i < 20 * 15; i++) { raum.schritt(0.05); l.lp = 100; if (i < 20) continue; for (const z of ws) { assert.equal(z.anim, ZA.angreifen, 'Zielhaltung'); assert.ok(!z.hingelegt && !z.geduckt); blicke.add(Math.round(z.blick * 5)); } }
    assert.ok(blicke.size >= 3, 'schwenkt hin und her ' + blicke.size);
    ws.forEach((z, i) => assert.ok(abst(z, vor[i]) < 0.5, 'bleibt stehen'));
    assert.ok(d.gef.every(g => g.gefangen && g.lp === 100), 'Gefangene unversehrt');
    // Feindkontakt: ein Beschuss löst die Wachen
    const [w0] = ws; w0.s.druck = 2; raum.schritt(0.05); assert.ok(!w0.sturm && !w0.s.gwache, 'kämpft normal'); assert.equal(d.wachen.art, 'angriff', 'Hinterhalt wird scharf');
    assert.ok(d.gef.every(g => g.lp === 100));
  } finally { await s.gracefullyShutdown(false).catch(() => {}); }
});

// Paket 3 im echten Schießstand-Raum: Drohnenplatz frei, Parcours durch alle Tore, Aufklärung (drei Fahrzeuge markieren), FPV-Angriff auf den BTR.
// Die Drohne wird hier unmittelbar gesetzt und bewegt (wie es die Nachrichten 'dr' tun); die Prüfung läuft über server/stationen.mjs.
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { Client } from '@colyseus/sdk';
import { matchMaker } from '@colyseus/core';
import { starte } from '../server/index.mjs';
import { freierPort, bis } from './hilfe.mjs';
import { DP, dpFrei } from '../gemeinsam/drohnenplatz.mjs';

let server, st, sr, nachrichten = [];
before(async () => {
  const port = await freierPort();
  server = await starte({ port, leise: true, optionen: { zombies_grund: 0, zombies_je_spieler: 0, horde_je_spieler: 0, menschen: 0, schiessstand: { an: true } } });
  st = await new Client(`http://127.0.0.1:${port}`).joinOrCreate('schiessstand', { name: 'Pilot' });
  st.onMessage('*', (art, d) => nachrichten.push([art, d]));
  await bis(() => st.state?.spieler?.has(st.sessionId));
  sr = matchMaker.getLocalRoomById(st.roomId);
});
after(async () => { await st?.leave().catch(() => {}); await server.gracefullyShutdown(false).catch(() => {}); });
const letzte = art => nachrichten.filter(([a]) => a === art).at(-1)?.[1];
const warte = ms => new Promise(r => setTimeout(r, ms));
const boden = (x, z) => sr.welt.gelaende.terrainAn(x, z);
async function lektion(id) {
  const dp = sr.welt.standDp, l = sr.lauf.get(st.sessionId);
  Object.assign(l, { x: dp.tafel.x + 1, z: dp.tafel.z, ebene: 0, drohne: null });
  st.send('stMenue'); await bis(() => letzte('stMenue')?.platz === 'dp');
  assert.deepEqual(letzte('stMenue').lektionen.map(x => x.id), ['drohne_parcours', 'drohne_beob', 'drohne_angriff']);
  st.send('stStart', id); await bis(() => letzte('st')?.id === id && letzte('st')?.phase === 'erklaerung');
  st.send('stLos'); await bis(() => letzte('st')?.id === id && letzte('st')?.phase === 'uebung');
  Object.assign(l, { x: dp.feld.x, z: dp.feld.z });
  return { dp, l };
}

test('Drohnenplatz: Tafel, Startfeld und Tore frei, Flugwege ohne Hindernis', () => {
  const w = sr.welt, dp = w.standDp, k = w.kollision, M = w.standMitte, B = w.standBahn, g = w.gelaende;
  assert.ok(dp?.tore?.length === DP.tore.length, 'Aufstellung');
  for (const p of [dp.tafel, dp.lehrer, dp.feld]) assert.ok(!k.blockiert(p.x, p.z, 0.5), 'frei');
  assert.ok(dpFrei(M, B.ux, B.uz, dp.tore[3].x, dp.tore[3].z), 'Tore im Rodungsgebiet');
  let vor = { x: dp.feld.x, y: boden(dp.feld.x, dp.feld.z) + 2, z: dp.feld.z };
  for (const t of dp.tore) {
    const p = { x: t.x, y: boden(t.x, t.z) + t.h, z: t.z };
    assert.ok(k.durchsicht(vor, p, (x, z) => g.terrainAn(x, z)), `Weg zu Tor ${t.i + 1} frei`);
    const nah = k.baeume.some(([x, z], i) => !sr.zerst.platt?.has?.(i) && Math.hypot(x - t.x, z - t.z) < DP.torFrei - 0.5 && k.baumTrifft(x, z, 0.2));
    assert.ok(!nah, `kein Baum am Tor ${t.i + 1}`);
    vor = p;
  }
  const f = sr.dummies.liste.find(d => d.gruppe === 'dpZiel'); assert.ok(f && !f.weg, 'BTR steht');
  assert.equal(sr.dummies.liste.filter(d => d.gruppe === 'dpBeob' && d.weg).length, DP.beobFz.length, 'Aufklärungsziele erst in der Übung');
  assert.ok(letzte('stand')?.dp?.tore, 'Client bekommt den Drohnenplatz');
});

test('Parcours: durch alle Tore der Reihe nach, dann Fragen', async () => {
  const { dp, l } = await lektion('drohne_parcours');
  const p0 = { x: dp.feld.x, y: boden(dp.feld.x, dp.feld.z) + 2.6, z: dp.feld.z };
  l.drohne = { art: 'fpv', ...p0, t: 0, seit: performance.now() }; await bis(() => letzte('st')?.fliegt);
  // erst durch Tor 4 (zählt nicht, Tor 1 ist dran)
  const durch = async t => { const y = boden(t.x, t.z) + t.h, nx = Math.sin(t.w), nz = Math.cos(t.w); for (const s of [-3, 3]) { Object.assign(l.drohne, { x: t.x + nx * s, y, z: t.z + nz * s }); await warte(120); } };
  await durch(dp.tore[3]); assert.equal(sr.st.u.get(st.sessionId).tor, 0, 'falsches Tor zählt nicht');
  for (const t of dp.tore) await durch(t);
  await bis(() => letzte('st')?.phase === 'fragen');
  assert.ok(['gut', 'langsam'].includes(letzte('st').ergebnis.e)); assert.equal(l.drohne, null, 'Drohne gelandet');
});

test('Aufklärung: drei Fahrzeuge im Ort markieren', async () => {
  const { l } = await lektion('drohne_beob');
  const u = sr.st.u.get(st.sessionId), ziele = sr.dummies.liste.filter(d => d.gruppe === 'dpBeob' && !d.weg);
  assert.equal(ziele.length, 3, 'drei Fahrzeuge aufgestellt'); assert.deepEqual(ziele.map(d => [d.x, d.z]), u.ziele.map(p => [p.x, p.z]));
  const ueber = p => Object.assign(l.drohne ??= { art: 'beob', t: 0, seit: performance.now() }, { x: p.x + 20, y: boden(p.x, p.z) + 160, z: p.z });
  ueber(u.ziele[0]); await bis(() => letzte('st')?.fliegt);
  st.send('dmark', [Math.round((u.ziele[0].x + 40) * 100), Math.round(u.ziele[0].z * 100), 600]); await warte(150);
  assert.equal(u.gefunden.filter(Boolean).length, 0, 'daneben markiert');
  // 13.12.: nach 3 min Suchkreise um die noch nicht gefundenen Fahrzeuge (Ruf „hilfe“), ein gefundenes verschwindet aus der Liste
  assert.equal(letzte('st').kreise, null, 'anfangs keine Suchkreise');
  st.send('dmark', [Math.round(u.ziele[0].x * 100), Math.round(u.ziele[0].z * 100), 800]); await bis(() => u.gefunden[0]);
  u.t = DP.hilfeNach; await bis(() => letzte('st')?.kreise?.length === 2);
  assert.ok(nachrichten.some(([a, d]) => a === 'stRuf' && d === 'hilfe'), 'Brandl sagt die Hilfe an');
  letzte('st').kreise.forEach(([x, z, r], i) => { const p = u.ziele[i + 1]; assert.equal(r, DP.hilfeR); assert.ok(Math.hypot(p.x - x, p.z - z) <= DP.hilfeVersatz + 1, 'Fahrzeug im Kreis'); });
  u.t = DP.hilfeNach + DP.hilfeSchrumpf; await bis(() => letzte('st')?.kreise?.[0]?.[2] === DP.hilfeRmin);   // 18.12. Kreise schrumpfen, das Fahrzeug bleibt drin
  letzte('st').kreise.forEach(([x, z, r], i) => { const p = u.ziele[i + 1]; assert.ok(Math.hypot(p.x - x, p.z - z) <= r - 2, 'Fahrzeug im kleinen Kreis'); });
  for (const p of u.ziele) { ueber(p); st.send('dmark', [Math.round(p.x * 100), Math.round(p.z * 100), 800]); await warte(150); }
  await bis(() => letzte('st')?.phase === 'fragen');
  assert.equal(letzte('st').kreise, null, 'nach der Übung keine Kreise mehr');
  st.send('stZu'); await warte(150);
  assert.ok(sr.dummies.liste.filter(d => d.gruppe === 'dpBeob').every(d => d.weg), 'Fahrzeuge wieder weg');
});

test('FPV-Angriff: daneben, dann Treffer am BTR', async () => {
  const { l } = await lektion('drohne_angriff');
  const f = sr.dummies.liste.find(d => d.gruppe === 'dpZiel'), y = boden(f.x, f.z);
  l.drohne = { art: 'fpv', x: f.x + 25, y: y + 1, z: f.z, t: 0, seit: performance.now() }; await bis(() => letzte('st')?.fliegt);
  st.send('drohneZuenden'); await bis(() => letzte('st')?.ergebnis?.e === 'daneben');
  assert.equal(letzte('st').phase, 'uebung');
  // Anflug: die Drohne prallt am Fahrzeug auf (es ist kein Hindernis der Kollision, die Station hält sie auf)
  const a = { x: f.x + 8, y: y + 1.5, z: f.z }, b = { x: f.x - 8, y: y + 1.5, z: f.z };
  assert.ok(sr.drohnen.aufprall(a, b), 'Aufprall am BTR');
  l.drohne = { art: 'fpv', x: f.x + 1, y: y + 1.5, z: f.z, t: 0, seit: performance.now() }; await bis(() => letzte('st')?.fliegt);
  st.send('drohneZuenden'); await bis(() => letzte('st')?.phase === 'fragen');
  assert.equal(letzte('st').ergebnis.e, 'treffer');
  assert.ok(f.loecher.length > 0, 'Splitter im BTR');
});

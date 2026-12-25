// Paket 0–2 im echten Schießstand-Raum: Dummys aufgestellt, Gelände frei, Wand als Hindernis, Handgranatenwurf mit echter Flugbahn
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { Client } from '@colyseus/sdk';
import { matchMaker } from '@colyseus/core';
import { starte } from '../server/index.mjs';
import { freierPort, bis } from './hilfe.mjs';
import { spFrei, hinterWand } from '../gemeinsam/stationen.mjs';

let server, st, sr, nachrichten = [];
before(async () => {
  const port = await freierPort();
  server = await starte({ port, leise: true, optionen: { zombies_grund: 0, zombies_je_spieler: 0, horde_je_spieler: 0, menschen: 0, schiessstand: { an: true } } });
  st = await new Client(`http://127.0.0.1:${port}`).joinOrCreate('schiessstand', { name: 'Werfer' });
  st.onMessage('*', (art, d) => nachrichten.push([art, d]));
  await bis(() => st.state?.spieler?.has(st.sessionId));
  sr = matchMaker.getLocalRoomById(st.roomId);
});
after(async () => { await st?.leave().catch(() => {}); await server.gracefullyShutdown(false).catch(() => {}); });
const letzte = art => nachrichten.filter(([a]) => a === art).at(-1)?.[1];
const rufe = () => nachrichten.filter(([a]) => a === 'stRuf').map(([, d]) => d);

test('Aufstellung im Stand: Dummyreihe, Sprengplatz frei, Wand blockiert', async () => {
  const w = sr.welt, sp = w.standSp, B = w.standBahn, M = w.standMitte, k = w.kollision;
  assert.equal(w.standDummies.length, 3, 'Dummyreihe'); assert.ok(sp?.ok, 'Sprengplatz ohne Hindernis an Wand, Tafel, Wurfplätzen');
  assert.equal(sr.dummies.liste.length, 3 + sp.dinge.length + 4 + sr.welt.standUh.scheiben.length);   // + Paket 3: BTR und drei Fahrzeuge der Aufklärung, Paket 4: Pappkameraden
  assert.ok(!k.baeume.some(([x, z], i) => spFrei(M, B.ux, B.uz, x, z) && !sr.zerst.platt?.has?.(i) && k.baumTrifft(x, z, 0.2)), 'keine stehenden Bäume im Gelände');
  assert.ok(k.blockiert(sp.wand.x, sp.wand.z, 0.3), 'Wand ist ein Hindernis');
  // innerhalb der Absperrung (und an der Dummyreihe) blockiert nichts außer der Wand: kein Schuppen, kein Zaun, keine Büsche
  const wandTreffer = (x, z) => Math.hypot(x - sp.wand.x, z - sp.wand.z) < sp.wand.lang / 2 + 1;
  const besetzt = [];
  for (let a = -16; a <= 16; a += 1) for (let b = -16; b <= 16; b += 1) {
    const x = sp.mitte.x + a, z = sp.mitte.z + b;
    if (Math.hypot(a, b) <= 15 && !wandTreffer(x, z) && (k.blockiert(x, z, 0.4) || k.buschTrifft(x, z, 0.4, false))) besetzt.push([a, b]);
  }
  for (const d of w.standDummies) for (let s = -3; s <= 3; s++) { const x = d.x + B.uz * s * 0.5, z = d.z - B.ux * s * 0.5; if (k.buschTrifft(x, z, 0.6, false)) besetzt.push(['dummy', s]); }
  assert.deepEqual(besetzt, [], 'Platz frei');
  assert.ok(!k.sichtfrei(sp.ziele[0].x, sp.ziele[0].z, sp.plaetze[1].x, sp.plaetze[1].z, 0), 'Wand hält Splitter auf');
  await bis(() => letzte('dummies')?.length === sr.dummies.liste.length);
  assert.ok(letzte('stand').sp?.wand, 'Client bekommt die Aufstellung');
});

test('Handgranate: an der Tafel starten, entsichern, echter Wurf in den 15-m-Kreis, Deckung', async () => {
  const sp = sr.welt.standSp, l = sr.lauf.get(st.sessionId);
  Object.assign(l, { x: sp.tafel.x, z: sp.tafel.z, ebene: 0 });
  st.send('stMenue'); await bis(() => letzte('stMenue'));
  st.send('stStart', 'handgranate'); await bis(() => letzte('st')?.phase === 'erklaerung');
  st.send('stLos'); await bis(() => letzte('st')?.phase === 'uebung');
  assert.ok(l.inv.zaehle('granate') >= 1);
  const P = sp.plaetze[1]; Object.assign(l, { x: P.x, z: P.z });
  // Richtung so wählen, dass sie in den 15-m-Kreis fällt (wie granaten.wurfVon)
  const { abwurf, flug, SCHRITT, GRANATE, WURF_UEBUNG } = await import('../gemeinsam/granaten.mjs');
  const Z = sp.ziele[0], w = Math.atan2(Z.x - P.x, Z.z - P.z), g0 = sr.welt.gelaende.hoeheAn(P.x, P.z, 0);
  let best = null; for (let n = -0.2; n <= 0.8; n += 0.02) { const d = [Math.sin(w) * Math.cos(n), Math.sin(n), Math.cos(w) * Math.cos(n)], g = abwurf('granate', P.x, P.z, g0, d.map(c => c * WURF_UEBUNG), 0); for (let t = 0; t < GRANATE.zuender; t += SCHRITT) flug(g, SCHRITT, sr.welt.kollision, sr.welt.gelaende); const ab = Math.hypot(g.x - Z.x, g.z - Z.z); if (!best || ab < best.ab) best = { ab, d }; }
  assert.ok(best.ab < 2, 'erreichbar: ' + best.ab.toFixed(2));
  st.send('werfen', [0, ...best.d]); await new Promise(r => setTimeout(r, 300));
  assert.equal(rufe().at(-1), 'hinweis_entsichern', 'gesichert: kein Wurf');
  st.send('stEntsichern'); await bis(() => letzte('st')?.entsichert);
  st.send('werfen', [0, ...best.d]); await bis(() => letzte('st')?.unterwegs);
  assert.ok(hinterWand(sp, l.x, l.z));
  await bis(() => letzte('st')?.ergebnis, 8000);
  assert.equal(letzte('st').ergebnis.e, 'gut'); assert.equal(letzte('st').stufe, 1);
  assert.ok(sr.dummies.liste.some(d => d.gruppe === 'sp' && d.loecher.length), 'Splitter in Dummys des Platzes');
});

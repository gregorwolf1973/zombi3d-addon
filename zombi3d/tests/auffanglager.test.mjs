// 20.12. Gregor: „Die Zivilisten in Königsdorf sind fehl am Platz, verlege sie weit hinter die Front in ein Auffanglager.“
// Lager (gemeinsam/auffanglager.mjs): weit hinter der Linie, frei von Häusern und Bäumen, eben; Zivilisten (server/menschen.mjs) entstehen und bleiben dort; Geretsried bleibt wie es war.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { ladeWelt } from '../server/welt.mjs';
import { MenschenSystem } from '../server/menschen.mjs';
import { LAGER, lagerFuer, lagerHindernisse, imLager, welt as lagerWelt, ZELTE, KLOS, FAHRZEUGE_LAGER, WEG_ZUR_STRASSE, zaunFelder } from '../gemeinsam/auffanglager.mjs';
import { kurveAusLinie, jenseits, frontRichtungSetzen } from '../gemeinsam/front.mjs';
import { WELT_ORDNER } from './hilfe.mjs';

const CLIENT = path.join(path.dirname(fileURLToPath(import.meta.url)), '..', 'client');
const kd = ladeWelt(path.join(CLIENT, 'welt_koenigsdorf'));

function raumVon(w, anzahl = 12) {
  return { welt: w, einst: { menschen: { anzahl, autos: 0, verwandlung: 0 }, spielart: 'gefecht' }, lauf: new Map(), zombies: { liste: new Map(), lebend: 0, deckel: 0 }, clients: [], state: { menschen: new Map() } };
}

test('Lage: nur mit gebauter Linie, 400 m und mehr hinter der Front, eben, ohne Bäume und Häuser, Hindernisse vorhanden', () => {
  assert.equal(lagerFuer(null), null); assert.deepEqual(lagerHindernisse(null), []);
  assert.ok(lagerFuer(kd.vtg));
  const s = kd.start[0], f = { x: s.x, z: s.z, d: 0 }; frontRichtungSetzen('NORDOST'); f.k = kurveAusLinie(f, kd.vtg.front);
  let hmin = 1e9, hmax = -1e9;
  for (let x = LAGER.x - LAGER.halbX - 3; x <= LAGER.x + LAGER.halbX + 3; x += 2) for (let z = LAGER.z - LAGER.halbZ - 3; z <= LAGER.z + LAGER.halbZ + 3; z += 2) {
    assert.ok(jenseits(f, { x, z }) <= -400, `Lager mindestens 400 m hinter der Front (${x},${z}: ${jenseits(f, { x, z }).toFixed(0)})`);
    const h = kd.gelaende.terrainAn(x, z); hmin = Math.min(hmin, h); hmax = Math.max(hmax, h);
    assert.ok(!(kd.innen?.hausAn(x, z) >= 0), 'kein Haus');
    for (const d of kd.deckungen) assert.ok(Math.hypot(d.x - x, d.z - z) > (d.r ?? 0) + 0.2 || Math.hypot(d.x - x, d.z - z) > 4 || !imLager(x, z, 3) , 'Baum/Busch im Lager');
  }
  assert.ok(hmax - hmin < 0.45, `eben: ${(hmax - hmin).toFixed(2)} m`);
  const n = lagerHindernisse(kd.vtg);
  assert.ok(n.length > 60 && n.every(o => imLager(o.x, o.z, 30) && Number.isFinite(o.w) && o.l > 0 && o.b > 0 && o.h > 0));
  assert.equal(ZELTE.length >= 6 && ZELTE.length <= 8, true); assert.ok(KLOS.length >= 2); assert.equal(FAHRZEUGE_LAGER.length, 2);
  assert.ok(zaunFelder().length >= 40);
  // Tor frei: Mitte des Zauns im Norden ist offen
  assert.ok(!kd.kollision.blockiert(LAGER.x, LAGER.z - LAGER.halbZ, 0.4) && !kd.kollision.blockiert(LAGER.x, LAGER.z - LAGER.halbZ + 3, 0.4), 'Tor offen');
  assert.ok(kd.kollision.blockiert(LAGER.x + 10, LAGER.z - LAGER.halbZ, 0.2) && kd.kollision.blockiert(LAGER.x - LAGER.halbX, LAGER.z, 0.2), 'Zaun steht');
  // Schotterweg: frei
  const P = WEG_ZUR_STRASSE.map(([u, v]) => lagerWelt(u, v));
  for (let i = 0; i + 1 < P.length; i++) for (let t = 0; t < 1; t += 0.1) assert.ok(!kd.kollision.blockiert(P[i][0] + (P[i + 1][0] - P[i][0]) * t, P[i][1] + (P[i + 1][1] - P[i][1]) * t, 1.2), 'Weg frei');
});

test('Königsdorf: alle Zivilisten nach dem Start und nach 60 s Spielzeit im Lager, auch nach Einschlägen; keine ferne Gruppe', () => {
  const r = raumVon(kd), m = new MenschenSystem(r, (() => { let s = 7; return () => ((s = (s * 16807) % 2147483647) / 2147483647); })());
  m.neuStart();
  assert.equal(m.liste.size, 12); assert.equal(m.fernZahl(), 0);
  const imL = () => [...m.liste.values()].every(q => imLager(q.x, q.z, 0));
  assert.ok(imL(), 'nach dem Start im Lager');
  let weg = 0; const start = [...m.liste.values()].map(q => [q.x, q.z]);
  for (let t = 0; t < 700; t++) {   // 70 s in 0,1-s-Schritten
    m.schritt(0.1); if (t === 200) m.knall(LAGER.x + 5, LAGER.z, 120, true);
    assert.ok(imL(), 'Schritt ' + t);
    for (const q of m.liste.values()) assert.ok(!kd.kollision.blockiert(q.x, q.z, 0.2), 'nicht in Zaun oder Zelt');
  }
  [...m.liste.values()].forEach((q, i) => { weg += Math.hypot(q.x - start[i][0], q.z - start[i][1]) > 1 ? 1 : 0; });
  assert.ok(weg >= 4, 'sie laufen umher: ' + weg);
  assert.equal(m.liste.size, 12, 'niemand geht verloren'); assert.equal(m.nachschub.length, 0);
  m.anzahlAendern(12); r.einst.menschen.anzahl = 14; m.anzahlAendern(12); assert.equal(m.liste.size, 14); assert.ok(imL());
  m.neuStart(); assert.equal(m.liste.size, 14); assert.ok(imL());
});

test('Geretsried unverändert: Zivilisten um den Startplatz (25–150 m), ferne Gruppe, kein Lager', () => {
  const g = ladeWelt(WELT_ORDNER); assert.equal(lagerFuer(g.vtg), null);
  const r = raumVon(g), m = new MenschenSystem(r, (() => { let s = 3; return () => ((s = (s * 16807) % 2147483647) / 2147483647); })());
  assert.equal(m.lager, null); m.neuStart();
  const s = g.start[0], nah = [...m.liste.values()].filter(q => !q.fern);
  assert.equal(nah.length, 12); assert.ok(nah.every(q => { const d = Math.hypot(q.x - s.x, q.z - s.z); return d >= 20 && d <= 160; }));
  assert.ok(m.fernZahl() > 0 && !nah.some(q => q.lagerhaft));
});

// Versorgungskisten (0.65.0): feste Hindernisse, durchsuchbar, Wackelmeldung, Deckel
import { hindernisse as moebelHindernisse } from '../gemeinsam/strassenmoebel.mjs';
import { autosMitPosten } from '../gemeinsam/postenpanzer.mjs';
import { mitVerlassenenBussen } from '../gemeinsam/verlassenebusse.mjs';
import { tankHindernisse } from '../gemeinsam/tankstellen.mjs';
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { ladeWelt } from '../server/welt.mjs';
import { BEHAELTER_ARTEN } from '../gemeinsam/gegenstaende.mjs';
import { KISTE, PALETTE, kistenHindernisse, kisteDreh } from '../gemeinsam/kisten.mjs';
import { KOERPER_RADIUS, ZOMBIE_RADIUS } from '../gemeinsam/regeln.mjs';

const ordner = path.join(path.dirname(fileURLToPath(import.meta.url)), '..', 'client', 'welt');
const daten = JSON.parse(fs.readFileSync(path.join(ordner, 'behaelter.json'), 'utf8'));
const welt = ladeWelt(ordner), kol = welt.kollision;
const kisten = daten.behaelter.filter(b => b.art === 'kiste' && !b.lose);

test('Kisten und Palettenstapel sind fest, Fahrzeug-Indizes bleiben', () => {
  assert.ok(kisten.length > 150 && kisten.some(k => k.p) && daten.paletten.length > 50);
  for (const k of kisten) {
    assert.ok(kol.blockiert(k.x, k.z, KOERPER_RADIUS), 'Spieler läuft nicht durch ' + k.id);
    assert.ok(kol.blockiert(k.x, k.z, ZOMBIE_RADIUS), 'Zombie läuft nicht durch ' + k.id);
    const c = welt.wegfeld.zelle(k.x, k.z); assert.ok(welt.wegfeld.gesperrt[c] || kol.blockiert(k.x, k.z, 0.1), 'Wegfeld ' + k.id);
  }
  for (const [x, z] of daten.paletten) assert.ok(kol.blockiert(x, z, 0.1));
  const autos = autosMitPosten(mitVerlassenenBussen(daten.autos), welt.grenze).length;   // dahinter: die Postenpanzer (weit weg, bis ihr Posten fällt)
  assert.equal(kol.hind.liste.length, autos + kistenHindernisse(daten.behaelter, daten.paletten).length + moebelHindernisse(welt.moebel ?? []).length + tankHindernisse({ ringe: JSON.parse(fs.readFileSync(path.join(ordner, 'haeuser_grund.json'), 'utf8')), sj: JSON.parse(fs.readFileSync(path.join(ordner, 'strassen.json'), 'utf8')) }).length);   // 0.99.43 + Straßenmöbel, Paket L2 + Tankstellen
  assert.ok(kol.hind.liste.slice(autos).every(a => a.kiste && !a.weich));
});

test('Jede Kiste bleibt erreichbar: davor ist Platz in Durchsuch-Reichweite', () => {
  const r = BEHAELTER_ARTEN.kiste.reichweite;
  for (const k of kisten) {
    let ok = false;
    for (let a = 0; a < 32 && !ok; a++) for (const d of [1.2, 1.5, 1.8, 2.1]) { if (d > r) continue; const x = k.x + Math.sin(a / 32 * 2 * Math.PI) * d, z = k.z + Math.cos(a / 32 * 2 * Math.PI) * d; if (!kol.blockiert(x, z, KOERPER_RADIUS)) { ok = true; break; } }
    assert.ok(ok, 'erreichbar ' + k.id);
  }
});

test('Haustüren bleiben frei, kein geparktes Auto steht in einer Kiste', () => {
  const nur = kistenHindernisse(daten.behaelter, daten.paletten), ab = (t, r) => { const ux = Math.sin(r.w), uz = Math.cos(r.w), dx = t.x - r.x, dz = t.z - r.z; return Math.hypot(Math.max(Math.abs(dx * ux + dz * uz) - r.l / 2, 0), Math.max(Math.abs(dx * uz - dz * ux) - r.b / 2, 0)); };
  const tueren = (welt.innen?.haeuser ?? []).flatMap(h => [h.haustuer, ...(h.zugaenge ?? [])].filter(Boolean));
  for (const r of nur) for (const t of tueren) assert.ok(ab(t, r) >= 0.9, `Tür bei ${t.x}/${t.z}`);
  for (const a of kol.hind.liste.slice(0, daten.autos.length)) for (const r of nur) assert.ok(ab({ x: a.x, z: a.z }, r) > 0.6, 'Auto in Kiste bei ' + r.x + '/' + r.z);
  assert.ok(Math.abs(Math.sin(kisteDreh(kisten[0]) - kisten[0].b)) > 0.98 && KISTE.l <= PALETTE.l);
});

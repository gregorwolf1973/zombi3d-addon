// Versorgungskisten (0.65.0) – 13.12.2026 entfernt (Gregor: standen an unmöglichen Orten); dafür Streugutbehälter und Hundebeutelspender durchsuchbar
import { kmHindernisse } from '../gemeinsam/kaufmarkt.mjs';
import { hindernisse as moebelHindernisse } from '../gemeinsam/strassenmoebel.mjs';
import { autosMitPosten } from '../gemeinsam/postenpanzer.mjs';
import { mitVerlassenenBussen } from '../gemeinsam/verlassenebusse.mjs';
import { mitZusatzAutos } from '../gemeinsam/zusatzautos.mjs';
import { mitAnhaengern } from '../gemeinsam/anhaenger.mjs';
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
const strasse = welt.behaelter.filter(b => b.art === 'streugut' || b.art === 'kotbeutel');

test('Keine Gewerbekisten und Paletten mehr; Fahrzeug-Indizes bleiben', () => {
  assert.equal(daten.behaelter.filter(b => b.art === 'kiste').length, 0); assert.equal(daten.paletten.length, 0);
  const autos = autosMitPosten(mitZusatzAutos(mitAnhaengern(mitVerlassenenBussen(daten.autos))), welt.grenze).length;   // dahinter: die Postenpanzer (weit weg, bis ihr Posten fällt)
  assert.equal(kol.hind.liste.length, autos + kistenHindernisse(daten.behaelter, daten.paletten).length + moebelHindernisse(welt.moebel ?? []).length + kmHindernisse(welt.hausInfo).length + tankHindernisse({ ringe: JSON.parse(fs.readFileSync(path.join(ordner, 'haeuser_grund.json'), 'utf8')), sj: JSON.parse(fs.readFileSync(path.join(ordner, 'strassen.json'), 'utf8')), info: JSON.parse(fs.readFileSync(path.join(ordner, 'haeuser_info.json'), 'utf8')).haeuser }).length);
  assert.ok(kol.hind.liste.slice(autos).every(a => a.kiste && !a.weich));
});

test('Streugutbehälter und Hundebeutelspender: durchsuchbar und erreichbar', () => {
  assert.ok(strasse.filter(b => b.art === 'streugut').length >= 8 && strasse.filter(b => b.art === 'kotbeutel').length >= 5, String(strasse.length));
  assert.equal(new Set(welt.behaelter.map(b => b.id)).size, welt.behaelter.length, 'Ids eindeutig');
  for (const k of strasse) {
    const r = BEHAELTER_ARTEN[k.art].reichweite; let ok = false;
    for (let a = 0; a < 32 && !ok; a++) for (const d of [0.6, 0.9, 1.2, 1.5, 1.8]) { if (d > r) continue; const x = k.x + Math.sin(a / 32 * 2 * Math.PI) * d, z = k.z + Math.cos(a / 32 * 2 * Math.PI) * d; if (!kol.blockiert(x, z, KOERPER_RADIUS)) { ok = true; break; } }
    assert.ok(ok, 'erreichbar ' + k.id + ' ' + k.art);
  }
});

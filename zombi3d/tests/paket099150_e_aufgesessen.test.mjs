// 0.99.150 Paket E (Gregor 11.12.: „Treffer auf aufgesessene Soldaten sind ungenau“): Trefferform der Aufgesessenen gegen die gezeichnete Sitzhaltung (client/soldatpose.mjs
// sitzPose: Becken auf dem Deck, Oberkörper aufrecht, Oberschenkel waagerecht nach vorn) – Schüsse auf Kopf, Brust und Oberschenkel treffen, Schüsse knapp daneben nicht;
// Verzugsausgleich: Aufgesessene werden so zurückgerechnet, wie der Client sie mit dem Fahrzeug zeichnet.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { Kollision } from '../gemeinsam/kollision.mjs';
import { schiesse } from '../gemeinsam/schuss.mjs';
import { sitzplaetze, deckHoehe, sitzFuss, sitzTief, REITER_VORLAUF_MS } from '../gemeinsam/vorruecken.mjs';
import { lokalZuWelt } from '../gemeinsam/fahrzeuge.mjs';
import { zombieMerkmal, zombieHoehe, ZOMBIE_NENNHOEHE, ZOMBIE_TYPEN, FIGUREN_VERZUG_MS, INTERPOLATION_MS } from '../gemeinsam/regeln.mjs';

const flach = { hoeheAn: () => 0, terrainAn: () => 0 };
const typ = ZOMBIE_TYPEN.findIndex(t => /^g_/.test(t) || /soldat/.test(t));
function lage(art, i) {
  const fz = { x: 0, z: 0, w: 0.4, art }, [lang, quer] = sitzplaetze(art)[i], [x, z] = lokalZuWelt(fz, lang, quer), dw = quer === 0 ? 0 : quer > 0 ? Math.PI / 2 : -Math.PI / 2;
  const s = { id: 7 + i, typ, x, z, blick: fz.w + dw, deck: deckHoehe(art, i), reiter: { fz }, anim: 0 };
  return { fz, s, ziel: { id: s.id, x, z, e: 0, typ, anim: 0, merkmal: zombieMerkmal(s), hoch: sitzFuss(s), blick: s.blick } };
}
// Punkte der gezeichneten Figur (Sitzhaltung): Kopf, Brust, Oberschenkel vor dem Becken
function koerper(s) {
  const f = zombieHoehe(s.id, s.typ) / ZOMBIE_NENNHOEHE, fuss = s.deck - sitzTief(s), vx = Math.sin(s.blick), vz = Math.cos(s.blick);
  return { kopf: [s.x, fuss + 1.62 * f, s.z], brust: [s.x, fuss + 1.25 * f, s.z], schenkel: [s.x + vx * 0.3 * f, s.deck + 0.12, s.z + vz * 0.3 * f] };
}
const schuss = (kol, ziel, von, auf) => { const d = auf.map((v, k) => v - von[k]), l = Math.hypot(...d); return schiesse({ o: von, d: d.map(v => v / l), auge: von, reichweite: 200, ziele: [ziel], kollision: kol, gelaende: flach }); };

for (const art of ['leopard', 't80', 'btr82', 'marder']) test(`${art}: Kopf und Brust jedes Aufgesessenen treffen, wo er sichtbar ist`, () => {
  let gesamt = 0, treffer = 0; const fehl = [];
  for (let i = 0; i < sitzplaetze(art).length; i++) {
    const { fz, s, ziel } = lage(art, i), kol = new Kollision([], 250, []); kol.setzeAutos([{ ...fz, k: 0 }]);
    const K = koerper(s);
    for (let a = 0; a < 360; a += 15) {   // Schütze 40 m entfernt, 1,7 m Augenhöhe, rundherum; nur dorthin, wo die Seite des Sitzplatzes zu sehen ist (nach außen und hinten/vorn)
      const w = a * Math.PI / 180, von = [s.x + Math.sin(w) * 40, 1.7, s.z + Math.cos(w) * 40];
      for (const teil of ['kopf', 'brust']) {   // nur wo der Punkt frei zu sehen ist (Turm/Aufbau dazwischen: richtig verdeckt)
        const frei = schuss(kol, { ...ziel, x: 1e4, z: 1e4 }, von, K[teil]), dist = Math.hypot(...K[teil].map((v, k) => v - von[k]));
        if (frei.art === 'auto' && frei.t < dist - 0.35) continue;
        gesamt++; const r = schuss(kol, ziel, von, K[teil]); if (r.art === 'zombie') treffer++; else fehl.push(`${i}/${a}°/${teil}:${r.art}`);
      }
    }
  }
  console.log(art, 'Treffer', treffer, 'von', gesamt, fehl.slice(0, 8).join(' '));
  assert.ok(treffer / gesamt >= 0.99,   // 0.99.150 Leopard-Seitensitze 10 cm nach außen (gemeinsam/vorruecken.mjs SEITE_AUSSEN): seitdem alle sichtbaren Kopf-/Brustpunkte getroffen
    `${treffer}/${gesamt}: ${fehl.slice(0, 10).join(' ')}`);
});
test('Oberschenkel vor dem Becken zählen als Bein, die Wanne unter dem Sitz nicht als Soldat', () => {
  const { fz, s, ziel } = lage('leopard', 2), kol = new Kollision([], 250, []); kol.setzeAutos([{ ...fz, k: 0 }]);
  const K = koerper(s), von = [s.x + Math.sin(s.blick) * 30, 2.6, s.z + Math.cos(s.blick) * 30];
  const r = schuss(kol, ziel, von, K.schenkel); assert.equal(r.art, 'zombie'); assert.equal(r.zone, 'bein');
  const unten = schuss(kol, ziel, von, [s.x, s.deck - 0.5, s.z]); assert.equal(unten.art, 'auto', 'unter dem Deck: Wanne');
  const drueber = schuss(kol, ziel, [s.x + Math.sin(s.blick) * 30, 1.7, s.z + Math.cos(s.blick) * 30], [s.x, sitzFuss(s) + 2.2, s.z]); assert.notEqual(drueber.art, 'zombie', 'über den Kopf hinweg');
});
test('Verzugsausgleich: Vorlauf = Unterschied der Darstellzeiten (Fahrzeug 130 ms, Soldaten 200 ms)', () => {
  assert.equal(REITER_VORLAUF_MS, FIGUREN_VERZUG_MS - INTERPOLATION_MS); assert.ok(REITER_VORLAUF_MS > 0);
});
test('sitzKorr hebt den Fuß mit dem Fahrzeug (Hang)', () => {
  const { s } = lage('leopard', 0); const a = sitzFuss(s); s.sitzKorr = 0.3; assert.ok(Math.abs(sitzFuss(s) - a - 0.3) < 1e-9);
});

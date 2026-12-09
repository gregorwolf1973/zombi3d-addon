// P7.3: Engstellen in Häusern und Lagerhallen mit Deckung – nichts wird ganz versperrt (Flutfüllung mit Spielerradius), Hallen haben Regale, Gassen, Zombie-Plätze.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { MOEBEL } from '../gemeinsam/moebelkatalog.mjs';
import { lagerVon } from '../gemeinsam/start.mjs';
import { welt, WELT_ORDNER } from './hilfe.mjs';
import { ladeInnenDaten } from '../server/innendateien.mjs';

const daten = ladeInnenDaten(WELT_ORDNER), inn = welt.innen;
const BARRIERE = m => ['kistenstapel', 'fass'].includes(m.art);   // seit 0.35.2 keine Zäune mehr (Barrikaden, Absperrungen); umgestürzte Tische kommen auch ohne Absicht vor

// Flutfüllung mit Körperradius vom Eingang: erreichbar(x, z)
function erreichbar(h, eb, start) {
  const ST = 0.1, [x0, z0, x1, z1] = h.bbox, nx = Math.ceil((x1 - x0) / ST) + 1, nz = Math.ceil((z1 - z0) / ST) + 1, g = new Uint8Array(nx * nz);
  const frei = (i, j) => !inn.blockiert(x0 + i * ST, z0 + j * ST, 0.4, eb), zelle = (x, z) => [Math.round((x - x0) / ST), Math.round((z - z0) / ST)];
  const reihe = [], [si, sj] = zelle(...start);
  for (let r = 0; r < 4 && !reihe.length; r++) for (let a = -r; a <= r && !reihe.length; a++) for (let b = -r; b <= r && !reihe.length; b++) if (frei(si + a, sj + b)) { reihe.push([si + a, sj + b]); g[(si + a) * nz + sj + b] = 1; }
  for (let k = 0; k < reihe.length; k++) { const [i, j] = reihe[k]; for (const [a, b] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) { const u = i + a, v = j + b; if (u < 0 || v < 0 || u >= nx || v >= nz || g[u * nz + v] || !frei(u, v)) continue; g[u * nz + v] = 1; reihe.push([u, v]); } }
  return (x, z) => { const [i, j] = zelle(x, z); for (let a = -1; a <= 1; a++) for (let b = -1; b <= 1; b++) if (g[(i + a) * nz + j + b] === 1) return true; return false; };
}

test('Engstellen: vor allem in verbarrikadierten Häusern; Zombie-Plätze, Behälterzugänge und Treppen bleiben erreichbar', () => {
  const je = {}; let geprueft = 0;
  inn.tuerenIgnorieren = true;
  for (const p of daten.haeuser) {
    const n = [...p.moebel, ...(p.og?.moebel ?? [])].filter(BARRIERE).length, e = (je[p.zustand] ??= { h: 0, n: 0 }); if (!p.halle) { e.h++; e.n += n; }
    if (p.warnungen.some(w => w.startsWith('UNERREICHBAR'))) continue;
    const h = inn.haeuser[inn.nachNr.get(p.nr)], da = erreichbar(h, 0, p.eingang);
    for (const q of p.zombiePlaetze) assert.ok(da(...q), `${p.id}: Zombie-Platz ${q} nicht erreichbar`);
    for (const b of p.behaelter) assert.ok(da(b.x + Math.sin(b.b) * (MOEBEL[b.mb].t / 2 + 0.55), b.z + Math.cos(b.b) * (MOEBEL[b.mb].t / 2 + 0.55)), `${p.id}: ${b.mb} ${b.id} nicht erreichbar`);
    if (p.treppe) assert.ok(da(...p.treppe.unten), p.id + ': Treppe');
    geprueft++;
  }
  inn.tuerenIgnorieren = false;
  assert.ok(geprueft > 125);
  assert.equal(je.bewohnt.n, 0);
  assert.ok(je.verbarrikadiert.n / je.verbarrikadiert.h > 1, JSON.stringify(je));
  assert.ok(je.gepluendert.n / je.gepluendert.h > 0.3, JSON.stringify(je));
});

test('Lagerhallen: große offene Räume mit Deckung, Regalen zum Durchsuchen und verteilten Zombie-Plätzen; das Safehouse bleibt die Kirche', () => {
  const hallen = daten.haeuser.filter(p => p.halle && p.halle !== true && !p.thema && !p.gross);   // (Läden sind Hallen mit Thema; Großhallen/Instandsetzungshallen (plan.gross) haben eigene Ausstattung)
  for (const p of daten.haeuser.filter(p => p.gross)) assert.ok(!p.warnungen.some(w => w.startsWith('UNERREICHBAR')), p.id + ': ' + p.warnungen.join());
  assert.equal(hallen.length, 4);
  for (const p of hallen) {
    assert.equal(p.raeume.length, 1); assert.equal(p.raeume[0].typ, 'lagerhalle'); assert.ok(p.raeume[0].flaeche > 300);
    assert.ok(p.moebel.filter(m => !MOEBEL[m.art].deko && !MOEBEL[m.art].flach).length >= 12, `${p.id}: ${p.moebel.length} Deckungen`);
    assert.ok(p.behaelter.length >= 2 && p.zombiePlaetze.length >= 4, `${p.id}: ${p.behaelter.length} Behälter, ${p.zombiePlaetze.length} Plätze`);
    assert.ok(!p.warnungen.some(w => w.startsWith('UNERREICHBAR')), p.warnungen.join());
    assert.ok(welt.innen.haushoehe(p.raeume[0].x, p.raeume[0].z) >= p.yf + 4.5, p.id + ": Hallenhöhe " + (welt.innen.haushoehe(p.raeume[0].x, p.raeume[0].z) - p.yf));   // echte LoD2-Firsthöhe; h1353 jetzt 5,07 m (früher 6,3 m)
  }
  assert.equal(lagerVon(welt.innen), daten.haeuser.find(p => p.halle === true).lager && welt.innen.haeuser.find(h => h.plan.halle === true).plan.lager);
});

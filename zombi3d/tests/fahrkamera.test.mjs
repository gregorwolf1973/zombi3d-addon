// Kamera am Fahrzeug: ohne Turm sitzt die Ego-Kamera außen am Umriss vor der Front (nie im Modell, auch beim Umsehen und Rückblick), weicht vor Hauswänden
// zurück; hohe Fahrzeuge werden außen von weiter oben mit weitem Blick voraus gezeigt; Fahrzeuge mit Turm bleiben, wie sie waren.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { kameraFahrzeug, fahrerPunkt, FAHRER_VOR, HOCH_AB } from '../client/kamera.mjs';
import { FAHRZEUGE, TURM, FAHRKLASSE, weltZuLokal } from '../gemeinsam/fahrzeuge.mjs';

const gelaende = { terrainAn: () => 0, hoeheAn: () => 0 };
function kamera(art, st, w = 0.7, kollision = null) {
  const aus = { pos: null, ziel: null };
  const cam = { position: { set: (x, y, z) => { aus.pos = { x, y, z }; } }, lookAt: (x, y, z) => { aus.ziel = { x, y, z }; } };
  kameraFahrzeug(cam, gelaende, { pitch: 0.28, yaw: w + Math.PI, abstand: 7, egoModus: false, ...st }, { x: 10, y: 0, z: -20, w, turm: !!TURM[art] }, FAHRZEUGE[art], kollision);
  return aus;
}
const ohneTurm = Object.keys(FAHRZEUGE).filter(a => FAHRKLASSE[a] && !TURM[a]);

test('Ego ohne Turm: voraus mittig vor der Front, beim Umsehen immer außerhalb des Umrisses und ohne Sprünge, Rückblick hinter dem Heck', () => {
  for (const art of ohneTurm) {
    const m = FAHRZEUGE[art], w = 0.7;
    const vorn = kamera(art, { egoModus: true }, w), [lang, quer] = weltZuLokal({ x: 10, z: -20, w }, vorn.pos.x, vorn.pos.z);
    assert.ok(Math.abs(lang - (m.l / 2 + FAHRER_VOR)) < 1e-9 && Math.abs(quer) < 1e-9, `${art}: vor der Front (${lang.toFixed(2)}, ${quer.toFixed(2)})`);
    assert.ok(vorn.pos.y >= 1.3 && vorn.pos.y <= Math.max(1.35, m.h), `${art}: Augenhöhe ${vorn.pos.y}`);
    assert.ok(weltZuLokal({ x: 10, z: -20, w }, vorn.ziel.x, vorn.ziel.z)[0] > lang, 'Blick voraus');
    let alt = null;
    for (let i = 0; i <= 720; i++) {
      const dreh = i / 720 * 2 * Math.PI, [x, z] = fahrerPunkt({ x: 10, z: -20, w }, m, w + Math.PI + dreh), [a, q] = weltZuLokal({ x: 10, z: -20, w }, x, z);
      assert.ok(Math.abs(a) >= m.l / 2 + FAHRER_VOR - 1e-6 || Math.abs(q) >= m.b / 2 + FAHRER_VOR - 1e-6, `${art}: Kamera im Fahrzeug bei ${(dreh * 180 / Math.PI).toFixed(0)}°`);
      if (alt) assert.ok(Math.hypot(x - alt[0], z - alt[1]) < 0.2, `${art}: Sprung bei ${(dreh * 180 / Math.PI).toFixed(0)}°`);
      alt = [x, z];
    }
    const [hx, hz] = fahrerPunkt({ x: 10, z: -20, w }, m, w);
    assert.ok(weltZuLokal({ x: 10, z: -20, w }, hx, hz)[0] <= -(m.l / 2), art + ': Rückblick hinter dem Heck');
  }
});

test('Ego ohne Turm: vor einer Hauswand rückt die Kamera zurück, statt in die Wand zu geraten', () => {
  const w = 0, m = FAHRZEUGE.iveco, wand = -20 + m.l / 2 + 0.05;   // Wand quer vor der Front
  const kollision = { strahl: (x0, z0, x1, z1) => (z1 > wand ? (wand - z0) / (z1 - z0) : 1) };
  const k = kamera('iveco', { egoModus: true }, w, kollision);
  assert.ok(k.pos.z < wand - 0.1, `Kamera ${k.pos.z} vor der Wand ${wand}`);
});

test('Außensicht: hohe Fahrzeuge ohne Turm von weiter oben mit Blick weit voraus, flache und Turmfahrzeuge unverändert', () => {
  for (const [art, m] of Object.entries(FAHRZEUGE).filter(([a]) => FAHRKLASSE[a])) {
    const k = kamera(art, {}, 0), abstand = 7 * 0.7 + m.l * 0.95, alt = m.h + 0.7 + Math.sin(0.28) * abstand, voraus = k.ziel.z - (-20);
    if (m.h >= HOCH_AB && !TURM[art]) {
      assert.ok(Math.abs(k.pos.y - (alt + m.h)) < 1e-9, `${art}: um die Fahrzeughöhe höher (${k.pos.y})`);
      assert.ok(Math.abs(voraus - (m.l / 2 + 8)) < 1e-9, `${art}: Blickpunkt ${voraus} m voraus`);
      // verdeckter Boden vor der Front: Sehstrahl knapp über die Dachkante an der Front
      const hinten = -20 - k.pos.z + m.l / 2, verdeckt = hinten * m.h / (k.pos.y - m.h);
      assert.ok(verdeckt < 10, `${art}: höchstens 10 m verdeckt (${verdeckt.toFixed(1)})`);
    } else { assert.ok(Math.abs(k.pos.y - alt) < 1e-9, art + ': Höhe wie bisher'); assert.ok(Math.abs(voraus - 6) < 1e-9, art + ': Blickpunkt wie bisher'); }
  }
  for (const art of Object.keys(TURM)) {
    const k = kamera(art, { egoModus: true }, 0.4);
    assert.ok(k.pos.x === 10 && k.pos.z === -20 && Math.abs(k.pos.y - (FAHRZEUGE[art].h + 0.9)) < 1e-9, art + ': Richtschütze über dem Turm');
  }
});

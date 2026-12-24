// Zielen: Blickwinkel-Bereich in Third-Person und Kamera (Pitch) – Kamera bleibt über dem Boden, Blickrichtung nach oben möglich.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { kameraSetzen } from '../client/kamera.mjs';
import { PITCH_DRITTE, Steuerung } from '../client/steuerung.mjs';
import { ZIEL_VERGROESSERUNG, FOV_NORMAL, zielFov, blickFaktor, ZF_ZOOM, zfStufe, zielVergroesserung } from '../gemeinsam/waffen.mjs';
import { zielAnalyse } from '../client/zielhilfe.mjs';

const gelaende = { hoeheAn: () => 0 };
test('Third-Person: Pitch-Untergrenze erlaubt Blick nach oben, Kamera bleibt über dem Boden und schaut nach oben', () => {
  assert.ok(PITCH_DRITTE[0] <= -0.8 && PITCH_DRITTE[1] >= 1.3);
  for (const pitch of [PITCH_DRITTE[0], -0.4, 0, PITCH_DRITTE[1]]) {
    const cam = { position: { x: 0, y: 0, z: 0, set(x, y, z) { this.x = x; this.y = y; this.z = z; } }, ziel: null, lookAt(x, y, z) { this.ziel = [x, y, z]; } };
    kameraSetzen(cam, gelaende, { yaw: 0, pitch, abstand: 7, zielF: 0, egoModus: false }, 0, 0, 0);
    assert.ok(cam.position.y >= 0.6 - 1e-9, 'über dem Boden: ' + cam.position.y);
    const d = [cam.ziel[0] - cam.position.x, cam.ziel[1] - cam.position.y, cam.ziel[2] - cam.position.z], l = Math.hypot(...d);
    assert.ok(d[2] / l < 0, 'blickt nach vorn (−z)');
    if (pitch < -0.5) assert.ok(d[1] / l > 0.1, 'blickt nach oben: ' + d[1] / l);
  }
});

test('Zoom je Waffe: Pistole 2-fach, G95 1,2-fach, Schrot 1,7-fach (über den Tangens), Blick dreht entsprechend langsamer', () => {
  assert.deepEqual(ZIEL_VERGROESSERUNG, { pistole: 2, gewehr: 1.2, schrot: 1.7, armbrust: 2, ak: 2.5, pkm: 2, mg3: 2, mg5: 2, scharf: 6, rpg7: 2.7, panzerfaust: 3 });   // 18.12. RPG-7 wie die echte PGO-7   // 3b Scharfschützengewehr 8 statt 6   // 20.12. G95-Holo-Visier 1,2-fach (Gregor: großes Blickfeld)
  const t = f => Math.tan(f * Math.PI / 360);
  for (const [art, m] of Object.entries(ZIEL_VERGROESSERUNG)) {
    if (ZF_ZOOM[art] && art !== 'scharf') continue;   // 22.12. MG5: Stufen Rotpunkt ×1,2 / Optik ×4 (eigener Test)
    assert.ok(Math.abs(t(FOV_NORMAL) / t(zielFov(art)) - m) < 1e-9, art);
    assert.ok(Math.abs(blickFaktor(zielFov(art)) - 1 / m) < 1e-9, art);
  }
  assert.ok(Math.abs(zielFov('gewehr', 1) - 51.38) < 0.01 && Math.abs(zielFov('pistole') - 32.2) < 0.01);
  assert.equal(blickFaktor(FOV_NORMAL), 1);
  // Maus und Wischen laufen beide über drehen()
  const st = { aktiv: true, yaw: 0, pitch: 0, mausFaktor: 1, blickFaktor: 1, egoModus: false };
  Steuerung.prototype.drehen.call(st, 100, 50, 0.004); const voll = [st.yaw, st.pitch];
  Object.assign(st, { yaw: 0, pitch: 0, blickFaktor: blickFaktor(zielFov('scharf', 0)) });
  Steuerung.prototype.drehen.call(st, 100, 50, 0.004);
  assert.ok(Math.abs(st.yaw - voll[0] / 3) < 1e-9 && Math.abs(st.pitch - voll[1] / 3) < 1e-9);
});

test('Zielhilfe beim Zoom: der Kegel schrumpft mit der Vergrößerung (auf dem Bildschirm gleich groß)', () => {
  const richtung = (yaw, pitch) => [-Math.sin(yaw) * Math.cos(pitch), -Math.sin(pitch), -Math.cos(yaw) * Math.cos(pitch)];
  const a = { o: [0, 1.7, 0], auge: [0, 1.7, 0], d: richtung(0.08, 0.05), reichweite: 40, ziele: [{ id: 1, x: 0, z: -10, typ: 0 }], kollision: { strahl: () => 1, baeume: [] }, gelaende, stufe: 'stark' };
  assert.ok(zielAnalyse(a).zug, 'ohne Zoom im Kegel'); assert.equal(zielAnalyse({ ...a, zoom: 1 / 3 }).zug, null, '3-fach: außerhalb');
});

// 12.12. Gregor: G22-Zielfernrohr wie das echte (3–12-fach) in drei Stufen; Vorgabe ×6 = ZIEL_VERGROESSERUNG.scharf, andere Waffen haben keine Stufen
test('Zielfernrohr G22: Stufen ×3 / ×6 / ×12, Vorgabe ×6, Grenzen und Sichtfeld', () => {
  assert.deepEqual(ZF_ZOOM.scharf, [3, 6, 12]);
  assert.equal(zfStufe('scharf', null), 1); assert.equal(zfStufe('scharf', 'unsinn'), 1); assert.equal(zfStufe('scharf', 7), 2); assert.equal(zfStufe('scharf', -3), 0);
  assert.equal(zielVergroesserung('scharf'), ZIEL_VERGROESSERUNG.scharf, 'Vorgabe = Tabellenwert');
  const t = f => Math.tan(f * Math.PI / 360);
  for (const [i, m] of [[0, 3], [1, 6], [2, 12]]) assert.ok(Math.abs(t(FOV_NORMAL) / t(zielFov('scharf', i)) - m) < 1e-9, 'Stufe ' + i);
  assert.equal(zielFov('pistole', 2), zielFov('pistole'), 'ohne Zielfernrohr zählt die Stufe nicht'); assert.equal(zfStufe('pistole', 2), 0);
  // 20.12. G95: Holo-Visier ×1,2 ohne Stufen (Vergrößerer wieder entfernt)
  assert.equal(ZF_ZOOM.gewehr, undefined); assert.equal(zfStufe('gewehr', 1), 0); assert.equal(zielVergroesserung('gewehr', 1), 1.2);
});

test('22.12. MG5 mit Zieloptik ZO 4x30i: Rotpunkt ×1,2 und Optik ×4 (Vorgabe)', () => {
  assert.deepEqual(ZF_ZOOM.mg5, [1.2, 4]);
  assert.equal(zielVergroesserung('mg5'), 4); assert.equal(zielVergroesserung('mg5', 0), 1.2); assert.equal(zfStufe('mg5', 7), 1);
});

// 0.98.0 Realismus-Grafik: Stufen der Nachbearbeitung, Höhennebel- und Farbabstimmungs-Bausteine (reine Logik, ohne Browser).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { nachbildAn, bloomAn, NACH_AUS, NACH_FEUER, NACH_VOLL, FEUER_NACHLAUF, BLOOM, VIGNETTE_SHADER } from '../client/nachbild.mjs';
import { AUTO_STUFEN, festStufe } from '../client/qualitaetsregler.mjs';
import { QUALITAET } from '../client/einstellungen.mjs';

test('Nachbearbeitung: niedrig nie, mittel nur bei Feuer (mit Nachlauf), hoch immer', () => {
  assert.equal(QUALITAET.niedrig.nach, NACH_AUS); assert.equal(QUALITAET.mittel.nach, NACH_FEUER); assert.equal(QUALITAET.hoch.nach, NACH_VOLL);
  assert.equal(nachbildAn(NACH_AUS, 0), false, 'Tablet (niedrig): kein Durchgang, auch bei Feuer nicht');
  assert.equal(nachbildAn(NACH_FEUER, 0), true); assert.equal(nachbildAn(NACH_FEUER, FEUER_NACHLAUF - 0.1), true, 'kurzer Nachlauf');
  assert.equal(nachbildAn(NACH_FEUER, FEUER_NACHLAUF + 0.1), false, 'kein Feuer im Bild: direkt zeichnen');
  assert.equal(nachbildAn(NACH_VOLL, 1e9), true);
  assert.equal(nachbildAn(NACH_VOLL, 0, true), false, 'Nachtsicht zeichnet selbst');
  assert.equal(nachbildAn(undefined, 0), false);
  // 0.99.37 weiche Teilchen: auf „mittel“ mit Rauch im Bild auch ohne Feuer (dann ohne Bloom), nie auf „niedrig“ und nie bei Nachtsicht
  assert.equal(nachbildAn(NACH_FEUER, 1e9, false, true), true, 'mittel + Rauch'); assert.equal(nachbildAn(NACH_AUS, 1e9, false, true), false, 'niedrig + Rauch');
  assert.equal(nachbildAn(NACH_FEUER, 1e9, true, true), false, 'Nachtsicht'); assert.equal(bloomAn(NACH_FEUER, 1e9), false, 'nur Rauch: kein Bloom'); assert.equal(bloomAn(NACH_FEUER, 0), true);
});

test('Automatik: Nachbearbeitung nimmt nach unten nur ab und ist ab Stufe 2 aus', () => {
  for (let i = 0; i < AUTO_STUFEN.length; i++) {
    const n = AUTO_STUFEN[i].nach ?? 0;
    if (i > 0) assert.ok(n <= (AUTO_STUFEN[i - 1].nach ?? 0), `Stufe ${i}: nicht wieder mehr Nachbearbeitung`);
    if (i >= 2) assert.equal(n, 0, `Stufe ${i}: aus (Bildrate gefallen)`);
  }
  assert.equal(AUTO_STUFEN[0].nach, NACH_VOLL); assert.equal(AUTO_STUFEN[1].nach, NACH_FEUER);
  assert.equal(festStufe(QUALITAET.niedrig).nach, 0); assert.equal(festStufe(QUALITAET.hoch).nach, NACH_VOLL);
});

test('Bloom-Schwelle über 1 (nur Helles leuchtet), Vignette dunkelt multiplikativ ab', () => {
  assert.ok(BLOOM.schwelle > 1 && BLOOM.staerke <= 0.4, 'dezent');
  assert.match(VIGNETTE_SHADER.fragmentShader, /c\.rgb \*= 1\.0 - dunkel/, 'Schwarz bleibt schwarz');
});

test('Shader-Bausteine: Text der Ersetzungen passt zur mitgelieferten three.js-Fassung', () => {
  const lib = readFileSync(new URL('../client/lib/three.module.js', import.meta.url), 'utf8'), q = readFileSync(new URL('../client/grafikbausteine.mjs', import.meta.url), 'utf8');
  for (const s of ['vFogDepth = - mvPosition.z;', 'gl_FragColor.rgb = mix( gl_FragColor.rgb, fogColor, fogFactor );', 'vec3 CustomToneMapping( vec3 color ) { return color; }', "const REVISION = '160'"]) assert.ok(lib.includes(s) || lib.includes(s.replace(/\n/g, '\\n')), `three.js enthält: ${s}`);
  for (const s of ['vFogH', 'CustomToneMapping', 'smoothstep']) assert.ok(q.includes(s));
  assert.match(q, /0\.75/, 'Schulter ab 0,75: darunter bleiben die abgestimmten Farben');
  const szene = readFileSync(new URL('../client/szene.mjs', import.meta.url), 'utf8');
  assert.ok(szene.indexOf('bausteinePatchen();') > 0 && szene.indexOf('bausteinePatchen();') < szene.indexOf('export function baueSzene'), 'Bausteine werden vor dem ersten Material ersetzt');
  assert.match(szene, /s\.zeichnen = /); assert.match(readFileSync(new URL('../client/spiel.mjs', import.meta.url), 'utf8'), /szene\.zeichnen\(roh, nv\)/, 'das Spiel zeichnet über die Nachbearbeitung');
});

test('Bibliotheken: Nachbearbeitung liegt lokal (MIT, three r160), kein Netz nötig', () => {
  for (const f of ['postprocessing/EffectComposer.js', 'postprocessing/GTAOPass.js', 'postprocessing/UnrealBloomPass.js', 'postprocessing/OutputPass.js', 'postprocessing/RenderPass.js', 'shaders/GTAOShader.js', 'shaders/OutputShader.js', 'shaders/CopyShader.js', 'math/SimplexNoise.js'])
    assert.ok(readFileSync(new URL('../client/lib/jsm/' + f, import.meta.url), 'utf8').length > 500, f);
  assert.match(readFileSync(new URL('../client/lib/jsm/shaders/OutputShader.js', import.meta.url), 'utf8'), /CUSTOM_TONE_MAPPING/);
});

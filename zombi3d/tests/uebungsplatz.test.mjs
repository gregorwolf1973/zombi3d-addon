// 12.12. Gregor: Am Übungsplatz (Schießstand) bleiben keine Krater und Trümmer liegen.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { TruemmerPool } from '../client/truemmerpool.mjs';
import { EinschlagSystem } from '../server/einschlag.mjs';

test('Übungsplatz: auch Hausrat-Trümmer verschwinden nach 30 s, im Spiel bleiben sie', () => {
  for (const uebung of [false, true]) {
    const p = new TruemmerPool({ zufall: () => 0.5 }); p.uebung = uebung; if (uebung) p.leben = 30;
    p.werfen(2, true, 0, 1, 0);
    const an = () => Object.values(p.arten).reduce((n, a) => n + a.p.filter(q => q.an && q.haus).length, 0);
    assert.ok(an() > 0);
    for (let t = 0; t < 40; t += 0.05) p.schritt(0.05);
    assert.equal(an() === 0, uebung, uebung ? 'am Stand weg' : 'im Spiel liegen Haus-Trümmer weiter');
  }
});

test('Schießstand: der Server merkt sich keine Krater für Spätere', () => {
  const r = { welt: { innen: null, kollision: { baeumeBei: () => [], zaeune: null }, gelaende: { terrainAn: () => 0 } }, zerst: { einst: {}, sprengen: () => {} /* 12.12. Bäume und Haselsträucher */ }, broadcast: () => {}, zombies: { merkeLaerm: () => {} } };
  const e = new EinschlagSystem(r, () => 0.5); e.ausloesen(0, 0, 0, 2); assert.equal(e.liste.length, 1);
  const s = new EinschlagSystem(r, () => 0.5); s.vergessen = true; s.ausloesen(0, 0, 0, 2); assert.equal(s.liste.length, 0);
});

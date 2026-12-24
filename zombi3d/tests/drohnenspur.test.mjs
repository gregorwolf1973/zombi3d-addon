// 23.12. Gregor: „das Abschießen der Feinddrohne ist doch zu schwierig“ – Schüsse auf die sichtbare (nachhinkende) Drohne zählen
import test from 'node:test';
import assert from 'node:assert/strict';
import { spurMerken, spurTreffer, SPUR } from '../server/drohnenspur.mjs';
import { AUFKL } from '../server/aufklaerung.mjs';
import { KI } from '../server/feinddrohnen.mjs';

// Drohne fliegt mit v m/s nach +x; angezeigt wie im Klienten: Meldung alle takt s, geglättet mit k 1/s, dazu Netzverzug
function flug(v, y, takt, k, verzug) {
  const q = {}, p = { x: -80, y, z: 60 }, bild = { x: p.x, y, z: 60 }, spur = []; let ziel = p.x, s = 0;
  for (let i = 0; i < 160; i++) { p.x += v * 0.05; spurMerken(q, p, 0.05); spur.push(p.x); if ((s -= 0.05) <= 0) { s = takt; ziel = spur[Math.max(0, spur.length - 1 - Math.round(verzug / 0.05))]; } bild.x += (ziel - bild.x) * Math.min(1, 0.05 * k); }
  return { q, p, bild };
}
const strahl = (o, z) => { const v = [z.x - o[0], z.y - o[1], z.z - o[2]], l = Math.hypot(...v); return v.map(c => c / l); };

test('Wer auf die sichtbare Drohne zielt, trifft; vorher ging jeder Schuss vorbei', () => {
  const o = [0, 1.5, 0];
  for (const [name, v, y, takt, k, r, alt] of [['Aufklärer', AUFKL.kreisTempo, 65, 0.2, 5, AUFKL.groesse, 1.2], ['FPV', KI.tempo, 20, 0.1, 10, KI.groesse, 0.8]]) for (const verzug of [0, 0.1]) {
    const { q, p, bild } = flug(v, y, takt, k, verzug), hinten = p.x - bild.x, d = strahl(o, bild);
    assert.ok(hinten > alt, `${name}: Bild hinkt ${hinten.toFixed(1)} m nach, mehr als die alte Trefferkugel`);
    assert.equal(spurTreffer({}, p, o, d, 300, alt), false, `${name}: bis 0.99.376 daneben`);
    assert.equal(spurTreffer(q, p, o, d, 300, r), true, `${name}: mit Spur getroffen (${hinten.toFixed(1)} m, Verzug ${verzug})`);
    assert.equal(spurTreffer(q, p, o, strahl(o, p), 300, r), true, `${name}: genau auf die echte Lage zählt auch`);
  }
});

test('Weit daneben, hinter dem Schützen oder außer Reichweite: kein Treffer; alte Spur verfällt', () => {
  const { q, p } = flug(18, 65, 0.2, 5, 0), o = [0, 1.5, 0];
  assert.equal(spurTreffer(q, p, o, strahl(o, { x: p.x + 5, y: 65, z: 60 }), 300, 1.8), false, 'vor der Drohne'); assert.equal(spurTreffer(q, p, o, strahl(o, { x: p.x - 18, y: 65, z: 60 }), 300, 1.8), false, 'weit dahinter');
  assert.equal(spurTreffer(q, p, o, strahl(o, { x: p.x, y: 70, z: 60 }), 300, 1.8), false, 'darüber'); assert.equal(spurTreffer(q, p, o, strahl(o, p).map(c => -c), 300, 1.8), false, 'hinter dem Schützen'); assert.equal(spurTreffer(q, p, o, strahl(o, p), 50, 1.8), false, 'zu weit');
  assert.ok(q.spur.length <= SPUR / 0.05 + 2, 'Spur bleibt kurz');
});

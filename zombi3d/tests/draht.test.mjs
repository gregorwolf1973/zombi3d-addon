// 20.12. Gregor: „Stacheldraht … darin bleibt man hängen, außer man kriecht langsam unten drunter durch“ – „ja, Pyramide, alle bleiben hängen“ (gemeinsam/draht.mjs).
import test from 'node:test';
import assert from 'node:assert/strict';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { registerHooks } from 'node:module';
const DREI = new URL('../client/lib/three.module.js', import.meta.url).href; registerHooks({ resolve: (s, c, n) => (s === 'three' ? { url: DREI, shortCircuit: true } : n(s, c)) });
import { ladeWelt } from '../server/welt.mjs';
import { DRAHT } from '../gemeinsam/draht.mjs';
import { bewegeSpieler } from '../gemeinsam/bewegung.mjs';
import { UEBER_STAEMME } from '../gemeinsam/kollision.mjs';
import { ZOMBIE_RADIUS, TEMPO_KRIECHEN } from '../gemeinsam/regeln.mjs';
const CLIENT = path.join(path.dirname(fileURLToPath(import.meta.url)), '..', 'client');
const w = ladeWelt(path.join(CLIENT, 'welt_koenigsdorf')), k = w.kollision;

// eine Drahtrolle der Linie, an der weder Graben noch Sperre stört: Mitte und Querrichtung
function stelle() {
  for (const [cx, cz, g, a] of [...k.draht.quellen.get('linie')]) {
    if (a < 2) continue; const nx = Math.cos(g), nz = -Math.sin(g);
    if ([-2, -1, 0, 1, 2].every(q => !k.blockiert(cx + nx * q, cz + nz * q, 0.3))) return { cx, cz, nx, nz };
  }
  return null;
}
test('Drahtlinie in Königsdorf liegt in der Kollision', () => {
  assert.ok(k.draht?.zahl > 50, 'Rollen ' + k.draht?.zahl);
  assert.ok(stelle(), 'freie Stelle');
});
test('stehend hängt man fest, liegend kriecht man langsam durch', () => {
  const s = stelle(), lauf = liegt => { const z = { x: s.cx - s.nx * 2, z: s.cz - s.nz * 2, blick: 0, ebene: 0 }; let t = 0;
    while (t < 60 && (z.x - s.cx) * s.nx + (z.z - s.cz) * s.nz < 1.5) { bewegeSpieler(z, { dx: s.nx, dz: s.nz, s: liegt ? 2 : 0, b: 0, d: 0.05 }, k); t += 0.05; } return t; };
  const steh = lauf(false), lieg = lauf(true);
  assert.ok(steh > 12, 'stehend ' + steh.toFixed(1) + ' s');
  assert.ok(lieg < steh / 2 && lieg < 12, 'liegend ' + lieg.toFixed(1) + ' s, stehend ' + steh.toFixed(1) + ' s, ' + lieg.toFixed(1) + ' s');
  assert.ok(lieg > 3.5 / TEMPO_KRIECHEN + 1, 'liegend nicht so schnell wie ohne Draht');
});
test('Zombies bleiben auch hängen', () => {
  const s = stelle(); let x = s.cx - s.nx * 1.5, z = s.cz - s.nz * 1.5;
  for (let i = 0; i < 40; i++) [x, z] = k.bewege(x, z, x + s.nx * 0.1, z + s.nz * 0.1, ZOMBIE_RADIUS, 0, UEBER_STAEMME);   // 2 s mit 2 m/s
  const weg = (x - s.cx) * s.nx + (z - s.cz) * s.nz + 1.5;
  assert.ok(weg < 1.5 - DRAHT.halb + 0.3, 'Zombie kam ' + weg.toFixed(2) + ' m weit');
});
test('Stellungsdraht: Quelle setzen und entfernen', () => {
  k.setzeDraht('stellungen', [[0, 0, 0, 2.5]]);
  assert.ok(k.draht.imBand(0, 1) && !k.draht.imBand(1.5, 0));
  k.setzeDraht('stellungen', []);
  assert.ok(!k.draht.imBand(0, 1));
});

// 20.12. Gregor: „Die N-Soldaten stehen oder hängen alle im Stacheldraht … die sollen drunter durchkriechen oder ein Panzer soll ihn platt fahren, oder sie sprengen ihn.“
import { GASSE } from '../gemeinsam/draht.mjs';
import { zombieGehen } from '../server/zombie_ki.mjs';
test('Soldat legt sich am Draht hin und robbt durch (stehend käme er nicht durch)', () => {
  const s = stelle(), quer = z => (z.x - s.cx) * s.nx + (z.z - s.cz) * s.nz, w = Math.atan2(s.nx, s.nz);
  const lauf = soldat => { const z = { x: s.cx - s.nx * 3, z: s.cz - s.nz * 3, ebene: 0, soldat }; let n = 0, lag = 0;
    for (; n < 400 && quer(z) < 1.5; n++) { zombieGehen(z, w, 0.1, { kollision: k }); if (z.imDraht) { lag++; z.imDraht = false; } } return { n, lag, z }; };
  const mit = lauf('schuetze'), ohne = lauf(undefined);
  assert.ok(mit.lag > 0, 'hat sich hingelegt');
  assert.ok(mit.n < ohne.n / 3, `Soldat ${mit.n} Schritte, Zombie ${ohne.n}`);
});
test('Gasse: plattgewalzt oder gesprengt hält der Draht nicht mehr auf', () => {
  const s = stelle(), D = k.draht, alt = D.luecken;
  try {
    D.luecken = [];
    assert.ok(D.imBand(s.cx, s.cz));
    assert.equal(D.gasse(s.cx + s.nx * 3, s.cz + s.nz * 3, 2, 1), false, 'zu weit weg: keine Gasse');
    assert.ok(D.gasse(s.cx + s.nx * 0.5, s.cz + s.nz * 0.5, GASSE.platt, 0));
    assert.ok(!D.imBand(s.cx, s.cz) && D.faktor(s.cx - s.nx, s.cz - s.nz, s.cx, s.cz) === 1, 'in der Gasse frei');
    assert.equal(D.gasse(s.cx, s.cz, GASSE.platt, 0), false, 'dieselbe Gasse nicht doppelt');
    assert.ok(D.gasse(s.cx, s.cz, GASSE.spreng, 1), 'gesprengt macht sie stärker'); assert.equal(D.luecken.length, 1); assert.equal(D.luecken[0][3], 1);
    const netz = D.lueckenNetz(); D.lueckenSetzen(netz); assert.ok(Math.abs(D.luecken[0][0] - s.cx) < 0.6 && D.luecken[0][2] === GASSE.spreng);
  } finally { D.luecken = alt; }
});

// 22.12. Dreckspritzer der Einschläge und Mündungsdruck im Liegen (client/dreckspray.mjs, client/effekte.mjs)
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { registerHooks } from 'node:module';
const DREI = new URL('../client/lib/three.module.js', import.meta.url).href; registerHooks({ resolve: (s, c, n) => (s === 'three' ? { url: DREI, shortCircuit: true } : n(s, c)) });
const THREE = await import('three'), { Effekte, MUENDUNG } = await import('../client/effekte.mjs'), { STUECK, LIEGEN, HALM_BREITE } = await import('../client/dreckspray.mjs');

const NR = Object.fromEntries(Object.entries(STUECK).map(([k, v]) => [v.nr, k]));
function effekte(boden = 'gras', hoehe = 0) {
  const e = new Effekte(new THREE.Scene()); e.untergrund = () => boden; e.hoehe = () => hoehe; e.material = (p, art) => (art === 'baum' ? 'holz' : 'erde'); return e;
}
const lebend = D => { const l = []; for (let k = 0; k < D.n; k++) if (D.leben[k] > 0) l.push(k); return l; };
const typen = D => new Set(lebend(D).map(k => NR[D.art[k * 4 + 1]]));

test('Bodeneinschlag: je Untergrund passende Stücke', () => {
  const erwartet = { gras: ['klumpen', 'halm', 'schleier'], wald: ['klumpen', 'blatt', 'schleier'], schlamm: ['tropfen', 'klumpen'], acker: ['klumpen', 'schleier'], wasser: ['tropfen', 'schleier'], schotter: ['stein', 'schleier'], asphalt: ['stein', 'schleier'] };
  for (const [u, l] of Object.entries(erwartet)) {
    const e = effekte(u); e.einschlag([0, 0, 0], [0, -0.1, 1], true, 'boden'); const t = typen(e.dreck);
    for (const typ of l) assert.ok(t.has(typ), `${u}: ${typ} fehlt (${[...t]})`);
    if (u !== 'gras') assert.ok(!t.has('halm') || u === 'wald', `${u}: keine Grashalme`);
  }
  const b = effekte(); b.einschlag([0, 1.2, 0], [0, 0, 1], false, 'baum'); const t = typen(b.dreck);
  assert.ok(t.has('span') && t.has('klumpen'), 'Baum: Späne und Rinde');
});

test('Stücke landen auf dem Boden und schweben nicht', () => {
  const e = effekte('gras', 2); e.einschlag([0, 2, 0], [0, -0.1, 1], true, 'boden'); const D = e.dreck;
  for (let i = 0; i < 40; i++) e.aktualisieren(0.05);   // 2 s
  for (const k of lebend(D)) {
    const typ = NR[D.art[k * 4 + 1]]; if (typ === 'schleier') continue;
    assert.ok(D.lag[k] === 1, `${typ} liegt nach 2 s noch nicht`); assert.ok(Math.abs(D.ort[k * 3 + 1] - 2) < 0.05, `${typ} auf Bodenhöhe (${D.ort[k * 3 + 1]})`);
  }
  for (let i = 0; i < 80; i++) e.aktualisieren(0.05);
  assert.equal(lebend(D).length, 0, 'nach 6 s ist alles vergangen'); e.aktualisieren(LIEGEN + 0.1); assert.equal(D.netz.visible, false, 'Netz wird ausgeschaltet');
});

test('Flacher Schuss reißt den Dreck nach vorn, steiler eher hoch', () => {
  const vorwaerts = d => { const e = effekte(); e.einschlag([0, 0, 0], d, true, 'boden'); const D = e.dreck; let s = 0, n = 0; for (const k of lebend(D)) { s += D.v[k * 3 + 2]; n++; } return s / n; };
  assert.ok(vorwaerts([0, -0.05, 1]) > 0.8, 'flach: nach vorn'); assert.ok(Math.abs(vorwaerts([0, -1, 0.001])) < 0.6, 'senkrecht: kaum nach vorn');
});

test('Mündungsdruck nur, wenn die Mündung tief über dem Boden ist', () => {
  const d = new THREE.Vector3(0, 0, 1);
  const zahl = (y, form = 'gewehr', boden = 'gras') => { const e = effekte(boden); for (let i = 0; i < 10; i++) e.muendungsdruck(new THREE.Vector3(0, y, 0), d, form); return lebend(e.dreck).length; };
  assert.equal(zahl(1.5), 0, 'stehend nichts'); assert.equal(zahl(MUENDUNG.hoch + 0.05), 0, 'knapp darüber nichts');
  const liegend = zahl(0.35); assert.ok(liegend > 20, `liegend wirbelt etwas auf (${liegend})`);
  assert.ok(zahl(0.35, 'mg') > liegend, 'MG stärker'); assert.ok(zahl(0.35, 'glimmen') < liegend, 'Schalldämpfer schwächer');
  const e = effekte('schlamm'); e.muendungsdruck(new THREE.Vector3(0, 0.35, 0), d, 'mg'); assert.ok(typen(e.dreck).has('tropfen'), 'Matsch spritzt');
  const g = effekte('gras'); g.muendungsdruck(new THREE.Vector3(0, 0.35, 0), d, 'mg'); assert.ok(typen(g.dreck).has('halm'), 'Gras wirbelt');
  const ohne = effekte(); ohne.muendungsdruck(new THREE.Vector3(0, 0.35, 0), new THREE.Vector3(0, -1, 0), 'mg'); assert.equal(lebend(ohne.dreck).length, 0, 'senkrecht nach unten: nichts');
});

test('Grafikstufe dünnt aus, Ringpuffer bleibt begrenzt', () => {
  const e = effekte(); e.menge = 0.5; e.einschlag([0, 0, 0], [0, -0.1, 1], true, 'boden'); const halb = lebend(e.dreck).length;
  const v = effekte(); v.einschlag([0, 0, 0], [0, -0.1, 1], true, 'boden'); assert.ok(halb < lebend(v.dreck).length * 0.7, 'halbe Menge');
  for (let i = 0; i < 500; i++) v.einschlag([0, 0, 0], [0, -0.1, 1], true, 'boden'); assert.ok(lebend(v.dreck).length <= v.dreck.n);
});

// 23.12. Gregor: „das herumfliegende Gras beim Schießen muss echter aussehen“ – Foto-Halme und Büschel, gebremst, legen sich flach hin
test('Grashalme: Büschel dabei, sinken langsam, liegen am Ende flach, Bild vorhanden', () => {
  const e = effekte(); e.einschlag([0, 0, 0], [0, -0.1, 1], true, 'boden'); const D = e.dreck; assert.ok(typen(D).has('bueschel'), 'Büschel mit Erdballen');
  let tief = 0; for (let i = 0; i < 60; i++) { e.aktualisieren(0.02); for (const k of lebend(D)) if (NR[D.art[k * 4 + 1]] === 'halm') tief = Math.min(tief, D.v[k * 3 + 1]); }
  assert.ok(tief > -2, `Halme fallen nicht wie Steine (${tief.toFixed(1)} m/s)`);
  for (let i = 0; i < 20; i++) e.aktualisieren(0.04);
  const gras = lebend(D).filter(k => STUECK[NR[D.art[k * 4 + 1]]].gras); assert.ok(gras.length > 10, 'Halme bleiben eine Weile liegen'); for (const k of gras) assert.equal(D.dreh[k * 2 + 1], 1, 'liegt flach');
  assert.equal(HALM_BREITE.length, 20); const g = fs.statSync(new URL('../client/welt/texturen/halme.webp', import.meta.url)).size; assert.ok(g > 20000 && g < 260 * 1024, `Halmbild klein (${g})`);
});

// 23.12. Erdfontäne der Explosionen (Artillerie, Panzer, Handgranate) aus demselben Baukasten
test('Erdfontäne: je Untergrund passende Stücke, größer mit der Stärke, eigener Vorrat', () => {
  const erwartet = { gras: ['strahl', 'klumpen', 'bueschel', 'halm', 'schleier'], wald: ['strahl', 'blatt'], schlamm: ['strahl', 'tropfen'], acker: ['strahl', 'klumpen', 'schleier'], wasser: ['strahl', 'tropfen'], asphalt: ['strahl', 'stein', 'schleier'], schotter: ['stein'] };
  for (const [u, l] of Object.entries(erwartet)) {
    const e = effekte(u); e.erdfontaene([0, 0, 0], 0, 2, u); const t = typen(e.auswurf); for (const typ of l) assert.ok(t.has(typ), `${u}: ${typ} fehlt (${[...t]})`);
    if (u !== 'gras') assert.ok(!t.has('halm') && !t.has('bueschel'), `${u}: kein Gras`); assert.equal(lebend(e.dreck).length, 0, 'Einschuss-Vorrat bleibt frei');
  }
  const hoch = [0, 1, 2, 3].map(s => { const e = effekte(); e.erdfontaene([0, 0, 0], 0, s, 'gras'); let h = 0; for (let i = 0; i < 80; i++) { e.aktualisieren(0.05); for (const k of lebend(e.auswurf)) if (e.auswurf.art[k * 4 + 1] === STUECK.klumpen.nr) h = Math.max(h, e.auswurf.ort[k * 3 + 1]); } return h; });
  [[2.5, 8], [6, 13], [12, 24], [20, 40]].forEach(([a, b], s) => assert.ok(hoch[s] > a && hoch[s] < b, `Stärke ${s}: ${hoch[s].toFixed(1)} m hoch`));
  const fern = effekte(), nah = effekte(); fern.auge = () => ({ x: 300, y: 2, z: 0 }); fern.erdfontaene([0, 0, 0], 0, 3, 'gras'); nah.erdfontaene([0, 0, 0], 0, 3, 'gras'); assert.ok(lebend(fern.auswurf).length < lebend(nah.auswurf).length * 0.3, 'fern viel weniger Stücke');
});

test('Erdfontäne: jedes Stück landet auf seinem Boden (Trichter, Hang), über Häusern vergeht es', () => {
  const hoehe = (x, z) => (Math.hypot(x, z) < 3 ? -1.2 : 0) + x * 0.15, e = effekte(), D = e.auswurf; D.hoehe = (x, z) => (z > 6 ? null : hoehe(x, z)); e.erdfontaene([0, 0, 0], 0, 2, 'gras'); let geprueft = 0;
  for (let i = 0; i < 160; i++) { e.aktualisieren(0.05); for (const k of lebend(D)) if (D.lag[k]) { const [x, y, z] = D.ort.slice(k * 3, k * 3 + 3); assert.ok(z <= 6.0001, 'nichts liegt im Haus'); assert.ok(Math.abs(y - hoehe(x, z)) < 0.08, `liegt auf (${(y - hoehe(x, z)).toFixed(2)} m)`); geprueft++; } }
  assert.ok(geprueft > 200); assert.equal(lebend(D).length, 0, 'nach 8 s vergangen');
});

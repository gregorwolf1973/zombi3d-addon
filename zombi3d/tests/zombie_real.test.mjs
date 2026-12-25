// Realistische Zombies (0.37.0): die zwölf Rocketbox-Menschen als Zombies – Arten und Standard, Zombie-Texturen (Lage, Größe, Zahl), Aussehen (nie zwei gleiche Zombies derselben Figur
// gleichzeitig), Bewegungen aus Mixamo (nur wenn gebaut) und der Weg vom Mensch zum Zombie.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { register } from 'node:module';
import { fileURLToPath, pathToFileURL } from 'node:url';
import * as THREE from '../client/lib/three.module.js';
import { ZOMBIE_NORMAL as ZOMBIE_TYPEN, ZOMBIE_TYPEN_ZIVIL, ZOMBIE_TYPEN_MILITAER, ZOMBIE_TYPEN_COMIC, ZOMBIE_TYPEN_REAL, ZOMBIE_SPAWN, ZOMBIE_GRUPPEN, ZOMBIE_NAMEN, zivilFigur, zombieGruppe, zombieModellNamen as alleModellNamen } from '../gemeinsam/regeln.mjs';
const zombieModellNamen = suche => alleModellNamen(suche).slice(0, ZOMBIE_TYPEN.length);   // ohne die Bosse (tests/boss.test.mjs)
import { MENSCH_ARTEN } from '../gemeinsam/menschen.mjs';
import { artenVorgabe, artenIndizes, beschreibung } from '../server/einstellungen.mjs';

const hier = path.dirname(fileURLToPath(import.meta.url));
register('data:text/javascript,' + encodeURIComponent(`export async function resolve(s, c, weiter) { return s === 'three' ? { url: ${JSON.stringify(pathToFileURL(path.join(hier, '../client/lib/three.module.js')).href)}, shortCircuit: true } : weiter(s, c); }`));
const { ZombieDarstellung } = await import('../client/zombiefiguren.mjs'), { ZOMBIE_VARIANTEN } = await import('../client/menschenmodelle.mjs');
const TEX = path.join(hier, '../client/modelle/zombies'), ASSETS = process.env.ASSET_DIR || path.join(hier, '../../assets');

test('Arten: zwölf Rocketbox-Zombies hinten angehängt, Standard des Servers, Gruppen und Namen', () => {
  assert.equal(ZOMBIE_TYPEN_ZIVIL.length + ZOMBIE_TYPEN_MILITAER.length, MENSCH_ARTEN.filter(a => !a.nur).length); assert.deepEqual(ZOMBIE_TYPEN.slice(-14), [...ZOMBIE_TYPEN_ZIVIL, ...ZOMBIE_TYPEN_MILITAER]);
  ZOMBIE_TYPEN_MILITAER.forEach((n, i) => { assert.equal(zivilFigur(ZOMBIE_TYPEN.indexOf(n)), 12 + i); assert.equal(zombieGruppe(n), 'militaer'); assert.ok(MENSCH_ARTEN[12 + i].soldat); });
  assert.deepEqual(ZOMBIE_SPAWN, [...ZOMBIE_TYPEN_ZIVIL, ...ZOMBIE_TYPEN_MILITAER].map(n => ZOMBIE_TYPEN.indexOf(n)));
  ZOMBIE_TYPEN_ZIVIL.forEach((n, i) => { assert.equal(n, 'zr_' + MENSCH_ARTEN[i].name); assert.equal(zivilFigur(ZOMBIE_TYPEN.indexOf(n)), i); assert.equal(zombieGruppe(n), 'zivil'); assert.ok(ZOMBIE_NAMEN[n], n); });
  assert.equal(zivilFigur(0), -1); assert.equal(zivilFigur(ZOMBIE_TYPEN.indexOf('zc_mann1')), -1); assert.equal(zivilFigur(ZOMBIE_TYPEN.length), -1);
  assert.deepEqual(ZOMBIE_GRUPPEN.map(g => g.id), ['zivil', 'militaer', 'comic', 'alt']); assert.equal(ZOMBIE_GRUPPEN.flatMap(g => g.liste).length, ZOMBIE_TYPEN.length);
  assert.equal(zombieGruppe('zc_mann1'), 'comic'); assert.equal(zombieGruppe('z_farmer'), 'alt');
  const v = artenVorgabe(); assert.ok([...ZOMBIE_TYPEN_ZIVIL, ...ZOMBIE_TYPEN_MILITAER].every(n => v[n]) && [...ZOMBIE_TYPEN_COMIC, ...ZOMBIE_TYPEN_REAL].every(n => !v[n]), 'Vorgabe: nur die realistischen');
  assert.deepEqual(artenIndizes({}), ZOMBIE_SPAWN); assert.deepEqual(artenIndizes({ zc_mann1: true }), [ZOMBIE_TYPEN.indexOf('zc_mann1')], 'Comic bleibt zuschaltbar');
  const b = beschreibung(); assert.equal(b.zombieArten.filter(a => a.gruppe === 'zivil').length, 12); assert.ok(b.zombieArten.every(a => ['zivil', 'militaer', 'comic', 'alt'].includes(a.gruppe))); assert.equal(b.zombieGruppen.length, 4);
  assert.ok(zombieModellNamen('?zombies=real').every(n => ZOMBIE_TYPEN_ZIVIL.includes(n)));
});

test('Zombie-Texturen: je Figur ein bis zwei Gesichter, 1024² WebP, Alpha-Maske des Oberteils, klein', async () => {
  const { default: sharp } = await import('sharp').catch(() => ({ default: null }));
  let summe = 0, anzahl = 0;
  for (const [i, a] of MENSCH_ARTEN.entries()) for (const v of [1, 2]) {
    const datei = path.join(TEX, `${a.name}_${v}.webp`), da = fs.existsSync(datei);
    assert.equal(da, ZOMBIE_VARIANTEN[i].includes(v), `${a.name} Gesicht ${v}`);
    if (!da) continue; anzahl++; summe += fs.statSync(datei).size;
    if (sharp) { const m = await sharp(datei).metadata(); assert.equal(m.width, 1024); assert.equal(m.height, 1024); assert.ok(m.hasAlpha, a.name + ' Alpha (Maske des Oberteils)'); }
  }
  assert.equal(anzahl, 27, '12 × 2 Zivilisten (Figur 10 nur ein Gesicht) + 2 × 2 Soldaten'); assert.ok(summe < 6e6, `zusammen ${(summe / 1024).toFixed(0)} KB`);
  assert.deepEqual(ZOMBIE_VARIANTEN[9], [2]);
});

test('Aussehen: unter den gezeichneten Zombies derselben Figur gleicht keiner dem anderen (Farbe × Gesicht × Körperstufe), verwandelte Menschen behalten ihre Farbe', () => {
  const zd = new ZombieDarstellung(new THREE.Scene(), ZOMBIE_TYPEN.map(() => null));
  for (const person of [0, 9, 11]) {
    zd.aktiv.clear(); const n = MENSCH_ARTEN[person].farben.length + 1, soll = n * ZOMBIE_VARIANTEN[person].length * 2, gesehen = new Set();
    for (let i = 0; i < soll; i++) { const l = zd.aussehenWaehlen(person, 'z' + i * 7); assert.ok(!gesehen.has(l.k), `${person}: ${l.k} doppelt bei Nr. ${i}`); gesehen.add(l.k); zd.aktiv.set('z' + i, { look: l }); assert.ok(ZOMBIE_VARIANTEN[person].includes(l.v) && l.st >= 0 && l.st <= 1 && l.farbe <= n - 1); }
    assert.equal(gesehen.size, soll);
  }
  zd.aktiv.clear(); for (let i = 0; i < 6; i++) { const l = zd.aussehenWaehlen(3, 'v' + i, 2); assert.equal(l.farbe, 2, 'verwandelter Mensch: seine Farbe'); zd.aktiv.set('v' + i, { look: l }); }
  assert.equal(new Set([...zd.aktiv.values()].map(f => f.look.k)).size, 4, 'nur Gesicht × Stufe wechseln: 2 × 2 Möglichkeiten (erst danach Wiederholung)');
  const a = new Set(); for (let i = 0; i < 40; i++) { zd.aktiv.clear(); a.add(zd.aussehenWaehlen(0, 'id' + i).k); } assert.ok(a.size > 6, 'bei freier Wahl entscheidet die ID: gestreut');
});

const gebaut = fs.existsSync(path.join(ASSETS, 'zombieanim', 'zr_mann_polo.glb'));
test('Bewegungen (assets/zombieanim/zr_*.glb, Mixamo, nur lokal gebaut): alle acht Clips, passende Knochen, klein', { skip: !gebaut && 'keine Mixamo-Dateien (öffentlicher Nachbau)' }, () => {
  const Z = ['Z_Crawl', 'Z_Tod_Kriech', 'Z_Schrei', 'Z_Ansatz', 'Z_Flug', 'Z_Fall', 'Z_Aufstehen', 'Z_Geduckt']; let summe = 0;
  for (const n of [...ZOMBIE_TYPEN_ZIVIL, ...ZOMBIE_TYPEN_MILITAER]) {
    const b = fs.readFileSync(path.join(ASSETS, 'zombieanim', n + '.glb')), json = JSON.parse(b.subarray(20, 20 + b.readUInt32LE(12)).toString('utf8')); summe += b.length;
    assert.deepEqual(json.animations.map(a => a.name).sort(), [...Z].sort(), n); assert.ok(json.scenes[0].extras.zombi3d.clipTempo.Z_Crawl > 0.2, n);
    const m = fs.readFileSync(path.join(hier, '../client/modelle/menschen', n.slice(3) + '.glb')), mj = JSON.parse(m.subarray(20, 20 + m.readUInt32LE(12)).toString('utf8')), knochen = new Set(mj.nodes.map(k => k.name));
    for (const k of json.nodes) assert.ok(knochen.has(k.name), `${n}: Knochen ${k.name}`);
  }
  assert.ok(summe < 1.5e6, `zusammen ${(summe / 1024).toFixed(0)} KB`);
});

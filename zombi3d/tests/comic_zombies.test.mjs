// Comic-Zombies (0.10.0): Auswahl und ?zombies=real, Dateien und Clips aller Arten, Größe 1,6–1,9 m (Darstellung und Trefferzonen), Server erzeugt nur Comic-Arten, Namensnennung.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { ZOMBIE_NORMAL as ZOMBIE_TYPEN, ZOMBIE_TYPEN_REAL, ZOMBIE_TYPEN_COMIC, ZOMBIE_TYPEN_ZIVIL, ZOMBIE_TYPEN_MILITAER, ZOMBIE_SPAWN, ZOMBIE_ART, zombieAuswahl, zombieModellNamen as alleModellNamen, zombieGroesse, zombieZufall, zombieTempoFaktor, ZOMBIE_NENNHOEHE } from '../gemeinsam/regeln.mjs';
const zombieModellNamen = suche => alleModellNamen(suche).slice(0, ZOMBIE_TYPEN.length);   // ohne die Bosse (tests/boss.test.mjs)
import { zielTreffer, KOERPER } from '../gemeinsam/schuss.mjs';
import { ZombieSystem } from '../server/zombies.mjs';
import { zombieClip } from '../client/animwahl.mjs';
import { ausOptionen } from '../server/einstellungen.mjs';
import { mulberry32 } from '../server/fundtabellen.mjs';

const hier = path.dirname(fileURLToPath(import.meta.url)), dir = path.join(hier, '..', 'client', 'modelle', 'figuren');
const glb = n => { const b = fs.readFileSync(path.join(dir, n + '.glb')), l = b.readUInt32LE(12); return JSON.parse(b.subarray(20, 20 + l).toString()); };

test('Auswahl: Standard = realistische Zombies (Rocketbox), ?zombies=comic|alt liefert die anderen Familien', () => {
  assert.deepEqual(zombieAuswahl(''), ZOMBIE_TYPEN_ZIVIL);
  assert.deepEqual(zombieAuswahl('?helden=real'), ZOMBIE_TYPEN_ZIVIL, 'Helden-Schalter ändert die Zombies nicht');
  assert.deepEqual(zombieAuswahl('?zombies=comic'), ZOMBIE_TYPEN_COMIC);
  assert.deepEqual(zombieAuswahl('?zombies=alt'), ['z_farmer', 'z_walker']);
  assert.deepEqual(zombieAuswahl('?a=1&zombies=alt'), ZOMBIE_TYPEN_REAL);
  assert.deepEqual(ZOMBIE_TYPEN.slice(0, 2), ZOMBIE_TYPEN_REAL, 'die alten Arten stehen vorn');
  assert.deepEqual(ZOMBIE_TYPEN.slice(2, 13), ZOMBIE_TYPEN_COMIC, 'Comic 2–12');
  assert.deepEqual(ZOMBIE_TYPEN.slice(13, 25), ZOMBIE_TYPEN_ZIVIL, 'die zwölf Rocketbox-Zombies (13–24)'); assert.deepEqual(ZOMBIE_TYPEN.slice(25), ZOMBIE_TYPEN_MILITAER, '0.48.0: Soldaten 25–26');
  assert.equal(new Set(ZOMBIE_TYPEN).size, ZOMBIE_TYPEN.length, 'keine doppelten Namen');
  assert.ok(ZOMBIE_TYPEN_COMIC.length >= 10 && ZOMBIE_TYPEN.length < 256);
});

test('Modellnamen je Netz-Index: jede Familie zeigt nur ihre Modelle; jede Datei und jedes LOD ist da', () => {
  const comic = zombieModellNamen('?zombies=comic'), real = zombieModellNamen('?zombies=real'), alt = zombieModellNamen('?zombies=alt');
  assert.deepEqual(zombieModellNamen(''), ZOMBIE_TYPEN, 'ohne Schalter zeigt jede Art ihr eigenes Modell (Arten je Level in der Verwaltung)');
  for (const l of [comic, real, alt]) { assert.equal(l.length, ZOMBIE_TYPEN.length); assert.ok(l.every(n => typeof n === 'string')); }
  assert.ok(comic.every(n => ZOMBIE_TYPEN_COMIC.includes(n)), 'Comic: nur Comic-Modelle');
  assert.ok(real.every(n => ZOMBIE_TYPEN_ZIVIL.includes(n)), 'real: nur die Rocketbox-Zombies');
  assert.ok(alt.every(n => ZOMBIE_TYPEN_REAL.includes(n)), 'alt: nur die älteren Modelle');
  assert.deepEqual(new Set(alt), new Set(ZOMBIE_TYPEN_REAL), 'in der alten Darstellung kommen alle alten vor');
  assert.deepEqual(new Set(comic), new Set(ZOMBIE_TYPEN_COMIC));
  assert.deepEqual(new Set(real), new Set(ZOMBIE_TYPEN_ZIVIL));
  for (const n of [...ZOMBIE_TYPEN_REAL, ...ZOMBIE_TYPEN_COMIC]) { assert.ok(fs.existsSync(path.join(dir, n + '.glb')), n + ' fehlt'); assert.ok(fs.existsSync(path.join(dir, n + '_lod.glb')), n + ' LOD fehlt'); }
});

test('Alle Comic-Arten: Clips vollständig (Stehen, Gehen, Rennen, Angriff, Treffer, Tod), klein, Spielgröße „fest“', () => {
  for (const n of ZOMBIE_TYPEN_COMIC) {
    const j = glb(n), clips = new Set(j.animations.map(a => a.name)), hat = x => clips.has(x);
    for (const c of ['Idle', 'Walk', 'Run', 'Death', 'HitReact']) assert.ok(hat(c), `${n}: ${c}`);
    assert.ok(hat('Idle_Attack') || hat('Punch'), `${n}: Angriff`);
    for (let i = 0; i < 6; i++) assert.ok(zombieClip(i, hat), `${n}: Netz-Animation ${i} hat keinen Clip`);
    assert.ok(j.scenes[0].extras?.zombi3d?.fest, n + ' fest (schon Spielgröße)');
    const kb = fs.statSync(path.join(dir, n + '.glb')).size / 1024, lod = fs.statSync(path.join(dir, n + '_lod.glb')).size / 1024;
    assert.ok(kb < 450 && lod < 120, `${n}: ${kb.toFixed(0)} KB / LOD ${lod.toFixed(0)} KB`);
    for (const t of j.images ?? []) assert.ok(t, 'Bild');
  }
  assert.ok(glb('zc_kriecher').animations.some(a => a.name === 'Crawl'), 'Kriecher hat den Kriech-Clip');
  for (const n of ZOMBIE_TYPEN_COMIC.filter(x => x !== 'zc_mixamo' && x !== 'zc_kriecher')) assert.ok(!/frau|female|kind/i.test(n), 'keine Frauen/Kinder');
});

test('Texturen der Comic-Zombies höchstens 512 × 512', () => {
  for (const n of ZOMBIE_TYPEN_COMIC) {
    const b = fs.readFileSync(path.join(dir, n + '.glb')), l = b.readUInt32LE(12), j = JSON.parse(b.subarray(20, 20 + l).toString()), bin = b.subarray(20 + l + 8);
    for (const im of j.images ?? []) { const v = j.bufferViews[im.bufferView], d = bin.subarray(v.byteOffset ?? 0, (v.byteOffset ?? 0) + v.byteLength); let w = 0, h = 0;
      if (d[0] === 0xff && d[1] === 0xd8) { for (let i = 2; i < d.length - 9;) { if (d[i] !== 0xff) { i++; continue; } const m = d[i + 1]; if (m >= 0xc0 && m <= 0xc3) { h = d.readUInt16BE(i + 5); w = d.readUInt16BE(i + 7); break; } i += 2 + d.readUInt16BE(i + 2); } }
      if (w) assert.ok(w <= 512 && h <= 512, `${n}: ${w}x${h}`); }
  }
});

test('Größe 1,6–1,9 m je Zombie-ID, deterministisch und gestreut', () => {
  let mn = 9, mx = 0, summe = 0; const N = 3000;
  for (let i = 1; i <= N; i++) { const g = zombieGroesse(String(i)); assert.equal(g, zombieGroesse(String(i)), 'deterministisch'); assert.ok(g >= 1.6 && g <= 1.9, g + ' m'); mn = Math.min(mn, g); mx = Math.max(mx, g); summe += g; }
  assert.ok(mn < 1.63 && mx > 1.87, `Spanne ${mn.toFixed(2)}–${mx.toFixed(2)}`);
  assert.ok(Math.abs(summe / N - 1.75) < 0.02, 'Mittel ~1,75 m');
  assert.equal(zombieGroesse(17), zombieGroesse('17'), 'Zahl und Text gleich');
  assert.notEqual(zombieZufall('5', 2), zombieZufall('5', 3), 'Salz ändert den Wert');
});

test('Trefferzonen skalieren mit der Größe (Kopf höher bei großen Zombies, bei kleinen tiefer)', () => {
  const gross = '1', klein = '2'; let a = null, b = null;
  for (let i = 1; i < 500 && !(a && b); i++) { const g = zombieGroesse(String(i)); if (g > 1.87 && !a) a = [String(i), g]; if (g < 1.63 && !b) b = [String(i), g]; }
  assert.ok(a && b, 'IDs gefunden');
  const kopfY = g => KOERPER.kopfY * g / ZOMBIE_NENNHOEHE;
  // Strahl waagerecht auf die Kopfhöhe des großen Zombies: trifft den Kopf des großen, verfehlt den Kopf des kleinen (dort fliegt er über den Kopf)
  const o = [0, kopfY(a[1]), -5], d = [0, 0, 1];
  assert.equal(zielTreffer(o, d, { x: 0, z: 0, y: 0, groesse: a[1] }, 0, 20)?.zone, 'kopf');
  assert.notEqual(zielTreffer([0, kopfY(a[1]) + 0.01, -5], d, { x: 0, z: 0, y: 0, groesse: b[1] }, 0, 20)?.zone, 'kopf', 'über dem Kopf des kleinen');
  assert.equal(zielTreffer([0, kopfY(b[1]), -5], d, { x: 0, z: 0, y: 0, groesse: b[1] }, 0, 20)?.zone, 'kopf');
  assert.equal(zielTreffer([0, KOERPER.kopfY, -5], d, { x: 0, z: 0, y: 0 }, 0, 20)?.zone, 'kopf', 'ohne Größe unverändert');
  void gross; void klein;
});

test('Server erzeugt standardmäßig nur die realistischen Zombies (gleich verteilt); Comic-Arten sind zuschaltbar, dicke und Kriecher haben eigene Körper', () => {
  const ab = [...ZOMBIE_TYPEN_ZIVIL, ...ZOMBIE_TYPEN_MILITAER]; assert.ok(ZOMBIE_SPAWN.every(i => ab.includes(ZOMBIE_TYPEN[i])) && ZOMBIE_SPAWN.length === ab.length);
  const rnd = mulberry32(7), z2 = new ZombieSystem({ welt: null, einst: ausOptionen({}), rnd }), zaehler = new Map(); z2.nachschubAn = false;
  for (let i = 0; i < 1100; i++) { const z = z2.spawn(i, 0); zaehler.set(z.typ, (zaehler.get(z.typ) ?? 0) + 1); assert.ok(ZOMBIE_SPAWN.includes(z.typ), 'typ ' + z.typ); }
  assert.equal(zaehler.size, ZOMBIE_SPAWN.length, 'alle realistischen Arten kommen vor');
  assert.ok([...zaehler.values()].every(n => n > 50), 'ungefähr gleich verteilt (14 Arten, je ≈ 79)');
  assert.ok(ZOMBIE_ART[ZOMBIE_TYPEN.indexOf('zc_kriecher')].koerper.rumpfOben < 0.8 && zombieTempoFaktor(ZOMBIE_TYPEN.indexOf('zc_kriecher')) < 0.6, 'Kriecher niedrig und langsam');
  assert.ok(ZOMBIE_ART[ZOMBIE_TYPEN.indexOf('zc_dicker')].koerper.rumpfR > KOERPER.rumpfR, 'Dicke: breiterer Rumpf');
  assert.equal(zombieTempoFaktor(ZOMBIE_TYPEN.indexOf('zc_mann1')), 1);
});

test('Namensnennung der CC-BY-Quellen (Nr. 4, Nr. 7) in CREDITS.md und im Spiel; keine CC-BY-Quelle ohne Eintrag', () => {
  const credits = fs.readFileSync(path.join(hier, '..', 'CREDITS.md'), 'utf8'), html = fs.readFileSync(path.join(hier, '..', 'client', 'index.html'), 'utf8');
  for (const [name, urheber, link] of [['Super Low-poly Stylized Zombies', 'Jungle Jim', 'sketchfab.com'], ['Cartoonish Low Poly Zombie', 'chaofrankj', 'sketchfab.com']]) {
    assert.ok(credits.includes(name) && credits.includes(urheber) && credits.includes(link), name + ' in CREDITS.md');
  }
  assert.ok(credits.includes('Quaternius') && /Zombie/.test(credits), 'Nr. 1 Quaternius (CC0)');
  assert.ok(/href="credits"/.test(html), 'Hinweis im Spiel unten links verlinkt die vollständige Namensnennung (CC BY 4.0 Abschnitt 3(a)(2): Link genügt)');
  for (const n of ZOMBIE_TYPEN_COMIC) assert.ok(credits.includes('`' + n + '`') || /zc_\*|Comic-Zombies/.test(credits), n);
});

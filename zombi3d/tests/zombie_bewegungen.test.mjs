// Zombie-Bewegungen (0.26.0): tote Kriecher liegen flach (auch ohne Mixamo-Dateien, auf jedem Todesweg), Clipwahl und Zeiten nach dem Server,
// Netz (merkmal, /info, 'kiZeiten'), die Darstellung selbst (zombiefiguren.mjs in Node) und – falls vorhanden – die gebauten Dateien in assets/zombieanim.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { register } from 'node:module';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { Client } from '@colyseus/sdk';
import * as THREE from '../client/lib/three.module.js';
import { zombieSonderClip, sonderRate, ZOMBIE_ZEITEN } from '../client/animwahl.mjs';
import { haltungSoll } from '../client/zombiehaltung.mjs';
import { flachClip, knochenKarte } from '../client/zombieflach.mjs';
import { zombieZeiten } from '../server/ki_treffer.mjs';
import { Zombie } from '../server/zombieschema.mjs';
import { zombieKopieren } from '../server/netzfeld.mjs';
import { starte } from '../server/index.mjs';
import { ZA, ROLLE, MERKMAL_KRIECHT, MERKMAL_GEDUCKT, ZOMBIE_NORMAL as ZOMBIE_TYPEN, zombieMerkmal } from '../gemeinsam/regeln.mjs';
import { freierPort, bis } from './hilfe.mjs';
import { sys, offenerPlatz, jaeger } from './ki_hilfe.mjs';

const hier = path.dirname(fileURLToPath(import.meta.url)), FIGUREN = path.join(hier, '../client/modelle/figuren');
const ASSETS = process.env.ASSET_DIR || path.join(hier, '../../assets');
const Z_CLIPS = ['Z_Crawl', 'Z_Tod_Kriech', 'Z_Schrei', 'Z_Ansatz', 'Z_Flug', 'Z_Fall', 'Z_Aufstehen', 'Z_Geduckt'];
const alle = n => Z_CLIPS.includes(n) || n === 'Tot_Flach', nurFlach = n => n === 'Tot_Flach';
const MANN = ZOMBIE_TYPEN.indexOf('zc_mann1'), KRIECHER = ZOMBIE_TYPEN.indexOf('zc_kriecher');

test('Clipwahl: tote Kriecher immer flach – mit Mixamo der Todesclip, ohne ihn die gerechnete Haltung', () => {
  for (const o of [{ verletzt: true }, { kriecher: true }]) {
    assert.equal(zombieSonderClip(ZA.sterben, o, alle).clip, 'Z_Tod_Kriech'); assert.equal(zombieSonderClip(ZA.sterben, o, nurFlach).clip, 'Tot_Flach');
  }
  assert.equal(zombieSonderClip(ZA.sterben, {}, alle), null, 'andere sterben wie bisher');
});

test('Clipwahl: ohne Dateien gilt die bisherige Darstellung; Kriecher-Arten behalten ihre Bewegungen', () => {
  for (let i = 0; i < 11; i++) for (const o of [{}, { verletzt: true }, { geduckt: true }, { lauerer: true }, { kriecher: true }]) {
    if (i === ZA.sterben && (o.verletzt || o.kriecher)) continue;
    assert.equal(zombieSonderClip(i, o, nurFlach), null, `${i} ${JSON.stringify(o)}`);
    if (o.kriecher && i !== ZA.sterben) assert.equal(zombieSonderClip(i, o, alle), null);
  }
});

test('Clipwahl: jede Haltung bekommt ihre Bewegung', () => {
  const w = (i, o = {}) => zombieSonderClip(i, o, alle)?.clip ?? null;
  assert.deepEqual([w(ZA.schrei), w(ZA.ansatz), w(ZA.sprung), w(ZA.liegen), w(ZA.aufstehen)], ['Z_Schrei', 'Z_Ansatz', 'Z_Flug', 'Z_Fall', 'Z_Aufstehen']);
  assert.deepEqual([w(ZA.gehen, { geduckt: true }), w(ZA.stehen, { geduckt: true }), w(ZA.gehen)], ['Z_Geduckt', 'Z_Geduckt', null]);
  assert.deepEqual([w(ZA.gehen, { verletzt: true }), w(ZA.rennen, { verletzt: true }), w(ZA.angreifen, { verletzt: true }), w(ZA.liegen, { verletzt: true })], Array(4).fill('Z_Crawl'));
  const lauerer = zombieSonderClip(ZA.liegen, { lauerer: true }, alle); assert.ok(lauerer.halt && lauerer.clip === 'Z_Aufstehen', 'der Lauerer liegt so, wie er aufsteht');
});

test('Zeiten: die Clips werden an die Server-Zeiten angepasst', () => {
  const zeiten = zombieZeiten({ staerke: 'schwer' });
  for (const [i, clipS, soll] of [[ZA.ansatz, 0.4, zeiten.sprungVorlauf], [ZA.sprung, 1.2, zeiten.sprungFlug], [ZA.schrei, 2.2, zeiten.schreiS], [ZA.aufstehen, 2.6, zeiten.aufstehS]]) {
    const w = zombieSonderClip(i, {}, alle, zeiten); assert.ok(Math.abs(clipS / sonderRate(w, clipS) - soll) < 1e-9, `Animation ${i}`);
  }
  const fall = zombieSonderClip(ZA.liegen, {}, alle, zeiten), r = sonderRate(fall, 1.55); assert.ok(r >= 1 && 1.55 / r <= zeiten.liegtS, 'Sturz endet vor dem Aufstehen');
  assert.equal(sonderRate(zombieSonderClip(ZA.liegen, {}, alle, { ...ZOMBIE_ZEITEN, liegtS: 10 }), 1.55), 1, 'lange Liegezeit bremst den Sturz nicht');
  const gehen = zombieSonderClip(ZA.rennen, { verletzt: true }, alle);
  assert.equal(sonderRate(gehen, 5, 1.5, 0.45), 2.6, 'nach oben begrenzt'); assert.ok(Math.abs(sonderRate(gehen, 5, 0.6, 0.5) - 1.2) < 1e-9);
  assert.deepEqual({ ...ZOMBIE_ZEITEN }, zombieZeiten({ staerke: 'normal' }), 'Vorgabe des Clients = Stärke normal');
});

test('Haltung: Tote werden nie gekippt; mit eigener Bewegung entfällt das prozedurale Kippen', () => {
  for (const echt of [false, true]) assert.deepEqual(haltungSoll(ZA.sterben, MERKMAL_KRIECHT, MANN, 1, echt), { neigung: 0, hoch: 0, vor: 0, stauch: 1 });
  for (const [anim, merkmal] of [[ZA.gehen, MERKMAL_KRIECHT], [ZA.ansatz, 0], [ZA.sprung, 0], [ZA.schrei, ROLLE.kreischer], [ZA.rennen, MERKMAL_GEDUCKT]]) {
    assert.notEqual(haltungSoll(anim, merkmal, MANN, 0.2).neigung, 0); assert.deepEqual(haltungSoll(anim, merkmal, MANN, 0.2, true), { neigung: 0, hoch: 0, vor: 0, stauch: 1 });
  }
  assert.ok(haltungSoll(ZA.liegen, MERKMAL_KRIECHT, MANN, 0.28, true).hoch > 0.2, 'Bogen beim Hinfallen in die Kriechhaltung'); assert.equal(haltungSoll(ZA.liegen, MERKMAL_KRIECHT, MANN, 1, true).hoch, 0);
  assert.ok(haltungSoll(ZA.liegen, ROLLE.lauerer, MANN, 0.8, true).stauch > 1.01, 'Lauerer atmet weiter');
});

test('Jeder Todesweg lässt einen Kriecher als Kriecher sterben (Schuss, Überfahren, Explosion); spätere Spieler sehen ihn so', () => {
  const o = offenerPlatz(20), s = sys({ trefferfolgen: true });
  for (const art of [{ rueck: 0.25, taumel: 0.3 }, { rueck: 1.6, taumel: 0.9 }, { rueck: 1.5, taumel: 0.8 }]) for (const imSturz of [true, false]) {
    const z = jaeger(s, o.x, o.z + 8, 's0', MANN);
    s.treffer(z, 23.8, o.x, o.z, 's0', { bein: 23.8 }); s.treffer(z, 23.8, o.x, o.z, 's0', { bein: 23.8 }); assert.ok(z.kriecht);
    if (!imSturz) z.liegt = null;
    assert.ok(s.treffer(z, z.lp + 100, o.x, o.z, null, art));
    const netz = new Zombie(); zombieKopieren(netz, z);
    assert.equal(netz.anim, ZA.sterben); assert.ok(netz.merkmal & MERKMAL_KRIECHT); assert.equal(netz.merkmal, zombieMerkmal(z));
  }
});

// Skelett eines echten Zombie-Modells aus dem JSON-Teil der GLB (ohne Netz): Gelenke werden Knochen, Namen wie beim GLTFLoader
function skelettAus(name) {
  const b = fs.readFileSync(name.startsWith('zr_') ? path.join(FIGUREN, '..', 'menschen', name.slice(3) + '.glb') : path.join(FIGUREN, name + '.glb')), json = JSON.parse(b.subarray(20, 20 + b.readUInt32LE(12)).toString('utf8'));
  const gelenke = new Set(json.skins.flatMap(s => s.joints)), vergeben = new Map();
  const bauen = i => {
    const n = json.nodes[i], o = gelenke.has(i) ? new THREE.Bone() : new THREE.Group();
    const roh = THREE.PropertyBinding.sanitizeNodeName(n.name ?? 'n' + i), k = vergeben.get(roh) ?? 0; vergeben.set(roh, k + 1); o.name = k ? `${roh}_${k}` : roh;
    if (n.translation) o.position.fromArray(n.translation); if (n.rotation) o.quaternion.fromArray(n.rotation); if (n.scale) o.scale.fromArray(n.scale);
    for (const c of n.children ?? []) o.add(bauen(c));
    return o;
  };
  const szene = new THREE.Group(); for (const i of json.scenes[json.scene ?? 0].nodes) szene.add(bauen(i)); szene.updateMatrixWorld(true);
  return szene;
}
const ort = (m, n) => new THREE.Vector3().setFromMatrixPosition(m.get(n).matrixWorld);

test('Flache Haltung auf allen Zombie-Skeletten: Rumpf und Kopf am Boden, waagrecht; die Bindehaltung bleibt unverändert', () => {
  for (const name of ZOMBIE_TYPEN) {
    const szene = skelettAus(name), m = knochenKarte(szene), vorher = ort(m, 'Head'), clip = flachClip(szene);
    assert.ok(clip, name); assert.equal(clip.name, 'Tot_Flach'); assert.ok(ort(m, 'Head').distanceTo(vorher) < 1e-5, name + ': Skelett wiederhergestellt');
    assert.ok(vorher.y > 0.9, name + ' steht vorher');
    const mixer = new THREE.AnimationMixer(szene); mixer.clipAction(clip).play(); mixer.update(0.2); szene.updateMatrixWorld(true);
    const kopf = ort(m, 'Head'), hueft = ort(m, 'Hips'), brust = ort(m, 'Spine2');
    for (const [teil, p] of [['Kopf', kopf], ['Hüfte', hueft], ['Brust', brust]]) assert.ok(p.y > -0.2 && p.y < 0.4, `${name}: ${teil} ${p.y.toFixed(2)} m`);
    const rumpf = kopf.clone().sub(hueft); assert.ok(Math.abs(rumpf.y) / rumpf.length() < 0.35 && rumpf.z > 0.3, `${name}: Oberkörper liegt (${rumpf.toArray().map(v => v.toFixed(2))})`);
    for (const f of ['LeftFoot', 'RightFoot']) { const p = ort(m, f); assert.ok(p.y < 0.55 && p.z < hueft.z - 0.2, `${name}: ${f} hinten und unten (${p.y.toFixed(2)})`); }
  }
});

test('Darstellung (zombiefiguren.mjs): tote Kriecher liegen auch beim späten Sehen, Vorrat sauber, Lauerer holt nichts nach', async () => {
  const three = pathToFileURL(path.join(hier, '../client/lib/three.module.js')).href;
  register('data:text/javascript,' + encodeURIComponent(`export async function resolve(s, c, weiter) { return s === 'three' ? { url: ${JSON.stringify(three)}, shortCircuit: true } : weiter(s, c); }`));
  const { ZombieDarstellung } = await import('../client/zombiefiguren.mjs');
  const knochen = new THREE.Bone(); knochen.name = 'Hips'; const szene = new THREE.Group(); szene.add(knochen);
  const clip = (name, dauer) => new THREE.AnimationClip(name, dauer, [new THREE.VectorKeyframeTrack('Hips.position', [0, dauer], [0, 0, 0, 0, dauer, 0])]);
  const clips = Object.fromEntries([['Idle', 1], ['Walk', 1], ['Run', 1], ['Death', 2], ['HitReact', 0.5], ['Tot_Flach', 0.5], ['Z_Tod_Kriech', 1.6], ['Z_Crawl', 5], ['Z_Aufstehen', 2.4], ['Z_Fall', 1.5]].map(([n, d]) => [n, clip(n, d)]));
  const daten = ZOMBIE_TYPEN.map(() => ({ szene, clips, tempo: { Z_Crawl: 0.45 }, skala: 1 }));
  const zd = new ZombieDarstellung(new THREE.Scene(), daten), kam = new THREE.PerspectiveCamera(60, 1, 0.1, 100); kam.position.set(0, 3, 8); kam.lookAt(0, 0, 0);
  const z = (id, anim, merkmal = 0, typ = MANN) => ({ id, typ, x: 0, z: 0, blick: 0, anim, merkmal });
  const lauf = (liste, sek) => { for (let t = 0; t < sek - 1e-9; t += 0.05) zd.aktualisieren(0.05, liste, kam, () => 0); };
  const f = id => zd.aktiv.get(id), laeuft = id => f(id).mixer._actions.filter(a => a.isScheduled()).map(a => a.getClip().name);

  lauf([z('1', ZA.rennen, MERKMAL_KRIECHT)], 0.5); assert.equal(f('1').aktiv.getClip().name, 'Z_Crawl');
  const kriech = f('1').aktiv; lauf([z('1', ZA.angreifen, MERKMAL_KRIECHT)], 0.2); assert.equal(f('1').aktiv, kriech); assert.ok(kriech.time > 0.5, 'Kriechen läuft weiter, kein Neustart'); assert.equal(kriech.timeScale, 2);
  lauf([z('1', ZA.sterben, MERKMAL_KRIECHT)], 3); assert.equal(f('1').aktiv.getClip().name, 'Z_Tod_Kriech'); assert.ok(Math.abs(f('1').koerper.rotation.x) < 1e-6, 'nicht gekippt'); assert.ok(f('1').aktiv.time > 1.59);
  // später beigetreten: sofort das Ende
  lauf([z('2', ZA.sterben, MERKMAL_KRIECHT), z('3', ZA.sterben, 0, KRIECHER)], 0.05);
  for (const id of ['2', '3']) { assert.equal(f(id).aktiv.getClip().name, 'Z_Tod_Kriech'); assert.ok(f(id).aktiv.time > 1.59); assert.ok(knochenVon(f(id)).position.y > 1.55, 'Endhaltung sichtbar'); }
  // aus dem Vorrat: nichts von der letzten Verwendung läuft weiter
  lauf([], 0.05); lauf([z('4', ZA.gehen)], 0.05); assert.deepEqual(laeuft('4'), ['Walk']);
  // Lauerer liegt lange und steht dann in der vorgesehenen Zeit auf
  lauf([z('5', ZA.liegen, ROLLE.lauerer)], 30); assert.equal(f('5').aktiv.getClip().name, 'Z_Aufstehen'); assert.equal(f('5').aktiv.time, 0);
  lauf([z('5', ZA.aufstehen, ROLLE.lauerer)], 0.2); assert.ok(f('5').aktiv.time < 0.8, 'nicht die Liegezeit nachholen: ' + f('5').aktiv.time);
  // ohne Mixamo-Dateien: die gerechnete flache Haltung, auch aus dem gekippten Kriechen
  const ohne = new ZombieDarstellung(new THREE.Scene(), ZOMBIE_TYPEN.map(() => ({ szene, clips: { Run: clips.Run, Death: clips.Death, Tot_Flach: clips.Tot_Flach }, tempo: {}, skala: 1 })));
  for (let i = 0; i < 20; i++) ohne.aktualisieren(0.05, [z('9', ZA.rennen, MERKMAL_KRIECHT)], kam, () => 0);
  assert.ok(ohne.aktiv.get('9').koerper.rotation.x > 1.2, 'kriecht wie bisher');
  ohne.aktualisieren(0.05, [z('9', ZA.sterben, MERKMAL_KRIECHT)], kam, () => 0);
  assert.equal(ohne.aktiv.get('9').aktiv.getClip().name, 'Tot_Flach'); assert.ok(Math.abs(ohne.aktiv.get('9').koerper.rotation.x) < 1e-6, 'sofort flach, kein Aufrichten');
});
function knochenVon(figur) { let k; figur.koerper.traverse(o => { if (o.isBone) k ??= o; }); return k; }

test('Server: /info nennt assets/zombieanim, der Beitritt bekommt die Zeiten, eine Änderung der Stärke schickt sie neu', async () => {
  const port = await freierPort(), dir = fs.mkdtempSync(path.join((await import('node:os')).tmpdir(), 'zanim-'));
  fs.mkdirSync(path.join(dir, 'zombieanim')); fs.writeFileSync(path.join(dir, 'zombieanim', 'zc_mann1.glb'), 'x');
  const server = await starte({ port, leise: true, assetDir: dir, optionen: { zombies_grund: 0, zombies_je_spieler: 0, horde_je_spieler: 0, bots: 0 } });
  try {
    const info = await (await fetch(`http://127.0.0.1:${port}/info`)).json(); assert.deepEqual(info.zombieanim, ['zc_mann1']); assert.deepEqual(info.anim, [], 'Helden-Ordner unberührt');
    const c = await new Client(`http://127.0.0.1:${port}`).joinOrCreate('zombi3d', { name: 'Anna' }), bekommen = [];
    c.onMessage('kiZeiten', m => bekommen.push(m)); c.onMessage('*', () => {});
    assert.ok(await bis(() => bekommen.length === 1)); assert.deepEqual(bekommen[0], zombieZeiten({ staerke: 'normal' }));
    const { SpielRaum } = await import('../server/raum.mjs'), raum = [...SpielRaum.alle][0], vorher = { ...raum.einst };
    raum.einst.ki = { ...raum.einst.ki, staerke: 'schwer' }; raum.einstellungenGeaendert(vorher);
    assert.ok(await bis(() => bekommen.length === 2)); assert.equal(bekommen[1].aufstehS, zombieZeiten({ staerke: 'schwer' }).aufstehS);
    await c.leave();
  } finally { await server.gracefullyShutdown(false).catch(() => {}); fs.rmSync(dir, { recursive: true, force: true }); }
});

const gebaut = fs.existsSync(path.join(ASSETS, 'zombieanim'));
test('Gebaute Dateien (assets/zombieanim): je Art alle Clips, passende Knochen, klein', { skip: !gebaut && 'keine Mixamo-Dateien (öffentlicher Nachbau)' }, () => {
  let summe = 0;
  for (const name of ZOMBIE_TYPEN) {
    const datei = path.join(ASSETS, 'zombieanim', name + '.glb'); assert.ok(fs.existsSync(datei), name);
    const b = fs.readFileSync(datei), json = JSON.parse(b.subarray(20, 20 + b.readUInt32LE(12)).toString('utf8')); summe += b.length;
    assert.deepEqual(json.animations.map(a => a.name).sort(), [...Z_CLIPS].sort(), name);
    const knochen = knochenKarte(skelettAus(name)); for (const n of json.nodes) assert.ok(knochen.has(THREE.PropertyBinding.sanitizeNodeName(n.name)), `${name}: Knochen ${n.name}`);
    assert.ok(json.scenes[0].extras.zombi3d.clipTempo.Z_Crawl > 0.2, name);
  }
  assert.ok(summe < 2.8e6, `zusammen (0.48.0: + 2 Soldaten je 84 KB) ${(summe / 1024).toFixed(0)} KB`);
});

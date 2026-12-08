// Zombie-Bewegungen aus Mixamo (Adobe, nur lokal vorhanden, NIE ins Repository) auf die Zombie-Skelette übertragen.
// Aufruf: node zombie_anim.mjs [art,art,…|alle] [ausgabeordner]
//   Quellen: ~/code/zombi3d-quellen/mixamo/zombie/*.fbx (ohne Haut, Standard-Mixamo-Skelett, 30 fps)
//   Ziel:    ASSET_DIR/zombieanim/<art>.glb (Standard ~/code/zombi3d-addon/assets/zombieanim) – nur Animationsspuren; eigener Ordner, damit anim/ (Helden) unberührt bleibt
// Ablauf je Zombie-Modell: retarget.mjs (Ruhepose-Angleichung; Quaternius-Skelett mit Knoten „Body“ und freien Füßen eigens zugeordnet) → Ausschnitt → Wurzelbewegung entfernen
// (die Position bestimmt der Server) → am Hautnetz auf den Boden setzen (je Bild; Sprunghöhe auf die Höhe des Spiels gestaucht) → GLB (meshopt).
// Die Dauer passt der Client an die Server-Zeiten an (client/animwahl.mjs zombieSonderClip); Schleifen bekommen ihr gemessenes Bodentempo (clipTempo, m/s).
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import * as THREE from 'three';
import { Document, NodeIO } from '@gltf-transform/core';
import { ALL_EXTENSIONS } from '@gltf-transform/extensions';
import { resample, prune, meshopt } from '@gltf-transform/functions';
import { MeshoptEncoder, MeshoptDecoder } from 'meshoptimizer';
import { skelett, umsetzen, ZUORDNUNG } from './retarget.mjs';
import { fbxLesen, alsDokument } from './mixamo_anim.mjs';
import { ZOMBIE_TYPEN } from '../../zombi3d/gemeinsam/regeln.mjs';
import { SPRUNG_HOEHE } from '../../zombi3d/client/zombiehaltung.mjs';

const HOME = os.homedir(), QUELLEN = path.join(HOME, 'code/zombi3d-quellen/mixamo/zombie');
const HIER = path.dirname(new URL(import.meta.url).pathname), FIGUREN = path.join(HIER, '../../zombi3d/client/modelle/figuren'), MENSCHEN = path.join(HIER, '../../zombi3d/client/modelle/menschen');
const FPS = 30, JEDES = 2;   // übertragen mit 30 Bildern/s, gespeichert wird jedes zweite (kleine Datei; dazwischen blendet der Mischer)

// [Name im Spiel, FBX ohne .fbx, von, bis (s; null = ganz), Optionen]
//   hueft: 'fest' = Hüfte bleibt über dem Standpunkt | 'schleife' = Pendeln bleibt, Wandern nicht;  vor: Hüfte so viel m vor den Standpunkt (liegende Körper mittig)
//   dreh: [von, bis] (Anteil der Dauer) – beginnt um 180° gedreht und wendet sich in diesem Abschnitt nach vorn
//   luft: Sprung – Höhe über dem Boden auf SPRUNG_HOEHE stauchen;  tempo: Bodentempo der Schleife messen;  kopfAb: am Ende liegt der Kopf am Boden (Hals nachsenken)
export const CLIPS = [
  ['Z_Crawl', 'Zombie Crawl', 0, null, { hueft: 'schleife', vor: 0.22, tempo: ['LeftHand', 'RightHand'] }],
  ['Z_Tod_Kriech', 'Prone Death', 0, 1.6, { hueft: 'fest', vor: 0.15, kopfAb: true }],
  ['Z_Schrei', 'Zombie Scream', 0.3, 2.5, { hueft: 'schleife' }],
  ['Z_Ansatz', 'Jump Attack', 0, 0.4, { hueft: 'fest' }],
  ['Z_Flug', 'Jump Attack', 0.4, 1.6, { hueft: 'fest', luft: true }],
  ['Z_Fall', 'Knocked Down', 0.35, 1.9, { hueft: 'fest', vor: 0.1 }],
  ['Z_Aufstehen', 'Zombie Stand Up', 0.6, 3.2, { hueft: 'fest', dreh: [0.3, 0.8] }],   // liegt anfangs wie am Ende von Z_Fall (Kopf nach hinten) und dreht sich beim Aufrichten nach vorn
  ['Z_Geduckt', 'Crouched Walking', 0, null, { hueft: 'schleife', tempo: ['LeftFoot', 'RightFoot'] }],
];

// Quaternius-Skelett (zc_quat, zc_kriecher): Root → Body → Hips → Spine …, Beine am Body, Füße frei am Root
const Q_ZU = Object.fromEntries([...['Hips', 'Spine', 'Spine2', 'Neck', 'Head', 'LeftShoulder', 'LeftArm', 'LeftForeArm', 'LeftHand', 'RightShoulder', 'RightArm', 'RightForeArm', 'RightHand', 'LeftUpLeg', 'LeftLeg', 'LeftFoot', 'RightUpLeg', 'RightLeg', 'RightFoot'].map(n => [n, n]), ['Body', 'Hips']]);
const KETTE = { Hips: 'Spine', Spine: 'Spine2', Spine2: 'Neck', Neck: 'Head', LeftShoulder: 'LeftArm', LeftArm: 'LeftForeArm', RightShoulder: 'RightArm', RightArm: 'RightForeArm',
  LeftUpLeg: 'LeftLeg', LeftLeg: 'LeftFoot', RightUpLeg: 'RightLeg', RightLeg: 'RightFoot' };
const IDENT = Object.fromEntries(Object.keys(ZUORDNUNG).map(k => [k, k]));
const istQuat = sk => sk.nach.has('Body') && sk.nach.has('LeftFoot') && sk.liste[sk.liste[sk.nach.get('LeftFoot')].eltern]?.name === 'Root';
// Rocketbox-Figuren (zr_<Figur>, 0.37.0): Mixamo-Namen, Rumpf und Schlüsselbeine behalten ihre Form (wie bei den Menschen, tools/menschen_bauen.mjs OHNE_ANGLEICHUNG)
const RB_OHNE = ['LeftShoulder', 'RightShoulder', 'Hips', 'Spine', 'Spine1', 'Spine2', 'LeftFoot', 'RightFoot'];
const optionenFuer = sk => istQuat(sk)
  ? { zuordnung: Q_ZU, kind: { ...KETTE, LeftForeArm: 'Middle1.L', RightForeArm: 'Middle1.R' }, kindQ: { 'Middle1.L': 'LeftHand', 'Middle1.R': 'RightHand' }, huefte: 'Body', fuesse: [{ fuss: 'LeftFoot', bein: 'LeftLeg' }, { fuss: 'RightFoot', bein: 'RightLeg' }] }
  : { zuordnung: IDENT, kindQ: { LeftHandMiddle1: 'LeftHandMiddle1', RightHandMiddle1: 'RightHandMiddle1' }, ohneAngleichung: RB_OHNE };

const io = new NodeIO().registerExtensions(ALL_EXTENSIONS).registerDependencies({ 'meshopt.encoder': MeshoptEncoder, 'meshopt.decoder': MeshoptDecoder });

// Zielmodell: Skelett und Hautnetz (Punkte mit Gelenken und Gewichten, nach Körperteil sortiert)
async function ziel(art) {
  const rb = art.startsWith('zr_'), doc = await io.read(rb ? path.join(MENSCHEN, art.slice(3) + '.glb') : path.join(FIGUREN, art + '.glb'));
  if (rb) for (const S of ['Left', 'Right']) {   // Hilfsknoten für die Handrichtung (den Menschen-GLB fehlt er): ab dem Handgelenk 9 cm in Richtung Unterarm → Hand
    const knoten = doc.getRoot().listNodes(), hand = knoten.find(n => n.getName() === S + 'Hand'), arm = knoten.find(n => n.getName() === S + 'ForeArm'), h = doc.createNode(S + 'HandMiddle1');
    const w = hand.getWorldMatrix(), a = arm.getWorldMatrix(), d = new THREE.Vector3(w[12] - a[12], w[13] - a[13], w[14] - a[14]).normalize().multiplyScalar(0.09);
    const dreh = new THREE.Quaternion().setFromRotationMatrix(new THREE.Matrix4().fromArray(w)).invert(); d.applyQuaternion(dreh); h.setTranslation([d.x, d.y, d.z]); hand.addChild(h);
  }
  const sk = skelett(doc), netze = [];
  for (const knoten of doc.getRoot().listNodes()) {
    const mesh = knoten.getMesh(), haut = knoten.getSkin(); if (!mesh || !haut) continue;
    const gelenke = haut.listJoints(), ibm = haut.getInverseBindMatrices(), invers = gelenke.map((_, i) => new THREE.Matrix4().fromArray(ibm.getElement(i, [])));
    const teil = gelenke.map(g => { for (let k = g; k && gelenke.includes(k); k = k.getParentNode()) { const n = k.getName(); if (n === 'Head') return 'kopf'; if (/^(Hips|Spine\d?|Neck\d?)$/.test(n)) return k === g ? 'rumpf' : ''; if (/^(Left|Right)/.test(n)) return ''; } return ''; });
    for (const p of mesh.listPrimitives()) {
      const P = p.getAttribute('POSITION'), J = p.getAttribute('JOINTS_0'), W = p.getAttribute('WEIGHTS_0'), n = P.getCount(), punkte = [];
      for (let i = 0; i < n; i++) {
        const j = J.getElement(i, []), w = W.getElement(i, []), s = w.reduce((a, b) => a + b, 0) || 1;
        let max = 0; for (let k = 1; k < 4; k++) if (w[k] > w[max]) max = k;
        punkte.push({ p: P.getElement(i, []), j, w: w.map(x => x / s), teil: teil[j[max]] });
      }
      netze.push({ gelenke, invers, punkte });
    }
  }
  return { doc, sk, netze };
}

// Eine Haltung (Bild f) ins Zielmodell schreiben
function stellen(z, r, huefte, f) {
  for (const b of z.sk.liste) { b.knoten.setRotation(b.r.toArray()); b.knoten.setTranslation(b.t.toArray()); }
  for (const [n, d] of r.rot) z.sk.liste[z.sk.nach.get(n)].knoten.setRotation(Array.from(d.subarray(f * 4, f * 4 + 4)));
  z.sk.liste[z.sk.nach.get(huefte)].knoten.setTranslation(Array.from(r.hueft.subarray(f * 3, f * 3 + 3)));
  for (const [n, d] of r.fuesse) z.sk.liste[z.sk.nach.get(n)].knoten.setTranslation(Array.from(d.subarray(f * 3, f * 3 + 3)));
}
const weltVon = (z, name) => { const m = z.sk.liste[z.sk.nach.get(name)].knoten.getWorldMatrix(); return new THREE.Vector3(m[12], m[13], m[14]); };
// Höhen der Hautpunkte in der eingestellten Haltung
function hoehen(z) {
  const alle = [], rumpf = [], kopf = [];
  for (const n of z.netze) {
    const m = n.gelenke.map((g, i) => new THREE.Matrix4().fromArray(g.getWorldMatrix()).multiply(n.invers[i]).elements);
    for (const q of n.punkte) {
      let y = 0; const [x0, y0, z0] = q.p;
      for (let k = 0; k < 4; k++) { const w = q.w[k]; if (!w) continue; const e = m[q.j[k]]; y += w * (e[1] * x0 + e[5] * y0 + e[9] * z0 + e[13]); }
      alle.push(y); if (q.teil === 'rumpf') rumpf.push(y); else if (q.teil === 'kopf') kopf.push(y);
    }
  }
  const s = a => Float64Array.from(a).sort();
  return { alle: s(alle), rumpf: s(rumpf), kopf: s(kopf) };
}
const anteil = (a, q) => (a.length ? a[Math.min(a.length - 1, Math.floor(q * a.length))] : null);

// Weltverschiebung (dx, dy, dz) auf Hüfte (bzw. Body) und freie Füße eines Bildes legen
function schiebenEinen(z, n, d, f, v) {
  const eltern = z.sk.liste[z.sk.nach.get(n)].knoten.getParentNode(), lokal = v.clone();
  if (eltern?.getWorldMatrix) { const dreh = new THREE.Quaternion(), s = new THREE.Vector3(); new THREE.Matrix4().fromArray(eltern.getWorldMatrix()).decompose(new THREE.Vector3(), dreh, s); lokal.applyQuaternion(dreh.invert()).divide(s); }
  d[f * 3] += lokal.x; d[f * 3 + 1] += lokal.y; d[f * 3 + 2] += lokal.z;
}
function schieben(z, r, huefte, f, v) { for (const [n, d] of [[huefte, r.hueft], ...r.fuesse]) schiebenEinen(z, n, d, f, v); }
// Körper eines Bildes um die senkrechte Achse durch die Hüfte drehen: Hüfte (bzw. Body) und freie Füße, Drehung und Lage
function drehen(z, r, huefte, f, winkel) {
  const mitte = weltVon(z, 'Hips'), dreh = new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), winkel), neu = [];
  for (const n of [huefte, ...r.fuesse.keys()]) {
    const knoten = z.sk.liste[z.sk.nach.get(n)].knoten, eltern = new THREE.Quaternion(); const el = knoten.getParentNode();
    if (el?.getWorldMatrix) new THREE.Matrix4().fromArray(el.getWorldMatrix()).decompose(new THREE.Vector3(), eltern, new THREE.Vector3());
    const q = eltern.clone().invert().multiply(dreh).multiply(eltern).multiply(new THREE.Quaternion().fromArray(r.rot.get(n), f * 4));
    const p = weltVon(z, n), ziel = p.clone().sub(mitte).applyQuaternion(dreh).add(mitte);
    neu.push([n, q, ziel.sub(p)]);
  }
  for (const [n, q, v] of neu) { q.toArray(r.rot.get(n), f * 4); schiebenEinen(z, n, n === huefte ? r.hueft : r.fuesse.get(n), f, v); }
}
const teilstueck = (a, el, i0, i1) => a.slice(i0 * el, (i1 + 1) * el);

// Ein Clip für ein Zielmodell: übertragen, ausschneiden, Wurzel entfernen, auf den Boden setzen
function bauClip(z, quelle, [name, , von, bis, o]) {
  const opt = optionenFuer(z.sk), huefte = opt.huefte ?? 'Hips';
  const voll = umsetzen(z.sk, quelle.sk, quelle.clip, opt);
  const i0 = Math.round(von * FPS), i1 = Math.min(voll.zeiten.length - 1, bis === null ? voll.zeiten.length - 1 : Math.round(bis * FPS)), n = i1 - i0 + 1;
  const r = { rot: new Map([...voll.rot].map(([k, d]) => [k, teilstueck(d, 4, i0, i1)])), hueft: teilstueck(voll.hueft, 3, i0, i1), fuesse: new Map([...voll.fuesse].map(([k, d]) => [k, teilstueck(d, 3, i0, i1)])) };
  r.zeiten = Float32Array.from({ length: n }, (_, i) => voll.zeiten[i0 + i] - voll.zeiten[i0]);
  r.dauer = r.zeiten[n - 1];
  // Wurzelbewegung: Hüfte waagrecht über den Standpunkt
  const lage = []; for (let f = 0; f < n; f++) { stellen(z, r, huefte, f); lage.push(weltVon(z, 'Hips')); }
  const mittel = lage.reduce((a, p) => a.add(p), new THREE.Vector3()).divideScalar(n), drift = lage[n - 1].clone().sub(lage[0]);
  for (let f = 0; f < n; f++) {
    const p = lage[f], soll = new THREE.Vector3(0, p.y, o.vor ?? 0);
    if (o.hueft === 'schleife') { const t = n > 1 ? f / (n - 1) - 0.5 : 0; soll.x += p.x - mittel.x - drift.x * t; soll.z += p.z - mittel.z - drift.z * t; }
    stellen(z, r, huefte, f); schieben(z, r, huefte, f, new THREE.Vector3(soll.x - p.x, 0, soll.z - p.z));
  }
  if (o.dreh) for (let f = 0; f < n; f++) {
    const t = Math.min(1, Math.max(0, (f / (n - 1) - o.dreh[0]) / (o.dreh[1] - o.dreh[0]))), winkel = Math.PI * (1 - t * t * (3 - 2 * t)); if (winkel < 1e-4) continue;
    stellen(z, r, huefte, f); drehen(z, r, huefte, f, winkel);
  }
  // Boden: je Bild so heben oder senken, dass der Körper aufliegt (liegend zählt der Rumpf: Glieder dürfen ein wenig einsinken, damit er nicht schwebt)
  const boden = [];
  for (let f = 0; f < n; f++) {
    stellen(z, r, huefte, f); const h = hoehen(z), liegt = o.kopfAb || weltVon(z, 'Hips').y - anteil(h.alle, 0.005) < 0.4;
    const tief = anteil(h.alle, liegt ? 0.01 : 0.002), rumpf = anteil(h.rumpf, 0.02);
    boden.push(liegt && rumpf !== null ? Math.max(tief, rumpf - 0.05) : tief);
  }
  let dy;
  if (o.luft) {   // Sprung: Bodenabstand stauchen (am Anfang und Ende steht er auf dem Boden)
    const hoch = Math.max(...boden), basisA = boden[0], basisE = boden[n - 1];
    dy = boden.map((b, f) => { const grund = basisA + (basisE - basisA) * f / (n - 1), c = Math.max(0, b - Math.min(grund, b)); return c * SPRUNG_HOEHE / Math.max(0.1, hoch - Math.min(basisA, basisE)) - b; });
  } else dy = boden.map((_, f) => { let s = 0, k = 0; for (let g = Math.max(0, f - 2); g <= Math.min(n - 1, f + 2); g++) { s += boden[g]; k++; } return -Math.min(s / k, boden[f] + 0.02); });
  for (let f = 0; f < n; f++) { stellen(z, r, huefte, f); schieben(z, r, huefte, f, new THREE.Vector3(0, dy[f] + 0.008, 0)); }
  // Toter Kriecher: der Kopf liegt am Ende genau auf – bei dicken Bäuchen den Hals nach und nach senken, bei großen Köpfen heben
  if (o.kopfAb) {
    const hals = r.rot.get('Neck'), knoten = z.sk.liste[z.sk.nach.get('Neck')].knoten, alt = hals.slice();
    const neigen = winkel => { for (let f = 0; f < n; f++) {
      stellen(z, r, huefte, f); knoten.setRotation(Array.from(alt.subarray(f * 4, f * 4 + 4)));
      const eltern = new THREE.Quaternion(); new THREE.Matrix4().fromArray(knoten.getParentNode().getWorldMatrix()).decompose(new THREE.Vector3(), eltern, new THREE.Vector3());
      const t = Math.min(1, Math.max(0, (f / (n - 1) - 0.25) / 0.6)), dreh = new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(1, 0, 0), winkel * t * t * (3 - 2 * t));
      const q = eltern.clone().invert().multiply(dreh).multiply(eltern).multiply(new THREE.Quaternion().fromArray(alt, f * 4)); q.toArray(hals, f * 4);
    } };
    // hoch in der Luft → senken; tief im Boden (große Köpfe) → heben
    for (let winkel = 0, i = 0; i < 14; i++) { stellen(z, r, huefte, n - 1); const k = anteil(hoehen(z).kopf, 0.02); if (k === null || (k <= 0.05 && k >= -0.06)) break; winkel = Math.min(1.3, Math.max(-0.8, winkel + Math.max(-0.2, Math.min(0.2, k * 0.9)))); neigen(winkel); }
  }
  // Bodentempo einer Schleife: mittlere Rückwärtsgeschwindigkeit der tragenden Hände/Füße
  let tempo = null;
  if (o.tempo) {
    const glieder = o.tempo.map(g => (z.sk.nach.has(g) ? g : g.replace('Hand', 'ForeArm')));   // das Quaternius-Skelett hat keine Hände
    const bahn = glieder.map(() => []); for (let f = 0; f < n; f++) { stellen(z, r, huefte, f); glieder.forEach((g, i) => bahn[i].push(weltVon(z, g))); }
    let summe = 0, zeit = 0;
    for (const b of bahn) { const unten = Math.min(...b.map(p => p.y)); for (let f = 1; f < n; f++) { const v = b[f - 1].z - b[f].z; if (v > 0 && b[f].y < unten + 0.07) { summe += v; zeit += r.zeiten[f] - r.zeiten[f - 1]; } } }
    tempo = zeit > 0 ? +(summe / zeit).toFixed(3) : null;
  }
  stellen(z, r, huefte, n - 1); const e = hoehen(z);
  const ende = { kopf: anteil(e.kopf, 0.02), kopfOben: anteil(e.kopf, 0.98), rumpf: anteil(e.rumpf, 0.02), rumpfOben: anteil(e.rumpf, 0.98) };
  return { name, r, huefte, tempo, ende };
}

async function bauen(arten, ausDir) {
  const quellen = new Map();
  for (const [, datei] of CLIPS) {
    if (quellen.has(datei)) continue;
    const p = path.join(QUELLEN, datei + '.fbx'); if (!fs.existsSync(p)) { console.warn('fehlt:', p); quellen.set(datei, null); continue; }
    const { doc, clip } = alsDokument(await fbxLesen(p)); quellen.set(datei, { sk: skelett(doc), clip });
  }
  await Promise.all([MeshoptEncoder.ready, MeshoptDecoder.ready]);
  fs.mkdirSync(ausDir, { recursive: true });
  let summe = 0;
  for (const art of arten) {
    const z = await ziel(art);
    const clips = CLIPS.filter(c => quellen.get(c[1])).map(c => bauClip(z, quellen.get(c[1]), c));
    const doc = new Document(), buf = doc.createBuffer(), szene = doc.createScene('Anim'), knoten = new Map(), tempo = {};
    const acc = (t, a) => doc.createAccessor().setType(t).setArray(Float32Array.from(a)).setBuffer(buf);
    const holen = n => { if (!knoten.has(n)) { const k = doc.createNode(n); knoten.set(n, k); szene.addChild(k); } return knoten.get(n); };
    for (const c of clips) {
      const n = c.r.zeiten.length, wahl = Array.from({ length: n }, (_, i) => i).filter(i => i % JEDES === 0 || i === n - 1);
      const aus = (d, el) => { const a = new Float32Array(wahl.length * el); wahl.forEach((f, i) => a.set(d.subarray(f * el, f * el + el), i * el)); return a; };
      const an = doc.createAnimation(c.name), zeit = acc('SCALAR', aus(c.r.zeiten, 1));
      const kanal = (nm, daten, pfad, el) => { const s = doc.createAnimationSampler().setInterpolation('LINEAR').setInput(zeit).setOutput(acc(el === 4 ? 'VEC4' : 'VEC3', aus(daten, el))); an.addSampler(s).addChannel(doc.createAnimationChannel().setTargetNode(holen(nm)).setTargetPath(pfad).setSampler(s)); };
      for (const [nm, d] of c.r.rot) kanal(nm, d, 'rotation', 4);
      kanal(c.huefte, c.r.hueft, 'translation', 3);
      for (const [nm, d] of c.r.fuesse) kanal(nm, d, 'translation', 3);
      if (c.tempo) tempo[c.name] = c.tempo;
    }
    szene.setExtras({ zombi3d: { quelle: 'Mixamo', clipTempo: tempo } });
    await doc.transform(resample({ tolerance: 1e-3 }), prune({ keepLeaves: true }), meshopt({ encoder: MeshoptEncoder, level: 'high' }));
    const datei = path.join(ausDir, art + '.glb'); await io.write(datei, doc);
    const kb = fs.statSync(datei).size / 1024; summe += kb;
    const tod = clips.find(c => c.name === 'Z_Tod_Kriech')?.ende;
    console.log(`${art}: ${clips.length} Clips, ${kb.toFixed(0)} KB, Tempo ${JSON.stringify(tempo)}${tod ? ` | tot: Kopf ${tod.kopf?.toFixed(2)}–${tod.kopfOben?.toFixed(2)} m, Rumpf ${tod.rumpf?.toFixed(2)}–${tod.rumpfOben?.toFixed(2)} m` : ''}`);
  }
  console.log(`zusammen ${summe.toFixed(0)} KB → ${ausDir}`);
}

if (process.argv[1] && path.resolve(process.argv[1]) === new URL(import.meta.url).pathname) {
  const [a = 'alle', aus = path.join(HOME, 'code/zombi3d-addon/assets/zombieanim')] = process.argv.slice(2);
  await bauen(a === 'alle' ? ZOMBIE_TYPEN : a.split(','), path.resolve(aus));
}

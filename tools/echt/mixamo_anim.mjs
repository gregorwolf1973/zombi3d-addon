// Mixamo-Animationen (Adobe, nur lokal vorhanden, NIE ins Repository) auf die sechs Helden übertragen.
// Aufruf: node mixamo_anim.mjs [held,held,…|alle] [ausgabeordner] [figur]
//   Quellen: ~/code/zombi3d-quellen/mixamo/<figur>/{pistole_paket.zip,gewehr_paket.zip,pistole_schiessen.fbx} (Standard-Figur swatguy; die FBX der Pakete enthalten nur das Skelett)
//   Ziel:    ASSET_DIR/anim/<held>.glb  (Standard ~/code/zombi3d-addon/assets/anim) – nur Animationsspuren, Knoten heißen wie die Gelenke der Held-GLB (Hips, LeftArm …)
// Ablauf je FBX: FBXLoader (Node, three 0.160 mit examples aus ~/code/zombi3d-quellen/fbxlib) → Skelett + Clip als gltf-transform-Dokument (Meter) → retarget.mjs (umsetzen, Identitäts-Zuordnung
// Mixamo → Mixamo mit Ruhepose-Angleichung, deshalb gehen auch Helden mit abweichender Bindepose) → Wurzelbewegung (Hips-XZ) wird entfernt, ihr Betrag ergibt das Tempo des Clips (m/s)
// → Keyframe-Reduktion (resample) und Quantisierung (meshopt) → eine GLB je Held. Finger werden nicht animiert (die Haltung kommt zur Laufzeit aus waffenlage.json).
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { execFileSync } from 'node:child_process';
import { pathToFileURL } from 'node:url';
import * as THREE from 'three';
import { Document, NodeIO } from '@gltf-transform/core';
import { ALL_EXTENSIONS } from '@gltf-transform/extensions';
import { resample, prune, meshopt } from '@gltf-transform/functions';
import { MeshoptEncoder, MeshoptDecoder } from 'meshoptimizer';
import { skelett, umsetzen, fk, ruhe, ZUORDNUNG, ABSATZ_HELDEN, FLACHE_FUESSE, bodenVersatz, KIT_ZU, KIT_KIND, KIT_KIND_Q, KIT_FUESSE } from './retarget.mjs';

const HOME = os.homedir(), QUELLEN = path.join(HOME, 'code/zombi3d-quellen'), FBXLIB = path.join(QUELLEN, 'fbxlib/node_modules/three/examples/jsm/loaders/FBXLoader.js');
const HIER = path.dirname(new URL(import.meta.url).pathname), FIGUREN = path.join(HIER, '../../zombi3d/client/modelle/figuren');
export const HELDEN = ['soldat', 'lena', 'mara', 'susi', 'ronny', 'mia', 'kai', 'finn', 'nora', 'lea', 'jana', 'kim', 'romy', 'greta', 'rb_polizist', 'rb_feuerwehr', 'rb_bau', 'rb_monteur', 'rb_sanitaeter', 'rb_lieferant', 'rb_polizistin', 'bw_m5', 'bw_m6', 'bw_f1', 'bw_f2'];   // Comic-Helden (matt, lis, sam, shaun) gehen nur ausdrücklich: Versuch vom 27.11. verworfen (Proportionen)
// Comic-Helden (Kit-Skelett, 0.12.0): gespiegelte Zuordnung, Hüfte = Body, Füße am Root nachgeführt
const istKitSk = sk => sk.nach.has('Middle1.L');
const optionenFuer = sk => istKitSk(sk) ? { zuordnung: KIT_ZU, kind: KIT_KIND, kindQ: KIT_KIND_Q, huefte: 'Body', spiegeln: true, fuesse: KIT_FUESSE } : { zuordnung: IDENT, kindQ: KIND_ID };
const huefteVon = sk => istKitSk(sk) ? 'Body' : 'Hips';

// Clip-Tabelle: [Name im Spiel, Paket, FBX-Name ohne .fbx, Art]. Art: 'schleife' (Standard), 'einmal', 'bewegung' (Tempo aus Wurzelbewegung messen; Schleife).
// Namen: P_ = Pistole, G_ = Gewehr/Schrot; Richtungen F B L R FL FR BL BR (vorwärts, rückwärts, links, rechts, schräg). Links/Rechts der Pistolen-Strafes ergibt sich aus der Wurzelbewegung.
const R8 = { F: 'forward', B: 'backward', L: 'left', R: 'right', FL: 'forward left', FR: 'forward right', BL: 'backward left', BR: 'backward right' };
export const CLIPS = [
  ['P_Idle', 'pistole', 'pistol idle'], ['P_Walk', 'pistole', 'pistol walk', 'bewegung'], ['P_Run', 'pistole', 'pistol run', 'bewegung'],
  ['P_WalkBack', 'pistole', 'pistol walk backward', 'bewegung'], ['P_RunBack', 'pistole', 'pistol run backward', 'bewegung'],
  ['P_StrafeX', 'pistole', 'pistol strafe', 'bewegung'], ['P_StrafeY', 'pistole', 'pistol strafe (2)', 'bewegung'],
  ['P_Kneel_Idle', 'pistole', 'pistol kneeling idle'], ['P_Kneel_In', 'pistole', 'pistol stand to kneel', 'einmal'], ['P_Kneel_Out', 'pistole', 'pistol kneel to stand', 'einmal'],
  ['G_Idle', 'gewehr', 'idle'], ['G_Aim', 'gewehr', 'idle aiming'], ['G_Crouch_Idle', 'gewehr', 'idle crouching'], ['G_Crouch_Aim', 'gewehr', 'idle crouching aiming'],
  ...Object.entries(R8).flatMap(([k, v]) => [
    [`G_Walk_${k}`, 'gewehr', `walk ${v}`, 'bewegung'], [`G_Run_${k}`, 'gewehr', `run ${v}`, 'bewegung'],
    [`G_Sprint_${k}`, 'gewehr', `sprint ${v}`, 'bewegung'], [`G_CrouchWalk_${k}`, 'gewehr', `walk crouching ${v}`, 'bewegung']]),
];
const FIRE = ['P_Fire', 'schuss', 'pistole_schiessen'];   // eigene Datei (mit Haut, groß), Einmal-Clip

// ---------- FBX lesen
let FBXLoader;
const sauber = n => n.replace(/^mixamorig\d*:?/, '');   // auch „mixamorig5:“ (Exporte ohne Haut)
export async function fbxLesen(datei) {
  if (!FBXLoader) { globalThis.window ??= { URL: { createObjectURL: () => '', revokeObjectURL() {} } };   // Texturen der Haut-FBX werden nicht gebraucht
    globalThis.document ??= { createElementNS: () => ({ addEventListener() {}, removeEventListener() {}, set src(v) {}, style: {} }) }; FBXLoader = (await import(pathToFileURL(FBXLIB))).FBXLoader; }
  const b = fs.readFileSync(datei);
  return new FBXLoader().parse(b.buffer.slice(b.byteOffset, b.byteOffset + b.byteLength), '');
}
// FBX-Objekt → gltf-transform-Dokument (Skelett in Metern + ein Clip), damit retarget.mjs es wie die UAL-GLB lesen kann
export function alsDokument(obj) {
  const M = 0.01, doc = new Document(), buf = doc.createBuffer(), szene = doc.createScene('s'), kan = new Map(), knoten = new Map();
  obj.traverse(o => { if (o.isBone && !(o.parent?.isBone && o.parent.name === o.name)) kan.set(sauber(o.name), o); });
  for (const [n, b] of kan) knoten.set(n, doc.createNode(n).setTranslation(b.position.toArray().map(v => v * M)).setRotation(b.quaternion.toArray()));
  for (const [n, b] of kan) { const p = b.parent?.isBone ? sauber(b.parent.name) : null; (p && knoten.has(p) ? knoten.get(p) : szene).addChild(knoten.get(n)); }
  const haut = doc.createSkin('h'); for (const k of knoten.values()) haut.addJoint(k);
  const acc = (t, a) => doc.createAccessor().setType(t).setArray(Float32Array.from(a)).setBuffer(buf);
  const clip = obj.animations[0], an = doc.createAnimation('c');
  for (const t of clip.tracks) {
    const i = t.name.lastIndexOf('.'), bn = sauber(t.name.slice(0, i)), prop = t.name.slice(i + 1), k = knoten.get(bn); if (!k || (prop !== 'quaternion' && prop !== 'position')) continue;
    const s = doc.createAnimationSampler().setInterpolation('LINEAR').setInput(acc('SCALAR', t.times)).setOutput(acc(prop === 'quaternion' ? 'VEC4' : 'VEC3', prop === 'position' ? Array.from(t.values, v => v * M) : t.values));
    an.addSampler(s).addChannel(doc.createAnimationChannel().setTargetNode(k).setTargetPath(prop === 'quaternion' ? 'rotation' : 'translation').setSampler(s));
  }
  return { doc, clip: an };
}
const IDENT = Object.fromEntries(Object.keys(ZUORDNUNG).map(k => [k, k]));
const KIND_ID = { LeftHandMiddle1: 'LeftHandMiddle1', RightHandMiddle1: 'RightHandMiddle1' };

// ---------- Ziel-Skelette der Helden
const io = new NodeIO().registerExtensions(ALL_EXTENSIONS).registerDependencies({ 'meshopt.encoder': MeshoptEncoder, 'meshopt.decoder': MeshoptDecoder });
async function zielSkelett(held) { return skelett(await io.read(path.join(FIGUREN, held + '.glb'))); }

// Wurzelbewegung entfernen: lineare Drift der Hüfte in der Welt-XZ-Ebene abziehen (bleibt Schwingen/Wippen); die Hüftposition liegt im Raum des Elternknotens (Root mit eigener Ruhedrehung),
// darum erst in die Welt drehen (R = Weltdrehung des Elternknotens). Rückgabe: Drift dx (links +) / dz (vorwärts +) in Metern des Helden.
function ohneWurzel(hueft, R) {
  const n = hueft.length / 3, v = new THREE.Vector3(), Ri = R.clone().invert();
  const welt = Array.from({ length: n }, (_, i) => v.set(hueft[i * 3], hueft[i * 3 + 1], hueft[i * 3 + 2]).applyQuaternion(R).clone());
  const dx = welt[n - 1].x - welt[0].x, dz = welt[n - 1].z - welt[0].z, aus = new Float32Array(hueft.length);
  welt.forEach((w, i) => { const f = n > 1 ? i / (n - 1) : 0; w.x -= dx * f; w.z -= dz * f; w.applyQuaternion(Ri); aus.set([w.x, w.y, w.z], i * 3); });
  return { hueft: aus, dx, dz };
}
// ---------- Hauptbau
async function bauen(helden, ausDir, figur) {
  const q = path.join(QUELLEN, 'mixamo', figur), tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'mixamo-')), ordner = {};
  for (const p of ['pistole', 'gewehr']) { ordner[p] = path.join(tmp, p); fs.mkdirSync(ordner[p]); execFileSync('unzip', ['-o', '-q', path.join(q, p + '_paket.zip'), '-d', ordner[p]]); }
  ordner.schuss = q;
  const ziele = Object.fromEntries(await Promise.all(helden.map(async h => [h, await zielSkelett(h)])));
  const wurzelR = Object.fromEntries(helden.map(h => { const sk = ziele[h], i = sk.nach.get(huefteVon(sk)), e = sk.liste[i].eltern; return [h, e < 0 ? new THREE.Quaternion() : fk(sk, ruhe(sk))[e].r]; }));   // Weltdrehung des Hüft-Elternknotens
  const ergebnis = Object.fromEntries(helden.map(h => [h, { clips: [], tempo: {}, info: [] }]));
  const tabelle = [...CLIPS, [...FIRE, 'einmal']];
  for (const [name, paket, fbx, art] of tabelle) {
    const datei = path.join(ordner[paket], fbx + '.fbx'); if (!fs.existsSync(datei)) { console.warn('fehlt:', datei); continue; }
    const obj = await fbxLesen(datei), { doc, clip } = alsDokument(obj), qs = skelett(doc);
    for (const h of helden) {
      const r = umsetzen(ziele[h], qs, clip, { ...optionenFuer(ziele[h]), handMitUnterarm: !istKitSk(ziele[h]), absatz: ABSATZ_HELDEN.includes(h), ohneAngleichung: FLACHE_FUESSE, boden: bodenVersatz(h, 'mixamo', art === 'bewegung') }), w = ohneWurzel(r.hueft, wurzelR[h]);
      // Füße (Kit, am Root) um dieselbe Drift wie die Hüfte zurücknehmen
      for (const [fn, fp] of r.fuesse ?? []) { const m = fp.length / 3, R = wurzelR[h], Ri = R.clone().invert(), v = new THREE.Vector3();
        for (let i = 0; i < m; i++) { const f = m > 1 ? i / (m - 1) : 0; v.set(fp[i * 3], fp[i * 3 + 1], fp[i * 3 + 2]).applyQuaternion(R); v.x -= w.dx * f; v.z -= w.dz * f; v.applyQuaternion(Ri); fp.set([v.x, v.y, v.z], i * 3); } }
      let n = name;
      if (istKitSk(ziele[h])) n = n.replace(/_(F|B)?(L|R)$/, (m, a = '', s) => '_' + a + (s === 'L' ? 'R' : 'L'));   // gespiegelt: links ↔ rechts
      const e = ergebnis[h];
      e.clips.push({ name: n, art: art ?? 'schleife', r, hueft: w.hueft, dauer: r.dauer });
      if (art === 'bewegung') {
        const v = Math.hypot(w.dx, w.dz) / r.dauer;
        e.tempo[n] = +v.toFixed(3); e.info.push(`${n}:${v.toFixed(2)}${w.dx > 0.05 ? 'L' : w.dx < -0.05 ? 'R' : ''}`);
        e.richt ??= {}; e.richt[n] = [+(w.dx / r.dauer).toFixed(3), +(w.dz / r.dauer).toFixed(3)];
      }
    }
    // Rechts/links der Pistolen-Strafes aus der Wurzelbewegung (Held-Maßstab egal, nur Vorzeichen): +X der Mixamo-Figur = links
    process.stdout.write('.');
  }
  console.log();
  await Promise.all([MeshoptEncoder.ready, MeshoptDecoder.ready]);
  fs.mkdirSync(ausDir, { recursive: true });
  for (const h of helden) {
    const e = ergebnis[h];
    // P_StrafeX/Y → P_StrafeL/R nach Vorzeichen der seitlichen Wurzelbewegung (+X = links)
    for (const k of ['P_StrafeX', 'P_StrafeY']) { const v = e.richt?.[k]; if (!v) continue; const neu = v[0] > 0 ? 'P_StrafeL' : 'P_StrafeR'; e.clips.find(c => c.name === k).name = neu; e.tempo[neu] = e.tempo[k]; delete e.tempo[k]; }
    const doc = new Document(), buf = doc.createBuffer(), szene = doc.createScene('Anim'), knoten = new Map();
    const acc = (t, a) => doc.createAccessor().setType(t).setArray(Float32Array.from(a)).setBuffer(buf);
    const sk = ziele[h], namen = new Set(Object.keys(istKitSk(sk) ? KIT_ZU : ZUORDNUNG));
    for (const b of sk.liste) if (namen.has(b.name)) { const k = doc.createNode(b.name); knoten.set(b.name, k); szene.addChild(k); }
    for (const c of e.clips) {
      const an = doc.createAnimation(c.name), zeit = acc('SCALAR', c.r.zeiten);
      const kanal = (nm, daten, pfad, el) => { const s = doc.createAnimationSampler().setInterpolation('LINEAR').setInput(zeit).setOutput(acc(el === 4 ? 'VEC4' : 'VEC3', daten)); an.addSampler(s).addChannel(doc.createAnimationChannel().setTargetNode(knoten.get(nm)).setTargetPath(pfad).setSampler(s)); };
      for (const [nm, d] of c.r.rot) kanal(nm, d, 'rotation', 4);
      kanal(huefteVon(sk), c.hueft, 'translation', 3);
      for (const [fn, fp] of c.r.fuesse ?? []) kanal(fn, fp, 'translation', 3);
    }
    szene.setExtras({ zombi3d: { quelle: 'Mixamo', clipTempo: e.tempo } });
    await doc.transform(resample({ tolerance: 2e-4 }), prune(), meshopt({ encoder: MeshoptEncoder, level: 'high' }));
    const ziel = path.join(ausDir, h + '.glb'); await io.write(ziel, doc);
    console.log(`${h}: ${e.clips.length} Clips, ${(fs.statSync(ziel).size / 1024).toFixed(0)} KB → ${ziel}\n  Tempo ${e.info.join(' ')}`);
  }
  fs.rmSync(tmp, { recursive: true, force: true });
}

if (process.argv[1] && path.resolve(process.argv[1]) === new URL(import.meta.url).pathname) {
  const [a = 'alle', aus = path.join(HOME, 'code/zombi3d-addon/assets/anim'), figur = 'swatguy'] = process.argv.slice(2);
  await bauen(a === 'alle' ? HELDEN : a.split(','), path.resolve(aus), figur);
}

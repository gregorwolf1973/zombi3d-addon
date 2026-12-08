// Baut spielfertige Figuren-GLB (Sketchfab, CC BY 4.0; Clips aus der Quaternius Universal Animation Library, CC0 per Retargeting).
// Aufruf: node figur_bauen.mjs <schlüssel…|alle> [ausgabe]   Schlüssel siehe FIGUREN. Ausgabe Standard: ../../zombi3d/client/modelle/figuren
// Ablauf je Figur: Basis backen (basis.mjs: Meter, Y oben, Blick +Z, kanonische Mixamo-Namen) → Spec-Gloss in Metall-Rauheit → Clips übertragen (retarget.mjs)
// → Texturen verkleinern (JPEG/WebP) → Dreiecke reduzieren → (Zombies) LOD → Meshopt. Helden bekommen die Handlage der Waffe (scene.extras.zombi3d.hand).
import fs from 'node:fs';
import path from 'node:path';
import * as THREE from 'three';
import sharp from 'sharp';
import { NodeIO } from '@gltf-transform/core';
import { ALL_EXTENSIONS, EXTTextureWebP } from '@gltf-transform/extensions';
import { prune, dedup, weld, resample, simplify, meshopt, metalRough } from '@gltf-transform/functions';
import { MeshoptEncoder, MeshoptDecoder, MeshoptSimplifier } from 'meshoptimizer';
import { skelett, umsetzen, fk, ruhe, ABSATZ_HELDEN, FLACHE_FUESSE, bodenVersatz } from './retarget.mjs';
import { basisBauen } from './basis.mjs';
import { lockereHand } from './lockere_hand.mjs';
import { vorabNr1, vorabNr6, vorabNr7 } from './comic_vorab.mjs';
import { vorabA2 } from './a2_vorab.mjs';
import { vorabG5 } from './g5_vorab.mjs';
const Q = (process.env.HOME + '/code/zombi3d-quellen/'), SK = Q + 'sketchfab/';
const UAL = n => Q + `quaternius/Universal_Animation_Library${n === 2 ? '_2' : ''}/Universal Animation Library${n === 2 ? ' 2' : ''}[Standard]/Unreal-Godot/UAL${n}_Standard.glb`;
const n4 = nn => NR4 + fs.readdirSync(NR4).find(f => f.startsWith('nr4_' + nn));
const N4 = { typ: 'ccbase', rolle: 'zombie', hoehe: 1.8, tris: 900, textur: 512, normal: false };
const NR4 = Q + 'comiczombies/bau/nr4_teile/';
const HELD = Q + 'heldinnen/';
const COMIC = Q + 'comiczombies/';   // Comic-Zombies (0.10.0): Nr. 1 Quaternius, Nr. 4 Jungle Jim (zerlegt: bau/nr4_teile), Nr. 6 Jerome Angeles, Nr. 7 chaofrankj
const quelle = nr => { const d = SK + nr + '/'; return d + fs.readdirSync(d).find(f => f.endsWith('.glb')); };

// Clip-Tabellen: [Name im Spiel, UAL-Bibliothek, UAL-Clip]. Zombies wie bei z_scream (Probe); Helden = Clipnamen des Kits (animwahl.mjs).
const ZOMBIE_CLIPS = [['Idle', 2, 'Zombie_Idle_Loop'], ['Walk', 2, 'Zombie_Walk_Fwd_Loop'], ['Run', 1, 'Jog_Fwd_Loop'], ['Run_Sprint', 1, 'Sprint_Loop'], ['Idle_Attack', 2, 'Zombie_Scratch'], ['HitReact', 1, 'Hit_Chest'], ['Death', 1, 'Death01']];
const HELDEN_CLIPS = [['Idle', 1, 'Idle_Loop'], ['Idle_Gun', 1, 'Pistol_Idle_Loop'], ['Walk', 1, 'Walk_Loop'], ['Run', 1, 'Jog_Fwd_Loop'], ['Punch', 1, 'Punch_Cross'], ['HitReact', 1, 'Hit_Chest'], ['Death', 1, 'Death01'],
  ['Duck', 1, 'Crouch_Idle_Loop'], ['Stab', 1, 'Punch_Jab'], ['Slash', 2, 'Melee_Hook']];
// Waffenhaltung beim Gehen/Rennen: Beine aus dem Lauf-Clip, Oberkörper (Arme, Wirbelsäule, Kopf) fest aus der Zielhaltung der Pistole
const UNTEN = ['Hips', 'LeftUpLeg', 'LeftLeg', 'LeftFoot', 'LeftToeBase', 'RightUpLeg', 'RightLeg', 'RightFoot', 'RightToeBase'];
const GUN_MIX = [['Walk_Gun', 'Walk'], ['Run_Gun', 'Run']];   
// Helden (E-Schulter, 29.11.): Rumpf und Schlüsselbeine bekommen nur die Bewegung der UAL-Clips (Drehung gegenüber der Ruhepose), nicht deren Knochenrichtungen. Das UAL-Schlüsselbein setzt weit vor
// der Brust an und zeigt 38° nach hinten – darauf ausgerichtet standen bei fast allen Helden die Schultern hinten und die Brust vorn (Jonas, VRoid-Helden: Achsel riss auf); ebenso wurde die
// Wirbelsäule in die UAL-Krümmung gebogen (Jonas unten 16° nach vorn). Arme, Beine, Hände und Hals folgen weiter genau der Quelle (Waffenhaltung unverändert).
// Füße: siehe FLACHE_FUESSE (retarget.mjs).
const HELDEN_OHNE_ANGLEICHUNG = ['LeftShoulder', 'RightShoulder', 'Hips', 'Spine', 'Spine1', 'Spine2', ...FLACHE_FUESSE];
// Steh- und Geh-Clip: Die UAL-Figur lässt Kopf und Oberkörper hängen – so viel Grad wieder aufrichten
const HELDEN_AUFRECHT = { clips: ['Idle_Loop', 'Walk_Loop'], grad: { Spine1: 3, Spine2: 8, Neck: 8, Head: 12 } };
const SCHULTER_ANTEIL = 0.45;   // Schlüsselbeine bleiben zu 55 % in der Ruhelage (volle Hebung verformte die Schultern)
// Lockere Hand (29.11.): Die realistischen Helden und die drei Männer zeigten im Stand entweder die Bindepose (im Spiel: steif gespreizte Finger) oder die starke Krümmung aller Figuren (Heldenwahl: Kralle,
// weil sie von einer T-Pose mit Handflächen nach unten ausgeht). Bei ihnen kommt eine lockere Haltung in die Clips und nach scene.extras.zombi3d.locker (client/figur.mjs nimmt sie für Hände ohne Waffe).
const HELDEN_LOCKERE_HAND = ['soldat', 'alan', 'polizist', 'lena', 'mara', 'jonas', 'rick', 'bruno', ...['m5', 'm6', 'f1', 'f2'].map(n => 'bw_' + n), 'rb_polizist', 'rb_feuerwehr', 'rb_bau', 'rb_monteur', 'rb_sanitaeter', 'rb_lieferant', 'rb_polizistin', ...['mann_polo','mann_sakko','mann_weste','mann_shirt','mann_jeansjacke','mann_pullunder','frau_bluse','frau_pulli','frau_lederjacke','frau_strickjacke','frau_kapuze','frau_cardigan'].map(n => 'mz_' + n)];
const ANTEIL = { Walk: 0.55, Run: 0.42, Run_Sprint: 0.42 };   // Anteil der Schrittlänge am Clip (aus dem Probe-Bau übernommen)

// Figuren: nr = Katalognummer, typ = Skelett-Typ (basis.mjs), hoehe in m, tris = Zielwert, textur = größte Kantenlänge (Hauptmaterial; Nebenmaterialien halb),
// neben = Kantenlänge der Nebenmaterialien (statt halb), webp = alle Texturen als WebP, normal = Normalkarte behalten, rolle = zombie|held, eigen = Name des eigenen Clips, der erhalten bleibt
export const FIGUREN = {
  z_cop:      { nr: 'Z5',  typ: 'mixamo', rolle: 'zombie', hoehe: 1.85, tris: 9000, textur: 1024, normal: false },
  z_prisoner: { nr: 'Z12', typ: 'mixamo', rolle: 'zombie', hoehe: 1.8, tris: 9000, textur: 1024, normal: false },
  z_walking:  { nr: 'Z6',  typ: 'mixamo', rolle: 'zombie', hoehe: 1.78, tris: 9000, textur: 1024, normal: false },
  z_crawler:  { nr: 'Z4',  typ: 'mixamo', rolle: 'zombie', hoehe: 1.68, tris: 7400, textur: 1024, normal: false, eigen: 'Crawl' },
  z_farmer:   { nr: 'Z14', typ: 'biped',  rolle: 'zombie', hoehe: 1.80, tris: 5600, textur: 512,  normal: false },
  z_basic1:   { nr: 'Z1',  typ: 'base',   rolle: 'zombie', hoehe: 1.78, tris: 4800, textur: 1024, normal: false },
  // Comic-Zombies 0.10.0 (Vorgabe im Spiel); Namen mit Präfix zc_. Nr. 4 (Jungle Jim): je Figur eine vorab zerlegte GLB (comic_nr4_teilen.mjs) mit ~20 Knochen, Clips per Retargeting.
  // Nr. 4: nur die erwachsenen Männer (Gregor: keine Frauen, keine Kinder). Weggelassen: 02, 03, 04 (Frauen), 10 (Kind: großer Kopf, spitze Ohren), 11 (Kugelkörper ohne erkennbaren Kopf).
  zc_mann1:   { datei: n4('00'), ...N4 },   // Jacke blau, braune Haare
  zc_mann2:   { datei: n4('01'), ...N4 },   // Jacke lila, weiße Haare
  zc_anzug:   { datei: n4('05'), ...N4 },   // Anzug mit Krawatte
  zc_polizist1: { datei: n4('06'), ...N4 }, // dicker Polizist
  zc_polizist2: { datei: n4('07'), ...N4 }, // dicker Polizist, hellblau
  zc_dicker:  { datei: n4('08'), ...N4 },   // dicker Mann im zerrissenen Hemd
  zc_kappe:   { datei: n4('09'), ...N4 },   // kräftiger Mann mit Kappe
  zc_mann3:   { datei: n4('12'), ...N4 },   // weißes Hemd, Jeans
  zc_quat:    { datei: COMIC + 'bau/roh/nr1.glb', typ: 'quat', rolle: 'zombie', hoehe: 1.8, tris: 5000, textur: 512, normal: false, achsen: 'welt', eigeneClips: ['Idle', 'Walk', 'Run', 'Run_Arms', 'Idle_Attack', 'Punch', 'HitReact', 'Death'], vorab: vorabNr1(['Idle', 'Walk', 'Run', 'Run_Arms', 'Idle_Attack', 'Punch', 'HitReact', 'Death']) },
  zc_kriecher: { datei: COMIC + 'bau/roh/nr1.glb', typ: 'quat', rolle: 'zombie', hoehe: 1.8, tris: 5000, textur: 512, normal: false, achsen: 'welt', eigen: 'Crawl', vorab: vorabNr1(['Crawl']) },
  zc_maya:    { datei: COMIC + 'bau/roh/nr6.glb', typ: 'maya', rolle: 'zombie', hoehe: 1.8, tris: 3300, textur: 512, normal: false, vorab: vorabNr6() },
  zc_mixamo:  { datei: COMIC + 'bau/roh/nr7.glb', typ: 'mixamo', rolle: 'zombie', hoehe: 1.8, tris: 5100, textur: 512, normal: false, farbe: true, vorab: vorabNr7(6) },
  // Heldinnen 0.11.0 (Quellen unter heldinnen/): Susi = VRoid von Gregor (CC BY), Jana = Nr. 16 Loves_Art, Kim = Nr. 19 ukrwebprom, Vera = Nr. 20 TopNotch Assets (alle drei CC BY 4.0)
  susi:       { datei: HELD + 'vroid/susi.glb', typ: 'vroid', rolle: 'held', hoehe: 1.72, tris: 12000, textur: 1024, normal: false },
  // Helden 0.12.0 (VRoid, Zwischen-GLB aus vrm_vorab.mjs mit höchstens 20 000 Dreiecken – hier nicht weiter vereinfacht): Ronny = eigene Figur von Gregor (CC BY), Mia = AvatarSample_A (pixiv, eigene Bedingungen),
  // Kai = HairSample_Male und Finn = Sakurada Fumiriya (beide pixiv/VRoid-Projekt, CC0). Quellen und Lizenzen: zombi3d/CREDITS.md
  ronny:      { datei: HELD + 'vroid/ron/ronny.glb', typ: 'vroid', rolle: 'held', hoehe: 1.80, tris: 20000, textur: 1024, normal: false },
  mia:        { datei: HELD + 'vroid/mia/mia.glb', typ: 'vroid', rolle: 'held', hoehe: 1.66, tris: 20000, textur: 1024, normal: false },
  kai:        { datei: HELD + 'vroid/kai/kai.glb', typ: 'vroid', rolle: 'held', hoehe: 1.80, tris: 20000, textur: 1024, normal: false },
  finn:       { datei: HELD + 'vroid/finn/finn.glb', typ: 'vroid', rolle: 'held', hoehe: 1.84, tris: 20000, textur: 1024, normal: false },
  // 0.12.1: Nora = AvatarSample_B (pixiv, Bedingungen wie Mia), Lea = HairSample_Female (pixiv, CC0)
  nora:       { datei: HELD + 'vroid/nora/nora.glb', typ: 'vroid', rolle: 'held', hoehe: 1.72, tris: 20000, textur: 1024, normal: false },   // 1,72 m samt Haarschleifen (Kopfgelenk auf 1,43 m)
  lea:        { datei: HELD + 'vroid/lea/lea.glb', typ: 'vroid', rolle: 'held', hoehe: 1.68, tris: 20000, textur: 1024, normal: false },
  jana:       { datei: HELD + 'nr16/low_poly_female.glb', typ: 'mixamo', rolle: 'held', hoehe: 1.70, tris: 4500, textur: 512, normal: false },
  kim:        { datei: HELD + 'nr19/kim.glb', typ: 'mixamo', rolle: 'held', hoehe: 1.70, tris: 5200, textur: 1024, normal: false, teile: { sunglass: 600, glass: 350 } },   // Sonnenbrille (2650 Dreiecke) auf unter 1000
  vera:       { datei: HELD + 'nr20/headmistress.glb', typ: 'bip001', rolle: 'held', hoehe: 1.72, tris: 11000, textur: 1024, normal: false },
  // Soldatinnen 0.23.0 (Quellen unter soldatin/, Zwischen-GLB aus soldatin_vorab.mjs; beide CC BY 4.0): Romy = Nr. 5 DanlyVostok (Mixamo-Skelett, Augen gehäutet),
  // Greta = Nr. 12 ItsKrish7 (ohne Skelett geliefert: vereinfacht, Textur neu gebacken, Skelett und Hautgewichte von Susi übertragen, eigener Gefechtshelm). Beide mit selbst gemalter Gesichtsebene (gesicht.mjs).
  romy:       { datei: Q + 'soldatin/bau/nr05_vorab.glb', typ: 'mixamo', rolle: 'held', hoehe: 1.75, tris: 25000, textur: 1024, neben: 1024, webp: true, normal: false },
  greta:      { datei: Q + 'soldatin/bau/nr12_vorab.glb', typ: 'mixamo', rolle: 'held', hoehe: 1.75, tris: 25000, textur: 1024, webp: true, normal: false },
  // Helden Jonas, Rick, Bruno (Quellen unter helden-maenner/, Zwischen-GLB aus cc_vorab.mjs; alle CC BY 4.0, CC_Base-Grundkörper): Jonas = Nr. 10 Nihar Arora (Mixamo-Namen, Finger ergänzt, neue Augen, Jeans und Stiefel von Rick),
  // Rick = Nr. 13 hammer.gamedev, Bruno = Nr. 16 Jungle Jim. Texturen liegen schon als Atlanten in Zielgröße vor.
  jonas:      { nr: 'M10', datei: Q + 'helden-maenner/bau/nr10_vorab.glb', typ: 'mixamo', rolle: 'held', hoehe: 1.8, tris: 25000, textur: 2048, neben: 2048, webp: true, normal: false },
  rick:       { nr: 'M13', datei: Q + 'helden-maenner/bau/nr13_vorab.glb', typ: 'ccbaseHeld', rolle: 'held', hoehe: 1.82, tris: 25000, textur: 2048, neben: 2048, webp: true, normal: false },
  bruno:      { nr: 'M16', datei: Q + 'helden-maenner/bau/nr16_vorab.glb', typ: 'ccbaseHeld', rolle: 'held', hoehe: 1.86, tris: 25000, textur: 2048, neben: 2048, webp: true, normal: false },
  // Bundeswehr (0.47): Rocketbox Military_* (MIT) in Flecktarn, Zwischen-GLB aus rocketbox_vorab.mjs; bw_m = Mann, bw_f = Frau
  // Berufe (0.68.0): Rocketbox-Berufsfiguren (MIT), Zwischen-GLB aus rocketbox_vorab.mjs
  ...Object.fromEntries([['rb_polizist', 'Police_Male_01', 1.83], ['rb_feuerwehr', 'Fire_Male_01', 1.85], ['rb_bau', 'Construction_Male_01', 1.82], ['rb_monteur', 'Construction_Male_03', 1.83], ['rb_sanitaeter', 'Medical_Male_01', 1.8], ['rb_lieferant', 'Delivery_Male_01', 1.84], ['rb_polizistin', 'Police_Female_01', 1.74]]
    .map(([n, o, hoehe]) => [n, { nr: o, datei: Q + `berufe/bau/${o}_vorab.glb`, typ: 'mixamo', rolle: 'held', hoehe, tris: 16000, textur: 1024, neben: 1024, webp: true, normal: false }])),
  ...Object.fromEntries([...[5, 6].map(i => ['bw_m' + i, 'Male_0' + i, 1.85]), ...[1, 2].map(i => ['bw_f' + i, 'Female_0' + i, 1.76])]
    .map(([n, o, hoehe]) => [n, { nr: o, datei: Q + `berufe/bau/Military_${o}_vorab.glb`, typ: 'mixamo', rolle: 'held', hoehe, tris: 16000, textur: 1024, neben: 1024, webp: true, normal: false }])),
  // Krieg: die zwölf Zivilisten der Stadt (menschen_bauen.mjs) als wählbare Helden „mz_<name>“ (Reiter „Zivil“), Originalfarben, Rocketbox MIT; Zwischen-GLB: rocketbox_vorab.mjs zivilisten/<Ordner>
  ...Object.fromEntries([['mz_mann_polo', 'Male_Adult_01', 1.82], ['mz_mann_sakko', 'Male_Adult_03', 1.81], ['mz_mann_weste', 'Male_Adult_05', 1.81], ['mz_mann_shirt', 'Male_Adult_06', 1.83], ['mz_mann_jeansjacke', 'Male_Adult_12', 1.81], ['mz_mann_pullunder', 'Male_Adult_13', 1.81],
    ['mz_frau_bluse', 'Female_Adult_01', 1.74], ['mz_frau_pulli', 'Female_Adult_02', 1.74], ['mz_frau_lederjacke', 'Female_Adult_04', 1.77], ['mz_frau_strickjacke', 'Female_Adult_09', 1.74], ['mz_frau_kapuze', 'Female_Adult_12', 1.73], ['mz_frau_cardigan', 'Female_Adult_14', 1.74]]
    .map(([n, o, hoehe]) => [n, { nr: o, datei: Q + `berufe/bau/${o}_vorab.glb`, typ: 'mixamo', rolle: 'held', hoehe, tris: 16000, textur: 1024, neben: 1024, webp: true, normal: false }])),
  // Gefecht: Soldaten der erfundenen Armee – g_s1…g_s4 Rocketbox in Digitaltarn mit „N“ (MIT), g_s5 „Russian Soldier“ von doctortex (CC BY 4.0, Mixamo-Skelett)
  ...Object.fromEntries([1, 2, 3, 4].map(i => ['g_s' + i, { nr: 'G' + i, datei: Q + `berufe/bau/Military_Male_0${i}_gefecht_vorab.glb`, typ: 'mixamo', rolle: 'held', hoehe: 1.82, tris: 12000, textur: 1024, neben: 1024, webp: true, normal: false }])),
  // 0.91.0 Bundeswehr-Grundkörper (Gregor 5.12.: „ja, passt“): „Ukrainian Soldier“ von doctortex (CC BY 4.0, Mixamo-Skelett), Tarnung danach auf Flecktarn
  bw_a2:      { nr: 'BA2', datei: SK + 'ausruestung/A2_ukr_soldat_doctortex.glb', typ: 'mixamo', rolle: 'held', hoehe: 1.82, tris: 14000, textur: 1024, neben: 1024, webp: true, normal: false, ohneGlanz: true, vorab: vorabA2() },
  g_s5:       { nr: 'G5', datei: SK + 'gefecht/russian_soldier/scene.gltf', typ: 'mixamo', rolle: 'held', hoehe: 1.82, tris: 14000, textur: 1024, neben: 1024, webp: true, normal: false, ohneGlanz: true, vorab: vorabG5() },
  soldat:     { nr: 'H1',  typ: 'mixamo', rolle: 'held', hoehe: 1.82, tris: 9700, textur: 512,  normal: false },
  alan:       { nr: 'H12', typ: 'mixamo', rolle: 'held', hoehe: 1.80, tris: 11000, textur: 1024, normal: false },
  polizist:   { nr: 'H4',  typ: 'mixamo', rolle: 'held', hoehe: 1.80, tris: 1100, textur: 256,  normal: false },
  einsatz:    { nr: 'H3',  typ: 'hueso',  rolle: 'held', hoehe: 1.82, tris: 11000, textur: 1024, normal: false },
  lena:       { nr: 'F4',  typ: 'mixamo', rolle: 'held', hoehe: 1.66, tris: 2500, textur: 1024, normal: false },
  mara:       { nr: 'F6',  typ: 'mixamo', rolle: 'held', hoehe: 1.70, tris: 11000, textur: 1024, normal: false },
};

const arg = process.argv.slice(2), aus = path.resolve(arg[1] ?? path.join(path.dirname(new URL(import.meta.url).pathname), '../../zombi3d/client/modelle/figuren'));
fs.mkdirSync(aus, { recursive: true });
await Promise.all([MeshoptEncoder.ready, MeshoptDecoder.ready, MeshoptSimplifier.ready]);
const io = new NodeIO().registerExtensions(ALL_EXTENSIONS).registerDependencies({ 'meshopt.encoder': MeshoptEncoder, 'meshopt.decoder': MeshoptDecoder });
const ual = { 1: await io.read(UAL(1)), 2: await io.read(UAL(2)) }, ualSk = { 1: skelett(ual[1]), 2: skelett(ual[2]) };
const ualClip = (lib, n) => { const c = ual[lib].getRoot().listAnimations().find(a => a.getName() === n); if (!c) throw new Error('UAL-Clip fehlt ' + n); return c; };

async function bauen(schluessel) {
  const F = FIGUREN[schluessel]; if (!F) throw new Error('unbekannt ' + schluessel);
  const doc = await io.read(F.datei ?? quelle(F.nr)), root = doc.getRoot(), buffer = root.listBuffers()[0];
  if (F.vorab) await F.vorab(doc);
  const b = await basisBauen(doc, F.typ, F.hoehe, { mitAnim: !!(F.eigen || F.eigeneClips), farbe: !!F.farbe, achsen: F.achsen });
  await doc.transform(metalRough());   // Sketchfab-Spec-Gloss → Metall-Rauheit (three.js r160 kennt die Spec-Gloss-Erweiterung nicht mehr)
  if (F.ohneGlanz) for (const m of root.listMaterials()) { for (const e of m.listExtensions()) m.setExtension(e.extensionName, null); m.setMetallicRoughnessTexture(null).setNormalTexture(null).setOcclusionTexture(null).setMetallicFactor(0).setRoughnessFactor(0.85); }   // Glanzkarten der Quelle (3 MB PNG) weg
  if (F.ohneGlanz) { for (const e of root.listExtensionsUsed()) if (/_(specular|ior)$/.test(e.extensionName)) e.dispose(); for (const t of root.listTextures()) if (t.listParents().every(p => p.propertyType === 'Root')) t.dispose(); }
  if (!F.eigeneClips) for (const a of root.listAnimations()) a.setName(F.eigen ?? 'Eigen');   // eigeneClips: Quell-Clips behalten ihre Namen (Nr. 1: Idle, Walk, Run …)
  const sk = skelett(doc), acc = (t, a) => doc.createAccessor().setType(t).setArray(Float32Array.from(a)).setBuffer(buffer);
  const knoten = new Map(root.listNodes().map(n => [n.getName(), n])), tempo = {}, info = [];
  // ---- Clips
  const kanal = (an, nm, daten, zeit, pfad, n) => { const k = knoten.get(nm); const s = doc.createAnimationSampler().setInterpolation('LINEAR').setInput(zeit).setOutput(acc(n === 4 ? 'VEC4' : 'VEC3', daten)); an.addSampler(s).addChannel(doc.createAnimationChannel().setTargetNode(k).setTargetPath(pfad).setSampler(s)); };
  // Helden: Finger leicht gekrümmt (Hände halten Waffen; die UAL-Clips bewegen keine Finger, sonst stünden sie gestreckt) – Krümmung um die Weltachse "Fingerrichtung × unten"
  const locker = HELDEN_LOCKERE_HAND.includes(schluessel), krumm = locker ? lockereHand(sk) : new Map();
  if (F.rolle === 'held' && !locker) {
    const w = fk(sk, ruhe(sk)), tu = new THREE.Vector3(0, -1, 0);
    for (const seite of ['Left', 'Right']) for (const f of ['Index', 'Middle', 'Ring', 'Pinky']) for (const [g, winkel] of [[1, 35], [2, 55], [3, 40]]) {
      const i = sk.nach.get(`${seite}Hand${f}${g}`), k = sk.nach.get(`${seite}Hand${f}${g + 1}`); if (i === undefined || k === undefined) continue;
      const d = w[k].t.clone().sub(w[i].t).normalize(), ax = new THREE.Vector3().crossVectors(d, tu); if (ax.length() < 1e-4) continue;
      const rw = new THREE.Quaternion().setFromAxisAngle(ax.normalize(), winkel * Math.PI / 180), delta = w[i].r.clone().invert().multiply(rw).multiply(w[i].r);
      krumm.set(sk.liste[i].name, sk.liste[i].r.clone().multiply(delta));
    }
  }
  const speichern = (name, r, rot0 = r.rot, hueft = r.hueft) => {
    const rot = new Map(rot0), n = r.zeiten.length;
    if (F.rolle === 'held' && /_Gun$/.test(name)) {   // Schlüsselbeine nur zu SCHULTER_ANTEIL heben (volle Hebung verformte die Schultern); der Oberarm gleicht aus, damit seine Weltlage gleich bleibt
      for (const seite of ['Left', 'Right']) {
        const cn = seite + 'Shoulder', an = seite + 'Arm', ci = sk.nach.get(cn); if (ci === undefined || !rot.has(an) || !rot.has(cn)) continue;
        const dc = Float32Array.from(rot.get(cn)), da = Float32Array.from(rot.get(an));
        for (let i = 0; i < n; i++) {
          const qc = new THREE.Quaternion(...dc.slice(i * 4, i * 4 + 4)), qa = new THREE.Quaternion(...da.slice(i * 4, i * 4 + 4)), qn = sk.liste[ci].r.clone().slerp(qc, SCHULTER_ANTEIL), qa2 = qn.clone().invert().multiply(qc).multiply(qa);
          dc.set([qn.x, qn.y, qn.z, qn.w], i * 4); da.set([qa2.x, qa2.y, qa2.z, qa2.w], i * 4);
        }
        rot.set(cn, dc); rot.set(an, da);
      }
    }
    for (const [nm, q] of krumm) { const a = new Float32Array(n * 4); for (let j = 0; j < n; j++) a.set([q.x, q.y, q.z, q.w], j * 4); rot.set(nm, a); }
    const an = doc.createAnimation(name), zeit = acc('SCALAR', r.zeiten);
    for (const [nm, d] of rot) kanal(an, nm, d, zeit, 'rotation', 4);
    kanal(an, 'Hips', hueft, zeit, 'translation', 3);
    if (ANTEIL[name]) tempo[name] = +(r.fussSpanne / (ANTEIL[name] * r.dauer)).toFixed(3);
    info.push(`${name}${tempo[name] ? '(' + tempo[name] + ')' : ''}`);
  };
  const lauf = (lib, qn) => umsetzen(sk, ualSk[lib], ualClip(lib, qn), F.rolle === 'held' ? { handMitUnterarm: true, absatz: ABSATZ_HELDEN.includes(schluessel), boden: bodenVersatz(schluessel, 'ual'), ohneAngleichung: HELDEN_OHNE_ANGLEICHUNG, aufrichten: HELDEN_AUFRECHT.clips.includes(qn) ? HELDEN_AUFRECHT.grad : {} } : {});
  let tabelle = F.eigeneClips ? [] : F.rolle === 'zombie' ? ZOMBIE_CLIPS : HELDEN_CLIPS; const ergebnis = {};
  if (F.eigen === 'Crawl') {   // Kriecherin: eigener Kriech-Clip statt Gehen/Rennen/Angriff; Stehen/Treffer/Sterben = Haltung aus Bild 0 (liegt schon am Boden)
    const c = root.listAnimations().find(a => a.getName() === 'Crawl');
    const kopie = (name, statisch) => { const an = doc.createAnimation(name);
      for (const ch of c.listChannels()) { const s = ch.getSampler(), o = s.getOutput(), el = o.getElementSize(); let zeit = Float32Array.from(s.getInput().getArray()), wert = Float32Array.from(o.getArray());
        if (statisch) { zeit = Float32Array.from([0, 1]); wert = new Float32Array(el * 2); wert.set(o.getArray().slice(0, el), 0); wert.set(o.getArray().slice(0, el), el); }
        const ns = doc.createAnimationSampler().setInterpolation('LINEAR').setInput(acc('SCALAR', zeit)).setOutput(acc(el === 4 ? 'VEC4' : 'VEC3', wert)); an.addSampler(ns).addChannel(doc.createAnimationChannel().setTargetNode(ch.getTargetNode()).setTargetPath(ch.getTargetPath()).setSampler(ns)); } };
    for (const n of ['Walk', 'Run', 'Run_Sprint', 'Idle_Attack']) kopie(n, false);
    for (const n of ['Idle', 'HitReact', 'Death']) kopie(n, true);
    tempo.Walk = 0.45; tempo.Run = 1.9; tempo.Run_Sprint = 1.9; info.push('Crawl→Walk/Run/Attack, Idle/Treffer/Tod statisch'); tabelle = [];
  }
  for (const [name, lib, qn] of tabelle) { ergebnis[name] = lauf(lib, qn); speichern(name, ergebnis[name]); }
  let hand = null;
  if (F.rolle === 'held') {
    const zielr = lauf(1, 'Pistol_Aim_Neutral');   // Zielhaltung (Bild 0) für Gehen/Rennen mit Waffe und für die Handlage
    const frame0 = (r, nm) => r.rot.get(nm).slice(0, 4);
    for (const [name, basis] of GUN_MIX) {
      const r = ergebnis[basis], n = r.zeiten.length, rot = new Map();
      for (const [nm, d] of r.rot) { if (UNTEN.includes(nm)) rot.set(nm, d); else { const f = new Float32Array(n * 4); f.set(frame0(zielr, nm)); for (let i = 1; i < n; i++) f.copyWithin(i * 4, 0, 4); rot.set(nm, f); } }
      speichern(name, { ...r, rot }, rot, r.hueft);
    }
    // Handlage der Waffe: Drehung Waffenrahmen → Knochen RightHand für Weltausrichtung "Lauf nach vorn (+Z), oben +Y, rechts −X" in der Zielhaltung bzw. im Stehen
    const lokal0 = r => { const l = ruhe(sk); for (const [nm, d] of r.rot) { const i = sk.nach.get(nm); l[i].r = new THREE.Quaternion(d[0], d[1], d[2], d[3]); } return l; };
    const ri = sk.nach.get('RightHand'), rf = sk.nach.get('RightForeArm');
    const welt = fk(sk, lokal0(zielr))[ri].r, weltIdle = fk(sk, lokal0(ergebnis.Idle))[ri].r, weltIdleGun = fk(sk, lokal0(zielr))[ri].r, ruheW = fk(sk, ruhe(sk));
    const dirR = ruheW[ri].t.clone().sub(ruheW[rf].t).normalize().applyQuaternion(ruheW[ri].r.clone().invert());   // Richtung Unterarm → Hand im Handrahmen
    const Mw = new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), -Math.PI / 2);
    const q = w => w.clone().invert().multiply(Mw).toArray().map(v => +v.toFixed(5));
    // Griffpunkt in der Handfläche (Handrahmen): 55 % vom Handgelenk zum Fingergrundgelenk (Mittel-, sonst Zeige-, Ringfinger), ohne Finger 7 cm in Unterarmrichtung; 1,5 cm zur Handfläche hin
    const fi = ['Middle', 'Index', 'Ring'].map(f => sk.nach.get('RightHand' + f + '1')).find(x => x !== undefined), rinv = ruheW[ri].r.clone().invert();
    const zuFinger = fi !== undefined ? ruheW[fi].t.clone().sub(ruheW[ri].t).applyQuaternion(rinv).multiplyScalar(0.55) : dirR.clone().multiplyScalar(0.07);
    const handflaeche = new THREE.Vector3(0, -1, 0).applyQuaternion(rinv).multiplyScalar(0.015);   // T-Pose: Handfläche nach unten
    const anker = zuFinger.add(handflaeche);
    hand = { aim: q(welt), idleGun: q(weltIdleGun), idle: q(weltIdle), richtung: dirR.toArray().map(v => +v.toFixed(5)), anker: anker.toArray().map(v => +v.toFixed(5)) };
  }
  // ---- Material und Texturen
  const prims = root.listMeshes().flatMap(m => m.listPrimitives()), tr = new Map();
  for (const p of prims) tr.set(p.getMaterial(), (tr.get(p.getMaterial()) ?? 0) + p.getIndices().getCount() / 3);
  const haupt = [...tr.entries()].sort((a, c) => c[1] - a[1])[0][0];
  for (const m of root.listMaterials()) {
    const gross = m === haupt ? F.textur : F.neben ?? Math.max(128, F.textur / 2), alpha = m.getAlphaMode() !== 'OPAQUE';
    const bc = m.getBaseColorTexture(), nm = F.normal && m === haupt ? m.getNormalTexture() : null;
    m.setMetallicFactor(0).setRoughnessFactor(0.85).setOcclusionTexture(null).setEmissiveTexture(null).setMetallicRoughnessTexture(null).setEmissiveFactor([0, 0, 0]);
    if (!F.normal || m !== haupt) m.setNormalTexture(null);
    if (alpha && m.getAlphaMode() === 'BLEND') m.setAlphaMode('MASK').setAlphaCutoff(0.5);
    for (const [t, qual, istNormal] of [[bc, 82, false], [nm, 85, true]]) {
      if (!t) continue; const roh = Buffer.from(t.getImage());
      let s = sharp(roh); const meta = await s.metadata(); if (!alpha || istNormal) s = s.removeAlpha();
      s = s.resize(gross, gross, { fit: 'inside', withoutEnlargement: true });
      // webp: auch deckende Texturen als WebP (Soldatinnen, CC-Helden)
      if ((alpha || F.webp) && !istNormal) t.setImage(await s.webp({ quality: alpha ? 80 : 86 }).toBuffer()).setMimeType('image/webp'); else t.setImage(await s.jpeg({ quality: qual, mozjpeg: true }).toBuffer()).setMimeType('image/jpeg');
    }
  }
  if (root.listMaterials().some(m => m.listParents().length && m.getBaseColorTexture()?.getMimeType() === 'image/webp')) doc.createExtension(EXTTextureWebP).setRequired(true);
  // ---- Geometrie
  await doc.transform(weld());
  // Einzelne Teile gezielt vereinfachen (teile: Namensteil des Netzes → Zieldreiecke je Netz), z. B. die Sonnenbrille von Kim
  for (const m of root.listMeshes()) for (const [k, ziel] of Object.entries(F.teile ?? {})) if (m.getName().includes(k)) for (const p of m.listPrimitives()) {
    const idx = p.getIndices(); if (idx.getCount() / 3 <= ziel) continue;
    const [neu] = MeshoptSimplifier.simplify(Uint32Array.from(idx.getArray()), p.getAttribute('POSITION').getArray(), 3, ziel * 3, 0.1, []);
    idx.setArray(neu);
  }
  const dreiecke = () => root.listMeshes().flatMap(m => m.listPrimitives()).reduce((a, p) => a + p.getIndices().getCount() / 3, 0), vorher = dreiecke();
  if (vorher > F.tris * 1.02) await doc.transform(simplify({ simplifier: MeshoptSimplifier, ratio: F.tris / vorher, error: 0.05 }));
  root.listScenes()[0].setExtras({ zombi3d: { clipTempo: tempo, fest: true, ...(hand ? { hand } : {}), ...(locker ? { locker: Object.fromEntries([...krumm].map(([n, q]) => [n, q.toArray().map(v => +v.toFixed(5))])) } : {}) } });
  await doc.transform(prune(), dedup(), resample());
  const nach = dreiecke();
  // ---- LOD (nur Zombies)
  if (F.rolle === 'zombie') {
    const ld = await io.readBinary(await io.writeBinary(doc));
    for (const a of ld.getRoot().listAnimations()) a.dispose();
    await ld.transform(simplify({ simplifier: MeshoptSimplifier, ratio: 0.3, error: 0.1 }), prune({ keepAttributes: true }), meshopt({ encoder: MeshoptEncoder, level: 'high' }));
    for (const t of ld.getRoot().listTextures()) t.dispose();
    await io.write(path.join(aus, schluessel + '_lod.glb'), ld);
  }
  await doc.transform(meshopt({ encoder: MeshoptEncoder, level: 'high' }));
  await io.write(path.join(aus, schluessel + '.glb'), doc);
  const kb = f => (fs.statSync(path.join(aus, f + '.glb')).size / 1024).toFixed(0);
  console.log(`${schluessel} (${F.nr}): Dreiecke ${vorher} → ${nach}, ${kb(schluessel)} KB${F.rolle === 'zombie' ? ', LOD ' + kb(schluessel + '_lod') + ' KB' : ''}; Clips ${info.join(' ')}`);
}
const liste = arg[0] === 'alle' ? Object.keys(FIGUREN) : arg[0].split(',');
for (const s of liste) { try { await bauen(s); } catch (e) { console.error('FEHLER', s, e.stack.split('\n').slice(0, 4).join(' | ')); } }

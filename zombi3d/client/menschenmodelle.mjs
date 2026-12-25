// Modelle der Menschen (0.34.0): client/modelle/menschen/<name>.glb (Microsoft Rocketbox, MIT; tools/menschen_bauen.mjs) erst beim ersten Bedarf laden, je Figur klonen.
// Je Modell zwei Netze („nah“, „fern“) mit EINEM Material und einer Sammeltextur; im Alpha des Körperfelds steckt die Maske des Oberteils. Alle Menschen teilen sich
// ein Shaderprogramm: Oberteil umfärben (doppelte Gestalten) und Verwandlung (fahle Haut, Blut, trübe Augen) sind Zahlen je Figur. Gebraucht von den lebenden Menschen
// (menschenklient.mjs) und von den verwandelten Menschen unter den Zombies (zombiefiguren.mjs).
import * as THREE from 'three';
import * as SkeletonUtils from './lib/jsm/utils/SkeletonUtils.js';
import { GLTFLoader } from './lib/jsm/loaders/GLTFLoader.js';
import { MeshoptDecoder } from './lib/jsm/libs/meshopt_decoder.module.js';
import { MENSCH_ARTEN } from '../gemeinsam/menschen.mjs';
import { haltungClip, HALTUNG } from './kauern.mjs';
import { alltagLaden, alltagClips, humpelClip, clipTempo } from './alltag.mjs';   // 25.12. Sitzen, Reden, Telefonieren, Tragen, Gartenarbeit, Humpeln

const KUGEL_MITTE = new THREE.Vector3(0, 0.9, 0), KUGEL_RADIUS = 1.7;   // Sichtprüfung: auch liegend noch erfasst
const geladen = new Map(), unterwegs = new Map();   // Index in MENSCH_ARTEN → Modell | null (fehlt)

const FRAGMENT_KOPF = `#include <common>
uniform vec3 uFarbe; uniform float uAn; uniform float uHell; uniform float uZombie; uniform float uHoch; uniform float uStufe;
float mWert(vec2 p) { return fract(sin(dot(p, vec2(41.3, 289.1))) * 43758.5453); }
float mRausch(vec2 p) { vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f); return mix(mix(mWert(i), mWert(i + vec2(1.0, 0.0)), f.x), mix(mWert(i + vec2(0.0, 1.0)), mWert(i + vec2(1.0, 1.0)), f.x), f.y); }`;
// Sammeltextur (Breite 1024): Kopf links oben (512²), Körper rechts oben, Haare links unten; uHoch = Höhe eines Felds in Texturkoordinaten (0,5 bzw. 1 ohne Haare)
// Zombie-Texturen (modelle/zombies/<Figur>_<Variante>.webp, tools/echt/zombie_textur.mjs): dieselbe Lage, dazu rechts unten das stärker beschädigte Körperfeld; uStufe 1 liest es statt des oberen
const FRAGMENT_FARBE = `#ifdef USE_MAP
vec2 mUvS = vMapUv; if (uStufe > 0.5 && mUvS.x >= 0.5 && mUvS.y < uHoch) mUvS.y += uHoch;
vec4 sampledDiffuseColor = texture2D( map, mUvS );
diffuseColor *= sampledDiffuseColor;
#endif
#ifdef USE_MAP
{
  vec2 uv = vMapUv; bool kopf = uv.x < 0.5 && uv.y < uHoch; bool koerper = uv.x >= 0.5 && uv.y < uHoch;
  float maske = 0.0;
  if (koerper) { maske = clamp((1.0 - sampledDiffuseColor.a) * (255.0 / 89.0), 0.0, 1.0); diffuseColor.a = opacity; }
  if (uAn > 0.0 && maske > 0.0) {
    float h = dot(sampledDiffuseColor.rgb, vec3(0.2126, 0.7152, 0.0722));
    diffuseColor.rgb = mix(diffuseColor.rgb, diffuse * uFarbe * min(pow(h / uHell, 0.85), 2.4), maske * uAn);
  }
  if (uZombie > 0.0) {
    vec3 c = diffuseColor.rgb; float h = dot(c, vec3(0.2126, 0.7152, 0.0722));
    // Haut (Gesicht und Hals im Kopfbild; am Körper nach Farbton: Rot > Grün > Blau in den Verhältnissen von Haut) wird fahl graugrün, Haare und Kleidung nur schmutzig
    float gr = c.g / max(c.r, 0.001);
    vec2 k = vec2(uv.x / 0.5, uv.y / uHoch);   // Lage im Kopfbild 0…1
    float haut = kopf ? 1.0 - smoothstep(0.85, 1.1, length((k - vec2(0.5, 0.43)) * vec2(1.0 / 0.31, 1.0 / 0.34)))
      : (koerper ? smoothstep(0.30, 0.42, gr) * (1.0 - smoothstep(0.74, 0.86, gr)) * step(c.b, c.g) * smoothstep(0.03, 0.08, h) : 0.0);
    vec3 fahl = mix(c, vec3(h) * vec3(0.80, 1.00, 0.74), 0.82) * 0.86 + vec3(0.012, 0.022, 0.010);
    vec3 schmutz = mix(c, vec3(h), 0.28) * 0.74;
    vec3 neu = mix(schmutz, fahl, haut);
    vec2 q = vec2(uv.x, uv.y / uHoch);
    float fleck = mRausch(q * 34.0) * 0.65 + mRausch(q * 90.0) * 0.35;
    float blut = (kopf || koerper) ? smoothstep(0.70, 0.80, fleck) * smoothstep(0.45, 0.75, mRausch(q * 11.0 + 7.0)) : 0.0;
    if (kopf) {
      blut *= haut;
      float mund = 1.0 - smoothstep(0.05, 0.14, length((k - vec2(0.5, 0.45)) * vec2(1.0, 0.8)) + (mRausch(k * 38.0) - 0.5) * 0.09);   // Mund und Kinn
      blut = max(blut * 0.8, mund * smoothstep(0.35, 0.6, uZombie));
      float auge = 1.0 - smoothstep(0.05, 0.075, length(k - vec2(0.265, 0.935)));   // Augapfel: trüb
      neu = mix(neu, vec3(0.42, 0.40, 0.30) * (0.4 + h * 1.4), auge);
      // Augenhöhlen dunkler
      float hoehle = max(1.0 - smoothstep(0.03, 0.09, length((k - vec2(0.43, 0.30)) * vec2(1.0, 1.6))), 1.0 - smoothstep(0.03, 0.09, length((k - vec2(0.57, 0.30)) * vec2(1.0, 1.6))));
      neu *= 1.0 - 0.38 * hoehle * (1.0 - auge);
    }
    neu = mix(neu, vec3(0.050, 0.004, 0.003) * (0.5 + mRausch(q * 60.0)), blut * 0.85);
    diffuseColor.rgb = mix(diffuseColor.rgb, neu * diffuse, uZombie);
  }
}
#endif`;

// Eigenes Material je Figur (Farbe, Verwandlung); das Shaderprogramm ist für alle dasselbe. Auch nach Material-Klonen neu anzuwenden.
export function menschMaterial(modell, farbe = 0) {
  const m = modell.material.clone(), ton = farbe > 0 ? MENSCH_ARTEN[modell.typ].farben[farbe - 1] : undefined;
  const u = { uFarbe: { value: new THREE.Color(ton ?? 0xffffff) }, uAn: { value: ton === undefined ? 0 : 1 }, uHell: { value: Math.max(0.02, modell.mittel) }, uZombie: { value: 0 }, uHoch: { value: modell.hoch }, uStufe: { value: 0 } };
  m.userData = {}; m.userData.u = u;
  m.onBeforeCompile = s => { Object.assign(s.uniforms, u); s.fragmentShader = s.fragmentShader.replace('#include <common>', FRAGMENT_KOPF).replace('#include <map_fragment>', FRAGMENT_FARBE); };
  m.customProgramCacheKey = () => 'mensch';
  return m;
}

// Farbe des Oberteils eines vorhandenen Materials ändern (0 = Original)
export function menschFarbeSetzen(material, modell, farbe = 0) {
  const u = material.userData.u, ton = farbe > 0 ? MENSCH_ARTEN[modell.typ].farben[farbe - 1] : undefined;
  u.uAn.value = ton === undefined ? 0 : 1; if (ton !== undefined) u.uFarbe.value.set(ton);
}

// ---- Zombie-Texturen: je Figur zwei Gesichter (Variante 1, 2; Figur 9 nur Variante 2), je Datei zwei Körperstufen. Erst beim ersten Bedarf, bei wenig Speicher auf 512² verkleinert.
export const ZOMBIE_VARIANTEN = MENSCH_ARTEN.map((a, i) => (a.nur ? [] : i === 9 ? [2] : [1, 2]));
const texturen = new Map();
export const zombieTexturKlein = () => { try { return (navigator.deviceMemory && navigator.deviceMemory <= 4) || (matchMedia?.('(pointer: coarse)').matches && Math.min(screen.width, screen.height) < 900); } catch { return false; } };
export function zombieTextur(modell, variante, klein = zombieTexturKlein()) {
  const schluessel = `${modell.typ}_${variante}_${klein ? 'k' : 'g'}`;
  if (texturen.has(schluessel)) return texturen.get(schluessel);
  const p = (async () => {
    const antwort = await fetch(`modelle/zombies/${MENSCH_ARTEN[modell.typ].name}_${variante}.webp`); if (!antwort.ok) throw new Error('HTTP ' + antwort.status);
    const bild = await createImageBitmap(await antwort.blob(), klein ? { resizeWidth: 512, resizeHeight: 512, resizeQuality: 'high', premultiplyAlpha: 'none' } : { premultiplyAlpha: 'none' });
    const t = new THREE.Texture(bild); t.flipY = false; t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4; t.generateMipmaps = true; t.minFilter = THREE.LinearMipmapLinearFilter; t.magFilter = THREE.LinearFilter;
    if (modell.hoch === 1) t.repeat.set(1, 0.5);   // Figuren ohne Haare: Netz auf 1024×512 gerechnet, die Zombie-Textur ist 1024² (unten die schwere Stufe)
    t.needsUpdate = true; return t;
  })().catch(err => { console.warn('Zombie-Textur ' + schluessel + ' nicht geladen:', err.message); return null; });
  texturen.set(schluessel, p); return p;
}
// Material einer Zombie-Figur auf die Zombie-Textur umstellen: Textur, Körperstufe (0 leicht, 1 schwer), Farbe des Oberteils
export function zombieAussehen(material, modell, tex, stufe, farbe) {
  const u = material.userData.u; material.map = tex; u.uZombie.value = 0; u.uHoch.value = 0.5; u.uStufe.value = stufe; menschFarbeSetzen(material, modell, farbe);
}

// 0.61.0 Hocke (Verstecken): aus der Steh-Bewegung gerechnet – Oberschenkel nach vorn, Knie gebeugt, Füße flach, Oberkörper vorgebeugt; die Hüfte sinkt so weit,
// dass die Füße am Boden bleiben. Winkel: Drehung gegenüber dem Stand um die Querachse der Figur (sie blickt nach +z)
const HOCKE = [['Spine', 22], ['Spine1', 32], ['Neck', 20], ['Head', 2], ['LeftUpLeg', -102], ['LeftLeg', 38], ['LeftFoot', 0], ['LeftToeBase', 0], ['RightUpLeg', -88], ['RightLeg', 55], ['RightFoot', 4], ['RightToeBase', 0]];
export function duckClip(szene, stehen) {
  const s = SkeletonUtils.clone(szene), mixer = new THREE.AnimationMixer(s); mixer.clipAction(stehen).play(); mixer.update(0); s.updateMatrixWorld(true);
  const knochen = n => s.getObjectByName(n), hueft = knochen('Hips'); if (!hueft) return stehen;
  const fussHoehe = () => Math.min(...['LeftFoot', 'RightFoot'].map(n => knochen(n)?.getWorldPosition(new THREE.Vector3()).y ?? 0));
  const vorher = fussHoehe(), quer = new THREE.Vector3(1, 0, 0), welt = new Map(HOCKE.map(([n]) => [n, knochen(n)?.getWorldQuaternion(new THREE.Quaternion())]));
  for (const [n, grad] of HOCKE) {   // von der Hüfte nach außen: jeder Knochen bekommt seine Welt-Drehung, daraus die Drehung zum Elternknochen
    const k = knochen(n); if (!k) continue;
    const soll = new THREE.Quaternion().setFromAxisAngle(quer, grad * Math.PI / 180).multiply(welt.get(n));
    k.quaternion.copy(k.parent.getWorldQuaternion(new THREE.Quaternion()).invert().multiply(soll)); k.updateMatrixWorld(true);
  }
  s.updateMatrixWorld(true);
  const ort = hueft.getWorldPosition(new THREE.Vector3()); ort.y += vorher - fussHoehe(); hueft.parent.worldToLocal(ort);
  const fest = new Map(HOCKE.filter(([n]) => knochen(n)).map(([n]) => [n + '.quaternion', knochen(n).quaternion.toArray()])); fest.set('Hips.position', ort.toArray());
  const spuren = stehen.tracks.filter(t => !fest.has(t.name)).map(t => t.clone());
  for (const [name, w] of fest) spuren.push(new (name.endsWith('position') ? THREE.VectorKeyframeTrack : THREE.QuaternionKeyframeTrack)(name, [0, stehen.duration], [...w, ...w]));
  return new THREE.AnimationClip('ducken', stehen.duration, spuren);
}

// 0.86.0 Deckung (Gefecht): flach auf dem Bauch, Hände schützend auf dem Hinterkopf. 0.99.357 (Gregor: „die Zivilisten liegen immer so verkrüppelt, wenn sie
// sich hinlegen“): vorher Arme über 180° gedreht und Knie nach vorn überstreckt (Füße in der Luft, Arme unter der Brust). Jetzt bekommt jeder Knochen eine
// Zielrichtung im Stand (Figur blickt nach +z, +x = ihre linke Seite; vorn = später unten am Boden, hinten = später oben), dann kippt der Körper an der Hüfte
// um 90° nach vorn und liegt mit dem Rumpf auf. Winkel geprüft: Schulter ~135° gehoben, Ellbogen ~125°, Hüfte 7° gespreizt, Knie 8°, Fuß 35° gestreckt.
export const DECKUNG = {
  // [Knochen, Kindknochen, Zielrichtung (x zur eigenen Seite, y nach oben, z nach vorn)]
  richtung: [['Arm', 'ForeArm', [0.5, 0.82, 0.3]], ['ForeArm', 'Hand', [-0.86, 0.18, -0.48]], ['UpLeg', 'Leg', [0.12, -1, 0]], ['Leg', 'Foot', [0.12, -1, -0.14]]],
  dreh: [['Foot', 35], ['Neck', 8], ['Head', 6]], kipp: 90, boden: 0.13, rumpf: ['Hips', 'Spine', 'Spine1', 'Spine2', 'Neck'],
};
export function deckungClip(szene, stehen) {
  const s = SkeletonUtils.clone(szene), mixer = new THREE.AnimationMixer(s); mixer.clipAction(stehen).play(); mixer.update(0); s.updateMatrixWorld(true);
  const knochen = n => s.getObjectByName(n), hueft = knochen('Hips'); if (!hueft) return stehen;
  const quer = new THREE.Vector3(1, 0, 0), V = () => new THREE.Vector3(), Q = () => new THREE.Quaternion(), gesetzt = new Set();
  const weltSetzen = (k, soll) => { k.quaternion.copy(k.parent.getWorldQuaternion(Q()).invert().multiply(soll)); k.updateMatrixWorld(true); gesetzt.add(k.name); };
  for (const seite of ['Left', 'Right']) {
    const sx = Math.sign((knochen(seite + 'Arm') ?? knochen(seite + 'UpLeg'))?.getWorldPosition(V()).x - hueft.getWorldPosition(V()).x) || (seite === 'Left' ? 1 : -1);
    for (const [n, kind, [x, y, z]] of DECKUNG.richtung) {
      const k = knochen(seite + n), c = knochen(seite + kind); if (!k || !c) continue;
      const ist = c.getWorldPosition(V()).sub(k.getWorldPosition(V())).normalize(), soll = V().set(x * sx, y, z).normalize();
      weltSetzen(k, Q().setFromUnitVectors(ist, soll).multiply(k.getWorldQuaternion(Q())));
    }
    const fuss = knochen(seite + 'Foot'); if (fuss) weltSetzen(fuss, Q().setFromAxisAngle(quer, DECKUNG.dreh[0][1] * Math.PI / 180).multiply(fuss.getWorldQuaternion(Q())));
  }
  for (const [n, grad] of DECKUNG.dreh.slice(1)) { const k = knochen(n); if (k) weltSetzen(k, Q().setFromAxisAngle(quer, grad * Math.PI / 180).multiply(k.getWorldQuaternion(Q()))); }
  weltSetzen(hueft, Q().setFromAxisAngle(quer, DECKUNG.kipp * Math.PI / 180).multiply(hueft.getWorldQuaternion(Q()))); s.updateMatrixWorld(true);   // Hüfte zuletzt: alles kippt mit
  let unten = Infinity; for (const n of DECKUNG.rumpf) { const k = knochen(n); if (k) unten = Math.min(unten, k.getWorldPosition(V()).y); }   // der Rumpf liegt auf, Arme und Füße dürfen tiefer
  const ort = hueft.getWorldPosition(V()); ort.y += DECKUNG.boden - unten; hueft.parent.worldToLocal(ort);
  const fest = new Map([...gesetzt].map(n => [n + '.quaternion', knochen(n).quaternion.toArray()])); fest.set('Hips.position', ort.toArray());
  const spuren = stehen.tracks.filter(t => !fest.has(t.name)).map(t => t.clone());
  for (const [name, w] of fest) spuren.push(new (name.endsWith('position') ? THREE.VectorKeyframeTrack : THREE.QuaternionKeyframeTrack)(name, [0, stehen.duration], [...w, ...w]));
  return new THREE.AnimationClip('deckung', stehen.duration, spuren);
}

// Modell laden (je Figur einmal); null, wenn die Datei fehlt
export function menschLaden(typ) {
  if (geladen.has(typ)) return Promise.resolve(geladen.get(typ));
  let p = unterwegs.get(typ); if (p) return p;
  const lader = new GLTFLoader(); lader.setMeshoptDecoder(MeshoptDecoder);
  p = Promise.all([lader.loadAsync(`modelle/menschen/${MENSCH_ARTEN[typ].name}.glb`), alltagLaden()]).then(([g]) => {
    let material = null; const netze = {};
    g.scene.traverse(o => { if (o.isSkinnedMesh) { netze[o.name] = o; material ??= o.material; o.receiveShadow = false; } });
    if (!netze.nah || !netze.fern) throw new Error('Netze nah/fern fehlen');
    material.map.anisotropy = 4;
    const bild = material.map.image, x = g.scene.userData.mensch ?? {};
    const clips = Object.fromEntries(g.animations.map(a => [a.name, a])); if (clips.stehen) { clips.ducken = duckClip(g.scene, clips.stehen); clips.deckung = deckungClip(g.scene, clips.stehen); if (!MENSCH_ARTEN[typ].soldat) for (const n of Object.keys(HALTUNG)) clips[n] = haltungClip(g.scene, clips.stehen, n); }
    const tempo = { ...x.tempo };
    if (clips.stehen && !MENSCH_ARTEN[typ].soldat) { Object.assign(clips, alltagClips(g.scene, clips.stehen)); clips.humpeln = humpelClip(g.scene, clips.gehen); for (const n of ['tragen', 'humpeln']) tempo[n] = clipTempo(g.scene, clips[n]); }
    return { typ, szene: g.scene, material, clips, tempo, hoehe: x.hoehe ?? MENSCH_ARTEN[typ].hoehe, mittel: x.mittel ?? 0.2, hoch: bild && bild.height < bild.width ? 1 : 0.5 };
  }).catch(err => { console.warn('Mensch ' + MENSCH_ARTEN[typ]?.name + ' nicht geladen:', err.message); return null; })
    .then(d => { geladen.set(typ, d); unterwegs.delete(typ); return d; });
  unterwegs.set(typ, p); return p;
}
// schon geladen? sonst anstoßen und null
export function menschModell(typ) {
  if (geladen.has(typ)) return geladen.get(typ);
  if (MENSCH_ARTEN[typ]) menschLaden(typ);
  return null;
}
// Netze eines Klons vorbereiten: gemeinsames Material, Sichtkugel, fern zunächst aus; gibt { nah, fern } zurück
export function netzeVorbereiten(wurzel, material) {
  const netze = {};
  wurzel.traverse(o => { if (o.isSkinnedMesh) { netze[o.name] = o; o.material = material; o.receiveShadow = false; o.frustumCulled = true; o.boundingSphere = new THREE.Sphere(KUGEL_MITTE.clone(), KUGEL_RADIUS); } });
  netze.fern.visible = false;
  return netze;
}
export function menschKlon(modell, farbe = 0) {
  const wurzel = SkeletonUtils.clone(modell.szene), material = menschMaterial(modell, farbe);
  return { wurzel, material, ...netzeVorbereiten(wurzel, material) };
}
// Haltung der Zombies: Die Zombie-Clips beugen Wirbelsäule und Hals weit nach vorn, Gesichter zeigen zum Boden. Additiv über den Clips (Drehung um die Querachse der Figur an Spine1, Spine2, Neck, Head,
// in den Schlüsselbildern eingerechnet, einmal beim Anlegen der Daten) richtet sich der Oberkörper auf; Schlurfen und Armhaltung bleiben. Je Figur ein anderer Anteil (aufrichtFaktor): manche aufrechter, manche gebückter.
export const AUFRICHTEN = { gesamt: 26, teile: { Spine1: 0.24, Spine2: 0.3, Neck: 0.2, Head: 0.26 } };   // Grad insgesamt (bei Faktor 1) und Verteilung
export const aufrichtFaktor = typ => 0.6 + 0.6 * ((typ * 0.618034 + 0.17) % 1);   // 0,6–1,2
export function zombieAufrichten(szene, clips, faktor) {
  szene.updateMatrixWorld(true);
  const knochen = {}; szene.traverse(o => { if (o.isBone) knochen[o.name] = o; });
  const quer = new THREE.Vector3(1, 0, 0), q = new THREE.Quaternion();
  for (const [name, anteil] of Object.entries(AUFRICHTEN.teile)) {
    const b = knochen[name], p = b?.parent; if (!p) continue;
    const wp = p.getWorldQuaternion(new THREE.Quaternion()), korr = wp.clone().invert().multiply(new THREE.Quaternion().setFromAxisAngle(quer, -AUFRICHTEN.gesamt * faktor * anteil * Math.PI / 180)).multiply(wp);   // um die Querachse der Figur (Welt-x der Bindepose) nach hinten, im Rahmen des Elternknotens
    for (const clip of clips) { const t = clip?.tracks.find(k => k.name === name + '.quaternion'); if (!t) continue; for (let i = 0; i < t.values.length; i += 4) { q.fromArray(t.values, i).premultiply(korr).toArray(t.values, i); } }
  }
}
// Daten für die Zombie-Darstellung (zombiefiguren.mjs): dieselbe Figur mit den Clipnamen der Zombies
export function zombieDaten(modell) {
  if (modell.zombie) return modell.zombie;
  // Idle/Walk/Idle_Attack gehören nur den Zombies; rennen und getroffen teilt sich der Mensch: für die Zombies Kopien, damit die Aufrichtung die Lebenden nicht ändert
  const run = modell.clips.rennen?.clone(), treffer = modell.clips.getroffen?.clone();
  zombieAufrichten(modell.szene, [modell.clips.Idle, modell.clips.Walk, modell.clips.Idle_Attack, run, treffer], aufrichtFaktor(modell.typ));
  return modell.zombie = { name: 'zr_' + MENSCH_ARTEN[modell.typ].name, zivil: modell, szene: modell.szene, skala: 1,
    clips: { Idle: modell.clips.Idle, Walk: modell.clips.Walk, Run: run, Idle_Attack: modell.clips.Idle_Attack, HitReact: treffer, Death: modell.clips.liegen },
    tempo: { Walk: modell.tempo.Walk, Run: modell.tempo.rennen }, bereit: false };   // bereit: Mixamo-Bewegungen (assets/zombieanim/<name>.glb) sind geladen oder fehlen
}

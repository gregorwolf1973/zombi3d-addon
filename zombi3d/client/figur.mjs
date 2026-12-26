// Spielfiguren: Sketchfab-Helden (CC BY 4.0, modelle/figuren/<name>.glb, kanonisches Mixamo-Skelett, Clips Quaternius UAL CC0) laden, je Spieler klonen, Clips nach animwahl.mjs.
// Fehlt die GLB, erscheint eine einfache Platzhalterfigur (Spiel bleibt nutzbar). Namensschild als Sprite.
import * as THREE from 'three';
import { gesteStarten, gesteBeenden, gesteAnwenden } from './geste.mjs';
import { GLTFLoader } from './lib/jsm/loaders/GLTFLoader.js';
import { MeshoptDecoder } from './lib/jsm/libs/meshopt_decoder.module.js';
import * as SkeletonUtils from './lib/jsm/utils/SkeletonUtils.js';
import { TEMPO_GEHEN, TEMPO_RENNEN, FIGUR_HOEHE, SCHLAG_DAUER, TREFFER_DAUER, AUFSTEHEN_DAUER } from '../gemeinsam/regeln.mjs';
import { RICHTUNGEN8, clipWahl, mixamoClip, richtungVier, schrittSkala } from './animwahl.mjs';
import { infoLaden } from './info.mjs';
import { Haltung, MIXAMO_SKELETT, KIT_SKELETT, knochenFinden } from './haltung.mjs';
import { socketsAnbringen, fingerVorbereiten, fingerErgaenzen, fingerAnwenden, istKit, knochenStd, STUETZ_GRIFF } from './sockets.mjs';
import { GriffHaltung } from './griffhaltung.mjs';
import { fernglasHalten } from './fernglas.mjs';   // 12.12. Fernglas vor den Augen
import { schulterHalten } from './schulter.mjs';   // 12.12. Grabenkampf: Hand auf der Schulter des Vordermanns
import { handRahmen, waffeAusHand } from './griffik.mjs';
import { SCHWUNG_DAUER } from './schwung.mjs';
import { unlitBeleuchten } from './heldenmaterial.mjs';
import { lageGewichte, weicheLage } from './soldatpose.mjs';
import { lageWechsel, lageWechselAnwenden } from './lagewechsel.mjs';
import { SPIELER_LAGE_TEMPO } from '../gemeinsam/lagezeiten.mjs';
import { heldBasis } from '../gemeinsam/bwgesichter.mjs';
import { gesichtSetzen } from './bwgesichter.mjs';
import { dreckEinrichten, dreckSchritt, dreckEntsorgen } from './dreck.mjs';   // 20.12. dreckige Kleidung
import { soldatUltra } from './soldatenultra.mjs';   // 18.12. Ultra: Normal-/Rauheitskarten der BW-Soldaten
import { SCHRITT, schrittZiel, schrittRichtung } from './soldatenbewegung.mjs';
import { humpelClip, clipTempo } from './alltag.mjs';   // 25.12. Humpeln
import { Huelsen } from './huelsen.mjs';   // 25.12. ausgeworfene Hülsen
import { abzLesen, ABZ_FARBE } from '../gemeinsam/lehrsaal.mjs';

// Comic-Helden (Kit): alle vier teilen dasselbe Skelett; die Netz-Höhe schwankt je nach Frisur (Lis 1,58 m, Matt 1,36 m), daher ein fester Maßstab nach Matt (Kopfgelenk 0,86 m)
const KIT_HOEHE = 1.357;
const geladen = new Map();   // Figurname → { szene, clips, tempo, skala } | null (fehlt)
const unterwegs = new Map();   // Figurname → Promise, solange sie lädt (gleichzeitige Anfragen laden nur einmal)

// Figur laden und auf hoehe (m) skalieren (nur ohne `fest`; die Sketchfab-Figuren sind schon in Spielgröße); tempo = Eigengeschwindigkeit der Lauf-Clips in m/s nach der Skalierung
export async function figurLaden(name, hoehe = FIGUR_HOEHE) {
  if (geladen.has(name)) return geladen.get(name);
  // 1.0 Gesichtshelden (<figur>_g<n>): Daten der Grundfigur (einmal geladen) mit festem Gesicht – name bleibt die Grundfigur (Sockets, Tempo, Griffe)
  const b = heldBasis(name);
  if (b.gesicht) { const d = await figurLaden(b.figur, hoehe), r = d ? Object.assign(Object.create(d), { gesicht: b.gesicht }) : null; if (!geladen.has(name)) geladen.set(name, r); return geladen.get(name); }
  if (!unterwegs.has(name)) { const t0 = performance.now(); unterwegs.set(name, figurHolen(name, hoehe).finally(() => { unterwegs.delete(name); globalThis.__geladen?.push('figur:' + name + ':' + Math.round(performance.now() - t0)); })); }   // Messung (0.44.1)
  return unterwegs.get(name);
}
async function figurHolen(name, hoehe) {
  let r = null;
  const lader = new GLTFLoader(); lader.setMeshoptDecoder(MeshoptDecoder);
  const animP = animHolen(name, lader); tempoTabelleHolen();   // 0.46.1: Mixamo-Clips und Tempotabelle gleichzeitig mit der Figur laden, nicht nacheinander
  try {
    const gltf = await lader.loadAsync(`modelle/figuren/${name}.glb`);
    gltf.scene.traverse(o => { if (o.isSkinnedMesh) { o.frustumCulled = false; o.castShadow = true; } });
    { const helm = gltf.scene.getObjectByName('helm'), muetze = gltf.scene.getObjectByName('muetze'); if (helm && muetze) helm.visible = false; }   // 10.12. Tracht: ohne Helm mit Mütze (client/tracht.mjs schaltet um)
    if (/^(bw_|g_s)/.test(name)) await soldatUltra(gltf.scene);   // Gewebe-Relief auf allen Stufen, Ultra-Karten nur auf Ultra (vor dem ersten Klon)
    unlitBeleuchten(gltf.scene);   // VRoid-Helden: unlit-Material folgt Tageszeit und Lampen (heldenmaterial.mjs)
    gltf.scene.updateMatrixWorld(true);
    const gemessen = new THREE.Box3().setFromObject(gltf.scene).getSize(new THREE.Vector3()).y, skala = t0Fest(gltf) ? 1 : istKit(gltf.scene) ? hoehe / KIT_HOEHE : gemessen > 0.5 ? hoehe / gemessen : 1;   // fest: Modell ist schon in Metern/Spielgröße (Sketchfab-Zombies)
    const t0 = gltf.scene.userData?.zombi3d?.clipTempo ?? {};
    r = { name, locker: gltf.scene.userData?.zombi3d?.locker ?? null, szene: gltf.scene, clips: Object.fromEntries(gltf.animations.map(a => [a.name, a])), tempo: Object.fromEntries(Object.entries(t0).map(([k, v]) => [k, v * skala])), skala };
    await tempoKorrigieren(r);   // gemessene Bodengeschwindigkeit statt Schätzung, Hüft-Wippen der Lauf-Clips dämpfen
    await mixamoErgaenzen(r, lader, animP);   // optionale Mixamo-Clips (assets/anim/<held>.glb, nicht im Repo); fehlen sie, bleiben die UAL-Clips
    if (istKit(gltf.scene)) zielClipBauen(r);   // nur Comic-Helden (die realistischen haben ihre eigenen Zielclips)
    const duck = r.clips.Duck;   // Hocke halten: erste Hälfte des Ducken-Clips (Wiederbeleben, Durchsuchen)
    if (duck) r.clips.Duck_halt = THREE.AnimationUtils.subclip(duck, 'Duck_halt', 0, Math.max(2, Math.round(duck.duration * 0.5 * 30)), 30);
  } catch (e) { console.warn('Figur ' + name + ' nicht geladen, Platzhalter:', e.message); }
  geladen.set(name, r);
  return r;
}

// Tempo der UAL-Lauf-Clips: daten/clip_tempo.json (tools/pruefen_tempo.mjs misst die Fußgeschwindigkeit in der Standphase). Die Schätzung aus dem Figurenbau lag bei Run bis 1,6-fach zu niedrig,
// der Clip lief dadurch viel zu schnell und wirkte wie Hüpfen. Dazu das senkrechte Hüft-Wippen (Run 26 cm, Zombies 25 cm) auf einen Teil dämpfen (Hüfte um den Mittelwert gestaucht).
let tempoTabelle = null;
const tempoTabelleHolen = () => (tempoTabelle ??= fetch('daten/clip_tempo.json').then(x => (x.ok ? x.json() : {})).catch(() => ({})));
const DAEMPFUNG = { Run: 0.55, Run_Gun: 0.55, Run_Sprint: 0.7, Run_Arms: 0.6, Walk: 0.85, Walk_Gun: 0.85 };
export async function tempoKorrigieren(r) {
  const t = (await tempoTabelleHolen())[r.name];
  if (t) for (const [k, v] of Object.entries(t)) r.tempo[k] = v * r.skala;
  for (const [k, f] of Object.entries(DAEMPFUNG)) {
    const tr = r.clips[k]?.tracks.find(x => x.name === 'Hips.position'); if (!tr) continue;
    const v = tr.values; let m = 0; for (let i = 1; i < v.length; i += 3) m += v[i]; m /= v.length / 3;
    for (let i = 1; i < v.length; i += 3) v[i] = m + (v[i] - m) * f;
  }
}

// Mixamo-Animationen (Adobe, optional, liegen nur im Asset-Ordner des Servers): Clips P_* (Pistole) und G_* (Gewehr/Schrot) kommen zu den Clips der Figur hinzu, ihr Tempo (m/s, aus der
// Wurzelbewegung gemessen) zu r.tempo. P_Fire (Schuss-Clip der Pistole) wird als additive Schicht für die Arme zugeschnitten: nur das Anschlagen des Schusses (0,55–0,87 s), bezogen auf die
// gehaltene Zielhaltung (letztes Bild), ohne Wirbelsäule (die richtet der Aim-Offset ohnehin aus). Fehler/404 → leise zurück auf die UAL-Clips.
// Mixamo-GLB holen (null = keine für diesen Helden); Fehler kommen als { fehler } zurück, damit ein vorab gestartetes Laden keine unbehandelte Ablehnung erzeugt
// 26.12. Gregor (gleiche Bewegungen für alle BW-Soldaten): Die Figuren der Bundeswehr laufen auch als Spieler, Mitspieler und Bot mit den freien Clips – dieselben wie bei den Soldaten der KI und in der verkauften
// Fassung. Seitwärts richtet beineRichten die Beine, gebückt/humpeln macht client/soldatenbewegung.mjs. Nebenbei entfallen je Figur rund 45 Clips (weniger Speicher und Ladezeit).
export const OHNE_MIXAMO = name => /^bw_/.test(name);
function animHolen(name, lader) {
  if (OHNE_MIXAMO(name)) return Promise.resolve(null);
  return infoLaden().then(info => (info.anim?.includes(name) ? lader.loadAsync(`assets/anim/${name}.glb`) : null)).catch(fehler => ({ fehler }));
}
export async function mixamoErgaenzen(r, lader, vorab = null) {
  try {
    const g = await (vorab ?? animHolen(r.name, lader));
    if (!g) return false;
    if (g.fehler) throw g.fehler;
    for (const a of g.animations) r.clips[a.name] = a;
    const t = g.scene.userData?.zombi3d?.clipTempo ?? {};
    for (const [k, v] of Object.entries(t)) r.tempo[k] = v * r.skala;
    const f = r.clips.P_Fire;
    if (f) {
      const arme = f.tracks.filter(k => /^(Left|Right)(Shoulder|Arm|ForeArm|Hand)\./.test(k.name) || /^(Shoulder|UpperArm|LowerArm)[LR]\./.test(k.name));   // Mixamo- bzw. Kit-Namen (Punkt im Namen entfernt der Lader)
      const kick = THREE.AnimationUtils.subclip(new THREE.AnimationClip('P_Fire', f.duration, arme), 'P_Fire_add', 16, 27, 30);
      THREE.AnimationUtils.makeClipAdditive(kick, kick.tracks[0].times.length - 1, kick, 30);
      r.clips.P_Fire_add = kick; delete r.clips.P_Fire;
    }
    r.mixamo = true;
    return true;
  } catch (e) { console.warn('Mixamo-Clips für ' + r.name + ' nicht geladen (Rückfall UAL):', e.message); return false; }
}

// Comic-Helden: Idle_Gun hält die Waffe schräg nach oben (Lauf ~40° hoch, 25° zur Seite); der Aim-Offset müsste dafür den Oberkörper tief nach vorn beugen. Darum ein eigener Zielclip „Aim_Gun“:
// Unterkörper aus Idle_Gun (steht), Oberkörper und Arme als feste Pose aus Walk_Gun (dort liegt der Lauf waagerecht, Abweichung < 5°).
const ATEM = new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(1, 0, 0), 0.0045);
const OBERKOERPER = /^(Abdomen|Torso|Neck|Head|Shoulder|UpperArm|LowerArm|Pinky|Middle|Index|Thumb)/, ZIEL_PHASE = 0.5;
export function zielClipBauen(r) {
  const still = r.clips.Idle_Gun, geh = r.clips.Walk_Gun; if (!still || !geh || r.clips.Aim_Gun) return;
  const tracks = still.tracks.filter(t => !OBERKOERPER.test(t.name)).map(t => t.clone());
  for (const t of geh.tracks) {
    if (!OBERKOERPER.test(t.name)) continue;
    const wert = Array.from(t.createInterpolant().evaluate(ZIEL_PHASE * geh.duration));   // Pose bei halber Schrittphase
    // Die Pose darf nicht ganz still stehen: Der AnimationMixer schreibt einen Knochen nur bei geänderten Werten, eine feste Pose ließe die Haltungskorrektur (Aim/IK) jedes Bild neu draufrechnen.
    // Darum atmet der Oberkörper unmerklich (Drehung von 0,25° in der Mitte des Clips); Positionsspuren bleiben fest (die Haltung ändert nur Drehungen).
    let mitte = wert;
    if (t.name.endsWith('.quaternion')) { const q = new THREE.Quaternion(...wert).multiply(ATEM.clone()); mitte = [q.x, q.y, q.z, q.w]; }
    tracks.push(new t.constructor(t.name, [0, still.duration / 2, still.duration], [...wert, ...mitte, ...wert]));
  }
  r.clips.Aim_Gun = new THREE.AnimationClip('Aim_Gun', still.duration, tracks);
}

const t0Fest = g => !!g.scene.userData?.zombi3d?.fest;
const klemme = (v, a, b) => Math.min(b, Math.max(a, v));

const _sp = new THREE.Vector3();
// 3a: abz = Abzeichen (gemeinsam/lehrsaal.mjs) – kleine farbige Punkte rechts im Schild (Erste Hilfe ✚, Schießen ◎, Lehrsaal ≡)
function schild(text, abz = 0) {
  const c = document.createElement('canvas'); c.width = 256; c.height = 64;
  const g = c.getContext('2d'); g.font = 'bold 34px system-ui, sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle';
  g.fillStyle = 'rgba(0,0,0,0.55)'; g.beginPath(); g.roundRect(8, 6, 240, 52, 14); g.fill();
  const a = abz ? abzLesen(abz) : null, punkte = a ? [[a.eh, '+'], [Math.min(3, a.schiessen), a.schiessen >= 4 ? '★' : '◎'], [a.ls, '≡'], [a.abc, '☣'], [a.pza, '⊕']].filter(([st]) => st) : [];   // 4a: ABC
  const rechts = punkte.length * 22;
  g.fillStyle = '#fff'; g.fillText(text.slice(0, 16), 128 - rechts / 2, 33, 224 - rechts);
  punkte.forEach(([st, z], i) => { const x = 236 - rechts + 11 + i * 22; g.fillStyle = ABZ_FARBE[st]; g.beginPath(); g.arc(x, 32, 9, 0, Math.PI * 2); g.fill(); g.fillStyle = '#20241a'; g.font = 'bold 13px sans-serif'; g.fillText(z, x, 33); });
  const tex = new THREE.CanvasTexture(c); tex.colorSpace = THREE.SRGBColorSpace;
  const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: tex, transparent: true }));
  s.scale.set(1.3, 0.325, 1); s.position.y = FIGUR_HOEHE + 0.35; s.renderOrder = 10;
  return s;
}

// 0.99.18 Testmenü „Bot-Gedanken“: gelbe Zeile über dem Namensschild, immer gleich groß am Bildschirm und durch Büsche sichtbar
function gedankenSchild(text) {
  const c = document.createElement('canvas'); c.width = 512; c.height = 56;
  const g = c.getContext('2d'); g.font = 'bold 26px system-ui, sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle';
  const t = text.slice(0, 40), w = Math.min(500, g.measureText(t).width + 28);
  g.fillStyle = 'rgba(0,0,0,0.6)'; g.beginPath(); g.roundRect(256 - w / 2, 4, w, 48, 12); g.fill();
  g.fillStyle = '#ffd84a'; g.fillText(t, 256, 29);
  const tex = new THREE.CanvasTexture(c); tex.colorSpace = THREE.SRGBColorSpace;
  const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: tex, transparent: true, depthTest: false, sizeAttenuation: false }));
  s.scale.set(0.36, 0.039, 1); s.position.y = FIGUR_HOEHE + 0.8; s.renderOrder = 11;
  return s;
}

export const SCHILD_VOLL = 4, SCHILD_AUS = 0.9, SCHILD_KLEIN = 1.6;   // m zur Kamera: ab 4 m volle Größe, näher schrumpft das Schild mit (gleiche Größe am Bildschirm), unter 1,6 m blendet es aus, unter 0,9 m ist es weg
// Größe (Faktor) und Deckkraft des Namensschilds beim Abstand d zur Kamera
export function schildMass(d) { return { f: Math.min(1, Math.max(d, 0.01) / SCHILD_VOLL), a: d <= SCHILD_AUS ? 0 : d >= SCHILD_KLEIN ? 1 : (d - SCHILD_AUS) / (SCHILD_KLEIN - SCHILD_AUS) }; }
// E8: SkeletonUtils.clone gibt jedem Hautnetz ein eigenes Skelett, auch wenn im Modell mehrere Netze dasselbe nutzen (VRoid: viele Teile, je über 100 Knochen).
// three.js rechnet dann die Knochenmatrizen je Netz und Bild neu. Netze mit denselben Knochen und derselben Bindepose teilen sich hier wieder EIN Skelett.
export function skeletteTeilen(wurzel) {
  const erste = [];
  wurzel.traverse(o => {
    if (!o.isSkinnedMesh) return;
    const sk = o.skeleton, e = erste.find(x => x.boneInverses === sk.boneInverses && x.bones.length === sk.bones.length && x.bones.every((b, i) => b === sk.bones[i]));
    if (e) { if (e !== sk) { sk.dispose?.(); o.skeleton = e; } } else erste.push(sk);
  });
  return erste.length;
}

// 0.75.0 hingelegt: bäuchlings gekippt (Füße am Drehpunkt), um LIEGT_RUECK zurückgesetzt, damit die Hüfte am Spielerort liegt
const _kp = new THREE.Vector3(), _kq = new THREE.Vector3();   // 0.99.22 Schild am Kopf
export const LIEGT_DREH_FREI = 30 * Math.PI / 180, LIEGT_DREH_TEMPO = 120 * Math.PI / 180, LIEGT_DREH_MAX = 45 * Math.PI / 180;   // 0.99.22 liegend zielen: frei, Nachdrehen je s, höchstens
const LIEGT_KIPP = Math.PI / 2, LIEGT_RUECK = 0.9, LIEGT_HOCH = 0.12, LIEGT_ZEIT = 0.45;   // 0.91.0 Hinlegen/Aufstehen mit Übergang (s)
const RENN_TAKT_MAX = 0.9, WAFFE_WEG = 0.5, _wh = { p: new THREE.Vector3(), q: new THREE.Quaternion(), ist: new THREE.Vector3() };
const GANG = new Set(['stehen', 'gehen', 'rennen', 'sprinten']);
export class Figur {
  // Namensschild an den Kameraabstand anpassen (jedes Bild): nah nie größer am Bildschirm als bei 4 m, ganz nah ausgeblendet
  schildAnpassen(kamera) {
    const s = this.schild; if (!s && !this.gedanke) return;
    this.schildAmKopf();
    if (!s) return;
    const m = schildMass(s.getWorldPosition(_sp).distanceTo(kamera.position));
    s.scale.set(1.3 * m.f, 0.325 * m.f, 1); s.material.opacity = m.a; s.visible = m.a > 0.02;
  }
  // Namensschild neu beschriften (z. B. 🤖, solange ein Bot den abwesenden Spieler vertritt)
  gedankeSetzen(text) {
    if (text === (this.gedankeText ?? '')) return; this.gedankeText = text;
    if (this.gedanke) { this.gruppe.remove(this.gedanke); this.gedanke.material.map.dispose(); this.gedanke.material.dispose(); this.gedanke = null; }
    if (text) this.gruppe.add(this.gedanke = gedankenSchild(text));
    this.schildW = undefined;
  }
  nameSetzen(name, abz = this.schildAbz ?? 0) { this.schildName = name; this.schildAbz = abz; if (this.schild) { this.gruppe.remove(this.schild); this.schild.material.map.dispose(); this.schild.material.dispose(); } this.gruppe.add(this.schild = schild(name, name ? abz : 0)); this.schildW = undefined; }
  static alle = new Set();   // alle Figuren mit Bild (für Gesten bei Explosionen und fremden Würfen)
  // o.mixamo false: nur die freien Clips, auch wenn es Mixamo-Clips gibt (Soldaten der KI: ihre Bewegungen in client/soldatenbewegung.mjs sind für die freien Clips gebaut)
  constructor(daten, name = '', waffenModelle = null, o = {}) {
    Figur.alle.add(this);
    this.neu = true; this.gruppe = new THREE.Group(); this.waffenModelle = waffenModelle; this.mixer = null; this.aktiv = null; this.anim = 'stehen'; this.aktionen = {};
    this.waffe = 'faust'; this.zielt = false; this.richtung = 'vor'; this.hand = null; this.waffenObjekt = null; this.schluessel = ''; this.haltung = null;
    this.ueberArt = null; this.ueberT = 0; this.ueberGes = 0; this.ruck = 0; this.schussT = 0; this.griffH = null; this.nurS = false; this.schwungT = -1;
    if (daten) {
      this.tempo = daten.tempo; this.daten = daten;   // daten.szene: Ruhepose für die Bewegungsaufnahmen (lagewechsel.mjs)
      const k = SkeletonUtils.clone(daten.szene); skeletteTeilen(k); k.scale.multiplyScalar(daten.skala); this.koerper = k; this.gruppe.add(k);
      this.mixer = new THREE.AnimationMixer(k);
      for (const [n, clip] of Object.entries(daten.clips)) { if (/^[PG]_/.test(n) || n === 'P_Fire_add') continue; const a = this.mixer.clipAction(clip); a.setLoop(THREE.LoopRepeat); this.aktionen[n] = a; }
      if (daten.mixamo && o.mixamo !== false) {   // Mixamo-Clips erst bei Bedarf anlegen (rund 45 Clips × 23 Spuren je Figur wären sonst Tausende Bindungen)
        const roh = this.aktionen, clips = daten.clips, mixer = this.mixer;
        this.aktionen = new Proxy(roh, { get: (t, n) => t[n] ?? (typeof n === 'string' && /^[PG]_/.test(n) && clips[n] ? (t[n] = (() => { const a = mixer.clipAction(clips[n]); a.setLoop(THREE.LoopRepeat); return a; })()) : undefined) });
        this.mixamo = true;
      }
      this.aktiv = this.aktionen.Idle; if (this.aktiv) { this.aktiv.timeScale = STEH_TAKT; this.aktiv.play(); }
      // Hand-Sockets (daten/handsockets.json) an beide Hände; die Waffe hängt am rechten Socket. Ruhepose der Finger merken, bevor der Mixer läuft.
      this.held = daten.name;
      this.sockets = socketsAnbringen(k, waffenModelle?.sockets, daten.name, daten.szene.userData?.zombi3d?.hand);
      const skelett = istKit(k) ? KIT_SKELETT : MIXAMO_SKELETT;   // Comic-Helden (Quaternius-Kit) haben ein eigenes Skelett
      this.hand = this.sockets.R ?? knochenFinden(k, skelett.waffenHand);
      fingerErgaenzen(k);
      this.finger = fingerVorbereiten(k, 'R'); this.fingerL = fingerVorbereiten(k, 'L');   // Waffenhand (griff) und Stützhand (griffL), auch für die Comic-Helden (0.10.4)
      this.locker = daten.locker;   // lockere Fingerhaltung freier Hände (Drehung je Knochen, aus der Figuren-GLB); ohne Angabe gilt die Ruhepose
      this.haltung = new Haltung(k, skelett, this.sockets);
      // E5: Helden mit Mixamo-Skelett und Fingern halten die Waffe über Griffpunkte (griffhaltung.mjs). Die Handrahmen (Mitte der Handfläche, Achsen wie die Sockets) entstehen für beide
      // Hände aus den Knochen der Ruhepose – gleich für jeden Helden, nichts einzustellen. (Die gespeicherten Sockets waren von Hand verschobene Hilfspunkte; die Comic-Helden nutzen sie weiter.)
      if (!istKit(k) && this.sockets.R) {
        const kn = n => knochenStd(k, n), rahmen = {};
        for (const S of ['R', 'L']) { const h = kn('Hand_' + S), m = kn(`Middle_${S}_1`), z = kn(`Index_${S}_1`), kl = kn(`Pinky_${S}_1`); if (h && m && z && kl) rahmen[S] = handRahmen(h, m, z, kl, S); }
        if (rahmen.R && rahmen.L) {
          this.sockets.L?.removeFromParent(); this.sockets.L = rahmen.L; this.rahmen = rahmen;
          const gh = new GriffHaltung(k, this.gruppe, rahmen, daten.name, name || null); if (gh.ok) this.griffH = gh;
        }
      }
      dreckEinrichten(this, daten.name, k);   // 20.12. Schlamm auf der Kleidung (client/dreck.mjs), vor den Gesichtern
      if (daten.gesicht) gesichtSetzen(this, daten.name, daten.gesicht);   // 1.0 Gesichtshelden
      this.variante = [...name].reduce((a, c) => a + c.charCodeAt(0), 0) % 2;   // Messer-Variante (Kampfmesser/Fleischermesser) je Spielername
    } else this.platzhalter();
    if (name) { this.schildName = name; this.gruppe.add(this.schild = schild(name)); }
  }
  // Finger einer Hand stellen: griff = Werte je Finger (Waffe) oder null = freie Hand
  fingerStellen(ketten, griff) {
    fingerAnwenden(ketten, griff);
    if (griff || !ketten || !this.locker) return;
    for (const kette of Object.values(ketten)) for (const g of kette) { const q = this.locker[g.knochen.name]; if (q) g.knochen.quaternion.fromArray(q); }
  }
  platzhalter() {
    const m = new THREE.MeshLambertMaterial({ color: 0x3b4a5a });
    const k = new THREE.Group();
    const leib = new THREE.Mesh(new THREE.CapsuleGeometry(0.28, 1.0, 4, 8), m); leib.position.y = 0.9; leib.castShadow = true;
    const kopf = new THREE.Mesh(new THREE.SphereGeometry(0.17, 12, 8), new THREE.MeshLambertMaterial({ color: 0xd9b08c })); kopf.position.y = 1.62; kopf.castShadow = true;
    const nase = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.06, 0.14), m); nase.position.set(0, 1.62, 0.18);   // zeigt die Blickrichtung (+z)
    k.add(leib, kopf, nase); this.koerper = k; this.gruppe.add(k); this.tempo = {};
  }
  // Animation wechseln (weich überblenden); timeScale = Spieltempo / Eigentempo des Clips, damit die Füße nicht rutschen.
  // Welcher Clip läuft, entscheidet animwahl.mjs (clipWahl): mit Waffe Idle_Gun/Walk_Gun/Run_Gun, Schlag = Punch (Messer: Stab; Schläger: beidhändiger Schwung aus dem Code), Treffer = HitReact,
  // Boden = Death (letztes Bild = liegt), Aufstehen = Death rückwärts, Helfen/Durchsuchen = Hocke halten, Rückwärtsgehen = Walk/Run rückwärts.
  // o = { waffe, zielt, richtung } – Waffe in der Hand, Zielhaltung, Bewegungsrichtung zur Blickrichtung (vor/rueck/links/rechts).
  setzeAnim(anim, o = {}) {
    // 0.75.0 hingelegt (liegen/kriechen): die Figur liegt bäuchlings (setzePose kippt sie), dazu die Steh- bzw. Gehbewegung ohne Zielhaltung
    const liegt = anim === 'liegen' || anim === 'kriechen';
    if (this.waffenObjekt) this.waffenObjekt.userData.zweibeinSoll = anim === 'liegen';   // 3b Zweibein (client/zweibein.mjs): nur still liegend ausgeklappt
    if (liegt !== !!this.liegt) { this.liegt = liegt; this.schluessel = null; }
    // 0.96.0 Gregor: „Liegen mit Gewehr im Anschlag“ – mit Schusswaffe und Zielhaltung liegt der Held wie die Soldaten (client/soldatpose.mjs weicheLage:
    // über das Knie hinlegen, Brust angehoben, Waffe nach vorn, zielt weiter aufs Fadenkreuz); kriechend robbt er in dieser Lage (Beine ruhig).
    // 0.99.22 Gregor: „Hinlegen und Aufstehen ohne Gewehr mit der Gewehr-Mocap, Gewehr ausgeblendet“ – ohne Schusswaffe (Faust, Messer, Wurfwaffe) liegt er genauso,
    // nur was er in der Hand hält, ist solange unsichtbar (vorher: steif gekippte Stehpose)
    const ohneGewehr = ['faust', 'messer', 'schlaeger', 'granate', 'molotow'].includes(o.waffe ?? 'faust');
    const anschlag = liegt && !!this.haltung && !!this.mixer;
    if (anschlag !== !!this.anschlag) { this.anschlag = anschlag; this.schluessel = null; }
    if (anschlag) { anim = 'stehen'; o = { ...o, zielt: true, duckt: false }; }
    else if (liegt) { anim = anim === 'kriechen' ? 'gehen' : 'stehen'; o = { ...o, zielt: false, duckt: false }; }
    const waffe = o.waffe ?? 'faust', zielt = !!o.zielt, richtung = o.richtung ?? 'vor', duckt = !!o.duckt;   // richtung: 4 oder 8 Sektoren (animwahl.richtung8); anim darf auch 'sprinten' sein (Werkstatt)
    if (waffe !== this.waffe) this.waffeSetzen(waffe);
    if (this.waffenObjekt) this.waffenObjekt.visible = !(ohneGewehr && (anschlag || (this.lw?.l ?? 0) > 0.01 || (this.lw?.k ?? 0) > 0.01));   // 0.99.22 auch im Übergang (Aufstehen)
    const humpelt = anim === 'gehen' ? this.humpelt ?? '' : '';   // 25.12. nach einem Beintreffer ('Left'/'Right'): client/alltag.mjs humpelClip
    const schl = humpelt + anim + '|' + waffe + '|' + zielt + '|' + richtung + '|' + duckt + '|' + (o.stufe ?? '');
    if (schl === this.schluessel) return;
    const war = this.anim, warEinmal = this.einmal; this.schluessel = schl; this.anim = anim;
    if (anim === 'helfen' && war !== 'helfen') this.geste('knien'); else if (war === 'helfen' && anim !== 'helfen') this.gesteAus('knien'); this.zielt = zielt; this.richtung = richtung;
    if (!this.mixer && this.koerper) this.koerper.rotation.x = anim === 'boden' ? -Math.PI / 2 : 0;   // Platzhalter: einfach hinlegen
    const schwung = waffe === 'schlaeger' && !!this.griffH;
    if (anim === 'schlagen' && schwung) {
      if (war !== 'schlagen') this.schwungT = 0;
      if (this.aktiv && !warEinmal) return;   // der Lauf-Clip bleibt (die Beine laufen weiter), der Schwung kommt in griffAnwenden darüber
    }
    let w = clipWahl(anim === 'sprinten' ? 'rennen' : anim, { waffe, zielt, richtung: richtungVier(richtung), schwung }, n => !!this.aktionen[n]);
    const mix = this.mixamo && !w.einmal ? mixamoClip(waffe, anim, { zielt, richtung, duckt, stufe: o.stufe }, n => !!this.aktionen[n]) : null;   // Mixamo ersetzt die Waffen-Clips (Einmal-Clips bleiben UAL)
    if (mix) w = { clip: mix, einmal: null, rueckwaerts: false, mixamo: true };
    let clipName = w.einmal?.halt && this.aktionen[w.clip + '_halt'] ? w.clip + '_halt' : w.clip;
    if (humpelt) clipName = this.humpelAktion(clipName, humpelt);
    const neu = this.humpelA?.[clipName] ?? this.aktionen[clipName] ?? this.aktionen.Idle; if (!neu) return;
    this.einmal = !!w.einmal;
    const vorz = w.rueckwaerts ? -1 : 1;
    const tempoFuer = () => {
      const v = (anim === 'rennen' || anim === 'sprinten' ? TEMPO_RENNEN : anim === 'gehen' ? TEMPO_GEHEN : 0) * (this.tempoF ?? 1);   // tempoF: Stärke „Tempo“ (spiel.mjs)
      if (!v) return anim === 'stehen' ? STEH_TAKT : 1;   // 0.99.97 Gregor: „Im Stehen schnaufen die Soldaten zu schnell“ – Steh-Clips (Atmen) halb so schnell
      const s = w.mixamo ? schrittSkala(v, this.tempo[clipName] ?? this.tempo[w.clip]).skala : vorz * klemme(v / (this.tempo[clipName] || this.tempo[w.clip] || v), 0.6, 1.6);   // Mixamo: Tempo aus der Wurzelbewegung, begrenzt 0,6–1,6
      // 0.99.76 Gregor: „Rennen ist noch etwas zu schnell“ – die Renn-Clips treten kurz (≈1,2 m), bei 6,5 m/s liefen sie 1,3-fach: 5 Tritte je Sekunde. Höchstens 0,9-fach
      // (Standardheld alle 0,28 s, gut 3,5 je Sekunde); dafür rutschen die Füße bei vollem Rennen etwas
      return anim === 'rennen' || anim === 'sprinten' ? Math.sign(s) * Math.min(Math.abs(s), RENN_TAKT_MAX) : s;
    };
    this.tempoFn = w.einmal ? null : tempoFuer;   // 0.99.40 für tempoSetzen (Soldaten: Takt nach dem Ist-Tempo)
    if (neu === this.aktiv && !w.einmal) { neu.timeScale = tempoFuer(); return; }   // gleicher Clip (z. B. andere Richtung): weiterlaufen lassen, nur Tempo anpassen
    const zeit = this.aktiv && !warEinmal ? this.aktiv.time : 0;
    neu.reset().setEffectiveWeight(1).play();
    if (w.einmal) {
      neu.setLoop(THREE.LoopOnce, 1); neu.clampWhenFinished = true;
      const d = neu.getClip().duration, soll = anim === 'schlagen' ? SCHLAG_DAUER : anim === 'aufstehen' ? AUFSTEHEN_DAUER : anim === 'treffer' ? TREFFER_DAUER : anim === 'aufheben' ? 0.5 : 0;
      neu.timeScale = soll ? d / soll : 1;
      if (w.einmal.rueck) { neu.time = d; neu.timeScale = -neu.timeScale; }
      if (anim === 'boden' && this.neu) { neu.time = d; this.mixer?.update(0); }   // schon beim ersten Sehen am Boden: gleich liegend
    } else {
      neu.setLoop(THREE.LoopRepeat);
      neu.timeScale = tempoFuer();
      if (anim !== 'stehen' && (war === 'gehen' || war === 'rennen' || war === 'sprinten') && this.aktiv) neu.time = (zeit / (this.aktiv.getClip().duration || 1) % 1 + 1) % 1 * neu.getClip().duration;   // Wechsel Gehen/Rennen/Richtung: Schrittphase behalten
    }
    if (this.aktiv && this.aktiv !== neu) this.aktiv.crossFadeTo(neu, anim === 'treffer' ? 0.05 : war !== anim && GANG.has(war) && GANG.has(anim) ? 0.45 : w.mixamo ? 0.2 : 0.15, false);   // 11.12. Gangwechsel weich
    this.aktiv = neu;
  }

  // 25.12. Humpel-Fassung eines Geh-Clips (einmal je Figurdatei und Seite gerechnet) → Name der Aktion
  humpelAktion(clip, seite) {
    const n = 'humpel' + seite + clip, d = this.daten; if (this.humpelA?.[n]) return n;
    const c = (d.humpelClips ??= {})[n] ??= (d.clips[clip] && humpelClip(d.szene, d.clips[clip], seite, n)) || false; if (!c) return clip;
    this.tempo[n] ??= (this.tempo[clip] ?? 1) * clipTempo(d.szene, c) / (clipTempo(d.szene, d.clips[clip]) || 1);
    (this.humpelA ??= {})[n] = this.mixer.clipAction(c).setLoop(THREE.LoopRepeat); return n;
  }

  // 0.99.40 Gregor: „Die BW-Soldaten bewegen die Beine beim Laufen zu schnell“ – der Lauf-Clip lief im Takt des Spieler-Tempos (1,8 m/s), die Soldaten gehen aber oft nur
  // 0,7–1,3 m/s (hinter dem Panzer, im Einzelfile). f = Ist-Tempo / Spieltempo des Clips; der laufende Clip übernimmt es sofort.
  tempoSetzen(f) {
    if (Math.abs((this.tempoF ?? 1) - f) < 0.03) return;
    this.tempoF = f; if (this.aktiv && !this.einmal && this.tempoFn) this.aktiv.timeScale = this.tempoFn();
  }

  // Waffe an den rechten Hand-Socket nehmen (waffenModelle.erzeuge(art, variante) liefert Objekt mit Lage relativ zum Socket, `muendung`, `vorder`)
  waffeSetzen(art) {
    this.waffe = art;
    if (this.waffenObjekt) { this.waffenObjekt.removeFromParent(); this.waffenObjekt = null; }
    if (art !== 'faust' && this.hand && this.waffenModelle) {   // Griffpunkte: Waffe hängt an der Figur und wird jedes Bild gelegt (griffhaltung.mjs); Comic-Helden: Kind des Hand-Sockets
      this.waffenObjekt = this.waffenModelle.erzeuge(art, this.variante ?? 0, this.held, !this.griffH);
      if (this.waffenObjekt) { (this.griffH ? this.gruppe : this.hand).add(this.waffenObjekt); if (this.griffH) { this.gruppe.updateMatrixWorld(true); this.griffH.anwenden(this.waffenObjekt, { frei: false, dt: 0 }); } }
    }
    if (this.waffenObjekt?.userData.kopf) this.waffenObjekt.userData.kopf.visible = this.kopfAn !== false;
    if (this.nurS) { this.nurS = false; this.nurSchatten(true); }
    if (!this.waffenObjekt) { this.fingerStellen(this.finger, null); this.fingerStellen(this.fingerL, null); }   // ohne Waffe: freie Hände (der Clip kennt die Finger nicht alle)
    this.schluessel = '';
  }
  muendungWelt(v) { return this.waffenObjekt?.userData.muendung ? this.waffenObjekt.userData.muendung.getWorldPosition(v) : null; }

  // Das Kit hat keine Schuss-/Nachladen-Clips: Nachladen = Stützhand lässt los (ueberArt), Schuss = kurzer Rückstoß des Oberkörpers (ruck)
  ueberlagern(art, dauer) { this.ueberArt = art; this.ueberT = this.ueberGes = dauer; }
  ueberAus() { this.ueberArt = null; this.ueberT = 0; }
  // 0.99.147 Gefechtskopf von Panzerfaust/RPG zeigen (geladen) oder ausblenden; gilt auch für die nächste Waffe dieser Art
  kopfSetzen(an) { this.kopfAn = an; const k = this.waffenObjekt?.userData.kopf; if (k) k.visible = an; }
  // 25.12. dazu die leere Hülse und der Gurt (client/huelsen.mjs, client/gurt.mjs); ego = eigener Schuss in der Ego-Ansicht: die Hülse dieser (unsichtbaren) Figur erscheint erst kurz vor dem Boden
  feuern(ego = false) {
    const w = this.waffenObjekt; w?.userData.gurt?.schuss(); if (w?.visible && this.waffe !== 'gp30') Huelsen.welt?.schuss(w, { ebene: this.gruppe.position.y, spaet: ego ? 0.35 : 0, kamera: Huelsen.kamera });
    if (this.waffenObjekt?.userData.kopf && (this.waffe === 'gp30' || this.waffenObjekt.userData.datei !== 'akgp')) this.kopfSetzen(false);   // AK mit GP-30: das Gewehr verschießt die Granate nicht
    this.ruck = 1; this.schussT = 0.5;   // kurz nach dem Schuss bleibt die Waffe im Anschlag (auch bei Mitspielern, deren Zielen-Flag aus ist)
    const k = this.waffe === 'pistole' && this.aktionen.P_Fire_add;   // Pistole: Arm-Anschlag aus dem Mixamo-Schuss-Clip als additive Schicht (Wirbelsäule/Aim-Offset bleiben unberührt)
    if (k) { k.blendMode = THREE.AdditiveAnimationBlendMode; k.setLoop(THREE.LoopOnce, 1); k.clampWhenFinished = false; k.reset().setEffectiveWeight(1).play(); }
  }

  setzePose(x, y, z, blick) {
    dreckSchritt(this, x, z);   // 20.12. Schlamm sammelt sich (client/dreck.mjs)
    if (this.neu || this.liegW === undefined) { this.liegW = this.liegt && !this.anschlag ? 1 : 0; if (this.anschlag) this.lw = { k: 0, l: 1 }; }   // beim ersten Sehen gleich in der Lage
    const w = this.anschlag ? 0 : this.liegW, zielBlick = blick; blick = this.liegeRichtung(blick); this.lageOrt = { x, y, z, blick, zielBlick };
    if (w > 0.001) { this.gruppe.rotation.set(LIEGT_KIPP * w, blick, 0, 'YXZ'); this.gruppe.position.set(x - Math.sin(blick) * LIEGT_RUECK * w, y + LIEGT_HOCH * w, z - Math.cos(blick) * LIEGT_RUECK * w); return; }
    this.gruppe.rotation.set(0, blick, 0, 'XYZ'); this.gruppe.position.set(x, y, z);
  }
  // 0.99.22 Gregor: „Liegende Bots zielen: bis 30° nur Gewehr und Oberkörper, darüber der ganze Körper.“ Liegend im Anschlag behält der Körper seine Richtung,
  // solange das Ziel höchstens LIEGT_DREH_FREI daneben liegt (lagepose.mjs dreht dann Brust und Arme); darüber dreht er sich mit LIEGT_DREH_TEMPO nach, bis er wieder aufs Ziel zeigt
  liegeRichtung(blick) {
    const jetzt = performance.now(), dt = Math.min(0.1, (jetzt - (this.liegeT ?? jetzt)) / 1000); this.liegeT = jetzt;
    if (!this.anschlag || (this.lw?.l ?? 0) < 0.5 || this.liegeBlick === undefined) { this.liegeBlick = blick; this.liegeDreh = false; return blick; }
    let d = blick - this.liegeBlick; d = Math.atan2(Math.sin(d), Math.cos(d));
    if (Math.abs(d) > LIEGT_DREH_FREI) this.liegeDreh = true;
    if (this.liegeDreh) { const sch = Math.sign(d) * Math.min(Math.abs(d), LIEGT_DREH_TEMPO * dt); this.liegeBlick += sch; d -= sch; if (Math.abs(d) < 0.05) this.liegeDreh = false; }
    if (Math.abs(d) > LIEGT_DREH_MAX) this.liegeBlick = blick - Math.sign(d) * LIEGT_DREH_MAX;   // schnelle Wendung: nie mehr als LIEGT_DREH_MAX verdreht
    return this.liegeBlick;
  }
  // 0.99.22 Gregor: „Namensschild liegender Bots über dem Kopf“ – liegend (steif gekippt, im Anschlag oder im Übergang) folgen Schild und Gedankenzeile dem Kopfknochen
  // (Bild davor, reicht), stehend die gewohnte Höhe; Figuren ohne Skelett (Platzhalter): Kippung herausrechnen (schilderLegen)
  schildAmKopf() {
    const liegend = this.liegt || (this.liegW ?? 0) > 0.01 || (this.lw?.l ?? 0) > 0.01 || (this.lw?.k ?? 0) > 0.01;
    if (this.kopfKnochen === undefined && this.mixer) this.kopfKnochen = knochenStd(this.gruppe, 'Head');
    const kopf = this.kopfKnochen;
    if (!kopf) return this.schilderLegen(this.anschlag ? 0 : this.liegW ?? 0);
    if (!liegend) { if (this.schildKopf) { this.schildKopf = false; if (this.schild) this.schild.position.set(0, FIGUR_HOEHE + 0.35, 0); if (this.gedanke) this.gedanke.position.set(0, FIGUR_HOEHE + 0.8, 0); } return; }
    this.schildKopf = true; this.schildW = undefined;
    kopf.getWorldPosition(_kp); this.gruppe.updateWorldMatrix(true, false);
    if (this.schild) this.schild.position.copy(this.gruppe.worldToLocal(_kq.set(_kp.x, _kp.y + 0.55, _kp.z)));
    if (this.gedanke) this.gedanke.position.copy(this.gruppe.worldToLocal(_kq.set(_kp.x, _kp.y + 1.0, _kp.z)));
  }
  // 0.99.22 Gregor: Namensschild liegender Bots über dem Kopf – die Gruppe ist gekippt, Schild und Gedankenzeile kippten mit (lagen vor dem Kopf am Boden).
  // Gewünschte Lage im Blickrahmen (vor = Richtung Kopf, hoch = senkrecht), dann die Kippung (Drehung um x) herausrechnen.
  schilderLegen(w) {
    if ((this.schildW ?? 0) === w) return; this.schildW = w;
    const a = LIEGT_KIPP * w, c = Math.cos(a), sn = Math.sin(a), vor = (LIEGT_RUECK + 0.35) * w;
    for (const [o, basis] of [[this.schild, FIGUR_HOEHE + 0.35], [this.gedanke, FIGUR_HOEHE + 0.8]]) {
      if (!o) continue;
      const hoch = basis * (1 - w) + (basis - FIGUR_HOEHE + 0.55 - LIEGT_HOCH) * w;
      o.position.set(0, hoch * c + vor * sn, -hoch * sn + vor * c);
    }
  }
  // 0.99.74 Schritttakt (client/geraeusche.mjs): Phase 0..1 des laufenden Geh-/Rennclips – zwei Tritte je Durchlauf; null ohne Laufclip
  trittPhase() {
    const a = this.aktiv; if (!a || this.einmal || !this.mixer || (this.anim !== 'gehen' && this.anim !== 'rennen' && this.anim !== 'sprinten')) return null;
    const d = a.getClip().duration; return d > 0 ? ((a.time % d) + d) % d / d : null;
  }
  aktualisieren(dt) {
    this.neu = false;
    if (this.liegW !== undefined) { const soll = this.liegt && !this.anschlag ? 1 : 0; this.liegW += Math.max(-dt / LIEGT_ZEIT, Math.min(dt / LIEGT_ZEIT, soll - this.liegW)); }
    // Haltungs-Korrektur (Aim/IK/Anschlag) des letzten Bildes zurücknehmen: der Mixer schreibt einen Knochen nur bei geändertem Clip-Wert. Hat ein Clip (Idle_Gun) für den Arm einen
    // (fast) festen Wert, bliebe die IK-Korrektur stehen und rechnete sich jedes Bild neu drauf – der Arm wanderte nach hinten (Pistole „auf dem Rücken“, 0.10.1).
    if (this.haltung && this.mixer) this.basisHerstellen();
    this.mixer?.update(dt);
    if (this.haltung && this.mixer) this.basisMerken();
    this.ruck *= Math.exp(-dt * 11); this.schussT -= dt;
    if (this.schwungT >= 0 && (this.schwungT += dt) >= SCHWUNG_DAUER) this.schwungT = -1;
    if (this.ueberT > 0 && (this.ueberT -= dt) <= 0) this.ueberArt = null;   // Nachladen vorbei: die Stützhand darf wieder an die Waffe
    if (!this.mixer) { const w = this.anim === 'stehen' ? 0 : performance.now() / (this.anim === 'rennen' ? 90 : 160); this.koerper.rotation.z = Math.sin(w) * 0.08; }   // Platzhalter wippt
  }
  // Waffenhaltung nach dem Mixer-Update: Oberkörper zum Zielpunkt drehen (nur beim Zielen/Schießen), Stützhand per IK an die Waffe (nicht beim Nachladen/Schlagen/Liegen).
  // ziel = Weltpunkt, auf den der Lauf zeigen soll (Fadenkreuz), oder null.
  haltungAnwenden(dt, ziel, aimAn) {
    if (!this.lageExtern && !this.mixamo && this.griffH && this.mixer) this.beineRichten(dt);
    this.haltungLegen(dt, ziel, aimAn);
    gesteAnwenden(this, dt);   // 0.99.101 Werfen, Umfallen, Knien, Klettern (client/geste.mjs)
    fernglasHalten(this); schulterHalten(this);
  }
  // 25.12. Figuren ohne eigene Seitwärts-Clips: die Beine laufen dorthin, wohin es geht, der Oberkörper bleibt nach vorn (client/soldatenbewegung.mjs); Soldaten macht gegnerklient.mjs
  beineRichten(dt) {
    const i = RICHTUNGEN8.indexOf(this.richtung), an = i > 0 && !this.liegt && !this.anschlag && (this.anim === 'gehen' || this.anim === 'rennen'), w = i * Math.PI / 4;
    const soll = an ? schrittZiel(richtungVier(this.richtung) === 'rueck' ? w - Math.PI : w).bein : 0, g = SCHRITT.tempo * dt, b = this.beinA ?? 0;
    this.beinA = b + Math.max(-g, Math.min(g, soll - b)); schrittRichtung(this, this.beinA);
  }
  geste(art, o) { return gesteStarten(this, art, o); }
  gesteAus(art) { gesteBeenden(this, art); }
  haltungLegen(dt, ziel, aimAn) {
    this.haltungKern(dt, ziel, aimAn || !!this.anschlag);
    // 0.96.0 Liegen im Anschlag (mit Übergang über das Knie, auch beim Aufstehen)
    if (this.lageExtern) return;   // Soldaten: Lage aus gegnerklient.mjs
    this.lageTempo ??= SPIELER_LAGE_TEMPO;   // 20.12. Spieler und Spieler-Bots legen sich schnell hin und stehen schnell auf (gemeinsam/lagezeiten.mjs)
    const lw = this.lw ??= { k: 0, l: 0 }, o = this.lageOrt;
    const soll = this.mixer && o ? lageWechsel(this, lw, this.anschlag ? 2 : this.kniet && this.anim === 'stehen' ? 1 : 0, dt, !this.liegt || this.anschlag) : 0;   // 0.97 Hinlegen/Aufstehen als Bewegungsaufnahme (client/lagewechsel.mjs)
    let wl = 0;
    if (this.mixer && o && (soll > 0 || lw.l > 0.002 || lw.k > 0.002)) {
      const { k, l } = lageGewichte(lw, soll, dt, false); wl = l;
      weicheLage(this, k, l, o.y, o.blick, o.zielBlick ?? o.blick);
    }
    if (this.mixer && o) lageWechselAnwenden(this, o.x, o.y, o.z, o.blick, wl);
    this.waffeHalten();
    this.schildAmKopf();   // 0.99.22 erst jetzt steht der Kopf in der Liegepose
  }
  haltungKern(dt, ziel, aimAn) {
    if (!this.haltung || !this.mixer || (this.liegt && !this.anschlag)) return;   // liegend ohne Waffe: keine Zielhaltung (sie würde den Rumpf verbiegen)
    if (this.griffH) return this.griffAnwenden(dt, ziel, aimAn);
    if (this.waffenObjekt) this.fingerStellen(this.finger, this.waffenObjekt.userData.lage?.griff ?? null);   // Fingergriff der Waffe (waffenlage.json, je Finger 0–1)
    const stuetzt = !!this.waffenObjekt?.userData.vorder && SCHUSS.has(this.waffe) && this.ueberArt !== 'nachladen';
    this.fingerStellen(this.fingerL, stuetzt ? this.waffenObjekt.userData.lage?.griffL ?? STUETZ_GRIFF : null);   // Stützhand greift die Waffe (griffL je Held und Waffe)
    const frei = (this.anim === 'stehen' || this.anim === 'gehen' || this.anim === 'rennen') && this.ueberArt !== 'nachladen';
    this.gruppe.updateMatrixWorld(true);   // Weltmatrizen aus der aktuellen Pose (Gruppe wurde gerade verschoben)
    this.haltung.anwenden(this.waffenObjekt, ziel, aimAn && frei && SCHUSS.has(this.waffe), frei && !!this.waffenObjekt && SCHUSS.has(this.waffe), dt, this.ruck);
  }
  // 0.99.75 Gregor (Bild vor dem Kaufland): Das Gewehr eines Bots schwebte frei neben ihm, die Hände leer. Absicherung: Liegt die Waffe nach allen Haltungsschritten
  // weiter als WAFFE_WEG m von der Lage „in der rechten Hand“ (griffik.waffeAusHand), kommt sie dorthin zurück.
  waffeHalten() {
    const w = this.waffenObjekt, gh = this.griffH; if (!w || !gh || w.parent !== this.gruppe || !w.visible || this.fernglasAn || this.schulterAn) return false;
    const s = w.userData.skala ?? 1; waffeAusHand(gh.R.rahmen, w, _wh.p, _wh.q, s);
    if (_wh.ist.setFromMatrixPosition(w.matrixWorld).distanceTo(_wh.p) <= WAFFE_WEG) return false;
    gh.setzen(w, _wh.p, _wh.q, s); this.waffeZurueck = (this.waffeZurueck ?? 0) + 1; return true;   // Zähler für Prüfungen
  }
  // E5, Griffpunkte: Waffe an Schulter/Brust, rechte Hand an `griff`, linke an `vorder`; beim Nachladen geht die linke Hand zum Magazin (Anteil aus der Restzeit)
  griffAnwenden(dt, ziel, aimAn) {
    const w = this.waffenObjekt, u = w?.userData, schuss = !!w && SCHUSS.has(this.waffe), laedt = this.ueberArt === 'nachladen';
    const frei = schuss && (this.anim === 'stehen' || this.anim === 'gehen' || this.anim === 'rennen' || this.anim === 'sprinten');
    this.fingerStellen(this.finger, w ? u.finger : null);
    this.fingerStellen(this.fingerL, frei && u.vorder ? u.fingerL ?? STUETZ_GRIFF : null);
    this.gruppe.updateMatrixWorld(true);
    if (w && this.fernglasAn && u.klasse !== 'lang' && w.visible) { w.visible = false; this.glasVersteckt = w; } else if (this.glasVersteckt && (!this.fernglasAn || this.glasVersteckt !== w)) { this.glasVersteckt.visible = true; this.glasVersteckt = null; }   // Fernglas: Pistole/Messer weggesteckt
    this.griffH.anwenden(w, { fernglas: this.fernglasAn || (this.schulterAn && u?.klasse === 'lang'), ziel, zielt: aimAn || this.schussT > 0, anim: this.anim, frei, laden: laedt ? 1 - this.ueberT / (this.ueberGes || 1) : null, ruck: this.ruck, dt });
    if (this.schwungT < 0) return;
    if (!w || this.waffe !== 'schlaeger' || !SCHWUNG_BEI.has(this.anim)) { this.schwungT = -1; return; }   // getroffen, gefallen, Waffe gewechselt
    this.fingerStellen(this.fingerL, u.finger); this.griffH.schwingen(w, this.schwungT / SCHWUNG_DAUER);
  }
  // Ego-Ansicht: die eigene Figur wird nicht gezeichnet, wirft aber weiter ihren Schatten (Materialien ohne Farb- und Tiefenschreiben; die Schattenkarte nimmt ihr eigenes Tiefenmaterial)
  nurSchatten(an) {
    if (an === this.nurS) return; this.nurS = an;
    this.gruppe.traverse(o => {
      if (!o.isMesh) return;
      if (an) { if (!o.userData.matSichtbar) { o.userData.matSichtbar = o.material; o.material = Array.isArray(o.material) ? o.material.map(unsichtbar) : unsichtbar(o.material); } }
      else if (o.userData.matSichtbar) { o.material = o.userData.matSichtbar; delete o.userData.matSichtbar; }
    });
  }
  // Basis-Pose merken/herstellen (Werkstatt-Pause): Der AnimationMixer schreibt einen Knochen nur, wenn sich sein Wert seit dem letzten Schreiben GEÄNDERT hat. Steht die Animation (Pause, dt = 0),
  // bleibt also die Haltungs-Korrektur (Aim/IK/Anschlag) vom Vorbild stehen und wird jedes Bild noch einmal draufgerechnet – die Figur zappelt. Darum: nach dem Mixer die Pose merken,
  // bei stehender Animation vor der Haltung wiederherstellen. Im Spiel nicht nötig (die Clips laufen).
  basisMerken() {
    this.basisListe ??= (() => { const l = []; this.koerper.traverse(b => { if (b.isBone) l.push(b); }); return l; })();
    // Nur Lage und Drehung: die Größe setzt egoKopf (Kopf/Hals im Ego auf 0,001). Mit gemerkter Größe blieb der Kopf nach einem Ego-Besuch für immer weg (0.10.2).
    if (!this.basis) this.basis = this.basisListe.map(b => [b.position.clone(), b.quaternion.clone()]);
    else this.basisListe.forEach((b, i) => { this.basis[i][0].copy(b.position); this.basis[i][1].copy(b.quaternion); });
  }
  basisHerstellen() { if (this.basis) this.basisListe.forEach((b, i) => { b.position.copy(this.basis[i][0]); b.quaternion.copy(this.basis[i][1]); }); }
  sichtbar(an) { this.gruppe.visible = an; }
  // 0.99.56 Figur endgültig entfernen: aus der Szene nehmen und die eigenen GPU-Teile freigeben (je Hautnetz-Skelett eine Knochentextur, Namens- und Gedankenschild).
  // Vorher blieb je verschwundenem Soldaten die Knochentextur auf der Grafikkarte liegen (Messung: rund 30 je Minute im Gefecht). Geometrien und Materialien gehören dem Modell-Zwischenspeicher.
  entsorgen() {
    Figur.alle.delete(this); this.gruppe.removeFromParent();
    const sk = new Set(); this.gruppe.traverse(o => { if (o.isSkinnedMesh && o.skeleton) sk.add(o.skeleton); });
    for (const s of sk) s.dispose();
    for (const m of this.aufnaeher ?? []) m.geometry.dispose();   // 10.12. Aufnäher (client/patches.mjs): eigene Geometrie je Figur
    for (const s of [this.schild, this.gedanke]) if (s) { s.material.map?.dispose(); s.material.dispose(); }
    this.schild = this.gedanke = null; this.mixer?.stopAllAction(); dreckEntsorgen(this);
  }
}
const schattenMat = new WeakMap();
function unsichtbar(m) { let u = schattenMat.get(m); if (!u) { u = m.clone(); u.colorWrite = false; u.depthWrite = false; schattenMat.set(m, u); } return u; }
export const STEH_TAKT = 0.35;   // Abspieltempo der Steh-Clips (0.99.97: 0,5; 0.99.100: nochmal 30 % langsamer)
const SCHWUNG_BEI = new Set(['schlagen', 'stehen', 'gehen', 'rennen', 'sprinten']);
const SCHUSS = new Set(['pistole', 'gewehr', 'schrot', 'armbrust', 'ak', 'pkm', 'mg3', 'mg5', 'scharf', 'g28', 'rpg7', 'panzerfaust', 'gl40', 'akgp', 'gp30']);   // nur Schusswaffen werden mit zwei Händen gehalten

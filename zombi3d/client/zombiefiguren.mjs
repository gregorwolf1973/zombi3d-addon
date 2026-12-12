// Zombie-Darstellung: SkeletonUtils.clone je Zombie mit gemeinsamen Clips (Sketchfab-GLB je Typ aus modelle/figuren/, CC BY 4.0; Clips Quaternius UAL, CC0), Pool, höchstens MAX_ZOMBIES_GEZEICHNET
// gleichzeitig (die nächsten), Animations-LOD (nah jedes Bild, fern seltener, sehr fern gar nicht), Frustum Culling.
// Fehlt eine GLB, erscheint eine einfache grüne Kapsel (Spiel bleibt nutzbar).
import * as THREE from 'three';
import * as SkeletonUtils from './lib/jsm/utils/SkeletonUtils.js';
import { figurLaden } from './figur.mjs';
import { zombieClip, zombieSonderClip, sonderRate, ZOMBIE_ZEITEN } from './animwahl.mjs';
import { flachClip } from './zombieflach.mjs';   // tote Kriecher liegen flach (auch ohne eigene Bewegungen)
import { menschModell, menschLaden, menschMaterial, netzeVorbereiten, zombieDaten, zombieTextur, zombieAussehen, menschFarbeSetzen, ZOMBIE_VARIANTEN } from './menschenmodelle.mjs';   // verwandelte Menschen bleiben sie selbst
import { gestaltAus, MENSCH_ARTEN } from '../gemeinsam/menschen.mjs';
import { GLTFLoader } from './lib/jsm/loaders/GLTFLoader.js';
import { MeshoptDecoder } from './lib/jsm/libs/meshopt_decoder.module.js';
import { infoLaden } from './info.mjs';
import { haltungSoll, ROLLEN_FARBE, rollenGroesse, AUFSTEH_CLIP_S } from './zombiehaltung.mjs';   // P6: geduckt, Sprung, Kriechen, Rollen
import { animRate, VOLL_N } from './qualitaetsregler.mjs';   // E8: Animations-Detailstufe (nächste voll, ferne seltener, außerhalb des Sichtkegels gar nicht)
import { zombieModellNamen, zombieGroesse, zombieZufall, ZOMBIE_NENNHOEHE, zivilFigur, zombieTempoFaktor, ZOMBIE_TEMPO_WANDERN, ZOMBIE_TEMPO_JAGEN, FIGUR_HOEHE, MAX_ZOMBIES_GEZEICHNET, MERKMAL_KRIECHT, MERKMAL_GEDUCKT, MERKMAL_TROMMELT, ROLLE, ZA } from '../gemeinsam/regeln.mjs';
import { BOSSE, BOSS_TAKT } from '../gemeinsam/boss.mjs';
import { brockenClips } from './bossbewegung.mjs';
import { SPAREN, TEXTUR_MAX_MASSE, modellSparen } from './sparen.mjs';
import { drehen, ruhigeAnim } from '../gemeinsam/glaetten.mjs';

// Trommeln an eine Fahrzeugscheibe (0.31.0): aus dem Angriff nur der aufrechte Teil (Ausholen, Anteile des Clips), hin und her; takt = s je Schlag
const TROMMEL = { von: 0.14, bis: 0.31, takt: 0.55 };
const EINMAL = new Set([4, 5, 6, 7]);   // Netz-Index (ZOMBIE_ANIM): sterben, treffer, liegen, aufstehen laufen einmal (Clips je Typ: animwahl.mjs zombieClip)
const ZOMBIE_HOEHE = 1.8;         // m: nur für Figuren ohne `fest`-Kennzeichnung (die Sketchfab-Zombies sind schon in Spielgröße)
const SCHATTEN_N = 14;                      // nur die nächsten werfen Schatten
const SICHT_KUGEL = 2.4;                    // m: Kugel um die Brust für die Sichtkegel-Prüfung (liegende Leichen, Größe bis 1,9 m)
const FRUSTUM = new THREE.Frustum(), PSM = new THREE.Matrix4(), KUGEL = new THREE.Sphere(new THREE.Vector3(), SICHT_KUGEL);
const LOD_AB = 25, LOD_ZURUECK = 22;        // m: weiter weg die vereinfachte Fassung (~30 % der Dreiecke, <typ>_lod.glb), mit Rückkehr-Schwelle gegen Flackern
const WEISS = new THREE.Color(1, 1, 1);
let platzhalterGeo = null, platzhalterMat = null;

// suche = Suchteil der Adresse: Standard Comic-Zombies, mit ?zombies=real die realistischen (regeln.mjs zombieModellNamen). Ergebnis: ein Eintrag je Netz-Index (gleiche Modelle teilen sich dieselben Daten).
// zuerst = Netz-Indizes der Arten, die der Server gerade erzeugt (/info zombieArten; fehlt die Angabe: alle). Nur deren Modelle werden vorab geladen; die übrigen holt
// `daten.nachladen(typ)` beim ersten Auftreten (die Verwaltung kann die Arten im laufenden Spiel ändern) – bis dahin steht dort die Platzhalterkapsel.
export async function zombieFigurenLaden(suche = '', zuerst = null) {
  const namen = zombieModellNamen(suche), einmal = new Map();
  const holen = n => { if (!einmal.has(n)) einmal.set(n, ladeEinen(n)); return einmal.get(n); };
  const vorab = Array.isArray(zuerst) ? zuerst.filter(i => namen[i]) : namen.map((_, i) => i);   // leere Liste = nichts vorab (Gefecht: Zivilisten und Gegner kommen bei Bedarf)
  const daten = namen.map(() => undefined);   // undefined = noch nicht geladen, null = Modell fehlt (Platzhalter)
  await Promise.all(vorab.map(async i => { daten[i] = await holen(namen[i]); }));
  daten.nachladen = async typ => { if (daten[typ] !== undefined || !namen[typ]) return false; daten[typ] = null; daten[typ] = await holen(namen[typ]); return !!daten[typ]; };
  return daten;
}
async function ladeEinen(n) {
  if (n.startsWith('zr_')) {   // realistischer Zombie (0.37.0): die Rocketbox-Figur samt Zombie-Bewegungen; die Textur wählt jeder Zombie selbst (aussehenWaehlen)
    const m = await menschLaden(MENSCH_ARTEN.findIndex(a => 'zr_' + a.name === n)); if (!m) return null;
    const d = zombieDaten(m); if (!d.bereit) { d.laden ??= zombieBewegungen(d.name, d).then(() => { d.bereit = true; }); await d.laden; } return d;
  }
  const d = await figurLaden(n, ZOMBIE_HOEHE);
  if (d && SPAREN) await modellSparen(d.szene, TEXTUR_MAX_MASSE);
  if (d && !d.lod && !BOSSE[n]) { const l = await figurLaden(n + '_lod', ZOMBIE_HOEHE); if (l) { d.lod = l; l.szene.traverse(o => { if (o.isSkinnedMesh) { o.geometry.computeBoundingSphere(); if (!o.geometry.userData.aufgeblasen) { o.geometry.boundingSphere.radius *= 1.8; o.geometry.userData.aufgeblasen = true; } } }); } }
  if (d) d.szene.traverse(o => { if (o.isSkinnedMesh) {   // Culling an: Kugel der Bindepose etwas aufblasen (Sterbe-Clip liegt seitlich)
    o.frustumCulled = true; o.geometry.computeBoundingSphere(); if (!o.geometry.userData.aufgeblasen) { o.geometry.boundingSphere.radius *= 1.8; o.geometry.userData.aufgeblasen = true; }
  } });
  if (d && !d.bereit) { d.bereit = true; await zombieBewegungen(n, d); }
  return d;
}
// Eigene Bewegungen: der flache Tod der Kriecher wird immer gerechnet; die Mixamo-Clips liegen nur im Asset-Ordner des Servers (assets/zombieanim/<art>.glb,
// tools/echt/zombie_anim.mjs). Fehlt die Datei (oder schlägt das Laden fehl), bleibt es bei der gewohnten Darstellung.
async function zombieBewegungen(n, d) {
  if (BOSSE[n]) { try { if (n === 'boss_brocken') Object.assign(d.clips, brockenClips(d.szene)); } catch (e) { console.warn('Boss-Bewegungen nicht berechnet:', e.message); } return; }
  try { const flach = flachClip(d.szene); if (flach) d.clips.Tot_Flach = flach; } catch (e) { console.warn('Flache Haltung für ' + n + ' nicht berechnet:', e.message); }
  try {
    if (!(await infoLaden()).zombieanim?.includes(n)) return;
    const lader = new GLTFLoader(); lader.setMeshoptDecoder(MeshoptDecoder);
    const t0 = performance.now(), g = await lader.loadAsync(`assets/zombieanim/${n}.glb`); globalThis.__geladen?.push('anim:' + n + ':' + Math.round(performance.now() - t0));
    for (const a of g.animations) d.clips[a.name] = a;
    for (const [k, v] of Object.entries(g.scene.userData?.zombi3d?.clipTempo ?? {})) d.tempo[k] = v * d.skala;
  } catch (e) { console.warn('Zombie-Bewegungen für ' + n + ' nicht geladen (gewohnte Darstellung):', e.message); }
}

export const KAMERA_NAH_AUS = 0.3, KAMERA_NAH_VOLL = 0.6;   // m: Kamera–Körperachse eines Zombies: darunter (die Kamera steckt in ihm) unsichtbar, darüber voll sichtbar, dazwischen durchsichtig
const ACHSE_UNTEN = 0.4, ACHSE_OBEN = 1.6, ACHSE_TOT = 0.4;   // m über dem Boden: von hier bis hier reicht die Körperachse (Leichen liegen flach)
class ZombieFigur {
  constructor(daten, nr, farbe = 0) {
    this.nr = nr; this.zeigen = true; this.alpha = 1; this.totT = 0; this.ruheAb = Infinity; this.gruppe = new THREE.Group(); this.mixer = null; this.aktionen = {}; this.aktiv = null; this.anim = -1; this.meshes = []; this.akku = 0; this.tot = false;
    this.merkmal = 0; this.animT = 0; this.grundX = 0; this.echt = false; this.schluessel = ''; this.zeiten = ZOMBIE_ZEITEN; this.pose = { neigung: 0, hoch: 0, vor: 0, stauch: 1 };
    if (daten) {
      this.daten = daten; this.koerper = SkeletonUtils.clone(daten.szene); this.koerper.scale.multiplyScalar(daten.skala); this.gruppe.add(this.koerper);
      this.materialien = [];   // eigene Materialkopien je Zombie (Texturen bleiben geteilt): Farbvarianten (gestalt)
      if (daten.zivil) {   // verwandelter Mensch: seine Figur und Farbe, fahl und blutig; die vereinfachte Fassung steckt im selben Modell
        const material = menschMaterial(daten.zivil, farbe), n = netzeVorbereiten(this.koerper, material); material.userData.u.uZombie.value = 1;
        this.materialien.push(material); this.meshes.push(n.nah, n.fern); this.lod = [{ voll: n.nah, lod: n.fern }]; this.istLod = false;
      } else {
        this.koerper.traverse(o => { if (o.isMesh) { this.meshes.push(o); o.material = Array.isArray(o.material) ? o.material.map(m => m.clone()) : o.material.clone(); this.materialien.push(...[].concat(o.material)); } });
        this.bindeLod(daten);
      }
      this.mixer = new THREE.AnimationMixer(this.koerper);
      for (const [n, clip] of Object.entries(daten.clips)) this.aktionen[n] = this.mixer.clipAction(clip);
      this.clips = Array.from({ length: 11 }, (_, i) => i).map(i => zombieClip(i, n => !!this.aktionen[n]));   // Clipname je Netz-Animationsindex für dieses Skelett
    } else {
      platzhalterGeo ??= new THREE.CapsuleGeometry(0.3, 1.1, 4, 8).translate(0, 0.9, 0); platzhalterMat ??= new THREE.MeshLambertMaterial({ color: 0x4f7a3c });
      this.koerper = new THREE.Mesh(platzhalterGeo, platzhalterMat); this.gruppe.add(this.koerper); this.meshes.push(this.koerper);
    }
    this.basis = { p: this.koerper.position.clone(), s: this.koerper.scale.clone() };
  }
  // je Bild: Haltung (weich übergehend) und Treffer-Zucken auf den Körper anwenden; lehne/dreh = Zucken
  haltung(dt, lehne = 0, dreh = 0) {
    this.animT += dt;
    const soll = haltungSoll(this.anim, this.merkmal, this.typ, this.animT, this.echt), p = this.pose, k = this.anim === 9 && !this.echt ? 1 : 1 - Math.exp(-dt * 14);
    for (const n in soll) p[n] += (soll[n] - p[n]) * k;
    const K = this.koerper, b = this.basis;
    K.rotation.x = this.grundX + p.neigung + lehne; K.rotation.z = dreh;
    K.position.set(b.p.x, b.p.y + p.hoch, b.p.z + p.vor); K.scale.set(b.s.x, b.s.y * p.stauch, b.s.z);
  }
  // LOD: Geometrie der vereinfachten Fassung mit dem Skelett und dem Material der vollen Figur (gleiche Knochen, gleiche Clips → keine zweite Animation)
  bindeLod(daten) {
    this.lod = null; this.istLod = false; if (!daten.lod) return;
    const voll = [], lodM = []; this.koerper.traverse(o => { if (o.isSkinnedMesh) voll.push(o); }); daten.lod.szene.traverse(o => { if (o.isSkinnedMesh) lodM.push(o); });
    if (!voll.length || voll.length !== lodM.length) return;
    this.lod = voll.map((v, i) => {
      const l = lodM[i], m = new THREE.SkinnedMesh(l.geometry, v.material);
      m.position.copy(l.position); m.quaternion.copy(l.quaternion); m.scale.copy(l.scale); m.frustumCulled = true; m.visible = false;
      v.parent.add(m); m.updateMatrixWorld(true); m.bind(v.skeleton, l.bindMatrix); this.meshes.push(m); return { voll: v, lod: m };
    });
  }
  // Größe 1,6–1,9 m und leichte Farbvariante (Farbton, Sättigung, Helligkeit) je Zombie-ID, deterministisch (nur Darstellung; die Trefferzonen skalieren auf dem Server mit)
  gestalt(id, merkmal = 0) {
    this.merkmal = merkmal; this.rolle = merkmal & 7;
    if (BOSSE[this.daten?.name]) { this.boss = this.daten.name; this.gruppe.scale.setScalar(1); return; }   // 0.65.0: Bosse haben feste Maße und Farben
    const zivil = this.daten?.zivil;
    this.gruppe.scale.setScalar(zombieGroesse(id) / (zivil ? zivil.hoehe : ZOMBIE_NENNHOEHE) * rollenGroesse(merkmal));
    if (!this.materialien || zivil) return;   // verwandelte Menschen behalten ihre Farben
    const hell = 0.8 + 0.28 * zombieZufall(id, 4), stich = 0.4 * zombieZufall(id, 3);   // Helligkeit 0,8–1,08; Farbstich bis 40 % zum Farbton
    const f = ROLLEN_FARBE[this.rolle];   // P6: leichter Farbstich je Rolle
    for (const m of this.materialien) { m.color.setHSL(zombieZufall(id, 2), 1, 0.5); m.color.lerp(WEISS, 1 - (f ? stich * 0.3 : stich)).multiplyScalar(hell); if (f) { m.color.r *= f[0]; m.color.g *= f[1]; m.color.b *= f[2]; } }
  }
  // Dicht an der Kamera durchsichtig bis unsichtbar (a 1 = voll): die Kamera steckt sonst im Zombie; Stufen zu 0,1, damit sich nicht jedes Bild etwas ändert
  alphaSetzen(a) {
    a = a >= 1 ? 1 : a < 0.05 ? 0 : Math.round(a * 10) / 10;
    if (a === this.alpha) return; this.alpha = a; this.gruppe.visible = a > 0 && this.zeigen;
    for (const m of this.materialien ?? []) { const t = a < 1; if (m.transparent !== t) { m.transparent = t; m.needsUpdate = true; } m.opacity = a; m.depthWrite = !t || a > 0.6; }
  }
  // E8: außerhalb des Sichtkegels (und ohne Schatten) weder zeichnen noch Knochen rechnen – three.js überspringt dann den ganzen Teilbaum beim Matrizen-Durchlauf
  zeigenSetzen(an) { if (an === this.zeigen) return; this.zeigen = an; this.gruppe.matrixWorldAutoUpdate = an; this.gruppe.visible = an && this.alpha > 0; }
  lodSetzen(an) { if (!this.lod || an === this.istLod) return; this.istLod = an; for (const p of this.lod) { p.voll.visible = !an; p.lod.visible = an; } }
  // Teilstück des Angriffs-Clips (je Art einmal geschnitten); null = Art ohne diesen Clip
  trommelAktion() {
    const c = this.daten?.clips.Idle_Attack; if (!c || !this.mixer) return null;
    this.daten.clips.Trommeln ??= THREE.AnimationUtils.subclip(c, 'Trommeln', Math.round(c.duration * TROMMEL.von * 30), Math.round(c.duration * TROMMEL.bis * 30), 30);
    this.aktionen.Trommeln ??= this.mixer.clipAction(this.daten.clips.Trommeln); return 'Trommeln';
  }
  // Netz-Animationsindex setzen; spaet = schon beim ersten Sehen tot → gleich liegend
  setzeAnim(i, spaet = false) {
    const verletzt = !!(this.merkmal & MERKMAL_KRIECHT), geduckt = !!(this.merkmal & MERKMAL_GEDUCKT) && i <= ZA.rennen;
    const trommelt = !!(this.merkmal & MERKMAL_TROMMELT) && i === ZA.angreifen && !verletzt;   // an einer Fahrzeugscheibe: aufrechter Schlag
    const schluessel = i + (verletzt ? 'k' : '') + (geduckt ? 'g' : '') + (trommelt ? 't' : '');   // auch eine neue Haltung (kriecht, geduckt) wählt neu
    if (schluessel === this.schluessel) return;
    const war = this.anim, warT = this.animT, kriecher = zombieTempoFaktor(this.typ) < 1, tot = i === ZA.sterben || i === ZA.liegen;
    if (this.tot) this.akku = 0;   // eine Leiche oder ein Lauerer ruht: die Liegezeit nicht beim Aufstehen auf einmal nachholen
    this.schluessel = schluessel; this.anim = i; this.tot = tot; this.totT = 0; this.ruheAb = Infinity; if (i !== war) this.animT = 0;   // tot: Leiche oder am Boden (Animation darf ruhen)
    if (i === ZA.sterben && war === ZA.liegen && this.aktiv && !kriecher && !verletzt) { this.ruheAb = this.aktiv.getClip().duration + 0.5; return; }   // am Boden gestorben: er liegt schon
    const wahl = zombieSonderClip(i, { kriecher, verletzt, geduckt, lauerer: (this.merkmal & 7) === ROLLE.lauerer }, n => !!this.aktionen[n], this.zeiten);
    this.echt = !!wahl;
    const name = wahl?.clip ?? (trommelt ? this.trommelAktion() : null) ?? this.clips?.[i], a = name && this.aktionen[name];   // Platzhalter (Modell fehlt oder wird noch nachgeladen) hat keine Clips
    // ohne eigenen Clip (z_ribcage: kein Angriffs-Clip): Angriff = Idle mit Vorlehnen, Treffer = nach hinten gelehnt (bei Schüssen übernimmt zucken())
    this.grundX = wahl ? 0 : i === 5 && !this.zuck && !a ? -0.3 : i === 3 && !(name && /Attack|Punch/.test(name)) ? 0.3 : 0; this.koerper.rotation.x = this.grundX;
    if (!a) { if (i >= 6 && i <= 7) this.grundX = i === 6 ? -1.45 : -0.7; return; }   // ohne Clip (Platzhalter): einfach kippen
    const c = a.getClip(), t = this.daten.tempo, tf = zombieTempoFaktor(this.typ);   // Kriecherin: Clip passend zu ihrem langsameren Tempo
    let einmal, rate, ab = 0, fade = war === ZA.sterben || war === ZA.liegen ? 0.05 : 0.2;
    if (wahl) {
      const tempo = (wahl.tempo === 'gehen' ? ZOMBIE_TEMPO_WANDERN : ZOMBIE_TEMPO_JAGEN) * tf * (verletzt && !kriecher ? this.zeiten.kriechTempo : 1);
      einmal = wahl.einmal; rate = sonderRate(wahl, c.duration, tempo, t[name]); fade = wahl.fade;
    } else {
      einmal = EINMAL.has(i);
      rate = i === 1 ? clampTempo(ZOMBIE_TEMPO_WANDERN * tf / (t[name] || 0.8)) : i === 2 ? clampTempo(ZOMBIE_TEMPO_JAGEN * tf / (t[name] || 3)) : i === 3 ? c.duration / 0.9 : i === 5 ? c.duration / 0.45 : i === 8 ? 0.5 : i === 9 ? 1.7 : 1;
      if (this.boss) rate = i === 1 || i === 2 ? (this.boss === 'boss_brocken' ? 1.15 : i === 1 ? 0.9 : 2.1) : i === 3 ? c.duration / BOSS_TAKT : 1;   // 0.65.0
      if (i === ZA.liegen) rate = 1.4;   // umgeworfen: fällt etwas schneller als beim Sterben
      if (i === ZA.aufstehen) { rate = -c.duration / AUFSTEH_CLIP_S; ab = c.duration; }   // aufstehen = Sterbe-Clip rückwärts
      if (i === ZA.sterben && war === ZA.aufstehen && warT < this.zeiten.aufstehS * 0.5) ab = c.duration * 0.6;   // noch halb am Boden: nicht erst wieder hochschnellen
    }
    const schlag = name === 'Trommeln'; if (schlag) { rate = 2 * c.duration / TROMMEL.takt; ab = Math.random() * c.duration; }   // nicht alle im Gleichschritt
    if (this.aktiv) this.aktiv.paused = false;
    // dieselbe Schleife läuft weiter (z. B. Kriechen: gehen ↔ angreifen): nur das Tempo ändern
    if (wahl && !einmal && this.aktiv === a && a.loop === THREE.LoopRepeat) { a.timeScale = rate; if (tot) this.ruheAb = spaet ? 0.3 : wahl.fade + 0.5; return; }   // auch das Stehenbleiben (Sturz in die Kriechhaltung)
    const alt = this.aktiv;
    if (name === 'Tot_Flach') {
      if (this.pose.neigung > 0.5) { fade = 0; this.pose.neigung = this.pose.hoch = this.pose.vor = 0; this.pose.stauch = 1; }   // lag schon (gekippt): ohne Zwischenbild flach, sonst richtet er sich kurz auf
      else if (war === ZA.liegen) fade = 0.12;   // mitten im Sturz: kurz, damit die halbe Drehung nicht im Boden steht
    }
    a.reset().setEffectiveWeight(1).setLoop(einmal ? THREE.LoopOnce : schlag ? THREE.LoopPingPong : THREE.LoopRepeat, einmal ? 1 : Infinity); a.clampWhenFinished = einmal; a.play();
    a.timeScale = rate; a.time = ab;   // „halt“: Tempo 0 hält das erste Bild
    if (tot && spaet) { if (!wahl?.halt) a.time = c.duration; this.mixer.update(0); }
    if (tot) this.ruheAb = spaet ? 0.3 : (rate ? c.duration / Math.abs(rate) : 0) + (wahl?.fade ?? 0) + 0.5;   // Leiche: liegt der Clip am Ende (und ist überblendet), ruht die Animation ganz
    if (alt && alt !== a) { if (fade > 0) alt.crossFadeTo(a, fade, false); else alt.stop(); }
    this.aktiv = a;
  }
}
const clampTempo = v => Math.min(2.2, Math.max(0.6, v));

export class ZombieDarstellung {
  // daten: Array je Typ (aus zombieFigurenLaden, Einträge null = Platzhalter); max = höchstens so viele zeichnen
  constructor(scene, daten, max = MAX_ZOMBIES_GEZEICHNET) {
    this.zeiten = { ...ZOMBIE_ZEITEN };   // Server-Zeiten für die eigenen Bewegungen ('kiZeiten')
    this.scene = scene; this.daten = daten; this.max = max; this.pool = daten.map(() => []); this.zivilPool = []; this.aktiv = new Map(); this.bild = 0; this.zaehler = 0;
    this.detail = { faktor: 1, vollN: VOLL_N, schattenN: SCHATTEN_N };   // E8: von der Grafikstufe gesetzt (client/qualitaetsregler.mjs)
    this.statistik = { gezeichnet: 0, animiert: 0, lod: 0, imBild: 0 };
  }
  // liste: [{ id, typ, x, z, blick, anim }] (interpoliert); kam: Kamera (Position); hoehe(x, z) → y
  aktualisieren(dt, liste, kam, hoehe) {
    this.bild++;
    const cx = kam.position.x, cz = kam.position.z, det = this.detail;
    kam.updateMatrixWorld(); FRUSTUM.setFromProjectionMatrix(PSM.multiplyMatrices(kam.projectionMatrix, kam.matrixWorldInverse));   // Sichtkegel dieses Bildes (die Kamera ist schon gesetzt)
    for (const z of liste) z.d2 = (z.x - cx) ** 2 + (z.z - cz) ** 2;
    const nah = liste.length > this.max ? [...liste].sort((a, b) => a.d2 - b.d2).slice(0, this.max) : liste.slice().sort((a, b) => a.d2 - b.d2);
    const behalten = new Set(nah.map(z => z.id)); this.letzte = new Map(nah.map(z => [z.id, z]));
    for (const [id, f] of this.aktiv) if (!behalten.has(id)) this.freigeben(id, f);
    let animiert = 0, lod = 0, imBildN = 0;
    const zoom = Math.min(1, Math.tan((kam.fov ?? 60) * Math.PI / 360) / Math.tan(Math.PI / 6));   // Zielen vergrößert: für die Detailstufen zählt, wie groß ein Zombie erscheint
    nah.forEach((z, rang) => {
      let f = this.aktiv.get(z.id);
      const merkmal = z.merkmal ?? 0;
      if (!f) { f = this.holen(z.typ, z.aus, z.id); this.aktiv.set(z.id, f); f.gestalt(z.id, merkmal); f.dreh = null; f.zeigt = z.anim; f.setzeAnim(z.anim, true); }
      else if ((merkmal & 7) !== f.rolle) f.gestalt(z.id, merkmal);
      f.merkmal = merkmal; f.setzeAnim(ruhigeAnim(f, z.anim, dt));
      let lehne = 0, dreh = 0;
      if (f.zuck) {   // Treffer-Zucken: Oberkörper federt weg vom Schützen (Kopftreffer stärker) und zurück
        const q = f.zuck; q.t += dt; const e = Math.sin(Math.PI * Math.min(1, q.t / 0.32)) * Math.exp(-q.t * 2.5);
        lehne = q.lehne * e; dreh = q.dreh * e;
        if (q.t > 0.35) { f.zuck = null; lehne = dreh = 0; }
      }
      f.haltung(dt, lehne, dreh);
      const gy = hoehe(z.x, z.z, z.ebene); f.gruppe.position.set(z.x, gy, z.z); f.gruppe.rotation.y = f.dreh = drehen(f.dreh, z.blick, dt);
      const achse = Math.max(gy + ACHSE_UNTEN, Math.min(gy + (f.tot ? ACHSE_TOT : ACHSE_OBEN), kam.position.y));
      f.alphaSetzen((Math.hypot(z.x - cx, achse - kam.position.y, z.z - cz) - KAMERA_NAH_AUS) / (KAMERA_NAH_VOLL - KAMERA_NAH_AUS));   // nur ausblenden, wenn die Kamera praktisch im Zombie steckt
      const schatten = rang < det.schattenN; if (f.schatten !== schatten) { f.schatten = schatten; for (const m of f.meshes) m.castShadow = schatten; }
      KUGEL.center.set(z.x, gy + (f.boss ? 1.6 : 1), z.z); const imBild = FRUSTUM.intersectsSphere(KUGEL), kam0 = !f.zeigen; if (imBild) imBildN++;
      f.zeigenSetzen(imBild || schatten);   // weder im Bild noch Schattenwerfer: unsichtbar, keine Knochen-Matrizen
      if (!f.mixer) return;
      f.akku += dt;
      const d = Math.sqrt(z.d2) * (imBild ? zoom : 1); const ab = det.lodAb ?? LOD_AB; f.lodSetzen(d > (f.istLod ? ab - (LOD_AB - LOD_ZURUECK) : ab)); if (f.istLod) lod++;
      if (f.tot && (f.totT += dt) > f.ruheAb && !kam0) return;   // Leiche liegt: nichts mehr zu rechnen
      const n = animRate(rang, d, imBild, schatten, det.faktor, det.vollN);
      if (!n || (!(kam0 && f.zeigen) && (this.bild + f.nr) % n)) return;   // kommt ein Zombie neu ins Bild, sofort die aufgelaufene Zeit nachholen (sonst stünde er kurz in alter Pose)
      f.mixer.update(f.akku); f.akku = 0; animiert++;
    });
    this.statistik = { gezeichnet: nah.length, animiert, lod, imBild: imBildN };
  }
  // Schuss traf Zombie id (Schütze bei sx, sz): kurzes Zucken, Lehne vom Schützen weg (relativ zur Blickrichtung des Zombies)
  zucken(id, sx, sz, kraft = 1) {
    const f = this.aktiv.get(id); if (!f || f.tot) return;
    const z = this.letzte?.get(id); if (!z) return;
    const dx = z.x - sx, dz = z.z - sz, l = Math.hypot(dx, dz) || 1, vor = (dx / l) * Math.sin(z.blick) + (dz / l) * Math.cos(z.blick), quer = (dx / l) * Math.cos(z.blick) - (dz / l) * Math.sin(z.blick);
    f.zuck = { t: 0, lehne: -0.34 * kraft * Math.sign(-vor || 1) * (Math.abs(vor) > 0.2 ? 1 : 0.4), dreh: 0.22 * kraft * Math.sign(quer || 1) };
  }
  // Aussehen eines realistischen Zombies: Farbe des Oberteils, Gesicht (Variante) und Körperstufe so wählen, dass unter den gerade gezeichneten Zombies derselben Figur nie zwei gleich sind
  // (12 Figuren × 6 Farben × 2 Gesichter × 2 Stufen); gleich gute Möglichkeiten entscheidet die Zombie-ID. farbe >= 0: vorgegeben (verwandelter Mensch).
  aussehenWaehlen(person, id, farbe = -1) {
    const belegt = new Map(); for (const g of this.aktiv.values()) if (g.look && g.look.person === person) belegt.set(g.look.k, (belegt.get(g.look.k) ?? 0) + 1);
    let beste = null, wert = Infinity;
    for (let fa = farbe >= 0 ? farbe : 0; fa <= (farbe >= 0 ? farbe : MENSCH_ARTEN[person].farben.length); fa++) for (const v of ZOMBIE_VARIANTEN[person]) for (let st = 0; st < 2; st++) {
      const k = `${fa}.${v}.${st}`, w = (belegt.get(k) ?? 0) + zombieZufall(id, 20 + fa * 7 + v * 3 + st) * 0.9; if (w < wert) { wert = w; beste = { person, farbe: fa, v, st, k }; }
    }
    return beste;
  }
  // Textur des Aussehens anlegen: bis sie da ist, trägt die Figur die Haut des Menschen mit dem Zombie-Shader (fahl, blutig)
  aussehenAnwenden(f) {
    const l = f.look, m = menschModell(l.person), u = f.materialien[0].userData.u; if (!m) return;
    menschFarbeSetzen(f.materialien[0], m, l.farbe); u.uStufe.value = 0; u.uHoch.value = m.hoch; f.materialien[0].map = m.material.map; u.uZombie.value = 1;
    zombieTextur(m, l.v).then(tex => { if (tex && f.look === l) zombieAussehen(f.materialien[0], m, tex, l.st, l.farbe); });
  }
  // typ = Zombie-Art; aus = Gestalt eines verwandelten Menschen (gemeinsam/menschen.mjs), sonst gilt die Zombie-Art (zr_* = Rocketbox-Zombie, sonst Comic/ältere Figur).
  // Ist das Modell noch nicht geladen, steht so lange die Zombie-Art (bzw. der Platzhalter) da.
  holen(typ, aus = 0, id = '') {
    const g = gestaltAus(aus), person = g ? g.typ : zivilFigur(typ), m = person >= 0 ? menschModell(person) : null;
    if (!m && !g && person < 0 && this.daten[typ] === undefined && this.daten.nachladen) this.daten.nachladen(typ).then(ok => { if (ok) this.modellDa(typ); });   // Art taucht zum ersten Mal auf: Modell nachladen
    if (!m && person >= 0 && !g && this.daten.nachladen) this.daten.nachladen(typ).then(ok => { if (ok) this.modellDa(typ); });   // zr-Art: Figur (und Bewegungen) nachladen; bis dahin der Platzhalter
    const zd = m ? zombieDaten(m) : null;
    if (zd && !zd.bereit && !zd.laden) zd.laden = zombieBewegungen(zd.name, zd).then(() => { zd.bereit = true; this.bewegungenDa(person); });
    const pool = m ? (this.zivilPool[person] ??= []) : this.pool[typ] ?? this.pool[0], wunsch = m ? 'm' + person : typ;
    let f; do f = pool.pop(); while (f && f.wartetAnim >= 0 && zd?.bereit);   // im Vorrat liegende Figuren aus der Zeit vor den Bewegungen sind ohne Clips: verwerfen
    f ??= new ZombieFigur(zd ?? (zivilFigur(typ) >= 0 ? null : this.daten[typ] ?? null), ++this.zaehler, 0);
    f.vorrat = wunsch; f.wartet = g && !m ? aus : 0; f.wartetAnim = zd && !zd.bereit ? person : -1;
    if (f.wartet) menschLaden(g.typ).then(d => { if (d) this.gestaltDa(aus); });
    f.typ = typ; f.anim = -1; f.schluessel = ''; f.echt = false; f.zeiten = this.zeiten; f.mixer?.stopAllAction(); f.aktiv = null;   // aus dem Vorrat: nichts von der letzten Verwendung
    f.akku = 0; f.zuck = null; f.merkmal = 0; Object.assign(f.pose, { neigung: 0, hoch: 0, vor: 0, stauch: 1 }); f.lodSetzen(false); f.zeigen = true; f.gruppe.matrixWorldAutoUpdate = true; f.alpha = 0; f.alphaSetzen(1); f.gruppe.visible = true; this.scene.add(f.gruppe);
    f.look = null; if (m && f.materialien?.length) { f.look = this.aussehenWaehlenFuer(person, id, g ? g.farbe : -1); this.aussehenAnwenden(f); }
    return f;
  }
  aussehenWaehlenFuer(person, id, farbe) { return this.aussehenWaehlen(person, id, farbe); }
  // Modell einer Art ist nachgeladen: Platzhalter dieser Art verwerfen, beim nächsten Bild entstehen sie mit Modell neu
  modellDa(typ) {
    for (const [id, f] of this.aktiv) if (f.typ === typ && !f.daten) { this.aktiv.delete(id); this.scene.remove(f.gruppe); }
    if (this.pool[typ]) this.pool[typ] = this.pool[typ].filter(f => f.daten);
  }
  // Mixamo-Bewegungen einer Figur sind geladen: Zombies dieser Figur ohne sie neu anlegen (beim nächsten Bild entstehen sie mit allen Clips)
  bewegungenDa(person) { for (const [id, f] of this.aktiv) if (f.wartetAnim === person) this.freigeben(id, f); }
  // Modell eines verwandelten Menschen ist da: Stellvertreter verwerfen, beim nächsten Bild entsteht er in seiner Gestalt
  gestaltDa(aus) { for (const [id, f] of this.aktiv) if (f.wartet === aus) this.freigeben(id, f); }
  freigeben(id, f) {
    this.aktiv.delete(id); f.gruppe.visible = false; this.scene.remove(f.gruppe);
    if (f.wartetAnim >= 0 && menschModell(f.wartetAnim)?.zombie?.bereit) { f.materialien?.forEach(m => m.dispose()); return; }   // ohne Mixamo-Clips gebaut, die inzwischen da sind: nicht wiederverwenden
    (typeof f.vorrat === 'string' ? this.zivilPool[f.vorrat.slice(1)] : this.pool[f.typ] ?? this.pool[0]).push(f);
  }
}

// Ego-Ansicht (E5): eigenes Viewmodel statt des Ganzkörpermodells. Eigene kleine Szene mit eigener Kamera (Sichtfeld 65°, near 0,01), die NACH der Welt über das Bild gezeichnet wird
// (Tiefenpuffer vorher gelöscht – die Waffe steckt nie in Wänden). Darin: die Waffe (dieselben Modelle wie außen) und Arme mit Handschuhen für alle Helden (Wahl in der Verwaltung: gemeinsam/egoarme.mjs; Vorgabe modelle/egoarme.glb, CC0).
// Die Hände greifen dieselben zwei Punkte je Waffe wie in der Außenansicht (`griff`, `vorder` aus waffenlage.json; griffik.mjs), die Lage vor der Kamera steht je Waffe in daten/egolage.json.
// Die Arme legt egoarm.mjs (E14): vom Handgelenk aus rückwärts, der Unterarm folgt der Rolle der Hand (nichts verdreht) und knickt höchstens um einen Grenzwinkel ab.
// Bewegung per Code: Wippen beim Gehen/Rennen, Rückstoß, Nachladen (Waffe kippt weg und kommt zurück, Dauer = Nachladezeit des Servers), Zielen (zur Bildmitte), Waffenwechsel, Schlag
// (Schläger: beidhändiger Schwung, schwung.mjs).
import * as THREE from 'three';
import { GLTFLoader } from './lib/jsm/loaders/GLTFLoader.js';
import { MeshoptDecoder } from './lib/jsm/libs/meshopt_decoder.module.js';
import { fingerAnwenden, STUETZ_GRIFF } from './sockets.mjs';
import { faustBallen } from './egofaust.mjs';
const faustSetzen = arm => { for (const [k, q] of arm.faust) k.quaternion.copy(q); };   // Boxerfaust (egofaust.mjs) statt FAUST-Griff
import { handRahmen, griffZiel, stuetzZiel, stuetzQuat, fingerKetten, schlaegerQuat, zweitGriffZiel, HAND_ABSTAND } from './griffik.mjs';
import { schwungLage, SCHWUNG_EGO, SCHWUNG_DAUER } from './schwung.mjs';
import { armVorbereiten, armLegen, armMessen } from './egoarm.mjs';
import { punkteAnwenden, KRIEGSWAFFEN, glanz, glanzSetzen, egoVisierAus } from './waffenmodelle.mjs';
import { Huelsen } from './huelsen.mjs';   // 25.12. ausgeworfene Hülsen
import { egoLicht, EGO_LAMPENFARBE, EGO_BLITZFARBE } from '../gemeinsam/egolicht.mjs';
import { egoArmeEintrag, EGO_ARME_VORGABE } from '../gemeinsam/egoarme.mjs';
const EGO_ARME_KEY = 'zombi3d.egoarme';   // zuletzt vom Server gemeldete Ego-Arme (localStorage)
import { egoPaketLaden } from './egopaket.mjs';
import { visierAnbauen, visierKorrektur, korrekturAnwenden, visierStufe, visierLicht, VisierFolge } from './visierlinie.mjs';   // 20.12. Zielen über Kimme und Korn bzw. Visier
import { holoZeichnen } from './holovisier.mjs';   // 20.12. G95: Holo-Absehen im Unendlichen
import { blitzSterne, blitzWahl, egoBild } from './blitztextur.mjs';
import { EgoDing, IN_HAND } from './egoding.mjs';   // 18.12. Gegenstände in der Hand (Werfen, Heilen)
import { dingGeometrie, dingMaterial } from './bodendinge.mjs';
// Animierte Ego-Waffen (egopaket.mjs) an, außer mit ?ohnepaket in der Adresse (Vergleich, Prüfbilder)
const PAKET_AN = typeof location === 'undefined' || !new URLSearchParams(location.search).has('ohnepaket');

export const EGO_FOV = 65;
export const EGO_WAND = { lang: 1.0, kurz: 0.65, weich: 0.35 };   // 19.12. A5: m Waffenlänge vor dem Auge; über weich m wird sie ganz hochgenommen
const GRAD = Math.PI / 180, FAUST = { daumen: 1, daumenQuer: 1, zeige: 1, mittel: 1, ring: 1, klein: 1 }, OFFEN = { daumen: 0.1, zeige: 0.25, mittel: 0.3, ring: 0.35, klein: 0.4 };
// 0.85.5 (Gregor: „mit dem PKM kann ich nicht zielen“): die hohen Gehäuse der Maschinengewehre beim Zielen tiefer, damit sie das Ziel nicht verdecken
const ZIEL_TIEFER = { pkm: 0.04, mg3: 0.03, mg5: 0.03 };
const VORGABE = { pos: [0.14, -0.18, -0.35], dreh: [0, 0, 0], ziel: [0, -0.1, -0.3] };
// Arme: `arm` = Wunschrichtung Ellbogen → Handgelenk in Kamerakoordinaten, `knick` = größte Abweichung vom geraden Handgelenk (Grad), `streck` = Länge des Unterarms (Ellbogen bleibt außerhalb des Bildes).
// Je Waffe in egolage.json überschreibbar (`arme.L` / `arme.R`). WEG: linke Hand außerhalb des Bildes (Nahkampfwaffen)
const ARME = { R: { arm: [-0.45, 0.75, -0.5], knick: 55, streck: 1.15 }, L: { arm: [0.48, 0.75, -0.45], knick: 55, streck: 1.15 } };
const WEG = new THREE.Vector3(-0.3, -0.75, 0.1), WEG_ARM = { arm: [0, 1, -0.2], knick: 180, streck: 1 };
// Armwahl zwischen Hüfte und Zielen (`arme.<R|L>.ziel` überschreibt Richtung, Knick, Streckung)
const armWahl = (w, zf) => {
  const z = w.ziel; if (!z || zf <= 0) return w;
  const m = (a, b = a) => a + (b - a) * zf;
  return { arm: w.arm.map((v, i) => m(v, z.arm?.[i])), knick: m(w.knick, z.knick), streck: m(w.streck, z.streck) };
};
const glatt = (a, b, x) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
const _d = new THREE.Vector3(), _f = new THREE.Vector3(), _hq = new THREE.Quaternion(), _wq = new THREE.Quaternion(), _wp = new THREE.Vector3();
const _p = new THREE.Vector3(), _q = new THREE.Quaternion(), _sq = new THREE.Quaternion(), _e = new THREE.Vector3(), _o = new THREE.Vector3(), _sonne = new THREE.Vector3(), _farbe = new THREE.Color();

// Speicher eines ausgetauschten Armmodells freigeben
function freigeben(szene) {
  szene.traverse(o => { if (!o.isMesh) return; o.geometry.dispose(); o.skeleton?.dispose(); for (const m of [o.material].flat()) { for (const v of Object.values(m)) if (v?.isTexture) v.dispose(); m.dispose(); } });
}

export class EgoSicht {
  constructor(waffenModelle) {
    this.modelle = waffenModelle; this.scene = new THREE.Scene(); this.kamera = new THREE.PerspectiveCamera(EGO_FOV, innerWidth / innerHeight, 0.01, 10); this.scene.add(this.kamera);
    this.hemi = new THREE.HemisphereLight(0xdfeaff, 0x8c8a78, 1.35); this.sonne = new THREE.DirectionalLight(0xfff1d6, 1.9); this.scene.add(this.hemi, this.sonne, this.sonne.target);
    this.halter = new THREE.Group(); this.halter.rotation.order = 'YXZ'; this.dreher = new THREE.Group(); this.dreher.rotation.y = Math.PI / 2;   // Modell-Lauf +x → Kamerablick −z, Modell +z → rechts
    this.halter.add(this.dreher); this.scene.add(this.halter);
    this.faustL = new THREE.Group(); this.faustL.rotation.order = 'YXZ'; this.faustLk = new THREE.Object3D(); this.faustLk.rotation.y = Math.PI / 2; this.faustL.add(this.faustLk); this.scene.add(this.faustL);   // linke Faust (ohne Waffe), gespiegelt zur rechten
    this.blitz = new THREE.Sprite(new THREE.SpriteMaterial({ map: blitzSterne()[0], blending: THREE.AdditiveBlending, depthWrite: false, depthTest: false, transparent: true })); this.blitz.visible = false; this.blitz.renderOrder = 5; this.scene.add(this.blitz);
    this.blitzLicht = new THREE.PointLight(0xffc57a, 0, 3, 1.5); this.scene.add(this.blitzLicht); this.blitzT = 0;
    // 18.12. Gegenstand in der Hand: Rahmen wie bei den Waffen (halter → dreher), darin das Netz um seine Mitte
    this.ding = new EgoDing(); this.dingHalter = new THREE.Group(); this.dingHalter.rotation.order = 'YXZ'; this.dingDreher = new THREE.Group(); this.dingDreher.rotation.y = Math.PI / 2;
    this.dingHalter.add(this.dingDreher); this.dingHalter.visible = false; this.scene.add(this.dingHalter); this.dingId = null; this.dingNetz = null; this._dingP = new THREE.Object3D(); this.dingDreher.add(this._dingP);
    this.art = null; this.nr = 0; this.obj = null; this.lage = null; this.arme = null; this.sichtbar = false;
    this.armWunsch = null; this.armModell = null; this.armSzene = null;
    this.huelsen = new Huelsen(this.scene, { zahl: 26, ego: true, glanz });
    this.ruck = 0; this.wand = 0; this.lad = 0; this.wechsel = 0; this.phase = 0; this.wipp = 0; this.lauf = 0; this.zielF = 0; this.schlagT = 0; this.schlagD = 0.4; this.schwingt = 0; this.pos = new THREE.Vector3();
  }
  // Arme und Lagen laden (fehlt etwas, bleibt die Waffe ohne Arme bzw. mit Vorgabelage sichtbar)
  async laden() {
    try { const r = await fetch('daten/egolage.json', { cache: 'no-store' }); if (r.ok) this.lage = await r.json(); } catch { /* Vorgabe */ }
    // Arme erst, wenn klar ist, welche der Server will: die zuletzt gemeldeten (Browser) sofort, sonst warten auf `egoansicht` – nie erst die Vorgabe und dann die richtigen
    const gemerkt = (() => { try { return localStorage.getItem(EGO_ARME_KEY); } catch { return null; } })();
    if (gemerkt) await this.armeWaehlen(gemerkt);
    return this;
  }
  // Armmodell wählen (Kennung aus gemeinsam/egoarme.mjs), auch mitten im Spiel: die bisherigen Arme bleiben, bis das neue Modell da ist. Die letzte Wahl gewinnt.
  async armeWaehlen(id, merken = false) {
    const wahl = egoArmeEintrag(id);
    if (merken) try { localStorage.setItem(EGO_ARME_KEY, wahl.id); } catch { /* privates Fenster */ }
    if (wahl.id === this.armWunsch) return this.armLaedt;
    this.armWunsch = wahl.id;
    return (this.armLaedt = (async () => {
      try {
        const neu = await this.armeBauen(wahl.datei);
        if (this.armWunsch !== wahl.id) return freigeben(neu.szene);   // inzwischen anders gewählt
        if (this.armSzene) { this.armSzene.removeFromParent(); freigeben(this.armSzene); }
        neu.szene.visible = this.sichtbar; this.scene.add(neu.szene);
        this.armSzene = neu.szene; this.arme = neu.arme; this.armModell = wahl.id;
      } catch (e) {
        console.warn('Ego-Arme nicht geladen:', e.message);
        if (this.armWunsch !== wahl.id) return;
        if (!this.arme && wahl.id !== EGO_ARME_VORGABE) return this.armeWaehlen(EGO_ARME_VORGABE);
        this.armWunsch = this.armModell;   // beim nächsten Wunsch neu versuchen
      }
    })());
  }
  // GLB laden und die Armketten vorbereiten (alle Modelle haben dieselben Knochennamen); Handflächentiefe aus den extras der Szene
  async armeBauen(datei) {
    const lader = new GLTFLoader(); lader.setMeshoptDecoder(MeshoptDecoder);
    const g = (await lader.loadAsync('modelle/' + datei)).scene; g.traverse(o => { if (o.isSkinnedMesh) { o.frustumCulled = false; if (o.geometry.attributes.color) o.material.vertexColors = true; } });
    g.updateMatrixWorld(true);
    const k = n => g.getObjectByName(n), arme = {}, tiefe = g.userData.zombi3d?.tiefe ?? 0.018;
    for (const S of ['R', 'L']) {
      const a = { clav: k('clavicle' + S), arm: k('upper_arm' + S), unter: k('forearm' + S), ende: k(`forearm${S}_end`), ctrl: k(`hand${S}control`), hand: k('hand' + S) };
      if (Object.values(a).some(x => !x)) throw new Error('Knochen fehlen (' + S + ')');
      a.rahmen = handRahmen(a.hand, k('f_middle01' + S), k('f_index01' + S), k('f_pinky01' + S), S, { tiefe, anteil: 0.62 });
      const n = new THREE.Vector3(0, 0, S === 'L' ? 1 : -1).transformDirection(a.rahmen.matrixWorld);   // zur Handfläche hin
      a.finger = fingerKetten({ daumen: [1, 2, 3].map(i => k(`thumb0${i}${S}`)), zeige: [1, 2, 3].map(i => k(`f_index0${i}${S}`)), mittel: [1, 2, 3].map(i => k(`f_middle0${i}${S}`)), ring: [1, 2, 3].map(i => k(`f_ring0${i}${S}`)), klein: [1, 2, 3].map(i => k(`f_pinky0${i}${S}`)) }, n);
      // 10.12. Gregor: bloße Fäuste als geschlossene Boxerfaust (egofaust.mjs), einmal in der Ruhepose gerechnet; danach die Finger wieder in Ruhe
      a.faust = faustBallen(g, S, ''); for (const kette of Object.values(a.finger)) for (const gl of kette) gl.knochen.quaternion.copy(gl.ruhe); g.updateMatrixWorld(true);
      arme[S] = armVorbereiten(a);
    }
    return { szene: g, arme };
  }
  eintrag(art) {   // egolage.json: je Waffe; `modelle.<Armmodell>.<Waffe>` ersetzt einzelne Felder für ein Armmodell (dessen Hände oder Ärmel anders sitzen)
    const basis = this.lage?.waffen?.[art] ?? (KRIEGSWAFFEN.includes(art) ? this.lage?.waffen?.gewehr : null) ?? VORGABE, eigen = this.lage?.modelle?.[this.armModell]?.[art];
    const e = eigen ? { ...basis, ...eigen } : basis, tief = ZIEL_TIEFER[art];
    return tief && e.ziel ? { ...e, ziel: [e.ziel[0], e.ziel[1] - tief, e.ziel[2]] } : e;
  }
  // Waffe wechseln: art = pistole | gewehr | schrot | messer | schlaeger | faust (null = faust); nr = Variante (Messer)
  setzen(art, nr = 0) {
    art = art || 'faust'; if (art === this.art && nr === this.nr) return; this.art = art; this.nr = nr; this.wechsel = 1; this.lad = 0; this.schlagT = 0;
    if (this.obj) { this.obj.removeFromParent(); this.obj = null; }
    const o = art === 'faust' ? null : this.modelle?.erzeuge(art, nr, null, false, true);
    if (o && art === 'panzerfaust') egoVisierAus(o);   // Okular und vorderer Visierkörper im Ego nicht zeigen (waffenmodelle.mjs)
    if (o) { o.traverse(x => { if (x.isMesh) { x.castShadow = false; x.frustumCulled = false; } }); o.scale.setScalar(this.eintrag(art).skala ?? 1); visierAnbauen(o, art, this.eintrag(art).skala ?? 1); }
    else { this.faust = new THREE.Object3D(); punkteAnwenden(this.faust, { griff: [0, 0, 0], vorder: null }); this.faust.userData.klasse = 'nah'; this.faust.userData.art = 'faust'; }
    this.obj = o ?? this.faust; this.dreher.add(this.obj); if (o?.userData.kopf) o.userData.kopf.visible = this.kopfAn !== false;
    // animiertes Paket für diese Waffe? Bis es geladen ist (oder ohne Datei) bleibt die gerechnete Ego-Waffe
    if (this.paket) { this.paket.halter.removeFromParent(); this.paket = null; }
    if (PAKET_AN) egoPaketLaden(art).then(pk => {
      if (!pk || this.art !== art || this.nr !== nr) return;
      if (art === 'messer' && !pk.inHand(this.modelle?.erzeuge(art, nr, null, false, true))) return;   // ohne passende Hand bleibt die gerechnete Waffe
      this.paket = pk; this.scene.add(pk.halter); pk.ausziehen();
    });
  }
  // 18.12. Gegenstand in die Hand: Werfen (granate | molotow | rauch; abwurf = s bis zum Loslassen), Heilen (verband | medikit | spritze; dauer s), Abbruch
  dingWerfen(id, abwurf) { this.ding.werfen(id, abwurf); }
  dingHeilen(id, dauer) { this.ding.heilen(id, dauer); }
  dingAbbrechen() { this.ding.abbrechen(); }
  dingZeigen(id) {
    if (this.dingId === id) return; this.dingId = id; if (this.dingNetz) { this.dingNetz.removeFromParent(); this.dingNetz = null; }
    const def = IN_HAND[id]; if (!def) return;
    const g = dingGeometrie(def.form ?? id); g.computeBoundingBox(); const m = new THREE.Mesh(g, dingMaterial()); m.frustumCulled = false; m.castShadow = false;
    const mitte = g.boundingBox.getCenter(new THREE.Vector3()); m.position.copy(mitte).multiplyScalar(-def.skala); m.scale.setScalar(def.skala);   // um die Mitte
    const h = new THREE.Group(); h.rotation.set(...def.dreh.map(v => v * GRAD)); h.add(m); this.dingNetz = h; this.dingDreher.add(h);
  }
  kopfSetzen(an) { this.kopfAn = an; const k = this.obj?.userData?.kopf; if (k) k.visible = an; }   // 0.99.147 Gefechtskopf nur, wenn geladen
  rueckstoss(m = 0.06) { this.ruck = Math.max(this.ruck, m); }
  // 25.12. leere Hülse aus dem Auswurffenster, Gurt eine Patrone weiter. Animiertes Paket: G95 am eingesetzten Modell, Pistole aus Mündung und Laufrichtung gerechnet
  auswurf() {
    const pk = this.paket?.geeicht ? this.paket : null, art = this.art; this.obj?.userData.gurt?.schuss();
    if (!pk) return this.huelsen.schuss(this.obj, { art }); if (pk.ersatz) return this.huelsen.schuss(pk.ersatz, { art }); const w = pk.waffe, mk = pk.muendung?.parent, M = this.obj?.userData.muendung; if (!w || !mk || !M) return false;
    const p = mk.localToWorld(w.vorn.clone()), x = p.clone().sub(mk.localToWorld(w.hinten.clone())), s = x.length() / (pk.def.laenge ?? 0.2); x.normalize(); const y = new THREE.Vector3(0, 1, 0).addScaledVector(x, -x.y).normalize(), z = new THREE.Vector3().crossVectors(x, y), m = M.position;
    p.addScaledVector(x, -m.x * s).addScaledVector(y, -m.y * s); return this.huelsen.schuss(null, { art, rahmen: { p, x, y, z, s, q: new THREE.Quaternion().setFromRotationMatrix(new THREE.Matrix4().makeBasis(x, y, z)) } });
  }
  feuer(groesse = 0.16, form = null) { this.auswurf(); this.paket?.feuer(); if (!groesse) return; this.blitzT = 0.06; this.blitzG = groesse * (form === 'glimmen' ? 0.35 : form === 'pistole' ? 1.6 : 1.1 + Math.random() * 0.7); this.blitz.material.map = form ? egoBild(form) : blitzWahl(); this.blitz.material.rotation = Math.random() * 6.28; }   // 0.99.264 Form je Waffe (von hinten gesehen)
  schlag(dauer = 0.4) { this.schlagT = this.schlagD = this.art === 'schlaeger' ? SCHWUNG_DAUER : dauer; if (this.paket?.def.nahkampf) this.paket.schlag(dauer); }

  // z = { sichtbar, zielF (0..1), laden (Anteil 0..1 | null), anim ('stehen' | 'gehen' | 'rennen'), hell: { hemi, sonne (Stärken), richtung (Vector3, Welt), farben: { hemi, sonne } (Lichter der Welt), dunkel (0..1), lampe }, kamera (Weltkamera) }
  aktualisieren(dt, z) {
    if (this.obj) this.obj.userData.zweibeinSoll = z.anim === 'liegen';   // 3b Zweibein (client/zweibein.mjs)
    this.sichtbar = !!z.sichtbar && !!this.obj; const pk = this.paket; this.zielF = z.zielF ?? 0;
    if (pk) { pk.halter.visible = this.sichtbar; if (this.sichtbar) pk.aktualisieren(dt, z); }
    const mitPaket = !!pk && pk.geeicht;   // bis das Paket eingemessen ist, bleibt die gerechnete Waffe zu sehen
    this.halter.visible = this.sichtbar && !mitPaket; if (this.armSzene) this.armSzene.visible = this.sichtbar && !mitPaket; this.faustL.visible = !mitPaket;
    this.ruck *= Math.exp(-dt * 13); this.wechsel *= Math.exp(-dt * 7.5); this.schlagT = Math.max(0, this.schlagT - dt);
    if (this.blitzT > 0 && (this.blitzT -= dt) <= 0) { this.blitz.visible = false; this.blitzLicht.intensity = 0; }
    const dl = this.dl = this.ding.schritt(dt), senk = dl?.senken ?? 0;   // 18.12. Gegenstand in der Hand: Waffe senkt sich
    if (pk) { const hp = pk.halter.position; if (!senk) pk.halterY = hp.y; else hp.y = (pk.halterY ?? hp.y) - 0.45 * senk; if (this.sichtbar) pk.halter.visible = senk < 0.85; }
    if (z.kamera) this.huelsen.g.set(0, -9.81, 0).applyQuaternion(z.kamera.getWorldQuaternion(_q).invert()); this.huelsen.aktualisieren(dt);   // Schwerkraft im Kamerarahmen
    if (dl && this.armSzene) this.armSzene.visible = this.sichtbar;
    this.dingHalter.visible = this.sichtbar && !!dl?.sichtbar;
    if (!this.sichtbar) return;
    const e = this.eintrag(this.art), k = Math.min(1, dt * 10), zf = z.zielF ?? 0, renn = z.anim === 'rennen' && zf < 0.3, geht = z.anim === 'gehen' || z.anim === 'rennen';
    const p = z.laden, lad = p == null ? 0 : glatt(0, 0.14, p) * (1 - glatt(0.84, 1, p)); this.lad += (lad - this.lad) * Math.min(1, dt * 14);
    this.wipp += ((geht ? (renn ? 1 : 0.4) : 0) - this.wipp) * k; this.lauf += ((renn ? 1 : 0) - this.lauf) * Math.min(1, dt * 6); this.phase += dt * (renn ? 11.5 : 7.5) * (geht ? 1 : 0.3);
    const a = this.wipp * 0.011 * (1 - 0.75 * zf), sw = Math.sin(this.phase), cw = Math.cos(this.phase), atem = Math.sin(performance.now() / 900) * 0.0015 * (1 - 0.6 * zf);
    const L = this.lad, R = this.ruck, W = this.wechsel * this.wechsel, lang = this.obj.userData.klasse === 'lang';
    const sp = this.schlagT > 0 ? Math.sin(Math.PI * (1 - this.schlagT / this.schlagD)) : 0, art = this.art;
    const pos = this.pos.set(e.pos[0] + (e.ziel[0] - e.pos[0]) * zf, e.pos[1] + (e.ziel[1] - e.pos[1]) * zf, e.pos[2] + (e.ziel[2] - e.pos[2]) * zf);
    pos.x += cw * a - 0.03 * L - 0.02 * this.lauf; pos.y += -Math.abs(sw) * a * 1.3 + atem - (lang ? 0.15 : 0.09) * L - 0.035 * this.lauf - 0.32 * W + R * 0.15 + (p != null ? 0.018 * Math.sin(Math.PI * glatt(0.45, 0.6, p)) : 0); pos.z += R + 0.03 * L;
    const zd = e.zielDreh ?? [0, 0, 0], drehung = i => (e.dreh[i] * (1 - zf) + zd[i] * zf) * GRAD;   // `zielDreh`: Neigung beim Zielen (Schrot: Lauf steigt zur Bildmitte, die Abzugshand bleibt unten)
    let nick = drehung(0) + R * (lang ? 1.1 : 2.2) + (lang ? 0.32 : 0.5) * L - 0.12 * this.lauf - 0.5 * W, gier = drehung(1) + 0.35 * L + (lang ? 0.3 : 0.12) * this.lauf, roll = e.dreh[2] * GRAD - 0.75 * L + cw * a * 2.5 - 0.12 * this.lauf;
    if (sp > 0) {   // Schlag: Messer sticht nach vorn, Schläger schwingt von rechts nach links, Faust stößt zur Bildmitte
      if (art === 'messer') { pos.z -= 0.24 * sp; pos.x -= 0.09 * sp; pos.y += 0.04 * sp; nick -= 0.55 * sp; }
      else if (art !== 'schlaeger') { pos.z -= 0.3 * sp; pos.x -= 0.12 * sp; pos.y += 0.07 * sp; }
    }
    if (this.hueft && sp === 0) { gier -= this.hueft.x; nick += this.hueft.y; }   // 26.12. ohne Zielen wandert der Lauf mit dem Fadenkreuz
    if (senk) { pos.y -= 0.45 * senk; pos.x += 0.05 * senk; nick -= 0.6 * senk; }
    // 19.12. A5: direkt vor Wand, Zaun oder Auto (z.wandAbstand m, client/spiel.mjs) die Waffe hoch an die Brust nehmen statt sie durch die Wand ragen zu lassen
    // 22.12. Gregor: beim Zielen aus der Deckung (Wand, Zaun, Auto näher als 1 m) verschwand das Visier – wer anlegt, behält die Waffe am Auge (sie wird über die Welt gezeichnet, ragt also nicht hinein)
    const wl = lang ? EGO_WAND.lang : EGO_WAND.kurz, wSoll = z.wandAbstand == null || sp > 0 ? 0 : Math.min(1, Math.max(0, (wl - z.wandAbstand) / EGO_WAND.weich)) * (1 - glatt(0.05, 0.4, zf));
    this.wand += (wSoll - this.wand) * Math.min(1, dt * (zf > 0.05 ? 16 : 9)); const wn = this.wand;
    if (wn > 0.005) { pos.z += 0.1 * wn; pos.y -= 0.05 * wn; pos.x -= 0.03 * wn; nick += 0.95 * wn; roll -= 0.35 * wn; }
    // 20.12. Visierlinie in die Bildmitte: Korrektur aus der ruhigen Lage (ohne Rückstoß und Wippen), damit Rückstoß und Wippen beim Zielen sichtbar bleiben
    const vw = sp > 0 ? 0 : glatt(0.2, 0.95, zf) * (1 - this.lad) * (1 - wn) * (1 - senk) * (1 - W), vis = mitPaket ? pk.visier : this.obj.userData.visier;
    this._vis = vis; visierStufe(vis, z.zf ?? 1, dt, art === 'gl40' && p != null ? glatt(0.12, 0.26, p) * (1 - glatt(0.76, 0.88, p)) : 0);   // 25.12. Granatpistole: Kimme je Entfernung
    if (vw > 0.001 && vis && !mitPaket) {
      this.halter.position.set(pos.x - cw * a, pos.y + Math.abs(sw) * a * 1.3 - atem - R * 0.15, pos.z - R); this.halter.rotation.set(nick - R * (lang ? 1.1 : 2.2), gier, roll - cw * a * 2.5);
      visierKorrektur(vis, vw, this._vk ??= new THREE.Matrix4());
    }
    this.halter.position.copy(pos); this.halter.rotation.set(nick, gier, roll);
    if (dl) { this.dingZeigen(dl.id); this.dingHalter.position.fromArray(dl.ding.pos); this.dingHalter.rotation.set(...dl.ding.dreh.map(v => v * GRAD)); }
    this.schwingt = 0;
    if (art === 'schlaeger' && this.schlagT > 0) {   // von der gewohnten Haltung in die Stützpunkte des Schwungs und zurück
      const l = schwungLage(SCHWUNG_EGO, 1 - this.schlagT / this.schlagD); this.schwingt = l.w;
      schlaegerQuat(_d.fromArray(l.richtung), _f.fromArray(l.finger), _hq).multiply(_wq.copy(this.dreher.quaternion).invert());
      this.halter.position.lerp(_wp.fromArray(l.ort), l.w); this.halter.quaternion.slerp(_hq, l.w);
    }
    if (vw > 0.001 && vis && !mitPaket && art !== 'schlaeger') korrekturAnwenden(this.halter, this._vk);
    // Paket: die Schuss- und Durchlade-Clips rucken sichtbar, das Visier bleibt trotzdem in der Mitte (visierlinie.mjs VisierFolge)
    if (mitPaket) {
      const folge = pk.folge ??= new VisierFolge();
      if (vis && vw > 0.001) korrekturAnwenden(pk.halter, folge.schritt(vis, vw, !!pk.einmal && (pk.einmal === pk.akt.Fire || pk.einmal === pk.akt.Aim_Fire || pk.einmal === pk.akt.Pump), dt, this._vk ??= new THREE.Matrix4())); else folge.los();
    }
    if (art === 'faust') { this.faustL.position.set(-e.pos[0] - cw * a, e.pos[1] + Math.abs(sw) * a - 0.32 * W + atem, e.pos[2] - 0.04); this.faustL.rotation.set(e.dreh[0] * GRAD, -e.dreh[1] * GRAD, -e.dreh[2] * GRAD); }
    this.scene.updateMatrixWorld(true);
    if (this.arme && (!mitPaket || dl)) { this.armeLegen(p, zf); if (dl) this.dingGreifen(dl, mitPaket); }
    // Licht wie in der Welt (Tageszeit, im Haus gedämpft); Sonnenrichtung in Kamerakoordinaten
    if (z.hell) { this.lichtAnpassen(z.hell); if (z.hell.richtung && z.kamera) this.sonne.position.copy(_sonne.copy(z.hell.richtung).applyQuaternion(z.kamera.getWorldQuaternion(_q).invert())).multiplyScalar(4); }
    if (this.blitzT > 0) { const m = mitPaket ? pk.muendung : this.obj.userData.muendung; if (m) { m.getWorldPosition(this.blitz.position); this.blitz.scale.setScalar(this.blitzG * (mitPaket ? pk.blitzFaktor : 1)); this.blitz.visible = true; this.blitzLicht.position.copy(this.blitz.position).y += 0.05; this.blitzLicht.intensity = 2.5 * this.blitzT / 0.06; } }
    if (z.kamera && Math.abs(this.kamera.aspect - z.kamera.aspect) > 1e-4) { this.kamera.aspect = z.kamera.aspect; this.kamera.updateProjectionMatrix(); }
  }
  // E11: Stärke und Farbe folgen der Welt (client/tageszeit.mjs → szene.lichtSetzen); Taschenlampe und Mündungsfeuer hellen nachts etwas auf. Nur Zahlen/Farben.
  lichtAnpassen(h) {
    const l = egoLicht({ hemi: h.hemi, sonne: h.sonne, dunkel: h.dunkel, nachtStaerke: h.nachtStaerke, lampe: h.lampe, blitz: Math.max(0, this.blitzT) / 0.06, schein: h.schein });
    this.hemi.intensity = l.hemi; this.sonne.intensity = l.sonne; glanzSetzen(l.glanz);
    if (!h.farben) return;
    this.hemi.color.copy(h.farben.hemi.color); this.hemi.groundColor.copy(h.farben.hemi.groundColor); this.sonne.color.copy(h.farben.sonne.color);
    if (l.scheinAnteil > 0) { _farbe.setRGB(...l.scheinFarbe); this.hemi.color.lerp(_farbe, l.scheinAnteil); this.hemi.groundColor.lerp(_farbe, l.scheinAnteil * 0.6); }   // P4: Laterne/Fenster nebenan
    for (const [anteil, farbe] of [[l.lampenAnteil, EGO_LAMPENFARBE], [l.blitzAnteil, EGO_BLITZFARBE]]) if (anteil > 0) { this.hemi.color.lerp(_farbe.setHex(farbe), anteil); this.hemi.groundColor.lerp(_farbe, anteil * 0.5); }
  }
  // Hände an die Griffpunkte der Waffe (rechts `griff`, links `vorder`; beim Nachladen greift die linke Hand zum Magazin), Finger schließen
  armeLegen(laden, zf = 0) {
    const o = this.obj, u = o.userData, A = this.arme, faust = this.art === 'faust', e = this.eintrag(this.art), arme = { R: armWahl({ ...ARME.R, ...e.arme?.R }, zf), L: armWahl({ ...ARME.L, ...e.arme?.L }, zf) };
    griffZiel(o, _p, _q); armLegen(A.R, _p, _q, arme.R); if (faust && A.R.faust?.length) faustSetzen(A.R); else fingerAnwenden(A.R.finger, faust ? FAUST : e.finger ?? u.finger ?? FAUST);
    if (u.vorder) {
      const lad = laden != null ? Math.sin(Math.PI * Math.min(1, laden)) : 0, st = e.stuetz;   // `stuetz` (Langwaffen): eigene Handlage der Ego-Ansicht am Vorderschaft, `stuetz.ziel` beim Zielen
      const z = st?.ziel && zf > 0 ? st.ziel : null, quat = h => (h.quat ??= stuetzQuat(h.finger, h.flaeche));
      _e.set(0, 0, 0); if (st?.versatz) _e.fromArray(st.versatz); if (z?.versatz) _e.lerp(_o.fromArray(z.versatz), zf);
      if (lad > 0) _e.add(_o.set(-0.45 * u.vorder.x, -0.1 - 0.05 * Math.sin(laden * Math.PI * 4), 0).multiplyScalar(lad));
      stuetzZiel(o, st ? (z ? _sq.copy(quat(st)).slerp(quat(z), zf) : quat(st)) : u.klasse === 'kurz' ? 'seite' : 'unter', _p, _q, 0, _e);
      armLegen(A.L, _p, _q, arme.L); fingerAnwenden(A.L.finger, lad > 0.3 ? OFFEN : (zf > 0.5 ? z?.griff : null) ?? st?.griff ?? u.fingerL ?? STUETZ_GRIFF);
    } else if (!faust && this.schwingt > 0.01) {   // Schläger-Schwung: die linke Hand kommt aus dem Bildrand an den Knauf
      const w = Math.min(1, this.schwingt * 1.6), l = arme.L, mix = (a, b) => a + (b - a) * w;
      zweitGriffZiel(o, HAND_ABSTAND, _p, _q); _wq.identity().slerp(_q, w); _p.lerpVectors(WEG, _p, w);
      armLegen(A.L, _p, _wq, { arm: WEG_ARM.arm.map((v, i) => mix(v, l.arm[i])), knick: mix(WEG_ARM.knick, l.knick), streck: mix(WEG_ARM.streck, l.streck) }); fingerAnwenden(A.L.finger, w > 0.4 ? u.finger ?? FAUST : OFFEN);
    } else if (faust) { this.faustLk.getWorldPosition(_p); this.faustLk.getWorldQuaternion(_q); armLegen(A.L, _p, _q, arme.L); if (A.L.faust?.length) faustSetzen(A.L); else fingerAnwenden(A.L.finger, FAUST); }
    else { armLegen(A.L, _p.copy(WEG), _q.set(0, 0, 0, 1), WEG_ARM); fingerAnwenden(A.L.finger, OFFEN); }
  }
  // 18.12. Hände an den Gegenstand: Handrahmen = Gegenstandsrahmen · Griff (wie griffZiel bei den Waffen); die freie Hand bleibt an der gesenkten Waffe bzw. geht aus dem Bild
  dingGreifen(dl, mitPaket) {
    const A = this.arme, e = this.eintrag(this.art);
    for (const S of ['L', 'R']) {
      const g = dl.griffe[S];
      if (!g) { if (mitPaket || S === 'L' && dl.griffe.R) { armLegen(A[S], _p.copy(WEG).setX(S === 'R' ? -WEG.x : WEG.x), _q.set(0, 0, 0, 1), WEG_ARM); fingerAnwenden(A[S].finger, OFFEN); } continue; }
      const d = this._dingP; d.position.fromArray(g.pos); d.rotation.set(...g.dreh.map(v => v * GRAD)); d.updateMatrixWorld(true);
      d.getWorldPosition(_p); d.getWorldQuaternion(_q);
      armLegen(A[S], _p, _q, { ...ARME[S], ...e.arme?.[S] }); fingerAnwenden(A[S].finger, g.finger);
    }
  }
  // Prüfwert je Hand: Knick und Verdrehung des Handgelenks gegenüber der Ruhepose (Grad)
  messen(S) { return armMessen(this.arme[S]); }
  // Nach der Welt zeichnen: Tiefenpuffer löschen, Viewmodel mit eigener Kamera darüber
  // welt = Szene aus client/szene.mjs: ihre Kamera bestimmt die Größe des Holo-Absehens (client/holovisier.mjs)
  rendern(renderer, welt = null, nv = false) {   // nv: Bild geht danach durch die Nachtsicht
    if (!this.sichtbar) return;
    if (this._vis) visierLicht(this._vis, welt?.dunkel ?? 0, nv);
    if (this._vis?.holo) holoZeichnen(this._vis, renderer, this.kamera, welt);
    const auto = renderer.autoClear; renderer.autoClear = false; renderer.clearDepth(); renderer.render(this.scene, this.kamera); renderer.autoClear = auto;
  }
  // Mündung als Weltpunkt für Leuchtspur und Lichtblitz: dort, wo die Mündung des Viewmodels im Bild liegt, im passenden Abstand entlang des Sehstrahls der Weltkamera
  muendungWelt(v, cam) {
    const m = this.paket?.geeicht ? this.paket.muendung : this.obj?.userData.muendung; if (!m || !this.sichtbar) return null;
    m.getWorldPosition(v); const d = THREE.MathUtils.clamp(v.length(), 0.45, 1.3);
    v.project(this.kamera); v.z = 0.5; v.unproject(cam); cam.getWorldPosition(_o);
    return v.sub(_o).normalize().multiplyScalar(d).add(_o);
  }
}

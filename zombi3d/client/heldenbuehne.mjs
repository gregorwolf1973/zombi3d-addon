// 3D-Bühne der Heldenwahl: die gewählte Figur groß in Ruhehaltung, mit Maus oder Finger drehbar. Licht und Figuraufbau teilt sie mit tools/helden_vorschau.mjs (Auswahlbilder),
// damit Kacheln und Bühne gleich aussehen. VRoid-Helden (heldenmaterial.mjs) mischen ihr unlit-Bild je nach Himmelslicht mit Beleuchtung: das Himmelslicht hier liegt bewusst knapp
// unter „heller Tag“, so bleibt die Textur hell und bekommt trotzdem Form durch das Hauptlicht von vorn.
import * as THREE from 'three';
import * as SkeletonUtils from './lib/jsm/utils/SkeletonUtils.js';
import { gesichtSetzen } from './bwgesichter.mjs';

export const BUEHNE_HIMMEL = 0.8;   // Stärke des Himmelslichts (HeldMaterial: 0,12 = Nacht … 1,05 = heller Tag)
export const DREH_START = 0.35;     // rad: leicht schräg

export function buehnenLicht(szene) {
  szene.add(new THREE.HemisphereLight(0xffffff, 0x6a7280, BUEHNE_HIMMEL));
  const haupt = new THREE.DirectionalLight(0xfff2e0, 2.6); haupt.position.set(1.2, 2.2, 3); szene.add(haupt);
  const seite = new THREE.DirectionalLight(0xdde8ff, 1.1); seite.position.set(-3, 1.2, 1.2); szene.add(seite);
  const rand = new THREE.DirectionalLight(0x9fe0b0, 1.4); rand.position.set(-1.5, 2.5, -2.5); szene.add(rand);
}

// Figur (Ergebnis von figurLaden) als eigene Kopie in Ruhehaltung → { gruppe, mixer }
export function buehnenFigur(daten) {
  const gruppe = new THREE.Group(), k = SkeletonUtils.clone(daten.szene); k.scale.multiplyScalar(daten.skala); gruppe.add(k);
  const mixer = new THREE.AnimationMixer(k), idle = daten.clips.Idle; if (idle) { mixer.clipAction(idle).play(); mixer.update(0.01); }
  const bereit = daten.gesicht ? gesichtSetzen({ koerper: k }, daten.name, daten.gesicht) : Promise.resolve();   // 1.0 Gesichtshelden (bereit: Texturen sitzen)
  return { gruppe, mixer, bereit };
}

export class HeldenBuehne {
  constructor(canvas) {
    this.canvas = canvas; this.drehung = DREH_START; this.zug = null; this.selbstT = 0; this.figur = null; this.lauf = null; this.renderer = null; this.bilder = 0; this.name = null;
    try {
      this.renderer = new THREE.WebGLRenderer({ canvas, alpha: true, antialias: true });
      this.renderer.outputColorSpace = THREE.SRGBColorSpace; this.renderer.setPixelRatio(Math.min(2, window.devicePixelRatio || 1));
    } catch { return; }   // ohne zweiten WebGL-Kontext: nur Kacheln und Werte
    this.szene = new THREE.Scene(); buehnenLicht(this.szene);
    this.kamera = new THREE.PerspectiveCamera(26, 1, 0.1, 30);
    const boden = new THREE.Mesh(new THREE.CircleGeometry(0.62, 40).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ color: 0x000000, transparent: true, opacity: 0.32 })); boden.position.y = 0.002; this.szene.add(boden);
    const ring = new THREE.Mesh(new THREE.RingGeometry(0.62, 0.66, 48).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ color: 0x6fcf6f, transparent: true, opacity: 0.7 })); ring.position.y = 0.004; this.szene.add(ring);
    canvas.addEventListener('pointerdown', e => { e.preventDefault(); this.zug = { id: e.pointerId, x: e.clientX }; this.selbstT = 1e9; try { canvas.setPointerCapture(e.pointerId); } catch { /* egal */ } });
    canvas.addEventListener('pointermove', e => { if (this.zug?.id !== e.pointerId) return; this.drehung += (e.clientX - this.zug.x) * 0.012; this.zug.x = e.clientX; });
    const los = e => { if (this.zug?.id === e.pointerId) { this.zug = null; this.selbstT = 4; } };
    canvas.addEventListener('pointerup', los); canvas.addEventListener('pointercancel', los);
    canvas.addEventListener('keydown', e => { if (e.key === 'ArrowLeft' || e.key === 'ArrowRight') { e.preventDefault(); this.drehung += e.key === 'ArrowLeft' ? -0.3 : 0.3; this.selbstT = 4; } });
    let alt = performance.now();
    const bild = t => { const dt = Math.min(0.1, Math.max(0, (t - alt) / 1000)); alt = t; this.zeichnen(dt); this.lauf = requestAnimationFrame(bild); };
    this.lauf = requestAnimationFrame(bild);
  }
  // daten = figurLaden-Ergebnis (null = Modell fehlt: leere Bühne)
  setze(name, daten) {
    if (!this.renderer) return;
    if (this.figur) this.szene.remove(this.figur.gruppe);
    this.figur = daten ? buehnenFigur(daten) : null; this.name = daten ? name : null;
    if (this.figur) this.szene.add(this.figur.gruppe);
  }
  zeichnen(dt) {
    const r = this.renderer, c = this.canvas, b = c.clientWidth, h = c.clientHeight; if (!r || !b || !h) return;
    const g = r.getSize(this.groesse ??= new THREE.Vector2()); if (g.x !== b || g.y !== h) { r.setSize(b, h, false); this.kamera.aspect = b / h; this.kamera.updateProjectionMatrix(); }
    if ((this.selbstT -= dt) <= 0) this.drehung += dt * 0.45;   // dreht sich von selbst, bis man zieht; danach 4 s Pause
    // ganze Figur (2,05 m Bildhöhe), in schmalen Flächen so weit weg, dass auch die Breite passt
    const hoch = Math.max(2.2, 1.1 / this.kamera.aspect), ab = hoch / 2 / Math.tan(this.kamera.fov * Math.PI / 360);
    this.kamera.position.set(0, 1.35, ab); this.kamera.lookAt(0, 0.9, 0);
    if (this.figur) { this.figur.gruppe.rotation.y = this.drehung; this.figur.mixer.update(dt); }
    r.render(this.szene, this.kamera); this.bilder++;
  }
  // Beim Spielstart: Schleife anhalten und den WebGL-Kontext freigeben
  ende() {
    if (this.lauf) cancelAnimationFrame(this.lauf); this.lauf = null;
    if (this.figur) this.szene.remove(this.figur.gruppe); this.figur = null;
    this.renderer?.dispose(); this.renderer?.forceContextLoss?.(); this.renderer = null;
  }
}

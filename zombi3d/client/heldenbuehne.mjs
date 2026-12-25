// 3D-Bühne der Heldenwahl: die gewählte Figur groß in Ruhehaltung, mit Maus oder Finger drehbar, mit Mausrad, zwei Fingern oder +/− zoombar (0.99.125 Gregor: dreht sich nicht mehr von selbst). Licht und Figuraufbau teilt sie mit tools/helden_vorschau.mjs (Auswahlbilder),
// damit Kacheln und Bühne gleich aussehen. VRoid-Helden (heldenmaterial.mjs) mischen ihr unlit-Bild je nach Himmelslicht mit Beleuchtung: das Himmelslicht hier liegt bewusst knapp
// unter „heller Tag“, so bleibt die Textur hell und bekommt trotzdem Form durch das Hauptlicht von vorn.
import { uebersetzen } from './vorwaermen.mjs';
import * as THREE from 'three';
import * as SkeletonUtils from './lib/jsm/utils/SkeletonUtils.js';
import { gesichtSetzen } from './bwgesichter.mjs';
import { STEH_TAKT, Figur } from './figur.mjs';
import { trachtSetzen, TRACHT_HELM, TRACHT_WESTE } from './tracht.mjs';
import { GEGENSTAENDE } from '../gemeinsam/gegenstaende.mjs';

export const BUEHNE_HIMMEL = 0.8;   // Stärke des Himmelslichts (HeldMaterial: 0,12 = Nacht … 1,05 = heller Tag)
export const DREH_START = 0.35;     // rad: leicht schräg
const VORSCHAU_WAFFEN = ['gewehr', 'akgp', 'ak', 'g28', 'scharf', 'schrot', 'mg3', 'mg5', 'pkm', 'armbrust', 'pistole'];   // Vorrang: Langwaffe vor Pistole

export function buehnenLicht(szene) {
  szene.add(new THREE.HemisphereLight(0xffffff, 0x6a7280, BUEHNE_HIMMEL));
  const haupt = new THREE.DirectionalLight(0xfff2e0, 2.6); haupt.position.set(1.2, 2.2, 3); szene.add(haupt);
  const seite = new THREE.DirectionalLight(0xdde8ff, 1.1); seite.position.set(-3, 1.2, 1.2); szene.add(seite);
  const rand = new THREE.DirectionalLight(0x9fe0b0, 1.4); rand.position.set(-1.5, 2.5, -2.5); szene.add(rand);
}

// Figur (Ergebnis von figurLaden) als eigene Kopie in Ruhehaltung → { gruppe, mixer }
export function buehnenFigur(daten) {
  const gruppe = new THREE.Group(), k = SkeletonUtils.clone(daten.szene); k.scale.multiplyScalar(daten.skala); gruppe.add(k);
  const mixer = new THREE.AnimationMixer(k), idle = daten.clips.Idle; if (idle) { mixer.clipAction(idle).setEffectiveTimeScale(STEH_TAKT).play(); mixer.update(0.01); }   // 0.99.98 Atmen halb so schnell wie im Spiel (figur.mjs)
  const bereit = daten.gesicht ? gesichtSetzen({ koerper: k }, daten.name, daten.gesicht) : Promise.resolve();   // 1.0 Gesichtshelden (bereit: Texturen sitzen)
  return { gruppe, mixer, bereit, koerper: k };
}

export class HeldenBuehne {
  constructor(canvas) {
    this.canvas = canvas; this.drehung = DREH_START; this.zug = null; this.zoom = 0; this.finger = new Map(); this.figur = null; this.lauf = null; this.renderer = null; this.bilder = 0; this.name = null; this.trachtFlags = 0; this.quelle = null; this.waffenModelle = null; this.waffe = 'faust'; this.daten = null; this._ziel = new THREE.Vector3();
    try {
      this.renderer = new THREE.WebGLRenderer({ canvas, alpha: true, antialias: true });
      this.renderer.outputColorSpace = THREE.SRGBColorSpace; this.renderer.setPixelRatio(Math.min(2, window.devicePixelRatio || 1));
    } catch { return; }   // ohne zweiten WebGL-Kontext: nur Kacheln und Werte
    this.szene = new THREE.Scene(); buehnenLicht(this.szene);
    this.kamera = new THREE.PerspectiveCamera(26, 1, 0.1, 30);
    const boden = new THREE.Mesh(new THREE.CircleGeometry(0.62, 40).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ color: 0x000000, transparent: true, opacity: 0.32 })); boden.position.y = 0.002; this.szene.add(boden);
    const ring = new THREE.Mesh(new THREE.RingGeometry(0.62, 0.66, 48).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ color: 0x6fcf6f, transparent: true, opacity: 0.7 })); ring.position.y = 0.004; this.szene.add(ring);
    // Ein Finger/Maus zieht = drehen, zwei Finger = zoomen (Abstand der Finger); Zoom und Drehung bleiben beim Heldenwechsel
    const fingerAbstand = () => { const [a, b] = [...this.finger.values()]; return Math.hypot(a.x - b.x, a.y - b.y); };
    canvas.addEventListener('pointerdown', e => { e.preventDefault(); this.finger.set(e.pointerId, { x: e.clientX, y: e.clientY }); this.zug = this.finger.size === 1 ? { id: e.pointerId, x: e.clientX } : null;
      if (this.finger.size === 2) this.kneif = fingerAbstand(); try { canvas.setPointerCapture(e.pointerId); } catch { /* egal */ } });
    canvas.addEventListener('pointermove', e => {
      const p = this.finger.get(e.pointerId); if (!p) return; p.x = e.clientX; p.y = e.clientY;
      if (this.finger.size === 2) { const d = fingerAbstand(); this.zoomen((d - this.kneif) * 0.005); this.kneif = d; return; }
      if (this.zug?.id !== e.pointerId) return; this.drehung += (e.clientX - this.zug.x) * 0.012; this.zug.x = e.clientX;
    });
    const los = e => { this.finger.delete(e.pointerId); if (this.zug?.id === e.pointerId) this.zug = null;
      if (this.finger.size === 1) { const [[id, q]] = [...this.finger]; this.zug = { id, x: q.x }; } };
    canvas.addEventListener('pointerup', los); canvas.addEventListener('pointercancel', los);
    canvas.addEventListener('wheel', e => { e.preventDefault(); this.zoomen(-e.deltaY * (e.deltaMode === 1 ? 0.05 : 0.0015)); }, { passive: false });
    canvas.addEventListener('keydown', e => {
      if (e.key === 'ArrowLeft' || e.key === 'ArrowRight') { e.preventDefault(); this.drehung += e.key === 'ArrowLeft' ? -0.3 : 0.3; }
      else if (e.key === '+' || e.key === '-' || e.key === '−') { e.preventDefault(); this.zoomen(e.key === '+' ? 0.2 : -0.2); }
    });
    let alt = performance.now();
    const bild = t => { const dt = Math.min(0.1, Math.max(0, (t - alt) / 1000)); alt = t; this.zeichnen(dt); this.lauf = requestAnimationFrame(bild); };
    this.lauf = requestAnimationFrame(bild);
  }
  zoomen(d) { this.zoom = Math.min(1, Math.max(0, this.zoom + d)); }
  // daten = figurLaden-Ergebnis (null = Modell fehlt: leere Bühne)
  setze(name, daten) {
    if (!this.renderer) return;
    if (this.figur) { this.szene.remove(this.figur.gruppe); this.figur.entsorgen?.(); }
    // 0.99.100 mit geladenen Waffenmodellen: dieselbe Figur wie im Spiel (Waffe in der Hand, Griffe, Atmen); vorher die einfache Kopie in Ruhehaltung
    this.figur = !daten ? null : this.waffenModelle ? new Figur(daten, '', this.waffenModelle) : buehnenFigur(daten);
    this.name = daten ? name : null; this.quelle = daten?.szene ?? null; this.daten = daten;
    if (this.figur) this.szene.add(this.figur.gruppe);
  }
  // 0.99.93 Startausrüstung (Liste der Gegenstands-Kennungen): Helm/Weste in den Plätzen → die Bühne zeigt sie wie im Spiel (client/tracht.mjs, vorerst nur Tobias)
  tracht(liste = []) {
    const typ = t => liste.some(id => GEGENSTAENDE[id]?.typ === t);
    this.waffe = VORSCHAU_WAFFEN.find(w => liste.includes(w)) ?? 'faust';   // 0.99.100 Gregor: gewählte Waffe (Gewehr oder Pistole) in der Vorschau
    this.trachtFlags = (typ('helm') ? TRACHT_HELM : 0) | (typ('weste') ? TRACHT_WESTE : 0);
  }
  // 0.99.100 Waffenmodelle sind beim Öffnen der Startseite oft noch nicht geladen: danach die Figur neu anlegen
  waffenSetzen(modelle) { this.waffenModelle = modelle; if (this.daten) this.setze(this.name, this.daten); }
  zeichnen(dt) {
    const r = this.renderer, c = this.canvas, b = c.clientWidth, h = c.clientHeight; if (!r || !b || !h) return;
    const g = r.getSize(this.groesse ??= new THREE.Vector2()); if (g.x !== b || g.y !== h) { r.setSize(b, h, false); this.kamera.aspect = b / h; this.kamera.updateProjectionMatrix(); }
    // Zoom 0: ganze Figur (2,2 m Bildhöhe), in schmalen Flächen so weit weg, dass auch die Breite passt; Zoom 1: Kopf und Oberkörper (0,8 m), Blick wandert zur Brust
    const z = this.zoom, voll = Math.max(2.2, 1.1 / this.kamera.aspect), hoch = voll + (Math.max(0.8, 0.45 / this.kamera.aspect) - voll) * z, ab = hoch / 2 / Math.tan(this.kamera.fov * Math.PI / 360);
    this.kamera.position.set(0, 1.35 + 0.2 * z, ab); this.kamera.lookAt(0, 0.9 + 0.62 * z, 0);
    const f = this.figur;
    if (f instanceof Figur) {
      f.setzeAnim('stehen', { waffe: this.waffe }); f.setzePose(0, 0, 0, this.drehung); trachtSetzen(f, this.name, this.trachtFlags, this.quelle, true); f.aktualisieren(dt);
      f.haltungAnwenden(dt, this._ziel.set(Math.sin(this.drehung) * 30, 1.35, Math.cos(this.drehung) * 30), false);
    } else if (f) { trachtSetzen(f, this.name, this.trachtFlags, this.quelle, true); f.gruppe.rotation.y = this.drehung; f.mixer.update(dt); }
    // 22.12. neue Figur, Waffe oder Tracht: erst ihre Shader im Hintergrund übersetzen, so lange bleibt das alte Bild stehen (am Stück stand die ganze Seite, OpenGL bis 0,8 s)
    let n = 0; this.szene.traverse(o => { if (o.material) n++; }); const key = `${this.name}|${f instanceof Figur}|${this.waffe}|${this.trachtFlags}|${n}`;
    if (key !== this.fertigKey) {
      if (this.wartetKey !== key) { this.wartetKey = key; this.wartetBis = performance.now() + 4000; const los = () => { if (this.wartetKey === key) this.fertigKey = key; }; try { uebersetzen(r, this.szene, this.kamera).then(los, los); } catch { los(); } }
      if (performance.now() < this.wartetBis) return;
    }
    r.render(this.szene, this.kamera); this.bilder++;
  }
  // Beim Spielstart: Schleife anhalten und den WebGL-Kontext freigeben
  ende() {
    if (this.lauf) cancelAnimationFrame(this.lauf); this.lauf = null;
    if (this.figur) this.szene.remove(this.figur.gruppe); this.figur = null;
    if (this.renderer) this.renderer.domElement.dataset.abgebaut = '1';   // gewollter Verlust: nicht melden (client/fehlermelder.js)
    this.renderer?.dispose(); this.renderer?.forceContextLoss?.(); this.renderer = null;
  }
}

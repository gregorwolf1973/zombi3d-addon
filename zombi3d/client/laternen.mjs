// Straßenlaternen (P4), Darstellung: selbst erzeugtes Mastmodell (Rohre und Kästen), Leuchtglas und ein weicher Lichthof – je Weltkachel (0.36.0) ein
// Zeichenaufruf für alle ihre Laternen; Geometrien und Materialien teilen sich die Kacheln. Standorte und Zustand: gemeinsam/laternen.mjs; ihr Licht auf Boden und
// Figuren steckt in der Lichtkarte (nachtlicht.mjs). Keine echten Lichter.
import * as THREE from 'three';
import { mergeGeometries } from './lib/jsm/utils/BufferGeometryUtils.js';
import { MAST_HOEHE, ARM, UMKNICK_WINKEL, UMKNICK_DAUER } from '../gemeinsam/laternen.mjs';
import { flackern } from '../gemeinsam/nachtlicht.mjs';
import { kachelNr } from '../gemeinsam/kacheln.mjs';
import { jeKachel } from '../gemeinsam/binaer.mjs';
import { texturieren, FELD as SP } from './sperrbild.mjs';   // 20.12. P5: Textur statt Einheitsfarbe (CC0, client/sperrbild.mjs)

const GLAS_AUS = new THREE.Color(0x4a4a44), GLAS_KAPUTT = new THREE.Color(0x14140f), _c = new THREE.Color(), _q = new THREE.Quaternion(), _a = new THREE.Vector3();

function mastGeometrie() {
  const teile = [
    new THREE.CylinderGeometry(0.055, 0.085, MAST_HOEHE, 7).translate(0, MAST_HOEHE / 2, 0),
    new THREE.CylinderGeometry(0.13, 0.15, 0.4, 7).translate(0, 0.2, 0),                       // Sockel (reicht in schräges Gelände)
    new THREE.CylinderGeometry(0.035, 0.045, ARM, 5).rotateX(Math.PI / 2).translate(0, MAST_HOEHE - 0.03, ARM / 2),
    new THREE.BoxGeometry(0.28, 0.13, 0.52).translate(0, MAST_HOEHE, ARM + 0.04),              // Leuchtenkopf
  ];
  return mergeGeometries(teile);
}
function hofTextur() {
  const c = document.createElement('canvas'); c.width = c.height = 64; const g = c.getContext('2d'), v = g.createRadialGradient(32, 32, 0, 32, 32, 32);
  v.addColorStop(0, 'rgba(255,255,255,1)'); v.addColorStop(0.12, 'rgba(255,255,255,0.7)'); v.addColorStop(0.35, 'rgba(255,255,255,0.16)'); v.addColorStop(1, 'rgba(255,255,255,0)');
  g.fillStyle = v; g.fillRect(0, 0, 64, 64);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return t;
}

export class Laternen {
  constructor(scene, orte, gelaende, meta) {
    this.scene = scene; this.orte = orte; this.liste = []; this.faktor = -1; this.hofErlaubt = true; this.t = 0;
    this.y = orte.map(o => gelaende.terrainAn(o.x, o.z)); this.je = jeKachel(orte.map(o => kachelNr(meta, o.x, o.z))); this.gebaut = new Set();
    this.mastGeo = mastGeometrie(); this.glasGeo = new THREE.BoxGeometry(0.22, 0.05, 0.4).translate(0, MAST_HOEHE - 0.08, ARM + 0.04);
    this.mastMat = texturieren(new THREE.MeshStandardMaterial({ color: 0x4b5054, roughness: 0.6, metalness: 0.5 }), SP.lack, 0.8, 0.6); this.glasMat = new THREE.MeshBasicMaterial();
    this.hofMat = new THREE.PointsMaterial({ map: hofTextur(), size: 2.6, sizeAttenuation: true, vertexColors: true, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending });
    this.kachel = { bauen: t => this.bauen(t.k), entladen: inhalt => this.entladen(inhalt) };
    this.fall = new Map();   // 0.99.28 Index → Zeitpunkt (s) des Umknickens (für die Fallbewegung)
  }
  bauen(k) {
    const ids = this.je.get(k); if (!ids) return null;
    const netz = (geo, mat) => { const m = new THREE.InstancedMesh(geo, mat, ids.length); this.scene.add(m); return m; };
    const mast = netz(this.mastGeo, this.mastMat), glas = netz(this.glasGeo, this.glasMat); mast.receiveShadow = true;
    const p = new Float32Array(ids.length * 3), f = new Float32Array(ids.length * 3), g = new THREE.BufferGeometry();
    const hofOrt = new THREE.BufferAttribute(p, 3), hofFarbe = new THREE.BufferAttribute(f, 3); hofFarbe.setUsage(THREE.DynamicDrawUsage);
    g.setAttribute('position', hofOrt); g.setAttribute('color', hofFarbe); g.setDrawRange(0, 0);   // tags nichts zeichnen, aber sichtbar bleiben: so wird das Programm schon beim Laden übersetzt
    const hof = new THREE.Points(g, this.hofMat); this.scene.add(hof);
    const e = { ids, mast, glas, hof, hofOrt, hofFarbe };
    if (this.liste.length) this.stellen(e);
    this.gebaut.add(e); return e;
  }
  entladen(e) {
    if (!e) return; this.gebaut.delete(e);
    this.scene.remove(e.mast, e.glas, e.hof); e.mast.dispose(); e.glas.dispose(); e.hof.geometry.dispose();
  }
  // Masten einer Kachel stellen (kaputte stehen schief), Farben zum aktuellen Stand
  stellen(e) {
    const M = new THREE.Matrix4(), Q = new THREE.Quaternion(), E = new THREE.Euler(0, 0, 0, 'YXZ'), P = new THREE.Vector3(), S = new THREE.Vector3(1, 1, 1);
    e.ids.forEach((i, n) => {
      const l = this.liste[i]; E.set(0, Math.atan2(l.nx, l.nz), l.kaputt && l.um === undefined ? (i % 2 ? 0.09 : -0.12) : 0); P.set(l.x, this.y[i] - 0.05, l.z);
      Q.setFromEuler(E);
      if (l.um !== undefined) {   // 0.99.28 umgeknickt: um die waagrechte Achse quer zur Fallrichtung kippen, der Fuß bleibt stehen
        const u = Math.min(1, (performance.now() / 1000 - (this.fall.get(i) ?? -1e9)) / UMKNICK_DAUER), wi = UMKNICK_WINKEL * u * u;
        Q.premultiply(_q.setFromAxisAngle(_a.set(Math.cos(l.um), 0, -Math.sin(l.um)), wi));
      }
      M.compose(P, Q, S); e.mast.setMatrixAt(n, M); e.glas.setMatrixAt(n, M);
      const kopf = new THREE.Vector3(0, MAST_HOEHE - 0.12, ARM + 0.04).applyMatrix4(M); e.hofOrt.setXYZ(n, kopf.x, kopf.y, kopf.z);
    });
    e.mast.instanceMatrix.needsUpdate = true; e.glas.instanceMatrix.needsUpdate = true; e.hofOrt.needsUpdate = true;
    e.mast.computeBoundingSphere(); e.glas.computeBoundingSphere(); e.hof.geometry.computeBoundingSphere(); e.hof.geometry.boundingSphere.radius += 3;
    this.farben(e, Math.max(0, this.faktor), this.t, true);
  }
  // 0.99.28 Laterne i ist umgeknickt (Zustand steht schon in this.liste): Kachel neu stellen und die Fallbewegung abspielen
  umgeknickt(i) { this.fall.set(i, performance.now() / 1000); this.fallend = true; }
  fallSchritt() {
    if (!this.fallend) return; const jetzt = performance.now() / 1000; let noch = false;
    for (const e of this.gebaut) { const offen = e.ids.some(i => jetzt - (this.fall.get(i) ?? -1e9) < UMKNICK_DAUER + 0.1); if (offen) { noch = true; this.stellen(e); } }
    this.fallend = noch;
  }
  setzen(zustaende) { this.liste = zustaende; this.faktor = -1; for (const e of this.gebaut) this.stellen(e); this.aktualisieren(0, 0); }
  farben(e, faktor, t, alles) {
    let neu = false;
    e.ids.forEach((i, n) => {
      const l = this.liste[i]; if (!alles && !(l.phase && faktor > 0)) return;
      const an = l.art === 'an' || l.art === 'flackert' ? faktor * flackern(t, l.phase) : 0;
      _c.setRGB(...l.rgb, THREE.SRGBColorSpace);
      e.hofFarbe.setXYZ(n, _c.r * an, _c.g * an, _c.b * an);
      e.glas.setColorAt(n, _c.multiplyScalar(an).lerp(l.kaputt || l.zerschossen ? GLAS_KAPUTT : GLAS_AUS, 1 - an)); neu = true;
    });
    if (neu) { e.hofFarbe.needsUpdate = true; e.glas.instanceColor.needsUpdate = true; }
    e.hof.geometry.setDrawRange(0, this.hofErlaubt && faktor > 0.01 ? e.ids.length : 0);
  }
  // jedes Bild: faktor 0 (Tag) … 1 (Nacht); neu geschrieben wird nur bei Änderung bzw. bei flackernden Laternen
  aktualisieren(faktor, t) {
    const alles = Math.abs(faktor - this.faktor) > 0.004 || (faktor === 0) !== (this.faktor === 0); if (alles) this.faktor = faktor;
    this.t = t; this.fallSchritt();
    for (const e of this.gebaut) this.farben(e, faktor, t, alles);
  }
  hofSichtbar() { for (const e of this.gebaut) if (e.hof.geometry.drawRange.count > 0) return true; return false; }
}

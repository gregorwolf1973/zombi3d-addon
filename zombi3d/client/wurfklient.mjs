// Würfe der werfenden Zombies (Server: server/wurf.mjs): 'wf' = Abwurf → kleines Geschoss (Stein oder Cola-Dose, selbst erzeugt, kein Modell nötig) fliegt dieselbe
// Parabel wie auf dem Server und dreht sich; 'wi' = Aufprall (Ort vom Server) → Staub/Funken und Ton. Ob es trifft, entscheidet nur der Server ('getroffen').
import * as THREE from 'three';
import { wurfSchritt } from '../gemeinsam/wurf.mjs';

const vonCm = v => v / 100;
const MAX_ZEIT = 6;   // s: Sicherung, falls ein Aufprall nie gemeldet wird

export class WurfKlient {
  // ort(x, z, ebene) → Bodenhöhe; effekte = Effekte; ton = () => Ton | null
  constructor(scene, { ort, effekte, ton }) {
    this.scene = scene; this.ort = ort; this.effekte = effekte; this.ton = ton; this.liste = [];
    const grau = new THREE.MeshLambertMaterial({ color: 0x77736a, flatShading: true });
    const rot = new THREE.MeshLambertMaterial({ color: 0xc8161d }), silber = new THREE.MeshLambertMaterial({ color: 0xcfd3d6 });
    this.steinGeo = new THREE.IcosahedronGeometry(0.15, 0).scale(1, 0.75, 0.9);
    this.steinMat = grau;
    this.dose = () => {   // Cola-Dose: roter Zylinder, silberner Deckel und Boden, weißes Band
      const g = new THREE.Group(), r = (rad, h, y, m) => { const c = new THREE.Mesh(new THREE.CylinderGeometry(rad, rad, h, 12), m); c.position.y = y; g.add(c); };
      r(0.033, 0.12, 0, rot); r(0.034, 0.012, 0.066, silber); r(0.034, 0.012, -0.066, silber); r(0.0345, 0.02, 0, new THREE.MeshLambertMaterial({ color: 0xf4f4f4 }));
      g.scale.setScalar(2); return g;   // Comic-Maßstab: doppelt so groß wie eine echte Dose, damit man sie fliegen sieht
    };
  }
  // m = [zombieId, art, x, y, z (cm), vx, vy, vz (cm/s), ebene]
  abwurf(m) {
    const [id, art, x, y, z, vx, vy, vz, eb] = m;
    const mesh = art === 1 ? this.dose() : new THREE.Mesh(this.steinGeo, this.steinMat);
    const w = { id, art, x: vonCm(x), y: vonCm(y), z: vonCm(z), vx: vonCm(vx), vy: vonCm(vy), vz: vonCm(vz), ebene: eb ?? 0, t: 0, mesh, dreh: [Math.random() * 12 - 6, Math.random() * 12 - 6, Math.random() * 12 - 6] };
    mesh.position.set(w.x, w.y, w.z); this.scene.add(mesh); this.liste.push(w); return w;
  }
  // m = [x, y, z (cm), art, trifft, ebene]: das nächste Geschoss gleicher Art verschwindet, Staub und Ton am Aufprallort
  aufprall(m) {
    const [cx, cy, cz, art, trifft, eb] = m, x = vonCm(cx), y = vonCm(cy), z = vonCm(cz);
    let best = -1, bd = Infinity;
    this.liste.forEach((w, i) => { if (w.art !== art) return; const d = (w.x - x) ** 2 + (w.z - z) ** 2 + (w.y - y) ** 2; if (d < bd) { bd = d; best = i; } });
    if (best >= 0) this.entfernen(best);
    const boden = y - this.ort(x, z, eb ?? 0) < 0.25;
    if (trifft) this.effekte.einschlag([x, y, z], [0, 0, 0], false);
    else this.effekte.einschlag([x, y, z], [0, 0, 0], boden);
    this.ton()?.spiele('einschlag', [x, y, z], trifft ? 0.5 : 0.35, art === 1 ? 2.2 : 1.5);
  }
  entfernen(i) { const w = this.liste[i]; this.scene.remove(w.mesh); if (w.art === 1) w.mesh.traverse(o => { if (o.isMesh) o.geometry.dispose(); }); this.liste.splice(i, 1); }
  aktualisieren(dt) {
    for (let i = this.liste.length - 1; i >= 0; i--) {
      const w = this.liste[i]; w.t += dt;
      if (w.t > MAX_ZEIT) { this.entfernen(i); continue; }
      wurfSchritt(w, dt);
      w.mesh.position.set(w.x, w.y, w.z); w.mesh.rotation.x += w.dreh[0] * dt; w.mesh.rotation.y += w.dreh[1] * dt; w.mesh.rotation.z += w.dreh[2] * dt;
      if (w.y < this.ort(w.x, w.z, w.ebene) - 0.5) this.entfernen(i);   // unter dem Boden: der Aufprall kam schon oder ging verloren
    }
  }
}

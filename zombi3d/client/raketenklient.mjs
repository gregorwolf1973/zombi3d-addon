// 0.73.0 Fliegende Panzerabwehr-Geschosse (Nachricht 'rk': Mündung, Einschlag in cm, Flugzeit ms): Geschoss mit Rauchfahne; die Explosion kommt als 'bum'.
import * as THREE from 'three';

export class RaketenKlient {
  // k: { netz, scene, sfx, effekte, waffen: () => WaffenKlient }
  constructor(k) {
    Object.assign(this, k); this.liste = []; this.gezaehlt = 0;
    const geo = new THREE.CylinderGeometry(0.06, 0.09, 0.55, 8).rotateX(Math.PI / 2), mat = new THREE.MeshLambertMaterial({ color: 0x4a5236 });
    const glut = new THREE.SphereGeometry(0.13, 8, 6), glutMat = new THREE.MeshBasicMaterial({ color: 0xffb040 });
    this.bauen = () => { const g = new THREE.Group(), f = new THREE.Mesh(glut, glutMat); f.position.z = -0.36; g.add(new THREE.Mesh(geo, mat), f); return g; };
    this.netz.ereignis.rk = m => this.start(m);
  }
  start(m) {
    const a = new THREE.Vector3(m[0] / 100, m[1] / 100, m[2] / 100), b = new THREE.Vector3(m[3] / 100, m[4] / 100, m[5] / 100), g = this.bauen();
    if (m[7]) g.scale.setScalar(3.5);   // 0.88.0 Artillerierakete: groß
    g.position.copy(a); g.lookAt(b); this.scene.add(g); this.liste.push({ g, a, b, t: 0, dauer: Math.max(0.05, m[6] / 1000), rauch: 0, bogen: (m[7] ?? 0), alt: a.clone() }); this.gezaehlt++;   // 0.88.0 bogen: Scheitelhöhe m (Raketenartillerie)
    const rueck = a.clone().lerp(b, Math.min(1, -1.2 / (a.distanceTo(b) || 1)));   // Rückstrahl hinter dem Rohr
    this.sfx.muendungsblitz(a, 0.7, 10); this.effekte?.staub?.ausstossen(rueck.x, rueck.y, rueck.z, 14, { streu: 0.9, auf: 0.4, leben: 1.2 });
    this.waffen()?.schussTon('rpg7', a, 0.9, false, false);
  }
  aktualisieren(dt) {
    for (let i = this.liste.length - 1; i >= 0; i--) {
      const r = this.liste[i]; r.t += dt;
      if (r.t >= r.dauer) { r.g.removeFromParent(); this.liste.splice(i, 1); continue; }
      const u = r.t / r.dauer; r.alt.copy(r.g.position); r.g.position.lerpVectors(r.a, r.b, u);
      if (r.bogen) { r.g.position.y += 4 * r.bogen * u * (1 - u); r.g.lookAt(r.g.position.clone().multiplyScalar(2).sub(r.alt)); }
      if ((r.rauch -= dt) <= 0) { r.rauch = 0.035; const p = r.g.position; if (r.bogen) { r.rauch = 0.05; if (!this.feuer?.()?.fahne(p.x, p.y, p.z, false, true)) this.effekte?.staub?.ausstossen(p.x, p.y, p.z, 5, { streu: 0.8, auf: 0.4, leben: 3.5 }); } else if (this.rauch?.()) this.rauch().pool.spur(p.x, p.y, p.z, 1, 2.2); else this.effekte?.staub?.ausstossen(p.x, p.y, p.z, 2, { streu: 0.25, auf: 0.25, leben: 1.1 }); }   // Raketenartillerie: dicke, lange Spur
    }
  }
}

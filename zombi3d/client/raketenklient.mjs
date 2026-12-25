// 0.73.0 Fliegende Panzerabwehr-Geschosse (Nachricht 'rk': Mündung, Einschlag in cm, Flugzeit ms): Geschoss mit Rauchfahne; die Explosion kommt als 'bum'.
import * as THREE from 'three';
import { DunstStreifen, abschussWolke } from './dunststreifen.mjs';
import { ART } from './rauchpool.mjs';

export class RaketenKlient {
  // k: { netz, scene, sfx, effekte, waffen: () => WaffenKlient, kamera: () => Ort, boden: (x, z) => Höhe }
  constructor(k) {
    Object.assign(this, k); this.liste = []; this.streifen = []; this.gezaehlt = 0;
    // 11.12. rund: Drehkörper mit abgerundeter Spitze (vorn = +z)
    const geo = new THREE.LatheGeometry([[0, -0.275], [0.09, -0.275], [0.085, -0.1], [0.062, 0.14], [0.052, 0.21], [0.034, 0.256], [0, 0.275]].map(([r, y]) => new THREE.Vector2(r, y)), 24).rotateX(Math.PI / 2), mat = new THREE.MeshLambertMaterial({ color: 0x4a5236 });
    const glut = new THREE.SphereGeometry(0.13, 16, 12), glutMat = new THREE.MeshBasicMaterial({ color: 0xffb040 });
    this.bauen = () => { const g = new THREE.Group(), f = new THREE.Mesh(glut, glutMat); f.position.z = -0.36; g.add(new THREE.Mesh(geo, mat), f); return g; };
    // 25.12. Flammenschweif des Treibsatzes: man sieht das Geschoss auch quer zur Flugbahn und aus der Ferne
    const schweif = new THREE.ConeGeometry(0.11, 1.7, 10, 1, true).rotateX(-Math.PI / 2).translate(0, 0, -1.2), schweifMat = new THREE.MeshBasicMaterial({ color: 0xff9a3a, transparent: true, opacity: 0.75, blending: THREE.AdditiveBlending, depthWrite: false });
    this.brennt = g => { const f = new THREE.Mesh(schweif, schweifMat); f.name = 'schweif'; g.add(f); g.children[1].scale.setScalar(1.5); };
    this.netz.ereignis.rk = m => this.start(m);
  }
  start(m) {
    const a = new THREE.Vector3(m[0] / 100, m[1] / 100, m[2] / 100), b = new THREE.Vector3(m[3] / 100, m[4] / 100, m[5] / 100), g = this.bauen();
    if (m[7]) g.scale.setScalar(3.5);   // 0.88.0 Artillerierakete: groß
    const klein = !!m[10];   // 21.12. 40-mm-Granate (GL40): kleines Geschoss, kein Rückstoßstaub eines Raketenwerfers, dumpfer leiser Abschuss
    if (klein) g.scale.setScalar(0.3); const pzf = !klein && !m[7]; if (pzf) this.brennt(g);   // Panzerfaust 3, RPG-7 und die anderen Panzerabwehrraketen
    g.position.copy(a); g.lookAt(b); this.scene.add(g); this.liste.push({ g, a, b, t: 0, dauer: Math.max(0.05, m[6] / 1000), rauch: 0, bogen: (m[7] ?? 0), flach: (m[8] ?? 0) / 100, blind: !!m[9], alt: a.clone(), dunst: pzf ? new DunstStreifen(this.scene) : null }); this.gezaehlt++;   // 0.88.0 bogen: Scheitelhöhe m (Raketenartillerie)
    const rueck = a.clone().lerp(b, Math.min(1, -1.2 / (a.distanceTo(b) || 1)));   // Rückstrahl hinter dem Rohr
    this.sfx.muendungsblitz(a, klein ? 0.35 : 0.7, klein ? 4 : 10); const pool = pzf ? this.rauch?.()?.pool : null, kam = this.kamera?.(); if (pool?.neu) { const d = b.clone().sub(a).normalize(), y = this.boden?.(a.x, a.z); abschussWolke(pool, ART, a, d, Number.isFinite(y) ? Math.min(y, a.y) : a.y - 1.4, !!kam && kam.distanceTo(a) < 2.5); }
    if (!klein) this.effekte?.staub?.ausstossen(rueck.x, rueck.y, rueck.z, 14, { streu: 0.9, auf: 0.4, leben: 1.2 });
    this.waffen()?.schussTon(klein ? 'gl40' : 'rpg7', a, klein ? 0.7 : 2, false, false);   // 25.12. Panzerfaust und RPG: Abschuss vorher 0,9
  }
  aktualisieren(dt) {
    const kam = this.kamera?.(); if (kam) for (let i = this.streifen.length - 1; i >= 0; i--) if (!this.streifen[i].schritt(dt, kam)) { this.streifen[i].weg(); this.streifen.splice(i, 1); }
    for (let i = this.liste.length - 1; i >= 0; i--) {
      const r = this.liste[i]; r.t += dt;
      if (r.t >= r.dauer) { if (r.dunst) { r.dunst.weiter(r.b); r.dunst.ende = true; this.streifen.push(r.dunst); } if (r.blind) this.effekte?.staub?.ausstossen(r.b.x, r.b.y, r.b.z, 18, { streu: 0.7, auf: 0.5, leben: 1.6 }); r.g.removeFromParent();   /* 20.12. Blindgänger: nur Erd-/Staubwolke am Aufschlag */  this.liste.splice(i, 1); continue; }
      const u = r.t / r.dauer; r.alt.copy(r.g.position); r.g.position.lerpVectors(r.a, r.b, u);
      if (r.flach) { r.g.position.y += 4 * r.flach * u * (1 - u); r.g.lookAt(r.g.position.clone().multiplyScalar(2).sub(r.alt)); }
      if (r.bogen) { r.g.position.y += 4 * r.bogen * u * (1 - u); r.g.lookAt(r.g.position.clone().multiplyScalar(2).sub(r.alt)); }
      if (r.dunst) { r.dunst.weiter(r.g.position); if (kam) r.dunst.schritt(dt, kam); const s = r.g.getObjectByName('schweif'); if (s) s.scale.set(1, 1, 0.75 + 0.5 * Math.random()); continue; }
      if ((r.rauch -= dt) <= 0) { r.rauch = 0.035; const p = r.g.position; if (r.bogen) { r.rauch = 0.05; if (!this.feuer?.()?.fahne(p.x, p.y, p.z, false, true)) this.effekte?.staub?.ausstossen(p.x, p.y, p.z, 5, { streu: 0.8, auf: 0.4, leben: 3.5 }); } else if (this.rauch?.()) this.rauch().pool.spur(p.x, p.y, p.z, 1, 2.2); else this.effekte?.staub?.ausstossen(p.x, p.y, p.z, 2, { streu: 0.25, auf: 0.25, leben: 1.1 }); }   // Raketenartillerie: dicke, lange Spur
    }
  }
}

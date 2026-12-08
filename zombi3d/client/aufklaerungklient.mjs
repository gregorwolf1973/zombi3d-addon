// 0.80.0 Feindliche Aufklärungsdrohne (server/aufklaerung.mjs) im Bild: kleine Starrflügeldrohne mit Schubpropeller, zwischen den Nachrichten 'ad' (5 je s)
// geglättet, dazu leises Brummen aus ihrer Richtung (Lautstärke nach Entfernung). Abgeschossene trudeln mit Rauchfahne herunter.
import * as THREE from 'three';

const HOER_WEITE = 220;   // m: weiter weg brummt nichts (Pegel dort ohnehin ~0)

function flieger() {
  const g = new THREE.Group(), grau = new THREE.MeshLambertMaterial({ color: 0x8b8f86 }), dunkel = new THREE.MeshLambertMaterial({ color: 0x3b3d38 });
  const teil = (geo, mat, x = 0, y = 0, z = 0) => { const m = new THREE.Mesh(geo, mat); m.position.set(x, y, z); g.add(m); return m; };
  teil(new THREE.CylinderGeometry(0.13, 0.09, 1.9, 10).rotateX(Math.PI / 2), grau);                  // Rumpf (Spitze vorn = +z)
  teil(new THREE.SphereGeometry(0.13, 10, 8), dunkel, 0, -0.06, 0.85);                                 // Kamerakuppel
  teil(new THREE.BoxGeometry(3.1, 0.04, 0.34), grau, 0, 0.08, 0.15);                                  // Flügel
  teil(new THREE.BoxGeometry(0.03, 0.42, 0.3), grau, 0.42, 0.12, -0.85); teil(new THREE.BoxGeometry(0.03, 0.42, 0.3), grau, -0.42, 0.12, -0.85);   // Leitwerk
  teil(new THREE.BoxGeometry(0.9, 0.03, 0.2), grau, 0, 0.32, -0.85);
  const prop = teil(new THREE.BoxGeometry(0.62, 0.05, 0.02), dunkel, 0, 0, -0.98); g.userData.prop = prop;
  g.scale.setScalar(1.25); return g;
}

export class AufklaerungKlient {
  // k: { netz, scene, effekte?, rauch? (client/rauch.mjs), kamera: () => Kamera }
  constructor(k) {
    Object.assign(this, k); this.liste = new Map();
    this.netz.ereignis.ad = l => this.stand(l);
  }
  stand(l) {
    const da = new Set();
    for (const [nr, x, y, z, kurs, faellt] of l) {
      da.add(nr); let d = this.liste.get(nr);
      if (!d) { d = { o: flieger(), p: new THREE.Vector3(x / 100, y / 100, z / 100), kurs: kurs / 100 }; d.ziel = d.p.clone(); this.scene.add(d.o); this.liste.set(nr, d); }
      d.ziel.set(x / 100, y / 100, z / 100); d.zielKurs = kurs / 100; d.faellt = !!faellt;
    }
    for (const [nr, d] of this.liste) if (!da.has(nr)) { this.scene.remove(d.o); this.tonAus(d); this.liste.delete(nr); }
  }
  aktualisieren(dt) {
    const kam = this.kamera?.();
    for (const d of this.liste.values()) {
      d.p.lerp(d.ziel, Math.min(1, dt * 5)); let dk = (d.zielKurs ?? d.kurs) - d.kurs; dk = Math.atan2(Math.sin(dk), Math.cos(dk)); d.kurs += dk * Math.min(1, dt * 4);
      d.o.position.copy(d.p); d.o.rotation.set(d.faellt ? 0.6 : 0, d.kurs, d.faellt ? Math.sin(performance.now() / 120) * 0.8 : -dk * 2);
      d.o.userData.prop.rotation.z += dt * 60;
      if (d.faellt && this.rauch && Math.random() < dt * 20) this.rauch.pool.neu(3, d.p.x, d.p.y, d.p.z, 0, 0.3, 0, 0.3, 1.4, 0.7, 2.5, 0, 0.3);   // Ruß
      // 0.95.0 Gregor (Dauerbrummen): Brummen nur in Hörweite – sonst Oszillatoren aus (vorher liefen sie immer, direkt am Lautsprecher)
      if (kam) { const e = kam.position.distanceTo(d.p); if (e > HOER_WEITE) { if (d.ton) this.tonAus(d); } else { if (!d.ton) this.tonAn(d); if (d.ton) d.ton.g.gain.setTargetAtTime(Math.min(0.03, 1.4 / (e * e * 0.02 + 40)), d.ton.k.currentTime, 0.3); } }
    }
  }
  tonAn(d) {
    try {
      const t = this.ton?.(); if (!t?.bereit) return; const k = t.listener.context;   // 0.95.0 über den Haupt-Ton
      const o = k.createOscillator(), o2 = k.createOscillator(), f = k.createBiquadFilter(), g = k.createGain();
      o.type = 'sawtooth'; o.frequency.value = 118; o2.type = 'square'; o2.frequency.value = 236; f.type = 'lowpass'; f.frequency.value = 600; g.gain.value = 0;   // 0.85.4 Oktave statt 121 Hz: gleichmäßiges Motorbrummen ohne Schwebung („whui whui“)
      o.connect(f); o2.connect(f); f.connect(g).connect(t.listener.getInput()); o.start(); o2.start(); d.ton = { o, o2, g, k };
    } catch { /* ohne Ton */ }
  }
  tonAus(d) { try { d.ton?.o.stop(); d.ton?.o2.stop(); d.ton?.g.disconnect(); } catch { /* schon aus */ } d.ton = null; }
}

// Vorfeldbeleuchtung (server/leuchtkugel.mjs): Leuchtkugel steigt von der Stellung auf, hängt in 80 m Höhe über dem Feind und sinkt brennend. Sparsam: kein eigenes
// Licht in der Szene (das kostete Bildrate und ein Neuübersetzen aller Materialien) – solange die Kamera im Lichtkreis ist, wird die Nacht aufgehellt
// (TagNacht.leucht 0…1 → „helle Nacht“, gemeinsam/tageszeit.mjs), dazu die gleißende Kugel am Himmel.
import * as THREE from 'three';
import { vonCm } from '../gemeinsam/regeln.mjs';

export const LK = { hoehe: 80, sinken: 1.6, radius: 90, weich: 1.7, ein: 0.6, aus: 4, groesse: 16 };

function scheinBild() {
  const c = document.createElement('canvas'); c.width = c.height = 128; const g = c.getContext('2d'), v = g.createRadialGradient(64, 64, 0, 64, 64, 64);
  v.addColorStop(0, 'rgba(255,255,255,1)'); v.addColorStop(0.12, 'rgba(255,250,225,0.95)'); v.addColorStop(0.35, 'rgba(255,235,170,0.35)'); v.addColorStop(1, 'rgba(255,220,140,0)');
  g.fillStyle = v; g.fillRect(0, 0, 128, 128); const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return t;
}

export class LeuchtKugeln {
  // boden(x, z) → Geländehöhe; tagNacht: TagNacht (bekommt .leucht); kamera(): die Kamera
  constructor({ netz, scene, boden, tagNacht, kamera, rauch = null }) {
    this.rauch = rauch;   // () → Rauch (client/rauch.mjs) für die Rauchspur, sobald es ihn gibt
    this.scene = scene; this.boden = boden; this.tagNacht = tagNacht; this.kamera = kamera; this.liste = []; this.bild = null; this.hell = 0;
    netz.ereignis.lk = m => this.start(m);
  }
  start([nr, vx, vz, x, z, steig, dauer]) {
    if (this.liste.some(k => k.nr === nr)) return;
    const mat = new THREE.SpriteMaterial({ map: (this.bild ??= scheinBild()), blending: THREE.AdditiveBlending, depthWrite: false, fog: false, toneMapped: false, transparent: true });
    const sp = new THREE.Sprite(mat); sp.renderOrder = 20; sp.frustumCulled = false; this.scene.add(sp);
    const k = { nr, vx: vonCm(vx), vz: vonCm(vz), x: vonCm(x), z: vonCm(z), steig: steig / 10, steig0: Math.max(steig / 10, 0.01), rest: dauer / 10, dauer: dauer / 10, sp, phase: Math.random() * 10 };
    k.y0 = this.boden(k.vx, k.vz) + 1.5; k.y1 = this.boden(k.x, k.z) + LK.hoehe; this.liste.push(k);
  }
  // Helligkeit einer Kugel für den Betrachter (0…1)
  staerke(k, kx, kz) {
    if (k.steig > 0) return 0;
    const d = Math.hypot(k.x - kx, k.z - kz), ort = d <= LK.radius ? 1 : Math.max(0, 1 - (d - LK.radius) / (LK.radius * (LK.weich - 1)));
    return ort * Math.min(1, (k.dauer - k.rest) / LK.ein, k.rest / LK.aus);
  }
  aktualisieren(dt) {
    let hell = 0; const kam = this.kamera?.().position;
    for (const k of [...this.liste]) {
      let x, y, z, f;
      if (k.steig > 0) { k.steig -= dt; const t = 1 - Math.max(0, k.steig) / k.steig0, e = 1 - (1 - t) * (1 - t); x = k.vx + (k.x - k.vx) * t; z = k.vz + (k.z - k.vz) * t; y = k.y0 + (k.y1 - k.y0) * e; f = 0.25; }
      else { k.rest -= dt; k.phase += dt; const s = k.dauer - k.rest; x = k.x + Math.sin(k.phase * 0.4) * 2 + s * 0.5; z = k.z + Math.cos(k.phase * 0.31) * 2; y = k.y1 - s * LK.sinken; f = (0.85 + 0.15 * Math.sin(k.phase * 23)) * Math.min(1, k.rest / LK.aus + 0.15); }
      if (k.steig <= 0 && k.rest <= 0) { this.scene.remove(k.sp); k.sp.material.dispose(); this.liste.splice(this.liste.indexOf(k), 1); continue; }
      if ((k.spur = (k.spur ?? 0) - dt) <= 0) { k.spur = k.steig > 0 ? 0.07 : 0.3; this.rauch?.()?.pool.spur(x, y + (k.steig > 0 ? 0 : 1.5), z, k.steig > 0 ? 1.3 : 2.2, k.steig > 0 ? 4 : 6); }   // Rauchspur im Aufstieg, dünne Fahne über der brennenden Kugel
      k.sp.position.set(x, y, z); k.sp.scale.setScalar(LK.groesse * f); k.sp.material.opacity = Math.min(1, f + 0.2);
      if (kam) hell = Math.max(hell, this.staerke(k, kam.x, kam.z));
    }
    if (this.tagNacht && Math.abs(hell - this.hell) > 0.01) { this.hell = hell; this.tagNacht.leucht = hell; this.tagNacht.letzte = -1e9; }
    else if (this.tagNacht && !this.liste.length && this.hell) { this.hell = 0; this.tagNacht.leucht = 0; this.tagNacht.letzte = -1e9; }
  }
}

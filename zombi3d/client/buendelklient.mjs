// Ausrüstungsbündel im Client (server/buendel.mjs): Seesack am Boden, eigene mit gelbem Ring und in der Eckkarte; E bzw. Handy-Knopf holt die Ausrüstung zurück.
import * as THREE from 'three';
import { buendelErreichbar } from '../gemeinsam/buendel.mjs';
import { vonCm } from '../gemeinsam/regeln.mjs';

let teile = null;
function bauteile() {
  const stoff = (color, glimm = 0.12) => new THREE.MeshStandardMaterial({ color, roughness: 0.9, emissive: color, emissiveIntensity: glimm });
  return {
    sack: new THREE.CapsuleGeometry(0.2, 0.42, 4, 10).rotateZ(Math.PI / 2), gurt: new THREE.TorusGeometry(0.206, 0.025, 6, 18).rotateY(Math.PI / 2),
    tasche: new THREE.BoxGeometry(0.26, 0.13, 0.12), griff: new THREE.TorusGeometry(0.13, 0.018, 6, 14, Math.PI), ring: new THREE.RingGeometry(0.55, 0.64, 32).rotateX(-Math.PI / 2),
    oliv: stoff(0x56673a), dunkel: stoff(0x37422a), orange: stoff(0xe8962a, 0.35),
    ringEigen: new THREE.MeshBasicMaterial({ color: 0xffd34d, transparent: true, opacity: 0.85, depthWrite: false }),
    ringFremd: new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.35, depthWrite: false }),
  };
}
function modell(eigen, dreh) {
  const t = (teile ??= bauteile()), g = new THREE.Group(), m = (geo, mat, x, y, z) => { const o = new THREE.Mesh(geo, mat); o.position.set(x, y, z); g.add(o); return o; };
  m(t.sack, t.oliv, 0, 0.18, 0).scale.set(1, 0.9, 1);
  for (const x of [-0.17, 0.17]) m(t.gurt, t.orange, x, 0.18, 0).scale.set(1, 0.9, 1);
  m(t.tasche, t.dunkel, 0, 0.16, 0.2); m(t.griff, t.orange, 0, 0.35, 0);
  const sack = new THREE.Group(); sack.add(...g.children); sack.rotation.y = dreh; g.add(sack);
  const r = m(t.ring, eigen ? t.ringEigen : t.ringFremd, 0, 0.04, 0); r.renderOrder = 3;
  return g;
}

export class BuendelKlient {
  constructor({ netz, scene, gelaende, kollision }) {
    this.netz = netz; this.scene = scene; this.gelaende = gelaende; this.kollision = kollision; this.liste = new Map();
    netz.ereignis.buendel = l => this.setzen(l);
  }
  get meinName() { return this.netz.raum?.state?.spieler?.get(this.netz.id)?.name ?? ''; }
  meins(b) { return b.name.toLowerCase() === this.meinName.toLowerCase(); }
  setzen(zeilen) {
    const da = new Set();
    for (const [id, name, cx, cz, e, n] of zeilen) {
      da.add(id);
      let b = this.liste.get(id); if (b) { b.n = n; continue; }
      b = { id, name, x: vonCm(cx), z: vonCm(cz), e, n };
      b.obj = modell(this.meins(b), (id * 2.4) % (Math.PI * 2)); b.obj.position.set(b.x, this.gelaende.hoeheAn(b.x, b.z, e), b.z); this.scene.add(b.obj);
      this.liste.set(id, b);
    }
    for (const [id, b] of this.liste) if (!da.has(id)) { b.obj.removeFromParent(); this.liste.delete(id); }
  }
  // nächstes Bündel in Reichweite der Figur v ({ x, z, ebene }) oder null
  naechstes(v) {
    let best = null, bd = Infinity;
    for (const b of this.liste.values()) { const d = Math.hypot(b.x - v.x, b.z - v.z); if (d < bd && buendelErreichbar(this.kollision, b, v.x, v.z, v.ebene ?? 0)) { bd = d; best = b; } }
    return best;
  }
  eigene() { return [...this.liste.values()].filter(b => this.meins(b)); }
  hinweis(b) { return this.meins(b) ? 'E: Deine Ausrüstung zurückholen' : `E: Ausrüstung von ${b.name} aufnehmen`; }
  nehmen(b) { this.netz.senden2('buendel', b.id); }
}

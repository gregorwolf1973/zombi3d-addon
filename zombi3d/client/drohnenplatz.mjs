// Drohnenplatz am Schießstand (Paket 3, gemeinsam/drohnenplatz.mjs, server/stationen.mjs): Tafel „Drohnen“, Start- und Landefeld mit „H“ und der Torparcours –
// orange Ringe auf schlanken Masten mit Nummer. Während der eigenen Parcoursübung leuchtet das nächste Tor grün, geschaffte werden grau.
// Zielfahrzeuge zeichnet client/dummy.mjs. Höhe über gelaende.terrainAn.
import * as THREE from 'three';
import { canvasTex, zeilen, tafel } from './stationen.mjs';
import { englisch } from './uebersetzung.mjs';

const FARBE = { tor: 0xff7a1a, naechstes: 0x2ee06a, geschafft: 0x8a8f94 };

export class DpPlatz {
  constructor({ scene, gelaende }) { this.scene = scene; this.gelaende = gelaende; this.gruppe = null; this.ringe = []; this.stand = null; this.t = 0; }
  y(x, z) { return this.gelaende.terrainAn ? this.gelaende.terrainAn(x, z) : this.gelaende.hoeheAn(x, z, 0); }
  setzen(dp) {
    this.entfernen(); if (!dp?.tafel) return;
    const g = this.gruppe = new THREE.Group(); g.name = 'drohnenplatz'; this.scene.add(g);
    // Tafel der Station
    const T = dp.tafel, tt = tafel(canvasTex(512, 320, (x, b, h) => { x.fillStyle = '#1d3448'; x.fillRect(0, 0, b, h);
      zeilen(x, b, englisch ? [['DRONES', 60, '#f2f2ea'], ['FPV · Reconnaissance', 34, '#f2f2ea'], ['Instructor: MSG Brandl', 26, '#c8dcef'], ['E – lessons', 30, '#ffd66b']] : [['DROHNEN', 60, '#f2f2ea'], ['FPV · Aufklärung', 34, '#f2f2ea'], ['Ausbilder: HptFw Brandl', 26, '#c8dcef'], ['E – Lektionen', 30, '#ffd66b']]); }), 1.6, 1.0, 0.9);
    tt.position.set(T.x, this.y(T.x, T.z), T.z); tt.rotation.y = T.w; g.add(tt);
    // Start- und Landefeld: Gummimatte mit „H“ im Kreis
    const F = dp.feld, matte = new THREE.Mesh(new THREE.PlaneGeometry(F.r * 2, F.r * 2).rotateX(-Math.PI / 2), new THREE.MeshStandardMaterial({ roughness: 0.95, map: canvasTex(256, 256, (x, b) => {
      x.fillStyle = '#2b2f33'; x.fillRect(0, 0, b, b); x.strokeStyle = '#f4f2ea'; x.lineWidth = 12; x.beginPath(); x.arc(b / 2, b / 2, b * 0.4, 0, Math.PI * 2); x.stroke();
      x.fillStyle = '#f4f2ea'; x.font = `bold ${b * 0.5}px sans-serif`; x.textAlign = 'center'; x.textBaseline = 'middle'; x.fillText('H', b / 2, b / 2 + 6); }) }));
    matte.position.set(F.x, this.y(F.x, F.z) + 0.03, F.z); matte.rotation.y = T.w; matte.receiveShadow = true; g.add(matte);
    // Tore: Ring auf einem Mast, Nummernschild am Mast (zum vorigen Tor hin)
    const mast = new THREE.MeshStandardMaterial({ color: 0x6d7378, roughness: 0.6, metalness: 0.4 }), ringG = new THREE.TorusGeometry(1, 0.06, 8, 40);
    this.ringe = dp.tore.map(t => {
      const boden = this.y(t.x, t.z), m = new THREE.MeshStandardMaterial({ color: FARBE.tor, emissive: FARBE.tor, emissiveIntensity: 0.35, roughness: 0.5 });
      const ring = new THREE.Mesh(ringG, m); ring.scale.setScalar(t.r); ring.position.set(t.x, boden + t.h, t.z); ring.rotation.y = t.w; ring.castShadow = true; g.add(ring);
      const hoehe = t.h - t.r, p = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.07, hoehe, 6), mast); p.position.set(t.x, boden + hoehe / 2, t.z); p.castShadow = true; g.add(p);
      const nr = new THREE.Mesh(new THREE.PlaneGeometry(0.45, 0.45), new THREE.MeshStandardMaterial({ map: canvasTex(64, 64, (x, b) => { x.fillStyle = '#f4f2ea'; x.fillRect(0, 0, b, b); x.fillStyle = '#1b1b1b'; x.font = 'bold 44px sans-serif'; x.textAlign = 'center'; x.textBaseline = 'middle'; x.fillText(String(t.i + 1), b / 2, b / 2 + 3); }), side: THREE.DoubleSide }));
      nr.position.set(t.x, boden + Math.min(1.6, hoehe * 0.8), t.z); nr.rotation.y = t.w; g.add(nr);
      return m;
    });
    this.markieren(null);
  }
  // Parcoursstand der eigenen Übung: naechstes = Index des nächsten Tors oder null (keine Übung)
  markieren(naechstes) {
    if (naechstes === this.stand) return; this.stand = naechstes;
    this.ringe.forEach((m, i) => { const f = naechstes == null ? FARBE.tor : i < naechstes ? FARBE.geschafft : i === naechstes ? FARBE.naechstes : FARBE.tor; m.color.setHex(f); m.emissive.setHex(f); m.emissiveIntensity = i === naechstes ? 0.9 : 0.35; });
  }
  aktualisieren(dt) { this.t += dt; }
  entfernen() { if (this.gruppe) { this.scene.remove(this.gruppe); this.gruppe = null; this.ringe = []; this.stand = null; } }
}

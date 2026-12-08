// Sprechblasen (0.51.9): kurzer Text über dem Kopf eines Rufenden (Soldat, Mensch; gemeinsam/stimmen.mjs), steigt leicht und blendet nach DAUER s aus.
import * as THREE from 'three';

const DAUER = 2.8, AUS = 0.6, MAX = 5, BREITE = 512, HOCH = 112;
export class Sprechblasen {
  constructor(scene) { this.scene = scene; this.liste = []; }
  zeige(text, [x, y, z]) {
    while (this.liste.length >= MAX) this.weg(this.liste[0]);
    const c = document.createElement('canvas'); c.width = BREITE; c.height = HOCH;
    const g = c.getContext('2d'); g.font = '600 46px system-ui, sans-serif';
    const b = Math.min(BREITE - 8, g.measureText(text).width + 44), x0 = (BREITE - b) / 2;
    g.fillStyle = 'rgba(15, 18, 24, 0.78)'; g.beginPath(); g.roundRect(x0, 8, b, HOCH - 30, 22); g.fill();
    g.beginPath(); g.moveTo(BREITE / 2 - 14, HOCH - 23); g.lineTo(BREITE / 2, HOCH - 4); g.lineTo(BREITE / 2 + 14, HOCH - 23); g.fill();   // Spitze zum Kopf
    g.fillStyle = '#fff'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(text, BREITE / 2, 8 + (HOCH - 30) / 2 + 2, BREITE - 30);
    const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace;
    const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: t, transparent: true, depthWrite: false }));
    s.scale.set(3.2, 3.2 * HOCH / BREITE, 1); s.position.set(x, y, z); s.renderOrder = 20; this.scene.add(s);
    this.liste.push({ s, t: 0, y });
  }
  weg(e) { this.scene.remove(e.s); e.s.material.map.dispose(); e.s.material.dispose(); this.liste.splice(this.liste.indexOf(e), 1); }
  aktualisieren(dt) {
    for (const e of [...this.liste]) {
      e.t += dt; if (e.t >= DAUER) { this.weg(e); continue; }
      e.s.position.y = e.y + e.t * 0.12; e.s.material.opacity = Math.min(1, (DAUER - e.t) / AUS);
    }
  }
}

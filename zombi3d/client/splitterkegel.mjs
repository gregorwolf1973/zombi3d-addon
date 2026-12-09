// Paket 4 (Gregor 7.12., Vorlage Foto der 30-mm-Airburst-Munition KETF): Splitterkegel des Airburst – helle, weißgelbe Strahlen, die in ≈ 0,08 s vom Zerlegepunkt
// nach vorn schießen und in ≈ 0,2 s verlöschen. Ein festes LineSegments-Netz (additiv, Farbe = Helligkeit), von Anfang an in der Szene (kein Shader-Neubau).
import * as THREE from 'three';

export const STRAHLEN = 120, KEGEL = 0.6, WACHS = 0.08, DAUER = 0.22;   // Strahlen gesamt, halber Öffnungswinkel (rad), Wachs- und Lebenszeit (s)

export class SplitterKegel {
  constructor(scene) {
    this.pos = new Float32Array(STRAHLEN * 6); this.farbe = new Float32Array(STRAHLEN * 6);
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(this.pos, 3)); g.setAttribute('color', new THREE.BufferAttribute(this.farbe, 3));
    this.netz = new THREE.LineSegments(g, new THREE.LineBasicMaterial({ vertexColors: true, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false }));
    this.netz.frustumCulled = false; this.netz.visible = false; scene.add(this.netz);
    this.s = Array.from({ length: STRAHLEN }, () => ({ t: 9, p: [0, 0, 0], d: [0, 0, 0], l: 0 })); this.k = 0; this.aktiv = 0;
  }
  // p: Zerlegepunkt, d: Flugrichtung (Einheitsvektor), n: Zahl der Strahlen; liefert die Strahlrichtungen (für Staub am Boden)
  zerlegen(p, d, n = 40, zufall = Math.random) {
    const u = Math.abs(d[1]) < 0.9 ? [0, 1, 0] : [1, 0, 0], a = norm(kreuz(d, u)), b = kreuz(d, a), aus = [];
    for (let i = 0; i < n; i++) {
      const w = zufall() * Math.PI * 2, o = KEGEL * Math.sqrt(zufall()), c = Math.cos(o), s = Math.sin(o);
      const r = [0, 1, 2].map(j => d[j] * c + (a[j] * Math.cos(w) + b[j] * Math.sin(w)) * s), q = this.s[this.k++ % STRAHLEN];
      q.t = 0; q.p = [p[0], p[1], p[2]]; q.d = r; q.l = 5 + zufall() * 9; aus.push(r);
    }
    this.aktiv = DAUER; this.netz.visible = true; return aus;
  }
  // Handgranate (Gregor 8.12.): dieselben Strahlen rundum statt im Kegel – Halbkugel über dem Boden, kürzer (≈ 3–7 m)
  rundum(p, n = 40, zufall = Math.random) {
    for (let i = 0; i < n; i++) {
      const w = zufall() * Math.PI * 2, y = zufall() * 0.95, h = Math.sqrt(1 - y * y), q = this.s[this.k++ % STRAHLEN];
      q.t = 0; q.p = [p[0], p[1], p[2]]; q.d = [Math.cos(w) * h, y, Math.sin(w) * h]; q.l = 3 + zufall() * 4;
    }
    this.aktiv = DAUER; this.netz.visible = true;
  }
  aktualisieren(dt) {
    if (this.aktiv <= 0) return;
    this.aktiv -= dt;
    this.s.forEach((q, i) => {
      q.t += dt; const o = i * 6, an = q.t < DAUER;
      const kopf = an ? q.l * Math.min(1, q.t / WACHS) : 0, schwanz = an ? Math.max(0, kopf - 2.5 - q.l * 0.3) : 0, h = an ? (1 - q.t / DAUER) ** 1.5 : 0;
      for (let j = 0; j < 3; j++) { this.pos[o + j] = q.p[j] + q.d[j] * schwanz; this.pos[o + 3 + j] = q.p[j] + q.d[j] * kopf; }
      this.farbe.set([h * 0.9, h * 0.8, h * 0.55, h * 2.2, h * 2.1, h * 1.7], o);   // hinten gelblich, Spitze weiß
    });
    this.netz.geometry.attributes.position.needsUpdate = true; this.netz.geometry.attributes.color.needsUpdate = true;
    if (this.aktiv <= 0) this.netz.visible = false;
  }
}
const kreuz = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const norm = v => { const l = Math.hypot(...v) || 1; return v.map(x => x / l); };

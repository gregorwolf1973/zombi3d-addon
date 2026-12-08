// Blut am Boden (0.x): Lachen unter Leichen (wachsen, bleiben, blenden mit der Leiche aus) und Spritzer bei Treffern. Alles in EINEM InstancedMesh
// (höchstens MAX Flecken, ältester wird überschrieben), eigener kleiner Shader mit Alpha je Fleck (Ausblenden statt hartem Verschwinden).
// Höhe aus dem Gelände bzw. dem Geschoss (hoehe(x, z, ebene)), Flecken liegen 3 cm darüber (+ Polygon-Offset gegen Flimmern).
import * as THREE from 'three';

export const BLUT_MAX = 220;                 // Flecken gleichzeitig
const SPRITZER_LEBEN = 45, SPRITZER_AUS = 10;   // s sichtbar, dann s ausblenden
const LACHE_WACHSEN = 22, LACHE_AUS = 6;        // s bis zur vollen Größe; s Ausblenden nach dem Verschwinden der Leiche
const LACHE_RADIUS = [0.55, 0.95];              // m (je Leiche zufällig)

// Fleckentextur: mehrere verschmolzene Tropfen, Rand unregelmäßig (Alpha), einmal gezeichnet
function fleckTextur() {
  const n = 128, c = document.createElement('canvas'); c.width = c.height = n; const g = c.getContext('2d');
  let z = 12345; const r = () => (z = (z * 1664525 + 1013904223) >>> 0) / 4294967296;
  for (let i = 0; i < 9; i++) {
    const a = r() * Math.PI * 2, d = i ? r() * 0.3 * n / 2 : 0, x = n / 2 + Math.cos(a) * d, y = n / 2 + Math.sin(a) * d, rad = (i ? 0.2 + r() * 0.22 : 0.42) * n / 2 * 1.5;
    const gr = g.createRadialGradient(x, y, rad * 0.2, x, y, rad); gr.addColorStop(0, 'rgba(255,255,255,1)'); gr.addColorStop(0.78, 'rgba(255,255,255,0.95)'); gr.addColorStop(1, 'rgba(255,255,255,0)');
    g.fillStyle = gr; g.beginPath(); g.arc(x, y, rad, 0, Math.PI * 2); g.fill();
  }
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.NoColorSpace; return t;
}

export class BlutBoden {
  constructor(scene, hoehe, max = BLUT_MAX) {
    this.hoehe = hoehe; this.max = max; this.k = 0; this.zeit = 0; this.flecken = new Array(max).fill(null); this.lachen = new Map();   // lachen: Zombie-Id → Fleck
    const geo = new THREE.PlaneGeometry(1, 1).rotateX(-Math.PI / 2);
    this.alpha = new THREE.InstancedBufferAttribute(new Float32Array(max), 1); this.alpha.setUsage(THREE.DynamicDrawUsage); geo.setAttribute('aAlpha', this.alpha);
    const mat = new THREE.ShaderMaterial({
      uniforms: { tex: { value: fleckTextur() }, farbe: { value: new THREE.Color(0x7d0b0b) }, hell: { value: 1 } },
      vertexShader: 'attribute float aAlpha; varying vec2 vUv; varying float vA; void main() { vUv = uv; vA = aAlpha; gl_Position = projectionMatrix * modelViewMatrix * instanceMatrix * vec4(position, 1.0); }',
      fragmentShader: 'uniform sampler2D tex; uniform vec3 farbe; uniform float hell; varying vec2 vUv; varying float vA; void main() { float a = texture2D(tex, vUv).a * vA; if (a < 0.02) discard; gl_FragColor = vec4(farbe * hell, a * 0.92); }',
      transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2,
    });
    this.mesh = new THREE.InstancedMesh(geo, mat, max); this.mesh.frustumCulled = false; this.mesh.renderOrder = 1; this.mesh.count = max;
    const nul = new THREE.Matrix4().makeScale(0, 0, 0); for (let i = 0; i < max; i++) this.mesh.setMatrixAt(i, nul);
    scene.add(this.mesh); this.m = new THREE.Matrix4(); this.q = new THREE.Quaternion(); this.p = new THREE.Vector3(); this.s = new THREE.Vector3(); this.ey = new THREE.Vector3(0, 1, 0);
  }
  helligkeit(h) { this.mesh.material.uniforms.hell.value = h; }   // die Flecken haben kein Licht: nachts abdunkeln
  get anzahl() { return this.flecken.filter(Boolean).length; }
  // Platz für einen Fleck: nächster Ringplatz (der älteste wird überschrieben; gehört er einer Lache, verliert die Leiche ihre Lache)
  neu(f) {
    const i = this.k++ % this.max, alt = this.flecken[i]; if (alt?.zombie != null && this.lachen.get(alt.zombie) === alt) this.lachen.delete(alt.zombie);
    f.i = i; f.t = 0; f.aus = 0; this.flecken[i] = f; return f;
  }
  // Spritzer bei (x, z) auf Geschoss `ebene`, vom Schützen weg in Richtung (rx, rz); groesse in m (Radius)
  spritzer(x, z, ebene = 0, rx = 0, rz = 0, groesse = 0.2, n = 1) {
    n = Math.max(1, Math.round(n * (this.menge ?? 1)));   // E8: Grafikstufe
    for (let j = 0; j < n; j++) {
      const l = Math.hypot(rx, rz) || 1, w = Math.random() * Math.PI * 2, d = (j ? 0.3 + Math.random() * 0.9 : 0.15 + Math.random() * 0.3);
      const px = x + (rx / l) * d * 0.8 + Math.sin(w) * d * 0.4, pz = z + (rz / l) * d * 0.8 + Math.cos(w) * d * 0.4;
      this.neu({ x: px, z: pz, y: this.hoehe(px, pz, ebene) + 0.03, r: groesse * (j ? 0.55 + Math.random() * 0.5 : 1) * (0.8 + Math.random() * 0.5), rot: Math.random() * 6.28, wachs: 0.25, max: 1, leben: SPRITZER_LEBEN, zombie: null });
    }
  }
  // Lachen unter Leichen: liste = Zombie-Darstellung (id, x, z, ebene, anim 4 = tot); neue Leiche → neue Lache, verschwundene Leiche → Lache blendet aus
  leichen(liste) {
    const tot = new Set();
    for (const zo of liste) {
      if (zo.anim !== 4) continue; tot.add(zo.id);
      if (!this.lachen.has(zo.id)) {
        const h = Math.abs(Math.sin([...String(zo.id)].reduce((a, c) => (a * 31 + c.charCodeAt(0)) | 0, 7) * 12.9898) * 43758.5453) % 1;   // je Zombie gleiche Größe/Drehung
        this.lachen.set(zo.id, this.neu({ x: zo.x + Math.sin(h * 20) * 0.12, z: zo.z + Math.cos(h * 20) * 0.12, y: this.hoehe(zo.x, zo.z, zo.ebene ?? 0) + 0.025, r: LACHE_RADIUS[0] + (LACHE_RADIUS[1] - LACHE_RADIUS[0]) * h, rot: h * 6.28, wachs: LACHE_WACHSEN, max: 1, leben: Infinity, zombie: zo.id, grosse: true }));
      }
    }
    for (const [id, f] of this.lachen) if (!tot.has(id) && f.leben === Infinity) { f.leben = f.t; }   // Leiche weg: ab jetzt ausblenden
  }
  // jedes Bild
  aktualisieren(dt) {
    this.zeit += dt; let geaendert = false;
    for (let i = 0; i < this.max; i++) {
      const f = this.flecken[i]; if (!f) continue;
      f.t += dt;
      const aus = f.zombie != null ? LACHE_AUS : SPRITZER_AUS, rest = f.leben - f.t;
      if (f.leben !== Infinity && rest < -aus) { this.flecken[i] = null; if (this.lachen.get(f.zombie) === f) this.lachen.delete(f.zombie); this.alpha.array[i] = 0; this.m.makeScale(0, 0, 0); this.mesh.setMatrixAt(i, this.m); geaendert = true; continue; }
      const a = (rest < 0 ? 1 + rest / aus : 1) * Math.min(1, f.t / 0.35), gr = f.r * (f.grosse ? 0.25 + 0.75 * Math.min(1, f.t / f.wachs) : 0.45 + 0.55 * Math.min(1, f.t / f.wachs));
      if (Math.abs(this.alpha.array[i] - a) > 0.004 || f.t < f.wachs + 0.1) {
        this.alpha.array[i] = a; this.q.setFromAxisAngle(this.ey, f.rot); this.p.set(f.x, f.y, f.z); this.s.set(gr * 2, 1, gr * 2);
        this.m.compose(this.p, this.q, this.s); this.mesh.setMatrixAt(i, this.m); geaendert = true;
      }
    }
    if (geaendert) { this.mesh.instanceMatrix.needsUpdate = true; this.alpha.needsUpdate = true; }
  }
}

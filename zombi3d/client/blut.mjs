// Blut auf Flächen: Lachen unter Leichen (wachsen, bleiben, blenden mit der Leiche aus), Spritzer am Boden und (16.12.) an der Wand hinter dem Getroffenen. Alles in EINEM
// InstancedMesh (höchstens BLUT_MAX Flecken, ältester wird überschrieben), eigener kleiner Shader: Formen aus client/blutbild.mjs, dick = dunkel und glänzend, dünn = hellrot,
// trocknet in TROCKNEN s matt und bräunlich. Flecken liegen parallel zum Gelände 2–3 cm darüber (+ Polygon-Offset gegen Flimmern).
import * as THREE from 'three';
import { blutBlatt, FELDER } from './blutbild.mjs';

export const BLUT_MAX = 360;                 // Flecken gleichzeitig
const SPRITZER_LEBEN = 75, SPRITZER_AUS = 10, TROCKNEN = 50;   // s sichtbar, dann s ausblenden
const LACHE_WACHSEN = 22, LACHE_AUS = 6;        // s bis zur vollen Größe; s Ausblenden nach dem Verschwinden der Leiche
const LACHE_RADIUS = [0.55, 0.95];              // m (je Leiche zufällig)
const eins = l => l[Math.floor(Math.random() * l.length)];

export class BlutBoden {
  constructor(scene, hoehe, max = BLUT_MAX) {
    this.hoehe = hoehe; this.max = max; this.k = 0; this.zeit = 0; this.flecken = new Array(max).fill(null); this.lachen = new Map();   // lachen: Zombie-Id → Fleck
    this.wand = null;   // (p, d) → { p, n } gezeichnete Wand längs der Richtung d (client/einschuesse.mjs wandFlaeche)
    const geo = new THREE.PlaneGeometry(1, 1).rotateX(-Math.PI / 2);   // Bild oben = −z
    this.alpha = new THREE.InstancedBufferAttribute(new Float32Array(max), 1); this.alpha.setUsage(THREE.DynamicDrawUsage); geo.setAttribute('aAlpha', this.alpha);
    this.form = new THREE.InstancedBufferAttribute(new Float32Array(max * 2), 2); this.form.setUsage(THREE.DynamicDrawUsage); geo.setAttribute('aForm', this.form);   // Feld, trocken 0..1
    const tex = new THREE.CanvasTexture(blutBlatt()); tex.colorSpace = THREE.NoColorSpace; tex.anisotropy = 4; tex.premultiplyAlpha = false;
    const mat = new THREE.ShaderMaterial({
      uniforms: { tex: { value: tex }, hell: { value: 1 }, sonne: { value: new THREE.Vector3(0.4, 0.75, 0.5).normalize() } },
      vertexShader: `attribute float aAlpha; attribute vec2 aForm; varying vec2 vUv; varying float vA, vT; varying vec3 vW, vN, vX, vZ;
void main() {
  vUv = vec2((mod(aForm.x, 4.0) + uv.x) * 0.25, (1.0 - floor(aForm.x / 4.0) + uv.y) * 0.5); vA = aAlpha; vT = aForm.y; mat3 m = mat3(instanceMatrix);
  vN = normalize(m[1]); vX = normalize(m[0] + vec3(1e-6)); vZ = normalize(m[2] + vec3(1e-6)); vec4 w = modelMatrix * instanceMatrix * vec4(position, 1.0); vW = w.xyz; gl_Position = projectionMatrix * viewMatrix * w;
}`,
      fragmentShader: `uniform sampler2D tex; uniform float hell; uniform vec3 sonne; varying vec2 vUv; varying float vA, vT; varying vec3 vW, vN, vX, vZ;
void main() {
  vec4 t = texture2D(tex, vUv); float a = t.a * vA; if (a < 0.02) discard;
  vec2 e = vec2(1.0 / 1024.0, 1.0 / 512.0) * 1.5; float gx = texture2D(tex, vUv + vec2(e.x, 0.0)).g - texture2D(tex, vUv - vec2(e.x, 0.0)).g, gy = texture2D(tex, vUv + vec2(0.0, e.y)).g - texture2D(tex, vUv - vec2(0.0, e.y)).g;
  vec3 n = normalize(vN - vX * gx * 1.1 + vZ * gy * 1.1), b = normalize(cameraPosition - vW);
  vec3 c = mix(mix(vec3(0.23, 0.008, 0.007), vec3(0.055, 0.002, 0.002), t.g), mix(vec3(0.10, 0.018, 0.012), vec3(0.028, 0.006, 0.004), t.g), vT);
  float nass = (1.0 - vT) * smoothstep(0.1, 0.5, t.g);
  c += nass * (pow(1.0 - clamp(dot(n, b), 0.0, 1.0), 4.0) * vec3(0.16, 0.18, 0.2) + pow(max(0.0, dot(n, normalize(b + sonne))), 90.0) * 0.55);
  gl_FragColor = vec4(c * hell, a * mix(0.8, 0.97, t.g));
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
}`,
      transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2,
    });
    this.mesh = new THREE.InstancedMesh(geo, mat, max); this.mesh.frustumCulled = false; this.mesh.renderOrder = 1; this.mesh.count = max;
    const nul = new THREE.Matrix4().makeScale(0, 0, 0); for (let i = 0; i < max; i++) this.mesh.setMatrixAt(i, nul);
    scene.add(this.mesh); this.m = new THREE.Matrix4(); this.q = new THREE.Quaternion(); this.q2 = new THREE.Quaternion(); this.p = new THREE.Vector3(); this.s = new THREE.Vector3(); this.ey = new THREE.Vector3(0, 1, 0);
  }
  helligkeit(h) { this.mesh.material.uniforms.hell.value = h; }   // die Flecken haben kein Licht: nachts abdunkeln
  get anzahl() { return this.flecken.filter(Boolean).length; }
  // Platz für einen Fleck: nächster Ringplatz (der älteste wird überschrieben; gehört er einer Lache, verliert die Leiche ihre Lache)
  neu(f) {
    const i = this.k++ % this.max, alt = this.flecken[i]; if (alt?.zombie != null && this.lachen.get(alt.zombie) === alt) this.lachen.delete(alt.zombie);
    f.i = i; f.t = 0; f.aus = 0; f.feld ??= eins(FELDER.tropfen);
    if (!f.n) { const e = 0.25, h = (x, z) => this.hoehe(x, z, f.ebene ?? 0), a = h(f.x - e, f.z) - h(f.x + e, f.z), b = h(f.x, f.z - e) - h(f.x, f.z + e); f.n = Math.abs(a) < 0.3 && Math.abs(b) < 0.3 ? new THREE.Vector3(a, 2 * e, b).normalize() : this.ey; }   // parallel zum Boden; an Stufen und Kanten eben
    this.flecken[i] = f; return f;
  }
  // Spritzer bei (x, z) auf Geschoss `ebene`, vom Schützen weg in Richtung (rx, rz); groesse in m (Radius)
  spritzer(x, z, ebene = 0, rx = 0, rz = 0, groesse = 0.2, n = 1) {
    n = Math.max(1, Math.round(n * (this.menge ?? 1)));   // E8: Grafikstufe
    const l = Math.hypot(rx, rz), w0 = l > 1e-3 ? Math.atan2(-rx, -rz) : Math.random() * 6.283;   // Drehung, bei der „Bild oben“ in Flugrichtung zeigt
    for (let j = 0; j < n; j++) {
      const w = Math.random() * Math.PI * 2, d = (j ? 0.3 + Math.random() * 0.9 : 0.15 + Math.random() * 0.3);
      const px = x + (rx / (l || 1)) * d * 0.8 + Math.sin(w) * d * 0.4, pz = z + (rz / (l || 1)) * d * 0.8 + Math.cos(w) * d * 0.4, feld = j === 0 ? eins(FELDER.spritzer) : eins([...FELDER.tropfen, ...FELDER.nebel, ...FELDER.spritzer]);
      this.neu({ x: px, z: pz, ebene, y: this.hoehe(px, pz, ebene) + 0.025, r: groesse * (j ? 0.5 + Math.random() * 0.5 : 1.9) * (0.8 + Math.random() * 0.5), feld, rot: FELDER.spritzer.includes(feld) ? w0 + (Math.random() - 0.5) * (j ? 1.2 : 0.5) : Math.random() * 6.28, wachs: 0.18, max: 1, leben: SPRITZER_LEBEN, zombie: null });
    }
  }
  // einzelner Tropfen aus der Luft (client/blutspray.mjs)
  tropfen(x, z, ebene, dick, vx, vz) { this.neu({ x, z, ebene, y: this.hoehe(x, z, ebene) + 0.022, r: 0.025 + dick * 3.5, feld: FELDER.tropfen[0], rot: Math.atan2(-vx, -vz), wachs: 0.05, max: 1, leben: SPRITZER_LEBEN * 0.6, zombie: null }); }
  // Wand hinter dem Getroffenen (bis 2,4 m): Spritzer mit Ablaufspuren, weiter weg größer und dünner. Rückgabe: getroffen
  anWand(x, y, z, rx, rz, staerke = 1) {
    const l = Math.hypot(rx, rz); if (!this.wand || l < 1e-3) return false;
    const t = this.wand([x, y, z], [rx / l, 0, rz / l]); if (!t || Math.abs(t.n[1]) > 0.4) return false;
    const n = new THREE.Vector3(...t.n), ab = Math.hypot(t.p[0] - x, t.p[2] - z), setze = (feld, r, dx, dy) => this.neu({ x: t.p[0] + n.x * 0.012 - n.z * dx, y: t.p[1] + dy + n.y * 0.012, z: t.p[2] + n.z * 0.012 + n.x * dx, n, wand: true, r, feld, rot: 0, wachs: 0.5, max: 1, leben: SPRITZER_LEBEN * 2, zombie: null });
    const r = (0.2 + 0.07 * staerke) * (1 + ab * 0.25); setze(FELDER.wand[0], r * 1.3, 0, -r * 0.5); if ((this.menge ?? 1) > 0.5) setze(FELDER.nebel[0], r * 1.5, (Math.random() - 0.5) * 0.2, (Math.random() - 0.3) * 0.2); return true;
  }
  // Lachen unter Leichen: liste = Zombie-Darstellung (id, x, z, ebene, anim 4 = tot); neue Leiche → neue Lache, verschwundene Leiche → Lache blendet aus
  leichen(liste) {
    const tot = new Set();
    for (const zo of liste) {
      if (zo.anim !== 4) continue; tot.add(zo.id);
      if (!this.lachen.has(zo.id)) {
        const h = Math.abs(Math.sin([...String(zo.id)].reduce((a, c) => (a * 31 + c.charCodeAt(0)) | 0, 7) * 12.9898) * 43758.5453) % 1;   // je Zombie gleiche Größe/Drehung
        this.lachen.set(zo.id, this.neu({ x: zo.x + Math.sin(h * 20) * 0.12, z: zo.z + Math.cos(h * 20) * 0.12, y: this.hoehe(zo.x, zo.z, zo.ebene ?? 0) + 0.025, r: LACHE_RADIUS[0] + (LACHE_RADIUS[1] - LACHE_RADIUS[0]) * h, feld: FELDER.lache[h > 0.5 ? 1 : 0], ebene: zo.ebene ?? 0, rot: h * 6.28, wachs: LACHE_WACHSEN, max: 1, leben: Infinity, zombie: zo.id, grosse: true }));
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
      const trocken = f.grosse ? 0.35 * Math.min(1, f.t / 120) : Math.min(1, f.t / TROCKNEN);   // Lachen bleiben lange feucht
      if (Math.abs(this.alpha.array[i] - a) > 0.004 || f.t < f.wachs + 0.1 || Math.abs(this.form.array[i * 2 + 1] - trocken) > 0.02) {
        this.alpha.array[i] = a; this.form.array[i * 2] = f.feld; this.form.array[i * 2 + 1] = trocken;
        if (f.wand) { const n = f.n, h = Math.hypot(n.x, n.z) || 1; this.q.setFromRotationMatrix(this.m.makeBasis(this.s.set(n.z / h, 0, -n.x / h), n, this.p.set(0, -1, 0))); }   // Bild oben = oben an der Wand
        else this.q.setFromUnitVectors(this.ey, f.n).multiply(this.q2.setFromAxisAngle(this.ey, f.rot));
        this.p.set(f.x, f.y, f.z); this.s.set(gr * 2, 1, gr * 2);
        this.m.compose(this.p, this.q, this.s); this.mesh.setMatrixAt(i, this.m); geaendert = true;
      }
    }
    if (geaendert) { this.mesh.instanceMatrix.needsUpdate = true; this.alpha.needsUpdate = this.form.needsUpdate = true; }
  }
}

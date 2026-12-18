// 16.12. Blut in der Luft: je Treffer ein kurzer Sprühnebel (wächst und vergeht in einem Wimpernschlag) und dunkle Tropfen, die in Flugrichtung gestreckt sind, fallen und
// am Boden einen Fleck hinterlassen (landen-Rückruf → client/blut.mjs). EIN Instanznetz, ein Zeichenaufruf. Gleiche Schnittstelle wie Partikel in client/effekte.mjs.
import * as THREE from 'three';

export class BlutSpray {
  constructor(scene, n = 260) {
    this.n = n; this.k = 0; this.menge = 1; this.an = 0; this.landen = null;
    this.ort = new Float32Array(n * 3); this.v = new Float32Array(n * 3); this.art = new Float32Array(n * 4);   // art: Größe, Typ (0 Nebel, 1 Tropfen), Rest 1..0, Saat
    this.leben = new Float32Array(n); this.dauer = new Float32Array(n).fill(1); this.boden = new Float32Array(n);
    const g = new THREE.InstancedBufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute([-1, -1, 0, 1, -1, 0, 1, 1, 0, -1, 1, 0], 3)); g.setIndex([0, 1, 2, 0, 2, 3]);
    const at = (name, a, w) => { const q = new THREE.InstancedBufferAttribute(a, w); q.setUsage(THREE.DynamicDrawUsage); g.setAttribute(name, q); return q; }; this.at = [at('aOrt', this.ort, 3), at('aV', this.v, 3), at('aArt', this.art, 4)]; g.instanceCount = n;
    const mat = new THREE.ShaderMaterial({
      uniforms: { hell: { value: 1 } }, transparent: true, depthWrite: false, side: THREE.DoubleSide,
      vertexShader: `attribute vec3 aOrt; attribute vec3 aV; attribute vec4 aArt; varying vec2 vP; varying vec3 vI;
void main() {
  vP = position.xy; vI = aArt.yzw; vec4 o = viewMatrix * vec4(aOrt, 1.0); vec2 q = position.xy;
  if (aArt.z <= 0.0) { gl_Position = vec4(2.0, 2.0, 2.0, 1.0); return; }
  if (aArt.y > 0.5) { vec3 v = (viewMatrix * vec4(aV, 0.0)).xyz; float l = length(v.xy); vec2 d = l > 0.01 ? v.xy / l : vec2(0.0, 1.0); q = d * q.y * (1.0 + min(5.0, l * 0.9)) + vec2(-d.y, d.x) * q.x; o.xy += q * aArt.x; }
  else { float c = cos(aArt.w * 6.283), s = sin(aArt.w * 6.283); o.xy += mat2(c, s, -s, c) * q * aArt.x * (0.35 + 1.5 * (1.0 - aArt.z * aArt.z)); }
  gl_Position = projectionMatrix * o;
}`,
      fragmentShader: `uniform float hell; varying vec2 vP; varying vec3 vI;
float h(vec2 p) { return fract(sin(dot(p, vec2(12.9898, 78.233))) * 43758.5453); }
float r(vec2 p) { vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f); return mix(mix(h(i), h(i + vec2(1.0, 0.0)), f.x), mix(h(i + vec2(0.0, 1.0)), h(i + 1.0), f.x), f.y); }
void main() {
  float d = length(vP), a; vec3 c;
  if (vI.x > 0.5) { a = smoothstep(1.0, 0.75, d) * smoothstep(0.0, 0.15, vI.y); c = mix(vec3(0.13, 0.004, 0.004), vec3(0.34, 0.02, 0.016), smoothstep(0.5, 0.0, length(vP - vec2(-0.25, 0.35)))); }
  else { float n = r(vP * 2.6 + vI.z * 37.0) * 0.6 + r(vP * 6.5 + vI.z * 91.0) * 0.4; a = smoothstep(1.0, 0.15, d) * smoothstep(0.28, 0.75, n) * vI.y * 0.75; c = vec3(0.2, 0.008, 0.008); }
  if (a < 0.01) discard; gl_FragColor = vec4(c * hell, a);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
}`,
    });
    this.netz = new THREE.Mesh(g, mat); this.netz.frustumCulled = false; this.netz.visible = false; this.netz.renderOrder = 2; scene.add(this.netz);
  }
  helligkeit(h) { this.netz.material.uniforms.hell.value = h; }
  neu(x, y, z, vx, vy, vz, gr, typ, leben, boden) {
    const k = this.k++ % this.n; this.ort.set([x, y, z], k * 3); this.v.set([vx, vy, vz], k * 3); this.art.set([gr, typ, 1, Math.random()], k * 4); this.leben[k] = this.dauer[k] = leben; this.boden[k] = boden; this.an = Math.max(this.an, leben);
  }
  // Treffer bei (x, y, z); (rx, rz) vom Schützen weg, boden: Höhe des Bodens, staerke 1 (Streifschuss) … 3 (Kopf, tödlich)
  treffer(x, y, z, rx, rz, boden, staerke = 1) {
    const l = Math.hypot(rx, rz) || 1, ux = rx / l, uz = rz / l, zahl = q => Math.max(1, Math.round(q * this.menge));
    for (let i = 0; i < zahl(2 + staerke); i++) { const hin = i % 3 ? 1 : -0.45, v = (0.8 + Math.random() * 1.6) * hin; this.neu(x + ux * 0.12 * hin, y + (Math.random() - 0.5) * 0.08, z + uz * 0.12 * hin, ux * v + (Math.random() - 0.5) * 0.7, 0.2 + Math.random() * 0.5, uz * v + (Math.random() - 0.5) * 0.7, 0.13 + Math.random() * 0.06 + 0.035 * staerke, 0, 0.22 + Math.random() * 0.2, -1e9); }   // Austritt stärker als Einschuss
    for (let i = 0; i < zahl(8 + staerke * 8); i++) {
      const hin = Math.random() < 0.75 ? 1 : -0.5, v = (0.6 + Math.random() ** 1.5 * 4.2) * hin, q = (Math.random() - 0.5) * 2.2;
      this.neu(x, y, z, ux * v - uz * q, Math.random() * 2.8 - 0.3, uz * v + ux * q, 0.004 + Math.random() ** 2 * 0.011, 1, 1.6, boden);
    }
  }
  aktualisieren(dt) {
    if (this.an <= 0) { if (this.netz.visible) this.netz.visible = false; return; }
    this.an -= dt; this.netz.visible = true;
    for (let k = 0; k < this.n; k++) {
      if (this.leben[k] <= 0) continue;
      const i = k * 3, tr = this.art[k * 4 + 1] > 0.5; this.leben[k] -= dt; this.v[i + 1] -= (tr ? 9.8 : 1.2) * dt; const br = Math.exp(-(tr ? 0.5 : 5) * dt); this.v[i] *= br; this.v[i + 2] *= br;
      for (let j = 0; j < 3; j++) this.ort[i + j] += this.v[i + j] * dt;
      if (tr && this.ort[i + 1] <= this.boden[k]) { this.leben[k] = 0; if (this.art[k * 4] > 0.008) this.landen?.(this.ort[i], this.ort[i + 2], this.art[k * 4], this.v[i], this.v[i + 2]); }
      this.art[k * 4 + 2] = Math.max(0, this.leben[k] / this.dauer[k]);
    }
    for (const a of this.at) a.needsUpdate = true;
  }
}

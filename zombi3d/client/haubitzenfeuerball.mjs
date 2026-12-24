// 22.12. Gregor: „die Feuerbälle und Rauch bei der PZH kann noch heftiger werden“ – eigene Feuerbälle für den Haubitzenabschuss (client/haubitzenfeuer.mjs):
// gewölbte, lodernde Ballen mit weißgelbem Kern, orangem Mantel und dunklen Rändern, etwa 0,4–0,55 s. Deckend gemischt (vormultipliziert), damit sie auch vor hellem
// Himmel stehen. Ein Instanznetz (ein Zeichenaufruf), fester Vorrat: kein anderer Effekt und keine Grafikstufe dünnt sie aus.
import * as THREE from 'three';

export const LOHE_MAX = 240;
export class Feuerbaelle {
  constructor(scene) {
    this.n = LOHE_MAX; this.k = 0; this.leben = 0;
    this.p = Array.from({ length: LOHE_MAX }, () => ({ an: false, x: 0, y: 0, z: 0, vx: 0, vy: 0, vz: 0, r0: 1, r1: 2, t: 0, T: 1, bremse: 0, saat: 0, boden: -1000 }));
    const g = new THREE.InstancedBufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute([-1, -1, 0, 1, -1, 0, 1, 1, 0, -1, 1, 0], 3)); g.setIndex([0, 1, 2, 0, 2, 3]);
    const at = (name, w) => { const a = new THREE.InstancedBufferAttribute(new Float32Array(LOHE_MAX * w), w); a.setUsage(THREE.DynamicDrawUsage); g.setAttribute(name, a); return a; };
    this.ort = at('aOrt', 3); this.mass = at('aMass', 4); g.instanceCount = 1;   // ein leeres Stück: Shader sofort übersetzen
    const mat = new THREE.ShaderMaterial({
      transparent: true, depthWrite: false, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor,
      vertexShader: `attribute vec3 aOrt; attribute vec4 aMass; varying vec2 vP; varying vec3 vI; varying float vHoehe;
void main() {
  vP = position.xy; vI = aMass.yzw;
  if (aMass.x <= 0.0) { gl_Position = vec4(2.0, 2.0, 2.0, 1.0); return; }
  vec4 o = viewMatrix * vec4(aOrt, 1.0); vec2 e = position.xy * aMass.x; o.xy += e;
  vHoehe = aOrt.y + e.x * viewMatrix[1][0] + e.y * viewMatrix[1][1] - aMass.w;
  gl_Position = projectionMatrix * o;
}`,
      fragmentShader: `varying vec2 vP; varying vec3 vI; varying float vHoehe;
float h(vec2 p) { return fract(sin(dot(p, vec2(12.9898, 78.233))) * 43758.5453); }
float r(vec2 p) { vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f); return mix(mix(h(i), h(i + vec2(1.0, 0.0)), f.x), mix(h(i + vec2(0.0, 1.0)), h(i + 1.0), f.x), f.y); }
float wolke(vec2 p) { return r(p) * 0.55 + r(p * 2.1 + 7.3) * 0.3 + r(p * 4.3 + 19.1) * 0.15; }
void main() {
  float u = vI.x, saat = vI.y, d = length(vP);
  if (d > 1.0) discard;
  float n = wolke(vP * 2.4 + saat * 37.0 + vec2(0.0, -u * 1.8)), m = wolke(vP * 3.6 + saat * 71.0 + vec2(u * 1.2, -u * 2.6));
  float form = 1.0 - d * 1.2 + (n - 0.5) * 1.3;
  float a = smoothstep(0.0, 0.14, form) * (1.0 - smoothstep(0.55, 1.0, u)) * smoothstep(0.0, 0.8, vHoehe);
  float heiss = clamp(form * 1.1 + (m - 0.5) * 1.5 + 0.22 - u * 0.85, 0.0, 1.0);
  vec3 c = mix(vec3(0.05, 0.022, 0.012), vec3(0.55, 0.07, 0.008), smoothstep(0.02, 0.22, heiss));
  c = mix(c, vec3(1.7, 0.42, 0.02), smoothstep(0.2, 0.46, heiss));
  c = mix(c, vec3(3.0, 1.45, 0.16), smoothstep(0.46, 0.74, heiss));
  c = mix(c, vec3(6.0, 4.6, 2.0), smoothstep(0.74, 1.0, heiss));
  float schein = (1.0 - d) * (1.0 - d) * 0.3 * (1.0 - u) * smoothstep(0.0, 0.8, vHoehe);
  gl_FragColor = vec4(c * a + vec3(1.0, 0.4, 0.06) * schein, a * 0.96);
  if (gl_FragColor.a < 0.004 && schein < 0.004) discard;
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
}`,
    });
    this.netz = new THREE.Mesh(g, mat); this.netz.frustumCulled = false; this.netz.renderOrder = 10; scene.add(this.netz);
  }
  // Ein Ballen: Ort, Geschwindigkeit, Halbmesser von → bis (m), Dauer s, Bremse 1/s, Bodenhöhe
  neu(x, y, z, vx, vy, vz, r0, r1, T, bremse, boden) {
    const q = this.p[this.k++ % this.n]; this.leben = Math.max(this.leben, T);
    q.an = true; q.x = x; q.y = y; q.z = z; q.vx = vx; q.vy = vy; q.vz = vz; q.r0 = r0; q.r1 = r1; q.t = 0; q.T = T; q.bremse = bremse; q.boden = boden; q.saat = Math.random();
  }
  aktualisieren(dt) {
    if (this.leben <= 0) return;
    this.leben -= dt; let n = 0; const O = this.ort.array, M = this.mass.array;
    for (const q of this.p) {
      if (!q.an) continue;
      q.t += dt; if (q.t >= q.T) { q.an = false; continue; }
      const f = Math.exp(-q.bremse * dt); q.vx *= f; q.vy *= f; q.vz *= f; q.x += q.vx * dt; q.y += (q.vy + 1.2) * dt; q.z += q.vz * dt;
      const u = q.t / q.T, i = n++;
      O[i * 3] = q.x; O[i * 3 + 1] = q.y; O[i * 3 + 2] = q.z;
      M[i * 4] = q.r0 + (q.r1 - q.r0) * Math.sqrt(u); M[i * 4 + 1] = u; M[i * 4 + 2] = q.saat; M[i * 4 + 3] = q.boden;
    }
    if (!n) M[0] = 0;
    this.netz.geometry.instanceCount = Math.max(1, n); this.ort.needsUpdate = this.mass.needsUpdate = true;
  }
}

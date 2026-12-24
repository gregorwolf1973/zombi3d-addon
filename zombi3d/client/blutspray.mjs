// 16.12. Blut in der Luft; 24.12. neu (Gregor: „echtere Blutspritzer und Blutwolke beim Treffer“). Ein Treffer besteht wie in Zeitlupenaufnahmen aus mehreren Teilen:
//   FAECHER  Austritt in Schussrichtung: Strahlen aus Fäden, die außen in Tropfen zerreißen (Bruchteil einer Sekunde); von vorn gesehen ein Stern, von der Seite ein Kegel
//   NEBEL    feiner Sprühstoß, vorn am Einschuss klein (Rückspritzer), hinten am Austritt größer
//   WOLKE    der Dunst danach: wächst, steht rund eine Sekunde, zerfasert, treibt mit dem Wind und sinkt
//   TROPFEN  dunkle Tropfen, einzeln und in Ketten (Fäden), in Flugrichtung gestreckt; am Boden hinterlassen sie einen Fleck (landen-Rückruf → client/blut.mjs)
//   STAUB    ein Hauch Staub, den der Einschuss aus der Kleidung schlägt
// EIN Instanznetz, ein Zeichenaufruf. Gleiche Schnittstelle wie Partikel in client/effekte.mjs. In der Ferne werden Wolke und Fächer etwas größer, Tropfen nie kleiner als etwa ein Bildpunkt.
import * as THREE from 'three';
import { wind as WIND } from './wind.mjs';

export const BLUT = Object.freeze({ NEBEL: 0, TROPFEN: 1, WOLKE: 2, FAECHER: 3, STAUB: 4 });
const { NEBEL, TROPFEN, WOLKE, FAECHER, STAUB } = BLUT, zuf = (a, b) => a + Math.random() * (b - a);
const BREMSE = [5, 0.5, 4.2, 0, 4.5], SINKT = [1.2, 9.8, 0.3, 0, 0.2], TREIBT = [0.2, 0, 0.7, 0, 0.8];   // je Art: 1/s, m/s², Anteil des Windes

export class BlutSpray {
  constructor(scene, n = 520) {
    this.n = n; this.k = 0; this.menge = 1; this.an = 0; this.landen = null;
    this.ort = new Float32Array(n * 3); this.v = new Float32Array(n * 3); this.art = new Float32Array(n * 4);   // art: Größe, Art (BLUT), Rest 1..0, Saat
    this.leben = new Float32Array(n); this.dauer = new Float32Array(n).fill(1); this.boden = new Float32Array(n);
    const g = new THREE.InstancedBufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute([-1, -1, 0, 1, -1, 0, 1, 1, 0, -1, 1, 0], 3)); g.setIndex([0, 1, 2, 0, 2, 3]);
    const at = (name, a, w) => { const q = new THREE.InstancedBufferAttribute(a, w); q.setUsage(THREE.DynamicDrawUsage); g.setAttribute(name, q); return q; }; this.at = [at('aOrt', this.ort, 3), at('aV', this.v, 3), at('aArt', this.art, 4)]; g.instanceCount = n;
    const mat = new THREE.ShaderMaterial({
      uniforms: { hell: { value: 1 } }, transparent: true, depthWrite: false, side: THREE.DoubleSide,
      vertexShader: `attribute vec3 aOrt; attribute vec3 aV; attribute vec4 aArt; varying vec2 vP; varying vec4 vI;
void main() {
  vP = position.xy; vI = vec4(aArt.yzw, 0.0); vec4 o = viewMatrix * vec4(aOrt, 1.0); vec2 q = position.xy; float alt = 1.0 - aArt.z, fern = -o.z, weit = 1.0 + clamp((fern - 25.0) / 110.0, 0.0, 0.8);
  if (aArt.z <= 0.0) { gl_Position = vec4(2.0, 2.0, 2.0, 1.0); return; }
  if (aArt.y > 0.5 && aArt.y < 1.5) {
    vec3 v = (viewMatrix * vec4(aV, 0.0)).xyz; float l = length(v.xy); vec2 d = l > 0.01 ? v.xy / l : vec2(0.0, 1.0); q = d * q.y * (1.0 + min(5.0, l * 0.9)) + vec2(-d.y, d.x) * q.x;
    o.xy += q * max(aArt.x, fern * 0.0013 / projectionMatrix[1][1]);
  } else if (aArt.y > 2.5 && aArt.y < 3.5) {
    vec3 v = normalize((viewMatrix * vec4(aV, 0.0)).xyz); float l = length(v.xy); vec2 d = l > 0.02 ? v.xy / l : vec2(0.0, 1.0); vI.w = l;
    o.xy += (d * (q.y + 0.8 * l) + vec2(-d.y, d.x) * q.x) * aArt.x * weit * (1.0 - pow(aArt.z, 7.0)); o.y -= alt * alt * 0.12;
  } else {
    float w = aArt.w * 6.283 + alt * (aArt.w - 0.5), c = cos(w), s = sin(w), gr = aArt.y < 0.5 ? 0.35 + 1.5 * (1.0 - aArt.z * aArt.z) : 0.35 + 0.85 * sqrt(alt);
    o.xy += mat2(c, s, -s, c) * q * aArt.x * gr * (aArt.y < 0.5 ? 1.0 : weit);
  }
  gl_Position = projectionMatrix * o;
}`,
      fragmentShader: `uniform float hell; varying vec2 vP; varying vec4 vI;
float h(vec2 p) { return fract(sin(dot(p, vec2(12.9898, 78.233))) * 43758.5453); }
float r(vec2 p) { vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f); return mix(mix(h(i), h(i + vec2(1.0, 0.0)), f.x), mix(h(i + vec2(0.0, 1.0)), h(i + 1.0), f.x), f.y); }
float fb(vec2 p) { return r(p) * 0.52 + r(p * 2.1 + 7.3) * 0.3 + r(p * 4.3 + 3.1) * 0.18; }
void main() {
  float d = length(vP), rest = vI.y, alt = 1.0 - rest, saat = vI.z * 37.0, a; vec3 c;
  if (vI.x > 0.5 && vI.x < 1.5) { a = smoothstep(1.0, 0.75, d) * smoothstep(0.0, 0.15, rest); c = mix(vec3(0.13, 0.004, 0.004), vec3(0.34, 0.02, 0.016), smoothstep(0.5, 0.0, length(vP - vec2(-0.25, 0.35)))); }
  else if (vI.x > 2.5 && vI.x < 3.5) {
    vec2 p = vP + vec2(0.0, 0.8 * vI.w); float rad = length(p) / mix(1.0, 1.8, vI.w); vec2 w = p / max(1e-4, length(p));
    float k = mix(5.0, 11.0, vI.w), kegel = mix(1.0, smoothstep(0.72, 0.93, w.y + (r(w * 6.0 + saat) - 0.5) * 0.12), smoothstep(0.15, 0.6, vI.w));
    float lang = 0.22 + 0.75 * r(w * k * 0.8 + saat), faden = smoothstep(0.42, 0.7, r(w * k + saat * 1.7 + rad * 0.5)) * smoothstep(lang, lang - 0.3, rad);
    float perl = smoothstep(0.66, 0.78, r(vec2(dot(w, vec2(k * 2.6, k * 1.9)) + saat, rad * 13.0 - alt * 2.5))) * smoothstep(lang + 0.35, lang - 0.1, rad) * smoothstep(0.12, 0.3, rad), kern = smoothstep(0.2, 0.0, rad) * 0.8;
    a = kegel * min(1.0, faden * (0.95 - 0.5 * rad) + perl + kern) * smoothstep(0.0, 0.55, rest) * smoothstep(1.0, 0.85, rad); c = mix(vec3(0.30, 0.016, 0.012), vec3(0.12, 0.003, 0.003), clamp(faden + kern, 0.0, 1.0));
  } else {
    vec2 q = vP * (vI.x < 0.5 ? 2.4 : 1.7) + saat, u = vec2(fb(q), fb(q + 5.2)); float n = fb(q + u * 1.7 + alt * 0.5), rand = 1.0 - smoothstep(0.2, 1.0, d + (u.x - 0.5) * 0.7);
    float dicht = rand * smoothstep(0.24 + 0.34 * alt, 0.78, n + rand * 0.28), korn = r(vP * 34.0 + saat);
    a = dicht * (0.72 + 0.5 * korn) * smoothstep(0.0, 0.05, alt) * (vI.x < 0.5 ? rest : pow(rest, 1.7));
    c = mix(vec3(0.33, 0.045, 0.036), vec3(0.15, 0.007, 0.006), smoothstep(0.1, 0.8, dicht * (1.0 - 0.6 * alt))); if (vI.x > 3.5) { a *= 0.4; c = vec3(0.27, 0.24, 0.19); } else a *= vI.x < 0.5 ? 0.85 : 0.7;
  }
  if (a < 0.01) discard; gl_FragColor = vec4(c * hell, min(a, 0.95));
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
}`,
    });
    this.netz = new THREE.Mesh(g, mat); this.netz.frustumCulled = false; this.netz.visible = false; this.netz.renderOrder = 2; scene.add(this.netz);
  }
  helligkeit(h) { this.netz.material.uniforms.hell.value = h; }
  neu(x, y, z, vx, vy, vz, gr, typ, leben, boden = -1e9) {
    const k = this.k++ % this.n; this.ort.set([x, y, z], k * 3); this.v.set([vx, vy, vz], k * 3); this.art.set([gr, typ, 1, Math.random()], k * 4); this.leben[k] = this.dauer[k] = leben; this.boden[k] = boden; this.an = Math.max(this.an, leben);
  }
  // Treffer bei (x, y, z); (rx, rz) Flugrichtung des Geschosses, boden: Höhe des Bodens, staerke 1 (Streifschuss) … 3 (Kopf, tödlich)
  treffer(x, y, z, rx, rz, boden, staerke = 1) {
    const l = Math.hypot(rx, rz) || 1, ux = rx / l, uz = rz / l, zahl = q => Math.max(1, Math.round(q * this.menge)), vorn = [x - ux * 0.16, z - uz * 0.16], hint = [x + ux * 0.16, z + uz * 0.16];
    // Austritt: Fächer, am Kopf und tödlich ein zweiter
    for (let i = 0; i < (staerke > 1 ? 2 : 1); i++) this.neu(hint[0], y + zuf(-0.03, 0.03), hint[1], ux - uz * zuf(-0.25, 0.25), zuf(-0.05, 0.3), uz + ux * zuf(-0.25, 0.25), 0.26 + 0.07 * staerke + zuf(0, 0.08), FAECHER, zuf(0.26, 0.36));
    this.neu(vorn[0], y, vorn[1], -ux, 0.25, -uz, 0.13 + 0.03 * staerke, FAECHER, 0.2);   // Rückspritzer zum Schützen
    for (let i = 0; i < zahl(2 + staerke); i++) { const hin = i % 3 ? 1 : -0.45, v = zuf(0.8, 2.4) * hin, p = hin > 0 ? hint : vorn; this.neu(p[0], y + zuf(-0.04, 0.04), p[1], ux * v + zuf(-0.35, 0.35), zuf(0.2, 0.7), uz * v + zuf(-0.35, 0.35), zuf(0.12, 0.18) + 0.035 * staerke, NEBEL, zuf(0.22, 0.42)); }
    // die Wolke: größte Ballen hinter ihm, ein kleiner vorn und seitlich, damit sie auch von vorn um den Körper herum zu sehen ist
    for (let i = 0, n = zahl(3 + staerke); i < n; i++) {   // hintereinander in Schussrichtung: vorn dicht und klein, weiter hinten dünner
      const f = i / n, q = (i % 2 ? 1 : -1) * zuf(0.2, 1.7) * (1 - 0.4 * f), v = 0.4 + 3.4 * f + zuf(0, 0.7);
      this.neu(hint[0] - uz * q * 0.06, y + zuf(-0.05, 0.1), hint[1] + ux * q * 0.06, ux * v - uz * q, zuf(-0.1, 0.9), uz * v + ux * q, zuf(0.2, 0.38) + 0.05 * staerke, WOLKE, zuf(0.65, 1.2) + 0.15 * staerke);
    }
    this.neu(vorn[0], y, vorn[1], -ux * 0.7, 0.35, -uz * 0.7, 0.22, STAUB, zuf(0.45, 0.7));
    // Fäden: Ketten von Tropfen auf derselben Bahn, verschieden schnell
    for (let i = 0; i < zahl(1 + staerke); i++) {
      const v = zuf(1.6, 4.6), q = zuf(-1.3, 1.3), h = zuf(0.2, 2.4), n = 4 + Math.floor(Math.random() * 4);
      for (let j = 0; j < n; j++) { const f = 0.55 + 0.45 * j / n; this.neu(hint[0], y, hint[1], (ux * v - uz * q) * f, h * f + zuf(-0.06, 0.06), (uz * v + ux * q) * f, zuf(0.004, 0.0095), TROPFEN, 1.6, boden); }
    }
    for (let i = 0; i < zahl(6 + staerke * 6); i++) {
      const hin = Math.random() < 0.75 ? 1 : -0.5, v = (0.6 + Math.random() ** 1.5 * 4.2) * hin, q = zuf(-1.1, 1.1);
      this.neu(x, y, z, ux * v - uz * q, zuf(-0.3, 2.5), uz * v + ux * q, 0.003 + Math.random() ** 2 * 0.011, TROPFEN, 1.6, boden);
    }
  }
  aktualisieren(dt) {
    if (this.an <= 0) { if (this.netz.visible) this.netz.visible = false; return; }
    this.an -= dt; this.netz.visible = true;
    for (let k = 0; k < this.n; k++) {
      if (this.leben[k] <= 0) continue;
      const i = k * 3, typ = this.art[k * 4 + 1]; this.leben[k] -= dt; this.art[k * 4 + 2] = Math.max(0, this.leben[k] / this.dauer[k]);
      if (typ === FAECHER) continue;   // steht: v ist nur seine Richtung
      const br = Math.exp(-BREMSE[typ] * dt), w = TREIBT[typ] * (1 - this.art[k * 4 + 2]); this.v[i + 1] -= SINKT[typ] * dt; this.v[i] *= br; this.v[i + 2] *= br; if (typ === WOLKE || typ === STAUB) this.v[i + 1] *= br;
      this.ort[i] += (this.v[i] + WIND.x * w) * dt; this.ort[i + 1] += this.v[i + 1] * dt; this.ort[i + 2] += (this.v[i + 2] + WIND.z * w) * dt;
      if (typ === TROPFEN && this.ort[i + 1] <= this.boden[k]) { this.leben[k] = this.art[k * 4 + 2] = 0; if (this.art[k * 4] > 0.008) this.landen?.(this.ort[i], this.ort[i + 2], this.art[k * 4], this.v[i], this.v[i + 2]); }
    }
    for (const a of this.at) a.needsUpdate = true;
  }
}

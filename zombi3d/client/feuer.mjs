// 0.57.0 Flammen (Molotow, brennende Wracks): aufrechte Flächen, die sich zur Kamera drehen; ein Shader lässt darauf aus laufendem Rauschen Feuerzungen züngeln.
// Dazu je Brandfläche ein Bodenfleck, der erst glüht und danach als Ruß ausklingt. Alles selbst gerechnet (keine Bilddateien). Netze und Shader stehen von Anfang an in der Szene.
import * as THREE from 'three';

export const FLAMMEN_MAX = 120;
const BODEN_FLECKEN = 4, RUSS_BLEIBT = 40;   // gleichzeitige Brandflecken; s, die der Ruß nach dem Feuer noch sichtbar ist

// kachelbares Wertrauschen (zwei Oktaven je Kanal reichen, der Shader mischt zwei Abtastungen)
function rauschTextur(G = 128) {
  let s = 11; const zufall = () => (s = (s * 48271) % 2147483647) / 2147483647;
  const px = new Uint8Array(G * G * 4), glatt = t => t * t * (3 - 2 * t);
  const oktaven = [[8, 0.55], [16, 0.3], [32, 0.15]].map(([n, anteil]) => ({ n, anteil, w: Float32Array.from({ length: n * n }, zufall) }));
  for (let y = 0; y < G; y++) for (let x = 0; x < G; x++) {
    let v = 0;
    for (const { n, anteil, w } of oktaven) {
      const gx = x / G * n, gy = y / G * n, x0 = Math.floor(gx), y0 = Math.floor(gy), fx = glatt(gx - x0), fy = glatt(gy - y0), q = (a, b) => w[(b % n) * n + (a % n)];
      v += anteil * ((q(x0, y0) * (1 - fx) + q(x0 + 1, y0) * fx) * (1 - fy) + (q(x0, y0 + 1) * (1 - fx) + q(x0 + 1, y0 + 1) * fx) * fy);
    }
    px.fill(Math.round(v * 255), (y * G + x) * 4, (y * G + x) * 4 + 4);
  }
  const t = new THREE.DataTexture(px, G, G); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.magFilter = THREE.LinearFilter; t.minFilter = THREE.LinearMipmapLinearFilter; t.generateMipmaps = true; t.needsUpdate = true;
  return t;
}
// Farben vormultipliziert: leuchtet (addiert) und deckt zugleich etwas – so bleiben die Flammen auch am hellen Tag sichtbar
const VORMULTIPLIZIERT = { transparent: true, depthWrite: false, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor };
const FLAMME_VERTEX = `
attribute vec3 aOrt; attribute vec4 aMass;
varying vec2 vUv; varying float vSaat; varying float vStaerke;
void main() {
  vec3 zurKamera = cameraPosition - aOrt;
  vec3 rechts = normalize(vec3(zurKamera.z, 0.0, -zurKamera.x) + vec3(1e-5, 0.0, 0.0));
  vec3 welt = aOrt + rechts * position.x * aMass.x + vec3(0.0, position.y * aMass.y, 0.0);
  vec4 mv = viewMatrix * vec4(welt, 1.0);
  vUv = vec2(position.x, position.y); vSaat = aMass.z;
  vStaerke = aMass.w * smoothstep(0.4, 2.0, -mv.z);   // dicht vor der Kamera ausblenden
  gl_Position = projectionMatrix * mv;
}`;
const FLAMME_FRAGMENT = `
uniform sampler2D karte; uniform float zeit;
varying vec2 vUv; varying float vSaat; varying float vStaerke;
void main() {
  float y = vUv.y, t = zeit + vSaat * 7.0;
  float n1 = texture2D(karte, vec2(vUv.x * 0.55 + vSaat, y * 0.5 - t * 0.85)).r;
  float n2 = texture2D(karte, vec2(vUv.x * 1.3 - vSaat * 3.0, y * 1.1 - t * 1.7)).r;
  float x = vUv.x + (n1 - 0.5) * 0.55 * y + sin(t * 3.1 + y * 5.0) * 0.05 * y;            // Zunge schwankt, oben stärker
  float breite = 0.46 * pow(max(1.0 - y, 0.0), 0.65) * (0.55 + 0.45 * smoothstep(0.0, 0.25, y));
  float hitze = 1.0 - abs(x) / max(breite, 0.001) + (n1 + n2 - 1.0) * 1.9 - y * 0.35;     // ausgefranst, oben reißen Fetzen ab
  float a = smoothstep(0.0, 0.5, hitze) * smoothstep(0.0, 0.14, y) * smoothstep(1.0, 0.8, y) * smoothstep(0.5, 0.4, abs(vUv.x)) * vStaerke;
  if (a < 0.004) discard;
  float k = clamp(hitze * 0.9 - y * 0.45 + (n2 - 0.5) * 0.4, 0.0, 1.0);
  vec3 farbe = mix(vec3(0.35, 0.015, 0.0), vec3(1.0, 0.18, 0.0), smoothstep(0.0, 0.35, k));
  farbe = mix(farbe, vec3(1.0, 0.55, 0.04), smoothstep(0.3, 0.65, k));
  farbe = mix(farbe, vec3(1.0, 0.86, 0.42), smoothstep(0.72, 1.0, k));
  gl_FragColor = vec4(farbe * a, a * 0.72);
  #include <colorspace_fragment>
}`;
const BODEN_VERTEX = `varying vec2 vUv; varying float vWeit; void main() { vUv = uv; vec4 mv = modelViewMatrix * vec4(position, 1.0); vWeit = -mv.z; gl_Position = projectionMatrix * mv; }`;
const BODEN_FRAGMENT = `
uniform sampler2D karte; uniform float zeit; uniform float glut; uniform float russ; uniform float saat;
varying vec2 vUv;
void main() {
  vec2 p = vUv * 2.0 - 1.0;
  float n = texture2D(karte, vUv * 1.4 + saat).r, m = texture2D(karte, vUv * 3.1 - saat + vec2(zeit * 0.05, zeit * 0.03)).r;
  float rand = smoothstep(1.0, 0.55, length(p) + (n - 0.5) * 0.9);
  if (rand < 0.004) discard;
  float a = rand * russ * (0.45 + 0.5 * n);
  float g = rand * glut * smoothstep(0.42, 0.75, m) * (0.7 + 0.3 * sin(zeit * 9.0 + n * 20.0));
  vec3 farbe = vec3(0.012, 0.009, 0.007) * a + vec3(1.0, 0.25, 0.02) * g + vec3(0.25, 0.05, 0.0) * rand * glut * 0.5;
  gl_FragColor = vec4(farbe, a);
  #include <colorspace_fragment>
}`;

export class Flammen {
  constructor(scene, max = FLAMMEN_MAX) {
    this.max = max; this.n = 0; this.zeit = 0; const karte = rauschTextur();
    const g = new THREE.InstancedBufferGeometry(), q = new THREE.PlaneGeometry(1, 1).translate(0, 0.5, 0);
    g.index = q.index; g.setAttribute('position', q.attributes.position);
    const attr = (name, breit) => { const a = new THREE.InstancedBufferAttribute(new Float32Array(max * breit), breit); a.setUsage(THREE.DynamicDrawUsage); g.setAttribute(name, a); return a; };
    this.ort = attr('aOrt', 3); this.mass = attr('aMass', 4); g.instanceCount = 1;
    this.mat = new THREE.ShaderMaterial({ vertexShader: FLAMME_VERTEX, fragmentShader: FLAMME_FRAGMENT, uniforms: { karte: { value: karte }, zeit: { value: 0 } }, side: THREE.DoubleSide, ...VORMULTIPLIZIERT });
    this.netz = new THREE.Mesh(g, this.mat); this.netz.frustumCulled = false; this.netz.renderOrder = 10; scene.add(this.netz);
    // Bodenflecken: feste Netze, die beim Brand an das Gelände gelegt werden
    this.flecken = Array.from({ length: BODEN_FLECKEN }, () => {
      const mat = new THREE.ShaderMaterial({ vertexShader: BODEN_VERTEX, fragmentShader: BODEN_FRAGMENT, uniforms: { karte: { value: karte }, zeit: this.mat.uniforms.zeit, glut: { value: 0 }, russ: { value: 0 }, saat: { value: 0 } }, polygonOffset: true, polygonOffsetFactor: -4, polygonOffsetUnits: -4, side: THREE.DoubleSide, ...VORMULTIPLIZIERT });
      const m = new THREE.Mesh(new THREE.PlaneGeometry(2, 2, 14, 14), mat); m.frustumCulled = false; m.renderOrder = 2; scene.add(m);
      return { m, an: false, t: 0, dauer: 0 };
    });
    this.bilder = 0;
  }
  // eine Flamme für dieses Bild: Fußpunkt, Breite und Höhe (m), saat 0..1, staerke 0..1
  setze(x, y, z, breite, hoehe, saat, staerke) {
    if (this.n >= this.max || staerke <= 0.01) return;
    const i = this.n++; this.ort.array.set([x, y, z], i * 3); this.mass.array.set([breite, hoehe, saat, staerke], i * 4);
  }
  // Brandfleck um p mit Radius r, der dauer s glüht
  fleck(p, r, dauer, gelaende) {
    const f = this.flecken.find(q => !q.an) ?? this.flecken.reduce((a, b) => (b.t > a.t ? b : a));
    const ort = f.m.geometry.attributes.position, uv = f.m.geometry.attributes.uv;
    for (let i = 0; i < ort.count; i++) {
      const x = p[0] + (uv.getX(i) * 2 - 1) * r, z = p[2] + (uv.getY(i) * 2 - 1) * r;
      ort.setXYZ(i, x, gelaende.hoeheAn(x, z, 0) + 0.05, z);
    }
    ort.needsUpdate = true; f.an = true; f.t = 0; f.dauer = dauer; f.m.visible = true; f.m.material.uniforms.saat.value = Math.random();
  }
  // nach allen setze()-Aufrufen eines Bildes
  fertig(dt) {
    this.zeit = (this.zeit + dt) % 600; this.mat.uniforms.zeit.value = this.zeit;
    if (!this.n) this.mass.array.fill(0, 0, 4);
    this.netz.geometry.instanceCount = Math.max(1, this.n); this.n = 0; this.ort.needsUpdate = this.mass.needsUpdate = true;
    this.bilder++;
    for (const f of this.flecken) {
      if (!f.an) { if (this.bilder > 3) f.m.visible = false; continue; }   // die ersten Bilder sichtbar (unsichtbar leer): Shader sofort übersetzen
      f.t += dt; const nach = f.t - f.dauer;
      if (nach > RUSS_BLEIBT) { f.an = false; f.m.visible = false; continue; }
      const u = f.m.material.uniforms;
      u.glut.value = Math.max(0, Math.min(1, f.t * 5, (f.dauer + 3 - f.t) / 4)) * (1 - 0.5 * Math.min(1, f.t / Math.max(1, f.dauer)));
      u.russ.value = 0.85 * Math.max(0, Math.min(1, f.t * 1.5, (RUSS_BLEIBT - nach) / 10));
    }
  }
}

// Fußpunkte einer runden Brandfläche: gleichmäßig verteilt (Sonnenblume), innen höher
export function flammenKreis(n, radius) {
  return Array.from({ length: n }, (_, i) => {
    const a = i * 2.39996, r = Math.sqrt((i + 0.5) / n), innen = 1 - r;
    return { x: Math.sin(a) * r * radius, z: Math.cos(a) * r * radius, b: 0.75 + (i * 7 % 5) * 0.12 + innen * 0.35, h: 0.7 + (i * 11 % 7) * 0.09 + innen * 0.9, saat: (i * 0.6180339) % 1 };
  });
}

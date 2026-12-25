// 24.12. Gregor: „Ich möchte, dass die Ränder der jeweiligen Weltkarte nicht einfach aufhören, sondern in ein verblassendes Luftbild übergehen und im Dunst und in Wolken verschwinden.“
// (a) randDunst(material): alles hinter dem Kartenrand (Gelände mit Luftbild, Häuser, Bäume, Wasser der Kulisse) geht mit dem Abstand vom Rand in die Farbe des Dunstes über, bei AB..BIS m;
// die Kulisse endet bei 500 m, also hinter dem Punkt, an dem nichts mehr zu sehen ist. (b) Wolkenkranz: niedrige Dunstbänke rund um die Karte, ein Zeichenaufruf, treiben langsam.
import * as THREE from 'three';

export const AB = 90, BIS = 430;
export const RAND_U = { value: new THREE.Vector4(-1e6, -1e6, 1e6, 1e6) };   // xw, zn, xe, zs der Karte; ohne Kulisse wirkungslos
export const RAND_KOPF = `uniform vec4 uWeltRand;
float randFern(vec2 q) { vec2 d = max(max(uWeltRand.xy - q, q - uWeltRand.zw), 0.0); float r = length(d);
 return smoothstep(${AB.toFixed(1)}, ${BIS.toFixed(1)}, r + min(1.0, r / 60.0) * 34.0 * sin(q.x * 0.019 + 1.7 * sin(q.y * 0.011)) * sin(q.y * 0.017 + 1.3 * sin(q.x * 0.013))); }`;   // wellig: keine schnurgerade Dunstkante
export const RAND_ENDE = `#include <fog_fragment>
 #ifdef USE_FOG
 gl_FragColor.rgb = mix(gl_FragColor.rgb, fogColor, randFern(vRandO));
 #endif`;
export function randDunst(mat, key = 'rand') {
  mat.onBeforeCompile = sh => {
    sh.uniforms.uWeltRand = RAND_U;
    sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nvarying vec2 vRandO;').replace('#include <project_vertex>', '#include <project_vertex>\n vRandO = (modelMatrix * vec4(transformed, 1.0)).xz;');
    sh.fragmentShader = sh.fragmentShader.replace('#include <common>', `#include <common>\nvarying vec2 vRandO;\n${RAND_KOPF}`).replace('#include <fog_fragment>', RAND_ENDE);
  };
  mat.customProgramCacheKey = () => key; return mat;
}

// weiche Wolke aus vielen Kreisen, unten flach auslaufend (eigene Zeichnung)
function wolkenBild() {
  const c = document.createElement('canvas'); c.width = 512; c.height = 256; const g = c.getContext('2d'); let s = 7; const r = () => (s = (s * 16807) % 2147483647) / 2147483647;
  for (let i = 0; i < 190; i++) {
    const u = r() * 2 - 1, x = 256 + u * 205, h = Math.sqrt(1 - u * u), y = 215 - r() * 150 * h, R = 22 + r() * 40 * h, a = 0.05 + r() * 0.09, k = g.createRadialGradient(x, y, 0, x, y, R);
    k.addColorStop(0, `rgba(255,255,255,${a})`); k.addColorStop(1, 'rgba(255,255,255,0)'); g.fillStyle = k; g.fillRect(0, 0, 512, 256);
  }
  g.globalCompositeOperation = 'destination-in'; const l = g.createLinearGradient(0, 0, 0, 256); l.addColorStop(0, 'rgba(0,0,0,1)'); l.addColorStop(0.78, 'rgba(0,0,0,1)'); l.addColorStop(1, 'rgba(0,0,0,0)'); g.fillStyle = l; g.fillRect(0, 0, 512, 256);
  const q = g.createLinearGradient(0, 0, 512, 0); q.addColorStop(0, 'rgba(0,0,0,0)'); q.addColorStop(0.16, 'rgba(0,0,0,1)'); q.addColorStop(0.84, 'rgba(0,0,0,1)'); q.addColorStop(1, 'rgba(0,0,0,0)'); g.fillStyle = q; g.fillRect(0, 0, 512, 256);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.NoColorSpace; return t;
}

export class Wolkenkranz {
  // R: Kartenrahmen; hoeheAn(x, z): Gelände der Kulisse; hoch: Faktor der Höhe (mit Alpen am Horizont niedriger, damit die Berge zu sehen bleiben)
  constructor({ scene, R, hoeheAn, hoch = 1, sparsam = false }) {
    const n = sparsam ? 26 : 64, geo = new THREE.InstancedBufferGeometry(), p = new THREE.PlaneGeometry(1, 1).translate(0, 0.42, 0); geo.index = p.index; geo.setAttribute('position', p.attributes.position); geo.setAttribute('uv', p.attributes.uv);
    let s = 41; const r = () => (s = (s * 16807) % 2147483647) / 2147483647, ort = [], mass = [], cx = R.cx, cz = R.cz, halb = R.g / 2;
    for (let i = 0; i < n; i++) {
      const w = (i + r() * 0.8) / n * Math.PI * 2, st = halb + 285 + r() * 175, c = Math.cos(w), q = Math.sin(w), f = 1 / Math.pow(Math.pow(Math.abs(c), 5) + Math.pow(Math.abs(q), 5), 0.2);   // Ring als abgerundetes Quadrat
      const x = cx + c * st * f, z = cz + q * st * f, b = 170 + r() * 190; ort.push(x, hoeheAn(x, z) - 4 + r() * 10 * hoch, z); mass.push(b, b * (0.17 + r() * 0.13) * hoch, r() < 0.5 ? -1 : 1, 0.66 + r() * 0.34);
    }
    geo.setAttribute('aOrt', new THREE.InstancedBufferAttribute(new Float32Array(ort), 3)); geo.setAttribute('aMass', new THREE.InstancedBufferAttribute(new Float32Array(mass), 4)); geo.instanceCount = n;
    this.u = { tBild: { value: wolkenBild() }, uFarbe: { value: new THREE.Color() }, uZeit: { value: 0 }, uFern: { value: 700 }, uDicht: { value: 1 } };
    this.netz = new THREE.Mesh(geo, new THREE.ShaderMaterial({
      uniforms: this.u, transparent: true, depthWrite: false, side: THREE.DoubleSide,
      vertexShader: `attribute vec3 aOrt; attribute vec4 aMass; uniform float uZeit; varying vec2 vU; varying float vA; uniform float uFern;
void main() { vec3 o = aOrt; o.x += 26.0 * sin(uZeit * 0.006 + aOrt.z * 0.05); o.z += 26.0 * cos(uZeit * 0.005 + aOrt.x * 0.05);
 vec3 zu = cameraPosition - o; vec3 re = normalize(vec3(zu.z, 0.0, -zu.x) + 1e-5); vec3 w = o + re * position.x * aMass.x * aMass.z + vec3(0.0, position.y * aMass.y, 0.0);
 float d = length(zu); vA = aMass.w * smoothstep(60.0, 190.0, d) * (1.0 - smoothstep(uFern * 0.72, uFern * 0.95, d)); vU = uv; gl_Position = projectionMatrix * viewMatrix * vec4(w, 1.0); }`,
      fragmentShader: `uniform sampler2D tBild; uniform vec3 uFarbe; uniform float uDicht; varying vec2 vU; varying float vA;
void main() { float a = texture2D(tBild, vU).a * vA * uDicht; if (a < 0.004) discard; gl_FragColor = vec4(uFarbe * mix(0.97, 1.13, smoothstep(0.1, 0.75, vU.y)), a);
 #include <tonemapping_fragment>
 #include <colorspace_fragment>
}` }));
    this.netz.frustumCulled = false; this.netz.renderOrder = 1.5; this.netz.name = 'wolkenkranz'; scene.add(this.netz);   // nach Himmelskuppel (undurchsichtig) und Meer (1), aber vor allem Rauch und Feuer (ab 2): die hinterlassen keine Tiefe, sonst liegt der ferne Dunst als heller Streifen über jeder Explosion (Gregor 25.12.)
  }
  vorBild(kamera, nebelFarbe, zeit = performance.now() / 1000) { this.u.uFarbe.value.copy(nebelFarbe); this.u.uZeit.value = zeit % 20000; this.u.uFern.value = kamera.far; }
}

// Zerstörte Militärfahrzeuge und große Fahrzeuge (Gregor 17.12.: „die zerstörten Feindfahrzeuge müssen besser erkennbar sein, mehr brandschäden oder löcher, zerfetzte antriebsteile
// oder kettenschäden“). Vorher nur grau gefleckt (sah aus wie Wintertarnung) oder schwarz. Jetzt: ausgeglühter Rost, weiße Asche, Ruß aus Löchern und Luken; echte Löcher mit
// aufgebogenem Blech; verbeulte Wanne; eine Kette gerissen und abgerollt, Laufrollen daneben; Reifen verbrannt, ein Rad abgerissen, der Wagen liegt schief auf den Felgen; Blechteile ringsum.
// Alles rechnet in Metern im Rahmen der Wanne (vorn +z, links +x, Boden y = 0). Maße der Räder und Ketten am Modell gemessen. Nur Darstellung, für alle Spieler gleich (aus der Fahrzeugnummer).
import { sperrAtlas, SPERR_GLSL } from './sperrbild.mjs';
import * as THREE from 'three';
import { Teile, lageM, messer, reifenBauen, rolleBauen } from './panzerteile.mjs';
import { hash01 } from '../gemeinsam/front.mjs';
import { FAHRZEUGE, WEICH } from '../gemeinsam/fahrzeuge.mjs';
import { glasBand } from '../gemeinsam/walzen.mjs';

const N_LOCH = 7, N_RAD = 8;
// Räder: x innen/außen, Radius, z der Achsen. Ketten: ab = Riss (davor fehlt die Kette), rollen = freigelegte Laufrollen [z], vorn = Leit-/Treibrad [y, z], r Radius, oben = Höhe des Obertrums
export const FAHRWERK_WRACK = {
  grad: { x: [0.64, 1.05], r: 0.6, z: [-2.4, -1.0, 2.4] }, panzir: { x: [0.79, 1.22], r: 0.67, z: [-3.6, -2.2, 1.8, 3.8] }, buk: { x: [1.07, 1.57], r: 0.68, z: [-3.2, -1.8, 2.8] },
  smerch: { x: [1.09, 1.73], r: 0.74, z: [-4.8, -2.6, 1.0, 3.4] }, iskander: { x: [0.82, 1.46], r: 0.74, z: [-4.2, -2.1, 1.7, 3.9] }, p15: { x: [0.69, 1.13], r: 0.56, z: [-2.2, -1.1, 2.5] },
  btr82: { x: [1.01, 1.41], r: 0.6, z: [-2.2, -1.0, 1.0, 2.4] }, kamaz: { x: [0.9, 1.49], r: 0.53, z: [-2.8, -1.3, 2.4] }, boxer: { x: [1.05, 1.5], r: 0.64, z: [-2.7, -1.2, 0.8, 2.4] }, skyranger: { x: [1.05, 1.5], r: 0.64, z: [-2.7, -1.2, 0.8, 2.4] },
  unimog: { x: [0.6, 1.03], r: 0.56, z: [-1.3, 1.9] }, bus: { x: [0.88, 1.22], r: 0.48, z: [-2.8, 3.1] }, feuerwehr: { x: [0.91, 1.38], r: 0.5, z: [-1.7, 2.2] }, iveco: { x: [0.75, 0.99], r: 0.38, z: [-1.1, 2.1] },
  t80: { x: [1.03, 1.6], r: 0.36, ab: 0.1, rollen: [0.5, 1.3], vorn: [0.66, 1.98], oben: 1.05 }, leopard: { x: [1.06, 1.67], r: 0.35, ab: 0.2, rollen: [0.65, 1.42], vorn: [0.7, 2.25], oben: 1.05 },
  marder: { x: [1.22, 1.73], r: 0.33, ab: 0.45, rollen: [0.95, 1.7], vorn: [0.7, 2.7], oben: 1.05 }, puma: { x: [0.95, 1.58], r: 0.33, ab: 0.25, rollen: [1.1, 1.8], vorn: [0.7, 2.65], oben: 1.0 },
  pzh: { x: [1.12, 1.65], r: 0.355, ab: -0.1, rollen: [0.44, 1.2], vorn: [0.985, 1.97], oben: 1.2 },
  bueffel: { x: [1.0, 1.58], r: 0.35, ab: 0.0, rollen: [0.45, 1.2], vorn: [0.7, 2.05], oben: 1.05 },   // Leopard-Laufwerk, Wannenmitte 0,22 m weiter vorn
};
// Planen, die verbrennen (nur die Bögen bleiben): z von, bis, ab Höhe
const PLANE = { kamaz: [-3.75, 1.02, 1.98], unimog: [-2.7, 0.2, 1.75] };

const KOPF = `
varying vec3 vWP; varying vec3 vWN; varying vec3 vFb; uniform float uGlasFarbe; uniform vec3 uBand; uniform vec4 uLoch[${N_LOCH}]; uniform vec4 uRad[${N_RAD}]; uniform vec2 uRadX; uniform vec4 uKette; uniform vec4 uPlane; uniform float uGlut;
float wsH(vec3 p){ p = fract(p * 0.3183099 + 0.1); p *= 17.0; return fract(p.x * p.y * p.z * (p.x + p.y + p.z)); }
float wsN(vec3 x){ vec3 i = floor(x), f = fract(x); f = f * f * (3.0 - 2.0 * f);
  return mix(mix(mix(wsH(i), wsH(i + vec3(1,0,0)), f.x), mix(wsH(i + vec3(0,1,0)), wsH(i + vec3(1,1,0)), f.x), f.y), mix(mix(wsH(i + vec3(0,0,1)), wsH(i + vec3(1,0,1)), f.x), mix(wsH(i + vec3(0,1,1)), wsH(i + vec3(1,1,1)), f.x), f.y), f.z); }
`;
const ECKE = `
uniform mat4 uInv; uniform float uBeule; attribute vec4 color; varying vec3 vWP; varying vec3 vWN; varying vec3 vFb;
float wvH(vec3 p){ p = fract(p * 0.3183099 + 0.1); p *= 17.0; return fract(p.x * p.y * p.z * (p.x + p.y + p.z)); }
float wvN(vec3 x){ vec3 i = floor(x), f = fract(x); f = f * f * (3.0 - 2.0 * f);
  return mix(mix(mix(wvH(i), wvH(i + vec3(1,0,0)), f.x), mix(wvH(i + vec3(0,1,0)), wvH(i + vec3(1,1,0)), f.x), f.y), mix(mix(wvH(i + vec3(0,0,1)), wvH(i + vec3(1,0,1)), f.x), mix(wvH(i + vec3(0,1,1)), wvH(i + vec3(1,1,1)), f.x), f.y), f.z); }
`;
// rahmen: Matrix4 Welt → Wanne (wird von außen nachgeführt)
// glas: Scheiben sind im Modell nur bläulich gefärbte Flächen (Bus, Eckpunktfarben) – dann diese Flächen wegschneiden
// karte, farben, band: Autos (26.12.) – ihre Scheiben sind dunkle Stellen im Bild der Karosserie zwischen Höhe band[0] und band[1] (m); farben: Eckpunktfarben gehören dazu
export function brandStoff(rahmen, { loecher = [], raeder = [], radX = [0, 0], kette = null, plane = null, beule = 0, glas = false, karte = null, farben = false, band = null } = {}) {
  const v4 = (l, n) => Array.from({ length: n }, (_, i) => new THREE.Vector4(...(l[i] ?? [0, -99, 0, 0])));
  const u = { uInv: { value: rahmen }, uBeule: { value: beule }, uLoch: { value: v4(loecher, N_LOCH) }, uRad: { value: v4(raeder, N_RAD) }, uRadX: { value: new THREE.Vector2(...radX) }, uKette: { value: new THREE.Vector4(...(kette ?? [0, 0, 0, 0])) }, uPlane: { value: new THREE.Vector4(...(plane ?? [0, 0, 0]), plane ? 1 : 0) }, uGlut: { value: 0 }, uGlasFarbe: { value: glas ? 1 : 0 }, uBand: { value: new THREE.Vector3(...(band ?? [0, 0]), farben ? 1 : 0) } };
  const m = new THREE.MeshStandardMaterial({ name: karte ? 'brandauto' : 'brandwrack', map: karte, color: 0xffffff, roughness: 0.97, metalness: 0.05, side: THREE.DoubleSide, envMapIntensity: 0.25 }); m.userData.glut = u.uGlut;
  m.onBeforeCompile = sh => {
    Object.assign(sh.uniforms, u); sh.uniforms.tSpC = { value: sperrAtlas().c };   // 20.12. P6: echte Rosttextur als Feinstruktur (client/sperrbild.mjs, ambientCG Metal064 CC0)
    sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>' + ECKE).replace('#include <begin_vertex>', `#include <begin_vertex>
      mat4 zuW = uInv * modelMatrix; vWP = (zuW * vec4(position, 1.0)).xyz; vWN = normalize(mat3(zuW) * normal);
      vFb = color.rgb;   // 20.12. Gregor: „Scheiben sollten geplatzt bzw. weg sein“ – Bus: Scheiben = die einzigen Flächen mit kaum Rot und etwas Blau (Karosserie hell, Schürze/Dach schwarz)
      if (uBeule > 0.0) { vec3 q = vWP * 1.15, off = vec3(wvN(q), wvN(q + 17.3), wvN(q + 41.7)) - 0.5; off.y = off.y * 0.8 - 0.1; transformed += inverse(mat3(zuW)) * (off * uBeule * smoothstep(0.35, 0.9, vWP.y)); }`);
    sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>' + KOPF + 'uniform sampler2D tSpC;' + SPERR_GLSL)
      .replace('#include <map_fragment>', `
      vec3 wp = vWP; float ax = abs(wp.x), wf = wsN(wp * 3.1), wfein = wsN(wp * 13.0), wgrob = wsN(wp * 0.95 + 3.0);
      #ifdef USE_MAP
      if (wp.y > uBand.x && wp.y < uBand.y && wsN(wp * 7.0) < 0.86) { vec3 lack = texture2D(map, vMapUv).rgb * mix(vec3(1.0), vFb, uBand.z); if (dot(lack, vec3(0.21, 0.72, 0.07)) < 0.075) {
        vec3 wn = normalize(vWN); float holm = min(1.0, (uBand.y - wp.y) / (uBand.y - uBand.x)), qx = abs(wn.x);   // Dachsäulen bleiben stehen: an den Ecken zwischen Front- und Seitenscheibe und in der Mitte der Seite
        if (!((qx > 0.42 && qx < 0.8) || (qx >= 0.8 && abs(wp.z + 0.12 + holm * 0.04) < 0.055))) discard; } }
      #endif
      if (uGlasFarbe > 0.5 && vFb.r < 0.1 && vFb.b - vFb.r > 0.02 && wsN(wp * 7.0) < 0.84) discard;   // geplatzte Scheiben, nur einzelne Scherben bleiben im Rahmen
      if (ax > uRadX.x && ax < uRadX.y) for (int i = 0; i < ${N_RAD}; i++) { vec4 q = uRad[i]; if (q.w > 0.0 && q.x * wp.x > 0.0 && length(wp.yz - q.yz) < q.w) discard; }
      if (uKette.w > 0.0 && wp.x * uKette.x > uKette.w && wp.y < uKette.z + (wf - 0.5) * 0.35 && wp.z > uKette.y + (wsN(wp * vec3(1.0, 5.0, 5.0)) - 0.5) * 0.35) discard;
      if (uPlane.w > 0.0 && wp.z > uPlane.x && wp.z < uPlane.y && wp.y > uPlane.z + (wsN(wp * 4.0) - 0.4) * 0.5) { float rb = abs(fract((wp.z - uPlane.x) / 0.92) - 0.5); if (rb < 0.455 && wsN(wp * 1.4 + 7.0) * 0.75 + wfein * 0.25 > 0.2) discard; }
      vec3 wnn = normalize(vWN) * (gl_FrontFacing ? 1.0 : -1.0); float oben = smoothstep(0.2, 0.9, wnn.y), russ = 0.0, rand = 0.0, glut = 0.0;
      for (int i = 0; i < ${N_LOCH}; i++) { vec4 L = uLoch[i]; if (L.w <= 0.0) continue; vec3 q = wp - L.xyz; float d = length(q) / L.w, j = 0.72 + 0.5 * wsN(q * 2.6 / L.w + L.xyz * 5.0); if (d < j) discard;
        rand = max(rand, 1.0 - smoothstep(0.03, 0.16, d - j)); russ = max(russ, 1.25 - smoothstep(0.4, 2.6, d - j + wf * 0.5));
        float breit = length(q.xz) / (L.w * (1.0 + max(q.y, 0.0) * 0.9)); if (q.y > 0.0) russ = max(russ, (1.0 - smoothstep(0.7, 1.5, breit + wf * 0.4)) * (1.0 - smoothstep(0.5, 2.2, q.y)));   // Rußfahne nach oben
        glut = max(glut, 1.0 - smoothstep(0.0, 0.9, d - j)); }
      float strich = wsN(vec3(wp.x * 7.0, wp.y * 0.8, wp.z * 7.0));
      vec3 wc = mix(vec3(0.085, 0.045, 0.026), vec3(0.3, 0.14, 0.058), smoothstep(0.25, 0.75, wf * 0.65 + wfein * 0.35));   // ausgeglühter Stahl   // 20.12. Gregor (Farben prüfen): heller, rostiger – Fotos ausgebrannter Panzer: rostbraun, aschgrau, Lackreste, Ruß nur stellenweise
      wc = mix(wc, vec3(0.42, 0.2, 0.075), smoothstep(0.62, 0.86, strich) * 0.6);
      wc = mix(wc, vec3(0.17, 0.17, 0.11) * (0.8 + 0.4 * wfein), smoothstep(0.3, 0.14, wgrob + (wf - 0.5) * 0.2) * (1.0 - oben) * 0.75);   // Reste des Tarnlacks an geschützten Seiten
      float asche = smoothstep(0.56, 0.76, wgrob + (wf - 0.5) * 0.35) * (0.15 + 0.85 * oben); wc = mix(wc, vec3(0.46, 0.44, 0.41) * (0.75 + 0.35 * wfein), asche * 0.82);
      russ = max(russ, smoothstep(0.5, 0.7, wsN(wp * 1.25 + 31.0) + (wf - 0.5) * 0.3) * 0.75); russ = max(russ, (1.0 - smoothstep(0.1, 0.75, wp.y)) * 0.45);
      wc = mix(wc, vec3(0.018, 0.016, 0.014), clamp(russ, 0.0, 1.0) * 0.9); wc = mix(wc, vec3(0.22, 0.2, 0.18), rand * step(0.35, wfein) * 0.6);
      { vec3 rt = sperrTri(tSpC, vec2(0.5, 0.5), wp, vWN, 0.7); float rl = dot(rt, vec3(0.3, 0.59, 0.11)); wc *= mix(vec3(1.0), mix(vec3(rl), rt, 0.6) / 0.155, 0.4 * (1.0 - asche * 0.7)); }
      #ifdef USE_MAP
      wc = mix(wc, vec3(dot(wc, vec3(0.3, 0.59, 0.11))) * vec3(1.08, 0.98, 0.9), 0.55);   // dünnes Autoblech: grau verascht, der Rost kommt fleckig durch
      if (uBand.y > uBand.x) wc *= 1.0 - 0.75 * smoothstep(uBand.x - 0.32, uBand.x + 0.05, wp.y + (wf - 0.5) * 0.3) * (1.0 - oben) ;   // Ruß über den Fensteröffnungen
      #endif
      wc *= mix(0.45, 1.0, smoothstep(-0.7, 0.3, wnn.y)); if (!gl_FrontFacing) wc = vec3(0.012, 0.010, 0.009) + wc * 0.06;
      diffuseColor.rgb = wc;`)
      .replace('#include <normal_fragment_maps>', '#include <normal_fragment_maps>\n normal = normalize(normal + (vec3(wsN(vWP * 6.0), wsN(vWP * 6.0 + 9.0), wsN(vWP * 6.0 + 21.0)) - 0.5) * 0.38);')
      .replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\n totalEmissiveRadiance += vec3(1.0, 0.25, 0.04) * uGlut * smoothstep(0.5, 0.8, wsN(wp * 9.0)) * glut * glut * (gl_FrontFacing ? 0.0 : 2.4);');
  };
  m.customProgramCacheKey = () => (karte ? 'brandauto2' : 'brandwrack3'); return m;
}

// die Brandstoffe beim Laden übersetzen (für die ersten Bilder tief unter der Karte), sonst ruckelt der erste Treffer
export function brandVorwaermen(karte) {
  const aus = new THREE.Group(); for (const k of [null, karte]) { if (k === undefined) continue; const g = new THREE.BufferGeometry(); for (const [n, z] of [['position', 3], ['normal', 3], ['uv', 2]]) g.setAttribute(n, new THREE.BufferAttribute(new Float32Array(3 * z), z)); const m = new THREE.Mesh(g, brandStoff(new THREE.Matrix4(), { karte: k })); m.frustumCulled = false; m.castShadow = m.receiveShadow = true; aus.add(m); }
  return aus;
}
// fertiges Teil samt eigenen Farben dazu (dunkler: verbrannt)
function bunt1(t, g, m, d = 0.55) { g.applyMatrix4(m); const c = g.attributes.color; for (const v of g.attributes.position.array) t.p.push(v); for (const v of g.attributes.normal.array) t.n.push(v); for (const v of c.array) t.c.push(v * d); }
// aufgebogenes Blech um ein Loch: gezackte Dreiecke, n = Richtung nach außen
function blechKranz(t, [x, y, z, r], n, k, i) {
  const N = new THREE.Vector3(...n), U = new THREE.Vector3(Math.abs(n[1]) > 0.5 ? 1 : 0, Math.abs(n[1]) > 0.5 ? 0 : 1, 0), W = new THREE.Vector3().crossVectors(N, U), p = [], C = new THREE.Vector3(x, y, z), z0 = 7;
  for (let q = 0; q < z0; q++) {
    const h = a => hash01(k * 31 + i * 7 + q, a, 977), w = (q + h(1) * 0.4) / z0 * 6.283, b = (0.3 + h(2) * 0.3); if (h(7) < 0.3) continue; const R = r * (0.86 + h(3) * 0.2), l = r * (0.35 + h(4) * 0.6), auf = 0.5 + h(5) * 0.8;
    const P = (wi, ra, ho) => C.clone().addScaledVector(U, Math.cos(wi) * ra).addScaledVector(W, Math.sin(wi) * ra).addScaledVector(N, ho);
    const a = P(w - b, R, -0.03), c = P(w + b, R, -0.03), s = P(w + (h(6) - 0.5) * 0.3, R + l * Math.cos(auf), l * Math.sin(auf)), m = P(w, R * 1.02, 0.02);
    for (const v of [a, m, s, m, c, s]) p.push(v.x, v.y, v.z);
  }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(p, 3)); g.computeVertexNormals(); t.dazu(g, 0x888888);
}
// verbogenes Blechstück
function blechStueck(b, l, h) { const g = new THREE.PlaneGeometry(b, l, 3, 3).rotateX(-Math.PI / 2), p = g.attributes.position; for (let i = 0; i < p.count; i++) { const x = p.getX(i) / b, z = p.getZ(i) / l; p.setXYZ(i, p.getX(i) * (0.8 + 0.4 * h(i + 3)), (x * x * 0.5 + z * x * 0.5 + (h(i) - 0.5) * 0.12) * b, p.getZ(i) * (0.8 + 0.4 * h(i + 23))); } g.computeVertexNormals(); return g; }
function kettenGlied(t, m, b) { const a = (x, y, z) => m.clone().multiply(lageM(x, y, z)); t.kasten(b, 0.05, 0.13, 0x3d352c, a(0, 0.03, 0)); t.kasten(b * 0.36, 0.035, 0.1, 0x1b1a18, a(-b * 0.24, 0.07, 0)); t.kasten(b * 0.36, 0.035, 0.1, 0x1b1a18, a(b * 0.24, 0.07, 0)); t.kasten(0.07, 0.11, 0.07, 0x4b4034, a(0, 0.07, 0)); }
// ausgebrannte Felge (Achse x), dazu die Drähte der Karkasse
function felge(t, r, b, m) { const a = M => m.clone().multiply(M), R = r * 0.6, q = new THREE.Matrix4().makeRotationZ(Math.PI / 2); t.walze(R, b * 0.7, 0x777777, a(q), 18, R, true); for (const s of [-1, 1]) t.dazu(new THREE.TorusGeometry(R, r * 0.045, 5, 18).rotateY(Math.PI / 2).translate(s * b * 0.35, 0, 0), 0x777777, m); t.walze(R * 0.96, b * 0.12, 0x777777, a(q), 18); t.walze(r * 0.2, b * 0.8, 0x777777, a(q), 10); }
function draht(t, r, b, m, h) { for (let i = 0; i < 3; i++) t.dazu(new THREE.TorusGeometry(r * (0.66 + h(i) * 0.14), 0.011, 4, 20, 4.2 + h(i + 5) * 2).rotateY(Math.PI / 2 + (h(i + 9) - 0.5) * 0.35).translate((h(i + 13) - 0.5) * b * 0.8, -r * 0.08, 0), 0x777777, m); }

// Antennen und Stangen, die mit der Wanne in einem Netz stecken: zusammenhängende Teile (Dreiecke über gemeinsame Ecken
// und gleiche Lage verbunden), die quer < 7 cm und lang > 0,4 m sind, fallen im Wrack weg. Ergebnis je Geometrie gemerkt
// (teilt die Eckpunkt-Puffer mit dem Original, darum nie freigeben); null = nichts zu entfernen.
const TEILE = new WeakMap(), STAEBE = new WeakMap();
// Schritt 1 je Geometrie: zusammenhängende Teile mit Hüllquader (in Fahrzeugmetern) und die Stäbe darunter
function teileVon(geo, T) {
  if (TEILE.has(geo)) return TEILE.get(geo);
  const p = geo.attributes.position, n = p?.count ?? 0, ix = geo.index ? geo.index.array : null, nt = (ix ? ix.length : n) / 3 | 0;
  let erg = null;
  if (n > 0 && n < 200000) {
    const el = new Int32Array(n).map((_, i) => i), wurzel = i => { while (el[i] !== i) { el[i] = el[el[i]]; i = el[i]; } return i; }, eins = (a, b) => { a = wurzel(a); b = wurzel(b); if (a !== b) el[a] = b; };
    const v = new THREE.Vector3(), lage = new Map(), box = new Map(), ecke = (t, q) => ix ? ix[t * 3 + q] : t * 3 + q, W = new Float32Array(n * 3);
    for (let i = 0; i < n; i++) { v.fromBufferAttribute(p, i).applyMatrix4(T); W[i * 3] = v.x; W[i * 3 + 1] = v.y; W[i * 3 + 2] = v.z; const key = Math.round(v.x * 500) + ',' + Math.round(v.y * 500) + ',' + Math.round(v.z * 500), j = lage.get(key); if (j === undefined) lage.set(key, i); else eins(i, j); }
    for (let t = 0; t < nt; t++) { eins(ecke(t, 0), ecke(t, 1)); eins(ecke(t, 0), ecke(t, 2)); }
    for (let i = 0; i < n; i++) { const r = wurzel(i); let b = box.get(r); if (!b) box.set(r, b = [Infinity, Infinity, Infinity, -Infinity, -Infinity, -Infinity, 0]); for (let q = 0; q < 3; q++) { b[q] = Math.min(b[q], W[i * 3 + q]); b[q + 3] = Math.max(b[q + 3], W[i * 3 + q]); } b[6]++; }
    const weg = new Set();
    for (const [r, b] of box) { const dx = b[3] - b[0], dy = b[4] - b[1], dz = b[5] - b[2], d = [dx, dy, dz].sort((a, c) => a - c); if (b[6] < n * 0.2 && ((d[1] < 0.07 && d[2] > 0.4) || (dy > 0.4 && dx < 0.12 && dz < 0.12))) weg.add(r); }   // dünne Stäbe; senkrechte Antennen samt Fuß
    erg = { n, nt, ecke, wurzel, box, weg };
  }
  TEILE.set(geo, erg); return erg;
}
// Schritt 2: Stäbe und was an irgendeinem Stab des Fahrzeugs hing (Halter, Spitzen) fallen weg. Ergebnis je Geometrie
// gemerkt; es teilt die Eckpunkt-Puffer mit dem Original und wird darum nie freigegeben. null = nichts zu entfernen.
function ohneStaebe(geo, t, st) {
  if (STAEBE.has(geo)) return STAEBE.get(geo);
  let erg = null;
  if (t) {
    const { n, nt, ecke, wurzel, box } = t, weg = new Set(t.weg), an = (b, c, e) => b[0] < c[3] + e && b[3] > c[0] - e && b[1] < c[4] + e && b[4] > c[1] - e && b[2] < c[5] + e && b[5] > c[2] - e;
    for (const [r, b] of box) if (!weg.has(r) && Math.max(b[3] - b[0], b[4] - b[1], b[5] - b[2]) < 0.35 && b[6] < 600 && st.some(c => an(b, c, 0.12))) weg.add(r);
    if (weg.size) {
      const neu = [], gruppen = [], quelle = geo.groups.length ? geo.groups : [{ start: 0, count: nt * 3, materialIndex: 0 }];
      for (const g of quelle) { const a = neu.length; for (let q = g.start / 3; q < (g.start + g.count) / 3; q++) if (!weg.has(wurzel(ecke(q, 0)))) neu.push(ecke(q, 0), ecke(q, 1), ecke(q, 2)); gruppen.push({ start: a, count: neu.length - a, materialIndex: g.materialIndex }); }
      erg = new THREE.BufferGeometry(); for (const [k, a] of Object.entries(geo.attributes)) erg.setAttribute(k, a); erg.setIndex(neu); if (geo.groups.length) for (const g of gruppen) erg.addGroup(g.start, g.count, g.materialIndex);
      erg.boundingBox = geo.boundingBox; erg.boundingSphere = geo.boundingSphere; erg.name = (geo.name || '') + ' ohne Stäbe';
    }
  }
  STAEBE.set(geo, erg); return erg;
}
// Räder eines Autos am Modell messen (Knoten rad_…): wie FAHRWERK_WRACK; M: Welt → Fahrzeugrahmen
function fahrwerkMessen(o, M) {
  const k = new THREE.Box3(), t = new THREE.Box3(), T = new THREE.Matrix4(), l = [];
  for (const n of o.klon.children) if (n.name.startsWith('rad_')) { k.makeEmpty(); n.traverse(m => { if (m.isMesh) { m.geometry.computeBoundingBox(); k.union(t.copy(m.geometry.boundingBox).applyMatrix4(T.multiplyMatrices(M, m.matrixWorld))); } }); if (!k.isEmpty()) l.push([Math.min(Math.abs(k.min.x), Math.abs(k.max.x)), Math.max(Math.abs(k.min.x), Math.abs(k.max.x)), (k.max.y - k.min.y) / 2, (k.min.z + k.max.z) / 2]); }
  if (l.length < 4) return null; const mit = i => l.reduce((a, q) => a + q[i], 0) / l.length, zs = l.map(q => q[3]).sort((a, b) => a - b);
  return { x: [mit(0), mit(1)], r: mit(2), z: [(zs[0] + zs[1]) / 2, (zs.at(-1) + zs.at(-2)) / 2] };
}
// Bild der Karosserie eines Autos (größtes Netz mit Bild): darin stecken die Scheiben
export function karosserieBild(klon) { let best = null; klon.traverse(m => { if (!m.isMesh || Array.isArray(m.material) || !m.material.map || /reifen|felge|rad/i.test(m.material.name + m.name)) return; const n = m.geometry.attributes.position.count; if (!best || n > best.n) best = { n, map: m.material.map, farben: !!m.geometry.attributes.color && m.material.vertexColors }; }); return best; }
// o: Darstellung (client/fahrzeugdarstellung.mjs) mit g, innen, klon; k Fahrzeugnummer → { rahmen (Group), boden (Group), stoffe, aufraeumen() }
export function wrackBauen(o, k, { fein = true } = {}) {
  const art = o.art, F = FAHRZEUGE[art], h = (a, b = 0) => hash01(k * 13 + b, a, 1213), s = h(1) < 0.5 ? 1 : -1, inv = new THREE.Matrix4(), auto = !!WEICH[art];
  const R = new THREE.Group(), B = new THREE.Group(); R.name = 'wrackrahmen'; B.name = 'wrackteile';
  o.g.updateMatrixWorld(true); const M = o.g.matrixWorld.clone().invert(), W = FAHRWERK_WRACK[art] ?? (auto ? fahrwerkMessen(o, M) : null), kette = W?.ab !== undefined, bild = auto ? karosserieBild(o.klon) : null, mess = messer(o.klon, M, n => { for (let q = n; q; q = q.parent) if (q.visible === false || q === o.turm || /^(rad_|netz_rad|abzeichen)/.test(q.name)) return false; return true; });
  const lang = F.kl ?? F.l, mitte = F.kv ?? 0, loecher = [], richtung = [], boden = new Teile(), blech = new Teile(), fahr = blech;   // 26.12. ein Netz statt zwei: gleicher Stoff, gleicher Rahmen (je Wrack ein Zeichenaufruf weniger)
  // Löcher: ein großes auf einer Seite, ein kleineres gegenüber, eines oben, dazu ein paar kleine Durchschüsse
  const seite = (sd, zf, yf, r) => { for (const dz of [0, 0.5, -0.5, 1]) { const z = mitte + zf * lang + dz, top = mess.oben(sd * 0.5, z); if (!top || top < 0.6) continue; const y = Math.max(0.75, top * yf), x = mess.seite(y, z, sd); if (x === undefined || Math.abs(x) < 0.5 || (kette && z > W.ab && sd === s && y < W.oben + 0.1)) continue; loecher.push([x, y, z, r]); richtung.push([sd, 0.25, 0]); return true; } return false; };
  const gross = Math.min(0.5, 0.15 * F.h + 0.02);
  seite(s, (h(2) - 0.6) * 0.5, 0.66, gross * (0.95 + h(3) * 0.35)); seite(-s, (h(4) - 0.5) * 0.6, 0.62, gross * 0.75);
  { const z = mitte + (h(5) < 0.5 ? -0.3 : 0.12) * lang, x = (h(6) - 0.5) * 0.9, y = mess.oben(x, z); if (y) { loecher.push([x, y, z, gross * 0.95]); richtung.push([0, 1, 0]); } }
  for (let i = 0; i < 4; i++) seite(i < 3 ? s : -s, (h(7, i) - 0.5) * 0.7, 0.55 + h(8, i) * 0.3, 0.055 + h(9, i) * 0.05);
  const pl = PLANE[art], inPlane = L => pl && L[2] > pl[0] && L[2] < pl[1] && L[1] > pl[2] - 0.2;
  loecher.length = Math.min(loecher.length, N_LOCH); loecher.forEach((L, i) => { if (L[3] > 0.12 && !inPlane(L)) blechKranz(blech, L, richtung[i], k, i); });
  // Fahrwerk
  const raeder = []; let tief = 0.1, kipp = 0.03 * s, nick = 0;
  if (W && !kette) {
    tief = W.r * 0.4; const b = W.x[1] - W.x[0], mx = (W.x[0] + W.x[1]) / 2, ab = Math.floor(h(10) * W.z.length) % W.z.length; kipp = -0.045 * s; nick = (W.z[ab] > 0 ? 1 : -1) * 0.018;
    for (const sd of [1, -1]) W.z.forEach((z, i) => {
      raeder.push([sd, W.r, z, W.r + 0.04]); if (sd === s && i === ab) { fahr.walze(0.09, 0.4, 0x777777, lageM(sd * (W.x[0] - 0.05), W.r, z, 0, 0, Math.PI / 2 + 0.15), 8); return; }   // abgerissen: nur der Achsstumpf
      const m = lageM(sd * mx, W.r, z, hash01(k, i, 5) * 6, sd * (h(11, i) - 0.5) * 0.3, (h(12, i) - 0.5) * 0.12); felge(fahr, W.r, b, m); if (fein) draht(fahr, W.r, b, m, q => hash01(k * 3 + i + sd, q, 71));
    });
    // das abgerissene Rad liegt mit zerfetztem Reifen daneben
    const bx = s * (W.x[1] + 0.9 + h(13) * 0.8), bz = W.z[ab] + (h(14) - 0.3) * 1.6; bunt1(boden, reifenBauen({ r: W.r, b, s: 1, felge: 0x6a3c22, fein }), lageM(bx, b / 2 - 0.02, bz, 0, h(15) * 6, Math.PI / 2 - 0.06));
    for (let i = 0; i < 5; i++) { const w = h(16, i) * 6.28, d = 1 + h(17, i) * 1.4, g = blechStueck(0.16 + h(18, i) * 0.2, 0.5 + h(19, i) * 0.5, q => hash01(k + i, q, 91)); boden.dazu(g, 0x151412, lageM(s * (W.x[1] + 0.3) + Math.cos(w) * d * 0.6, 0.05, W.z[ab] + Math.sin(w) * d, 0, w, 0)); }   // Reifenfetzen
  } else if (kette) {
    const b = W.x[1] - W.x[0], mx = s * (W.x[0] + W.x[1]) / 2; kipp = -0.035 * s; nick = 0.02; tief = 0.06;
    W.rollen.forEach((z, i) => { if (i === W.rollen.length - 1) return; fahr.dazu(rolleBauen({ r: W.r, b: b * 0.8, s, felge: 0x777777, fein }), 0x777777, lageM(mx, W.r + 0.05, z, 0, 0, 0.05 * s)); });
    const zl = W.rollen.at(-1); fahr.walze(0.08, 0.4, 0x777777, lageM(s * W.x[0], W.r + 0.1, zl, 0.3, 0, Math.PI / 2 + 0.2), 8); fahr.dazu(rolleBauen({ r: W.r * 0.92, b: b * 0.7, s, felge: 0x777777, fein, zahn: true }), 0x777777, lageM(mx, W.vorn[0], W.vorn[1], 0, 0.12 * s, 0.18 * s));
    bunt1(boden, rolleBauen({ r: W.r, b: b * 0.8, s: 1, felge: 0x6a3c22, fein }), lageM(s * (W.x[1] + 1.1 + h(13) * 0.6), b * 0.4, zl + 0.3 + h(14), 0, h(15) * 6, Math.PI / 2 - 0.05));
    // abgerollte Kette: vom Riss am Boden nach vorn, biegt nach außen, das Ende liegt in Wellen
    const n = fein ? 30 : 18, l = 0.155; let x = mx, z = W.ab - 0.1, w = 0; const bieg = (0.5 + h(20) * 0.5) * s;
    for (let i = 0; i < n; i++) { const u = i / n, y = 0.02 + (u > 0.6 ? Math.abs(Math.sin((u - 0.6) * 9)) * 0.16 : 0) + (i === 0 ? 0.04 : 0); w += bieg * 0.055 * (u > 0.2 ? 1 : 0.2); kettenGlied(boden, lageM(x, y, z, (u > 0.6 ? Math.cos((u - 0.6) * 9) * -0.35 : 0) + (hash01(k, i, 3) - 0.5) * 0.08, w, (hash01(k, i, 4) - 0.5) * 0.1), b * 0.95); x += Math.sin(w) * l; z += Math.cos(w) * l; }
    // oben hängt das andere Ende herunter
    for (let i = 0; i < 5; i++) kettenGlied(fahr, lageM(mx, W.oben - 0.06 - i * 0.14, W.ab + 0.02 + Math.sin(i * 0.8) * 0.05, Math.PI / 2 - 0.2 + i * 0.05, 0, (h(21, i) - 0.5) * 0.15), b * 0.95);
    for (let i = 0; i < 4; i++) kettenGlied(boden, lageM(s * (W.x[1] + 0.4 + h(22, i) * 2), 0.02, zl - 1.5 + h(23, i) * 4, 0, h(24, i) * 6, 0), b * 0.95);
  }
  // Blechteile ringsum, eine aufgesprengte Luke
  const nBlech = fein ? 9 : 5; for (let i = 0; i < nBlech; i++) { const w = h(25, i) * 6.283, g = blechStueck(0.25 + h(26, i) * 0.6, 0.3 + h(27, i) * 0.8, q => hash01(k + i * 5, q, 93)); blech.dazu(g, 0x888888, lageM(Math.cos(w) * (F.b / 2 + 0.5 + h(28, i) * 1.6), 0.1 + tief, mitte + Math.sin(w) * (lang / 2 + 0.4 + h(29, i) * 1.4), (h(30, i) - 0.5) * 0.5, h(31, i) * 6, (h(32, i) - 0.5) * 0.5)); }
  blech.walze(0.3, 0.05, 0x888888, lageM(-s * (F.b / 2 + 0.9), 0.12 + tief, mitte + (h(33) - 0.5) * lang * 0.6, 0.25, 0, 0.2), 18);

  const haut = brandStoff(inv, { loecher, raeder, radX: W && !kette ? W.x : [0, 0], kette: kette ? [s, W.ab, W.oben + 0.2, W.x[0] - 0.04] : null, plane: PLANE[art], glas: false, beule: auto ? 0.13 : F.h > 2.4 && !kette ? 0.26 : 0.16, karte: bild?.map, farben: bild?.farben, band: bild && glasBand(art).map(q => q * F.h) }), teil = brandStoff(inv), alt = new Map(), sicht = new Map(), geo = new Map(); const zerlegt = [];
  const kb = new THREE.Box3(), kg = new THREE.Vector3(), MK = new THREE.Matrix4();
  o.klon.traverse(m => {
    if (/^(antennen|abzeichen|netz_abzeichen)$|^rad_|radio|antenn|^l bulb/i.test(m.name)) { sicht.set(m, m.visible); m.visible = false; }
    if (m.isMesh && m.geometry) { m.geometry.computeBoundingBox(); kb.copy(m.geometry.boundingBox).applyMatrix4(MK.multiplyMatrices(M, m.matrixWorld)); const d = kb.getSize(kg).toArray().sort((a, b) => a - b); if (d[1] < 0.07 && d[2] > 0.5) { sicht.set(m, m.visible); m.visible = false; return; } }   // Antennen und Stäbe sind verbrannt
    if (!m.isMesh) return; const mats = Array.isArray(m.material) ? m.material : [m.material];
    if (m.name !== 'kettenglieder') zerlegt.push([m, teileVon(m.geometry, MK)]);   // die Kettenbolzen sind keine Antennen (client/pzhlaufwerk.mjs)
    if (mats.every(q => /glas|bulb/i.test(q.name) || (q.transparent && q.opacity < 0.9))) { sicht.set(m, sicht.get(m) ?? m.visible); m.visible = false; return; }   // Scheiben und Lampen sind geborsten
    alt.set(m, m.material); m.material = haut;
  });
  { const st = zerlegt.flatMap(([, z]) => z ? [...z.weg].map(r => z.box.get(r)) : []); for (const [m, z] of zerlegt) { const ohne = ohneStaebe(m.geometry, z, st); if (ohne) { geo.set(m, m.geometry); m.geometry = ohne; } } }   // Antennen und Stangen im Wannennetz
  const netz = (t, mat, ziel) => { if (t.leer) return; const n = new THREE.Mesh(t.geometrie(), mat); n.castShadow = n.receiveShadow = true; ziel.add(n); };
  const bunt = new THREE.MeshStandardMaterial({ name: 'wrackteile', vertexColors: true, roughness: 0.95, metalness: 0.1, side: THREE.DoubleSide });
  R.position.y = -tief; R.rotation.set(nick, 0, kipp); o.g.add(R); R.add(o.innen); netz(blech, teil, R); netz(boden, bunt, B); o.g.add(B);
  return { rahmen: R, boden: B, haut, teil, loecher, t0: performance.now(),
    nachfuehren(jetzt = performance.now()) { R.updateWorldMatrix(true, false); inv.copy(R.matrixWorld).invert(); this.glimmen(jetzt); },
    glimmen(jetzt = performance.now()) { const g = Math.max(0, 1 - (jetzt - this.t0) / 150000) * (0.8 + 0.2 * Math.sin(jetzt * 0.004)); haut.userData.glut.value = teil.userData.glut.value = g; },
    // der abgesprengte Turm bekommt denselben Brand im eigenen Rahmen
    turm(gruppe) {
      const ti = new THREE.Matrix4(), box = new THREE.Box3().setFromObject(gruppe), c = box.getCenter(new THREE.Vector3()), mt = messer(gruppe, gruppe.matrixWorld.clone().invert(), () => true), L = [], cl = gruppe.worldToLocal(c.clone()), x = mt.seite(cl.y, cl.z, s);
      if (x !== undefined) L.push([x, cl.y, cl.z, 0.2 + h(40) * 0.1]); const mat = brandStoff(ti, { loecher: L, beule: 0.06 }); mat.userData.glut.value = 0.6;
      gruppe.traverse(m => { if (m.isMesh && m.name !== 'turminnen') { if (/glas|bulb/i.test(m.name)) m.visible = false; m.material = mat; } });
      return () => { gruppe.updateWorldMatrix(true, false); ti.copy(gruppe.matrixWorld).invert(); };
    },
    aufraeumen() { o.g.add(o.innen); o.g.remove(R, B); for (const [m, q] of alt) m.material = q; for (const [m, v] of sicht) m.visible = v; for (const [m, q] of geo) m.geometry = q; for (const q of [R, B]) q.traverse(n => { if (n.isMesh) n.geometry.dispose(); }); haut.dispose(); teil.dispose(); bunt.dispose(); } };
}

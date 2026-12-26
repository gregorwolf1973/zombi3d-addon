// P4: Außenlicht bei Nacht (Fensterschein, Laternen) für ALLE beleuchteten Materialien: Jedes Pixel liest an seinem Ort in der Welt die Lichtkarte
// (gemeinsam/nachtlicht.mjs lichtKarte) und hellt seine Eigenfarbe damit auf – Boden, Wände, Pflanzen, Helden, Zombies, Fahrzeuge, ohne eine einzige
// weitere Lichtquelle. Die Ergänzung steckt in den gemeinsamen Shader-Bausteinen von three.js und wird beim Laden dieses Moduls eingehängt (vor dem ersten
// Übersetzen): kein zusätzliches Shader-Programm, im Spiel ändern sich nur Zahlen und Texturinhalte. Innenräume bleiben dunkel (in Häusern ist die Karte schwarz).
import * as THREE from 'three';
import { FLACKER_GLSL } from '../gemeinsam/nachtlicht.mjs';

const geteilt = o => { o.clone = o.slice = function () { return this; }; o.z3dGleich = true; return o; };   // three.js kopiert die Vorlagen-Uniforms je Material; diese Objekte sollen alle teilen
const leer = () => { const t = geteilt(new THREE.DataTexture(new Uint8Array(4), 1, 1)); t.needsUpdate = true; return t; };
// 26.12. ein Bild für beides (Windows erlaubt nur 16 Texturen je Shader): oben N × N die Lichtkarte (weich gelesen), darunter N × M Zeilen Flackertakt (r) und Geländehöhe (g), punktgenau gelesen; M = Höhe − Breite
export const nlKarte = leer();
// nlU: x = Stärke (0 = aus; nur während die Welt gezeichnet wird), y = 1 / Kartenbreite, z = Zeit (s), w = Reichweite ab Kamera in m (Grafikstufe)
export const nlU = geteilt(new THREE.Vector4(0, 1 / 500, 0, 300)), nlU2 = geteilt(new THREE.Vector2(0, 1));   // nlU2: tiefste Geländehöhe, Spanne
export const nlMitte = geteilt(new THREE.Vector2(0, 0));   // Weltpunkt (x, z) in der Mitte der Lichtkarte (0.36.0: sie wandert mit)

export function texturSetzen(t, daten, n, filter, h = n) {
  if (t.image.width !== n || t.image.height !== h) t.dispose();
  t.image = { data: daten, width: n, height: h }; t.magFilter = filter; t.minFilter = filter; t.generateMipmaps = false; t.needsUpdate = true;
}

// Feuerschein: je Brand zwei Vektoren (x, y, z, 0) und (Stärke, Reichweite m, 0, 0); nlFeuerAn.x nur beim Zeichnen der Welt > 0
export const FEUER_N = 6, nlFeuer = geteilt(Array.from({ length: FEUER_N * 2 }, () => new THREE.Vector4())), nlFeuerAn = geteilt(new THREE.Vector2(0, 0));

const C = THREE.ShaderChunk;
C.common += '\nvarying vec3 vNlW;\n';
C.worldpos_vertex += `
{ vec4 nlW = vec4(transformed, 1.0);
#ifdef USE_BATCHING
  nlW = batchingMatrix * nlW;
#endif
#ifdef USE_INSTANCING
  nlW = instanceMatrix * nlW;
#endif
  vNlW = (modelMatrix * nlW).xyz; }
`;
C.emissivemap_pars_fragment += '\nuniform sampler2D nlKarte; uniform vec4 nlU; uniform vec2 nlU2; uniform vec2 nlMitte; uniform vec2 nlFeuerAn; uniform vec4 nlFeuer[' + FEUER_N * 2 + '];\n' + FLACKER_GLSL + '\n';
C.emissivemap_fragment += `
if (nlFeuerAn.x > 0.5) {
  vec3 nlFN = inverseTransformDirection(normal, viewMatrix);
  float nlFL = 0.0;
  for (int i = 0; i < ${FEUER_N}; i++) {
    vec4 nlQ = nlFeuer[i * 2 + 1];
    if (nlQ.x <= 0.0) continue;
    vec3 nlV = nlFeuer[i * 2].xyz - vNlW; float nlL2 = length(nlV);
    if (nlL2 >= nlQ.y) continue;
    float nlK = 1.0 - nlL2 / nlQ.y;
    nlFL += nlQ.x * nlK * nlK * (0.35 + 0.65 * max(dot(nlFN, nlV / max(nlL2, 0.01)), 0.0));
  }
  totalEmissiveRadiance += (diffuseColor.rgb * 0.92 + 0.012) * vec3(1.0, 0.4, 0.11) * min(nlFL, 1.6) * 3.2;
}
if (nlU.x > 0.001) {
  float nlD = distance(vNlW, cameraPosition);
  if (nlD < nlU.w) {
    vec3 nlN = inverseTransformDirection(normal, viewMatrix);
    vec2 nlUv = (vNlW.xz - nlMitte + nlN.xz * 0.7) * nlU.y + 0.5;   // Wände lesen das Licht vor sich, nicht in sich
    vec2 nlG = vec2(textureSize(nlKarte, 0)); float nlM = max(nlG.y - nlG.x, 1.0);
    vec4 nlL = all(equal(nlUv, clamp(nlUv, 0.0, 1.0))) ? textureLod(nlKarte, vec2(nlUv.x, min(nlUv.y * nlG.x, nlG.x - 0.5) / nlG.y), 0.0) : vec4(0.0);   // außerhalb der Karte: dunkel
    if (nlL.r + nlL.g + nlL.b > 0.003) {
      vec4 nlB = texelFetch(nlKarte, ivec2(min(nlUv * nlM, nlM - 0.5)) + ivec2(0, int(nlG.x)), 0);
      float nlH = vNlW.y - (nlU2.x + nlB.g * nlU2.y);
      float nlS = (1.0 - smoothstep(2.2, 6.0, nlH)) * (0.62 + 0.38 * clamp(nlN.y, 0.0, 1.0)) * (1.0 - smoothstep(nlU.w * 0.7, nlU.w, nlD));
      nlS *= 1.0 - nlL.a * (1.0 - nlFlackern(nlU.z, nlB.r));
      totalEmissiveRadiance += diffuseColor.rgb * nlL.rgb * (nlU.x * nlS);
    }
  }
}
`;
for (const n of ['lambert', 'phong', 'standard', 'physical', 'toon']) Object.assign(THREE.ShaderLib[n].uniforms, { nlKarte: { value: nlKarte }, nlU: { value: nlU }, nlU2: { value: nlU2 }, nlMitte: { value: nlMitte }, nlFeuerAn: { value: nlFeuerAn }, nlFeuer: { value: nlFeuer } });

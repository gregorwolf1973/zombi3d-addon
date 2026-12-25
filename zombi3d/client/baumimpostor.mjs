// E13: ferne Bäume als Bild des echten Baums (Impostor) statt Kugelbaum. Beim Start wird jede Baumart aus ihrem Modell von ANSICHTEN Seiten in einen Atlas
// gerendert (Farbe ohne Licht + Normalen). Im Spiel steht je Baum eine Fläche (2 Dreiecke, alle Bäume zusammen EIN Zeichenaufruf), die sich um die Stammachse zur
// Kamera dreht, die passende Ansicht zeigt und wie das Modell beleuchtet wird (gleiches Material: Himmelslicht, Sonne/Mond, Taschenlampe, Nebel).
// Gefällte Bäume: kein Bild (19.12., Gregor: „schemenhaft wieder zu sehen“) – pflanzen.mjs zeigt sie bis LIEGEND_WEIT als Modell.
import * as THREE from 'three';
import { RAND_U, RAND_KOPF } from './randdunst.mjs';

export const ANSICHTEN = 8;
const ZELLE_B = 128, ZELLE_H = 256;   // Pixel je Ansicht (Atlas 1024 × 2048 bei 8 Arten)
const UNTEN = -0.02, OBEN = 1.02;     // Bildausschnitt in Baumhöhen (kleiner Rand gegen Überlappen der Zellen in den Mip-Stufen)
// 13.12. Gregor: ferne Wälder (aus dem NH90) wirkten weißlich wie verschneit – 0.45 machte sie heller als den Boden davor, jetzt nur noch ein Hauch
export const DUNST = 0.15;            // höchster zusätzlicher Dunstanteil ferner Bäume: aus ihm werden sie beim Näherkommen sichtbar (am Übergang zum Modell 0)

// ---- Atlas backen: zwei einfache Shader, Ausgabe unabhängig von Licht und Farbraum der Szene ----
const BACK_VERTEX = `uniform mat3 uvM; varying vec2 vUv; varying vec3 vFarbe; varying vec3 vN;
void main() {
  vUv = (uvM * vec3(uv, 1.0)).xy; vFarbe = vec3(1.0);
  #ifdef USE_COLOR
  vFarbe = vec3(color);
  #endif
  vN = normalize(normalMatrix * normal);
  gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
}`;
const BACK_FRAGMENT = `uniform sampler2D map; uniform vec3 grund; uniform float schnitt; uniform bool normalen, rundum; varying vec2 vUv; varying vec3 vFarbe; varying vec3 vN;
void main() {
  vec4 t = texture2D(map, vUv); if (t.a < schnitt) discard;
  if (normalen) { vec3 n = normalize(vN) * (gl_FrontFacing || rundum ? 1.0 : -1.0); gl_FragColor = vec4(n * 0.5 + 0.5, 1.0); }
  else gl_FragColor = vec4(pow(t.rgb * grund * vFarbe, vec3(1.0 / 2.2)), 1.0);
}`;

// arten: je Baumart die Teile [{ geo, mat, m }] (auf Höhe 1 normiert, Fuß im Ursprung); quer = Stauchung in x/z wie beim Modell
export function atlasBacken(renderer, arten, quer) {
  const n = arten.length;
  const ziel = () => { const z = new THREE.WebGLRenderTarget(ZELLE_B * ANSICHTEN, ZELLE_H * n, { samples: 4, generateMipmaps: true, minFilter: THREE.LinearMipmapLinearFilter, magFilter: THREE.LinearFilter }); z.texture.anisotropy = 4; return z; };
  const farbe = ziel(), normale = ziel(), breite = new Array(n).fill(1);
  const szenen = arten.map((teile, a) => {
    const szene = new THREE.Scene(), netze = []; let radius = 0.05;
    for (const t of teile ?? []) {
      const m = new THREE.Matrix4().makeScale(quer, 1, quer).multiply(t.m), map = t.mat.map;
      if (!map) continue; map.updateMatrix();
      const mat = new THREE.ShaderMaterial({ vertexShader: BACK_VERTEX, fragmentShader: BACK_FRAGMENT, side: t.mat.side, vertexColors: t.mat.vertexColors,
        uniforms: { map: { value: map }, uvM: { value: map.matrix }, grund: { value: t.mat.color.clone() }, schnitt: { value: t.mat.alphaTest || 0.2 }, normalen: { value: false }, rundum: { value: !!t.mat.userData.rundum } } });
      const netz = new THREE.Mesh(t.geo, mat); netz.matrixAutoUpdate = false; netz.matrix.copy(m); netz.frustumCulled = false; szene.add(netz); netze.push(netz);
      const p = t.geo.attributes.position, v = new THREE.Vector3(); for (let i = 0; i < p.count; i++) { v.fromBufferAttribute(p, i).applyMatrix4(m); radius = Math.max(radius, Math.hypot(v.x, v.z)); }
    }
    breite[a] = radius * 2.06;
    return { szene, netze };
  });
  const kamera = new THREE.OrthographicCamera(-1, 1, OBEN, UNTEN, 0.1, 10);
  const backen = () => {
    const alt = { ziel: renderer.getRenderTarget(), farbe: renderer.getClearColor(new THREE.Color()), alpha: renderer.getClearAlpha(), leeren: renderer.autoClear, schatten: renderer.shadowMap.autoUpdate };
    renderer.autoClear = false; renderer.shadowMap.autoUpdate = false;
    for (const [rt, normalen] of [[farbe, false], [normale, true]]) {
      // Hintergrund durchsichtig, aber in ähnlicher Farbe wie Laub bzw. „zur Kamera“ – so bekommen die Ränder beim Verkleinern keinen Saum
      rt.scissorTest = false; rt.viewport.set(0, 0, rt.width, rt.height); renderer.setRenderTarget(rt);
      if (normalen) renderer.setClearColor(new THREE.Color().setRGB(0.5, 0.5, 1, THREE.LinearSRGBColorSpace), 0); else renderer.setClearColor(new THREE.Color().setRGB(0.22, 0.28, 0.1, THREE.LinearSRGBColorSpace), 0);
      renderer.clear(); rt.scissorTest = true;
      szenen.forEach(({ szene, netze }, a) => {
        for (const m of netze) m.material.uniforms.normalen.value = normalen;
        kamera.left = -breite[a] / 2; kamera.right = breite[a] / 2; kamera.updateProjectionMatrix();
        for (let k = 0; k < ANSICHTEN; k++) {
          const w = k / ANSICHTEN * Math.PI * 2; kamera.position.set(Math.sin(w) * 4, 0, Math.cos(w) * 4); kamera.lookAt(0, 0, 0);
          rt.viewport.set(k * ZELLE_B, a * ZELLE_H, ZELLE_B, ZELLE_H); rt.scissor.copy(rt.viewport); renderer.setRenderTarget(rt); renderer.render(szene, kamera);
        }
      });
    }
    renderer.setRenderTarget(alt.ziel); renderer.setClearColor(alt.farbe, alt.alpha); renderer.autoClear = alt.leeren; renderer.shadowMap.autoUpdate = alt.schatten;
  };
  backen();
  // nach einem verlorenen Grafikkontext (Tablet im Hintergrund) sind gerenderte Texturen leer → neu backen
  renderer.domElement.addEventListener('webglcontextrestored', () => setTimeout(backen, 0));
  return { farbe: farbe.texture, normale: normale.texture, breite, backen };
}

// Material der fernen Bäume: wie das Baummodell (MeshStandardMaterial, rau), Fläche zur Kamera gedreht, Farbe und Normale aus dem Atlas.
// uniforms.uNah = (Radius des Nahbereichs) für den Dunst
export function impostorMaterial(atlas, uniforms) {
  const n = atlas.breite.length, mat = new THREE.MeshStandardMaterial({ roughness: 1, metalness: 0 });
  Object.assign(uniforms, { uAtlas: { value: atlas.farbe }, uNormalen: { value: atlas.normale }, uBreite: { value: atlas.breite } });
  mat.onBeforeCompile = sh => {
    Object.assign(sh.uniforms, uniforms, { uWeltRand: RAND_U });
    sh.vertexShader = `attribute float aArt;
uniform float uBreite[${n}];
varying vec2 vUvA; varying vec2 vUvB; varying float vMisch; varying vec3 vRechts; varying vec3 vHoch; varying vec3 vVorn; varying float vRandF;
${RAND_KOPF}
` + sh.vertexShader.replace('#include <project_vertex>', `
  vec3 iFuss = instanceMatrix[3].xyz; float iHoehe = length(instanceMatrix[1].xyz);
  vec3 iX = normalize(instanceMatrix[0].xyz); vec3 iZ = normalize(instanceMatrix[2].xyz);
  vHoch = instanceMatrix[1].xyz / max(iHoehe, 1e-5);
  vec3 zu = cameraPosition - (iFuss + vHoch * 0.5 * iHoehe);
  vec3 quer = cross(vHoch, zu); float ql = length(quer); vRechts = ql > 1e-4 ? quer / ql : iX; vVorn = cross(vRechts, vHoch);
  float f = fract(atan(dot(zu, iX), dot(zu, iZ)) / 6.2831853) * ${ANSICHTEN}.0;
  float k0 = mod(floor(f), ${ANSICHTEN}.0), k1 = mod(k0 + 1.0, ${ANSICHTEN}.0);
  vMisch = clamp((fract(f) - 0.5) * 7.0 + 0.5, 0.0, 1.0);   // 20.12. schmales Wechselband (vorher 2,5: breites Punktmuster zwischen zwei Ansichten)
  float v = (aArt + (position.y - (${UNTEN})) / ${(OBEN - UNTEN).toFixed(3)}) / ${n}.0;
  vUvA = vec2((k0 + uv.x) / ${ANSICHTEN}.0, v); vUvB = vec2((k1 + uv.x) / ${ANSICHTEN}.0, v);
  int art = int(aArt + 0.5);
  vec3 welt = iFuss + vRechts * (position.x * uBreite[art] * iHoehe) + vHoch * (position.y * iHoehe);
  vRandF = randFern(iFuss.xz);   // 24.12. Bäume hinter dem Kartenrand verblassen im Dunst (client/randdunst.mjs)
  vec4 mvPosition = viewMatrix * vec4(welt, 1.0);
  gl_Position = projectionMatrix * mvPosition;
  if (vHoch.y < 0.6) gl_Position = vec4(2.0, 2.0, 2.0, 1.0);`);   // 19.12. liegender Baum: kein Bild (es drehte sich um den liegenden Stamm und stand dann schräg auf), bis LIEGEND_WEIT zeigt ihn das Modell (pflanzen.mjs)
    sh.fragmentShader = `uniform sampler2D uAtlas; uniform sampler2D uNormalen; uniform float uNah;
varying vec2 vUvA; varying vec2 vUvB; varying float vMisch; varying vec3 vRechts; varying vec3 vHoch; varying vec3 vVorn; varying float vRandF;
` + sh.fragmentShader
      .replace('#include <map_fragment>', `
  // zwischen zwei Ansichten nach festem Punktmuster wählen (weicher Wechsel ohne Doppelbild)
  float muster = fract(52.9829189 * fract(dot(floor(gl_FragCoord.xy) + 17.0, vec2(0.00583715, 0.06711056))));
  vec2 bUv = muster < vMisch ? vUvB : vUvA;
  vec2 gx = dFdx(vUvA), gy = dFdy(vUvA);
  vec4 bild = textureGrad(uAtlas, bUv, gx, gy);
  vec2 px = vec2(${ZELLE_B * ANSICHTEN}.0, ${ZELLE_H * n}.0);
  float stufe = max(0.0, 0.5 * log2(max(dot(gx * px, gx * px), dot(gy * px, gy * px))));
  if (bild.a * (1.0 + 0.28 * stufe) < 0.42) discard;   // in kleinen Mip-Stufen die Deckung halten, sonst werden ferne Kronen licht
  vec3 impF = pow(bild.rgb, vec3(2.2)); float impY = dot(impF, vec3(0.2126, 0.7152, 0.0722));
  diffuseColor.rgb *= mix(vec3(impY), impF, 0.88) * 0.8;   // 0.98.0 ferne Bäume waren heller und greller grün als nahe (kein Eigenschatten im Bild der Krone): etwas dunkler, weniger Sättigung`)
      .replace('#include <normal_fragment_maps>', `
  vec3 nb = textureGrad(uNormalen, bUv, gx, gy).xyz * 2.0 - 1.0;
  normal = normalize(mat3(viewMatrix) * (vRechts * nb.x + vHoch * nb.y + vVorn * nb.z));`)
      .replace('#include <fog_fragment>', `#include <fog_fragment>
  #ifdef USE_FOG
  gl_FragColor.rgb = mix(gl_FragColor.rgb, fogColor, ${DUNST} * smoothstep(uNah, max(uNah + 1.0, fogFar * 0.6), vFogDepth));
  gl_FragColor.rgb = mix(gl_FragColor.rgb, fogColor, vRandF);
  #endif`);
  };
  mat.customProgramCacheKey = () => 'z3dBaumbild';
  return mat;
}
export const impostorGeometrie = () => new THREE.PlaneGeometry(1, OBEN - UNTEN).translate(0, (OBEN + UNTEN) / 2, 0);

// 20.12. Gregor: „nimm schwarzen Schiefer für Kohle“ (Wahl: ambientCG Rock031, CC0) – verkohltes Holz zeigt die Struktur von schwarzem Schiefer:
// Schichten und Bruchkanten, kohlschwarz mit leichtem Glanz statt einer flachen schwarzen Farbe. welt/texturen/kohle_c.webp ist eine Graustufe
// (zombi3d-quellen/holzkohle/kohle_textur.py); den Ton gibt kohleTon(). Verwendet in client/pflanzen.mjs (verkohlte Bäume), client/moebelmaterial.mjs
// (ausgebrannte Möbel), client/hallenschaden.mjs und client/schuttteppich.mjs (verkohlte Balken).
import * as THREE from 'three';

let tex = null;
export function kohleTextur() {
  if (tex) return tex;
  tex = new THREE.TextureLoader().load('welt/texturen/kohle_c.webp');
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping; tex.colorSpace = THREE.NoColorSpace; tex.anisotropy = 4;
  return tex;
}

// g: Graustufe der Textur (0…1) → Farbe (linear) und Rauheit. Schwarz 0,012, helle Bruchkanten bis etwa 0,1; glatte Flächen glänzen.
export const KOHLE_GLSL = `
vec3 kohleTon(float g) { return vec3(0.012, 0.0115, 0.011) + vec3(0.095, 0.092, 0.09) * g * g; }
float kohleRau(float g) { return 0.42 + 0.35 * (1.0 - g); }
float kohleTri(sampler2D t, vec3 p, vec3 n, float s) {
  vec3 w = pow(abs(n), vec3(4.0)); w /= (w.x + w.y + w.z + 1e-4);
  return texture2D(t, p.zy * s).r * w.x + texture2D(t, p.xz * s).r * w.y + texture2D(t, p.xy * s).r * w.z;
}`;

// Material (auch InstancedMesh) ganz verkohlen: Weltlage dreiseitig projiziert, Maßstab s (Kacheln je Meter)
export function verkohlen(mat, s = 1.1) {
  if (mat.userData.z3dKohleTri) return mat;
  mat.userData.z3dKohleTri = true; const vorher = mat.onBeforeCompile, schluessel = mat.customProgramCacheKey;
  mat.onBeforeCompile = (sh, r) => {
    vorher?.call(mat, sh, r);
    sh.uniforms.tKohle = { value: kohleTextur() };
    sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vKoP; varying vec3 vKoN;')
      .replace('#include <begin_vertex>', `#include <begin_vertex>
 { mat4 km = modelMatrix;
#ifdef USE_INSTANCING
   km = modelMatrix * instanceMatrix;
#endif
   vKoP = (km * vec4(transformed, 1.0)).xyz; vKoN = normalize(mat3(km) * objectNormal); }`);
    sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\nuniform sampler2D tKohle; varying vec3 vKoP; varying vec3 vKoN;' + KOHLE_GLSL)
      .replace('#include <color_fragment>', `#include <color_fragment>
 float koG = kohleTri(tKohle, vKoP, vKoN, ${s.toFixed(2)}); diffuseColor.rgb = kohleTon(koG);`)
      .replace('#include <roughnessmap_fragment>', '#include <roughnessmap_fragment>\n roughnessFactor = kohleRau(koG);')
      .replace('#include <metalnessmap_fragment>', '#include <metalnessmap_fragment>\n metalnessFactor = 0.0;');
  };
  mat.customProgramCacheKey = () => (schluessel ? schluessel.call(mat) : '') + '|z3dKohleTri';
  mat.needsUpdate = true;
  return mat;
}

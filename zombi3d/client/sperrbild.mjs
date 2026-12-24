// 20.12. Gregor („Stacheldraht und Drachenzähne mit Textur versehen“, „die Steine brauchen auch Texturen, es braucht alles mehr Textur und Realität“):
// Atlas 2 × 2 (client/welt/texturen/sperren_*.webp, CC0 – Werkzeug zombi3d-quellen/schlamm-texturen/werkzeug/atlas_sperren.py):
//   0 Beton (Poly Haven dirty_concrete), 1 Rost (ambientCG Metal064), 2 Kiefernrinde (Poly Haven pine_bark), 3 Fels (Poly Haven rock_boulder_dry).
// texturieren(mat, feld, meter, staerke, unten) hängt die Textur an ein vorhandenes Material (Standard oder Lambert, auch instanziert): dreiseitige Projektion
// in Weltkoordinaten (braucht keine UV, verzerrt nicht bei gestreckten Instanzen – nur für Teile, die liegen bleiben), Farbe als Feinstruktur über die Instanzfarbe,
// auf Ultra zusätzlich das Relief. unten = Höhe (m, im Teil) bis zu der Erde und Moos vom Boden hochziehen (Drachenzähne).
import * as THREE from 'three';
import { TEIL } from './ultra.mjs';

const atlas = { c: null, n: null };
function laden() {
  if (atlas.c || typeof document === 'undefined') return atlas;   // Tests ohne Browser
  const k = TEIL.fein ? '' : '_k', l = new THREE.TextureLoader();
  atlas.c = l.load(`welt/texturen/sperren_c${k}.webp`); atlas.c.colorSpace = THREE.SRGBColorSpace; atlas.c.anisotropy = TEIL.fein ? 8 : 4;
  atlas.n = l.load(`welt/texturen/sperren_n${k}.webp`); atlas.n.anisotropy = TEIL.fein ? 8 : 4;
  return atlas;
}
// 20.12. P5 zweiter Atlas „Dinge“ (client/welt/texturen/dinge_*.webp, CC0 – zombi3d-quellen/waffen-texturen/werkzeug/atlas_dinge.py), Felder 4–7:
//   4 rohes Brett (Poly Haven raw_plank_wall), 5 lackiertes Blech (Poly Haven container_side, entfärbt), 6 Sackleinen (Poly Haven hessian_230), 7 Kunststoff (ambientCG Plastic018B)
const dinge = { c: null, n: null };
function ladenDinge() {
  if (dinge.c || typeof document === 'undefined') return dinge;
  const k = TEIL.fein ? '' : '_k', l = new THREE.TextureLoader();
  dinge.c = l.load(`welt/texturen/dinge_c${k}.webp`); dinge.c.colorSpace = THREE.SRGBColorSpace; dinge.c.anisotropy = TEIL.fein ? 8 : 4;
  dinge.n = l.load(`welt/texturen/dinge_n${k}.webp`); dinge.n.anisotropy = TEIL.fein ? 8 : 4;
  return dinge;
}
export const FELD = Object.freeze({ beton: 0, rost: 1, rinde: 2, fels: 3, brett: 4, lack: 5, sack: 6, kunststoff: 7, auto: 8 });   // auto: je Bildpunkt aus der (Ecken-)Farbe – Braun Brett, kräftige Farbe Kunststoff, sonst Lack
const MITTEL = [0.3, 0.155, 0.11, 0.2, 0.216, 0.216, 0.216, 0.216, 0.216];   // mittlere Helligkeit je Feld (Farbe bleibt im Mittel gleich)
export const sperrAtlas = () => laden();   // 20.12. für eigene Shader (client/wrackschaden.mjs brandStoff)
// GLSL: Triplanar-Probe im Atlasfeld (o = Ursprung des Feldes, m = Meter je Wiederholung), p/n im selben Raum
export const SPERR_GLSL = `
vec3 sperrTri(sampler2D t, vec2 o, vec3 p, vec3 n, float m) { vec3 w = pow(abs(normalize(n)), vec3(4.0)); w /= (w.x + w.y + w.z + 1e-4);
  vec2 a = p.zy / m, b = p.xz / m, c = p.xy / m;
  return textureGrad(t, o + 0.006 + fract(a) * 0.488, dFdx(a) * 0.488, dFdy(a) * 0.488).rgb * w.x + textureGrad(t, o + 0.006 + fract(b) * 0.488, dFdx(b) * 0.488, dFdy(b) * 0.488).rgb * w.y
       + textureGrad(t, o + 0.006 + fract(c) * 0.488, dFdx(c) * 0.488, dFdy(c) * 0.488).rgb * w.z; }`;
const URSPRUNG = ['vec2(0.0, 0.5)', 'vec2(0.5, 0.5)', 'vec2(0.0, 0.0)', 'vec2(0.5, 0.0)'];

export function texturieren(mat, feld, meter = 1.5, staerke = 0.9, unten = 0) {
  const a = feld >= 4 ? ladenDinge() : laden(), vor = mat.onBeforeCompile;
  mat.onBeforeCompile = (sh, r) => {
    vor?.call(mat, sh, r);
    sh.uniforms.tSpC = { value: a.c }; sh.uniforms.tSpN = { value: a.n };
    sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vSpP; varying vec3 vSpN; varying float vSpY;')
      .replace('#include <begin_vertex>', `#include <begin_vertex>
 { vec4 wp = vec4(transformed, 1.0); vec3 wn = objectNormal;
#ifdef USE_INSTANCING
   wp = instanceMatrix * wp; wn = mat3(instanceMatrix) * wn;
#endif
   vSpP = (modelMatrix * wp).xyz; vSpN = mat3(modelMatrix) * wn; vSpY = position.y; }`);
    const o = URSPRUNG[feld % 4];
    sh.fragmentShader = sh.fragmentShader.replace('#include <common>', `#include <common>
uniform sampler2D tSpC; uniform sampler2D tSpN; varying vec3 vSpP; varying vec3 vSpN; varying float vSpY;
vec2 spO = ${o};
vec4 spProbe(sampler2D t, vec2 q) { vec2 g = q / ${meter.toFixed(3)}; return textureGrad(t, spO + 0.006 + fract(g) * 0.488, dFdx(g) * 0.488, dFdy(g) * 0.488); }
vec3 spGew() { vec3 w = pow(abs(normalize(vSpN)), vec3(4.0)); return w / (w.x + w.y + w.z + 1e-4); }`)
      .replace('#include <color_fragment>', `#include <color_fragment>
 ${feld === 8 ? `{ vec3 cc = diffuseColor.rgb; float mx = max(cc.r, max(cc.g, cc.b)), mn = min(cc.r, min(cc.g, cc.b));
   spO = cc.r > cc.g * 1.25 && cc.g > cc.b * 1.1 && mx < 0.5 ? vec2(0.0, 0.5) : mx - mn > 0.25 * mx + 0.02 ? vec2(0.5, 0.0) : vec2(0.5, 0.5); }` : ''}
 { vec3 w = spGew(); vec3 tc = spProbe(tSpC, vSpP.zy).rgb * w.x + spProbe(tSpC, vSpP.xz).rgb * w.y + spProbe(tSpC, vSpP.xy).rgb * w.z;
   float tl = dot(tc, vec3(0.3, 0.59, 0.11)); vec3 rel = mix(vec3(tl), tc, 0.7) / max(0.05, ${MITTEL[feld].toFixed(3)});
   diffuseColor.rgb *= mix(vec3(1.0), rel, ${staerke.toFixed(2)});
   ${unten > 0 ? `float su = smoothstep(${unten.toFixed(2)}, 0.0, vSpY + (tl - 0.3) * 0.35); diffuseColor.rgb = mix(diffuseColor.rgb, mix(vec3(0.075, 0.062, 0.045), vec3(0.06, 0.075, 0.035), smoothstep(0.2, 0.45, tl)), su * 0.85);` : ''} }`);
    if (TEIL.fein && sh.fragmentShader.includes('#include <normal_fragment_maps>'))
      sh.fragmentShader = sh.fragmentShader.replace('#include <normal_fragment_maps>', `#include <normal_fragment_maps>
 { vec3 w = spGew(); vec3 nx = spProbe(tSpN, vSpP.zy).xyz * 2.0 - 1.0, ny = spProbe(tSpN, vSpP.xz).xyz * 2.0 - 1.0, nz = spProbe(tSpN, vSpP.xy).xyz * 2.0 - 1.0;
   vec3 d = vec3(0.0, nx.y, nx.x) * w.x + vec3(ny.x, 0.0, ny.y) * w.y + vec3(nz.x, nz.y, 0.0) * w.z;   // Neigung in Weltkoordinaten (vereinfacht)
   normal = normalize(normal + mat3(viewMatrix) * d * 0.6); }`);
  };
  const zus = '|sperrbild' + feld + ':' + meter + ':' + staerke + ':' + unten, k0 = mat.customProgramCacheKey0;
  if (/customProgramCacheKey0/.test(String(mat.customProgramCacheKey))) mat.customProgramCacheKey0 = () => (k0 ? k0.call(mat) : '') + zus;   // schon durch schnittAnwenden (client/innenschnitt.mjs): dessen Schlüssel liest key0 – nur den erweitern (sonst Endlosschleife)
  else {
    const alt = mat.customProgramCacheKey?.bind(mat);
    mat.customProgramCacheKey = () => (alt ? alt() : '') + zus;
    mat.customProgramCacheKey0 = mat.customProgramCacheKey;   // client/innenschnitt.mjs schnittAnwenden übernimmt nur diesen Schlüssel
  }
  mat.needsUpdate = true;
  return mat;
}

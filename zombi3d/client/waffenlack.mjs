// 20.12. Gregor: „Textur für Soldaten, Waffen und Ausrüstung am Körper“ – die Waffenmodelle (G95, MG3, PzF, PKM, AK …) hatten nur einfarbige Materialien.
// Atlas 2 × 2 (client/welt/texturen/waffen_*.webp, CC0 – Werkzeug zombi3d-quellen/waffen-texturen/werkzeug/atlas_waffen.py, alle Felder auf gleiche Helligkeit gebracht):
//   0 Kunststoff hell (ambientCG Plastic018B), 1 Stahl (Poly Haven blue_metal_plate, entfärbt), 2 Nussholz (Poly Haven american_walnut_veneer), 3 Kunststoff dunkel (ambientCG Plastic012B).
// Dreiseitige Projektion in Modellkoordinaten (die Waffen haben keine brauchbaren UV): Struktur und Relief wandern mit der Waffe. Welches Feld, entscheidet der Shader je Bildpunkt
// aus Metallanteil und Farbe – so geht es auch für die zusammengefassten Netze der Figuren (client/waffenmodelle.mjs waffeZusammenfassen, Farben je Ecke).
import * as THREE from 'three';
import { TEIL } from './ultra.mjs';
import { SPAREN } from './sparen.mjs';

const atlas = { c: null, n: null };
function laden() {
  if (atlas.c || typeof document === 'undefined') return atlas;   // Tests ohne Browser
  const k = TEIL.fein ? '' : '_k', l = new THREE.TextureLoader();
  atlas.c = l.load(`welt/texturen/waffen_c${k}.webp`); atlas.c.colorSpace = THREE.SRGBColorSpace; atlas.c.anisotropy = 4;
  atlas.n = l.load(`welt/texturen/waffen_n${k}.webp`); atlas.n.anisotropy = 4;
  return atlas;
}
export const WAFFENLACK = Object.freeze({ meter: [0.18, 0.3, 0.55, 0.18], staerke: 1.0, kontrast: 1.7, kontrastHolz: 3.4, kante: [18, 60], relief: 0.6, mittel: 0.216 });

// Eigene Materialklasse: Die Figuren klonen die Waffenmaterialien (clone() übernimmt kein onBeforeCompile, wohl aber die Klasse) – so bleibt die Textur in jedem Klon.
// userData.wlSkala: Meter je Modelleinheit dieses Netzes (Netze mit eigener Skalierung im glTF).
export class WaffenlackMaterial extends THREE.MeshStandardMaterial {
  onBeforeCompile(sh) {
    const a = laden(), W = WAFFENLACK, s = (this.userData.wlSkala ?? 1).toFixed(4), ecken = !!this.userData.wlEcken;   // wlEcken: Rauheit und Metall je Ecke (Attribut wlRM), für die in ein Netz gelegten Waffen der Figuren
    sh.uniforms.tWlC = { value: a.c }; sh.uniforms.tWlN = { value: a.n };
    sh.vertexShader = sh.vertexShader.replace('#include <common>', `#include <common>\nvarying vec3 vWlP; varying vec3 vWlN; varying vec3 vWlX; varying vec3 vWlY; varying vec3 vWlZ;${ecken ? ' attribute vec2 wlRM; varying vec2 vWlRM;' : ''}`)
      .replace('#include <begin_vertex>', `#include <begin_vertex>
 ${ecken ? 'vWlRM = wlRM;' : ''} vWlP = transformed * ${s}; vWlN = objectNormal; vWlX = normalMatrix[0]; vWlY = normalMatrix[1]; vWlZ = normalMatrix[2];`);
    sh.fragmentShader = sh.fragmentShader.replace('#include <common>', `#include <common>
uniform sampler2D tWlC; uniform sampler2D tWlN; ${ecken ? 'varying vec2 vWlRM;' : ''} varying vec3 vWlP; varying vec3 vWlN; varying vec3 vWlX; varying vec3 vWlY; varying vec3 vWlZ; vec2 wlO = vec2(0.0); float wlM = 0.22; vec3 wlD = vec3(0.0);
vec4 wlProbe(sampler2D t, vec2 q) { vec2 g = q / wlM; return textureGrad(t, wlO + 0.006 + fract(g) * 0.488, dFdx(g) * 0.488, dFdy(g) * 0.488); }
vec3 wlGew() { vec3 w = pow(abs(normalize(vWlN)), vec3(4.0)); return w / (w.x + w.y + w.z + 1e-4); }`)
      .replace('#include <color_fragment>', `#include <color_fragment>
 { vec3 c = diffuseColor.rgb; float lum = dot(c, vec3(0.3, 0.59, 0.11));
   int f = ${ecken ? 'vWlRM.y' : 'metalness'} > 0.2 ? 1 : (c.r > c.g * 1.8 && c.r > 0.06) ? 2 : lum > 0.08 ? 0 : 3;
   wlO = f == 0 ? vec2(0.0, 0.5) : f == 1 ? vec2(0.5, 0.5) : f == 2 ? vec2(0.0, 0.0) : vec2(0.5, 0.0);
   wlM = f == 0 ? ${W.meter[0].toFixed(3)} : f == 1 ? ${W.meter[1].toFixed(3)} : f == 2 ? ${W.meter[2].toFixed(3)} : ${W.meter[3].toFixed(3)};
   vec3 w = wlGew(); vec3 tc = (wlProbe(tWlC, vWlP.zy).rgb * w.x + wlProbe(tWlC, vWlP.xz).rgb * w.y + wlProbe(tWlC, vWlP.xy).rgb * w.z) / ${W.mittel.toFixed(3)};
   float tl = dot(tc, vec3(0.2126, 0.7152, 0.0722));
   vec3 rel = 1.0 + ((f == 2 ? tc : vec3(tl)) - 1.0) * (f == 2 ? ${W.kontrastHolz.toFixed(2)} : ${W.kontrast.toFixed(2)});   // Holz: Maserung mit eigener Tönung; Kontrast angehoben (sonst aus 2 m kaum zu sehen)
   diffuseColor.rgb *= mix(vec3(1.0), clamp(rel, 0.2, 3.0), ${W.staerke.toFixed(2)});
   // Abrieb an Kanten: Krümmung = Normalenänderung je Meter (die Modelle haben gerundete Kanten, client/runden.mjs), fleckig über die Textur
   float kr = length(fwidth(vWlN)) / max(length(fwidth(vWlP)), 1e-5), kante = smoothstep(${W.kante[0].toFixed(1)}, ${W.kante[1].toFixed(1)}, kr) * smoothstep(0.75, 1.15, tl);
   diffuseColor.rgb = f == 1 ? mix(diffuseColor.rgb, vec3(0.30, 0.30, 0.31), kante * 0.75) : mix(diffuseColor.rgb, diffuseColor.rgb * 1.7 + 0.025, kante * 0.55);   // blanker Stahl / heller abgegriffen
   wlD = vec3(tl, kante, 0.0); }`)
      .replace('#include <roughnessmap_fragment>', `#include <roughnessmap_fragment>
 ${ecken ? 'roughnessFactor = vWlRM.x;' : ''} roughnessFactor = clamp(roughnessFactor * mix(1.12, 0.8, clamp(wlD.x - 0.6, 0.0, 1.0)) * (1.0 - 0.45 * wlD.y), 0.04, 1.0);`)   // Kratzer und Abrieb glänzen etwas mehr
      .replace('#include <metalnessmap_fragment>', `#include <metalnessmap_fragment>${ecken ? '\n metalnessFactor = vWlRM.y;' : ''}`)
      .replace('#include <normal_fragment_maps>', `#include <normal_fragment_maps>
 { vec3 w = wlGew(); vec3 nx = wlProbe(tWlN, vWlP.zy).xyz * 2.0 - 1.0, ny = wlProbe(tWlN, vWlP.xz).xyz * 2.0 - 1.0, nz = wlProbe(tWlN, vWlP.xy).xyz * 2.0 - 1.0;
   vec3 d = vec3(0.0, nx.y, nx.x) * w.x + vec3(ny.x, 0.0, ny.y) * w.y + vec3(nz.x, nz.y, 0.0) * w.z;   // Neigung in Modellkoordinaten (vereinfacht)
   normal = normalize(normal + (vWlX * d.x + vWlY * d.y + vWlZ * d.z) * ${W.relief.toFixed(2)}); }`);
  }
  customProgramCacheKey() { return 'waffenlack' + (this.userData.wlSkala ?? 1).toFixed(4) + (this.userData.wlEcken ? 'e' : ''); }
  customProgramCacheKey0() { return this.customProgramCacheKey(); }
}
// Material → WaffenlackMaterial (gleiche Werte); ohne Wirkung bei Teilen mit eigener Textur, Shader-Materialien und auf SPAREN
export function waffeLack(mat, skala = 1) {
  if (SPAREN || !mat?.isMeshStandardMaterial || mat.map || mat instanceof WaffenlackMaterial || mat.isShaderMaterial || Object.hasOwn(mat, 'onBeforeCompile')) return mat;
  const n = new WaffenlackMaterial().copy(mat); n.userData = { ...mat.userData, wlSkala: skala };
  return n;
}
// alle Netze eines geladenen Waffenmodells (ohne Visier-Aufbauten und Teile mit eigener Textur)
export function waffeLackieren(g) {
  g.updateMatrixWorld(true);
  const ersatz = new Map(), inv = new THREE.Matrix4().copy(g.matrixWorld).invert(), M = new THREE.Matrix4(), S = new THREE.Vector3();
  g.traverse(o => {
    if (!o.isMesh) return;
    for (let p = o; p && p !== g; p = p.parent) if (p.name === 'visier') return;
    M.multiplyMatrices(inv, o.matrixWorld); S.setFromMatrixScale(M);
    const sk = (S.x + S.y + S.z) / 3, neu = m => { const k = m?.uuid + ':' + sk.toFixed(4); if (!ersatz.has(k)) ersatz.set(k, waffeLack(m, sk)); return ersatz.get(k); };
    o.material = Array.isArray(o.material) ? o.material.map(neu) : neu(o.material);
  });
  return g;
}

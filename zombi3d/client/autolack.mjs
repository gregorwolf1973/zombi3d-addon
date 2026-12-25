// 20.12. Gregor („die Autos sind so einfarbig und unecht, alle…“): geparkte und fahrende Zivilautos bekommen echten Lack und Spuren.
// - Lack glänzt (Rauheit 0,2–0,3, leicht metallisch), Fläche mit leichter Wolkigkeit; manche Autos von der Sonne ausgebleicht
// - unten Schlamm und Spritzer (Schweller, Radkästen, Stoßstangen) mit unregelmäßiger Grenze, je Auto verschieden hoch und stark
// - waagrechte Flächen (Dach, Haube, Kofferraum) mit Staub und Blütenstaub – die Autos stehen seit Wochen
// - etwa jedes vierte Auto mit kleinen Rostflecken unten und an Kanten (Rost aus dem Sperren-Atlas, client/sperrbild.mjs, CC0)
// Woran der Shader den Lack erkennt: tuerauto (Stufenheck) – reinweiße Eckfarbe; Modelle mit Eckfarben – die häufigste Eckfarbe des Modells (wird gemessen);
// Modelle mit Textur (Opel, Limousine) – überall, schwächer.
// Höhe über dem Autoboden: Attribut aAutoY (m + 10, in client/weltobjekte.mjs teile() aus der Lage des Teils gerechnet; fehlt es, bleibt das Auto unten sauber).
import * as THREE from 'three';
import { sperrAtlas, SPERR_GLSL } from './sperrbild.mjs';

// häufigste Eckfarbe (auf 0,05 gerundet) einer Geometrie = Lackfarbe im Modell
export function lackFarbeMessen(geo) {
  const c = geo?.attributes?.color; if (!c) return null;
  const h = new Map(); let best = null, bn = 0;
  for (let i = 0; i < c.count; i += 1) {
    const r = Math.round(c.getX(i) * 20), g = Math.round(c.getY(i) * 20), b = Math.round(c.getZ(i) * 20);
    if (r + g + b < 3) continue;   // Schwarz (Scheiben, Reifen, Spalten) ist nie Lack
    const k = r * 441 + g * 21 + b, n = (h.get(k) ?? 0) + 1; h.set(k, n); if (n > bn) { bn = n; best = [r / 20, g / 20, b / 20]; }
  }
  return best;
}

// Höhe über dem Autoboden als Attribut (m = Lage des Teils im Auto, Fußpunkt y = 0)
const V = new THREE.Vector3();
export function autoHoeheSetzen(geo, m) {
  const p = geo.attributes.position, a = new Float32Array(p.count);
  for (let i = 0; i < p.count; i++) a[i] = V.fromBufferAttribute(p, i).applyMatrix4(m).y + 10;
  geo.setAttribute('aAutoY', new THREE.BufferAttribute(a, 1));
}

// Lack in Texturen (Opel, Limousine: Karosserie, Scheiben, Reifen und Felgen in einem Bild): Maske nach Helligkeit und Buntheit des Texels
// (gemessen 20.12.: Opel-Karosserie hell 0,55–0,85, Limousine grau um 0,56; Reifen, Scheiben dunkel, Leuchten bunt)
const TEXTUR_MASKE = {
  lada: 'smoothstep(0.3, 0.5, tl) * (1.0 - smoothstep(0.06, 0.12, ts))',   // Kertsch: Lack im Modell auf Hellgrau gebracht (tools/krimautos_bauen.mjs)
  opel: 'smoothstep(0.5, 0.62, tl) * (1.0 - smoothstep(0.08, 0.16, ts))',
  limousine: '(1.0 - smoothstep(0.06, 0.12, abs(tl - 0.56))) * (1.0 - smoothstep(0.08, 0.16, ts))',
};
for (const a of ['buchanka', 'wolga', 'wolgabock']) TEXTUR_MASKE[a] = TEXTUR_MASKE.lada;
// art: 'weiss' (tuerauto), [r,g,b] (Eckfarbe des Lacks), 'textur:<auto>' oder 'ohne' (Reifen, Felgen: nur Schlamm)
export function autoLack(mat, art) {
  if (!mat || mat.userData.autolack || mat.transparent) return mat;
  mat.userData.autolack = true;
  const a = sperrAtlas(), vor = mat.onBeforeCompile, schluessel = Array.isArray(art) ? art.map(v => v.toFixed(2)).join(',') : art;
  const textur = typeof art === 'string' && art.startsWith('textur'), tMaske = textur ? TEXTUR_MASKE[art.slice(7)] ?? '0.75' : null;
  const maske = art === 'weiss' ? '(min(color.r, min(color.g, color.b)) > 0.95 ? 1.0 : 0.0)'
    : Array.isArray(art) ? `(1.0 - smoothstep(0.03, 0.07, distance(color.rgb, vec3(${art.map(v => v.toFixed(3)).join(', ')}))))` : textur ? '1.0' : '0.0';
  mat.onBeforeCompile = (sh, r) => {
    vor?.call(mat, sh, r);
    sh.uniforms.tSpC = { value: a.c };
    sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nattribute float aAutoY; varying vec3 vAP; varying vec3 vAN; varying float vAY; varying float vAL; varying float vAZ; varying vec3 vATint;')
      .replace('#include <begin_vertex>', `#include <begin_vertex>
 { vec4 wp = vec4(transformed, 1.0); vec3 wn = objectNormal; mat4 im = modelMatrix;
#ifdef USE_INSTANCING
   im = modelMatrix * instanceMatrix;
#endif
   vAP = (im * wp).xyz; vAN = normalize(mat3(im) * wn); vAY = aAutoY > 5.0 ? aAutoY - 10.0 : 9.0;
   vAZ = fract(sin(dot(floor(im[3].xz * 2.0), vec2(12.9898, 78.233))) * 43758.5453);
#ifdef USE_COLOR
   vAL = ${maske};
#else
   vAL = ${textur ? '1.0' : '0.0'};
#endif
#ifdef USE_INSTANCING_COLOR
   vATint = instanceColor.rgb;
#else
   vATint = vec3(1.0);
#endif
 }`);
    sh.fragmentShader = sh.fragmentShader.replace('#include <common>', `#include <common>
uniform sampler2D tSpC; varying vec3 vAP; varying vec3 vAN; varying float vAY; varying float vAL; varying float vAZ; varying vec3 vATint;
${SPERR_GLSL}`)
      .replace('#include <color_fragment>', `#include <color_fragment>
 float alDreck = 0.0, alLack = vAL;
 ${art === 'ohne' ? '' : `{ // 20.12. Lackfarbe des Autos (Instanzfarbe bzw. Materialfarbe) nur auf dem Lack, Scheiben, Lichter, Grill, Felgen behalten ihre Farbe
   // 24.12. Gregor („Warum leuchten manche Autos?“): beim tuerauto färbt schon der Vertexshader nur den Lack (weltobjekte.mjs tuerautoLack); dort nicht noch einmal durch die
   // Lackfarbe teilen – Scheiben und Felgen roter Autos wurden sonst 50-mal so grün und blau und strahlten türkis
   vec3 tint = max(${art === 'weiss' ? 'diffuse' : 'vATint * diffuse'}, vec3(0.02)), roh = min(diffuseColor.rgb / tint, vec3(1.0));
   ${textur ? `float tl = dot(roh, vec3(0.3, 0.59, 0.11)), ts = max(roh.r, max(roh.g, roh.b)) - min(roh.r, min(roh.g, roh.b)); alLack = ${tMaske};` : ''}
   diffuseColor.rgb = mix(roh, diffuseColor.rgb, alLack); }`}
 {
   float z1 = vAZ, z2 = fract(vAZ * 7.31 + 0.2), z3 = fract(vAZ * 13.71 + 0.5), z4 = fract(vAZ * 3.17 + 0.7);
   float nG = dot(sperrTri(tSpC, vec2(0.0, 0.5), vAP * 0.37, vAN, 1.0), vec3(0.3, 0.59, 0.11));   // grobes Rauschen (Beton, groß)
   float nF = dot(sperrTri(tSpC, vec2(0.5, 0.0), vAP, vAN, 0.45), vec3(0.3, 0.59, 0.11));          // feines Rauschen (Fels)
   float gN = clamp((nG - 0.3) * 5.0 + 0.5, 0.0, 1.0), fN = clamp((nF - 0.2) * 4.0 + 0.5, 0.0, 1.0);
   float lum = dot(diffuseColor.rgb, vec3(0.3, 0.59, 0.11));
   // Lack: leichte Wolkigkeit, manche ausgebleicht (Sonne, Wochen im Freien)
   diffuseColor.rgb *= 1.0 + (gN - 0.5) * 0.08 * alLack;
   diffuseColor.rgb = mix(diffuseColor.rgb, vec3(lum) * 1.08 + 0.025, alLack * z2 * z2 * 0.35);
   // Rost unten und an Kanten bei etwa jedem dritten Auto
   float rostT = alLack * step(0.75, z3) * smoothstep(0.8, 0.92, gN * 0.45 + fN * 0.45 + smoothstep(0.6, 0.1, vAY) * 0.45);
   vec3 rost = sperrTri(tSpC, vec2(0.5, 0.5), vAP, vAN, 0.5);
   diffuseColor.rgb = mix(diffuseColor.rgb, mix(vec3(dot(rost, vec3(0.3, 0.59, 0.11))), rost, 0.8) * 1.05, rostT);
   // Schlamm von unten: Grenze 0,2–0,5 m, unregelmäßig; darüber Spritzer
   float grenze = 0.18 + 0.3 * z1 + (gN - 0.5) * 0.22 + (fN - 0.5) * 0.08;
   float schlamm = smoothstep(grenze + 0.05, grenze - 0.08, vAY) * (0.55 + 0.4 * z4);
   schlamm = max(schlamm, smoothstep(0.78, 0.9, fN) * smoothstep(grenze + 0.3, grenze, vAY) * 0.6);
   vec3 sf = mix(vec3(0.16, 0.13, 0.095), vec3(0.24, 0.2, 0.15), fN) * (0.85 + 0.3 * gN);
   diffuseColor.rgb = mix(diffuseColor.rgb, sf, schlamm);
   // Staub auf waagrechten Flächen (Dach, Haube, Kofferraum), je Auto 15–80 %
   float oben = smoothstep(0.55, 0.9, vAN.y) * step(0.4, vAY);
   float staub = oben * smoothstep(0.4, 0.85, gN * 0.7 + fN * 0.3 + (z2 - 0.5) * 0.5) * (0.05 + 0.22 * z4) * mix(0.45, 1.0, alLack);   // 20.12. weniger, auf Scheiben nur halb (Gregor: „sehen unecht aus“)
   diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.4, 0.37, 0.32) * (0.85 + 0.3 * fN), staub);
   alDreck = max(max(schlamm, staub), rostT);
 }`)
      .replace('#include <roughnessmap_fragment>', `#include <roughnessmap_fragment>
 roughnessFactor = mix(roughnessFactor, 0.24 + 0.1 * fract(vAZ * 5.3), alLack);   // Klarlack
 roughnessFactor = mix(roughnessFactor, 0.92, alDreck);`)
      .replace('#include <metalnessmap_fragment>', `#include <metalnessmap_fragment>
 metalnessFactor = mix(metalnessFactor, step(0.5, fract(vAZ * 2.9)) * 0.35, alLack * (1.0 - alDreck));`);
  };
  const alt = mat.customProgramCacheKey?.bind(mat);
  mat.customProgramCacheKey = () => (alt ? alt() : '') + '|autolack' + schluessel;
  mat.customProgramCacheKey0 = mat.customProgramCacheKey;
  mat.needsUpdate = true;
  return mat;
}

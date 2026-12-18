// Gemeinsames Material aller Möbel (0.26.1): beleuchtet wie Wände und Figuren (MeshStandardMaterial), Oberfläche je Stoffklasse des Eckpunkts
// (gemeinsam/moebelstoffe.mjs) mit der Mustertextur in Kasten-Projektion (Maßstab in Metern, unabhängig von der Streckung des Modells), Farben je Möbelstück
// aus dem Instanz-Attribut aStil und Gebrauchsspuren (Schmutz unten, Kratzer, Rost, verkohlt). Ein Programm, ein Zeichenaufruf je Modell.
import * as THREE from 'three';
import { KLASSEN, PALETTE_HOLZ, PALETTE_STOFF, PALETTE_LACK, ECK_FAKTOR } from '../gemeinsam/moebelstoffe.mjs';
import { stoffDaten } from './moebelstoff.mjs';

const N = KLASSEN.length;
const farben = l => l.map(h => new THREE.Color(h));   // Hex = sRGB → linear

// 0.51.5: auf Touch-Geräten 256 statt 512 (Start am Tablet: die Musterberechnung kostete dort über eine halbe Sekunde, dazu 1,4 statt 0,35 MB Grafikspeicher)
const GROB = typeof matchMedia === 'function' && (matchMedia('(pointer: coarse)').matches || /[?&]kleinetexturen/.test(globalThis.location?.search ?? ''));
export function moebelTextur(n = GROB ? 256 : 512) {
  const t = new THREE.DataTexture(stoffDaten(n), n, n, THREE.RGBAFormat);
  t.wrapS = t.wrapT = THREE.RepeatWrapping; t.magFilter = THREE.LinearFilter; t.minFilter = THREE.LinearMipmapLinearFilter; t.generateMipmaps = true; t.anisotropy = 4; t.needsUpdate = true;
  return t;
}

// 17.12. helle Einzelpunkte an schmalen Kanten: Mit Kantenglättung rechnet die Grafikkarte Eckfarben, Normalen und Schatten auch für Bildpunkte aus, deren Mitte neben einem winzigen Dreieck liegt,
// und landet dabei weit außerhalb. „centroid“ hält die Werte innerhalb des Dreiecks.
const RAND = ['normal_pars_vertex', 'normal_pars_fragment', 'shadowmap_pars_vertex', 'shadowmap_pars_fragment', 'lights_physical_pars_fragment', 'color_pars_vertex', 'color_pars_fragment'];
export function randfest(sh) {
  for (const a of ['vertexShader', 'fragmentShader']) {
    let t = sh[a]; for (const r of RAND) if (t.includes(`#include <${r}>`)) t = t.replace(`#include <${r}>`, () => THREE.ShaderChunk[r]);
    sh[a] = t.replace(/^([ \t]*)varying (vec3 vNormal|vec3 vColor|vec3 vMFarbe|vec4 vMArt|vec3 vMWahl|vec3 vMN|vec4 vMZ|vec3 vViewPosition|vec4 vDirectionalShadowCoord|vec4 vSpotLightCoord|vec4 vPointShadowCoord)/gm, '$1centroid varying $2');
  }
}

export function moebelMaterial(textur = moebelTextur()) {
  const uniforms = {
    tMoebel: { value: textur },
    uKFarbe: { value: KLASSEN.map(k => new THREE.Color(k.farbe).multiplyScalar(k.hell)) },
    uKA: { value: KLASSEN.map(k => new THREE.Vector4(k.rau, k.metall, k.muster, k.jeM)) },
    uKB: { value: KLASSEN.map(k => new THREE.Vector3(k.stark, k.palette, { stoff: 0, holz: 1, rost: 2, glatt: 3 }[k.schaden])) },
    uHolz: { value: farben(PALETTE_HOLZ) }, uStoff: { value: farben(PALETTE_STOFF) }, uLack: { value: farben(PALETTE_LACK) },
  };
  const mat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 1, metalness: 0 });
  mat.name = 'moebel';
  mat.onBeforeCompile = sh => {
    Object.assign(sh.uniforms, uniforms);
    sh.vertexShader = sh.vertexShader
      .replace('#include <common>', `#include <common>
attribute vec2 _stoff; attribute vec4 aStil;
uniform vec3 uKFarbe[${N}]; uniform vec4 uKA[${N}]; uniform vec3 uKB[${N}];
uniform vec3 uHolz[${PALETTE_HOLZ.length}]; uniform vec3 uStoff[${PALETTE_STOFF.length}]; uniform vec3 uLack[${PALETTE_LACK.length}];
varying vec3 vMFarbe;
varying vec4 vMArt;
varying vec3 vMWahl;
varying vec3 vMP;
varying vec3 vMN;
varying vec4 vMZ;`)
      .replace('#include <begin_vertex>', `#include <begin_vertex>
{ int k = int(_stoff.x * 255.0 + 0.5);
  vec3 mas = vec3(1.0); vec2 versatz = vec2(0.0);
#ifdef USE_INSTANCING
  mas = vec3(length(instanceMatrix[0].xyz), length(instanceMatrix[1].xyz), length(instanceMatrix[2].xyz));
  versatz = fract(instanceMatrix[3].xz * vec2(0.3717, 0.5923));   // jedes Stück zeigt einen anderen Ausschnitt der Textur
#endif
  vec3 f = uKFarbe[k]; float pal = uKB[k].y;
  if (pal > 0.5) f *= pal < 1.5 ? uHolz[int(aStil.x + 0.5)] : pal < 2.5 ? uStoff[int(aStil.y + 0.5)] : uLack[int(aStil.z + 0.5)];
  vMFarbe = f; vMArt = uKA[k]; vMWahl = uKB[k]; vMP = position * mas; vMN = normal; vMZ = vec4(versatz, aStil.w, _stoff.y); }`);
    sh.fragmentShader = sh.fragmentShader
      .replace('#include <common>', `#include <common>
uniform sampler2D tMoebel;
varying vec3 vMFarbe;
varying vec4 vMArt;
varying vec3 vMWahl;
varying vec3 vMP;
varying vec3 vMN;
varying vec4 vMZ;
float moeRau; float moeMetall;`)
      .replace('#include <color_fragment>', `{
  vec3 an = abs(vMN); bool liegt = an.y >= an.x && an.y >= an.z;
  vec2 q = liegt ? vMP.xz : an.x >= an.z ? vMP.yz : vMP.yx;   // Maserung: liegende Flächen entlang x, stehende senkrecht
  vec2 uv = q * vMArt.w + vMZ.xy;
  vec4 t = texture2D(tMoebel, uv), g = texture2D(tMoebel, q * 0.55 + vMZ.yx * 3.1 + vec2(vMP.y + vMP.x, vMP.z) * 0.13);
  float m = vMArt.z < 0.5 ? t.r : vMArt.z < 1.5 ? t.g : vMArt.z < 2.5 ? t.b : t.a;
  float abn = min(vMZ.z, 1.0), brand = step(1.5, vMZ.z), hoch = vMZ.w, art = vMWahl.z;
  vec3 c = clamp(vColor.rgb, 0.0, 1.0) * ${(1 / ECK_FAKTOR).toFixed(5)} * vMFarbe * max(0.15, 1.0 + (m - 0.5) * 1.6 * vMWahl.x);
  c *= 0.92 + (g.a - 0.5) * 0.22;                                  // leichte Wolkigkeit
  moeRau = clamp(vMArt.x + (0.5 - m) * 0.25, 0.05, 1.0); moeMetall = vMArt.y;
  if (art > 0.5 && art < 1.5) {                                    // Holz: abgestoßene, helle Kratzer
    float k = smoothstep(0.66, 0.8, texture2D(tMoebel, uv * 0.8 + 0.41).b) * abn;
    c = mix(c, c * 1.7 + vec3(0.05, 0.035, 0.018), k * 0.8); moeRau = mix(moeRau, 0.9, k);
  } else if (art > 1.5 && art < 2.5) {                             // Metall und Lack: Rost in Flecken, unten zuerst
    float r = smoothstep(0.72 - 0.2 * abn, 0.9 - 0.2 * abn, g.a + (1.0 - hoch) * 0.12 + (0.5 - t.b) * 0.35) * smoothstep(0.15, 0.7, abn);
    c = mix(c, mix(vec3(0.19, 0.065, 0.018), vec3(0.055, 0.024, 0.01), t.b), r); moeRau = mix(moeRau, 0.92, r); moeMetall *= 1.0 - r;
  }
  float dreck = smoothstep(0.78 - 0.32 * abn, 1.02 - 0.2 * abn, g.a) * (0.25 + 0.75 * abn)                      // Flecken
    + (1.0 - smoothstep(0.0, 0.28, hoch)) * (0.22 + 0.4 * abn) * (0.45 + g.a)                                    // Schmutzrand am Boden
    + (liegt && vMN.y > 0.0 ? smoothstep(0.45, 0.75, g.b + (g.a - 0.5)) * abn * 0.3 : 0.0);                      // Staub und Dreck oben
  if (art > 2.5) dreck *= 0.75;
  c = mix(c, vec3(0.036, 0.026, 0.016), clamp(dreck, 0.0, 0.78)); moeRau = mix(moeRau, 0.95, clamp(dreck, 0.0, 1.0));
  if (brand > 0.5) {                                               // ausgebrannt: verkohlt mit Ascheflecken, Reste der Farbe
    c = mix(c * 0.16 + vec3(0.012), vec3(0.15, 0.135, 0.12), smoothstep(0.55, 0.85, g.a) * 0.8);   // Ascheflecken
    c = mix(c, vec3(0.006), smoothstep(0.46, 0.18, t.a)); moeRau = 0.9; moeMetall = 0.0;
  }
  c *= 0.9 + 0.1 * vMN.y + 0.05 * vMN.x * vMN.x;                    // Flächen auch im flachen Licht unterscheidbar
  diffuseColor.rgb *= c;
}`)
      .replace('#include <roughnessmap_fragment>', 'float roughnessFactor = moeRau;')
      .replace('#include <metalnessmap_fragment>', 'float metalnessFactor = moeMetall;');
    randfest(sh);
  };
  mat.customProgramCacheKey0 = () => 'moebel';
  mat.userData.uniforms = uniforms;
  return mat;
}

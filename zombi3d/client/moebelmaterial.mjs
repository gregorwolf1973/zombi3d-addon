// Gemeinsames Material aller Möbel (0.26.1): beleuchtet wie Wände und Figuren (MeshStandardMaterial), Oberfläche je Stoffklasse des Eckpunkts
// (gemeinsam/moebelstoffe.mjs) mit der Mustertextur in Kasten-Projektion (Maßstab in Metern, unabhängig von der Streckung des Modells), Farben je Möbelstück
// aus dem Instanz-Attribut aStil und Gebrauchsspuren (Schmutz unten, Kratzer, Rost, verkohlt). Ein Programm, ein Zeichenaufruf je Modell.
import * as THREE from 'three';
import { KLASSEN, PALETTE_HOLZ, PALETTE_STOFF, PALETTE_LACK, ECK_FAKTOR } from '../gemeinsam/moebelstoffe.mjs';
import { stoffDaten, stoffSchritte } from './moebelstoff.mjs';
import { luft } from './luft.mjs';
import { haustexturU, HT_DEKL, haustexturLaden } from './haustextur.mjs';   // 20.12. echte Holzmaserung
import { SPAREN } from './sparen.mjs';
import { kohleTextur, KOHLE_GLSL } from './kohle.mjs';   // 20.12. ausgebrannt: Struktur von schwarzem Schiefer

// 20.12. echte Stoffe und Metall (ambientCG CC0, Graustufen-Atlas 2 × 2, Mittel 0,5; zombi3d-quellen/moebel-texturen/atlas_moebel.py):
// 0 Polster Fabric036, 1 Leinen Fabric062, 2 zerkratztes Metall Metal062B, 3 Kokos/Teppich Carpet016. Feld und Wiederholungen je Meter je Stoffklasse.
const MB_FELD = { stoff: [0, 2.5], stoff_dunkel: [0, 2.5], eigen_stoff: [0, 2.5], leinen: [1, 4], lampe: [1, 4], metall: [2, 0.8], metall_dunkel: [2, 0.8], rost: [2, 0.8], eigen_lack: [2, 0.8], kokos: [3, 2] };
const mbLeer = (() => { const t = new THREE.DataTexture(new Uint8Array([128]), 1, 1, THREE.RedFormat); t.needsUpdate = true; return t; })();
const mbU = { uMbAn: { value: 0 }, uMbAt: { value: mbLeer } };
let mbGestartet = false;
function moebelAtlasLaden() {
  if (mbGestartet || typeof document === 'undefined' || /[?&]ohnehaustextur/.test(location.search)) return; mbGestartet = true;
  const t = new THREE.TextureLoader().load(`welt/texturen/moebel_at${SPAREN ? '_k' : ''}.webp`, () => { mbU.uMbAn.value = 1; });
  t.wrapS = t.wrapT = THREE.ClampToEdgeWrapping; t.anisotropy = SPAREN ? 2 : 8; t.generateMipmaps = true; t.minFilter = THREE.LinearMipmapLinearFilter; mbU.uMbAt.value = t;
}

const N = KLASSEN.length;
const farben = l => l.map(h => new THREE.Color(h));   // Hex = sRGB → linear

// 0.51.5: auf Touch-Geräten 256 statt 512 (Start am Tablet: die Musterberechnung kostete dort über eine halbe Sekunde, dazu 1,4 statt 0,35 MB Grafikspeicher)
const GROB = typeof matchMedia === 'function' && (matchMedia('(pointer: coarse)').matches || /[?&]kleinetexturen/.test(globalThis.location?.search ?? ''));
// 22.12. vor dem Bau der Möbel in Häppchen gerechnet (spiel.mjs), damit die Auswahl bedienbar bleibt
let vorabStoff = null;
export async function moebelTexturVorab(n = GROB ? 256 : 512) { const g = stoffSchritte(n); for (;;) { const r = g.next(); if (r.done) { vorabStoff = { n, d: r.value }; return; } await luft(); } }
export function moebelTextur(n = GROB ? 256 : 512) {
  const t = new THREE.DataTexture(vorabStoff?.n === n ? vorabStoff.d : stoffDaten(n), n, n, THREE.RGBAFormat);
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
  haustexturLaden(); moebelAtlasLaden();
  const uniforms = {
    tMoebel: { value: textur },
    uKFarbe: { value: KLASSEN.map(k => new THREE.Color(k.farbe).multiplyScalar(k.hell)) },
    uKA: { value: KLASSEN.map(k => new THREE.Vector4(k.rau, k.metall, k.muster, k.jeM)) },
    uKB: { value: KLASSEN.map(k => new THREE.Vector3(k.stark, k.palette, { stoff: 0, holz: 1, rost: 2, glatt: 3 }[k.schaden])) },
    uKF: { value: KLASSEN.map(k => new THREE.Vector2(...(MB_FELD[k.name] ?? [-1, 1]))) },
    ...haustexturU, ...mbU, uHolz: { value: farben(PALETTE_HOLZ) }, uStoff: { value: farben(PALETTE_STOFF) }, uLack: { value: farben(PALETTE_LACK) },
  };
  const mat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 1, metalness: 0 });
  mat.name = 'moebel';
  mat.onBeforeCompile = sh => {
    Object.assign(sh.uniforms, uniforms); sh.uniforms.tKohle = { value: kohleTextur() };
    sh.vertexShader = sh.vertexShader
      .replace('#include <common>', `#include <common>
attribute vec2 _stoff; attribute vec4 aStil;
uniform vec3 uKFarbe[${N}]; uniform vec4 uKA[${N}]; uniform vec3 uKB[${N}]; uniform vec2 uKF[${N}];
varying vec2 vMF;
uniform vec3 uHolz[${PALETTE_HOLZ.length}]; uniform vec3 uStoff[${PALETTE_STOFF.length}]; uniform vec3 uLack[${PALETTE_LACK.length}];
varying vec3 vMFarbe;
varying vec4 vMArt;
varying vec3 vMWahl;
varying vec3 vMP;
varying vec3 vMN;
varying vec4 vMZ;
varying float vMH;`)
      .replace('#include <begin_vertex>', `#include <begin_vertex>
{ int k = int(_stoff.x * 255.0 + 0.5);
  vec3 mas = vec3(1.0); vec2 versatz = vec2(0.0);
#ifdef USE_INSTANCING
  mas = vec3(length(instanceMatrix[0].xyz), length(instanceMatrix[1].xyz), length(instanceMatrix[2].xyz));
  versatz = fract(instanceMatrix[3].xz * vec2(0.3717, 0.5923));   // jedes Stück zeigt einen anderen Ausschnitt der Textur
#endif
  vec3 f = uKFarbe[k]; float pal = uKB[k].y;
  if (pal > 0.5) f *= pal < 1.5 ? uHolz[int(aStil.x + 0.5)] : pal < 2.5 ? uStoff[int(aStil.y + 0.5)] : uLack[int(aStil.z + 0.5)];
  vMFarbe = f; vMArt = uKA[k]; vMWahl = uKB[k]; vMH = (pal > 0.5 && pal < 1.5) ? (aStil.x < 0.5 ? 1.0 : aStil.x < 1.5 ? 2.0 : aStil.x < 2.5 ? 0.0 : aStil.x < 3.5 ? 2.0 : aStil.x < 4.5 ? 1.0 : aStil.x < 5.5 ? 0.0 : 3.0) : -1.0;   // Eiche, Nussbaum, Kiefer, Mahagoni, grau, Buche, lackiert → Maserungsfeld
  vMF = uKF[k];
  vMP = position * mas; vMN = normal; vMZ = vec4(versatz, aStil.w, _stoff.y); }`);
    sh.fragmentShader = sh.fragmentShader
      .replace('#include <common>', `#include <common>
uniform sampler2D tMoebel; uniform sampler2D tKohle;${KOHLE_GLSL}
${HT_DEKL}
uniform float uMbAn; uniform sampler2D uMbAt;
varying vec2 vMF;
float mbGrau(vec2 uv, float f) {
  vec2 o = vec2(mod(f, 2.0), floor(f / 2.0)), dx = dFdx(uv) * 0.5, dy = dFdy(uv) * 0.5, u = fract(uv) * 0.5 * 0.97 + 0.0075 + o * 0.5;
  return textureGrad(uMbAt, u, dx * 0.97, dy * 0.97).r * 2.0;
}
varying float vMH;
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
  float htg = htGrau(q * (vMH > 2.5 ? 0.45 : 0.7) + vMZ.xy, max(vMH, 0.0));   // Ableitungen außerhalb der Verzweigung
  if (uHtAn > 0.5 && vMH > -0.5 && vMArt.z < 0.5) m = mix(m, clamp(0.5 * htg, 0.0, 1.0), vMH > 2.5 ? 0.5 : 0.85);   // echte Maserung statt Rechenmuster
  float mbg = mbGrau(q * vMF.y + vMZ.xy, max(vMF.x, 0.0));                     // echte Stoffe und Metall (Ableitungen außerhalb der Verzweigung)
  if (uMbAn > 0.5 && vMF.x > -0.5) m = mix(m, clamp(0.5 * mbg, 0.0, 1.0), vMF.x > 1.5 && vMF.x < 2.5 ? 0.6 : 0.85);
  float abn = min(vMZ.z, 1.0), brand = step(1.5, vMZ.z), hoch = vMZ.w, art = vMWahl.z;
  float koG = texture2D(tKohle, q * 0.8 + vMZ.yx).r;   // 20.12. Kohle (außerhalb der Verzweigung)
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
    c = mix(kohleTon(koG) + c * 0.03, vec3(0.15, 0.135, 0.12), smoothstep(0.6, 0.88, g.a) * 0.7);   // 20.12. Kohle (Schiefer) mit Ascheflecken, Reste der Farbe
    moeRau = mix(kohleRau(koG), 0.95, smoothstep(0.6, 0.88, g.a)); moeMetall = 0.0;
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

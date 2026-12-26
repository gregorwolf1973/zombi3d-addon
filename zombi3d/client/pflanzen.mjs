// Bäume und Pflanzen in der Nähe (0.11.1): Quaternius Stylized Nature MegaKit (CC0, client/modelle/pflanzen/, tools/pflanzen_bauen.mjs).
// Bäume (client/welt/baeume.json): im Umkreis NAH_BAUM echte Baummodelle, weiter weg Bilder derselben Modelle (E13, client/baumimpostor.mjs: alle fernen Bäume
// ein Zeichenaufruf; ersetzt die Kugelbäume).
// Büsche, Blumen, Farne, Steine und Gras (client/welt/pflanzen.json, tools/pflanzen_platzieren.mjs) nur im jeweiligen Umkreis. Die großen Büsche sind
// Hindernisse (gemeinsam/buesche.mjs) und bleiben deshalb auch auf dem gezeichneten Boden stehen; alles andere ist Zierde.
// Die Blende am Rand rechnet der Shader in jedem Bild aus dem Abstand zum Spieler (weich auch bei schneller Fahrt); die Listen der nahen Modelle werden nur
// höchstens alle 0,15 s und nach mindestens 1,2 m Bewegung neu geschrieben, mit MARGE Metern Vorlauf.
// Gefällte Bäume (E6, client/zerstoerung.mjs): `faellen(i, w, sofort)` kippt Baum i um seinen Fuß in Richtung w (animiert, FALL_DAUER) und lässt ihn liegen – nah als Modell, fern als Bild.
// Seit 0.36.0 stehen die fernen Bilder je Weltkachel (ein Zeichenaufruf je Kachel, nur geladene), die Nahlisten suchen über ein Ortsraster.
import { weltSprache } from '../gemeinsam/weltschrift.mjs';
import { FALL_DAUER, FALL_BODEN, FALL_WEIT, aufschlagT } from '../gemeinsam/baumstoss.mjs';
import { luft } from './luft.mjs';
import * as THREE from 'three';
import { GLTFLoader } from './lib/jsm/loaders/GLTFLoader.js';
import { MeshoptDecoder } from './lib/jsm/libs/meshopt_decoder.module.js';
import { feldAn, feldNr, feldAbstand, feldStufe, feldMerken } from './schattenfeld.mjs';
import { atlasBacken, impostorMaterial, impostorGeometrie } from './baumimpostor.mjs';
import { haselModelle } from './hasel.mjs';
import { BAUM_ARTEN, BAUM_QUER, HASEL_ART, HASEL_KAHL, istHaselArt, baumArt, baumDreh, stammMasse, schnittBei, stumpfHoehe } from '../gemeinsam/baeume.mjs';
import { stutzen } from '../gemeinsam/baumstutzen.mjs';
import { bruchTeil, stumpfTeile } from './baumbruch.mjs';
import { BUSCH_NAMEN } from '../gemeinsam/buesche.mjs';
import { fussHoehe, BUSCH_EINSENKEN } from '../gemeinsam/fusshoehe.mjs';
import { Raster } from '../gemeinsam/raster.mjs';
import { kachelNr } from '../gemeinsam/kacheln.mjs';
import { jeKachel } from '../gemeinsam/binaer.mjs';
import { ULTRA, laubLicht } from './ultra.mjs';
import { STUFE, LAUB_STUFE, LAUB_LIEGEND, laubAnteil } from '../gemeinsam/kriegsbaum.mjs';
import { BodenAeste } from './bodenaeste.mjs';
import { kohleTextur, KOHLE_GLSL } from './kohle.mjs';   // 20.12. verkohlte Bäume: Schiefer-Struktur
import { WINTER_GLSL, WINTER_LAUB, WINTER_BLATT, FRUEHLING } from './winterfarbe.mjs';   // 20.12. Dezember: Gras, Laub, Büsche
import { verschneit } from './schnee.mjs';   // 26.12. Wetrowsk

const lader = new GLTFLoader(); lader.setMeshoptDecoder(MeshoptDecoder);
const laden = n => lader.loadAsync('modelle/pflanzen/' + n + '.glb').then(g => g.scene).catch(e => { console.warn('Pflanze ' + n + ' fehlt:', e.message); return null; });
// 15.12. Stufe „Ultra“: Bäume, Hasel und Büsche aus tools/baeume_ultra_bauen.mjs (ez-tree, MIT) – gleiche Höhe, Stammlage und Stammdicke wie die bisherigen Arten. Fehlt eine Datei: altes Modell
const ladenUltra = n => lader.loadAsync('modelle/pflanzen_ultra/' + n + '.glb').then(g => { g.scene.traverse(o => { if (o.isMesh && /leaves/i.test(o.material?.name ?? '')) laubLicht(o.material); }); g.scene.userData.hoehe = 1; g.scene.userData.ultra = true; return g.scene; }).catch(e => { console.warn('Ultra-Baum ' + n + ' fehlt:', e.message); return null; });
export { FALL_DAUER };
export const NAH_BAUM = 60, NAH_BAUM_MIN = 36, MARGE = 4, NAH = { Bush_Common: 90, Bush_Common_Flowers: 80, Rock_Medium_1: 70, Grass_Common_Short: 32, Grass_Wispy_Short: 32 }, NAH_STANDARD = 55;

// Teile eines Modells, Fuß auf y = 0. Büsche & Co.: Mitte des Hüllrechtecks im Ursprung. baum: auf Höhe 1 normiert (dann je Instanz mit der Baumhöhe
// skaliert), der Modellursprung (Stammfuß) bleibt – die Krone ist oft einseitig –, und tief angesetzte Äste fallen weg (gemeinsam/baumstutzen.mjs).
// Den Stamm auf Körperhöhe rückt je Baum die Instanzmatrix über seinen Platz (gemeinsam/baeume.mjs stammMasse).
function teile(szene, baum, stutzenAn = baum, ultraLaub = false) {   // 12.12. stutzenAn = false: Haselstrauch, das Laub reicht bis zum Boden (client/hasel.mjs)
  szene.updateMatrixWorld(true);
  const bb = new THREE.Box3().setFromObject(szene, true), mitte = bb.getCenter(new THREE.Vector3()), hoehe = szene.userData.hoehe ?? bb.max.y - bb.min.y, f = baum ? 1 / hoehe : 1;
  const korr = new THREE.Matrix4().makeScale(f, f, f).multiply(new THREE.Matrix4().makeTranslation(baum ? 0 : -mitte.x, -bb.min.y, baum ? 0 : -mitte.z)), aus = [];
  // 22.12. Gregor (−255/15): „hier schwebt ein Zweig, ohne dass dort ein Ast ist“ – Ultra-Bäume wurden nicht gestutzt; ihre untersten Nadelkarten hängen an
  // fingerdünnen Ästchen (aus der Nähe unsichtbar). Dort nur das Laub unter ULTRA_LAUB_UNTEN der Höhe weg, Äste und Stamm bleiben (Haselsträucher nicht: stutzenAn).
  szene.traverse(o => { if (o.isMesh) aus.push({ geo: stutzenAn ? gestutzt(o, bb.min.y, hoehe) : ultraLaub && istLaubMat(o.material) ? gestutzt(o, bb.min.y, hoehe, ULTRA_LAUB_UNTEN, true) : o.geometry, mat: o.material, m: korr.clone().multiply(o.matrixWorld) }); });
  return aus;
}
// 0.75.0 große Büsche runder: Das Modell ist ein kantiger Laubwürfel. Jedes Blatt rückt (als Ganzes) zu 65 % auf ein Ellipsoid um die Laubmitte (Ecken nach
// innen, Seitenmitten nach außen); danach wirkt der Busch wie eine gewachsene Kuppel. Auf Kopien der Geometrie (die Vorlage teilen sich andere Modelle).
const BUSCH_RUND = 0.65;
// zusammenhängende Teile (einzelne Blätter) einer Geometrie: Teilnummer je Ecke
function teilNummern(geo) {
  const n = geo.attributes.position.count, eltern = Int32Array.from({ length: n }, (_, i) => i), wurzel = i => { while (eltern[i] !== i) i = eltern[i] = eltern[eltern[i]]; return i; };
  const idx = geo.index ? geo.index.array : Int32Array.from({ length: n }, (_, i) => i);
  for (let i = 0; i < idx.length; i += 3) { const a = wurzel(idx[i]); eltern[wurzel(idx[i + 1])] = a; eltern[wurzel(idx[i + 2])] = a; }
  return Int32Array.from({ length: n }, (_, i) => wurzel(i));
}
function buschRunden(tl) {
  const v = new THREE.Vector3(), bb = new THREE.Box3();
  for (const t of tl) { const p = t.geo.attributes.position; for (let i = 0; i < p.count; i++) bb.expandByPoint(v.fromBufferAttribute(p, i).applyMatrix4(t.m)); }
  const c = bb.getCenter(new THREE.Vector3()), r = bb.getSize(new THREE.Vector3()).multiplyScalar(0.5); c.y = bb.min.y + r.y * 0.9;
  for (const t of tl) {
    t.geo = t.geo.clone(); const p = t.geo.attributes.position, inv = t.m.clone().invert(), teil = teilNummern(t.geo);
    // Blattmitte je Teil (Welt des Modells), daraus die Verschiebung zur Kuppel; das Blatt bleibt ganz, es rückt nur
    const mitte = new Map(); for (let i = 0; i < p.count; i++) { v.fromBufferAttribute(p, i).applyMatrix4(t.m); const m = mitte.get(teil[i]) ?? { x: 0, y: 0, z: 0, n: 0 }; m.x += v.x; m.y += v.y; m.z += v.z; m.n++; mitte.set(teil[i], m); }
    const schub = new Map();
    for (const [k, m] of mitte) {
      const x = m.x / m.n, y = m.y / m.n, z = m.z / m.n, ex = (x - c.x) / r.x, ey = (y - c.y) / (r.y * 1.1), ez = (z - c.z) / r.z, l = Math.hypot(ex, ey, ez);
      if (l < 0.2 || m.n > 400) { schub.set(k, [0, 0, 0]); continue; }   // Mitte und große Teile (Zweige) bleiben
      const f = (1 / l - 1) * BUSCH_RUND; schub.set(k, [(x - c.x) * f, Math.max(bb.min.y - y, (y - c.y) * f), (z - c.z) * f]);
    }
    for (let i = 0; i < p.count; i++) { const s = schub.get(teil[i]); v.fromBufferAttribute(p, i).applyMatrix4(t.m); v.x += s[0]; v.y += s[1]; v.z += s[2]; v.applyMatrix4(inv); p.setXYZ(i, v.x, v.y, v.z); }
    // 0.76.2 Zufallszahl je Blatt (für die Nah-Durchsicht, nahDurchsicht()); große Teile (Zweige) bleiben stehen
    const blatt = new Float32Array(p.count); for (let i = 0; i < p.count; i++) { const m = mitte.get(teil[i]); blatt[i] = m.n > 400 ? 1 : Math.abs(Math.sin(teil[i] * 12.9898 + 78.233) * 43758.5453) % 1; }
    t.geo.setAttribute('aBlatt', new THREE.BufferAttribute(blatt, 1));
    t.geo.computeBoundingSphere();
  }
  return tl;
}
// 15.12. Ultra: neuer Busch, auf Breite und Höhe des bisherigen Modells gebracht (Kollision gemeinsam/buesche.mjs bleibt gleich)
function buschTeile(neu, alt) {
  const a = new THREE.Box3().setFromObject(alt, true).getSize(new THREE.Vector3()), b = new THREE.Box3().setFromObject(neu, true), g = b.getSize(new THREE.Vector3()), m = b.getCenter(new THREE.Vector3()), q = (a.x + a.z) / (g.x + g.z) * 1.08;
  const korr = new THREE.Matrix4().makeScale(q, a.y / g.y * 1.05, q).multiply(new THREE.Matrix4().makeTranslation(-m.x, -b.min.y, -m.z)), aus = [];
  neu.updateMatrixWorld(true); neu.traverse(o => { if (o.isMesh) aus.push({ geo: o.geometry.clone(), mat: o.material.clone(), m: korr.clone().multiply(o.matrixWorld) }); });
  for (const t of aus) if (/leaves/i.test(t.mat.name)) laubLicht(t.mat); return aus;
}
// 0.96.0 Nah-Durchsicht auch für die übrigen buschartigen Pflanzen (Plant_1_Big, Plant_7, Fern_1): nur die Zufallszahl je Blatt (aBlatt) anlegen, die Geometrie bleibt
const NAH_DURCH_ARTEN = ['Plant_1_Big', 'Plant_7', 'Fern_1'];
function blattZufall(tl) {
  for (const t of tl) {
    t.geo = t.geo.clone(); const n = t.geo.attributes.position.count, teil = teilNummern(t.geo), blatt = new Float32Array(n);
    for (let i = 0; i < n; i++) blatt[i] = Math.abs(Math.sin(teil[i] * 12.9898 + 78.233) * 43758.5453) % 1;
    t.geo.setAttribute('aBlatt', new THREE.BufferAttribute(blatt, 1));
  }
  return tl;
}
// 20.12. Grasbüschel im Winterton (client/winterfarbe.mjs): dieselben Flecken wie Boden und Halme an derselben Weltstelle
function winterGrasAn(mat) {
  if (mat.userData.z3dWinter) return;
  mat.userData.z3dWinter = true; const vorher = mat.onBeforeCompile, schluessel = mat.customProgramCacheKey;
  mat.onBeforeCompile = (sh, r) => {
    vorher?.call(mat, sh, r);
    sh.vertexShader = 'varying vec2 vWinterW;\n' + sh.vertexShader.replace('#include <fog_vertex>', '#include <fog_vertex>\n  #ifdef USE_INSTANCING\n  vWinterW = (modelMatrix * instanceMatrix * vec4(transformed, 1.0)).xz;\n  #else\n  vWinterW = (modelMatrix * vec4(transformed, 1.0)).xz;\n  #endif');
    sh.fragmentShader = 'varying vec2 vWinterW;\n' + WINTER_GLSL + sh.fragmentShader.replace('#include <color_fragment>', '#include <color_fragment>\n  diffuseColor.rgb = z3dWinterGras(diffuseColor.rgb, vWinterW);');
  };
  mat.customProgramCacheKey = () => (schluessel ? schluessel.call(mat) : '') + '|z3dWinter';
  mat.needsUpdate = true;
}
// 0.75.0 Laubfarbe je Busch (fest aus der Nummer): heller und von gelblich bis bläulich grün, damit nicht jeder Busch gleich dunkel aussieht
// 20.12. Gregor (Farben prüfen): im Dezember matter – Grün zurück, Rot hoch (oliv statt saftig); jeder fünfte Busch mit trockenem braunem Laub (Hainbuche, Buche), jeder siebte dunkel (immergrün)
const buschFarbe = (p, c) => { const a = (p.i * 0.7548776662) % 1, b = (p.i * 0.5698402910) % 1, d = (p.i * 0.3819660113) % 1, h = 1.08 + 0.3 * a;
  if (d < 0.2) return c.setRGB(h * (1.75 + 0.3 * b), h * 1.02, h * 0.62);
  if (d > 0.86) return c.setRGB(h * 0.78, h * 0.84, h * 0.8);
  return c.setRGB(h * (1.24 + 0.16 * b), h * 0.88, h * (0.8 + 0.14 * (1 - b))); };

// Geometrie mit denselben Eckpunkten, aber ohne die tiefen Äste
export const ULTRA_LAUB_UNTEN = 0.2;
const istLaubMat = m => [].concat(m).some(x => !/bark|rinde|stamm|trunk|wood/i.test(x?.name ?? '') && (/leaves|laub|needle|nadel/i.test(x?.name ?? '') || x?.alphaTest > 0));
function gestutzt(netz, unten, hoehe, grenze, laub = false) {
  const g = netz.geometry, p = g.attributes.position, v = new THREE.Vector3(), index = g.index ? Array.from(g.index.array) : Array.from({ length: p.count }, (_, i) => i);
  const neu = stutzen(i => v.fromBufferAttribute(p, i).applyMatrix4(netz.matrixWorld).toArray(), index, unten, hoehe, grenze, laub).index;
  if (neu.length === index.length) return g;
  const aus = new THREE.BufferGeometry(); for (const [name, a] of Object.entries(g.attributes)) aus.setAttribute(name, a);
  aus.setIndex(neu); aus.computeBoundingBox(); aus.computeBoundingSphere(); return aus;
}
// E8/E13: weiches Einblenden am Rand des Nahbereichs. Der Vertex-Shader rechnet je Instanz aus dem Abstand ihres Fußpunkts `aFuss` zur Mitte `uMitte`
// einen Blendwert (1 = voll, 0 = weg; uRand = Radius, Bandbreite); dazwischen verwirft der Fragment-Shader nach einem festen Punktmuster einen Teil der Pixel
// (Rasterblende: bleibt undurchsichtig, kein Sortieren, Tiefe stimmt). gegen = true: Gegenmuster für das ferne Baumbild – so lösen sich Modell und Bild lückenlos
// ineinander auf. Der Shader wird einmal beim Bau erweitert (onBeforeCompile), im Spiel ändern sich nur Zahlen.
export const BLEND_BAND = 14;
export const blendBand = r => Math.min(BLEND_BAND, r * 0.35);
export function blendeAn(mat, uniforms, gegen = false, immer = false) {
  if (mat.userData.z3dBlende) return mat;
  mat.userData.z3dBlende = true; const vorher = mat.onBeforeCompile, schluessel = mat.customProgramCacheKey;
  mat.onBeforeCompile = (sh, r) => {
    vorher?.call(mat, sh, r);
    sh.uniforms.uMitte = uniforms.uMitte; sh.uniforms.uRand = uniforms.uRand;
    sh.vertexShader = 'attribute vec2 aFuss;\nuniform vec2 uMitte;\nuniform vec2 uRand;\nvarying float vBlend;\n' + (immer ? 'attribute float aImmer;\n' : '') + sh.vertexShader.replace('#include <fog_vertex>', `#include <fog_vertex>
  vBlend = clamp((uRand.x - distance(aFuss, uMitte)) / uRand.y, 0.0, 1.0)${gegen ? ' - 1.0' : ''};${immer ? '\n  vBlend = max(vBlend, aImmer);' : ''}
  { float zb = abs(vBlend), zr = fract(sin(dot(aFuss, vec2(12.9898, 78.233))) * 43758.5453); if (vBlend < 0.0) zr = 1.0 - zr; if (zb < 0.002 || zr >= zb) gl_Position = vec4(2.0, 2.0, 2.0, 1.0); }`);
    // 20.12. Gregor („das Einblenden der Bäume in der Ferne sieht auf Ultra teilweise scheiße aus“): vorher wurden im Band Bildpunkte nach einem Punktmuster verworfen –
    // Modell und Fernbild lagen als Gitter übereinander. Jetzt wechselt jede Pflanze als Ganzes, an ihrer eigenen Stelle im Band (Zufall aus dem Fußpunkt, Gegenmuster gleich)
  };
  mat.customProgramCacheKey = () => (schluessel ? schluessel.call(mat) : '') + (gegen ? '|z3dBlendeGegen' : '|z3dBlende') + (immer ? '|z3dImmer' : '');
  mat.needsUpdate = true; return mat;
}
// 0.76.2 Nah am Busch sieht man hindurch: unter NAH_BIS m vor der Kamera fallen einzelne Blätter ganz weg (nach ihrer Zufallszahl aBlatt), die übrigen werden
// halb durchsichtig (Rasterblende wie blendeAn: kein Sortieren). Ganz nah bleibt etwa ein Viertel der Blätter, halb so dicht.
export const NAH_AB = 0.6, NAH_BIS = 4;   // 0.83.0 weiter (vorher 1,8 m): wer hinter dem Busch liegt, sieht hindurch
function nahDurchsicht(mat) {
  if (mat.userData.z3dNah) return;
  mat.userData.z3dNah = true; const vorher = mat.onBeforeCompile, schluessel = mat.customProgramCacheKey;
  mat.onBeforeCompile = (sh, r) => {
    vorher?.call(mat, sh, r);
    sh.vertexShader = 'attribute float aBlatt;\nvarying float vBlatt;\nvarying float vNahD;\n' + sh.vertexShader.replace('#include <fog_vertex>', '#include <fog_vertex>\n  vBlatt = aBlatt; vNahD = -mvPosition.z;');
    sh.fragmentShader = 'varying float vBlatt;\nvarying float vNahD;\n' + sh.fragmentShader.replace('#include <clipping_planes_fragment>', `#include <clipping_planes_fragment>
  { float nah = 1.0 - smoothstep(${NAH_AB.toFixed(2)}, ${NAH_BIS.toFixed(2)}, vNahD);
    if (nah > 0.0) { if (vBlatt < nah * 0.75) discard; float zr = fract(52.9829189 * fract(dot(floor(gl_FragCoord.xy), vec2(0.06711056, 0.00583715)))); if (zr < nah * 0.5) discard; } }`);
  };
  mat.customProgramCacheKey = () => (schluessel ? schluessel.call(mat) : '') + '|z3dNah';
  mat.needsUpdate = true;
}
// 0.64.0 Wind: Pflanzen und nahe Bäume wiegen sich. Je Ecke ein Gewicht `aWind` (0 am Boden … 1 in der Spitze), verschoben wird erst nach der Instanzmatrix in Metern.
function windAn(mat, wind, weg) {
  if (mat.userData.z3dWind) return;
  mat.userData.z3dWind = true; const vorher = mat.onBeforeCompile, schluessel = mat.customProgramCacheKey;
  mat.onBeforeCompile = (sh, r) => {
    vorher?.call(mat, sh, r);
    sh.uniforms.uWind = wind; sh.uniforms.uWeg = { value: weg };
    sh.vertexShader = 'attribute float aWind;\nuniform vec2 uWind;\nuniform float uWeg;\n' + sh.vertexShader.replace('#include <project_vertex>', `#include <project_vertex>
  { float ph = aFuss.x * 0.31 + aFuss.y * 0.23, boe = 0.65 + 0.35 * sin(uWind.x * 0.43 + ph * 0.35);
    vec3 wv = vec3(sin(uWind.x * 1.7 + ph) + 0.3 * sin(uWind.x * 4.1 + ph * 2.0), 0.0, 0.7 * sin(uWind.x * 1.3 + ph * 1.6)) * boe * aWind * uWeg * uWind.y;
    mvPosition.xyz += (viewMatrix * vec4(wv, 0.0)).xyz; gl_Position = projectionMatrix * mvPosition; }`);
  };
  mat.customProgramCacheKey = () => (schluessel ? schluessel.call(mat) : '') + '|z3dWind';
  mat.needsUpdate = true;
}
// 13.12. Gregor: Laubbäume nicht alle gleich – je Baum (fest aus dem Fußpunkt aFuss) heller oder dunkler, manche bräunlich oder gelblich, und vereinzelt gelbe
// oder braune Blätter. Nur eine Farbmultiplikation im Shader, keine Textur, kein Zeichenaufruf mehr. Fernbild (impostor) bekommt denselben Baumton (gleiche
// Rechnung, gleicher Fußpunkt), damit am Übergang nichts umspringt; die Einzelblätter nur nah (fern unsichtbar klein). Im Fernbild nur Arten < LAUB_ARTEN und Hasel (Stadtbäume, gleiches Laub).
const LAUB_ARTEN = 5;   // CommonTree_1..5 (gemeinsam/baeume.mjs BAUM_ARTEN), Kiefern bleiben
const LAUB_TON = `
  { float th1 = fract(sin(dot(vTonFuss, vec2(12.9898, 78.233))) * 43758.5453), th2 = fract(sin(dot(vTonFuss, vec2(39.3468, 11.1351))) * 24634.6345);
    vec3 ton = vec3(0.7 + 0.55 * th1);                                         // heller / dunkler
    ton *= mix(vec3(1.0), vec3(1.3, 0.92, 0.5), 0.75 * smoothstep(0.62, 0.9, th2)); // jeder vierte bis fünfte bräunlich
    ton *= mix(vec3(0.95, 1.0, 1.06), vec3(1.1, 1.03, 0.82), th2 * 0.8);        // von bläulich- bis gelblichgrün
    if (vTonArt < ${LAUB_ARTEN}.0 - 0.5 || abs(vTonArt - ${HASEL_ART}.0) < 0.5) { diffuseColor.rgb *= ton; ${WINTER_BLATT} }   // 20.12. Dezember: das Restlaub ist braun
    BLATT
  }`;
function laubTonAn(mat, fern = false) {
  if (mat.userData.z3dTon) return;
  mat.userData.z3dTon = true; const vorher = mat.onBeforeCompile, schluessel = mat.customProgramCacheKey;
  mat.onBeforeCompile = (sh, r) => {
    vorher?.call(mat, sh, r);
    sh.vertexShader = 'varying vec2 vTonFuss;\nvarying float vTonArt;\nvarying vec3 vTonWelt;\n' + sh.vertexShader.replace('#include <fog_vertex>', `#include <fog_vertex>
  vTonFuss = aFuss; vTonArt = ${fern ? 'aArt' : '0.0'}; vTonWelt = vec3(0.0);
  #ifdef USE_INSTANCING
  ${fern ? '' : 'vTonWelt = (modelMatrix * instanceMatrix * vec4(transformed, 1.0)).xyz;'}
  #endif`);
    const blatt = fern ? '' : `
    #ifdef USE_MAP
    { vec2 zb = floor(vMapUv * 10.0) + floor(vTonWelt.xz * 0.8) * 7.0 + floor(vTonWelt.y * 0.8) * 3.0;
      float zh = fract(sin(dot(zb, vec2(27.619, 57.583))) * 43758.5453), hl = dot(diffuseColor.rgb, vec3(0.3, 0.6, 0.1));
      if (zh < 0.025) diffuseColor.rgb = vec3(0.62, 0.47, 0.07) * clamp(hl * 6.0, 0.5, 1.3);        // gelbes Blatt
      else if (zh < 0.04) diffuseColor.rgb = vec3(0.3, 0.17, 0.06) * clamp(hl * 6.0, 0.5, 1.3); } // braunes Blatt
    #endif`;
    sh.fragmentShader = 'varying vec2 vTonFuss;\nvarying float vTonArt;\nvarying vec3 vTonWelt;\n' + sh.fragmentShader.replace('#include <color_fragment>', '#include <color_fragment>' + LAUB_TON.replace('BLATT', blatt));
  };
  mat.customProgramCacheKey = () => (schluessel ? schluessel.call(mat) : '') + (fern ? '|z3dTonFern' : '|z3dTon');
  mat.needsUpdate = true;
}
// 19.12. Gregor: „Bäume sollen nach mehrfachem Beschuss oder Granaten entlaubt sein, vor allem die liegenden sollen nur noch wenig Laub haben“.
// Je Instanz aLaub (Anteil des Laubs, der bleibt): der Shader wirft ganze Blattkarten weg (nah, aKarte) bzw. ~6 Bildpunkten
// des Fernbilds (nur grüne Bildpunkte, der Stamm bleibt) weg. Stufen vom Server (server/zerstoerung.mjs laubVerlieren), liegend höchstens LAUB_LIEGEND.
export { LAUB_STUFE, LAUB_LIEGEND, laubAnteil };   // gemeinsam/kriegsbaum.mjs
// Laub der Jahreszeit (wl) und Kriegsschaden: im Frühling kommt beides zusammen (Kertsch), im Winter zählt das Kleinere
const laubRest = (b, liegt) => { const l = laubAnteil(b.laubStufe ?? 0, liegt), wl = b.wl ?? 1; return FRUEHLING ? l ** 1.7 * wl : Math.min(l, wl); };
// je Blattkarte (zusammenhängende Dreiecke) ein fester Wert aKarte: entlaubt fällt immer eine ganze Karte weg, nie ein eckiges Stück daraus.
// 20.12. Gregor („schwebende Blätter und Äste“): vorher Zufall – im Winter (8–30 % Laub) blieben einzelne Büschel ohne sichtbaren Ast mitten in der Luft stehen.
// Jetzt Rang mit Vorrang nach außen: Zufall mit Gewicht auf Abstand zur Stammachse und Höhe – die äußersten Spitzen (dort fehlen die Äste) fallen zuerst, innen bleibt Laub an den Ästen.
const KV = new THREE.Vector3();
function kartenZufall(geo, m = null) {
  if (geo.attributes.aKarte) return; const p = geo.attributes.position, n = p.count, idx = geo.index?.array, eltern = new Int32Array(n).map((_, i) => i);
  const wurzel = i => { while (eltern[i] !== i) i = eltern[i] = eltern[eltern[i]]; return i; };
  if (idx) for (let t = 0; t < idx.length; t += 3) { const a = wurzel(idx[t]); eltern[wurzel(idx[t + 1])] = a; eltern[wurzel(idx[t + 2])] = a; }
  else for (let t = 0; t < n; t += 3) { eltern[t + 1] = t; eltern[t + 2] = t; }
  const karten = new Map();   // Wurzel → [Σx, Σy, Σz, Zahl]
  for (let i = 0; i < n; i++) { const w = wurzel(i); KV.fromBufferAttribute(p, i); if (m) KV.applyMatrix4(m); let k = karten.get(w); if (!k) karten.set(w, k = [0, 0, 0, 0]); k[0] += KV.x; k[1] += KV.y; k[2] += KV.z; k[3]++; }
  let ax = 0, az = 0, y0 = Infinity, y1 = -Infinity; for (const k of karten.values()) { k[0] /= k[3]; k[1] /= k[3]; k[2] /= k[3]; ax += k[0]; az += k[2]; y0 = Math.min(y0, k[1]); y1 = Math.max(y1, k[1]); }
  ax /= karten.size; az /= karten.size; let rmax = 1e-6; for (const k of karten.values()) rmax = Math.max(rmax, Math.hypot(k[0] - ax, k[2] - az));
  const liste = [...karten].map(([w, k]) => [w, 0.3 * Math.hypot(k[0] - ax, k[2] - az) / rmax + 0.15 * (k[1] - y0) / Math.max(1e-6, y1 - y0) + 0.55 * (Math.abs(Math.sin(w * 12.9898 + 78.233) * 43758.5453) % 1)]);
  liste.sort((a, b) => a[1] - b[1]); const rang = new Map(); liste.forEach(([w], r) => rang.set(w, (r + 0.5) / liste.length));
  const z = new Float32Array(n); for (let i = 0; i < n; i++) z[i] = rang.get(wurzel(i));
  geo.setAttribute('aKarte', new THREE.BufferAttribute(z, 1));
  // 26.12. Dreiecke nach Rang ordnen: Tragen alle nahen Bäume einer Art höchstens 45 % Laub, werden die übrigen Karten gar nicht erst gezeichnet (laubGrenze), statt im Shader wegzufallen
  if (geo.groups.length) return; const dr = (idx ? idx.length : n) / 3 | 0, folge = Array.from({ length: dr }, (_, t) => t), ecke = i => idx ? idx[i] : i; folge.sort((a, b) => z[ecke(a * 3)] - z[ecke(b * 3)]);
  const neu = n > 65535 ? new Uint32Array(dr * 3) : new Uint16Array(dr * 3); folge.forEach((t, k) => { for (let j = 0; j < 3; j++) neu[k * 3 + j] = ecke(t * 3 + j); }); geo.setIndex(new THREE.BufferAttribute(neu, 1));
  geo.userData.kartenRang = Float32Array.from(folge, t => z[ecke(t * 3)]);
}
// so viele Dreiecke braucht der größte Laubanteil (0…1; verkohlt: −1)
export function laubDreiecke(rang, anteil) { if (anteil >= 0.999) return rang.length; let a = 0, b = rang.length; while (a < b) { const m = (a + b) >> 1; if (rang[m] <= anteil + 1e-4) a = m + 1; else b = m; } return a; }
function laubRestAn(mat, fern = false) {
  if (mat.userData.z3dLaubRest) return;
  mat.userData.z3dLaubRest = true; const vorher = mat.onBeforeCompile, schluessel = mat.customProgramCacheKey;
  mat.onBeforeCompile = (sh, r) => {
    vorher?.call(mat, sh, r);
    sh.vertexShader = 'attribute float aLaub;\n' + (fern ? '' : 'attribute float aKarte;\n') + 'varying float vLaub;\nvarying float vWelk;\nvarying vec3 vLaubOrt;\n' + sh.vertexShader.replace('#include <fog_vertex>', '#include <fog_vertex>\n  vLaub = aLaub > 1.5 ? -1.0 : abs(aLaub); vWelk = aLaub < 0.0 ? 1.0 : 0.0; vLaubOrt = vec3(' + (fern ? '0.0' : 'aKarte') + ');');
    // Fernbild: Laub fällt büschelweise weg (weiches Rauschen statt Einzelzellen – kein Karomuster)
    const wurf = 'fract(sin(dot(ZELLE, vec3(12.9898, 78.233, 37.719))) * 43758.5453) > vLaub';
    sh.fragmentShader = 'varying float vLaub;\nvarying float vWelk;\nvarying vec3 vLaubOrt;\n' + (fern ? 'float z3dLH(vec2 p) { return fract(sin(dot(p, vec2(12.9898, 78.233))) * 43758.5453); }\nfloat z3dLW(vec2 p) { vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f); return mix(mix(z3dLH(i), z3dLH(i + vec2(1, 0)), f.x), mix(z3dLH(i + vec2(0, 1)), z3dLH(i + vec2(1, 1)), f.x), f.y); }\n' : '') + (fern
      ? sh.fragmentShader.replace('< 0.42) discard;', `< 0.42) discard;
  if (vLaub < 0.999 && bild.g > bild.r * 1.05 && smoothstep(0.22, 0.78, z3dLW(bUv * 26.0) * 0.7 + z3dLW(bUv * 70.0) * 0.3) > vLaub) discard;
  if (vLaub < -0.5) diffuseColor.rgb *= 0.07;`)   // 20.12. verkohlt (vLaub −1): Stamm und Äste im Fernbild fast schwarz
      : sh.fragmentShader.replace('#include <clipping_planes_fragment>', `#include <clipping_planes_fragment>
  if (vLaub < 0.999 && vLaubOrt.x > vLaub) discard;   // 19.12. entlaubt: ganze Blattkarten`));
    sh.fragmentShader = sh.fragmentShader.replace('#include <alphamap_fragment>', `${fern ? 'bool grb = bild.g > bild.r * 1.05;' : 'const bool grb = true;'}
  if (vWelk > 0.5 && grb) diffuseColor.rgb = dot(diffuseColor.rgb, vec3(0.3, 0.6, 0.1)) * mix(vec3(1.08, 0.86, 0.56), vec3(0.94, 0.84, 0.66), fract(vLaubOrt.x * 17.0));   // 26.12. welk: braun und staubig
#include <alphamap_fragment>`);
  };
  mat.customProgramCacheKey = () => (schluessel ? schluessel.call(mat) : '') + '|z3dLaubRest';
  mat.needsUpdate = true;
}
// 26.12. Schatten: dieselben Blattkarten fallen weg wie im Bild (vorher warf ein kahler Baum den Schatten einer vollen Krone)
function laubSchatten(mat) {
  const m = new THREE.MeshDepthMaterial({ depthPacking: THREE.RGBADepthPacking, map: mat.map, alphaTest: mat.alphaTest });
  m.onBeforeCompile = sh => {
    sh.vertexShader = 'attribute float aLaub;\nattribute float aKarte;\nvarying vec2 vLaubS;\n' + sh.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\n  vLaubS = vec2(aLaub > 1.5 ? -1.0 : abs(aLaub), aKarte);');
    sh.fragmentShader = 'varying vec2 vLaubS;\n' + sh.fragmentShader.replace('#include <clipping_planes_fragment>', '#include <clipping_planes_fragment>\n  if (vLaubS.x < 0.999 && vLaubS.y > vLaubS.x) discard;');
  };
  m.customProgramCacheKey = () => 'z3dLaubSchatten'; return m;
}
// 20.12. Gregor (Geretsried wie Königsdorf): verkohlte Bäume – aLaub > 1,5 heißt verkohlt (client/kriegsschaden.mjs, verkohlen): Rinde fast schwarz mit
// grauem Aschehauch, das Laub fällt ganz weg (laubRestAn: vLaub = −1). Für die Materialien ohne Laub (Stamm, Äste).
// 25.12. LVL3 Kertsch (Gregors Fotos): Stämme sind bis Hüfthöhe gekalkt, gruppenweise (je 34-m-Feld alle oder keiner)
function kohleAn(mat, hasel = false) {   // hasel: Ruten des Haselstrauchs – kein Kalkanstrich (kahle Sträucher waren weiß), ohne Laub graubraun
  if (mat.userData.z3dKohle) return; const KALK = weltSprache() === 'ru' && !hasel;
  mat.userData.z3dKohle = true; const vorher = mat.onBeforeCompile, schluessel = mat.customProgramCacheKey;
  mat.onBeforeCompile = (sh, r) => {
    vorher?.call(mat, sh, r);
    sh.uniforms.tKohle = { value: kohleTextur() };
    sh.vertexShader = (KALK ? 'varying float vKalk;\nvarying float vKoH;\n' : '') + 'attribute float aLaub;\nvarying float vKahl;\nvarying float vKohle;\nvarying vec3 vKoP;\nvarying vec3 vKoN;\n' + sh.vertexShader.replace('#include <fog_vertex>', `#include <fog_vertex>
  vKohle = step(1.5, aLaub); vKahl = step(abs(aLaub), 0.001);
  { mat4 km = modelMatrix;
#ifdef USE_INSTANCING
    km = modelMatrix * instanceMatrix;
#endif
    vKoP = (km * vec4(transformed, 1.0)).xyz; vKoN = normalize(mat3(km) * objectNormal);${KALK ? ' vKoH = vKoP.y - km[3].y; vKalk = step(fract(sin(dot(floor(km[3].xz / 34.0), vec2(12.9898, 78.233))) * 43758.5453), 0.62);' : ''} }`);
    // 20.12. Gregor: „nimm schwarzen Schiefer für Kohle“ – Struktur von Rock031 (client/kohle.mjs), Stamm entlang gestreckt
    sh.fragmentShader = (KALK ? 'varying float vKalk;\nvarying float vKoH;\n' : '') + 'uniform sampler2D tKohle;\nvarying float vKahl;\nvarying float vKohle;\nvarying vec3 vKoP;\nvarying vec3 vKoN;\n' + KOHLE_GLSL + '\n' + sh.fragmentShader.replace('#include <map_fragment>', `#include <map_fragment>
  float koG = kohleTri(tKohle, vKoP * vec3(1.0, 0.45, 1.0), vKoN, 1.6);${KALK ? '\n  if (vKalk > 0.01) diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.74, 0.74, 0.7) * (0.8 + 0.3 * koG), vKalk * (1.0 - smoothstep(1.12, 1.2, vKoH + koG * 0.12)) * 0.92);' : ''}
  ${hasel ? 'diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.2, 0.165, 0.125), 0.6);' : ''}
  if (vKahl > 0.5) diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.4, 0.385, 0.36) * (0.45 + 0.75 * koG), 0.7);   // 26.12. kahl und grau: die Rinde platzt ab
  if (vKohle > 0.5) { float a = dot(diffuseColor.rgb, vec3(0.33)); diffuseColor.rgb = kohleTon(koG) * (0.8 + 0.4 * smoothstep(0.2, 0.7, a)); }`)
      .replace('#include <roughnessmap_fragment>', '#include <roughnessmap_fragment>\n  if (vKohle > 0.5) roughnessFactor = kohleRau(koG);');
  };
  mat.customProgramCacheKey = () => (schluessel ? schluessel.call(mat) : '') + '|z3dKohle' + (hasel ? 'H' : '');
  mat.needsUpdate = true;
}
// 20.12. Gregor (Farben prüfen): im Dezember tragen Laubbäume kaum noch Laub – je Baum fest gestreut (WINTER_LAUB), Kiefern bleiben grün
const winterLaub = (art, i) => art < LAUB_ARTEN ? WINTER_LAUB.min + (WINTER_LAUB.max - WINTER_LAUB.min) * ((i * 0.6180339887 + 0.37) % 1) ** 2 : istHaselArt(art) ? WINTER_LAUB.hasel : 1;
// aLaub je Baum: 0…1 Laubanteil, negativ = Restlaub ist welk (beschädigt oder umgestürzt), 2 = verkohlt
const laubWert = b => (b.laubStufe >= STUFE.KOHLE ? 2 : (b.laubA ?? 1) * (b.laubStufe > 0 || b.gefallen ? -1 : 1));
// Gewicht je Ecke aus der Höhe im ganzen Modell (tl: Teile mit eigener Matrix)
function windGewicht(tl) {
  const v = new THREE.Vector3(), hoehen = tl.map(t => { const p = t.geo.attributes.position, h = new Float32Array(p.count); for (let i = 0; i < p.count; i++) h[i] = v.fromBufferAttribute(p, i).applyMatrix4(t.m).y; return h; });
  let u = Infinity, o = -Infinity; for (const h of hoehen) for (const y of h) { u = Math.min(u, y); o = Math.max(o, y); }
  const spanne = o - u || 1;
  tl.forEach((t, k) => { if (!t.geo.attributes.aWind) t.geo.setAttribute('aWind', new THREE.BufferAttribute(hoehen[k].map(y => Math.max(0, (y - u) / spanne) ** 2), 1)); });
}
// Fußpunkt-Attribut an der Geometrie eines InstancedMesh, Materialien erweitern
function fussAttribut(im, uniforms, gegen, immer = false) {
  const a = new THREE.InstancedBufferAttribute(new Float32Array(im.instanceMatrix.count * 2), 2); a.setUsage(THREE.DynamicDrawUsage); im.geometry.setAttribute('aFuss', a);
  for (const m of [].concat(im.material)) blendeAn(m, uniforms, gegen, immer);
  return a;
}

// Ein Satz InstancedMesh je Modellteil mit fester Kapazität; setze() schreibt die aktuelle Nahliste
class Pool {
  constructor(scene, tl, kap, schatten, uniforms, farbe = null, immer = false) {
    this.farbe = farbe; this.tl = tl; this.ims = tl.map(t => { const im = new THREE.InstancedMesh(t.geo, verschneit(t.mat, { menge: 0.9, seite: 0.55 }), Math.max(1, kap)); im.count = 0; im.castShadow = schatten; im.receiveShadow = true; im.frustumCulled = false; scene.add(im); return im; });
    this.fuss = this.ims.map(im => fussAttribut(im, uniforms, false, immer));
    // 19.12. aImmer = 1: liegender Baum, auch jenseits des Nahbereichs als Modell (sein Fernbild stellte sich auf, Gregor: „schemenhaft wieder zu sehen“)
    this.immer = immer ? this.ims.map(im => { const a = new THREE.InstancedBufferAttribute(new Float32Array(im.instanceMatrix.count), 1); a.setUsage(THREE.DynamicDrawUsage); im.geometry.setAttribute('aImmer', a); return a; }) : null;
    this.laub = this.ims.map(im => { const a = new THREE.InstancedBufferAttribute(new Float32Array(im.instanceMatrix.count).fill(1), 1); a.setUsage(THREE.DynamicDrawUsage); im.geometry.setAttribute('aLaub', a); return a; });   // 19.12. Laubanteil je Instanz
    if (farbe) for (const im of this.ims) im.setColorAt(0, new THREE.Color(1, 1, 1));   // Farbattribut gleich anlegen: das Material wird mit Instanzfarben gebaut
  }
  // fuesse: Fußpunkt je Instanz ({ x, z })
  setze(matrizen, fuesse) {
    const M = new THREE.Matrix4();
    const C = new THREE.Color();
    this.tl.forEach((t, k) => { const im = this.ims[k], n = Math.min(matrizen.length, im.instanceMatrix.count), f = this.fuss[k]; for (let i = 0; i < n; i++) { im.setMatrixAt(i, M.multiplyMatrices(matrizen[i], t.m)); f.setXY(i, fuesse[i].x, fuesse[i].z); this.laub[k].setX(i, laubWert(fuesse[i])); this.immer?.[k].setX(i, fuesse[i].liegt ? 1 : 0); if (this.farbe) im.setColorAt(i, this.farbe(fuesse[i], C)); } if (this.farbe && im.instanceColor) im.instanceColor.needsUpdate = true; im.count = n; im.instanceMatrix.needsUpdate = true; f.needsUpdate = true; this.laub[k].needsUpdate = true; if (this.immer) this.immer[k].needsUpdate = true;
      const rang = im.geometry.userData.kartenRang; if (rang) { let voll = -1; for (let i = 0; i < n; i++) { const w = laubWert(fuesse[i]); voll = Math.max(voll, w > 1.5 ? -1 : Math.abs(w)); } const d = laubDreiecke(rang, voll); im.geometry.setDrawRange(0, d < rang.length ? d * 3 : Infinity); }
      if (im.castShadow && feldAn()) { const zahlen = [0, 0, 0, 0]; for (let i = 0; i < n; i++) { const p = fuesse[i], q = Math.min(3, feldStufe(feldOrt(p, this.mass), POOL_LUFT)); for (let j = q; j < 4; j++) zahlen[j] = i + 1; } feldMerken(im, zahlen, POOL_LUFT); }   // zahlen[j]: letztes Stück, das in Karte j reicht
    });
  }
  // eine Instanz neu schreiben (fallender Baum)
  eine(i, matrix) {
    const M = new THREE.Matrix4();
    this.tl.forEach((t, k) => { const im = this.ims[k]; if (i >= im.count) return; im.setMatrixAt(i, M.multiplyMatrices(matrix, t.m)); im.instanceMatrix.needsUpdate = true; });
  }
}
// 26.12. Abstand eines Baums oder einer Pflanze im Feld der Schattenkarten (client/schattenfeld.mjs); m: Maß der Pflanzenart bei Größe 1 ({ r, h }), Bäume tragen ihre Höhe selbst
const feldOrt = (p, m) => p.h ? (p.gefallen || p.liegt ? feldAbstand(p.x, p.y, p.z, p.h * 1.15) : feldAbstand(p.x, p.y + p.h / 2, p.z, p.h * 0.75)) : feldAbstand(p.x, p.y, p.z, (p.s ?? 1) * 1.3 * Math.hypot((m?.r ?? 1) * 1.25, m?.h ?? 1));
const nachFeld = (liste, m) => { if (!feldAn() || liste.length < 2) return liste; const w = new Map(liste.map(p => [p, feldOrt(p, m)])); return liste.sort((a, b) => w.get(a) - w.get(b)); };   // die in der feinsten Karte vorn
const POOL_LUFT = 5;   // m: neu gesetzt wird nach 1,2 m Weg (Fahrzeug: alle 0,15 s)
export const BAUM_PLAETZE = 700;
export const LIEGEND_WEIT = 250;   // 19.12. m: liegende Bäume bis hierhin als Modell (ihr Fernbild ist ausgeblendet, baumimpostor.mjs)   // so viele nahe Bäume je Art höchstens als Modell (im 64-m-Umkreis stehen weit weniger)
// stand: Inhalt von pflanzen.json (null: ohne Pflanzen)
export async function pflanzenBauen(scene, gelaende, baeume, renderer, meta, stand = null, kollision = null) {
  const daten = stand ?? { arten: [], p: [] };
  const [baumMod, artMod] = await Promise.all([Promise.all(BAUM_ARTEN.map(laden)), Promise.all(daten.arten.map(laden))]);
  let haselUltra = null, buschUltra = null;
  if (ULTRA) { const [b, h, k, bu] = await Promise.all([Promise.all(BAUM_ARTEN.map((_, i) => ladenUltra('baum_' + i))), ladenUltra('hasel'), ladenUltra('hasel_kahl'), ladenUltra('busch_0')]); b.forEach((m, i) => { if (m) baumMod[i] = m; }); if (h && k) haselUltra = [h, k]; buschUltra = bu; }
  baumMod.push(...(haselUltra ?? haselModelle(baumMod[0], artMod[daten.arten.indexOf('Bush_Common')])));   // 12.12. Arten HASEL_ART (8) und HASEL_KAHL (9), im Code gebaut (client/hasel.mjs)
  // Bäume: Art und Drehung je Platz fest (gemeinsam/baeume.mjs), Höhe aus den Daten; mx/mz rückt den Stamm auf Körperhöhe über den Platz (= Kollision)
  const fussHoeheAn = (x, z, r, tiefer) => fussHoehe((a, b) => gelaende.hoeheAn(a, b), x, z, r, tiefer);
  await luft(); const sm = gelaende.schlammKarte?.felder ? null : gelaende.schlammKarte, schlammStufe = (x, z) => { if (!sm) return 0; const m = sm.an(x, z)[0]; return m > 0.62 ? 3 : m > 0.45 ? 2 : m > 0.3 ? 1 : 0; };   // 19.12. LVL2: im aufgerissenen Boden zerschossen (gemeinsam/schlamm.mjs)
  const baumListe = baeume.map(([x, z, h], i) => { const art = baumArt(x, z), { mx, mz, r } = stammMasse(art, h), st = schlammStufe(x, z); return { i, x, z, h, art, mx, mz, y: fussHoeheAn(x, z, Math.max(0.2, r), 0.03), dreh: baumDreh(x, z), wl: winterLaub(art, i), ...(st ? { laubStufe: st } : {}) }; });
  for (const b of baumListe) { const a = laubRest(b, false); if (a < 1) b.laubA = a; }   // 20.12. Dezember: Laubbäume fast kahl
  const baumTeile = []; for (let a = 0; a < baumMod.length; a++) { const m = baumMod[a]; await luft(); baumTeile.push(m ? teile(m, true, !istHaselArt(a) && !m.userData.ultra, !istHaselArt(a) && !!m.userData.ultra) : null); }
  await luft(); const atlas = atlasBacken(renderer, baumTeile, BAUM_QUER); await luft();   // vor dem Erweitern der Materialien
  baumTeile.forEach((t, a) => { const br = t && !istHaselArt(a) && bruchTeil(t, a + 1); if (br) t.push(br); });   // 0.96.0 Bruchfläche mit Spreißeln am Stammfuß (client/baumbruch.mjs); nach dem Atlas: das Fernbild braucht sie nicht
  // 0.99.152 Gregor 11.12. (Paket L4): Kronenränder weich statt Pixel-/Dither-Kante: Alpha-to-Coverage (Deckung aus dem Blattbild über die MSAA-Proben) – nur wo das
  // Bild Mehrfachproben hat (Desktop); ohne bleibt die Alpha-Schwelle des Modells. Kostet keine zusätzliche Pixelarbeit, die Dreiecke bleiben gleich.
  { const msaa = !!renderer?.getContext?.()?.getContextAttributes?.()?.antialias; if (msaa) for (const t of baumTeile) for (const tt of t ?? []) for (const mt of [].concat(tt.mat)) if (mt.alphaTest > 0) mt.alphaToCoverage = true; }
  const mitte = new THREE.Vector2(), baumU = { uMitte: { value: mitte }, uRand: { value: new THREE.Vector2(NAH_BAUM, blendBand(NAH_BAUM)) } };
  const baumPools = baumTeile.map((t, a) => t ? new Pool(scene, t, Math.min(BAUM_PLAETZE, baumListe.filter(b => b.art === (a === HASEL_KAHL ? HASEL_ART : a)).length), true, baumU, null, true) : null);   // kahl: so viele Plätze wie Sträucher
  // Fußhöhe der Pflanzen: tiefster Punkt unter dem Laubrand (80 % der halben Breite) und etwas Einsenken. Die großen Büsche sind oben dichte Kuppeln, unten hängen nur einzelne
  // Blätter: Auf der Geländehöhe wirkten sie, als schwebten sie. Sie stehen deshalb 13 % ihrer Höhe im Boden (dort stecken nur die losen Blätter), kleine Pflanzen 4 cm.
  await luft(); const artMass = artMod.map(m => { if (!m) return { r: 0, h: 0 }; const b = new THREE.Box3().setFromObject(m, true); return { r: Math.max(b.max.x - b.min.x, b.max.z - b.min.z) * 0.4, h: b.max.y - b.min.y }; });
  const pflanzen = daten.p.map(([x, z, art, s, dreh]) => { const m = artMass[art], name = daten.arten[art], busch = BUSCH_NAMEN.includes(name); return { x, z, art, s, dreh: dreh * Math.PI / 180, y: name.startsWith('Grass') ? gelaende.hoeheAn(x, z) : fussHoeheAn(x, z, m.r * s, busch ? BUSCH_EINSENKEN * m.h * s : 0.04 * s) }; });
  const artU = daten.arten.map(n => { const r = NAH[n] ?? NAH_STANDARD; return { uMitte: { value: mitte }, uRand: { value: new THREE.Vector2(r, blendBand(r)) } }; });
  const zahlen = daten.arten.map(() => 0); for (const p of pflanzen) zahlen[p.art]++;
  await luft(); const artPools = artMod.map((m, a) => { if (!m) return null; const name = daten.arten[a], gras = name.startsWith('Grass'); const busch = BUSCH_NAMEN.includes(name); const nahArt = busch || NAH_DURCH_ARTEN.includes(name); const pool = new Pool(scene, busch ? (buschUltra ? blattZufall(buschTeile(buschUltra, m)) : buschRunden(teile(m, false))) : nahArt ? blattZufall(teile(m, false)) : teile(m, false), Math.min(zahlen[a], gras ? 3500 : 900), !gras, artU[a], busch ? buschFarbe : null); if (nahArt) for (const im of pool.ims) for (const mt of [].concat(im.material)) nahDurchsicht(mt); if (gras) for (const im of pool.ims) for (const mt of [].concat(im.material)) winterGrasAn(mt); return pool; });
  baumPools.forEach((p, a) => { if (p && (a < LAUB_ARTEN || a === HASEL_ART)) for (const im of p.ims) for (const mt of [].concat(im.material)) if (/leaves/i.test(mt.name ?? '')) laubTonAn(mt); });   // 13.12. Baumton
  baumPools.forEach((p, art) => { if (p) p.ims.forEach((im, k) => { for (const mt of [].concat(im.material)) if (!/bark|rinde|stamm|trunk|wood/i.test(mt.name ?? '') && (/leaves|laub|needle|nadel/i.test(mt.name ?? '') || mt.alphaTest > 0)) { kartenZufall(im.geometry, p.tl?.[k]?.m); laubRestAn(mt); im.customDepthMaterial ??= laubSchatten(mt); } else kohleAn(mt, istHaselArt(art)); }); });   // 20.12. Stämme: verkohlt (Rinde nach Namen erkennen – Bark_NormalTree hat auch eine Alpha-Maske und verschwand mit dem Laub)   // 19.12. entlaubte Bäume
  await luft(); const radien = daten.arten.map(n => NAH[n] ?? NAH_STANDARD);
  artPools.forEach((p, a) => { if (p) p.mass = artMass[a]; });
  const wind = { value: new THREE.Vector2(0, 1) };   // Zeit (s), Stärke
  const wiegen = (tl, pool, weg) => { if (!tl || !pool) return; windGewicht(tl); for (const im of pool.ims) for (const m of [].concat(im.material)) windAn(m, wind, weg); };
  artMod.forEach((m, a) => { const p = artPools[a]; if (p && !daten.arten[a].startsWith('Rock')) wiegen(p.tl, p, daten.arten[a].startsWith('Grass') ? 0.07 : 0.045); });   // 20.12. Gregor „einzelne Steine schwingen im Wind“: Felsen (Rock_*) stehen still
  baumTeile.forEach((t, a) => wiegen(t, baumPools[a], 0.16));
  const istGras = daten.arten.map(n => n.startsWith('Grass'));
  pflanzen.forEach((p, i) => { p.i = i; p.wahl = (i * 0.6180339887) % 1; });   // fester Zufallswert je Pflanze: bei Grasdichte g bleiben die mit wahl < g
  const pflanzenRaster = Raster.vonPunkten(pflanzen, p => [p.x, p.z], 16), baumRaster = Raster.vonPunkten(baumListe, b => [b.x, b.z], 16);
  // alle im Umkreis r (Quadrat) in der Reihenfolge der Liste
  const umkreis = (raster, x, z, r) => raster.bereich(x - r, z - r, x + r, z + r).sort((a, b) => a.i - b.i);
  let grasAnteil = 1, radF = 1, neuNoetig = false, weg = null, wegNr = 0;   // E8: von der Grafikstufe gesetzt (detail)
  // steht die Pflanze auf einem gezeichneten Weg? (je Stand von `weg` einmal bestimmt, erst wenn sie in die Nähe kommt)
  const frei = [];   // Kreise [x, z, r] ohne Gras, Blumen, Farne (z. B. Station Erste Hilfe am Schießstand: aussparen)
  const raus = [];   // 12.12. f(x, z, busch) = true → Pflanze entfällt ganz, auch Büsche (Schießstand: Bahn frei, client/spiel.mjs)
  const rausPfl = [];   // 26.12. wie raus, aber nur für die Pflanzen selbst – die Halme (client/wiese.mjs grasGesperrt) prüfen die Trichter schon selbst
  const aufWeg = p => { if (p.wegNr !== wegNr) { p.wegNr = wegNr; p.weg = rausPfl.some(f => f(p.x, p.z, BUSCH_NAMEN.includes(daten.arten[p.art]))) || raus.some(f => f(p.x, p.z, BUSCH_NAMEN.includes(daten.arten[p.art]))) || !BUSCH_NAMEN.includes(daten.arten[p.art]) && ((!!weg && !!weg(p.x, p.z)) || frei.some(([x, z, r]) => (p.x - x) ** 2 + (p.z - z) ** 2 < r * r)); } return p.weg; };
  let sonnenNr = 0, lx = Infinity, lz = Infinity, uhr = 0, nahVorher = new Set(), uebergang = 0;
  const T = new THREE.Matrix4(), R = new THREE.Matrix4(), S = new THREE.Matrix4();
  const matrix = (p, s, quer = 1, hoch = 1) => new THREE.Matrix4().multiplyMatrices(T.makeTranslation(p.x, p.y, p.z), R.makeRotationY(p.dreh)).multiply(S.makeScale(s * quer, s * hoch, s * quer));
  const istBuschArt = daten.arten.map(n => BUSCH_NAMEN.includes(n));
  const pflMatrix = p => istBuschArt[p.art] ? matrix(p, p.s, 0.95 + 0.3 * ((p.i * 0.4142135) % 1), 0.85 + 0.25 * ((p.i * 0.7320508) % 1)) : matrix(p, p.s);   // 0.75.0 Büsche verschieden breit und hoch
  const V = new THREE.Matrix4(), baumMatrix = (b, quer) => matrix(b, b.h, quer).multiply(V.makeTranslation(-b.mx, 0, -b.mz));   // Stamm über den Platz
  // ---- gefällte Bäume: um den Fußpunkt gekippt (M' = T(p) · R · T(−p) · M), erst beschleunigt, am Boden kurz nachfedernd
  const gefallen = new Map(), laufend = new Set(), slots = new Map(), ereignis = { landung: null };   // Baum-Index → { w, t 0..1 }; slots: Baum-Index → Platz im Pool
  const FALL = new THREE.Matrix4(), ACHSE = new THREE.Vector3(), TP = new THREE.Matrix4(), TM = new THREE.Matrix4();
  const fallWinkel = t => FALL_WEIT * (t < FALL_BODEN ? (t / FALL_BODEN) ** 2 : 1 - 0.035 * Math.sin((t - FALL_BODEN) / (1 - FALL_BODEN) * Math.PI));
  // 0.99.44 abgeknickt (g.knick): der Fuß rutscht in den ersten 30° auf den Stumpf (stumpfH, 20.12. je Baum 0,2–2 m), der Baum kippt um so viel weiter, dass die Krone den Boden erreicht
  const kippen = (b, M) => {
    const g = gefallen.get(b.i); if (!g) return M;
    if (raus.length && g.t >= 1) for (let t = 0; t <= b.h; t += 1.5) if (raus.some(f => f(b.x + Math.sin(g.w) * t, b.z + Math.cos(g.w) * t, true))) return M.makeScale(0, 0, 0);   // 12.12. Schießstand: liegender Stamm auf der Bahn – ganz weg (server/schiessstand.mjs stammWeg)
    // 11.12. angelehnt (g.kipp, gemeinsam/baumanlehnen.mjs): der Fuß bleibt am Boden – abgeknickt rutscht er neben den Stumpf, statt auf ihm in der Luft zu hängen (Gregor)
    const lehnt = g.kipp < Math.PI / 2 - 0.01, fw = Math.min(fallWinkel(g.t), lehnt ? g.kipp : Infinity), extra = g.knick && !lehnt ? Math.atan2(stumpfH(b), b.h * 0.6) : 0;
    const hub = g.knick && !lehnt ? stumpfH(b) * Math.min(1, fw / 0.5) : 0, rutsch = g.knick && lehnt ? 0.6 * Math.min(1, fw / 0.4) : 0;
    FALL.makeRotationAxis(ACHSE.set(Math.cos(g.w), 0, -Math.sin(g.w)), fw * (1 + extra / (Math.PI / 2)));
    M.premultiply(TM.makeTranslation(-b.x, -b.y, -b.z)).premultiply(FALL).premultiply(TP.makeTranslation(b.x + Math.sin(g.w) * rutsch, b.y + hub, b.z + Math.cos(g.w) * rutsch));
    if (g.platt > 0) M.premultiply(TM.makeTranslation(0, -b.y, 0)).premultiply(PLATT.makeScale(1, 1 - PLATT_AUF * g.platt, 1)).premultiply(TP.makeTranslation(0, b.y, 0));   // 0.99.44 vom Panzer zusammengedrückt
    return M;
  };
  // 0.99.44 liegender Baum unter einem Panzer: Krone und Äste in 0,5 s auf ein Viertel der Höhe drücken (Nachricht 'wz' p, server/zerstoerung.mjs walzen)
  const PLATT = new THREE.Matrix4(), PLATT_AUF = 0.75, PLATT_DAUER = 0.5, plattLaufend = new Set();
  function plattWalzen(i, sofort = false) {
    const g = gefallen.get(i); if (!g || g.plattZiel) return false;
    g.plattZiel = 1; g.platt = sofort ? 1 : g.platt ?? 0; if (sofort) schreiben(i); else plattLaufend.add(i);
    return true;
  }
  // Stümpfe der abgeknickten Bäume: eine Instanz je Stumpf (Radius aus dem Stammprofil auf 1 m, wie verschlankt)
  // 20.12. Gregor: Rindenmantel mit der Rinde der Baummodelle (wie der liegende Stamm), Bruchkappe wie bisher; Höhe je Baum 0,2–2 m (gemeinsam/baeume.mjs stumpfHoehe),
  // vom Panzer überfahren höchstens 0,5 m (stumpfStauchen, Nachricht 'wz' u). v der Rinde je Instanz in Meter umgerechnet: gleich große Rindenstruktur bei jeder Höhe und Dicke
  const STUMPF_MAX = 400, ST = stumpfTeile(), RINDE_U = 2, stumpfPlatt = new Set();
  const rindeVorlage = baumTeile.flatMap(t => t ?? []).flatMap(tt => [].concat(tt.mat)).find(m => /bark/i.test(m?.name ?? '') && m.map);
  const rindeMat = new THREE.MeshStandardMaterial({ map: rindeVorlage?.map ?? null, color: rindeVorlage?.color?.clone() ?? new THREE.Color(0x5a4232), roughness: 0.95, metalness: 0 });
  rindeMat.onBeforeCompile = sh => { sh.vertexShader = sh.vertexShader.replace('#include <uv_vertex>', `#include <uv_vertex>
#if defined(USE_MAP) && defined(USE_INSTANCING)
 vMapUv = vec2(uv.x * ${RINDE_U.toFixed(1)}, uv.y * length(instanceMatrix[1].xyz) * ${(RINDE_U / (2 * Math.PI)).toFixed(4)} / max(0.02, length(instanceMatrix[0].xyz)));
#endif`); };
  rindeMat.customProgramCacheKey = () => 'stumpfrinde';
  const stumpfNetze = [new THREE.InstancedMesh(ST.rinde, rindeMat, STUMPF_MAX), new THREE.InstancedMesh(ST.kappe, new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.95, metalness: 0, side: THREE.DoubleSide, flatShading: true }), STUMPF_MAX)];
  for (const n of stumpfNetze) { n.name = 'baumstuempfe'; n.count = 0; n.castShadow = n.receiveShadow = true; n.frustumCulled = false; verschneit(n.material); scene.add(n); }
  const stumpfNetz = stumpfNetze[0], SM = new THREE.Matrix4(), SP = new THREE.Vector3(), SQ = new THREE.Quaternion(), SS = new THREE.Vector3(), SY = new THREE.Vector3(0, 1, 0), SF = new THREE.Color();
  function stumpfH(b) { return Math.min(stumpfHoehe(b.i, stumpfPlatt.has(b.i)), b.h * 0.6); }
  const stumpfSetzen = b => {
    if (stumpfNetz.count >= STUMPF_MAX) return;
    const h = stumpfH(b), r = Math.max(0.05, schnittBei(b.art, h / b.h)[2] * b.h * BAUM_QUER), n = stumpfNetz.count;
    SM.compose(SP.set(b.x, b.y, b.z), SQ.setFromAxisAngle(SY, b.dreh), SS.set(r, h, r)); SF.set(b.laubStufe >= STUFE.KOHLE ? 0x2a2520 : 0xffffff);
    for (const m of stumpfNetze) { m.setMatrixAt(n, SM); m.setColorAt(n, SF); m.count = n + 1; m.instanceMatrix.needsUpdate = true; if (m.instanceColor) m.instanceColor.needsUpdate = true; }
  };
  const stuempfeNeu = () => { for (const m of stumpfNetze) m.count = 0; for (const [i, g] of gefallen) if (g.knick) stumpfSetzen(baumListe[i]); for (const m of stumpfNetze) m.instanceMatrix.needsUpdate = true; };
  function stumpfStauchen(i) {   // Panzer drüber: Stumpf auf höchstens 0,5 m, der liegende Stamm sinkt mit
    if (!baumListe[i] || stumpfPlatt.has(i)) return false; stumpfPlatt.add(i);
    if (!gefallen.get(i)?.knick) return false; stuempfeNeu(); schreiben(i); return true;
  }
  // ferne Bäume: je Kachel alle als Bild (ein Zeichenaufruf); im Nahbereich blendet der Shader sie aus
  const bildU = { uNah: { value: NAH_BAUM } }, bildMat = verschneit(impostorMaterial(atlas, bildU), { menge: 0.75, seite: 0.45 });
  const bildJe = jeKachel(baumListe.map(b => kachelNr(meta, b.x, b.z))), bildPlatz = new Map();   // Baum-Index → { netz, n } (nur geladene Kacheln)
  const bildM = b => kippen(b, baumMatrix(b, 1));
  const kachel = {
    bauen: t => {
      const ids = bildJe.get(t.k); if (!ids) return null;
      const geo = impostorGeometrie(), netz = new THREE.InstancedMesh(geo, bildMat, ids.length);
      netz.name = 'baumbilder'; netz.receiveShadow = false;
      geo.setAttribute('aArt', new THREE.InstancedBufferAttribute(Float32Array.from(ids, i => baumListe[i].art), 1));
      const fuss = fussAttribut(netz, baumU, true); laubTonAn(bildMat, true); laubRestAn(bildMat, true);
      const laubA = new THREE.InstancedBufferAttribute(Float32Array.from(ids, i => laubWert(baumListe[i])), 1); laubA.setUsage(THREE.DynamicDrawUsage); geo.setAttribute('aLaub', laubA); const kasten = new THREE.Box3(), v = new THREE.Vector3();   // 19.12. aLaub
      let hoch = 1;
      ids.forEach((i, n) => { const b = baumListe[i]; netz.setMatrixAt(n, bildM(b)); fuss.setXY(n, b.x, b.z); bildPlatz.set(i, { netz, n }); kasten.expandByPoint(v.set(b.x, b.y, b.z)); hoch = Math.max(hoch, b.h); });
      netz.boundingSphere = kasten.getBoundingSphere(new THREE.Sphere()); netz.boundingSphere.radius += hoch * 1.5;   // der Shader stellt die Bilder auf und breitet sie aus
      scene.add(netz); return { netz, ids };
    },
    entladen: e => { if (!e) return; for (const i of e.ids) bildPlatz.delete(i); scene.remove(e.netz); e.netz.dispose(); e.netz.geometry.dispose(); },
  };
  // 22.12. dieselben Fernbilder für die Wälder hinter dem Kartenrand (client/kulisse.mjs; vorher gemalte, knallgrüne Klötze). liste: [{ x, y, z, h, nadel, r1, r2 }], r = Zufall 0..1.
  // Sie haben kein Nahmodell: ihr Fußpunkt fürs Ausblenden liegt weit weg, sie bleiben auch aus der Nähe stehen
  const KULISSE_WEG = 8000;
  function fernNetz(liste) {
    const geo = impostorGeometrie(), netz = new THREE.InstancedMesh(geo, bildMat, liste.length), n = liste.length; netz.name = 'kulissenbaeume'; netz.receiveShadow = false;
    const arten = liste.map(b => b.nadel ? LAUB_ARTEN + Math.min(BAUM_ARTEN.length - LAUB_ARTEN - 1, Math.floor(b.r1 * (BAUM_ARTEN.length - LAUB_ARTEN))) : Math.min(LAUB_ARTEN - 1, Math.floor(b.r1 * LAUB_ARTEN)));
    geo.setAttribute('aArt', new THREE.InstancedBufferAttribute(Float32Array.from(arten), 1)); geo.setAttribute('aLaub', new THREE.InstancedBufferAttribute(Float32Array.from(arten, (a, i) => winterLaub(a, Math.floor(liste[i].r2 * 9973))), 1));
    const fuss = fussAttribut(netz, baumU, true), kasten = new THREE.Box3(), v = new THREE.Vector3(); laubTonAn(bildMat, true); laubRestAn(bildMat, true); let hoch = 1;
    for (let i = 0; i < n; i++) { const b = liste[i]; netz.setMatrixAt(i, new THREE.Matrix4().makeRotationY(b.r2 * 6.283).scale(v.set(b.h, b.h, b.h)).setPosition(b.x, b.y, b.z)); fuss.setXY(i, b.x + KULISSE_WEG, b.z + KULISSE_WEG); kasten.expandByPoint(v.set(b.x, b.y, b.z)); hoch = Math.max(hoch, b.h); }
    netz.boundingSphere = kasten.getBoundingSphere(new THREE.Sphere()); netz.boundingSphere.radius += hoch * 1.5; return netz;
  }
  function schreiben(i) {
    const b = baumListe[i];
    if (slots.has(i)) baumPools[b.art]?.eine(slots.get(i), kippen(b, baumMatrix(b, BAUM_QUER)));
    const p = bildPlatz.get(i); if (p) { p.netz.setMatrixAt(p.n, bildM(b)); p.netz.instanceMatrix.needsUpdate = true; }
  }
  // 13.12. Gregor „Baumstümpfe auf der Schießbahn im Weg“: Stümpfe, deren Fuß f(x, z) trifft, nachträglich weg (der Baum liegt dann ganz am Boden)
  function stuempfeWeg(f) {
    const weg = []; for (const [i, g] of gefallen) if (g.knick && f(baumListe[i].x, baumListe[i].z)) { g.knick = false; weg.push(i); }
    if (!weg.length) return; stuempfeNeu(); for (const i of weg) schreiben(i);
  }
  // 19.12. Laubanteil von Baum i neu bestimmen (Stufe vom Server, liegend wenig Laub) und in Nah- und Fernbild schreiben
  const aeste = new BodenAeste(scene, (x, z) => gelaende.hoeheAn(x, z), (x, z) => !kollision || !(kollision.hausBlock?.(x, z) || kollision.blockiert(x, z, 0.1)));   // 26.12. abgerissene Äste
  function laubNeu(i, vorher = null) {
    const b = baumListe[i]; if (!b) return; vorher ??= laubWert(b); b.laubA = laubRest(b, b.gefallen = gefallen.has(i)); aeste.neu = true; if (laubWert(b) === vorher) return;
    neuNoetig = true;
    const p = bildPlatz.get(i), al = p?.netz.geometry.attributes.aLaub; if (al) { al.setX(p.n, laubWert(b)); al.needsUpdate = true; }
  }
  function laubStufe(i, stufe) { const b = baumListe[i]; if (!b || !(stufe > (b.laubStufe ?? 0))) return false; const vorher = laubWert(b); b.laubStufe = stufe; laubNeu(i, vorher); if (stufe >= STUFE.KOHLE && gefallen.get(i)?.knick) stuempfeNeu(); return true; }
  function faellen(i, w, sofort = false, knick = false, kipp = Math.PI / 2) {
    if (!baumListe[i] || gefallen.has(i)) return false;
    gefallen.set(i, { w, t: sofort ? 1 : 0, knick, kipp: Number.isFinite(kipp) ? kipp : Math.PI / 2 }); if (knick) stumpfSetzen(baumListe[i]);   // kipp: 11.12. liegt auf der Garage / lehnt an der Wand (gemeinsam/baumanlehnen.mjs); 13.12. der Stumpf stand seit 11.12. im Kommentar
    if (sofort) schreiben(i); else laufend.add(i);
    laubNeu(i);   // 19.12. liegend: wenig Laub (fällt beim Umstürzen ab)
    neuNoetig = true;   // 19.12. auch ferne Bäume bekommen gleich ihren Modellplatz (LIEGEND_WEIT)
    return true;
  }
  // 12.12. Haselstrauch i verliert sein Laub (Explosion, server/zerstoerung.mjs haselKahl): Art HASEL_KAHL, nah beim nächsten Bild, fern sofort im Fernbild
  function kahl(i) {
    const b = baumListe[i]; if (!b || b.art !== HASEL_ART || !baumPools[HASEL_KAHL]) return false;
    b.art = HASEL_KAHL; neuNoetig = true;
    const p = bildPlatz.get(i), aArt = p?.netz.geometry.attributes.aArt; if (aArt) { aArt.setX(p.n, HASEL_KAHL); aArt.needsUpdate = true; }
    return true;
  }
  function aktualisieren(x, z, dt = 0, zwingen = false) {
    for (const i of plattLaufend) { const g = gefallen.get(i); if (laufend.has(i)) continue; g.platt = Math.min(1, (g.platt ?? 0) + dt / PLATT_DAUER); schreiben(i); if (g.platt >= 1) plattLaufend.delete(i); }
    for (const i of laufend) { const g = gefallen.get(i), t0 = g.t; g.t = Math.min(1, g.t + dt / FALL_DAUER); schreiben(i); const ta = aufschlagT(g.kipp); if (t0 < ta && g.t >= ta) ereignis.landung?.(baumListe[i], g.w); if (g.t >= 1) laufend.delete(i); }   // 21.12. Aufschlag (Staub, Ton) genau dann, wenn der Stamm im Bild liegt bzw. anlehnt – bis 0.99.362 erst 0,2 s danach
    mitte.set(x, z);   // Blende: jedes Bild
    wind.value.x = (wind.value.x + dt) % 600; aeste.aktualisieren(x, z, dt, () => baumListe);
    uhr += dt; if (sonnenNr !== feldNr()) { sonnenNr = feldNr(); neuNoetig = true; } if (!zwingen && !neuNoetig && (uhr < 0.15 || Math.hypot(x - lx, z - lz) < 1.2)) return;
    uhr = 0; lx = x; lz = z; neuNoetig = false;
    const nahBaum = Math.max(NAH_BAUM_MIN, NAH_BAUM * radF), band = blendBand(nahBaum);
    baumU.uRand.value.set(nahBaum, band); bildU.uNah.value = nahBaum;
    const nah = new Set(), proArt = baumPools.map(() => []), proArtF = baumPools.map(() => []); slots.clear(); uebergang = 0;
    for (const b of nachFeld(umkreis(baumRaster, x, z, nahBaum + MARGE))) { const d2 = (b.x - x) ** 2 + (b.z - z) ** 2; if (d2 < (nahBaum + MARGE) ** 2 && baumPools[b.art]) { if (d2 < nahBaum * nahBaum) { nah.add(b.i); if (d2 > (nahBaum - band) ** 2) uebergang++; } slots.set(b.i, proArt[b.art].length); proArt[b.art].push(kippen(b, baumMatrix(b, BAUM_QUER))); proArtF[b.art].push(b); } }
    const lw = LIEGEND_WEIT * Math.min(1, radF);   // 19.12. liegende Bäume weiter draußen: als Modell, ohne Randblende (aImmer); nah liegende ebenso, damit sie am Rand nicht verschwinden
    for (const b of proArtF.flat()) b.liegt = gefallen.has(b.i);
    for (const [i] of gefallen) { const b = baumListe[i]; if (slots.has(i) || !baumPools[b.art]) continue; const d2 = (b.x - x) ** 2 + (b.z - z) ** 2; if (d2 < lw * lw) { b.liegt = true; slots.set(i, proArt[b.art].length); proArt[b.art].push(kippen(b, baumMatrix(b, BAUM_QUER))); proArtF[b.art].push(b); } }
    baumPools.forEach((p, a) => p?.setze(proArt[a], proArtF[a]));
    nahVorher = nah;
    const proPflF = artPools.map(() => []);
    artU.forEach((u, a) => { const r = radien[a] * radF; u.uRand.value.set(r, blendBand(r)); });
    const weit = Math.max(0, ...radien) * radF + MARGE;
    for (const p of umkreis(pflanzenRaster, x, z, weit)) { if (aufWeg(p) || (istGras[p.art] && p.wahl >= grasAnteil)) continue; const r = radien[p.art] * radF + MARGE, d2 = (p.x - x) ** 2 + (p.z - z) ** 2; if (d2 < r * r) proPflF[p.art].push(p); }
    artPools.forEach((p, a) => { if (!p) return; if (!istGras[a]) nachFeld(proPflF[a], p.mass); p.setze(proPflF[a].map(pflMatrix), proPflF[a]); });
  }
  // E8: Grasdichte (0–1) und Faktor auf den Nahbereich; wirkt beim nächsten Bild (nur Instanzzahlen und Uniforms, keine neuen Materialien)
  const detail = (gras = 1, radius = 1) => { if (gras === grasAnteil && radius === radF) return; grasAnteil = gras; radF = radius; neuNoetig = true; };
  // gezeichneter Boden (client/gezeichnetboden.mjs): f(x, z) = true → Pflanze steht dort auf Straße oder Weg und entfällt; null = alle zeigen
  const neuPruefen = () => { wegNr++; neuNoetig = true; };   // die Wege unter den Pflanzen haben sich geändert (neue Bodenkachel)
  const ausblenden = f => { if (f === weg) return; weg = f; neuPruefen(); };
  const aussparen = (x, z, r) => { frei.push([x, z, r]); neuPruefen(); };
  const entfernen = (f, nurPflanzen = false) => { (nurPflanzen ? rausPfl : raus).push(f); neuPruefen(); };
  let windBasis = 1, windF = 1;   // Basis aus der Grafikstufe (0 = kein Wiegen), Faktor aus dem Wind (12.12.: 0 m/s kaum, 1,5 m/s wie bisher, 3 m/s fast doppelt)
  const windStaerke = f => { windBasis = f; wind.value.y = windBasis * windF; };
  const windTempo = v => { windF = Math.min(2.4, 0.15 + 0.57 * v); wind.value.y = windBasis * windF; };
  const grasGesperrt = (x, z) => raus.some(f => f(x, z, false)) || frei.some(([a, b, r]) => (a - x) ** 2 + (b - z) ** 2 < r * r);   // für client/wiese.mjs
  return { aeste, baumListe, fernNetz, neuPruefen, wind, grasGesperrt, windStaerke, windTempo, aktualisieren, faellen, stuempfeWeg, stumpfStauchen, plattWalzen, kahl, laubStufe, ereignis, gefallen, detail, ausblenden, aussparen, entfernen, neuPruefen, kachel, anzahl: () => ({ baeume: nahVorher.size, uebergang, pflanzen: artPools.reduce((s, p) => s + (p?.ims[0]?.count ?? 0), 0) }) };
}

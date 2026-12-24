// Bundeswehr-Soldaten auf Grafikstufe Ultra (Gregor 18.12.: „Grafik der Soldaten verbessern, an Dreiecken sparen, nur Ultra merklich anspruchsvoller“):
// echte Normal-Maps (Falten, Nähte, Taschen, Helmbezug) und Rauheit aus den Glanz-Maps der Rocketbox-Originale (MIT, tools/soldaten_abnutzung.mjs →
// modelle/figuren/ultra/<textur>_n.webp / _r.webp). Kein Dreieck mehr; die anderen Stufen laden die Dateien nicht. Köpfe bleiben ohne (die Gesichtsvarianten
// teilen die UV, aber nicht die Gesichtszüge).
import * as THREE from 'three';
import { TEIL } from './ultra.mjs';
import { SPAREN } from './sparen.mjs';

// 20.12. Gregor: „Textur für Soldaten, Waffen und Ausrüstung am Körper, die man sieht wie z.B. Helm und Weste“ – feines Gewebe-Relief auf allen Stufen (nicht SPAREN):
// Uniform und Helmbezug Ripstop (feine Leinwandbindung mit Verstärkungsgitter), Weste/Koppel/Taschen Cordura (grobe Panamabindung). Selbst erzeugt
// (zombi3d-quellen/waffen-texturen/werkzeug/gewebe.py → modelle/figuren/gewebe_n.webp, links Ripstop, rechts Cordura). Ohne eigene Normal-Map bekommt das Material
// eine flache 1×1-Karte, damit three.js die Tangentenbasis (aus den UV-Ableitungen) baut; das Gewebe kommt danach obendrauf. Schmutz: client/dreck.mjs.
export const STOFF = Object.freeze({ body: [0, 16, 0.55], helmet: [0, 7, 0.5], equipment: [1, 9, 0.8] });   // [Feld, Wiederholungen je UV, Stärke]
let gewebe = null, flach = null;
function stoffKarten() {   // erst beim Übersetzen des Shaders (braucht das Dokument)
  if (!gewebe && typeof document !== 'undefined') { gewebe = new THREE.TextureLoader().load('modelle/figuren/gewebe_n.webp'); gewebe.colorSpace = THREE.NoColorSpace; gewebe.anisotropy = 4; }
  return gewebe;
}
function flachKarte() { if (!flach) { flach = new THREE.DataTexture(new Uint8Array([128, 128, 255, 255]), 1, 1); flach.needsUpdate = true; } return flach; }
function stoffArt(m) {
  const n = (m.map?.name ?? '') + ' ' + (m.name ?? '');
  if (/head|kopf|eye|auge|knife/i.test(n)) return null;
  return /equipment|koppel|taschen|weste/i.test(n) ? STOFF.equipment : /helm/i.test(n) ? STOFF.helmet : /body/i.test(n) ? STOFF.body : null;
}
// Eigene Materialklasse, damit das Gewebe Klone übersteht (client/dreck.mjs kopiert die Materialien je Figur; clone() behält die Klasse, nicht aber onBeforeCompile)
export class StoffMaterial extends THREE.MeshStandardMaterial {
  onBeforeCompile(sh) {
    const [feld, rep, k] = this.userData.stoffArt;
    sh.uniforms.tStoff = { value: stoffKarten() };
    sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\nuniform sampler2D tStoff;')
      .replace('#include <normal_fragment_maps>', `#include <normal_fragment_maps>
 { vec2 g = vNormalMapUv * ${rep.toFixed(1)}; vec2 q = vec2(${feld ? '0.5' : '0.0'} + 0.002 + fract(g.x) * 0.496, fract(g.y));
   vec3 s = textureGrad(tStoff, q, dFdx(g) * vec2(0.496, 1.0), dFdy(g) * vec2(0.496, 1.0)).xyz * 2.0 - 1.0;
   normal = normalize(normal + (tbn[0] * s.x + tbn[1] * s.y) * ${k.toFixed(2)});
   diffuseColor.rgb *= max(0.6, 1.0 - ${(k * 0.5).toFixed(3)} * (1.0 - s.z) * 4.0); }`);   // Rillen im Gewebe etwas dunkler
  }
  customProgramCacheKey() { return 'stoff' + this.userData.stoffArt.join(':'); }
}
// Material → StoffMaterial (gleiche Werte) oder das alte, wenn es kein Kleidungsstück ist
export function stoffMaterial(m) {
  const art = m && stoffArt(m); if (SPAREN || !art || !m.isMeshStandardMaterial || m instanceof StoffMaterial || Object.hasOwn(m, 'onBeforeCompile')) return m;
  const n = new StoffMaterial().copy(m); n.userData = { ...m.userData, stoffArt: art };
  if (!n.normalMap) { n.normalMap = flachKarte(); n.normalScale = new THREE.Vector2(1, 1); }
  return n;
}
export const ULTRA_TEXTUREN = new Set(['sm021_body', 'sm022_body', 'sf003_body', 'sf004_body', 'sf003_helmet', 'sf004_helmet', 'sf003_equipment', 'sf004_equipment']);
const lader = new THREE.TextureLoader(), karten = new Map();
function karte(datei, farbraum) {
  if (!karten.has(datei)) karten.set(datei, lader.loadAsync(`modelle/figuren/ultra/${datei}.webp`).then(t => { t.flipY = false; t.colorSpace = farbraum; t.anisotropy = 4; return t; }).catch(() => null));
  return karten.get(datei);
}
// szene: geladene Figur (vor dem ersten Klonen, damit alle Klone und Gesichts-Kopien das Material mit den Karten bekommen); an = Ultra (Tests können es erzwingen)
export async function soldatUltra(szene, an = TEIL.soldaten) {
  const ersatz = new Map(), neu = m => { if (!ersatz.has(m)) ersatz.set(m, stoffMaterial(m)); return ersatz.get(m); };
  szene.traverse(o => { if (o.isMesh && o.material) o.material = Array.isArray(o.material) ? o.material.map(neu) : neu(o.material); });   // Gewebe auf allen Stufen
  if (!an) return 0;
  const warten = [];
  szene.traverse(o => {
    const m = o.isMesh && !Array.isArray(o.material) ? o.material : null, name = m?.map?.name;
    if (!m || !ULTRA_TEXTUREN.has(name) || m.userData.ultraKarten) return;
    m.userData.ultraKarten = true;
    warten.push(Promise.all([karte(name + '_n', THREE.NoColorSpace), karte(name + '_r', THREE.NoColorSpace)]).then(([n, r]) => {
      if (n) { m.normalMap = n; m.normalScale = new THREE.Vector2(1, 1); }
      if (r) { m.roughnessMap = r; m.roughness = 1; }
      m.needsUpdate = true;
    }));
  });
  await Promise.all(warten);
  return warten.length;
}

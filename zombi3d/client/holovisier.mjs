// 20.12. Gregor: „Die Visiere sind nicht gut geworden … das Visier muss näher am Spieler liegen, damit er ein großes Blickfeld um das Visier erhält. Beginne mit dem G95.“
// G95: Holo-Visier (Modell „EOTech XPS2-1 holographic scope“ von 3DGunsmith, CC BY 4.0, tools/visier_bauen.mjs). So machen es aktuelle Ego-Shooter:
// · Auge nah am Visier: das Fenster wird groß, ringsum bleibt viel Welt sichtbar (Abstand `augen` in client/visierlinie.mjs, Testmenü-Regler zombi3d.visier.augen).
// · Absehen „im Unendlichen“: ein Shader auf dem hinteren Glas zeichnet Ring (68 MOA wie beim Original, fürs Spiel größer) und Punkt dort, wohin die Visierachse zeigt –
//   gestochen scharf und kräftig rot, unabhängig vom Abstand und vom Sichtfeld der Ego-Kamera (Maße als Winkel in der Welt).
// 20.12. (0.99.332) Gregor: Vergrößerer wieder weg, Fenster ×1,35 (Rahmen schmaler, tools/visier_bauen.mjs FENSTER), Visier 6 cm weiter hinten auf der Schiene;
// damit es aus der Hüfte kaum zu sehen ist, hält das Ego-Paket die Waffe ohne Zielen 7 cm tiefer (client/egopaket.mjs huefte).
// Rahmen: Ego-Modell (Lauf +x, oben +y, rechts +z, Meter vor der Skalierung aus egolage.json).
import * as THREE from 'three';
import { GLTFLoader } from './lib/jsm/loaders/GLTFLoader.js';
import { MeshoptDecoder } from './lib/jsm/libs/meshopt_decoder.module.js';

export const HOLO = {
  laenge: 0.0914, glasHinten: 0.0248, glasVorn: 0.051, achse: 0.0447, fensterB: 0.0366, fensterH: 0.0252,   // eotech.glb: Ursprung hinten unten mittig
  ring: 0.024, strich: 0.0019, punkt: 0.0034,   // Absehen als Winkel (rad): Ring-Halbmesser, Strichbreite, Punkt-Halbmesser (echt 68 MOA / 1 MOA, fürs Spiel gut sichtbar)
};
let _eotech = null;
// 25.12. Tangenten der Länge 0 oder längs der Normale ergeben beim Beleuchten ungültige Bildpunkte (Modell: 78 von 0, 63 längs) – durch eine beliebige Richtung in der Fläche ersetzen
export function tangentenHeilen(g) {
  const T = g.attributes.tangent, N = g.attributes.normal; if (!T || !N) return 0; const n = new THREE.Vector3(), t = new THREE.Vector3(); let zahl = 0;
  for (let i = 0; i < T.count; i++) { n.fromBufferAttribute(N, i).normalize(); t.fromBufferAttribute(T, i); const l = t.length(); if (l > 0.01 && Math.abs(n.dot(t)) / l < 0.99) continue;
    t.set(Math.abs(n.x) < 0.8 ? 1 : 0, Math.abs(n.x) < 0.8 ? 0 : 1, 0).addScaledVector(n, -(Math.abs(n.x) < 0.8 ? n.x : n.y)).normalize(); T.setXYZW(i, t.x, t.y, t.z, T.getW(i) < 0 ? -1 : 1); zahl++; }
  if (zahl) T.needsUpdate = true; return zahl;
}
const eotechLaden = () => _eotech ??= (() => { const l = new GLTFLoader(); l.setMeshoptDecoder(MeshoptDecoder); return l.loadAsync('modelle/visier/eotech.glb').then(g => { g.scene.traverse(o => { if (o.isMesh) tangentenHeilen(o.geometry); }); return g.scene; }).catch(() => null); })();

// Absehen als Winkelmaß: t = Abstand von der Visierachse (Tangens in der Welt), px = Winkel je Bildpunkt (für weiche, nie dünner als 1 px gezeichnete Kanten)
const ABSEHEN_GLSL = `
uniform vec3 uRing;   // Halbmesser, Strichbreite, Punkt-Halbmesser (rad)
uniform float uSchein;   // Lichthof ums Absehen (unter Nachtsicht fast weg, die Röhre überstrahlt selbst)
float absehen(vec2 t, float px, out float kern) {
  float r = length(t), b = max(uRing.y, 1.4 * px) * 0.5, p = max(uRing.z, 1.7 * px);
  float ring = 1.0 - smoothstep(b - 0.5 * px, b + 0.7 * px, abs(r - uRing.x));
  float punkt = 1.0 - smoothstep(p - 0.5 * px, p + 0.8 * px, r);
  kern = 1.0 - smoothstep(0.0, p * 0.7, r);
  float schein = 0.28 * exp(-r * r / (p * p * 7.0)) + 0.1 * exp(-pow((r - uRing.x) / (b * 3.5), 2.0));
  return clamp(max(ring, punkt) + schein * uSchein, 0.0, 1.0);
}
const vec3 ROT = vec3(1.0, 0.09, 0.04), WEISSROT = vec3(1.0, 0.62, 0.52);`;
const BILD_GLSL = `uniform vec2 uAchse; uniform vec2 uBild; uniform float uTan;   // Fluchtpunkt der Achse (NDC), Bildgröße (px), Tangens je NDC-Einheit (senkrecht)
vec2 ndc() { return gl_FragCoord.xy / uBild * 2.0 - 1.0; }
vec2 seiten() { return vec2(uBild.x / uBild.y, 1.0); }`;
const ringWert = () => new THREE.Vector3(HOLO.ring, HOLO.strich, HOLO.punkt);

// Hinteres Glas des Holo-Visiers: leicht getönt, Absehen im Unendlichen
function holoGlas() {
  return new THREE.ShaderMaterial({
    uniforms: { uAchse: { value: new THREE.Vector2(0, 0) }, uBild: { value: new THREE.Vector2(1920, 1080) }, uTan: { value: 0.5 }, uRing: { value: ringWert() }, uStaerke: { value: 1 }, uHell: { value: 1 }, uSchein: { value: 1 } },
    vertexShader: 'void main() { gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
    fragmentShader: `${BILD_GLSL}${ABSEHEN_GLSL}
uniform float uStaerke, uHell;   // uHell: Umgebungslicht 0..1, die Tönung leuchtet nicht selbst
void main() {
  float px = 2.0 * uTan / uBild.y, kern;
  float a = absehen((ndc() - uAchse) * seiten() * uTan, px, kern) * uStaerke;
  vec3 farbe = mix(ROT, WEISSROT, kern * 0.8);
  gl_FragColor = vec4(mix(vec3(0.55, 0.72, 0.78) * uHell, farbe, a), max(0.06, a));
}`,
    transparent: true, depthWrite: false, side: THREE.DoubleSide, toneMapped: false,
  });
}
const VORN = 0x8fb3bf;
const glasVorn = () => new THREE.MeshBasicMaterial({ color: VORN, transparent: true, opacity: 0.1, depthWrite: false, side: THREE.DoubleSide });

// Klappkorn des G95 umlegen (mit Optik liegt es flach; sonst stünde der Pfosten mitten im Holo-Fenster). Einmal je Geometrie.
function kornUmlegen(obj) {
  obj.updateMatrixWorld(true); const inv = new THREE.Matrix4().copy(obj.matrixWorld).invert(), M = new THREE.Matrix4(), Mi = new THREE.Matrix4(), v = new THREE.Vector3();
  obj.traverse(o => {
    if (!o.isMesh || o.geometry.userData.kornUmgelegt || o.parent?.name === 'visier') return;
    const p = o.geometry.attributes.position; M.multiplyMatrices(inv, o.matrixWorld); Mi.copy(M).invert(); let n = 0;
    for (let i = 0; i < p.count; i++) {
      v.fromBufferAttribute(p, i).applyMatrix4(M);
      if (v.x > 0.462 && v.x < 0.515 && v.y > 0.106 && Math.abs(v.z) < 0.02) { v.y = 0.106 + (v.y - 0.106) * 0.05; v.applyMatrix4(Mi); p.setXYZ(i, v.x, v.y, v.z); n++; }
    }
    if (n) { p.needsUpdate = true; o.geometry.computeBoundingSphere(); }
    o.geometry.userData.kornUmgelegt = true;
  });
}

// Holo-Visier an das Ego-Modell (Gruppe g im Modellrahmen) bauen. h = VISIERE.gewehr.holo { x (hinteres Ende), schiene (Oberkante) }
export function holoAnbauen(g, h, obj) {
  if (obj) kornUmlegen(obj);   // vor dem Bau: nur Teile des Gewehrs
  const hx = h.x, ya = h.schiene + HOLO.achse, halter = new THREE.Group(); halter.name = 'holo'; halter.position.set(hx, h.schiene, 0); g.add(halter);
  const glas = holoGlas(), vorn = glasVorn();
  eotechLaden().then(sc => {
    if (!sc) return;
    const m = sc.clone(true);
    m.traverse(o => { if (!o.isMesh) return; o.castShadow = false; o.frustumCulled = false; if (o.name === 'glas_hinten') { o.material = glas; o.renderOrder = 3; } else if (o.name === 'glas_vorn') { o.material = vorn; o.renderOrder = 1; } });
    halter.add(m);
  });
  return { holoGlas: glas, glasVorn: vorn, ya, hintenX: hx + HOLO.glasHinten, vornX: hx + HOLO.glasVorn };
}

// 23.12. Gregor: „mit Nachtsicht sehe ich nichts durch das Visier des G95“ – die Gläser hatten Tageshelligkeit, die Röhre verstärkte das bis 14-fach. hell = Umgebungslicht 0..1
export function holoLicht(H, hell, nv) { if (!H) return; const u = H.holoGlas.uniforms; u.uHell.value = hell; u.uSchein.value = nv ? 0.1 : 1; H.glasVorn.color.setHex(VORN).multiplyScalar(hell); }

// Augenabstand zum Holo-Glas: Vorgabe aus VISIERE, im Testmenü verstellbar (localStorage zombi3d.visier.augen, einmal gelesen)
const AUGEN_KEY = 'zombi3d.visier.augen';
let _augen = (() => { let a = NaN; try { a = parseFloat(localStorage.getItem(AUGEN_KEY)); } catch { /* privat */ } return Number.isFinite(a) && a >= 0.05 && a <= 0.25 ? a : null; })();
export const augenGemerkt = () => _augen;
export function augenEinstellen(a) { _augen = Number.isFinite(a) ? a : null; try { if (_augen == null) localStorage.removeItem(AUGEN_KEY); else localStorage.setItem(AUGEN_KEY, String(_augen)); } catch { /* privat */ } }
export const augenWert = vis => _augen ?? vis.augen0;

const _a = new THREE.Vector3(), _b = new THREE.Vector3(), _c = new THREE.Vector3(), _v2 = new THREE.Vector2();
// Fluchtpunkt einer Richtung d (Weltrahmen der Ego-Szene) als NDC der Ego-Kamera
function flucht(d, kam, aus) {
  d.transformDirection(kam.matrixWorldInverse); const t = Math.tan(kam.fov * Math.PI / 360);
  return aus.set(d.x / -d.z / (t * kam.aspect), d.y / -d.z / t);
}
// Je Bild vor dem Zeichnen der Ego-Szene: Absehen ausrichten (welt = szene aus client/szene.mjs; ihre Kamera bestimmt den Winkel je Bildpunkt)
export function holoZeichnen(vis, renderer, egoKam, welt) {
  const H = vis.holo; if (!H) return;
  renderer.getDrawingBufferSize(_v2); egoKam.updateMatrixWorld();
  vis.hinten.getWorldPosition(_a); vis.vorn.getWorldPosition(_b);
  const u = H.holoGlas.uniforms; flucht(_c.subVectors(_b, _a), egoKam, u.uAchse.value); u.uBild.value.copy(_v2);
  u.uTan.value = welt?.kamera ? Math.tan(welt.kamera.fov * Math.PI / 360) : 0.5;
}

// 20.12. Gregor: „Dreckige Soldaten, Stiefel, Hosen etc. voll Schlamm und Matsch, nass und dreckig.“ – Schlamm auf der Kleidung aller Figuren (nicht auf Köpfen):
// Stiefel zuerst, mit mehr Dreck bis über die Knie hinauf, Spritzer darüber; wer liegt, bekommt die Vorderseite (Brust, Bauch, Knie, Ellbogen) ab. Nass = dunkel und glänzend,
// trocken = heller Staubüberzug. Der Dreck wächst beim Laufen und Liegen im Schlamm (gemeinsam/schlamm.mjs: Schlammanteil m, Nässe w) und trocknet langsam;
// Soldaten bringen schon Dreck mit (an der Front in Königsdorf viel), Spieler fangen sauber an. Nur im Client (Aussehen), jeder Client rechnet selbst.
// Jede Figur bekommt eigene Kopien ihrer Materialien (die Klone teilen sonst ein Material, und three.js lädt die Uniforms nur beim Materialwechsel neu);
// das Shaderprogramm bleibt gemeinsam (customProgramCacheKey + '|dreck').
import * as THREE from 'three';

export const DRECK = Object.freeze({
  wachsBeine: 0.06,   // je s Laufen in vollem Schlamm (→ nach ~15–20 s bis über die Knie)
  wachsLiegen: 0.09,  // je s Liegen in vollem Schlamm
  trocknen: 1 / 240,  // Nässe je s (in 4 min trocken)
  abfallen: 1 / 1800, // Dreck je s (bröckelt sehr langsam ab)
  schlammAb: 0.2,     // ab diesem Schlammanteil wächst der Dreck
});
const SOLDAT = /^(bw_|g_s|sold|fsb|wache|rb_sold)/;   // Modelle der Soldaten (Bundeswehr bw_*, Gegner g_s*)

const umg = { karte: null, front: false };
// Umgebung: Schlammkarte des Levels (gelaende.schlammKarte; in Geretsried keine)
export function dreckUmgebung(gelaende) { umg.karte = gelaende?.schlammKarte ?? null; umg.front = !!umg.karte && !umg.karte.felder; }

const DEKL = `uniform vec4 uDreck; uniform vec4 uDreckY; varying vec3 vDreckP; varying float vDreckVorn;`;
const FRAG_DEKL = DEKL + `
float dreckNassG = 0.0;
float dreckH3(vec3 p) { return fract(sin(dot(p, vec3(127.1, 311.7, 74.7))) * 43758.5453); }
float dreckW(vec3 p) { vec3 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f);
  return mix(mix(mix(dreckH3(i), dreckH3(i + vec3(1, 0, 0)), f.x), mix(dreckH3(i + vec3(0, 1, 0)), dreckH3(i + vec3(1, 1, 0)), f.x), f.y),
             mix(mix(dreckH3(i + vec3(0, 0, 1)), dreckH3(i + vec3(1, 0, 1)), f.x), mix(dreckH3(i + vec3(0, 1, 1)), dreckH3(i + vec3(1, 1, 1)), f.x), f.y), f.z); }`;
const VERT = `
 {
 #ifdef USE_SKINNING
  vec4 dp = bindMatrix * vec4(position, 1.0); vec3 dn = normalize(mat3(bindMatrix) * objectNormal);
 #else
  vec4 dp = vec4(position, 1.0); vec3 dn = normalize(objectNormal);
 #endif
  vDreckP = vec3(dp.x * uDreckY.y, (dp.y - uDreckY.x) * uDreckY.y, dp.z * uDreckY.y); vDreckVorn = dn.z;
 }`;
// nach color_fragment (Farbe linear): Höhe h 0 = Sohle … 1 = Scheitel
const FRAG = `
 if (uDreck.x + uDreck.y > 0.003) {
  float h = vDreckP.y; vec3 q = vDreckP * 15.0 + uDreck.w;
  float n1 = dreckW(q), n2 = dreckW(q * 3.3 + 7.0), n3 = dreckW(q * 9.0 + 3.0);
  float b = uDreck.x, grenze = 0.05 + uDreckY.z * b;   // Stiefel → Waden → über die Knie (Heldinnen: nur Schuhe und Knöchel, uDreckY.z klein)
  float bein = (1.0 - smoothstep(grenze - 0.04, grenze + 0.04, h + (n1 - 0.5) * 0.09)) * smoothstep(0.0, 0.12, b);
  float spritz = smoothstep(0.72, 0.8, n2 + n3 * 0.25) * (1.0 - smoothstep(grenze, grenze + 0.1 + 0.15 * b, h)) * b;
  float vorn = smoothstep(0.05, 0.55, vDreckVorn) * (1.0 - smoothstep(0.78, 0.86, h));   // Vorderseite bis zur Brust
  float knie = (1.0 - smoothstep(0.03, 0.06, abs(h - 0.29))) * smoothstep(0.0, 0.4, vDreckVorn);
  // Bild 20.12.: bei viel Liegedreck war die ganze Vorderseite gleichmäßig beige – jetzt Flecken (höchstens gut die Hälfte), am meisten an Knien, Ellbogenhöhe und Brust
  float ly = uDreck.y * uDreckY.w, schwer = max(knie, (1.0 - smoothstep(0.04, 0.09, abs(h - 0.63))) * 0.6 + (1.0 - smoothstep(0.06, 0.12, abs(h - 0.72))) * 0.5);
  float lieg = ly * max(vorn * smoothstep(0.78 - 0.25 * ly - 0.25 * schwer, 0.9 - 0.25 * ly - 0.25 * schwer, n1 * 0.55 + n2 * 0.3 + n3 * 0.15), knie * smoothstep(0.1, 0.4, ly));
  float d = clamp(max(max(bein, spritz), lieg), 0.0, 1.0);
  float nass = clamp(uDreck.z * (0.7 + 0.5 * n2) - (1.0 - d) * 0.3, 0.0, 1.0);
  // Bild 20.12.: zu dunkel und zu glatt (las sich als dunklerer Tarnfleck) – braun, klumpig deckend, beim Trocknen helle Kruste an den Rändern
  vec3 kruste = vec3(0.30, 0.22, 0.135) * (0.8 + 0.4 * n3), matsch = vec3(0.075, 0.046, 0.024) * (0.7 + 0.6 * n3);
  float klumpen = smoothstep(0.25, 0.55, n2 * 0.6 + n3 * 0.4);
  float deck = d * mix(0.85, 1.0, klumpen);
  vec3 farbe = mix(kruste, matsch, nass);
  farbe = mix(farbe, kruste * 1.15, (1.0 - nass) * smoothstep(0.55, 0.85, n3) * 0.6);   // helle, abgeplatzte Stellen
  diffuseColor.rgb = mix(diffuseColor.rgb, farbe, deck);
  dreckNassG = d * nass * klumpen;
 }`;
const RAU = `\n roughnessFactor = mix(roughnessFactor, 0.32, dreckNassG);`;

function anbauen(m) {
  const alt = m.onBeforeCompile, altK = m.customProgramCacheKey;
  m.onBeforeCompile = function (sh, r) {
    alt?.call(this, sh, r);
    Object.assign(sh.uniforms, this.userData.dreckU);
    sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\n' + DEKL).replace('#include <begin_vertex>', '#include <begin_vertex>' + VERT);
    sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\n' + FRAG_DEKL).replace('#include <color_fragment>', '#include <color_fragment>' + FRAG)
      .replace('#include <roughnessmap_fragment>', '#include <roughnessmap_fragment>' + RAU);
  };
  m.customProgramCacheKey = function () { return (altK?.call(this) ?? '') + '|dreck'; };
}

// nach dem Klonen der Figur (client/figur.mjs): eigene Materialien, Höhenbezug aus den Skin-Netzen, Anfangsdreck
export function dreckEinrichten(fig, modell, k) {
  const netze = []; k.traverse(o => { if (o.isSkinnedMesh && o.material) netze.push(o); });
  if (!netze.length) return null;
  let y0 = Infinity, y1 = -Infinity; const box = new THREE.Box3();
  for (const o of netze) { o.geometry.boundingBox ?? o.geometry.computeBoundingBox(); box.copy(o.geometry.boundingBox).applyMatrix4(o.bindMatrix); y0 = Math.min(y0, box.min.y); y1 = Math.max(y1, box.max.y); }
  if (!(y1 > y0)) return null;
  const u = { uDreck: { value: new THREE.Vector4(0, 0, 0, (fig.variante ?? 0) * 3.7 + Math.random() * 50) }, uDreckY: { value: new THREE.Vector4(y0, 1 / (y1 - y0), SOLDAT.test(modell ?? '') ? 0.3 : 0.04, SOLDAT.test(modell ?? '') ? 1 : 0.45) } };   // z: wie hoch der Beindreck reicht, w: Anteil Liegedreck (Heldinnen: Haut bleibt meist sauber)
  const kopien = new Map();
  const kopie = m => { if (!kopien.has(m)) { const c = m.clone(); c.userData = { ...m.userData, dreckU: u }; anbauen(c); kopien.set(m, c); } return kopien.get(m); };
  for (const o of netze) {
    if (/kopf|head|gesicht|face|haar|hair|auge|eye/i.test(o.name)) continue;   // Köpfe bleiben sauber
    o.material = Array.isArray(o.material) ? o.material.map(kopie) : kopie(o.material);
  }
  const soldat = SOLDAT.test(modell ?? ''), r = Math.random();
  const D = fig.dreck = { u: u.uDreck.value, beine: 0, lieg: 0, nass: 0, x: null, z: null, t: 0, kopien: [...kopien.values()] };
  if (soldat) { D.beine = umg.front ? 0.55 + 0.4 * r : 0.15 + 0.25 * r; D.lieg = umg.front ? 0.15 + 0.55 * Math.random() : 0.1 * Math.random(); D.nass = umg.front ? 0.25 + 0.35 * Math.random() : 0; }
  dreckSetzen(D);
  return D;
}
function dreckSetzen(D) { D.u.x = Math.min(1, D.beine); D.u.y = Math.min(1, D.lieg); D.u.z = Math.min(1, D.nass); }

// je Bild aus Figur.setzePose: Lage, liegt?, Schlamm unter den Füßen
export function dreckSchritt(fig, x, z) {
  const D = fig.dreck; if (!D) return;
  const jetzt = performance.now() / 1000, dt = D.t ? Math.min(0.25, jetzt - D.t) : 0; D.t = jetzt;
  if (!dt) { D.x = x; D.z = z; return; }
  const weg = D.x === null ? 0 : Math.hypot(x - D.x, z - D.z); D.x = x; D.z = z;
  const [m, w] = umg.karte?.an(x, z) ?? [0, 0], liegt = !!fig.liegt || (fig.liegW ?? 0) > 0.5;
  const tempo = weg / dt, schlamm = Math.max(0, m - DRECK.schlammAb) / (1 - DRECK.schlammAb);
  const vorher = D.u.x + D.u.y * 3 + D.u.z * 9;
  if (schlamm > 0 && tempo > 0.4 && tempo < 15 && !liegt) D.beine = Math.min(1, D.beine + dt * DRECK.wachsBeine * schlamm * Math.min(2, 0.6 + tempo / 4));
  if (schlamm > 0 && liegt) { D.lieg = Math.min(1, D.lieg + dt * DRECK.wachsLiegen * schlamm * (tempo > 0.2 ? 2 : 1)); D.beine = Math.min(1, D.beine + dt * DRECK.wachsBeine * 0.5 * schlamm); }
  if (schlamm > 0 && (tempo > 0.4 || liegt) && w * m > D.nass) D.nass = Math.min(1, D.nass + dt * 0.4 * (w * m - D.nass) * (liegt ? 2 : 1) + dt * 0.02);
  D.nass = Math.max(0, D.nass - dt * DRECK.trocknen * (schlamm > 0 ? 0.2 : 1));
  D.beine = Math.max(0, D.beine - dt * DRECK.abfallen); D.lieg = Math.max(0, D.lieg - dt * DRECK.abfallen);
  if (Math.abs(Math.min(1, D.beine) + Math.min(1, D.lieg) * 3 + Math.min(1, D.nass) * 9 - vorher) > 0.004) dreckSetzen(D);
}
export function dreckEntsorgen(fig) { for (const c of fig.dreck?.kopien ?? []) c.dispose(); fig.dreck = null; }

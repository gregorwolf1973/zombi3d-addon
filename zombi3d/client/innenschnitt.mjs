// Aufschnitt (M4a): Ist der Spieler in einem Haus, verschwinden Dach und Obergeschosse DIESES Hauses (Fragmente über uY innerhalb des erweiterten Umrisses werden
// verworfen), außerdem fehlt das Gelände unter begehbaren Häusern (Maske), damit der Hausboden nicht vom Hang durchstoßen wird. Alles per onBeforeCompile an den
// vorhandenen Materialien (kein Neuübersetzen beim Umschalten: nur Uniforms).
import { STUMPF } from '../gemeinsam/einsturzkappen.mjs';
import * as THREE from 'three';
import { EGO_SCHNITT_UEBER, schnittHoehe } from '../gemeinsam/schnitthoehe.mjs';

export const MAX_RING = 48;   // Ecken je Hausumriss (0.35.0: ein Wohnhaus hat 41 – mit der Grenze 40 blieb es unaufgeschnitten)
export const schnitt = { uAktiv: { value: 0 }, uY: { value: 0 }, uYi: { value: 0 }, uN: { value: 0 }, uRing: { value: Array.from({ length: MAX_RING }, () => new THREE.Vector2()) } };

export { EGO_SCHNITT_UEBER, schnittHoehe };
// Pro Bild: Aufschnitthöhe aus der Kameraposition nachführen (augeY = null: Third-Person)
// ueber (25.12. Hochhaus-Treppenhaus): Ego-Sicht m über dem Hausboden, bis wohin die Innenräume mindestens stehen; von oben um so viel höher aufschneiden (zweite Treppe, Podest)
export function schnittNachfuehren(plan, eb, augeY, ueber = 0) { if (!plan || !schnitt.uAktiv.value) return; hoehen(plan, eb, augeY); if (ueber) schnitt.uYi.value = augeY != null ? Math.max(schnitt.uYi.value, plan.yf + ueber) : schnitt.uYi.value + ueber; }
// 0.99.48 Halle innen höher als ihre Außenhaut (gemeinsam/grosshalle.mjs huelleH): uY gilt der Außenhaut, uYi den Innenräumen (Wände, Möbel). Drinnen fällt die
// Außenhaut schon ab 2,75 m weg (ihr Dach läge sonst im Raum), von draußen kappt uYi die hohen Innenwände an der Oberkante der Außenhaut (kappe).
export const innenHoeher = plan => !!plan?.raumH && plan.huelleH !== undefined && plan.raumH > plan.huelleH + 0.3;
function hoehen(plan, eb, augeY) { const rh = (plan.kirche || plan.hangarHalle) && augeY == null ? null : plan.raumH, y = schnittHoehe(plan.yf, eb, augeY, rh), hoch = !!rh;   /* 0.99.138 Kirche von oben: wie bisher bei 2,75 m aufschneiden */ schnitt.uYi.value = hoch ? plan.yf + plan.raumH + 0.1 : y; schnitt.uY.value = hoch ? plan.yf + 2.75 : y; }   // Hallen (0.99.49 alle): die Decke bleibt, die Außenhaut fällt (Blick von der Galerie)

// Haus aufschneiden (plan = Hausplan) oder null = aus. Der Umriss wird um 0,4 m nach außen geweitet, damit die Außenwand sicher mit verschwindet.
export function schnittSetzen(plan, eb = 0, kappe = false) {
  if (!plan || plan.ring.length > MAX_RING) { schnitt.uAktiv.value = 0; return; }
  const r = plan.ring, n = r.length; let ar = 0;
  for (let i = 0; i < n; i++) { const p = r[i], q = r[(i + 1) % n]; ar += p[0] * q[1] - q[0] * p[1]; }
  const vz = ar > 0 ? 1 : -1;
  for (let i = 0; i < n; i++) {
    const a = r[(i + n - 1) % n], b = r[i], c = r[(i + 1) % n];
    const e1 = [b[0] - a[0], b[1] - a[1]], e2 = [c[0] - b[0], c[1] - b[1]], l1 = Math.hypot(...e1) || 1, l2 = Math.hypot(...e2) || 1;
    let nx = (e1[1] / l1 + e2[1] / l2) * vz, nz = (-e1[0] / l1 - e2[0] / l2) * vz; const l = Math.hypot(nx, nz) || 1;   // nach außen
    schnitt.uRing.value[i].set(b[0] + nx / l * 0.4, b[1] + nz / l * 0.4);
  }
  schnitt.uN.value = n; schnitt.uAktiv.value = 1;
  if (kappe) { schnitt.uY.value = 1e5; schnitt.uYi.value = plan.yf + plan.huelleH; } else hoehen(plan, eb, null);   // EG: alles über dem EG-Plafond weg, OG: nur das Dach
}

// Wandlöcher (E6): die Außenhaut (LoD2-Wand, Fenster) wird im Loch verworfen – bis zu MAX_LOCH Löcher der nahen Häuser als Uniforms (kein Neuübersetzen, client/innenhaus.mjs lochUniforms).
// uLochA = (Mitte x, z, Wandrichtung ux, uz), uLochB = (halbe Breite, Unterkante y, Oberkante y, > 0: Loch im Obergeschoss, höchstens so viel m über die Oberkante hinaus). Der Rand ist gezackt (immer etwas weiter als die begehbare Öffnung).
export const MAX_LOCH = 12;   // 24.12. mit Obergeschoss (vorher 8)
export const lochU = { uLochN: { value: 0 }, uLochA: { value: Array.from({ length: MAX_LOCH }, () => new THREE.Vector4()) }, uLochB: { value: Array.from({ length: MAX_LOCH }, () => new THREE.Vector4()) } };
// Zugänge des Safehouse (Haustür, Seitentüren, Fenster; client/zugaenge.mjs): saubere Rechtecke aus der Außenhaut, damit man die Türen sieht und durch die Fenster
// hinein- und hinausschauen kann. uOeffA = (Mitte x, z, Wandrichtung ux, uz), uOeffB = (halbe Breite, Unterkante y, Oberkante y, –)
export const MAX_OEFF = 12;
export const oeffU = { uOeffN: { value: 0 }, uOeffA: { value: Array.from({ length: MAX_OEFF }, () => new THREE.Vector4()) }, uOeffB: { value: Array.from({ length: MAX_OEFF }, () => new THREE.Vector4()) } };
const OEFF_DEKL = `uniform int uOeffN; uniform vec4 uOeffA[${MAX_OEFF}]; uniform vec4 uOeffB[${MAX_OEFF}];
bool imZugang(vec3 p) { for (int i = 0; i < ${MAX_OEFF}; i++) { if (i >= uOeffN) break; vec4 A = uOeffA[i], B = uOeffB[i]; vec2 d = p.xz - A.xy;
  if (p.y > B.y && p.y < B.z && abs(dot(d, A.zw)) < B.x && abs(dot(d, vec2(-A.w, A.z))) < 0.45) return true; } return false; }`;
const LOCH_DEKL = `uniform int uLochN; uniform vec4 uLochA[${MAX_LOCH}]; uniform vec4 uLochB[${MAX_LOCH}];
float lochZufall(float x) { return fract(sin(x * 12.9898) * 43758.5453); }
// 19.12. Gregor: „Der Durchbruch sollte echter aussehen und unregelmäßiger sein“ – der Putz bricht je Loch anders weg: an den Seiten nach Ziegelschichten (6,25 cm)
// abgetreppt, oben als unregelmäßiger Bogen in Steinlängen; höchstens 0,5 m über die Öffnung hinaus (so weit reicht der Ziegelkragen, client/lochrand.mjs KRAGEN)
bool imWandloch(vec3 p, float rand) { for (int i = 0; i < ${MAX_LOCH}; i++) { if (i >= uLochN) break; vec4 A = uLochA[i], B = uLochB[i]; vec2 d = p.xz - A.xy; float u = dot(d, A.zw), n = dot(d, vec2(-A.w, A.z));
  if (abs(n) > 0.6 || p.y < B.y - (B.w > 0.0 ? 0.34 : 0.0)) continue;
  float s = fract(A.x * 0.1373 + A.y * 0.2917) * 61.0, y = p.y - B.y, reihe = floor(y / 0.0625), sw = u > 0.0 ? 1.0 : 0.0;
  float st = lochZufall(reihe * 1.37 + s + sw * 17.0) + lochZufall(floor(reihe / 3.0) * 2.11 + s + sw * 5.0);   // Schichten einzeln und in Gruppen
  float seite = min(B.x + 0.32, B.x + 0.04 + rand + 0.07 * st + 0.06 * sin(y * 1.7 + s + sw * 2.0) + 0.04 * sin(y * 4.3 + s * 1.7));   /* 19.12. Gregor „etwas groß“: Putz weniger weit ab */
  if (p.y < B.y && p.y < B.y - 0.03 - 0.14 * lochZufall(floor((u + mod(reihe, 2.0) * 0.125) / 0.25) * 2.3 + s) - 0.12 * max(0.0, 1.0 - u * u / (B.x * B.x))) continue;   // B.w > 0: Loch im Obergeschoss, auch die Brüstung bricht unregelmäßig weg
  float kopf = floor((u + mod(reihe, 2.0) * 0.125) / 0.25), b = max(B.x, 0.3);
  float oben = min(B.z + 0.34, B.z + 0.04 + 0.15 * max(0.0, 1.0 - u * u / (b * b)) + 0.1 * lochZufall(kopf * 3.1 + s) + 0.04 * sin(u * 2.6 + s));
  if (B.w > 0.0) oben = min(oben, B.z + B.w);   // bis zur Zimmerdecke, sonst sähe man darüber in das leere Dach oder Stockwerk
  if (abs(u) < seite && p.y < oben) return true; } return false; }`;
// 13.12. Tiefgarage (gemeinsam/tiefgarage.mjs): Hauswände reichen unter das Gelände – im Raum der Garage (Arme bis zur Oberkante der Decke) fallen sie weg.
// uTgArmA = (Anfang x, z, Richtung ux, uz), uTgArmB = (Länge, halbe Breite, –, –), uTgArmY = Oberkante der Decke
export const tgArmU = { uTgArmN: { value: 0 }, uTgArmY: { value: -1e5 }, uTgArmA: { value: [new THREE.Vector4(), new THREE.Vector4()] }, uTgArmB: { value: [new THREE.Vector4(), new THREE.Vector4()] } };
export function tgArmeSetzen(arme, y) { arme.slice(0, 2).forEach(([ax, az, ux, uz, L, hw], i) => { tgArmU.uTgArmA.value[i].set(ax, az, ux, uz); tgArmU.uTgArmB.value[i].set(L, hw, 0, 0); }); tgArmU.uTgArmN.value = Math.min(2, arme.length); tgArmU.uTgArmY.value = y; }
const TGARM_DEKL = `uniform int uTgArmN; uniform float uTgArmY; uniform vec4 uTgArmA[2]; uniform vec4 uTgArmB[2];
bool imTgArm(vec3 p) { if (p.y > uTgArmY) return false; for (int i = 0; i < 2; i++) { if (i >= uTgArmN) break; vec2 d = p.xz - uTgArmA[i].xy; float l = dot(d, uTgArmA[i].zw), q = dot(d, vec2(-uTgArmA[i].w, uTgArmA[i].z));
  if (l > -0.3 && l < uTgArmB[i].x + 0.3 && abs(q) < uTgArmB[i].y + 0.3) return true; } return false; }`;
// 25.12. eingestürzte Hausabschnitte (gemeinsam/einsturz.mjs, client/einsturz.mjs): die nächsten MAX_EIN Lücken mit ausgefranster Bruchkante. Weiter weg genügt der gerade Schnitt im Netz selbst.
// uEinA = (Richtung ux, uz, u0, u1), uEinB = (v0, v1, Hausboden y, Zufall der Kante u0), uEinC = (Zufall der Kante u1, ±Geschosse, ±1 oder ±2 mit Mauerstumpf, v am Hausrand; + = offenes Ende u0 bzw. u1). Die stehende Seite ragt
// je Stockwerk, Ziegelschicht und Streifen verschieden weit in die Lücke (0,12 … KANTE_MAX m); einKante rechnet dasselbe für die Bruchflächen
export const MAX_EIN = 8, KANTE_MAX = 1.25, KANTE_H = 2.8, KANTE_R = 0.35, KANTE_V = 0.45;
export const einU = { uEinN: { value: 0 }, uEinA: { value: Array.from({ length: MAX_EIN }, () => new THREE.Vector4()) }, uEinB: { value: Array.from({ length: MAX_EIN }, () => new THREE.Vector4()) }, uEinC: { value: Array.from({ length: MAX_EIN }, () => new THREE.Vector4()) } };
const fr = x => x - Math.floor(x), einZ = (k, s) => fr(k * 0.754878 + s);
// 25.12. Gregor (Foto eines getroffenen Plattenbaus): „nicht alle Stockwerke brechen gerade ab, es gibt auch unten eine Wand mehr“ – ab drei Geschossen (n) stehen die mittleren Stockwerke Zimmer für
// Zimmer verschieden weit vor (einStufe, bis STUFE_MAX m), oben reißt es tiefer ein; unten bleibt an den Längswänden ein Mauerstumpf stehen (st, STUMPF m, auch in der Kollision).
export const STUFE_MAX = 3.1, STUFE_V = 3.6;
const klemm = x => Math.max(0, Math.min(1, x));
export const einStufe = (k, z, s, n) => { if (n < 2.5 || k < 0.5 || k > n - 1.5) return 0; const q = einZ(k + 3 * z, s * 11.3); return Math.min(k < 1.5 ? 0.9 : k < 2.5 ? 1.9 : 99, STUFE_MAX * (1 - (k - 2) / (n - 2))) * (q < 0.3 ? 0.1 : q); };
export const einKante = (y, v, s, n = 1, b = 0, st = false) => {
  if (b > 0) v = Math.max(0.02, Math.min(b - 0.02, v));   // Fassade und Balkone liegen auf oder vor der Wand: brechen wie das Zimmer dahinter
  const g = 0.12 + 0.55 * einZ(Math.floor(y / KANTE_H), s) + 0.32 * einZ(Math.floor(y / KANTE_R), s * 3.7) + 0.26 * einZ(Math.floor(v / KANTE_V), s * 7.3) + einStufe(Math.floor(y / KANTE_H), Math.floor(v / STUFE_V), s, n);
  return st && (v < 0.42 || v > b - 0.42) ? Math.max(g, STUMPF * klemm((2.55 - y) / 1.15) - 0.3 * einZ(Math.floor(y / KANTE_R), s * 5.1)) : g;
};
const EIN_DEKL = `uniform int uEinN; uniform vec4 uEinA[${MAX_EIN}]; uniform vec4 uEinB[${MAX_EIN}]; uniform vec4 uEinC[${MAX_EIN}];
float einZ(float k, float s) { return fract(k * 0.754878 + s); }
float einStufe(float k, float z, float s, float n) { if (n < 2.5 || k < 0.5 || k > n - 1.5) return 0.0; float q = einZ(k + 3.0 * z, s * 11.3); return min(k < 1.5 ? 0.9 : k < 2.5 ? 1.9 : 99.0, ${STUFE_MAX.toFixed(2)} * (1.0 - (k - 2.0) / (n - 2.0))) * (q < 0.3 ? 0.1 : q); }
float einKante(float y, float v, float s, float n, float b, bool st) {
  v = clamp(v, 0.02, b - 0.02);
  float g = 0.12 + 0.55 * einZ(floor(y / ${KANTE_H.toFixed(2)}), s) + 0.32 * einZ(floor(y / ${KANTE_R.toFixed(2)}), s * 3.7) + 0.26 * einZ(floor(v / ${KANTE_V.toFixed(2)}), s * 7.3) + einStufe(floor(y / ${KANTE_H.toFixed(2)}), floor(v / ${STUFE_V.toFixed(2)}), s, n);
  return st && (v < 0.42 || v > b - 0.42) ? max(g, ${STUMPF.toFixed(2)} * clamp((2.55 - y) / 1.15, 0.0, 1.0) - 0.3 * einZ(floor(y / ${KANTE_R.toFixed(2)}), s * 5.1)) : g; }
bool imEinsturz(vec3 p) { for (int i = 0; i < ${MAX_EIN}; i++) { if (i >= uEinN) break; vec4 A = uEinA[i], B = uEinB[i], C = uEinC[i]; float u = dot(p.xz, A.xy), v = dot(p.xz, vec2(-A.y, A.x)), y = p.y - B.z;
  if (y < 0.12 || v < B.x || v > B.y || u < A.z || u > A.w) continue;
  float n = abs(C.y), b = B.x + B.y - 2.0 * C.w; bool st = abs(C.z) > 1.5;
  if ((C.y > 0.0 || u > A.z + einKante(y, v - C.w, B.w, n, b, st)) && (C.z > 0.0 || u < A.w - einKante(y, v - C.w, C.x, n, b, st))) return true; } return false; }`;
const VERT_DEKL = 'varying vec3 vSW;';
const FRAG_DEKL = `varying vec3 vSW; uniform float uAktiv; uniform float uY; uniform float uYi; uniform int uN; uniform vec2 uRing[${MAX_RING}];
bool imRing(vec2 p) { bool d = false; for (int i = 0; i < ${MAX_RING}; i++) { if (i >= uN) break; int j = i == 0 ? uN - 1 : i - 1; vec2 a = uRing[i], b = uRing[j];
  if (((a.y > p.y) != (b.y > p.y)) && (p.x < (b.x - a.x) * (p.y - a.y) / (b.y - a.y) + a.x)) d = !d; } return d; }`;

// Material so ergänzen, dass Fragmente über dem Schnitt im aufgeschnittenen Haus wegfallen (auch für InstancedMesh)
// ganz (m, 0.99.38): ganze Instanzen nach ihrem Ursprung prüfen, mit diesem Zusatzrand (Fensterläden neben einem Loch, das ihr Fenster geschluckt hat: fallen ganz weg statt halb)
// 24.12. Gregor („einige Häuser sind innen zu hell“): Steht man draußen, bekamen die Räume hinter offener Tür oder zerbrochener Scheibe das volle Licht von draußen (abgedunkelt wurde
// nur die ganze Szene, sobald man drinnen steht). x: Umgebungslicht, y: Sonne auf Innenraum-Material; drinnen (1, 1), draußen INNEN_VON_AUSSEN.
// z: Feuer und Explosionen (das eine Licht mit FEUER_WEITE m Reichweite, client/fahrklient.mjs exLicht) – es hat keinen Schatten und schien durch alle Wände: Häuser im Umkreis eines
// Brandes waren innen grell orange. Jetzt kommt nur noch herein, was durch die Fenster fiele (FEUER_INNEN).
export const innenLichtU = { value: new THREE.Vector3(1, 1, 0.1) }, INNEN_VON_AUSSEN = [0.5, 0.65], FEUER_WEITE = 60, FEUER_INNEN = 0.1;
export function schnittAnwenden(mat, mitLoch = false, ganz = null, innen = false) {   // innen: Innenraum-Material (Höhe uYi)   // mitLoch: Außenhaut der Häuser (client/haeuser.mjs) – Wandlöcher aussparen
  const alt = mat.onBeforeCompile, g = ganz !== null && mitLoch; mat.userData.hausteil = innen ? 'innen' : 'haut';   // client/einsturzschnitt.mjs
  mat.onBeforeCompile = (sh, r) => {
    alt?.call(mat, sh, r);
    Object.assign(sh.uniforms, tgArmU, einU);
    if (innen) { sh.uniforms.uInnenLicht = innenLichtU; sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\nuniform vec3 uInnenLicht;').replace('#include <lights_fragment_begin>', THREE.ShaderChunk.lights_fragment_begin.replace('getPointLightInfo( pointLight, geometryPosition, directLight );', `getPointLightInfo( pointLight, geometryPosition, directLight ); if ( pointLight.distance > ${(FEUER_WEITE - 1).toFixed(1)} ) directLight.color *= uInnenLicht.z;`)).replace('#include <lights_fragment_end>', '#include <lights_fragment_end>\n reflectedLight.indirectDiffuse *= uInnenLicht.x; reflectedLight.directDiffuse *= uInnenLicht.y;'); }
    sh.uniforms.uAktiv = schnitt.uAktiv; sh.uniforms.uY = schnitt.uY; sh.uniforms.uYi = schnitt.uYi; sh.uniforms.uN = schnitt.uN; sh.uniforms.uRing = schnitt.uRing;
    if (mitLoch) { sh.uniforms.uLochN = lochU.uLochN; sh.uniforms.uLochA = lochU.uLochA; sh.uniforms.uLochB = lochU.uLochB; sh.uniforms.uOeffN = oeffU.uOeffN; sh.uniforms.uOeffA = oeffU.uOeffA; sh.uniforms.uOeffB = oeffU.uOeffB; }
    sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\n' + VERT_DEKL + (g ? '\nvarying vec3 vSI;' : ''))
      .replace('#include <begin_vertex>', `#include <begin_vertex>
#ifdef USE_INSTANCING
  vSW = (modelMatrix * instanceMatrix * vec4(transformed, 1.0)).xyz;${g ? '\n  vSI = (modelMatrix * instanceMatrix * vec4(0.0, 0.0, 0.0, 1.0)).xyz;' : ''}
#else
  vSW = (modelMatrix * vec4(transformed, 1.0)).xyz;${g ? '\n  vSI = vSW;' : ''}
#endif`);
    sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\n' + FRAG_DEKL + '\n' + TGARM_DEKL + '\n' + EIN_DEKL + (mitLoch ? '\n' + LOCH_DEKL + '\n' + OEFF_DEKL : '') + (g ? '\nvarying vec3 vSI;' : ''))
      .replace('#include <clipping_planes_fragment>', '#include <clipping_planes_fragment>\n if (uTgArmN > 0 && imTgArm(vSW)) discard;\n if (uEinN > 0 && imEinsturz(vSW)) discard;\n if (uAktiv > 0.5 && vSW.y > ' + (innen ? 'uYi' : 'uY') + ' && imRing(vSW.xz)) discard;' + (mitLoch ? '\n if (uLochN > 0 && imWandloch(vSW, 0.0)) discard;' + (g ? `\n if (uLochN > 0 && imWandloch(vSI, ${ganz.toFixed(2)})) discard;` : '') + '\n if (uOeffN > 0 && imZugang(vSW)) discard;' : ''));
  };
  mat.customProgramCacheKey = () => (mat.customProgramCacheKey0?.() ?? '') + (mitLoch ? 'schnittloch' : 'schnitt') + (g ? 'ganz' + ganz : '') + (innen ? 'i' : '');
  return mat;
}

// Maske der begehbaren Häuser je Weltkachel (1024² auf 250 m = 0,24 m je Pixel; Umriss um 0,25 m verkleinert, damit unter der Außenwand noch Gelände bleibt):
// Gelände dort verwerfen. t: Kachel { x0, z0, ka }
export const MASKE_N = 1024;
export function maskeBauen(plaene, t) {
  const N = MASKE_N, c = document.createElement('canvas'); c.width = c.height = N; const g = c.getContext('2d', { willReadFrequently: true });
  g.fillStyle = '#000'; g.fillRect(0, 0, N, N);
  const pu = v => (v - t.x0) / t.ka * N, pv = v => (v - t.z0) / t.ka * N;
  g.fillStyle = '#fff'; g.strokeStyle = '#000'; g.lineWidth = 0.5 * N / t.ka; g.lineJoin = 'round';
  for (const p of plaene) { g.beginPath(); p.ring.forEach(([x, z], i) => (i ? g.lineTo(pu(x), pv(z)) : g.moveTo(pu(x), pv(z)))); g.closePath(); g.fill(); g.stroke(); }
  // 0.65.1: nur ein Kanal auf die Grafikkarte (1 MB statt 4 MB je Kachel) – gelesen wird ohnehin nur .r
  const rgba = g.getImageData(0, 0, N, N).data, rot = new Uint8Array(N * N); for (let i = 0; i < rot.length; i++) rot[i] = rgba[i * 4];
  c.width = c.height = 0;
  const tex = new THREE.DataTexture(rot, N, N, THREE.RedFormat); tex.unpackAlignment = 1; tex.needsUpdate = true; tex.minFilter = THREE.LinearFilter; tex.magFilter = THREE.LinearFilter; tex.generateMipmaps = false; tex.wrapS = tex.wrapT = THREE.ClampToEdgeWrapping;
  return tex;
}
// Lage der Kachel als Uniform: gleiches Shader-Programm für alle Kacheln
export function gelaendeMaske(mat, tex, t) {
  const alt = mat.onBeforeCompile, ort = { value: new THREE.Vector3(t.x0, t.z0, 1 / t.ka) };
  mat.onBeforeCompile = (sh, r) => {
    alt?.call(mat, sh, r); sh.uniforms.tMaske = { value: tex }; sh.uniforms.uMaskOrt = ort;
    sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nvarying vec2 vMk; uniform vec3 uMaskOrt;').replace('#include <begin_vertex>', `#include <begin_vertex>\n vMk = (position.xz - uMaskOrt.xy) * uMaskOrt.z;`);
    sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec2 vMk; uniform sampler2D tMaske;').replace('#include <clipping_planes_fragment>', '#include <clipping_planes_fragment>\n if (texture2D(tMaske, vMk).r > 0.5) discard;');
  };
  mat.customProgramCacheKey = () => 'maske';
  return mat;
}

// 0.99.152 Gregor 11.12. (Paket F): Dachlöcher zerschossener Hallen (server/hallenschaden.mjs, client/hallenschaden.mjs) – Dach (LoD2, client/haeuser.mjs) und Hallendecke
// (client/innenhaus.mjs) werden im ausgefransten Kreis verworfen, der Rand ist verkohlt. Die MAX_DACH nächsten als Uniforms: uDachL = (Mitte x, z, Radius, Unterkante y).
export const MAX_DACH = 16;
export const dachLochU = { uDachN: { value: 0 }, uDachL: { value: Array.from({ length: MAX_DACH }, () => new THREE.Vector4()) } };
const DACH_DEKL = `uniform int uDachN; uniform vec4 uDachL[${MAX_DACH}];
float dachLochMass(vec3 p) { float m = 9.0; for (int i = 0; i < ${MAX_DACH}; i++) { if (i >= uDachN) break; vec4 L = uDachL[i]; if (p.y < L.w) continue; vec2 d = p.xz - L.xy;
  float a = atan(d.y, d.x), rr = L.z * (1.0 + 0.15 * sin(a * 5.0 + L.x) + 0.08 * sin(a * 13.0 + L.y) + 0.05 * sin(a * 29.0)); m = min(m, length(d) / rr); } return m; }`;
// Material (schon mit schnittAnwenden: vSW = Weltlage) um die Dachlöcher ergänzen
export function dachLochAnwenden(mat) {
  const alt = mat.onBeforeCompile, key = mat.customProgramCacheKey;
  mat.onBeforeCompile = (sh, r) => {
    alt?.call(mat, sh, r);
    sh.uniforms.uDachN = dachLochU.uDachN; sh.uniforms.uDachL = dachLochU.uDachL;
    sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\n' + DACH_DEKL)
      .replace('#include <clipping_planes_fragment>', '#include <clipping_planes_fragment>\n float dachM = uDachN > 0 ? dachLochMass(vSW) : 9.0; if (dachM < 1.0) discard;')
      .replace('#include <color_fragment>', '#include <color_fragment>\n if (dachM < 1.4) diffuseColor.rgb *= mix(0.12, 1.0, smoothstep(1.0, 1.4, dachM));');
  };
  mat.customProgramCacheKey = () => (key?.() ?? '') + 'dl';
  return mat;
}

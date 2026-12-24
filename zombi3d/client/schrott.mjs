// 19.12. LVL2 Königsdorf (Gregors Frontbilder): Schrott und Schutt – Reifen, Bretter, Wellblech und Ziegelbrocken um die Häuser des Feindorts,
// Bretter und Bleche an den eigenen Stützpunkten. Nur Kulisse (flach, keine Kollision). Daten: verteidigung.json (feindort, stuetzpunkte), haeuser_grund.json.
import * as THREE from 'three';
import { netzHoehe } from './graben.mjs';
import { texturieren, FELD as SP } from './sperrbild.mjs';
import { mergeVertices } from './lib/jsm/utils/BufferGeometryUtils.js';
import { auflegen } from './auflage.mjs';
import { InstanzSicht } from './instanzsicht.mjs';

// 23.12. Nummer eines Stücks aus seinem Ort statt gl_InstanceID: Die Auswahl der sichtbaren Stücke (instanzsicht.mjs) sortiert um, die Maserung soll dabei nicht springen
const STUECK_NR = 'floor(fract(instanceMatrix[3].x * 3.17 + instanceMatrix[3].z * 7.31) * 997.0)';
const BALKEN_NAH = 45;   // m: bis hier die ausgeformte Form mit Schatten, danach ein einfacher Balken ohne Schatten (23.12.: 2900 Balken zu 576 Dreiecken waren ein Fünftel des ganzen Bildes)

// 20.12. P4 (Gregor: „es braucht alles mehr Textur und Realität“): Bretter mit der Maserung aus client/grafik/bretter_atlas.jpg (rechte Hälfte: verwitterte Bretter,
// Poly Haven CC0) – je Brett ein anderer Streifen (STUECK_NR), Maserung längs, 2 m Textur je Wiederholung; Oberseite/Unterseite über die Box-UV, Kanten dunkel
function brettMaterial() {
  const t = new THREE.TextureLoader().load('grafik/bretter_atlas.jpg'); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4; t.wrapS = t.wrapT = THREE.RepeatWrapping;
  const m = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.95, metalness: 0, map: t });
  m.onBeforeCompile = sh => { sh.vertexShader = sh.vertexShader.replace('#include <uv_vertex>', `#include <uv_vertex>
#if defined(USE_MAP) && defined(USE_INSTANCING)
 { float sl = length(instanceMatrix[2].xyz), nr = ${STUECK_NR}, st = mod(nr, 8.0);
   vMapUv = vec2(0.5 + (st + clamp(uv.x, 0.04, 0.96)) * 0.0625, fract(nr * 0.618) + uv.y * sl * 0.5); }
#endif`); };
  m.customProgramCacheKey = () => 'schrottbrett';
  return m;
}

const zufall = s => () => ((s = (s * 16807) % 2147483647) / 2147483647);
function imRing(r, x, z) { let c = false; for (let i = 0, j = r.length - 1; i < r.length; j = i++) { const [xi, zi] = r[i], [xj, zj] = r[j]; if ((zi > z) !== (zj > z) && x < (xj - xi) * (z - zi) / (zj - zi) + xi) c = !c; } return c; }

// Punkt vor einer Hauswand (ringe: [{ g: Grundriss }]), abst m nach außen (meist nah an der Wand); null = kein freier Platz
export function randPunkt(ringe, r, frei, abst) {
  for (let v = 0; v < 12 && ringe.length; v++) { const h = ringe[Math.floor(r() * ringe.length)], i = Math.floor(r() * h.g.length), a = h.g[i], b = h.g[(i + 1) % h.g.length], t = r();
    const ex = b[0] - a[0], ez = b[1] - a[1], L = Math.hypot(ex, ez) || 1; let nx = ez / L, nz = -ex / L; const px = a[0] + ex * t, pz = a[1] + ez * t;
    if (imRing(h.g, px + nx * 0.3, pz + nz * 0.3)) { nx = -nx; nz = -nz; } const d = 0.4 + abst * Math.pow(r(), 1.5), x = px + nx * d, z = pz + nz * d; if (frei(x, z)) return [x, z]; }
  return null;
}
function instanzen(geo, mat, liste, setzen, farbe, name) {
  if (!liste.length) return null;
  const im = new THREE.InstancedMesh(geo, mat, liste.length), O = new THREE.Object3D(), c = new THREE.Color();
  liste.forEach((e, i) => { O.position.set(0, 0, 0); O.rotation.set(0, 0, 0); O.scale.set(1, 1, 1); setzen(O, e); O.updateMatrix(); im.setMatrixAt(i, O.matrix); if (farbe) { farbe(c, e); im.setColorAt(i, c); } });
  im.receiveShadow = true; im.castShadow = false; im.computeBoundingSphere(); im.name = name; return im;
}

// 19.12. Gregor: „verkohlte Balken und Baumstümpfe“ – Holzkohle: rissige Schollen (Krokodilhaut), dazwischen tiefschwarze Fugen; aHell = frisches Splitterholz (Bruchkante)
function kohleMaterial() {
  const m = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.92, metalness: 0 });
  m.onBeforeCompile = sh => {
    sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nattribute float aHell; varying float vHell; varying vec3 vKoW;')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\n vHell = aHell; vec4 kw = vec4(transformed, 1.0);\n#ifdef USE_INSTANCING\n kw = instanceMatrix * kw;\n#endif\n vKoW = (modelMatrix * kw).xyz;');
    sh.fragmentShader = sh.fragmentShader.replace('#include <common>', `#include <common>
varying float vHell; varying vec3 vKoW;
float koH(vec3 p) { return fract(sin(dot(p, vec3(12.99, 78.23, 37.72))) * 43758.55); }`)
      .replace('#include <color_fragment>', `#include <color_fragment>
 { vec3 p = vKoW * vec3(13.0, 7.5, 13.0) + vec3(0.0, koH(floor(vKoW * 13.0)) * 0.5, 0.0); vec3 c = fract(p), i = floor(p);
   vec3 e = min(c, 1.0 - c); float kante = min(min(e.x, e.y), e.z);
   float fuge = smoothstep(0.02, 0.07, kante), r = koH(i);
   vec3 kohle = mix(vec3(0.004, 0.0035, 0.003), vec3(0.022, 0.02, 0.018) * (0.6 + 0.8 * r), fuge);
   vec3 holz = vec3(0.3, 0.21, 0.13) * (0.55 + 0.5 * koH(floor(vKoW * vec3(40.0, 4.0, 40.0)))) * mix(0.35, 1.0, smoothstep(0.3, 0.9, vHell));
   diffuseColor.rgb = mix(kohle, holz, vHell) * diffuseColor.rgb; }`)
      .replace('#include <roughnessmap_fragment>', '#include <roughnessmap_fragment>\n roughnessFactor = mix(0.62, 0.95, vHell);');
  };
  m.customProgramCacheKey = () => 'kohle';
  return m;
}
// Stumpf: Zylinder (Höhe 1, Radius 1), oberer Rand zu Splittern ausgefranst; zwei Formen
function stumpfGeo(saat) {
  const g = new THREE.CylinderGeometry(1, 1.15, 1, 11, 2, false), p = g.attributes.position, r = zufall(saat), hell = new Float32Array(p.count), spitz = new Map();
  g.translate(0, 0.5, 0);
  for (let i = 0; i < p.count; i++) {
    const x = p.getX(i), y = p.getY(i), z = p.getZ(i), k = Math.round(Math.atan2(z, x) * 100);
    if (y > 0.99) { const rad = Math.hypot(x, z); let s = spitz.get(k); if (s === undefined) spitz.set(k, s = r()); const ab = rad > 0.5 ? (s > 0.72 ? 0.02 * s : 0.3 + 0.45 * s) : 0.45 + 0.15 * r(); p.setY(i, 1 - ab); hell[i] = 1; }
    else if (y > 0.4) { hell[i] = 0; p.setX(i, x * (0.92 + 0.12 * r())); p.setZ(i, z * (0.92 + 0.12 * r())); }
  }
  g.setAttribute('aHell', new THREE.BufferAttribute(hell, 1)); g.computeVertexNormals(); return g;
}

// Schräg liegendes Teil: ein Ende steckt sichtbar im Boden (tief m), das andere ragt um den Winkel s über die Bodenneigung hinaus (gegen Schutt gelehnt)
function schraegSetzen(O, H, x, z, w, P, s, tief, dicke) {
  const sx = Math.sin(w) * P.l / 2, sz = Math.cos(w) * P.l / 2, a = P.a - s;   // −s hebt das +z-Ende
  const ux = Math.sin(w) * Math.cos(a), uy = -Math.sin(a), uz = Math.cos(w) * Math.cos(a), fx = x - sx, fz = z - sz, fy = H(fx, fz) - tief + dicke;
  O.position.set(fx + ux * P.l / 2, fy + uy * P.l / 2, fz + uz * P.l / 2); O.rotation.set(a, w, P.c, 'YXZ');
}
function legen(liste, H, laenge, breite) {
  const aus = []; for (const e of liste) { const P = auflegen(H, e[0], e[1], e[2], laenge(e), breite(e)); if (P) aus.push([...e, P]); } return aus;
}

// 22.12. Gregor: „der Balken ist auch nicht so wirklich schön von der Textur“ – verkohlter Holzbalken statt Schieferblock: abgerundete, ungleich abgebrannte Kanten,
// an beiden Enden zersplittert (Spitzen, hell = frisches Holz an der Bruchstelle). Einheitslänge 1 (z), Querschnitt 0,17 m; zwei Formen
function balkenGeometrie(saat) {
  const r = zufall(saat), g = new THREE.BoxGeometry(0.19, 0.19, 1, 4, 4, 16); g.deleteAttribute('uv'); g.deleteAttribute('normal');
  const p = g.attributes.position, hell = new Float32Array(p.count), h = (a, b, c) => { const v = Math.sin(a * 127.1 + b * 311.7 + c * 74.7 + saat * 19.3) * 43758.5; return v - Math.floor(v); };
  const ring = Array.from({ length: 17 }, () => 0.94 + 0.09 * r()), dreh = Array.from({ length: 17 }, () => r() * 6.28), HB = 0.095;
  for (let i = 0; i < p.count; i++) {
    const x = p.getX(i), y = p.getY(i); let z = p.getZ(i);
    const th = Math.atan2(y, x), co = Math.abs(Math.cos(th)), si = Math.abs(Math.sin(th)), rq = 1 / Math.max(co, si, 1e-6), rs = Math.pow(Math.pow(co, 7) + Math.pow(si, 7), -1 / 7);
    const zi = Math.round((z + 0.5) * 16), kx = Math.round(x * 1000), ky = Math.round(y * 1000);
    let f = rs / rq * ring[zi] * (1 + 0.04 * Math.sin(th * 3 + dreh[zi]));   // Kanten abgebrannt, Querschnitt schwankt längs
    if (Math.abs(z) > 0.499) {   // Bruchstelle: unregelmäßig ausgerissen – einzelne lange Splitter, sonst Kerben
      const sp = h(kx, ky, Math.sign(z)), rand = Math.abs(x) > HB * 0.99 || Math.abs(y) > HB * 0.99;
      z = Math.sign(z) * (0.5 - 0.025 * h(ky, kx, 5) + (sp > 0.8 ? (sp - 0.8) * 0.16 : 0) - (sp < 0.25 ? 0.03 : 0));
      hell[i] = rand ? 0.2 : 0.75 + 0.25 * h(kx, ky, 9);
    } else if (Math.abs(z) > 0.43) z += Math.sign(z) * 0.012 * (h(kx, ky, zi) - 0.5);
    p.setXYZ(i, x * f, y * f, z);
  }
  g.setAttribute('aHell', new THREE.BufferAttribute(hell, 1));
  const m = mergeVertices(g, 1e-4); m.computeVertexNormals(); return m;
}
// Derselbe Balken aus der Ferne: schlichter Vierkant, Enden etwas heller
function balkenFern() {
  const g = new THREE.BoxGeometry(0.175, 0.175, 0.97, 1, 1, 1); g.deleteAttribute('uv'); g.setAttribute('aHell', new THREE.BufferAttribute(new Float32Array(g.attributes.position.count).map((_, i) => (Math.abs(g.attributes.normal.getZ(i)) > 0.5 ? 0.6 : 0)), 1)); return g;
}
// Holzkohle eines Balkens: rechteckige Brandrisse (quer zur Faser dicht, längs seltener), Schollen leicht gewölbt (Relief über die Normale), silbriger Glanz
// auf den Schollen, Ascheflecken; aHell = Bruchstelle mit hellen Holzfasern längs. Koordinaten im Balken (m), damit die Risse quer zur Länge laufen
function balkenKohleMaterial() {
  const m = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.8, metalness: 0 });
  m.onBeforeCompile = sh => {
    sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nattribute float aHell; varying float vHell; varying vec3 vBk; varying float vBn;')
      .replace('#include <begin_vertex>', `#include <begin_vertex>
 vHell = aHell; vBk = position; vBn = 0.0;
#ifdef USE_INSTANCING
 vBk *= vec3(length(instanceMatrix[0].xyz), length(instanceMatrix[1].xyz), length(instanceMatrix[2].xyz)); vBn = ${STUECK_NR};
#endif`);
    sh.fragmentShader = sh.fragmentShader.replace('#include <common>', `#include <common>
varying float vHell; varying vec3 vBk; varying float vBn;
float bkH(vec2 p) { return fract(sin(dot(p, vec2(12.99, 78.23))) * 43758.55); }
float bkN(vec2 p) { vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f); return mix(mix(bkH(i), bkH(i + vec2(1, 0)), f.x), mix(bkH(i + vec2(0, 1)), bkH(i + vec2(1, 1)), f.x), f.y); }`)
      .replace('#include <color_fragment>', `#include <color_fragment>
 float bkRel = 0.0; float bkGlanz = 0.0;
 { float u = atan(vBk.y, vBk.x) * 0.1 + vBn * 0.37, v = vBk.z + vBn * 1.7;   // u: um den Balken (m), v: längs
   vec2 q = vec2(u, v) + (vec2(bkN(vec2(u, v) * vec2(22.0, 6.0)), bkN(vec2(u, v) * vec2(18.0, 5.0) + 7.0)) - 0.5) * vec2(0.012, 0.03);
   vec2 g = q / vec2(0.028, 0.05), gi = floor(g), gf = fract(g); float f1 = 9.0, f2 = 9.0;   // Schollen 2–4 cm breit, 3–7 cm lang, unregelmäßig (Zellen)
   for (int j = -1; j <= 1; j++) for (int i = -1; i <= 1; i++) { vec2 o = vec2(float(i), float(j)), z = gi + o;
     vec2 pt = o + vec2(bkH(z), bkH(z + 17.0)) * 0.85 + 0.075 - gf; float d = length(pt * vec2(0.028, 0.05)); if (d < f1) { f2 = f1; f1 = d; } else if (d < f2) f2 = d; }
   float breite = 0.0012 + 0.0035 * smoothstep(0.55, 0.95, bkN(q * vec2(7.0, 2.0) + 2.0)), kante = f2 - f1;
   float riss = smoothstep(breite * 0.5, breite + 0.0015, kante);
   float laengs = 1.0 - (1.0 - smoothstep(0.0006, 0.0025, abs(fract(u / 0.061 + bkN(vec2(u * 3.0, v * 1.2)) * 0.6) - 0.5) * 0.061)) * step(0.55, bkN(vec2(u * 16.0, v * 0.7)));   // einzelne lange Längsrisse
   riss *= laengs;
   bkRel = riss * (0.55 + 0.45 * smoothstep(0.0, 0.012, kante));   // Scholle zur Mitte gewölbt
   float n = bkN(q * vec2(60.0, 25.0)), fleck = bkN(q * vec2(4.0, 1.5) + 3.1), asche = smoothstep(0.66, 0.9, fleck);
   vec3 kohle = mix(vec3(0.002, 0.0018, 0.0016), vec3(0.028, 0.025, 0.024) * (0.65 + 0.7 * n) * (0.75 + 0.5 * bkH(gi)), riss);
   kohle = mix(kohle, vec3(0.2, 0.19, 0.18) * (0.7 + 0.4 * n), asche * riss * 0.6);
   kohle = mix(kohle, vec3(0.07, 0.04, 0.022) * (0.6 + 0.6 * n), smoothstep(0.25, 0.05, fleck) * riss * 0.7);   // stellenweise nur angekohlt (braun)
   float faser = bkN(vec2(vBk.x * 150.0 + vBk.y * 30.0, vBk.z * 5.0)), faser2 = bkN(vec2(vBk.y * 260.0 - vBk.x * 40.0, vBk.z * 8.0 + 4.0));
   vec3 holz = mix(vec3(0.17, 0.11, 0.06), vec3(0.36, 0.26, 0.16), faser * 0.6 + faser2 * 0.4);
   holz = mix(vec3(0.015, 0.011, 0.008), holz, smoothstep(0.35, 0.9, vHell));   // außen am Bruch angekohlt
   diffuseColor.rgb = mix(kohle, holz, smoothstep(0.15, 0.7, vHell)) * diffuseColor.rgb;
   bkGlanz = riss * (1.0 - asche) * (1.0 - vHell); }`)
      .replace('#include <roughnessmap_fragment>', '#include <roughnessmap_fragment>\n roughnessFactor = mix(1.0, 0.62, bkGlanz);')
      .replace('#include <normal_fragment_maps>', `#include <normal_fragment_maps>
 { vec3 dpx = dFdx(-vViewPosition), dpy = dFdy(-vViewPosition); float hx = dFdx(bkRel), hy = dFdy(bkRel);   // Relief der Schollen (Bump ohne Textur)
   vec3 r1 = cross(dpy, normal), r2 = cross(normal, dpx); float det = dot(dpx, r1);
   normal = normalize(abs(det) * normal - sign(det) * (hx * r1 + hy * r2) * 0.0022); }   // flaches Relief: tiefe Risse wirken über die Farbe`);
  };
  m.customProgramCacheKey = () => 'kohlebalken';
  return m;
}

// 20.12. Netze für Schrott und verkohlte Balken (Königsdorf hier unten, Geretsried client/kriegsschaden.mjs): Listen wie unten, H(x, z) Bodenhöhe, r Zufall
const MAT = {}, mat = (k, f) => (MAT[k] ??= f());
export function schrottNetze({ reifen = [], bretter = [], bleche = [], ziegel = [], balken = [] }, H, r) {
  const aus = [];
  const reifenGeo = new THREE.TorusGeometry(0.31, 0.12, 8, 18); reifenGeo.rotateX(Math.PI / 2);
  const ri = instanzen(reifenGeo, mat('reifen', () => texturieren(new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.9 }), SP.beton, 0.35, 0.45))   /* 20.12. Gummi mit Dreck */, reifen, (O, [x, z, w, steht, s]) => {
    if (steht) { O.position.set(x, H(x, z) + 0.36, z); O.rotation.set(Math.PI / 2 - 0.35, w, 0); } else { O.position.set(x, H(x, z) + 0.1 + s * 0.24, z); O.rotation.set((r() - 0.5) * 0.15, w, (r() - 0.5) * 0.15); } },
    (c, [, , , , s]) => c.setRGB(0.07 + 0.02 * s, 0.065, 0.06, THREE.SRGBColorSpace), 'reifen'); if (ri) aus.push(ri);
  const brett = new THREE.BoxGeometry(0.2, 0.025, 1);
  // 22.12. flach auf dem Boden (auflegen), jedes fünfte schräg mit einem Ende im Boden
  const bi = instanzen(brett, mat('brett', brettMaterial), legen(bretter, H, e => e[3], e => 0.2 * (1 + e[4])), (O, [x, z, w, , f, P]) => {
    O.scale.set(1 + f, 1, P.l);
    if (f > 0.8) schraegSetzen(O, H, x, z, w, P, (f - 0.8) * 1.5, 0.12, 0.012);
    else { O.position.set(x, P.y + 0.014, z); O.rotation.set(P.a, w, P.c, 'YXZ'); } },
    (c, [, , , , f]) => c.setRGB(0.95 + 0.25 * f, 0.88 + 0.2 * f, 0.78 + 0.15 * f, THREE.SRGBColorSpace).multiplyScalar(f < 0.3 ? 0.55 : 1), 'bretter')   /* 20.12. Farbe kommt aus der Textur, Instanzfarbe nur noch Abweichung (f < 0,3: nass/angekohlt) */; if (bi) aus.push(bi);
  const blech = new THREE.BoxGeometry(0.9, 0.012, 1.9, 6, 1, 1), bp = blech.attributes.position;
  for (let i = 0; i < bp.count; i++) bp.setY(i, bp.getY(i) + 0.025 * Math.sin(bp.getX(i) / 0.9 * Math.PI * 6)); blech.computeVertexNormals();   // Wellen
  const wi = instanzen(blech, mat('blech', () => texturieren(new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.75, metalness: 0.4, side: THREE.DoubleSide }), SP.rost, 0.9, 0.55)), legen(bleche, H, () => 1.9, () => 0.9), (O, [x, z, w, f, P]) => {
    if (f > 0.78) schraegSetzen(O, H, x, z, w, P, (f - 0.78) * 1.6, 0.15, 0.03);   // gegen Schutt gelehnt, unterer Rand im Boden
    else { O.position.set(x, P.y + 0.03, z); O.rotation.set(P.a, w, P.c, 'YXZ'); } },
    (c, [, , , f]) => (f < 0.55 ? c.setRGB(0.42, 0.24, 0.13, THREE.SRGBColorSpace) : c.setRGB(0.48, 0.5, 0.5, THREE.SRGBColorSpace)).multiplyScalar(0.75 + 0.3 * f), 'wellblech'); if (wi) aus.push(wi);
  const ziegelGeo = new THREE.BoxGeometry(0.24, 0.07, 0.115);
  const zi = instanzen(ziegelGeo, mat('ziegel', () => texturieren(new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.95 }), SP.beton, 0.25, 0.8))   /* 20.12. körniger gebrannter Ton (Betonstruktur, rot eingefärbt) */, ziegel, (O, [x, z, w, f]) => {
    O.position.set(x, H(x, z) + 0.02, z); O.rotation.set((f - 0.5) * 1.2, w, (r() - 0.5) * 1.2); O.scale.setScalar(0.6 + 0.6 * f); },
    (c, [, , , f]) => (f < 0.7 ? c.setRGB(0.5 + 0.1 * f, 0.24, 0.16, THREE.SRGBColorSpace) : c.setRGB(0.6, 0.58, 0.55, THREE.SRGBColorSpace)), 'ziegel'); if (zi) aus.push(zi);
  // 22.12. verkohlte Balken (zwei Formen): auf dem Boden, jeder sechste schräg mit dem unteren Ende im Schutt
  const gelegt = legen(balken, H, e => e[3], e => 0.17 * (0.8 + 0.5 * e[4]));
  for (const [geo, teil, vonBis] of [[balkenGeometrie(3), gelegt.filter((_, i) => i % 2 === 0), [0, BALKEN_NAH]], [balkenGeometrie(8), gelegt.filter((_, i) => i % 2 === 1), [0, BALKEN_NAH]], [balkenFern(), gelegt, [BALKEN_NAH, 1e6]]]) {
    const ki = instanzen(geo, mat('kohlebalken', balkenKohleMaterial), teil, (O, [x, z, w, , f, P]) => {
      const d = 0.8 + 0.5 * f; O.scale.set(d, d, P.l);
      if (f > 0.83) schraegSetzen(O, H, x, z, w, P, (f - 0.83) * 1.6, 0.18, 0.085 * d);
      else { O.position.set(x, P.y + 0.085 * d - 0.025, z); O.rotation.set(P.a, w, P.c, 'YXZ'); } }, null, 'kohlebalken');
    if (ki) { ki.castShadow = !vonBis[0]; ki.userData.vonBis = vonBis; if (vonBis[0]) ki.name = 'kohlebalken_fern'; aus.push(ki); }
  }
  return aus;
}

export function schrottZeichnen(scene, daten) {
  const V = daten.vtg, gel = daten.gelaende, grund = daten.grund ?? []; if (!V || !gel) return null;
  const t0 = performance.now(), r = zufall(2024), ew = gel.erdwerke, netz = netzHoehe(gel);
  const H = (x, z) => { const h = gel.hoeheAn(x, z); return Math.abs(h - gel.terrainAn(x, z)) > 0.02 ? h : netz(x, z); };
  const [mx, mz] = V.feindort?.mitte ?? [1e9, 1e9], ringe = grund.filter(g => g?.length > 2), mitteVon = g => [g.reduce((s, p) => s + p[0], 0) / g.length, g.reduce((s, p) => s + p[1], 0) / g.length];
  const nahe = ringe.map(g => ({ g, m: mitteVon(g) })), frei = (x, z) => !(ew?.drin?.(x, z)) && !nahe.some(h => Math.hypot(h.m[0] - x, h.m[1] - z) < 40 && imRing(h.g, x, z));
  const ort = nahe.filter(h => Math.hypot(h.m[0] - mx, h.m[1] - mz) < 140);
  const amHaus = abst => randPunkt(ort, r, frei, abst);
  const reifen = [], bretter = [], bleche = [], ziegel = [];
  if (ort.length) {
    for (let k = 0; k < 140; k++) { const p = amHaus(10); if (!p) continue; const stapel = r() < 0.2 ? 2 + Math.floor(r() * 3) : 1, steht = stapel === 1 && r() < 0.25;
      for (let s = 0; s < stapel; s++) reifen.push([p[0] + (r() - 0.5) * 0.06, p[1] + (r() - 0.5) * 0.06, r() * 6.28, steht, s]); }
    for (let k = 0; k < 320; k++) { const p = amHaus(9); if (p) bretter.push([p[0], p[1], r() * 6.28, 1.2 + r() * 2.2, r()]); }
    for (let k = 0; k < 90; k++) { const p = amHaus(7); if (p) bleche.push([p[0], p[1], r() * 6.28, r()]); }
    for (let k = 0; k < 700; k++) { const p = amHaus(4); if (p) ziegel.push([p[0], p[1], r() * 6.28, r()]); }
  }
  // eigene Stützpunkte: Bretter und Bleche neben Gräben und Unterständen
  for (const sp of V.stuetzpunkte ?? []) for (const gr of sp.graeben ?? []) for (let i = 0; i + 1 < gr.length; i++) {
    if (r() > 0.5) continue; const [ax, az] = gr[i], [bx, bz] = gr[i + 1], t = r(), L = Math.hypot(bx - ax, bz - az) || 1, s = r() < 0.5 ? -1 : 1, q = s * (1.6 + r() * 3);
    const x = ax + (bx - ax) * t - (bz - az) / L * q, z = az + (bz - az) * t + (bx - ax) / L * q; if (!frei(x, z)) continue;
    if (r() < 0.7) bretter.push([x, z, r() * 6.28, 1.2 + r() * 2, r()]); else bleche.push([x, z, r() * 6.28, r()]);
  }
  const gruppe = new THREE.Group(); gruppe.name = 'schrott';
  // Baumstümpfe (gemeinsam/schlamm.mjs schlammStuempfe: an Stelle zerschossener Bäume) und verkohlte Balken (Feindort, Niemandsland, Stützpunkte)
  const kohle = mat('kohle', kohleMaterial), st = daten.stuempfe ?? [];
  for (const [nr, geo] of [stumpfGeo(5), stumpfGeo(9)].entries()) {
    const liste = st.filter(e => (e[5] < 0.5) === (nr === 0));
    const im = instanzen(geo, kohle, liste, (O, [x, z, rad, h, w, f]) => { O.position.set(x, gel.hoeheAn(x, z) - 0.08, z); O.rotation.set((f - 0.5) * 0.12, w, (r() - 0.5) * 0.12, 'YXZ'); O.scale.set(rad, h + 0.08, rad * (0.9 + 0.2 * f)); }, null, 'baumstuempfe');
    if (im) { im.castShadow = true; gruppe.add(im); }
  }
  const balken = [], krater = V.erdwerke?.krater ?? [];
  if (ort.length) for (let k = 0; k < 150; k++) { const p = amHaus(8); if (p) balken.push([p[0], p[1], r() * 6.28, 2 + r() * 2.6, r()]); }
  for (let k = 0; k < 60 && krater.length; k++) { const [x, z, rad] = krater[Math.floor(r() * krater.length)], a = r() * 6.28, d = rad * (1.1 + r()); const bx = x + Math.cos(a) * d, bz = z + Math.sin(a) * d; if (frei(bx, bz)) balken.push([bx, bz, r() * 6.28, 1.5 + r() * 2.5, r()]); }
  for (const sp of V.stuetzpunkte ?? []) for (const u of sp.unterstand ?? []) for (let k = 0; k < 3; k++) { const x = u.x + (r() - 0.5) * 7, z = u.z + (r() - 0.5) * 7; if (frei(x, z)) balken.push([x, z, r() * 6.28, 2 + r() * 2, r()]); }
  const sicht = new InstanzSicht(); for (const n of schrottNetze({ reifen, bretter, bleche, ziegel, balken }, H, r)) { n.frustumCulled = false; gruppe.add(n); sicht.merken(n); }
  scene.add(gruppe);
  console.log(`[schrott] Stümpfe ${(daten.stuempfe ?? []).length}, Reifen ${reifen.length}, Bretter ${bretter.length}, Bleche ${bleche.length}, Ziegel ${ziegel.length}, ${Math.round(performance.now() - t0)} ms`);
  return { gruppe, sicht };
}

// 19.12. LVL2 Stufe 4 (Gregor: „mehr Schlamm, Staub, Erdbrocken, aufgerissenen Boden, Panzerkettenabdrücke“): Bild zur Schlammkarte (gemeinsam/schlamm.mjs).
// 1) Geländeshader: Schlammfarbe (trocken hellbraun, nass dunkel, Pfützen glänzend) über Luftbild/gezeichnetem Boden – eingehängt in client/graben.mjs grabenLochAnwenden.
// 2) Kettenspuren als Abziehbilder (zwei Bänder ±1,45 m, Stollenmuster), 3) Erdbrocken (Instanzen je 250-m-Feld), 4) Staub (wenige treibende Schwaden).
import * as THREE from 'three';
import { netzHoehe } from './graben.mjs';
import { feldBodenSetzen } from './feldboden.mjs';
import { texturieren, FELD as SP } from './sperrbild.mjs';

const FELD = 250;
const zufall = s => () => ((s = (s * 16807) % 2147483647) / 2147483647);
const leer = (() => { const t = new THREE.DataTexture(new Uint8Array([0, 0]), 1, 1, THREE.RGFormat); t.needsUpdate = true; return t; })();
const leerK = (() => { const t = new THREE.DataTexture(new Float32Array(4), 1, 1, THREE.RGBAFormat, THREE.FloatType); t.needsUpdate = true; return t; })();
// 19.12. Gregor: „wie können wir den Kratern und Boden mehr Struktur und Fülle geben, mit Texturen?“ – uSmAt*: Atlas 2 × 2 (20.12. Gregors Wahl, Poly Haven CC0: a nasser Schlamm farm_soil,
// b Spuren dirt_aerial_02, c aufgewühlte Erde forest_ground_06, d verbrannte Erde burned_ground_01) als Farbe, Relief (Normalen) und Höhe; uSmK: Trichter-Gitter (8 m, je Zelle der Trichter mit dem meisten Einfluss) für Auswurf-Strahlen,
// Brandspuren und den nassen Rand ums Trichterwasser; uSmPar > 0: Tiefeneffekt (Parallaxe) nur auf Ultra
export const schlammU = { uSmAn: { value: 0 }, uSmTex: { value: leer }, uSmO: { value: new THREE.Vector4() }, uSmAtAn: { value: 0 }, uSmAt: { value: leer }, uSmAtN: { value: leer },
  uSmK: { value: leerK }, uSmKO: { value: new THREE.Vector4(0, 0, 0.125, 0) }, uSmPar: { value: 0 } };
export const SM_DEKL = `uniform int uSmAn; uniform sampler2D uSmTex; uniform vec4 uSmO; uniform int uSmAtAn; uniform sampler2D uSmAt; uniform sampler2D uSmAtN;   // rg = Normale x, y, b = Höhe (reliefMitHoehe)
uniform highp sampler2D uSmK; uniform vec4 uSmKO; uniform float uSmPar;
vec2 smNt = vec2(0.0); float smYW = -1e5;
float smH(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
float smW(vec2 p) { vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f); return mix(mix(smH(i), smH(i + vec2(1, 0)), f.x), mix(smH(i + vec2(0, 1)), smH(i + vec2(1, 1)), f.x), f.y); }
float smNass = 0.0, smPf = 0.0;`;
// nach color_fragment: diffuseColor.rgb ist linear; Farben ≈ sRGB (112,102,90) trocken-grau, (40,32,25) nass (Gregors Frontbilder 19.12.)
export const SM_FARBE = `
 if (uSmAn > 0) {
  vec2 smGx = dFdx(vGrW / 2.4) * 0.488, smGy = dFdy(vGrW / 2.4) * 0.488;   // Ableitungen außerhalb der Verzweigungen
  vec2 smUv = (vGrW - uSmO.xy) * uSmO.z + uSmO.w;
  if (smUv.x > 0.0 && smUv.y > 0.0 && smUv.x < 1.0 && smUv.y < 1.0) {
   vec2 sm = texture2D(uSmTex, smUv).rg;
   float n1 = smW(vGrW * 0.55), n2 = smW(vGrW * 2.3 + 17.0), n3 = smW(vGrW * 7.0 + 3.0);
   vec2 smD = vec2(0.09, 0.07);   // Relief: Höhenrauschen gegen die Sonne versetzt → Schollen hell/dunkel
   float h1 = smW(vGrW * 0.45 + 2.0) * 0.6 + smW(vGrW * 1.7 + 5.0) * 0.4, h2 = smW((vGrW + smD) * 0.45 + 2.0) * 0.6 + smW((vGrW + smD) * 1.7 + 5.0) * 0.4;
   float deck = smoothstep(0.12, 0.5, sm.r + (n1 - 0.5) * 0.45 + (n2 - 0.5) * 0.15);
   float nass = clamp(sm.g * smoothstep(0.2, 0.7, sm.r) * (0.8 + 0.6 * (n1 - 0.5)), 0.0, 1.0);
   float relief = clamp(1.0 + (h1 - h2) * 7.0, 0.6, 1.35);
   float fleck = smW(vGrW * 0.18 + 9.0);   // große dunkle Flecken (umgewühlt, feucht)
   vec3 trocken = vec3(0.12, 0.1, 0.076) * (0.5 + 0.5 * n2 + 0.25 * n3) * mix(1.0, relief, 0.8) * mix(1.0, 0.55, smoothstep(0.45, 0.75, fleck));
   vec3 feucht = vec3(0.021, 0.015, 0.0095) * (0.75 + 0.5 * n3) * mix(1.0, relief, 0.45);
   vec3 smF = mix(trocken, feucht, smoothstep(0.15, 0.6, nass));
   float puetze = smoothstep(0.62, 0.8, nass + (n2 - 0.5) * 0.25);
   // Trichter: Auswurf (heller, frisch aufgeworfener Unterboden in Strahlen), Brandspur am Rand, nasser Schlammrand ums Wasser
   float ausw = 0.0, brand = 0.0, wrand = 0.0;
   if (uSmKO.w > 0.0) {
    vec2 kc = (vGrW - uSmKO.xy) * uSmKO.z - 0.5; ivec2 k0 = ivec2(floor(kc)); int G = int(uSmKO.w);
    for (int e = 0; e < 2; e++) for (int i = 0; i < 2; i++) for (int j = 0; j < 2; j++) {
     ivec2 q = clamp(k0 + ivec2(i, j), ivec2(0), ivec2(G - 1)); vec4 K = texelFetch(uSmK, q + ivec2(0, e * G), 0); if (K.z <= 0.0) continue;
     vec2 dd = vGrW - K.xy; float dist = length(dd), u = dist / K.z; if (u > 3.6) continue;
     vec2 dir = dd / max(dist, 0.001); float sd = fract(K.x * 0.37 + K.y * 0.71) * 50.0;
     float n = smW(dir * 4.5 + sd) * 0.6 + smW(dir * 11.0 + sd + 9.0) * 0.4, reich = 1.4 + 2.2 * n;
     float strahl = smoothstep(0.52, 0.68, n) * (1.0 - smoothstep(reich * 0.5, reich, u)) * (0.55 + 0.45 * smW(vGrW * 0.9 + sd));
     float decke = (1.0 - smoothstep(1.0, 1.15 + 0.35 * n, u));
     ausw = max(ausw, max(decke, strahl) * smoothstep(0.7, 1.0, u));
     brand = max(brand, (1.0 - smoothstep(0.75, 1.25 + 0.6 * n, u)) * (0.55 + 0.45 * smW(vGrW * 1.3 + sd)));
     if (K.w > -1e4 && smYW > -1e4 && u < 1.2) { float b = smYW - K.w; wrand = max(wrand, smoothstep(-0.05, 0.02, b) * (1.0 - smoothstep(0.1, 0.55 + 0.25 * n, b))); }
    }
   }
   smF = mix(smF, vec3(0.2, 0.17, 0.13) * (0.75 + 0.5 * n2), ausw * (1.0 - 0.6 * nass) * 0.85);
   smF = mix(smF, vec3(0.012, 0.011, 0.01), brand * 0.6);
   smF = mix(smF, vec3(0.018, 0.013, 0.008), wrand);
   // echte Bodentexturen: je Stelle bis zu vier Stoffe (Gewichte), Farbe als Feinstruktur über die Schlammfarbe, Relief als Normale, Höhe dunkelt Fugen ab
   if (uSmAtAn > 0) {
    vec4 wS = vec4(smoothstep(0.15, 0.6, max(nass, wrand)), 0.0, ausw * 0.9, brand * 0.85); float rest = max(0.0, 1.0 - wS.x - wS.z - wS.w), riss = smoothstep(0.45, 0.7, smW(vGrW * 0.07 + 4.0)) * 0.8; wS.y = rest * riss; wS.z += rest * (1.0 - riss);   // trocken: meist klumpige Erde, rissig nur fleckweise
    wS /= max(0.001, wS.x + wS.y + wS.z + wS.w);
    vec2 P = vGrW / 2.4;
    vec2 o[4]; o[0] = vec2(0.0, 0.5); o[1] = vec2(0.5, 0.5); o[2] = vec2(0.0, 0.0); o[3] = vec2(0.5, 0.0);
    float hh = 0.0;
    for (int i = 0; i < 4; i++) if (wS[i] > 0.02) hh += wS[i] * textureGrad(uSmAtN, o[i] + 0.006 + fract(P) * 0.488, smGx, smGy).b;
    if (uSmPar > 0.0) { vec3 vw = normalize((vec4(vViewPosition, 0.0) * viewMatrix).xyz); P += vw.xz / max(vw.y, 0.3) * (hh - 0.5) * uSmPar; }
    vec3 tc = vec3(0.0), tn = vec3(0.0);
    for (int i = 0; i < 4; i++) if (wS[i] > 0.02) { vec2 uv = o[i] + 0.006 + fract(P) * 0.488; tc += wS[i] * textureGrad(uSmAt, uv, smGx, smGy).rgb; tn += wS[i] * (textureGrad(uSmAtN, uv, smGx, smGy).rgb * 2.0 - 1.0); }
    float tl = dot(tc, vec3(0.3, 0.59, 0.11));
    vec3 rel = mix(vec3(tl), tc, 0.55) / 0.135;
    smF *= mix(vec3(1.0), rel, 0.9) * (0.55 + 0.9 * hh);
    // 20.12. Gregor (Testfeld): Höhenmischung – Schlamm füllt zuerst die Mulden, helle (hohe) Stellen des Untergrunds wie Grasbüschel und Steine schauen am Rand heraus
    // (nicht die Helligkeit des Bodens darunter messen: auf Ultra ist der Boden hier noch hell, der Schlamm verschwand fast ganz – 0.99.318)
    deck = smoothstep(0.2, 0.42, sm.r + (n1 - 0.5) * 0.3 + (n2 - 0.5) * 0.1 + (hh - 0.5) * 0.35);
    smNt = tn.xy * 1.6 * max(deck, ausw);
   }
   smF = mix(smF, vec3(0.02, 0.018, 0.014), puetze * 0.85);
   diffuseColor.rgb = mix(diffuseColor.rgb, smF, max(deck, max(ausw, max(brand, wrand))) * 0.95);
   smNass = max(max(nass * deck * 0.7, puetze), wrand * 0.9); smPf = puetze;
  }
 }`;
// Standard-Material (Ultra): nasser Schlamm glänzt, Pfützen spiegeln fast
// 20.12. Gregor (Kraterboden glitzerte bläulich): nasser Schlamm nur seidig (0,5), spiegelglatt (0,12) nur Pfützen und der Wasserrand
export const SM_RAUH = `\n if (uSmAn > 0) { roughnessFactor = mix(roughnessFactor, 0.5, smNass); roughnessFactor = mix(roughnessFactor, 0.12, smPf); }`;
// nach normal_fragment_maps: Relief der Bodentextur (Weltachsen x/z) auf die Normale
export const SM_NORMAL = `\n if (uSmAn > 0 && (smNt.x != 0.0 || smNt.y != 0.0)) { vec3 smWn = (vec4(normal, 0.0) * viewMatrix).xyz; smWn = normalize(smWn + vec3(smNt.x, 0.0, -smNt.y)); normal = normalize((viewMatrix * vec4(smWn, 0.0)).xyz); }`;

// Atlas laden (Ultra 2048 px, sonst 1024 px; auf „niedrig“ gar nicht)
let atlasDa = false;
// 26.12. Höhe (roter Kanal des Höhenbilds; grün ist die Verschattung, blau leer) in den ungenutzten Blaukanal des Reliefs – Windows erlaubt nur 16 Texturen je Shader
export function hoeheInsBlau(relief, hoehe) { for (let i = 0; i < relief.length; i += 4) relief[i + 2] = hoehe[i]; return relief; }
function reliefMitHoehe(n, h) {
  const b = n.naturalWidth, blatt = bild => { const c = document.createElement('canvas'); c.width = c.height = b; const g = c.getContext('2d', { willReadFrequently: true }); g.drawImage(bild, 0, 0, b, b); return [c, g, g.getImageData(0, 0, b, b)]; };
  const [c, g, dn] = blatt(n), [ch, , dh] = blatt(h); hoeheInsBlau(dn.data, dh.data); g.putImageData(dn, 0, 0); ch.width = ch.height = 0; return c;
}
export function schlammAtlasLaden(stufe) {
  if (atlasDa || stufe === 'niedrig') return; atlasDa = true;
  const k = stufe === 'ultra' ? '' : '_k', l = new THREE.TextureLoader(), il = new THREE.ImageLoader(), url = name => `welt/texturen/schlamm_${name}${k}.webp`, an = stufe === 'ultra' ? 8 : 4; let n = 0;
  const da = () => { if (++n === 2) schlammU.uSmAtAn.value = 1; }, farbe = l.load(url('c'), da); farbe.colorSpace = THREE.SRGBColorSpace; farbe.anisotropy = an; schlammU.uSmAt.value = farbe;
  Promise.all([il.loadAsync(url('n')), il.loadAsync(url('h'))]).then(([bn, bh]) => {
    const t = new THREE.CanvasTexture(reliefMitHoehe(bn, bh)); t.anisotropy = an; t.onUpdate = () => { t.image.width = t.image.height = 0; t.onUpdate = null; };   // nach dem Hochladen kein Zwischenbild behalten
    schlammU.uSmAtN.value = t; da();
  }).catch(e => console.warn('Schlamm-Relief:', e?.message ?? 'nicht geladen'));
  schlammU.uSmPar.value = stufe === 'ultra' ? 0.022 : 0;
}
// Trichter-Gitter: je 8-m-Zelle die zwei Trichter mit dem meisten Einfluss (Abstand bis 3,6 r); w = Wasserspiegel (sonst −1e5)
export function trichterGitterSetzen(krater, meta, wasserHoehe) {
  if (!krater?.length) return;
  const Z = 8, x0 = meta.xw ?? -meta.groesse / 2, z0 = meta.zn ?? -meta.groesse / 2, G = Math.ceil(meta.groesse / Z), d = new Float32Array(G * G * 8), best = new Float32Array(G * G).fill(9), zweit = new Float32Array(G * G).fill(9);
  for (const k of krater) {
    const [x, z, r] = k, R = r * 3.6 + Z * 0.75, i0 = Math.max(0, Math.floor((x - R - x0) / Z)), i1 = Math.min(G - 1, Math.floor((x + R - x0) / Z)), j0 = Math.max(0, Math.floor((z - R - z0) / Z)), j1 = Math.min(G - 1, Math.floor((z + R - z0) / Z));
    for (let j = j0; j <= j1; j++) for (let i = i0; i <= i1; i++) {
      const u = Math.max(0, Math.hypot(x0 + (i + 0.5) * Z - x, z0 + (j + 0.5) * Z - z) - Z * 0.7) / r, q = j * G + i, w = [x, z, r, wasserHoehe(k) ?? -1e5]; if (u > 3.6 || u >= zweit[q]) continue;
      if (u < best[q]) { zweit[q] = best[q]; d.copyWithin((G * G + q) * 4, q * 4, q * 4 + 4); best[q] = u; d.set(w, q * 4); } else { zweit[q] = u; d.set(w, (G * G + q) * 4); }
    }
  }
  const t = new THREE.DataTexture(d, G, 2 * G, THREE.RGBAFormat, THREE.FloatType); t.needsUpdate = true;   // Zeilen 0..G−1: stärkster Trichter, G..2G−1: zweitstärkster
  schlammU.uSmK.value = t; schlammU.uSmKO.value.set(x0, z0, 1 / Z, G);
}

// Schlammkarte → RG8-Textur (Zeile = z, Spalte = x)
export function schlammTexturSetzen(sm) {
  if (!sm) { schlammU.uSmAn.value = 0; return; }
  const N = sm.N, d = new Uint8Array(N * N * 2);
  for (let i = 0; i < N; i++) for (let j = 0; j < N; j++) { const k = i * N + j, o = (j * N + i) * 2; d[o] = Math.round(Math.min(1, sm.m[k]) * 255); d[o + 1] = Math.round(Math.min(1, sm.w[k]) * 255); }
  const t = new THREE.DataTexture(d, N, N, THREE.RGFormat); t.magFilter = t.minFilter = THREE.LinearFilter; t.needsUpdate = true;
  schlammU.uSmTex.value = t; schlammU.uSmO.value.set(sm.ox, sm.oz, 1 / (sm.R * N), 0.5 / N); schlammU.uSmAn.value = 1;
}

// Stollenmuster der Kette: quer laufende Glieder, Ränder ausgefranst
let kTex = null, kNor = null;
// 20.12. Gregor (Testfeld): nicht mehr wie Gleise – flache Bahn mit aufgeworfenem Rand, Stollen alle 0,178 m (9 je Bildlänge 1,6 m) mit wechselnder Tiefe,
// als Relief (Normalenbild) und nur schwach dunkler; 64 px quer = 0,6 m
function kettenTextur() {
  if (kTex) return kTex;
  const W = 64, H = 288, r = zufall(7), h = new Float32Array(W * H);
  const tiefe = Array.from({ length: 9 }, () => 0.45 + 0.55 * r());
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
    const q = Math.min(x, W - 1 - x), rand = q < 7 ? 0.35 * Math.sin(q / 7 * Math.PI) : 0;   // Wulst am Rand
    const b = Math.floor(y / 32), v = y - b * 32, stollen = v >= 2 && v <= 9 && q >= 5 ? -0.55 * tiefe[b] * Math.min(1, Math.min(v - 2, 9 - v) / 2 + 0.5) : 0;
    h[y * W + x] = (q >= 6 ? -0.25 : 0) + rand + stollen + (r() - 0.5) * 0.06;
  }
  const c = document.createElement('canvas'); c.width = W; c.height = H; const g = c.getContext('2d'), id = g.createImageData(W, H);
  const n = document.createElement('canvas'); n.width = W; n.height = H; const gn = n.getContext('2d'), nd = gn.createImageData(W, H);
  const H_ = (x, y) => h[((y + H) % H) * W + Math.max(0, Math.min(W - 1, x))];
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
    const o = (y * W + x) * 4, t = H_(x, y), q = Math.min(x, W - 1 - x);
    const dunkel = Math.max(0, -t);
    id.data[o] = 46 - 18 * dunkel; id.data[o + 1] = 36 - 14 * dunkel; id.data[o + 2] = 25 - 10 * dunkel;
    id.data[o + 3] = 255 * Math.min(1, q / 6) * (0.35 + 0.45 * dunkel) * (0.8 + 0.2 * r());
    const dx = (H_(x + 1, y) - H_(x - 1, y)) * 2.2, dy = (H_(x, y + 1) - H_(x, y - 1)) * 2.2, L = Math.hypot(dx, dy, 1);
    nd.data[o] = 128 + 127 * (-dx / L); nd.data[o + 1] = 128 + 127 * (dy / L); nd.data[o + 2] = 128 + 127 / L; nd.data[o + 3] = 255;
  }
  g.putImageData(id, 0, 0); gn.putImageData(nd, 0, 0);
  kTex = new THREE.CanvasTexture(c); kTex.wrapS = kTex.wrapT = THREE.RepeatWrapping; kTex.colorSpace = THREE.SRGBColorSpace; kTex.anisotropy = 8;
  kNor = new THREE.CanvasTexture(n); kNor.wrapS = kNor.wrapT = THREE.RepeatWrapping; kNor.anisotropy = 8;
  return kTex;
}

// Bänder einer Spur: Punkte alle 1 m, Kettenmitte ±1,45 m, Breite 0,6 m; Abschnitte über Gräben/Löchern weglassen
function spurNetz(spuren, H, frei) {
  const pos = [], uv = [], al = [], idx = [];
  for (const l of spuren) {
    const P = []; for (let i = 0; i + 1 < l.length; i++) { const [ax, az] = l[i], [bx, bz] = l[i + 1], L = Math.hypot(bx - ax, bz - az); if (L < 0.01) continue; for (let t = 0; t < L; t += 1) P.push([ax + (bx - ax) * t / L, az + (bz - az) * t / L]); }
    if (l.length) P.push(l[l.length - 1]);
    const alter = 0.55 + 0.45 * ((l[0][0] * 13.7 + l[0][1] * 7.1) % 1 + 1) % 1;   // ältere Spuren blasser
    for (const seite of [-1.45, 1.45]) {
      let s = 0, vor = -1;
      for (let i = 0; i < P.length; i++) {
        const a = P[Math.max(0, i - 1)], b = P[Math.min(P.length - 1, i + 1)], dx = b[0] - a[0], dz = b[1] - a[1], L = Math.hypot(dx, dz) || 1, nx = -dz / L, nz = dx / L;
        const x = P[i][0] + nx * seite, z = P[i][1] + nz * seite; if (i) s += Math.hypot(P[i][0] - P[i - 1][0], P[i][1] - P[i - 1][1]);
        if (!frei(x, z)) { vor = -1; continue; }
        const v = pos.length / 3;
        for (const q of [-0.3, 0.3]) { const xx = x + nx * q, zz = z + nz * q; pos.push(xx, H(xx, zz) + 0.04, zz); uv.push(q < 0 ? 0 : 1, s / 1.6); al.push(alter); }
        if (vor >= 0) idx.push(vor, v, vor + 1, vor + 1, v, v + 1);
        vor = v;
      }
    }
  }
  if (!idx.length) return null;
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); g.setAttribute('aAlt', new THREE.Float32BufferAttribute(al, 1)); g.setIndex(idx); g.computeVertexNormals(); g.computeBoundingSphere();
  const mat = new THREE.MeshLambertMaterial({ map: kettenTextur(), normalMap: kNor, normalScale: new THREE.Vector2(1.4, 1.4), transparent: true, depthWrite: false, side: THREE.DoubleSide, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -4 });
  mat.onBeforeCompile = sh => {
    sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nattribute float aAlt; varying float vAlt;').replace('#include <begin_vertex>', '#include <begin_vertex>\n vAlt = aAlt;');
    sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\nvarying float vAlt;').replace('#include <map_fragment>', '#include <map_fragment>\n diffuseColor.a *= vAlt;');
  };
  mat.customProgramCacheKey = () => 'kettenspur';
  const m = new THREE.Mesh(g, mat); m.receiveShadow = true; m.renderOrder = 1; m.name = 'kettenspuren'; return m;
}

// Erdbrocken: ein verbeulter Ikosaeder, Instanzen je Feld (Kegelstumpf-Prüfung je Feld)
function brockenGeo() {
  const g = new THREE.IcosahedronGeometry(1, 0), p = g.attributes.position, r = zufall(31);
  const seen = new Map();   // gleiche Ecken gleich verschieben (keine Risse)
  for (let i = 0; i < p.count; i++) { const k = `${p.getX(i).toFixed(3)},${p.getY(i).toFixed(3)},${p.getZ(i).toFixed(3)}`; let f = seen.get(k); if (f === undefined) seen.set(k, f = 0.7 + 0.5 * r()); p.setXYZ(i, p.getX(i) * f, p.getY(i) * f * 0.7, p.getZ(i) * f); }
  g.computeVertexNormals(); return g;
}
function brockenListe(V, sm, gel, frei) {
  const r = zufall(4711), L = [], dazu = (x, z, s) => { if (frei(x, z)) L.push([x, z, s, r() * 6.283, r()]); };
  for (const [x, z, rad] of V.erdwerke?.krater ?? []) { const n = Math.round(rad * rad * 0.9); for (let i = 0; i < n; i++) { const a = r() * 6.283, d = rad * (0.95 + 0.9 * Math.pow(r(), 1.6)); dazu(x + Math.cos(a) * d, z + Math.sin(a) * d, 0.1 + 0.4 * Math.pow(r(), 1.8) * Math.min(1.4, rad / 4)); } }
  for (const l of V.spuren ?? []) for (let i = 0; i + 1 < l.length; i++) { const [ax, az] = l[i], [bx, bz] = l[i + 1], Ls = Math.hypot(bx - ax, bz - az) || 1, nx = -(bz - az) / Ls, nz = (bx - ax) / Ls;
    for (let k = 0; k < 3; k++) { const t = r(), q = (r() < 0.5 ? -1 : 1) * (2.1 + r() * 1.3); dazu(ax + (bx - ax) * t + nx * q, az + (bz - az) * t + nz * q, 0.09 + 0.22 * Math.pow(r(), 2)); } }
  for (const l of V.erdwerke?.linien ?? []) { const pg = l.art === 'panzergraben', dichte = pg ? 1.4 : l.art === 'panzerloch' ? 1.2 : 0.35;
    for (let i = 0; i + 1 < l.p.length; i++) { const [ax, az] = l.p[i], [bx, bz] = l.p[i + 1], Ls = Math.hypot(bx - ax, bz - az) || 1, nx = -(bz - az) / Ls, nz = (bx - ax) / Ls, n = Math.round(Ls * dichte);
      for (let k = 0; k < n; k++) { const t = r(), q = (r() < 0.5 ? -1 : 1) * ((pg ? 4 : 1.6) + r() * (pg ? 4 : 2)); dazu(ax + (bx - ax) * t + nx * q, az + (bz - az) * t + nz * q, 0.08 + (pg ? 0.32 : 0.18) * Math.pow(r(), 2)); } } }
  // Streu im aufgerissenen Boden
  if (sm) for (let k = 0; k < 5000; k++) { const x = sm.ox + r() * sm.R * (sm.N - 1), z = sm.oz + r() * sm.R * (sm.N - 1); if (sm.an(x, z)[0] > 0.6) dazu(x, z, 0.08 + 0.2 * Math.pow(r(), 2)); }
  return L;
}

// Staub: weiche Schwaden knapp über dem Boden, langsam treibend
function staubTextur() {
  const N = 64, c = document.createElement('canvas'); c.width = c.height = N; const g = c.getContext('2d'), gr = g.createRadialGradient(N / 2, N / 2, 0, N / 2, N / 2, N / 2);
  gr.addColorStop(0, 'rgba(150,132,108,0.55)'); gr.addColorStop(0.5, 'rgba(150,132,108,0.22)'); gr.addColorStop(1, 'rgba(150,132,108,0)'); g.fillStyle = gr; g.fillRect(0, 0, N, N);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return t;
}
function staubPunkte(sm, H, frei, anzahl) {
  const r = zufall(99), pos = [], ph = [];
  for (let k = 0; k < anzahl * 20 && pos.length < anzahl * 3; k++) { const x = sm.ox + r() * sm.R * (sm.N - 1), z = sm.oz + r() * sm.R * (sm.N - 1), [m, w] = sm.an(x, z); if (m < 0.5 || w > 0.5 || !frei(x, z)) continue; pos.push(x, H(x, z) + 0.6 + r() * 1.4, z); ph.push(r() * 100); }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('aPh', new THREE.Float32BufferAttribute(ph, 1)); g.computeBoundingSphere();
  const zeit = { value: 0 }, mat = new THREE.PointsMaterial({ map: staubTextur(), size: 9, sizeAttenuation: true, transparent: true, depthWrite: false, opacity: 0.32 });
  mat.onBeforeCompile = sh => { sh.uniforms.uZeit = zeit;
    sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nattribute float aPh; uniform float uZeit;')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\n float tz = uZeit * 0.05 + aPh; transformed.x += sin(tz) * 6.0 + uZeit * 0.4 - floor((uZeit * 0.4 + 15.0) / 30.0) * 30.0; transformed.z += cos(tz * 0.7) * 6.0; transformed.y += sin(tz * 1.3) * 0.4;'); };
  mat.customProgramCacheKey = () => 'staub';
  const p = new THREE.Points(g, mat); p.name = 'staub'; p.frustumCulled = false; p.onBeforeRender = () => { zeit.value = performance.now() / 1000; }; return p;
}

// 19.12. Gregors Frontbild (Nebel über dem Feld): große, sehr blasse Dunstschwaden 2–5 m über dem aufgerissenen Boden, zur Kamera gedrehte Flächen,
// die nah (unter ~25 m) ausblenden – so steht man nie in einer sichtbaren Fläche
// 20.12. Schleier ab 220 m ausgeblendet: viele hintereinander ergaben auf Ultra ein helles Band am Horizont
function dunstNetz(sm, H, anzahl) {
  const r = zufall(321), L = [];
  for (let k = 0; k < anzahl * 40 && L.length < anzahl; k++) { const x = sm.ox + r() * sm.R * (sm.N - 1), z = sm.oz + r() * sm.R * (sm.N - 1); if (sm.an(x, z)[0] < 0.35) continue; L.push([x, H(x, z) + 2 + r() * 3, z, 28 + r() * 30]); }
  if (!L.length) return null;
  const mat = new THREE.MeshBasicMaterial({ map: staubTextur(), color: 0xa29e96, transparent: true, opacity: 0.2, depthWrite: false });   // 20.12. Gregor: dunkler (helles Band am Horizont)
  mat.onBeforeCompile = sh => {
    sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nvarying float vDunst;').replace('#include <project_vertex>', `vec4 mvPosition = modelViewMatrix * instanceMatrix * vec4(0.0, 0.0, 0.0, 1.0);
 mvPosition.xy += position.xy * length(instanceMatrix[0].xyz);
 vDunst = smoothstep(6.0, 30.0, -mvPosition.z) * (1.0 - smoothstep(220.0, 420.0, -mvPosition.z));
 gl_Position = projectionMatrix * mvPosition;`);
    sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\nvarying float vDunst;').replace('#include <map_fragment>', '#include <map_fragment>\n diffuseColor.a *= vDunst;');
  };
  mat.customProgramCacheKey = () => 'dunst';
  const im = new THREE.InstancedMesh(new THREE.PlaneGeometry(1, 1), mat, L.length), M = new THREE.Matrix4(), q = new THREE.Quaternion(), v = new THREE.Vector3(), sk = new THREE.Vector3();
  L.forEach(([x, y, z, g], i) => im.setMatrixAt(i, M.compose(v.set(x, y, z), q, sk.set(g, g * 0.45, g))));
  im.frustumCulled = false; im.renderOrder = 2; im.name = 'dunst'; return im;
}

export function schlammZeichnen(scene, daten, stufe = 'mittel') {
  const V = daten.vtg, sm = daten.schlamm, gel = daten.gelaende; schlammTexturSetzen(sm); if (sm && daten.felder) { schlammAtlasLaden(stufe); feldBodenSetzen(daten.felder, sm); } if (!V || !sm || !gel) return null;
  schlammAtlasLaden(stufe);
  { const ew = gel.erdwerke, nh = netzHoehe(gel), wk = new Map((ew?.T?.krater ?? []).filter(k => k.wasser).map(k => [Math.round(k.x * 10) + ',' + Math.round(k.z * 10), k]));
    trichterGitterSetzen(V.krater ?? V.erdwerke?.krater, daten.meta ?? gel.meta, ([x, z]) => { const k = wk.get(Math.round(x * 10) + ',' + Math.round(z * 10)); return k ? ew.flaeche(k.x, k.z, nh(k.x, k.z)).h + k.t * 0.35 : null; }); }
  const t0 = performance.now(), gruppe = new THREE.Group(); gruppe.name = 'schlamm';
  const ew = gel.erdwerke, frei = (x, z) => !(ew?.drin?.(x, z)), netz = netzHoehe(gel);
  const H = (x, z) => { const h = gel.hoeheAn(x, z); return Math.abs(h - gel.terrainAn(x, z)) > 0.02 ? h : netz(x, z); };   // Höhe wie gezeichnet: Erdwerk-Netz oder Dreiecke des Geländenetzes
  const spuren = spurNetz(V.spuren ?? [], H, frei); if (spuren) gruppe.add(spuren);
  // Brocken nach Feldern
  const geo = brockenGeo(), mat = texturieren(new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.95, metalness: 0 }), SP.fels, 0.6, 0.95),   // 20.12. Gregor (Trümmer „auf der Unterseite schöner als auf der Oberseite“): Felstextur statt glatter Farbe (client/sperrbild.mjs)
    felder = new Map(), r = zufall(5);
  for (const b of brockenListe(V, sm, gel, frei)) { const k = Math.floor(b[0] / FELD) * 1000 + Math.floor(b[1] / FELD); (felder.get(k) ?? felder.set(k, []).get(k)).push(b); }
  const O = new THREE.Object3D(), c = new THREE.Color(); let n = 0;
  for (const liste of felder.values()) {
    const im = new THREE.InstancedMesh(geo, mat, liste.length);
    liste.forEach(([x, z, s, w, f], i) => { O.position.set(x, H(x, z) - s * 0.1, z); O.rotation.set((f - 0.5) * 0.8, w, (r() - 0.5) * 0.8); O.scale.set(s * (0.8 + 0.5 * f), s, s * (1.2 - 0.4 * f)); O.updateMatrix(); im.setMatrixAt(i, O.matrix);
      const nass = sm.an(x, z)[1]; c.setRGB(0.33 + 0.12 * f, 0.29 + 0.1 * f, 0.25 + 0.08 * f, THREE.SRGBColorSpace).multiplyScalar(1 - 0.55 * nass); im.setColorAt(i, c); });
    im.receiveShadow = true; im.castShadow = stufe === 'ultra'; im.computeBoundingSphere(); im.name = 'erdbrocken'; gruppe.add(im); n += liste.length;
  }
  const staub = stufe === 'niedrig' ? null : staubPunkte(sm, H, frei, stufe === 'ultra' ? 260 : 140); if (staub) gruppe.add(staub);
  const dunst = stufe === 'niedrig' ? null : dunstNetz(sm, H, stufe === 'ultra' ? 110 : 55); if (dunst) gruppe.add(dunst);
  scene.add(gruppe);
  console.log(`[schlamm] Spuren ${V.spuren?.length ?? 0}, Brocken ${n}, Staub ${staub ? staub.geometry.attributes.position.count : 0}, ${Math.round(performance.now() - t0)} ms`);
  return { gruppe };
}

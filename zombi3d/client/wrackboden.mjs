// 20.12. Gregor (Bild: ausgebrannter Panzer auf sattgrüner Wiese; Vorbilder Stern-Fotostrecke, Ukraine-Fotos): „viel zu wenig Schmutz, kleine Trümmer und aufgewühlte Erde“.
// Um jedes ausgebrannte Militärfahrzeug: 1) aufgewühlte Erde (ambientCG-Bodentexturen aus dem Schlamm-Atlas, nach Weltlage gekachelt), Asche unter der Wanne, verbrannte Erde,
// versengter gelbbrauner Rand; Gras und Büsche darin weg (client/pflanzen.mjs). 2) Ketten- bzw. Radfurchen, wo das Fahrzeug herkam. 3) ein bis drei kleine Einschlagkrater.
// 4) Kleinteile als Instanzen: Erdbrocken (auch oben auf der Wanne), Kettenglieder, Panzerkacheln, Schrott, Hülsenreste, Drähte, ein Kanister. Ergänzt client/wrackschaden.mjs
// (Löcher, abgerollte Kette, Laufrollen, Blechteile). Nur Darstellung, für alle gleich (aus der Fahrzeugnummer), keine Kollision.
import * as THREE from 'three';
import { hash01 } from '../gemeinsam/front.mjs';
import { FAHRZEUGE, FAHRKLASSE } from '../gemeinsam/fahrzeuge.mjs';
import { netzHoehe } from './graben.mjs';
import { kraterBild } from './truemmer.mjs';
import { FAHRWERK_WRACK } from './wrackschaden.mjs';
import { SPAREN } from './sparen.mjs';
import { texturieren, FELD as SP } from './sperrbild.mjs';   // 20.12. P4: Fels und Rost (Gregor: „die Steine brauchen auch Texturen“)

export const WB = Object.freeze({ max: 32, ueber: 0.05, kachel: 2.4 });
// welche Wracks: Ketten- und Militärfahrzeuge (Ziele der Seite N, Panzer, Unimog, Skyranger)
export const wrackbodenFuer = art => { const F = FAHRZEUGE[art]; return !!F && (!!F.ziel || FAHRKLASSE[art] === 'panzer' || art === 'unimog' || art === 'skyranger'); };
const kettenFz = art => FAHRWERK_WRACK[art]?.ab !== undefined;

// ---- Masken (Canvas, 256 px): R Asche, G verbrannte Erde, B versengter Rand, A Deckkraft ----
function maske(saat, art) {
  const N = 256, c = document.createElement('canvas'); c.width = c.height = N; const g = c.getContext('2d'); let z = saat; const r = () => (z = (z * 16807) % 2147483647) / 2147483647;
  const kanal = zeichnen => { g.clearRect(0, 0, N, N); g.fillStyle = '#000'; g.fillRect(0, 0, N, N); zeichnen(); return g.getImageData(0, 0, N, N).data.slice(); };
  const fleck = (x, y, rx, ry, a) => { g.save(); g.translate(x, y); g.scale(1, ry / rx); const v = g.createRadialGradient(0, 0, 0, 0, 0, rx); v.addColorStop(0, `rgba(255,255,255,${a})`); v.addColorStop(1, 'rgba(255,255,255,0)'); g.fillStyle = v; g.beginPath(); g.arc(0, 0, rx, 0, 7); g.fill(); g.restore(); };
  const rand = (rad, zack, n = 90) => { const ph = [r() * 7, r() * 7, r() * 7]; g.beginPath(); for (let i = 0; i <= n; i++) { const w = i / n * 6.2832, d = rad * (1 + zack * (0.5 * Math.sin(w * 3 + ph[0]) + 0.3 * Math.sin(w * 7 + ph[1]) + 0.4 * (r() - 0.5) * (1 + Math.sin(w * 13 + ph[2])))); const x = N / 2 + Math.cos(w) * d, y = N / 2 + Math.sin(w) * d; i ? g.lineTo(x, y) : g.moveTo(x, y); } g.closePath(); };
  const H = N / 2;
  const A = kanal(() => {   // Deckkraft: ausgefranster Fleck, außen Spritzer und Schollen
    g.filter = 'blur(6px)'; rand(H * 0.8, 0.09); g.fillStyle = '#fff'; g.fill(); g.filter = 'none';
    for (let i = 0; i < 46; i++) { const w = r() * 6.283, d = H * (0.72 + r() * 0.24); fleck(H + Math.cos(w) * d, H + Math.sin(w) * d, 3 + r() * 9, 3 + r() * 7, 0.6 + r() * 0.4); }
  });
  const R = kanal(() => {   // Asche: hell, unter der Wanne längs gestreckt, wolkig
    for (let i = 0; i < 34; i++) { const x = H + (r() - 0.5) * H * 0.5, y = H + (r() - 0.5) * H * 0.85; fleck(x, y, 8 + r() * 20, 8 + r() * 26, 0.25 + r() * 0.4); }
    fleck(H, H, H * 0.26, H * 0.42, 0.55);
  });
  const G = kanal(() => {   // verbrannte Erde: um die Asche, fleckig
    for (let i = 0; i < 70; i++) { const w = r() * 6.283, d = Math.sqrt(r()) * H * 0.66; fleck(H + Math.cos(w) * d * 0.85, H + Math.sin(w) * d, 12 + r() * 26, 12 + r() * 26, 0.3 + r() * 0.45); }
  });
  const B = kanal(() => {   // versengter Rand: Ring außen, innen frei (dort ist Erde)
    g.filter = 'blur(8px)'; rand(H * 0.93, 0.07); g.fillStyle = '#fff'; g.fill(); g.globalCompositeOperation = 'destination-out'; rand(H * 0.76, 0.08); g.fill(); g.globalCompositeOperation = 'source-over'; g.filter = 'none';
  });
  const d = new Uint8Array(N * N * 4);
  for (let i = 0; i < N * N; i++) { d[i * 4] = R[i * 4]; d[i * 4 + 1] = G[i * 4]; d[i * 4 + 2] = B[i * 4]; d[i * 4 + 3] = Math.max(A[i * 4], B[i * 4]); }
  for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) if (x < 2 || y < 2 || x > N - 3 || y > N - 3) d[(y * N + x) * 4 + 3] = 0;   // Rand ganz durchsichtig
  const t = new THREE.DataTexture(d, N, N, THREE.RGBAFormat); t.generateMipmaps = true; t.minFilter = THREE.LinearMipmapLinearFilter; t.magFilter = THREE.LinearFilter; t.needsUpdate = true; return t;
}
// Furchen: zwei (Kette) bzw. zwei schmale (Räder) Bänder längs, Stollen quer; v = 0 am Fahrzeug, 1 am Ende (verblasst)
function furchenMaske(kette) {
  const W = 64, H = 512, d = new Uint8Array(W * H * 4);
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
    const u = x / (W - 1), v = y / (H - 1), band = Math.min(Math.abs(u - 0.16), Math.abs(u - 0.84)), b = kette ? 0.13 : 0.07;
    const in_ = Math.max(0, 1 - Math.max(0, band - b) / 0.03), stollen = kette ? 0.5 + 0.5 * Math.sign(Math.sin(v * H * 0.55)) : 0.6, ende = Math.min(1, (1 - v) * 3.5) * Math.min(1, v * 25 + 0.6);
    const i = (y * W + x) * 4; d[i] = 0; d[i + 1] = Math.round(255 * in_ * (0.55 + 0.45 * stollen)); d[i + 2] = Math.round(255 * Math.max(0, 1 - band / 0.3) * 0.35); d[i + 3] = Math.round(255 * Math.min(1, in_ * 0.95 + Math.max(0, 0.3 - band) * 0.9) * ende);
  }
  const t = new THREE.DataTexture(d, W, H, THREE.RGBAFormat); t.generateMipmaps = true; t.minFilter = THREE.LinearMipmapLinearFilter; t.magFilter = THREE.LinearFilter; t.needsUpdate = true; return t;
}

// ---- Bodenstoff: Erde aus dem Atlas (Viertel: a nasser Schlamm, b rissige Erde, c klumpige Erde, d verbrannte Erde; je 2,4 m) nach Weltlage ----
const atlas = { c: null, n: null };
function atlasLaden() {
  if (atlas.c) return; const l = new THREE.TextureLoader(), k = SPAREN ? '_k' : '';
  atlas.c = l.load(`welt/texturen/schlamm_c${k}.webp`); atlas.c.colorSpace = THREE.SRGBColorSpace; atlas.c.anisotropy = 4;
  atlas.n = l.load(`welt/texturen/schlamm_n${k}.webp`); atlas.n.anisotropy = 4;
}
function bodenStoff(maskeTex) {
  atlasLaden();
  const m = new THREE.MeshStandardMaterial({ map: maskeTex, transparent: true, depthWrite: false, roughness: 0.97, metalness: 0, polygonOffset: true, polygonOffsetFactor: -3, polygonOffsetUnits: -3 });
  m.onBeforeCompile = s => {
    s.uniforms.uWbAt = { value: atlas.c }; s.uniforms.uWbN = { value: atlas.n };
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nvarying vec2 vWbW;').replace('#include <worldpos_vertex>', '#include <worldpos_vertex>\nvWbW = (modelMatrix * vec4(transformed, 1.0)).xz;');
    s.fragmentShader = s.fragmentShader.replace('#include <common>', `#include <common>
uniform sampler2D uWbAt; uniform sampler2D uWbN; varying vec2 vWbW; vec2 wbNt = vec2(0.0);
float wbH(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
float wbR(vec2 p) { vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f); return mix(mix(wbH(i), wbH(i + vec2(1, 0)), f.x), mix(wbH(i + vec2(0, 1)), wbH(i + vec2(1, 1)), f.x), f.y); }`)
      .replace('#include <map_fragment>', `
 vec4 wbM = texture2D(map, vMapUv);
 vec2 P = vWbW / ${WB.kachel.toFixed(1)}, gx = dFdx(P) * 0.488, gy = dFdy(P) * 0.488, f = fract(P);
 vec3 ns = textureGrad(uWbAt, vec2(0.0, 0.5) + 0.006 + f * 0.488, gx, gy).rgb, kl = textureGrad(uWbAt, vec2(0.0, 0.0) + 0.006 + f * 0.488, gx, gy).rgb, ri = textureGrad(uWbAt, vec2(0.5, 0.5) + 0.006 + f * 0.488, gx, gy).rgb, br = textureGrad(uWbAt, vec2(0.5, 0.0) + 0.006 + f * 0.488, gx, gy).rgb;
 vec3 nk = textureGrad(uWbN, vec2(0.0, 0.0) + 0.006 + f * 0.488, gx, gy).rgb * 2.0 - 1.0, nb = textureGrad(uWbN, vec2(0.5, 0.0) + 0.006 + f * 0.488, gx, gy).rgb * 2.0 - 1.0;
 float n1 = wbR(vWbW * 0.45), n2 = wbR(vWbW * 1.7 + 3.0);
 // aufgewühlte Erde: dunkel, braun, feucht (Gregors Vorbilder), Flecken nassen Schlamms
 vec3 erde = mix(kl, ri, smoothstep(0.6, 0.85, n1) * 0.5);
 erde = mix(erde, ns, smoothstep(0.35, 0.7, wbR(vWbW * 0.3 + 7.0)) * 0.7);
 erde = mix(vec3(dot(erde, vec3(0.3, 0.59, 0.11))), erde, 1.2) * vec3(0.62, 0.55, 0.46) * (0.55 + 0.4 * n2);
 vec3 col = mix(erde, br * 0.45, wbM.g * 0.9);
 vec3 asche = vec3(0.19, 0.185, 0.175) * (0.55 + 0.7 * wbR(vWbW * 2.3)) * (0.8 + 0.4 * dot(br, vec3(0.33)) / 0.12);
 col = mix(col, asche, smoothstep(0.2, 0.8, wbM.r) * 0.8 * smoothstep(0.25, 0.6, wbR(vWbW * 0.9 + 2.0) + 0.3));
 vec3 versengt = vec3(0.075, 0.058, 0.028) * (0.75 + 0.5 * n2);
 col = mix(col, versengt, wbM.b);
 diffuseColor.rgb = col;
 diffuseColor.a *= wbM.a * mix(1.0, 0.6, wbM.b);
 wbNt = mix(nk.xy, nb.xy, wbM.g) * (1.0 - wbM.b) * (1.0 - 0.6 * wbM.r) * 2.4;`)
      .replace('#include <normal_fragment_maps>', `#include <normal_fragment_maps>
 if (wbNt.x != 0.0 || wbNt.y != 0.0) { vec3 wn = (vec4(normal, 0.0) * viewMatrix).xyz; wn = normalize(wn + vec3(wbNt.x, 0.0, -wbNt.y)); normal = normalize((viewMatrix * vec4(wn, 0.0)).xyz); }`);
  };
  m.customProgramCacheKey = () => 'wrackboden';
  return m;
}

// ---- Kleinteile: je Art ein InstancedMesh für alle Wracks (Block je Wrackplatz) ----
// Dreiecke nach oben drehen (Normale +y), damit Licht und Rückseitenschnitt stimmen
function nachOben(g) { g.computeVertexNormals(); if (g.attributes.normal.getY(0) >= 0) return g; const i = g.index.array; for (let k = 0; k < i.length; k += 3) { const t = i[k + 1]; i[k + 1] = i[k + 2]; i[k + 2] = t; } g.index.needsUpdate = true; g.computeVertexNormals(); return g; }
const sRGB = (r, g, b) => new THREE.Color().setRGB(r / 255, g / 255, b / 255, THREE.SRGBColorSpace);
function teilArten() {
  const brocken = new THREE.DodecahedronGeometry(1, 0); brocken.scale(1, 0.62, 1);
  const glied = new THREE.BoxGeometry(0.62, 0.045, 0.17), kachel = new THREE.BoxGeometry(0.42, 0.05, 0.3), schrott = new THREE.TetrahedronGeometry(0.16, 0), splitter = new THREE.BoxGeometry(0.3, 0.012, 0.12);
  const huelse = new THREE.CylinderGeometry(0.07, 0.075, 0.2, 7), draht = new THREE.CylinderGeometry(0.008, 0.008, 1, 4), kanister = new THREE.BoxGeometry(0.17, 0.47, 0.35);
  const mat = (r, m = 0.05) => new THREE.MeshStandardMaterial({ roughness: r, metalness: m });
  return {
    brocken: { geo: brocken, mat: texturieren(mat(1), SP.fels, 0.5, 0.9), n: 130, farbe: k => sRGB(58 + 24 * k, 45 + 18 * k, 32 + 12 * k) },
    glied: { geo: glied, mat: texturieren(mat(0.8, 0.3), SP.rost, 0.5, 0.6), n: 9, farbe: k => sRGB(48 + 30 * k, 38 + 16 * k, 30 + 8 * k) },
    kachel: { geo: kachel, mat: texturieren(mat(0.85, 0.2), SP.rost, 0.7, 0.5), n: 8, farbe: k => (k < 0.6 ? sRGB(52 + 16 * k, 54 + 12 * k, 40) : sRGB(66 + 18 * k, 44 + 8 * k, 32)) },
    schrott: { geo: schrott, mat: texturieren(mat(0.85, 0.3), SP.rost, 0.4, 0.8), n: 16, farbe: k => sRGB(40 + 70 * k, 30 + 30 * k, 22 + 12 * k) },
    splitter: { geo: splitter, mat: mat(0.7, 0.4), n: 14, farbe: k => sRGB(30 + 40 * k, 28 + 26 * k, 24 + 16 * k) },
    huelse: { geo: huelse, mat: mat(0.6, 0.5), n: 6, farbe: k => sRGB(84 + 40 * k, 66 + 26 * k, 34 + 10 * k) },
    draht: { geo: draht, mat: mat(0.7, 0.4), n: 5, farbe: k => sRGB(36 + 20 * k, 32 + 14 * k, 28 + 8 * k) },
    kanister: { geo: kanister, mat: mat(0.75, 0.15), n: 1, farbe: k => sRGB(62 + 12 * k, 64 + 8 * k, 44) },
  };
}

// Höhenkarte einer Wanne von oben, im Rahmen des Wracks (x quer, z längs, Meter): Felder von 6 cm, je Feld die höchste Fläche über der Feldmitte. Einmal je Fahrzeugart.
const FELD = 0.06;
export function wannenKarte(o) {
  const rahmen = o.innen.parent, inv = rahmen.matrixWorld.clone().invert(), M = new THREE.Matrix4(), ohne = new Set([o.turm, o.rohr].filter(Boolean)), F = FAHRZEUGE[o.art], nx = Math.ceil((F.b + 1) / FELD), nz = Math.ceil(((F.kl ?? F.l) + 2) / FELD), z0 = (F.kv ?? 0) - nz * FELD / 2, x0 = -nx * FELD / 2, H = new Float32Array(nx * nz).fill(-1e9);
  const lauf = m => {
    if (!m.visible || ohne.has(m)) return;
    if (m.isMesh && !m.isInstancedMesh && !m.isSkinnedMesh && m.geometry.attributes.position && !/russ|wrackteile/.test(m.name)) {
      const e = M.multiplyMatrices(inv, m.matrixWorld).elements, P = m.geometry.attributes.position, ix = m.geometry.index, n = ix ? ix.count : P.count, v = new Float32Array(P.count * 3);
      for (let i = 0; i < P.count; i++) { const x = P.getX(i), y = P.getY(i), z = P.getZ(i); v[i * 3] = e[0] * x + e[4] * y + e[8] * z + e[12]; v[i * 3 + 1] = e[1] * x + e[5] * y + e[9] * z + e[13]; v[i * 3 + 2] = e[2] * x + e[6] * y + e[10] * z + e[14]; }
      for (let t = 0; t + 2 < n; t += 3) {
        const a = (ix ? ix.getX(t) : t) * 3, b = (ix ? ix.getX(t + 1) : t + 1) * 3, c = (ix ? ix.getX(t + 2) : t + 2) * 3, ax = v[a], az = v[a + 2], bx = v[b], bz = v[b + 2], cx = v[c], cz = v[c + 2], d = (bz - cz) * (ax - cx) + (cx - bx) * (az - cz); if (Math.abs(d) < 1e-9) continue;
        const i0 = Math.max(0, Math.ceil((Math.min(ax, bx, cx) - x0) / FELD - 0.5)), i1 = Math.min(nx - 1, Math.floor((Math.max(ax, bx, cx) - x0) / FELD - 0.5)), k0 = Math.max(0, Math.ceil((Math.min(az, bz, cz) - z0) / FELD - 0.5)), k1 = Math.min(nz - 1, Math.floor((Math.max(az, bz, cz) - z0) / FELD - 0.5));
        for (let k = k0; k <= k1; k++) for (let i = i0; i <= i1; i++) {
          const x = x0 + (i + 0.5) * FELD, z = z0 + (k + 0.5) * FELD, u = ((bz - cz) * (x - cx) + (cx - bx) * (z - cz)) / d, w = ((cz - az) * (x - cx) + (ax - cx) * (z - cz)) / d; if (u < 0 || w < 0 || u + w > 1) continue;
          const y = u * v[a + 1] + w * v[b + 1] + (1 - u - w) * v[c + 1]; if (y > H[k * nx + i]) H[k * nx + i] = y;
        }
      }
    }
    for (const k of m.children) lauf(k);
  };
  lauf(o.klon); const I = x => Math.floor((x - x0) / FELD), K = z => Math.floor((z - z0) / FELD);
  return { hoehe(x, z) { const i = I(x), k = K(z); if (i < 0 || k < 0 || i >= nx || k >= nz) return null; const y = H[k * nx + i]; return y < -1e8 ? null : y; }, mitteX: x => x0 + (I(x) + 0.5) * FELD, mitteZ: z => z0 + (K(z) + 0.5) * FELD };
}

export class WrackBoden {
  constructor(scene, gelaende) {
    this.scene = scene; this.gel = gelaende; this.h = null; this.wracks = new Map(); this.frei = [...Array(WB.max).keys()]; this.pflanzen = null; this.wartend = new Map(); this.pruefT = 0;
    this.gruppe = new THREE.Group(); this.gruppe.name = 'wrackboden'; scene.add(this.gruppe);
    this.stoffe = null; this.teile = null;
  }
  vorbereiten() {
    if (this.stoffe) return;
    { const g = this.gel, n = netzHoehe(g); this.h = (x, z) => { const h = g.hoeheAn(x, z); return Math.abs(h - g.terrainAn(x, z)) > 0.02 ? h : n(x, z); }; }   // 20.12. Gregor „schwebende Trümmerteile“: auf Gräben, Wällen und Trichtern die echte Höhe
    this.stoffe = { boden: [bodenStoff(maske(4711, 0)), bodenStoff(maske(1234, 1))], kette: bodenStoff(furchenMaske(true)), rad: bodenStoff(furchenMaske(false)),
      krater: new THREE.MeshLambertMaterial({ map: kraterBild(), transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -4, polygonOffsetUnits: -4 }) };
    this.teile = teilArten();
    const leer = new THREE.Matrix4().makeScale(0, 0, 0);
    for (const [name, t] of Object.entries(this.teile)) {
      const n = SPAREN ? Math.ceil(t.n / 2) : t.n; t.je = n; t.im = new THREE.InstancedMesh(t.geo, t.mat, n * WB.max); t.im.name = 'wrackboden_' + name;
      for (let i = 0; i < n * WB.max; i++) { t.im.setMatrixAt(i, leer); t.im.setColorAt(i, new THREE.Color(0)); }
      t.im.castShadow = name !== 'draht' && name !== 'splitter'; t.im.receiveShadow = true; t.im.frustumCulled = false; this.gruppe.add(t.im);
    }
  }
  // Gras und Büsche: im Erdfleck weg (client/pflanzen.mjs entfernen); bei jeder Änderung neu prüfen lassen
  pflanzenSetzen(p) { this.pflanzen = p; p?.entfernen?.((x, z) => this.sperrt(x, z)); }
  // innen ganz frei, zum Rand hin immer weniger ausgespart (kein harter Rand); Furchen frei
  sperrt(x, z) {
    for (const w of this.wracks.values()) {
      const dx = x - w.x, dz = z - w.z; if (dx * dx + dz * dz > w.r2) continue;
      const l = dx * w.ux + dz * w.uz, q = dx * w.uz - dz * w.ux, r = Math.sqrt((l / w.L) ** 2 + (q / w.B) ** 2);
      if (r < 0.72 || (r < 0.95 && hash01(Math.round(x * 4), Math.round(z * 4), 77) > (r - 0.72) / 0.23)) return true;
      for (const [kx, kz, kr] of w.krater) if ((x - kx) ** 2 + (z - kz) ** 2 < kr * kr * 0.8) return true;
      for (let i = 0; i + 1 < w.spur.length; i++) { const [ax, az] = w.spur[i], [bx, bz] = w.spur[i + 1], ex = bx - ax, ez = bz - az, t = Math.max(0, Math.min(1, ((x - ax) * ex + (z - az) * ez) / (ex * ex + ez * ez))); if (Math.hypot(x - ax - ex * t, z - az - ez * t) < w.spurB * (1 - 0.4 * (i / w.spur.length))) return true; }
    }
    return false;
  }
  // Wrack k der Art art bei (x, z), Richtung w; o = Darstellung (für Erdbrocken auf der Wanne)
  setzen(k, art, x, z, w, o = null) {
    // 20.12. Gregor („über Panzerwracks schweben Trümmer“): ändert sich das Wrack (platt gewalzt, Turm weg), werden die Brocken oben neu gesetzt
    const zustand = (o?.walze ? 'p' : '') + (o?.turm && !o.turm.visible ? 't' : '');   // Turm weg: client/turmwurf.mjs blendet ihn nur aus – der Strahl traf ihn trotzdem
    const alt = this.wracks.get(k); if (alt && Math.abs(alt.x - x) < 0.5 && Math.abs(alt.z - z) < 0.5 && alt.zustand === zustand) return; if (alt) this.entfernen(k);
    if (typeof document === 'undefined') return;
    if (!this.frei.length) { this.wartend.set(k, [art, x, z, w, o]); return; }   // 20.12. alle Plätze belegt: wartet, nachSicht tauscht mit dem entferntesten
    this.wartend.delete(k);
    this.vorbereiten();
    const F = FAHRZEUGE[art], lang = F.kl ?? F.l, mitte = F.kv ?? 0, h = (a, b = 0) => hash01(k * 7 + b, a, 5521), ux = Math.sin(w), uz = Math.cos(w);
    const cx = x + ux * mitte, cz = z + uz * mitte, L = lang * 2.1 + 7 + h(1) * 3, B = F.b * 2.8 + 6 + h(2) * 2.5, platz = this.frei.shift();
    const e = { zustand, k, platz, x: cx, z: cz, ux, uz, L: L / 2, B: B / 2, r2: (Math.max(L, B) / 2 + 40) ** 2, netze: [], spur: [], spurB: 0, krater: [] };
    const welt = (l, q) => [cx + ux * l + uz * q, cz + uz * l - ux * q];   // l längs (vorn +), q quer (rechts +)
    // 1) Erdfleck, dem Geländenetz folgend
    e.netze.push(this.flaeche(L, B, welt, this.stoffe.boden[k % 2], h(3) < 0.5));
    // 2) Furchen hinter dem Fahrzeug (wo es herkam), leicht gebogen
    { const n = 24, lf = 12 + h(4) * 22, bieg = (h(5) - 0.5) * 0.06, breit = F.b + 0.3, kette = kettenFz(art), pos = [], uv = [], idx = []; e.spurB = breit / 2 + 0.2;
      let pl = -lang / 2 + 0.8, pq = 0, dir = Math.PI;   // Mittellinie im Wrackrahmen (l längs, q quer), Richtung dir: π = nach hinten
      for (let i = 0; i <= n; i++) {
        const nl = -Math.sin(dir), nq = Math.cos(dir);
        if (i % 4 === 0) e.spur.push(welt(pl, pq));
        for (const s of [-1, 1]) { const [ax, az] = welt(pl + s * nl * breit / 2, pq + s * nq * breit / 2); pos.push(ax, this.h(ax, az) + WB.ueber + 0.01, az); uv.push(s < 0 ? 0 : 1, i / n); }
        pl += Math.cos(dir) * lf / n; pq += Math.sin(dir) * lf / n; dir += bieg;
        if (i < n) { const a = i * 2; idx.push(a, a + 2, a + 1, a + 1, a + 2, a + 3); }
      }
      const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); g.setIndex(idx); nachOben(g);
      const m = new THREE.Mesh(g, kette ? this.stoffe.kette : this.stoffe.rad); m.receiveShadow = true; m.renderOrder = 1; m.name = 'wrackfurchen'; this.gruppe.add(m); e.netze.push(m); }
    // 3) Einschlagkrater daneben
    const nk = 1 + Math.floor(h(6) * 3), krater = e.krater;
    for (let i = 0; i < nk; i++) { const a = h(7, i) * 6.283, d = Math.max(L, B) * (0.32 + h(8, i) * 0.3), [kx, kz] = welt(Math.cos(a) * d, Math.sin(a) * d * 0.8), r = 1.6 + h(9, i) * 1.8; krater.push([kx, kz, r]);
      e.netze.push(this.flaeche(r * 2.4, r * 2.4, (l, q) => [kx + l, kz + q], this.stoffe.krater, false, 0.5)   /* 20.12. Gregor: Brandfleck schwebte – vorher 8-m-Netz, jetzt 0,5 m */); }
    // 4) Kleinteile
    const T = this.teile, M = new THREE.Matrix4(), Q = new THREE.Quaternion(), E = new THREE.Euler(), S = new THREE.Vector3(), P = new THREE.Vector3();
    const legen = (art2, i, px, pz, sk, dy = 0, kipp = 0.25, yAuf = null) => {
      const t = T[art2]; if (i >= t.je) return; const j = platz * t.je + i, y = yAuf ?? this.h(px, pz);
      E.set((h(20, j) - 0.5) * kipp * 2, h(21, j) * 6.283, (h(22, j) - 0.5) * kipp * 2); Q.setFromEuler(E); S.set(sk[0], sk[1], sk[2]); P.set(px, y + dy, pz);
      t.im.setMatrixAt(j, M.compose(P, Q, S)); t.im.setColorAt(j, t.farbe(h(23, j)));
    };
    // um die Wanne verstreut: dichter nah an der Wanne, auf der Seite der Explosion mehr
    const seite = h(10) < 0.5 ? 1 : -1, ring = (i, salz, nah = 0.55, weit = 1) => { const a = h(salz, i) * 6.283, rr = nah + (weit - nah) * Math.sqrt(h(salz + 1, i)); let q = Math.sin(a) * rr * e.B; if (h(salz + 2, i) < 0.35) q = Math.abs(q) * seite; return welt(Math.cos(a) * rr * e.L * 0.9, q); };
    // Erdbrocken: 75 % am Boden (Erdfleck, Kraterränder), 25 % oben auf dem Wrack
    const nb = T.brocken.je, oben = o && !o.walze ? Math.round(nb * 0.25) : 0;   // platt gewalzt: nichts oben drauf
    for (let i = 0; i < nb - oben; i++) {
      let px, pz; if (i < krater.length * 12) { const [kx, kz, r] = krater[i % krater.length], a = h(30, i) * 6.283, d = r * (0.8 + h(31, i) * 0.6); px = kx + Math.cos(a) * d; pz = kz + Math.sin(a) * d; } else [px, pz] = ring(i, 32, 0.3, 0.95);
      const s = 0.03 + h(35, i) ** 4 * 0.17; legen('brocken', i, px, pz, [s, s, s], s * 0.25);
    }
    if (oben) this.aufWanne(o, F, mitte, oben, (i, px, y, pz) => { const s = 0.04 + h(36, i) ** 3 * 0.1; legen('brocken', nb - oben + i, px, pz, [s, s, s], s * 0.2, 0.3, y); });
    for (let i = 0; i < T.glied.je; i++) { const [px, pz] = ring(i, 40, 0.45, 0.85); legen('glied', i, px, pz, [1, 1, 1], 0.02, 0.15); }
    for (let i = 0; i < T.kachel.je; i++) { const [px, pz] = ring(i, 44, 0.45, 0.95); legen('kachel', i, px, pz, [0.7 + h(48, i) * 0.6, 1, 0.7 + h(49, i) * 0.6], 0.025, 0.35); }
    for (let i = 0; i < T.schrott.je; i++) { const [px, pz] = ring(i, 50, 0.4, 1); const s = 0.5 + h(54, i) * 1.3; legen('schrott', i, px, pz, [s, s * 0.5, s * 1.4], 0.03, 0.6); }
    for (let i = 0; i < T.splitter.je; i++) { const [px, pz] = ring(i, 56, 0.4, 1.05); const s = 0.6 + h(59, i) * 1.6; legen('splitter', i, px, pz, [s, 1, s * 0.8], 0.01, 0.2); }
    for (let i = 0; i < T.huelse.je; i++) { const [px, pz] = ring(i, 60, 0.42, 0.7); legen('huelse', i, px, pz, [1, 0.6 + h(63, i) * 0.8, 1], 0.06, 1.6); }
    for (let i = 0; i < T.draht.je; i++) { const [px, pz] = ring(i, 64, 0.45, 0.8); legen('draht', i, px, pz, [1, 0.8 + h(67, i) * 1.6, 1], 0.02, 3.1); }
    { const [px, pz] = ring(0, 70, 0.55, 0.8); legen('kanister', 0, px, pz, [1, 1, 1], 0.12, h(71) < 0.5 ? 0.1 : 3.1); }
    for (const t of Object.values(T)) { t.im.instanceMatrix.needsUpdate = true; if (t.im.instanceColor) t.im.instanceColor.needsUpdate = true; }
    e.args = [art, x, z, w, o]; this.wracks.set(k, e); this.pflanzen?.neuPruefen?.();
  }
  // Fläche L × B (längs, quer) als Netz auf dem Gelände; welt(l, q) → [x, z]; dreh: Maske gespiegelt
  flaeche(L, B, welt, stoff, dreh, schritt = 1) {
    const nl = Math.max(2, Math.ceil(L / schritt)), nq = Math.max(2, Math.ceil(B / schritt)), pos = [], uv = [], idx = [];
    for (let i = 0; i <= nl; i++) for (let j = 0; j <= nq; j++) { const l = -L / 2 + L * i / nl, q = -B / 2 + B * j / nq, [x, z] = welt(l, q); pos.push(x, this.h(x, z) + WB.ueber, z); uv.push(dreh ? 1 - j / nq : j / nq, i / nl); }
    for (let i = 0; i < nl; i++) for (let j = 0; j < nq; j++) { const a = i * (nq + 1) + j, b = a + nq + 1; idx.push(a, b, a + 1, a + 1, b, b + 1); }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); g.setIndex(idx); nachOben(g);
    const m = new THREE.Mesh(g, stoff); m.receiveShadow = true; m.renderOrder = 1; m.name = 'wrackboden_flaeche'; this.gruppe.add(m); return m;
  }
  // Erdbrocken oben auf der Wanne: Höhe aus der Höhenkarte der Fahrzeugart (wannenKarte). 24.12.: vorher je Wrack bis zu 100 Strahlen gegen alle Dreiecke – 120 ms Stillstand bei jedem Platztausch
  // (einmal je Sekunde, solange man sich zwischen vielen Wracks bewegt). Turm und Rohr zählen nie (ein wegfliegender Turm ließ die Brocken in der Luft stehen, 20.12.).
  aufWanne(o, F, mitte, n, legen) {
    o.g.updateMatrixWorld(true); const wr = o.innen.parent, K = (this.karten ??= new Map()).get(o.art) ?? wannenKarte(o); this.karten.set(o.art, K);
    const lang = F.kl ?? F.l, p = new THREE.Vector3(); let k = 0;
    for (let i = 0; i < n * 3 && k < n; i++) {
      const l = mitte + (hash01(o.k ?? 0, i, 881) - 0.5) * lang * 0.85, q = (hash01(o.k ?? 0, i, 882) - 0.5) * F.b * 0.9, y = K.hoehe(q, l);
      if (y === null) continue; p.set(K.mitteX(q), y, K.mitteZ(l)); wr.localToWorld(p); if (p.y < o.g.position.y + 0.7) continue; legen(k++, p.x, p.y, p.z);
    }
  }
  entfernen(k) {
    this.wartend.delete(k); const e = this.wracks.get(k); if (!e) return;
    for (const m of e.netze) { this.gruppe.remove(m); m.geometry.dispose(); }
    const leer = new THREE.Matrix4().makeScale(0, 0, 0);
    for (const t of Object.values(this.teile)) { for (let i = 0; i < t.je; i++) t.im.setMatrixAt(e.platz * t.je + i, leer); t.im.instanceMatrix.needsUpdate = true; }
    this.frei.push(e.platz); this.wracks.delete(k); this.pflanzen?.neuPruefen?.();
  }
  // 20.12. Gregor: „Um ausgebrannte PZH sehe ich keine verbrannte Erde usw. prüfe das bei allen Fahrzeugen.“ – im Gefecht gibt es mehr Wracks als WB.max Plätze;
  // einmal je Sekunde bekommt das nächste wartende Wrack einen freien Platz oder den des entferntesten (wenn das mindestens 40 m weiter weg liegt)
  nachSicht(auge, dt) {
    this.pruefT -= dt; if (this.pruefT > 0 || !this.wartend.size || !auge) return; this.pruefT = 1;
    let n = null, nd = Infinity; for (const [k, a] of this.wartend) { const d = Math.hypot(a[1] - auge.x, a[2] - auge.z); if (d < nd) { nd = d; n = k; } }
    if (!this.frei.length) {
      let f = null, fd = -1; for (const [k, e] of this.wracks) { const d = Math.hypot(e.args[1] - auge.x, e.args[2] - auge.z); if (d > fd) { fd = d; f = k; } }
      if (f === null || fd < nd + 40) return;
      const a = this.wracks.get(f).args; this.entfernen(f); this.wartend.set(f, a);
    }
    const a = this.wartend.get(n); this.wartend.delete(n); this.setzen(n, ...a);
  }
}

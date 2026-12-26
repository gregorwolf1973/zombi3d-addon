// 19.12. LVL2 Stufe 4: Erdwerke zeichnen (gemeinsam/erdwerke.mjs) – Gelände dort verworfen (Lochfeld als Textur-Atlas, 0,5 m je Texel, nur Kacheln mit Erdwerken),
// darin Netze, die dem Abstandsfeld folgen: Gräben als entlang der Linie gezogener Querschnitt (Bohlenwände und Lattenrost wie beim Übungsgraben),
// Panzergraben/Panzerdeckungslöcher aus Erde, Trichter als Schüsseln mit Wulst (einige mit Wasser). Netze je 250-m-Feld (Sichtprüfung je Stück).
import * as THREE from 'three';
import { netzHoehe } from './graben.mjs';
import { EW, trichterMass } from '../gemeinsam/erdwerke.mjs';   // 20.12. frische Trichter
import { grabenVerbau, verbauStuecke } from './grabenverbau.mjs';
import { schlammU, SM_DEKL, SM_FARBE, SM_RAUH, SM_NORMAL, trichterGitterSetzen, schlammAtlasLaden } from './schlammbild.mjs';   // 19.12. Schlamm auch auf Wällen, Trichtern, Grabenwänden

// ---- Lochfeld: Index (je 16-m-Kachel die Nummer im Atlas + 1) und Atlas (34×34 Texel je Kachel mit 1 Texel Rand), Wert = (g + 2) / 4
// 26.12. beides in einer Textur (Windows erlaubt nur 16 je Shader): die obersten NI Zeilen tragen den Index (zwei Bytes nebeneinander), darunter folgen die Kacheln
const KA = 16, TX = 0.5, N = KA / TX + 2, PRO_ZEILE = 64;
export const ewLochU = { uEwAn: { value: 0 }, uEwAtlas: { value: null }, uEwO: { value: new THREE.Vector4() } };
export const EW_DEKL = `uniform int uEwAn; uniform sampler2D uEwAtlas; uniform vec4 uEwO;
bool imErdwerk(vec2 p) {
  vec2 q = (p - uEwO.xy) / ${KA.toFixed(1)}; if (q.x < 0.0 || q.y < 0.0 || q.x >= uEwO.z || q.y >= uEwO.w) return false;
  ivec2 ti = ivec2(floor(q)); int idx = int(texelFetch(uEwAtlas, ivec2(ti.x * 2, ti.y), 0).r * 255.0 + 0.5) + int(texelFetch(uEwAtlas, ivec2(ti.x * 2 + 1, ti.y), 0).r * 255.0 + 0.5) * 256; if (idx == 0) return false;
  idx -= 1; vec2 basis = vec2(float(idx % ${PRO_ZEILE}), float(idx / ${PRO_ZEILE})) * ${N.toFixed(1)} + vec2(0.0, uEwO.w);
  vec2 c = (q - vec2(ti)) * ${(KA / TX).toFixed(1)} + 1.0 + 0.5;
  float g = texture(uEwAtlas, (basis + c) / vec2(textureSize(uEwAtlas, 0))).r * 4.0 - 2.0; return g < -0.03; }`;
// 26.12. flache Dinge auf der Straße (Fahrbahnlinien, Gullys, Flicken, Parkbuchten) enden am Trichterrand, statt frei über dem Loch zu schweben
export function lochAus(mat) {
  const alt = mat.onBeforeCompile, key = mat.customProgramCacheKey;
  mat.onBeforeCompile = (sh, r) => {
    alt?.call(mat, sh, r); Object.assign(sh.uniforms, ewLochU);
    sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nvarying vec2 vEwW;').replace('#include <begin_vertex>', '#include <begin_vertex>\n vEwW = (modelMatrix * vec4(transformed, 1.0)).xz;');
    sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec2 vEwW;\n' + EW_DEKL).replace('#include <clipping_planes_fragment>', '#include <clipping_planes_fragment>\n if (uEwAn > 0 && imErdwerk(vEwW)) discard;');
  };
  mat.customProgramCacheKey = () => (key ? key.call(mat) : '') + '|loch'; return mat;
}

// 20.12. als Zustand (LF), damit frische Trichter einzelne Kacheln nachtragen können; der Atlas hat Reserve und wächst bei Bedarf
const LF = { ew: null, ox: 0, oz: 0, NI: 0, nr: new Map(), zahl: 0, W: PRO_ZEILE * N, H: 0, atlas: null, ta: null };
function kachelSchreiben(a, b) {
  const { ew, ox, oz, NI } = LF; if (a < 0 || b < 0 || a >= NI || b >= NI) return false;
  let n = LF.nr.get(a * NI + b), neu = false;
  if (n === undefined) {
    n = LF.zahl++; LF.nr.set(a * NI + b, n); neu = true;
    if (NI + Math.floor(n / PRO_ZEILE) * N + N > LF.H) atlasWachsen();
    LF.atlas[b * LF.W + a * 2] = (n + 1) & 255; LF.atlas[b * LF.W + a * 2 + 1] = (n + 1) >> 8;
  }
  const bx = (n % PRO_ZEILE) * N, by = NI + Math.floor(n / PRO_ZEILE) * N, W = LF.W;
  for (let v = 0; v < N; v++) for (let u = 0; u < N; u++) {
    const x = ox + a * KA + (u - 1) * TX, z = oz + b * KA + (v - 1) * TX, g = ew.loch(x, z);
    LF.atlas[(by + v) * W + bx + u] = Math.max(0, Math.min(255, Math.round((g + 2) / 4 * 255)));
  }
  return neu;
}
function atlasWachsen() {
  const H = LF.NI + Math.max(N, (Math.ceil((LF.zahl + 1) / PRO_ZEILE) + 4) * N), a = new Uint8Array(LF.W * H).fill(255).fill(0, 0, LF.W * LF.NI); if (LF.atlas) a.set(LF.atlas.subarray(0, Math.min(LF.atlas.length, a.length)));
  LF.atlas = a; LF.H = H; LF.ta?.dispose();
  const ta = LF.ta = new THREE.DataTexture(a, LF.W, H, THREE.RedFormat); ta.magFilter = ta.minFilter = THREE.LinearFilter; ta.generateMipmaps = false; ta.needsUpdate = true; ewLochU.uEwAtlas.value = ta;
}
function lochfeld(ew, meta) {
  const ox = meta.xw ?? -meta.groesse / 2, oz = meta.zn ?? -meta.groesse / 2, NI = Math.ceil(meta.groesse / KA), kacheln = new Map();
  for (const k of ew.R.m.keys()) {   // Zellen zu 8 m → Kacheln zu 16 m (mit Nachbarn, der Rand der Felder reicht hinüber)
    const i = Math.floor(k / 65536 + 0.5), j = k - i * 65536, x = i * 8, z = j * 8;
    for (const [dx, dz] of [[0, 0], [7.9, 0], [0, 7.9], [7.9, 7.9]]) { const a = Math.floor((x + dx - ox) / KA), b = Math.floor((z + dz - oz) / KA); if (a >= 0 && b >= 0 && a < NI && b < NI) kacheln.set(a * NI + b, [a, b]); }
  }
  const liste = [...kacheln.values()];
  Object.assign(LF, { ew, ox, oz, NI, nr: new Map(), zahl: 0, atlas: null, H: 0 }); LF.ta?.dispose(); LF.ta = null;
  LF.zahl = liste.length; atlasWachsen(); LF.zahl = 0;   // Platz für alle festen Kacheln plus Reserve
  for (const [a, b] of liste) kachelSchreiben(a, b);
  ewLochU.uEwO.value.set(ox, oz, NI, NI); ewLochU.uEwAn.value = liste.length ? 1 : 0;   // ohne Erdwerke (Geretsried) bis zum ersten Trichter aus
  return liste.length;
}

// ---- Netze
const ERDE = new THREE.Color(0x5e4a33), ERDE_N = new THREE.Color(0x3e3122), GRAS = new THREE.Color(0x66683a);
function sammler() { return { pos: [], farbe: [], holz: [], tt: [], idx: [], unter: [] }; }
function material(frisch = false) {   // frisch (26.12.): Trichter der Einschläge – Erdtextur auch auf den flachen Stellen (Boden, Wall), dort war es eine glatte braune Fläche
  const mat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.96, metalness: 0 });
  mat.onBeforeCompile = sh => {
    Object.assign(sh.uniforms, schlammU);
    sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nattribute float aHolz; attribute float aT; varying float vHolz; varying float vT; varying vec3 vGW; varying vec3 vGN;')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\n vHolz = aHolz; vT = aT; vGW = (modelMatrix * vec4(transformed, 1.0)).xyz; vGN = normalize(mat3(modelMatrix) * objectNormal);');
    sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\nvarying float vHolz; varying float vT; varying vec3 vGW; varying vec3 vGN;\n' + SM_DEKL).replace('#include <roughnessmap_fragment>', '#include <roughnessmap_fragment>' + SM_RAUH + '\n { float soR = smoothstep(1.4, 1.9, vHolz) * smoothstep(0.6, 0.8, vGN.y); roughnessFactor = mix(mix(roughnessFactor, 0.88, smoothstep(0.15, 0.6, min(vHolz, 1.0) + step(1.5, vHolz))), 0.74, soR); }')   // 20.12. Sohle: feuchter Schlamm, nur leichter Glanz (0.42 spiegelte den Himmel gelb)   // 20.12. Holz/Gitter nicht als Pfütze spiegeln (wirkte weiß).replace('#include <normal_fragment_maps>', '#include <normal_fragment_maps>' + SM_NORMAL)
      .replace('#include <color_fragment>', `#include <color_fragment>
  float kr = 0.9 + 0.1 * sin(vGW.x * 3.1 + vGW.z * 2.3) * sin(vGW.x * 0.7 - vGW.z * 1.9);
  diffuseColor.rgb *= kr;
${frisch ? `  if (diffuseColor.a < 0.995) diffuseColor.a = smoothstep(0.35, 0.65, diffuseColor.a * (0.7 + 0.65 * smW(vGW.xz * 5.0) + 0.35 * smW(vGW.xz * 13.0 + 7.0)));   // auslaufender Rand: krümelig statt gleichmäßig blass
` : ''}  smYW = vGW.y;
${SM_FARBE.replaceAll('vGrW', 'vGW.xz')}
  smNt *= smoothstep(0.55, 0.9, vGN.y);
  // 20.12. Gregor („Texturen für die Wände und Übergänge“): steile Flächen (Grabenwände, Panzergraben, Trichterwände) mit echter Erdtextur aus dem Schlamm-Atlas
  // (Feld c, Poly Haven forest_ground_06 = Gregors „Kraterwand“), seitlich projiziert; zum flachen Boden hin weich ausgeblendet
  vec3 wRel = vec3(1.0);
  vec2 wq = vec2(abs(vGN.x) > abs(vGN.z) ? vGW.z : vGW.x, vGW.y * 1.15) / 2.4, wqx = dFdx(wq) * 0.488, wqy = dFdy(wq) * 0.488;
  if (uSmAtAn > 0) {
    float steil = 1.0 - smoothstep(0.45, 0.85, vGN.y);
    if (steil > 0.01) {
      vec2 wuv = vec2(0.006) + fract(wq) * 0.488;
      vec3 wtc = textureGrad(uSmAt, wuv, wqx, wqy).rgb; float wtl = dot(wtc, vec3(0.3, 0.59, 0.11));
      wRel = mix(vec3(1.0), mix(vec3(wtl), wtc, 0.6) / 0.135, steil);
      diffuseColor.rgb *= mix(vec3(1.0), wRel, 0.85);
    }
${frisch ? `    if (steil < 0.99) { vec2 fq = vGW.xz / 2.4; vec3 ft = textureGrad(uSmAt, vec2(0.006) + fract(fq) * 0.488, dFdx(fq) * 0.488, dFdy(fq) * 0.488).rgb; diffuseColor.rgb *= mix(vec3(1.0), mix(vec3(dot(ft, vec3(0.3, 0.59, 0.11))), ft, 0.12) / 0.135, 0.85 * (1.0 - steil)); }
` : ''}  }
  if (vHolz > 0.02) {
    float hAnteil = smoothstep(0.15, 0.6, min(vHolz, 1.0) + step(1.5, vHolz)), sohle = smoothstep(1.4, 1.9, vHolz);   // weicher Rand oben, Lattenrost nur auf der Sohle
    float wand = (1.0 - smoothstep(0.5, 0.75, abs(vGN.y))) * (1.0 - sohle * smoothstep(0.6, 0.8, vGN.y));
    vec3 vorher = diffuseColor.rgb;
    float bo = fract(vGW.y / 0.21), fuge = smoothstep(0.0, 0.07, bo) * smoothstep(1.0, 0.93, bo);
    float maser = 0.85 + 0.15 * sin(vGW.y * 41.0 + vT * 2.3) * sin(vT * 7.1 + floor(vGW.y / 0.21) * 1.7);
    vec3 holz = mix(vec3(0.08, 0.05, 0.03), vec3(0.30, 0.20, 0.11) * maser, fuge);
    float pf = 1.0 - smoothstep(0.035, 0.05, abs(fract(vT / 1.25) - 0.5));
    holz = mix(holz, vec3(0.17, 0.11, 0.06), pf);
    // 19.12. Gregors Frontbilder: abschnittsweise (je ~11 m) Bohlen, Rundholzpfosten mit Drahtgitter vor der Erde oder blanke Erdwand mit Wurzeln
    float wTyp = 0.9;   // 20.12. Gregor: Bohlen und Pfosten jetzt echt (client/grabenverbau.mjs) – im Shader nur noch Erde mit Wurzeln
    float wn = fract(sin(dot(floor(vec2(vT * 9.0, vGW.y * 9.0)), vec2(12.99, 78.23))) * 43758.55);
    vec3 erde = vec3(0.075, 0.055, 0.038) * (0.9 + 0.15 * wn) * (0.85 + 0.15 * sin(vGW.y * 5.0 + vT * 1.3)) * mix(vec3(1.0), wRel, 0.8);   // 20.12. echte Erdtextur dazwischen
    if (wTyp > 0.42 && wTyp < 0.78) {   // Pfosten (Ø 0,2 m alle 1,1 m, rund schattiert) mit verzinktem Gitter 10 cm
      float pp = abs(fract(vT / 1.1) - 0.5) * 1.1, pfo = 1.0 - smoothstep(0.08, 0.1, pp);
      vec2 gc = vec2(vT, vGW.y) / 0.1, gd = abs(fract(gc) - 0.5), gw = fwidth(gc);
      float draht = max(smoothstep(0.44 - gw.x, 0.44, gd.x), smoothstep(0.44 - gw.y, 0.44, gd.y));
      draht = mix(draht, 0.22, clamp(max(gw.x, gw.y) * 1.5, 0.0, 1.0));
      vec3 g = erde;   // 20.12. Gregor („undurchsichtiges Grafik-Verhau … zerrissene weiße Netze“): kein Drahtgitter mehr, nur Pfosten vor der Erdwand
      vec3 stamm = vec3(0.16, 0.1, 0.055) * maser * (0.55 + 0.45 * sqrt(max(0.0, 1.0 - pp * pp / 0.01)));
      holz = mix(g, stamm, pfo);
    } else if (wTyp >= 0.78) {   // blanke Erde, helle Wurzelfasern
      float wu = smoothstep(0.93, 0.99, fract(sin(floor(vT * 2.0) * 17.1) * 931.7)) * (1.0 - smoothstep(0.0, 0.03, abs(fract(vGW.y * 1.7 + vT * 0.4) - 0.5) - 0.02));
      holz = mix(erde, vec3(0.2, 0.16, 0.11), wu * 0.7);
    }
    // 20.12. Gregor (Bild Kampfstand): „Bodenstruktur in den Kampfständen auf nassen Acker oder Schlamm“, auch in den Gräben – statt Lattenrost
    // Feld a des Schlamm-Atlas (Poly Haven farm_soil) von oben projiziert, mit Relief; ohne Atlas (schwache Stufen) dunkle nasse Erde
    float sFl = sohle * smoothstep(0.6, 0.8, vGN.y);
    vec3 schlamm = vec3(0.05, 0.038, 0.027) * (0.85 + 0.3 * wn);
    vec2 sp = vGW.xz / 2.4, sgx = dFdx(sp) * 0.488, sgy = dFdy(sp) * 0.488, suv = vec2(0.006, 0.506) + fract(sp) * 0.488;
    if (uSmAtAn > 0 && sFl > 0.01) {
      vec3 sc = textureGrad(uSmAt, suv, sgx, sgy).rgb; float sl = dot(sc, vec3(0.3, 0.59, 0.11)), shh = textureGrad(uSmAtN, suv, sgx, sgy).b;
      schlamm = vec3(0.058, 0.044, 0.031) * mix(vec3(sl), sc, 0.55) / 0.135 * (0.6 + 0.8 * shh);
      smNt = mix(smNt, (textureGrad(uSmAtN, suv, sgx, sgy).rgb * 2.0 - 1.0).xy * 1.6, sFl);
    }
    vec3 boden = mix(vorher, schlamm, sohle);   // flache Stellen ohne Sohle (gerundete Oberkante) bleiben Erde
    diffuseColor.rgb = mix(vorher, mix(boden, holz, wand), hAnteil);
  }`);
  };
  mat.customProgramCacheKey = () => (frisch ? 'erdwerke4f' : 'erdwerke3');
  return mat;
}
// Punkt (x, z) einsetzen: Höhe aus dem Feld; außerhalb (kein Wall) knapp unter das Geländenetz, mit Wall knapp darüber
function punkt(S, ew, nh, x, z, t, holzLinie) {
  const o = nh(x, z), f = ew.flaeche(x, z, o), g = ew.loch(x, z), w = f.h - o;
  let y = f.h, holz = 0, c;
  if (g >= 0) { y = w > 0.004 ? f.h + 0.025 : o - 0.06; c = GRAS.clone().lerp(ERDE, Math.min(1, 0.55 + Math.max(0, w) * 3)); }
  else {   // 20.12. Gregor („Übergänge in den Schützengräben noch nicht gut“): Holzanteil weich nach Tiefe (0 an der Kante, 1 ab 0,35 m) statt hart 0/1 je Ecke (gezackter Rand);
    // + 2 auf der Sohle (Lattenrost nur dort – seit 0.99.322 ist die Wand oben flacher und galt sonst als Boden)
    const tief = o - f.h, ff = f.f; holz = holzLinie && ff?.s?.linie.pr.holz ? Math.min(1, Math.max(0, (tief - 0.05) / 0.3)) + (ff.g < 0 && ff.phi <= ff.pr.sohle + 0.02 ? 2 : 0) : 0;
    c = ERDE.clone().lerp(ERDE_N, Math.min(1, tief / 2)); }
  if (!Number.isFinite(y)) y = Number.isFinite(o) ? o - 0.06 : 0;
  // Rand (bis 0,35 m) bleibt im Netz: das Lochfeld ist nur auf ein paar cm genau
  S.unter.push(g >= 0.35 && w <= 0.004 ? 1 : 0); S.pos.push(x, y, z); S.farbe.push(c.r, c.g, c.b); S.holz.push(holz); S.tt.push(t);
  return S.pos.length / 3 - 1;
}
const viereck = (S, a, b, c, d) => { if (S.unter[a] && S.unter[b] && S.unter[c] && S.unter[d]) return; S.idx.push(a, d, b, b, d, c); };   // ganz unter dem Gelände: weglassen
function gitter(S, ids, nu, nv) { for (let i = 0; i + 1 < nu; i++) for (let j = 0; j + 1 < nv; j++) viereck(S, ids[i * nv + j], ids[(i + 1) * nv + j], ids[(i + 1) * nv + j + 1], ids[i * nv + j + 1]); }

// Graben entlang der Linie: Querschnitt-Stützstellen (dicht an den Wänden), Gehrung an den Knicken
function linieZiehen(S, ew, nh, L) {
  const pr = L.pr, W = Math.max(L.wall.vorn.bis, L.wall.hinten.bis) + 0.3, O = pr.oben;
  const quer = new Set([0]), so = pr.sohle;
  for (let i = 1; i <= 2; i++) quer.add(+(so * i / 2.2).toFixed(3));                          // Sohle
  for (let q = so; q <= O + 0.001; q += (O - so) / (pr.holz ? 4 : 5)) quer.add(+q.toFixed(3));   // Wand
  for (const q of [O + 0.04, O + 0.15, O + 0.3]) quer.add(+q.toFixed(3));
  for (let q = O + 0.55; q < W; q += pr.holz ? 0.35 : 0.6) quer.add(+q.toFixed(3));        // Wälle
  quer.add(W);
  const Q = [...quer].flatMap(q => (q ? [-q, q] : [0])).sort((a, b) => a - b);
  const schritt = pr.holz ? 0.25 : 0.6;
  const ende = pr.rampe ? 0 : Math.max(O + 0.3, W);   // Panzergraben/-loch: Enden rund (Kappe) mitnehmen – 20.12. bis hinter den Wall (vorher endete das Netz vor dem Wall: offene Kante in der Luft)
  const reihen = [], A = L.abschnitte, links = s => [-s.u[1], s.u[0]];   // Ziehen immer mit der linken Normalen (die zur Feindseite kippt an Knicken)
  // Winkelhalbierende an den Knicken: Reihen enden dort (keine Überfaltung an spitzen Knicken), Punkt = Schnitt der Querlinie mit der Halbierenden
  const halb = A.map((s, i) => (i + 1 < A.length ? (() => { const m = [s.u[0] + A[i + 1].u[0], s.u[1] + A[i + 1].u[1]], l = Math.hypot(...m) || 1; return [m[0] / l, m[1] / l]; })() : null));
  const reihe = (s, i, t, tt, knick = false) => {
    const n = links(s), bx = s.a[0] + s.u[0] * t, bz = s.a[1] + s.u[1] * t;
    if (knick) {   // Reihe am Knick: auf der Gehrung (Halbierende), Abstand quer gestreckt
      const m = halb[i], nm = [-m[1], m[0]], f = 1 / Math.max(0.35, nm[0] * n[0] + nm[1] * n[1]);
      reihen.push(Q.map(q => punkt(S, ew, nh, bx + nm[0] * q * f, bz + nm[1] * q * f, tt, true))); return;
    }
    const ids = Q.map(q => {
      let x = bx + n[0] * q, z = bz + n[1] * q;
      for (const [k, p] of [[i, s.b], [i - 1, s.a]]) {   // hinter der Halbierenden am Ende (k = i) bzw. am Anfang (k = i − 1)?
        const m = k >= 0 ? halb[k] : null; if (!m) continue;
        const vz = k === i ? 1 : -1, d = ((x - p[0]) * m[0] + (z - p[1]) * m[1]) * vz;
        if (d > 1e-4) { const dn = n[0] * m[0] + n[1] * m[1]; if (Math.abs(dn) > 1e-3) { const sq = ((p[0] - bx) * m[0] + (p[1] - bz) * m[1]) / dn; x = bx + n[0] * sq; z = bz + n[1] * sq; } }
      }
      return punkt(S, ew, nh, x, z, tt, true);
    });
    // 21.12. hinter einer Sandsackwand (client/grabenverbau.mjs) die Erdwand bis fast an die Oberkante ausheben: die Säcke stehen davor statt darin
    const vorn = n[0] * s.n[0] + n[1] * s.n[1] >= 0 ? 1 : -1, m = ids[Q.indexOf(0)];
    for (const v of s.sack ?? []) if (t > v.a - 0.13 && t < v.b + 0.13) Q.forEach((q, j) => {
      if (Math.sign(q) * vorn !== v.seite || Math.abs(q) < so - 0.001 || Math.abs(q) > O - 0.04) return;
      const k = ids[j]; S.pos[k * 3 + 1] = S.pos[m * 3 + 1]; S.holz[k] = S.holz[m]; for (let c = 0; c < 3; c++) S.farbe[k * 3 + c] = S.farbe[m * 3 + c];
    });
    reihen.push(ids);
  };
  A.forEach((s, i) => {
    const k = Math.max(1, Math.ceil(s.L / schritt));
    if (i === 0 && ende) for (let e = Math.ceil(ende / schritt); e > 0; e--) reihe(s, i, -e * schritt, -e * schritt);
    for (let j = i ? 1 : 0; j <= k; j++) reihe(s, i, s.L * j / k, s.t0 + s.L * j / k, j === k && i + 1 < A.length);
  });
  if (ende) { const i = A.length - 1, s = A[i]; for (let e = 1; e <= Math.ceil(ende / schritt); e++) reihe(s, i, s.L + e * schritt, L.lang + e * schritt); }
  else for (const [s, vz] of [[A[0], -1], [A.at(-1), 1]]) {   // Rampenenden: Fläche noch gut 1 m weiter (Übergang ins Gelände)
    // 20.12. Gregor („das Ende des Grabens schwebt“): der Wall läuft als runde Kappe bis W über das Ende hinaus – das Netz muss ihn ganz einschließen (vorher 1,2 m: Wall endete offen in der Luft)
    const p = vz < 0 ? s.a : s.b, n = links(s); for (let e = 1; e <= Math.ceil(W / 0.2); e++) { const r = Q.map(q => punkt(S, ew, nh, p[0] + s.u[0] * vz * e * 0.2 + n[0] * q, p[1] + s.u[1] * vz * e * 0.2 + n[1] * q, vz < 0 ? -e * 0.2 : L.lang + e * 0.2, true)); if (vz < 0) reihen.unshift(r); else reihen.push(r); }
  }
  gitter(S, reihen.flat(), reihen.length, Q.length);
}
// Kampfstand: Scheibe um die Tasche (das Grabennetz tastet sie nur grob ab)
function tascheZiehen(S, ew, nh, k) {
  const NR = 7, NS = 20, ids = [];
  for (let i = 0; i <= NR; i++) { const r = (k.r + 0.35) * i / NR; for (let j = 0; j < NS; j++) { const w = j / NS * Math.PI * 2; ids.push(i ? punkt(S, ew, nh, k.x + Math.cos(w) * r, k.z + Math.sin(w) * r, 0, true) : punkt(S, ew, nh, k.x, k.z, 0, true)); } }
  for (let i = 0; i < NR; i++) for (let j = 0; j < NS; j++) viereck(S, ids[i * NS + j], ids[i * NS + (j + 1) % NS], ids[(i + 1) * NS + (j + 1) % NS], ids[(i + 1) * NS + j]);
  // etwas über der Grabenfläche, damit die Tasche vor dem Grabennetz liegt (gleiches Feld, nur dichter)
  for (const id of ids) S.pos[id * 3 + 1] += 0.004;
}
function kraterZiehen(S, ew, nh, k) {
  const gross = k.r > 3, NB = gross ? 7 : 5, NW = gross ? 3 : 2, NS = gross ? 36 : 18, ids = [];   // 19.12. dichter für den ausgefransten Rand
  const radien = [...Array.from({ length: NB + 1 }, (_, i) => k.r * 1.03 * i / NB), ...Array.from({ length: NW }, (_, i) => k.r * (1.03 + (1.5 - 1.03) * (i + 1) / NW))];
  radien.forEach((r, i) => { for (let j = 0; j < NS; j++) { const w = (j + (i % 2) * 0.5) / NS * Math.PI * 2; ids.push(punkt(S, ew, nh, k.x + Math.cos(w) * r, k.z + Math.sin(w) * r, 0, false)); } });
  for (let i = 0; i + 1 < radien.length; i++) for (let j = 0; j < NS; j++) viereck(S, ids[i * NS + j], ids[i * NS + (j + 1) % NS], ids[(i + 1) * NS + (j + 1) % NS], ids[(i + 1) * NS + j]);
}
// Drehsinn je Erdwerk: Dreiecke ab i0 nach oben zeigen lassen (Summe der Flächennormalen y)
function ausrichten(S, i0) {
  const P = S.pos, I = S.idx; let sy = 0;
  for (let i = i0; i < I.length; i += 3) { const a = I[i] * 3, b = I[i + 1] * 3, c = I[i + 2] * 3; sy += (P[b + 2] - P[a + 2]) * (P[c] - P[a]) - (P[b] - P[a]) * (P[c + 2] - P[a + 2]); }
  if (sy < 0) for (let i = i0; i < I.length; i += 3) { const t = I[i + 1]; I[i + 1] = I[i + 2]; I[i + 2] = t; }
}
function netzAus(S, mat) {
  if (!S.idx.length) return null;
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(S.pos, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(S.farbe, 3));
  g.setAttribute('aHolz', new THREE.Float32BufferAttribute(S.holz, 1)); g.setAttribute('aT', new THREE.Float32BufferAttribute(S.tt, 1));
  g.setIndex(S.idx); g.computeVertexNormals();
  g.computeBoundingSphere();
  const m = new THREE.Mesh(g, mat); m.receiveShadow = true; m.castShadow = true; m.name = 'erdwerke'; return m;
}

// 20.12. Gregor (Testfeld): Übergang Wasser–Kraterrand echter – zum Ufer hin flach und durchsichtig (Tiefe aus dem Schüsselprofil: Wasserstand · (1 − ρ²),
// ρ = Abstand zur Mitte bezogen auf den Wellenrand), innen trüb und dunkler, Oberfläche leicht bewegt (vier kleine Wellenzüge, nur Normale)
export const WASSER_ZEIT = { value: 0 };
let wasserMat = null;
function trichterWasserMat() {
  if (wasserMat) return wasserMat;
  wasserMat = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.06, metalness: 0, transparent: true, depthWrite: false });
  wasserMat.onBeforeCompile = sh => {
    sh.uniforms.uWZeit = WASSER_ZEIT;
    sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nattribute float aTief; varying float vTief; varying vec3 vWw;')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\n vTief = aTief; vWw = (modelMatrix * vec4(position, 1.0)).xyz;');
    sh.fragmentShader = sh.fragmentShader.replace('#include <common>', `#include <common>
varying float vTief; varying vec3 vWw; uniform float uWZeit;
float twWel(vec2 q, float t) { return 0.0018 * sin(dot(q, vec2(1.3, 0.4)) * 5.0 + t * 1.6) + 0.0013 * sin(dot(q, vec2(-0.5, 1.1)) * 8.0 + t * 2.1)
  + 0.0009 * sin(dot(q, vec2(0.9, -0.8)) * 13.0 - t * 2.7) + 0.0006 * sin(dot(q, vec2(-1.2, -0.3)) * 23.0 + t * 3.9); }`)
      .replace('#include <color_fragment>', `#include <color_fragment>
 { float tief = vTief;
   diffuseColor.rgb = mix(vec3(0.045, 0.034, 0.022), vec3(0.012, 0.010, 0.008), smoothstep(0.0, 0.45, tief));
   diffuseColor.a = 0.95 * smoothstep(0.0, 0.07, tief); }`)
      .replace('#include <normal_fragment_begin>', `#include <normal_fragment_begin>
 { vec2 q = vWw.xz; float e = 0.02, t = uWZeit;
   vec3 nw = normalize(vec3(-(twWel(q + vec2(e, 0.0), t) - twWel(q - vec2(e, 0.0), t)) / (2.0 * e), 1.0, -(twWel(q + vec2(0.0, e), t) - twWel(q - vec2(0.0, e), t)) / (2.0 * e)));
   normal = normalize((viewMatrix * vec4(nw, 0.0)).xyz);
   // Himmel spiegeln (das Spiel hat keine Umgebungskarte): Nebelfarbe, nach Fresnel stärker bei flachem Blick
   float auf = clamp(dot(normalize(vViewPosition), normal), 0.0, 1.0), fr = 0.03 + 0.97 * pow(1.0 - auf, 5.0);
   #ifdef USE_FOG
     vec3 himmel = fogColor;
   #else
     vec3 himmel = vec3(0.6, 0.65, 0.7);
   #endif
   totalEmissiveRadiance += himmel * (0.06 + 0.7 * fr) * diffuseColor.a; }`);
  };
  wasserMat.customProgramCacheKey = () => 'trichterwasser';
  return wasserMat;
}

// 20.12. Gregor („Kraterwand!? Wasser???“ – graue eckige Flächen schnitten durch die Kraterwand): Die Wasserfläche war eine Kreisscheibe mit Tiefe aus dem Schüsselmodell; wo das echte Gelände
// davon abweicht (frischer Einschlag im Trichter, Nachbartrichter, Graben), stand sie als eckige Fläche in der Wand. Jetzt ein feines Netz je Trichter, Tiefe je Ecke = Wasserspiegel − echte Geländehöhe
// (ew.flaeche, enthält frische Trichter); wo das Gelände höher liegt, ist die Fläche unsichtbar (Alpha 0, weich ausgeblendet). Neu aufgebaut, wenn frische Trichter dazukommen.
function wasserBauen() {
  const { wasser, nh, ew, gruppe } = FR; if (!wasser?.length) return;
  if (FR.wasserNetz) { gruppe.remove(FR.wasserNetz); FR.wasserNetz.geometry.dispose(); FR.wasserNetz = null; }
  const NR = 14, NS = 48, pos = [], tief = [], idx = [];
  for (const k of wasser) {
    const y = ew.flaeche(k.x, k.z, nh(k.x, k.z)).h + k.t * 0.35, rW = k.r * Math.sqrt(0.35) * 1.02, v0 = pos.length / 3;
    const h = Math.abs(Math.sin(k.x * 12.9898 + k.z * 78.233) * 43758.5453) % 1, dreh = h * 6.2832, sx = 0.92 + 0.12 * h, sz = 1.04 - 0.12 * h;
    pos.push(k.x, y, k.z); tief.push(y - ew.flaeche(k.x, k.z, nh(k.x, k.z)).h);
    for (let i = 1; i <= NR; i++) for (let j = 0; j < NS; j++) {
      const w = j / NS * Math.PI * 2, f = 0.86 + 0.1 * Math.sin(3 * w + 0.7) + 0.05 * Math.sin(5 * w + 2.1) + 0.03 * Math.sin(9 * w + 4.0), rr = i / NR * f * 1.12;   // 12 % über den alten Rand: die Tiefe entscheidet
      const lx = Math.cos(w) * rr * sx * rW, lz = Math.sin(w) * rr * sz * rW, c = Math.cos(dreh), sn = Math.sin(dreh), x = k.x + lx * c + lz * sn, z = k.z - lx * sn + lz * c;
      const g = ew.flaeche(x, z, nh(x, z)).h, d = y - g, aussen = Math.max(0, (i / NR - 0.92) / 0.08);   // letzter Ring läuft auf 0 aus
      pos.push(x, y, z); tief.push(Math.max(-0.2, d * (1 - aussen)) );
    }
    for (let j = 0; j < NS; j++) idx.push(v0, v0 + 1 + (j + 1) % NS, v0 + 1 + j);
    for (let i = 1; i < NR; i++) for (let j = 0; j < NS; j++) { const a = v0 + 1 + (i - 1) * NS + j, b = v0 + 1 + (i - 1) * NS + (j + 1) % NS, c = a + NS, d = b + NS; idx.push(a, b, c, b, d, c); }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('aTief', new THREE.Float32BufferAttribute(tief, 1)); g.setIndex(idx);
  g.computeVertexNormals(); g.computeBoundingSphere();
  const im = new THREE.Mesh(g, trichterWasserMat()); im.receiveShadow = true; im.renderOrder = 2; im.name = 'trichterwasser'; im.frustumCulled = false;
  im.onBeforeRender = () => { WASSER_ZEIT.value = performance.now() / 1000; }; gruppe.add(im); FR.wasserNetz = im;
}

export function erdwerkeZeichnen(scene, daten, stufe = null) {   // stufe: für die Erdtextur frischer Trichter (client/schlammbild.mjs schlammAtlasLaden)
  const ew = daten.gelaende?.erdwerke; if (!ew) return null;
  const nh0 = netzHoehe(daten.gelaende), M = daten.meta, x0 = (M.xw ?? -M.groesse / 2) + 0.01, x1 = x0 + M.groesse - 0.02, z0 = (M.zn ?? -M.groesse / 2) + 0.01, z1 = z0 + M.groesse - 0.02;
  const nh = (x, z) => nh0(Math.min(x1, Math.max(x0, x)), Math.min(z1, Math.max(z0, z)));   // am Kartenrand nicht aus dem Höhenfeld laufen
  const t0 = performance.now(), gruppe = new THREE.Group(); gruppe.name = 'erdwerke';
  const kacheln = lochfeld(ew, daten.meta), mat = material(), FELD = 250, felder = new Map();
  const feld = (x, z) => { const k = Math.floor(x / FELD) + ',' + Math.floor(z / FELD); if (!felder.has(k)) felder.set(k, sammler()); return felder.get(k); };
  const je = (S, f) => { const i0 = S.idx.length; f(S); ausrichten(S, i0); };
  const stuecke = verbauStuecke(ew, nh);   // vor den Gräben: setzt s.sack
  for (const L of ew.T.linien) { const s = L.abschnitte[Math.floor(L.abschnitte.length / 2)]; je(feld(s.a[0], s.a[1]), S => linieZiehen(S, ew, nh, L)); }
  for (const k of ew.T.taschen) je(feld(k.x, k.z), S => tascheZiehen(S, ew, nh, k));
  for (const k of ew.T.krater) je(feld(k.x, k.z), S => kraterZiehen(S, ew, nh, k));
  const vb = grabenVerbau(gruppe, ew, nh, { stuecke });
  for (const S of felder.values()) { const m = netzAus(S, mat); if (m) { m.onBeforeRender = (r, sc, kamera) => vb.pflegen(kamera); gruppe.add(m); } }
  // Wasser in einem Teil der großen Trichter: trübe Fläche auf einem Drittel der Tiefe
  const wasser = ew.T.krater.filter(k => k.wasser);
  if (wasser.length) {
    FR.wasser = wasser; FR.nh = nh; FR.ew = ew; FR.gruppe = gruppe; wasserBauen();
  }
  scene.add(gruppe);
  Object.assign(FR, { gruppe, ew, nh, mat, stufe, felder: new Map(), krater: new Map(), offen: new Set(), kacheln: new Set(), vtg: daten.vtg ?? null, meta: daten.meta, gitter: false, uhr: null });
  console.log(`[erdwerke] ${ew.T.linien.length} Linien, ${ew.T.taschen.length} Stände, ${ew.T.krater.length} Trichter, ${kacheln} Lochkacheln, ${gruppe.children.length} Netze in ${Math.round(performance.now() - t0)} ms`);
  return { gruppe, ew };
}

// ---- 20.12. frische Trichter (Einschläge, server/einschlag.mjs → client/truemmer.mjs): Höhe sofort (gemeinsam/erdwerke.mjs), Lochfeld-Kacheln und Netze gesammelt im nächsten Takt
// Netze je 250-m-Feld nur für die frischen Trichter (nach Feld der Mitte); kommt ein Trichter dazu, werden die Felder der Nachbarn mit neu gebaut (Überschneidungen)
const FR = { gruppe: null, ew: null, felder: new Map(), krater: new Map(), offen: new Set(), kacheln: new Set(), uhr: null };
const FRF = 80, FRG = 0.4, frKey = (x, z) => Math.floor(x / FRF) + ',' + Math.floor(z / FRF), frPos = e => Math.round(e[0]) + ',' + Math.round(e[1]);
function frVormerken(k) { (FR.geaendert ??= []).push(k);
  const R = k.r * EW.krater.rand + 0.6;
  for (let a = Math.floor((k.x - R - LF.ox) / KA); a <= Math.floor((k.x + R - LF.ox) / KA); a++) for (let b = Math.floor((k.z - R - LF.oz) / KA); b <= Math.floor((k.z + R - LF.oz) / KA); b++) FR.kacheln.add(a * 65536 + b);
  for (const o of frVerbund(k)) FR.offen.add(frKey(o.x, o.z));
  FR.uhr ??= setTimeout(frBauen, 0);
}
// alle Trichter, die mit k zusammenhängen (k selbst zuerst, sonst in der Reihenfolge der Einschläge)
function frVerbund(k) {
  const da = new Set([k]); for (const a of da) for (const o of FR.krater.values()) if (!da.has(o) && Math.hypot(o.x - a.x, o.z - a.z) < (o.r + a.r) * EW.krater.rand + 1) da.add(o); return [...da];
}
// 26.12. Gregor: „Die Krater haben teilweise offene Stellen“ – jeder Trichter hatte sein eigenes rundes Netz; wo sich zwei überschneiden, stachen sie durcheinander (glatte braune Flecken, Risse). Jetzt ein
// gemeinsames Netz je zusammenhängender Gruppe auf einem festen 0,4-m-Gitter, jede Ecke einmal gerechnet; auf demselben Gitter liegt auch der Brandfleck (gemeinsam/gelaende.mjs auflage)
function verbundZiehen(S, ew, nh, gruppe) {
  const ecke = new Map(), fertig = new Set(), P = (i, j) => { const s = i * 65536 + j; let v = ecke.get(s); if (v === undefined) ecke.set(s, v = punkt(S, ew, nh, i * FRG, j * FRG, 0, false)); return v; };
  for (const k of gruppe) {
    const R = k.r * EW.krater.rand + 0.05, i0 = Math.floor((k.x - R) / FRG), i1 = Math.ceil((k.x + R) / FRG), j0 = Math.floor((k.z - R) / FRG), j1 = Math.ceil((k.z + R) / FRG);
    for (let j = j0; j < j1; j++) for (let i = i0; i < i1; i++) {
      const s = i * 65536 + j; if (fertig.has(s) || Math.hypot(Math.max(0, Math.abs((i + 0.5) * FRG - k.x) - FRG / 2), Math.max(0, Math.abs((j + 0.5) * FRG - k.z) - FRG / 2)) > R) continue;
      fertig.add(s); viereck(S, P(i, j), P(i + 1, j), P(i + 1, j + 1), P(i, j + 1));
    }
  }
}
export const trichterHoeren = [];   // Funktionen (Liste der geänderten Trichter { x, z, r }) → nach jeder Änderung der frischen Trichter (client/krim.mjs: Bordsteine und Müll darüber weg)
function frBauen() {
  FR.uhr = null; if (!FR.ew) return;
  const t0 = performance.now(), nk = FR.kacheln.size;
  if (nk) { for (const c of FR.kacheln) kachelSchreiben(Math.floor(c / 65536 + 0.5), c - Math.floor(c / 65536 + 0.5) * 65536); FR.kacheln.clear(); LF.ta.needsUpdate = true; ewLochU.uEwAn.value = LF.zahl ? 1 : 0; }
  for (const f of FR.offen) {
    const alt = FR.felder.get(f); if (alt) { FR.gruppe.remove(alt); alt.geometry.dispose(); FR.felder.delete(f); }
    const S = sammler(), alpha = [], fertig = new Set();
    for (const k of FR.krater.values()) if (!fertig.has(k) && frKey(k.x, k.z) === f) {
      const alle = new Set(frVerbund(k)), gruppe = [...FR.krater.values()].filter(o => alle.has(o)); for (const o of gruppe) fertig.add(o); if (frKey(gruppe[0].x, gruppe[0].z) !== f) continue;   // die Gruppe gehört zum Feld ihres ältesten Trichters
      const i0 = S.idx.length, v0 = S.pos.length / 3; verbundZiehen(S, FR.ew, FR.nh, gruppe); ausrichten(S, i0); frFaerben(S, v0, alpha);
    }
    const m = frNetz(S, alpha); if (m) { m.name = 'erdwerke-frisch'; FR.gruppe.add(m); FR.felder.set(f, m); }
  }
  FR.offen.clear(); wasserBauen(); const geaendert = FR.geaendert ?? []; FR.geaendert = []; for (const f of trichterHoeren) f(geaendert);
  if (FR.gitter && FR.vtg) {   // LVL2: Auswurf-Strahlen und Brandring (client/schlammbild.mjs) mit den frischen Trichtern neu, Wasser nur in den Trichtern der Karte
    const ew = FR.ew, wk = new Map(ew.T.krater.filter(k => k.wasser).map(k => [Math.round(k.x * 10) + ',' + Math.round(k.z * 10), k]));
    trichterGitterSetzen([...(FR.vtg.krater ?? FR.vtg.erdwerke?.krater ?? []), ...[...FR.krater.values()].map(k => [k.x, k.z, k.r])], FR.meta, ([x, z]) => { const k = wk.get(Math.round(x * 10) + ',' + Math.round(z * 10)); return k ? ew.flaeche(k.x, k.z, FR.nh(k.x, k.z)).h + k.t * 0.35 : null; });
  }
  FR.gitter = false;
  const ms = performance.now() - t0; if (ms > 30) console.log(`[erdwerke] frische Trichter: ${nk} Kacheln, ${FR.felder.size} Felder in ${Math.round(ms)} ms`);
}
// Bild 20.12.: der Wall war eine glatte braune Scheibe mit harter Kante auf Pflaster und Wiese – nach außen durchsichtig (der Boden darunter scheint durch),
// Erde fleckig; im Belag (Art 2) grau wie Asphaltbruch und Schotter statt brauner Erde
const GRAU = new THREE.Color(0x4a4846), frFleck = (x, z) => { const v = Math.sin(x * 12.9898 + z * 78.233) * 43758.5453; return v - Math.floor(v); };
function frFaerben(S, v0, alpha) {
  const c = new THREE.Color();
  for (let v = v0; v < S.pos.length / 3; v++) {
    const x = S.pos[v * 3], z = S.pos[v * 3 + 2]; let u = 9, belag = false; for (const k of FR.ew.R.zelle(x, z)?.k ?? []) { const q = Math.hypot(x - k.x, z - k.z) / k.r; if (q < u) { u = q; belag = k.art === 2; } }   // 26.12. der nächste Trichter der Gruppe
    // 20.12. Gregor („Kraterwand!? Wasser???“, schwarzer Fleck Pkt 0509): wo unter dem weichen Rand ein Loch im Gelände liegt (Nachbartrichter, Graben, eigener Rand),
    // muss das Netz deckend sein – sonst scheint der Himmel durch (grau am Tag, schwarz in der Dämmerung)
    const g = FR.ew.loch(x, z);
    // 26.12. Gregor: „leicht durchsichtige Kraterwände, Steine scheinen zu schweben“ – der Wall verblasste nach außen, obwohl er dort noch hoch über dem Boden steht: von der Seite schienen Büsche und Bäume durch.
    // Jetzt deckend, solange er sich vom Boden abhebt; nur die letzten Zentimeter laufen aus (ausgefranst im Shader, material)
    const hoch = S.pos[v * 3 + 1] - FR.nh(x, z);
    alpha[v] = g < 0.75 ? 1 : belag ? glattC(0.008, 0.035, hoch) : glattC(0.015, 0.06, hoch);
    c.setRGB(S.farbe[v * 3], S.farbe[v * 3 + 1], S.farbe[v * 3 + 2]); if (belag) c.lerp(GRAU, 0.55 + 0.25 * glattC(0.6, 1, u));
    c.multiplyScalar(0.82 + 0.3 * frFleck(Math.round(x * 2), Math.round(z * 2)));
    S.farbe[v * 3] = c.r; S.farbe[v * 3 + 1] = c.g; S.farbe[v * 3 + 2] = c.b;
  }
}
const glattC = (a, b, x) => { const t = Math.max(0, Math.min(1, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
function frNetz(S, alpha) {
  if (!S.idx.length) return null;
  // 26.12. zwei Stoffe: Schüssel und Wall deckend, nur der auslaufende Rand durchsichtig (Ecken mit Alpha, Farbe RGBA → vertexAlphas). Vorher war alles durchsichtig: der nahe Rand verdeckte die Wand dahinter in der
  // Tiefe, durch ihn hindurch schien der Himmel (blaue und lila Streifen)
  FR.matFrisch ??= [material(true), Object.assign(material(true), { transparent: true, alphaTest: 0.4, polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -1 })];   // schreibt Tiefe, wo Erde zu sehen ist: sonst dunkelte die Umgebungsverdunkelung (Ultra) die Dreiecksgrenze zum festen Wall als Zacken nach
  const fest = [], rand = []; for (let i = 0; i < S.idx.length; i += 3) { const t = [S.idx[i], S.idx[i + 1], S.idx[i + 2]]; (t.every(v => (alpha[v] ?? 1) > 0.995) ? fest : rand).push(...t); }
  const n = S.pos.length / 3, farbe = new Float32Array(n * 4); for (let v = 0; v < n; v++) farbe.set([S.farbe[v * 3], S.farbe[v * 3 + 1], S.farbe[v * 3 + 2], alpha[v] ?? 1], v * 4);
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(S.pos, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(farbe, 4));
  g.setAttribute('aHolz', new THREE.Float32BufferAttribute(S.holz, 1)); g.setAttribute('aT', new THREE.Float32BufferAttribute(S.tt, 1));
  g.setIndex([...fest, ...rand]); g.addGroup(0, fest.length, 0); g.addGroup(fest.length, rand.length, 1); g.computeVertexNormals(); g.computeBoundingSphere();
  const m = new THREE.Mesh(g, FR.matFrisch); m.receiveShadow = true; m.castShadow = true; return m;
}
// Trichter eintragen; liefert true, wenn er neu ist (für Neue kommt die ganze Liste, doppelte Einträge werden übersprungen)
export function frischerTrichter(x, z, s, art) {
  const ew = FR.ew; if (!ew?.kraterDazu || !art) return false;
  const key = frPos([x * 100, z * 100]); if (FR.krater.has(key)) return false;
  const { r, t } = trichterMass(s, art), k = ew.kraterDazu(x, z, r, t); k.art = art; FR.krater.set(key, k);
  if (FR.stufe) schlammAtlasLaden(FR.stufe); FR.gitter = schlammU.uSmAn.value > 0; frVormerken(k); return true;
}
export function frischerTrichterWeg(xc, zc) {
  const key = frPos([xc, zc]), k = FR.krater.get(key); if (!k) return;
  FR.krater.delete(key); FR.ew.kraterWeg(k); FR.gitter = schlammU.uSmAn.value > 0; frVormerken(k); return k;   // 20.12. k: Trümmer darüber neu auflegen (client/truemmer.mjs)
}
export function frischeTrichterWeg() {
  if (!FR.ew || !FR.krater.size) return;
  const alle = [...FR.krater.values()]; FR.krater.clear(); for (const k of alle) { FR.ew.kraterWeg(k); frVormerken(k); } FR.gitter = schlammU.uSmAn.value > 0;
}

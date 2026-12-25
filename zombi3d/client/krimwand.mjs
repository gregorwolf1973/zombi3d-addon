// 25.12.2026 LVL3 Kertsch: Zusätze zum Wand- und Dach-Shader (client/haeuser.mjs) – nur in Welten mit russischer Schrift eingebaut, die anderen Level behalten ihr Programm unverändert.
// Wände: fleckig nachgestrichener, abgeplatzter Putz über Muschelkalkblöcken, weiße Ecklisenen, gestrichener Sockel; Mauern aus Muschelkalk, Silikat- und rotem Ziegel; rostiges Blech.
// Mehrgeschosser (gemeinsam/krimhaus.mjs blockWert): Plattenbau mit bitumenverschmierten Fugen, Farbfeldern und Mäanderband am Giebel; Ziegelbau aus weißem Silikatstein mit rotem Muster.
// Dächer: graue sind Wellasbest (Wellen, Tafeln, Flechten), blaue und grüne Blech mit Stehfalz, rote bleiben Ziegel.
import * as THREE from 'three';
import { MUSTERFARBEN } from '../gemeinsam/krimhaus.mjs';

const lin = c => `vec3(${c.map(v => (1.25 * (v / 255) ** 2.2).toFixed(4)).join(', ')})`;
const FARBWAHL = `( kF < 0.5 ? ${lin(MUSTERFARBEN[0])} : kF < 1.5 ? ${lin(MUSTERFARBEN[1])} : kF < 2.5 ? ${lin(MUSTERFARBEN[2])} : kF < 3.5 ? ${lin(MUSTERFARBEN[3])} : ${lin(MUSTERFARBEN[4])} )`;

const KOPF = `
        float kArt = mod(floor(vFa + 0.5), 10.0), kZ = floor(vStil.w / 16.0 + 0.01), stB = 0.25, stH = 0.085, kAb = 0.0; kl *= step(kArt, 3.5);
        if (vStil.z > 2.5 && vStil.z < 3.5) { stB = 0.39; stH = 0.2; }`;
const ANSTRICH = `
        if (plaster > 0.5 && kArt < 3.5) {
          base *= 1.18; float flick = smoothstep(0.52, 0.55, vn(vec2(u * 0.35 + vWm.x, v * 0.45) + 51.0)); base = mix(base, base * vec3(0.86, 0.90, 0.95) + 0.02, flick * 0.55 * spuren);
          if (mod(kZ, 2.0) > 0.5 && mt < 0.5) { float d0 = max(min(u - vWm.x, vWm.y - u), 0.0), o0 = vWm.z - v; base = mix(base, vec3(0.60, 0.59, 0.55), max(step(d0, 0.32 + 0.12 * step(0.5, fract(v / 0.64))), step(o0, 0.2) * step(0.0, o0))); }
        }`;
const SCHADEN = `
        if (plaster > 0.5 && kArt < 3.5) {
          float sf = mod(floor(kZ * 0.5), 4.0); vec3 sfa = sf < 0.5 ? vec3(0.16, 0.16, 0.15) : sf < 1.5 ? vec3(0.09, 0.16, 0.26) : sf < 2.5 ? vec3(0.23, 0.085, 0.055) : vec3(0.09, 0.18, 0.11);
          c = mix(c, sfa * (0.75 + 0.5 * nM), sock * 0.85);
          float af = fbm(vec2(u, v) * 0.85 + 17.0 + vWm.x) + 0.15 * exp(-max(v, 0.0) * 1.5) + 0.07 * exp(-max(vWm.z - v, 0.0) * 1.2) + (nS - 0.5) * 0.03;
          kAb = alter < 0.5 ? smoothstep(0.0, 0.02 + fwidth(af), af - mix(0.74, 0.635, step(7.5, kZ))) : 0.0;
          vec2 bq = vec2(u / 0.39 + 0.5 * mod(floor(v / 0.2), 2.0), v / 0.2); float fuge3 = smoothstep(0.0, 0.07, fract(bq.y)) * smoothstep(0.0, 0.045, fract(bq.x));
          vec3 stein = mix(vec3(0.30, 0.27, 0.22), vec3(0.47, 0.37, 0.24) * (0.72 + 0.5 * h21(floor(bq))), mix(fuge3, 0.9, weit)) * (0.8 + 0.4 * nS);
          float kante = kAb * (1.0 - kAb) * 4.0; c = mix(c, stein, kAb) * (1.0 - 0.4 * kante);
        }
        if (isMetal > 0.5 && kArt < 0.5) {   // Blechschuppen: Wellblech mit Rost, der von oben läuft
          float w0 = fract((u - vWm.x) / 0.076), wf = clamp(fwidth(u) / 0.076 - 0.3, 0.0, 1.0); c = base * (0.9 + 0.2 * nM) * mix(0.72 + 0.4 * w0, 0.92, wf);
          float rost = smoothstep(0.5, 0.72, fbm(vec2(u * 1.3, v * 0.5) + 23.0) + 0.16 * exp(-max(v, 0.0) * 2.0)); c = mix(c, vec3(0.21, 0.085, 0.035) * (0.6 + 0.8 * nS), rost * 0.8);
        }`;
const HOCHHAUS = `
        if (fArt > 3.5 && rev < 0.5 && gz < 0.5) {
          float breit = vWm.y - vWm.x, su = u - vWm.x, fu = fwidth(u) + 1e-4, fv = fwidth(v) + 1e-4, kk = floor(fa / 10.0), kF = mod(kk, 5.0), kM = floor(kk / 5.0 + 0.01), giebel = step(breit, 16.0) * step(6.0, breit);
          vec3 ton = diffuseColor.rgb * 1.32, farb = ${FARBWAHL};
          float bemalt = 0.0;
          if (fArt < 4.5) {   // Platten 3,2 × 2,8 m; Fugen von Hand mit Bitumen nachgedichtet, manche breit und krumm
            float n = max(1.0, floor(breit / 3.2 + 0.5)), pb = breit / n; vec2 q = vec2(su / pb, v / 2.8), id = floor(q), f = fract(q) * vec2(pb, 2.8), r = min(f, vec2(pb, 2.8) - f);
            float flick2 = step(0.55, h21(id + 7.7)), db = 0.014 + flick2 * (0.022 + 0.05 * vn(vec2(u, v) * 2.7)), nah2 = clamp(1.2 - max(fu, fv) * 4.0, 0.25, 1.0);
            float fg = max(1.0 - smoothstep(db, db + 0.012 + fu * 1.3, r.x), 1.0 - smoothstep(db, db + 0.012 + fv * 1.3, r.y));
            if (giebel < 0.5) bemalt = kM < 0.5 ? step(mod(id.x, 4.0), 0.5) : kM < 1.5 ? step(mod(id.x + id.y, 4.0), 0.5) : kM < 2.5 ? step(f.y, 1.0) : step(mod(id.x, 6.0), 0.5) * step(4.5, id.y);
            c = ton * (0.88 + 0.18 * h21(id + 3.1)) * (0.84 + 0.3 * fbm(vec2(u, v) * 0.8 + 5.0)) * mix(vec3(1.0), texP, 0.6);
            c = mix(c, farb * (0.85 + 0.3 * fbm(vec2(u, v) * 1.3 + 9.0)) * mix(vec3(1.0), texP, 0.5), bemalt * (0.94 - 0.5 * smoothstep(0.62, 0.7, fbm(vec2(u, v) * 1.7 + 2.0))));
            if (giebel > 0.5) {   // Mäander, senkrecht an beiden Kanten
              float rb = 1.5, ra = min(su, breit - su) - 0.9; if (ra > 0.0 && ra < rb && v > 2.8 && vWm.z - v > 0.5) { ivec2 z5 = ivec2(clamp(floor(vec2(ra / rb * 5.0, mod(v, rb * 1.2) / (rb * 1.2) * 6.0)), vec2(0.0), vec2(4.0, 5.0))); int zeile[6] = int[6](31, 16, 23, 21, 29, 1); 
                float m0 = float((zeile[z5.y] >> (4 - z5.x)) & 1); m0 = mix(m0, 0.6, clamp(max(fu, fv) * 3.0 - 0.6, 0.0, 1.0)); c = mix(c, farb * (0.85 + 0.3 * nM), m0 * 0.92); }
            }
            c = mix(c, vec3(0.045, 0.043, 0.04) * (0.8 + 0.6 * nS), fg * 0.8 * nah2); hallRel = -0.012 * fg;
          } else {   // Silikatziegel 25 × 8,8 cm, rotes Muster zwischen den Achsen, rotes Band unter der Traufe
            float zr = floor(v / 0.088), zx = su / 0.26 + 0.5 * mod(zr, 2.0), zf = smoothstep(0.0, 0.14, fract(v / 0.088)) * smoothstep(0.0, 0.05, fract(zx)), n = max(1.0, floor(breit / 3.2 + 0.5)), pb = breit / n, fx = abs(fract(su / pb + 0.5) - 0.5) * pb;
            float stufe = 0.26 + 0.26 * floor(2.0 * abs(fract(v / 1.4) - 0.5) + 0.35) + 0.13 * step(0.5, fract(v / 2.8)); bemalt = max(step(fx, stufe) * step(2.6, v) * step(kM, 1.5), step(vWm.z - v, 0.5)); if (kM > 1.5) bemalt = max(bemalt, step(fract(v / 2.8), 0.09));
            vec3 st = mix(ton * vec3(1.02, 1.0, 0.94), vec3(0.34, 0.11, 0.065), bemalt) * (0.82 + 0.32 * h21(vec2(floor(zx), zr))); c = mix(mix(vec3(0.36, 0.34, 0.30), st, zf), st * 0.94, weit) * (0.84 + 0.3 * fbm(vec2(u, v) * 0.7 + 5.0));
            hallRel = 0.005 * zf * (1.0 - weit);
          }
          float fussK = 1.0 - smoothstep(0.7, 0.78, v); c = mix(c, vec3(0.20, 0.195, 0.18) * (0.75 + 0.5 * nM), fussK * 0.85);   // Sockel aus grauem Beton
          c = mix(c, c * vec3(0.55, 0.50, 0.44), (1.0 - smoothstep(0.2, 1.8, v + (nM - 0.5) * 1.4)) * 0.6);
        }`;

// Bruchstück des Wand-Shaders (color_fragment) um die Zusätze erweitern; jede Stelle muss genau einmal da sein
const setze = (t, a, b) => { if (t.split(a).length !== 2) throw new Error('krimwand: Stelle nicht eindeutig: ' + a.slice(0, 60)); return t.replace(a, () => b); };
export function krimWand(t) {
  t = setze(t, 'if (og > 0.5) {', KOPF + '\n        if (og > 0.5) {');
  t = t.replaceAll('/ 0.085', '/ stH').replaceAll('u / 0.25', 'u / stB');
  t = setze(t, 'vec3 ton = mod(vStil.w + 0.01, 2.0) > 0.5 ? vec3(0.47, 0.29, 0.13) : vec3(0.38, 0.1, 0.06);', 'vec3 ton = vStil.z > 3.5 ? vec3(0.58, 0.56, 0.50) : vStil.z > 2.5 ? vec3(0.50, 0.40, 0.255) : vec3(0.36, 0.11, 0.065);');
  t = setze(t, 'vec3 tex = mix(mix(texP, texH, isWood), texB, isMetal);', ANSTRICH + '\n        vec3 tex = mix(mix(texP, texH, isWood), texB, isMetal);');
  t = setze(t, 'float top = vWm.z - v, hallRel = 0.0;', SCHADEN + '\n        float top = vWm.z - v, hallRel = 0.0;');
  t = setze(t, 'if (fArt > 0.5 && rev < 0.5', 'if (fArt > 0.5 && fArt < 3.5 && rev < 0.5');
  t = setze(t, 'float stz = smoothstep(', HOCHHAUS + '\n        float stz = smoothstep(');
  return t.replace(' if (fArt > 0.5) wRel = hallRel;', ' wRel -= 0.014 * kAb; if (fArt > 0.5) wRel = hallRel;');
}

// ---- Dach
const DACH_FARBE = `
        float dMx = max(vColor.r, max(vColor.g, vColor.b)), dMn = min(vColor.r, min(vColor.g, vColor.b)), dU = vMapUv.x * 1.3, dV = vMapUv.y * 1.3, dFern = clamp(fwidth(dU) * 9.0 - 0.35, 0.0, 1.0);
        kAsb = step(dMx - dMn, dMx * 0.24); kFalz = (1.0 - kAsb) * step(vColor.r, vColor.g * 1.04); kWel = sin(dU * 41.9) * (1.0 - dFern);
        if (kAsb > 0.5) {   // Wellasbest: Tafeln 1,13 × 1,75 m, versetzt verlegt, je Tafel anders gealtert, einzelne neu; Flechten und Ruß
          vec2 tq = vec2(dU / 1.13 + 0.5 * mod(floor(dV / 1.6), 2.0), dV / 1.6), ti = floor(tq), tf = fract(tq); float h0 = h21(ti + 1.7), ue = 1.0 - smoothstep(0.012, 0.03 + fwidth(dV), tf.y), su2 = 1.0 - smoothstep(0.008, 0.02 + fwidth(dU), min(tf.x, 1.0 - tf.x));
          vec3 a0 = vColor.rgb * (h0 > 0.9 ? 1.45 : 0.82 + 0.4 * h0) * (0.88 + 0.12 * kWel); a0 *= (1.0 - 0.45 * ue * (1.0 - 0.6 * dFern)) * (1.0 - 0.25 * su2 * (1.0 - dFern));
          float fl = fbm(vRW.xz * 2.6 + 4.0); a0 = mix(a0, vec3(0.42, 0.27, 0.06), 0.42 * smoothstep(0.62, 0.74, fl)); a0 *= 1.0 - 0.4 * smoothstep(0.55, 0.8, fbm(vRW.xz * 0.7 + 31.0)); diffuseColor.rgb = a0;
        } else if (kFalz > 0.5) {   // gestrichenes Blech mit Stehfalz, an den Nähten rostig
          float nf = abs(fract(dU / 0.62) - 0.5) * 0.62, naht = 1.0 - smoothstep(0.012, 0.022 + fwidth(dU), nf); vec3 a0 = vColor.rgb * (0.85 + 0.3 * fbm(vRW.xz * 0.8 + 6.0)); a0 = mix(a0, vec3(0.20, 0.08, 0.035), 0.7 * smoothstep(0.58, 0.75, fbm(vRW.xz * 1.6 + 19.0) + 0.1 * naht)); diffuseColor.rgb = a0 * (1.0 - 0.4 * naht); }`;
export function krimDach(fs) {
  fs = setze(fs, '#include <common>', '#include <common>\nfloat kAsb = 0.0, kFalz = 0.0, kWel = 0.0;');
  fs = setze(fs, '#include <color_fragment>\n{', '#include <color_fragment>\n{' + DACH_FARBE);
  return fs.replace('#include <normal_fragment_maps>', () => setze(THREE.ShaderChunk.normal_fragment_maps, 'mapN.xy *= normalScale;', 'mapN.xy *= normalScale; if (kAsb > 0.5) mapN = normalize(vec3(-0.85 * cos(vMapUv.x * 54.47) * (1.0 - clamp(fwidth(vMapUv.x) * 11.7 - 0.35, 0.0, 1.0)), 0.0, 1.0)); else if (kFalz > 0.5) mapN = vec3(0.0, 0.0, 1.0);'));
}

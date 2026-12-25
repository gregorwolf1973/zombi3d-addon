// 24.12.2026 LVL3 Kertsch: Container am Kai (Plätze: <Welt>/hafen.json `container`, Maße und Kollision: gemeinsam/hafen.mjs CONTAINER). Alles gerechnet: Rahmen, Eckbeschläge,
// Trapezblech, Türen mit Verschlussstangen; Blechtextur aus client/sperrbild.mjs (Poly Haven container_side, CC0), Rost und Schmutz im Shader, Beschriftung aus einem Bild
// (erfundene Reedereien und Nummern). Je Bauart ein Instanznetz nah und eins fern.
import * as THREE from 'three';
import { texturieren, FELD } from './sperrbild.mjs';
import { CONTAINER as M, containerBoden } from '../gemeinsam/hafen.mjs';
import { TEIL } from './ultra.mjs';

const C = h => { const c = new THREE.Color(h); return [c.r, c.g, c.b]; };
const LACK = [0x7c3026, 0x24507c, 0x7d807d, 0x33604a, 0xa8562a, 0x2a3a55, 0xa9a79c, 0x5e2a2c, 0x9c7d34, 0x3d6f86], WEISS = [1, 1, 1], EISEN = [0.55, 0.55, 0.55], DUNKEL = [0.16, 0.16, 0.16], NAH = TEIL.fein ? 75 : 42, WEG = 3;

// Trapezblech von a nach b (Länge entlang s), y0…y1, Tiefe t nach innen; ecke(s, tiefe, y) → Punkt
function trapez(bau, lang, teilung, t, y0, y1, ecke, f = WEISS) {
  const n = Math.max(1, Math.round(lang / teilung)), p = lang / n, P = [[0, 0], [0.27, 0], [0.5, t], [0.77, t], [1, 0]];
  for (let i = 0; i < n; i++) for (let j = 0; j < 4; j++) { const [a, ta] = P[j], [b, tb] = P[j + 1], s0 = (i + a) * p, s1 = (i + b) * p, g = f.map(c => c * (ta + tb > 0 ? 0.9 : 1)); bau.vier(ecke(s0, ta, y0), ecke(s1, tb, y0), ecke(s1, tb, y1), ecke(s0, ta, y1), g); }
}
function form(Bau, fuss, nah, offen) {
  const b = new Bau(), L = M.l[fuss], X = L / 2, B = M.b / 2, H = M.h; b.lage(0, 0, 0);   // u längs (Tür am +u-Ende), v quer
  const tief = nah ? 0.036 : 0.03, teil = nah ? 0.28 : 1.1;
  for (const s of [-1, 1]) {
    trapez(b, L - 0.3, teil, tief, 0.15, H - 0.1, (u, t, y) => [-X + 0.15 + u, y, s * (B - 0.015 - t)]);
    b.kasten(0, 0.02, s * (B - 0.04), L - 0.2, 0.15, 0.08, WEISS); b.kasten(0, H - 0.11, s * (B - 0.035), L - 0.2, 0.08, 0.07, WEISS);
    if (fuss === 20) for (const u of [-1.03, 1.03]) b.kasten(u, 0.045, s * (B - 0.02), 0.36, 0.1, 0.05, DUNKEL);   // Staplertaschen
    for (const e of [-1, 1]) { b.kasten(e * (X - 0.085), 0.05, s * (B - 0.08), 0.17, H - 0.1, 0.16, WEISS); if (nah) for (const y of [0, H - 0.118]) b.kasten(e * (X - 0.089), y, s * (B - 0.081), 0.18, 0.12, 0.166, EISEN); }
  }
  // Dach (quer gewellt) und Boden
  trapez(b, L - 0.3, nah ? 0.44 : 2, nah ? 0.02 : 0.01, -B + 0.07, B - 0.07, (u, t, v) => [-X + 0.15 + u, H - 0.045 - t, v], [0.94, 0.94, 0.94]); b.vier([-X + 0.1, 0.12, -B + 0.05], [X - 0.1, 0.12, -B + 0.05], [X - 0.1, 0.12, B - 0.05], [-X + 0.1, 0.12, B - 0.05], offen ? [0.42, 0.33, 0.24] : DUNKEL);
  // Stirnwand hinten, Querträger vorn und hinten
  trapez(b, M.b - 0.32, nah ? 0.25 : 0.7, nah ? 0.045 : 0.03, 0.15, H - 0.1, (v, t, y) => [-X + 0.03 + t, y, -B + 0.16 + v]);
  for (const e of [-1, 1]) { b.kasten(e * (X - 0.06), 0.02, 0, 0.1, 0.14, M.b - 0.3, WEISS); b.kasten(e * (X - 0.06), H - 0.13, 0, 0.1, 0.12, M.b - 0.3, WEISS); }
  // Türflügel: lokal q von der Angel (0) bis zur Mitte (1,06 m), t nach außen; offen liegen sie an den Längsseiten an
  for (const s of [-1, 1]) {
    const F = offen ? (q, t, y) => [X - 0.05 - q, y, s * (B + 0.075 + t)] : (q, t, y) => [X - 0.075 + t, y, s * (B - 0.16 - q)], TB = B - 0.17, y0 = 0.17, y1 = H - 0.14;
    const platte = (q0, q1, ya, yb, t0, t1, f) => { b.vier(F(q0, t1, ya), F(q1, t1, ya), F(q1, t1, yb), F(q0, t1, yb), f); b.vier(F(q0, t0, ya), F(q1, t0, ya), F(q1, t0, yb), F(q0, t0, yb), f); for (const q of [q0, q1]) b.vier(F(q, t0, ya), F(q, t1, ya), F(q, t1, yb), F(q, t0, yb), f); for (const y of [ya, yb]) b.vier(F(q0, t0, y), F(q1, t0, y), F(q1, t1, y), F(q0, t1, y), f); };
    platte(0, TB - 0.012, y0, y1, 0, 0.045, WEISS); if (!nah) continue;
    platte(TB - 0.03, TB - 0.004, y0, y1, 0.01, 0.05, DUNKEL);   // Dichtung in der Mitte
    for (const y of [0.42, 1.0, 1.58, 2.08]) platte(0.06, TB - 0.06, y, y + 0.05, 0.045, 0.062, [0.9, 0.9, 0.9]);   // Sicken
    for (const q of [TB * 0.3, TB * 0.76]) {   // Verschlussstangen mit Lagern, Nocken und Griff
      b.balken(F(q, 0.1, 0.1), F(q, 0.1, H - 0.08), 0.036, EISEN); for (const y of [0.3, 0.8, 1.7, 2.25]) platte(q - 0.05, q + 0.05, y, y + 0.07, 0.045, 0.13, EISEN); for (const y of [0.09, H - 0.16]) platte(q - 0.045, q + 0.045, y, y + 0.08, 0.05, 0.13, DUNKEL);
      b.balken(F(q, 0.125, 1.12), F(q + (q < TB / 2 ? 0.34 : -0.34), 0.125, 1.1), 0.032, EISEN); }
    for (const y of [0.35, 0.95, 1.55, 2.15]) platte(-0.05, 0.12, y, y + 0.09, 0.03, 0.075, [0.8, 0.8, 0.8]);   // Scharniere
  }
  return b;
}

// Rost, Schmutzfahnen und ausgeblichener Lack in Containerkoordinaten; je Container anders
function verwittert(m) {
  m.onBeforeCompile = sh => {
    sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vCt; varying float vCtS; varying float vCtN;').replace('#include <begin_vertex>', '#include <begin_vertex>\n vCt = position; vCtN = normal.y;\n#ifdef USE_INSTANCING\n vCtS = fract(sin(dot(instanceMatrix[3].xyz, vec3(12.98, 4.1, 78.23))) * 437.5) * 60.0;\n#else\n vCtS = 0.0;\n#endif');
    sh.fragmentShader = sh.fragmentShader.replace('#include <common>', `#include <common>
varying vec3 vCt; varying float vCtS; varying float vCtN; float ctH(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
float ctN(vec2 p) { vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f); return mix(mix(ctH(i), ctH(i + vec2(1, 0)), f.x), mix(ctH(i + vec2(0, 1)), ctH(i + vec2(1, 1)), f.x), f.y); }`)
      .replace('#include <color_fragment>', `#include <color_fragment>
 { float flach = step(0.7, abs(vCtN)), s = vCt.z + vCt.x * 1.7 + vCtS, y = vCt.y; vec2 q = mix(vec2(s, y), vCt.xz + vCtS, flach);   // Dach und Boden: in der Fläche gerechnet, sonst Streifen
   float gross = 0.6 * ctN(q * 0.8) + 0.4 * ctN(q * 2.3), fein = 0.55 * ctN(q * 9.0) + 0.45 * ctN(q * 27.0), fahne = mix(ctN(vec2(s * 7.0, y * 0.45 + vCtS)), ctN(q * 1.6 + 9.0), flach);
   float rand = smoothstep(0.45, 0.0, y) + smoothstep(2.32, 2.56, y) * 0.8; rand = mix(rand, 0.45, flach); float alt = 0.35 + 0.65 * fract(vCtS * 7.31);
   vec3 c = diffuseColor.rgb; float g = dot(c, vec3(0.3, 0.59, 0.11)); c = mix(c, vec3(g) * 1.12, 0.12 + 0.22 * gross * alt); c *= 0.84 + 0.26 * gross;
   float rost = smoothstep(0.56, 0.74, fein * 0.62 + gross * 0.3 + rand * 0.2 * alt + (fahne - 0.5) * 0.22 * alt);
   c = mix(c, vec3(0.2, 0.082, 0.032) * (0.55 + 0.9 * fein), rost * 0.85); c *= 1.0 - 0.3 * smoothstep(0.55, 0.9, fahne) * smoothstep(0.2, 2.4, y) * alt * (1.0 - flach);
   float holz = flach * step(y, 0.3), brett = floor(q.x / 0.61); c = mix(c, vec3(0.185, 0.118, 0.066) * (0.62 + 0.3 * ctH(vec2(brett, 4.0)) + 0.35 * ctN(vec2(q.x * 26.0, q.y * 1.4)) + 0.25 * gross) * mix(0.45, 1.0, smoothstep(0.0, 0.035, abs(fract(q.x / 0.61) - 0.5) * -1.0 + 0.5)), holz);   // innen Siebdruckplatten
   diffuseColor.rgb = c; }`);
  };
  m.customProgramCacheKey = () => 'container'; return texturieren(m, FELD.lack, 1.3, 0.55) ?? m;
}

// Beschriftung: oben sechs Reedereien (2 × 3 Felder), unten 24 Nummern (4 × 6)
const NAMEN = ['СЕВЕР–ЮГ', 'ЛИНИЯ 7', 'BOXLINER', 'МОРЕ-ГРУЗ', 'TRANS 40', 'ВОЛНА'], KUERZEL = ['KRTU', 'SVJU', 'LNSU', 'BXLU', 'MGRU', 'VLNU'];
function schriftbild() {
  const l = document.createElement('canvas'); l.width = l.height = 1024; const g = l.getContext('2d'); g.fillStyle = g.strokeStyle = '#f2f1ea'; g.textAlign = 'center'; g.textBaseline = 'middle';
  NAMEN.forEach((n, i) => {
    const x = (i % 2) * 512, y = (i >> 1) * 170 + 85; g.lineWidth = 9; g.save(); g.translate(x + 74, y);
    if (i === 0) { g.beginPath(); g.moveTo(-34, 30); g.lineTo(0, -38); g.lineTo(34, 30); g.closePath(); g.stroke(); } else if (i === 1) { for (const q of [-26, 0, 26]) { g.beginPath(); g.moveTo(-40, q); g.lineTo(40, q); g.stroke(); } } else if (i === 2) g.strokeRect(-34, -34, 68, 68); else if (i === 3) { g.beginPath(); g.arc(0, 0, 36, 0, 7); g.stroke(); g.fillRect(-36, 4, 72, 9); }
    else if (i === 4) { g.beginPath(); g.moveTo(-40, -26); g.lineTo(6, 0); g.lineTo(-40, 26); g.moveTo(-4, -26); g.lineTo(42, 0); g.lineTo(-4, 26); g.stroke(); } else { g.beginPath(); for (let k = -42; k <= 42; k += 3) g.lineTo(k, Math.sin(k / 9) * 17); g.stroke(); }
    g.restore(); g.font = 'bold 78px "DejaVu Sans Condensed", Arial, sans-serif'; g.fillText(n, x + 312, y + 4, 370);
  });
  for (let i = 0; i < 24; i++) { const x = (i % 4) * 256 + 128, y = 512 + (i >> 2) * 85; g.font = 'bold 34px "DejaVu Sans Condensed", Arial, sans-serif'; g.fillText(`${KUERZEL[i % 6]} ${String(100000 + (i * 73471 + 20417) % 899999)} ${(i * 7 + 3) % 10}`, x, y + 26, 244); g.font = 'bold 28px "DejaVu Sans Condensed", Arial, sans-serif'; g.fillText(i % 2 ? '22G1' : '45G1', x + 70, y + 62); }
  g.globalCompositeOperation = 'destination-out'; let s = 7; const z = () => (s = (s * 16807) % 2147483647) / 2147483647; for (let i = 0; i < 2600; i++) { g.globalAlpha = 0.25 + z() * 0.6; g.fillRect(z() * 1024, z() * 1024, 1 + z() * 5, 1 + z() * 9); }   // abgeplatzt
  const t = new THREE.CanvasTexture(l); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8; return t;
}

export function containerZeichnen(gruppe, Bau, liste, gelaende) {
  if (!liste?.length) return null;
  const mat = verwittert(new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.68, metalness: 0.12, side: THREE.DoubleSide })), schrift = new Bau(true), arten = new Map(), stapel = [], F = new THREE.Color();
  let s = 911; const z = () => (s = (s * 16807) % 2147483647) / 2147483647;
  for (const c of liste) {
    const [x, zz, w, fuss, lagen, offen = 0] = c, y0 = containerBoden(c, (a, b) => gelaende.terrainAn(a, b)) + 0.01, art = fuss + (offen ? 'o' : ''), st = { x, z: zz, teile: [] }; stapel.push(st);
    for (let i = 0; i < lagen; i++) {
      const y = y0 + i * M.h, dreh = w + (i ? (z() - 0.5) * 0.012 : 0) + (!offen && z() < 0.5 ? Math.PI : 0), farbe = LACK[Math.floor(z() * LACK.length)], hell = 0.85 + z() * 0.3; if (!arten.has(art)) arten.set(art, []);
      arten.get(art).push(st.teile[i] = { st, m: new THREE.Matrix4().makeRotationY(dreh).setPosition(x + (i ? (z() - 0.5) * 0.05 : 0), y, zz), f: F.setHex(farbe).multiplyScalar(hell).clone() });
      // Schrift: Name auf beiden Längsseiten, Nummer an Tür, Seiten oben am Ende
      const X = M.l[fuss] / 2, B = M.b / 2, n = Math.floor(z() * 24), name = z() < 0.72 ? Math.floor(z() * 6) : -1; schrift.lage(x, zz, dreh);
      const tafel = (P, u0, v0, u1, v1) => { const [a, b, cc, d] = P; schrift.dreieck(b, a, d, WEISS); schrift.uv.push(u0, v0, u1, v0, u1, v1); schrift.dreieck(b, d, cc, WEISS); schrift.uv.push(u0, v0, u1, v1, u0, v1); };   // b links, a rechts (von außen gesehen)
      const U = (n % 4) / 4, V = 0.5 - ((n >> 2) + 1) * 85 / 1024;
      for (const q of [-1, 1]) {   // a → e: von außen gesehen rechts nach links
        const v = q * (B - 0.006), seite = (mitte, breit, unten, hoch) => { const a = mitte - q * breit / 2, e = mitte + q * breit / 2; return [[a, y + unten, v], [e, y + unten, v], [e, y + unten + hoch, v], [a, y + unten + hoch, v]].map(p => [p[0], p[1], p[2]]); };
        if (name >= 0 && !offen) { const br = fuss === 40 ? 4.8 : 3.3, u0 = (name % 2) / 2, v0 = 1 - ((name >> 1) + 1) * 170 / 1024; tafel(seite(0, br, 0.85, br / 3), u0, v0, u0 + 0.5, v0 + 170 / 1024); }
        tafel(seite(q * (X - 0.95), 1.05, 1.95, 0.35), U, V, U + 0.25, V + 85 / 1024);
      }
      if (!offen) { const u = X + 0.0; tafel([[u, y + 1.8, B - 0.2], [u, y + 1.8, 0.1], [u, y + 2.12, 0.1], [u, y + 2.12, B - 0.2]], U, V, U + 0.25, V + 85 / 1024); }
    }
  }
  const teile = [];
  for (const [art, l] of arten) for (const nah of [true, false]) {
    const g = form(Bau, Number.parseInt(art), nah, art.endsWith('o')).netz(mat, 'x').geometry, n = new THREE.InstancedMesh(g, mat, l.length); n.name = `container_${art}_${nah ? 'nah' : 'fern'}`; n.castShadow = n.receiveShadow = true; n.count = 0; n.setColorAt(0, F.setHex(0xffffff)); gruppe.add(n); teile.push({ n, l, nah });
  }
  const sm = schrift.netz(new THREE.MeshStandardMaterial({ map: schriftbild(), transparent: true, alphaTest: 0.3, roughness: 0.8, polygonOffset: true, polygonOffsetFactor: -2 }), 'containerschrift'); sm.castShadow = false; sm.receiveShadow = true; gruppe.add(sm);
  let ox = 1e9, oz = 1e9, stand = '';
  return { aktualisieren(x, z2) {
    if (Math.hypot(x - ox, z2 - oz) < WEG) return; ox = x; oz = z2; for (const q of stapel) q.nah = Math.hypot(q.x - x, q.z - z2) < NAH; const neu = stapel.map(q => (q.nah ? 1 : 0)).join(''); if (neu === stand) return; stand = neu;
    for (const t of teile) { let c = 0; for (const e of t.l) if (!!e.st.nah === t.nah) { t.n.setMatrixAt(c, e.m); t.n.setColorAt(c++, e.f); } t.n.count = c; t.n.visible = c > 0; t.n.instanceMatrix.needsUpdate = true; t.n.instanceColor.needsUpdate = true; if (c) t.n.computeBoundingSphere(); }
  } };
}

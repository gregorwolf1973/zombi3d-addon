// 16.12.2026 Bodenbeläge als eigene Flächen über dem gezeichneten Boden (Platten unter den Vordächern des Kaufmarkts, Sportplätze): Vielecke werden genau an den Dreiecken des
// Geländes geschnitten, liegen also überall glatt auf. Muster rechnet der Shader aus der Weltlage (kein Bild, keine Wiederholung); je Belagsart ein Netz und ein Zeichenaufruf.
import * as THREE from 'three';
import { rahmen } from '../gemeinsam/karte.mjs';

// Konvexes Vieleck [[x, z], …] mit dem Dreieck (a, b, c) schneiden (Sutherland–Hodgman)
function schneiden(poly, tri) {
  let aus = poly; const s = (tri[1][0] - tri[0][0]) * (tri[2][1] - tri[0][1]) - (tri[1][1] - tri[0][1]) * (tri[2][0] - tri[0][0]) > 0 ? 1 : -1;
  for (let k = 0; k < 3 && aus.length; k++) {
    const [ax, az] = tri[k], [bx, bz] = tri[(k + 1) % 3], d = p => ((bx - ax) * (p[1] - az) - (bz - az) * (p[0] - ax)) * s, neu = [];
    for (let i = 0; i < aus.length; i++) { const p = aus[i], q = aus[(i + 1) % aus.length], dp = d(p), dq = d(q); if (dp >= 0) neu.push(p); if ((dp > 0 && dq < 0) || (dp < 0 && dq > 0)) { const t = dp / (dp - dq); neu.push([p[0] + (q[0] - p[0]) * t, p[1] + (q[1] - p[1]) * t]); } }
    aus = neu;
  }
  return aus;
}
// flaechen: konvexe Vielecke; achse: Richtung der Muster (u-Achse); heben: m über dem Gelände → BufferGeometry (aB = Lage in m entlang der Achse)
export function belagNetz(flaechen, gelaende, meta, { achse = [1, 0], ursprung = [0, 0], heben = 0.012 } = {}) {
  const R = rahmen(meta), g = meta.raster, P = [], B = [], I = [], h = new Map(), hoehe = (i, j) => { const k = i * 100003 + j; let v = h.get(k); if (v === undefined) h.set(k, v = gelaende.terrainAn(R.xw + i * g, R.zn + j * g)); return v; };
  for (const poly of flaechen) {
    const xs = poly.map(p => p[0]), zs = poly.map(p => p[1]);
    for (let i = Math.floor((Math.min(...xs) - R.xw) / g); i <= Math.floor((Math.max(...xs) - R.xw) / g); i++) for (let j = Math.floor((Math.min(...zs) - R.zn) / g); j <= Math.floor((Math.max(...zs) - R.zn) / g); j++) {
      const x0 = R.xw + i * g, z0 = R.zn + j * g, a = hoehe(i, j), b = hoehe(i + 1, j), c = hoehe(i, j + 1), d = hoehe(i + 1, j + 1);
      for (const [tri, y] of [[[[x0, z0], [x0 + g, z0], [x0, z0 + g]], (u, v) => a + u * (b - a) + v * (c - a)], [[[x0 + g, z0 + g], [x0, z0 + g], [x0 + g, z0]], (u, v) => d + (1 - u) * (c - d) + (1 - v) * (b - d)]]) {
        const q = schneiden(poly, tri); if (q.length < 3) continue;
        const n = P.length / 3; for (const [x, z] of q) { P.push(x, y((x - x0) / g, (z - z0) / g) + heben, z); const dx = x - ursprung[0], dz = z - ursprung[1]; B.push(dx * achse[0] + dz * achse[1], -dx * achse[1] + dz * achse[0]); }
        const um = (q[1][0] - q[0][0]) * (q[2][1] - q[0][1]) - (q[1][1] - q[0][1]) * (q[2][0] - q[0][0]) > 0;
        for (let k = 1; k + 1 < q.length; k++) I.push(n, ...(um ? [n + k + 1, n + k] : [n + k, n + k + 1]));
      }
    }
  }
  const geo = new THREE.BufferGeometry(); geo.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); geo.setAttribute('aB', new THREE.Float32BufferAttribute(B, 2)); geo.setAttribute('normal', new THREE.Float32BufferAttribute(P.map((_, i) => (i % 3 === 1 ? 1 : 0)), 3));
  geo.setIndex(I); geo.computeBoundingSphere(); return geo;
}

const RAUSCHEN = `
varying vec2 vB; varying vec3 vBp;
float blH(vec2 p){ return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
float blN(vec2 p){ vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f); return mix(mix(blH(i), blH(i + vec2(1, 0)), f.x), mix(blH(i + vec2(0, 1)), blH(i + vec2(1, 1)), f.x), f.y); }
// zwei gegeneinander gedrehte Lagen: kein sichtbares Karo des Zufallsrasters
float blF(vec2 p){ return 0.55 * blN(mat2(0.80, 0.60, -0.60, 0.80) * p) + 0.45 * blN(mat2(0.28, 0.96, -0.96, 0.28) * p * 1.73 + 3.7); }
`;
// Farbe c je Belag; verfügbar: p = Weltlage (m), q = Lage entlang der Achse (m), nah 1 … 0 (feine Muster fern weg), grob/mittel/fein Rauschen
const ARTEN = {
  platten: `vec2 f = abs(fract(q / 0.4) - 0.5) * 0.4; float fuge = 1.0 - smoothstep(0.192, 0.197, max(f.x, f.y)); c = vec3(0.30, 0.29, 0.275) * (0.86 + 0.22 * blH(floor(q / 0.4))) * (0.9 + 0.2 * fein); c = mix(c * 0.93, c * mix(0.5, 1.0, fuge), nah); c *= 0.8 + 0.35 * grob;`,
  sand: `c = vec3(0.40, 0.145, 0.06) * (0.86 + 0.2 * grob) * (0.9 + 0.2 * mittel); float zug = sin(q.x * 9.0 + blN(q * 0.6) * 5.0); c *= 1.0 + 0.05 * zug * nah; c = mix(c, vec3(0.50, 0.22, 0.11), 0.35 * smoothstep(0.55, 0.85, mittel)); c *= 0.94 + 0.12 * fein * nah;`,
  tartan: `c = vec3(0.36, 0.085, 0.055) * (0.88 + 0.18 * grob) * (0.92 + 0.16 * mittel); c *= mix(1.0, 0.72 + 0.56 * blF(p * 70.0), nah * 0.8);`,
  bahn: `c = vec3(0.235, 0.07, 0.05) * (0.88 + 0.2 * grob) * (0.92 + 0.16 * mittel); c *= mix(1.0, 0.72 + 0.56 * blF(p * 70.0), nah * 0.8);`,
  sandgrube: `c = vec3(0.50, 0.40, 0.26) * (0.84 + 0.24 * mittel) * (0.9 + 0.2 * fein);`,
  reitsand: `c = vec3(0.36, 0.29, 0.20) * (0.8 + 0.3 * mittel) * (0.86 + 0.28 * fein); c *= 1.0 - 0.18 * smoothstep(0.6, 0.8, blN(p * 2.6)) * nah;`,
  erde: `c = vec3(0.215, 0.145, 0.085) * (0.8 + 0.3 * mittel) * (0.82 + 0.36 * fein); c = mix(c, vec3(0.30, 0.22, 0.14), 0.5 * smoothstep(0.45, 0.8, grob));`,
  linie: `c = vec3(0.62, 0.62, 0.58) * (0.82 + 0.3 * fein) * (0.85 + 0.2 * mittel);`,
  hart: `c = vec3(0.17, 0.17, 0.175) * (0.85 + 0.25 * grob) * (0.9 + 0.2 * fein);`,
  // Rasen: nur ein Schleier über dem gemalten Grasboden (Mähstreifen, kahle Stellen) – die Grashalme des Spielbodens bleiben sichtbar
  rasen: `float bahn = step(0.5, fract(q.x / 11.0)); c = mix(vec3(0.045, 0.085, 0.018), vec3(0.15, 0.23, 0.065), bahn); deck = mix(0.42, 0.34, bahn) * (0.8 + 0.3 * fein); float kahl = smoothstep(0.6, 0.85, blF(p * 0.23 + 7.0)); c = mix(c, vec3(0.19, 0.14, 0.085), kahl); deck = mix(deck, 0.5, kahl);`,
};
const mats = new Map();
export function belagMaterial(art) {
  if (mats.has(art)) return mats.get(art);
  const m = new THREE.MeshLambertMaterial({ transparent: art === 'rasen', depthWrite: art !== 'rasen', polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -2 });
  m.onBeforeCompile = sh => {
    sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nattribute vec2 aB; varying vec2 vB; varying vec3 vBp;').replace('#include <begin_vertex>', '#include <begin_vertex>\n vB = aB; vBp = (modelMatrix * vec4(position, 1.0)).xyz;');
    sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\n' + RAUSCHEN).replace('#include <color_fragment>', `#include <color_fragment>
  { vec2 p = vBp.xz, q = vB; float nah = 1.0 - smoothstep(12.0, 45.0, distance(cameraPosition, vBp)), grob = blN(p * 0.16), mittel = blN(p * 1.3 + 5.0), fein = mix(0.5, blF(p * 23.0), nah); vec3 c = vec3(0.3); float deck = 1.0;
    ${ARTEN[art]} diffuseColor.rgb = c; diffuseColor.a *= deck; }`);
  };
  m.customProgramCacheKey = () => 'belag-' + art; mats.set(art, m); return m;
}
export function belagZeichnen(scene, { art, flaechen, gelaende, meta, ...opt }) {
  const netz = new THREE.Mesh(belagNetz(flaechen, gelaende, meta, opt), belagMaterial(art)); netz.receiveShadow = true; netz.matrixAutoUpdate = false; netz.name = 'belag-' + art; scene.add(netz); return netz;
}

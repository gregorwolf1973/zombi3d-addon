// Paket 4 (Gregor 7.12.: Sicherung der PzH fährt auf einem Unimog „olivgrün, Flecktarn“ mit): fünffarbiges Flecktarnmuster als Materialzusatz für ein einzelnes Fahrzeug.
// Das Muster liegt im Modellraum (wandert mit), die Helligkeit der Originaltextur bleibt als Schmutz und Kanten erhalten. Räder und Scheiben bleiben unverändert.
const AUSNEHMEN = /wheel|rad|reifen|glas|glass|window|scheibe|licht|light/i;
const GLSL = `
float ftH(vec3 p) { return fract(sin(dot(p, vec3(127.1, 311.7, 74.7))) * 43758.5453); }
float ftN(vec3 p) { vec3 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f);
  return mix(mix(mix(ftH(i), ftH(i + vec3(1,0,0)), f.x), mix(ftH(i + vec3(0,1,0)), ftH(i + vec3(1,1,0)), f.x), f.y),
             mix(mix(ftH(i + vec3(0,0,1)), ftH(i + vec3(1,0,1)), f.x), mix(ftH(i + vec3(0,1,1)), ftH(i + vec3(1,1,1)), f.x), f.y), f.z); }
vec3 flecktarn(vec3 p) {
  float a = ftN(p * 1.7) * 0.65 + ftN(p * 4.3) * 0.35, b = ftN(p * 2.3 + 17.0) * 0.6 + ftN(p * 6.1 + 3.0) * 0.4, c = ftN(p * 5.5 + 41.0);
  vec3 col = vec3(0.36, 0.38, 0.25);                                   // helles Oliv (Grundton)
  col = mix(col, vec3(0.17, 0.22, 0.12), step(0.52, a));               // dunkelgrün
  col = mix(col, vec3(0.30, 0.23, 0.14), step(0.6, b) * (1.0 - step(0.6, a)));   // braun
  col = mix(col, vec3(0.06, 0.06, 0.05), step(0.78, c));               // schwarze Tupfen
  col = mix(col, vec3(0.42, 0.47, 0.28), step(0.84, b) * step(0.5, c)); // hellgrüne Tupfen
  return col;
}`;
// 0.99.145 NATO-Dreifarbtarnung (Bronzegrün, Lederbraun, Teerschwarz) in großen Flächen – wie tools/tarnmuster.mjs, hier als Materialzusatz
const NATO = `
vec3 natotarn(vec3 p) {
  vec3 q = p + vec3(ftN(p * 2.1 + 5.0), ftN(p * 2.1 + 11.0), ftN(p * 2.1 + 23.0)) * 0.45;
  float a = ftN(q * 0.85 + 2.0), b = ftN(q * 1.05 + 31.0);
  vec3 col = vec3(0.047, 0.065, 0.033);                                 // Bronzegrün (linear)
  col = mix(col, vec3(0.069, 0.042, 0.023), step(0.54, a));             // Lederbraun
  col = mix(col, vec3(0.012, 0.013, 0.010), step(0.64, b));             // Teerschwarz
  return col;
}`;
export function flecktarnAnlegen(wurzel, nato = false) {
  wurzel.traverse(o => {
    if (!o.isMesh || o.userData.tarn) return;
    const alt = o.material; if (Array.isArray(alt) || AUSNEHMEN.test(alt?.name ?? '') || AUSNEHMEN.test(o.name)) return;
    const m = alt.clone(); o.userData.tarn = alt; o.material = m;
    m.onBeforeCompile = sh => {
      sh.vertexShader = 'varying vec3 vFtP;\n' + sh.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\nvFtP = position;');
      sh.fragmentShader = 'varying vec3 vFtP;\n' + GLSL + NATO + '\n' + sh.fragmentShader.replace('#include <map_fragment>', `#include <map_fragment>
        { float hell = dot(diffuseColor.rgb, vec3(0.3, 0.59, 0.11)); diffuseColor.rgb = ${nato ? 'natotarn' : 'flecktarn'}(vFtP) * clamp(0.55 + hell * 0.9, 0.5, ${nato ? '1.5' : '1.25'}); }`);
    };
    m.customProgramCacheKey = () => (nato ? 'natotarn' : 'flecktarn') + (alt.customProgramCacheKey?.() ?? '');
    m.needsUpdate = true;
  });
}
export function flecktarnWeg(wurzel) { wurzel.traverse(o => { if (o.isMesh && o.userData.tarn) { o.material.dispose(); o.material = o.userData.tarn; delete o.userData.tarn; } }); }

// 20.12. Gregor: „prüfe ob das gras evtl. zu grün ist? Prüfe alle Farben auf realistische farbtiefe, varianz usw.“ – Messung (Bildpunkte, Median):
// Spielwiese Farbton 68–72°, Sättigung 0,43–0,60; Fotos aus Bayern im Dezember 45–60°, 0,15–0,35, große Flecken. Darum ein gemeinsamer Winterton für alles
// Gras: Boden (gezeichnetboden.mjs), Halme (wiese.mjs) und Grasbüschel (pflanzen.mjs) – matter, olivgelb, dazu große Stroh- und Braunflecken.
// Die Flecken kommen aus Weltkoordinaten (Wertrauschen, ohne Textur), so passen Boden, Halme und Büschel an jeder Stelle zueinander.
// 24.12. Kertsch spielt Monate später im Frühling (gemeinsam/levelkatalog.mjs `jahr`): frisches Gras mit wenigen fahlen Flecken, Bäume mit jungem, hellgrünem Laub
import { infoLaden } from './info.mjs';
const LEVEL = typeof document !== 'undefined' ? (await infoLaden()).level : null;
export const FRUEHLING = LEVEL?.jahr === 'fruehling', SCHNEE = LEVEL?.jahr === 'schnee', BORA_AN = LEVEL?.wind === 'bora', HORIZONT = LEVEL?.horizont ?? null;   // 26.12. Wetrowsk: Schnee (client/schnee.mjs) und Bora (gemeinsam/wetter.mjs)
const GRAS = FRUEHLING ? { satt: 0.84, mal: [0.97, 1.04, 0.8], stroh: 0.28, braun: 0.22 } : SCHNEE ? { satt: 0.3, mal: [1.16, 1, 0.74], stroh: 0.9, braun: 0.6 } : { satt: 0.6, mal: [1.07, 1, 0.8], stroh: 0.66, braun: 0.62 }, G = v => v.toFixed(3);
export const WINTER_GLSL = `
float z3dWH( vec2 p ) { return fract( sin( dot( p, vec2( 127.1, 311.7 ) ) ) * 43758.5453 ); }
float z3dWN( vec2 p ) { vec2 i = floor( p ), f = fract( p ); f = f * f * ( 3.0 - 2.0 * f );
  return mix( mix( z3dWH( i ), z3dWH( i + vec2( 1.0, 0.0 ) ), f.x ), mix( z3dWH( i + vec2( 0.0, 1.0 ) ), z3dWH( i + vec2( 1.0, 1.0 ) ), f.x ), f.y ); }
vec3 z3dWinterGras( vec3 c, vec2 w ) {
  float n = z3dWN( w / 23.0 ) * 0.6 + z3dWN( w / 7.0 + 3.1 ) * 0.28 + z3dWN( w / 2.3 + 7.7 ) * 0.12;
  float y = dot( c, vec3( 0.2126, 0.7152, 0.0722 ) );
  c = mix( vec3( y ), c, ${G(GRAS.satt)} ) * vec3( ${GRAS.mal.map(G).join(', ')} );                                // matter und olivgelb statt saftig grün
  c = mix( c, y * vec3( 1.36, 1.14, 0.7 ), smoothstep( 0.58, 0.74, n ) * ${G(GRAS.stroh)} );       // trockene, strohgelbe Flecken
  c = mix( c, y * vec3( 1.06, 0.88, 0.66 ) * 0.84, smoothstep( 0.38, 0.24, n ) * ${G(GRAS.braun)} ); // braune, abgestorbene Stellen
  return c;
}
`;
// dasselbe in JS (22.12. Dreckspritzer: fliegende Halme in der Farbe des Grases an dieser Stelle, client/effekte.mjs); c = [r, g, b] linear
const bruch = v => v - Math.floor(v), wh = (x, y) => bruch(Math.sin(x * 127.1 + y * 311.7) * 43758.5453), stufe = (a, b, x) => { const t = Math.max(0, Math.min(1, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
const wn = (x, y) => { const i = Math.floor(x), j = Math.floor(y); let u = x - i, v = y - j; u *= u * (3 - 2 * u); v *= v * (3 - 2 * v); const a = wh(i, j), b = wh(i + 1, j), c = wh(i, j + 1), d = wh(i + 1, j + 1); return (a + (b - a) * u) * (1 - v) + (c + (d - c) * u) * v; };
export function winterGras(c, x, z) {
  const n = wn(x / 23, z / 23) * 0.6 + wn(x / 7 + 3.1, z / 7 + 3.1) * 0.28 + wn(x / 2.3 + 7.7, z / 2.3 + 7.7) * 0.12, y = c[0] * 0.2126 + c[1] * 0.7152 + c[2] * 0.0722;
  const stroh = stufe(0.58, 0.74, n) * GRAS.stroh, braun = stufe(0.38, 0.24, n) * GRAS.braun, mal = GRAS.mal, s = [1.36, 1.14, 0.7], b = [1.06, 0.88, 0.66];
  return c.map((v, i) => { let q = (y + (v - y) * GRAS.satt) * mal[i]; q += (y * s[i] - q) * stroh; return q + (y * b[i] * 0.84 - q) * braun; });
}
// Laubbäume im Dezember: so viel Laub bleibt (je Baum fest gestreut: Eichen und Buchen halten trockenes Laub länger), und das Restlaub ist braun
// 26.12. Gregor: „Die Bäume in Kertsch sollen weniger Laub tragen“ – im Mai rund die Hälfte (vorher 0,72–1)
export const WINTER_LAUB = FRUEHLING ? { min: 0.3, max: 0.65, hasel: 0.8 } : SCHNEE ? { min: 0.02, max: 0.12, hasel: 0.16 } : { min: 0.08, max: 0.3, hasel: 0.45 };
export const WINTER_BLATT = FRUEHLING ? 'diffuseColor.rgb = dot( diffuseColor.rgb, vec3( 0.3, 0.6, 0.1 ) ) * mix( vec3( 0.86, 1.04, 0.5 ), vec3( 1.08, 1.08, 0.54 ), th2 );' : `diffuseColor.rgb = dot( diffuseColor.rgb, vec3( 0.3, 0.6, 0.1 ) ) * mix( vec3( 1.55, 1.05, 0.55 ), vec3( 1.25, 0.95, 0.62 ), th2 );`;

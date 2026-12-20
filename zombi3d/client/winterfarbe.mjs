// 20.12. Gregor: „prüfe ob das gras evtl. zu grün ist? Prüfe alle Farben auf realistische farbtiefe, varianz usw.“ – Messung (Bildpunkte, Median):
// Spielwiese Farbton 68–72°, Sättigung 0,43–0,60; Fotos aus Bayern im Dezember 45–60°, 0,15–0,35, große Flecken. Darum ein gemeinsamer Winterton für alles
// Gras: Boden (gezeichnetboden.mjs), Halme (wiese.mjs) und Grasbüschel (pflanzen.mjs) – matter, olivgelb, dazu große Stroh- und Braunflecken.
// Die Flecken kommen aus Weltkoordinaten (Wertrauschen, ohne Textur), so passen Boden, Halme und Büschel an jeder Stelle zueinander.
export const WINTER_GLSL = `
float z3dWH( vec2 p ) { return fract( sin( dot( p, vec2( 127.1, 311.7 ) ) ) * 43758.5453 ); }
float z3dWN( vec2 p ) { vec2 i = floor( p ), f = fract( p ); f = f * f * ( 3.0 - 2.0 * f );
  return mix( mix( z3dWH( i ), z3dWH( i + vec2( 1.0, 0.0 ) ), f.x ), mix( z3dWH( i + vec2( 0.0, 1.0 ) ), z3dWH( i + vec2( 1.0, 1.0 ) ), f.x ), f.y ); }
vec3 z3dWinterGras( vec3 c, vec2 w ) {
  float n = z3dWN( w / 23.0 ) * 0.6 + z3dWN( w / 7.0 + 3.1 ) * 0.28 + z3dWN( w / 2.3 + 7.7 ) * 0.12;
  float y = dot( c, vec3( 0.2126, 0.7152, 0.0722 ) );
  c = mix( vec3( y ), c, 0.6 ) * vec3( 1.07, 1.0, 0.8 );                                // matter und olivgelb statt saftig grün
  c = mix( c, y * vec3( 1.36, 1.14, 0.7 ), smoothstep( 0.58, 0.74, n ) * 0.66 );       // trockene, strohgelbe Flecken
  c = mix( c, y * vec3( 1.06, 0.88, 0.66 ) * 0.84, smoothstep( 0.38, 0.24, n ) * 0.62 ); // braune, abgestorbene Stellen
  return c;
}
`;
// Laubbäume im Dezember: so viel Laub bleibt (je Baum fest gestreut: Eichen und Buchen halten trockenes Laub länger), und das Restlaub ist braun
export const WINTER_LAUB = { min: 0.08, max: 0.3, hasel: 0.45 };
export const WINTER_BLATT = `diffuseColor.rgb = dot( diffuseColor.rgb, vec3( 0.3, 0.6, 0.1 ) ) * mix( vec3( 1.55, 1.05, 0.55 ), vec3( 1.25, 0.95, 0.62 ), th2 );`;

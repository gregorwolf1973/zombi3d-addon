// 0.98.0 Realismus-Bausteine, die in allen Grafikstufen gleich billig sind: Höhennebel (Bodendunst) und eine eigene Farbabstimmung („Tonung“) statt harter Begrenzung der Farben.
// Beides ersetzt nur Textstücke der eingebauten Shader-Bausteine (THREE.ShaderChunk) – es kommt kein Durchgang und kein Material hinzu. Aufruf einmal, BEVOR das erste Material übersetzt wird
// (client/szene.mjs beim Laden des Moduls). Die Stufen zählen nur Zahlen (client/qualitaetsregler.mjs), die Bausteine hier sind für alle Stufen dieselben.
import * as THREE from 'three';

// ---- Höhennebel -----------------------------------------------------------------------------------------------------------------------------------------------
// Zum linearen Nebel der Szene kommt eine Dunstschicht dicht über dem Boden: Dunst = Dichte × (1 − exp(−Entfernung/Länge)) × Schicht(Höhe über Augenhöhe der Kamera).
// Die Höhe der Fläche folgt aus der Sichtposition (cameraPosition.y + viewMatrix[1] · mvPosition) – nur ein Skalarprodukt je Eckpunkt, ein Wert je Bildpunkt.
export const DUNST = { klar: 0.05, dichte: 0.5, laenge: 160, unten: 2, oben: 16 };   // Dichte höchstens 0,5, Längenmaß m, Schichtdicke: voll unter „unten“ m, null über „oben“ m (relativ zur Kamera)
export const dunstVertex = 'vFogDepth = - mvPosition.z;\n vFogH = dot( viewMatrix[ 1 ].xyz, mvPosition.xyz );';   // Höhe relativ zur Kamera (Augenhöhe)
export const dunstFragment = `{
  float dunstH = ( 1.0 - smoothstep( ${DUNST.unten.toFixed(1)}, ${DUNST.oben.toFixed(1)}, vFogH ) ) * ( 1.0 - smoothstep( 1500.0, 2500.0, fogNear ) );
  // 25.12. klares Wetter (Nebel nah/fern über 0,41, client/szene.mjs klarF) → fast kein Bodendunst
  float dunst = mix( ${DUNST.dichte.toFixed(2)}, ${DUNST.klar.toFixed(2)}, smoothstep( 0.41, 0.54, fogNear / max( fogFar, 1.0 ) ) ) * ( 1.0 - exp( - vFogDepth / ${DUNST.laenge.toFixed(1)} ) ) * dunstH;
  fogFactor = 1.0 - ( 1.0 - fogFactor ) * ( 1.0 - dunst );
  // 20.12. Farbabstimmung je Wetter: grauer Himmel (bedeckt, Regen, Nacht) → die Welt noch matter, ohne Uniform – die Nebelfarbe ist der Himmel
  float himmelS = max( max( fogColor.r, fogColor.g ), fogColor.b ) - min( min( fogColor.r, fogColor.g ), fogColor.b );
  gl_FragColor.rgb = mix( vec3( dot( gl_FragColor.rgb, vec3( 0.2126, 0.7152, 0.0722 ) ) ), gl_FragColor.rgb, 1.0 - 0.14 * ( 1.0 - smoothstep( 0.04, 0.2, himmelS ) ) );
}`;

// ---- Farbabstimmung -------------------------------------------------------------------------------------------------------------------------------------------
// three.js lässt zu hohe Werte hart abschneiden (grelle, plastikartige Flächen, ausgebrannte Lichter). Eigene „CustomToneMapping“-Kurve: bis 0,75 unverändert (die abgestimmten Farben der Welt
// bleiben), darüber weiche Schulter bis 1; dazu 7 % entsättigt, Schatten leicht kühl, Lichter leicht warm. Der Himmel (Hintergrundfarbe) bleibt wie er ist – darum so milde.
export const TONUNG_FUNKTION = `vec3 CustomToneMapping( vec3 color ) {
  color *= toneMappingExposure;
  vec3 ueber = max( color - 0.75, 0.0 );
  color = min( color, vec3( 0.75 ) ) + 0.25 * ( 1.0 - exp( - ueber / 0.25 ) );
  float y = dot( color, vec3( 0.2126, 0.7152, 0.0722 ) );
  color = mix( vec3( y ), color, 0.86 );   // 20.12. Gregor (Farben prüfen): Winter, insgesamt matter (vorher 0,93)
  color *= mix( vec3( 0.975, 0.99, 1.025 ), vec3( 1.02, 1.0, 0.975 ), smoothstep( 0.08, 0.65, y ) );
  return clamp( color, 0.0, 1.0 );
}`;

export const TONUNGEN = { aus: THREE.NoToneMapping, aces: THREE.ACESFilmicToneMapping, agx: THREE.AgXToneMapping, eigen: THREE.CustomToneMapping };
export const TONUNG_VORGABE = 'eigen';

let gepatcht = false;
// Ersetzt die Nebel- und Tonungsbausteine (einmal). Gibt true zurück, wenn etwas geändert wurde.
export function bausteinePatchen(chunks = THREE.ShaderChunk) {
  if (gepatcht) return false;
  const vp = chunks.fog_pars_vertex, v = chunks.fog_vertex, fp = chunks.fog_pars_fragment, f = chunks.fog_fragment, tp = chunks.tonemapping_pars_fragment;
  if (!vp.includes('vFogDepth') || !v.includes('vFogDepth = - mvPosition.z;') || !fp.includes('vFogDepth') || !f.includes('gl_FragColor.rgb = mix( gl_FragColor.rgb, fogColor, fogFactor );')
    || !tp.includes('vec3 CustomToneMapping( vec3 color ) { return color; }')) return false;   // andere three.js-Fassung: nichts anfassen
  chunks.fog_pars_vertex = vp.replace('varying float vFogDepth;', 'varying float vFogDepth;\n varying float vFogH;');
  chunks.fog_vertex = v.replace('vFogDepth = - mvPosition.z;', dunstVertex);
  chunks.fog_pars_fragment = fp.replace('varying float vFogDepth;', 'varying float vFogDepth;\n varying float vFogH;');
  chunks.fog_fragment = f.replace('gl_FragColor.rgb = mix( gl_FragColor.rgb, fogColor, fogFactor );', dunstFragment + '\n gl_FragColor.rgb = mix( gl_FragColor.rgb, fogColor, fogFactor );');
  chunks.tonemapping_pars_fragment = tp.replace('vec3 CustomToneMapping( vec3 color ) { return color; }', TONUNG_FUNKTION);
  gepatcht = true; return true;
}

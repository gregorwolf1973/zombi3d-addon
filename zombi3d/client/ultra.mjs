// 15.12. Grafikstufe „Ultra“ (Gregor: „Es soll ein richtiges 3D-Erlebnis werden“, für bessere PCs): Licht wie draußen statt gleichmäßig hell.
//  1. gestaffelte Sonnenschatten: drei Karten (nah fein, mittel, fern bis FERN m) statt einer Karte ±55 m; mittel und fern werden nur jedes n-te Bild neu gezeichnet
//  2. kräftigere Sonne, dunkleres und farbiges Himmelslicht im Schatten, Licht vom sonnigen Boden zurück
//  3. Himmel als gerechnete Kuppel (Verlauf, Sonnenhof, beschienene Wolken), der Dunst in der Ferne leuchtet zur Sonne hin; der Himmel spiegelt sich in glatten Flächen
//  4. Filmkurve statt weicher Schulter (client/nachbild.mjs zeichnet Ultra immer über die Nachbearbeitung)
// Die Shader-Bausteine werden beim Laden gewählt (ULTRA), die anderen Stufen bekommen kein Zeichen davon ab. Wechsel zu oder von Ultra: Seite neu laden (client/spiel.mjs).
import * as THREE from 'three';

// 21.12. Stufe „Eigene Einstellung“ (Gregor): Grundlage ist Ultra, die teuren Teile sind einzeln wählbar (client/eigengrafik.mjs). Vorgabe: teure Texturen aus, Schatten und Halme an
export const EIGEN_VORGABE = Object.freeze({ boden: false, schlamm: false, fein: false, wand: false, soldaten: false, schatten: true, gras: true, gefecht: false, unschaerfe: false });   // 26.12. gefecht, unschaerfe: client/gefechtsbild.mjs
const istUltra = q => q === 'ultra' || q === 'eigene';
export const eigenWerte = e => Object.fromEntries(Object.entries(EIGEN_VORGABE).map(([k, v]) => [k, typeof e?.[k] === 'boolean' ? e[k] : v]));
// welche Teile gelten: Ultra alle, „Eigene Einstellung“ die gewählten (?eigen=boden,gras legt sie für Messungen fest), sonst keiner
export function ultraTeile(suche, gespeichert) {
  const p = new URLSearchParams(suche); let e = {}; try { e = JSON.parse(gespeichert ?? '{}') ?? {}; } catch { /* unlesbar: Vorgabe */ }
  const q = p.get('qualitaet') || e.qualitaet, liste = p.has('eigen') ? p.get('eigen').split(',') : null;
  return Object.freeze(Object.fromEntries(Object.entries(eigenWerte(e.grafikEigen)).map(([k, v]) => [k, q === 'ultra' || (q === 'eigene' && (liste ? liste.includes(k) : v))])));
}
export const ultraGewuenscht = (suche, gespeichert) => { const q = new URLSearchParams(suche).get('qualitaet'); if (q) return istUltra(q); try { return istUltra(JSON.parse(gespeichert ?? '{}')?.qualitaet); } catch { return false; } };
const gespeichert = () => { try { return localStorage.getItem('zombi3d.einstellungen'); } catch { return null; } };
export const ULTRA = typeof location !== 'undefined' && typeof localStorage !== 'undefined' && ultraGewuenscht(location.search, gespeichert());
export const TEIL = ULTRA ? ultraTeile(location.search, gespeichert()) : ultraTeile('', null);   // 21.12. steht beim Laden der Seite fest
// 18.12. Licht von Ultra (Sonne, Himmelslicht, Dunst, Filmkurve, gerechneter Himmel) auch auf der festen Stufe „Hoch“, ohne die gestaffelten Schattenkarten.
// Gregor: auf Hoch wirkte die Welt trüb und flach. ?licht=alt schaltet zurück (Vergleich, Messung). Nicht auf „Automatisch“, „Mittel“ und „Niedrig“ (Tablet).
export const ultraLichtGewuenscht = (suche, gespeichert) => { const p = new URLSearchParams(suche); if (p.get('licht') === 'alt') return false; let q = p.get('qualitaet');
  if (!q) try { q = JSON.parse(gespeichert ?? '{}')?.qualitaet; } catch { q = null; } return istUltra(q) || q === 'hoch'; };
export const ULTRA_LICHT = ULTRA || (typeof location !== 'undefined' && typeof localStorage !== 'undefined' && ultraLichtGewuenscht(location.search, gespeichert()));

// halbe Kantenlänge (m) und Takt (jedes n-te Bild) je Schattenkarte
export const STAFFELN = [{ halb: 26, takt: 1 }, { halb: 80, takt: 2 }, { halb: 250, takt: 6 }];
export const SONNE_F = 1.95, HIMMEL_F = 0.74, BODEN_F = 0.2;   // Sonne stärker, Himmelslicht schwächer, Rückwurf vom sonnigen Boden

// 26.12. Gregor: „[Ein Mitspieler] hatte am Tag keinen Boden“ – Windows (Direct3D) erlaubt je Bildpunkt-Shader genau 16 Texturen, der Boden brauchte auf Ultra 21, auf Hoch 17. Die drei Schattenkarten
// liegen deshalb als Schichten in einem Texturfeld (eine Textur statt drei, in jedem Shader der Stufe). getShadow von three.js bleibt für einzelne Karten (Heldenbühne), feldSchatten ist dieselbe
// Rechnung mit Schichtnummer. tests/texturzahl_browser.test.mjs zählt nach.
const geteilt = o => { o.clone = function () { return this; }; o.z3dGleich = true; return o; };
export const SCHATTENFELD = { value: null };
function feldFassung(pars) {   // aus dem Baustein von three.js (schon mit den Änderungen von client/grafikbausteine.mjs) die Fassung für das Texturfeld ableiten
  const a = pars.indexOf('float getShadow('), kopf = 'float getShadow( sampler2D shadowMap, '; if (a < 0 || pars.slice(a, a + kopf.length) !== kopf) throw new Error('Ultra: getShadow passt nicht');
  let i = pars.indexOf('{', a), tiefe = 0; do { if (pars[i] === '{') tiefe++; else if (pars[i] === '}') tiefe--; i++; } while (tiefe > 0 && i < pars.length);
  const rumpf = pars.slice(a, i).replace(kopf, 'float feldSchatten( float schicht, ').replaceAll('texture2DCompare( shadowMap, ', 'feldTiefe( schicht, ').replace(/#if defined\( SHADOWMAP_TYPE_VSM \)[\s\S]*?#else|shadow = VSMShadow\( shadowMap[^;]*;/g, m => (m.endsWith('#else') ? '#if 0\n#else' : ''));
  if (/\bshadowMap\b/.test(rumpf)) throw new Error('Ultra: getShadow nutzt die Karte noch auf andere Weise');
  return `
uniform highp sampler2DArray z3dSchattenfeld;
float feldTiefe( float schicht, vec2 uv, float compare ) { return step( compare, unpackRGBAToDepth( texture( z3dSchattenfeld, vec3( uv, schicht ) ) ) ); }
${rumpf}
`;
}

const KASKADEN = pars => `
#if defined( USE_SHADOWMAP ) && NUM_DIR_LIGHT_SHADOWS > 2
${feldFassung(pars)}
float ultraRand( vec4 c ) { vec2 r = abs( c.xy / c.w - 0.5 ) * 2.0; return max( r.x, r.y ); }
float ultraSchatten() {
  float r0 = ultraRand( vDirectionalShadowCoord[ 0 ] ), r1 = ultraRand( vDirectionalShadowCoord[ 1 ] ), r2 = ultraRand( vDirectionalShadowCoord[ 2 ] ), s = 1.0;
  if ( r2 < 1.0 && r1 > 0.85 ) s = mix( feldSchatten( 2.0, directionalLightShadows[ 2 ].shadowMapSize, directionalLightShadows[ 2 ].shadowBias, 1.0, vDirectionalShadowCoord[ 2 ] ), 1.0, smoothstep( 0.8, 1.0, r2 ) );
  if ( r1 < 1.0 && r0 > 0.85 ) s = mix( feldSchatten( 1.0, directionalLightShadows[ 1 ].shadowMapSize, directionalLightShadows[ 1 ].shadowBias, 1.0, vDirectionalShadowCoord[ 1 ] ), s, smoothstep( 0.85, 1.0, r1 ) );
  if ( r0 < 1.0 ) s = mix( feldSchatten( 0.0, directionalLightShadows[ 0 ].shadowMapSize, directionalLightShadows[ 0 ].shadowBias, 1.0, vDirectionalShadowCoord[ 0 ] ), s, smoothstep( 0.85, 1.0, r0 ) );
  return s;
}
#endif
`;
const SONNENLICHT = `#if ( NUM_DIR_LIGHTS > 0 ) && defined( RE_Direct )
	getDirectionalLightInfo( directionalLights[ 0 ], directLight );
	#if defined( USE_SHADOWMAP ) && NUM_DIR_LIGHT_SHADOWS > 2
	if ( receiveShadow ) directLight.color *= ultraSchatten();
	#endif
	RE_Direct( directLight, geometryPosition, geometryNormal, geometryViewDir, geometryClearcoatNormal, material, reflectedLight );
#endif
`;
// Streulicht zur Sonne hin: gleich im Dunst der Flächen und am Horizont der Himmelskuppel
export const STREU = 'sonnenFarbe * ( 0.05 * pow( sonnenNaehe, 3.0 ) + 0.10 * pow( sonnenNaehe, 12.0 ) )';

export const FILMKURVE = `vec3 CustomToneMapping( vec3 color ) {
  vec3 x = max( color, 0.0 ) * toneMappingExposure * 0.86;
  x = ( x * ( 2.51 * x + 0.03 ) ) / ( x * ( 2.43 * x + 0.59 ) + 0.14 ) + 0.5 * x * exp( - 24.0 * x );   // Schatten nicht ins Schwarze kippen lassen: nachts muss man noch etwas erkennen
  float y = dot( x, vec3( 0.2126, 0.7152, 0.0722 ) );
  x = mix( vec3( y ), x, 0.96 );   // 20.12. Gregor (Farben prüfen): Winter, insgesamt matter (vorher 1,06)
  x *= mix( vec3( 0.97, 0.99, 1.03 ), vec3( 1.025, 1.0, 0.97 ), smoothstep( 0.1, 0.7, y ) );
  return clamp( x, 0.0, 1.0 );
}`;

const tausch = (chunks, name, alt, neu) => { if (!chunks[name].includes(alt)) throw new Error('Ultra: Baustein ' + name + ' passt nicht'); chunks[name] = chunks[name].replace(alt, () => neu); };
// nach bausteinePatchen (client/grafikbausteine.mjs) aufrufen
export function ultraPatchen(chunks = THREE.ShaderChunk, leicht = false) {   // leicht (18.12., Stufe „Hoch“): Licht, Dunst und Filmkurve von Ultra, aber ohne die gestaffelten Schattenkarten
  // eine Sonne, drei Schattenkarten
  if (!leicht) { const l = chunks.lights_fragment_begin, a = l.indexOf('#if ( NUM_DIR_LIGHTS > 0 ) && defined( RE_Direct )'), b = l.indexOf('#if ( NUM_RECT_AREA_LIGHTS > 0 )');
  if (a < 0 || b < a) throw new Error('Ultra: Baustein lights_fragment_begin passt nicht');
  chunks.lights_fragment_begin = l.slice(0, a) + SONNENLICHT + l.slice(b);
  const einzeln = 'uniform sampler2D directionalShadowMap[ NUM_DIR_LIGHT_SHADOWS ];', pars = chunks.shadowmap_pars_fragment;
  tausch(chunks, 'shadowmap_pars_fragment', einzeln, `#if NUM_DIR_LIGHT_SHADOWS < 3\n\t\t${einzeln}\n\t\t#endif`); chunks.shadowmap_pars_fragment += KASKADEN(pars);
  tausch(chunks, 'shadowmask_pars_fragment', '#if NUM_DIR_LIGHT_SHADOWS > 0', '#if NUM_DIR_LIGHT_SHADOWS > 2\n\tshadow *= receiveShadow ? ultraSchatten() : 1.0;\n\t#elif NUM_DIR_LIGHT_SHADOWS > 0');
  if (THREE.ShaderLib) for (const n of ['lambert', 'phong', 'standard', 'physical', 'toon', 'shadow']) THREE.ShaderLib[n].uniforms.z3dSchattenfeld = SCHATTENFELD; }
  tausch(chunks, 'lights_pars_begin', 'light.color = directionalLight.color;', `light.color = directionalLight.color * mix( 1.0, ${SONNE_F.toFixed(2)}, smoothstep( 0.25, 1.0, directionalLight.color.g ) );`);
  // Himmelslicht: tags schwächer und oben stärker als an der Seite; dazu warmes Licht vom Boden, den die Sonne trifft. Nachts (skyColor dunkel) bleibt es beim Alten.
  tausch(chunks, 'lights_pars_begin', 'vec3 irradiance = mix( hemiLight.groundColor, hemiLight.skyColor, hemiDiffuseWeight );', `float tagU = smoothstep( 0.3, 1.0, hemiLight.skyColor.g );
		vec3 irradiance = mix( hemiLight.groundColor, hemiLight.skyColor * mix( vec3( 1.0 ), vec3( 0.86, 0.97, 1.14 ), tagU ), hemiDiffuseWeight ) * mix( 1.0, ${HIMMEL_F.toFixed(2)}, tagU );
		#if NUM_DIR_LIGHTS > 0
		float sonneOben = max( dot( hemiLight.direction, directionalLights[ 0 ].direction ), 0.0 );
		irradiance += tagU * directionalLights[ 0 ].color * ( ${BODEN_F.toFixed(2)} * sonneOben * ( 1.0 - hemiDiffuseWeight ) * vec3( 1.0, 0.95, 0.8 ) + 0.07 * max( dot( normal, directionalLights[ 0 ].direction ) * 0.6 + 0.4, 0.0 ) );
		#endif`);
  // Spiegelung des Himmels nur als Glanz, das diffuse Himmelslicht kommt weiter vom HemisphereLight (gleich für alle Materialarten)
  tausch(chunks, 'envmap_physical_pars_fragment', 'return PI * envMapColor.rgb * envMapIntensity;', 'return vec3( 0.0 );');
  // Dunst: weniger Grau in der Nähe, zur Sonne hin leuchtend
  const f = 'gl_FragColor.rgb = mix( gl_FragColor.rgb, fogColor, fogFactor );';
  tausch(chunks, 'fog_fragment', f, `vec3 fogF = fogColor;
 #if ( defined( STANDARD ) || defined( LAMBERT ) ) && defined( RE_Direct ) && NUM_DIR_LIGHTS > 0
 { float sonnenNaehe = max( dot( normalize( - vViewPosition ), directionalLights[ 0 ].direction ), 0.0 ); vec3 sonnenFarbe = directionalLights[ 0 ].color; fogF += ${STREU}; }
 #endif
 gl_FragColor.rgb = mix( gl_FragColor.rgb, fogF, fogFactor );`);
  chunks.fog_fragment = chunks.fog_fragment.replace(/float dunst = [0-9.]+ \* \( 1\.0 - exp\( - vFogDepth \/ [0-9.]+ \) \)/, 'float dunst = 0.38 * ( 1.0 - exp( - vFogDepth / 260.0 ) )');
  const t = chunks.tonemapping_pars_fragment, t0 = t.indexOf('vec3 CustomToneMapping'); chunks.tonemapping_pars_fragment = t.slice(0, t0) + FILMKURVE;
}

// zwei weitere Schattenlichter neben der Sonne (ohne eigenes Licht – nur ihre Karten zählen). Die Sonne selbst trägt die nahe Karte.
export class Kaskaden {
  constructor(scene, sonne, karte = 2048) {
    const feld = this.feld = new THREE.WebGLArrayRenderTarget(karte, karte, STAFFELN.length); feld.texture.name = 'schattenfeld'; geteilt(feld.texture); SCHATTENFELD.value = feld.texture;   // Tiefenpuffer: einer für alle Schichten
    this.sonne = sonne; this.lichter = STAFFELN.map((st, i) => {
      const l = i ? new THREE.DirectionalLight(0x000000, 1) : sonne; l.castShadow = true; l.shadow.mapSize.set(karte, karte); l.shadow.map?.dispose(); l.shadow.map = feld; l.shadow.z3dSchicht = i;
      Object.assign(l.shadow.camera, { left: -st.halb, right: st.halb, top: st.halb, bottom: -st.halb, near: 1, far: 620 }); l.shadow.camera.updateProjectionMatrix();
      l.shadow.bias = -0.00012 * (1 + i); l.shadow.normalBias = [0.03, 0.09, 0.3][i]; if (i) { l.shadow.autoUpdate = false; l.shadow.needsUpdate = true; scene.add(l, l.target); } return l;
    });
    this.bild = 0; this.alt = new THREE.Vector3(1e9, 0, 0);
  }
  folgt(x, y, z, richtung) {
    this.bild++; const gedreht = this.alt.distanceToSquared(richtung) > 1e-4; if (gedreht) this.alt.copy(richtung);
    this.lichter.forEach((l, i) => {
      const st = STAFFELN[i]; if (i && !gedreht && this.bild % st.takt !== i % st.takt) return;
      const t = st.halb * 2 / l.shadow.mapSize.x; _r.setFromUnitVectors(_z, richtung); _q.copy(_r).invert();   // im Lichtraum auf ganze Bildpunkte der Karte einrasten: kein Flimmern beim Gehen
      _p.set(x, y, z).applyQuaternion(_q); _p.x = Math.round(_p.x / t) * t; _p.y = Math.round(_p.y / t) * t; _p.applyQuaternion(_r);
      l.target.position.copy(_p); l.position.copy(_p).addScaledVector(richtung, 300); if (i) l.shadow.needsUpdate = true;
    });
  }
}
const _p = new THREE.Vector3(), _z = new THREE.Vector3(0, 0, 1), _r = new THREE.Quaternion(), _q = new THREE.Quaternion();

// ---- Himmelskuppel ---------------------------------------------------------------------------------------------------------------------------------------------
function rauschBild(b = 256) {   // kachelbares Zufallsbild (weich abgetastet); fester Zufall, jeder sieht dieselben Wolken
  let saat = 977; const d = new Uint8Array(b * b); for (let i = 0; i < d.length; i++) d[i] = (saat = (saat * 16807) % 2147483647) & 255;
  const t = new THREE.DataTexture(d, b, b, THREE.RedFormat); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.magFilter = THREE.LinearFilter; t.minFilter = THREE.LinearMipmapLinearFilter; t.generateMipmaps = true; t.needsUpdate = true; return t;
}
const KUPPEL_VS = 'varying vec3 vR; void main() { vR = position; vec4 p = projectionMatrix * mat4( mat3( modelViewMatrix ) ) * vec4( position, 1.0 ); gl_Position = p.xyww; }';
const KUPPEL_FS = `varying vec3 vR; uniform sampler2D tRausch; uniform vec3 uHorizont, uZenit, uSonne, sonnenFarbe; uniform float uWolken, uZeit, uTag, uDecke, uHell, uRegen, uWeiss;
float n2( vec2 p ) { return texture2D( tRausch, p / 256.0 ).r; }
float fbm( vec2 p ) { float s = 0.0, a = 0.5; for ( int i = 0; i < 6; i ++ ) { vec2 g = floor( p ), f = fract( p ); f = f * f * ( 3.0 - 2.0 * f ); s += a * n2( g + f + 0.5 ); p = mat2( 1.62, 1.18, -1.18, 1.62 ) * p + 17.3; a *= 0.5; } return s; }
float ballen( vec2 p ) { float s = 0.0, a = 0.6; for ( int i = 0; i < 3; i ++ ) { vec2 g = floor( p ), f = fract( p ); f = f * f * ( 3.0 - 2.0 * f ); s += a * n2( g + f + 0.5 ); p = mat2( 1.62, 1.18, -1.18, 1.62 ) * p * 1.1 + 9.1; a *= 0.45; } return s / 0.96; }
float dichte( vec2 p ) { float w = fbm( p * 0.35 + 5.0 ); return fbm( p + w * 1.4 ) * 0.72 + w * 0.28; }
void main() {
  vec3 d = normalize( vR ); float h = max( d.y, 0.0 ), sonnenNaehe = max( dot( d, uSonne ), 0.0 );
  vec3 c = mix( uHorizont, uZenit, 1.0 - exp( - h * 4.2 ) );
  c += ${STREU} * ( 1.0 - 0.5 * h ) * ( 1.0 - uDecke );
  if ( uWolken > 0.01 && d.y > 0.0 ) {
    vec2 p = d.xz * 2.6 / ( h + 0.16 ) + vec2( uZeit * 0.011, uZeit * 0.004 );
    float schwelle = mix( 0.62, 0.30, uWolken ), v = dichte( p ), w = smoothstep( schwelle, schwelle + 0.17, v );
    float zurSonne = dichte( p + uSonne.xz * 0.28 ), dick = smoothstep( schwelle, schwelle + 0.32, v );
    float licht = clamp( 0.62 + ( v - zurSonne ) * 3.4, 0.0, 1.0 ) * ( 1.0 - 0.45 * dick );   // zur Sonne hin hell, dicke Mitte und abgewandte Seite grau
    vec3 schatten = mix( uHorizont, vec3( dot( uHorizont, vec3( 0.333 ) ) ), 0.5 ) * 0.78;
    vec3 wf = mix( schatten, uHell * ( vec3( 0.32 ) + sonnenFarbe * 0.42 ), licht ); wf += sonnenFarbe * pow( sonnenNaehe, 24.0 ) * 0.35 * ( 1.0 - dick );
    wf = mix( wf, schatten * 0.8, uDecke );
    if ( uRegen > 0.01 ) {   // 19.12. Gregor (Bilder Regenwolken): dunkle, tief hängende Decke in Schiefergrau mit Wülsten – unten dichter und dunkler, dazwischen etwas heller
      vec2 q = d.xz * 1.1 / ( h + 0.18 ) + vec2( uZeit * 0.012, uZeit * 0.005 ); float b = ballen( q * 2.2 + 3.0 ), b2 = ballen( q * 2.2 + 3.0 + vec2( 0.12, 0.18 ) );
      float wulst = smoothstep( 0.35, 0.8, b ), kante = clamp( 0.5 + ( b2 - b ) * 3.5, 0.0, 1.0 );
      vec3 schiefer = vec3( dot( uHorizont, vec3( 0.333 ) ) ) * vec3( 0.46, 0.49, 0.55 ) * uHell;
      vec3 rf = schiefer * ( 1.0 - 0.5 * wulst ) * ( 0.75 + 0.5 * kante ) * ( 0.85 + 0.15 * fbm( q * 6.0 ) );
      wf = mix( wf, rf, uRegen ); w = mix( w, 1.0, uRegen );
    }
    c = mix( c, wf, w * smoothstep( mix( 0.015, -0.01, uRegen ), mix( 0.16, 0.24, uRegen ), d.y ) * 0.96 );   // 26.12. Regendunst bis rund 12° über den Horizont (vorher 4°): ferne Kräne leuchteten in Nebelfarbe vor der dunklen Decke
  }
  float scheibe = smoothstep( 0.99985, 0.99993, dot( d, uSonne ) ); c += sonnenFarbe * ( scheibe * 14.0 + 0.35 * pow( sonnenNaehe, 900.0 ) + 0.10 * pow( sonnenNaehe, 120.0 ) ) * ( 1.0 - uDecke );
  if ( d.y < 0.0 ) c = mix( c, uHorizont * vec3( 0.5, 0.48, 0.42 ), smoothstep( 0.0, -0.12, d.y ) * uTag );   // unter dem Horizont: Boden (nur für die Spiegelungen zu sehen)
  c = mix( c, uHorizont, uWeiss );   // 26.12. Schneesturm: Himmel und Ferne gehen ineinander über
  gl_FragColor = vec4( c, 1.0 );
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
}`;
export class HimmelsKuppel {
  constructor(scene, renderer) {
    this.scene = scene; this.renderer = renderer; this.u = { tRausch: { value: rauschBild() }, uHorizont: { value: new THREE.Color() }, uZenit: { value: new THREE.Color() }, uSonne: { value: new THREE.Vector3(0, 1, 0) }, sonnenFarbe: { value: new THREE.Color() }, uWolken: { value: 0.3 }, uZeit: { value: 0 }, uWeiss: { value: 0 }, uTag: { value: 1 }, uDecke: { value: 0 }, uHell: { value: 1 }, uRegen: { value: 0 } };
    this.mat = new THREE.ShaderMaterial({ uniforms: this.u, vertexShader: KUPPEL_VS, fragmentShader: KUPPEL_FS, side: THREE.BackSide, depthWrite: false, depthFunc: THREE.LessEqualDepth });
    this.netz = new THREE.Mesh(new THREE.SphereGeometry(1, 48, 24), this.mat); this.netz.frustumCulled = false; this.netz.renderOrder = 1000; this.netz.name = 'himmelskuppel';   // nach allem Undurchsichtigen: nur was frei bleibt, kostet Bildpunkte
    scene.add(this.netz); this.spiegelT = 0; this.spiegelAlt = ''; this.pm = null;
  }
  // nach szene.lichtSetzen: fertige Farben (mit Wetter) übernehmen
  licht({ himmel, sonne, richtung, sonneAktiv = true, dunkel, bew, warm = 0, nass = 0, regen = 0, sturm = 0 }) {
    this.u.uRegen.value = THREE.MathUtils.smoothstep(regen, 0.05, 0.6);
    const u = this.u, decke = THREE.MathUtils.smoothstep(bew, 0.45, 0.9) * (1 - 0.2 * dunkel); u.uHorizont.value.copy(himmel);
    u.uZenit.value.setRGB(himmel.r * 0.34, himmel.g * 0.50, himmel.b * 0.80).lerp(himmel, Math.max(dunkel, 0.75 * decke)); if (warm > 0) u.uHorizont.value.lerp(_f.setRGB(0.95, 0.55, 0.3), 0.25 * warm * (1 - decke) * (1 - dunkel));
    u.uSonne.value.copy(richtung); u.sonnenFarbe.value.copy(sonne.color).multiplyScalar(sonneAktiv ? Math.min(1.9, sonne.intensity) * (1 - dunkel) : 0);   // 21.12. Gregor: „Der Mond sieht aus wie der Todesstern“ – nachts ist die Lichtquelle der Mond, dort keine Sonnenscheibe malen (den Mond zeichnet client/himmel.mjs)
    u.uWeiss.value = THREE.MathUtils.smoothstep(sturm, 0.1, 0.7); u.uWolken.value = THREE.MathUtils.clamp(0.22 + bew * 0.85 + nass * 0.4, 0, 1); u.uDecke.value = decke; u.uTag.value = 1 - dunkel; u.uHell.value = 1 - 0.95 * dunkel;
    this.renderer.toneMappingExposure = 1 + 0.4 * decke * (1 - dunkel) * (1 - 0.75 * u.uRegen.value);   // 19.12. bei Regen nicht aufhellen (Gregor: Regen zu hell)   // bei dichten Wolken gewöhnt sich das Auge ans trübe Licht
  }
  // jedes Bild; die Spiegelung (kleines Rundumbild des Himmels) nur neu, wenn sich das Licht merklich geändert hat, höchstens alle 4 s
  aktualisieren(dt) {
    this.u.uZeit.value = (this.u.uZeit.value + dt) % 20000; this.spiegelT -= dt; if (this.spiegelT > 0) return; this.spiegelT = 4;
    const s = this.u, k = [s.uHorizont.value.r, s.uHorizont.value.g, s.uSonne.value.x, s.uSonne.value.y, s.uDecke.value, s.uWolken.value].map(v => v.toFixed(2)).join(); if (k === this.spiegelAlt) return; this.spiegelAlt = k;
    const R = this.renderer, tm = R.toneMapping; this.pm ??= new THREE.PMREMGenerator(R); this.kopie ??= (() => { const sc = new THREE.Scene(), m = new THREE.Mesh(this.netz.geometry, this.mat); m.scale.setScalar(50); m.frustumCulled = false; sc.add(m); return sc; })();
    // 20.12. Start-Ruckeln: pm.fromScene legte bei jedem Aufruf ein eigenes Hintergrund-Material an und warf es danach weg – alle 4 s ein frisch übersetzter Shader
    // (unter Windows/D3D11 spürbar). Jetzt selbst in einen bleibenden Würfel zeichnen und nur noch filtern (fromCubemap: dessen Materialien bleiben).
    this.wuerfel ??= new THREE.WebGLCubeRenderTarget(256, { type: THREE.HalfFloatType, generateMipmaps: false }); this.wuerfelKamera ??= new THREE.CubeCamera(0.1, 100, this.wuerfel);
    const alt = R.getRenderTarget(); R.toneMapping = THREE.NoToneMapping; this.wuerfelKamera.update(R, this.kopie); R.toneMapping = tm; R.setRenderTarget(alt);
    const ziel = this.pm.fromCubemap(this.wuerfel.texture); R.setRenderTarget(alt); this.scene.environment = ziel.texture; this.ziel?.dispose(); this.ziel = ziel;
  }
}
const _f = new THREE.Color();

// Hauswand (client/haeuser.mjs): Körnung des Putzes, Fugen von Klinker und Brettern als Relief – erst im Streiflicht sieht die Wand nach Material aus. wRel = Höhe in m, setzt WAND_RELIEF_FARBE
// 16.12. dazu, was man auch aus 10–40 m sieht: Wolken und Wischspuren im Putz, Regenläufer unter der Dachkante, Spritzwasser und Algen am Sockel, Fallrohr an einer Hausecke
export const WAND_RELIEF_FARBE = `
        { float nahW = 1.0 - clamp( fwidth( u ) * 26.0 + fwidth( v ) * 26.0 - 0.5, 0.0, 1.0 ), wpx = max( fwidth( u ), fwidth( v ) ), putzig = plaster * ( 1.0 - step( 0.5, kl ) );
          float pz = putzT( vWUv * 0.5 ).g + 0.6 * putzT( vWUv.yx * 1.9 + 0.37 ).g, korn = vn( vec2( u, v ) * 95.0 ) + 0.6 * vn( vec2( u, v ) * 210.0 + 3.0 );
          wRel = plaster * ( pz * 0.010 + korn * 0.0011 * nahW ) * mix( 1.0, 0.55, neu ) + isWood * texH.g * 0.004;
          if ( kl > 0.5 ) wRel = 0.006 * smoothstep( 0.0, 0.14, fract( v / 0.085 ) ) * smoothstep( 0.0, 0.05, fract( u / 0.25 + 0.5 * mod( floor( v / 0.085 ), 2.0 ) ) ) * ( 1.0 - weit ) + korn * 0.0012 * nahW;
          if ( og > 0.5 ) wRel += 0.008 * smoothstep( 0.0, 0.09, fract( v / 0.17 ) ) * ( 1.0 - weit );
          float beul = fbm( vec2( u, v ) * 0.9 + 3.7 ); wRel += plaster * beul * 0.012 * ( 1.0 - 0.6 * neu );   // leicht wellige Fläche
          float gross = fbm( vec2( u * 0.35, v * 0.28 ) + 31.0 ), wisch = fbm( vec2( u * 2.6, v * 5.5 ) + 11.0 ), alt = mix( 1.0, 0.6, neu );
          c *= mix( 1.0, ( 0.80 + 0.36 * gross ) * ( 0.91 + 0.18 * wisch ), putzig * alt );
          c = mix( c, c * vec3( 0.86, 0.90, 0.84 ), putzig * alt * smoothstep( 0.5, 0.75, gross ) );
          float laeufer = smoothstep( 0.42, 0.8, vn( vec2( u * 2.3, v * 0.16 ) + 41.0 ) ) * ( 0.4 + 0.6 * vn( vec2( u * 9.0, v * 0.3 ) ) ) * exp( - max( top, 0.0 ) * 0.55 ) * step( 0.0, top ); c *= 1.0 - 0.42 * laeufer * putzig * alt;
          float nass = exp( - max( v, 0.0 ) * 2.6 ) * ( 0.45 + 0.9 * vn( vec2( u * 1.4, v * 2.0 ) + 7.0 ) ); c = mix( c, c * vec3( 0.50, 0.52, 0.42 ), clamp( nass, 0.0, 1.0 ) * 0.8 * alt * ( 1.0 - isMetal ) );
          if ( vWm.z > 5.0 && mt < 0.5 && gz < 0.5 ) {
            c *= 1.0 - 0.5 * exp( - max( top, 0.0 ) * 12.0 ) * step( 0.0, top );   // Schatten unter der Dachkante
            float ende = fract( vWm.y * 0.37 + vWm.z * 1.7 ) < 0.5 ? vWm.x + 0.28 : vWm.y - 0.28;   // Fallrohr: an einem Ende jeder längeren Wand
            if ( vWm.y - vWm.x > 6.5 ) { float ru = u - ende, rr = abs( ru ) / 0.055, rohr = smoothstep( 1.0 + wpx * 12.0, 1.0 - wpx * 12.0, rr ) * step( 0.0, top );
              float schelle = smoothstep( 0.035 + wpx, 0.025, abs( fract( v / 1.9 + 0.3 ) - 0.5 ) * 1.9 ) * smoothstep( 1.35, 1.25, rr );
              c *= 1.0 - 0.45 * ( 1.0 - smoothstep( 1.0, 2.8, rr ) ) * ( 1.0 - rohr );
              c = mix( c, vec3( 0.20, 0.205, 0.20 ) * ( 0.55 + 0.45 * sqrt( max( 1.0 - rr * rr, 0.0 ) ) ) * ( 0.9 + 0.2 * vn( vec2( u * 20.0, v * 1.5 ) ) ), max( rohr, schelle * 0.9 ) );
              wRel = mix( wRel, 0.055 * sqrt( max( 1.0 - rr * rr, 0.0 ) ) + 0.004 * schelle, rohr ); blechU = max( blechU, rohr ); } } }`;
// 26.12. Beschossene Wände (Kriegskarte, russ > 0.2): abgeplatzter Putz mit freigelegtem Mauerwerk, Unterputz am Rand der Platzer, Risse. Setzt abPutz (0…1, Tiefe fürs Relief); steht vor Ruß
// und Einschüssen, damit beides darüber liegt. Mehr am Sockel, an Hausecken und unter der Dachkante; Holz, Blech, Klinker und Hallen bleiben aus.
export const WAND_ABNUTZUNG = `
        if ( russ < 0.8 ) russV = min( v, 3.5 );   // hohe Häuser: Rußfahnen statt ganz schwarzer Obergeschosse
        float abPutz = 0.0, abRand = 0.0, abW = max( fwidth( u ), fwidth( v ) );
        if ( russ > 0.2 && rev < 0.5 && plaster > 0.5 && kl < 0.5 && fArt < 0.5 ) {
          float stark = smoothstep( 0.25, 0.8, russ );
          float feld = fbm( vec2( u, v ) * 0.62 + 51.0 ) + 0.15 * ( vn( vec2( u, v ) * 4.7 + 3.0 ) - 0.5 ) + 0.07 * ( vn( vec2( u, v ) * 16.0 + 9.0 ) - 0.5 );
          feld += 0.13 * exp( - max( v, 0.0 ) * 1.3 ) + 0.09 * exp( - du * 2.2 ) + 0.06 * exp( - max( top, 0.0 ) * 1.5 ) * step( 0.0, top );
          float grenze = mix( 0.735, 0.625, stark ), weich = 0.008 + abW * 0.35;
          abPutz = smoothstep( grenze - weich, grenze + weich, feld ); abRand = smoothstep( grenze - 0.045 - weich, grenze - 0.045 + weich, feld );
          float reihe = floor( v / 0.085 ), sx = u / 0.25 + 0.5 * mod( reihe, 2.0 ), st = h21( vec2( floor( sx ), reihe ) + 0.5 );
          float stein = smoothstep( 0.0, 0.16, fract( v / 0.085 ) ) * smoothstep( 0.0, 0.055, fract( sx ) );
          vec3 zieg = mix( vec3( 0.30, 0.115, 0.065 ), vec3( 0.42, 0.20, 0.12 ), st ) * ( 0.78 + 0.44 * nS ), moertel = vec3( 0.40, 0.375, 0.33 ) * ( 0.8 + 0.4 * nM );
          vec3 mauer = mix( mix( moertel, zieg, stein ), mix( moertel, vec3( 0.36, 0.158, 0.093 ), 0.8 ), weit );
          mauer = mix( mauer, moertel * 0.95, 0.75 * smoothstep( 0.56, 0.62, vn( vec2( u, v ) * 2.7 + 61.0 ) + 0.16 * ( vn( vec2( u, v ) * 19.0 ) - 0.5 ) + 0.08 * ( nS - 0.5 ) ) );   // Reste vom Unterputz auf den Steinen
          c = mix( c, vec3( 0.40, 0.375, 0.335 ) * ( 0.82 + 0.36 * nS ), abRand * 0.9 );
          c = mix( c, mauer, abPutz );
          c *= 1.0 - 0.5 * abPutz * ( 1.0 - smoothstep( grenze, grenze + 0.022 + abW, feld ) );   // Schatten der Putzkante
          float r1 = abs( fbm( vec2( u * 0.42, v * 0.5 ) + 77.0 ) - 0.5 ) + 0.012 * vn( vec2( u, v ) * 9.0 ), riss = ( 1.0 - smoothstep( 0.0065, 0.0095 + abW * 0.35, r1 ) ) * smoothstep( 0.42, 0.62, vn( vec2( u, v ) * 0.4 + 5.0 ) ) * ( 1.0 - abPutz );
          c *= 1.0 - riss * mix( 0.72, 0.3, clamp( abW * 40.0, 0.0, 1.0 ) ) * ( 0.4 + 0.6 * stark );
          abPutz = max( abPutz, riss * 0.4 );
        }`;
export const WAND_RELIEF_NORMAL = `#include <normal_fragment_maps>
 { vec3 pdx = dFdx( - vViewPosition ), pdy = dFdy( - vViewPosition ); float hx = dFdx( wRel ), hy = dFdy( wRel ); vec3 r1 = cross( pdy, normal ), r2 = cross( normal, pdx ); float det = dot( pdx, r1 );
   vec3 nR = abs( det ) * normal - sign( det ) * ( hx * r1 + hy * r2 ); float lR = dot( nR, nR ); if ( lR > 0.0 && lR < 1e20 ) normal = nR / sqrt( lR ); }`;   // det = 0 (Fläche genau von der Kante): sonst ungültiger Bildpunkt

// Fensterscheiben (client/nachtlicht.mjs): statt der gemalten Glanzstreifen spiegelt sich der Himmel (scene.environment) und das Haus gegenüber (gerechnete Fassade in 24 m Abstand, mit Parallaxe)
export const GLAS_VS = ' { vec4 wG = modelMatrix * instanceMatrix * vec4( transformed, 1.0 ); vGw = wG.xyz; vGx = normalize( ( modelMatrix * instanceMatrix )[ 0 ].xyz ); }';
export const GLAS_SPIEGEL = `
  if ( gl_FrontFacing && nlSt > 0.5 && vArt.y < 0.5 ) {
    vec3 rw = vRd; rw.z = max( - rw.z, 0.02 ); vec2 welle = ( vec2( fract( vFg.z * 91.0 ), fract( vFg.z * 57.0 ) ) - 0.5 ) * 0.05 + 0.006 * sin( vGuv.yx * 5.0 + vFg.z * 40.0 ); rw.xy += welle * length( vRd );   // jede Scheibe steht ein wenig anders
    float l = 24.0 / rw.z, hx = dot( vGw, vGx ) + rw.x * l, hy = vGw.y + rw.y * l - ( cameraPosition.y - 1.7 );
    float hausNr = floor( hx / 17.0 ), z1 = fract( sin( hausNr * 12.9898 + 4.1 ) * 43758.5453 ), z2 = fract( sin( hausNr * 78.233 + 1.7 ) * 43758.5453 ), hoch = z1 < 0.22 ? 2.5 + 3.0 * z2 : 8.0 + 6.0 * z1, aw2 = fwidth( hx ) + fwidth( hy ) + 0.05;
    spiegelHaus = smoothstep( hoch + aw2, hoch - aw2, hy ) * smoothstep( 90.0, 40.0, l ) * step( 0.0, fract( hx / 17.0 ) - 0.08 ) ;
    vec2 fe = vec2( fract( hx / 2.9 ) - 0.5, fract( hy / 2.8 ) - 0.5 ); float scheibeG = smoothstep( 0.2, 0.17, abs( fe.x ) ) * smoothstep( 0.25, 0.22, abs( fe.y ) ) * step( 0.3, hy ) * smoothstep( 2.5, 0.8, aw2 );
    vec3 fassade = mix( vec3( 0.42, 0.38, 0.31 ), vec3( 0.36, 0.37, 0.39 ), z2 ) * ( 0.75 + 0.35 * z1 ); fassade = mix( fassade, vec3( 0.10, 0.12, 0.15 ), scheibeG ); fassade = mix( vec3( 0.10, 0.13, 0.05 ), fassade, smoothstep( 0.0, 1.2, hy ) );
    spiegelFarbe = fassade * 0.75 * max( 1.0 - nlFe.x, 0.0 );
  }`;
export const GLAS_LICHT = `#include <lights_fragment_end>
  if ( gl_FrontFacing && nlSt > 0.5 && vArt.y < 0.5 ) {
    float nvG = clamp( dot( normal, geometryViewDir ), 0.0, 1.0 ), fr = ( 0.16 + 0.84 * pow( 1.0 - nvG, 5.0 ) ) * ( 1.0 - lochA ) * ( 1.0 - 0.8 * rissA );   // Isolierglas: vier Flächen spiegeln, zusammen rund 16 %
    #ifdef USE_ENVMAP
    vec3 rv = ( vec4( reflect( - geometryViewDir, normal ), 0.0 ) * viewMatrix ).xyz; rv.xy += ( vec2( fract( vFg.z * 91.0 ), fract( vFg.z * 57.0 ) ) - 0.5 ) * 0.05; vec3 himmelG = textureCubeUV( envMap, normalize( rv ), 0.04 ).rgb * envMapIntensity;
    reflectedLight.indirectSpecular = mix( himmelG, spiegelFarbe, spiegelHaus ) * fr;
    #endif
    diffuseColor.a = max( diffuseColor.a, fr );
  }`;

// Laub: beide Blattseiten gleich (die Normalen zeigen von der Kronenmitte nach außen), gegen die Sonne leuchtet es durch
export function laubLicht(mat) {
  if (mat.userData.z3dLaubLicht === mat.uuid) return mat; mat.userData.z3dLaubLicht = mat.uuid; mat.userData.rundum = true; const vorher = Object.hasOwn(mat, 'onBeforeCompile') ? mat.onBeforeCompile : null, schluessel = Object.hasOwn(mat, 'customProgramCacheKey') ? mat.customProgramCacheKey : null;
  mat.onBeforeCompile = (sh, r) => {
    vorher?.call(mat, sh, r);
    sh.fragmentShader = sh.fragmentShader.replace('#include <normal_fragment_begin>', 'vec3 normal = normalize( vNormal ); vec3 nonPerturbedNormal = normal;').replace('#include <lights_fragment_begin>', `#include <lights_fragment_begin>
 { float durch = pow( max( dot( - geometryViewDir, directLight.direction ), 0.0 ), 2.0 ); reflectedLight.directDiffuse += directLight.color * diffuseColor.rgb * vec3( 1.15, 1.2, 0.55 ) * RECIPROCAL_PI * ( 0.12 + 0.75 * durch ); }`);
  };
  mat.customProgramCacheKey = () => (schluessel ? schluessel.call(mat) : '') + '|laubLicht'; return mat;
}

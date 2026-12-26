// 26.12.2026 LVL4 Wetrowsk (gemeinsam/levelkatalog.mjs jahr: 'schnee'): Schneedecke auf allem, was draußen steht. Kein eigenes Netz: Der Schnee wird im Material gerechnet – oben auf den Flächen
// (Normale zeigt nach oben), an der Wetterseite angeweht, aus der Weltlage, damit er über Teilstücke hinwegläuft. Nur ausdrücklich genannte Materialien bekommen ihn (verschneit, schneeAuf):
// In den Häusern, auf Figuren und Waffen liegt keiner. Andere Level: die Funktionen geben das Material unverändert zurück, kein Shader ändert sich.
// Boden: SCHNEE_BODEN, eingesetzt in die Bodenshader (client/gezeichnetboden.mjs, client/bodenultra.mjs): Fahrbahnen mit Reifenspuren, Gehwege zertreten, Wiesen verweht; im Sturm Schneefegen.
import { SCHNEE } from './winterfarbe.mjs';
export { SCHNEE };
export const FEGEN = { value: { x: -0.85, y: 0.52, z: 0, w: 0 } };   // Windrichtung (Welt x, z), Sturm 0…1, zurückgelegter Weg in m; gesetzt von client/wirkungen.mjs. {x, y, z, w} genügt three.js als vec4
export const SCHNEE_WEISS = [0.735, 0.81, 0.915];
const F = v => v.toFixed(3), WEISS = `vec3(${SCHNEE_WEISS.map(F).join(', ')})`;

const RAUSCH = `
float zsH( vec2 p ) { vec3 q = fract( vec3( p.xyx ) * 0.1031 ); q += dot( q, q.yzx + 33.33 ); return fract( ( q.x + q.y ) * q.z ); }
float zsN( vec2 p ) { vec2 i = floor( p ), f = fract( p ); f = f * f * ( 3.0 - 2.0 * f ); return mix( mix( zsH( i ), zsH( i + vec2( 1.0, 0.0 ) ), f.x ), mix( zsH( i + vec2( 0.0, 1.0 ) ), zsH( i + vec2( 1.0, 1.0 ) ), f.x ), f.y ); }
`;
// menge: Deckung oben (0…1); seite: angeweht an der Wetterseite (Nordost)
// karte: Luftbild als Boden – auf dunklem, farblosem Grund (Fahrbahnen, Gleise) liegt weniger
const decke = (menge, seite, glanz, karte) => `
{
  vec3 zn = ( vec4( normal, 0.0 ) * viewMatrix ).xyz, zw = cameraPosition - ( vec4( vViewPosition, 0.0 ) * viewMatrix ).xyz;
  float znah = 1.0 - smoothstep( 25.0, 70.0, length( vViewPosition ) ), zr = zsN( zw.xz * 0.9 + zw.y * 0.31 ) * 0.6 + 0.4 * mix( 0.5, zsN( zw.xz * 4.3 + zw.y * 1.7 ), znah );
  float zs = smoothstep( 0.32, 0.6, zn.y + ( zr - 0.5 ) * 0.42 ) * smoothstep( 0.08, 0.3, dot( nonPerturbedNormal, viewMatrix[ 1 ].xyz ) ) * ${F(menge)};   // nonPerturbedNormal: Fugen einer Wand (Normalkarte) fangen keinen Schnee
  ${seite > 0 ? `zs = max( zs, ${F(seite)} * smoothstep( 0.3, 0.85, dot( zn, vec3( 0.83, 0.12, - 0.54 ) ) ) * smoothstep( 0.38, 0.72, zsN( vec2( zw.x + zw.z, zw.y * 1.2 ) * 1.6 ) * 0.7 + zr * 0.3 ) );` : ''}
  ${karte ? 'zs *= mix( 0.38, 1.0, smoothstep( 0.05, 0.12, dot( diffuseColor.rgb, vec3( 0.333 ) ) ) );' : ''}
  diffuseColor.rgb = mix( diffuseColor.rgb, ${WEISS} * ( 0.9 + 0.14 * zr ), zs );
  ${glanz ? 'roughnessFactor = mix( roughnessFactor, 0.82, zs ); metalnessFactor *= 1.0 - zs;' : ''}
}
`;
const STELLEN = ['lights_lambert_fragment', 'lights_physical_fragment', 'lights_phong_fragment', 'lights_toon_fragment'];
export function schneeEinbauen(sh, { menge = 1, seite = 0.35, karte = false } = {}) {
  if (/\bzsN\(/.test(sh.fragmentShader)) return false;
  const st = STELLEN.find(s => sh.fragmentShader.includes(`#include <${s}>`)); if (!st) return false;
  sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>' + RAUSCH).replace(`#include <${st}>`, decke(menge, seite, st === 'lights_physical_fragment', karte) + `#include <${st}>`); return true;
}
// Material verschneien. Reihenfolge egal: wer danach onBeforeCompile oder customProgramCacheKey setzt (auch als Kette um das vorige), läuft weiter, der Schnee kommt immer zuletzt
const FERTIG = new WeakSet();
export function verschneit(mat, o = {}, an = SCHNEE) {
  if (!an || !mat) return mat;
  if (Array.isArray(mat)) { for (const m of mat) verschneit(m, o, an); return mat; }
  if (FERTIG.has(mat) || mat.isShaderMaterial || mat.isMeshBasicMaterial || mat.transparent || mat.userData?.keinSchnee) return mat; FERTIG.add(mat);
  const { menge = 1, seite = 0.35, karte = false } = o, stapel = (erst, dann) => {   // jede neue Fassung ruft in ihrer Kette die vorige auf
    const kette = [erst]; let tiefe = null;
    const ruf = (...a) => { const oben = tiefe === null, vor = tiefe; tiefe = oben ? kette.length - 1 : tiefe - 1; try { const r = kette[tiefe]?.apply(mat, a); return oben ? dann(r, ...a) : r; } finally { tiefe = vor; } };
    return { configurable: true, enumerable: true, get: () => ruf, set: f => { if (f !== ruf) kette.push(f); } };
  };
  const eigen = Object.hasOwn(mat, 'customProgramCacheKey') ? mat.customProgramCacheKey : null, compile = mat.onBeforeCompile, art = '|schnee' + menge + ',' + seite + (karte ? 'k' : '');
  Object.defineProperty(mat, 'onBeforeCompile', stapel(compile, (r, sh) => { schneeEinbauen(sh, { menge, seite, karte }); }));
  Object.defineProperty(mat, 'customProgramCacheKey', stapel(eigen ?? (() => String(compile)), r => r + art));
  mat.needsUpdate = true; return mat;
}
// alle Materialien unter einem Objekt (Gruppe, Netz)
export function schneeAuf(objekt, o = {}) { if (SCHNEE) objekt?.traverse?.(m => { if (m.isMesh && m.material) verschneit(m.material, { ...o, ...(m.userData?.schnee ?? {}) }); }); return objekt; }

// Bodenshader: braucht w (Weltlage), d (Abstände zum Rand: Fahrbahn, Gehweg, Schotterweg), px, kA, c, rg/rm/rf (Rauschkarten); ergänzt zsDecke (0…1)
export const SCHNEE_BODEN_DEKL = RAUSCH + 'uniform vec4 zFegen; uniform float zMeer;\n';
export const SCHNEE_BODEN = `
{
  float zg = zsN( w / 31.0 ) * 0.55 + zsN( w / 8.0 + 5.0 ) * 0.45, zf = rf.r * 0.55 + rm.g * 0.45, zE = - d.x, zP = ( 1.0 - kA ) * ( 1.0 - smoothstep( - px, px, d.y ) );
  float zspur = exp( - pow( ( zE - 0.95 ) / 0.34, 2.0 ) ) + exp( - pow( ( zE - 2.4 ) / 0.34, 2.0 ) );
  float zW = smoothstep( 0.24, 0.42, zg * 0.72 + zf * 0.28 );                                                                     // Wiese, Erde: verwehte Stellen
  float zA = smoothstep( 0.18, 0.62, 0.66 + ( zg - 0.5 ) * 0.9 + ( zf - 0.5 ) * 0.7 - 0.62 * zspur - 0.3 * smoothstep( 3.0, 4.2, zE ) + 0.5 * ( 1.0 - smoothstep( 0.0, 0.55, zE ) ) );   // Fahrbahn: Reifenspuren, Wall am Rand
  float zT = smoothstep( 0.2, 0.62, 0.6 + ( zg - 0.5 ) * 0.7 + ( zf - 0.5 ) * 1.3 );                                               // Gehweg: zertreten
  float zs = mix( mix( zW, zT, zP ), zA * 0.94, kA ), zhang = dot( normalize( vNormal ), viewMatrix[ 1 ].xyz ); zs *= smoothstep( 0.5, 0.78, zhang + ( zf - 0.5 ) * 0.3 ); zs *= smoothstep( zMeer, zMeer + 0.35, vBy );   // steile Hänge zeigen Erde
  vec3 zc = ${WEISS} * ( 0.84 + 0.13 * rm.a + 0.09 * rf.g ); zc = mix( zc, vec3( 0.47, 0.475, 0.49 ) * ( 0.8 + 0.4 * rf.b ), kA * ( 0.42 + 0.4 * min( 1.0, zspur ) ) + zP * 0.22 );   // festgefahren und schmutzig
  if ( zFegen.z > 0.01 ) {   // Schneefegen: Fahnen über dem Boden, mit dem Wind
    vec2 zd = zFegen.xy; float zl = dot( w, zd ) - zFegen.w, zq = dot( w, vec2( - zd.y, zd.x ) );
    zs = max( zs, zFegen.z * 0.8 * smoothstep( 0.52, 0.78, zsN( vec2( zl * 0.11, zq * 0.8 + 0.8 * zsN( vec2( zl * 0.07, zq * 0.12 ) ) ) ) * 0.75 + 0.25 * zsN( vec2( zl * 0.5, zq * 2.6 ) ) ) );
  }
  // Windrippen und kleine Wehen quer zum Wind; Gefälle fürs Relief (bodenultra)
  vec2 zu = vec2( w.x * 0.85 - w.y * 0.52, w.x * 0.52 + w.y * 0.85 ), zr = zu * vec2( 1.5, 0.42 ) + zsN( zu * 0.23 ) * 2.2; float zh = zsN( zr ) + 0.5 * zsN( zu * vec2( 0.31, 0.13 ) );
  zsNeig = vec2( zsN( zr + vec2( 0.12, 0.0 ) ) + 0.5 * zsN( zu * vec2( 0.31, 0.13 ) + vec2( 0.025, 0.0 ) ) - zh, 0.0 ) * mix( vec2( 1.0 ), vec2( 0.4 ), kA ); zsNeig = zsNeig.x * vec2( 0.85, - 0.52 );
  zc *= 0.9 + 0.13 * zh;
  c = mix( c, zc, zs ); zsDecke = zs;
}
`;

// Boden wählbar (Spielmenü „Boden“, je Spieler): Luftbild (Vorgabe) oder gezeichnet mit echten Texturen nach Bodenarten. „Gezeichnet“ tauscht nur das
// Material der Geländekacheln und blendet Fahrbahnmarkierungen ein – wirkt live. Karten dazu rechnet gemeinsam/bodenkarte.mjs je Kachel im Hintergrund
// (client/kartendienst.mjs), wenn sie gebraucht werden (wer beim Luftbild bleibt, lädt und rechnet nichts); nahe Kacheln scharf, ferne mit halber Auflösung (0.36.0). Das Material ist Lambert wie beim Luftbild: Sonne, Schatten, Nachtlicht (nachtshader.mjs) und
// Taschenlampe wirken gleich. Ein Zeichenaufruf mehr (Markierungen); je Bildpunkt 4 Karten-Zugriffe und nur die Texturschichten, die dort zu sehen sind.
// Texturen: welt/texturen/boden_c.jpg (ambientCG, CC0; tools/texturen_vorbereiten.py).
import { lochAus } from './erdwerke.mjs';
import { TEXTUREN } from './texturordner.mjs';
import * as THREE from 'three';
import { luft } from './luft.mjs';
import { gelaendeMaske } from './innenschnitt.mjs';
import { grabenLochAnwenden } from './graben.mjs';
import { bodenKachel, rauschKarte, markierungen, aufWeg, REICHWEITE } from '../gemeinsam/bodenkarte.mjs';
import { kachelNr } from '../gemeinsam/kacheln.mjs';
import { jeKachel } from '../gemeinsam/binaer.mjs';
import { rahmen, rahmenVon } from '../gemeinsam/karte.mjs';
import { LaubBoden, LAUB_DEKL, LAUB_FARBE } from './laubboden.mjs';
import { WINTER_GLSL } from './winterfarbe.mjs';
import { SCHNEE, FEGEN, SCHNEE_BODEN, SCHNEE_BODEN_DEKL } from './schnee.mjs';
import { ULTRA, TEIL } from './ultra.mjs';
import { ALT, ALT_LOCH, altDekl, altFarbe } from './altstrasse.mjs';
import { ULTRA_DEKL, ohneRelief, ULTRA_FARBE, ULTRA_RELIEF, ULTRA_GLANZ, mitReichweite } from './bodenultra.mjs';   // 16.12. Stufe „Ultra“

export const SCHICHTEN = ['gras', 'wald', 'pflaster', 'asphalt', 'beton', 'schotter'];   // Reihenfolge in boden_c.jpg
export const BODEN_WAHL = ['luft', 'gezeichnet'];

const DEKL = WINTER_GLSL + `
precision highp sampler2DArray;
varying vec2 vBw;
float bH = 0.0;   // 0.98.0 Reliefhöhe aus der Bodenfarbe (Helligkeit), für die Beleuchtung weiter unten (Unebenheit unter schrägem Licht)
uniform sampler2DArray bSchichten; uniform sampler2D bWege; uniform sampler2D bFlaechen; uniform sampler2D bRauschen;
uniform vec2 bNass;   // 12.12. x nass (0..1), y Pfützen (0 auf schwachen Geräten)
uniform vec3 bOrtW; uniform vec3 bOrtF;   // Lage der Karten dieser Kachel: (x0, z0, 1 / Breite)
// s = Schicht, k = 1 / Kachelbreite in m
vec3 bLies(float s, vec2 w, vec2 wx, vec2 wy, float k) { return textureGrad(bSchichten, vec3(w * k, s), wx * k, wy * k).rgb; }
// zweimal gelesen (gedreht, anderer Maßstab) und nach Rauschen gemischt: keine sichtbare Wiederholung
// (meist ist t genau 0 oder 1: dann wird nur einmal gelesen)
vec3 bZwei(float s, vec2 w, vec2 wx, vec2 wy, float k, float t) {
  vec3 c = vec3(0.0); mat2 D = mat2(0.8, 0.6, -0.6, 0.8);
  if (t < 1.0) c = bLies(s, w, wx, wy, k) * (1.0 - t);
  if (t > 0.0) c += bLies(s, D * w + 17.3, D * wx, D * wy, k * 0.61) * t;
  return c;
}
`;
const FARBE = `
{
  vec2 w = vBw, wx = dFdx(w), wy = dFdy(w);
  vec4 rg = texture2D(bRauschen, w / 67.0), rm = texture2D(bRauschen, w / 14.0 + 0.31), rf = texture2D(bRauschen, w / 3.3 + 0.62);
  vec3 d = (texture2D(bWege, (w - bOrtW.xy) * bOrtW.z).rgb - 0.5) * ${(2 * REICHWEITE).toFixed(1)};   // Abstand zum Rand in m: Fahrbahn, Pflaster, Schotterweg
  /*RAND*/
  float px = max(length(wx), length(wy)) * 0.6 + 0.012;   // Größe eines Bildpunkts am Boden: so weich ist jeder Rand
  float kA = 1.0 - smoothstep(-px, px, d.x);
  float mischen = smoothstep(0.36, 0.64, rm.r);
  vec3 c = vec3(0.0);
  if (kA < 0.999) {
    // natürlicher Untergrund: Anteile an leicht verwackelter Stelle gelesen und mit Rauschen geschärft → unregelmäßige, weiche Grenzen
    vec2 wackel = (rm.gb - 0.5) * 1.5 + (rf.rg - 0.5) * 0.8;
    vec3 f = texture2D(bFlaechen, (w + wackel - bOrtF.xy) * bOrtF.z).rgb;
    vec4 g = vec4(clamp(1.0 - f.r - f.g - f.b, 0.0, 1.0), f);   // x Gras, y Waldboden, z Schotter, w Beton
    g = max(g + (vec4(rf.b, rm.a, rf.a, rm.g) - 0.5) * 0.42 * smoothstep(vec4(0.0), vec4(0.35), g), 0.0);
    g = max(g - (max(max(g.x, g.y), max(g.z, g.w)) - 0.16), 0.0); g /= max(dot(g, vec4(1.0)), 0.001);
    if (g.x > 0.004) c += g.x * z3dWinterGras(bZwei(0.0, w, wx, wy, 0.42, mischen) * mix(vec3(1.0), vec3(1.28, 1.12, 0.84), smoothstep(0.5, 0.85, rg.g)) * (0.9 + 0.22 * rm.a), w);   // 20.12. Winterton (client/winterfarbe.mjs)
    if (g.y > 0.004) c += g.y * bZwei(1.0, w, wx, wy, 0.31, mischen);
    if (g.z > 0.004) c += g.z * bZwei(5.0, w, wx, wy, 0.47, mischen);
    if (g.w > 0.004) c += g.w * bLies(4.0, w, wx, wy, 0.25) * (0.86 + 0.28 * rm.b);
    c *= 0.84 + 0.32 * mix(rg.r, rm.g, 0.35);
    // Schotterweg: ausgefranster Rand
    float ds = d.z + (rf.r - 0.5) * 0.55, kS = 1.0 - smoothstep(-max(px, 0.14), max(px, 0.14), ds);
    if (kS > 0.004) c = mix(c, bZwei(5.0, w, wx, wy, 0.55, mischen) * (0.9 + 0.2 * rm.g), kS);
    // Bankett: schmaler Kiesstreifen an Fahrbahnen ohne Gehweg
    float bank = (1.0 - smoothstep(0.12, 0.62, d.x + (rf.g - 0.5) * 0.6)) * smoothstep(0.0, 0.3, d.y);
    if (bank > 0.004) c = mix(c, bLies(5.0, w, wx, wy, 0.6) * 0.8, bank * 0.8);
    // Pflaster (Gehwege, Fußwege) mit dunkler Einfassung
    float kP = 1.0 - smoothstep(-px, px, d.y);
    if (kP > 0.004) {
      vec3 p = bLies(2.0, w, wx, wy, 0.58) * (0.86 + 0.28 * mix(rm.b, rg.a, 0.4));
      p *= 1.0 - 0.38 * smoothstep(-0.14 - px, -0.14 + px, d.y);
      c = mix(c, p, kP);
    }
  }
  // Randstein, wo ein Gehweg an die Fahrbahn grenzt; innen davor die Rinne
  float geh = 1.0 - smoothstep(-0.6, -0.35, d.y);
  if (kA > 0.004) {
    /*ASPHALT*/ vec3 a = bZwei(3.0, w, wx, wy, 0.36, mischen) * (0.8 + 0.4 * mix(rg.b, rm.b, 0.3));
    a *= 1.0 - 0.14 * smoothstep(0.66, 0.74, rm.a);                                                    // geflickte Stellen
    // 0.98.0 Spuren auf der Fahrbahn: dunkle Ölflecken, dünne Risse in rissigen Zonen (beides nur nah – fern würden die feinen Linien flimmern)
    float nah = 1.0 - smoothstep(0.05, 0.16, px);
    a = mix(a, a * vec3(0.5, 0.5, 0.56), 0.75 * smoothstep(0.8, 0.9, rm.b * 0.7 + rf.a * 0.45) * nah);
    float rissN = rf.b + (rm.r - 0.5) * 0.35;
    a *= 1.0 - 0.6 * (1.0 - smoothstep(0.0, 0.01 + px * 0.6, abs(rissN - 0.5))) * smoothstep(0.5, 0.75, rg.b) * nah;
    a *= 1.0 - geh * (0.2 * smoothstep(-0.34 - px, -0.34 + px, d.x) + 0.3 * smoothstep(-0.07 - px, -0.07 + px, d.x));
    c = mix(c, a, kA); /*ENDE*/
  }
  float stein = (1.0 - kA) * (1.0 - smoothstep(0.2 - px, 0.2 + px, d.x)) * geh;
  if (stein > 0.004) c = mix(c, bLies(4.0, w, wx, wy, 0.9) * 1.3 * (1.0 - 0.3 * smoothstep(0.17 - px, 0.17 + px, d.x)), stein);
  /*LAUB*/
  // 12.12. Gregor: bei Regen nasser Boden (dunkler, Fahrbahn und Pflaster stärker) und Pfützen auf Straßen und Wegen – in Senken
  // (Rauschen) und an der Rinne längs des Fahrbahnrands; sie spiegeln den Himmel (Nebelfarbe), stärker bei flachem Blick. Trocken: nichts gerechnet
  float glatt = 0.0;
  if (bNass.x > 0.004) {
    float weg = max(kA, 0.8 * (1.0 - smoothstep(-px, px, d.y)));
    c *= 1.0 - bNass.x * (0.18 + 0.2 * weg);
    if (bNass.y > 0.004 && weg > 0.01) {
      float rinne = (1.0 - smoothstep(0.0, 0.9, -d.x)) * kA;
      float senke = rm.r * 0.62 + rg.b * 0.38 + 0.22 * rinne + (rf.g - 0.5) * 0.06;
      float s = mix(0.9, 0.75, bNass.y), pf = smoothstep(s, s + 0.03 + px * 0.05, senke) * weg;
      if (pf > 0.004) {
        float auf = clamp(dot(normalize(vViewPosition), (viewMatrix * vec4(0.0, 1.0, 0.0, 0.0)).xyz), 0.0, 1.0), fr = 0.06 + 0.94 * pow(1.0 - auf, 4.0);
        #ifdef USE_FOG
          vec3 himmel = fogColor;
        #else
          vec3 himmel = vec3(0.6, 0.65, 0.7);
        #endif
        c = mix(c, c * 0.4, pf);
        totalEmissiveRadiance += himmel * (0.05 + 0.4 * fr) * pf;
        glatt = pf;
      }
    }
  }
  diffuseColor.rgb *= c;
  bH = dot(c, vec3(0.3, 0.55, 0.15)) * (1.0 - glatt);   // Pfützenspiegel ohne Körnung
}
`;

// 0.98.0 Relief ohne zusätzliche Textur: Die Bodenfarbe gilt als Höhe (4 cm), daraus kippt die Normale je Bildpunkt (Ableitungen, wie three.js beim Bump-Map) – Kies, Pflaster und Gras zeigen unter schrägem Licht Körnung
const RELIEF = `{
  vec3 pdx = dFdx( - vViewPosition ), pdy = dFdy( - vViewPosition ); float hx = dFdx( bH ) * 0.04, hy = dFdy( bH ) * 0.04;
  vec3 r1 = cross( pdy, normal ), r2 = cross( normal, pdx ); float det = dot( pdx, r1 );
  normal = normalize( abs( det ) * normal - sign( det ) * ( hx * r1 + hy * r2 ) );
}`;
function datenTextur(daten, n, { wiederholen = false } = {}) {
  const t = new THREE.DataTexture(daten, n, n, THREE.RGBAFormat);
  t.magFilter = THREE.LinearFilter; t.minFilter = THREE.LinearMipmapLinearFilter; t.generateMipmaps = true;
  t.wrapS = t.wrapT = wiederholen ? THREE.RepeatWrapping : THREE.ClampToEdgeWrapping; t.needsUpdate = true; return t;
}
// Bildstreifen mit allen Schichten übereinander → Texturfeld (ein Sampler, jede Schicht kachelt für sich)
async function schichtenLaden(url, anisotropie, farbe = true, zusatz = null) {   // zusatz: Bild einer weiteren Schicht am Ende (client/altstrasse.mjs)
  const [bild, mehr] = await Promise.all([url, zusatz].map(async u => { if (!u) return null; const i = new Image(); i.src = u; await i.decode(); return i; }));
  const b = bild.naturalWidth, n0 = Math.round(bild.naturalHeight / b), n = n0 + (mehr ? 1 : 0),   // 20.12. Anzahl aus dem Bild (Ultra hat zusätzliche Abwechslungsschichten 6–8)
    c = document.createElement('canvas'); c.width = b; c.height = b * n;
  const g = c.getContext('2d', { willReadFrequently: true }), px = new Uint8Array(b * b * n * 4);
  for (let k = 0; k < n; k++) { await luft(); if (k < n0) g.drawImage(bild, 0, k * b, b, b, 0, k * b, b, b); else g.drawImage(mehr, 0, k * b, b, b); px.set(g.getImageData(0, k * b, b, b).data, k * b * b * 4); }   // 22.12. je Schicht (am Stück stand die Auswahl 0,25 s)
  const t = new THREE.DataArrayTexture(px, b, b, n);
  if (farbe) t.colorSpace = THREE.SRGBColorSpace; t.wrapS = t.wrapT = THREE.RepeatWrapping; t.magFilter = THREE.LinearFilter; t.minFilter = THREE.LinearMipmapLinearFilter;
  t.generateMipmaps = true; t.anisotropy = anisotropie; t.needsUpdate = true; c.width = c.height = 0; return t;
}
// Geländehöhe genau auf den Dreiecken der Kacheln (client/bodenkacheln.mjs: Raster meta.raster), damit Markierungen nicht versinken
function aufDreieck(gelaende, halb, raster, x, z) {
  const R = rahmenVon(halb), c = Math.floor((x - R.xw) / raster), r = Math.floor((z - R.zn) / raster), x0 = R.xw + c * raster, z0 = R.zn + r * raster, u = (x - x0) / raster, v = (z - z0) / raster;
  const h = (a, b) => gelaende.terrainAn(x0 + a * raster, z0 + b * raster);
  return u + v <= 1 ? h(0, 0) + u * (h(1, 0) - h(0, 0)) + v * (h(0, 1) - h(0, 0)) : h(1, 1) + (1 - u) * (h(0, 1) - h(1, 1)) + (1 - v) * (h(1, 0) - h(1, 1));
}
function markierungsNetz(vierecke, gelaende, halb, raster, mat) {
  const P = new Float32Array(vierecke.length * 12), N = new Float32Array(vierecke.length * 12), C = new Float32Array(vierecke.length * 12), Q = new Float32Array(vierecke.length * 8), I = new Uint32Array(vierecke.length * 6);
  vierecke.forEach((q, i) => {
    const s = Math.sin(q[0][0] * 12.9 + q[0][1] * 78.2) * 43758.5, hell = q.f ?? 0.82 + 0.18 * (s - Math.floor(s));   // 0.99.150 q.f: feste Helligkeit (Betonrampen der Bordsteinabsenkung)   // leicht verblasst, von Stück zu Stück verschieden
    q.forEach(([x, z], k) => { P.set([x, aufDreieck(gelaende, halb, raster, x, z) + 0.015, z], i * 12 + k * 3); N.set([0, 1, 0], i * 12 + k * 3); C.set([hell, hell, hell], i * 12 + k * 3); });
    const breit = q.f === undefined ? Math.hypot(q[3][0] - q[0][0], q[3][1] - q[0][1]) : 0; for (let k = 0; k < 4; k++) Q.set([k < 2 ? 0 : breit, breit], i * 8 + k * 2);   // Lage quer zum Strich (m) und Strichbreite; 0 = keine Farbe, sondern Beton
    I.set([0, 2, 1, 0, 3, 2].map(k => i * 4 + k), i * 6);   // Vorderseite nach oben
  });
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(P, 3)); g.setAttribute('normal', new THREE.BufferAttribute(N, 3)); g.setAttribute('color', new THREE.BufferAttribute(C, 3)); g.setAttribute('aStrich', new THREE.BufferAttribute(Q, 2));
  g.setIndex(new THREE.BufferAttribute(I, 1)); g.computeBoundingSphere();
  const m = new THREE.Mesh(g, mat);
  m.name = 'fahrbahnmarkierung'; m.receiveShadow = true; return m;
}

// 16.12. Gregor: „die weißen Streifen gehen auch schöner“ – Markierungsfarbe wie auf alten Straßen: ausgefranste Kanten, abgefahrene und abgeplatzte Stellen, durch die der Asphalt
// kommt, Reifenabrieb und Risse. Aus der Weltlage gerechnet, läuft also über die Teilstücke eines Strichs hinweg; in der Ferne blendet es aus (kein Flimmern).
function abgefahren(mat) {
  mat.onBeforeCompile = sh => {
    sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nattribute vec2 aStrich; varying vec2 vStrich; varying vec3 vStrichP;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvStrich = aStrich; vStrichP = (modelMatrix * vec4(position, 1.0)).xyz;');
    sh.fragmentShader = sh.fragmentShader.replace('#include <common>', `#include <common>
varying vec2 vStrich; varying vec3 vStrichP;
${ALT ? ALT_LOCH : ''}
float maH(vec2 p){ return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
float maN(vec2 p){ vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f); return mix(mix(maH(i), maH(i + vec2(1, 0)), f.x), mix(maH(i + vec2(0, 1)), maH(i + vec2(1, 1)), f.x), f.y); }`)
      .replace('#include <color_fragment>', `#include <color_fragment>
  if (vStrich.y > 0.01) {
    vec2 p = vStrichP.xz; float fern = 1.0 - smoothstep(18.0, 60.0, distance(cameraPosition, vStrichP));
    float grob = maN(p * 0.55)${ALT ? ' - 0.75' : ''}, mittel = maN(p * 7.0), fein = maN(p * 31.0), korn = maN(p * 110.0);
    float kante = min(vStrich.x, vStrich.y - vStrich.x), franse = smoothstep(0.0, 0.012, kante - 0.016 * fein - 0.01 * mittel + 0.004);
    float alt = mix(0.44, 0.66, grob), ab = smoothstep(alt - 0.10, alt + 0.06, 1.0 - (mittel * 0.45 + fein * 0.33 + korn * 0.22) - 0.12);   // ab = 1: Farbe weg
    float riss = smoothstep(0.035, 0.012, abs(maN(p * 2.3 + 11.0) - 0.5)) * smoothstep(0.45, 0.7, maN(p * 1.1 + 5.0));
    float weg = clamp(max(max(ab * 0.85, 1.0 - franse), riss * 0.8), 0.0, 1.0);${SCHNEE ? ' if (maN(p * 0.35) * 0.55 + mittel * 0.3 + fein * 0.15 < 0.62) discard;' : ''}${ALT ? ' if (asLoch(p).x > 0.06) discard;' : ''}
    vec3 asphalt = vec3(0.135, 0.135, 0.14) * (0.65 + 0.7 * korn), farbe = diffuseColor.rgb * mix(0.72, 1.02, smoothstep(0.2, 0.8, maN(p * 1.7 + 3.0))) * (0.9 + 0.14 * korn);
    diffuseColor.rgb = mix(mix(farbe, asphalt, 0.22), mix(farbe, asphalt, weg), fern);
  }`);
  };
  mat.customProgramCacheKey = () => 'markierung'; return mat;
}

export const NASS = { value: new THREE.Vector2(0, 0) };   // 12.12. gemeinsam für alle Bodenkacheln, gesetzt von client/wirkungen.mjs
export const KARTE_FEIN = 512, KARTE_GROB = 256;   // Bildpunkte der Wegekarte je Kachel und Seite

export class BodenWahl {
  // boden: Geländekacheln (client/bodenkacheln.mjs), pflanzen: client/pflanzen.mjs, dienst: client/kartendienst.mjs
  constructor({ scene, renderer, boden, daten, basis, pflanzen = null, dienst = null }) {
    Object.assign(this, { scene, renderer, boden, daten, basis, pflanzen, dienst });
    this.art = 'luft'; this.wunsch = 'luft'; this.teile = null; this.bauen = null; this.bauMs = 0; this.karten = new Map();   // „Kachel:n“ → fertige Karten (stehende Kacheln)
    dienst?.setze({ strassen: daten.strassen, boden: daten.boden?.daten, halb: rahmen(daten.meta) });
    this.laub = new LaubBoden({ daten, dienst, basis }); if (this.laub.an) boden.laub = this.laub;   // 13.12. Laub auf dem Boden (client/laubboden.mjs), Luftbild und gezeichnet
    if (boden.laub) for (const e of boden.eintraege.values()) { boden.laub.luftAnwenden(e.luft, e.t); boden.laub.nah(e.t.k, e.nah); boden.laub.vor(e.t); }
    this.aufWegBei = (x, z) => { const e = this.boden.eintraege.get(kachelNr(this.daten.meta, x, z)); return !!e?.gez && aufWeg(e.gez.karte, 0, x, z, e.gez.fenster.n, e.gez.fenster); };
    boden.beiKachel = { luft: () => this.wunsch !== 'gezeichnet' || !this.teile, vor: (t, fein) => (this.wunsch === 'gezeichnet' && this.teile ? this.vorrechnen(t, fein ? KARTE_FEIN : KARTE_GROB) : null), da: e => this.kachelSetzen(e),
      weg: e => { this.kachelFrei(e); for (const n of [KARTE_FEIN, KARTE_GROB]) this.karten.delete(e.t.k + ':' + n); }, fein: e => this.kachelSetzen(e) };
  }
  get kacheln() { return this.boden.kacheln; }
  async vorrechnen(t, n) {
    const s = t.k + ':' + n; if (this.karten.has(s) || !this.dienst) return;
    try { this.karten.set(s, await this.dienst.rechnen('boden', t, n)); } catch (e) { console.warn('Bodenkarte:', e.message); }
  }
  async setzen(art) {
    this.wunsch = art === 'gezeichnet' ? 'gezeichnet' : 'luft';
    if (this.wunsch === 'gezeichnet') {
      if (!this.teile) try { await (this.bauen ??= this.vorbereiten()); } catch (e) { this.bauen = null; console.warn('Gezeichneter Boden nicht verfügbar:', e.message); return; }
      await Promise.all([...this.boden.eintraege.values()].map(e => this.vorrechnen(e.t, e.nah ? KARTE_FEIN : KARTE_GROB)));   // stehende Kacheln erst rechnen, dann umschalten
    } else await this.boden.luftNachladen();
    this.anwenden();
  }
  anwenden() {
    const g = this.wunsch === 'gezeichnet' && !!this.teile; this.art = g ? 'gezeichnet' : 'luft';
    for (const e of this.boden.eintraege.values()) this.kachelSetzen(e);
    if (g) this.boden.luftFrei();   // nicht gezeigte Luftbilder brauchen keinen Speicher
    this.pflanzen?.ausblenden(g ? this.aufWegBei : null);
  }
  // Material und Markierungen einer Geländekachel zur Wahl; „gezeichnet“ rechnet die Karten bei Bedarf (in der Schärfe der Kachel)
  kachelSetzen(e) {
    const g = this.wunsch === 'gezeichnet' && !!this.teile;
    if (g) { const n = e.nah ? KARTE_FEIN : KARTE_GROB; if (e.gez?.n !== n) { const t0 = performance.now(), neu = this.kachelBauen(e, n); this.kachelFrei(e); e.gez = neu; this.bauMs = Math.max(this.bauMs, Math.round(performance.now() - t0)); this.pflanzen?.neuPruefen(); } }
    e.netz.material = g ? e.gez.mat : e.luft;
    if (e.gez?.striche) e.gez.striche.visible = g;
  }
  kachelBauen(e, n) {
    const { meta, boden, strassen, gelaende } = this.daten, s = e.t.k + ':' + n;
    let k = this.karten.get(s); if (!k) this.karten.set(s, k = bodenKachel({ strassen, boden: boden.daten, halb: rahmen(meta), t: e.t, n }));   // (Notfall: nicht vorgerechnet)
    const wege = datenTextur(k.wege.daten, k.wege.fenster.n), flaechen = datenTextur(k.flaechen.daten, k.flaechen.fenster.n);
    const ort = f => new THREE.Vector3(f.x0, f.z0, 1 / (f.n * f.px));
    const u = { bSchichten: { value: this.teile.schichten }, bWege: { value: wege }, bFlaechen: { value: flaechen }, bRauschen: { value: this.laub?.an ? this.laub.rauschen : this.teile.rauschen }, bOrtW: { value: ort(k.wege.fenster) }, bOrtF: { value: ort(k.flaechen.fenster) }, bNass: NASS }; if (TEIL.boden) u.bNormalen = { value: this.teile.normalen };
    const mat = ULTRA ? new THREE.MeshStandardMaterial({ metalness: 0 }) : new THREE.MeshLambertMaterial(), laub = this.laub?.an ? this.laub.uniformen(e.t.k, e.nah) : null;
    mat.onBeforeCompile = sh => {
      Object.assign(sh.uniforms, u); if (SCHNEE) { sh.uniforms.zFegen = FEGEN; sh.uniforms.zMeer = { value: gelaende.meer ?? -999 }; } if (laub) for (const n of ['bLaubK', 'bLaubB', 'bOrtL', 'bLaubS']) sh.uniforms[n] = laub[n];
      sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nvarying vec2 vBw;').replace('#include <begin_vertex>', '#include <begin_vertex>\n vBw = (modelMatrix * vec4(transformed, 1.0)).xz;');
      sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\n' + altDekl(DEKL) + (laub ? LAUB_DEKL : '') + (SCHNEE ? SCHNEE_BODEN_DEKL : '') + (ULTRA ? mitReichweite(TEIL.boden ? ULTRA_DEKL : ohneRelief(ULTRA_DEKL), REICHWEITE) : '')).replace('#include <map_fragment>', altFarbe(ULTRA ? mitReichweite(ULTRA_FARBE, REICHWEITE) : FARBE, ULTRA, ULTRA ? 9 : 6).replace('/*LAUB*/', laub ? LAUB_FARBE : SCHNEE ? 'float zsDecke = 0.0; vec2 zsNeig = vec2( 0.0 );' + SCHNEE_BODEN + (ULTRA ? 'bKipp.xy = bKipp.xy * (1.0 - 0.7 * zsDecke) - zsNeig * 1.6 * zsDecke; bRau = mix(bRau, 0.86, zsDecke);' : '') : '')).replace('#include <normal_fragment_maps>', '#include <normal_fragment_maps>\n' + (ULTRA ? ULTRA_RELIEF : RELIEF));
      if (SCHNEE && !ULTRA) sh.fragmentShader = sh.fragmentShader.replace('varying vec2 vBw;', 'varying vec2 vBw; varying float vBy;');
      if (ULTRA || SCHNEE) sh.vertexShader = sh.vertexShader.replace('varying vec2 vBw;', 'varying vec2 vBw; varying float vBy;').replace(' vBw = (modelMatrix * vec4(transformed, 1.0)).xz;', ' { vec4 wU = modelMatrix * vec4(transformed, 1.0); vBw = wU.xz; vBy = wU.y; }');
      if (ULTRA) { sh.fragmentShader = sh.fragmentShader.replace('#include <roughnessmap_fragment>', 'float roughnessFactor = clamp(bRau, 0.03, 1.0);').replace('#include <lights_fragment_end>', ULTRA_GLANZ); }
    };
    if (e.maske) gelaendeMaske(mat, e.maske, e.t);
    mat.customProgramCacheKey = () => 'boden-gezeichnet' + (ULTRA ? '|ultra' : '') + (e.maske ? '|maske' : '') + (laub ? '|laub' : '') + (SCHNEE ? '|schnee' : '');
    grabenLochAnwenden(mat);   // 12.12. Übungsgraben (client/graben.mjs)
    const nr = this.teile.striche.get(e.t.k);
    let striche = null;
    if (nr) { striche = markierungsNetz(nr.map(i => this.teile.vierecke[i]), gelaende, rahmen(meta), meta.raster, this.teile.strichMat); this.scene.add(striche); }
    return { n, mat, wege, flaechen, striche, karte: k.wege.daten, fenster: k.wege.fenster, fl: k.flaechen };   // fl: Anteile für die Halme (client/wiese.mjs)
  }
  kachelFrei(e) {
    const g = e.gez; if (!g) return; e.gez = null;
    if (e.netz.material === g.mat) e.netz.material = e.luft;
    // das Material nicht verwerfen (nur vergessen): sonst gäbe three.js mit dem letzten auch das Shader-Programm frei und übersetzte es beim Nachladen neu
    g.wege.dispose(); g.flaechen.dispose(); if (g.striche) { this.scene.remove(g.striche); g.striche.geometry.dispose(); }
  }
  // Prüfung: alle Texturen des gezeichneten Bodens (Speichermessung)
  texturen() { return [this.teile?.schichten, this.teile?.normalen, this.teile?.rauschen, ...[...this.boden.eintraege.values()].flatMap(e => (e.gez ? [e.gez.wege, e.gez.flaechen] : []))].filter(Boolean); }
  async vorbereiten() {
    const { meta, boden, strassen } = this.daten, halb = rahmen(meta);
    if (!boden || !strassen) throw new Error('Bodendaten fehlen');
    const anis = Math.min(8, this.renderer.capabilities.getMaxAnisotropy()), altC = ALT ? TEXTUREN + 'strasse_alt_c.webp' : null, [schichten, normalen] = await Promise.all(ULTRA && !TEIL.boden ? [schichtenLaden(TEXTUREN + 'boden_ultra_c_k.webp', anis, true, altC)] : ULTRA ? [schichtenLaden(TEXTUREN + 'boden_ultra_c.webp', anis, true, altC), schichtenLaden(TEXTUREN + 'boden_ultra_n.jpg', anis, false, ALT ? TEXTUREN + 'strasse_alt_n.jpg' : null)] : [schichtenLaden(TEXTUREN + 'boden_c.jpg', anis, true, altC)]);
    const t0 = performance.now(), rauschen = this.laub?.an ? this.laub.rauschen : datenTextur(rauschKarte(), 256, { wiederholen: true });
    const sperr = this.daten.ausstLinien?.details?.sperr ?? [], inSperr = q => { const cx = (q[0][0] + q[2][0]) / 2, cz = (q[0][1] + q[2][1]) / 2; return sperr.some(([x, z, ux, uz, L, W]) => Math.abs((cx - x) * ux + (cz - z) * uz) < L / 2 + 0.3 && Math.abs(-(cx - x) * uz + (cz - z) * ux) < W / 2 + 0.3); };   // 0.99.150 Mittellinie unter Sperrflächen weg
    const vierecke = [...markierungen(strassen, halb).filter(q => !inSperr(q)), ...(this.daten.ausstLinien ?? []), ...(this.daten.ausstLinien?.details ?? [])], striche = jeKachel(vierecke.map(q => kachelNr(meta, (q[0][0] + q[2][0]) / 2, (q[0][1] + q[2][1]) / 2)));
    const strichMat = lochAus(abgefahren(new THREE.MeshLambertMaterial({ color: new THREE.Color(0xb9b8ac), vertexColors: true, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -4 })));
    this.teile = { schichten, normalen, rauschen, vierecke, striche, strichMat };
    this.bauMs = Math.round(performance.now() - t0);
  }
}

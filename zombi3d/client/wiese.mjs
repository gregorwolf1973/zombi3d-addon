// 15.12. Grafikstufe „Ultra“: echte Grashalme auf Wiesen und Rasen rund um den Spieler (client/ultra.mjs). Wo Gras wächst, kommt aus denselben Karten wie der gezeichnete Boden
// (client/gezeichnetboden.mjs: Flächenanteile, Abstand zu Fahrbahn/Pflaster/Weg), Hausflächen und ausgesparte Stationen bleiben frei.
// Aufbau: ein Fenster aus Höhe und Grasanteil (FENSTER m, Zelle ZELLE m) wandert als umlaufende Textur mit dem Spieler mit – neue Streifen werden sofort gerechnet, der Rest
// reihum aufgefrischt (neue Kacheln, Krater). Die Halme stehen in Feldern von FELD × FELD m (alle mit demselben Muster, je Feld ein Zeichenaufruf mit Sichtprüfung); mit dem Abstand
// werden es weniger und breitere Halme. Höhe, Neigung, Farbton und Wind rechnet der Vertex-Shader.
import * as THREE from 'three';
import { abstandBei } from '../gemeinsam/bodenkarte.mjs';
import { kachelNr } from '../gemeinsam/kacheln.mjs';
import { WINTER_GLSL, SCHNEE } from './winterfarbe.mjs';   // 20.12. Winterton

// 20.12. Gregor „die Übergänge zwischen Schutt und Gras fehlen komplett“: Dämpfer f(x, z) → 0…1 lichten das Gras um Schutt (Schutthaufen in client/kriegsschaden.mjs,
// Wandlöcher in client/innenhaus.mjs), damit der Schuttsaum nicht unter dichten Halmen verschwindet; neue Dämpfer wirken über das reihum Auffrischen der Zellen
export const grasDaempfer = new Set();
export const FELD = 8, WEITE = 40, FENSTER = 96, ZELLE = 0.5, N = FENSTER / ZELLE;
export const BUESCHEL = 4600, HALME = 4, VOLL_BIS = 9;   // Büschel je Feld (nah), Halme je Büschel, volle Dichte bis … m
const STUFEN = [[0, 1], [12, 0.62], [19, 0.36], [27, 0.22]];   // [ab Abstand der Feldmitte, Anteil der Büschel]
// Anteil der Büschel, die in d m Abstand stehen bleiben (im Shader gleich)
export const dichteBei = d => Math.min(1, (VOLL_BIS / Math.max(d, 0.01)) ** 1.25);

function bueschelGeometrie() {
  let saat = 31; const z = () => (saat = (saat * 16807) % 2147483647) / 2147483647;
  const P = [], B = [], I = [];   // position: x quer (−0,5…0,5), y Höhe 0…1; aHalm: Versatz x/z, Drehung, Länge
  for (let h = 0; h < HALME; h++) {
    const a = z() * 6.283, r = 0.02 + 0.07 * z(), halm = [Math.cos(a) * r, Math.sin(a) * r, z() * 6.283, 0.65 + 0.6 * z()], n = P.length / 3;
    for (const [x, y] of [[-0.5, 0], [0.5, 0], [-0.4, 0.45], [0.4, 0.45], [0, 1]]) { P.push(x, y, 0); B.push(...halm); }
    I.push(n, n + 1, n + 2, n + 1, n + 3, n + 2, n + 2, n + 3, n + 4);
  }
  const ort = new Float32Array(BUESCHEL * 4), seite = Math.ceil(Math.sqrt(BUESCHEL)), plaetze = [];
  for (let i = 0; i < seite * seite; i++) plaetze.push(i); for (let i = plaetze.length - 1; i > 0; i--) { const j = Math.floor(z() * (i + 1)); [plaetze[i], plaetze[j]] = [plaetze[j], plaetze[i]]; }
  for (let i = 0; i < BUESCHEL; i++) { const p = plaetze[i]; ort.set([(p % seite + z()) / seite * FELD, (Math.floor(p / seite) + z()) / seite * FELD, i / BUESCHEL, z()], i * 4); }   // z = Rang (die ersten bleiben am längsten stehen), w = Zufall
  const basis = { position: new THREE.Float32BufferAttribute(P, 3), aHalm: new THREE.Float32BufferAttribute(B, 4), aOrt: new THREE.InstancedBufferAttribute(ort, 4), normal: new THREE.Float32BufferAttribute(P.map((_, i) => (i % 3 === 1 ? 1 : 0)), 3) }, index = new THREE.Uint16BufferAttribute(I, 1);
  return STUFEN.map(([, anteil]) => {
    const g = new THREE.InstancedBufferGeometry(); for (const [n, a] of Object.entries(basis)) g.setAttribute(n, a); g.setIndex(index); g.instanceCount = Math.round(BUESCHEL * anteil);
    g.boundingSphere = new THREE.Sphere(new THREE.Vector3(FELD / 2, 0, FELD / 2), FELD * 0.75); return g;
  });
}

const VS_DEKL = `attribute vec4 aHalm; attribute vec4 aOrt; uniform sampler2D tWiese, tRausch; uniform vec2 uWind; uniform vec3 uAuge; varying vec3 vGras; varying vec2 vWo;
`;
const VS_HALM = `
  vec4 feldW = modelMatrix * vec4( aOrt.x, 0.0, aOrt.y, 1.0 );
  vec2 wo = feldW.xz; vec4 wi = texture2D( tWiese, wo / ${FENSTER.toFixed(1)} ), rg = texture2D( tRausch, wo / 67.0 ), rm = texture2D( tRausch, wo / 14.0 + 0.31 ), rf = texture2D( tRausch, wo / 3.3 + 0.62 );
  float weit = distance( wo, uAuge.xz ), dicht = min( 1.0, pow( ${VOLL_BIS.toFixed(1)} / max( weit, 0.01 ), 1.25 ) ), z1 = fract( aOrt.w * 17.13 + aHalm.z ), z2 = fract( aOrt.w * 91.7 + aHalm.w * 5.3 );
  float da = smoothstep( 0.30, 0.62, wi.g + ( rf.b - 0.5 ) * 0.3 ) * ( 1.0 - smoothstep( dicht * 0.85, dicht, aOrt.z ) ) * ( 1.0 - smoothstep( ${(WEITE - 10).toFixed(1)}, ${WEITE.toFixed(1)}, weit ) );
${SCHNEE ? '  da *= smoothstep( 0.5, 0.66, rm.r * 0.5 + rf.b * 0.2 + rg.b * 0.3 ) * step( 0.45, z1 );\n' : ''}  float hoehe = ( 0.055 + 0.10 * rm.g * rm.g + 0.11 * smoothstep( 0.62, 0.86, rm.r ) ) * aHalm.w * ( 0.75 + 0.5 * z1 ) * mix( 1.0, 1.5, wi.b ) * da;
  hoehe *= mix( 0.35, 1.0, smoothstep( 0.5, 1.6, distance( vec3( wo.x, wi.r, wo.y ), uAuge ) ) );   // direkt vor dem Auge niedrig: wer liegt, sieht noch etwas
  float breit = 0.011 * ( 0.8 + 0.5 * z2 ) / sqrt( max( dicht, 0.08 ) ) * step( 0.004, hoehe ), dreh = aHalm.z + aOrt.w * 6.283, cd = cos( dreh ), sd = sin( dreh ), t = position.y;
  vec2 neig = vec2( sd, - cd ) * ( 0.25 + 0.75 * z2 ) * 0.75;   // Halme biegen sich zur Seite
  float boe = sin( uWind.x * 1.6 + wo.x * 0.35 + wo.y * 0.22 ) * 0.5 + 0.35 * sin( uWind.x * 3.7 + wo.x * 1.3 + z1 * 4.0 ); neig += vec2( 0.8, 0.45 ) * ( 0.25 + boe ) * 0.35 * uWind.y;
  vec3 halm = vec3( cd * position.x * breit, t * hoehe, sd * position.x * breit ) + vec3( aHalm.x, 0.0, aHalm.y ) * ( 1.0 + 0.6 / max( dicht, 0.2 ) );
  halm.xz += neig * t * t * hoehe; halm.y *= 1.0 - 0.18 * t * dot( neig, neig );
  vec3 transformed = vec3( aOrt.x, wi.r - 0.015 - modelMatrix[ 3 ].y, aOrt.y ) + halm; if ( hoehe < 0.004 ) transformed = vec3( 0.0, -50.0, 0.0 );
  vWo = wo; float gelb = smoothstep( 0.5, 0.85, rg.g );
  vGras = mix( vec3( 1.0 ), vec3( 1.28, 1.12, 0.84 ), gelb ) * ( 0.9 + 0.22 * rm.a ) * ( 0.84 + 0.32 * mix( rg.r, rm.g, 0.35 ) );   // derselbe Farbton wie der Boden darunter
  vGras *= mix( vec3( 1.0 ), vec3( 0.9 + 0.35 * z1, 1.0, 0.75 + 0.3 * z2 ), 0.6 ); if ( z2 > 0.93 ) vGras *= vec3( 2.1, 1.5, 1.1 );   // einzelne trockene Halme
  vGras = mix( vec3( dot( vGras, vec3( 0.333 ) ) ), vGras, 0.8 ) * 1.12; vGras *= mix( mix( 0.62, 0.95, smoothstep( 14.0, 34.0, weit ) ), 1.55, t );   // unten dunkel, Spitze hell; fern ausgeglichen, damit der Übergang zum Boden nicht auffällt
`;

export class Wiese {
  // boden: BodenWahl (client/gezeichnetboden.mjs), gesperrt(x, z): ausgespart (client/pflanzen.mjs)
  constructor({ scene, gelaende, bodenWahl, meta, gesperrt = () => false, wind }) {
    Object.assign(this, { scene, gelaende, bodenWahl, meta, gesperrt }); this.daten = new Float32Array(N * N * 4); this.stand = null; this.lauf = 0; this.neu = false;
    const t = this.tex = new THREE.DataTexture(this.daten, N, N, THREE.RGBAFormat, THREE.FloatType); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.magFilter = t.minFilter = THREE.LinearFilter; t.generateMipmaps = false; t.needsUpdate = true;
    this.u = { tWiese: { value: t }, tRausch: { value: null }, uWind: wind ?? { value: new THREE.Vector2(0, 1) }, uAuge: { value: new THREE.Vector3() } }; this.netze = []; this.frei = []; this.felder = new Map(); this.an = false;
  }
  bauen() {
    const { schichten, rauschen } = this.bodenWahl.teile, b = schichten.image.width, d = schichten.image.data, lin = v => (v / 255) ** 2.2; let r = 0, g = 0, bl = 0; const n = b * b;
    for (let i = 0; i < n; i++) { r += lin(d[i * 4]); g += lin(d[i * 4 + 1]); bl += lin(d[i * 4 + 2]); }   // mittlere Farbe der Grastextur (Schicht 0)
    this.u.tRausch.value = rauschen; this.geo = bueschelGeometrie();
    const mat = this.mat = new THREE.MeshLambertMaterial({ color: new THREE.Color().setRGB(r / n, g / n, bl / n), side: THREE.DoubleSide });
    mat.onBeforeCompile = sh => {
      Object.assign(sh.uniforms, this.u);
      sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\n' + VS_DEKL).replace('#include <begin_vertex>', VS_HALM)
        .replace('#include <defaultnormal_vertex>', 'vec3 transformedNormal = normalMatrix * normalize( vec3( sin( aHalm.z * 3.0 + aOrt.w * 9.0 ) * 0.35, 1.0, cos( aHalm.z * 3.0 + aOrt.w * 9.0 ) * 0.35 ) );');
      sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec3 vGras; varying vec2 vWo;\n' + WINTER_GLSL).replace('#include <color_fragment>', '#include <color_fragment>\n diffuseColor.rgb = z3dWinterGras( diffuseColor.rgb * vGras, vWo );')
        .replace('#include <normal_fragment_begin>', 'vec3 normal = normalize( vNormal ); vec3 nonPerturbedNormal = normal;')   // beide Seiten gleich hell
        .replace('#include <lights_fragment_begin>', `#include <lights_fragment_begin>
 reflectedLight.directDiffuse += directLight.color * diffuseColor.rgb * RECIPROCAL_PI * 0.9 * pow( max( dot( - geometryViewDir, directLight.direction ), 0.0 ), 3.0 );`);   // gegen die Sonne leuchten die Halme durch
    };
    mat.customProgramCacheKey = () => 'wiese';
  }
  // eine Zelle (Nummern im Weltraster) neu rechnen; true = geändert
  zelle(ci, cj) {
    const x = (ci + 0.5) * ZELLE, z = (cj + 0.5) * ZELLE, o = ((((cj % N) + N) % N) * N + (((ci % N) + N) % N)) * 4, D = this.daten; let gras = 0, wald = 0;
    const y = this.gelaende.netzAn(x, z), e = this.bodenWahl.boden.eintraege.get(kachelNr(this.meta, x, z)), G = e?.gez;
    if (G?.fl && Math.abs(this.gelaende.hoeheAn(x, z, 0) - this.gelaende.terrainAn(x, z)) < 0.05 && !this.gesperrt(x, z)) {
      const f = G.fl.fenster, fx = Math.max(0, Math.min(f.n - 1, Math.floor((x - f.x0) / f.px))), fz = Math.max(0, Math.min(f.n - 1, Math.floor((z - f.z0) / f.px))), k = (fz * f.n + fx) * 4, q = G.fl.daten;
      gras = Math.max(0, 1 - (q[k] + q[k + 1] + q[k + 2]) / 255); wald = q[k] / 255; const a = c => abstandBei(G.karte, 0, x, z, c, G.fenster.n, G.fenster), d = Math.min(a(0), a(1), a(2)); gras *= Math.max(0, Math.min(1, (d - 0.1) / 0.45));
      for (const f of grasDaempfer) if (gras > 0) gras *= f(x, z);
      const M = e.maske; if (gras > 0 && M) { const n = M.image.width, mi = Math.floor((x - e.t.x0) / e.t.ka * n), mj = Math.floor((z - e.t.z0) / e.t.ka * n); if (M.image.data[Math.max(0, Math.min(n - 1, mj)) * n + Math.max(0, Math.min(n - 1, mi))] > 127) gras = 0; }
    }
    if (Math.abs(D[o] - y) < 0.002 && Math.abs(D[o + 1] - gras) < 0.01) return false;
    D[o] = y; D[o + 1] = gras; D[o + 2] = wald; D[o + 3] = 1; return true;
  }
  aktualisieren(kamera) {
    const an = this.an && this.bodenWahl.art === 'gezeichnet' && !!this.bodenWahl.teile; if (!an) { if (this.felder.size) this.leeren(); return; } if (!this.mat) this.bauen();
    const k = kamera.position, ci = Math.round(k.x / ZELLE) - N / 2, cj = Math.round(k.z / ZELLE) - N / 2, alt = this.stand; this.u.uAuge.value.copy(k); let neu = false;
    if (!alt || Math.abs(ci - alt[0]) >= N || Math.abs(cj - alt[1]) >= N) { for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) this.zelle(ci + i, cj + j); neu = true; this.stand = [ci, cj]; }
    else if (ci !== alt[0] || cj !== alt[1]) {   // nur die neu hereingekommenen Streifen
      for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) { const a = ci + i, b = cj + j; if (a < alt[0] || a >= alt[0] + N || b < alt[1] || b >= alt[1] + N) neu = this.zelle(a, b) || neu; }
      this.stand = [ci, cj];
    }
    for (let m = 0; m < 260; m++) { const i = this.lauf % N, j = Math.floor(this.lauf / N); this.lauf = (this.lauf + 127) % (N * N); neu = this.zelle(ci + i, cj + j) || neu; }
    if (neu) this.tex.needsUpdate = true;
    // Felder im Umkreis
    const fi = Math.floor(k.x / FELD), fj = Math.floor(k.z / FELD), R = Math.ceil(WEITE / FELD), da = new Set();
    for (let j = -R; j <= R; j++) for (let i = -R; i <= R; i++) {
      const x = (fi + i) * FELD, z = (fj + j) * FELD, d = Math.hypot(x + FELD / 2 - k.x, z + FELD / 2 - k.z), nah = Math.max(0, d - FELD * 0.71); if (nah > WEITE) continue;
      const s = (fi + i) + ':' + (fj + j); da.add(s); let m = this.felder.get(s);
      if (!m) { m = this.frei.pop() ?? this.netz(); m.position.set(x, this.gelaende.terrainAn(x + FELD / 2, z + FELD / 2), z); m.updateMatrixWorld(); m.visible = true; this.felder.set(s, m); }
      const bedarf = dichteBei(nah), st = STUFEN.findLastIndex(([, a]) => a >= Math.min(1, bedarf) - 1e-6); m.geometry = this.geo[Math.max(0, st)];
    }
    for (const [s, m] of this.felder) if (!da.has(s)) { m.visible = false; this.frei.push(m); this.felder.delete(s); }
  }
  netz() { const m = new THREE.Mesh(this.geo[0], this.mat); m.name = 'wiese'; m.receiveShadow = true; m.castShadow = false; this.scene.add(m); this.netze.push(m); return m; }
  leeren() { for (const m of this.felder.values()) { m.visible = false; this.frei.push(m); } this.felder.clear(); this.stand = null; }
}

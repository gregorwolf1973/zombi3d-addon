// E11/E13: zeichnet die Teilchen aus client/rauchpool.mjs als weiche Rauchballen (Struktur, Licht von oben, Auslauf zum Boden), zur Kamera gedreht – zwei Zeichenaufrufe (Rauch normal, Feuer additiv).
// Beide Netze stehen von Anfang an in der Szene (die Shader werden mit dem ersten Bild übersetzt, nicht erst beim ersten Schuss). Rauch wird nachts dunkler.
import * as THREE from 'three';
import { Feuerbaelle } from './haubitzenfeuerball.mjs';
import { RauchPool, dahinter, Braende, ART, BRAND_NAH, BRAND_SICHT } from './rauchpool.mjs';
import { Flammen, flammenKreis } from './feuer.mjs';
import { brandStaerke } from '../gemeinsam/granaten.mjs';
import { NEBEL, nebelRadius, nebelMitte, nebelDeckel } from '../gemeinsam/nebel.mjs';
import { wind as WIND } from './wind.mjs';
import { TEIL } from './ultra.mjs';
import { rauchLicht, LICHTER } from './gefechtsbild.mjs';

const TABLET = typeof matchMedia === 'function' && matchMedia('(pointer: coarse)').matches;
const MOLOTOW_FLAMMEN = TABLET ? 14 : 30, WRACK_FLAMMEN = TABLET ? 4 : 8;

// 0.98.1 Gregor „alles zu hell im Rauch“: Rauch, Staub und Dunst dunkler (nie heller als die Umgebung); 0.98.9 „den weißen Rauch dunkler“: Rauch und Nebeltopf nochmals dunkler, Lichtkante schwächer
// 0.99.11 Gregor (Rauch tagsüber weiß, nachts schwarz – Licht wird an den Teilchen gestreut): FARBE ist jetzt die Eigenfarbe (Albedo); die Helligkeit kommt aus Sonne und Himmel
// der Szene (uSonne, uHimmel): zur Sonne gewandte Seite hell, abgewandte grau, dichter Kern im Gegenlicht dunkel mit hellem Saum. Nachts kein Sonnenlicht → dunkle Silhouette,
// nur das nächste Feuer hellt den Rauch von unten orange auf (uFeuer). Ruß und Erde bleiben auch am Tag dunkel.
const FARBE = { [ART.RAUCH]: 0xcfccc6, [ART.STAUB]: 0xb3a487, [ART.RUSS]: 0x2e2b28, [ART.FEUER]: 0xffffff, [ART.NEBEL]: 0xdedcd6, [ART.ERDE]: 0x4d3f30, [ART.DUNST]: 0xbab7b0, [ART.MUENDUNG]: 0xb9c2cf, [ART.PULVER]: 0xb8b7b7 };
// 0.99.25 dunkle Schwaden: [Anteil der Teilchen, Mischung zum Ruß ab, + Spanne]; Tagesdichte: Faktor auf die Deckkraft bei vollem Tageslicht
const PULVER_HELL = 0.8;   // s, bis der Pulverrauch seine helle graubraune Farbe hat
const SCHWADE = { [ART.RAUCH]: [0.35, 0.45, 0.45], [ART.NEBEL]: [0.18, 0.3, 0.3], [ART.DUNST]: [0.3, 0.35, 0.35], [ART.PULVER]: [0.3, 0.08, 0.14] };
const TAG_DICHTE = { [ART.RAUCH]: 1.45, [ART.NEBEL]: 1.7, [ART.RUSS]: 1.3, [ART.ERDE]: 1.2, [ART.DUNST]: 1.25, [ART.MUENDUNG]: 1.0, [ART.PULVER]: 1.65 };
// Partikel-Paket 1 (Gregor 8.12.): jeder der vier Ballen als Bildfolge (BILDER Bilder nebeneinander, in Schleife) – Rand und Inneres wandern im Kreis durch das Rauschen,
// der Rauch quillt, statt nur zu wachsen und sich zu drehen. Der Shader blendet zwischen zwei Nachbarbildern.
export const BILDER = 8, BILD_HZ = 1.6;   // Bilder je Ballen, Bilder je Sekunde
// E13: vier verschiedene Rauchballen (je eine Zeile): ausgefranster Rand und innere Struktur aus Wertrauschen. Rot = Helligkeit im Ballen, Alpha = Dichte.
function wolkenTextur(G = 96) {
  const gitter = new Float32Array(64 * 64); let s = 7; for (let i = 0; i < gitter.length; i++) { s = (s * 48271) % 2147483647; gitter[i] = s / 2147483647; }   // immer dasselbe Bild
  const glatt = t => t * t * (3 - 2 * t), wert = (x, y) => { const x0 = Math.floor(x), y0 = Math.floor(y), fx = glatt(x - x0), fy = glatt(y - y0), w = (a, b) => gitter[(b & 63) * 64 + (a & 63)];
    return (w(x0, y0) * (1 - fx) + w(x0 + 1, y0) * fx) * (1 - fy) + (w(x0, y0 + 1) * (1 - fx) + w(x0 + 1, y0 + 1) * fx) * fy; };
  const rauschen = (x, y) => wert(x, y) * 0.55 + wert(x * 2.1 + 17, y * 2.1 + 5) * 0.28 + wert(x * 4.3 + 3, y * 4.3 + 29) * 0.17;
  const px = new Uint8Array(G * G * 4 * 4 * BILDER);
  for (let v = 0; v < 4; v++) for (let b = 0; b < BILDER; b++) for (let y = 0; y < G; y++) for (let x = 0; x < G; x++) {
    const ph = b / BILDER * Math.PI * 2, kx = Math.cos(ph), ky = Math.sin(ph);
    const u = x / (G - 1) * 2 - 1, w = y / (G - 1) * 2 - 1, r = Math.hypot(u, w), ox = v * 13.7, rand = rauschen(u * 2.6 + ox + 30 + kx * 0.28, w * 2.6 + 30 + ky * 0.28), innen = rauschen(u * 3.6 + ox + 50 - ky * 0.45, w * 3.6 + 11 + kx * 0.45);
    const dichte = glatt(Math.max(0, Math.min(1, (0.98 - r - (rand - 0.5) * 0.85) / 0.6))) * glatt(Math.max(0, Math.min(1, (1 - r) / 0.12)));
    const i = ((v * G + y) * G * BILDER + b * G + x) * 4;
    px[i] = px[i + 1] = px[i + 2] = Math.max(0, Math.min(255, (0.5 + (innen - 0.5) * 1.5) * 255)); px[i + 3] = dichte * (0.65 + 0.35 * glatt(Math.max(0, Math.min(1, (innen - 0.25) * 1.8)))) * 255;
  }
  const t = new THREE.DataTexture(px, G * BILDER, G * 4); t.magFilter = THREE.LinearFilter; t.minFilter = THREE.LinearMipmapLinearFilter; t.generateMipmaps = true; t.needsUpdate = true;
  return t;
}
const VERTEX = `
#define BILDZAHL ${BILDER}.0
attribute vec3 aOrt; attribute vec4 aFarbe; attribute vec4 aMass; attribute vec3 aStreck; uniform vec4 uFeuer;
varying float vFetz;
varying vec2 vUv; varying vec2 vUv2; varying float vMisch; varying vec4 vFarbe; varying float vOben; varying float vHoehe; varying vec2 vEcke; varying float vFeuer; varying float vTiefe; varying float vWeichM;
${TEIL.gefecht ? `uniform vec4 uLP[${LICHTER}]; uniform vec3 uLC[${LICHTER}]; varying vec3 vBlitz;` : ''}
#include <fog_pars_vertex>
void main() {
  vec4 mvPosition = modelViewMatrix * vec4(aOrt, 1.0);
  float c = cos(aMass.y), s = sin(aMass.y);
  vec2 ecke = mat2(c, s, -s, c) * position.xy * aMass.x;
  vec2 zug = (viewMatrix * vec4(aStreck, 0.0)).xy; float zl = length(zug); vFetz = step(0.001, dot(aStreck, aStreck));
  if (zl > 0.001) ecke += zug / zl * dot(ecke, zug / zl) * zl;
  mvPosition.xy += ecke;
  vEcke = mat2(c, s, -s, c) * position.xy; vOben = vEcke.y;   // Richtung im Ballen auf dem Bildschirm: Licht von oben, Seite zur Sonne
  vFeuer = uFeuer.w * (1.0 - smoothstep(2.0, 14.0, distance(aOrt, uFeuer.xyz))) * (1.0 - smoothstep(2.0, 12.0, aOrt.y - uFeuer.y));   // Feuerschein in der Nähe
  vHoehe = aOrt.y + ecke.x * viewMatrix[1][0] + ecke.y * viewMatrix[1][1] - aMass.w;   // Höhe dieses Eckpunkts über dem Boden
  float kurz = step(100.0, aMass.z), mz = aMass.z - kurz * 100.0;   // 0.99.150 kurz = Mündungsrauch (Nahausblendung erst dicht vor der Linse)
  float zeile = floor(mz / 16.0), bild = mz - zeile * 16.0, b0 = floor(bild);   // aMass.z = Ballen · 16 + Bild (0 … BILDER)
  vec2 zelle = vec2(1.0 / BILDZAHL, 0.25), kern = clamp(uv, 0.01, 0.99);
  vUv = (kern + vec2(b0, zeile)) * zelle; vUv2 = (kern + vec2(mod(b0 + 1.0, BILDZAHL), zeile)) * zelle; vMisch = bild - b0; vFarbe = aFarbe;
  vFarbe.a *= mix(smoothstep(1.2, 7.0, -mvPosition.z), smoothstep(0.1, 0.6, -mvPosition.z), kurz);   // dicht vor der Kamera ausblenden (Sicht und Füllrate)
  vTiefe = -mvPosition.z; vWeichM = 0.12 + aMass.x * 0.1;   // 0.99.37 weiche Ränder: Abstand, über den der Ballen vor Wand und Boden ausläuft
  gl_Position = projectionMatrix * mvPosition;${TEIL.gefecht ? `
  vBlitz = vec3(0.0); { vec3 eckeW = aOrt + ecke.x * vec3(viewMatrix[0][0], viewMatrix[1][0], viewMatrix[2][0]) + ecke.y * vec3(viewMatrix[0][1], viewMatrix[1][1], viewMatrix[2][1]);   // 26.12. Feuerschein frischer Explosionen je Ecke
    for (int i = 0; i < ${LICHTER}; i++) { float k = clamp(1.0 - distance(eckeW, uLP[i].xyz) / uLP[i].w, 0.0, 1.0); vBlitz += uLC[i] * k * k; } }` : ''}
  #include <fog_vertex>
}`;
const FRAGMENT = `
#include <packing>
uniform sampler2D karte; uniform float hell; uniform float licht; uniform vec3 uSonne; uniform vec3 uHimmel; uniform vec3 uSonneV;
uniform sampler2D uTiefe; uniform float uWeich; uniform float uWeiss; uniform vec2 uNF; uniform vec2 uBild;
varying vec2 vUv; varying vec2 vUv2; varying float vMisch; varying vec4 vFarbe; varying float vOben; varying float vHoehe; varying vec2 vEcke; varying float vFeuer; varying float vTiefe; varying float vWeichM;
varying float vFetz;${TEIL.gefecht ? ' varying vec3 vBlitz;' : ''}
#include <fog_pars_fragment>
void main() {
  vec4 t = mix(texture2D(karte, vUv), texture2D(karte, vUv2), vMisch);
  float a = t.a * vFarbe.a * smoothstep(0.0, 0.9, vHoehe);   // weich zum Boden auslaufen statt an ihm hart abgeschnitten zu werden
  if (vFetz > 0.5) a *= smoothstep(0.12, 0.62, t.a + (t.r - 0.5) * 0.9);
  if (uWeich > 0.5) {   // 0.99.37 weiche Teilchen: vor Wänden, Häusern und Fahrzeugen nach der Szenentiefe ausblenden statt hart abschneiden
    float sz = -perspectiveDepthToViewZ(texture2D(uTiefe, gl_FragCoord.xy / uBild).x, uNF.x, uNF.y);
    a *= smoothstep(0.0, 1.0, clamp((sz - vTiefe) / vWeichM, 0.0, 1.0));
  }
  if (a < 0.004) discard;
  if (uWeiss > 0.5) { gl_FragColor = vec4(1.0, 1.0, 1.0, a); return; }   // 25.12. nur die Deckung, siehe client/szene.mjs rauchVorSchatten
  vec3 farbe = vFarbe.rgb;
  if (licht > 0.5) {
    float seite = clamp(dot(vEcke, uSonneV.xy) * 0.7, -1.0, 1.0), gegen = max(0.0, -uSonneV.z);   // gegen > 0: Sonne hinter dem Rauch
    float sonnig = clamp(0.6 + 0.45 * seite + 0.35 * uSonneV.z - 0.45 * t.a * gegen, 0.04, 1.2) * (0.65 + 0.35 * t.r) * 1.45;
    float saum = gegen * (1.0 - t.a) * 0.7;
    vec3 l = uHimmel * (0.65 + 0.35 * t.r) * (0.9 + 0.1 * clamp(vOben, -1.0, 1.0)) + uSonne * (sonnig + saum);
    farbe = vFarbe.rgb * l * hell + vFarbe.rgb * vec3(1.0, 0.42, 0.12) * vFeuer * t.a * clamp(0.3 - 0.7 * vOben, 0.0, 1.0);   // Feuerschein nur unten am dichten Ballen${TEIL.gefecht ? '\n    farbe += max(vFarbe.rgb, vec3(0.1)) * vBlitz * (0.4 + 0.6 * t.a) * (0.6 + 0.4 * t.r);' : ''}
  } else farbe *= hell;
  gl_FragColor = vec4(farbe, a);
  #include <colorspace_fragment>
  #ifdef USE_FOG
    float nb = smoothstep(fogNear, fogFar, vFogDepth) * 0.4;   // 0.96.0 Rauch bleibt im Nebel dunkel: nur 40 % der Nebelblende
    gl_FragColor.rgb = mix(gl_FragColor.rgb, fogColor, nb);
  #endif
}`;

// 0.99.37 Weiche Teilchen: client/szene.mjs zeichnet die Rauchschichten in einem eigenen Durchgang nach der Welt (scene.userData.partikel) und gibt über diese
// gemeinsamen Uniforms die Tiefe der Welt mit; ohne Szene (Tests, Werkzeuge) hart wie bisher
export function weichUniforms() { return { uTiefe: { value: null }, uWeich: { value: 0 }, uWeiss: { value: 0 }, uNF: { value: new THREE.Vector2(0.1, 2000) }, uBild: { value: new THREE.Vector2(1, 1) } }; }

class Schicht {
  constructor(scene, karte, max, feuer, weich = weichUniforms()) {
    const g = new THREE.InstancedBufferGeometry(), q = new THREE.PlaneGeometry(2, 2);
    g.index = q.index; g.setAttribute('position', q.attributes.position); g.setAttribute('uv', q.attributes.uv);
    const attr = (n, breit) => { const a = new THREE.InstancedBufferAttribute(new Float32Array(max * breit), breit); a.setUsage(THREE.DynamicDrawUsage); g.setAttribute(n, a); return a; };
    this.ort = attr('aOrt', 3); this.farbe = attr('aFarbe', 4); this.mass = attr('aMass', 4); this.streck = attr('aStreck', 3); g.instanceCount = 1;   // ein unsichtbares Teilchen: Shader sofort übersetzen
    const mat = new THREE.ShaderMaterial({ vertexShader: VERTEX, fragmentShader: FRAGMENT, uniforms: THREE.UniformsUtils.merge([THREE.UniformsLib.fog, { karte: { value: null }, hell: { value: 1 }, licht: { value: feuer ? 0 : 1 }, uSonne: { value: new THREE.Vector3(0.6, 0.6, 0.6) }, uHimmel: { value: new THREE.Vector3(0.43, 0.43, 0.43) }, uSonneV: { value: new THREE.Vector3(0, 0.7, 0.7) }, uFeuer: { value: new THREE.Vector4(0, -999, 0, 0) } }]), transparent: true, depthWrite: false, fog: !feuer, blending: feuer ? THREE.AdditiveBlending : THREE.NormalBlending });
    mat.uniforms.karte.value = karte; Object.assign(mat.uniforms, weich); if (TEIL.gefecht) { const L = scene.userData.rauchLicht ??= rauchLicht(); mat.uniforms.uLP = L.uLP; mat.uniforms.uLC = L.uLC; }   // dieselben Objekte für beide Schichten (nicht kopiert)
    this.netz = new THREE.Mesh(g, mat); this.netz.frustumCulled = false; this.netz.renderOrder = feuer ? 9 : 8; if (!feuer) this.netz.userData.deckt = this; scene.add(this.netz); this.n = this.zahl = 0;
  }
  setze(q, r, g, b, a) { const i = this.n++; this.ort.array.set([q.x, q.y, q.z], i * 3); this.farbe.array.set([r, g, b, a], i * 4); this.streck.array.set([q.sx ?? 0, q.sy ?? 0, q.sz ?? 0], i * 3); const k = q.dreh * 3.7 % 1; this.mass.array.set([RauchPool.radius(q), q.dreh + q.t * (k - 0.5) * 0.9, (Math.floor(q.dreh * 13) % 4) * 16 + (q.t * BILD_HZ + q.dreh * 5.3) % BILDER + (q.art === ART.MUENDUNG ? 100 : 0), q.boden], i * 4); }   // langsam drehen (je Teilchen anders), eines von vier Ballenbildern, Bildfolge läuft mit dem Alter (je Teilchen versetzt)
  fertig() {
    this.zahl = this.n; if (!this.n) { this.mass.array[0] = 0; this.farbe.array[3] = 0; }
    this.netz.geometry.instanceCount = Math.max(1, this.n); this.n = 0;
    this.ort.needsUpdate = this.farbe.needsUpdate = this.mass.needsUpdate = this.streck.needsUpdate = true;
  }
}

const HF_GROSS = 700;
export class Rauch {
  constructor(scene) {
    this.pool = new RauchPool(); this.gross = new RauchPool(HF_GROSS);   // 22.12. großer Haubitzenrauch: eigener Vorrat, nichts verdrängt ihn, keine Grafikstufe dünnt ihn aus
    this.braende = new Braende(this.pool);
    const karte = wolkenTextur(), ziel = scene.userData?.partikel ?? scene, wu = ziel.userData?.weichU ?? weichUniforms();
    this.weich = new Schicht(ziel, karte, this.pool.max + this.gross.max, false, wu); this.lohe = new Feuerbaelle(ziel); this.feuer = new Schicht(ziel, karte, this.pool.max, true, wu);
    // 25.12. Gregor: „der Rauch der PzH 2000 im Hintergrund“ lag vor der Explosion – diese Ballen kommen in einem eigenen Durchgang nach der Welt, also auch nach Explosionen und Bränden
    // (client/grossfeuer.mjs). Was hinter einer solchen Wolke liegt (davor() liefert sie), wird darum schon mit der Welt gezeichnet, vor ihnen (renderOrder 8 < 10), ohne weichen Auslauf
    this.hinten = ziel === scene ? null : new Schicht(scene, karte, this.pool.max + this.gross.max, false); this.davor = null;
    if (this.hinten) for (const k of ['hell', 'uSonne', 'uHimmel', 'uSonneV', 'uFeuer', ...(TEIL.gefecht ? ['uLP', 'uLC'] : [])]) this.hinten.netz.material.uniforms[k] = this.weich.netz.material.uniforms[k];
    this.pulverFrisch = new THREE.Color(0x6a6663); this.tmp2 = new THREE.Color();
    this.farben = Object.fromEntries(Object.entries(FARBE).map(([k, f]) => [k, new THREE.Color(f)]));
    this.flammen = new Flammen(scene); this.flaechen = []; this.baelle = []; this.nebelListe = []; this.flackern = 0;   // 0.57.0: züngelnde Flammen (Molotow, Wracks)
    this.heiss = new THREE.Color(0xffd36a); this.glut = new THREE.Color(0xd8420c); this.tmp = new THREE.Color(); this.liste = []; this.leer = false;
  }
  // 0.57.0 Brandfläche (Molotow) um p mit Radius r, dauer s
  flaeche(p, r, dauer, gelaende, alter = 0) {
    const fuss = flammenKreis(MOLOTOW_FLAMMEN, r * 0.88).map(f => ({ ...f, y: gelaende.hoeheAn(p[0] + f.x, p[2] + f.z, 0) - 0.08 }));
    this.flaechen.push({ p, r, dauer, t: alter, fuss, rauch: 0 }); this.flammen.fleck(p, r * 1.15, dauer - alter, gelaende);
    this.pool.boden = p[1]; if (alter) return;
    for (let i = 0, n = this.pool.zahl(10); i < n; i++) { const w = i * 2.4, v = 1.5 + Math.random() * 3; this.pool.neu(ART.FEUER, p[0], p[1] + 0.5, p[2], Math.cos(w) * v, 0.5 + Math.random() * 2.5, Math.sin(w) * v, 0.5, 1 + Math.random() * 0.8, 0.8, 0.3 + Math.random() * 0.35, 2.5); }   // Feuerball beim Zerplatzen
  }
  // 0.79.0 Nebelwand der Rauchgranate um p (Alter in s): weißgraue Ballen bis zur Sperre des Servers (gemeinsam/nebel.mjs); 0.83.0 locker, groß, die Wolke zieht mit dem Wind und zerfasert in Windrichtung
  // 11.12. Wind wie der übrige Rauch (client/wind.mjs; am Schießstand vom Server eingestellt, der damit auch die Sperre rechnet): beim Zünden festgehalten
  nebel(p, alter = 0) { this.nebelListe.push({ p, t: alter, n: alter ? 30 : 0, w: WIND.duenner ? [WIND.grund.x, WIND.grund.z] : nebelDeckel([WIND.grund.x, WIND.grund.z]) }); }   // Mitte mit dem Grundwind wie der Server (Böen bewegen nur die Teilchen)
  nebelSchritt(dt) {
    for (let i = this.nebelListe.length - 1; i >= 0; i--) {
      const f = this.nebelListe[i]; f.t += dt;
      if (f.t >= NEBEL.dauer) { this.nebelListe.splice(i, 1); continue; }
      const r = nebelRadius(f.t), dicht = Math.min(1, 0.4 + 0.6 * (NEBEL.dauer - f.t) / NEBEL.ab);
      this.pool.boden = f.p[1] - 0.2; const [mx, mz] = nebelMitte({ x: f.p[0], z: f.p[2], t: f.t, w: f.w }), lee = NEBEL.drift - 1, [windX, windZ] = f.w;   // Teilchen treiben mit vollem Wind, die Mitte langsamer
      for (f.n = Math.min(50, f.n + dt * (f.t < 1.5 ? 18 : 9) * Math.max(0.5, this.pool.menge)); f.n >= 1; f.n--) {
        const w = Math.random() * 6.283, d = Math.sqrt(Math.random()) * r * 0.8, h = Math.random();
        this.pool.neu(ART.NEBEL, mx + Math.cos(w) * d, f.p[1] + 0.4 + h * h * Math.min(5, r * 0.6), mz + Math.sin(w) * d, windX * lee + (Math.random() - 0.5) * 0.8, 0.1 + Math.random() * 0.3, windZ * lee + (Math.random() - 0.5) * 0.8, 0.6, 4 + Math.random() * 3, 0.72 * dicht, 8 + Math.random() * 4, 0, 0.18);
      }
    }
  }
  // 0.58.0 Explosion: kurzer Feuerball aus hochschlagenden Flammen und Glutwolken, danach Rußfleck am Boden; r = Größe in m
  feuerball(p, r, gelaende) {
    this.baelle.push({ p, r, t: 0, fuss: flammenKreis(TABLET ? 6 : 11, r * 0.4) }); this.pool.boden = p[1] - 0.6;
    for (let i = 0, n = this.pool.zahl(10); i < n; i++) { const w = Math.random() * 6.283, v = 1 + Math.random() * r; this.pool.neu(ART.FEUER, p[0], p[1] + 0.3, p[2], Math.cos(w) * v, Math.random() * v * 1.2, Math.sin(w) * v, r * 0.12, r * (0.3 + Math.random() * 0.2), 0.85, 0.25 + Math.random() * 0.35, 3); }
    if (gelaende) this.flammen.fleck([p[0], gelaende.terrainAn(p[0], p[2]), p[2]], r * 0.6, 0.3, gelaende);
  }
  flammenSchritt(dt, hx, hz) {
    this.flackern += dt; const klein = TABLET ? 1.15 : 1;
    for (let i = this.baelle.length - 1; i >= 0; i--) {
      const b = this.baelle[i]; b.t += dt; const u = b.t / 0.75;
      if (u >= 1) { this.baelle.splice(i, 1); continue; }
      const auf = Math.min(1, u * 5), ab = 1 - Math.max(0, (u - 0.35) / 0.65);
      b.fuss.forEach((q, k) => this.flammen.setze(b.p[0] + q.x * (0.5 + u), b.p[1] - 0.5 + u * b.r * 0.35 * (k % 3), b.p[2] + q.z * (0.5 + u), b.r * 0.34 * q.b * (0.6 + u * 0.7), b.r * 0.42 * q.h * auf * (1 - u * 0.3), q.saat, ab));
    }
    for (let i = this.flaechen.length - 1; i >= 0; i--) {
      const f = this.flaechen[i]; f.t += dt;
      if (f.t >= f.dauer) { this.flaechen.splice(i, 1); continue; }
      const aus = Math.min(1, (f.dauer - f.t) / 2.5), auf = 1 + 0.7 * Math.max(0, 1 - f.t / 0.7),   // Stichflamme am Anfang, am Ende werden sie klein
 stark = brandStaerke(f.t), n = f.fuss.length;
      f.fuss.forEach((q, k) => {
        // von außen nach innen erlöschen nach und nach Flammen, die übrigen werden niedriger
        const lebt = Math.max(0, Math.min(1, (n * (0.2 + 0.8 * stark) - k) / 2)); if (!lebt) return;
        const s = 0.85 + 0.2 * Math.sin(this.flackern * 5.3 + k * 1.9) * Math.sin(this.flackern * 2.7 + k), wachsen = Math.min(1, f.t * 6 - k / f.fuss.length);
        this.flammen.setze(f.p[0] + q.x, q.y, f.p[2] + q.z, q.b * klein * (0.6 + 0.4 * aus) * (0.6 + 0.4 * stark), q.h * s * auf * (0.25 + 0.75 * aus) * (0.45 + 0.55 * stark) * wachsen, q.saat, Math.min(1, aus * 1.6) * lebt);
      });
      this.pool.boden = f.p[1];
      for (f.rauch = Math.min(3, f.rauch + dt * 4.5 * this.pool.menge * stark * (f.t > 0.4 ? 1 : 0)); f.rauch >= 1; f.rauch--) {
        const w = Math.random() * 6.283, d = Math.random() * f.r * 0.7;
        this.pool.neu(ART.RUSS, f.p[0] + Math.cos(w) * d, f.p[1] + 1.7 + Math.random() * 0.6, f.p[2] + Math.sin(w) * d, 0, 0, 0, 0.35, 1.2 + Math.random(), 0.5, 2.5 + Math.random() * 2, 0, 1 + Math.random() * 0.7);
      }
    }
    let nr = 0;
    for (const b of [...this.braende.liste.values()].sort((a, c) => a.d - c.d)) {
      const s = Braende.feuerStaerke(b.alter); if (b.d > BRAND_SICHT || s <= 0) continue;
      const n = nr++ < BRAND_NAH ? WRACK_FLAMMEN : 2, sw = Math.sin(b.w), cw = Math.cos(b.w);
      for (let k = 0; k < n; k++) {
        const saat = (k * 0.6180339 + b.k * 0.137) % 1, lang = ((k + 0.5) / n - 0.5) * 0.75 * b.l, quer = (saat - 0.5) * 0.65 * b.b;
        const h = (1 + saat * 0.8) * (0.85 + 0.2 * Math.sin(this.flackern * 4.7 + k * 2.3 + b.k));
        this.flammen.setze(b.x + sw * lang + cw * quer, b.y + 0.45 + 0.35 * ((k * 3 % 4) / 4), b.z + cw * lang - sw * quer, 0.9 + saat * 0.5, h * (0.35 + 0.65 * s), saat, Math.min(1, s * 1.5));
      }
    }
    this.flammen.fertig(dt);
  }
  // Stelle des nächsten Feuers (Wrack oder Brandfläche) für das Flackerlicht oder null
  scheine(aus) {
    this.braende.scheine(aus);
    for (const f of this.flaechen) { const s = Math.min(1, (f.dauer - f.t) / 2.5) * (0.35 + 0.65 * brandStaerke(f.t)); if (s > 0) aus.push({ x: f.p[0], y: f.p[1] + 1.2, z: f.p[2], s: 0.6 * s, r: 11 }); }
  }
  licht(hx, hz, weit = 60) {
    let best = this.braende.licht(hx, hz, weit), bd = best ? Math.hypot(best.x - hx, best.z - hz) : weit;
    for (const f of this.flaechen) { const d = Math.hypot(f.p[0] - hx, f.p[2] - hz); if (d < bd) { bd = d; best = { x: f.p[0], y: f.p[1], z: f.p[2], s: Math.min(1, (f.dauer - f.t) / 2.5) * (0.35 + 0.65 * brandStaerke(f.t)) }; } }
    return best;
  }
  // dt s; kamera: zum Sortieren (hinten zuerst); hoerer { x, z }; dunkel 0..1
  // Licht der Szene (szene.sonne, szene.hemi) für die Rauchfarbe; π wie bei three.js-Lambert (Lichtstärke → Helligkeit)
  lichtSetzen(szene, kamera, hoerer) {
    const u = this.weich.netz.material.uniforms, so = szene?.sonne, he = szene?.hemi; if (!so || !he) return;
    u.uSonne.value.set(so.color.r, so.color.g, so.color.b).multiplyScalar(so.intensity / Math.PI);
    u.uHimmel.value.set(he.color.r + he.groundColor.r, he.color.g + he.groundColor.g, he.color.b + he.groundColor.b).multiplyScalar(0.5 * he.intensity / Math.PI);
    const r = u.uSonneV.value.copy(so.position).sub(so.target.position).normalize(); u.uSonne.value.multiplyScalar(Math.max(0, Math.min(1, (r.y + 0.05) / 0.15))); r.transformDirection(kamera.matrixWorldInverse);   // Sonne unter dem Horizont: kein Sonnenlicht
    const f = this.licht(hoerer.x, hoerer.z, 60); u.uFeuer.value.set(f?.x ?? 0, (f?.y ?? -999) + 1, f?.z ?? 0, f ? 0.45 * (f.s ?? 1) * (0.85 + 0.15 * Math.sin(performance.now() * 0.013)) : 0);
  }
  aktualisieren(dt, kamera, hoerer, dunkel = 0, szene = null) {
    this.lichtSetzen(szene, kamera, hoerer);
    this.braende.schritt(dt, hoerer.x, hoerer.z); this.flammenSchritt(dt, hoerer.x, hoerer.z); this.nebelSchritt(dt); this.pool.schritt(dt); this.gross.schritt(dt); this.lohe.aktualisieren(dt);
    const l = this.liste; l.length = 0;
    for (const P of [this.pool.p, this.gross.p]) for (const q of P) if (q.an) { q.tiefe = (q.x - kamera.position.x) ** 2 + (q.y - kamera.position.y) ** 2 + (q.z - kamera.position.z) ** 2; l.push(q); }
    if (!l.length && this.leer) return;
    this.leer = !l.length; l.sort((a, b) => b.tiefe - a.tiefe);
    this.weich.netz.material.uniforms.hell.value = 1 - 0.9 * dunkel;
    const W = (this.hinten && this.davor?.()) || [], kx = kamera.position.x, kz = kamera.position.z;
    const tag = 1 - Math.min(1, dunkel * 1.5);   // 0.98.0 nachts dunkel wie die Szene (vorher 0,3)
    for (const q of l) {
      if (q.art === ART.FEUER) { const c = this.tmp.copy(this.heiss).lerp(this.glut, q.t / q.T); this.feuer.setze(q, c.r, c.g, c.b, RauchPool.alpha(q)); }
      else {
        // 0.99.25 Gregor: „Tagsüber muss der Rauch wieder undurchsichtiger werden, teilweise schwarze bzw. dunkle Schwaden“ – je Teilchen fest (aus q.dreh): ein Teil wird zur dunklen Schwade, am Tag deckt der Rauch dichter
        let c = this.farben[q.art]; const h = 0.9 + (q.dreh * 7 % 1) * 0.2, S = SCHWADE[q.art], wahl = q.dreh * 5.31 % 1;
        if (S && wahl < S[0]) c = this.tmp.copy(c).lerp(this.farben[ART.RUSS], S[1] + (q.dreh * 11.7 % 1) * S[2]);
        if (q.art === ART.PULVER && q.t < PULVER_HELL) c = this.tmp2.copy(this.pulverFrisch).lerp(c, q.t / PULVER_HELL);   // frisch aus dem Rohr kurz dunkler
        const a = RauchPool.alpha(q) * (q.art === ART.STAUB || q.art === ART.DUNST ? 0.72 : 1) * (1 + ((TAG_DICHTE[q.art] ?? 1) - 1) * tag);
        (W.length && dahinter(W, q.x, q.z, RauchPool.radius(q), kx, kz) ? this.hinten : this.weich).setze(q, c.r * h, c.g * h, c.b * h, Math.min(0.97, a));
      }   // 0.98.0 Staub/Dunst durchsichtiger: keine braune Wand mit harter Kante, wo große Flächen Gebäude und Boden schneiden   // 0.96.0 gleichmäßigere Farbe je Teilchen (vorher 0,75 … 1,25)
    }
    this.weich.fertig(); this.hinten?.fertig(); this.feuer.fertig();
  }
}

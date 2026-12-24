// 22.12. Gregor: „Die Effekte, wenn ich in den Boden oder gegen einen Baum schieße, sind schlecht, das muss realistischer werden“ und „Wenn ich am Boden liege und
// schieße, soll je nach Untergrund Matsch spritzen oder Gräser durch die Luft wirbeln.“ Statt runder Punkte fliegen hier Stücke mit Form: Erdklumpen und Steinchen
// (unregelmäßiger Umriss, oben heller), Grashalme und Laub (flattern, sinken langsam), Holzspäne und Rinde (überschlagen sich), Matsch- und Wassertropfen (in
// Flugrichtung gezogen) und ein Staubschleier, der hochgerissen wird, abbremst, wächst und stehen bleibt. Alles außer dem Gras wird im Shader gezeichnet.
// 23.12. Gregor: „das herumfliegende Gras beim Schießen muss echter aussehen“: Halme sind räumliche, gebogene Bänder mit Fotos echter Halme (welt/texturen/halme.webp,
// tools/halme_bauen.mjs), überschlagen sich, werden schnell gebremst, treiben mit dem Wind und legen sich flach hin; dazu Büschel mit Erdballen.
// EIN Instanznetz, ein Zeichenaufruf; gleiche Schnittstelle wie Partikel in client/effekte.mjs (menge, helligkeit, aktualisieren).
// Stücke landen auf der Bodenhöhe, die beim Ausstoßen mitgegeben wird, bleiben kurz liegen und vergehen dort (nichts schwebt).
import * as THREE from 'three';
import { wind } from './wind.mjs';

// Typ → [Breite, Länge] der Fläche (Anteil der Größe), Schwere m/s², Luftbremse 1/s, landet (bleibt liegen) ja/nein
export const STUECK = Object.freeze({
  schleier: { nr: 0, form: [1, 1], schwere: 0.5, bremse: 3.2, liegt: false },
  klumpen: { nr: 1, form: [1, 0.85], schwere: 9.8, bremse: 0.25, liegt: true },
  halm: { nr: 2, form: [0.1, 1], schwere: 9.8, bremse: 6.5, liegt: true, gras: true },   // sinkt mit ~1,5 m/s (vorher 3,8: fiel wie ein Stein)
  span: { nr: 3, form: [0.24, 1], schwere: 9.8, bremse: 0.9, liegt: true },
  tropfen: { nr: 4, form: [1, 1], schwere: 9.8, bremse: 0.35, liegt: false },
  blatt: { nr: 5, form: [0.6, 1], schwere: 9.8, bremse: 3.4, liegt: true },
  stein: { nr: 6, form: [1, 0.8], schwere: 9.8, bremse: 0.15, liegt: true },
  funke: { nr: 7, form: [1, 1], schwere: 9.8, bremse: 1.6, liegt: false },   // 22.12. glühender Strich in Flugrichtung (Kugel auf Blech, Stein, Klinker)
  bueschel: { nr: 8, form: [1, 1], schwere: 9.8, bremse: 0.8, liegt: true, gras: true },   // 23.12. Grasbüschel mit Erdballen
  strahl: { nr: 9, form: [1, 1], schwere: 9.8, bremse: 0.35, liegt: false },   // 23.12. hochgerissener Erdstrahl einer Explosion: in Flugrichtung gestreckt, zerbröselt mit dem Alter
});
const TYPEN = Object.values(STUECK).sort((a, b) => a.nr - b.nr);
export const LIEGEN = 0.35;   // s: so lange bleibt ein gelandetes Stück sichtbar liegen (mindestens), dann blendet es aus
export const LIEGEN_GRAS = 1.6;   // s: Halme und Büschel bleiben länger liegen
export const HALM_BREITE = Object.freeze([0.046, 0.042, 0.038, 0.043, 0.039, 0.04, 0.032, 0.035, 0.055, 0.053, 0.044, 0.019, 0.071, 0.069, 0.072, 0.064, 0.5, 0.5, 0.5, 0.5]);   // Feldbreite / Halmlänge (tools/halme_bauen.mjs)
const REIHEN = 7;   // Stützstellen längs (Halme biegen sich)
let halmBild = null;   // ein Bild für alle
function halmTextur(da) {
  if (halmBild) { if (halmBild.image) da.value = 1; else halmBild.userData.warten.push(da); return halmBild; }
  const t = halmBild = new THREE.Texture(); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4; t.userData.warten = [da];
  if (typeof Image !== 'undefined') { const b = new Image(); b.onload = () => { t.image = b; t.needsUpdate = true; for (const d of t.userData.warten) d.value = 1; t.userData.warten.length = 0; }; b.src = 'welt/texturen/halme.webp'; }
  return t;
}

export class DreckSpray {
  // hoehe(x, z) (nur Explosionen, client/truemmer.mjs): eigene Bodenhöhe je Stück am Landeort (Trichter, Hang); null = dort steht ein Haus, das Stück vergeht über dem Dach
  constructor(scene, n = 2600) {
    this.hoehe = null;
    this.scene = scene; this.n = n; this.k = 0; this.menge = 1; this.an = 0;
    this.ort = new Float32Array(n * 3); this.v = new Float32Array(n * 3); this.art = new Float32Array(n * 4); this.farbe = new Float32Array(n * 4); this.dreh = new Float32Array(n * 2);
    // art: Größe, Typ, Rest 1..0, Saat · farbe: rgb (linear), Deckkraft · dreh: Winkel in der Bildebene, Kippen (scheinbare Länge 0..1, Überschlagen)
    this.leben = new Float32Array(n); this.dauer = new Float32Array(n).fill(1); this.boden = new Float32Array(n); this.drehV = new Float32Array(n * 2); this.lag = new Uint8Array(n); this.ziel = new Uint8Array(n).fill(1);   // ziel: 0 = Landehöhe noch nicht gesucht, 1 = gilt, 2 = über einem Haus
    const g = new THREE.InstancedBufferGeometry(); const po = [], ix = []; for (let r = 0; r < REIHEN; r++) { const y = r / (REIHEN - 1) * 2 - 1, k = r * 2; po.push(-1, y, 0, 1, y, 0); if (r) ix.push(k - 2, k - 1, k + 1, k - 2, k + 1, k); }
    g.setAttribute('position', new THREE.Float32BufferAttribute(po, 3)); g.setIndex(ix);
    const at = (name, a, w) => { const q = new THREE.InstancedBufferAttribute(a, w); q.setUsage(THREE.DynamicDrawUsage); g.setAttribute(name, q); return q; };
    this.at = [at('aOrt', this.ort, 3), at('aV', this.v, 3), at('aArt', this.art, 4), at('aFarbe', this.farbe, 4), at('aDreh', this.dreh, 2)]; g.instanceCount = n;
    const form = TYPEN.map(t => `vec2(${t.form[0].toFixed(2)}, ${t.form[1].toFixed(2)})`).join(', ');
    const bildDa = { value: 0 };
    const mat = new THREE.ShaderMaterial({
      uniforms: { hell: { value: new THREE.Vector3(1, 1, 1) }, sonne: { value: new THREE.Vector3(0.3, 0.9, 0.3) }, bildDa, bild: { value: halmTextur(bildDa) } }, transparent: true, depthWrite: false, side: THREE.DoubleSide,
      vertexShader: `uniform vec3 sonne; varying vec3 vH; attribute vec3 aOrt; attribute vec3 aV; attribute vec4 aArt; attribute vec4 aFarbe; attribute vec2 aDreh; varying vec2 vP; varying vec4 vI; varying vec4 vF;
const vec2 FORM[${TYPEN.length}] = vec2[](${form});
const float BREIT[20] = float[](${HALM_BREITE.map(v => v.toFixed(3)).join(', ')});
void main() {
  vP = position.xy; vI = vec4(aArt.yzw, aDreh.y); vF = aFarbe; vH = vec3(0.0, 0.0, 1.0);
  if (aArt.z <= 0.0) { gl_Position = vec4(2.0, 2.0, 2.0, 1.0); return; }
  vec4 o = viewMatrix * vec4(aOrt, 1.0); vec2 q = position.xy; int t = int(aArt.y + 0.5); float gr = aArt.x;
  if (t == 2 || t == 8) {   // Gras: Band im Raum, aDreh.x = Überschlag, aDreh.y = 0 fliegt … 1 liegt
    float z0 = aArt.w, z1 = fract(z0 * 20.0), z2 = fract(z0 * 173.31), z3 = fract(z0 * 591.77), lg = aDreh.y, w = aDreh.x, L = gr * 2.0, s = q.y * 0.5; int feld = t == 8 ? 19 : int(z0 * 19.0);
    vec3 zurKam = normalize(cameraPosition - aOrt), P, n; float hb = gr * BREIT[feld] * 1.1;
    if (t == 8) {   // Büschel: der schwere Ballen hängt unten, die Halme pendeln; liegt am Ende schräg
      float k = mix(sin(w * 0.6) * 1.1, (z1 < 0.5 ? -1.0 : 1.0) * (0.5 + 0.7 * z2), lg), r = z3 * 6.283; vec3 A = vec3(sin(k) * cos(r), cos(k), sin(k) * sin(r)), B = normalize(cross(A, zurKam) + vec3(1e-4, 0.0, 0.0));
      P = A * ((s + 0.36) * L) + B * (q.x * hb); n = normalize(cross(B, A) + vec3(0.0, 0.6, 0.0)); vH.y = s + 0.5;
    } else {
      float r = z3 * 6.283, rolle = z2 * 6.283 + w * 0.41; vec3 K = normalize(vec3(cos(r), z1 - 0.5, sin(r))), a0 = normalize(cross(K, vec3(0.31, 0.87, 0.39))), b0 = cross(K, a0), A = a0 * cos(w) + b0 * sin(w), M = cross(A, K);
      vec3 N = K * sin(rolle) + M * cos(rolle); A = normalize(mix(A, vec3(A.x, 0.05 * z1, A.z) + vec3(1e-3, 0.0, 0.0), lg)); N = normalize(mix(N, vec3(0.0, 1.0, 0.0), lg)); vec3 B = normalize(cross(N, A)); N = cross(A, B);
      float teil = z1 < 0.4 ? 0.3 + z1 : 1.0, u0 = (1.0 - teil) * z2, bieg = (z2 - 0.3) * 2.2 + 0.55 * sin(w * 1.7 + r) * (1.0 - lg); bieg = mix(bieg, abs(bieg) * 0.45, lg) * teil; if (abs(bieg) < 0.02) bieg = 0.02;   // abgerissene Stücke sind kürzer
      float dreh = (z3 - 0.5) * 3.4 * (1.0 - 0.8 * lg) * s, c = cos(bieg * s), si = sin(bieg * s); L *= teil;
      vec3 T = A * c + N * si, Nk = N * c - A * si, W = B * cos(dreh) + Nk * sin(dreh); n = cross(W, T);
      float px = hb * projectionMatrix[1][1] / max(0.1, -o.z) * 360.0; if (feld < 16 && px < 0.75) { hb *= 0.75 / max(px, 0.02); vF.a *= max(0.3, px / 0.75); }   // fern: mindestens ~1,5 Bildpunkte breit, dafür blasser
      P = (A * si + N * (1.0 - c)) * (L / bieg) + W * (q.x * hb); vH.y = u0 + (s + 0.5) * teil;
    }
    vH.x = feld < 16 ? (float(feld) + q.x * 0.5 + 0.5) / 16.0 : (float(feld - 16) + q.x * 0.5 + 0.5) / 4.0; vH.y = vH.y * 0.5 + (feld < 16 ? 0.5 : 0.0);
    // Sonne von beiden Seiten (dünnes Blatt), im Gegenlicht leuchtet es durch
    vH.z = 0.62 + 0.62 * abs(dot(n, sonne)) + 0.7 * pow(max(0.0, dot(-zurKam, sonne)), 5.0);
    gl_Position = projectionMatrix * viewMatrix * vec4(aOrt + P, 1.0); return;
  }
  if (t == 0) { float c = cos(aArt.w * 6.283 + aDreh.x * 0.2), s = sin(aArt.w * 6.283 + aDreh.x * 0.2); gr *= 0.3 + 1.7 * sqrt(1.0 - aArt.z); q = mat2(c, s, -s, c) * q; }
  else if (t == 7) { vec3 v = (viewMatrix * vec4(aV, 0.0)).xyz; float l = length(v.xy); vec2 d = l > 0.01 ? v.xy / l : vec2(0.0, 1.0); q = d * q.y * (1.0 + min(14.0, l * 2.0)) + vec2(-d.y, d.x) * q.x; }
  else if (t == 9) { vec3 v = (viewMatrix * vec4(aV, 0.0)).xyz; float l = length(v.xy); vec2 d = l > 0.01 ? v.xy / l : vec2(0.0, 1.0); gr *= 0.55 + 1.15 * sqrt(1.0 - aArt.z); q = d * q.y * (1.3 + min(3.2, l * 0.2)) + vec2(-d.y, d.x) * q.x; }
  else if (t == 4) { vec3 v = (viewMatrix * vec4(aV, 0.0)).xyz; float l = length(v.xy); vec2 d = l > 0.01 ? v.xy / l : vec2(0.0, 1.0); q = d * q.y * (1.0 + min(2.5, l * 0.45)) + vec2(-d.y, d.x) * q.x; }
  else { float c = cos(aDreh.x), s = sin(aDreh.x); q = mat2(c, s, -s, c) * (q * FORM[t] * vec2(1.0, max(0.18, aDreh.y))); }
  // fern: nie kleiner als ~1,5 Bildpunkte, damit Stücke nicht flackern (dafür blasser, siehe vF.a)
  float px = gr * projectionMatrix[1][1] / max(0.1, -o.z) * 360.0; if (t != 0 && t != 9 && px < 1.5) { gr *= 1.5 / max(px, 0.01); vF.a *= max(0.15, px / 1.5); }
  o.xy += q * gr; gl_Position = projectionMatrix * o;
}`,
      fragmentShader: `uniform vec3 hell; uniform sampler2D bild; uniform float bildDa; varying vec3 vH; varying vec2 vP; varying vec4 vI; varying vec4 vF;
float h(vec2 p) { return fract(sin(dot(p, vec2(12.9898, 78.233))) * 43758.5453); }
float r(vec2 p) { vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f); return mix(mix(h(i), h(i + vec2(1.0, 0.0)), f.x), mix(h(i + vec2(0.0, 1.0)), h(i + 1.0), f.x), f.y); }
void main() {
  int t = int(vI.x + 0.5); float rest = vI.y, saat = vI.z, d = length(vP), a = 1.0; vec3 c = vF.rgb;
  if (t == 0) {   // Schleier: weiche, wolkige Fläche, wird mit dem Alter dünner
    float n = r(vP * 2.2 + saat * 41.0) * 0.55 + r(vP * 5.0 + saat * 77.0) * 0.3 + r(vP * 11.0 + saat * 13.0) * 0.15;
    a = smoothstep(1.0, 0.2, d) * smoothstep(0.25, 0.7, n) * smoothstep(0.0, 0.75, rest); c *= 0.8 + 0.4 * n;
  } else if (t == 1 || t == 6) {   // Klumpen/Stein: unregelmäßiger Umriss, oben links heller, Körnung
    float w = atan(vP.y, vP.x), fq = t == 6 ? 2.0 : 3.0, rr = (t == 6 ? 0.62 : 0.7) + 0.3 * r(vec2(w * fq + saat * 50.0, saat * 9.0)) - (t == 6 ? 0.12 * step(0.5, r(vec2(floor(w * 1.6 + saat * 7.0), 3.0))) : 0.0);
    a = smoothstep(rr, rr - 0.12, d); float licht = clamp(0.9 + 0.5 * dot(vP, vec2(-0.45, 0.8)), 0.45, 1.4);
    c *= licht * (0.8 + 0.4 * r(vP * 7.0 + saat * 23.0));
  } else if (t == 2 || t == 8) {   // Gras: Foto (Farbe geteilt durch Mittel, tools/halme_bauen.mjs MITTE 0.3) × Wiesenfarbe; Erdballen des Büschels braun
    vec4 b = texture2D(bild, vH.xy); float erde = t == 8 ? smoothstep(0.125, 0.105, vH.y) : 0.0;
    if (bildDa > 0.5) { a = smoothstep(0.2, 0.6, b.a); c = mix(c, vec3(0.12, 0.09, 0.062), erde) * b.rgb * 3.333; }
    else { float u = vP.y * 0.5 + 0.5; a = t == 8 ? 0.0 : smoothstep(1.0, 0.6, abs(vP.x) / max(0.05, 1.0 - u * 0.85)); }
    c *= vH.z;
  } else if (t == 3) {   // Span: Streifen mit ausgefransten Enden, Faser längs
    float e = 0.92 - 0.35 * r(vec2(vP.x * 3.0 + saat * 30.0, sign(vP.y))); a = smoothstep(1.0, 0.8, abs(vP.x)) * smoothstep(e, e - 0.08, abs(vP.y));
    c *= 0.75 + 0.35 * r(vec2(vP.x * 9.0 + saat * 17.0, vP.y * 1.2)) - 0.25 * smoothstep(0.6, 1.0, abs(vP.x));
  } else if (t == 4) {   // Tropfen: rund, nass glänzend
    a = smoothstep(1.0, 0.7, d); c *= 0.85 + 0.9 * smoothstep(0.45, 0.0, length(vP - vec2(-0.3, 0.35)));
  } else if (t == 9) {   // Erdstrahl: dichte Krume, reißt mit dem Alter in Brocken und Krümel auf
    vec2 z = vP * vec2(1.0, 1.7) + saat * vec2(37.0, 61.0); float alt = 1.0 - rest, kern = smoothstep(1.0, 0.1, length(vec2(vP.x, vP.y > 0.0 ? vP.y : vP.y * 0.85)));
    float grob = r(z * 2.3) * 0.6 + r(z * 5.7) * 0.4, fein = r(z * 13.0) * 0.55 + r(z * 27.0) * 0.45, n = mix(grob, fein, 0.3 + 0.6 * alt), s = mix(0.24, 0.62, sqrt(alt));   // jung dicht, alt nur noch Krümel
    a = smoothstep(s, s + 0.16, n * (0.35 + 0.8 * kern)) * smoothstep(1.0, 0.7, d) * mix(1.0, 0.75, alt); c *= 0.55 + 0.8 * r(z * 9.0 + 5.0) + 0.15 * vP.y;
  } else if (t == 7) {   // Funke: heller Kern, leuchtet selbst
    a = smoothstep(1.0, 0.2, abs(vP.x)) * smoothstep(1.0, 0.5, abs(vP.y)); c *= 0.4 + 0.6 * rest;
  } else {   // Blatt: Ellipse mit Mittelrippe, Rand gezackt
    float rr = 0.88 + 0.12 * r(vec2(atan(vP.y, vP.x) * 4.0 + saat * 40.0, 1.0)); a = smoothstep(rr, rr - 0.1, d); c *= (0.8 + 0.3 * r(vP * 5.0 + saat * 9.0)) * (1.0 - 0.3 * smoothstep(0.08, 0.0, abs(vP.x)));
  }
  if (t != 0) a *= smoothstep(0.0, 0.25, rest);
  a *= vF.a; if (a < 0.02) discard; gl_FragColor = vec4(t == 7 ? c : c * hell, a);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
}`,
    });
    this.netz = new THREE.Mesh(g, mat); this.netz.frustumCulled = false; this.netz.visible = false; this.netz.renderOrder = 2; scene.add(this.netz);
  }
  // 22.12. Gregor: „die Farbe passt nicht“ – die Farben sind jetzt echte Rückstrahlwerte (wie die Bodentexturen), das Licht kommt von Sonne und Himmel der Szene wie bei
  // three.js-Lambert auf ebenem Boden; h (Tag-Nacht-Wert) nur, solange keine Lichter da sind
  helligkeit(h) {
    const U = this.netz.material.uniforms, v = U.hell.value; let st = 0; const jetzt = Date.now();
    if (!this.lampen || jetzt - this.lampenT > 5000) { this.lampenT = jetzt; this.lampen = (this.scene?.children ?? []).filter(l => l.isDirectionalLight || l.isHemisphereLight || l.isAmbientLight); }
    if (!this.lampen.length) return void v.setScalar(h); v.setScalar(0);
    for (const l of this.lampen) { if (!l.visible) continue; let k = l.intensity / Math.PI; if (l.isDirectionalLight) { const p = l.position, q = l.target?.position, dx = p.x - (q?.x ?? 0), dy = p.y - (q?.y ?? 0), dz = p.z - (q?.z ?? 0); k *= Math.max(0, dy / (Math.hypot(dx, dy, dz) || 1)) * 0.6 + (dy > 0 ? 0.25 : 0); if (dy > 0 && k > st) { st = k; U.sonne.value.set(dx, dy, dz).normalize(); } } v.x += l.color.r * k; v.y += l.color.g * k; v.z += l.color.b * k; }
  }
  // Ein Stück: Ort, Geschwindigkeit, Typ (STUECK-Name), Größe m, Farbe (THREE.Color, linear), Lebensdauer s, Bodenhöhe, Deckkraft
  neu(x, y, z, vx, vy, vz, typ, gr, farbe, leben, boden, deck = 1) {
    const T = STUECK[typ], k = this.k++ % this.n, gras = T.gras;
    this.ort.set([x, y, z], k * 3); this.v.set([vx, vy, vz], k * 3); this.art.set([gr, T.nr, 1, Math.random()], k * 4); this.farbe.set([farbe.r, farbe.g, farbe.b, deck], k * 4);
    this.dreh.set([Math.random() * 6.283, gras ? 0 : 0.4 + Math.random() * 0.6], k * 2); this.drehV.set([(Math.random() - 0.5) * (typ === 'schleier' ? 2 : 22), (Math.random() - 0.5) * (typ === 'halm' || typ === 'blatt' || typ === 'span' ? 16 : 6)], k * 2);
    this.leben[k] = this.dauer[k] = leben; this.boden[k] = boden; this.lag[k] = 0; this.ziel[k] = this.hoehe ? 0 : 1; this.an = Math.max(this.an, leben + (gras ? LIEGEN_GRAS : LIEGEN));
  }
  // m Stücke ab p: Richtung um (dx, dy, dz) mit Streuung streu (0..1, Anteil quer), Tempo v0 ± 50 %; o: Größe gr ± 40 %, Farben (Liste), Leben, Boden, Deckkraft
  wurf(p, m, typ, { dir = [0, 1, 0], streu = 0.5, v0 = 3, gr = 0.05, farben, leben = 1, boden = -1e9, deck = 1, um = 0 }) {   // um: Startorte im Umkreis von so vielen m
    m = Math.round(m * this.menge); if (m <= 0) return;
    const [dx, dy, dz] = dir;
    for (let i = 0; i < m; i++) {
      const v = v0 * (0.5 + Math.random()), qx = (Math.random() - 0.5) * 2 * streu, qy = (Math.random() - 0.5) * 2 * streu, qz = (Math.random() - 0.5) * 2 * streu;
      let ex = dx + qx, ey = dy + qy, ez = dz + qz; const l = Math.hypot(ex, ey, ez) || 1; ex /= l; ey /= l; ez /= l;
      const w = um ? Math.random() * 6.283 : 0, ab = um ? Math.sqrt(Math.random()) * um : 0;
      this.neu(p[0] + Math.cos(w) * ab, p[1], p[2] + Math.sin(w) * ab, ex * v, ey * v, ez * v, typ, gr * (0.6 + Math.random() * 0.8), farben[(Math.random() * farben.length) | 0], leben * (0.7 + Math.random() * 0.6), boden, deck);
    }
  }
  aktualisieren(dt) {
    if (this.an <= 0) { if (this.netz.visible) this.netz.visible = false; return; }
    this.an -= dt; this.netz.visible = true;
    for (let k = 0; k < this.n; k++) {
      if (this.leben[k] <= 0) continue;
      const i = k * 3, T = TYPEN[this.art[k * 4 + 1] | 0]; this.leben[k] -= dt;
      if (this.lag[k]) { if (T.gras) this.dreh[k * 2 + 1] = Math.min(1, this.dreh[k * 2 + 1] + dt * 7); this.art[k * 4 + 2] = Math.max(0, Math.min(1, this.leben[k] / 0.25)); continue; }   // liegt: nur ausblenden
      const br = Math.exp(-T.bremse * dt), wx = T.nr === 2 || T.nr === 5 ? wind.x : 0, wz = wx ? wind.z : 0;   // Leichtes treibt mit dem Wind
      this.v[i] = wx + (this.v[i] - wx) * br; this.v[i + 2] = wz + (this.v[i + 2] - wz) * br; this.v[i + 1] = this.v[i + 1] * br - T.schwere * (1 - br) / T.bremse;
      if (T.nr === 2 || T.nr === 5) { const s = Math.sin(this.leben[k] * 9 + k) * (T.nr === 2 ? 5 : 1.6) * dt; this.v[i] += s; this.v[i + 2] -= s; }   // Halme und Laub flattern
      for (let j = 0; j < 3; j++) this.ort[i + j] += this.v[i + j] * dt;
      this.dreh[k * 2] += this.drehV[k * 2] * dt; if (!T.gras) this.dreh[k * 2 + 1] = 0.6 + 0.4 * Math.cos(this.drehV[k * 2 + 1] * (this.dauer[k] - this.leben[k]) + k);
      if (!this.ziel[k] && this.v[i + 1] < 0) {   // Scheitel überschritten: Höhe am voraussichtlichen Landeort
        const t = Math.sqrt(2 * Math.max(0, this.ort[i + 1] - this.boden[k]) / 9.8), h = this.hoehe(this.ort[i] + this.v[i] * t, this.ort[i + 2] + this.v[i + 2] * t);
        if (h === null) { this.ziel[k] = 2; this.boden[k] += 6; } else { this.ziel[k] = 1; this.boden[k] = h; }
      }
      if (this.ort[i + 1] <= this.boden[k] && this.v[i + 1] < 0) {
        const h = this.hoehe && this.ziel[k] === 1 && T.liegt ? this.hoehe(this.ort[i], this.ort[i + 2]) : undefined;   // beim Aufsetzen genau nachsehen
        if (h === null) this.leben[k] = 0;
        else if (h !== undefined && h < this.ort[i + 1] - 0.05) this.boden[k] = h;   // Boden liegt hier tiefer (Trichter): weiterfallen
        else if (T.liegt && this.ziel[k] === 1) { if (h !== undefined) this.boden[k] = h; this.ort[i + 1] = this.boden[k] + 0.01; this.v.fill(0, i, i + 3); this.lag[k] = 1; this.leben[k] = Math.max(this.leben[k], T.gras ? LIEGEN_GRAS * (0.7 + Math.random() * 0.3) : LIEGEN); if (!T.gras) this.dreh[k * 2 + 1] = 1; }
        else this.leben[k] = 0;
      }
      this.art[k * 4 + 2] = Math.max(0, this.leben[k] / this.dauer[k]);
    }
    for (const a of this.at) a.needsUpdate = true;
  }
}

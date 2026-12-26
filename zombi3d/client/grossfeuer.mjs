// 0.85.0 Großfeuer: Explosionen, brennende Panzerwracks mit Rauchsäule und ferne Rauchsäulen am Himmel (Gefecht) aus Flipbook-Bildfolgen
// (Unity Labs „Free VFX image sequences & flipbooks“, CC0, client/grafik/flipbook/, CREDITS.md). Grundlage: zombi3d-quellen/effekte/flipbook.mjs.
// Jede Schicht ist ein Zeichenaufruf (instanzierte Vierecke, zur Kamera gedreht, Bild für Bild überblendet); alle Schichten teilen ein Shaderprogramm
// und stehen von Anfang an in der Szene. Die Bilder werden erst nach dem Start geladen; bis dahin zeichnet client/rauch.mjs wie bisher (bereit()).
import * as THREE from 'three';
import { SPAREN } from './sparen.mjs';
import { wind, windDuenn } from './wind.mjs';
import { PANZER_FEUER, PANZER_RAUCH } from '../gemeinsam/fahrzeuge.mjs';
import { TEIL } from './ultra.mjs';
import { flipbookVS, flipbookFS, GefechtsZusatz, rauchLicht, lichtRechnen, BANK } from './gefechtsbild.mjs';

const ORDNER = 'grafik/flipbook/', LADEN_NACH = 9000;   // ms nach dem Start
const BILDER = { expl: 'Explosion02_5x5', explRauch: 'Explosion01-nofire_5x5', ball: 'FireBall01_8x8', flamme: 'Flame03_16x4', schwaden: 'WispySmoke01_8x8', wolke: 'Cloud01_8x8' };
const MAXL = 4, WIND = wind.feuer;   // 11.12. client/wind.mjs (vorher fest 1,1 / 0,35)
export const WRACK_NAH = SPAREN ? 1 : 2, SAEULE_WEIT = 900;   // so viele Wracks brennen mit vollem Feuer; m: so weit steigt die Säule auf
export const HAUS = { nah: SPAREN ? 3 : 6, saeulen: SPAREN ? 5 : 10, feuer: 420, nach: 600, fenster: SPAREN ? 4 : 7 };   // 0.87.0 brennende Häuser: so viele mit vollem Feuer, so viele weitere nur mit Säule; s Feuer, s Rauch danach
export const HIMMEL = { saeulen: SPAREN ? 2 : 3, teile: SPAREN ? 20 : 40, weite: 0.88 };   // ferne Säulen (Gefecht): Anzahl, Ballen je Säule, Abstand × Nebelgrenze

export const SAEULE_DICHTE = SPAREN ? 1.6 : 2.2;   // 0.98.1 mehr, dafür durchsichtigere Ballen je Säule: sie verschmelzen zu einer Fahne statt einer Perlenkette
const rnd = (a, b) => a + Math.random() * (b - a);
const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z);

const VS = `
attribute vec3 aPos; attribute vec2 aSize; attribute vec4 aA; attribute vec3 aTint;
uniform float uCyl; uniform vec3 uAmb; uniform vec4 uLP[${MAXL}]; uniform vec3 uLC[${MAXL}]; uniform float uLit;
varying vec2 vUv; varying vec3 vTint; varying vec2 vFA; varying float vUeber; varying float vSz; varying float vTiefe;
void main(){
  vec3 right = vec3(viewMatrix[0][0], viewMatrix[1][0], viewMatrix[2][0]);
  vec3 up = vec3(viewMatrix[0][1], viewMatrix[1][1], viewMatrix[2][1]);
  vec2 p;
  if (uCyl > 0.5) { right = normalize(vec3(right.x, 0.0, right.z)); up = vec3(0.0, 1.0, 0.0); p = position.xy * aSize; p.y += aSize.y * 0.5; }
  else { float c = cos(aA.x), s = sin(aA.x); p = vec2(c * position.x - s * position.y, s * position.x + c * position.y) * aSize; }
  vec3 w = aPos + right * p.x + up * p.y;
  vec3 lit = vec3(1.0);
  if (uLit > 0.5) {
    lit = uAmb;
    for (int i = 0; i < ${MAXL}; i++) { float d = distance(aPos, uLP[i].xyz); float k = clamp(1.0 - d / uLP[i].w, 0.0, 1.0); lit += uLC[i] * k * k; }
  }
  vUv = position.xy + 0.5; vTint = aTint * lit; vFA = aA.yz; vUeber = w.y - aA.w; vSz = max(aSize.x, aSize.y);
  vec4 mv = viewMatrix * vec4(w, 1.0); vTiefe = -mv.z;
  gl_Position = projectionMatrix * mv;
}`;
const FS = `
uniform sampler2D uMap; uniform vec3 uGrid; uniform float uLum; uniform float uGF; uniform float uAdd; uniform float uWeich; uniform float uRund;
uniform vec3 uNebelFarbe; uniform vec2 uNebel; uniform float uNebelFest;
varying vec2 vUv; varying vec3 vTint; varying vec2 vFA; varying float vUeber; varying float vSz; varying float vTiefe;
vec4 bild(float f, vec2 uv){
  float sp = mod(f, uGrid.x), ze = floor(f / uGrid.x);
  return texture2D(uMap, (vec2(sp, uGrid.y - 1.0 - ze) + clamp(uv, 0.002, 0.998)) / uGrid.xy);
}
void main(){
  float f0 = floor(vFA.x), f1 = min(f0 + 1.0, uGrid.z - 1.0);
  vec4 t = mix(bild(f0, vUv), bild(f1, vUv), fract(vFA.x));
  float al = uLum > 0.5 ? clamp(max(t.r, max(t.g, t.b)) * 1.15, 0.0, 1.0) : t.a;
  vec2 e = min(vUv, 1.0 - vUv);
  al *= vFA.y * smoothstep(0.0, 0.07, e.x) * smoothstep(0.0, 0.07, e.y) * (uGF > 0.0 ? smoothstep(0.0, uGF * vSz, vUeber) : 1.0);
  al *= smoothstep(1.0, 4.0, vTiefe);   // dicht vor der Kamera ausblenden
  al *= smoothstep(0.2 * vSz, 0.65 * vSz, vTiefe);   // 0.98.1 Gregor „weiß flackert eine Bildschirmseite“: ein großes Teilchen (Explosions-/Staubwolke 8–40 m) nah an der Kamera füllte den Schirm als hellgraues Viereck mit gerader Kante – nun blendet es nach seiner Größe aus (nicht erst unter 4 m)
  al *= 1.0 - uRund * smoothstep(0.3, 0.5, length(vUv - 0.5));   // Explosionsbilder: nie ein eckiger Rand
  float rr = length(vUv - 0.5) * 2.0, maske = 1.0 - smoothstep(0.1, 1.0, rr);   // 0.98.1 Gregor „Rauchwolken schöner“: kein runder Rand mehr, die Dichte läuft vom Kern her weich aus; Bild-Alpha wird zusätzlich ausgedünnt (kein Rand aus dem Flipbook)
  al *= mix(1.0, maske * maske * (0.55 + 0.45 * al), uWeich);
  if (al < 0.004) discard;
  float n = uNebelFest >= 0.0 ? uNebelFest : smoothstep(uNebel.x, uNebel.y, vTiefe);
  n *= 1.0 - 0.6 * uWeich;   // 0.96.0 dunkler Brandrauch bleibt auch im Nebel dunkel (nur ein Teil geht in die Nebelfarbe über)
  vec3 col = mix(t.rgb, vec3(0.55), uWeich * 0.6) * vTint;   // 0.96.0 Rauch: weniger Helligkeitsstruktur im Ballen – helle Ballen scheinen nicht durch dunkle
  col = uAdd > 0.5 ? col * (1.0 - n) : mix(col, uNebelFarbe, n);
  gl_FragColor = vec4(col, al);
  #include <colorspace_fragment>
}`;

// gemeinsame Werte aller Schichten (ein Objekt je Uniform: ändert man es, gilt es überall)
function gemeinsam() {
  return {
    uAmb: { value: new THREE.Color(1, 1, 1) }, uNebelFarbe: { value: new THREE.Color(0.7, 0.75, 0.8) }, uNebel: { value: new THREE.Vector2(200, 600) },
    uLP: { value: Array.from({ length: MAXL }, () => new THREE.Vector4(0, -999, 0, 1)) }, uLC: { value: Array.from({ length: MAXL }, () => new THREE.Vector3()) },
  };
}

export class FlipbookSchicht {
  constructor({ textur, sp, ze, bilder, seite = 1, additiv = false, lumAlpha = false, max = 200, licht = true, zylinder = false, bodenAus = 0.35, folge = 0, nebelFest = -1, weich = 0, rund = 0, g, gefecht = null, streck = false, nah = null }) {   // gefecht (26.12.): { licht, tiefe } gemeinsame Uniforms, client/gefechtsbild.mjs
    this.streck = streck; this.nah = nah; this.zahl = 0; this.max = max; this.p = []; this.seite = seite; this.bilder = bilder;
    const geo = new THREE.InstancedBufferGeometry(), q = new THREE.PlaneGeometry(1, 1);
    geo.index = q.index; geo.setAttribute('position', q.getAttribute('position'));
    const attr = n => new THREE.InstancedBufferAttribute(new Float32Array(max * n), n).setUsage(THREE.DynamicDrawUsage);
    this.aPos = attr(3); this.aSize = attr(2); this.aA = attr(4); this.aTint = attr(3);
    geo.setAttribute('aPos', this.aPos); geo.setAttribute('aSize', this.aSize); geo.setAttribute('aA', this.aA); geo.setAttribute('aTint', this.aTint);
    geo.instanceCount = 0;
    const mat = new THREE.ShaderMaterial({
      vertexShader: gefecht ? flipbookVS(VS) : VS, fragmentShader: gefecht ? flipbookFS(FS) : FS, transparent: true, depthWrite: false, depthTest: true, blending: additiv ? THREE.AdditiveBlending : THREE.NormalBlending,
      uniforms: { uMap: { value: textur }, uGrid: { value: new THREE.Vector3(sp, ze, bilder) }, uCyl: { value: zylinder ? 1 : 0 }, uLum: { value: lumAlpha ? 1 : 0 },
        uGF: { value: bodenAus }, uAdd: { value: additiv ? 1 : 0 }, uLit: { value: licht ? 1 : 0 }, uNebelFest: { value: nebelFest }, uWeich: { value: weich }, uRund: { value: rund }, ...g, ...(gefecht ? { ...gefecht, uStreck: { value: streck ? 1 : 0 }, uBall: { value: zylinder ? 0.7 : 0.18 } } : null) },
    });
    this.mesh = new THREE.Mesh(geo, mat); this.mesh.frustumCulled = false; this.mesh.renderOrder = (gefecht ? -20 : 10) + folge; this.mesh.name = 'grossfeuer';   // gefecht: im Teilchen-Durchgang vor dem kleinen Rauch (client/rauch.mjs), wie bisher Wolke vor Rauch davor
    if (gefecht && !additiv) this.mesh.userData.deckt = this;   // Eckenschatten dahinter ausblenden (client/szene.mjs rauchVorSchatten)
  }
  get anzahl() { return this.p.length; }
  // o: pos, vel, acc (nach oben), drag, size, sizeEnd, rot, spin, life, tint, alpha, fadeIn, fadeOut, frame0, span, wind, grow, boden (m, Höhe des Bodens)
  emit(o) {
    if (this.p.length >= this.max) return null;
    const p = { x: o.pos.x, y: o.pos.y, z: o.pos.z, vx: o.vel?.x ?? 0, vy: o.vel?.y ?? 0, vz: o.vel?.z ?? 0, ay: o.acc ?? 0, drag: o.drag ?? 0, s0: o.size, s1: o.sizeEnd ?? o.size,
      rot: o.rot ?? rnd(0, 6.28), spin: o.spin ?? 0, life: o.life, t: 0, tint: o.tint ?? [1, 1, 1], alpha: o.alpha ?? 1, fin: o.fadeIn ?? 0.08, fout: o.fadeOut ?? 0.6,
      hell: o.hell ?? 0, wirr: o.wirr ?? 0, huepf: !!o.huepf, f0: o.frame0 ?? 0, span: o.span ?? (this.bilder - 1), wind: o.wind ?? 0, grow: o.grow ?? 0.6, boden: o.boden ?? -1e4, d: 0, wv: 0, drift: 0 };   // wv, drift: Windanteil der Geschwindigkeit, Windweg (m)
    this.p.push(p); return p;
  }
  aktualisieren(dt, cam, kamera = null) {
    const P = this.p, M = this.streck && kamera ? kamera.matrixWorldInverse.elements : null;
    for (let i = P.length - 1; i >= 0; i--) {
      const p = P[i]; p.t += dt;
      if (p.t >= p.life) { P[i] = P[P.length - 1]; P.pop(); continue; }
      const k = Math.exp(-p.drag * dt);
      if (p.wind) { p.wv = (p.wv + p.wind * Math.hypot(WIND.x, WIND.z) * dt) * k; p.drift += p.wv * dt; }
      p.vx = (p.vx + p.wind * WIND.x * dt) * k; p.vz = (p.vz + p.wind * WIND.z * dt) * k; p.vy = (p.vy + p.ay * dt) * k;
      p.x += p.vx * dt; p.y += p.vy * dt; p.z += p.vz * dt; p.rot += p.spin * dt;
      if (p.wirr) { p.vx += Math.sin(p.f0 + p.t * 5.3 + p.s0 * 900) * p.wirr * dt; p.vz += Math.cos(p.t * 4.1 + p.s0 * 1300) * p.wirr * dt; }   // 26.12. Glut tanzt
      if (p.huepf && p.y < p.boden + 0.25 && p.vy < 0) { p.y = p.boden + 0.25; p.vy *= -0.35; p.vx *= 0.6; p.vz *= 0.6; }   // 11.12. alle Ballen drehen gleichsinnig und langsam (gegenläufig sah aus, als liefen die Wolken gegeneinander)
    }
    for (const p of P) p.d = (p.x - cam.x) ** 2 + (p.y - cam.y) ** 2 + (p.z - cam.z) ** 2;
    P.sort((a, b) => b.d - a.d);   // hinten zuerst
    const A = this.aPos.array, S = this.aSize.array, Q = this.aA.array, T = this.aTint.array;
    for (let i = 0; i < P.length; i++) {
      const p = P[i], u = p.t / p.life, e = 1 - Math.pow(1 - u, 1 + p.grow * 2), s = p.s0 + (p.s1 - p.s0) * e;
      let al = p.alpha; if (u < p.fin) al *= u / p.fin; if (u > p.fout) al *= 1 - (u - p.fout) / (1 - p.fout);
      al *= windDuenn(p.drift); if (this.nah) al *= Math.max(0, Math.min(1, (Math.sqrt(p.d) - this.nah[0]) / (this.nah[1] - this.nah[0])));
      A[i * 3] = p.x; A[i * 3 + 1] = p.y; A[i * 3 + 2] = p.z; S[i * 2] = s * this.seite; S[i * 2 + 1] = s;
      Q[i * 4] = p.rot; Q[i * 4 + 1] = p.f0 + u * p.span; Q[i * 4 + 2] = al; Q[i * 4 + 3] = p.boden;
      const hh = 1 + p.hell * u; T[i * 3] = p.tint[0] * hh; T[i * 3 + 1] = p.tint[1] * hh; T[i * 3 + 2] = p.tint[2] * hh;
      if (M) { const a = M[0] * p.vx + M[4] * p.vy + M[8] * p.vz, b = M[1] * p.vx + M[5] * p.vy + M[9] * p.vz; Q[i * 4] = Math.atan2(b, a); S[i * 2] = s + Math.hypot(a, b) * 0.04; S[i * 2 + 1] = s * 0.55; }   // 26.12. Funken als Striche in Flugrichtung
        // 0.98.1 Rauch wird nach oben heller
    }
    this.mesh.geometry.instanceCount = this.zahl = P.length;
    this.aPos.needsUpdate = this.aSize.needsUpdate = this.aA.needsUpdate = this.aTint.needsUpdate = true;
  }
}

function punktTextur() {
  if (typeof document === 'undefined') return new THREE.Texture();
  const c = document.createElement('canvas'); c.width = c.height = 64; const g = c.getContext('2d'), gr = g.createRadialGradient(32, 32, 0, 32, 32, 32);
  gr.addColorStop(0, 'rgba(255,255,255,1)'); gr.addColorStop(0.25, 'rgba(255,200,120,0.8)'); gr.addColorStop(1, 'rgba(255,120,30,0)');
  g.fillStyle = gr; g.fillRect(0, 0, 64, 64);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return t;
}

// Stärke des Feuers und des Rauchs eines Panzerwracks nach alter s
export const panzerFeuer = alter => Math.max(0, Math.min(1, (PANZER_FEUER - alter) / 25));
export const hausFeuer = q => Math.max(0, Math.min(1, (q.dauer - q.alter) / 30));
export const panzerRauch = alter => Math.max(0, Math.min(1, (PANZER_RAUCH - alter) / 120));

export class Grossfeuer {
  // gelaende: terrainAn(x, z)
  constructor(scene, gelaende = null) {
    this.scene = scene; this.gelaende = gelaende; this.g = gemeinsam(); this.tex = {}; this.geladen = 0; this.laeuft = false;
    for (const k of Object.keys(BILDER)) { const t = this.tex[k] = new THREE.Texture(); t.colorSpace = THREE.SRGBColorSpace; t.generateMipmaps = false; t.minFilter = t.magFilter = THREE.LinearFilter; }
    // 26.12. Gefechtsbild (client/gefechtsbild.mjs): eigener Durchgang nach der Welt mit deren Tiefe, gemeinsames Licht mit dem kleinen Rauch
    const pz = TEIL.gefecht ? scene.userData?.partikel : null, wu = pz?.userData.weichU, gl = pz ? pz.userData.rauchLicht ??= rauchLicht() : null; if (gl) { this.g.uLP = gl.uLP; this.g.uLC = gl.uLC; }
    const gefecht = pz ? { gSonne: gl.gSonne, gHimmel: gl.gHimmel, gSonneV: gl.gSonneV, gTiefe: wu.uTiefe, gWeich: wu.uWeich, gWeiss: wu.uWeiss, gNF: wu.uNF, gBild: wu.uBild } : null; this.rauchL = gl;
    const S = (o, fak = 1) => { const l = new FlipbookSchicht({ ...o, max: Math.round(o.max * (SPAREN ? 0.5 : 1) * fak), g: this.g, gefecht }); (pz ?? scene).add(l.mesh); return l; };
    this.schwaden = S({ textur: this.tex.schwaden, sp: 8, ze: 8, bilder: 64, max: 640, folge: 1, weich: 1 });
    this.wolke = S({ textur: this.tex.wolke, sp: 8, ze: 8, bilder: 64, max: 120, folge: 0, bodenAus: 0.2, weich: 1 });
    this.saeule = S({ textur: this.tex.wolke, sp: 8, ze: 8, bilder: 64, max: 1100, folge: 0, bodenAus: 0.3, weich: 1 });
    this.himmel = S({ textur: this.tex.wolke, sp: 8, ze: 8, bilder: 64, max: 150, folge: -1, bodenAus: 0, licht: true, nebelFest: 0.5, weich: 1 });   // 0.98.0 licht: ferne Säulen werden mit der Szene dunkel (nachts waren sie hellgrau); Feuer färbt sie über uLP
    this.explRauch = S({ textur: this.tex.explRauch, sp: 5, ze: 5, bilder: 25, max: 12, folge: 2, rund: 1 });
    this.expl = S({ textur: this.tex.expl, sp: 5, ze: 5, bilder: 25, max: 24, folge: 3, licht: false, rund: 1 });
    this.ball = S({ textur: this.tex.ball, sp: 8, ze: 8, bilder: 64, max: 160, folge: 4, additiv: true, lumAlpha: true, licht: false });
    this.flamme = S({ textur: this.tex.flamme, sp: 16, ze: 4, bilder: 64, seite: 0.5, max: 400, folge: 4, additiv: true, zylinder: true, licht: false, bodenAus: 0 });
    const punkt = punktTextur(); this.funken = S({ textur: punkt, sp: 1, ze: 1, bilder: 1, max: pz ? 420 : 300, folge: 5, additiv: true, licht: false, bodenAus: 0, streck: !!pz });
    this.schichten = [this.schwaden, this.wolke, this.saeule, this.himmel, this.explRauch, this.expl, this.ball, this.flamme, this.funken];
    if (pz) {
      this.bank = S({ textur: this.tex.wolke, sp: 8, ze: 8, bilder: 64, max: BANK.max, folge: -1, bodenAus: 0.2, weich: 1, nah: BANK.nah }); this.spur = S({ textur: this.tex.schwaden, sp: 8, ze: 8, bilder: 64, max: 420, folge: 2, bodenAus: 0, weich: 1 });
      this.glut = S({ textur: punkt, sp: 1, ze: 1, bilder: 1, max: 260, folge: 5, additiv: true, licht: false, bodenAus: 0 }); this.schichten.push(this.bank, this.spur, this.glut); this.zusatz = new GefechtsZusatz(this);
    }
    this.menge = 1; this.knalle = []; this.wracks = new Map(); this.haeuser = new Map(); this.blitz = { t: 0, p: V() }; this.zeit = 0; this.himmelAn = null; this.tmp = V();
    if (typeof setTimeout === 'function' && typeof document !== 'undefined') setTimeout(() => this.laden(), LADEN_NACH);
  }
  // Bildfolgen holen (einmal); bereit(), sobald alle da sind
  laden() {
    if (this.laeuft) return; this.laeuft = true;
    const l = new THREE.ImageLoader();
    for (const [k, n] of Object.entries(BILDER)) l.load(ORDNER + n + '.webp', bild => { const t = this.tex[k]; t.image = bild; t.needsUpdate = true; this.geladen++; if (this.bereit()) this.himmelBauen(); }, undefined, () => {});
  }
  bereit() { return this.geladen === Object.keys(BILDER).length; }
  get anzahl() { return this.schichten.reduce((s, l) => s + l.anzahl, 0); }
  // 0.98.0 Brennt etwas im Bild? (Auslöser der Bloom-Nachbearbeitung, client/nachbild.mjs): Feuerball, Flammen, Funken oder Explosion im Sichtkegel und näher als weit m
  sichtbar(kamera, weit = 260) {
    const f = (this.sichtF ??= new THREE.Frustum()), m = (this.sichtM ??= new THREE.Matrix4()), p = (this.sichtP ??= new THREE.Vector3());
    let gerechnet = false; const w2 = weit * weit;
    for (const l of [this.flamme, this.ball, this.funken, this.expl]) {
      if (!l.p.length) continue;
      if (!gerechnet) { m.multiplyMatrices(kamera.projectionMatrix, kamera.matrixWorldInverse); f.setFromProjectionMatrix(m); gerechnet = true; }
      for (const q of l.p) { const dx = q.x - kamera.position.x, dz = q.z - kamera.position.z; if (dx * dx + dz * dz < w2 && f.containsPoint(p.set(q.x, q.y, q.z))) return true; }
    }
    return false;
  }
  brennt(q) { return q.dach === undefined ? panzerFeuer(q.alter) : hausFeuer(q); }
  einschlag(p, s, boden, haus) { if (this.zusatz && this.bereit()) this.zusatz.einschlag(p, s, boden, haus); }   // 26.12. Granateinschlag (client/truemmer.mjs): nur Licht, Staubfahnen und stehender Staub
  boden(x, z, y) { return this.gelaende?.terrainAn ? this.gelaende.terrainAn(x, z) : y; }

  // Explosion bei p ([x, y, z], y = Boden): Feuerball, Rauchpilz, Staubring, Funken; s = Größe (Panzer 1, Auto 0.7). false = noch nicht geladen
  explosion(p, s = 1, grund = null) {   // grund: Bodenhöhe, wenn der Feuerball in der Luft entsteht (sonst schnitt der weiche Bodenauslauf die Wolke unten waagerecht ab)
    if (!this.bereit()) { this.laden(); return false; }
    const [x, y0, z] = p, bo = grund ?? y0 - 0.2, sp = SPAREN ? 0.5 : 1, RAUCHTON = this.zusatz ? [0.56, 0.49, 0.42] : [0.28, 0.27, 0.26];
    this.blitz.t = 0.01; this.blitz.p.set(x, y0 + 3, z); this.knalle.push({ x, z, r: 9 * s, t: 0 }); if (this.knalle.length > 24) this.knalle.shift();
    this.expl.emit({ pos: V(x, y0 + 2.6 * s, z), size: 7 * s, sizeEnd: 11 * s, life: 2.1, vel: V(0, 1.1, 0), drag: 0.8, fadeIn: 0.02, fadeOut: 0.82, rot: rnd(-0.2, 0.2), boden: bo });
    this.expl.emit({ pos: V(x + rnd(-0.5, 0.5), y0 + 1.9 * s, z + rnd(-0.5, 0.5)), size: 5 * s, sizeEnd: 8.5 * s, life: 1.7, vel: V(0, 1.4, 0), drag: 0.9, fadeIn: 0.02, fadeOut: 0.8, alpha: 0.9, frame0: 2, span: 22, boden: bo });
    for (let i = 0; i < 5 * sp; i++) {
      const a = rnd(0, 6.28), r = rnd(1, 2.6) * s;
      this.expl.emit({ pos: V(x + Math.cos(a) * r, y0 + rnd(0.8, 2.6) * s, z + Math.sin(a) * r), size: rnd(2.5, 3.6) * s, sizeEnd: rnd(5, 7) * s, life: rnd(1, 1.5), vel: V(Math.cos(a) * 2, rnd(1, 3), Math.sin(a) * 2), drag: 1.1, fadeIn: 0.03, fadeOut: 0.7, alpha: 0.85, boden: bo });
    }
    this.ball.emit({ pos: V(x, y0 + 1.8 * s, z), size: 6 * s, sizeEnd: 9 * s, life: 0.55, fadeIn: 0.05, fadeOut: 0.3 });
    for (let i = 0; i < 4; i++) this.ball.emit({ pos: V(x + rnd(-1.4, 1.4) * s, y0 + rnd(1, 3) * s, z + rnd(-1.4, 1.4) * s), size: rnd(2.5, 4) * s, sizeEnd: rnd(4, 6) * s, life: rnd(0.5, 0.9), fadeIn: 0.05, fadeOut: 0.4, alpha: 0.7 });
    this.explRauch.emit({ pos: V(x, y0 + 3.4 * s, z), size: 8 * s, sizeEnd: 14 * s, life: 8, vel: V(0, 1.6, 0), drag: 0.4, wind: 0.25, fadeIn: 0.02, fadeOut: 0.55, tint: this.zusatz ? [0.5, 0.45, 0.4] : [0.3, 0.29, 0.28], alpha: 0.85, boden: bo });   // 0.98.9 Gregor „den weißen Rauch dunkler“ (vorher 0,55)
    for (let i = 0; i < 26 * sp; i++) {
      const a = rnd(0, 6.28), r = rnd(0.3, 2.4) * s;
      this.schwaden.emit({ pos: V(x + Math.cos(a) * r, y0 + rnd(1.5, 4) * s, z + Math.sin(a) * r), size: rnd(3, 5) * s, sizeEnd: rnd(8, 14) * s, life: rnd(6, 10),
        vel: V(Math.cos(a) * rnd(0.5, 2.5), rnd(2.2, 4.5), Math.sin(a) * rnd(0.5, 2.5)), drag: 0.55, acc: 0.25, wind: 0.5, spin: rnd(0.2, 0.5) * 0.15, fadeIn: 0.06, fadeOut: 0.45,
        tint: (h => RAUCHTON.map(v => v * h))(this.zusatz ? rnd(0.45, 1.25) : rnd(0.8, 1.2)), alpha: rnd(0.55, 0.85), span: 40, boden: bo });
    }
    for (let i = 0; i < 14 * sp; i++) {   // Staubring am Boden (die Druckwelle)
      const a = (i / (14 * sp)) * 6.28 + rnd(-0.2, 0.2), v = rnd(5, 9) * s;
      this.wolke.emit({ pos: V(x, y0 + 0.6, z), size: rnd(2.4, 3.6) * s, sizeEnd: rnd(6, 9) * s, life: rnd(2.4, 3.6), vel: V(Math.cos(a) * v, rnd(0.2, 1), Math.sin(a) * v),
        drag: 2.1, acc: 0.1, wind: 0.3, fadeIn: 0.05, fadeOut: 0.3, tint: [0.42, 0.36, 0.28], alpha: 0.6, span: 30, boden: bo });
    }
    for (let i = 0; i < 70 * sp; i++) {
      const a = rnd(0, 6.28), e = rnd(0.2, 1.4), v = rnd(6, 20) * s;
      this.funken.emit({ pos: V(x, y0 + 1.2, z), vel: V(Math.cos(a) * Math.cos(e) * v, Math.sin(e) * v + 4, Math.sin(a) * Math.cos(e) * v), acc: -14, drag: 0.5,
        size: rnd(0.14, 0.32) * s * (this.zusatz ? 0.45 : 1), sizeEnd: 0.05, life: rnd(0.6, 1.6) * (this.zusatz ? 1.4 : 1), fadeIn: 0.01, fadeOut: 0.5, tint: this.zusatz ? [6, 2.6 + rnd(-0.6, 1.2), 0.7] : [1, 0.75 + rnd(0, 0.25), 0.4], rot: 0, huepf: !!this.zusatz, boden: this.zusatz ? bo : undefined });
    }
    this.zusatz?.explosion(x, y0, z, s, bo);
    return true;
  }
  // Rauchfahne eines fliegenden Teils (Turm) bei (x, y, z); feuer: mit Flammen
  fahne(x, y, z, feuer = true, hell = false) {   // hell: grauweiße Spur einer Rakete (0.88.0)
    if (!this.bereit()) return false;
    this.schwaden.emit({ pos: V(x, y, z), size: hell ? 1.6 : 1.2, sizeEnd: hell ? 7 : 4.5, life: hell ? rnd(5, 8) : rnd(2.5, 4), vel: V(0, hell ? 0.2 : 0.8, 0), drag: 0.6, acc: 0.2, wind: 0.5, fadeIn: 0.05, fadeOut: 0.4, tint: hell ? [0.45, 0.44, 0.43] : [0.16, 0.15, 0.14], alpha: hell ? 0.6 : 0.75, span: 40 });
    if (hell) return true;
    if (feuer && Math.random() < 0.5) this.ball.emit({ pos: V(x, y, z), size: rnd(1, 1.8), sizeEnd: 0.5, life: 0.4, fadeIn: 0.05, fadeOut: 0.3, alpha: 0.8 });
  }
  // 20.12. Gregor (Video T-80): Stichflamme aus dem Turmring, die den Turm hochträgt – Flammen und Feuerbälle entlang der Strecke Wanne → Turm, außen dunkler Rauch; k = Stärke 0…1
  stichflamme(x0, y0, z0, x1, y1, z1, k = 1) {
    if (!this.bereit()) return;
    const n = 5, L = Math.min(1, 9 / Math.max(0.1, y1 - y0));   // nur die unteren ~9 m: die Lohe steht auf der Wanne, der Turm fliegt darüber hinaus
    for (let i = 0; i < n; i++) {
      const f = (i + Math.random()) / n * L, x = x0 + (x1 - x0) * f, y = y0 + (y1 - y0) * f, z = z0 + (z1 - z0) * f, s = (2.2 + 2.4 * (1 - f / L)) * (0.45 + 0.55 * k);
      this.ball.emit({ pos: V(x + rnd(-0.4, 0.4), y, z + rnd(-0.4, 0.4)), size: s, sizeEnd: s * 1.7, life: rnd(0.35, 0.6), vel: V(rnd(-1.2, 1.2), 5 * k, rnd(-1.2, 1.2)), fadeIn: 0.03, fadeOut: 0.45, alpha: 0.55 });
      if (Math.random() < 0.6) this.expl.emit({ pos: V(x + rnd(-0.5, 0.5), y, z + rnd(-0.5, 0.5)), size: s * 0.9, sizeEnd: s * 1.8, life: rnd(0.6, 1.0), vel: V(rnd(-1, 1), 4 * k, rnd(-1, 1)), drag: 0.9, fadeIn: 0.02, fadeOut: 0.7, alpha: 0.9 });
      if (Math.random() < 0.35) this.schwaden.emit({ pos: V(x + rnd(-0.6, 0.6), y, z + rnd(-0.6, 0.6)), size: s * 1.2, sizeEnd: s * 4, life: rnd(3, 5), vel: V(rnd(-0.6, 0.6), rnd(1, 2.5), rnd(-0.6, 0.6)), drag: 0.6, acc: 0.2, wind: 0.5,
        fadeIn: 0.05, fadeOut: 0.45, tint: [0.14, 0.13, 0.12], alpha: 0.8, span: 40 });
    }
  }
  // Staubwolke, wo etwas Schweres aufschlägt
  aufschlag(x, y, z, s = 1) {
    if (!this.bereit()) return;
    for (let i = 0; i < 8; i++) { const a = i * 0.785 + rnd(-0.3, 0.3), v = rnd(2, 4) * s; this.wolke.emit({ pos: V(x, y + 0.4, z), size: 1.6 * s, sizeEnd: rnd(4, 6) * s, life: rnd(1.8, 2.8), vel: V(Math.cos(a) * v, rnd(0.3, 1), Math.sin(a) * v), drag: 2, wind: 0.3, fadeIn: 0.05, fadeOut: 0.3, tint: [0.38, 0.33, 0.27], alpha: 0.65, span: 30, boden: y - 0.3 }); }
  }

  // brennendes Panzerwrack k: Mitte (x, z) am Boden y, Richtung w, Länge l, Breite b, alter s (später Beigetretene)
  wrack(k, x, y, z, w, l, b, alter = 0) { if (alter < PANZER_RAUCH) this.wracks.set(k, { k, x, y, z, w, l, b, alter, fa: 0, ra: 0, sa: 0, d: 0 }); }
  stopp(k) { this.wracks.delete(k); }
  // alle Brände für den Feuerschein (client/feuerschein.mjs)
  scheine(aus) {
    for (const q of this.wracks.values()) { const s = panzerFeuer(q.alter); if (s > 0) aus.push({ x: q.x, y: q.y + 2.5, z: q.z, s: 0.85 * s, r: 15 }); }
    for (const q of this.haeuser.values()) { const s = hausFeuer(q); if (s > 0) aus.push({ x: q.x, y: q.y0 + 3.5, z: q.z, s, r: 24 }); }
  }
  // nächstes brennendes Wrack oder Haus (Flackerlicht, client/fahrklient.mjs) oder null
  licht(hx, hz, weit = 60) {
    let best = null, bd = weit;
    for (const q of this.wracks.values()) { const s = panzerFeuer(q.alter), d = Math.hypot(q.x - hx, q.z - hz); if (s > 0 && d < bd) { bd = d; best = { x: q.x, y: q.y, z: q.z, s: s * 1.3 }; } }
    for (const q of this.haeuser.values()) { const s = hausFeuer(q), d = Math.hypot(q.x - hx, q.z - hz); if (s > 0 && d < bd) { bd = d; best = { x: q.x, y: q.y0 + 2, z: q.z, s: s * 1.6 }; } }
    return best;
  }
  // 0.87.0 brennendes Haus k: Mitte (x, z), y0 Boden, dach (y der Dachkante), fenster [{ x, y, z, nx, nz, sx, sy }] (Flammen schlagen heraus);
  // dauer: s Feuer (Infinity: Kriegsgebiet, brennt so lange es gezeigt wird), danach raucht es HAUS.nach s
  haus(k, x, y0, z, dach, fenster, dauer = HAUS.feuer) {
    if (!this.haeuser.has(k)) {   // es brennt in einigen Zimmern: aus diesen Fenstern schlagen die Flammen (fest je Haus)
      const brennt = fenster.map((w, i) => ({ w, u: Math.abs(Math.sin(k * 12.9898 + i * 78.233) * 43758.5453) % 1 })).sort((a, b) => a.u - b.u).slice(0, HAUS.fenster).map(e => e.w);
      this.haeuser.set(k, { k, x, y0, z, dach, fenster, brennt, dauer, alter: 0, fa: 0, ra: 0, sa: 0, ga: 0, d: 0 });
    }
    return this.haeuser.get(k);
  }
  hausStopp(k) { this.haeuser.delete(k); }
  hausSchritt(dt, hx, hz) {
    if (!this.haeuser.size) return;
    const liste = [...this.haeuser.values()];
    for (const q of liste) { q.alter += dt; if (q.alter >= q.dauer + HAUS.nach) this.haeuser.delete(q.k); q.d = Math.hypot(q.x - hx, q.z - hz); }
    if (!this.bereit()) return;
    liste.sort((a, c) => a.d - c.d);
    liste.forEach((q, nr) => {
      const f = hausFeuer(q), r = Math.max(0, Math.min(1, (q.dauer + HAUS.nach - q.alter) / 120)), nah = nr < HAUS.nah && q.d < 320 && q.brennt.length;
      if (nah && f > 0) {
        // Flammen schlagen aus den Fenstern, Qualm zieht an der Wand hoch
        q.fa += dt * 5 * q.brennt.length * f;
        for (; q.fa >= 1; q.fa--) {
          const w = q.brennt[Math.floor(Math.random() * q.brennt.length)], quer = rnd(-0.3, 0.3) * w.sx, fx = w.x + w.nx * 0.35 + w.nz * quer, fz = w.z + w.nz * 0.35 - w.nx * quer;
          this.flamme.emit({ pos: V(fx, w.y - w.sy * 0.2, fz), size: rnd(1.6, 2.3) * Math.min(1.3, w.sx * 0.6 + 0.5), sizeEnd: rnd(2.2, 3.2), life: rnd(0.9, 1.4), vel: V(w.nx * 0.7, 1.4, w.nz * 0.7), drag: 0.3, wind: 0.08, rot: 0, fadeIn: 0.1, fadeOut: 0.55, alpha: 0.95, grow: 0.3 });
          if (Math.random() < 0.35) this.ball.emit({ pos: V(w.x + w.nx * 0.15, w.y, w.z + w.nz * 0.15), size: w.sx * rnd(1.4, 1.9), sizeEnd: w.sx * 1.2, life: rnd(0.5, 0.8), fadeIn: 0.2, fadeOut: 0.4, alpha: 0.45 });   // Glut im Fenster
          if (Math.random() < 0.12) this.funken.emit({ pos: V(fx, w.y + w.sy * 0.4, fz), vel: V(w.nx * 1.5 + rnd(-1, 1), rnd(2, 4.5), w.nz * 1.5 + rnd(-1, 1)), acc: -2.5, drag: 0.4, size: rnd(0.07, 0.13), sizeEnd: 0.03, life: rnd(1.5, 3), fadeIn: 0.02, fadeOut: 0.5, tint: [1, 0.7, 0.35], rot: 0 });
        }
        q.ra += dt * (SPAREN ? 3 : 6) * Math.max(r, 0.2);
        for (; q.ra >= 1; q.ra--) {
          const w = q.brennt[Math.floor(Math.random() * q.brennt.length)], dunkel = (0.07 + 0.12 * (1 - f)) * rnd(0.95, 1.05);
          this.schwaden.emit({ pos: V(w.x + w.nx * 0.7, w.y + w.sy * 0.6, w.z + w.nz * 0.7), size: rnd(1, 1.6), sizeEnd: rnd(6, 9), life: rnd(6, 9), vel: V(w.nx * 0.7, rnd(1.6, 2.4), w.nz * 0.7), drag: 0.35, acc: 0.35, wind: 0.75,
            spin: rnd(0.2, 0.5) * 0.12, fadeIn: 0.1, fadeOut: 0.4, tint: [dunkel, dunkel * 0.95, dunkel * 0.9], alpha: rnd(0.6, 0.85) * (0.4 + 0.6 * r), span: 45, grow: 0.3, boden: q.y0 });
        }
      }
      // dicke Säule über dem Dach (auch die weiter entfernten, aber nicht alle)
      if (nr >= HAUS.nah + HAUS.saeulen || q.d > SAEULE_WEIT * 1.2) return;
      q.sa += dt * (nah ? 1.8 : 0.7) * (SPAREN ? 0.6 : 1) * r * SAEULE_DICHTE * this.menge * (q.menge ?? 1);   // 0.99.152 q.menge/q.dick: kleinere Säule (Hallenlöcher, client/hallenschaden.mjs)
      for (; q.sa >= 1; q.sa--) {
        const dunkel = (0.09 + 0.15 * (1 - f)) * rnd(0.96, 1.04), gross = (nah ? 1 : 1.4) * (q.dick ?? 1);
        this.saeule.emit({ pos: V(q.x + rnd(-3, 3), q.dach + 2 + rnd(0, 2), q.z + rnd(-3, 3)), size: rnd(4, 7) * gross, sizeEnd: rnd(26, 44) * gross, life: rnd(24, 32), vel: V(0, rnd(5, 7), 0), drag: 0.04, acc: 0.06, wind: 0.55,
          spin: rnd(0.2, 0.5) * 0.09, fadeIn: 0.1, fadeOut: 0.45, tint: [dunkel, dunkel, dunkel * 1.02], alpha: rnd(0.3, 0.46) * (0.35 + 0.65 * r), hell: 0.7, span: 50, grow: 0.25, boden: q.dach });
      }
    });
  }
  wrackSchritt(dt, hx, hz) {
    const liste = [...this.wracks.values()];
    for (const q of liste) { q.alter += dt; if (q.alter >= PANZER_RAUCH) this.wracks.delete(q.k); q.d = Math.hypot(q.x - hx, q.z - hz); }
    if (!this.bereit()) return;
    liste.sort((a, c) => a.d - c.d);
    liste.forEach((q, nr) => {
      const f = panzerFeuer(q.alter), r = panzerRauch(q.alter), nah = nr < WRACK_NAH && q.d < 250, sw = Math.sin(q.w), cw = Math.cos(q.w);
      const ort = (s = 0.6) => { const lang = rnd(-0.5, 0.5) * s * q.l, quer = rnd(-0.5, 0.5) * s * q.b; return [q.x + sw * lang + cw * quer, q.z + cw * lang - sw * quer]; };
      // Flammen und Qualm aus der offenen Wanne (nur die nächsten)
      if (nah && q.d < 300) {
        q.fa += dt * (SPAREN ? 9 : 16) * f;
        for (; q.fa >= 1; q.fa--) {
          const [fx, fz] = ort(0.55);
          this.flamme.emit({ pos: V(fx, q.y + 0.9, fz), size: rnd(2.3, 3.4), sizeEnd: rnd(2.8, 3.8), life: rnd(1, 1.6), vel: V(0, 0.6, 0), drag: 0.3, wind: 0.05, rot: 0, fadeIn: 0.12, fadeOut: 0.55, alpha: 0.95, grow: 0.2 });
          if (Math.random() < 0.3) this.ball.emit({ pos: V(fx, q.y + 1.2, fz), size: rnd(0.9, 1.5), sizeEnd: 0.6, life: 0.5, fadeIn: 0.2, fadeOut: 0.3, alpha: 0.35, vel: V(0, 1, 0) });
          if (Math.random() < 0.15) this.funken.emit({ pos: V(fx, q.y + 1.4, fz), vel: V(rnd(-1.5, 1.5), rnd(2, 5), rnd(-1.5, 1.5)), acc: -2.5, drag: 0.4, size: rnd(0.07, 0.14), sizeEnd: 0.03, life: rnd(1.5, 3), fadeIn: 0.02, fadeOut: 0.5, tint: [1, 0.55, 0.2], wind: 0.4 });
        }
        q.ra += dt * (SPAREN ? 5 : 9) * Math.max(r, 0.2) * (q.menge ?? 1);   // menge: brennender Frachter qualmt dichter
        for (; q.ra >= 1; q.ra--) {
          const [fx, fz] = ort(0.5), dunkel = 0.08 + 0.12 * (1 - f);
          this.schwaden.emit({ pos: V(fx, q.y + 1.6, fz), size: rnd(1.4, 2.2), sizeEnd: rnd(7, 11), life: rnd(7, 11), vel: V(rnd(-0.3, 0.3), rnd(1.6, 2.6), rnd(-0.3, 0.3)), drag: 0.35, acc: 0.35, wind: 0.75,
            spin: rnd(0.2, 0.5) * 0.12, fadeIn: 0.1, fadeOut: 0.4, tint: [dunkel, dunkel * 0.95, dunkel * 0.9].map(v => v * rnd(0.94, 1.06)), alpha: rnd(0.65, 0.9) * (0.4 + 0.6 * r), span: 45, grow: 0.3, boden: q.y });
        }
      }
      // die Säule: große Ballen steigen weit auf und treiben mit dem Wind (auch weit weg zu sehen)
      if (q.d > SAEULE_WEIT * 1.2) return;
      q.sa += dt * (nah ? 2.4 : 1.2) * (SPAREN ? 0.6 : 1) * r * SAEULE_DICHTE * this.menge * (q.menge ?? 1);
      for (; q.sa >= 1; q.sa--) {
        const dunkel = (0.1 + 0.16 * (1 - f)) * rnd(0.96, 1.04), gross = nah ? 1 : 1.5;
        this.saeule.emit({ pos: V(q.x + rnd(-2, 2), q.y + 5 + rnd(0, 2), q.z + rnd(-2, 2)), size: rnd(4, 7) * gross, sizeEnd: rnd(26, 44) * gross, life: rnd(26, 34), vel: V(0, rnd(6, 8), 0), drag: 0.04, acc: 0.06, wind: 0.55,
          spin: rnd(0.2, 0.5) * 0.09, fadeIn: 0.1, fadeOut: 0.45, tint: [dunkel, dunkel, dunkel * 1.02], alpha: rnd(0.3, 0.46) * (0.35 + 0.65 * r), hell: 0.7, span: 50, grow: 0.25, boden: q.y + 1 });
      }
    });
  }

  // ferne Rauchsäulen am Himmel (Gefecht): richtung { x, z } (Einheitsvektor zum Feind) oder null = keine
  himmelSetzen(richtung) { this.himmelAn = richtung; this.himmel.p.length = 0; if (richtung && this.bereit()) this.himmelBauen(); }
  himmelBauen() {
    const r = this.himmelAn; if (!r || this.himmel.p.length) return;
    const basis = Math.atan2(r.x, r.z);
    const wl = Math.hypot(WIND.x, WIND.z) || 1, wx = WIND.x / wl, wz = WIND.z / wl;   // Windrichtung (Einheitsvektor)
    for (let s = 0; s < HIMMEL.saeulen; s++) {
      const a = basis + (s - (HIMMEL.saeulen - 1) / 2) * 0.55 + rnd(-0.12, 0.12), weit = rnd(0.85, 1), hoch = rnd(0.2, 0.3);
      for (let i = 0; i < HIMMEL.teile; i++) {
        const u = i / (HIMMEL.teile - 1), h = u * hoch, breit = 0.02 + u * 0.07;
        // lx/lz: Richtung (Einheitsvektor) mit seitlicher Drift oben; ly/ls: Höhe und Größe in Anteilen des Abstands
        const drift = u * u * 0.09, zufall = rnd(-1, 1) * (0.004 + u * 0.016), ax = Math.sin(a) + wx * drift + Math.cos(a) * zufall, az = Math.cos(a) + wz * drift - Math.sin(a) * zufall, n = Math.hypot(ax, az);   // 11.12. Gregor „Rauchwolken laufen teilweise gegensätzlich“: oben neigen sich alle Säulen mit dem Wind (vorher quer zur eigenen Richtung)   // quellender, unregelmäßiger Rand
        const p = this.himmel.emit({ pos: V(), size: 1, life: 1e9, fadeIn: 0, fadeOut: 1, rot: rnd(0, 6.28), frame0: (i * 7 + s * 13) % 60, span: 0, grow: 0,
          tint: [0.2, 0.2, 0.21].map(v => v * (1.0 + u * 0.7) * rnd(0.9, 1.1)), alpha: (0.4 - u * 0.15) * (u < 0.12 ? 0.4 + u * 5 : 1) * rnd(0.8, 1.15) });   // 0.98.1 viele überlappende, durchsichtige Ballen; nach oben breiter und heller
        if (p) Object.assign(p, { lx: ax / n * weit, lz: az / n * weit, ly: h - 0.035 + breit * 0.2, ls: breit * rnd(0.8, 1.35) });
      }
    }
  }
  himmelSchritt(cam, fern) {
    const D = fern * HIMMEL.weite;
    for (const p of this.himmel.p) { p.x = cam.x + p.lx * D; p.z = cam.z + p.lz * D; p.y = cam.y + p.ly * D; p.s0 = p.s1 = p.ls * D; }
  }

  // Wolken, hinter denen anderer Rauch liegen kann (client/rauch.mjs davor): Explosionen der letzten 10 s (sie wachsen und treiben), brennende Wracks und Häuser
  wolken() {
    const l = this.wolkenListe ??= []; l.length = 0; for (const k of this.knalle) l.push({ x: k.x + WIND.x * k.t * 0.3, z: k.z + WIND.z * k.t * 0.3, r: k.r + k.t });
    for (const q of this.wracks.values()) if (panzerRauch(q.alter) > 0.05) l.push({ x: q.x, z: q.z, r: 6 }); for (const q of this.haeuser.values()) if (hausFeuer(q) > 0.05) l.push({ x: q.x, z: q.z, r: 8 });
    return l;
  }
  // jedes Bild: kamera (THREE.Camera), hoerer { x, z }, dunkel 0..1, nebel (THREE.Fog oder null)
  aktualisieren(dt, kamera, hoerer, dunkel = 0, nebel = null, szene = null) {
    dt = Math.min(dt, 0.05); this.zeit += dt; for (const k of this.knalle) k.t += dt; while (this.knalle[0]?.t > 10) this.knalle.shift();
    this.wrackSchritt(dt, hoerer.x, hoerer.z); this.hausSchritt(dt, hoerer.x, hoerer.z); this.zusatz?.schritt(dt, hoerer);
    if (!this.anzahl && !this.zusatz) return;
    const g = this.g, hell = 1 - 0.92 * dunkel;   // 0.98.0 nachts fast schwarz (vorher 0,22 Resthelligkeit: Rauch leuchtete grau vor dem dunklen Himmel)
    g.uAmb.value.setRGB(hell, hell, hell);
    if (nebel) { g.uNebelFarbe.value.copy(nebel.color); g.uNebel.value.set(nebel.near, nebel.far); }
    // Lichter für die Färbung des Rauchs: Blitz der letzten Explosion, die nächsten brennenden Wracks
    const L = []; if (this.zusatz) { lichtRechnen(this.rauchL, szene, kamera); this.zusatz.lichter(L); L.sort((a, b) => b.k - a.k); L.length = Math.min(L.length, MAXL); this.blitz.t = 0; }
    if (this.blitz.t > 0) { this.blitz.t += dt; const k = this.blitz.t < 0.5 ? 6 * Math.exp(-this.blitz.t * 7) : 0; if (k > 0.05) L.push({ p: this.blitz.p, c: [1, 0.62, 0.28], k, r: 45 }); else this.blitz.t = 0; }
    for (const q of this.wracks.values()) { if (L.length >= MAXL) break; const s = panzerFeuer(q.alter); if (s > 0 && q.d < 300) L.push({ p: this.tmp.set(q.x, q.y + 1.6, q.z).clone(), c: [1, 0.45, 0.14], k: 1.4 * s * (0.9 + 0.1 * Math.sin(this.zeit * 17)), r: 18 }); }
    for (const q of this.haeuser.values()) { if (L.length >= MAXL) break; const s = hausFeuer(q); if (s > 0 && q.d < 200) L.push({ p: V(q.x, q.y0 + 3, q.z), c: [1, 0.45, 0.14], k: 1.6 * s * (0.9 + 0.1 * Math.sin(this.zeit * 13 + q.k)), r: 30 }); }
    for (let i = 0; i < MAXL; i++) {
      const l = L[i];
      if (l) { g.uLP.value[i].set(l.p.x, l.p.y, l.p.z, l.r); g.uLC.value[i].set(l.c[0] * l.k, l.c[1] * l.k, l.c[2] * l.k); }
      else { g.uLP.value[i].set(0, -999, 0, 1); g.uLC.value[i].set(0, 0, 0); }
    }
    if (this.himmel.p.length) this.himmelSchritt(kamera.position, nebel ? nebel.far : 500);
    for (const l of this.schichten) l.aktualisieren(dt, kamera.position, kamera);
  }
  alleLoeschen() { for (const l of this.schichten) { l.p.length = 0; l.mesh.geometry.instanceCount = 0; } this.wracks.clear(); this.haeuser.clear(); this.zusatz?.leeren(); if (this.himmelAn) this.himmelBauen(); }
}

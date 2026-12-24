// Nachtsichtgerät (0.71.0, nur im Krieg; 0.87.0 neu): die Welt wird in ein Bild gezeichnet und wie von einer Bildverstärkerröhre gezeigt –
// Helligkeit aus dem Mittelwert (automatische Regelung, Mipmap), Körnung um so stärker, je mehr verstärkt werden muss, Lichthöfe um helle Lichter,
// rundes Okular mit unscharfem Rand, grüner oder weißer Leuchtstoff, Einschalten mit Aufblitzen. Tagesschutz: bei Tageslicht schaltet die Röhre ab.
// Nur Anzeige – die Gegner merken davon nichts.
import * as THREE from 'three';

import { NV, gainSchritt } from './nachtlogik.mjs';
export { NV, gainSchritt };
// 12.12. Gregor: feindliches Mündungsfeuer in der Nachtsicht heller und etwas länger (Bildverstärker sind im nahen Infrarot, wo Mündungsfeuer stark strahlt,
// besonders empfindlich; ein heller Punkt überstrahlt als Stern mit Hof). halt s voll, danach abklingen (tau s); weit: ab hier schwächer (m)
export const STERNE = 12, STERN = { halt: 0.15, tau: 0.25, px: 6, weit: 600 }, GRELL = { nah: 120, tau: 0.35, max: 0.6 };
export const FARBEN = { gruen: [0.36, 1.0, 0.42], weiss: [0.86, 0.93, 1.0] };

const VS = `varying vec2 vUv; void main() { vUv = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }`;
const FS = `
uniform sampler2D tBild, tGain; uniform float uZeit, uAn, uSchutz, uAspekt, uLod, uBlitz, uDaempf; uniform vec3 uFarbe; uniform vec2 uAufl;
uniform vec4 uStern[${STERNE}];   // 12.12. Mündungsfeuer: x, y (0..1), Stärke, Größe (px)
varying vec2 vUv;
const vec3 LUM = vec3(0.2126, 0.7152, 0.0722);
float hash(vec2 p) { vec3 q = fract(vec3(p.xyx) * 0.1031); q += dot(q, q.yzx + 33.33); return fract((q.x + q.y) * q.z); }   // Hash ohne sin (keine Streifen)
void main() {
  vec2 c = (vUv - 0.5) * vec2(uAspekt, 1.0); float r = length(c) / 0.56;   // 1 = Okularrand (oben und unten knapp abgeschnitten)
  float unscharf = smoothstep(0.55, 1.0, r) * 3.2;
  float L = dot(textureLod(tBild, vUv, unscharf).rgb, LUM);
  // automatische Helligkeit: 0.95.0 träge geregelt (eigener Durchgang MESS_FS, 1×1-Bild): ein Mündungsblitz zieht die Verstärkung nicht herunter
  float gain = texture2D(tGain, vec2(0.5)).r;
  // Lichthöfe: helle Stellen strahlen weich in die Umgebung (grobe Mipmaps)
  float h1 = max(dot(textureLod(tBild, vUv, 3.5).rgb, LUM) * gain - 0.9, 0.0), h2 = max(dot(textureLod(tBild, vUv, 5.5).rgb, LUM) * gain - 0.7, 0.0);
  float v = L * gain + h1 * 0.55 + h2 * 0.9;
  v = v / (1.0 + v * 0.55);   // Röhre sättigt
  // Körnung: je mehr Verstärkung, desto mehr; dazu seltene Funkelpunkte (Szintillation)
  vec2 px = floor(vUv * uAufl / 1.5); float t = mod(floor(uZeit * 30.0), 997.0);
  float k = (gain - 0.6) / ${NV.gainMax.toFixed(1)};
  float n = hash(px + vec2(t * 37.0, t * 11.0)) - 0.5, n2 = hash(floor(px * 0.5) + vec2(t * 7.0, t * 23.0)) - 0.5;
  v += (n * 0.75 + n2 * 0.5) * (0.05 + 0.34 * k) * (0.4 + 0.6 * sqrt(clamp(v, 0.0, 1.0)));
  if (hash(px.yx + vec2(t * 13.0, t * 3.0)) > 1.0 - 0.0012 * k) v += 0.8;
  v *= 1.0 - uDaempf;   // 12.12. heller Blitz in der Nähe: die Röhre regelt kurz herunter
  // 12.12. Mündungsfeuer als heller Stern mit Lichthof – auf dem Schirm gleich groß, egal wie weit (die Röhre überstrahlt den Lichtpunkt)
  for (int i = 0; i < ${STERNE}; i++) { vec4 s = uStern[i]; if (s.z <= 0.0) continue; float d = length((vUv - s.xy) * uAufl) / s.w;
    v += s.z * (3.0 * exp(-d * d * 1.2) + 1.2 * exp(-d * 0.6) + 0.45 * exp(-d * 0.14)); }
  v = max(v, 0.03 + 0.03 * k);   // Grundleuchten der Röhre
  // Okular: runder Ausschnitt, Rand dunkler, außen schwarz
  float rand = 1.0 - smoothstep(0.93, 1.0, r); v *= rand * (1.0 - 0.35 * smoothstep(0.6, 0.98, r));
  // Einschalten (Aufblitzen, dann hochregeln), Tagesschutz (Röhre aus)
  v = v * uAn * (1.0 - uSchutz) + uBlitz * rand;
  gl_FragColor = vec4(uFarbe * v, 1.0);
  #include <colorspace_fragment>
}`;

// 0.95.0 Gregor: Verstärkung mit Gedächtnis. Zielwert aus dem Mittelwert der Mitte wie bisher; Abdunkeln (heller Blitz) sehr langsam (tau NV.trag s), Aufhellen schneller (NV.hell s).
const MESS_FS = `
uniform sampler2D tBild, tAlt; uniform float uLod, uDt, uErst;
varying vec2 vUv;
const vec3 LUM = vec3(0.2126, 0.7152, 0.0722);
void main() {
  float mitte = dot(textureLod(tBild, vec2(0.5), uLod).rgb, LUM) * 0.6 + dot(textureLod(tBild, vec2(0.5), uLod - 2.0).rgb, LUM) * 0.4;
  float ziel = clamp(${NV.ziel.toFixed(3)} / max(mitte, 0.002), 0.6, ${NV.gainMax.toFixed(1)});
  float alt = texture2D(tAlt, vec2(0.5)).r;
  float k = 1.0 - exp(-uDt / (ziel < alt ? ${NV.trag.toFixed(2)} : ${NV.hell.toFixed(2)}));
  gl_FragColor = vec4(uErst > 0.5 ? ziel : alt + (ziel - alt) * k, 0.0, 0.0, 1.0);
}`;

export class Nachtsicht {
  constructor(canvas, tagNacht) {
    this.canvas = canvas; this.tagNacht = tagNacht; this.an = false; this.farbe = 'gruen'; this.t = 0; this.aus = 0; this.schutzT = 0; this.schutz = 0;
    const d = this.rand = document.createElement('div'); d.id = 'nachtsicht'; d.hidden = true; canvas.after(d);
    this.rt = null; this.mat = null; this.gRt = null; this.erst = true; this.dt = 0.016;
    this.sterne = []; this.daempf = 0; this.kamera = null; this.sicht = null;   // kamera, sicht(p) setzt spiel.mjs
    // 23.12. waermen() (spiel.mjs) übersetzt die Programme für das Zwischenbild im Hintergrund. Vorher tat das der Browser beim ersten Tastendruck am Stück: auf „niedrig“ 151 Programme,
    // 2 s Stillstand am PC. Bis sie fertig sind, bleibt das normale Bild stehen und die Röhre „fährt hoch“
    this.waermen = null; this.warm = false;
  }
  // 12.12. Mündungsfeuer bei p (Welt): als Stern zeigen, wenn die Sichtlinie frei ist; s = Stärke (1 Gewehr, 2–3 Kanone)
  stern(p, s = 1) {
    if (!this.an || !this.kamera) return;
    const d = this.kamera.position.distanceTo(p); if (d > 1500 || (this.sicht && !this.sicht(p))) return;
    if (this.sterne.length >= STERNE) this.sterne.shift();
    this.sterne.push({ p: p.clone(), t: performance.now() / 1000, s: s * Math.max(0.45, 1 - d / STERN.weit * 0.5) });
  }
  // großer heller Blitz (Kanone, Explosion) bei p: die Röhre regelt kurz herunter, je näher, desto mehr
  grell(p, s = 1) { if (!this.an || !this.kamera) return; const d = this.kamera.position.distanceTo(p); if (d < GRELL.nah * s) this.daempf = Math.max(this.daempf, GRELL.max * (1 - d / (GRELL.nah * s))); this.stern(p, 2.5 * s); }
  schalten(an = !this.an) {
    if (an === this.an) return;
    this.an = an; const bereit = this.bereit; if (bereit || !an) this.licht(an);
    if (an && !bereit) { this.rand.hidden = false; this.rand.textContent = 'Nachtsicht fährt hoch …'; this.vorbereiten(true); }
    if (an) { this.erst = true; this.t = 0; this.aus = 0; this.schutzT = 0; this.schutz = 0; this.rand.hidden = false; if (bereit) this.rand.textContent = ''; }
    else { this.aus = bereit ? NV.aus : 0; this.rand.hidden = true; }
    document.getElementById('t-nacht')?.classList.toggle('an', an);
  }
  farbeSetzen(f) { this.farbe = FARBEN[f] ? f : 'gruen'; }
  // läuft das Bild über die Röhre? (spiel.mjs: dann in rt zeichnen und danach nach())
  get aktiv() { return (this.an && this.bereit) || this.aus > 0; }
  get bereit() { return !this.waermen || this.warm; }
  // eilig: der Spieler wartet darauf; sonst leise im Hintergrund (spiel.mjs, sobald es dämmert)
  vorbereiten(eilig) { return this.waermen(eilig).then(() => { if (this.warm) return; this.warm = true; if (this.an) { this.licht(true); this.t = 0; this.rand.textContent = ''; } }); }
  licht(an) { this.tagNacht.nachtsicht = an; this.tagNacht.letzte = -1e9; }
  // jedes Bild: dt s, dunkel (0..1) der wirklichen Tageszeit
  aktualisieren(dunkel, dt = 0.016) {
    this.dt = Math.min(0.1, dt); if (this.an && !this.bereit) return;
    if (this.an) {
      this.t += dt;
      // Tagesschutz: bei Tageslicht nach kurzer Blendung abschalten, wieder an, sobald es dunkel ist
      this.schutzT = dunkel < NV.tagDunkel ? this.schutzT + dt : Math.max(0, this.schutzT - dt * 2);
      this.schutz += ((this.schutzT > NV.schutzNach ? 1 : 0) - this.schutz) * Math.min(1, dt * 6);
      const text = this.schutz > 0.5 ? 'TAGESSCHUTZ – Röhre abgeschaltet' : '';
      if (this.rand.textContent !== text) this.rand.textContent = text;
    } else if (this.aus > 0) this.aus = Math.max(0, this.aus - dt);
  }
  // vor dem Zeichnen: Ziel setzen (Größe wie die Zeichenfläche)
  vor(renderer) {
    if (!this.aktiv) { if (this.rt) { this.rt.dispose(); this.rt = null; } if (this.gRt) { for (const r of this.gRt) r.dispose(); this.gRt = null; } return false; }
    const g = renderer.getDrawingBufferSize(new THREE.Vector2()), w = Math.max(16, g.x), h = Math.max(16, g.y);
    if (!this.rt || this.rt.width !== w || this.rt.height !== h) {
      this.rt?.dispose();
      this.rt = new THREE.WebGLRenderTarget(w, h, { type: THREE.HalfFloatType, generateMipmaps: true, minFilter: THREE.LinearMipmapLinearFilter, magFilter: THREE.LinearFilter, samples: renderer.capabilities.isWebGL2 ? 4 : 0 });
      this.lod = Math.floor(Math.log2(Math.max(w, h)));
    }
    renderer.setRenderTarget(this.rt);
    return true;
  }
  // nach dem Zeichnen (Welt und Waffe): das verstärkte Bild auf den Schirm
  nach(renderer) {
    if (!this.rt) return;
    renderer.setRenderTarget(null);
    if (!this.mat) {
      this.mat = new THREE.ShaderMaterial({ vertexShader: VS, fragmentShader: FS, depthTest: false, depthWrite: false,
        uniforms: { tBild: { value: null }, tGain: { value: null }, uZeit: { value: 0 }, uAn: { value: 0 }, uSchutz: { value: 0 }, uAspekt: { value: 1 }, uLod: { value: 8 }, uBlitz: { value: 0 }, uDaempf: { value: 0 }, uStern: { value: Array.from({ length: STERNE }, () => new THREE.Vector4()) }, uFarbe: { value: new THREE.Vector3() }, uAufl: { value: new THREE.Vector2() } } });
      this.quad = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), this.mat); this.quad.frustumCulled = false;
      this.qs = new THREE.Scene(); this.qs.add(this.quad); this.qk = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);
    }
    // Verstärkung messen und träge nachführen (Ping-Pong zwischen zwei 1×1-Bildern)
    if (!this.gRt) { this.gRt = [0, 1].map(() => new THREE.WebGLRenderTarget(1, 1, { type: THREE.HalfFloatType, depthBuffer: false })); this.gI = 0; this.erst = true; }
    if (!this.messMat) {
      this.messMat = new THREE.ShaderMaterial({ vertexShader: VS, fragmentShader: MESS_FS, depthTest: false, depthWrite: false, uniforms: { tBild: { value: null }, tAlt: { value: null }, uLod: { value: 8 }, uDt: { value: 0.016 }, uErst: { value: 1 } } });
      this.messQuad = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), this.messMat); this.messQuad.frustumCulled = false; this.messSzene = new THREE.Scene(); this.messSzene.add(this.messQuad);
    }
    const mu = this.messMat.uniforms, alt = this.gRt[this.gI], neu = this.gRt[1 - this.gI];
    mu.tBild.value = this.rt.texture; mu.tAlt.value = alt.texture; mu.uLod.value = this.lod; mu.uDt.value = this.dt; mu.uErst.value = this.erst ? 1 : 0; this.erst = false;
    renderer.setRenderTarget(neu); renderer.render(this.messSzene, this.qk); renderer.setRenderTarget(null); this.gI = 1 - this.gI;
    const u = this.mat.uniforms, t = this.t;
    u.tGain.value = neu.texture; u.tBild.value = this.rt.texture; u.uZeit.value = performance.now() / 1000; u.uAspekt.value = this.rt.width / this.rt.height; u.uLod.value = this.lod;
    u.uAufl.value.set(this.rt.width, this.rt.height); u.uFarbe.value.fromArray(FARBEN[this.farbe]); u.uSchutz.value = this.schutz;
    // Einschalten: kurzes Aufblitzen der Röhre, dann regelt sie hoch (leicht flackernd); Ausschalten: schnell dunkel
    // Sterne: auf den Schirm rechnen, halten, abklingen
    const jetzt = performance.now() / 1000, pr = new THREE.Vector3(), gr = STERN.px * this.rt.height / 720;
    this.sterne = this.sterne.filter(e => jetzt - e.t < STERN.halt + STERN.tau * 4);
    u.uStern.value.forEach((w, i) => { const e = this.sterne[i]; if (!e) return void w.set(0, 0, 0, 1); const a = jetzt - e.t, k = a < STERN.halt ? 1 : Math.exp(-(a - STERN.halt) / STERN.tau);
      pr.copy(e.p).project(this.kamera); if (pr.z > 1 || Math.abs(pr.x) > 1.1 || Math.abs(pr.y) > 1.1) return void w.set(0, 0, 0, 1); w.set((pr.x + 1) / 2, (pr.y + 1) / 2, e.s * k, gr); });
    this.daempf *= Math.exp(-this.dt / GRELL.tau); u.uDaempf.value = this.daempf;
    u.uBlitz.value = this.an ? Math.max(0, 0.5 * (1 - t / 0.12)) : 0;
    u.uAn.value = this.an ? Math.min(1, Math.max(0, (t - 0.08) / NV.ein)) ** 1.6 * (t < NV.ein ? 0.85 + 0.15 * Math.sin(t * 90) : 1) : this.aus / NV.aus;
    const auto = renderer.autoClear; renderer.autoClear = true; renderer.render(this.qs, this.qk); renderer.autoClear = auto;
    if (!this.aktiv) { this.rt.dispose(); this.rt = null; if (this.gRt) { for (const r of this.gRt) r.dispose(); this.gRt = null; } }
  }
}

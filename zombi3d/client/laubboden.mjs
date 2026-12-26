// Laub auf dem Boden (13.12. Gregor: „Laub, immer etwas“): unter Laubbäumen viel, angehäuft an Bordsteinkanten, Zäunen und Hauswänden, auf Fahrbahnen wenig,
// auf Gehwegen, Wiesen und in Gärten mehr. Grundlage ist eine Laubkarte je Weltkachel (gemeinsam/laubkarte.mjs, im Hintergrund gerechnet, 1 m je Bildpunkt):
// Baumdichte + Abstände zu Fahrbahn, Gehweg und Wänden. Im Boden-Shader wird daraus mit Rauschen eine Laubmenge, und eine kachelnde Laubtextur
// (welt/texturen/laub_c.webp, tools/laub_bauen.py) zeigt dort Blatt für Blatt – bei beiden Bodenarten (Luftbild: luftAnwenden, gezeichnet: gezeichnetboden.mjs).
// Kosten: 2 Texturzugriffe mehr je Bildpunkt (Karte + Laubtextur), nur auf nahen Kacheln; ferne Kacheln und schwache Geräte (SPAREN) bekommen nur die Tönung
// (1 Zugriff). ?laub=0 schaltet alles ab, ?laub=1 erzwingt die Tönung, ?laub=2 das volle Laub.
import { FRUEHLING, SCHNEE } from './winterfarbe.mjs';
import { TEXTUREN } from './texturordner.mjs';
import * as THREE from 'three';
import { SPAREN } from './sparen.mjs';
import { bildLaden } from './bodenkacheln.mjs';
import { rauschKarte } from '../gemeinsam/bodenkarte.mjs';
import { laubQuelle } from '../gemeinsam/laubkarte.mjs';
import { baumArt } from '../gemeinsam/baeume.mjs';

// Farben/Abstände: bOrtL = (x0, z0, 1 / Breite) der Laubkarte, bLaubS = (Stufe 0 aus / 1 Tönung / 1,25 ferne Kachel / 2 voll, Karte fertig)
// 24.12. Gregor: „Vor dem Safehouse ist Schlamm am Boden, der verschwindet, wenn ich näherkomme“ – das war Laub: Ab etwa 10 m mittelt die Grafikkarte die Blatttextur, der
// Pegel liegt dann überall bei 0,5, und die harte Schwelle machte aus „55 % mit Blättern bedeckt“ eine geschlossene braune Fläche (und aus 45 % nichts). Jetzt wird die Schwelle
// umso weicher, je mehr Blätter auf einen Bildpunkt fallen (weich): die Fläche behält in jeder Entfernung denselben Anteil Laub. Ferne Kacheln rechnen mit demselben Anteil.
export const LAUB_DEKL = `
uniform sampler2D bLaubK; uniform sampler2D bLaubB; uniform vec3 bOrtL; uniform vec2 bLaubS;
// w = Weltlage (x, z), rg/rm/rf = Rauschen (grob, mittel, fein) → Deckung 0..1, col = Blattfarbe
float bLaub(vec2 w, vec4 rg, vec4 rm, vec4 rf, out vec3 col) {
  col = vec3(0.0); vec2 gx = dFdx(w), gy = dFdy(w); float la = length(gx), lb = length(gy), weich = smoothstep(1.2, 9.0, max(max(la, lb) * 0.25, min(la, lb)) * 235.5);   // Texel je Bildpunkt (512 auf 2,17 m, 4-fach anisotrop)
  vec4 k = texture2D(bLaubK, (w - bOrtL.xy) * bOrtL.z);
  float dA = (k.g - 0.5) * 8.0, dP = (k.b - 0.5) * 8.0, dW = (k.a - 0.5) * 8.0;
  float strasse = smoothstep(-0.15, 0.3, dA);                         // 0 auf der Fahrbahn (dort fahren Autos), 1 daneben
  float geh = 1.0 - smoothstep(-0.1, 0.1, dP);
  float flaeche = mix(0.16, mix(1.0, 0.8, geh), strasse);             // Wiese/Garten voll, Gehweg etwas weniger, Fahrbahn wenig
  float reich = smoothstep(0.04, 0.4, k.r);                           // irgendwo in der Nähe steht ein Laubbaum
  float ra = (dA - 0.08) / 0.55, wa = (dW - 0.28) / 0.5, rand = exp(-ra * ra), wand = exp(-wa * wa);
  float m = k.r * flaeche * 0.95 + reich * max(rand * (0.5 + 0.8 * flaeche), wand * 1.1) * (0.5 + 0.5 * rm.r) + 0.04 * flaeche * (0.3 + rm.g);
  m = clamp(m * (0.62 + 0.76 * rm.r) + (rf.g - 0.5) * 0.12 * smoothstep(0.0, 0.3, m), 0.0, 0.97);
  if (bLaubS.x > 1.1 && bLaubS.x < 1.5) { col = vec3(0.262, 0.169, 0.019) * (1.0 + 0.45 * rm.g); return m * m * (3.0 - 2.0 * m) * 0.97; }   // ferne Kachel: mittlere Blattfarbe, gleicher Anteil
  if (bLaubS.x < 1.5) { col = vec3(0.17, 0.11, 0.035); return smoothstep(0.03, 0.8, m) * 0.5; }   // Tönung (fern, schwache Geräte)
  if (m < 0.012) return 0.0;
  vec4 t = texture2D(bLaubB, w * 0.46 + (rg.rg - 0.5) * 0.6);          // R, G, B = Blattfarbe, A = Pegel: Blatt zeigt sich, wo Pegel < Laubmenge
  col = t.rgb * (1.0 + 0.45 * rm.g);
  float br = mix(0.04, 0.5, weich); return (1.0 - smoothstep(m - br, m + br, t.a)) * 0.97;
}
`;
const LUFT_DEKL = 'uniform sampler2D bRauschen; varying vec2 vBw;\n' + LAUB_DEKL;
const LUFT_CODE = `
if (bLaubS.x > 0.5 && bLaubS.y > 0.5) {
  vec2 w = vBw; vec3 lf; float la;
  if (bLaubS.x < 1.5) { la = bLaub(w, vec4(0.5), texture2D(bRauschen, w / 14.0 + 0.31), vec4(0.5), lf); }
  else la = bLaub(w, texture2D(bRauschen, w / 67.0), texture2D(bRauschen, w / 14.0 + 0.31), texture2D(bRauschen, w / 3.3 + 0.62), lf);
  if (la > 0.004) diffuseColor.rgb = mix(diffuseColor.rgb, lf, la);
}`;
// Aufruf im gezeichneten Boden (dort stehen vBw, rg, rm, rf, w, c schon): Laub über den fertigen Untergrund
export const LAUB_FARBE = `
  if (bLaubS.x > 0.5 && bLaubS.y > 0.5) { vec3 lf; float la = bLaub(w, rg, rm, rf, lf); if (la > 0.004) c = mix(c, lf, la); }
`;

export class LaubBoden {
  // daten: Weltdaten (baeume, grund, kollision.zaeune, meta), dienst: client/kartendienst.mjs
  constructor({ daten, dienst, basis }) {
    const wunsch = typeof location === 'undefined' ? null : new URLSearchParams(location.search).get('laub');
    this.stufe = wunsch === null ? (SPAREN ? 1 : 2) : Math.max(0, Math.min(2, +wunsch || 0)); this.an = this.stufe > 0 && !!dienst && !FRUEHLING && !SCHNEE;   // 24.12. im Frühling (Kertsch) liegt kein Herbstlaub
    this.dienst = dienst; this.karten = new Map(); this.offen = new Map(); this.fertig = new Map(); this.ms = 0;
    if (!this.an) return;
    dienst.setze({
      laubBaeume: laubQuelle(daten.baeume ?? [], baumArt), laubRinge: (daten.grund ?? []).filter(r => r?.length > 2),
      laubZaeune: (daten.kollision?.zaeune?.seg ?? []).map(s => [0, 0, s.x0, s.z0, s.x1, s.z1]),
    });
    const leer = (b, g, r, a) => { const t = new THREE.DataTexture(new Uint8Array([b, g, r, a]), 1, 1); t.needsUpdate = true; return t; };
    this.leerK = leer(0, 128, 128, 128);
    this.rauschen = new THREE.DataTexture(rauschKarte(), 256, 256, THREE.RGBAFormat);
    Object.assign(this.rauschen, { magFilter: THREE.LinearFilter, minFilter: THREE.LinearMipmapLinearFilter, generateMipmaps: true, wrapS: THREE.RepeatWrapping, wrapT: THREE.RepeatWrapping }); this.rauschen.needsUpdate = true;
    this.uB = { value: leer(120, 90, 40, 255) }; this.uR = { value: this.rauschen };   // bis das Bild da ist: kein Blatt (Pegel 255)
    this.laden = bildLaden(TEXTUREN + 'laub_c.webp').then(bild => {
      const t = new THREE.Texture(bild); t.flipY = false; t.colorSpace = THREE.SRGBColorSpace; t.wrapS = t.wrapT = THREE.RepeatWrapping; t.magFilter = THREE.LinearFilter;
      t.minFilter = THREE.LinearMipmapLinearFilter; t.generateMipmaps = true; t.anisotropy = 4; t.needsUpdate = true; this.uB.value = t;
    }).catch(e => { console.warn('Laubtextur fehlt:', e.message); this.stufe = Math.min(this.stufe, 1); for (const k of this.karten.values()) k.u.bLaubS.value.x = Math.min(k.u.bLaubS.value.x, 1); });
  }
  // Uniforms einer Kachel (gemeinsam für Luftbild- und gezeichneten Boden); die Karte füllt sich, sobald sie gerechnet ist
  uniformen(k, nah = false) {
    let e = this.karten.get(k);
    if (!e) this.karten.set(k, e = { tex: null, u: { bLaubK: { value: this.leerK }, bOrtL: { value: new THREE.Vector3(0, 0, 1) }, bLaubS: { value: new THREE.Vector2(0, 0) }, bLaubB: this.uB, bRauschen: this.uR } });
    const r = this.fertig.get(k); if (r) { this.fertig.delete(k); this.setzen(e, r); }
    this.stufeSetzen(e, nah); return e.u;
  }
  stufeSetzen(e, nah) { e.nah = nah; e.u.bLaubS.value.x = e.tex ? (nah || this.stufe < 2 ? this.stufe : 1.25) : 0; }
  // wird mit der Kachel geholt (vor dem Bau), damit sie nicht erst kahl erscheint
  vor(t) {
    if (!this.an || this.karten.get(t.k)?.tex || this.fertig.has(t.k)) return null;
    if (this.offen.has(t.k)) return this.offen.get(t.k);
    const p = this.dienst.rechnen('laub', t, 0).then(r => {
      if (this.offen.get(t.k) !== p) return;   // Kachel inzwischen entladen
      this.offen.delete(t.k); const e = this.karten.get(t.k); if (e) this.setzen(e, r); else this.fertig.set(t.k, r);
    }).catch(f => { this.offen.delete(t.k); console.warn('Laubkarte:', f.message); });
    this.offen.set(t.k, p); return p;
  }
  setzen(e, r) {
    const t = new THREE.DataTexture(r.daten, r.fenster.n, r.fenster.n, THREE.RGBAFormat);
    Object.assign(t, { magFilter: THREE.LinearFilter, minFilter: THREE.LinearMipmapLinearFilter, generateMipmaps: true, wrapS: THREE.ClampToEdgeWrapping, wrapT: THREE.ClampToEdgeWrapping }); t.needsUpdate = true;
    e.tex = t; e.u.bLaubK.value = t; e.u.bOrtL.value.set(r.fenster.x0, r.fenster.z0, 1 / (r.fenster.n * r.fenster.px)); e.u.bLaubS.value.y = 1; this.stufeSetzen(e, e.nah);
  }
  nah(k, an) { const e = this.karten.get(k); if (e) this.stufeSetzen(e, an); }
  weg(k) { this.offen.delete(k); this.fertig.delete(k); const e = this.karten.get(k); if (!e) return; this.karten.delete(k); e.tex?.dispose(); }
  // Luftbild-Material einer Kachel um das Laub ergänzen (die Kachelkarte kommt später in dieselben Uniforms)
  luftAnwenden(mat, t) {
    if (!this.an) return mat;
    const u = this.uniformen(t.k), alt = mat.onBeforeCompile, key = mat.customProgramCacheKey;
    mat.onBeforeCompile = (sh, r) => {
      alt?.call(mat, sh, r); for (const n of ['bLaubK', 'bLaubB', 'bOrtL', 'bLaubS', 'bRauschen']) sh.uniforms[n] = u[n];
      sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nvarying vec2 vBw;').replace('#include <begin_vertex>', '#include <begin_vertex>\n vBw = (modelMatrix * vec4(transformed, 1.0)).xz;');
      sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\n' + LUFT_DEKL).replace('#include <map_fragment>', '#include <map_fragment>\n' + LUFT_CODE);
    };
    mat.customProgramCacheKey = () => (key ? key.call(mat) : '') + '|laub';
    mat.needsUpdate = true; return mat;
  }
}

// Licht bei Nacht (P4), Darstellung: leuchtende Fenster, Straßenlaternen (laternen.mjs) und ihr Schein (Auswahl und Lichtkarte: gemeinsam/nachtlicht.mjs,
// Beleuchtung aller Materialien: nachtshader.mjs). Im Spiel ändern sich nur Zahlen, Attribute und
// Texturinhalte – kein Neuübersetzen der Shader, die Zahl der Lichter bleibt gleich.
// Seit 0.36.0 ist die Lichtkarte ein Fenster aus höchstens 3 × 3 Weltkacheln um den Betrachter (bis 750 m Kartenbreite = die ganze Welt): je Kachel einmal
// im Hintergrund gerechnet (client/kartendienst.mjs) und zusammengesetzt, wenn der Betrachter in eine andere Kachel kommt.
import * as THREE from 'three';
import { schnittAnwenden } from './innenschnitt.mjs';
import { fensterHaeuser, fensterPlan, fensterQuellen, zugangQuellen, KACHEL_N, lichtCfg, nachtFaktor, flackern } from '../gemeinsam/nachtlicht.mjs';
import { Kartendienst } from './kartendienst.mjs';
import { kachelListe, kachelZahl, abstandKachel } from '../gemeinsam/kacheln.mjs';
import { nlKarte, nlBoden, nlU, nlU2, nlMitte, nlFeuerAn, texturSetzen } from './nachtshader.mjs';
import { laternenOrte, laternenZustand, laternenQuellen, walzt, ueberfaehrt, umknicken, MAST_HOEHE, ARM } from '../gemeinsam/laternen.mjs';
import { Laternen } from './laternen.mjs';
import { rahmen } from '../gemeinsam/karte.mjs';
import { ZIMMER_GLSL, SCHEIBE_B, SCHEIBE_H, TAG_HELL, fensterStufeU, durchSchreiben, mengeGleich } from './fensterzimmer.mjs';

const FENSTER_HELL = 1.5;   // Leuchtstärke der Scheiben (linear)
const SCHEIN = 3;           // Stärke des Lichts aus der Karte auf Boden, Wänden und Figuren
export const FENSTER_KACHELN = 4, WECHSEL_AB = 25;   // Kacheln je Seite der Lichtkarte (0.37.0: 4 statt 3, das Fenster ist um den Betrachter zentriert → Schein bis ~345 m); m: so weit hinter der Mittelkachel wandert das Fenster mit
const BODEN_N = KACHEL_N / 2;
// gemeinsame Uniforms: x = Anteil Kunstlicht (0 Tag … 1 Nacht), z = Zeit (s) fürs Flackern
export const fensterU = { value: new THREE.Vector2(0, 0) };   // x = Anteil, y = Zeit

// Glas der Außenfenster (client/haeuser.mjs) um das Leuchten ergänzen; nur die Außenseite leuchtet, von innen sieht man (seit 0.76.0) hinaus
export function fensterMaterial(mat) {
  mat.onBeforeCompile = sh => {
    sh.uniforms.nlFe = fensterU; sh.uniforms.nlSt = fensterStufeU;
    // 0.99.0: aDurch (0 Schein-Zimmer, 1 echtes Innere sichtbar); vRd = Strahl Kamera → Scheibenpunkt im Fenster-Raum (x Breite, y Höhe, z nach außen), vFg = Scheibengröße (m) und Saat je Fenster
    sh.vertexShader = 'attribute vec4 aLicht; attribute vec2 aArt; attribute float aKap; attribute float aDurch; varying vec4 vLicht; varying vec2 vArt; varying vec2 vGuv; varying float vKap; varying float vDu; varying vec3 vRd; varying vec3 vFg;\n' +
      sh.vertexShader.replace('#include <begin_vertex>', `#include <begin_vertex>
 vLicht = aLicht; vArt = aArt; vGuv = uv; vKap = aKap; vDu = aDurch;
 { mat4 mi = modelMatrix * instanceMatrix; vec3 ex = mi[0].xyz, ey = mi[1].xyz, ez = normalize(mi[2].xyz); float sw = length(ex), sh2 = length(ey); ex /= sw; ey /= sh2;
   vec3 rd = (mi * vec4(transformed, 1.0)).xyz - cameraPosition; vRd = vec3(dot(rd, ex), dot(rd, ey), dot(rd, ez));
   vFg = vec3(sw * ${SCHEIBE_B.toFixed(3)}, sh2 * ${SCHEIBE_H.toFixed(3)}, fract(sin(dot(mi[3].xyz, vec3(12.9898, 78.233, 37.719))) * 43758.5453)); }`);
    sh.fragmentShader = 'uniform vec2 nlFe; uniform float nlSt; varying vec4 vLicht; varying vec2 vArt; varying vec2 vGuv; varying float vKap; varying float vDu; varying vec3 vRd; varying vec3 vFg;\n' + ZIMMER_GLSL + '\n' +
      sh.fragmentShader.replace('#include <emissivemap_fragment>', `#include <emissivemap_fragment>
      float lochA = 0.0;
      bool hell = nlFe.x > 0.001 && vLicht.r + vLicht.g + vLicht.b > 0.0;
      float nv = clamp(dot(normal, normalize(vViewPosition)), 0.0, 1.0), fres = 0.05 + 0.95 * pow(1.0 - nv, 5.0);   // Schlick: streifend fast nur Spiegelung
      if (gl_FrontFacing && nlSt > 0.5 && vArt.y < 0.5) {
        float staub = fzStaub(vGuv, vFg.z);
        if (vDu < 0.5) {   // Schein-Zimmer hinter der Scheibe (Interior Mapping)
          float dist = length(vRd), fern = smoothstep(16.0, 55.0, dist), tag = max(1.0 - nlFe.x, 0.0) + 0.004;
          vec3 alb; float sT, sL;
          fzZimmer(vGuv, vRd, vFg.xy, vFg.z, fern, nlSt > 1.5, alb, sT, sL);
          vec3 lampe = hell ? vLicht.rgb * nlFe.x * nlFlackern(nlFe.y, vLicht.a) : vec3(0.0);
          vec3 innen = alb * (sT * tag * ${TAG_HELL.toFixed(2)} + sL * 1.15 * lampe);
          if (nlSt > 1.5) { vec4 vh = fzVorhang(vGuv, vFg.z, fern); innen = mix(innen, vh.rgb * (tag * ${TAG_HELL.toFixed(2)} * 0.9 + 1.2 * lampe), vh.a); }
          totalEmissiveRadiance += innen * (1.0 - fres) * (1.0 - 0.5 * staub);
          diffuseColor.rgb = vec3(0.01, 0.014, 0.02) + staub * vec3(0.08, 0.078, 0.075); metalnessFactor = 0.0; roughnessFactor = mix(roughnessFactor, 0.55, staub);
        } else {   // begehbares Haus in der Nähe: durchsichtig, Spiegelung nach Fresnel und etwas Staub. 12.12. Gregor: am Tag ist es drinnen dunkel und man sieht
          // kaum hinein (Spiegelung) → Scheibe tagsüber dunkel getönt und deckender, nachts (Zimmerlicht) fast klar
          float nacht = clamp(nlFe.x, 0.0, 1.0);
          diffuseColor.rgb = vec3(0.012, 0.016, 0.022) + staub * vec3(0.09, 0.088, 0.085); metalnessFactor = 0.0; roughnessFactor = mix(roughnessFactor, 0.55, staub);
          diffuseColor.a = clamp(mix(0.72, 0.2, nacht) + 0.8 * fres + 0.55 * staub, 0.0, 1.0);
        }
        {   // 12.12. heile Scheibe: schwacher schräger Glanzstreifen am Tag – so erkennt man auf einen Blick, wo noch Glas ist (zersprungen: unten Loch/Risse)
          float q = vGuv.x * 0.8 + vGuv.y + vFg.z * 0.7, band = smoothstep(0.09, 0.0, abs(fract(q * 0.5) - 0.62)) + 0.5 * smoothstep(0.04, 0.0, abs(fract(q * 0.5) - 0.74));
          float glanz = band * (1.0 - clamp(nlFe.x, 0.0, 1.0)) * (1.0 - 0.6 * staub);
          totalEmissiveRadiance += vec3(0.07, 0.075, 0.08) * glanz; diffuseColor.a = min(1.0, diffuseColor.a + 0.25 * glanz);
        }
      } else if (hell && vArt.y > 0.5 && gl_FrontFacing) {   // verbarrikadiert: nur Ritzen (alt)
        float s = vArt.x; vec2 u = vGuv;
        float m = 0.9 * step(abs(fract(u.y * 3.0 + s) - 0.5), 0.045) * smoothstep(0.0, 0.25, u.x + fract(s * 5.0) * 0.5) + 0.015;
        totalEmissiveRadiance += vLicht.rgb * max(m, 0.0) * nlFe.x * nlFlackern(nlFe.y, vLicht.a);
        diffuseColor.rgb *= 1.0 - 0.85 * nlFe.x;
      } else if (hell && gl_FrontFacing) {   // Stufe 0 (aus): wie bisher – Lampe, Vorhänge, Rollo als Muster auf der Scheibe
        float s = vArt.x; vec2 u = vGuv;
        float m = 1.05 - 0.6 * distance(u, vec2(0.3 + 0.4 * fract(s * 7.0), 0.72));
        if (fract(s * 13.0) < 0.55) m *= 1.0 - 0.55 * smoothstep(0.24, 0.34, abs(u.x - 0.5) + 0.02 * sin(u.y * 21.0));
        if (fract(s * 29.0) < 0.3 && u.y > 0.35 + 0.4 * fract(s * 3.0)) m *= 0.28 + 0.14 * step(0.5, fract(u.y * 22.0));
        m *= 1.0 - 0.35 * step(u.y, 0.12 + 0.2 * fract(s * 17.0));
        totalEmissiveRadiance += vLicht.rgb * max(m, 0.0) * nlFe.x * nlFlackern(nlFe.y, vLicht.a);
        diffuseColor.rgb *= 1.0 - 0.85 * nlFe.x;
      }
      if (vKap > 0.5) {   // 0.74.0 zersprungene Scheibe (client/kriegsschaden.mjs): zackiges Loch ins dunkle Zimmer, Risse im Rest; 2 = fast ganz heraus
        float s = fract(vKap * 13.37 + vArt.x * 7.13);   // Saat: Nachkommastellen von kaputt
        vec2 c = vec2(0.32 + 0.36 * fract(s * 11.0), 0.3 + 0.4 * fract(s * 5.0)), dv = vGuv - c;
        float a = atan(dv.y, dv.x), zack = fract(sin(floor(a * 2.6 + s * 40.0) * 43758.5453) * 1.7);
        float r = (vKap > 2.5 ? 9.0 : vKap > 1.5 ? 0.62 : 0.16 + 0.24 * fract(s * 3.0)) + 0.2 * zack + 0.05 * sin(a * 23.0 + s * 9.0);   // 3 = ganz heraus (Schuss von innen)
        float d = length(dv * vec2(1.0, 0.85)), loch = 1.0 - smoothstep(r - 0.006, r + 0.006, d);
        if (vKap > 2.5) {   // Paket 3: ganz heraus – nur zackige Glasfransen am Rahmen
          float e = min(min(vGuv.x, 1.0 - vGuv.x), min(vGuv.y, 1.0 - vGuv.y)), u = vGuv.x + vGuv.y * 1.7;
          float fr = fract(sin(floor(u * 14.0 + s * 30.0) * 78.233) * 43758.5453), sp = abs(fract(u * 14.0) - 0.5) * 2.0;
          loch = step(0.012 + 0.09 * fr * fr * (1.0 - sp), e);
        }
        float riss = (1.0 - loch) * step(0.972, fract(a * 1.75 + s * 9.0)) * step(d, r + 0.35);
        if (vDu > 0.5 && loch > 0.5) discard;   // 0.99.0 begehbares Haus in der Nähe: durch das Loch sieht man ins echte Zimmer
        diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.55, 0.56, 0.58), riss * 0.7);
        diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.012, 0.011, 0.01), loch);
        totalEmissiveRadiance *= 1.0 - loch; lochA = loch;
        roughnessFactor = mix(roughnessFactor, 1.0, loch); metalnessFactor = mix(metalnessFactor, 0.0, loch);
      }
      if (!gl_FrontFacing) {   // 0.76.0 von innen: man sieht hinaus (leicht spiegelnd); das Loch einer zersprungenen Scheibe ist ganz offen
        if (lochA > 0.5) discard;
        diffuseColor.rgb = vec3(0.12, 0.13, 0.15); diffuseColor.a = vArt.y > 0.5 ? 1.0 : 0.12; totalEmissiveRadiance = vec3(0.0);   // Paket 3: dunkler, das Zimmerlicht hellt die Scheibe nicht mehr auf (blendete)
      }`);
  };
  mat.customProgramCacheKey0 = () => 'fensterlicht5'; mat.transparent = true;   // vorn deckend (alpha 1), von innen durchsichtig
  return schnittAnwenden(mat, true);
}

export class NachtLicht {
  // haus: Ergebnis von baueHaeuser (fenster, licht, art, spiegel); daten: Weltdaten (meta, grund, innen, gelaende, strassen, autos, baeume);
  // ort: wo der Betrachter beim Start steht { x, z }; dienst: client/kartendienst.mjs. `fertig` löst sich, wenn die erste Lichtkarte steht
  constructor({ haus, daten, scene = null, ort = { x: 0, z: 0 }, dienst = new Kartendienst() }) {
    this.haus = haus; this.daten = daten; this.scene = scene; this.faktor = 0; this.cfg = lichtCfg(); this.dienst = dienst; this.stufeNr = 0; this.fensterStufe = fensterStufeU.value; this.durchMenge = new Set();
    dienst.setze({ ringe: daten.grund });
    this.hausVon = fensterHaeuser(haus.fenster, daten.grund);
    const innen = daten.innen; this.zustand = new Map();
    for (const h of innen?.haeuser ?? []) this.zustand.set(h.nr, h.plan.halle === true ? 'lager' : h.plan.zustand);
    for (const h of daten.innenKacheln?.index.haeuser ?? []) this.zustand.set(h[0], h[4] ? 'lager' : h[5]);   // 0.37.0: Zustand aller begehbaren Häuser steht im Index (die Pläne kommen später)
    this.vonHaus = new Map(); this.hausVon.forEach((k, i) => { let l = this.vonHaus.get(k); if (!l) this.vonHaus.set(k, l = []); l.push(i); });
    const meta = daten.meta; this.meta = meta; this.halb = meta.groesse / 2; this.R = rahmen(meta); this.n = kachelZahl(meta); this.k = Math.min(FENSTER_KACHELN, this.n); this.kacheln = kachelListe(meta);
    const h = daten.gelaende.hoehe; let min = 1e9, max = -1e9; for (let i = 0; i < h.length; i++) { if (h[i] < min) min = h[i]; if (h[i] > max) max = h[i]; }
    this.hmin = min; this.hspanne = Math.max(0.01, max - min); nlU2.set(min, this.hspanne); nlU.y = 1 / (this.k * meta.kachel);
    this.teile = new Map(); this.arbeit = null; this.stand = this.fensterBei(ort.x, ort.z); this.fertig = null;
    const orte = laternenOrte({ strassen: daten.strassen, ringe: daten.grund, autos: daten.autos, baeume: daten.baeume, halb: this.R }).filter(o => !daten.kollision?.torFrei?.imStreifen(o.x, o.z, 0.3));   // Garagentore: 5 m frei
    this.laternen = scene ? new Laternen(scene, orte, daten.gelaende, meta) : null; this.orte = orte;
    this.setzen();
  }
  // Fenster (Südwestkachel i0, j0) zum Ort: der Betrachter möglichst in der Mitte (auf halbe Kacheln genau), am Kartenrand angeschoben
  fensterBei(x, z) {
    const { n, k, R } = this, ka = this.meta.kachel, klemme = (v, m) => Math.max(0, Math.min(m, v));
    return { i0: klemme(Math.round((x - R.xw) / ka - k / 2), n - k), j0: klemme(Math.round((R.zs - z) / ka - k / 2), n - k) };
  }
  // Mitte des Fensters (Weltmeter)
  fensterMitte({ i0, j0 }) { const ka = this.meta.kachel; return { x: this.R.xw + (i0 + this.k / 2) * ka, z: this.R.zs - (j0 + this.k / 2) * ka }; }
  // Quellen des Lichtscheins: Fenster und Laternen
  quellen() { return [...fensterQuellen(this.haus.fenster, this.plan), ...zugangQuellen(this.daten.innen), ...laternenQuellen(this.zustaende)]; }
  // Licht (im Hintergrund) und Geländehöhe einer Kachel
  async kachelRechnen(t, nr) {
    const licht = await this.dienst.rechnen('licht', t);
    if (nr !== this.stufeNr) return;   // inzwischen andere Einstellungen
    const M = BODEN_N, hoehe = new Uint8Array(M * M), px = t.ka / M;
    for (let j = 0; j < M; j++) for (let i = 0; i < M; i++) hoehe[j * M + i] = Math.round((this.daten.gelaende.terrainAn(t.x0 + (i + 0.5) * px, t.z0 + (j + 0.5) * px) - this.hmin) / this.hspanne * 255);
    this.teile.set(t.k, { karte: licht.karte, phasen: licht.phasen, hoehe });
  }
  fensterKacheln({ i0, j0 }) { const aus = []; for (let i = i0; i < i0 + this.k; i++) for (let j = j0; j < j0 + this.k; j++) aus.push(this.kacheln[i * this.n + j]); return aus; }
  // Kacheln des Fensters zu den beiden Texturen zusammensetzen (Zeile 0 = Nord)
  zusammensetzen(wunsch) {
    const { k } = this, ka = this.meta.kachel, N = k * KACHEL_N, M = k * BODEN_N;
    const alt = this.karte?.N === N ? this.karte : null, karte = alt?.karte ?? new Uint8Array(N * N * 4), phasen = alt?.phasen ?? new Uint8Array(M * M), boden = alt ? this.boden : new Uint8Array(M * M * 4);
    for (const t of this.fensterKacheln(wunsch)) {
      const e = this.teile.get(t.k), sp = t.i - wunsch.i0, ze = wunsch.j0 + k - 1 - t.j;
      for (let j = 0; j < KACHEL_N; j++) karte.set(e.karte.subarray(j * KACHEL_N * 4, (j + 1) * KACHEL_N * 4), ((ze * KACHEL_N + j) * N + sp * KACHEL_N) * 4);
      for (let j = 0; j < BODEN_N; j++) for (let i = 0; i < BODEN_N; i++) { const q = j * BODEN_N + i, z = (ze * BODEN_N + j) * M + sp * BODEN_N + i; phasen[z] = e.phasen[q]; boden[z * 4] = e.phasen[q]; boden[z * 4 + 1] = e.hoehe[q]; }
    }
    this.stand = { i0: wunsch.i0, j0: wunsch.j0 };
    const x0 = this.R.xw + wunsch.i0 * ka, z0 = this.R.zs - (wunsch.j0 + k) * ka, breite = k * ka;
    this.boden = boden; this.karte = { karte, phasen, N, M, x0, z0, breite };
    nlMitte.set(x0 + breite / 2, z0 + breite / 2);
    texturSetzen(nlKarte, karte, N, THREE.LinearFilter); texturSetzen(nlBoden, boden, M, THREE.NearestFilter);
    // nur die Kacheln um das Fenster behalten
    for (const nr of [...this.teile.keys()]) { const t = this.kacheln[nr]; if (t.i < wunsch.i0 - 1 || t.i > wunsch.i0 + k || t.j < wunsch.j0 - 1 || t.j > wunsch.j0 + k) this.teile.delete(nr); }
  }
  // das Fenster rechnen (nur fehlende Kacheln) und zeigen; wird inzwischen ein anderes gewünscht, verfällt es
  karteBauen(wunsch = this.stand) {
    const t0 = performance.now(), nr = this.stufeNr, arbeit = this.arbeit = { wunsch };
    return (this.fertig = Promise.all(this.fensterKacheln(wunsch).filter(t => !this.teile.has(t.k)).map(t => this.kachelRechnen(t, nr))).then(() => {
      if (this.arbeit !== arbeit || nr !== this.stufeNr) return;
      this.arbeit = null; this.zusammensetzen(wunsch); this.karteMs = Math.round(performance.now() - t0);
    }).catch(e => { if (this.arbeit === arbeit) this.arbeit = null; console.warn('Lichtkarte:', e.message); }));
  }
  // jedes Bild: wandert der Betrachter in eine andere Kachel, das neue Fenster nebenher rechnen
  ort(x, z) {
    if (this.n <= this.k) return;
    const neu = this.fensterBei(x, z);
    if (this.arbeit) return;   // eine Karte wird noch gerechnet: danach wird neu entschieden
    if (neu.i0 === this.stand.i0 && neu.j0 === this.stand.j0) return;
    const m = this.fensterMitte(this.stand), lim = this.meta.kachel / 2 + WECHSEL_AB;
    if (Math.abs(x - m.x) > lim || Math.abs(z - m.z) > lim) this.karteBauen(neu);
  }
  // Einstellungen der Verwaltung (Nachricht `nachtlicht`)
  setzen(cfg) {
    if (cfg) { const c = lichtCfg(cfg); if (JSON.stringify(c) === JSON.stringify(this.cfg) && this.plan) return; this.cfg = c; }
    this.plan = fensterPlan({ fenster: this.haus.fenster, haus: this.hausVon, zustand: k => this.zustand.get(k) ?? null, boden: (x, z) => this.daten.gelaende.terrainAn(x, z), cfg: this.cfg });
    const c = new THREE.Color(), licht = this.haus.licht, art = this.haus.art;
    this.plan.forEach((f, i) => {
      if (!f) { licht.fill(0, i * 4, i * 4 + 4); art.fill(0, i * 2, i * 2 + 2); return; }
      c.setRGB(...f.rgb, THREE.SRGBColorSpace).multiplyScalar(f.stark * FENSTER_HELL);
      licht.set([c.r, c.g, c.b, f.phase], i * 4); art.set([f.same, f.ritzen ? 1 : 0], i * 2);
    });
    this.haus.lichtGeaendert();
    this.zustaende = laternenZustand(this.orte, this.cfg).map((z, i) => this.umMap?.has(i) ? umknicken(z, this.umMap.get(i)) : z).map((z, i) => this.ausSet?.has(i) ? { ...z, art: 'aus', zerschossen: true } : z); this.laternen?.setzen(this.zustaende);   // 0.99.28 umgeknickte bleiben liegen
    this.stufeNr++; this.teile.clear(); this.dienst.setze({ quellen: this.quellen() });
    this.karteBauen();
  }
  // Grafikstufe: wie weit vom Betrachter der Lichtschein berechnet wird (nur eine Zahl). Ist die Karte kleiner als die Welt, reicht er höchstens bis an ihren Rand
  stufe(s) {
    this.fensterStufe = fensterStufeU.value = s.fenster ?? 2;   // 0.99.0 Blick durch die Fenster: 2 voll, 1 nur Raumkasten (Tablet), 0 aus
    nlU.w = Math.round(Math.max(110, Math.min(this.n > this.k ? (this.k - 1) * this.meta.kachel / 2 - WECHSEL_AB - 5 : 400, s.sicht * (s.schattenTakt === 0 ? 0.45 : 0.55))));
    if (this.laternen) this.laternen.hofErlaubt = s.schattenTakt !== 0;   // niedrigste Stufen: ohne Lichthöfe
  }
  // 0.99.0 Häuser (Nummern), deren Glas durchsichtig ist, weil ihr echtes Innere gezeichnet wird (client/innenhaus.mjs); alle anderen zeigen das Schein-Zimmer
  durchsicht(menge) {
    if (mengeGleich(menge, this.durchMenge ?? new Set())) return;
    this.durchMenge = menge; durchSchreiben(this.haus.durch, this.vonHaus, menge); this.haus.lichtGeaendert();
  }
  // Der Schein gilt nur beim Zeichnen der Welt – Ego-Arme (eigene Szene) und Vorschauen haben andere Koordinaten
  vorWelt() { nlU.x = this.faktor * SCHEIN; nlFeuerAn.x = nlFeuerAn.y > 0 ? 1 : 0; }
  nachWelt() { nlU.x = 0; nlFeuerAn.x = 0; }
  // Schein an einem Ort (linear, ohne SCHEIN): [r, g, b] – für Ego-Arme und Prüfungen
  scheinAn(x, y, z, t = performance.now() / 1000) {
    const k = this.karte; if (!k || !this.faktor) return [0, 0, 0];
    const i = Math.floor((x - k.x0) / k.breite * k.N), j = Math.floor((z - k.z0) / k.breite * k.N);
    if (i < 0 || j < 0 || i >= k.N || j >= k.N) return [0, 0, 0];
    const o = (j * k.N + i) * 4, phase = k.phasen[Math.floor((j + 0.5) * k.M / k.N) * k.M + Math.floor((i + 0.5) * k.M / k.N)] / 255;
    const hoch = y - this.daten.gelaende.terrainAn(x, z), f = this.faktor * (1 - Math.min(1, Math.max(0, (hoch - 2.2) / 3.8))) * (1 - k.karte[o + 3] / 255 * (1 - flackern(t % 1000, phase)));
    return [k.karte[o] / 255 * f, k.karte[o + 1] / 255 * f, k.karte[o + 2] / 255 * f];
  }
  // Licht eines Zimmerfensters (Weltpunkt an der Außenwand von Haus k): Eintrag des Fensterplans oder null
  zimmer(k, x, y, z) {
    let best = null, bd = 1;
    for (const i of this.vonHaus.get(k) ?? []) { const f = this.haus.fenster[i], d = Math.hypot(f.x - x, f.z - z) + Math.abs(f.y - y) * 0.5; if (d < bd) { bd = d; best = i; } }
    return best === null ? null : this.plan[best];
  }
  // jedes Bild; dunkel 0..1 (szene.dunkel), t = Zeit in s, staerke = Nachtdunkelheit 0..1 (dunkle Nacht: Spiegelungen noch halb so stark)
  // 0.99.28 Fahrzeuge (client/fahrnetz.mjs alle()): Panzer, die einen Mast überfahren, knicken ihn um. Standorte in einem 8-m-Raster, nur fahrende Panzer werden geprüft
  ueberfahren(fahrzeuge) {
    if (!this.zustaende?.length) return;
    if (!this.mastRaster) { this.mastRaster = new Map(); this.orte.forEach((o, i) => { const k = Math.floor(o.x / 8) * 100003 + Math.floor(o.z / 8); (this.mastRaster.get(k) ?? this.mastRaster.set(k, []).get(k)).push(i); }); }
    let neu = false;
    for (const f of fahrzeuge) {
      if (!walzt(f.art) || Math.abs(f.v ?? 0) < 0.3) continue;
      for (let a = Math.floor(f.x / 8) - 1; a <= Math.floor(f.x / 8) + 1; a++) for (let b = Math.floor(f.z / 8) - 1; b <= Math.floor(f.z / 8) + 1; b++) for (const i of this.mastRaster.get(a * 100003 + b) ?? []) {
        const l = this.zustaende[i]; if (l.um !== undefined || !ueberfaehrt(f, l)) continue;
        const w = f.w + (f.v < 0 ? Math.PI : 0); (this.umMap ??= new Map()).set(i, w); this.zustaende[i] = umknicken(l, w); this.laternen?.umgeknickt(i); this.melde?.([[i, w]]); neu = true;
      }
    }
    if (!neu) return;
    if (this.laternen) { this.laternen.liste = this.zustaende; this.laternen.faktor = -1; }   // Farben (kaputt: dunkles Glas) beim nächsten Bild neu
    this.stufeNr++; this.teile.clear(); this.dienst.setze({ quellen: this.quellen() }); this.karteBauen();
  }
  // Laternen, deren Mast im 8-m-Raster um die Punkte liegt
  mastRasterBauen() { if (this.mastRaster) return this.mastRaster; this.mastRaster = new Map(); this.orte.forEach((o, i) => { const k = Math.floor(o.x / 8) * 100003 + Math.floor(o.z / 8); (this.mastRaster.get(k) ?? this.mastRaster.set(k, []).get(k)).push(i); }); return this.mastRaster; }
  mastenUm(x, z, r, aus) {
    const R = this.mastRasterBauen();
    for (let a = Math.floor((x - r) / 8); a <= Math.floor((x + r) / 8); a++) for (let b = Math.floor((z - r) / 8); b <= Math.floor((z + r) / 8); b++) for (const i of R.get(a * 100003 + b) ?? []) aus.add(i);
    return aus;
  }
  lampeAus(i, melden = true) {
    const l = this.zustaende[i]; if (!l || l.zerschossen) return;
    if (melden) this.melde?.([[i, null]]);
    (this.ausSet ??= new Set()).add(i); this.zustaende[i] = { ...l, art: 'aus', zerschossen: true }; this.lampenNeu = true;
    if (this.laternen) { this.laternen.liste = this.zustaende; this.laternen.faktor = -1; }
  }
  // Explosion bei (x, z): alle Lampen im Umkreis r gehen aus
  druck(x, z, r) {
    if (!this.zustaende?.length) return;
    for (const i of this.mastenUm(x, z, r + ARM, new Set())) { const l = this.zustaende[i]; if (Math.hypot(l.x - x, l.z - z) <= r) this.lampeAus(i); }
  }
  // Geschossbahn a → b: trifft sie einen Leuchtenkopf, geht die Lampe aus
  schuss(a, b) {
    if (!this.zustaende?.length || !this.laternen) return;
    const ax = a.x ?? a[0], ay = a.y ?? a[1], az = a.z ?? a[2], dx = (b.x ?? b[0]) - ax, dy = (b.y ?? b[1]) - ay, dz = (b.z ?? b[2]) - az, l2 = dx * dx + dy * dy + dz * dz;
    if (!(l2 > 0.09 && l2 < 4e5)) return;
    const n = Math.ceil(Math.sqrt(l2) / 8), ids = new Set();
    for (let k = 0; k <= n; k++) this.mastenUm(ax + dx * k / n, az + dz * k / n, 5, ids);
    for (const i of ids) {
      const l = this.zustaende[i]; if (l.um !== undefined || l.zerschossen) continue;
      const kx = l.x + l.nx * ARM, ky = this.laternen.y[i] + MAST_HOEHE - 0.12, kz = l.z + l.nz * ARM, u = Math.max(0, Math.min(1, ((kx - ax) * dx + (ky - ay) * dy + (kz - az) * dz) / l2));
      if (Math.hypot(ax + dx * u - kx, ay + dy * u - ky, az + dz * u - kz) < 0.35) this.lampeAus(i);
    }
  }
  // Stand vom Server: [[Nummer, Fallrichtung oder null (ausgeschossen)]]
  lampenStand(liste) {
    for (const [i, w] of liste) {
      const l = this.zustaende?.[i]; if (!l) continue;
      if (w === null) { this.lampeAus(i, false); continue; }
      if (l.um !== undefined) continue;
      (this.umMap ??= new Map()).set(i, w); this.zustaende[i] = umknicken(l, w); this.laternen?.umgeknickt(i); this.lampenNeu = true;
      if (this.laternen) { this.laternen.liste = this.zustaende; this.laternen.faktor = -1; }
    }
  }
  // Lichtkarte nach ausgeschossenen Lampen neu rechnen, höchstens einmal je Sekunde
  lampenSchritt() {
    const jetzt = performance.now(); if (!this.lampenNeu || this.arbeit || jetzt - (this.lampenZeit ?? -1e9) < 1000) return;
    this.lampenNeu = false; this.lampenZeit = jetzt; this.stufeNr++; this.teile.clear(); this.dienst.setze({ quellen: this.quellen() }); this.karteBauen();
  }
  aktualisieren(dunkel, t = performance.now() / 1000, staerke = 1) {
    this.lampenSchritt();
    const f = this.faktor = nachtFaktor(dunkel);
    fensterU.value.set(f, t % 1000); nlU.z = t % 1000; this.laternen?.aktualisieren(f, t % 1000);
    // Spiegelungen (der Himmel der Umgebungskarte ist ein Tageshimmel) mit der Dunkelheit dämpfen
    for (const { mat, tag, nacht } of this.haus.spiegel) mat.envMapIntensity = tag + (nacht * (1 - 0.5 * staerke) - tag) * dunkel;
  }
  statistik() { return { laternen: this.zustaende.length, brennen: this.zustaende.filter(l => l.art === 'an' || l.art === 'flackert').length, hof: !!this.laternen?.hofSichtbar(), fenster: this.plan.length, an: this.plan.filter(Boolean).length, haeuser: new Set(this.plan.filter(Boolean).map(f => f.haus)).size, faktor: this.faktor, karteMs: this.karteMs, reichweite: nlU.w }; }
}

// Kleine Effekte aus CPU-Partikeln (Ringpuffer in einem Points-Objekt, kein Nachladen): Blut bei Treffern auf Zombies, Funken/Staub bei Einschlägen.
import * as THREE from 'three';
import { BlutSpray } from './blutspray.mjs';
import { DreckSpray } from './dreckspray.mjs';

// 0.58.0 runde, weiche Teilchen statt eckiger Punkte
function rundTextur(hart, G = 32) {
  const px = new Uint8Array(G * G * 4);
  for (let y = 0; y < G; y++) for (let x = 0; x < G; x++) { const r = Math.hypot(x - (G - 1) / 2, y - (G - 1) / 2) / (G / 2); px.set([255, 255, 255, Math.round(255 * Math.max(0, Math.min(1, (1 - r) / (1 - hart))))], (y * G + x) * 4); }
  const t = new THREE.DataTexture(px, G, G); t.magFilter = t.minFilter = THREE.LinearFilter; t.needsUpdate = true; return t;
}

// 0.99.37 Gregor („Pfefferkörner“: kleine schwarze Punkte, die nach Einschlägen in der Luft stehen): jedes Teilchen blendet in seinem letzten Drittel aus statt
// schlagartig zu verschwinden, und was auf dem Schirm kleiner als PFEFFER px wird (ferne Klumpen), wird durchsichtig statt als harter Punkt stehen zu bleiben
export const PFEFFER = { aus: 0.35, px: [1.5, 5] };
function weichAusblenden(mat) {
  mat.onBeforeCompile = sh => {
    sh.vertexShader = sh.vertexShader.replace('void main() {', 'attribute float aRest; varying float vRest;\nvoid main() {')
      .replace('#include <logdepthbuf_vertex>', `vRest = smoothstep(0.0, ${PFEFFER.aus.toFixed(2)}, aRest) * smoothstep(${PFEFFER.px[0].toFixed(1)}, ${PFEFFER.px[1].toFixed(1)}, gl_PointSize); gl_PointSize = max(gl_PointSize, 2.0);\n#include <logdepthbuf_vertex>`);
    sh.fragmentShader = sh.fragmentShader.replace('void main() {', 'varying float vRest;\nvoid main() {').replace('#include <alphatest_fragment>', 'diffuseColor.a *= vRest;\n#include <alphatest_fragment>');
  };
}

export class Partikel {
  constructor(scene, n, farbe, groesse, additiv = false, hart = 0.35) {
    this.n = n; this.k = 0; this.menge = 1; this.pos = new Float32Array(n * 3).fill(-9999); this.vel = new Float32Array(n * 3); this.leben = new Float32Array(n); this.dauer = new Float32Array(n).fill(1); this.rest = new Float32Array(n);
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(this.pos, 3)); g.setAttribute('aRest', new THREE.BufferAttribute(this.rest, 1));
    const mat = new THREE.PointsMaterial({ color: farbe, size: groesse, sizeAttenuation: true, depthWrite: false, blending: additiv ? THREE.AdditiveBlending : THREE.NormalBlending, transparent: true, map: rundTextur(hart), alphaTest: 0.02 });
    weichAusblenden(mat);
    this.punkte = new THREE.Points(g, mat); this.punkte.renderOrder = 2;   // nach dem Randdunst (client/randdunst.mjs)
   
    this.punkte.frustumCulled = false; scene.add(this.punkte); this.farbe = new THREE.Color(farbe);
  }
  helligkeit(h) { this.punkte.material.color.copy(this.farbe).multiplyScalar(h); }   // Punkte haben kein Licht
  // m Partikel bei (x,y,z); Anfangsgeschwindigkeit v + Streuung `streu` (m/s) + `auf` m/s nach oben; Lebensdauer leben ± 40 %
  ausstossen(x, y, z, m, { v = [0, 0, 0], streu = 2, auf = 1.5, leben = 0.5 } = {}) {
    m = Math.max(1, Math.round(m * this.menge));   // E8: Grafikstufe dünnt die Partikel aus
    for (let i = 0; i < m; i++) {
      const k = this.k++ % this.n, w = Math.random() * Math.PI * 2, s = Math.random() * streu;
      this.pos.set([x, y, z], k * 3);
      this.vel.set([v[0] + Math.sin(w) * s, v[1] + auf * (0.4 + Math.random()), v[2] + Math.cos(w) * s], k * 3);
      this.leben[k] = this.dauer[k] = leben * (0.6 + Math.random() * 0.8); this.rest[k] = 1;
    }
  }
  aktualisieren(dt) {
    for (let k = 0; k < this.n; k++) {
      if (this.leben[k] <= 0) continue;
      this.leben[k] -= dt; const i = k * 3; this.rest[k] = Math.max(0, this.leben[k] / this.dauer[k]);
      if (this.leben[k] <= 0) { this.pos[i + 1] = -9999; continue; }
      this.vel[i + 1] -= (this.schwere ?? 9) * dt; this.pos[i] += this.vel[i] * dt; this.pos[i + 1] += this.vel[i + 1] * dt; this.pos[i + 2] += this.vel[i + 2] * dt;
    }
    this.punkte.geometry.attributes.position.needsUpdate = this.punkte.geometry.attributes.aRest.needsUpdate = true;
  }
}

// 22.12. Farben der Dreckstücke (sRGB-Hex → linear) und Mündungsdruck im Liegen: hoch = Mündung höchstens so viele m über dem Boden, vor = Abstand der Wolke vor
// der Mündung, staerke je Mündungsfeuer-Form (client/schusseffekte.mjs; glimmen = Schalldämpfer)
const farben = (...l) => l.map(h => new THREE.Color(h));
const lin = (...l) => l.map(([r, g, b]) => new THREE.Color().setRGB(r, g, b));   // linear: dieselben Werte wie im Bodenshader (client/schlammbild.mjs, client/erdwerke.mjs)
export const DRECK_FARBEN = {
  erde: lin([0.11, 0.083, 0.057], [0.15, 0.117, 0.083], [0.075, 0.056, 0.038]), walderde: lin([0.075, 0.056, 0.037], [0.1, 0.076, 0.052], [0.05, 0.037, 0.025]), erdstaub: lin([0.17, 0.138, 0.1], [0.2, 0.165, 0.122]),
  acker: lin([0.12, 0.096, 0.07], [0.085, 0.068, 0.049], [0.16, 0.132, 0.1]), ackerstaub: lin([0.15, 0.125, 0.095], [0.18, 0.152, 0.118]),
  gras: lin([0.1, 0.095, 0.045]), laub: farben(0x6b4a26, 0x8a6a35, 0x5a4326, 0x7a5a30), nadeln: farben(0x5a4a2a, 0x6e5a33),
  matsch: lin([0.045, 0.033, 0.021], [0.065, 0.048, 0.031], [0.085, 0.065, 0.045]), matschDunst: lin([0.1, 0.08, 0.058]), wasser: farben(0xb8c8cc, 0xa6b8bd), gischt: farben(0xd0dade),
  stahl: farben(0x2b2a29, 0x4a3a30, 0x5c4634, 0x1c1c1d),
  schotter: farben(0x8a857c, 0x6e6a63, 0xa39d92), splitt: farben(0x3c3c3e, 0x5a5a5c, 0x8f8d88), steinstaub: farben(0xb8b2a6, 0xaca598),
  span: farben(0xa88f6a, 0x9a8060, 0xbfa682), rinde: farben(0x4a3524, 0x3b2a1c, 0x56402c), holzstaub: farben(0xb09c7e),
};
export const MUENDUNG = { hoch: 1.15, vor: 0.5, staerke: { mg: 1.5, gewehr: 1, pistole: 0.5, glimmen: 0.35, alt: 1.6 } };

export class Effekte {
  constructor(scene) {
    this.blut = new BlutSpray(scene);   // 16.12. Sprühnebel und Tropfen (client/blutspray.mjs)
    this.funken = new Partikel(scene, 160, 0xffd27a, 0.1, true);
    this.staub = new Partikel(scene, 140, 0x8f8672, 0.26, false, 0.05);
    this.brocken = new Partikel(scene, 90, 0x3a3127, 0.24, false, 0.4);      // Trümmer bei Explosionen
    this.huelsen = new Partikel(scene, 40, 0xe0b455, 0.09, false, 0.7);      // Hülsen der Bordkanone
    this.holz = new Partikel(scene, 80, 0x9a6a38, 0.09, false, 0.8);       // 0.64.0 Splitter je Material
    this.putz = new Partikel(scene, 90, 0xd6cfc2, 0.17, false, 0.25);
    this.erde = new Partikel(scene, 320, 0x55402a, 0.13, false, 0.45);   // 0.84.0 mehr: Erdfontänen der Einschläge
    this.glas = new Partikel(scene, 160, 0xd8eef6, 0.06, false, 0.75);
    // 20.12. Gregor: „bei Treffer in Bäume soll Holz splittern, in Boden soll Dreck fliegen“ – die Splitter (9 cm, 0,7 s) sah man kaum. Dazu: helle Späne aus frischem
    // Holz, dunkle Rindenstücke, Erdklumpen und eine braune Staubwolke, die etwas stehen bleibt
    this.span = new Partikel(scene, 160, 0xd9b27a, 0.12, false, 0.9);
    this.rinde = new Partikel(scene, 80, 0x4a3524, 0.1, false, 0.85);
    this.klumpen = new Partikel(scene, 160, 0x3e2e1e, 0.11, false, 0.85);
    this.erdstaub = new Partikel(scene, 90, 0x6e5a42, 0.75, false, 0.03); this.erdstaub.punkte.material.opacity = 0.55; this.erdstaub.schwere = 0.4;   // Wolke schwebt   // 0.83.0 Glassplitter zerschossener Fenster
    this.wasser = new Partikel(scene, 240, 0xbfe3f5, 0.16, false, 0.5);   // 0.97.0 Löschwasser der Feuerwehr (client/hinterlandklient.mjs)
    this.dreck = new DreckSpray(scene);   // 22.12. Stücke mit Form statt Punkte (client/dreckspray.mjs)
    this.auswurf = new DreckSpray(scene, 3600);   // 23.12. Erde der Explosionen: eigener Vorrat, damit Trommelfeuer die Einschüsse nicht verdrängt
    this.grasTon = null;   // (x, z) => [r, g, b] linear: Farbe des Grases an dieser Stelle (client/wirkungen.mjs)
    this.untergrund = null; this.hoehe = null;   // (x, z) => 'gras' | 'schlamm' | 'wasser' | 'schotter' | 'asphalt' | 'beton' | 'wald' | 'holz', (x, z) => Bodenhöhe (client/wirkungen.mjs)
    this.material = null;   // (p, art) => 'holz' | 'stein' | 'erde' | 'putz' | 'blech' (client/wirkungen.mjs)
  }
  get alle() { return [this.blut, this.dreck, this.auswurf, this.funken, this.staub, this.brocken, this.huelsen, this.holz, this.span, this.rinde, this.klumpen, this.erdstaub, this.putz, this.erde, this.glas, this.wasser]; }
  set menge(f) { for (const p of this.alle) p.menge = f; }
  helligkeit(h) { for (const p of this.alle) if (p !== this.funken) p.helligkeit(h); }   // Funken leuchten selbst
  // Blut bei (x, y, z), Richtung (rx, rz) vom Schützen weg, boden: Höhe des Bodens dort; tot = größer, kopf = noch mehr
  spritzen(x, y, z, tot = false, kopf = false, rx = 0, rz = 1, boden = y - 1.2) { this.blut.treffer(x, y, z, rx, rz, boden, kopf ? 3 : tot ? 2 : 1); }
  // Einschlag an Wand/Baum/Boden, entgegen der Schussrichtung d; art ('wand' | 'baum' | 'boden') bestimmt mit dem Ort das Material
  // wand (22.12.): getroffene Hauswand { p, n, stoff, farbe, bruch } aus client/einschuesse.mjs wandTreffer
  einschlag(p, d, boden = false, art = null, wand = null) {
    if (wand) return void this.wandEinschlag(wand, d);
    const v = boden ? [0, 0, 0] : [-d[0] * 1.5, 0.3, -d[2] * 1.5], m = (art && this.material?.(p, art)) || 'stein', halb = [v[0] * 0.4, 0, v[2] * 0.4];
    const funken = n => this.funken.ausstossen(p[0], p[1], p[2], n, { v, streu: 1.6, auf: 1.2, leben: 0.25 });
    const wolke = (sys, n, o = {}) => sys.ausstossen(p[0], p[1], p[2], n, { v: halb, streu: 0.7, auf: 0.5, leben: 0.6, ...o });
    if (m === 'blech') { funken(18); wolke(this.funken, 4, { streu: 3.5, leben: 0.4 }); }
    else if (m === 'holz') this.holzTreffer(p, d);
    else if (m === 'erde' || (m === 'stein' && boden)) this.bodenTreffer(p, d, m);
    else if (m === 'putz') { wolke(this.putz, 9, { streu: 0.9 }); wolke(this.brocken, 3, { v, streu: 1.2, auf: 1 }); funken(2); }
    else { funken(boden ? 5 : 9); wolke(this.staub, 5); }
  }
  // 22.12. Gregor: „verbessere noch die Schussereignisse an den Hauswänden“ – statt weißer runder Punkte: ein Staubstoß in Wandfarbe schräg aus der Wand, der abbremst und
  // stehen bleibt, Bröckchen und Schollen, die an der Wand herunterfallen, rieselnder Staub; Funken nur an Blech, Beton und Klinker, Späne an Holz.
  wandEinschlag({ p, n, stoff, farbe, bruch }, d) {
    const l = Math.hypot(d[0], d[1], d[2]) || 1, u = d.map(q => q / l), dn = u[0] * n[0] + u[1] * n[1] + u[2] * n[2], ab = u.map((q, i) => q - 2 * dn * n[i]);   // abgeprallte Richtung
    const vor = n.map((q, i) => q + ab[i] * 0.45), q = p.map((v, i) => v + n[i] * 0.03), D = this.dreck, F = this._wf ??= Array.from({ length: 6 }, () => new THREE.Color());
    const k = this.auge?.(), weit = k ? Math.hypot(k.x - p[0], k.y - p[1], k.z - p[2]) : 0, nah = weit < 45, boden = this.hoehe?.(p[0] + n[0], p[2] + n[2], p[1]) ?? p[1] - 1.5;
    const mal = (i, c, f, w = 0) => F[i].setRGB(...c.map(v => v * f * (1 - w) + 0.5 * w)), stueck = [mal(0, bruch, 1), mal(1, bruch, 0.65), mal(2, farbe, 0.9)], staub = [mal(3, bruch, 0.85, 0.12), mal(4, farbe, 0.75, 0.16)];
    const wurf = (n2, typ, o) => D.wurf(q, n2, typ, { dir: vor, boden, ...o }), funken = m => { F[5].setRGB(5.5, 2.9, 0.95); wurf(m, 'funke', { streu: 0.75, v0: 8, gr: 0.006, farben: [F[5]], leben: 0.28 }); };
    if (stoff === 'blech') { funken(nah ? 16 : 5); wurf(1, 'schleier', { streu: 0.3, v0: 1.6, gr: 0.14, farben: staub, leben: 0.8, deck: 0.35 }); return; }
    if (stoff === 'holz') {
      if (nah) { wurf(9, 'span', { streu: 0.65, v0: 3.4, gr: 0.035, farben: DRECK_FARBEN.span, leben: 1.3 }); wurf(5, 'klumpen', { dir: [vor[0], -0.3, vor[2]], streu: 0.5, v0: 1.5, gr: 0.014, farben: stueck, leben: 1.4 }); }
      wurf(2, 'schleier', { streu: 0.3, v0: 2, gr: nah ? 0.18 : 0.3, farben: DRECK_FARBEN.holzstaub, leben: 1.3, deck: 0.45 }); return;
    }
    const putz = stoff === 'putz';
    wurf(nah ? 4 : 2, 'schleier', { streu: 0.28, v0: putz ? 5.2 : 4.4, gr: nah ? 0.17 : 0.3, farben: staub, leben: 1.1, deck: 0.7 });          // Stoß aus der Wand
    wurf(2, 'schleier', { streu: 0.8, v0: 1.1, gr: nah ? 0.24 : 0.36, farben: staub, leben: 2.4, deck: putz ? 0.42 : 0.3 });                     // bleibt vor der Wand stehen
    if (!putz) funken(stoff === 'stein' ? 6 : 3);
    if (!nah) return;
    wurf(12, 'stein', { streu: 0.6, v0: 4.2, gr: 0.011, farben: stueck, leben: 1.5 });
    wurf(4, 'klumpen', { dir: [n[0] * 0.6, 0.15, n[2] * 0.6], streu: 0.5, v0: 1.7, gr: 0.026, farben: stueck, leben: 1.9 });
    if (Math.abs(n[1]) < 0.6) wurf(2, 'schleier', { dir: [n[0] * 0.12, -1, n[2] * 0.12], streu: 0.12, v0: 1.5, gr: 0.11, farben: staub, leben: 1.5, deck: 0.5 });   // rieselt an der Wand herab
  }
  // 22.12. Gregor: Einschlag im Boden je Untergrund. Bei flachem Schuss (liegend) reißt die Kugel den Dreck nach vorn hoch (Hahnenschwanz), bei steilem eher rundum.
  // Halmfarben an dieser Stelle: Grundton, trockener (Stroh) und dunkler (Halmfuß)
  halmFarben(x, z) {
    const c = this.grasTon?.(x, z); if (!c) return DRECK_FARBEN.gras; const f = this._halme ??= [0, 1, 2, 3].map(() => new THREE.Color());
    [[2.1, 2.05, 1.8], [2.9, 2.5, 1.7], [1.5, 1.5, 1.3], [2.4, 2.3, 1.7]].forEach((k, i) => f[i].setRGB(c[0] * k[0], c[1] * k[1], c[2] * k[2])); return f;
  }
  bodenTreffer(p, d, m) {
    const u = this.untergrund?.(p[0], p[2], p[1]) ?? (m === 'stein' ? 'beton' : 'gras'), y = p[1] + 0.02, l = Math.hypot(d[0], d[2]), flach = l > 0.01 ? Math.min(1, l / (Math.abs(d[1]) + l) * 1.25) : 0;
    const vor = l > 0.01 ? [d[0] / l * 0.6 * flach, 1, d[2] / l * 0.6 * flach] : [0, 1, 0], q = [p[0], y, p[2]], D = this.dreck, F = DRECK_FARBEN;
    const wurf = (n, typ, o) => D.wurf(q, n, typ, { dir: vor, boden: y - 0.02, ...o });
    if (u === 'wasser') {
      wurf(22, 'tropfen', { streu: 0.22, v0: 5.5, gr: 0.022, farben: F.wasser, leben: 1.2, deck: 0.8 });
      wurf(3, 'schleier', { streu: 0.2, v0: 4, gr: 0.3, farben: F.gischt, leben: 1.1, deck: 0.5 });
    } else if (u === 'schlamm') {   // nasser Matsch: dunkle, glänzende Spritzer, fallen schnell, kaum Staub
      wurf(24, 'tropfen', { streu: 0.4, v0: 3.2, gr: 0.012, farben: F.matsch, leben: 1.0 });
      wurf(8, 'klumpen', { streu: 0.45, v0: 2.6, gr: 0.03, farben: F.matsch, leben: 1.6 });
      wurf(2, 'schleier', { streu: 0.3, v0: 2, gr: 0.24, farben: F.matschDunst, leben: 1.4, deck: 0.4 });
    } else if (u === 'schotter' || u === 'asphalt' || u === 'beton') {   // Steinchen, grauer Staub, Funken
      const hart = u !== 'schotter';
      wurf(hart ? 8 : 12, 'stein', { streu: 0.45, v0: hart ? 5.5 : 4.5, gr: hart ? 0.016 : 0.026, farben: hart ? F.splitt : F.schotter, leben: 1.4 });
      wurf(hart ? 3 : 4, 'schleier', { streu: 0.3, v0: 3, gr: hart ? 0.3 : 0.38, farben: F.steinstaub, leben: 2.2, deck: 0.75 });
      this.funken.ausstossen(p[0], y, p[2], hart ? 5 : 2, { v: [vor[0] * 2, 0, vor[2] * 2], streu: 1.4, auf: 1, leben: 0.2 });
    } else if (u === 'acker') {   // 22.12. aufgewühlter, eher trockener Boden: Schollen und Krümel, etwas Staub – kein Gras, kein Laub
      wurf(16, 'klumpen', { streu: 0.45, v0: 3.4, gr: 0.034, farben: F.acker, leben: 1.6 });
      wurf(20, 'klumpen', { streu: 0.6, v0: 4.2, gr: 0.013, farben: F.acker, leben: 1.2 });
      wurf(3, 'schleier', { streu: 0.25, v0: 3.2, gr: 0.34, farben: F.ackerstaub, leben: 2.2, deck: 0.6 });
      wurf(2, 'schleier', { dir: [vor[0], 0.25, vor[2]], streu: 0.6, v0: 1.4, gr: 0.3, farben: F.ackerstaub, leben: 1.8, deck: 0.45 });
    } else {   // Wiese und Wald: Erde fliegt, Klumpen fallen zurück, Halme bzw. Laub wirbeln und sinken langsam, brauner Schleier steht kurz
      const wald = u === 'wald';
      wurf(14, 'klumpen', { streu: 0.45, v0: 3.4, gr: 0.032, farben: wald ? F.walderde : F.erde, leben: 1.6 });
      wurf(10, 'klumpen', { streu: 0.6, v0: 4.2, gr: 0.014, farben: wald ? F.walderde : F.erde, leben: 1.2 });
      if (wald) { wurf(7, 'blatt', { streu: 0.7, v0: 3, gr: 0.045, farben: F.laub, leben: 2.4 }); wurf(4, 'halm', { streu: 0.7, v0: 3, gr: 0.035, farben: F.nadeln, leben: 2 }); }
      else { const G = this.halmFarben(q[0], q[2]); wurf(36, 'halm', { streu: 0.7, v0: 7.5, gr: 0.095, farben: G, leben: 2.4 }); wurf(20, 'halm', { streu: 0.9, v0: 5, gr: 0.055, farben: G, leben: 2.2 }); wurf(2, 'bueschel', { streu: 0.55, v0: 3.6, gr: 0.11, farben: G, leben: 2 }); }
      wurf(3, 'schleier', { streu: 0.25, v0: 3.2, gr: 0.34, farben: F.erdstaub, leben: 2.2, deck: 0.6 });
      wurf(2, 'schleier', { dir: [vor[0], 0.25, vor[2]], streu: 0.6, v0: 1.4, gr: 0.3, farben: F.erdstaub, leben: 1.8, deck: 0.45 });
    }
  }
  // 23.12. Gregor („ist das auch für Dreck bei einer Artillerieexplosion nutzbar“): Erdfontäne je Untergrund statt runder brauner Punkte. s: 0 Handgranate, 1–3 Stärke
  // des Einschlags; Höhe ≈ 5 / 10 / 20 / 35 m. Erdstrahlen schießen hoch und zerbröseln, Klumpen regnen verstreut herab, Staub bleibt stehen.
  erdfontaene(p, boden, s, u = 'gras') {
    const k = this.auge?.(), weit = k ? Math.hypot(k.x - p[0], k.z - p[2]) : 0, nah = weit < 70 ? 1 : weit < 140 ? 0.4 : 0, F = DRECK_FARBEN, q = [p[0], boden + 0.15, p[2]];
    const v = [10, 14, 20, 26.5][s] / 1.4, um = [0.15, 0.5, 0.9, 1.5][s], g = [0.3, 0.6, 1, 1.6][s], st = [9, 24, 38, 56][s], T = [1.5, 2.6, 3.6, 4.8][s];   // Tempo, Mündungskreis, Größe, Strahlen, Flugzeit
    const wurf = (n, typ, o) => this.auswurf.wurf(q, n, typ, { boden, um, streu: 0.45, v0: v, leben: T * 1.5, ...o });
    const nass = u === 'schlamm', hart = u === 'asphalt' || u === 'beton', wald = u === 'wald', gras = !nass && !hart && !wald && !['acker', 'schotter', 'wasser', 'holz'].includes(u);
    if (u === 'wasser') {
      wurf(st, 'strahl', { streu: 0.16, gr: 0.7 * g, farben: F.gischt, leben: T * 0.75, deck: 0.75 }); wurf(st * 0.4, 'strahl', { streu: 0.8, v0: v * 0.55, gr: 0.6 * g, farben: F.wasser, leben: T * 0.5, deck: 0.7 });
      wurf(st * 3 * nah, 'tropfen', { streu: 0.6, gr: 0.03 + 0.02 * g, farben: F.wasser, deck: 0.8 }); wurf(6, 'schleier', { v0: v, gr: 1.1 * g, farben: F.gischt, leben: 2.5, deck: 0.45 }); return;
    }
    const krume = nass ? F.matsch : hart ? F.splitt : u === 'schotter' ? F.schotter : u === 'acker' ? F.acker : wald ? F.walderde : F.erde, tief = hart || u === 'schotter' ? F.erde : krume;   // unter der Decke liegt Erde
    const staub = nass ? F.matschDunst : hart || u === 'schotter' ? F.steinstaub : u === 'acker' ? F.ackerstaub : F.erdstaub, stueck = hart || u === 'schotter' ? 'stein' : 'klumpen';
    wurf(st * 1.1, 'strahl', { streu: 0.22, gr: 0.6 * g, farben: tief, leben: T * 0.85 });                          // schlanke Säule
    wurf(st, 'strahl', { streu: 0.6, v0: v * 0.75, gr: 0.45 * g, farben: tief, leben: T * 0.6 });               // Krone, schräg nach außen
    wurf(st * 0.4, 'strahl', { streu: 0.9, v0: v * 0.5, gr: 0.42 * g, farben: krume, leben: T * 0.4 });           // flacher Kranz
    wurf([5, 9, 12, 16][s], 'schleier', { streu: 0.35, v0: v * 1.6, gr: 1.1 * g, farben: staub, leben: nass ? 1.6 : 3.2 + s * 0.6, deck: nass ? 0.3 : hart || u === 'acker' ? 0.6 : 0.45 });
    if (!nah) return;   // fern: nur, was man dort sieht
    wurf(st * 2.4 * nah, stueck, { streu: 0.5, gr: 0.05 + 0.03 * g, farben: krume }); wurf(st * 2.4 * nah, 'klumpen', { streu: 0.75, v0: v * 0.8, gr: 0.03 + 0.012 * g, farben: tief });
    wurf(st * 0.5 * nah, stueck, { streu: 0.4, v0: v * 0.75, gr: 0.09 + 0.09 * g, farben: krume });                 // Schollen
    if (nass) wurf(st * 2.5 * nah, 'tropfen', { streu: 0.7, v0: v * 0.8, gr: 0.02 + 0.015 * g, farben: F.matsch });
    if (wald) { wurf(st * 1.2 * nah, 'blatt', { streu: 0.8, v0: v * 1.6, gr: 0.05, farben: F.laub, leben: 5 }); wurf(st * 0.4 * nah, 'span', { streu: 0.7, gr: 0.09, farben: F.rinde }); }
    if (gras) { const G = this.halmFarben(p[0], p[2]); wurf(st * 0.5 * nah, 'bueschel', { streu: 0.6, v0: v * 0.8, gr: 0.12 + 0.05 * g, farben: G }); wurf(st * 2 * nah, 'halm', { streu: 0.8, v0: v * 2, gr: 0.1, farben: G, leben: 4.5 }); }
  }
  // 22.12. Baum: helle Späne fliegen dem Schützen entgegen und überschlagen sich, dunkle Rinde bröckelt, etwas heller Holzstaub
  holzTreffer(p, d) {
    const l = Math.hypot(d[0], d[1], d[2]) || 1, zur = [-d[0] / l, 0.35, -d[2] / l], boden = this.hoehe?.(p[0], p[2]) ?? p[1] - 1.2, D = this.dreck, F = DRECK_FARBEN;
    D.wurf(p, 9, 'span', { dir: zur, streu: 0.6, v0: 3.6, gr: 0.04, farben: F.span, leben: 1.3, boden });
    D.wurf(p, 8, 'klumpen', { dir: [zur[0] * 0.6, -0.2, zur[2] * 0.6], streu: 0.5, v0: 1.6, gr: 0.026, farben: F.rinde, leben: 1.6, boden });
    D.wurf(p, 2, 'schleier', { dir: zur, streu: 0.3, v0: 1.6, gr: 0.2, farben: F.holzstaub, leben: 1.6, boden, deck: 0.5 });
  }
  // 22.12. Gregor: „Wenn ich am Boden liege und schieße, soll je nach Untergrund Matsch spritzen oder Gräser durch die Luft wirbeln.“ Mündung p, Schussrichtung d
  // (Vector3), form wie Schusseffekte.muendungsblitz. Nur wenn die Mündung tief über dem Boden ist (liegend, MG auf dem Zweibein); gilt für alle Schützen.
  muendungsdruck(p, d, form) {
    if (!d || !this.untergrund || !this.hoehe) return;
    const y = this.hoehe(p.x, p.z), ueber = p.y - y; if (ueber > MUENDUNG.hoch || ueber < -0.3) return;
    const l = Math.hypot(d.x, d.z); if (l < 0.3) return;
    // 22.12. Gregor: „Blätter fliegen, Schlamm spritzen, Gras herumwirbeln oder Staub, je nachdem wo geschossen wird – vorne an der Mündung“: der Gasdruck fegt eine Bahn vor der
    // Mündung (drei Stellen, je mit eigenem Untergrund), liegend am stärksten, kniend nur noch etwas; mit dem Abstand zum Boden wird die Bahn länger und schwächer
    const ux = d.x / l, uz = d.z / l, st0 = (MUENDUNG.staerke[form] ?? 1) * (ueber < 0.4 ? 1 : Math.max(0.12, 1 - (ueber - 0.4) / (MUENDUNG.hoch - 0.4))), F = DRECK_FARBEN, D = this.dreck;
    for (const [i, ab, teil] of [[0, 0, 0.45], [1, 0.55, 0.35], [2, 1.2, 0.2]]) {
      const w = MUENDUNG.vor + ab + ueber * 0.5, quer = (Math.random() - 0.5) * (0.25 + ab * 0.35), x = p.x + ux * w + uz * quer, z = p.z + uz * w - ux * quer, b = this.hoehe(x, z); if (Math.abs(b - y) > 0.5) continue;   // Grabenrand, Mauer: nicht in der Luft
      const q = [x, b + 0.02, z], u = this.untergrund(x, z), n = k => Math.max(0, Math.floor(k * st0 * teil + Math.random())), seite = i === 0 ? 1 : 0.7;
      const wurf = (k, typ, o) => D.wurf(q, n(k), typ, { dir: [ux * 0.8, 0.75, uz * 0.8], streu: 0.95, boden: b, ...o, v0: o.v0 * seite });
      if (u === 'wasser') { wurf(26, 'tropfen', { v0: 2.8, gr: 0.012, farben: F.wasser, leben: 1, deck: 0.8 }); wurf(2, 'schleier', { v0: 1.6, gr: 0.2, farben: F.gischt, leben: 0.8, deck: 0.35 }); }
      else if (u === 'schlamm') { wurf(26, 'tropfen', { v0: 2.6, gr: 0.012, farben: F.matsch, leben: 1 }); wurf(7, 'klumpen', { v0: 2, gr: 0.02, farben: F.matsch, leben: 1.2 }); wurf(1.5, 'schleier', { v0: 1.3, gr: 0.2, farben: F.matschDunst, leben: 0.8, deck: 0.3 }); }
      else if (u === 'acker') { wurf(16, 'klumpen', { v0: 2.3, gr: 0.012, farben: F.acker, leben: 1.1 }); wurf(4, 'schleier', { v0: 1.8, gr: 0.24, farben: F.ackerstaub, leben: 1.3, deck: 0.45 }); }
      else if (u === 'schotter' || u === 'asphalt' || u === 'beton') { wurf(5, 'schleier', { v0: 2, gr: 0.24, farben: F.steinstaub, leben: 1.3, deck: 0.45 }); wurf(6, 'stein', { v0: 2, gr: 0.009, farben: F.schotter, leben: 0.9 }); }
      else if (u === 'wald') { wurf(9, 'blatt', { v0: 2.6, gr: 0.04, farben: F.laub, leben: 1.7 }); wurf(6, 'halm', { v0: 2.4, gr: 0.03, farben: F.nadeln, leben: 1.4 }); wurf(5, 'klumpen', { v0: 2, gr: 0.01, farben: F.walderde, leben: 1 }); wurf(2.5, 'schleier', { v0: 1.6, gr: 0.22, farben: F.erdstaub, leben: 1.1, deck: 0.35 }); }
      else if (u === 'gras') { const G = this.halmFarben(x, z); wurf(34, 'halm', { v0: 8, gr: 0.08, farben: G, leben: 1.7 }); wurf(18, 'halm', { v0: 5.5, gr: 0.045, farben: G, leben: 1.6 }); wurf(0.4, 'bueschel', { v0: 2.6, gr: 0.075, farben: G, leben: 1.6 }); wurf(5, 'klumpen', { v0: 2, gr: 0.01, farben: F.erde, leben: 1 }); wurf(2.5, 'schleier', { v0: 1.7, gr: 0.22, farben: F.erdstaub, leben: 1.1, deck: 0.35 }); }
    }
  }
  aktualisieren(dt) { for (const p of this.alle) p.aktualisieren(dt); }
}

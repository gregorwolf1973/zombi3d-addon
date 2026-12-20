// Kleine Effekte aus CPU-Partikeln (Ringpuffer in einem Points-Objekt, kein Nachladen): Blut bei Treffern auf Zombies, Funken/Staub bei Einschlägen.
import * as THREE from 'three';
import { BlutSpray } from './blutspray.mjs';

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
    this.punkte = new THREE.Points(g, mat);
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
    this.fontaene = new Partikel(scene, 700, 0x33271b, 1.2, false, 0.1);   // 0.97.0 dunkle Erdfontäne der Einschläge (große Erdklumpen, aus der Ferne als Säule zu sehen)
    // Paket 4 (Gregor 7.12.: „Partikel sollten unterschiedliche Größen und Transparenzen besitzen“): kleine harte Klumpen und große, durchsichtige Erdschleier dazu
    this.fontaeneKlein = new Partikel(scene, 600, 0x2b2116, 0.5, false, 0.3);
    this.fontaeneGross = new Partikel(scene, 300, 0x3a2c1e, 2.4, false, 0.04); this.fontaeneGross.punkte.material.opacity = 0.45;
    this.wasser = new Partikel(scene, 240, 0xbfe3f5, 0.16, false, 0.5);   // 0.97.0 Löschwasser der Feuerwehr (client/hinterlandklient.mjs)
    this.material = null;   // (p, art) => 'holz' | 'stein' | 'erde' | 'putz' | 'blech' (client/wirkungen.mjs)
  }
  get alle() { return [this.blut, this.funken, this.staub, this.brocken, this.huelsen, this.holz, this.span, this.rinde, this.klumpen, this.erdstaub, this.putz, this.erde, this.glas, this.wasser, this.fontaene, this.fontaeneKlein, this.fontaeneGross]; }
  set menge(f) { for (const p of this.alle) p.menge = f; }
  helligkeit(h) { for (const p of this.alle) if (p !== this.funken) p.helligkeit(h); }   // Funken leuchten selbst
  // Blut bei (x, y, z), Richtung (rx, rz) vom Schützen weg, boden: Höhe des Bodens dort; tot = größer, kopf = noch mehr
  spritzen(x, y, z, tot = false, kopf = false, rx = 0, rz = 1, boden = y - 1.2) { this.blut.treffer(x, y, z, rx, rz, boden, kopf ? 3 : tot ? 2 : 1); }
  // Einschlag an Wand/Baum/Boden, entgegen der Schussrichtung d; art ('wand' | 'baum' | 'boden') bestimmt mit dem Ort das Material
  einschlag(p, d, boden = false, art = null) {
    const v = boden ? [0, 0, 0] : [-d[0] * 1.5, 0.3, -d[2] * 1.5], m = (art && this.material?.(p, art)) || 'stein', halb = [v[0] * 0.4, 0, v[2] * 0.4];
    const funken = n => this.funken.ausstossen(p[0], p[1], p[2], n, { v, streu: 1.6, auf: 1.2, leben: 0.25 });
    const wolke = (sys, n, o = {}) => sys.ausstossen(p[0], p[1], p[2], n, { v: halb, streu: 0.7, auf: 0.5, leben: 0.6, ...o });
    if (m === 'blech') { funken(18); wolke(this.funken, 4, { streu: 3.5, leben: 0.4 }); }
    else if (m === 'holz') {   // Späne fliegen dem Schützen entgegen und fallen, Rinde bröckelt, etwas Holzstaub
      const vv = [v[0] * 1.6, 0.6, v[2] * 1.6];
      wolke(this.span, 14, { v: vv, streu: 2.6, auf: 2.2, leben: 1.1 }); wolke(this.rinde, 7, { v: halb, streu: 1.2, auf: 1.0, leben: 1.0 });
      wolke(this.holz, 10, { v, streu: 1.8, auf: 1.6, leben: 0.8 }); wolke(this.staub, 3, { streu: 0.4, auf: 0.3, leben: 1.0 });
    }
    else if (m === 'erde') {   // Dreck spritzt hoch, Klumpen fallen zurück, eine braune Wolke steht kurz
      wolke(this.erde, 18, { streu: 1.4, auf: 3.6, leben: 0.9 }); wolke(this.klumpen, 10, { v: halb, streu: 1.0, auf: 3.0, leben: 1.0 });
      wolke(this.erdstaub, 3, { v: halb, streu: 0.35, auf: 0.5, leben: 1.6 }); wolke(this.staub, 2);
    }
    else if (m === 'putz') { wolke(this.putz, 9, { streu: 0.9 }); wolke(this.brocken, 3, { v, streu: 1.2, auf: 1 }); funken(2); }
    else { funken(boden ? 5 : 9); wolke(this.staub, 5); }
  }
  aktualisieren(dt) { for (const p of this.alle) p.aktualisieren(dt); }
}

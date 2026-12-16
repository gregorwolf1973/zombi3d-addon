// Himmel (0.30.1): eine Sonne, die mit der Spielzeit wandert (genau in der Richtung des Sonnenlichts, gemeinsam/tageszeit.mjs), und eine Schicht ziehender Wolken.
// Zusammen zwei Zeichenaufrufe mit eingebauten Materialien und erzeugten Bildern, ohne Licht, Nebel und Tiefenschreiben; beides wandert mit der Kamera mit.
// Nachts ist die Sonne weg; 0.99.261: ein Halbmond wandert wie die Sonne, die Wolken bleiben sichtbar. Schwächste Grafikstufe: keine Wolken (nur `visible`, kein Shader-Neubau).
import * as THREE from 'three';
import { himmelBild, wolkenDichte, weich, mix } from '../gemeinsam/himmel.mjs';

const WOLKEN_ZUG = [0.0032, 0.0011];   // Textur-Versatz je Sekunde
const BILD = 256;

function leinwand(b, pixel) {
  const c = document.createElement('canvas'); c.width = c.height = b; const g = c.getContext('2d'), bild = g.createImageData(b, b);
  for (let y = 0; y < b; y++) for (let x = 0; x < b; x++) bild.data.set(pixel(x, y), (y * b + x) * 4);
  g.putImageData(bild, 0, 0); const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return t;
}

// Halbkugel mit flach projizierter Wolkenschicht; zum Horizont hin durchsichtig (Alpha je Punkt)
function kuppel() {
  const g = new THREE.SphereGeometry(1, 32, 12, 0, Math.PI * 2, 0, Math.PI * 0.5), p = g.attributes.position, uv = g.attributes.uv, farbe = new Float32Array(p.count * 4);
  for (let i = 0; i < p.count; i++) {
    const x = p.getX(i), y = Math.max(0, p.getY(i)), z = p.getZ(i), k = 0.42 / (y + 0.22);
    uv.setXY(i, x * k, z * k); farbe.set([1, 1, 1, weich(0.03, 0.3, y)], i * 4);
  }
  g.setAttribute('color', new THREE.BufferAttribute(farbe, 4)); return g;
}

// Sterne (0.40.0): eine THREE.Points-Wolke auf der oberen Halbkugel (fester Zufall, jeder sieht denselben Himmel), ein Zeichenaufruf. Größe und Helligkeit je Stern,
// zum Horizont hin schwächer; Deckkraft = Dunkelheit. Reihenfolge -13: vor Wolken (-12) und Alpen (-10), die sie überdecken.
export const STERNE = 1500, STERNE_NIEDRIG = 750;
export function sterneBauen(n = STERNE) {
  let saat = 4242; const zufall = () => (saat = (saat * 16807) % 2147483647) / 2147483647;
  const pos = new Float32Array(n * 3), groesse = new Float32Array(n), hell = new Float32Array(n);
  for (let i = 0; i < n; i++) {
    const y = 0.03 + 0.97 * zufall(), a = zufall() * Math.PI * 2, r = Math.sqrt(1 - y * y);   // gleichverteilt auf der Halbkugel
    pos.set([Math.cos(a) * r, y, Math.sin(a) * r], i * 3);
    const z = zufall() ** 3; groesse[i] = 1.2 + 2.4 * z; hell[i] = (0.35 + 0.65 * z) * Math.min(1, y * 4);   // viele schwache, wenige helle Sterne
  }
  return { pos, groesse, hell };
}
function sterneWolke() {
  const d = sterneBauen(), g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(d.pos, 3)); g.setAttribute('groesse', new THREE.BufferAttribute(d.groesse, 1)); g.setAttribute('hell', new THREE.BufferAttribute(d.hell, 1));
  const m = new THREE.ShaderMaterial({
    transparent: true, depthWrite: false, fog: false, uniforms: { uDeckkraft: { value: 0 }, uPx: { value: 1 } },
    vertexShader: 'attribute float groesse; attribute float hell; uniform float uPx; varying float vHell; void main() { vHell = hell; gl_PointSize = groesse * uPx; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
    fragmentShader: 'uniform float uDeckkraft; varying float vHell; void main() { float r = length(gl_PointCoord - 0.5) * 2.0; float a = (1.0 - smoothstep(0.35, 1.0, r)) * vHell * uDeckkraft; if (a < 0.01) discard; gl_FragColor = vec4(0.92, 0.95, 1.0, a); }' });
  const p = new THREE.Points(g, m); p.renderOrder = -13; p.frustumCulled = false; return p;
}

// 0.99.261 Halbmond: Scheibe mit heller rechter Hälfte (+x im Bild; client dreht sie zur Sonne), weicher Lichtgrenze, ein paar dunklen Meeren,
// die dunkle Hälfte nur als Hauch (Erdschein), schwacher Hof. Scheibe = 40 % des Bilds.
function mondBild() {
  const meere = [[-0.2, -0.25, 0.32], [0.3, -0.1, 0.26], [0.15, 0.35, 0.22], [0.45, 0.4, 0.14], [-0.35, 0.3, 0.2]];
  return leinwand(128, (x, y) => {
    const dx = (x - 63.5) / 51, dy = (y - 63.5) / 51, r = Math.hypot(dx, dy), rand = 1 - weich(0.96, 1.02, r);
    const hell = weich(-0.06, 0.06, dx) * Math.sqrt(Math.max(0, 1 - r * r)) ** 0.25, meer = meere.reduce((s, [mx, my, mr]) => s + 0.16 * (1 - weich(mr * 0.6, mr, Math.hypot(dx - mx, dy - my))), 0);
    const g = 0.93 - meer, a = rand * (0.025 + 0.975 * hell), hof = Math.max(0, 1 - Math.max(0, r - 1) / 0.25) ** 2 * 0.06 * (r > 1 ? 1 : 0);
    return [Math.round(255 * g), Math.round(250 * g), Math.round(232 * g), Math.round(255 * Math.min(1, a + hof))];
  });
}
const _a = new THREE.Vector3(), _b = new THREE.Vector3();

export class Himmel {
  constructor(scene) {
    const sb = leinwand(128, (x, y) => { const r = Math.hypot(x - 63.5, y - 63.5) / 63.5, kern = 1 - weich(0.29, 0.36, r), hof = Math.max(0, 1 - r) ** 2.4 * 0.75; return [255, 255, Math.round(215 + 40 * kern), Math.round(255 * Math.min(1, kern + hof))]; });
    this.sonne = new THREE.Sprite(new THREE.SpriteMaterial({ map: sb, transparent: true, depthWrite: false, fog: false }));
    const d = wolkenDichte(), wb = leinwand(BILD, (x, y) => { const v = d[y * BILD + x], grau = Math.round(255 - 38 * weich(0.55, 1, v)); return [grau, grau, Math.min(255, grau + 5), Math.round(255 * v)]; });
    wb.wrapS = wb.wrapT = THREE.RepeatWrapping;
    this.wolken = new THREE.Mesh(kuppel(), new THREE.MeshBasicMaterial({ map: wb, vertexColors: true, transparent: true, depthWrite: false, fog: false, side: THREE.BackSide }));
    this.wolken.renderOrder = -12; this.sonne.renderOrder = -11;   // vor allem anderen Durchsichtigen; die Sonne bleibt auch bei Wolken deutlich
    this.sonne.frustumCulled = this.wolken.frustumCulled = false;
    // 0.98.0 Gregor: Wolkendecke für bedeckten/trüben Himmel – fast geschlossen, dunkel, mit weichen Helligkeitsflecken (eigenes Bild, eine zweite Kuppel)
    const dd = wolkenDichte(BILD, 11, true), db = leinwand(BILD, (x, y) => { const v = dd[y * BILD + x], g = Math.round(150 + 105 * v); return [g, g, Math.min(255, g + 4), Math.round(255 * (0.82 + 0.18 * v))]; });
    db.wrapS = db.wrapT = THREE.RepeatWrapping;
    this.decke = new THREE.Mesh(kuppel(), new THREE.MeshBasicMaterial({ map: db, vertexColors: true, transparent: true, depthWrite: false, fog: false, side: THREE.BackSide, opacity: 0 }));
    this.decke.renderOrder = -11.5; this.decke.frustumCulled = false; this.decke.visible = false; this.deckeAnteil = 0;
    this.sterne = sterneWolke(); this.sterne.visible = false; this.sterneAnteil = 1;
    this.mond = new THREE.Sprite(new THREE.SpriteMaterial({ map: mondBild(), transparent: true, depthWrite: false, fog: false, opacity: 0 }));
    this.mond.renderOrder = -12.5; this.mond.frustumCulled = false; this.mond.visible = false;   // 0.99.261 hinter den Wolken (-12) und der Decke, vor den Sternen
    this.mondRichtung = new THREE.Vector3(0, 1, 0); this.mondHell = new THREE.Vector3(1, 0, 0); this.mondDeckkraft = 0;
    scene.add(this.sterne, this.mond, this.sonne, this.wolken, this.decke);
    this.richtung = new THREE.Vector3(0, 1, 0); this.bild = { sonne: 1, wolken: 0.92 }; this.mitWolken = true;
  }
  // Grafikstufe: Anteil der Sterne (niedrig: halb so viele, nur der Zeichenbereich ändert sich) und Pixelverhältnis für die Punktgröße
  sterneSetzen(anteil, px = 1) { this.sterneAnteil = anteil; this.sterne.geometry.setDrawRange(0, Math.round(STERNE * anteil)); this.sterne.material.uniforms.uPx.value = px; }
  // Tageszeit (szene.lichtSetzen): nur Farben und Deckkraft
  licht(l, bew = 0.3) {
    const b = this.bild = himmelBild(l);
    // 0.98.0 Gregor: Bewölkung bew 0…1 – klar: wenige Wolken; ab bedeckt schließt sich die dunkle Decke (trüb: dunkelgrau, Sonne weg); nachts folgt die Farbe dem Himmel
    const dicht = weich(0.2, 0.8, bew), dunkelGrau = mix(0.8, 0.26, weich(0.5, 1, bew));   // 0.96.0 trüb: dunkleres Grau-Blau
    b.wolken *= mix(0.3, 1, weich(0.05, 0.45, bew)) * (1 - 0.4 * weich(0.6, 0.9, bew)); this.deckeAnteil = this.mitWolken ? dicht * (1 - 0.15 * weich(0.2, 0.9, l.dunkel)) : 0;   // 0.99.261 auch nachts (vorher nachts nur 30 %)
    this.decke.material.opacity = 0.98 * this.deckeAnteil; this.decke.material.color.setRGB(...b.farbe.map(v => v * dunkelGrau), THREE.SRGBColorSpace);
    if (b.sonne > 0) { this.richtung.set(l.richtung[0], l.richtung[1], l.richtung[2]).normalize(); this.sonne.material.color.setRGB(...l.sonnenFarbe.map(v => mix(v, 1, 0.45)), THREE.SRGBColorSpace); }   // heller als das Licht
    this.sterneDeckkraft = weich(0.45, 0.95, l.dunkel) * (1 - 0.5 * b.wolken / 0.92 * (this.mitWolken ? 1 : 0)) * (1 - this.deckeAnteil);   // bei Wolkendecke schwächer
    this.sonne.material.opacity = b.sonne; this.wolken.material.opacity = b.wolken; this.wolken.material.color.setRGB(...b.farbe, THREE.SRGBColorSpace);
    // 0.99.261 Halbmond: sichtbar, sobald es dunkel wird und er über dem Horizont steht; hinter der Wolkendecke verschwindet er
    const m = l.mond; this.mondDeckkraft = m ? weich(0.3, 0.65, l.dunkel) * weich(-0.03, 0.04, m.hoehe) * (1 - weich(0.15, 0.55, this.deckeAnteil)) : 0;
    if (m) { this.mondRichtung.set(...m.richtung).normalize(); this.mondHell.set(...m.hell); }
    this.mond.material.opacity = this.mondDeckkraft;
  }
  // jedes Bild: um die Kamera legen (knapp vor der Fernebene) und die Wolken ziehen lassen
  aktualisieren(dt, kamera) {
    const r = kamera.far * 0.9;
    this.sonne.visible = !this.ohneWolken && this.bild.sonne > 0.01; this.wolken.visible = !this.ohneWolken && this.mitWolken && this.bild.wolken > 0.01;   // ohneWolken: Ultra zeichnet Sonne und Wolken in der Kuppel (client/ultra.mjs)
    this.sonne.position.copy(kamera.position).addScaledVector(this.richtung, r * 0.98); this.sonne.scale.setScalar(r * 0.17);
    this.wolken.position.copy(kamera.position); this.wolken.scale.setScalar(r);
    this.decke.visible = !this.ohneWolken && this.deckeAnteil > 0.01; this.decke.position.copy(kamera.position); this.decke.scale.setScalar(r * 0.995);
    this.mond.visible = this.mondDeckkraft > 0.01;
    if (this.mond.visible) {   // 0.99.261: an den Himmel setzen und die helle Hälfte im Bild zur Sonne drehen
      this.mond.position.copy(kamera.position).addScaledVector(this.mondRichtung, r * 0.97); this.mond.scale.setScalar(r * 0.085);
      _a.copy(this.mond.position).project(kamera); _b.copy(this.mondRichtung).addScaledVector(this.mondHell, 0.05).normalize().multiplyScalar(r * 0.97).add(kamera.position).project(kamera);
      const dx = (_b.x - _a.x) * kamera.aspect, dy = _b.y - _a.y; if (dx * dx + dy * dy > 1e-12) this.mond.material.rotation = Math.atan2(dy, dx);
    }
    const st = this.sterne, sd = this.sterneDeckkraft ?? 0; st.visible = sd > 0.01;
    if (st.visible) { st.material.uniforms.uDeckkraft.value = sd; st.position.copy(kamera.position); st.scale.setScalar(r); }
    const o = this.wolken.material.map.offset; o.set((o.x + WOLKEN_ZUG[0] * dt) % 1, (o.y + WOLKEN_ZUG[1] * dt) % 1);
    if (this.decke.visible) { const q = this.decke.material.map.offset; q.set((q.x + WOLKEN_ZUG[0] * 0.6 * dt) % 1, (q.y - WOLKEN_ZUG[1] * 0.6 * dt + 1) % 1); }
  }
}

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
function kuppel(tief = false) {   // tief: Regendecke reicht fast bis an den Horizont; darunter Regendunst (26.12., wie client/ultra.mjs: ferne Kräne leuchteten vor der dunklen Decke)
  const g = new THREE.SphereGeometry(1, 32, 12, 0, Math.PI * 2, 0, Math.PI * 0.5), p = g.attributes.position, uv = g.attributes.uv, farbe = new Float32Array(p.count * 4);
  for (let i = 0; i < p.count; i++) {
    const x = p.getX(i), y = Math.max(0, p.getY(i)), z = p.getZ(i), k = 0.42 / (y + 0.22);
    uv.setXY(i, x * k, z * k); farbe.set([1, 1, 1, tief ? weich(0.01, 0.28, y) : weich(0.03, 0.3, y)], i * 4);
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

// 18.12. Gregor: „mach den Mond echter“ (Halbmond bleibt) – die sichtbare Mondseite aus der Mondkarte der NASA (client/grafik/mond_karte.jpg, SVS „CGI Moon Kit“,
// LRO, gemeinfrei) einmal beim Laden als Kugel gerechnet: echte Meere, Krater und Hochländer, Licht von +x (der Client dreht die helle Hälfte zur Sonne) nach
// Lommel-Seeliger (die Mondscheibe bleibt bis kurz vor die Lichtgrenze fast gleich hell), an der Lichtgrenze Relief aus der Karte, die dunkle Hälfte nur im
// Erdschein, schwacher Hof. Bis die Karte geladen ist: eine glatte Scheibe. Bild 256 px, Scheibe Radius MOND_R.
const MOND_PX = 512, MOND_R = 250;   // 20.12. größer gerechnet und Scheibe fast bildfüllend (Karte erkennbar)
function mondMalen(c, karte) {
  const g = c.getContext('2d'), bild = g.createImageData(MOND_PX, MOND_PX), m = MOND_PX / 2 - 0.5;
  const alb = (X, Y, Z) => {   // Helligkeit 0..1 und Farbe der Karte am Kugelpunkt (Nord oben, Länge 0 in der Bildmitte)
    if (!karte) return [0.62, 0.62, 0.6];
    const lon = Math.atan2(X, Z), lat = Math.asin(Math.max(-1, Math.min(1, Y))), u = Math.min(karte.b - 1, Math.max(0, Math.round((0.5 + lon / (2 * Math.PI)) * karte.b))), v = Math.min(karte.h - 1, Math.max(0, Math.round((0.5 - lat / Math.PI) * karte.h))), o = (v * karte.b + u) * 4;
    const h = (karte.d[o] + karte.d[o + 1] + karte.d[o + 2]) / 3 * karte.f, k = h > 1e-4 ? Math.max(0, 0.6 + (h - 0.6) * 1.6) / h : 1;   // 20.12. Meere und Hochländer kräftiger
    return [karte.d[o] * karte.f * k, karte.d[o + 1] * karte.f * k, karte.d[o + 2] * karte.f * k];
  };
  const hell = a => (a[0] + a[1] + a[2]) / 3;
  for (let y = 0; y < MOND_PX; y++) for (let x = 0; x < MOND_PX; x++) {
    const dx = (x - m) / MOND_R, dy = (y - m) / MOND_R, r = Math.hypot(dx, dy), o = (y * MOND_PX + x) * 4;
    if (r >= 1) { bild.data.set([255, 250, 238, 0], o); continue; }   // 20.12. Gregor: „viel zu großer Ring aus Licht“ – kein Hof mehr
    const Z = Math.sqrt(1 - r * r), a = alb(dx, -dy, Z), mu0 = dx;   // Licht von +x, Blick von +z
    const ls = mu0 > 0 ? 2 * mu0 / (mu0 + Z + 1e-4) : 0, grenze = weich(-0.02, 0.07, mu0);
    // Relief an der Lichtgrenze: Hang zur Sonne heller, abgewandt dunkler (Gefälle der Kartenhelligkeit in x)
    const e = 1.6 / MOND_R, rel = karte ? (hell(alb(dx + e, -dy, Math.sqrt(Math.max(0, 1 - (dx + e) ** 2 - dy * dy)))) - hell(alb(dx - e, -dy, Math.sqrt(Math.max(0, 1 - (dx - e) ** 2 - dy * dy))))) * 2.2 * (1 - weich(0.0, 0.3, mu0)) : 0;
    const licht = Math.max(0, Math.min(1.35, ls * 0.62 + rel)) * grenze, erd = 0.045 * (1 - grenze);
    const k = 1.75 * licht, rand = 1 - weich(0.985, 1.0, r);
    const rgb = [a[0] * k + erd * 0.8, a[1] * k + erd * 0.88, a[2] * k * 0.97 + erd * 1.1].map(v => Math.round(255 * Math.min(1, v)));
    bild.data.set([...rgb, Math.round(255 * rand * (0.2 + 0.8 * grenze))], o);
  }
  g.putImageData(bild, 0, 0);
}
function mondBild() {
  const c = document.createElement('canvas'); c.width = c.height = MOND_PX; mondMalen(c, null);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace;
  const img = new Image(); img.onload = () => {
    const k = document.createElement('canvas'); k.width = img.width; k.height = img.height; const g = k.getContext('2d'); g.drawImage(img, 0, 0);
    const d = g.getImageData(0, 0, img.width, img.height).data; let s = 0; for (let i = 0; i < d.length; i += 4) s += d[i] + d[i + 1] + d[i + 2];
    mondMalen(c, { b: img.width, h: img.height, d, f: 0.6 / Math.max(1, s / (d.length * 0.75)) }); t.needsUpdate = true;   // mittlere Helligkeit der Karte → 0,6
  };
  img.src = 'grafik/mond_karte.jpg';
  return t;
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
    // 19.12. Gregor (Bilder Regenwolken): bei Regen eine dunkle Decke in Schiefergrau mit Wülsten – Höhenfeld aus runden Ballen, von oben-seitlich schattiert (unten dunkel)
    const rd = wolkenDichte(BILD, 23, true), H = (x, y) => rd[((y + BILD) % BILD) * BILD + ((x + BILD) % BILD)];
    const rb = leinwand(BILD, (x, y) => { const v = H(x, y), k = Math.max(0, Math.min(1, 0.5 + (H(x - 2, y - 3) - H(x + 2, y + 3)) * 4)), g = Math.round((110 + 70 * k) * (1 - 0.4 * weich(0.35, 0.8, v)));
      return [g, Math.round(g * 1.03), Math.min(255, Math.round(g * 1.1)), 255]; });
    rb.wrapS = rb.wrapT = THREE.RepeatWrapping;
    this.regenDecke = new THREE.Mesh(kuppel(true), new THREE.MeshBasicMaterial({ map: rb, vertexColors: true, transparent: true, depthWrite: false, fog: false, side: THREE.BackSide, opacity: 0 }));
    this.regenDecke.renderOrder = -11.4; this.regenDecke.frustumCulled = false; this.regenDecke.visible = false; this.regenAnteil = 0;
    this.sterne = sterneWolke(); this.sterne.visible = false; this.sterneAnteil = 1;
    this.mond = new THREE.Sprite(new THREE.SpriteMaterial({ map: mondBild(), transparent: true, depthWrite: false, fog: false, opacity: 0 }));
    this.mond.renderOrder = -12.5; this.mond.frustumCulled = false; this.mond.visible = false;   // 0.99.261 hinter den Wolken (-12) und der Decke, vor den Sternen
    this.mondRichtung = new THREE.Vector3(0, 1, 0); this.mondHell = new THREE.Vector3(1, 0, 0); this.mondDeckkraft = 0;
    scene.add(this.sterne, this.mond, this.sonne, this.wolken, this.decke, this.regenDecke);
    this.richtung = new THREE.Vector3(0, 1, 0); this.bild = { sonne: 1, wolken: 0.92 }; this.mitWolken = true;
  }
  // Grafikstufe: Anteil der Sterne (niedrig: halb so viele, nur der Zeichenbereich ändert sich) und Pixelverhältnis für die Punktgröße
  sterneSetzen(anteil, px = 1) { this.sterneAnteil = anteil; this.sterne.geometry.setDrawRange(0, Math.round(STERNE * anteil)); this.sterne.material.uniforms.uPx.value = px; }
  // Tageszeit (szene.lichtSetzen): nur Farben und Deckkraft
  licht(l, bew = 0.3, regen = 0, sturm = 0) {   // sturm: im Schneesturm verschwinden alle Wolken im Weiß
    const b = this.bild = himmelBild(l);
    // 0.98.0 Gregor: Bewölkung bew 0…1 – klar: wenige Wolken; ab bedeckt schließt sich die dunkle Decke (trüb: dunkelgrau, Sonne weg); nachts folgt die Farbe dem Himmel
    const dicht = weich(0.2, 0.8, bew), dunkelGrau = mix(0.8, 0.26, weich(0.5, 1, bew));   // 0.96.0 trüb: dunkleres Grau-Blau
    b.wolken *= mix(0.3, 1, weich(0.05, 0.45, bew)) * (1 - 0.4 * weich(0.6, 0.9, bew)); this.deckeAnteil = this.mitWolken ? dicht * (1 - 0.15 * weich(0.2, 0.9, l.dunkel)) : 0;   // 0.99.261 auch nachts (vorher nachts nur 30 %)
    const rg = weich(0.05, 0.6, regen); this.regenAnteil = this.mitWolken ? rg : 0; this.deckeAnteil = Math.max(this.deckeAnteil, this.regenAnteil);
    if (sturm > 0) { const w = 1 - weich(0.1, 0.7, sturm); b.wolken *= w; this.deckeAnteil *= w; }
    this.regenDecke.material.opacity = this.regenAnteil; this.regenDecke.material.color.setRGB(...b.farbe.map(v => v * 0.5 * (1 - 0.6 * l.dunkel)), THREE.SRGBColorSpace);
    this.decke.material.opacity = 0.98 * this.deckeAnteil; this.decke.material.color.setRGB(...b.farbe.map(v => v * dunkelGrau), THREE.SRGBColorSpace);
    if (b.sonne > 0) { this.richtung.set(l.richtung[0], l.richtung[1], l.richtung[2]).normalize(); this.sonne.material.color.setRGB(...l.sonnenFarbe.map(v => mix(v, 1, 0.45)), THREE.SRGBColorSpace); }   // heller als das Licht
    this.sterneDeckkraft = weich(0.45, 0.95, l.dunkel) * (1 - 0.5 * b.wolken / 0.92 * (this.mitWolken ? 1 : 0)) * (1 - this.deckeAnteil);   // bei Wolkendecke schwächer
    this.sonne.material.opacity = b.sonne; this.wolken.material.opacity = b.wolken; this.wolken.material.color.setRGB(...b.farbe, THREE.SRGBColorSpace);
    // 0.99.261 Halbmond: sichtbar, sobald es dunkel wird und er über dem Horizont steht; hinter der Wolkendecke verschwindet er
    const m = l.mond; this.mondDeckkraft = m ? weich(0.3, 0.65, l.dunkel) * weich(-0.03, 0.04, m.hoehe) * (1 - weich(0.15, 0.55, this.deckeAnteil)) : 0;
    if (m) { this.mondRichtung.set(...m.richtung).normalize(); this.mondHell.set(...m.hell); const w = weich(0.03, 0.4, m.hoehe); this.mond.material.color.setRGB(mix(1, 1, w), mix(0.74, 0.97, w), mix(0.5, 0.92, w)); }   // 18.12. tief am Horizont gelblich-orange
    this.mond.material.opacity = this.mondDeckkraft;
  }
  // jedes Bild: um die Kamera legen (knapp vor der Fernebene) und die Wolken ziehen lassen
  aktualisieren(dt, kamera) {
    const r = kamera.far * 0.9;
    this.sonne.visible = !this.ohneWolken && this.bild.sonne > 0.01; this.wolken.visible = !this.ohneWolken && this.mitWolken && this.bild.wolken > 0.01;   // ohneWolken: Ultra zeichnet Sonne und Wolken in der Kuppel (client/ultra.mjs)
    this.sonne.position.copy(kamera.position).addScaledVector(this.richtung, r * 0.98); this.sonne.scale.setScalar(r * 0.17);
    this.wolken.position.copy(kamera.position); this.wolken.scale.setScalar(r);
    this.decke.visible = !this.ohneWolken && this.deckeAnteil > 0.01; this.regenDecke.visible = !this.ohneWolken && this.regenAnteil > 0.01; this.regenDecke.position.copy(kamera.position); this.regenDecke.scale.setScalar(r * 0.993); this.decke.position.copy(kamera.position); this.decke.scale.setScalar(r * 0.995);
    this.mond.visible = this.mondDeckkraft > 0.01;
    if (this.mond.visible) {   // 0.99.261: an den Himmel setzen und die helle Hälfte im Bild zur Sonne drehen
      this.mond.position.copy(kamera.position).addScaledVector(this.mondRichtung, r * 0.97); this.mond.scale.setScalar(r * 0.05);   // 20.12. Scheibe ≈ 2,8° (Bild jetzt fast ganz Scheibe; 18.12. ≈ 1,6°, bis 0.99.290 ≈ 4°)
      _a.copy(this.mond.position).project(kamera); _b.copy(this.mondRichtung).addScaledVector(this.mondHell, 0.05).normalize().multiplyScalar(r * 0.97).add(kamera.position).project(kamera);
      const dx = (_b.x - _a.x) * kamera.aspect, dy = _b.y - _a.y; if (dx * dx + dy * dy > 1e-12) this.mond.material.rotation = Math.atan2(dy, dx);
    }
    const st = this.sterne, sd = this.sterneDeckkraft ?? 0; st.visible = sd > 0.01;
    if (st.visible) { st.material.uniforms.uDeckkraft.value = sd; st.position.copy(kamera.position); st.scale.setScalar(r); }
    const o = this.wolken.material.map.offset; o.set((o.x + WOLKEN_ZUG[0] * dt) % 1, (o.y + WOLKEN_ZUG[1] * dt) % 1);
    if (this.regenDecke.visible) { const q = this.regenDecke.material.map.offset; q.set((q.x + WOLKEN_ZUG[0] * 0.9 * dt) % 1, (q.y + WOLKEN_ZUG[1] * 0.9 * dt + 1) % 1); }
    if (this.decke.visible) { const q = this.decke.material.map.offset; q.set((q.x + WOLKEN_ZUG[0] * 0.6 * dt) % 1, (q.y - WOLKEN_ZUG[1] * 0.6 * dt + 1) % 1); }
  }
}

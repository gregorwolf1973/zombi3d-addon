// 25.12. Gregor: „Beim G95, AK usw. sollte eine Patrone ausgeworfen werden.“ Leere Hülsen (und beim MG3/MG5 die Gurtglieder) fliegen aus dem Auswurffenster, prallen einmal auf und
// bleiben eine Weile liegen. Zwei Töpfe: einer in der Welt (Figuren, Mitspieler, Soldaten – und die Hülsen am Boden neben einem selbst), einer in der Ego-Szene (Kamerarahmen, ohne Boden).
// Richtungen nach den Vorbildern: AK nach rechts vorn, G95/G28 nach rechts hinten, MG3 und MG5 nach unten (Glieder nach rechts), PKM nach links; Schrotflinte und G22 erst beim Repetieren.
import * as THREE from 'three';
import { geometrieAus, huelsenProfil } from './gurt.mjs';

const MESSING = 0xc99a3c, STAHL = 0x7d7a52, GLIED = 0x4b4d50;   // STAHL: grün lackierte Stahlhülse der AK-74
// ort (m im Modellrahmen: x vorn, y oben, z rechts), v (m/s im selben Rahmen), form, l/r Länge und Halbmesser der Hülse (m), verzug s nach dem Schuss, glied: Gurtglied dazu
export const AUSWURF = {
  pistole: { ort: [0.05, 0.062, 0.012], v: [-0.5, 1.9, 2.0], form: 'gerade', l: 0.019, r: 0.005, farbe: MESSING },
  gewehr: { ort: [0.10, 0.06, 0.022], v: [-1.2, 1.5, 2.8], form: 'flasche', l: 0.045, r: 0.0048, farbe: MESSING },
  ak: { ort: [0.05, 0.105, 0.016], v: [1.5, 1.9, 3.0], form: 'flasche', l: 0.04, r: 0.005, farbe: STAHL },
  akgp: { ort: [0.05, 0.105, 0.016], v: [1.5, 1.9, 3.0], form: 'flasche', l: 0.04, r: 0.005, farbe: STAHL },
  g28: { ort: [0.10, 0.09, 0.02], v: [-1.0, 1.6, 3.0], form: 'flasche', l: 0.051, r: 0.006, farbe: MESSING },
  scharf: { ort: [0.10, 0.065, 0.02], v: [-0.5, 1.5, 1.7], form: 'flasche', l: 0.067, r: 0.0065, farbe: MESSING, verzug: 0.55 },
  schrot: { ort: [0.08, 0.05, 0.018], v: [-0.3, 1.4, 2.0], form: 'schrot', l: 0.058, r: 0.0102, farbe: 0xffffff, verzug: 0.3 },
  mg3: { ort: [0.08, 0.0, 0.004], v: [0.1, -2.4, 0.3], form: 'flasche', l: 0.051, r: 0.006, farbe: MESSING, glied: { ort: [0.142, 0.1, 0.055], v: [0, 0.7, 2.0] } },
  mg5: { ort: [0.12, 0.02, 0.01], v: [0.1, -2.2, 0.4], form: 'flasche', l: 0.051, r: 0.006, farbe: MESSING, glied: { ort: [0.165, 0.125, 0.05], v: [0, 0.6, 1.9] } },
  pkm: { ort: [0.15, 0.06, -0.045], v: [0.2, 1.1, -2.8], form: 'flasche', l: 0.054, r: 0.0062, farbe: MESSING },
};
export const HUELSEN = { zahl: 90, zahlSpar: 24, weit: 32, liegtS: 16, egoS: 0.9, prall: 0.32, reib: 0.5 };   // weit: m zur Kamera; liegtS: so lange am Boden
const G = new THREE.Vector3(0, -9.81, 0), _m = new THREE.Matrix4(), _q = new THREE.Quaternion(), _dq = new THREE.Quaternion(), _s = new THREE.Vector3(), _v = new THREE.Vector3(), _w = new THREE.Vector3(), _f = new THREE.Color(), _e = new THREE.Euler();

function formen() {   // Länge 1 und Halbmesser 1 (je Hülse gestreckt), Achse x, Mitte im Ursprung
  const dreh = (profil, n = 8) => { const pos = [], nor = [], col = [], idx = [], c = new THREE.Color();
    for (let i = 0; i < profil.length - 1; i++) { const [x0, r0] = profil[i], [x1, r1, f] = profil[i + 1], nl = Math.hypot(r0 - r1, x1 - x0) || 1, b = pos.length / 3; c.set(f ?? 0xffffff);
      for (let k = 0; k <= n; k++) { const w = k / n * Math.PI * 2, cy = Math.cos(w), cz = Math.sin(w); for (const [x, r] of [[x0, r0], [x1, r1]]) { pos.push(x - 0.5, r * cy, r * cz); nor.push((r0 - r1) / nl, (x1 - x0) / nl * cy, (x1 - x0) / nl * cz); col.push(c.r, c.g, c.b); } }
      for (let k = 0; k < n; k++) { const q = b + k * 2; idx.push(q, q + 2, q + 1, q + 1, q + 2, q + 3); } }
    return { pos, nor, col, idx }; };
  const norm = (l, r, hals) => huelsenProfil(l, r, hals).map(([x, rr, f]) => [x / l, rr / r, f]), D = 0x2a241a;   // innen dunkel (offenes Ende)
  const offen = (p, x, r) => [...p, [x, r * 0.9, D], [x - 0.25, r * 0.85, D], [x - 0.25, 0.0001, D]];
  return {
    flasche: geometrieAus([dreh(offen(norm(0.045, 0.0048, 0.7), 1, 0.7))]),
    gerade: geometrieAus([dreh(offen([[0, 0.0001], [0, 1], [0.07, 1], [0.08, 0.88], [0.15, 0.9], [0.2, 1], [1, 0.97]], 1, 0.97))]),
    schrot: geometrieAus([dreh(offen([[0, 0.0001, MESSING], [0, 1.08, MESSING], [0.03, 1.08, MESSING], [0.03, 1, MESSING], [0.28, 1, MESSING], [0.28, 0.98, 0xa81f1a], [0.97, 0.98, 0xa81f1a], [1, 0.9, 0xa81f1a]], 1, 0.9), 10)]),
    glied: geometrieAus([dreh([[0.1, 1], [0.1, 1.08], [0.7, 1.08], [0.7, 1], [0.1, 1]], 7)]),
  };
}
let FORM = null, STOFF = null;
export class Huelsen {
  static welt = null; static kamera = null;   // der Topf der Spielwelt (client/spiel.mjs) für alle Figuren; ohne ihn (Werkstatt) keine Hülsen
  // boden(x, z, ebene) → Höhe; ego: Hülsen im Kamerarahmen (Schwerkraft = nach unten in der Welt, gravitation je Bild gesetzt)
  constructor(scene, { zahl = HUELSEN.zahl, boden = null, glanz = () => {}, ego = false } = {}) {   // ebene in schuss(): Höhe, auf der der Schütze steht (m)
    FORM ??= formen(); STOFF ??= new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.36, metalness: 0.65, side: THREE.DoubleSide }); STOFF.name = 'huelse';
    this.ego = ego; this.boden = boden; this.zahl = zahl; this.g = G.clone(); this.netze = {}; this.liste = []; this.warten = []; this.rnd = Math.random;
    for (const [n, geo] of Object.entries(FORM)) { const m = new THREE.InstancedMesh(geo, STOFF, zahl); m.name = 'huelsen_' + n; m.count = 0; m.visible = false; m.frustumCulled = false; m.castShadow = false; m.receiveShadow = !ego; m.setColorAt(0, _f.set(0xffffff)); glanz(m); scene.add(m); this.netze[n] = m; }
  }
  // Schuss einer Waffe: o = Waffenobjekt (Modellrahmen, userData.datei) oder null mit `rahmen` { p, x, y, z } (Ego-Paket); ebene, spaet: s unsichtbar (eigene Hülse, die in der Ego-Ansicht schon zu sehen war)
  schuss(o, { art = o?.userData?.datei, ebene = 0, spaet = 0, kamera = null, rahmen = null } = {}) {
    const A = AUSWURF[art]; if (!A || (!o && !rahmen)) return false;
    if (kamera && o) { o.getWorldPosition(_v); kamera.getWorldPosition(_w); if (_v.distanceTo(_w) > HUELSEN.weit) return false; }
    if (A.verzug) { if (this.warten.length < 24) this.warten.push({ t: A.verzug, o, A, ebene, spaet, rahmen }); return true; }
    this.auswerfen(o, A, ebene, spaet, rahmen); return true;
  }
  auswerfen(o, A, ebene, spaet, rahmen) {
    this.neu(o, A, A.form, A.l, A.r, A.farbe, ebene, spaet, rahmen);
    if (A.glied) this.neu(o, A.glied, 'glied', 0.016, 0.0066, GLIED, ebene, spaet, rahmen);
  }
  neu(o, A, form, l, r, farbe, ebene, spaet, rahmen) {
    const rnd = () => this.rnd() - 0.5, h = { form, l, r, farbe, t: 0, liegt: false, ebene, spaet, p: new THREE.Vector3(...A.ort), v: new THREE.Vector3(...A.v), q: new THREE.Quaternion(), w: new THREE.Vector3(rnd() * 14, rnd() * 26, (this.rnd() < 0.5 ? -1 : 1) * (14 + this.rnd() * 16)) };
    h.v.multiplyScalar(0.85 + this.rnd() * 0.3); h.v.x += rnd() * 0.5; h.v.y += rnd() * 0.5; h.v.z += rnd() * 0.5;
    if (rahmen) { const R = rahmen; h.p.copy(R.p).addScaledVector(R.x, A.ort[0] * R.s).addScaledVector(R.y, A.ort[1] * R.s).addScaledVector(R.z, A.ort[2] * R.s); _v.copy(h.v); h.l *= R.s; h.r *= R.s; h.v.set(0, 0, 0).addScaledVector(R.x, _v.x).addScaledVector(R.y, _v.y).addScaledVector(R.z, _v.z); h.q.copy(R.q); }
    else { o.updateWorldMatrix(true, false); h.p.applyMatrix4(o.matrixWorld); o.matrixWorld.decompose(_v, h.q, _s); h.v.applyQuaternion(h.q); h.l *= _s.x; h.r *= _s.x; }
    if (this.liste.length >= this.zahl) this.liste.shift(); this.liste.push(h);
  }
  aktualisieren(dt) {
    dt = Math.min(dt, 0.05);
    for (let i = this.warten.length - 1; i >= 0; i--) { const q = this.warten[i]; if ((q.t -= dt) > 0) continue; this.warten.splice(i, 1); if (!q.o || q.o.parent) this.auswerfen(q.o, q.A, q.ebene, q.spaet, q.rahmen); }
    if (!this.liste.length && !this.an) return;
    const zahl = {}, dauer = this.ego ? HUELSEN.egoS : HUELSEN.liegtS;
    for (let i = this.liste.length - 1; i >= 0; i--) { const h = this.liste[i]; h.t += dt; if (h.t > dauer) { this.liste.splice(i, 1); continue; } if (!h.liegt) this.fliegen(h, dt); }
    for (const h of this.liste) {
      if (h.t < h.spaet) continue; const m = this.netze[h.form], k = zahl[h.form] ?? 0; zahl[h.form] = k + 1; const aus = Math.min(1, (dauer - h.t) / 0.4);
      _m.compose(h.p, h.q, _s.set(h.l * aus, h.r * aus, h.r * aus)); m.setMatrixAt(k, _m); m.setColorAt(k, _f.set(h.farbe));
    }
    this.an = this.liste.length > 0;
    for (const [n, m] of Object.entries(this.netze)) { m.count = zahl[n] ?? 0; m.visible = m.count > 0; if (m.visible) { m.instanceMatrix.needsUpdate = true; m.instanceColor.needsUpdate = true; } }
  }
  fliegen(h, dt) {
    h.v.addScaledVector(this.g, dt); h.p.addScaledVector(h.v, dt); const w = h.w.length(); if (w > 0.01) h.q.premultiply(_dq.setFromAxisAngle(_v.copy(h.w).divideScalar(w), w * dt)).normalize();
    if (this.ego || !this.boden) return;
    const y = this.boden(h.p.x, h.p.z, h.ebene); if (h.p.y > y + h.r) return;
    h.p.y = y + h.r;
    if (h.v.y < -0.9) { h.v.y *= -HUELSEN.prall; h.v.x *= HUELSEN.reib; h.v.z *= HUELSEN.reib; h.w.multiplyScalar(0.6); return; }
    h.liegt = true; h.q.setFromEuler(_e.set(this.rnd() * 6, this.rnd() * 6.283, 0, 'YXZ'));   // liegt flach: Achse waagrecht, Richtung zufällig
  }
}

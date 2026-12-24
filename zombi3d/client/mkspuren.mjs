// 16.12. Gregor: „die Schüsse von Puma, Marder etc. müssen sichtbare Spuren hinterlassen“ – Einschläge der Maschinenkanonen (20–30 mm) und der Panzerkanone an Wand und Boden:
// an der Hauswand ein Krater von gut einem halben Meter (Putz abgeplatzt, Ziegel darunter, dunkles Loch, Risse, Ruß), im Boden ein aufgeworfener, verbrannter Trichter, bei Luftzündung
// ein Rußfleck mit Splitterlöchern. EIN InstancedMesh mit gerechnetem Bildblatt (4 Felder); nur in diesem Browser wie die Einschusslöcher (client/einschuesse.mjs).
// Treffer an Fahrzeugen: Loch mit blankem Rand, hängt am Modell und fährt mit.
import * as THREE from 'three';
import { SPAREN } from './sparen.mjs';
import { schnittAnwenden } from './innenschnitt.mjs';

export const MK = Object.freeze({ max: 700, wand: [0.5, 0.75], boden: [0.9, 1.35], russ: [1.2, 1.8], gross: 2.3, jeAuto: 14 });
const OHNE_KRATER = new Set(['schutt', 'ziegel', 'spur', 'bilder', 'bretter', 'estrich', 'decke', 'deckeO', 'deckeKappe', 'bueroDecke', 'plattenO', 'oberlicht', 'gel', 'kran', 'galerie']);   // Innenhaus-Netze, an denen kein Krater sitzt
const FELD = { wand: 0, wand2: 1, boden: 2, russ: 3 }, K = SPAREN ? 128 : 256;

// Bildblatt: Farbe + Deckung und Höhe (für das Relief). saat fest, damit jeder dasselbe sieht
export function blatt() { if (vorabBlatt) return vorabBlatt; const g = blattSchritte(); for (;;) { const r = g.next(); if (r.done) return r.value; } }
let vorabBlatt = null;   // 22.12. vorab in Häppchen gerechnet (spiel.mjs), damit die Auswahl bedienbar bleibt
export async function blattVorab(luft) { const g = blattSchritte(); for (;;) { const r = g.next(); if (r.done) { vorabBlatt = r.value; return; } await luft(); } }
function* blattSchritte() {
  let s = 20261216; const r = () => (s = (Math.imul(s, 1664525) + 1013904223) >>> 0) / 4294967296;
  const tab = Array.from({ length: 4096 }, r), wert = (i, j) => tab[((i & 63) * 64 + (j & 63))], glatt = t => t * t * (3 - 2 * t);
  const rausch = (x, y) => { const i = Math.floor(x), j = Math.floor(y), u = glatt(x - i), v = glatt(y - j); return (wert(i, j) * (1 - u) + wert(i + 1, j) * u) * (1 - v) + (wert(i, j + 1) * (1 - u) + wert(i + 1, j + 1) * u) * v; };
  const fbm = (x, y) => rausch(x, y) * 0.5 + rausch(x * 2.1, y * 2.1) * 0.3 + rausch(x * 4.3, y * 4.3) * 0.2, stufe = (a, b, x) => glatt(Math.max(0, Math.min(1, (x - a) / (b - a))));
  const F = new Uint8ClampedArray(4 * K * K * 4), H = new Uint8ClampedArray(F.length);
  for (let f = 0; f < 4; f++) {
    const risse = Array.from({ length: f === 2 ? 0 : 7 }, () => ({ w: r() * 6.283, l: 0.45 + r() * 0.5, k: (r() - 0.5) * 2.4 })), loecher = Array.from({ length: f === 3 ? 34 : f === 2 ? 0 : 9 }, () => { const w = r() * 6.283, a = f === 3 ? 0.12 + r() * 0.8 : 0.55 + r() * 0.38; return { x: Math.cos(w) * a, y: Math.sin(w) * a, r: 0.012 + r() * (f === 3 ? 0.035 : 0.028) }; });
    for (let j = 0; j < K; j++) { if (j % 16 === 15) yield; for (let i = 0; i < K; i++) {
      const x = (i + 0.5) / K * 2 - 1, y = (j + 0.5) / K * 2 - 1, d = Math.hypot(x, y), w = Math.atan2(y, x), o = (j * 4 * K + f * K + i) * 4, ox = x * 5 + f * 13, oy = y * 5 + 7, n = fbm(ox, oy), korn = rausch(x * 42 + f * 9, y * 42 + 3);
      const rand = fbm(Math.cos(w) * 2.2 + f * 5 + 9, Math.sin(w) * 2.2 + 9);   // ausgefranster Umriss
      let c = [0, 0, 0], a = 0, h = 0.5; const lege = (farbe, deck) => { const na = deck + a * (1 - deck); if (na > 0) c = c.map((v, k) => (farbe[k] * deck + v * a * (1 - deck)) / na); a = na; };
      if (f < 2) {
        const R = 0.40 + rand * 0.42, innen = 0.2 + rand * 0.24, loch = 0.07 + n * 0.1;
        lege([30, 27, 24], 0.5 * stufe(1.0, 0.25, d) * (0.5 + n));   // Ruß rundum
        if (d < R) { const t = 190 + korn * 40; lege([t, t * 0.965, t * 0.9], 1); h = 0.5 - 0.22 * stufe(R, R - 0.1, d); }   // frisch gebrochener Putz
        if (d < innen) {   // Ziegel mit Mörtelfugen
          const by = (y + 1) * 8, reihe = Math.floor(by), bx = (x + 1) * 3.6 + (reihe % 2) * 0.5, fuge = Math.min(by % 1, 1 - by % 1) < 0.1 || Math.min(bx % 1, 1 - bx % 1) < 0.05, m = 0.75 + korn * 0.35 + (wert(reihe, Math.floor(bx)) - 0.5) * 0.3;
          lege(fuge ? [150 * m, 143 * m, 132 * m] : [158 * m, 84 * m, 62 * m], 1); h = 0.24 - (fuge ? 0.08 : 0);
          const s0 = stufe(innen, innen * 0.35, d); lege([24, 20, 18], 0.62 * s0); h -= 0.1 * s0;
        }
        if (d < loch) { lege([5, 4, 4], 1); h = 0; }
      } else if (f === 2) {
        const R = 0.34 + rand * 0.3, strahl = Math.pow(rausch(w * 5 + 40, 3), 2);   // Trichter, Auswurf strahlenförmig
        lege([44, 37, 30], 0.75 * stufe(0.6 + 0.4 * strahl, 0.25, d) * (0.45 + n));
        if (d < R + 0.1) { const m = 0.65 + korn * 0.7; lege([78 * m, 64 * m, 49 * m], stufe(R + 0.1, R, d)); h = 0.5 + 0.32 * stufe(R + 0.1, R, d) * (0.6 + n * 0.6); }
        if (d < R) { const t = stufe(R, 0.05, d), m = 0.5 + korn * 0.6; lege([46 * m, 37 * m, 30 * m], t * 0.95); h = 0.82 - 0.8 * t; }
        if (rausch(x * 17 + 5, y * 17) > 0.8 && d > 0.2 && d < 0.85) { const m = 80 + korn * 70; lege([m, m * 0.95, m * 0.88], 0.9 * stufe(0.85, 0.6, d)); h = 0.75; }   // Steinchen
      } else lege([26, 23, 21], 0.72 * stufe(0.95, 0.1, d) * stufe(0.25, 0.6, n + (1 - d) * 0.25));
      for (const q of risse) { const dw = Math.atan2(Math.sin(w - q.w - q.k * d * 0.35), Math.cos(w - q.w - q.k * d * 0.35)), br = (Math.abs(dw) * d) + (rausch(d * 14, q.w * 9) - 0.5) * 0.022; if (d > 0.28 && d < q.l && br < 0.006 * (1.5 - d)) { lege([22, 20, 18], 0.85); h = Math.min(h, 0.3); } }
      for (const q of loecher) { const e = Math.hypot(x - q.x, y - q.y) + (korn - 0.5) * 0.02; if (e < q.r * 2.2) { const t = 175 + korn * 45; if (e > q.r) { lege([t, t * 0.96, t * 0.9], 1); h = 0.42; } else { lege([9, 8, 7], 1); h = 0.1; } } }
      const aus = stufe(1, 0.9, d); F[o] = c[0]; F[o + 1] = c[1]; F[o + 2] = c[2]; F[o + 3] = 255 * a * aus; H[o] = H[o + 1] = H[o + 2] = 255 * (0.5 + (h - 0.5) * aus); H[o + 3] = 255;
    } }
  }
  return { farbe: F, hoehe: H, b: 4 * K, h: K };
}
const textur = (daten, b, h, farbig) => { const t = new THREE.DataTexture(daten, b, h, THREE.RGBAFormat); t.colorSpace = farbig ? THREE.SRGBColorSpace : THREE.NoColorSpace; t.magFilter = THREE.LinearFilter; t.minFilter = THREE.LinearMipmapLinearFilter; t.generateMipmaps = true; t.anisotropy = 4; t.needsUpdate = true; return t; };

const Z = new THREE.Vector3(0, 0, 1), Q = new THREE.Quaternion(), R = new THREE.Quaternion(), N = new THREE.Vector3(), P = new THREE.Vector3(), S = new THREE.Vector3(), M = new THREE.Matrix4();
const zwischen = ([a, b]) => a + Math.random() * (b - a);

export class MkSpuren {
  // einschuesse: client/einschuesse.mjs (Suche nach der gezeichneten Wand, Geländenormale)
  constructor(scene, einschuesse) {
    this.e = einschuesse; this.n = 0; this.max = MK.max; const B = blatt();
    const mat = new THREE.MeshStandardMaterial({ map: textur(B.farbe, B.b, B.h, true), ...(SPAREN ? {} : { bumpMap: textur(B.hoehe, B.b, B.h, false), bumpScale: 5 }), transparent: true, depthWrite: false, roughness: 0.95, polygonOffset: true, polygonOffsetFactor: -4, polygonOffsetUnits: -4 });
    mat.onBeforeCompile = sh => { sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nattribute float aFeld;').replace('#include <uv_vertex>', '#include <uv_vertex>\n vMapUv = vec2((uv.x + aFeld) * 0.25, uv.y);\n#ifdef USE_BUMPMAP\n vBumpMapUv = vMapUv;\n#endif'); };
    mat.customProgramCacheKey0 = () => 'mkspur'; schnittAnwenden(mat, true);   // 19.12. Gregor: reißt der Treffer ein Wandloch, bleibt vom Krater nur der Kranz um den Durchbruch (im Loch verworfen)
    const geo = new THREE.PlaneGeometry(1, 1); this.feld = new THREE.InstancedBufferAttribute(new Float32Array(this.max), 1); geo.setAttribute('aFeld', this.feld);
    this.mesh = new THREE.InstancedMesh(geo, mat, this.max); this.mesh.count = 0; this.mesh.frustumCulled = false; this.mesh.receiveShadow = true; this.mesh.renderOrder = 1; this.mesh.name = 'mkspuren'; scene.add(this.mesh);
    this.strahl = new THREE.Raycaster(); this.lochGeo = null;
  }
  legen(p, n, art, groesse) {
    const i = this.n++ % this.max; Q.setFromUnitVectors(Z, N.set(...n)); Q.multiply(R.setFromAxisAngle(Z, art === 'boden' || art === 'russ' ? Math.random() * 6.283 : (Math.random() - 0.5) * 0.2));   // Wand: Ziegel bleiben waagerecht
    P.set(p[0] + n[0] * 0.006, p[1] + n[1] * 0.006 + (art === 'boden' ? 0.02 : 0), p[2] + n[2] * 0.006); this.mesh.setMatrixAt(i, M.compose(P, Q, S.set(groesse, groesse, 1)));
    this.feld.setX(i, art === 'wand' && Math.random() < 0.5 ? FELD.wand2 : FELD[art]); for (const [a, g] of [[this.mesh.instanceMatrix, 16], [this.feld, 1]]) { a.addUpdateRange?.(i * g, g); a.needsUpdate = true; }
    this.mesh.count = Math.min(this.n, this.max);
  }
  // Einschlag an der Hauswand am Punkt p, Flugrichtung d; ohne gezeichnete Wand dort nichts (nie in der Luft). → true, wenn gezeichnet
  wand(p, d, art = 'wand', groesse = zwischen(MK[art])) {
    const w = this.e.wandFlaeche(p, d); if (!w || Math.abs(w.n[1]) > 0.8) return false;
    // ragt das Bild über eine Ecke oder ein Fenster hinaus, kleiner zeichnen
    const [nx, , nz] = w.n, l = Math.hypot(nx, nz) || 1, tx = nz / l, tz = -nx / l, eben = q => [[tx, 0, tz], [-tx, 0, -tz], [0, 1, 0], [0, -1, 0]].every(([a, b, c]) => { const v = [w.p[0] + a * q, w.p[1] + b * q, w.p[2] + c * q], g = this.e.wandFlaeche(v, [-w.n[0], -w.n[1], -w.n[2]]); return g && Math.abs((g.p[0] - w.p[0]) * w.n[0] + (g.p[1] - w.p[1]) * w.n[1] + (g.p[2] - w.p[2]) * w.n[2]) < 0.04; });
    let s = groesse; for (let k = 0; k < 3 && !eben(s * 0.42); k++) s *= 0.62;
    this.legen(w.p, w.n, art, s); return true;
  }
  boden(p, groesse = zwischen(MK.boden)) { const n = this.e.normale(p, [0, -1, 0], 'boden', new THREE.Vector3()).toArray(); this.legen([p[0], this.e.gelaende?.terrainAn(p[0], p[2]) ?? p[1], p[2]], n, 'boden', groesse); }
  // Treffer am Fahrzeug: o = Darstellung (client/fahrzeugdarstellung.mjs: innen, klon), m = Mündung, p = Einschlag; hängt am Modell, verschwindet mit ihm beim Ausbrennen
  auto(o, m, p) {
    if (!o?.klon || !o.innen?.visible) return false; const d = new THREE.Vector3(...p).sub(m).normalize(); this.strahl.set(new THREE.Vector3(...p).addScaledVector(d, -4), d); this.strahl.far = 9;
    const t = this.strahl.intersectObject(o.klon, true).find(h => h.object.isMesh && h.face && h.object.visible); if (!t) return false;
    if (!this.lochGeo) {
      const c = document.createElement('canvas'); c.width = c.height = 64; const g = c.getContext('2d'), zacke = (a, b, n, f) => { g.beginPath(); for (let i = 0; i < n; i++) { const w = i / n * 6.283, r = a + Math.random() * (b - a); g.lineTo(32 + Math.cos(w) * r, 32 + Math.sin(w) * r); } g.closePath(); g.fillStyle = f; g.fill(); };
      zacke(22, 31, 22, 'rgba(22,20,18,.75)'); zacke(13, 20, 16, 'rgb(176,178,182)'); zacke(9, 13, 12, 'rgb(4,4,5)'); const x = new THREE.CanvasTexture(c); x.colorSpace = THREE.SRGBColorSpace;
      this.lochGeo = new THREE.PlaneGeometry(1, 1); this.lochMat = new THREE.MeshStandardMaterial({ map: x, transparent: true, depthWrite: false, roughness: 0.6, metalness: 0.2, polygonOffset: true, polygonOffsetFactor: -4, polygonOffsetUnits: -4 });
    }
    const n = t.face.normal.clone().transformDirection(t.object.matrixWorld); if (n.dot(d) > 0) n.negate();
    const loch = new THREE.Mesh(this.lochGeo, this.lochMat); loch.name = 'mkloch'; loch.position.copy(t.point).addScaledVector(n, 0.012); loch.quaternion.setFromUnitVectors(Z, n); loch.scale.setScalar(0.14 + Math.random() * 0.08);
    const alle = o.mkLoecher ??= []; if (alle.length >= MK.jeAuto) alle.shift().removeFromParent(); alle.push(loch); o.innen.attach(loch); return true;
  }
  // 19.12. Gregor: „die Einschusslöcher vom Leopard sollten hinten an der Innenwand liegen, denn vorne ist ja die Wand durchbrochen“ – neues Wandloch in der
  // Außenwand (gemeinsam/wandloch.mjs lochSetzen, nach außen zeigt n): das Geschoss fliegt weiter ins Haus, Krater an der ersten Wand dahinter. g: gebautes Innenhaus
  // (client/innenhaus.mjs gebaut.get(hk): meshes nach Namen), yf: Hausboden
  innenKrater(g, loch, yf) {
    if (!g?.meshes || !loch?.aus) return false;
    const ziele = Object.entries(g.meshes).filter(([n, m]) => m?.isMesh && !OHNE_KRATER.has(n)).map(([, m]) => m); if (!ziele.length) return false;
    g.gr.updateMatrixWorld(true);
    const nw = h => h.face.normal.clone().transformDirection(h.object.matrixWorld), O = new THREE.Vector3(), D = new THREE.Vector3();
    const erster = (o, d, near, far) => { this.strahl.set(o, d); this.strahl.near = near; this.strahl.far = far; return this.strahl.intersectObjects(ziele, false).find(h => h.face); };
    for (let versuch = 0; versuch < 4; versuch++) {
      const y = yf + 0.9 + Math.random() * 0.5, s = (Math.random() - 0.5) * loch.b * 0.4, r = (Math.random() - 0.5) * 0.5;
      const dx = -loch.nx + loch.ux * r, dz = -loch.nz + loch.uz * r, l = Math.hypot(dx, dz);   // nicht immer genau senkrecht hinein
      const t = erster(O.set(loch.x + loch.ux * s, y, loch.z + loch.uz * s), D.set(dx / l, -0.03, dz / l), (loch.d ?? 0.3) / 2 + 0.4, 14); if (!t) continue;
      const n = nw(t); if (Math.abs(n.y) > 0.4 || Math.abs(n.x * dx + n.z * dz) / l < 0.5) continue;   // nur eine der Flugbahn zugewandte Wand (nicht längs gestreift)
      if (n.x * dx + n.z * dz > 0) n.negate();
      // liegt das Bild ganz auf dieser Wand? Sonst kleiner (wie wand() an der Außenhaut)
      const tx = n.z, tz = -n.x, eben = q => [[tx, 0, tz], [-tx, 0, -tz], [0, 1, 0], [0, -1, 0]].every(([a, b, c]) => {
        const h = erster(O.set(t.point.x + a * q + n.x * 0.25, t.point.y + b * q, t.point.z + c * q + n.z * 0.25), D.set(-n.x, 0, -n.z), 0, 0.5); return !!h && Math.abs(h.distance - 0.25) < 0.06; });
      let gr = MK.gross * (0.45 + Math.random() * 0.15); for (let k = 0; k < 3 && !eben(gr * 0.42); k++) gr *= 0.62;
      if (!eben(gr * 0.42)) continue;
      this.legen(t.point.toArray(), n.toArray(), 'wand', gr); return true;
    }
    return false;
  }
  // 19.12. Kranz um einen frischen Durchbruch in der Außenwand: Ruß, Splitterlöcher und Abplatzer rund um den Rand (was ins Loch ragt, verwirft schnittAnwenden)
  lochKranz(loch, yf) {
    if (!loch?.aus) return false;
    const d = [-loch.nx, 0, -loch.nz], bei = (u, y) => this.e.wandFlaeche([loch.x + loch.nx * 0.3 + loch.ux * u, yf + y, loch.z + loch.nz * 0.3 + loch.uz * u], d);
    // Wandebene neben dem Loch suchen (in der Mitte lag oft ein Fenster – dort hat die Außenhaut keine Fläche)
    const h = [[0, 1.2], [loch.b / 2 + 0.7, 1.2], [-loch.b / 2 - 0.7, 1.2], [0, 2.6], [loch.b / 2 + 0.7, 2.4], [-loch.b / 2 - 0.7, 2.4]].map(([u, y]) => bei(u, y)).find(Boolean);
    if (!h || Math.abs(h.n[1]) > 0.3) return false;
    const [nx, , nz] = h.n, ab = (loch.x - h.p[0]) * nx + (loch.z - h.p[2]) * nz, p = [loch.x - nx * ab, yf, loch.z - nz * ab];   // Lochmitte (Boden) auf der Außenhaut
    // Ruß mit Splitterlöchern in normaler Größe rund um den Rand (im Loch verworfen), dazu ein paar Abplatzer
    const tx = nz, tz = -nx, H = 2.2, hb = loch.b / 2; let n = 0;
    const stellen = [[-hb - 0.2, 0.7], [hb + 0.2, 1.25], [-hb + 0.1, H + 0.15], [hb - 0.1, H + 0.2], [-hb * 0.3, H + 0.3], [hb * 0.35, H + 0.25]];   // Seiten, obere Ecken, über dem Sturz
    for (const [u, y] of stellen) {
      const q = [p[0] + tx * (u + (Math.random() - 0.5) * 0.3), p[1] + y + (Math.random() - 0.5) * 0.25, p[2] + tz * (u + (Math.random() - 0.5) * 0.3)];
      if (!this.e.wandFlaeche([q[0] + nx * 0.1, q[1], q[2] + nz * 0.1], d)) continue;   // dort keine Wand (Fenster, Hausecke)
      this.legen(q, h.n, 'russ', zwischen(MK.russ)); n++;
      if (Math.random() < 0.25) this.legen([q[0] + tx * (Math.random() - 0.5) * 0.6, q[1] + (Math.random() - 0.5) * 0.5, q[2] + tz * (Math.random() - 0.5) * 0.6], h.n, 'wand', zwischen(MK.wand));
    }
    return n > 0;
  }
  alleLoeschen() { this.n = 0; this.mesh.count = 0; }
}

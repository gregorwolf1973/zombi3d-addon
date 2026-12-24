// 0.99.11 Gregor: „Die Einschusslöcher sollen echter aussehen … sie sollten nicht verschwinden, können sie grafiksparend werden, z. B. einfach schwarze Löcher?“
// Bleibende Einschusslöcher an Wänden, Bäumen und im Boden: EIN InstancedMesh (ein Zeichenaufruf) mit einem gerechneten Bildblatt (8 Felder).
// Die Fläche liegt an der Wand an: Die gezeichneten Hauswände stehen je nach Haus bis zu einigen Dezimetern vor der Kollisionslinie, deshalb sucht ein kurzer Strahl
// längs des Schusses die nächste Wandfläche im Hausnetz der Kachel (Dreiecke je 6-m-Feld zwischengespeichert). Ohne Netz: Wandrichtung aus zwei Hilfsstrahlen.
// Bis EINSCHUSS.max Löcher je Spiel (danach ersetzt jedes neue das älteste); nur in diesem Browser, nicht für später Beitretende.
import * as THREE from 'three';
import { schnittAnwenden } from './innenschnitt.mjs';

// 22.12. Gregor: „verbessere noch die Schussereignisse an den Hauswänden“ – vorher saßen auf jeder Wand dieselben hellgrauen Zackenflecken. Jetzt erkennt der Treffer am
// Hausnetz, woraus die Wand ist (Putz, Klinker, Holz, Blech, Beton, Dachziegel) und welche Farbe sie hat; das Loch hat einen dunklen Kern, einen Krater mit Licht von
// oben, abgeplatzte Ränder, Haarrisse und einen Hof aus Staub, der nach unten ausläuft (weich ausgeblendet). Die Farbe je Loch ist die des Bruchs (Mörtel, Ziegel, Holz, Metall).
export const EINSCHUSS = Object.freeze({
  max: 6000,
  form: { putz: 0, stein: 3, klinker: 4, ziegel: 4, holz: 5, blech: 6, erde: 7 },   // Feld im Bildblatt; Putz hat drei Formen (0–2)
  groesse: { putz: 0.27, stein: 0.22, klinker: 0.22, ziegel: 0.25, holz: 0.19, blech: 0.12, erde: 0.18 },   // m Kantenlänge der Fläche (der Krater ist etwa ein Drittel davon, der Rest Staubhof)
  farbe: { putz: [0.46, 0.43, 0.38], stein: [0.42, 0.41, 0.39], klinker: [0.5, 0.2, 0.11], ziegel: [0.45, 0.17, 0.09], holz: [0.42, 0.275, 0.14], blech: [0.55, 0.56, 0.58], erde: [0.16, 0.125, 0.09] },   // linear: Farbe des Bruchs
});
const FELD = 160, SPALTEN = 4, ZEILEN = 2;
// Ein Bildpunkt eines Felds: x, y in −1…1 (y nach oben), f = Feld → [Helligkeit (× Bruchfarbe), Deckkraft]
const zf = (a, b) => { const v = Math.sin(a * 127.1 + b * 311.7) * 43758.5453; return v - Math.floor(v); };
const rausch = (x, y) => { const i = Math.floor(x), j = Math.floor(y), u = x - i, v = y - j, a = u * u * (3 - 2 * u), b = v * v * (3 - 2 * v); return (zf(i, j) * (1 - a) + zf(i + 1, j) * a) * (1 - b) + (zf(i, j + 1) * (1 - a) + zf(i + 1, j + 1) * a) * b; };
const st = (a, b, x) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
export function lochPunkt(f, x, y) {
  const r = Math.hypot(x, y), w = Math.atan2(y, x), sa = f * 17.3, korn = rausch(x * 24 + sa, y * 24 - sa);
  const rand = (fq, n = 0) => rausch(Math.cos(w) * fq + sa + n * 9, Math.sin(w) * fq - sa);   // ringsum stetig
  if (f === 5) {   // Holz: Kern, einzelne spitze Splitter längs der Faser (senkrecht), frisches helles Holz
    const kern = 1 - st(0.08, 0.16, Math.hypot(x * 1.1, y * 0.75) + 0.06 * (rand(3) - 0.5)); let a = 0, h = 0.6;
    for (let i = 0; i < 11; i++) {
      const cx = (i - 5) * 0.052 + 0.03 * (zf(i, 3.3) - 0.5), L = (0.22 + 0.75 * zf(i, y > 0 ? 1.7 : 8.1)) * Math.exp(-((cx / 0.21) ** 2)), b = (0.03 + 0.03 * zf(i, 5.9)) * (1 - Math.abs(y) / L);
      if (b <= 0) continue; const q = (1 - st(b * 0.55, b, Math.abs(x - cx - 0.03 * Math.sin(y * 5 + i)))) * (1 - 0.4 * st(L * 0.5, L, Math.abs(y))); if (q > a) { a = q; h = 0.45 + 0.75 * zf(i, 7.7) + 0.3 * (korn - 0.5); }
    }
    h *= 0.55 + 0.45 * st(0.1, 0.4, r); return [h * (1 - kern) + 0.02 * kern, Math.max(kern, a * 0.95)];
  }
  if (f === 6) {   // Blech: rundes Loch, nach innen gebogener blanker Rand (oben Schatten, unten Glanz), abgesprungener Lack
    const R = 0.34 + 0.03 * (rand(2) - 0.5), kern = 1 - st(R - 0.05, R, r), ring = st(R - 0.04, R + 0.02, r) * (1 - st(R + 0.12, R + 0.2, r)), lack = 1 - st(0.62, 0.74, r + 0.3 * (rand(3, 1) - 0.5)), hof = 0.35 * (1 - st(0.6, 1, r));
    const licht = 0.85 - 0.75 * (y / (r + 1e-3)) * ring + 0.25 * (korn - 0.5); return [Math.max(0.02, licht * (1 - kern)), Math.max(kern, ring, lack * 0.9, hof * 0.4)];
  }
  if (f === 7) {   // Erde: dunkles Loch mit aufgeworfenem Rand
    const R = 0.36 + 0.3 * rand(2.2), kern = 1 - st(R * 0.35, R * 0.75, r), a = 1 - st(R + 0.05, R + 0.3, r + 0.25 * (korn - 0.5)); return [(0.75 + 0.5 * korn) * (1 - 0.9 * kern), a * 0.92];
  }
  // Putz (0–2), Beton (3), Klinker und Dachziegel (4): Krater mit abgeplatzten Stücken, dunkler Kern, Staubhof
  const hart = f >= 3, B = f === 4 ? 0.3 : hart ? 0.33 : 0.31;
  let R = B * (0.72 + 0.62 * rand(1.6)) + 0.05 * (rand(5, 1) - 0.5);
  for (let i = 0; i < 2 + f % 2; i++) { const wi = 6.283 * zf(sa + i, 2.1), d = B * (0.75 + 0.35 * zf(sa, i + 4)), rr = B * (0.4 + 0.3 * zf(i, sa + 7)), dd = Math.hypot(x - Math.cos(wi) * d, y - Math.sin(wi) * d) + 0.05 * (korn - 0.5); if (dd < rr) R = Math.max(R, r + (rr - dd)); }   // abgeplatzte Schollen
  const t = r / R, innen = 1 - st(0.93, 1.02, t), K = f === 4 ? 0.3 : 0.26, kern = 1 - st(K - 0.06, K + 0.1, t + 0.18 * (rausch(x * 9 + sa, y * 9) - 0.5));
  const steil = st(0.25, 0.6, t) * (1 - 0.35 * st(0.8, 1, t)), licht = 0.95 - 0.5 * (y / (r + 1e-3)) * steil + 0.4 * (korn - 0.5) + 0.2 * (rausch(x * 7 - sa, y * 7) - 0.5);   // Licht von oben: obere Kraterwand im Schatten, untere hell
  let h = licht * (0.55 + 0.45 * st(0.25, 0.75, t)) * (1 - kern) + 0.02 * kern, a = innen;
  if (t > 0.93) {   // außerhalb: heller Bruchrand, Haarrisse, Staubhof (nach unten länger)
    const lippe = 1 - st(1, 1.1, t); let riss = 0;
    for (let i = 0; i < 4; i++) { const wi = 6.283 * zf(i * 3.1 + sa, 5.5), l = R + 0.12 + 0.3 * zf(sa, i * 2.7), ab = Math.abs(Math.atan2(Math.sin(w - wi - 0.25 * (rausch(r * 6, i + sa) - 0.5)), Math.cos(w - wi - 0.25 * (rausch(r * 6, i + sa) - 0.5)))) * r; if (r < l) riss = Math.max(riss, (1 - st(0.006, 0.022, ab)) * (1 - st(l - 0.15, l, r))); }
    const lauf = y < 0 ? 0.35 * (1 - st(0.05, 0.3, Math.abs(x) + 0.12 * (korn - 0.5))) : 0, hof = (0.5 * Math.exp(-(r - R) / 0.16) + lauf * (1 - st(0.45, 0.98, -y))) * (0.55 + 0.7 * rausch(x * 6 + sa, y * 6)) * (1 - st(0.75, 0.98, r)) * (hart ? 0.75 : 1);
    const da = Math.max(lippe * 0.9, hof, riss * 0.75), hh = riss * 0.75 >= Math.max(lippe * 0.9, hof) ? 0.18 : 1.35 + 0.25 * (korn - 0.5);
    h = h * innen + hh * (1 - innen); a = Math.max(innen, da);
  }
  return [h, a];
}
function atlas() {
  const W = FELD * SPALTEN, H = FELD * ZEILEN, px = new Uint8Array(W * H * 4);
  for (let f = 0; f < SPALTEN * ZEILEN; f++) for (let j = 0; j < FELD; j++) for (let i = 0; i < FELD; i++) {
    const [h, a] = lochPunkt(f, (i + 0.5) / FELD * 2.04 - 1.02, (j + 0.5) / FELD * 2.04 - 1.02), o = (((f / SPALTEN | 0) * FELD + j) * W + (f % SPALTEN) * FELD + i) * 4, v = Math.round(Math.min(1, Math.max(0, h / 1.6)) ** (1 / 2.2) * 255);
    px[o] = px[o + 1] = px[o + 2] = v; px[o + 3] = Math.round(Math.min(1, Math.max(0, a)) * 255);
  }
  const t = new THREE.DataTexture(px, W, H); t.colorSpace = THREE.SRGBColorSpace; t.magFilter = THREE.LinearFilter; t.minFilter = THREE.LinearMipmapLinearFilter; t.generateMipmaps = true; t.anisotropy = 4; t.needsUpdate = true; return t;
}

const Q = new THREE.Quaternion(), M = new THREE.Matrix4(), S = new THREE.Vector3(), P = new THREE.Vector3(), N = new THREE.Vector3(), Z = new THREE.Vector3(0, 0, 1), R = new THREE.Quaternion();

export class Einschuesse {
  constructor(scene, max = EINSCHUSS.max) {
    this.max = max; this.n = 0; this.kollision = null; this.gelaende = null; this.netzeAn = null; this.felder = new Map();   // netzeAn(x, z) → Häusernetze (client/spiel.mjs)
    const mat = new THREE.MeshLambertMaterial({ map: atlas(), color: new THREE.Color(1.6, 1.6, 1.6), transparent: true, depthWrite: false, alphaTest: 0.02, polygonOffset: true, polygonOffsetFactor: -4, polygonOffsetUnits: -4 });
    mat.onBeforeCompile = sh => {
      sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nattribute float aForm;')
        .replace('#include <uv_vertex>', '#include <uv_vertex>\n#ifdef USE_MAP\n vMapUv = (vec2(mod(aForm, 4.0), floor(aForm / 4.0)) + 0.01 + 0.98 * vMapUv) * vec2(0.25, 0.5);\n#endif');
    };
    mat.customProgramCacheKey0 = () => 'einschuss2'; schnittAnwenden(mat, true);   // 19.12. Gregor: in einem Wandloch (und im aufgeschnittenen Haus) verschwinden sie mit der Wand
    const geo = new THREE.PlaneGeometry(1, 1); this.form = new THREE.InstancedBufferAttribute(new Float32Array(max), 1); geo.setAttribute('aForm', this.form);
    this.mesh = new THREE.InstancedMesh(geo, mat, max); this.mesh.count = 0; this.mesh.frustumCulled = false; this.mesh.receiveShadow = true;
    this.mesh.instanceColor = new THREE.InstancedBufferAttribute(new Float32Array(max * 3).fill(1), 3);
    this.mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    scene.add(this.mesh);
  }
  // 24.12. Einschlag in der Tiefgarage: Richtung der getroffenen Fläche (gemeinsam/tiefgarage.mjs normaleAn) oder null (an der Oberfläche)
  unten(p, d) {
    const tg = this.gelaende?.tg; if (!tg?.nah(p[0], p[2]) || !tg.untenAn(p[0] - (d?.[0] ?? 0) * 0.1, p[1] - (d?.[1] ?? 0) * 0.1, p[2] - (d?.[2] ?? 0) * 0.1)) return null;
    return tg.normaleAn(p) ?? (d ? [-d[0], -d[1], -d[2]] : [0, 1, 0]);
  }
  // Wandrichtung am Treffer: zwei waagrechte Hilfsstrahlen 0,2 m links/rechts parallel zum Schuss; ohne zwei Treffer zeigt das Loch zum Schützen
  normale(p, d, art, aus) {
    const tn = this.unten(p, d); if (tn) return aus.set(...tn);
    if (art === 'boden') { const g = this.gelaende; if (g) { const e = 0.3, h = x => g.hoeheAn(x[0], x[1]); aus.set(h([p[0] - e, p[2]]) - h([p[0] + e, p[2]]), 2 * e, h([p[0], p[2] - e]) - h([p[0], p[2] + e])).normalize(); } else aus.set(0, 1, 0); return aus; }
    const l = Math.hypot(d[0], d[2]); if (l < 1e-4) return aus.set(-d[0], -d[1], -d[2]).normalize();
    const ux = d[0] / l, uz = d[2] / l;
    if (art === 'wand' && this.kollision) {
      const tr = [];
      for (const s of [-0.2, 0.2]) {
        const ax = p[0] - ux * 1.2 - uz * s, az = p[2] - uz * 1.2 + ux * s, bx = p[0] + ux * 0.8 - uz * s, bz = p[2] + uz * 0.8 + ux * s;
        const t = this.kollision.strahl(ax, az, bx, bz); if (t > 0 && t < 1) tr.push([ax + (bx - ax) * t, az + (bz - az) * t]);
      }
      if (tr.length === 2) {
        let nx = -(tr[1][1] - tr[0][1]), nz = tr[1][0] - tr[0][0]; const nl = Math.hypot(nx, nz);
        if (nl > 1e-3) { nx /= nl; nz /= nl; if (nx * ux + nz * uz > 0) { nx = -nx; nz = -nz; } if (nx * -ux + nz * -uz > 0.15) return aus.set(nx, 0, nz); }
      }
    }
    return aus.set(-ux, 0, -uz);
  }
  // Dreiecke der Häusernetze im 6-m-Feld um (x, z) (± 1 m), 15 s gemerkt (MG-Garben treffen oft dieselbe Wand)
  feld(x, z) {
    const fx = Math.floor(x / 6), fz = Math.floor(z / 6), k = fx * 100003 + fz, jetzt = performance.now(); let f = this.felder.get(k);
    if (f && jetzt - f.t < 15000) return f.d;
    const x0 = fx * 6 - 1, x1 = fx * 6 + 7, z0 = fz * 6 - 1, z1 = fz * 6 + 7, d = [], von = [];
    for (const m of this.netzeAn?.(x, z) ?? []) {
      const P = m.geometry?.attributes?.position?.array, I = m.geometry?.index?.array; if (!P || !I) continue;
      for (let i = 0; i < I.length; i += 3) {
        const a = I[i] * 3, b = I[i + 1] * 3, c = I[i + 2] * 3;
        if ((P[a] < x0 && P[b] < x0 && P[c] < x0) || (P[a] > x1 && P[b] > x1 && P[c] > x1) || (P[a + 2] < z0 && P[b + 2] < z0 && P[c + 2] < z0) || (P[a + 2] > z1 && P[b + 2] > z1 && P[c + 2] > z1)) continue;
        d.push(P[a], P[a + 1], P[a + 2], P[b], P[b + 1], P[b + 2], P[c], P[c + 1], P[c + 2]); von.push([m, I[i], I[i + 1], I[i + 2]]);
      }
    }
    if (this.felder.size > 60) this.felder.delete(this.felder.keys().next().value);
    const F = new Float32Array(d); F.von = von; this.felder.set(k, f = { t: jetzt, d: F }); return f.d;
  }
  // gezeichnete Wand längs des Schusses (von 2,5 m davor bis 0,3 m dahinter): die dem Kollisionstreffer nächste Fläche, die zum Schützen zeigt → { p, n } oder null
  wandFlaeche(p, d) {
    const l = Math.hypot(d[0], d[1], d[2]); if (l < 1e-4 || !this.netzeAn) return null;
    const ux = d[0] / l, uy = d[1] / l, uz = d[2] / l, ox = p[0] - ux * 2.5, oy = p[1] - uy * 2.5, oz = p[2] - uz * 2.5, T = this.feld(p[0], p[2]);
    let best = null, bestAb = 0.9;
    for (let i = 0; i < T.length; i += 9) {
      const e1x = T[i + 3] - T[i], e1y = T[i + 4] - T[i + 1], e1z = T[i + 5] - T[i + 2], e2x = T[i + 6] - T[i], e2y = T[i + 7] - T[i + 1], e2z = T[i + 8] - T[i + 2];
      let nx = e1y * e2z - e1z * e2y, ny = e1z * e2x - e1x * e2z, nz = e1x * e2y - e1y * e2x; const nl = Math.hypot(nx, ny, nz); if (nl < 1e-9) continue;
      nx /= nl; ny /= nl; nz /= nl; let dn = ux * nx + uy * ny + uz * nz; if (Math.abs(dn) < 0.08) continue;
      if (dn > 0) { nx = -nx; ny = -ny; nz = -nz; dn = -dn; }   // Fläche zum Schützen
      const t = ((T[i] - ox) * nx + (T[i + 1] - oy) * ny + (T[i + 2] - oz) * nz) / dn; if (t < 0 || t > 2.8) continue;
      const qx = ox + ux * t, qy = oy + uy * t, qz = oz + uz * t, rx = qx - T[i], ry = qy - T[i + 1], rz = qz - T[i + 2];
      const d11 = e1x * e1x + e1y * e1y + e1z * e1z, d12 = e1x * e2x + e1y * e2y + e1z * e2z, d22 = e2x * e2x + e2y * e2y + e2z * e2z, r1 = rx * e1x + ry * e1y + rz * e1z, r2 = rx * e2x + ry * e2y + rz * e2z, de = d11 * d22 - d12 * d12;
      if (Math.abs(de) < 1e-12) continue; const v = (d22 * r1 - d12 * r2) / de, w = (d11 * r2 - d12 * r1) / de; if (v < -1e-4 || w < -1e-4 || v + w > 1 + 1e-4) continue;
      const ab = Math.abs(t - 2.5); if (ab < bestAb) { bestAb = ab; best = { p: [qx, qy, qz], n: [nx, ny, nz], i: i / 9, v, w }; }
    }
    return best;
  }
  // 22.12. getroffene Hauswand: { p, n, stoff, farbe (Wand), bruch (Farbe des Bruchs) } oder null; stoff und Farbe aus den Ecken des Dreiecks (dieselben Werte wie im Wand-Shader, client/haeuser.mjs)
  wandTreffer(p, d) {
    const tn = this.unten(p, d); if (tn) return { p: [...p], n: tn, stoff: 'stein', farbe: [0.62, 0.61, 0.58], bruch: [0.36, 0.35, 0.33] };   // Sichtbeton, weiß gestrichen
    const w = this.wandFlaeche(p, d); if (!w) return null; const von = this.feld(p[0], p[2]).von?.[w.i]; let stoff = 'putz', farbe = null;
    if (von) {
      const [m, a, b, c] = von, A = m.geometry.attributes, C = A.color, y = A.uv ? A.uv.getY(a) + (A.uv.getY(b) - A.uv.getY(a)) * w.v + (A.uv.getY(c) - A.uv.getY(a)) * w.w : 1;
      if (C) { const g = C.array instanceof Uint8Array && m.name === 'wand' ? 2.2 : 1; farbe = [C.getX(a), C.getY(a), C.getZ(a)].map(q => Math.max(0, q) ** g); }
      if (m.name === 'wand') {
        const mt = (A.wm?.getW(a) ?? 0) % 10, S = A.aStil, fa = Math.round(A.aFa?.getX(a) ?? 0) % 10, kl = S?.getZ(a) ?? 0;
        if (mt >= 0.5 && mt <= 1.5 || mt > 2.5 && y > A.wm.getZ(a) - 0.04) stoff = 'holz'; else if (mt > 1.5 && mt < 2.5 || fa === 1 || fa === 3) stoff = 'blech'; else if (fa === 2) stoff = 'stein';
        else if ((S?.getY(a) ?? 0) > 0.5 && y > 2.85) { stoff = 'holz'; farbe = [0.2, 0.11, 0.055]; } else if (kl > 1.5 || kl > 0.5 && y < 0.95) { stoff = 'klinker'; farbe = S.getW(a) % 2 > 0.5 ? [0.47, 0.29, 0.13] : [0.38, 0.1, 0.06]; }
      } else stoff = { dach: 'ziegel', kies: 'stein', flach: 'stein', holz: 'holz', blech: 'blech' }[m.name] ?? 'putz';
    }
    const B = EINSCHUSS.farbe[stoff], F = farbe ?? B, teil = stoff === 'putz' ? 0.3 : stoff === 'holz' ? 0.2 : stoff === 'blech' ? 0.15 : 0.35;
    return { ...w, stoff, farbe: F, bruch: B.map((q, i) => q * (1 - teil) + F[i] * teil) };
  }
  // Loch an Punkt p ([x, y, z]), Schussrichtung d, art 'wand' | 'baum' | 'boden', m = Stoff (client/wirkungen.mjs: putz, stein, holz, blech, erde)
  // wand: Ergebnis von wandTreffer (null = keine gefunden; weggelassen: selbst suchen)
  setzen(p, d, art, m, wand = undefined) {
    if (!p || !p.every(Number.isFinite)) return;
    const w = art === 'wand' && m !== 'blech' ? (wand === undefined ? this.wandTreffer(p, d ?? [0, 0, 0]) : wand) : null; if (w) p = w.p;
    const stoff = art === 'baum' ? 'holz' : art === 'boden' ? (this.unten(p, d) ? 'stein' : 'erde') : w?.stoff ?? (EINSCHUSS.form[m] != null ? m : 'stein');
    const i = this.n % this.max, n = w ? N.set(...w.n) : this.normale(p, d ?? [0, 0, 0], art, N), z = Math.random;
    // Wände: oben bleibt oben (der Krater ist von oben beleuchtet, der Staub läuft nach unten); Holzverschalung liegt quer, am Baum steht die Faser senkrecht
    Q.setFromUnitVectors(Z, n); R.setFromAxisAngle(Z, art === 'boden' ? z() * 6.283 : (z() - 0.5) * 0.35 + (stoff === 'holz' && w ? Math.PI / 2 : 0)); Q.multiply(R);
    const s = EINSCHUSS.groesse[stoff] * (0.75 + z() * 0.5);
    P.set(p[0] + n.x * 0.004, p[1] + n.y * 0.004, p[2] + n.z * 0.004); M.compose(P, Q, S.set(s * (0.88 + z() * 0.24), s, s));
    this.mesh.setMatrixAt(i, M); const f = w?.bruch ?? EINSCHUSS.farbe[stoff], k = 0.88 + z() * 0.24; this.mesh.instanceColor.setXYZ(i, f[0] * k, f[1] * k, f[2] * k); this.form.setX(i, stoff === 'putz' ? Math.floor(z() * 3) : EINSCHUSS.form[stoff]);
    for (const [a, g] of [[this.mesh.instanceMatrix, 16], [this.mesh.instanceColor, 3], [this.form, 1]]) { a.addUpdateRange?.(i * g, g); a.needsUpdate = true; }
    this.n++; this.mesh.count = Math.min(this.n, this.max);
  }
  alleLoeschen() { this.n = 0; this.mesh.count = 0; }
}

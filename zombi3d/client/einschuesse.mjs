// 0.99.11 Gregor: „Die Einschusslöcher sollen echter aussehen … sie sollten nicht verschwinden, können sie grafiksparend werden, z. B. einfach schwarze Löcher?“
// Bleibende Einschusslöcher an Wänden, Bäumen und im Boden: EIN InstancedMesh (ein Zeichenaufruf) mit einem kleinen Texturatlas (4 Formen):
// 0 Putz/Stein: dunkler Kern, grauer Krater, heller abgeplatzter Rand · 1 Holz: Kern mit Splittern längs · 2 Blech: rundes Loch mit blankem Rand · 3 Erde: dunkler Fleck.
// Die Fläche liegt an der Wand an: Die gezeichneten Hauswände stehen je nach Haus bis zu einigen Dezimetern vor der Kollisionslinie, deshalb sucht ein kurzer Strahl
// längs des Schusses die nächste Wandfläche im Hausnetz der Kachel (Dreiecke je 6-m-Feld zwischengespeichert). Ohne Netz: Wandrichtung aus zwei Hilfsstrahlen.
// Bis EINSCHUSS.max Löcher je Spiel (danach ersetzt jedes neue das älteste); nur in diesem Browser, nicht für später Beitretende.
import * as THREE from 'three';
import { schnittAnwenden } from './innenschnitt.mjs';

export const EINSCHUSS = Object.freeze({
  max: 6000,
  form: { putz: 0, stein: 0, holz: 1, blech: 2, erde: 3 },
  groesse: { putz: 0.12, stein: 0.1, holz: 0.11, blech: 0.065, erde: 0.16 },   // m Kantenlänge der Fläche (der Kern ist etwa ein Drittel davon)
  farbe: { putz: [0.92, 0.9, 0.86], stein: [0.7, 0.69, 0.67], holz: [0.8, 0.64, 0.45], blech: [0.85, 0.87, 0.9], erde: [0.45, 0.37, 0.28] },
});

function atlas() {
  const c = document.createElement('canvas'); c.width = c.height = 256; const g = c.getContext('2d');
  const zacke = (cx, cy, r0, r1, n, farbe, sx = 1, sy = 1) => {
    g.beginPath();
    for (let i = 0; i < n; i++) { const w = i / n * Math.PI * 2, r = r0 + Math.random() * (r1 - r0), x = cx + Math.cos(w) * r * sx, y = cy + Math.sin(w) * r * sy; if (i) g.lineTo(x, y); else g.moveTo(x, y); }
    g.closePath(); g.fillStyle = farbe; g.fill();
  };
  // 0 Putz/Stein (Zelle oben links)
  zacke(64, 64, 36, 54, 26, 'rgb(236,233,226)'); zacke(64, 64, 22, 34, 20, 'rgb(128,124,118)'); zacke(64, 64, 14, 21, 14, 'rgb(52,49,46)'); zacke(64, 64, 8, 12, 10, 'rgb(6,6,6)');
  // 1 Holz (oben rechts): Splitter längs der Faser
  zacke(192, 64, 14, 50, 30, 'rgb(225,205,170)', 0.45, 1); zacke(192, 64, 12, 22, 16, 'rgb(90,70,48)', 0.7, 1); zacke(192, 64, 7, 11, 10, 'rgb(8,6,5)');
  // 2 Blech (unten links): rundes Loch, blanker Rand
  g.beginPath(); g.arc(64, 192, 30, 0, Math.PI * 2); g.fillStyle = 'rgb(240,242,245)'; g.fill();
  g.beginPath(); g.arc(64, 192, 20, 0, Math.PI * 2); g.fillStyle = 'rgb(5,5,6)'; g.fill();
  // 3 Erde (unten rechts): dunkler, ausgefranster Fleck
  zacke(192, 192, 30, 54, 24, 'rgb(150,135,115)'); zacke(192, 192, 16, 28, 16, 'rgb(40,34,28)'); zacke(192, 192, 7, 12, 10, 'rgb(8,7,6)');
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4; return t;
}

const Q = new THREE.Quaternion(), M = new THREE.Matrix4(), S = new THREE.Vector3(), P = new THREE.Vector3(), N = new THREE.Vector3(), Z = new THREE.Vector3(0, 0, 1), R = new THREE.Quaternion();

export class Einschuesse {
  constructor(scene, max = EINSCHUSS.max) {
    this.max = max; this.n = 0; this.kollision = null; this.gelaende = null; this.netzeAn = null; this.felder = new Map();   // netzeAn(x, z) → Häusernetze (client/spiel.mjs)
    const mat = new THREE.MeshLambertMaterial({ map: atlas(), alphaTest: 0.5, polygonOffset: true, polygonOffsetFactor: -4, polygonOffsetUnits: -4 });
    mat.onBeforeCompile = sh => {
      sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nattribute float aForm;')
        .replace('#include <uv_vertex>', '#include <uv_vertex>\n#ifdef USE_MAP\n vMapUv = vMapUv * 0.5 + vec2(mod(aForm, 2.0) * 0.5, (1.0 - floor(aForm / 2.0)) * 0.5);\n#endif');
    };
    mat.customProgramCacheKey0 = () => 'einschuss'; schnittAnwenden(mat, true);   // 19.12. Gregor: in einem Wandloch (und im aufgeschnittenen Haus) verschwinden sie mit der Wand
    const geo = new THREE.PlaneGeometry(1, 1); this.form = new THREE.InstancedBufferAttribute(new Float32Array(max), 1); geo.setAttribute('aForm', this.form);
    this.mesh = new THREE.InstancedMesh(geo, mat, max); this.mesh.count = 0; this.mesh.frustumCulled = false; this.mesh.receiveShadow = true;
    this.mesh.instanceColor = new THREE.InstancedBufferAttribute(new Float32Array(max * 3).fill(1), 3);
    this.mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    scene.add(this.mesh);
  }
  // Wandrichtung am Treffer: zwei waagrechte Hilfsstrahlen 0,2 m links/rechts parallel zum Schuss; ohne zwei Treffer zeigt das Loch zum Schützen
  normale(p, d, art, aus) {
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
    const x0 = fx * 6 - 1, x1 = fx * 6 + 7, z0 = fz * 6 - 1, z1 = fz * 6 + 7, d = [];
    for (const m of this.netzeAn?.(x, z) ?? []) {
      const P = m.geometry?.attributes?.position?.array, I = m.geometry?.index?.array; if (!P || !I) continue;
      for (let i = 0; i < I.length; i += 3) {
        const a = I[i] * 3, b = I[i + 1] * 3, c = I[i + 2] * 3;
        if ((P[a] < x0 && P[b] < x0 && P[c] < x0) || (P[a] > x1 && P[b] > x1 && P[c] > x1) || (P[a + 2] < z0 && P[b + 2] < z0 && P[c + 2] < z0) || (P[a + 2] > z1 && P[b + 2] > z1 && P[c + 2] > z1)) continue;
        d.push(P[a], P[a + 1], P[a + 2], P[b], P[b + 1], P[b + 2], P[c], P[c + 1], P[c + 2]);
      }
    }
    if (this.felder.size > 60) this.felder.delete(this.felder.keys().next().value);
    this.felder.set(k, f = { t: jetzt, d: new Float32Array(d) }); return f.d;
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
      const ab = Math.abs(t - 2.5); if (ab < bestAb) { bestAb = ab; best = { p: [qx, qy, qz], n: [nx, ny, nz] }; }
    }
    return best;
  }
  // Loch an Punkt p ([x, y, z]), Schussrichtung d, art 'wand' | 'baum' | 'boden', m = Stoff (client/wirkungen.mjs: putz, stein, holz, blech, erde)
  setzen(p, d, art, m) {
    if (!p || !p.every(Number.isFinite)) return;
    const stoff = art === 'baum' ? 'holz' : art === 'boden' ? 'erde' : EINSCHUSS.form[m] != null ? m : 'stein';
    const w = art === 'wand' ? this.wandFlaeche(p, d ?? [0, 0, 0]) : null; if (w) p = w.p;
    const i = this.n % this.max, n = w ? N.set(...w.n) : this.normale(p, d ?? [0, 0, 0], art, N);
    Q.setFromUnitVectors(Z, n); R.setFromAxisAngle(Z, stoff === 'holz' ? (Math.random() - 0.5) * 0.3 : Math.random() * Math.PI * 2); Q.multiply(R);   // Holz: Splitter längs (senkrecht)
    const s = EINSCHUSS.groesse[stoff] * (0.75 + Math.random() * 0.5);
    P.set(p[0] + n.x * 0.004, p[1] + n.y * 0.004, p[2] + n.z * 0.004); M.compose(P, Q, S.set(s, s, s));
    this.mesh.setMatrixAt(i, M); const f = EINSCHUSS.farbe[stoff], k = 0.9 + Math.random() * 0.15; this.mesh.instanceColor.setXYZ(i, f[0] * k, f[1] * k, f[2] * k); this.form.setX(i, EINSCHUSS.form[stoff]);
    for (const [a, g] of [[this.mesh.instanceMatrix, 16], [this.mesh.instanceColor, 3], [this.form, 1]]) { a.addUpdateRange?.(i * g, g); a.needsUpdate = true; }
    this.n++; this.mesh.count = Math.min(this.n, this.max);
  }
  alleLoeschen() { this.n = 0; this.mesh.count = 0; }
}

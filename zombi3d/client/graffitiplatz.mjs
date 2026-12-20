// 20.12. Gregor: „Achte bei den Graffiti darauf, dass man die immer ganz sieht und nicht nur einen Teil.“
// Je Wand (gleiche Maße in wand_ex, gleiche Ebene) sucht dies beim Laden der Kachel eine freie Fläche im Erdgeschoss: ganz auf der Wand (Ecken, Giebel,
// Stöße geprüft), mit Abstand zu Fenstern, Läden, Türen und Toren und unterhalb von Holzverkleidung im Obergeschoss. → Attribut aGraf je Ecke:
// (u0, Breite, v0, Feld + 2); Höhe = Breite / 2 (Atlas client/welt/texturen/graffiti.webp, 4 × 4 Felder à 2 : 1). w < 1,5 = keine Parole.
export const GRAF_FELDER = 16;
const h01 = (a, b) => { let h = Math.imul(a | 0, 374761393) ^ Math.imul(b | 0, 668265263); h = Math.imul(h ^ (h >>> 13), 1274126177); return ((h ^ (h >>> 16)) >>> 0) / 4294967296; };

// pos/uv/idx: Wandnetz der Kachel; ex: wand_ex; stil: aStil (Alter in [0]); oeff: [{ x, y, z, b, h }] Fenster/Läden/Türen/Tore der Kachel
export function graffitiPlaetze(pos, uv, idx, ex, nrm, stil, oeff) {
  const n = pos.length / 3, aus = new Float32Array(n * 4), gruppe = new Int32Array(n).fill(-1), gruppen = [], schluessel = new Map();
  for (let t = 0; t < idx.length; t += 3) {
    const a = idx[t]; if (ex[a * 4 + 3] >= 2 && ex[a * 4 + 3] !== 3 || Math.abs(nrm[a * 3 + 1]) > 12) continue;   // nur Putz (0) und Putz mit Holzgiebel (3), nur senkrechte Flächen
    let nx = nrm[a * 3], nz = nrm[a * 3 + 2]; const l = Math.hypot(nx, nz) || 1; nx /= l; nz /= l;
    const d = Math.round((nx * pos[a * 3] + nz * pos[a * 3 + 2]) * 2);
    const k = `${ex[a * 4]},${ex[a * 4 + 1]},${ex[a * 4 + 2]},${nrm[a * 3]},${nrm[a * 3 + 2]},${d}`;
    let g = schluessel.get(k); if (g === undefined) { g = gruppen.length; schluessel.set(k, g); gruppen.push({ nx, nz, tris: [], ecken: new Set(), streit: false }); }
    const G = gruppen[g]; G.tris.push(t);
    for (let j = 0; j < 3; j++) { const e = idx[t + j]; if (gruppe[e] !== -1 && gruppe[e] !== g) { G.streit = true; gruppen[gruppe[e]].streit = true; } gruppe[e] = g; G.ecken.add(e); }
  }
  gruppen.forEach((G, gi) => {
    if (G.streit || G.tris.length > 400) return;   // geteilte Ecken (Attribut wäre gemischt) oder Riesenflächen
    const e0 = G.ecken.values().next().value, alter = stil[e0 * 4];
    const z = h01(Math.round(pos[e0 * 3] * 10), Math.round(pos[e0 * 3 + 2] * 10) + gi * 0);
    if (z > (alter < 0.5 ? 0.32 : alter < 1.5 ? 0.16 : 0.05)) return;   // alte Häuser öfter, neue selten
    const tx = G.nz, tz = -G.nx;   // u-Richtung der Weltlage: u = s · (x·tx + z·tz) + c (s aus zwei Ecken)
    let tmin = Infinity, tmax = -Infinity, ua = 0, ub = 0, zg = 0;
    for (const e of G.ecken) { const t = pos[e * 3] * tx + pos[e * 3 + 2] * tz; if (t < tmin) { tmin = t; ua = uv[e * 2]; } if (t > tmax) { tmax = t; ub = uv[e * 2]; } zg = pos[e * 3 + 1] - uv[e * 2 + 1]; }
    if (tmax - tmin < 2) return;
    const s = Math.sign(ub - ua) || 1, c = ua - s * tmin, dw = G.nx * pos[e0 * 3] + G.nz * pos[e0 * 3 + 2];
    // Dreiecke in (u, v)
    const tri = G.tris.map(t => [0, 1, 2].map(j => [uv[idx[t + j] * 2], uv[idx[t + j] * 2 + 1]]));
    const auf = (u, v) => tri.some(([[ax, ay], [bx, by], [cx, cy]]) => { const d1 = (u - bx) * (ay - by) - (ax - bx) * (v - by), d2 = (u - cx) * (by - cy) - (bx - cx) * (v - cy), d3 = (u - ax) * (cy - ay) - (cx - ax) * (v - ay); return !((d1 < -1e-6 || d2 < -1e-6 || d3 < -1e-6) && (d1 > 1e-6 || d2 > 1e-6 || d3 > 1e-6)); });
    // belegte Rechtecke (u0, u1, v0, v1) mit 0,3 m Rand
    const belegt = [];
    for (const o of oeff) { if (Math.abs(o.x * G.nx + o.z * G.nz - dw) > 0.7) continue; const u = s * (o.x * tx + o.z * tz) + c, b = (o.b ?? 1.2) / 2 + 0.3; belegt.push([u - b, u + b, o.y - zg - 0.3, o.y - zg + (o.h ?? 2.2) + 0.3]); }
    const holz = ex[e0 * 4 + 3] === 3, vMax = holz ? 2.7 : 3.4;
    const frei = (u0, b, v0) => { const u1 = u0 + b, v1 = v0 + b / 2; if (v1 > vMax) return false; if (belegt.some(r => u0 < r[1] && u1 > r[0] && v0 < r[3] && v1 > r[2])) return false;
      for (let i = 0; i <= 4; i++) for (let j = 0; j <= 2; j++) if (!auf(u0 - 0.25 + (b + 0.5) * i / 4, v0 - 0.15 + (b / 2 + 0.3) * j / 2)) return false; return true; };
    const umin = Math.min(ua, ub), umax = Math.max(ua, ub), r = h01(gi + 17, Math.round(z * 1e6));
    for (const b0 of [2.4 + 1.0 * r, 2.0, 1.6, 1.3]) {
      const kand = [];
      for (let u0 = umin + 0.3; u0 + b0 < umax - 0.3; u0 += 0.25) for (const v0 of [0.8, 1.0, 0.65, 1.25]) if (frei(u0, b0, v0)) { kand.push([u0, v0]); break; }
      if (!kand.length) continue;
      const [u0, v0] = kand[Math.floor(h01(gi, Math.round(r * 1e6)) * kand.length)], feld = Math.floor(h01(Math.round(r * 1e6), 31) * GRAF_FELDER);
      for (const e of G.ecken) aus.set([u0, b0, v0, feld + 2], e * 4);
      return;
    }
  });
  return aus;
}

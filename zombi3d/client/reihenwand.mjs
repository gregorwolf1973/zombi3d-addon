// Reihenhäuser im Wand-Shader (Gregor 13.12.): Datentextur mit dem Rahmen je Reihenhaus (3 Texel: Mitte+Längsachse, Maße+Flags, Stilpaket), dazu ein Attribut aRh
// (Hausnummer+1) je Wandecke. Der Shader rechnet Einheit, Putzton, Holz im OG und die dunkle Fuge selbst – keine zusätzlichen Zeichenaufrufe.
import * as THREE from 'three';
import { reihenEinheiten, stilPaket, stilListe, TUER, LADEN, MAX_EINHEITEN } from '../gemeinsam/reihenhaus.mjs';

export const REIHE_BREITE = 170;   // Häuser je Texturzeile (170 · 3 = 510 Texel, keine Zeile wird geteilt)
export function reihenWand(grund, info) {
  if (!grund || !info) return null;
  const r = reihenEinheiten(grund, info), n = grund.length, zeilen = Math.max(1, Math.ceil(n / REIHE_BREITE)), a = new Float32Array(zeilen * REIHE_BREITE * 3 * 4);
  const gitter = new Map(), G = 16, zk = (x, z) => Math.floor(x / G) * 65536 + Math.floor(z / G), stile = new Map();
  r.rahmen.forEach((f, h) => {
    if (!f) return; const o = h * 12, p = stilPaket(h, f.n);
    a.set([f.cx, f.cz, f.ux, f.uz, f.len, f.tiefe, f.n, f.flags, p[0], p[1], 0, 0], (Math.floor(h / REIHE_BREITE) * REIHE_BREITE * 3 + (h % REIHE_BREITE) * 3) * 4);
    stile.set(h, stilListe(h, Math.min(f.n, MAX_EINHEITEN)));
    const rad = Math.hypot(f.len, f.tiefe) / 2 + 1;
    for (let x = Math.floor((f.cx - rad) / G); x <= Math.floor((f.cx + rad) / G); x++) for (let z = Math.floor((f.cz - rad) / G); z <= Math.floor((f.cz + rad) / G); z++) { const k = x * 65536 + z; (gitter.get(k) ?? gitter.set(k, []).get(k)).push(h); }
  });
  const tex = new THREE.DataTexture(a, REIHE_BREITE * 3, zeilen, THREE.RGBAFormat, THREE.FloatType); tex.minFilter = tex.magFilter = THREE.NearestFilter; tex.needsUpdate = true;
  // Reihenhaus, das den Punkt (x, z) mit Rand `rand` enthält (kleinste relative Entfernung zur Mitte), oder -1
  const hausAn = (x, z, rand = 0.5) => {
    let best = -1, bw = 1e9;
    for (const h of gitter.get(zk(x, z)) ?? []) {
      const f = r.rahmen[h], dx = x - f.cx, dz = z - f.cz, u = dx * f.ux + dz * f.uz, v = dx * f.vx + dz * f.vz;
      if (Math.abs(u) > f.len / 2 + rand || Math.abs(v) > f.tiefe / 2 + rand) continue;
      const w = Math.max(Math.abs(u) / f.len, Math.abs(v) / f.tiefe); if (w < bw) { bw = w; best = h; }
    }
    return best;
  };
  // Attribut aRh (Float32, je Wandecke) aus den Weltpositionen (x, y, z)
  const attribut = pos => {
    const m = pos.length / 3, out = new Float32Array(m);
    for (let i = 0; i < m; i++) out[i] = hausAn(pos[i * 3], pos[i * 3 + 2], 0.45) + 1;
    return out;
  };
  // Farbe von Haustür/Fensterladen an einer Instanz (Ort 0,35 m hinter der Fassade); null = kein Reihenhaus
  const farbe = (art, x, z, yaw) => {
    const h = hausAn(x - Math.sin(yaw) * 0.35, z - Math.cos(yaw) * 0.35, 0.1); if (h < 0) return null;
    const s = stile.get(h); if (!s) return null; const k = Math.min(s.length - 1, r.einheitAn(h, x, z));
    return art === 'tuer' ? TUER[s[k].tuer] : LADEN[s[k].laden];
  };
  return { r, tex, hausAn, attribut, farbe };
}

// 18.12. Geparkte Autos, die mit einer Ecke in einem Gartenzaun oder einer Hecke stehen (Parkbuchten, Zusatzautos neben Gärten), rücken ein Stück weg –
// sonst kamen sie langsam nicht vom Fleck (fahrzeugFrei = false am eigenen Platz). Server (server/welt.mjs) und Client (client/welt.mjs) rechnen dasselbe:
// nur Zäune und die anderen Autos zählen, nicht die übrige Kollision (die ist auf beiden Seiten zu diesem Zeitpunkt verschieden weit gefüllt).
import { umriss, UMRISS_R } from './fahren.mjs';
import { mitMassen, FAHRKLASSE } from './fahrzeuge.mjs';

const OPT = { fahrzeug: true, panzer: false, hecken: false, tempo: 0 };
const SCHRITTE = (() => { const l = []; for (let s = -1.6; s <= 1.6001; s += 0.2) for (let q = -1.0; q <= 1.0001; q += 0.2) if (Math.abs(s) > 1e-6 || Math.abs(q) > 1e-6) l.push([+s.toFixed(1), +q.toFixed(1)]); return l.sort((a, b) => Math.hypot(...a) - Math.hypot(...b)); })();

// autos: Liste wie behaelter.json (x, z, w, art, ...), wird verändert; behaelter: Kofferräume ('a' + Index) ziehen mit. Rückgabe: Zahl der verschobenen Autos
export function autosVomZaun(autos, zaeune, behaelter = []) {
  if (!zaeune || !autos?.length) return 0;
  const m = mitMassen(autos), punkte = (i, x, z) => { const a = m[i], ux = Math.sin(a.w), uz = Math.cos(a.w); return umriss(a.art).map(([l, q]) => [x + l * ux + q * uz, z + l * uz - q * ux]); };
  const amZaun = (i, x, z) => punkte(i, x, z).some(([px, pz]) => zaeune.blockiert(px, pz, UMRISS_R, OPT));
  const inAuto = (i, x, z) => { const p = punkte(i, x, z); return m.some((b, j) => { if (j === i || !(Math.abs(b.x - x) < 9 && Math.abs(b.z - z) < 9)) return false; const ux = Math.sin(b.w), uz = Math.cos(b.w); return p.some(([px, pz]) => { const dx = px - b.x, dz = pz - b.z; return Math.abs(dx * ux + dz * uz) < (b.l ?? 4) / 2 + UMRISS_R && Math.abs(dx * uz - dz * ux) < (b.b ?? 1.8) / 2 + UMRISS_R; }); }); };
  let n = 0;
  m.forEach((a, i) => {
    if (FAHRKLASSE[a.art] === 'panzer' || (autos[i].eb ?? 0) !== 0 || !amZaun(i, a.x, a.z)) return;
    const ux = Math.sin(a.w), uz = Math.cos(a.w);
    for (const [s, q] of SCHRITTE) {
      const x = a.x + s * ux + q * uz, z = a.z + s * uz - q * ux;
      if (amZaun(i, x, z) || inAuto(i, x, z)) continue;
      const dx = x - a.x, dz = z - a.z; autos[i].x += dx; autos[i].z += dz; a.x = x; a.z = z;
      for (const b of behaelter) if (b.id === 'a' + i) { b.x += dx; b.z += dz; }
      n++; break;
    }
  });
  return n;
}

// 0.61.0 Wege der Menschen: ein Fußnetz aus welt/strassen.json (Knoten alle ≤ 3 m auf Straßen, Geh- und Feldwegen, an Einmündungen verbunden), dazu die Haustüren
// mit freiem Gang zum Netz und die Orte der Karte (Markt, Laden, Arzt …) als Ziele. Menschen gehen damit von einer Tür zu einer anderen. Je Welt einmal gebaut.
import { gangFrei } from './ki_gang.mjs';
import { Raster } from '../gemeinsam/raster.mjs';

const SCHRITT = 3, ANSCHLUSS = 6, KREUZUNG = 2.5;   // m
const TUER_VOR = 0.9, TUER_ZUM_NETZ = 22, ORT_TUER = 35, R = 0.3;
export const WEG_MIN = 70, WEG_MAX = 280;           // m Luftlinie zwischen Start und Ziel
const WEG_GRENZE = 520;                             // m Gehstrecke, weiter wird nicht gesucht
const JE_WELT = new WeakMap();

export function fussNetz(welt) {
  let n = JE_WELT.get(welt); if (n) return n;
  const knoten = [], kol = welt.kollision;
  const frei = (ax, az, bx, bz) => gangFrei(kol, ax, az, bx, bz, 0, R);
  const verbinden = (a, b) => { if (a === b) return; const p = knoten[a], q = knoten[b], l = Math.hypot(p.x - q.x, p.z - q.z); p.nach.set(b, l); q.nach.set(a, l); };
  (welt.strassen ?? []).forEach((s, nr) => {
    if (s.t === 'rail') return;
    let vor = null;
    for (let i = 0; i < s.p.length; i += 2) {
      const bx = s.p[i], bz = s.p[i + 1], ax = i ? s.p[i - 2] : bx, az = i ? s.p[i - 1] : bz, m = i ? Math.max(1, Math.ceil(Math.hypot(bx - ax, bz - az) / SCHRITT)) : 1;
      const len = Math.hypot(bx - ax, bz - az) || 1, nx = -(bz - az) / len, nz = (bx - ax) / len, rand = Math.max(0, (s.b ?? 2) / 2 - 0.4);
      for (let k = i ? 1 : 0; k <= (i ? m : 0); k++) {
        const x = i ? ax + (bx - ax) * k / m : bx, z = i ? az + (bz - az) * k / m : bz;
        if (kol.blockiert(x, z, R)) { vor = null; continue; }
        const neu = knoten.push({ i: knoten.length, x, z, s: nr, rand, nx, nz, nach: new Map() }) - 1;
        if (vor !== null && frei(knoten[vor].x, knoten[vor].z, x, z)) verbinden(vor, neu);
        vor = neu;
      }
    }
  });
  const raster = Raster.vonPunkten(knoten, k => [k.x, k.z], 8);
  const umkreis = (x, z, r) => raster.bereich(x - r, z - r, x + r, z + r).map(k => [k, Math.hypot(k.x - x, k.z - z)]).filter(q => q[1] <= r).sort((a, b) => a[1] - b[1] || a[0].i - b[0].i);
  for (const a of knoten) {
    const r = a.nach.size < 2 ? ANSCHLUSS : KREUZUNG;
    const b = umkreis(a.x, a.z, r).find(([k]) => k.s !== a.s && !a.nach.has(k.i) && frei(a.x, a.z, k.x, k.z));
    if (b) verbinden(a.i, b[0].i);
  }
  // Haustüren: Punkt vor der Tür, von dem man geradeaus an das Netz kommt
  const tueren = [];
  for (const h of welt.innen?.haeuser ?? []) {
    const t = h.haustuer; if (!t) continue;
    const x = t.x + t.nx * TUER_VOR, z = t.z + t.nz * TUER_VOR; if (kol.blockiert(x, z, R)) continue;
    const k = umkreis(x, z, TUER_ZUM_NETZ).slice(0, 12).find(([q]) => q.nach.size && frei(x, z, q.x, q.z));
    if (k) tueren.push({ x, z, k: k[0].i });
  }
  const tuerRaster = Raster.vonPunkten(tueren, t => [t.x, t.z], 32);
  // Orte der Karte: die nächste Tür daneben, sonst der nächste Wegpunkt
  const orte = [];
  for (const o of welt.orte ?? []) {
    const t = tueren.map(q => [q, Math.hypot(q.x - o.x, q.z - o.z)]).filter(q => q[1] <= ORT_TUER).sort((a, b) => a[1] - b[1])[0]?.[0];
    const k = t ? null : umkreis(o.x, o.z, ORT_TUER).find(([q]) => q.nach.size)?.[0];
    if (t || k) orte.push({ art: o.art, ...(t ?? { x: k.x, z: k.z, k: k.i }) });
  }
  JE_WELT.set(welt, n = { knoten, tueren, tuerRaster, orte, umkreis });
  return n;
}

// kürzester Weg zwischen zwei Knoten (Dijkstra mit Richtungsschätzung); null = nicht verbunden oder zu weit
function suche(netz, von, nach) {
  const k = netz.knoten, ziel = k[nach], dist = new Map([[von, 0]]), vor = new Map(), offen = [[0, von, 0]];
  const raus = () => { const o = offen[0], l = offen.pop(); if (offen.length) { let i = 0; for (;;) { let c = 2 * i + 1; if (c >= offen.length) break; if (c + 1 < offen.length && offen[c + 1][0] < offen[c][0]) c++; if (offen[c][0] >= l[0]) break; offen[i] = offen[c]; i = c; } offen[i] = l; } return o; };
  const rein = e => { let i = offen.push(e) - 1; while (i) { const p = (i - 1) >> 1; if (offen[p][0] <= e[0]) break; offen[i] = offen[p]; i = p; } offen[i] = e; };
  while (offen.length) {
    const [, i, d] = raus(); if (d > dist.get(i)) continue;
    if (i === nach) { const aus = [i]; while (vor.has(aus.at(-1))) aus.push(vor.get(aus.at(-1))); return aus.reverse(); }
    for (const [j, l] of k[i].nach) {
      const n = d + l;
      if (n < (dist.get(j) ?? Infinity)) { const rest = Math.hypot(k[j].x - ziel.x, k[j].z - ziel.z); if (n + rest > WEG_GRENZE) continue; dist.set(j, n); vor.set(j, i); rein([n + rest, j, n]); }
    }
  }
  return null;
}

// Weg von (x, z) zum Ziel { x, z, k } als Punkte [[x, z] …], auf der rechten Wegseite; null = kein Weg
export function fussWeg(welt, x, z, ziel) {
  const netz = fussNetz(welt), kol = welt.kollision;
  const start = netz.umkreis(x, z, TUER_ZUM_NETZ).slice(0, 12).find(([q]) => q.nach.size && gangFrei(kol, x, z, q.x, q.z, 0, R))?.[0]; if (!start) return null;
  const ids = suche(netz, start.i, ziel.k); if (!ids) return null;
  const aus = ids.map((i, n) => {
    const p = netz.knoten[i], v = netz.knoten[ids[n - 1] ?? i], w = netz.knoten[ids[n + 1] ?? i], dx = w.x - v.x, dz = w.z - v.z;
    const seite = Math.sign(-p.nx * dz + p.nz * dx) || 1;   // Querrichtung des Wegs so drehen, dass sie rechts der Gehrichtung liegt
    const qx = p.x + p.nx * p.rand * seite, qz = p.z + p.nz * p.rand * seite;
    return kol.blockiert(qx, qz, R) ? [p.x, p.z] : [qx, qz];
  });
  aus.push([ziel.x, ziel.z]);
  return aus;
}

// 17.12. Fensterbänder der Hallen (gemeinsam/fassaden.mjs hallenPlan, seit 0.99.280): Die Felder zwischen den echten Fenstern waren nur ein dunkles Bild. Jetzt werden sie zu Scheiben,
// die den Raum dahinter zeigen, nachts leuchten und sich zerschießen lassen. Sie hängen hinten an der Fensterliste (Nummern ab liste.n): auf allen Geräten gleich, dem Server ist die Zahl egal.
import { fassadenZiele } from './fassaden.mjs';
import { imPolygon } from './kollision.mjs';
import { Raster } from './raster.mjs';

export const FELD_VOR = 0.15;   // die Wand hat dort keine Öffnung: Scheibe (0,12 m hinter dem Fensterort) sitzt 3 cm vor der Wand
// fenster, tore, tueren: flache Instanzfelder { a, st, n, kachel } (x, y, z, yaw, breit, hoch …) → neue Fenster { a, st, n, kachel, ab } mit den Feldern am Ende
export function bandFelder(fenster, tore, tueren, grund, info, weg = []) {
  const ziele = fassadenZiele(grund, info, weg).filter(z => z.art === 'halle'), R = new Raster(16), neu = [], kachel = [], st = fenster.st; let wand = new Map();
  for (const z of ziele) R.setze(z.box[0], z.box[2], z.box[1], z.box[3], z);
  const ort = (l, i) => { const o = i * l.st, a = l.a, yaw = a[o + 3], nx = Math.sin(yaw), nz = Math.cos(yaw), x = a[o], z = a[o + 2], h = R.bereich(x - 0.5, z - 0.5, x + 0.5, z + 0.5); for (const q of h) if (imPolygon(q.ring, x - nx * 0.4, z - nz * 0.4)) return { i, nr: q.nr, ring: q.ring, yaw, nx, nz, tx: nz, tz: -nx, u: x * nz - z * nx, d: x * nx + z * nz, y: a[o + 1], b: a[o + 4], h: a[o + 5] }; return null; };
  const schl = e => e.nr + ',' + Math.round(Math.cos(e.yaw) * 25) + ',' + Math.round(Math.sin(e.yaw) * 25), ab = (l, art) => { for (let i = 0; i < l.n; i++) { const e = ort(l, i); if (!e) continue; const k = schl(e); (wand.get(k) ?? wand.set(k, { f: [], t: [] }).get(k))[art].push(e); } };
  ab(fenster, 'f'); ab(tore, 't'); ab(tueren, 't');
  for (const { f, t } of wand.values()) {
    f.sort((a, b) => a.u - b.u);
    f.forEach((b, j) => {
      let a = null; for (let q = j - 1; q >= 0; q--) if (Math.abs(f[q].d - b.d) < 0.2 && Math.abs(f[q].y - b.y) < 1.5) { a = f[q]; break; }
      if (!a || Math.abs(a.y - b.y) > 0.05 || Math.abs(a.h - b.h) > 0.05) return; const u0 = a.u + a.b / 2, u1 = b.u - b.b / 2, L = u1 - u0; if (L < 0.35 || L >= 6) return;
      if (t.some(o => Math.abs(o.d - b.d) < 0.6 && o.u + o.b / 2 + 0.5 > u0 && o.u - o.b / 2 - 0.5 < u1 && o.y + o.h + 1 > b.y && o.y < b.y + b.h)) return;
      if (f.some(o => o !== a && o !== b && Math.abs(o.d - b.d) < 0.6 && o.u + o.b / 2 > u0 + 0.02 && o.u - o.b / 2 < u1 - 0.02 && o.y + o.h > b.y && o.y < b.y + b.h)) return;
      const d = (a.d + b.d) / 2, k = Math.max(1, Math.round(L / 1.5)); for (let q = 0; q <= 8; q++) { const u = u0 + L * q / 8; if (!imPolygon(b.ring, u * b.tx + (d - 0.4) * b.nx, u * b.tz + (d - 0.4) * b.nz) || imPolygon(b.ring, u * b.tx + (d + 0.5) * b.nx, u * b.tz + (d + 0.5) * b.nz)) return; }
      for (let q = 0; q < k; q++) { const u = u0 + L * (q + 0.5) / k, z = Array.from(fenster.a.subarray(b.i * st, b.i * st + st)); z[0] = u * b.tx + (d + FELD_VOR) * b.nx; z[2] = u * b.tz + (d + FELD_VOR) * b.nz; z[4] = L / k; neu.push(...z); kachel.push(fenster.kachel[b.i]); }
    });
  }
  const a = new fenster.a.constructor(fenster.a.length + neu.length), kk = new fenster.kachel.constructor(fenster.kachel.length + kachel.length); a.set(fenster.a); a.set(neu, fenster.a.length); kk.set(fenster.kachel); kk.set(kachel, fenster.kachel.length);
  return { a, st, n: a.length / st, kachel: kk, ab: fenster.n };
}

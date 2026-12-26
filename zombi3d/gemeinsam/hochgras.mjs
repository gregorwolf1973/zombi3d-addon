// 26.12. Gregor: „Stellenweise soll das Gras höher sein, mal 3–4 m rechts oder links der Straße oder an einem Weg, auch in den Siedlungen mal ein Streifen mit 1,2 m (z. B. Weizen)“ – in Kertsch an vielen
// Stellen, in Königsdorf an weniger, in Geretsried an ganz wenigen. Ein Streifen ist ein schmales Feld (gemeinsam/felder.mjs) am Straßenrand; Lagen: gemeinsam/hochgras_daten.mjs (tools/hochgras_bauen.mjs).
// Sichtschutz für beide Seiten gleich: wer darin kniet oder liegt, wird später bemerkt (tarnung), wer geduckt oder liegend dahinter ist, gar nicht (zwischen, gemeinsam/kollision.mjs buschZwischen).
import { Felder, FRUCHT } from './felder.mjs';
import { HOCHGRAS } from './hochgras_daten.mjs';
import { istGeretsried } from './ortswelt.mjs';
import { zellSchluessel as zs } from './raster.mjs';

export const hochgrasOrt = meta => meta?.ort ?? (istGeretsried(meta) ? 'geretsried' : meta?.e0 === 684300 ? 'koenigsdorf' : null);
export const HG = Object.freeze({ zelle: 32, dicht: 1.6, nah: 2, dach: 0.9 });   // m Suchgitter; so viele Meter Halme verdecken; die letzten nah m vor dem Ziel zählen nicht (dafür gilt tarnung); Anteil der Halmhöhe, bis zu dem man nicht hindurchsieht

export class Hochgras extends Felder {
  constructor(liste, o) {
    super({ felder: liste.map(([art, x, z, a, b, w]) => ({ art, x, z, a, b, w, wellen: 0.7 })), kegel: [], seen: [], loecher: [] }, o); this.gitter = new Map();
    for (const F of this.felder) for (let i = Math.floor(F.kasten[0] / HG.zelle); i <= Math.floor(F.kasten[2] / HG.zelle); i++) for (let j = Math.floor(F.kasten[1] / HG.zelle); j <= Math.floor(F.kasten[3] / HG.zelle); j++) { const s = zs(i, j); (this.gitter.get(s) ?? this.gitter.set(s, []).get(s)).push(F); }
  }
  *bei(x, z) { for (const F of this.gitter.get(zs(Math.floor(x / HG.zelle), Math.floor(z / HG.zelle))) ?? []) if (x > F.kasten[0] && x < F.kasten[2] && z > F.kasten[1] && z < F.kasten[3]) yield F; }
  // verdecken die Halme den Blick von a (Auge) nach b (Ziel)? { x, y, z } in Weltmaß; boden(x, z): Geländehöhe
  zwischen(a, b, boden) {
    const dx = b.x - a.x, dz = b.z - a.z, L = Math.hypot(dx, dz); if (L < HG.nah + 1 || !boden) return false; const n = Math.ceil(L / (HG.zelle / 2)), da = new Set(); let summe = 0;
    for (let i = 0; i <= n; i++) for (const F of this.gitter.get(zs(Math.floor((a.x + dx * i / n) / HG.zelle), Math.floor((a.z + dz * i / n) / HG.zelle))) ?? []) {
      if (da.has(F)) continue; da.add(F); const [u, v] = this.lage(F, a.x, a.z), [u1, v1] = this.lage(F, b.x, b.z); let t0 = 0, t1 = 1 - HG.nah / L;
      for (const [p, q, R] of [[u, u1 - u, F.a], [v, v1 - v, F.b]]) { if (Math.abs(q) < 1e-9) { if (Math.abs(p) > R) t1 = -1; continue; } const s = (-R - p) / q, t = (R - p) / q; t0 = Math.max(t0, Math.min(s, t)); t1 = Math.min(t1, Math.max(s, t)); }
      const lang = (t1 - t0) * L; if (lang <= 0) continue; const k = Math.max(1, Math.ceil(lang / 0.8)), hoch = FRUCHT[F.art].hoehe * HG.dach;
      for (let j = 0; j < k; j++) { const t = t0 + (t1 - t0) * (j + 0.5) / k, x = a.x + dx * t, z = a.z + dz * t; const c = this.zelleAn(F, x, z); if (c >= 0 && F.dichte[c] > 127 && a.y + (b.y - a.y) * t < boden(x, z) + hoch * (1 - 0.86 * F.platt[c] / 255)) { summe += lang / k; if (summe >= HG.dicht) return true; } }
    }
    return false;
  }
}
export const hochgrasBauen = (meta, o) => { const l = HOCHGRAS[hochgrasOrt(meta)]; return l?.length ? new Hochgras(l, o) : null; };
// Tarnung und Bestand aus Feldern und Streifen zusammen (Server: ctx.felder in server/gegner_ki.mjs, server/auflauern.mjs)
export const tarnfelder = (felder, gras) => (felder && gras ? { tarnung: p => Math.min(felder.tarnung(p), gras.tarnung(p)), fruchtAn: (x, z) => felder.fruchtAn(x, z) ?? gras.fruchtAn(x, z), walzen: (x, z, r) => { felder.walzen(x, z, r); gras.walzen(x, z, r); } } : felder ?? gras ?? null);

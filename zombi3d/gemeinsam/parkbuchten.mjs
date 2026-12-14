// 13.12. Paket C1 (Gregor: „alles umsetzen“): Längsparkbuchten in Wohnstraßen – reine Rechnung, auf Server und Client gleich (vor den Bäumen und Autos).
// Je Straßenseite mit Gehweg: Gruppen aus BUCHT.gruppe Buchten (gepflastert, am Fahrbahnrand im Gehweg), dazwischen eine Baumscheibe mit jungem Baum.
// Nicht an Einmündungen/Einfahrten (jede andere Straße, auch Zufahrten und Fußwege, hält BUCHT.weg Abstand), Zebrastreifen, Laternen, Häusern, Parkplätzen
// und engen Kurven. Gezeichnet von client/parkbuchten.mjs; Bäume kommen in die Baumliste (nach den Haselsträuchern), Autos aus der Nähe rücken in einen Teil
// der Buchten (mitParkAutos). Lage einer Bucht: Mitte (x, z), Längsrichtung (tx, tz), Seite s (+1 rechts der Linie), w = Blickwinkel längs.
import { glatteLinie, istFahrbahn } from './bodenkarte.mjs';
import { hash01 } from './front.mjs';
import { imPolygon } from './kollision.mjs';
import { FAHRZEUGE } from './fahrzeuge.mjs';
import { baumArt } from './baeume.mjs';
import { rahmen } from './karte.mjs';

export const BUCHT = {
  l: 5.6, b: 2.0, gruppe: 3, insel: 2.2, rinne: 0.3,   // Bucht lang/tief (m), Buchten je Gruppe, Baumscheibe lang, Rinnstein zwischen Fahrbahn und Bucht
  gehweg: 2.0, weg: 10, zebra: 9, laterne: 0.7, haus: 0.6, knick: 0.2,   // Gehweg mindestens, Abstand zu anderen Wegen/Zebra/Laternen/Häusern, größter Richtungswechsel (rad) je Gruppe
  seite: 0.72, belegt: 0.8, autoWeit: 45, baumH: [6.5, 9.5], rand: 8,   // Anteil Straßenseiten mit Buchten, Anteil Buchten mit Auto, Autos bis so weit holen, Baumhöhe, Abstand zum Kartenrand
};
const ARTEN = new Set(['residential', 'living_street', 'unclassified']);

// Punkte auf einer Linie im Abstand d: [{ x, z, tx, tz, t }]
function abtasten(p, d) {
  const aus = []; let t = 0;
  for (let i = 0; i + 3 < p.length; i += 2) {
    const ax = p[i], az = p[i + 1], bx = p[i + 2], bz = p[i + 3], l = Math.hypot(bx - ax, bz - az); if (l < 1e-6) continue;
    const tx = (bx - ax) / l, tz = (bz - az) / l;
    for (let u = aus.length ? (Math.ceil(t / d) * d - t) : 0; u <= l; u += d) aus.push({ x: ax + tx * u, z: az + tz * u, tx, tz, t: t + u });
    t += l;
  }
  return aus;
}
const abstandStrecke = (x, z, ax, az, bx, bz) => { const dx = bx - ax, dz = bz - az, l2 = dx * dx + dz * dz || 1e-9, u = Math.max(0, Math.min(1, ((x - ax) * dx + (z - az) * dz) / l2)); return Math.hypot(x - ax - dx * u, z - az - dz * u); };

// Gitter für schnelle Nähe-Abfragen von Linien und Punkten
class Gitter {
  constructor(g = 16) { this.g = g; this.m = new Map(); }
  k(i, j) { return i * 100003 + j; }
  dazu(x0, z0, x1, z1, obj) { const g = this.g; for (let i = Math.floor(Math.min(x0, x1) / g); i <= Math.floor(Math.max(x0, x1) / g); i++) for (let j = Math.floor(Math.min(z0, z1) / g); j <= Math.floor(Math.max(z0, z1) / g); j++) { const k = this.k(i, j); let l = this.m.get(k); if (!l) this.m.set(k, l = []); l.push(obj); } }
  bei(x, z, r) { const g = this.g, s = new Set(); for (let i = Math.floor((x - r) / g); i <= Math.floor((x + r) / g); i++) for (let j = Math.floor((z - r) / g); j <= Math.floor((z + r) / g); j++) for (const o of this.m.get(this.k(i, j)) ?? []) s.add(o); return s; }
}

const cache = new WeakMap();
// sj: strassen.json, ausstattung: ausstattung.json (ungenutzt, für später), ringe: haeuser_grund.json → { buchten: [...], inseln: [...] }
export function parkbuchtenRechnen({ strassen: sj, ringe = [], halb = null }) {
  if (!sj?.strassen) return { buchten: [], inseln: [] };
  if (cache.has(sj)) return cache.get(sj);
  const B = BUCHT, strassen = sj.strassen, linie = s => (s.p.length >= 6 ? glatteLinie(s.p) : s.p);
  // andere Wege (jede Straße außer der eigenen) als Streckenstücke im Gitter
  const wege = new Gitter(16), linien = strassen.map(s => (s.t === 'rail' ? null : linie(s)));
  strassen.forEach((s, si) => { const p = linien[si]; if (!p) return; for (let i = 0; i + 3 < p.length; i += 2) wege.dazu(p[i], p[i + 1], p[i + 2], p[i + 3], [si, p[i], p[i + 1], p[i + 2], p[i + 3], (s.b ?? 2) / 2]); });
  const punkte = new Gitter(16);
  for (const l of sj.laternen ?? []) punkte.dazu(l[0], l[1], l[0], l[1], ['l', l[0], l[1]]);
  for (const z of sj.zebra ?? []) punkte.dazu(z[0], z[1], z[0], z[1], ['z', z[0], z[1]]);
  const haeuser = new Gitter(24); ringe.forEach(r => { let a = Infinity, b = Infinity, c = -Infinity, d = -Infinity; for (const [x, z] of r) { a = Math.min(a, x); c = Math.max(c, x); b = Math.min(b, z); d = Math.max(d, z); } haeuser.dazu(a, b, c, d, r); });
  const parken = (sj.parken ?? []).map(f => { const q = []; for (let i = 0; i + 1 < f.length; i += 2) q.push([f[i], f[i + 1]]); return q; });
  const fremdNah = (si, x, z, r) => { for (const [sj2, ax, az, bx, bz, hb] of wege.bei(x, z, r + 8)) if (sj2 !== si && abstandStrecke(x, z, ax, az, bx, bz) - hb < r) return true; return false; };
  const hausNah = (x, z, r) => { for (const ring of haeuser.bei(x, z, r + 1)) { if (imPolygon(ring, x, z)) return true; for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) if (abstandStrecke(x, z, ring[j][0], ring[j][1], ring[i][0], ring[i][1]) < r) return true; } return false; };
  const punktNah = (x, z, art, r) => { for (const [a, px, pz] of punkte.bei(x, z, r)) if (a === art && Math.hypot(px - x, pz - z) < r) return true; return false; };
  // Rechteck (Mitte, Richtung, halbe Länge/Tiefe) frei?
  const rechteckFrei = (si, x, z, tx, tz, hl, hb, laterneOk) => {
    const qx = -tz, qz = tx, pr = [];
    for (const u of [-1, -0.5, 0, 0.5, 1]) for (const v of [-1, 0, 1]) pr.push([x + tx * u * hl + qx * v * hb, z + tz * u * hl + qz * v * hb]);
    if (!imRahmen(x, z)) return false;
    for (const [px, pz] of pr) { if (hausNah(px, pz, B.haus) || fremdNah(si, px, pz, B.weg - hl * 0 - 1) || parken.some(q => imPolygon(q, px, pz))) return false; }
    if (punktNah(x, z, 'z', B.zebra)) return false;
    if (!laterneOk && pr.some(([px, pz]) => punktNah(px, pz, 'l', B.laterne))) return false;
    return true;
  };
  const buchten = [], inseln = [];
  const R = halb ? rahmen(halb) : null, imRahmen = (x, z) => !R || (x > R.xw + B.rand && x < R.xe - B.rand && z > R.zn + B.rand && z < R.zs - B.rand);   // 13.12.: keine Bucht am/außerhalb des Kartenrands
  strassen.forEach((s, si) => {
    if (!ARTEN.has(s.t) || !istFahrbahn(s) || s.p.length < 4) return;
    const p = linien[si], pts = abtasten(p, 0.5); if (pts.length < 2) return;
    const laenge = pts[pts.length - 1].t;
    for (const seite of [1, -1]) {
      const g = seite > 0 ? s.gr : s.gl; if (!(g >= B.gehweg)) continue;
      if (hash01(si * 7.31 + seite * 2.17, si * 0.71 + 3.3) > B.seite) continue;
      const ab = s.b / 2 + B.rinne + B.b / 2;   // Mitte der Bucht vom Achsmittel
      const bei = t => pts[Math.max(0, Math.min(pts.length - 1, Math.round(t / 0.5)))];
      // Lage und Richtung der Bucht von t bis t + l (Sehne der Linie, damit sie in sanften Kurven gerade bleibt)
      const lage = (t0, l) => {
        const a = bei(t0), b = bei(t0 + l), m = bei(t0 + l / 2); const dx = b.x - a.x, dz = b.z - a.z, d = Math.hypot(dx, dz) || 1, tx = dx / d, tz = dz / d;
        const knick = Math.acos(Math.max(-1, Math.min(1, a.tx * b.tx + a.tz * b.tz)));
        const qx = -tz * seite, qz = tx * seite;   // (-tz, tx) = rechts der Linie wie in bodenkarte.mjs (Gehweg gr)
        return { x: m.x + qx * ab, z: m.z + qz * ab, tx, tz, knick, ok: d > l * 0.95 - 0.6 };
      };
      let t = B.weg, inGruppe = 0;
      while (t + B.l < laenge - B.weg) {
        const L = lage(t, B.l);
        if (!L.ok || L.knick > B.knick || !rechteckFrei(si, L.x, L.z, L.tx, L.tz, B.l / 2, B.b / 2, false)) { t += 1; inGruppe = 0; continue; }
        buchten.push({ x: +L.x.toFixed(2), z: +L.z.toFixed(2), tx: +L.tx.toFixed(4), tz: +L.tz.toFixed(4), s: seite, w: +Math.atan2(L.tx, L.tz).toFixed(4), si, auto: hash01(L.x * 0.37, L.z * 0.53) < B.belegt });
        t += B.l; inGruppe++;
        if (inGruppe >= B.gruppe) {   // Baumscheibe dahinter (Laterne darf darin stehen), sonst einfach weiter
          const I = lage(t, B.insel);
          if (I.ok && rechteckFrei(si, I.x, I.z, I.tx, I.tz, B.insel / 2, B.b / 2, true) && t + B.insel + B.l < laenge - B.weg) {
            const h = B.baumH[0] + (B.baumH[1] - B.baumH[0]) * hash01(I.x * 1.3, I.z * 0.9), lat = punktNah(I.x, I.z, 'l', 1.6);
            inseln.push({ x: +I.x.toFixed(2), z: +I.z.toFixed(2), tx: +I.tx.toFixed(4), tz: +I.tz.toFixed(4), w: +Math.atan2(I.tx, I.tz).toFixed(4), baum: lat ? 0 : +h.toFixed(1) });
          }
          t += B.insel; inGruppe = 0;
        }
      }
    }
  });
  const aus = { buchten, inseln };
  cache.set(sj, aus); return aus;
}

// Bäume der Baumscheiben für baeume.json-Listen ([x, z, Höhe]); erst NACH haselMarkieren anhängen (sie bleiben Bäume)
// Straßenbäume sind Laubbäume: Art hängt am Ort (gemeinsam/baeume.mjs baumArt, 5–7 = Nadelbäume) → Stamm in der Scheibe um höchstens 0,4 m verschieben
export const buchtBaeume = pb => pb.inseln.filter(i => i.baum > 0).map(i => {
  for (let k = 0; k < 17; k++) { const d = k === 0 ? 0 : (k % 2 ? 1 : -1) * Math.ceil(k / 2) * 0.05, x = +(i.x + i.tx * d).toFixed(2), z = +(i.z + i.tz * d).toFixed(2); if (baumArt(x, z) < 5) return [x, z, i.baum]; }
  return [i.x, i.z, i.baum];
});

// Autos aus der Nähe in die belegten Buchten stellen (zivile ohne Sonderart, nicht auf Parkplätzen): verändert die Liste und gibt sie zurück.
// Gleiche Eingabe → gleiche Belegung auf Server und Client (Reihenfolge der Buchten fest, nächstes freies Auto).
export function mitParkAutos(autos, pb, sj) {
  if (!autos?.length || !pb?.buchten.length) return autos;
  const parken = (sj?.parken ?? []).map(f => { const q = []; for (let i = 0; i + 1 < f.length; i += 2) q.push([f[i], f[i + 1]]); return q; });
  const g = new Gitter(24), frei = new Set();
  autos.forEach((a, k) => { if ((a.art && !(FAHRZEUGE[a.art]?.zivil && a.art !== 'sprinter')) || parken.some(q => imPolygon(q, a.x, a.z))) return; frei.add(k); g.dazu(a.x, a.z, a.x, a.z, k); });
  for (const b of pb.buchten) {
    if (!b.auto) continue;
    let best = -1, bd = BUCHT.autoWeit;
    for (const k of g.bei(b.x, b.z, BUCHT.autoWeit)) { if (!frei.has(k)) continue; const d = Math.hypot(autos[k].x - b.x, autos[k].z - b.z); if (d < bd) { bd = d; best = k; } }
    if (best < 0) continue;
    frei.delete(best); const a = autos[best], vor = hash01(b.x * 0.11, b.z * 0.29) < 0.5;
    a.x = b.x + b.tx * (hash01(b.z, b.x) - 0.5) * 0.4; a.z = b.z + b.tz * (hash01(b.z, b.x) - 0.5) * 0.4; a.w = +(b.w + (vor ? 0 : Math.PI)).toFixed(4); a.bucht = 1;
  }
  return autos;
}

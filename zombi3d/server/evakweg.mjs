// P3: Wo kommt der Evakuierungsbus hin? Treffpunkt auf einer Straße 60–200 m vom Safehouse, dazu der Weg, auf dem der Bus heranfährt (Straßenverlauf aus
// welt/strassen.json rückwärts vom Treffpunkt, an Straßenenden in die geradeste Anschlussstraße) und wie er weiterfährt. Geprüft wird mit der Kollision
// (Häuser, Bäume, geparkte Fahrzeuge): am Treffpunkt muss der Bus frei stehen, auf dem Weg möglichst wenig im Weg sein.
export const BUS_L = 12, BUS_B = 2.55;
const SCHRITT = 2, ANFAHRT = 130, WEITER = 90, WEIT_MIN = 60, WEIT_MAX = 200;
const FAHRBAR = new Set(['residential', 'tertiary', 'secondary', 'primary', 'service', 'unclassified']);

import { Raster } from '../gemeinsam/raster.mjs';
const punkte = s => { const a = []; for (let i = 0; i < s.p.length; i += 2) a.push([s.p[i], s.p[i + 1]]); return a; };
const winkelD = (a, b) => Math.abs(Math.atan2(Math.sin(a - b), Math.cos(a - b)));

// Straßenzug in Punkte im Abstand SCHRITT zerlegen
function fein(pts) {
  const aus = [pts[0]];
  for (let i = 1; i < pts.length; i++) {
    const [ax, az] = pts[i - 1], [bx, bz] = pts[i], l = Math.hypot(bx - ax, bz - az), n = Math.max(1, Math.round(l / SCHRITT));
    for (let k = 1; k <= n; k++) aus.push([ax + (bx - ax) * k / n, az + (bz - az) * k / n]);
  }
  return aus;
}

// Ab Punkt i der Straße s in Richtung r (±1) bis zur Länge `soll` weiter, über Anschlüsse hinweg
function verfolgen(strassen, s, i, r, soll) {
  const weg = [strassen[s].fein[i]], benutzt = new Set([s]); let lang = 0;
  while (lang < soll) {
    const f = strassen[s].fein;
    if (i + r >= 0 && i + r < f.length) { i += r; const a = weg.at(-1); lang += Math.hypot(f[i][0] - a[0], f[i][1] - a[1]); weg.push(f[i]); continue; }
    const ende = weg.at(-1), vor = weg.at(-3) ?? weg[0], richtung = Math.atan2(ende[0] - vor[0], ende[1] - vor[1]);
    let best = null, bw = 1.5;   // höchstens ~85° abbiegen
    for (const { k, j } of (strassen.raster ??= Raster.vonPunkten(strassen.flatMap((t, k) => t.fein.map((p, j) => ({ k, j, p }))), e => e.p, 8)).bereich(ende[0] - 4, ende[1] - 4, ende[0] + 4, ende[1] + 4).sort((a, b) => a.k - b.k || a.j - b.j)) {   // Straßen nahe dem Ende (Ortsraster), in der Reihenfolge der Liste
      if (benutzt.has(k)) continue;
      const t = strassen[k], p = t.fein[j];
      if (Math.hypot(p[0] - ende[0], p[1] - ende[1]) > 4) continue;
      for (const rr of [1, -1]) { const q = t.fein[j + 3 * rr]; if (!q) continue; const w = winkelD(Math.atan2(q[0] - p[0], q[1] - p[1]), richtung); if (w < bw) { bw = w; best = { k, j, rr }; } }
    }
    if (!best) break;
    s = best.k; i = best.j; r = best.rr; benutzt.add(s);
  }
  return weg;
}

const richtungAn = (weg, i) => { const a = weg[Math.max(0, i - 1)], b = weg[Math.min(weg.length - 1, i + 1)]; return Math.atan2(b[0] - a[0], b[1] - a[1]); };
// Anzahl der Wegpunkte, an denen der Bus (Breite) anstößt
const UEBER_BUESCHE = Object.freeze({ buescheFrei: true });   // über Büsche fährt der Bus
const hindernisse = (k, weg) => weg.reduce((n, [x, z]) => n + (k.blockiert(x, z, BUS_B / 2, 0, UEBER_BUESCHE) ? 1 : 0), 0);
export function busFrei(k, x, z, w) {
  for (let d = -BUS_L / 2; d <= BUS_L / 2; d += 1) if (k.blockiert(x + Math.sin(w) * d, z + Math.cos(w) * d, BUS_B / 2, 0, UEBER_BUESCHE)) return false;
  return true;
}

// alle brauchbaren Treffpunkte, die besten zuerst: [{ x, z, w, anfahrt: [[x, z]…] (endet am Treffpunkt), weiter: […] (beginnt dort), stoert }]
export function evakOrte(welt, von) {
  if (welt.evakOrte) return welt.evakOrte;
  const strassen = (welt.strassen ?? []).filter(s => FAHRBAR.has(s.t) && s.p.length >= 4).map(s => ({ t: s.t, fein: fein(punkte(s)) })), k = welt.kollision, aus = [];
  strassen.forEach((s, nr) => {
    for (let i = 0; i < s.fein.length; i += 4) {
      const [x, z] = s.fein[i], d = Math.hypot(x - von.x, z - von.z);
      if (d < WEIT_MIN || d > WEIT_MAX) continue;
      for (const r of [1, -1]) {
        const zurueck = verfolgen(strassen, nr, i, r, ANFAHRT); if (zurueck.length < 20) continue;
        const anfahrt = zurueck.slice().reverse(), w = richtungAn(anfahrt, anfahrt.length - 1);
        if (!busFrei(k, x, z, w)) continue;
        aus.push({ x, z, w, anfahrt, weiter: verfolgen(strassen, nr, i, -r, WEITER), stoert: hindernisse(k, anfahrt), klein: s.t === 'service' ? 1 : 0 });
      }
    }
  });
  aus.sort((a, b) => (a.stoert - b.stoert) || (a.klein - b.klein) || (b.anfahrt.length - a.anfahrt.length));
  if (!aus.length) {   // Welt ohne Straßen (Tests, andere Karten): 40 m vor dem Safehouse
    for (let w = 0; w < 6.3 && !aus.length; w += 0.4) for (const d of [40, 25, 60]) { const x = von.x + Math.sin(w) * d, z = von.z + Math.cos(w) * d; if (busFrei(k, x, z, w)) { const gerade = n => Array.from({ length: 31 }, (_, i) => [x + Math.sin(w) * (i - n) * 2, z + Math.cos(w) * (i - n) * 2]); aus.push({ x, z, w, anfahrt: gerade(30), weiter: gerade(0), stoert: 0, klein: 0 }); break; } }
  }
  return (welt.evakOrte = aus);
}

// Wegmarken: Länge und Lage nach s Metern → { x, z, w }
export function wegLaenge(weg) { let l = 0; for (let i = 1; i < weg.length; i++) l += Math.hypot(weg[i][0] - weg[i - 1][0], weg[i][1] - weg[i - 1][1]); return l; }
export function wegOrt(weg, s) {
  for (let i = 1; i < weg.length; i++) {
    const [ax, az] = weg[i - 1], [bx, bz] = weg[i], l = Math.hypot(bx - ax, bz - az);
    if (s <= l || i === weg.length - 1) { const f = l ? Math.max(0, Math.min(1, s / l)) : 1; return { x: ax + (bx - ax) * f, z: az + (bz - az) * f, w: richtungAn(weg, f < 0.5 ? i - 1 : i) }; }
    s -= l;
  }
  return { x: weg[0][0], z: weg[0][1], w: 0 };
}

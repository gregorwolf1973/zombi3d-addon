// 0.74.0 Gefecht: Demarkationslinie entlang echter Straßen und Wege. Aus allen Wegen der Karte (welt.strassen, auch Fuß- und Feldwege) entsteht ein Netz
// (Knoten alle ≤ 6 m, Einmündungen verbunden); über freies Feld darf die Linie zum nächsten Weg springen (teurer). Dijkstra vom Weg nahe der Mitte der geraden
// Linie (d m nach Nordosten) nach Nordwesten und Südosten: teuer ist, sich weit von d zu entfernen, jeder Weg hat dazu einen festen Zufallspreis (Saat) – so
// springt die Linie zwischen parallelen Straßen und folgt Ecken und Häuserzeilen. Ergebnis: Kurve { t0, dt, n: [] } für gemeinsam/front.mjs.
import { frontLage, frontQuer, frontPunkt, hash01 } from '../gemeinsam/front.mjs';
import { Raster } from '../gemeinsam/raster.mjs';

const DT = 4, SCHRITT = 6, KREUZUNG = 4, SPRUNG = 45, SPRUNG_PREIS = 2.6, NAH_MIN = 20;   // NAH_MIN: so nah ans Safehouse kommt die Linie höchstens
const JE_WELT = new WeakMap();

// Wegenetz einmal je Welt: knoten [{ x, z, s (Weg-Nummer), nach: Map(Index → Länge × Faktor) }]
export function wegeNetz(strassen) {
  let netz = JE_WELT.get(strassen); if (netz) return netz;
  const kn = [], verb = (a, b, f = 1) => { if (a === b) return; const l = Math.hypot(kn[a].x - kn[b].x, kn[a].z - kn[b].z) * f; const alt = kn[a].nach.get(b); if (alt === undefined || l < alt) { kn[a].nach.set(b, l); kn[b].nach.set(a, l); } };
  strassen.forEach((s, nr) => {
    if (s.t === 'rail') return;
    let vor = -1;
    for (let i = 0; i < s.p.length; i += 2) {
      const bx = s.p[i], bz = s.p[i + 1], ax = i ? s.p[i - 2] : bx, az = i ? s.p[i - 1] : bz, m = i ? Math.max(1, Math.ceil(Math.hypot(bx - ax, bz - az) / SCHRITT)) : 1;
      for (let k = 1; k <= m; k++) { const neu = kn.push({ i: kn.length, x: ax + (bx - ax) * k / m, z: az + (bz - az) * k / m, s: nr, nach: new Map() }) - 1; if (vor >= 0) verb(vor, neu); vor = neu; }
    }
  });
  const raster = Raster.vonPunkten(kn, k => [k.x, k.z], 16);
  for (const a of kn) {   // Einmündungen; dazu je Knoten der nächste fremde Weg im Umkreis SPRUNG (über Feld, teurer)
    let best = null, bd = SPRUNG;
    for (const b of raster.bereich(a.x - SPRUNG, a.z - SPRUNG, a.x + SPRUNG, a.z + SPRUNG)) {
      if (b.s === a.s) continue; const d = Math.hypot(a.x - b.x, a.z - b.z);
      if (d < KREUZUNG) verb(a.i, b.i); else if (d < bd) { bd = d; best = b; }
    }
    if (best) verb(a.i, best.i, SPRUNG_PREIS);
  }
  JE_WELT.set(strassen, netz = { knoten: kn });
  return netz;
}

export function frontKurve(netz, ref, d, saat = 0) {
  const kn = netz?.knoten ?? []; if (kn.length < 2) return null;
  const n = kn.map(k => frontLage(ref, k)), t = kn.map(k => frontQuer(ref, k));
  const mitte = frontPunkt(ref, d, 0), WEIT = Math.max(50, Math.min(120, d * 0.6)), BAND = WEIT / 2;
  const imBand = i => Math.abs(n[i] - d) <= WEIT * 2.5;
  let start = -1, bd = Infinity;
  kn.forEach((k, i) => { if (!imBand(i)) return; const e = Math.hypot(k.x - mitte.x, k.z - mitte.z); if (e < bd) { bd = e; start = i; } });
  if (start < 0) return null;
  // Dijkstra (einfacher Binärheap)
  const kosten = new Float64Array(kn.length).fill(Infinity), vor = new Int32Array(kn.length).fill(-1), heap = [];
  const rein = (c, i) => { heap.push([c, i]); let j = heap.length - 1; while (j > 0) { const p = (j - 1) >> 1; if (heap[p][0] <= heap[j][0]) break; [heap[p], heap[j]] = [heap[j], heap[p]]; j = p; } };
  const raus = () => { const top = heap[0], last = heap.pop(); if (heap.length) { heap[0] = last; let j = 0; for (;;) { const a = 2 * j + 1, b = a + 1; let m = j; if (a < heap.length && heap[a][0] < heap[m][0]) m = a; if (b < heap.length && heap[b][0] < heap[m][0]) m = b; if (m === j) break; [heap[m], heap[j]] = [heap[j], heap[m]]; j = m; } } return top; };
  kosten[start] = 0; rein(0, start);
  while (heap.length) {
    const [c, i] = raus(); if (c > kosten[i]) continue;
    for (const [j, l] of kn[i].nach) {
      if (!imBand(j)) continue;
      const nm = (n[i] + n[j]) / 2 - d, preis = 0.55 + 1.1 * hash01(kn[j].s, 7, saat);
      const cj = c + l * (1 + (nm / BAND) ** 2) * preis;
      if (cj < kosten[j]) { kosten[j] = cj; vor[j] = i; rein(cj, j); }
    }
  }
  // Enden: so weit wie möglich nach Nordwesten bzw. Südosten, nahe d
  let L = start, R = start, bl = -Infinity, br = -Infinity;
  for (let i = 0; i < kn.length; i++) {
    if (kosten[i] === Infinity) continue;
    const abw = Math.abs(n[i] - d), wl = -t[i] - abw, wr = t[i] - abw;
    if (wl > bl) { bl = wl; L = i; } if (wr > br) { br = wr; R = i; }
  }
  const weg = e => { const p = []; for (let i = e; i >= 0; i = vor[i]) p.push(i); return p; };   // von e zurück zum Start
  const pfad = [...weg(L), ...weg(R).reverse().slice(1)];
  if (pfad.length < 2) return null;
  // in Abschnitte zu DT m entlang der Linie; je Abschnitt der Mittelwert der Lage
  const tmin = Math.min(...pfad.map(i => t[i])), tmax = Math.max(...pfad.map(i => t[i])), zahl = Math.max(2, Math.ceil((tmax - tmin) / DT) + 1);
  const summe = new Float64Array(zahl), anz = new Int32Array(zahl);
  for (let a = 0; a + 1 < pfad.length; a++) {   // Strecken fein abtasten, damit kein Abschnitt leer bleibt
    const i = pfad[a], j = pfad[a + 1], schritte = Math.max(1, Math.ceil(Math.abs(t[j] - t[i]) / (DT / 2)));
    for (let s = 0; s <= schritte; s++) { const u = s / schritte, tt = t[i] + (t[j] - t[i]) * u, nn = n[i] + (n[j] - n[i]) * u, b = Math.round((tt - tmin) / DT); summe[b] += nn; anz[b]++; }
  }
  let werte = Array.from(summe, (s, i) => (anz[i] ? s / anz[i] : NaN));
  for (let i = 0; i < zahl; i++) if (Number.isNaN(werte[i])) { let a = i - 1, b = i + 1; while (b < zahl && Number.isNaN(werte[b])) b++; werte[i] = a >= 0 && b < zahl ? (werte[a] + werte[b]) / 2 : a >= 0 ? werte[a] : werte[b]; }
  werte = werte.map((v, i) => (i && i < zahl - 1 ? (werte[i - 1] + 2 * v + werte[i + 1]) / 4 : v));
  werte = werte.map(v => Math.max(NAH_MIN, d - WEIT, Math.min(d + WEIT, v)));
  return { t0: Math.round(tmin * 10) / 10, dt: DT, n: werte.map(v => Math.round(v * 10) / 10) };
}

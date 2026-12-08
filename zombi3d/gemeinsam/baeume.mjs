// Bäume (0.33.0, Server UND Client): welche Art an welchem Platz steht, wo ihr Stamm auf Körperhöhe liegt und wie dick er dort ist.
// Aus diesen Werten kommen der Kollisionskreis (gemeinsam/kollision.mjs) und die Ausrichtung von Modell und Fernbild (client/pflanzen.mjs):
// der Stamm steht genau über dem Platz aus client/welt/baeume.json, so wie die Kollision.
import { BAUM_PROFIL } from './baumprofil.mjs';

export const BAUM_ARTEN = ['CommonTree_1', 'CommonTree_2', 'CommonTree_3', 'CommonTree_4', 'CommonTree_5', 'Pine_1', 'Pine_2', 'Pine_3'];
export const BAUM_QUER = 0.7;   // Baummodelle schmaler als hoch: sonst wären die Stämme zu dick
export const KOERPER_VON = 0.3, KOERPER_BIS = 1.6;   // m über dem Boden: in diesem Bereich stößt man an den Stamm

export const ortZufall = (x, z) => { const s = Math.sin(x * 12.9898 + z * 78.233) * 43758.5453; return s - Math.floor(s); };
// Art je Baum fest (70 % Laubbaum, 30 % Kiefer), Drehung ebenfalls aus dem Platz
export const baumArt = (x, z) => { const r = ortZufall(x, z); return Math.min(7, r < 0.7 ? Math.floor(r / 0.7 * 5) : 5 + Math.floor((r - 0.7) / 0.3 * 3)); };
export const baumDreh = (x, z) => ortZufall(z, x) * Math.PI * 2;

// Stammschnitt der Art in der Höhe f (Anteil der Baumhöhe), zwischen den Messhöhen geradlinig: [x, z, r]
export function schnittBei(art, f) {
  const p = BAUM_PROFIL[art];
  let i = 1; while (i < p.length - 1 && p[i][0] < f) i++;
  const a = p[i - 1], b = p[i], u = Math.max(0, Math.min(1, (f - a[0]) / (b[0] - a[0])));
  return [1, 2, 3].map(k => a[k] + (b[k] - a[k]) * u);
}
// Stamm eines Baums der Art `art` und Höhe h (m) auf Körperhöhe: mx/mz = Mitte im Modell (Anteil der Höhe, vor Drehung und Stauchung),
// r = Kollisionsradius in m: mittlere Dicke plus die halbe Neigung des Stamms auf diesem Stück
export function stammMasse(art, h) {
  const s = Array.from({ length: 6 }, (_, i) => schnittBei(art, (KOERPER_VON + (KOERPER_BIS - KOERPER_VON) * i / 5) / h));
  const mitte = k => (Math.min(...s.map(q => q[k])) + Math.max(...s.map(q => q[k]))) / 2, mx = mitte(0), mz = mitte(1);
  const dick = s.reduce((a, q) => a + q[2], 0) / s.length, neigung = Math.max(...s.map(q => Math.hypot(q[0] - mx, q[1] - mz)));
  return { mx, mz, r: (dick + neigung / 2) * h * BAUM_QUER };
}
// Baumliste aus baeume.json ([x, z, Höhe, größter Radius?]) → [x, z, Höhe, Kollisionsradius]. Der vierte Wert der Datei deckelt einzelne Bäume,
// die sonst eine Tür, einen Behälter oder ein Fahrzeug zustellen würden (tools/hindernisse_pruefen.mjs).
export const mitStamm = baeume => baeume.map(([x, z, h, hoechstens]) => [x, z, h, +Math.min(stammMasse(baumArt(x, z), h ?? 6).r, hoechstens ?? Infinity).toFixed(3)]);

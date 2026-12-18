// Paket 3 der Stationen bei Brandl (12.12.2026): Drohnenausbildung. Tafel und Startfeld links hinter der Startreihe (hinter dem Haus bei e 0, zwischen Sprengplatz und Nebenstraße),
// ein Torparcours für die FPV-Drohne um den Sprengplatz, versteckte Fahrzeuge im Ort rechts der B11 für die Beobachtungsdrohne und ein BTR als Ziel des FPV-Angriffs.
// Ortsangaben in Bahnkoordinaten (e die Bahn hinauf ab der Startreihe, q quer, links positiv) wie gemeinsam/stationen.mjs. Ohne three.js.
import { spFrei } from './stationen.mjs';
import { uhFrei } from './uebungshaus.mjs';
export const DP = Object.freeze({
  tafel: { e: -17, q: 57 }, reichweite: 4,
  feld: { e: -21, q: 63, r: 2.5 },                                   // Start- und Landefeld (Plane mit „H“)
  frei: { e0: -26, e1: -14, q0: 54, q1: 68 },                           // ohne Bäume und Büsche
  torR: 2.5, torFrei: 6, wegFrei: 3.5,                                 // Ring-Innenradius; Bäume so nah an Toren bzw. an der Flugstrecke werden gefällt
  // Tore [e, q, Höhe über Boden m]: einmal um den Sprengplatz herum und zurück
  tore: [[-30, 64, 4], [-50, 66, 6], [-78, 52, 8], [-80, 30, 12], [-60, 12, 5], [-40, 20, 3], [-47, 38, 10], [-24, 58, 3]],
  parcoursGut: 60,                                                     // s: so schnell gilt der Parcours als gut geflogen (der Akku hält 75 s)
  angriff: { e: -138, q: 16, fz: 'btr82' },                            // FPV-Ziel, etwa 130 m vom Startfeld
  // Verstecke im Ort (rechts der B11, 200–300 m): je Übung stehen drei Fahrzeuge an dreien davon
  beob: [[-102, -116], [-138, -140], [-96, -152], [-174, -86], [-78, -122], [-36, -194], [-12, -158], [-150, -182], [-210, -74], [-228, -134]],
  beobFz: ['kamaz', 'btr82', 'grad'], beobAnzahl: 3,
  // 13.12.: Suchkreise (Mitte bis hilfeVersatz m neben dem Fahrzeug). 18.12. Gregor: „Die Fahrzeuge mit der Aufklärungsdrohne zu finden ist zu schwierig“ –
  // schon nach 1 min statt 3, der Kreis schrumpft dann in 2 min von hilfeR auf hilfeRmin m; markiert gilt bis markR m neben dem Fahrzeug (vorher 5)
  hilfeNach: 60, hilfeR: 30, hilfeRmin: 12, hilfeSchrumpf: 120, hilfeVersatz: 8, markR: 8,
});
// Radius der Suchkreise t s nach Übungsbeginn
export const hilfeRadius = t => Math.round(DP.hilfeR - (DP.hilfeR - DP.hilfeRmin) * Math.min(1, Math.max(0, (t - DP.hilfeNach) / DP.hilfeSchrumpf)));
export const DP_FZ_R = 2.2;   // Trefferzylinder der Zielfahrzeuge (m)

const welt = (m, ux, uz) => (e, q) => ({ x: m.x + ux * e + uz * q, z: m.z + uz * e - ux * q });

// Aufstellung (ohne Höhen: die Tore stehen h m über dem Boden an ihrem Ort). Tore schauen in Flugrichtung (vom vorigen Tor bzw. vom Startfeld her).
export function dpAufstellung(m, ux, uz) {
  const W = welt(m, ux, uz), t = W(DP.tafel.e, DP.tafel.q), tafel = { ...t, w: Math.atan2(m.x - t.x, m.z - t.z) };
  const fx = Math.sin(tafel.w), fz = Math.cos(tafel.w), lehrer = { x: t.x + fx * 1.0 + fz * 1.4, z: t.z + fz * 1.0 - fx * 1.4 };
  const feld = { ...W(DP.feld.e, DP.feld.q), r: DP.feld.r };
  let vor = feld;
  const tore = DP.tore.map(([e, q, h], i) => { const p = W(e, q), w = Math.atan2(p.x - vor.x, p.z - vor.z); vor = p; return { i, ...p, h, w, r: DP.torR }; });
  const a = W(DP.angriff.e, DP.angriff.q), angriff = { ...a, w: Math.atan2(feld.x - a.x, feld.z - a.z) + Math.PI / 2, fz: DP.angriff.fz };   // quer zum Anflug
  const beob = DP.beob.map(([e, q], i) => ({ ...W(e, q), w: (i * 1.7) % (Math.PI * 2) }));
  return { tafel, lehrer, feld, tore, angriff, beob };
}

// Abstand des Punkts (x, z) zur Strecke a–b (waagrecht)
const zurStrecke = (x, z, a, b) => {
  const dx = b.x - a.x, dz = b.z - a.z, L2 = dx * dx + dz * dz || 1, t = Math.max(0, Math.min(1, ((x - a.x) * dx + (z - a.z) * dz) / L2));
  return Math.hypot(x - a.x - dx * t, z - a.z - dz * t);
};
let merk = null;
const aufstellungMerken = (m, ux, uz) => { if (merk?.m.x !== m.x || merk.m.z !== m.z || merk.ux !== ux) merk = { m: { x: m.x, z: m.z }, ux, A: dpAufstellung(m, ux, uz) }; return merk.A; };
// freiräumen (Bäume, Büsche)? Rechteck um Tafel und Startfeld, Umgebung der Tore, Flugstrecke des Parcours
export function dpFrei(m, ux, uz, x, z, dp = null) {
  const dx = x - m.x, dz = z - m.z, e = dx * ux + dz * uz, q = dx * uz - dz * ux, F = DP.frei;
  if (e >= F.e0 && e <= F.e1 && q >= F.q0 && q <= F.q1) return true;
  if (e > -10 || e < -95 || q < 0 || q > 80) return false;   // schnell: weit weg vom Parcours
  const A = dp ?? aufstellungMerken(m, ux, uz);
  let vor = A.feld;
  for (const t of A.tore) { if (Math.hypot(x - t.x, z - t.z) < DP.torFrei || zurStrecke(x, z, vor, t) < DP.wegFrei) return true; vor = t; }
  return zurStrecke(x, z, vor, A.feld) < DP.wegFrei;
}

// Flug a → b ({ x, y, z }) durch das Tor t (Mitte in Höhe y = boden + h)? Durch die Ebene des Rings (in beiden Richtungen) innerhalb des Radius
export function torDurchflug(t, y, a, b) {
  const nx = Math.sin(t.w), nz = Math.cos(t.w), va = (a.x - t.x) * nx + (a.z - t.z) * nz, vb = (b.x - t.x) * nx + (b.z - t.z) * nz;
  if (va * vb > 0 || va === vb) return false;
  const s = va / (va - vb), px = a.x + (b.x - a.x) * s - t.x, py = a.y + (b.y - a.y) * s - y, pz = a.z + (b.z - a.z) * s - t.z;
  return Math.hypot(px, py, pz) <= t.r;
}
// Strecke a → b trifft das Zielfahrzeug (Zylinder Radius DP_FZ_R, Höhe hoch über boden)? → Anteil s (0..1) oder null
export function fzTreffer(f, boden, hoch, a, b) {
  const dx = b.x - a.x, dz = b.z - a.z;
  for (let i = 0; i <= 8; i++) {   // grob genug für die Schrittweite des Drohnenflugs (bis 5 m je Nachricht)
    const s = i / 8, x = a.x + dx * s, z = a.z + dz * s, y = a.y + (b.y - a.y) * s;
    if (Math.hypot(x - f.x, z - f.z) <= DP_FZ_R && y - boden <= hoch + 0.3) return s;
  }
  return null;
}
// alle Stationsflächen (Spreng- und Wurfplatz, Dummyreihe, Drohnenplatz und Parcours, Übungshaus) frei von Bäumen und Büschen?
export const stationenFrei = (m, ux, uz, x, z) => spFrei(m, ux, uz, x, z) || dpFrei(m, ux, uz, x, z) || uhFrei(m, ux, uz, x, z);

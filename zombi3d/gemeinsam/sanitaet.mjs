// Sanitätsstelle der Bundeswehr (Gregor 8.12., Stufe 1 ohne Tragen-Trupps): ein Unimog in Tarnfarben mit Rotem Kreuz und daneben eine Reihe Feldbetten,
// ordentlich parallel zur Straße, mit Durchgang zwischen Wagen und Betten und zwischen den Betten; die Fahrbahn bleibt frei. Wer verwundet dort steht, wird versorgt.
// Der Server sucht den Platz (server/sanitaet.mjs) und schickt ihn ('san'); Kollision auf beiden Seiten über kollision.setzeSan(sanHindernisse(...)).
import { FAHRZEUGE } from './fahrzeuge.mjs';
import { TG, UG } from './tiefgarage.mjs';

export const SAN = Object.freeze({ betten: 6, bettL: 1.95, bettB: 0.75, bettH: 0.45, bettAbstand: 1.7, luecke: 3, rand: 1.6, heilR: 8, heilLp: 5, nahMin: 25, nahMax: 220 });
const STRASSEN = new Set(['residential', 'tertiary', 'secondary', 'unclassified', 'living_street', 'service']);

// Lage aller Teile zu einem Punkt (x, z) am Straßenrand und der Straßenrichtung w: Unimog längs zur Straße, dahinter die Betten quer (Kopfende von der Straße weg)
export function sanTeile(x, z, w) {
  const ux = Math.sin(w), uz = Math.cos(w), U = FAHRZEUGE.unimog, betten = [];
  for (let i = 0; i < SAN.betten; i++) { const d = U.l / 2 + SAN.luecke + SAN.bettB / 2 + i * SAN.bettAbstand; betten.push({ x: x + ux * d, z: z + uz * d, w: w + Math.PI / 2 }); }
  return { unimog: { x, z, w }, betten };
}
export const sanLaenge = () => FAHRZEUGE.unimog.l + SAN.luecke + SAN.betten * SAN.bettAbstand;
// Mitte von Wagen und Bettenreihe (Heilkreis, Auftragsort)
export function sanMitte(p) { const halb = sanLaenge() / 2; return { x: p.x + Math.sin(p.w) * (halb - 2.75), z: p.z + Math.cos(p.w) * (halb - 2.75) }; }
// 13.12. Gregor: Verbandsplatz in der Tiefgarage (Auftrag „verbandsplatz“, server/auftraege.mjs) – in der Mittelgasse des Arms unter dem Karl-Lederer-Platz,
// 70 m vom Tor der Rathaus-Rampe, längs der Gasse (Betten quer); Geschoss UG
export function sanTiefgarage() {
  const A = TG.arme[0], dx = A.b[0] - A.a[0], dz = A.b[1] - A.a[1], L = Math.hypot(dx, dz), l = 70;
  return { x: A.a[0] + dx / L * l, z: A.a[1] + dz / L * l, w: Math.atan2(dx, dz), eb: UG };
}

// Platz suchen: am Rand einer Straße in der Nähe von `start`, alle Teile frei. strassen: [{ t, b, gl, gr, p: [x, z, …] }], frei(x, z, r). → { x, z, w } oder null
export function sanPlatz({ strassen, start, frei }) {
  const U = FAHRZEUGE.unimog, L = sanLaenge(); let best = null, bestD = Infinity;
  for (const s of strassen ?? []) {
    if (!STRASSEN.has(s.t) || !s.p) continue;
    for (let i = 0; i + 3 < s.p.length; i += 2) {
      const x0 = s.p[i], z0 = s.p[i + 1], x1 = s.p[i + 2], z1 = s.p[i + 3], l = Math.hypot(x1 - x0, z1 - z0); if (l < L + 2) continue;
      const ux = (x1 - x0) / l, uz = (z1 - z0) / l, w = Math.atan2(ux, uz);
      for (const seite of [1, -1]) {
        const quer = (s.b ?? 5) / 2 + ((seite > 0 ? s.gr : s.gl) ?? 0) + SAN.rand + SAN.bettL / 2;
        for (let a = 1 + U.l / 2; a + L - U.l / 2 + 1 <= l; a += 4) {
          const x = x0 + ux * a + uz * seite * quer, z = z0 + uz * a - ux * seite * quer, d = Math.hypot(x - start.x, z - start.z);
          if (d < SAN.nahMin || d > SAN.nahMax || d >= bestD) continue;
          const t = sanTeile(x, z, w);
          if ([-2, 0, 2].every(v => frei(x + ux * v, z + uz * v, 1.5)) && t.betten.every(b => frei(b.x, b.z, 1.1))) { best = { x, z, w }; bestD = d; }
        }
      }
    }
  }
  return best;
}
// Hindernisse (gemeinsam/hindernisse.mjs): der Wagen sperrt, über die niedrigen Betten steigt man (kiste)
export function sanHindernisse(p) {
  if (!p) return []; const t = sanTeile(p.x, p.z, p.w), U = FAHRZEUGE.unimog;
  return [{ ...t.unimog, l: U.l, b: U.b, h: U.h }, ...t.betten.map(b => ({ ...b, l: SAN.bettL, b: SAN.bettB, h: SAN.bettH, kiste: true }))];
}

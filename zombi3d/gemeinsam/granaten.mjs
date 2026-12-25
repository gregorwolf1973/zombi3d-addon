// 0.55.0 Handgranate und Molotowcocktail (Gregor): Werte und Flugbahn – Server (server/granaten.mjs) und Client (client/granatklient.mjs) rechnen dieselbe Bahn.
import { HD_EB } from './hochdach.mjs';
import { WURF_HOEHE, wurfSchritt } from './wurf.mjs';

export const GRANATEN_ARTEN = ['granate', 'molotow', 'rauch'];     // Index = Netz-Wert; gleich der Gegenstands-Id (0.79.0 Rauch: Nebelwand, gemeinsam/nebel.mjs)
export const GRANATE = Object.freeze({ zuender: 3, radius: 6.5, schaden: 400, spieler: 90, laerm: 70 });   // s; m; Schaden an Zombies bzw. höchstens an Spielern; m Lärm
export const MOLOTOW = Object.freeze({ dauer: 60, voll: 15, rest: 0.15, radius: 3.5, takt: 0.5, schaden: 25, spieler: 6, laerm: 15 });   // Schaden je Takt
// 11.12. Gregor („werfen aus zu großer Entfernung und treffen mich oder werfen bei weitem nicht bis zum Ziel“): Bots und Soldaten werfen nur, wenn die
// vorausberechnete Granate höchstens WURF_TREFF m neben dem Ziel zündet und im Umkreis WURF_FREI um diesen Punkt kein Eigener steht (server/granaten.mjs freundeAm)
export const WURF_TREFF = 3, WURF_FREI = GRANATE.radius + 3;
// 24.12. Gregor („werden die Handgranaten zu weit geworfen?“): 17 → 14 m/s – geradeaus gut 15 m, höchstens etwa 30 m mit Ausrollen (US-Handbuch TC 3-23.30: 35 m im Stehen ohne Druck); im Liegen WURF_LIEGEND davon
export const WURF_KRAFT = 14, WURF_AUFWAERTS = 2.8, WURF_LIEGEND = 0.65, WURF_PAUSE = 1.2;   // m/s in Blickrichtung, m/s zusätzlich nach oben; s zwischen zwei Würfen
export const wurfFaktor = l => (l?.hingelegt ? WURF_LIEGEND : 1), WURF_UEBUNG = 1.17;   // Wurfplatz am Schießstand: in Ruhe und mit vollem Schwung (Zielkreis 35 m)
export const SCHRITT = 0.02;
// 0.58.0 (Gregor): der Brand dauert eine Minute – `voll` s mit ganzer Kraft, dann wird er gleichmäßig weniger bis auf `rest`; die Schadensfläche schrumpft mit
export const brandStaerke = t => (t <= MOLOTOW.voll ? 1 : Math.max(MOLOTOW.rest, 1 - (1 - MOLOTOW.rest) * (t - MOLOTOW.voll) / (MOLOTOW.dauer - MOLOTOW.voll)));
export const brandRadius = t => MOLOTOW.radius * (0.35 + 0.65 * brandStaerke(t));

// Geschoss beim Abwurf: (x, z) Werfer, boden = Höhe dort, d = Blickrichtung (normiert)
export function abwurf(art, x, z, boden, d, ebene = 0) {
  return { art, x, y: boden + WURF_HOEHE, z, vx: d[0] * WURF_KRAFT, vy: d[1] * WURF_KRAFT + WURF_AUFWAERTS, vz: d[2] * WURF_KRAFT, ebene, t: 0, liegt: false };
}
// Ein Teilschritt. Die Granate prallt an Wänden ab und bleibt am Boden liegen (rollt kurz aus); true = berührt gerade Wand oder Boden (der Molotow zerplatzt dann)
export function flug(g, h, kollision, gelaende) {
  g.t += h; if (g.liegt) return true;
  const x = g.x, y = g.y, z = g.z; wurfSchritt(g, h);
  let stoss = false;
  // 1.0: Wände nur bis zum First, Zäune bis zu ihrer Höhe (kollision.wurfFrei) – über Garagen und niedrige Häuser fliegt die Granate hinweg
  const frei = kollision.wurfFrei ? kollision.wurfFrei(x, y, z, g.x, g.y, g.z, g.ebene, (px, pz) => gelaende.hoeheAn(px, pz, g.ebene)) : kollision.sichtfrei(x, z, g.x, g.z, g.ebene);
  if (!frei) { g.x = x; g.z = z; g.vx *= -0.25; g.vz *= -0.25; stoss = true; }
  if (kollision.hoch && (g.ebene === 0 || g.ebene === HD_EB)) { const D = kollision.hoch.an(g.x, g.z); g.ebene = D && y >= D.y - 0.1 ? HD_EB : g.ebene === HD_EB ? 0 : g.ebene; }   // 24.12. LVL3: über einem Hochhausdach gilt dessen Ebene, daneben fällt sie auf die Straße
  let boden = gelaende.hoeheAn(g.x, g.z, g.ebene);
  if (!g.ebene) { const dach = kollision.dachAn?.(g.x, g.z); if (dach != null && dach > boden && y >= dach - 0.1) boden = dach; }   // von oben aufs Dach: bleibt dort liegen (oder rollt herunter)
  if (g.y <= boden + 0.05) {
    g.y = boden + 0.05; stoss = true;
    if (Math.abs(g.vy) < 2.5) { g.vy = 0; g.vx *= 0.9; g.vz *= 0.9; if (Math.hypot(g.vx, g.vz) < 0.5) g.liegt = true; }
    else { g.vy *= -0.3; g.vx *= 0.55; g.vz *= 0.55; }
  }
  return stoss;
}

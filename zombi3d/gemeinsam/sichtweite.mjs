// 0.99.153 Paket K (Gregor 11.12.: „Ein Panzer beschießt mich, obwohl ich ihn wegen Nebel, Nacht oder Sichtweite gar nicht sehen kann“):
// die Sichtweite des Fernnebels als reine Rechnung für Client und Server. Der Client zeichnet damit den Nebel (client/szene.mjs nebelSetzen),
// der Server begrenzt damit jede Kampfentfernung (server/tageszeit.mjs weltSicht; Soldaten, Wachen, Bots, Kolonnen, Bordwaffen, Postenpanzer).
//   fern = sicht × nebelF × fb × (1 − 0,35 × Regen) × (1 − 0,82 × Nebel)
//   sicht  = Sichtweite der Grafikstufe (client/qualitaetsregler.mjs, 200–720 m); der Server rechnet mit der besten Stufe (SICHT_BESTE)
//   nebelF = Nacht (gemeinsam/tageszeit.mjs licht().nebelF: 1 am Tag, 0,55–0,4 in voller Nacht je nach „Nachtdunkelheit“)
//   fb     = Bewölkung: 1 − 0,5 × glatt(0,2…0,95; b) × (1 − dunkel) – nur am Tag
import { glatt } from './wetter.mjs';

export const SICHT_BESTE = 720;          // m: Nebel-fern der besten Grafikstufe (STUFEN[0].sicht; tests/paket099153_k_sichtweite prüft die Gleichheit)
export const ERKENNBAR = 0.9;            // Anteil von fern, bis zu dem ein Ziel im Nebel noch zu erkennen ist (bei fern selbst ist es ganz im Nebel verschwunden)
export const VERFOLGEN = 1.1;            // ein laufendes Ziel in Sicht darf so weit über die Grenze hinaus verfolgt werden
export const GERAET_SICHT = Object.freeze([30, 2000]);   // m: Grenzen für die vom Gerät gemeldete Sichtweite (Nachricht 'sichtw')

export const bewoelkungF = (bew = 0, dunkel = 0) => 1 - 0.5 * glatt(0.2, 0.95, bew) * (1 - dunkel);
// z = { nebelF, fb, regen, nebel } → Faktor auf die Sichtweite der Grafikstufe
export const nebelFaktor = z => (z.nebelF ?? 1) * (z.fb ?? 1) * (1 - 0.35 * (z.regen ?? 0)) * (1 - 0.82 * (z.nebel ?? 0));
export const nebelFern = (sicht, z) => sicht * nebelFaktor(z);
export const nebelNah = (sicht, z) => sicht * 0.4 * nebelFaktor(z) * (1 - 0.8 * (z.nebel ?? 0)) * (0.5 + 0.5 * (z.fb ?? 1));
// Weltsicht des Servers (m): so weit kann am besten Gerät bei diesem Licht und Wetter überhaupt jemand etwas erkennen
export const weltSicht = z => ERKENNBAR * nebelFern(SICHT_BESTE, z);
// gemeldetes Nebel-fern eines Geräts → gültiger Wert oder undefined
export const geraetSicht = v => (Number.isFinite(v) && v > 0 ? Math.max(GERAET_SICHT[0], Math.min(GERAET_SICHT[1], v)) : undefined);
// Grenze der Kampfentfernung auf ein Ziel: Weltsicht, und bei einem Menschen am Gerät nie weiter, als sein Gerät zeichnet (geraet = sein gemeldetes Nebel-fern).
// laufend: dieses Ziel wird schon bekämpft → kleiner Aufschlag, damit es an der Grenze nicht flackert
export const kampfGrenze = (welt, geraet, laufend = false) => Math.min(welt ?? Infinity, geraet > 0 ? geraet * ERKENNBAR : Infinity) * (laufend ? VERFOLGEN : 1);
// Sichtweite der Geräte der Menschen an Bord des Fahrzeugs f (die kleinste; Bots melden nichts) – auf ihr Fahrzeug schießt niemand weiter. lauf: Map Sitzung → Lauf
export function fahrzeugSicht(lauf, f) { let m; for (const sid of f?.insassen ?? []) { const g = lauf.get(sid)?.geraetSicht; if (g > 0 && !(g > m)) m = g; } return m; }

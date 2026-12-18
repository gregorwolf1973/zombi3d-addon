// 0.97.0 Aufsitzen auf Panzern (Server: server/vorruecken.mjs, Client: client/gegnerklient.mjs): Sitzplätze und Deckhöhen, von beiden Seiten benutzt.
import { FAHRZEUGE } from './fahrzeuge.mjs';
import { zombieHoehe, ZOMBIE_NENNHOEHE, FIGUREN_VERZUG_MS, INTERPOLATION_MS } from './regeln.mjs';

// Höhe (m über dem Boden) der Fläche unter jedem Sitzplatz, an den Modellen gemessen (tools/deck_messen.mjs; 17.12. Gregor: „die Soldaten schweben auf dem Panzer“ – vorher
// je Fahrzeug eine geschätzte Höhe, 8–80 cm zu hoch). Reihenfolge wie sitzplaetze()
export const DECK = {
  t80: [1.38, 1.38, 1.46, 1.46, 1.38, 1.42, 1.42], btr82: [2.0, 2.0, 1.93, 1.93, 1.99, 1.76, 1.76], leopard: [1.65, 1.65, 1.52, 1.52, 1.62, 1.47, 1.47],
  marder: [1.92, 1.92, 1.75, 1.75, 1.92, 1.76, 1.76], puma: [1.87, 1.89, 1.9, 1.91, 1.86, 1.9, 1.9],
};
// Sitzplätze [längs, quer] im Fahrzeugrahmen (längs nach vorn, quer links positiv) – hinten auf dem Motorraum und seitlich neben dem Turm
export function sitzplaetze(art) {
  const F = FAHRZEUGE[art]; if (!F) return [];
  const kl = F.kl ?? F.l, hinten = (F.kv ?? 0) - kl / 2;   // Heck der Wanne
  const a = SEITE_AUSSEN[art] ?? 0, s = 1.35 + a, s2 = 1.4 + a;
  return [[hinten + 1.0, -0.85], [hinten + 1.0, 0.85], [hinten + 2.3, -s], [hinten + 2.3, s], [hinten + (HECK_MITTE[art] ?? 0.5), 0], [hinten + 3.4, -s2], [hinten + 3.4, s2]];
}
// 0.99.150 Gregor 11.12.: Leopard-Seitensitze 10 cm weiter außen (saßen sonst ~4 cm im Aufbau; Figur und Trefferform rücken mit, beide rechnen von hier)
export const SEITE_AUSSEN = { leopard: 0.1, btr82: -0.2 };   // BTR: die Seiten fallen schräg ab, man sitzt weiter innen auf dem Dach
const HECK_MITTE = { t80: 1.0 };   // T-90: ganz hinten liegen die Zusatztanks
// 17.12. Seitensitze neben dem Turm: Die Beine hängen über die Bordwand, statt in der Luft zu liegen. → Abstand der Füße vor der Hüfte (m) oder 0 (Füße auf dem Deck)
export const baumeln = (art, lang, quer) => { const F = FAHRZEUGE[art]; return !F || Math.abs(quer) < 1 ? 0 : Math.min(0.68, Math.max(0.5, F.b / 2 - Math.abs(quer) + 0.12)); };
export const deckHoehe = (art, platz = 0) => DECK[art]?.[platz] ?? (FAHRZEUGE[art]?.h ?? 2) * 0.75;

// Paket 3c: Die Figur sitzt mit dem Becken auf dem Deck (client/soldatpose.mjs SITZ.tief: die Figur sinkt um 0,8 m × Größenfaktor). Trefferzonen (gemeinsam/schuss.mjs) und Augenhöhe
// rechnen darum vom Fuß = Deckhöhe − Sitztiefe statt vom Boden. Liefert den Zuschlag (m) auf die Bodenhöhe; 0 für alle, die nicht aufgesessen sind.
export const SITZ_TIEF = 0.8;
// 0.99.150 sitzKorr: Höhe des Fahrzeugs (gemeinsam/fahren.mjs lageAufGelaende, wie es der Client zeichnet) über dem Gelände am Sitzplatz – am Hang oder auf einer Kuppe liegt
// das Deck sonst bis zu einigen Dezimetern neben der gezeichneten Figur (server/vorruecken.mjs setzen)
export const sitzTief = z => SITZ_TIEF * zombieHoehe(z.id, z.typ) / ZOMBIE_NENNHOEHE;
export const sitzFuss = z => (z.deck ? z.deck + (z.sitzKorr ?? 0) - sitzTief(z) : 0);
// 0.99.150 Der Client zeichnet Aufgesessene mit dem Fahrzeug (Darstellzeit der Fahrzeuge, INTERPOLATION_MS), Zombies/Soldaten aber FIGUREN_VERZUG_MS in der Vergangenheit;
// der Schuss meldet die Soldaten-Darstellzeit → für Aufgesessene so viel weniger zurückrechnen (bei 10 m/s waren das 0,7 m daneben)
export const REITER_VORLAUF_MS = FIGUREN_VERZUG_MS - INTERPOLATION_MS;

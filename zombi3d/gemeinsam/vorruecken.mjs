// 0.97.0 Aufsitzen auf Panzern (Server: server/vorruecken.mjs, Client: client/gegnerklient.mjs): Sitzplätze und Deckhöhen, von beiden Seiten benutzt.
import { FAHRZEUGE } from './fahrzeuge.mjs';
import { zombieHoehe, ZOMBIE_NENNHOEHE, FIGUREN_VERZUG_MS, INTERPOLATION_MS } from './regeln.mjs';

// Höhe (m über dem Boden) des Hecks/der Wanne, auf dem man sitzt (Motorraumdeck hinter dem Turm); geschätzt nach Wannenhöhen: T-90 ~1,6 m, Leopard 2 ~1,8 m, Marder ~2 m
export const DECK = { t80: 1.6, btr82: 2.3, leopard: 1.8, marder: 2.0, puma: 2.1 };
// Sitzplätze [längs, quer] im Fahrzeugrahmen (längs nach vorn, quer links positiv) – hinten auf dem Motorraum und seitlich neben dem Turm
export function sitzplaetze(art) {
  const F = FAHRZEUGE[art]; if (!F) return [];
  const kl = F.kl ?? F.l, hinten = (F.kv ?? 0) - kl / 2;   // Heck der Wanne
  const a = SEITE_AUSSEN[art] ?? 0, s = 1.35 + a, s2 = 1.4 + a;
  return [[hinten + 1.0, -0.85], [hinten + 1.0, 0.85], [hinten + 2.3, -s], [hinten + 2.3, s], [hinten + 0.5, 0], [hinten + 3.4, -s2], [hinten + 3.4, s2]];
}
// 0.99.150 Gregor 11.12.: Leopard-Seitensitze 10 cm weiter außen (saßen sonst ~4 cm im Aufbau; Figur und Trefferform rücken mit, beide rechnen von hier)
export const SEITE_AUSSEN = { leopard: 0.1 };
export const deckHoehe = art => DECK[art] ?? (FAHRZEUGE[art]?.h ?? 2) * 0.75;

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

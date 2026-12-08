// 0.97.0 Aufsitzen auf Panzern (Server: server/vorruecken.mjs, Client: client/gegnerklient.mjs): Sitzplätze und Deckhöhen, von beiden Seiten benutzt.
import { FAHRZEUGE } from './fahrzeuge.mjs';

// Höhe (m über dem Boden) des Hecks/der Wanne, auf dem man sitzt (Motorraumdeck hinter dem Turm); geschätzt nach Wannenhöhen: T-90 ~1,6 m, Leopard 2 ~1,8 m, Marder ~2 m
export const DECK = { t80: 1.6, btr82: 2.3, leopard: 1.8, marder: 2.0, puma: 2.1 };
// Sitzplätze [längs, quer] im Fahrzeugrahmen (längs nach vorn, quer links positiv) – hinten auf dem Motorraum und seitlich neben dem Turm
export function sitzplaetze(art) {
  const F = FAHRZEUGE[art]; if (!F) return [];
  const kl = F.kl ?? F.l, hinten = (F.kv ?? 0) - kl / 2;   // Heck der Wanne
  return [[hinten + 1.0, -0.85], [hinten + 1.0, 0.85], [hinten + 2.3, -1.35], [hinten + 2.3, 1.35], [hinten + 0.5, 0], [hinten + 3.4, -1.4], [hinten + 3.4, 1.4]];
}
export const deckHoehe = art => DECK[art] ?? (FAHRZEUGE[art]?.h ?? 2) * 0.75;

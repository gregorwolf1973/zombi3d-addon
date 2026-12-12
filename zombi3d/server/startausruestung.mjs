// Ausrüstungswahl beim Start im Krieg: die auf der Startseite gewählten 4 Plätze ausgeben (Regeln: gemeinsam/startausruestung.mjs). Die Wahl ersetzt die
// Startpistole samt Reserve. Angelegt wird über autoWaffen (server/autowaffen.mjs): Waffen auf ihre Plätze, Weste an, Helm auf – nichts doppelt.
import { startPruefen, startDinge, botStartDinge } from '../gemeinsam/startausruestung.mjs';
import { autoWaffen } from './autowaffen.mjs';

const an = einst => einst?.spielart === 'gefecht' && !!einst.startwahl?.an;

// Inventar und Waffen des Laufs durch die Wahl ersetzen (der Lauf ist frisch oder gerade ausgeräumt)
export function startAusgeben(l, wahl, dinge = startDinge(wahl)) {   // dinge: Bots bekommen ihre eigene Ausstattung (botStartDinge)
  const w = l.w;
  l.inv.plaetze = []; l.inv.rucksack = false; l.inv.angelegt = null;
  Object.assign(w, { plaetze: [null, null], aktiv: 0, daempfer: false, weste: null, helm: null, nachladenT: 0, feuerT: 0, abgelegt: null, invWaffen: {} });
  for (const d of dinge) l.inv.hinzu(d.id, d.n, d.mag);
  if ((l.seite ?? 'bw') === 'bw' && !l.inv.zaehle('kampfheadset')) l.inv.hinzu('kampfheadset', 1);   // 0.99.92 Gregor: Spieler und Bots der Bundeswehr starten mit Kampf-Headset (zusätzlich zu den 4 Plätzen der Wahl)
  l.inv.angelegt = null;   // „Rucksack angelegt“ nicht eigens melden
  const aktion = l.aktion, unten = l.unten; l.aktion = null; l.unten = false; autoWaffen(l); l.aktion = aktion; l.unten = unten;
  l.inv.geaendert = true; w.aenderung = true;
}

// Beitritt: roh = options.ausruestung des Clients (oder nichts → Vorgabe), bekannt = Rückkehrer. Liefert eine Meldung für den Spieler oder ''.
export function startBeitritt(einst, l, roh, bekannt) {
  if (!an(einst)) return '';
  l.startwahl = startPruefen(l.bot ? undefined : roh, l.seite ?? 'bw', einst.startwahl.aus);   // Bots: die Vorgabe ihrer Seite (Gregor 8.12.: „Da sind noch immer Bots mit Hackebeil?“)
  if (bekannt) return Array.isArray(roh) ? 'Du warst schon im Spiel: Deine Ausrüstung bleibt, wie sie war.' : '';
  ausgeben(einst, l); return '';
}
const ausgeben = (einst, l) => startAusgeben(l, l.startwahl, l.bot ? botStartDinge(l.seite ?? 'bw', einst.startwahl.aus) : undefined);
// Neustart nach dem Tod (tod = true, nur wenn in der Verwaltung an) oder neues Spiel
export function startNeu(einst, l, tod) {
  if (!an(einst) || !l.startwahl || (tod && !einst.startwahl.neu)) return;
  ausgeben(einst, l);
}

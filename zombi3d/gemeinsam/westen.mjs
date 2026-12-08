// Schutzwesten (0.75): Splitterschutzweste und schusssichere Weste (Schutzweste Klasse IV). Gilt in beiden Spielarten. Reine Rechnung, Server und Tests.
// Eine Weste wird angezogen (l.w.weste = { id, halt }); jede hat HALT_MAX Punkte, jeder abgefangene Treffer kostet den abgefangenen Schaden.
// Quelle des Schadens: 'schuss' (Gewehrschuss, nur Treffer in den Rumpf) | 'splitter' (Granaten, Einschläge, Raketen, Kanone). Kopf und Beine bleiben ungeschützt.
export const WESTEN = ['splitterweste', 'schutzweste'];
export const HALT_MAX = 100;
// Vorgaben in % Schadensminderung (Verwaltung, Gruppe Kampf: einst.westen)
export const WESTEN_VORGABE = { splitterSplitter: 50, splitterSchuss: 20, schutzSchuss: 60, schutzSplitter: 50, haltbarkeit: HALT_MAX, soldat: 8 };
export const istWeste = id => WESTEN.includes(id);
export const westeAnteil = (id, quelle, zone, wert = WESTEN_VORGABE) => {
  if (quelle === 'schuss' && zone && zone !== 'rumpf') return 0;
  const k = (id === 'schutzweste' ? 'schutz' : 'splitter') + (quelle === 'splitter' ? 'Splitter' : 'Schuss');
  return Math.max(0, Math.min(1, (wert[k] ?? WESTEN_VORGABE[k] ?? 0) / 100));
};
// Wirkung einer getragenen Weste auf einen Treffer: liefert { menge (durchkommend), text? }; zieht die Haltbarkeit ab
export function westeWirkt(w, menge, quelle, zone, wert = WESTEN_VORGABE) {
  const we = w.weste; if (!we || !quelle || !(menge > 0) || !(we.halt > 0)) return { menge };
  const gefangen = Math.min(menge * westeAnteil(we.id, quelle, zone, wert), we.halt);
  if (gefangen <= 0) return { menge };
  we.halt = Math.max(0, we.halt - gefangen); w.aenderung = true;
  return { menge: menge - gefangen, text: we.halt <= 0 ? 'Die Weste ist durchlöchert und schützt nicht mehr' : undefined };
}

// 0.93.0 Gregor: „Die Zusatzausstattung (Helm, Schutzweste …) nicht am Körper zeigen, sondern nur als Ausrüstung“ – Gefechtshelm als Gegenstand:
// l.w.helm = { id: 'helm', halt }; fängt bei Kopftreffern (Schuss) kopfSchuss, bei Splittern splitter des Schadens ab, Haltbarkeit wie bei den Westen
export const HELM = Object.freeze({ kopfSchuss: 0.4, splitter: 0.15 });
export function helmWirkt(w, menge, quelle, zone) {
  const h = w.helm; if (!h || !quelle || !(menge > 0) || !(h.halt > 0)) return { menge };
  const anteil = quelle === 'splitter' ? HELM.splitter : zone === 'kopf' ? HELM.kopfSchuss : 0, gefangen = Math.min(menge * anteil, h.halt);
  if (gefangen <= 0) return { menge };
  h.halt = Math.max(0, h.halt - gefangen); w.aenderung = true;
  return { menge: menge - gefangen, text: h.halt <= 0 ? 'Der Helm ist zerbeult und schützt nicht mehr' : undefined };
}

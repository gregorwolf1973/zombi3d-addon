// Ton aus, solange die Seite verdeckt ist (E16): Tab verdeckt, Fenster minimiert, App am Handy im Hintergrund (visibilitychange/pagehide).
// Stumm wird nur die Ausgabe – AudioContext, Mikrofon, Verbindung und Spiel laufen weiter. Bloßer Fokusverlust (blur) schaltet nicht stumm.
// Zurück: iOS hält den AudioContext und <audio>-Elemente im Hintergrund selbst an und gibt sie manchmal erst nach einer Berührung wieder frei,
// deshalb wird beim Sichtbarwerden und bei jeder Geste geweckt.
const GESTEN = ['pointerdown', 'touchend', 'click', 'keydown'];   // iOS-Safari gibt Ton erst bei touchend/click frei

// 15.12. Gregor: „den Sound ausschalten, wenn ich die Browserseite wechsle“ – Stimmen von Jan und Brandl laufen als einfache <audio>-Elemente am AudioContext vorbei:
// sie hängen sich hier ein. f(true) = Seite verdeckt, f(false) = wieder da
// 19.12. laufende Ausbilder-Sätze (<audio>, client/ausbilder.mjs) – solange einer spielt, schweigt das Geplauder der Soldaten (client/geraeusche.mjs)
export const ausbilderAudio = new Set();
export const ausbilderSpricht = () => [...ausbilderAudio].some(a => !a.paused);
export const verdeckt = (dok = globalThis.document) => dok?.visibilityState === 'hidden';
export function beiVerdeckt(f, dok = globalThis.document) { dok?.addEventListener?.('visibilitychange', () => f(verdeckt(dok))); }

// ac: AudioContext; beiRuhe(an): alle Ausgänge stumm/laut; nachholen(): vom System angehaltene <audio>-Elemente weiterspielen
// 0.95.0 Gregor: anhalten → verdeckt wird der AudioContext zusätzlich angehalten (suspend; kein Dauerbrummen, keine Rechenlast), beim Zurückkommen läuft er wieder (resume in wecken)
export function tonRuhe({ ac, beiRuhe, nachholen = () => {}, anhalten = true, dok = document, fenster = window }) {
  let ruht = false;
  const wecken = () => {
    if (ruht) return;
    if (ac && ac.state !== 'running' && ac.state !== 'closed') { try { ac.resume()?.catch?.(() => {}); } catch { /* nächste Berührung */ } }
    nachholen();
  };
  const setzen = an => {
    if (an !== ruht) { ruht = an; beiRuhe(an); }
    if (an && anhalten && ac && ac.state === 'running') { try { ac.suspend()?.catch?.(() => {}); } catch { /* egal */ } }
    if (!an) wecken();
  };
  const sicht = () => setzen(dok.visibilityState === 'hidden');
  dok.addEventListener('visibilitychange', sicht);
  fenster.addEventListener('pagehide', () => setzen(true));
  fenster.addEventListener('pageshow', sicht);
  for (const g of GESTEN) dok.addEventListener(g, wecken, true);
  sicht();
  return { get ruht() { return ruht; } };
}

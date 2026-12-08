// Rechnet im Hintergrund die Karten je Weltkachel (0.36.0): gezeichneter Boden und Licht bei Nacht (client/kartendienst.mjs). Ohne three.js.
import { rechne } from './kartenrechnung.mjs';

let daten = {};
onmessage = ({ data: m }) => {
  if (m.art === 'daten') { Object.assign(daten, m.daten); return; }
  try { const [ergebnis, puffer] = rechne(m.art, daten, m.t, m.n); postMessage({ id: m.id, ergebnis }, puffer); }
  catch (e) { postMessage({ id: m.id, fehler: String(e?.stack ?? e) }); }
};

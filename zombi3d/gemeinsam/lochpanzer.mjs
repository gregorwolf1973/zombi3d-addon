// 21.12. Gregor: Die Panzerdeckungslöcher von Königsdorf (verteidigung.json → panzerstellungen, Erdwerke-Linien 'panzerloch') stehen nicht mehr leer: je Loch ein fahrbarer
// Panzer (Leopard bzw. Marder, wie in den Daten), Front zum Feind, Heck zur Rampe (Rampe = hinteres Ende der Linie, 8 m lang). Server UND Client hängen sie gleich ganz hinten an
// die Autoliste (nach den übrigen Fahrzeugen; Indizes und Kofferraum-Ids der anderen bleiben). Fahrbar wie alle Bundeswehrfahrzeuge (Klasse panzer).
import { FAHRZEUGE, FAHRKLASSE } from './fahrzeuge.mjs';

// Modellmitte so, dass die Kollisionsmitte der Wanne (kv hinter der Modellmitte) in der Mitte des Lochs steht
export const lochPanzerLage = p => { const kv = FAHRZEUGE[p.art]?.kv ?? 0; return { x: +(p.x - Math.sin(p.blick) * kv).toFixed(3), z: +(p.z - Math.cos(p.blick) * kv).toFixed(3), w: p.blick }; };
export const mitLochPanzern = (autos, vtg) => [...autos, ...(vtg?.panzerstellungen ?? []).filter(p => FAHRKLASSE[p.art] === 'panzer').map(p => ({ ...lochPanzerLage(p), typ: 0, art: p.art, loch: true }))];

// 13.12.2026 (Gregor): Planenanhänger an den Straßen (Daten: gemeinsam/anhaenger_daten.mjs, tools/anhaenger_bauen.py; Modelle anh_<farbe>.glb, tools/anhaenger_modell.mjs).
// Server UND Client gleich: hinten an die Autoliste angehängt (nach den verlassenen Bussen), damit die Indizes und Kofferraum-Ids der übrigen Autos bleiben.
// Kollision und Deckung wie ein Auto (gemeinsam/fahrzeuge.mjs anh_*), nicht fahrbar. Unter der Plane lässt sich suchen (Behälter „plane“, Ids p<Nr>).
import { ANHAENGER } from './anhaenger_daten.mjs';
export { ANHAENGER };
export const mitAnhaengern = autos => [...autos, ...ANHAENGER.map(a => ({ x: a.x, z: a.z, w: a.w, typ: 0, art: a.art }))];
export const anhaengerBehaelter = () => ANHAENGER.map((a, i) => ({ id: 'p' + i, art: 'plane', x: a.x, z: a.z, b: a.w }));

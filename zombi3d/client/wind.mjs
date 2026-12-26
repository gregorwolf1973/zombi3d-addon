// 11.12. Gregor: „Auf dem Schießstand soll der Rauch schneller abziehen → Wind. Wenn der gut ist, auch im echten Spiel, mal mehr mal weniger.“
// Ein Windwert für alle Rauchteilchen (client/rauchpool.mjs: Mündung, Fahrzeuge, Brände, Staub) und das Großfeuer (client/grossfeuer.mjs, dort beschleunigt
// der Wind, darum mit eigenem Vektor). Vorgabe wie bisher fest eingebaut (≈ 0,6 m/s); der Schießstand stellt ihn im Menü ein (client/spiel.mjs).
// Rauchgranaten (client/rauch.mjs nebelSchritt) und Explosions-Dunst (client/truemmer.mjs) folgen ihm auch; die Sperre der Rauchgranate rechnet der Server mit
// demselben Wind (am Schießstand server/schiessstand.mjs standWind, sonst gemeinsam/nebel.mjs WIND).
// duenner: Anteil Deckkraft, den Rauch je Meter verliert, den der Wind ihn geschoben hat (Gregor 11.12.: „langsam dünner werden 1 %/m“; im Spiel vorerst 0)
export const wind = { x: 0.5, z: 0.3, feuer: { x: 1.1, z: 0.35 }, duenner: 0, grund: { x: 0.5, z: 0.3 } };   // m/s; grund = ohne Böe (wie der Server, Rauchgranaten-Sperre)
export const DUENNER_STAND = 0.03;   // Gregor 11.12.: erst 1 %/m, dann 3 %/m (1 % fiel bei 3 m/s kaum auf)
// Deckkraft-Faktor nach `m` Metern Windweg
export const windDuenn = m => (wind.duenner ? Math.max(0, 1 - wind.duenner * m) : 1);

// (x, z) Windgeschwindigkeit in m/s (Richtung, in die er weht)
export function windSetzen(x, z, gx = x, gz = z) { wind.x = x; wind.z = z; const f = 2 * Math.min(1, 5 / Math.max(5, Math.hypot(x, z))); wind.feuer.x = x * f; wind.feuer.z = z * f;   // im Sturm liegt das Feuer flach, mehr nicht
  wind.grund.x = gx; wind.grund.z = gz; }

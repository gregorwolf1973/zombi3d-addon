// 21.12. Gregor: „bei größeren Bäumen soll es ruckeln und die Geschwindigkeit kurz verringern. Bei großen Bäumen und hoher Geschwindigkeit Leben des Panzers abziehen.“
// Ein Kettenfahrzeug fährt einen Baum um oder über einen liegenden Stamm: Stufe nach dem Radius (m), Bremse, Schaden an der Panzerung.
// Server: server/fahren.mjs wirkung; Client (Ton, Ruckeln): client/baumstoss.mjs.
export const BAUM_STOSS = Object.freeze({
  mittel: 0.15, dick: 0.30,            // Radius: darunter dünn (nur Ton) · 30–60 cm Durchmesser · über 60 cm
  bremse: Object.freeze([1, 0.8, 0.5]), // Tempo danach je Stufe
  mindest: 2.5,                        // m/s: langsamer macht ein Baum das Fahrzeug nie (sonst bliebe es im dichten Wald stehen)
  pause: 0.3,                          // s zwischen zwei Bremsungen
  abKmh: 30, bisKmh: 60, schaden: Object.freeze([0.05, 0.15]),   // Anteil der Panzerung bei abKmh … bisKmh, nur dicke Bäume
  rest: 0.1,                           // so viel Panzerung lassen Bäume immer übrig
  frisch: 3,                           // s: der eben umgefahrene Baum zählt nicht gleich noch einmal als liegender Stamm
});
export const baumStufe = r => (r >= BAUM_STOSS.dick ? 2 : r >= BAUM_STOSS.mittel ? 1 : 0);
export function baumBremse(v, r) {
  const a = Math.abs(v), n = a * BAUM_STOSS.bremse[baumStufe(r)];
  return Math.sign(v) * Math.max(n, Math.min(a, BAUM_STOSS.mindest));
}
export function baumSchaden(v, r) {   // Anteil der vollen Panzerung
  const kmh = Math.abs(v) * 3.6, B = BAUM_STOSS; if (baumStufe(r) < 2 || kmh < B.abKmh) return 0;
  return B.schaden[0] + (B.schaden[1] - B.schaden[0]) * Math.min(1, (kmh - B.abKmh) / (B.bisKmh - B.abKmh));
}
// Umfallen im Bild (client/pflanzen.mjs): Falldauer in s, Anteil davon bis zum Boden (danach federt der Stamm nach), Kippwinkel dabei
export const FALL_DAUER = 1.5, FALL_BODEN = 0.85, FALL_WEIT = Math.PI / 2 - 0.07;
export const aufschlagT = (kipp = Math.PI / 2) => FALL_BODEN * Math.sqrt(Math.min(1, Math.max(0, kipp) / FALL_WEIT));   // Anteil 0..1; angelehnte Bäume (kipp klein) treffen früher auf

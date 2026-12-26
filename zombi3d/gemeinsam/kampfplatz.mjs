// 26.12. Umkämpfte Plätze: Orte diesseits der Front, an denen schon gekämpft wurde. Dort zeichnet der Client denselben Kriegsschaden wie im Feindgebiet (gemeinsam/front.mjs schaden()):
// Einschüsse, Ruß, kaputte Fenster, Schutt – auf jeder Grafikstufe gleich. Nur Optik: Der Server setzt die Plätze nicht, es kommen also keine Wandlöcher, Wracks oder Deckung dazu.
// [x, z, Radius mit vollem Schaden (m), Schaden 0…1]; danach läuft es in AUSLAUF m aus. Safehouse, Verbandsplatz und Aufträge der eigenen Seite nicht hineinlegen.
export const AUSLAUF = 25;
const PLAETZE = Object.freeze({ geretsried: [[105, 50, 50, 1]] });   // Johannisplatz (Muster)
let jetzt = [];
export const kampfplatzListe = level => PLAETZE[level] ?? [];   // 26.12. Server: Bäume dort (server/kriegsbaeume.mjs)
export const kampfplaetzeSetzen = level => (jetzt = PLAETZE[level] ?? []);   // nur im Client, nach /info (client/welt.mjs)
export function kampfplatzSchaden(x, z) {
  let s = 0; for (const [px, pz, r, st] of jetzt) { const d = Math.hypot(x - px, z - pz); if (d < r + AUSLAUF) s = Math.max(s, st * Math.min(1, (r + AUSLAUF - d) / AUSLAUF)); } return s;
}

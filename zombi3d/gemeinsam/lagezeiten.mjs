// 0.97 Hinlegen und Aufstehen aus Bewegungsaufnahmen (client/lagewechsel.mjs, Daten client/daten/bewegung_lage.json aus tools/cmu_bewegung.mjs).
// Dauern in s – gelten für die Clips und für die Sperre: Soldaten (server/gegner_ki.mjs) und Spieler (client/spiel.mjs) bleiben so lange am Ort.
export const AUFSTEHEN_S = 2.7, HINLEGEN_S = 1.8;
export const LAGE_EIN = { auf: 0.25, ab: 0.3 }, LAGE_AUS = { auf: 0.45, ab: 0.4 };   // Überblenden aus der bisherigen Haltung in den Clip bzw. am Ende aus dem Clip (s)
